import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { gunzipSync } from "node:zlib";
import { renderer } from "./step3-stall-trace.mjs";
import { times } from "./step3-unit10b-report.mjs";

// Elapsed time covered by at least one interval. Nested trace spans are common.
function overlap(intervals, from, to) {
  let cursor = from,
    sum = 0;
  for (const { start, end } of intervals) {
    if (start >= to) break;
    sum += Math.max(0, Math.min(to, end) - Math.max(cursor, start));
    cursor = Math.max(cursor, end);
  }
  return sum;
}

function checkedTrace(trial, raw) {
  const {
    trace,
    driver,
    keys: { alice },
  } = trial;
  const { first, last, tasks, start, end } = trace;
  assert.equal(trace.dataLossOccurred, false);
  assert.match(trace.rawSha256, /^[a-f0-9]{64}$/u);
  if (raw) {
    assert.equal(
      createHash("sha256").update(raw).digest("hex"),
      trace.rawSha256,
    );
    assert.deepEqual(
      renderer(JSON.parse(gunzipSync(raw).toString("utf8")).traceEvents),
      { first, last, tasks },
    );
  }
  assert.equal(first.pid, last.pid);
  assert.equal(first.tid, last.tid);
  assert.equal(first.name, "typing-start");
  assert.equal(last.name, "typing-end");
  for (const [mark, time] of [
    [first, start],
    [last, end],
  ])
    assert(Math.abs(mark.args.data.startTime - time) < 0.001);
  assert(start <= driver[0].scheduledAt && end >= alice.at(-1).frameAt);
  const drift = (last.ts - first.ts) / 1000 - (end - start);
  // Allow sub-millisecond quantization of the browser clock. This is a
  // trace alignment check, not a timing grade.
  assert(Math.abs(drift) < 1, "trace clocks disagree");
  const spans = tasks.map(([us, dur, cpu, name, detail], i) => {
    assert(Number.isFinite(us) && Number.isFinite(dur) && dur >= 0);
    assert(cpu === null || (Number.isFinite(cpu) && cpu >= 0));
    assert(!i || us >= tasks[i - 1][0]);
    return {
      start: start + us / 1000,
      end: start + (us + dur) / 1000,
      cpu: cpu === null ? null : cpu / 1000,
      name,
      detail,
    };
  });
  const keydowns = spans.filter(
    (e) => e.name === "EventDispatch" && e.detail === "keydown",
  );
  assert.equal(keydowns.length, alice.length, "missing traced keydown");
  for (const [i, k] of alice.entries()) {
    const e = keydowns[i];
    assert(
      k.keydownAt >= e.start - 1 && k.keydownAt <= e.end + 1,
      "misaligned keydown",
    );
  }
  return { spans, drift };
}

function checkWrites(trial, edits) {
  const { spec, trace, releasedAt, traceWrites } = trial;
  if (spec.control) {
    assert.equal(traceWrites, undefined);
    assert(
      edits.every(
        (k) => k.storeStartedAt === undefined && k.nativeStart === undefined,
      ),
    );
    return;
  }
  assert.equal(spec.storage, traceWrites);
  if (spec.storage === "held") assert(releasedAt >= trace.end);
  else {
    assert.equal(releasedAt, undefined);
    assert(edits.some((k) => k.storeStartedAt < trace.end));
  }
  for (const k of edits) {
    assert(
      k.keydownAt <= k.applyStartedAt &&
        k.applyStartedAt <= k.nativeStart &&
        k.nativeStart <= k.nativeEnd &&
        k.nativeEnd <= k.publishedAt &&
        k.publishedAt <= k.dispatch.completedAt,
    );
    assert(k.publishedAt <= k.storeStartedAt && k.storeStartedAt <= k.storedAt);
    if (spec.storage === "held")
      assert(k.storeStartedAt >= releasedAt, "write before release");
  }
}

function windows(trial) {
  const {
    keys: { alice },
    driver,
    frameTimes,
  } = trial;
  const ranges = [];
  function add(kind, key, from, to) {
    if (to > from) ranges.push({ kind, key, from, to });
  }
  // Keep the worst gap even on a quiet control. Include gaps without a key.
  const gaps = frameTimes
    .slice(1)
    .map((to, i) => ({ from: frameTimes[i], to }))
    .filter(
      (g) => g.to >= driver[0].scheduledAt && g.from <= alice.at(-1).frameAt,
    );
  const max = Math.max(...gaps.map((g) => g.to - g.from));
  for (const { from, to } of gaps)
    if (to - from >= 50 || to - from === max) add("gap", null, from, to);
  for (const f of trial.longAnimationFrames)
    add("long", null, f.startTime, f.startTime + f.duration);
  for (const [i, k] of alice.entries()) {
    const d = driver[i];
    if (k.keydownAt - d.issuedAt >= 1000 / 60)
      add("dispatch", i + 1, d.issuedAt, k.keydownAt);
    if (k.superseded || k.frameAt > driver[i + 1]?.scheduledAt)
      add(
        k.superseded ? "missing" : "late",
        i + 1,
        d.scheduledAt,
        k.frameAt ?? alice[i + 1].keydownAt,
      );
  }
  return ranges;
}

/** Align each trace with its journal. Columns may overlap and never imply exclusive cause. */
export function diagnose(trial, journal, raw) {
  const {
    spec,
    keys: { alice },
    driver,
    trace,
  } = trial;
  const edits = alice.filter((k) => k.editing);
  checkWrites(trial, edits);
  const { spans, drift } = checkedTrace(trial, raw);
  const tasks = spans.filter((e) => e.name === "RunTask");
  assert(tasks.length);
  const gc = spans.filter((e) => /^(MajorGC|MinorGC|V8\.GC)/u.test(e.name));
  const scripts = spans.filter((e) => e.name === "FunctionCall");
  const intervals = (start, end) =>
    spec.control ? [] : edits.map((k) => ({ start: k[start], end: k[end] }));
  const native = intervals("nativeStart", "nativeEnd");
  const apply = intervals("applyStartedAt", "publishedAt");
  const pending = intervals("storeStartedAt", "storedAt").sort(
    (a, b) => a.start - b.start,
  );
  const issueToKey = alice.map((k, i) => k.keydownAt - driver[i].issuedAt);
  const { carrier, axis, storage, iteration } = spec;
  const fields = { journal, axis, storage, iteration, carrier };
  const summary = {
    ...fields,
    inputs: alice.length,
    missing: alice.filter((k) => k.superseded).length,
    longFrames: trial.longAnimationFrames.length,
    drift,
    issueToKeyMedian: times(issueToKey).median,
    issueToKeyMax: Math.max(...issueToKey),
    applyMax: times(apply.map((e) => e.end - e.start)).observedMax,
    nativeMax: times(native.map((e) => e.end - e.start)).observedMax,
    startedBeforeEnd: pending.filter((e) => e.start < trace.end).length,
    stored: pending.length,
    gcWall: overlap(gc, driver[0].scheduledAt, alice.at(-1).frameAt),
  };
  const details = windows(trial).map(({ kind, key, from, to }) => {
    const active = tasks.filter((e) => e.start < to && e.end > from);
    const within = (e) => Math.min(to, e.end) - Math.max(from, e.start);
    const longest = active.sort((a, b) => within(b) - within(a))[0];
    const clippedFrom = Math.max(from, trace.start),
      clippedTo = Math.min(to, trace.end);
    const covered = (list) => overlap(list, clippedFrom, clippedTo);
    return {
      ...fields,
      kind,
      key,
      from,
      to,
      ms: to - from,
      tracedMs: Math.max(0, clippedTo - clippedFrom),
      taskMs: covered(tasks),
      gcMs: covered(gc),
      functionMs: covered(scripts),
      applyMs: covered(apply),
      nativeMs: covered(native),
      pendingWriteMs: covered(pending),
      longestTaskStart: longest?.start,
      longestTaskMs: longest?.end - longest?.start,
      wholeTaskCpuMs: longest?.cpu,
    };
  });
  return { summary, details };
}
