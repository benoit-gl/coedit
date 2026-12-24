import { describe, expect, it } from "vitest";

import { parseBlockId } from "../../../src/domain/index.js";
import {
  prepareImmutableRunApplyCommandV1,
  type ImmutableRunUuidSourceV1,
  type PreparedImmutableRunCommandV1,
} from "./commands.js";
import { AutomergeImmutableRunDocument } from "./nativeDocument.js";
import { commitRecordV1 } from "./record.js";

const uuid = (value: number): string =>
  `e7000000-0000-4000-8000-${value.toString(16).padStart(12, "0")}`;

class Uuids implements ImmutableRunUuidSourceV1 {
  public constructor(private next = 100) {}

  public nextUuid(): string {
    return uuid(this.next++);
  }
}

const codec = Object.freeze({
  encode(value: string): string {
    return value;
  },
  decode(value: string): string {
    return value;
  },
});

describe("immutable-run native document publication", () => {
  it("rejects a conflicting retained UUID before any native write", () => {
    const native = AutomergeImmutableRunDocument.create(parseBlockId(uuid(1)));
    const firstActivation = native.activate();
    const first = prepareImmutableRunApplyCommandV1({
      state: {
        view: firstActivation.provider.view(firstActivation.root),
        replicaUuid: uuid(10),
        runSourceUnits: native.runSourceUnits,
        sourceIndexes: new Map(),
      },
      change: {},
      context: { actorId: "alice", effectId: "first" },
      positionCodec: codec,
      uuids: new Uuids(100),
    });
    native.publish(first);

    const secondActivation = native.activate();
    const second = prepareImmutableRunApplyCommandV1({
      state: {
        view: secondActivation.provider.view(secondActivation.root),
        replicaUuid: uuid(11),
        runSourceUnits: native.runSourceUnits,
        sourceIndexes: new Map(),
      },
      change: {},
      context: { actorId: "alice", effectId: "second" },
      positionCodec: codec,
      uuids: new Uuids(200),
    });
    const firstContext = first.entries.find(
      (entry) => entry.record[3] === "context",
    )!;
    const secondContext = second.entries.find(
      (entry) => entry.record[3] === "context",
    )!;
    const conflicting = commitRecordV1([
      ...secondContext.record.slice(0, 2),
      firstContext.record[2],
      ...secondContext.record.slice(3),
    ]);
    const forged: PreparedImmutableRunCommandV1 = {
      ...second,
      entries: second.entries.map((entry) =>
        entry === secondContext ? conflicting : entry,
      ),
    };
    const before = native.encode();
    expect(() => native.publish(forged)).toThrow(/UUID equivocation/);
    expect(native.encode()).toEqual(before);
  });
});
