# Full-carrier load and merge qualification checkpoint

The original 5,000-edit run exhausted the JavaScript heap on the second load. Limiting draft-proxy retention
to one first-level trie branch let the revised run complete that load, capture, materialize, and restore.
The revised run still exhausted the heap on peer load, before inbound merge. The complete long-history
lifecycle and Merge 10 eligibility remain open.

## Source and method

The original runtime is `0ec1b5981af0656c7a3941734100eef1925df312`. The revised runtime and first regression
test bind to staged tree `1fb36eef117a58deb49db24f5306445405f011ab`. The added deterministic metadata-winner
fixture changes only a test. The measured runtime hashes also match the tree used for the ordinary-work
observations. The carrier still uses the same pinned Automerge 3.4.1 layout and public APIs.

All lifecycle runs used Linux, Node v24.19.0, a four-CPU quota, a 16 GiB cgroup memory limit, and a V8 heap
limit of 2,348,810,240 bytes. Each fresh carrier authors separate alternating insert/delete commands against the
same 1,024-unit ASCII fixture. Identifiers are newly generated per run. The cases match the historical profile
and heap limit. They use fresh input bytes and this machine's configuration.

The 5,000-edit runs add synchronous markers around load, capture, materialization, restore, and merge.
The revised 500-edit run uses those markers too. The monitor samples process RSS and reports the reaped
child process maximum. Other verification ran alongside the long cases. Phase durations describe these runs
only. They do not isolate the cost of one source change or constitute a controlled timing comparison.

| Case                  | Scope completed                                                                 | Lifecycle load | Inbound merge | Child max RSS |
| --------------------- | ------------------------------------------------------------------------------- | -------------: | ------------: | ------------: |
| Original, 500 edits   | Full lifecycle, exact text and Origin                                           |         5.38 s |       18.35 s | 1,053,928 KiB |
| Revised, 500 edits    | Full lifecycle, exact text and Origin                                           |         4.87 s |       13.26 s |   647,392 KiB |
| Original, 5,000 edits | Initial load and warm edit oracle, then V8 OOM during lifecycle load            |              — |             — | 2,779,032 KiB |
| Revised, 5,000 edits  | Second load, capture, materialization and restore, then V8 OOM during peer load |       228.45 s |             — | 2,872,240 KiB |

Both failed workers terminated with SIGABRT at the same configured heap limit. The revised worker entered
peer load with about 1.88 GB of JS heap in use. The phase journal does not locate the individual allocation
or measure native memory separately. The 5,000-edit revisions both retain the original warm-edit and
explicit lifecycle topology, including coexisting carriers. Neither reaches the following-edit or retained
material oracle after inbound merge. The heap setting belongs to the experiment and defines no admission rule.

## Ordinary edits and recovery

The separate [ordinary journal](ordinary.jsonl) preserves exact text and Origin outcomes for different target
lengths, unrelated Blocks, unrelated text and opaque payloads, and independently varied Origin and source
boundaries. The selected warm counters observed no cold activation or document snapshot, and every additional
ordinary edit built at most one source unit. The seeded target cases covered 1,024, 10,000 and 100,000 units.

Recovery from 2, 8 and 24 native heads preserved exact attributed text across forward and reversed merge order.
The first one-unit edit after recovery published seven records and a 953-byte manifest in each case. The index
visited 7, 9 and 12 paths, respectively, and built one source unit without cold activation. Independent
effect-only and unrelated Block-placement histories at 0, 24 and 96 commands likewise used seven records,
a 953-byte manifest and five index visits. These are selected adapter counters with a small ASCII target.

The reopen regression also checks preservation of both concurrent branches, a single resulting native head,
the following ordinary edit, and refusal of a forged semantic-root write. A fixed-actor fixture forces the
first causal dependency to lose a concurrent descriptor. It checks the actual native winner through merge,
reopen, and the next ordinary edit. Additional disjoint cases remain available in the semantic and browser suites.

The [native publication journal](native-publication.jsonl) uses the documented separate V8 call and memory
trace modes. Each pair uses the same source and installed native binding, with four and 128 genuinely authored
unrelated commands. The original script checks post-publication reopen, target text and Origin, and the full
carrier snapshot.

The four-command point recorded 2,253,063 WASM function entries and the 128-command point recorded 2,129,938.
Both completed the reopen oracle. The separate four-command memory point completed with 13,825,814 loads and
10,325,579 stores. The 128-command memory worker was stopped before the publication marker after the
long-history lifecycle blocker was established. It has no verified memory comparison.

The traces observe a real native publication but exclude preparation, source-index replay, activation, and
the subsequent semantic verification. They describe the instrumented operations in those intervals. They do
not establish a general native-work bound or complete the failed lifecycle.

## Reproduction and archive

The [lifecycle journal](lifecycle.jsonl) retains the profile and phase rows, fatal console output, and the
monitor's start, exit, sample count, and maximum. The [ordinary journal](ordinary.jsonl) preserves case output
with shared source hashes recorded in the lifecycle and native publication headers. Full point-by-point RSS
logs and regenerated native fixtures remain outside the repository. Their archival omission does not alter
the observed exit or last completed phase.

Copy [the monitor](observe.py.txt), [phase harness generator](trace_harness.py.txt), and
[warm-boundary runner](warm-boundaries.mjs.txt) outside the repository with their final `.txt` suffix removed.
Run these commands from the repository root with writable output paths. The original 500 case used the
unmodified committed runner, which is the monitor's default when no harness path is supplied.

```text
python3 /path/to/trace_harness.py
python3 /path/to/observe.py same-gap-history-5000 /new/output /path/to/phase-harness.mjs
node /path/to/warm-boundaries.mjs /new/warm-boundaries.jsonl
npm run step3:native-publication -- --mode calls --sizes 4,128 --out /new/native-calls
npm run step3:native-publication -- --mode memory --sizes 4,128 --out /new/native-memory
```
