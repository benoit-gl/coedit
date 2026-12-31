import * as A from "@automerge/automerge";
import * as Y from "yjs";
import { describe, expect, it } from "vitest";

import { commandByteOptions, isYjsReceiver } from "./commandByteFixture.js";
import { AutomergeImmutableRunDocument } from "./nativeDocument.js";
import { copyReference } from "./inferredCopy.js";
import { YjsByteStore } from "./yjsByteStore.js";
import { unpackYjsCommand } from "./yjsCommandHistory.js";
import { decodeStoredPacksV1 } from "./changeMessageRecords.js";
import {
  parseBlockId,
  parseInlineContentId,
} from "../../../src/domain/index.js";
import type {
  IntegratedDocumentCarrier,
  IntegratedDocumentCarrierFactory,
} from "../integrated/carrier.js";
import {
  createProbeRange,
  resolveProbeRange,
  resolveProbeText,
  type ProbeTransition,
} from "../integrated/rangeProbe.js";
import {
  applyAutomergeImmutableRunFixtureTransitionV1,
  createAutomergeImmutableRunCarrierFactory,
  createYjsImmutableRunCarrierFactory,
} from "./automergeCarrier.js";
import {
  ImmutableRunProtocolV1,
  type ImmutableRunGenerationProjectionV1,
} from "./protocol.js";
import {
  type CanonicalRecordEntry,
  type RecordRef,
  type TransitionBody,
} from "./record.js";

const uuid = (n: number): string =>
  `ec000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`;
const root = parseBlockId(uuid(1));
const leftBlock = parseBlockId(uuid(2));
const rightBlock = parseBlockId(uuid(3));
const left = parseInlineContentId(uuid(4));
const right = parseInlineContentId(uuid(5));
const copied = parseInlineContentId(uuid(6));
const human = { id: "human", kind: "human" } as const;
const automation = { id: "automation", kind: "automation" } as const;
const spans = [
  { text: "ab", origin: human },
  { text: "CDef", origin: automation },
];
const codec = {
  encode: (value: string): string => value,
  decode: (value: string): string => value,
};
const compare = (a: string, b: string): -1 | 0 | 1 =>
  a < b ? -1 : a > b ? 1 : 0;
function seed(
  factory: IntegratedDocumentCarrierFactory<string>,
  mediaType = "text/plain",
): IntegratedDocumentCarrier<string> {
  const carrier = factory.create(root);
  carrier.applyChange({
    context: { actorId: "actor", effectId: "seed" },
    placements: [
      { blockId: leftBlock, placement: { depth: 1, position: "b" } },
    ],
    inlineContents: [{ inlineContentId: left, blockId: leftBlock }],
    payloads: [
      {
        kind: "replace-text",
        inlineContentId: left,
        mediaType,
        text: "ab",
        origin: human,
      },
      {
        kind: "insert-text",
        inlineContentId: left,
        offset: 2,
        text: "CDef",
        origin: automation,
      },
    ],
  });
  return carrier;
}

const joinSources = [
  { blockId: leftBlock, inlineContentId: left },
  { blockId: rightBlock, inlineContentId: right },
];

function splitParagraph(
  carrier: IntegratedDocumentCarrier<string>,
  mediaType: string,
): void {
  applyAutomergeImmutableRunFixtureTransitionV1(carrier, {
    kind: "split",
    sources: [{ blockId: leftBlock, inlineContentId: left }],
    destinations: [
      {
        blockId: leftBlock,
        inlineContentId: left,
        mediaType,
        spans: [spans[0]!],
      },
      {
        blockId: rightBlock,
        inlineContentId: right,
        mediaType,
        spans: [spans[1]!],
      },
    ],
    // Current tree order is right then left; lineage remains left then right.
    placements: [
      { blockId: rightBlock, placement: { depth: 1, position: "a" } },
    ],
    context: { actorId: "actor", effectId: "split" },
  });
}

function mergeParagraphs(
  carrier: IntegratedDocumentCarrier<string>,
  mediaType: string,
): void {
  applyAutomergeImmutableRunFixtureTransitionV1(carrier, {
    kind: "merge",
    sources: joinSources,
    deleteBlockIds: [rightBlock],
    destinations: [
      {
        blockId: leftBlock,
        inlineContentId: left,
        mediaType,
        spans,
      },
    ],
    context: { actorId: "actor", effectId: "merge" },
  });
}

function sameRef(a: RecordRef, b: RecordRef): boolean {
  return a[0] === b[0] && a[1] === b[1];
}

function interval(
  projection: ImmutableRunGenerationProjectionV1,
  run: RecordRef,
  start: number,
  end: number,
): readonly [number, number] {
  const first = projection.units.findIndex(
    (unit) => sameRef(unit.run, run) && unit.offset === start,
  );
  const last = projection.units.findIndex(
    (unit) => sameRef(unit.run, run) && unit.offset === end - 1,
  );
  expect(first).toBeGreaterThanOrEqual(0);
  expect(last - first + 1).toBe(end - start);
  for (let offset = start; offset < end; offset++) {
    const unit = projection.units[first + offset - start]!;
    expect(sameRef(unit.run, run)).toBe(true);
    expect(unit.offset).toBe(offset);
  }
  return [first, last + 1];
}

/**
 * Test-only bridge from validated persisted source mappings to the existing
 * Range probe's explicitly supplied span-lineage edges. It selects no public
 * Range encoding, continuing identity or positional split-boundary policy.
 */
function persistedEdge(
  carrier: IntegratedDocumentCarrier<string>,
  kind: TransitionBody[1],
  from: string,
  to: string,
): ProbeTransition {
  const entries = new Map<string, CanonicalRecordEntry>();
  const bytes = carrier.encode();
  if (carrier.candidate === "yjs") {
    for (const [key, value] of YjsByteStore.load(bytes).entries()) {
      if (key.startsWith("capture:")) continue;
      const packet = unpackYjsCommand(key, value);
      if (packet.join) entries.set(packet.join.key, packet.join);
      for (const entry of packet.entries) entries.set(entry.key, entry);
    }
  } else {
    const layout = AutomergeImmutableRunDocument.load(bytes).layout;
    for (const change of A.getAllChanges(A.load(bytes)))
      for (const pack of decodeStoredPacksV1(A.decodeChange(change), layout))
        for (const entry of pack.entries) entries.set(entry.key, entry);
  }
  const records = [...entries.values()];
  const model = ImmutableRunProtocolV1.validate(records);
  const transitionEntry = records.find(
    (entry) =>
      entry.record[3] === "transition-v1" && entry.record[10][1] === kind,
  );
  if (transitionEntry?.record[3] !== "transition-v1")
    throw new TypeError("Fixture transition was not retained.");
  const body = transitionEntry.record[10] as TransitionBody;
  const manifest = records.find(
    (entry) =>
      entry.record[3] === "manifest" &&
      entry.record[2] === transitionEntry.record[8],
  );
  if (manifest === undefined)
    throw new TypeError("Fixture transition manifest was not retained.");
  return {
    from,
    to,
    lineage: body[5]
      .filter((mapping) => mapping[8] === "lineage")
      .map((mapping) => {
        const source = model.projectGeneration(body[2], mapping[0][2]);
        const destination = model.projectGeneration(
          manifest.ref,
          mapping[4][2],
        );
        const [sourceStart, sourceEnd] = interval(
          source,
          mapping[1],
          mapping[2],
          mapping[3],
        );
        const [targetStart] = interval(
          destination,
          mapping[5],
          mapping[6],
          mapping[7],
        );
        return {
          sourceInlineContentId: parseInlineContentId(mapping[0][1]),
          sourceStart,
          sourceEnd,
          targetBlockId: parseBlockId(mapping[4][0]),
          targetInlineContentId: parseInlineContentId(mapping[4][1]),
          targetStart,
        };
      }),
  };
}

describe.each([
  {
    label: "immutable-run",
    options: { purePositionDecoder: true },
    create: createAutomergeImmutableRunCarrierFactory,
  },
  {
    label: "Automerge command-bytes",
    options: commandByteOptions,
    create: createAutomergeImmutableRunCarrierFactory,
  },
  {
    label: "Yjs command-bytes",
    options: commandByteOptions,
    create: createYjsImmutableRunCarrierFactory,
  },
])(
  "$label persisted Range feasibility",
  { timeout: 120_000 },
  ({ options, create }) => {
    const factory = create(
      codec,
      { compare, comparePrimary: compare },
      options,
    );
    if (options === commandByteOptions) {
      if (factory.candidate === "yjs") {
        const insert = (
          inlineContentId: typeof left,
          offset: number,
          text: string,
        ) =>
          ({
            kind: "insert-text",
            inlineContentId,
            offset,
            text,
            origin: human,
          }) as const;
        function checkReceipt(
          author: IntegratedDocumentCarrier<string>,
          peer: IntegratedDocumentCarrier<string>,
          route: "project" | "reconcile",
        ) {
          const update = Y.diffUpdate(
            author.encode(),
            Y.encodeStateVectorFromUpdate(peer.encode()),
          );
          const stale = peer.readOrdinaryTextRange(left, 0, 0)!.revision;
          author.mergeEncoded(peer.encode());
          if (!isYjsReceiver(peer))
            throw new Error("Missing Yjs update transport.");
          expect(peer.receiveSyncMessage(undefined, update)).toMatchObject({
            route,
          });
          const current = peer.readOrdinaryTextRange(left, 0, 0)!.revision;
          expect(current).not.toBe(stale);
          expect(peer.receiveSyncMessage(undefined, update)).toMatchObject({
            route: "unchanged",
          });
          expect(peer.readOrdinaryTextRange(left, 0, 0)!.revision).toBe(
            current,
          );
          for (const replica of [peer, factory.load(peer.encode())]) {
            expect(replica.snapshot()).toEqual(author.snapshot());
            expect(replica.effects()).toEqual(author.effects());
          }
        }
        it("keeps outbound runs hidden when reconstructing an erase on the still-live source", () => {
          const author = seed(factory);
          splitParagraph(author, "text/plain");
          const writer = factory.load(author.encode());
          mergeParagraphs(author, "text/plain");
          writer.applyChange({
            context: { actorId: "a", effectId: "routed" },
            payloads: [insert(right, 1, "!")],
          });
          writer.applyChange({
            context: { actorId: "a", effectId: "independent" },
            payloads: [insert(right, 0, "0")],
          });
          author.mergeEncoded(writer.encode());
          const peer = factory.load(author.encode());
          writer.applyChange({
            context: { actorId: "a", effectId: "erase" },
            payloads: [
              { kind: "delete-text", inlineContentId: right, start: 2, end: 3 },
            ],
          });
          peer.mergeEncoded(writer.encode());
          author.applyChange({
            context: { actorId: "b", effectId: "continue" },
            payloads: [insert(right, 3, "?")],
          });
          checkReceipt(author, peer, "project");
          expect(peer.snapshot().payloads.get(left)).toMatchObject({
            text: "abCDef",
          });
          expect(peer.snapshot().payloads.get(right)).toMatchObject({
            text: "0CD?ef",
          });
        });
        it.each(["two targets", "retained copy"])(
          "stages the complete ordinary Yjs command for %s",
          (kind) => {
            const author = seed(factory);
            const copy = kind === "retained copy";
            if (!copy) splitParagraph(author, "text/plain");
            const reference = copy
              ? copyReference(author.captureHistoricalState(), left, [0, 1])
              : undefined;
            const peer = factory.load(author.encode());
            author.applyOrdinaryChange(
              {
                context: {
                  actorId: "author",
                  effectId: "both",
                  ...(reference
                    ? { source: { kind: "copy" as const, reference } }
                    : {}),
                },
                payloads: copy
                  ? [insert(left, 1, "a")]
                  : [insert(left, 1, "!"), insert(right, 2, "?")],
              },
              author.readOrdinaryTextRange(left, 0, 0)!.revision,
            );
            checkReceipt(author, peer, "reconcile");
            expect(peer.snapshot().payloads.get(left)).toMatchObject({
              text: copy ? "aabCDef" : "a!b",
            });
            if (!copy)
              expect(peer.snapshot().payloads.get(right)).toMatchObject({
                text: "CD?ef",
              });
            peer.applyOrdinaryChange(
              {
                context: { actorId: "peer", effectId: "next" },
                payloads: [insert(left, 0, "+")],
              },
              peer.readOrdinaryTextRange(left, 0, 0)!.revision,
            );
            expect(factory.load(peer.encode()).snapshot()).toEqual(
              peer.snapshot(),
            );
          },
        );
      }
      for (const mediaType of ["text/plain", "text/markdown"]) {
        if (factory.candidate === "yjs")
          it.each([left, right])(
            `receives the next ${mediaType} edit on %s after overlapping deletes and routed reopen`,
            (inlineContentId) => {
              const split = seed(factory, mediaType);
              const other = factory.load(split.encode());
              splitParagraph(split, mediaType);
              other.applyChange({
                context: { actorId: "writer", effectId: "concurrent" },
                payloads: [
                  {
                    kind: "insert-text",
                    inlineContentId: left,
                    offset: 3,
                    text: "!",
                    origin: human,
                  },
                ],
              });
              split.mergeEncoded(other.encode());
              const a = factory.load(split.encode());
              let b = factory.load(split.encode());
              function receive() {
                if (!isYjsReceiver(b))
                  throw new Error("Missing Yjs update transport.");
                const update = Y.diffUpdate(
                  a.encode(),
                  Y.encodeStateVectorFromUpdate(b.encode()),
                );
                expect(b.receiveSyncMessage(undefined, update)).toMatchObject({
                  route: "project",
                  inlineContentIds: [inlineContentId],
                });
                expect(b.receiveSyncMessage(undefined, update)).toMatchObject({
                  route: "unchanged",
                });
              }
              const deletion = {
                kind: "delete-text",
                inlineContentId,
                start: 0,
                end: 1,
              } as const;
              a.applyChange({
                context: { actorId: "a", effectId: "erase" },
                payloads: [deletion],
              });
              b.applyChange({
                context: { actorId: "b", effectId: "erase" },
                payloads: [deletion],
              });
              receive();
              b = factory.load(b.encode());
              // Only A's deletion belongs to its authored base. Hiding B's
              // concurrent deletion cannot reveal the already erased unit.
              a.applyChange({
                context: { actorId: "a", effectId: "continue" },
                payloads: [
                  {
                    kind: "insert-text",
                    inlineContentId,
                    offset: 1,
                    text: "?",
                    origin: human,
                  },
                ],
              });
              receive();
              a.mergeEncoded(b.encode());
              const reopened = factory.load(b.encode());
              expect(reopened.snapshot()).toEqual(a.snapshot());
              expect(reopened.effects()).toEqual(a.effects());
              expect(
                reopened.snapshot().payloads.get(inlineContentId),
              ).toMatchObject({
                mediaType,
                text: inlineContentId === left ? "b?" : "!?Def",
              });
            },
          );
        if (factory.candidate === "yjs")
          for (const kind of ["split", "merge"])
            it.each(["insert", "same gap", "delete"])(
              `receives a ${mediaType} %s from a writer unaware of the insertion routed through a ${kind}`,
              (operation) => {
                const split = kind === "split";
                const author = seed(factory, mediaType);
                if (!split) splitParagraph(author, mediaType);
                const writer = factory.load(author.encode());
                if (split) splitParagraph(author, mediaType);
                else mergeParagraphs(author, mediaType);
                writer.applyChange({
                  context: { actorId: "writer", effectId: "concurrent" },
                  payloads: [
                    {
                      kind: "insert-text",
                      inlineContentId: split ? left : right,
                      offset: split ? 3 : 1,
                      text: "!",
                      origin: human,
                    },
                  ],
                });
                writer.mergeEncoded(author.encode());
                // Only the receiver sees the routed "!". On the author's
                // branch the next visible character after C is still D.
                const inlineContentId = split ? right : left;
                const end = split ? 2 : 4;
                author.applyChange({
                  context: { actorId: "author", effectId: "continue" },
                  payloads: [
                    operation === "delete"
                      ? {
                          kind: "delete-text",
                          inlineContentId,
                          start: end - 1,
                          end,
                        }
                      : {
                          kind: "insert-text",
                          inlineContentId,
                          offset: operation === "same gap" ? end - 1 : end,
                          text: "?",
                          origin: human,
                        },
                  ],
                });
                const update = Y.diffUpdate(
                  author.encode(),
                  Y.encodeStateVectorFromUpdate(writer.encode()),
                );
                author.mergeEncoded(writer.encode());
                const suffix =
                  operation === "delete"
                    ? "C!ef"
                    : operation === "same gap"
                      ? "C?!Def"
                      : "C!D?ef";
                expect(
                  author.snapshot().payloads.get(inlineContentId),
                ).toMatchObject({
                  mediaType,
                  text: (split ? "" : "ab") + suffix,
                });
                for (const receiver of [
                  writer,
                  factory.load(writer.encode()),
                ]) {
                  if (!isYjsReceiver(receiver))
                    throw new Error("Missing Yjs update transport.");
                  expect(
                    receiver.receiveSyncMessage(undefined, update),
                  ).toMatchObject({
                    route: "project",
                    inlineContentIds: [inlineContentId],
                  });
                  expect(
                    receiver.receiveSyncMessage(undefined, update),
                  ).toMatchObject({ route: "unchanged" });
                  for (const peer of [
                    receiver,
                    factory.load(receiver.encode()),
                  ]) {
                    expect(peer.snapshot()).toEqual(author.snapshot());
                    expect(peer.effects()).toEqual(author.effects());
                  }
                }
              },
            );
        it.each(["split", "merge"] as const)(
          `routes a concurrent ${mediaType} insertion through a %s and continues after reopen`,
          (kind) => {
            const split = kind === "split";
            const author = seed(factory, mediaType);
            if (!split) splitParagraph(author, mediaType);
            const writer = factory.load(author.encode());
            if (split) splitParagraph(author, mediaType);
            else mergeParagraphs(author, mediaType);
            const origin = { kind: "human", id: "writer" } as const;
            const insertion = {
              kind: "insert-text",
              inlineContentId: split ? left : right,
              offset: split ? 3 : 1,
              text: "!",
              origin,
            } as const;
            writer.applyChange({
              context: { actorId: "writer", effectId: "concurrent" },
              payloads: [insertion],
            });
            const structure = author.encode();
            const edit = writer.encode();
            author.mergeEncoded(edit);
            writer.mergeEncoded(structure);
            writer.mergeEncoded(edit);
            const target = split ? right : left;
            const expected = [
              ...(split ? [] : [spans[0]!]),
              { text: "C", origin: automation },
              { text: "!", origin },
              { text: "Def", origin: automation },
            ];
            const reopened = factory.load(author.encode());
            for (const peer of [author, writer, reopened]) {
              const snapshot = peer.snapshot();
              expect(snapshot.payloads.get(target)).toEqual({
                kind: "text",
                mediaType,
                text: split ? "C!Def" : "abC!Def",
                spans: expected,
              });
              expect(snapshot.blockLiveness.get(rightBlock)).toBe(split);
              expect(snapshot.payloads.has(right)).toBe(split);
            }
            const offset = split ? 2 : 4;
            const read = reopened.readOrdinaryTextRange(target, 0, offset)!;
            reopened.applyOrdinaryChange(
              {
                context: { actorId: "writer", effectId: "continue" },
                payloads: [
                  { ...insertion, inlineContentId: target, offset, text: "?" },
                ],
              },
              read.revision,
            );
            writer.mergeEncoded(reopened.encode());
            expect(
              factory.load(writer.encode()).snapshot().payloads.get(target),
            ).toMatchObject({
              text: split ? "C!?Def" : "abC!?Def",
            });
          },
        );
      }
    }

    it("resolves a retained span through reopened split and merge facts in lineage order", () => {
      let carrier = seed(factory);
      const before = carrier.captureHistoricalState();
      const range = createProbeRange(carrier, before, "span", [
        { blockId: leftBlock, inlineContentId: left, start: 1, end: 5 },
      ]);
      splitParagraph(carrier, "text/plain");
      const splitToken = carrier.captureHistoricalState();
      carrier = factory.load(carrier.encode());
      const split = persistedEdge(carrier, "split", before, splitToken);
      expect(
        [...carrier.snapshot().placements]
          .sort(([, a], [, b]) => compare(a.position, b.position))
          .map(([id]) => id),
      ).toEqual([rightBlock, leftBlock]);
      expect(resolveProbeRange(carrier, range, splitToken, [split])).toEqual([
        {
          blockId: leftBlock,
          inlineContentId: left,
          start: 1,
          end: 2,
          text: "b",
        },
        {
          blockId: rightBlock,
          inlineContentId: right,
          start: 0,
          end: 3,
          text: "CDe",
        },
      ]);
      expect(() =>
        applyAutomergeImmutableRunFixtureTransitionV1(carrier, {
          kind: "merge",
          sources: joinSources,
          destinations: [
            { ...joinSources[0]!, mediaType: "text/plain", spans },
          ],
          deleteBlockIds: [leftBlock],
          context: { actorId: "actor", effectId: "invalid-merge" },
        }),
      ).toThrow(/consumed merge source/);
      mergeParagraphs(carrier, "text/plain");
      const mergedToken = carrier.captureHistoricalState();
      carrier = factory.load(carrier.encode());
      expect(carrier.snapshot().blockLiveness.get(rightBlock)).toBe(false);
      expect(carrier.snapshot().placements.has(rightBlock)).toBe(false);
      const merged = persistedEdge(carrier, "merge", splitToken, mergedToken);
      expect(
        resolveProbeRange(carrier, range, mergedToken, [split, merged]),
      ).toEqual([
        {
          blockId: leftBlock,
          inlineContentId: left,
          start: 1,
          end: 2,
          text: "b",
        },
        {
          blockId: leftBlock,
          inlineContentId: left,
          start: 2,
          end: 5,
          text: "CDe",
        },
      ]);
      expect(
        resolveProbeText(carrier, range, mergedToken, [split, merged]),
      ).toBe("bCDe");
      expect(carrier.snapshot().payloads.get(left)).toMatchObject({
        text: "abCDef",
        spans,
      });
    });

    it("retains copy derivation without following it after source deletion", () => {
      let carrier = seed(factory);
      const before = carrier.captureHistoricalState();
      const range = createProbeRange(carrier, before, "span", [
        { blockId: leftBlock, inlineContentId: left, start: 1, end: 5 },
      ]);
      applyAutomergeImmutableRunFixtureTransitionV1(carrier, {
        kind: "copy",
        sourceReference: before,
        sources: [{ blockId: leftBlock, inlineContentId: left }],
        destinations: [
          {
            blockId: rightBlock,
            inlineContentId: copied,
            mediaType: "text/plain",
            spans,
          },
        ],
        placements: [
          { blockId: rightBlock, placement: { depth: 1, position: "a" } },
        ],
        context: { actorId: "actor", effectId: "copy" },
      });
      const copiedToken = carrier.captureHistoricalState();
      carrier = factory.load(carrier.encode());
      const copy = persistedEdge(carrier, "copy", before, copiedToken);
      expect(copy.lineage).toEqual([]);
      expect(resolveProbeRange(carrier, range, copiedToken, [copy])).toEqual([
        {
          blockId: leftBlock,
          inlineContentId: left,
          start: 1,
          end: 5,
          text: "bCDe",
        },
      ]);
      carrier.applyChange({
        deleteBlockIds: [leftBlock],
        context: { actorId: "actor", effectId: "delete-source" },
      });
      const deletedToken = carrier.captureHistoricalState();
      carrier = factory.load(carrier.encode());
      expect(carrier.snapshot().payloads.get(copied)).toMatchObject({
        text: "abCDef",
        spans,
      });
      expect(
        resolveProbeRange(carrier, range, deletedToken, [
          copy,
          { from: copiedToken, to: deletedToken },
        ]),
      ).toEqual([]);
    });
  },
);
