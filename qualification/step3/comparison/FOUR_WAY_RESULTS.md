# Unit 11b four-editor comparison

**One local revision missed its frame.** It was an Automerge insertion during local-only typing
after inserting and removing 100,000 UTF-16 units. The textarea, bare ProseMirror and Yjs had
a distinct callback for every measured key. No input was lost. All four preserved the text and
directed selections. Both integrated paths also passed the attribution, convergence, storage,
reopen and replay checks.

**Long pauses were confined to the integrated pages in this run.** Chromium recorded five long
animation frames on Yjs and four on Automerge. Neither control had one. Seven occurred during
local-only typing. The largest gaps included substantial time before the key reached the page.
The results narrow the investigation to work or scheduling associated with the integrated
pages. They cannot identify a library, garbage collection, storage or the host as the cause.

## Matched input

The [single job](https://github.com/benoit-gl/coedit/actions/runs/53031741498)
ran all four paths sequentially on one runner. The [method](README.md#four-editor-comparison)
covers 1,020 earlier edits and two matched insert/delete histories with a preceding insertion of
one or 100,000 units. The controls have the same restored visible text without the retained
history. Each condition ran at 60 and 80 ms per input, with local, synchronized and delayed
delivery. Each editor had 18 warmups of 27 inputs and 36 measured repetitions of 450 inputs.
That is **16,200 measured inputs per editor**, including 12,600 edits. Each received 1,200
suffix changes during typing. The controls simulated these changes locally. Every suffix
change had a matching callback. No warmup missed a local or incoming frame.

A matching animation callback is a pre-paint observation. A missing frame means a later key
superseded the revision before that observation. The table uses milliseconds. The p90 and p99
columns give the largest upper bound for keydown to frame across [operation groups](evidence/unit11b/four-way/operations.csv).
Each group contains 100 or 200 scheduled inputs across two repetitions, retaining missing observations
in the denominator. Maxima use only observed intervals. They can come from different actions.

| Editor                | Missing |  p90 |  p99 | Max schedule to keydown | Max keydown to frame | Max schedule to frame | Max callback gap |
| --------------------- | ------: | ---: | ---: | ----------------------: | -------------------: | --------------------: | ---------------: |
| Textarea              |       0 | 16.1 | 16.8 |                   14.17 |                 23.6 |                 25.74 |             27.4 |
| Bare ProseMirror      |       0 | 16.1 | 16.9 |                   18.10 |                 22.0 |                 30.10 |             23.5 |
| Coedit with Yjs       |       0 | 16.3 | 16.8 |                   41.02 |                 19.1 |                 52.42 |            122.3 |
| Coedit with Automerge |       1 | 16.0 | 16.8 |                  54.715 |                 17.9 |                 57.19 |            103.3 |

The median callback frequency was about 59.9 Hz. Every observed local frame preceded the
next scheduled input where one existed. All 144 measured first keys required no preparation
action and reached a callback within 18 ms of schedule. The driver waits until each deadline
to issue the key. The largest issue delays were 13.14, 17.22, 12.15 and 7.78 ms in table order.
Clock calibration used the fastest of nine round trips, ranging from 0.398 to 0.777 ms
across measured bursts. Small cross-clock differences are uncertain. The missing-frame
observation and intervals between page events use the page clock directly.

### Where the missed key went

In [burst 30, key 244](evidence/unit11b/four-way/stalls.csv), the driver issued `x` 0.39 ms
after schedule. Keydown occurred at 54.715 ms. Publication completed at 65.315 ms and the view
update at 65.715 ms. The next key was scheduled at 60 ms and reached the page at 65.915 ms.
The first character had already been recorded when the second arrived. The callback showed
both. The 103.3 ms callback gap overlapped a 103.1 ms Chromium long animation frame.

For that same key, the first pass reached matching callbacks at 7.95 ms on textarea,
8.65 ms on bare ProseMirror and 8.58 ms on Yjs. Automerge reached its callback at 11.39 ms
in the reverse-order repetition. The controls were interleaved, so none samples the identical
instant on the machine.

### Long frames with and without a missed key

These are all buffered Chromium long animation frames overlapping measured input. Times are
in ms. Keys are one-based and include actions scheduled or received in the callback gap.
The last column runs from the key's schedule to the matching callback. A dash means there was
no such key in the gap. No incoming receipt began in any of these gaps.

| Burst | Editor    | History     | Delivery     | Cadence | Callback gap | Long frame | Key      | Schedule to frame |
| ----: | --------- | ----------- | ------------ | ------: | -----------: | ---------: | -------- | ----------------- |
|     7 | Automerge | 1,020 edits | Local        |      60 |         50.4 |       50.1 | —        | —                 |
|     9 | Yjs       | 1,020 edits | Local        |      60 |         75.4 |       75.4 | 109      | 52.42             |
|    29 | Yjs       | Large       | Local        |      60 |         55.0 |       55.0 | 206      | 26.88             |
|    30 | Automerge | Large       | Local        |      60 |        103.3 |      103.1 | 244, 245 | Missing, 9.915    |
|    36 | Yjs       | Large       | Local        |      60 |         62.4 |       62.2 | 387      | 19.19             |
|   117 | Automerge | 1,020 edits | Local        |      80 |         56.5 |       56.4 | 275      | 1.81              |
|   144 | Automerge | Large       | Local        |      80 |         62.9 |       62.9 | 184      | 57.19             |
|   153 | Yjs       | 1,020 edits | Synchronized |      80 |         79.0 |       78.2 | 116      | 11.40             |
|   173 | Yjs       | Large       | Synchronized |      80 |        122.3 |      122.0 | 143      | 45.78             |

In burst 173 the key was due 76.52 ms into the callback gap. It reached the page 37.68 ms
after its deadline and a matching callback followed 8.1 ms later. This left 34.22 ms until
the next key was due. A long gap and a missing revision answer different questions.
Buffered events can omit work. The frame record does not measure physical display timing.

## Differences within the same job

The [absolute rows](evidence/unit11b/four-way/absolute.csv) and
[paired differences](evidence/unit11b/four-way/differences.csv) identify the journals.
Each row below summarizes a distribution of paired medians in ms. Subtract matching inputs
within each repetition, then take the nearest-rank median. The range gives the smallest and
largest such median. Negative favors the left editor. A missing frame excludes the repetition
from the complete frame medians. Receipt comparisons use the 24 repetitions with delivery.

| Left minus right            | Complete local pairs | Keydown to frame | Receipt to refresh | Receipt to frame |
| --------------------------- | -------------------: | ---------------: | -----------------: | ---------------: |
| ProseMirror minus textarea  |                   36 |      -6.6 to 5.8 |         0.1 to 0.3 |      -5.2 to 6.7 |
| Yjs minus textarea          |                   36 |      -7.2 to 6.2 |         2.9 to 3.7 |      -5.8 to 8.3 |
| Yjs minus ProseMirror       |                   36 |      -7.4 to 7.3 |         2.7 to 3.5 |      -5.2 to 7.8 |
| Automerge minus textarea    |                   35 |      -6.3 to 7.6 |        9.9 to 11.6 |      -0.3 to 8.2 |
| Automerge minus ProseMirror |                   35 |      -6.4 to 7.2 |        9.8 to 11.6 |      -0.2 to 8.7 |
| Automerge minus Yjs         |                   35 |      -6.4 to 5.4 |         6.6 to 8.2 |      -0.1 to 3.9 |

The local callback differences changed sign for every pairing. Callback phase relative to
scheduled input can affect them. **Yjs consistently published sooner than Automerge.**
Taking Yjs minus Automerge on 350 matched edits per repetition,
median keydown-to-publication differences ranged from −0.5 to −0.2 ms and median keydown
through view update differences from −0.6 to −0.3 ms. Both favored Yjs in all 36 repetitions.
The 24 paired receipt-to-refresh medians all favored Yjs as well. The controls handle only
the corresponding suffix insertion and directed selection.

| Editor           | Max delivery schedule to receipt | Max receipt to refresh | Max receipt to frame | Max delivery schedule to frame |
| ---------------- | -------------------------------: | ---------------------: | -------------------: | -----------------------------: |
| Textarea         |                             17.1 |                    1.5 |                 24.0 |                           33.7 |
| Bare ProseMirror |                             16.3 |                    0.6 |                 17.0 |                           32.7 |
| Yjs              |                             16.4 |                    8.0 |                 23.3 |                           36.8 |
| Automerge        |                             16.2 |                   23.6 |                 25.9 |                           35.7 |

The delivery schedule already includes the 220 ms delay where configured. The overlap check
sets no separate arrival deadline. Issue and keydown queues never exceeded one scheduled input.
Publication peaked at one on Yjs and two on Automerge. Storage peaked at three on each.
All drained. The longest drains after the last scheduled input were 16.62, 17.92, 63.61
and 64.64 ms respectively. Only the integrated drains include storage. Their maximum
publication-to-storage observations were 145.6 and 140.6 ms with up to 120 ms intentional delay.
Outside typing, the largest journal replay times were 1.20 s on Yjs and 39.49 s on Automerge.

### Sensitivity to local processing

Minimum spare time within one input interval in ms, calculated on each observation at its
own cadence. The [processing rows](evidence/unit11b/four-way/processing.csv) cover 13 nested
or overlapping stages where applicable. Waiting for dispatch, callbacks and storage stays
unscaled. These [experimental scenarios](../../../docs/MVP_VERIFICATION_PLAN.md#66-performance-qualification)
do not predict desktop speed.

| Interval                    | Yjs 2× | Yjs 3× | Automerge 2× | Automerge 3× |
| --------------------------- | -----: | -----: | -----------: | -----------: |
| Keydown to publication      |   38.4 |   27.6 |         38.8 |         28.2 |
| Keydown through view update |   37.8 |   26.7 |         38.0 |         27.0 |
| Receipt to refresh          |   47.6 |   41.4 |         13.6 |         -9.6 |

At 2× every measured processing stage fit. At 3× only one incoming Automerge edit exhausted
the interval, on three overlapping measures. In burst 58, receipt 16 during 60 ms synchronized
typing after the small change took 23.2 ms through refresh. The 3× estimate is 69.6 ms.
The actual matching peer callback arrived 25.3 ms after scheduled delivery. This event was
separate from the missed local key.

## Disposition and provenance

**Keep Gate B open.** The [earlier campaigns](UNIT11B_RESULTS.md) still contain Yjs interruptions.
Two additional, separate paired rechecks covered all seven histories with different runners
across histories. At [d59b808](https://github.com/benoit-gl/coedit/actions/runs/52913224089)
they recorded two Yjs and one Automerge miss. At
[60aea35](https://github.com/benoit-gl/coedit/actions/runs/53031741416) they recorded four Yjs
and zero Automerge misses. Each had 37,800 measured inputs per carrier. Keep those observations
separate from the single-host comparison. A single clean run cannot resolve intermittent stalls.

The next diagnostic should trace the renderer on the integrated paths and a matched bare view,
with long history and the large preceding change during local typing. Correlate main-thread work,
scheduling, collection and pending storage with the interval **before** keydown. The controls
provide no evidence for replacing ProseMirror. No scheduling change or carrier choice follows here.

- [Actions job](https://github.com/benoit-gl/coedit/actions/runs/53031741498/job/164209573445),
  attempt 1, [raw journals](https://github.com/benoit-gl/coedit/actions/runs/53031741498/artifacts/18362986480)
  with 90-day retention. All 216 journals, including the 72 warmups, were checked against
  the recorded digests and replayed through the audit.
- PR head `60aea35a320e9ae4c462be3b6102eb51a6c545a9`, base `32ac39145f42ddcad199f94ed6e785d2e824a559`,
  clean test merge `7ab19624c02f9f3abbe918d4aa25cd0231b0fb6a`. All 155 source entries matched.
  The installed Automerge JavaScript and Wasm digests matched the manifest.
- Linux x64 7.0.0-1024-azure, Intel Xeon Platinum 8573C, four logical CPUs and 16,758,362,112
  bytes RAM. Node 24.24.0, Chromium 156.0.8078.4, 1,000 × 640 viewport, Playwright 1.64.0,
  Vite 7.3.6, Yjs 13.6.32, lib0 0.2.117, Automerge 3.4.1, Fugue 3.0.0, ProseMirror model
  1.25.12, state 1.4.4 and view 1.42.6.
- Archive SHA-256 `8994b2eea38e473cc75f169069250d2f3b880579b78d9821fa1735eecaa916fb`.
- Summary SHA-256 `af8d2d00f3899511cf75cc47c24a0e3ed7eb53e2950ea652ce07fbdb44252260`.
- Source manifest SHA-256 `319990aeeee8854eb461bc7c77ae6e9523d854a15fe1ca7c8da262388482780f`.
