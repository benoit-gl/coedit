import assert from "node:assert/strict";
import {
  receiptObservations,
  sustainedTape,
} from "../qualification/step3/comparison/unit10Tape.mjs";
import { expectedLayout } from "../qualification/step3/comparison/unit10Storage.mjs";
import { frameSummary } from "./step3-unit10-browser-grading.mjs";
import { queuePeaks } from "./step3-unit10-feedback.mjs";

const modes = ["local", "peer", "delayed"];
const variants = {
  baseline: {},
  history: { history: 1020 },
  blocks: { blocks: 64 },
  single: { history: 128 },
  many: { history: 128, clients: 128 },
  small: { history: 2, precedingUnits: 1 },
  large: { history: 2, precedingUnits: 100000 },
};

/** Serial pairs on a common logical history. Rotate candidate and native writer order. */
export function schedule(profile) {
  const { warmup, cycles, repeats } = {
    smoke: { warmup: 0, cycles: 2, repeats: 1 },
    quick: { warmup: 0, cycles: 5, repeats: 1 },
    sample: { warmup: 1, cycles: 10, repeats: 2 },
    retained: { warmup: 3, cycles: 50, repeats: 2 },
    full: { warmup: 3, cycles: 50, repeats: 2 },
  }[profile];
  const cells = [];
  for (const [axis, variation] of Object.entries(variants)) {
    for (const cadence of [60, 80]) {
      for (const delivery of modes) {
        if (profile === "smoke" && (axis !== "baseline" || cadence !== 60))
          continue;
        if (
          profile === "retained" &&
          (delivery !== "peer" || (axis !== "single" && axis !== "many"))
        )
          continue;
        if (
          profile !== "retained" &&
          profile !== "full" &&
          axis !== "baseline" &&
          (cadence !== 60 || delivery !== "peer")
        )
          continue;
        const growth = { history: 0, blocks: 0, clients: 1, ...variation };
        const cell = [];
        for (
          let iteration = warmup ? 0 : 1;
          iteration <= repeats;
          iteration++
        ) {
          const aliceFirst = (iteration + cells.length) % 2 === 1;
          const order = aliceFirst
            ? ["automerge", "yjs"]
            : ["yjs", "automerge"];
          for (const carrier of order)
            cell.push({
              axis,
              cadence,
              delivery,
              growth,
              iteration,
              carrier,
              aliceFirst,
              warmup: !iteration,
              cycles: iteration ? cycles : warmup,
            });
        }
        cells.push(cell);
      }
    }
  }
  return cells;
}

/** Nearest ranks for complete samples only. Keep counts and the observed maximum. */
export function times(values) {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  const n = sorted.length;
  const missing = values.length - n;
  const rank = (p, minimum) =>
    !missing && n >= minimum ? sorted[Math.ceil(n * p) - 1] : null;
  return {
    n,
    missing,
    median: rank(0.5, 1),
    p90: rank(0.9, 10),
    p99: rank(0.99, 100),
    observedMax: sorted.at(-1) ?? null,
  };
}

function verify(spec, trial) {
  const {
    keys: { alice, bob },
    driver,
    remote,
    comparison,
  } = trial;
  const yjs = spec.carrier === "yjs";
  assert.equal(
    trial.nativeLayout,
    yjs ? "yjs-command-bytes" : expectedLayout("all"),
  );
  assert.equal(comparison.carrier, spec.carrier);
  assert.equal(comparison.base.clients, spec.growth.clients);
  if (spec.integrated) {
    assert.equal(comparison.integrated, true);
    assert.equal(comparison.allocator, "fugue");
    assert.equal(comparison.aliceFirst, spec.aliceFirst);
    assert.match(trial.baseSha256, /^[a-f0-9]{64}$/);
    assert(Object.values(trial.checks).every(Boolean));
    const observed = receiptObservations(remote, alice);
    assert.deepEqual(trial.receiptFrames, observed.receiptFrames);
    assert.equal(trial.incomplete, observed.incomplete);
  }
  const [a, b] = trial.nativeActors.map((id) => (yjs ? Number(id) : id));
  assert.notEqual(a, b);
  assert.equal(a < b, spec.aliceFirst);
  assert.equal(trial.cadence, spec.cadence);
  const delayed = spec.delivery === "delayed";
  assert.deepEqual(trial.delay, {
    delivery: delayed ? 220 : 0,
    persist: delayed ? 120 : 0,
  });
  for (const name of [
    "alice",
    "bob",
    "writersRetained",
    "reopened",
    "journalRecovery",
    "ordinaryProjection",
    "keySequence",
  ])
    assert.equal(trial.checks[name], true, name);

  const tape = sustainedTape(spec.cycles);
  assert.equal(driver.length, tape.length);
  assert.equal(alice.length, tape.length);
  for (const [i, k] of alice.entries()) {
    const d = driver[i],
      planned = tape[i];
    for (const field of ["key", "op", "effect"]) {
      assert.equal(k[field], planned[field]);
      assert.equal(d[field], planned[field]);
    }
    assert.equal(k.shift, planned.shift);
    assert.equal(k.editing, planned.editing);
    assert.deepEqual(k.selection, planned.selection);
    assert(
      k.matched && Number.isFinite(d.issuedAt) && Number.isFinite(k.keydownAt),
    );
    assert(
      Math.abs(d.scheduledAt - driver[0].scheduledAt - i * spec.cadence) <
        0.001,
    );
    if (k.frameAt !== undefined) {
      assert(!k.superseded && k.domAt >= k.keydownAt && k.frameAt >= k.domAt);
      assert.equal(k.feedbackMs, k.frameAt - k.keydownAt);
    } else assert.equal(k.feedbackMs, undefined);
  }
  for (const inputs of [alice, bob]) {
    for (const [i, k] of inputs.entries()) {
      if (!k.editing) {
        assert.equal(k.publishedAt, undefined);
        continue;
      }
      assert(k.publishedAt >= k.keydownAt && k.storedAt >= k.publishedAt);
      assert(k.updateBytes > 0);
      if (i + 1 < inputs.length)
        assert(k.publishedAt <= inputs[i + 1].keydownAt);
    }
  }
  assert.equal(bob.length, spec.delivery === "local" ? 0 : spec.cycles);
  assert.equal(remote.length, bob.length);
  for (const [i, r] of remote.entries()) {
    assert.equal(bob[i].effect, "insert-" + i);
    assert.deepEqual(r.effects, ["bob/insert-" + i]);
    assert.deepEqual(r.selection.restoredDom, r.selection.dom);
    if (spec.integrated) {
      assert.equal(r.receiver, "alice");
      assert.equal(r.route, "project");
      assert.equal(
        r.visibilityMs,
        r.frameAt === undefined ? undefined : r.frameAt - r.receiptAt,
      );
    }
    assert(
      r.receiptAt <= r.nativeReceivedAt &&
        r.nativeReceivedAt <= r.admittedAt &&
        r.admittedAt <= r.refreshAt,
    );
    if (r.frameAt !== undefined)
      assert(r.refreshAt <= r.domAt && r.domAt <= r.frameAt);
  }
}

/** Keep queued time and missing observations distinct from post-keydown latency. */
export function summarize(spec, trial) {
  verify(spec, trial);
  const {
    keys: { alice, bob },
    driver,
    remote,
    frameTimes,
  } = trial;
  const deadlines = driver.map((d) => d.scheduledAt);
  const editDue = driver.filter((d) => d.effect).map((d) => d.scheduledAt);
  const edits = alice.filter((k) => k.editing);
  const scheduled = (rows, field, due = deadlines) =>
    rows.map((r, i) => r[field] - due[i]);
  const peaks = (rows, field, due = deadlines) =>
    queuePeaks(
      due,
      rows.map((r) => r[field]),
    );
  const peer = (field) => remote.map((r) => r[field] - r.receiptAt);
  // Only sequences with an exact counterpart on the other carrier can be
  // differenced by index. Frame callbacks run on each page's own clock.
  const samples = {
    scheduledToIssue: scheduled(driver, "issuedAt"),
    scheduledToKeydown: scheduled(alice, "keydownAt"),
    scheduledToPublication: scheduled(edits, "publishedAt", editDue),
    scheduledToStorage: scheduled(edits, "storedAt", editDue),
    scheduledToDom: scheduled(alice, "domAt"),
    scheduledToFrame: scheduled(alice, "frameAt"),
    keydownToPublication: edits.map((k) => k.publishedAt - k.keydownAt),
    keydownToFrame: alice.map((k) => k.feedbackMs),
    peerDueToReceipt: remote.map((r) => r.receiptAt - r.due),
    receiptToNative: peer("nativeReceivedAt"),
    receiptToAdmission: peer("admittedAt"),
    receiptToRefresh: peer("refreshAt"),
    receiptToFrame: peer("frameAt"),
  };
  if (spec.integrated)
    Object.assign(samples, {
      peerKeydownToPublication: bob.map((k) => k.publishedAt - k.keydownAt),
      nativeToAdmission: remote.map((r) => r.admittedAt - r.nativeReceivedAt),
      admissionToRefresh: remote.map((r) => r.refreshAt - r.admittedAt),
      publicationToStorage: edits.map((k) => k.storedAt - k.publishedAt),
    });
  // Older integrated journals end local processing at publication.
  // Never estimate synchronous work from the asynchronous DOM observer.
  if (spec.integrated && edits.some((key) => key.dispatch)) {
    for (const edit of edits) {
      const d = edit.dispatch;
      assert(d && d.completedAt >= edit.publishedAt);
      assert(
        d.dispatchMs >= 0 && d.completedAt - edit.publishedAt <= d.dispatchMs,
      );
      for (const field of ["localPrepareMs", "publicationMs", "viewUpdateMs"])
        assert(d[field] >= 0 && d[field] <= d.dispatchMs);
    }
    Object.assign(samples, {
      localPrepare: edits.map((k) => k.dispatch.localPrepareMs),
      editorPublication: edits.map((k) => k.dispatch.publicationMs),
      viewUpdate: edits.map((k) => k.dispatch.viewUpdateMs),
      editorDispatch: edits.map((k) => k.dispatch.dispatchMs),
      publicationToDispatchEnd: edits.map(
        (k) => k.dispatch.completedAt - k.publishedAt,
      ),
      keydownToDispatchEnd: edits.map(
        (k) => k.dispatch.completedAt - k.keydownAt,
      ),
    });
  }
  const last = deadlines.at(-1);
  const end = alice.at(-1).frameAt ?? alice.at(-1).keydownAt;
  const gaps = frameTimes
    .slice(1)
    .flatMap((at, i) =>
      at >= deadlines[0] && frameTimes[i] <= end ? [at - frameTimes[i]] : [],
    );
  assert(gaps.length);
  const drain = (rows, field) =>
    Math.max(0, ...rows.map((r) => r[field] - last).filter(Number.isFinite));
  return {
    checks: trial.checks,
    openMs: trial.open.map((o) => o.ms),
    baseBytes: trial.baseBytes,
    ...trial.comparison,
    inputs: alice.length,
    edits: edits.length,
    receipts: remote.length,
    receiptFrames: trial.receiptFrames,
    missingFrames: alice.filter((k) => k.frameAt === undefined).length,
    superseded: alice.filter((k) => k.superseded).length,
    afterNextDeadline: alice.filter((k, i) => k.frameAt > deadlines[i + 1])
      .length,
    afterNextKeydown: alice.filter(
      (k, i) => k.frameAt >= alice[i + 1]?.keydownAt,
    ).length,
    lateIssues: driver.filter((d) => d.issuedAt > d.scheduledAt).length,
    first: {
      keydownMs: alice[0].keydownAt - deadlines[0],
      publishMs: alice[0].publishedAt - alice[0].keydownAt,
      frameMs: alice[0].feedbackMs ?? null,
      peerPublishMs: bob.length ? bob[0].publishedAt - bob[0].keydownAt : null,
      peerVisibilityMs: remote[0]?.visibilityMs ?? null,
    },
    peaks: {
      issue: peaks(driver, "issuedAt"),
      dispatch: peaks(alice, "keydownAt"),
      publication: peaks(edits, "publishedAt", editDue),
      storage: peaks(edits, "storedAt", editDue),
    },
    drainMs: Math.max(
      drain(driver, "issuedAt"),
      drain(alice, "keydownAt"),
      drain(edits, "publishedAt"),
      drain(edits, "storedAt"),
      drain(bob, "storedAt"),
      drain(alice, "frameAt"),
      drain(remote, "refreshAt"),
      drain(remote, "frameAt"),
    ),
    ...(spec.integrated ? { samples } : {}),
    ms: Object.fromEntries(
      Object.entries({ ...samples, callbackGap: gaps }).map(([key, values]) => [
        key,
        times(values),
      ]),
    ),
  };
}

/** Group keydown-to-frame ranks within one cell, retaining missing keys in the denominator. */
export function operationRanks(cell, trials, carriers = ["automerge", "yjs"]) {
  return carriers.flatMap((carrier) => {
    const samples = new Map();
    let complete = true;
    for (const [i, spec] of cell.entries()) {
      if (spec.warmup || spec.carrier !== carrier) continue;
      const t = trials[i];
      const recorded = t?.status === "recorded";
      // Unit 11b keeps verified local observations when the peer missed a
      // distinct frame. The assessment of the cell stays inconclusive.
      const observed =
        recorded ||
        ((spec.integrated || spec.control) && t?.status === "incomplete");
      complete &&= recorded;
      for (const [index, k] of sustainedTape(spec.cycles).entries()) {
        if (!samples.has(k.op)) samples.set(k.op, []);
        samples.get(k.op).push(observed ? t.feedback[index] : undefined);
      }
    }
    const { axis, cadence, delivery } = cell[0];
    return [...samples].map(([operation, values]) => ({
      carrier,
      axis,
      cadence,
      delivery,
      operation,
      complete,
      ...frameSummary(values, complete),
    }));
  });
}
