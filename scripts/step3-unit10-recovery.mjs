// Usage: node scripts/step3-unit10-recovery.mjs [--adapter ./checkpoint-candidate.mjs]
// Both operations also receive the fixture factory and Native module from this Vite runtime.
// The adapter ESM exports validatorVersion and two asynchronous functions:
// checkpoint({nativeBytes, validatorVersion}) returns validated local checkpoint bytes.
// recover({nativeBytes, checkpoint, validatorVersion, source, active, publish}) stages the
// native input. checkpoint is null or {bytes, heads, validatorVersion}. source is 'local'
// or 'fresh-import'. active is the previous carrier or undefined. Optional openActor selects
// the native writer identity for subsequent edits. On success, call
// publish({carrier, materialize(heads)}) once, with an editable carrier and exact Version reader.
// Return {status:'editable'|'recovery-error', code?, timings, trace}. Report nativeDecodeMs,
// historicalViewMs, coeditValidationMs and actual trace events: reused [{heads,validatorVersion}],
// validated [{hash,deps}] (attempts at native changes, including rejection), reconstructed
// [heads] (command dependency views built during recovery). An incompatible checkpoint
// may cause typed refusal or full replay. An unfamiliar import requires full verification.
import { expectedLayout } from "../qualification/step3/comparison/unit10Storage.mjs";
import assert, { AssertionError } from "node:assert/strict";
import { performance } from "node:perf_hooks";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { setImmediate, clearImmediate } from "node:timers";
import { pathToFileURL } from "node:url";
import * as A from "@automerge/automerge";
import { createServer } from "vite";
import {
  checkWritable,
  heads,
  inline,
  makeFixture,
  material,
  sha,
} from "./step3-unit10-recovery-fixture.mjs";

const emit = (row) => process.stdout.write(JSON.stringify(row) + "\n");
function dependencies(change) {
  const { hash, deps } = A.decodeChange(change);
  return { hash, deps: deps.sort() };
}

function timed(fn) {
  const start = performance.now();
  const value = fn();
  return [value, performance.now() - start];
}

function verifyPoint(read, p, stage) {
  const actual = material(read);
  assert.deepEqual(actual, p.expected, stage + " " + p.name);
  assert.deepEqual(
    heads(read.encode()),
    p.heads,
    stage + " retained heads " + p.name,
  );
  return {
    name: p.name,
    heads: p.heads,
    expected: p.expected,
    observed: actual,
  };
}

// Replay all original native changes from empty storage, then cold-validate their
// commands using the carrier's exact authored views. Never seed the reference from a checkpoint.
function fullReplay({ factory, Native, providerPrototype }, tip, versions) {
  const start = performance.now();
  const [doc, nativeDecodeMs] = timed(() => A.load(tip.bytes));
  const changes = A.getAllChanges(doc);
  const [rebuilt, nativeReplayMs] = timed(
    () => A.applyChanges(A.init(), changes)[0],
  );
  assert.deepEqual(A.getHeads(rebuilt).sort(), tip.heads);
  // Time the public activation and authored-Base boundaries during cold load.
  // Report the exclusive cost of activation with authored view construction subtracted.
  let activationMs = 0;
  let historicalViewMs = 0;
  const activate = Native.prototype.activate;
  const authoredBase = providerPrototype.authoredBase;
  Native.prototype.activate = function (...args) {
    const [value, ms] = timed(() => activate.apply(this, args));
    activationMs += ms;
    return value;
  };
  providerPrototype.authoredBase = function (...args) {
    const [value, ms] = timed(() => authoredBase.apply(this, args));
    historicalViewMs += ms;
    return value;
  };
  let editable;
  try {
    editable = factory().load(A.save(rebuilt));
  } finally {
    providerPrototype.authoredBase = authoredBase;
    Native.prototype.activate = activate;
  }
  const receipt = editable.readOrdinaryTextRange(inline, 0, 0);
  assert.ok(receipt);
  const timeToEditableCarrierMs = performance.now() - start;
  const current = verifyPoint(editable, tip, "replay");
  let retainedVersionViewMs = 0;
  const retained = versions.map((p) => {
    const [bytes, ms] = timed(() => A.save(A.clone(A.view(rebuilt, p.heads))));
    retainedVersionViewMs += ms;
    return verifyPoint(factory().load(bytes), p, "replay");
  });
  const replayed = changes.map(dependencies);
  emit({
    kind: "full-replay",
    writableProbe: checkWritable(factory, editable, tip, receipt),
    current,
    retained,
    changes: replayed,
    inputSha256: sha(tip.bytes),
    retainedNativeBytes: tip.bytes.length,
    changeBytes: changes.reduce((n, c) => n + c.length, 0),
    nativeDecodeMs,
    nativeReplayMs,
    coeditValidationMs: activationMs - historicalViewMs,
    retainedVersionViewMs,
    historicalViewMs,
    timeToEditableCarrierMs,
  });
  return replayed;
}

function referenceRejection(factory, f) {
  const peer = factory().load(f.prefix.bytes);
  const prior = peer.encode();
  const revision = peer.readOrdinaryTextRange(inline, 0, 0).revision;
  const semanticError = /Authored run differs from the exact operation prefix/;
  assert.throws(() => {
    const changes = A.getAllChanges(A.load(f.malformed));
    factory().load(A.save(A.applyChanges(A.init(), changes)[0]));
  }, semanticError);
  assert.throws(() => peer.mergeEncoded(f.bad.bytes), semanticError);
  assert.deepEqual(peer.encode(), prior);
  assert.equal(peer.readOrdinaryTextRange(inline, 0, 0).revision, revision);
  verifyPoint(peer, f.prefix, "after rejection");
  emit({
    kind: "malformed-control",
    authored: f.seed.heads,
    receiver: f.prefix.heads,
    originalOffset: 7,
    laterValidOffset: 8,
    sourceAnchor: f.bad.anchor,
    validPacketSha256: sha(f.bob.bytes),
    malformedPacketSha256: sha(f.bad.bytes),
    mergedMalformedSha256: sha(f.malformed),
    reason: semanticError.source,
    preservedHeads: heads(prior),
    sameRevision: true,
  });
}

function checkTrace(trace, input, checkpoint, mode, fork, rejectedHash) {
  const doc = A.load(input);
  const changes = A.getAllChanges(doc).map(dependencies);
  const expected = new Map(changes.map((c) => [c.hash, c.deps]));
  assert.ok(
    Array.isArray(trace.reused) &&
      Array.isArray(trace.validated) &&
      Array.isArray(trace.reconstructed),
  );
  for (const event of trace.validated) {
    assert.ok(expected.has(event.hash), "traced validation of foreign change");
    assert.deepEqual(
      [...event.deps].sort(),
      expected.get(event.hash),
      "actual validation dependencies",
    );
  }
  const checked = new Set(trace.validated.map((v) => v.hash));
  if (mode === "refused") {
    assert.deepEqual(trace.reused, [], "incompatible checkpoint reused");
    return;
  }
  if (mode === "replay") {
    assert.deepEqual(
      trace.reused,
      [],
      "fresh or incompatible checkpoint reuse",
    );
    if (!rejectedHash)
      for (const { hash } of changes)
        assert.ok(checked.has(hash), "missing full-history validation " + hash);
  } else {
    assert.ok(
      trace.reused.length,
      "checkpoint path did not reuse validated state",
    );
    for (const reuse of trace.reused) {
      assert.deepEqual([...reuse.heads].sort(), checkpoint.heads);
      assert.equal(reuse.validatorVersion, checkpoint.validatorVersion);
    }
    const suffix = A.getChangesSince(doc, checkpoint.heads).map(
      (change) => A.decodeChange(change).hash,
    );
    if (!fork) {
      assert.deepEqual(
        trace.validated.map((v) => v.hash),
        suffix,
        "linear recovery must advance in dependency order and validate only its suffix",
      );
    } else {
      assert.ok(
        trace.reconstructed.some(
          (h) => JSON.stringify([...h].sort()) === JSON.stringify(fork.heads),
        ),
        "Bob's authored dependencies were never reconstructed",
      );
      if (!rejectedHash)
        for (const hash of suffix)
          assert.ok(checked.has(hash), "missing fork suffix change " + hash);
    }
  }
  if (rejectedHash)
    assert.ok(
      checked.has(rejectedHash),
      "rejection must reach the forged command",
    );
}

async function recover(
  adapter,
  { factory, Native },
  {
    label,
    activePoint,
    input,
    tip,
    versions,
    checkpoint,
    source = "local",
    mode,
    fork,
    rejectedHash,
    mayRefuse = false,
  },
) {
  const active = factory().load(activePoint.bytes);
  const original = active.encode();
  const revision = active.readOrdinaryTextRange(inline, 0, 0).revision;
  const publications = [];
  function unchanged() {
    assert.deepEqual(active.encode(), original, "previous engine mutated");
    verifyPoint(active, activePoint, "previous engine");
    assert.equal(active.readOrdinaryTextRange(inline, 0, 0).revision, revision);
  }
  const start = performance.now();
  let timeToEditableCarrierMs = null;
  // Check the previous engine at observable event-loop turns until adoption. A
  // synchronous atomic swap may preserve the carrier's outer object identity.
  let visibilityError;
  let receipt;
  let observer = setImmediate(function observe() {
    if (publications.length) return;
    try {
      assert.equal(
        active.readOrdinaryTextRange(inline, 0, 0).revision,
        revision,
      );
      assert.deepEqual(material(active), activePoint.expected);
      observer = setImmediate(observe);
    } catch (error) {
      visibilityError = error;
    }
  });
  let result;
  try {
    result = await adapter.recover({
      factory,
      Native,
      nativeBytes: input.slice(),
      checkpoint,
      source,
      active,
      validatorVersion: adapter.validatorVersion,
      publish(visible) {
        // Observe the material actually visible at this callback, including an early intermediate engine.
        publications.push(visible);
        try {
          assert.ok(tip, "published malformed material");
          receipt = visible.carrier.readOrdinaryTextRange(inline, 0, 0);
          assert.ok(receipt);
          timeToEditableCarrierMs ??= performance.now() - start;
          if (visible.carrier !== active) unchanged();
          verifyPoint(visible.carrier, tip, "publication");
        } catch (error) {
          visibilityError = error;
          throw error;
        }
      },
    });
  } finally {
    clearImmediate(observer);
  }
  if (visibilityError) throw visibilityError;
  const refused = result.status === "recovery-error";
  const retained = [];
  let writableProbe;
  if (refused) {
    unchanged();
    assert.ok(rejectedHash || mayRefuse, "valid input recovery refused");
    assert.equal(publications.length, 0, "partial publication on rejection");
    assert.ok(
      typeof result.code === "string" && result.code.length,
      "missing typed recovery code",
    );
  } else {
    assert.equal(result.status, "editable");
    assert.ok(!rejectedHash, "malformed command accepted");
    assert.equal(publications.length, 1, "expected one atomic publication");
    for (const p of versions)
      retained.push(
        verifyPoint(await publications[0].materialize(p.heads), p, "candidate"),
      );
    writableProbe = checkWritable(
      factory,
      publications[0].carrier,
      tip,
      receipt,
    );
  }
  checkTrace(
    result.trace,
    input,
    checkpoint,
    refused && mayRefuse ? "refused" : mode,
    fork,
    rejectedHash,
  );
  for (const key of [
    "nativeDecodeMs",
    "coeditValidationMs",
    "historicalViewMs",
  ])
    assert.ok(
      Number.isFinite(result.timings[key]) && result.timings[key] >= 0,
      key,
    );
  emit({
    kind: "checkpoint-candidate",
    writableProbe,
    label,
    source,
    status: result.status,
    code: result.code,
    detail: result.detail,
    publications: publications.length,
    checkpointBytes: checkpoint?.bytes.length ?? 0,
    checkpointHeads: checkpoint?.heads,
    checkpointValidator: checkpoint?.validatorVersion,
    inputSha256: sha(input),
    checkpointSha256: checkpoint ? sha(checkpoint.bytes) : null,
    retainedNativeBytes: input.length,
    validatorVersion: adapter.validatorVersion,
    timings: result.timings,
    timeToEditableCarrierMs,
    trace: result.trace,
    retained,
  });
}

async function run() {
  const args = process.argv.slice(2);
  const nativeRecordBytes = args.at(-1) === "--all-bytes" ? "all" : false;
  if (nativeRecordBytes) args.pop();
  assert.ok(
    !args.length || (args.length === 2 && args[0] === "--adapter"),
    "Usage: node scripts/step3-unit10-recovery.mjs [--adapter PATH] [--all-bytes]",
  );
  const server = await createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true, include: [] },
    logLevel: "silent",
  });
  try {
    const [
      { createAutomergeImmutableRunCarrierFactory: make },
      { AutomergeImmutableRunDocument: Native },
      { commitRecordV1: commitRecord },
    ] = await Promise.all(
      ["automergeCarrier", "nativeDocument", "record"].map((m) =>
        server.ssrLoadModule("/qualification/step3/immutableRuns/" + m + ".ts"),
      ),
    );
    const compare = (a, b) => a.localeCompare(b);
    const factory = (openActor) =>
      make(
        { encode: (x) => x, decode: (x) => x },
        { compare, comparePrimary: compare },
        {
          purePositionDecoder: true,
          paragraphRoutingVersion: 3,
          openActor,
          nativeRecordBytes,
        },
      );
    const api = { factory, Native, commitRecord };
    const f = makeFixture(api);
    const opened = Native.load(f.seed.bytes);
    assert.equal(opened.layout, expectedLayout(nativeRecordBytes));
    api.providerPrototype = Object.getPrototypeOf(opened.activate().provider);
    const linear = [f.seed, f.prefix, f.middle, f.end],
      fork = [f.seed, f.prefix, f.bob, f.merged];
    emit({
      kind: "recovery-fixture",
      nativeLayout: opened.layout,
      actors: f.actors,
      points: [...linear, f.bob, f.merged].map(({ name, heads, bytes }) => ({
        name,
        heads,
        sha256: sha(bytes),
        size: bytes.length,
      })),
    });
    const adapter = args.length
      ? await import(pathToFileURL(resolve(args[1])))
      : null;
    if (adapter) {
      assert.ok(
        typeof adapter.validatorVersion === "string" &&
          adapter.validatorVersion.length,
        "The recovery adapter must export a validatorVersion string",
      );
      for (const entry of ["checkpoint", "recover"])
        assert.equal(
          typeof adapter[entry],
          "function",
          "Missing adapter function " + entry,
        );
    }
    const identity = adapter
      ? {
          adapterSha256: sha(readFileSync(resolve(args[1]))),
          validatorVersion: adapter.validatorVersion,
        }
      : {};
    for (const scenario of [2, 3, 4]) {
      let candidateOperation;
      try {
        const branching = scenario === 3;
        const tip = branching ? f.merged : f.end;
        const versions = branching ? fork : linear;
        const replayed = fullReplay(api, tip, versions);
        if (scenario === 2) {
          const noReuse = {
            validated: replayed,
            reused: [],
            reconstructed: [],
          };
          assert.throws(
            () =>
              checkTrace(
                noReuse,
                tip.bytes,
                { heads: f.prefix.heads },
                "resume",
              ),
            /checkpoint path did not reuse validated state/,
          );
          emit({
            kind: "replay-only-negative-control",
            status: "rejected-as-resume",
            replayedNativeChanges: replayed.length,
            reusedCheckpoints: 0,
            checkpointHeads: f.prefix.heads,
          });
        }
        if (scenario !== 2) referenceRejection(factory, f);
        if (!adapter) {
          emit({
            scenario,
            status: "blocked",
            detail:
              "Full replay and fixture checks passed. Validated checkpoint recovery requires a candidate adapter (--adapter PATH).",
          });
          continue;
        }
        const { validatorVersion } = adapter;
        candidateOperation = "create validated checkpoint";
        const bytes = await adapter.checkpoint({
          factory,
          Native,
          nativeBytes: f.prefix.bytes.slice(),
          validatorVersion,
        });
        assert.ok(
          bytes instanceof Uint8Array && bytes.length,
          "empty local checkpoint",
        );
        const checkpoint = { bytes, heads: f.prefix.heads, validatorVersion };
        const base = {
          input: tip.bytes,
          tip,
          versions,
          activePoint: f.prefix,
          checkpoint,
          mode: "resume",
        };
        const attempt = (label, options) => {
          candidateOperation = label;
          return recover(adapter, api, { ...base, ...options, label });
        };
        if (scenario === 2) await attempt("linear suffix", {});
        if (scenario === 3) {
          await attempt("old fork", { fork: f.seed });
          await attempt("malformed fork", {
            input: f.malformed,
            tip: null,
            fork: f.seed,
            rejectedHash: heads(f.bad.bytes)[0],
          });
        }
        if (scenario === 4) {
          await attempt("compatible local checkpoint control", {});
          for (const [label, patch] of [
            [
              "incompatible validator",
              { validatorVersion: validatorVersion + "-incompatible" },
            ],
            ["mismatched native heads", { heads: f.middle.heads }],
          ])
            await attempt(label, {
              checkpoint: { ...checkpoint, ...patch },
              mode: "replay",
              mayRefuse: true,
            });
          await attempt("fresh import", {
            source: "fresh-import",
            checkpoint: null,
            mode: "replay",
          });
          await attempt("fresh import with external checkpoint hint", {
            source: "fresh-import",
            mode: "replay",
          });
          await attempt("malformed fresh import", {
            input: f.malformed,
            tip: null,
            source: "fresh-import",
            checkpoint: null,
            mode: "replay",
            rejectedHash: heads(f.bad.bytes)[0],
          });
        }
        emit({
          scenario,
          status: "pass",
          ...identity,
          detail:
            "Candidate recovery matched independently asserted full replay and visibility checks.",
        });
      } catch (error) {
        const missingModule = [
          "MODULE_NOT_FOUND",
          "ERR_MODULE_NOT_FOUND",
        ].includes(error?.code);
        const mismatch =
          !missingModule &&
          (candidateOperation !== undefined || error instanceof AssertionError);
        const message = error?.message ?? String(error);
        emit({
          scenario,
          status: mismatch ? "fail" : "blocked",
          detail: candidateOperation
            ? candidateOperation + ": " + message
            : message,
          ...identity,
        });
        console.error(error);
        if (process.exitCode !== 1) process.exitCode = mismatch ? 2 : 1;
      }
    }
  } finally {
    await server.close();
  }
}

try {
  await run();
} catch (error) {
  console.error(error);
  for (const scenario of [2, 3, 4])
    emit({
      scenario,
      status: "blocked",
      detail: "Recovery setup incomplete: " + error.message,
    });
  process.exitCode = 1;
}
