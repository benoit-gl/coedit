import { expect, it } from "vitest";
import { bindQualificationCandidate } from "./step3-unit10-lifecycle-recovery.mjs";
import { createAutomergeImmutableRunCarrierFactory } from "../qualification/step3/immutableRuns/automergeCarrier.ts";
import { createAutomergeIntegratedDocumentCarrierFactory } from "../qualification/step3/integrated/automergeIntegratedDocumentCarrier.ts";

it("binds a published writer to the injected runtime, exact genesis and requested frontier", () => {
  const codec = { encode: (v) => v, decode: (v) => v };
  const compare = (a, b) => a.localeCompare(b);
  const ordering = { compare, comparePrimary: compare };
  const factory = (openActor, versionedParagraphJoins = true) =>
    createAutomergeImmutableRunCarrierFactory(codec, ordering, {
      versionedParagraphJoins,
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
    settings: ["settings", 2, 512],
  });
  expect(() => binding.verify(writer, initialHeads, "22".repeat(16))).toThrow(
    /writer identity/,
  );
  writer.applyChange({ context: { actorId: "alice", effectId: "advance" } });
  expect(() => binding.verify(writer, initialHeads)).toThrow(/native frontier/);
  const legacy = factory(undefined, false).create(root);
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
