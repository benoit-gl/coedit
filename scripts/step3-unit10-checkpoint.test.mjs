import { encodeChangeMessageV1 } from "../qualification/step3/immutableRuns/changeMessageRecords.ts";
import { prepareRecordPacksV1 } from "../qualification/step3/immutableRuns/packedRecordStore.ts";
import { beforeAll, describe, expect, it, vi } from "vitest";
import * as A from "@automerge/automerge";
import { createAutomergeImmutableRunCarrierFactory } from "../qualification/step3/immutableRuns/automergeCarrier.ts";
import { validateImmutableRunCommandsReferenceV1 } from "../qualification/step3/immutableRuns/commands.ts";
import { AutomergeImmutableRunDocument as Native } from "../qualification/step3/immutableRuns/nativeDocument.ts";
import { commitRecordV1 as commitRecord } from "../qualification/step3/immutableRuns/record.ts";
import {
  checkpoint,
  recover,
  validatorVersion,
} from "./step3-unit10-checkpoint.mjs";
import {
  heads,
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
const issue = (point) => ({
  bytes: checkpoint({ Native, nativeBytes: point.bytes }),
  heads: point.heads,
  validatorVersion,
});
let f, prefix;
beforeAll(() => {
  f = makeFixture({ factory, Native, commitRecord });
  prefix = issue(f.prefix);
});

function open(nativeBytes, local = prefix, source = "local") {
  const publications = [];
  const active = factory().load(f.prefix.bytes);
  const before = active.encode();
  const revision = active.readOrdinaryTextRange(inline, 0, 0).revision;
  const result = recover({
    nativeBytes,
    factory,
    active,
    source,
    checkpoint: local,
    publish: (state) => publications.push(state),
  });
  expect(active.encode()).toEqual(before);
  expect(active.readOrdinaryTextRange(inline, 0, 0).revision).toBe(revision);
  expect(publications).toHaveLength(result.status === "editable" ? 1 : 0);
  return { ...result, ...publications[0] };
}

describe("unit 10 local checkpoint", () => {
  it("reuses only the receiver's last checked frontier for a live old-fork merge", () => {
    const writer = open(f.end.bytes).carrier;
    const before = writer.encode();
    expect(() => writer.mergeEncoded(f.bad.bytes)).toThrow(
      /Authored run differs/,
    );
    expect(writer.encode()).toEqual(before);
    const provider = writer.native.activate().provider;
    const calls = vi.spyOn(Object.getPrototypeOf(provider), "authoredBase");
    try {
      writer.mergeEncoded(f.bob.bytes);
      const checked = calls.mock.calls.map(([ref]) => JSON.stringify(ref));
      const admitted = writer.native
        .activate()
        .entries.filter(
          (e) =>
            e.record[3] === "manifest" &&
            checked.includes(JSON.stringify(e.ref)),
        );
      expect(admitted.map((e) => e.record[7])).toEqual([["bob", "offline"]]);
      calls.mockClear();
      writer.mergeEncoded(f.bob.bytes);
      expect(calls).not.toHaveBeenCalled();
    } finally {
      calls.mockRestore();
    }
    expect(material(factory().load(writer.encode()))).toEqual(material(writer));
  });

  it("refuses a conflicting genesis root and smuggled capture before issuing a receipt", () => {
    const raw = A.load(f.seed.bytes);
    const genesis = A.decodeChange(A.getAllChanges(raw)[0]);
    const initial = A.view(raw, [genesis.hash]);
    const donor = factory().load(f.prefix.bytes);
    donor.captureHistoricalState();
    const captures = A.toJS(A.load(donor.encode())).captures;
    expect(Object.keys(captures)).toHaveLength(1);
    for (const extra of [
      { rootBlock: { "ef000000-0000-4000-8000-000000000099": true } },
      { captures },
    ]) {
      const altered = A.change(
        A.init(),
        { message: genesis.message ?? "" },
        (draft) => {
          Object.assign(draft, A.toJS(initial), extra);
        },
      );
      const bytes = A.save(altered);
      expect(open(bytes, undefined, "fresh-import")).toMatchObject({
        status: "recovery-error",
        detail: expect.stringMatching(/genesis/i),
      });
      expect(() => issue({ bytes })).toThrow(/genesis/i);
    }
  });

  it("rejects user and derived effects in synthetic genesis before checkpointing", () => {
    const genesis = A.decodeChange(A.getAllChanges(A.load(f.seed.bytes))[0]);
    const old = Native.load(
      A.save(A.clone(A.view(A.load(f.seed.bytes), [genesis.hash]))),
    ).activate().entries[0];
    for (const context of [
      { effectId: "seed", actorId: "alice" },
      {
        effectId: "bootstrap",
        actorId: "bootstrap",
        source: { kind: "restore", reference: "missing" },
      },
    ]) {
      const record = [...old.record];
      record[10] = [...old.record[10]];
      record[7] = [context.actorId, context.effectId];
      record[10][3] = JSON.stringify(context);
      const replacement = commitRecord(record);
      const change = A.encodeChange({
        ...genesis,
        message: genesis.message
          ? encodeChangeMessageV1(prepareRecordPacksV1([replacement]))
          : genesis.message,
        ops: genesis.ops.map((op) =>
          op.key === old.key
            ? { ...op, key: replacement.key }
            : op.key === JSON.stringify(old.ref)
              ? { ...op, key: JSON.stringify(replacement.ref) }
              : op,
        ),
      });
      const [changed] = A.applyChanges(A.init(), [change]);
      const bytes = A.save(changed);
      expect(open(bytes, undefined, "fresh-import").detail).toMatch(
        /synthetic genesis/,
      );
      expect(() => issue({ bytes })).toThrow(/synthetic genesis/);
    }
  });

  it("reserves an ordered ID without changing heads and keeps it through delivery", () => {
    const bytes = f.seed.bytes;
    const base = A.load(bytes);
    const count = A.stats(base).numActors;
    const first = open(bytes, issue(f.seed)).carrier;
    const second = factory().load(bytes);
    const id = (writer) => A.getActorId(writer.native.document);
    const actor = id(first);
    expect(actor.slice(0, 14)).toBe(count.toString(16).padStart(14, "0"));
    expect(id(second)).not.toBe(actor);
    expect(id(second).slice(0, 14)).toEqual(actor.slice(0, 14));
    expect(heads(first.encode())).toEqual(f.seed.heads);
    expect(A.stats(first.native.document).numActors).toBe(count);
    for (const [i, peer] of [first, second].entries()) {
      peer.applyChange({ context: { actorId: "author", effectId: String(i) } });
      const delta = A.getChanges(base, peer.native.document);
      expect(delta).toHaveLength(1);
      expect(A.decodeChange(delta[0]).actor).toBe(id(peer));
    }
    first.mergeEncoded(second.encode());
    first.mergeEncoded(second.encode());
    expect(id(first)).toBe(actor);
    const prior = A.load(first.encode());
    first.applyChange({ context: { actorId: "author", effectId: "after" } });
    expect(
      A.decodeChange(A.getChanges(prior, first.native.document)[0]).actor,
    ).toBe(actor);
    expect(material(factory().load(first.encode()))).toEqual(material(first));
  });

  it("refuses queued changes with a missing dependency before activation or merge", () => {
    const tip = A.getAllChanges(A.load(f.end.bytes)).at(-1);
    const input = new Uint8Array(f.prefix.bytes.length + tip.length);
    input.set(f.prefix.bytes);
    input.set(tip, f.prefix.bytes.length);
    expect(heads(input)).toEqual(f.prefix.heads);
    expect(A.getMissingDeps(A.load(input), [])).toEqual(f.middle.heads);

    for (const source of ["local", "fresh-import"]) {
      expect(open(input, prefix, source)).toMatchObject({
        status: "recovery-error",
        code: "invalid-recovery",
        detail: expect.stringMatching(/missing native dependencies/i),
        trace: { reused: [], validated: [], generated: [] },
      });
    }
    expect(() => issue({ bytes: input })).toThrow(
      /missing native dependencies/i,
    );
    expect(() => factory().load(input)).toThrow(/missing native dependencies/i);
    const live = factory().load(f.prefix.bytes);
    const before = live.encode();
    expect(() => live.mergeEncoded(input)).toThrow(
      /missing native dependencies/i,
    );
    expect(live.encode()).toEqual(before);
    expect(material(live)).toEqual(f.prefix.expected);
  });

  it("keeps restored authored bases and outputs immutable for repeated validation", () => {
    const { carrier, trace } = open(f.end.bytes);
    expect(trace.reused).toHaveLength(1);
    const { protocol, provider } = carrier.native.activate();
    const seed = protocol.canonicalEntries.find(
      ({ record }) => record[3] === "manifest" && record[7]?.[1] === "seed",
    );
    const { semanticRoot } = provider.authoredBase(seed.ref);
    const outputs = provider.authoredOutputs(seed.ref);
    expect(Reflect.set(outputs, "structural", [])).toBe(false);
    const checkFrozen = (value) => {
      if (!Array.isArray(value)) return;
      expect(Reflect.set(value, "0", "forged")).toBe(false);
      expect(Object.isFrozen(value)).toBe(true);
      for (const item of value) checkFrozen(item);
    };
    checkFrozen(semanticRoot);
    checkFrozen(outputs.structural);
    checkFrozen(outputs.descriptors);
    expect(() =>
      validateImmutableRunCommandsReferenceV1(protocol, provider),
    ).not.toThrow();
  });

  it("issues a reusable checkpoint at exactly two ordinary tips", () => {
    const bytes = A.save(A.merge(A.load(f.prefix.bytes), A.load(f.bob.bytes)));
    expect(heads(bytes)).toHaveLength(2);
    const settled = open(bytes).carrier.encode();
    expect(heads(settled)).toEqual(heads(bytes));
    const local = issue({ bytes, heads: heads(bytes) });
    const resumed = open(settled, local);
    expect(resumed.trace.validated).toEqual([]);
    expect(material(resumed.carrier)).toEqual(f.merged.expected);
  });

  it("rejects duplicate or nonmaximal Version heads without changing the live carrier", () => {
    const r = open(f.end.bytes);
    const before = r.carrier.encode();
    const [tip] = f.end.heads;
    for (const heads of [
      [tip, tip],
      [tip, ...f.prefix.heads],
    ]) {
      expect(() => r.materialize(heads)).toThrow(/exact native frontier/);
    }
    expect(r.carrier.encode()).toEqual(before);
    expect(material(r.materialize(f.end.heads))).toEqual(f.end.expected);
  });

  it("advances a single ordinary view and keeps earlier Versions detached", () => {
    const input = f.end.bytes.slice();
    const r = open(input, { ...prefix, bytes: prefix.bytes.slice() });
    expect(r.status).toBe("editable");
    expect(r.trace.reused).toEqual([
      { heads: f.prefix.heads, validatorVersion },
    ]);
    expect(r.trace.validated).toEqual([
      { hash: f.middle.heads[0], deps: f.prefix.heads },
      { hash: f.end.heads[0], deps: f.middle.heads },
    ]);
    expect(r.trace.reconstructed).toEqual([f.prefix.heads]);
    input.fill(0);
    expect(material(r.carrier)).toEqual(f.end.expected);
    r.carrier.applyChange({ context: { actorId: "alice", effectId: "later" } });
    expect(material(r.materialize(f.middle.heads))).toEqual(f.middle.expected);
    expect(material(r.materialize(f.end.heads))).toEqual(f.end.expected);
  });
  it("uses the old fork's dependencies even when a later base makes a false offset plausible", () => {
    const branched = open(f.merged.bytes);
    expect(material(branched.carrier)).toEqual(f.merged.expected);
    expect(branched.trace.reconstructed).toContainEqual(f.seed.heads);
    expect(material(branched.materialize(f.bob.heads))).toEqual(f.bob.expected);
    for (const source of ["local", "fresh-import"]) {
      const bad = open(f.malformed, prefix, source);
      expect(bad.status).toBe("recovery-error");
      expect(bad.detail).toMatch(/Authored run differs/);
      expect(bad.trace.validated.map((c) => c.hash)).toContain(
        heads(f.bad.bytes)[0],
      );
      expect(bad.trace.reconstructed).toContainEqual(f.seed.heads);
      expect(bad.trace.generated).toEqual([]);
    }
    expect(() => issue({ bytes: f.malformed })).toThrow(/Authored run differs/);
  });
  it("retains the original two-tip frontier when the writable carrier advances", () => {
    const input = A.save(A.merge(A.load(f.prefix.bytes), A.load(f.bob.bytes)));
    const r = open(input);
    expect(r.status).toBe("editable");
    const original = heads(input);
    expect(original).toHaveLength(2);
    const before = r.materialize(original);
    expect(heads(before.encode())).toEqual(original);
    expect(before.applyChange).toBeUndefined();
    const settled = heads(r.carrier.encode());
    expect(settled).toEqual(original);
    expect(r.trace.generated).toEqual([]);
    r.carrier.applyChange({
      context: { actorId: "alice", effectId: "post-join" },
    });
    before.encode().fill(0);
    for (const version of [before, r.materialize(original)]) {
      expect(heads(version.encode())).toEqual(original);
      expect(material(version)).toEqual(f.merged.expected);
    }
    const read = r.materialize(settled);
    expect(heads(read.encode())).toEqual(settled);
    expect(material(read)).toEqual(f.merged.expected);
  });

  it("settles concurrent captures once without a second untraced full activation", () => {
    const left = factory().load(f.prefix.bytes);
    const right = factory().load(f.prefix.bytes);
    const tokens = [
      left.captureHistoricalState(),
      right.captureHistoricalState(),
    ];
    const input = A.save(
      A.merge(A.load(left.encode()), A.load(right.encode())),
    );
    const activate = vi.spyOn(Native.prototype, "activate");
    let r;
    try {
      // One activation object per native document, including the active control.
      r = open(input);
      expect(r.status).toBe("editable");
      const activations = activate.mock.results.map(({ value }) => value);
      expect(new Set(activations).size).toBe(2);
    } finally {
      activate.mockRestore();
    }
    expect(r.trace.validated).toHaveLength(2);
    expect(r.trace.generated).toHaveLength(1);
    expect([...r.trace.generated[0].deps].sort()).toEqual(heads(input));
    const read = r.materialize([r.trace.generated[0].hash]);
    const original = r.materialize(heads(input));
    expect(heads(original.encode())).toEqual(heads(input));
    for (const version of [original, read])
      for (const token of tokens)
        expect(version.materializeHistoricalState(token)).toEqual(
          left.snapshot(),
        );
  });

  it("separates idempotent delivery from two native authors of one manifest", () => {
    const same = A.save(
      A.merge(A.load(f.prefix.bytes), A.load(f.prefix.bytes)),
    );
    expect(material(open(same).carrier)).toEqual(f.prefix.expected);
    const entries = Native.load(f.prefix.bytes)
      .activate()
      .entries.filter((entry) => entry.record[7]?.[1] === "prefix");
    const second = Native.load(f.seed.bytes, f.actors.bob);
    second.publish({
      entries,
      manifest: entries.find((entry) => entry.record[3] === "manifest"),
      nativeDelta: { structural: [], descriptors: [] },
      cacheReplay: { assertCurrent() {}, commit() {} },
    });
    const duplicate = A.save(
      A.merge(A.load(f.prefix.bytes), A.load(second.encode())),
    );
    expect(heads(duplicate)).toHaveLength(2);
    for (const source of ["fresh-import", "local"]) {
      const result = open(duplicate, prefix, source);
      expect(result.status).toBe("recovery-error");
      expect(result.detail).toMatch(/multiple native changes/);
    }
    expect(() => issue({ bytes: duplicate })).toThrow(
      /multiple native changes/,
    );
  });

  it("rejects corrupted, relabelled and non-ancestor receipts and ignores hints on import", () => {
    const altered = prefix.bytes.slice();
    altered[altered.length - 1] ^= 1;
    for (const local of [
      { ...prefix, bytes: altered },
      { ...prefix, validatorVersion: "other" },
      { ...prefix, heads: f.seed.heads },
      issue(f.bob),
      {
        ...prefix,
        bytes: Native.checkpoint(f.middle.bytes, {}, validatorVersion),
        heads: f.middle.heads,
      },
    ]) {
      expect(open(f.end.bytes, local)).toMatchObject({
        status: "recovery-error",
        trace: { reused: [] },
      });
    }
    const fresh = open(f.end.bytes, prefix, "fresh-import");
    expect(fresh.trace.reused).toEqual([]);
    expect(fresh.trace.validated.map((c) => c.hash)).toEqual(
      A.getAllChanges(A.load(f.end.bytes)).map(
        (change) => A.decodeChange(change).hash,
      ),
    );
    expect(material(fresh.carrier)).toEqual(f.end.expected);
  });
  it("preserves capture provenance across an empty suffix and a later restore", () => {
    const live = factory().load(f.prefix.bytes);
    const token = live.captureHistoricalState();
    const bytes = live.encode();
    const local = issue({ bytes, heads: heads(bytes) });
    const same = open(bytes, local);
    expect(same.trace.validated).toEqual([]);
    expect(material(same.carrier)).toEqual(f.prefix.expected);
    live.applyChange({ context: { actorId: "alice", effectId: "advance" } });
    live.restoreHistoricalState(token, {
      actorId: "alice",
      effectId: "restore",
      source: { kind: "restore", reference: token },
    });
    const resumed = open(live.encode(), local);
    expect(resumed.status).toBe("editable");
    expect(material(resumed.carrier)).toEqual(material(live));
    expect(resumed.carrier.materializeHistoricalState(token)).toEqual(
      live.materializeHistoricalState(token),
    );
  });
});
