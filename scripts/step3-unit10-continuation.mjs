/* global window */
import { chromium } from "playwright";
import { createServer } from "vite";
import { cpus, release } from "node:os";
import { resolve } from "node:path";
import { readFileSync } from "node:fs";
import { sha } from "./step3-unit10-recovery-fixture.mjs";

// Run separately on the pair and continuation exports. A cold route is a
// measured outcome. Require the same user-visible result in either case.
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
    sha256: Object.fromEntries(
      [
        "nativeDocument",
        "automergeCarrier",
        "sourceIndex",
        "liveProjection",
      ].map((name) => [
        name,
        sha(readFileSync(dir + "immutableRuns/" + name + ".ts")),
      ]),
    ),
  });
  for (const history of [0, 64, 256]) {
    for (const scenario of ["third", "version"]) {
      const page = await browser.newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      async function init() {
        await page.goto(url);
        await page.evaluate(async () => {
          window.continuation = await import("./unit10Continuation.mjs");
        });
      }
      await init();
      for (let i = 0; i <= repetitions; i++) {
        const run = {
          kind: "trial",
          history,
          scenario,
          iteration: i,
          warmup: i === 0,
        };
        try {
          errors.length = 0;
          await page.evaluate((r) => window.continuation.start(r), run);
          await page.keyboard.press("x");
          const result = await page.evaluate(() =>
            window.continuation.finish(),
          );
          if (errors.length) throw Error(errors.join(", "));
          emit({ ...run, status: "pass", ...result });
        } catch (e) {
          emit({ ...run, status: "fail", detail: e.message });
          process.exitCode = 1;
          await init();
        }
      }
      await page.close();
    }
  }
} finally {
  await browser?.close();
  await server.close();
}
