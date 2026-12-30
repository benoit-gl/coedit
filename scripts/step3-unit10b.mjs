// From the repository root after command-path verification:
// node scripts/step3-unit10b.mjs [--smoke|--quick|--sample|--retained] [--out NEW_DIRECTORY]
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

const { values } = parseArgs({
  options: {
    smoke: { type: "boolean" },
    quick: { type: "boolean" },
    sample: { type: "boolean" },
    retained: { type: "boolean" },
    out: { type: "string" },
  },
});
const selected = ["smoke", "quick", "sample", "retained"].filter(
  (key) => values[key],
);
if (selected.length > 1) throw Error("Choose one campaign size");
const profile = selected[0] ?? "full";
const cells = schedule(profile);
const path = resolve(values.out ?? "step3-evidence/unit10b-");
mkdirSync(dirname(path), { recursive: true });
if (values.out) mkdirSync(path);
const directory = values.out ? path : mkdtempSync(path);
const viewport = { width: 1000, height: 640 };
const app = "qualification/step3/comparison/unit10Browser.html";

const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const sha = (s) => createHash("sha256").update(s).digest("hex");
const report = {
  profile,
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
      comparison: { carrier, aliceFirst },
      sustain: cycles,
      cadence,
      growth,
      local: delivery === "local",
      delayed: delivery === "delayed",
      nativeRecordBytes: "all",
    });
    trial.stage = "peer";
    for (const key of remote) await page.keyboard.press(key);
    const keys = await invokeFixture(page, "prepare");
    trial.stage = "input";
    await drive(page, cdp, keys, cadence, trial);
    trial.stage = "finish";
    write(journal, trial);
    Object.assign(trial, await invokeFixture(page, "finish"));
    trial.stage = "verify";
    assert.equal(trial.status, "pass");
    assert.deepEqual([...errors, ...trial.errors], []);
    result = {
      ...summarize(spec, trial),
      status: trial.incomplete ? "incomplete" : "recorded",
      expectedSha256: sha(JSON.stringify(trial.expected)),
      feedback: trial.keys.alice.map((k) => k.feedbackMs),
    };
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

async function runCell(browser, url, cell) {
  const page = await browser.newPage({ viewport });
  const trials = [];
  const errors = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  page.on("crash", () => errors.push("Renderer crashed"));
  page.on("console", (msg) => {
    if (msg.type() === "error") log(msg.text());
  });
  try {
    await page.goto(url);
    await page.waitForFunction(() => globalThis.unit10 !== undefined);
    const cdp = await page.context().newCDPSession(page);
    for (const spec of cell) {
      const id = report.runs.length + 1;
      const { carrier, axis, cadence, delivery, iteration } = spec;
      log(
        [
          id + "/" + report.planned.length,
          carrier,
          axis,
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
      report.runs.push(summary);
      write("summary.json", report);
      if (!feedback) {
        report.status = summary.status;
        throw Error(summary.detail);
      }
      assert.equal(
        trial.expectedSha256,
        trials.find((t) => t.cycles === trial.cycles).expectedSha256,
        "Mismatched fixture expectations",
      );
      if (summary.status === "incomplete")
        log("Incomplete peer overlap or distinct frames");
    }
  } finally {
    report.ranks.push(...operationRanks(cell, trials));
    await page.close();
  }
}

let server, browser;
log("Writing " + profile + " journals to " + directory);
write("summary.json", report);
try {
  write("sources.json", sourceIdentity());
  const packages = [
    "@automerge/automerge",
    "yjs",
    "lib0",
    "playwright",
    "vite",
    "prosemirror-model",
    "prosemirror-state",
    "prosemirror-view",
  ];
  report.environment = {
    revision: git("rev-parse", "HEAD"),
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
    optimizeDeps: { entries: [app] },
    server: { host: "127.0.0.1", port: 0, hmr: false },
  });
  await server.listen();
  browser = await chromium.launch();
  report.environment.browser = browser.version();
  const url =
    "http://127.0.0.1:" + server.httpServer.address().port + "/" + app;
  for (const cell of cells) await runCell(browser, url, cell);
  if (report.runs.every((r) => r.status === "recorded")) {
    report.complete = true;
    report.status = "recorded";
  } else process.exitCode = 3;
} catch (error) {
  report.error = String(error.stack ?? error);
  log(report.error);
  process.exitCode = report.status === "failed" ? 2 : 1;
} finally {
  write("summary.json", report);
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
