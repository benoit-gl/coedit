import { Schema, type Node as ProseMirrorNode } from "prosemirror-model";
import { EditorState, type Transaction } from "prosemirror-state";
import { EditorView } from "prosemirror-view";

import type { InlineContentId } from "../../../src/domain/index.js";
import type { DocumentId } from "../../../src/domain/index.js";
import type {
  QualificationOrigin,
  QualificationTextSpan,
} from "../payload/carrier.js";
import type { IntegratedDocumentChange } from "../integrated/carrier.js";
import type { QualificationStableTextPosition } from "../integrated/carrier.js";
import type { QualificationEffectContext } from "../integrated/effectContext.js";
import {
  decodePrivateClipboard,
  encodePrivateClipboard,
  STEP3_PRIVATE_CLIPBOARD_TYPE,
  type ClipboardText,
  type PrivateClipboardLimits,
} from "./clipboard.js";
import {
  type EditorTextBuffer,
  type EditorTextOperation,
  invertEditorTextOperations,
  translateEditorOperations,
  sameAttributedRange,
  sliceAttributedText,
  spliceAttributedText,
  translateEditorText,
} from "./semanticText.js";

/**
 * Flat transient ProseMirror schema for one allowlisted InlineContent.
 *
 * The schema deliberately has no block tree. A hard break is projected as the
 * native line-feed character, and marks remain editor-only state.
 */
export const qualificationProseMirrorSchema = new Schema({
  nodes: {
    doc: { content: "inline*" },
    text: { group: "inline" },
    hard_break: {
      group: "inline",
      inline: true,
      selectable: false,
      parseDOM: [{ tag: "br" }],
      toDOM: () => ["br"],
    },
  },
  marks: {
    em: { toDOM: () => ["em", 0] },
    strong: { toDOM: () => ["strong", 0] },
  },
});

/** Create transient ProseMirror state from the canonical native-string view. */
export function createProseMirrorEditorState(
  buffer: EditorTextBuffer,
): EditorState {
  return EditorState.create({
    schema: qualificationProseMirrorSchema,
    doc: documentFromNativeText(buffer.text),
  });
}

/** Project flat ProseMirror content to its native-string editor representation. */
export function nativeTextFromProseMirror(document: ProseMirrorNode): string {
  if (document.type.schema !== qualificationProseMirrorSchema)
    throw new TypeError(
      "ProseMirror document uses the wrong qualification schema.",
    );
  let text = "";
  document.forEach((child) => {
    if (child.type.name === "text") text += child.text;
    else if (child.type.name === "hard_break") text += "\n";
    else
      throw new TypeError("ProseMirror document contains unsupported content.");
  });
  return text;
}

/**
 * Translate one committed ProseMirror transaction through the integrated seam.
 *
 * Selection, marks, and transaction metadata are transient. New native text
 * receives the supplied trusted Origin; unchanged text retains exact Origin.
 */
export function translateProseMirrorTransaction<Position>(
  inlineContentId: InlineContentId,
  before: EditorTextBuffer,
  transaction: Transaction,
  origin: QualificationOrigin,
  context: QualificationEffectContext,
): IntegratedDocumentChange<Position> | undefined {
  if (!transaction.docChanged) return undefined;
  const result = nativeTransactionOperations(before, transaction, origin);
  if (result.operations.length === 0) return undefined;
  return translateEditorOperations(
    inlineContentId,
    before,
    result.operations,
    context,
    result.after,
  );
}

/**
 * Apply transaction replacement steps to attribution at their actual editor
 * coordinates. This avoids ambiguous prefix/suffix inference for repeated or
 * identical text while keeping mark-only transactions transient.
 */
export function attributeNativeTransaction(
  before: EditorTextBuffer,
  transaction: Transaction,
  origin: QualificationOrigin,
): EditorTextBuffer | undefined {
  const result = nativeTransactionOperations(before, transaction, origin);
  return result.operations.length === 0 ? undefined : result.after;
}

/** Extract ordered replacements at the actual ProseMirror step coordinates. */
function nativeTransactionOperations(
  before: EditorTextBuffer,
  transaction: Transaction,
  origin: QualificationOrigin,
): {
  readonly after: EditorTextBuffer;
  readonly operations: readonly EditorTextOperation[];
} {
  let current = before;
  const operations: EditorTextOperation[] = [];
  for (let index = 0; index < transaction.steps.length; index += 1) {
    const step = transaction.steps[index]!;
    const beforeDocument = transaction.docs[index];
    if (beforeDocument === undefined)
      throw new TypeError("ProseMirror transaction step base is missing.");
    if (nativeTextFromProseMirror(beforeDocument) !== current.text)
      throw new TypeError(
        "ProseMirror step text base differs from editor text.",
      );
    const result = step.apply(beforeDocument);
    if (result.failed !== null || result.doc === null)
      throw new TypeError("ProseMirror transaction step is invalid.");
    const afterText = nativeTextFromProseMirror(result.doc);
    const replacements: { from: number; to: number; inserted: string }[] = [];
    step.getMap().forEach((from, to, newFrom, newTo) => {
      replacements.push({
        from,
        to,
        inserted: afterText.slice(newFrom, newTo),
      });
    });
    for (const replacement of replacements.sort(
      (left, right) => right.from - left.from,
    )) {
      const insertion =
        replacement.inserted === ""
          ? []
          : [{ text: replacement.inserted, origin: { ...origin } }];
      if (replacement.from === replacement.to && insertion.length === 0)
        continue;
      operations.push({
        start: replacement.from,
        end: replacement.to,
        insertion,
      });
      current = spliceAttributedText(
        current,
        replacement.from,
        replacement.to,
        insertion,
      );
    }
    if (current.text !== afterText)
      throw new TypeError("ProseMirror text step map is inconsistent.");
  }
  return { after: current, operations };
}

/**
 * Build the post-transaction text projection without letting new text inherit
 * attribution from either adjacent side.
 */
export function attributeNativeReplacement(
  before: EditorTextBuffer,
  afterText: string,
  origin: QualificationOrigin,
): EditorTextBuffer {
  let prefix = 0;
  while (
    prefix < before.text.length &&
    prefix < afterText.length &&
    before.text[prefix] === afterText[prefix]
  )
    prefix += 1;
  let suffix = 0;
  while (
    suffix < before.text.length - prefix &&
    suffix < afterText.length - prefix &&
    before.text[before.text.length - suffix - 1] ===
      afterText[afterText.length - suffix - 1]
  )
    suffix += 1;
  const endBefore = before.text.length - suffix;
  const endAfter = afterText.length - suffix;
  return {
    text: afterText,
    spans: [
      ...sliceAttributedText(before, 0, prefix),
      ...(endAfter === prefix
        ? []
        : [{ text: afterText.slice(prefix, endAfter), origin: { ...origin } }]),
      ...sliceAttributedText(before, endBefore, before.text.length),
    ],
  };
}

/** Parameters for one mounted direct-ProseMirror qualification adapter. */
export interface ProseMirrorEditorMountOptions<Position> {
  /** DOM element that receives the transient editor view. */
  readonly element: HTMLElement;
  /** Canonical target for every published semantic change. */
  readonly inlineContentId: InlineContentId;
  /** Current detached canonical projection at mount time. */
  readonly buffer: EditorTextBuffer;
  /** Reads the carrier projection immediately before a semantic publication. */
  readonly readCurrentBuffer: () => EditorTextBuffer;
  /** Trusted Origin assigned only to newly inserted native text. */
  readonly origin: QualificationOrigin;
  /** Explicit imported/unknown Origin for ordinary clipboard paste. */
  readonly pasteOrigin: QualificationOrigin;
  /**
   * Produces a fresh effect per publication. A catalog intent also covers
   * re-inserting known attributed slices during semantic undo and redo.
   */
  readonly nextContext: (
    paste?: "external" | "catalog" | "copy",
  ) => QualificationEffectContext;
  /** Applies one complete carrier-neutral semantic change. */
  readonly publish: (change: IntegratedDocumentChange<Position>) => void;
  /** Candidate-native anchors used only for qualification insertion undo. */
  readonly textPositions: ProseMirrorTextPositionBridge;
  /** Observes a rejected asynchronous publication after the view is reset. */
  readonly onPublicationRejected?: (error: unknown) => void;
  /** Optional hostile-input policy for DOM clipboard events. */
  readonly clipboard?: ProseMirrorClipboardOptions;
}

/** Candidate-native position bridge used solely by insertion-undo qualification. */
export interface ProseMirrorTextPositionBridge {
  /** Creates one boundary anchor after the carrier has applied an insertion. */
  readonly create: (
    offset: number,
    affinity: "before" | "after",
  ) => QualificationStableTextPosition;
  /** Resolves a previously created anchor in the carrier's current text. */
  readonly resolve: (
    position: QualificationStableTextPosition,
  ) => number | undefined;
}

/** Explicit qualification inputs for browser clipboard events. */
export interface ProseMirrorClipboardOptions {
  /** Document identity required before private Origin can be trusted. */
  readonly documentId: DocumentId;
  /** Trusted target-side Origin catalog; clipboard data never supplies it. */
  readonly originCatalog: ReadonlyMap<string, QualificationOrigin>;
  /** Experimental admission limits; Gate B selects any final values. */
  readonly limits: PrivateClipboardLimits;
  /** Creates a stable source effect or retained historical-state token. */
  readonly nextCopyReference: (start: number, end: number) => string;
  /** Resolves copy/paste source references against durable document state. */
  readonly isStableSourceFragment: (
    reference: string,
    spans: readonly QualificationTextSpan[],
  ) => boolean;
  /**
   * Optional stricter paste-derivation resolver. A false result omits the copy
   * claim while independently catalog-validated private Origin stays valid.
   * Defaults to the copy-admission resolver above.
   */
  readonly isRetainedSourceFragment?: (
    reference: string,
    spans: readonly QualificationTextSpan[],
  ) => boolean;
}

/** Mounted transient ProseMirror adapter with an explicit cleanup operation. */
export interface MountedProseMirrorEditor {
  /** Underlying browser editor view; it is never canonical state. */
  readonly view: EditorView;
  /** Submit one semantic undo intent without rewinding carrier state. */
  readonly undo: () => void;
  /** Submit one semantic redo intent without rewinding carrier state. */
  readonly redo: () => void;
  /** Releases DOM listeners and the transient ProseMirror view. */
  readonly unmount: () => void;
}

type MountedGesture =
  | {
      readonly kind: "snapshot";
      readonly before: EditorTextBuffer;
      readonly after: EditorTextBuffer;
      readonly forward: readonly EditorTextOperation[];
      readonly inverse: readonly EditorTextOperation[];
    }
  | {
      readonly kind: "anchored-insertion";
      readonly before: EditorTextBuffer;
      readonly after: EditorTextBuffer;
      readonly expectedText: string;
      readonly insertion: readonly QualificationTextSpan[];
      readonly insertionOffset: number;
      readonly start: QualificationStableTextPosition;
      readonly redoAt: QualificationStableTextPosition | undefined;
    };

/**
 * Mount a direct ProseMirror view that publishes document changes through the
 * qualification semantic-change seam.
 *
 * The caller owns carrier lifecycle and must apply `publish` synchronously.
 * Selection and marks update only the transient view and create no carrier
 * operation. Its IME and clipboard hooks characterize the browser boundary;
 * they deliberately do not establish final product policies or formats.
 */
export function mountProseMirrorEditor<Position>(
  options: ProseMirrorEditorMountOptions<Position>,
): MountedProseMirrorEditor {
  let canonical = options.buffer;
  let composition:
    | {
        readonly id: number;
        before: EditorTextBuffer;
        after: EditorTextBuffer;
        insertionOffset: number | undefined;
        operations: EditorTextOperation[];
      }
    | undefined;
  let nextCompositionId = 0;
  let compositionEnding = false;
  const undos: MountedGesture[] = [];
  const redos: MountedGesture[] = [];
  let mounted = true;
  let state = createProseMirrorEditorState(canonical);
  const view = new EditorView(options.element, {
    state,
    handleDOMEvents: {
      compositionstart: () => {
        if (composition !== undefined && compositionEnding)
          flushComposition(false);
        if (composition === undefined) {
          composition = {
            id: nextCompositionId++,
            before: canonical,
            after: canonical,
            operations: [],
            insertionOffset:
              state.selection.from === state.selection.to
                ? nativeOffset(state.selection.from)
                : undefined,
          };
          compositionEnding = false;
        }
        return false;
      },
      compositionend: () => {
        const ending = composition;
        if (ending === undefined) return false;
        compositionEnding = true;
        // ProseMirror may flush the final IME DOM mutation on its own queued
        // turn after this hook. A second turn prevents splitting that final
        // mutation into a separate semantic action.
        setTimeout(() => {
          setTimeout(() => {
            if (composition?.id !== ending.id || !compositionEnding) return;
            flushComposition(false);
          }, 0);
        }, 0);
        return false;
      },
      copy: (_view, event) => {
        copySelection(event);
        return true;
      },
      cut: (_view, event) => {
        if (copySelection(event)) {
          const { from, to } = state.selection;
          if (from !== to) view.dispatch(state.tr.delete(from, to));
        }
        return true;
      },
      paste: (_view, event) => pasteSelection(event),
    },
    dispatchTransaction(transaction) {
      requireMounted();
      state = state.apply(transaction);
      view.updateState(state);
      const before = composition?.after ?? canonical;
      const { after, operations } = nativeTransactionOperations(
        before,
        transaction,
        options.origin,
      );
      // Selection and mark-only transactions cannot finalize an IME action.
      // A deferred final composition text step may still follow them.
      if (
        composition !== undefined &&
        compositionEnding &&
        transaction.getMeta("composition") === undefined &&
        operations.length > 0
      )
        flushComposition(true);
      if (operations.length === 0) return;
      try {
        if (composition === undefined)
          publishAttributedChange(
            before,
            after,
            undefined,
            true,
            pureInsertionFromTransaction(before, after, transaction),
            operations,
          );
        else
          composition = {
            ...composition,
            after,
            operations: [...composition.operations, ...operations],
          };
      } catch (error) {
        resetViewToCurrent();
        throw error;
      }
    },
  });

  return {
    view,
    undo: () => {
      requireMounted();
      replay(undos, redos, "undo");
    },
    redo: () => {
      requireMounted();
      replay(redos, undos, "redo");
    },
    unmount: () => {
      requireMounted();
      if (composition !== undefined)
        throw new TypeError("Commit or cancel composition before unmounting.");
      view.destroy();
      mounted = false;
    },
  };

  function publishAttributedChange(
    before: EditorTextBuffer,
    after: EditorTextBuffer,
    source?: QualificationEffectContext["source"],
    record = true,
    insertion?: {
      readonly start: number;
      readonly end: number;
      readonly text: string;
    },
    operations?: readonly EditorTextOperation[],
    paste?: "external" | "catalog" | "copy",
  ): void {
    if (!sameBuffer(options.readCurrentBuffer(), before))
      throw new TypeError(
        "Editor publication has a stale canonical text base.",
      );
    // Replaying an attributed insertion preserves its existing events.
    // The publisher validates the Origins against the current authored base.
    const replayMaterial =
      !record && operations?.some((op) => op.insertion.length > 0);
    const context = {
      ...options.nextContext(replayMaterial ? "catalog" : paste),
      ...(source === undefined ? {} : { source }),
    };
    const change =
      operations === undefined
        ? translateEditorText<Position>(
            options.inlineContentId,
            before,
            after,
            context,
          )
        : translateEditorOperations<Position>(
            options.inlineContentId,
            before,
            operations,
            context,
            after,
          );
    let applied = after;
    if (change !== undefined) {
      options.publish(change);
      applied = options.readCurrentBuffer();
      if (!sameBuffer(applied, after))
        throw new TypeError(
          "Editor publication did not synchronously update canonical text.",
        );
    }
    canonical = applied;
    if (change !== undefined && record) {
      undos.push(recordGesture(before, applied, insertion, operations ?? []));
      redos.length = 0;
    }
  }

  /** Publish or reject pending IME state through one consistent recovery path. */
  function flushComposition(rethrow: boolean): void {
    const pending = composition;
    if (pending === undefined) {
      compositionEnding = false;
      return;
    }
    try {
      publishAttributedChange(
        pending.before,
        pending.after,
        undefined,
        true,
        pureInsertionAt(pending.before, pending.after, pending.insertionOffset),
        sameBuffer(pending.before, pending.after) ? [] : pending.operations,
      );
    } catch (error) {
      // Step 3 limitation: a rejected pending IME edit is discarded and the
      // callback is optional. Step 11 must define visible failure and retry
      // behavior; this fixture only proves atomic stale-state rejection.
      composition = undefined;
      compositionEnding = false;
      resetViewToCurrent();
      options.onPublicationRejected?.(error);
      if (rethrow) throw error;
      return;
    }
    composition = undefined;
    compositionEnding = false;
  }

  function replay(
    source: MountedGesture[],
    destination: MountedGesture[],
    direction: "undo" | "redo",
  ): void {
    if (composition !== undefined)
      throw new TypeError("Commit or cancel composition before replaying.");
    const gesture = source.at(-1);
    if (gesture === undefined) throw new RangeError(`Nothing to ${direction}.`);
    if (direction === "undo" && gesture.kind === "anchored-insertion") {
      const start = options.textPositions.resolve(gesture.start);
      const before = options.readCurrentBuffer();
      const end =
        start === undefined ? undefined : start + gesture.expectedText.length;
      if (
        start === undefined ||
        end === undefined ||
        before.text.slice(start, end) !== gesture.expectedText
      )
        throw new TypeError("Inserted text no longer matches its undo anchor.");
      const after = spliceAttributedText(before, start, end, []);
      publishAttributedChange(before, after, undefined, false, undefined, [
        { start, end, insertion: [] },
      ]);
      source.pop();
      destination.push({
        ...gesture,
        before,
        after,
        redoAt: options.textPositions.create(start, "before"),
      });
      state = createProseMirrorEditorState(canonical);
      view.updateState(state);
      return;
    }
    if (
      direction === "redo" &&
      gesture.kind === "anchored-insertion" &&
      gesture.redoAt !== undefined
    ) {
      const offset = options.textPositions.resolve(gesture.redoAt);
      if (offset === undefined)
        throw new TypeError(
          "Inserted text redo anchor is no longer resolvable.",
        );
      const before = options.readCurrentBuffer();
      const after = spliceAttributedText(
        before,
        offset,
        offset,
        gesture.insertion,
      );
      publishAttributedChange(before, after, undefined, false, undefined, [
        { start: offset, end: offset, insertion: gesture.insertion },
      ]);
      source.pop();
      destination.push(
        createAnchoredGesture(before, after, gesture.expectedText, offset),
      );
      state = createProseMirrorEditorState(canonical);
      view.updateState(state);
      return;
    }
    const before = direction === "undo" ? gesture.after : gesture.before;
    const after = direction === "undo" ? gesture.before : gesture.after;
    if (!sameBuffer(options.readCurrentBuffer(), before))
      throw new TypeError(
        `Editor ${direction} has a stale canonical text base.`,
      );
    publishAttributedChange(
      before,
      after,
      undefined,
      false,
      undefined,
      gesture.kind === "snapshot"
        ? direction === "undo"
          ? gesture.inverse
          : gesture.forward
        : undefined,
    );
    source.pop();
    destination.push(
      direction === "redo" && gesture.kind === "anchored-insertion"
        ? refreshAnchoredGesture(gesture)
        : gesture,
    );
    state = createProseMirrorEditorState(canonical);
    view.updateState(state);
  }

  function recordGesture(
    before: EditorTextBuffer,
    after: EditorTextBuffer,
    insertion:
      | { readonly start: number; readonly end: number; readonly text: string }
      | undefined,
    operations: readonly EditorTextOperation[],
  ): MountedGesture {
    if (insertion === undefined)
      return {
        kind: "snapshot",
        before,
        after,
        forward: operations,
        inverse: invertEditorTextOperations(before, operations),
      };
    return {
      kind: "anchored-insertion",
      before,
      after,
      expectedText: insertion.text,
      insertion: sliceAttributedText(after, insertion.start, insertion.end),
      insertionOffset: insertion.start,
      start: options.textPositions.create(insertion.start, "after"),
      redoAt: undefined,
    };
  }

  /** Redo recreates the inserted carrier identities; never reuse old anchors. */
  function refreshAnchoredGesture(
    gesture: Extract<MountedGesture, { readonly kind: "anchored-insertion" }>,
  ): MountedGesture {
    return createAnchoredGesture(
      gesture.before,
      gesture.after,
      gesture.expectedText,
      gesture.insertionOffset,
    );
  }

  function createAnchoredGesture(
    before: EditorTextBuffer,
    after: EditorTextBuffer,
    expectedText: string,
    insertionOffset: number,
  ): MountedGesture {
    return {
      kind: "anchored-insertion",
      before,
      after,
      expectedText,
      insertion: sliceAttributedText(
        after,
        insertionOffset,
        insertionOffset + expectedText.length,
      ),
      insertionOffset,
      start: options.textPositions.create(insertionOffset, "after"),
      redoAt: undefined,
    };
  }

  /** Require a successful plain-text write before Cut may delete anything. */
  function copySelection(event: ClipboardEvent): boolean {
    event.preventDefault();
    // A transient composition selection may address text absent from canonical.
    if (composition !== undefined) return false;
    const clipboardData = event.clipboardData;
    if (clipboardData === null) return false;
    const { from, to } = state.selection;
    // Step 3 limitation: a collapsed Copy/Cut may replace the clipboard with
    // empty text. Step 11 decides the final no-selection browser behavior.
    if (!sameBuffer(options.readCurrentBuffer(), canonical)) {
      resetViewToCurrent();
      throw new TypeError("Cannot copy from a stale editor projection.");
    }
    // Private clipboard metadata is optional. Its generation and source
    // resolution must never prevent an ordinary plain-text Copy or Cut.
    try {
      clipboardData.setData(
        "text/plain",
        canonical.text.slice(nativeOffset(from), nativeOffset(to)),
      );
    } catch {
      return false;
    }
    const clipboard = options.clipboard;
    if (clipboard === undefined) return true;
    // The Step 3 retained-state surrogate can mutate carrier metadata even
    // when its source capture fails. Production Copy in Step 11 must instead
    // reference existing durable data without a new state capture.
    try {
      const sourceReference = clipboard.nextCopyReference(
        nativeOffset(from),
        nativeOffset(to),
      );
      if (
        !clipboard.isStableSourceFragment(
          sourceReference,
          sliceAttributedText(canonical, nativeOffset(from), nativeOffset(to)),
        )
      )
        return true;
      const encoded = encodePrivateClipboard(
        canonical,
        nativeOffset(from),
        nativeOffset(to),
        clipboard.documentId,
        sourceReference,
      );
      writePrivateClipboardData(clipboardData, encoded.privateText);
    } catch {
      // Unavailable private provenance cannot invalidate successful plain text.
    }
    return true;
  }

  function pasteSelection(event: ClipboardEvent): boolean {
    if (composition !== undefined)
      throw new TypeError("Commit or cancel composition before pasting.");
    event.preventDefault();
    const clipboardData = event.clipboardData;
    if (clipboardData === null) return true;
    const plainText = clipboardData.getData("text/plain");
    const clipboard = options.clipboard;
    const decoded: ClipboardText =
      clipboard === undefined
        ? {
            text: plainText,
            spans:
              plainText === ""
                ? []
                : [{ text: plainText, origin: { ...options.pasteOrigin } }],
            privateOriginPreserved: false,
          }
        : decodePrivateClipboard(
            readPrivateClipboardData(clipboardData) || undefined,
            plainText,
            clipboard.documentId,
            clipboard.originCatalog,
            options.pasteOrigin,
            clipboard.limits,
            clipboard.isRetainedSourceFragment ??
              clipboard.isStableSourceFragment,
          );
    const { from, to } = state.selection;
    if (from === to && decoded.text.length === 0) return true;
    const before = canonical;
    const after = spliceAttributedText(
      before,
      nativeOffset(from),
      nativeOffset(to),
      decoded.spans,
    );
    const insertionStart = nativeOffset(from);
    const insertionEnd = nativeOffset(to);
    try {
      publishAttributedChange(
        before,
        after,
        decoded.source,
        true,
        insertionStart === insertionEnd && decoded.text.length > 0
          ? {
              start: insertionStart,
              end: insertionStart + decoded.text.length,
              text: decoded.text,
            }
          : undefined,
        [
          {
            start: insertionStart,
            end: insertionEnd,
            insertion: decoded.spans,
          },
        ],
        !decoded.privateOriginPreserved
          ? "external"
          : decoded.source
            ? "copy"
            : "catalog",
      );
    } catch (error) {
      resetViewToCurrent();
      throw error;
    }
    const transaction = state.tr.replaceWith(
      from,
      to,
      documentFromNativeText(decoded.text).content,
    );
    state = state.apply(transaction);
    view.updateState(state);
    return true;
  }

  function resetViewToCurrent(): void {
    canonical = options.readCurrentBuffer();
    state = createProseMirrorEditorState(canonical);
    view.updateState(state);
  }

  function requireMounted(): void {
    if (!mounted) throw new TypeError("Editor is unmounted.");
  }
}

function sameBuffer(left: EditorTextBuffer, right: EditorTextBuffer): boolean {
  return (
    left.text === right.text &&
    JSON.stringify(originIdentity(left)) ===
      JSON.stringify(originIdentity(right))
  );
}

function originIdentity(buffer: EditorTextBuffer) {
  return coalesceOrigins(buffer).map((span) => ({
    text: span.text,
    id: span.origin.id,
    kind: span.origin.kind,
  }));
}

function pureInsertionFromTransaction(
  before: EditorTextBuffer,
  after: EditorTextBuffer,
  transaction: Transaction,
):
  | { readonly start: number; readonly end: number; readonly text: string }
  | undefined {
  if (transaction.steps.length !== 1 || after.text.length <= before.text.length)
    return undefined;
  const ranges: { from: number; to: number; newFrom: number; newTo: number }[] =
    [];
  transaction.steps[0]!.getMap().forEach((from, to, newFrom, newTo) =>
    ranges.push({ from, to, newFrom, newTo }),
  );
  const range = ranges[0];
  if (
    ranges.length !== 1 ||
    range === undefined ||
    range.from !== range.to ||
    range.newTo <= range.newFrom ||
    before.text.slice(0, range.from) !== after.text.slice(0, range.newFrom) ||
    before.text.slice(range.to) !== after.text.slice(range.newTo)
  )
    return undefined;
  return {
    start: range.newFrom,
    end: range.newTo,
    text: after.text.slice(range.newFrom, range.newTo),
  };
}

/** Confirm a composition's known selection was extended without replacement. */
function pureInsertionAt(
  before: EditorTextBuffer,
  after: EditorTextBuffer,
  start: number | undefined,
):
  | { readonly start: number; readonly end: number; readonly text: string }
  | undefined {
  if (start === undefined || after.text.length <= before.text.length)
    return undefined;
  const insertedLength = after.text.length - before.text.length;
  const end = start + insertedLength;
  if (
    !sameAttributedRange(before, 0, start, after, 0, start) ||
    !sameAttributedRange(
      before,
      start,
      before.text.length,
      after,
      end,
      after.text.length,
    )
  )
    return undefined;
  return { start, end, text: after.text.slice(start, end) };
}

/** Compare logical Origin runs, not candidate-specific span segmentation. */
function coalesceOrigins(buffer: EditorTextBuffer): readonly {
  readonly text: string;
  readonly origin: QualificationOrigin;
}[] {
  const runs: { text: string; origin: QualificationOrigin }[] = [];
  for (const span of buffer.spans) {
    const prior = runs.at(-1);
    if (
      prior !== undefined &&
      prior.origin.id === span.origin.id &&
      prior.origin.kind === span.origin.kind
    )
      prior.text += span.text;
    else runs.push({ text: span.text, origin: { ...span.origin } });
  }
  return runs;
}

/** Convert a flat-schema ProseMirror text position to a native-string offset. */
function nativeOffset(proseMirrorPosition: number): number {
  return proseMirrorPosition;
}

/** Custom clipboard transport is optional; plain text remains usable without it. */
function writePrivateClipboardData(
  clipboardData: DataTransfer | null,
  privateText: string,
): void {
  try {
    clipboardData?.setData(STEP3_PRIVATE_CLIPBOARD_TYPE, privateText);
  } catch {
    // Browser policy can reject custom clipboard types after text/plain succeeds.
  }
}

/** Read the optional private payload without preventing ordinary-text paste. */
function readPrivateClipboardData(
  clipboardData: DataTransfer | null,
): string | undefined {
  try {
    return clipboardData?.getData(STEP3_PRIVATE_CLIPBOARD_TYPE);
  } catch {
    return undefined;
  }
}

function documentFromNativeText(text: string): ProseMirrorNode {
  const content = [];
  let start = 0;
  for (let index = 0; index <= text.length; index += 1) {
    if (index !== text.length && text[index] !== "\n") continue;
    if (start < index)
      content.push(
        qualificationProseMirrorSchema.text(text.slice(start, index)),
      );
    if (index < text.length)
      content.push(qualificationProseMirrorSchema.nodes.hard_break.create());
    start = index + 1;
  }
  return qualificationProseMirrorSchema.nodes.doc.create(null, content);
}
