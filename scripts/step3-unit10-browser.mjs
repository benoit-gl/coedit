/* global window */
import {
  storageOptions,
  selectStorage,
} from "../qualification/step3/comparison/unit10Storage.mjs";
import { chromium } from "playwright";
import { createServer } from "vite";
import { cpus, release } from "node:os";
import { resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { performance } from "node:perf_hooks";
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import {
  invokeFixture,
  interruptedTrial,
  markUnfinished,
  campaignStatus,
  growthProfile,
  inputQueue,
} from "./step3-unit10-browser-grading.mjs";

const { values } = parseArgs({
  options: {
    ...storageOptions,
    sustain: { type: "string" },
    cadence: { type: "string" },
    delivery: { type: "string" },
    history: { type: "string" },
    blocks: { type: "string" },
    batch: { type: "boolean", default: false },
    repetitions: { type: "string", default: "1" },
  },
});
const growth = growthProfile(values);
const nativeRecordBytes = selectStorage(values);
const repetitions = Number(values.repetitions);
if (!Number.isSafeInteger(repetitions) || repetitions < 1)
  throw Error("--repetitions expects a positive integer");

async function drive(page, cdp, keys, cadence) {
  const clock = [];
  for (let i = 0; i < 9; i++) {
    const before = performance.now();
    const browser = await page.evaluate(() => window.performance.now());
    const after = performance.now();
    clock.push({ offset: browser - (before + after) / 2, rtt: after - before });
  }
  const calibration = clock.sort((a, b) => a.rtt - b.rtt)[0];
  const start = performance.now() + 50,
    driver = [],
    pending = [];
  for (const [i, { key, shift, op, effect }] of keys.entries()) {
    const deadline = start + i * cadence;
    while (performance.now() < deadline)
      await sleep(Math.max(0, deadline - performance.now() - 1));
    const issued = performance.now();
    const letter = key.length === 1;
    const code = letter ? "Key" + key.toUpperCase() : key;
    const virtual = letter
      ? key.toUpperCase().charCodeAt(0)
      : { ArrowLeft: 37, Backspace: 8, Delete: 46 }[key];
    const p = {
      key,
      code,
      windowsVirtualKeyCode: virtual,
      modifiers: shift ? 8 : 0,
    };
    pending.push(
      cdp.send("Input.dispatchKeyEvent", {
        ...p,
        type: letter ? "keyDown" : "rawKeyDown",
        ...(letter ? { text: key, unmodifiedText: key } : {}),
      }),
    );
    pending.push(cdp.send("Input.dispatchKeyEvent", { ...p, type: "keyUp" }));
    driver.push({
      key,
      op,
      effect,
      scheduledAt: deadline + calibration.offset,
      issuedAt: issued + calibration.offset,
    });
  }
  await Promise.all(pending);
  return { calibration, driver };
}

function summarize(record, driver) {
  const issued = driver.map((r) => r.issuedAt),
    deadlines = driver.map((r) => r.scheduledAt);
  const editing = record.keys.alice.filter((r) => r.editing);
  const last = deadlines.at(-1);
  const stages = [
    ...record.keys.alice.flatMap((r) => [
      r.keydownAt,
      r.publishedAt,
      r.storedAt,
      r.frameAt,
    ]),
    ...record.remote.map((r) => r.frameAt),
  ].filter(Number.isFinite);
  return {
    ...inputQueue(record.keys.alice, driver),
    missedIssueDeadlines: driver.filter((r) => r.issuedAt > r.scheduledAt)
      .length,
    maxDriverBacklog: Math.max(
      ...deadlines.map(
        (t) =>
          deadlines.filter((d) => d <= t).length -
          issued.filter((d) => d <= t).length,
      ),
    ),
    drainAfterLastDeadlineMs: Math.max(0, ...stages.map((t) => t - last)),
    editingKeys: editing.length,
    published: editing.filter((r) => r.publishedAt !== undefined).length,
    frameObserved: editing.filter((r) => r.frameAt !== undefined).length,
    coalesced: editing.filter((r) => r.superseded).length,
    absent: editing.filter((r) => r.frameAt === undefined && !r.superseded)
      .length,
  };
}

// An unobserved revision could have occupied any rank. Keep both extremes
// in the denominator; a null upper bound means no finite bound is available.
function frameRanks(cases) {
  const groups = new Map();
  for (const trial of cases.filter(
    (c) => c.mode === "pace" && !c.warmup && c.driver,
  )) {
    for (const key of trial.driver.filter((k) => k.effect)) {
      const group = [
        trial.cadence,
        trial.delay.delivery,
        key.effect === "key-1" ? "first-type" : key.op,
      ].join("/");
      if (!groups.has(group)) groups.set(group, []);
      const received = trial.keys.alice.find((k) => k.effect === key.effect);
      groups
        .get(group)
        .push(trial.status === "pass" ? received?.feedbackMs : undefined);
    }
  }
  return [...groups].map(([group, all]) => {
    const values = all.filter(Number.isFinite).sort((a, b) => a - b);
    const missing = all.length - values.length;
    const [cadence, delay] = group.split("/").map(Number);
    const cellComplete =
      cases.filter(
        (c) =>
          c.mode === "pace" &&
          !c.warmup &&
          c.status === "pass" &&
          c.cadence === cadence &&
          c.delay.delivery === delay,
      ).length === repetitions;
    const rank = (p, targetMs, minN) => {
      const i = Math.ceil(all.length * p) - 1;
      const lowerMs = i < missing ? 0 : values[i - missing];
      const upperMs = values[i] ?? null;
      let assessment = "inconclusive";
      if (cellComplete && all.length >= minN) {
        if (upperMs !== null && upperMs <= targetMs)
          assessment = "within target in observed sample";
        if (lowerMs > targetMs) assessment = "above target in observed sample";
      }
      return { targetMs, lowerMs, upperMs, assessment };
    };
    return {
      cadenceDeliveryOperation: group,
      scheduled: all.length,
      cellComplete,
      observed: values.length,
      missing,
      p90: rank(0.9, 50, 10),
      p99: rank(0.99, 75, 100),
    };
  });
}

const sustained = values.sustain !== undefined;
const sustain = Number(values.sustain);
const cadence = Number(values.cadence);
if (
  sustained
    ? !Number.isSafeInteger(sustain) ||
      sustain < 1 ||
      ![60, 80].includes(cadence) ||
      !["local", "peer", "delayed"].includes(values.delivery) ||
      values.batch
    : values.cadence !== undefined || values.delivery !== undefined
)
  throw Error(
    "Use --sustain N --cadence 60|80 --delivery local|peer|delayed without --batch",
  );

const schedule = (
  sustained
    ? [
        {
          mode: "pace",
          sustain,
          cadence,
          local: values.delivery === "local",
          delayed: values.delivery === "delayed",
          growth,
        },
      ]
    : [
        { mode: "split" },
        { mode: "join" },
        ...[80, 60].flatMap((cadence) =>
          [false, true].map((delayed) => ({
            mode: "pace",
            batch: values.batch,
            cadence,
            delayed,
            growth,
          })),
        ),
      ]
).map((fixture) => {
  const config = { ...fixture, nativeRecordBytes };
  const iterations =
    config.mode === "pace"
      ? Array.from({ length: repetitions + 1 }, (_, i) => i)
      : [1];
  return {
    config,
    trials: iterations.map((iteration) => ({
      ...config,
      ...(sustained && iteration === 0
        ? { sustain: Math.min(3, sustain) }
        : {}),
      iteration,
      warmup: iteration === 0,
    })),
  };
});
const cases = schedule.flatMap((group) => group.trials);
const report = { scenario: 7, growth, subcases: cases };
const runnerErrors = [];
let server, browser;
try {
  server = await createServer({
    configFile: false,
    root: process.cwd(),
    logLevel: "error",
    resolve: {
      alias: [
        {
          find: /^@automerge\/automerge$/,
          replacement: resolve(
            "node_modules/@automerge/automerge/dist/mjs/entrypoints/fullfat_base64.js",
          ),
        },
      ],
    },
    optimizeDeps: {
      entries: ["qualification/step3/comparison/unit10Browser.html"],
    },
    server: { host: "127.0.0.1", port: 0, hmr: false },
  });
  await server.listen();
  const url =
    "http://127.0.0.1:" +
    server.httpServer.address().port +
    "/qualification/step3/comparison/unit10Browser.html";
  browser = await chromium.launch();
  report.environment = {
    browser: browser.version(),
    node: process.version,
    os: release(),
    cpu: cpus()[0].model,
    packages: Object.fromEntries(
      ["@automerge/automerge", "playwright", "prosemirror-view", "vite"].map(
        (p) => [
          p,
          JSON.parse(readFileSync(resolve("node_modules", p, "package.json")))
            .version,
        ],
      ),
    ),
  };
  for (const { config, trials } of schedule) {
    let ctx;
    try {
      ctx = await browser.newContext({
        viewport: { width: 1000, height: 640 },
      });
      const page = await ctx.newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.goto(url);
      await page.waitForFunction(() => window.unit10, undefined, {
        timeout: 20000,
      });
      const cdp = await ctx.newCDPSession(page);
      for (const [index, run] of trials.entries()) {
        errors.length = 0;
        let timing, record;
        try {
          const remoteKeys = await invokeFixture(page, "start", {
            ...config,
            sustain: run.sustain,
          });
          for (const key of remoteKeys) await page.keyboard.press(key);
          const keys = await invokeFixture(page, "prepare");
          timing = keys.length
            ? await drive(page, cdp, keys, config.cadence)
            : null;
          record = await invokeFixture(page, "finish");
        } catch (error) {
          Object.assign(run, interruptedTrial(error, errors));
          if (index < trials.length - 1) {
            await page.reload();
            await page.waitForFunction(() => window.unit10, undefined, {
              timeout: 20000,
            });
          }
          continue;
        }
        if (errors.length) {
          record.status = "fail";
          record.errors.push(...errors);
        }
        Object.assign(run, record);
        if (timing) {
          try {
            Object.assign(run, timing, {
              backlog: summarize(record, timing.driver),
            });
          } catch (error) {
            runnerErrors.push(String(error));
          }
        }
      }
    } catch (error) {
      markUnfinished(trials, error);
    } finally {
      try {
        if (browser.isConnected()) await ctx?.close();
      } catch (error) {
        if (browser.isConnected()) runnerErrors.push(String(error));
      }
    }
  }
} catch (error) {
  markUnfinished(cases, error);
} finally {
  for (const resource of [
    browser?.isConnected() ? browser : undefined,
    server,
  ]) {
    try {
      await resource?.close();
    } catch (error) {
      if (resource !== browser || browser.isConnected())
        runnerErrors.push(String(error));
    }
  }
}
report.status = campaignStatus(cases);
const measured = cases.filter((c) => !c.warmup);
const failedWarmups = cases.filter(
  (c) => c.warmup && c.status === "fail",
).length;
report.detail =
  measured
    .filter((c) => c.mode !== "pace")
    .map((c) => c.mode + " " + c.status)
    .join(", ") +
  "; paced bursts " +
  measured.filter((c) => c.mode === "pace" && c.status === "pass").length +
  "/" +
  (sustained ? 1 : 4) * repetitions +
  " passed";
if (failedWarmups) report.detail += "; failed warm-ups " + failedWarmups;
const pending = cases.filter((c) => c.incomplete);
if (pending.length)
  report.detail +=
    "; incomplete " + pending.length + " (" + pending[0].detail + ")";
if (!sustained) report.localFeedbackRanks = frameRanks(measured);
if (runnerErrors.length) report.runnerErrors = runnerErrors;
report.method = {
  transport:
    "Two writable carriers and mounted ProseMirror editors in one Chromium document. Receive frozen native messages on a staged Automerge fork. Record project, reconcile or unchanged for each packet. Refresh the affected targets or remount the reconciled state. Reopen both documents after the frame measurements.",
  clock:
    "All interval endpoints use the same document performance.now clock. The first matching requestAnimationFrame callback is a pre-paint observation. Driver times use the narrowest of nine midpoint/round-trip calibrations.",
  measuredRepetitionsPerCell: repetitions,
  warmupsPerCell: 1,
  incoming: values.batch
    ? "Bob types abc, presses Backspace three times and inserts !. Send the seven edits together during Alice's burst."
    : "Bob inserts ! during the offline phase. Send that one edit during Alice's burst.",
  pacing:
    "One nine-key correction motif per burst, repeated in 60/80 ms × normal/delayed cells. Both writers use trusted Chromium input. Alice returns seven edits in one packet after typing stops. Normal/delayed persistence writes individual native key changes to IndexedDB at 0/120 ms, inbound delivery at 0/220 ms after Alice's first publication.",
  scope:
    "Only bursts with correct combined text, attribution, effects and receipt contribute frame samples. Only complete measured cells score targets. Nearest-rank local feedback bounds include missing editing-key frames. Sparse samples (fewer than 10 for p90 or 100 for p99) are inconclusive. Timing targets apply only to keydown-to-frame. Semantic pass/fail is independent of timing targets. Structural probes and paced trials use separate fixture expectations.",
};
if (sustained) {
  report.method.incoming = values.delivery;
  report.method.pacing =
    "Repeated correction sequence with a new peer insertion every nine keys except for the local control. Delayed runs use 220 ms arrival and 120 ms persistence delays. Warm up with up to three sequences.";
  report.method.transport =
    "Mounted typing receiver with frozen single-change packets. Cold replay the receiver after timing. No return packet.";
  report.method.scope =
    "Semantic checks and feedback samples for sustained input. No timing-based correctness decisions.";
}
console.log(JSON.stringify(report));
if (runnerErrors.length) process.exitCode = 1;
else if (report.status === "fail") process.exitCode = 2;
else if (report.status === "blocked") process.exitCode = 3;
