import type { BlockId, DocumentId, InlineContentId } from "./ids.js";
import type { TagSet } from "./tags.js";

const emptyInlineContentValueBrand: unique symbol = Symbol(
  "emptyInlineContentValue",
);

/** Controls how a Block projects its direct children. */
export type ChildrenPresentation = "sections" | "flow" | "bullets" | "numbers";

/** Origin categories recorded in the document. */
export type PayloadOriginKind =
  "human" | "imported" | "automation" | "ai" | "unknown";

/** Detached Origin metadata for an attributed payload. */
export interface PayloadOrigin {
  /** Stable event identity. */
  readonly id: string;
  /** Source category. */
  readonly kind: PayloadOriginKind;
}

/** One projected text span with a protected Origin. */
export interface AttributedSpan {
  /** Native ECMAScript string material. */
  readonly text: string;
  /** Origin assigned to this material. */
  readonly origin: PayloadOrigin;
}

/** Detached projected payload for one visible InlineContent. */
export type InlinePayload =
  | {
      /** Fine-grained native-string payload. */
      readonly kind: "text";
      /** Exact supplied Media Type spelling. */
      readonly mediaType: string;
      /** Exact current native string. */
      readonly text: string;
      /** Ordered Origin projection. */
      readonly spans: readonly AttributedSpan[];
    }
  | {
      /** Generic opaque payload. */
      readonly kind: "opaque";
      /** Exact supplied Media Type spelling. */
      readonly mediaType: string;
      /** Detached exact bytes. */
      readonly bytes: Uint8Array;
      /** Payload-level Origin. */
      readonly origin: PayloadOrigin;
    };

/** Structural reducers carry detached payloads without interpreting them.
 * The nominal placeholder is reserved for structural-only planning.
 */
export type InlineContentValue =
  | InlinePayload
  | {
      /** Placeholder marker, never serialized as collaborative state. */
      readonly [emptyInlineContentValueBrand]: true;
    };

/** Copy mutable payload storage at the structural reducer boundary. */
export function detachInlineContentValue(
  value: InlineContentValue,
): InlineContentValue {
  if (!("kind" in value)) return value;
  if (value.kind === "opaque")
    return {
      ...value,
      bytes: new Uint8Array(value.bytes),
      origin: { ...value.origin },
    };
  return {
    ...value,
    spans: value.spans.map(({ text, origin }) => ({
      text,
      origin: { ...origin },
    })),
  };
}

/** One independently addressable content value owned by a Block. */
export interface InlineContent {
  /** Durable identity. */
  readonly id: InlineContentId;
  /** Tags owned by this InlineContent. */
  readonly tags: TagSet;
  /** Canonical content value. */
  readonly content: InlineContentValue;
}

/** One recursive structural unit in the document spine. */
export interface Block {
  /** Durable identity. */
  readonly id: BlockId;
  /** Tags owned by this Block. */
  readonly tags: TagSet;
  /** Projection rule for direct children. */
  readonly childrenPresentation: ChildrenPresentation;
  /** Ordered InlineContents owned by this Block. */
  readonly contents: readonly InlineContent[];
  /** Ordered direct child Blocks. */
  readonly children: readonly Block[];
}

/** Step 2 structural state for one Coedit document. */
export interface StructuralDocument {
  /** Durable document identity. */
  readonly id: DocumentId;
  /** The document's one real root Block. */
  readonly root: Block;
}

/** Creates the only valid Step 2 InlineContent content value. */
export function createEmptyInlineContentValue(): InlineContentValue {
  return Object.freeze({ [emptyInlineContentValueBrand]: true as const });
}
