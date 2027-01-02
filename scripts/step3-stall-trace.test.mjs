import { it, expect } from "vitest";
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import { renderer, traceCells } from "./step3-stall-trace.mjs";
import { diagnose } from "./step3-stall-trace-report.mjs";

it("reverses matched editors and crosses the order of storage within each history", () => {
  const cells = traceCells("full");
  expect(cells.map(([s]) => [s.axis, s.storage])).toEqual([
    ["history", "normal"],
    ["large", "held"],
    ["history", "held"],
    ["large", "normal"],
  ]);
  for (const cell of cells) {
    expect(cell).toHaveLength(9);
    const order = cell.slice(3, 6).map((s) => s.carrier);
    expect([...order].sort()).toEqual(["automerge", "prosemirror", "yjs"]);
    expect(cell.slice(6).map((s) => s.carrier)).toEqual(order.reverse());
    for (const s of cell)
      expect(s).toMatchObject({
        delivery: "local",
        cadence: 60,
        cycles: s.warmup ? 3 : 50,
        storage: cell[0].storage,
      });
  }
  expect(traceCells("smoke").map(([s]) => s.storage)).toEqual([
    "normal",
    "held",
  ]);
  expect(() => traceCells("sample")).toThrow();
});

function fixture() {
  const anchor = (label, time) => ({
    name: "typing-" + label,
    cat: "blink.user_timing",
    pid: 2,
    tid: 3,
    ph: "I",
    ts: time * 1000,
    args: { data: { startTime: time } },
  });
  const span = (name, start, ms) => ({
    pid: 2,
    tid: 3,
    ph: "X",
    name,
    ts: start * 1000,
    dur: ms * 1000,
    tdur: ms * 800,
    args: { data: { type: "keydown" } },
  });
  const traceEvents = [
    anchor("start", 10),
    span("RunTask", 12, 78),
    { ...span("RunTask", 12, 78), pid: 9 },
    { ...span("MinorGC", 12, 78), tid: 8 },
    span("MajorGC", 15, 48),
    span("V8.GCFinalizeMC", 20, 43),
    span("EventDispatch", 64, 2),
    span("EventDispatch", 84, 1),
    anchor("end", 115),
  ];
  const raw = gzipSync(JSON.stringify({ traceEvents }));
  return {
    raw,
    trial: {
      spec: { storage: "held" },
      traceWrites: "held",
      releasedAt: 116,
      trace: {
        start: 10,
        end: 115,
        rawSha256: createHash("sha256").update(raw).digest("hex"),
        dataLossOccurred: false,
        ...renderer(traceEvents),
      },
      keys: {
        alice: [
          {
            editing: true,
            keydownAt: 65,
            applyStartedAt: 67,
            nativeStart: 69,
            nativeEnd: 71,
            publishedAt: 72,
            dispatch: { completedAt: 73 },
            superseded: true,
            storeStartedAt: 117,
            storedAt: 120,
          },
          { editing: false, keydownAt: 84.2, frameAt: 90 },
        ],
      },
      driver: [
        { scheduledAt: 20, issuedAt: 21 },
        { scheduledAt: 80, issuedAt: 81 },
      ],
      frameTimes: [18, 90, 106],
      longAnimationFrames: [{ startTime: 12, duration: 78 }],
    },
  };
}

it("clips nested spans on the marked thread and retains a superseded key", () => {
  const { trial, raw } = fixture();
  const { summary, details } = diagnose(trial, "j", raw);
  expect(summary).toMatchObject({
    missing: 1,
    startedBeforeEnd: 0,
    stored: 1,
    gcWall: 43,
  });
  expect(details.find((r) => r.kind === "gap")).toMatchObject({
    ms: 72,
    taskMs: 72,
    gcMs: 45,
    nativeMs: 2,
    applyMs: 5,
    pendingWriteMs: 0,
    wholeTaskCpuMs: 62.4,
  });
  expect(details.find((r) => r.kind === "dispatch")).toMatchObject({
    key: 1,
    ms: 44,
    gcMs: 42,
    nativeMs: 0,
  });
  expect(details.find((r) => r.kind === "missing")).toMatchObject({
    key: 1,
    to: 84.2,
  });
  expect(details.filter((r) => r.kind === "long")).toHaveLength(1);
});

it("checks normal writes, the held barrier and the native publication boundary", () => {
  const { trial } = fixture();
  trial.keys.alice[0].storeStartedAt = 75;
  expect(() => diagnose(trial, "j")).toThrow(/before release/);
  trial.spec.storage = "normal";
  trial.traceWrites = "normal";
  delete trial.releasedAt;
  expect(diagnose(trial, "j").summary.startedBeforeEnd).toBe(1);
  trial.keys.alice[0].nativeEnd = 73;
  expect(() => diagnose(trial, "j")).toThrow();
});

it("rejects trace loss, clock drift, missing or shifted events and mismatched raw data", () => {
  const { trial, raw } = fixture();
  expect(() => diagnose(trial, "j", raw.subarray(1))).toThrow();
  for (const damage of [
    (t) => (t.dataLossOccurred = true),
    (t) => (t.last.ts += 5000),
    (t) => t.last.tid++,
    (t) => t.tasks.pop(),
    (t) => (t.tasks.at(-1)[0] += 5000),
  ]) {
    const copy = fixture().trial;
    damage(copy.trace);
    expect(() => diagnose(copy, "j")).toThrow();
  }
});
