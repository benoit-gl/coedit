import { expect, it } from "vitest";
import { readImmutableRunLayout } from "./step3-immutable-run-layout.mjs";

it("distinguishes a missing layout from explicit lifecycle controls", () => {
  expect(readImmutableRunLayout([])).toBe("deferred-pair");
  const read = (...args) => readImmutableRunLayout(args);
  expect(read("--full-history")).toBe("deferred-pair");
  expect(read("--layout=packed")).toBe("packed");
  expect(read("--layout", "trie")).toBe("trie");
  expect(() => read("--layout=bogus")).toThrow();
  expect(() => read("--layout=packed", "--layout", "trie")).toThrow();
});
