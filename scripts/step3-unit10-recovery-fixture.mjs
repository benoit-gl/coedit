import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { isDeepStrictEqual as same } from "node:util";
import * as A from "@automerge/automerge";

const root = "ef000000-0000-4000-8000-000000000001";
const block = "ef000000-0000-4000-8000-000000000002";
export const inline = "ef000000-0000-4000-8000-000000000003";
const actors = { alice: "11".repeat(16), bob: "22".repeat(16) };
export const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const sorted = (rows) => [...rows].sort(([a], [b]) => a.localeCompare(b));
export const heads = (bytes) => A.getHeads(A.load(bytes)).sort();

function wanted(text, effects) {
  return {
    root,
    blocks: [
      [root, true],
      [block, true],
    ],
    placements: [[block, { position: "a", depth: 1 }]],
    owners: [[inline, block]],
    payloads: [
      [
        inline,
        "text",
        "text/plain",
        text,
        [...text].map((ch) => [
          ch,
          "human",
          { A: "alice", "?": "alice", "~": "alice", "+": "alice", "!": "bob" }[
            ch
          ] ?? "seed",
        ]),
      ],
    ],
    effects: [...effects].sort(),
    ordinary: text,
  };
}

export function material(carrier) {
  const s = carrier.snapshot();
  const read = carrier.readOrdinaryTextRange(inline, 0, 0);
  return {
    root: s.rootId,
    blocks: sorted(s.blockLiveness),
    placements: sorted(s.placements),
    owners: sorted(s.inlineContentOwners),
    payloads: sorted(s.payloads).map(([id, p]) => [
      id,
      p.kind,
      p.mediaType,
      p.text,
      p.spans.flatMap(({ text, origin }) =>
        [...text].map((ch) => [ch, origin.kind, origin.id]),
      ),
    ]),
    effects: [...carrier.effects().values()]
      .map((e) => e.actorId + "/" + e.effectId)
      .sort(),
    ordinary: carrier
      .readOrdinaryTextRange(inline, 0, read.length)
      .spans.map((s) => s.text)
      .join(""),
  };
}

function insert(
  peer,
  actorId,
  effectId,
  offset,
  text,
  revision = peer.readOrdinaryTextRange(inline, 0, 0).revision,
) {
  peer.applyOrdinaryChange(
    {
      context: { actorId, effectId },
      payloads: [
        {
          kind: "insert-text",
          inlineContentId: inline,
          offset,
          text,
          origin: { kind: "human", id: actorId },
        },
      ],
    },
    revision,
  );
}

// Use the first writable receipt after all original Versions have been checked. The
// probe's successor is private to this open, and must remain visible after saving it.
export function checkWritable(factory, peer, tip, receipt) {
  const text = tip.expected.ordinary;
  assert.equal(receipt.length, text.length);
  assert.ok(
    receipt.revision != null,
    "open did not provide a writable revision",
  );
  assert.doesNotThrow(
    () =>
      insert(
        peer,
        "alice",
        "writable-probe",
        text.length,
        "+",
        receipt.revision,
      ),
    "the published ordinary revision must accept its first insertion",
  );
  const expected = wanted(text + "+", [
    ...tip.expected.effects,
    "alice/writable-probe",
  ]);
  assert.deepEqual(
    material(peer),
    expected,
    "first ordinary write after recovery",
  );
  const encoded = peer.encode();
  const doc = A.load(encoded);
  const nextHeads = A.getHeads(doc);
  assert.equal(nextHeads.length, 1);
  assert.deepEqual(
    A.inspectChange(doc, nextHeads[0]).deps.sort(),
    tip.heads,
    "write used the recovered frontier",
  );
  const reopened = factory().load(encoded);
  assert.deepEqual(heads(reopened.encode()), nextHeads);
  assert.deepEqual(
    material(reopened),
    expected,
    "saved probe after cold reopen",
  );
  return {
    before: tip.heads,
    after: nextHeads,
    text: expected.ordinary,
    effects: expected.effects,
    savedSha256: sha(encoded),
  };
}

function point(name, peer, text, effects) {
  const bytes = peer.encode();
  const expected = wanted(text, effects);
  assert.deepEqual(material(peer), expected, name);
  return { name, bytes, heads: heads(bytes), expected };
}

// The only semantic change is the claimed insertion offset. Recommit its payload-effect
// evidence and manifest so the packet reaches ordinary Coedit validation at the old fork.
function changeOffset({ Native, commitRecord }, seed, bob, laterProof) {
  const entries = Native.load(bob.bytes).activate().entries;
  const member = (kind) =>
    entries.find(
      (e) => e.record[3] === kind && same(e.record[7], ["bob", "offline"]),
    );
  const evidence = member("payload-effect-v2");
  const manifest = member("manifest");
  const run = member("run");
  const laterRun = Native.load(laterProof.encode())
    .activate()
    .entries.find(
      (e) => e.record[3] === "run" && same(e.record[7], ["bob", "offline"]),
    );
  assert.deepEqual(
    laterRun.record[10][0],
    run.record[10][0],
    "later offset 8 and original offset 7 select the same source anchor",
  );
  const tuple = globalThis.structuredClone(evidence.record);
  const ops = JSON.parse(tuple[10][2]);
  assert.equal(ops.length, 1);
  assert.equal(ops[0].offset, 7);
  ops[0].offset = 8;
  tuple[10][2] = JSON.stringify(ops);
  const changed = commitRecord(tuple);
  const next = globalThis.structuredClone(manifest.record);
  assert.deepEqual(next[10][4], evidence.ref);
  next[10][4] = changed.ref;
  for (const row of next[10][5])
    row[2] = row[2].map((ref) => (same(ref, evidence.ref) ? changed.ref : ref));
  const nextManifest = commitRecord(next);
  const native = Native.load(seed.bytes, actors.bob);
  native.publish({
    entries: entries
      .filter((e) => e.record[8] === manifest.ref[0])
      .map((e) =>
        e === evidence ? changed : e === manifest ? nextManifest : e,
      ),
    manifest: nextManifest,
    nativeDelta: { structural: next[10][6], descriptors: next[10][7] },
    cacheReplay: { assertCurrent() {}, commit() {} },
  });
  return { bytes: native.encode(), anchor: run.record[10][0] };
}

export function makeFixture({ factory, Native, commitRecord }) {
  const fresh = factory().create(root);
  fresh.applyChange({
    context: { actorId: "alice", effectId: "seed" },
    placements: [{ blockId: block, placement: { position: "a", depth: 1 } }],
    inlineContents: [{ blockId: block, inlineContentId: inline }],
    payloads: [
      {
        kind: "replace-text",
        inlineContentId: inline,
        mediaType: "text/plain",
        text: "blue green",
        origin: { kind: "human", id: "seed" },
      },
    ],
  });
  const seed = point("common seed", fresh, "blue green", ["alice/seed"]);
  const alice = factory(actors.alice).load(seed.bytes);
  insert(alice, "alice", "prefix", 0, "A");
  const prefix = point("Alice checkpoint", alice, "Ablue green", [
    ...seed.expected.effects,
    "alice/prefix",
  ]);
  insert(alice, "alice", "middle", 8, "?");
  const middle = point("linear edit", alice, "Ablue gr?een", [
    ...prefix.expected.effects,
    "alice/middle",
  ]);
  insert(alice, "alice", "end", 12, "~");
  const end = point("linear tip", alice, "Ablue gr?een~", [
    ...middle.expected.effects,
    "alice/end",
  ]);

  const offline = factory(actors.bob).load(seed.bytes);
  insert(offline, "bob", "offline", 7, "!");
  const bob = point("Bob old fork", offline, "blue gr!een", [
    ...seed.expected.effects,
    "bob/offline",
  ]);
  const checkpointPeer = factory(actors.alice).load(prefix.bytes);
  checkpointPeer.mergeEncoded(bob.bytes);
  const merged = point("merged tip", checkpointPeer, "Ablue gr!een", [
    ...prefix.expected.effects,
    "bob/offline",
  ]);
  const laterProof = factory(actors.bob).load(prefix.bytes);
  insert(laterProof, "bob", "offline", 8, "!");
  assert.deepEqual(
    material(laterProof),
    merged.expected,
    "positive control at receiver's later gap",
  );
  const bad = changeOffset({ Native, commitRecord }, seed, bob, laterProof);
  const malformed = A.save(A.merge(A.load(prefix.bytes), A.load(bad.bytes)));
  for (const bytes of [bad.bytes, bob.bytes]) {
    const doc = A.load(bytes);
    const change = A.inspectChange(doc, A.getHeads(doc)[0]);
    assert.deepEqual(change.deps, seed.heads);
    assert.equal(change.actor, actors.bob);
  }
  return { seed, prefix, middle, end, bob, merged, malformed, bad, actors };
}
