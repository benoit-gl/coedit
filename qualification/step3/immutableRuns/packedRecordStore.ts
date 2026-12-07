import * as A from "@automerge/automerge";
import { digest } from "lib0/hash/sha256";
import {
  commitRecordV1,
  decodeRecordKeyV1,
  matchRecordRefV1,
  type CanonicalRecordEntry,
  type RecordRef,
} from "./record.js";

/** Qualification-private discriminator for the 64-record packed layout. */
export const PACKED_LAYOUT_V1 = "step3-immutable-runs-packed-v1";
/** Maximum records per scalar, fixed by the packed layout version. */
export const PACK_WIDTH_V1 = 64;

const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

/** One UUID-ordered unit of a prepared publication. */
export interface PreparedRecordPackV1 {
  /** Lowercase SHA-256 commitment to the entire byte scalar. */
  readonly key: string;
  /** Detached copy of the committed UTF-8 byte scalar. */
  readonly bytes: Uint8Array;
  /** Verified records in ascending UUID order. */
  readonly entries: readonly CanonicalRecordEntry[];
}

function hash(bytes: Uint8Array): string {
  return Array.from(digest(bytes), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

function equalBytes(left: Uint8Array, right: Uint8Array): boolean {
  return (
    left.length === right.length && left.every((byte, i) => byte === right[i])
  );
}

function encodePack(entries: readonly CanonicalRecordEntry[]): Uint8Array {
  return encoder.encode(
    `[${entries.map((entry) => entry.canonical).join(",")}]`,
  );
}

/** Checks a single physical pack and returns its exact canonical records. */
export function decodeRecordPackV1(
  key: string,
  bytes: unknown,
): PreparedRecordPackV1 {
  if (
    !(bytes instanceof Uint8Array) ||
    !/^[0-9a-f]{64}$/u.test(key) ||
    hash(bytes) !== key
  )
    throw new TypeError("Invalid packed record key or byte scalar.");
  const value: unknown = JSON.parse(decoder.decode(bytes));
  if (
    !Array.isArray(value) ||
    value.length === 0 ||
    value.length > PACK_WIDTH_V1
  )
    throw new TypeError("Invalid packed record count.");
  const entries = value.map(commitRecordV1);
  if (!equalBytes(bytes, encodePack(entries)))
    throw new TypeError("Noncanonical packed record bytes.");
  for (let i = 1; i < entries.length; i++)
    if (entries[i - 1]!.record[2] >= entries[i]!.record[2])
      throw new TypeError("Packed UUIDs must be unique and sorted.");
  return { key, bytes, entries: Object.freeze(entries) };
}

function checkBody(
  prior: CanonicalRecordEntry | undefined,
  next: CanonicalRecordEntry,
): void {
  if (prior !== undefined && prior.canonical !== next.canonical)
    throw new TypeError("Conflicting immutable record UUID bodies.");
}

interface RecordLocation {
  readonly entry: CanonicalRecordEntry;
  readonly key: string;
  readonly slot: number;
}

function prepare(
  entries: readonly CanonicalRecordEntry[],
  accepted?: ReadonlyMap<string, RecordLocation>,
): readonly PreparedRecordPackV1[] {
  const fresh = new Map<string, CanonicalRecordEntry>();
  for (const supplied of entries) {
    const entry = decodeRecordKeyV1(supplied.key, true);
    const id = entry.record[2];
    const prior = fresh.get(id) ?? accepted?.get(id)?.entry;
    checkBody(prior, entry);
    if (prior === undefined) fresh.set(id, entry);
  }
  const sorted = [...fresh.keys()].sort().map((uuid) => fresh.get(uuid)!);
  const packs: PreparedRecordPackV1[] = [];
  for (let i = 0; i < sorted.length; i += PACK_WIDTH_V1) {
    const members = Object.freeze(sorted.slice(i, i + PACK_WIDTH_V1));
    const bytes = encodePack(members);
    packs.push(
      Object.freeze({
        key: hash(bytes),
        get bytes() {
          return bytes.slice();
        },
        entries: members,
      }),
    );
  }
  return Object.freeze(packs);
}

/** Validates, deduplicates and packs one publication independently of other commands. */
export function prepareRecordPacksV1(
  entries: readonly CanonicalRecordEntry[],
): readonly PreparedRecordPackV1[] {
  return prepare(entries);
}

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
