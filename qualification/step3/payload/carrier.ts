export {
  type QualificationOriginKind,
  type QualificationOrigin,
  type QualificationTextSpan,
  type QualificationPayloadSnapshot,
  isQualificationFineGrainedMediaType,
  assertTextOffset,
  assertTextRange,
  assertQualificationOrigin,
  encodeQualificationOrigin,
} from "../../../src/carrier/regression.js";
import {
  type QualificationOrigin,
  type QualificationPayloadSnapshot,
} from "../../../src/carrier/regression.js";
/** Candidate names used by Step 3 payload qualification. */
export type PayloadCarrierCandidate = "yjs" | "automerge";

/** Step 3 operation surface shared by both payload-carrier candidates. */
export interface PayloadCarrier {
  /** Candidate implementation name. */
  readonly candidate: PayloadCarrierCandidate;

  /** Projects a detached carrier-neutral payload value. */
  snapshot(): QualificationPayloadSnapshot;

  /** Inserts nonempty text with explicit protected Origin; rejects empty text. */
  insertText(offset: number, text: string, origin: QualificationOrigin): void;

  /** Deletes one native-string UTF-16 range. */
  deleteText(start: number, end: number): void;

  /** Replaces the complete payload with allowlisted fine-grained text. */
  replaceText(
    mediaType: string,
    text: string,
    origin: QualificationOrigin,
  ): void;

  /** Replaces the complete payload with generic opaque bytes. */
  replaceOpaque(
    mediaType: string,
    bytes: Uint8Array,
    origin: QualificationOrigin,
  ): void;

  /** Encodes complete candidate state for reload or merge qualification. */
  encode(): Uint8Array;

  /** Merges complete encoded state from another replica. */
  mergeEncoded(encoded: Uint8Array): void;
}

/** Factory used by the common payload qualification suite. */
export interface PayloadCarrierFactory {
  /** Candidate implementation name. */
  readonly candidate: PayloadCarrierCandidate;

  /** Creates an empty allowlisted text payload with exact Media Type spelling. */
  createText(mediaType: string, origin: QualificationOrigin): PayloadCarrier;

  /** Reloads complete candidate state. */
  load(encoded: Uint8Array): PayloadCarrier;
}
