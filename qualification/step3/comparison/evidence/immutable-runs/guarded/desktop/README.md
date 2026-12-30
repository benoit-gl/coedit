# Unit 10 decision on sustained typing

**Pass on the measured Windows profile.** The Automerge command-byte layout with a guarded deferred
pair kept up with sustained edits, corrections and directed selections during ordinary peer delivery.
This closes the manual assessment of scenario 6 under
[verification §6.6](../../../../../../../docs/MVP_VERIFICATION_PLAN.md#66-performance-qualification).
The automated work probe still requests that assessment. The earlier
[shared-host interruptions](../continuous-input/README.md) remain failures there.

## Scope of closure

- Scenarios 1–4 use the [command-byte recovery campaign](../command-bytes/README.md#recovery-and-lifecycle).
  Writable split and join continuations preserve the concurrent text. Linear and fork checkpoints agree
  with independent replay. Refusal, fresh import and both actor orders were exercised.
- Scenario 5 verified 523 and 5,023 effects at 500 and 5,000 earlier edits under the original heap budget.
  Keep the [byte-layout rejection and rollback controls](../../../../../../../scripts/step3-unit10-bytes.test.mjs)
  and [deferred pair fallback](../../../../UNIT10_SCENARIOS.md#resuming-a-deferred-pair) distinct from timing.
- Scenarios 6 and 7 combine that lifecycle evidence with the desktop measurements below.
  The runner reported successful key sequence, live state, projection, retained writer and cold reopen checks.
  All 12,600 edits published in order. The other 3,600 inputs moved the caret or extended selection.
  Every input had a distinct matching frame. All 1,200 peer insertions arrived during typing.
  This exercises repeated incoming insertions from an independent writer. The
  [return packet](../../../../UNIT10_SCENARIOS.md#ordinary-edit-batch-results) and wider reconciliation
  are separate evidence. The desktop run does not time those paths.

## Reproduction and provenance

From a clean checkout of [merged PR 70](https://github.com/benoit-gl/coedit/commit/32ac39145f42ddcad199f94ed6e785d2e824a559)
(tree `7b51619682b01579dac464461d98526c88f4c588`), save the
[archived driver](coedit-unit10-v2.mjs.txt) as `coedit-unit10-v2.mjs`. Run `npm run bootstrap` and then
`node coedit-unit10-v2.mjs` from the repository root. Keep the machine awake and idle.
Use the full run. The smoke option checks setup only. SHA-256 digests for the driver and the
2026-12-30 completed `unit10-results.json`, respectively, are

```text
90b42c441dacf86848f8d85ba544f24554c6d2b3401b03ed695447f7604f35a9
9e137f2a4669fbec0ca25a70d0b4aeabff2d016a3c76eae43d6ff144027414c6
```

The desktop owner supplied the timelines, checks and journal digests. The private raw journals stayed
on the desktop. We recalculated ranks, event ordering, queue peaks and drain from the supplied timelines.
The document assertions come from the runner. The initial setup failure before v2 supplied no timing evidence.

Windows 10.0.26300 x64, Core Ultra 9 185H, 22 logical CPUs, 31.4 GiB RAM, Node 24.18.0, Chromium
156.0.8078.4 headless via Playwright 1.64.0, 1000 × 640, median callback period 16.7 ms. Automerge 3.4.1,
Vite 7.3.6 and ProseMirror view 1.42.6, state 1.4.4 and model 1.25.12. Opening precedes input.
Each of the [22 serial cases](cells.csv) has a 27-key warm-up and two [450-key bursts](bursts.csv).
Only the 18 untraced editor cases count toward eligibility. Cross short history, 1,020 earlier edits
or 64 additional Blocks with 60 and 80 ms cadences and the three delivery modes below.
Each cycle types x, y, Backspace, Delete, Shift+Left, z, Backspace, e, Left. Peer modes add one
insertion per cycle. Delayed mode adds 220 ms to delivery and 120 ms to storage.

## Measured feedback

Times in ms. Frame means keydown to first matching animation callback before paint.
Peer visibility starts at receipt, excluding programmed delay. Each row pools 5,400 keys for
description. See [operation ranks](operations.csv) for both repetitions grouped by case and operation.
Nearest-rank p90 and p99 across those 126 groups peaked at 15.9 and 17.8 against experimental
targets of 50 and 75. Each group has 100 or 200 observations. Adjacent inputs are correlated.
Two repetitions give limited tail evidence outside this sample.

| Delivery                 | Frame median | Frame p99 | Worst frame | Peer p99 | Longest drain |
| ------------------------ | -----------: | --------: | ----------: | -------: | ------------: |
| Local                    |          8.2 |      16.7 |        22.8 |        — |          25.5 |
| Ordinary peer            |          8.1 |      16.7 |        20.1 |     26.1 |          30.4 |
| Delayed peer and storage |          7.7 |      16.9 |        48.8 |     26.4 |          82.5 |

For each of the 4,200 editing keys per mode, subtract the scheduled deadline (zero-based key
index times cadence) from the publication and storage timestamps. Median and nearest-rank p99
include dispatch delay. Storage ends at the IndexedDB transaction completion callback in the
[fixture](../../../../unit10Browser.mjs). This observation gives no guarantee of physical disk flush.

| Mode                     | Publication median | Publication p99 | Storage median | Storage p99 | Storage max |
| ------------------------ | -----------------: | --------------: | -------------: | ----------: | ----------: |
| Local                    |              12.61 |           22.09 |          20.61 |       36.32 |       68.25 |
| Ordinary peer            |              12.58 |           33.23 |          21.63 |       45.29 |       67.47 |
| Delayed peer and storage |              12.96 |           23.03 |         138.89 |      158.03 |      198.39 |

- Deadlines are absolute. The driver aligns browser and host clocks by round trip.
  All 16,200 issues were late, median 7.8 and maximum 41.7. Scheduled to keydown p99 was 24.2
  and scheduled to frame p99 was 32.6. Keydown to publication median was 3.2, p99 5.9 and maximum 13.2.
  The first input had a frame within 17.1 across both actor orders.
- One callback crossed the next scheduled instant. In delayed baseline burst two at 60 ms, Backspace
  151 reached keydown at 11.8, publication at 15.1, DOM at 15.4 and frame at 60.6 relative to its deadline.
  The callback gap was 51.3. No peer receipt overlapped. The next keydown came 42.2 later.
  All revisions with a following key preceded its keydown by at least 15.7.
- At scheduled arrivals in all 144 burst quarters, peak waiting for issue, keydown or publication
  was one including the newly due action. Up to three writes awaited storage. Drain runs from the last
  deadline through outstanding storage and observed frames. Incoming receipt to frame grew from a median
  14.9 for packets 1–10 to 19.0 for 41–50, with a maximum of 33.0 across all packets.
- In the earlier 80 ms local case with 1,020 prior edits, publication of Backspace 201 took 408.2.
  Here it took 2.9 and 3.5. In the separate traced editor case the longest renderer task lasted 29.1
  with 23.3 of thread CPU. Host and driver revisions differ. The cause of the earlier stall is unresolved.
  The plain textarea missed one distinct frame at 60 ms. Neither traced control nor traced editor missed one.

Opening with 1,020 earlier edits took **3.46–5.74 seconds**, versus 4.3–5.8 ms for short history
and 168.8–195.4 ms with 64 extra Blocks. Preserve that cost, growth in staging and retained hash
copies as risks. No physical display, uninterrupted operation on every device, bulk reconciliation
latency or production carrier choice follows from this result.
