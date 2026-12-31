# Step 3 comparative qualification

**Unit 11 records evidence for [Gate B](../../../SCAFFOLDING_PLAN.md).** No carrier, allocator,
policy or production limit is selected. [Measurements](UNIT11_MEASUREMENTS.md) identify the exact
implementation, paired samples, resources, environment and reproduction method. The separate
[desktop bursts](evidence/immutable-runs/guarded/desktop/README.md) test the mandatory feedback criterion.

The [unit 11b follow-up](UNIT11B_RESULTS.md) evaluates integrated command bytes on both carriers.
The dispositions below apply to the earlier implementations and their measured revisions.

## What the evidence permits

**No representation is ready for a Gate B selection on this record.** The following prerequisites need
attention before the decision change. The adapters have no verified live winner under either
candidate ranking. The path with a passing Windows typing result cannot yet copy opaque
content with derivation or handle all required private text paste shapes. The common suite also
lacks matching coverage of both allowlisted Media Types and full Origin record identity.

- **The original integrated Yjs v13 and Automerge adapters** pass the tested copy and convergence cases.
  Sustained local feedback with delivery is **inconclusive** for these representations. Do not qualify
  either from isolated command times or from a burst run on another representation.
- **Automerge with all command payloads in native byte values** passes the exercised desktop typing
  and ordinary peer workloads. The earlier shared-host interruption is a **fail** on that host.
  Opening and replay can take seconds. Same-document opaque copy with derivation
  and private paste over a selection or with multiple Origins are **unsupported**. These gaps prevent selection.
- **Yjs with immutable command bytes** is a separate ordinary-edit investigation.
  [Unit 10b](evidence/unit10b/README.md) found that the native client sweep persists. Both byte layouts
  **passed** the synchronized 450-key trials with one and 128 retained writers on GitHub Actions.
  Both **failed** uninterrupted feedback on the shared development host. The Yjs prototype preserves the
  exercised edits, concurrent delivery and recovery. Its text-only scope leaves common requirements
  unsupported. No Windows typing result exists for this layout.
- **Fugue** remains an allocator candidate on the tested cases. **Local dense and fractional
  indexing fail** concurrent parentage even after order-preserving normalization. See the
  [narrowed interval](#concurrent-runs-after-gap-narrowing). Loro is a reference only.
- The [selection rule](../../../docs/MVP_VERIFICATION_PLAN.md#67-structural-carrier-qualification)
  favors working incremental Yjs. Automerge must also materially reduce custom machinery enough to
  offset its integration risk. Faster feedback on one host does not establish that reduction. A
  justification must identify what can actually be removed. If no candidate clears both conditions,
  return to planning before adopting a carrier. Do not use unit 12 to waive a failure or add a mechanism.

## Mandatory checks and their scope

These dispositions follow [verification §§4 and 6](../../../docs/MVP_VERIFICATION_PLAN.md).
**Pass** applies to the cited fixtures, **fail** records a counterexample, **unsupported** indicates
a missing operation and **inconclusive** means the evidence cannot establish the claim.
The original common comparison distinguishes three implementations. The following matrix applies
only to Y, A and C. The subsequent [unit 10b comparison](evidence/unit10b/README.md) reports its
additional representation separately.

- Y and A denote the [integrated](../integrated/README.md) Yjs and Automerge adapters.
  Both also have focused payload and structure adapters.
- C denotes the Automerge layout with paragraph routing 3 and native bytes for every non-genesis
  command partition. The [common semantic factory](../immutableRuns/commandByteFixture.ts) uses
  local dense positions. The desktop and lifecycle timing fixtures use a pure string codec. Its native history,
  authored records, indexes and projection differ from A. The common tests instantiate C explicitly.
  Only the named C experiments measure that path. Timings, native cursor choices and GC behavior
  do not transfer between implementations.

| Requirement                                                            | Disposition                                                                    | Exercised behavior and boundary                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| §6.1 Media Type, exact opaque and raw/coarse conversion                | Pass                                                                           | [Payload](../payload/carrier.test.ts) and [admission](ADMISSION_BOUNDARY_PROFILE.md) distinguish syntax errors, preserved parameters and casing, allowlisted dispatch, unfamiliar opaque values, exact UTF-8, unsupported profiles, invalid input and non-exact output. Codec fixtures operate on detached material independent of carrier. [Integrated tests](../integrated/integratedDocument.test.ts) cover mixed changes including C. Step 4 owns production codecs.                                                                                                                                                                |
| §§6.1–3 attribution, editing and replacement                           | Pass for fixture attribution, exact or refused input and retained alternatives | [Payload](../payload/carrier.test.ts), [integrated](../integrated/integratedDocument.test.ts) and [retained effects](../integrated/retainedRange.test.ts) check identity across replacement, detached buffers, exact text and attributed runs, opaque Origin, trusted actor context, text copy and restore. Rejected mixed operations preserve the base. See winner and domain limits below.                                                                                                                                                                                                                                            |
| §6.1 same-document opaque copy                                         | Pass Y and A, unsupported C                                                    | The [copy and restore fixture](../integrated/retainedRange.test.ts) copies retained bytes to a fresh identity. Y and A preserve bytes, Origin, actor and source across reload. C refuses atomically. All three restore the original opaque value, Origin and restore attribution.                                                                                                                                                                                                                                                                                                                                                       |
| §§6.1 and 6.5 current winner under a specified rule                    | Inconclusive on Y, A and C                                                     | Both rankings recover the expected captured alternative. Neither is verified as the rule for the current value.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| §6.4 editor and lineage                                                | Pass in the cited cases, unsupported C paste shapes below                      | [Mounted views](../editor/prosemirrorView.browser.test.ts) include C. [Editor](../editor/editor.test.ts), [adapter](../editor/prosemirrorAdapter.test.ts) and [incremental](../editor/incrementalProsemirror.browser.test.ts) controls cover position-sensitive typing, selection, source syntax, line feeds, split/join, undo/redo, composition, clipboard and lifecycle. Synthetic events establish adapter behavior only. The burst binding exercises a subset.                                                                                                                                                                      |
| §6.5 delivery faults and atomic publication                            | Pass                                                                           | [Integrated](../integrated/integratedDocument.test.ts), [causal](../integrated/causalPayloadHistory.test.ts), [shared-generation](../integrated/sharedGeneration.test.ts) and [replacement](../integrated/replacementFanIn.test.ts) cases cover adjacent and concurrent changes, duplicate, delayed, reordered and reunited replicas. Check logical content, attribution, actor/effect identities, placements and liveness, including unrelated payload isolation. One native change covers mixed operations. [Recovery](../immutableRuns/publicationFailure.test.ts) distinguishes preflight refusal from a throw after native commit. |
| §6.5 Range feasibility                                                 | Pass                                                                           | [Retained Ranges](../integrated/retainedRange.test.ts) and [persisted transitions](../immutableRuns/rangeTransition.test.ts) include C. One and multiple members, greedy and preceding-sticky boundaries, split/merge, move, deletion, omission, equal-text replacement, opaque refusal and retained resolution are exercised. [Scaling](evidence/unit11/ranges.csv) covers Y and A. The holder-access trap cannot detect native internal work. Final representation belongs to Gate C.                                                                                                                                                 |
| §6.5 capture, materialization, recovery and growth                     | Pass on exercised shapes, inconclusive for full lifecycle at 5,000 effects     | Retained tokens, exact materialized past, restore with preserved Origin and fresh identity, following edit, merge and native save/reload are tested. Y runs automatic GC. Native compaction on A and C is **unsupported**. Reload measures the portable-open surrogate. Permanent Versions, portable export and general reconstruction from arbitrary heads remain outside the fixture.                                                                                                                                                                                                                                                 |
| §6.6 first use, continuous local editing and ordinary incoming changes | Pass on C desktop, fail on earlier shared host, inconclusive on Y and A        | See [feedback](#feedback-and-incoming-work). Programmed transport delay and storage have separate endpoints. Short driver or transaction timings cannot settle the sustained criterion.                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| §6.7 structure                                                         | Pass for tested carriers, allocator exception below                            | [Placement](../structure/structuralOperationPlacement.test.ts), [structural carrier](../structure/structuralCarrier.test.ts) and common integrated tests check projected preorder, depth, fresh run order, conflicting moves, move and payload activity over delete, surviving children, exact reload and atomic mixed refusal. Liveness participates in the conflict directly. Descendant activity does not resurrect an ancestor.                                                                                                                                                                                                     |

**Origin record identity (§6.3) is inconclusive on Y, A and C.** The
[qualification Origin](../payload/carrier.ts) has an ID and source kind. The fixtures verify
detached, attributed units and retained operations. They cannot establish the complete catalog
contract. The [payload tests](../payload/carrier.test.ts) distinguish human and AI records
sharing an ID. [Clipboard lookup](../editor/clipboard.ts) indexes by ID and checks the kind.
The [typing driver](unit10Browser.mjs) uses one Origin per writer across many distinct effects.
Separate actor/effect IDs do not prove unique attribution per Contribution. Before selection,
account for distinct same-author events linked by agent ID, unambiguous catalog resolution and
public inspection of each immutable OriginRecord. Product History remains a later step.

**Coverage by Media Type is inconclusive for all three adapters.** The
[fine-grained contract](../../../docs/FINE_GRAINED_TEXT_AND_ORIGIN.md) requires the same suite for
`text/plain` and `text/markdown`. The [payload](../payload/carrier.test.ts) and
[incremental editor](../editor/incrementalEditor.test.ts) cases include Markdown. The common
shared-generation, retained Range and mounted private-copy controls use `text/plain`. Markdown
syntax in a plain string does not exercise dispatch under the Markdown label. Require matching
edit, delivery, attribution, Range, editor and reload coverage on both labels before selection.
The pass entries above are limited to their actual fixtures.

At 5,000 attributed effects the [paired history probe](../../../scripts/step3-history.mjs)
measures insertion and final serialization. Y and A reload, portable-open surrogate, replacement,
capture and historical materialization at **that size** remain **inconclusive**. Mixed histories
reach 100 effects, retained reloads 200 and the snapshot series reaches 500 prior edits.
The [separate C lifecycle](evidence/immutable-runs/guarded/command-bytes/README.md#recovery-and-lifecycle)
verified 5,023 effects including 5,000 earlier edits on its own profile. Its result cannot supply
the missing paired measurements. The 100,000-unit target and 5,000-effect counts are experimental
characterization points. They establish no joint limit or product capacity.

The [cursor probe](../editor/integratedCursor.test.ts) also preserves a difference on reopen.
After the same insertion the two affinities resolve to offsets 1 and 2 on Y and C, both 2 on A.
A product selection mapping must account for this distinction.

The shared-generation controls check both orders for each pair, then reconnect the third writer
in all six orders. Insertion, deletion, splice and mixed commands use equal and adjacent offsets.
They check surviving source units, placement of inserted units relative to surviving text,
Origin per unit, convergence, duplicate delivery and reload. Equal-offset ties may differ by adapter.

The [mounted private copy](../editor/prosemirrorView.browser.test.ts) on C covers a single
unambiguous attributed insertion at a caret, including reload. Source inspection shows a
separate limitation. The [adapter](../editor/prosemirrorAdapter.ts) supplies copy derivation
for a validated retained source. [Translation](../editor/semanticText.ts) emits a deletion
before insertion when replacing a selection, or multiple insertions for multiple Origin spans.
The [C copy guard](../immutableRuns/automergeCarrier.ts) rejects either shape because it accepts
only one pure insertion. The adapter resets and propagates the error. Malformed-data fallback
cannot substitute for preserving a valid private copy. These unsupported paths need qualification
before selection. They were not part of the timing runs.

An opaque value can be authored or restored on C. Its [copy entry points](../immutableRuns/automergeCarrier.ts)
require either a pure text insertion or an explicit transition between live text scopes. Writing the
same bytes as a replacement would lose the copy derivation. Passing the atomic refusal assertion
documents this gap. It cannot satisfy the required copy operation.

## Feedback and incoming work

The [earlier snapshot, targeted and incremental experiments](ORDINARY_EDIT_RESULT.md)
failed their unrestricted work criterion. Full reconstruction, Yjs traversal through fragmented text and
Automerge ancestor copying remain observed costs. Under [§6.6](../../../docs/MVP_VERIFICATION_PLAN.md#66-performance-qualification)
these are diagnostics. Eligibility requires uninterrupted feedback, exact results and draining queues.
The [Unit 10 sequence](UNIT10_SCENARIOS.md) preserves the failed layouts, peer-load, registration,
merge and recovery cases. The [previous stall](evidence/immutable-runs/guarded/desktop/README.md)
did not recur at the same input on Windows. Its cause remains unresolved.

C preserves the saved frontier on read. A [fresh writer](../immutableRuns/writerActor.ts) uses the
known actor count and a random suffix. Ordering favors append but grants no precedence. The user
can type immediately. Retaining that writer, accepting concurrent heads and deferring their join
avoid repeated registration and a forced write per incoming edit. The fixture checks the first key,
both actor orders, edits after delivery, cursor direction and exact attributed results. A single
deferred write or validation that delayed a key would still count against the observed path.

Across 16,200 untraced local actions and 1,200 incoming edits on Windows, every local input had
a distinct pre-paint callback. The highest per-operation p90 and p99 were 15.9 and 17.8 ms.
One callback passed the next scheduled deadline, before the next actual keydown. The largest
drain was 82.5 ms and dispatch was late even in passing cases. No growing queue was observed.
See the [case-level record](evidence/immutable-runs/guarded/desktop/cells.csv) for the 60 and 80 ms
cadences, controls and separate peer intervals. The long-history open took 3.46–5.74 seconds.
These results exclude physical display latency and do not establish a universal device envelope.

Bulk receipt, catch-up and structural reconciliation are separate from an ordinary packet.
[Deferred work](evidence/immutable-runs/guarded/deferred-work/README.md), [batch delivery](UNIT10_SCENARIOS.md)
and the paired merge and restore probes exercise exact replay, recovery and convergence. Full-state
and branch fan-in costs can interfere if run synchronously. [Full-state merge](UNIT11_MEASUREMENTS.md#automerge-command-bytes)
**fails** as a routine one-edit delivery mechanism. Responsiveness during arbitrary bulk
transfers is **inconclusive**. Do not reclassify recurring per-key delivery or following-edit work as bulk.

### Unit 10b and carrier eligibility

The [paired mounted measurements](evidence/unit10b/README.md) compare the same attributed ordinary
text workload on C and the new Yjs byte path. Both reuse Coedit's command preparation and text
index. Yjs adds a local causal index and a private journal for atomic recovery. Automerge has
native change history and sync, with its own join and validation machinery. This comparison
does not establish a reduction in custom machinery sufficient to choose Automerge under §6.7.

At a fixed 128 prior edits, both layouts gave each of 3,600 local actions a distinct matching
callback per carrier on [the hosted runner](evidence/unit10b/README.md#retained-writers-on-github-actions).
Increasing the retained writer count from 1 to 128 did not interrupt typing there. The separate
[short bursts](evidence/unit10b/README.md#shared-linux-host) showed interruptions even without
ongoing peer delivery. Keep the results separate and reassess on the intended hardware.

On the local shared host, the 1,020-edit Yjs fixture opened faster and produced a larger native save.
Neither result decides typing eligibility. In particular, use of Yjs command bytes did not remove
the retained-client sweep. Avoid extrapolating either the primitive cost or the Windows result on C
to another representation. Independent eligibility would require the applicable common suites,
including the unresolved replacement, clipboard, Origin and structure checks, on that exact path.

## Decisions reserved for Gate B

### Replacement and concurrent edits

[Replacement evidence](../integrated/replacementEvidence.ts) validates parent links, walks through
intervening edits and removes observed replacements. Only the final replacement of a given payload
within one effect contributes its value. Either end of the sorted maximal replacement identities
is exercised. Identity is the JSON serialization of the actor/effect pair, compared by ECMAScript
default string order. Both choices honor causal succession. Neither uses time or delivery order.

The [same-type and cross-type witnesses](../integrated/retainedRange.test.ts) use each choice to
materialize a captured complete branch with its own subsequent edits after duplicate delivery,
convergence and reopen on Y, A and C. They separately check that native projection converges
on one intact branch. The probes do **not** install a chosen ranking in the live register.
An incidental native tie-break alone is ineligible. **Current winner enforcement is inconclusive**
on all three adapters. Verification §6.1 requires the selected rule to determine the observable
value on every qualified adapter. Establish that behavior before Gate B. Unit 12 cannot add it
and Step 4 cannot serve as its first demonstration. The frontier and captured-branch projection
remain evidence for designing that work.

For insertion, deletion and splice against the previous generation, the replacement stays current.
The older branch is recoverable from its capture. Edits based on a losing replacement remain
attributed there, without reinterpreting their offsets in the new text or opaque value. The
[fan-in comparison](REPLACEMENT_FANIN.md) describes the extra ancestry work, dependencies and
snapshot cost. Transplanting losing edits is **unsupported**. Permanent losing Contributions
and historical replay are Step 5 obligations.

### String domain, payload admission and clipboard

- Both allowlisted types use native ECMAScript strings with UTF-16 offsets. The exercised domain
  includes empty strings, CR/LF, Markdown, combining marks, complex scripts and supplementary pairs.
  Preserve accepted input exactly. Lone high or low surrogates and operations breaking a pair
  are outside the demonstrated portable domain. [Edge controls](browserReference.browser.test.ts)
  cover Y and A. [Command validation](../immutableRuns/commands.ts) and common mixed-splice tests
  cover the C boundary. Silent repair, normalization and implicit separators are ineligible.
- The [paired guards](../../../scripts/step3-admission-boundary.mjs) refuse four 2,048-byte
  requests per batch under a fixed 1,024-byte allowance, a per-member allowance of
  floor(4,096 / (operations + 1)) or a 4,096-byte total. These are illustrative calculations.
  [Actual input charging](payloadBudget.test.ts) checks all three adapters. Charge two bytes per
  incoming UTF-16 unit and one per opaque byte before submitting any member. A mixed request
  refuses at 2,045, 2,047 and 4,095 available bytes with no publication and succeeds at 4,096
  and 4,097. This exercises a supplied budget and retry. It does not predict decoded size, index,
  journal, history or native memory. Normal-runtime success alone leaves safe out-of-memory failure
  **inconclusive**. An unguarded policy has no demonstrated exhaustion guarantee.
- The [private parser](../editor/clipboard.ts) bounds encoded UTF-16 length, span count and text
  units separately before trusting data. [Parser measurements](clipboardMeasurements.test.ts)
  straddle 256, 3 and 3 independently. Mounted controls exercise 4,096 / 8 / 64.
  [Retained-source cases](ADMISSION_BOUNDARY_PROFILE.md) cover reload and lookup. Missing,
  malformed, over-limit, foreign or inconsistent fragments fall back to ordinary imported/unknown
  text without partial private publication. Valid same-document catalog Origins can survive missing
  derivation. A matching attributed fragment establishes existence, without authenticating a unique
  source. Successful internal copy and restore retain attribution separately from the acting contributor.
  These fixture values establish mechanisms, leaving guard selection to Gate B.

### Allocators

[Allocator stress](evidence/unit11/positions.csv) varies narrow gaps, codecs and sorting.
Its concurrent eight-run case uses the original bounds independently of the narrowing loop.
Seven transitions preserve run contiguity in this fixture. In that original gap local dense and Fugue
both produced seven with no primary collisions or parent errors. Fractional indexing produced
15 transitions, 14 primary adjacencies in two groups and seven parent errors. Normalizing 14
positions retained all seven errors. No complete key collision is required for this failure.

[Collision tests](../structure/positionNormalization.test.ts) exercise gap opening in projected
order. The [carrier fixture](../structure/structuralCarrier.test.ts) replicates normalization with its
dependent insertion. In this focused fixture normalization alone concurrent with deletion
leaves the Block dead. The [integrated seam](../integrated/carrier.ts) lacks a separate normalization
channel. Using a placement for repair risks keeping the Block live, since C, for example, issues a
[liveness token](../immutableRuns/commands.ts) for every placement. This residual case is
**inconclusive** in the integrated paths. [Suppression](../../../docs/STRUCTURAL_CARRIER_MODEL.md)
is preferred. Neither behavior repairs interleaved parentage. All candidates complete the tested 4,096-member run.
Local dense explicitly refuses the 65,536-member request. Exhaustion there for the other two is
**inconclusive**. Local dense is used in the integrated structure comparison and common C tests.
The [desktop](unit10Browser.mjs) and [timed C lifecycle](../../../scripts/step3-immutable-runs.mjs)
fixtures use identity string encoding and lexical ordering. None of the three allocators has
an end-to-end sustained C measurement.

#### Concurrent runs after gap narrowing

This supplementary deterministic check combines two previously separate dimensions. It uses
the same [allocator stress fixture](allocatorStress.ts) at
[b66c693](https://github.com/benoit-gl/coedit/commit/b66c6933bb43534f5207bd39b93c6c9e3b2a19ce).
It ran locally on Linux 6.18.64 x64, AMD EPYC 9V74, Node 24.19.0, Vite 7.3.6 with the pinned
allocators. No timing samples enter the paired measurement record.

To reproduce in a disposable checkout, run `npm run bootstrap`. In the return value of
`measureAllocatorStress`, replace only the lower bound in the call to `concurrentEvidence` with
`narrow[9]!`. The resulting call is

```text
...concurrentEvidence(allocator, narrow[9]!, upper, allocate, time),
```

Run `node scripts/step3-allocator-stress.mjs narrow.json` with the default full profile.
The local check first applied this substitution in memory with a constant clock, then repeated
it on an exported copy with the default script. All 27 measured rows confirmed the results below.
Each size (16, 128 and 512) reuses the same tenth inserted position and deterministic nonces.
The repetitions check reproducibility without estimating a probability.

| Allocator           | Transitions | Adjacent primary ties | Complete collisions | Rewrites | Wrong parents before / after |
| ------------------- | ----------: | --------------------: | ------------------: | -------: | ---------------------------: |
| Local dense         |          15 |                    14 |                   0 |       14 |                        7 / 7 |
| Fractional indexing |          15 |                    14 |                   0 |       14 |                        7 / 7 |
| Fugue               |           7 |                     0 |                   0 |        0 |                        0 / 0 |

Each of eight independent writers places a parent and child in the same gap. For local dense,
the digit bounds are `[47487,43688,32768]` and `[47487,43690]`. All runs choose the same
anchor. The first members sort together, then the second members. Under preorder projection,
the last parent receives all eight children. Normalizing the two collision groups opens insertion
intervals while preserving the incorrect order. This is a reproducible counterexample, with no
estimate of how often such a gap occurs in practice.

Apply the same parentage criterion to both failures. Neither representation has an exercised
repair and both are ineligible on this record. This result limits structural use of the local
dense codec, including with the integrated adapters. It does not change the desktop string-codec
observations. Fugue's bounded result does not establish a universal non-interleaving guarantee.

## Dependency and integration review

The [lockfile](../../../pnpm-lock.yaml), installed package manifests and license files bind the
qualification versions. The isolated [Loro runner](../../../scripts/step3-loro.mjs)
pins its own package. Distribution obligations attach to what is actually shipped.

- Yjs 13.6.32, lib0 0.2.117 and isomorphic.js 0.2.5 are MIT. A JavaScript-only integration
  avoids WASM startup. Preserve notices and license text. Protected attribution, liveness,
  application effect DAGs, native cursor mapping, GC survival and update history still require
  adapter tests. Yjs v14 is outside this comparison.
- Automerge 3.4.1 is MIT. Preserve copyright and permission notices and audit bundled Rust/WASM
  components before distribution. Native heads, dependencies and retained changes supply causal
  history and allow concurrent tips without a synthetic join. C also needs a private record protocol,
  generation and paragraph routing, source index, staging, recovery and version validation. Sparse
  native updates can reduce publication work while shifting costs to open, storage and replay.
- The Y and A integrated carrier files contain 1,397 and 1,180 lines respectively. C's
  [native document](../immutableRuns/nativeDocument.ts), [commands](../immutableRuns/commands.ts)
  and [carrier](../immutableRuns/automergeCarrier.ts) alone contain 3,222, 3,916 and 1,338.
  These are source lines including comments and experiments, excluding shared infrastructure.
  C replaces some native text work with application-owned indexing. Neither line counts nor a
  smaller encoding prove a net reduction in protected state, structure, Range or storage machinery.
- fractional-indexing 4.0.0 declares CC0-1.0 and Fugue 3.0.0 declares the Unlicense.
  Retain provenance and review the dedication and fallback terms for redistribution. Fugue adds
  an external position format and upgrade risk. Local dense adds no dependency and leaves codec,
  capacity, collision and compatibility maintenance to Coedit.
- ProseMirror model 1.25.12, state 1.4.4, view 1.42.6, transform 1.12.2 and orderedmap 2.1.1
  are MIT. Preserve notices. Pin behavior across transaction, selection and composition changes.
  Vite 7.3.6 and the isolated loro-crdt 1.16.4 declare MIT. Playwright 1.64.0 is Apache-2.0.
  Preserve applicable license, modification and NOTICE information and check browser and
  third-party terms separately if redistributing test tooling. No new production dependency follows.

## Reconciliation

[Preliminary runs](RESULTS.md) used earlier adapters, host configurations and intervals.
The [unit 8 account](MERGE_8_EVIDENCE_ACCOUNT.md) preserves the exact partial runs, source patches,
status and exclusions. [Unit 9](BROWSER_REFERENCE_RESULTS.md) distinguishes native reference,
browser driver, publication and scheduling intervals. [Unit 10](MERGE_10_DESIGN_ASSESSMENT.md)
preserves negative representations and subsequent work. Retain these reports as dated observations.
Use the current campaign for paired costs and the paced desktop run for sustained feedback.
The desktop driver uses browser storage. No pooling across runs, synthetic compactor, full product
editor, product durability or real network is implied.
