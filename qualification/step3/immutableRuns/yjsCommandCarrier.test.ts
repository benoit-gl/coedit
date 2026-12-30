import { describe, expect, it } from "vitest";
import * as Y from "yjs";
import {
  parseBlockId,
  parseInlineContentId,
} from "../../../src/domain/index.js";
import type { IntegratedPayloadChange } from "../integrated/carrier.js";
import {
  createYjsCommandCarrier,
  loadYjsCommandCarrier,
  type YjsCommandCarrier,
} from "./yjsCommandCarrier.js";
import { ImmutableRunProtocolV1 } from "./protocol.js";
import { commitRecordV1, type CanonicalRecordEntry } from "./record.js";
import { unpackYjsCommand, packYjsCommand } from "./yjsCommandHistory.js";

const root = parseBlockId("ca000000-0000-4000-8000-000000000001");
const blockId = parseBlockId("ca000000-0000-4000-8000-000000000002");
const inlineContentId = parseInlineContentId(
  "ca000000-0000-4000-8000-000000000003",
);
const origin = (id: string) => ({ kind: "human" as const, id });
const context = (actorId: string, effectId: string) => ({ actorId, effectId });
function seed(text = "abc", mediaType = "text/plain") {
  const c = createYjsCommandCarrier(root);
  c.applyChange({
    context: context("alice", "setup"),
    placements: [{ blockId, placement: { depth: 1, position: "a" } }],
    inlineContents: [{ blockId, inlineContentId }],
    payloads: [
      {
        kind: "replace-text",
        inlineContentId,
        mediaType,
        text,
        origin: origin("seed"),
      },
    ],
  });
  return c;
}
function read(c: YjsCommandCarrier) {
  return c.readOrdinaryTextRange(inlineContentId, 0, 0);
}
function edit(
  c: YjsCommandCarrier,
  actor: string,
  id: string,
  payloads: IntegratedPayloadChange[],
) {
  c.applyOrdinaryChange(
    { context: context(actor, id), payloads },
    read(c).revision,
  );
  return c.lastUpdate();
}
const insert = (
  actor: string,
  offset: number,
  text: string,
): IntegratedPayloadChange => ({
  kind: "insert-text",
  inlineContentId,
  origin: origin(actor),
  offset,
  text,
});
const erase = (start: number, end: number): IntegratedPayloadChange => ({
  kind: "delete-text",
  inlineContentId,
  start,
  end,
});
function accept(c: YjsCommandCarrier, packet: Uint8Array) {
  expect(c.receiveSyncMessage(undefined, packet)).toMatchObject({
    route: "project",
    inlineContentIds: [inlineContentId],
  });
  expect(c.hasUpdate(packet)).toBe(true);
}
function payload(c: YjsCommandCarrier) {
  return c.snapshot().payloads.get(inlineContentId);
}
function agree(...peers: YjsCommandCarrier[]) {
  const first = peers[0]!;
  for (const c of peers) {
    expect(c.snapshot()).toEqual(first.snapshot());
    expect(c.effects()).toEqual(first.effects());
    expect(c.encode()).toEqual(first.encode());
    const cold = loadYjsCommandCarrier(c.encode());
    expect(cold.snapshot()).toEqual(first.snapshot());
    expect(cold.effects()).toEqual(first.effects());
  }
}
describe("Yjs immutable command path", () => {
  it.each(["text/markdown", "text/plain"])(
    "replays a multi-run %s seed, selection replacement and source position",
    (mediaType) => {
      const a = seed("a".repeat(513) + "🔵", mediaType);
      const b = loadYjsCommandCarrier(a.encode());
      const version = a.captureHistoricalState();
      const before = a.snapshot();
      const position = b.createStableTextPosition(inlineContentId, 2, "before");
      const packet = edit(a, "alice", "correct", [
        erase(512, 515),
        insert("alice", 512, "é"),
      ]);
      const stale = read(b).revision;
      accept(b, packet);
      expect(b.resolveStableTextPosition(position)).toBe(2);
      expect(() =>
        b.applyOrdinaryChange(
          { context: context("bob", "bad"), payloads: [erase(0, 1)] },
          stale,
        ),
      ).toThrow(/Stale/);
      expect(payload(b)).toEqual({
        kind: "text",
        mediaType,
        text: "a".repeat(512) + "é",
        spans: [
          { text: "a".repeat(512), origin: origin("seed") },
          { text: "é", origin: origin("alice") },
        ],
      });
      expect(
        loadYjsCommandCarrier(b.encode()).materializeHistoricalState(version),
      ).toEqual(before);
      agree(a, b);
    },
  );

  it("preserves an insertion concurrent with deletion and the observed multi-tip Version", () => {
    const a = seed(),
      b = loadYjsCommandCarrier(a.encode());
    const c = loadYjsCommandCarrier(a.encode());
    const x = edit(a, "alice", "a", [erase(0, 2)]);
    const y = edit(b, "bob", "b", [insert("bob", 1, "!")]);
    accept(a, y);
    accept(b, x);
    agree(a, b);
    expect(payload(a)).toMatchObject({
      text: "!c",
      spans: [
        { text: "!", origin: origin("bob") },
        { text: "c", origin: origin("seed") },
      ],
    });
    const token = b.captureHistoricalState();
    const both = a.snapshot();
    const left = edit(a, "alice", "after", [insert("alice", 0, "L")]);
    const right = edit(b, "bob", "after", [insert("bob", 2, "R")]);
    accept(a, right);
    accept(b, left);
    accept(c, x);
    const prior = c.encode();
    expect(() => c.receiveSyncMessage(undefined, left)).toThrow(/dependency/);
    expect(c.encode()).toEqual(prior);
    accept(c, y);
    accept(c, left);
    accept(c, right);
    expect(payload(c)).toMatchObject({ text: "L!cR" });
    expect(
      loadYjsCommandCarrier(c.encode()).materializeHistoricalState(token),
    ).toEqual(both);
    agree(a, b, c);
  });

  it("retries ordered dependencies and ignores duplicates without invalidating an edit receipt", () => {
    const a = seed(),
      b = loadYjsCommandCarrier(a.encode());
    const writer = b.writerId(),
      first = edit(a, "alice", "k1", [insert("alice", 1, "1")]);
    const second = edit(a, "alice", "k2", [insert("alice", 2, "2")]);
    const before = b.encode();
    expect(() => b.receiveSyncMessage(undefined, second)).toThrow();
    expect(b.encode()).toEqual(before);
    accept(b, first);
    const revision = read(b).revision;
    expect(b.receiveSyncMessage(undefined, first).route).toBe("unchanged");
    expect(read(b).revision).toBe(revision);
    accept(b, second);
    second.fill(0);
    expect(b.writerId()).toBe(writer);
    agree(a, b);
  });

  it("keeps each native value independent and refuses a second body for one manifest UUID", () => {
    const a = seed(),
      b = loadYjsCommandCarrier(a.encode());
    const update = edit(a, "alice", "k1", [insert("alice", 1, "x")]);
    accept(b, update);
    const doc = new Y.Doc();
    Y.applyUpdate(doc, b.encode());
    const commands = doc.getMap<Uint8Array>("commands");
    expect(commands.size).toBe(3);
    const packets = [...commands].map(([k, v]) => unpackYjsCommand(k, v));
    const original = packets.find((p) => p.manifest.record[7]?.[1] === "k1")!;
    const forged = original.entries.map((e) =>
      e.record[3] === "run"
        ? commitRecordV1([
            ...e.record.slice(0, 10),
            [e.record[10][0], "y", e.record[10][2]],
          ])
        : e,
    );
    const { key, bytes } = packYjsCommand(forged);
    const attacker = new Y.Doc();
    attacker.getMap("commands").set(key, bytes);
    const conflict = Y.encodeStateAsUpdate(attacker);
    const before = b.encode();
    expect(() => b.receiveSyncMessage(undefined, conflict)).toThrow(/identity/);
    expect(b.encode()).toEqual(before);
    Y.applyUpdate(doc, conflict);
    expect(commands.size).toBe(4);
    expect(() => loadYjsCommandCarrier(Y.encodeStateAsUpdate(doc))).toThrow();
    agree(a, b);
  });

  it("rejects foreign lineages, malformed input and unsupported changes without changing accepted state", () => {
    const a = seed(),
      b = seed();
    const rogue = edit(b, "bob", "k", [insert("bob", 1, "x")]);
    const revision = read(a).revision,
      before = a.encode();
    expect(() => a.receiveSyncMessage(undefined, rogue)).toThrow();
    expect(() => edit(a, "alice", "bad", [erase(0, 10)])).toThrow();
    expect(() =>
      edit(a, "alice", "bad", [insert("alice", 0, "\ud800")]),
    ).toThrow();
    expect(() =>
      a.applyChange({
        context: context("alice", "move"),
        placements: [{ blockId, placement: { position: "b", depth: 1 } }],
      }),
    ).toThrow();
    expect(a.encode()).toEqual(before);
    expect(read(a).revision).toBe(revision);
    edit(a, "alice", "ok", [erase(0, 1)]);
    expect(payload(a)).toMatchObject({ text: "bc" });
  });

  it("quarantines a partial write and recovers only accepted local and incoming commands", () => {
    const a = seed(),
      b = loadYjsCommandCarrier(a.encode());
    const init = b.captureHistoricalState(),
      initial = a.snapshot(),
      writer = b.writerId();
    const local = edit(b, "bob", "1", [insert("bob", 3, "B")]);
    const remote = edit(a, "alice", "1", [insert("alice", 0, "A")]);
    accept(b, remote);
    accept(a, local);
    const before = b.encode(),
      old = read(b).revision;
    b.failNextWriteForTest();
    expect(() => edit(b, "bob", "2", [insert("bob", 1, "failed")])).toThrow(
      /Injected/,
    );
    for (const op of [
      () => b.encode(),
      () => b.lastUpdate(),
      () => b.snapshot(),
      () => b.effects(),
      () => read(b),
      () => b.captureHistoricalState(),
      () => b.receiveSyncMessage(undefined, remote),
    ])
      expect(op).toThrow(/Quarantined/);
    b.recover();
    expect(b.encode()).toEqual(before);
    expect(read(b).revision).not.toBe(old);
    expect(b.writerId()).not.toBe(writer);
    expect(b.materializeHistoricalState(init)).toEqual(initial);
    expect(b.storageStats()).toMatchObject({ journalChunks: 2, entries: 4 });
    accept(a, edit(b, "bob", "2", [insert("bob", 1, "!")]));
    expect(payload(a)).toMatchObject({ text: "A!abcB" });
    agree(a, b);
  });
  it("agrees with independent source replay after overlapping erasures, forks and a second join", () => {
    const a = seed("abcdef");
    const b = loadYjsCommandCarrier(a.encode()),
      c = loadYjsCommandCarrier(a.encode());
    const x = edit(a, "a", "1", [erase(1, 4)]);
    const y = edit(b, "b", "1", [erase(2, 5)]);
    const z = edit(c, "c", "1", [insert("c", 3, "X")]);
    accept(a, y);
    accept(a, z);
    accept(b, z);
    accept(b, x);
    accept(c, x);
    accept(c, y);
    expect(payload(c)).toMatchObject({ text: "aXf" });
    const left = edit(a, "a", "2", [insert("a", 1, "L")]);
    const right = edit(b, "b", "2", [insert("b", 1, "R")]);
    accept(c, right);
    accept(c, left);
    accept(a, right);
    accept(b, left);
    const end = edit(c, "c", "2", [insert("c", 5, "!")]);
    accept(a, end);
    accept(b, end);
    agree(a, b, c);
    const doc = new Y.Doc();
    Y.applyUpdate(doc, c.encode());
    const records = new Map<string, CanonicalRecordEntry>();
    for (const [key, bytes] of doc.getMap<Uint8Array>("commands")) {
      const packet = unpackYjsCommand(key, bytes);
      for (const e of packet.entries) records.set(e.ref[0], e);
      if (packet.join) records.set(packet.join.ref[0], packet.join);
    }
    const entries = [...records.values()];
    const generation = entries.find((e) => e.record[3] === "generation")!;
    const reference = ImmutableRunProtocolV1.validateReference(
      entries,
    ).projectGeneration(c.captureHistoricalState()[0]!, generation.ref);
    expect(payload(c)).toMatchObject({
      text: reference.text,
      spans: reference.spans,
    });
  });
});
