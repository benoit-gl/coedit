import { it, expect } from "vitest";
import {
  receiptObservations,
  sustainedTape,
} from "../qualification/step3/comparison/unit10Tape.mjs";
import { operationRanks } from "./step3-unit10b-report.mjs";
import {
  editors,
  fourWayCells,
  controlSummary,
  verifyFourWay,
} from "./step3-four-way-report.mjs";

it("interleaves three histories and reverses every matched group on one serial schedule", () => {
  const cells = fourWayCells("full");
  expect(cells).toHaveLength(18);
  const conditions = new Set();
  for (const cell of cells) {
    expect(cell).toHaveLength(12);
    const { cadence, delivery, axis, growth } = cell[0];
    conditions.add([axis, cadence, delivery].join("/"));
    expect(growth.history).toBe(axis === "history" ? 1020 : 2);
    expect(growth.precedingUnits).toBe({ small: 1, large: 100000 }[axis]);
    const groups = [0, 1, 2].map((i) => cell.slice(4 * i, 4 * i + 4));
    for (const [i, group] of groups.entries()) {
      expect(group.map((s) => s.carrier).sort()).toEqual([...editors].sort());
      for (const spec of group) {
        expect(spec).toMatchObject({
          axis,
          cadence,
          delivery,
          growth,
          iteration: i,
          warmup: !i,
          cycles: i ? 50 : 3,
        });
        expect(Boolean(spec.control)).toBe(!spec.integrated);
        if (spec.control) expect(spec.aliceFirst).toBeUndefined();
      }
    }
    expect(groups[1].map((s) => s.carrier)).toEqual(
      groups[2].map((s) => s.carrier).reverse(),
    );
    for (const carrier of ["yjs", "automerge"]) {
      const order = cell
        .filter((s) => s.carrier === carrier)
        .map((s) => s.aliceFirst);
      expect(order[1]).toBe(!order[2]);
    }
  }
  expect(conditions.size).toBe(18);
  expect(
    cells
      .flat()
      .filter((s) => !s.warmup)
      .reduce((n, s) => n + s.cycles * 9, 0),
  ).toBe(64800);
  const adjacent = new Set();
  for (const cell of cells.slice(0, 4)) {
    const first = cell.slice(4, 8);
    for (let i = 1; i < 4; i++)
      adjacent.add(first[i - 1].carrier + first[i].carrier);
  }
  expect(adjacent.size).toBe(12);
  expect(fourWayCells("smoke").flat()).toHaveLength(36);
  expect(() => fourWayCells("retained")).toThrow();
});

function fixture() {
  const spec = fourWayCells("smoke")[2].find((s) => s.carrier === "textarea");
  const tape = sustainedTape(1);
  const driver = tape.map(({ key, op, effect }, i) => ({
    key,
    op,
    effect,
    scheduledAt: 60 * i,
    issuedAt: 60 * i + 1,
  }));
  const alice = tape.map((k, i) => ({
    ...k,
    keydownAt: 60 * i + 2,
    ...(k.editing ? { appliedAt: 60 * i + 3 } : {}),
    domAt: 60 * i + 4,
    frameAt: 60 * i + 10,
    feedbackMs: 8,
    matched: true,
  }));
  const remote = [
    {
      due: 223,
      receiptAt: 224,
      refreshAt: 225,
      domAt: 226,
      frameAt: 232,
      before: [3, 3],
      after: [3, 3],
      index: 0,
    },
  ];
  const trial = {
    control: "textarea",
    visible: true,
    bounds: {
      scrollHeight: 36,
      clientHeight: 36,
      scrollWidth: 480,
      clientWidth: 480,
    },
    delay: { delivery: 220 },
    cadence: 60,
    calibration: { rtt: 0.6 },
    keys: { alice },
    driver,
    remote,
    frameTimes: [0, ...alice.map((k) => k.frameAt), 501],
    expected: "blee gr!een",
    finalText: "blee gr!een",
    finalSelection: [2, 2],
    ...receiptObservations(remote, alice),
  };
  return { spec, trial };
}

it("preserves missing selections and counts observed late frames without inventing native publications", () => {
  const { spec, trial } = fixture();
  const keys = trial.keys.alice;
  const selection = keys[4];
  delete selection.frameAt;
  delete selection.feedbackMs;
  selection.superseded = true;
  keys[6].frameAt = 421;
  keys[6].feedbackMs = 59;
  verifyFourWay(spec, trial);
  const summary = controlSummary(trial);
  expect(summary).toMatchObject({
    missingFrames: 1,
    superseded: 1,
    afterNextDeadline: 1,
    edits: 7,
    inputs: 9,
    receipts: 1,
    drainMs: 10,
  });
  expect(summary.ms.keydownToFrame).toMatchObject({
    n: 8,
    missing: 1,
    p90: null,
    p99: null,
  });
  expect(summary.samples.keydownToPublication).toBeUndefined();
  const rows = operationRanks(
    [{ ...spec, warmup: false }],
    [{ status: "recorded", feedback: summary.samples.keydownToFrame }],
    ["textarea"],
  );
  expect(rows.find((r) => r.operation === "select")).toMatchObject({
    missing: 1,
    p99: { assessment: "inconclusive" },
  });
});

it("rejects schedule drift, wrong directions, failed feedback checks and mismatched peer delivery", () => {
  for (const change of [
    (t) => (t.visible = false),
    (t) => t.bounds.scrollHeight++,
    (t) => t.driver[2].scheduledAt++,
    (t) => t.keys.alice[4].selection.reverse(),
    (t) => (t.keys.alice[0].matched = false),
    (t) => (t.keys.alice[2].appliedAt = 500),
    (t) => (t.keys.alice[0].feedbackMs = 5),
    (t) => (t.finalText = "wrong"),
    (t) => t.remote[0].after[0]++,
    (t) => t.remote[0].due++,
    (t) => t.remote.pop(),
    (t) => delete t.remote[0].frameAt,
  ]) {
    const { spec, trial } = fixture();
    change(trial);
    expect(() => verifyFourWay(spec, trial)).toThrow();
  }
});

it("keeps every input paired even when different editors miss different frames", async () => {
  const { pairedTimes } = await import("./step3-four-way-audit.mjs");
  expect(pairedTimes([1, 5, 10], [10, 1, 5])).toMatchObject({
    median: 4,
    n: 3,
    missing: 0,
  });
  expect(pairedTimes([10, undefined, 9], [undefined, 1, 6])).toMatchObject({
    median: null,
    n: 1,
    missing: 2,
    observedMax: 3,
  });
  expect(() => pairedTimes([1, 2], [1])).toThrow();
});
