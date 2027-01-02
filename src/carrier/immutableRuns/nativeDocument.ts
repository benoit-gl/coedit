import {
  parseBlockId,
  parseInlineContentId,
  type BlockId,
  type InlineContentId,
} from "../../domain/index.js";
import {
  decodeStructuralPlacement,
  type StructuralPlacement,
  type StructuralPositionCodec,
} from "../structure.js";
import type { IntegratedDocumentSnapshot } from "../integrated/carrier.js";
import type { QualificationPayloadSnapshot } from "../payload/carrier.js";
import type { QualificationOriginKind } from "../payload/carrier.js";
import {
  type ImmutableRunColdViewProviderV1,
  type ImmutableRunNativeDescriptorV1,
  type ImmutableRunNativeViewV1,
} from "./commands.js";
import type { ImmutableRunProtocolV1 } from "./protocol.js";
import {
  type CanonicalRecordEntry,
  type CommandBody,
  type RecordRef,
} from "./record.js";

const STRING_POSITION_CODEC: StructuralPositionCodec<string> = Object.freeze({
  encode(position: string): string {
    return position;
  },
  decode(encoded: string): string {
    return encoded;
  },
});

/** One ordinary command and its difference from the receiver's staged prefix. */
export interface NativeProjectionStep {
  /** Received command manifest. */
  readonly manifest: CanonicalRecordEntry;
  /** Received records from this change only. */
  readonly entries: readonly CanonicalRecordEntry[];
  /** Earlier staged or local roots absent from the author's dependencies. */
  readonly concurrent: readonly RecordRef[];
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

function encodeRef(ref: RecordRef): string {
  return JSON.stringify(ref);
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
