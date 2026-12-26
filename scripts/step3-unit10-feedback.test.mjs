import { it, expect } from "vitest";
import { continuousFeedback, queuePeaks } from "./step3-unit10-feedback.mjs";
import { sustainedTape } from "../qualification/step3/comparison/unit10Tape.mjs";
import { expectedLayout } from "../qualification/step3/comparison/unit10Storage.mjs";

it("counts blocked inputs even when later keydowns get fast frames", () => {
  expect(
    queuePeaks(
      [0, 60, 120, 180, 240, 300, 360, 420],
      [1, 65, 125, 330, 331, 332, 365, 425],
    ),
  ).toEqual([1, 1, 3, 1]);
  expect(queuePeaks([0, 60, 120, 180], [100, 65, 200, 185])).toEqual([
    1, 2, 1, 2,
  ]);
  expect(() => queuePeaks([0, 60], [1])).toThrow();
});

function fixture() {
  const growth = { history: 0, blocks: 0 };
  return {
    growth,
    status: "pass",
    method: {
      incoming: "local",
      warmupsPerCell: 1,
      measuredRepetitionsPerCell: 2,
    },
    subcases: [0, 1, 2].map((iteration) => {
      const plan = sustainedTape(1);
      return {
        status: "pass",
        errors: [],
        sustain: 1,
        iteration,
        warmup: iteration === 0,
        growth,
        nativeRecordBytes: "all",
        nativeLayout: expectedLayout("all"),
        checks: {
          keySequence: true,
          alice: true,
          reopened: true,
          ordinaryProjection: true,
          writersRetained: true,
        },
        local: true,
        delayed: false,
        delay: { delivery: 0, persist: 0 },
        cadence: 60,
        keys: {
          alice: plan.map((row, i) => {
            const at = 60 * i;
            return {
              ...row,
              matched: true,
              keydownAt: at + 1,
              domAt: at + 4,
              ...(row.editing
                ? { publishedAt: at + 3, storedAt: at + 18 }
                : {}),
              ...(iteration === 1 && i === 0
                ? { superseded: true }
                : { frameAt: at + 11, feedbackMs: 10 }),
            };
          }),
        },
        remote: [],
        driver: plan.map(({ key, op, effect }, i) => ({
          key,
          op,
          effect,
          scheduledAt: 60 * i,
          issuedAt: 60 * i,
        })),
        frameTimes: Array.from({ length: 52 }, (_, i) => 10 * i + 1),
        backlog: {
          missedIssueDeadlines: 0,
          maxDriverBacklog: 0,
          drainAfterLastDeadlineMs: 11,
        },
      };
    }),
  };
}

it("keeps the warm-up out of bounds and counts unobserved and selection-only presses", () => {
  const { bursts, ranks } = continuousFeedback(fixture());
  expect(bursts).toHaveLength(2);
  expect(bursts[0].summary).toMatchObject({
    inputs: 9,
    edits: 7,
    frames: 8,
    coalesced: 1,
    frameDrain: 11,
  });
  expect(ranks.find((r) => r.operation === "select")).toMatchObject({
    scheduled: 2,
    observed: 2,
  });
  expect(ranks.find((r) => r.operation === "type")).toMatchObject({
    scheduled: 4,
    observed: 3,
    missing: 1,
    p99: { upperMs: null },
  });
});

it("refuses to rank interrupted, mixed or incorrectly paired cells", () => {
  for (const change of [
    (t) => (t.incomplete = true),
    (t) => (t.cadence = 80),
    (t) => (t.keys.alice[1].effect = "wrong"),
    (t) => t.keys.alice[4].selection.reverse(),
    (t) => t.driver.pop(),
    (t) => (t.checks.reopened = false),
    (t) => (t.nativeLayout = "wrong"),
    (t) => (t.driver[1].scheduledAt = 70),
  ]) {
    const report = fixture();
    change(report.subcases[2]);
    expect(() => continuousFeedback(report)).toThrow();
  }
});
