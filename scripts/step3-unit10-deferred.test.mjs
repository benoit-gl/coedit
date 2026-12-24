import { frozenPacket } from "../qualification/step3/comparison/unit10Sync.mjs";
import { beforeAll, expect, it } from "vitest";
import * as A from "@automerge/automerge";
import { createAutomergeImmutableRunCarrierFactory } from "../qualification/step3/immutableRuns/automergeCarrier.ts";
import { AutomergeImmutableRunDocument as Native } from "../qualification/step3/immutableRuns/nativeDocument.ts";
import { commitRecordV1 as commitRecord } from "../qualification/step3/immutableRuns/record.ts";
import { decodeChangeMessageV1 } from "../qualification/step3/immutableRuns/changeMessageRecords.ts";
import {
  checkpoint,
  recover,
  validatorVersion,
} from "./step3-unit10-checkpoint.mjs";
import {
  heads,
  inline,
  makeFixture,
  material,
} from "./step3-unit10-recovery-fixture.mjs";

const compare = (a, b) => a.localeCompare(b);
const factory = (openActor) =>
  createAutomergeImmutableRunCarrierFactory(
    { encode: (x) => x, decode: (x) => x },
    { compare, comparePrimary: compare },
    { openActor, purePositionDecoder: true, paragraphRoutingVersion: 3 },
  );
let f;
beforeAll(() => {
  f = makeFixture({ factory, Native, commitRecord });
});
const doc = (p) => p.native.document;
const load = (bytes) => factory().load(bytes);
function edit(p, id, offset = 0) {
  p.applyOrdinaryChange(
    {
      context: { actorId: id, effectId: id },
      payloads: [
        {
          kind: "insert-text",
          inlineContentId: inline,
          offset,
          text: "x",
          origin: { kind: "human", id },
        },
      ],
    },
    p.readOrdinaryTextRange(inline, 0, 0).revision,
  );
}
function checkNext(p, mutate) {
  const prior = p.native.heads();
  expect(prior).toHaveLength(2);
  const count = A.stats(doc(p)).numChanges;
  const writer = A.getActorId(doc(p));
  const value = mutate();
  expect(A.stats(doc(p)).numChanges).toBe(count + 1);
  expect(p.native.heads()).toHaveLength(1);
  const next = A.inspectChange(doc(p), p.native.heads()[0]);
  expect(next.actor).toBe(writer);
  expect(next.deps).toEqual(expect.arrayContaining(prior));
  const records = decodeChangeMessageV1(next.message).flatMap(
    (pack) => pack.entries,
  );
  expect(records.filter((e) => e.record[3] === "join")).toHaveLength(1);
  expect(material(load(p.encode()))).toEqual(material(p));
  return value;
}
function resume(bytes, prefix) {
  let state;
  const result = recover({
    nativeBytes: bytes,
    source: "local",
    checkpoint: {
      bytes: checkpoint({ Native, nativeBytes: prefix }),
      heads: heads(prefix),
      validatorVersion,
    },
    factory,
    publish: (s) => {
      state = s;
    },
  });
  expect(result.status, result.detail).toBe("editable");
  expect(result.trace.generated).toEqual([]);
  expect(result.trace.reused).toHaveLength(1);
  return state;
}
it("reconstructs two tips without authoring a change and folds only on real publication", () => {
  const bytes = f.merged.bytes;
  expect(heads(bytes).sort()).toEqual(
    [...f.prefix.heads, ...f.bob.heads].sort(),
  );
  const { carrier, materialize } = resume(bytes, f.prefix.bytes);
  expect(carrier.native.heads()).toEqual(heads(bytes));
  expect(material(carrier)).toEqual(f.merged.expected);
  expect(material(resume(bytes, bytes).carrier)).toEqual(f.merged.expected);
  const saved = carrier.encode();
  expect(() => edit(carrier, "bad", 300)).toThrow();
  expect(carrier.encode()).toEqual(saved);
  checkNext(carrier, () => edit(carrier, "next"));
  const read = materialize(heads(bytes));
  expect(heads(read.encode())).toEqual(heads(bytes));
  expect(material(read)).toEqual(f.merged.expected);
  const after = carrier.encode();
  expect(material(resume(after, after).carrier)).toEqual(material(carrier));
  expect(material(resume(after, f.prefix.bytes).carrier)).toEqual(
    material(carrier),
  );
  expect(() => load(f.malformed)).toThrow(/Authored run differs/);
});
it("captures both native heads and restores their exact text and Origins across a cold checkpoint", () => {
  const p = load(f.merged.bytes);
  const saved = p.snapshot();
  const token = checkNext(p, () => p.captureHistoricalState());
  expect(p.native.readCapture(token).heads).toEqual(heads(f.merged.bytes));
  const prefix = p.encode();
  edit(p, "after");
  const live = resume(p.encode(), prefix).carrier;
  expect(live.materializeHistoricalState(token)).toEqual(saved);
  live.restoreHistoricalState(token, {
    actorId: "restorer",
    effectId: "restore",
  });
  expect(load(live.encode()).materializeHistoricalState(token)).toEqual(saved);
  expect(material(load(live.encode())).payloads).toEqual(
    f.merged.expected.payloads,
  );
});
function receive(p, base, sender) {
  const packet = frozenPacket(base, sender);
  return p.receiveSyncMessage(packet.state, packet.bytes).route;
}
function pairAfterOwn() {
  const p = load(f.seed.bytes);
  edit(p, "own");
  const own = p.native.heads()[0],
    bytes = p.encode();
  const peers = [load(bytes), load(bytes)];
  edit(peers[0], "A");
  edit(peers[1], "B", 11);
  for (const q of peers) expect(receive(p, bytes, doc(q))).toBe("project");
  expect(p.native.heads()).toEqual(
    peers.flatMap((q) => q.native.heads()).sort(),
  );
  return { p, own };
}
it("uses only the maximal two of three dependencies for an edit or capture", () => {
  for (const capture of [false, true]) {
    const { p, own } = pairAfterOwn();
    const before = p.encode(),
      prior = p.native.heads(),
      saved = p.snapshot();
    const token = checkNext(p, () =>
      capture ? p.captureHistoricalState() : edit(p, "after"),
    );
    const change = A.inspectChange(doc(p), p.native.heads()[0]);
    expect(change.deps.slice().sort()).toEqual([own, ...prior].sort());
    const receiver = load(before);
    expect(receive(receiver, before, doc(p))).toBe(
      capture ? "reconcile" : "project",
    );
    expect(receiver.native.heads()).toEqual(p.native.heads());
    expect(material(receiver)).toEqual(material(p));
    if (capture) {
      expect(receiver.native.readCapture(token).heads).toEqual(prior);
      expect(load(receiver.encode()).materializeHistoricalState(token)).toEqual(
        saved,
      );
      const observation = p.native.readCapture(token);
      for (const wrong of [[own], change.deps]) {
        const invalid = A.change(
          A.load(before),
          { message: change.message },
          (draft) => {
            draft.semanticRoot = { [JSON.stringify(observation.root)]: true };
            draft.captures[token] = {
              [JSON.stringify([observation.root, observation.material, wrong])]:
                true,
            };
          },
        );
        expect(() => load(A.save(invalid))).toThrow(/actual native frontier/);
      }
    }
  }
});
it("folds both simultaneous successors and delivers to a raw native peer", () => {
  const base = f.merged.bytes;
  const a = load(base),
    b = load(base);
  checkNext(a, () => edit(a, "first"));
  checkNext(b, () => edit(b, "second", 12));
  const left = A.load(a.encode()),
    right = A.load(b.encode());
  expect(receive(a, base, right)).toBe("project");
  expect(receive(b, base, left)).toBe("project");
  expect(a.native.heads()).toEqual(b.native.heads());
  expect(a.native.heads()).toHaveLength(2);
  expect(material(a)).toEqual(material(b));
  const packet = frozenPacket(base, doc(a));
  const [raw] = A.receiveSyncMessage(A.load(base), packet.state, packet.bytes);
  expect(A.getHeads(raw).sort()).toEqual(a.native.heads());
  expect(material(load(A.save(raw)))).toEqual(material(a));
  checkNext(a, () => edit(a, "third"));
  expect(material(load(a.encode())).ordinary).toBe("xxAblue gr!eenx");
});
it("rejects an otherwise valid successor whose join came from another pair", () => {
  const p = load(f.merged.bytes);
  const before = p.encode(),
    root = p.native.activate().root;
  const { p: other } = pairAfterOwn();
  edit(other, "other");
  const change = A.inspectChange(doc(other), other.native.heads()[0]);
  const bad = A.change(A.load(before), { message: change.message }, (d) => {
    d.semanticRoot = { ...doc(other).semanticRoot };
  });
  expect(() => receive(p, before, bad)).toThrow();
  expect(() => load(A.save(bad))).toThrow();
  expect(p.encode()).toEqual(before);
  expect(p.native.activate().root).toEqual(root);
  checkNext(p, () => edit(p, "retry"));
});
it.each(["warm", "reopened"])(
  "settles a third concurrent edit after %s delivery and resumes",
  (mode) => {
    const p = mode === "warm" ? load(f.seed.bytes) : load(f.merged.bytes),
      third = load(f.seed.bytes);
    if (mode === "warm") {
      for (const peer of [f.prefix, f.bob])
        expect(receive(p, f.seed.bytes, A.load(peer.bytes))).toBe("project");
      expect(p.native.heads()).toEqual(heads(f.merged.bytes));
    }
    edit(third, "third");
    const before = A.stats(doc(p));
    expect(receive(p, f.seed.bytes, doc(third))).toBe("project");
    expect(p.native.heads()).toHaveLength(1);
    const after = A.stats(doc(p));
    expect(after.numActors - before.numActors).toBe(2);
    expect(after.numChanges - before.numChanges).toBe(2);
    const joined = A.inspectChange(doc(p), p.native.heads()[0]);
    expect(joined.deps.slice().sort()).toEqual(
      [...heads(f.merged.bytes), ...third.native.heads()].sort(),
    );
    let raw = A.load(f.merged.bytes),
      peerState = A.initSyncState(),
      state = A.initSyncState();
    for (let step = 0; step < 10; step++) {
      const [next, out] = p.native.generateSyncMessage(state);
      state = next;
      if (out) [raw, peerState] = A.receiveSyncMessage(raw, peerState, out);
      const [updated, incoming] = A.generateSyncMessage(raw, peerState);
      peerState = updated;
      if (incoming) state = p.receiveSyncMessage(state, incoming).state;
      if (!out && !incoming) break;
      expect(step).toBeLessThan(9);
    }
    expect(A.getHeads(raw)).toEqual(p.native.heads());
    expect(material(load(A.save(raw)))).toEqual(material(p));
    edit(p, "next");
    expect(material(load(p.encode()))).toEqual(material(p));
  },
);
it.each(["11", "ff"])(
  "preserves a Version concurrent with a successor for capture actor %s",
  (actor) => {
    const base = f.merged.bytes;
    const c = factory(actor.repeat(16)).load(base);
    const e = factory("33".repeat(16)).load(base);
    const saved = c.snapshot();
    const token = checkNext(c, () => c.captureHistoricalState());
    checkNext(e, () => edit(e, "sibling"));
    const capture = c.encode(),
      editBytes = e.encode(),
      wanted = material(e);
    const raw = A.save(A.merge(A.load(capture), A.load(editBytes)));
    const merged = load(capture);
    merged.mergeEncoded(editBytes);
    const reopened = load(raw);
    expect(receive(c, base, A.load(editBytes))).toBe("project");
    expect(receive(e, base, A.load(capture))).toBe("reconcile");
    for (const p of [c, e, reopened, merged]) {
      expect(p.native.heads()).toEqual(reopened.native.heads());
      expect(material(p)).toEqual(wanted);
      expect(load(p.encode()).materializeHistoricalState(token)).toEqual(saved);
    }
    for (const p of [c, e]) {
      edit(p, "more");
      const cold = load(p.encode());
      expect(material(cold)).toEqual(material(p));
      expect(cold.materializeHistoricalState(token)).toEqual(saved);
    }
  },
);
it.each([false, true])(
  "rejects a third independent capture tip in an apparent pair (capture %s)",
  (capture) => {
    const c = load(f.seed.bytes);
    c.captureHistoricalState();
    const base = A.merge(A.load(f.merged.bytes), A.clone(doc(c)));
    const actual = A.getHeads(base).sort();
    expect(actual).toHaveLength(3);
    const p = load(f.merged.bytes);
    const token = capture ? p.captureHistoricalState() : edit(p, "alien");
    const { message } = A.inspectChange(doc(p), p.native.heads()[0]);
    const invalid = A.change(base, { message }, (d) => {
      d.semanticRoot = { ...doc(p).semanticRoot };
      if (capture) {
        const observation = p.native.readCapture(token);
        d.captures[token] = {
          [JSON.stringify([observation.root, observation.material, actual])]:
            true,
        };
      }
    });
    expect(() => load(A.save(invalid))).toThrow(
      /differs from the observed pair/,
    );
  },
);
