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

The first message creates the target with one text replacement. Vary its size with no background.
The three packing routines are native functions 1235, 1457 and 3144 in the pinned module. Sum their
bulk copy lengths per key. Ranges below pool the three repetitions.

| Target UTF-16 units | Target message bytes | Packing bytes on key 1 | Packing bytes on keys 2–6 | Largest single allocator copy on keys 2–6 |
| ------------------: | -------------------: | ---------------------: | ------------------------: | ----------------------------------------: |
|                 100 |                6,021 |                 31,070 |             24,980–24,988 |                                    26,476 |
|              10,000 |               51,249 |                166,767 |             25,004–25,010 |                                    71,724 |
|             100,000 |      466,325–466,329 |    1,411,995–1,412,007 |             25,004–25,012 |                                   486,804 |

**The packing cost alone fits the proposed exception at these sizes.** The allocator is a separate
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
