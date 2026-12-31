import { describe, expect, it } from "vitest";
import {
  parseBlockId,
  parseInlineContentId,
} from "../../../src/domain/index.js";
import {
  commandByteFactory,
  yjsCommandByteFactory,
} from "../immutableRuns/commandByteFixture.js";
import { localDensePositionAllocator as positions } from "../structure/localDensePosition.js";
import { createAutomergeIntegratedDocumentCarrierFactory } from "./automergeIntegratedDocumentCarrier.js";
import { createYjsIntegratedDocumentCarrierFactory } from "./yjsIntegratedDocumentCarrier.js";
import type { IntegratedPayloadChange } from "./carrier.js";

const root = parseBlockId("71000000-0000-4000-8000-000000000001");
const content = parseInlineContentId("71000000-0000-4000-8000-000000000002");
const origin = (id: string) => ({ kind: "human" as const, id });
const original = "abcdef";
const orders = ["LRT", "LTR", "RLT", "RTL", "TLR", "TRL"];

for (const factory of [
  createYjsIntegratedDocumentCarrierFactory(positions, positions),
  createAutomergeIntegratedDocumentCarrierFactory(positions, positions),
  commandByteFactory,
  yjsCommandByteFactory,
]) {
  const label =
    factory === commandByteFactory || factory === yjsCommandByteFactory
      ? `${factory.candidate} command-bytes`
      : factory.candidate;
  const labels = ["text/plain", "text/markdown"] as const;
  describe.each(labels)(label + " %s edits", (mediaType) => {
    for (const mode of ["insert", "delete", "splice", "mixed"]) {
      it(
        "converges at equal and adjacent boundaries for " + mode,
        () => {
          const seed = factory.create(root);
          seed.applyChange({
            inlineContents: [{ blockId: root, inlineContentId: content }],
            payloads: [
              {
                kind: "replace-text",
                inlineContentId: content,
                mediaType,
                text: original,
                origin: origin("seed"),
              },
            ],
            context: { actorId: "seed", effectId: "initial" },
          });
          const base = seed.encode();
          const packets = new Map<string, Uint8Array>();
          const cuts = new Map<string, number>();
          const inserts = new Map<string, number>();
          for (const id of "LRT") {
            const peer = factory.load(base);
            const offset = id === "T" ? 1 : 2;
            const changes: IntegratedPayloadChange[] = [];
            if (mode !== "insert" && !(mode === "mixed" && id === "L")) {
              cuts.set(id, offset);
              changes.push({
                kind: "delete-text",
                inlineContentId: content,
                start: offset,
                end: offset + 2,
              });
            }
            if (mode !== "delete" && !(mode === "mixed" && id === "T")) {
              inserts.set(id, offset);
              changes.push({
                kind: "insert-text",
                inlineContentId: content,
                offset,
                text: id,
                origin: origin(id),
              });
            }
            peer.applyChange({
              payloads: changes,
              context: { actorId: id, effectId: "branch" },
            });
            packets.set(id, peer.encode());
          }

          // Each two-peer subset occurs in both orders before the delayed third
          // peer arrives. Keep tie order candidate-specific but require every
          // surviving original unit and every new unit with its exact Origin.
          const observed = new Map<string, string>();
          for (const order of orders) {
            const receiver = factory.load(base);
            for (const [index, id] of [...order].entries()) {
              receiver.mergeEncoded(packets.get(id)!);
              if (index === 0) continue;
              const members = [...order.slice(0, index + 1)].sort();
              const subset = members.join("");
              const payload = receiver.snapshot().payloads.get(content);
              if (payload?.kind !== "text") throw new Error("Lost shared text");
              const survivors = [...original]
                .filter(
                  (_, i) =>
                    !members.some((key) => {
                      const start = cuts.get(key);
                      return start !== undefined && i >= start && i < start + 2;
                    }),
                )
                .join("");
              const added = members.filter((key) => inserts.has(key));
              expect(payload.mediaType).toBe(mediaType);
              expect(payload.text.replace(/[LRT]/gu, "")).toBe(survivors);
              expect(
                [...payload.text].filter((c) => !original.includes(c)).sort(),
              ).toEqual(added);
              for (const key of added) {
                const offset = inserts.get(key)!;
                const before = [...survivors]
                  .filter((c) => original.indexOf(c) < offset)
                  .join("");
                expect(
                  payload.text
                    .slice(0, payload.text.indexOf(key))
                    .replace(/[LRT]/gu, ""),
                ).toBe(before);
              }
              expect(
                payload.spans.flatMap((span) =>
                  [...span.text].map((c) => [c, span.origin]),
                ),
              ).toEqual(
                [...payload.text].map((c) => [
                  c,
                  origin(original.includes(c) ? "seed" : c),
                ]),
              );
              if (!observed.has(subset)) observed.set(subset, payload.text);
              expect(payload.text).toBe(observed.get(subset));
              const snapshot = receiver.snapshot();
              receiver.mergeEncoded(packets.get(order[0]!)!);
              expect(receiver.snapshot()).toEqual(snapshot);
              const reopened = factory.load(receiver.encode());
              expect(reopened.snapshot()).toEqual(snapshot);
              expect(reopened.effects().size).toBe(members.length + 1);
            }
          }
        },
        30_000,
      );
    }
  });
}
