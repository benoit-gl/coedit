# ADR 0012 — Select Yjs command bytes and Fugue at Gate B

**Status:** Accepted

**Date:** 2027-01-02

**Scope:** Step 3 unit 12. This completes the carrier comparison in [ADR 0001](0001-collaborative-content-provenance-history.md),
chooses an implementation of [ADR 0007](0007-structural-position-allocator-abstraction.md), applies
[ADR 0008](0008-capacity-contract-maturity.md) and resolves the replacement questions left by
[ADR 0010](0010-typed-inline-content-payloads.md).

## Decision

Use **Yjs 13.6.32 with immutable command bytes** for the collaborative core and **Fugue 3.0.0**
for structural positions. Step 4 implements this choice behind the existing private boundaries.
The [plan](../../SCAFFOLDING_PLAN.md#continuous-typing-optimization-and-acceptance) requires a separate
optimization unit before production acceptance. Uninterrupted local feedback remains a **failed** requirement.

## Why this representation

The [original comparison](../../qualification/step3/comparison/UNIT11_RESULTS.md) and
[ordinary Yjs probe](../../qualification/step3/comparison/evidence/unit10b/README.md) did not qualify
a live replacement policy and all required copy paths together. The [integrated comparison](../../qualification/step3/comparison/UNIT11B_MECHANISMS.md)
exercised both byte layouts with those mechanisms. The choice is specific to that representation.

Yjs stores an immutable command as one binary map entry. Coedit owns the causal relationships,
attributed runs, placement, replacement registers and projection. This lets the ordinary path publish
an edit incrementally, with no preparation gesture or editor repair. The
[private contract](../MVP_IMPLEMENTATION_SPEC.md#6-carrier-qualification-and-selected-collaborative-core)
keeps the native document, recovery journal and disposable indexes behind the adapter.

The [selection rule](../MVP_VERIFICATION_PLAN.md#67-structural-carrier-qualification) favors working
incremental Yjs unless Automerge materially reduces custom machinery. Automerge 3.4.1 offers native
heads, synchronization and more compact retained state. With 5,000 prior edits the final
[encoded samples](../../qualification/step3/comparison/UNIT11B_MECHANISMS.md#retained-material)
were about 8 MB for Automerge and 32 MB for Yjs. Both took tens of seconds to reopen after restore.
Automerge still needed the same semantic machinery, plus native metadata validation and join handling.
Its advantages did not offset that integration cost. Yjs retains its own client traversal, causal indexing,
update recovery and storage costs. Neither route removes the need to bound work on the editor thread.

In the final [paired campaign](../../qualification/step3/comparison/UNIT11B_RESULTS.md), Yjs published
sooner in 83 of 84 pairs and refreshed sooner in all 56 incoming pairs by median difference. Visible
feedback was much closer. Three Yjs revisions and one Automerge revision missed distinct frames among
37,800 local inputs each. No key was lost. The [controls](../../qualification/step3/comparison/FOUR_WAY_RESULTS.md)
and [renderer traces](../../qualification/step3/comparison/RENDERER_RESULTS.md) show long frames on both
integrated paths and major collection pauses even with writes held. The traces cannot establish the
allocation trigger or explain every earlier stall. Choosing the path with fewer misses in one run would
leave the same risk. Reopen the choice if a carrier constraint prevents uninterrupted typing.

The [dependency review](../../qualification/step3/comparison/UNIT11_RESULTS.md#dependency-and-integration-review)
covers versions, licenses and redistribution obligations. Retain the MIT notices for Yjs and lib0 and
review Fugue's Unlicense terms for distribution. Yjs v14 awaits stable requalification. Loro was a
reference benchmark only. Keep the alternatives in qualification for reproducing the comparison and
the Step 4 controls. Remove unused candidates when that purpose ends.

## Choices supported by the fixtures

- **Placement.** In the [narrowed gap](../../qualification/step3/comparison/UNIT11_RESULTS.md#concurrent-runs-after-gap-narrowing),
  local dense and fractional indexing each misplaced seven of eight children. Normalizing positions
  preserved those errors. Fugue preserved all eight pairs, including the
  [integrated insert and move cases](../../qualification/step3/immutableRuns/fugueIntegration.test.ts).
  Its keys grow in narrow intervals. [Allocator policy](../STRUCTURAL_POSITION_ALLOCATOR.md#8-selection-record)
  retains collision handling and measured limits.
- **Replacement.** Use the greatest serialized actor/effect pair among causally maximal replacements.
  Edits stay with their source generation. The [live register cases](../../qualification/step3/immutableRuns/commandRegisters.test.ts)
  establish this ranking even when a later write displaces only one rival. The earlier minimum-rank
  capture probe did not establish that live behavior. Transferring offsets to a different payload
  could change unrelated material. Preserve losing material for History under the
  [payload contract](../INLINE_CONTENT_PAYLOADS.md#10-convergence-of-whole-payload-replacement).
  The [media fixtures](../../qualification/step3/immutableRuns/commandMedia.test.ts) cover exact well-formed
  UTF-16 on both labels and atomic refusal at unsupported surrogate boundaries.
- **Admission.** Select whole-request staging against a supplied allowance and independent limits for
  private fragment length, span count and decoded text. The [admission evidence](../../qualification/step3/comparison/UNIT11B_MECHANISMS.md#payload-and-clipboard)
  shows atomic refusal and fallback. Normal successful allocation gives no evidence of safe exhaustion.
  A fixed fixture ceiling would exclude valid work without establishing safety. The
  [payload](../INLINE_CONTENT_PAYLOADS.md#131-payload-admission) and
  [clipboard](../FINE_GRAINED_TEXT_AND_ORIGIN.md#6-clipboard-contract) owners specify the checks and failure paths.

## Evidence boundaries

The [common evidence](../../qualification/step3/comparison/UNIT11B_MECHANISMS.md#common-evidence)
covers the exercised cases. Some fixtures isolate one mechanism. Most common tests use local dense
positions, while the placement and timing runs exercise Fugue. The full mounted composition and cut
fixture checks Origin IDs. The incremental typing and private copy fixtures separately check event
attribution. Step 4 must repeat the regressions on the combined production path.

Ordinary delivery of some multi-target edits and retained copies can still require staged replay.
Measure those as ordinary work. The [paragraph cases](../../qualification/step3/comparison/UNIT11B_MECHANISMS.md#reopening-after-a-concurrent-paragraph-edit)
leave direct erasure of routed source units from the destination generation unsupported and general
split affinity open. Resolve these before relying on general paragraph editing. Qualification captures
and reloads exercise historical and portable surrogates. The decision leaves production media processing
to Step 4, permanent Versions to Step 5, Range lineage to Gate C, portable encoding to Step 8 and network
admission to the pre-network gate.
