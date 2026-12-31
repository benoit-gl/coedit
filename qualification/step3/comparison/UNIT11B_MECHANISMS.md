# Step 3 unit 11b mechanisms and lifecycle

The two command-byte paths pass the functional cases below. The measured lifecycle costs
make synchronous recovery during typing a separate risk. Use the
[reproduction instructions](README.md#reproduce-unit-11b) to inspect each evidence set.
Timing of continuous input and the overall disposition are separate from these checks.

## What the two implementations now do

The [unit 11 record](UNIT11_RESULTS.md) and the [text-only Yjs probe](evidence/unit10b/README.md)
describe the implementations measured there. Their limitations and the earlier [Windows](evidence/immutable-runs/guarded/desktop/README.md)
and shared-host observations retain that scope. Unit 11b compares **Yjs 13.6.32 and Automerge 3.4.1 with immutable
command bytes**. It does not compare native text objects. The qualification code has no production default.

Both carry the same semantic commands. The [common fixtures](../immutableRuns/commandByteFixture.ts)
use paragraph routing 3, pure position decoding and local dense positions, except for the explicit
[Fugue](../immutableRuns/fugueIntegration.test.ts) and mounted timing runs. Fugue supplies allocation,
encoding and ordering there. The local dense fixtures cannot establish Fugue behavior.

- **Yjs** uses one content-addressed byte value per command in a private GC-enabled map.
  A [retained observation](../immutableRuns/yjsNativeDocument.ts) stores tips and exact material
  independently of the command frontier. The reader verifies each against its own closure.
  The next edit folds a deterministic join when several tips remain. The ordinary path accepts one
  append, ignores an exact duplicate and requires retry for a gap. On this path, a text edit
  across two targets or one with retained copy evidence can need a [staged union](../immutableRuns/yjsByteStore.ts).
  The receiver validates the union before applying the original update to the same writer.
  Rejection leaves its previous revision, bytes and native writer usable. This fallback still
  counts as ordinary delivery. Its full replay cost is outside the single-target timing cases.
  A [capture between edits](../immutableRuns/commandRecovery.test.ts) occupies the same native
  writer clock. The receiver validates that observation through the staged union, then projects
  the next edit incrementally. Invalid material leaves the prior state usable. The seventh and
  eighth campaigns include this correction. The typing workload contains no captures. A separate bulk import
  validates the incoming document and union before adopting a new writer.
  After a torn write the adapter quarantines the writer. Explicit recovery replays accepted
  updates and rebuilds the indexes before reopening the editor. The
  [recovery fixture](../immutableRuns/commandRecovery.test.ts) verifies that subsequent runs
  use a fresh private replica UUID, advance the accepted counter and preserve earlier clocks.
  Delivery of a valid capture preserves the current UUID. This recovery correction follows
  the eight reported campaigns. Their journal replay starts from a clean load and never
  injects a failed native write.
- **Automerge** carries each authored partition in native bytes together with replicated structural
  and descriptor metadata. Native heads, historical dependency reads, actor ordering and native
  sync remain in the [adapter](../immutableRuns/nativeDocument.ts). Ordinary delivery can defer
  joining two heads. A checkpoint, bulk merge or validation of a freshly opened file can still do
  substantial work. These tests use normal native serialization. No native History pruning is claimed.
- **Both** share text order, observed erasure, command validation, incremental projection, attribution,
  editor positions and transition evidence. Coedit selects the visible payload from retained commands.
  Convergence of the storage library alone does not establish this policy.

### Observable replacement and older edits

The tested [register](../immutableRuns/commandRegisters.ts) discards writes superseded by another
write to the same payload, then picks the lexicographically greatest serialized actor/effect pair
from the remaining frontier. Comparison uses JavaScript string order on the JSON pair. Text edits
do not change this rank. A later replacement on a single branch removes that branch's earlier
write, even when its own identity sorts lower. Other concurrent alternatives remain eligible.

The [live tests](../immutableRuns/commandRegisters.test.ts) check opposite merge orders,
text and opaque competitors, subsequent typing, captured losing material and reload. With concurrent
writes by `z` and `m`, `z` wins. A replacement by `a` that saw only `z` makes `m` visible.
A replacement by `0` after observing all three becomes current. Both carriers pass. The
[retained cases](../integrated/retainedRange.test.ts) and [fan-in](../integrated/replacementFanIn.test.ts)
exercise same-type and cross-type changes, reordered and duplicate deliveries and losing edits.
Edits targeting the old or losing generation stay there. No offsets transfer to the winner.
This is an exercised option for Gate B. Step 5 still owns permanent losing Contributions.

### Common evidence

| Requirement                  | Result on both byte layouts                                                                                                                                                                          | Scope                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| §§6.1–2 media and strings    | Pass on the [exact-string fixtures](../immutableRuns/commandMedia.test.ts) and [integrated suite](../integrated/integratedDocument.test.ts)                                                          | Case and parameters survive, including Markdown syntax, CR/LF, variation selectors and combining and supplementary characters. Malformed labels, a mismatched payload capability, isolated surrogate units and a splice inside a pair refuse atomically. Opaque values preserve exact bytes. The detached [raw codec](../payload/rawMediaBoundary.ts) remains separate.                                                                                                                                                 |
| §6.3 attribution             | Pass on [event fixtures](../integrated/originCatalog.test.ts) and the corrected mounted path                                                                                                         | The event fixtures opt into event records at the first creation of material. The trusted qualification boundary supplies a distinct ID, kind and agent for each creating command. The replicated effect binds these to its actor and effect. The [projection](../integrated/originCatalog.ts) returns detached material and just its referenced immutable records for the same tip or retained Version. Reusing an event ID across branches fails. Historical ID-only fixtures cannot mix with catalog-backed material. |
| §§6.1, 6.4 copy and restore  | Pass on [entity and replay checks](../immutableRuns/commandCopy.test.ts) and [mounted pastes](../editor/commandCopy.browser.test.ts)                                                                 | Both labels support a contiguous fragment with several Origins at a caret or over a selection, including paste across labels. Empty text entities retain their source as well. Opaque entity copy preserves the source bytes and Origin. Fresh identities, actor and resolvable derivation survive reload. Copy, restore and split/join cannot introduce unrelated material.                                                                                                                                            |
| §§6.4–5 editing and delivery | Pass on [mounted editors](../editor/prosemirrorView.browser.test.ts), [cursors](../editor/integratedCursor.test.ts) and [concurrent generations](../integrated/sharedGeneration.test.ts)             | Keyboard editing, directed selections, IME, line breaks, cut, undo/redo and lifecycle use the qualification adapters. Same and adjacent boundary edits under both labels cover all six three-way branch orders. Clipboard and composition events include simulation. The performance fixture exercises a subset.                                                                                                                                                                                                        |
| §6.5 retained evidence       | Pass for tested [Range lifecycles](commandLifecycle.test.ts), [paragraph transitions](../immutableRuns/rangeTransition.test.ts) and [publication recovery](../immutableRuns/commandRecovery.test.ts) | Both media labels cover split, join, concurrent edits and continued editing after reload. The fixture checks quarantine, stale edits, native duplicates, replay and retries. After publication failure, reads and edits requiring the invalidated view stay closed until explicit recovery. A rejected copy keeps the prior editing revision usable. In-memory fault injection and IndexedDB journal replay test different failure boundaries. Neither establishes a production durability contract.                    |
| §6.7 structure               | Pass for integrated Fugue on this [deterministic fixture](../immutableRuns/fugueIntegration.test.ts)                                                                                                 | After ten advances of the lower bound, eight independent parent/child insertions and moves keep each pair together. The suite also checks mixed rollback, delete versus moves and payload changes, depth, convergence, and reload. Keep the [local dense and fractional failures](UNIT11_RESULTS.md#concurrent-runs-after-gap-narrowing).                                                                                                                                                                               |

A [private fragment](../editor/clipboard.ts) carries a version and document identity. Its source reference
can narrow a retained observation to one InlineContent and, for a text selection, the exact UTF-16
interval. This distinguishes equal text occurrences and identical opaque entities. A claim without
coordinates must have a unique match when the adapter infers the source. A receiving instance can
already have all Origin records before receiving the sender's capture. In that case a validated
same-document paste retains those Origins without claiming derivation. Replay checks them against
the author's causal base. Unknown Origins, malformed or oversized data and foreign documents use the
ordinary imported/unknown fallback. For example, two spans that split a surrogate pair are
individually invalid, even if combining them produces the supplied emoji. The mounted selection
test pastes that emoji with imported attribution and verifies that an intact private span keeps
its known Origin. The sixth and subsequent campaigns include this decoder check.
Clipboard gestures remain outside the keyboard workload. These checks validate consistency under the trusted fixture
boundary. They cannot authenticate authors or attest the OS clipboard.

### Mounted attribution and replay

A private paste used to pass the initial publication and fail on redo. A replacement
could fail on undo for the same reason. Both operations insert a slice whose Origins already
exist. The [mounted replay fixture](../editor/commandCopy.browser.test.ts) now submits a
fresh actor/effect identity for each action, validates reinserted text against the catalog
and preserves the original paste's source claim. Deletion alone creates no material.
After undo and redo the DOM, canonical text, Origins and reopened effects agree for both
labels on both carriers. This exercises single-slice replay. General History and replay of
arbitrary compound gestures remain outside this qualification.

The [full mounted binding](../editor/prosemirrorView.browser.test.ts) exercises keyboard input,
composition and cut with both `text/plain` and `text/markdown` on each command-byte layout.
One completed composition produces one semantic edit, including when a final mutation arrives
after composition ends. A pending composition prevents copy and cut. Failure to write plain text
leaves the document unchanged. A successful cut writes the selection and removes it from the document.
The tests encode and reopen the edited document and compare the media type, attributed text and effects.
These simulated events exercise the browser binding separately from the timed incremental path.

The [incremental editor test](../editor/incrementalProsemirror.browser.test.ts) separately
checks per-key attribution before refresh. The first four timing campaigns assigned a
writer-level ID to the editor's local index and a per-event ID to the carrier. Those trials
checked carrier attribution and visible text. They cannot establish editor-index agreement.
The corrected [typing fixture](unit10Browser.mjs) supplies the per-key ID before staging
the edit, checks the outgoing insertion and compares both mounted indexes with their carriers
after the burst, before catch-up can rebuild them.

### Reopening after a concurrent paragraph edit

The [routed delivery regression](../immutableRuns/rangeTransition.test.ts) exercises a state
outside the typing tape. Split `abCDef` after `ab` while a second writer inserts `!` after
`C`. Merge to obtain `ab` and `C!Def`. Two writers now independently delete the first
character of the same paragraph. After delivery of both deletions, reopen the receiver
before the next edit arrives from the other writer. The Yjs receiver used to reject that
valid edit because a routed run anywhere in the document disabled reconstruction of
overlapping erasures.

Yjs now rebuilds the counts even in this case. Only clocks from the destination generation
count toward its maximum. The [source-index fixture](../immutableRuns/sourceIndex.test.ts)
checks clock collisions with a foreign run and erase. The continued edit, duplicate
delivery, bulk convergence and a second reopen agree for both paragraphs under both labels.
The right-hand insertion can anchor to the routed `!`.

A second case keeps the split visible to both writers while only the receiver sees `!`.
An author inserting `?` after `D` in `CDef` expects the receiver to show `C!D?ef`. Deleting
`D` instead should leave `C!ef`. The receiver previously rejected these updates because it
used the wrong text to check the author's offsets. During that check it now hides concurrent
routed runs and accounts for overlapping source deletions without importing their clocks.
At a shared gap the later destination insertion precedes the routed run. The tests compare
live delivery before and after reopen with a full merge for both splits and joins.

A join can also leave the source paragraph live through an independent insertion. If a
second writer erases a run that moved out of that paragraph, temporarily undoing the erase
to check a concurrent edit must keep the outbound run hidden. The receiver now keeps the
source clock and the visibility decision separate. The original paragraph and the joined
one agree with a full merge after live delivery, duplicates and reopen.

Direct deletion of a routed source unit by a destination-generation erase remains unsupported. The [routing experiment](ORDINARY_EDIT_REPRESENTATION_DESIGN.md#writable-insertion-after-a-paragraph-split)
also leaves general split-boundary affinity open. Do not infer general paragraph rewriting
from these cases.

## Implementation cost

At [621a733](https://github.com/benoit-gl/coedit/commit/621a733c4b17a2d174440079cdae7089fd6ce09d),
count physical lines with `wc -l` in [immutableRuns](../immutableRuns/). These are file groups,
including comments, legacy variants and qualification helpers. They include work that would survive either library choice.

- 10,467 lines in `automergeCarrier.ts` (now a common facade), `commands.ts`, `inferredCopy.ts`,
  `originIndex.ts`, `record.ts`, `warmView.ts`, `liveProjection.ts`, `sourceIndex.ts`,
  `protocol.ts` and `commandRegisters.ts`. Both also use the partition and change-message codecs.
- 1,085 lines in `yjsByteStore.ts`, `yjsCommandHistory.ts` and `yjsNativeDocument.ts`.
  Coedit supplies command ordering, join derivation, observation verification, the journal and
  clock checks. The 586-line original Yjs probe remains separately for historical reproduction
  and supplies the bootstrap. The retained-client sweep remains a known native cost.
- 3,255 lines in `nativeDocument.ts`, including Automerge metadata provenance, sync staging and
  deferred joins. The integrated Yjs prototype still imports shared validation and projection
  helpers from this module. There is no demonstration that choosing Automerge would eliminate
  Coedit's semantic command machinery.

Both rebuild disposable state, including the complete replacement frontier at joins. Costs can grow
with retained effects, forks, observations and structural changes. Only Yjs exposes the exercised
native GC mode. Reopen on encoded bytes is the portable-open surrogate. Permanent History, actual
portable export, full compaction, unrestricted fork growth and out-of-memory guarantees remain
outside these fixtures. The [selection rule](../../../docs/MVP_VERIFICATION_PLAN.md#67-structural-carrier-qualification)
requires evidence of a material reduction in custom machinery to prefer Automerge over a qualified
incremental Yjs route. No such reduction is established here.

## Lifecycle and admission

The [reproduction instructions](README.md#admission-and-retained-material) specify fixtures and
intervals. The Node measurements used Linux x64 6.18.64, Node 24.19.0, AMD EPYC 9V74,
five logical CPUs and 18,882,637,824 bytes RAM on a shared development machine.
The carrier and Vite versions match the browser campaign. Other processes including
verification and other growth probes ran concurrently. Treat these as cost and preservation
observations. They do not resolve small speed differences or qualify typing.

### Retained material

The [History samples](evidence/unit11b/history.csv) start with one text entity and separate
the two growth axes. The first encoded document includes the retained capture. The final
document also includes replacement, restoration and one more edit. Both opens verify the
expected material, detached Origins and retained evidence. Times are milliseconds. The
encoded size is the final document in bytes. Peak RSS is in KiB for the whole process.

| Prior edits | Seed units | Carrier   | Capture | First reopen | Restore | Final reopen |  Encoded | Peak RSS |
| ----------: | ---------: | --------- | ------: | -----------: | ------: | -----------: | -------: | -------: |
|         100 |          1 | Yjs       |   160.6 |        209.3 |    58.7 |        263.4 |   666679 |   290820 |
|         100 |          1 | Automerge |   387.5 |        347.7 |    25.3 |       1089.9 |   170748 |   309708 |
|        1000 |          1 | Automerge |  4433.8 |       3730.7 |   428.8 |       6817.5 |  1565794 |   553584 |
|        1000 |          1 | Yjs       |  2041.2 |       1354.3 |   237.8 |       2517.9 |  6482390 |   520420 |
|        5000 |          1 | Yjs       | 10561.1 |       7237.0 |  1674.3 |      45724.1 | 32435015 |  1488412 |
|        5000 |          1 | Automerge | 18724.4 |      20767.8 |  2028.8 |      55420.2 |  7975492 |  1698128 |
|           0 |     100000 | Automerge |  1227.0 |       1798.5 |   570.8 |      10947.6 |   155421 |   884760 |
|           0 |     100000 | Yjs       |   890.1 |       1160.7 |   538.4 |       8533.9 |  1672331 |   926604 |

All eight final cases verified on local commit `9e80d3a19310cfa66e12f5b6301f122a12a9889a`.
The shared tree with [92491ee](https://github.com/benoit-gl/coedit/commit/92491eefd5fb7df9bd9ceb49df59e7744ec3a75b)
is `29f7c5f69c9816d4a4e384c3165d9c030dbdfbcd`. The other Node probes below use the
same revision. Git commit identities differ because the publishing step created commits from the checked trees.
The [earlier observations](evidence/unit11b/earlier-history.csv) retain tree and phase details.

- Before replay reuse at [c96f694](https://github.com/benoit-gl/coedit/commit/c96f6940620a2dc365692b77073d288ab8cb1a59),
  5,000 prior attributed inserts on Automerge took 448.8 s to capture, 502.5 s to reopen and
  700.1 s for the final reopen. An inclusive Node CPU profile with 900 prior inserts at
  [041ccc5](https://github.com/benoit-gl/coedit/commit/041ccc58e1e46aa2d28a80a434a1ab7b9a5f8c17)
  found 17,183 of 30,878 samples under historical base construction. The
  [validator](../immutableRuns/nativeDocument.ts) now starts with no preverified commands
  and reuses the verified target for an exact ordinary continuation. Branch changes still
  trigger reconstruction. [Differential checks](../immutableRuns/nativeProvenance.test.ts)
  retain independent full replay. Every command still requires validation.
- In the earlier CSV, run 1 used `c96f694` for 100 through 5,000 edits. Its separate 100,000-unit
  cases started later on `92491ee`. Run 2 spans the replay change at
  [d13ad10](https://github.com/benoit-gl/coedit/commit/d13ad100931c4951c8367f77f1cad40f2274e865)
  and the workflow-only change at `16f854c`. The Yjs 5,000-edit sample reported an uncommitted
  workflow edit. Run 3 repeated all shapes on clean `16f854c`. All finished verification.
- The improvement on the Automerge runs is consistent with eliminating repeated projection.
  The samples cannot establish a stable speedup. At 5,000 edits, even the last lifecycle trial spends
  tens of seconds reopening after restore on **both** paths. After restore the Yjs encoding is
  about four times the size of Automerge's. These operations are synchronous. Treat running
  them during local typing as an unverified scheduling risk.

### Mixed changes and Range

- The [mixed histories](evidence/unit11b/mixed.csv) use 12, 40 and 100 prior effects, no warmup
  and three samples per carrier and shape. At 100, the median final size was 495,526 bytes for
  Yjs and 138,361 for Automerge. Capture took 76.3 and 333.7 ms at the median. Reopen took
  195.0 and 490.1 ms. Each observation includes an edit after restore. The 5,000-edit
  measurement above is a different distribution.
- The [Range profile](evidence/unit11b/range.csv) has nine shapes per carrier with one warmup
  and three repetitions. All 54 measured rows have zero holder reads during changes and a
  positive count on the control. Shape changes vary holders up to 1,024, members up to four,
  eight unrelated Blocks, twelve moves or up to 32 extra lineage edges. External holder data
  grows to 214,017 JSON bytes outside the native encoding. Resolving holders still costs work.
  See the [fixture](rangeQualification.ts) for the separate resolve operations and lifecycle
  checks. Keep the Step 6 lineage choice open.

### Payload and clipboard

The [admission profile](ADMISSION_BOUNDARY_PROFILE.md) uses the byte adapters when run with
`--command-bytes`. Its [216 rows](evidence/unit11b/admission.csv) cover all combinations with
one warmup and three samples. For the 65,536-unit or byte case with eight Origin runs and eight
operations, median text and opaque batch publication took 470.7 and 501.8 ms on Yjs and
847.9 and 564.2 ms on Automerge. The separate text-edit batch took 114.5 and 101.9 ms for
insertion and 483.8 and 589.3 ms for deletion, respectively. These are substantial synchronous
costs. The continuous input profile measures subsequent ordinary typing, excluding the bulk
operation itself. The byte variants skip the payload-only raw adapters in this runner.

The [20 boundary controls](evidence/unit11b/boundaries.csv) confirm unchanged rejection of
invalid positions and malformed input, three illustrative preflight refusals per payload
kind and carrier, normal runtime success and convergence to one complete branch. The last
control generates different synthetic effect identities in each run. Its text and opaque
outcomes test agreement within replicas of one document. The fixed-identity register tests
above check the actual rank. The [budget tests](payloadBudget.test.ts) exercise staging
allowances around 4,096 bytes on both paths. The demonstrated charge is two bytes per incoming
UTF-16 unit and one per opaque byte, checked across all submitted members before publication.
It excludes native expansion and retained state. No policy or safe allocation ceiling follows.

The [86 clipboard outcomes](evidence/unit11b/clipboard.csv) include 40 validated derivations,
22 plain fallbacks, 18 early guard refusals, four retained-Origin results without derivation
and two equal-content ambiguity controls. The parser bounds the encoded length, number of
spans and decoded text length independently. The [mounted tests](../editor/commandCopy.browser.test.ts)
exercise the actual publication boundary. Keep the [unit 11 limits and alternatives](UNIT11_RESULTS.md#string-domain-payload-admission-and-clipboard)
as fixture values for the decision.
