// Untimed observations through the real setting 3 writer, editor and native sync paths.
import {
  storageOptions,
  selectStorage,
  expectedLayout,
} from "../qualification/step3/comparison/unit10Storage.mjs";
import assert from "node:assert/strict";
import { parseArgs } from "node:util";
import { appendFileSync } from "node:fs";
import * as A from "@automerge/automerge";
import { frozenPacket } from "../qualification/step3/comparison/unit10Sync.mjs";
import { createServer } from "vite";
import {
  bindQualificationCandidate,
  sha256,
  recoveryAt,
} from "./step3-unit10-lifecycle-recovery.mjs";

const [out, adapterFile, mode, ...args] = process.argv.slice(2);
if (
  mode &&
  ![
    "--memory",
    "--native-trace",
    "--paired-batch-trace",
    "--batch-trace",
  ].includes(mode)
)
  throw Error("Unknown work probe mode");
const nativeRecordBytes = selectStorage(
  parseArgs({ args, options: storageOptions }).values,
);
const recovery = adapterFile ? await recoveryAt(adapterFile) : undefined;
const emit = (row) => appendFileSync(out, JSON.stringify(row) + "\n");
const memory =
  mode === "--memory"
    ? (await import("./step3-unit10-memory.mjs")).probe
    : undefined;
if (memory) {
  const { sourceIdentity } =
    await import("./step3-native-publication-worker.mjs");
  emit({
    kind: "memory-binding",
    nativeRecordBytes,
    ...memory.profile,
    manifest: sourceIdentity(),
  });
}
const paired = mode === "--paired-batch-trace";
const batch = paired || mode === "--batch-trace";
const nativeTrace =
  mode === "--native-trace" || batch
    ? await (
        await import("./step3-unit10-native.mjs")
      ).observeNativeEntries(emit)
    : undefined;
const server = await createServer({
  configFile: false,
  appType: "custom",
  logLevel: "error",
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, hmr: false, ws: false },
});

const id = (i) => "eb000000-0000-4000-8000-" + String(i).padStart(12, "0");
const root = id(1),
  target = id(2);
const origin = (id) => ({ id, kind: "human" });
const compare = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const order = { compare, comparePrimary: compare };
const codec = { encode: (v) => v, decode: (v) => v };

// Match immutable-run path counters and the ordinary native Object.assign copy
// probe. Add the installed JS-to-WASM binding calls from this carrier's backend.
// Wrap only this isolated worker and only during the measured operation.
async function observe(action, probes) {
  const counters = {
    backend: {},
    nativePublications: 0,
    publishedRecords: 0,
    activationCalls: 0,
    validations: 0,
    validationInputRecords: 0,
    closureCalls: 0,
    closureRecords: 0,
    closureUnrelatedRecords: 0,
    generationProjections: 0,
    fullSnapshots: 0,
    indexVisits: 0,
    largestBuild: 0,
    copySourceKeys: 0,
    largestCopy: 0,
    enumeratedKeys: 0,
    enumeratedUnrelatedIds: 0,
    copiedUnrelatedIds: 0,
    backendKeysReturned: 0,
  };
  const undo = [];
  const originalKeys = Object.keys;
  function wrap(owner, name, observe) {
    const d = Object.getOwnPropertyDescriptor(owner, name);
    assert.equal(typeof d?.value, "function", "required operation " + name);
    Object.defineProperty(owner, name, {
      ...d,
      value: function (...args) {
        const result = d.value.apply(this, args);
        observe(args, result);
        return result;
      },
    });
    undo.push(() => Object.defineProperty(owner, name, d));
  }
  const { backend, Native, Protocol, Index, Carrier, unrelated } = probes;
  try {
    for (const name of Object.getOwnPropertyNames(backend)) {
      if (
        ["constructor", "free", "__destroy_into_raw"].includes(name) ||
        typeof backend[name] !== "function"
      )
        continue;
      wrap(backend, name, (_, result) => {
        counters.backend[name] = (counters.backend[name] ?? 0) + 1;
        if (name === "keys") counters.backendKeysReturned += result.length;
      });
    }
    wrap(Native.prototype, "publish", ([command]) => {
      counters.nativePublications++;
      counters.publishedRecords += command.entries.length;
    });
    wrap(Native.prototype, "activate", () => counters.activationCalls++);
    wrap(Protocol, "validate", ([records]) => {
      counters.validations++;
      counters.validationInputRecords += records.length;
    });
    wrap(Protocol.prototype, "closure", (_, records) => {
      counters.closureCalls++;
      counters.closureRecords += records.length;
      for (const entry of records)
        if (unrelated.has(entry.record[4][1]))
          counters.closureUnrelatedRecords++;
    });
    wrap(
      Protocol.prototype,
      "projectGeneration",
      () => counters.generationProjections++,
    );
    wrap(Carrier, "snapshot", () => counters.fullSnapshots++);
    wrap(Index.prototype, "visit", () => counters.indexVisits++);
    wrap(Index.prototype, "build", ([, start, end]) => {
      counters.largestBuild = Math.max(counters.largestBuild, end - start);
    });
    for (const op of ["keys", "entries", "values"])
      wrap(Object, op, ([source], result) => {
        const keys = op === "keys" ? result : originalKeys(source);
        counters.enumeratedKeys += keys.length;
        for (const key of keys)
          if (unrelated.has(key)) counters.enumeratedUnrelatedIds++;
      });
    wrap(Object, "assign", ([, ...sources]) => {
      for (const source of sources) {
        if (source == null) continue;
        const keys = originalKeys(source);
        counters.copySourceKeys += keys.length;
        counters.largestCopy = Math.max(counters.largestCopy, keys.length);
        for (const key of keys)
          if (unrelated.has(key)) counters.copiedUnrelatedIds++;
      }
    });
    const result = await action();
    return { result, counters };
  } finally {
    for (const reset of undo.reverse()) reset();
  }
}

const at = (module) =>
  server.ssrLoadModule("/qualification/step3/" + module + ".ts");
try {
  const [
    { createAutomergeImmutableRunCarrierFactory: make },
    { QualificationIncrementalEditor: Editor },
  ] = await Promise.all(
    ["immutableRuns/automergeCarrier", "editor/incrementalEditor"].map(at),
  );
  const factory = (openActor) =>
    make(codec, order, {
      openActor,
      nativeRecordBytes,
      purePositionDecoder: true,
      paragraphRoutingVersion: 3,
    });
  const { decodeStoredPacksV1 } = await at(
    "immutableRuns/changeMessageRecords",
  );
  const lower = "00".repeat(16);
  const { freshWriterActor } = await at("immutableRuns/writerActor");
  function actors(registration, original) {
    // Continue the sole author of this disposable seed to separate the
    // cost of the previous command from registering a fresh writer.
    if (registration === "existing")
      return { actor: A.getActorId(original), peerActor: "ff".repeat(16) };
    if (!paired)
      return {
        actor: registration === "lower" ? lower : undefined,
        peerActor: "ff".repeat(16),
      };
    // Both writers saw the same frontier. Exercise both possible orders
    // without relying on a small random sample to include them.
    const count = A.stats(original).numActors;
    const [first, last] = [
      freshWriterActor(count),
      freshWriterActor(count),
    ].sort();
    assert.ok(first < last);
    return registration === "peer-first"
      ? { actor: last, peerActor: first }
      : { actor: first, peerActor: last };
  }
  const insert = (inlineContentId, offset, text, author) => ({
    kind: "insert-text",
    inlineContentId,
    offset,
    text,
    origin: origin(author),
  });
  const payload = (inlineContentId, text) => ({
    kind: "replace-text",
    inlineContentId,
    mediaType: "text/plain",
    text,
    origin: origin("seed"),
  });
  const registrations = paired
    ? ["peer-first", "peer-last"]
    : nativeTrace
      ? ["lower", "generated"]
      : ["lower"];
  const dimensions = memory
    ? {
        "unrelated-state": [0, 16, 64],
        "target-history": [0, 64, 512, 1024],
        "target-length": [10000, 100000],
      }
    : { "unrelated-state": [0, 4, 16], "target-history": [0, 4, 16] };
  for (const [dimension, sizes] of Object.entries(dimensions)) {
    const cases = sizes.flatMap((size) =>
      (memory ? ["existing", "generated"] : registrations).map(
        (registration) => ({
          size,
          registration,
        }),
      ),
    );
    for (const { size, registration } of cases) {
      const coord = { dimension, size, registration };
      const seed = factory().create(root);
      const binding =
        recovery &&
        bindQualificationCandidate(
          seed,
          factory,
          expectedLayout(nativeRecordBytes),
        );
      const checkpoint = recovery && (await recovery.checkpoint(seed, binding));
      const text = dimension === "target-length" ? "ab".repeat(size / 2) : "ab";
      seed.applyChange({
        context: { actorId: "seed", effectId: "target" },
        inlineContents: [{ inlineContentId: target, blockId: root }],
        payloads: [payload(target, text)],
      });
      const unrelated = new Set();
      const effects = ["seed/target"];
      for (let i = 0; dimension !== "target-length" && i < size; i++) {
        const context = { actorId: "history", effectId: String(i) };
        if (dimension === "unrelated-state") {
          const blockId = id(100 + i * 2),
            inlineContentId = id(101 + i * 2);
          unrelated.add(blockId);
          unrelated.add(inlineContentId);
          seed.applyChange({
            context,
            placements: [
              { blockId, placement: { position: String(i), depth: 1 } },
            ],
            inlineContents: [{ blockId, inlineContentId }],
            payloads: [payload(inlineContentId, "u")],
          });
        } else {
          const rev = seed.readOrdinaryTextRange(target, 0, 0).revision;
          seed.applyOrdinaryChange(
            {
              context,
              payloads: [
                i % 2 === 0
                  ? insert(target, 1, "h", "history")
                  : {
                      kind: "delete-text",
                      inlineContentId: target,
                      start: 1,
                      end: 2,
                    },
              ],
            },
            rev,
          );
        }
        effects.push("history/" + i);
      }
      const baseline = seed.encode();
      const original = Reflect.get(seed, "native").document;
      const seedActor = A.getActorId(original);
      const { actor, peerActor } = actors(registration, original);
      assert.ok(
        lower < seedActor && seedActor < peerActor,
        "fresh actors must sort on opposite sides of the baseline writer",
      );
      emit({
        kind: "fixture",
        ...coord,
        nativeLayout: Reflect.get(seed, "native").layout,
        paragraphRoutingVersion: 3,
        baselineBytes: baseline.length,
        lastMessageUnits: A.inspectChange(original, A.getHeads(original)[0])
          .message.length,
        sha256: sha256(baseline),
        heads: A.getHeads(original),
        seedActor,
        openActor: actor,
        peerActor,
      });
      const suffix = recovery?.suffix(seed, checkpoint);
      const localOpen = async (openActor) =>
        recovery
          ? recovery.open(
              baseline,
              checkpoint,
              suffix,
              binding,
              openActor,
              (r) =>
                emit({ kind: "checkpoint-reuse", ...coord, openActor, ...r }),
            )
          : factory(openActor).load(baseline);
      const peer = await localOpen(peerActor);
      assert.equal(
        A.getActorId(Reflect.get(peer, "native").document),
        peerActor,
      );
      // Same observed suffix, with the sender's intermediate edits still
      // present in History. Freeze only after the complete correction.
      function appendSuffix(offset, prefix) {
        if (batch) {
          const corrections = [
            ...Array.from("abc", (key, i) =>
              insert(target, offset + i, key, "peer"),
            ),
            ...[offset + 2, offset + 1, offset].map((start) => ({
              kind: "delete-text",
              inlineContentId: target,
              start,
              end: start + 1,
            })),
          ];
          for (const [i, edit] of corrections.entries()) {
            const effectId = prefix + "correction-" + i;
            peer.applyChange({
              context: { actorId: "peer", effectId },
              payloads: [edit],
            });
            effects.push("peer/" + effectId);
          }
        }
        peer.applyChange({
          context: { actorId: "peer", effectId: prefix + "suffix" },
          payloads: [insert(target, offset, "!", "peer")],
        });
        effects.push("peer/" + prefix + "suffix");
      }
      appendSuffix(text.length, "");
      const incoming = frozenPacket(baseline, peer.native.document);
      // A separately imported recovery adapter can own a distinct module instance.
      // Observe its real implementation objects, including its pinned WASM binding.
      const native = Reflect.get(peer, "native");
      const probes = {
        backend: Object.getPrototypeOf(A.getBackend(native.document)),
        Native: native.constructor,
        Protocol: Reflect.get(peer, "activation").protocol.constructor,
        Index: Reflect.get(peer, "sourceIndexes").values().next().value
          .constructor,
        Carrier: Object.getPrototypeOf(peer),
        unrelated,
      };
      async function measured(phase, run) {
        const inbound = phase.endsWith("peer-merge");
        let nativeEntries, memoryWork;
        const tracked = /^(first|following)-/.test(phase) || inbound;
        const action =
          memory && tracked
            ? () => {
                const { work, value } = memory.record(run);
                memoryWork = work;
                return value;
              }
            : nativeTrace && tracked
              ? () => {
                  const measured = nativeTrace.record(run, inbound);
                  nativeEntries = measured.entries;
                  return measured.result;
                }
              : run;
        const { result, counters } = await observe(action, probes);
        // Missing instrumentation (for example a second WASM package instance) cannot certify an empty interval.
        if (
          phase === "fresh-open" ||
          inbound ||
          phase.startsWith("first-") ||
          phase.startsWith("following-")
        )
          assert.ok(
            Object.keys(counters.backend).length,
            "native binding observation is empty",
          );
        if (phase.startsWith("first-") || phase.startsWith("following-"))
          assert.equal(counters.nativePublications, 1, "ordinary publication");
        if (memoryWork && !inbound)
          assert.equal(
            Boolean(memoryWork.load_119),
            registration === "generated" && phase === "first-after-reopen",
            "unexpected writer registration",
          );
        const route = inbound ? result.route : undefined;
        emit({
          kind: "interval",
          ...coord,
          phase,
          counters,
          nativeEntries,
          memoryWork,
          route,
          packetEdits: route ? (batch ? 7 : 1) : undefined,
        });
        return result;
      }
      const live = await measured("fresh-open", () => localOpen(actor));
      const writer = () => A.getActorId(Reflect.get(live, "native").document);
      const opened = writer();
      if (actor) assert.equal(opened, actor);
      else assert.ok(opened > seedActor, "sequential writer did not append");
      emit({ kind: "writer", ...coord, actor: opened });
      let editor = await measured(
        "editor-activation-after-reopen",
        () => new Editor(live, target),
      );
      const units = Array.from(text, (c) => [c, "seed"]);
      async function edit(phase, ch) {
        await measured(phase, () =>
          editor.apply(
            [
              {
                start: 0,
                end: 0,
                insertion: [{ text: ch, origin: origin("writer") }],
              },
            ],
            { actorId: "writer", effectId: phase },
          ),
        );
        units.unshift([ch, "writer"]);
        effects.push("writer/" + phase);
        // Use only the ordinary target read between first and following edits.
        const range = live.readOrdinaryTextRange(target, 0, units.length);
        assert.deepEqual(
          range.spans.flatMap((s) =>
            [...s.text].map((c) => [c, s.origin.id, s.origin.kind]),
          ),
          units.map(([c, id]) => [c, id, "human"]),
        );
      }
      await edit("first-after-reopen", "1");
      await edit("following-after-reopen", "2");
      async function deliver(packet, phase) {
        const before = A.stats(live.native.document).numActors;
        const receipt = await measured(phase, () =>
          live.receiveSyncMessage(packet.state, packet.bytes),
        );
        assert.equal(
          receipt.route,
          "project",
          "ordinary packet fell back to reconciliation",
        );
        assert.ok(A.hasHeads(live.native.document, packet.heads));
        assert.equal(writer(), opened, "ordinary delivery replaced the writer");
        if (paired)
          emit({
            kind: "actors",
            ...coord,
            phase,
            before,
            after: A.stats(live.native.document).numActors,
          });
        units.push(["!", "peer"]);
        editor = await measured(
          "editor-activation-after-merge",
          () => new Editor(live, target),
        );
      }
      await deliver(incoming, "peer-merge");
      if (paired) {
        // Establish a shared frontier outside the interval. Both writers
        // then edit again, so only settlement can introduce a new actor.
        const shared = live.encode();
        peer.mergeEncoded(shared);
        assert.equal(A.getActorId(peer.native.document), peerActor);
        assert.deepEqual(peer.native.heads(), live.native.heads());
        appendSuffix(units.length, "repeat-");
        const repeat = frozenPacket(shared, peer.native.document);
        await edit("first-after-merge", "3");
        await deliver(repeat, "repeat-peer-merge");
        await edit("first-after-repeat", "4");
      } else {
        await edit("first-after-merge", "3");
        await edit("following-after-merge", "4");
      }
      // Outside all measured intervals, count the physical entries too.
      // The command counter alone excludes a join in its change message.
      if (paired) {
        for (const bytes of A.getAllChanges(live.native.document)) {
          const change = A.decodeChange(bytes);
          if (change.actor !== opened) continue;
          const entries = decodeStoredPacksV1(
            change,
            live.native.layout,
          ).flatMap((p) => p.entries);
          const phase = entries.find((e) => e.record[3] === "manifest")
            .record[7][1];
          const joins = entries.filter((e) => e.record[3] === "join").length;
          assert.equal(
            joins,
            Number(["first-after-merge", "first-after-repeat"].includes(phase)),
          );
          emit({
            kind: "physical",
            ...coord,
            phase,
            joins,
            records: entries.length,
            deps: change.deps.length,
            bytes: bytes.length,
          });
        }
      }
      const check = (carrier) => {
        const material = carrier.snapshot();
        assert.equal(material.rootId, root);
        const n = unrelated.size / 2;
        assert.equal(material.payloads.size, 1 + n);
        assert.equal(material.blockLiveness.size, 1 + n);
        assert.equal(material.blockLiveness.get(root), true);
        assert.equal(material.placements.size, n);
        assert.equal(material.inlineContentOwners.size, n + 1);
        assert.equal(material.inlineContentOwners.get(target), root);
        const p = material.payloads.get(target);
        assert.equal(p.text, units.map(([c]) => c).join(""));
        assert.deepEqual(
          p.spans.flatMap((s) =>
            [...s.text].map((c) => [c, s.origin.id, s.origin.kind]),
          ),
          units.map(([c, id]) => [c, id, "human"]),
        );
        for (let i = 0; i < n; i++) {
          const block = id(100 + i * 2),
            inline = id(101 + i * 2);
          assert.equal(material.blockLiveness.get(block), true);
          assert.deepEqual(material.placements.get(block), {
            position: String(i),
            depth: 1,
          });
          assert.equal(material.inlineContentOwners.get(inline), block);
          assert.deepEqual(material.payloads.get(inline), {
            kind: "text",
            mediaType: "text/plain",
            text: "u",
            spans: [{ text: "u", origin: origin("seed") }],
          });
        }
        assert.deepEqual(
          [...carrier.effects().values()]
            .map((e) => e.actorId + "/" + e.effectId)
            .sort(),
          [...effects].sort(),
        );
      };
      check(live);
      check(factory().load(live.encode()));
      emit({
        kind: "verified",
        ...coord,
        text: memory ? undefined : units.map(([c]) => c).join(""),
        length: units.length,
        expectedEffects: effects.length,
      });
    }
  }
  emit({ kind: "complete" });
} finally {
  nativeTrace?.close();
  await server.close();
}
