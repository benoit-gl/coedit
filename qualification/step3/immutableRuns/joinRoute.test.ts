import { expect, it } from "vitest";
import {
  parseBlockId,
  parseInlineContentId,
} from "../../../src/domain/index.js";
import {
  applyAutomergeImmutableRunFixtureTransitionV1,
  createAutomergeImmutableRunCarrierFactory,
} from "./automergeCarrier.js";

const uuid = (tail: string) => `ec000000-0000-4000-8000-00000000000${tail}`;
const left = {
  blockId: parseBlockId(uuid("2")),
  inlineContentId: parseInlineContentId(uuid("4")),
};
const right = {
  blockId: parseBlockId(uuid("3")),
  inlineContentId: parseInlineContentId(uuid("5")),
};
const human = { kind: "human", id: "seed" } as const;
const codec = { encode: (s: string) => s, decode: (s: string) => s };
const compare = (a: string, b: string): -1 | 0 | 1 =>
  a === b ? 0 : a < b ? -1 : 1;
const factory = createAutomergeImmutableRunCarrierFactory(
  codec,
  { compare, comparePrimary: compare },
  { purePositionDecoder: true, versionedParagraphJoins: true },
);

type Carrier = ReturnType<typeof factory.create>;

function seed(): Carrier {
  const carrier = factory.create(parseBlockId(uuid("1")));
  carrier.applyChange({
    context: { actorId: "seed", effectId: "seed" },
    placements: [left, right].map(({ blockId }, i) => ({
      blockId,
      placement: { depth: 1, position: i.toString() },
    })),
    inlineContents: [left, right],
    payloads: [left, right].map(({ inlineContentId }, i) => ({
      kind: "replace-text",
      inlineContentId,
      mediaType: "text/plain",
      text: i === 0 ? "blue " : "green",
      origin: human,
    })),
  });
  return carrier;
}

function mergeParagraphs(carrier: Carrier, actorId: string): void {
  applyAutomergeImmutableRunFixtureTransitionV1(carrier, {
    context: { actorId, effectId: "join" },
    kind: "merge",
    sources: [left, right],
    destinations: [
      {
        ...left,
        mediaType: "text/plain",
        spans: [{ text: "blue green", origin: human }],
      },
    ],
    deleteBlockIds: [right.blockId],
  });
}

function sourceInsert(carrier: Carrier, text: string, offset: number): void {
  carrier.applyChange({
    context: { actorId: "bob", effectId: text },
    payloads: [
      {
        kind: "insert-text",
        inlineContentId: right.inlineContentId,
        offset,
        text,
        origin: human,
      },
    ],
  });
}

it(
  "preserves the hidden source anchor and a later observed erase when routing an insertion",
  { timeout: 30_000 },
  () => {
    const alice = seed();
    const bob = factory.load(alice.encode());
    mergeParagraphs(alice, "alice");
    const join = alice.encode();
    sourceInsert(bob, "!", 2);
    sourceInsert(bob, "?", 3);
    bob.applyChange({
      context: { actorId: "bob", effectId: "remove-bang" },
      payloads: [
        {
          kind: "delete-text",
          inlineContentId: right.inlineContentId,
          start: 2,
          end: 3,
        },
      ],
    });
    const edited = bob.encode();
    alice.mergeEncoded(edited);
    bob.mergeEncoded(join);
    for (const peer of [alice, bob]) {
      const state = factory.load(peer.encode()).snapshot();
      expect(state.payloads.get(left.inlineContentId)).toMatchObject({
        text: "blue green",
      });
      expect(state.payloads.get(right.inlineContentId)).toMatchObject({
        text: "gr?een",
      });
      expect(state.blockLiveness.get(right.blockId)).toBe(true);
    }
  },
);

it(
  "rejects a final join with two mappings for the same original insertion before adopting it",
  { timeout: 30_000 },
  () => {
    const alice = seed(),
      base = alice.encode();
    const bob = factory.load(base),
      other = factory.load(base);
    mergeParagraphs(alice, "alice");
    mergeParagraphs(other, "other");
    sourceInsert(bob, "!", 2);
    alice.mergeEncoded(bob.encode());
    const before = alice.encode();
    expect(() => alice.mergeEncoded(other.encode())).toThrow(
      /ambiguous paragraph join lineage/u,
    );
    expect(alice.encode()).toEqual(before);
    expect(alice.snapshot().payloads.get(left.inlineContentId)).toMatchObject({
      text: "blue gr!een",
    });
  },
);
