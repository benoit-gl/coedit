import { drive } from "./step3-unit10-browser-driver.mjs";
import { expect, it } from "vitest";
import {
  invokeFixture,
  interruptedTrial,
  markUnfinished,
  campaignStatus,
  growthProfile,
  inputQueue,
  frameRanks,
  frameSummary,
  finishTrial,
} from "./step3-unit10-browser-grading.mjs";

const connectedPage = { evaluate: (fn, input) => fn(input) };

it("scores a carrier rejection after the mounted fixture is ready", async () => {
  const old = globalThis.unit10;
  try {
    globalThis.unit10 = {
      finish: () => 42,
      prepare: () => {
        throw new TypeError("carrier rejected valid delivery");
      },
    };
    const error = await invokeFixture(connectedPage, "prepare").catch((e) => e);
    expect(interruptedTrial(error)).toMatchObject({
      status: "fail",
      detail: expect.stringContaining("carrier rejected valid delivery"),
    });
    expect(await invokeFixture(connectedPage, "finish")).toBe(42);
  } finally {
    if (old === undefined) delete globalThis.unit10;
    else globalThis.unit10 = old;
  }
});

it("records missing fixtures and transport disconnections as incomplete", async () => {
  const missing = await invokeFixture(connectedPage, "missing").catch((e) => e);
  const disconnected = await invokeFixture(
    {
      evaluate: () => {
        throw Error("page closed");
      },
    },
    "finish",
  ).catch((e) => e);
  for (const error of [missing, disconnected])
    expect(interruptedTrial(error)).toMatchObject({
      status: "blocked",
      incomplete: true,
    });
  expect(
    interruptedTrial(disconnected, ["uncaught carrier rejection"]),
  ).toMatchObject({ status: "fail" });
});

it("retains a warm-up failure when measured input passes and later setup fails", () => {
  const trials = [
    { warmup: true, status: "fail" },
    { warmup: false, status: "pass" },
    { warmup: false },
  ];
  expect(campaignStatus(trials.slice(0, 2))).toBe("fail");
  markUnfinished(trials, Error("next browser is unavailable"));
  expect(trials.map((r) => r.status)).toEqual(["fail", "pass", "blocked"]);
  expect(trials[2].incomplete).toBe(true);
  expect(campaignStatus(trials)).toBe("fail");
});

it("blocks an unavailable browser and passes a completed all-valid campaign", () => {
  const trials = [{}, {}];
  markUnfinished(trials, Error("Chromium unavailable"));
  expect(trials.every((r) => r.incomplete)).toBe(true);
  expect(campaignStatus(trials)).toBe("blocked");
  expect(campaignStatus([{ status: "pass" }, { status: "pass" }])).toBe("pass");
});

it("keeps remote delivery growth dimensions independent and the same visible target", () => {
  expect(growthProfile({})).toEqual({ history: 0, blocks: 0 });
  expect(growthProfile({ history: "16" })).toEqual({ history: 16, blocks: 0 });
  expect(growthProfile({ blocks: "16" })).toEqual({ history: 0, blocks: 16 });
  for (const input of [
    { history: "1" },
    { blocks: "-1" },
    { history: "2", blocks: "1" },
    { history: "NaN" },
  ])
    expect(() => growthProfile(input)).toThrow();
});

it("detects pending browser keydowns independently of dispatch backlog", () => {
  const driver = [
    { key: "a", scheduledAt: 10 },
    { key: "b", scheduledAt: 70 },
  ];
  const keys = [
    { key: "a", keydownAt: 105 },
    { key: "b", keydownAt: 108 },
  ];
  expect(inputQueue(keys, driver)).toEqual({
    deadlineToKeydownMs: [95, 38],
    maxPendingKeydowns: 2,
  });
  expect(() => inputQueue(keys.slice(1), driver)).toThrow();
  expect(() => inputQueue([...keys].reverse(), driver)).toThrow();
});

it("keeps the schedule and stops after a rejected in-flight dispatch", async () => {
  const run = { mode: "pace", cadence: 60 };
  const keys = ["x", "y", "z"].map((key, i) => ({
    key,
    op: "type",
    effect: "key-" + (i + 1),
  }));
  let calls = 0;
  const page = { evaluate: async () => 0 };
  const cdp = {
    send: async () => {
      if (++calls === 3) throw Error("lost browser");
    },
  };
  const error = await drive(page, cdp, keys, 60, run).catch((e) => e);
  expect(error.message).toContain("lost browser");
  Object.assign(run, interruptedTrial(error));
  expect(run.status).toBe("blocked");
  expect(run.calibration.rtt).toBeGreaterThanOrEqual(0);
  expect(calls).toBe(4);
  expect(run.driver).toHaveLength(3);
  expect(run.driver[0].issuedAt).toBeTypeOf("number");
  expect(run.driver[1].keyDownError).toContain("lost browser");
  expect(run.driver[2].issuedAt).toBeUndefined();
  expect(frameRanks([run], 1).map((group) => group.missing)).toEqual([1, 2]);
});

it("retains issued input when finish or pairing fails", async () => {
  const run = {};
  const page = { evaluate: async () => 0 };
  await drive(page, { send: async () => {} }, [{ key: "x" }], 60, run);
  const { driver, calibration } = run;
  const disconnected = {
    evaluate: () => Promise.reject(Error("lost browser")),
  };
  const error = await invokeFixture(disconnected, "finish").catch((e) => e);
  Object.assign(run, interruptedTrial(error));
  expect(run).toMatchObject({
    status: "blocked",
    driver,
    calibration,
  });
  const errors = [];
  const result = { driver };
  finishTrial(
    result,
    { status: "fail", keys: [] },
    (row, tape) => inputQueue(row.keys, tape),
    errors,
  );
  expect(result).toMatchObject({ status: "fail", incomplete: true, driver });
  expect(errors[0]).toContain("Cannot pair");
  const missed = { driver };
  finishTrial(missed, { status: "pass", incomplete: true }, () => ({}), errors);
  expect(missed).toMatchObject({ status: "blocked", driver });
});

it("keeps interrupted paired inputs in their scheduled percentile group", () => {
  const driver = [{ effect: "key-1", op: "type" }];
  const trial = { mode: "pace", driver, delayed: true, cadence: 60 };
  expect(
    frameRanks(
      [
        { ...trial, status: "blocked" },
        {
          ...trial,
          status: "pass",
          delay: { delivery: 220 },
          keys: { alice: [{ effect: "key-1", feedbackMs: 10 }] },
        },
      ],
      2,
    ),
  ).toMatchObject([
    {
      cadenceDeliveryOperation: "60/220/first-type",
      scheduled: 2,
      observed: 1,
      missing: 1,
      cellComplete: false,
      p99: { assessment: "inconclusive", upperMs: null },
    },
  ]);
});

it("keeps missing frames in both extremes of the nearest-rank bounds", () => {
  expect(
    frameSummary([...Array(98).fill(10), undefined, undefined], true),
  ).toMatchObject({
    p90: {
      lowerMs: 10,
      upperMs: 10,
      assessment: "within target in observed sample",
    },
    p99: { lowerMs: 10, upperMs: null, assessment: "inconclusive" },
  });
  expect(
    frameSummary([...Array(98).fill(10), 85, 108], true).p99.assessment,
  ).toBe("above target in observed sample");
  expect(frameSummary(Array(99).fill(10), true).p99.assessment).toBe(
    "inconclusive",
  );
});
