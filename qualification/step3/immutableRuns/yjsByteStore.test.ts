import { describe, expect, it, vi } from "vitest";
import * as Y from "yjs";
import { YjsByteStore } from "./yjsByteStore.js";

const adopt = () => {};
const prepare = () => adopt;
const value = Uint8Array.of(0, 1, 255);

function nativeAppend(client: number, key: string, bytes = value): Uint8Array {
  const doc = new Y.Doc();
  doc.clientID = client;
  doc.getMap("commands").set(key, bytes);
  return Y.encodeStateAsUpdate(doc);
}

function expectClosed(store: YjsByteStore, message: RegExp): void {
  for (const operation of [
    () => store.assertReady(),
    () => store.encode(),
    () => store.entries(),
    () => store.writerId(),
    () => store.lastUpdate(),
    () => store.hasUpdate(value),
    () => store.storageStats(),
    () => store.rotateWriter(),
    () => store.append("nested", value, adopt),
    () => store.receive(value, prepare),
    () => store.failNextWriteForTest(),
  ])
    expect(operation).toThrow(message);
}

describe("Yjs command-byte publication", () => {
  it("owns values and update chunks across caller, staged and cold replay buffers", () => {
    const author = new YjsByteStore();
    const input = Uint8Array.of(42, ...value, 42).subarray(1, 4);
    author.append("one", input, () => {
      input.fill(0);
      expectClosed(author, /Pending/);
      expect(() => author.recover()).toThrow();
    });
    const accepted = author.lastUpdate();
    const update = author.lastUpdate();
    author.entries()[0]![1].fill(0);
    author.encode().fill(0);
    expect(author.entries()).toEqual([["one", value]]);
    expect(author.encode()).toEqual(accepted);
    const peer = new YjsByteStore();
    expect(
      peer.receive(update, (key, bytes) => {
        expectClosed(peer, /Pending/);
        expect(key).toBe("one");
        expect(bytes).toEqual(value);
        update.fill(0);
        bytes.fill(0);
        return () => expectClosed(peer, /Pending/);
      }),
    ).toBe(true);
    expect(author.lastUpdate()).toEqual(accepted);
    expect(peer.encode()).toEqual(accepted);
    expect(() => peer.lastUpdate()).toThrow(/No accepted/);
    const snapshot = peer.encode();
    const reopened = YjsByteStore.load(snapshot);
    snapshot.fill(0);
    expect(reopened.entries()).toEqual([["one", value]]);
    expect(reopened.encode()).toEqual(accepted);
    expect(reopened.hasUpdate(accepted)).toBe(true);
    expect(reopened.storageStats()).toEqual({
      entries: 1,
      clients: 1,
      baselineBytes: accepted.length,
      journalBytes: 0,
      journalChunks: 0,
    });
  });

  it("rejects gaps without pending integration and retries after the predecessor arrives", () => {
    const left = new YjsByteStore();
    const right = new YjsByteStore();
    const writer = right.writerId();
    left.append("first", value, adopt);
    const first = left.lastUpdate();
    left.append("second", value, adopt);
    const second = left.lastUpdate();
    right.append("other", value, adopt);
    const concurrent = right.lastUpdate();
    const before = right.encode();
    const stage = vi.fn(prepare);
    expect(() => right.receive(second, stage)).toThrow(/Missing earlier/);
    expect(() => YjsByteStore.load(second)).toThrow(/Missing earlier/);
    expect(stage).not.toHaveBeenCalled();
    expect(right.encode()).toEqual(before);
    expect(right.receive(first, stage)).toBe(true);
    expect(right.hasUpdate(second)).toBe(false);
    expect(right.receive(second, stage)).toBe(true);
    expect(right.receive(first, stage)).toBe(false);
    expect(stage).toHaveBeenCalledTimes(2);
    expect(right.writerId()).toBe(writer);
    expect(right.lastUpdate()).toEqual(concurrent);
    expect(left.receive(concurrent, prepare)).toBe(true);
    expect(left.receive(first, prepare)).toBe(false);
    expect(left.encode()).toEqual(right.encode());
    const reopened = YjsByteStore.load(left.encode());
    expect(reopened.receive(second, stage)).toBe(false);
    expect(stage).toHaveBeenCalledTimes(2);
    expect(right.storageStats()).toMatchObject({
      entries: 3,
      clients: 2,
      journalChunks: 3,
      journalBytes: first.length + second.length + concurrent.length,
    });
  });

  it("binds the native ID to both the key and bytes, including after reopen", () => {
    const live = new YjsByteStore();
    live.append("one", value, adopt);
    const first = live.lastUpdate();
    const writer = Number(live.writerId());
    const other = writer === 1 ? 2 : 1;
    for (const store of [live, YjsByteStore.load(live.encode())]) {
      const stage = vi.fn(prepare);
      const before = store.encode();
      for (const conflict of [
        nativeAppend(writer, "two"),
        nativeAppend(writer, "one", Uint8Array.of(2)),
        nativeAppend(other, "one"),
        nativeAppend(other, "one", Uint8Array.of(2)),
        nativeAppend(Number(store.writerId()), "unseen"),
      ]) {
        expect(store.hasUpdate(conflict)).toBe(false);
        expect(() => store.receive(conflict, stage)).toThrow(/reuse|active/);
      }
      expect(stage).not.toHaveBeenCalled();
      expect(() => store.append("one", value, adopt)).toThrow(/reuse/);
      expect(() => store.append("\ud800", value, adopt)).toThrow(/key/);
      expect(store.encode()).toEqual(before);
      expect(store.hasUpdate(first)).toBe(true);
    }
    // Forge two client sections with one native ID. Applying or merging
    // first could silently discard one of the two different keys.
    const otherKey = nativeAppend(writer, "other");
    const reused = Uint8Array.of(
      2,
      ...first.slice(1, -1),
      ...otherKey.slice(1),
    );
    expect(() => YjsByteStore.load(reused)).toThrow(/identity reuse/);
  });

  it("rejects hidden conflicts, tombstones, non-map content and malformed frames before preparation", () => {
    const store = new YjsByteStore();
    store.append("one", value, adopt);
    const original = store.encode();
    const rogue = new Y.Doc({ gc: true });
    const map = rogue.getMap("commands");
    Y.applyUpdate(rogue, original);
    const invalid: Uint8Array[] = [];
    rogue.on("update", (bytes: Uint8Array) => invalid.push(bytes));
    map.set("one", value);
    invalid.push(Y.encodeStateAsUpdate(rogue));
    map.delete("one");
    invalid.push(Y.encodeStateAsUpdate(rogue));
    const scalar = new Y.Doc();
    scalar.getMap("commands").set("scalar", true);
    const sequence = new Y.Doc();
    sequence.getArray("commands").push([value]);
    const foreign = new Y.Doc();
    foreign.getMap("other").set("wrong", value);
    const peer = nativeAppend(1, "same-key");
    const conflict = nativeAppend(2, "same-key", Uint8Array.of(3));
    const concurrent = Y.mergeUpdates([peer, conflict]);
    expect(() => YjsByteStore.load(concurrent)).toThrow(/key reuse/);
    const hidden = new Y.Doc({ gc: true });
    Y.applyUpdate(hidden, concurrent);
    expect(hidden.getMap("commands").size).toBe(1);
    invalid.push(
      Y.encodeStateAsUpdate(scalar),
      Y.encodeStateAsUpdate(sequence),
      Y.encodeStateAsUpdate(foreign),
      nativeAppend(Number.MAX_SAFE_INTEGER + 1, "unsafe"),
      concurrent,
      Y.encodeStateAsUpdate(hidden),
      original.slice(0, -1),
      Uint8Array.of(...original, 0),
      Uint8Array.of(129, 0, ...original.slice(1)),
    );
    const stage = vi.fn(prepare);
    for (const bytes of invalid) {
      expect(() => store.receive(bytes, stage)).toThrow();
      expect(() => YjsByteStore.load(bytes)).toThrow();
    }
    const pair = Y.mergeUpdates([peer, nativeAppend(2, "independent")]);
    expect(YjsByteStore.load(pair).entries()).toHaveLength(2);
    expect(() => store.receive(pair, stage)).toThrow(/one complete/);
    expect(stage).not.toHaveBeenCalled();
    expect(store.encode()).toEqual(original);
  });

  it("keeps a failed recovery quarantined and replays the same journal on retry", () => {
    const store = new YjsByteStore();
    store.append("one", value, adopt);
    const before = store.encode();
    store.failNextWriteForTest();
    expect(() => store.append("two", value, adopt)).toThrow(/Injected/);
    const read = vi.spyOn(Y.Map.prototype, "get").mockImplementationOnce(() => {
      throw new Error("Failed to verify journal.");
    });
    try {
      expect(() => store.recover()).toThrow(/verify journal/);
    } finally {
      read.mockRestore();
    }
    expectClosed(store, /Quarantined/);
    store.recover();
    expect(store.entries()).toEqual([["one", value]]);
    expect(store.encode()).toEqual(before);
  });

  it("discards the first attempted write when Yjs transaction cleanup runs after a throw", () => {
    const store = new YjsByteStore();
    const empty = store.encode();
    const writer = store.writerId();
    const commit = vi.fn(adopt);
    store.failNextWriteForTest();
    expect(() => store.append("bad", value, commit)).toThrow(/Injected/);
    expect(commit).not.toHaveBeenCalled();
    expectClosed(store, /Quarantined/);
    store.recover();
    expect(store.writerId()).not.toBe(writer);
    expect(store.encode()).toEqual(empty);
    expect(() => store.lastUpdate()).toThrow(/No accepted/);
    expect(store.storageStats().journalChunks).toBe(0);
    store.append("bad", value, commit);
    expect(commit).toHaveBeenCalledOnce();
    expect(YjsByteStore.load(store.encode()).entries()).toEqual([
      ["bad", value],
    ]);
  });

  it("recovers exactly the trusted baseline and accepted local and peer chunks after a throw", () => {
    const seed = new YjsByteStore();
    seed.append("seed", value, adopt);
    const snapshot = seed.encode();
    const store = YjsByteStore.load(snapshot);
    snapshot.fill(0);
    store.append("a", value, adopt);
    seed.append("b", value, adopt);
    const remote = seed.lastUpdate();
    store.receive(remote, prepare);
    store.append("c", value, adopt);
    const last = store.lastUpdate();
    const writer = store.writerId();
    const before = store.encode();
    const stats = store.storageStats();
    expect(stats.journalChunks).toBe(3);
    store.failNextWriteForTest();
    expect(() => store.append("d", value, adopt)).toThrow(/Injected/);
    expectClosed(store, /Quarantined/);
    store.recover();
    expect(store.storageStats()).toEqual(stats);
    expect(store.encode()).toEqual(before);
    expect(store.lastUpdate()).toEqual(last);
    expect(store.writerId()).not.toBe(writer);
    expect(store.receive(remote, prepare)).toBe(false);
    store.append("d", value, adopt);
    const accepted = store.encode();
    const nextWriter = store.writerId();
    store.rotateWriter();
    expect(store.encode()).toEqual(accepted);
    expect(store.writerId()).not.toBe(nextWriter);
    expect(store.storageStats()).toEqual({
      clients: 3,
      entries: 5,
      baselineBytes: accepted.length,
      journalChunks: 0,
      journalBytes: 0,
    });
    expect(() => store.lastUpdate()).toThrow();
  });

  it("stages a dependent append without rotating the writer or admitting a refused union", () => {
    const sender = new YjsByteStore();
    sender.append("base", value, adopt);
    const receiver = YjsByteStore.load(sender.encode());
    receiver.append("local", value, adopt);
    const writer = receiver.writerId();
    const accepted = receiver.encode();
    const last = receiver.lastUpdate();
    sender.append("next", value, adopt);
    const update = sender.lastUpdate();
    const defer = () => undefined;
    expect(() =>
      receiver.receive(update, defer, (preview) => {
        expectClosed(receiver, /Pending/u);
        expect(preview.hasUpdate(update)).toBe(true);
        expect(preview.hasUpdate(last)).toBe(true);
        throw new TypeError("Invalid staged command.");
      }),
    ).toThrow(/Invalid staged command/u);
    expect(receiver.encode()).toEqual(accepted);
    expect(receiver.writerId()).toBe(writer);
    expect(receiver.hasUpdate(update)).toBe(false);
    const install = vi.fn();
    expect(receiver.receive(update, defer, () => install)).toBe(true);
    expect(receiver.receive(update, defer, () => install)).toBe(false);
    expect(install).toHaveBeenCalledTimes(1);
    expect(receiver.writerId()).toBe(writer);
    expect(receiver.lastUpdate()).toEqual(last);
    receiver.append("continued", value, adopt);
    const recovered = YjsByteStore.load(receiver.encode());
    expect(recovered.hasUpdate(receiver.lastUpdate())).toBe(true);
    expect(recovered.hasUpdate(update)).toBe(true);
  });

  it("keeps preparation failures retryable and quarantines failed adoption on either path", () => {
    const store = new YjsByteStore();
    const peer = new YjsByteStore();
    peer.append("a", value, adopt);
    const incoming = peer.lastUpdate();
    const writer = store.writerId();
    const before = store.encode();
    const fail = (): never => {
      throw new Error("Index failure.");
    };
    expect(() => store.receive(incoming, fail)).toThrow(/Index/);
    expect(store.writerId()).toBe(writer);
    expect(store.encode()).toEqual(before);
    expect(() => store.recover()).toThrow();
    expect(() => store.receive(incoming, () => fail)).toThrow(/Index/);
    expectClosed(store, /Quarantined/);
    store.recover();
    expect(store.encode()).toEqual(before);
    expect(store.receive(incoming, prepare)).toBe(true);
    expect(() => store.append("b", value, fail)).toThrow(/Index/);
    expectClosed(store, /Quarantined/);
    store.recover();
    expect(store.encode()).toEqual(peer.encode());
    expect(store.receive(incoming, prepare)).toBe(false);
  });
});
