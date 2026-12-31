import assert from "node:assert/strict";
import { schedule, times } from "./step3-unit10b-report.mjs";

/** Keep all paired repetitions of the selected starting history on one runner. */
export function integratedCells(profile, axis) {
  if (profile === "retained") throw Error("--retained is a Unit 10b profile");
  const cells = schedule(profile).filter(([s]) => s.axis === axis);
  if (!cells.length) throw Error("Unknown starting condition for " + profile);
  return cells.map((cell) =>
    cell.map((spec) => ({ ...spec, integrated: true })),
  );
}

// The two receivers perform validation in different orders. These are
// synchronous intervals with observable endpoints, not isolated native costs.
const processing = [
  "keydownToPublication",
  "peerKeydownToPublication",
  "receiptToNative",
  "receiptToAdmission",
  "nativeToAdmission",
  "admissionToRefresh",
  "receiptToRefresh",
];

/** Additional nested intervals captured in the mounted dispatch recheck. */
export const dispatchStages = [
  "localPrepare",
  "editorPublication",
  "viewUpdate",
  "editorDispatch",
  "publicationToDispatchEnd",
  "keydownToDispatchEnd",
];

/** Compare experimental processing costs with one local input interval. */
export function headroom(samples, cadence) {
  const stages = samples.editorDispatch
    ? [...processing, ...dispatchStages]
    : processing;
  return stages.flatMap((stage) => {
    const observed = samples[stage];
    if (!observed.length) return [];
    assert(observed.every((ms) => Number.isFinite(ms) && ms >= 0));
    return [2, 3].map((factor) => {
      const scaled = observed.map((ms) => ms * factor);
      const { median, p90, p99, observedMax: maximumMs } = times(scaled);
      return {
        stage,
        factor,
        n: observed.length,
        firstMs: scaled[0],
        medianMs: median,
        p90Ms: p90,
        p99Ms: p99,
        maximumMs,
        minimumSpareMs: cadence - maximumMs,
        atOrAboveInterval: scaled.filter((ms) => ms >= cadence).length,
      };
    });
  });
}

function difference(y, a) {
  return Number.isFinite(y) && Number.isFinite(a) ? y - a : null;
}

function differences(y, a) {
  const fields = (left, right) =>
    Object.fromEntries(
      Object.keys(left).map((key) => [key, difference(left[key], right[key])]),
    );
  const intervals = {};
  for (const [key, values] of Object.entries(y.samples)) {
    const other = a.samples[key];
    assert.equal(values.length, other.length);
    intervals[key] = times(values.map((v, i) => difference(v, other[i])));
  }
  const peaks = {};
  for (const key of Object.keys(y.peaks))
    peaks[key] = y.peaks[key].map((n, i) => n - a.peaks[key][i]);
  return {
    pairedSamplesMs: intervals,
    first: fields(y.first, a.first),
    peaks,
    missingFrames: y.missingFrames - a.missingFrames,
    superseded: y.superseded - a.superseded,
    receiptFrames: fields(y.receiptFrames, a.receiptFrames),
    afterNextDeadline: y.afterNextDeadline - a.afterNextDeadline,
    afterNextKeydown: y.afterNextKeydown - a.afterNextKeydown,
    lateIssues: y.lateIssues - a.lateIssues,
    maximumCallbackGapMs:
      y.ms.callbackGap.observedMax - a.ms.callbackGap.observedMax,
    drainMs: y.drainMs - a.drainMs,
    openMs: y.openMs.map((ms, i) => ms - a.openMs[i]),
    baseBytes: y.baseBytes - a.baseBytes,
    journalBytes: y.journalBytes - a.journalBytes,
    recoveryMs: y.recoveryMs - a.recoveryMs,
    catchUp: fields(y.catchUp, a.catchUp),
    reopened: Object.fromEntries(
      ["alice", "bob"].map((name) => {
        const { encodeMs, bytes, loadMs } = y.reopened[name];
        return [name, fields({ encodeMs, bytes, loadMs }, a.reopened[name])];
      }),
    ),
  };
}

/**
 * Match scheduled repetitions and journal references even in an interrupted
 * cell. Difference corresponding inputs before taking ranks. A missing
 * observation on either side leaves that difference missing.
 */
export function pairedRows(cell, trials) {
  const rows = [];
  for (let i = 0; i < cell.length; i += 2) {
    const { carrier, ...spec } = cell[i];
    const { carrier: second, ...other } = cell[i + 1];
    assert.deepEqual(other, spec);
    assert.notEqual(carrier, second);
    if (spec.warmup) continue;
    const pair = { [carrier]: trials[i], [second]: trials[i + 1] };
    const { yjs, automerge } = pair;
    const reference = (run) => ({
      status: run?.status ?? "missing",
      journal: run?.journal ?? null,
    });
    const matched =
      yjs?.samples &&
      automerge?.samples &&
      yjs.expectedSha256 === automerge.expectedSha256;
    rows.push({
      ...spec,
      firstCarrier: carrier,
      yjs: reference(yjs),
      automerge: reference(automerge),
      yjsMinusAutomerge: matched ? differences(yjs, automerge) : null,
    });
  }
  return rows;
}
