/** Replays the detached H500 trie tape through the packed physical store. */
import { strict as assert } from "node:assert";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { Buffer } from "node:buffer";
import { URL } from "node:url";
import { log } from "node:console";
import * as A from "@automerge/automerge";
import { createServer } from "vite";

const original = new URL("../packed-prototype/", import.meta.url);
const { inputs } = JSON.parse(
  readFileSync(new URL("inputs-manifest.json", original), "utf8"),
);
const input = inputs.find((profile) => profile.edits === 500);
const digest = (value) => createHash("sha256").update(value).digest("hex");
const encoded = input.partsInOrder
  .map((path) => readFileSync(new URL(path, original), "utf8").trim())
  .join("");
const compressed = Buffer.from(encoded, "base64");
assert.equal(digest(compressed), input.gzipSha256);
const raw = gunzipSync(compressed);
assert.equal(digest(raw), input.originalSha256);
const tape = JSON.parse(raw);
const server = await createServer({
  configFile: false,
  appType: "custom",
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, hmr: false },
  logLevel: "error",
});
try {
  const {
    PACKED_LAYOUT_V1,
    prepareRecordPacksV1,
    writeRecordPacksV1,
    auditPackedRecordsV1,
  } = await server.ssrLoadModule(
    "/qualification/step3/immutableRuns/packedRecordStore.ts",
  );
  const { decodeRecordKeyV1 } = await server.ssrLoadModule(
    "/qualification/step3/immutableRuns/record.ts",
  );
  const expected = tape.groups.map(({ keys }) =>
    keys.map((key) => decodeRecordKeyV1(key, true)),
  );
  let doc = A.init();
  for (const [ordinal, entries] of expected.entries()) {
    const packs = prepareRecordPacksV1(entries);
    doc = A.change(doc, (draft) => {
      if (ordinal === 0) {
        draft.layout = { [PACKED_LAYOUT_V1]: true };
        draft.records = {};
      }
      writeRecordPacksV1(draft.records, packs);
    });
  }
  const reopened = A.load(A.save(doc));
  const index = auditPackedRecordsV1(reopened);
  const digestOfKeys = digest(
    index
      .entries()
      .map((entry) => entry.key)
      .sort()
      .join("\n"),
  );
  assert.equal(digestOfKeys, input.semanticSha256);
  assert.equal(index.size, input.logicalRecords);
  assert.equal(A.getAllChanges(reopened).length, input.commandGroups);
  for (const group of expected)
    for (const entry of group)
      assert.equal(index.resolve(reopened.records, entry.ref).key, entry.key);
  log(
    JSON.stringify({
      layout: PACKED_LAYOUT_V1,
      tapeSha256: input.originalSha256,
      semanticSha256: digestOfKeys,
      commandGroups: expected.length,
      verifiedRecordsAndRefs: index.size,
      physicalPacks: Object.keys(reopened.records).length,
    }),
  );
} finally {
  await server.close();
}
