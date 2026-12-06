/** Diagnostic adapter for the packed storage gate, driven by genuine prepared trie commands. */
import { withinNativeTrace } from "./step3-native-trace-interval.mjs";
import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import * as fs from "node:fs";

export const packedLayout = "step3-immutable-runs-packed-v1";
export const packWidth = 64;
const moduleDir = "/qualification/step3/immutableRuns/";
// Reusing a saved baseline across trace modes must reproduce the exact measured change.
const measuredActor = "aabb0000000000000000000000000001";

export function packedLabel(dimension, size) {
  return `packed-native-publication-${dimension}-${size}`;
}

function rawMetadata(doc) {
  const result = {};
  for (const key of Object.keys(doc)) {
    if (key !== "records" && key !== "layout") result[key] = doc[key];
  }
  return JSON.parse(JSON.stringify(result));
}

async function modules(server) {
  const A = await import("@automerge/automerge");
  const storage = await server.ssrLoadModule(
    moduleDir + "packedRecordStore.ts",
  );
  const { prepareImmutableRunCommandMetadataV1 } = await server.ssrLoadModule(
    moduleDir + "nativeDocument.ts",
  );
  assert.equal(storage.PACKED_LAYOUT_V1, packedLayout);
  assert.equal(storage.PACK_WIDTH_V1, packWidth);
  return { A, storage, prepareImmutableRunCommandMetadataV1 };
}

function assertLayout(doc) {
  assert.deepEqual(Object.entries(doc.layout), [[packedLayout, true]]);
}

// Shared by fixture authoring, the direct copy observer, and the traced worker.
// Only the native change is marked. Both physical packing and metadata preparation
// happen before the callback, and both writers run inside the same transaction.
function preparePublication(api, doc, packs, command) {
  assertLayout(doc);
  const writeMetadata = api.prepareImmutableRunCommandMetadataV1(command);
  const message = `immutable-run:${JSON.stringify(command.manifest.ref)}`;
  return () =>
    api.A.change(doc, { message, time: 0 }, (draft) => {
      api.storage.writeRecordPacksV1(draft.records, packs);
      writeMetadata(draft);
    });
}

export async function createPackedBuilder(server, native) {
  const api = await modules(server);
  const index = new api.storage.PackedRecordIndexV1();
  const genesis = index.prepare(native.activate().entries);
  assert.equal(genesis.length, 1);
  assert.equal(genesis[0].entries.length, 1);
  const records = {};
  api.storage.writeRecordPacksV1(records, genesis);
  let doc = api.A.from({
    ...rawMetadata(Reflect.get(native, "document")),
    layout: { [packedLayout]: true },
    records,
  });
  index.adopt(genesis);
  return {
    append(command) {
      const packs = index.prepare(command.entries);
      doc = preparePublication(api, doc, packs, command)();
      index.adopt(packs);
    },
    baseline() {
      assertLayout(doc);
      assert.deepEqual(
        rawMetadata(doc),
        rawMetadata(Reflect.get(native, "document")),
      );
      return api.A.save(doc);
    },
    expected(command) {
      // The manifest and all exact native metadata are supplied by the authoring
      // carrier. Its accepted index provides an independent logical record oracle.
      const packs = index.prepare(command.entries);
      assert.equal(packs.length, 1);
      assert.equal(packs[0].entries.length, command.entries.length);
      return {
        packWidth,
        expectedMetadata: rawMetadata(Reflect.get(native, "document")),
        expectedCanonicals: [
          ...Reflect.get(native, "canonicalByUuid").values(),
        ].sort(),
        expectedPackKeys: packs.map((pack) => pack.key),
      };
    },
  };
}

function observedMaps(doc) {
  return [["document", doc], ...Object.entries(doc)];
}

/** Extracts the pinned Node WASM binding location from the immediate copy caller. */
export function packedBindingLocation(caller) {
  const frame = caller.replaceAll("\\", "/");
  return /\/wasm_bindgen_output\/nodejs\/(automerge_wasm\.c?js:\d+:\d+)\)?$/u.exec(
    frame,
  )?.[1];
}

function observeCopies(doc, publish) {
  // Index the immutable objects and their widths outside the observed change.
  // A hit attributes an actual successful Object.assign to the source object,
  // independent of how many fields the caller wrote or how long it took.
  const sources = new Map(
    observedMaps(doc).map(([name, value]) => [
      value,
      { name, width: Object.keys(value).length },
    ]),
  );
  const assign = Object.assign;
  const copies = [];
  Object.assign = function (target, ...inputs) {
    const result = assign(target, ...inputs);
    for (const source of inputs) {
      const map = sources.get(source);
      if (!map || source === target) continue;
      // Attribute only the immediate caller at the pinned Node WASM import.
      const caller = new Error().stack.split("\n")[2];
      const binding = packedBindingLocation(caller);
      if (!binding)
        throw new Error(`Unexpected caller copying ${map.name}: ${caller}`);
      copies.push({ ...map, wasmBinding: binding });
    }
    return result;
  };
  try {
    return { next: publish(), copies };
  } finally {
    Object.assign = assign;
  }
}

export async function publishPacked(server, fixture, afterPath, observe) {
  const api = await modules(server);
  const { A, storage } = api;
  assert.equal(fixture.packWidth, packWidth);
  const doc = A.load(Buffer.from(fixture.baselineBase64, "base64"), {
    actor: measuredActor,
  });
  const packs = storage.prepareRecordPacksV1(fixture.command.entries);
  assert.deepEqual(
    packs.map((p) => p.key),
    fixture.expectedPackKeys,
  );
  const publish = preparePublication(api, doc, packs, fixture.command);
  const label = packedLabel(fixture.dimension, fixture.size);
  if (observe) {
    const widths = Object.fromEntries(
      observedMaps(doc).map(([name, value]) => [
        name,
        Object.keys(value).length,
      ]),
    );
    const { next, copies } = observeCopies(doc, publish);
    const change = A.decodeChange(A.getLastLocalChange(next));
    const authoredPackWrites = change.ops.filter(
      (op) => op.obj === A.getObjectId(doc.records),
    );
    assert.deepEqual(
      authoredPackWrites.map((op) => op.key).sort(),
      [...fixture.expectedPackKeys].sort(),
    );
    assert.deepEqual(change.deps, A.getHeads(doc));
    // This fixed insertion has only the semantic-root replacement in its genuine
    // registry delta. Check the underlying operations against both native object IDs.
    assert.deepEqual(fixture.command.nativeDelta.structural, []);
    assert.deepEqual(fixture.command.nativeDelta.descriptors, []);
    const metadataOps = change.ops.filter(
      (op) => op.obj !== A.getObjectId(doc.records),
    );
    assert.deepEqual(metadataOps, [
      {
        action: "makeMap",
        obj: "_root",
        key: "semanticRoot",
        pred: [A.getObjectId(doc.semanticRoot)],
      },
      {
        action: "set",
        obj: A.getObjectId(next.semanticRoot),
        key: JSON.stringify(fixture.command.manifest.ref),
        value: true,
        pred: [],
      },
    ]);
    return {
      label,
      widths,
      copies,
      changeHash: change.hash,
      baselinePacks: widths.records,
      appendedPacks: packs.length,
      recordsPerPack: packs.map((p) => p.entries.length),
      authoredNativeOps: change.ops.length,
      authoredPackWrites: authoredPackWrites.length,
      authoredMetadataOps: metadataOps.length,
      structuralOutputs: fixture.command.nativeDelta.structural.length,
      descriptorOutputs: fixture.command.nativeDelta.descriptors.length,
      semanticRootReplacements: metadataOps.filter(
        (op) => op.obj === "_root" && op.key === "semanticRoot",
      ).length,
    };
  }
  const next = withinNativeTrace(label, publish);
  fs.writeFileSync(afterPath, A.save(next), { flag: "wx" });
}

export async function verifyPacked(server, fixture, afterPath) {
  const { A, storage } = await modules(server);
  const { ImmutableRunProtocolV1 } = await server.ssrLoadModule(
    moduleDir + "protocol.ts",
  );
  const doc = A.load(fs.readFileSync(afterPath));
  assertLayout(doc);
  assert.deepEqual(rawMetadata(doc), fixture.expectedMetadata);
  const index = storage.auditPackedRecordsV1(doc);
  const entries = [...index.entries()];
  assert.deepEqual(
    entries.map((entry) => entry.canonical).sort(),
    fixture.expectedCanonicals,
  );
  const root = fixture.command.manifest.ref;
  assert.deepEqual(Object.entries(doc.semanticRoot), [
    [JSON.stringify(root), true],
  ]);
  const descriptor = JSON.parse(
    Object.keys(doc.descriptors[fixture.targetInline])[0],
  );
  const { text, spans } = ImmutableRunProtocolV1.validate(
    entries,
  ).projectGeneration(root, descriptor[3]);
  assert.deepEqual(
    { kind: descriptor[0], mediaType: descriptor[2], text, spans },
    fixture.expectedTarget,
  );
  const heads = A.getHeads(doc);
  assert.equal(heads.length, 1);
  const [changeHash] = heads;
  return {
    changeHash,
    checkedRecords: entries.length,
    target: fixture.expectedTarget,
    validation:
      "physical-audit-exact-records-and-metadata-against-trie-plus-shared-text-origin-projection",
  };
}
