# Step 3 comparative evidence

## Unit 11 campaign

Review the [decision evidence](UNIT11_RESULTS.md) and [measurements](UNIT11_MEASUREMENTS.md)
for the current comparison. The [desktop record](evidence/immutable-runs/guarded/desktop/README.md)
closes unit 10a on its measured profile. The [unit 10b comparison](evidence/unit10b/README.md)
adds a separate Yjs byte-value probe and paired typing runs.
[Unit 11b](WORK_PLAN.md#carrier-eligibility-closure-unit-11b) follows up on carrier eligibility before Gate B.

Run `npm run step3:qualification` from a clean, bootstrapped Git checkout with an empty
`step3-evidence` directory. The [shared profile](profile.json) binds the existing fixtures
and their interval definitions into one serial campaign. The Actions `compare` job is the
source for this comparison. Other jobs and the scoped `--ordinary-only` run have independent
processes and hosts. Keep their timings separate. The
[Windows runner check](../../../.github/workflows/step3-runner-windows.yml) uses the scoped command
to qualify native npm invocation and process logging when the runner changes. Its common suite
also exercises direct Node worker failure and partial output preservation.

The [runner](../../../scripts/run-step3-qualification.mjs) records the checkout, working tree,
expected stage order and completion in `runner.json`. It preserves the stdout and stderr of each
child beside its raw results. For probes that emit JSON on stdout that file is the stream itself.
A failure stops the campaign. Retain incomplete or missing stages as such. Even a complete execution
can contain individual timeouts, resource observations, failed requirements and unsupported operations.
The final reference stage uses the isolated Loro install described below.

The additional [fixture stages](../../../scripts/step3-campaign.mjs) include the full structural,
allocator, Range, admission, mixed History, replacement and retained capture profiles. The
[command-byte lifecycle](IMMUTABLE_RUN_PROFILE.md) runs as a separate Automerge representation.
It uses full replay here. The checkpoint campaign and paced input retain their original measurements.
The following evidence explains the development history and individual intervals.

## Earlier investigations and fixture definitions

The [Merge 8 evidence account](MERGE_8_EVIDENCE_ACCOUNT.md) reconciles the landed foundation against unit 8,
indexes source provenance and completion, and separates its closure criteria from the later units 9-12.
It preserves failed and inconclusive outcomes rather than treating the foundation as final qualification.

The account also records the successful PR 52 full-runner execution and pinned Loro reference. Execution evidence
does not close the representative-methodology, eligibility and final-record obligations in the work plan.

The later [unit 9 browser/reference results](BROWSER_REFERENCE_RESULTS.md),
[method](BROWSER_REFERENCE_PROFILE.md) and [fixture profile](browser-reference-profile.json) record the expanded
source/Origin/unrelated-state, lifecycle, asynchronous-task and native-string observations and the pinned native
reference assessment. Run `npm run step3:browser-reference -- PATH_TO_EMPTY_EVIDENCE_DIRECTORY` for that focused
package. These bounded findings do not resolve unit 10 eligibility or replace unit 11's final comparison.

The [admission and boundary results](ADMISSION_BOUNDARY_RESULTS.md) record bounded carrier, guard, clipboard and
raw-media probes under their [profile](ADMISSION_BOUNDARY_PROFILE.md). These experiments select no production policy
and do not close Gate B.

The [ordinary-edit result](ORDINARY_EDIT_RESULT.md) records the point 1 investigation, incremental
qualification experiment, correctness repairs and negative unrestricted native-work result.
It does not establish production eligibility or close Gate B. `npm run step3:ordinary-edit` writes the matched
headless, lifecycle and native diagnostics; the full runner also preserves the mounted browser observations.
The [unit 10 assessment](MERGE_10_DESIGN_ASSESSMENT.md) preserves those counterexamples. The
[representation design](ORDINARY_EDIT_REPRESENTATION_DESIGN.md) owns the shared immutable-run protocol and the
[packed layout](ORDINARY_EDIT_REPRESENTATION_DESIGN.md#automerge-packed-records). Its
[publication checkpoint](evidence/immutable-runs/packed-publication/README.md) records the flat-map rejection. The
[change-message checkpoint](evidence/immutable-runs/change-message-publication/README.md) records the native
first-edit rejection. The [writable-open archive](evidence/immutable-runs/writable-open/REPORT.md) preserves the
matched native-text alternative, completed lifecycle and browser runs, split/join failures and checkpoint probes.
The [paragraph delivery experiment](evidence/immutable-runs/paragraph-delivery/REPORT.md) records split and join
results for the cold projection and the writable carrier.
The [versioned writable join](evidence/immutable-runs/paragraph-delivery/VERSIONED_CONTINUATION.md) follows a
second insertion at the reconciled gap through another exchange and reopen on both devices.
The [writable split follow-up](UNIT10_SCENARIOS.md#writable-split-follow-up) records both split destinations
and the two mounted editors.
The [checkpoint follow-up](UNIT10_SCENARIOS.md#checkpoint-and-native-work-follow-up) records bounded
replay equivalence, the 5,000-edit peer-load failure and the native actor rewrite during ordinary typing.
The [live projection results](UNIT10_SCENARIOS.md#live-projection-results) compare ordinary remote
delivery during typing with the earlier admission path and identify the remaining native costs.
The [batch results](UNIT10_SCENARIOS.md#ordinary-edit-batch-results) cover seven edits in each direction,
the first encounter between concurrent writers and a repeat exchange.
The [settlement results](UNIT10_SCENARIOS.md#settlement-results) compare native copies, failed
receipts and join actors across complete exchanges.
The [deferred join results](UNIT10_SCENARIOS.md#deferred-join-results) cover two concurrent heads,
the next local edit, Version capture and the return of a third writer.
The [continuation results](UNIT10_SCENARIOS.md#resuming-a-deferred-pair) compare mounted receipt
after reopening and capture, checkpoint reuse and replay of overlapping settlements.
The [work plan](WORK_PLAN.md#execution-order) links the current work order to the landed evidence.

The [immutable-run profile](IMMUTABLE_RUN_PROFILE.md) describes the guarded deferred pair and its headless runner.
The [guarded report](evidence/immutable-runs/guarded/REPORT.md) covers publication, recovery and mounted delivery.
The [deferred work report](evidence/immutable-runs/guarded/deferred-work/README.md) identifies a recurring
local cost after reopen. The [oversized record experiment](evidence/immutable-runs/guarded/root-bytes/README.md)
reduces that cost for large records. The earlier small-edit cost remains visible.
The [all-command variant](evidence/immutable-runs/guarded/command-bytes/README.md) avoids those payload
moves in the matched runs. Assess the impact of native change hash growth during
[sustained typing](PARAGRAPH_DELIVERY_EXPERIMENT.md#sustained-input).
The [continuous input results](evidence/immutable-runs/guarded/continuous-input/README.md) show faster
projection during repeated delivery after reusing local manifest references. Pauses spanning multiple
key intervals occurred on that host, including on local input alone.
The [desktop assessment](evidence/immutable-runs/guarded/desktop/README.md) closes unit 10a
on the measured command-byte path. It records the earlier pauses and the cost of opening long History.
For the [earlier trie results](IMMUTABLE_RUN_RESULTS.md), use the
[pinned trie checkout](https://github.com/benoit-gl/coedit/commit/d1802941d7fc154af3ba94acd29f6f8f80ebdd14).
Run `npm run step3:immutable-runs -- --small --out PATH.jsonl` for a bounded smoke run.
The final comparison preserves the earlier failures. Gate B owns carrier selection.

The preliminary paired measurement runner's method and input profile are in `profile.json`.
The `npm run step3:measure` command records paired Yjs/Automerge and
structural allocator samples, medians, nearest-rank p95, encoded growth, CPU and memory
environment, exact installed package versions, and the `GITHUB_SHA` value in `step3-evidence/measurements.json`.
For standalone local measurements, set `GITHUB_SHA` to the checked-out commit and record any local
modifications separately; otherwise the recorded revision is null.
The measurement report is checkpointed after each completed row and is marked
incomplete until all workloads finish.
History measurements alternate candidates on the same host over five fresh
process samples at each count, without warm-ups. The edit loop and final encode
are timed separately; process wall time includes startup and setup. Per-process
peak RSS includes setup and encoding. The per-sample timeout is in the profile;
timeouts, explicit resource exhaustion, and unknown failures are distinct.
With five samples, nearest-rank p95 is the maximum and is not a reliable
estimate of tail latency; all raw samples remain in the artifact. Timeouts and
resource exhaustion are observations, not correctness thresholds. The standalone
measurement command refuses to overwrite an existing measurements file; the full
qualification runner requires an empty evidence directory.
Matching headless cases are grouped by workload and size; candidates alternate
order on each iteration. Every measured sample records its execution sequence,
position in that iteration, duration, and returned details. Warm-ups are not
reported as samples. Both carriers use the same integrated carrier and Range
abstraction.
All timings are **experimental**, never correctness thresholds.

The extended headless rows separately measure Range construction, one lazy
resolution, edits with probe values present, atomic structure and two payloads,
reload and retained-state materialization, and edit publication with unrelated
InlineContents. Their details specify whether projection or encoding is included. In particular,
`insert-and-project` includes apply, projection, and encoding, and
`opaque-replacement` includes replacement, projection, and encoding.
The unrelated-content scaling measurement can expose scans but cannot prove
that scans are absent. Retained probes are not registered product Range holders.

Carrier-neutral clipboard rows exercise below, at, and above each small fixture
guard and malformed JSON. Their timed interval includes parsing and a constant
time retained-source stub, not OS clipboard operations or real historical lookup.
The fixture values do not select production guards or demonstrate carrier
resource admission.

The browser fixture records synthetic keyboard-driver completion and nested
synchronous carrier publication separately in `editor-feedback.json`. Its
fresh 1,024-character fixture uses two warm-ups and five samples per candidate.
The adapter publishes synchronously; the driver interval includes publication
and driver overhead. It is not physical paint, OS input/IME, independent
asynchronous feedback, slow-persistence isolation, or a product latency claim.

The additional `editor-workloads.json` contains paired browser samples for
insertions at the start, middle and end, backspace, forward delete, selection
replacement and a Markdown source character. Unicode and line-feed cases
dispatch ProseMirror transactions directly; they are not physical keyboard or
IME measurements. Each sample starts with two Blocks and three InlineContents;
the target text is short and includes an emoji. The fixture explicitly opts in
to the pure local-dense position decoder. It records five samples and two
warm-ups per case and candidate in alternating order. The driver/dispatch
interval includes synchronous publication and does not measure paint or
independent feedback; the nested interval covers `applyChange` only. The p95
is the maximum of five values and does not estimate tail latency reliably.
Three additional cases insert one character at the middle of a uniformly
attributed target of 1,024, 10,000 or 100,000 UTF-16 units, with the same
unrelated contents and independent of effect-history growth. Seed, mounting,
selection and assertions are excluded from the action interval. These are
content-size probes, not slow-persistence/replica-delivery evidence. The
qualification adapter edits one InlineContent at a time and does not present a
multi-Block editor surface.

`downstream-isolation.json` records synthetic local edits while gated in-memory
persistence and inbound and outbound replica callbacks remain pending. After
release, it checks reload and replica convergence. These gates model nonblocking
downstream work, not real storage, network, scheduler contention or durability.
The local editor and carrier still publish synchronously; animation-frame
callbacks are not physical paint. The experiment cannot establish independent
feedback while canonical publication itself is slow.

The snapshot comparison uses the same carrier fixture for the `snapshot` and
`targeted` qualification variants. It separately measures loading, the first edit
after load, steady alternating insertion/deletion batches, and merge, restore,
and fallback-replacement transitions plus each following edit. Loading and
transition timings include validation moved to those operations; edit intervals
include internal
validation and projection but exclude the later verification snapshot and save.
The artifact includes raw samples, fixture dimensions, outcome
checks, and timing limitations. It varies unrelated text and opaque content,
target length, and Origin fragmentation; it does not prove constant-time editing.
Run it separately with `npm run step3:snapshot-comparison` only when its output
path does not already exist.

The snapshot comparison records its effective profile in each output row rather
than taking its shapes from `profile.json`. The script defaults to eight samples,
ten edits per steady sample, and ten warmup edits. It runs both variants on the
same encoded candidate-native genesis in one Vite SSR process. Candidate order is
fixed (Yjs, then Automerge); variant order alternates by sample. Each load and
transition sample uses a fresh carrier. Steady samples reuse the carrier, so
history grows during the run. Setup, fixture encoding and verification snapshots
are outside the timed intervals. The output records revision, working-tree status,
runtime, operating system, CPU, memory and installed package versions. A dirty
working tree must be identified separately if the output is used as evidence.
The current fixture uses ASCII target text and a human Origin; the fragmented
target profile varies Origins while preserving text length, but also grows history.
The profile does not yet cover the full device or browser envelope or all workload
dimensions in the work plan. A complete output means this diagnostic finished,
not that comparative qualification is complete. A failed run records an error,
but does not preserve completed rows from this standalone comparison.

The standalone comparison also runs a separate untimed editor diagnostic on a
single candidate-native genesis per shape. It pairs snapshot preflight and editor
projection with targeted preflight and editor projection. Optional passive
counters record successful payload projections and projected text units/spans,
opaque bytes copied by those projections, placement decodes, materialized liveness
token values and Yjs temporary text-edit preflight attempted input units. Maps identify the
entity, allowing target and unrelated work to be separated. Load, target read,
position creation, edit and position resolution have separate counters. Fresh
fixtures record merge, restore, replacement and their first and next edit in
separate phases. For fixtures with placements, an additional targeted run without
the pure-decoder opt-in observes fallback; this is one constructed case, not an
estimate of fallback frequency in representative workflows. The editor and
transition mutations use explicit attributed effect contexts. Paired final
projections and effect contexts are compared. Each counter is a count at a selected qualification
site, not a measurement of all allocation, full validation, retained-effect
traversal, Range-holder work or work inside the candidate libraries. The counters
are disabled during timings. A separate fresh-carrier editor sequence records up
to three raw elapsed samples in fixed variant order, excluding load and checks;
these diagnostic samples do not support a tail or user-perceived latency claim.
The existing transition timing remains an applyChange/preflight comparison and
does not time full editor operations. The opaque count and size dimensions now
include 1 by 4096 bytes, 20 by 256 bytes and 20 by 4096 bytes; the other shapes
and confounding history limits described above still apply.

The deterministic routing test observes calls to the public snapshot method and
position decoder during a carrier `applyChange`. It checks both the opted-in fast
path and the arbitrary-decoder fallback. It does not instrument every internal
traversal, liveness token, payload copy or Range holder, and cannot prove the
absence of all document-wide work. In particular, editor reads and position
operations can separately call `snapshot()`. These carrier-only measurements do
not establish that an end-to-end editor keystroke avoids whole-document work.

Run the existing headless and Chromium suites separately before comparing
candidates. Candidate save/load counts as reload, **not** native compaction.
Automerge has no exposed native compaction operation in the pinned adapter.
A Loro cursor/movable-tree benchmark is reference-only and must never become
a selectable carrier or a production dependency.

After `npm run bootstrap`, run `npm run step3:qualification` for the full
comparison. The Loro stage installs its pinned package into the ignored
`.step3-loro-reference/` directory on first use. Set `LORO_REFERENCE_ROOT`
only to use a different isolated installation location.
The runner requires an empty `step3-evidence/` directory. Preserve or move
earlier results before another run, including after a failed run.

Resolve mandatory gaps identified in the [decision evidence](UNIT11_RESULTS.md)
before Gate B. The workflow artifact stores raw samples;
it supplements the committed evidence. Gate B owns candidate selection,
replacement rules and guard values.

History, replacement and lifecycle probes and their limits are recorded in
[HISTORY_REPLACEMENT_LIFECYCLE.md](HISTORY_REPLACEMENT_LIFECYCLE.md).

The [structure, allocator and Range profile](STRUCTURE_ALLOCATOR_RANGE_PROFILE.md)
describes the bounded comparison and its independent dimensions.
The [structure, allocator and Range results](STRUCTURE_ALLOCATOR_RANGE_RESULTS.md) record the paired observations,
source identity, raw samples and limits.
