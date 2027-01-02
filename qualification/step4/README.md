# Step 4 collaborative core

[CollaborativeDocument](../../src/carrier/document.ts) is a private headless adapter. It binds
the selected command store to Fugue. The host supplies trusted actor and effect identities and
a finite allowance on each submission. The adapter derives human attribution, preserves verified
copy and restore material and applies the [raw profiles](../../docs/INLINE_CONTENT_PAYLOADS.md#6-rawcoarse-media-representation-boundary).
Captures address retained observations, ahead of Step 5 permanent History. A native checkpoint
is for cloning and reconciliation. Incremental receive handles ordinary typing and observations.
Use checkpoint reconciliation for structural or replacement changes.

The [combined regressions](../../src/carrier/document.test.ts) exercise the selected configuration.
The [browser regression](document.browser.test.ts) uses Chromium's native codecs and checks each
clipboard allowance. The [private regression entry](../../src/carrier/regression.ts) keeps the
shared record, recovery, allocator and editor fixtures on the same implementation. Automerge and
alternate allocators remain in qualification to reproduce the Gate B comparisons and controls.

## Allocation diagnostic

Run `node scripts/step4-open.mjs` separately from the paired timing campaign. For each of three
rounds the first page builds the large history (insert and erase 100,000 units) and opens two
writers. A fresh page opens two writers from exactly the same saved bytes without building
the base. Each page then measures 100 consecutive attributed single-unit insertions on one writer,
separately from opening. Both phases check projected text. Chromium samples allocations at a
32,768-byte interval including objects collected during the phase. Sum sample weights by the nearest
script on the stack. Anonymous frames inherit their parent. These experimental diagnostics belong
to this fixture and can be revised with the method. They set no admission or acceptance threshold.

On Linux, AMD EPYC 9V74, Node 24.19.0 and Chromium 156.0.8078.4, median sampled allocations in
decimal MB were as follows. The baseline used the same driver on `70a9b5d` with the original
integrated Yjs fixture. The Step 4 run uses the selected configuration. Medians are independent.

| Phase                  | Total before | Total after | Source index before / after | Protocol before / after | Record codec before / after |
| ---------------------- | -----------: | ----------: | --------------------------: | ----------------------: | --------------------------: |
| Build and open         |      1301.14 |      296.11 |             928.86 / 189.05 |          319.91 / 48.18 |               26.25 / 20.81 |
| Fresh open             |       997.92 |      230.82 |             633.82 / 138.10 |          310.87 / 46.60 |               19.91 / 16.60 |
| Edits after build      |        21.96 |       19.52 |                 1.35 / 0.95 |                   0 / 0 |                 8.60 / 6.11 |
| Edits after fresh open |        23.93 |       22.38 |                 1.02 / 1.38 |                   0 / 0 |                10.18 / 7.71 |

For fresh-page edits the median weights directly attributed to yjs.js, yjsNativeDocument.ts
and yjsByteStore.ts were 0.62, 0.10 and 0.07 MB before and 0.43, 0.04 and 0.16 MB after.
Bundled library chunks and sampling error limit attribution. Zero means no sample. The fixture
ran alongside other checks, so elapsed times cannot establish a latency improvement.

Projection now indexes explicit branches and erasure masks by run. Adjacent source offsets compete
with insertions only at actual anchors. Cold AVL construction skips undo closures, and local range
erasure journals one reversible batch. Record commitment normalizes once and incoming canonical
bytes still require exact comparison. The diagnostic measures allocation volume, leaving retained
heap, garbage collection timing and key-to-frame latency to separate observations.

## Continuous typing

Use the [paired input protocol](../step3/comparison/README.md#paired-browser-input) with the
[selected store](../../src/carrier/selected.ts) on the integrated Yjs side. Keep all seven journals,
including failures. Functional checks and smaller allocation samples cannot close the
[continuous typing gate](../../SCAFFOLDING_PLAN.md#continuous-typing-optimization-and-acceptance).
Leave Step 4 open until repeated uninstrumented feedback, queue and recovery evidence passes.

### First local runs

The first [candidate](https://github.com/benoit-gl/coedit/commit/876a7cccb756eaf717a77bd289d66215757244e1)
used the same tree as the local measurements. Each completed history has 5,400 measured actions per
carrier across both cadences, orders and all three delivery modes. The counts below sum
`missingFrames` across non-warmup runs. The late-issue column counts missing Yjs frames where
`issuedAt - scheduledAt` was already at least one full cadence in the driver journal.

| History  | Yjs missed | Automerge missed | Yjs first keys missed | Yjs already issued late |
| -------- | ---------: | ---------------: | --------------------: | ----------------------: |
| baseline |        121 |              152 |                     0 |                      24 |
| large    |        295 |              346 |                     1 |                      66 |
| single   |        216 |              148 |                     1 |                      50 |

This fails the feedback requirement. Both paths saw delays before dispatch in this Cloud instance.
The counts alone cannot attribute the remaining interruptions to the carrier. The local `many`
job was interrupted before modifying the checkout. Keep its incomplete journal separate from
the three completed histories and the [seven-runner comparison](https://github.com/benoit-gl/coedit/actions/runs/53286385797).

### Paired campaign before the history optimization

The [audited rows](evidence/initial.csv) cover all 84 measured bursts per carrier at head
`876a7cc` and integration commit `7e6050b`. The [local rows](evidence/local.csv) above have
a separate host and scope. Recompute the CSVs with the [journal audit](../step3/comparison/README.md#paired-browser-input).
Each job recorded clean sources, Node 24.24.0, Chromium 156.0.8078.4, Yjs 13.6.32,
Automerge 3.4.1 and its own runner profile. Keep comparisons within pairs.

Yjs missed **one of 37,800** measured frames. Automerge missed none. In the history job,
`burst-12.json`, Backspace at zero-based index 110 was issued 0.93 ms late. It waited
57.66 ms for dispatch during a 110.4 ms animation frame. Publication took 14 ms, and the
next Delete superseded the revision. This was the second 60 ms peer repetition with
1,020 prior edits. The journal does not identify a collection or a carrier-specific cause.

Both paths completed publication, attribution, recovery and convergence checks. Neither missed a first
key or an incoming frame. Maximum dispatch depth was one and maximum publication depth was two on Yjs.
Yjs storage peaked at three in every quarter. Its final drain took at most 64.1 ms. The largest
operation/cadence feedback p90 and p99 upper bounds were 16.2 and 16.9 ms on both paths. No local
publication crossed the input interval under the experimental 2× or 3× scenarios. One Automerge
receipt-to-refresh interval crossed at 3×. These checks leave the observed interruption unresolved.

### Reopening retained history

Run `node scripts/step4-open.mjs --history` to substitute 1,020 preceding single-unit edits in the
allocation diagnostic. In three rounds before and after reusing verified records and the validated
Origin index, median sampled MB fell from 690.49 to 482.34 for build and open, 521.58 to 354.49
for fresh open, and 20.71 to 15.53 for 100 edits after fresh open. Fresh-open samples directly
attributed to the record codec fell from 216.40 to 68.86 MB. As above, these samples do not measure
frame continuity. A new uninstrumented campaign is required.

Packing and protocol construction reuse only the exact frozen entry returned by the record codec.
A copied object goes through key decoding. Incoming bytes still require canonical validation.
A writer copies its Origin reservations from the validated union. Independent writers retain
separate mutable indexes.
