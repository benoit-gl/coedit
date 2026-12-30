# Unit 11 measurements

See the [requirements and eligibility record](UNIT11_RESULTS.md) for the dispositions.
The implementation below is the comparison baseline. The evidence summaries and index updates
follow the run and do not change the measured adapters, fixtures, runner or profile.

## Reproduce the campaign

[PR 72](https://github.com/benoit-gl/coedit/pull/72) on base
`32ac39145f42ddcad199f94ed6e785d2e824a559` used implementation
[1db30ed](https://github.com/benoit-gl/coedit/commit/1db30edf92540084b7e7717e5b13bb9fe11bc03a).
Actions checked out test merge `4442399140ba6fe14d1b6f7100ebcc86dc140272` in
[run 52801759053](https://github.com/benoit-gl/coedit/actions/runs/52801759053).
Use the full [workflow](../../../.github/workflows/step3-comparison.yml) job named `compare`.
The [first execution](https://github.com/benoit-gl/coedit/actions/runs/52800175268)
predates the additional common cases and is excluded. Parallel job and desktop timings are excluded.

In a clean checkout with no existing evidence output, use the [campaign instructions](README.md#unit-11-campaign).
Run `npm run bootstrap` then `npm run step3:qualification`. Install the Playwright system dependencies
as in the workflow where required. This run used
[profile v1](https://github.com/benoit-gl/coedit/blob/1db30edf92540084b7e7717e5b13bb9fe11bc03a/qualification/step3/comparison/profile.json).
Keep `runner.json`, the child logs and per-stage files together. Check exit codes, expected stage
order, incomplete markers and individual worker outcomes. A timeout, resource failure or unclassified
process exit is a missing observation, distinct from deliberate atomic refusal. An interrupted process
can leave the last stage unfinished. Only completed output can support a numerical comparison.

On 2026-12-30 from 17:24:42 to 17:32:35 UTC all 15 stages completed in order on a clean
checkout. The [artifact](https://github.com/benoit-gl/coedit/actions/runs/52801759053/artifacts/18261952704)
is `step3-qualification-evidence`, SHA-256
`8b582e34d9b2bc6c0d1e0935aede5ecb09cd6e7be33a03582e446b24a72a4b3b`.
It can expire. The same campaign passed 931 Node tests and 143 Chromium tests. All 30 fresh
history processes completed. The [ordinary CI run](https://github.com/benoit-gl/coedit/actions/runs/52801758995)
is separate from these timed stages.

The hosted x64 Linux runner reported kernel 7.0.0-1021-aws, Intel Xeon 6975P-C, four logical CPUs
and 16,463,368,192 bytes of RAM. It used Node 24.24.0, Vite 7.3.6, Playwright 1.64.0,
headless Chromium 156.0.8078.4, Yjs 13.6.32, Automerge 3.4.1, fractional-indexing 4.0.0,
Fugue 3.0.0, ProseMirror state 1.4.4 and view 1.42.6. Stages share the host and checkout,
with separate processes and no dedicated CPU guarantee. Host scheduling, GC, WASM startup,
prior samples and fixed stage order can affect the results.

## Intervals and summaries

All times are milliseconds. The linked CSVs retain the tested shapes. Blank fields mean the
interval was inapplicable or unreported. Times are rounded to four decimals. Unless labeled otherwise,
summary values are medians within the listed case. Summaries from the harness keep its reported
percentiles. Additional medians use the central value or midpoint. Nearest-rank p95 with five or
eight samples is the maximum. Treat these as observations of variation, without inferring a tail
distribution, safe capacity, or universal hardware guarantee. Warm-ups are excluded.

- [Paired workloads](evidence/unit11/paired.csv) use the [interval definitions](README.md)
  and one warm-up before five alternating samples unless overridden. Content and attributed
  history grow separately. Repeated ASCII compresses easily. Insert and project includes encoding.
  The isolated Loro rows measure native cursor and tree operations with different contracts.
- [Attributed history](evidence/unit11/history.csv) uses five fresh processes per carrier and count,
  no warm-up, alternating order and a 300 s timeout per worker. One initial character grows by one
  insertion per unique actor/effect. Report total edit loop, separate final encode and process wall
  time. Peak RSS is the maximum process high-water mark across trials, including startup and save.
  These effects approximate Contribution growth. They do not implement first-class History.
- [Snapshot versus targeted](evidence/unit11/snapshot.csv) uses eight trials with the cold first
  operation separate from the steady ten-edit batch mean after ten warm-up edits. Transition
  and following-edit intervals are separate. [Ordinary commands](evidence/unit11/ordinary.csv)
  use two warm-ups and five samples of the [eight-command sequence](ordinaryEditComparison.ts)
  through synchronous publication, interleaving variant order on a common candidate seed. Report
  the median and p95 of per-trial means plus slowest individual command. Loading, activation and
  post-check encoding are outside each command. The combined shape has 10,000 target units,
  20 Blocks, 20 unrelated texts, four 4,096-byte opaque values, 32 Origins and 100 attributed pairs.
- [Mounted Chromium](evidence/unit11/mounted.csv) keeps each source distinct. Workloads and
  feedback use driver or dispatch enclosing synchronous apply. Ordinary uses canonical apply
  as the inner interval, with separate projection and dispatch medians. The [reference](BROWSER_REFERENCE_PROFILE.md)
  uses publication inside driver or dispatch and three paired samples after one warm-up. Other
  rows use five after two. Downstream isolation records two edits while callbacks wait, including
  the animation callback interval. Inner and outer times overlap. Do not sum or treat as paint.
- [Payload](evidence/unit11/payload.csv) separates the [admission](ADMISSION_BOUNDARY_PROFILE.md)
  copy and codec costs, publication of a whole batch, insert/delete and encoding. Compare equal size,
  fragment and operation counts. [Structure](evidence/unit11/structure.csv) includes the per-trial
  sum of repeated moves and each merge direction. [Range](evidence/unit11/ranges.csv) separates
  building every holder from resolving one. [Position](evidence/unit11/positions.csv) means are
  total serialized position lengths divided by run size, summarized across trials. Maxima take
  the largest observed position. The [three stress probes](STRUCTURE_ALLOCATOR_RANGE_PROFILE.md)
  and payload workload each use three samples after one warm-up with alternating or rotating order.
- [Mixed history](evidence/unit11/mixed.csv) and [fan-in](evidence/unit11/fanin.csv) each use three
  samples without warm-up. The former alternates candidates, the latter runs Yjs before Automerge.
  [Mixed intervals](HISTORY_REPLACEMENT_LIFECYCLE.md) split edits around a midpoint capture.
  [Fan-in](REPLACEMENT_FANIN.md) includes materializing every captured alternative. Process peaks
  include previous work. [Retained states](evidence/unit11/retained.csv) are single checkpoints
  in one growing process per candidate with four visible units at each checkpoint. Retain every
  tenth effect and reload at 20, 100 and 200. These cold or sequential timings characterize growth only.
- [Command bytes](evidence/unit11/commands.csv) uses [immutable runs](IMMUTABLE_RUN_PROFILE.md)
  with ten shapes, full replay, three warm-up and five measured operations per mode. Each shape
  has a single lifecycle observation. RSS is the process reading at that point. The inner
  canonical command and headless editor variants have different scopes from the paired Yjs
  and Automerge probes. No checkpoint or desktop latency is inferred from this run.

## Observations

Yjs generally did less synchronous work in the paired cases below. Integrated Automerge
encoded less data in these fixtures, including highly compressible content. These are the
original integrated adapters. The command-byte implementation has its own measurements below.

| Workload                                                   | Yjs ms | Automerge ms |
| ---------------------------------------------------------- | -----: | -----------: |
| 100,000 ASCII units, insert, project and encode            |   0.53 |         1.25 |
| Same target size, encode, reload and project               |   0.39 |        36.42 |
| 100,000 Unicode fixture units, incremental mean command    |  0.041 |         1.08 |
| Combined shape, snapshot mean command                      |   0.77 |         5.58 |
| Combined shape, incremental mean command                   |  0.035 |         1.94 |
| 5,000 attributed effects, total edit loop                  |  1,518 |       41,920 |
| 65,536 units, eight Origins, eight whole text replacements |   0.96 |       266.72 |
| Corresponding opaque batch                                 |   0.22 |       859.59 |
| Eight deletions in the large text-edit batch               |   3.85 |       580.30 |
| 64 siblings, depth eight, move 16-Block subtree            |   0.36 |         5.82 |
| Same shape, mixed operation                                |   0.60 |         3.42 |
| 32 replacement branches, total merge                       |  14.18 |       101.52 |
| 100 mixed effects, reopen                                  |   0.88 |        27.79 |
| Same history, restore then following edit alone            |   0.16 |         1.55 |

The separate 5,000-effect saves took 29.33 and 54.86 ms for 3,744,302 and 620,093 bytes.
Peak process RSS reached 308,388 and 448,180 KiB respectively. At 200 effects with 20 retained
states the encodings occupied 146,043 and 27,101 bytes. Materializing those captures took
0.30 and 0.35 ms. At 32 concurrent replacement branches both retained 33 effects.
The combined structural case occupied 107,961 and 19,814 bytes before merge. These measurements
include retained evidence, not just visible content. The largest independent dimensions were
not multiplied together. This run establishes no joint maximum.

For 1,024 single-member Ranges, construction took 4.50 and 3.90 ms, one initial resolution
0.008 and 0.006 ms. External holders occupied 214,017 JSON bytes. All 54 Range rows reported
zero holder reads during changes, a working positive control and two spans in the crossing split.
All 36 structural rows checked atomic refusal. At 512 narrow insertions the local dense loop took
0.90 ms versus Fugue's 8.12 ms. Local dense traded time for longer maximum positions, 356 versus
221 bytes. Fractional indexing took 1.74 ms with a maximum of 171 bytes and failed parentage.

The 216 payload observations include both replacement and text edits. Among 28 boundary records,
12 controlled refusals preserved state and four normal requests succeeded. Both carriers rejected
invalid positions and malformed native input unchanged. All six mounted surrogate edge cases
refused atomically. Of 86 clipboard cases, 40 validated derivation, 22 used plain imported fallback,
18 fell back before lookup, four kept valid Origin without derivation and two exposed ambiguous
source matches. For eight Origins after reload, lookup and decoding grew from 0.20 to 1.22 ms on
Yjs and 0.04 to 1.03 ms on Automerge as retained text grew from 1,024 to 65,536 units.

Across 270 mounted ordinary samples no canonical dispatch exceeded the experimental 50 ms
calibration. A separate 100,000-unit middle insertion took 36.3 and 33.0 ms through driver
completion, including synchronous apply of 0.7 and 2.5 ms. The reference lifecycle cases kept
writes and deliveries pending across two local edits. Following edits succeeded after inbound
recovery, reload, restore and replacement. Neither workload measured a continuous burst.
Loro 1.16.4 took 0.032 ms for insertion with cursor resolution and 1.11 ms for the 128-input
movable-tree case, including its independent checks. These exclude integrated attribution,
liveness, protected metadata and historical obligations. They cannot rank the candidates.

### Automerge command bytes

All ten shapes completed semantic checks. At 100,000 text units, warm incremental editor median
was 1.06 ms, initial load 412 ms, lifecycle reload 642 ms and capture 280 ms. At 500 same-gap
history edits, warm median was 0.63 ms and initial load 1,176 ms. The final process RSS reading
was 878,268,416 bytes after the preceding cases. It cannot be assigned to the last case alone.

The [lifecycle script](../../../scripts/step3-immutable-runs.mjs) fully encodes a peer after a
single prefix insertion, then calls `mergeEncoded`. The merge alone took **5,749 ms** at 100,000
units and **1,565 ms** with 500 earlier edits. The following edits took 1.65 and 1.34 ms.
Despite the transfer size this is one ordinary edit. Using that synchronous path for routine
delivery would **fail** the feedback requirement. The [desktop path](evidence/immutable-runs/guarded/desktop/README.md)
uses already synchronized peers and native messages. Its measured pass does not extend to
100,000-unit live delivery or to a full-state fallback on each packet.
