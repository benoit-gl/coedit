import { expect, it } from "vitest";
import {
  bindQualificationCandidate,
  qualificationCandidateSha256,
} from "./step3-unit10-lifecycle-recovery.mjs";
import { createAutomergeImmutableRunCarrierFactory } from "../qualification/step3/immutableRuns/automergeCarrier.ts";
import { createAutomergeIntegratedDocumentCarrierFactory } from "../qualification/step3/integrated/automergeIntegratedDocumentCarrier.ts";

it("binds a published writer to the injected runtime, exact genesis and requested frontier", () => {
  const codec = { encode: (v) => v, decode: (v) => v };
  const compare = (a, b) => a.localeCompare(b);
  const ordering = { compare, comparePrimary: compare };
  const factory = (openActor, paragraphRoutingVersion = 3) =>
    createAutomergeImmutableRunCarrierFactory(codec, ordering, {
      paragraphRoutingVersion,
      purePositionDecoder: true,
      openActor,
    });
  const root = "de000000-0000-4000-8000-000000000001";
  const actor = "11".repeat(16);
  const seed = factory().create(root);
  const binding = bindQualificationCandidate(seed, factory);
  const initial = seed.encode(),
    initialHeads = seed.native.heads();
  const writer = binding.factory(actor).load(initial);
  expect(binding.verify(writer, initialHeads, actor)).toMatchObject({
    actualHeads: initialHeads,
    settings: ["settings", 3, 512],
  });
  expect(() => binding.verify(writer, initialHeads, "22".repeat(16))).toThrow(
    /writer identity/,
  );
  writer.applyChange({ context: { actorId: "alice", effectId: "advance" } });
  expect(() => binding.verify(writer, initialHeads)).toThrow(/native frontier/);
  const legacy = factory(undefined, 2).create(root);
  expect(() => bindQualificationCandidate(legacy, factory)).toThrow(
    /versioned genesis/,
  );
  expect(() => binding.verify(legacy, legacy.native.heads())).toThrow(
    /genesis Ref/,
  );
  const other = createAutomergeIntegratedDocumentCarrierFactory(
    codec,
    ordering,
  ).create(root);
  expect(() => binding.verify(other, initialHeads)).toThrow(
    /different carrier implementation/,
  );
});

it("binds the long lifecycle prerequisites to the selected layout", () => {
  const manifest = {
    sources: [{ path: "qualification/fixture.ts", sha256: "same" }],
  };
  const guarded = qualificationCandidateSha256(
    manifest,
    "step3-immutable-runs-deferred-pair-v1",
  );
  const bytes = qualificationCandidateSha256(
    manifest,
    "step3-immutable-runs-command-bytes-v1",
  );
  expect(guarded).not.toBe(bytes);
});
