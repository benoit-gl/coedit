import assert from "node:assert/strict";
import { schedule, times } from "./step3-unit10b-report.mjs";
import { queuePeaks } from "./step3-unit10-feedback.mjs";
import {
  receiptObservations,
  sustainedTape,
  suffix,
} from "../qualification/step3/comparison/unit10Tape.mjs";

export const editors = Object.freeze([
  "textarea",
  "prosemirror",
  "yjs",
  "automerge",
]);

/** Rotate the first editor across cells and reverse the order on the second pass. */
export function fourWayCells(profile) {
  assert(
    ["full", "smoke"].includes(profile),
    "Use full or smoke for editor controls",
  );
  const axes =
    profile === "full" ? ["history", "small", "large"] : ["baseline"];
  const selected = schedule("full").filter(
    ([s]) => axes.includes(s.axis) && (profile === "full" || s.cadence === 60),
  );
  // Interleave histories for each cadence and delivery mode.
  const cells = [];
  for (const cadence of [60, 80]) {
    for (const delivery of ["local", "peer", "delayed"]) {
      for (const pair of selected.filter(
        ([s]) => s.cadence === cadence && s.delivery === delivery,
      )) {
        const offset = cells.length % editors.length;
        // Each group of four cells uses all twelve ordered adjacencies.
        const order = [0, 1, 3, 2].map(
          (i) => editors[(offset + i) % editors.length],
        );
        const cell = [];
        for (let i = 0; i < pair.length; i += 2) {
          const { carrier, aliceFirst, ...shared } = pair[i];
          assert.notEqual(carrier, pair[i + 1].carrier);
          if (profile === "smoke") shared.cycles = shared.warmup ? 1 : 2;
          for (const name of shared.iteration === 1
            ? order
            : [...order].reverse()) {
            const control = name === "textarea" || name === "prosemirror";
            cell.push({
              ...shared,
              carrier: name,
              ...(control
                ? { control: true }
                : { integrated: true, aliceFirst }),
            });
          }
        }
        cells.push(cell);
      }
    }
  }
  return cells;
}

/** Recheck timestamps, key identity and visible state without crediting controls with native work. */
export function verifyFourWay(spec, trial) {
  const {
    driver,
    keys: { alice },
    remote,
    frameTimes,
  } = trial;
  assert.equal(trial.cadence, spec.cadence);
  assert.equal(trial.delay.delivery, spec.delivery === "delayed" ? 220 : 0);
  assert.equal(trial.visible, true);
  const tape = sustainedTape(spec.cycles);
  assert.equal(driver.length, tape.length);
  assert.equal(alice.length, tape.length);
  assert(Number.isFinite(trial.calibration.rtt) && trial.calibration.rtt >= 0);
  assert(
    frameTimes.length > 1 &&
      frameTimes.every(
        (v, i) => Number.isFinite(v) && (!i || v >= frameTimes[i - 1]),
      ),
  );
  const applied = spec.control ? "appliedAt" : "publishedAt";
  for (const [i, k] of alice.entries()) {
    const plan = tape[i],
      d = driver[i];
    for (const field of ["key", "op", "effect"])
      assert.equal(d[field], plan[field]);
    for (const field of [
      "key",
      "op",
      "effect",
      "selection",
      "shift",
      "editing",
      "prefix",
    ])
      assert.deepEqual(k[field], plan[field]);
    assert(
      k.matched && Number.isFinite(k.keydownAt) && Number.isFinite(d.issuedAt),
    );
    assert(
      Math.abs(d.scheduledAt - driver[0].scheduledAt - i * spec.cadence) <
        0.001,
    );
    const next = alice[i + 1]?.keydownAt ?? Infinity;
    assert(k.keydownAt <= next);
    if (k.editing) assert(k.keydownAt <= k[applied] && k[applied] <= next);
    else assert.equal(k[applied], undefined);
    if (k.frameAt === undefined) {
      assert.equal(k.feedbackMs, undefined);
      assert(k.superseded && i + 1 < alice.length);
    } else {
      assert(
        !k.superseded &&
          k.domAt >= k.keydownAt &&
          k.frameAt >= k.domAt &&
          k.frameAt <= next,
      );
      assert.equal(k.feedbackMs, k.frameAt - k.keydownAt);
    }
  }
  const count = spec.delivery === "local" ? 0 : spec.cycles;
  assert.equal(remote.length, count);
  for (const [i, r] of remote.entries()) {
    const due =
      alice[0][applied] +
      i * (tape.length / spec.cycles) * spec.cadence +
      trial.delay.delivery;
    assert(Math.abs(r.due - due) < 0.001);
    assert(Number.isFinite(r.receiptAt) && r.refreshAt >= r.receiptAt);
    if (r.frameAt !== undefined)
      assert(r.domAt >= r.refreshAt && r.frameAt >= r.domAt);
    if (spec.control) {
      assert.equal(r.index, i);
      assert.deepEqual(r.before, r.after);
      assert.equal(r.before.length, 2);
    }
  }
  const observed = receiptObservations(remote, alice);
  assert.deepEqual(observed.receiptFrames, trial.receiptFrames);
  assert.equal(observed.incomplete, trial.incomplete);
  const expected = "blee" + suffix(count);
  if (spec.control) {
    const { scrollHeight, clientHeight, scrollWidth, clientWidth } =
      trial.bounds;
    assert(
      clientHeight > 0 &&
        clientWidth > 0 &&
        scrollHeight <= clientHeight &&
        scrollWidth <= clientWidth,
    );
    assert.equal(trial.control, spec.carrier);
    assert.equal(trial.expected, expected);
    assert.equal(trial.finalText, expected);
    assert.deepEqual(trial.finalSelection, [2, 2]);
  } else {
    assert.equal(trial.expected.dom[0], expected);
    assert(alice.every((k) => Boolean(k.dispatch) === k.editing));
  }
}

/** Report only intervals observable on the two editors without a carrier. */
export function controlSummary(trial) {
  const {
    driver,
    keys: { alice },
    remote,
    frameTimes,
  } = trial;
  const due = driver.map((d) => d.scheduledAt);
  const edits = alice.filter((k) => k.editing);
  const end = alice.at(-1).frameAt;
  const samples = {
    scheduledToIssue: driver.map((d, i) => d.issuedAt - due[i]),
    scheduledToKeydown: alice.map((k, i) => k.keydownAt - due[i]),
    scheduledToFrame: alice.map((k, i) => k.frameAt - due[i]),
    keydownToFrame: alice.map((k) => k.feedbackMs),
    keydownToApplied: edits.map((k) => k.appliedAt - k.keydownAt),
    receiptToRefresh: remote.map((r) => r.refreshAt - r.receiptAt),
    receiptToFrame: remote.map((r) => r.frameAt - r.receiptAt),
    peerDueToReceipt: remote.map((r) => r.receiptAt - r.due),
  };
  const gaps = frameTimes
    .slice(1)
    .flatMap((at, i) =>
      at >= due[0] && frameTimes[i] <= end ? [at - frameTimes[i]] : [],
    );
  assert(gaps.length);
  const last = Math.max(
    end,
    ...remote.flatMap((r) => [r.refreshAt, r.frameAt ?? 0]),
  );
  return {
    inputs: alice.length,
    edits: edits.length,
    receipts: remote.length,
    receiptFrames: trial.receiptFrames,
    missingFrames: alice.filter((k) => k.frameAt === undefined).length,
    superseded: alice.filter((k) => k.superseded).length,
    afterNextDeadline: alice.filter((k, i) => k.frameAt > due[i + 1]).length,
    afterNextKeydown: alice.filter(
      (k, i) => k.frameAt >= alice[i + 1]?.keydownAt,
    ).length,
    lateIssues: driver.filter((d, i) => d.issuedAt > due[i]).length,
    peaks: {
      issue: queuePeaks(
        due,
        driver.map((d) => d.issuedAt),
      ),
      dispatch: queuePeaks(
        due,
        alice.map((k) => k.keydownAt),
      ),
    },
    drainMs: Math.max(0, last - due.at(-1)),
    samples,
    ms: Object.fromEntries(
      Object.entries({ ...samples, callbackGap: gaps }).map(([k, vs]) => [
        k,
        times(vs),
      ]),
    ),
  };
}
