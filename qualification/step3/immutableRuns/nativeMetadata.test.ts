import * as A from "@automerge/automerge";
import { describe, expect, it, vi } from "vitest";

import {
  parseBlockId,
  parseInlineContentId,
} from "../../../src/domain/index.js";
import { createAutomergeImmutableRunCarrierFactory } from "./automergeCarrier.js";
import { AutomergeImmutableRunDocument } from "./nativeDocument.js";
import { ImmutableRunProtocolV1 } from "./protocol.js";

vi.mock("@automerge/automerge", async (importOriginal) => {
  const actual = await importOriginal<typeof A>();
  return {
    ...actual,
    diff: vi.fn(actual.diff),
    from: vi.fn(actual.from),
  };
});

const root = parseBlockId("e8000000-0000-4000-8000-000000000001");
const inline = parseInlineContentId("e8000000-0000-4000-8000-000000000002");
const origin = { kind: "human", id: "author" } as const;
const codec = {
  encode: (v: string): string => v,
  decode: (v: string): string => v,
};
const compare = (a: string, b: string): -1 | 0 | 1 =>
  a < b ? -1 : a > b ? 1 : 0;
const factory = createAutomergeImmutableRunCarrierFactory(
  codec,
  { compare, comparePrimary: compare },
  { purePositionDecoder: true },
);
interface Raw extends Record<string, unknown> {
  semanticRoot: Record<string, boolean>;
  descriptors: Record<string, Record<string, boolean>>;
}

function expectNativeRoot(encoded: Uint8Array): void {
  const raw = A.load<Raw>(encoded);
  const view = A.view(raw, A.getHeads(raw));
  const native = AutomergeImmutableRunDocument.load(encoded);
  expect(JSON.stringify(native.activate().root)).toBe(
    Object.keys(view.semanticRoot)[0],
  );
}

describe("immutable-run cold native metadata projection", () => {
  it("validates the source protocol once per cold activation", () => {
    const carrier = factory.create(root);
    carrier.applyChange({
      context: { actorId: "author", effectId: "command" },
    });
    const encoded = carrier.encode();
    const validate = vi.spyOn(ImmutableRunProtocolV1, "validate");
    try {
      const native = AutomergeImmutableRunDocument.load(encoded);
      const activation = native.activate();
      expect(native.activate()).toBe(activation);
      expect(validate).toHaveBeenCalledTimes(1);
    } finally {
      validate.mockRestore();
    }
  });

  it("uses complete causal root overwrites without replaying unrelated record patches", () => {
    const carrier = factory.create(root);
    for (let index = 0; index < 8; index++)
      carrier.applyChange({
        context: { actorId: "author", effectId: String(index) },
      });
    const encoded = carrier.encode();
    vi.mocked(A.diff).mockClear();
    expectNativeRoot(encoded);
    // Bootstrap has no previously validated metadata; the eight single-parent
    // record/root-only changes prove their complete overwrite from native pred.
    expect(A.diff).toHaveBeenCalledTimes(1);
  });

  it("retains capture metadata through the native diff fallback and following overwrite", () => {
    const carrier = factory.create(root);
    carrier.applyChange({ context: { actorId: "author", effectId: "before" } });
    const token = carrier.captureHistoricalState();
    carrier.applyChange({ context: { actorId: "author", effectId: "after" } });
    vi.mocked(A.diff).mockClear();
    const reopened = factory.load(carrier.encode());
    expect(reopened.materializeHistoricalState(token).rootId).toBe(root);
    expect(A.diff).toHaveBeenCalledTimes(2);
  });

  it("uses the native winner when root predecessor coverage is incomplete", () => {
    const carrier = factory.create(root);
    const before = A.load<Raw>(carrier.encode());
    carrier.applyChange({ context: { actorId: "author", effectId: "one" } });
    const change = A.decodeChange(
      A.getChanges(before, A.load(carrier.encode()))[0]!,
    );
    const altered = A.encodeChange({
      ...change,
      ops: change.ops.map((op) =>
        op.obj === "_root" && op.key === "semanticRoot"
          ? { ...op, pred: [] }
          : op,
      ),
    });
    const [raw] = A.applyChanges(A.clone(before), [altered]);
    expect(Object.keys(A.getConflicts(raw, "semanticRoot")!)).toHaveLength(2);
    vi.mocked(A.diff).mockClear();
    expectNativeRoot(A.save(raw));
    expect(A.diff).toHaveBeenCalledTimes(2);
  });

  it("uses the native descriptor winner even when the first dependency lost", async () => {
    const actual = await vi.importActual<typeof A>("@automerge/automerge");
    // Stable native hashes make the first dependency lose the descriptor.
    let sequence = 1;
    const uuids = vi
      .spyOn(crypto, "randomUUID")
      .mockImplementation(
        () =>
          `e9000000-0000-4000-8000-${(sequence++).toString(16).padStart(12, "0")}`,
      );
    const clock = vi.spyOn(Date, "now").mockReturnValue(1_700_000_000_000);
    try {
      vi.mocked(A.from).mockImplementationOnce((value) =>
        actual.from(value, "01"),
      );
      const base = factory.create(root);
      base.applyChange({
        context: { actorId: "author", effectId: "seed" },
        inlineContents: [{ inlineContentId: inline, blockId: root }],
        payloads: [
          {
            kind: "replace-text",
            inlineContentId: inline,
            mediaType: "text/plain",
            text: "base",
            origin,
          },
        ],
      });
      const saved = base.encode();
      // Pin the actual writer IDs, independently of how native bytes are decoded.
      const branch = (openActor: string) =>
        createAutomergeImmutableRunCarrierFactory(
          codec,
          { compare, comparePrimary: compare },
          { purePositionDecoder: true, openActor },
        ).load(saved);
      const left = branch("02");
      const right = branch("03");
      for (const [carrier, text] of [
        [left, "left"],
        [right, "right"],
      ] as const) {
        carrier.applyChange({
          context: { actorId: text, effectId: "replacement" },
          payloads: [
            {
              kind: "replace-text",
              inlineContentId: inline,
              mediaType: "text/plain",
              text,
              origin,
            },
          ],
        });
      }
      const leftBytes = left.encode();
      const rightBytes = right.encode();
      const merged = A.merge(A.load<Raw>(leftBytes), A.load<Raw>(rightBytes));
      const heads = A.getHeads(merged);
      expect(heads).toHaveLength(2);
      const winner = Object.keys(merged.descriptors[inline]!)[0];
      const first = A.view(merged, [heads[0]!]);
      expect(Object.keys(first.descriptors[inline]!)[0]).not.toBe(winner);
      const expected =
        winner === Object.keys(A.load<Raw>(leftBytes).descriptors[inline]!)[0]
          ? "left"
          : "right";

      left.mergeEncoded(rightBytes);
      expectNativeRoot(left.encode());
      for (const reopened of [
        left,
        factory.load(left.encode()),
        factory.load(A.save(merged)),
      ]) {
        expect(reopened.snapshot().payloads.get(inline)).toMatchObject({
          text: expected,
        });
        const range = reopened.readOrdinaryTextRange(inline, 0, 0)!;
        reopened.applyOrdinaryChange(
          {
            context: { actorId: "editor", effectId: "following" },
            payloads: [
              {
                kind: "insert-text",
                inlineContentId: inline,
                offset: 0,
                text: "!",
                origin,
              },
            ],
          },
          range.revision,
        );
        expect(reopened.snapshot().payloads.get(inline)).toMatchObject({
          text: `!${expected}`,
        });
      }
    } finally {
      clock.mockRestore();
      uuids.mockRestore();
    }
  });
});
