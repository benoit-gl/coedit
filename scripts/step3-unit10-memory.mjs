// Diagnostic-only preload for the isolated Node worker. Count memory accesses
// and the actual byte operands of bulk instructions in a disposable instance.
// No dependency files or published carrier bytes are changed by this probe.
/* global WebAssembly */
import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { Session } from "node:inspector/promises";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";

const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const pin = "304ea6e230898ed66af3c29ac554a36c15bbe03f5c8816b5310fddb88f7f5d78";

// Use V8's instruction boundaries, never a byte-pattern search in operands.
async function memorySites(bytes) {
  const session = new Session();
  session.connect();
  let scriptId;
  session.on("Debugger.scriptParsed", ({ params: p }) => {
    if (p.scriptLanguage === "WebAssembly") scriptId = p.scriptId;
  });
  try {
    await session.post("Debugger.enable");
    const mod = new WebAssembly.Module(bytes);
    assert.equal(
      WebAssembly.Module.imports(mod).filter(
        (entry) => entry.kind === "function",
      ).length,
      80,
    );
    assert.ok(
      !WebAssembly.Module.imports(mod).some((i) => i.kind === "global"),
    );
    const { bytecode } = await session.post("Debugger.getScriptSource", {
      scriptId,
    });
    assert.equal(digest(Buffer.from(bytecode, "base64")), pin);
    const dis = await session.post("Debugger.disassembleWasmModule", {
      scriptId,
    });
    let chunk = dis.chunk;
    const targets = new Map();
    let count = 0;
    while (chunk.lines.length) {
      for (const [i, raw] of chunk.lines.entries()) {
        const op = raw.trimStart().split(" ", 1)[0];
        const kind = op.includes(".load")
          ? "load"
          : op.includes(".store")
            ? "store"
            : op === "memory.copy"
              ? "copyBytes"
              : op === "memory.fill"
                ? "fillBytes"
                : null;
        if (kind) targets.set(chunk.bytecodeOffsets[i], kind);
      }
      count += chunk.lines.length;
      if (count === dis.totalNumberOfLines) break;
      chunk = (
        await session.post("Debugger.nextWasmDisassemblyChunk", {
          streamId: dis.streamId,
        })
      ).chunk;
    }
    assert.equal(count, dis.totalNumberOfLines);
    return targets;
  } finally {
    session.disconnect();
  }
}

function leb(n) {
  const a = [];
  while (n >= 128) {
    a.push(128 | (n & 127));
    n >>>= 7;
  }
  return Buffer.from([...a, n]);
}
const sized = (buf) => Buffer.concat([leb(buf.length), buf]);
const vec = (parts) => Buffer.concat([leb(parts.length), ...parts]);
// Take eight-byte samples directly from the source operand before a
// large reallocation, so we can distinguish equal sizes from repeated data.
// Include an earlier aligned sample to distinguish old native change
// hashes from authored record data in smaller allocation moves.
const sampleOffsets = [4096, 65536, 262144];
async function instrument(bytes) {
  assert.equal(digest(bytes), pin);
  const events = await memorySites(bytes);
  let cursor = 8;
  function read() {
    let n = 0,
      shift = 0,
      b;
    do {
      b = bytes[cursor++];
      n |= (b & 127) << shift;
      shift += 7;
    } while (b & 128);
    return n;
  }
  const sections = new Map();
  while (cursor < bytes.length) {
    const id = bytes[cursor++],
      length = read();
    sections.set(id, { start: cursor, end: cursor + length });
    cursor += length;
  }
  const globals = sections.get(6),
    exports = sections.get(7),
    code = sections.get(10);
  const vector = ({ start, end }) => {
    cursor = start;
    const count = read();
    return { count, data: bytes.subarray(cursor, end) };
  };
  const old = vector(globals),
    existing = vector(exports);
  // Private i32 temporaries preserve the original memory.copy operands.
  const tmp = old.count,
    pointer = tmp + 1;
  const names = [],
    indices = new Map(),
    bodies = [];
  // One maximum alongside the per-function sums distinguishes moving one
  // large allocation from many small copies. 684 is __rdl_realloc in the pin.
  const largest = "largestReallocation";
  const samples = sampleOffsets.map((offset) => "sample_" + offset);
  function allocate(key) {
    names.push(key);
    indices.set(key, leb(pointer + names.length));
  }
  allocate(largest);
  samples.forEach(allocate);
  const sites = [...events];
  let site = 0;
  cursor = code.start;
  const functions = read();
  for (let index = 80; index < 80 + functions; index++) {
    const length = read(),
      end = cursor + length;
    const parts = [];
    while (site < sites.length && sites[site][0] < end) {
      const [offset, kind] = sites[site++];
      assert.ok(cursor <= offset);
      const key = kind + "_" + index;
      if (!indices.has(key)) allocate(key);
      const slot = indices.get(key);
      const bulk = kind.endsWith("Bytes");
      parts.push(bytes.subarray(cursor, offset));
      if (bulk) parts.push(Buffer.from([0x24]), leb(tmp));
      if (key === "copyBytes_684") {
        // Save source. If the length establishes a new maximum, update it
        // and sample only within that span. Restore source before length.
        const get = (idx) => Buffer.concat([Buffer.from([0x23]), idx]);
        const set = (idx) => Buffer.concat([Buffer.from([0x24]), idx]);
        const size = Buffer.concat([get(leb(tmp)), Buffer.from([0xad])]);
        const maximum = indices.get(largest);
        const greaterUnsigned = Buffer.from([0x56, 0x04, 0x40]);
        const endIf = Buffer.from([0x0b]);
        parts.push(
          set(leb(pointer)),
          size,
          get(maximum),
          greaterUnsigned,
          size,
          set(maximum),
        );
        for (const [i, offset] of sampleOffsets.entries()) {
          // i64.const (offset + 7) and unaligned i64.load at source + offset.
          parts.push(
            size,
            Buffer.from([0x42]),
            leb(offset + 7),
            greaterUnsigned,
            get(leb(pointer)),
            Buffer.from([0x29, 0]),
            leb(offset),
            set(indices.get(samples[i])),
            endIf,
          );
        }
        parts.push(endIf, get(leb(pointer)));
      }
      if (bulk) parts.push(Buffer.from([0x23]), leb(tmp));
      parts.push(Buffer.from([0x23]), slot);
      // global.get tmp, i64.extend_i32_u or i64.const 1
      if (bulk) parts.push(Buffer.from([0x23]), leb(tmp), Buffer.from([0xad]));
      else parts.push(Buffer.from([0x42, 1]));
      parts.push(Buffer.from([0x7c, 0x24]), slot);
      cursor = offset;
    }
    parts.push(bytes.subarray(cursor, end));
    bodies.push(sized(Buffer.concat(parts)));
    cursor = end;
  }
  assert.equal(site, events.size);
  assert.equal(cursor, code.end);
  const replacements = [
    [
      globals,
      Buffer.concat([
        leb(old.count + 2 + names.length),
        old.data,
        Buffer.from([0x7f, 1, 0x41, 0, 11]),
        Buffer.from([0x7f, 1, 0x41, 0, 11]),
        ...names.map(() => Buffer.from([0x7e, 1, 0x42, 0, 11])),
      ]),
    ],
    [
      exports,
      Buffer.concat([
        leb(existing.count + names.length),
        existing.data,
        ...names.map((key) =>
          Buffer.concat([
            sized(Buffer.from(key)),
            Buffer.from([3]),
            indices.get(key),
          ]),
        ),
      ]),
    ],
    [code, vec(bodies)],
  ];
  const chunks = [];
  cursor = 0;
  for (const [{ start, end }, body] of replacements) {
    chunks.push(
      bytes.subarray(cursor, start - leb(end - start).length),
      sized(body),
    );
    cursor = end;
  }
  const result = Buffer.concat([...chunks, bytes.subarray(cursor)]);
  return { result, names, instructions: site };
}

// Import exactly the pinned binding once, then restore the constructors
// before the carrier or any measurement is run.
async function bindMemoryProbe() {
  const wasm = createRequire(import.meta.url).resolve(
    "@automerge/automerge/automerge.wasm",
  );
  const input = readFileSync(
    resolve(
      dirname(wasm),
      "mjs/wasm_bindgen_output/nodejs/automerge_wasm_bg.wasm",
    ),
  );
  const { result, names, instructions } = await instrument(input);
  const { Module, Instance } = WebAssembly;
  let probe, instance;
  try {
    WebAssembly.Module = new Proxy(Module, {
      construct(target, args) {
        if (digest(args[0]) !== pin) return new target(...args);
        assert.equal(probe, undefined);
        probe = new target(result);
        return probe;
      },
    });
    WebAssembly.Instance = new Proxy(Instance, {
      construct(target, args) {
        const value = new target(...args);
        if (args[0] === probe) instance = value;
        return value;
      },
    });
    await import("@automerge/automerge");
  } finally {
    Object.assign(WebAssembly, { Module, Instance });
  }
  assert.ok(instance);
  assert.equal(instructions, 167982, "Unexpected native probe coverage");
  const counters = names.map((key) => [key, instance.exports[key]]);
  return {
    profile: {
      pin,
      instrumented: digest(result),
      instructions,
      counters: names.length,
      node: process.version,
      v8: process.versions.v8,
    },
    record(action) {
      for (const [, counter] of counters) counter.value = 0n;
      const value = action();
      const work = {};
      const samples = {};
      for (const [key, counter] of counters) {
        if (key.startsWith("sample_")) {
          const offset = Number(key.slice(7));
          if (work.largestReallocation >= offset + 8) {
            const sample = Buffer.alloc(8);
            sample.writeBigInt64LE(counter.value);
            samples[offset] = sample.toString("hex");
          }
        } else if (counter.value) work[key] = Number(counter.value);
      }
      assert.ok(
        work.load_106 || work.load_111,
        "Missing native commit or receipt",
      );
      assert.ok((work.largestReallocation ?? 0) <= (work.copyBytes_684 ?? 0));
      assert.equal(
        Boolean(work.largestReallocation),
        Boolean(work.copyBytes_684),
      );
      return { value, work, samples };
    },
  };
}

// Preload via node --import before the static carrier imports in the worker.
export const probe = await bindMemoryProbe();
