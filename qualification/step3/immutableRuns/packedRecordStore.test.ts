import * as A from "@automerge/automerge";
import { digest } from "lib0/hash/sha256";
import { describe, expect, it } from "vitest";
import {
  auditPackedRecordsV1,
  PACKED_LAYOUT_V1,
  PACK_WIDTH_V1,
  PackedRecordIndexV1,
  prepareRecordPacksV1,
  writeRecordPacksV1,
} from "./packedRecordStore.js";
import { commitRecordV1, type CanonicalRecordEntry } from "./record.js";

type State = {
  layout: Record<string, boolean>;
  records: Record<string, unknown>;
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
const entries = (count: number): CanonicalRecordEntry[] =>
  Array.from({ length: count }, (_, i) => entry(i + 1));
const utf8 = (value: string): Uint8Array => new TextEncoder().encode(value);
const keyOf = (bytes: Uint8Array): string =>
  Array.from(digest(bytes), (n) => n.toString(16).padStart(2, "0")).join("");
const bootstrap = (): A.Doc<State> =>
  A.from<State>({
    layout: { [PACKED_LAYOUT_V1]: true },
    records: {},
    semanticRoot: {},
  });
const reopen = (doc: A.Doc<State>): A.Doc<State> => A.load<State>(A.save(doc));
function publish(
  doc: A.Doc<State>,
  supplied: readonly CanonicalRecordEntry[],
): A.Doc<State> {
  const packs = prepareRecordPacksV1(supplied);
  return A.change(doc, (draft) => writeRecordPacksV1(draft.records, packs));
}

describe("packed Automerge record storage", () => {
  it("writes a sorted 64/64/remainder partition and metadata in one native change", () => {
    const group = entries(131);
    const base = bootstrap();
    const index = new PackedRecordIndexV1();
    const packs = index.prepare([...group].reverse().concat(group[0]!));
    expect(packs.map((pack) => pack.entries.length)).toEqual([64, 64, 3]);
    expect(packs.flatMap((pack) => pack.entries)).toEqual(group);
    const committed = A.change(base, (draft) => {
      writeRecordPacksV1(draft.records, packs);
      draft.semanticRoot.current = true;
    });
    index.adopt(packs);
    expect(A.getAllChanges(committed)).toHaveLength(2);
    const change = A.decodeChange(A.getLastLocalChange(committed)!);
    expect(change.deps).toEqual(A.getHeads(base));
    expect(change.ops.map((op) => op.key)).toEqual([
      ...packs.map((p) => p.key),
      "current",
    ]);
    for (const pack of packs) {
      const expected = utf8(
        JSON.stringify(pack.entries.map((member) => member.record)),
      );
      expect(committed.records[pack.key]).toEqual(expected);
      expect(pack.key).toBe(keyOf(expected));
    }
    expect(index.size).toBe(group.length);
    const loaded = reopen(committed);
    const restored = auditPackedRecordsV1(loaded);
    const previous = A.clone(A.view(loaded, A.getHeads(base)));
    expect(auditPackedRecordsV1(previous).size).toBe(0);
    for (const n of [0, 63, 64, 127, 128, 130])
      expect(restored.resolve(loaded.records, group[n]!.ref)).toEqual(group[n]);
    expect(
      restored
        .entries()
        .map((e) => e.key)
        .sort(),
    ).toEqual(group.map((e) => e.key).sort());
  });

  it("leaves native heads, metadata and index intact after a later pack fails, then retries", () => {
    const base = bootstrap();
    const heads = A.getHeads(base);
    const index = new PackedRecordIndexV1();
    const packs = index.prepare(entries(PACK_WIDTH_V1 + 1));
    expect(() =>
      A.change(base, (draft) => {
        draft.semanticRoot.pending = true;
        draft.records[packs[1]!.key] = false;
        writeRecordPacksV1(draft.records, packs);
      }),
    ).toThrow(/Unequal bytes/);
    expect(A.getHeads(base)).toEqual(heads);
    expect(base.semanticRoot).toEqual({});
    expect(base.records).toEqual({});
    expect(index.size).toBe(0);
    const retried = A.change(base, (draft) =>
      writeRecordPacksV1(draft.records, packs),
    );
    index.adopt(packs);
    expect(auditPackedRecordsV1(retried).size).toBe(65);
    expect(index.size).toBe(65);
  });

  it("deduplicates exact redelivery and rejects conflicting UUIDs before publication", () => {
    const base = bootstrap();
    const index = new PackedRecordIndexV1();
    const packs = index.prepare([entry(1), entry(1)]);
    const doc = A.change(base, (draft) =>
      writeRecordPacksV1(draft.records, packs),
    );
    index.adopt(packs);
    const heads = A.getHeads(doc);
    expect(index.prepare([entry(1)])).toEqual([]);
    expect(() => index.prepare([entry(2), entry(1, "other")])).toThrow(
      /Conflicting/,
    );
    expect(() => prepareRecordPacksV1([entry(1), entry(1, "other")])).toThrow(
      /Conflicting/,
    );
    expect(index.size).toBe(1);
    const duplicate = A.change(doc, (draft) =>
      writeRecordPacksV1(draft.records, packs),
    );
    expect(A.getHeads(duplicate)).toEqual(heads);
    const [deliveredAgain] = A.applyChanges(A.clone(duplicate), [
      A.getLastLocalChange(doc)!,
    ]);
    expect(A.getHeads(deliveredAgain)).toEqual(heads);
    expect(
      auditPackedRecordsV1(deliveredAgain).resolve(
        deliveredAgain.records,
        entry(1).ref,
      ),
    ).toEqual(entry(1));
  });

  it("checks exact physical bytes, slot UUID and commitment on indexed reads", () => {
    const group = entries(2);
    const doc = publish(bootstrap(), group);
    const index = auditPackedRecordsV1(doc);
    expect(() =>
      index.resolve(doc.records, [uuid(1), group[1]!.commitment]),
    ).toThrow(/Ref/);
    expect(() =>
      index.resolve(doc.records, [uuid(99), group[0]!.commitment]),
    ).toThrow(/Ref/);
    const [unit] = prepareRecordPacksV1(group);
    expect(() =>
      index.resolve({ [unit!.key]: utf8("[]") }, group[0]!.ref),
    ).toThrow(/key or byte/);
    const wrongSlots = new PackedRecordIndexV1();
    wrongSlots.adopt([{ key: unit!.key, entries: [...group].reverse() }]);
    expect(() => wrongSlots.resolve(doc.records, group[0]!.ref)).toThrow(/Ref/);
  });

  it("deduplicates equal native alternatives and equal records in different packs on merge and reopen", () => {
    const base = bootstrap();
    const left = publish(A.clone(base), [entry(1)]);
    let right = publish(A.clone(base), [entry(1)]);
    right = publish(right, [entry(1), entry(2)]);
    for (const merged of [
      A.merge(A.clone(left), right),
      A.merge(A.clone(right), left),
    ]) {
      const doc = reopen(merged);
      const [unit] = prepareRecordPacksV1([entry(1)]);
      expect(
        Object.values(A.getConflicts(doc.records, unit!.key) ?? {}),
      ).toHaveLength(2);
      const index = auditPackedRecordsV1(doc);
      expect(index.size).toBe(2);
      expect(index.resolve(doc.records, entry(1).ref)).toEqual(entry(1));
      expect(index.resolve(doc.records, entry(2).ref)).toEqual(entry(2));
    }
  });

  it("refuses a losing malformed scalar and conflicting UUIDs on staged merge", () => {
    const base = bootstrap();
    const left = publish(A.clone(base, "ff"), [entry(1)]);
    const [unit] = prepareRecordPacksV1([entry(1)]);
    const bad = A.change(A.clone(base, "01"), (draft) => {
      draft.records[unit!.key] = false;
    });
    const heads = A.getHeads(left);
    const merged = reopen(A.merge(A.clone(left), bad));
    expect(merged.records[unit!.key]).toEqual(unit!.bytes);
    expect(
      Object.values(A.getConflicts(merged.records, unit!.key) ?? {}),
    ).toContain(false);
    expect(() => auditPackedRecordsV1(merged)).toThrow(/Unequal bytes/);
    const different = publish(A.clone(base), [entry(1, "other")]);
    expect(() =>
      auditPackedRecordsV1(A.merge(A.clone(left), different)),
    ).toThrow(/Conflicting/);
    expect(A.getHeads(left)).toEqual(heads);
    expect(auditPackedRecordsV1(left).size).toBe(1);
  });

  it.each([
    "delete",
    "replace",
    "records map",
    "layout cell",
    "layout map",
  ] as const)(
    "finds a hidden %s mutation even after restoring equal visible bytes",
    (mutation) => {
      const good = publish(bootstrap(), [entry(1)]);
      const [unit] = prepareRecordPacksV1([entry(1)]);
      const key = unit!.key;
      let raw = A.change(A.clone(good), (draft) => {
        if (mutation === "delete") delete draft.records[key];
        else if (mutation === "replace") draft.records[key] = false;
        else if (mutation === "records map") draft.records = {};
        else if (mutation === "layout cell")
          delete draft.layout[PACKED_LAYOUT_V1];
        else draft.layout = {};
      });
      raw = A.change(raw, (draft) => {
        draft.records[key] = unit!.bytes;
        draft.layout[PACKED_LAYOUT_V1] = true;
      });
      expect(raw.records[key]).toEqual(good.records[key]);
      expect(raw.layout).toEqual(good.layout);
      expect(() => auditPackedRecordsV1(reopen(raw))).toThrow();
      expect(() => auditPackedRecordsV1(A.merge(A.clone(good), raw))).toThrow();
    },
  );

  it("checks deterministic partition across all packs of each native change", () => {
    const group = entries(65);
    const undersized = [
      ...prepareRecordPacksV1(group.slice(0, 1)),
      ...prepareRecordPacksV1(group.slice(1)),
    ];
    const interleaved = [
      ...prepareRecordPacksV1([group[0]!, ...group.slice(2)]),
      ...prepareRecordPacksV1([group[1]!]),
    ];
    for (const packs of [undersized, interleaved]) {
      const raw = A.change(bootstrap(), (draft) =>
        writeRecordPacksV1(draft.records, packs),
      );
      expect(() => auditPackedRecordsV1(reopen(raw))).toThrow(/partition/);
    }
  });

  it("rejects incorrect digest, scalar, UTF-8, canonical form, tuple grammar, ordering and width", () => {
    const [unit] = prepareRecordPacksV1([entry(1)]);
    const a = entry(1).canonical;
    const b = entry(2).canonical;
    const encoded = (str: string): readonly [string, Uint8Array] => {
      const bytes = utf8(str);
      return [keyOf(bytes), bytes];
    };
    const invalidUtf8 = new Uint8Array([0xff]);
    const malformed = [
      ["0".repeat(64), unit!.bytes],
      [unit!.key.toUpperCase(), unit!.bytes],
      [unit!.key, false],
      [keyOf(invalidUtf8), invalidUtf8],
      encoded(`\ufeff[${a}]`),
      encoded(`[ ${a}]`),
      encoded("null"),
      encoded("[]"),
      encoded("[[]]"),
      encoded(`[${b},${a}]`),
      encoded(`[${a},${a}]`),
      encoded(JSON.stringify(entries(65).map((e) => e.record))),
    ] as const;
    for (const [key, value] of malformed) {
      const raw = A.change(bootstrap(), (draft) => {
        draft.records[key] = value;
      });
      expect(() => auditPackedRecordsV1(reopen(raw))).toThrow();
    }
    const wrongLayout = A.from<State>({
      layout: { "step3-immutable-runs-v1": true },
      records: {},
      semanticRoot: {},
    });
    expect(() => auditPackedRecordsV1(wrongLayout)).toThrow(/layout/);
    expect(() =>
      auditPackedRecordsV1(A.merge(bootstrap(), bootstrap())),
    ).toThrow();
  });

  it("reopens one large UTF-8 source with its exact Ref and Origin", () => {
    const source = '🙂é"\n'.repeat(32_768);
    const ref = entry(10).ref;
    const run = commitRecordV1([
      "coedit-step3-record",
      1,
      uuid(12),
      "run",
      ["text", uuid(2), uuid(3)],
      ["1", uuid(4)],
      [ref, ref],
      ["actor", "effect"],
      uuid(5),
      ["payload", 0, 1],
      [null, source, ["human", "writer"]],
    ]);
    const [unit] = prepareRecordPacksV1([run]);
    expect(unit!.bytes.length).toBeGreaterThan(256 * 1024);
    const doc = reopen(publish(bootstrap(), [run]));
    expect(Object.keys(doc.records)).toEqual([unit!.key]);
    expect(auditPackedRecordsV1(doc).resolve(doc.records, run.ref)).toEqual(
      run,
    );
  });
});
