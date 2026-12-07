# Writable-open, paragraph lineage and checkpoint experiments

A change-message writer that registers its actor at open completed the unchanged 5,000-edit lifecycle and paced
Chromium workload. The first writable open still took 154 seconds. When one replica split or joined paragraphs, a
concurrent edit made by the other replica failed to reach its intended text. Unit 10 remains open.

[Reproduction steps](REPRODUCE.md) reconstruct the two experimental carriers from PR 59. The
[prototype](prototype.patch), [qualification drivers](qualification.patch) and [follow-up drivers](followup.patch)
apply only in a separate checkout. The [manifest](manifest.json) identifies the base, patched sources, original
inputs, outputs and installed Automerge bindings. The earlier
[PR 59 publication result](../change-message-publication/README.md) still describes the landed first-edit behavior.

## Matched carriers

Both carriers registered an independent writer with one empty Automerge change on writable open. One stored the
prepared immutable records in the command's native change message and retained closed-command validation.
The other used native text splices, nonexpanding Origin marks and compact per-command metadata. Its incoming-history
validation was lighter. Each received the same logical seed and command tape at 4, 32 and 128 prior edits to the
target gap or additions of unrelated Blocks and payloads. Each physical baseline was specific to its representation.
After the measured first edit and reopen, all 96 trials matched placements, ownership, payload text, per-character
Origin and application effect IDs. Each cell used two writer sort orders, one instrumented and three uninstrumented
trials per order. The table uses the six uninstrumented observations per candidate and fixture.

| Prior commands       | Carrier              | Median writable open | Median first edit | Baseline bytes |
| -------------------- | -------------------- | -------------------: | ----------------: | -------------: |
| 128 same-gap edits   | Change messages      |             129.3 ms |          1.021 ms |        151,829 |
| 128 same-gap edits   | Native text + Origin |               7.7 ms |          0.733 ms |          7,288 |
| 128 unrelated Blocks | Change messages      |             309.7 ms |          1.394 ms |        226,947 |
| 128 unrelated Blocks | Native text + Origin |              76.3 ms |          1.058 ms |         18,845 |

Native text was faster and smaller. A one-character edit copied the Block liveness, InlineContent liveness and
payload maps. Each copy grew from 5 to 33 to 129 keys. A 16-bucket layout reduced a leaf to 17 keys on spread IDs.
Valid concentrated IDs restored three 129-key leaf copies. The message carrier copied only its eight-key root
among the observed objects, including on all six mounted fixtures. This motivated advancing it under the ordinary
edit locality criterion. Five paired WASM call traces observed one actor insertion during registration and zero during
the following first edit. These are selected call and JS copy observations. Native memory operations were outside
the scope of those call traces.

Read-only native loads preserved heads. Each of three fresh writable reopens added one native change and preserved
product effects. Both candidates passed independent-writer, concurrent insertion, duplicate delivery, following-writer,
capture and concurrent delete/edit controls. See the [paired trials](raw/paired-full/pairs.jsonl),
[bucket controls](raw/bucket.jsonl), [writer cases](raw/writer-cases.json.txt) and [native traces](raw/integrated-trace/trace.jsonl).

### Earlier actor and zero-history controls

On unpatched PR 59, two writers published the same prepared edit against saved fixtures with 4, 32 and 128 unrelated
commands. The existing actor entered the native actor-insertion function zero times. A fresh actor sorting before the
original actor entered it once at every size. Both controls reopened to `seXed` with the expected Origin and checked
58, 338 and 1,298 physical records respectively. The separate registration trace put that insertion inside writable
open. [Existing actor](raw/preflight/existing/results.jsonl) · [Fresh actor](raw/preflight/fresh-before/results.jsonl) ·
[Registration trace](raw/preflight/blocking.jsonl)

An earlier lifecycle control opened the 1,024-character seed with zero prior edits in 18.52 ms. After the harness's
warm edits and restore, the peer merge took 86.69 ms and the semantic checks passed. Only `nativeDocument.ts` had
the prototype change. The H500 and H5000 runs also had the carrier changes. This single measurement therefore cannot
establish a latency ratio attributable to history length alone. [Zero-history journal](raw/preflight/message-baseline.jsonl)

## Unchanged lifecycle and cold-open profile

The fixture starts with one 1,024-unit ASCII InlineContent and human Origin. Each pair of history commands inserts
and deletes one character in the same gap. At 5,000 edits the history has grown while the visible length is unchanged.
This isolates a plausible long-lived paragraph's history cost. It supplies no estimate of typical paragraph activity.
The timed merge integrates a peer document after restore. The paragraph transitions below are separate experiments.

| Prior edits |     Wall | Initial open | Second open |  Capture | Materialize |  Restore | Peer merge |      Peak RSS |
| ----------- | -------: | -----------: | ----------: | -------: | ----------: | -------: | ---------: | ------------: |
| 500         |   7.00 s |       1.30 s |      1.12 s |  13.6 ms |     0.20 ms |  11.9 ms |     1.70 s |   434,000 KiB |
| 5,000       | 703.54 s |     154.44 s |    164.12 s | 182.2 ms |     0.30 ms | 117.3 ms |   165.34 s | 1,866,508 KiB |

Both processes exited zero after verifying retained material, text and Origin. At 5,000 edits the lifecycle save
was 5,705,520 bytes. The first two edits after merge took 2.59 ms and 1.21 ms. The original runner includes peer
load/edit/save in wall time and times the inbound merge separately. It carries its historical default layout label.
The patched factory emits the native discriminator `step3-immutable-runs-change-message-v1`. PR 59's runner,
case, overlapping peer lifetimes and 2,048 MiB Node old-space setting were retained. Each row is one original run.
Some small diagnostic processes overlapped the lifecycle. Peak RSS covers the entire process.
[H500 journal](raw/message-H500.jsonl) · [H5000 journal](raw/message-H5000.jsonl) · [H5000 RSS and exit](raw/message-H5000.monitor.jsonl)

A separate 1,250-edit cold open took 6.68 s. Of 5,973 time-weighted samples, 81% fell under command validation,
78% under `authoredBase`, 72% under `viewAt` and 48% under `protocol.closure`. These stacks nest. For successive
command bases the validator enumerates and sorts reachable records and rebuilds the historical liveness/effects view.
This points to a linear-chain replay experiment with explicit forks and a full-replay oracle. The profile sampled
the smaller open. [Profile summary](raw/cold-profile-summary.json.txt)

## Paced Chromium

The mounted incremental ProseMirror editor used a 1,024-character target and 32 unrelated Blocks. Each burst sent
typing, Backspace, forward Delete, selection, replacement and retyping to one live editor against absolute deadlines.
The delayed cells added 120 ms before IndexedDB persistence and 220 ms before incremental delivery to a replica.
The oracle checked text and Origin on the carrier, final editor text and DOM, and exact heads and content after
reopening persisted and peer state. The endpoint below is the first requestAnimationFrame observation of the expected
DOM revision, a pre-paint signal. The browser fixture starts with 32 unrelated Blocks, independently of H5000.

| Interval | Downstream | Editing keys | Keydown to frame p90 |     p99 | Coalesced |
| -------- | ---------- | -----------: | -------------------: | ------: | --------: |
| 80 ms    | Normal     |          700 |              14.3 ms | 16.6 ms |         0 |
| 80 ms    | Delayed    |          700 |              14.3 ms | 16.5 ms |         0 |
| 60 ms    | Normal     |          700 |              15.2 ms | 16.6 ms |         0 |
| 60 ms    | Delayed    |          700 |              14.8 ms | 16.6 ms |         0 |

Each cell had one three-cycle warm-up and five measured bursts of 20 nine-key cycles. All 3,600 scored keys arrived
and all 2,800 edits reached a frame. Worst operation p99 was 20.5 ms for retyping at 60 ms with normal delivery.
Local backlog peaked at one at each monitored stage. The driver issued 363 keys over 1 ms late, zero a whole interval
late, with a 6.47 ms maximum. Maximum local drain was 1.93 ms after the final scheduled key. Delayed downstream work
drained within 166.4 ms. Median frame interval was 16.7 ms. Driver/browser clock alignment used the midpoint of the
lowest round-trip calibration per burst. These observations are specific to headless Chromium 156.0.8078.4,
Node 24.19.0, Automerge 3.4.1 and the Linux AMD EPYC 9V74 environment.
[Per-operation ranks, counts, queues and alignment](raw/summary.json.txt) · [Raw bursts](raw/browser-paced/bursts.jsonl.gz.b64)

The original mounted test passed. Of 27 unchanged tests in four focused Node suites, 23 passed. Two Range probes read
trie operation keys, one forged-write check expected a later authorization error, and a concurrent-head test expected
one extra change for a join. The experimental reopen wrote the join and an empty registration. A message-aware Range
reader and physical fixtures exercised the original semantic and rejection checks. All 21 adapted carrier/Range tests
passed alongside the six unchanged differential/record tests. [Original failures](raw/carrier-tests.log.gz.b64) ·
[Adapted checks](raw/message-compat.log.gz.b64)

## Replay from the archived patches

A clean PR 59 checkout with the patches applied independently completed H500 and H5000. At 5,000 edits, initial
open took 142.31 s, second open 156.87 s and inbound merge 162.87 s. The direct rerun retained the original case
and heap setting. The RSS supervisor data above belongs to the first run.
[Replay H500](raw/replay/message-H500.jsonl) · [Replay H5000](raw/replay/message-H5000.jsonl)

All twenty scored browser bursts again checked final text and Origin and drained both downstreams.
Fifteen of the 2,800 editing revisions lacked their own frame observation. The table bounds nearest-rank p99 by
assigning unobserved latencies first zero and then an unbounded upper value. With eight missing revisions at 60 ms
under normal delivery, the p99 is inconclusive against the experimental 75 ms target. Parts of this replay
overlapped repository checks on the same machine. The samples do not establish the cause of the difference.

| Interval | Downstream | Frames / edits | Keydown to frame p90 |              p99 bounds |
| -------- | ---------- | -------------: | -------------------: | ----------------------: |
| 80 ms    | Normal     |      697 / 700 |              15.3 ms |            35.5–40.1 ms |
| 80 ms    | Delayed    |      700 / 700 |              14.6 ms |                 18.7 ms |
| 60 ms    | Normal     |      692 / 700 |         15.6–15.8 ms | ≥20.3 ms, upper unknown |
| 60 ms    | Delayed    |      696 / 700 |         15.6–15.8 ms |            29.2–56.7 ms |

[Replay samples](raw/replay/browser-paced/bursts.jsonl.gz.b64) · [Per-operation bounds](raw/replay/frame-ranks.json.txt)

### Matched carriers, cold profile and checkpoints on replay

All 96 replay trials produced the same reopened material hashes as their original counterparts. The six logical
command tapes were byte-identical. Both carriers generated new physical baselines for each tape. At 128 unrelated
Blocks, median writable open took 294.6 ms for change messages and 72.7 ms for native text plus Origin. Median first
edit took 1.57 ms and 1.12 ms respectively across the six uninstrumented trials per carrier. The instrumented native
text edit again copied three 129-key maps. Change messages copied the eight-key root. All five traced registration
intervals entered actor insertion once and the following edits recorded zero entries. Both carriers passed the writer
controls on these baselines. The bucket and split/join replays produced byte-identical journals to the originals.
[Paired trials and native baselines](raw/replay/paired-full/) · [Call traces](raw/replay/integrated-trace/trace.jsonl) ·
[Writer cases](raw/replay/writer-cases.json.txt)

The independent 1,250-edit cold open took 5.68 s. Across 5,103 samples, 78.68% of sampled time fell under command
validation and 76.49% under its nested `authoredBase` path. Historical view reconstruction dominated both profiles.
[Raw replay profile](raw/replay/cold-H1250.json.gz.b64)

At 5,000 edits the latest full native save was 5,680,210 bytes. A full save at 4,900 plus the tail required
6,003,088 bytes. Keeping the seed and 50 incremental chunks required 21,783,664 bytes, and retaining the seed and all
50 full saves required 144,884,986 bytes. All three recovery paths agreed on native heads and history count. Bob's
4,500-byte delta applied to warm Alice in 8.78 ms, and bidirectional sync converged. These timings cover native
integration. Coedit command admission and rendering remain unmeasured in this probe.
[Checkpoint sizes and recovery](raw/replay/followup/probe-checkpoint-sizes.json.txt) ·
[Peer sync](raw/replay/followup/probe-checkpoint-peer.json.txt)

## Concurrent edits across paragraph splits and joins

Both writers opened the same saved state. Alice split or joined adjacent paragraphs while Bob inserted a human-Origin
`!` between the `r` and first `e` in `green` against his own base. Alice used the existing qualification transition
fixture. Bob used an ordinary text edit. The insertion is inside the word, away from the structural boundary.

| Alice's operation        | Intended visible material after exchange | Observed material after exchange and reopen                                                                   |
| ------------------------ | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Split `blue green`       | Left `blue `, right `gr!een`             | Left `blue `, right `green`. Bob's effect remained in History.                                                |
| Join `blue ` and `green` | One payload containing `blue gr!een`     | The joined payload contained `blue green` and the right payload was also live with `gr!een` and Bob's Origin. |

The two delivery directions and both actor sort orders produced these outcomes in all eight observations. Agreement
between replicas is compatible with an incorrect visible result. Resolving a retained Range through a recorded
transition already works in the separate Range fixture. Delivering a new concurrent edit to its surviving text still
needs qualification. This interior example leaves the exact split-boundary affinity question open.
[Before, after and reopened payloads, Origins and effects](raw/followup/probe-paragraph-lineage.jsonl)

## Checkpoint storage and peer sync

A fresh 5,000-edit run measured full Automerge saves and `saveSince` chunks at each multiple of 100.
Sizes below include the seed where applicable. All three recovery paths matched native heads and change count.

| Storage choice                               | Retained native bytes at 5,000 |
| -------------------------------------------- | -----------------------------: |
| Latest full save                             |                      5,689,060 |
| Full save at 4,900 plus the last 100 changes |                      6,011,927 |
| Seed plus 50 incremental chunks              |                     21,783,560 |
| Seed plus all 50 full saves                  |                    145,042,577 |

One native decode of the latest save took 269 ms. Producing it took 371 ms. These timings cover native operations.
Coedit semantic recovery and a portable container or validation index would add work and bytes. The independently
generated lifecycle file also contains following warm edits. On this fixture, repeated full saves duplicate retained
history, and the full encoding compresses better than a long chain of incremental chunks.
[All 50 sizes, timings and recovery paths](raw/followup/probe-checkpoint-sizes.json.txt)

For the peer control, Bob forked at edit 150 and made one edit. Alice continued for 4,850 edits. Bob's writable
registration and command occupied 4,500 bytes in a native delta from their shared heads. Applying it to warm native
Alice took 11.93 ms. A separate bidirectional Automerge sync exchanged both branches and converged on native heads
and change count. The largest message from Alice was 5,695,918 bytes because Bob also needed her longer branch.
This probe ends at native integration. Coedit admission and placement of a remote edit in the mounted editor remain
open. [Peer messages and timings](raw/followup/probe-checkpoint-peer.json.txt)

For local reopen, evaluate a compatible previously validated repository checkpoint and a suffix of immutable changes.
For live delivery, evaluate the existing Automerge sync protocol while validating each new command against its
authored dependencies. A fork may predate the latest local checkpoint. Keep a full-replay reference for fresh imports,
older forks and historical materialization. Etherpad uses an attributed-text key revision every 100 changes.
Automerge Repo compacts stored chunks according to their byte size. Both suggest measuring recovery latency and
bytes before selecting an interval or adding another delta encoding. No cadence or portable format is selected here.
[Etherpad key revisions](https://github.com/ether/etherpad/blob/2493b1decd759f9ee4f280795c8147789d7ef0cf/src/node/db/Pad.ts#L490-L504)

[Automerge Repo compaction](https://github.com/automerge/automerge-repo/blob/18ba97347f738e07bf987f2020303e87904bc563/packages/automerge-repo/src/storage/StorageSubsystem.ts#L405-L427)
