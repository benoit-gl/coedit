export {
  PACK_WIDTH_V1,
  type PreparedRecordPackV1,
  decodeRecordPackV1,
  prepareRecordPacksV1,
} from "../../../src/carrier/regression.js";
import {
  PACK_WIDTH_V1,
  type PreparedRecordPackV1,
  equalBytes,
  decodeRecordPackV1,
  checkBody,
  type RecordLocation,
  prepare,
} from "../../../src/carrier/regression.js";
import * as A from "@automerge/automerge";
import {
  matchRecordRefV1,
  type CanonicalRecordEntry,
  type RecordRef,
} from "./record.js";

/** Qualification-private discriminator for the 64-record packed layout. */
export const PACKED_LAYOUT_V1 = "step3-immutable-runs-packed-v1";

/**
 * Writes prepared units inside the caller's single native metadata and records change.
 * Ready writers inspect only the exact pack keys being published.
 */
export function writeRecordPacksV1(
  records: Record<string, unknown>,
  packs: readonly PreparedRecordPackV1[],
): void {
  for (const pack of packs) {
    const bytes = pack.bytes;
    const prior = records[pack.key];
    if (prior === undefined) records[pack.key] = bytes;
    else if (!(prior instanceof Uint8Array) || !equalBytes(prior, bytes))
      throw new TypeError("Unequal bytes under a packed record key.");
  }
}

/** Derived UUID-to-physical-slot index owned by one accepted document instance. */
export class PackedRecordIndexV1 {
  private readonly locations = new Map<string, RecordLocation>();

  /** Number of distinct logical UUIDs. */
  public get size(): number {
    return this.locations.size;
  }

  /** Returns detached logical entries for explicit cold verification. */
  public entries(): readonly CanonicalRecordEntry[] {
    return [...this.locations.values()].map(({ entry }) => entry);
  }

  /** Checks the supplied delta against all already accepted UUIDs without enumerating state. */
  public prepare(
    entries: readonly CanonicalRecordEntry[],
  ): readonly PreparedRecordPackV1[] {
    return prepare(entries, this.locations);
  }

  /** Adopts a checked delta after its native change succeeds. */
  public adopt(
    packs: readonly Pick<PreparedRecordPackV1, "key" | "entries">[],
  ): void {
    const added = new Map<string, RecordLocation>();
    for (const { key, entries } of packs) {
      entries.forEach((entry, slot) => {
        const id = entry.record[2];
        const prior = added.get(id) ?? this.locations.get(id);
        checkBody(prior?.entry, entry);
        if (prior === undefined) added.set(id, { entry, key, slot });
      });
    }
    for (const [id, location] of added) this.locations.set(id, location);
  }

  /** Reads the actual scalar and checks its addressed slot against the logical Ref. */
  public resolve(
    records: Readonly<Record<string, unknown>>,
    ref: RecordRef,
  ): CanonicalRecordEntry {
    const location = this.locations.get(ref[0]);
    if (location === undefined)
      throw new TypeError("Missing packed record Ref.");
    const entry = decodeRecordPackV1(location.key, records[location.key])
      .entries[location.slot];
    if (entry === undefined) throw new TypeError("Missing packed record slot.");
    matchRecordRefV1(ref, entry);
    return entry;
  }
}

function collectPacks(
  records: Record<string, unknown>,
): Map<string, PreparedRecordPackV1> {
  const packs = new Map<string, PreparedRecordPackV1>();
  for (const key of Object.keys(records)) {
    const pack = decodeRecordPackV1(key, records[key]);
    // This flat map has only scalar alternatives. No losing map proxy traversal is needed.
    for (const alternative of Object.values(A.getConflicts(records, key) ?? {}))
      if (
        !(alternative instanceof Uint8Array) ||
        !equalBytes(pack.bytes, alternative)
      )
        throw new TypeError("Unequal bytes under a packed record key.");
    packs.set(key, pack);
  }
  return packs;
}

function checkPartition(authored: PreparedRecordPackV1[]): void {
  authored.sort((a, b) => {
    const left = a.entries[0]!.record[2];
    const right = b.entries[0]!.record[2];
    return left === right ? 0 : left < right ? -1 : 1;
  });
  for (let i = 1; i < authored.length; i++) {
    const previous = authored[i - 1]!.entries;
    if (
      previous.length !== PACK_WIDTH_V1 ||
      previous[previous.length - 1]!.record[2] >=
        authored[i]!.entries[0]!.record[2]
    )
      throw new TypeError(
        "A native change has a noncanonical packed record partition.",
      );
  }
}

/**
 * Rebuilds a physical index from a complete native state at load or staged merge.
 *
 * @remarks The audit binds each pack write to its native change and verifies the
 * fixed records/layout maps, insert-only history, actual scalar alternatives and
 * deterministic partition within that change. Other carrier metadata, manifest
 * membership and closed-command authority are verified by a carrier, outside
 * this storage gate. For a historical snapshot pass a clone of the native view.
 */
export function auditPackedRecordsV1<
  T extends {
    /** Bootstrap-created cell selecting the packed layout. */
    layout: Record<string, unknown>;
    /** Bootstrap-created map containing immutable byte scalars. */
    records: Record<string, unknown>;
  },
>(doc: A.Doc<T>): PackedRecordIndexV1 {
  const recordsId = A.getObjectId(doc.records);
  const layoutId = A.getObjectId(doc.layout);
  if (
    typeof recordsId !== "string" ||
    typeof layoutId !== "string" ||
    Object.keys(doc.layout).length !== 1 ||
    doc.layout[PACKED_LAYOUT_V1] !== true
  )
    throw new TypeError("Invalid packed layout or records map.");
  const packs = collectPacks(doc.records);
  const authoredKeys = new Set<string>();
  let bootstrapSeen = false;
  let recordsCreated = false;
  let layoutCreated = false;
  let layoutSet = false;
  for (const encoded of A.getAllChanges(doc)) {
    const change = A.decodeChange(encoded);
    const bootstrap = change.deps.length === 0;
    if (bootstrap && bootstrapSeen)
      throw new TypeError("Multiple packed storage bootstraps.");
    bootstrapSeen ||= bootstrap;
    const authored: PreparedRecordPackV1[] = [];
    for (const [i, op] of change.ops.entries()) {
      if (op.obj === "_root" && (op.key === "layout" || op.key === "records")) {
        const expectedId = op.key === "layout" ? layoutId : recordsId;
        if (
          !bootstrap ||
          op.action !== "makeMap" ||
          op.pred.length ||
          `${change.startOp + i}@${change.actor}` !== expectedId
        )
          throw new TypeError("Packed native map identity was rewritten.");
        if (op.key === "layout") layoutCreated = true;
        else recordsCreated = true;
      } else if (op.obj === layoutId) {
        if (
          !bootstrap ||
          layoutSet ||
          op.key !== PACKED_LAYOUT_V1 ||
          op.action !== "set" ||
          op.value !== true ||
          op.pred.length
        )
          throw new TypeError("Packed native layout was rewritten.");
        layoutSet = true;
      } else if (op.obj === recordsId) {
        const pack = packs.get(op.key);
        // Automerge 3.4.1 decodeChange exposes native byte scalars as number arrays.
        const raw: unknown = op.value;
        if (
          op.action !== "set" ||
          op.pred.length ||
          !pack ||
          !Array.isArray(raw) ||
          raw.length !== pack.bytes.length ||
          !raw.every((byte: unknown, j) => byte === pack.bytes[j])
        )
          throw new TypeError(
            "Invalid immutable native pack write or hidden rewrite.",
          );
        authored.push(pack);
        authoredKeys.add(op.key);
      }
    }
    checkPartition(authored);
  }
  if (
    !bootstrapSeen ||
    !recordsCreated ||
    !layoutCreated ||
    !layoutSet ||
    authoredKeys.size !== packs.size
  )
    throw new TypeError(
      "Incomplete packed storage bootstrap or native history.",
    );
  const index = new PackedRecordIndexV1();
  index.adopt([...packs.values()]);
  return index;
}
