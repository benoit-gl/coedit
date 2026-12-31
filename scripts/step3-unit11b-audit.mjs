// From the repository root, supply one or more extracted axis directories.
// Rebuild the compact comparison only from a full schedule of completed journals.
// An incomplete peer observation stays incomplete. An absent burst is an error.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { operationRanks, summarize } from "./step3-unit10b-report.mjs";
import {
  dispatchStages,
  headroom,
  integratedCells,
  pairedRows,
} from "./step3-unit11b-report.mjs";

const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
/** Recompute a single integrated burst from its unmodified journal. */
export function rebuildTrial(bytes, spec, journal) {
  const trial = JSON.parse(bytes.toString("utf8"));
  assert.deepEqual(trial.spec, spec);
  assert.equal(trial.stage, "done");
  assert.equal(trial.status, "pass");
  assert.deepEqual(trial.errors, []);
  const { samples, ...result } = summarize(spec, trial);
  const interval = result.ms.callbackGap.median;
  const row = {
    ...spec,
    ...result,
    journal,
    sha256: sha(bytes),
    expectedSha256: sha(JSON.stringify(trial.expected)),
    baseSha256: trial.baseSha256,
    status: trial.incomplete ? "incomplete" : "recorded",
    observedHz: interval > 0 ? 1000 / interval : null,
    headroom: headroom(samples, spec.cadence),
  };
  return {
    ...row,
    samples,
    feedback: trial.keys.alice.map((k) => k.feedbackMs),
  };
}

function verifyDirectory(directory) {
  const summary = JSON.parse(
    readFileSync(join(directory, "summary.json"), "utf8"),
  );
  const { planned, runs, profile } = summary;
  const cells = integratedCells(profile, planned[0].axis);
  assert.deepEqual(planned, cells.flat());
  assert.equal(runs.length, planned.length);
  assert(!summary.error);
  const peers = [],
    ranks = [];
  let index = 0;
  for (const cell of cells) {
    const bases = new Map(),
      expected = new Map();
    const trials = cell.map((spec) => {
      const stored = runs[index++];
      const journal = "burst-" + index + ".json";
      assert.equal(stored.journal, journal);
      const bytes = readFileSync(join(directory, journal));
      assert.equal(sha(bytes), stored.sha256, journal);
      const rebuilt = rebuildTrial(bytes, spec, journal);
      const { samples, feedback, ...row } = rebuilt;
      assert.deepEqual(JSON.parse(JSON.stringify(row)), stored, journal);
      for (const [map, key, digest] of [
        [bases, spec.carrier, row.baseSha256],
        [expected, spec.cycles, row.expectedSha256],
      ]) {
        assert.match(digest, /^[a-f0-9]{64}$/u);
        if (!map.has(key)) map.set(key, digest);
        assert.equal(map.get(key), digest);
      }
      return { ...row, samples, feedback };
    });
    peers.push(...pairedRows(cell, trials));
    ranks.push(...operationRanks(cell, trials));
  }
  assert.deepEqual(peers, summary.pairs);
  assert.deepEqual(JSON.parse(JSON.stringify(ranks)), summary.ranks);
  assert.equal(
    summary.complete,
    runs.every((r) => r.status === "recorded"),
  );
  assert.equal(summary.status, summary.complete ? "recorded" : "incomplete");
  return summary;
}

function row(pair, kind, data) {
  const observed = kind !== "yjs-minus-automerge";
  const timings = observed ? data.ms : data.pairedSamplesMs;
  const counts = (stage, factor) =>
    data.headroom?.find((h) => h.stage === stage && h.factor === factor)
      ?.atOrAboveInterval;
  const result = {
    axis: pair.axis,
    cadence: pair.cadence,
    delivery: pair.delivery,
    iteration: pair.iteration,
    firstCarrier: pair.firstCarrier,
    aliceFirst: pair.aliceFirst,
    series: kind,
    status: observed ? data.status : undefined,
    firstDispatch: data.first.keydownMs,
    firstPublish: data.first.publishMs,
    firstFeedback: data.first.frameMs,
    missingFrames: data.missingFrames,
    afterDeadline: data.afterNextDeadline,
    afterKeydown: data.afterNextKeydown,
    peerMissing: data.receiptFrames.missing,
    peerLate: data.receiptFrames.late,
    dispatchPeak: observed ? Math.max(...data.peaks.dispatch) : undefined,
    publicationPeak: observed ? Math.max(...data.peaks.publication) : undefined,
    gapMax: observed
      ? data.ms.callbackGap.observedMax
      : data.maximumCallbackGapMs,
    drain: data.drainMs,
    publish2x: counts("keydownToPublication", 2),
    publish3x: counts("keydownToPublication", 3),
    refresh2x: counts("receiptToRefresh", 2),
    refresh3x: counts("receiptToRefresh", 3),
    open: data.openMs[0],
    storedBytes: data.journalBytes,
    catchUp: data.catchUp.mergeMs,
    recovery: data.recoveryMs,
  };
  for (const interval of [
    "scheduledToKeydown",
    "scheduledToFrame",
    "keydownToFrame",
    "keydownToPublication",
    "receiptToRefresh",
    "receiptToFrame",
    "publicationToStorage",
    ...(timings.editorDispatch ? dispatchStages : []),
  ]) {
    for (const field of ["n", "missing", "median", "p99", "observedMax"])
      result[interval + "_" + field] = timings[interval][field];
  }
  return result;
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  const directories = process.argv.slice(2);
  if (!directories.length)
    throw Error(
      "Expected directories containing summary.json and burst journals",
    );
  const rows = [];
  for (const directory of directories) {
    const { runs, pairs } = verifyDirectory(directory);
    const byJournal = new Map(runs.map((run) => [run.journal, run]));
    for (const pair of pairs) {
      for (const name of ["yjs", "automerge"])
        rows.push(row(pair, name, byJournal.get(pair[name].journal)));
      rows.push(row(pair, "yjs-minus-automerge", pair.yjsMinusAutomerge));
    }
  }
  // All strings here are controlled by the schedule or the verified completion state.
  console.log(Object.keys(rows[0]).join(","));
  for (const item of rows)
    console.log(
      Object.values(item)
        .map((value) =>
          typeof value === "number" ? Number(value.toFixed(3)) : value,
        )
        .join(","),
    );
}
