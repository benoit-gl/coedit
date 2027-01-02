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
