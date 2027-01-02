// From the repository root after command-path verification:
// node scripts/step3-unit10b.mjs [--smoke|--quick|--sample|--retained] [--out NEW_DIRECTORY]
// node scripts/step3-unit10b.mjs --unit11b AXIS [--smoke|--quick|--sample] [--out NEW_DIRECTORY]
// node scripts/step3-unit10b.mjs --four-way [--smoke] [--out NEW_DIRECTORY]
// node scripts/step3-unit10b.mjs --stalls [--smoke] [--out NEW_DIRECTORY]
import { traceCells, traceEditors, traceInput } from "./step3-stall-trace.mjs";
import {
  fourWayCells,
  controlSummary,
  verifyFourWay,
  editors,
} from "./step3-four-way-report.mjs";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  appendFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import { dirname, join, resolve } from "node:path";
import { URL } from "node:url";
import { parseArgs } from "node:util";
import { chromium } from "playwright";
import { createServer } from "vite";
import { sourceIdentity } from "./step3-native-publication-worker.mjs";
import { drive } from "./step3-unit10-browser-driver.mjs";
import {
  invokeFixture,
  interruptedTrial,
} from "./step3-unit10-browser-grading.mjs";
import {
  schedule,
  summarize,
  operationRanks,
} from "./step3-unit10b-report.mjs";
import {
  headroom,
  integratedCells,
  pairedRows,
} from "./step3-unit11b-report.mjs";

const { values } = parseArgs({
  options: {
    smoke: { type: "boolean" },
    quick: { type: "boolean" },
    sample: { type: "boolean" },
    retained: { type: "boolean" },
    "four-way": { type: "boolean" },
    stalls: { type: "boolean" },
    unit11b: { type: "string" },
    out: { type: "string" },
  },
});
const selected = ["smoke", "quick", "sample", "retained"].filter(
  (key) => values[key],
);
if (selected.length > 1) throw Error("Choose one campaign size");
const profile = selected[0] ?? "full";
const stalls = values.stalls ?? false;
const withControls = stalls || values["four-way"];
const participants = stalls ? traceEditors : editors;
if (
  (stalls && values["four-way"]) ||
  (withControls && values.unit11b !== undefined)
)
  throw Error("Choose one comparison");
const integrated = withControls || values.unit11b !== undefined;
const cells = stalls
  ? traceCells(profile)
  : withControls
    ? fourWayCells(profile)
    : integrated
      ? integratedCells(profile, values.unit11b)
      : schedule(profile);
const collected = integrated ? cells.map(() => []) : [];
const path = resolve(
  values.out ??
    (integrated ? "step3-evidence/unit11b-" : "step3-evidence/unit10b-"),
);
mkdirSync(dirname(path), { recursive: true });
if (values.out) mkdirSync(path);
const directory = values.out ? path : mkdtempSync(path);
const viewport = { width: 1000, height: 640 };
const controls = "qualification/step3/comparison/fourWay.html";
const app = "qualification/step3/comparison/unit10Browser.html";

const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const sha = (s) => createHash("sha256").update(s).digest("hex");
const report = {
  profile,
  ...(stalls ? { stalls: true } : withControls ? { fourWay: true } : {}),
  scope:
    "Completion describes collection and semantic checks. Evaluate interruptions, backlog and sparse ranks separately.",
  status: "incomplete",
  complete: false,
  planned: cells.flat(),
  runs: [],
  ranks: [],
};
function write(name, value) {
  const target = join(directory, name);
  const data = JSON.stringify(value) + "\n";
  writeFileSync(target + ".tmp", data);
  renameSync(target + ".tmp", target);
  return sha(data);
}
function checkpoint() {
  if (integrated) {
    if (!withControls)
      report.pairs = cells.flatMap((cell, i) => pairedRows(cell, collected[i]));
    report.ranks = cells.flatMap((cell, i) =>
      operationRanks(
        cell,
        collected[i],
        withControls ? participants : undefined,
      ).map((row) => (stalls ? { storage: cell[0].storage, ...row } : row)),
    );
  }
  write("summary.json", report);
}
function log(message) {
  console.log(message);
  appendFileSync(
    join(directory, "run.log"),
    new Date().toISOString() + " " + message + "\n",
  );
}

async function burst(page, cdp, spec, errors, journal) {
  const { carrier, aliceFirst, delivery, cycles, cadence, growth } = spec;
  const trial = { spec, stage: "open" };
  let result;
  write(journal, trial);
  try {
    const remote = await invokeFixture(page, "start", {
      mode: "pace",
      comparison: {
        carrier,
        aliceFirst,
        ...(stalls && !spec.control ? { traceWrites: spec.storage } : {}),
        ...(integrated ? { integrated } : {}),
      },
      sustain: cycles,
      cadence,
      growth,
      local: delivery === "local",
      delayed: delivery === "delayed",
      nativeRecordBytes: "all",
    });
    trial.stage = "peer";
    if (integrated) write(journal, trial);
    for (const key of remote) await page.keyboard.press(key);
    const keys = await invokeFixture(page, "prepare");
    if (withControls)
      trial.visible = await page.evaluate(
        () =>
          globalThis.document.visibilityState === "visible" &&
          globalThis.document.hasFocus(),
      );
    trial.stage = "input";
    if (integrated) write(journal, trial);
    if (stalls)
      await traceInput(
        page,
        cdp,
        keys,
        cadence,
        trial,
        join(directory, journal + ".gz"),
      );
    else await drive(page, cdp, keys, cadence, trial);
    trial.stage = "finish";
    write(journal, trial);
    Object.assign(trial, await invokeFixture(page, "finish"));
    trial.stage = "verify";
    if (integrated) {
      // Read Chromium's existing buffer after input and recovery. Only
      // --stalls also traces the drive. A gap can have no buffered entry.
      trial.longAnimationFrames = await page.evaluate(
        ([start, end]) => {
          const type = "long-animation-frame";
          if (
            !globalThis.PerformanceObserver?.supportedEntryTypes.includes(type)
          )
            return null;
          return globalThis.performance
            .getEntriesByType(type)
            .filter(
              (f) => f.startTime <= end && f.startTime + f.duration >= start,
            )
            .map((f) => ({
              startTime: f.startTime,
              duration: f.duration,
              blockingDuration: f.blockingDuration,
              firstUIEventTimestamp: f.firstUIEventTimestamp,
              renderStart: f.renderStart,
              scripts: f.scripts.map((s) => ({
                invokerType: s.invokerType,
                startTime: s.startTime,
                duration: s.duration,
                forcedStyleAndLayoutDuration: s.forcedStyleAndLayoutDuration,
              })),
            }));
        },
        [
          trial.driver[0].scheduledAt,
          trial.keys.alice.at(-1).frameAt ?? trial.keys.alice.at(-1).keydownAt,
        ],
      );
    }
    assert.equal(trial.status, "pass");
    assert.deepEqual([...errors, ...trial.errors], []);
    if (withControls) verifyFourWay(spec, trial);
    result = {
      ...(spec.control ? controlSummary(trial) : summarize(spec, trial)),
      status: trial.incomplete ? "incomplete" : "recorded",
      expectedSha256: sha(JSON.stringify(trial.expected)),
      feedback: trial.keys.alice.map((k) => k.feedbackMs),
    };
    if (integrated) {
      if (!spec.control) {
        result.baseSha256 = trial.baseSha256;
        result.headroom = headroom(result.samples, cadence);
      }
      const interval = result.ms.callbackGap.median;
      result.observedHz = interval > 0 ? 1000 / interval : null;
    }
    trial.stage = "done";
  } catch (error) {
    if (!trial.status && !page.isClosed()) {
      const partial = await invokeFixture(page, "partial").catch(
        () => undefined,
      );
      Object.assign(trial, partial);
    }
    const interruption = interruptedTrial(error, errors);
    result = {
      status:
        trial.stage === "verify" || interruption.status === "fail"
          ? "failed"
          : "blocked",
      stage: trial.stage,
      detail: interruption.detail,
    };
    trial.pageErrors = errors;
    trial.interruption = result;
  }
  return { ...spec, ...result, journal, sha256: write(journal, trial) };
}

async function runCell(browser, url, cell, trials = []) {
  // Give each editor its own context in the control experiment. Keep its
  // warmed page and saved base for both repetitions of this cell.
  const pages = new Map();
  try {
    if (withControls) {
      for (const name of participants) {
        const control = cell.find((s) => s.carrier === name).control;
        pages.set(
          name,
          await openPage(
            browser,
            control ? new URL("/" + controls, url).href : url,
          ),
        );
      }
    } else pages.set("shared", await openPage(browser, url));
    for (const spec of cell) {
      const { page, cdp, errors } = pages.get(
        withControls ? spec.carrier : "shared",
      );
      if (withControls) await page.bringToFront();
      const id = report.runs.length + 1;
      const { carrier, axis, cadence, delivery, iteration } = spec;
      log(
        [
          id + "/" + report.planned.length,
          carrier,
          axis,
          ...(stalls ? [spec.storage] : []),
          cadence,
          delivery,
          iteration,
        ].join(" "),
      );
      const trial = await burst(
        page,
        cdp,
        spec,
        errors,
        "burst-" + id + ".json",
      );
      trials.push(trial);
      const { feedback, ...summary } = trial;
      delete summary.samples;
      report.runs.push(summary);
      checkpoint();
      if (!feedback) {
        report.status = summary.status;
        throw Error(summary.detail);
      }
      assert.equal(
        trial.expectedSha256,
        trials.find(
          (t) => t.cycles === trial.cycles && t.control === trial.control,
        ).expectedSha256,
        "Mismatched fixture expectations",
      );
      if (integrated && !spec.control)
        assert.equal(
          trial.baseSha256,
          trials.find((t) => t.carrier === carrier).baseSha256,
          "Starting state changed within a cell",
        );
      if (summary.status === "incomplete")
        log("Incomplete peer overlap or distinct frames");
    }
  } finally {
    if (!integrated) report.ranks.push(...operationRanks(cell, trials));
    for (const { page } of pages.values()) await page.close();
  }
}

async function openPage(browser, url) {
  const page = await browser.newPage({ viewport });
  const errors = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  page.on("crash", () => errors.push("Renderer crashed"));
  page.on("console", (msg) => {
    if (msg.type() === "error") log(msg.text());
  });
  await page.goto(url);
  await page.waitForFunction(() => globalThis.unit10 !== undefined);
  const cdp = await page.context().newCDPSession(page);
  return { page, cdp, errors };
}

let server, browser;
log("Writing " + profile + " journals to " + directory);
checkpoint();
try {
  const sources = sourceIdentity();
  if (integrated)
    for (const path of [
      app,
      ...(stalls
        ? [controls, ".github/workflows/step3-stall-trace.yml"]
        : withControls
          ? [controls, ".github/workflows/step3-four-way.yml"]
          : [".github/workflows/step3-unit11b.yml"]),
    ])
      sources.sources.push({ path, sha256: sha(readFileSync(path)) });
  write("sources.json", sources);
  const packages = [
    "@automerge/automerge",
    "yjs",
    "lib0",
    "playwright",
    "vite",
    "prosemirror-model",
    "prosemirror-state",
    "prosemirror-view",
    ...(integrated ? ["fugue"] : []),
  ];
  report.environment = {
    revision: git("rev-parse", "HEAD"),
    ...(integrated
      ? {
          githubHead: process.env.GITHUB_HEAD_SHA,
          githubBase: process.env.GITHUB_BASE_SHA,
          githubRun: process.env.GITHUB_RUN_ID,
          githubAttempt: process.env.GITHUB_RUN_ATTEMPT,
        }
      : {}),
    workingTree: git("status", "--porcelain"),
    platform: os.platform(),
    release: os.release(),
    arch: os.arch(),
    cpu: os.cpus()[0]?.model,
    logicalCpus: os.cpus().length,
    available: os.availableParallelism(),
    memoryBytes: os.totalmem(),
    node: process.version,
    viewport,
    packages: Object.fromEntries(
      packages.map((p) => [
        p,
        JSON.parse(
          readFileSync(join("node_modules", p, "package.json"), "utf8"),
        ).version,
      ]),
    ),
  };
  server = await createServer({
    configFile: false,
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
    optimizeDeps: { entries: withControls ? [app, controls] : [app] },
    server: { host: "127.0.0.1", port: 0, hmr: false },
  });
  await server.listen();
  browser = await chromium.launch();
  report.environment.browser = browser.version();
  if (integrated) checkpoint();
  const url =
    "http://127.0.0.1:" + server.httpServer.address().port + "/" + app;
  for (const [i, cell] of cells.entries())
    await runCell(browser, url, cell, collected[i]);
  if (report.runs.every((r) => r.status === "recorded")) {
    report.complete = true;
    report.status = "recorded";
  } else process.exitCode = 3;
} catch (error) {
  report.error = String(error.stack ?? error);
  log(report.error);
  process.exitCode = report.status === "failed" ? 2 : 1;
} finally {
  checkpoint();
  log(
    report.status +
      " (" +
      report.runs.length +
      "/" +
      report.planned.length +
      " bursts)",
  );
  try {
    await browser?.close();
  } finally {
    await server?.close();
  }
}
