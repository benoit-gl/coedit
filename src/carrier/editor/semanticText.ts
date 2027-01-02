import type { QualificationTextSpan } from "../payload/carrier.js";
/** A transient attributed editing buffer, never a canonical carrier value. */
export interface EditorTextBuffer {
  /** Complete native string presented by the editor. */
  readonly text: string;
  /** Origin of each piece of the presented text. */
  readonly spans: readonly QualificationTextSpan[];
}
/** Extract an exact attributed substring without inheriting adjacent Origins. */
export function sliceAttributedText(
  buffer: EditorTextBuffer,
  start: number,
  end: number,
): readonly QualificationTextSpan[] {
  if (
    !Number.isSafeInteger(start) ||
    !Number.isSafeInteger(end) ||
    start < 0 ||
    start > end ||
    end > buffer.text.length
  )
    throw new RangeError("Editor selection is outside the native string.");
  const result: QualificationTextSpan[] = [];
  let offset = 0;
  for (const span of buffer.spans) {
    const spanEnd = offset + span.text.length;
    const from = Math.max(start, offset);
    const to = Math.min(end, spanEnd);
    if (from < to)
      result.push({
        text: span.text.slice(from - offset, to - offset),
        origin: { ...span.origin },
      });
    offset = spanEnd;
  }
  if (offset !== buffer.text.length)
    throw new TypeError("Editor Origin spans do not cover the canonical text.");
  return result;
}
