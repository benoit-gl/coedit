// Isolate the native fork from writer registration with a known actor count.
// Compare the first two writes after opening the same bytes in four ways.
import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import * as A from "@automerge/automerge";
import { probe } from "./step3-unit10-memory.mjs";
import { sourceIdentity } from "./step3-native-publication-worker.mjs";

const emit = (row) => console.log(JSON.stringify(row));
const original = "44".repeat(16);
const fresh = "88".repeat(16);
const tag = "coedit:record-bytes:1";
const marker = (id) =>
  Uint8Array.from(Buffer.from(String(id).padStart(4000, "h")));
function write(doc, id) {
  const value = marker(id);
  return A.change(doc, { message: tag, time: 0 }, (draft) => {
    draft.semanticRoot = { [id]: value };
  });
}

// Include both sides of potential capacity boundaries. Genesis contributes
// one hash. The commands have fixed size in all four open modes.
const historySizes = [0, 64, 511, 512, 1023, 1024, 2047, 2048, 4095, 4096];
emit({
  kind: "profile",
  ...probe.profile,
  manifest: sourceIdentity(),
  historySizes,
});
let source = A.from({ semanticRoot: { seed: true } }, { actor: original });
let prior = 0;
for (const history of historySizes) {
  while (prior < history) source = write(source, ++prior);
  const saved = A.save(source);
  const hashes = A.getAllChanges(source).map((x) => A.decodeChange(x).hash);
  assert.equal(hashes.length, history + 1);
  for (const clone of [false, true]) {
    for (const actor of [original, fresh]) {
      const loaded = A.load(saved, { actor });
      let live = clone ? A.clone(loaded, { actor }) : loaded;
      assert.deepEqual(A.getHeads(live), A.getHeads(source));
      assert.equal(A.getActorId(live), actor);
      const rows = [];
      for (const key of ["one", "two"]) {
        const { value, work, samples } = probe.record(() => write(live, key));
        assert.ok(work.load_106);
        assert.equal(Boolean(work.load_119), actor === fresh && key === "one");
        live = value;
        const matches = Object.entries(samples).map(([offset, hex]) => ({
          offset,
          hex,
          changeIndexes: hashes.flatMap((h, i) =>
            h.startsWith(hex) ? [i] : [],
          ),
        }));
        rows.push({
          key,
          registered: Boolean(work.load_119),
          largest: work.largestReallocation ?? 0,
          copies: Object.entries(work).reduce(
            (sum, [k, v]) => sum + (k.startsWith("copyBytes_") ? v : 0),
            0,
          ),
          matches,
        });
      }
      const cold = A.load(A.save(live));
      assert.deepEqual(A.getHeads(cold), A.getHeads(live));
      assert.deepEqual(cold.semanticRoot, { two: marker("two") });
      const changes = A.getAllChanges(cold).map((x) => A.decodeChange(x));
      assert.deepEqual(
        changes.slice(0, -2).map((x) => x.hash),
        hashes,
      );
      for (const [j, key] of ["one", "two"].entries()) {
        const c = changes[history + 1 + j];
        assert.equal(c.actor, actor);
        assert.equal(c.message, tag);
        assert.equal(c.ops.length, 2);
        assert.equal(c.ops[1].key, key);
        assert.deepEqual(Uint8Array.from(c.ops[1].value), marker(key));
      }
      emit({ kind: "verified", history, clone, fresh: actor === fresh, rows });
      if (clone) A.free(loaded);
      A.free(cold);
      A.free(live);
    }
  }
}
emit({ kind: "complete" });
