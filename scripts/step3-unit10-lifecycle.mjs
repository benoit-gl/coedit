// Run each lifecycle at the original old-space setting in a fresh process. A
// bounded full-replay control remains available before checkpoint equivalence.
import { expectedLayout } from "../qualification/step3/comparison/unit10Storage.mjs";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { performance } from "node:perf_hooks";
import { parseArgs } from "node:util";
import { sourceIdentity } from "./step3-native-publication-worker.mjs";
import {
  qualificationCandidateSha256,
  sha256,
} from "./step3-unit10-lifecycle-recovery.mjs";

const { values } = parseArgs({
  options: {
    out: { type: "string" },
    "all-bytes": { type: "boolean" },
    prerequisites: { type: "string" },
    adapter: { type: "string" },
    h500: { type: "boolean" },
    "native-trace": { type: "boolean" },
    "full-history": { type: "boolean" },
  },
});
if (!values.out) throw Error("--out requires a new evidence directory");
const root = resolve(import.meta.dirname, ".."),
  out = resolve(values.out);
mkdirSync(out);
const jsonl = (path) =>
  existsSync(path)
    ? readFileSync(path, "utf8")
        .trim()
        .split("\n")
        .filter(Boolean)
        .map((v) => JSON.parse(v))
    : [];
const prereqs = values.prerequisites
  ? jsonl(resolve(values.prerequisites))
  : [];
const adapterFile = values.adapter && resolve(values.adapter);
const manifest = sourceIdentity();
const byteArgs = values["all-bytes"] ? ["--all-bytes"] : [];
const nativeLayout = expectedLayout(values["all-bytes"] ? "all" : false);
const candidateSha256 = qualificationCandidateSha256(manifest, nativeLayout);
const passed = [1, 2, 3, 4].every((n) => {
  const rows = prereqs.filter((r) => r.scenario === n);
  return (
    rows.length === 1 &&
    rows[0].status === "pass" &&
    rows[0].nativeLayout === nativeLayout &&
    rows[0].candidateSha256 === candidateSha256
  );
});
// A receipt can outlive an imported adapter helper. Exercise the present adapter
// in a fresh process before spending either long-history budget on that receipt.
const recoveryRows = prereqs.filter((r) => [2, 3, 4].includes(r.scenario));
const adapter =
  passed && adapterFile && existsSync(adapterFile)
    ? {
        adapterSha256: sha256(readFileSync(adapterFile)),
        validatorVersion: recoveryRows[0].validatorVersion,
      }
    : undefined;
const matches =
  adapter &&
  typeof adapter.validatorVersion === "string" &&
  adapter.validatorVersion.length > 0 &&
  recoveryRows.every(
    (r) =>
      r.adapterSha256 === adapter.adapterSha256 &&
      r.validatorVersion === adapter.validatorVersion,
  );
const revalidation = matches ? freshRecovery() : undefined;
const gated = revalidation?.status === "pass";

const candidate = gated
  ? nativeLayout + " with supplied checkpoint recovery"
  : nativeLayout + " with full replay";
writeFileSync(
  join(out, "profile.json"),
  JSON.stringify(
    {
      candidate,
      argv: process.argv.slice(2),
      node: process.version,
      effectiveRecoveryAdapter: gated
        ? {
            sha256: adapter.adapterSha256,
            validatorVersion: adapter.validatorVersion,
          }
        : null,
      prerequisites: prereqs.map(({ scenario, status }) => ({
        scenario,
        status,
      })),
      candidateSha256,
      revalidation,
      manifest,
    },
    null,
    2,
  ),
);
function child(name, script, args, stdoutPath) {
  const start = performance.now();
  const log = openSync(join(out, name + ".log"), "wx");
  const stdout = stdoutPath ? openSync(stdoutPath, "wx") : log;
  try {
    const r = spawnSync(
      process.execPath,
      ["--max-old-space-size=2048", join(root, "scripts", script), ...args],
      { cwd: root, stdio: ["ignore", stdout, log] },
    );
    return {
      exit: r.status,
      signal: r.signal,
      wallMs: performance.now() - start,
      ...(r.error ? { error: r.error.message } : {}),
    };
  } finally {
    if (stdoutPath) closeSync(stdout);
    closeSync(log);
  }
}
function freshRecovery() {
  const journal = join(out, "fresh-recovery.jsonl");
  const run = child(
    "fresh-recovery",
    "step3-unit10-recovery.mjs",
    ["--adapter", adapterFile, ...byteArgs],
    journal,
  );
  let scenarios;
  try {
    scenarios = jsonl(journal).filter((r) => [2, 3, 4].includes(r.scenario));
  } catch (error) {
    return {
      run,
      status: "blocked",
      detail: "Incomplete fresh recovery journal: " + error.message,
    };
  }
  const complete = [2, 3, 4].every((n) => {
    const rows = scenarios.filter((r) => r.scenario === n);
    return (
      rows.length === 1 &&
      rows[0].status === "pass" &&
      rows[0].adapterSha256 === adapter.adapterSha256 &&
      rows[0].validatorVersion === adapter.validatorVersion
    );
  });
  const status = scenarios.some((r) => r.status === "fail")
    ? "fail"
    : complete && run.exit === 0
      ? "pass"
      : "blocked";
  return { run, status, scenarios };
}
function lifecycle(history) {
  const name = history ? "same-gap-history-" + history : "baseline";
  const path = join(out, name + ".jsonl");
  const run = child(name, "step3-immutable-runs.mjs", [
    "--unit10-versioned",
    ...byteArgs,
    "--case",
    name,
    "--out",
    path,
    ...(gated ? ["--unit10-recovery", adapterFile] : []),
  ]);
  const data = jsonl(path),
    phases = jsonl(path + ".phases.jsonl");
  const end = phases.filter((p) => p.event === "end");
  const complete =
    run.exit === 0 &&
    data.at(-1)?.complete === true &&
    data.at(-1)?.semanticsVerified === true;
  if (complete) {
    assert.equal(
      data.find((r) => r.kind === "setup").nativeLayout,
      nativeLayout,
    );
    assert.equal(
      data.find((r) => r.kind === "header").configuration
        .paragraphRoutingVersion,
      3,
    );
    assert.ok(
      phases.every((r) => r.heapLimitBytes === 2348810240),
      "effective V8 heap differs from archive",
    );
    for (const label of [
      "initial-load",
      "first-after-reopen",
      "following-after-reopen",
      "save",
      "lifecycle-load",
      "capture",
      "materialize",
      "restore",
      "peer-load",
      "peer-edit",
      "peer-save",
      "merge",
      "first-after-transition",
      "following-edit",
      "retained-and-effect-oracles",
    ])
      assert.ok(
        end.some((r) => r.label === label),
        "missing phase " + label,
      );
    if (gated)
      for (const label of ["initial-load", "lifecycle-load", "peer-load"])
        assert.equal(
          end.find((r) => r.label === label).recovery.adapterSha256,
          adapter.adapterSha256,
        );
  }
  return {
    history,
    ...run,
    complete,
    lastPhase: phases.at(-1)?.label,
    peakRssKiB: end.length ? Math.max(...phases.map((r) => r.maxRssKiB)) : null,
    heapLimitBytes: phases[0]?.heapLimitBytes,
    encodedBytes: end.find((r) => r.label === "save")?.encodedBytes,
    verifiedEffects: end.find((r) => r.label === "retained-and-effect-oracles")
      ?.verifiedEffects,
    phaseMs: Object.fromEntries(
      end.filter((r) => Number.isFinite(r.ms)).map((r) => [r.label, r.ms]),
    ),
  };
}
let failed = false;
const emit = (scenario, status, detail, extra) => {
  if (status === "fail") failed = true;
  console.log(
    JSON.stringify({
      scenario,
      status,
      detail:
        revalidation && !gated
          ? `Fresh bounded recovery recheck: ${revalidation.status}. ${detail}`
          : detail,
      candidate,
      revalidation,
      ...extra,
    }),
  );
};
try {
  const long = gated && values["full-history"];
  const h500Control = values.h500 && !(revalidation && !gated);
  const cases = [lifecycle(long || h500Control ? 500 : 0)];
  if (long && cases[0].complete) cases.push(lifecycle(5000));
  const complete = cases.every((c) => c.complete);
  const status = !complete ? "fail" : long ? "pass" : "blocked";
  emit(
    5,
    status,
    !complete
      ? "Lifecycle worker failed or stopped before the retained-material and effect oracles."
      : long
        ? "Both history lengths completed on the checkpoint recovery path at the original heap and overlapping carrier lifetimes."
        : gated
          ? "Run --full-history to exercise both 500 and 5000 edits on this checkpoint candidate."
          : "The full-replay control completed. The long-history comparison requires a checkpoint adapter that passes the bounded recovery and paragraph cases.",
    { cases },
  );
} catch (error) {
  emit(5, "fail", error.message, {});
}
try {
  const path = join(out, "ordinary-work.jsonl");
  const tracing = gated && values["native-trace"];
  const run = child("ordinary-work", "step3-unit10-lifecycle-work.mjs", [
    path,
    gated ? adapterFile : "",
    tracing ? "--native-trace" : "",
    ...byteArgs,
  ]);
  const rows = jsonl(path);
  assert.equal(
    run.exit,
    0,
    "ordinary-work worker did not exit successfully; inspect ordinary-work.log",
  );
  assert.equal(rows.at(-1)?.kind, "complete");
  const intervals = rows.filter((r) => r.kind === "interval");
  const edits = intervals.filter((r) => /^(first|following)-/.test(r.phase));
  const verifiedFixtures = tracing ? 12 : 6;
  assert.equal(
    rows.filter((r) => r.kind === "verified").length,
    verifiedFixtures,
  );
  assert.equal(edits.length, verifiedFixtures * 4);
  const inbound = intervals.filter((r) => r.phase === "peer-merge");
  assert.equal(inbound.length, verifiedFixtures);
  const sweeps = [...edits, ...inbound].filter(
    ({ counters: c, dimension, size, phase, route }) =>
      (phase === "peer-merge" &&
        (route !== "project" ||
          c.activationCalls > 0 ||
          c.validations > 0 ||
          c.generationProjections > 0 ||
          c.fullSnapshots > 0)) ||
      c.copiedUnrelatedIds > 0 ||
      c.enumeratedUnrelatedIds > 0 ||
      c.closureUnrelatedRecords > 0 ||
      (c.fullSnapshots > 0 && dimension === "unrelated-state" && size > 0),
  );
  if (tracing) {
    assert.equal(rows.filter((row) => row.kind === "native-binding").length, 1);
    assert.ok(
      edits.every((row) => row.nativeEntries?.[106] && row.nativeEntries[117]),
    );
  }
  const rewrites = edits.filter((row) => row.nativeEntries?.[749]);
  const registrations = edits.filter((row) => row.nativeEntries?.[119]);
  const unexpected =
    registrations.some((row) => row.phase !== "first-after-reopen") ||
    rewrites.some(
      (row) =>
        row.registration !== "lower" ||
        row.phase !== "first-after-reopen" ||
        !row.nativeEntries[119] ||
        !row.nativeEntries[749].stack[1]?.name.endsWith("::insert_actor"),
    );
  if (tracing) {
    for (const registration of ["lower", "generated"]) {
      const first = registrations.filter(
        (r) =>
          r.registration === registration && r.phase === "first-after-reopen",
      );
      assert.equal(first.length, 6, "missing first-use registration control");
    }
    assert.equal(
      rewrites.filter(
        (r) => r.registration === "lower" && r.phase === "first-after-reopen",
      ).length,
      6,
      "missing lower-sorting rewrite control",
    );
  }
  // Registration is a separately measured exception only on a fresh writer.
  // Selected native entry probes cannot certify absence of other sweeps.
  const status = sweeps.length || unexpected ? "fail" : "blocked";
  emit(
    6,
    status,
    unexpected
      ? "Unexpected registration or actor rewrite outside the lower-sorting first-use control."
      : sweeps.length
        ? "An ordinary edit enumerated or copied unrelated fixture state."
        : tracing
          ? "First-use registration isolated. Other native work and ordinary inbound feedback still require qualification."
          : gated
            ? "Attributing native work requires the pinned WASM trace."
            : "Locality requires a qualified checkpoint writer and native traces.",
    {
      run,
      dimensions: {
        "unrelated-state": [0, 4, 16],
        "target-history": [0, 4, 16],
      },
      selectedChecks: sweeps.length ? "fail" : "pass",
      firstUseRegistrations: registrations.length,
      ordinaryInbound: inbound.map(
        ({ dimension, size, registration, counters, route }) => ({
          route,
          nativeForks: counters.backend.fork ?? 0,
          materializations: counters.backend.materialize ?? 0,
          indexVisits: counters.indexVisits,
          dimension,
          size,
          registration,
          validationInputRecords: counters.validationInputRecords,
          fullSnapshots: counters.fullSnapshots,
          enumeratedUnrelatedIds: counters.enumeratedUnrelatedIds,
        }),
      ),
      actorRewriteIntervals: rewrites.map(
        ({ dimension, size, phase, registration }) => ({
          registration,
          dimension,
          size,
          phase,
        }),
      ),
      requiredForLocality:
        "Check recurring local work and receipt-to-frame feedback as unrelated state grows.",
      verifiedFixtures,
      editIntervals: edits.length,
      editPublications: edits.reduce(
        (n, r) => n + r.counters.nativePublications,
        0,
      ),
      sweepIntervals: sweeps.map(
        ({ dimension, size, phase, registration }) => ({
          registration,
          dimension,
          size,
          phase,
        }),
      ),
      scope:
        "Complete ordinary editor commands and cold validation. JS-to-WASM binding calls, protocol records, source-index visits and JS copy sources are observed. " +
        (tracing
          ? "Selected WASM function entries only. No allocation or instruction counts."
          : "Internal WASM instructions and allocations are unmeasured."),
    },
  );
} catch (error) {
  emit(6, "fail", error.message, {});
}
if (failed) process.exitCode = 2;
