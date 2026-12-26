# Native bytes for every authored command

**The earlier payload copies disappeared in the matched runs. Unit 10 remains open.**
A separate native allocation still grows with retained History. A writer can encounter it on a
single character after reopen. It also occurs when the previous edit and the incoming edit have
exactly the same size.

## What the experiment changes

The [new layout](../../../../ORDINARY_EDIT_REPRESENTATION_DESIGN.md#native-bytes-for-every-authored-command)
stores the whole encoded partition of each user command in the native semantic-root write. This
includes one-character edits, restores and commands carrying a deferred join. A 21-byte tag stays
in the change message. Genesis, standalone joins and Version captures keep their existing format.
The [threshold control](../root-bytes/README.md) only does this for more than 8,192 encoded bytes.
Both variants use the same Automerge package. The guarded pair remains the default.

[Focused tests](../../../../../../../scripts/step3-unit10-bytes.test.mjs) check the saved layout,
overwritten bytes and older Versions, mixed-size checkpoint suffixes and both actor orderings.
A small inline command in the new layout fails import, sync and merge even under a later valid root.
The receiver retains its bytes and can continue editing. The old layouts still accept their own
small inline commands.

## Matched typing

The [typing table](typing.csv) records the threshold control (run 0), three processes with
the new layout (runs 1–3) and an additional sweep (run 4).
Each of runs 0–3 has 44 fixtures and 1,416 verified inputs. Independently check text, Origins, ownership,
effects and native heads after live editing and cold replay. Reopening the same writer before
each of six keys isolates the question that the threshold layout failed. Lengths below are UTF-16
units. Prior edits alternate inserting and deleting one character in an unrelated Block. Its visible
text stays unchanged.

The first two numeric results per row give the largest single allocator copy on keys 2–6, in bytes.
The final two give the maximum sum of all native bulk copies on any of those keys. Each maximum
covers five control inputs or fifteen candidate inputs. The maxima can occur on different inputs.

|  Target | Background | Earlier edits | Threshold single | All single | Threshold total | All total |
| ------: | ---------: | ------------: | ---------------: | ---------: | --------------: | --------: |
|     100 |       None |             0 |           26,476 |      4,140 |          86,568 |    64,412 |
|  10,000 |       None |             0 |           20,492 |      4,148 |          84,456 |    64,488 |
| 100,000 |       None |             0 |           20,492 |      4,148 |          80,470 |    64,554 |
|     100 |          1 |             0 |           32,988 |      4,140 |          90,032 |    65,656 |
|     100 |     10,000 |             0 |           26,492 |      4,140 |          87,069 |    65,342 |
|     100 |    100,000 |             0 |           22,500 |      4,140 |          82,844 |    65,032 |
|     100 |          1 |            32 |          128,044 |      4,140 |         278,444 |    66,802 |
|     100 |          1 |           128 |          129,676 |      4,148 |         268,304 |    67,356 |
|     100 |          1 |           256 |          129,764 |      4,148 |         281,078 |    67,790 |

At 128 earlier edits the control moved 129,676 bytes on three of five later keys. All three
samples matched older payloads. With every command in bytes, each adjacent key still authored
3,993 bytes plus the tag. None of the fifteen later keys moved more than 4,148 bytes at once.
In the additional sweep from zero to 512 earlier edits, all ten cases
stayed within that maximum. Those particular History lengths miss the growth cases below.

The 150-key sequences included 1,800 inputs per route across the three runs. The largest single
move fell from 71,892 to 4,180 bytes during live input and from 128,388 to 5,444 after one open.
For the six-key series with a fresh writer on every open, the maximum fell from 129,676 to 8,452.
These observations cover the named workloads only.

## Where the copies remain

### Isolate the change count

The earlier runs varied the amount of History in round numbers. The document also has genesis,
a background command and the target command. Choose 252, 508 or 1,020 alternating earlier edits.
After the first digit there are exactly 256, 512 or 1,024 native changes. All six digits author
3,993-byte scalars. No large prior command, paragraph operation or network exchange is involved.
The [boundary table](boundaries.csv) includes live input, a single open and both series
of repeated opens. The two match columns indicate a unique match with the corresponding
earlier change hash prefix at the expected offset. A zero includes cases without a sample.

The table shows the largest allocator copy in bytes on key 2. Where two runs are listed, the
exploratory run comes first. The large moves above 8,000 bytes had an eight-byte sample at offset
4,096 matching the beginning of change hash 128 (zero-based) among the preceding changes.
On the fresh route the same hash is present in the largest move on
**each of the six keys**, including the keys after the boundary.

| Native changes before key 2 |   Live | Open once | Reopen, same writer | Reopen, fresh writer |
| --------------------------: | -----: | --------: | ------------------: | -------------------: |
|                         256 |  8,196 |     8,196 |       8,196 / 8,196 |        8,196 / 8,196 |
|                         512 | 16,388 |    16,388 |     16,388 / 16,388 |      16,388 / 16,388 |
|                       1,024 | 32,772 |    32,772 |      32,772 / 4,148 |      32,772 / 32,772 |

The 1,024-change reopen with an existing writer did not trigger the same move on the repeat.
It stayed within 4,148 bytes for all six keys. Crossing one of these counts can expose the
copy. The count alone does not guarantee a move.

At 1,024, the largest moves on keys 1 through 6 were 4,148, 32,772, 12,292, 4,148, 268 and
4,148 bytes in continuous input. With a fresh writer each time, the sizes were 32,740,
32,772, 32,804, 32,836, 32,868 and 32,900. The continuous case does not pay for that same
large move on every key. The 12,292-byte move had no change hash match at the sampled offset.
Keep it unattributed.

At 2,048 changes, the exploratory existing-writer run moved 65,540 bytes on key 2. The fresh
writer series moved 65,508, 65,540, 65,572, 65,604, 65,636 and 65,668. Its samples on keys 3–6
matched both hash 128 and hash 2,048. Hash 2,048 identifies key 2 itself. Its copy still appears
on key 6.

### Separate the native clone from registration

The [four-way comparison](native.csv) uses the same match indicators.
The generated-writer path loads the bytes, checks for missing dependencies and uses a native clone
to assign an actor based on the known actor count. The existing-writer path can pass an actor
directly to load. The [native control](../../../../../../../scripts/step3-unit10-byte-forks.mjs)
separates these variables using a known actor. At each size, load exactly the same native bytes
four ways. Cross the existing author or a fresh author with a direct load or a load followed by
a clone with the same actor. Write two distinct 4,000-byte scalars without an intervening open.
Verify the registration counter, both new changes and the complete sequence of earlier change
hashes after another load. This control has no Coedit validation or projection.

Each entry below is the first write's largest allocator copy in bytes. For these sizes, the
existing and fresh actors produced identical maxima within each column. Only the latter registered.

| Prior changes including genesis |  Direct |  Cloned |
| ------------------------------: | ------: | ------: |
|                             512 |  16,388 |  16,388 |
|                             513 |   4,044 |  16,420 |
|                           1,024 |  32,772 |  32,772 |
|                           1,025 |   8,196 |  32,804 |
|                           2,048 |  65,540 |  65,540 |
|                           2,049 |  16,388 |  65,572 |
|                           4,096 | 131,076 | 131,076 |
|                           4,097 |  16,388 | 131,108 |

In these rows, the large moves at the powers of two and after a clone have size
`32 × prior changes + 4`. At 4,096, the two samples at 4,096 and 65,536 match the prefixes
of native hashes 128 and 2,048. No sample on the second write matches an older hash.
The observations are consistent with moving a contiguous array of 32-byte change hashes.
The samples identify neither the full contents of a move nor the reason for each allocation.

### Disposition under verification §6.6

1. **Once only.** Continuous typing shows occasional growth. Repeated fresh opens can move
   the same earlier hash on every first edit. The clone control reproduces this with registration
   absent, so the first-use exception cannot account for the whole cost.
2. **Proportional to the previous edit.** Doubling the retained change count doubled the main
   copy to within four bytes even with identical adjacent edit sizes. Live input alone is enough
   to fail this condition.
3. **Later edits.** Existing writers moved past the large hash copy in these short sequences.
   Fresh writers after repeated opens did not reliably return to the small control cost.

Allowing occasional growth on an amortized basis would change the
[criterion](../../../../../../../docs/MVP_VERIFICATION_PLAN.md#66-performance-qualification).
That would still leave repeated first edits after cloning and ordinary remote feedback to resolve.

## Ordinary peer delivery

The [delivery table](delivery.csv) covers both layouts with 18 fixtures and 90 measured
intervals each. Each fixture opens through the checkpoint adapter,
types twice, receives one insertion and types twice more. Both writer modes passed the live and cold
oracles. Each receipt used projection and one native fork. The observed application-level counters
recorded no enumeration or copying of unrelated IDs. The native measurement still sees substantial
work during receipt.

The table gives total native bulk copy operands in bytes for an existing writer. Only the two
receipt columns compare layouts. Local columns use the all-command layout.

| Earlier same-gap edits | First local | Second local | Threshold receipt | All receipt | First after | Second after |
| ---------------------: | ----------: | -----------: | ----------------: | ----------: | ----------: | -----------: |
|                      0 |      67,305 |       66,717 |           398,497 |     459,524 |      72,692 |       57,504 |
|                     64 |      59,637 |       66,635 |           875,116 |     802,183 |      72,875 |       66,325 |
|                    512 |      65,209 |       61,851 |         3,276,249 |   3,165,821 |      69,734 |       61,716 |
|                  1,024 |      72,373 |       57,987 |         5,925,982 |   5,958,117 |      77,010 |       57,660 |

With 64 unrelated Blocks, receipt copied 946,895 bytes, up from 379,848 at zero. At target lengths
10,000 and 100,000 it copied 463,504 and 876,998 respectively. Moving every command to bytes does
not remove this staging cost. These are internal memory operations, distinct from packet size or
time to a visible edit.

## Recovery and lifecycle

The integrated campaign kept the historical trie control, both native
actor orders and the original heap budget. Both layouts passed writable split and join continuations.
Checkpoint recovery agreed with independent full replay for the linear and forked histories.
Refusal and fresh-import controls passed. The runner binds prerequisite results to both the
candidate source identity and the requested native layout. It rechecks recovery before running
the long cases.

| Earlier edits | Verified effects | Encoded bytes | Peak RSS in KiB | Effective heap limit in bytes |
| ------------: | ---------------: | ------------: | --------------: | ----------------------------: |
|           500 |              523 |       590,093 |         511,672 |                 2,348,810,240 |
|         5,000 |            5,023 |     5,699,798 |       1,878,160 |                 2,348,810,240 |

Both workers reached the final retained material and effect checks with overlapping carrier
lifetimes. The separate trace saw 48 local publications across 12 fixtures, 12 first registrations
and six actor rewrites, all on the forced lower-sorting first edits. The runner's selected counters
passed. Its scenario 6 status remains blocked pending examination of other native work. The separate
growth observations above supply a failing case.

## Mounted input at a growth boundary

Repeat the six-digit fixture in uninstrumented Chromium with 252 earlier edits. The
[frame table](frames.csv) at 252 earlier edits covers three measured
sequences per route after one excluded warm-up.
Check every publication, caret, matching frame, exact live material and cold
replay. The second key corresponds to the count at which the Node probe moved older change hashes.
A matching frame is an animation callback before paint. Open includes native load, writer and
head checks and mounting. The two keydown intervals exclude opening.

| Route     | Median open in ms | Key 2 publication median / max in ms | Key 2 frame median / max in ms | Other keys frame median / max in ms |
| --------- | ----------------: | -----------------------------------: | -----------------------------: | ----------------------------------: |
| Live      |                 — |                            2.5 / 5.2 |                    13.3 / 15.8 |                         13.2 / 26.7 |
| Open once |           1,073.2 |                            4.7 / 5.7 |                    13.2 / 13.9 |                         14.0 / 17.8 |
| Reopen    |          1,062.65 |                            2.8 / 3.6 |                      4.1 / 4.2 |                          4.9 / 18.2 |
| Fresh     |             911.9 |                            2.7 / 3.2 |                      7.9 / 8.2 |                          5.1 / 13.6 |

There was no clear visible stall at key 2 in these 12 observations. The runs cannot attribute
a browser frame to an allocation in another process. They give no reliable tail estimate. All three
load routes use full activation. The checkpoint lifecycle measures a separate path.

## Paced editing with a peer

The [paced table](paced.csv) includes the growth runs and the baseline from the integrated campaign.
Both writers type through mounted ProseMirror editors. Alice sends nine keys including corrections,
seven of which edit the document. Bob's first edit arrives during the burst. The batch case sends
seven edits instead. Alice sends seven edits back. Each cell uses either 60 or 80 ms cadence
and ordinary or delayed delivery and persistence. Exclude one warm-up per cell. Use three measured
bursts per cell, or two at 1,024 earlier edits.

Times are in milliseconds. Open starts at the request for each editor, includes full activation
and ends at a matching frame. Receipt and return start when the frozen packet arrives. The
peer column measures Alice seeing Bob's edit. The return column measures Bob seeing Alice's edits.
The local column includes only edits with observed frames. Count every editing key in the frame
denominator. Pending counts scheduled keydowns awaiting dispatch to the editor.

| Layout and growth              | Bursts | Open median | Peer median / max | Return median / max | Local median / max | Frames / edits | Peak pending |
| ------------------------------ | -----: | ----------: | ----------------: | ------------------: | -----------------: | -------------: | -----------: |
| All, baseline                  |     12 |       11.10 |     16.95 / 21.80 |       31.80 / 88.50 |       7.80 / 19.00 |        83 / 84 |            2 |
| All, 64 earlier edits          |     12 |      143.85 |     14.45 / 18.60 |       26.90 / 35.90 |       8.70 / 58.50 |        84 / 84 |            1 |
| All, 64 unrelated Blocks       |     12 |      310.55 |     13.00 / 42.40 |       32.10 / 60.10 |       9.75 / 59.30 |        84 / 84 |            1 |
| All, 1,024 earlier edits       |      8 |   11,015.45 |     16.00 / 33.40 |       35.25 / 58.00 |       9.10 / 99.30 |        55 / 56 |            2 |
| All, 64 earlier edits, batch   |     12 |      167.85 |     32.00 / 45.70 |       31.35 / 55.50 |       7.60 / 19.40 |        83 / 84 |            1 |
| Threshold, 1,024 earlier edits |      8 |   11,782.00 |    15.65 / 113.30 |       18.45 / 42.30 |       8.55 / 19.70 |        56 / 56 |            2 |

All 392 local editing keys in the 56 all-command bursts published. Three revisions coalesced
before the observer saw their frame. Both directions used projection. The exact material, attribution,
effects, selection and reload checks passed. With 1,024 earlier edits, one Backspace took 99.30 ms
to a matching frame. It arrived 265.6 ms after receipt of the peer edit, whose own matching frame
took 17.3 ms. A different burst had the coalesced frame. These timings cannot assign the delay to
the remote operation. The threshold control also had one 113.3 ms peer frame. Its browser
report completed with all eight measured bursts. The outer scheduling script reported a syntax
error after that report was written. We verified every expected cell and used the completed report.
The small samples and missing frames leave the tail inconclusive.

At 1,024 earlier edits, the full opens in the all-command run ranged from 5,751.60 to 16,011.50 ms
across 16 editors. The median saved size was about 1.16 MB. These opens do full history validation,
including on the second peer. They do not use a cached checkpoint. This cost is visible before input
and remains separate from receipt or publication on an open document.

## Additional mounted typing cases

The [frame table](frames.csv) excluding the 252-edit boundary covers the same 20 cells as the
[threshold observations](../root-bytes/README.md#mounted-input). Each has a warm-up and ten
six-digit sequences, with trusted input and a matching frame before the next key. Use the original
writer for live, once and reopen. Use a new writer on every load for fresh. The small and large
target lengths are 100 and 100,000 UTF-16 units. Background lengths are one and 100,000 with a
100-unit target. The History case starts with a one-unit background and 128 earlier edits.

Each entry gives the median / nearest-rank p90 / maximum in milliseconds over measured sequences.
Key 1 has ten observations and keys 2–6 have 50. Open has ten observations for once and 60 for reopen
and fresh. The same keydown starts the publication and frame intervals. These observations exclude
opening, which is shown independently.

| Case             | Route  |                       Open |     Key 1 publication |           Key 1 frame |   Keys 2–6 publication |         Keys 2–6 frame |
| ---------------- | ------ | -------------------------: | --------------------: | --------------------: | ---------------------: | ---------------------: |
| Small target     | live   |                          — |    3.15 / 3.70 / 6.30 |  7.25 / 13.70 / 15.40 |    2.80 / 4.30 / 11.70 |  14.20 / 14.90 / 23.80 |
| Small target     | once   |       9.15 / 18.70 / 28.40 |    4.10 / 5.10 / 5.10 |  9.55 / 12.90 / 15.20 |    3.00 / 5.70 / 22.80 |  13.80 / 16.10 / 26.80 |
| Small target     | reopen |      12.35 / 17.90 / 30.10 |    2.60 / 3.60 / 3.90 |  6.95 / 11.40 / 12.90 |     2.45 / 2.90 / 3.70 |  12.15 / 14.80 / 17.90 |
| Small target     | fresh  |      12.75 / 23.60 / 85.00 |    2.60 / 4.30 / 5.90 | 11.10 / 16.00 / 18.60 |     2.50 / 3.40 / 6.10 |  10.95 / 15.10 / 15.70 |
| Small background | live   |                          — |    3.20 / 6.00 / 6.40 | 10.85 / 15.10 / 17.00 |    3.15 / 6.10 / 13.50 |  14.45 / 15.40 / 46.50 |
| Small background | once   |      11.00 / 19.70 / 19.70 |    3.60 / 4.50 / 7.10 | 11.90 / 14.50 / 15.20 |    2.80 / 4.50 / 14.10 |  14.60 / 15.20 / 22.00 |
| Small background | reopen |     19.55 / 38.30 / 161.60 |    2.90 / 5.10 / 6.60 | 13.00 / 15.00 / 20.80 |    2.90 / 5.50 / 14.50 |   5.85 / 13.80 / 19.60 |
| Small background | fresh  |      16.45 / 26.30 / 37.10 |    3.05 / 7.10 / 8.80 |  8.20 / 15.40 / 15.50 |     2.50 / 3.90 / 8.00 |   8.40 / 13.80 / 27.70 |
| Large target     | live   |                          — | 11.90 / 18.60 / 30.40 | 15.70 / 20.70 / 33.80 |   9.75 / 19.20 / 37.60 |  16.15 / 21.90 / 40.00 |
| Large target     | once   |   681.60 / 915.50 / 995.80 | 11.80 / 27.30 / 31.20 | 14.50 / 30.10 / 34.30 |  10.25 / 17.50 / 22.30 |  16.35 / 21.80 / 30.00 |
| Large target     | reopen | 930.65 / 1281.50 / 1795.10 | 12.00 / 24.20 / 31.10 | 15.40 / 26.80 / 34.70 |  12.00 / 21.90 / 59.30 |  15.55 / 26.70 / 62.30 |
| Large target     | fresh  | 811.35 / 1012.10 / 1427.40 | 11.65 / 18.10 / 19.20 | 14.60 / 20.90 / 21.80 | 10.80 / 16.10 / 108.00 | 14.45 / 20.50 / 117.80 |
| Large background | live   |                          — |    3.60 / 5.40 / 6.60 |  8.10 / 14.00 / 15.20 |     3.05 / 4.60 / 5.90 |  14.50 / 15.40 / 17.80 |
| Large background | once   |   570.80 / 674.10 / 855.40 |    3.80 / 6.50 / 8.30 |  6.85 / 11.30 / 12.80 |    3.10 / 4.90 / 35.50 |  14.95 / 15.60 / 36.30 |
| Large background | reopen |  574.95 / 873.30 / 1276.00 |   3.35 / 8.90 / 38.50 |  8.80 / 12.30 / 40.20 |    3.00 / 5.20 / 31.70 |   7.25 / 13.70 / 33.30 |
| Large background | fresh  |   621.85 / 786.10 / 974.80 |   5.35 / 8.80 / 10.70 |  7.60 / 11.60 / 13.10 |     3.40 / 5.00 / 9.70 |   5.55 / 12.20 / 14.10 |
| History 128      | live   |                          — |    2.70 / 4.10 / 4.10 |  6.90 / 12.70 / 16.00 |     2.70 / 4.20 / 5.00 |  14.80 / 15.80 / 71.10 |
| History 128      | once   |   351.85 / 396.00 / 416.80 |    2.50 / 3.30 / 3.40 |  7.35 / 12.50 / 18.20 |    2.50 / 3.40 / 60.20 |  14.90 / 15.50 / 65.80 |
| History 128      | reopen |   362.20 / 458.70 / 758.20 |    2.55 / 3.10 / 3.60 |  8.55 / 10.40 / 12.30 |    2.80 / 4.60 / 11.20 |   5.30 / 11.80 / 15.90 |
| History 128      | fresh  |   337.10 / 544.00 / 774.80 |    3.15 / 4.20 / 4.60 |  6.85 / 13.10 / 17.00 |     2.80 / 4.60 / 6.70 |   7.00 / 14.70 / 17.10 |

All 1,200 measured keys and 120 warm-up keys passed the frame, publication and caret checks.
On a 100,000-unit target with a fresh writer per open, keys 2–6 took a median 14.45 ms to
a matching frame. One took 117.80 ms. Median open time in that cell was 811.35 ms.

## Reproduction and limits

Use the recorded revision for each set of commands. Run from the repository root with pinned
dependencies and new output paths. See the [memory probe](../deferred-work/README.md#reproduce-the-work-counts).
The CSVs contain selected numeric measurements and fixture labels. They omit document content,
native identifiers, packet data and machine paths. Durations are rounded to hundredths of a
millisecond. A missing timing is marked `none`. Use the commands below to collect full journals.
The host used Linux 6.18.64, AMD EPYC 9V74, a 16 GiB memory limit, Node 24.19.0, Automerge 3.4.1
and Chromium 156.0.8078.4. The instrumented Node and uninstrumented browser runs were separate.
Other processes overlapped some runs. Use the browser samples for characterization only. Differences
between runs cannot establish a speedup or a latency guarantee. Exact counts can vary with allocation,
actor order and generated IDs.

### Matched work and ordinary delivery

Use [44315c1](https://github.com/benoit-gl/coedit/commit/44315c1a12766800c17a1184d61bc2508cde9e57)
at tree `fdb659b47dca2981abddabaed6eba44ab16ed462`. Repeat the second command three times.
The receipt runs write directly to the named files. All commands below run in separate processes.

```sh
node --import ./scripts/step3-unit10-memory.mjs scripts/step3-unit10-deferred-work.mjs --native-bytes > control.jsonl
node --import ./scripts/step3-unit10-memory.mjs scripts/step3-unit10-deferred-work.mjs --all-bytes > edits.jsonl
node --import ./scripts/step3-unit10-memory.mjs scripts/step3-unit10-deferred-work.mjs --all-bytes --history-sweep > history.jsonl
node --import ./scripts/step3-unit10-memory.mjs scripts/step3-unit10-lifecycle-work.mjs bound.jsonl scripts/step3-unit10-checkpoint.mjs --memory --all-bytes
node --import ./scripts/step3-unit10-memory.mjs scripts/step3-unit10-lifecycle-work.mjs control-bound.jsonl scripts/step3-unit10-checkpoint.mjs --memory --native-bytes
```

Single moves count the largest `memory.copy` operand in the pinned allocator function 684.
Totals sum the byte operands of all bulk copies within the indicated interval. Neither metric
includes JavaScript work, individual native loads and stores, or opening outside the interval.
`seedRecords` holds encoded and scalar lengths. For a tagged write use `scalarBytes` for the
encoded record set and `messageBytes` for the separate tag. Samples are compared after measurement.

### Checkpoint and lifecycle campaign

Use [74ffea3](https://github.com/benoit-gl/coedit/commit/74ffea3d1c71ff16d8247609eb9c50879931196e)
at tree `f39b4595fa15c3c5ae60c6de71be11e91e26cc97`. Set `TRIE` to the
[original trie sources](https://github.com/benoit-gl/coedit/commit/d1802941d7fc154af3ba94acd29f6f8f80ebdd14)
with the same dependencies. The journals record local commit IDs. The linked commits preserve
the corresponding trees. The runner exited 3 for incomplete automatic attribution in scenario 6.
The additional measurements supply the subsequent assessment of that scenario.

```sh
node scripts/step3-unit10.mjs --trie-checkout "$TRIE" --adapter scripts/step3-unit10-checkpoint.mjs --all-bytes --native-trace --full-history --repetitions 3
```

### Change-count controls

Run the native-only experiment from [f1d6fa9](https://github.com/benoit-gl/coedit/commit/f1d6fa98fc83277a580343f8b39cd32045760d69).
At that revision the probe adds an eight-byte sample at 4,096 to the earlier offsets of 65,536 and
262,144. Keep only offsets where the full sample fits in the largest recorded move. In
`hashMatches` an index names a preceding change whose hash starts with the sample. A payload
match and a hash match answer different questions.

```sh
node --import ./scripts/step3-unit10-memory.mjs scripts/step3-unit10-byte-forks.mjs > forks.jsonl
```

Use [52d25ff](https://github.com/benoit-gl/coedit/commit/52d25fff975b53a4144e57402dddacaa94539625)
for the first command below, [08e2400](https://github.com/benoit-gl/coedit/commit/08e24005b0859161b9f37561006cd10884dc5191)
for the second and [7ae4e22](https://github.com/benoit-gl/coedit/commit/7ae4e22f3756bc61eeede4f80a387956e16cfde7)
for the third. Each journal includes the measured source hashes.

```sh
node --import ./scripts/step3-unit10-memory.mjs scripts/step3-unit10-deferred-work.mjs --all-bytes --live-boundaries > live.jsonl
node --import ./scripts/step3-unit10-memory.mjs scripts/step3-unit10-deferred-work.mjs --all-bytes --history-boundaries > repeat.jsonl
node scripts/step3-unit10-deferred-frames.mjs 3 --boundary --all-bytes > boundary.jsonl
```

The initial repeated-open rows in the boundary table come from a partial run of the second command at
`f1d6fa9`. That revision includes the 2,048 and 4,096 cases in the same process. We stopped the
exploratory run after both 2,048 cases verified. The six-key series at this size took almost six
minutes per route. The table retains all eight verified fixtures from that run. There
is no integrated 4,096 result. The native-only series completed independently. At `08e2400`,
use `--extended-boundaries` in place of `--history-boundaries` for just the two larger sizes.

### Mounted feedback and paced delivery

Use [44315c1](https://github.com/benoit-gl/coedit/commit/44315c1a12766800c17a1184d61bc2508cde9e57)
for these additional editor runs. The baseline comes from the integrated campaign. The remaining
paced reports record the loaded layout and browser environment in each file.

```sh
node scripts/step3-unit10-deferred-frames.mjs 10 --all-bytes > frames.jsonl
node scripts/step3-unit10-browser.mjs --all-bytes --history 64 --repetitions 3 > pace64.jsonl
node scripts/step3-unit10-browser.mjs --all-bytes --history 1024 --repetitions 2 > pace1024.jsonl
node scripts/step3-unit10-browser.mjs --all-bytes --blocks 64 --repetitions 3 > paceBlocks.jsonl
node scripts/step3-unit10-browser.mjs --all-bytes --history 64 --batch --repetitions 3 > paceBatch.jsonl
node scripts/step3-unit10-browser.mjs --native-bytes --history 1024 --repetitions 2 > paceControl.jsonl
```
