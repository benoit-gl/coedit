import type { InlinePayload } from "../../domain/index.js";
import {
  parseMediaType,
  isQualificationFineGrainedMediaType,
} from "./carrier.js";

/** Raw bytes with the caller's exact Media Type spelling. */
export interface RawMedia {
  /** Complete validated value including parameters. */
  readonly mediaType: string;
  /** Detached bytes, with no carrier metadata. */
  readonly bytes: Uint8Array;
}

// Decode quoted-pairs only after the syntax parser has validated the entire value.
function requireUtf8(mediaType: string): void {
  const { parameters } = parseMediaType(mediaType);
  const raw = parameters.get("charset");
  const charset = raw?.startsWith('"')
    ? raw.slice(1, -1).replace(/\\(.)/gu, "$1")
    : raw;
  if (parameters.size === 0) return;
  if (parameters.size !== 1 || charset?.toLowerCase() !== "utf-8")
    throw new TypeError("Unsupported raw text representation profile.");
}

/** Decode at the coarse boundary only. A leading UTF-8 BOM is content. */
export function decodeMedia({ mediaType, bytes }: RawMedia):
  | {
      /** Allowlisted text. */
      readonly kind: "replace-text";
      /** Complete supplied label. */
      readonly mediaType: string;
      /** Exact decoded source. */
      readonly text: string;
    }
  | (RawMedia & {
      /** Uninterpreted bytes. */
      readonly kind: "replace-opaque";
    }) {
  if (!(bytes instanceof Uint8Array))
    throw new TypeError("Expected raw media bytes.");
  if (!isQualificationFineGrainedMediaType(mediaType))
    return {
      kind: "replace-opaque" as const,
      mediaType,
      bytes: new Uint8Array(bytes),
    };
  requireUtf8(mediaType);
  return {
    kind: "replace-text" as const,
    mediaType,
    text: new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(
      bytes,
    ),
  };
}

/** Encode exactly, refusing substitution by TextEncoder for lone surrogates. */
export function encodeMedia(payload: InlinePayload): RawMedia {
  const { mediaType } = payload;
  if (
    isQualificationFineGrainedMediaType(mediaType) !==
    (payload.kind === "text")
  )
    throw new TypeError("Payload capability mismatch.");
  if (payload.kind === "opaque")
    return { mediaType, bytes: new Uint8Array(payload.bytes) };
  requireUtf8(mediaType);
  if (/[\uD800-\uDFFF]/u.test(payload.text))
    throw new TypeError("Text cannot be represented exactly.");
  return { mediaType, bytes: new TextEncoder().encode(payload.text) };
}
