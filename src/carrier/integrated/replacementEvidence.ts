import type { IntegratedPayloadChange } from "./carrier.js";
import { encodeQualificationOrigin } from "../payload/carrier.js";

/** Immutable payload effect retained within each native qualification document. */
export interface RecordedPayloadEffect {
  /** Canonical actor/effect identity retained by the candidate. */
  readonly effectId: string;
  /** Immediate payload-effect frontier observed at authoring time. */
  readonly parents: readonly string[];
  /** Detached payload changes, including otherwise losing replacements and edits. */
  readonly operations: readonly Record<
    string,
    string | number | readonly number[]
  >[];
}

/** One retained whole-payload alternative, without selecting it as the winner. */
export interface RecordedReplacementAlternative {
  /** Effect that carried the complete replacement. */
  readonly effectId: string;
  /** Immediate payload-effect parents; ancestry requires the retained DAG. */
  readonly parents: readonly string[];
  /** Immutable complete replacement operation. */
  readonly operation: Readonly<
    Record<string, string | number | readonly number[]>
  >;
}

/** Encode validated payload evidence without retaining caller-owned buffers. */
export function encodePayloadEffect(
  effectId: string,
  parents: readonly string[],
  operations: readonly IntegratedPayloadChange[],
  replacementBases: readonly (string | undefined)[],
): string {
  if (replacementBases.length !== operations.length)
    throw new TypeError("Payload-effect bases do not align with operations.");
  const detached = operations.map((operation, index) => {
    if (operation.kind === "replace-opaque")
      return {
        kind: operation.kind,
        inlineContentId: operation.inlineContentId,
        mediaType: operation.mediaType,
        bytes: [...operation.bytes],
        origin: encodeQualificationOrigin(operation.origin),
      };
    if (operation.kind === "replace-text")
      return {
        kind: operation.kind,
        inlineContentId: operation.inlineContentId,
        mediaType: operation.mediaType,
        text: operation.text,
        origin: encodeQualificationOrigin(operation.origin),
      };
    if (operation.kind === "insert-text")
      return {
        kind: operation.kind,
        inlineContentId: operation.inlineContentId,
        offset: operation.offset,
        text: operation.text,
        origin: encodeQualificationOrigin(operation.origin),
        ...baseReplacementEffect(replacementBases[index]),
      };
    return {
      kind: operation.kind,
      inlineContentId: operation.inlineContentId,
      start: operation.start,
      end: operation.end,
      ...baseReplacementEffect(replacementBases[index]),
    };
  });
  return JSON.stringify({
    effectId,
    parents: [...parents].sort(),
    operations: detached,
  });
}

function baseReplacementEffect(
  baseReplacementEffectId: string | undefined,
): Readonly<Record<string, string>> {
  if (baseReplacementEffectId === undefined) return {};
  if (
    typeof baseReplacementEffectId !== "string" ||
    baseReplacementEffectId.length === 0
  )
    throw new TypeError("Payload-effect base replacement identity is invalid.");
  return { baseReplacementEffectId };
}
