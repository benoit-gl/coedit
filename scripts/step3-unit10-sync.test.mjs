import { beforeAll, describe, expect, it, vi } from "vitest";
import * as A from "@automerge/automerge";
import { createAutomergeImmutableRunCarrierFactory } from "../qualification/step3/immutableRuns/automergeCarrier.ts";
import { AutomergeImmutableRunDocument as Native } from "../qualification/step3/immutableRuns/nativeDocument.ts";
import { commitRecordV1 as commitRecord } from "../qualification/step3/immutableRuns/record.ts";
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
});
