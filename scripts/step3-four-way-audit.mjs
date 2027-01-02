// node scripts/step3-four-way-audit.mjs EXTRACTED_ARTIFACT NEW_DIRECTORY [--smoke] [--stalls [--raw]]
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import {
  editors,
  fourWayCells,
  controlSummary,
  verifyFourWay,
} from "./step3-four-way-report.mjs";
import { operationRanks, times } from "./step3-unit10b-report.mjs";
import { traceCells, traceEditors } from "./step3-stall-trace.mjs";
import { diagnose } from "./step3-stall-trace-report.mjs";
import { rebuildTrial } from "./step3-unit11b-audit.mjs";

const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const common = [
  "scheduledToIssue",
  "scheduledToKeydown",
  "scheduledToFrame",
  "keydownToFrame",
  "peerDueToReceipt",
  "receiptToRefresh",
  "receiptToFrame",
];

/** Subtract aligned observations before ranking. Never close a gap using the next key. */
export function pairedTimes(left, right) {
  assert.equal(left.length, right.length);
  return times(
    left.map((value, i) =>
      Number.isFinite(value) && Number.isFinite(right[i])
        ? value - right[i]
        : null,
    ),
  );
}

function replay(bytes, journal, spec, stored) {
  const trial = JSON.parse(bytes);
  assert.deepEqual(trial.spec, spec);
  assert.equal(trial.stage, "done");
  assert.equal(trial.status, "pass");
  assert.deepEqual(trial.errors, []);
  verifyFourWay(spec, trial);
  let rebuilt;
  if (spec.control) {
    const measured = controlSummary(trial);
    rebuilt = {
      ...spec,
      ...measured,
      status: trial.incomplete ? "incomplete" : "recorded",
      expectedSha256: sha(JSON.stringify(trial.expected)),
      observedHz: 1000 / measured.ms.callbackGap.median,
      journal,
      sha256: sha(bytes),
      feedback: trial.keys.alice.map((k) => k.feedbackMs),
    };
  } else rebuilt = rebuildTrial(bytes, spec, journal);
  const { samples, feedback, ...row } = rebuilt;
  assert.deepEqual(JSON.parse(JSON.stringify(row)), stored, journal);
  return { trial, row, samples, feedback, status: row.status };
}

function timingRow(samples, other) {
  const result = {};
  for (const name of common) {
    const t = other
      ? pairedTimes(samples[name], other[name])
      : times(samples[name]);
    for (const field of ["n", "missing", "median", "p99", "observedMax"])
      result[name + "_" + field] = t[field];
  }
  return result;
}

function observations({ row, samples, trial }) {
  const { axis, cadence, delivery, iteration, carrier, journal } = row;
  const first = trial.keys.alice[0];
  const key = first.keydownAt;
  return {
    axis,
    cadence,
    delivery,
    iteration,
    carrier,
    journal,
    status: row.status,
    missing: row.missingFrames,
    superseded: row.superseded,
    afterDeadline: row.afterNextDeadline,
    afterKeydown: row.afterNextKeydown,
    peerMissing: row.receiptFrames.missing,
    peerLate: row.receiptFrames.late,
    firstDispatch: samples.scheduledToKeydown[0],
    firstFeedback: first.feedbackMs,
    firstPublication: first.publishedAt - key,
    peakIssue: Math.max(...row.peaks.issue),
    peakDispatch: Math.max(...row.peaks.dispatch),
    peakPublication: row.control ? null : Math.max(...row.peaks.publication),
    peakStorage: row.control ? null : Math.max(...row.peaks.storage),
    gapMax: row.ms.callbackGap.observedMax,
    hz: row.observedHz,
    drain: row.drainMs,
    clockRtt: trial.calibration.rtt,
    ...timingRow(samples),
    appliedMax: row.ms.keydownToApplied?.observedMax,
    publishMax: row.ms.keydownToPublication?.observedMax,
    dispatchEndMax: row.ms.keydownToDispatchEnd?.observedMax,
    storageMax: row.ms.publicationToStorage?.observedMax,
  };
}

function interruptions({ trial, row }) {
  const { axis, cadence, delivery, carrier, journal, warmup } = row;
  const keys = trial.keys.alice;
  return keys.flatMap((k, i) => {
    const driver = trial.driver[i];
    const start = driver.scheduledAt;
    if (
      k.frameAt !== undefined &&
      !(k.frameAt > trial.driver[i + 1]?.scheduledAt)
    )
      return [];
    const end = k.frameAt ?? keys[i + 1].keydownAt;
    const span =
      trial.longAnimationFrames?.filter(
        (f) => f.startTime <= end && f.startTime + f.duration >= start,
      ) ?? [];
    return [
      {
        axis,
        cadence,
        delivery,
        carrier,
        journal,
        warmup,
        key: i + 1,
        op: k.op,
        issue: driver.issuedAt - start,
        keydown: k.keydownAt - start,
        applied: k.appliedAt - start,
        published: k.publishedAt - start,
        dispatchEnd: k.dispatch?.completedAt - start,
        dom: k.domAt - start,
        frame: k.frameAt - start,
        nextKeydown: keys[i + 1]?.keydownAt - start,
        longestOverlap: span.length
          ? Math.max(...span.map((f) => f.duration))
          : null,
        clockRtt: trial.calibration.rtt,
      },
    ];
  });
}

function csv(rows) {
  const lines = [Object.keys(rows[0])];
  for (const row of rows) {
    assert.deepEqual(Object.keys(row), lines[0]);
    lines.push(
      Object.values(row).map((v) => {
        if (typeof v === "number")
          return Number.isFinite(v) ? Number(v.toFixed(3)) : "";
        assert(!/[,\r\n"]/.test(String(v)));
        return v;
      }),
    );
  }
  return lines.map((line) => line.join(",")).join("\n") + "\n";
}

/** Audit one serial job, including every warmup and every repeated condition. */
export function audit(directory, profile, tracing = false, raw = false) {
  assert(!raw || tracing);
  const participants = tracing ? traceEditors : editors;
  const traces = [],
    windows = [];
  const summary = JSON.parse(readFileSync(join(directory, "summary.json")));
  assert.equal(tracing ? summary.stalls : summary.fourWay, true);
  assert.equal(summary.profile, profile);
  const cells = tracing ? traceCells(profile) : fourWayCells(profile);
  assert.deepEqual(summary.planned, cells.flat());
  assert.equal(summary.runs.length, summary.planned.length);
  assert(!summary.error);
  const ranks = [],
    absolute = [],
    differences = [],
    stalls = [],
    processing = [];
  let index = 0;
  for (const cell of cells) {
    const condition = tracing ? { storage: cell[0].storage } : {};
    const bases = new Map(),
      expected = new Map();
    const group = cell.map((spec) => {
      const stored = summary.runs[index++];
      const journal = "burst-" + index + ".json";
      const run = replay(
        readFileSync(join(directory, journal)),
        journal,
        spec,
        stored,
      );
      if (!spec.control) {
        for (const [map, key, hash] of [
          [bases, spec.carrier, stored.baseSha256],
          [expected, spec.cycles, stored.expectedSha256],
        ]) {
          if (!map.has(key)) map.set(key, hash);
          assert.equal(map.get(key), hash);
        }
      }
      if (tracing) {
        const diagnosis = diagnose(
          run.trial,
          journal,
          raw ? readFileSync(join(directory, journal + ".gz")) : undefined,
        );
        traces.push(diagnosis.summary);
        windows.push(...diagnosis.details);
      }
      for (const issue of interruptions(run))
        stalls.push({ ...condition, ...issue });
      if (!spec.warmup) {
        absolute.push({ ...condition, ...observations(run) });
        for (const stage of stored.headroom ?? [])
          processing.push({
            ...condition,
            journal,
            carrier: spec.carrier,
            ...stage,
          });
      }
      return run;
    });
    ranks.push(
      ...operationRanks(cell, group, participants).map((r) => ({
        ...condition,
        ...r,
      })),
    );
    for (const iteration of [1, 2]) {
      const runs = group.filter((r) => r.row.iteration === iteration);
      const { axis, cadence, delivery } = cell[0];
      for (const [i, left] of participants.entries()) {
        const a = runs.find((r) => r.row.carrier === left);
        for (const right of participants.slice(0, i)) {
          const b = runs.find((r) => r.row.carrier === right);
          differences.push({
            ...condition,
            axis,
            cadence,
            delivery,
            iteration,
            left,
            right,
            leftJournal: a.row.journal,
            rightJournal: b.row.journal,
            missing: a.row.missingFrames - b.row.missingFrames,
            ...timingRow(a.samples, b.samples),
          });
        }
      }
    }
  }
  assert.deepEqual(JSON.parse(JSON.stringify(ranks)), summary.ranks);
  assert.equal(
    summary.complete,
    summary.runs.every((r) => r.status === "recorded"),
  );
  assert.equal(summary.status, summary.complete ? "recorded" : "incomplete");
  const operations = ranks.map((r) => ({
    ...(tracing ? { storage: r.storage } : {}),
    axis: r.axis,
    cadence: r.cadence,
    delivery: r.delivery,
    carrier: r.carrier,
    operation: r.operation,
    complete: r.complete,
    scheduled: r.scheduled,
    observed: r.observed,
    missing: r.missing,
    p90lower: r.p90.lowerMs,
    p90upper: r.p90.upperMs,
    p99lower: r.p99.lowerMs,
    p99upper: r.p99.upperMs,
  }));
  return {
    absolute,
    differences,
    stalls,
    operations,
    processing,
    ...(tracing ? { traces, windows } : {}),
  };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      smoke: { type: "boolean" },
      stalls: { type: "boolean" },
      raw: { type: "boolean" },
    },
  });
  assert.equal(positionals.length, 2);
  const [source, target] = positionals;
  const profile = values.smoke ? "smoke" : "full";
  const tables = audit(source, profile, values.stalls, values.raw);
  mkdirSync(target);
  for (const [name, rows] of Object.entries(tables)) {
    if (rows.length) writeFileSync(join(target, name + ".csv"), csv(rows));
    console.log(profile, name, rows.length);
  }
}
