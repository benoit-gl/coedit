import {
  isCanonicalUuidV4,
  parseInlineContentId,
  parseBlockId,
  type BlockId,
  type InlineContentId,
} from "../../../src/domain/index.js";
import type { IntegratedPayloadChange } from "../integrated/carrier.js";
import type { QualificationTextSpan } from "../payload/carrier.js";
import type {
  ImmutableRunNativeViewV1,
  ImmutableRunPreparedTransitionScopeV1,
  ImmutableRunPreparedTransitionV1,
} from "./commands.js";
import type {
  ImmutableRunGenerationProjectionV1,
  ImmutableRunProtocolV1,
} from "./protocol.js";
import type { StructuralOutput } from "./record.js";

const prefix = "coedit-step3-copy:";

/** Narrow a retained reference to one entity or one exact text interval. */
export function copyReference(
  capture: string,
  id: InlineContentId,
  range?: readonly [number, number],
): string {
  const result = prefix + JSON.stringify([capture, id, ...(range ?? [])]);
  readCopyReference(result);
  return result;
}

/** Unpack a private location. Unqualified historical references keep the original lookup. */
export function readCopyReference(reference: string):
  | {
      /** Retained observation token to resolve at the authoring frontier. */
      readonly capture: string;
      /** One live source entity at this observation. */
      readonly id: InlineContentId;
      /** Inclusive UTF-16 start, omitted for a whole entity. */
      readonly start?: number;
      /** Exclusive UTF-16 end, omitted for a whole entity. */
      readonly end?: number;
    }
  | undefined {
  if (!reference.startsWith(prefix)) return;
  const fields: unknown = JSON.parse(reference.slice(prefix.length));
  if (
    !Array.isArray(fields) ||
    (fields.length !== 2 && fields.length !== 4) ||
    typeof fields[0] !== "string" ||
    !isCanonicalUuidV4(fields[0]) ||
    typeof fields[1] !== "string"
  )
    throw new TypeError("Malformed copy reference.");
  const capture = fields[0],
    id = parseInlineContentId(fields[1]);
  const start: unknown = fields[2],
    end: unknown = fields[3];
  if (fields.length === 2) return { capture, id };
  if (
    typeof start !== "number" ||
    !Number.isSafeInteger(start) ||
    start < 0 ||
    typeof end !== "number" ||
    !Number.isSafeInteger(end) ||
    end <= start
  )
    throw new TypeError("Malformed copy interval.");
  return { capture, id, start, end };
}

/** A capture or effect resolved at the author's dependency frontier. */
export interface ImmutableRunCopySourceV1 {
  /** Exact retained token or actor/effect identity named by the context. */
  readonly reference: string;
  /** Ownership, liveness and payload selection at the named Version. */
  readonly view: ImmutableRunNativeViewV1;
  /** Validated source graph containing the named root. */
  readonly protocol: ImmutableRunProtocolV1;
}

function* liveSources(view: ImmutableRunNativeViewV1) {
  for (const inlineContentId of view.inlineIdentities?.() ?? []) {
    const blockId = view.ownerOf(inlineContentId);
    if (
      blockId !== undefined &&
      view.isBlockLive(blockId) &&
      view.isInlineLive(inlineContentId)
    )
      yield {
        blockId,
        inlineContentId,
        descriptor: view.descriptorOf(inlineContentId),
      };
  }
}

function newDestination(
  view: ImmutableRunNativeViewV1,
  structural: readonly StructuralOutput[],
  id: InlineContentId,
): BlockId {
  const creation = structural.at(-1);
  const placement = structural[0];
  if (
    creation?.[0] !== "inline-create" ||
    creation[1] !== id ||
    view.hasInlineIdentity(id) ||
    !(
      structural.length === 1 ||
      (structural.length === 2 &&
        placement?.[0] === "placement" &&
        placement[1] === creation[2] &&
        !view.hasBlockIdentity(placement[1]))
    )
  )
    throw new TypeError("Entity copy requires one fresh destination.");
  return parseBlockId(creation[2]);
}

/**
 * Verify opaque derivation at authoring and replay. The context identifies a
 * retained root and the replacement identifies exactly one live value there.
 * No text generation or Range transition is created for opaque bytes.
 */
export function verifyOpaqueCopy(
  source: ImmutableRunCopySourceV1,
  destination: ImmutableRunNativeViewV1,
  structural: readonly StructuralOutput[],
  payloads: readonly IntegratedPayloadChange[],
): void {
  const copy = payloads[0];
  if (payloads.length !== 1 || copy?.kind !== "replace-opaque")
    throw new TypeError("Opaque copy requires one complete replacement.");
  newDestination(destination, structural, copy.inlineContentId);
  let found = false;
  const location = readCopyReference(source.reference);
  if (location?.start !== undefined)
    throw new TypeError("Opaque copy cannot name a text interval.");
  for (const { inlineContentId, descriptor } of liveSources(source.view)) {
    if (location && inlineContentId !== location.id) continue;
    if (
      descriptor?.kind !== "opaque" ||
      descriptor.mediaType !== copy.mediaType ||
      descriptor.origin.id !== copy.origin.id ||
      descriptor.origin.kind !== copy.origin.kind ||
      descriptor.bytes.length !== copy.bytes.length ||
      !descriptor.bytes.every((byte, offset) => byte === copy.bytes[offset])
    )
      continue;
    if (found) throw new TypeError("Opaque copy source is ambiguous.");
    found = true;
  }
  if (!found) throw new TypeError("Opaque copy source is missing.");
}

function matchesOrigins(
  projection: ImmutableRunGenerationProjectionV1,
  start: number,
  spans: readonly QualificationTextSpan[],
): boolean {
  let offset = start;
  for (const span of spans) {
    for (let index = 0; index < span.text.length; index++) {
      const origin = projection.units[offset++]!.origin;
      if (origin.id !== span.origin.id || origin.kind !== span.origin.kind)
        return false;
    }
  }
  return true;
}

/**
 * Resolve one exact attributed source interval for a contiguous private paste
 * or a complete new text entity. Only newly authored runs carry the mapping.
 * A leading deletion replaces the selection in the same command.
 */
export function inferTextCopy(
  source: ImmutableRunCopySourceV1,
  destination: ImmutableRunNativeViewV1,
  structural: readonly StructuralOutput[],
  payloads: readonly IntegratedPayloadChange[],
): ImmutableRunPreparedTransitionV1 {
  const first = payloads[0];
  if (!first || first.kind === "replace-opaque")
    throw new TypeError("Text copy requires a destination.");
  const id = first.inlineContentId;
  const entity = first.kind === "replace-text";
  let blockId: BlockId;
  let mediaType: string;
  if (entity) {
    blockId = newDestination(destination, structural, id);
    mediaType = first.mediaType;
  } else {
    const owner = destination.ownerOf(id);
    const descriptor = destination.descriptorOf(id);
    if (structural.length !== 0)
      throw new TypeError(
        "A pure destination insertion cannot change structure.",
      );
    if (
      owner === undefined ||
      !destination.isBlockLive(owner) ||
      !destination.isInlineLive(id) ||
      descriptor?.kind !== "text"
    )
      throw new TypeError("Copy destination is not selected live text.");
    blockId = owner;
    mediaType = descriptor.mediaType;
  }

  const spans: QualificationTextSpan[] = [];
  let offset = entity
    ? 0
    : first.kind === "delete-text"
      ? first.start
      : first.offset;
  for (const [index, operation] of payloads.entries()) {
    if (index === 0 && operation.kind === "delete-text") continue;
    if (
      operation.inlineContentId !== id ||
      !(
        (index === 0 && operation.kind === "replace-text") ||
        (operation.kind === "insert-text" && operation.offset === offset)
      )
    )
      throw new TypeError("Copy requires a single contiguous text fragment.");
    spans.push({ text: operation.text, origin: operation.origin });
    offset += operation.text.length;
  }
  const text = spans.map((span) => span.text).join("");
  if (!entity && !text) throw new TypeError("Copy fragment is empty.");

  const location = readCopyReference(source.reference);
  if (location && entity !== (location.start === undefined))
    throw new TypeError("Copy scope does not match the requested operation.");
  let match: ImmutableRunPreparedTransitionScopeV1 | undefined;
  for (const { descriptor, blockId, inlineContentId } of liveSources(
    source.view,
  )) {
    if (location && inlineContentId !== location.id) continue;
    if (
      descriptor?.kind !== "text" ||
      (entity && descriptor.mediaType !== mediaType)
    )
      continue;
    const projection = source.protocol.projectGeneration(
      source.view.root,
      descriptor.generation,
    );
    if (entity && projection.text !== text) continue;
    for (
      let start = projection.text.indexOf(text);
      start !== -1;
      start = text ? projection.text.indexOf(text, start + 1) : -1
    ) {
      if (
        location?.start !== undefined &&
        (start !== location.start || start + text.length !== location.end)
      )
        continue;
      if (!matchesOrigins(projection, start, spans)) continue;
      if (match)
        throw new TypeError("Copy fragment source is missing or ambiguous.");
      match = {
        blockId,
        inlineContentId,
        generation: descriptor.generation,
        mediaType: descriptor.mediaType,
        projection: {
          ...projection,
          text,
          spans,
          units: projection.units.slice(start, start + text.length),
        },
      };
    }
  }
  if (!match)
    throw new TypeError("Copy fragment source is missing or ambiguous.");
  return {
    kind: "copy",
    sourceRoot: source.view.root,
    sources: [match],
    destinations: [{ blockId, inlineContentId: id }],
  };
}
