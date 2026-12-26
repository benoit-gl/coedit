/** Source-bound native publication diagnostic, separate from uninstrumented timing. */
import { createHash } from "node:crypto";
import { readImmutableRunLayout } from "./step3-immutable-run-layout.mjs";
import {
  packedLabel,
  packedLayoutId,
  packWidth,
} from "./step3-native-publication-packed.mjs";
import { parseArgs } from "node:util";
import { spawn } from "node:child_process";
import {
  mkdirSync,
  writeFileSync,
  appendFileSync,
  readFileSync,
  copyFileSync,
  constants,
} from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath, URL } from "node:url";
import { createInterface } from "node:readline";
import os from "node:os";
import { createTraceCounter } from "./step3-native-trace-counter.mjs";
import { root, sourceIdentity } from "./step3-native-publication-worker.mjs";

const args = process.argv.slice(2);
const layout = readImmutableRunLayout(args);
if (layout === "trie")
  throw Error(
    "Use the trie control checkout at d1802941 for this historical layout.",
  );
const packed = layout !== "deferred-pair";
const layoutId = packed
  ? packedLayoutId(layout)
  : "step3-immutable-runs-deferred-pair-v1";
const { values, tokens } = parseArgs({
  args,
  tokens: true,
  options: {
    layout: { type: "string" },
    dimension: { type: "string" },
    actor: { type: "string" },
    fixtures: { type: "string" },
    out: { type: "string" },
    note: { type: "string" },
    mode: { type: "string" },
    sizes: { type: "string" },
    smoke: { type: "boolean" },
  },
});
const names = new Set();
for (const token of tokens) {
  if (token.kind !== "option" || names.has(token.name))
    throw new Error("expected each native publication option once");
  names.add(token.name);
}
const actorMode = values.actor ?? "existing";
if (
  values.actor !== undefined &&
  (layout !== "change-message" ||
    !["existing", "fresh-before", "fresh-after"].includes(actorMode))
)
  throw new Error(
    "--actor requires change-message layout and existing, fresh-before, or fresh-after",
  );
const dimension = values.dimension ?? "unrelated-packs";
if (
  (values.dimension !== undefined && !packed) ||
  !["unrelated-packs", "target-history"].includes(dimension)
)
  throw new Error(
    "--dimension requires packed or change-message layout and unrelated-packs or target-history",
  );
const fixtureDirectory = values.fixtures;
if (fixtureDirectory !== undefined && (!packed || !fixtureDirectory))
  throw new Error(
    "--fixtures requires packed or change-message layout and a fixture directory",
  );
const out = values.out;
if (!out) throw new Error("--out directory is required");
const mode = values.mode ?? (values.smoke ? "smoke" : "calls");
if (
  !["calls", "memory", "smoke"].includes(mode) ||
  (values.smoke && mode !== "smoke")
)
  throw new Error("--mode must be calls, memory, or smoke");
const defaultSizes =
  mode === "smoke" ? (dimension === "target-history" ? "0,2" : "0,1") : "4,32";
const sizeFields = (values.sizes ?? defaultSizes).split(",");
if (!sizeFields.every((field) => /^\d+$/.test(field)))
  throw new Error("--sizes requires nonnegative integers");
const sizes = sizeFields.map(Number);
if (
  !sizes.length ||
  sizes.some((value) => !Number.isSafeInteger(value) || value < 0) ||
  new Set(sizes).size !== sizes.length
)
  throw new Error("--sizes requires distinct nonnegative safe integers");
if (dimension === "target-history" && sizes.some((size) => size % 2))
  throw new Error(
    "target-history sizes must be even to restore the same target text and Origin",
  );
const output = resolve(out);
// Exclusive directory creation prevents mixing output from different runs.
mkdirSync(output);
const journal = resolve(output, "results.jsonl");
const record = (row) => appendFileSync(journal, JSON.stringify(row) + "\n");
const worker = fileURLToPath(
  new URL("./step3-native-publication-worker.mjs", import.meta.url),
);
const flags =
  mode === "calls"
    ? ["--liftoff-only", "--trace-wasm"]
    : mode === "memory"
      ? ["--liftoff-only", "--trace-wasm", "--trace-wasm-memory"]
      : [];
const traceBoundary = mode === "smoke" ? "text" : "wasm";
const identity = sourceIdentity();
record({
  phase: "start",
  startedAt: new Date().toISOString(),
  complete: false,
  mode,
  sizes,
  layout,
  layoutId,
  ...(packed
    ? {
        dimension,
        packWidth,
        fixtureDirectory,
        ...(layout === "change-message" ? { actorMode } : {}),
        edit: {
          offset: 2,
          insertedText: "X",
          before: "seed",
          after: "seXed",
          origin: { kind: "human", id: "probe" },
        },
      }
    : {}),
  flags,
  traceBoundary,
  sourceManifest: identity,
  runtime: {
    node: process.version,
    v8: process.versions.v8,
    nodeOptions: process.env.NODE_OPTIONS ?? null,
    platform: process.platform,
    arch: process.arch,
    release: os.release(),
    cpu: os.cpus()[0]?.model,
    logicalCpus: os.cpus().length,
    ramBytes: os.totalmem(),
  },
  note: values.note ?? null,
  scope: packed
    ? "shared prepared ordinary command, packed records and full native metadata in one Automerge.change; separate binding-copy observation; physical reopen and shared projection; carrier integration, source-index replay and latency excluded"
    : "native-publication-only; diagnostic reconstruction and source-index replay stub; no latency or eligibility verdict",
});
let activeCounter;
const point = (size) =>
  packed
    ? {
        layoutId,
        packWidth,
        dimension,
        size,
        unrelatedCommands: dimension === "unrelated-packs" ? size : 0,
        priorTargetEdits: dimension === "target-history" ? size : 0,
      }
    : { unrelatedCommands: size };
const fixtureDigest = (path) =>
  createHash("sha256").update(readFileSync(path)).digest("hex");
async function run(phase, size, fixture, after, fixtureSha256) {
  const measured = phase === "measure";
  const counter = measured ? createTraceCounter(traceBoundary) : null;
  activeCounter = counter;
  const phaseFlags = measured ? flags : [];
  record({
    phase: `${phase}-start`,
    ...point(size),
    complete: false,
    flags: phaseFlags,
  });
  const child = spawn(
    process.execPath,
    [
      ...phaseFlags,
      worker,
      phase,
      fixture,
      phase === "build" ? String(size) : after,
      layout,
      dimension,
      String(size),
      actorMode,
    ],
    { cwd: root, stdio: ["ignore", "pipe", "pipe"] },
  );
  const stderrPath = resolve(output, `${size}-${phase}.stderr.log`);
  let parserError;
  let observation;
  child.stderr.on("data", (chunk) => appendFileSync(stderrPath, chunk));
  const reader = createInterface({ input: child.stdout, crlfDelay: Infinity });
  reader.on("line", (line) => {
    try {
      if (line.startsWith("PACKED_RESULT ")) {
        if (
          !packed ||
          !["copies", "verify"].includes(phase) ||
          observation !== undefined
        )
          throw new Error("unexpected diagnostic observation");
        observation = JSON.parse(line.slice("PACKED_RESULT ".length));
      } else counter?.consume(line);
    } catch (error) {
      parserError ??= error;
      child.kill();
    }
  });
  const closed = new Promise((accept, reject) => {
    child.once("error", reject);
    child.once("close", (code, signal) =>
      code === 0
        ? accept()
        : reject(
            new Error(
              `${phase} child failed: code=${code} signal=${signal}; see ${stderrPath}`,
            ),
          ),
    );
  });
  try {
    await closed;
  } catch (error) {
    throw parserError ?? error;
  }
  if (parserError) throw parserError;
  if (
    packed &&
    ["copies", "verify"].includes(phase) &&
    !observation?.changeHash
  )
    throw new Error("missing packed native publication observation");
  const counts = counter?.finish();
  const expectedLabel = packed
    ? packedLabel(layout, dimension, size, actorMode)
    : `ordinary-native-publication-${size}`;
  if (
    (measured || phase === "copies") &&
    (counts ?? observation).label !== expectedLabel
  )
    throw new Error("wrong native trace or observation label");
  if (fixtureSha256 && fixtureSha256 !== fixtureDigest(fixture))
    throw new Error("fixture changed during run");
  if (mode === "calls" && measured && counts.calls === 0)
    throw new Error("call trace produced no recognized events");
  if (mode === "memory" && measured && counts.memoryEvents === 0)
    throw new Error("memory trace produced no recognized events");
  if (JSON.stringify(sourceIdentity()) !== JSON.stringify(identity))
    throw new Error("source identity changed during run");
  record({
    phase: `${phase}-complete`,
    ...point(size),
    complete: false,
    ...(packed
      ? { fixtureSha256: fixtureSha256 ?? fixtureDigest(fixture) }
      : {}),
    ...(counts ? { counts, instrumented: mode !== "smoke" } : {}),
    ...(observation ? { observation } : {}),
  });
  activeCounter = null;
  return observation;
}
try {
  for (const size of sizes) {
    const fixture = resolve(output, `${size}-fixture.json`);
    const after = resolve(output, `${size}-after.am`);
    if (fixtureDirectory) {
      copyFileSync(
        resolve(fixtureDirectory, `${size}-fixture.json`),
        fixture,
        constants.COPYFILE_EXCL,
      );
      record({
        phase: "reuse-fixture",
        complete: false,
        ...point(size),
        fixtureSha256: fixtureDigest(fixture),
      });
    } else await run("build", size, fixture, after);
    const digest = packed ? fixtureDigest(fixture) : null;
    const copy = packed
      ? await run("copies", size, fixture, after, digest)
      : undefined;
    await run("measure", size, fixture, after, digest);
    const verified = await run("verify", size, fixture, after, digest);
    if (packed && verified.changeHash !== copy.changeHash)
      throw new Error(
        "copy observation and measured publication produced different native changes",
      );
  }
  record({
    phase: "complete",
    complete: true,
    mode,
    sizes,
    layout,
    ...(packed ? { layoutId, packWidth, dimension } : {}),
  });
} catch (error) {
  record({
    phase: "error",
    complete: false,
    error: String(error),
    partialCounts: activeCounter?.snapshot() ?? null,
  });
  throw error;
}
writeFileSync(
  resolve(output, "README.txt"),
  "See results.jsonl. Only a final complete:true row certifies requested completion. Smoke has no native trace. Tracing is not a timing measurement.\n",
  { flag: "wx" },
);
