# Step 3 unit 11b integrated carrier qualification

**Return to planning before Gate B.** The [functional checks and lifecycle probes](UNIT11B_MECHANISMS.md)
passed on both command-byte layouts. The [mandatory continuous feedback test](../../../docs/MVP_VERIFICATION_PLAN.md#66-performance-qualification)
still blocks the preferred incremental Yjs path. Automerge also showed interruptions across
campaigns and has yet to demonstrate the required reduction in custom machinery.
No carrier, allocator, guard or permanent policy is selected.

The subsequent [four-editor comparison](FOUR_WAY_RESULTS.md) recorded a local Automerge
interruption and long animation frames on both integrated paths. Neither the native textarea
nor the bare ProseMirror control showed these symptoms in that job. The eight campaigns below
retain their original evidence and scope.

| Hosted campaign     | Inputs per carrier | Yjs missing frames | Automerge missing frames | Missing peer frames |
| ------------------- | -----------------: | -----------------: | -----------------------: | ------------------: |
| Initial             |             37,800 |                  1 |                        2 |                   0 |
| Replay reuse        |             37,800 |                  2 |                        1 |                   0 |
| Third campaign      |             37,800 |                  6 |                        0 |                   0 |
| Paragraph routing   |             37,800 |                  4 |                        5 |                   0 |
| Mounted attribution |             37,800 |                  5 |                        1 |                   0 |
| Clipboard fallback  |             37,800 |                  6 |                        0 |                   0 |
| Capture delivery    |             37,800 |                  1 |                        1 |                   0 |
| Full dispatch       |             37,800 |                  3 |                        1 |                   0 |

A missing frame means another key superseded the revision before a matching callback.
**No input was lost.** All eight campaigns passed their measured text, directed selection,
carrier attribution, publication, convergence and recovery checks. The last four also verified
the attribution indexes inside both mounted editors before catch-up. The
[final campaign](#full-dispatch-and-follow-up-runs) measured local processing through the view update.

**Both carriers interrupted feedback in the final campaign.** Yjs published sooner in 83 of 84
matched repetitions and refreshed sooner in all 56 incoming pairs by median difference.
That advantage narrowed for visible feedback. Of 80 complete frame pairs, Yjs was faster in 42,
Automerge in 35 and three tied. Four pairs had a missing frame. The largest operation-level
p99 upper bounds were 16.8 ms on Yjs and 16.9 ms on Automerge. Those percentiles alone miss
the interruptions.

## Continuous typing

Use the [workload, clocks and audit](README.md#paired-browser-input) for all eight campaigns.
Each ran 42 cells, one 27-key warmup and two 450-key repetitions per carrier in each cell.
That gives **37,800 measured local inputs per carrier per campaign**, including 29,400 edits,
and 2,800 ordinary receipts from a second writer. The input includes directed selection,
replacement, corrections and caret motion. The writer retains its identity through delivery.
The first key requires no separate preparation action. The two writers have opposite native ID
order on the second pass. Order and carrier alternation are coupled. The workload cannot isolate
a causal effect of registration order. The tests observe Chromium callbacks before paint.

| Campaign                                                                            | PR head                                    | Tested merge into `32ac391`                | Measured rows                             |
| ----------------------------------------------------------------------------------- | ------------------------------------------ | ------------------------------------------ | ----------------------------------------- |
| [Initial](https://github.com/benoit-gl/coedit/actions/runs/52888923188)             | `ec494f3d47b3066b50274173049e707e252c0775` | `f7d5ab8c4a4e74d4c3d1e80e05868dae05c5dc7a` | [Initial](evidence/unit11b/initial.csv)   |
| [Replay reuse](https://github.com/benoit-gl/coedit/actions/runs/52892181445)        | `16f854c91f26508b80dba32ca3135000d6b3ea6a` | `2cd848b7ca017201ef7d4e1124e39994f06750c0` | [Replay](evidence/unit11b/replay.csv)     |
| [Recheck](https://github.com/benoit-gl/coedit/actions/runs/52893661308)             | `92491eefd5fb7df9bd9ceb49df59e7744ec3a75b` | `77c3b4a47aec50c707e474116fcbe9d132d5add6` | [Third](evidence/unit11b/feedback.csv)    |
| [Paragraph routing](https://github.com/benoit-gl/coedit/actions/runs/52900286735)   | `5dc9b02e52d5b3ff65d98418c289d303c81ada2e` | `183cf281b12d7fb544415ffcde21e9bcb5718d7e` | [Routing](evidence/unit11b/routing.csv)   |
| [Mounted attribution](https://github.com/benoit-gl/coedit/actions/runs/52901191540) | `d6094dd32da7de6f1f8db2a6011f61e13c923d80` | `4596c0de763d4f904d4df461a5218aec5e175886` | [Mounted](evidence/unit11b/mounted.csv)   |
| [Clipboard fallback](https://github.com/benoit-gl/coedit/actions/runs/52906213953)  | `7b4fb1a101068497b9d92b4459e1444ffe778165` | `2873682cb8b19f2c25c42917132cdde403c454a7` | [Fallback](evidence/unit11b/fallback.csv) |
| [Capture delivery](https://github.com/benoit-gl/coedit/actions/runs/52906626462)    | `ed709d2050ea3a322b637ad03a92f6621ef70f75` | `6ffebafbbae9c0e25dfda5dd25ee605baada9f98` | [Capture](evidence/unit11b/capture.csv)   |
| [Full dispatch](https://github.com/benoit-gl/coedit/actions/runs/52907347059)       | `621a733c4b17a2d174440079cdae7089fd6ce09d` | `9c5562347572f3cb17f4fd7da9840d6e33263094` | [Dispatch](evidence/unit11b/dispatch.csv) |

The [host and artifact inventory](evidence/unit11b/hosts.csv) identifies each job including the
SHA-256 of its Actions archive. All used Linux x64, four logical CPUs, Node 24.24.0, Chromium
156.0.8078.4 with a 1,000 × 640 viewport, Playwright 1.64.0, Vite 7.3.6, Fugue 3.0.0, lib0
0.2.117, ProseMirror model 1.25.12, state 1.4.4 and view 1.42.6. For each job the archive,
clean test merge, source hashes and installed Automerge JavaScript and Wasm hashes were checked
before reconstructing the summary and pairs from every journal. Raw journals are retained as
Actions artifacts for 90 days. Keep comparisons within a matched repetition on a single host.
A later run can land on another CPU. These observations cannot calibrate a desktop multiplier.

### Full dispatch and follow-up runs

The sixth campaign included the [private span fallback](UNIT11B_MECHANISMS.md#common-evidence).
The seventh included delivery of a [retained Yjs observation](../immutableRuns/commandRecovery.test.ts)
before an ordinary edit. These changes affect gestures outside the typing tape.
The eighth added [six local intervals](README.md#paired-browser-input) for all 29,400 measured
edits per carrier. The separate [mounted checks](UNIT11B_MECHANISMS.md#mounted-attribution-and-replay)
exercise composition and cut under both media types.

All four final interruptions occurred at a 60 ms cadence. Each overlapped a Chromium long animation
frame. The [individual observations](evidence/unit11b/interruptions.csv) include driver issue,
keydown, publication, DOM mutation and the next keydown. Below, times are in ms relative to
the scheduled input. Dispatch end includes the synchronous update of the mounted view.

| Carrier   | Starting condition | Delivery | Burst and key | Operation | Issue | Keydown | Publication | Dispatch end | Next keydown |
| --------- | ------------------ | -------- | ------------- | --------- | ----: | ------: | ----------: | -----------: | -----------: |
| Yjs       | 1,020 edits        | Delayed  | 16 / 103      | Delete    |  0.86 |   34.80 |       61.40 |        61.70 |        61.80 |
| Yjs       | 1,020 edits        | Delayed  | 17 / 102      | Backspace |  0.51 |   53.42 |       63.52 |        63.92 |        63.92 |
| Yjs       | 100,000 units      | Local    | 4 / 379       | Type      |  0.25 |   63.23 |       71.93 |        72.13 |        72.33 |
| Automerge | One unit           | Local    | 6 / 129       | Backspace |  0.81 |   59.27 |       71.47 |        71.97 |        72.37 |

On the first row the 26.9 ms from keydown through the view update included 25.8 ms inside
editor publication. The view update took 0.3 ms. The next receipt began at 63.4 ms, after
the next keydown. On the last row almost a full interval elapsed before the page received
Backspace. Even a small prior edit and local-only typing can show this problem.
The clocks locate the delays without identifying their cause. Equal timestamps can reflect
the resolution of the page clock.

The [processing scenarios](evidence/unit11b/processing.csv) leave the following minimum spare time
in ms across the final repetitions. Negative values indicate an overrun at the given factor.
Evaluate each stage against the cadence of its own repetition.

| Interval                    | Yjs 2× | Yjs 3× | Automerge 2× | Automerge 3× |
| --------------------------- | -----: | -----: | -----------: | -----------: |
| Keydown to publication      |    6.8 |  -19.8 |         35.6 |         23.4 |
| Keydown through view update |    6.2 |  -20.7 |         34.6 |         21.9 |
| Receipt to refresh          |   39.8 |   23.9 |         11.2 |        -13.2 |

At 2× every measured processing stage fit within one interval. At 3× the Yjs Delete above
exceeded its interval on four overlapping measures of the same edit. Two Automerge receipts
also exceeded a 60 ms interval at 3×, one with the baseline document and one with 64 unrelated
Blocks. The observed feedback interruptions stand independently of either scenario.
All 2,800 incoming edits per carrier had a distinct callback during the final measurement.
The largest scheduled-delivery-to-frame times were 46.1 ms on Yjs and 32.3 ms on Automerge.

The sixth run missed four Yjs revisions after long history and two after the large change.
A separate local Backspace received a callback 0.39 ms after its next scheduled deadline,
before the next keydown. For delayed Yjs forward Delete after long history, two of 100 callbacks
were missing. That leaves the p99 upper bound open. The seventh run missed one revision on
each carrier after the large change. At 3× the sixth run exhausted one local Yjs publication
interval and three incoming Automerge refresh intervals. The seventh exhausted three Automerge
refresh intervals at 3×. Neither run exhausted a processing interval at 2×.

In the final campaign the fastest calibration round trip for Yjs history burst 24 was 5.327 ms.
For 448 keys the estimated keydown lag was negative, down to −1.81 ms. Keep that signed error.
No measured key in the sixth or seventh campaign had negative lag. In all four affected final
bursts the fastest round trip was below 0.6 ms. The missing-frame counts use page time alone.

### Mounted attribution and routing rechecks

The fourth run followed [paragraph delivery corrections](UNIT11B_MECHANISMS.md#reopening-after-a-concurrent-paragraph-edit).
The fifth also handled a still-live source paragraph, staged multi-target and retained-copy
updates on Yjs and checked [mounted attribution and replay](UNIT11B_MECHANISMS.md#mounted-attribution-and-replay).
The first four runs attributed inserts to the correct event on the carrier and to the writer
in the editor's private index. Preserve their timings as observations of those revisions.
From the fifth run the fixture supplies the event before local staging, checks it at publication and reads both
editor indexes before refresh. The timed single-target input contains no routed run, multi-target
batch or clipboard gesture. Those cases have separate regression coverage.

The table reports **Yjs minus Automerge** in ms. Take differences on corresponding observations
before computing the median for each matched repetition. Negative favors Yjs. A missing sample
excludes the pair from that interval's complete medians. A tie uses 0.1 ms precision.

| Campaign | Interval                 | Complete pairs | Faster Yjs | Tie | Faster Automerge | Median difference range |
| -------- | ------------------------ | -------------: | ---------: | --: | ---------------: | ----------------------: |
| routing  | keydownToPublication     |             84 |         82 |   0 |                2 |             -0.6 to 0.3 |
| routing  | receiptToRefresh         |             56 |         56 |   0 |                0 |            -9.4 to -4.2 |
| routing  | keydownToFrame           |             77 |         44 |   0 |               33 |             -6.9 to 6.5 |
| mounted  | keydownToPublication     |             84 |         83 |   0 |                1 |             -0.6 to 0.1 |
| mounted  | receiptToRefresh         |             56 |         56 |   0 |                0 |            -9.1 to -4.1 |
| mounted  | keydownToFrame           |             79 |         46 |   2 |               31 |             -7.1 to 5.6 |
| fallback | keydownToPublication     |             84 |         83 |   1 |                0 |               -0.8 to 0 |
| fallback | receiptToRefresh         |             56 |         56 |   0 |                0 |            -8.8 to -4.8 |
| fallback | keydownToFrame           |             78 |         42 |   2 |               34 |             -7.6 to 5.8 |
| capture  | keydownToPublication     |             84 |         84 |   0 |                0 |            -0.6 to -0.2 |
| capture  | receiptToRefresh         |             56 |         56 |   0 |                0 |            -9.1 to -5.8 |
| capture  | keydownToFrame           |             82 |         41 |   1 |               40 |               -7.2 to 6 |
| dispatch | keydownToPublication     |             84 |         83 |   1 |                0 |             -0.7 to 0.0 |
| dispatch | receiptToRefresh         |             56 |         56 |   0 |                0 |              -9 to -4.4 |
| dispatch | keydownToFrame           |             80 |         42 |   3 |               35 |             -7.2 to 6.1 |
| dispatch | localPrepare             |             84 |          0 |  84 |                0 |                  0 to 0 |
| dispatch | editorPublication        |             84 |         84 |   0 |                0 |            -0.6 to -0.2 |
| dispatch | viewUpdate               |             84 |          0 |  84 |                0 |                  0 to 0 |
| dispatch | editorDispatch           |             84 |         84 |   0 |                0 |            -0.6 to -0.2 |
| dispatch | publicationToDispatchEnd |             84 |         78 |   6 |                0 |               -0.1 to 0 |
| dispatch | keydownToDispatchEnd     |             84 |         83 |   1 |                0 |               -0.8 to 0 |

Values below are milliseconds. The first two columns after the carrier give the largest
[operation-level upper bounds](evidence/unit11b/operations.csv) for keydown to frame.
The remaining columns give observed maxima. An observed frame maximum excludes missing frames.

| Campaign | Carrier   |  p90 |  p99 | Scheduled to keydown | Keydown to publication | Keydown to frame | Receipt to refresh | Receipt to frame | Publication to storage |
| -------- | --------- | ---: | ---: | -------------------: | ---------------------: | ---------------: | -----------------: | ---------------: | ---------------------: |
| routing  | yjs       | 16.4 | 17.6 |               143.13 |                   17.5 |             18.1 |               10.3 |             20.9 |                  190.4 |
| routing  | automerge | 16.2 | 16.9 |               116.87 |                   13.2 |             22.7 |               24.1 |             28.6 |                  143.8 |
| mounted  | yjs       | 16.2 | 16.8 |               118.66 |                     12 |             20.2 |               15.4 |             57.8 |                  232.4 |
| mounted  | automerge | 16.3 | 16.8 |                89.01 |                   12.4 |             18.9 |                 23 |             34.9 |                  168.9 |
| fallback | yjs       | 16.1 | open |                91.32 |                   24.6 |             19.7 |                9.7 |             22.6 |                  210.9 |
| fallback | automerge | 16.3 | 16.9 |                59.98 |                   12.2 |             21.4 |               24.6 |             46.1 |                    143 |
| capture  | yjs       | 16.2 | 17.6 |                58.42 |                   10.7 |             21.3 |                9.2 |             21.8 |                  188.5 |
| capture  | automerge | 16.3 |   17 |                75.37 |                   11.2 |             18.5 |                 26 |             51.4 |                  145.4 |
| dispatch | yjs       | 16.2 | 16.8 |                73.23 |                   26.6 |             19.4 |               18.7 |               46 |                    196 |
| dispatch | automerge | 16.1 | 16.9 |                59.27 |                   12.2 |             17.2 |               26.2 |             28.6 |                  147.2 |

Queue peaks count pending issue, dispatch, publication and storage in that order at scheduled
arrival times. All drained. Drain starts at the last scheduled key. Catch-up and recovery
happen after typing. These are maxima in ms across jobs for each carrier.

| Campaign | Carrier   | Queue peaks | Drain | Callback gap | Catch-up merge | Journal recovery |
| -------- | --------- | ----------: | ----: | -----------: | -------------: | ---------------: |
| routing  | yjs       |     1/2/2/3 | 69.58 |        160.9 |          488.3 |           1352.9 |
| routing  | automerge |     1/2/2/3 | 64.64 |        142.3 |        18624.4 |          26933.7 |
| mounted  | yjs       |     1/2/2/3 | 63.57 |        144.1 |          488.4 |           1269.1 |
| mounted  | automerge |     1/2/1/3 | 63.86 |         98.7 |        28266.0 |          38823.5 |
| fallback | yjs       |     1/2/2/3 | 64.06 |        142.9 |          499.3 |           1431.8 |
| fallback | automerge |     1/1/1/3 | 64.72 |         91.8 |        32828.6 |          46856.1 |
| capture  | yjs       |     1/1/1/3 | 64.07 |         98.3 |          455.7 |           1011.1 |
| capture  | automerge |     1/2/2/3 |  75.8 |           93 |        24814.4 |          35940.7 |
| dispatch | yjs       |     1/2/2/4 | 68.14 |        100.6 |          473.1 |           1395.6 |
| dispatch | automerge |     1/1/2/3 | 64.48 |        110.9 |        28530.6 |          39098.5 |

The [processing scenarios](evidence/unit11b/processing.csv) record observed maxima, minimum
spare time in the input interval and counts at or above that interval for both factors across
all eight campaigns. Synchronous stage boundaries overlap. Never add their costs or scale time
spent waiting on browser dispatch, frames, transport or storage.

In the mounted run, neither carrier exhausted an interval at 2× or 3× on any recorded
processing stage. Yjs retained at least 36.4 ms and 24.6 ms for local publication and
43.6 ms and 33.8 ms for incoming refresh, respectively. Automerge retained 38.4 ms and
27.6 ms locally and 21.8 ms and **2.7 ms** for refresh. In the routing run one Automerge
refresh after long history would have exceeded a 60 ms interval by 2.4 ms at 3×.

#### Peer visibility

All 2,800 measured receipts per carrier in each campaign arrived during local typing
and had a distinct frame callback. The [overlap check](unit10Tape.mjs) counts receipts
outside the burst as late. It sets no peer deadline. The scheduled delivery time includes
the configured 220 ms delay where applicable. Intervals below are observed maxima in ms.
Use the [individual records](evidence/unit11b/peer-maxima.csv) for the zero-based index
in each journal's `remote` array. The maxima can occur on different edits.

| Campaign | Carrier   | Scheduled delivery to receipt | Receipt to frame | Scheduled delivery to frame |
| -------- | --------- | ----------------------------: | ---------------: | --------------------------: |
| Routing  | Yjs       |                         148.9 |             20.9 |                       160.8 |
| Routing  | Automerge |                          21.7 |             28.6 |                        38.0 |
| Mounted  | Yjs       |                          73.5 |             57.8 |                        81.2 |
| Mounted  | Automerge |                          57.5 |             34.9 |                        71.9 |
| Fallback | Yjs       |                          37.5 |             22.6 |                        41.2 |
| Fallback | Automerge |                          16.6 |             46.1 |                        47.5 |
| Capture  | Yjs       |                          62.3 |             21.8 |                        68.0 |
| Capture  | Automerge |                          16.9 |             51.4 |                        57.6 |
| Dispatch | Yjs       |                          21.0 |             46.0 |                        46.1 |
| Dispatch | Automerge |                          17.0 |             28.6 |                        32.3 |

For example, after the large prior change on mounted Yjs, one packet reached the
receiver 72.6 ms after its scheduled delivery. Refresh and the following callback
took another 8.6 ms. With long history a packet waited 73.5 ms before receipt and
took 3.4 ms to reach the frame. Both arrival delay and local processing affect what
the user sees.

#### Local interruptions and clock alignment

The peer intervals above use the page clock. Scheduled keyboard input uses a
[driver-to-page clock estimate](README.md#paired-browser-input). In the fourth
campaign the fastest calibration round trip in Yjs history burst 24 took 5.386 ms.
For 420 of its 450 actions the estimated keydown preceded the scheduled time by
up to 1.60 ms. Retain these signed estimates as alignment error. No other measured
burst in the fourth or fifth campaign had negative keydown lag. The fifth campaign's
fastest round trips ranged from 0.204 to 0.707 ms across bursts. Keydown to
publication, frame callbacks and the count of superseded revisions use page times
directly.

In the routing run each carrier missed one frame after 1,020 edits. After the large prior edit,
Yjs missed three and Automerge four. All nine actions reached keydown 49.98 to 143.13 ms
after their scheduled times. The driver issued them within 2.91 ms of schedule. The
[interruption record](evidence/unit11b/interruptions.csv) preserves the individual events.

In the mounted run the driver issued all six affected actions within 2.2 ms of schedule.
Each overlapped a long animation frame. No observed local callback missed its next
deadline, but the following key superseded six actions before they had a distinct callback.
The attribution and transport fixes do not establish a cause for these pauses.

- At 60 ms after 1,020 edits, synchronized Yjs key 118 reached keydown 60.55 ms after
  schedule. It published 11.8 ms later. The next key arrived 0.1 ms after the DOM update.
- After the large change, synchronized Yjs missed a deletion and subsequent selection
  across one long frame at 60 ms. It also missed a selection replacement during delayed
  delivery at 60 ms and a caret move with synchronized delivery at 80 ms. Keydown lag
  ranged from 57.30 to 118.66 ms. The deletion and replacement published within 7.7 ms
  of keydown.
- Automerge missed a local-only caret move at 60 ms after the large change. Keydown
  came 89.01 ms after schedule. That action had no carrier write or incoming packet.
  It is direct evidence that a missed revision need not involve a slow edit publication.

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

### Third campaign observations

- **Yjs failed uninterrupted feedback.** One local-only, one synchronized and four delayed
  inputs lacked a distinct callback. All six followed long retained history or a large
  preceding change. The other five starting conditions passed.
- **Automerge passed on the third hosted run.** Every key had a frame before the following
  deadline where one existed. That sample cannot establish reliable absence of the earlier
  pauses. The fixes preceding this run concern recovery and copy preflight. Neither specifically
  targets the measured pre-keydown stalls.
- **Yjs usually published sooner.** Of 84 paired repetitions, median local publication was
  faster for Yjs in 82 and tied at 0.1 ms resolution in two. Incoming refresh favored Yjs in
  all 56 paired repetitions with delivery. The observed feedback medians varied in both
  directions. The missed revisions matter even with fast processing and good tails.

The third measured revision also guards cold access during recovery and keeps the editable revision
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

The [individual interruptions](evidence/unit11b/interruptions.csv) include warmup and
measured misses and observed callbacks after the next scheduled input.
Times from issue through next keydown are relative to
each key's own schedule. A blank frame stays missing. A motion has no publication.
The third run's [operation ranks](evidence/unit11b/operations.csv) use 100 or 200 inputs per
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

| Third campaign                         |     Yjs | Automerge |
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
calibration throughout the third run.

For **receipt to refresh**, Yjs had at least 42.8 ms spare at 2× and 34.2 at 3×. Automerge
had at least 1.6 ms spare at 2×. At 3×, three of its 2,800 receipts would use at least
one 60 ms interval. They were the history, many-writer and large-change cases at 87.6,
69.3 and 61.2 ms respectively. Two exceedances also appear in admission subintervals.
Do not add overlapping stages. The maximum observed receipt-to-frame time was 29.8 ms.
No factor applies to dispatch delay, waiting for a frame, storage, network or drain.
Actual interruptions remain decisive even when scaling shows spare processing time.

### Where the third campaign lost six frames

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

A local trace used the third measured source, Chromium 156.0.8078.4 and the shared Linux host from the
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
- **Return to planning.** The [matched controls](FOUR_WAY_RESULTS.md) narrow the next investigation
  to integrated pages after long history or a large change.
  Correlate renderer scheduling, garbage collection, dispatch and publication on the affected
  machine. Distinguish delays shared with the control from work attributable to the document
  path before proposing a scheduling change. Preserve the no-preparation first edit and the
  existing evidence. No speculative buffering, policy change, product limit or production
  carrier is introduced here.
