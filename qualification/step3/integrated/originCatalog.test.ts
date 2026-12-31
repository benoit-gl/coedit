import { describe, expect, it } from "vitest";
import {
  parseBlockId,
  parseDocumentId,
  parseInlineContentId,
} from "../../../src/domain/index.js";
import {
  decodePrivateClipboard,
  encodePrivateClipboard,
} from "../editor/clipboard.js";
import {
  commandByteFactory,
  yjsCommandByteFactory,
} from "../immutableRuns/commandByteFixture.js";
import type { QualificationOrigin } from "../payload/carrier.js";
import type { QualificationOriginEvent } from "./effectContext.js";
import { projectOrigins, readOriginCatalog } from "./originCatalog.js";

const documentId = parseDocumentId("53000000-0000-4000-8000-000000000001");
const root = parseBlockId("53000000-0000-4000-8000-000000000002");
const inlineContentId = parseInlineContentId(
  "53000000-0000-4000-8000-000000000003",
);
const opaque = parseInlineContentId("53000000-0000-4000-8000-000000000004");
const original = { id: "first", kind: "human", agentId: "alice" } as const;
const imported = {
  id: "second",
  kind: "imported",
  agentId: "external",
  source: "draft.md",
} as const;

function reference({ id, kind }: QualificationOrigin): QualificationOrigin {
  return { id, kind };
}

function insert(origin: QualificationOrigin, offset: number, text: string) {
  return {
    kind: "insert-text",
    inlineContentId,
    offset,
    text,
    origin: reference(origin),
  } as const;
}

function type(id: string, offset: number, text: string, actorId = "alice") {
  const newOrigin = { id, kind: "human", agentId: actorId } as const;
  return {
    context: { actorId, effectId: `type-${id}`, newOrigin },
    payloads: [insert(newOrigin, offset, text)],
  };
}

function record(
  event: QualificationOriginEvent,
  actorId: string,
  effectId: string,
) {
  return { ...event, createdBy: JSON.stringify([actorId, effectId]) };
}

for (const factory of [commandByteFactory, yjsCommandByteFactory]) {
  for (const mediaType of ["text/plain", "text/markdown"]) {
    function seed() {
      const carrier = factory.create(root);
      carrier.applyChange({
        inlineContents: [{ blockId: root, inlineContentId }],
        context: { actorId: "alice", effectId: "seed", newOrigin: original },
        payloads: [
          {
            kind: "replace-text",
            mediaType,
            inlineContentId,
            origin: reference(original),
            text: "ab",
          },
        ],
      });
      return carrier;
    }

    describe(`${factory.candidate} command-byte Origin records for ${mediaType}`, () => {
      it("resolves each authored unit and detaches same-agent events at the requested state", () => {
        const carrier = seed();
        const state = carrier.captureHistoricalState();
        const before = projectOrigins(carrier);
        const edit = type("next", 1, "\r\n😀");
        const revision = carrier.readOrdinaryTextRange(
          inlineContentId,
          0,
          2,
        )!.revision;
        carrier.applyOrdinaryChange(edit, revision);
        carrier.applyChange(type("prefix", 0, "x", "bob"));
        carrier.applyChange(type("middle", 2, "*", "bob"));
        carrier.applyChange(type("suffix", 8, "y", "bob"));
        const { snapshot, origins } = projectOrigins(carrier);
        const spans = [
          ["x", "prefix"],
          ["a", "first"],
          ["*", "middle"],
          ["\r\n😀", "next"],
          ["b", "first"],
          ["y", "suffix"],
        ].map(([text, id]) => ({ text, origin: { kind: "human", id } }));
        expect(snapshot.payloads.get(inlineContentId)).toEqual({
          kind: "text",
          mediaType,
          text: "xa*\r\n😀by",
          spans,
        });
        expect(origins.size).toBe(5);
        expect(origins.get("first")).toEqual(record(original, "alice", "seed"));
        expect(origins.get("next")).toEqual(
          record(edit.context.newOrigin, "alice", "type-next"),
        );
        for (const id of ["prefix", "middle", "suffix"])
          expect(origins.get(id)).toEqual({
            id,
            kind: "human",
            agentId: "bob",
            createdBy: JSON.stringify(["bob", `type-${id}`]),
          });

        expect(Reflect.set(origins.get("first")!, "agentId", "spoof")).toBe(
          false,
        );
        if (origins instanceof Map) origins.clear();
        if (snapshot.payloads instanceof Map) snapshot.payloads.clear();
        const reopened = factory.load(carrier.encode());
        expect(projectOrigins(reopened, state)).toEqual(before);
        expect(projectOrigins(reopened).origins.size).toBe(5);
        expect(
          projectOrigins(reopened).snapshot.payloads.get(inlineContentId),
        ).toMatchObject({ spans });
      });

      it("binds a trusted event to its first successful publication and rejects ordinary spoofing", () => {
        const carrier = seed();
        const base = carrier.encode();
        const good = type("reserved", 0, "!");
        const { context, payloads } = good;
        const { actorId, effectId, newOrigin } = context;
        for (const invalid of [
          { payloads, context: { actorId, effectId } },
          { payloads, context: { ...context, actorId: "mallory" } },
          {
            payloads,
            context: { ...context, newOrigin: { ...newOrigin, agentId: "" } },
          },
          {
            payloads,
            context: { ...context, newOrigin: { ...newOrigin, source: "" } },
          },
          {
            payloads,
            context: {
              ...context,
              newOrigin: { ...newOrigin, kind: "ai" } as const,
            },
          },
          { payloads: [insert(original, 0, "!")], context },
          {
            payloads: [insert(original, 0, "!")],
            context: { actorId, effectId, newOrigin: original },
          },
          { payloads: [...payloads, insert(original, 1, "spoof")], context },
          {
            payloads: [...payloads, insert(newOrigin, 99, "out of range")],
            context,
          },
          {
            payloads: [
              {
                kind: "delete-text" as const,
                inlineContentId,
                start: 0,
                end: 1,
              },
            ],
            context,
          },
        ]) {
          expect(() => carrier.applyChange(invalid)).toThrow();
          expect(carrier.encode()).toEqual(base);
          expect(readOriginCatalog(carrier).size).toBe(1);
          expect(carrier.effects().size).toBe(1);
        }
        carrier.applyChange(good);
        Object.assign(context.newOrigin, { id: "mutated" });
        const fresh = factory.load(carrier.encode());
        expect(projectOrigins(fresh).origins.get("reserved")).toEqual({
          id: "reserved",
          kind: "human",
          agentId: "alice",
          createdBy: '["alice","type-reserved"]',
        });
      });

      it("preserves imported and human records through same-document private paste and restore", () => {
        const carrier = seed();
        carrier.applyChange({
          context: {
            actorId: "reader",
            effectId: "import",
            newOrigin: imported,
          },
          payloads: [insert(imported, 1, "ß")],
        });
        const token = carrier.captureHistoricalState();
        const retained = projectOrigins(carrier, token);
        const source = retained.snapshot.payloads.get(inlineContentId);
        if (source?.kind !== "text") throw new Error("Missing text source.");
        const clipboard = encodePrivateClipboard(
          source,
          0,
          2,
          documentId,
          token,
        );
        const reopened = factory.load(carrier.encode());
        const beforeCopy = reopened.encode();
        const forged = type("spoof", 0, "a", "paster");
        expect(() =>
          reopened.applyChange({
            ...forged,
            context: {
              ...forged.context,
              source: { kind: "copy", reference: token },
            },
          }),
        ).toThrow(/Origin/u);
        expect(() =>
          reopened.restoreHistoricalState(token, forged.context),
        ).toThrow(/Origin/u);
        expect(reopened.encode()).toEqual(beforeCopy);
        const pasted = decodePrivateClipboard(
          clipboard.privateText,
          clipboard.plainText,
          documentId,
          readOriginCatalog(reopened),
          { id: "fallback", kind: "unknown" },
          { maxEncodedLength: 4096, maxSpans: 5, maxTextLength: 10 },
          (reference) => reference === token,
        );
        if (!pasted.source) throw new Error("Missing private copy source.");
        expect(pasted.privateOriginPreserved).toBe(true);
        reopened.applyChange({
          context: {
            actorId: "paster",
            effectId: "paste",
            source: pasted.source,
          },
          payloads: [
            { kind: "delete-text", inlineContentId, start: 2, end: 3 },
            ...pasted.spans.map(({ text, origin }, index) =>
              insert(origin, 2 + index, text),
            ),
          ],
        });
        const afterPaste = projectOrigins(reopened);
        expect(afterPaste.origins).toEqual(retained.origins);
        expect(afterPaste.origins.get("second")).toEqual(
          record(imported, "reader", "import"),
        );
        expect(afterPaste.snapshot.payloads.get(inlineContentId)).toMatchObject(
          {
            text: "aßaß",
            spans: [...pasted.spans, ...pasted.spans].map(
              ({ text, origin }) => ({
                text,
                origin: reference(origin),
              }),
            ),
          },
        );
        reopened.applyChange({
          payloads: [
            { kind: "delete-text", inlineContentId, start: 0, end: 4 },
          ],
          context: { actorId: "paster", effectId: "erase" },
        });
        expect(projectOrigins(reopened).origins.size).toBe(0);
        const deleted = factory.load(reopened.encode());
        expect(readOriginCatalog(deleted)).toEqual(retained.origins);
        expect(projectOrigins(deleted, token)).toEqual(retained);
        deleted.restoreHistoricalState(token, {
          actorId: "restorer",
          effectId: "restore",
        });
        const restored = factory.load(deleted.encode());
        expect(projectOrigins(restored)).toEqual(retained);
        for (const [actorId, effectId, kind] of [
          ["paster", "paste", "copy"],
          ["restorer", "restore", "restore"],
        ])
          expect(
            restored.effects().get(JSON.stringify([actorId, effectId])),
          ).toEqual({
            actorId,
            effectId,
            source: { kind, reference: token },
          });
      });

      it("converges on independent branches and rejects conflicting reuse, even after reopen", () => {
        const base = seed().encode();
        const alice = factory.load(base);
        const bob = factory.load(base);
        const conflict = factory.load(base);
        alice.applyChange(type("one", 0, "A"));
        bob.applyChange(type("two", 2, "B", "bob"));
        conflict.applyChange(type("one", 1, "C", "carol"));
        const a = alice.encode(),
          b = bob.encode();
        alice.mergeEncoded(b);
        bob.mergeEncoded(a);
        bob.mergeEncoded(a);
        const after = projectOrigins(alice);
        expect(after).toEqual(projectOrigins(bob));
        expect(after.origins.size).toBe(3);
        expect(after.snapshot.payloads.get(inlineContentId)).toMatchObject({
          text: "AabB",
        });
        for (const replica of [alice, factory.load(bob.encode())]) {
          const before = replica.encode();
          expect(() => replica.mergeEncoded(conflict.encode())).toThrow(
            /Origin/u,
          );
          expect(() =>
            replica.applyChange(type("two", 1, "X", "other")),
          ).toThrow(/Origin/u);
          expect(replica.encode()).toEqual(before);
          expect(projectOrigins(replica)).toEqual(after);
        }
      });

      it("leaves empty text unclaimed and rejects mixing catalog and ID-only branches", () => {
        const empty = factory.create(root);
        empty.applyChange({
          inlineContents: [{ blockId: root, inlineContentId }],
          context: { actorId: "alice", effectId: "empty" },
          payloads: [
            {
              kind: "replace-text",
              mediaType,
              inlineContentId,
              text: "",
              origin: reference(original),
            },
          ],
        });
        expect(projectOrigins(empty).origins.size).toBe(0);
        const legacy = factory.load(empty.encode());
        legacy.applyChange({
          context: { actorId: "alice", effectId: "legacy" },
          payloads: [insert(original, 0, "a")],
        });
        expect(() => projectOrigins(legacy)).toThrow(/Origin/u);
        expect(() => legacy.applyChange(type("new", 0, "b"))).toThrow(
          /Origin/u,
        );
        empty.applyChange(type(original.id, 0, "c", "other"));
        expect(projectOrigins(empty).origins.get(original.id)?.agentId).toBe(
          "other",
        );
        for (const [target, branch] of [
          [empty, legacy],
          [legacy, empty],
        ] as const) {
          const before = target.encode();
          expect(() => target.mergeEncoded(branch.encode())).toThrow(/Origin/u);
          expect(target.encode()).toEqual(before);
        }
      });

      it("publishes a single event across text and opaque material and keeps overwritten records", () => {
        const carrier = seed();
        for (const kind of ["automation", "ai", "unknown"] as const) {
          const event = { kind, id: kind, agentId: `agent-${kind}` };
          carrier.applyChange({
            ...(kind === "automation"
              ? { inlineContents: [{ blockId: root, inlineContentId: opaque }] }
              : {}),
            context: {
              actorId: event.agentId,
              effectId: "job",
              newOrigin: event,
            },
            payloads: [
              {
                kind: "replace-text",
                inlineContentId,
                mediaType,
                text: kind,
                origin: reference(event),
              },
              {
                kind: "replace-opaque",
                inlineContentId: opaque,
                mediaType: "application/octet-stream",
                bytes: Uint8Array.of(255, 0),
                origin: reference(event),
              },
            ],
          });
          const { snapshot, origins } = projectOrigins(carrier);
          expect(origins.size).toBe(1);
          expect(origins.get(kind)).toEqual(
            record(event, event.agentId, "job"),
          );
          expect(snapshot.payloads.get(opaque)).toMatchObject({
            origin: reference(event),
          });
        }
        const reopened = factory.load(carrier.encode());
        expect(readOriginCatalog(reopened).size).toBe(4);
        expect(() => reopened.applyChange(type("ai", 0, "x"))).toThrow(
          /Origin/u,
        );
      });
    });
  }
}
