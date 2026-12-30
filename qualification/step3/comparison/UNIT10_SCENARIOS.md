# Unit 10 qualification scenarios

The seven scenarios exercise the ordinary-edit candidate at the carrier, recovery and mounted-editor boundaries.
The [experiment plan](PARAGRAPH_DELIVERY_EXPERIMENT.md) defines the expected text, Block identities, Origins,
effects and retained Versions. These qualification commands are opt-in.
The [continuation results](#resuming-a-deferred-pair) follow the
[deferred join results](#deferred-join-results), [settlement results](#settlement-results),
[ordinary edit batch results](#ordinary-edit-batch-results),
[live projection](#live-projection-results), [ordered writer](#ordered-writer-results) and
[earlier trie measurements](#checkpoint-and-native-work-follow-up).

## Continuous input

**Unit 10 is complete.** The [desktop assessment](evidence/immutable-runs/guarded/desktop/README.md) closes
scenario 6 for the command-byte layout on the merged implementation. It combines the measured input
and drain behavior with the recovery, atomicity and lifecycle results. Preserve the earlier outcomes
below at their original revisions. The runner deliberately leaves performance for manual assessment.

The [sustained workload](PARAGRAPH_DELIVERY_EXPERIMENT.md#sustained-input) pairs scenario 6 work diagnostics
with scenario 7 local feedback. Judge uninterrupted input under
[verification §6.6](../../../docs/MVP_VERIFICATION_PLAN.md#66-performance-qualification).
The reports below retain their original criteria and outcomes. An earlier cost failure alone does not
resolve the current feedback question.

In the [continuous input runs](evidence/immutable-runs/guarded/continuous-input/README.md), each sustained
burst includes 350 edits and 100 movements or selections. Reusing the local manifest references improves
repeated receipt. The editor still pauses through several deadlines on this host, including without a peer.
That run left scenario 6 open. The integrated runner reports its selected diagnostics separately and leaves the
decision to this assessment. Sweeps and registration patterns remain visible even when the observations
differ from the controls. Worker and semantic failures still fail their scenarios. A scenario 7 semantic
pass alone cannot establish uninterrupted input.

If the browser disconnects during input, retain the scheduled deadlines on the trial. Only attempted
keys have issuance timestamps. Stop scheduling sends once a rejection is observed, preserve the error
and treat the trial as incomplete. The [recorded runs](evidence/immutable-runs/guarded/continuous-input/README.md)
predate this driver change and the separation of scenario 6 diagnostics. Reproduce their timings at
the linked revisions.

## Native byte qualification

The [oversized record experiment](evidence/immutable-runs/guarded/root-bytes/README.md) keeps a single
atomic command and a separate layout. The large-replacement case improves. Repeated copying of retained
small messages after reopen still fails scenario 6. No unit 11 comparison follows from this result.

The [all-command experiment](evidence/immutable-runs/guarded/command-bytes/README.md) also moves small
commands to bytes. It clears the earlier payload counterexample in the matched runs. A separate
allocation moves older change hashes at specific History lengths and on repeated fresh opens.
The lifecycle runner leaves scenario 6 blocked for manual examination. The additional memory
observations fail its ordinary-edit requirement.

## Guarded qualification

The [integrated candidate](evidence/immutable-runs/guarded/REPORT.md) fails scenario 6.
The [deferred work comparison](evidence/immutable-runs/guarded/deferred-work/README.md) applies the revised
criterion. Repacking subsided after one key. Native allocations still copied older changes during later
one-character edits after reopen, including data matching an untouched Block.
Keep the following investigations at their original revisions, including each revision’s overlays and commands.
The current qualification implementation includes the guarded pair directly.

## Resuming a deferred pair

**The two measured ordinary arrivals can avoid full reconciliation.** A third writer can
deliver an edit after the receiver reopens a pair. A writer can also deliver an edit based
on the same pair a local Version just captured. Both arrivals still stage a native copy and
write a separate settlement. The [continuation experiment](ORDINARY_EDIT_REPRESENTATION_DESIGN.md#continuing-from-a-deferred-pair)
changes an isolated overlay only. The default adapter and upstream Automerge are unchanged.

### Recovery and ordinary projection

A local receipt can now name both saved native heads. It contains only committed records.
Open derives the temporary join again and checks the suffix against its actual dependencies.
An unchanged checkpoint validated zero new changes. A local edit, Version capture or advance
on one branch validated one new change. Partial, duplicate, altered and untrusted receipts
failed before publication. Fresh import ignored the receipt. A wider input requiring a
generated settlement still had to be saved first. The trusted digest registry lasts one
qualification process. Opening still reads and indexes the complete document.

On an unrouted pair, open counts concurrent contributions to each logical clock and erased
source unit. The staged index can then hide one missing branch without revealing text that
both writers deleted. This adds a pass over reachable runs and erasure intervals, with
temporary sets at open and retained counts for overlaps. It also lets a third writer start
from the earlier common base. The receiver still checks the incoming edit at its authored
position, restores the prior view on failure and applies the prepared result once.

A local Version and a linear edit packet can share an exact observed frontier. The capture
adds no text. The edit already covers its semantic label, so settlement keeps the maximal
edit and both native parents. When the previous head is itself a Version, its unchanged
root cell can identify the shared parent even if the writer also cites its earlier change.
Later packets can cross a validated capture or settlement on reopen. A command folded into
the same change as a join still contributes text. Incoming Versions and captures on a
different branch continue through reconciliation.

### A saved join can also arrive inside an edit

A valid native peer can write the pair join by itself. Another writer can independently
include the same join in an edit. Treating both native tips as maximal semantic labels
published a parent and its child together. In both actor orders the next cold open failed
with `Join inputs differ from maximal native dependency labels.` The
[intermediate revision](https://github.com/benoit-gl/coedit/commit/2898bc8df5ce3d46a2bfca93c06a1bbcbad86164)
reproduces this failure with the two standalone-join tests.

The experiment now sends this overlap through full reconciliation before publication.
Competing native root cells settle at the sole maximal label regardless of the native
winner. Both delivery directions, full and checkpoint open and the subsequent saved edit
passed. Charge this fallback to ordinary editing when the incoming packet is an edit.

A second case arrives as one packet that already contains the invalid settlement. The
[earlier fix](https://github.com/benoit-gl/coedit/commit/8ae5435e763c5228edb0b00b5a7ccca136e21b8b)
examined the final tips. A single tip could therefore hide a redundant parent further
back in the packet. The updated prototype checks each incoming settlement. It projects
one directly only when all its actual parents are ordinary commands and its inputs match.
It sends the entire packet through staged reconciliation otherwise. Across four receiver
states, the invalid packet left the saved bytes and revision unchanged. A corrected
packet retaining only the maximal label and a subsequent edit both survived cold reopen.

### Mounted receipt and next key

The [mounted probe](unit10Continuation.mjs) opens two saved concurrent insertions around
`blue green`. Bob inserts `!` from the common ancestor in the third-writer case or from
the pair in the Version case. Alice's focused editor must show `Ablue gr!eenZ` at a frame
with the caret still at offset two. Playwright then sends `x`. The next frame must show
`Abxlue gr!eenZ`. Checks cover Origins, effects, ordinary reads, cold reopen, independently
merged heads and retained material. No preparation action or input queue was added.

The [frame measurements](evidence/immutable-runs/deferred/continuation/frame-observations.json)
compare the earlier pair with the guarded experiment. Each cell used one excluded warm-up
and ten measured trials in headless Chromium. Prior edits alternated insert and delete at
one gap, keeping visible length fixed. Times use the page's monotonic clock. The page
schedules a frame callback on remote refresh and another at synchronous local publication.
Both check the expected text before paint. Playwright collects the result independently.

The table gives median milliseconds from receipt to the first matching callback, then
from the next keydown to publication and to the first matching local callback.

| Prior edits | Arrival      | Earlier remote | Guarded remote | Earlier next publish / frame | Guarded next publish / frame |
| ----------: | ------------ | -------------: | -------------: | ---------------------------: | ---------------------------: |
|           0 | Third writer |          19.80 |          14.20 |                  2.95 / 7.10 |                 2.40 / 14.55 |
|           0 | Version      |          24.75 |          14.70 |                  2.35 / 5.90 |                 2.40 / 14.50 |
|          64 | Third writer |         179.35 |          12.05 |                  2.50 / 4.15 |                 2.65 / 10.15 |
|          64 | Version      |         205.30 |          10.95 |                  2.95 / 4.65 |                  2.65 / 5.30 |
|         256 | Third writer |         647.90 |          13.85 |                  2.40 / 3.20 |                  3.10 / 4.25 |
|         256 | Version      |         644.85 |          15.80 |                  2.60 / 6.00 |                  2.70 / 4.25 |

The earlier pair reconciled all 60 measured arrivals. The guarded experiment projected
all 60. At 256 prior edits, median time from native receipt to admission fell from
644.25 to 6.85 ms for the third writer and from 641.80 to 5.40 ms beside a Version.
The earlier receiver entered three native forks, one save, one materialization and six
change enumerations per arrival. At 256 prior edits those enumerations returned 1,306
or 1,312 changes including repeats. The guarded receiver used two forks and none of those
saves, materializations or enumerations. Both paths still read change metadata.

At that size the guarded remote frames ranged from 7.6 to 23.5 ms and 9.9 to 20.9 ms,
respectively. Median full carrier open took 516.30 and 525.45 ms, excluding rendering
and Version capture. The browser used full open. Checkpoint reuse was tested separately.

Each trial issued one local key after remote visibility. All 120 measured keys had a frame.
The highest nearest-rank sample p90 across the six groups for each layout was
12.5 ms for the pair and 15.6 ms for the guarded version. The slowest individual key
took 14.5 and 40.6 ms respectively. This isolated key probe cannot establish the
[paced targets](../../../docs/MVP_VERIFICATION_PLAN.md#66-performance-qualification).
All p99 groups are inconclusive.

In earlier runs the page waited for a results request after keyup to schedule the local
callback. That delay could miss the first matching frame. Discard the old local frame times
for this comparison. The earlier remote and publication measurements remain valid,
including a 95 ms remote frame in the intermediate continuation run. In a separate control
with a deliberate 150 ms delay, all four callbacks captured the local edit before the
results request. The measurements above exclude that control.

### Compatibility and limits

The native probes accompanied the four earlier browser runs. The carrier source hashes for the pair
and guarded runs match those in the new frame measurements. The guarded export passed
all 30 continuation cases. The unchanged checkpoint and sync suites passed 26/32 on each
native run. They expect a generated settlement, a redundant writer
dependency, immediate join counts or suppression of a private join. The original deferred
suite passed 11/11 on its own layout and 7/11 on all three continuation revisions. It expects
two-head checkpoint refusal and full reconciliation for the reopened third writer and two
capture actor orders. Assertions after each failure did not run. These results preclude
claiming compatibility with either earlier readiness contract.

All four native runs passed the separate settlement and 12-case paired traces. In the new
mounted workloads, every receipt still added two actors and two changes, one for the writer
and one for settlement. The third-writer case registered Alice on the next key. In the
Version case the capture had already registered her. No wrapped binding call appeared during
that next key. The wrappers cover selected native entry points only. They cannot establish
copy sizes, memory cost or general locality.

**Scenario 6 remains open.** These tiny documents and sequential runs do not qualify tail
latency, sustained input under load or representative History. Keydown excludes event
scheduling and the driver waits for the remote frame before typing. Cold admission remains
possible if a local text edit intervenes before reopening between remote packets. Routed
history, broader concurrent branches, repeated staging copies and settlement actors remain
unqualified. Keep the current adapter pending a readiness and History decision.

### Reproduce continuation

For the table, use two clean exports of the
[frame probe revision](https://github.com/benoit-gl/coedit/commit/13cd0cad680836ae051eb9da8cbf3f8f72ffe451)
with pinned dependencies and Chromium. Run the mounted command below first with `variant=pair`,
then with `variant=guarded`. For the separate delay control, use the patched guarded export
and restrict the driver's History loop to `[0]`. Insert `await page.waitForTimeout(150);`
immediately after `await page.keyboard.press("x");` and run with one repetition.

For the native probes and earlier browser runs use four clean exports. Match the published commits,
trees and applied source hashes for `pair`, `resume`, `final` and `guarded` in the
[journal index](evidence/immutable-runs/deferred/continuation/observations.json).
`pair` is the earlier deferred layout. `resume` is an intermediate experiment before the
dependency and replay fixes. The run labelled `final` covers the first standalone-join
fix. The latest run, `guarded`, also checks settlements received inside a packet.
Each export uses its own patches. Set `variant` to the corresponding name and run from the export root.

```sh
d=qualification/step3/comparison/evidence/immutable-runs
git apply "$d/checkpoint-message.patch"
git apply "$d/deferred/deferred.patch"
if [ "$variant" != pair ]; then git apply "$d/deferred/continuation.patch"; fi
node scripts/step3-unit10-continuation.mjs 10
```

For those earlier runs, use the mounted command on `pair` and `resume` first, followed by the commands below in the
same order. Repeat both stages on `final` and then `guarded`. Run commands independently
to retain failed controls.

```sh
node scripts/step3-unit10-settlement.mjs
node scripts/step3-unit10-lifecycle-work.mjs paired.jsonl scripts/step3-unit10-checkpoint.mjs --paired-batch-trace
node_modules/.bin/vitest run scripts/step3-unit10-checkpoint.test.mjs scripts/step3-unit10-sync.test.mjs --reporter=verbose
node_modules/.bin/vitest run scripts/step3-unit10-deferred.test.mjs --reporter=verbose
if [ "$variant" != pair ]; then
  node_modules/.bin/vitest run scripts/step3-unit10-continuation.test.mjs --reporter=verbose
  node_modules/.bin/tsc --noEmit
fi
```

For each failure journal apply all three patches from the indexed regression revision
and copy only `scripts/step3-unit10-continuation.test.mjs` from the later patched export.
For `regression` use the test file from `final` with Vitest and `-t 'standalone pair join'`.
For `packetRegression` use the file from `guarded` with `-t 'redundant parent'`.
Decode each journal
from base64 and gunzip to JSON Lines. Check the size and SHA-256 of each embedded UTF-8
file. The journals include nonempty outputs, warm-ups, per-trial work, failures and exits.

## Deferred join results

**Two concurrent edits can share a visible document without a new Automerge actor.**
In the [isolated layout](ORDINARY_EDIT_REPRESENTATION_DESIGN.md#deferred-join-investigation),
both peers reached idle with identical pairs of native heads. Saving and reopening the pair
preserved both heads. The next edit or Version capture stored the two-input semantic join
and the requested operation in one native change. No preparation action was needed.
The default qualification adapter still uses immediate settlement.

### Work through idle and on the next edit

Both peers edited once per round for eight rounds. The [settlement probe](#from-first-receipt-to-idle)
counted both directions and all acknowledgements. Each run projected 16 edits and received 16
unchanged packets with no full reconciliation. Counts of actors and changes include the seed.

| Layout         | Total native forks | Actors per peer | Changes per peer | Final heads per peer |
| -------------- | -----------------: | --------------: | ---------------: | -------------------: |
| Immediate join |                 48 |              11 |               26 |                    1 |
| Deferred pair  |                 32 |               3 |               18 |                    2 |

Both runs also projected 16 successive edits from one writer and the other writer's return.
The staged receive fork remains, including for acknowledgements. These are binding calls,
so the observations cannot establish the number of bytes copied or general locality.

The [paired probe](#native-work-during-delivery) exercised 12 cases per layout. All 24
seven-edit receipts per layout used live projection. Deferral reduced the fork count per
receipt from two to one. Actors went from two to three on first contact and stayed at three
on repeat delivery. Immediate settlement went from two to four to five. Both runs hit the
pinned actor-column rewrite on six first encounters and zero repeat receipts.

In the deferred export, all 24 first edits after delivery published once with eight physical
records, including one join, and two native dependencies. Their changes occupied 4,944–4,963
bytes each. The 24 edits before delivery had seven records and one dependency. The logical
command counter excludes the physical join. No first edit after receipt in either run entered
a measured fork, actor rewrite, full snapshot, activation or change enumeration. Replaying
the change messages outside the interval verified the physical counts. The sample covers
unrelated state and target history at sizes 0, 4 and 16 with one-character insertions.

### History and compatibility limits

The 11 focused cases passed. They cover simultaneous successors sharing an identical join,
raw native exchange, duplicate ancestry, retained material, restore, cold replay and rollback.
Two failures found during investigation now have regression cases.

- A Version and an edit can independently commit the same pair. The Version's root is then
  already covered by the edit. Joining both labels again produced a saved document that cold
  replay rejected. The experiment now reconciles the maximal semantic roots, including a
  singleton when necessary, in both actor orders and delivery directions. Receiving an
  ordinary edit across that capture incurs full reconciliation.
- Two overwritten root cells alone cannot establish the exact frontier. A third independent
  capture can leave both cells intact. The experiment rejects that extra dependency while
  preserving a prior writer change already covered by the pair. This ancestry check can
  require additional work during receipt or replay.

A third concurrent edit still added a synthetic actor and a separate native change. The warm
case projected it. The same edit after reopening the pair triggered full reconciliation because
the live index lacked overlap counters for the earlier branches. This cost counts against
ordinary editing even though the final material, subsequent edit and native exchange passed.

The unchanged sync and checkpoint suites passed 32/32 for the control and **26/32 for the
experiment**. Three checks expect immediate recovery settlement or checkpoint issuance after
saving that settlement. An unsettled pair remains ineligible for a reusable checkpoint even
after save. Three others assume a redundant dependency after joining, three changes per round,
or suppression of a private join. With deferral, the real three-way settlement in the native
peer case is advertised. Checks after each failed assertion did not run. The focused tests
exercise the alternative behavior separately. They do not confer compatibility with the original
layout or readiness contract.

### First local input after a remote batch

At 64 prior edits each layout passed all 40 measured bursts. Both seven-edit packets used live
projection in every burst. The incoming interval ends at the first matching pre-paint callback.
Take the first editing key with keydown at or after Alice's admission of Bob's packet. This
selected key 2 in 20 bursts and keys 4 and 5 in ten each, per run. All timings below are medians
with observed ranges, pooled over the two cadences and two delivery delays.

| Layout         | Remote receipt to frame, ms | First key to publication, ms | First key to frame, ms |
| -------------- | --------------------------: | ---------------------------: | ---------------------: |
| Immediate join |           15.75 (11.2–27.7) |               2.30 (1.4–4.2) |        6.85 (1.9–16.1) |
| Deferred pair  |           15.70 (10.8–38.4) |               2.40 (1.7–5.0) |        6.55 (2.4–16.5) |

Each run had at most one pending keydown, no missing or coalesced local frames and 24 of 24
local p90 groups within the experimental target in the sample. Every p99 was inconclusive.
Keydown excludes driver and event scheduling delays. Maximum deadline-to-keydown waits were
27.46 and 48.06 ms respectively. The slowest local feedback across all keys was 56.4 and
23.5 ms respectively. These sequential runs cannot establish a speedup or rule out a regression.

**Scenario 6 remains open.** Keep private staging. Address repeated copies, checkpoint reuse
on two heads and ordinary reconciliation after reopen or concurrent Version capture before
considering adoption. A wider frontier and representative-scale feedback remain unqualified.

### Reproduce deferred delivery

Use two clean exports of the [measured revision](https://github.com/benoit-gl/coedit/commit/c7667f1ff24f4159e0d2e49c64b4b06f9f3a36e3)
with pinned dependencies and Chromium. Match the Git tree and applied source hashes in the
[journal index](evidence/immutable-runs/deferred/observations.json). Run from each export root,
first the control, then the pair. Set `variant` to `base` or `pair`. Run the diagnostics
independently to retain the six original failures and continue with the other probes.

```sh
d=qualification/step3/comparison/evidence/immutable-runs
git apply "$d/checkpoint-message.patch"
if [ "$variant" = pair ]; then git apply "$d/deferred/deferred.patch"; fi
node scripts/step3-unit10-settlement.mjs
node_modules/.bin/vitest run scripts/step3-unit10-checkpoint.test.mjs scripts/step3-unit10-sync.test.mjs
node scripts/step3-unit10-lifecycle-work.mjs paired.jsonl scripts/step3-unit10-checkpoint.mjs --paired-batch-trace
if [ "$variant" = pair ]; then
  node_modules/.bin/vitest run scripts/step3-unit10-deferred.test.mjs --reporter=verbose
  node_modules/.bin/tsc --noEmit
fi
```

The pair overlay uses a separate layout and validator ID. Its trace requires native receipt
entry 111 without local transaction 106 on paired arrivals. Local edits still require transaction
106 and column splice 117. The original trace expects a local join transaction on arrival.
The bilateral assertion checks two tips per round in the overlay. Original control tests remain
unchanged. Run the browser command sequentially on base then pair after both native probes.

```sh
node scripts/step3-unit10-browser.mjs --batch --history 64 --repetitions 10
```

Decode each indexed journal from base64 and gunzip to JSON Lines. Check the size and SHA-256 of
each enclosed UTF-8 file. The journals retain nonempty outputs, exits, failed assertions,
warm-ups and structural controls. The paired command writes `paired.jsonl` with its exit status
recorded under `paired.log`.

## Settlement results

**Keep the existing adapter for now.** No tested variant removed both recurring costs while
preserving the current checks. Ordered replay removed one of the two native forks per concurrent
receipt and passed the sampled failures. It still created a new actor for each common join. The
[experiments](ORDINARY_EDIT_REPRESENTATION_DESIGN.md#settlement-investigation) use isolated
exports of the change-message candidate with Automerge 3.4.1. Scenario 6 remains open.

### From first receipt to idle

The [paired trace](#native-work-during-delivery) ran 12 cases per variant with two seven-edit
receipts each. All 24 used live projection. The first two numeric columns below measure the
**second receipt** from the same writer. The next columns use a separate
[two-peer probe](../../../scripts/step3-unit10-settlement.mjs). Both peers insert one character,
freeze their outgoing messages before either receives and continue until idle. Forks and full
reconciliations cover both peers and all acknowledgements over eight rounds. The last column
counts native actors and changes **per peer** at the end of round eight, including the seed.

| Variant                  | Forks per receipt | Actors added per receipt | Forks over 8 rounds | Full reconciliations | Actors / changes |
| ------------------------ | ----------------: | -----------------------: | ------------------: | -------------------: | ---------------: |
| Base                     |                 2 |                        1 |                  48 |                    0 |          11 / 26 |
| Rollback at old heads    |                 1 |                        1 |                  15 |                    0 |          11 / 26 |
| Retained writer          |                 1 |                        0 |                  96 |                   16 |          11 / 42 |
| Both                     |                 0 |                        0 |                  64 |                   16 |          11 / 42 |
| Ordered replay           |                 1 |                        1 |                  16 |                    0 |          11 / 26 |
| Private joins with relay |                 0 |                        0 |                   4 |                    0 |           3 / 33 |

Message schedules can vary. The old-head run needed just one fork in round seven. The relay
forked twice in each of rounds one and two. Both rounds with unusual delivery order appear
in the raw routes. For each variant the paired trace hit the pinned actor rewrite in six first
receipts and zero repeat receipts. None of the 48 local edits in that trace hit it or forked.
The two-peer counters cover message generation and receipt only. They exclude authoring, cold
checks and the separate reconnect and Version probes. These are binding calls. They quantify
neither memory copied nor duration. Advertised sizes count changes in the sending document.

### What failed

- **Restoring the old heads.** Direct receipt can mutate the shared native handle. Forking at
  the saved heads after failure preserved the writer, change set, revision and material but
  reordered concurrent changes and changed the saved bytes in all three probes. The same
  failure occurred with both optimizations enabled. We tried a truncated message, an invalid
  authored operation and a throw injected immediately after native receipt.
- **Replaying in order.** Starting from an empty document with the old writer and applying
  the seven accepted changes individually restored the exact order and bytes in those samples.
  Retry, independent reopen and the earlier Version also passed. This reads the full log and
  relies on its original prefix remaining readable on the mutated handle. An abort, pending
  exchange or move to reconciliation can require replay. Failure of restoration itself could
  leave the mutated handle installed. The sample establishes neither general byte stability
  nor isolation under reentrancy, fatal native errors or resource exhaustion.
- **Writing joins on each retained writer.** Independent joins carry different identities.
  Both sides advertise them, reconcile again and still add a common join actor. In each round
  we saw two full reconciliations on ordinary input. These count against ordinary delivery.
  Reusing a synthetic actor for a pair of writers also fails. Peers joining A1 with B1 and
  A2 with B1 independently issued sequence 1 for the same actor. Automerge rejected the merge.
  Distinct actors merged successfully.
- **Keeping those joins private.** The relay combines ordered replay and retained writers
  with a disposable native copy for outbound sync. It hides tip joins until an advertised
  change needs them. Simultaneous edits yielded equal material but different native heads.
  A native peer missed an expected join on reconnect. The copy also lags behind local writes.
  In a separate run after initial divergence, 16 consecutive edits came from just one side.
  From the first to the last exchange, decoded-change calls rose from 30 to 177 and changes
  returned by the binding from 7 to 51. When the other writer resumed, the exchange made 37
  metadata calls. Reopening both peers also recreated the two outbound copies.

All variants reached idle and passed the bilateral material, Origin, effects and cold replay
checks. Reconnect without edits added no changes. A subsequent Version and edit required
reconciliation in every variant and restored the captured state on cold replay. The probe
reports head equality separately. The unchanged checkpoint and sync tests passed 32/32 on
base, old-head rollback and ordered replay. Writer and both failed three tests each, covering
the redundant dependency after capture, simultaneous delivery count and common join identity.
Relay failed four, including the simultaneous head comparison and native reconnect. An extra
relay run continued past the first failed assertion and found the missing join for divergent
native history too, in both send orders. The unchanged tests remain authoritative.

### Mounted comparison

The two runs used 64 prior edits and the [seven-edit workload](#ordinary-edit-batch-results).
All 40 measured bursts per run passed, with live projection in both directions. Alice received
during typing and Bob after typing stopped. Times pool the two cadences and two delivery delays
from receipt to the first matching pre-paint callback.

| Run            | Alice median (range), ms | Bob median (range), ms | Slowest local keydown to frame, ms |
| -------------- | -----------------------: | ---------------------: | ---------------------------------: |
| Base           |        15.80 (11.4–26.2) |      14.70 (11.4–20.2) |                               41.3 |
| Ordered replay |        15.55 (11.1–21.4) |      14.35 (10.9–32.4) |                               17.4 |

Each run had at most one pending keydown and no missing or coalesced local frames. The largest
deadline-to-keydown waits were 49.32 and 19.92 ms respectively, outside the local feedback
interval. All 24 local groups per run met the experimental p90 target in the sample. Every p99
was inconclusive. These sequential runs do not establish a speedup or representative-scale
performance. The next design question is whether receipt can leave multiple native heads
until the next real mutation. That would change readiness, saved History and the work charged
to the following edit. It needs a separate decision and qualification.

### Reproduce settlement probes

Use a clean export of the [measured revision](https://github.com/benoit-gl/coedit/commit/4d6dd87419223cfcf619d68fc4d8514216ef9724)
per variant with pinned dependencies and Chromium. Match the Git tree and the applied source
hashes in the [journal index](evidence/immutable-runs/settlement/observations.json).
Run from the export root. Use `set --` for base. For rollback, writer, both, ordered and relay,
use `set -- rollback`, `set -- writer`, `set -- rollback writer`, `set -- rollback ordered` and
`set -- rollback ordered writer relay` respectively. Keep the diagnostics separate so a nonzero
exit does not skip a later command.

```sh
d=qualification/step3/comparison/evidence/immutable-runs
git apply "$d/checkpoint-message.patch"
for patch in "$@"
do
  git apply "$d/settlement/$patch.patch"
done
node scripts/step3-unit10-settlement.mjs
node_modules/.bin/vitest run scripts/step3-unit10-sync.test.mjs scripts/step3-unit10-checkpoint.test.mjs
node scripts/step3-unit10-lifecycle-work.mjs paired.jsonl scripts/step3-unit10-checkpoint.mjs --paired-batch-trace
```

After the six runs, execute the browser command first on base and then on ordered replay,
with no other campaign or suite running. For the additional relay diagnostic only, copy
`scripts/step3-unit10-sync.test.mjs` to `scripts/step3-unit10-relay-soft.test.mjs` in its export.
Use `expect.soft` for each `expect` in the last test to collect all failures in that test.

```sh
node scripts/step3-unit10-browser.mjs --batch --history 64 --repetitions 10
# Separate relay export only
node_modules/.bin/vitest run scripts/step3-unit10-relay-soft.test.mjs -t 'acknowledges a native peer'
```

The pin-specific wrappers and failure injection are diagnostics. All proposed document
mutations use public APIs. Each indexed file contains base64-encoded gzip data. Decompress
to JSON Lines, then check the byte count and SHA-256 of each original UTF-8 file. Journals
include nonempty output, failure logs and exit codes. The paired command writes its data to
`paired.jsonl` and its status under `paired.log`. The mounted journals retain warm-ups and
structural controls separately from measured bursts.

## Ordinary edit batch results

At 1,024 prior edits, Alice's seven edits reached Bob in **15.55 ms** at the median, including an
intervening join. The [earlier implementation](#live-projection-results) reconciled the same kind of
return packet in **2,696.5 ms**. Median drain from the final key deadline fell from 2,772 ms to
104.34 ms including that exchange and persistence. Both runs received a single insertion during
Alice's burst. Bob was idle when the seven edits arrived. The runs were separate, so the comparison
does not isolate the effect of the code change.

To measure concurrent typing during batch delivery, Bob also typed `abc`, pressed Backspace three
times and typed `!` before sending his packet. Alice received all seven edits between her own
keydown events. The final text and attribution match the single-insertion case. Each of the six
intermediate edits must still appear in the effects and persisted native changes.

| Prior edits | Edits received by Alice | Bursts passed | Alice median (range), ms | Bob median (range), ms |
| ----------: | ----------------------: | ------------: | -----------------------: | ---------------------: |
|           0 |                       1 |           8/8 |        16.05 (14.5–16.3) |      13.50 (11.7–18.9) |
|       1,024 |                       1 |           8/8 |         13.75 (7.3–56.6) |      15.55 (11.1–28.9) |
|          64 |                       7 |         40/40 |        14.80 (11.7–74.3) |       12.15 (9.8–25.3) |
|       1,024 |                       7 |           4/4 |        17.30 (15.9–29.9) |      12.60 (11.6–13.6) |

Each interval starts at receipt and ends at the first matching frame callback, a pre-paint
observation. Each row pools measured bursts over two cadences and two delivery delays. Bob always
received seven edits after Alice stopped typing. Both directions used live projection. The mounted
checks include selection, exact text, Origin, effects, retained writers and independent reopen.
The [sync cases](../../../scripts/step3-unit10-sync.test.mjs) cover multiple targets, divergent
authors, overlapping erasures, retained Versions, duplicate delivery and rollback of a valid prefix
when a later command requires reconciliation or fails.

These measurements precede a reconnect repair. When two peers retained the same join of joins,
reopening just one could leave it requesting that join repeatedly. The mixed-reopen regression
checks that both advertise the same frontier, preserve revisions and saved bytes on duplicate
delivery, become idle and resume editing. It also exercises an unfiltered native peer and
a single frozen successor that depends on the saved join. It does not time that reconnect.

At 64 prior edits all 24 local feedback groups met the experimental p90 target in the sample.
The slowest remote batch there spent 34.6 ms through native receipt and 35.9 ms in projection
and settlement. The slowest local keydown-to-frame observation there was 18.9 ms. In the
single-insertion run at 1,024 edits the slowest insertion spent 47.8 ms in projection and
settlement. These intervals include any pauses on the browser thread. The traces do not explain
those outliers. The smaller samples cannot score p90. Every p99 is inconclusive.
Across the four runs the largest backlog was one pending keydown. No local editing frames
were absent or coalesced. The driver issued keys after their deadlines. The largest observed
deadline-to-keydown interval was 29.55 ms. Keydown-to-frame timing excludes that wait.

Cold open remains expensive. In the single-insertion run with 1,024 prior edits, median time from
request through full load to an editable frame was 5.88 s for Alice and 6.37 s for Bob. This
fixture opens the complete document before receiving input. It does not reuse a checkpoint or
measure a delay imposed by registering a writer at first edit.

### Native work during delivery

**Scenario 6 remains open.** The [work probe](../../../scripts/step3-unit10-lifecycle-work.mjs)
observed two native forks per concurrent receipt in each of the 12 single-insertion and 12
seven-edit controls. Both used live projection with no full snapshots, validation input records
or unrelated IDs enumerated at the measured boundaries. One fork stages the packet and another
authors the common join. Automerge 3.4.1 documents `clone` as a copy of the backing memory.
The probe counts calls and cannot quantify copied bytes.

The high-sorting sender in the original control sorts after the join actor. All 12 batch traces
there entered the native actor-column rewrite during settlement. The paired probe generated
two IDs at the same count, exercised each order, shared the resulting frontier and repeated the
concurrent exchange with the same writers. Each row covers unrelated state and target history
at sizes 0, 4 and 16. The rewrite column counts intervals hitting the pinned WASM probe 749.

| Seven-edit receipt                  | Rewrite observed | Native actors before → after | Forks per packet |
| ----------------------------------- | ---------------: | ---------------------------: | ---------------: |
| First contact, sender sorts earlier |              6/6 |                        2 → 4 |                2 |
| First contact, sender sorts later   |              0/6 |                        2 → 4 |                2 |
| Second exchange, same writers       |             0/12 |                        4 → 5 |                2 |

None of the 48 local edits in the paired run hit that rewrite probe. Every repeat still added
a join actor and made two forks. This limited trace cannot establish recurring locality, the
cost of long peer sessions or seamless delivery at representative scale. The separate campaign
passed scenarios 1–5 and 7, including all 5,023 expected effects after 5,000 edits under the
original heap limit. The separate merge of the encoded peer took 10.63 s. No carrier is selected.

### Reproduce ordinary edit batches

The [journal index](evidence/immutable-runs/atomic-batches/observations.json) records source trees,
environment, method limits and summaries. Each `.jsonl.gz.b64` file contains base64-encoded gzip
data. Decompress to JSON Lines and check each original UTF-8 file against its byte count and SHA-256.
Match by Git tree because published commit metadata differs. Use the
[ordered writer setup](#ordered-writer-results) with the matching overlay at each revision.

Run the [mounted revision](https://github.com/benoit-gl/coedit/commit/704bf7259198a11b19ed63d0108c3d12f9cb4376)
sequentially in the patched export with pinned Chromium and no other campaign or full suite running.

```sh
node scripts/step3-unit10-browser.mjs --repetitions 2
node scripts/step3-unit10-browser.mjs --history 1024 --repetitions 2
node scripts/step3-unit10-browser.mjs --batch --history 64 --repetitions 10
node scripts/step3-unit10-browser.mjs --batch --history 1024 --repetitions 1
```

Use the [diagnostic revision](https://github.com/benoit-gl/coedit/commit/263110d4932e799a964dc505d0909983930d8c41)
for the separate native probe and the campaign with its single-insertion control. Run from
the patched export with a fresh journal path and a clean trie checkout at the same revision.

```sh
node scripts/step3-unit10-lifecycle-work.mjs batch-work.jsonl scripts/step3-unit10-checkpoint.mjs --batch-trace
node scripts/step3-unit10.mjs --trie-checkout /path/to/trie --adapter scripts/step3-unit10-checkpoint.mjs --native-trace --full-history --repetitions 2
```

Run the [paired revision](https://github.com/benoit-gl/coedit/commit/45dbf055a7d47ecb16e93c0a02771ef547b3f283)
with its own overlay for the generated peers. The journal also includes reruns of both controls.
The untimed probes could overlap the separate lifecycle control.

```sh
node scripts/step3-unit10-lifecycle-work.mjs paired-batch.jsonl scripts/step3-unit10-checkpoint.mjs --paired-batch-trace
node scripts/step3-unit10-lifecycle-work.mjs batch.jsonl scripts/step3-unit10-checkpoint.mjs --batch-trace
node scripts/step3-unit10-lifecycle-work.mjs native.jsonl scripts/step3-unit10-checkpoint.mjs --native-trace
```

## Live projection results

The [qualification adapter](ORDINARY_EDIT_REPRESENTATION_DESIGN.md#qualification-adapter)
received one frozen Automerge insertion while Alice was typing. The table gives median milliseconds
from receipt to the first frame callback showing Bob's edit on the change-message layout. Each row
pools eight measured bursts over the two cadences and two delivery delays. These are separate runs,
so the difference does not isolate a causal speedup. The frame is a pre-paint observation.

| Growth from the common base | Earlier admission | Live projection |
| --------------------------- | ----------------: | --------------: |
| None                        |             21.45 |           14.00 |
| 16 unrelated Blocks         |             81.20 |           15.35 |
| 16 edits at the same target |             68.15 |           15.60 |
| 64 edits at the same target |            179.80 |           14.00 |

All 32 measured bursts passed their semantic checks. At 64 edits, the maximum number of pending
keydown events fell from four to one. A second run at that size passed 40 of 40 bursts. Its
median remote visibility was 13.45 ms. The separate median intervals were 1 ms through native
receipt, 3.25 ms for projection and settlement, and 0.60 ms for editor refresh and selection.
All 24 local feedback groups met the experimental p90 target in that sample. One frame observation
was coalesced. No observations were missing. Every p99 remains inconclusive.

With 1,024 prior edits, all eight additional measured bursts passed. Remote insertion took
14.55 ms at the median (8.6–19.5 ms), with at most one pending keydown. The median time
through native receipt rose to 2.1 ms and adapter time to 4.4 ms. On the return trip the fixture
sent Alice's seven edits together after typing stopped. This took **2,696.5 ms** at the median
on the reconciliation path, up from 46.25 ms at baseline. Median drain time from the final
deadline was 2,772 ms including that exchange and persistence. The run does not exercise local
input during the return trip. A small batch on a live connection can be ordinary editing. The
fixture's reconciliation label does not exempt such traffic from the responsiveness requirement.

**Scenario 6 remains blocked.** All 12 incoming work probes used live projection with no full
snapshot, protocol validation input records or unrelated IDs enumerated at the measured boundaries.
Each concurrent delivery made two native forks. Automerge 3.4.1 documents `clone` as copying
the backing memory of the document. The probes count calls, not the amount of copying. Neither
the synthetic join actor nor the staging copy is a one-time local writer registration. The
observations do not establish recurring locality or seamless delivery at representative scale.

The lifecycle run with distinct roots passed scenarios 1–5 and 7. All 5,023 expected effects
survived 5,000 edits under the original heap limit. The separate encoded peer merge took 12.4 s.
The initial single-exchange campaign did not detect repeated joins on idle links. Deterministic
settlement then gave identical roots to the old independent-root fixture, which failed as recorded.
A private capture after the outgoing packet was frozen restored the intended difference in History.
The [sync regressions](../../../scripts/step3-unit10-sync.test.mjs) additionally cover simultaneous
delivery, idle links, two cold reconnects with no new changes in the three-peer case, and resumption.
All timings precede the reconnect repair. The lifecycle runs also precede idle multi-peer suppression.

### Reproduce live projection

The [observations and raw journal index](evidence/immutable-runs/live-projection/observations.json)
identify exact trees and the limits of each sample. The published revisions for the three campaigns
are [initial](https://github.com/benoit-gl/coedit/commit/9ef0e37b39fa68c8512b66cf6984f6f5a45e65d3),
[equal roots](https://github.com/benoit-gl/coedit/commit/f8ad60b9282cb278f791247260234e08d5169535)
and [distinct roots](https://github.com/benoit-gl/coedit/commit/8ce146e90cc0108fa24d9ca1b4dbbf42d5c9d271).
The [mounted runs](https://github.com/benoit-gl/coedit/commit/a27bbbfb834d3af6f5536675955cb829d3a3018f)
used the later live relay. Match by tree because published commit metadata differs.

Use the [ordered writer setup](#ordered-writer-results) for each matching revision, including its
own copy of the overlay. Run the campaign command there for each lifecycle sample. For the
mounted series run the following commands sequentially from the patched export with no other
campaign or full verification suite running. A focused review probe could overlap the 1,024-edit run.

```sh
node scripts/step3-unit10-browser.mjs --repetitions 2
node scripts/step3-unit10-browser.mjs --blocks 16 --repetitions 2
node scripts/step3-unit10-browser.mjs --history 16 --repetitions 2
node scripts/step3-unit10-browser.mjs --history 64 --repetitions 2
node scripts/step3-unit10-browser.mjs --history 64 --repetitions 10
node scripts/step3-unit10-browser.mjs --history 1024 --repetitions 2
```

## Ordered writer results

The change-message candidate passed scenarios 1–5 and 7 in the two recorded campaigns.
Both completed 5,000 edits and verified 5,023 effects under the original heap limit.
In each native trace all six forced lower-sorting writers rewrote actor columns on first use.
None of the six generated writers did. The probes cannot rule out other whole-document work.

**Scenario 6 remains blocked.** In separate mounted runs with verified receiver reuse, median time
from receipt of one ordinary remote insertion to the first frame callback rose from about 21 ms at
baseline to 180 ms with 64 prior edits. Encoding and admission took a median 165 ms in the latter case.
Up to four local keydowns were pending. Each size pools eight measured bursts across cadences and
delivery delays. Functional success does not establish seamless delivery or bound tail latency.

The [observations and reproduction steps](evidence/immutable-runs/ordered-writers/observations.json)
identify the raw journals, growth options, source trees and measurement limits. Use the
[full validation revision](https://github.com/benoit-gl/coedit/commit/8fb3493423b709d0c4b1074da506bd0a41b44eb2)
or the [verified receiver revision](https://github.com/benoit-gl/coedit/commit/0582dc910e8c81a8a2a71cef60dd2ad13c5befab).
Match by Git tree because published commit metadata differs. Keep a clean trie checkout of that revision.
In a separate export apply that revision's copy of the
[message overlay](evidence/immutable-runs/checkpoint-message.patch) and run the command below with
pinned dependencies, Chromium and Git metadata as described in the observations.

```sh
node scripts/step3-unit10.mjs --trie-checkout /path/to/trie --adapter scripts/step3-unit10-checkpoint.mjs --native-trace --full-history --repetitions 2
```

## Run the campaign

The original trie campaign uses the reconstructed message checkout only for paragraph controls.

From the implementation checkout with its pinned dependencies and Playwright Chromium installed, run:

```sh
node scripts/step3-unit10.mjs --message-checkout /path/to/reconstructed-message-checkout
```

Prepare the second checkout with the
[change-message reproduction instructions](evidence/immutable-runs/paragraph-delivery/VERSIONED_CONTINUATION.md#reproduce-the-four-cases).
Use this checkout's paragraph scripts in both layouts. With the option omitted, the trie cases still run and the
change-message cases are marked blocked. Each invocation creates a fresh directory under `step3-evidence/`.
`--out <parent-directory>` changes the parent. Keep the directory for its raw command output, diagnostics,
individual observations and `summary.json`. The suite prints one JSON record per scenario to standard output.

A **pass** requires the specified behavior on the exercised candidate. A **fail** records an observed mismatch.
A **blocked** case names a missing capability or prerequisite. A passing control belongs to the individual case
that exercised it. The process exits 0 for all passes, 2 for an observed failure, and 3 for blocked scenarios
when no failure occurred. An incomplete or inconsistent runner journal takes precedence and exits 1.

## Results on the PR 67 carrier

The carrier base is Coedit `caf8675`. The test run used Node 24.19.0, Automerge 3.4.1 and headless Chromium 156.0.8078.4
on Linux. The measured command supplied the reconstructed message checkout, `--h500` and `--repetitions 2`.
No checkpoint adapter was supplied. A separate directory holds the raw data for each invocation.

| Scenario                                    | Result      | Observation                                                                                                                                                                                                                                                                                             |
| ------------------------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Writable split                           | **Fail**    | All four concurrent splits yielded `"green"` on the right after the first exchange. Alice could never address Bob's `!`. Four serial split controls, four concurrent joins and four serial join controls passed.                                                                                        |
| 2. Linear checkpoint recovery               | **Blocked** | Full replay recovered `Ablue gr?een~` with four exact Versions. An ordinary write from that revision survived reopen. A replay-only control was rejected as checkpoint reuse.                                                                                                                           |
| 3. Old fork before checkpoint               | **Blocked** | Full replay admitted Bob's original offset-7 edit, giving `Ablue gr!een`. It rejected the offset-8 packet, which only made sense at Alice's later Version. Her previously accepted bytes and writable revision survived rejection.                                                                      |
| 4. Incompatible checkpoint and fresh import | **Blocked** | Valid import and malformed input ran through the full-replay reference. A real checkpoint adapter is needed to exercise fallback, typed refusal and atomic publication.                                                                                                                                 |
| 5. Long-history lifecycle                   | **Blocked** | The current trie completed the 500-edit full-replay control under the original 2,048 MiB old-space setting, including reopen, restore, peer exchange and all 523 effects. The 5,000-edit checkpoint case awaits the earlier semantic passes.                                                            |
| 6. Ordinary-edit work                       | **Blocked** | Six fixtures exercised 24 first/following edits. The selected checks found no full snapshot, copy or enumeration of unrelated IDs, or closure traversal of unrelated records in those edits. Eligibility still needs the corrected candidate and a trace of work inside the native WASM implementation. |
| 7. Two mounted editors                      | **Fail**    | On split, both editors admitted Bob's effect but displayed `"blue "` and `"green"`. On join, both displayed `"blue gr!een"` and retired the right Block. All eight measured paced bursts and all four warm-ups passed their semantic checks.                                                            |

An earlier measured 60 ms delayed burst left an extra `x` on both peers. A controlled run reproduced the
mismatch in the browser fixture. Chromium had selected the character at offsets 3 to 2, while ProseMirror's
model still reported a collapsed selection at 3. On receipt the test adapter now preserves the live DOM
selection through the carrier's original source positions. The same input then yielded `blee gr!een` on
both peers. The earlier burst and both controlled observations are retained alongside the final run.

The [compressed run journals](evidence/immutable-runs/unit10-scenarios.jsonl.gz.b64) include source hashes,
the seven dispositions, retained Versions, phase and memory observations, and raw per-key and remote-frame
samples. Decode base64, then decompress gzip to read the JSON Lines records. Each record names its source journal.
The method distinguishes a missing frame from a revision superseded before a frame. At this sample size,
operation-specific p90 and p99 cannot establish typing eligibility.

## Writable split follow-up

The setting 3 candidate starts from the PR 68 baseline. On the first exchange, Alice and Bob each see two live
Blocks. The left contains `blue ` and the right contains `gr!een`. Alice reads the right Block at Version V
and inserts `?` after Bob's original run. The second exchange, duplicate delivery and independent reopen all
preserve `blue ` and `gr!?een`, their original Block identities and each author's Origin. Both final histories
also materialize the common base, both private branches and both first-exchange Versions.

| Native layout                | Alice's actor ID sorts first | Bob's actor ID sorts first |
| ---------------------------- | ---------------------------- | -------------------------- |
| Automerge trie               | Both reopened peers passed   | Both reopened peers passed |
| Writable-open change message | Both reopened peers passed   | Both reopened peers passed |

All four serialized split controls and all eight join cases passed. Concurrent joins still reopened with
`blue gr!?een` on the left and a retired right Block. In mounted Chromium both editors displayed the expected
result after the first exchange for split and join. All eight measured typing bursts passed their text checks.
Scenarios 1 and 7 passed on that revision. Scenarios 2–6 still needed recovery and native work tracing.
The [follow-up journals](evidence/immutable-runs/paragraph-delivery/split-routing.jsonl.gz.b64) record
the layout, source hashes, actor order, expected and observed material, committed predecessor, and browser samples.
Decode base64, decompress gzip, then read one named JSON record per line. Repeat the campaign with the command
above and `--repetitions 2`.

## What the seven scenarios exercise

1. **Writable split.** Run the existing split continuation and versioned join control on the trie and reconstructed
   change-message layouts, with both native actor orders. Check both writable peers before Alice can address
   Bob's `!`, then check duplicate delivery, independent reopen and the retained Versions.
2. **Linear recovery.** Replay all native changes from empty storage and verify each named Version against the
   fixture. Compare a candidate's checkpoint-plus-suffix path with that reference. Require observable reuse of
   the exact validated prefix, its heads and validator version.
3. **Old fork.** Bob authors an insertion before Alice's checkpoint. A paired packet uses an offset valid only
   in Alice's later Version. Check admission at Bob's actual dependencies and preservation of the accepted
   state on rejection.
4. **Incompatible checkpoint and fresh import.** Exercise a different validator version, mismatched native
   heads, and valid and malformed fresh imports. Check publication, retained Versions and the previously
   editable state. Supply a real candidate via `--adapter <module>` to exercise the recovery comparisons.
   The [recovery runner](../../../scripts/step3-unit10-recovery.mjs) documents its test adapter contract.
5. **Long-history lifecycle.** Reuse the 1,024-unit same-gap workload, overlapping peers, capture, restore,
   merge and first and subsequent edits from the existing immutable-run harness. `--h500` also runs the
   500-edit diagnostic. Use `--full-history` for the gated 5,000-edit run under the original heap budget.
   Before scaling, the runner rechecks the bounded recovery cases with the supplied adapter. Recovered writers
   must use the qualification runtime and match the native frontier, layout and Version settings.
6. **Ordinary-edit work.** Vary unrelated state independently of history at the edited gap. Record work at
   writable reopen and peer merge separately from the first and following edits. Report the coverage of the
   binding and native measurements alongside the results.
7. **Mounted Chromium.** Open independent writable carriers and mount both editors. Exchange frozen native
   sync messages through Coedit admission and check the expected paragraphs, Origins, effects and editor text.
   Exercise normal and delayed two-writer correction bursts. Keep open-to-editable, local keydown-to-frame,
   and receipt-to-remote-frame observations separate. Use `--repetitions N` to collect more paced bursts per
   cell. Browser frame callbacks are pre-paint observations.

## Follow-up order

The split, old fork and replay controls now have bounded results. Apply the
[writer experiment](ORDINARY_EDIT_REPRESENTATION_DESIGN.md#writer-registration-and-delivery) to new runs.
Keep the peer-load and first-edit failures below as historical results under the earlier criterion.
Any new candidate must repeat the prior semantic controls, recovery, lifecycle, native work and mounted
measurements before the final comparison.

## Checkpoint and native work follow-up

The trie resumed a validated prefix and passed scenarios 2–4. It **failed** the 5,000-edit lifecycle and
the ordinary-edit locality requirement. Unit 10 stays open.

### Replay and recovery

The [adapter](../../../scripts/step3-unit10-checkpoint.mjs) models an in-memory local repository. Only a
successful cold validation of a saved, single-head frontier can register a checkpoint digest there.
After a multi-head open, save the reconciled document before checkpointing. Each receipt covers exact native
heads, validator version, committed record Refs, per-change metadata, register versions and command provenance.
These private JSON tables are additional storage alongside the complete native History. They are disposable.
No browser persistence format, trust across process restarts or checkpoint interval is proposed.

On open the candidate decodes the complete native bytes and refuses queued changes with missing dependencies.
The same check applies to checkpoint issuance and incoming saved documents at merge.
The candidate checks the record union and protocol, verifies the
local digest, validator and ancestry, and checks every prefix Ref. It restores metadata by change hash and
checks the suffix's native operations at their actual dependencies. Only previously validated manifest Refs
skip command replay. Consecutive ordinary edits at the exact cursor root can reuse the owner, descriptor and
liveness queries for already-live targets. Their source indexes advance after each accepted operation.
An older branch rebuilds its own view. Captures, effects and exact live token lists still use full views.
Validation and index construction finish before the single publication. Historical reads cold-load a detached
view from the settled bytes, including any generated join.

| Scenario              | Observation                                                                                                                                                                                                                    |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 2. Linear             | Replay checked five changes. Recovery reused three, validated two and constructed one historical command view. Both reached `Ablue gr?een~` with four retained Versions.                                                       |
| 3. Old fork           | Bob's offset 7 used the pre-checkpoint seed. Both paths reached `Ablue gr!een`. Recommitting offset 8 with the same anchor failed at the authored base. The staged join never reached the previous writer.                     |
| 4. Refusal and import | Incompatible version and mismatched heads returned a typed error without publication. Both fresh imports validated all five changes, including the import with a local hint. The malformed import preserved the active writer. |

The bounded runner compares text, paragraph identity, placement, ownership, Origins, effects, frontiers and
a subsequent saved edit against the fixture. Recovery traces distinguish staged readiness joins from input.
The test suite also exercises altered bytes, foreign receipts, non-ancestor heads, empty suffixes and restore.

### Long-history result

The longer run used the setting 3 trie and checkpoint adapter at local commit `1847678`
(remote `6731b52`, tree `41a5d0d`). Both lifecycle process headers record the source revision and file hashes.
Node 24.19.0 ran on Linux 6.18.64 with Automerge 3.4.1, an AMD EPYC 9V74, four CPU quota and 16 GiB
cgroup memory. The original 2,048 MiB old-space setting yielded a 2,348,810,240-byte heap limit.

| Prior edits | Checkpoint bytes | Initial native bytes | Initial open | Lifecycle open |  Peer open | Outcome                                            |
| ----------- | ---------------: | -------------------: | -----------: | -------------: | ---------: | -------------------------------------------------- |
| 500         |          663,206 |              679,157 |       4.18 s |         4.29 s |     4.68 s | Merge, following edits and all 523 effects passed. |
| 5,000       |        6,600,748 |            6,713,595 |      48.43 s |        53.68 s | Incomplete | V8 heap exhaustion during peer load, SIGABRT.      |

At 5,000 edits the first open checked 2,500 suffix changes. The next checked 2,518. The initial target had
1,024 units before the 18 further insertions. Capture, materialization and restore completed.
Peer load began with 1,870,563,720 bytes of JS heap in use. There is no end marker for that phase
and no merge or final semantic result.
The [earlier trie](evidence/immutable-runs/pr55-lifecycle/README.md) also stopped during peer load.
The journals identify the interval, without isolating the responsible allocation. The heap budget remains
experimental. Open durations include harness work and exclude preparing the checkpoint. Other work ran
concurrently. Each duration describes one sample and cannot establish a speedup.

### First edit on a recovered writer

The [native probe](../../../scripts/step3-unit10-native.mjs) binds an in-process Node inspector session to
the loaded Automerge WASM by SHA-256. It records selected entry counts and first call stacks around each
synchronous editor command. Transaction commit and column splice are positive controls. The worker records
the recovered frontier and actor and checks the material again on cold reopen. The independent sort-order
control exercises a fresh actor before and after the existing one, then a second edit with each actor.

At 0, 4 and 16 unrelated Blocks, and separately at 0, 4 and 16 prior target edits, the lower-sorting
writer entered `insert_actor` once and the actor-column remapping function twice during the first edit.
None of the 18 following or post-merge commands entered either function. The JS probes found no unrelated
copies or enumerations. The stack reaches the same
[full-index rewrite](evidence/immutable-runs/change-message-publication/README.md#attribution)
as in the change-message control. This is disqualifying even when the editor output is correct.
Selected calls alone cannot exclude other sweeps or quantify instructions, allocations or latency.

The revised experiment keeps registration in the first mutation and accounts for it separately.
Moving registration to writable open would change native heads and add History on every fresh writer.
The [writable-open prototype](evidence/immutable-runs/writable-open/REPORT.md) measured that alternative
on a different layout. A new layout or activation contract requires a planning decision before proceeding.

### Reproduction and limits

The [long campaign journal](evidence/immutable-runs/checkpoint-lifecycle.jsonl.gz.b64) preserves the
two lifecycle workers, OOM log, bounded oracles and mounted editor observations. Its ordinary-work and
browser controls ran while the trace driver was being developed. Use the separate
[traced campaign](evidence/immutable-runs/checkpoint-trace.jsonl.gz.b64) for native attribution.
Base64-decode and gunzip either file. Each JSON line contains the run, relative path, byte count,
SHA-256 and original file content. Empty logs are omitted. The first archive also includes a separate
untimed inspector control and a stopped V8 all-call tracing pilot. Only the completed inspector runs
cover all 24 commands. A sandbox attempt before the long run could not spawn Git or bind the browser
server and supplied no lifecycle or browser evidence.

Run the following at the repository root with the pinned dependencies. Prepare the second layout as
[above](#run-the-campaign), using the native patch through PR 69
(`44fc565`) for the archived native file, then copy the current shared sources. The native change-message
file stays on its own publication path. Only the paragraph controls exercise both layouts.
The bounded checkpoint runner, lifecycle and trace use the trie.

```sh
node scripts/step3-unit10.mjs --message-checkout /path/to/message --adapter scripts/step3-unit10-checkpoint.mjs --full-history --repetitions 2
node scripts/step3-unit10.mjs --message-checkout /path/to/message --adapter scripts/step3-unit10-checkpoint.mjs --native-trace --h500 --repetitions 2
```

The second invocation used local `103dd17` (remote `ae5d597`, tree `7a45fca`). It repeated the bounded
cases and 500 edits before tracing. It deliberately omits the 5,000-edit worker. Each invocation exits
2 on an observed failure. The separate Chromium control uses its existing editor open path and does
not time checkpoint adoption. The long campaign passed split, join and all eight measured bursts but
failed both 60 ms warm-ups. Remote receipt followed Alice's final keydown by 4.1 and 2.4 ms, missing
the required overlap despite correct text, effects and Origins.
The traced campaign passed split, join, all four warm-ups and eight measured bursts. These are bounded
observations. The missed overlaps in the long campaign remain failed controls.

### Corrected replay observations

The [bounded rerun](evidence/immutable-runs/checkpoint-replay.jsonl.gz.b64) includes the corrected reference
timing. Discard the historical-view and exclusive validation breakdowns for full replay in the preceding
two journals. They timed a lazy getter's creation and incorrectly charged the view itself to validation.
The rerun also settles concurrent capture heads before activation and retains synthesized joins for historical
reads. The long run used single-head inputs to the checkpoint adapter. Its phase totals stand as observations
on that revision. The corrected run did not repeat the long lifecycle.

The full-replay view timer encloses the eager authored-base lookup. The checkpoint timer measures construction
only when the suffix needs a view. The recovery adapter's remaining time includes copying the input, checking
the checkpoint and rebuilding writable indexes. Reference activation excludes native replay and writer setup.
Use the end-to-end open intervals for the two distinct paths and keep their component costs separate.

Repeat the traced command without `--h500` for this bounded run on tree `2d2ca88`.
The checkpoint took 6,703 bytes alongside 7,417 native bytes for the linear case and 6,129 for the fork.
The following are single observations in milliseconds. They establish the measurement boundaries, without
estimating a latency distribution.

| Path                 | Native decode | Authored views | Remaining validation interval | Time to editable |
| -------------------- | ------------: | -------------: | ----------------------------: | ---------------: |
| Linear full replay   |          5.71 |           0.13 |                         38.29 |            70.53 |
| Linear checkpoint    |          4.92 |           0.04 |                         31.98 |            37.24 |
| Old fork full replay |          3.58 |           0.07 |                         39.27 |            61.56 |
| Old fork checkpoint  |          3.82 |           0.04 |                         29.06 |            32.99 |

The bounded rerun passed the paragraph, recovery and mounted cases and reproduced all six first-edit
rewrite intervals. It omitted both long workers. The subsequent provenance control distinguishes repeated
delivery of one native hash from two distinct changes authoring the same manifest. The latter would overwrite
one command's dependency evidence. The trie rejects it on cold import, checkpoint issuance and local resume.
The measured runs also predate the controls for refusing unsettled receipts, rejecting incomplete native
History and freezing restored command outputs and authored root Refs. The timing rows describe the listed
revisions only.
