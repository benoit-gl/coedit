import { describe, expect, it } from "vitest";
import {
  parseBlockId,
  parseInlineContentId,
} from "../../../src/domain/index.js";
import {
  createYjsImmutableRunCarrierFactory,
  createAutomergeImmutableRunCarrierFactory,
} from "./automergeCarrier.js";
import { commandByteOptions } from "./commandByteFixture.js";
import type { IntegratedDocumentCarrier } from "../integrated/carrier.js";

const codec = { encode: (x: string) => x, decode: (x: string) => x };
const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const order = { compare, comparePrimary: compare };
const root = parseBlockId("11000000-0000-4000-8000-000000000001");
const blockId = parseBlockId("11000000-0000-4000-8000-000000000002");
const inlineContentId = parseInlineContentId(
  "11000000-0000-4000-8000-000000000003",
);
const origin = { kind: "human", id: "witness" } as const;
const text = (s: string) => ({
  kind: "replace-text" as const,
  inlineContentId,
  mediaType: "text/markdown",
  text: s,
  origin,
});
const append = (d: IntegratedDocumentCarrier<string>, s: string) => {
  d.applyChange({
    context: { actorId: s, effectId: "edit" },
    payloads: [
      { kind: "insert-text", inlineContentId, offset: 1, text: s, origin },
    ],
  });
};
const read = (d: IntegratedDocumentCarrier<string>) =>
  d.snapshot().payloads.get(inlineContentId);
for (const factory of [
  createYjsImmutableRunCarrierFactory(codec, order, commandByteOptions),
  createAutomergeImmutableRunCarrierFactory(codec, order, commandByteOptions),
]) {
  describe(factory.candidate + " command register", () => {
    it.each([true, false])(
      "projects the maximal effect on both peers and after reload (opaque loser %s)",
      (opaque) => {
        const doc = factory.create(root);
        doc.applyChange({
          context: { actorId: "zz", effectId: "seed" },
          placements: [{ blockId, placement: { depth: 1, position: "a" } }],
          inlineContents: [{ blockId, inlineContentId }],
          payloads: [text("s")],
        });
        const a = factory.load(doc.encode()),
          b = factory.load(doc.encode());
        a.applyChange({
          context: { actorId: "a", effectId: "1" },
          payloads: [
            opaque
              ? {
                  kind: "replace-opaque",
                  inlineContentId,
                  mediaType: "application/octet-stream",
                  bytes: Uint8Array.of(7),
                  origin,
                }
              : text("a"),
          ],
        });
        b.applyChange({
          context: { actorId: "b", effectId: "1" },
          payloads: [text("b")],
        });
        if (!opaque) append(a, "loser");
        append(b, "win");
        const left = a.captureHistoricalState(),
          right = b.captureHistoricalState();
        const lost = read(a);
        const leftBytes = a.encode(),
          rightBytes = b.encode();
        a.mergeEncoded(rightBytes);
        b.mergeEncoded(leftBytes);
        for (const replica of [
          a,
          b,
          factory.load(a.encode()),
          factory.load(b.encode()),
        ]) {
          expect(read(replica)).toMatchObject({ text: "bwin" });
          expect(
            replica
              .materializeHistoricalState(left)
              .payloads.get(inlineContentId),
          ).toEqual(lost);
          expect(
            replica
              .materializeHistoricalState(right)
              .payloads.get(inlineContentId),
          ).toEqual(read(replica));
          append(replica, "+");
          expect(read(factory.load(replica.encode()))).toMatchObject({
            text: "b+win",
          });
        }
      },
    );
    it("retains a concurrent alternative after a lower-ranked successor supersedes the other winner", () => {
      const base = factory.create(root);
      base.applyChange({
        placements: [{ blockId, placement: { depth: 1, position: "a" } }],
        inlineContents: [{ blockId, inlineContentId }],
        payloads: [text("base")],
      });
      const a = factory.load(base.encode()),
        b = factory.load(base.encode());
      const replace = (d: IntegratedDocumentCarrier<string>, actorId: string) =>
        d.applyChange({
          context: { actorId, effectId: "replace" },
          payloads: [text(actorId)],
        });
      replace(a, "z");
      replace(b, "m");
      const c = factory.load(a.encode());
      replace(c, "a");
      a.mergeEncoded(b.encode());
      expect(read(a)).toMatchObject({ text: "z" });
      a.mergeEncoded(c.encode());
      expect(read(a)).toMatchObject({ text: "m" });
      replace(a, "0");
      expect(read(factory.load(a.encode()))).toMatchObject({ text: "0" });
    });
  });
}
