import { TextSelection } from "prosemirror-state";
import { describe, expect, it } from "vitest";
import {
  parseBlockId,
  parseDocumentId,
  parseInlineContentId,
} from "../../../src/domain/index.js";
import {
  commandByteFactory,
  yjsCommandByteFactory,
} from "../immutableRuns/commandByteFixture.js";
import {
  copyReference,
  readCopyReference,
} from "../immutableRuns/inferredCopy.js";
import type { IntegratedDocumentCarrier } from "../integrated/carrier.js";
import {
  qualificationEffectIdentity,
  type QualificationEffectContext,
} from "../integrated/effectContext.js";
import {
  projectOrigins,
  readOriginCatalog,
} from "../integrated/originCatalog.js";
import type { LocalDensePosition } from "../structure/localDensePosition.js";
import { STEP3_PRIVATE_CLIPBOARD_TYPE } from "./clipboard.js";
import { mountProseMirrorEditor } from "./prosemirrorAdapter.js";
import { readEditorText, sameAttributedRange } from "./semanticText.js";

const documentId = parseDocumentId("8a000000-0000-4000-8000-000000000001");
const root = parseBlockId("8a000000-0000-4000-8000-000000000002");
const inlineContentId = parseInlineContentId(
  "8a000000-0000-4000-8000-000000000003",
);
const author = { id: "original", kind: "human" } as const;
const assistant = { id: "suggestion", kind: "ai" } as const;
const imported = { id: "plain", kind: "imported" } as const;
const paste = { actorId: "paster", effectId: "paste" };

function dispatch(
  carrier: IntegratedDocumentCarrier<LocalDensePosition>,
  context: QualificationEffectContext,
  type: "copy" | "paste",
  from: number,
  to: number,
  clipboardData: DataTransfer,
  replay = false,
): void {
  const element = document.createElement("div");
  document.body.append(element);
  const read = () => readEditorText(carrier, inlineContentId);
  let publications = 0;
  const editor = mountProseMirrorEditor<LocalDensePosition>({
    element,
    inlineContentId,
    buffer: read(),
    readCurrentBuffer: read,
    origin: author,
    pasteOrigin: imported,
    nextContext: (intent) => {
      const current =
        publications === 0
          ? context
          : {
              actorId: "reviewer",
              effectId: publications === 1 ? "undo" : "redo",
            };
      if (intent === "catalog") return { ...current, catalogPaste: true };
      if (intent === "external")
        return { ...current, newOrigin: { ...imported, agentId: "external" } };
      return current;
    },
    publish: (change) => {
      carrier.applyChange(change);
      publications++;
    },
    textPositions: {
      create: (offset, affinity) =>
        carrier.createStableTextPosition(inlineContentId, offset, affinity),
      resolve: (position) => carrier.resolveStableTextPosition(position),
    },
    clipboard: {
      documentId,
      originCatalog: readOriginCatalog(carrier),
      limits: { maxEncodedLength: 4096, maxTextLength: 64, maxSpans: 2 },
      nextCopyReference: (start, end) =>
        copyReference(carrier.captureHistoricalState(), inlineContentId, [
          start,
          end,
        ]),
      isStableSourceFragment: (reference, spans) => {
        const location = readCopyReference(reference);
        if (
          !location ||
          location.id !== inlineContentId ||
          location.start === undefined
        )
          return false;
        const source = carrier
          .materializeHistoricalState(location.capture)
          .payloads.get(inlineContentId);
        const text = spans.map((span) => span.text).join("");
        if (source?.kind !== "text" || !text) return false;
        const index = location.start;
        return (
          location.end === index + text.length &&
          sameAttributedRange(
            source,
            index,
            index + text.length,
            { text, spans },
            0,
            text.length,
          )
        );
      },
    },
  });
  try {
    const { view } = editor;
    const before = read();
    view.dispatch(
      view.state.tr.setSelection(
        TextSelection.create(view.state.doc, from, to),
      ),
    );
    const event = new ClipboardEvent(type, {
      clipboardData,
      bubbles: true,
      cancelable: true,
    });
    view.dom.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(publications).toBe(type === "copy" ? 0 : 1);
    expect(view.state.doc.textContent).toBe(read().text);
    if (replay) {
      const pasted = read();
      const origins = readOriginCatalog(carrier);
      editor.undo();
      expect(read()).toEqual(before);
      expect(view.state.doc.textContent).toBe(before.text);
      editor.redo();
      expect(read()).toEqual(pasted);
      expect(view.state.doc.textContent).toBe(pasted.text);
      expect(readOriginCatalog(carrier)).toEqual(origins);
      expect(publications).toBe(3);
    }
  } finally {
    editor.unmount();
    element.remove();
  }
}

for (const factory of [commandByteFactory, yjsCommandByteFactory]) {
  describe(`${factory.candidate} mounted command-byte clipboard`, () => {
    for (const mediaType of ["text/plain", "text/markdown"]) {
      it(`pastes multiple ${mediaType} Origins over a selection from a reopened retained Version`, () => {
        const source = factory.create(root);
        source.applyChange({
          inlineContents: [{ blockId: root, inlineContentId }],
          payloads: [
            {
              kind: "replace-text",
              inlineContentId,
              mediaType,
              text: "L▲R[xx]",
              origin: author,
            },
          ],
          context: {
            actorId: "writer",
            effectId: "first",
            newOrigin: { ...author, agentId: "writer" },
          },
        });
        source.applyChange({
          payloads: [
            {
              kind: "insert-text",
              inlineContentId,
              offset: 2,
              text: "猫",
              origin: assistant,
            },
          ],
          context: {
            actorId: "writer",
            effectId: "second",
            newOrigin: { ...assistant, agentId: "assistant" },
          },
        });
        const repeated = new DataTransfer();
        dispatch(source, paste, "copy", 6, 7, repeated);
        const third = factory.load(source.encode());
        dispatch(third, paste, "paste", 0, 0, repeated);
        const repeatRef = JSON.parse(
          repeated.getData(STEP3_PRIVATE_CLIPBOARD_TYPE),
        ) as { sourceReference: string };
        expect(readCopyReference(repeatRef.sourceReference)).toMatchObject({
          id: inlineContentId,
          start: 6,
          end: 7,
        });
        const continued = factory.load(third.encode());
        expect(readEditorText(continued, inlineContentId).text).toBe(
          "xL▲猫R[xx]",
        );
        expect(
          continued.effects().get(qualificationEffectIdentity(paste))?.source
            ?.reference,
        ).toBe(repeatRef.sourceReference);
        const beforeCapture = source.encode();
        const data = new DataTransfer();
        dispatch(source, paste, "copy", 1, 3, data);
        expect(data.getData("text/plain")).toBe("▲猫");
        const privateText = data.getData(STEP3_PRIVATE_CLIPBOARD_TYPE);
        const { sourceReference } = JSON.parse(privateText) as {
          sourceReference: string;
        };
        // Replay uses fresh effects while retaining the known source
        // events, at a caret and over an attributed selection.
        for (const end of [5, 7]) {
          const replica = factory.load(source.encode());
          dispatch(replica, paste, "paste", 5, end, data, true);
          const reloaded = factory.load(replica.encode());
          expect(projectOrigins(reloaded)).toEqual(projectOrigins(replica));
          expect(
            reloaded.effects().get(qualificationEffectIdentity(paste))?.source
              ?.reference,
          ).toBe(sourceReference);
          for (const effectId of ["undo", "redo"]) {
            const identity = { actorId: "reviewer", effectId };
            const preservesText = effectId === "redo" || end !== 5;
            expect(
              reloaded.effects().get(qualificationEffectIdentity(identity)),
            ).toEqual(
              preservesText ? { ...identity, catalogPaste: true } : identity,
            );
          }
        }
        // A second instance can have both events without the new capture.
        const portable = factory.load(beforeCapture);
        dispatch(portable, paste, "paste", 5, 7, data);
        const transferred = factory.load(portable.encode());
        expect(readEditorText(transferred, inlineContentId).text).toBe(
          "L▲猫R[▲猫]",
        );
        expect(projectOrigins(transferred).origins).toEqual(
          projectOrigins(source).origins,
        );
        expect(
          transferred.effects().get(qualificationEffectIdentity(paste)),
        ).toEqual({ ...paste, catalogPaste: true });
        transferred.mergeEncoded(source.encode());
        expect(
          factory
            .load(transferred.encode())
            .effects()
            .get(qualificationEffectIdentity(paste)),
        ).toEqual({ ...paste, catalogPaste: true });
        // Replace the same target on a peer while the capture remains local.
        // A text fragment inserts characters, without relabelling the target.
        const changed = factory.load(beforeCapture);
        const different =
          mediaType === "text/plain"
            ? 'Text/Markdown; charset="UTF-8"'
            : "text/plain";
        const newer = { kind: "human", id: "replacement" } as const;
        changed.applyChange({
          context: {
            actorId: "peer",
            effectId: "replace",
            newOrigin: { ...newer, agentId: "peer" },
          },
          payloads: [
            {
              kind: "replace-text",
              inlineContentId,
              mediaType: different,
              origin: newer,
              text: "xy",
            },
          ],
        });
        const reunited = factory.load(source.encode());
        changed.mergeEncoded(source.encode());
        reunited.mergeEncoded(changed.encode());
        dispatch(changed, paste, "paste", 0, 1, data);
        reunited.mergeEncoded(changed.encode());
        const afterPaste = factory.load(reunited.encode());
        expect(
          projectOrigins(afterPaste).snapshot.payloads.get(inlineContentId),
        ).toMatchObject({
          mediaType: different,
          text: "▲猫y",
          spans: [
            { text: "▲", origin: author },
            { text: "猫", origin: assistant },
            { text: "y", origin: newer },
          ],
        });
        expect(
          afterPaste.effects().get(qualificationEffectIdentity(paste))?.source
            ?.reference,
        ).toBe(sourceReference);
        const target = factory.load(source.encode());
        target.applyChange({
          payloads: [
            { kind: "delete-text", inlineContentId, start: 1, end: 3 },
          ],
          context: { actorId: "writer", effectId: "delete" },
        });
        expect(projectOrigins(target).origins.has(assistant.id)).toBe(false);
        const before = target.encode();
        dispatch(target, paste, "paste", 3, 5, data);
        const recovered = factory.load(target.encode());
        const result = projectOrigins(recovered);
        expect(result.snapshot.payloads.get(inlineContentId)).toEqual({
          kind: "text",
          mediaType,
          text: "LR[▲猫]",
          spans: [
            { text: "LR[▲", origin: author },
            { text: "猫", origin: assistant },
            { text: "]", origin: author },
          ],
        });
        expect(result.origins).toEqual(
          projectOrigins(recovered, readCopyReference(sourceReference)!.capture)
            .origins,
        );
        expect(
          recovered.effects().get(qualificationEffectIdentity(paste)),
        ).toEqual({
          ...paste,
          source: { kind: "copy", reference: sourceReference },
        });

        const collapsed = factory.load(before);
        dispatch(collapsed, paste, "paste", 3, 3, data);
        const inserted = factory.load(collapsed.encode());
        expect(readEditorText(inserted, inlineContentId)).toEqual({
          text: "LR[▲猫xx]",
          spans: [
            { text: "LR[▲", origin: author },
            { text: "猫", origin: assistant },
            { text: "xx]", origin: author },
          ],
        });
        expect(inserted.effects()).toEqual(recovered.effects());

        // Combining invalid pieces can produce valid plain text. Each
        // piece must still be a legal independent attributed insertion.
        const face = "😀";
        for (const split of [true, false]) {
          const fragment = new DataTransfer();
          fragment.setData("text/plain", face);
          fragment.setData(
            STEP3_PRIVATE_CLIPBOARD_TYPE,
            JSON.stringify({
              documentId,
              formatVersion: 1,
              sourceReference: "missing",
              spans: split
                ? [
                    { text: face.charAt(0), origin: author },
                    { text: face.charAt(1), origin: assistant },
                  ]
                : [{ text: face, origin: assistant }],
            }),
          );
          const replica = factory.load(before);
          dispatch(replica, paste, "paste", 3, 5, fragment);
          const reloaded = factory.load(replica.encode());
          expect(readEditorText(reloaded, inlineContentId)).toEqual({
            text: "LR[" + face + "]",
            spans: [
              { text: "LR[", origin: author },
              { text: face, origin: split ? imported : assistant },
              { text: "]", origin: author },
            ],
          });
          expect(
            reloaded.effects().get(qualificationEffectIdentity(paste)),
          ).toEqual(
            split
              ? { ...paste, newOrigin: { ...imported, agentId: "external" } }
              : { ...paste, catalogPaste: true },
          );
        }

        for (const invalid of ["{", privateText.padEnd(4097)]) {
          const fallback = factory.load(before);
          data.setData(STEP3_PRIVATE_CLIPBOARD_TYPE, invalid);
          const context = {
            ...paste,
            newOrigin: { ...imported, agentId: "external" },
          };
          dispatch(fallback, paste, "paste", 3, 5, data);
          const reopened = factory.load(fallback.encode());
          expect(readEditorText(reopened, inlineContentId)).toEqual({
            text: "LR[▲猫]",
            spans: [
              { text: "LR[", origin: author },
              { text: "▲猫", origin: imported },
              { text: "]", origin: author },
            ],
          });
          expect(
            reopened.effects().get(qualificationEffectIdentity(context)),
          ).toEqual(context);
        }
      });
    }
  });
}
