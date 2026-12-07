# Immutable-run implementation observations

## Disposition

The public-API immutable-run implementation adds an Automerge qualification layout,
its closed record/command validation, a local weighted source index, retained derivation fixtures,
and editor integration.
The [profile](IMMUTABLE_RUN_PROFILE.md) defines the new headless measurement method.
The implementation does not select the production carrier, allocator, Range representation or resource policy.

The unrestricted old-layout failures in [the ordinary-edit result](ORDINARY_EDIT_RESULT.md) remain failures.
The new Yjs scalar-record route also retains a direct native-client sweep;
`immutableRecordWork.test.ts` fixes 128 prior records while varying retained clients 1/8/32/128 and
observes 3/24/96/384 direct client iteration visits.
The one-client record-count control remains at three visits.
That route is rejected before full adapter integration.

The Automerge route has completed the bounded observations below.
The full mandatory eligibility disposition remains open until native-work growth, all required workload dimensions,
current semantic verification and review are reconciled.
Fast samples or zero selected JavaScript counters alone do not establish a pass.

## Recorded headless runs

These observations ran on Linux 6.18.57, Node v24.19.0, pinned Automerge 3.4.1,
an Intel Xeon Platinum 8573C host reporting three logical CPUs and 10,452,459,520 bytes RAM.
The files record the uncommitted runtime-source hashes and base revision `7876cc034077a29cd665e7647b978b659ad88761`.
They are not claims about the base commit alone or about every deployment environment.

| Point                                              | Completion                                              | Bare canonical median / maximum of five | Incremental editor median / maximum of five | Initial load |
| -------------------------------------------------- | ------------------------------------------------------- | --------------------------------------- | ------------------------------------------- | ------------ |
| 1,024-unit baseline                                | Complete; exact text/Origin and lifecycle checks passed | 33.57 / 41.37 ms                        | 33.22 / 37.54 ms                            | 179.31 ms    |
| 100,000-unit text, separate from History growth    | Complete; exact text/Origin and lifecycle checks passed | 32.95 / 47.35 ms                        | 34.19 / 56.03 ms                            | 2,920.23 ms  |
| 5,000 attributed History commands, 1,024-unit text | Interrupted after setup; reload incomplete              | Pending                                 | Pending                                     | Pending      |

The five-sample maximum is also the nearest-rank p95 and has no reliable tail interpretation.
No value is a product guarantee or a correctness threshold.
The 512-unit source setting partitions inputs; it does not reject a longer logical payload.

The [baseline raw record](evidence/immutable-runs/baseline.jsonl) and
[100,000-unit raw record](evidence/immutable-runs/text-100k.jsonl) include raw samples,
source manifests, phase checkpoints and final `complete: true` records.
For the 100,000-unit point, the separately observed bare/editor edits visited 168/169 source-index paths,
allocated one source-unit leaf and built a largest subtree of one unit.
They serialized 16,441/16,601 JSON UTF-16 units and supplied 6,066/6,102 units to the UTF-8 encoder.
Observed native activation, reference generation projection, public snapshot, full target projection,
effect inspection, recovery and position-decoder calls were zero in those edits.
The corresponding baseline path-visit counts were 105/98.
These are selected implementation observations, with the blind spots in the profile.

Transition costs remain substantial.
The 100,000-unit lifecycle sequence measured a 19.63-second later load, 1.42-second restore and
52.58-second one-peer merge, followed by 57.15/78.44 ms first/following edits.
Encoded state before that sequence occupied 75,768 bytes; process RSS after the sequence was about 1.23 GB.
These are single samples and process-wide memory observations, not isolated index or native allocation measurements.
The baseline later load/restore/merge samples were 2.24 seconds / 77.24 ms / 2.54 seconds.

## Native diagnostic and remaining reconciliation

A separate fixed-startup V8 function-trace diagnostic observes the real native publication method,
with its prepared seven-record ordinary command, while excluding preparation and activation from the counted interval.
A same-source pair with four and 32 unrelated commands observed 2,271,681 and 2,216,244
WASM function entries respectively. Each fixture used the same seven-record edit shape, and the normal loader
verified the resulting snapshot. These two observations do not show growth over that interval; they do not bound
larger states, conflicting prefixes or memory operations. The earlier 2,303,496 and 2,039,810 observations used
different source snapshots and are not a matched comparison.
The normal loader verified the measured publication's exact text and Origin after the trace.
Native counters are invasive diagnostics; their wall times are not latency measurements.

The final record still needs a current-source native growth comparison and reconciliation of its blind spots,
completed History characterization including reload, and the remaining independent unrelated-state,
Origin/source-boundary and fragmentation observations.
The headless lifecycle method has one peer; it does not replace the separate N-way fan-in semantic suite.
The current profile uses ASCII source and does not measure browser paint, OS IME/clipboard, real persistence,
network delivery, device diversity or production History services.
Current full repository checks, required review and remote CI must be reported separately.
These gaps remain explicit evidence obligations rather than waived mandatory requirements.

## Refresh after cold metadata optimization

The [baseline refresh](evidence/immutable-runs/baseline-edbc.jsonl) and
[100,000-unit refresh](evidence/immutable-runs/text-100k-edbc.jsonl) completed their semantic and lifecycle checks
against the source manifest recorded in each file. Both ran while a separate 5,000-command characterization was active;
CPU and memory contention affect their timings. They are not a controlled comparison with the earlier runs.
The baseline and 100,000-unit initial loads were 190 ms and 1,498 ms; their bare-edit medians were 80.87 ms and
36.19 ms, and their incremental-editor medians were 28.79 ms and 26.67 ms. Each median uses five samples.
The 100,000-unit later load, restore and one-peer merge took 14.33 s, 2.58 s and 63.12 s respectively;
process RSS after the lifecycle sequence was approximately 1.31 GB. These are single transition observations,
not resource limits or guarantees. The source-index path counts were 168 and 169 for the observed bare and editor
edits; selected activation, projection and position-decoder counters remained zero. Native work and the longer
History reload remain separate evidence obligations.

## Interrupted 5,000-command lifecycle run

The [partial record](evidence/immutable-runs/history-5000-edbc-partial.jsonl) preserves the completed setup,
initial reload and warm-edit phases of a 5,000-command run against the recorded earlier source manifest.
Setup took 218.88 seconds and produced 6,713,974 encoded bytes. Initial reload took 1,474.95 seconds
(about 24.6 minutes), with process RSS of approximately 2.65 GB afterward. Subsequent bare and incremental-editor
warm edit medians were 54.86 ms and 44.05 ms across five samples; the output records exact text and Origin checks.
The run shared CPU and memory with other work, and RSS is process-wide rather than a measured peak.
The lifecycle sequence after those phases was interrupted, so the record remains explicitly incomplete.

The observation predates the later placement, failure-recovery, and cold-protocol changes in this PR.
It exposes a substantial reload cost; it does not establish the current implementation's final performance or
waive the remaining lifecycle and native-work evidence obligations.

## Source-bound native publication checkpoint

The [four-command journal](evidence/immutable-runs/native-publication-calls-4.jsonl),
[32-command journal](evidence/immutable-runs/native-publication-calls-32.jsonl) and
[128-command journal](evidence/immutable-runs/native-publication-calls-128.jsonl) record the new portable runner's
same-source call diagnostic. All three preserve identical complete source manifests, including the installed
Automerge JavaScript bindings and actual Node-bound WASM binary. Each completed build, real native publication,
and normal factory-load verification of exact target text/Origin and the complete carrier snapshot.
The selected publication intervals contained 2,248,842, 2,039,179 and 2,062,063 WASM function entries respectively,
with the same seven-record ASCII ordinary insertion shape after four, 32 and 128 genuine unrelated commands.

These are only three points for one workload, with one observation per point. Counts at 32 and 128 were below
the four-command point; these observations do not establish a growth bound. The runs shared CPU resources with other work;
CPU contention prevents interpreting their elapsed execution as controlled timing evidence. V8 function tracing
is invasive and is unsuitable for latency measurement in any case. Call mode did not collect native memory
operations; its zero load/store fields are not observations of zero memory work.

The counted interval excludes command preparation, source-index replay, cold activation, native load/save
and verification; the harness uses diagnostic reconstruction and a no-op source-index replay receipt as
described in the [profile](IMMUTABLE_RUN_PROFILE.md#native-publication-diagnostic). Larger states, other workload
dimensions, conflicting prefixes and native memory work remain unmeasured by these three points. This checkpoint does
not establish bounded publication work, mandatory eligibility or carrier selection. Existing negative
diagnostics and outstanding evidence obligations remain applicable.

## Historical 5,000-command JavaScript heap failure

The [partial journal](evidence/immutable-runs/history-5000-2a25bed-heap-oom.jsonl) and
[fatal-error log](evidence/immutable-runs/history-5000-2a25bed-heap-oom.log) preserve a separate historical
5,000-command run at source revision `2a25bed70a0c423938b2701415a494388dc9dd67`, before the later optimizations.
It completed setup, initial load and warm edits, then exited with status 134 and a fatal JavaScript heap
out-of-memory error. The journal stops after the warm checkpoint, without a lifecycle result or final
`complete: true`; it does not identify the precise failing lifecycle operation. This was a failed run.

Setup took 442.27 seconds and produced 6,714,285 encoded bytes. Initial load took 1,487.12 seconds
(about 24.8 minutes), with approximately 2.51 GB process RSS afterward. The five-sample bare and
incremental-editor warm medians were 37.55 ms and 38.02 ms, and the warm checkpoint records verified semantics.
The run shared CPU resources with other work; these timings are not controlled comparisons. RSS is process-wide
and is not a measured peak or a JavaScript heap limit. The fatal log describes JavaScript heap exhaustion,
not a measurement of native allocation or whole-machine memory exhaustion.

These records characterize the identified historical source and retain its actual failure. They do not
establish the later optimized implementation's behavior, satisfy the unfinished lifecycle characterization
or change the remaining eligibility and carrier-selection obligations.

## Later source-bound 5,000-command JavaScript heap failure

The [partial journal](evidence/immutable-runs/history-5000-4f0c259-heap-oom.jsonl) and
[fatal-error log](evidence/immutable-runs/history-5000-4f0c259-heap-oom.log) preserve the subsequent
5,000-command run at source revision `4f0c25992a05fe79140924cf5c35ecc61e8ace61`.
The journal records a clean working tree and a 98-entry source manifest; those hashes identify the measured
implementation. The journal is preserved unchanged; the fatal log has only trailing line whitespace removed.
The process exited with status 134 after setup, initial load and warm edits, with a fatal JavaScript heap
out-of-memory error. The last checkpoint is warm, with `semanticsVerified: true`; there is no lifecycle result
or final `complete: true` row, and the exact failing lifecycle operation is not identified. This run failed.

Setup took 179.04 seconds and produced 6,714,418 encoded bytes. Initial load took 401.74 seconds
(about 6.7 minutes), with approximately 2.50 GB process RSS afterward. Five-sample bare and incremental-editor
warm medians were 100.96 ms and 36.23 ms. The run shared CPU resources with other work, so these observations
are not controlled timing comparisons with earlier runs. RSS is process-wide, not a measured peak or an isolated
native allocation measurement; the fatal error identifies JavaScript heap exhaustion.

This source-bound failure leaves the lifecycle sequence unfinished despite the completed initial load and
verified warm edits. It does not by itself determine the full mandatory eligibility disposition or carrier
selection, and it supplies no evidence about implementations that differ from its recorded source manifest.

## Bounded scratch heap attribution

The [diagnostic report](evidence/immutable-runs/heap-attribution/REPORT.md),
[attribution data](evidence/immutable-runs/heap-attribution/attribution.json) and
[artifact manifest](evidence/immutable-runs/heap-attribution/manifest.json) record separate history-100 and
history-500 fixture builders, fresh load-only workers and fresh two-carrier workers at clean source revision
`7926007230e6a7244ad76596bf67bf5334bbaaeb`. Per-run manifests bind complete source hashes, worker hash,
Node v24.19.0 and the default 2,348,810,240-byte V8 heap limit. All text/Origin checks passed.
These scratch workers used explicit GC and heap snapshots; they are not lifecycle qualification runs or clean timings.

At history 500, one carrier dominated 74,463,576 retained JavaScript bytes. Its decoded command-change map,
materialized native records subtree and namespace-depth map respectively dominated 26,872,048, 25,779,944 and
9,511,672 bytes: disjoint descendants comprising about 83.5% of that carrier total. The fixture's 3511 records
expanded into 104,314 namespace object IDs and 108,797 decoded operations retained in 501 command changes.
The native wrapper and provider share one document, while activation and provider share the protocol;
parent totals and shared references must not be counted twice. Native/WASM memory is outside this attribution.

History-500 overlap heapUsed after explicit GC was 110,762,768 bytes with one carrier and 184,178,896 with two.
Releasing A reduced it to 110,078,216; releasing both reduced it to 33,583,472. Snapshots confirmed two then
one carrier/provider/protocol/source-index graphs, preserving B's object ID. This demonstrates collection in
this bounded topology, not absence of leaks on other lifecycle paths. Snapshot overhead affects RSS and timings.

The executed worker omitted its `nativePin` JSON property because it read `dependencies` while Automerge is
in `devDependencies`. Package and lockfile hashes were already bound; the explicitly separate
[version supplement](evidence/immutable-runs/heap-attribution/runtime-binding-supplement.json) records declared
and installed version 3.4.1 without rewriting the original manifests. Executed script bytes are preserved with the evidence.
This diagnostic identifies concrete memory contributors but omits the full warm/capture/restore/merge sequence.
It does not identify the exact failing operation or root cause of the preserved 5000 failure, establish scaling to
5000, complete the outstanding lifecycle characterization or change mandatory eligibility/carrier selection.

## Validation data retention investigation

Source inspection found that decoded command changes and the namespace-depth map are used during complete
native provenance validation. The accepted carrier subsequently uses historical `view(root)` calls for
editing, copy, restore and recovery; these historical views do not directly require either structure. The
exposed qualification provider can also be passed to validators again, however, so simply clearing the maps
would break existing repeat-validation behavior.

A candidate design is to derive compact summaries from the actual native operations as each change is
validated, retaining exact authored outputs, dependency metadata and semantic root. Only after preserving all
current native and semantic validation obligations could decoded operations and validation-only indexes be
released. Historical metadata and the native document remain necessary. Finalizing summaries after the full
validator is a smaller alternative but retains decoded operations during cold validation and its peak.
This was a design proposal at the investigation checkpoint. Compact validated summaries have since been
implemented and measured in the bounded checkpoint below; validation ordering requires equivalence checks.

A separate trie-layout change could reduce native record maps and decoded map-creation operations, but requires
an explicitly compatible layout and conflict/authorization tests. It is not established by these observations
that either change will let the 5,000-command lifecycle complete. Focused tests of the existing implementation
passed (4 files, 34 tests); they did not test a release implementation.

## Compact validated provenance H500 checkpoint

The [bounded comparison report](evidence/immutable-runs/compact-provenance/REPORT.md) and
[artifact manifest](evidence/immutable-runs/compact-provenance/manifest.json) preserve before/after workers,
source manifests, exact scratch scripts and phase-traced lifecycle journals with separate sidecars.
The change validates actual native command writes before retaining compact authored-output, dependency-metadata
and semantic-root summaries; constructor-only validation maps and decoded operations are then collectible.

With identical worker bytes, source-bound H500 fixtures and the default heap limit, fresh-load post-GC heapUsed
fell from 110,755,232 to 73,765,512 B (33.40%); after subtracting each worker's baseline, it fell from
80,311,936 to 43,273,616 B (46.12%). Two-carrier overlap baseline-adjusted heapUsed fell from 153,739,432
to 79,706,064 B (48.16%). All visible text/Origin checks and 3511-record counts match; after releasing all
carriers, heapUsed is near 33.5 MB in both versions. Explicit GC and snapshots make these invasive diagnostics,
not clean timing measurements or complete native/WASM memory attribution. Compact snapshot dominators are not
established by this checkpoint.

Before workers bind clean `7926007230e6a7244ad76596bf67bf5334bbaaeb`; compact workers bind
`3bedabde9db40a73a8ead69148e4059997073a67`. Compact overlap records a dirty test file only;
all 98 runtime source hashes match that revision. The separately completed compact lifecycle binds clean
`175c0146a08b60e81ea7657621ad7aab50ded8c6`, with the identical compact runtime source manifest.
Both lifecycle journals end with `complete: true` and verified semantics. Highest sampled sidecar heapUsed
fell from 955,744,392 B at merge end to 727,063,552 B at the final checkpoint (23.93%); these are sampled
maxima at different phases, without explicit GC, not continuous peaks or retained-size measurements.

This bounded H500 improvement does not resolve the preserved 5000 failure, establish larger-history scaling,
complete every qualification dimension or change mandatory eligibility/carrier selection. Shared CPU resources
and diagnostic writes also prevent controlled before/after timing claims.

## Compact provenance H5000 diagnostic failure

The compact-provenance [partial main journal](evidence/immutable-runs/compact-provenance/history-5000-main.jsonl),
[phase sidecar](evidence/immutable-runs/compact-provenance/history-5000-trace.jsonl) and
[fatal log](evidence/immutable-runs/compact-provenance/history-5000-heap-oom.log) preserve a failed H5000 diagnostic
at clean source revision `175c0146a08b60e81ea7657621ad7aab50ded8c6`. Its 98 source hashes match the recorded
revision and the compact H500 runtime manifest; its exact executed scratch script is preserved with the
[comparison evidence](evidence/immutable-runs/compact-provenance/REPORT.md#compact-h5000-lifecycle-load-failure).
The process exited with shell status 134 and a fatal JavaScript heap out-of-memory error.

Setup, initial load and verified warm edits completed, followed by save. The last synchronous sidecar marker is
`start lifecycle-load` (sequence 5), without an end marker. This localizes the fatal interval to the second load
while the existing carrier is live, before subsequent lifecycle checks; it does not identify an internal load
substage, exact retaining graph or allocation. There is no lifecycle result or final `complete: true`.
Compact provenance did not make this H5000 lifecycle complete under the recorded conditions.

Setup took 164.30 seconds and produced 6,714,004 encoded bytes; initial load took 388.26 seconds.
The lifecycle-load start sample records heapUsed 1,424,972,304 B and RSS 2,203,488,256 B, before that operation.
Sidecar samples record the default 2,348,810,240 B V8 heap limit; no explicit GC or heap snapshots were added.
These diagnostic observations and shared-resource timings do not establish failure-time peaks, isolated native/WASM
allocation or controlled performance comparisons. Main/sidecar bytes are preserved unchanged; only trailing line
whitespace is removed from the copied fatal log. The source-bound failure remains separate from earlier failed runs
and the successful H500 diagnostics, and does not by itself settle all mandatory eligibility or carrier selection.

## Bounded scratch two-digit record trie

The [prototype report](evidence/immutable-runs/trie-prototype/REPORT.md) and
[package manifest](evidence/immutable-runs/trie-prototype/manifest.json) preserve isolated old/two-digit layouts
at clean source revision `4e0857f1619cd4b32e515a458455fb6434f147fb`, with exact runtime/native manifests,
36 deterministic canonical-record build/load workers, four primitive insertion traces and a real native-publication pair.
The scratch patch has explicit new private layout markers and rejects old-format input; it is not applied to runtime source.
Historical focused/layout checks passed 65 tests and typecheck.

At uniform256, prefix maps after insertion fell from 7,872 to 4,010 and insertion native operations from 30 to 16.
The concentrated-tail256 adverse case gains no insertion-op reduction (2 → 2), increases encoded bytes
from 12,522 to 12,678, and increases fresh-load baseline-adjusted post-GC process heapUsed from 647,496 to 799,064 B.
These single explicit-GC observations establish no general memory win or native allocation attribution.
Primitive uniform16/256 call counts were 281,364/284,238 for old and 126,572/136,889 for two-digit;
the candidate has greater relative growth over those two points, which establish no growth bound.

The single real native-publication pair at four unrelated commands observed 2,270,697 → 994,614 native calls
and independently verified exact full carrier snapshots and target text/Origin after publication.
This diagnostic excludes preparation, source-index replay, cold activation, native load/save and verification,
and uses diagnostic reconstruction with the existing replay stub. Record UUIDs/native author IDs differ across those
real-command fixtures. Native memory events were not enabled, and trace times are not whole-edit latency evidence.
Complete-carrier memory, concurrent prefix creation, cold merge and larger-history/lifecycle behavior remain unmeasured
by this package. It does not resolve the H5000 failure, production readiness, mandatory eligibility or carrier selection.

## Instrumented H5000 cold-load substage failure

The [substage report](evidence/immutable-runs/load-stages/REPORT.md) and
[package manifest](evidence/immutable-runs/load-stages/manifest.json) preserve an isolated instrumented diagnostic
at clean base revision `4e0857f1619cd4b32e515a458455fb6434f147fb`, with exact patch/helper/harness and runtime binding.
Its H500 comparison completes the full lifecycle; both headers bind the same 99 source files.
H5000 setup, initial load and verified warm edits completed, but the process then aborted with fatal V8 heap OOM.
There is no lifecycle result or final `complete: true`.

The second `native-A.load` completed in 14,146.430 ms. The unended interval is
`lifecycle-load → native activation → namespace collection`.
The final stage marker records 690,000 distinct native objects, 23,894 semantic records and 8 pending traversal entries,
with heapUsed 2,132,621,280 B and RSS 2,844,971,008 B under the default 2,348,810,240 B heap limit.
These are last persisted progress/process samples, not an exact failing allocation, final count or retained-size attribution.
Initial namespace collection completed at 1,011,161 native objects and 35,011 records;
semantic validation dominated that completed initial-load timing.

Synchronous logging, temporary allocations and callback frames may affect lifetime, GC and timing.
This localizes the instrumented failure; the uninstrumented H5000 evidence establishes only the lifecycle-load interval.
No explicit GC, heap override or snapshots were used.
The existing setup/first-carrier state remains live during second load,
so the samples cannot isolate individual carrier or namespace-map sizes.
This diagnostic does not resolve H5000 completion, larger-history scaling, mandatory eligibility or carrier selection.

## Full-carrier scratch two-digit trie H500 comparison

The [H500 report](evidence/immutable-runs/trie-h500/REPORT.md) and
[package manifest](evidence/immutable-runs/trie-h500/manifest.json) preserve a separate old/two-digit full-carrier
comparison at historical source `4e0857f1619cd4b32e515a458455fb6434f147fb`.
All six sequential workers exited 0. Both exact existing lifecycle sequences complete with verified text/Origin,
capture/materialize/restore, peer load/edit/merge, following edits and retained captured-material checks.
Source/native hashes were verified before and after measurement; the prototype remains unapplied to runtime source.

At the same 1024-unit text and 500 alternating same-gap commands, both fixtures contain 3511 canonical records.
Fresh-load baseline-adjusted post-GC heapUsed was 43,359,088 B old versus 38,338,608 B two-digit (11.58% lower);
two-carrier overlap was 80,638,808 versus 71,836,488 B (10.92% lower). Independent checks passed for both live
carriers and for B after releasing A; released-all heapUsed returned near baseline.
Sampled overlap peak RSS was 447,728 versus 367,472 KiB; exact-lifecycle peak RSS was 973,972 versus 806,924 KiB.
The former includes module setup and both loads; the latter includes fixture construction and the original lifecycle
overlap topology. These are process diagnostics, not native allocation or retained-size attribution.
Load/overlap workers use explicit GC; exact lifecycle workers do not. Both use the default 2,348,810,240-byte heap limit.

Public IDs, command contexts, text/Origins and semantic workload match, but separately generated record UUIDs,
native actors and lineage mean trie keys and encoded bytes differ. Each cell is one observation in fixed old-first order;
cache/JIT state, diagnostic writes and absence of repeats prevent controlled timing claims or a general memory guarantee.
This completes bounded H500 full-carrier load/merge/lifecycle follow-up for the scratch layout, while concurrent-prefix
creation, larger histories, compatibility and other qualification dimensions remain separate.
The preserved H5000 failures, concentrated-tail adverse case, mandatory eligibility and carrier-selection obligations
remain unchanged. Raw journals, phase/RSS samples, source hashes and exact executed script text are packaged without binaries.

## Scratch two-digit trie H5000 merge heap failure

The [H5000 report](evidence/immutable-runs/trie-h5000/REPORT.md),
[partial main journal](evidence/immutable-runs/trie-h5000/chunk2-lifecycle.jsonl),
[phase sidecar](evidence/immutable-runs/trie-h5000/chunk2-lifecycle.phases.jsonl) and
[fatal log](evidence/immutable-runs/trie-h5000/chunk2-lifecycle.stderr.log) preserve the isolated two-digit candidate's
original full H5000 lifecycle at historical source `4e0857f1619cd4b32e515a458455fb6434f147fb` plus its scratch patch.
Its 89 runtime-source entries, 28 installed native JavaScript entries and Node-bound WASM match the H500 candidate;
all hashes were verified before and after the run. Exact scripts, source/native manifests and the complete compressed
RSS journal and raw supervisor journal are retained in the
[package manifest](evidence/immutable-runs/trie-h5000/manifest.json), without binaries.
The candidate remains unapplied to runtime source and uses incompatible private layout markers.

Setup, initial load, verified warm edits, lifecycle reload, capture/materialize/restore and peer load/edit/save
completed. Node then aborted during the original inbound merge with fatal JavaScript heap OOM and return code
`-6` (SIGABRT), after 1,240.32 s, without timeout. The last synchronous sidecar entry is sequence 25, `start merge`;
there is no merge end, lifecycle result or final `complete: true`. Post-merge oracle, following edits and retained
captured-material checks were not reached. Earlier successful checks do not establish full-lifecycle semantics.

The default V8 heap limit remained 2,348,810,240 bytes, with no explicit GC, heap increase, snapshot prepass or
changed lifetime topology. The external sampler observed peak RSS 2,703,156 KiB across 19,926 samples;
brief peaks can be missed and process RSS is not isolated native allocation or retained-size attribution.
Setup encoded 5,410,213 bytes. Merge-entry heapUsed was 1,784,669,768 bytes, an entry counter rather than abort-time size.
This one run reached a later phase than the prior old-layout lifecycle-load failures, but source/layout,
instrumentation and random native identities/key shapes differ; no matched H5000 performance comparison follows.
The candidate still failed the full default-heap H5000 lifecycle. This does not identify a merge root cause,
resolve other qualification dimensions, establish production readiness or change mandatory eligibility/carrier selection.

## Native text diagnostic controls

The [native text report](evidence/immutable-runs/native-text-controls/REPORT.md) and
[package manifest](evidence/immutable-runs/native-text-controls/package-manifest.json) preserve eight fresh-process
Automerge 3.4.1 native-text and Yjs 13.6.32 `Y.Text` controls, including exact scripts, complete native/package bindings,
raw results/logs, process memory and independent saved-byte Automerge history checks. Each starts with 1024 ASCII
characters and applies 500 or 5000 edits in separate native changes/transactions, either alternating same-gap
insert/delete or consecutive one-character typing. Every case passed exact text, reload, concurrent same-gap
merge convergence in both directions, a following edit and another save/load check.

At 5000 alternating edits, Automerge observed 567.80 ms total edits, 40.07 ms load and 245 encoded bytes;
Y.Text observed 43.30 ms, 1.63 ms and 1055 bytes. Post-edit process RSS / JS heapUsed were
73.12 / 7.03 MiB and 57.73 / 12.89 MiB respectively. The separate Automerge verifier recovered 5001 changes
from the 245-byte file and reconstructed exact historical pre-delete text. The single-actor, constant-time,
low-entropy fixture is highly compressible; those byte sizes do not predict application command storage.

These are single Node observations with default heap and no explicit GC, taken sequentially in a different
resource window from the historical carrier runs. The native load/fork/merge lifetime topology differs from the
full carrier lifecycle, and Yjs default `gc: true` does not preserve equivalent historical deleted content.
Neither native control implements immutable command records, full Origin/provenance validation, structural
placements, source indexes, capture/materialize/restore or complete History/editor semantics. The controls
characterize these smaller text workloads; they do not resolve the carrier memory gap, establish eligibility,
complete its failed lifecycle or change carrier selection.

## Packed-record storage-only H16/H500 checkpoint

The [packed prototype report](evidence/immutable-runs/packed-prototype/REPORT.md) and
[package manifest](evidence/immutable-runs/packed-prototype/package-manifest.json) preserve measured scripts,
raw journals, exact compressed detached input tapes, source/native bindings, independent review and transaction audit.
All three H500 controls replay the same exact 3,511 records in 502 original command groups.
Each retains 503 native changes including primitive bootstrap, with all 501 non-genesis historical text/Origin
projections verified after reopen. The independent audit checks every command's exact separate native change.
The original full carrier has 502 native changes because its genesis shares bootstrap.

Trie / scalar-per-record / command-pack observed 3,511 / 3,511 / 502 physical units,
107,924 / 3,514 / 505 native operations and 648,404 / 584,576 / 316,327 encoded bytes.
Post-GC build heapUsed deltas were 87,441,800 / 8,756,864 / 6,041,824 bytes.
These are single fixed-order Node samples, with the already-decoded input tape in the baseline and caches included;
packed controls also retain head receipts. The trie briefly overlapped a small correctness rerun.
They establish neither retained-allocation attribution nor controlled latency or application memory improvement.
H500 has build-retention memory and same-process reopen verification; fresh-process H500 load-memory evidence is absent.
Earlier H4/H16 fresh-load observations bind separately archived v1 code and a smaller Unicode fixture.

The independent review identified an invalid-width load robustness defect outside measured widths 1/64,
an unchecked hostile-source UUID overwrite and overstated historical hostile-case labels.
Separately archived post-measurement fixes and 14 passing focused cases address these;
no measured performance/memory result is assigned to the fixed code.
Full-carrier command/provenance validation, publication/capture/restore integration and existing carrier qualification
remain absent. Cold history scans, flat-map scaling and larger-history lifecycle costs remain open.
This is a bounded storage representation result with no production eligibility or carrier-selection claim.

## Raw transaction and transport batching checkpoint

The [batching report](evidence/immutable-runs/batching-study/REPORT.md) and
[lossless archive manifest](evidence/immutable-runs/batching-study/archive-manifest.json) retain exact scripts,
108 raw rows, source/native bindings, offline fixture reconstruction and public-trace license/provenance.
Two 500-logical-edit workloads ran three rotated repetitions: 250 alternating insertion/deletion pairs and
487 insertions/13 deletions from a pinned public authorship-derived prefix. Native text and a simplified
one-marker-per-edit trie each used transaction sizes 1/5/20 logical edits and transport sizes 1/5/20 native changes.
Synthetic episode boundaries every 100 edits and final flush apply in every condition; all logical IDs,
boundary/final text, native heads and save/load replay checks passed. No full-carrier admission was attempted.

Sender median μs/logical edit at transaction sizes 1/5/20 were 67.97/43.47/20.66 native and
4147.45/3529.72/3452.86 marker-trie for alternating, and 70.03/38.61/32.70 native and
3572.13/3615.10/3209.95 marker-trie for the public prefix. Sender changes decreased 500/100/25;
transport aggregation preserved each sender change and dependency while changing receiver call/visibility granularity.
Every timing/byte denominator is the same 500 logical edits, and repeated sender rows are not independent samples.
Only three repetitions and large warm-up/order variation prevent stable latency conclusions; the custom public
transaction-5 median exceeded transaction-1. Timed native calls exclude preparation, checks, load/save, admission,
derived replay, UI, network/sync and waiting to fill a batch. Cross-layout semantics differ.

The public prefix credits Automerge contributors and Martin Kleppmann/Alastair R. Beresford, under
[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/), from `automerge/automerge-perf` commit
`da212e984c777d31ee7d888f82637288aa4c61d3`; the report preserves exact source URL/hash and full attribution/license.
Original concurrency was already flattened; local actor/Origin/history/boundary metadata is synthetic.
Transaction grouping removes intermediate heads and changes atomicity/undo units; logical coalescing is separate.
Production use must preserve actor/Origin, remote-causal, history/undo, IME, capture and required structural/clipboard
boundaries. The existing carrier rejects multiple semantic roots per native change, and neither scratch shape
validates its provenance, source indexes, full Origin, undo or capture contract. This changes no lifecycle failure,
mandatory eligibility, production readiness or carrier selection.

## Fixed packed-record storage-only H5000 completion

The [H5000 report](evidence/immutable-runs/packed-h5000/REPORT.md),
[completed summary](evidence/immutable-runs/packed-h5000/raw/packed-summary.json.txt) and
[package manifest](evidence/immutable-runs/packed-h5000/package-manifest.json) preserve a separate packed-only
run of the post-review fixed candidate at source `7618ee8939f305260a3d2a54b30a482093826fe4`.
Genuine public-carrier continuation preserves the original H500 command identities as an exact prefix and
extends the same 1024-ASCII alternating history through 5000 individual edits, with human Origin `o0`.
The exact tape is verified against each source manifest's members, batch/effect, preceding root and final canonical index.

The primitive completed at the unchanged 2,348,810,240-byte heap limit: 35,011 exact logical records,
5,002 command groups/physical units, 5,003 native changes, 5,005 operations, one native map and 3,178,096 encoded bytes.
Every exact Ref passes physical reads before/after reopen; sampled historical native views, all head receipts,
the independent per-command decoded-history audit and all 5,001 historical text/Origin root projections pass.
No original commands were combined or history truncated. Final child summary records complete verified semantics.

Build post-GC heapUsed was 100,069,464 bytes (delta 83,374,680), and RSS was 378,249,216 bytes
(delta 262,635,520). This streaming harness charges tape-derived metadata/audit state after baseline,
whereas H500 preloaded its tape; no H500/H5000 memory scaling ratio or fresh-load memory follows.
The original supervisor journal stopped unexpectedly during packed verification; its cause is unestablished.
Child phase/stdout journals continued through success, and a recovery monitor observed zombie raw wait status 0.
The preserved packed RSS samples cover only a partial interval; **no complete packed peak-RSS is claimed**.
Large tapes/native encodings are omitted from the compact package with hashes and explicit exact-replay limitations.

This is one packed storage observation, without matched H5000 trie/scalar controls or a complete packed carrier.
Full native command provenance/publication, capture/restore/merge lifecycle and application overlap are unqualified.
It does not resolve the separate full-carrier H5000 failures, establish production eligibility or change carrier selection.

## Full-carrier load and merge qualification checkpoint

The [load and merge checkpoint](evidence/immutable-runs/pr55-lifecycle/README.md) records new full-carrier
500- and 5,000-edit runs at the historical heap limit. The reopened candidate now stages a readiness join for
concurrent saved tips. Collected record identities and provenance still span all trie prefixes, while each
read-only draft callback keeps proxies for only one first-level subtree. Merge checks bootstrap history one
decoded change at a time and reuses the validated resulting activation when its native head is unchanged.

The original carrier exhausted its heap at the second load. The revised carrier completed the second load,
capture, materialization, and restore, then exhausted its heap while loading the peer before merge. Both
500-edit cases completed. The shorter revised case used 647,392 KiB child max RSS versus 1,053,928 KiB on the
original head. The journal records the single-run methodology, phase bounds, and different fixtures.

The checkpoint also records warm adapter work after varied fan-in, liveness, and effect history, and a matched
native call trace after four or 128 unrelated commands. The corresponding larger native memory trace was
stopped before its publication marker. The recorded full-carrier lifecycle remains incomplete at 5,000 edits,
so the bounded ordinary-work observations leave Merge 10 eligibility open.

## Packed native publication checkpoint

The [native publication checkpoint](evidence/immutable-runs/packed-publication/README.md) records the first gate
of the PR 56 plan. One ordinary command copies the existing flat pack map as unrelated state grows.
The layout fails the ordinary-work criterion. Its integrated lifecycle stages did not proceed.

## Scratch writable-open qualification

The [experiment archive](evidence/immutable-runs/writable-open/REPORT.md) preserves the PR 59 base, prototype and
runner patches, exact inputs and original observations. Writable open completed the 5,000-edit lifecycle and paced
Chromium profile. A two-replica paragraph fixture exposed concurrent split/join intent failures. The separate
checkpoint probes measured native storage and sync. Unit 10 and carrier selection remain open.
