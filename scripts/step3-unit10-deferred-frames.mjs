/* global window */
import {
  storageOptions,
  selectStorage,
} from "../qualification/step3/comparison/unit10Storage.mjs";
import { chromium } from "playwright";
import { createServer } from "vite";
import { cpus, release } from "node:os";
import { parseArgs } from "node:util";
import { resolve } from "node:path";
import { sourceIdentity } from "./step3-native-publication-worker.mjs";

// Uninstrumented companion to the isolated deferred work trace.
const emit = (row) => console.log(JSON.stringify(row));
const { values, positionals } = parseArgs({
  options: { ...storageOptions, boundary: { type: "boolean", default: false } },
  allowPositionals: true,
});
if (positionals.length > 1) throw Error("Expected one repetition count");
const nativeRecordBytes = selectStorage(values);
const repetitions = Number(positionals[0] ?? 10);
if (!Number.isSafeInteger(repetitions) || repetitions < 1)
  throw Error("Expected a positive repetition count");
const dir = "qualification/step3/";
const harness = dir + "comparison/unit10Browser.html";
const server = await createServer({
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
  optimizeDeps: { entries: [harness] },
  server: { host: "127.0.0.1", port: 0, hmr: false },
});
let browser;
try {
  await server.listen();
  const url =
    "http://127.0.0.1:" + server.httpServer.address().port + "/" + harness;
  browser = await chromium.launch();
  emit({
    kind: "source",
    nativeRecordBytes,
    browser: browser.version(),
    node: process.version,
    os: release(),
    cpu: cpus()[0].model,
    repetitions,
    boundary: values.boundary,
    manifest: sourceIdentity(),
  });
  // With 252 unrelated edits, one target and one background command,
  // key 1 brings the native document to 256 changes including genesis.
  const cases = values.boundary
    ? [[100, 1, 252]]
    : [
        [100, 0, 0],
        [100, 1, 0],
        [100000, 0, 0],
        [100, 100000, 0],
        [100, 1, 128],
      ];
  for (const [targetUnits, otherUnits, history] of cases) {
    const shape = { targetUnits, otherUnits, history };
    for (const route of ["live", "once", "reopen", "fresh"]) {
      const page = await browser.newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.goto(url);
      await page.evaluate(async () => {
        window.framesProbe = await import("./unit10DeferredFrames.mjs");
      });
      for (let i = 0; i <= repetitions; i++) {
        const run = {
          shape,
          route,
          nativeRecordBytes,
          iteration: i,
          warmup: i === 0,
        };
        await page.evaluate(({ shape, route, nativeRecordBytes }) => {
          window.currentTrial = window.framesProbe.trial(
            shape,
            route,
            nativeRecordBytes,
          );
        }, run);
        for (const key of "123456") {
          await page.evaluate((k) => window.currentTrial.prepare(k), key);
          await page.keyboard.press(key);
          await page.evaluate(() => window.currentTrial.collect());
        }
        const rows = await page.evaluate(() => window.currentTrial.finish());
        if (errors.length) throw Error(errors.join(", "));
        emit({ kind: "verified", ...run, rows });
      }
      await page.close();
    }
  }
  emit({ kind: "complete" });
} finally {
  await browser?.close();
  await server.close();
}
