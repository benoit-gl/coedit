# Native byte values for oversized record sets

**The large replacement case improved. Unit 10 still fails scenario 6.** When a writer reopens and
types after a 100,000-unit replacement, the first key’s bulk copies dropped from 1,909,152 bytes to
43,921–44,157 bytes. The later keys also avoided the earlier document-sized moves. But with only
small edits in retained History, reopening still caused repeated copying of older records. That
violates [verification §6.6](../../../../../../../docs/MVP_VERIFICATION_PLAN.md#66-performance-qualification).

## What changed

The [experiment](../../../../ORDINARY_EDIT_REPRESENTATION_DESIGN.md#native-bytes-for-oversized-commands)
uses the same logical records, pack commitments, change boundaries, ordering and deferred joins as
the [guarded pair](../REPORT.md). The qualification factory opts in at creation with
`nativeRecordBytes: true`. Loading follows the saved layout. For a user command with more than
8,192 encoded bytes, the new layout writes a 21-byte message tag and puts the original encoded
record set into a native byte scalar in the same semantic-root operation. The next change can
overwrite that cell. Reading a Version still resolves the scalar from the exact authored change.

The [focused tests](../../../../../../../scripts/step3-unit10-bytes.test.mjs) cover routing at
the cutoff, the original layout, physical write count, historical lookup after overwrite, restore,
checkpoint reuse, both writer orders, duplicate receipt, a folded join and rejected malformed
inputs. A damaged record hidden by a later command must still fail. Failed sync and merge leave
saved bytes, revision and subsequent typing intact.

## Large and small commands

Use the [same local input method](../deferred-work/README.md) with an existing writer and reopen
before each digit. A background is an unrelated Block created before the target. The target and
background lengths are UTF-16 units. The table shows the largest single allocator copy in bytes
on keys 2–6. Compare the same-revision [guarded control](control.jsonl.gz.b64) with the maximum
over [byte run 1](run1.jsonl.gz.b64), [run 2](run2.jsonl.gz.b64) and [run 3](run3.jsonl.gz.b64).

|  Target | Background | Prior small edits to background | Guarded | Root bytes |
| ------: | ---------: | ------------------------------: | ------: | ---------: |
|     100 |       None |                               0 |  26,476 |     26,476 |
|  10,000 |       None |                               0 |  63,724 |     20,492 |
| 100,000 |       None |                               0 | 486,804 |     20,492 |
|     100 |          1 |                               0 |  32,988 |     32,988 |
|     100 |     10,000 |                               0 |  78,588 |     26,492 |
|     100 |    100,000 |                               0 | 494,596 |     26,492 |
|     100 |          1 |                              32 | 128,044 |    128,044 |
|     100 |          1 |                             128 | 129,676 |    129,676 |
|     100 |          1 |                             256 | 129,764 |    129,764 |

With a 100,000-unit target the byte scalar contained 466,325–466,329 bytes. The three message
packing routines together copied 13,076 bytes on the next key, down from 1,412,007 in the control.
A **fresh writer** on every reopen also stayed at or below 20,492 bytes for a single allocator
copy on the large target and 26,492 on the large background across all six keys. This path includes
a clone on load and registration on edit. In the separate 150-key live and once-opened controls,
other moves still occurred, including a 256,772-byte move with an ambiguous sample. No large-target
or large-background match was unique in those extended runs.

## What still repeats

Create a one-character background. Alternate inserting and deleting a character there, leaving the
visible text unchanged. Then create the same 100-unit target and type six digits in it. None of these
commands exceeds the cutoff. Both adjacent key messages on keys 2–6 are 3,993 bytes.

1. **One charge per edit fails.** With 128 earlier edits in byte run 1, all six keys moved 129,676
   bytes apiece. Each sample at offset 65,536 matched the same eight bytes unique to an earlier
   History message among the encoded record sets inspected.
2. **Independence from unrelated History fails.** In the [separate series](history.jsonl.gz.b64),
   peak moves on keys 2–6 were 32,988, 45,100, 61,212, 81,516 and 125,812 bytes with 0, 4, 8, 16
   and 24 earlier edits. The result varies with allocation. It fell to 34,084 at 64 edits and reached
   129,764 at 512. This does not establish an unbounded scan or growth proportional to all History.
3. **Later keys do not reliably return to the small control cost across reopen.** With 128 earlier
   edits, 12 of 15 later keys across the three byte runs moved 129,676 bytes. Nine samples matched
   History uniquely and three were ambiguous. Without the earlier edits none exceeded 32,988 bytes.

### Isolate the source of the remaining cost

The [native-only control](native.jsonl.gz.b64) varies how Automerge stores distinct 4,000-byte
historical payloads. Follow those changes with one 6,000-byte write and six 4,000-byte writes.
Keep one writer and reopen before each of the six writes. Use identical two-operation root
replacements and verify every payload after reload. Bytes use the same fixed tag, while ordinary
messages carry the payload itself. The table covers keys 2–6 over three processes and 11 History
sizes from 0 to 1,024. Each row includes 165 measured writes.

| Storage of older payloads | Storage of last write and keys | Maximum single allocator copy | Maximum total bulk copies per key | Samples matching the older fill at offset 65,536 |
| ------------------------- | ------------------------------ | ----------------------------: | --------------------------------: | -----------------------------------------------: |
| Message                   | Message                        |                       128,068 |                           272,756 |                                               43 |
| Bytes                     | Message                        |                        26,044 |                            90,660 |                                                0 |
| Bytes                     | Bytes                          |                         4,124 |                            64,864 |                                                0 |

Moving just the older payloads reduced the cost even with the current and preceding writes unchanged.
The all-byte control warrants investigation. It exercises no Coedit command checks, joins, recovery,
delivery or editor. It supplies no evidence that a different integrated layout would qualify.

## Delivery after reopen

The [delivery journal](receipt.jsonl.gz.b64) covers 18 fixtures with existing and generated writers.
Each verified local edits, one peer insertion and two following edits against exact state and cold
replay. All 18 receipts used projection with one native fork. The existing-writer series below counts
all bulk copy operands inside the three indicated intervals, in bytes.

| Prior same-gap edits | First local edit | Single peer insertion | First local edit after receipt |
| -------------------: | ---------------: | --------------------: | -----------------------------: |
|                    0 |           68,230 |               396,693 |                         73,850 |
|                   64 |          120,000 |               912,300 |                         66,429 |
|                  512 |          101,304 |             3,171,125 |                         67,600 |
|                1,024 |          252,584 |             5,922,282 |                         83,184 |

The peer insertion still incurs substantial staging work. This separate ordinary delivery question
remains open. No result here establishes seamless remote feedback or changes the bulk sync criteria.

## Reproduction and limits

Use [the integrated revision](https://github.com/benoit-gl/coedit/commit/406bda5dcb35ad7b7b51b27710f5912f957bca7f)
at tree `d583fc6d3a102056b578b24ec108fcb649a3f066`. The Linux host used Node 24.19.0, V8
13.6.233.17-node.51, Automerge 3.4.1 and an AMD EPYC 9V74. Run each command in a clean export with
the pinned dependencies. Choose new output paths. Repeat the second command three times.

```sh
node --import ./scripts/step3-unit10-memory.mjs scripts/step3-unit10-deferred-work.mjs > control.jsonl
node --import ./scripts/step3-unit10-memory.mjs scripts/step3-unit10-deferred-work.mjs --native-bytes > edits.jsonl
node --import ./scripts/step3-unit10-memory.mjs scripts/step3-unit10-deferred-work.mjs --native-bytes --history-sweep > history.jsonl
node --import ./scripts/step3-unit10-memory.mjs scripts/step3-unit10-lifecycle-work.mjs bound.jsonl scripts/step3-unit10-checkpoint.mjs --memory --native-bytes
```

Run the following three times from [the native control revision](https://github.com/benoit-gl/coedit/commit/3da737477e34c4b78154cd77cb0862b533781148)
at tree `18d6a164684c72b4f0b60774270a2b14f16192e2`.

```sh
node --import ./scripts/step3-unit10-memory.mjs scripts/step3-unit10-byte-history.mjs > native.jsonl
```

Use the [archive instructions](../REPORT.md#reproduction-and-limits). Each ordinary run includes
44 fixtures with 1,416 local inputs. The additional History series contains ten six-key fixtures.
In `seedRecords` the pair gives encoded length and scalar length. Per-key message sizes include
the tag when applicable. Scalar lengths are separate. Samples are compared against the full
canonical payload through that key. See the [probe description](../deferred-work/README.md#reproduce-the-work-counts).
Reported moves are requested byte lengths in the largest `memory.copy` in function 684 per interval.
Samples cannot identify every copied byte. The separate total counts all bulk copies and excludes
scalar traffic and JavaScript work. Processes overlapped during untimed collection. Exact counts,
UUIDs and allocator behavior vary. The control runs and earlier failures remain separate observations.

## Mounted input

Run the following at the integrated revision using headless Chromium 156.0.8078.4 on the same
Linux host with a 16 GiB memory limit. The [browser journal](mounted.jsonl.gz.b64) uses the
uninstrumented browser binding. The [previous mounted method](../deferred-work/README.md#mounted-feedback)
defines the axes, selection reset and intervals. Each of 20 cells has one excluded warm-up and
ten measured sequences of six trusted digits, with a matching frame before the next key.

```sh
node scripts/step3-unit10-deferred-frames.mjs 10 --native-bytes > frames.jsonl
```

All 1,200 measured keys and 120 warm-up keys matched the publication, frame and caret checks.
The final live and cold oracles passed. Live mounts the original seed. Once loads once with the
existing writer. Reopen and fresh load before each key with the original and a new writer respectively.
Open includes carrier load, writer and head checks and the target mount. Keydown starts both the
publication and frame intervals. Neither includes opening. Frame ends at an animation callback
before paint.

Each cell shows median / nearest-rank p90 / maximum in milliseconds. The first key has 10 samples.
Keys 2–6 pool 50. Open has 10 samples for once and 60 for reopen and fresh. Small and large targets
are 100 and 100,000 units without a background. Background cases hold the target at 100 with either
one or 100,000 units in the separate Block. The History case adds 128 small edits to the one-unit
background.

| Case             | Route  |                     Open |     Key 1 publication |           Key 1 frame |   Keys 2–6 publication |         Keys 2–6 frame |
| ---------------- | ------ | -----------------------: | --------------------: | --------------------: | ---------------------: | ---------------------: |
| Small target     | live   |                        — |    1.95 / 2.10 / 2.20 | 14.70 / 15.50 / 15.60 |     2.10 / 4.50 / 9.90 |  15.50 / 15.80 / 15.90 |
| Small target     | once   |       4.00 / 5.30 / 6.30 |    1.95 / 4.90 / 6.70 | 14.60 / 15.50 / 29.80 |     2.10 / 2.70 / 5.70 |  15.50 / 15.80 / 23.50 |
| Small target     | reopen |     6.20 / 10.20 / 25.30 |    1.95 / 2.30 / 2.40 | 14.65 / 15.40 / 15.60 |     1.90 / 2.50 / 4.80 |  15.10 / 15.50 / 23.80 |
| Small target     | fresh  |     7.40 / 11.60 / 14.90 |    2.00 / 2.60 / 2.90 | 14.35 / 15.30 / 15.70 |     2.10 / 3.00 / 7.40 |  14.80 / 15.40 / 17.60 |
| Small background | live   |                        — |    2.35 / 4.10 / 4.50 | 13.60 / 15.30 / 15.70 |     2.40 / 3.00 / 4.90 |  15.10 / 15.60 / 18.40 |
| Small background | once   |      7.15 / 9.70 / 11.30 |    2.75 / 4.00 / 5.20 |  7.00 / 14.20 / 15.90 |     2.40 / 3.80 / 8.80 |  15.20 / 15.60 / 18.70 |
| Small background | reopen |     9.60 / 12.20 / 21.40 |    2.60 / 3.50 / 4.30 | 14.65 / 15.20 / 15.80 |     2.30 / 2.90 / 4.50 |  15.00 / 15.40 / 16.10 |
| Small background | fresh  |     9.85 / 15.40 / 23.70 |    2.50 / 3.60 / 5.30 | 11.10 / 15.60 / 16.00 |    2.25 / 3.60 / 58.90 | 14.85 / 15.40 / 134.80 |
| Large target     | live   |                        — |  8.10 / 10.40 / 16.40 | 11.15 / 18.40 / 19.00 |   7.35 / 13.10 / 16.70 |  16.40 / 17.10 / 23.90 |
| Large target     | once   | 485.60 / 528.40 / 530.80 |  8.40 / 28.80 / 42.40 | 11.65 / 30.90 / 44.60 |    7.55 / 9.20 / 14.70 |  16.40 / 16.80 / 17.20 |
| Large target     | reopen | 567.35 / 795.80 / 980.00 |  9.40 / 13.80 / 16.10 | 14.95 / 18.50 / 19.70 |   9.00 / 19.70 / 51.50 |  12.35 / 24.30 / 54.00 |
| Large target     | fresh  | 601.40 / 787.20 / 952.00 | 10.25 / 12.10 / 15.70 | 13.90 / 16.90 / 18.00 | 10.40 / 21.10 / 197.20 | 14.05 / 30.70 / 202.50 |
| Large background | live   |                        — |    2.55 / 4.10 / 4.10 |  5.15 / 15.50 / 15.60 |     2.80 / 4.70 / 6.80 |  14.90 / 15.60 / 25.10 |
| Large background | once   | 436.85 / 523.00 / 578.60 |    2.80 / 3.50 / 4.00 |  5.85 / 13.00 / 13.40 |     2.70 / 4.20 / 7.90 |  15.15 / 15.80 / 58.90 |
| Large background | reopen | 382.40 / 482.80 / 592.80 |    2.80 / 3.20 / 3.90 |  3.60 / 10.40 / 14.00 |     2.60 / 3.20 / 5.80 |   5.00 / 13.90 / 14.50 |
| Large background | fresh  | 428.60 / 540.80 / 695.90 |    2.70 / 3.30 / 6.40 |  8.00 / 16.30 / 16.70 |     2.70 / 3.90 / 8.90 |   7.30 / 14.70 / 16.30 |
| History 128      | live   |                        — |    2.00 / 3.10 / 3.20 |  6.05 / 15.60 / 15.70 |     2.30 / 4.00 / 6.40 |  15.10 / 15.60 / 16.10 |
| History 128      | once   | 170.50 / 219.10 / 262.60 |    2.40 / 2.80 / 2.90 |   3.90 / 9.10 / 13.00 |    2.25 / 3.30 / 11.80 |  15.25 / 15.60 / 16.20 |
| History 128      | reopen | 204.45 / 249.20 / 327.30 |    2.40 / 3.10 / 3.60 |  5.20 / 12.90 / 14.70 |    2.75 / 4.80 / 36.30 |   6.70 / 14.40 / 37.10 |
| History 128      | fresh  | 178.55 / 212.40 / 258.00 |    2.10 / 2.30 / 2.50 |  8.45 / 10.90 / 16.40 |    2.05 / 3.20 / 14.70 |   6.40 / 13.00 / 15.60 |

With a 100,000-unit target and a new writer on every reopen, keys 2–6 reached a matching
frame in a median 14.05 ms. One took 202.50 ms. The median open interval in this case was
601.40 ms. The existing-writer large background case had a median 5.00 ms to the matching
frame after key 1, with a median 382.40 ms to load and mount.

The Node and Chromium probes ran separately. A slow frame cannot be assigned to a particular
native allocation. Other workspace activity overlapped the browser campaign. The run has no
paired timing baseline and cannot establish a latency improvement, p99 or paced feedback during
sync. The earlier guarded long lifecycle and paced results do not transfer to this layout.
