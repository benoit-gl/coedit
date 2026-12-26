import { TextDecoder } from "node:util";
import { createHash, randomUUID } from "node:crypto";
import {
  decodeChangeMessageV1,
  encodeChangeMessageV1,
} from "../qualification/step3/immutableRuns/changeMessageRecords.ts";
import { prepareRecordPacksV1 } from "../qualification/step3/immutableRuns/packedRecordStore.ts";
import { frozenPacket } from "../qualification/step3/comparison/unit10Sync.mjs";
import { beforeAll, expect, it } from "vitest";
import * as A from "@automerge/automerge";
import { createAutomergeImmutableRunCarrierFactory } from "../qualification/step3/immutableRuns/automergeCarrier.ts";
import { AutomergeImmutableRunDocument as Native } from "../qualification/step3/immutableRuns/nativeDocument.ts";
import { commitRecordV1 as commitRecord } from "../qualification/step3/immutableRuns/record.ts";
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

const issue = (nativeBytes) => ({
  bytes: checkpoint({ Native, nativeBytes }),
  heads: heads(nativeBytes),
  validatorVersion,
});
function open(nativeBytes, local, source = "local") {
  const published = [];
  const result = recover({
    nativeBytes,
    source,
    checkpoint: local,
    factory,
    publish: (s) => published.push(s),
  });
  expect(published.length).toBe(result.status === "editable" ? 1 : 0);
  return { ...result, ...published[0] };
}
function resume(bytes, local = issue(bytes)) {
  const r = open(bytes, local);
  expect(r.status, r.detail).toBe("editable");
  expect(r.trace.reused).toEqual([
    { heads: [...local.heads].sort(), validatorVersion },
  ]);
  expect(r.trace.generated).toEqual([]);
  expect(material(r.carrier)).toEqual(material(load(bytes)));
  expect(r.carrier.native.heads()).toEqual(heads(bytes));
  return r;
}
function send(p, base, author) {
  const packet = frozenPacket(base, doc(author));
  return p.receiveSyncMessage(packet.state, packet.bytes).route;
}

it("reuses exactly two saved heads, with no join in the receipt or the saved history", () => {
  const base = f.merged.bytes;
  const local = issue(base);
  expect(local.heads).toHaveLength(2);
  const r = resume(base, { ...local, heads: [...local.heads].reverse() });
  expect(r.trace.validated).toEqual([]);
  const virtual = r.carrier.native.activate().root;
  expect(
    JSON.parse(new TextDecoder().decode(local.bytes)).records,
  ).not.toContainEqual(virtual);
  for (const capture of [false, true]) {
    const p = load(base);
    const saved = p.snapshot();
    const token = capture ? p.captureHistoricalState() : edit(p, "first");
    const next = resume(p.encode(), local);
    expect(next.trace.validated).toHaveLength(1);
    expect(next.trace.validated[0].deps.sort()).toEqual(local.heads);
    expect(next.carrier.native.heads()).toHaveLength(1);
    edit(next.carrier, "continue");
    const cold = resume(next.carrier.encode(), local);
    expect(cold.trace.validated).toHaveLength(2);
    if (capture)
      expect(cold.carrier.materializeHistoricalState(token)).toEqual(saved);
    expect(material(cold.materialize(local.heads))).toEqual(f.merged.expected);
  }
});
it("reconstructs a new pair if only one branch advances", () => {
  const base = f.merged.bytes;
  const local = issue(base);
  const next = A.merge(A.load(base), A.load(f.middle.bytes));
  const result = resume(A.save(next), local);
  expect(result.trace.validated).toHaveLength(1);
  expect(result.carrier.native.heads()).toEqual(
    [...f.middle.heads, ...f.bob.heads].sort(),
  );
  expect(material(result.materialize(local.heads))).toEqual(f.merged.expected);
  edit(result.carrier, "after");
  expect(material(load(result.carrier.encode()))).toEqual(
    material(result.carrier),
  );
});
it("rejects incomplete, relabelled, corrupted and unrelated receipts without publishing", () => {
  const base = f.merged.bytes;
  const local = issue(base);
  const altered = local.bytes.slice();
  altered[altered.length - 1] ^= 1;
  for (const invalid of [
    { ...local, heads: local.heads.slice(0, 1) },
    { ...local, heads: [local.heads[1], local.heads[1]] },
    { ...local, validatorVersion: "previous" },
    { ...local, bytes: altered },
  ]) {
    expect(open(base, invalid)).toMatchObject({
      status: "recovery-error",
      trace: { reused: [] },
    });
  }
  // Identical bytes accepted locally already have a trusted digest. Use a
  // distinct, valid pair issued only in another repository.
  const foreign = A.save(A.merge(A.load(f.end.bytes), A.load(f.bob.bytes)));
  const other = {
    bytes: Native.checkpoint(foreign, {}, validatorVersion),
    heads: heads(foreign),
    validatorVersion,
  };
  expect(open(foreign, other)).toMatchObject({
    status: "recovery-error",
    trace: { reused: [] },
  });
  expect(open(f.prefix.bytes, local).status).toBe("recovery-error");
  const imported = open(base, { ...local, bytes: altered }, "fresh-import");
  expect(imported.status).toBe("editable");
  expect(imported.trace.reused).toEqual([]);
  expect(imported.trace.validated.length).toBe(
    A.stats(A.load(base)).numChanges,
  );
  expect(() => issue(f.malformed)).toThrow(/Authored run differs/);
});
it("requires saving a generated wider join before issuing the checkpoint", () => {
  const third = load(f.seed.bytes);
  edit(third, "third");
  const raw = A.save(A.merge(A.load(f.merged.bytes), A.load(third.encode())));
  expect(heads(raw)).toHaveLength(3);
  expect(() => issue(raw)).toThrow(/settled/);
  const recovered = open(raw, issue(f.merged.bytes));
  expect(recovered.status).toBe("editable");
  expect(recovered.trace.generated).toHaveLength(1);
  expect(resume(recovered.carrier.encode()).trace.validated).toEqual([]);
});

function erase(p, id, start, end) {
  p.applyOrdinaryChange(
    {
      context: { actorId: id, effectId: id },
      payloads: [{ kind: "delete-text", inlineContentId: inline, start, end }],
    },
    p.readOrdinaryTextRange(inline, 0, 0).revision,
  );
}
const union = (a, b) => A.save(A.merge(A.load(a), A.load(b)));
for (const [name, reopen] of [
  ["full", load],
  ["checkpoint", (bytes) => resume(bytes).carrier],
]) {
  it(
    name +
      " projects a third concurrent branch after open, settling the wider union once",
    () => {
      const p = reopen(f.merged.bytes);
      const c = load(f.seed.bytes);
      edit(c, "third", 3);
      erase(c, "fourth", 1, 5);
      const expected = load(union(f.merged.bytes, c.encode()));
      expect(send(p, f.seed.bytes, c)).toBe("project");
      expect(p.native.heads()).toEqual(expected.native.heads());
      expect(p.native.heads()).toHaveLength(1);
      expect(material(p)).toEqual(material(expected));
      expect(send(p, f.seed.bytes, c)).toBe("unchanged");
      edit(p, "next", 2);
      expect(material(load(p.encode()))).toEqual(material(p));
    },
  );
  it(
    name + " retains shared deletions and clocks while replaying one branch",
    () => {
      const a = load(f.seed.bytes),
        b = load(f.seed.bytes);
      erase(a, "left", 1, 4);
      erase(b, "right", 2, 5);
      const left = a.encode(),
        pair = union(left, b.encode());
      const p = reopen(pair);
      edit(a, "after", 2);
      const expected = load(union(pair, a.encode()));
      expect(send(p, left, a)).toBe("project");
      expect(p.native.heads()).toEqual(expected.native.heads());
      expect(p.native.heads()).toHaveLength(2);
      expect(material(p)).toEqual(material(expected));
      edit(p, "next", 1);
      expect(material(load(p.encode()))).toEqual(material(p));
    },
  );
  it(
    name + " rolls back a bad branch before accepting the corrected packet",
    () => {
      const a = load(f.seed.bytes),
        b = load(f.seed.bytes);
      edit(a, "left", 1);
      edit(b, "right", 2);
      const pair = union(a.encode(), b.encode());
      const p = reopen(pair),
        before = material(p);
      const bad = frozenPacket(f.seed.bytes, A.load(f.bad.bytes));
      expect(() => p.receiveSyncMessage(bad.state, bad.bytes)).toThrow(
        /Authored run differs/,
      );
      expect(p.native.heads()).toEqual(heads(pair));
      expect(material(p)).toEqual(before);
      expect(send(p, f.seed.bytes, load(f.bob.bytes))).toBe("project");
      expect(material(p)).toEqual(material(load(union(pair, f.bob.bytes))));
    },
  );
}
for (const folded of [false, true]) {
  for (const actor of ["11", "ff"]) {
    for (const count of [1, 7]) {
      it(
        "settles a " +
          (folded ? "pair" : "single") +
          " Version beside " +
          count +
          " edits with capture actor " +
          actor,
        () => {
          const base = folded ? f.merged.bytes : f.seed.bytes;
          const c = factory(actor.repeat(16)).load(base);
          const saved = c.snapshot(),
            token = c.captureHistoricalState(),
            captured = c.encode();
          const e = factory("33".repeat(16)).load(base);
          for (let i = 0; i < count; i++) edit(e, "remote-" + i, i);
          const incoming = e.encode();
          const oracle = load(union(captured, incoming));
          for (const p of [c, load(captured), resume(captured).carrier]) {
            expect(send(p, base, e)).toBe("project");
            expect(p.native.heads()).toEqual(oracle.native.heads());
            expect(p.native.heads()).toHaveLength(1);
            expect(material(p)).toEqual(material(oracle));
            expect(send(p, base, e)).toBe("unchanged");
            expect(p.materializeHistoricalState(token)).toEqual(saved);
            edit(p, "continue");
            const reopened = resume(p.encode()).carrier;
            expect(material(reopened)).toEqual(material(p));
            expect(reopened.materializeHistoricalState(token)).toEqual(saved);
          }
          expect(send(e, base, load(captured))).toBe("reconcile");
          expect(e.native.heads()).toEqual(oracle.native.heads());
          expect(e.materializeHistoricalState(token)).toEqual(saved);
        },
      );
    }
  }
}
it("keeps full validation for a Version on a different branch", () => {
  const p = load(f.prefix.bytes),
    snapshot = p.snapshot(),
    token = p.captureHistoricalState();
  const expected = load(union(p.encode(), f.bob.bytes));
  expect(send(p, f.seed.bytes, load(f.bob.bytes))).toBe("reconcile");
  expect(material(p)).toEqual(material(expected));
  expect(p.materializeHistoricalState(token)).toEqual(snapshot);
});
it("uses the unchanged native root when the observed head is another Version", () => {
  const p = load(f.merged.bytes);
  const saved = p.snapshot();
  const tokens = [p.captureHistoricalState(), p.captureHistoricalState()];
  const base = p.encode();
  const c = load(base),
    e = load(base);
  tokens.push(c.captureHistoricalState());
  const captured = c.encode();
  edit(e, "sibling");
  const expected = load(union(captured, e.encode()));
  for (const receiver of [c, load(captured), resume(captured).carrier]) {
    expect(send(receiver, base, e)).toBe("project");
    expect(receiver.native.heads()).toEqual(expected.native.heads());
    expect(material(receiver)).toEqual(material(expected));
    edit(receiver, "continued");
    const cold = load(receiver.encode());
    expect(material(cold)).toEqual(material(receiver));
    for (const token of tokens)
      expect(cold.materializeHistoricalState(token)).toEqual(saved);
  }
});
function reconnect(p, q) {
  const peers = [p, q],
    states = [A.initSyncState(), A.initSyncState()];
  for (let round = 0; round < 12; round++) {
    let count = 0;
    for (const i of [0, 1]) {
      const [next, message] = peers[i].native.generateSyncMessage(states[i]);
      states[i] = next;
      if (!message) continue;
      count++;
      const j = 1 - i;
      states[j] = peers[j].receiveSyncMessage(states[j], message).state;
    }
    if (!count) {
      expect(p.native.heads()).toEqual(q.native.heads());
      expect(material(p)).toEqual(material(q));
      return;
    }
  }
  throw Error("Peers failed to idle");
}
it.each(["third", "capture"])(
  "reconnects a %s race after the first key and resumes editing",
  (scenario) => {
    const p = resume(f.merged.bytes).carrier,
      saved = p.snapshot();
    const base = scenario === "third" ? f.seed.bytes : f.merged.bytes;
    const token =
      scenario === "capture" ? p.captureHistoricalState() : undefined;
    const e = load(base);
    edit(e, "remote", 2);
    expect(send(p, base, e)).toBe("project");
    edit(p, "local");
    reconnect(p, e);
    if (token) expect(e.materializeHistoricalState(token)).toEqual(saved);
    edit(e, "returning");
    reconnect(p, e);
    const cold = load(p.encode());
    expect(material(cold)).toEqual(material(p));
    if (token) expect(cold.materializeHistoricalState(token)).toEqual(saved);
  },
);
for (const folded of [false, true]) {
  it(
    "projects later packets on the same writer branch beside a " +
      (folded ? "folded" : "single") +
      " Version",
    () => {
      const base = folded ? f.merged.bytes : f.seed.bytes;
      const c = load(base),
        e = load(base),
        saved = c.snapshot(),
        token = c.captureHistoricalState();
      const captured = c.encode();
      const readers = [c, load(captured), resume(captured).carrier];
      for (let j = 0; j < 3; j++) {
        const prefix = e.encode();
        edit(e, "edit-" + j, j);
        for (const p of readers) {
          const expected = load(union(p.encode(), e.encode()));
          expect(send(p, prefix, e)).toBe("project");
          expect(p.native.heads()).toEqual(expected.native.heads());
          expect(material(p)).toEqual(material(expected));
          const cold = load(p.encode());
          expect(material(cold)).toEqual(material(expected));
          expect(cold.materializeHistoricalState(token)).toEqual(saved);
        }
      }
    },
  );
}
it("selects the observed head when a retained writer supplies the same cell through two dependencies", () => {
  const writer = load(f.merged.bytes);
  edit(writer, "prior");
  const [prior] = writer.native.heads();
  const observer = load(writer.encode());
  const saved = observer.snapshot();
  const tokens = [observer.captureHistoricalState()];
  for (let i = 0; i < 6; i++) {
    tokens.push(observer.captureHistoricalState());
    const base = observer.encode();
    const sender = factory(A.getActorId(doc(writer))).load(base);
    const [shared] = sender.native.heads();
    const p = load(base),
      token = p.captureHistoricalState();
    edit(sender, "sibling");
    const deps = A.inspectChange(doc(sender), sender.native.heads()[0]).deps;
    expect([...deps].sort()).toEqual([prior, shared].sort());
    const expected = load(union(p.encode(), sender.encode()));
    expect(send(p, base, sender)).toBe("project");
    expect(p.native.heads()).toEqual(expected.native.heads());
    expect(material(p)).toEqual(material(expected));
    const cold = load(p.encode());
    for (const t of [...tokens, token])
      expect(cold.materializeHistoricalState(t)).toEqual(saved);
  }
});
it.each([false, true])(
  "keeps the next split packet live across open after capturing (folded %s)",
  (folded) => {
    const base = folded ? f.merged.bytes : f.seed.bytes;
    const p = load(base),
      e = load(base);
    const saved = p.snapshot(),
      token = p.captureHistoricalState();
    edit(e, "initial");
    expect(send(p, base, e)).toBe("project");
    const prefix = e.encode(),
      stored = p.encode();
    edit(e, "next");
    const expected = load(union(stored, e.encode()));
    for (const peer of [load(stored), resume(stored).carrier]) {
      expect(send(peer, prefix, e)).toBe("project");
      expect(peer.native.heads()).toEqual(expected.native.heads());
      expect(material(peer)).toEqual(material(expected));
      edit(peer, "after");
      const cold = load(peer.encode());
      expect(material(cold)).toEqual(material(peer));
      expect(cold.materializeHistoricalState(token)).toEqual(saved);
    }
  },
);
it.each(["01", "ff"])(
  "keeps only maximal labels when a standalone pair join also arrives inside an edit (actor %s)",
  (actor) => {
    const base = f.merged.bytes;
    const join = load(base)
      .native.activate()
      .entries.find((e) => e.record[3] === "join");
    const message = encodeChangeMessageV1(prepareRecordPacksV1([join]));
    const settled = A.save(
      A.change(
        A.load(base, { actor: actor.repeat(16) }),
        { message, time: 0 },
        (draft) => {
          draft.semanticRoot = { [JSON.stringify(join.ref)]: true };
        },
      ),
    );
    const writer = factory("33".repeat(16)).load(base);
    edit(writer, "sibling");
    const authored = writer.encode(),
      wanted = material(writer);
    for (const p of [load(settled), resume(settled).carrier]) {
      const route = send(p, base, writer);
      expect(material(load(p.encode()))).toEqual(wanted);
      expect(route).toBe("reconcile");
      const expected = load(union(settled, authored));
      expect(p.native.heads()).toEqual(expected.native.heads());
      const reverse = load(authored);
      expect(send(reverse, base, load(settled))).toBe("reconcile");
      expect(reverse.native.heads()).toEqual(expected.native.heads());
      edit(p, "after");
      const reopened = resume(p.encode()).carrier;
      expect(material(reopened)).toEqual(material(p));
    }
  },
);
it("rejects a redundant parent inside an incoming settlement before publishing the packet", () => {
  const base = f.merged.bytes;
  const join = load(base)
    .native.activate()
    .entries.find((e) => e.record[3] === "join");
  function settle(d, entry) {
    return A.change(
      d,
      {
        message: encodeChangeMessageV1(prepareRecordPacksV1([entry])),
        time: 0,
      },
      (draft) => {
        draft.semanticRoot = { [JSON.stringify(entry.ref)]: true };
      },
    );
  }
  const settled = settle(A.load(base), join);
  const writer = load(base);
  edit(writer, "sibling");
  const child = writer.native.activate().root;
  const merged = A.merge(A.clone(settled), A.load(writer.encode()));
  function packet(inputs) {
    const record = [...join.record];
    record[2] = randomUUID();
    record[10] = [
      inputs.sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))),
    ];
    return settle(A.clone(merged), commitRecord(record));
  }
  const invalid = packet([join.ref, child]);
  const valid = packet([child]);
  expect(() => load(A.save(invalid))).toThrow(/Join inputs differ/);
  const expected = load(A.save(valid));
  for (const p of [
    load(base),
    resume(base).carrier,
    load(writer.encode()),
    load(A.save(settled)),
  ]) {
    const before = p.encode(),
      revision = p.readOrdinaryTextRange(inline, 0, 0).revision;
    const bad = frozenPacket(base, invalid);
    expect(() => p.receiveSyncMessage(bad.state, bad.bytes)).toThrow(
      /Join inputs differ/,
    );
    expect(p.encode()).toEqual(before);
    expect(p.readOrdinaryTextRange(inline, 0, 0).revision).toBe(revision);
    const good = frozenPacket(base, valid);
    expect(p.receiveSyncMessage(good.state, good.bytes).route).toBe(
      "reconcile",
    );
    expect(p.native.heads()).toEqual(expected.native.heads());
    expect(material(p)).toEqual(material(expected));
    edit(p, "continued");
    expect(material(load(p.encode()))).toEqual(material(p));
  }
});

for (const version of [false, true]) {
  it("reopens after intervening local input " + version, () => {
    const base = version ? f.merged.bytes : f.seed.bytes;
    const p = load(f.merged.bytes),
      e = load(base),
      saved = p.snapshot();
    const token = version ? p.captureHistoricalState() : undefined;
    edit(e, "first", 3);
    expect(send(p, base, e)).toBe("project");
    const prefix = e.encode();
    edit(p, "local", 1);
    const saved2 = p.encode();
    edit(e, "next", 2);
    const wanted = load(union(saved2, e.encode()));
    for (const r of [p, load(saved2), resume(saved2).carrier]) {
      const route = send(r, prefix, e);
      expect(route).toBe("project");
      expect(material(r)).toEqual(material(wanted));
      expect(r.native.heads()).toEqual(wanted.native.heads());
      edit(r, "after");
      const fresh = load(r.encode());
      expect(material(fresh)).toEqual(material(r));
      if (token) expect(fresh.materializeHistoricalState(token)).toEqual(saved);
    }
  });
}

it("refuses a fold of an ancestor with its child before exposing the edit", () => {
  const writer = load(f.middle.bytes);
  const ancestor = load(f.prefix.bytes);
  const parents = [...f.prefix.heads, ...f.middle.heads].sort();
  const seed = JSON.stringify([
    "coedit-settlement-1",
    writer.native.layout,
    parents,
  ]);
  const digest = createHash("sha256").update(seed).digest();
  digest[6] = (digest[6] & 15) | 64;
  digest[8] = (digest[8] & 63) | 128;
  const id = digest
    .subarray(0, 16)
    .toString("hex")
    .replace(/^(.{8})(.{4})(.{4})(.{4})/, "$1-$2-$3-$4-");
  const inputs = [ancestor.view.root, writer.view.root].sort((a, b) =>
    JSON.stringify(a).localeCompare(JSON.stringify(b)),
  );
  const join = commitRecord([
    "coedit-step3-record",
    1,
    id,
    "join",
    ["document"],
    null,
    null,
    null,
    null,
    null,
    [inputs],
  ]);
  writer.view.root = join.ref;
  edit(writer, "child");
  const editChange = A.decodeChange(A.getLastLocalChange(doc(writer)));
  const entries = decodeChangeMessageV1(editChange.message).flatMap(
    (p) => p.entries,
  );
  const root = editChange.ops.find(
    (op) => op.obj === "_root" && op.key === "semanticRoot",
  );
  root.pred.unshift(A.getObjectId(doc(ancestor).semanticRoot));
  const bytes = A.encodeChange({
    ...editChange,
    deps: parents,
    message: encodeChangeMessageV1(prepareRecordPacksV1([...entries, join])),
  });
  const [invalid] = A.applyChanges(A.load(f.middle.bytes), [bytes]);
  expect(() => load(A.save(invalid))).toThrow(/Folded join differs/);
  const receiver = load(f.middle.bytes);
  const before = receiver.encode();
  const rev = receiver.readOrdinaryTextRange(inline, 0, 0).revision;
  const packet = frozenPacket(f.middle.bytes, invalid);
  expect(() => receiver.receiveSyncMessage(packet.state, packet.bytes)).toThrow(
    /Folded join differs/,
  );
  expect(receiver.encode()).toEqual(before);
  expect(receiver.readOrdinaryTextRange(inline, 0, 0).revision).toBe(rev);
  edit(receiver, "continued");
  expect(material(load(receiver.encode()))).toEqual(material(receiver));
});
