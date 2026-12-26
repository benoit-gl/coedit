import { expect, it } from "vitest";
import {
  invokeFixture,
  interruptedTrial,
  markUnfinished,
  campaignStatus,
  growthProfile,
  inputQueue,
  finishTrial,
  collectTrial,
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

it("retains issued input when finish or pairing fails", async () => {
  const driver = [{ key: "x", scheduledAt: 10, issuedAt: 11 }];
  const run = {};
  const page = { evaluate: () => Promise.reject(Error("lost browser")) };
  const error = await collectTrial(page, run, {
    driver,
    calibration: { offset: 2 },
  }).catch((e) => e);
  Object.assign(run, interruptedTrial(error));
  expect(run).toMatchObject({
    status: "blocked",
    driver,
    calibration: { offset: 2 },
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
