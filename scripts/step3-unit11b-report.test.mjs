import { tapeOriginId } from "../qualification/step3/comparison/unit10Tape.mjs";
import { isCanonicalUuidV4 } from "../src/domain/index.ts";
import { expect, it } from "vitest";
import { operationRanks, schedule } from "./step3-unit10b-report.mjs";
import {
  headroom,
  integratedCells,
  pairedRows,
} from "./step3-unit11b-report.mjs";

it("partitions the full schedule by starting condition without splitting a pair", () => {
  const axes = [
    "baseline",
    "history",
    "blocks",
    "single",
    "many",
    "small",
    "large",
  ];
  const jobs = axes.map((axis) => integratedCells("full", axis));
  for (const cells of jobs) expect(cells).toHaveLength(6);
  expect(jobs.flat()).toEqual(
    schedule("full").map((cell) =>
      cell.map((s) => ({ ...s, integrated: true })),
    ),
  );
  expect(() => integratedCells("full", "other")).toThrow();
  expect(() => integratedCells("retained", "single")).toThrow();
});

it("compares only synchronous processing with the local input interval", () => {
  const samples = {
    keydownToPublication: [15, 20, 31],
    peerKeydownToPublication: [],
    receiptToNative: [1],
    receiptToAdmission: [3],
    nativeToAdmission: [2],
    admissionToRefresh: [4],
    receiptToRefresh: [7],
    publicationToStorage: [120],
    scheduledToKeydown: [65],
    keydownToFrame: [50],
    receiptToFrame: [90],
  };
  const rows = headroom(samples, 60);
  expect(rows.map((r) => r.stage)).toEqual([
    "keydownToPublication",
    "keydownToPublication",
    "receiptToNative",
    "receiptToNative",
    "receiptToAdmission",
    "receiptToAdmission",
    "nativeToAdmission",
    "nativeToAdmission",
    "admissionToRefresh",
    "admissionToRefresh",
    "receiptToRefresh",
    "receiptToRefresh",
  ]);
  expect(rows[0]).toMatchObject({
    n: 3,
    factor: 2,
    firstMs: 30,
    medianMs: 40,
    p90Ms: null,
    maximumMs: 62,
    minimumSpareMs: -2,
    atOrAboveInterval: 1,
  });
  expect(rows[1]).toMatchObject({
    factor: 3,
    firstMs: 45,
    maximumMs: 93,
    minimumSpareMs: -33,
    atOrAboveInterval: 2,
  });
  expect(headroom(samples, 80)[0].minimumSpareMs).toBe(18);
  const extended = headroom(
    {
      ...samples,
      localPrepare: [1, 2, 3],
      editorPublication: [14, 18, 29],
      viewUpdate: [1, 1, 1],
      editorDispatch: [16, 21, 33],
      publicationToDispatchEnd: [1, 1, 2],
      keydownToDispatchEnd: [16, 21, 33],
    },
    60,
  );
  expect(extended.slice(0, rows.length)).toEqual(rows);
  expect(extended.slice(rows.length)).toHaveLength(12);
  expect(extended.at(-1)).toMatchObject({
    stage: "keydownToDispatchEnd",
    factor: 3,
    atOrAboveInterval: 2,
    maximumMs: 99,
  });
  expect(
    extended.find((r) => r.stage === "viewUpdate" && r.factor === 2),
  ).toMatchObject({ maximumMs: 2, atOrAboveInterval: 0 });
});

it("differences paired inputs before ranking and exposes interruptions in either order", () => {
  const cell = integratedCells("full", "many")[1];
  const trials = cell.map((spec, i) => {
    const y = spec.carrier === "yjs";
    const reopened = { encodeMs: 1, bytes: 50, loadMs: 20 };
    return {
      ...spec,
      status: "recorded",
      journal: String(i),
      expectedSha256: "common",
      samples: {
        keydownToPublication: y ? [5, 1, 2] : [2, 7, 1],
        keydownToFrame: y ? [undefined, 5] : [8, 9],
      },
      first: { frameMs: y ? null : 8 },
      ms: { callbackGap: { observedMax: 17 } },
      peaks: { dispatch: [1, 1, y ? 3 : 1, 1] },
      missingFrames: y ? 1 : 0,
      receiptFrames: { late: 0, missing: 0, superseded: 0 },
      afterNextDeadline: 0,
      afterNextKeydown: 0,
      lateIssues: 0,
      superseded: 0,
      openMs: [12, 15],
      drainMs: 0,
      recoveryMs: 10,
      baseBytes: 60,
      journalBytes: y ? 256 : 512,
      catchUp: { packets: y ? 5 : 1 },
      reopened: { alice: reopened, bob: reopened },
      feedback: Array(spec.cycles * 9).fill(8),
    };
  });
  const rows = pairedRows(cell, trials);
  expect(rows.map((r) => r.firstCarrier)).toEqual(["yjs", "automerge"]);
  for (const row of rows)
    expect(row.yjsMinusAutomerge).toMatchObject({
      pairedSamplesMs: {
        keydownToPublication: { n: 3, median: 1, observedMax: 3 },
        keydownToFrame: { n: 1, missing: 1, median: null, observedMax: -4 },
      },
      first: { frameMs: null },
      peaks: { dispatch: [0, 0, 2, 0] },
      missingFrames: 1,
      journalBytes: -256,
      catchUp: { packets: 4 },
    });
  expect(pairedRows(cell, trials.slice(0, 5))[1]).toMatchObject({
    yjs: { status: "missing" },
    yjsMinusAutomerge: null,
  });
  trials[2].expectedSha256 = "different";
  expect(pairedRows(cell, trials)[0].yjsMinusAutomerge).toBeNull();
  trials[2].status = "incomplete";
  trials[2].feedback[4] = undefined;
  expect(
    operationRanks(cell, trials).find(
      (r) => r.carrier === "yjs" && r.operation === "select",
    ),
  ).toMatchObject({
    complete: false,
    scheduled: 100,
    observed: 99,
    missing: 1,
    p99: { assessment: "inconclusive" },
  });
});

it("assigns distinct canonical Origin IDs to each scripted source", () => {
  const labels = [
    "alice/seed",
    "alice/key-1",
    "bob/correction-1",
    "bob/insert-1",
    "bob/offline-insert",
    "background/1",
  ];
  const ids = labels.map(tapeOriginId);
  expect(ids.every(isCanonicalUuidV4)).toBe(true);
  expect(new Set(ids).size).toBe(labels.length);
  expect(labels.toReversed().map(tapeOriginId).reverse()).toEqual(ids);
});
