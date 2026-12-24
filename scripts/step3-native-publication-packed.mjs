/** Diagnostic adapter for the packed storage gate, driven by genuine prepared deferred-pair commands. */
import { withinNativeTrace } from "./step3-native-trace-interval.mjs";
import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import * as fs from "node:fs";

const packedLayout = "step3-immutable-runs-packed-v1";
const messageLayout = "step3-immutable-runs-change-message-v1";
export const packedLayoutId = (layout) =>
  layout === "packed" ? packedLayout : messageLayout;
export const packWidth = 64;
const moduleDir = "/qualification/step3/immutableRuns/";
// Reusing a saved baseline across trace modes must reproduce the exact measured change.
const messageAuthor = "bbbb0000000000000000000000000001";
const freshActors = {
  "fresh-before": "aaab0000000000000000000000000001",
  "fresh-after": "cccc0000000000000000000000000001",
};
const measuredActor = "aabb0000000000000000000000000001";

export function packedLabel(layout, dimension, size, actorMode = "existing") {
  return layout === "packed"
    ? `packed-native-publication-${dimension}-${size}`
    : `${layout}-native-publication-${dimension}-${actorMode}-${size}`;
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
  const changeMessages = await server.ssrLoadModule(
    moduleDir + "changeMessageRecords.ts",
  );
  assert.equal(changeMessages.CHANGE_MESSAGE_LAYOUT_V1, messageLayout);
  return { A, storage, changeMessages, prepareImmutableRunCommandMetadataV1 };
}

function assertLayout(doc, layout) {
  assert.deepEqual(Object.entries(doc.layout), [
    [packedLayoutId(layout), true],
  ]);
  assert.equal(Object.hasOwn(doc, "records"), layout === "packed");
}

// Shared by fixture authoring, exact-copy observation, and tracing.
function preparePublication(api, doc, packs, command, layout) {
  assertLayout(doc, layout);
  const writeMetadata = api.prepareImmutableRunCommandMetadataV1(command);
  const message =
    layout === "packed"
      ? `immutable-run:${JSON.stringify(command.manifest.ref)}`
      : api.changeMessages.encodeChangeMessageV1(packs);
  return () =>
    api.A.change(doc, { message, time: 0 }, (draft) => {
      if (layout === "packed")
        api.storage.writeRecordPacksV1(draft.records, packs);
      writeMetadata(draft);
    });
}

export async function createPackedBuilder(server, native, layout) {
  const api = await modules(server);
  const index = new api.storage.PackedRecordIndexV1();
  const genesis = index.prepare(native.activate().entries);
  assert.equal(genesis.length, 1);
  assert.equal(genesis[0].entries.length, 1);
  const records = {};
  if (layout === "packed") api.storage.writeRecordPacksV1(records, genesis);
  const metadata = {
    ...rawMetadata(Reflect.get(native, "document")),
    layout: { [packedLayoutId(layout)]: true },
    ...(layout === "packed" ? { records } : {}),
  };
  let doc =
    layout === "packed"
      ? api.A.from(metadata)
      : api.A.change(
          api.A.init({ actor: messageAuthor }),
          {
            message: api.changeMessages.encodeChangeMessageV1(genesis),
            time: 0,
          },
          (draft) => {
            Object.assign(draft, metadata);
          },
        );
  index.adopt(genesis);
  return {
    append(command) {
      const packs = index.prepare(command.entries);
      doc = preparePublication(api, doc, packs, command, layout)();
      index.adopt(packs);
    },
    baseline() {
      assertLayout(doc, layout);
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
        ...(layout === "change-message"
          ? { publicationActor: api.A.getActorId(doc) }
          : {}),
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

export async function publishPacked(
  server,
  fixture,
  afterPath,
  observe,
  layout,
  actorMode,
) {
  const api = await modules(server);
  const { A, storage } = api;
  assert.equal(fixture.packWidth, packWidth);
  const doc = A.load(Buffer.from(fixture.baselineBase64, "base64"), {
    actor: freshActors[actorMode] ?? fixture.publicationActor ?? measuredActor,
  });
  const index =
    layout === "change-message"
      ? api.changeMessages.auditChangeMessageRecordsV1(doc)
      : undefined;
  const prepared = storage.prepareRecordPacksV1(fixture.command.entries);
  assert.deepEqual(
    prepared.map(({ key }) => key),
    fixture.expectedPackKeys,
  );
  const publish = () => {
    const packs = index ? index.prepare(fixture.command.entries) : prepared;
    const next = preparePublication(api, doc, packs, fixture.command, layout)();
    if (index) index.adopt(A.getHeads(next)[0], packs);
    return next;
  };
  const label = packedLabel(layout, fixture.dimension, fixture.size, actorMode);
  if (observe) {
    const widths = Object.fromEntries(
      observedMaps(doc).map(([name, value]) => [
        name,
        Object.keys(value).length,
      ]),
    );
    const beforeSize = index?.size;
    const { next, copies } = observeCopies(doc, publish);
    const change = A.decodeChange(A.getLastLocalChange(next));
    const recordsId =
      layout === "packed" ? A.getObjectId(doc.records) : undefined;
    const authoredPackWrites = change.ops.filter((op) => op.obj === recordsId);
    assert.deepEqual(
      authoredPackWrites.map((op) => op.key).sort(),
      layout === "packed" ? [...fixture.expectedPackKeys].sort() : [],
    );
    assert.deepEqual(change.deps, A.getHeads(doc));
    // This fixed insertion has only the semantic-root replacement in its genuine
    // registry delta. Check the underlying operations against both native object IDs.
    assert.deepEqual(fixture.command.nativeDelta.structural, []);
    assert.deepEqual(fixture.command.nativeDelta.descriptors, []);
    const metadataOps = change.ops.filter((op) => op.obj !== recordsId);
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
    if (index) {
      const written = api.changeMessages.decodeChangeMessageV1(change.message);
      assert.deepEqual(
        written.map(({ key }) => key),
        fixture.expectedPackKeys,
      );
      for (const entry of fixture.command.entries)
        assert.equal(index.resolve(next, entry.ref).canonical, entry.canonical);
    }
    return {
      label,
      widths,
      copies,
      changeHash: change.hash,
      ...(layout === "packed"
        ? { baselinePacks: widths.records }
        : {
            baselineChanges: A.stats(doc).numChanges,
            messageBytes: Buffer.byteLength(change.message),
            actorMode,
            nativeActor: change.actor,
            adoptedRecords: index.size - beforeSize,
          }),
      appendedPacks: prepared.length,
      recordsPerPack: prepared.map((p) => p.entries.length),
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

export async function verifyPacked(server, fixture, afterPath, layout) {
  const { A, storage, changeMessages } = await modules(server);
  const { ImmutableRunProtocolV1 } = await server.ssrLoadModule(
    moduleDir + "protocol.ts",
  );
  const doc = A.load(fs.readFileSync(afterPath));
  assertLayout(doc, layout);
  assert.deepEqual(rawMetadata(doc), fixture.expectedMetadata);
  const index =
    layout === "packed"
      ? storage.auditPackedRecordsV1(doc)
      : changeMessages.auditChangeMessageRecordsV1(doc);
  const entries = [...index.entries()];
  if (layout === "change-message") {
    for (const entry of fixture.command.entries)
      assert.equal(index.resolve(doc, entry.ref).canonical, entry.canonical);
  }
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
      "physical-audit-exact-records-and-metadata-against-deferred-pair-plus-shared-text-origin-projection",
  };
}
