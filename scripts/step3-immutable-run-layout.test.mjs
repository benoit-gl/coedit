import { expect, it } from "vitest";
import { readImmutableRunLayout } from "./step3-immutable-run-layout.mjs";

it("distinguishes a missing layout from explicit lifecycle controls", () => {
  expect(readImmutableRunLayout([])).toBe("trie");
  const read = (...args) => readImmutableRunLayout(args, "change-message");
  expect(read("--full-history")).toBe("change-message");
  expect(read("--layout=packed")).toBe("packed");
  expect(read("--layout", "trie")).toBe("trie");
  expect(() => read("--layout=bogus")).toThrow();
  expect(() => read("--layout=packed", "--layout", "trie")).toThrow();
});
