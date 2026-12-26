import { TextDecoder, TextEncoder } from "node:util";
import * as A from "@automerge/automerge";
import { describe, expect, it, vi } from "vitest";
import {
  seed,
  target,
  origin,
} from "../qualification/step3/comparison/unit10DeferredSeed.mjs";
import { frozenPacket } from "../qualification/step3/comparison/unit10Sync.mjs";
import { createAutomergeImmutableRunCarrierFactory } from "../qualification/step3/immutableRuns/automergeCarrier.ts";
import { AutomergeImmutableRunDocument as Native } from "../qualification/step3/immutableRuns/nativeDocument.ts";
import {
  ROOT_BYTES_LAYOUT_V1,
  ROOT_BYTES_TAG_V1,
  ChangeMessageRecordIndexV1,
  commandStorageV1,
  decodeStoredPacksV1,
  encodeChangeMessageV1,
} from "../qualification/step3/immutableRuns/changeMessageRecords.ts";
import {
  checkpoint,
  recover,
  validatorVersion,
} from "./step3-unit10-checkpoint.mjs";
vi.mock("@automerge/automerge", async (load) => {
  const native = await load();
  return { ...native, inspectChange: vi.fn(native.inspectChange) };
});

const compare = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const factory = (openActor, nativeRecordBytes = true) =>
  createAutomergeImmutableRunCarrierFactory(
    { encode: (x) => x, decode: (x) => x },
    { compare, comparePrimary: compare },
    {
      purePositionDecoder: true,
      paragraphRoutingVersion: 3,
      openActor,
      nativeRecordBytes,
    },
  );
const base = (units = 100, nativeRecordBytes = true) =>
  seed(() => factory(undefined, nativeRecordBytes), {
    targetUnits: units,
    otherUnits: 0,
    history: 0,
  });
const doc = (p) => p.native.document;
const last = (p) => A.inspectChange(doc(p), A.getHeads(doc(p))[0]);
const revision = (p) => p.readOrdinaryTextRange(target, 0, 0).revision;
const large = "α⭐".repeat(1200);
function edit(p, key, text = key) {
  p.applyOrdinaryChange(
    {
      context: { actorId: "writer", effectId: key },
      payloads: [
        {
          kind: "insert-text",
          inlineContentId: target,
          offset: 0,
          text,
          origin: origin("writer"),
        },
      ],
    },
    revision(p),
  );
}
function expectCold(p) {
  const copy = factory(undefined, false).load(p.encode());
  expect(copy.native.layout).toBe(p.native.layout);
  expect(copy.native.heads()).toEqual(p.native.heads());
  expect(copy.snapshot()).toEqual(p.snapshot());
  expect(copy.effects()).toEqual(p.effects());
  return copy;
}
function send(p, bytes, source) {
  const packet = frozenPacket(bytes, source);
  return p.receiveSyncMessage(packet.state, packet.bytes).route;
}
describe("unit 10 native root bytes", () => {
  it("projects successive remote edits without decoding earlier local command bytes again", () => {
    const bytes = base(100, "all").encode();
    const peer = factory().load(bytes);
    const local = factory().load(bytes);
    const localChanges = new Set();
    let previous = bytes;
    for (let j = 0; j < 3; j++) {
      for (let k = 0; k < 7; k++) {
        edit(local, "local-" + j + "-" + k, "x");
        localChanges.add(A.getHeads(doc(local))[0]);
      }
      edit(peer, "peer-" + j, "y");
      const packet = frozenPacket(previous, doc(peer));
      previous = peer.encode();
      A.inspectChange.mockClear();
      expect(local.receiveSyncMessage(packet.state, packet.bytes).route).toBe(
        "project",
      );
      // Continue checking the actual competing tip and the incoming packet.
      const tips = A.getHeads(doc(local));
      const inspected = new Set(
        A.inspectChange.mock.calls.map(([, hash]) => hash),
      );
      expect(inspected.has(packet.heads[0])).toBe(true);
      expect(
        [...inspected].filter(
          (hash) => localChanges.has(hash) && !tips.includes(hash),
        ),
      ).toEqual([]);
      expect(local.effects().size).toBe(1 + (j + 1) * 8);
    }
    expectCold(local);
  });
  it("routes by the aggregate encoded size and keeps the original lineage unchanged", () => {
    const pack = (size) => ({
      key: "a".repeat(64),
      bytes: new Uint8Array(size),
    });
    const packs = [pack(3000), pack(3000)];
    while (encodeChangeMessageV1(packs).length + 4 <= 8192)
      packs[1] = pack(packs[1].bytes.length + 3);
    const under = commandStorageV1(ROOT_BYTES_LAYOUT_V1, packs);
    expect(under.marker).toBe(true);
    expect(under.message.length).toBeLessThanOrEqual(8192);
    packs[1] = pack(packs[1].bytes.length + 3);
    const over = commandStorageV1(ROOT_BYTES_LAYOUT_V1, packs);
    expect(over.message).toBe(ROOT_BYTES_TAG_V1);
    expect(new TextDecoder().decode(over.marker)).toBe(
      encodeChangeMessageV1(packs),
    );
    const control = factory().load(base(3000, false).encode());
    expect(control.native.layout).toBe("step3-immutable-runs-deferred-pair-v1");
    edit(control, "a", large);
    expect(last(control).message.length).toBeGreaterThan(8192);
    expect(Object.values(doc(control).semanticRoot)).toEqual([true]);
  });
  it("keeps the same root operation pair and resolves an overwritten native change by exact slot", () => {
    const p = base();
    expect(p.native.layout).toBe(ROOT_BYTES_LAYOUT_V1);
    const start = p.native.heads();
    edit(p, "bulk", large);
    const change = last(p);
    expect(change.deps).toEqual(start);
    expect(change.message).toBe(ROOT_BYTES_TAG_V1);
    expect(change.ops.map((op) => op.action)).toEqual(["makeMap", "set"]);
    expect(change.ops[0].key).toBe("semanticRoot");
    const packs = decodeStoredPacksV1(change, p.native.layout);
    const index = new ChangeMessageRecordIndexV1(p.native.layout);
    index.adopt(change.hash, packs);
    const key = change.ops[1].key;
    expect(new TextDecoder().decode(doc(p).semanticRoot[key])).toBe(
      encodeChangeMessageV1(packs),
    );
    const saved = p.snapshot();
    const version = p.captureHistoricalState();
    edit(p, "later");
    expect(last(p).message).not.toBe(ROOT_BYTES_TAG_V1);
    expect(Object.values(doc(p).semanticRoot)).toEqual([true]);
    const copy = expectCold(p);
    expect(copy.materializeHistoricalState(version)).toEqual(saved);
    for (const entry of packs.flatMap((pack) => pack.entries))
      expect(index.resolve(doc(copy), entry.ref).canonical).toBe(
        entry.canonical,
      );
    copy.restoreHistoricalState(version, {
      actorId: "author",
      effectId: "restore",
    });
    expect(expectCold(copy).snapshot()).toEqual(saved);
  });
  it("stores even small commands as bytes and preserves each layout on load", () => {
    const p = base(100, "all");
    const layout = "step3-immutable-runs-command-bytes-v1";
    expect(p.native.layout).toBe(layout);
    const [genesis, first] = A.getAllChanges(doc(p)).map((x) =>
      A.decodeChange(x),
    );
    expect(genesis.message).not.toBe(ROOT_BYTES_TAG_V1);
    expect(first.message).toBe(ROOT_BYTES_TAG_V1);
    const initial = p.snapshot();
    const version = p.captureHistoricalState();
    expect(last(p).message).not.toBe(ROOT_BYTES_TAG_V1);
    edit(p, "small", "é");
    const small = last(p);
    expect(small.message).toBe(ROOT_BYTES_TAG_V1);
    expect(small.ops.map((op) => op.action)).toEqual(["makeMap", "set"]);
    const encoded = encodeChangeMessageV1(decodeStoredPacksV1(small, layout));
    expect(encoded.length).toBeLessThan(8192);
    expect(
      new TextDecoder().decode(Object.values(doc(p).semanticRoot)[0]),
    ).toBe(encoded);
    expect(() => decodeStoredPacksV1(small, ROOT_BYTES_LAYOUT_V1)).toThrow(
      /Noncanonical/,
    );
    edit(p, "large", large);
    const copy = expectCold(p);
    expect(copy.materializeHistoricalState(version)).toEqual(initial);
    copy.restoreHistoricalState(version, {
      actorId: "author",
      effectId: "restore",
    });
    expect(last(copy).message).toBe(ROOT_BYTES_TAG_V1);
    expect(expectCold(copy).snapshot()).toEqual(initial);

    for (const previous of [true, false]) {
      const old = base(100, previous);
      const loaded = factory(undefined, "all").load(old.encode());
      expect(loaded.native.layout).toBe(old.native.layout);
      edit(loaded, "small");
      expect(last(loaded).message).not.toBe(ROOT_BYTES_TAG_V1);
    }
  });
  it("rejects an inline small command in an all-byte lineage even after overwrite", () => {
    const p = base(100, "all");
    const bytes = p.encode();
    const writer = factory().load(bytes);
    edit(writer, "x");
    const [key, value] = Object.entries(doc(writer).semanticRoot)[0];
    const inline = A.change(
      A.load(bytes),
      { message: new TextDecoder().decode(value) },
      (d) => {
        d.semanticRoot = { [key]: true };
      },
    );
    edit(writer, "y");
    const cover = (source) =>
      A.change(source, { message: ROOT_BYTES_TAG_V1 }, (d) => {
        d.semanticRoot = { ...doc(writer).semanticRoot };
      });
    const valid = A.change(
      A.load(bytes),
      { message: ROOT_BYTES_TAG_V1 },
      (d) => {
        d.semanticRoot = { [key]: value };
      },
    );
    expect(
      factory()
        .load(A.save(cover(valid)))
        .snapshot(),
    ).toEqual(writer.snapshot());
    for (const bad of [inline, cover(inline)]) {
      expect(() => factory().load(A.save(bad))).toThrow(/Noncanonical/);
      expect(() => send(p, bytes, bad)).toThrow();
      expect(() => p.mergeEncoded(A.save(bad))).toThrow();
      expect(p.encode()).toEqual(bytes);
    }
    edit(p, "after");
    expectCold(p);
  });
  it.each([true, "all"])(
    "recovers a byte-valued prefix and validates a mixed-size suffix at its authored heads (%s)",
    (mode) => {
      const p = base(3000, mode),
        bytes = p.encode(),
        heads = p.native.heads();
      const receipt = {
        bytes: checkpoint({ Native, nativeBytes: bytes }),
        heads,
        validatorVersion,
      };
      edit(p, "bulk", large);
      edit(p, "k");
      expect(last(p).message === ROOT_BYTES_TAG_V1).toBe(mode === "all");
      const published = [];
      const result = recover({
        nativeBytes: p.encode(),
        source: "local",
        factory,
        checkpoint: receipt,
        publish: (x) => published.push(x),
      });
      expect(result.status, result.detail).toBe("editable");
      expect(result.trace.reused).toHaveLength(1);
      expect(result.trace.validated).toHaveLength(2);
      expect(published).toHaveLength(1);
      expect(published[0].carrier.snapshot()).toEqual(p.snapshot());
      expect(published[0].materialize(heads).snapshot()).toEqual(
        factory().load(bytes).snapshot(),
      );
    },
  );
  it.each([
    ["11", true],
    ["ff", true],
    ["11", "all"],
    ["ff", "all"],
  ])(
    "projects competing byte-valued edits, then folds the saved pair once, writer %s, layout %s",
    (actor, mode) => {
      const bytes = base(100, mode).encode();
      const a = factory("44".repeat(16)).load(bytes);
      const b = factory(actor.repeat(16)).load(bytes);
      edit(a, "one", mode === "all" ? "x" : large);
      edit(b, "two", "z".repeat(3600));
      expect(last(b).message).toBe(ROOT_BYTES_TAG_V1);
      expect(send(a, bytes, doc(b))).toBe("project");
      expect(send(a, bytes, doc(b))).toBe("unchanged");
      expect(a.native.heads()).toHaveLength(2);
      const reopened = expectCold(a);
      const parents = [...reopened.native.heads()].sort();
      edit(reopened, "three", mode === "all" ? "y" : large);
      expect([...last(reopened).deps].sort()).toEqual(parents);
      expect(last(reopened).message).toBe(ROOT_BYTES_TAG_V1);
      expect(
        decodeStoredPacksV1(last(reopened), reopened.native.layout)
          .flatMap((p) => p.entries)
          .filter((e) => e.record[3] === "join"),
      ).toHaveLength(1);
      expectCold(reopened);
      b.mergeEncoded(reopened.encode());
      expect(expectCold(b).snapshot()).toEqual(reopened.snapshot());
    },
  );
  it("rejects a malformed or noncanonical scalar even when a later winner hides it", () => {
    const p = base(),
      bytes = p.encode();
    const writer = factory().load(bytes);
    edit(writer, "big", large);
    const [key, value] = Object.entries(doc(writer).semanticRoot)[0];
    const small = factory().load(bytes);
    edit(small, "s");
    const [smallKey] = Object.keys(doc(small).semanticRoot);
    const long = new TextDecoder().decode(value);
    const tag = ROOT_BYTES_TAG_V1;
    const damaged = value.slice();
    damaged[90] ^= 1;
    edit(writer, "cover");
    const cover = (d) =>
      A.change(d, { message: last(writer).message }, (draft) => {
        draft.semanticRoot = { ...doc(writer).semanticRoot };
      });
    const good = A.change(A.load(bytes), { message: tag }, (d) => {
      d.semanticRoot = { [key]: value };
    });
    expect(
      factory()
        .load(A.save(cover(good)))
        .snapshot(),
    ).toEqual(writer.snapshot());
    expect(() =>
      decodeStoredPacksV1(
        A.inspectChange(good, A.getHeads(good)[0]),
        "step3-immutable-runs-deferred-pair-v1",
      ),
    ).toThrow(/require the native byte layout/);
    for (const [message, cell] of [
      [tag, { [key]: true }],
      [tag, { [key]: damaged }],
      [tag, { [key]: Uint8Array.of(255) }],
      [tag, { [key]: value, other: true }],
      [tag, { [smallKey]: value }],
      [tag, { [smallKey]: new TextEncoder().encode(last(small).message) }],
      [long, { [key]: true }],
      [last(small).message, { [smallKey]: value }],
    ]) {
      const bad = A.change(A.load(bytes), { message }, (d) => {
        d.semanticRoot = cell;
      });
      const hidden = cover(bad);
      for (const raw of [bad, hidden])
        expect(() => factory().load(A.save(raw))).toThrow();
    }
    const corrupted = A.change(A.load(bytes), { message: tag }, (d) => {
      d.semanticRoot = { [key]: damaged };
    });
    const before = revision(p),
      heads = p.native.heads();
    expect(() => send(p, bytes, corrupted)).toThrow();
    expect(() => p.mergeEncoded(A.save(corrupted))).toThrow();
    expect(p.native.heads()).toEqual(heads);
    expect(revision(p)).toBe(before);
    expect(p.encode()).toEqual(bytes);
    edit(p, "next");
    expectCold(p);
  });
});
