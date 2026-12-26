// Native sensitivity control only. Keep the root operation shape and logical
// payload sizes fixed. No Coedit document, change protocol or recovery path.
import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import * as A from "@automerge/automerge";
import { probe } from "./step3-unit10-memory.mjs";
import { sourceIdentity } from "./step3-native-publication-worker.mjs";

const emit = (row) => console.log(JSON.stringify(row));
const actor = "44".repeat(16);
const historySizes = [0, 4, 8, 16, 24, 32, 64, 128, 256, 512, 1024];
const variants = ["messages", "older-bytes", "all-bytes"];
const marker = "coedit:record-bytes:1";
// Use distinct adjacent payloads, as in commands with different record IDs.
const old = (i) => String(i).padStart(4000, "h");
const before = "t".repeat(6000);
const key = (i) => String(i).padStart(4000, "k");
function write(doc, key, text, bytes) {
  const message = bytes ? marker : text;
  const value = bytes ? Uint8Array.from(Buffer.from(text)) : true;
  return A.change(doc, { message, time: 0 }, (draft) => {
    draft.semanticRoot = { [key]: value };
  });
}

emit({
  kind: "profile",
  ...probe.profile,
  manifest: sourceIdentity(),
  historySizes,
  variants,
});
for (const history of historySizes) {
  for (const variant of variants) {
    let doc = A.from({ semanticRoot: { seed: true } }, { actor });
    for (let i = 0; i < history; i++)
      doc = write(doc, "h" + i, old(i), variant !== "messages");
    const all = variant === "all-bytes";
    doc = write(doc, "target", before, all);
    const rows = [];
    for (let i = 1; i <= 6; i++) {
      const heads = A.getHeads(doc);
      doc = A.load(A.save(doc), { actor });
      assert.deepEqual(A.getHeads(doc), heads);
      const { value, work, samples } = probe.record(() =>
        write(doc, "k" + i, key(i), all),
      );
      doc = value;
      assert.ok(work.load_106 && !work.load_119);
      const copyBytes = Object.entries(work).reduce(
        (n, [k, v]) => n + (k.startsWith("copyBytes_") ? v : 0),
        0,
      );
      rows.push({
        key: i,
        copyBytes,
        allocatorBytes: work.copyBytes_684 ?? 0,
        largestReallocation: work.largestReallocation ?? 0,
        samples,
      });
    }
    const cold = A.load(A.save(doc));
    assert.deepEqual(A.getHeads(cold), A.getHeads(doc));
    assert.deepEqual(cold.semanticRoot, {
      k6: all ? Uint8Array.from(Buffer.from(key(6))) : true,
    });
    const changes = A.getAllChanges(cold);
    assert.equal(changes.length, history + 8);
    for (const [i, c] of changes.entries()) {
      if (!i) continue;
      const { ops, message } = A.decodeChange(c);
      const expected =
        i <= history
          ? old(i - 1)
          : i === history + 1
            ? before
            : key(i - history - 1);
      const bytes = i <= history ? variant !== "messages" : all;
      assert.equal(ops.length, 2);
      assert.equal(message, bytes ? marker : expected);
      if (bytes) assert.equal(Buffer.from(ops[1].value).toString(), expected);
      else assert.equal(ops[1].value, true);
    }
    emit({ kind: "verified", variant, history, rows });
  }
}
emit({ kind: "complete" });
