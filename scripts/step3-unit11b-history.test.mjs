import { it, expect } from "vitest";
import {
  commandByteFactory,
  yjsCommandByteFactory,
} from "../qualification/step3/immutableRuns/commandByteFixture.ts";
import { projectOrigins } from "../qualification/step3/integrated/originCatalog.ts";
import { measure } from "./step3-unit11b-history.mjs";

for (const factory of [commandByteFactory, yjsCommandByteFactory]) {
  it(
    factory.candidate +
      " measures a detached snapshot and rejects mismatched attribution",
    () => {
      const rows = [];
      measure(factory, projectOrigins, 12, 100, (row) => rows.push(row));
      expect(rows.map((r) => r.name)).toEqual([
        "seed",
        "edit-loop",
        "capture",
        "encode",
        "reopen",
        "replace",
        "materialize",
        "restore",
        "continue",
        "final-encode",
        "final-reopen",
      ]);
      expect(rows.filter((r) => r.bytes > 0)).toHaveLength(2);
      expect(() =>
        measure(
          factory,
          (c, token) => {
            const result = projectOrigins(c, token);
            if (token) result.origins.delete("event-0");
            return result;
          },
          0,
          16,
          () => {},
        ),
      ).toThrow();
    },
  );
}
