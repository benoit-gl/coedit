import {
  decodeStructuralPlacement,
  type StructuralPlacement,
} from "../../../src/carrier/index.js";
import {
  parseBlockId,
  parseInlineContentId,
  type BlockId,
  type InlineContentId,
} from "../../../src/domain/index.js";
import type {
  IntegratedDocumentChange,
  IntegratedDocumentSnapshot,
  QualificationOrdinaryRange,
  QualificationTextAffinity,
} from "../integrated/carrier.js";
import {
  decodeEffectContext,
  encodeEffectContext,
  type QualificationEffectContext,
} from "../integrated/effectContext.js";
import { isOrdinaryTextChange } from "../integrated/ordinaryEdit.js";
import type { QualificationPayloadSnapshot } from "../payload/carrier.js";
import {
  prepareImmutableRunApplyCommandV1,
  type PreparedImmutableRunCommandV1,
} from "./commands.js";
import { prepareLiveProjection } from "./liveProjection.js";
import {
  commitRecordV1,
  decodeImmutableRunPayloadOperationsV1,
  type CanonicalRecordEntry,
  type RecordRef,
} from "./record.js";
import type {
  ImmutableRunIndexPosition,
  ImmutableRunSourceIndex,
} from "./sourceIndex.js";
import {
  encodeRefValue,
  qualificationKind,
  WarmNativeView,
} from "./warmView.js";
import { YjsByteStore } from "./yjsByteStore.js";
import {
  YjsCommandHistory,
  orderYjsCommands,
  packYjsCommand,
  unpackYjsCommand,
  type YjsCommandPacket,
} from "./yjsCommandHistory.js";

const codec = { encode: (s: string) => s, decode: (s: string) => s };
const runSourceUnits = 512;
type Change = IntegratedDocumentChange<string>;

/** Create the shared version-three Yjs command bootstrap. */
export function genesis(root: BlockId, id: string): CanonicalRecordEntry {
  return commitRecordV1([
    "coedit-step3-record",
    1,
    id,
    "manifest",
    ["document"],
    null,
    null,
    ["bootstrap", "bootstrap"],
    id,
    null,
    [
      "genesis",
      root,
      ["settings", 3, runSourceUnits],
      encodeEffectContext({ actorId: "bootstrap", effectId: "bootstrap" }),
    ],
  ]);
}

function initialView(entry: CanonicalRecordEntry): WarmNativeView {
  const body = entry.record[10];
  if (body[0] !== "genesis" || body.length !== 4)
    throw new TypeError("Missing Yjs genesis.");
  const rootBlockId = parseBlockId(body[1]);
  if (genesis(rootBlockId, entry.ref[0]).canonical !== entry.canonical)
    throw new TypeError("Unexpected Yjs bootstrap settings.");
  return new WarmNativeView(
    {
      root: entry.ref,
      rootBlockId,
      hasBlockIdentity: (id) => id === rootBlockId,
      isBlockLive: (id) => id === rootBlockId,
      hasInlineIdentity: () => false,
      isInlineLive: () => false,
      ownerOf: () => undefined,
      descriptorOf: () => undefined,
      liveTokens: () => [],
      effectRoot: () => undefined,
    },
    [entry],
  );
}

// This probe only creates the original text targets. A competing descriptor,
// move, deletion or replacement requires a different qualification workload.
function checkSetup(change: Change, view: WarmNativeView): void {
  const placement = change.placements?.[0],
    creation = change.inlineContents?.[0],
    op = change.payloads?.[0];
  if (
    !placement ||
    !creation ||
    !op ||
    change.placements?.length !== 1 ||
    change.inlineContents?.length !== 1 ||
    change.payloads?.length !== 1 ||
    change.deleteBlockIds?.length ||
    op.kind !== "replace-text" ||
    placement.blockId !== creation.blockId ||
    creation.inlineContentId !== op.inlineContentId ||
    view.hasBlockIdentity(placement.blockId) ||
    String(placement.blockId) === String(creation.inlineContentId)
  )
    throw new TypeError("Expected one new text Block for setup.");
}

class Projection {
  readonly view: WarmNativeView;
  readonly history: YjsCommandHistory;
  readonly sourceIndexes = new Map<string, ImmutableRunSourceIndex>();
  readonly entries = new Map<string, CanonicalRecordEntry>();
  readonly byId = new Map<string, CanonicalRecordEntry>();
  readonly placements = new Map<BlockId, string>();
  readonly effects = new Map<string, QualificationEffectContext>();
  replicaUuid = crypto.randomUUID();
  readonly runSourceUnits = runSourceUnits;
  revision = Symbol("yjs-command");
  #editing = false;

  constructor(entry: CanonicalRecordEntry) {
    this.view = initialView(entry);
    this.history = new YjsCommandHistory(entry.ref);
    this.#remember(entry);
  }

  #remember(entry: CanonicalRecordEntry): void {
    this.entries.set(encodeRefValue(entry.ref), entry);
    this.byId.set(entry.ref[0], entry);
  }

  #preflight(
    entries: readonly CanonicalRecordEntry[],
    join: CanonicalRecordEntry | undefined,
  ): void {
    for (const entry of entries) {
      if (this.byId.has(entry.ref[0]) || entry.ref[0] === join?.ref[0])
        throw new TypeError("Repeated or conflicting command record identity.");
    }
    if (join) {
      const known = this.byId.get(join.ref[0]);
      if (known && known.canonical !== join.canonical)
        throw new TypeError("Conflicting join record identity.");
    }
  }

  #adopt(
    command: PreparedImmutableRunCommandV1,
    join: CanonicalRecordEntry | undefined,
    root: RecordRef,
  ): void {
    if (join) this.#remember(join);
    for (const entry of command.entries) this.#remember(entry);
    for (const [generation, index] of command.cacheReplay.indexUpdates)
      this.sourceIndexes.set(generation, index);
    for (const output of command.nativeDelta.structural)
      if (output[0] === "placement")
        this.placements.set(parseBlockId(output[1]), output[2]);
    this.view.adopt(command);
    this.view.root = root;
    const body = command.manifest.record[10];
    if (body.length !== 8 || body[0] !== "apply")
      throw new TypeError("Invalid authored manifest.");
    const encoded = this.entries.get(encodeRefValue(body[2]))?.record[10][0];
    if (typeof encoded !== "string")
      throw new TypeError("Missing command context.");
    const context = decodeEffectContext(encoded);
    this.effects.set(
      JSON.stringify([context.actorId, context.effectId]),
      context,
    );
    if (!body[6].length) this.#editing = true;
    this.revision = Symbol("yjs-command");
  }

  publish(store: YjsByteStore, change: Change): void {
    if (!change.context) throw new TypeError("Attribution is required.");
    if (isOrdinaryTextChange(change)) {
      if (new Set(change.payloads!.map((p) => p.inlineContentId)).size !== 1)
        throw new TypeError("Expected one ordinary text target.");
    } else {
      if (this.#editing) throw new TypeError("Text setup has ended.");
      checkSetup(change, this.view);
    }
    const command = prepareImmutableRunApplyCommandV1({
      state: this,
      change,
      context: change.context,
      positionCodec: codec,
    });
    const join = this.history.join;
    this.#preflight(command.entries, join);
    const next = this.history.prepare(
      command.manifest.ref,
      this.history.tips(),
    );
    const { key, bytes } = packYjsCommand(
      join ? [...command.entries, join] : command.entries,
    );
    command.cacheReplay.assertCurrent();
    store.append(key, bytes, () => {
      command.cacheReplay.commit();
      this.#adopt(command, join, next.commit());
    });
  }

  // Replay the linear setup using the actual authored UUIDs and source clock.
  // Comparing every regenerated member also checks the descriptor and envelope.
  #setup(packet: YjsCommandPacket): PreparedImmutableRunCommandV1 {
    const body = packet.manifest.record[10];
    if (body.length !== 8 || body[0] !== "apply" || !body[4])
      throw new TypeError("Expected text setup.");
    const [placed, created] = body[6];
    const lookup = new Map(
      packet.entries.map((e) => [encodeRefValue(e.ref), e]),
    );
    const context = lookup.get(encodeRefValue(body[2]))?.record[10][0];
    const operations = lookup.get(encodeRefValue(body[4]))?.record[10][2];
    const replicaUuid = packet.entries.find((e) => e.record[3] === "generation")
      ?.record[5]?.[1];
    if (
      placed?.[0] !== "placement" ||
      created?.[0] !== "inline-create" ||
      !replicaUuid ||
      typeof context !== "string" ||
      typeof operations !== "string"
    )
      throw new TypeError("Invalid text setup.");
    const change: Change = {
      placements: [
        {
          blockId: parseBlockId(placed[1]),
          placement: decodeStructuralPlacement(placed[2], codec),
        },
      ],
      inlineContents: [
        {
          blockId: parseBlockId(created[2]),
          inlineContentId: parseInlineContentId(created[1]),
        },
      ],
      payloads: decodeImmutableRunPayloadOperationsV1(operations).map(
        (p) => p.operation,
      ),
    };
    checkSetup(change, this.view);
    const ids = [
      packet.manifest.ref,
      ...body[5].flatMap((row) => row[2]),
      body[2],
      body[4],
      body[3],
    ];
    let cursor = 0;
    const command = prepareImmutableRunApplyCommandV1({
      state: {
        view: this.view,
        sourceIndexes: this.sourceIndexes,
        replicaUuid,
        runSourceUnits,
      },
      context: decodeEffectContext(context),
      change,
      positionCodec: codec,
      uuids: { nextUuid: () => ids[cursor++]![0] },
    });
    if (
      command.entries.length !== lookup.size ||
      command.entries.some(
        (e) => lookup.get(encodeRefValue(e.ref))?.canonical !== e.canonical,
      )
    )
      throw new TypeError("Setup differs from its authored bytes.");
    return command;
  }

  prepare(packet: YjsCommandPacket): {
    ids: readonly InlineContentId[];
    commit: () => void;
  } {
    const { manifest, entries, parents, join } = packet;
    this.#preflight(entries, join);
    const next = this.history.prepare(manifest.ref, parents);
    const body = manifest.record[10];
    if (body.length !== 8 || body[0] !== "apply")
      throw new TypeError("Unexpected command.");
    if (body[6].length) {
      if (this.#editing || next.concurrent.length)
        throw new TypeError("Concurrent text setup is unsupported.");
      const command = this.#setup(packet);
      command.cacheReplay.assertCurrent();
      return {
        ids: command.nativeDelta.descriptors.map((row) =>
          parseInlineContentId(row[1]),
        ),
        commit: () => {
          command.cacheReplay.commit();
          this.#adopt(command, join, next.commit());
        },
      };
    }
    const result = prepareLiveProjection(this, this.entries, {
      commands: [{ manifest, entries, concurrent: next.concurrent }],
      joins: join ? [join] : [],
    });
    if (!result)
      throw new TypeError("Invalid or unsupported ordinary command.");
    for (const patch of result.patches) patch.assertCurrent();
    return {
      ids: result.ids,
      commit: () => {
        for (const patch of result.patches) patch.commit();
        this.#adopt(result.commands[0]!, join, next.commit());
      },
    };
  }

  index(id: InlineContentId): ImmutableRunSourceIndex {
    const descriptor = this.view.descriptorOf(id);
    const index =
      descriptor?.kind === "text" &&
      this.sourceIndexes.get(descriptor.generation[0]);
    if (!index) throw new TypeError("Unknown text generation.");
    return index;
  }

  range(
    id: InlineContentId,
    start: number,
    end: number,
  ): QualificationOrdinaryRange {
    const index = this.index(id);
    return {
      revision: this.revision,
      length: index.length,
      spans: index.read(start, end).map(({ text, origin }) => ({
        text,
        origin: { kind: qualificationKind(origin.kind), id: origin.id },
      })),
    };
  }

  snapshot(): IntegratedDocumentSnapshot<string> {
    const placements = new Map<BlockId, StructuralPlacement<string>>();
    const blockLiveness = new Map<BlockId, boolean>([
      [this.view.rootBlockId, true],
    ]);
    const inlineContentOwners = new Map<InlineContentId, BlockId>();
    const payloads = new Map<InlineContentId, QualificationPayloadSnapshot>();
    for (const [id, encoded] of this.placements) {
      placements.set(id, decodeStructuralPlacement(encoded, codec));
      blockLiveness.set(id, true);
    }
    for (const id of this.view.inlineIdentities()) {
      inlineContentOwners.set(id, this.view.ownerOf(id)!);
      const spans = this.range(id, 0, this.index(id).length).spans;
      payloads.set(id, {
        kind: "text",
        mediaType: this.view.descriptorOf(id)!.mediaType,
        spans,
        text: spans.map((s) => s.text).join(""),
      });
    }
    return {
      rootId: this.view.rootBlockId,
      blockLiveness,
      placements,
      inlineContentOwners,
      payloads,
    };
  }
}

function replay(store: YjsByteStore, tips?: readonly RecordRef[]): Projection {
  const ordered = orderYjsCommands(
    store.entries().map(([key, value]) => unpackYjsCommand(key, value)),
    tips,
  );
  const result = new Projection(ordered[0]!.manifest);
  for (const packet of ordered.slice(1)) result.prepare(packet).commit();
  return result;
}

/** Qualification-only mounted typing path over a private append-only native Yjs document. */
export class YjsCommandCarrier {
  readonly #store: YjsByteStore;
  #projection: Projection | undefined;
  #busy = false;

  private constructor(store: YjsByteStore) {
    this.#store = store;
    this.#projection = replay(store);
  }

  /** Creates a single document genesis. */
  public static create(this: void, rootId: BlockId): YjsCommandCarrier {
    const store = new YjsByteStore();
    const { key, bytes } = packYjsCommand([
      genesis(parseBlockId(rootId), crypto.randomUUID()),
    ]);
    store.append(key, bytes, () => {});
    return new YjsCommandCarrier(store);
  }

  /** Cold-validate all stored commands and create a fresh writer. */
  public static load(this: void, bytes: Uint8Array): YjsCommandCarrier {
    return new YjsCommandCarrier(YjsByteStore.load(bytes));
  }

  #ready(): Projection {
    if (this.#busy) throw new TypeError("Publication pending.");
    this.#store.assertReady();
    if (!this.#projection) throw new Error("Yjs recovery incomplete.");
    return this.#projection;
  }

  /** Publish one text setup or one ordinary edit, preserving the accepted state on refusal. */
  public applyChange(change: IntegratedDocumentChange<string>): void {
    const projection = this.#ready();
    this.#busy = true;
    try {
      projection.publish(this.#store, structuredClone(change));
    } finally {
      this.#busy = false;
    }
  }

  /** Publish against an exact mounted-editor receipt. */
  public applyOrdinaryChange(
    change: IntegratedDocumentChange<string>,
    revision: symbol,
  ): symbol {
    const projection = this.#ready();
    if (projection.revision !== revision)
      throw new TypeError("Stale ordinary revision.");
    this.#busy = true;
    try {
      const detached = structuredClone(change);
      if (!isOrdinaryTextChange(detached))
        throw new TypeError("Expected an ordinary edit.");
      projection.publish(this.#store, detached);
      return projection.revision;
    } finally {
      this.#busy = false;
    }
  }

  /** Validate one synchronized Yjs update before adopting the staged text projection. */
  public receiveSyncMessage(
    _state: undefined,
    bytes: Uint8Array,
  ): {
    /** End of native apply, after preparation. */ nativeReceivedAt: number;
    /** Duplicates leave all editor receipts valid. */ route:
      "project" | "unchanged";
    /** Mounted targets to refresh. */ inlineContentIds: readonly InlineContentId[];
  } {
    const projection = this.#ready();
    let nativeReceivedAt = 0;
    let inlineContentIds: readonly InlineContentId[] = [];
    const changed = this.#store.receive(bytes, (key, value) => {
      const patch = projection.prepare(unpackYjsCommand(key, value));
      return () => {
        nativeReceivedAt = performance.now();
        patch.commit();
        inlineContentIds = patch.ids;
      };
    });
    return {
      nativeReceivedAt: changed ? nativeReceivedAt : performance.now(),
      route: changed ? "project" : "unchanged",
      inlineContentIds,
    };
  }

  /** Detached projection of all text targets. */
  public snapshot(): IntegratedDocumentSnapshot<string> {
    return this.#ready().snapshot();
  }
  /** Exact attributed effects for the desktop oracle. */
  public effects(): ReadonlyMap<string, QualificationEffectContext> {
    return structuredClone(this.#ready().effects);
  }
  /** Read a localized range and its revision. */
  public readOrdinaryTextRange(
    id: InlineContentId,
    start: number,
    end: number,
  ): QualificationOrdinaryRange {
    return this.#ready().range(id, start, end);
  }
  /** Capture immutable source neighbours without using an unrelated Y.Text cursor. */
  public createStableTextPosition(
    id: InlineContentId,
    offset: number,
    affinity: QualificationTextAffinity,
  ): ImmutableRunIndexPosition {
    return this.#ready().index(id).createPosition(offset, affinity);
  }
  /** Resolve the original generation and gap after delivery. */
  public resolveStableTextPosition(
    position: ImmutableRunIndexPosition,
  ): number | undefined {
    return this.#ready()
      .sourceIndexes.get(position.generation[0])
      ?.resolvePosition(position);
  }
  /** Capture the exact command frontier as a qualification-only Version token. */
  public captureHistoricalState(): readonly RecordRef[] {
    return this.#ready().history.tips();
  }
  /** Independently replay the captured closure from the current native bytes. */
  public materializeHistoricalState(
    tips: readonly RecordRef[],
  ): IntegratedDocumentSnapshot<string> {
    this.#ready();
    return replay(this.#store, tips).snapshot();
  }
  /** Save the native Yjs state. */
  public encode(): Uint8Array {
    this.#ready();
    return this.#store.encode();
  }
  /** Copy the last accepted local packet for delivery or delayed storage. */
  public lastUpdate(): Uint8Array {
    this.#ready();
    return this.#store.lastUpdate();
  }
  /** Check for the exact accepted native append. */
  public hasUpdate(bytes: Uint8Array): boolean {
    this.#ready();
    return this.#store.hasUpdate(bytes);
  }
  /** Native writer identity for ordering and continuity checks. */
  public writerId(): string {
    this.#ready();
    return this.#store.writerId();
  }
  /** Count native and recovery state independently of encoded command payloads. */
  public storageStats(): Record<string, number> {
    this.#ready();
    return this.#store.storageStats();
  }
  /** Change native writers during fixture setup, preserving the accumulated prefix. */
  public rotateWriter(): void {
    const projection = this.#ready();
    this.#store.rotateWriter();
    projection.replicaUuid = crypto.randomUUID();
    projection.revision = Symbol("rotated");
  }
  /** Exercise a native callback failure after a partial write. */
  public failNextWriteForTest(): void {
    this.#ready();
    this.#store.failNextWriteForTest();
  }
  /** Recover from the trusted saved state and accepted journal with fresh authoring identity. */
  public recover(): void {
    if (this.#busy) throw new TypeError("Publication pending.");
    if (this.#projection) this.#store.recover();
    this.#projection = undefined;
    this.#projection = replay(this.#store);
  }
}

/** Start the mounted Yjs qualification fixture. */
export const createYjsCommandCarrier = YjsCommandCarrier.create;
/** Reopen the mounted Yjs qualification fixture. */
export const loadYjsCommandCarrier = YjsCommandCarrier.load;
