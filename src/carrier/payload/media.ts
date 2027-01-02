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
export function decodeMedia(
  { mediaType, bytes: input }: RawMedia,
  charge: (bytes: number) => void,
):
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
  if (!(input instanceof Uint8Array))
    throw new TypeError("Expected raw media bytes.");
  // Read the intrinsic view once. Subclasses can shadow the length or buffer
  // seen by admission, whereas TextDecoder reads the actual typed-array view.
  const buffer: unknown = Reflect.get(Uint8Array.prototype, "buffer", input);
  const start: unknown = Reflect.get(Uint8Array.prototype, "byteOffset", input);
  const length: unknown = Reflect.get(
    Uint8Array.prototype,
    "byteLength",
    input,
  );
  if (
    !(buffer instanceof ArrayBuffer) ||
    typeof start !== "number" ||
    typeof length !== "number"
  )
    throw new TypeError("Expected an unshared byte buffer.");
  const bytes = new Uint8Array(buffer, start, length);
  if (!isQualificationFineGrainedMediaType(mediaType)) {
    charge(bytes.byteLength);
    return {
      kind: "replace-opaque" as const,
      mediaType,
      bytes: new Uint8Array(bytes),
    };
  }
  requireUtf8(mediaType);
  // Count UTF-16 storage without allocating a decoded string. For valid UTF-8
  // each lead byte contributes one code unit, or two for a four-byte scalar.
  // The fatal decoder below still validates every sequence before publication.
  let cost = 0;
  for (let i = 0; i < bytes.byteLength; i++) {
    const byte = bytes[i]!;
    if ((byte & 0xc0) !== 0x80) cost += byte >= 0xf0 ? 4 : 2;
    if (cost >= 4096) {
      charge(cost);
      cost = 0;
    }
  }
  charge(cost);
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
