import { describe, expect, it, vi } from "vitest";
import * as Y from "yjs";
import {
  measureYjsRecordCost,
  observeYjsRecordWork,
  yjsRecordFixtureBytes,
} from "./immutableRecordWork.js";

describe("Yjs 13.6.32 immutable-record native entry gate", () => {
  it("visits the full retained client frontier during one fixed-size warm append", () => {
    const rows = [1, 8, 32, 128].map((clients) =>
      observeYjsRecordWork(clients, 128),
    );
    expect(rows.map((row) => row.priorRecords)).toEqual([128, 128, 128, 128]);
    // Three installed-native getStateVector passes, not a product timing/capacity limit.
    expect(rows.map((row) => row.clientStoreVisits)).toEqual([3, 24, 96, 384]);
    expect(rows.every((row) => row.updateBytes > 0)).toBe(true);
  });

  it("distinguishes retained client growth from record-count growth under one author", () => {
    const rows = [1, 128, 1024].map((records) =>
      observeYjsRecordWork(1, records),
    );
    expect(rows.map((row) => row.clientStoreVisits)).toEqual([3, 3, 3]);
    expect(() => observeYjsRecordWork(0, 128)).toThrow(TypeError);
  });

  it("repeats both scalar controls with one fixed-size byte value per key", () => {
    const byClient = [1, 8, 32, 128].map((clients) =>
      observeYjsRecordWork(clients, 128, "command-bytes"),
    );
    const byRecord = [1, 128, 1024].map((records) =>
      observeYjsRecordWork(1, records, "command-bytes"),
    );
    expect(byClient.map((row) => row.clientStoreVisits)).toEqual([
      3, 24, 96, 384,
    ]);
    expect(byRecord.map((row) => row.clientStoreVisits)).toEqual([3, 3, 3]);
    expect(
      [...byClient, ...byRecord].every(
        (row) => row.updateBytes > yjsRecordFixtureBytes,
      ),
    ).toBe(true);
  });

  it("sends only the new record and reopens the complete state in each layout", () => {
    const scalar = measureYjsRecordCost(8, 128, "boolean");
    const bytes = measureYjsRecordCost(8, 128, "command-bytes");
    expect(yjsRecordFixtureBytes).toBe(3993);
    expect(bytes.stateBeforeBytes).toBeGreaterThan(128 * yjsRecordFixtureBytes);
    expect(bytes.stateGrowthBytes - scalar.stateGrowthBytes).toBe(
      yjsRecordFixtureBytes,
    );
    for (const row of [scalar, bytes]) {
      expect(row.updateBytes).toBe(row.incrementalBytes);
      expect(row.incrementalBytes).toBeLessThan(row.stateAfterBytes);
      expect(row.stateAfterBytes - row.stateBeforeBytes).toBe(
        row.stateGrowthBytes,
      );
      expect(row).not.toHaveProperty("clientStoreVisits");
    }
  });

  it("detects corruption of a prior record even when the key and length survive", () => {
    const changed = new Uint8Array(yjsRecordFixtureBytes);
    changed[changed.length - 1] = 1;
    const read = vi.spyOn(Y.Map.prototype, "get").mockReturnValueOnce(changed);
    try {
      expect(() => measureYjsRecordCost(1, 1, "command-bytes")).toThrow(
        "Incorrect record at record:0",
      );
    } finally {
      read.mockRestore();
    }
  });

  it("rejects dimensions that cannot seed one or more records per client", () => {
    expect(() => measureYjsRecordCost(2, 1, "command-bytes")).toThrow(
      TypeError,
    );
    expect(() => measureYjsRecordCost(1, 1.5, "boolean")).toThrow(TypeError);
  });
});
