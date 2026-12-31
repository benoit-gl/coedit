# Step 3 unit 11b integrated carrier qualification

**Return to planning before Gate B.** The [functional checks and lifecycle probes](UNIT11B_MECHANISMS.md)
passed on both command-byte layouts. The [mandatory continuous feedback test](../../../docs/MVP_VERIFICATION_PLAN.md#66-performance-qualification)
still blocks the preferred incremental Yjs path. Automerge passed the final typing run but had
earlier interruptions, and the additional requirement to justify its custom machinery remains unmet.
No carrier, allocator, guard or permanent policy is selected.

| Hosted campaign | Inputs per carrier | Yjs missing frames | Automerge missing frames | Missing peer frames |
| --------------- | -----------------: | -----------------: | -----------------------: | ------------------: |
| Initial         |             37,800 |                  1 |                        2 |                   0 |
| Replay reuse    |             37,800 |                  2 |                        1 |                   0 |
| Final recheck   |             37,800 |                  6 |                        0 |                   0 |

A missing frame means another key superseded the revision before a matching callback.
**No input was lost.** All three campaigns passed the measured text, directed selection,
attribution, publication, convergence and recovery checks. In the final campaign:

- **Yjs failed uninterrupted feedback.** One local-only, one synchronized and four delayed
  inputs lacked a distinct callback. All six followed long retained history or a large
  preceding change. The other five starting conditions passed.
- **Automerge passed on the final hosted run.** Every key had a frame before the following
  deadline where one existed. That sample cannot establish reliable absence of the earlier
  pauses. The last two fixes concern recovery and copy preflight. Neither specifically
  targets the measured pre-keydown stalls.
- **Yjs usually published sooner.** Of 84 paired repetitions, median local publication was
  faster for Yjs in 82 and tied at 0.1 ms resolution in two. Incoming refresh favored Yjs in
  all 56 paired repetitions with delivery. The observed feedback medians varied in both
  directions. The missed revisions matter even with fast processing and good tails.

## Continuous typing

Use the [workload, clocks and audit](README.md#paired-browser-input) for all three campaigns.
Each ran 42 cells, one 27-key warmup and two 450-key repetitions per carrier in each cell.
That gives **37,800 measured local inputs per carrier per campaign**, including 29,400 edits,
and 2,800 ordinary receipts from a second writer. The input includes directed selection,
replacement, corrections and caret motion. The writer retains its identity through delivery.
The first key requires no separate preparation action. The two writers have opposite native ID
order on the second pass. Order and carrier alternation are coupled. The workload cannot isolate
a causal effect of registration order. The tests observe Chromium callbacks before paint.

| Campaign                                                                     | PR head                                    | Tested merge into `32ac391`                | Measured rows                           |
| ---------------------------------------------------------------------------- | ------------------------------------------ | ------------------------------------------ | --------------------------------------- |
| [Initial](https://github.com/benoit-gl/coedit/actions/runs/52888923188)      | `ec494f3d47b3066b50274173049e707e252c0775` | `f7d5ab8c4a4e74d4c3d1e80e05868dae05c5dc7a` | [Initial](evidence/unit11b/initial.csv) |
| [Replay reuse](https://github.com/benoit-gl/coedit/actions/runs/52892181445) | `16f854c91f26508b80dba32ca3135000d6b3ea6a` | `2cd848b7ca017201ef7d4e1124e39994f06750c0` | [Replay](evidence/unit11b/replay.csv)   |
| [Recheck](https://github.com/benoit-gl/coedit/actions/runs/52893661308)      | `92491eefd5fb7df9bd9ceb49df59e7744ec3a75b` | `77c3b4a47aec50c707e474116fcbe9d132d5add6` | [Final](evidence/unit11b/feedback.csv)  |

The [host and artifact inventory](evidence/unit11b/hosts.csv) identifies each job including the
SHA-256 of its Actions archive. All used Linux x64, four logical CPUs, Node 24.24.0, Chromium
156.0.8078.4 with a 1,000 × 640 viewport, Playwright 1.64.0, Vite 7.3.6, Fugue 3.0.0, lib0
0.2.117, ProseMirror model 1.25.12, state 1.4.4 and view 1.42.6. For each job the archive,
clean test merge, source hashes and installed Automerge JavaScript and Wasm hashes were checked
before reconstructing the summary and pairs from every journal. Raw journals are retained as
Actions artifacts for 90 days. Keep comparisons within a matched repetition on a single host.
A later run can land on another CPU. These observations cannot calibrate a desktop multiplier.

The comparison ends at `92491ee`. A [subsequent correction](UNIT11B_MECHANISMS.md#reopening-after-a-concurrent-paragraph-edit)
reconstructs shared erasures when reopening Yjs documents with routed paragraph history.
The measured fixtures contain no routed run. The correction affects cold index construction.
The recorded timings and source hashes apply to their named revisions. The separate regression
checks the affected continuation and does not establish timing for routed paragraphs.

### Interruptions and earlier evidence

- **The initial campaign failed uninterrupted feedback on both carriers.** After a 100,000-unit
  insertion and deletion, the delayed 60 ms Yjs trial lost the distinct frame for key 263
  (burst 16). Its dispatch began 0.22 ms after schedule. Keydown followed at 89.41 ms,
  publication at 95.31 and the next keydown at 95.61. A 103.8 ms gap separated callbacks.
  The delayed 80 ms Automerge trial lost the Backspace and forward Delete frames for keys
  174–175 (burst 34). Their keydowns arrived 152.21 and 81.21 ms after schedule across a
  190.1 ms callback gap. Publication took 8.5 and 1.8 ms after keydown. Each miss began
  before keydown. The next visible peer receipt started after the affected publications.
  No measurement identifies the cause of those gaps. Both queues drained. The other six
  conditions had no missed or late key frames. In the history job, one scheduled Yjs action
  took 72.61 ms to a matching frame at 80 ms cadence, including 66.51 ms before keydown.
- In addition, the first large Yjs warmup lost its first frame with a 65.1 ms publication.
  The warmup stays outside measured ranks. Even the measured **bounded** operation p99s
  were within 17 ms for both carriers. These ranks and the absence of measured 3×
  publication overruns do not erase the observed interruptions.
- **The replay campaign also failed on both paths.** After 1,020 edits, the two 60 ms
  local-only Yjs bursts missed key 272 in burst 4 and key 256 in burst 5. Their keydowns
  followed the schedule by 65.85 and 58.30 ms. The 60 ms local-only Automerge trial after
  the large change missed key 373 in burst 3, with 76.61 ms to keydown. All three inputs
  published within 7.2 ms of keydown. No incoming packet was necessary for these stalls.
  In both of the first two campaigns, all 84 paired median publication differences and
  all 56 paired median refresh differences favored Yjs. Visible feedback varied in both
  directions. One cannot infer smoothness from the processing medians.
- Earlier development probes were **unsuccessful on the shared host**. A short baseline
  sample on an in-progress tree (parent `309ceff` locally) missed 36 Yjs and 89 Automerge
  frames out of 1,080 inputs each, with one late Yjs receipt and one unobserved Automerge
  receipt. Two 45-input peer diagnostics missed three Yjs frames after long history and 18
  with many writers, including a missing peer observation in the latter. These shortened,
  contended development trials are excluded from the cloud rows. Keep the earlier
  [unit 10b trials](evidence/unit10b/README.md) and [desktop results](evidence/immutable-runs/guarded/desktop/README.md)
  scoped to their original implementations.

### Final paired observations

The final measured revision also guards cold access during recovery and keeps the editable revision
through copy refusal. It reads the existing Chromium long-animation-frame buffer after each
completed burst. Entries can overlap several operations or be absent. They cannot attribute
a pause to a library, the host scheduler or garbage collection by themselves.

All values below are milliseconds. Each absolute column shows **Yjs / Automerge**.
For each axis take the largest complete per-burst p99 for local feedback and publication,
and the largest observed incoming refresh. A burst missing a frame has no point p99 for
that interval. The last three columns give the range of paired medians across repetitions.
Subtract corresponding inputs **Yjs minus Automerge** before ranking. A negative difference
favors Yjs. A pair missing an observation has no complete median for that interval.
Use the [operation bounds](evidence/unit11b/operations.csv) for incomplete series.

| Axis     | Feedback p99 | Publication p99 | Refresh max | Feedback difference | Publication difference | Refresh difference |
| -------- | -----------: | --------------: | ----------: | ------------------: | ---------------------: | -----------------: |
| baseline |  16.6 / 16.6 |       2.2 / 2.6 |  5.3 / 14.9 |         -1.4 to 1.4 |           -0.4 to -0.3 |         -6.7 to -6 |
| history  |  16.7 / 16.7 |       3.4 / 4.8 |  6.7 / 29.2 |         -6.0 to 5.6 |           -1.0 to -0.3 |       -5.9 to -4.8 |
| blocks   |  16.7 / 16.8 |         5.5 / 3 |  8.8 / 18.5 |         -3.9 to 6.4 |           -0.4 to -0.3 |         -8 to -7.6 |
| single   |  16.6 / 16.6 |       2.6 / 3.1 |  7.9 / 19.1 |         -3.5 to 3.8 |           -0.4 to -0.3 |       -8.3 to -7.6 |
| many     |  16.6 / 16.6 |         3 / 3.8 | 11.2 / 23.1 |           -2 to 5.6 |              -0.6 to 0 |       -8.1 to -7.3 |
| small    |  16.6 / 16.6 |       2.5 / 2.6 |  8.6 / 18.7 |         -6.0 to 1.7 |           -0.4 to -0.2 |       -8.8 to -7.5 |
| large    |  16.8 / 16.9 |       3.1 / 7.6 |  6.8 / 20.4 |         -6.7 to 4.3 |           -0.5 to -0.3 |         -9 to -7.5 |

The [individual interruptions](evidence/unit11b/interruptions.csv) include the warmup miss and
all measured misses across campaigns. Times from issue through next keydown are relative to
each key's own schedule. A blank frame stays missing. A motion has no publication.
The final run's [operation ranks](evidence/unit11b/operations.csv) use 100 or 200 inputs per
operation, cadence, delivery mode, axis and carrier across two repetitions. The largest
p90 upper bounds were 16.1 and 16.2 ms and p99 upper bounds 17.4 and 17.2 ms respectively.
These meet the experimental 50 and 75 ms targets. The observed median callback interval
was about 16.7 ms. In all campaigns the driver intentionally waited until each deadline.
Every measured issue occurred after its scheduled instant. The queues below
count outstanding actions at the scheduled arrival times. All drained.

The first five rows give totals. The next four give queue peaks. Remaining rows give
observed maxima in milliseconds unless marked bytes. Each number summarizes one carrier
across jobs. Use the [paired rows](evidence/unit11b/feedback.csv) for same-host comparisons.
Missing frames contribute no elapsed time to the observed maxima. This explains why the
largest Yjs schedule-to-observed-frame value is below its worst dispatch delay.

| Final recheck                          |     Yjs | Automerge |
| -------------------------------------- | ------: | --------: |
| Superseded inputs without a frame      |       6 |         0 |
| Visible frames after the next deadline |       0 |         0 |
| Frames at or after the next keydown    |       0 |         0 |
| Peer changes without a distinct frame  |       0 |         0 |
| Receipts outside the input interval    |       0 |         0 |
| Scheduled, awaiting issue              |       1 |         1 |
| Scheduled, awaiting keydown            |       2 |         1 |
| Scheduled edits, awaiting publication  |       2 |         1 |
| Scheduled edits, awaiting storage      |       3 |         3 |
| First key schedule to keydown          |    2.07 |      2.75 |
| First keydown to publication           |     3.6 |       4.5 |
| First keydown to frame                 |    16.6 |      16.6 |
| First peer keydown to publication      |     4.8 |       3.1 |
| First peer receipt to frame            |    16.6 |      17.4 |
| Schedule to driver issue               |    9.22 |     11.28 |
| Schedule to keydown                    |   99.71 |     57.93 |
| Schedule to observed frame             |   45.43 |     58.33 |
| Keydown to publication                 |      14 |      14.8 |
| Keydown to observed frame              |    21.7 |      19.6 |
| Gap between animation callbacks        |   114.4 |        73 |
| Peer deadline to receipt               |    58.9 |      18.6 |
| Receipt to refresh                     |    11.2 |      29.2 |
| Receipt to observed frame              |    21.8 |      29.8 |
| Publication to storage                 |   202.7 |     151.9 |
| Drain after final scheduled key        |   64.24 |     64.44 |
| Initial local load and mount           |   936.0 |    1178.1 |
| Native journal bytes                   | 1853310 |   1929104 |
| Catch-up merge                         |   470.2 |   34729.6 |
| Journal recovery                       |  1428.1 |   47545.4 |
| Local encoding                         |    10.4 |      85.9 |
| Local encoded bytes                    | 6242303 |   1676199 |
| Local reopen after catch-up            | 24303.6 |   34285.7 |

The journal sums native updates. Catch-up times Yjs update application and Automerge
whole-document merge separately from preparation. It happens after the typing burst.
Open includes both load and mount. The 220 ms delivery delay is already in the peer deadline.
The slowest observed Automerge schedule-to-frame was 58.33 ms on an 80 ms local selection
after the large edit. In its 60 ms history trial a key took 57.33 ms including 51.53 ms
before keydown. Those delays leave little time even where the key received a frame.

### Experimental processing headroom

Scale only synchronous stages within their own cadence. The smallest remaining intervals
for **local publication** at 2× were 39.6 ms on Yjs and 30.4 on Automerge. At 3× they
were 29.4 and 15.6 ms respectively. Neither side exhausted a cadence at either factor on
local or separately prepared peer publication. Observed publication stayed under the 50 ms
calibration throughout the final run.

For **receipt to refresh**, Yjs had at least 42.8 ms spare at 2× and 34.2 at 3×. Automerge
had at least 1.6 ms spare at 2×. At 3×, three of its 2,800 receipts would use at least
one 60 ms interval. They were the history, many-writer and large-change cases at 87.6,
69.3 and 61.2 ms respectively. Two exceedances also appear in admission subintervals.
Do not add overlapping stages. The maximum observed receipt-to-frame time was 29.8 ms.
No factor applies to dispatch delay, waiting for a frame, storage, network or drain.
Actual interruptions remain decisive even when scaling shows spare processing time.

### Where the six interruptions occurred

After 1,020 prior edits, Yjs missed three distinct frames at 60 ms. These were Backspace
in synchronized burst 12 and Delete and retyping in delayed bursts 16 and 17. The measured
keydown delays were 57.71, 56.10 and 52.32 ms respectively. Each action updated the DOM
but was superseded before its callback. The corresponding long animation frames lasted
82.0, 86.2 and 76.5 ms. Chromium reported one timed event listener of 5.0, 8.2 and 9.0 ms
respectively. Rendering began after the next scheduled key. No peer refresh overlapped
the period from the affected deadline to publication in these three cases. This narrows
the interval without identifying the cause.

In history bursts 23 and 24 the fastest clock calibration round trips were 5.22 and 4.08 ms.
That left some schedule-to-keydown estimates below zero, down to −1.73 and −1.22 ms. Preserve
these estimates and treat the corresponding small cross-clock differences as inconclusive.
The three misses above occur in different bursts, each with calibration below 0.6 ms.
Keydown, publication, DOM and frame observations use the same page clock.

The other three Yjs misses followed insertion and deletion of 100,000 UTF-16 units with
the original visible text restored. They were caret motion in the 60 ms local burst 5,
then Delete and caret motion in the 80 ms delayed bursts 33 and 36. The driver issued all
three within 0.52 ms of schedule. The keys reached the page at 80.58, 99.71 and 90.40 ms.
Chromium reported overlapping long animation frames of 94.5, 113.0 and 114.5 ms respectively.
In each case a subsequent input arrived before a callback could show the earlier revision.

### Separate development diagnostics

A local trace used the final measured source, Chromium 156.0.8078.4 and the shared Linux host from the
[lifecycle record](UNIT11B_MECHANISMS.md#lifecycle-and-admission). A diagnostic copy of the driver
kept two cells at 60 ms, with the same warmup and two 450-key repetitions. Chromium tracing was
active only for the measured sequences. The [trace counts](evidence/unit11b/trace.csv) give
misses and observed late frames separately. Both carriers failed on this host. After 1,020 edits,
42 Yjs and 24 Automerge inputs lacked frames during local typing. After the large change with
delayed delivery, 93 Yjs and 71 Automerge inputs lacked frames.

To check one possible contributor, align renderer trace events to the page clock with a
User Timing mark before dispatch. For each missed frame check whether a renderer-main-thread GC event
lasting at least 1 ms overlaps the interval from the scheduled input to the next keydown.
The last two count columns report any positive overlap and overlap exceeding 30 ms respectively.
Only 14 of the 230 missing inputs had any such recorded overlap. In one large Yjs burst the
longest GC event took 311.7 ms. Nested trace intervals and adjacent missed keys can overlap.
These diagnostics capture possible contributors on one different, instrumented host.
They neither establish nor exclude a GC or scheduling cause for individual Actions stalls.

## What remains before Gate B

The mandatory test is [continuous local feedback](../../../docs/MVP_VERIFICATION_PLAN.md#66-performance-qualification).
Preserving every edit and draining pending work are necessary. Neither compensates for
an interruption. The bounded processing scenarios do not establish the origin of a stall.
The current data do not support a claim that one storage library caused all of them.

- **Functional evidence is available** for the exercised [carrier mechanisms](UNIT11B_MECHANISMS.md),
  Fugue placement, the greatest maximal actor/effect identity as winner, older-generation
  edits retained on their source, event-backed attribution, exact supported strings, payload
  staging and private clipboard checks. The [original comparison](UNIT11_RESULTS.md) retains
  earlier failures, unsupported alternatives and [dependency review](UNIT11_RESULTS.md#dependency-and-integration-review).
  No dependency or license changed for these probes.
- **Keep the carrier decision open.** The [selection rule](../../../docs/MVP_VERIFICATION_PLAN.md#67-structural-carrier-qualification)
  favors incremental Yjs once qualified. Automerge stores the measured long histories more
  compactly. It still shares the semantic machinery. No demonstrated simplification offsets
  its integration risk under that rule. A lower miss count alone cannot settle selection.
- **Return to planning.** A useful next control would interleave the same scheduled keys on
  a minimal editor and on the mounted adapters in the same job for the two affected histories.
  Correlate renderer scheduling, garbage collection, dispatch and publication on the affected
  machine. Distinguish delays shared with the control from work attributable to the document
  path before proposing a scheduling change. Preserve the no-preparation first edit and the
  existing evidence. No speculative buffering, policy change, product limit or production
  carrier is introduced here.
