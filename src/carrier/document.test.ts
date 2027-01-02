import { expect, it } from "vitest";
import { parseBlockId, parseInlineContentId } from "../domain/index.js";
import { CollaborativeDocument as Doc } from "./index.js";
import { encodeMedia } from "./payload/media.js";
import { parseMediaType } from "./payload/carrier.js";
import { selectedStore } from "./selected.js";
import { fuguePositionAllocator as allocator } from "./structure/fuguePosition.js";
import {
  YjsCarrier,
  createYjsImmutableRunCarrierFactory,
} from "./immutableRuns/runCarrier.js";

const root = parseBlockId(crypto.randomUUID()),
  child = parseBlockId(crypto.randomUUID());
const a = parseInlineContentId(crypto.randomUUID()),
  b = parseInlineContentId(crypto.randomUUID());
const request = (effectId: string, availableBytes = 1000) => ({
  actorId: "Alice",
  effectId,
  availableBytes,
});
const text = (value: string, mediaType = "text/plain", inlineContentId = a) =>
  ({ kind: "replace-text", text: value, mediaType, inlineContentId }) as const;
const raw = (mediaType: string, bytes: Uint8Array, inlineContentId = a) =>
  ({ kind: "replace-raw", mediaType, bytes, inlineContentId }) as const;
const insert = (value: string, inlineContentId = a, offset = 1) =>
  ({ kind: "insert-text", text: value, inlineContentId, offset }) as const;
const create = [
  { blockId: child, inlineContentId: a },
  { blockId: root, inlineContentId: b },
];
const block = {
  kind: "CreateBlock",
  blockId: child,
  parentId: root,
  index: 0,
} as const;
function seed() {
  const doc = Doc.create(root);
  doc.apply(request("seed"), {
    block,
    create,
    edits: [text("abc"), text("def", "text/markdown", b)],
  });
  return doc;
}
const limits = { maxEncodedLength: 10000, maxTextLength: 4, maxSpans: 3 };

it("charges every operation atomically including overwritten text and detaches opaque values", () => {
  const doc = Doc.create(root);
  const bytes = Uint8Array.of(0, 255);
  const batch = {
    block,
    create,
    edits: [
      text("😀"),
      raw("image/x-future", bytes),
      text("A", "text/plain", b),
    ],
  };
  const base = doc.encode();
  expect(() => doc.apply(request("1", 7), batch)).toThrow(/capacity/u);
  expect(doc.encode()).toEqual(base);
  doc.apply(request("1", 8), batch);
  bytes.fill(1);
  expect(doc.effects().size).toBe(1);
  const token = doc.capture();
  doc.raw(token, a).bytes.fill(7);
  expect(doc.clone().raw(token, a).bytes).toEqual(Uint8Array.of(0, 255));
  expect(doc.project().blocks.map((row) => row.blockId)).toEqual([root, child]);
  expect(doc.origins().size).toBe(1);
  expect(() => doc.apply(request("1"), { edits: [insert("X", b)] })).toThrow();
});

it.each([
  "text/plain",
  'TEXT/MaRkDoWn ; Charset="UtF-8"',
  'Text/Plain;CHARSET="UTF\\-8"',
  "text/markdown",
])("round trips exact raw %s", (mediaType) => {
  const doc = seed();
  const value = "\uFEFFa\r\n😀\0";
  const bytes = new TextEncoder().encode(value);
  doc.apply(request("raw", 2 * value.length), {
    edits: [raw(mediaType, bytes)],
  });
  const token = doc.capture();
  doc.apply(request("edit"), { edits: [insert("Z")] });
  expect(doc.clone().raw(token, a)).toEqual({ mediaType, bytes });
  expect(doc.project(token).payloads.get(a)).toMatchObject({
    kind: "text",
    mediaType,
    text: value,
  });
});
it("distinguishes syntax, native capability and exact representation", () => {
  const doc = seed();
  const mediaType = 'text/plain; format=flowed; charset="UTF-8"';
  doc.apply(request("native"), {
    edits: [text("abc", mediaType), insert("X")],
  });
  const token = doc.capture();
  expect(doc.project().payloads.get(a)).toMatchObject({
    text: "aXbc",
    mediaType,
  });
  expect(() => doc.raw(token, a)).toThrow(/profile/u);
  const before = doc.encode();
  for (const type of [
    mediaType,
    "text/markdown;variant=CommonMark",
    "text/plain;charset=ascii",
  ]) {
    expect(() =>
      doc.apply(request("fail"), {
        edits: [insert("X", b), raw(type, Uint8Array.of(65))],
      }),
    ).toThrow(/profile/u);
    expect(doc.encode()).toEqual(before);
  }
  for (const type of [
    "text/plain;foo=1;FOO=2",
    "text/plain;",
    "text/plain ",
    "text/plain; x =1",
  ]) {
    expect(() =>
      doc.apply(request("fail"), { edits: [raw(type, Uint8Array.of(65))] }),
    ).toThrow();
    expect(doc.encode()).toEqual(before);
  }
  for (const type of ["text/plain", "text/plain; charset=utf-8"]) {
    expect(() =>
      doc.apply(request("fail"), {
        edits: [insert("X", b), raw(type, Uint8Array.of(255))],
      }),
    ).toThrow();
    expect(doc.encode()).toEqual(before);
  }
  expect(() =>
    encodeMedia({
      kind: "text",
      text: "\ud800",
      spans: [],
      mediaType: "text/plain",
    }),
  ).toThrow(/exactly/u);
  expect(parseMediaType("a/" + "x".repeat(127)).subtype).toHaveLength(127);
  expect(() => parseMediaType("a/" + "x".repeat(128))).toThrow();
});
it("preserves only proved derivation, with independent catalog and external fallbacks", () => {
  const doc = seed();
  doc.apply(request("x"), { edits: [insert("X")] });
  const token = doc.capture();
  const fragment = doc.copy(token, a, 0, 4);
  const peer = doc.clone();
  peer.paste(request("paste", 8), b, 1, fragment, limits);
  expect(peer.origins().size).toBe(2);
  expect(peer.effects().get('["Alice","paste"]')?.source?.kind).toBe("copy");
  expect(peer.clone().project().payloads.get(b)).toMatchObject({
    text: "daXbcef",
  });
  const stale = {
    ...fragment,
    privateText: fragment.privateText.replace(token, crypto.randomUUID()),
  };
  peer.paste(request("stale"), b, 0, stale, limits);
  expect(peer.effects().get('["Alice","stale"]')).toEqual({
    catalogPaste: true,
    actorId: "Alice",
    effectId: "stale",
  });
  peer.paste(request("fallback"), b, 0, fragment, { ...limits, maxSpans: 2 });
  expect(peer.origins().size).toBe(3);
  expect(
    peer.clone().effects().get('["Alice","fallback"]')?.newOrigin?.kind,
  ).toBe("unknown");
  const stranger = seed();
  stranger.paste(request("external"), a, 0, fragment, limits);
  expect(stranger.origins().size).toBe(2);
});
it("retains a multi-Origin entity and opaque bytes across duplicate and restore", () => {
  const doc = seed();
  doc.apply(request("mixed"), {
    edits: [insert("x"), raw("application/x-bin", Uint8Array.of(7), b)],
  });
  const token = doc.capture();
  for (const id of [a, b]) {
    const dest = parseInlineContentId(crypto.randomUUID());
    doc.duplicate(request(id), token, id, {
      inlineContentId: dest,
      blockId: root,
    });
    expect(doc.clone().project().payloads.get(dest)).toEqual(
      doc.project(token).payloads.get(id),
    );
  }
  const before = doc.encode();
  expect(() => doc.restore(request("undo", 8), token)).toThrow(/capacity/u);
  expect(doc.encode()).toEqual(before);
  doc.restore(request("undo", 9), token);
  expect(doc.clone().project()).toEqual(doc.project(token));
});
it("rejects invalid batches and retries a missing predecessor, preserving exact insertion Origins", () => {
  const doc = seed(),
    peer = doc.clone();
  const before = doc.encode();
  expect(() =>
    doc.apply(request("edit"), { edits: [insert("x"), insert("x", b, 10)] }),
  ).toThrow();
  expect(doc.encode()).toEqual(before);
  doc.apply(request("edit"), { edits: [insert("x"), insert("y", b)] });
  const first = doc.lastUpdate();
  doc.apply(request("next"), { edits: [insert("q")] });
  const second = doc.lastUpdate();
  expect(() => peer.receive(second)).toThrow();
  peer.receive(first);
  peer.receive(first);
  peer.receive(second);
  expect(peer.clone().project()).toEqual(doc.project());
  expect(peer.origins().size).toBe(3);
});
it("merges concurrent edits over subtree retirement and rejects foreign checkpoints", () => {
  const doc = seed(),
    peer = doc.clone();
  doc.apply(request("delete", 0), {
    block: { kind: "DeleteBlock", blockId: child },
  });
  peer.apply(request("edit"), { edits: [insert("Q")] });
  const left = doc.encode();
  doc.merge(peer.encode());
  peer.merge(left);
  expect(doc.clone().project()).toEqual(peer.project());
  expect(doc.project().payloads.get(a)).toMatchObject({ text: "aQbc" });
  const before = doc.encode();
  expect(() => doc.merge(seed().encode())).toThrow();
  expect(doc.encode()).toEqual(before);
});
it("rejects legacy material and invalid retained positions before adoption", () => {
  const doc = seed();
  const bytes = doc.encode();
  const legacy = createYjsImmutableRunCarrierFactory(
    { encode: (s: string) => s, decode: (s: string) => s },
    allocator,
  );
  const other = legacy.load(bytes);
  other.applyChange({
    context: request("bad"),
    placements: [{ blockId: child, placement: { position: "", depth: 1 } }],
  });
  expect(() => doc.merge(other.encode())).toThrow();
  expect(doc.encode()).toEqual(bytes);
  const empty = legacy.create(root);
  empty.applyChange({
    inlineContents: [create[1]!],
    payloads: [
      { ...text("bad", "text/plain", b), origin: { id: "x", kind: "human" } },
    ],
  });
  expect(() => Doc.load(empty.encode())).toThrow(/Origin/u);
});
it("normalizes exact collisions in the insertion command and records residual liveness", () => {
  const c = selectedStore.create(root);
  const ids = [
    child,
    parseBlockId(crypto.randomUUID()),
    parseBlockId(crypto.randomUUID()),
  ].sort();
  const allocated = allocator.allocateRun({
    count: 1,
    context: { runNonce: crypto.randomUUID() },
  });
  if (!allocated.ok) throw Error("allocation");
  c.applyChange({
    context: request("collision"),
    placements: ids.map((blockId) => ({
      blockId,
      placement: { position: allocated.value[0]!, depth: 1 },
    })),
  });
  const doc = Doc.load(c.encode()),
    peer = doc.clone();
  const fresh = parseBlockId(crypto.randomUUID());
  doc.apply(request("inside"), {
    block: { ...block, index: 1, blockId: fresh },
  });
  peer.apply(request("retire"), {
    block: { kind: "DeleteBlock", blockId: ids[1]! },
  });
  const left = doc.encode();
  doc.merge(peer.encode());
  peer.merge(left);
  expect(doc.clone().project()).toEqual(peer.project());
  expect(doc.project().blocks.map((x) => x.blockId)).toEqual([
    root,
    ids[0],
    fresh,
    ids[1],
    ids[2],
  ]);
});

it("reserves raw material before allocating or reading a subsequent member", () => {
  const doc = seed();
  const before = doc.encode();
  const later = {
    ...text("later"),
    get text(): string {
      throw new Error("read too far");
    },
  };
  for (const first of [
    raw("image/png", Uint8Array.of(0, 1)),
    raw("text/plain", new TextEncoder().encode("😀")),
  ]) {
    expect(() =>
      doc.apply(request("retry", 1), { edits: [first, later] }),
    ).toThrow(/capacity/u);
    expect(doc.encode()).toEqual(before);
  }
  expect(() => doc.apply(request("retry", -1), { edits: [later] })).toThrow(
    /allowance/u,
  );
  doc.apply(request("retry", 4), {
    edits: [raw("text/plain", new TextEncoder().encode("😀"))],
  });
  expect(doc.clone().project().payloads.get(a)).toMatchObject({ text: "😀" });
});

it("cannot revive a deleted owner with another operation in the same batch", () => {
  const doc = seed();
  const before = doc.encode();
  const remove = { kind: "DeleteBlock", blockId: child } as const;
  const id = parseInlineContentId(crypto.randomUUID());
  for (const batch of [
    { edits: [insert("X")] },
    {
      create: [{ blockId: child, inlineContentId: id }],
      edits: [text("X", "text/plain", id)],
    },
  ]) {
    expect(() =>
      doc.apply(request("delete"), { block: remove, ...batch }),
    ).toThrow();
    expect(doc.encode()).toEqual(before);
  }
  doc.apply(request("delete"), { block: remove, edits: [insert("X", b)] });
  expect(doc.clone().project().payloads.has(a)).toBe(false);
});

it("keeps retained Origins and entities in one namespace on write, load and union", () => {
  const doc = seed();
  const peer = doc.clone();
  doc.apply(request("write"), { edits: [insert("X")] });
  const id = doc.effects().get('["Alice","write"]')!.newOrigin!.id;
  const creation = { block: { ...block, blockId: parseBlockId(id) } };
  const before = doc.encode();
  expect(() => doc.apply(request("create"), creation)).toThrow(/identity/u);
  expect(() =>
    doc.clone().apply(request("create"), {
      create: [{ blockId: root, inlineContentId: parseInlineContentId(id) }],
      edits: [text("x", "text/plain", parseInlineContentId(id))],
    }),
  ).toThrow(/identity/u);
  peer.apply(request("create"), creation);
  expect(() => doc.merge(peer.encode())).toThrow(/Origin/u);
  expect(() => peer.merge(before)).toThrow(/Origin/u);
  expect(doc.encode()).toEqual(before);
});

it("rejects concurrent creation of one Block but permits concurrent moves", () => {
  const doc = Doc.create(root),
    peer = doc.clone();
  doc.apply(request("left"), { block });
  peer.apply(request("right"), { block });
  const before = doc.encode();
  expect(() => doc.merge(peer.encode())).toThrow(/multiple creation/u);
  expect(doc.encode()).toEqual(before);
  const sibling = parseBlockId(crypto.randomUUID());
  doc.apply(request("next"), { block: { ...block, blockId: sibling } });
  const other = doc.clone();
  doc.apply(request("up"), {
    block: { ...block, kind: "MoveBlock", index: 0 },
  });
  other.apply(request("down"), {
    block: { ...block, kind: "MoveBlock", parentId: sibling },
  });
  const moved = doc.encode();
  doc.merge(other.encode());
  other.merge(moved);
  expect(doc.clone().project()).toEqual(other.project());
});

it("keeps edits on the losing generation observable without changing the concurrent winner", () => {
  const left = seed(),
    right = left.clone();
  left.apply(request("a"), { edits: [text("abc", "text/markdown")] });
  left.apply(request("edit"), { edits: [insert("X")] });
  const token = left.capture();
  const bytes = Uint8Array.of(0, 255);
  right.apply(request("z"), { edits: [raw("image/png", bytes)] });
  const before = left.encode();
  left.merge(right.encode());
  right.merge(before);
  for (const doc of [left.clone(), right.clone()]) {
    expect(doc.project().payloads.get(a)).toMatchObject({
      kind: "opaque",
      bytes,
    });
    expect(doc.project(token).payloads.get(a)).toMatchObject({
      text: "aXbc",
      mediaType: "text/markdown",
    });
    expect(doc.origins().size).toBe(4);
  }
  expect(left.project()).toEqual(right.project());
});

it("charges precisely the native material it publishes, including typed-array subviews", () => {
  const doc = seed();
  for (const op of [text("a"), insert("a")]) {
    let reads = 0;
    doc.apply(request(op.kind, 2), {
      edits: [
        {
          ...op,
          get text() {
            return ++reads === 1 ? "A" : "changed";
          },
        },
      ],
    });
    expect(reads).toBe(1);
  }
  expect(doc.clone().project().payloads.get(a)).toMatchObject({ text: "AA" });
  class Subview extends Uint8Array {
    public override get byteLength(): number {
      return 0;
    }
  }
  const value = new Subview(Uint8Array.of(0, 65, 66, 0).buffer, 1, 2);
  for (const [type, cost] of [
    ["text/plain", 4],
    ["image/png", 2],
  ] as const) {
    const edits = [raw(type, value)];
    expect(() => doc.apply(request(type, cost - 1), { edits })).toThrow(
      /capacity/u,
    );
    doc.apply(request(type, cost), { edits });
    const checkpoint = doc.capture();
    expect(doc.clone().raw(checkpoint, a).bytes).toEqual(Uint8Array.of(65, 66));
  }
});

it("captures one owner for the whole duplicate command, including its reopen evidence", () => {
  const doc = seed();
  const id = parseInlineContentId(crypto.randomUUID());
  let reads = 0;
  const token = doc.capture();
  doc.duplicate(request("copy"), token, a, {
    inlineContentId: id,
    get blockId() {
      return ++reads === 1 ? root : child;
    },
  });
  expect(reads).toBe(1);
  const copy = doc.clone().project();
  expect(copy.owners.get(id)).toBe(root);
  expect(copy.payloads.get(id)).toEqual(copy.payloads.get(a));
});

it("rejects symbolic fixture Origin IDs before publication and on every production ingress", () => {
  const doc = seed();
  const before = doc.encode();
  const origin = { kind: "human" as const, id: "alice/fixture" };
  const change = {
    context: {
      actorId: "alice",
      effectId: "fixture",
      newOrigin: { ...origin, agentId: "alice" },
    },
    payloads: [{ ...insert("!"), origin }],
  };
  expect(() => selectedStore.load(before).applyChange(change)).toThrow(
    /Origin UUID/u,
  );
  const fixture = createYjsImmutableRunCarrierFactory(allocator, allocator, {
    purePositionDecoder: true,
  }).load(before);
  if (!(fixture instanceof YjsCarrier))
    throw new Error("Expected a Yjs fixture.");
  fixture.applyChange(change);
  expect(() => Doc.load(fixture.encode())).toThrow(/Origin UUID/u);
  expect(() => doc.merge(fixture.encode())).toThrow(/Origin UUID/u);
  expect(() => doc.receive(fixture.lastUpdate())).toThrow(/Origin UUID/u);
  expect(doc.encode()).toEqual(before);
});

it("rejects unsupported Block intents without writing a placement or reserving an effect", () => {
  const doc = seed();
  const before = doc.encode();
  const unsupported = {
    kind: "SetChildrenPresentation",
    blockId: child,
    value: "flow",
  } as const;
  expect(() =>
    doc.apply(request("retry"), {
      // @ts-expect-error Exercise a JavaScript host forwarding a different domain operation.
      block: unsupported,
      edits: [insert("X")],
    }),
  ).toThrow(/Unsupported Block intent/u);
  expect(doc.encode()).toEqual(before);
  expect(doc.effects().size).toBe(1);
  doc.apply(request("retry"), { edits: [insert("X")] });
  expect(doc.clone().project().payloads.get(a)).toMatchObject({ text: "aXbc" });
});
