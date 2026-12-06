import { writeSync } from "node:fs";

// Each boundary is a top-level call to a named, empty WASM function. V8 emits
// its own boundary and publication events through the same native trace stream.
export const markerPrefix = "coedit_native_trace_";

function unsignedLeb128(length) {
  const encoded = [];
  do {
    const low = length % 128;
    length = Math.floor(length / 128);
    encoded.push(length === 0 ? low : low + 128);
  } while (length > 0);
  return encoded;
}

function field(bytes) {
  return [...unsignedLeb128(bytes.length), ...bytes];
}

function name(text) {
  return field(Array.from(text, (ch) => ch.charCodeAt(0)));
}

function traceModule(label) {
  if (!/^[a-z0-9-]+$/.test(label))
    throw new Error("invalid native trace label");
  const names = [
    2,
    0,
    ...name(markerPrefix + "begin_" + label),
    1,
    ...name(markerPrefix + "end_" + label),
  ];
  const header = [0, 97, 115, 109, 1, 0, 0, 0]; // WASM magic and version
  return new Uint8Array([
    ...header,
    1,
    ...field([1, 0x60, 0, 0]), // () -> ()
    3,
    ...field([2, 0, 0]), // two functions of the same type
    7,
    ...field([2, ...name("begin"), 0, 0, ...name("end"), 0, 1]),
    10,
    ...field([2, 2, 0, 0x0b, 2, 0, 0x0b]), // two empty bodies
    0,
    ...field([...name("name"), 1, ...field(names)]), // function name subsection
  ]);
}

/** Brackets only the synchronous publication; a throw leaves an incomplete interval. */
export function withinNativeTrace(label, publish) {
  const calls = process.execArgv.includes("--trace-wasm");
  if (process.execArgv.includes("--trace-wasm-memory") && !calls)
    throw new Error(
      "native memory tracing requires --trace-wasm for in-band boundaries",
    );
  if (!calls) {
    writeSync(1, `TRACE_BEGIN ${label}\n`);
    const result = publish();
    writeSync(1, `TRACE_END ${label}\n`);
    return result;
  }
  const { WebAssembly } = globalThis;
  const { begin, end } = new WebAssembly.Instance(
    new WebAssembly.Module(traceModule(label)),
  ).exports;
  begin();
  const result = publish();
  end();
  return result;
}
