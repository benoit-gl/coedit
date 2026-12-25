/* global window */
import { chromium } from "playwright";
import { createServer } from "vite";
import { cpus, release } from "node:os";
import { resolve } from "node:path";
import { sourceIdentity } from "./step3-native-publication-worker.mjs";

// Uninstrumented companion to the isolated deferred work trace.
const emit = (row) => console.log(JSON.stringify(row));
const repetitions = Number(process.argv[2] ?? 10);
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
    browser: browser.version(),
    node: process.version,
    os: release(),
    cpu: cpus()[0].model,
    repetitions,
    manifest: sourceIdentity(),
  });
  for (const [targetUnits, otherUnits, history] of [
    [100, 0, 0],
    [100, 1, 0],
    [100000, 0, 0],
    [100, 100000, 0],
    [100, 1, 128],
  ]) {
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
        const run = { shape, route, iteration: i, warmup: i === 0 };
        await page.evaluate(({ shape, route }) => {
          window.currentTrial = window.framesProbe.trial(shape, route);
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
