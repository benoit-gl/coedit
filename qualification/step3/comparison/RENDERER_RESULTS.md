# Unit 11b local typing stalls

**Both integrated editors stalled during major garbage collection.** In this
[single job](https://github.com/benoit-gl/coedit/actions/runs/53238900560/job/164869307517),
each of eight Chromium long animation frames contained a main-thread V8 major collection.
The collector occupied 75–96% of each long frame. All three keys that lacked distinct feedback
were issued **during** two of those collections on Yjs. Automerge showed the same mechanism.
Bare ProseMirror also collected garbage, with much shorter pauses.

This identifies a shared cause of the observed delays before keydown. It does not establish
that either library alone, or a particular shared allocation, triggered a collection.
The frequency and cost can still depend on the carrier. The earlier
[four-editor run](FOUR_WAY_RESULTS.md) missed an Automerge frame and had no main-thread trace.
Keep those observations separate.

## What happened to the keys

The [diagnostic](README.md#local-renderer-diagnostic) ran 3,600 measured keys per editor on
one runner, with 60 ms between inputs. Each row below covers 1,800 keys, including 1,400 edits.
The two starting conditions had 1,020 earlier edits or a preceding insertion and deletion of
100,000 UTF-16 units. Both restored the same visible text. No incoming changes ran during typing.
All editors preserved every key and both selection endpoints. Both integrated paths passed
publication, attribution, convergence, IndexedDB recovery and reopen checks.

Times are milliseconds. Dispatch wait runs from driver issue to the page's keydown listener.
Both ranks use all 1,800 waits in the row and the nearest-rank method. The last column measures time between
animation callbacks. Each callback precedes paint. A missed revision was superseded before a
matching callback, even though the edit was recorded.

| Editor           | Write schedule | Missed | Long frames | Median wait | p99 wait | Max wait | Max callback gap |
| ---------------- | -------------- | -----: | ----------: | ----------: | -------: | -------: | ---------------: |
| Bare ProseMirror | Normal group   |      0 |           0 |        0.73 |     1.43 |     3.15 |             20.8 |
| Bare ProseMirror | Held group     |      0 |           0 |        0.73 |     1.85 |     5.13 |             21.4 |
| Yjs              | Normal         |      1 |           3 |        0.70 |     2.13 |    91.48 |            110.1 |
| Yjs              | Held           |      2 |           3 |        0.70 |     2.30 |   135.21 |            164.1 |
| Automerge        | Normal         |      0 |           1 |        0.67 |     1.96 |    37.06 |            102.1 |
| Automerge        | Held           |      0 |           1 |        0.74 |     1.78 |    20.16 |             62.3 |

- In [burst 13](evidence/unit11b/stalls/stalls.csv), after the large edit with writes held,
  the driver issued Backspace and Delete 10.13 and 69.95 ms into a 144.56 ms collection.
  The page received them 0.78 and 7.78 ms after it ended. Publication took 6.5 and 2.2 ms
  from keydown. The next selection action arrived before either got a matching callback.
- In burst 31 with normal writes, the driver issued a letter 0.97 ms into a 91.70 ms collection.
  The page received it 0.75 ms after collection ended. Publication took 5.4 ms.
  Backspace reached the page 0.4 ms after publication. No earlier transaction was outstanding
  when that collection started.
- In burst 35, a selection replacement on Automerge waited 37.06 ms for keydown during
  a 76.36 ms collection. The callback still preceded the next scheduled input.
  Where a key falls within a pause affects whether it misses a frame.

The driver issued all three missed keys within 0.71 ms of schedule. The maximum dispatch
backlog reached three keys in burst 13 and returned to one in the last quarter.
No observed local callback came after the next deadline. The largest
[per-operation](evidence/unit11b/stalls/operations.csv) p90 and p99 upper bounds from keydown
to callback were 16.0 and 16.8 ms. Those ranks do not capture the time waiting for keydown.

## What occupied the renderer

Each long frame contained one `MajorGC` event with `V8.GCFinalizeMCReduceMemory` under an
incremental marking task. None of those eight major collections overlapped the call to
`applyOrdinaryChange` or its nested native publication. The overlap column in the
[windows](evidence/unit11b/stalls/windows.csv) includes additional GC events and counts
nested spans once. For the table, select only the `MajorGC` span inside each `long` window.
The two phase columns are nested within that span. Times are milliseconds.

| Burst | Editor    | History     | Writes | Long frame | Major GC | Heap epilogue safepoint | Full array buffer sweep |
| ----: | --------- | ----------- | ------ | ---------: | -------: | ----------------------: | ----------------------: |
|     7 | Yjs       | 1,020 edits | Normal |       62.3 |    58.92 |                   18.63 |                   25.29 |
|    13 | Yjs       | Large       | Held   |      164.0 |   144.56 |                  120.33 |                    1.37 |
|    17 | Automerge | Large       | Held   |       62.1 |    48.30 |                   37.92 |                    1.00 |
|    18 | Yjs       | Large       | Held   |       79.4 |    73.67 |                   63.57 |                    1.25 |
|    25 | Yjs       | 1,020 edits | Held   |       69.9 |    66.76 |                   21.52 |                   28.37 |
|    31 | Yjs       | Large       | Normal |      110.0 |    91.70 |                   72.50 |                    1.50 |
|    35 | Automerge | Large       | Normal |      101.9 |    76.36 |                   58.55 |                    1.43 |
|    36 | Yjs       | Large       | Normal |       51.9 |    47.81 |                   36.34 |                    1.21 |

Across the measured drives, counting only major collections wholly between the first
deadline and last matching callback, bare ProseMirror had 12 with maximum 3.86 ms,
Yjs 22 with maximum 144.56 ms and Automerge 14 with maximum 76.36 ms.
The traces show substantial renderer CPU within the long tasks. Thread CPU accounting
can slightly exceed elapsed time. No individual cause is inferred from the difference.

**IndexedDB writes were unnecessary for the pauses.** Each held burst delayed all 350 writes
until after the end mark. Four long frames still occurred, including two missed keys.
Both integrated paths drained the expected 350 pending writes per burst and recovered the
journal. Maximum drain from the final scheduled input was 87.3 ms with writes held and
17.3 ms with normal writes across the integrated paths. The bare control never wrote.
Holding updates retains additional memory and delays durability. It is solely a diagnostic.
The result cannot exclude an effect from earlier storage, update extraction or retained bytes.

## Processing headroom

The table shows the smallest spare interval at **2× / 3×** synchronous cost, in milliseconds.
Each integrated row uses 1,400 edits. Apply and native publication nest inside publication.
Do not add columns. All [other measured stages](evidence/unit11b/stalls/processing.csv)
also fit. Dispatch wait, GC outside dispatch, frame scheduling and storage remain unscaled.

| Editor    | Writes | Keydown to publication |       Apply | Native publish | Keydown through view update |
| --------- | ------ | ---------------------: | ----------: | -------------: | --------------------------: |
| Yjs       | Normal |            49.0 / 43.5 | 51.4 / 47.1 |    54.4 / 51.6 |                 47.4 / 41.1 |
| Yjs       | Held   |            47.0 / 40.5 | 49.6 / 44.4 |    53.6 / 50.4 |                 46.6 / 39.9 |
| Automerge | Normal |            46.4 / 39.6 | 48.8 / 43.2 |    52.6 / 48.9 |                 44.4 / 36.6 |
| Automerge | Held   |            47.6 / 41.4 | 50.6 / 45.9 |    54.0 / 51.0 |                 46.0 / 39.0 |

For each of eight matched repetitions, subtract corresponding edit durations before taking
the nearest-rank median. Yjs minus Automerge ranged from −0.5 to 0.0 ms through publication,
−0.5 to −0.1 ms for apply and −0.5 to −0.2 ms for native publication. The six complete
[frame comparisons](evidence/unit11b/stalls/differences.csv) varied in both directions.
The other two lack a complete paired frame sample. Synchronous speed alone cannot account
for uninterrupted feedback.

## Separate allocation samples

To locate allocation pressure, sample both integrations and the bare view on a second
machine. Use this run for allocation **only**. Sampling changes the collector's behavior.
Its wall times and any missed feedback remain in the separate journals and do not enter
the hosted comparison. A sampled allocation indicates where an object was allocated.
It cannot identify the objects reclaimed during a particular collection on another host.

Both integrations allocated substantially more than the bare editor during typing.
Across four 450-key drives per editor, **54.5% of the sampled byte estimate on Yjs
and 52.9% on Automerge** came through shared record processing. These percentages divide
summed `codec` bytes by summed `total` bytes in the measured drives. They identify common
work to isolate. They do not say what fraction of a pause each allocation caused.

Estimated allocated MB (decimal), first / second repetition, excluding warmups.
These are cumulative JavaScript allocation estimates. They exclude costs such as
Wasm linear memory and cannot measure retained size or peak memory.

| Starting condition | Editor           |              Open |       Drive | Shared record work in drive |
| ------------------ | ---------------- | ----------------: | ----------: | --------------------------: |
| 1,020 edits        | Bare ProseMirror |         1.6 / 2.1 |   2.4 / 2.3 |                       0 / 0 |
| 1,020 edits        | Yjs              |     542.8 / 548.0 | 78.5 / 76.6 |                 34.6 / 34.6 |
| 1,020 edits        | Automerge        | 3,074.9 / 3,067.5 | 80.1 / 77.5 |                 32.6 / 32.1 |
| Large              | Bare ProseMirror |         1.9 / 2.2 |   2.6 / 2.8 |                       0 / 0 |
| Large              | Yjs              |     894.5 / 992.4 | 81.2 / 81.4 |                 59.6 / 44.4 |
| Large              | Automerge        | 1,311.8 / 1,292.5 | 85.6 / 83.7 |                 59.2 / 49.2 |

Opening the two peers after the large edit allocated an estimated **682–701 MB** in just the
shared source index and projection modules combined on each candidate. Both reconstruct the
earlier material even though the visible text is short. Opening the long history showed a
different effect. Stacks through the Automerge JavaScript module accounted for about 2.46 GB
per open in this two-peer fixture. Total allocation alone does not predict collection pauses.
The timing run had more long frames on Yjs.

### Allocation method and limits

Use the [same schedule](../../../scripts/step3-stall-trace.mjs) filtered to normal writes.
Keep one page per editor per history, the warmup, the two orders, the original input tape,
normal journal writes, replay and semantic checks. Use the unwrapped native publisher and
no Chromium timeline trace. On each active page enable the DevTools HeapProfiler. Sample
two phases independently with these calls surrounding each phase.

```js
await cdp.send("HeapProfiler.startSampling", {
  samplingInterval: 32768,
  includeObjectsCollectedByMajorGC: true,
  includeObjectsCollectedByMinorGC: true,
});
await phase();
const { profile } = await cdp.send("HeapProfiler.stopSampling");
```

- `open` covers fixture start and preparation for the driver, including loading and
  mounting **two** integrated peers. Only the warmup builds the base. `drive` covers
  the same paced drive plus two animation callbacks. Sample heap usage immediately
  before starting and before stopping each profile. Final catch-up, verification and
  recovery occur outside the samples. They can influence the heap in the next repetition.
- In the [allocation rows](evidence/unit11b/allocations/allocations.csv), `n` counts samples.
  Sum V8's `selfSize` byte estimate once per profile node. `sourceIndex` and `protocol`
  select just the nodes in [sourceIndex.ts](../immutableRuns/sourceIndex.ts) and
  [protocol.ts](../immutableRuns/protocol.ts) respectively. `codec` counts the subset
  whose stack includes [record.ts](../immutableRuns/record.ts),
  [packedRecordStore.ts](../immutableRuns/packedRecordStore.ts) or
  `encodeChangeMessageV1` or `decodeChangeMessageV1` in
  [changeMessageRecords.ts](../immutableRuns/changeMessageRecords.ts).
  These are shared operations even when called from inside a native adapter.
- `codecHash` also requires a `lib0_hash_sha256.js` frame. `yjsHex` selects stacks
  through `hex` in [yjsCommandHistory.ts](../immutableRuns/yjsCommandHistory.ts).
  `automergeModule` selects stacks through the optimized `@automerge_automerge.js`
  module. Columns can overlap. They do not partition every allocation.
  `used` and `backing` are separate Runtime.getHeapUsage counters in bytes.
- Development source tree `17fb50bd9741c986d8714811df895af280420167` has the same
  measured code as the hosted revision, with the README protocol added. Linux x64
  6.18.64, AMD EPYC 9V74, five reported logical CPUs, 18,882,637,824 bytes RAM,
  Node 24.19.0, same Chromium, viewport and pinned packages as the hosted run.
- All 18 journals passed the same semantic checks. This heavily instrumented development run
  also had 148 bare, 186 Yjs and 174 Automerge superseded keys out of 1,800 measured inputs
  each, plus seven across the warmups. Keep them separate from hosted timing. Neither the
  host nor the instrumentation was held constant between the two experiments.
- The development archive contains the two Node scripts, 36 profiles and 18 keyboard journals.
  Its SHA-256 is `e3ea1716c9ef86f24df5cff641dc53c920264d08e24ef08b0065c710ecca7798`.

## Disposition

**The tested paths still fail the feedback criterion.** The immediate interruption is a renderer garbage collection pause
on both integrated paths. Moving IndexedDB transactions alone would leave this mechanism
in place. Switching to Automerge would still expose the user to it. Neither the smaller
Automerge miss count here nor Yjs's faster publishing in the
[earlier pairs](UNIT11B_RESULTS.md) resolves the mandatory feedback failure.

First isolate the cost of reconstructing the source index and projection after the large
edit. Compare a fresh reader opening an already saved base with the existing page that
also builds the base and checks recovery between repetitions. Then isolate shared record
processing during typing. Retest any proposed change with the original uninstrumented
workload in the [Step 4 optimization unit](../../../SCAFFOLDING_PLAN.md#continuous-typing-optimization-and-acceptance).
This investigation selects no carrier or scheduling policy.

## Hosted evidence

- [Workflow run](https://github.com/benoit-gl/coedit/actions/runs/53238900560), attempt 1.
  [Journals](https://github.com/benoit-gl/coedit/actions/runs/53238900560/artifacts/18441732475)
  and [raw traces](https://github.com/benoit-gl/coedit/actions/runs/53238900560/artifacts/18442121877)
  have 90-day retention. The raw audit matched every duration event retained for the marked
  thread. All 36 journals and 157 source entries matched their digests, as did the installed
  Automerge JavaScript and Wasm files. See the [method](README.md#local-renderer-diagnostic).
- Base `32ac39145f42ddcad199f94ed6e785d2e824a559`, PR head
  `a65f756be63d9321de66e3146940cc12b650c33f`, clean test merge
  `3230697aed628039d3c7de4e8032a795e1e925c3`. Linux x64 7.0.0-1024-azure, AMD EPYC 9V45,
  four logical CPUs, 16,759,398,400 bytes RAM, Node 24.24.0, Chromium 156.0.8078.4,
  1,000 × 640 viewport. Playwright 1.64.0, Vite 7.3.6, Yjs 13.6.32, lib0 0.2.117,
  Automerge 3.4.1, Fugue 3.0.0, ProseMirror model 1.25.12, state 1.4.4 and view 1.42.6.
- [Individual bursts](evidence/unit11b/stalls/absolute.csv) show 59.88 Hz median callback rate
  and driver calibration round trips of 0.281–0.430 ms. The
  [trace alignment](evidence/unit11b/stalls/traces.csv) discrepancy stayed below 0.16 ms
  including the twelve 27-key warmups. Treat sub-millisecond differences across clocks cautiously.
  To locate a span in the journal, add the first element of each `trace.tasks` tuple divided
  by 1,000 to `trace.start`. The next two elements are duration and thread CPU in microseconds,
  followed by name and detail. For the GC table use `MajorGC`, `V8.GC_HEAP_EPILOGUE_SAFEPOINT`
  and `V8.GC_FULL_ARRAY_BUFFER_SWEEP`. Count overlapping intervals once per column.
- Journals archive SHA-256 `8d9831dcbb02c06e8a24823128598a302d62c1be88842ff6734af3f1d991d8be`.
- Original traces archive SHA-256 `6d49b75593e189095ce7af46da57f5a895fd2484b41d5ea96510a33f48c214bb`.
- Summary SHA-256 `cc40e671a50c1e2aa6e9ea21e370ae6a09ee74f5b8aa10debfe85eefa87b672c`.
- Source manifest SHA-256 `e7d0f52397e422381fc974b1c5da71f39c514881e041d175a4f4d3ddf571236a`.
