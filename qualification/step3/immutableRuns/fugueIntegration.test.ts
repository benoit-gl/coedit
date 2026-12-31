import { describe, expect, it } from "vitest";
import { projectStructuralSnapshot } from "../../../src/carrier/index.js";
import {
  parseBlockId,
  parseInlineContentId,
  type BlockId,
} from "../../../src/domain/index.js";
import type { IntegratedDocumentSnapshot } from "../integrated/carrier.js";
import { projectOrigins } from "../integrated/originCatalog.js";
import {
  fuguePositionAllocator as fugue,
  type FugueStructuralPosition as Position,
} from "../structure/fuguePosition.js";
import {
  createAutomergeImmutableRunCarrierFactory,
  createYjsImmutableRunCarrierFactory,
} from "./automergeCarrier.js";
import { commandByteOptions } from "./commandByteFixture.js";

const uuid = (id: number) =>
  `91000000-0000-4000-8000-${id.toString(16).padStart(12, "0")}`;
const block = (id: number) => parseBlockId(uuid(id));
const root = block(100);

function allocate(
  count: number,
  nonce: number,
  bounds: { lower?: Position; upper?: Position } = {},
) {
  const result = fugue.allocateRun({
    count,
    context: { runNonce: uuid(nonce) },
    ...bounds,
  });
  if (!result.ok) throw new Error(result.error.message);
  expect(result.value).toHaveLength(count);
  return result.value;
}

function place(blockId: BlockId, position: Position, depth = 1) {
  return { blockId, placement: { position, depth } };
}

function project(snapshot: IntegratedDocumentSnapshot<Position>) {
  return projectStructuralSnapshot(
    {
      rootId: snapshot.rootId,
      entries: [
        { blockId: snapshot.rootId },
        ...[...snapshot.placements].map(([blockId, placement]) => ({
          blockId,
          placement,
        })),
      ],
    },
    fugue,
  );
}

for (const createFactory of [
  createAutomergeImmutableRunCarrierFactory,
  createYjsImmutableRunCarrierFactory,
]) {
  const factory = createFactory(fugue, fugue, commandByteOptions);

  function replay(base: Uint8Array, updates: readonly Uint8Array[]) {
    const receiver = factory.load(base);
    for (const bytes of updates) receiver.mergeEncoded(bytes);
    const snapshot = receiver.snapshot();
    receiver.mergeEncoded(updates[0]!);
    expect(receiver.snapshot()).toEqual(snapshot);
    const reopened = factory.load(receiver.encode());
    expect(reopened.snapshot()).toEqual(snapshot);
    expect(reopened.effects()).toEqual(receiver.effects());
    return reopened;
  }

  // Eight independently reopened branches go through full merge validation
  // twice. This deadline only bounds the functional fixture.
  describe(
    `${factory.candidate} command bytes with Fugue`,
    { timeout: 30_000 },
    () => {
      it.each(["insert", "move"] as const)(
        "keeps eight concurrent parent/child runs together on %s into the tenth narrowed gap",
        (operation) => {
          // Match Unit 11's supplementary allocatorStress fixture, including
          // the original bounds, ten lower-bound advances and writer nonces.
          const anchors = allocate(2, 1);
          const upper = anchors[1]!;
          const prefix = [place(block(101), anchors[0]!)];
          for (let i = 0; i < 10; i++) {
            const lower = prefix.at(-1)!.placement.position;
            const position = allocate(1, 10 + i, { lower, upper })[0]!;
            expect(fugue.compare(lower, position)).toBe(-1);
            expect(fugue.compare(position, upper)).toBe(-1);
            prefix.push(place(block(102 + i), position));
          }
          const end = place(block(112), upper);
          const writers = Array.from({ length: 8 }, (_, i) => ({
            parent: block(200 + 2 * i),
            child: block(201 + 2 * i),
            nonce: 10_000 + i,
          }));
          const prior =
            operation === "move" ? allocate(16, 2, { lower: upper }) : [];
          const seed = factory.create(root);
          seed.applyChange({
            context: { actorId: "setup", effectId: "anchors" },
            placements: [
              ...prefix,
              end,
              ...prior.map((position, i) =>
                place(block(200 + i), position, 1 + (i % 2)),
              ),
            ],
          });
          const base = seed.encode();
          const runs = writers.map(({ parent, child, nonce }) => {
            const peer = factory.load(base);
            const { placements } = peer.snapshot();
            const positions = allocate(2, nonce, {
              lower: placements.get(prefix.at(-1)!.blockId)!.position,
              upper: placements.get(end.blockId)!.position,
            });
            const pair = [
              place(parent, positions[0]!),
              place(child, positions[1]!, 2),
            ];
            peer.applyChange({
              context: { actorId: uuid(nonce), effectId: operation },
              placements: pair,
            });
            return { pair, bytes: peer.encode() };
          });
          const updates = runs.map(({ bytes }) => bytes);
          const forward = replay(base, updates);
          const reverse = replay(base, [...updates].reverse());
          const snapshot = forward.snapshot();
          expect(reverse.snapshot()).toEqual(snapshot);
          expect(reverse.effects()).toEqual(forward.effects());
          expect(forward.effects().size).toBe(9);

          // Sort only by the parent. Keeping each expected child immediately
          // after its parent detects interleaving even without complete ties.
          const ordered = runs.sort((a, b) =>
            fugue.compare(
              a.pair[0]!.placement.position,
              b.pair[0]!.placement.position,
            ),
          );
          const expected = [
            ...prefix,
            ...ordered.flatMap(({ pair }) => pair),
            end,
          ];
          expect(snapshot.placements).toEqual(
            new Map(
              expected.map(({ blockId, placement }) => [blockId, placement]),
            ),
          );
          expect(snapshot.blockLiveness).toEqual(
            new Map(
              [root, ...expected.map((item) => item.blockId)].map((id) => [
                id,
                true,
              ]),
            ),
          );
          for (let i = 1; i < expected.length; i++)
            expect(
              fugue.comparePrimary(
                expected[i - 1]!.placement.position,
                expected[i]!.placement.position,
              ),
            ).toBe(-1);
          expect(project(snapshot)).toEqual([
            { blockId: root, depth: 0 },
            ...expected.map(({ blockId, placement: { depth } }, i) => ({
              blockId,
              depth,
              parentId: depth === 1 ? root : expected[i - 1]!.blockId,
            })),
          ]);
        },
      );

      it("publishes mixed edits atomically and keeps competing moves and payload activity live over delete", () => {
        const parent = block(301),
          typing = block(302),
          replacing = block(303),
          pixels = block(304);
        const moving = block(305),
          anchor = block(306),
          footer = block(307);
        const text = parseInlineContentId(uuid(401)),
          markdown = parseInlineContentId(uuid(402)),
          opaque = parseInlineContentId(uuid(403));
        const ids = [parent, typing, replacing, pixels, moving, anchor, footer];
        const positions = allocate(ids.length, 30);
        const seed = factory.create(root);
        const original = { id: "seed", kind: "human" } as const;
        const edited = { id: "edit", kind: "human" } as const;
        seed.applyChange({
          context: {
            actorId: "author",
            effectId: "seed",
            newOrigin: { ...original, agentId: "author" },
          },
          placements: ids.map((id, i) =>
            place(id, positions[i]!, i > 0 && i < 4 ? 2 : 1),
          ),
          inlineContents: [
            { blockId: typing, inlineContentId: text },
            { blockId: replacing, inlineContentId: markdown },
            { blockId: pixels, inlineContentId: opaque },
          ],
          payloads: [
            {
              kind: "replace-text",
              inlineContentId: text,
              mediaType: "text/plain",
              text: "ab",
              origin: original,
            },
            {
              kind: "replace-text",
              inlineContentId: markdown,
              mediaType: "text/markdown",
              text: "old",
              origin: original,
            },
            {
              kind: "replace-opaque",
              inlineContentId: opaque,
              mediaType: "application/octet-stream",
              bytes: Uint8Array.of(0),
              origin: original,
            },
          ],
        });
        const initial = seed.snapshot();
        const token = seed.captureHistoricalState();
        const base = seed.encode();
        const remove = factory.load(base),
          relocate = factory.load(base),
          editor = factory.load(base);
        remove.applyChange({
          context: { actorId: "remover", effectId: "delete" },
          deleteBlockIds: [parent, typing, replacing, pixels, moving],
        });
        expect(remove.snapshot().payloads.size).toBe(0);
        const last = place(
          moving,
          allocate(1, 31, { lower: positions[6]! })[0]!,
        );
        const nested = place(
          moving,
          allocate(1, 32, { lower: positions[5]!, upper: positions[6]! })[0]!,
          2,
        );
        relocate.applyChange({
          context: { actorId: "mover", effectId: "move" },
          placements: [last],
        });
        const mixed = {
          context: {
            actorId: "editor",
            effectId: "mixed",
            newOrigin: { ...edited, agentId: "editor" },
          },
          placements: [nested],
          payloads: [
            {
              kind: "insert-text",
              inlineContentId: text,
              offset: 1,
              text: "😀",
              origin: edited,
            },
            {
              kind: "replace-text",
              inlineContentId: markdown,
              mediaType: "text/markdown",
              text: "**new**",
              origin: edited,
            },
            {
              kind: "replace-opaque",
              inlineContentId: opaque,
              mediaType: "application/octet-stream",
              bytes: Uint8Array.of(0, 255),
              origin: edited,
            },
          ],
        } as const;
        const before = editor.encode();
        expect(() =>
          editor.applyChange({
            ...mixed,
            placements: [nested, place(footer, positions[6]!, 0)],
          }),
        ).toThrow(/depth/u);
        expect(editor.encode()).toEqual(before);
        expect(() =>
          editor.applyChange({
            ...mixed,
            payloads: [
              ...mixed.payloads,
              {
                kind: "insert-text",
                inlineContentId: opaque,
                offset: 0,
                text: "bad",
                origin: edited,
              },
            ],
          }),
        ).toThrow(/text payload/u);
        expect(editor.encode()).toEqual(before);
        expect(editor.snapshot()).toEqual(initial);
        expect(editor.effects()).toEqual(seed.effects());
        editor.applyChange(mixed);
        const updates = [remove.encode(), relocate.encode(), editor.encode()];
        const forward = replay(base, updates);
        const reverse = replay(base, [...updates].reverse());
        const { snapshot, origins } = projectOrigins(forward);
        expect(projectOrigins(reverse)).toEqual({ snapshot, origins });
        expect(reverse.effects()).toEqual(forward.effects());
        expect(forward.effects().size).toBe(4);
        expect(forward.materializeHistoricalState(token)).toEqual(initial);
        expect(snapshot.blockLiveness.get(parent)).toBe(false);
        expect(snapshot.placements.has(parent)).toBe(false);
        for (const id of ids.slice(1))
          expect(snapshot.blockLiveness.get(id)).toBe(true);
        for (const [id, placement] of initial.placements)
          if (id !== parent && id !== moving)
            expect(snapshot.placements.get(id)).toEqual(placement);
        const winner = snapshot.placements.get(moving);
        expect([last.placement, nested.placement]).toContainEqual(winner);
        const moved = {
          blockId: moving,
          parentId: winner!.depth === 2 ? anchor : root,
          depth: winner!.depth,
        };
        const tail = { blockId: footer, parentId: root, depth: 1 };
        expect(project(snapshot)).toEqual([
          { blockId: root, depth: 0 },
          ...[typing, replacing, pixels].map((blockId) => ({
            blockId,
            depth: 2,
            parentId: root,
          })),
          { blockId: anchor, depth: 1, parentId: root },
          ...(winner!.depth === 2 ? [moved, tail] : [tail, moved]),
        ]);
        expect(snapshot.inlineContentOwners).toEqual(
          initial.inlineContentOwners,
        );
        expect(snapshot.payloads.get(text)).toEqual({
          kind: "text",
          mediaType: "text/plain",
          text: "a😀b",
          spans: [
            { text: "a", origin: original },
            { text: "😀", origin: edited },
            { text: "b", origin: original },
          ],
        });
        expect(snapshot.payloads.get(markdown)).toEqual({
          kind: "text",
          mediaType: "text/markdown",
          text: "**new**",
          spans: [{ text: "**new**", origin: edited }],
        });
        expect(snapshot.payloads.get(opaque)).toEqual({
          kind: "opaque",
          mediaType: "application/octet-stream",
          bytes: Uint8Array.of(0, 255),
          origin: edited,
        });
        expect(origins.size).toBe(2);
      });
    },
  );
}
