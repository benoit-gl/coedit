import { markerPrefix } from "./step3-native-trace-interval.mjs";

const markerCall = new RegExp(
  `^\\s*1:\\s+[~ ]*wasm-function\\[([01])\\] "${markerPrefix}(begin|end)_([a-z0-9-]+)" \\{\\s*$`,
);
/** Counts exactly one marked interval, retaining partial counts on failure. */
export function createTraceCounter(boundary = "text") {
  if (!["text", "wasm"].includes(boundary))
    throw new Error("unknown trace boundary mode");
  let pendingReturn;
  let active = false;
  let label = null;
  let complete = false;
  let lines = 0;
  let loads = 0;
  let stores = 0;
  let calls = 0;
  let actorDepth;
  const actorInsertion = { entries: 0, calls: 0, loads: 0, stores: 0 };
  const memory = new Map();
  const functions = new Map();
  const names = new Map();
  const top = (map, score) =>
    [...map]
      .sort((a, b) => score(b[1]) - score(a[1]) || a[0].localeCompare(b[0]))
      .slice(0, 20);
  return {
    consume(line) {
      // Discard both the entry and return of each empty sentinel. Requiring
      // its matching top-level return also detects truncation of the end marker.
      if (pendingReturn) {
        if (!/^\s*1:\s*\}\s*$/.test(line))
          throw new Error("incomplete WASM trace marker function");
        active = pendingReturn === "begin";
        complete = pendingReturn === "end";
        pendingReturn = undefined;
        return;
      }
      let direction;
      let markedLabel;
      if (line.includes(markerPrefix)) {
        const match = markerCall.exec(line);
        if (
          boundary !== "wasm" ||
          !match ||
          match[1] !== (match[2] === "begin" ? "0" : "1")
        )
          throw new Error("invalid WASM trace boundary");
        [, , direction, markedLabel] = match;
      } else if (line.startsWith("TRACE_")) {
        const match = /^TRACE_(BEGIN|END) (\S+)$/.exec(line);
        if (boundary !== "text" || !match)
          throw new Error("unexpected text trace boundary");
        direction = match[1].toLowerCase();
        markedLabel = match[2];
      }
      if (direction) {
        if (direction === "begin") {
          if (label !== null) throw new Error("second or nested TRACE_BEGIN");
          label = markedLabel;
        } else if (!active || markedLabel !== label) {
          throw new Error("mismatched TRACE_END");
        }
        if (boundary === "wasm") pendingReturn = direction;
        else {
          active = direction === "begin";
          complete = direction === "end";
        }
        return;
      }
      if (!active) return;
      lines++;
      const event = /^liftoff\s+func:\s*(\d+):.*?\b(load from|store to)\b/.exec(
        line,
      );
      if (event) {
        const row = memory.get(event[1]) ?? { loads: 0, stores: 0 };
        if (event[2] === "load from") {
          loads++;
          if (actorDepth !== undefined) actorInsertion.loads++;
          row.loads++;
        } else {
          stores++;
          if (actorDepth !== undefined) actorInsertion.stores++;
          row.stores++;
        }
        memory.set(event[1], row);
      }
      const call =
        /^\s*(\d+):\s+[~ ]*wasm-function\[(\d+)\](?:\s+"([^"]*)")?\s+\{/.exec(
          line,
        );
      if (call) {
        calls++;
        const [, depthText, id, name] = call;
        const depth = Number(depthText);
        if (actorDepth !== undefined && depth <= actorDepth)
          actorDepth = undefined;
        if (name?.endsWith("::insert_actor")) {
          actorDepth = depth;
          actorInsertion.entries++;
        }
        if (actorDepth !== undefined) actorInsertion.calls++;
        if (name) names.set(id, name);
        const key = name ? `${id}:${name}` : id;
        functions.set(key, (functions.get(key) ?? 0) + 1);
      } else if (actorDepth !== undefined) {
        const returned = /^\s*(\d+):\s*\}/.exec(line);
        if (returned && Number(returned[1]) <= actorDepth)
          actorDepth = undefined;
      }
    },
    snapshot() {
      return {
        label,
        complete,
        lines,
        loads,
        stores,
        memoryEvents: loads + stores,
        calls,
        actorInsertion: { ...actorInsertion },
        topMemoryFunctions: top(memory, (row) => row.loads + row.stores).map(
          ([id, row]) => ({ id, name: names.get(id) ?? null, ...row }),
        ),
        topCallFunctions: top(functions, (count) => count),
        selectedCallFunctions: [...functions]
          .filter(([key]) =>
            /apply_patches_impl|applyAndReturnPatches|commit_impl|Columns>::splice|make_current_patches|ProgressiveEncoder|materialize|hydrate|diff/.test(
              key,
            ),
          )
          .sort((a, b) => a[0].localeCompare(b[0])),
      };
    },
    finish() {
      if (!complete)
        throw new Error(`missing or incomplete ${boundary} trace interval`);
      return this.snapshot();
    },
  };
}
