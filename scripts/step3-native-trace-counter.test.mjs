import { execFileSync } from "node:child_process";
import { URL } from "node:url";
import { describe, expect, it } from "vitest";
import { packedBindingLocation } from "./step3-native-publication-packed.mjs";
import { createTraceCounter } from "./step3-native-trace-counter.mjs";

describe("native publication trace interval", () => {
  it("counts only bounded native calls and memory accesses", () => {
    const counter = createTraceCounter();
    for (const line of [
      '  1: ~wasm-function[9] "startup" {',
      "TRACE_BEGIN ordinary-4",
      '  1: ~wasm-function[7] "commit_impl" {',
      '  2:  wasm-function[7] "commit_impl" {',
      "liftoff func: 7: 0x001 load from 0x123",
      "liftoff func: 7: 0x002 store to 0x124",
      "other native output",
      "TRACE_END ordinary-4",
      "liftoff func: 9: load from 0x000",
    ])
      counter.consume(line);
    const result = counter.finish();
    expect(result).toMatchObject({
      complete: true,
      label: "ordinary-4",
      lines: 5,
      calls: 2,
      loads: 1,
      stores: 1,
      memoryEvents: 2,
    });
    expect(result.topMemoryFunctions).toEqual([
      { id: "7", name: "commit_impl", loads: 1, stores: 1 },
    ]);
    expect(result.selectedCallFunctions).toEqual([["7:commit_impl", 2]]);
  });

  it("attributes native work only inside an actor insertion call", () => {
    const counter = createTraceCounter();
    for (const line of [
      "TRACE_BEGIN actor",
      '  1: ~wasm-function[10] "<Automerge>::insert_actor" {',
      "liftoff func: 10: 0x001 load from 0x123",
      '  2: ~wasm-function[11] "remap" {',
      "liftoff func: 11: 0x002 store to 0x124",
      "  2: }",
      "  1: }",
      '  1: ~wasm-function[12] "commit" {',
      "liftoff func: 12: 0x001 load from 0x456",
      "  1: }",
      "TRACE_END actor",
    ])
      counter.consume(line);
    expect(counter.finish()).toMatchObject({
      calls: 3,
      loads: 2,
      stores: 1,
      actorInsertion: { entries: 1, calls: 2, loads: 1, stores: 1 },
    });
  });

  it("keeps incomplete counts without certifying completion", () => {
    const counter = createTraceCounter();
    counter.consume("TRACE_BEGIN partial");
    counter.consume("  1: ~wasm-function[1] {");
    expect(counter.snapshot()).toMatchObject({ complete: false, calls: 1 });
    expect(() => counter.finish()).toThrow("incomplete");
    expect(() => createTraceCounter().finish()).toThrow("incomplete");
  });

  it("rejects mismatched, nested, and duplicate intervals", () => {
    const counter = createTraceCounter();
    expect(() => counter.consume("TRACE_END wrong")).toThrow("mismatched");
    counter.consume("TRACE_BEGIN first");
    expect(() => counter.consume("TRACE_BEGIN second")).toThrow("nested");
    expect(() => counter.consume("TRACE_END second")).toThrow("mismatched");
    counter.consume("TRACE_END first");
    expect(() => counter.consume("TRACE_BEGIN second")).toThrow("second");
    expect(() => counter.consume("TRACE_END first")).toThrow("mismatched");
  });
  it("excludes both marker calls from a real V8 function and memory trace", () => {
    const interval = new URL(
      "./step3-native-trace-interval.mjs",
      import.meta.url,
    ).href;
    const source = `
      import { withinNativeTrace } from ${JSON.stringify(interval)};
      // One function exported as touch() loads i32 at address zero.
      const bytes = [0,97,115,109,1,0,0,0,1,5,1,96,0,1,127,3,2,1,0,5,3,1,0,1,
        7,9,1,5,116,111,117,99,104,0,0,10,9,1,7,0,65,0,40,2,0,11];
      const { touch } = new WebAssembly.Instance(new WebAssembly.Module(new Uint8Array(bytes))).exports;
      touch();
      withinNativeTrace("native-sample-2", touch);
      touch();
    `;
    const stdout = execFileSync(
      process.execPath,
      [
        "--liftoff-only",
        "--trace-wasm",
        "--trace-wasm-memory",
        "--input-type=module",
        "-e",
        source,
      ],
      { encoding: "utf8" },
    );
    const counter = createTraceCounter("wasm");
    for (const line of stdout.split(/\r?\n/)) counter.consume(line);
    expect(counter.finish()).toMatchObject({
      label: "native-sample-2",
      calls: 1,
      loads: 1,
      stores: 0,
      complete: true,
    });
  });

  it("refuses text boundaries in a native trace and checks both sentinel bodies and labels", () => {
    const counter = createTraceCounter("wasm");
    const entry = (index, direction, label) =>
      `   1: ~wasm-function[${index}] "coedit_native_trace_${direction}_${label}" {`;
    expect(() => counter.consume("TRACE_BEGIN fake")).toThrow(
      "unexpected text",
    );
    expect(() => counter.consume(entry(1, "begin", "test"))).toThrow(
      "invalid WASM",
    );
    counter.consume(entry(0, "begin", "test"));
    expect(() => counter.consume(entry(0, "begin", "test"))).toThrow(
      "incomplete WASM",
    );
    counter.consume("   1: }");
    expect(() => counter.consume(entry(0, "begin", "test"))).toThrow("nested");
    expect(() => counter.consume(entry(1, "end", "other"))).toThrow(
      "mismatched",
    );
    counter.consume(entry(1, "end", "test"));
    expect(() => counter.finish()).toThrow("incomplete");
    counter.consume("   1: }");
    expect(counter.finish()).toMatchObject({
      complete: true,
      calls: 0,
      lines: 0,
    });
    expect(() => counter.consume(entry(1, "end", "test"))).toThrow(
      "mismatched",
    );
  });
});

it("attributes packed copy frames to the pinned binding on Linux and Windows", () => {
  for (const frame of [
    "    at assign (/tmp/pin/wasm_bindgen_output/nodejs/automerge_wasm.cjs:2004:32)",
    String.raw`    at assign (D:\pin\wasm_bindgen_output\nodejs\automerge_wasm.cjs:2004:32)`,
  ])
    expect(packedBindingLocation(frame)).toBe("automerge_wasm.cjs:2004:32");
  expect(
    packedBindingLocation(
      "    at assign (/tmp/other/automerge_wasm.cjs:2004:32)",
    ),
  ).toBeUndefined();
});
