import { expect, it } from "vitest";
import {
  sustainedTape,
  suffix,
  receiptObservations,
} from "../qualification/step3/comparison/unit10Tape.mjs";

it("predicts text and directed selection through repeated corrections independently of the carrier", () => {
  let word = "blue",
    anchor = 2,
    head = 2,
    edit = 0;
  const tape = sustainedTape(50, "left");
  expect(tape).toHaveLength(450);
  for (const row of tape) {
    if (row.key === "ArrowLeft") {
      head--;
      if (!row.shift) anchor = head;
      expect(row.effect).toBeUndefined();
    } else {
      const lo = Math.min(head, anchor) - Number(row.key === "Backspace");
      const hi = Math.max(head, anchor) + Number(row.key === "Delete");
      const insert = row.key.length === 1 ? row.key : "";
      word = word.slice(0, lo) + insert + word.slice(hi);
      anchor = head = lo + insert.length;
      expect(row.effect).toBe("key-" + ++edit);
    }
    expect(row).toMatchObject({
      prefix: word,
      selection: [anchor, head],
      target: "left",
      editing: row.key !== "ArrowLeft",
    });
  }
  expect(edit).toBe(350);
  expect(word + suffix(0)).toBe("blee green");
  expect(word + suffix(3)).toBe("blee gr!!!een");
});

it("separates superseded peer frames and late delivery from receipt correctness", () => {
  const keys = [{ keydownAt: 5 }, { keydownAt: 50 }];
  expect(
    receiptObservations(
      [{ receiptAt: 6 }, { receiptAt: 7, frameAt: 23 }],
      keys,
    ),
  ).toMatchObject({
    incomplete: true,
    receiptFrames: { late: 0, missing: 1, superseded: 1 },
  });
  expect(
    receiptObservations([{ receiptAt: 51, frameAt: 55 }], keys),
  ).toMatchObject({
    incomplete: true,
    receiptFrames: { late: 1, missing: 0, superseded: 0 },
  });
  expect(receiptObservations([], keys).incomplete).toBeUndefined();
});
