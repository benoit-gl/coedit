# Unit 10b — Yjs command bytes

**The retained-client sweep persisted without interrupting the paired 450-key trials.**
Yjs and Automerge both passed that workload on GitHub Actions. Both missed frames on the separate
shared development host. Preserve those outcomes by host. The earlier cost finding alone does not
exclude Yjs. Eligibility on the intended devices and the remaining common requirements are open.

## What changed

The [native text adapter](../../ORDINARY_EDIT_RESULT.md) and the
[scalar append probe](../../IMMUTABLE_RUN_RESULTS.md#disposition) answered different questions.
The scalar probe counted work and stopped before a mounted editor. Unit 10b evaluates its effect under
[verification §6.6](../../../../../docs/MVP_VERIFICATION_PLAN.md#66-performance-qualification).
The earlier [Windows assessment](../immutable-runs/guarded/desktop/README.md) exercised Automerge only.

The [prototype](../../../immutableRuns/yjsCommandCarrier.ts) uses Yjs 13.6.32 with GC enabled. Each immutable
command occupies a separate value in a private `Y.Map<Uint8Array>`. The bytes encode the same canonical
pack partition used by the [Automerge byte layout](../immutable-runs/guarded/command-bytes/README.md).
Each map key commits to the entire value. Two bodies reusing a record UUID have distinct keys, so native
map conflict resolution cannot silently choose one. The adapter detects the conflict before accepting it.
A Yjs update is a transport envelope around this value.

- [Publication](../../../immutableRuns/yjsByteStore.ts) copies callers' bytes, checks native identities
  and rejects overwrites, deletions and gaps. The receiver accepts one ordinary update at a time.
  A missing predecessor requires retry. Exact duplicates preserve the current receipt. Reads and export
  are unavailable during publication. A throw after native mutation retires that document. Explicit
  recovery uses the accepted baseline and journal with a fresh writer, then rebuilds the projection.
  This journal is an in-memory recovery aid. The browser separately tests IndexedDB replay.
- [Causal replay](../../../immutableRuns/yjsCommandHistory.ts) derives a join from the sorted tips and
  folds it into the next edit. Receiving concurrent edits alone produces no extra native write.
  A local chain index tracks which commands the author had seen. Writer changes along a linear history
  extend the same chain. Forks introduce additional chains and per-command vectors of observed prefixes.
  The cost of many independent forks remains open.
- Both paths use Coedit's [command preparation](../../../immutableRuns/commands.ts),
  [warm view](../../../immutableRuns/warmView.ts), [source index](../../../immutableRuns/sourceIndex.ts)
  and [live projection](../../../immutableRuns/liveProjection.ts). This includes the immutable source
  order, observed erasures, attribution and editor positions. A Yjs map replaces native text mutation
  in this path. Coedit still maintains substantial ordering, history, validation and recovery logic.
  Automerge supplies native change history and sync, with its own validation, join and recovery machinery.

The [store tests](../../../immutableRuns/yjsByteStore.test.ts) and
[command tests](../../../immutableRuns/yjsCommandCarrier.test.ts) cover buffer ownership, hidden native
writes, conflicting identities, duplicate and reordered packets, stale receipts, callback failure,
recovery and replay of earlier Versions. The text fixtures include plain text and Markdown, multi-run
Unicode replacement, stable positions and concurrent edits. Three writers also exercise overlapping
erasures and two successive joins against the independent source oracle.

This is a qualification path for sequential creation of text Blocks followed by ordinary single-target
edits. Concurrent structural changes, live replacement policy, opaque content, private paste, general
restore and the full Range and admission suites are outside this implementation. Version tokens here
identify retained command frontiers. Attribution uses the qualification surrogate. No pass from the
original Yjs adapter transfers to this path.

## Native measurements

The [primitive comparison](native.csv) alternates a scalar `true` and a synthetic 3,993-byte value.
Each row uses four warm-ups and 40 measured appends in fresh documents on the same host. One writer
stays active while the retained client count varies. All 528 trials checked that the update listener
matched the incremental encoding and that the writer, peer and reopened state held the same records
and clocks. We counted direct native client-store visits separately after the uninstrumented trials.
Those visits are a lower bound. Timings below are milliseconds.

| Prior records | Clients | Visits for either layout | Scalar median | Bytes median | Bytes p95 |
| ------------: | ------: | -----------------------: | ------------: | -----------: | --------: |
|           128 |       1 |                        3 |        0.0326 |       0.0408 |    0.2996 |
|           128 |       8 |                       24 |        0.0375 |       0.0408 |    0.2784 |
|           128 |      32 |                       96 |        0.0446 |       0.0514 |    0.5006 |
|           128 |     128 |                      384 |        0.0995 |       0.1130 |    0.4145 |
|             1 |       1 |                        3 |        0.0156 |       0.0198 |    0.0805 |
|         1,024 |       1 |                        3 |        0.0856 |       0.1195 |    1.1671 |

For fixed history the peer state vector grew from 7–8 to 756–766 bytes. Individual binary updates
across all cases occupied 4,026–4,028 bytes. Appending one such value added 4,018 bytes to the encoded
document. The cold native reload median at 1,024 prior values was 4.68 ms. These numbers exclude
command preparation, semantic replay, application projection and rendering. The p95 is the 38th
sorted observation in each set of 40.

## Mounted method

The [paired driver](../../../../../scripts/step3-unit10b.mjs) alternates fresh Yjs and Automerge writers
on one machine with the same logical starting state. Native IDs are random. Sorting the two writers
before assigning roles exercises each relative ordering. Each cell reuses its serialized starting images.
The [browser hooks](../../unit10bBrowser.mjs) time separate loads and mounts. Opening is their sum
per editor. The first local action needs no preparation command. Each edit uses the same writer
throughout delivery.

Playwright sends the [nine-key cycle](../../unit10Tape.mjs) on absolute deadlines. One cycle includes
seven edits, a directed selection and a caret move. Both paths use the same incremental ProseMirror
binding. The peer authors independent insertions before the local burst. Its first and following
packets arrive during typing on a synchronized base. Delayed trials add 220 ms to delivery and 120 ms
to storage. The browser checks text and selection at every step and records the first matching
animation callback before paint. A superseded input lacks a distinct frame even when its command
is stored correctly. No physical display, real network, OS input or disk flush is measured.

The [report](../../../../../scripts/step3-unit10b-report.mjs) keeps issue and dispatch delay, command
publication, DOM, frame, receipt, storage and queue growth separate. Peak queues include the action
just due. Drain measures outstanding work after the final deadline. Missing callbacks stay missing.
Maxima for observed intervals exclude them. The two adapters stage native and semantic work in
different orders. Use receipt through visibility for the paired comparison.

Outside the burst, both editors check expected text, Origin spans, effect identities and direction
of selection where exercised. Both replicas reopen and a separate replay uses the actual IndexedDB
changes. Return catch-up sends Alice's incremental updates to Bob for Yjs and a full state for
Automerge. These two return operations do different work. Keep their costs separate from ordinary
peer receipt. Journal bytes sum the stored native updates from both writers, excluding browser overhead.
The Yjs receiver additionally keeps its trusted baseline and the accepted update chain in memory.

## Shared Linux host

**Both paths failed uninterrupted feedback on this host.** All 72 bursts passed the semantic checks.
The [48 measured bursts](sample.csv) exclude one nine-key warm-up per carrier and cell. Each cell
used two 90-key repetitions per carrier with opposite writer order. Baseline crosses 60 and 80 ms
with local, synchronized and delayed modes. Each growth control uses 60 ms and synchronized delivery.
Each carrier handled 2,160 local inputs, including 1,680 published edits and 480 selection or caret
actions, plus 200 peer insertions. All peer edits had visible callbacks during the exercise and
all receipts overlapped the local tape. Both writers retained their identities. Both replicas and
the stored journal recovered the expected text, spans and attributed effects.

| Starting condition | Inputs per carrier | Yjs missed frames | Automerge missed frames |
| ------------------ | -----------------: | ----------------: | ----------------------: |
| Baseline           |              1,080 |                21 |                       9 |
| 1,020 prior edits  |                180 |                12 |                      10 |
| 64 extra Blocks    |                180 |                 0 |                       3 |
| 128 edits, 1 ID    |                180 |                 0 |                       2 |
| 128 edits, 128 IDs |                180 |                 0 |                       1 |
| One-unit pair      |                180 |                 1 |                       3 |
| 100,000-unit pair  |                180 |                 7 |                       4 |
| Total              |              2,160 |                41 |                      32 |

A miss means the input was superseded before a matching callback. Every first key had one.
The final two controls insert then delete the indicated number of UTF-16 units before saving the
base. The visible text at first input stays the same. The retained clients are historical writers,
with only two active mounted peers. These short runs show no missed Yjs frames from increasing
the retained client count in isolation. Other cases show interruptions even with one prior writer.

| Largest measured interval or count           |   Yjs | Automerge |
| -------------------------------------------- | ----: | --------: |
| First keydown to matching callback (ms)      |  16.5 |      25.6 |
| Scheduled input to keydown (ms)              | 399.6 |     285.2 |
| Keydown to publication (ms)                  | 172.6 |     120.8 |
| Gap between animation callbacks (ms)         | 470.4 |     320.8 |
| Peer receipt to matching callback (ms)       | 460.0 |     320.0 |
| Outstanding dispatches at scheduled arrivals |     7 |         5 |
| Drain after the last input deadline (ms)     |  69.5 |     186.2 |

Queues drained, but some keys waited several input intervals. Delays before dispatch and the
callback gaps preclude a pass based on post-keydown ranks. The trials cannot attribute an
individual pause to the carrier or isolate the host's contribution.

With 1,020 earlier edits, the four measured opens per carrier took **1.11–1.87 s on Yjs** and
**7.67–18.55 s on Automerge**. Alice's final native saves occupied about **4.68 MB** and
**1.26 MB** respectively (decimal). The Yjs recovery journal held about 363 kB of accepted
updates in addition to its 4.32 MB baseline. The byte counts exclude the derived indexes and
native heaps. A smaller save and a faster open favored different implementations here.

The CSVs list Alice's open and reopen intervals, journal replay and separately measured return
catch-up through the next callback. The maxima above come from individual bursts. The local raw
summary and primitive JSON have SHA-256 digests

```text
96f91b84567d6e0a93f063dd0c7397c55cde15bb85af5331e21b8e84bd4bda5b
0c123f6aa5561a90c49b0a1e8a9174655759756ff776a2f5c0ce8c73015a69d2
```

## Retained writers on GitHub Actions

**Both byte layouts passed the synchronized typing workload on this runner.**
The raw journals include eight warm-ups and [16 measured bursts](retained.csv).
At fixed history of 128 preceding edits, vary the retained native writer count between 1 and 128.
At each of 60 and 80 ms per key, warm each editor for 27 inputs and run two 450-input bursts.
Reverse both the order of the carriers and the relative writer IDs between repetitions.
Every first input and every following input had a distinct matching callback before the next
deadline. Both paths kept up with all peer edits and passed the semantic and recovery checks.

Each row pools 1,800 local inputs, 1,400 editing commands and 200 peer insertions from four bursts.
Values are descriptive nearest-rank p99 times in milliseconds. Local feedback starts at keydown,
scheduled feedback includes waiting for dispatch, publication starts at keydown for editing commands
and peer feedback starts at receipt. Feedback ends at a matching pre-paint callback.
Correlated samples from two repetitions per cell do not establish a general tail guarantee.

| Carrier   | Clients | Local feedback | Scheduled feedback | Publication | Peer feedback |
| --------- | ------: | -------------: | -----------------: | ----------: | ------------: |
| Yjs       |       1 |           16.3 |               17.7 |         2.3 |          19.4 |
| Yjs       |     128 |           16.6 |               18.2 |         2.7 |          17.3 |
| Automerge |       1 |           16.6 |               18.3 |         2.8 |          18.9 |
| Automerge |     128 |           16.5 |               18.2 |         2.7 |          17.8 |

Peak pending issue, dispatch and publication at scheduled arrivals was one including the newly due
action. Maximum drain was 18.2 ms or less for both. The longest gap between callbacks was 58.9 ms
for Yjs and 24.8 ms for Automerge. Even with the longer gap, no Yjs input waited more than 30.9 ms
from its deadline to its matching callback. No growing backlog was observed.

[Run 52825484837](https://github.com/benoit-gl/coedit/actions/runs/52825484837)
used [6aa2150](https://github.com/benoit-gl/coedit/commit/6aa21500f8464393593bd8f95f76e683e76cc9e3)
on base `32ac391`. The clean test merge was `620e6ea3d2da894f2f9e3a49eb4394265113c893`.
The [raw artifact](https://github.com/benoit-gl/coedit/actions/runs/52825484837/artifacts/18271463930)
has SHA-256 `ff35f143595012f65e66ffefbcd991629ac9e0f860aae5e846682d29f7f05fa8`.
All 141 source digests matched the implementation. We verified each burst digest and recomputed the
ranks from the driver and browser journals. The hosted x64 Linux 7.0.0-1024-azure runner reported
AMD EPYC 9V74, four logical CPUs, 16,759,398,400 bytes of RAM and Node 24.24.0. Browser, viewport
and package versions matched the local experiment. This run addresses synchronized editing at fixed
history. It does not resolve responsiveness with long History or delayed storage on that machine.

## Reproduction and provenance

On a clean checkout, first run `npm run bootstrap`. Use fresh output paths. To rerun the isolated
measurements, checks and local paired profile from the repository root, run

```sh
node scripts/step3-yjs-record-cost.mjs --out step3-evidence/unit10b/native.json
npm run test -- yjsByteStore.test.ts yjsCommandCarrier.test.ts step3-unit10b-report.test.mjs
node scripts/step3-unit10b.mjs --sample --out step3-evidence/unit10b/sample
```

`--smoke` checks integration. `--quick` runs a single short burst per cell. The
[retained-writer workflow](../../../../../.github/workflows/step3-yjs-command-bytes.yml)
uses `--retained`. Omitting the size option runs the full cross-product of seven starting conditions,
two cadences and three delivery modes, with 27 warm-up keys and two measured bursts of 450 per
editor. The full cross-product was not run here. All modes save the schedule, source manifest,
individual burst journals and partial summary. The driver records missing local frames without
counting them as failed edits. Check `missingFrames`, queue peaks and timing intervals independently
of completion. A late or unobserved peer frame leaves the delivery assessment incomplete.

The local run used [a78885a](https://github.com/benoit-gl/coedit/commit/a78885a9d18897e08b79e15d80726724332fc4ee)
on 2026-12-30. Its local commit `ded2306` and the GitHub commit have identical tree
`b829cf74c48574977201e12ddd0d6c8ec419776f`. The primitive run started clean. The browser report
lists one untracked reporting test, committed separately. All 141 source digests in its manifest
match the measured tree. Later CLI changes add the retained-writer schedule. The browser loaded
the bundled Automerge WASM. The shared source manifest also describes Node bindings.

Linux 6.18.64 x64 reported AMD EPYC 9V74, five logical CPUs, four available, 18,882,637,824 bytes
of memory, Node 24.19.0, Chromium 156.0.8078.4 headless, Playwright 1.64.0, viewport 1000 × 640,
Vite 7.3.6, lib0 0.2.117, Automerge 3.4.1, Yjs 13.6.32 and ProseMirror model 1.25.12,
state 1.4.4 and view 1.42.6. The host was shared with development work. Trials ran serially.
Host scheduling, compilation, allocation and prior trials can all affect a burst. Keep measurements
from different machines separate. No physical input or paint claim follows from these observations.
