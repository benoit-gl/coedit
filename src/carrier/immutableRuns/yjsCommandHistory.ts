import { digest } from "lib0/hash/sha256";
import {
  decodeChangeMessageV1,
  encodeChangeMessageV1,
} from "./changeMessageRecords.js";
import { prepareRecordPacksV1 } from "./packedRecordStore.js";
import {
  commitRecordV1,
  type CanonicalRecordEntry,
  type RecordRef,
} from "./record.js";
import { encodeRefValue } from "./warmView.js";

const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

function hex(bytes: Uint8Array): string {
  return Array.from(digest(bytes), (b) => b.toString(16).padStart(2, "0")).join(
    "",
  );
}

/** Native value and its content-addressed key. One value owns the complete command. */
export function packYjsCommand(entries: readonly CanonicalRecordEntry[]): {
  /** Identical record IDs with different bodies must survive native map merging. */
  key: string;
  /** Same canonical partition as the Automerge all-command layout. */
  bytes: Uint8Array;
} {
  const bytes = encoder.encode(
    encodeChangeMessageV1(prepareRecordPacksV1(entries)),
  );
  return { key: hex(bytes), bytes };
}

// Only an edit observing multiple tips needs a stored join. Merely receiving a
// concurrent edit never authors a Yjs update. Peers derive the same root.
/** Derive the same virtual root on every replica observing these maximal commands. */
export function joinOf(tips: readonly RecordRef[]): CanonicalRecordEntry {
  const sorted = [...tips].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const h = hex(
    encoder.encode(JSON.stringify(["yjs-command-join-v1", sorted])),
  );
  const id = [
    h.slice(0, 8),
    h.slice(8, 12),
    "4" + h.slice(13, 16),
    "8" + h.slice(17, 20),
    h.slice(20, 32),
  ].join("-");
  return commitRecordV1([
    "coedit-step3-record",
    1,
    id,
    "join",
    ["document"],
    null,
    null,
    null,
    null,
    null,
    [sorted],
  ]);
}

/** A complete stored command with a possibly folded causal join. */
export interface YjsCommandPacket {
  /** Authored root. */
  readonly manifest: CanonicalRecordEntry;
  /** Members including the root and excluding the join. */
  readonly entries: readonly CanonicalRecordEntry[];
  /** Immediate observed commands, bypassing the derived join. */
  readonly parents: readonly RecordRef[];
  /** Canonical witness for a multi-root base. */
  readonly join: CanonicalRecordEntry | undefined;
}

/** Verify the byte partition and identify exactly one command before inspecting dependencies. */
export function unpackYjsCommand(
  key: string,
  bytes: Uint8Array,
): YjsCommandPacket {
  if (hex(bytes) !== key)
    throw new TypeError("Yjs command commitment mismatch.");
  const records = decodeChangeMessageV1(decoder.decode(bytes)).flatMap(
    (p) => p.entries,
  );
  const entries = records.filter((e) => e.record[3] !== "join");
  const joins = records.filter((e) => e.record[3] === "join");
  const roots = entries.filter((e) => e.record[3] === "manifest");
  const manifest = roots[0];
  if (!manifest || roots.length !== 1 || joins.length > 1)
    throw new TypeError("Expected a single immutable command.");
  const body = manifest.record[10];
  const join = joins[0];
  if (body[0] === "genesis" && body.length === 4 && records.length === 1)
    return { manifest, entries, parents: [], join };
  if ((body[0] !== "apply" && body[0] !== "restore") || body.length !== 8)
    throw new TypeError("Unsupported Yjs command.");
  if (!join) return { manifest, entries, parents: [body[1]], join };
  const parents = join.record[10][0] as readonly RecordRef[];
  if (
    parents.length < 2 ||
    joinOf(parents).canonical !== join.canonical ||
    encodeRefValue(body[1]) !== encodeRefValue(join.ref)
  )
    throw new TypeError("Invalid folded join.");
  return { manifest, entries, parents, join };
}

/** Replay an unordered Y.Map in dependency order. Optionally select only a captured causal closure. */
export function orderYjsCommands(
  packets: readonly YjsCommandPacket[],
  tips?: readonly RecordRef[],
): YjsCommandPacket[] {
  const byRef = new Map(
    packets.map((p) => [encodeRefValue(p.manifest.ref), p]),
  );
  if (byRef.size !== packets.length)
    throw new TypeError("Repeated command root.");
  const stack = tips ? [...tips] : packets.map((p) => p.manifest.ref);
  const visited = new Set<YjsCommandPacket>();
  const ordered: YjsCommandPacket[] = [];
  const pending = new Set<YjsCommandPacket>();
  while (stack.length) {
    const ref = stack[stack.length - 1]!;
    const p = byRef.get(encodeRefValue(ref));
    if (!p) throw new TypeError("Missing Yjs command dependency.");
    if (visited.has(p)) {
      stack.pop();
      continue;
    }
    const next = p.parents.filter((parent) => {
      const dependency = byRef.get(encodeRefValue(parent));
      if (!dependency || pending.has(dependency))
        throw new TypeError("Missing or cyclic command dependency.");
      return !visited.has(dependency);
    });
    if (next.length) {
      pending.add(p);
      stack.push(...next);
    } else {
      pending.delete(p);
      visited.add(p);
      ordered.push(p);
      stack.pop();
    }
  }
  if (ordered.filter((p) => !p.parents.length).length !== 1)
    throw new TypeError("Expected one genesis.");
  return ordered;
}

interface Node {
  readonly ref: RecordRef;
  readonly chain: number;
  readonly position: number;
  readonly seen: ReadonlyMap<number, number>;
}

/**
 * Local causal index for the ordinary-edit probe. Extend an existing chain
 * while edits are linear, even across changes of native writer. Only a fork
 * needs another chain. The vectors track prefixes of these chains so the
 * projection can visit just the facts missing at the author's base.
 */
export class YjsCommandHistory {
  readonly #nodes = new Map<string, Node>();
  readonly #tips = new Set<Node>();
  readonly #chains: RecordRef[][] = [];
  #join: CanonicalRecordEntry | undefined;

  public constructor(genesis: RecordRef) {
    const first = {
      ref: genesis,
      chain: 0,
      position: 1,
      seen: new Map([[0, 1]]),
    };
    this.#nodes.set(encodeRefValue(genesis), first);
    this.#tips.add(first);
    this.#chains.push([genesis]);
  }

  /** Snapshot the maximal commands for capture or authoring. */
  public tips(): RecordRef[] {
    return [...this.#tips].map((n) => n.ref);
  }

  /** Virtual root to fold into the next local append. */
  public get join(): CanonicalRecordEntry | undefined {
    return this.#join;
  }

  /** Resolve the exact authored base and prepare the next local frontier without mutation. */
  public prepare(
    ref: RecordRef,
    parents: readonly RecordRef[],
  ): {
    /** Accepted commands outside the author's base. */
    concurrent: RecordRef[];
    /** Install the new frontier only after native success and return its root. */
    commit: () => RecordRef;
  } {
    const dependencies = parents.map((p) => {
      const node = this.#nodes.get(encodeRefValue(p));
      if (!node) throw new TypeError("Missing Yjs command dependency.");
      return node;
    });
    if (!dependencies.length)
      throw new TypeError("Cannot append another genesis.");
    const seen = new Map<number, number>();
    for (const node of dependencies) {
      if (
        dependencies.some(
          (other) =>
            other !== node &&
            (other.seen.get(node.chain) ?? 0) >= node.position,
        )
      )
        throw new TypeError("Redundant join input.");
      for (const [id, end] of node.seen)
        seen.set(id, Math.max(end, seen.get(id) ?? 0));
    }
    const concurrent: RecordRef[] = [];
    for (const [id, chain] of this.#chains.entries())
      for (let i = seen.get(id) ?? 0; i < chain.length; i++)
        concurrent.push(chain[i]!);
    const chain =
      dependencies.find((n) => this.#tips.has(n))?.chain ?? this.#chains.length;
    const position = (this.#chains[chain]?.length ?? 0) + 1;
    seen.set(chain, position);
    const node = { ref, chain, position, seen };
    const next = new Set(this.#tips);
    for (const dep of dependencies) next.delete(dep);
    next.add(node);
    const join =
      next.size > 1 ? joinOf([...next].map((n) => n.ref)) : undefined;
    return {
      concurrent,
      commit: () => {
        (this.#chains[chain] ??= []).push(ref);
        this.#nodes.set(encodeRefValue(ref), node);
        for (const dep of dependencies) this.#tips.delete(dep);
        this.#tips.add(node);
        this.#join = join;
        return join?.ref ?? ref;
      },
    };
  }
}
