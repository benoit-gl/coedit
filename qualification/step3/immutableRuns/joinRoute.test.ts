import { expect, it } from "vitest";
import {
  parseBlockId,
  parseInlineContentId,
} from "../../../src/domain/index.js";
import {
  applyAutomergeImmutableRunFixtureTransitionV1,
  createAutomergeImmutableRunCarrierFactory,
} from "./automergeCarrier.js";
import { AutomergeImmutableRunDocument } from "./nativeDocument.js";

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
      /ambiguous paragraph lineage/u,
    );
    expect(alice.encode()).toEqual(before);
    expect(alice.snapshot().payloads.get(left.inlineContentId)).toMatchObject({
      text: "blue gr!een",
    });
  },
);

function forkSplit(version: 1 | 2 | 3, offset: number) {
  const creator = createAutomergeImmutableRunCarrierFactory(
    codec,
    { compare, comparePrimary: compare },
    { purePositionDecoder: true, paragraphRoutingVersion: version },
  );
  const alice = creator.create(parseBlockId(uuid("1")));
  alice.applyChange({
    context: { actorId: "seed", effectId: "single" },
    placements: [
      { blockId: left.blockId, placement: { depth: 1, position: "0" } },
    ],
    inlineContents: [left],
    payloads: [
      {
        kind: "replace-text",
        inlineContentId: left.inlineContentId,
        mediaType: "text/plain",
        text: "blue green",
        origin: human,
      },
    ],
  });
  const bob = factory.load(alice.encode());
  applyAutomergeImmutableRunFixtureTransitionV1(alice, {
    kind: "split",
    context: { actorId: "alice", effectId: "split" },
    sources: [left],
    placements: [
      { blockId: right.blockId, placement: { depth: 1, position: "1" } },
    ],
    destinations: [left, right].map((scope, i) => ({
      ...scope,
      mediaType: "text/plain",
      spans: [{ text: i === 0 ? "blue " : "green", origin: human }],
    })),
  });
  bob.applyChange({
    context: { actorId: "bob", effectId: "insert" },
    payloads: [
      {
        kind: "insert-text",
        inlineContentId: left.inlineContentId,
        offset,
        text: "!",
        origin: { kind: "human", id: "bob" },
      },
    ],
  });
  const split = alice.encode();
  alice.mergeEncoded(bob.encode());
  bob.mergeEncoded(split);
  return [alice, bob] as const;
}

it.each([
  { offset: 2, target: left, before: "bl!ue ", after: "bl!?ue " },
  { offset: 7, target: right, before: "gr!een", after: "gr!?een" },
])(
  "continues after the original run inside either split destination at offset $offset",
  ({ offset, target, before, after }) => {
    const [alice, bob] = forkSplit(3, offset);
    for (const peer of [alice, bob]) {
      expect(
        peer.snapshot().payloads.get(target.inlineContentId),
      ).toMatchObject({ text: before });
      const { protocol, root } = AutomergeImmutableRunDocument.load(
        peer.encode(),
      ).activate();
      const routes = protocol.routesAt(root);
      expect(routes).toHaveLength(1);
      expect(routes[0]!.source.slice(0, 2)).toEqual([
        left.blockId,
        left.inlineContentId,
      ]);
      expect(routes[0]!.destination.slice(0, 2)).toEqual([
        target.blockId,
        target.inlineContentId,
      ]);
    }
    const read = alice.readOrdinaryTextRange(
      target.inlineContentId,
      0,
      before.length,
    )!;
    alice.applyOrdinaryChange(
      {
        context: { actorId: "alice", effectId: "continue" },
        payloads: [
          {
            kind: "insert-text",
            inlineContentId: target.inlineContentId,
            offset: before.indexOf("!") + 1,
            text: "?",
            origin: { kind: "human", id: "alice" },
          },
        ],
      },
      read.revision,
    );
    const written = alice.encode(),
      received = bob.encode();
    alice.mergeEncoded(received);
    bob.mergeEncoded(written);
    for (const peer of [alice, bob]) {
      expect(
        factory
          .load(peer.encode())
          .snapshot()
          .payloads.get(target.inlineContentId),
      ).toMatchObject({ text: after });
    }
  },
);

it.each([1, 2] as const)(
  "reopens a split and its subsequent edit using bootstrap %i semantics",
  (version) => {
    const [alice, bob] = forkSplit(version, 7);
    const read = alice.readOrdinaryTextRange(right.inlineContentId, 0, 5)!;
    expect(read.spans.map((span) => span.text).join("")).toBe("green");
    alice.applyOrdinaryChange(
      {
        context: { actorId: "alice", effectId: "legacy" },
        payloads: [
          {
            kind: "insert-text",
            inlineContentId: right.inlineContentId,
            offset: 3,
            text: "?",
            origin: human,
          },
        ],
      },
      read.revision,
    );
    bob.mergeEncoded(alice.encode());
    expect(
      factory.load(bob.encode()).snapshot().payloads.get(right.inlineContentId),
    ).toMatchObject({ text: "gre?en" });
  },
);

it("leaves an exact split boundary without an interior route", () => {
  for (const peer of forkSplit(3, 5)) {
    const { protocol, root } = AutomergeImmutableRunDocument.load(
      peer.encode(),
    ).activate();
    expect(protocol.routesAt(root)).toEqual([]);
  }
});
