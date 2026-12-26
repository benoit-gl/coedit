// Native control only. No Coedit command encoding or qualification reader.
// Run with --import ./scripts/step3-unit10-memory.mjs in a fresh Node process.
import assert from "node:assert/strict";
import * as A from "@automerge/automerge";
import { probe } from "./step3-unit10-memory.mjs";

const actor = "44".repeat(16);
const emit = (row) => console.log(JSON.stringify(row));
emit({ kind: "memory-binding", ...probe.profile });
for (const size of [1024, 10000, 100000, 500000]) {
  for (const storage of ["message", "short-tail", "bytes"]) {
    let seed = A.from({ pointer: { seed: true } }, { actor });
    seed = A.change(
      seed,
      { message: "m".repeat(storage === "bytes" ? 100 : size) },
      (draft) => {
        if (storage === "bytes") draft.data = new Uint8Array(size).fill(109);
        draft.pointer = { previous: true };
      },
    );
    if (storage === "short-tail")
      seed = A.change(seed, { message: "s".repeat(100) }, (draft) => {
        draft.pointer = { separator: true };
      });
    const saved = A.save(seed);
    for (const writer of ["reopened", "fresh", "live"]) {
      const before =
        writer === "live"
          ? seed
          : A.load(saved, {
              actor: writer === "fresh" ? "66".repeat(16) : actor,
            });
      const { value, work } = probe.record(() =>
        A.change(before, { message: "x".repeat(200) }, (draft) => {
          draft.pointer = { next: true };
        }),
      );
      assert.equal(Boolean(work.load_119), writer === "fresh");
      const reopened = A.load(A.save(value));
      assert.deepEqual(reopened.pointer, { next: true });
      if (storage === "bytes")
        assert.deepEqual(reopened.data, new Uint8Array(size).fill(109));
      else
        assert.ok(
          A.getAllChanges(reopened).some(
            (bytes) => A.decodeChange(bytes).message === "m".repeat(size),
          ),
        );
      const copies = Object.entries(work).filter(([key]) =>
        key.startsWith("copyBytes_"),
      );
      emit({
        kind: "control",
        size,
        storage,
        writer,
        copyBytes: copies.reduce((n, [, v]) => n + v, 0),
        byFunction: Object.fromEntries(copies),
      });
    }
  }
}
emit({ kind: "complete" });
