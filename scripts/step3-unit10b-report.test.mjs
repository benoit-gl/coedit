import { Buffer } from "node:buffer";
import { it, expect } from "vitest";
import { rebuildTrial } from "./step3-unit11b-audit.mjs";
import { sustainedTape } from "../qualification/step3/comparison/unit10Tape.mjs";
import {
  schedule,
  summarize,
  operationRanks,
} from "./step3-unit10b-report.mjs";

it("matches desktop bursts and independently varies history, writers, previous edit and Blocks", () => {
  const full = schedule("full");
  expect(full).toHaveLength(7 * 2 * 3);
  for (const cell of full) {
    expect(cell.map((s) => 9 * s.cycles)).toEqual([27, 27, 450, 450, 450, 450]);
    for (let i = 0; i < cell.length; i += 2) {
      const { carrier, ...first } = cell[i];
      const { carrier: other, ...second } = cell[i + 1];
      expect(first).toEqual(second);
      expect(carrier).not.toBe(other);
    }
    expect(cell[2].aliceFirst).not.toBe(cell[4].aliceFirst);
    expect(cell[2].carrier).not.toBe(cell[4].carrier);
  }
  const growth = Object.fromEntries(full.map(([s]) => [s.axis, s.growth]));
  expect(growth.single).toEqual({ history: 128, blocks: 0, clients: 1 });
  expect(growth.many).toEqual({ ...growth.single, clients: 128 });
  expect(growth.blocks).toEqual({ ...growth.baseline, blocks: 64 });
  expect(growth.history).toEqual({ ...growth.baseline, history: 1020 });
  expect(growth.large).toEqual({ ...growth.small, precedingUnits: 100000 });
  const retained = schedule("retained");
  expect(retained).toHaveLength(4);
  expect(retained.map(([s]) => [s.axis, s.delivery, s.cadence])).toEqual([
    ["single", "peer", 60],
    ["single", "peer", 80],
    ["many", "peer", 60],
    ["many", "peer", 80],
  ]);
  for (const cell of retained)
    expect(cell.map((s) => s.cycles * 9)).toEqual([27, 27, 450, 450, 450, 450]);
  const sample = schedule("sample");
  expect(sample).toHaveLength(12);
  expect(sample[0].map((s) => s.cycles)).toEqual([1, 1, 10, 10, 10, 10]);
  expect(schedule("quick").flat()).toHaveLength(24);
  expect(schedule("smoke").flat()).toHaveLength(6);
});

it("retains superseded keys and unfinished trials in ranks and excludes warmups", () => {
  const cell = schedule("full")[0];
  const trials = cell.map((s) => ({
    status: "recorded",
    feedback: Array(s.cycles * 9).fill(s.warmup ? 900 : 12),
  }));
  trials[2].feedback[4] = undefined;
  trials[3].status = "incomplete";
  const select = operationRanks(cell, trials).filter(
    (r) => r.operation === "select",
  );
  expect(select.find((r) => r.carrier === cell[2].carrier)).toMatchObject({
    scheduled: 100,
    missing: 1,
    observed: 99,
    p99: { upperMs: 12 },
  });
  expect(select.find((r) => r.carrier === cell[3].carrier)).toMatchObject({
    scheduled: 100,
    missing: 50,
    observed: 50,
    complete: false,
    p99: { upperMs: null, assessment: "inconclusive" },
  });
});

function local() {
  const spec = {
    carrier: "yjs",
    cycles: 1,
    cadence: 60,
    growth: { clients: 1 },
    aliceFirst: false,
    delivery: "local",
  };
  const tape = sustainedTape(1);
  const trial = {
    comparison: { carrier: "yjs", base: { clients: 1 } },
    nativeLayout: "yjs-command-bytes",
    nativeActors: ["10", "2"],
    cadence: 60,
    delay: { delivery: 0, persist: 0 },
    open: [{ ms: 4 }, { ms: 5 }],
    checks: {
      alice: true,
      bob: true,
      writersRetained: true,
      reopened: true,
      journalRecovery: true,
      ordinaryProjection: true,
      keySequence: true,
    },
    driver: tape.map(({ key, op, effect }, i) => ({
      key,
      op,
      effect,
      scheduledAt: i * 60,
      issuedAt: i * 60 + 1,
    })),
    frameTimes: [0, 90, 160, 300, 490],
    remote: [],
    keys: {
      alice: tape.map((k, i) => {
        const at = i ? i * 60 + 16 : 70;
        return {
          ...k,
          keydownAt: at,
          matched: true,
          domAt: at + 4,
          ...(i ? { frameAt: at + 10, feedbackMs: 10 } : { superseded: true }),
          ...(k.editing
            ? { publishedAt: at + 3, storedAt: at + 200, updateBytes: 44 }
            : {}),
        };
      }),
      bob: [],
    },
  };
  return { spec, trial };
}

it("reports a blocked dispatch and delayed drain even when every observed frame is fast", () => {
  const { spec, trial } = local();
  expect(summarize(spec, trial)).toMatchObject({
    edits: 7,
    inputs: 9,
    missingFrames: 1,
    superseded: 1,
    drainMs: 156,
    peaks: { issue: [1, 1, 1, 1], dispatch: [2, 1, 1, 1] },
    ms: {
      keydownToFrame: { missing: 1, n: 8, median: null, observedMax: 10 },
      scheduledToPublication: { observedMax: 73 },
      scheduledToKeydown: { observedMax: 70 },
    },
  });
});

it("requires evidence of the integrated Fugue path and preserves unobserved samples", () => {
  const { spec, trial } = local();
  spec.integrated = true;
  expect(() => summarize(spec, trial)).toThrow();
  Object.assign(trial.comparison, {
    integrated: true,
    allocator: "fugue",
    aliceFirst: false,
  });
  trial.baseSha256 = "0".repeat(64);
  trial.receiptFrames = { late: 0, missing: 0, superseded: 0 };
  const { samples } = summarize(spec, trial);
  expect(samples.keydownToFrame).toEqual([undefined, ...Array(8).fill(10)]);
  expect(samples.keydownToPublication).toEqual(Array(7).fill(3));
  expect(samples.publicationToStorage).toEqual(Array(7).fill(197));
  trial.comparison.allocator = "other";
  expect(() => summarize(spec, trial)).toThrow();
});

it("rejects writer-order mismatches, bad recovery, reordered commits and reversed selections", () => {
  for (const change of [
    (t) => t.nativeActors.reverse(),
    (t) => (t.checks.journalRecovery = false),
    (t) => (t.keys.alice[0].publishedAt = 80),
    (t) => t.keys.alice[4].selection.reverse(),
    (t) => t.driver.pop(),
  ]) {
    const { spec, trial } = local();
    change(trial);
    expect(() => summarize(spec, trial)).toThrow();
  }
});

it("recomputes a byte journal with missing samples and refuses substituted or unfinished bursts", () => {
  const { spec, trial } = local();
  spec.integrated = true;
  Object.assign(trial.comparison, {
    integrated: true,
    allocator: "fugue",
    aliceFirst: false,
  });
  Object.assign(trial, {
    spec,
    baseSha256: "0".repeat(64),
    receiptFrames: { late: 0, missing: 0, superseded: 0 },
    expected: "text",
    errors: [],
    stage: "done",
    status: "pass",
  });
  const build = () =>
    rebuildTrial(Buffer.from(JSON.stringify(trial)), spec, "burst-1.json");
  const verified = build();
  expect(verified.status).toBe("recorded");
  expect(verified.missingFrames).toBe(1);
  expect(verified.feedback[0]).toBeUndefined();
  expect(verified.headroom[1].maximumMs).toBe(9);
  trial.spec = { ...spec, iteration: 2 };
  expect(build).toThrow();
  trial.spec = spec;
  trial.stage = "finish";
  expect(build).toThrow();
  trial.stage = "done";
  trial.errors = ["unexpected failure"];
  expect(build).toThrow();
});
