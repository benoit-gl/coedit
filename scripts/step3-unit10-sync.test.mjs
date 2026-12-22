import { beforeAll, describe, expect, it, vi } from "vitest";
import * as A from "@automerge/automerge";
import { createAutomergeImmutableRunCarrierFactory } from "../qualification/step3/immutableRuns/automergeCarrier.ts";
import { AutomergeImmutableRunDocument as Native } from "../qualification/step3/immutableRuns/nativeDocument.ts";
import { commitRecordV1 as commitRecord } from "../qualification/step3/immutableRuns/record.ts";
import { prepareImmutableRunApplyCommandV1 } from "../qualification/step3/immutableRuns/commands.ts";
import { frozenPacket } from "../qualification/step3/comparison/unit10Sync.mjs";
import {
  inline,
  makeFixture,
  material,
} from "./step3-unit10-recovery-fixture.mjs";

const compare = (a, b) => a.localeCompare(b);
const factory = (openActor) =>
  createAutomergeImmutableRunCarrierFactory(
    { encode: (x) => x, decode: (x) => x },
    { compare, comparePrimary: compare },
    { openActor, purePositionDecoder: true, paragraphRoutingVersion: 3 },
  );
let f;
beforeAll(() => {
  f = makeFixture({ factory, Native, commitRecord });
});
const insert = (offset, text) => ({
  kind: "insert-text",
  offset,
  text,
  inlineContentId: inline,
  origin: { kind: "human", id: text },
});
const erase = (start, end) => ({
  kind: "delete-text",
  start,
  end,
  inlineContentId: inline,
});
function edit(peer, id, ...payloads) {
  peer.applyChange({ context: { actorId: id, effectId: id }, payloads });
}
const peer = () => factory().load(f.seed.bytes);
const packet = (base, author) => frozenPacket(base, author.native.document);
const send = (receiver, p) =>
  receiver.receiveSyncMessage(p.state, p.bytes).route;
const revision = (p) => p.readOrdinaryTextRange(inline, 0, 0).revision;
function matchesCold(receiver) {
  const actual = material(receiver);
  expect(actual).toEqual(material(factory().load(receiver.encode())));
}
describe("Unit 10 native sync", () => {
  it("projects the received source once without reloading an unchanged prefix", () => {
    const receiver = peer(),
      author = peer();
    const writer = A.getActorId(receiver.native.document);
    const old = revision(receiver);
    edit(author, "remote", insert(3, "⭐"));
    const p = packet(f.seed.bytes, author);
    const cold = vi.spyOn(receiver.native, "activate");
    const merge = vi.spyOn(receiver.native, "mergeEncoded");
    expect(send(receiver, p)).toBe("project");
    const rev = revision(receiver);
    expect(rev).not.toBe(old);
    expect(send(receiver, p)).toBe("unchanged");
    expect(revision(receiver)).toBe(rev);
    expect(cold).not.toHaveBeenCalled();
    expect(merge).not.toHaveBeenCalled();
    expect(A.getActorId(receiver.native.document)).toBe(writer);
    expect(material(receiver).ordinary).toBe("blu⭐e green");
    edit(receiver, "after", insert(0, "+"));
    matchesCold(receiver);
  });
  it("requests missing sync dependencies privately while edits and other links continue", () => {
    const a = peer(),
      b = peer();
    edit(a, "first", insert(0, "1"));
    const first = A.getLastLocalChange(a.native.document);
    const needed = a.native.heads();
    edit(a, "second", insert(1, "2"));
    const second = A.getLastLocalChange(a.native.document);
    // Reproduce a native peer omitting an ancestor it thinks we have.
    const message = (change) =>
      A.encodeSyncMessage({
        heads: a.native.heads(),
        have: [],
        need: [],
        changes: [change],
      });
    const before = b.encode(),
      old = revision(b);
    const pending = b.receiveSyncMessage(A.initSyncState(), message(second));
    expect(pending.route).toBe("unchanged");
    expect(b.encode()).toEqual(before);
    expect(revision(b)).toBe(old);
    const [, other] = b.native.generateSyncMessage(A.initSyncState());
    expect(A.decodeSyncMessage(other).need).toEqual([]);
    const [next, request] = b.native.generateSyncMessage(pending.state);
    expect(A.decodeSyncMessage(request).need).toEqual(needed);
    edit(b, "local", insert(10, "!"));
    matchesCold(b);
    expect(b.receiveSyncMessage(next, message(first)).route).toBe("reconcile");
    expect(material(b).ordinary).toBe("12blue green!");
    expect(A.hasHeads(b.native.document, a.native.heads())).toBe(true);
    matchesCold(b);
  });
  it("projects a correction across a concurrent deletion and a hidden source anchor", () => {
    const a = peer(),
      b = peer();
    edit(a, "a", erase(0, 4), insert(0, "red"));
    edit(b, "b", erase(1, 3), insert(1, "!"));
    const left = packet(f.seed.bytes, a),
      right = packet(f.seed.bytes, b);
    expect(send(a, right)).toBe("project");
    expect(send(b, left)).toBe("project");
    expect(material(a)).toEqual(material(b));
    matchesCold(a);
    matchesCold(b);
    edit(a, "following", insert(1, "+"));
    matchesCold(a);
  });
  it("checks the actual authored gap and leaves a rejected fork untouched", () => {
    const receiver = peer();
    edit(receiver, "alice", insert(0, "A"));
    const before = receiver.encode(),
      rev = revision(receiver);
    const bad = frozenPacket(f.seed.bytes, A.load(f.bad.bytes));
    expect(() => send(receiver, bad)).toThrow();
    expect(receiver.encode()).toEqual(before);
    expect(revision(receiver)).toBe(rev);
    expect(
      send(receiver, frozenPacket(f.seed.bytes, A.load(f.bob.bytes))),
    ).toBe("project");
    expect(material(receiver).ordinary).toBe("Ablue gr!een");
    matchesCold(receiver);
  });
  it("integrates successive one-change forks with duplicate clocks and overlapping erases", () => {
    const writers = [peer(), peer(), peer()];
    // All three start at one frontier. Two erase the same units. Continue
    // from each private branch while the receiver accumulates semantic joins.
    const streams = writers.map((writer, i) => {
      const name = String(i);
      edit(writer, name + "-one", erase(1, 3), insert(1, "X" + i));
      const first = packet(f.seed.bytes, writer),
        base = writer.encode();
      edit(writer, name + "-two", insert(3, "🌱"));
      const second = packet(base, writer),
        tip = writer.encode();
      edit(writer, name + "-three", erase(0, 1), insert(0, "#"));
      return [first, second, packet(tip, writer)];
    });
    const receivers = [peer(), peer()];
    for (const [r, receiver] of receivers.entries()) {
      const order = r === 0 ? [0, 1, 2] : [2, 1, 0];
      for (const round of [0, 1, 2]) {
        for (const i of order) {
          expect(send(receiver, streams[i][round])).toBe("project");
        }
      }
      matchesCold(receiver);
    }
    expect(material(receivers[0])).toEqual(material(receivers[1]));
  }, 20000);

  it("keeps packed and chunked runs in authored order across repeated corrections", () => {
    const a = peer(),
      b = peer();
    edit(a, "local", insert(0, "x"));
    edit(
      b,
      "paste",
      insert(0, "Z".repeat(511) + "🎉!".repeat(5)),
      erase(1, 9),
      insert(1, "yes"),
    );
    expect(send(a, packet(f.seed.bytes, b))).toBe("project");
    matchesCold(a);
  });

  it("reopens the exact capture after a concurrent join with a redundant writer dependency", () => {
    const a = peer(),
      b = peer();
    edit(a, "alice", insert(1, "A"));
    edit(b, "bob", insert(1, "B"));
    const own = a.native.heads();
    expect(send(a, packet(f.seed.bytes, b))).toBe("project");
    const joined = a.native.heads();
    const before = a.encode();
    const writer = A.getActorId(a.native.document);
    const token = a.captureHistoricalState();
    const capture = a.native.readCapture(token);
    expect(capture.heads).toEqual(joined);
    const { deps, message } = A.inspectChange(
      a.native.document,
      a.native.heads()[0],
    );
    expect([...deps].sort()).toEqual([...own, ...joined].sort());
    const reopened = factory().load(a.encode());
    expect(reopened.materializeHistoricalState(token)).toEqual(a.snapshot());
    edit(reopened, "next", insert(1, "!"));
    matchesCold(reopened);

    // An ancestor alone or the full, non-maximal dependency list is not
    // the frontier observed by the capture, even with the correct material.
    for (const heads of [own, deps]) {
      const encoded = JSON.stringify([capture.root, capture.material, heads]);
      const bad = A.change(
        A.load(before, { actor: writer }),
        { message },
        (draft) => {
          draft.captures[token] = { [encoded]: true };
        },
      );
      expect(() => factory().load(A.save(bad))).toThrow(
        /actual native frontier/,
      );
    }
  });

  it("keeps a captured state and reconciles catch-up without invalidating a retained Version", () => {
    const base = peer();
    const token = base.captureHistoricalState();
    const snapshot = base.snapshot(),
      bytes = base.encode();
    const author = factory().load(bytes),
      receiver = factory().load(bytes);
    edit(author, "first", insert(2, "1"));
    expect(send(receiver, packet(bytes, author))).toBe("project");
    const tip = author.encode();
    edit(author, "second", insert(2, "2"));
    edit(author, "third", insert(2, "3"));
    expect(send(receiver, packet(tip, author))).toBe("reconcile");
    expect(material(receiver)).toEqual(material(author));
    expect(receiver.materializeHistoricalState(token)).toEqual(snapshot);
    matchesCold(receiver);
  });
});

it("quiesces after simultaneous sync, including the next two-sided exchange", () => {
  const live = [peer(), peer()],
    states = [A.initSyncState(), A.initSyncState()];
  const actors = live.map((p) => A.getActorId(p.native.document));
  let deliveries = 0;
  function tick(simultaneous = false) {
    // Freeze both messages before either side can observe the other's packet.
    const messages = live.map((p, src) => {
      const [next, message] = p.native.generateSyncMessage(states[src]);
      states[src] = next;
      return message;
    });
    return messages.flatMap((message, src) => {
      if (!message) return [];
      const dst = 1 - src;
      const result = live[dst].receiveSyncMessage(states[dst], message);
      // A native handshake can advertise the new head before sending
      // its bytes. Only a packet carrying the edit can project it now.
      if (simultaneous)
        expect(result.route).toBe(
          A.decodeSyncMessage(message).changes.length ? "project" : "unchanged",
        );
      if (result.route !== "unchanged") deliveries++;
      states[dst] = result.state;
      return [result.route];
    });
  }
  function drain() {
    for (let i = 0; i < 8; i++) if (!tick().length) return;
    throw Error("Idle receivers still exchanging native changes");
  }
  drain();
  for (let i = 0; i < 2; i++) {
    const count = A.stats(live[0].native.document).numChanges;
    edit(live[0], "a" + i, insert(1, "A"));
    edit(live[1], "b" + i, insert(1, "B"));
    deliveries = 0;
    expect(tick(true)).toHaveLength(2);
    drain();
    expect(deliveries).toBe(2);
    expect(live[0].native.heads()).toEqual(live[1].native.heads());
    expect(tick()).toEqual([]);
    expect(material(live[0])).toEqual(material(live[1]));
    for (const [n, p] of live.entries()) {
      expect(A.stats(p.native.document).numChanges).toBe(count + 3);
      expect(A.getActorId(p.native.document)).toBe(actors[n]);
      matchesCold(p);
    }
  }
}, 20000);

it("reconciles a legal shorter source partition from the same lineage", () => {
  const author = peer(),
    receiver = peer();
  const command = prepareImmutableRunApplyCommandV1({
    state: {
      view: author.view,
      replicaUuid: author.replicaUuid,
      runSourceUnits: 2,
      sourceIndexes: author.sourceIndexes,
    },
    positionCodec: author.positionCodec,
    change: { payloads: [insert(1, "xyz")] },
    context: { actorId: "remote", effectId: "chunked" },
  });
  author.native.publish(command);
  const expected = factory().load(author.encode());
  expect(material(expected).ordinary).toBe("bxyzlue green");
  expect(send(receiver, packet(f.seed.bytes, author))).toBe("reconcile");
  expect(material(receiver)).toEqual(material(expected));
});
it("drains a three-peer ring when simultaneous packets create different intermediate joins", () => {
  const peers = [peer(), peer(), peer()];
  const channels = peers.map(() => peers.map(() => A.initSyncState()));
  function tick() {
    const routes = [];
    const inbox = [];
    for (const offset of [1, 2])
      for (const [src, p] of peers.entries()) {
        const dst = (src + offset) % peers.length;
        const [next, message] = p.native.generateSyncMessage(
          channels[src][dst],
        );
        channels[src][dst] = next;
        if (message) inbox.push({ src, dst, message });
      }
    for (const { src, dst, message } of inbox) {
      const r = peers[dst].receiveSyncMessage(channels[dst][src], message);
      channels[dst][src] = r.state;
      routes.push(r.route);
    }
    return routes;
  }
  function drain() {
    for (let round = 0; round < 7; round++) if (!tick().length) return;
    throw Error("Idle ring did not quiesce");
  }
  drain();
  for (const [n, p] of peers.entries())
    edit(p, "ring" + n, insert(0, String(n)));
  drain();
  expect(tick()).toEqual([]);
  for (const p of peers) {
    expect(material(p)).toEqual(material(peers[0]));
    matchesCold(p);
  }
  // An in-memory advertisement cache cannot be required for quiescence.
  const counts = () => peers.map((p) => A.stats(p.native.document).numChanges);
  const settled = counts();
  for (let i = 0; i < 2; i++) {
    for (const [n, p] of peers.entries()) {
      peers[n] = factory().load(p.encode());
      channels[n] = peers.map(() => A.initSyncState());
    }
    drain();
    expect(counts()).toEqual(settled);
  }
  edit(peers[2], "resume", insert(1, "!"));
  drain();
  for (const p of peers) {
    expect(material(p)).toEqual(material(peers[2]));
    matchesCold(p);
  }
}, 30000);
