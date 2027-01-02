import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { gunzipSync } from "node:zlib";
import { fourWayCells } from "./step3-four-way-report.mjs";
import { drive } from "./step3-unit10-browser-driver.mjs";

export const traceEditors = ["prosemirror", "yjs", "automerge"];

/** Cross the order of the storage intervention between the two local histories. */
export function traceCells(profile) {
  const cells = fourWayCells(profile).filter(
    ([s]) => s.delivery === "local" && s.cadence === 60 && s.axis !== "small",
  );
  return [...cells, ...cells].map((cell, i) => {
    const first = cell[0].axis === "large" ? "held" : "normal";
    const second = first === "held" ? "normal" : "held";
    const storage = i < cells.length ? first : second;
    return cell
      .filter((s) => s.carrier !== "textarea")
      .map((s) => ({ ...s, storage }));
  });
}

const categories = [
  "-*",
  "toplevel",
  "blink.user_timing",
  "devtools.timeline",
  "v8",
  "v8.gc",
  "disabled-by-default-v8.gc",
  "disabled-by-default-devtools.timeline",
].join(",");

async function mark(page, label) {
  return page.evaluate(async (name) => {
    if (name === "typing-end") {
      const frame = () =>
        new Promise((resolve) => globalThis.requestAnimationFrame(resolve));
      await frame();
      await frame();
    }
    const entry = globalThis.performance.mark(name);
    globalThis.performance.clearMarks(name);
    if (name === "typing-end") globalThis.unit10.releaseWrites?.();
    return entry.startTime;
  }, label);
}

/** Keep complete duration events on the marked renderer, in trace microseconds. */
export function renderer(events) {
  const anchor = (name) => {
    const matches = events.filter(
      (e) => e.name === name && e.cat === "blink.user_timing",
    );
    assert.equal(matches.length, 1, name);
    return matches[0];
  };
  const first = anchor("typing-start"),
    last = anchor("typing-end");
  assert.equal(first.pid, last.pid);
  assert.equal(first.tid, last.tid);
  const tasks = events
    .filter((e) => e.pid === first.pid && e.tid === first.tid && e.ph === "X")
    .map((e) => [
      e.ts - first.ts,
      e.dur,
      e.tdur ?? null,
      e.name,
      e.args?.data?.type ??
        e.args?.data?.functionName ??
        e.args?.src_func ??
        null,
    ])
    .sort(([a], [b]) => a - b);
  return { first, last, tasks };
}

/** Stop tracing after the final feedback opportunity. Drain CDP only outside the drive. */
export async function traceInput(page, cdp, keys, cadence, trial, rawPath) {
  await cdp.send("Tracing.start", {
    categories,
    options: "record-as-much-as-possible",
    transferMode: "ReturnAsStream",
    streamCompression: "gzip",
  });
  const start = await mark(page, "typing-start");
  try {
    await drive(page, cdp, keys, cadence, trial);
  } finally {
    const end = await mark(page, "typing-end");
    const complete = new Promise((resolve) =>
      cdp.once("Tracing.tracingComplete", resolve),
    );
    await cdp.send("Tracing.end");
    const { stream, dataLossOccurred } = await complete;
    const chunks = [];
    try {
      for (;;) {
        const { data, base64Encoded, eof } = await cdp.send("IO.read", {
          handle: stream,
        });
        chunks.push(Buffer.from(data, base64Encoded ? "base64" : "utf8"));
        if (eof) break;
      }
    } finally {
      await cdp.send("IO.close", { handle: stream });
    }
    const bytes = Buffer.concat(chunks);
    writeFileSync(rawPath, bytes);
    const rawSha256 = createHash("sha256").update(bytes).digest("hex");
    const events = JSON.parse(gunzipSync(bytes).toString("utf8")).traceEvents;
    trial.trace = {
      start,
      end,
      categories,
      dataLossOccurred,
      rawSha256,
      ...renderer(events),
    };
    assert.equal(dataLossOccurred, false);
  }
}
