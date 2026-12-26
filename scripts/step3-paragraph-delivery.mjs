import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { cpus, platform, release } from "node:os";
import * as A from "@automerge/automerge";
import { createServer } from "vite";
import { projectParagraphDelivery } from "./step3-paragraph-projection.mjs";

const sha = (data) => createHash("sha256").update(data).digest("hex");
const write = (row) => process.stdout.write(JSON.stringify(row) + "\n");
const id = (n) => "ec000000-0000-4000-8000-" + String(n).padStart(12, "0");
const [root, lb, rb, li, ri] = [1, 2, 3, 4, 5].map(id);
const left = { blockId: lb, inlineContentId: li };
const right = { blockId: rb, inlineContentId: ri };
const seed = { kind: "human", id: "seed" };
const bob = { kind: "human", id: "bob" };
const actors = [
  "00000000000000000000000000000001",
  "fffffffffffffffffffffffffffffffe",
];
const context = (effectId) => ({ actorId: "alice", effectId });
const destination = (scope, text) => ({
  ...scope,
  mediaType: "text/plain",
  spans: [{ text, origin: seed }],
});
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const ordering = { compare: cmp, comparePrimary: cmp };

// Each distinct material value is printed in full once. Rows reference these values for each observation.
const materials = new Map();
function materialId(value) {
  const key = JSON.stringify(value);
  if (!materials.has(key)) {
    const index = materials.size;
    materials.set(key, index);
    write({ kind: "material", index, value });
  }
  return materials.get(key);
}

const server = await createServer({
  root: process.cwd(),
  configFile: false,
  server: { middlewareMode: true, hmr: false },
  optimizeDeps: { noDiscovery: true, include: [] },
  logLevel: "silent",
});
async function run() {
  const splitContinuation = process.argv[2] === "--writable-split";
  const versioned =
    splitContinuation || process.argv[2] === "--versioned-continuation";
  const writable = versioned || process.argv[2] === "--writable-continuation";
  const allBytes = versioned && process.argv[3] === "--all-bytes";
  if (process.argv.length !== (allBytes ? 4 : writable ? 3 : 2))
    throw new Error(
      "Usage: node scripts/step3-paragraph-delivery.mjs [--writable-continuation | --versioned-continuation | --writable-split] [--all-bytes]",
    );
  const {
    createAutomergeImmutableRunCarrierFactory: make,
    applyAutomergeImmutableRunFixtureTransitionV1: transition,
  } = await server.ssrLoadModule(
    "/qualification/step3/immutableRuns/automergeCarrier.ts",
  );
  const { AutomergeImmutableRunDocument } = await server.ssrLoadModule(
    "/qualification/step3/immutableRuns/nativeDocument.ts",
  );
  const { projectStructuralSnapshot } = await server.ssrLoadModule(
    "/src/carrier/structuralCarrier.ts",
  );
  const factory = (openActor) =>
    make({ encode: (x) => x, decode: (x) => x }, ordering, {
      purePositionDecoder: true,
      openActor,
      paragraphRoutingVersion: versioned ? 3 : 1,
      nativeRecordBytes: allBytes ? "all" : false,
    });

  function describe(snapshot, effects) {
    const entries = [];
    for (const [blockId, live] of snapshot.blockLiveness)
      if (live)
        entries.push({ blockId, placement: snapshot.placements.get(blockId) });
    const blocks = projectStructuralSnapshot(
      { rootId: snapshot.rootId, entries },
      ordering,
    ).map(({ blockId, parentId }) => [blockId, parentId ?? null]);
    const payloads = [...snapshot.payloads]
      .map(([inlineId, p]) => [
        inlineId,
        p.mediaType,
        p.text,
        p.spans.map((s) => [s.text, s.origin.kind, s.origin.id]),
      ])
      .sort(([a], [b]) => cmp(a, b));
    return {
      blocks,
      rightLive: snapshot.blockLiveness.get(rb) ?? null,
      placements: [...snapshot.placements]
        .map(([block, pos]) => [block, pos.depth, pos.position])
        .sort(([a], [b]) => cmp(a, b)),
      owners: [...snapshot.inlineContentOwners].sort(([a], [b]) => cmp(a, b)),
      payloads,
      effects,
    };
  }

  // Build expectations from the fixture inputs, independently of the observed carrier.
  function expected(texts, effects, rightLive) {
    const scopes = [left, right].slice(0, texts.length);
    return {
      blocks: [[root, null], ...scopes.map((scope) => [scope.blockId, root])],
      rightLive,
      placements: scopes.map((scope, i) => [scope.blockId, 1, ["a", "b"][i]]),
      owners: scopes.map((scope) => [scope.inlineContentId, scope.blockId]),
      payloads: texts.map((text, i) => [
        scopes[i].inlineContentId,
        "text/plain",
        text,
        text
          .split(/([!?])/)
          .filter(Boolean)
          .map((part) => [
            part,
            "human",
            { "!": "bob", "?": "alice" }[part] ?? "seed",
          ]),
      ]),
      effects: [...effects].sort(),
    };
  }

  function read(carrier, bytes) {
    const effects = [...carrier.effects().values()]
      .map((v) => v.actorId + "/" + v.effectId)
      .sort();
    const native = carrier.snapshot();
    const activation = AutomergeImmutableRunDocument.load(bytes).activate();
    return {
      native: describe(native, effects),
      candidate: describe(
        projectParagraphDelivery(activation, native),
        effects,
      ),
    };
  }

  function compare(row, label, carrier, bytes, want) {
    const { native, candidate } = read(carrier, bytes);
    row[label] = {
      expected: materialId(want),
      native: materialId(native),
      candidate: materialId(candidate),
    };
    if (row[label].expected !== row[label].candidate)
      write({ kind: "failure", label, row });
    assert.deepEqual(candidate, want, label);
  }

  function split(carrier) {
    transition(carrier, {
      kind: "split",
      sources: [left],
      destinations: [destination(left, "blue "), destination(right, "green")],
      placements: [{ blockId: rb, placement: { depth: 1, position: "b" } }],
      context: context("split"),
    });
  }
  function join(carrier, retireBlock = true) {
    transition(carrier, {
      kind: "merge",
      sources: [left, right],
      destinations: [destination(left, "blue green")],
      deleteBlockIds: retireBlock ? [rb] : [],
      context: context("join"),
    });
  }
  function insert(carrier, scope, offset) {
    const { revision } = carrier.readOrdinaryTextRange(
      scope.inlineContentId,
      0,
      0,
    );
    carrier.applyOrdinaryChange(
      {
        context: { actorId: "bob", effectId: "offline-insert" },
        payloads: [
          {
            kind: "insert-text",
            inlineContentId: scope.inlineContentId,
            offset,
            text: "!",
            origin: bob,
          },
        ],
      },
      revision,
    );
  }

  function frontier(bytes) {
    const doc = A.load(bytes);
    const heads = A.getHeads(doc);
    return {
      heads,
      sha256: sha(bytes),
      writer: A.inspectChange(doc, heads[0]).actor,
    };
  }
  function historical(merged, heads) {
    const view = A.clone(A.view(A.load(merged), heads));
    const bytes = A.save(view);
    assert.deepEqual(A.getHeads(A.load(bytes)), heads, "retained frontier");
    return bytes;
  }
  const sourceFiles = [
    "scripts/step3-paragraph-delivery.mjs",
    "scripts/step3-paragraph-projection.mjs",
    "qualification/step3/immutableRuns/automergeCarrier.ts",
    "qualification/step3/immutableRuns/nativeDocument.ts",
    "qualification/step3/immutableRuns/commands.ts",
    "qualification/step3/immutableRuns/protocol.ts",
    "pnpm-lock.yaml",
  ];
  if (writable) sourceFiles.push("scripts/step3-paragraph-continuation.mjs");
  if (splitContinuation)
    sourceFiles.push("scripts/step3-paragraph-split-continuation.mjs");
  else if (versioned) sourceFiles.push("scripts/step3-paragraph-control.mjs");
  if (versioned)
    sourceFiles.push(
      "qualification/step3/immutableRuns/record.ts",
      "qualification/step3/immutableRuns/joinRoute.ts",
      "qualification/step3/immutableRuns/sourceIndex.ts",
      "qualification/step3/immutableRuns/changeMessageRecords.ts",
      "qualification/step3/immutableRuns/packedRecordStore.ts",
    );
  const archive =
    "qualification/step3/comparison/evidence/immutable-runs/writable-open/raw/followup/probe-paragraph-lineage.jsonl";
  const controlHash = sha(readFileSync(archive));
  assert.equal(
    controlHash,
    "a4051aa94ef99cba64b63f4405f97fa4820704264490c1a6e0ce3d0fb35d2e74",
  );
  write({
    kind: "profile",
    planRevision: versioned
      ? "f1eb2df017a4dc7169942f084789e1d7f7e89d06"
      : "89cef45244cd3e6d721b059ee6c5e55984d59a29",
    controlHash,
    node: process.version,
    automerge: JSON.parse(
      readFileSync("node_modules/@automerge/automerge/package.json"),
    ).version,
    platform: platform(),
    release: release(),
    cpu: cpus()[0].model,
    sourceSha256: Object.fromEntries(
      sourceFiles.map((f) => [f, sha(readFileSync(f))]),
    ),
  });

  const initial = factory().create(root);
  initial.applyChange({
    context: context("seed"),
    placements: [{ blockId: lb, placement: { depth: 1, position: "a" } }],
    inlineContents: [left],
    payloads: [
      {
        kind: "replace-text",
        inlineContentId: li,
        text: "blue green",
        origin: seed,
        mediaType: "text/plain",
      },
    ],
  });
  const single = initial.encode();
  const seedDocument = AutomergeImmutableRunDocument.load(single);
  const seedActivation = seedDocument.activate();
  const genesis = seedActivation.protocol.closure(
    seedActivation.protocol.genesisRoot,
  )[0];
  const settings = genesis.record[10][2];
  assert.equal(settings[1], versioned ? 3 : 1);
  write({ kind: "carrier", layout: seedDocument.layout, settings });
  if (splitContinuation) {
    const { runWritableSplit } =
      await import("./step3-paragraph-split-continuation.mjs");
    const passed = runWritableSplit({
      activate: (bytes) => AutomergeImmutableRunDocument.load(bytes).activate(),
      factory,
      single,
      split,
      insert,
      left,
      right,
      actors,
      describe,
      expected,
      frontier,
      historical,
      materialId,
      write,
    });
    if (!passed) process.exitCode = 2;
    return;
  }
  const divided = factory().load(single);
  split(divided);
  const pair = divided.encode();
  if (writable) {
    const { runWritableContinuation } =
      await import("./step3-paragraph-continuation.mjs");
    let rejectionControl;
    if (versioned) {
      const { commitRecordV1 } = await server.ssrLoadModule(
        "/qualification/step3/immutableRuns/record.ts",
      );
      const { checkWrongPosition } =
        await import("./step3-paragraph-control.mjs");
      rejectionControl = (input) =>
        checkWrongPosition(input, {
          factory,
          loadNative: (bytes) => AutomergeImmutableRunDocument.load(bytes),
          commitRecord: commitRecordV1,
          frontier,
        });
    }
    const passed = runWritableContinuation({
      versioned,
      rejectionControl,
      factory,
      pair,
      join,
      insert,
      left,
      right,
      actors,
      describe,
      expected,
      frontier,
      historical,
      activate: (bytes) => AutomergeImmutableRunDocument.load(bytes).activate(),
      materialId,
      write,
    });
    if (!passed) process.exitCode = 2;
    if (versioned) {
      const deleted = factory(actors[0]).load(pair);
      const independent = factory(actors[0]).load(pair);
      const offline = factory(actors[1]).load(pair);
      deleted.applyChange({ context: context("delete"), deleteBlockIds: [rb] });
      join(independent, false);
      insert(offline, right, 2);
      deleted.mergeEncoded(offline.encode());
      independent.mergeEncoded(offline.encode());
      const independentWant = expected(
        ["blue gr!een"],
        ["alice/seed", "alice/split", "alice/join", "bob/offline-insert"],
        true,
      );
      independentWant.blocks.push([rb, root]);
      independentWant.placements.push([rb, 1, "b"]);
      for (const [name, carrier, want] of [
        [
          "plain-delete",
          deleted,
          expected(
            ["blue ", "gr!een"],
            ["alice/seed", "alice/split", "alice/delete", "bob/offline-insert"],
            true,
          ),
        ],
        ["independent-block-token", independent, independentWant],
      ]) {
        const reopened = factory().load(carrier.encode());
        const effects = [...reopened.effects().values()]
          .map((e) => e.actorId + "/" + e.effectId)
          .sort();
        assert.deepEqual(describe(reopened.snapshot(), effects), want, name);
        write({ kind: "liveness-control", name, material: materialId(want) });
      }
      write({ kind: "versioned-complete", passed });
    }
    return;
  }

  for (const op of ["split", "join", "delete"]) {
    const isSplit = op === "split";
    const base = isSplit ? single : pair;
    const baseEffects = isSplit
      ? ["alice/seed"]
      : ["alice/seed", "alice/split"];
    const alEffects = [...baseEffects, "alice/" + op];
    const boEffects = [...baseEffects, "bob/offline-insert"];
    const baseWant = expected(
      isSplit ? ["blue green"] : ["blue ", "green"],
      baseEffects,
      isSplit ? null : true,
    );
    const alWant = expected(
      isSplit ? ["blue ", "green"] : op === "join" ? ["blue green"] : ["blue "],
      alEffects,
      isSplit,
    );
    const boWant = expected(
      isSplit ? ["blue gr!een"] : ["blue ", "gr!een"],
      boEffects,
      isSplit ? null : true,
    );
    const mergedWant = expected(
      op === "join" ? ["blue gr!een"] : ["blue ", "gr!een"],
      [...alEffects, "bob/offline-insert"],
      op !== "join",
    );

    for (const [aliceActor, bobActor] of [actors, [...actors].reverse()]) {
      const alice = factory(aliceActor).load(base),
        peer = factory(bobActor).load(base);
      if (isSplit) split(alice);
      else if (op === "join") join(alice);
      else
        alice.applyChange({ context: context("delete"), deleteBlockIds: [rb] });
      insert(peer, isSplit ? left : right, isSplit ? 7 : 2);
      const aliceBytes = alice.encode(),
        bobBytes = peer.encode();
      const frontiers = {
        base: frontier(base),
        alice: frontier(aliceBytes),
        bob: frontier(bobBytes),
      };
      assert.equal(frontiers.alice.writer, aliceActor);
      assert.equal(frontiers.bob.writer, bobActor);
      for (const [direction, receiver, incoming] of [
        ["alice-receives", alice, bobBytes],
        ["bob-receives", peer, aliceBytes],
      ]) {
        const row = {
          kind: "case",
          op,
          direction,
          aliceActor,
          bobActor,
          frontiers,
        };
        for (const [name, bytes, want] of [
          ["base", base, baseWant],
          ["alice", aliceBytes, alWant],
          ["bob", bobBytes, boWant],
        ])
          compare(row, name, factory().load(bytes), bytes, want);
        receiver.mergeEncoded(incoming);
        const merged = receiver.encode();
        const mergedFrontier = frontier(merged);
        row.mergedFrontier = mergedFrontier;
        for (const phase of ["exchange", "duplicate", "reopened"]) {
          if (phase === "duplicate") receiver.mergeEncoded(incoming);
          const current =
            phase === "reopened" ? factory().load(receiver.encode()) : receiver;
          const bytes = current.encode();
          const observed = { sha256: sha(bytes) };
          compare(observed, "tip", current, bytes, mergedWant);
          for (const [key, point, want] of [
            ["base", frontiers.base, baseWant],
            ["alice", frontiers.alice, alWant],
            ["bob", frontiers.bob, boWant],
            ["merged", mergedFrontier, mergedWant],
          ]) {
            const extracted = historical(bytes, point.heads);
            compare(observed, key, factory().load(extracted), extracted, want);
          }
          row[phase] = observed;
        }
        write(row);
      }
    }
  }
  // Retiring only the InlineContent must leave an independently live, empty Block visible.
  const payloadOnly = factory(actors[0]).load(pair);
  const offline = factory(actors[1]).load(pair);
  join(payloadOnly, false);
  insert(offline, right, 2);
  payloadOnly.mergeEncoded(offline.encode());
  const stillPlaced = expected(
    ["blue gr!een"],
    ["alice/seed", "alice/split", "alice/join", "bob/offline-insert"],
    true,
  );
  stillPlaced.blocks.push([rb, root]);
  stillPlaced.placements.push([rb, 1, "b"]);
  const control = { kind: "control", name: "join-without-block-retirement" };
  compare(control, "tip", payloadOnly, payloadOnly.encode(), stillPlaced);
  write(control);

  const boundary = factory(actors[0]).load(single);
  const atCut = factory(actors[1]).load(single);
  split(boundary);
  insert(atCut, left, 5);
  boundary.mergeEncoded(atCut.encode());
  assert.throws(
    () => read(boundary, boundary.encode()),
    /gap crosses a paragraph boundary/,
  );
  write({
    kind: "control",
    name: "exact-split-boundary",
    result: "unsupported",
  });
  write({ kind: "complete", split: 4, join: 4, plainDeleteControls: 4 });
}

try {
  await run();
} finally {
  await server.close();
}
