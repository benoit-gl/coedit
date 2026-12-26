import assert from "node:assert/strict";
import {
  sustainedTape,
  receiptObservations,
} from "../qualification/step3/comparison/unit10Tape.mjs";
import { expectedLayout } from "../qualification/step3/comparison/unit10Storage.mjs";

import { frameSummary } from "./step3-unit10-browser-grading.mjs";

function intervals(values) {
  return values.slice(1).map((at, i) => at - values[i]);
}

// Sample the queue just after each scheduled arrival. A callback at or before
// the deadline has drained. Count the newly due input if still outstanding.
export function queuePeaks(deadlines, completions) {
  assert(deadlines.length && deadlines.length === completions.length);
  const done = [...completions].sort((a, b) => a - b);
  assert(done.every(Number.isFinite));
  const peaks = [0, 0, 0, 0];
  let drained = 0;
  for (const [i, at] of deadlines.entries()) {
    while (drained < done.length && done[drained] <= at) drained++;
    const quarter = Math.floor((i * 4) / deadlines.length);
    peaks[quarter] = Math.max(peaks[quarter], i + 1 - drained);
  }
  return peaks;
}

function burst(trial) {
  const {
    keys: { alice },
    driver,
    remote,
    frameTimes,
    backlog,
  } = trial;
  const tape = sustainedTape(trial.sustain);
  assert.equal(driver.length, tape.length);
  assert.equal(alice.length, tape.length);
  assert.equal(remote.length, trial.local ? 0 : trial.sustain);
  const observation = receiptObservations(remote, alice);
  assert(!observation.incomplete);
  assert(
    remote.every(
      (r) =>
        r.route === "project" &&
        r.receiver === "alice" &&
        r.effects.length === 1 &&
        Number.isFinite(r.visibilityMs) &&
        r.visibilityMs === r.frameAt - r.receiptAt,
    ),
  );
  const deadlines = driver.map((row) => row.scheduledAt);
  assert(
    intervals(deadlines).every((d) => Math.abs(d - trial.cadence) < 0.001),
  );
  const lastInput = alice.at(-1).frameAt ?? alice.at(-1).keydownAt;
  const frameGaps = intervals(frameTimes).filter(
    (_, i) => frameTimes[i + 1] >= deadlines[0] && frameTimes[i] <= lastInput,
  );
  assert(frameGaps.length);
  const rows = alice.map((key, i) => {
    const planned = tape[i];
    for (const field of ["key", "effect", "op"]) {
      assert.equal(driver[i][field], planned[field]);
      assert.equal(key[field], planned[field]);
    }
    assert(
      key.matched &&
        key.shift === planned.shift &&
        key.editing === planned.editing,
    );
    assert.deepEqual(key.selection, planned.selection);
    const { keydownAt, publishedAt, domAt, frameAt, feedbackMs, storedAt } =
      key;
    assert(
      [deadlines[i], driver[i].issuedAt, keydownAt].every(Number.isFinite),
    );
    if (key.editing)
      assert(
        Number.isFinite(storedAt) &&
          publishedAt >= keydownAt &&
          storedAt >= publishedAt,
      );
    else assert(publishedAt === undefined && storedAt === undefined);
    if (frameAt !== undefined) {
      assert(
        !key.superseded &&
          Number.isFinite(frameAt) &&
          domAt >= keydownAt &&
          frameAt >= domAt,
      );
      assert.equal(feedbackMs, frameAt - keydownAt);
    } else assert.equal(feedbackMs, undefined);
    return {
      operation: key.op,
      issued: driver[i].issuedAt - deadlines[i],
      wait: keydownAt - deadlines[i],
      publication: key.editing ? publishedAt - keydownAt : null,
      dom: domAt === undefined ? null : domAt - keydownAt,
      feedback: feedbackMs,
      stored: key.editing ? storedAt - keydownAt : null,
      superseded: !!key.superseded,
    };
  });
  const edits = alice.filter((k) => k.editing);
  const finite = rows.filter((k) => Number.isFinite(k.feedback));
  const last = deadlines.at(-1);
  const drain = (values) =>
    Math.max(0, ...values.filter(Number.isFinite).map((v) => v - last));
  const scheduled = driver.filter((k) => k.effect).map((k) => k.scheduledAt);
  const frames = alice.map((k) => k.frameAt).filter(Number.isFinite);
  return {
    rows,
    summary: {
      iteration: trial.iteration,
      inputs: rows.length,
      edits: edits.length,
      frames: finite.length,
      coalesced: rows.filter((k) => k.superseded).length,
      late: backlog.missedIssueDeadlines,
      peakDriver: backlog.maxDriverBacklog,
      pending: queuePeaks(
        deadlines,
        alice.map((k) => k.keydownAt),
      ),
      publishing: queuePeaks(
        scheduled,
        edits.map((k) => k.publishedAt),
      ),
      storing: queuePeaks(
        scheduled,
        edits.map((k) => k.storedAt),
      ),
      maxIssue: Math.max(...rows.map((k) => k.issued)),
      maxWait: Math.max(...rows.map((k) => k.wait)),
      maxPublication: Math.max(
        ...edits.map((k) => k.publishedAt - k.keydownAt),
      ),
      maxFeedback: finite.length
        ? Math.max(...finite.map((k) => k.feedback))
        : null,
      maxGap: Math.max(...frameGaps),
      maxObservedInterval:
        frames.length > 1 ? Math.max(...intervals(frames)) : null,
      maxRemote: remote.length
        ? Math.max(...remote.map((r) => r.visibilityMs))
        : null,
      frameDrain: drain(frames),
      storeDrain: drain(edits.map((k) => k.storedAt)),
      totalDrain: backlog.drainAfterLastDeadlineMs,
    },
  };
}

// One invocation covers exactly one growth point, cadence and delivery
// schedule. Never pool timings across modes or silently drop a failed trial.
export function continuousFeedback(report) {
  const { subcases, method } = report;
  assert.equal(report.status, "pass");
  assert(!report.runnerErrors?.length);
  assert(method.measuredRepetitionsPerCell >= 1 && method.warmupsPerCell === 1);
  assert.equal(subcases.length, method.measuredRepetitionsPerCell + 1);
  const cell = subcases[1];
  assert(Number.isSafeInteger(cell.sustain) && cell.sustain > 0);
  assert([60, 80].includes(cell.cadence));
  assert(["local", "peer", "delayed"].includes(method.incoming));
  for (const [i, trial] of subcases.entries()) {
    assert(
      trial.status === "pass" && !trial.errors.length && !trial.incomplete,
    );
    assert(
      trial.checks.keySequence &&
        trial.checks.reopened &&
        trial.checks.alice &&
        trial.checks.writersRetained &&
        trial.checks.ordinaryProjection &&
        Object.values(trial.checks).every(Boolean),
    );
    assert.equal(trial.iteration, i);
    assert.equal(trial.warmup, i === 0);
    assert.equal(
      trial.sustain,
      i === 0 ? Math.min(3, cell.sustain) : cell.sustain,
    );
    assert.equal(trial.local, method.incoming === "local");
    assert.equal(trial.delayed, method.incoming === "delayed");
    assert.equal(trial.cadence, cell.cadence);
    assert.deepEqual(trial.growth, report.growth);
    assert.equal(trial.delay.delivery, trial.delayed ? 220 : 0);
    assert.equal(trial.delay.persist, trial.delayed ? 120 : 0);
    assert.equal(trial.nativeRecordBytes, cell.nativeRecordBytes);
    assert.equal(trial.nativeLayout, expectedLayout(cell.nativeRecordBytes));
  }
  const bursts = subcases.map(burst).slice(1);
  const rows = bursts.flatMap((b) => b.rows);
  const ranks = [...new Set(rows.map((k) => k.operation))].map((operation) => {
    const samples = rows
      .filter((k) => k.operation === operation)
      .map((k) => k.feedback);
    return { operation, ...frameSummary(samples, true) };
  });
  return { bursts, ranks };
}
