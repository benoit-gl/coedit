// One cold sample in an isolated Node process. Run both carriers for each profile.
// Counts are experimental characterization points in MVP verification §6.5.
// The 100,000-unit source and 5,000-effect history are independent loads.
// Use 100, 1,000 and 5,000 prior edits on one code unit and zero on 100,000.
// Alternate first carrier by shape. No warmup or tail estimates. Each inserted unit
// has its own Origin. Phase times are synchronous and exclude result checking.
import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import { execFileSync } from "node:child_process";
import { cpus, platform, release, totalmem } from "node:os";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { createServer } from "vite";

const root = "95000000-0000-4000-8000-000000000001";
const id = "95000000-0000-4000-8000-000000000002";
const mediaType = "text/markdown";
const unit = "# Title\n**x** 😀";
const origin = (n) => ({ id: "event-" + n, kind: "human" });
const context = (n) => ({
  actorId: "author",
  effectId: "write-" + n,
  newOrigin: { ...origin(n), agentId: "author" },
});

/** Verify an attributed Version at the current tip, after replacement and after restore and continuation. */
export function measure(factory, projectOrigins, history, units, emit) {
  assert(Number.isSafeInteger(history) && history >= 0);
  assert(Number.isSafeInteger(units) && units > 0);
  const seed =
    unit.repeat(Math.floor(units / unit.length)) +
    "x".repeat(units % unit.length);
  const carrier = factory.create(root);
  function phase(name, run) {
    const start = performance.now();
    const value = run();
    const ms = performance.now() - start;
    emit({
      name,
      ms,
      ...(value instanceof Uint8Array ? { bytes: value.length } : {}),
      peakRssKiB: process.resourceUsage().maxRSS,
    });
    return value;
  }
  phase("seed", () =>
    carrier.applyChange({
      inlineContents: [{ blockId: root, inlineContentId: id }],
      context: context(0),
      payloads: [
        {
          kind: "replace-text",
          inlineContentId: id,
          mediaType,
          text: seed,
          origin: origin(0),
        },
      ],
    }),
  );
  function append(c, n, offset, text) {
    c.applyChange({
      context: context(n),
      payloads: [
        {
          kind: "insert-text",
          inlineContentId: id,
          offset,
          text,
          origin: origin(n),
        },
      ],
    });
  }
  phase("edit-loop", () => {
    for (let n = 1; n <= history; n++) append(carrier, n, units + n - 1, "a");
  });
  function verify({ snapshot, origins }, continued = false) {
    const payload = snapshot.payloads.get(id);
    assert.equal(payload.kind, "text");
    assert.equal(payload.mediaType, mediaType);
    assert.equal(
      payload.text,
      seed + "a".repeat(history) + (continued ? "!" : ""),
    );
    const count = history + 1 + Number(continued);
    assert.equal(origins.size, count);
    assert.equal(payload.spans.length, count);
    for (const [i, span] of payload.spans.entries()) {
      const n = i <= history ? i : history + 2;
      assert.equal(span.text, i === 0 ? seed : i <= history ? "a" : "!");
      assert.deepEqual(span.origin, origin(n));
      assert.deepEqual(origins.get(span.origin.id), {
        ...context(n).newOrigin,
        createdBy: JSON.stringify(["author", "write-" + n]),
      });
    }
  }
  verify(projectOrigins(carrier));
  const capture = phase("capture", () => carrier.captureHistoricalState());
  const before = phase("encode", () => carrier.encode());
  const reopened = phase("reopen", () => factory.load(before));
  verify(projectOrigins(reopened));
  phase("replace", () =>
    reopened.applyChange({
      context: context(history + 1),
      payloads: [
        {
          kind: "replace-opaque",
          inlineContentId: id,
          mediaType: "application/example",
          bytes: Uint8Array.of(0, 1, 255),
          origin: origin(history + 1),
        },
      ],
    }),
  );
  const opaque = projectOrigins(reopened);
  assert.deepEqual(opaque.snapshot.payloads.get(id), {
    kind: "opaque",
    mediaType: "application/example",
    bytes: Uint8Array.of(0, 1, 255),
    origin: origin(history + 1),
  });
  verify(phase("materialize", () => projectOrigins(reopened, capture)));
  phase("restore", () =>
    reopened.restoreHistoricalState(capture, {
      actorId: "author",
      effectId: "restore",
    }),
  );
  verify(projectOrigins(reopened));
  phase("continue", () => append(reopened, history + 2, units + history, "!"));
  const after = phase("final-encode", () => reopened.encode());
  const final = phase("final-reopen", () => factory.load(after));
  verify(projectOrigins(final), true);
  verify(projectOrigins(final, capture));
  assert.equal(final.effects().size, history + 4);
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  const [candidate, h, u] = process.argv.slice(2);
  assert(
    ["yjs", "automerge"].includes(candidate) && process.argv.length === 5,
    "Expected yjs|automerge priorEdits seedUnits",
  );
  const history = Number(h),
    units = Number(u);
  const emit = (row) => console.log(JSON.stringify(row));
  const git = (...args) =>
    execFileSync("git", args, { encoding: "utf8" }).trim();
  emit({
    candidate,
    history,
    units,
    revision: git("rev-parse", "HEAD"),
    tree: git("rev-parse", "HEAD^{tree}"),
    workingTree: git("status", "--porcelain"),
    platform: platform(),
    release: release(),
    cpu: cpus()[0].model,
    ram: totalmem(),
    node: process.version,
  });
  const server = await createServer({
    appType: "custom",
    server: { middlewareMode: true, hmr: false, ws: false },
    logLevel: "error",
  });
  try {
    const { commandByteFactory, yjsCommandByteFactory } =
      await server.ssrLoadModule(
        "/qualification/step3/immutableRuns/commandByteFixture.ts",
      );
    const { projectOrigins } = await server.ssrLoadModule(
      "/qualification/step3/integrated/originCatalog.ts",
    );
    measure(
      candidate === "yjs" ? yjsCommandByteFactory : commandByteFactory,
      projectOrigins,
      history,
      units,
      emit,
    );
    emit({ status: "verified" });
  } finally {
    await server.close();
  }
}
