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
  it("publishes seven edits and an intervening peer join in one receipt", () => {
    const alice = peer(),
      bob = peer();
    const writer = A.getActorId(bob.native.document);
    edit(bob, "bob", insert(7, "!"));
    edit(alice, "x", insert(2, "x"));
    edit(alice, "y", insert(3, "y"));
    edit(alice, "backspace", erase(3, 4));
    expect(send(alice, packet(f.seed.bytes, bob))).toBe("project");
    edit(alice, "delete", erase(3, 4));
    edit(alice, "replace", erase(2, 3), insert(2, "z"));
    edit(alice, "remove", erase(2, 3));
    edit(alice, "retype", insert(2, "e"));
    const p = packet(f.seed.bytes, alice);
    const old = revision(bob);
    const cold = vi.spyOn(bob.native, "mergeEncoded");
    const activate = vi.spyOn(bob.native, "activate");
    const received = bob.receiveSyncMessage(p.state, p.bytes);
    expect(received.route).toBe("project");
    expect(received.inlineContentIds).toEqual([inline]);
    expect(bob.native.heads()).toEqual(alice.native.heads());
    expect(A.getActorId(bob.native.document)).toBe(writer);
    const current = revision(bob);
    expect(current).not.toBe(old);
    expect(send(bob, p)).toBe("unchanged");
    expect(revision(bob)).toBe(current);
    expect(cold).not.toHaveBeenCalled();
    expect(activate).not.toHaveBeenCalled();
    expect(material(bob).ordinary).toBe("blee gr!een");
    expect(material(bob)).toEqual(material(alice));
    const token = bob.captureHistoricalState();
    edit(bob, "continue", insert(0, "+"));
    const reopened = factory().load(bob.encode());
    expect(reopened.materializeHistoricalState(token)).toEqual(
      alice.snapshot(),
    );
    expect(material(reopened)).toEqual(material(bob));
  }, 15000);

  it("checks each fork at its own gap and settles only the final union", () => {
    const a = peer(),
      b = peer(),
      c = peer();
    edit(a, "a1", erase(0, 3), insert(0, "red"));
    edit(a, "a2", insert(3, "?"));
    edit(b, "b1", erase(1, 4), insert(1, "x"));
    edit(b, "b2", erase(1, 2), insert(1, "X"));
    edit(c, "c", insert(2, "C"));
    const expected = factory().load(c.encode());
    const union = A.merge(A.load(a.encode()), A.load(b.encode()));
    const count = A.stats(union).numChanges;
    const p = frozenPacket(f.seed.bytes, union);
    expect(send(c, p)).toBe("project");
    // Only the receiver's own edit and one new join are absent from union.
    expect(A.stats(c.native.document).numChanges).toBe(count + 2);
    expected.mergeEncoded(A.save(union));
    expect(material(c)).toEqual(material(expected));
    matchesCold(c);
  }, 15000);

  it("withdraws the whole preview when a later command fails at its authored gap", () => {
    const receiver = peer();
    const first = peer();
    edit(first, "valid", insert(0, "A"));
    // Bob's offset is valid in the merged preview, but not at his own
    // immutable anchor. Apply his independent branch after the valid edit.
    const union = A.merge(A.load(first.encode()), A.load(f.bad.bytes));
    const p = frozenPacket(f.seed.bytes, union);
    const old = revision(receiver),
      bytes = receiver.encode();
    const index = receiver.sourceIndexes.values().next().value;
    const preview = vi.spyOn(index, "integrate");
    expect(() => send(receiver, p)).toThrow();
    expect(preview).toHaveBeenCalledOnce();
    expect(revision(receiver)).toBe(old);
    expect(receiver.encode()).toEqual(bytes);
    expect(material(receiver)).toEqual(material(peer()));
    expect(send(receiver, packet(f.seed.bytes, first))).toBe("project");
    edit(receiver, "after", insert(1, "B"));
    matchesCold(receiver);
  });

  it("refreshes each affected generation once and keeps both writable", () => {
    const base = peer();
    const other = "ef000000-0000-4000-8000-000000000004";
    const blockId = "ef000000-0000-4000-8000-000000000005";
    base.applyChange({
      context: { actorId: "seed", effectId: "second" },
      placements: [{ blockId, placement: { position: "b", depth: 1 } }],
      inlineContents: [{ blockId, inlineContentId: other }],
      payloads: [
        {
          kind: "replace-text",
          mediaType: "text/plain",
          text: "two",
          inlineContentId: other,
          origin: { kind: "human", id: "seed" },
        },
      ],
    });
    const bytes = base.encode();
    const a = factory().load(bytes),
      b = factory().load(bytes);
    edit(a, "first", insert(0, "1"));
    edit(a, "other", { ...insert(3, "!"), inlineContentId: other });
    edit(a, "last", insert(1, "2"));
    const p = packet(bytes, a);
    const result = b.receiveSyncMessage(p.state, p.bytes);
    expect(result.route).toBe("project");
    expect(result.inlineContentIds).toEqual([inline, other]);
    expect(material(b)).toEqual(material(a));
    edit(b, "next", { ...erase(0, 1), inlineContentId: other });
    matchesCold(b);
  });

  it("reconciles the complete packet if it includes non-edit history", () => {
    const a = peer(),
      b = peer();
    edit(a, "first", insert(0, "1"));
    const token = a.captureHistoricalState();
    edit(a, "second", insert(1, "2"));
    const merge = vi.spyOn(b.native, "mergeEncoded");
    expect(send(b, packet(f.seed.bytes, a))).toBe("reconcile");
    expect(merge).toHaveBeenCalledOnce();
    expect(b.materializeHistoricalState(token)).toEqual(
      a.materializeHistoricalState(token),
    );
    expect(material(b)).toEqual(material(a));
    matchesCold(b);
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
    expect(b.receiveSyncMessage(next, message(first)).route).toBe("project");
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

  it("projects consecutive commands without invalidating a retained Version", () => {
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
    expect(send(receiver, packet(tip, author))).toBe("project");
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

it("reconciles a legal shorter source partition without publishing the prefix twice", () => {
  const author = peer(),
    receiver = peer();
  edit(author, "prefix", insert(10, "!"));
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
  expect(material(expected).ordinary).toBe("bxyzlue green!");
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

it("quiesces across a warm and reopened join of joins without republishing it", () => {
  const a = peer(),
    b = peer(),
    c = peer();
  for (const [name, p] of [
    ["a", a],
    ["b", b],
    ["c", c],
  ])
    edit(p, name, insert(1, name));
  const shared = packet(f.seed.bytes, b);
  for (const p of [a, c]) expect(send(p, shared)).toBe("project");
  const ab = packet(f.seed.bytes, a),
    cb = packet(f.seed.bytes, c);
  expect(send(c, ab)).toBe("project");
  expect(send(a, cb)).toBe("project");
  expect(a.native.heads()).toEqual(c.native.heads());

  const peers = [a, factory().load(c.encode())];
  const states = peers.map(() => A.initSyncState());
  function drain() {
    const routes = [];
    for (let i = 0; i < 8; i++) {
      const count = routes.length;
      for (const src of [0, 1]) {
        const dst = 1 - src;
        const [next, msg] = peers[src].native.generateSyncMessage(states[src]);
        states[src] = next;
        if (!msg) continue;
        const result = peers[dst].receiveSyncMessage(states[dst], msg);
        states[dst] = result.state;
        routes.push(result.route);
      }
      if (routes.length === count) return routes;
    }
    throw Error("Mixed reconnect did not quiesce");
  }
  const old = peers.map(revision);
  const bytes = peers.map((p) => p.encode());
  expect(drain().every((r) => r === "unchanged")).toBe(true);
  // A frozen packet can also explicitly contain the unadvertised join.
  expect(send(peers[1], packet(f.seed.bytes, a))).toBe("unchanged");
  expect(peers.map(revision)).toEqual(old);
  expect(peers.map((p) => p.encode())).toEqual(bytes);

  // A raw native peer may advertise the complete saved frontier. Acknowledge
  // the join without requesting it repeatedly or changing the local revision.
  expect(
    drainNative(a, c.encode()).routes.every((r) => r === "unchanged"),
  ).toBe(true);
  expect(revision(a)).toBe(old[0]);

  // The shared join is a valid dependency even when omitted from the
  // advertisement. A complete frozen successor needs no extra round.
  const base = a.encode();
  edit(c, "successor", insert(1, "x"));
  const successor = packet(base, c);
  for (const p of peers) {
    expect(send(p, successor)).toBe("project");
    expect(p.native.heads()).toEqual(c.native.heads());
    expect(material(p)).toEqual(material(c));
  }
  edit(a, "resume", insert(1, "!"));
  drain();
  expect(material(peers[1])).toEqual(material(a));
  for (const p of peers) matchesCold(p);
}, 15000);

function drainNative(local, bytes, rawFirst = false) {
  let raw = A.load(bytes);
  const routes = [];
  let localState = A.initSyncState(),
    rawState = A.initSyncState();
  for (let round = 0; round < 8; round++) {
    const [localNext, outgoing] =
      rawFirst && round === 0
        ? [localState, null]
        : local.native.generateSyncMessage(localState);
    localState = localNext;
    if (outgoing)
      [raw, rawState] = A.receiveSyncMessage(raw, rawState, outgoing);
    const [rawNext, incoming] = A.generateSyncMessage(raw, rawState);
    rawState = rawNext;
    if (incoming) {
      const result = local.receiveSyncMessage(localState, incoming);
      routes.push(result.route);
      localState = result.state;
    }
    if (!outgoing && !incoming) return { raw, routes };
  }
  throw Error("Native reconnect did not quiesce");
}

it("acknowledges a native peer's known join even when the saved heads differ", () => {
  const a = peer(),
    b = peer(),
    c = peer();
  for (const [name, p] of [
    ["a", a],
    ["b", b],
    ["c", c],
  ])
    edit(p, name, insert(1, name));
  const ac = peer();
  expect(send(ac, packet(f.seed.bytes, a))).toBe("project");
  expect(send(ac, packet(f.seed.bytes, c))).toBe("project");
  const shared = packet(f.seed.bytes, b);
  for (const p of [a, c]) expect(send(p, shared)).toBe("project");
  const ab = a.native.heads();
  const cb = packet(f.seed.bytes, c);
  expect(send(a, cb)).toBe("project");
  const earlier = a.encode();
  // A and the native peer know join(AB,CB). A then also learns AC.
  const extra = packet(f.seed.bytes, ac);
  send(a, extra);
  const rev = revision(a),
    bytes = a.encode();
  for (const rawFirst of [false, true]) {
    const { raw, routes } = drainNative(a, earlier, rawFirst);
    expect(routes.every((r) => r === "unchanged")).toBe(true);
    expect(A.hasHeads(raw, extra.heads)).toBe(true);
    expect(A.hasHeads(raw, a.native.heads())).toBe(false);
    expect(revision(a)).toBe(rev);
    expect(a.encode()).toEqual(bytes);
  }
  // A different peer independently joined AC with CB. Each side can
  // learn the missing ordinary branches without echoing private joins.
  expect(send(ac, cb)).toBe("project");
  for (const rawFirst of [false, true]) {
    const local = factory().load(earlier);
    const { raw } = drainNative(local, ac.encode(), rawFirst);
    expect(A.hasHeads(raw, ab)).toBe(true);
    expect(A.hasHeads(local.native.document, ac.native.heads())).toBe(true);
    expect(A.hasHeads(raw, local.native.heads())).toBe(false);
    expect(material(local)).toEqual(material(a));
    matchesCold(local);
  }
  matchesCold(a);
}, 30000);
