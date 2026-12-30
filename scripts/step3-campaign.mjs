// Run the existing bounded fixtures serially in the same job as the paired measurements.
// The argument vectors are internal constants. Only the npm stages need a Windows shell.
import { spawnSync } from "node:child_process";
import { closeSync, openSync, readFileSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";

export const additionalStages = [
  ...["admission-boundary", "structural-stress", "allocator-stress"].map(
    (name) => ({
      name,
      node: [`scripts/step3-${name}.mjs`, `step3-evidence/${name}.json`],
      output: name + ".json",
    }),
  ),
  ...["range-qualification", "mixed-history", "replacement-fanin"].map(
    (name) => ({
      name,
      node: [`scripts/step3-${name}.mjs`],
      stdout: name + ".json",
    }),
  ),
  ...["yjs", "automerge"].map((candidate) => ({
    name: "lifecycle-" + candidate,
    node: ["scripts/step3-lifecycle-growth.mjs"],
    env: {
      STEP3_LIFECYCLE_CANDIDATE: candidate,
      STEP3_LIFECYCLE_CHECKPOINTS: "20,100,200",
    },
    stdout: "lifecycle-" + candidate + ".json",
  })),
  {
    name: "command-bytes",
    node: [
      "scripts/step3-immutable-runs.mjs",
      "--unit10-versioned",
      "--all-bytes",
      "--out",
      "step3-evidence/command-bytes.jsonl",
    ],
    output: "command-bytes.jsonl",
  },
];

// Write directly to files so an interrupted child leaves its completed observations behind.
export function runStage(stage, directory, env) {
  const stdout = join(directory, stage.stdout ?? stage.name + ".stdout.log");
  const stderr = join(directory, stage.name + ".stderr.log");
  const out = openSync(stdout, "wx");
  let err;
  try {
    err = openSync(stderr, "wx");
    const windowsShell = !stage.node && process.platform === "win32";
    const result = spawnSync(
      stage.node ? process.execPath : windowsShell ? "npm.cmd" : "npm",
      stage.node ?? stage.args,
      {
        stdio: ["ignore", out, err],
        shell: windowsShell,
        env: { ...env, ...stage.env },
      },
    );
    return {
      status: result.status,
      signal: result.signal,
      error: result.error,
      stdout: readFileSync(stdout, "utf8"),
      stderr: readFileSync(stderr, "utf8"),
    };
  } finally {
    closeSync(out);
    if (err !== undefined) closeSync(err);
  }
}

export function checkOutput(stage, directory) {
  const file = stage.output ?? stage.stdout;
  if (!file) return;
  const raw = readFileSync(join(directory, file), "utf8");
  if (stage.name === "command-bytes") {
    const rows = raw
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line));
    const config = rows[0].configuration;
    assert.equal(config.nativeRecordBytes, "all");
    assert.equal(config.paragraphRoutingVersion, 3);
    assert.equal(config.cases.length, 10);
    const cases = rows.filter((row) => row.kind === "case");
    assert.deepEqual(
      cases.map((row) => row.shape),
      config.cases,
    );
    assert(cases.every((row) => row.semanticsVerified));
    assert.deepEqual(rows.at(-1), {
      kind: "complete",
      complete: true,
      semanticsVerified: true,
    });
    return;
  }
  const result = JSON.parse(raw);
  if (stage.name.startsWith("lifecycle-")) {
    assert.equal(result.candidate, stage.env.STEP3_LIFECYCLE_CANDIDATE);
    assert.deepEqual(result.profile.checkpoints, [20, 100, 200]);
    assert.deepEqual(
      result.samples.map((sample) => sample.effects),
      result.profile.checkpoints,
    );
  } else if (stage.name === "replacement-fanin") {
    assert.equal(result.rows.length, 2 * 5 * 3);
  } else {
    assert(
      ["completed", "complete"].includes(result.status),
      file + " incomplete",
    );
  }
}
