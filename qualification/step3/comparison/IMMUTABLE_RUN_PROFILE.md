# Immutable-run qualification profile

## Status and ownership

The lifecycle and native publication runners default to the qualification-private
`step3-immutable-runs-deferred-pair-v1` Automerge layout. Its
[guarded results](evidence/immutable-runs/guarded/REPORT.md) include a local copying failure.
The [deferred work measurements](evidence/immutable-runs/guarded/deferred-work/README.md) assess later keys
with and without reopen against the previous cost criterion.
The [native byte variant](evidence/immutable-runs/guarded/root-bytes/README.md) uses a separate layout
for the opt-in work, delivery and mounted probes. The guarded pair remains the default. The earlier
long lifecycle and paced results apply only to their recorded layouts.
The [all-command byte experiment](evidence/immutable-runs/guarded/command-bytes/README.md) selects
`step3-immutable-runs-command-bytes-v1` with `--all-bytes` on the unit 10 runner. Keep prerequisite
receipts specific to that layout. Exercise the observed allocations under sustained input.
The [continuous input profile and results](evidence/immutable-runs/guarded/continuous-input/README.md)
separate a local control, one-way peer edits and delayed delivery and persistence.
Use [the earlier checkout](https://github.com/benoit-gl/coedit/commit/d1802941d7fc154af3ba94acd29f6f8f80ebdd14)
for the original `step3-immutable-runs-v1` trie and its historical diagnostics.
The [representation design](ORDINARY_EDIT_REPRESENTATION_DESIGN.md) owns the mechanism;
[verification sections 6.5–6.6](../../../docs/MVP_VERIFICATION_PLAN.md#65-convergence-atomicity-range-feasibility-and-growth)
own the experimental workloads and mandatory ordinary-edit criterion.
The profile supplies observations, not a carrier selection or a waiver of that criterion.
Existing unrestricted-layout failures in [the ordinary-edit result](ORDINARY_EDIT_RESULT.md) retain their status.

The saved bootstrap uses an experimental run-source setting of 512 UTF-16 units.
The private representation owns this implementation parameter; a future characterization can change it and must
record the persisted setting and resulting costs.
It partitions longer inputs and is not a logical payload-size limit or a selected production resource guard.

## Reproduction

From the repository root, run:

```text
npm run step3:immutable-runs -- --small --out step3-evidence/immutable-smoke.jsonl
npm run step3:immutable-runs -- --case text-100k --out step3-evidence/immutable-100k.jsonl
npm run step3:immutable-runs -- --case same-gap-history-5000 --out step3-evidence/immutable-history.jsonl
```

Without `--small` or `--case`, the runner exercises the baseline, 10,000/100,000-unit content points,
20 unrelated Blocks, 20 unrelated text payloads, one/20 opaque payloads, Origin/source boundaries,
and 500 prior same-gap insert/delete commands.
`--full-history` adds the separate 5,000-command History characterization.
The History target remains 1,024 units; content and History points are separate, not combined maxima.
The runner refuses an existing output path and creates its parent directory.
`--note TEXT` records run-specific circumstances such as contention.

All source text in this headless profile is ASCII.
Unicode, IME, clipboard and attributed browser semantics are exercised separately by the qualification suites;
these headless timings do not substitute for them.
Opaque values contain 256 bytes each, with `application/octet-stream` and a human Origin.
Unrelated text values contain 17 UTF-16 units each.
Twenty Origin spans and source boundaries are authored in one seed command; their extra retained source records
are an intrinsic part of that dimension and are not hidden from the observation.

## Intervals and completion

Each case seeds one actual carrier instance, encodes it, then records one initial load.
It reuses the loaded instance for bare canonical publication followed by the incremental editor.
Each mode has three unreported warm-up insertions, five reported insertion samples, and one additional observed edit.
History therefore grows during each series; the output records the prior warm-command count.
The editor activation interval is separate from warm dispatch.
The five-value nearest-rank p95 is the maximum, not a reliable estimate of tail latency.
No timing drives a correctness assertion or a resource rejection.

A separate single-sample lifecycle sequence records save, load, capture, materialization, restore and one-peer merge,
then first and following incremental-editor edits.
The output reports encoded bytes and process memory, including retained native and derived state.
These lifecycle intervals include validation/reconstruction moved to transitions.
An independent per-unit text/Origin oracle checks ordinary and following edits outside their timing intervals.
Retained material is compared by text and Origin values rather than JavaScript property insertion order.

The JSONL header records the base revision, working-tree state, runtime-source SHA-256 manifest, harness hash,
OS, CPU, reported RAM, Node version, pinned Automerge version and effective configuration.
The source manifest includes uncommitted runtime source and excludes tests, screenshots and evidence artifacts.
A dirty-tree observation is bound to those file hashes, not to the base commit alone.
The header and phase checkpoints carry `complete: false`; only the final completion row declares the requested
run complete.
A failure row or missing completion row preserves partial progress and must be reported as incomplete.

## Work observations

Timing samples run with diagnostic wrappers absent.
A separate additional edit observes source-index path visits, leaf allocations, range reads and subtree construction;
JSON output units; UTF-8 encoder input/output; object enumeration widths; and `Object.assign` source widths.
An insertion can legitimately build a one-unit local subtree: `indexBuildCalls` alone is not a full-rebuild counter.
`indexLargestBuildRange` distinguishes the observed subtree size.

The same observation counts actual activation, cold reference projection, public snapshot/full-target projection,
effect inspection, recovery and position-decoder calls.
The profile opts into the pure, lifetime-stable decoder path.
The general stateful decoder path retains full preflight and remains ineligible for the bounded ordinary path.

Prototype and global-method instrumentation is implementation-sensitive and restored in `finally`.
Counts cover the stated JavaScript paths, not every possible copy or native instruction.
They must be combined with native publication diagnostics, source review and semantic qualification;
zero selected counters and green timings alone do not prove eligibility.
N-way fan-in is covered separately by semantic suites; this runner's lifecycle merge has one peer.

## Native publication diagnostic

The separate portable runner captures one actual ordinary insertion after unrelated genuine carrier commands:

```text
npm run step3:native-publication -- --smoke --out step3-evidence/native-smoke
npm run step3:native-publication -- --mode calls --sizes 4,32 --out step3-evidence/native-calls
npm run step3:native-publication -- --mode memory --sizes 4,32 --out step3-evidence/native-memory
```

Create the parent output directory first; each run refuses an existing output directory.
The smoke mode defaults to zero/one unrelated commands and exercises capture, publication and verification without
native tracing.
The call and memory modes default to four/32 unrelated commands, each in a separate process with
`--liftoff-only --trace-wasm` fixed at startup. Memory mode also sets `--trace-wasm-memory`.
Two named, empty WASM functions bracket the publication. V8 emits their calls and returns in the same
stream as the measured events. The counter excludes the boundary functions and requires both to return.
Smoke mode uses text markers. Before loading the native module, the traced worker uses Node's private
stdout-handle `setBlocking` hook to keep trace output intact when the pipe fills.
This diagnostic-only runtime dependency is checked explicitly; an unsupported runtime fails without a complete result.
The counts are diagnostic instruction events; traced execution is unsuitable for latency measurement.
Run native diagnostics separately from timed profiles to avoid contention.
The numeric fixture points are experimental observations owned by this profile and require source-bound reruns
when the implementation changes; they set no acceptance threshold or production resource limit.

An untraced builder captures native baseline bytes, the canonical-record cache and the actual prepared command
immediately before its real publication, then publishes it normally to establish an expected result.
The traced worker uses public Automerge `load`, reconstructs the qualification-private document wrapper through
reflection, restores the captured cache and invokes the actual `AutomergeImmutableRunDocument.publish` method.
The observed native mutation therefore uses the candidate's real public Automerge `change` path.
Reflection and a no-op source-index replay receipt belong only to this diagnostic harness.
The interval excludes preparation, source-index replay, cold activation, native load/save and verification;
it cannot establish the cost or correctness of those excluded operations.
An untraced verifier then uses normal factory load and compares the target's exact text/Origin and the complete
carrier snapshot, including root, Block liveness, placements, InlineContent ownership and payloads.
The fixture uses ASCII text only.

A streaming counter discards startup and post-publication events, retains aggregate calls or loads/stores by native
function, and rejects missing, mismatched or repeated interval markers.
No full raw trace is retained.
The output directory contains fixtures, resulting native documents, child stderr logs and `results.jsonl`.
Its initial row records runtime/environment, startup flags, pinned Automerge version, the actual Node-bound WASM
binary hash, installed Automerge ESM JavaScript bindings/package metadata, and SHA-256 hashes of runtime sources,
scripts, package metadata and lockfile.
Sources are checked before/after measurement and after every phase.
Phase checkpoints and error rows preserve partial results; only the final `complete: true` row certifies completion.
A zero recognized event count fails a requested trace rather than silently claiming a native observation.
These selected counters, even with exact post-publication verification, do not prove bounded publication work,
carrier eligibility or a carrier-selection decision.
Existing negative diagnostics remain applicable.

## Packed qualification profile

The native publication runner accepts `--layout packed`. The lifecycle
runner refuses a requested packed run before creating output because the
[publication checkpoint](evidence/immutable-runs/packed-publication/README.md) recorded a failure at its entry gate.
The native selector binds the run to the [packed layout ID and width](ORDINARY_EDIT_REPRESENTATION_DESIGN.md#automerge-packed-records)
from the representation design. Record both in every header and fail incomplete if the selected factory or
publisher reports different settings. Reuse the fixture authoring, timing boundaries, and text/Origin oracle
above. The packed [qualification sequence](ORDINARY_EDIT_REPRESENTATION_DESIGN.md#packed-qualification-sequence)
owns work order and disposition.

The packed native runner accepts `--dimension unrelated-packs` and `--dimension target-history`.
The sizes count unrelated commands at fixed target history or prior alternating edits at fixed unrelated state,
respectively. Use the same one-unit ordinary edit and equivalent target text and Origin across each pair.
Report the observed pack counts, map widths and metadata shape. Use the existing call and memory trace modes
on the actual packed native publication path, including the ordinary command's metadata writes. Record the
copied map widths independently of operations authored. Bind both traces to the same runtime sources, pinned
native binary, and effective fixture profile. Include exact save/reopen observations once the full factory is
available. Keep unobserved native copying or a missing trace explicit in the disposition.

The resulting runner interface uses these commands from the repository root. Keep each output path fresh.

```text
npm run step3:native-publication -- --layout packed --dimension unrelated-packs --mode calls --out U_CALLS
npm run step3:native-publication -- --layout packed --dimension unrelated-packs --mode memory --fixtures U_CALLS --out U_MEM
npm run step3:native-publication -- --layout packed --dimension target-history --mode calls --out T_CALLS
npm run step3:native-publication -- --layout packed --dimension target-history --mode memory --fixtures T_CALLS --out T_MEM
```

The default sizes of four and 32 seed qualification measurements. Use each call run’s fixtures for its memory
run to replay the same native bytes and command. Expand sizes when a decision-relevant growth question remains.
For the gated lifecycle, the design specifies the
[checkpoint workload and heap](evidence/immutable-runs/pr55-lifecycle/README.md#source-and-method).
If the exact input tape is unavailable, regenerate the logical workload and record the new fixture binding.
Preserve process exit, phase completion, memory and the final oracle status, including on failure.

## Change-message qualification checkpoint

The native runner also accepts `--layout change-message`. It uses the packed profile's ordinary command and
independent carrier oracle. The change-message interval includes preparing and encoding the command's packs, its full
native metadata writer and advancing the Ref index. The flat-map control prepares its packs outside the interval.
The native traces count WASM activity in both cases. The copy worker covers the interval's JavaScript map copies
via the same binding observation. The checkpoint includes neither carrier activation nor source-index replay.

The [change-message evidence](evidence/immutable-runs/change-message-publication/README.md) owns the run's exact
actor modes and commands. The lifecycle runner refuses this layout before creating output. The publication failure
stopped the [qualification sequence](ORDINARY_EDIT_REPRESENTATION_DESIGN.md#qualification-order-for-change-messages).
