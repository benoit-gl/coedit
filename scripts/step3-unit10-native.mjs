// Diagnostic only. Attach to this process without opening a debugging port.
// The five offsets are function-body starts in the exact Node WASM binary
// below, from Debugger.disassembleWasmModule.functionBodyOffsets (80 imports).
import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { Session } from "node:inspector/promises";
import { sourceIdentity } from "./step3-native-publication-worker.mjs";
import { sha256 } from "./step3-unit10-lifecycle-recovery.mjs";

const pin = "304ea6e230898ed66af3c29ac554a36c15bbe03f5c8816b5310fddb88f7f5d78";
const probes = [
  [106, 417020, "::commit_impl"],
  [111, 465701, "::receive_sync_message_inner"],
  [117, 521860, "::Columns>::splice"],
  [119, 539622, "::insert_actor"],
  [749, 1878753, "::Columns>::rewrite_with_new_actor"],
];

/** Observe selected WASM function entries during synchronous editor commands. */
export async function observeNativeEntries(emit) {
  const manifest = sourceIdentity();
  assert.equal(manifest.nativeWasm.sha256, pin);
  const session = new Session();
  session.connect();
  const modules = [];
  session.on("Debugger.scriptParsed", ({ params }) => {
    if (params.scriptLanguage === "WebAssembly") modules.push(params.scriptId);
  });
  await session.post("Debugger.enable");
  const matched = [];
  for (const scriptId of modules) {
    const { bytecode } = await session.post("Debugger.getScriptSource", {
      scriptId,
    });
    if (bytecode && sha256(Buffer.from(bytecode, "base64")) === pin)
      matched.push(scriptId);
  }
  assert.equal(
    matched.length,
    1,
    "Expected exactly one pinned Automerge WASM module",
  );
  const [scriptId] = matched;
  const targets = new Map();
  for (const [index, columnNumber, symbol] of probes) {
    const location = { scriptId, lineNumber: 0, columnNumber };
    const { breakpointId, actualLocation } = await session.post(
      "Debugger.setBreakpoint",
      { location },
    );
    assert.deepEqual(actualLocation, location);
    targets.set(breakpointId, { index, symbol });
  }
  emit({
    kind: "native-binding",
    manifest,
    probes,
    node: process.version,
    v8: process.versions.v8,
  });
  let active, failure;
  session.on("Debugger.paused", ({ params }) => {
    try {
      if (active) {
        const target = targets.get(params.hitBreakpoints[0]);
        const stack = params.callFrames.filter(
          (frame) => frame.location.scriptId === scriptId,
        );
        assert.ok(
          target && stack[0].functionName.includes(target.symbol),
          "Unexpected WASM entry",
        );
        const event = active.get(target.index);
        if (event) event.calls++;
        else
          active.set(target.index, {
            calls: 1,
            stack: stack.map((frame) => ({
              name: frame.functionName,
              offset: frame.location.columnNumber,
            })),
          });
      }
    } catch (error) {
      failure = error;
    } finally {
      void session.post("Debugger.resume");
    }
  });
  return {
    record(action, receipt = false) {
      active = new Map();
      try {
        const result = action();
        if (failure) throw failure;
        assert.ok(
          receipt
            ? active.has(111) && !active.has(106)
            : active.has(106) && active.has(117),
          "Unexpected native receipt or publication entries " +
            [...active.keys()],
        );
        return { result, entries: Object.fromEntries(active) };
      } finally {
        active = undefined;
      }
    },
    close() {
      session.disconnect();
    },
  };
}
