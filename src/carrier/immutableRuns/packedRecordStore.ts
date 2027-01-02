import { digest } from "lib0/hash/sha256";
import {
  commitRecordV1,
  decodeRecordKeyV1,
  type CanonicalRecordEntry,
} from "./record.js";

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

/** Shared pack validation for the immutable command layout. */
export function equalBytes(left: Uint8Array, right: Uint8Array): boolean {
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

/** Shared pack validation for the immutable command layout. */
export function checkBody(
  prior: CanonicalRecordEntry | undefined,
  next: CanonicalRecordEntry,
): void {
  if (prior !== undefined && prior.canonical !== next.canonical)
    throw new TypeError("Conflicting immutable record UUID bodies.");
}

/** Verified pack membership. */
export interface RecordLocation {
  /** Canonical entry. */
  readonly entry: CanonicalRecordEntry;
  /** Pack digest. */
  readonly key: string;
  /** Index in the pack. */
  readonly slot: number;
}

/** Shared pack validation for the immutable command layout. */
export function prepare(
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
