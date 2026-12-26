# Continuous typing during ordinary peer delivery

**Unit 10 remains open.** Reusing local command references removed most of the repeated work during
peer delivery in this experiment. It did not establish uninterrupted typing. In one local-only burst
a Backspace took 408 ms from keydown to publication. Five scheduled keys were pending at the peak.
The text and directed selection stayed correct. No edit was lost.

## What changed

Both versions use [native bytes for every authored command](../command-bytes/README.md). Initially,
projecting one incoming edit could decode every concurrent local command to find its manifest.
The [revised adapter](../../../../ORDINARY_EDIT_REPRESENTATION_DESIGN.md#repeated-peer-delivery-during-typing)
keeps the manifest reference for each successful local publication. It still checks the incoming
changes. This saves decoding but still visits a growing set when a peer has yet to see local edits.
There is no carrier, storage or acknowledgment change. The adapter still publishes synchronously.

At a 60 ms cadence with 1,020 earlier edits and ordinary delivery, median time from native integration
to projection and publication grew from 28.4 to 186.5 ms between the first and last ten receipts in
the first burst. In the second it grew from 32.2 to 193.7 ms. With reuse, the same intervals were
7.3 to 14.2 and 8.8 to 19.0 ms. Packet sizes remained similar. See [receipt groups](peers.csv).
The [regression test](../../../../../../../scripts/step3-unit10-bytes.test.mjs) independently checks
native change inspections across repeated delivery and verifies the result against cold replay.

## Matched runs with 1,020 earlier edits

Each pair of numbers goes from the original path (`prior`) to reference reuse (`reuse`). Each side
covers 900 scheduled keys across two bursts, including 700 edits. Wait includes driver delay and
browser dispatch. Receipt ends at the first matching frame. A missing edit frame is a publication
that the next key superseded before a distinct frame observation. Other misses are motion or selection.

| Delivery | Cadence | Edit misses | Other misses | Peak pending |     p99 wait | Median receipt |
| -------- | ------: | ----------: | -----------: | -----------: | -----------: | -------------: |
| Peer     |      60 |      87 → 3 |        0 → 1 |        4 → 2 | 164.1 → 48.8 |   103.1 → 18.0 |
| Peer     |      80 |      40 → 8 |        0 → 1 |        3 → 3 | 131.9 → 74.5 |   129.4 → 19.3 |
| Delayed  |      60 |      44 → 5 |       68 → 0 |        5 → 2 | 187.1 → 33.4 |   106.8 → 18.1 |
| Delayed  |      80 |      67 → 9 |       13 → 2 |        6 → 4 | 185.2 → 68.6 |   111.9 → 20.7 |
| Local    |      60 |       7 → 4 |        1 → 0 |        2 → 3 |  44.5 → 19.0 |              — |
| Local    |      80 |      4 → 11 |        1 → 2 |        2 → 5 |  49.8 → 70.6 |              — |

The original first burst with a peer at 60 ms missed 0, 6, 13 and 25 frames across successive
quarters. The second missed 1, 2, 12 and 28. With reuse these counts fell to 0, 0, 1, 1 and
0, 0, 0, 2 respectively. The exact improvement varies with the burst, but the earlier increase
as unacknowledged edits accumulated is visible in both original runs.

At 60 ms with a peer, all seven operation groups with reuse meet both experimental keydown-to-frame
targets. Yet two inputs could be pending and the gap between observed revisions reached 167.1 ms.
At 80 ms with a peer, the longest wait was 232.7 ms. No receipt overlapped that key. Backlog and
dispatch times matter even when the time after keydown looks good.

The local control does not exercise the lookup. At 80 ms in the first burst with reuse, the driver
issued key 201 just 0.7 ms after its deadline. Keydown arrived at 23.4 ms and publication at 431.6 ms.
There was no distinct frame. The longest gap between browser callbacks was 435.1 ms. Subsequent keys
caught up and the final observed revision arrived 3.7 ms after the last deadline. Elapsed time inside
publication includes any interruption of that thread. It cannot identify a carrier or scheduler cause.

## Growth, first input and drain

The main comparison contains six original cells and 18 with reuse. All 21,600 scheduled keys,
including 16,800 edits, reached their expected text and selection. All 1,600 incoming edits took
the projection path during local input. Every receiver passed the live and cold checks. This
establishes correctness on the exercised sequences. The time series tell a different story.

- For the 18 cells with reuse, all 126 operation groups met the experimental p90 target. At p99,
  100 met the target and 26 were inconclusive because missing frames can change the ranking. Of
  16,200 scheduled keys, 115 edits and 17 movement or selection inputs lacked distinct frames.
- In 19 of 36 bursts more than one input awaited keydown at some deadline. The highest peaks in the
  four quarters were 2, 6, 4 and 3 for keydown, 3, 5, 4 and 3 for publication, and 4, 7, 6 and 4 for
  persistence. These are maxima across bursts. All tracked work drained by 100.9 ms after the last
  deadline. That does not recover frames missed earlier or prove stability beyond 50 cycles.
- With no earlier edits, ordinary delivery at 60 ms left 36 edits and five other inputs without
  distinct frames and all seven p99 bounds inconclusive. With 64 unrelated Blocks, ordinary delivery
  at 80 ms missed 14 edit frames and three other frames. Delayed delivery with those Blocks missed
  none at either cadence. The conditions vary in timing as well as load. This is insufficient evidence
  to attribute pauses to document size or to conclude that adding a delay improves responsiveness.

The first input required no preparation action. In 19 bursts where the typing writer sorted before
the peer, keydown to first publication took 1.9–4.6 ms and to the first frame took 2.9–16.1 ms.
In the other 17 bursts the respective ranges were 2.0–15.4 and 2.5–19.4 ms. All 36 first frames
were observed. The first key could still wait up to 63.6 ms for dispatch. Opening the receiving
editor took 6.6–29.7 ms for the baseline, 196.3–276.2 ms for 64 additional one-character Blocks,
and 7.8–13.3 seconds for 1,020 earlier edits. The full open is separate from the first key.

A separate short-history pilot on one logical CPU at 60 ms with peer edits missed two of 900 frames.
The main runs used two logical CPUs per cadence. Keep the pilot outside the comparison. The difference
from the 41 missed frames in the main short-history run illustrates the variability of this host.

### Repeating the local-only case

After the main runs, repeat the 80 ms local case with 1,020 prior edits twice on the same CPU pair.
Keep other project benchmarks stopped during each repeat. Use the same schedule and revision with
reuse. Keep both measurements separate from the main comparison.

| Run                     | Edit misses | Max wait | Max publication | Max callback gap | Peak pending |
| ----------------------- | ----------: | -------: | --------------: | ---------------: | -----------: |
| Main                    |          11 |    352.9 |           408.2 |            435.1 |            5 |
| First repeat (`repeat`) |           4 |    149.5 |            91.4 |            113.9 |            2 |
| Second repeat (`solo`)  |           1 |     78.7 |            68.7 |             88.8 |            1 |

Neither repeat reproduced the 408 ms interval. The first still showed 226.8 ms between
two observed revisions. All 1,800 inputs reached their expected state. The first repeat's
shell returned 1 with a complete passing journal and empty error stream. The same shell also
returned 1 for `set -e` followed by an explicit successful exit without running a browser.
The offline checker accepted the journal. The second repeat recorded the command's exit code
directly and returned zero. Keep both results and the original outlier.

As a separate local diagnostic between these repeats, use the same driver, tape and cadence with a
plain Chromium textarea. Start at offset 2 with the same string, use default keyboard handling and
check the value and directed selection before each next key and at each animation callback. No editor
adapter, persistence or delivery runs. Both measured bursts showed all 450 revisions. Maximum waits
were 59.8 and 6.7 ms. Even this control missed two of 27 warm-up frames. The browser and host alone
can delay an observation. Separate runs cannot apportion the editor's elapsed time between host
scheduling and application work.

Before moving publication off the typing path, measure active thread time and scheduling gaps around
the same inputs on a dedicated host. Compare the editor with the plain field under matched load.
Preserve exact publication and recovery if testing a different scheduling design.

## Independent recovery and delivery checks

Rerunning the integrated suite on the same adapter passed scenarios 1–5 and 7, including split,
join and all 12 measured paired bursts. Recovery at the original 2,348,810,240-byte heap limit gave
the following results with overlapping carrier lifetimes.

| Earlier edits | Encoded bytes | Verified effects | Peak RSS (KiB) |
| ------------: | ------------: | ---------------: | -------------: |
|           500 |       591,381 |              523 |        490,756 |
|         5,000 |     5,701,816 |            5,023 |      1,791,024 |

The scenario 6 probes passed their selected checks on 12 fixtures with 48 edit publications.
The runner deliberately leaves scenario 6 blocked for assessment and exits with status 3.
Under the [current plan](../../../../../../../SCAFFOLDING_PLAN.md), the interruptions above
prevent qualification. Internal work counts alone do not decide eligibility. The experiment
does not select a production layout or advance to unit 11.

## How to read the observations

A **key** is one scheduled input. An **edit** publishes one native change. Two keys in every nine
move or extend the selection without changing the document. Missing means the revision had no distinct
matching frame. The next key can arrive first, even when the previous result was present in the DOM.
Do not turn such a sample into a zero or discard it from the denominator.

For each run, send trusted Chromium events at absolute deadlines, independent of the preceding key's
completion. At a caret after `bl` in `blue green`, type `xy`, Backspace, Delete, Shift+Left, `z`,
Backspace, `e`, Left. The first cycle leaves `blee green` with the caret after `bl`. Subsequent
cycles replace that same letter. The independent tape predicts the text and both directed selection
endpoints. Check the view's text, DOM and live selection before the next key and at the end. Check
each editing key's synchronous publication, the set of persisted changes, the final material, Origins,
effects and an independent cold reopen of the receiving editor.

The peer types one exclamation point per cycle at a different gap after `gr`. Before local timing,
freeze a series of native packets against successive peer states, each with one additional change.
Deliver them in order while typing continues. The peer has yet to see the typing receiver's edits.
This models an asymmetric link. It deliberately grows the concurrent set by seven local commands per
cycle. It does not measure normal round-trip acknowledgment, network transmission or a new full sync
at each key. The paired scenario covers return delivery. All times are milliseconds.

| Delivery | Incoming work                   | IndexedDB timer |
| -------- | ------------------------------- | --------------: |
| local    | No incoming edits               |               0 |
| peer     | One insertion per cycle         |               0 |
| delayed  | Same schedule shifted by 220 ms |             120 |

Schedule receipts relative to the first local publication, then every nine inter-key intervals.
Arrival may run late if the event loop is busy. The browser clock covers receipt, native integration,
projection, publication and frame callbacks. Align the driver clock using the smallest round trip of
nine exchanges and its midpoint. Driver issuance and scheduled-to-keydown wait include host scheduling
and synchronization uncertainty. Frame observation uses the first matching animation callback before
paint. It cannot establish physical keypress-to-display latency.

A warm-up of three cycles precedes two measured bursts of 50 cycles in each cell. Start each burst
with fresh actors and a new open. Each cell has 900 scheduled keys, 700 local changes, 200 selection or
movement inputs and either zero or 100 incoming changes. The unit of repetition is the burst. Do not
treat 900 dependent keys as independent trials. Report nearest ranks per operation and cell. Pool
the two ordinary letters under type and report the two first interactions separately. Compare only
keydown-to-frame with the experimental 50 ms p90 and 75 ms p99. Count a missing frame anywhere in
the rank order. Within requires the upper bound to pass. Above requires the lower bound to miss.
A different result is inconclusive. At least 10 and 100 scheduled observations are needed respectively.
No other interval uses those targets. These are Step 3 observations under
[verification §6.6](../../../../../../../docs/MVP_VERIFICATION_PLAN.md#66-performance-qualification).
They establish no admission limit, timing guarantee or correctness threshold.

### Recorded tables

- [Cells](cells.csv) separates edits without a distinct frame from missing caret and selection frames.
  The two within columns count operation groups out of seven. Wait starts at the driver deadline.
- [Operations](operations.csv) gives the lower and upper bounds for every measured operation, including
  selection and movement. A blank upper bound means no finite bound. Other blank fields are inapplicable
  or unobserved. Compute ranks on the original samples before rounding to thousandths of a millisecond.
- [Bursts](bursts.csv) includes late driver issues, peaks, worst observed feedback, callback gaps,
  intervals between observed revisions and drain after the final deadline. Late includes any positive
  scheduling error, even below one millisecond. Feedback maxima cover observed keys only.
- [Queues](quarters.csv) gives four successive peaks for each burst. At each deadline count scheduled
  inputs without keydown, and scheduled edits without publication or storage completion. The newly due
  input usually contributes one. Split keys and edits separately into quarters. Storage may trail input.
- [Receipts](peers.csv) groups incoming edits by ten, in order. Native spans receipt through native
  integration, including selection anchoring. Project continues through Coedit publication. Refresh ends
  after the editor and selection update. Frame starts at receipt. Medians need not add up.
- [Opening and first input](starts.csv) gives the base size in bytes, open to editable frame, calibration
  round trip, median callback interval during typing and first-key observations. Alice first means her
  generated writer sorts before Bob's. It does not describe causal order. Both start with fresh writers.

### Reproduction

Use the pinned dependencies from `npm run bootstrap`. Run the original sustained workload at
[d19e3d7](https://github.com/benoit-gl/coedit/commit/d19e3d7dbbab98a3d9efa8351682ca4e2707c7b2)
and the reference reuse workload at
[35a2cff](https://github.com/benoit-gl/coedit/commit/35a2cff39918ce67d4a1b7dc8c6b9f500f5afbd6).
These commits have the same respective trees as the isolated source exports.
The latter also separates incomplete peer visibility from failed semantic checks and retains
issued keys if a browser cannot return a complete result. The successful measurement paths use
the same event schedule, observation intervals and replay oracle.

```text
node scripts/step3-unit10-browser.mjs --all-bytes --history 1020 --sustain 50 --cadence 60 --delivery peer --repetitions 2
```

Save the single JSON object from standard output for each run separately. For each cadence, 60 and
80, run peer, local and delayed in separate processes. The history fixture applies 1,020 alternating
one-character insertions and deletions in the same paragraph before opening. Both versions use the
same encoding. The history point places a native growth boundary near the start of input.
For the reference reuse comparison also omit `--history 1020` for baseline and replace it with
`--blocks 64` for independent growth in unrelated state. All three start with the same visible target.

Use [db775e2](https://github.com/benoit-gl/coedit/commit/db775e2e688fe369086ddc24a282d2d18076c411)
for the following commands. The runner changes after the reference reuse measurements affect offline
reporting and interrupted paired results. The storage, delivery and editor paths remain the same.

```text
node scripts/step3-unit10-feedback-report.mjs JOURNAL.json
node scripts/step3-unit10.mjs --trie-checkout TRIE --adapter scripts/step3-unit10-checkpoint.mjs --all-bytes --native-trace --full-history --repetitions 3
```

Use a Git checkout for the lifecycle worker's source manifest. Supply the
[original trie checkout](https://github.com/benoit-gl/coedit/commit/d1802941d7fc154af3ba94acd29f6f8f80ebdd14)
with the same dependencies as TRIE. The feedback reporter reads complete journals, checks the tape,
scheduled inputs and semantic checks, and emits per-key intervals, queue peaks and operation bounds.
Preserve the source journals, including incomplete cases. A failed or partial journal cannot supply
passing percentiles.

Linux 6.18.64, AMD EPYC 9V74, 16 GiB memory limit, four CPU equivalents. Node 24.19.0, Automerge 3.4.1,
Playwright 1.64.0, Chromium 156.0.8078.4, ProseMirror view 1.42.6, Vite 7.3.6. Run headless Chromium
at 1000 × 640. Assign each cadence its own pair of logical CPUs. Run the two cadences concurrently
and the integrated lifecycle separately on another logical CPU with some overlap. The host is shared.
Compare each cadence with its matched control, without inferring a device-independent latency or the
cause of an individual delay from elapsed time alone.
