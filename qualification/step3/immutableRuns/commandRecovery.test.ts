import { afterEach, expect, it, vi } from "vitest";
import * as Y from "yjs";
import {
  parseBlockId,
  parseInlineContentId,
} from "../../../src/domain/index.js";
import { projectOrigins } from "../integrated/originCatalog.js";
import {
  commandByteFactory,
  isYjsReceiver,
  yjsCommandByteFactory,
} from "./commandByteFixture.js";
import { applyAutomergeImmutableRunFixtureTransitionV1 } from "./automergeCarrier.js";
import { ImmutableRunNativePublicationError } from "./nativeDocument.js";
import { WarmNativeView } from "./warmView.js";
import { YjsByteStore } from "./yjsByteStore.js";
import { YjsImmutableRunDocument } from "./yjsNativeDocument.js";

const root = parseBlockId("ea000000-0000-4000-8000-000000000001");
const inlineContentId = parseInlineContentId(
  "ea000000-0000-4000-8000-000000000002",
);
type Carrier = ReturnType<typeof commandByteFactory.create>;

function seed(factory: typeof commandByteFactory): Carrier {
  const carrier = factory.create(root);
  const origin = { kind: "human", id: "initial" } as const;
  carrier.applyChange({
    context: {
      actorId: "author",
      effectId: "initial",
      newOrigin: { ...origin, agentId: "author" },
    },
    inlineContents: [{ blockId: root, inlineContentId }],
    payloads: [
      {
        kind: "replace-text",
        inlineContentId,
        text: "ab",
        mediaType: "text/markdown",
        origin,
      },
    ],
  });
  return carrier;
}

function insert(text: string, offset: number) {
  const origin = { kind: "human", id: text } as const;
  return {
    context: {
      actorId: "editor",
      effectId: text,
      newOrigin: { ...origin, agentId: "editor" },
    },
    payloads: [
      { kind: "insert-text" as const, inlineContentId, offset, text, origin },
    ],
  };
}

function revision(carrier: Carrier) {
  return carrier.readOrdinaryTextRange(inlineContentId, 0, 0)!.revision;
}

function expectClosed(carrier: Carrier, stale: symbol, token?: string) {
  expect(carrier.readOrdinaryTextRange(inlineContentId, 0, 0)).toBeUndefined();
  expect(() => carrier.snapshot()).toThrow(/explicit recovery/u);
  expect(() => carrier.projectEditorPayload(inlineContentId)).toThrow(
    /explicit recovery/u,
  );
  expect(() => carrier.effects()).toThrow(/explicit recovery/u);
  if (token !== undefined) {
    expect(() => carrier.materializeHistoricalState(token)).toThrow(
      /explicit recovery/u,
    );
    expect(() => carrier.restoreHistoricalState(token)).toThrow(
      /explicit recovery/u,
    );
  }
  expect(() => carrier.recordedPayloadEffects()).toThrow(/explicit recovery/u);
  expect(() => carrier.captureHistoricalState()).toThrow(/explicit recovery/u);
  expect(() =>
    applyAutomergeImmutableRunFixtureTransitionV1(carrier, {
      kind: "copy",
      sources: [{ blockId: root, inlineContentId }],
      destinations: [],
      context: { actorId: "editor", effectId: "transition" },
    }),
  ).toThrow(/explicit recovery/u);
  expect(() => carrier.applyOrdinaryChange(insert("x", 1), stale)).toThrow(
    /explicit recovery/u,
  );
}

function failAfterAdoption() {
  const adopt = vi.spyOn(WarmNativeView.prototype, "adopt");
  adopt.mockImplementationOnce(function (this: WarmNativeView, command) {
    adopt.mockRestore();
    this.adopt(command);
    throw new Error("Injected failure after view adoption.");
  });
}

afterEach(() => vi.restoreAllMocks());

for (const factory of [commandByteFactory, yjsCommandByteFactory]) {
  it(`recovers the committed ${factory.candidate} command after local view adoption throws`, () => {
    const carrier = seed(factory);
    const token = carrier.captureHistoricalState();
    const original = projectOrigins(carrier);
    const stale = revision(carrier);
    failAfterAdoption();
    expect(() => carrier.applyOrdinaryChange(insert("x", 1), stale)).toThrow(
      /after view adoption/u,
    );
    expectClosed(carrier, stale, token);

    // Both local adapters have already accepted the native command at this
    // point. Rebuild its indexes once and prevent replay of the old receipt.
    const reopened = factory.load(carrier.encode());
    expect(reopened.projectEditorPayload(inlineContentId)).toMatchObject({
      text: "axb",
    });
    expect(carrier.prepareOrdinaryText()).toBe(true);
    expect(projectOrigins(carrier)).toEqual(projectOrigins(reopened));
    expect(projectOrigins(carrier, token)).toEqual(original);
    expect(carrier.effects()).toEqual(reopened.effects());
    expect(() => carrier.applyOrdinaryChange(insert("y", 2), stale)).toThrow(
      /stale/u,
    );
    carrier.applyOrdinaryChange(insert("y", 2), revision(carrier));
    expect(
      factory.load(carrier.encode()).projectEditorPayload(inlineContentId),
    ).toMatchObject({ text: "axyb" });
  });
}

function receive(carrier: Carrier, update: Uint8Array): unknown {
  if (!isYjsReceiver(carrier)) throw new Error("Missing Yjs update transport.");
  return carrier.receiveSyncMessage(undefined, update);
}

function send(carrier: Carrier, text: string, offset: number): Uint8Array {
  const vector = Y.encodeStateVectorFromUpdate(carrier.encode());
  carrier.applyOrdinaryChange(insert(text, offset), revision(carrier));
  return Y.diffUpdate(carrier.encode(), vector);
}

// These fixtures insert each string once. Inspect the durable source clock,
// which is independent of both Yjs client IDs and semantic actors.
function runClock(encoded: Uint8Array, text: string) {
  const { entries } = YjsImmutableRunDocument.load(encoded).activate();
  const run = entries.find(
    ({ record }) => record[3] === "run" && record[10][1] === text,
  );
  const clock = run?.record[5];
  if (!clock) throw new Error("Missing authored run clock.");
  return clock;
}

it("recovers the accepted Yjs baseline, captures, local and received edits after a torn map write", () => {
  const source = seed(yjsCommandByteFactory);
  const receiver = yjsCommandByteFactory.load(source.encode());
  const initial = projectOrigins(receiver);
  const token = receiver.captureHistoricalState();
  const update = send(source, "x", 1);
  expect(receive(receiver, update)).toMatchObject({
    route: "project",
    inlineContentIds: [inlineContentId],
  });
  receiver.applyOrdinaryChange(insert("y", 2), revision(receiver));
  const stale = revision(receiver);
  const cursor = receiver.createStableTextPosition(
    inlineContentId,
    2,
    "before",
  );
  const accepted = receiver.encode();
  const previousClock = runClock(accepted, "y");
  const expected = projectOrigins(receiver);
  const append = vi.spyOn(YjsByteStore.prototype, "append");
  append.mockImplementationOnce(function (this: YjsByteStore, ...args) {
    append.mockRestore();
    this.failNextWriteForTest();
    this.append(...args);
  });
  const retry = insert("z", 3);
  expect(() => receiver.applyOrdinaryChange(retry, stale)).toThrow(
    ImmutableRunNativePublicationError,
  );
  expectClosed(receiver, stale, token);
  expect(receiver.resolveStableTextPosition(cursor)).toBeUndefined();
  expect(() => receive(receiver, update)).toThrow(/explicit recovery/u);
  expect(() => receiver.mergeEncoded(accepted)).toThrow(/explicit recovery/u);
  expect(() => receiver.encode()).toThrow(/Quarantined/u);
  vi.spyOn(YjsByteStore.prototype, "recover").mockImplementationOnce(() => {
    throw new Error("Injected journal failure.");
  });
  expect(() => receiver.prepareOrdinaryText()).toThrow(/journal failure/u);
  expectClosed(receiver, stale, token);
  expect(receiver.prepareOrdinaryText()).toBe(true);
  expect(receiver.encode()).toEqual(accepted);
  expect(projectOrigins(receiver)).toEqual(expected);
  expect(projectOrigins(receiver, token)).toEqual(initial);
  expect(receiver.resolveStableTextPosition(cursor)).toBe(2);
  expect(() => receiver.applyOrdinaryChange(retry, stale)).toThrow(/stale/u);
  const fresh = revision(receiver);
  expect(receive(receiver, update)).toMatchObject({ route: "unchanged" });
  receiver.applyOrdinaryChange(retry, fresh);
  const continued = receiver.encode();
  expect(runClock(continued, "y")).toEqual(previousClock);
  const [counter, uuid] = runClock(continued, "z");
  expect(uuid).not.toBe(previousClock[1]);
  expect(BigInt(counter)).toBe(BigInt(previousClock[0]) + 1n);
  const reopened = yjsCommandByteFactory.load(receiver.encode());
  expect(reopened.projectEditorPayload(inlineContentId)).toMatchObject({
    text: "axyzb",
  });
  expect(projectOrigins(reopened).origins.size).toBe(4);
});

it("rolls back a failed Yjs receive and retries native updates exactly once after recovery", () => {
  const source = seed(yjsCommandByteFactory);
  const receiver = yjsCommandByteFactory.load(source.encode());
  const before = receiver.encode();
  const initial = projectOrigins(receiver);
  const first = send(source, "x", 1);
  const second = send(source, "y", 2);
  const stale = revision(receiver);
  expect(() => receive(receiver, second)).toThrow(/missing earlier/iu);
  expect(() => receive(receiver, first.slice(0, -1))).toThrow();
  expect(revision(receiver)).toBe(stale);
  expect(receiver.encode()).toEqual(before);

  // The live receive path adopts inside the store callback. A failure there
  // must discard even the already applied native frame and partial indexes.
  failAfterAdoption();
  expect(() => receive(receiver, first)).toThrow(
    ImmutableRunNativePublicationError,
  );
  expectClosed(receiver, stale);
  expect(() => receiver.encode()).toThrow(/Quarantined/u);
  expect(receiver.prepareOrdinaryText()).toBe(true);
  expect(receiver.encode()).toEqual(before);
  expect(projectOrigins(receiver)).toEqual(initial);
  for (const update of [first, second]) {
    expect(receive(receiver, update)).toMatchObject({
      route: "project",
      inlineContentIds: [inlineContentId],
    });
    const current = revision(receiver);
    expect(receive(receiver, update)).toMatchObject({ route: "unchanged" });
    expect(revision(receiver)).toBe(current);
  }
  const reopened = yjsCommandByteFactory.load(receiver.encode());
  expect(receive(reopened, first)).toMatchObject({ route: "unchanged" });
  expect(projectOrigins(reopened)).toEqual(projectOrigins(source));
  expect(reopened.effects()).toEqual(source.effects());
});

it("receives a retained Yjs capture between ordinary edits on already synchronized writers", () => {
  const author = seed(yjsCommandByteFactory);
  const receiver = yjsCommandByteFactory.load(author.encode());
  const initial = author.snapshot();
  const vector = Y.encodeStateVectorFromUpdate(author.encode());
  const token = author.captureHistoricalState();
  const capture = Y.diffUpdate(author.encode(), vector);
  const edit = send(author, "x", 1);
  const previous = send(receiver, "y", 2);
  const state = receiver.encode();
  const current = revision(receiver);

  // A later append depends on the author's native capture clock, even
  // though the observation has no semantic edit or effect of its own.
  expect(() => receive(receiver, edit)).toThrow(/Missing earlier/u);
  const invalid = YjsByteStore.load(state);
  invalid.append("capture:" + token, new TextEncoder().encode("[]"), () => {});
  expect(() => receive(receiver, invalid.lastUpdate())).toThrow();
  expect(receiver.encode()).toEqual(state);
  expect(revision(receiver)).toBe(current);
  const effects = receiver.effects();
  expect(receive(receiver, capture)).toMatchObject({ route: "reconcile" });
  expect(receiver.effects()).toEqual(effects);
  expect(receiver.materializeHistoricalState(token)).toEqual(initial);
  expect(receive(receiver, capture)).toMatchObject({ route: "unchanged" });
  expect(receive(receiver, edit)).toMatchObject({ route: "project" });
  expect(receive(receiver, edit)).toMatchObject({ route: "unchanged" });
  expect(receiver.projectEditorPayload(inlineContentId)).toMatchObject({
    text: "axby",
  });
  const continuation = send(receiver, "z", 4);
  expect(runClock(receiver.encode(), "z")[1]).toBe(runClock(state, "y")[1]);
  expect(Y.decodeUpdate(continuation).structs[0]!.id.client).toBe(
    Y.decodeUpdate(previous).structs[0]!.id.client,
  );
  author.mergeEncoded(receiver.encode());
  const reopened = yjsCommandByteFactory.load(receiver.encode());
  expect(reopened.materializeHistoricalState(token)).toEqual(initial);
  expect(projectOrigins(reopened)).toEqual(projectOrigins(author));
  expect(reopened.effects()).toEqual(author.effects());
});
