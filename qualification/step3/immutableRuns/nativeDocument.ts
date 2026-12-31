import { CommandRegisters } from "./commandRegisters.js";
import * as A from "@automerge/automerge";
import { digest } from "lib0/hash/sha256";

import { isOrdinaryTextChange } from "../integrated/ordinaryEdit.js";
import { freshWriterActor } from "./writerActor.js";

import {
  parseBlockId,
  parseInlineContentId,
  type BlockId,
  type InlineContentId,
} from "../../../src/domain/index.js";
import {
  decodeStructuralPlacement,
  type StructuralPlacement,
  type StructuralPositionCodec,
} from "../../../src/carrier/index.js";
import {
  captureHistoricalState,
  decodeHistoricalState,
} from "../integrated/historicalState.js";
import type { IntegratedDocumentSnapshot } from "../integrated/carrier.js";
import type { QualificationPayloadSnapshot } from "../payload/carrier.js";
import type { QualificationOriginKind } from "../payload/carrier.js";
import { encodeEffectContext } from "../integrated/effectContext.js";
import {
  validateImmutableRunCommandsV1,
  validateImmutableRunSuffixV1,
  type ImmutableRunAuthoredOutputsV1,
  type ImmutableRunColdViewProviderV1,
  type ImmutableRunNativeDescriptorV1,
  type ImmutableRunNativeViewV1,
  type PreparedImmutableRunCommandV1,
} from "./commands.js";
import { ImmutableRunProtocolV1 } from "./protocol.js";
import {
  decodeImmutableRunPayloadOperationsV1,
  commitRecordV1,
  type CanonicalRecordEntry,
  type CommandBody,
  type DescriptorOutput,
  type RecordOrigin,
  type RecordRef,
  type StructuralOutput,
} from "./record.js";

import {
  ChangeMessageRecordIndexV1,
  encodeChangeMessageV1,
  decodeChangeMessageV1,
  commandStorageV1,
  decodeStoredPacksV1,
  COMMAND_BYTES_LAYOUT_V1,
  ROOT_BYTES_LAYOUT_V1,
  supportsRecordBytesV1,
  ROOT_BYTES_TAG_V1,
} from "./changeMessageRecords.js";
import { prepareRecordPacksV1 } from "./packedRecordStore.js";

function recordMessage(entries: readonly CanonicalRecordEntry[]) {
  return encodeChangeMessageV1(prepareRecordPacksV1(entries));
}
// A folded join is not a valid command in the original message layout.
const LAYOUT = "step3-immutable-runs-deferred-pair-v1";
const RUN_SOURCE_UNITS = 512;
const STRING_POSITION_CODEC: StructuralPositionCodec<string> = Object.freeze({
  encode(position: string): string {
    return position;
  },
  decode(encoded: string): string {
    return encoded;
  },
});

type Cell = Record<string, boolean>;
type Registry = Record<string, Cell>;

interface NativeMetadataSnapshot {
  readonly layout: string;
  readonly lineage: string;
  readonly rootBlock: string;
  readonly semanticRoot: string;
  readonly placements: ReadonlyMap<string, string>;
  readonly owners: ReadonlyMap<string, string>;
  readonly descriptors: ReadonlyMap<string, string>;
  readonly captures: ReadonlyMap<string, string>;
}

interface ValidatedCommandProvenance {
  readonly semanticRoot: RecordRef;
  readonly dependencyMetadata: NativeMetadataSnapshot;
  readonly outputs: ImmutableRunAuthoredOutputsV1;
}

/** Qualification-only recovery inputs and observations for one isolated open. */
export interface ImmutableRunRecovery {
  /** Trusted local repository identity, never supplied by a portable document. */
  readonly repository: object;
  /** Exact validator revision supported by this reader. */
  readonly validatorVersion: string;
  /** Local candidate only. Omit for full History verification. */
  readonly checkpoint?: {
    /** Detached local validation tables. */
    readonly bytes: Uint8Array;
    /** Native frontier covered by these tables. */
    readonly heads: readonly string[];
    /** Validator that issued the checkpoint. */
    readonly validatorVersion: string;
  };
  /** Actual validation attempts and historical command views, including failed attempts. */
  readonly trace: {
    /** Incoming changes visited by the native validator. */
    readonly validated: {
      /** Native change ID. */
      hash: string;
      /** Authored dependency frontier. */
      deps: string[];
    }[];
    /** Authored frontiers requiring a new historical view. */
    readonly reconstructed: string[][];
    /** Local readiness joins staged during recovery. */
    readonly generated: {
      /** Locally generated change ID. */
      hash: string;
      /** Input heads before reconciliation. */
      deps: string[];
    }[];
    /** Checkpoints actually consumed by the validator. */
    readonly reused: {
      /** Exact native prefix frontier. */
      heads: string[];
      /** Compatible validator that issued the reused facts. */
      validatorVersion: string;
    }[];
  };
  /** Disjoint decode and dependency-view intervals within the staged open. */
  readonly timings: {
    /** Time to load native History in milliseconds. */
    nativeDecodeMs: number;
    /** Time constructing authored views in milliseconds. */
    historicalViewMs: number;
  };
}

interface Prefix extends VerifiedFrontier {
  readonly validatorVersion: string;
}

interface VerifiedFrontier {
  readonly heads: string[];
  readonly records: RecordRef[];
  readonly metadata: Map<string, NativeMetadataSnapshot>;
  readonly provenance: Map<string, ValidatedCommandProvenance>;
  readonly rootVersions: Map<string, readonly string[] | null>;
}

// Model the repository's trusted index separately from its untrusted byte store.
// Only digests survive between opens. No provider, document or cursor is retained.
const receipts = new WeakMap<object, Set<string>>();
const fingerprint = (bytes: Uint8Array): string => digest(bytes).join(",");

function requireCompleteHistory(document: A.Doc<NativeState>): void {
  // Automerge can queue an out-of-order change without exposing it in the
  // applied heads or change list. A saved document must stand on its own.
  if (A.getMissingDeps(document, []).length !== 0)
    throw new TypeError("Document has missing native dependencies.");
}

function readPrefix(
  document: A.Doc<NativeState>,
  recovery: ImmutableRunRecovery,
): Prefix | undefined {
  const { checkpoint, validatorVersion, repository } = recovery;
  if (!checkpoint) return undefined;
  const bytes = new Uint8Array(checkpoint.bytes);
  if (!receipts.get(repository)?.has(fingerprint(bytes)))
    throw new TypeError("Unverified local checkpoint bytes.");
  // Exactly the private bytes emitted after successful validation in this
  // repository. No external JSON or import can supply these derived tables.
  const prefix = JSON.parse(
    new TextDecoder().decode(bytes),
    (_, value: unknown): unknown => {
      if (!value || typeof value !== "object") return value;
      if ("table" in value && Array.isArray(value.table))
        return new Map(value.table as [string, unknown][]);
      // The reviver visits children first. Restore the same immutability as
      // cold validation for every exposed Ref and nested command output.
      return Object.freeze(value);
    },
  ) as Prefix;
  if (
    checkpoint.validatorVersion !== validatorVersion ||
    prefix.validatorVersion !== validatorVersion ||
    JSON.stringify([...checkpoint.heads].sort()) !==
      JSON.stringify(prefix.heads) ||
    !A.hasHeads(document, prefix.heads)
  )
    throw new TypeError("Incompatible local checkpoint.");
  return prefix;
}

/** Mutable native cells shared by the trie and packed command writers. */
export interface ImmutableRunCommandMetadataV1 {
  /** Authored placements keyed by Block identity. */
  placements: Record<string, Record<string, boolean>>;
  /** Owning Block keyed by InlineContent identity. */
  owners: Record<string, Record<string, boolean>>;
  /** Payload descriptor keyed by InlineContent identity. */
  descriptors: Record<string, Record<string, boolean>>;
  /** Single cell naming the resulting semantic root. */
  semanticRoot: Record<string, boolean | Uint8Array>;
}

/** One ordinary command and its difference from the receiver's staged prefix. */
export interface NativeProjectionStep {
  /** Received command manifest. */
  readonly manifest: CanonicalRecordEntry;
  /** Received records from this change only. */
  readonly entries: readonly CanonicalRecordEntry[];
  /** Earlier staged or local roots absent from the author's dependencies. */
  readonly concurrent: readonly RecordRef[];
}

/** Private staged native receipt used only by the immutable-run adapter. */
export type NativeReceipt = {
  /** Next connection state. Advance the caller only on successful delivery. */
  readonly state: ReturnType<typeof A.initSyncState>;
  /** End of staged native receipt on the local monotonic clock. */
  readonly nativeReceivedAt: number;
} & (
  | {
      /** Acknowledgement, duplicate or a private wait for dependencies. */
      readonly kind: "unchanged";
    }
  | {
      /** Full staged validation required. */
      readonly kind: "reconcile";
      /** Adopt via the cold path. */
      reconcile(): void;
    }
  | {
      /** Candidate for local projection. */
      readonly kind: "project";
      /** Ordinary commands in native dependency order. */
      readonly commands: readonly NativeProjectionStep[];
      /** Incoming and locally required readiness records. */
      readonly joins: readonly CanonicalRecordEntry[];
      /** One semantic root after the entire packet. */
      readonly root: RecordRef;
      /** Publish after preparing the target index. */
      commit(): void;
      /** Use the cold path when the command shape is unsupported. */
      reconcile(): void;
    }
);

interface NativeState
  extends Record<string, unknown>, ImmutableRunCommandMetadataV1 {
  layout: Cell;
  lineage: Cell;
  rootBlock: Cell;
  captures: Registry;
}

/** Detached cold state returned after validating a native document. */
export interface ImmutableRunNativeActivationV1 {
  /** Whether ordinary delivery needs generation-local overlap counts at open. */
  readonly recoverOverlaps: boolean;
  /** Current single semantic readiness root. */
  readonly root: RecordRef;
  /** Validated immutable record entries. */
  readonly entries: readonly CanonicalRecordEntry[];
  /** Cold protocol model for the complete record set. */
  readonly protocol: ImmutableRunProtocolV1;
  /** Actual native provenance provider for closed-command validation. */
  readonly provider: ImmutableRunColdViewProviderV1;
}

/** Exact observation retained in native metadata. */
export interface ImmutableRunNativeCaptureV1 {
  /** Semantic root observed by the capture. */
  readonly root: RecordRef;
  /** Exact detached carrier-neutral material encoded by the adapter. */
  readonly material: string;
  /** Exact native heads observed before the metadata-only capture change. */
  readonly heads: readonly string[];
}

/** Failure after native publication was attempted, requiring derived-state recovery. */
export class ImmutableRunNativePublicationError extends Error {
  /**
   * Retains the original native or post-publication replay failure for diagnostics.
   *
   * @param cause - Failure raised after the native mutation boundary.
   */
  public constructor(cause: unknown) {
    super(
      "Immutable-run native publication failed; explicit recovery is required.",
      {
        cause,
      },
    );
    this.name = "ImmutableRunNativePublicationError";
  }
}

/**
 * Prepares the shared native registry and root writes for one semantic command.
 * Validate the manifest before entering Automerge, then apply the returned
 * writer in the same native change as the layout-specific record writes.
 */
export function prepareImmutableRunCommandMetadataV1(
  command: Pick<PreparedImmutableRunCommandV1, "manifest" | "nativeDelta">,
  marker: true | Uint8Array = true,
): (draft: ImmutableRunCommandMetadataV1) => void {
  const effect = command.manifest.record[7];
  if (effect === null) throw new TypeError("Command effect is missing.");
  const commandBody = command.manifest.record[10];
  if (!isCommandBody(commandBody))
    throw new TypeError("Command manifest body is invalid.");
  const replacementEffectId =
    commandBody[0] === "restore" ? undefined : JSON.stringify(effect);
  return (draft) => {
    for (const output of command.nativeDelta.structural) {
      if (output[0] === "placement")
        draft.placements[output[1]] = cell(output[2]);
      else if (output[0] === "inline-create")
        draft.owners[output[1]] = cell(output[2]);
    }
    for (const output of command.nativeDelta.descriptors)
      draft.descriptors[output[1]] = cell(
        encodeDescriptor(output, replacementEffectId),
      );
    draft.semanticRoot = { [encodeRef(command.manifest.ref)]: marker };
  };
}

/**
 * One qualification-private Automerge document for immutable-run records.
 *
 * @remarks The native layout is deliberately not selected by production code.
 * Scalar metadata is represented by a one-entry native map whose key is the
 * value. Only a tagged command in the byte variant may replace the semantic-root
 * marker with record bytes. Command publication replaces changed registry cells
 * and advances the semantic-root cell in one native change. Cold activation
 * enumerates native history and the complete record graph.
 */
export class AutomergeImmutableRunDocument {
  // Derived from the two current native tips. Never a physical record until
  // a command or a capture actually observes that pair.
  #deferred: CanonicalRecordEntry | undefined;
  private messageIndex: ChangeMessageRecordIndexV1;
  // Only a completed activation advances this frontier. Warm local changes
  // remain in the same untrusted suffix as incoming changes until admission.
  #verified: VerifiedFrontier | undefined;
  // Each local command writes its own manifest Ref to semanticRoot. Keep
  // just that pair until the next cold validation. Repeated peer packets
  // can be concurrent with the same long local suffix. Inspecting each
  // change for its root would also decode every native byte scalar again.
  // This index never authorizes an incoming command or a checkpoint.
  readonly #localRoots = new Map<string, RecordRef>();
  // Keep only the observed frontier and root. Reading a capture's native
  // change during delivery would also decode its full snapshot.
  #observed: { hash: string; root: RecordRef; heads: string[] } | undefined;
  private canonicalByUuid = new Map<string, string>();
  private activation: ImmutableRunNativeActivationV1 | undefined;
  // Cached sync frontier. May omit redundant acknowledgements of peer
  // joins. Never consulted for reads, user edits, saves or validation.
  #relay: A.Doc<NativeState> | undefined;
  // Keep an incomplete native exchange with its own connection only. The
  // caller replaces the opaque state on every send/receive. Dropping that
  // state releases the temporary fork without touching the live document.
  readonly #pending = new WeakMap<
    ReturnType<typeof A.initSyncState>,
    A.Doc<NativeState>
  >();
  private activeRunSourceUnits = RUN_SOURCE_UNITS;

  private constructor(private document: A.Doc<NativeState>) {
    this.messageIndex = new ChangeMessageRecordIndexV1(this.layout);
  }

  /** Creates one lineage with its genesis record in the native bootstrap change. */
  public static create(
    rootId: BlockId,
    paragraphRoutingVersion: 1 | 2 | 3 = 1,
    nativeRecordBytes: boolean | "all" = false,
  ): AutomergeImmutableRunDocument {
    parseBlockId(rootId);
    const lineage = crypto.randomUUID();
    const genesisId = crypto.randomUUID();
    const genesis = commitRecordV1([
      "coedit-step3-record",
      1,
      genesisId,
      "manifest",
      ["document"],
      null,
      null,
      ["bootstrap", "bootstrap"],
      genesisId,
      null,
      [
        "genesis",
        rootId,
        ["settings", paragraphRoutingVersion, RUN_SOURCE_UNITS],
        encodeEffectContext({ actorId: "bootstrap", effectId: "bootstrap" }),
      ],
    ]);
    const result = new AutomergeImmutableRunDocument(
      A.change(
        A.init<NativeState>({ actor: freshWriterActor(0) }),
        { message: recordMessage([genesis]) },
        (draft) => {
          Object.assign(draft, {
            layout: cell(
              nativeRecordBytes === "all"
                ? COMMAND_BYTES_LAYOUT_V1
                : nativeRecordBytes
                  ? ROOT_BYTES_LAYOUT_V1
                  : LAYOUT,
            ),
            lineage: cell(lineage),
            rootBlock: cell(rootId),
            semanticRoot: cell(encodeRef(genesis.ref)),
            placements: {},
            owners: {},
            descriptors: {},
            captures: {},
          });
        },
      ),
    );
    result.canonicalByUuid.set(genesis.record[2], genesis.canonical);
    return result;
  }

  /**
   * Cold-validate the exact saved local frontier before issuing a validation receipt.
   * The returned bytes supplement the native History and cannot replace it.
   */
  public static checkpoint(
    encoded: Uint8Array,
    repository: object,
    validatorVersion: string,
  ): Uint8Array {
    const document = A.load<NativeState>(encoded);
    const saved = A.getHeads(document).sort();
    const native = AutomergeImmutableRunDocument.activateLoaded(document);
    // A pair's virtual join is derived on every open. Only the two real
    // heads and committed records belong to the reusable prefix. Reject any
    // recovery that needed to author an as-yet unsaved native change.
    if (JSON.stringify(saved) !== JSON.stringify(native.heads()))
      throw new TypeError(
        "Save the settled native frontier before checkpointing.",
      );
    if (!native.#verified) throw new TypeError("Missing native provenance.");
    const prefix: Prefix = { ...native.#verified, validatorVersion };
    const bytes = new TextEncoder().encode(
      JSON.stringify(prefix, (_, value: unknown): unknown =>
        value instanceof Map ? { table: [...value] } : value,
      ),
    );
    const accepted = receipts.get(repository) ?? new Set<string>();
    accepted.add(fingerprint(bytes));
    receipts.set(repository, accepted);
    return bytes;
  }

  /** Loads bytes, reconciling concurrent readiness roots before cold activation. */
  public static load(
    encoded: Uint8Array,
    actor?: string,
    recovery?: ImmutableRunRecovery,
  ): AutomergeImmutableRunDocument {
    const start = recovery ? performance.now() : 0;
    const document = A.load<NativeState>(
      encoded,
      actor === undefined ? undefined : { actor },
    );
    if (recovery) recovery.timings.nativeDecodeMs = performance.now() - start;
    if (actor !== undefined)
      return AutomergeImmutableRunDocument.activateLoaded(document, recovery);
    // A fork can omit queued changes. Refuse missing dependencies before
    // choosing a writer through the public clone API. No change is authored.
    requireCompleteHistory(document);
    const writer = A.clone(document, {
      actor: freshWriterActor(A.stats(document).numActors),
    });
    return AutomergeImmutableRunDocument.activateLoaded(writer, recovery);
  }

  private static activateLoaded(
    document: A.Doc<NativeState>,
    recovery?: ImmutableRunRecovery,
  ): AutomergeImmutableRunDocument {
    requireCompleteHistory(document);
    const result = new AutomergeImmutableRunDocument(document);
    const inputHeads = A.getHeads(document);
    if (inputHeads.length > 1 && !deferredPair(document)) {
      assertHeader(document);
      const entries = collectRecords(document);
      const protocol = ImmutableRunProtocolV1.validate([...entries.values()]);
      result.document = reconcileSemanticRoots(document, protocol.maximalRoots);
      // Capture-only branches can already agree on a semantic root. Settle
      // their native heads before validation so the checked activation is
      // exactly the one consumed by the writable carrier.
      result.ensureOneNativeHead();
      if (recovery && result.document !== document)
        recovery.trace.generated.push({
          hash: A.getHeads(result.document)[0]!,
          deps: inputHeads,
        });
    }
    result.rebuildUuidIndex(result.activate(recovery).entries);
    return result;
  }

  /** Immutable layout identifier used by this private candidate. */
  public get layout(): string {
    return readCell(this.document.layout, "Layout");
  }

  /** Fresh private author identity for a loaded or branched carrier instance. */
  public freshReplicaUuid(): string {
    return crypto.randomUUID();
  }

  /** Bootstrap-selected experimental source chunk size. */
  public get runSourceUnits(): number {
    return this.activeRunSourceUnits;
  }

  /** Encodes complete native state. */
  public encode(): Uint8Array {
    return A.save(this.document);
  }

  /** Returns exact current native heads without exposing the document. */
  public heads(): readonly string[] {
    return Object.freeze([...A.getHeads(this.document)].sort());
  }

  /**
   * Publishes one prepared command atomically.
   *
   * @remarks The staged source-index replay is checked before native mutation
   * and committed only after the native change succeeds. Preparation errors
   * preserve the accepted state. A native or replay failure throws
   * {@link ImmutableRunNativePublicationError}; native state may already have
   * committed, so the caller must recover its derived state by cold validation.
   * No caller callback or native proxy crosses this boundary.
   */
  public publish(command: PreparedImmutableRunCommandV1): void {
    command.cacheReplay.assertCurrent();
    const pending = new Map<string, string>();
    const entries = this.#deferred
      ? [...command.entries, this.#deferred]
      : command.entries;
    for (const entry of entries) {
      const id = entry.record[2];
      const prior = pending.get(id) ?? this.canonicalByUuid.get(id);
      if (prior !== undefined && prior !== entry.canonical)
        throw new TypeError("Immutable record UUID equivocation detected.");
      if (pending.has(id))
        throw new TypeError("Prepared command repeats a record UUID.");
      pending.set(id, entry.canonical);
    }
    const packs = this.messageIndex.prepare(entries);
    const storage = commandStorageV1(this.layout, packs);
    const writeMetadata = prepareImmutableRunCommandMetadataV1(
      command,
      storage.marker,
    );
    try {
      const next = A.change(
        this.document,
        { message: storage.message },
        writeMetadata,
      );
      this.document = next;
      this.#deferred = undefined;
      this.#relay = this.document;
      const hash = A.getHeads(next)[0]!;
      this.messageIndex.adopt(hash, packs);
      this.activation = undefined;
      for (const [id, canonical] of pending)
        this.canonicalByUuid.set(id, canonical);
      command.cacheReplay.commit();
      this.#localRoots.set(hash, command.manifest.ref);
    } catch (error) {
      // Preparation failures above never reach this boundary. A native throw or
      // failed replay below it leaves derived state untrusted, even if the
      // immutable native document still denotes the previous accepted state.
      this.activation = undefined;
      throw new ImmutableRunNativePublicationError(error);
    }
  }

  /** Retains an observation as metadata without advancing the semantic root. */
  public capture(token: string, material: string): void {
    if (typeof token !== "string" || token.length === 0)
      throw new TypeError("Capture token is invalid.");
    if (this.readCapture(token) !== undefined)
      throw new TypeError("Capture token is already used.");
    const join = this.#deferred;
    const packs = this.messageIndex.prepare(join ? [join] : []);
    const root = join?.ref ?? decodeRef(readRoot(this.document));
    const heads = [...A.getHeads(this.document)].sort();
    const observation = JSON.stringify([root, material, heads]);
    try {
      this.document = A.change(
        this.document,
        { message: encodeChangeMessageV1(packs) },
        (draft) => {
          if (join) draft.semanticRoot = cell(encodeRef(join.ref));
          draft.captures[token] = cell(observation);
        },
      );
      this.#observed = { hash: A.getHeads(this.document)[0]!, root, heads };
      if (join) {
        this.messageIndex.adopt(A.getHeads(this.document)[0]!, packs);
        this.canonicalByUuid.set(join.record[2], join.canonical);
        this.#deferred = undefined;
      }
      this.#relay = this.document;
      this.activation = undefined;
    } catch (error) {
      this.activation = undefined;
      throw new ImmutableRunNativePublicationError(error);
    }
  }

  /** Resolves a retained observation through its closed native metadata cell. */
  public readCapture(token: string): ImmutableRunNativeCaptureV1 | undefined {
    const value = this.document.captures[token];
    if (value === undefined) return undefined;
    const parsed: unknown = JSON.parse(readCell(value, "Capture"));
    if (!Array.isArray(parsed) || parsed.length !== 3)
      throw new TypeError("Capture metadata is invalid.");
    const root = decodeRefValue(parsed[0]);
    if (typeof parsed[1] !== "string" || !isStringArray(parsed[2]))
      throw new TypeError("Capture metadata is invalid.");
    return Object.freeze({
      root,
      material: parsed[1],
      heads: Object.freeze([...parsed[2]]),
    });
  }

  private settlementParents(document: A.Doc<NativeState>, hash: string) {
    const change = A.inspectChange(document, hash)!;
    if (!change.ops.length) return change.deps;
    // Never suppress a capture that also commits the observed pair.
    if (change.deps.length < 2 || change.ops.length !== 2) return;
    const root = writtenRoot(document, hash);
    if (!root) return;
    const canonical = this.canonicalByUuid.get(root.root[0]);
    const record: unknown = canonical && JSON.parse(canonical);
    return Array.isArray(record) && record[3] === "join"
      ? change.deps
      : undefined;
  }

  // Derive the same advertisement frontier after live delivery, full
  // reconciliation and reopen. Otherwise one peer can advertise a join
  // that its counterpart keeps requesting despite identical saved heads.
  // Local commands and captures cache the full document directly.
  // Only peel a join of joins. Keep the first settlement over an edit or
  // capture, including every causal ancestor needed by a later real edit.
  private syncSource(): A.Doc<NativeState> {
    if (this.#deferred) return this.document;
    if (this.#relay) return this.#relay;
    const heads = A.getHeads(this.document);
    const pending = [...heads];
    const seen = new Set<string>();
    const frontier: string[] = [];
    while (pending.length) {
      const hash = pending.pop()!;
      if (seen.has(hash)) continue;
      seen.add(hash);
      const parents = this.settlementParents(this.document, hash);
      if (
        parents &&
        parents.length > 1 &&
        parents.every((h) => this.settlementParents(this.document, h))
      )
        pending.push(...parents);
      else frontier.push(hash);
    }
    this.#relay =
      frontier.length === heads.length && frontier[0] === heads[0]
        ? this.document
        : A.clone(A.view(this.document, frontier), {
            actor: A.getActorId(this.document),
          });
    return this.#relay;
  }

  /** Generate the next native packet without echoing idle join acknowledgements. */
  public generateSyncMessage(
    state: ReturnType<typeof A.initSyncState>,
  ): ReturnType<typeof A.generateSyncMessage> {
    const pending = this.#pending.get(state);
    const source = pending ?? this.syncSource();
    const [next, message] = A.generateSyncMessage(source, state);
    if (pending) this.#pending.set(next, pending);
    else if (message && source !== this.document) {
      // An unfiltered peer can offer joins omitted from our advertisement.
      // Do not request acknowledgements we already hold. Include only those
      // offered joins on this link, without echoing our own private joins.
      const known = A.decodeSyncMessage(message).need.filter((hash) =>
        A.hasHeads(this.document, [hash]),
      );
      if (known.length) {
        const reply = A.clone(
          A.view(this.document, [...A.getHeads(source), ...known]),
        );
        try {
          return A.generateSyncMessage(reply, state);
        } finally {
          A.free(reply);
        }
      }
    }
    return [next, message];
  }

  /**
   * Stage one real peer packet on an isolated native fork. Never publish a
   * queued dependency or infer the delivered records from sender-supplied IDs.
   * The carrier checks and prepares the affected indexes before committing.
   */
  public stageSync(
    state: ReturnType<typeof A.initSyncState>,
    message: A.SyncMessage,
    recoverOverlaps = false,
  ): NativeReceipt {
    const before = this.document;
    // Suppression is outbound only. A complete incoming edit can depend
    // on a locally saved join that we did not need to advertise.
    const pending = this.#pending.get(state);
    const fork = A.clone(pending ?? before, { actor: A.getActorId(before) });
    // Preserve the native dependency queue while bringing a deferred link
    // up to date with any intervening local edits or other peers' deliveries.
    const [received, next] = A.receiveSyncMessage(
      pending ? A.merge(fork, A.clone(before)) : fork,
      state,
      message,
    );
    const receipt = { state: next, nativeReceivedAt: performance.now() };
    if (A.getMissingDeps(received, []).length) {
      this.#pending.set(next, received);
      return { ...receipt, kind: "unchanged" as const };
    }
    const delta = A.getChangesMetaSince(received, A.getHeads(before));
    if (!delta.length) return { ...receipt, kind: "unchanged" as const };
    const reconcile = () => {
      if (this.document !== before) throw new Error("Stale native delivery.");
      this.mergeEncoded(A.save(received));
    };
    const bulk = { ...receipt, kind: "reconcile" as const, reconcile };
    const batch = this.projectableChanges(received, delta, recoverOverlaps);
    if (!batch) return bulk;
    const { commands, joins, added, root, join } = batch;
    // Two concurrent successors of the same pair can carry the same
    // semantic join. Only exact join duplicates can share an index slot.
    const ids = new Map<string, string>();
    for (const { record, canonical } of added) {
      const prior = ids.get(record[2]) ?? this.canonicalByUuid.get(record[2]);
      if (prior !== undefined && (record[3] !== "join" || prior !== canonical))
        return bulk;
      ids.set(record[2], canonical);
    }
    return {
      ...receipt,
      kind: "project" as const,
      reconcile,
      commands,
      joins,
      root,
      commit: () => {
        if (before !== this.document) throw new Error("Stale native delivery.");
        const settled = join ? publishJoin(received, join) : received;
        if (
          !batch.deferred &&
          (A.getHeads(settled).length !== 1 ||
            readRoot(settled) !== encodeRef(root))
        )
          throw new TypeError("Delivery did not settle at its projected root.");
        // Adopt the immutable namespace only after all fallible preparation.
        const packs = batch.changes.map(({ hash, entries }) => ({
          hash,
          packs: this.messageIndex.prepare(entries),
        }));
        if (join)
          packs.push({
            hash: A.getHeads(settled)[0]!,
            packs: this.messageIndex.prepare([join]),
          });
        for (const entry of packs)
          this.messageIndex.adopt(entry.hash, entry.packs);
        this.document = settled;
        this.#deferred = batch.deferred;
        this.#relay = joins.length ? undefined : settled;
        this.activation = undefined;
        for (const entry of added)
          this.canonicalByUuid.set(entry.record[2], entry.canonical);
      },
    };
  }

  // Walk the new native changes in dependency order. Never settle a prefix:
  // a later command may depend on a join already written by the sender.
  private projectableChanges(
    received: A.Doc<NativeState>,
    delta: ReturnType<typeof A.getChangesMetaSince>,
    recoverOverlaps: boolean,
  ) {
    const baseline = this.#verified;
    if (!baseline) return;
    const current = A.getHeads(this.document);
    const observed =
      current.length === 1 && current[0] === this.#observed?.hash
        ? this.#observed
        : undefined;
    let besideCapture = false;
    const remaining = new Set(delta.map(({ hash }) => hash));
    const commands: NativeProjectionStep[] = [];
    const joins: CanonicalRecordEntry[] = [];
    const added: CanonicalRecordEntry[] = [];
    const changes = [];
    const effects = new Set<string>();
    let previous:
      { hash: string; concurrent: readonly RecordRef[] } | undefined;
    const rootAt = (hash: string) => {
      // A validated capture over one head did not write semanticRoot.
      // Its unique native cell is still the parent's exact cell, even
      // when that parent itself captured a Version after a folded join.
      if (
        observed?.heads.length === 1 &&
        observed.heads[0] === hash &&
        !A.getConflicts(this.document, "semanticRoot")
      ) {
        const id = A.getObjectId(this.document.semanticRoot);
        if (id) return { id, root: observed.root };
      }
      const versions = baseline.rootVersions.get(hash);
      const metadata = baseline.metadata.get(hash);
      return metadata && versions?.length === 1
        ? { id: versions[0]!, root: decodeRef(metadata.semanticRoot) }
        : writtenRoot(received, hash);
    };
    for (const { hash, deps } of delta) {
      if (!deps.length || deps.some((dep) => remaining.has(dep))) return;
      const change = A.inspectChange(received, hash)!;
      const write = change.ops.find(
        (op) => op.obj === "_root" && op.key === "semanticRoot",
      );
      if (!write) return;
      const packet = ordinaryRecords(received, change);
      if (!packet) return;
      const { manifest, entries, folded, physical } = packet;
      changes.push({ hash, entries: physical });
      for (const entry of physical) added.push(entry);

      if (manifest.record[3] === "join") {
        // Pure settlement writes no user effect. Its inputs must be the
        // actual competing parent roots, with neither a hidden ancestor
        // nor an extra overwrite. Unusual dependency shapes use cold replay.
        if (!matchesIncomingJoin(received, change, write.pred, manifest))
          return;
        joins.push(manifest);
        previous = undefined;
      } else {
        const body = manifest.record[10];
        if (!isCommandBody(body)) return;
        const effect = JSON.stringify(manifest.record[7]);
        if (effects.has(effect)) return;
        effects.add(effect);
        let parents: string[];
        if (folded) {
          const pair = pairParents(received, change, folded);
          // Two predecessor cells alone cannot prove that neither parent
          // already includes the other. Cold replay checks maximal labels.
          if (
            !pair ||
            !sameRef(body[1], folded.ref) ||
            !concurrentParents(received, pair)
          )
            return;
          parents = pair;
        } else {
          // A retained writer can also list its own earlier change.
          // Both dependencies may carry the very same root object.
          const shared =
            observed?.heads.length === 1 ? observed.heads[0] : undefined;
          const prior =
            shared &&
            deps.includes(shared) &&
            rootAt(shared)?.id === write.pred[0]
              ? shared
              : deps.find((dep) => rootAt(dep)?.id === write.pred[0]);
          if (
            write.pred.length !== 1 ||
            !prior ||
            !sameRef(body[1], rootAt(prior)!.root)
          )
            return;
          parents = [prior];
        }
        // Only a single linear branch from the exact observed frontier
        // can ignore the local Version for text projection. The capture
        // itself remains a native parent of the eventual settlement.
        if (
          observed &&
          remaining.size === delta.length &&
          sameRef(body[1], observed.root) &&
          JSON.stringify([...parents].sort()) === JSON.stringify(observed.heads)
        )
          besideCapture = true;
        if (
          besideCapture &&
          commands.length &&
          (deps.length !== 1 || deps[0] !== previous?.hash)
        )
          return;
        let concurrent: readonly RecordRef[];
        if (previous && previous.hash === parents[0] && deps.length === 1) {
          // Consecutive edits on the same branch inherit the same
          // difference. Do not rediscover the remaining suffix per key.
          concurrent = previous.concurrent;
        } else {
          const missing: RecordRef[] = [];
          const doc =
            commands.length || joins.length ? received : this.document;
          for (const meta of A.getChangesMetaSince(doc, parents)) {
            if (remaining.has(meta.hash)) continue;
            // Roll back across activation only for an ordinary suffix
            // with reconstructed counts. No structural or routed history.
            if (deps.includes(meta.hash)) return;
            // After the first settlement this same validated capture is
            // an ancestor of our tip. It contributes no text facts. Keep
            // checking every missing change on both sides of it.
            if (
              (!observed || besideCapture) &&
              meta.hash === this.#observed?.hash
            )
              continue;
            if (besideCapture) return;
            if (baseline.metadata.has(meta.hash)) {
              // A validated capture or pure settlement contributes no
              // text of its own. Its command ancestors are visited
              // separately. A join folded into an edit must still count.
              if (
                meta.message !== ROOT_BYTES_TAG_V1 &&
                decodeChangeMessageV1(meta.message).every((pack) =>
                  pack.entries.every((entry) => entry.record[3] === "join"),
                )
              )
                continue;
              if (!recoverOverlaps || !ordinaryTip(received, meta.hash)) return;
            }
            const root =
              this.#localRoots.get(meta.hash) ??
              writtenRoot(received, meta.hash)?.root;
            if (!root) return;
            missing.push(root);
          }
          concurrent = missing;
        }
        if (folded) joins.push(folded);
        commands.push({ manifest, entries, concurrent });
        previous = { hash, concurrent };
      }
      remaining.delete(hash);
    }
    // Join-only acknowledgements need the idle-link suppression in reconcile.
    if (!commands.length) return;
    const tips: RecordRef[] = [];
    const heads = A.getHeads(received);
    if (
      besideCapture &&
      (!observed ||
        commands.length !== delta.length ||
        !previous ||
        heads.length !== 2 ||
        !heads.includes(observed.hash) ||
        !heads.includes(previous.hash))
    )
      return;
    for (const hash of heads) {
      if (besideCapture && hash === observed?.hash) continue;
      const cell = writtenRoot(received, hash);
      if (!cell) return;
      tips.push(cell.root);
    }
    // A capture may have committed the same pair as an incoming edit.
    // Its label is then an ancestor of the edit. Settle only maximal labels.
    // A valid peer may also have committed a standalone copy of the
    // join folded into an incoming edit. Its native tip is not maximal
    // in the semantic graph. Let cold replay compute the actual maxima.
    if (
      tips.length > 1 &&
      (hasCaptureTip(received) ||
        joins.some((join) => tips.some((tip) => sameRef(tip, join.ref))))
    )
      return;
    // The captured label is an ancestor of the last command. Keep just
    // that command as input, including when both wrote the same pair.
    const deferred = besideCapture ? undefined : deferredPair(received);
    const join =
      besideCapture || (tips.length > 1 && !deferred)
        ? joinRecord(received, tips)
        : undefined;
    if (join) {
      joins.push(join);
      added.push(join);
    }
    return {
      commands,
      joins,
      added,
      changes,
      root: deferred?.ref ?? join?.ref ?? tips[0]!,
      deferred,
      join,
    };
  }

  /**
   * Merges same-bootstrap state, validates its union and suffix, and joins heads
   * when more than one semantic root remains.
   */
  public mergeEncoded(encoded: Uint8Array): void {
    const remote = A.load<NativeState>(encoded);
    requireCompleteHistory(remote);
    assertBootstrap(this.document, remote);
    const before = collectRecords(this.document);
    // Staging must not turn each ordinary delivery into a new local writer.
    const staged = A.merge(
      A.clone(this.document, { actor: A.getActorId(this.document) }),
      remote,
    );
    const merged = collectRecords(staged);
    for (const [id, entry] of before) {
      if (merged.get(id)?.canonical !== entry.canonical)
        throw new TypeError("Merge removed or changed a committed record.");
    }
    const protocol = ImmutableRunProtocolV1.validate([...merged.values()]);
    const deferred = deferredPair(staged);
    const candidate = new AutomergeImmutableRunDocument(
      deferred ? staged : reconcileSemanticRoots(staged, protocol.maximalRoots),
    );
    if (!deferred) candidate.ensureOneNativeHead();
    const accepted = candidate.#validate(undefined, this.#verified);
    candidate.rebuildUuidIndex(accepted.entries);
    this.document = candidate.document;
    this.#deferred = candidate.#deferred;
    this.#relay = undefined;
    this.canonicalByUuid = candidate.canonicalByUuid;
    this.messageIndex = candidate.messageIndex;
    this.activeRunSourceUnits = candidate.activeRunSourceUnits;
    this.activation = candidate.activation;
    this.#verified = candidate.#verified;
    this.#localRoots.clear();
    this.#observed = candidate.#observed;
  }

  /** Performs complete layout, record, command, and native-provenance validation. */
  public activate(
    recovery?: ImmutableRunRecovery,
  ): ImmutableRunNativeActivationV1 {
    if (this.activation !== undefined) return this.activation;
    return this.#validate(
      recovery,
      recovery && readPrefix(this.document, recovery),
    );
  }

  #validate(
    recovery: ImmutableRunRecovery | undefined,
    prefix: VerifiedFrontier | undefined,
  ): ImmutableRunNativeActivationV1 {
    assertHeader(this.document);
    const namespace = collectRecordNamespace(this.document);
    this.messageIndex = namespace.index;
    const deferred = deferredPair(this.document);
    const entries = Object.freeze([
      ...namespace.records.values(),
      ...(deferred ? [deferred] : []),
    ]);
    const protocol = ImmutableRunProtocolV1.validate(entries);
    validateIdentityFacts(
      entries,
      readCell(this.document.rootBlock, "Root Block"),
    );
    const root = deferred?.ref ?? decodeRef(readRoot(this.document));
    if (
      protocol.maximalRoots.length !== 1 ||
      !sameRef(protocol.maximalRoots[0]!, root)
    )
      throw new TypeError(
        "Native document is not at one exact readiness root.",
      );
    if (prefix) {
      if (!A.hasHeads(this.document, prefix.heads))
        throw new TypeError("Validation frontier is not an ancestor.");
      for (const ref of prefix.records) {
        const current = namespace.records.get(ref[0]);
        if (!current || !sameRef(current.ref, ref))
          throw new TypeError("Checkpoint record changed or disappeared.");
      }
    }
    let staged: VerifiedFrontier | undefined;
    const provider = new NativeProvider(
      (frontier) => {
        staged = frontier;
      },
      this.document,
      entries,
      protocol,
      new Map(),
      namespace.byChange,
      deferred,
      prefix,
      recovery,
    );
    // Semantic outputs must be checked before a staged load/merge can become
    // the accepted native document, including writes hidden by later winners.
    // Like Yjs, start the ordinary replay cursor at genesis on a normal
    // command-byte open. An empty verified set skips no command. Keep
    // the instrumented full-recovery control independent of this path.
    if (prefix || (!recovery && this.layout === COMMAND_BYTES_LAYOUT_V1))
      validateImmutableRunSuffixV1(
        protocol,
        provider,
        new Set(prefix?.provenance.keys()),
      );
    else validateImmutableRunCommandsV1(protocol, provider);
    provider.finishRecovery();
    const heads = A.getHeads(this.document);
    this.#observed = undefined;
    if (heads.length === 1) {
      const hash = heads[0]!;
      const writes = extractCellWrites(
        A.inspectChange(this.document, hash)!,
        this.document.captures,
        "capture",
      );
      if (writes.size === 1) {
        const token = writes.keys().next().value!;
        const capture = this.readCapture(token)!;
        this.#observed = {
          hash,
          root: capture.root,
          heads: [...capture.heads].sort(),
        };
      }
    }
    this.#verified = staged;
    this.#localRoots.clear();
    this.#deferred = deferred;
    const recoverOverlaps = !protocol.routesAt(root).length;
    this.activation = Object.freeze({
      root,
      entries,
      protocol,
      provider,
      recoverOverlaps,
    });
    this.activeRunSourceUnits = protocol.runSourceUnits;
    return this.activation;
  }

  /** Returns the current winning placement encodings after header validation. */
  public placements(): ReadonlyMap<string, string> {
    assertHeader(this.document);
    return readRegistry(this.document.placements, "Placement");
  }

  /** Returns current immutable owner winners after header validation. */
  public owners(): ReadonlyMap<string, string> {
    assertHeader(this.document);
    return readRegistry(this.document.owners, "Owner");
  }

  /** Returns current descriptor winners after header validation. */
  public descriptors(): ReadonlyMap<string, ImmutableRunNativeDescriptorV1> {
    const result = new Map<string, ImmutableRunNativeDescriptorV1>();
    for (const [id, encoded] of readRegistry(
      this.document.descriptors,
      "Descriptor",
    ))
      result.set(id, decodeDescriptor(encoded));
    return result;
  }

  private ensureOneNativeHead(): void {
    if (A.getHeads(this.document).length <= 1) return;
    this.document = settle(this.document, (fork) =>
      A.emptyChange(fork, { time: 0, message: "[]" }),
    );
    this.activation = undefined;
  }

  private rebuildUuidIndex(entries: readonly CanonicalRecordEntry[]): void {
    this.canonicalByUuid = new Map(
      entries.map((entry) => [entry.record[2], entry.canonical]),
    );
  }
}

/** Reject ambiguous durable identities before exposing a joined command graph. */
export function validateIdentityFacts(
  entries: readonly CanonicalRecordEntry[],
  rootBlock: string,
): void {
  const blockIds = new Set<string>([rootBlock]);
  const inlineIds = new Set<string>();
  const createdInlineIds = new Set<string>();
  for (const entry of entries) {
    const scope = entry.record[4];
    if (scope[0] === "block") blockIds.add(scope[1]);
    else if (scope[0] === "inline") inlineIds.add(scope[1]);
    if (entry.record[3] !== "manifest") continue;
    const body = entry.record[10];
    if (!isCommandBody(body)) continue;
    for (const output of body[6]) {
      if (output[0] === "placement") blockIds.add(output[1]);
      else if (output[0] === "inline-create") {
        if (createdInlineIds.has(output[1]))
          throw new TypeError(
            "InlineContent identity has multiple creation facts.",
          );
        createdInlineIds.add(output[1]);
        inlineIds.add(output[1]);
        blockIds.add(output[2]);
      }
    }
  }
  for (const id of inlineIds)
    if (blockIds.has(id))
      throw new TypeError(
        "Durable identity is used as both Block and InlineContent.",
      );
}

class NativeProvider implements ImmutableRunColdViewProviderV1 {
  readonly #registers: CommandRegisters | undefined;
  readonly #versions = new Map<string, readonly string[] | null>();
  readonly #dependencies = new Map<string, string[]>();
  readonly #rootMetadata = new Map<string, NativeMetadataSnapshot>();
  readonly #metadataByChange = new Map<string, NativeMetadataSnapshot>();
  readonly #commandProvenance = new Map<string, ValidatedCommandProvenance>();

  public constructor(
    stage: (frontier: VerifiedFrontier) => void,
    private readonly document: A.Doc<NativeState>,
    entries: readonly CanonicalRecordEntry[],
    private readonly protocol: ImmutableRunProtocolV1,
    recordDepths: ReadonlyMap<string, number>,
    byChange: ReadonlyMap<string, readonly CanonicalRecordEntry[]>,
    deferred: CanonicalRecordEntry | undefined,
    prefix?: VerifiedFrontier,
    private recovery?: ImmutableRunRecovery,
  ) {
    this.#registers =
      readCell(document.layout, "Layout") === COMMAND_BYTES_LAYOUT_V1
        ? new CommandRegisters(protocol)
        : undefined;
    const entryByRef = new Map(
      entries.map((entry) => [encodeRef(entry.ref), entry]),
    );
    const rootVersions = this.#versions;
    const captureExpectedByRoot = new Map<
      string,
      IntegratedDocumentSnapshot<string>
    >();
    const labels = new Map<string, readonly RecordRef[]>();
    const captureTokens = new Set<string>();
    if (prefix) {
      for (const [hash, metadata] of prefix.metadata) {
        this.#metadataByChange.set(hash, metadata);
        labels.set(hash, [decodeRef(metadata.semanticRoot)]);
        this.#rootMetadata.set(metadata.semanticRoot, metadata);
        for (const token of metadata.captures.keys()) captureTokens.add(token);
      }
      for (const [hash, versions] of prefix.rootVersions)
        rootVersions.set(hash, versions);
      for (const [ref, evidence] of prefix.provenance) {
        this.#commandProvenance.set(ref, evidence);
        const key = encodeRef(evidence.semanticRoot);
        if (!this.#rootMetadata.has(key))
          this.#rootMetadata.set(key, evidence.dependencyMetadata);
      }
      recovery?.trace.reused.push({
        heads: [...prefix.heads],
        validatorVersion: recovery.validatorVersion,
      });
    }
    const changes = prefix
      ? A.getChangesSince(document, prefix.heads)
      : A.getAllChanges(document);
    for (const bytes of changes) {
      const change = A.decodeChange(bytes);
      if (
        recovery &&
        !recovery.trace.generated.some(({ hash }) => hash === change.hash)
      )
        recovery.trace.validated.push({
          hash: change.hash,
          deps: [...change.deps],
        });
      rejectHeaderMutation(change, labels.size === 0);
      const projected = this.projectMetadata(
        change,
        recordDepths,
        rootVersions,
      );
      const { metadata } = projected;
      let { dependencyMetadata } = projected;
      let dependencyLabels = maximalLabels(
        change.deps.flatMap((dependency) => {
          const values = labels.get(dependency);
          if (values === undefined)
            throw new TypeError("Native change dependency label is missing.");
          return values;
        }),
        protocol,
      );
      let manifests = byChange.get(change.hash);
      if (!manifests) throw new TypeError("Unaudited message");
      const folded =
        manifests.length > 1
          ? manifests.find((e) => e.record[3] === "join")
          : undefined;
      if (folded) {
        if (
          !manifests.some((e) => e.record[3] === "manifest") ||
          !sameRefSets(dependencyLabels, joinInputs(folded)) ||
          !pairParents(document, change, folded)
        )
          throw new TypeError("Folded join differs from the observed pair.");
        manifests = manifests.filter((entry) => entry !== folded);
        dependencyLabels = [folded.ref];
        dependencyMetadata = Object.freeze({
          ...dependencyMetadata,
          semanticRoot: encodeRef(folded.ref),
        });
        this.#rootMetadata.set(encodeRef(folded.ref), dependencyMetadata);
      }
      let tokens: readonly string[] = [];
      const roots = manifests.filter(
        (entry) => entry.record[3] === "manifest" || entry.record[3] === "join",
      );
      if (roots.length > 1)
        throw new TypeError(
          "One native change authored multiple semantic roots.",
        );
      let nextLabels = dependencyLabels;
      if (roots.length === 1) {
        const root = roots[0]!;
        requireRootWrite(change, document, encodeRef(root.ref));
        if (root.record[3] === "manifest") {
          const body = root.record[10];
          if (body[0] === "genesis") {
            if (manifests.length !== 1)
              throw new TypeError("Unexpected genesis records");
            if (change.deps.length !== 0 || dependencyLabels.length !== 0)
              throw new TypeError("Native genesis has dependencies.");
            if (typeof body[1] !== "string")
              throw new TypeError("Invalid genesis root.");
            if (
              body[3] !==
              encodeEffectContext({
                actorId: "bootstrap",
                effectId: "bootstrap",
              })
            )
              throw new TypeError("Invalid synthetic genesis context.");
            assertGenesis(change, root, body[1], metadata);
          } else {
            if (!isCommandBody(body) || dependencyLabels.length !== 1)
              throw new TypeError(
                "Command native dependencies lack one semantic label.",
              );
            if (!sameRef(body[1], dependencyLabels[0]!))
              throw new TypeError(
                "Command body rewinds its actual native dependency label.",
              );
            // Validate the complete native transaction before releasing its
            // decoded operations. Accepted providers retain only these facts,
            // so later independent validation cannot bypass native checks.
            const outputs = validateAuthoredOutputs(
              change,
              root,
              manifests,
              entryByRef,
              document,
              recordDepths,
            );
            // Automerge has already deduplicated identical change hashes.
            // A second authoring change cannot replace the first command's
            // dependency evidence, even when the record bytes are identical.
            if (this.#commandProvenance.has(encodeRef(root.ref)))
              throw new TypeError(
                "One manifest was authored by multiple native changes.",
              );
            if (recovery)
              this.#dependencies.set(encodeRef(root.ref), [...change.deps]);
            this.#commandProvenance.set(
              encodeRef(root.ref),
              Object.freeze({
                semanticRoot: dependencyLabels[0]!,
                dependencyMetadata,
                outputs,
              }),
            );
          }
        } else {
          if (manifests.length !== 1)
            throw new TypeError("Unexpected join records");
          const inputs = joinInputs(root);
          if (!sameRefSets(inputs, dependencyLabels))
            throw new TypeError(
              "Join inputs differ from maximal native dependency labels.",
            );
          if (change.ops.length === 2)
            validateCommandOps(change, document, [root], recordDepths, false);
          else {
            if (!pairParents(document, change, root))
              throw new TypeError(
                "Capture join differs from the observed pair.",
              );
            tokens = validateRootlessChange(change, document, [root.ref], true);
          }
        }
        nextLabels = Object.freeze([root.ref]);
      } else {
        if (manifests.length)
          throw new TypeError("Unexpected rootless records");
        tokens = validateRootlessChange(change, document, dependencyLabels);
      }
      for (const token of tokens) {
        if (captureTokens.has(token))
          throw new TypeError(
            "Native capture token was written more than once.",
          );
        captureTokens.add(token);
        const encoded = metadata.captures.get(token);
        if (encoded === undefined)
          throw new TypeError("Native capture metadata is missing.");
        const parsed: unknown = JSON.parse(encoded);
        if (!Array.isArray(parsed) || parsed.length !== 3)
          throw new TypeError("Capture metadata is invalid.");
        this.validateCaptureMaterial(
          parsed[1],
          decodeRefValue(parsed[0]),
          dependencyMetadata,
          captureExpectedByRoot,
        );
      }
      labels.set(change.hash, nextLabels);
      if (nextLabels.length !== 1)
        throw new TypeError(
          "Native change does not carry one readiness label.",
        );
      const selected = decodeRef(metadata.semanticRoot);
      if (!sameRef(selected, nextLabels[0]!))
        throw new TypeError(
          "Native semantic-root cell differs from its causal label.",
        );
      this.#rootMetadata.set(encodeRef(nextLabels[0]!), metadata);
    }
    if (deferred) {
      const heads = A.getHeads(document);
      const first = this.#metadataByChange.get(heads[0]!)!;
      const union = applyMetadataPatches(
        first,
        A.diff(document, [heads[0]!], heads),
      );
      this.#rootMetadata.set(
        encodeRef(deferred.ref),
        Object.freeze({
          ...union,
          semanticRoot: encodeRef(deferred.ref),
        }),
      );
    }
    const authored = new Set([
      ...this.#commandProvenance.keys(),
      encodeRef(protocol.genesisRoot),
      ...protocol.maximalRoots.map(encodeRef),
    ]);
    for (const entry of entries)
      if (
        (entry.record[3] === "manifest" || entry.record[3] === "join") &&
        !authored.has(encodeRef(entry.ref)) &&
        !this.#rootMetadata.has(encodeRef(entry.ref))
      )
        throw new TypeError("Semantic root record lacks native provenance.");
    stage({
      heads: A.getHeads(document).sort(),
      records: entries.filter((e) => e !== deferred).map((entry) => entry.ref),
      metadata: this.#metadataByChange,
      provenance: this.#commandProvenance,
      rootVersions: this.#versions,
    });
  }

  public finishRecovery(): void {
    this.recovery = undefined;
    this.#dependencies.clear();
  }

  public view(root: RecordRef): ImmutableRunNativeViewV1 {
    const metadata = this.#rootMetadata.get(encodeRef(root));
    if (metadata === undefined)
      throw new TypeError("Native root has no change.");
    return this.viewAt(root, metadata);
  }

  public authoredBase(manifest: RecordRef): Readonly<{
    semanticRoot: RecordRef;
    view: ImmutableRunNativeViewV1;
  }> {
    const { semanticRoot, dependencyMetadata } =
      this.requireProvenance(manifest);
    if (!sameRef(decodeRef(dependencyMetadata.semanticRoot), semanticRoot))
      throw new TypeError("Command dependency view has a different root cell.");
    const construct = (): ImmutableRunNativeViewV1 => {
      if (!this.recovery) return this.viewAt(semanticRoot, dependencyMetadata);
      const start = performance.now();
      const view = this.viewAt(semanticRoot, dependencyMetadata);
      this.recovery.timings.historicalViewMs += performance.now() - start;
      const deps = this.#dependencies.get(encodeRef(manifest));
      if (deps) this.recovery.trace.reconstructed.push([...deps]);
      return view;
    };
    // The full-recovery timing control includes every historical view.
    // The replay cursor only needs a view when its exact continuation ends.
    if (!this.recovery?.checkpoint && (this.recovery || !this.#registers))
      return Object.freeze({ semanticRoot, view: construct() });
    let view: ImmutableRunNativeViewV1 | undefined;
    return Object.freeze({
      semanticRoot,
      get view() {
        return (view ??= construct());
      },
    });
  }

  public authoredOutputs(manifest: RecordRef): ImmutableRunAuthoredOutputsV1 {
    if (sameRef(manifest, this.protocol.genesisRoot))
      return Object.freeze({
        structural: Object.freeze([]),
        descriptors: Object.freeze([]),
      });
    return this.requireProvenance(manifest).outputs;
  }

  public captureRoot(token: string): RecordRef | undefined {
    const value = A.getHeads(this.document)
      .map((h) => this.#metadataByChange.get(h)?.captures.get(token))
      .find((v) => v !== undefined);
    if (value === undefined) return undefined;
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) throw new TypeError("Capture is invalid.");
    return decodeRefValue(parsed[0]);
  }

  public resolveReferent(
    reference: string,
    manifest: RecordRef,
  ):
    | Readonly<{
        kind: "effect" | "capture";
        root: RecordRef;
        material?: string;
      }>
    | undefined {
    const { dependencyMetadata } = this.requireProvenance(manifest);
    const matches: {
      kind: "effect" | "capture";
      root: RecordRef;
      material?: string;
    }[] = [];
    const capture = dependencyMetadata.captures.get(reference);
    if (capture !== undefined) {
      const parsed: unknown = JSON.parse(capture);
      if (
        !Array.isArray(parsed) ||
        parsed.length !== 3 ||
        typeof parsed[1] !== "string"
      )
        throw new TypeError("Capture referent is invalid.");
      matches.push({
        kind: "capture",
        root: decodeRefValue(parsed[0]),
        material: parsed[1],
      });
    }
    try {
      const identity: unknown = JSON.parse(reference);
      if (
        Array.isArray(identity) &&
        identity.length === 2 &&
        typeof identity[0] === "string" &&
        typeof identity[1] === "string"
      ) {
        const base = this.authoredBase(manifest).view;
        const root = base.effectRoot(identity[0], identity[1]);
        if (root !== undefined) matches.push({ kind: "effect", root });
      }
    } catch {
      // A non-JSON string can still be an exact capture token.
    }
    if (matches.length > 1)
      throw new TypeError("Derivation reference is ambiguous.");
    const match = matches[0];
    return match === undefined ? undefined : Object.freeze(match);
  }

  private requireProvenance(manifest: RecordRef): ValidatedCommandProvenance {
    const provenance = this.#commandProvenance.get(encodeRef(manifest));
    if (provenance === undefined)
      throw new TypeError("Manifest is not authored by one native change.");
    return provenance;
  }

  /**
   * Projects only metadata through public diff patches. Record patches remain
   * subject to decoded-operation and record-graph validation, but are never
   * materialized into a historical native document view.
   */
  private projectMetadata(
    change: A.DecodedChange,
    recordDepths: ReadonlyMap<string, number>,
    rootVersions: Map<string, readonly string[] | null>,
  ): Readonly<{
    metadata: NativeMetadataSnapshot;
    dependencyMetadata: NativeMetadataSnapshot;
  }> {
    let dependency: NativeMetadataSnapshot;
    if (change.deps.length === 0) {
      dependency = emptyMetadataSnapshot();
    } else {
      const first = this.#metadataByChange.get(change.deps[0]!);
      if (first === undefined)
        throw new TypeError("Native metadata parent is missing.");
      dependency =
        change.deps.length === 1
          ? first
          : applyMetadataPatches(
              first,
              A.diff(this.document, [change.deps[0]!], [...change.deps]),
            );
    }
    const previousVersions =
      change.deps.length === 0
        ? []
        : change.deps.length === 1
          ? (rootVersions.get(change.deps[0]!) ?? null)
          : null;
    const rootOnly =
      previousVersions === null
        ? undefined
        : projectCompleteRootOverwrite(
            change,
            dependency,
            previousVersions,
            recordDepths,
          );
    const projected =
      rootOnly ??
      applyMetadataPatches(
        dependency,
        A.diff(this.document, [...change.deps], [change.hash]),
      );
    rootVersions.set(change.hash, nextRootVersions(change, previousVersions));
    assertMetadataSnapshot(projected);
    this.#metadataByChange.set(change.hash, projected);
    return { metadata: projected, dependencyMetadata: dependency };
  }

  private validateCaptureMaterial(
    material: unknown,
    root: RecordRef,
    metadata: NativeMetadataSnapshot,
    captureExpectedByRoot: Map<string, IntegratedDocumentSnapshot<string>>,
  ): void {
    if (typeof material !== "string")
      throw new TypeError("Capture material is invalid.");
    const actual = decodeHistoricalState(material, STRING_POSITION_CODEC);
    if (captureHistoricalState(actual, STRING_POSITION_CODEC) !== material)
      throw new TypeError("Capture material is not canonical.");
    const key = encodeRef(root);
    let expected = captureExpectedByRoot.get(key);
    if (expected === undefined) {
      expected = captureSnapshot(
        root,
        metadata,
        this.protocol,
        this.viewAt(root, metadata),
      );
      captureExpectedByRoot.set(key, expected);
    }
    if (!sameCaptureSnapshot(actual, expected))
      throw new TypeError("Capture material differs from its native root.");
  }

  private viewAt(
    root: RecordRef,
    metadata: NativeMetadataSnapshot,
  ): ImmutableRunNativeViewV1 {
    const descriptors =
      this.#registers?.descriptors(root) ??
      new Map(
        [...metadata.descriptors].map(([id, encoded]) => [
          id,
          decodeDescriptor(encoded),
        ]),
      );
    return commandView(
      root,
      this.protocol,
      metadata.rootBlock,
      metadata.owners,
      descriptors,
    );
  }
}

/** Project live tokens and effects from one exact closure, using the selected carrier registers. */
export function commandView(
  root: RecordRef,
  protocol: ImmutableRunProtocolV1,
  rootBlock: string,
  owners: ReadonlyMap<string, string>,
  descriptors: ReadonlyMap<string, ImmutableRunNativeDescriptorV1>,
): ImmutableRunNativeViewV1 {
  const rootBlockId = parseBlockId(rootBlock);
  const closure = protocol.closure(root);
  const blockIds = new Set<string>([rootBlockId]);
  const inlineIds = new Set<string>();
  const lives = new Map<string, RecordRef[]>();
  const retired = new Set<string>();
  const effects = new Map<string, RecordRef>();
  for (const entry of closure) {
    const record = entry.record;
    if (record[3] === "manifest" && record[7] !== null)
      effects.set(JSON.stringify(record[7]), entry.ref);
    if (record[4][0] === "block") blockIds.add(record[4][1]);
    if (record[4][0] === "inline") inlineIds.add(record[4][1]);
    if (record[3] === "live") {
      const [kind, id] = protocol.effectiveTokenScope(root, entry);
      const key = `${kind}:${id}`;
      const current = lives.get(key);
      if (current === undefined) lives.set(key, [entry.ref]);
      else current.push(entry.ref);
    } else if (record[3] === "retire") {
      const references = retireRefs(record[10]);
      for (const reference of references) retired.add(encodeRef(reference));
    }
  }
  const hasUnretiredToken = (
    kind: "block" | "inline",
    id: BlockId | InlineContentId,
  ): boolean =>
    (lives.get(`${kind}:${id}`) ?? []).some(
      (reference) => !retired.has(encodeRef(reference)),
    );
  return Object.freeze({
    root,
    rootBlockId,
    blockIdentities: () =>
      Object.freeze([...blockIds].map((id) => parseBlockId(id))),
    inlineIdentities: () =>
      Object.freeze([...inlineIds].map((id) => parseInlineContentId(id))),
    hasBlockIdentity: (id: string): boolean => blockIds.has(id),
    isBlockLive: (id: BlockId): boolean =>
      id === rootBlockId || hasUnretiredToken("block", id),
    hasInlineIdentity: (id: string): boolean => inlineIds.has(id),
    isInlineLive: (id: InlineContentId): boolean =>
      hasUnretiredToken("inline", id),
    ownerOf: (id: InlineContentId) => {
      const owner = owners.get(id);
      return owner === undefined ? undefined : parseBlockId(owner);
    },
    descriptorOf: (id: InlineContentId) => descriptors.get(id),
    liveTokens: (kind: "block" | "inline", id: BlockId | InlineContentId) =>
      Object.freeze(
        (lives.get(`${kind}:${id}`) ?? []).filter(
          (reference) => !retired.has(encodeRef(reference)),
        ),
      ),
    effectRoot: (actorId: string, effectId: string) =>
      effects.get(JSON.stringify([actorId, effectId])),
  });
}

function assertHeader(document: A.Doc<NativeState>): void {
  const layout = readCell(document.layout, "Layout");
  if (layout !== LAYOUT && !supportsRecordBytesV1(layout))
    throw new TypeError("Immutable-run native layout is invalid.");
  const lineage = readCell(document.lineage, "Lineage");
  if (!isUuid(lineage)) throw new TypeError("Native lineage is invalid.");
  parseBlockId(readCell(document.rootBlock, "Root Block"));
  if (
    Object.keys(document).sort().join(",") !==
    "captures,descriptors,layout,lineage,owners,placements,rootBlock,semanticRoot"
  )
    throw new TypeError("Immutable-run native root fields are invalid.");
}

function assertBootstrap(
  left: A.Doc<NativeState>,
  right: A.Doc<NativeState>,
): void {
  assertHeader(left);
  assertHeader(right);
  if (
    readCell(left.rootBlock, "Root Block") !==
    readCell(right.rootBlock, "Root Block")
  )
    throw new TypeError("Native documents have different root identity.");
  const leftRoots = bootstrapHashes(left);
  const rightRoots = bootstrapHashes(right);
  if (
    leftRoots.length !== 1 ||
    rightRoots.length !== 1 ||
    leftRoots[0] !== rightRoots[0]
  )
    throw new TypeError(
      "Native documents do not share the exact replica lineage.",
    );
}

function bootstrapHashes(document: A.Doc<NativeState>): readonly string[] {
  const hashes: string[] = [];
  for (const bytes of A.getAllChanges(document)) {
    const change = A.decodeChange(bytes);
    if (change.deps.length === 0) hashes.push(change.hash);
  }
  return hashes.sort();
}

// Validate the founding transaction itself. Inspecting only the latest native
// state would miss forged initial registries and writes obscured by successors.
function assertGenesis(
  change: A.DecodedChange,
  genesis: CanonicalRecordEntry,
  rootBlock: string,
  metadata: NativeMetadataSnapshot,
): void {
  const expected: Record<string, unknown> = {
    layout: cell(metadata.layout),
    lineage: cell(metadata.lineage),
    rootBlock: cell(rootBlock),
    semanticRoot: cell(encodeRef(genesis.ref)),
    placements: {},
    owners: {},
    descriptors: {},
    captures: {},
  };
  const pending = new Map<string, Record<string, unknown>>([
    ["_root", expected],
  ]);
  for (const [index, op] of change.ops.entries()) {
    const parent = pending.get(op.obj);
    if (!parent || !Object.hasOwn(parent, op.key) || op.pred.length !== 0)
      throw new TypeError("Unexpected native genesis write.");
    const value = parent[op.key];
    delete parent[op.key];
    if (value === true) {
      if (op.action !== "set" || op.value !== true)
        throw new TypeError("Invalid native genesis marker.");
    } else {
      if (op.action !== "makeMap")
        throw new TypeError("Invalid native genesis map.");
      pending.set(`${change.startOp + index}@${change.actor}`, plainMap(value));
    }
  }
  for (const map of pending.values())
    if (Object.keys(map).length)
      throw new TypeError("Incomplete native genesis.");
}

function rejectHeaderMutation(
  change: A.DecodedChange,
  bootstrap: boolean,
): void {
  if (bootstrap) return;
  const fixed = new Set([
    "layout",
    "lineage",
    "rootBlock",
    "records",
    "placements",
    "owners",
    "descriptors",
    "captures",
  ]);
  if (
    change.ops.some(
      (operation) => operation.obj === "_root" && fixed.has(operation.key),
    )
  )
    throw new TypeError("Immutable native header or registry was rewritten.");
}

function maximalLabels(
  supplied: readonly RecordRef[],
  protocol: ImmutableRunProtocolV1,
): readonly RecordRef[] {
  const unique = new Map(
    supplied.map((reference) => [encodeRef(reference), reference]),
  );
  const values = [...unique.values()];
  return Object.freeze(
    values
      .filter((candidate) =>
        values.every(
          (other) =>
            sameRef(candidate, other) ||
            !protocol
              .closure(other)
              .some((entry) => sameRef(entry.ref, candidate)),
        ),
      )
      .sort((left, right) => encodeRef(left).localeCompare(encodeRef(right))),
  );
}

function joinInputs(entry: CanonicalRecordEntry): readonly RecordRef[] {
  const body = entry.record[10];
  if (
    entry.record[3] !== "join" ||
    !Array.isArray(body) ||
    body.length !== 1 ||
    !Array.isArray(body[0])
  )
    throw new TypeError("Native join record is invalid.");
  return body[0].map(decodeRefValue);
}

function sameRefSets(
  left: readonly RecordRef[],
  right: readonly RecordRef[],
): boolean {
  const a = left.map(encodeRef).sort();
  const b = right.map(encodeRef).sort();
  return JSON.stringify(a) === JSON.stringify(b);
}

function validateRootlessChange(
  change: A.DecodedChange,
  document: A.Doc<NativeState>,
  dependencyLabels: readonly RecordRef[],
  folded = false,
): readonly string[] {
  if (change.ops.length === 0) return [];
  const writes = extractCellWrites(change, document.captures, "capture");
  if (
    change.ops.length !== writes.size * 2 + (folded ? 2 : 0) ||
    (folded && writes.size !== 1)
  )
    throw new TypeError("Rootless native change contains non-capture writes.");
  if (dependencyLabels.length !== 1)
    throw new TypeError(
      "Capture metadata lacks one semantic dependency label.",
    );
  // A retained writer can follow a different actor's settlement. Automerge
  // includes the writer's previous change in deps even when it is already
  // reachable from the observed head. Verify the maximal frontier, removing
  // only parents whose ancestry the native change graph actually proves.
  const heads = new Set(change.deps);
  if (heads.size > 1) {
    for (const parent of change.deps) {
      if (!heads.has(parent)) continue;
      const outside = new Set(
        A.getChangesMetaSince(document, [parent]).map(({ hash }) => hash),
      );
      for (const dep of heads)
        if (dep !== parent && !outside.has(dep)) heads.delete(dep);
    }
  }
  const expected = JSON.stringify([...heads].sort());
  for (const encoded of writes.values()) {
    const parsed: unknown = JSON.parse(encoded);
    if (
      !Array.isArray(parsed) ||
      parsed.length !== 3 ||
      !sameRef(decodeRefValue(parsed[0]), dependencyLabels[0]!) ||
      typeof parsed[1] !== "string" ||
      !isStringArray(parsed[2]) ||
      JSON.stringify([...parsed[2]].sort()) !== expected
    )
      throw new TypeError(
        "Capture metadata differs from its actual native frontier.",
      );
  }
  return Object.freeze([...writes.keys()]);
}

/** Validates all actual native command writes before retaining a detached summary. */
function validateAuthoredOutputs(
  change: A.DecodedChange,
  entry: CanonicalRecordEntry,
  authored: readonly CanonicalRecordEntry[],
  entryByRef: ReadonlyMap<string, CanonicalRecordEntry>,
  document: A.Doc<NativeState>,
  recordDepths: ReadonlyMap<string, number>,
): ImmutableRunAuthoredOutputsV1 {
  const body = entry.record[10];
  if (!isCommandBody(body))
    throw new TypeError("Native command manifest body is invalid.");
  const expectedRecords = commandEntries(entry, entryByRef);
  if (!sameEntries(authored, expectedRecords))
    throw new TypeError(
      "Command members and manifest were not authored in one native change.",
    );
  const placementWrites = extractCellWriteSequence(
    change,
    document.placements,
    "placement",
  );
  const ownerWrites = extractCellWrites(change, document.owners, "owner");
  const descriptorWrites = extractCellWrites(
    change,
    document.descriptors,
    "descriptor",
  );
  const structural: StructuralOutput[] = [];
  let placementIndex = 0;
  for (const output of body[6]) {
    if (output[0] === "block-delete") {
      const hasRetire = authored.some(
        (candidate) =>
          candidate.record[3] === "retire" &&
          candidate.record[4][0] === "block" &&
          candidate.record[4][1] === output[1],
      );
      if (!hasRetire)
        throw new TypeError("Block deletion lacks native retire fact.");
      structural.push(Object.freeze(["block-delete", output[1]]));
    } else if (output[0] === "placement") {
      const write = placementWrites[placementIndex++];
      if (write === undefined || write[0] !== output[1])
        throw new TypeError("Native placement output order is not exact.");
      structural.push(Object.freeze(["placement", write[0], write[1]]));
    } else {
      requireCellWrite(change, document.owners, output[1], output[2]);
      structural.push(
        Object.freeze([
          "inline-create",
          output[1],
          ownerWrites.get(output[1])!,
        ]),
      );
    }
  }
  const expectedPlacements = body[6]
    .filter((output) => output[0] === "placement")
    .map((output) => [output[1], output[2]]);

  const expectedOwners = new Map(
    body[6]
      .filter((output) => output[0] === "inline-create")
      .map((output) => [output[1], output[2]]),
  );
  if (
    JSON.stringify(placementWrites) !== JSON.stringify(expectedPlacements) ||
    !sameStringMaps(ownerWrites, expectedOwners)
  )
    throw new TypeError(
      "Native structural writes contain an extra or missing field.",
    );
  const effect = entry.record[7];
  if (effect === null) throw new TypeError("Command effect is missing.");
  const replacementEffectId =
    body[0] === "restore" ? undefined : JSON.stringify(effect);
  for (const output of body[7])
    requireCellWrite(
      change,
      document.descriptors,
      output[1],
      encodeDescriptor(output, replacementEffectId),
    );
  const expectedDescriptors = new Map(
    body[7].map((output) => [
      output[1],
      encodeDescriptor(output, replacementEffectId),
    ]),
  );
  if (!sameStringMaps(descriptorWrites, expectedDescriptors))
    throw new TypeError(
      "Native descriptor writes contain an extra or missing field.",
    );
  const descriptors = Object.freeze(
    body[7].map((output) =>
      descriptorOutputFromEncoded(output[1], descriptorWrites.get(output[1])!),
    ),
  );
  requireRootWrite(change, document, encodeRef(entry.ref));
  validateCommandOps(change, document, expectedRecords, recordDepths);
  return Object.freeze({
    structural: Object.freeze(structural),
    descriptors,
  });
}

function commandEntries(
  manifest: CanonicalRecordEntry,
  byRef: ReadonlyMap<string, CanonicalRecordEntry>,
): readonly CanonicalRecordEntry[] {
  const body = manifest.record[10];
  if (!isCommandBody(body))
    throw new TypeError("Native command manifest body is invalid.");
  const refs: RecordRef[] = [body[2], body[3]];
  if (body[4] !== null) refs.push(body[4]);
  for (const row of body[5])
    for (const reference of row[2]) refs.push(reference);
  refs.push(manifest.ref);
  return refs.map((reference) => {
    const entry = byRef.get(encodeRef(reference));
    if (entry === undefined)
      throw new TypeError("Command native member is absent.");
    return entry;
  });
}

function sameEntries(
  left: readonly CanonicalRecordEntry[],
  right: readonly CanonicalRecordEntry[],
): boolean {
  return (
    JSON.stringify(left.map((entry) => entry.key).sort()) ===
    JSON.stringify(right.map((entry) => entry.key).sort())
  );
}

/** Read the exact ordered writes; repeated replacements must observe their predecessor. */
function extractCellWriteSequence(
  change: A.DecodedChange,
  registry: Registry,
  label: string,
): readonly (readonly [string, string])[] {
  const registryId = A.getObjectId(registry);
  if (registryId === null)
    throw new TypeError(`Native ${label} registry lacks identity.`);
  const result: (readonly [string, string])[] = [];
  const previousByKey = new Map<string, string>();
  for (let index = 0; index < change.ops.length; index++) {
    const operation = change.ops[index]!;
    if (operation.action !== "makeMap" || operation.obj !== registryId)
      continue;
    const previous = previousByKey.get(operation.key);
    if (
      previous !== undefined &&
      (operation.pred.length !== 1 || operation.pred[0] !== previous)
    )
      throw new TypeError(
        `Native ${label} replacement does not observe its preceding write.`,
      );
    const objectId = `${change.startOp + index}@${change.actor}`;
    const values = change.ops.filter((candidate) => candidate.obj === objectId);
    if (
      values.length !== 1 ||
      values[0]!.action !== "set" ||
      values[0]!.value !== true
    )
      throw new TypeError(`Native ${label} cell is malformed.`);
    result.push(Object.freeze([operation.key, values[0]!.key]));
    previousByKey.set(operation.key, objectId);
  }
  return Object.freeze(result);
}

function extractCellWrites(
  change: A.DecodedChange,
  registry: Registry,
  label: string,
): ReadonlyMap<string, string> {
  const registryId = A.getObjectId(registry);
  if (registryId === null)
    throw new TypeError(`Native ${label} registry lacks identity.`);
  const result = new Map<string, string>();
  for (let index = 0; index < change.ops.length; index++) {
    const operation = change.ops[index]!;
    if (operation.action !== "makeMap" || operation.obj !== registryId)
      continue;
    if (result.has(operation.key))
      throw new TypeError(`Native ${label} cell is written twice.`);
    const objectId = `${change.startOp + index}@${change.actor}`;
    const values = change.ops.filter(
      (candidate) => candidate.action === "set" && candidate.obj === objectId,
    );
    if (values.length !== 1 || values[0]!.value !== true)
      throw new TypeError(`Native ${label} cell is malformed.`);
    result.set(operation.key, values[0]!.key);
  }
  return result;
}

function sameStringMaps(
  left: ReadonlyMap<string, string>,
  right: ReadonlyMap<string, string>,
): boolean {
  if (left.size !== right.size) return false;
  for (const [key, value] of left) if (right.get(key) !== value) return false;
  return true;
}

function requireCellWrite(
  change: A.DecodedChange,
  registry: Registry,
  id: string,
  encoded: string,
): void {
  const registryId = A.getObjectId(registry);
  if (registryId === null)
    throw new TypeError("Native registry lacks identity.");
  const index = change.ops.findIndex(
    (operation) =>
      operation.action === "makeMap" &&
      operation.obj === registryId &&
      operation.key === id,
  );
  if (index < 0)
    throw new TypeError("Manifest output lacks its native cell write.");
  const objectId = `${change.startOp + index}@${change.actor}`;
  if (
    !change.ops.some(
      (operation) =>
        operation.action === "set" &&
        operation.obj === objectId &&
        operation.key === encoded &&
        operation.value === true,
    )
  )
    throw new TypeError("Native cell value differs from the manifest output.");
}

// Read only the accepted change's root write. A full historical A.view
// would materialize the entire document just to recover this register.
function writtenRoot(document: A.Doc<NativeState>, hash: string) {
  const change = A.inspectChange(document, hash)!;
  const index = change.ops.findIndex(
    (op) => op.obj === "_root" && op.key === "semanticRoot",
  );
  if (index < 0) return;
  const id = `${change.startOp + index}@${change.actor}`;
  const marker = change.ops.find((op) => op.obj === id);
  return marker ? { id, root: decodeRef(marker.key) } : undefined;
}

// Only meaningful after the authored partition has been decoded and checked.
// Automerge exposes the scalar differently in decoded operations and in views.
function rootMarker(change: A.DecodedChange, value: unknown): boolean {
  return change.message === ROOT_BYTES_TAG_V1
    ? Array.isArray(value)
    : value === true;
}

function requireRootWrite(
  change: A.DecodedChange,
  document: A.Doc<NativeState>,
  encoded: string,
): void {
  const roots = change.ops
    .map((operation, index) => ({ operation, index }))
    .filter(
      ({ operation }) =>
        operation.obj === "_root" && operation.key === "semanticRoot",
    );
  if (roots.length !== 1 || roots[0]!.operation.action !== "makeMap")
    throw new TypeError(
      "Command did not advance the native root exactly once.",
    );
  const index = roots[0]!.index;
  const objectId = `${change.startOp + index}@${change.actor}`;
  const values = change.ops.filter(
    (operation) => operation.action === "set" && operation.obj === objectId,
  );
  if (
    values.length !== 1 ||
    values[0]!.key !== encoded ||
    !rootMarker(change, values[0]!.value)
  )
    throw new TypeError("Command native root differs from its manifest.");
  void document;
}

function validateCommandOps(
  change: A.DecodedChange,
  document: A.Doc<NativeState>,
  expectedRecords: readonly CanonicalRecordEntry[],
  recordDepths: ReadonlyMap<string, number>,
  allowRegistries = true,
): void {
  const allowed = new Set<number>();
  allowCellOps(change, "_root", "semanticRoot", allowed);
  if (allowRegistries) {
    for (const registry of [
      document.placements,
      document.owners,
      document.descriptors,
    ]) {
      const objectId = A.getObjectId(registry);
      if (objectId === null)
        throw new TypeError("Native registry lacks identity.");
      for (let index = 0; index < change.ops.length; index++) {
        const operation = change.ops[index]!;
        if (operation.action === "makeMap" && operation.obj === objectId)
          allowCellOps(
            change,
            objectId,
            operation.key,
            allowed,
            registry === document.placements,
          );
      }
    }
  }
  const expectedKeys = new Set(expectedRecords.map((entry) => entry.key));
  for (let index = 0; index < change.ops.length; index++) {
    const operation = change.ops[index]!;
    const depth = recordDepths.get(operation.obj);
    if (depth === undefined) continue;
    if (
      operation.action === "makeMap" &&
      depth < 32 &&
      /^[0-9a-f]$/.test(operation.key) &&
      recordDepths.get(`${change.startOp + index}@${change.actor}`) ===
        depth + 1
    )
      allowed.add(index);
    else if (
      operation.action === "set" &&
      depth === 32 &&
      operation.value === true &&
      expectedKeys.has(operation.key)
    )
      allowed.add(index);
  }
  if (allowed.size !== change.ops.length)
    throw new TypeError(
      "Command native change contains an extra or hidden delta.",
    );
}

function allowCellOps(
  change: A.DecodedChange,
  parentId: string,
  key: string,
  allowed: Set<number>,
  repeated = false,
): void {
  const indexes = change.ops
    .map((operation, index) => ({ operation, index }))
    .filter(
      ({ operation }) =>
        operation.action === "makeMap" &&
        operation.obj === parentId &&
        operation.key === key,
    );
  if (!repeated && indexes.length !== 1) return;
  for (const { index } of indexes) {
    const childId = `${change.startOp + index}@${change.actor}`;
    const children = change.ops
      .map((operation, childIndex) => ({ operation, childIndex }))
      .filter(
        ({ operation }) =>
          operation.action === "set" && operation.obj === childId,
      );
    if (children.length !== 1) return;
    const value = children[0]!.operation.value;
    if (
      parentId === "_root" && key === "semanticRoot"
        ? !rootMarker(change, value)
        : value !== true
    )
      return;
    allowed.add(index);
    allowed.add(children[0]!.childIndex);
  }
}

function collectRecords(
  document: A.Doc<NativeState>,
): Map<string, CanonicalRecordEntry> {
  return collectRecordNamespace(document).records;
}

/** Collects the semantic record union and its native provenance at one frontier. */
function collectRecordNamespace(document: A.Doc<NativeState>) {
  const layout = readCell(document.layout, "Layout");
  const index = new ChangeMessageRecordIndexV1(layout);
  const byChange = new Map<string, readonly CanonicalRecordEntry[]>();
  for (const bytes of A.getAllChanges(document)) {
    const change = A.decodeChange(bytes);
    const packs = decodeStoredPacksV1(change, layout);
    index.adopt(change.hash, packs);
    byChange.set(
      change.hash,
      packs.flatMap((pack) => pack.entries),
    );
  }
  const records = new Map(
    index.entries().map((entry) => [entry.record[2], entry]),
  );
  return { records, index, byChange };
}

function ordinaryRecords(
  received: A.Doc<NativeState>,
  change: A.DecodedChange,
) {
  const entries = decodeStoredPacksV1(
    change,
    readCell(received.layout, "Layout"),
  ).flatMap((pack) => pack.entries);
  const folded =
    entries.length > 1
      ? entries.find((e) => e.record[3] === "join")
      : undefined;
  const logical = folded ? entries.filter((e) => e !== folded) : entries;
  const packet = ordinaryManifest(received, change, logical, new Map());
  if (!packet || (folded && packet.manifest.record[3] !== "manifest")) return;
  return { ...packet, folded, physical: entries };
}

function ordinaryManifest(
  document: A.Doc<NativeState>,
  change: A.DecodedChange,
  entries: readonly CanonicalRecordEntry[],
  depths: ReadonlyMap<string, number>,
) {
  const only = entries[0];
  if (entries.length === 1 && only?.record[3] === "join") {
    if (change.ops.length !== 2) return; // Capture with folded join.
    requireRootWrite(change, document, encodeRef(only.ref));
    validateCommandOps(change, document, entries, depths, false);
    return { manifest: only, entries };
  }
  const manifest = entries.find((entry) => entry.record[3] === "manifest");
  const body = manifest?.record[10];
  if (
    !manifest ||
    !body ||
    !isCommandBody(body) ||
    body[0] !== "apply" ||
    !body[4] ||
    body[6].length ||
    body[7].length ||
    body[5].some((row) => row[0] !== "payload")
  )
    return;
  const byRef = new Map(entries.map((entry) => [encodeRef(entry.ref), entry]));
  if (!sameEntries(commandEntries(manifest, byRef), entries))
    throw new TypeError("Incoming command members differ.");
  requireRootWrite(change, document, encodeRef(manifest.ref));
  validateCommandOps(change, document, entries, depths, false);
  return { manifest, entries };
}

// Only two directly authored typing/correction tips are eligible. A capture,
// structural command or wider union keeps the original recovery path.
function deferredPair(doc: A.Doc<NativeState>, heads = A.getHeads(doc)) {
  if (heads.length !== 2) return;
  const tips: RecordRef[] = [];
  for (const hash of heads) {
    const tip = ordinaryTip(doc, hash);
    if (!tip) return;
    tips.push(tip);
  }
  if (sameRef(tips[0]!, tips[1]!)) return;
  return joinRecord(doc, tips, heads);
}

function ordinaryTip(doc: A.Doc<NativeState>, hash: string) {
  const change = A.inspectChange(doc, hash)!;
  const records = decodeStoredPacksV1(
    change,
    readCell(doc.layout, "Layout"),
  ).flatMap((p) => p.entries);
  const manifest = records.find((e) => e.record[3] === "manifest");
  const body = manifest?.record[10];
  if (
    !manifest ||
    !body ||
    !isCommandBody(body) ||
    body[0] !== "apply" ||
    !body[4] ||
    body[6].length ||
    body[7].length ||
    body[5].some((row) => row[0] !== "payload")
  )
    return;
  const effect = records.find((e) => sameRef(e.ref, body[4]!));
  if (!effect || effect.record[3] !== "payload-effect-v2") return;
  const payloads = decodeImmutableRunPayloadOperationsV1(
    effect.record[10][2] as string,
  ).map((r) => r.operation);
  if (!isOrdinaryTextChange({ payloads })) return;
  requireRootWrite(change, doc, encodeRef(manifest.ref));
  return manifest.ref;
}

// A retained writer can add a redundant dependency. Select the two overwritten
// native root cells, then check the observed labels and the exact pair ID.
function pairParents(
  doc: A.Doc<NativeState>,
  change: A.DecodedChange,
  join: CanonicalRecordEntry,
) {
  const pred = change.ops.find(
    (op) => op.obj === "_root" && op.key === "semanticRoot",
  )?.pred;
  if (pred?.length !== 2) return;
  const parents = change.deps.filter((h) => {
    const cell = writtenRoot(doc, h);
    return cell && pred.includes(cell.id);
  });
  // A third independent capture need not have written a root cell at all.
  // An extra dependency is harmless only if the pair already covers it.
  if (
    parents.length !== 2 ||
    (change.deps.length > 2 &&
      A.getChangesMetaSince(doc, parents).some(({ hash }) =>
        change.deps.includes(hash),
      ))
  )
    return;
  return deferredPair(doc, parents)?.canonical === join.canonical
    ? parents
    : undefined;
}

function matchesIncomingJoin(
  received: A.Doc<NativeState>,
  change: A.DecodedChange,
  predecessors: readonly string[],
  manifest: CanonicalRecordEntry,
): boolean {
  const { deps } = change;
  if (deps.length < 2 || deps.length !== predecessors.length) return false;
  const roots: RecordRef[] = [];
  for (const dep of deps) {
    const cell = writtenRoot(received, dep);
    // Native concurrency alone cannot establish semantic independence for
    // joins. An input label may also be folded into another input's ancestry,
    // even if this settlement is buried inside the packet. Only command tips
    // name independently authored effects. Reconcile all other inputs.
    if (!cell || !predecessors.includes(cell.id) || !ordinaryTip(received, dep))
      return false;
    roots.push(cell.root);
  }
  return (
    sameRefSets(roots, joinInputs(manifest)) &&
    concurrentParents(received, deps)
  );
}

function concurrentParents(
  received: A.Doc<NativeState>,
  parents: readonly string[],
): boolean {
  return parents.every((parent) => {
    const outside = new Set(
      A.getChangesMetaSince(received, [parent]).map(({ hash }) => hash),
    );
    return parents.every((other) => other === parent || outside.has(other));
  });
}

// Simultaneous receivers must author byte-identical settlement. Otherwise
// each peer answers the other's join with another join indefinitely. Derive
// a private, one-change actor and a v4-shaped record ID from the exact native
// frontier. Neither one represents a user. Version the encoding with the layout.
function settlementIdentity(
  document: A.Doc<NativeState>,
  heads = A.getHeads(document),
) {
  const seed = JSON.stringify([
    "coedit-settlement-1",
    readCell(document.layout, "Layout"),
    [...heads].sort(),
  ]);
  const bytes = digest(new TextEncoder().encode(seed));
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join(
    "",
  );
  const actor =
    A.stats(document).numActors.toString(16).padStart(14, "0") + hex;
  const uuid = [
    hex.slice(0, 8),
    hex.slice(8, 12),
    "4" + hex.slice(13, 16),
    ((bytes[8]! & 0x3f) | 0x80).toString(16) + hex.slice(18, 20),
    hex.slice(20, 32),
  ].join("-");
  return { actor, uuid };
}

// Keep the editing actor on the live document. The transient fork is only
// a public-API change builder and never becomes the carrier's writer.
function settle(
  document: A.Doc<NativeState>,
  author: (fork: A.Doc<NativeState>) => A.Doc<NativeState>,
): A.Doc<NativeState> {
  const { actor } = settlementIdentity(document);
  const fork = A.clone(document, { actor });
  try {
    const change = A.getLastLocalChange(author(fork));
    if (!change) throw new Error("Native settlement produced no change.");
    return A.applyChanges(document, [change])[0];
  } finally {
    A.free(fork);
  }
}

function publishJoin(
  document: A.Doc<NativeState>,
  join: CanonicalRecordEntry,
): A.Doc<NativeState> {
  return settle(document, (fork) =>
    A.change(fork, { time: 0, message: recordMessage([join]) }, (draft) => {
      draft.semanticRoot = cell(encodeRef(join.ref));
    }),
  );
}

function hasCaptureTip(doc: A.Doc<NativeState>) {
  const registry = A.getObjectId(doc.captures);
  return A.getHeads(doc).some((h) =>
    A.inspectChange(doc, h)!.ops.some((op) => op.obj === registry),
  );
}

function reconcileSemanticRoots(
  document: A.Doc<NativeState>,
  maximalRoots: readonly RecordRef[],
): A.Doc<NativeState> {
  // A capture or standalone settlement can share one logical base with
  // a successor. Publish the sole maximal label in either actor order
  // whenever distinct native root cells still compete.
  if (
    maximalRoots.length > 1 ||
    (maximalRoots.length === 1 &&
      A.getHeads(document).length > 1 &&
      (hasCaptureTip(document) ||
        A.getConflicts(document, "semanticRoot") !== undefined))
  ) {
    const join = joinRecord(document, maximalRoots);
    return publishJoin(document, join);
  }
  const [root] = maximalRoots;
  if (root !== undefined && readRoot(document) !== encodeRef(root))
    throw new TypeError("Native semantic root is not a maximal root.");
  return document;
}

function joinRecord(
  document: A.Doc<NativeState>,
  inputs: readonly RecordRef[],
  heads = A.getHeads(document),
): CanonicalRecordEntry {
  const { uuid } = settlementIdentity(document, heads);
  const sorted = [...inputs].sort((left, right) =>
    encodeRef(left).localeCompare(encodeRef(right)),
  );
  return commitRecordV1([
    "coedit-step3-record",
    1,
    uuid,
    "join",
    ["document"],
    null,
    null,
    null,
    null,
    null,
    [sorted],
  ]);
}

function encodeDescriptor(
  output: DescriptorOutput,
  replacementEffectId: string | undefined,
): string {
  return JSON.stringify([...output, replacementEffectId ?? null]);
}

function decodeDescriptor(encoded: string): ImmutableRunNativeDescriptorV1 {
  const value: unknown = JSON.parse(encoded);
  if (!Array.isArray(value) || typeof value[0] !== "string")
    throw new TypeError("Native descriptor is invalid.");
  if (value[0] === "text") {
    if (
      value.length !== 5 ||
      typeof value[2] !== "string" ||
      !(value[4] === null || typeof value[4] === "string")
    )
      throw new TypeError("Native text descriptor is invalid.");
    return Object.freeze({
      kind: "text",
      mediaType: value[2],
      generation: decodeRefValue(value[3]),
      replacementEffectId: value[4] === null ? undefined : (value[4] as string),
    });
  }
  if (
    value.length !== 6 ||
    value[0] !== "opaque" ||
    typeof value[2] !== "string" ||
    !Array.isArray(value[3]) ||
    !Array.isArray(value[4]) ||
    value[4].length !== 2 ||
    typeof value[4][0] !== "string" ||
    typeof value[4][1] !== "string" ||
    !(value[5] === null || typeof value[5] === "string")
  )
    throw new TypeError("Native opaque descriptor is invalid.");
  const bytes = value[3].map((byte) => {
    if (!Number.isInteger(byte) || byte < 0 || byte > 255)
      throw new TypeError("Native opaque byte is invalid.");
    return byte as number;
  });
  return Object.freeze({
    kind: "opaque",
    mediaType: value[2],
    bytes: Object.freeze(bytes),
    origin: Object.freeze({
      kind: qualificationOriginKind(value[4][0]),
      id: value[4][1],
    }),
    replacementEffectId: value[5] === null ? undefined : (value[5] as string),
  });
}

function descriptorOutputFromEncoded(
  inlineContentId: string,
  encoded: string,
): DescriptorOutput {
  const descriptor = decodeDescriptor(encoded);
  if (descriptor.kind === "text")
    return Object.freeze([
      "text",
      inlineContentId,
      descriptor.mediaType,
      descriptor.generation,
    ]);
  const origin: RecordOrigin = Object.freeze([
    descriptor.origin.kind,
    descriptor.origin.id,
  ]);
  return Object.freeze([
    "opaque",
    inlineContentId,
    descriptor.mediaType,
    descriptor.bytes,
    origin,
  ]);
}

function readRegistry(
  registry: Registry,
  label: string,
): ReadonlyMap<string, string> {
  const result = new Map<string, string>();
  for (const key of Object.keys(registry))
    result.set(key, readCell(registry[key], label));
  return result;
}

function cell(value: string): Cell {
  return { [value]: true };
}

function readRoot(document: A.Doc<NativeState>): string {
  const root = nativeMap(document.semanticRoot);
  const keys = Object.keys(root);
  if (
    keys.length === 1 &&
    root[keys[0]!] instanceof Uint8Array &&
    supportsRecordBytesV1(readCell(document.layout, "Layout"))
  )
    return keys[0]!;
  return readCell(root, "Semantic root");
}

function readCell(value: unknown, label: string): string {
  const candidate = nativeMap(value);
  const keys = Object.keys(candidate);
  if (keys.length !== 1 || candidate[keys[0]!] !== true)
    throw new TypeError(`${label} cell is invalid.`);
  return keys[0]!;
}

/** Track register versions only where their complete causal input is known. */
function nextRootVersions(
  change: A.DecodedChange,
  previous: readonly string[] | null,
): readonly string[] | null {
  if (previous === null) return null;
  const versions = new Set(previous);
  for (let index = 0; index < change.ops.length; index++) {
    const operation = change.ops[index]!;
    if (operation.obj !== "_root" || operation.key !== "semanticRoot") continue;
    for (const predecessor of operation.pred) versions.delete(predecessor);
    if (operation.action !== "del")
      versions.add(`${change.startOp + index}@${change.actor}`);
  }
  return Object.freeze([...versions]);
}

/**
 * A complete causal overwrite has no native winner choice to reproduce.
 *
 * Only the root cell and immutable record namespace may change here. Any other
 * operation, incomplete predecessor coverage, or unknown multi-parent frontier
 * uses the public native diff path instead. Decoded-operation and whole-command
 * checks still validate the resulting projection before it can be accepted.
 */
function projectCompleteRootOverwrite(
  change: A.DecodedChange,
  dependency: NativeMetadataSnapshot,
  versions: readonly string[],
  recordDepths: ReadonlyMap<string, number>,
): NativeMetadataSnapshot | undefined {
  if (change.deps.length !== 1) return undefined;
  const roots = change.ops
    .map((operation, index) => ({ operation, index }))
    .filter(
      ({ operation }) =>
        operation.obj === "_root" && operation.key === "semanticRoot",
    );
  if (roots.length !== 1) return undefined;
  const { operation, index } = roots[0]!;
  if (
    operation.action !== "makeMap" ||
    operation.pred.length !== versions.length ||
    !versions.every((version) => operation.pred.includes(version))
  )
    return undefined;
  const objectId = `${change.startOp + index}@${change.actor}`;
  const leaves = change.ops.filter((candidate) => candidate.obj === objectId);
  if (leaves.length !== 1) return undefined;
  const leaf = leaves[0]!;
  if (
    leaf.action !== "set" ||
    !rootMarker(change, leaf.value) ||
    leaf.pred.length !== 0
  )
    return undefined;
  if (
    change.ops.some(
      (candidate, candidateIndex) =>
        candidateIndex !== index &&
        candidate !== leaf &&
        !recordDepths.has(candidate.obj),
    )
  )
    return undefined;
  return Object.freeze({ ...dependency, semanticRoot: leaf.key });
}

function emptyMetadataSnapshot(): NativeMetadataSnapshot {
  return Object.freeze({
    layout: "",
    lineage: "",
    rootBlock: "",
    semanticRoot: "",
    placements: new Map(),
    owners: new Map(),
    descriptors: new Map(),
    captures: new Map(),
  });
}

function applyMetadataPatches(
  supplied: NativeMetadataSnapshot,
  patches: ReturnType<typeof A.diff>,
): NativeMetadataSnapshot {
  let layout = supplied.layout;
  let lineage = supplied.lineage;
  let rootBlock = supplied.rootBlock;
  let semanticRoot = supplied.semanticRoot;
  let placements = supplied.placements;
  let owners = supplied.owners;
  let descriptors = supplied.descriptors;
  let captures = supplied.captures;
  let copiedPlacements = false;
  let copiedOwners = false;
  let copiedDescriptors = false;
  let copiedCaptures = false;
  const writablePlacements = (): Map<string, string> => {
    if (!copiedPlacements) {
      placements = new Map(placements);
      copiedPlacements = true;
    }
    return placements as Map<string, string>;
  };
  const writableOwners = (): Map<string, string> => {
    if (!copiedOwners) {
      owners = new Map(owners);
      copiedOwners = true;
    }
    return owners as Map<string, string>;
  };
  const writableDescriptors = (): Map<string, string> => {
    if (!copiedDescriptors) {
      descriptors = new Map(descriptors);
      copiedDescriptors = true;
    }
    return descriptors as Map<string, string>;
  };
  const writableCaptures = (): Map<string, string> => {
    if (!copiedCaptures) {
      captures = new Map(captures);
      copiedCaptures = true;
    }
    return captures as Map<string, string>;
  };
  for (const patch of patches) {
    const [root, key, leaf, ...rest] = patch.path;
    if (root === "records") continue;
    if (typeof root !== "string" || rest.length !== 0)
      throw new TypeError("Native metadata patch path is invalid.");
    if (patch.action === "conflict") continue;
    if (patch.action !== "put")
      throw new TypeError("Native metadata patch action is invalid.");
    const value = patch.value;
    if (key === undefined) {
      if (!isMapPatchValue(value))
        throw new TypeError("Native metadata root patch is invalid.");
      if (root === "layout") layout = "";
      else if (root === "lineage") lineage = "";
      else if (root === "rootBlock") rootBlock = "";
      else if (root === "semanticRoot") semanticRoot = "";
      else if (root === "placements") {
        placements = new Map();
        copiedPlacements = true;
      } else if (root === "owners") {
        owners = new Map();
        copiedOwners = true;
      } else if (root === "descriptors") {
        descriptors = new Map();
        copiedDescriptors = true;
      } else if (root === "captures") {
        captures = new Map();
        copiedCaptures = true;
      } else throw new TypeError("Native metadata root is invalid.");
      continue;
    }
    if (typeof key !== "string")
      throw new TypeError("Native metadata key is invalid.");
    if (leaf === undefined) {
      if (root === "layout" && value === true) layout = key;
      else if (root === "lineage" && value === true) lineage = key;
      else if (root === "rootBlock" && value === true) rootBlock = key;
      else if (
        root === "semanticRoot" &&
        (value === true || value instanceof Uint8Array)
      )
        semanticRoot = key;
      else if (isMapPatchValue(value)) {
        if (root === "placements") writablePlacements().set(key, "");
        else if (root === "owners") writableOwners().set(key, "");
        else if (root === "descriptors") writableDescriptors().set(key, "");
        else if (root === "captures") writableCaptures().set(key, "");
        else throw new TypeError("Native metadata cell root is invalid.");
      } else {
        throw new TypeError("Native metadata cell patch is invalid.");
      }
      continue;
    }
    if (typeof leaf !== "string" || value !== true)
      throw new TypeError("Native metadata cell leaf is invalid.");
    if (root === "placements") writablePlacements().set(key, leaf);
    else if (root === "owners") writableOwners().set(key, leaf);
    else if (root === "descriptors") writableDescriptors().set(key, leaf);
    else if (root === "captures") writableCaptures().set(key, leaf);
    else throw new TypeError("Native metadata cell root is invalid.");
  }
  return Object.freeze({
    layout,
    lineage,
    rootBlock,
    semanticRoot,
    placements,
    owners,
    descriptors,
    captures,
  });
}

function assertMetadataSnapshot(snapshot: NativeMetadataSnapshot): void {
  if (
    snapshot.layout.length === 0 ||
    snapshot.lineage.length === 0 ||
    snapshot.rootBlock.length === 0 ||
    snapshot.semanticRoot.length === 0
  )
    throw new TypeError("Native metadata header is incomplete.");
  for (const registry of [
    snapshot.placements,
    snapshot.owners,
    snapshot.descriptors,
    snapshot.captures,
  ])
    for (const value of registry.values())
      if (value.length === 0)
        throw new TypeError("Native metadata cell is incomplete.");
}

function isMapPatchValue(value: unknown): boolean {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** Reconstruct the exact visible material at a retained frontier independently of warm caches. */
export function captureSnapshot(
  root: RecordRef,
  metadata: { readonly placements: ReadonlyMap<string, string> },
  protocol: ImmutableRunProtocolV1,
  view: ImmutableRunNativeViewV1,
): IntegratedDocumentSnapshot<string> {
  const blockLiveness = new Map<BlockId, boolean>();
  for (const id of view.blockIdentities?.() ?? [])
    blockLiveness.set(id, view.isBlockLive(id));
  const placements = new Map<BlockId, StructuralPlacement<string>>();
  for (const [id, encoded] of metadata.placements) {
    const blockId = parseBlockId(id);
    if (view.isBlockLive(blockId))
      placements.set(
        blockId,
        decodeStructuralPlacement(encoded, STRING_POSITION_CODEC),
      );
  }
  const inlineContentOwners = new Map<InlineContentId, BlockId>();
  const payloads = new Map<InlineContentId, QualificationPayloadSnapshot>();
  for (const inlineId of view.inlineIdentities?.() ?? []) {
    const owner = view.ownerOf(inlineId);
    const descriptor = view.descriptorOf(inlineId);
    if (
      owner === undefined ||
      descriptor === undefined ||
      !view.isInlineLive(inlineId) ||
      !view.isBlockLive(owner)
    )
      continue;
    inlineContentOwners.set(inlineId, owner);
    if (descriptor.kind === "opaque") {
      payloads.set(
        inlineId,
        Object.freeze({
          kind: "opaque",
          mediaType: descriptor.mediaType,
          bytes: new Uint8Array(descriptor.bytes),
          origin: descriptor.origin,
        }),
      );
    } else {
      const projection = protocol.projectGeneration(
        root,
        descriptor.generation,
      );
      payloads.set(
        inlineId,
        Object.freeze({
          kind: "text",
          mediaType: descriptor.mediaType,
          text: projection.text,
          spans: Object.freeze(
            projection.spans.map((span) =>
              Object.freeze({
                text: span.text,
                origin: Object.freeze({
                  kind: qualificationOriginKind(span.origin.kind),
                  id: span.origin.id,
                }),
              }),
            ),
          ),
        }),
      );
    }
  }
  return Object.freeze({
    rootId: view.rootBlockId,
    blockLiveness,
    placements,
    inlineContentOwners,
    payloads,
  });
}

/** Compare retained values independently of map enumeration order. */
export function sameCaptureSnapshot(
  left: IntegratedDocumentSnapshot<string>,
  right: IntegratedDocumentSnapshot<string>,
): boolean {
  return (
    left.rootId === right.rootId &&
    sameMap(left.blockLiveness, right.blockLiveness) &&
    sameSemanticMap(left.placements, right.placements) &&
    sameMap(left.inlineContentOwners, right.inlineContentOwners) &&
    samePayloadMaps(left.payloads, right.payloads)
  );
}

function sameMap<Value>(
  left: ReadonlyMap<string, Value>,
  right: ReadonlyMap<string, Value>,
): boolean {
  if (left.size !== right.size) return false;
  for (const [key, value] of left) if (right.get(key) !== value) return false;
  return true;
}

function samePayloadMaps(
  left: ReadonlyMap<InlineContentId, QualificationPayloadSnapshot>,
  right: ReadonlyMap<InlineContentId, QualificationPayloadSnapshot>,
): boolean {
  if (left.size !== right.size) return false;
  for (const [id, payload] of left) {
    const other = right.get(id);
    if (other === undefined || payload.kind !== other.kind) return false;
    if (
      payload.mediaType !== other.mediaType ||
      (payload.kind === "opaque" &&
        (other.kind !== "opaque" ||
          payload.origin.kind !== other.origin.kind ||
          payload.origin.id !== other.origin.id ||
          !sameBytes(payload.bytes, other.bytes)))
    )
      return false;
    if (
      payload.kind === "text" &&
      (other.kind !== "text" ||
        payload.text !== other.text ||
        payload.spans.length !== other.spans.length ||
        payload.spans.some(
          (span, index) =>
            span.text !== other.spans[index]!.text ||
            span.origin.kind !== other.spans[index]!.origin.kind ||
            span.origin.id !== other.spans[index]!.origin.id,
        ))
    )
      return false;
  }
  return true;
}

function sameBytes(left: Uint8Array, right: Uint8Array): boolean {
  return (
    left.length === right.length &&
    left.every((value, index) => value === right[index])
  );
}

function sameSemanticMap<Value>(
  left: ReadonlyMap<string, Value>,
  right: ReadonlyMap<string, Value>,
): boolean {
  if (left.size !== right.size) return false;
  for (const [key, value] of left)
    if (JSON.stringify(right.get(key)) !== JSON.stringify(value)) return false;
  return true;
}

function nativeMap(value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value))
    throw new TypeError("Native value is not a map.");
  return value as Record<string, unknown>;
}

function plainMap(value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value))
    throw new TypeError("Plain record prefix is invalid.");
  return value as Record<string, unknown>;
}

function encodeRef(ref: RecordRef): string {
  return JSON.stringify(ref);
}

function decodeRef(encoded: string): RecordRef {
  return decodeRefValue(JSON.parse(encoded));
}

function decodeRefValue(value: unknown): RecordRef {
  if (
    !Array.isArray(value) ||
    value.length !== 2 ||
    !isUuid(value[0]) ||
    typeof value[1] !== "string" ||
    !/^[0-9a-f]{64}$/.test(value[1])
  )
    throw new TypeError("Record Ref is invalid.");
  return Object.freeze([value[0], value[1]]);
}

function isUuid(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(
      value,
    )
  );
}

function isStringArray(value: unknown): value is string[] {
  return (
    Array.isArray(value) && value.every((entry) => typeof entry === "string")
  );
}

function sameRef(left: RecordRef, right: RecordRef): boolean {
  return left[0] === right[0] && left[1] === right[1];
}

function isCommandBody(
  value: CanonicalRecordEntry["record"][10],
): value is CommandBody {
  return (
    Array.isArray(value) &&
    value.length === 8 &&
    (value[0] === "apply" || value[0] === "restore")
  );
}

function retireRefs(
  value: CanonicalRecordEntry["record"][10],
): readonly RecordRef[] {
  if (!Array.isArray(value) || value.length !== 1 || !Array.isArray(value[0]))
    throw new TypeError("Native retire body is invalid.");
  return value[0].map(decodeRefValue);
}

function qualificationOriginKind(value: string): QualificationOriginKind {
  if (
    value !== "human" &&
    value !== "imported" &&
    value !== "automation" &&
    value !== "ai" &&
    value !== "unknown"
  )
    throw new TypeError("Native descriptor Origin is invalid.");
  return value;
}
