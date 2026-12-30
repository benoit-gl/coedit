import * as Y from "yjs";

/** Size of the adjacent key messages observed in the Automerge command-byte control. */
export const yjsRecordFixtureBytes = 3993;

/** Native map primitives. The byte fixture exercises payload size only, without command semantics. */
export type YjsRecordLayout = "boolean" | "command-bytes";

/** One untimed, pinned-native transaction observation. */
export interface YjsRecordWorkObservation {
  /** Number of native client histories in the accepted document before the edit. */
  readonly retainedClients: number;
  /** Scalar records present before publication. */
  readonly priorRecords: number;
  /** Direct native client-store callback visits, excluding other vector traversals. */
  readonly clientStoreVisits: number;
  /** Bytes emitted by the public update listener during this one edit. */
  readonly updateBytes: number;
}

/** A single uninstrumented append, incremental exchange and full save/reload. */
export interface YjsRecordCost {
  /** Random native writer identity, whose encoded width can affect the byte counts. */
  readonly writerId: number;
  /** Bytes in the one local update event. */
  readonly updateBytes: number;
  /** Bytes requested from the peer to describe its prior state. */
  readonly peerVectorBytes: number;
  /** Bytes sent in response to that vector. */
  readonly incrementalBytes: number;
  /** Full update size before the append. */
  readonly stateBeforeBytes: number;
  /** Full update size after the append. */
  readonly stateAfterBytes: number;
  /** Change in full update size, independent of synchronization traffic. */
  readonly stateGrowthBytes: number;
  /** Wall time for the transaction including update delivery to the listener. */
  readonly appendMs: number;
  /** Wall time to encode the peer's state vector. */
  readonly peerVectorMs: number;
  /** Wall time to encode the writer's incremental update. */
  readonly incrementalEncodeMs: number;
  /** Wall time to integrate just the incremental update on the peer. */
  readonly peerApplyMs: number;
  /** Wall time to encode the full state for reopening. */
  readonly stateEncodeMs: number;
  /** Wall time to create a fresh document, open the map and apply the full state. */
  readonly reopenMs: number;
}

interface Fixture {
  readonly writer: Y.Doc;
  readonly append: () => void;
  readonly update: () => Uint8Array;
  readonly verify: (doc: Y.Doc) => void;
}

function commandBytes(record: number): Uint8Array {
  const value = new Uint8Array(yjsRecordFixtureBytes).fill(record);
  // Retain a distinct body even when the fill byte wraps.
  new DataView(value.buffer).setFloat64(0, record);
  return value;
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

function withFixture<Result>(
  retainedClients: number,
  priorRecords: number,
  layout: YjsRecordLayout,
  exercise: (fixture: Fixture) => Result,
): Result {
  if (
    !Number.isSafeInteger(retainedClients) ||
    retainedClients < 1 ||
    !Number.isSafeInteger(priorRecords) ||
    priorRecords < retainedClients
  )
    throw new TypeError(
      "Record-work dimensions must be positive safe integers with records >= clients.",
    );
  if (layout !== "boolean" && layout !== "command-bytes")
    throw new TypeError("Unknown Yjs record layout.");
  const writer = new Y.Doc();
  try {
    const fixture =
      layout === "boolean"
        ? seed(writer, retainedClients, priorRecords, () => true)
        : seed(writer, retainedClients, priorRecords, commandBytes);
    const result = exercise(fixture);
    fixture.verify(writer);
    return result;
  } finally {
    writer.destroy();
  }
}

function seed<T extends boolean | Uint8Array>(
  writer: Y.Doc,
  retainedClients: number,
  priorRecords: number,
  value: (record: number) => T,
): Fixture {
  const records = writer.getMap<T>("records");
  for (let client = 0; client < retainedClients; client++) {
    const author = client === 0 ? writer : new Y.Doc();
    try {
      const authored = author.getMap<T>("records");
      author.transact(() => {
        for (let i = client; i < priorRecords; i += retainedClients)
          authored.set(`record:${i}`, value(i));
      });
      if (author !== writer)
        Y.applyUpdate(writer, Y.encodeStateAsUpdate(author));
    } finally {
      if (author !== writer) author.destroy();
    }
  }
  const frontier = Y.decodeStateVector(Y.encodeStateVector(writer));
  const priorClock = frontier.get(writer.clientID);
  if (
    records.size !== priorRecords ||
    frontier.size !== retainedClients ||
    priorClock === undefined
  )
    throw new Error("Native client collision or record setup mismatch.");
  frontier.set(writer.clientID, priorClock + 1);

  const next = value(priorRecords);
  const updates: Uint8Array[] = [];
  writer.on("update", (update: Uint8Array) => updates.push(update));
  function verify(doc: Y.Doc): void {
    const actualFrontier = Y.decodeStateVector(Y.encodeStateVector(doc));
    if (actualFrontier.size !== frontier.size)
      throw new Error("Unexpected client count after append.");
    for (const [id, clock] of frontier)
      if (actualFrontier.get(id) !== clock)
        throw new Error("Unexpected native frontier after append.");
    const map = doc.getMap<T>("records");
    if (map.size !== priorRecords + 1)
      throw new Error("Wrong record count after append.");
    for (let i = 0; i <= priorRecords; i++) {
      const key = i === priorRecords ? "observed-key" : `record:${i}`;
      const actual = map.get(key);
      const expected = value(i);
      if (
        expected instanceof Uint8Array
          ? !(actual instanceof Uint8Array && sameBytes(actual, expected))
          : actual !== expected
      )
        throw new Error(`Incorrect record at ${key}.`);
    }
  }
  return {
    writer,
    append: () => writer.transact(() => records.set("observed-key", next)),
    update() {
      const [update] = updates;
      if (updates.length !== 1 || !update?.length)
        throw new Error("Expected exactly one nonempty append update.");
      return update;
    },
    verify,
  };
}

/**
 * Counts direct visits during a single append with a public update listener.
 *
 * @remarks
 * This invasive Yjs 13.6.32 diagnostic temporarily wraps only the writer's native
 * client-map iterator. Setup, exact material checks and reopening are outside the
 * observation. Other native state-vector traversal, allocation and engine work
 * are omitted. The default preserves the original scalar control.
 */
export function observeYjsRecordWork(
  retainedClients: number,
  priorRecords: number,
  layout: YjsRecordLayout = "boolean",
): YjsRecordWorkObservation {
  return withFixture(
    retainedClients,
    priorRecords,
    layout,
    ({ writer, append, update, verify }) => {
      const clients = writer.store.clients;
      const original = Object.getOwnPropertyDescriptor(clients, "forEach");
      const iterate = clients.forEach.bind(clients);
      let clientStoreVisits = 0;
      Object.defineProperty(clients, "forEach", {
        configurable: true,
        value: (
          callback: (value: unknown, key: number, map: unknown) => void,
          thisArg?: unknown,
        ): void => {
          iterate((value, key, map) => {
            clientStoreVisits++;
            callback.call(thisArg, value, key, map);
          });
        },
      });
      try {
        append();
      } finally {
        if (original) Object.defineProperty(clients, "forEach", original);
        else Reflect.deleteProperty(clients, "forEach");
      }
      const reopened = new Y.Doc();
      try {
        Y.applyUpdate(reopened, Y.encodeStateAsUpdate(writer));
        verify(reopened);
      } finally {
        reopened.destroy();
      }
      return {
        retainedClients,
        priorRecords,
        clientStoreVisits,
        updateBytes: update().length,
      };
    },
  );
}

/**
 * Measures only public operations on fresh documents, without native counters.
 *
 * @remarks
 * One already active writer appends a prepared value with the listener attached.
 * The peer starts at the pre-append frontier. Verify its differential update
 * against the listener and check every writer, peer and reopened record after timing.
 * Each retained client must have at least one prior record.
 */
export function measureYjsRecordCost(
  retainedClients: number,
  priorRecords: number,
  layout: YjsRecordLayout,
): YjsRecordCost {
  return withFixture(
    retainedClients,
    priorRecords,
    layout,
    ({ writer, append, update, verify }) => {
      const before = Y.encodeStateAsUpdate(writer);
      const peer = new Y.Doc();
      try {
        peer.getMap("records");
        Y.applyUpdate(peer, before);
        const start = performance.now();
        append();
        const appended = performance.now();
        const peerVector = Y.encodeStateVector(peer);
        const requested = performance.now();
        const incremental = Y.encodeStateAsUpdate(writer, peerVector);
        const encoded = performance.now();
        Y.applyUpdate(peer, incremental);
        const applied = performance.now();
        const state = Y.encodeStateAsUpdate(writer);
        const saved = performance.now();
        const reopened = new Y.Doc();
        try {
          reopened.getMap("records");
          Y.applyUpdate(reopened, state);
          const loaded = performance.now();
          const emitted = update();
          if (!sameBytes(emitted, incremental))
            throw new Error(
              "Incremental update differs from the listener update.",
            );
          verify(peer);
          verify(reopened);
          return {
            writerId: writer.clientID,
            updateBytes: emitted.length,
            peerVectorBytes: peerVector.length,
            incrementalBytes: incremental.length,
            stateBeforeBytes: before.length,
            stateAfterBytes: state.length,
            stateGrowthBytes: state.length - before.length,
            appendMs: appended - start,
            peerVectorMs: requested - appended,
            incrementalEncodeMs: encoded - requested,
            peerApplyMs: applied - encoded,
            stateEncodeMs: saved - applied,
            reopenMs: loaded - saved,
          };
        } finally {
          reopened.destroy();
        }
      } finally {
        peer.destroy();
      }
    },
  );
}
