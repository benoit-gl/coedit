import { chromium } from "playwright";
import { URL } from "node:url";
import { execFileSync } from "node:child_process";
import { additionalStages, checkOutput, runStage } from "./step3-campaign.mjs";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { arch, cpus, platform, release, totalmem } from "node:os";
import {
  parseEditorTraversal,
  parseNodeEditorTraversal,
} from "./step3-editor-traversal.mjs";
import {
  parseBrowserReference,
  summarizeBrowserReference,
} from "./step3-browser-reference-report.mjs";

const args = process.argv.slice(2);
if (args.some((arg) => arg !== "--ordinary-only"))
  throw new Error("Usage: npm run step3:qualification -- [--ordinary-only]");
const ordinaryOnly = args.includes("--ordinary-only");
const scope = ordinaryOnly ? "ordinary-edit" : "full-step3";
const fullStages = [
  { name: "headless-common-suites", args: ["run", "test"] },
  { name: "chromium-editor-suites", args: ["run", "test:browser"] },
  {
    name: "paired-carriers-and-allocators",
    output: "measurements.json",
    args: ["run", "step3:measure"],
  },
  {
    name: "snapshot-versus-targeted",
    output: "snapshot-comparison.json",
    args: ["run", "step3:snapshot-comparison"],
  },
  {
    name: "ordinary-edit-comparison",
    output: "ordinary-edit.json",
    args: ["run", "step3:ordinary-edit"],
  },
  ...additionalStages,
  {
    name: "nonselectable-loro-reference",
    output: "loro-reference.json",
    args: ["run", "step3:loro"],
  },
];
const stages = ordinaryOnly
  ? fullStages.filter((stage) =>
      [
        "headless-common-suites",
        "chromium-editor-suites",
        "ordinary-edit-comparison",
      ].includes(stage.name),
    )
  : fullStages;
await mkdir("step3-evidence", { recursive: true });
if ((await readdir("step3-evidence")).length !== 0)
  throw new Error(
    "step3-evidence is not empty. Preserve or move its prior results before starting a new run.",
  );
const results = [];
const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const revision = git("rev-parse", "HEAD");
const workingTree = git("status", "--porcelain");
const env = {
  ...process.env,
  GITHUB_SHA: revision,
  STEP3_REVISION: revision,
  STEP3_DIRTY: String(workingTree !== ""),
  STEP3_STRUCTURAL_SMOKE: "0",
  STEP3_ALLOCATOR_SMOKE: "0",
  STEP3_ADMISSION_SMOKE: "0",
};
const profile = JSON.parse(
  await readFile("qualification/step3/comparison/profile.json", "utf8"),
);
async function checkpoint(status) {
  await writeFile(
    "step3-evidence/runner.json",
    JSON.stringify(
      {
        scope,
        status,
        revision,
        workingTree,
        profile: profile.id,
        runId: process.env.GITHUB_RUN_ID ?? null,
        expected: stages.map((s) => s.name),
        stages: results,
      },
      null,
      2,
    ) + "\n",
  );
}
await checkpoint("running");
for (const stage of stages) {
  const started = new Date().toISOString();
  const captureBrowser = stage.name === "chromium-editor-suites";
  const captureNode = stage.name === "headless-common-suites";
  console.log("Running " + stage.name);
  const execution = runStage(stage, "step3-evidence", env);
  let stageError = execution.error?.message ?? null;
  if (!stage.stdout || execution.status !== 0)
    process.stdout.write(execution.stdout);
  process.stderr.write(execution.stderr);
  if (!stageError && execution.status === 0) {
    try {
      checkOutput(stage, "step3-evidence");
    } catch (error) {
      stageError = error.message;
    }
  }
  if (captureNode && !stageError && execution.status === 0) {
    try {
      const observations = parseNodeEditorTraversal(execution.stdout ?? "");
      await writeFile(
        "step3-evidence/node-editor-traversal.json",
        JSON.stringify(
          {
            revision,
            environment: {
              platform: platform(),
              release: release(),
              arch: arch(),
              node: process.version,
              cpu: cpus()[0]?.model,
              cpus: cpus().length,
              ramBytes: totalmem(),
            },
            ...observations,
          },
          null,
          2,
        ) + "\n",
      );
    } catch (error) {
      stageError = `Node evidence collection failed: ${error.message}`;
    }
  }
  if (captureBrowser) {
    if (!stageError && execution.status === 0) {
      const matches = [
        ...(execution.stdout ?? "").matchAll(
          /STEP3_EDITOR_FEEDBACK_JSON=(\{[^\r\n]*\})/g,
        ),
      ];
      try {
        const ordinaryEnvironment = await captureOrdinaryBrowserEnvironment();
        const referenceProfile = JSON.parse(
          await readFile(
            new URL(
              "../qualification/step3/comparison/browser-reference-profile.json",
              import.meta.url,
            ),
            "utf8",
          ),
        );
        const reference = parseBrowserReference(
          execution.stdout ?? "",
          referenceProfile,
        );
        if (reference.errors.length)
          throw Error(
            `Browser/reference observations incomplete: ${reference.errors.join("; ")}`,
          );
        await writeFile(
          "step3-evidence/browser-reference.json",
          JSON.stringify(
            {
              status: "complete",
              revision,
              environment: ordinaryEnvironment,
              profile: referenceProfile,
              ...reference,
              summaries: summarizeBrowserReference(reference.rows),
            },
            null,
            2,
          ) + "\n",
        );
        if (matches.length !== 1)
          throw new Error("Expected exactly one browser measurement record.");
        const browser = JSON.parse(matches[0][1]);
        if (!Array.isArray(browser.samples) || browser.samples.length !== 14)
          throw new Error("Browser measurement samples are incomplete.");
        await writeFile(
          "step3-evidence/editor-feedback.json",
          JSON.stringify(
            {
              revision,
              environment: {
                platform: platform(),
                release: release(),
                arch: arch(),
                node: process.version,
                cpu: cpus()[0]?.model,
                cpus: cpus().length,
                ramBytes: totalmem(),
              },
              ...browser,
            },
            null,
            2,
          ) + "\n",
        );
        const workloadMatches = [
          ...(execution.stdout ?? "").matchAll(
            /STEP3_EDITOR_WORKLOADS_JSON=(\{[^\r\n]*\})/g,
          ),
        ];
        if (workloadMatches.length !== 1)
          throw new Error("Expected exactly one browser workload record.");
        const workloads = JSON.parse(workloadMatches[0][1]);
        if (
          workloads.profile?.cases?.length !== 12 ||
          !Array.isArray(workloads.samples) ||
          workloads.samples.length !== 168 ||
          !Array.isArray(workloads.summaries) ||
          workloads.summaries.length !== 24
        )
          throw new Error("Browser workload samples are incomplete.");
        await writeFile(
          "step3-evidence/editor-workloads.json",
          JSON.stringify(
            {
              revision,
              environment: {
                platform: platform(),
                release: release(),
                arch: arch(),
                node: process.version,
                cpu: cpus()[0]?.model,
                cpus: cpus().length,
                ramBytes: totalmem(),
              },
              ...workloads,
            },
            null,
            2,
          ) + "\n",
        );
        const traversal = parseEditorTraversal(execution.stdout ?? "");
        await writeFile(
          "step3-evidence/editor-traversal.json",
          JSON.stringify(
            {
              revision,
              environment: {
                platform: platform(),
                release: release(),
                arch: arch(),
                node: process.version,
                cpu: cpus()[0]?.model,
                cpus: cpus().length,
                ramBytes: totalmem(),
              },
              observations: traversal,
            },
            null,
            2,
          ) + "\n",
        );
        const ordinaryMatches = [
          ...(execution.stdout ?? "").matchAll(
            /STEP3_ORDINARY_BROWSER_JSON=(\{[^\r\n]*\})/g,
          ),
        ];
        if (ordinaryMatches.length !== 1)
          throw new Error(
            "Expected exactly one ordinary editor browser record.",
          );
        const ordinary = JSON.parse(ordinaryMatches[0][1]);
        if (
          ordinary.status !== "complete" ||
          ordinary.samples?.length !== 270 ||
          ordinary.diagnostics?.length !== 18
        )
          throw new Error("Ordinary browser evidence is incomplete.");
        await writeFile(
          "step3-evidence/ordinary-browser.json",
          JSON.stringify(
            {
              revision,
              environment: ordinaryEnvironment,
              ...ordinary,
            },
            null,
            2,
          ) + "\n",
        );
        const isolationMatches = [
          ...(execution.stdout ?? "").matchAll(
            /STEP3_DOWNSTREAM_ISOLATION_JSON=(\{[^\r\n]*\})/g,
          ),
        ];
        if (isolationMatches.length !== 1)
          throw new Error("Expected exactly one downstream isolation record.");
        const isolation = JSON.parse(isolationMatches[0][1]);
        if (
          !Array.isArray(isolation.samples) ||
          isolation.samples.length !== 28 ||
          !Array.isArray(isolation.summaries) ||
          isolation.summaries.length !== 4
        )
          throw new Error("Downstream isolation samples are incomplete.");
        await writeFile(
          "step3-evidence/downstream-isolation.json",
          JSON.stringify(
            {
              revision,
              environment: {
                platform: platform(),
                release: release(),
                arch: arch(),
                node: process.version,
                cpu: cpus()[0]?.model,
                cpus: cpus().length,
                ramBytes: totalmem(),
              },
              ...isolation,
            },
            null,
            2,
          ) + "\n",
        );
      } catch (error) {
        stageError = `Browser evidence collection failed: ${error.message}`;
      }
    }
  }
  results.push({
    stage: stage.name,
    started,
    finished: new Date().toISOString(),
    exitCode: execution.status,
    signal: execution.signal,
    error: stageError,
  });
  if (stageError || execution.status !== 0) {
    await checkpoint("failed");
    throw new Error(
      `Step 3 qualification stage ${stage.name} failed: ${stageError ?? execution.status}`,
    );
  }
  await checkpoint(results.length === stages.length ? "complete" : "running");
}

// Capture the exact pinned executable used by the Chromium suite, rather than
// guessing its full version from reduced User-Agent strings.
async function captureOrdinaryBrowserEnvironment() {
  const browser = await chromium.launch({ headless: true });
  let browserVersion;
  try {
    browserVersion = browser.version();
  } finally {
    await browser.close();
  }
  const packages = Object.fromEntries(
    await Promise.all(
      [
        "playwright",
        "yjs",
        "@automerge/automerge",
        "prosemirror-view",
        "prosemirror-state",
      ].map(async (name) => [
        name,
        JSON.parse(
          await readFile(
            new URL(`../node_modules/${name}/package.json`, import.meta.url),
            "utf8",
          ),
        ).version,
      ]),
    ),
  );
  return {
    platform: platform(),
    release: release(),
    arch: arch(),
    node: process.version,
    cpu: cpus()[0]?.model,
    logicalCpus: cpus().length,
    ramBytes: totalmem(),
    browser: {
      name: "Chromium",
      version: browserVersion,
      method:
        "same pinned Playwright executable, version captured in a separate launch after suite",
    },
    packages,
  };
}
