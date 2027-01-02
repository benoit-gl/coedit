import { expect, it } from "vitest";
import { parseBlockId } from "../../domain/index.js";
import { genesis } from "./yjsCommandCarrier.js";
import { prepareRecordPacksV1 } from "./packedRecordStore.js";
import { ImmutableRunProtocolV1 } from "./protocol.js";

it("reuses only the exact immutable entry inside the packer and protocol", () => {
  const entry = genesis(parseBlockId(crypto.randomUUID()), crypto.randomUUID());
  const other = genesis(parseBlockId(crypto.randomUUID()), crypto.randomUUID());
  for (const read of [
    (e: typeof entry) => prepareRecordPacksV1([e])[0]!.entries[0],
    (e: typeof entry) =>
      ImmutableRunProtocolV1.validate([e]).canonicalEntries[0],
  ]) {
    expect(read(entry)?.record).toBe(entry.record);
    const copied = Object.freeze({ ...entry, record: other.record });
    expect(read(copied)).toEqual(entry);
    expect(read(copied)).not.toBe(copied);
    expect(() =>
      read(Object.freeze({ ...entry, key: entry.key + " " })),
    ).toThrow();
  }
});
