# Deferred work after a local edit

**Unit 10 scenario 6 still fails.** The [revised criterion](../../../../../../../docs/MVP_VERIFICATION_PLAN.md#66-performance-qualification)
allows the next key to finish a large edit once. The guarded Automerge layout also moves old data
on later keys after reopen. This occurs during ordinary local publication, with no remote delivery
and no new writer. The [original report](../REPORT.md) preserves the other scenarios.

Consider a document with a long appendix. Add a short paragraph, type one character there, save,
close and come back to type another character. A native buffer can move nearly half a megabyte
from a document whose last edit was just one character. Reopen again and it can happen again.
The amount moved depends on the appendix. No one has edited it in the meantime.

| Condition                                                                        | Result with an existing writer                                                                                                                                         |
| -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pay for an edit at most once                                                     | **Fail.** In run 2, after a 100,000-unit target edit, the largest allocator copy on all six keys contained samples matching that same edit.                            |
| Cost bounded by the preceding edit, independent of unrelated content and History | **Fail.** Holding both adjacent messages at 3,993 bytes, changing only the background raised the largest observed copy from 32,988 to 494,604 bytes.                   |
| Later ordinary edits return to normal                                            | **Fail across reopen.** Keys 2–6 could still move the older data. In the extended uninterrupted controls, none of those document-sized moves recurred through key 150. |

## Isolate message handling from buffer growth

Each short trial inserts six single digits at the beginning of an InlineContent. No paste,
synchronization, join or Version capture intervenes. Count the work of each editor application
separately. Save, load, editor construction, inspection of messages and independent cold verification
are outside those counts. The main comparison saves and reopens before every key with the fixture’s
sole native writer. Each trial has its own linear document.

The last seed change creates the target with one text replacement. Vary its size with no background.
The three packing routines are native functions 1235, 1457 and 3144 in the pinned module. Sum their
bulk copy lengths per key. Ranges below pool the three repetitions.

| Target UTF-16 units | Target message bytes | Packing bytes on key 1 | Packing bytes on keys 2–6 | Largest single allocator copy on keys 2–6 |
| ------------------: | -------------------: | ---------------------: | ------------------------: | ----------------------------------------: |
|                 100 |                6,021 |                 31,070 |             24,980–24,988 |                                    26,476 |
|              10,000 |               51,249 |                166,767 |             25,004–25,010 |                                    71,724 |
|             100,000 |      466,325–466,329 |    1,411,995–1,412,007 |             25,004–25,012 |                                   486,804 |

**Here the extra packing cost subsided after one key.** The allocator is a separate
source of work. For example, run 2 recorded individual moves of 466,804, 470,804, 474,804, 478,804,
482,804 and 486,804 bytes. The message immediately preceding each of keys 2–6 was 3,997 bytes.
Across the three runs, 12 of those 15 later keys had moves of at least 470,804 bytes with a sample
unique to the original large target among the messages inspected.

## Hold the preceding edit fixed

Create an unrelated Block before the 100-unit target. Vary the Block’s text length or alternate
insertions and deletions there before creating the target. Each pair restores the original text.
The target message stays at 6,021 bytes. Both the previous and new key messages are 3,993 bytes on
keys 2–6. The table gives the maximum single allocator move on those five keys in each run.

| Background UTF-16 units | Older edits | Run 1 bytes | Run 2 bytes | Run 3 bytes |
| ----------------------: | ----------: | ----------: | ----------: | ----------: |
|                       1 |           0 |      32,988 |      32,988 |      28,996 |
|                  10,000 |           0 |      78,588 |      78,588 |      78,588 |
|                 100,000 |           0 |     494,596 |     494,604 |     494,604 |
|                       1 |          32 |     128,044 |     128,044 |     128,044 |
|                       1 |         128 |     129,676 |     129,676 |     129,676 |
|                       1 |         256 |     129,764 |     129,764 |     129,764 |

With the large background, 14 of 15 later keys moved 478,620–494,604 bytes with at least one sample
unique to the background message. Run 1 matched both samples on keys 3–6. Increasing retained History
at fixed visible text also changed the work. These results establish dependence on unrelated content.
They do not establish linear growth with History, a complete scan on every input or a production frequency.

The other routes separate registration, reopen and continuous typing.

- **Live** keeps the seed open. **Once** opens the saved seed with the same writer and keeps it open.
  In separate 150-key runs on small and large targets and backgrounds, the largest allocator move on
  keys 2–150 was 256,772 bytes. That peak also occurred with a one-unit background. The shorter message
  packing work returned to 21,099–30,854 bytes per key. Ordinary buffer growth remains visible.
- **Fresh** uses the default load, clone and count-ordered writer at every reopen. This changes more
  than actor identity. The large target move did not recur on keys 2–6 in this sample. With the large
  background, key 2 moved 478,620–478,628 bytes in all three runs and both samples matched the background.
  The existing-writer counterexamples need no registration exception.

## Reproduce the work counts

Use the [native probe revision](https://github.com/benoit-gl/coedit/commit/10657f353fd758ad0eb70b080686375f6710c72e)
at tree `78ce9c200c324aaafbff5f71c0dde674ba3b03f9`. Run in three separate Node processes from
clean exports with the pinned dependencies. Choose a distinct output path each time.

```sh
node --import ./scripts/step3-unit10-memory.mjs scripts/step3-unit10-deferred-work.mjs > edits.jsonl
```

[Run 1](run1.jsonl.gz.b64), [run 2](run2.jsonl.gz.b64) and [run 3](run3.jsonl.gz.b64) each contain
36 six-key trials and eight 150-key trials. All 4,248 edits published one change apiece. The probes
checked the predecessor, actor, saved heads, text, Origin, ownership and effects, including cold
replay at the end of each trial. Decode as in the [archive instructions](../REPORT.md#reproduction-and-limits).
Match each journal’s source manifest, fixture order, row counts and completion record. For each
`verified` row, select `route`, sizes, History and the length of `rows` before aggregating.
The first two processes ran concurrently. The counts have no timing interpretation.

The Linux host used Node 24.19.0, V8 13.6.233.17-node.51, Automerge 3.4.1, an AMD EPYC 9V74
and a 16 GiB limit. The digest-checked disposable Node WASM instance retains the
[original counters](../REPORT.md#reproduction-and-limits). For function 684 (`__rdl_realloc`),
`largestReallocation` records the largest individual `memory.copy` length in the interval.
Before that copy the probe samples eight bytes at offsets 65,536 and 262,144 when in bounds.
It compares each sample against decoded message bytes through the current key after the trial.
Unknown or ambiguous matches are retained. A unique match identifies sampled bytes among these
messages. It cannot identify every byte of an allocation. This diagnostic measures requested bulk
copies, excluding JavaScript and scalar traffic. Allocator choices and UUIDs can change the results.

## Mounted feedback

In the large background case with an existing writer and repeated reopen, keys 2–6 took a median
2.80 ms to publication and 7.45 ms to a matching frame. Load and mount took a median 307.10 ms.
The corresponding one-unit background medians were 2.10, 14.70 and 9.15 ms. The frame differences
depend in part on when the key falls in the refresh cycle. These samples do not show a consistent
visible stall from the extra copies.

Use the [mounted revision](https://github.com/benoit-gl/coedit/commit/e01484ac47d6337e711e2bc663f759369c102cc3)
at tree `b548c951d45b5721649644dea2f266480175bd72` with the same seed generator, pinned dependencies
and headless Chromium 156.0.8078.4 on the same host. The [frame journal](mounted.jsonl.gz.b64)
uses the browser binding without the Node memory probe. Run in a clean checkout.

```sh
node scripts/step3-unit10-deferred-frames.mjs 10 > frames.jsonl
```

Each cell uses a new page, one excluded warm-up and ten measured trials. Focus the mounted
ProseMirror target at position zero before each trusted digit. Wait for its first matching frame
before issuing the next key. All 1,200 measured keydowns and 120 warm-up keydowns had a matching
publication, editor state, DOM text and caret. The live and cold checks passed for final text,
target Origin, heads, change count and effects.

- **Open** covers carrier load, head and writer checks and mounting the target. It excludes saving,
  selection setup and waiting for a ready frame. Live keeps the seed in memory and skips loading.
  Once loads only before key 1. Reopen and fresh load before every key as in the native experiment.
- **Publication** runs from keydown to the return of the ordinary carrier change. **Frame** runs
  from the same keydown to the first animation callback after publication, before paint. Frame
  includes publication. Neither interval includes opening.
- Small and large targets have 100 and 100,000 units with no other Block. The background cases
  have a 100-unit target and a separate one-unit or 100,000-unit Block. The History case adds 128
  alternating edits to the small background before creating the target.

Each entry gives median / nearest-rank p90 / maximum in milliseconds. Each key 1 column contains 10
samples per cell. Each keys 2–6 column pools 50. Open has 10 samples for once and 60 for reopen or fresh.
Use the raw journal to inspect a particular key. The samples cannot resolve p99.

| Case             | Route  |                     Open |    Key 1 publication |           Key 1 frame | Keys 2–6 publication |        Keys 2–6 frame |
| ---------------- | ------ | -----------------------: | -------------------: | --------------------: | -------------------: | --------------------: |
| Small target     | live   |                        — |   2.15 / 2.40 / 2.70 | 14.05 / 15.60 / 17.20 |   2.30 / 3.00 / 3.90 | 15.10 / 15.60 / 15.80 |
| Small target     | once   |       4.50 / 7.20 / 7.70 |   2.30 / 4.40 / 5.40 | 13.05 / 15.10 / 15.20 |   2.35 / 3.30 / 4.50 | 15.20 / 15.60 / 18.80 |
| Small target     | reopen |     7.40 / 12.80 / 23.40 |   2.50 / 2.80 / 3.80 | 10.65 / 14.80 / 15.00 |   2.45 / 3.60 / 9.10 | 14.65 / 15.40 / 16.10 |
| Small target     | fresh  |     7.40 / 10.70 / 20.80 |   2.05 / 2.60 / 2.70 | 14.60 / 15.20 / 15.50 |   2.20 / 3.20 / 5.90 | 14.95 / 15.50 / 16.00 |
| Small background | live   |                        — |   2.35 / 2.60 / 2.70 | 13.05 / 15.40 / 15.50 |  2.45 / 3.10 / 14.20 | 15.15 / 15.70 / 16.80 |
| Small background | once   |     7.45 / 10.40 / 20.50 |   2.10 / 3.80 / 4.90 |  9.35 / 11.30 / 15.10 |   2.20 / 3.20 / 5.70 | 15.15 / 15.60 / 34.40 |
| Small background | reopen |     9.15 / 13.10 / 22.40 |   2.05 / 2.60 / 3.40 | 13.05 / 15.50 / 16.00 |  2.10 / 2.90 / 16.80 | 14.70 / 15.40 / 17.80 |
| Small background | fresh  |     8.85 / 12.60 / 19.90 |   2.40 / 3.40 / 3.50 | 12.70 / 14.60 / 15.50 |   2.00 / 2.80 / 5.00 | 14.90 / 15.30 / 15.50 |
| Large target     | live   |                        — |  8.25 / 9.60 / 17.10 | 10.65 / 12.50 / 19.50 | 7.65 / 15.70 / 21.50 | 16.25 / 18.50 / 52.50 |
| Large target     | once   | 374.35 / 436.60 / 537.70 | 8.85 / 16.50 / 17.40 | 12.20 / 20.10 / 21.40 | 8.20 / 11.90 / 16.00 | 16.20 / 16.90 / 18.50 |
| Large target     | reopen | 428.30 / 633.10 / 775.60 | 9.00 / 16.80 / 18.00 | 10.95 / 20.50 / 30.40 | 8.50 / 15.90 / 35.50 | 11.80 / 18.70 / 37.60 |
| Large target     | fresh  | 446.90 / 549.10 / 722.70 |  8.00 / 9.60 / 76.80 |  9.95 / 12.30 / 79.00 | 7.75 / 13.20 / 42.50 | 11.65 / 16.00 / 46.50 |
| Large background | live   |                        — |   2.70 / 3.40 / 4.40 |  5.35 / 11.60 / 13.70 |   2.30 / 3.10 / 4.20 | 15.30 / 15.90 / 52.90 |
| Large background | once   | 337.55 / 441.20 / 442.10 |   3.00 / 3.80 / 3.90 |  5.40 / 11.90 / 13.20 |  2.70 / 4.40 / 17.80 | 15.10 / 15.80 / 20.90 |
| Large background | reopen | 307.10 / 364.50 / 508.90 |   2.70 / 3.20 / 4.90 |  7.65 / 13.30 / 13.90 |  2.80 / 3.80 / 44.50 |  7.45 / 14.30 / 48.70 |
| Large background | fresh  | 288.05 / 351.90 / 487.10 |   2.50 / 3.00 / 3.10 |    4.60 / 7.40 / 7.60 |   2.60 / 4.20 / 5.90 |  5.55 / 11.50 / 14.90 |
| History 128      | live   |                        — |   1.65 / 2.10 / 2.40 | 12.05 / 15.50 / 16.30 |  2.00 / 2.60 / 40.10 | 15.60 / 16.20 / 43.60 |
| History 128      | once   | 206.35 / 264.60 / 330.70 |   3.00 / 3.90 / 5.80 |  6.40 / 11.00 / 14.10 |  2.60 / 4.10 / 12.90 | 15.00 / 15.80 / 22.20 |
| History 128      | reopen | 204.10 / 262.40 / 324.90 |   2.45 / 2.80 / 3.00 |  4.95 / 13.00 / 14.00 |   2.40 / 3.60 / 6.00 |  5.65 / 12.10 / 15.40 |
| History 128      | fresh  | 194.35 / 241.00 / 292.60 |   2.35 / 3.20 / 6.80 |  5.85 / 12.20 / 17.00 |   2.55 / 3.10 / 5.60 |  4.75 / 14.00 / 16.80 |

These are serial keys with a reset selection and an already focused view. Refresh phase, layout,
memory management and host scheduling can affect the observations. The two bindings ran separately.
No frame can be attributed to a particular allocator event. These measurements cannot establish
paced responsiveness, behavior during delivery or the cost of physical paint. The mandatory work
criterion applies independently of the frame timings.

The [first mounted run](initial-frames.jsonl.gz.b64) used the [earlier browser probe](https://github.com/benoit-gl/coedit/commit/94daea3b1d249b37d1b57890cd21f49f5cf8ec79)
at tree `3ac4dcebdefc25ff20e0b45fcca26c4bc9dcbeec` with the same command. All 12 cells completed.
That run omitted live and the small target without a background. The table uses only the complete
repeat with both controls.
