// Diagnostic only. Keep this separate from the uninstrumented paired campaign.
import { resolve } from "node:path";
import { chromium } from "playwright";
import { createServer } from "vite";
import { cpus } from "node:os";
const history = process.argv.includes("--history");
const growth = {
  history: history ? 1020 : 2,
  blocks: 0,
  clients: 1,
  precedingUnits: history ? 1 : 100000,
};
const app = "qualification/step3/comparison/unit10Browser.html";
const server = await createServer({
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
let browser;
try {
  await server.listen();
  browser = await chromium.launch();
  console.log(
    JSON.stringify({
      browser: browser.version(),
      cpu: cpus()[0].model,
      node: process.version,
      growth,
    }),
  );
  for (let i = 0; i < 3; i++) {
    let checkpoint;
    for (const mode of ["fixture", "fresh"]) {
      const page = await browser.newPage();
      await page.goto(
        "http://127.0.0.1:" + server.httpServer.address().port + "/" + app,
      );
      await page.waitForFunction(() => !!globalThis.unit10);
      const cdp = await page.context().newCDPSession(page);
      await page.evaluate(
        async ({ saved, growth }) => {
          const { factory, makeBase, left } =
            await import("./unit10Browser.mjs");
          const { pairedTrial } = await import("./unit10bBrowser.mjs");
          const pair = pairedTrial(
            { carrier: "yjs", aliceFirst: true, integrated: true },
            factory,
          );
          const bytes =
            saved &&
            Uint8Array.from(globalThis.atob(saved), (c) => c.charCodeAt(0));
          globalThis.measureOpen = () => {
            const data = pair.open(
              () => bytes ?? makeBase("pace", growth, "all", pair),
              growth,
            );
            globalThis.base = data;
            const { alice, bob } = pair.loaded;
            for (const { carrier } of [alice, bob])
              if (
                carrier.snapshot().payloads.get(left.inlineContentId).text !==
                "blue green"
              )
                throw Error("open mismatch");
            return [pair.report.setupMs, alice.loadMs, bob.loadMs];
          };
          globalThis.measureEdits = () => {
            const c = pair.loaded.alice.carrier;
            const inlineContentId = left.inlineContentId;
            const t = globalThis.performance.now();
            for (let j = 0; j < 100; j++) {
              const event = {
                kind: "human",
                id: "ed100000-0000-4000-8000-" + String(j).padStart(12, "0"),
              };
              c.applyOrdinaryChange(
                {
                  context: {
                    actorId: "local",
                    effectId: String(j),
                    newOrigin: { ...event, agentId: "local" },
                  },
                  payloads: [
                    {
                      kind: "insert-text",
                      inlineContentId,
                      offset: 1 + j,
                      text: "x",
                      origin: event,
                    },
                  ],
                },
                c.readOrdinaryTextRange(inlineContentId, 0, 0).revision,
              );
            }
            const elapsed = globalThis.performance.now() - t;
            if (
              c.snapshot().payloads.get(inlineContentId).text !==
              "b" + "x".repeat(100) + "lue green"
            )
              throw Error("edit mismatch");
            return elapsed;
          };
        },
        { saved: checkpoint, growth },
      );
      for (const phase of ["measureOpen", "measureEdits"]) {
        await cdp.send("HeapProfiler.startSampling", {
          samplingInterval: 32768,
          includeObjectsCollectedByMajorGC: true,
          includeObjectsCollectedByMinorGC: true,
        });
        const ms = await page.evaluate((name) => globalThis[name](), phase);
        const { profile } = await cdp.send("HeapProfiler.stopSampling");
        const bytes = {};
        function visit(node, owner = "other") {
          const path = node.callFrame.url.split("?")[0].split("/").pop();
          if (path) owner = path;
          if (node.selfSize) bytes[owner] = (bytes[owner] ?? 0) + node.selfSize;
          for (const child of node.children) visit(child, owner);
        }
        visit(profile.head);
        console.log(JSON.stringify({ i, mode, phase, ms, bytes }));
      }
      if (!checkpoint)
        checkpoint = await page.evaluate(() =>
          globalThis.btoa(
            Array.from(globalThis.base, (n) => String.fromCharCode(n)).join(""),
          ),
        );
      await page.close();
    }
  }
} finally {
  await browser?.close();
  await server.close();
}
