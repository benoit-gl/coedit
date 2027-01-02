# Step 3 comparative qualification work plan

This is an execution aid for the remaining Step 3 qualification work in merge units 8-12. The
[scaffolding plan](../../../SCAFFOLDING_PLAN.md) owns work order and exit gates;
the [verification plan](../../../docs/MVP_VERIFICATION_PLAN.md) and focused
specifications own the requirements. This checklist does not change their
authority, promote performance targets, or make every proposed experiment a
new correctness gate. Existing fixtures and results are starting evidence, not
proof that comparative qualification is complete. Reassess each item against
the current revision before implementation.

For each item, identify the governing requirement or selection question, inspect
existing evidence, and close it with a reproducible result or a documented,
justified limitation. Mark mandatory failures and inconclusive evidence
explicitly. A limitation does not waive an applicable mandatory invariant.
Choose bounded workloads that distinguish alternatives; expand them when
results leave a decision-relevant question unresolved. Record what was tried,
what was observed, and what remains unknown. Do not imply that every suggested
dimension requires a separate benchmark or that an unmeasured case passed.

## Execution order

The [Merge 8 evidence account](MERGE_8_EVIDENCE_ACCOUNT.md) maps the unit 8 checklist items below to landed
profiles, tests, raw completion records and bounded dispositions. Its H1-H5, S1-S3 and A1-A4 identifiers follow the
item order within the three unit 8 sections. Checked unit 8 items below mean the evidence, limitations and remaining
owner have been accounted for, not that every suggested experiment ran or a mandatory invariant passed. The [unit 11 record](UNIT11_RESULTS.md)
reconciles those results. Failures and inconclusive outcomes retain their status.

1. Reconcile the unit 8 evidence foundation, including the landed admission, clipboard and media boundary evidence.
   This accounting is recorded in the evidence account; required checks and normal PR review/merge remain its closure
   steps. Prior partial PRs remain bounded evidence, not final comparative qualification.
2. Complete the unit 9 representative browser and Loro workloads with a recorded methodology. This can proceed in
   parallel with unit 10 when the fixtures and dependencies permit. The bounded observations and method are now
   recorded in the [browser/reference results](BROWSER_REFERENCE_RESULTS.md); eligibility and final comparison remain
   separate obligations.
3. Unit 10a passed the [desktop assessment](evidence/immutable-runs/guarded/desktop/README.md).
   The following investigation began after the [writable-open experiments](evidence/immutable-runs/writable-open/REPORT.md).
   Keep the flat-map, trie and fresh-actor first-edit counterexamples. Two questions now distinguish the next candidates.
   Can two editors split or join adjoining paragraphs while a concurrent edit reaches its intended surviving text?
   Can a reopened writer or a live peer reuse prior validation while still checking a command against its authored base?
   Compare direct replay with a recovered checkpoint on linear history and on forks that predate the checkpoint.
   For a mounted pair, measure time to first editable frame, local feedback during delivery and receipt to visible remote
   edit. Keep paragraph count, text, Origin, effect identity and retained Versions as independent oracles.
   The [unit 10 experiment plan](PARAGRAPH_DELIVERY_EXPERIMENT.md) gives the two-editor fixtures, passing results
   and order for the recovery and mounted-editor comparisons.
   The [checkpoint result](UNIT10_SCENARIOS.md#checkpoint-and-native-work-follow-up) answers the bounded
   recovery cases. Retain the trie peer-load and registration failures as historical controls.
   The [ordered writer results](UNIT10_SCENARIOS.md#ordered-writer-results) cover the change-message lifecycle
   and separate registration from recurring work. The [live projection results](UNIT10_SCENARIOS.md#live-projection-results)
   show lower ordinary remote latency during typing in the matched small cases. Account for the native
   copies and per-join actors before qualifying recurring work. Count any ordinary reconciliation against
   that workload, including the first edit after idle multi-peer sync.
   Exercise [atomic delivery of ordinary edit batches](ORDINARY_EDIT_REPRESENTATION_DESIGN.md#atomic-delivery-of-ordinary-edit-batches)
   against the seven-edit return packet and check rollback, concurrent edits and independent cold replay.
   The [batch results](UNIT10_SCENARIOS.md#ordinary-edit-batch-results) show both directions using live
   projection. Account for two native forks and a new join actor even on repeat concurrent delivery.
   The [settlement investigation](UNIT10_SCENARIOS.md#settlement-results) found that ordered replay saved
   a fork but retained the join actor. Writer reuse moved work to later packets or lost expected joins.
   The [deferred join results](UNIT10_SCENARIOS.md#deferred-join-results) remove the extra actor for two
   ordinary tips. Account for staging copies, checkpoints on unsettled pairs, wider concurrent input and
   reconciliation across Version capture or reopen before considering the alternative layout.
   The [continuation results](UNIT10_SCENARIOS.md#resuming-a-deferred-pair) cover two-head receipts,
   arrival after reopen and concurrent Version capture. Verify ordinary fallbacks, staging cost and the
   [readiness contract](ORDINARY_EDIT_REPRESENTATION_DESIGN.md#continuing-from-a-deferred-pair) before adoption.
   The earlier evidence left scenario 6 open under the [writer criteria](ORDINARY_EDIT_REPRESENTATION_DESIGN.md#writer-registration-and-delivery).
   The [guarded qualification](evidence/immutable-runs/guarded/REPORT.md) identified copying on the first key.
   The [deferred work comparison](evidence/immutable-runs/guarded/deferred-work/README.md) separates one-time
   repacking from repeated buffer moves. Older changes in unrelated content still affect later keystrokes
   after reopen. The [native byte experiment](evidence/immutable-runs/guarded/root-bytes/README.md)
   reduces copying after large replacements. Retain the separate small-message History counterexample,
   the incoming staging costs and the historical controls.
   The [all-command byte layout](evidence/immutable-runs/guarded/command-bytes/README.md) completes both
   checkpoint lifecycles. Native buffer growth still moves older change hashes on ordinary edits.
   Record cloning on fresh open and staging peer delivery separately. Qualify
   [continuous input](PARAGRAPH_DELIVERY_EXPERIMENT.md#sustained-input) under
   [verification §6.6](../../../docs/MVP_VERIFICATION_PLAN.md#66-performance-qualification). Check whether
   local feedback remains uninterrupted and queues drain. Internal work alone no longer decides eligibility.
   The [sustained measurements](evidence/immutable-runs/guarded/continuous-input/README.md) show that
   reusing local manifest references cuts the cost of repeated delivery. The queues drain, but interruptions
   remained even without peer delivery on the shared host. The [desktop record](evidence/immutable-runs/guarded/desktop/README.md)
   separates dispatch, publication, callback gaps and drain. The command-byte path passed there.
4. Unit 10b exercised [Yjs command bytes](#yjs-command-bytes) under the current continuous-input criterion.
   The [results](evidence/unit10b/README.md) extend the ordinary-edit evidence.
5. Unit 11 combines the [original campaign](UNIT11_MEASUREMENTS.md) under the [recorded profile](profile.json)
   with the separately measured unit 10b comparison. Keep their host profiles and intervals distinct.
   Repeat affected evidence if the underlying implementation changes.
6. Unit 11b addresses the [eligibility gaps](#carrier-eligibility-closure-unit-11b) in the same PR.
7. Record carrier, allocator and policy selections separately in unit 12, Gate B, using already exercised mechanisms.

The checklist below organizes evidence, not an authorization to combine or split the merge units. The scaffolding plan
owns the units, their prerequisites and closure criteria. Intermediate PRs and exploratory profiles do not close unit 11
or Gate B. Preserve findings and exact revisions, and obtain a decision before a material architecture, interface or
accepted-behavior choice.

## Reproducibility and measurement

- [x] Define or record the effective shared fixture profile, including relevant
      text, history, structure, Origin, opaque payload, concurrency, Range and
      resource dimensions. Include constants outside the profile in the recorded
      configuration. Record independent and combined dimensions.
- [x] Compare equivalent logical fixtures and starting histories on the same
      recorded environment. Check semantic equivalence, record candidate order,
      warm-ups, process policy, sample counts and raw distributions. Use enough
      samples for any tail claim; otherwise state the statistical limits.
- [x] Define timing boundaries for setup, preparation, mutation, projection,
      encoding, reload, materialization and verification as applicable. Record
      hardware, OS, runtime, browser and dependency versions, configuration,
      checked-out revision and, where relevant, PR head and test-merge revisions.
- [x] Preserve partial results and distinguish timeout, resource exhaustion,
      explicit refusal and unknown failure. Consider an evidence manifest to
      identify expected outputs, completion state and profile. An incomplete run
      must not appear complete. Record the intended device/browser envelope and
      whether further environments are needed; do not generalize a Linux runner
      result to all devices.

## Ordinary edits and feedback

**Investigation disposition:** closed with measured evidence in the [auditable result](ORDINARY_EDIT_RESULT.md).
The checked items mean the questions were exercised and classified, not that the mandatory invariant passed.
The checklist below records the earlier cost investigation. Keep its conclusions under the criterion then in force.
Gate B cannot treat the incremental experiment or green correctness checks as production eligibility.

- [x] Investigate retained placements with arbitrary stateful position decoders,
      which currently fall back to full preflight, and determine which decoder
      semantics the production-compatible path requires. Resolve the normal-typing
      whole-document-work criterion without silently narrowing the allocator
      interface. Escalate any material design choice.
- [x] Instrument snapshots, unrelated payload and placement traversal, position
      decoding, opaque copying, full validation and Range-holder enumeration as
      relevant. Test that qualified ordinary edits do not perform prohibited
      document-wide work; timing alone cannot establish its absence.
- [x] Vary unrelated Blocks, placements, text and opaque contents independently
      of target size. Compare target length and Origin fragmentation, including
      boundaries. Investigate full target reconstruction and temporary validation
      costs. Separate liveness-token, carrier-history and payload-effect-history
      growth where feasible.
- [x] Compare snapshot and targeted variants on matched fixtures and outcomes,
      including rejection and atomicity. Measure load, merge, restore, replacement,
      first following edit and warm edits; account for work moved to transitions.
      Characterize fallback paths and their occurrence in representative workflows.
- [x] Separate editor-local update, synchronous canonical publication,
      projection and driver completion where observable. Measure the specified
      experimental calibration interval and investigate slow local publication.
      Animation-frame callbacks are not physical paint. Any decoupling design
      requires a decision; a fixture must not disguise synchronous work.

## Carrier history, replacement and lifecycle (unit 8 evidence)

H1-H5 are accounted for in the [history matrix](MERGE_8_EVIDENCE_ACCOUNT.md#history-replacement-and-lifecycle).
The [comparison](UNIT11_MEASUREMENTS.md) distinguishes combined profiles from independent growth probes.
Any new mechanism needed for an eventual policy must be exercised before selection.

- [x] Extend history-size and shape coverage beyond sequential single-character
      appends: consider deletes, replacements, multiple contents, structural and
      mixed opaque/text effects. Separate visible content size from history length,
      and record larger practical points or explicit resource/time outcomes.
- [x] Characterize wide causal frontiers, merge fan-in and ancestry lookup;
      repeated Block and InlineContent activity and liveness-token growth; and
      retained replacement alternatives, losing-branch edits and ancestry chains.
      Attribute costs where feasible rather than assuming one cause.
- [x] Compare text/text, opaque/opaque and mixed-type replacements, including
      two and more concurrent alternatives and concurrent insert, delete and
      fine-grained replacement. Exercise causal precedence across unrelated effects,
      delivery faults and reload; verify convergence, attribution, identities and
      retained evidence. Measure merge, validation, projection, reconstruction and
      encoded growth where selection-relevant.
- [x] Compare already exercised winner and mixed-operation alternatives by
      metadata, reconstructibility, complexity and contract compatibility.
      Record evidence without selecting the Gate B policy.
- [x] Separate capture, historical materialization, restore, serialization and
      reopen costs across relevant sizes and repeat representative edits after
      lifecycle transitions. Record supported native garbage collection or
      compaction and unsupported operations; do not invent an equivalent operation.
      Capture resource observations and collection limitations for relevant
      workloads beyond the isolated history loop.

## Structure, allocators and Ranges (unit 8 evidence)

S1-S3 are accounted for in the [structure matrix](MERGE_8_EVIDENCE_ACCOUNT.md#structure-allocators-and-ranges).
Fractional parentage fails; holder-scan evidence is limited to the fixture boundary. Unit 11 retains these outcomes
and limits, and Step 6/Gate C owns production Range representation obligations.

- [x] Measure Block create, move, subtree move, delete and repeated moves,
      including mixed structure and multiple text/opaque payload transactions.
      Vary relevant Block and sibling counts, depth, subtree size and placement
      history; check atomic publication and equivalent projection. Measure
      convergence and serialized carrier growth under structural stress.
- [x] Compare allocator allocation, ordered runs, comparison, sorting,
      encoding/decoding and narrow-gap growth. Record position-length distributions,
      collisions, collision runs, normalization, concurrent-run interleaving,
      parentage and practical exhaustion behavior. Identify invariant failures,
      explicit failure behavior, repair needs and cost for each candidate.
- [x] Extend Range construction and lazy-resolution scaling across holder
      counts and document shapes. Measure representative move, deletion, split,
      merge and replacement lineage, multiple members, and retained-state growth.
      Check behavior after edits, reload, historical materialization and supported
      lifecycle operations. Unresolved members must not attach merely to equal
      content. Instrument edits and moves to detect scans of unrelated holders.
      This is feasibility evidence, not the final Range representation.

## Admission, clipboard and media boundary (unit 8)

A1-A4 are accounted for in the [boundary matrix](MERGE_8_EVIDENCE_ACCOUNT.md#admission-clipboard-and-media-boundaries).
Normal-runtime exhaustion safety remains inconclusive, and source matching is not authenticated provenance. Unit 9
owns broader browser characterization; unit 11 owns final evidence, with only exercised policies selectable in unit 12.

- [x] Characterize fine-grained text and opaque admission over relevant sizes,
      operation counts, Origin fragmentation, payload distributions and concurrent
      alternatives. Measure decoding, copying, publication and encoding as useful.
      Record practical completed points and failures as observations, not semantic
      maxima.
- [x] Exercise candidate admission and guard mechanisms, including controlled
      failure, and verify explicit rejection and unchanged committed state. Compare
      fixed, adaptive, operation-specific and normal-runtime safe-failure options
      where applicable. An uncontrolled out-of-memory crash does not prove atomic
      refusal. Gate B selects the behavior and any values.
- [x] Expand private clipboard guard and malformed-input cases across independent
      dimensions and realistic fragments. Measure actual retained-source resolution
      where applicable, including unresolved and post-reload cases. Verify atomic
      failure and plain-text fallback with imported/unknown Origin. Preserve
      self-contained clipboard data; fixture limits are not production selections.
- [x] Summarize supported, unsupported, invalid and non-exact raw/coarse
      conversion outcomes and carrier independence. Exercise malformed carrier
      state, retained metadata and position or codec failures for explicit,
      atomic outcomes. Do not select the Step 4 production parser or processor.

## Browser and reference workloads (unit 9)

The [unit 9 results](BROWSER_REFERENCE_RESULTS.md) and [method](BROWSER_REFERENCE_PROFILE.md) record the four workload
questions below with explicit bounded observations and limitations. Checked items mean those experiments and their
methodology are recorded, not that production eligibility or final comparative qualification passed. The earlier
[PR 52 execution](MERGE_8_EVIDENCE_ACCOUNT.md#supplementary-pr-52-executions) remains supplementary historical evidence.

- [x] Extend representative editor operations across target sizes, Origin
      distributions, realistic Markdown-like and Unicode content, and larger
      unrelated multi-Block state. Record exact-preservation or atomic-rejection
      behavior for relevant native-string edge cases, including surrogate boundaries.
- [x] Exercise delayed downstream work across an asynchronous scheduling
      boundary and verify local editing and eventual reload/convergence. Record
      what is simulated. Observe editing after inbound changes, reload, restore and
      replacement, including selection and position behavior.
- [x] Document synthetic keyboard, transaction, composition and clipboard
      methods and the limits of OS input, IME, storage, network and paint evidence.
      Do not require a full product editor or OS automation unless an unresolved
      requirement needs it.
- [x] Assess and summarize the recorded pinned Loro cursor/movable-tree reference; obtain additional observations
      only where the unit 9 requirements need them. Describe
      operation and interval differences before comparing numbers. Keep Loro
      outside the selectable candidates, common correctness gate and production
      dependencies.

## Yjs command bytes

**Unit 10b.** Can Yjs keep local feedback uninterrupted with one immutable
byte value per authored command as the number of retained client IDs grows? The
[integrated text investigation](ORDINARY_EDIT_RESULT.md) used native text. The later
[scalar-marker probe](IMMUTABLE_RUN_RESULTS.md#disposition) found work proportional to retained clients
and stopped before editor integration. Neither tested this layout during continuous typing.
Under [verification §6.6](../../../docs/MVP_VERIFICATION_PLAN.md#66-performance-qualification), count that
work and measure its effect on the user. Preserve both earlier results.

The [unit 10b record](evidence/unit10b/README.md) identifies the runs, checks and remaining limits.
Checked items mean the investigation has an observed disposition. Carrier eligibility remains open.

- [x] **Isolate native costs.** On pinned Yjs 13.6.32, repeat the
      [scalar control](immutableRecordWork.test.ts) alongside a fixed-size command in a `Y.Map<Uint8Array>`.
      Hold 128 prior records and one active writer fixed while varying retained client IDs across 1, 8, 32
      and 128. With one client, vary prior records across 1, 128 and 1,024. Observe the update listener,
      incremental bytes, synchronization to a peer and cold reopen. Measure native visits separately from
      uninstrumented timings. A visit count alone cannot end the experiment.
- [x] **Verify the command path.** Use public Yjs APIs with a private `Y.Doc`. Append owned canonical
      command bytes under distinct keys. Keep the authored bytes separate from the Yjs updates that carry them.
      Reuse Coedit's immutable-run ordering, visibility, attribution and projection. Exercise actual edits.
      Preserve the [Yjs publication and recovery rules](ORDINARY_EDIT_REPRESENTATION_DESIGN.md#yjs)
      while changing the scalar layout. Prove duplicate delivery is harmless and conflicting bodies with
      the same record ID remain detectable. Test mutation through aliased buffers, overwrite, deletion,
      out-of-order delivery and failure during a transaction. Check that no partial state or update escapes.
      Verify exact text, Origin, retained Versions and convergence after recovery and reopen with GC enabled.
      If a required guarantee fails, record the counterexample and stop before timing the editor.
- [x] **Compare mounted editors.** Pair the verified path with
      [Automerge using bytes for every command](evidence/immutable-runs/guarded/command-bytes/README.md)
      on the same host and browser. Repeat the [desktop bursts](evidence/immutable-runs/guarded/desktop/README.md)
      at 60 and 80 ms with corrections, caret motion and directed selections, locally, during synchronized
      peer edits and with delayed delivery and storage. Include first input without preparation, a peer's
      first edit and edits after reopen. Check both writer ID orders and retain the writer across delivery.
      Compare 1 and 128 retained clients at fixed history. Separately vary preceding edit size, history
      (up to 1,020 earlier edits) and unrelated content (64 extra Blocks). Use matched
      logical histories and check exact publication order, selections, attribution and convergence.
      Measure scheduled input through dispatch, publication, projection and the first matching frame
      before paint. Record stalls, backlog and drain, and peer receipt through visibility. Charge recurring
      reconciliation to ordinary delivery. Report opening, bulk catch-up and recovery costs separately.
- [x] **Record the disposition.** Follow the [measurement checklist](#reproducibility-and-measurement).
      Retain raw results and logs including partial runs. Report observed interruptions or growing backlog
      as failures on the exercised profile. Identify unsupported or inconclusive cases and any skipped stages.
      Compare storage, recovery journal growth and custom machinery under
      [§6.7](../../../docs/MVP_VERIFICATION_PLAN.md#67-structural-carrier-qualification).
      A positive result warrants running the applicable common suites and updating the
      [comparison](UNIT11_RESULTS.md) for this layout before selection. Prior adapter results cannot transfer.
      Keep the independent clipboard, replacement, Origin and allocator findings visible.

## Final comparative record (unit 11)

- [x] Run the common verification and comparative qualification on the final
      implementation revision under the recorded profile. Preserve machine-readable
      raw results and logs as Actions artifacts; link runs and distinguish revision
      identities. Artifacts can expire: commit the profile, method and summarized
      evidence needed for a durable record.
- [x] Map mandatory requirements to tests, measurements and results, with
      pass/fail/unsupported/inconclusive status and limitations. Reconcile earlier
      partial runs and incomparable timing intervals. Record failures and unresolved
      questions without claiming qualification from a clean benchmark alone.
- [x] Summarize candidate and allocator capabilities, growth, safe failure,
      lifecycle support, adapter complexity, dependency versions, licenses,
      maintenance and integration risks. Include relevant distribution obligations.
      Explain eligible and ineligible alternatives and their tradeoffs, including
      structural interleaving and replacement evidence.
- [x] Prepare the evidence for carrier, allocator, winner rule, mixed operations,
      string domain, admission and clipboard decisions. State whether the proposed
      options already have exercised mechanisms and fixtures. Do not make those
      selections in this unit.
- [x] Close the unit only when the applicable requirements and selection
      questions are auditable from the committed record, including profile, method,
      environment, revision, results and limitations. Gate B remains a separate
      decision; later production core, History, final Range representation,
      portable format and full editor work retain their planned ownership.

## Carrier eligibility closure (unit 11b)

The [unit 11b results](UNIT11B_RESULTS.md) account for each item below. A check marks an
exercised question with a recorded disposition. Unit 11b is closed. The observed interruptions
block [Step 4 acceptance](../../../SCAFFOLDING_PLAN.md#continuous-typing-optimization-and-acceptance).
Unit 12 can record the architectural choice from the exercised mechanisms.

The [comparison](UNIT11_RESULTS.md) supplies the baseline. Preserve its three historical adapters and
the narrower Unit 10b conclusions. Use qualification-private mechanisms on the actual byte layouts.
A pass from a different layout cannot substitute for evidence. Do not install a production default.

- [x] **Common carrier suite.** Extend the private Yjs command store and immutable-run projection to
      integrated placement and liveness, mixed payload changes, opaque content, capture, restore,
      effect evidence, Range and editor operations. Retain the incremental typing path, GC, atomic
      refusal and failure recovery. Check ordinary and reordered delivery, forks, duplicates and reload.
      Exercise input admission, replay and the applicable lifecycle and resource probes on both layouts.
- [x] **Observable replacement.** Exercise a specified existing causal frontier ranking on current state,
      including a write to a losing branch, causal successors, same-type and mixed replacements and reload.
      Verify the winner and retained alternatives independently of transport order and native tie breaks.
- [x] **Authorship and text.** Publish immutable document-scoped Origin records with their creating effects.
      Resolve detached records for the same Version as the projected material. Check distinct events by one
      agent, conflict rejection, copy and restore. Exercise editing, delivery, attribution, Range, mounted
      clipboard and reload under both actual labels, `text/plain` and `text/markdown`.
- [x] **Copy and paste.** Preserve same-document opaque copy derivation and validated text paste over
      a selection and across multiple Origins. Verify actor and source separately, atomic refusal,
      invalid-fragment fallback and recovery after reopen.
- [x] **Structural placement.** Exercise Fugue through both integrated byte carriers, including narrow-gap
      concurrent parent and child runs, liveness, moves, mixed changes and serialization. Retain the
      counterexamples for local dense and fractional indexing. Exercise the allocator in mounted editing.
- [x] **Paired feedback.** Run the full seven starting conditions at 60 and 80 ms with local,
      synchronized and delayed delivery and storage. Pair the same logical histories on one runner per
      comparison, warm up and repeat 450 inputs in both orders. Record observed frames, queues, first
      input, publication, recovery, storage and peer costs. Report differences and processing headroom
      under [§6.6](../../../docs/MVP_VERIFICATION_PLAN.md#66-performance-qualification). Keep raw
      artifacts, source and environment identities, errors and omissions. Preserve interruptions.
- [x] **Disposition.** Refresh the evidence and complexity comparison for each exact representation.
      Identify verified choices and any remaining mandatory failures before the unit 12 decision.
      New product semantics, final policy selection and production promotion remain outside this unit.

### Follow-up on local interruptions

The [four-editor results](FOUR_WAY_RESULTS.md) record this comparison and the remaining blocker.
Compare a native textarea, a bare ProseMirror view using the same flat schema, and both integrated
command-byte paths in a single serial cloud job. Use the three starting conditions that produced
interruptions, covering long history and both sizes of preceding edit. Repeat 60 and 80 ms typing
with local, synchronized and delayed input. Rotate and reverse order within matched groups.

Keep the controls free of persistence and carrier processing. Replay the corresponding suffix edits,
preserve both selection endpoints and check each key before the next one. Compare time before keydown
and time to a matching callback separately. Keep the existing integrated correctness checks, processing
scenarios and raw journals. Treat shared pauses and differences as evidence for investigation.
A control cannot excuse an interruption or decide Gate B.

### Trace the renderer during local typing

The [renderer results](RENDERER_RESULTS.md) record this investigation and its limits.
Investigate the [long pauses](FOUR_WAY_RESULTS.md) on one runner with local input every
60 ms after the long history and after the large preceding change. Repeat both orders with
bare ProseMirror, Yjs and Automerge. Correlate driver issue, keydown, publication, storage
and frame times with renderer tasks, thread CPU time and garbage collection. Check that
every traced key corresponds to the same input in the journal.

Compare ordinary writes with a diagnostic that holds the same native updates until after
typing, then drains them to IndexedDB and verifies recovery. Preserve the backlog. Keep
these traces separate from the uninstrumented comparison. A pause reproduced without
in-burst writes does not require those writes. Shared symptoms alone cannot identify a
shared cause. Leave pauses unexplained when the traces cannot distinguish the mechanisms.
This experiment changes no eligibility rule, persistence contract or production scheduling.
