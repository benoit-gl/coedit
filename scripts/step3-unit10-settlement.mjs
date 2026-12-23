// Opt-in diagnostic. Run once per isolated change-message export.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import * as A from "@automerge/automerge";
import { createServer } from "vite";
import { frozenPacket } from "../qualification/step3/comparison/unit10Sync.mjs";
import {
  inline,
  makeFixture,
  material,
  sha,
} from "./step3-unit10-recovery-fixture.mjs";

const emit = (row) => console.log(JSON.stringify(row));
const server = await createServer({
  configFile: false,
  appType: "custom",
  logLevel: "error",
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, hmr: false, ws: false },
});
const directory = "qualification/step3/immutableRuns/";
const at = (file) => server.ssrLoadModule("/" + directory + file + ".ts");
const compare = (a, b) => a.localeCompare(b);
const revision = (p) => p.readOrdinaryTextRange(inline, 0, 0).revision;
const doc = (p) => p.native.document;

function insert(p, who, id, offset, text) {
  p.applyOrdinaryChange(
    {
      context: { actorId: who, effectId: id },
      payloads: [
        {
          kind: "insert-text",
          inlineContentId: inline,
          offset,
          text,
          origin: { kind: "human", id: who },
        },
      ],
    },
    revision(p),
  );
}

// Include outbound work and acknowledgements, not just the first arrival.
// Wrap the installed bindings only for the duration of a synchronous probe.
function observe(p, run, inject = false) {
  const backend = Object.getPrototypeOf(A.getBackend(doc(p)));
  const original = new Map();
  const work = {};
  try {
    for (const name of [
      "fork",
      "materialize",
      "receiveSyncMessage",
      "generateSyncMessage",
      "getChangesMeta",
      "getDecodedChangeByHash",
      "getChanges",
      "save",
      "applyChanges",
    ]) {
      const d = Object.getOwnPropertyDescriptor(backend, name);
      assert.equal(typeof d?.value, "function", name);
      original.set(name, d);
      Object.defineProperty(backend, name, {
        ...d,
        value: function (...args) {
          work[name] = (work[name] ?? 0) + 1;
          const result = d.value.apply(this, args);
          if (name === "getChanges") {
            work.returnedChanges = (work.returnedChanges ?? 0) + result.length;
            work.returnedBytes =
              (work.returnedBytes ?? 0) +
              result.reduce((n, b) => n + b.length, 0);
          }
          if (name === "generateSyncMessage") {
            (work.advertisedDocumentSizes ??= []).push(this.stats().numChanges);
          }
          if (inject && name === "receiveSyncMessage")
            throw Error("injected after native receipt");
          return result;
        },
      });
    }
    run();
    assert.ok(work.receiveSyncMessage, "empty native probe");
    return work;
  } finally {
    for (const [name, d] of original) Object.defineProperty(backend, name, d);
  }
}

function exchange(peers, states, round) {
  const routes = [];
  const work = observe(peers[0], () => {
    for (let step = 0; step < 16; step++) {
      // Freeze both directions before either side receives the other's work.
      const messages = peers.map((p, i) => {
        const [next, bytes] = p.native.generateSyncMessage(states[i]);
        states[i] = next;
        return bytes;
      });
      if (!messages.some(Boolean)) return;
      const pair = [];
      for (const [i, bytes] of messages.entries()) {
        if (!bytes) continue;
        const j = 1 - i;
        const result = peers[j].receiveSyncMessage(states[j], bytes);
        states[j] = result.state;
        pair.push([j, result.route]);
      }
      routes.push(pair);
    }
    throw Error("link did not reach idle");
  });
  emit({
    kind: "exchange",
    round,
    routes,
    work,
    sameHeads: isDeepStrictEqual(
      peers[0].native.heads(),
      peers[1].native.heads(),
    ),
    stats: peers.map((p) => A.stats(doc(p))),
    bytes: peers.map((p) => p.encode().length),
  });
}

function exercise(factory, seed) {
  const peers = [factory().load(seed), factory().load(seed)];
  const writers = peers.map((p) => A.getActorId(doc(p)));
  let states = peers.map(() => A.initSyncState());
  exchange(peers, states, 0);
  const expected = ["alice/seed"];
  for (let round = 1; round <= 8; round++) {
    const prefix = "x".repeat(round);
    for (const [i, p] of peers.entries()) {
      const who = i ? "right" : "left";
      insert(
        p,
        who,
        String(round),
        i ? material(p).ordinary.length : 0,
        i ? "y" : "x",
      );
      expected.push(who + "/" + round);
    }
    exchange(peers, states, round);
    for (const [i, p] of peers.entries()) {
      assert.equal(A.getActorId(doc(p)), writers[i]);
      assert.equal(A.getHeads(doc(p)).length, 1);
      const actual = material(p);
      assert.equal(actual.ordinary, prefix + "blue green" + "y".repeat(round));
      assert.deepEqual(actual.effects, [...expected].sort());
      assert.deepEqual(
        actual.payloads[0][4].map((row) => row[2]),
        [
          ...Array(round).fill("left"),
          ...Array(10).fill("seed"),
          ...Array(round).fill("right"),
        ],
      );
      assert.deepEqual(actual, material(factory().load(p.encode())));
    }
  }
  const reopened = peers.map((p) => factory().load(p.encode()));
  const counts = reopened.map((p) => A.stats(doc(p)).numChanges);
  states = reopened.map(() => A.initSyncState());
  exchange(reopened, states, "reopen");
  assert.deepEqual(
    reopened.map((p) => A.stats(doc(p)).numChanges),
    counts,
  );
  const saved = reopened[0].snapshot();
  const token = reopened[0].captureHistoricalState();
  insert(reopened[0], "left", "resume", 0, "!");
  exchange(reopened, states, "resume");
  for (const p of reopened) {
    const cold = factory().load(p.encode());
    assert.deepEqual(material(cold), material(reopened[0]));
    assert.deepEqual(cold.materializeHistoricalState(token), saved);
  }
}

// Repeated edits from just one side can leave a growing chain of
// unadvertised joins on the other. Finally make that side edit again.
function asymmetric(factory, seed) {
  const peers = [factory().load(seed), factory().load(seed)];
  const states = peers.map(() => A.initSyncState());
  exchange(peers, states, "asymmetric-open");
  insert(peers[0], "left", "first", 0, "L");
  insert(peers[1], "right", "first", 10, "R");
  exchange(peers, states, "diverge");
  const expected = ["alice/seed", "left/first", "right/first"];
  for (let i = 1; i <= 16; i++) {
    insert(peers[0], "left", String(i), 0, "x");
    expected.push("left/" + i);
    exchange(peers, states, "left-" + i);
    for (const p of peers) {
      const actual = material(p);
      assert.equal(actual.ordinary, "x".repeat(i) + "Lblue greenR");
      assert.deepEqual(actual.effects, [...expected].sort());
      assert.deepEqual(actual, material(factory().load(p.encode())));
    }
  }
  insert(peers[1], "right", "return", 0, "!");
  exchange(peers, states, "right-return");
  expected.push("right/return");
  for (const p of peers) {
    assert.equal(material(p).ordinary, "!" + "x".repeat(16) + "Lblue greenR");
    assert.deepEqual(material(p).effects, [...expected].sort());
    assert.deepEqual(material(p), material(factory().load(p.encode())));
  }
  assert.deepEqual(material(peers[0]), material(peers[1]));
}

// A reused actor scoped to a pair of writers can still race. One side
// sees the first edit while the other has already written the second.
function sharedActor() {
  const seed = A.from({ a: 0, b: 0 }, { actor: "11" });
  const a1 = A.change(A.clone(seed, { actor: "aa" }), (d) => {
    d.a = 1;
  });
  const first = A.clone(a1);
  const a2 = A.change(a1, (d) => {
    d.a = 2;
  });
  const b1 = A.change(A.clone(seed, { actor: "bb" }), (d) => {
    d.b = 1;
  });
  function settle(a, actor) {
    const merged = A.merge(A.clone(a), A.clone(b1));
    assert.equal(A.getHeads(merged).length, 2);
    return A.emptyChange(A.clone(merged, { actor }), { time: 0 });
  }
  const early = settle(first, "ff"),
    late = settle(a2, "ff");
  const control = settle(a2, "ee");
  const heads = [...A.getHeads(early), ...A.getHeads(control)];
  assert.ok(A.hasHeads(A.merge(A.clone(early), A.clone(control)), heads));
  assert.throws(
    () => A.merge(A.clone(early), A.clone(late)),
    (error) => {
      emit({
        kind: "shared-actor",
        distinctActorsMerged: true,
        error: error.message,
      });
      return /duplicate seq 1 found for actor ff/.test(error.message);
    },
  );
}

function failures(factory, f) {
  const mismatches = [];
  for (const kind of ["invalid-message", "invalid-command", "after-native"]) {
    const p = factory().load(f.seed.bytes);
    insert(p, "left", "private", 0, "L");
    const saved = p.snapshot();
    const token = p.captureHistoricalState();
    const author = factory().load(f.seed.bytes);
    insert(author, "right", "peer", 0, "R");
    const good = frozenPacket(f.seed.bytes, doc(author));
    p.receiveSyncMessage(good.state, good.bytes);
    insert(p, "left", "continue", 0, "!");
    const old = revision(p),
      bytes = p.encode(),
      heads = p.native.heads(),
      writer = A.getActorId(doc(p)),
      hashes = A.getAllChanges(doc(p)).map(sha);
    insert(author, "right", "next", 0, "N");
    const packet = frozenPacket(
      f.seed.bytes,
      kind === "invalid-command" ? A.load(f.bad.bytes) : doc(author),
    );
    let error;
    const work = observe(
      p,
      () => {
        try {
          p.receiveSyncMessage(
            packet.state,
            kind === "invalid-message"
              ? packet.bytes.slice(0, 1)
              : packet.bytes,
          );
        } catch (e) {
          error = e;
        }
      },
      kind === "after-native",
    );
    assert.ok(error, "accepted invalid receipt");
    if (kind === "invalid-command")
      assert.match(error.message, /Authored run differs/);
    if (kind === "after-native")
      assert.match(error.message, /injected after native receipt/);
    const sameBytes = isDeepStrictEqual(p.encode(), bytes);
    const stable = revision(p) === old;
    const after = A.getAllChanges(doc(p)).map(sha);
    const sameOrder = isDeepStrictEqual(hashes, after);
    assert.deepEqual([...after].sort(), [...hashes].sort());
    assert.equal(A.getActorId(doc(p)), writer);
    assert.deepEqual(p.native.heads(), heads);
    assert.deepEqual(material(p), material(factory().load(bytes)));
    insert(p, "left", "retry", 0, "+");
    const cold = factory().load(p.encode());
    assert.deepEqual(material(cold), material(p));
    assert.deepEqual(cold.materializeHistoricalState(token), saved);
    emit({
      kind: "rejected",
      failure: kind,
      error: error.message,
      work,
      sameBytes,
      sameOrder,
      stable,
      continued: true,
    });
    if (!sameBytes || !stable) mismatches.push(kind);
  }
  assert.deepEqual(mismatches, [], "rejection changed bytes or revision");
}

try {
  const { createAutomergeImmutableRunCarrierFactory: make } =
    await at("automergeCarrier");
  const { AutomergeImmutableRunDocument: Native } = await at("nativeDocument");
  const { commitRecordV1: commitRecord } = await at("record");
  const factory = (openActor) =>
    make(
      { encode: (x) => x, decode: (x) => x },
      { compare, comparePrimary: compare },
      { openActor, purePositionDecoder: true, paragraphRoutingVersion: 3 },
    );
  const f = makeFixture({ factory, Native, commitRecord });
  const layout = factory().load(f.seed.bytes).native.layout;
  assert.equal(layout, "step3-immutable-runs-change-message-v1");
  emit({
    kind: "source",
    layout,
    node: process.version,
    sha256: Object.fromEntries(
      ["nativeDocument", "automergeCarrier"].map((file) => [
        file,
        sha(readFileSync(directory + file + ".ts")),
      ]),
    ),
  });
  for (const [probe, run] of [
    ["shared-actor", sharedActor],
    ["rollback", () => failures(factory, f)],
    ["bilateral", () => exercise(factory, f.seed.bytes)],
    ["asymmetric", () => asymmetric(factory, f.seed.bytes)],
  ]) {
    try {
      run();
      emit({ kind: "result", probe, status: "pass" });
    } catch (e) {
      emit({
        kind: "result",
        probe,
        status: "fail",
        detail: e.message.slice(0, 500),
      });
      process.exitCode = 1;
    }
  }
} finally {
  await server.close();
}
