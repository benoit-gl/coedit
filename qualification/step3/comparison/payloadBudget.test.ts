import { expect, test } from "vitest";

import {
  parseBlockId,
  parseInlineContentId,
} from "../../../src/domain/index.js";
import {
  commandByteFactory,
  yjsCommandByteFactory,
} from "../immutableRuns/commandByteFixture.js";
import { YjsByteStore } from "../immutableRuns/yjsByteStore.js";
import { AutomergeImmutableRunDocument } from "../immutableRuns/nativeDocument.js";
import { COMMAND_BYTES_LAYOUT_V1 } from "../immutableRuns/changeMessageRecords.js";
import { createAutomergeIntegratedDocumentCarrierFactory } from "../integrated/automergeIntegratedDocumentCarrier.js";
import type {
  IntegratedDocumentCarrier,
  IntegratedPayloadChange,
} from "../integrated/carrier.js";
import { createYjsIntegratedDocumentCarrierFactory } from "../integrated/yjsIntegratedDocumentCarrier.js";
import {
  localDensePositionAllocator as positions,
  type LocalDensePosition,
} from "../structure/localDensePosition.js";

const root = parseBlockId("f7000000-0000-4000-8000-000000000001");
const content = parseInlineContentId("f7000000-0000-4000-8000-000000000002");
const opaque = parseInlineContentId("f7000000-0000-4000-8000-000000000003");
const origin = { kind: "human", id: "author" } as const;
const seed = {
  kind: "replace-text",
  inlineContentId: content,
  mediaType: "text/plain",
  text: "old",
  origin,
} as const;

// Experimental per-request staging budget, supplied by the fixture. Charge incoming
// text as UTF-16 storage and binary values by byte length, including overwritten
// members. This does not predict native heap, journal or decoded object sizes.
function submit(
  carrier: IntegratedDocumentCarrier<LocalDensePosition>,
  payloads: readonly IntegratedPayloadChange[],
  availableBytes: number,
): "capacity" | "published" {
  if (!Number.isSafeInteger(availableBytes) || availableBytes < 0)
    throw new RangeError("Invalid budget");
  let remaining = availableBytes;
  for (const op of payloads) {
    const charge =
      op.kind === "replace-opaque"
        ? op.bytes.byteLength
        : op.kind === "delete-text"
          ? 0
          : 2 * op.text.length;
    if (charge > remaining) return "capacity";
    remaining -= charge;
  }
  carrier.applyChange({
    payloads,
    context: { actorId: "writer", effectId: "batch" },
  });
  return "published";
}

for (const factory of [
  createYjsIntegratedDocumentCarrierFactory(positions, positions),
  createAutomergeIntegratedDocumentCarrierFactory(positions, positions),
  commandByteFactory,
  yjsCommandByteFactory,
]) {
  const label =
    factory === commandByteFactory || factory === yjsCommandByteFactory
      ? `${factory.candidate} command-bytes`
      : factory.candidate;
  test(`${label} refuses the whole batch before publication and retries with sufficient space`, () => {
    const carrier = factory.create(root);
    carrier.applyChange({
      inlineContents: [content, opaque].map((inlineContentId) => ({
        inlineContentId,
        blockId: root,
      })),
      payloads: [
        seed,
        {
          kind: "replace-opaque",
          inlineContentId: opaque,
          mediaType: "application/example",
          bytes: Uint8Array.of(4),
          origin,
        },
      ],
      context: { actorId: "writer", effectId: "seed" },
    });
    const version = carrier.captureHistoricalState();
    const snapshot = carrier.snapshot();
    const effects = carrier.recordedPayloadEffects();
    const encoded = carrier.encode();
    if (factory === yjsCommandByteFactory)
      expect(YjsByteStore.load(encoded).entries().length).toBeGreaterThan(1);
    if (factory === commandByteFactory)
      expect(AutomergeImmutableRunDocument.load(encoded).layout).toBe(
        COMMAND_BYTES_LAYOUT_V1,
      );
    const text = "😀" + "α".repeat(1021);
    const bytes = new Uint8Array(2048).map((_, index) => index % 251);
    const payloads: readonly IntegratedPayloadChange[] = [
      { ...seed, text },
      {
        kind: "insert-text",
        inlineContentId: content,
        offset: text.length,
        text: "!",
        origin,
      },
      {
        kind: "replace-opaque",
        inlineContentId: opaque,
        mediaType: "application/example",
        bytes,
        origin,
      },
    ];
    // Fail at the text replacement, the insertion and the final opaque member.
    for (const budget of [2045, 2047, 4095]) {
      expect(submit(carrier, payloads, budget)).toBe("capacity");
      expect(carrier.encode()).toEqual(encoded);
      expect(carrier.snapshot()).toEqual(snapshot);
      expect(carrier.recordedPayloadEffects()).toEqual(effects);
      expect(carrier.materializeHistoricalState(version)).toEqual(snapshot);
    }
    for (const budget of [4096, 4097]) {
      const writer = budget === 4096 ? carrier : factory.load(encoded);
      expect(submit(writer, payloads, budget)).toBe("published");
      const reloaded = factory.load(writer.encode());
      expect(reloaded.materializeHistoricalState(version)).toEqual(snapshot);
      expect(reloaded.recordedPayloadEffects()).toHaveLength(
        effects.length + 1,
      );
      expect(reloaded.snapshot().payloads.get(content)).toEqual({
        kind: "text",
        mediaType: "text/plain",
        text: text + "!",
        spans: [{ text: text + "!", origin }],
      });
      expect(reloaded.snapshot().payloads.get(opaque)).toEqual({
        kind: "opaque",
        mediaType: "application/example",
        bytes,
        origin,
      });
    }
  });
}
