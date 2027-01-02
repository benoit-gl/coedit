import { equalFlat } from "lib0/array";
import * as Y from "yjs";

const ROOT = "commands";
const EMPTY_VECTOR = Y.encodeStateVector(new Map());

interface Entry {
  readonly id: Y.ID;
  readonly key: string;
  readonly value: Uint8Array;
}

interface Native {
  readonly doc: Y.Doc;
  readonly commands: Y.Map<Uint8Array>;
  readonly ids: Map<string, Y.ID>;
  readonly clocks: Map<number, number>;
}

interface Chunk {
  readonly bytes: Uint8Array;
  readonly previous: Chunk | undefined;
  readonly totalBytes: number;
  readonly count: number;
}

function owned(bytes: Uint8Array): Uint8Array {
  // Constructing from an ArrayBuffer would create a view instead of a copy.
  if (!(bytes instanceof Uint8Array))
    throw new TypeError("Expected Yjs bytes.");
  return new Uint8Array(bytes);
}

function checkKey(key: string): void {
  // The Yjs key codec would silently replace a lone surrogate.
  if (typeof key !== "string" || !key || /[\ud800-\udfff]/u.test(key))
    throw new TypeError("Invalid Yjs command key.");
}

function decode(bytes: Uint8Array): Entry[] {
  const { structs, ds } = Y.decodeUpdate(bytes);
  if (ds.clients.size) throw new TypeError("Yjs command deletion.");
  return structs.map((item) => {
    // The pinned decoder represents an unintegrated root parent by its name.
    const parent: unknown = item instanceof Y.Item ? item.parent : null;
    if (
      !(item instanceof Y.Item) ||
      !(item.content instanceof Y.ContentBinary) ||
      parent !== ROOT ||
      item.parentSub === null ||
      item.origin !== null ||
      item.rightOrigin !== null ||
      !Number.isSafeInteger(item.id.client) ||
      !Number.isSafeInteger(item.id.clock + 1)
    )
      throw new TypeError("Expected an independent Yjs command map entry.");
    checkKey(item.parentSub);
    return { id: item.id, key: item.parentSub, value: item.content.content };
  });
}

function single(bytes: Uint8Array): Entry {
  const entries = decode(bytes);
  // decodeUpdate alone accepts trailing bytes and noncanonical encodings.
  if (
    entries.length !== 1 ||
    !equalFlat(bytes, Y.diffUpdate(bytes, EMPTY_VECTOR))
  )
    throw new TypeError("Expected one complete Yjs command update.");
  return entries[0]!;
}

function checkNext(native: Native, { id, key }: Entry): void {
  if (native.ids.has(key)) throw new TypeError("Yjs command key reuse.");
  const next = native.clocks.get(id.client) ?? 0;
  if (id.clock < next) throw new TypeError("Yjs command identity reuse.");
  if (id.clock > next)
    throw new RangeError("Missing earlier Yjs command update.");
}

function remember(native: Native, { id, key }: Entry): void {
  native.ids.set(key, id);
  native.clocks.set(id.client, id.clock + 1);
}

function contains(native: Native, { id, key, value }: Entry): boolean {
  const previous = native.ids.get(key);
  return (
    previous !== undefined &&
    Y.compareIDs(previous, id) &&
    equalFlat(native.commands.get(key)!, value)
  );
}

function fresh(retired?: number): Native {
  const doc = new Y.Doc({ gc: true });
  if (doc.clientID === retired) throw new Error("Yjs writer was not renewed.");
  return {
    doc,
    commands: doc.getMap(ROOT),
    ids: new Map(),
    clocks: new Map(),
  };
}

function restore(native: Native, snapshot: Uint8Array): void {
  // Check all native identities before Yjs can hide concurrent map writes
  // or silently hold back a suffix with a missing predecessor.
  for (const entry of decode(snapshot)) {
    checkNext(native, entry);
    remember(native, entry);
  }
  if (native.clocks.has(native.doc.clientID))
    throw new Error("Yjs writer collision.");
  Y.applyUpdate(native.doc, snapshot);
  if (
    native.ids.size !== native.commands.size ||
    !equalFlat(snapshot, Y.encodeStateAsUpdate(native.doc))
  )
    throw new TypeError("Incomplete or noncanonical Yjs command snapshot.");
}

/**
 * Private, GC-enabled Yjs storage for the Step 3 command-byte experiment.
 * Each native ID and key bind one immutable byte value. The enclosing adapter
 * owns command semantics, including key derivation and causal validation.
 *
 * @remarks
 * All callbacks are synchronous, internal staging or adoption operations.
 * The adapter must gate its own reads here and rebuild its indexes during
 * recovery. No observer, document, value or accepted update escapes by alias.
 * The recovery journal is in memory only.
 */
export class YjsByteStore {
  #native: Native | { retired: number } = fresh();
  #pending = false;
  #baseline: Uint8Array | undefined;
  #journal: Chunk | undefined;
  #last: Uint8Array | undefined;
  #failWrite = false;

  /** Opens a complete native snapshot as a trusted baseline after structural validation. */
  public static load(bytes: Uint8Array): YjsByteStore {
    const store = new YjsByteStore();
    store.#baseline = owned(bytes);
    restore(store.#ready(), store.#baseline);
    return store;
  }

  #ready(): Native {
    if (this.#pending) throw new Error("Pending Yjs publication.");
    if ("retired" in this.#native) throw new Error("Quarantined Yjs document.");
    return this.#native;
  }

  /** Refuses every access during publication or before explicit recovery after failure. */
  public assertReady(): void {
    this.#ready();
  }

  /** Returns detached values for cold replay, in unspecified native enumeration order. */
  public entries(): readonly (readonly [string, Uint8Array])[] {
    return Array.from(this.#ready().commands, ([key, value]) => [
      key,
      value.slice(),
    ]);
  }

  /**
   * Stage complete state on a new writer for bulk reconciliation. Reject
   * equivocation before native update union can hide a different value with
   * the same clock or map key. No mutation of the accepted replica.
   */
  public merged(bytes: Uint8Array): YjsByteStore {
    const native = this.#ready();
    const peer = YjsByteStore.load(bytes);
    const incoming = peer.encode();
    for (const entry of decode(incoming)) {
      if (contains(native, entry)) continue;
      if (
        native.ids.has(entry.key) ||
        entry.id.clock < (native.clocks.get(entry.id.client) ?? 0)
      )
        throw new TypeError("Conflicting Yjs command identity.");
    }
    return YjsByteStore.load(Y.mergeUpdates([this.encode(), incoming]));
  }

  /** Returns a complete native snapshot independent of the recovery journal. */
  public encode(): Uint8Array {
    return Y.encodeStateAsUpdate(this.#ready().doc);
  }

  /** Returns the numeric writer as a lexically sortable decimal string for measurement. */
  public writerId(): string {
    return String(this.#ready().doc.clientID).padStart(10, "0");
  }

  /** Returns a detached last accepted local update. Throws when none was authored here. */
  public lastUpdate(): Uint8Array {
    this.assertReady();
    if (!this.#last) throw new Error("No accepted local Yjs update.");
    return this.#last.slice();
  }

  /** Tests a single well-formed update for exact native ID, key and byte equality. */
  public hasUpdate(bytes: Uint8Array): boolean {
    return contains(this.#ready(), single(owned(bytes)));
  }

  /** Appends an owned copy, then adopts the prepared index under the publication gate. */
  public append(key: string, value: Uint8Array, adopt: () => void): void {
    const native = this.#ready();
    checkKey(key);
    const client = native.doc.clientID;
    const id = Y.createID(client, native.clocks.get(client) ?? 0);
    const entry = { id, key, value: owned(value) };
    checkNext(native, entry);
    this.#publish(native, entry, undefined, () => adopt);
  }

  /**
   * Integrates one native append after private semantic preparation. Returns
   * false only for an exact duplicate. Missing predecessors must be retried.
   * Preparation can reject without changing state or invalidating the writer.
   * If projection declines, the optional reconciler checks an isolated union
   * before the same append is published on the original writer.
   */
  public receive(
    bytes: Uint8Array,
    prepare: (key: string, value: Uint8Array) => (() => void) | undefined,
    reconcile?: (preview: YjsByteStore) => () => void,
  ): boolean {
    const native = this.#ready();
    const update = owned(bytes);
    const entry = single(update);
    if (contains(native, entry)) return false;
    checkNext(native, entry);
    if (entry.id.client === native.doc.clientID)
      throw new TypeError("Incoming update uses the active Yjs writer.");
    this.#publish(native, entry, update, () => {
      const install = prepare(entry.key, entry.value.slice());
      if (install) return install;
      if (!reconcile) throw new TypeError("Unsupported Yjs update.");
      // The single append already passed native key, writer and clock
      // checks. Decode against its dependencies, never as a standalone file.
      const union = Y.mergeUpdates([Y.encodeStateAsUpdate(native.doc), update]);
      return reconcile(YjsByteStore.load(union));
    });
    return true;
  }

  #write(
    { doc, commands }: Native,
    entry: Entry,
    incoming: Uint8Array | undefined,
  ): Uint8Array {
    const chunks: Uint8Array[] = [];
    const collect = (bytes: Uint8Array) => {
      chunks.push(bytes);
    };
    doc.on("update", collect);
    try {
      if (incoming) Y.applyUpdate(doc, incoming);
      else
        doc.transact(() => {
          commands.set(entry.key, entry.value);
          if (this.#failWrite) {
            this.#failWrite = false;
            throw new Error("Injected Yjs transaction failure.");
          }
        });
    } finally {
      doc.off("update", collect);
    }
    const bytes = chunks[0];
    if (
      !bytes ||
      chunks.length !== 1 ||
      (incoming && !equalFlat(incoming, bytes))
    )
      throw new Error("Unexpected Yjs publication.");
    return bytes;
  }

  #publish(
    native: Native,
    entry: Entry,
    incoming: Uint8Array | undefined,
    prepare: () => () => void,
  ): void {
    this.#pending = true;
    try {
      const adopt = prepare();
      try {
        const bytes = this.#write(native, entry, incoming);
        remember(native, entry);
        if (!contains(native, entry))
          throw new Error("Missing Yjs command after publication.");
        const chunk: Chunk = {
          bytes,
          previous: this.#journal,
          totalBytes: bytes.length + (this.#journal?.totalBytes ?? 0),
          count: 1 + (this.#journal?.count ?? 0),
        };
        adopt();
        this.#journal = chunk;
        if (!incoming) this.#last = bytes;
      } catch (error) {
        // Yjs cleanup can emit an update even when the callback throws.
        // Retire the entire document, including its disposable identity index.
        this.#native = { retired: native.doc.clientID };
        throw error;
      }
    } finally {
      this.#pending = false;
    }
  }

  /** Reports retained client and entry counts and journal allocations and payload bytes. */
  public storageStats(): Record<string, number> {
    const native = this.#ready();
    return {
      clients: native.clocks.size,
      entries: native.ids.size,
      baselineBytes: this.#baseline?.byteLength ?? 0,
      journalBytes: this.#journal?.totalBytes ?? 0,
      journalChunks: this.#journal?.count ?? 0,
    };
  }

  /** Injects a throw after the next local map write, inside its native transaction. */
  public failNextWriteForTest(): void {
    this.assertReady();
    this.#failWrite = true;
  }

  /** Reopens accepted state under a fresh writer and resets the baseline for explicit fixture setup. */
  public rotateWriter(): void {
    const retired = this.#ready().doc.clientID;
    const baseline = this.encode();
    const next = fresh(retired);
    restore(next, baseline);
    this.#native = next;
    this.#baseline = baseline;
    this.#journal = undefined;
    this.#last = undefined;
  }

  /**
   * Rebuilds a quarantined document with a fresh writer. Replays only accepted
   * chunks in commit order, checking every result before reopening access.
   * A failed replay leaves the store quarantined. The adapter must finish
   * rebuilding its private indexes before allowing public reads or edits.
   */
  public recover(): void {
    if (this.#pending || !("retired" in this.#native))
      throw new Error("Recovery requires a quarantined Yjs document.");
    const recovered = fresh(this.#native.retired);
    if (this.#baseline) restore(recovered, this.#baseline);
    const chunks: Uint8Array[] = [];
    for (let link = this.#journal; link; link = link.previous)
      chunks.push(link.bytes);
    for (const bytes of chunks.reverse()) {
      const entry = single(bytes);
      checkNext(recovered, entry);
      if (entry.id.client === recovered.doc.clientID)
        throw new Error("Yjs recovery writer collision.");
      Y.applyUpdate(recovered.doc, bytes);
      remember(recovered, entry);
      if (!contains(recovered, entry))
        throw new Error("Failed to recover Yjs command.");
    }
    this.#native = recovered;
  }
}
