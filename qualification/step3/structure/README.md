# Step 3 structural carrier and allocator qualification

Step 4 uses the [shared Fugue allocator](../../../src/carrier/structure/fuguePosition.ts).
Production supplies fresh UUIDs to the same deterministic allocation routine that the fixtures seed.
The comparison below describes the original Step 3 candidates.

This directory contains qualification-only concrete implementations for the second Step 3 merge unit. Production source
owns only the accepted carrier-neutral structural and position-allocation abstractions under `src/carrier`. Production
modules do not import these candidate adapters.

The structural carrier suite runs the same flat-placement, command-to-placement, Block-local payload, liveness,
convergence, collision, normalization, reload, and repeated-move cases against Yjs 13.6.32 and Automerge 3.4.1. Semantic
Block updates use document-unique, never-reused carrier-private liveness tokens so independent updates cannot alias the
same replicated liveness key.

When two replicas independently normalize the same collided insertion boundary, each insertion depends on its local
normalization. The common suite requires convergence, keeps both insertions visible, and verifies the insertion
associated with the winning normalization remains before the normalized Block. It records the other insertion's relative
order as residual concurrent-normalization behavior instead of imposing automatic repair.

The allocator suite compares fractional-indexing 4.0.0, Fugue 3.0.0, and a local dense-order comparison candidate
through the accepted `StructuralPositionAllocator` abstraction. It covers open-interval allocation, ordered runs,
deterministic concurrent ordering, explicit run-interleaving and nested-run projection characterization, codec round
trips, collision normalization, repeated moves with fresh positions, and repeated narrow-gap ordering invariants. The
local candidate is a comparison baseline; its presence is not a selection. Representative growth and exhaustion
measurements belong to the later comparative-evidence merge unit and are not correctness thresholds.

Fugue uses a deterministic full-width UUID-seeded random source during qualification so repeated runs are reproducible
without compressing allocation identity to a smaller seed. This is qualification scaffolding, not a production
randomness choice.

Plain fractional-indexing 4.0.0 is intentionally retained as a qualification candidate rather than silently modified
with candidate-external jitter. Concurrent runs allocated into the same bounds generate the same primary fractional keys
and then use the run UUID only as a deterministic secondary tie-break. The occurrence of primary collisions remains a
characterization result, but nested concurrent runs can interleave so that projected parentage changes. That violates
the mandatory structural parentage invariant, so the plain adapter is not selectable without an additional repair or
protection mechanism. The later comparative-evidence merge unit records reproducible measurements for Gate B.

This merge unit does not select a carrier or position allocator and does not expose any candidate through the public
engine or domain APIs. The integrated collaborative-document foundation now combines structural placement and payload
changes in one native candidate document without claiming the complete Block-local payload/liveness join. The next
integrated structural and payload semantics merge unit completes that join. Separate carrier-lifecycle and
application/editor qualification units follow before comparative evidence and Gate B select the production
implementations.
