import * as A from "@automerge/automerge";
import { fromBase64, toBase64 } from "lib0/buffer";
import {
  decodeRecordPackV1,
  prepareRecordPacksV1,
  type PreparedRecordPackV1,
} from "./packedRecordStore.js";
import {
  matchRecordRefV1,
  type CanonicalRecordEntry,
  type RecordRef,
} from "./record.js";

/** Qualification-private layout used by the native publication checkpoint. */
export const CHANGE_MESSAGE_LAYOUT_V1 =
  "step3-immutable-runs-change-message-v1";

/** Encodes the prepared partition in the command's native change message. */
export function encodeChangeMessageV1(
  packs: readonly PreparedRecordPackV1[],
): string {
  return JSON.stringify(packs.map(({ key, bytes }) => [key, toBase64(bytes)]));
}

/** Checks the exact message encoding, pack commitments, and partition. */
export function decodeChangeMessageV1(
  message: string | null,
): readonly PreparedRecordPackV1[] {
  if (message === null) throw new TypeError("Missing change message.");
  const tuples: unknown = JSON.parse(message);
  if (!Array.isArray(tuples)) throw new TypeError("Invalid change message.");
  const packs = tuples.map((tuple: unknown) => {
    if (
      !Array.isArray(tuple) ||
      tuple.length !== 2 ||
      typeof tuple[0] !== "string" ||
      typeof tuple[1] !== "string"
    ) {
      throw new TypeError("Invalid change message pack.");
    }
    return decodeRecordPackV1(tuple[0], fromBase64(tuple[1]));
  });
  const prepared = prepareRecordPacksV1(
    packs.flatMap(({ entries }) => entries),
  );
  if (encodeChangeMessageV1(prepared) !== message)
    throw new TypeError("Noncanonical change message partition.");
  return packs;
}

/** Separate, opt-in guarded layout. The cutoff is part of this version. */
export const ROOT_BYTES_LAYOUT_V1 = "step3-immutable-runs-root-bytes-v1";
/** Separate lineage storing all authored commands, including small edits, as native bytes. */
export const COMMAND_BYTES_LAYOUT_V1 = "step3-immutable-runs-command-bytes-v1";
/** Exact tag in the authored change. The native root operation carries the record bytes. */
export const ROOT_BYTES_TAG_V1 = "coedit:record-bytes:1";
const inlineBytes = 8192;
/** Whether this layout admits tagged root writes. */
export function supportsRecordBytesV1(layout: string): boolean {
  return layout === ROOT_BYTES_LAYOUT_V1 || layout === COMMAND_BYTES_LAYOUT_V1;
}

function storesCommandBytes(layout: string, size: number): boolean {
  return (
    layout === COMMAND_BYTES_LAYOUT_V1 ||
    (layout === ROOT_BYTES_LAYOUT_V1 && size > inlineBytes)
  );
}

const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

/**
 * Selects storage for an authored command before entering the native change.
 * Canonical pack messages contain only ASCII hex, base64 and JSON delimiters.
 */
export function commandStorageV1(
  layout: string,
  packs: readonly PreparedRecordPackV1[],
): {
  /** Inline canonical partition or the fixed native byte tag. */
  readonly message: string;
  /** Value for the semantic-root operation in the very same native change. */
  readonly marker: true | Uint8Array;
} {
  const message = encodeChangeMessageV1(packs);
  if (storesCommandBytes(layout, message.length))
    return {
      message: ROOT_BYTES_TAG_V1,
      marker: new TextEncoder().encode(message),
    };
  return { message, marker: true };
}

// Both inspectChange and decodeChange expose byte scalars as ordinary
// number arrays in the pinned binding, unlike the materialized Uint8Array.
// Check before conversion so invalid input cannot be truncated or wrapped.
function authoredBytes(change: A.DecodedChange): Uint8Array {
  const index = change.ops.findIndex(
    (op) =>
      op.obj === "_root" &&
      op.key === "semanticRoot" &&
      op.action === "makeMap",
  );
  if (index < 0) throw new TypeError("Missing native root for record bytes.");
  const id = `${change.startOp + index}@${change.actor}`;
  const children = change.ops.filter((op) => op.obj === id);
  const leaf = children[0];
  const value: unknown = leaf?.value;
  if (
    children.length !== 1 ||
    leaf?.action !== "set" ||
    leaf.pred.length !== 0 ||
    !Array.isArray(value) ||
    !value.every(
      (byte: unknown) =>
        typeof byte === "number" &&
        Number.isInteger(byte) &&
        byte >= 0 &&
        byte <= 255,
    )
  )
    throw new TypeError("Invalid native record byte scalar.");
  return Uint8Array.from(value);
}

/**
 * Recovers the exact command partition from its authored native change.
 * The current winning root may no longer contain any of those bytes.
 * Command validation separately binds the root key and every native write.
 */
export function decodeStoredPacksV1(
  change: A.DecodedChange,
  layout: string,
): readonly PreparedRecordPackV1[] {
  const tagged = change.message === ROOT_BYTES_TAG_V1;
  if (tagged && !supportsRecordBytesV1(layout))
    throw new TypeError("Record bytes require the native byte layout.");
  const message = tagged
    ? decoder.decode(authoredBytes(change))
    : change.message;
  const packs = decodeChangeMessageV1(message);
  const byteCommand = storesCommandBytes(layout, message?.length ?? 0);
  if (tagged || byteCommand) {
    // Genesis, capture and pure settlement keep their message encoding.
    const command = packs.some((pack) =>
      pack.entries.some(
        ({ record }) => record[3] === "manifest" && record[10][0] !== "genesis",
      ),
    );
    if (tagged !== (command && byteCommand))
      throw new TypeError("Noncanonical native record storage.");
  }
  return packs;
}

interface Location {
  readonly entry: CanonicalRecordEntry;
  readonly hash: string;
  readonly pack: number;
  readonly slot: number;
}

function inspect(doc: A.Doc<unknown>, hash: string): A.DecodedChange {
  const change = A.inspectChange(doc, hash);
  if (change === null || change.hash !== hash)
    throw new TypeError("Missing native change.");
  return change;
}

/** Maps exact UUIDs to their authenticated native change and pack slot. */
export class ChangeMessageRecordIndexV1 {
  /** Bind slot resolution to the document's verified storage discriminator. */
  public constructor(
    private readonly layout: string = CHANGE_MESSAGE_LAYOUT_V1,
  ) {}

  private readonly locations = new Map<string, Location>();

  /** Number of distinct indexed logical records. */
  public get size(): number {
    return this.locations.size;
  }

  /** Reads detached logical records for the cold checkpoint oracle. */
  public entries(): readonly CanonicalRecordEntry[] {
    return [...this.locations.values()].map(({ entry }) => entry);
  }

  /** Checks staged packs against the accepted UUID set before publication. */
  public prepare(
    entries: readonly CanonicalRecordEntry[],
  ): readonly PreparedRecordPackV1[] {
    const packs = prepareRecordPacksV1(entries);
    this.stage("", packs);
    return packs;
  }

  /** Adopts an exact native change and its checked packs after publication. */
  public adopt(hash: string, packs: readonly PreparedRecordPackV1[]): void {
    for (const [uuid, location] of this.stage(hash, packs))
      this.locations.set(uuid, location);
  }

  private stage(hash: string, packs: readonly PreparedRecordPackV1[]) {
    const additions = new Map<string, Location>();
    packs.forEach(({ entries }, pack) => {
      entries.forEach((entry, slot) => {
        const uuid = entry.record[2];
        const prior = additions.get(uuid) ?? this.locations.get(uuid);
        if (prior === undefined)
          additions.set(uuid, { entry, hash, pack, slot });
        else if (prior.entry.canonical !== entry.canonical)
          throw new TypeError("Conflicting immutable record UUID bodies.");
      });
    });
    return additions;
  }

  /** Resolves a Ref through its authored change, checking the physical slot. */
  public resolve(doc: A.Doc<unknown>, ref: RecordRef): CanonicalRecordEntry {
    const location = this.locations.get(ref[0]);
    if (location === undefined)
      throw new TypeError("Missing change-message Ref.");
    const packs = decodeStoredPacksV1(inspect(doc, location.hash), this.layout);
    const entry = packs[location.pack]?.entries[location.slot];
    if (entry === undefined)
      throw new TypeError("Missing change-message record slot.");
    matchRecordRefV1(ref, entry);
    return entry;
  }
}

/**
 * Reads the physical history in dependency order and rebuilds a detached index.
 *
 * @remarks This checkpoint validates layout and physical record identity.
 * Carrier activation must separately validate each command and its authorized native writes.
 */
export function auditChangeMessageRecordsV1(
  doc: A.Doc<{ layout: Record<string, unknown> }>,
): ChangeMessageRecordIndexV1 {
  const layoutId = A.getObjectId(doc.layout);
  if (
    typeof layoutId !== "string" ||
    Object.keys(doc.layout).length !== 1 ||
    doc.layout[CHANGE_MESSAGE_LAYOUT_V1] !== true ||
    Object.hasOwn(doc, "records")
  ) {
    throw new TypeError("Invalid change-message layout.");
  }

  const index = new ChangeMessageRecordIndexV1();
  const visited = new Set<string>();
  const pending = A.getHeads(doc).map((hash) => ({ hash, ready: false }));
  let bootstrapped = false;
  while (pending.length > 0) {
    const { hash, ready } = pending.pop()!;
    if (visited.has(hash)) continue;
    const change = inspect(doc, hash);
    if (!ready && change.deps.length > 0) {
      pending.push({ hash, ready: true });
      for (const dep of change.deps) {
        if (!visited.has(dep)) pending.push({ hash: dep, ready: false });
      }
      continue;
    }
    if (change.deps.length === 0) {
      if (bootstrapped)
        throw new TypeError("Multiple change-message bootstraps.");
      bootstrapped = true;
    }
    for (const op of change.ops) {
      if (
        (op.obj === "_root" && op.key === "records") ||
        (change.deps.length > 0 &&
          ((op.obj === "_root" && op.key === "layout") || op.obj === layoutId))
      ) {
        throw new TypeError("Change-message layout was rewritten.");
      }
    }
    index.adopt(hash, decodeChangeMessageV1(change.message));
    visited.add(hash);
  }
  if (!bootstrapped) throw new TypeError("Missing change-message bootstrap.");
  return index;
}
