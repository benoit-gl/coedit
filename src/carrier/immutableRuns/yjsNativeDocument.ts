import {
  isCanonicalUuidV4,
  parseBlockId,
  type BlockId,
} from "../../domain/index.js";
import {
  decodeHistoricalState,
  captureHistoricalState,
} from "../integrated/historicalState.js";
import { CommandRegisters } from "./commandRegisters.js";
import {
  validateImmutableRunSuffixV1,
  type ImmutableRunColdViewProviderV1,
  type PreparedImmutableRunCommandV1,
} from "./commands.js";
import {
  captureSnapshot,
  commandView,
  ImmutableRunNativePublicationError,
  sameCaptureSnapshot,
  validateIdentityFacts,
  type ImmutableRunNativeActivationV1,
  type NativeProjectionStep,
} from "./nativeDocument.js";
import { ImmutableRunProtocolV1 } from "./protocol.js";
import type { CanonicalRecordEntry, CommandBody, RecordRef } from "./record.js";
import { encodeRefValue } from "./warmView.js";
import { YjsByteStore } from "./yjsByteStore.js";
import { genesis } from "./yjsCommandCarrier.js";
import {
  joinOf,
  orderYjsCommands,
  packYjsCommand,
  unpackYjsCommand,
  YjsCommandHistory,
  type YjsCommandPacket,
} from "./yjsCommandHistory.js";

import { OriginIndex } from "./originIndex.js";

const positionCodec = { encode: (s: string) => s, decode: (s: string) => s };
const capturePrefix = "capture:";
/** Immutable Yjs capture verified against its causal frontier. */
export interface Observation {
  /** Single command or synthetic join naming this observed state. */
  readonly root: RecordRef;
  /** Concurrent maximal commands, without the synthetic join. */
  readonly tips: readonly RecordRef[];
  /** Original serialized snapshot at that frontier. */
  readonly material: string;
}
function commandBody(entry: CanonicalRecordEntry): CommandBody {
  const body = entry.record[10];
  if (body.length !== 8 || (body[0] !== "apply" && body[0] !== "restore"))
    throw new TypeError("Expected a Yjs command manifest.");
  return body;
}

function readObservation(bytes: Uint8Array): Observation {
  const json = new TextDecoder("utf-8", {
    fatal: true,
    ignoreBOM: true,
  }).decode(bytes);
  const data: unknown = JSON.parse(json);
  if (
    !Array.isArray(data) ||
    data.length !== 2 ||
    !Array.isArray(data[0]) ||
    !data[0].length ||
    typeof data[1] !== "string" ||
    JSON.stringify(data) !== json
  )
    throw new TypeError("Invalid Yjs observation.");
  const tips = data[0].map((ref: unknown): RecordRef => {
    if (
      !Array.isArray(ref) ||
      ref.length !== 2 ||
      typeof ref[0] !== "string" ||
      typeof ref[1] !== "string"
    )
      throw new TypeError("Invalid captured command.");
    return [ref[0], ref[1]];
  });
  const root = tips.length === 1 ? tips[0]! : joinOf(tips).ref;
  return { root, tips, material: data[1] };
}

// A capture has no semantic write. Its tips still have to be an observed
// antichain. The immutable graph supplies all material for independent replay.
/** Additional host checks before publishing a command or a cold document. */
export type CheckRecords = (
  entries: readonly CanonicalRecordEntry[],
  documentUuid: string,
  verifiedOrigins?: OriginIndex,
) => void;
function buildState(store: YjsByteStore, check?: CheckRecords) {
  const packets: YjsCommandPacket[] = [];
  const captures = new Map<string, Observation>();
  const records = new Map<string, CanonicalRecordEntry>();
  function remember(entry: CanonicalRecordEntry) {
    const known = records.get(entry.ref[0]);
    if (
      known &&
      (entry.record[3] !== "join" || entry.canonical !== known.canonical)
    )
      throw new TypeError("Conflicting immutable-run record UUID.");
    records.set(entry.ref[0], entry);
  }
  for (const [key, bytes] of store.entries()) {
    if (key.startsWith(capturePrefix)) {
      const token = key.slice(capturePrefix.length);
      if (!isCanonicalUuidV4(token))
        throw new TypeError("Invalid retained Yjs token.");
      captures.set(token, readObservation(bytes));
    } else packets.push(unpackYjsCommand(key, bytes));
  }
  const ordered = orderYjsCommands(packets);
  const first = ordered[0]!.manifest;
  const bootstrap = first.record[10];
  if (
    bootstrap[0] !== "genesis" ||
    bootstrap.length !== 4 ||
    genesis(parseBlockId(bootstrap[1]), first.ref[0]).canonical !==
      first.canonical
  )
    throw new TypeError("Unexpected Yjs command bootstrap.");
  const rootBlock = bootstrap[1];
  const history = new YjsCommandHistory(first.ref);
  let root = first.ref;
  for (const packet of ordered) {
    if (packet.join) remember(packet.join);
    for (const entry of packet.entries) {
      if (entry.record[8] !== packet.manifest.ref[0])
        throw new TypeError("Cross-command record in Yjs value.");
      remember(entry);
    }
    if (packet.manifest !== first)
      root = history.prepare(packet.manifest.ref, packet.parents).commit();
  }
  if (history.join) remember(history.join);
  for (const capture of captures.values())
    if (capture.tips.length > 1) remember(joinOf(capture.tips));
  const protocol = ImmutableRunProtocolV1.validate([...records.values()]);
  validateIdentityFacts(protocol.canonicalEntries, rootBlock);
  check?.(protocol.canonicalEntries, first.ref[0], protocol.originIndex());
  const registers = new CommandRegisters(protocol);
  const view = (ref: RecordRef) =>
    commandView(
      ref,
      protocol,
      rootBlock,
      registers.structural(ref, "inline-create"),
      registers.descriptors(ref),
    );
  const provider: ImmutableRunColdViewProviderV1 = {
    view,
    authoredBase(ref) {
      const semanticRoot = commandBody(records.get(ref[0])!)[1];
      return {
        semanticRoot,
        get view() {
          return view(semanticRoot);
        },
      };
    },
    authoredOutputs(ref) {
      const body = commandBody(records.get(ref[0])!);
      return { structural: body[6], descriptors: body[7] };
    },
    captureRoot: (token) => captures.get(token)?.root,
    resolveReferent(reference, manifest) {
      const base = commandBody(records.get(manifest[0])!)[1];
      const closure = protocol.closure(base);
      const capture = captures.get(reference);
      if (capture) {
        const included = new Set(closure.map((e) => encodeRefValue(e.ref)));
        if (capture.tips.some((r) => !included.has(encodeRefValue(r)))) return;
        return {
          kind: "capture",
          root: capture.root,
          material: capture.material,
        };
      }
      let identity: unknown;
      try {
        identity = JSON.parse(reference);
      } catch {
        return;
      }
      if (
        !Array.isArray(identity) ||
        identity.length !== 2 ||
        identity.some((v) => typeof v !== "string")
      )
        return;
      const target = closure.find(
        (e) =>
          e.record[3] === "manifest" &&
          JSON.stringify(e.record[7]) === JSON.stringify(identity),
      );
      if (target) return { kind: "effect", root: target.ref };
      return;
    },
  };
  // Empty verified set skips no command. Lazy base views allow the same
  // ordinary-tail replay cursor as the native checkpoint validator.
  validateImmutableRunSuffixV1(protocol, provider, new Set());
  for (const observation of captures.values()) {
    const { tips, material, root: at } = observation;
    const observed = orderYjsCommands(packets, tips);
    const frontier = new YjsCommandHistory(first.ref);
    for (const p of observed.slice(1))
      frontier.prepare(p.manifest.ref, p.parents).commit();
    const canonical = (refs: readonly RecordRef[]) =>
      JSON.stringify(refs.map(encodeRefValue).sort());
    if (canonical(frontier.tips()) !== canonical(tips))
      throw new TypeError("Invalid captured Yjs frontier.");
    const expected = captureSnapshot(
      at,
      { placements: registers.structural(at, "placement") },
      protocol,
      view(at),
    );
    const actual = decodeHistoricalState(material, positionCodec);
    if (
      captureHistoricalState(actual, positionCodec) !== material ||
      !sameCaptureSnapshot(actual, expected)
    )
      throw new TypeError("Yjs capture differs from its command frontier.");
  }
  const activation: ImmutableRunNativeActivationV1 = {
    entries: protocol.canonicalEntries,
    provider,
    protocol,
    root,
    // The Yjs receiver projects ordinary updates even after a split or
    // join. Each destination reconstructs its own overlap counts.
    recoverOverlaps: true,
  };
  return {
    rootBlock,
    history,
    records,
    captures,
    activation,
    placements: new Map(registers.structural(root, "placement")),
  };
}

/** Private Yjs byte store plus disposable cold and warm command indexes. */
export class YjsImmutableRunDocument {
  #state: ReturnType<typeof buildState>;
  #dirty = false;
  #failed = false;
  #store: YjsByteStore;
  private constructor(
    store: YjsByteStore,
    private readonly check?: CheckRecords,
  ) {
    this.#store = store;
    this.#state = buildState(store, this.check);
  }

  /** Create a single immutable genesis and enable native garbage collection. */
  public static create(
    root: BlockId,
    check?: CheckRecords,
  ): YjsImmutableRunDocument {
    const store = new YjsByteStore();
    const { key, bytes } = packYjsCommand([
      genesis(parseBlockId(root), crypto.randomUUID()),
    ]);
    store.append(key, bytes, () => {});
    return new YjsImmutableRunDocument(store, check);
  }

  /** Validate all stored commands and retained observations before returning a writable replica. */
  public static load(
    bytes: Uint8Array,
    check?: CheckRecords,
  ): YjsImmutableRunDocument {
    return new YjsImmutableRunDocument(YjsByteStore.load(bytes), check);
  }

  /** Unique author of source counters for this open replica. */
  public freshReplicaUuid(): string {
    return crypto.randomUUID();
  }
  /** Chunk size fixed by the validated bootstrap. */
  public get runSourceUnits(): number {
    return this.#state.activation.protocol.runSourceUnits;
  }
  /** Current placement encodings for the integrated projection. */
  public placements(): ReadonlyMap<string, string> {
    return this.#state.placements;
  }
  /** Rebuild only at explicit cold boundaries. Recover a quarantined writer from its accepted journal. */
  public activate(): ImmutableRunNativeActivationV1 {
    if (this.#failed) {
      this.#store.recover();
      this.#failed = false;
      this.#dirty = true;
    }
    if (this.#dirty) {
      this.#state = buildState(this.#store, this.check);
      this.#dirty = false;
    }
    return this.#state.activation;
  }

  #check(
    entries: readonly CanonicalRecordEntry[],
    join: CanonicalRecordEntry | undefined,
  ) {
    const { records } = this.#state;
    if (entries.some((e) => records.has(e.ref[0]) || e.ref[0] === join?.ref[0]))
      throw new TypeError("Repeated Yjs record identity.");
    if (join) {
      const known = records.get(join.ref[0]);
      if (known && known.canonical !== join.canonical)
        throw new TypeError("Conflicting Yjs join.");
    }
  }

  #record(
    entries: readonly CanonicalRecordEntry[],
    join: CanonicalRecordEntry | undefined,
  ) {
    if (join) this.#state.records.set(join.ref[0], join);
    for (const entry of entries) this.#state.records.set(entry.ref[0], entry);
    this.#dirty = true;
  }

  #guard<T>(operation: () => T): T {
    try {
      return operation();
    } catch (error) {
      try {
        this.#store.assertReady();
      } catch {
        this.#failed = true;
        throw new ImmutableRunNativePublicationError(error);
      }
      throw error;
    }
  }

  /** Publish one complete command and adopt its prepared index only on native success. */
  public publish(command: PreparedImmutableRunCommandV1): void {
    const { history, placements } = this.#state;
    const join = history.join;
    const { manifest, entries } = command;
    const parents = history.tips();
    if (
      encodeRefValue(commandBody(manifest)[1]) !==
      encodeRefValue(join?.ref ?? parents[0])
    )
      throw new TypeError("Stale Yjs command.");
    if (this.check) {
      // Local preparation has already bound the exact material to its event.
      // Incoming bytes still require independent attribution validation.
      const index = new OriginIndex();
      index.add(command.originClaim);
      this.check(
        entries,
        this.#state.activation.protocol.genesisRoot[0],
        index,
      );
    }
    this.#check(entries, join);
    const next = history.prepare(manifest.ref, parents);
    const { key, bytes } = packYjsCommand(join ? [...entries, join] : entries);
    command.cacheReplay.assertCurrent();
    this.#guard(() =>
      this.#store.append(key, bytes, () => {
        command.cacheReplay.commit();
        this.#record(entries, join);
        next.commit();
        for (const field of command.nativeDelta.structural)
          if (field[0] === "placement") placements.set(field[1], field[2]);
      }),
    );
  }

  /** Stage one ordinary append. The caller supplies reversible projection preparation and installation. */
  public receive(
    bytes: Uint8Array,
    prepare: (
      step: NativeProjectionStep,
      join: CanonicalRecordEntry | undefined,
    ) => ((root: RecordRef) => void) | undefined,
  ): "unchanged" | "project" | "reconcile" {
    let reconciled = false;
    const changed = this.#guard(() =>
      this.#store.receive(
        bytes,
        (key, value) => {
          // Observations share the native writer clock with commands.
          // Reconcile the capture and validate its exact retained material
          // before accepting the clock needed by the next ordinary append.
          if (key.startsWith(capturePrefix)) return undefined;
          const { manifest, entries, parents, join } = unpackYjsCommand(
            key,
            value,
          );
          this.check?.(entries, this.#state.activation.protocol.genesisRoot[0]);
          this.#check(entries, join);
          const next = this.#state.history.prepare(manifest.ref, parents);
          const install = prepare(
            { manifest, entries, concurrent: next.concurrent },
            join,
          );
          if (!install) return undefined;
          return () => {
            this.#record(entries, join);
            install(next.commit());
          };
        },
        (preview) => {
          const staged = buildState(preview, this.check);
          return () => {
            this.#state = staged;
            this.#dirty = false;
            reconciled = true;
          };
        },
      ),
    );
    if (!changed) return "unchanged";
    return reconciled ? "reconcile" : "project";
  }

  /** Capture verified material as an observation, leaving the semantic root unchanged. */
  public capture(token: string, material: string): void {
    const { history, captures } = this.#state;
    const tips = history.tips();
    const root = history.join?.ref ?? tips[0]!;
    const bytes = new TextEncoder().encode(JSON.stringify([tips, material]));
    this.#guard(() =>
      this.#store.append(capturePrefix + token, bytes, () => {
        captures.set(token, { root, tips, material });
        this.#dirty = true;
      }),
    );
  }
  /** Look up an observation in this lineage. */
  public readCapture(token: string): Observation | undefined {
    this.#store.assertReady();
    return this.#state.captures.get(token);
  }

  /** Validate the other replica and its complete union before replacing the current store. */
  public mergeEncoded(bytes: Uint8Array): void {
    const other = YjsImmutableRunDocument.load(bytes, this.check);
    if (other.#state.rootBlock !== this.#state.rootBlock)
      throw new TypeError("Native documents have different root identity.");
    if (
      encodeRefValue(other.#state.activation.protocol.genesisRoot) !==
      encodeRefValue(this.#state.activation.protocol.genesisRoot)
    )
      throw new TypeError("Native documents have different replica lineage.");
    const store = this.#store.merged(bytes);
    const next = buildState(store, this.check);
    this.#store = store;
    this.#state = next;
    this.#dirty = false;
  }
  /** Detached native bytes for checkpoint or reconciliation. */
  public encode(): Uint8Array {
    return this.#store.encode();
  }
  /** Native writer for the mounted editing continuity check. */
  public writerId(): string {
    return this.#store.writerId();
  }
  /** Read isolated storage costs without exposing the mutable store. */
  public storageStats(): Record<string, number> {
    return this.#store.storageStats();
  }
  /** Copy the last update for peer transport and storage. */
  public lastUpdate(): Uint8Array {
    return this.#store.lastUpdate();
  }
  /** Verify the exact native receipt after ordinary delivery. */
  public hasUpdate(bytes: Uint8Array): boolean {
    return this.#store.hasUpdate(bytes);
  }
}
