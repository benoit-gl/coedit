// Opt-in qualification. Each process writes its own raw journal, including incomplete runs.
import { expectedLayout } from "../qualification/step3/comparison/unit10Storage.mjs";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { sourceIdentity } from "./step3-native-publication-worker.mjs";
import { qualificationCandidateSha256 } from "./step3-unit10-lifecycle-recovery.mjs";
import { createHash } from "node:crypto";
import {
  closeSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { cpus, platform, release } from "node:os";
import { parseArgs } from "node:util";

const { values } = parseArgs({
  options: {
    out: { type: "string" },
    "all-bytes": { type: "boolean" },
    "trie-checkout": { type: "string" },
    adapter: { type: "string" },
    "full-history": { type: "boolean" },
    h500: { type: "boolean" },
    "native-trace": { type: "boolean" },
    repetitions: { type: "string" },
  },
});
const root = resolve(import.meta.dirname, "..");
const outputParent = resolve(values.out ?? join(root, "step3-evidence"));
mkdirSync(outputParent, { recursive: true });
const output = mkdtempSync(join(outputParent, "unit10-"));
console.error("Unit 10 evidence:", output);
const byteArgs = values["all-bytes"] ? ["--all-bytes"] : [];
const nativeLayout = expectedLayout(values["all-bytes"] ? "all" : false);
const candidateSha256 = qualificationCandidateSha256(
  sourceIdentity(),
  nativeLayout,
);
const rows = [];
const errors = [];

function record(row) {
  // The individual journal retains the complete traces and frame samples.
  const { scenario, status, detail, checks, adapterSha256, validatorVersion } =
    row;
  const summary = {
    scenario,
    status,
    detail,
    checks,
    candidateSha256,
    nativeLayout,
    adapterSha256,
    validatorVersion,
  };
  rows.push(summary);
  console.log(JSON.stringify(summary));
}

function run(name, cwd, script, args = []) {
  const journal = join(output, name + ".jsonl");
  const stdout = openSync(journal, "w");
  const stderr = openSync(join(output, name + ".stderr"), "w");
  try {
    const result = spawnSync(process.execPath, [script, ...args], {
      cwd,
      stdio: ["ignore", stdout, stderr],
    });
    if (result.error) throw result.error;
    if (result.signal) throw Error(name + " terminated by " + result.signal);
    const data = readFileSync(journal, "utf8")
      .trim()
      .split("\n")
      .filter(Boolean)
      .map((line) => JSON.parse(line));
    return { data, code: result.status };
  } finally {
    closeSync(stdout);
    closeSync(stderr);
  }
}

function incomplete(name, error) {
  errors.push({ runner: name, error: error.message });
  return {
    status: "blocked",
    detail: name + " did not complete: " + error.message,
  };
}

// PR 70 before promotion of the guarded layout (d1802941). Match every other source to the candidate.
const trieSources = {
  "scripts/step3-paragraph-delivery.mjs":
    "af9f48b5365929f19b99e920c58d4c965dd6d4026b6b8ccf7461bf1057710eb4",
  "qualification/step3/immutableRuns/automergeCarrier.ts":
    "a950ca4103dac42e30a281c4728eb28e3c260276303c251330ef94148a916f78",
  "qualification/step3/immutableRuns/changeMessageRecords.ts":
    "587e4be5cbe7c46bc9fd34022009062e60eac5e0258d25ee9c1d8fa6b7e4a19a",
  "qualification/step3/immutableRuns/nativeDocument.ts":
    "ca4bed2fd7caedd4b2f80c86aa7f21bcfb44741e896300ee2e73864afe08d9ba",
  "qualification/step3/immutableRuns/sourceIndex.ts":
    "24dbbbee9ff278872d9eca95c2855e34d2a788f586598f50e87ce7f84bbbe16e",
};
function paragraphs() {
  const checks = [];
  const layouts = [
    [
      "trie",
      values["trie-checkout"] && resolve(values["trie-checkout"]),
      "step3-immutable-runs-v1",
    ],
    [values["all-bytes"] ? "bytes" : "message", root, nativeLayout],
  ];
  for (const [layout, cwd, layoutId] of layouts) {
    for (const operation of ["split", "join"]) {
      const name = layout + "-" + operation;
      if (!cwd) {
        checks.push({
          layout,
          operation,
          status: "blocked",
          detail: "Provide the trie checkout.",
        });
        continue;
      }
      try {
        const split = operation === "split";
        const { data, code } = run(
          name,
          cwd,
          "scripts/step3-paragraph-delivery.mjs",
          [
            split ? "--writable-split" : "--versioned-continuation",
            ...(layout === "trie" ? [] : byteArgs),
          ],
        );
        assert.equal(
          data.find((row) => row.kind === "carrier")?.layout,
          layoutId,
          "wrong native layout",
        );
        const profile = data.find((row) => row.kind === "profile");
        for (const [file, hash] of Object.entries(profile.sourceSha256)) {
          if (layout === "trie" && Object.hasOwn(trieSources, file)) {
            assert.equal(
              hash,
              trieSources[file],
              "unexpected trie control: " + file,
            );
            continue;
          }
          assert.equal(
            createHash("sha256")
              .update(readFileSync(join(root, file)))
              .digest("hex"),
            hash,
            "stale qualification source: " + file,
          );
        }
        // The original oracle throws on some semantic mismatches before its final row.
        // Keep that assertion as a failed test after validating the checkout and native layout.
        if (code === 1) {
          const diagnostic = readFileSync(
            join(output, name + ".stderr"),
            "utf8",
          );
          const assertion = diagnostic.match(
            /^AssertionError \[ERR_ASSERTION\]:.*$/m,
          );
          if (assertion) {
            checks.push({
              layout,
              operation,
              status: "fail",
              detail: assertion[0],
            });
            continue;
          }
        }
        const cases = data.filter(
          (row) =>
            row.kind === (split ? "writable-split-case" : "continuation-case"),
        );
        const concurrent = cases.filter(
          (row) => row.arm === (split ? "concurrent" : "destination"),
        );
        const serial = cases.filter((row) => row.arm === "serial-control");
        assert.equal(new Set(concurrent.map((row) => row.aliceActor)).size, 2);
        assert.equal(new Set(serial.map((row) => row.aliceActor)).size, 2);
        assert.equal(cases.length, 4);
        assert.equal(
          data.at(-1)?.kind,
          split ? "writable-split-complete" : "versioned-complete",
        );
        const passed = cases.every((row) => row.pass === true);
        assert.equal(
          code,
          passed ? 0 : 2,
          "inconsistent paragraph runner exit",
        );
        checks.push({
          layout,
          operation,
          status: passed ? "pass" : "fail",
          concurrentPassed: concurrent.filter((row) => row.pass).length,
          serialPassed: serial.filter((row) => row.pass).length,
        });
      } catch (error) {
        checks.push({ layout, operation, ...incomplete(name, error) });
      }
    }
  }
  const status = checks.some((c) => c.status === "fail")
    ? "fail"
    : checks.some((c) => c.status === "blocked")
      ? "blocked"
      : "pass";
  record({
    scenario: 1,
    status,
    detail:
      "Writable split continuation with the versioned join control, two native actor orders per layout.",
    checks,
  });
}

function group(name, scenarios, args = []) {
  let data;
  try {
    const result = run(
      name,
      root,
      "scripts/step3-unit10-" + name + ".mjs",
      args,
    );
    data = result.data.filter((row) => Number.isInteger(row.scenario));
    if (
      result.code !== 0 &&
      !(result.code === 2 && data.some((row) => row.status === "fail")) &&
      !(
        result.code === 3 &&
        data.some((row) => row.status === "blocked") &&
        !data.some((row) => row.status === "fail")
      )
    )
      errors.push({
        runner: name,
        error: "unexpected runner exit " + result.code,
      });
  } catch (error) {
    const problem = incomplete(name, error);
    for (const scenario of scenarios) record({ scenario, ...problem });
    return;
  }
  for (const scenario of scenarios) {
    const matches = data.filter((row) => row.scenario === scenario);
    const row = matches[0];
    if (
      matches.length === 1 &&
      ["pass", "fail", "blocked"].includes(row.status) &&
      typeof row.detail === "string"
    )
      record(row);
    else
      record({
        scenario,
        ...incomplete(
          name,
          Error("missing, repeated or invalid result for scenario " + scenario),
        ),
      });
  }
  if (data.some((row) => !scenarios.includes(row.scenario)))
    errors.push({ runner: name, error: "unexpected scenario number" });
}
paragraphs();
group(
  "recovery",
  [2, 3, 4],
  [
    ...(values.adapter ? ["--adapter", resolve(values.adapter)] : []),
    ...byteArgs,
  ],
);
const prerequisites = join(output, "prerequisites.jsonl");
writeFileSync(
  prerequisites,
  rows.map((row) => JSON.stringify(row)).join("\n") + "\n",
);
group(
  "lifecycle",
  [5, 6],
  [
    ...byteArgs,
    "--out",
    join(output, "lifecycle"),
    "--prerequisites",
    prerequisites,
    ...(values.adapter ? ["--adapter", resolve(values.adapter)] : []),
    ...(values["native-trace"] ? ["--native-trace"] : []),
    ...(values.h500 ? ["--h500"] : []),
    ...(values["full-history"] ? ["--full-history"] : []),
  ],
);
group(
  "browser",
  [7],
  [
    ...(values.repetitions ? ["--repetitions", values.repetitions] : []),
    ...byteArgs,
  ],
);

const profile = {
  node: process.version,
  os: platform(),
  release: release(),
  cpu: cpus()[0].model,
  automerge: JSON.parse(
    readFileSync(
      join(root, "node_modules/@automerge/automerge/package.json"),
      "utf8",
    ),
  ).version,
};
writeFileSync(
  join(output, "summary.json"),
  JSON.stringify({ profile, scenarios: rows, errors }, null, 2) + "\n",
);
process.exitCode = errors.length
  ? 1
  : rows.some((row) => row.status === "fail")
    ? 2
    : rows.some((row) => row.status === "blocked")
      ? 3
      : 0;
