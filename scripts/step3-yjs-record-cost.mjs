// Opt-in native primitive comparison. Do not mix diagnostic visits with timings.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { arch, cpus, platform, release, totalmem } from "node:os";
import { dirname, resolve } from "node:path";
import { parseArgs } from "node:util";
import { createServer } from "vite";

const { values } = parseArgs({ options: { out: { type: "string" } } });
if (!values.out) throw new Error("--out PATH.json is required");
const output = resolve(values.out);
const root = resolve(import.meta.dirname, "..");
const source = "qualification/step3/comparison/immutableRecordWork.ts";
const read = (path) => readFileSync(resolve(root, path));
const git = (...args) =>
  execFileSync("git", args, { cwd: root, encoding: "utf8" }).trimEnd();
const packages = Object.fromEntries(
  ["yjs", "lib0", "vite"].map((name) => [
    name,
    JSON.parse(read(`node_modules/${name}/package.json`)).version,
  ]),
);
const sourceHashes = () =>
  Object.fromEntries(
    [
      source,
      "scripts/step3-yjs-record-cost.mjs",
      "package.json",
      "pnpm-lock.yaml",
    ].map((path) => [
      path,
      createHash("sha256").update(read(path)).digest("hex"),
    ]),
  );
const layouts = ["boolean", "command-bytes"];
const profile = {
  layouts,
  cases: [
    ...[1, 8, 32, 128].map((retainedClients) => ({
      retainedClients,
      priorRecords: 128,
    })),
    ...[1, 1024].map((priorRecords) => ({ retainedClients: 1, priorRecords })),
  ],
  warmups: 4,
  repetitions: 40,
  method:
    "One Node process, fresh GC-enabled documents and random client IDs per sample. One retained writer. Rotate cases and alternate paired layout order each iteration. All timings precede invasive observations.",
  intervals:
    "performance.now in ms. Transaction including update listener, peer vector, incremental encoding, peer apply, full encoding, fresh document with map and full apply. Excludes seeding, preparation, peer setup and verification.",
  checks:
    "One update identical to the differential. Exact records and client clocks on writer, peer and cold reopen.",
  limits:
    "Synthetic native values only. No integrated commands, editor, persistence or network. Direct client-store forEach visits during append omit other work. Sample p95 is descriptive only.",
};
const report = {
  startedAt: new Date().toISOString(),
  revision: git("rev-parse", "HEAD"),
  workingTree: git("status", "--short"),
  sourceSha256: sourceHashes(),
  environment: {
    platform: platform(),
    release: release(),
    arch: arch(),
    cpu: cpus()[0]?.model,
    logicalCpus: cpus().length,
    ramBytes: totalmem(),
    node: process.version,
    browser: null,
    packages,
  },
  profile,
  rows: profile.cases.map((dimensions) => ({
    ...dimensions,
    samples: [],
    summary: {},
    diagnostics: {},
  })),
};

function checkpoint(status, create = false) {
  const path = create ? output : output + ".writing";
  writeFileSync(path, JSON.stringify({ status, ...report }) + "\n", {
    flag: "wx",
  });
  if (!create) renameSync(path, output);
}

function summarize(samples) {
  return Object.fromEntries(
    Object.keys(samples[0])
      .filter((key) => key.endsWith("Ms"))
      .map((key) => {
        const values = samples
          .map((sample) => sample[key])
          .sort((a, b) => a - b);
        const n = values.length;
        return [
          key,
          {
            median:
              (values[Math.floor((n - 1) / 2)] + values[Math.floor(n / 2)]) / 2,
            p95NearestRank: values[Math.ceil(n * 0.95) - 1],
            max: values.at(-1),
          },
        ];
      }),
  );
}

mkdirSync(dirname(output), { recursive: true });
checkpoint("incomplete", true);
try {
  if (packages.yjs !== "13.6.32")
    throw new Error("Expected pinned Yjs 13.6.32");
  const server = await createServer({
    root,
    configFile: false,
    appType: "custom",
    logLevel: "error",
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  });
  const { measureYjsRecordCost, observeYjsRecordWork, yjsRecordFixtureBytes } =
    await server.ssrLoadModule("/" + source).finally(() => server.close());
  profile.commandBytes = yjsRecordFixtureBytes;
  let sequence = 0;
  for (let i = 0; i < profile.warmups + profile.repetitions; i++) {
    const order = i % 2 === 0 ? layouts : [...layouts].reverse();
    for (let offset = 0; offset < report.rows.length; offset++) {
      const row = report.rows[(offset + i) % report.rows.length];
      for (const layout of order) {
        row.samples.push({
          layout,
          sequence: sequence++,
          iteration: i,
          warmup: i < profile.warmups,
          ...measureYjsRecordCost(
            row.retainedClients,
            row.priorRecords,
            layout,
          ),
        });
      }
    }
    checkpoint("incomplete");
  }
  for (const row of report.rows) {
    for (const layout of layouts) {
      row.summary[layout] = summarize(
        row.samples.filter(
          (sample) => !sample.warmup && sample.layout === layout,
        ),
      );
      row.diagnostics[layout] = observeYjsRecordWork(
        row.retainedClients,
        row.priorRecords,
        layout,
      );
    }
    checkpoint("incomplete");
  }
  if (JSON.stringify(sourceHashes()) !== JSON.stringify(report.sourceSha256))
    throw new Error("Native probe sources changed during measurement.");
  checkpoint("complete");
  console.log("Wrote", output);
} catch (error) {
  report.error = error instanceof Error ? error.stack : String(error);
  checkpoint(
    error?.code === "ETIMEDOUT"
      ? "timeout"
      : ["ENOMEM", "ERR_WORKER_OUT_OF_MEMORY"].includes(error?.code)
        ? "resource-exhaustion"
        : "failure",
  );
  throw error;
}
