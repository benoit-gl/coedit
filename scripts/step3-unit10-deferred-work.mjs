// Untimed work through the guarded editor. Preload step3-unit10-memory.mjs
// before the static Automerge import in a dedicated Node process.
import {
  storageOptions,
  selectStorage,
  expectedLayout,
} from "../qualification/step3/comparison/unit10Storage.mjs";
import assert from "node:assert/strict";
import { parseArgs } from "node:util";
import { Buffer } from "node:buffer";
import { cpus, release, totalmem } from "node:os";
import * as A from "@automerge/automerge";
import { createServer } from "vite";
import { probe } from "./step3-unit10-memory.mjs";
import { sourceIdentity } from "./step3-native-publication-worker.mjs";

import {
  root,
  block,
  other,
  target,
  origin,
  seed,
} from "../qualification/step3/comparison/unit10DeferredSeed.mjs";

const { values } = parseArgs({
  options: {
    ...storageOptions,
    "live-boundaries": { type: "boolean", default: false },
    "extended-boundaries": { type: "boolean", default: false },
    "history-boundaries": { type: "boolean", default: false },
    "history-sweep": { type: "boolean", default: false },
  },
});
const nativeRecordBytes = selectStorage(values);
const sweep = values["history-sweep"];
const live = values["live-boundaries"];
const extended = values["extended-boundaries"];
const reopen = values["history-boundaries"];
if ([live, extended, reopen, sweep].filter(Boolean).length > 1)
  throw Error("Select one History series");
const boundaries = live || reopen || extended;
// Genesis, background and target add three changes. Key 1 brings the
// count to a power of two. Keep the costly repeated full opens above
// 1,024 changes separate from the matched four-route series.
const historySizes = extended
  ? [2044, 4092]
  : boundaries
    ? [252, 508, 1020]
    : [0, 4, 8, 16, 24, 32, 64, 128, 256, 512];
const cases =
  sweep || boundaries
    ? historySizes.map((history) => ({
        targetUnits: 100,
        otherUnits: 1,
        history,
      }))
    : [
        ...[100, 10000, 100000].map((targetUnits) => ({
          targetUnits,
          otherUnits: 0,
          history: 0,
        })),
        ...[1, 10000, 100000].map((otherUnits) => ({
          targetUnits: 100,
          otherUnits,
          history: 0,
        })),
        ...[32, 128, 256].map((history) => ({
          targetUnits: 100,
          otherUnits: 1,
          history,
        })),
      ];
const routes = live
  ? ["live", "once"]
  : boundaries
    ? ["reopen", "fresh"]
    : sweep
      ? ["reopen"]
      : ["live", "once", "reopen", "fresh"];
const shortLength = 6;
const extendedLength = 150;
const fixtures = cases.flatMap((shape) =>
  routes.map((route) => ({ shape, route, count: shortLength })),
);
for (const shape of cases) {
  if (
    sweep ||
    shape.history ||
    shape.targetUnits === 10000 ||
    shape.otherUnits === 10000
  )
    continue;
  for (const route of ["live", "once"])
    fixtures.push({ shape, route, count: extendedLength });
}
const keyFor = (i) => String((i + 1) % 10);
const emit = (row) => console.log(JSON.stringify(row));
const server = await createServer({
  configFile: false,
  appType: "custom",
  logLevel: "error",
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, hmr: false, ws: false },
});
const doc = (d) => d.native.document;
const load = (name) =>
  server.ssrLoadModule("/qualification/step3/" + name + ".ts");

function verify(carrier, { targetUnits, otherUnits, history }, rows) {
  const snapshot = carrier.snapshot();
  const prefix = rows
    .map(({ key }) => key)
    .reverse()
    .join("");
  const text = "q".repeat(targetUnits);
  assert.deepEqual(snapshot.payloads.get(target), {
    kind: "text",
    mediaType: "text/plain",
    text: prefix + text,
    spans: [
      { text: prefix, origin: origin("writer") },
      { text, origin: origin("author") },
    ],
  });
  assert.equal(snapshot.payloads.size, otherUnits ? 2 : 1);
  assert.equal(snapshot.inlineContentOwners.get(target), root);
  if (otherUnits) {
    const bg = "z".repeat(otherUnits);
    assert.deepEqual(snapshot.payloads.get(other), {
      kind: "text",
      mediaType: "text/plain",
      text: bg,
      spans: [{ text: bg, origin: origin("author") }],
    });
    assert.equal(snapshot.inlineContentOwners.get(other), block);
  }
  const effects = [
    "author/target",
    ...rows.map(({ effectId }) => "writer/" + effectId),
    ...Array.from({ length: history }, (_, i) => "history/" + i),
  ];
  if (otherUnits) effects.push("author/background");
  assert.deepEqual(
    [...carrier.effects().values()]
      .map((e) => e.actorId + "/" + e.effectId)
      .sort(),
    effects.sort(),
  );
}

function measure(carrier, editor, index, register) {
  const key = keyFor(index),
    effectId = String(index + 1);
  const { work, samples } = probe.record(() =>
    editor.apply(
      [
        {
          start: 0,
          end: 0,
          insertion: [{ text: key, origin: origin("writer") }],
        },
      ],
      { actorId: "writer", effectId },
    ),
  );
  assert.ok(work.load_106 && work.load_117);
  assert.equal(Boolean(work.load_119), register);
  const total = (prefix) =>
    Object.entries(work).reduce(
      (n, [k, v]) => n + (k.startsWith(prefix) ? v : 0),
      0,
    );
  const copies = Object.fromEntries(
    Object.entries(work).filter(([k]) => k.startsWith("copyBytes_")),
  );
  return {
    key,
    effectId,
    samples,
    head: A.getHeads(doc(carrier))[0],
    registered: register,
    loads: total("load_"),
    stores: total("store_"),
    fillBytes: total("fillBytes_"),
    copyBytes: total("copyBytes_"),
    largestReallocation: work.largestReallocation ?? 0,
    copies,
  };
}

// Reconstruct each authored payload once, after the last measured key.
// Count the tag separately. Otherwise a byte-valued command would look
// like a 21-byte edit and the sampler could no longer see its actual data.
function inspectRecords(changes, layout, codec) {
  return changes.map((change, i) => {
    const packs = codec.decodeStoredPacksV1(change, layout);
    const payload = Buffer.from(codec.encodeChangeMessageV1(packs));
    const scalar = change.message === codec.ROOT_BYTES_TAG_V1;
    // Only the first change is genesis. Every subsequent change in this
    // fixture authors exactly one command, including the background edits.
    assert.equal(
      scalar,
      i > 0 &&
        (nativeRecordBytes === "all" ||
          (nativeRecordBytes && payload.length > 8192)),
    );
    return { payload, scalarBytes: scalar ? payload.length : 0 };
  });
}

function trial(factory, Editor, shape, route, count, codec) {
  // Each route has an independent lineage. No fork reuses another writer’s
  // sequence numbers. Reopen only from the most recent successful save.
  let carrier = seed(factory, shape);
  const writer = A.getActorId(doc(carrier));
  const initial = A.stats(doc(carrier)).numChanges;
  const layout = carrier.native.layout;
  assert.equal(layout, expectedLayout(nativeRecordBytes));
  const rows = [];
  let editor;
  for (let i = 0; i < count; i++) {
    const reopen =
      route === "fresh" ||
      route === "reopen" ||
      (route === "once" && !rows.length);
    if (reopen) {
      const heads = carrier.native.heads();
      carrier = factory(route === "fresh" ? undefined : writer).load(
        carrier.encode(),
      );
      assert.deepEqual(carrier.native.heads(), heads);
      assert.equal(carrier.native.layout, layout);
    }
    if (!editor || reopen) editor = new Editor(carrier, target);
    rows.push(measure(carrier, editor, i, route === "fresh"));
    assert.equal(editor.length, shape.targetUnits + rows.length);
    assert.equal(A.stats(doc(carrier)).numChanges, initial + rows.length);
  }
  // Inspect the messages only after the last key, outside every measured interval.
  const changes = A.getAllChanges(doc(carrier)).map((c) => A.decodeChange(c));
  assert.equal(initial, 2 + shape.history + Number(Boolean(shape.otherUnits)));
  const records = inspectRecords(changes, layout, codec);
  for (const [i, row] of rows.entries()) {
    const previous = changes[initial + i - 1],
      current = changes[initial + i];
    assert.equal(current.hash, row.head);
    assert.equal(current.actor === previous.actor, !row.registered);
    assert.deepEqual(current.deps, [previous.hash]);
    row.previousBytes = Buffer.byteLength(previous.message);
    row.messageBytes = Buffer.byteLength(current.message);
    row.previousScalarBytes = records[initial + i - 1].scalarBytes;
    row.scalarBytes = records[initial + i].scalarBytes;
    // Attribute only unique samples, retaining unknown and ambiguous ones.
    row.hashMatches = Object.entries(row.samples).map(([offset, hex]) => ({
      offset,
      hex,
      changeIndexes: changes
        .slice(0, initial + i)
        .flatMap((c, j) => (c.hash.startsWith(hex) ? [j] : [])),
    }));
    row.sampleMatches = Object.values(row.samples).map((hex) => {
      const sample = Buffer.from(hex, "hex");
      const matches = records
        .slice(0, initial + i + 1)
        .flatMap(({ payload }, j) => (payload.includes(sample) ? [j] : []));
      if (matches.length !== 1) return matches.length ? "ambiguous" : "unknown";
      const [j] = matches;
      if (j === initial - 1) return "target";
      if (shape.otherUnits && j === 1) return "background";
      return j === 0 ? "bootstrap" : j < initial ? "history" : "key";
    });
  }
  verify(carrier, shape, rows);
  const cold = factory().load(carrier.encode());
  assert.deepEqual(cold.native.heads(), carrier.native.heads());
  verify(cold, shape, rows);
  emit({
    kind: "verified",
    ...shape,
    route,
    layout,
    seedRecords: records
      .slice(0, initial)
      .map(({ payload, scalarBytes }) => [payload.length, scalarBytes]),
    rows,
  });
}

try {
  const { createAutomergeImmutableRunCarrierFactory: make } = await load(
    "immutableRuns/automergeCarrier",
  );
  const { QualificationIncrementalEditor: Editor } = await load(
    "editor/incrementalEditor",
  );
  const codec = await load("immutableRuns/changeMessageRecords");
  const compare = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  const factory = (openActor) =>
    make(
      { encode: (x) => x, decode: (x) => x },
      { compare, comparePrimary: compare },
      {
        purePositionDecoder: true,
        paragraphRoutingVersion: 3,
        nativeRecordBytes,
        openActor,
      },
    );
  emit({
    kind: "profile",
    nativeRecordBytes,
    sweep,
    boundaries,
    live,
    extended,
    ...probe.profile,
    cpu: cpus()[0].model,
    ramBytes: totalmem(),
    os: process.platform,
    release: release(),
    manifest: sourceIdentity(),
    fixtures,
  });
  for (const { shape, route, count } of fixtures)
    trial(factory, Editor, shape, route, count, codec);
  emit({ kind: "complete", fixtures: fixtures.length });
} finally {
  await server.close();
}
