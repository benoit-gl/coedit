import { expect, test } from "vitest";
import {
  commandByteFactory,
  yjsCommandByteFactory,
} from "../immutableRuns/commandByteFixture.js";
import { measureMixedHistoryLifecycle } from "./historyLifecycle.js";
import { measureRangeQualification } from "./rangeQualification.js";
import { runExtendedMeasurements } from "./extendedMeasurements.js";

for (const factory of [commandByteFactory, yjsCommandByteFactory]) {
  test(
    factory.candidate +
      " command bytes retain mixed history through restore and a following edit",
    () => {
      expect(measureMixedHistoryLifecycle(factory, 12, () => 0)).toMatchObject({
        // One implicit seed and twelve requested effects.
        effectCountBeforeRestore: 13,
        visibleTextUnits: 8,
      });
    },
  );
  test(
    factory.candidate +
      " command bytes execute mixed changes, historical and holder checks",
    () => {
      const rows: string[] = [];
      runExtendedMeasurements(
        [factory],
        [2],
        16,
        (_name, workload, _size, setup) => {
          expect(setup()()).toBeDefined();
          rows.push(workload);
        },
      );
      expect(rows).toHaveLength(8);
    },
  );
  test.each(["text/plain", "text/markdown"] as const)(
    factory.candidate +
      " command bytes preserve %s Range lineage through split, merge and reload",
    (mediaType) => {
      expect(
        measureRangeQualification(
          factory,
          {
            holders: 3,
            members: 4,
            unrelatedBlocks: 2,
            priorMoves: 2,
            extraLineageEdges: 2,
          },
          () => 0,
          mediaType,
        ),
      ).toMatchObject({
        holderReadsDuringChanges: 0,
        positiveControlReads: 1,
        crossingSplitSpanCount: 2,
        capturedStatesTotal: 10,
      });
    },
  );
}
