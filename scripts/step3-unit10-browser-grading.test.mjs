import { expect, it } from "vitest";
import {
  invokeFixture,
  interruptedTrial,
  markUnfinished,
  campaignStatus,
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
