import * as A from "@automerge/automerge";
import { expect, it } from "vitest";
import { freshWriterActor } from "./writerActor.js";

it("orders counts across hex widths and separates writers at one count", () => {
  const ids = [0, 1, 15, 16, 255, 256, Number.MAX_SAFE_INTEGER].map(
    freshWriterActor,
  );
  expect([...ids].sort()).toEqual(ids);
  for (const id of ids) expect(id).toMatch(/^[0-9a-f]{46}$/);
  const sibling = freshWriterActor(15);
  expect(sibling.slice(0, 14)).toBe(ids[2]!.slice(0, 14));
  expect(sibling).not.toBe(ids[2]);
  for (const invalid of [-1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])
    expect(() => freshWriterActor(invalid)).toThrow(RangeError);
});

it("keeps orders comparable on sequential registrations with the pinned native API", () => {
  let doc = A.from({ n: 0 }, { actor: freshWriterActor(0) });
  for (let i = 1; i <= 17; i++) {
    const actor = freshWriterActor(A.stats(doc).numActors);
    expect(actor > A.getActorId(doc)).toBe(true);
    const writer = A.clone(doc, { actor });
    expect(A.getHeads(writer)).toEqual(A.getHeads(doc));
    doc = A.change(writer, (d) => {
      d.n++;
    });
    expect(A.stats(doc).numActors).toBe(i + 1);
  }
});
