import * as A from "@automerge/automerge";
import { describe, expect, it } from "vitest";
import {
  auditChangeMessageRecordsV1,
  CHANGE_MESSAGE_LAYOUT_V1,
  decodeChangeMessageV1,
  encodeChangeMessageV1,
} from "./changeMessageRecords.js";
import { prepareRecordPacksV1 } from "./packedRecordStore.js";
import { commitRecordV1, type CanonicalRecordEntry } from "./record.js";

type State = {
  layout: Record<string, boolean>;
  semanticRoot: Record<string, boolean>;
};
const uuid = (n: number): string =>
  `00000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`;
const entry = (n: number, actor = "actor"): CanonicalRecordEntry =>
  commitRecordV1([
    "coedit-step3-record",
    1,
    uuid(n),
    "live",
    ["block", uuid(1)],
    null,
    null,
    [actor, "effect"],
    uuid(2),
    ["payload", 0, n],
    [],
  ]);
const message = (entries: readonly CanonicalRecordEntry[]) =>
  encodeChangeMessageV1(prepareRecordPacksV1(entries));
const bootstrap = () =>
  A.change(A.init<State>(), { message: message([entry(0)]) }, (draft) => {
    draft.layout = { [CHANGE_MESSAGE_LAYOUT_V1]: true };
    draft.semanticRoot = { genesis: true };
  });
const publish = (doc: A.Doc<State>, entries: readonly CanonicalRecordEntry[]) =>
  A.change(doc, { message: message(entries) }, (draft) => {
    draft.semanticRoot = { [entries[0]!.record[2]]: true };
  });
const reopen = (doc: A.Doc<State>) => A.load<State>(A.save(doc));

describe("Automerge change messages for immutable records", () => {
  it("reopens a canonical multi-pack command with an oversized individual record", () => {
    const large = entry(132, "α".repeat(175_000));
    const supplied = [
      large,
      ...Array.from({ length: 131 }, (_, i) => entry(i + 1)),
    ];
    const base = bootstrap();
    const baseline = A.getHeads(base);
    const doc = reopen(publish(base, supplied));
    const [head] = A.getHeads(doc);
    const actual = A.inspectChange(doc, head!)!;
    expect(actual.deps).toEqual(baseline);
    expect(actual.ops).toHaveLength(2);
    expect(
      decodeChangeMessageV1(actual.message).map((p) => p.entries.length),
    ).toEqual([64, 64, 4]);
    const index = auditChangeMessageRecordsV1(doc);
    expect(index.size).toBe(133);
    for (const expected of [
      supplied[0]!,
      supplied[1]!,
      supplied[65]!,
      supplied[129]!,
    ])
      expect(index.resolve(doc, expected.ref).canonical).toBe(
        expected.canonical,
      );
  });

  it("indexes records on both concurrent branches and deduplicates change delivery", () => {
    const base = bootstrap();
    const left = publish(A.clone(base), [entry(1)]);
    const right = publish(A.clone(base), [entry(2)]);
    const delivered = A.getLastLocalChange(right)!;
    const [merged] = A.applyChanges(left, [delivered, delivered]);
    const doc = reopen(merged);
    expect(A.getHeads(doc)).toHaveLength(2);
    const index = auditChangeMessageRecordsV1(doc);
    expect(index.size).toBe(3);
    expect(index.resolve(doc, entry(1).ref)).toEqual(entry(1));
    expect(index.resolve(doc, entry(2).ref)).toEqual(entry(2));
  });

  it("rejects malformed messages and unequal bodies under the same UUID", () => {
    const base = bootstrap();
    const canonical = message([entry(1)]);
    for (const bad of [
      null,
      "{}",
      canonical + " ",
      canonical.replace(/=/, ""),
    ]) {
      if (bad !== canonical) expect(() => decodeChangeMessageV1(bad)).toThrow();
    }
    const badBranch = A.change(A.clone(base), { message: "{}" }, (draft) => {
      draft.semanticRoot = { invalid: true };
    });
    const left = publish(A.clone(base), [entry(1)]);
    expect(() =>
      auditChangeMessageRecordsV1(reopen(A.merge(A.clone(left), badBranch))),
    ).toThrow();
    const equivocation = publish(A.clone(base), [entry(1, "different")]);
    expect(() =>
      auditChangeMessageRecordsV1(reopen(A.merge(A.clone(left), equivocation))),
    ).toThrow(/UUID/);
  });
});
