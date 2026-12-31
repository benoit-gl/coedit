import { describe, expect, it } from "vitest";
import {
  parseBlockId,
  parseInlineContentId,
} from "../../../src/domain/index.js";
import type { IntegratedPayloadChange } from "../integrated/carrier.js";
import { qualificationEffectIdentity } from "../integrated/effectContext.js";
import { projectOrigins } from "../integrated/originCatalog.js";
import {
  commandByteFactory,
  yjsCommandByteFactory,
} from "./commandByteFixture.js";
import { inspectAutomergeImmutableRunTransitionsV1 } from "./automergeCarrier.js";
import { copyReference } from "./inferredCopy.js";
import { prepareImmutableRunApplyCommandV1 } from "./commands.js";
import { AutomergeImmutableRunDocument } from "./nativeDocument.js";
import { YjsImmutableRunDocument } from "./yjsNativeDocument.js";

const root = parseBlockId("83000000-0000-4000-8000-000000000001");
const original = parseInlineContentId("83000000-0000-4000-8000-000000000002");
const destination = parseInlineContentId(
  "83000000-0000-4000-8000-000000000003",
);
const other = parseInlineContentId("83000000-0000-4000-8000-000000000004");
const ambiguousTarget = parseInlineContentId(
  "83000000-0000-4000-8000-000000000005",
);
const author = { kind: "human", id: "original" } as const;
const imported = { kind: "imported", id: "import" } as const;
const created = { actorId: "writer", effectId: "original" };
const opaque = {
  kind: "replace-opaque",
  inlineContentId: original,
  mediaType: "application/x-example",
  bytes: Uint8Array.of(0, 255, 17),
  origin: imported,
} as const;

function copy(reference: string, effectId = "copy") {
  return {
    actorId: "copier",
    effectId,
    source: { kind: "copy", reference },
  } as const;
}

function entity(inlineContentId: typeof original) {
  return { inlineContents: [{ blockId: root, inlineContentId }] };
}

for (const factory of [commandByteFactory, yjsCommandByteFactory]) {
  describe(`${factory.candidate} command-byte copy`, () => {
    it("keeps a usable edit receipt through failed copy preflight and retires it on successful copy", () => {
      const carrier = factory.create(root);
      carrier.applyChange({
        ...entity(original),
        context: { ...created, newOrigin: { ...author, agentId: "writer" } },
        payloads: [
          {
            kind: "replace-text",
            inlineContentId: original,
            mediaType: "text/plain",
            origin: author,
            text: "ab",
          },
        ],
      });
      const receipt = () =>
        carrier.readOrdinaryTextRange(original, 0, 0)!.revision;
      const revision = receipt();
      const token = carrier.captureHistoricalState();
      expect(receipt()).toBe(revision);
      expect(carrier.recordedPayloadEffects()).toHaveLength(1);
      expect(receipt()).toBe(revision);
      const bytes = carrier.encode();
      const context = copy(copyReference(token, original, [0, 1]));
      const insert = {
        kind: "insert-text",
        inlineContentId: original,
        offset: 0,
        text: "a",
        origin: author,
      } as const;
      for (const invalid of [
        { context: copy("unknown"), payloads: [insert] },
        { context, payloads: [{ ...insert, text: "b" }] },
      ]) {
        expect(() => carrier.applyChange(invalid)).toThrow();
        expect(carrier.encode()).toEqual(bytes);
        expect(receipt()).toBe(revision);
      }
      const edit = {
        context: { actorId: "writer", effectId: "remove" },
        payloads: [
          { kind: "delete-text", inlineContentId: original, start: 0, end: 1 },
        ],
      } as const;
      const next = carrier.applyOrdinaryChange(edit, revision);
      carrier.applyChange({ context, payloads: [insert] });
      expect(receipt()).not.toBe(next);
      expect(() => carrier.applyOrdinaryChange(edit, next)).toThrow(/stale/u);
      expect(
        projectOrigins(factory.load(carrier.encode())).snapshot.payloads.get(
          original,
        ),
      ).toMatchObject({ text: "ab" });
    });

    it("accepts only known Origins in one validated private paste without derivation", () => {
      const carrier = factory.create(root);
      carrier.applyChange({
        ...entity(original),
        context: { ...created, newOrigin: { ...author, agentId: "writer" } },
        payloads: [
          {
            kind: "replace-text",
            inlineContentId: original,
            mediaType: "text/plain",
            origin: author,
            text: "seed",
          },
        ],
      });
      const context = {
        actorId: "paster",
        effectId: "private",
        catalogPaste: true,
      } as const;
      const insert = {
        kind: "insert-text",
        inlineContentId: original,
        offset: 0,
        text: "p",
        origin: author,
      } as const;
      const remove = {
        kind: "delete-text",
        inlineContentId: original,
        start: 0,
        end: 2,
      } as const;
      const bytes = carrier.encode();
      const initial = projectOrigins(carrier);
      for (const attempt of [
        { context, payloads: [remove] },
        {
          context,
          payloads: [insert, { ...insert, offset: 1, origin: imported }],
        },
        {
          context,
          payloads: [
            insert,
            {
              ...insert,
              offset: 1,
              origin: { ...author, kind: "unknown" as const },
            },
          ],
        },
        { context, payloads: [insert, insert] },
        { context, payloads: [opaque] },
        {
          context: {
            ...context,
            newOrigin: { ...imported, agentId: "external" },
          },
          payloads: [insert],
        },
        {
          context: { ...context, source: copy("unresolved").source },
          payloads: [insert],
        },
        { ...entity(other), context, payloads: [insert] },
      ]) {
        expect(() => carrier.applyChange(attempt)).toThrow();
        expect(carrier.encode()).toEqual(bytes);
        expect(projectOrigins(carrier)).toEqual(initial);
      }
      carrier.applyChange({ context, payloads: [remove, insert] });
      const peer = factory.load(bytes);
      peer.mergeEncoded(carrier.encode());
      expect(projectOrigins(peer).origins).toEqual(initial.origins);
      expect(peer.snapshot().payloads.get(original)).toMatchObject({
        text: "ped",
      });
      expect(peer.effects().get(qualificationEffectIdentity(context))).toEqual(
        context,
      );
    });

    it("resolves the exact historical opaque value and refuses ambiguous or inconsistent claims", () => {
      const seed = factory.create(root);
      seed.applyChange({
        ...entity(original),
        payloads: [opaque],
        context: { ...created, newOrigin: { ...imported, agentId: "source" } },
      });
      const token = seed.captureHistoricalState();
      seed.applyChange({
        payloads: [{ ...opaque, bytes: Uint8Array.of(1), origin: author }],
        context: {
          actorId: "editor",
          effectId: "overwrite",
          newOrigin: { ...author, agentId: "editor" },
        },
      });
      const carrier = factory.load(seed.encode());
      const before = carrier.encode();
      const context = copy(token);
      const value = { ...opaque, inlineContentId: destination };
      const change = { ...entity(destination), context, payloads: [value] };
      for (const invalid of [
        { ...change, context: copy("unknown") },
        { ...change, payloads: [{ ...value, bytes: Uint8Array.of(1) }] },
        { ...change, payloads: [{ ...value, mediaType: "application/other" }] },
        {
          ...change,
          payloads: [{ ...value, origin: { ...imported, id: "other" } }],
        },
        {
          ...change,
          payloads: [{ ...value, origin: { ...author, id: imported.id } }],
        },
        { ...change, payloads: [value, value] },
        { context, payloads: [opaque] },
      ]) {
        expect(() => carrier.applyChange(invalid)).toThrow();
        expect(carrier.encode()).toEqual(before);
        expect(carrier.effects()).toEqual(seed.effects());
      }
      carrier.applyChange(change);
      const peer = factory.load(before);
      peer.mergeEncoded(carrier.encode());
      peer.mergeEncoded(carrier.encode());
      const reopened = factory.load(peer.encode());
      const { snapshot, origins } = projectOrigins(reopened);
      expect(origins.get(imported.id)).toEqual({
        ...imported,
        agentId: "source",
        createdBy: qualificationEffectIdentity(created),
      });
      expect(snapshot.payloads.get(destination)).toEqual(
        reopened.materializeHistoricalState(token).payloads.get(original),
      );
      expect(snapshot.payloads.get(original)).toMatchObject({
        bytes: Uint8Array.of(1),
      });
      expect(
        reopened.effects().get(qualificationEffectIdentity(context)),
      ).toEqual(context);

      // Both authoring and replay resolve actor/effect pairs as JSON values.
      const effectCopy = copy(' [ "writer", "original" ] ', "from-effect");
      reopened.applyChange({
        ...entity(other),
        payloads: [{ ...opaque, inlineContentId: other }],
        context: effectCopy,
      });
      const ambiguous = reopened.captureHistoricalState();
      const state = reopened.encode();
      expect(() =>
        reopened.applyChange({
          ...entity(ambiguousTarget),
          context: copy(ambiguous, "ambiguous"),
          payloads: [
            {
              ...opaque,
              inlineContentId: ambiguousTarget,
            },
          ],
        }),
      ).toThrow(/ambiguous/u);
      expect(reopened.encode()).toEqual(state);
      const specific = copy(copyReference(ambiguous, other), "specific");
      const duplicate = {
        ...entity(ambiguousTarget),
        payloads: [{ ...opaque, inlineContentId: ambiguousTarget }],
      };
      // The original now contains different bytes, despite the identical historical value.
      for (const wrong of [
        copyReference(ambiguous, original),
        copyReference(ambiguous, other, [0, 1]),
      ])
        expect(() =>
          reopened.applyChange({ ...duplicate, context: copy(wrong) }),
        ).toThrow();
      expect(reopened.encode()).toEqual(state);
      reopened.applyChange({ ...duplicate, context: specific });
      const restored = factory.load(reopened.encode());
      expect(
        restored.effects().get(qualificationEffectIdentity(specific)),
      ).toEqual(specific);
      expect(restored.snapshot().payloads.get(ambiguousTarget)).toEqual(
        snapshot.payloads.get(destination),
      );
      expect(restored.snapshot().payloads.get(other)).toEqual(
        snapshot.payloads.get(destination),
      );
      expect(
        restored.effects().get(qualificationEffectIdentity(effectCopy)),
      ).toEqual(effectCopy);
    });

    it("rejects opaque copy evidence prepared against the wrong historical view on load and delivery", () => {
      const seed = factory.create(root);
      const empty = seed.captureHistoricalState();
      seed.applyChange({
        ...entity(original),
        payloads: [opaque],
        context: created,
      });
      const before = seed.encode();
      const native =
        factory.candidate === "automerge"
          ? AutomergeImmutableRunDocument.load(before)
          : YjsImmutableRunDocument.load(before);
      const { provider, root: current, protocol } = native.activate();
      const view = provider.view(current);
      // Simulate untrusted incoming records whose byte contents are consistent
      // internally but whose claimed token predates the original.
      native.publish(
        prepareImmutableRunApplyCommandV1({
          state: {
            view,
            replicaUuid: native.freshReplicaUuid(),
            runSourceUnits: native.runSourceUnits,
            sourceIndexes: new Map(),
          },
          change: {
            ...entity(destination),
            payloads: [{ ...opaque, inlineContentId: destination }],
          },
          context: copy(empty),
          copySource: { reference: empty, view, protocol },
          positionCodec: factory.positionCodec,
        }),
      );
      const invalid = native.encode();
      expect(() => factory.load(invalid)).toThrow(/Opaque copy source/u);
      expect(() => seed.mergeEncoded(invalid)).toThrow(/Opaque copy source/u);
      expect(seed.encode()).toEqual(before);
    });

    it("keeps unrelated opaque writes out of a text transition's Origin evidence", () => {
      const seed = factory.create(root);
      const text = {
        kind: "replace-text",
        inlineContentId: original,
        mediaType: "text/plain",
        origin: author,
        text: "A",
      } as const;
      seed.applyChange({
        ...entity(original),
        payloads: [text],
        context: {
          ...created,
          newOrigin: { ...author, agentId: created.actorId },
        },
      });
      const before = seed.encode();
      const native =
        factory.candidate === "automerge"
          ? AutomergeImmutableRunDocument.load(before)
          : YjsImmutableRunDocument.load(before);
      const { provider, root: current, protocol } = native.activate();
      const view = provider.view(current);
      const descriptor = view.descriptorOf(original);
      if (descriptor?.kind !== "text") throw new Error("Missing source text.");
      const { generation, mediaType } = descriptor;
      expect(() =>
        prepareImmutableRunApplyCommandV1({
          state: {
            view,
            replicaUuid: native.freshReplicaUuid(),
            runSourceUnits: native.runSourceUnits,
            sourceIndexes: new Map(),
          },
          change: {
            inlineContents: [destination, other].map((inlineContentId) => ({
              blockId: root,
              inlineContentId,
            })),
            payloads: [
              { ...text, inlineContentId: destination },
              { ...opaque, inlineContentId: other },
            ],
          },
          context: copy(qualificationEffectIdentity(created)),
          transition: {
            kind: "copy",
            sourceRoot: current,
            sources: [
              {
                blockId: root,
                inlineContentId: original,
                generation,
                mediaType,
                projection: protocol.projectGeneration(current, generation),
              },
            ],
            destinations: [{ blockId: root, inlineContentId: destination }],
          },
          positionCodec: factory.positionCodec,
        }),
      ).toThrow(/unrelated payload/u);
    });

    for (const mediaType of ["text/plain", "text/markdown"]) {
      it(`copies a retained empty ${mediaType} entity without inventing an Origin or a text interval`, () => {
        const seed = factory.create(root);
        const text = {
          kind: "replace-text",
          inlineContentId: original,
          mediaType,
          text: "xx",
          origin: author,
        } as const;
        seed.applyChange({
          ...entity(original),
          context: { ...created, newOrigin: { ...author, agentId: "writer" } },
          payloads: [text],
        });
        seed.applyChange({
          context: { actorId: "writer", effectId: "clear" },
          payloads: [
            {
              kind: "delete-text",
              inlineContentId: original,
              start: 0,
              end: 2,
            },
          ],
        });
        const token = seed.captureHistoricalState();
        const base = seed.encode();
        const carrier = factory.load(base);
        const context = copy(copyReference(token, original));
        const empty = { ...text, text: "", inlineContentId: destination };
        expect(() =>
          carrier.applyChange({
            context,
            payloads: [{ ...empty, inlineContentId: original }],
          }),
        ).toThrow();
        expect(() =>
          carrier.applyChange({
            context: copy(copyReference(token, original, [0, 1])),
            payloads: [
              {
                kind: "insert-text",
                inlineContentId: original,
                offset: 0,
                text: "",
                origin: author,
              },
            ],
          }),
        ).toThrow();
        expect(carrier.encode()).toEqual(base);
        carrier.applyChange({
          ...entity(destination),
          context,
          payloads: [empty],
        });
        const peer = factory.load(base);
        peer.mergeEncoded(carrier.encode());
        const reopened = factory.load(peer.encode());
        const { snapshot, origins } = projectOrigins(reopened);
        expect(origins.size).toBe(0);
        expect(snapshot.payloads.get(destination)).toEqual({
          kind: "text",
          mediaType,
          text: "",
          spans: [],
        });
        expect(
          reopened.effects().get(qualificationEffectIdentity(context)),
        ).toEqual(context);
        expect(
          reopened.materializeHistoricalState(token).payloads.has(destination),
        ).toBe(false);
        const transitions = inspectAutomergeImmutableRunTransitionsV1(reopened);
        expect(transitions).toHaveLength(1);
        const transition = transitions[0]!;
        expect(transition[1]).toBe("copy");
        expect(transition[3][0]![2]).not.toEqual(transition[4][0]![2]);
        expect(transition[5]).toHaveLength(0);
        expect(transition[6].length).toBeGreaterThan(0);
      });

      it(`copies a complete ${mediaType} entity and pastes its attributed interval atomically`, () => {
        const seed = factory.create(root);
        seed.applyChange({
          ...entity(original),
          payloads: [
            {
              kind: "replace-text",
              inlineContentId: original,
              mediaType,
              text: "a😀z",
              origin: author,
            },
            {
              kind: "insert-text",
              inlineContentId: original,
              offset: 3,
              text: "β",
              origin: imported,
            },
          ],
          context: created,
        });
        const retained = seed.captureHistoricalState();
        const carrier = factory.load(seed.encode());
        const insertion = {
          kind: "insert-text",
          inlineContentId: destination,
          offset: 1,
          text: "😀",
          origin: author,
        } as const;
        const next = { ...insertion, offset: 3, text: "β", origin: imported };
        carrier.applyChange({
          ...entity(destination),
          payloads: [
            {
              kind: "replace-text",
              inlineContentId: destination,
              mediaType,
              text: "a😀",
              origin: author,
            },
            next,
            { ...insertion, offset: 4, text: "z" },
          ],
          context: copy(qualificationEffectIdentity(created), "entity"),
        });
        const copied = factory.load(carrier.encode());
        expect(copied.snapshot().payloads.get(destination)).toEqual(
          seed.snapshot().payloads.get(original),
        );
        const remove = {
          kind: "delete-text",
          inlineContentId: destination,
          start: 0,
          end: 3,
        } as const;
        const context = copy(retained, "paste");
        const first = { ...insertion, offset: 0 };
        const second = { ...next, offset: 2 };
        const before = copied.encode();
        const invalidChanges: readonly IntegratedPayloadChange[][] = [
          [remove],
          [remove, insertion, next],
          [remove, first, next],
          [remove, first, { ...second, inlineContentId: original }],
          [remove, first, { ...second, text: "z", origin: author }],
          [remove, first, { ...second, origin: author }],
          [{ ...remove, end: 2 }, first, second],
        ];
        for (const payloads of invalidChanges) {
          expect(() => copied.applyChange({ payloads, context })).toThrow();
          expect(copied.encode()).toEqual(before);
          expect(copied.effects()).toEqual(carrier.effects());
        }
        copied.applyChange({ payloads: [remove, first, second], context });
        const recovered = factory.load(copied.encode());
        expect(recovered.snapshot().payloads.get(destination)).toEqual({
          kind: "text",
          mediaType,
          text: "😀ββz",
          spans: [
            { text: "😀", origin: author },
            { text: "ββ", origin: imported },
            { text: "z", origin: author },
          ],
        });
        expect(
          recovered.effects().get(qualificationEffectIdentity(context)),
        ).toEqual(context);
        expect(recovered.materializeHistoricalState(retained)).toEqual(
          seed.snapshot(),
        );
      });
    }
  });
}
