# Guarded pair qualification

**Unit 10 remains open.** The [deferred work follow-up](deferred-work/README.md) applies the revised
[verification §6.6](../../../../../../docs/MVP_VERIFICATION_PLAN.md#66-performance-qualification).
The one-time packing cost alone no longer decides the result. Repeated allocation copies of older data
after reopen still fail the criterion.

The following records the original qualification and its disposition under the earlier criterion.
In a document with one 100,000-unit text, the first one-character edit after open copied the preceding
large message inside the pinned native implementation. This also happened with an existing writer.
The exception for first-use actor registration does not cover it. Short commands following other
short commands did much less work. The measurements do not imply a full History scan on every key.

## What changed

The [qualification source](https://github.com/benoit-gl/coedit/commit/ecec8206ff6bd95962804caf32870204e8256ca9)
uses the guarded deferred pair directly. Its tree is `a4a259b927514e729b24b26118a13590b597d0a2`.
The earlier trie and overlay investigations remain reproducible at their named revisions.
Nothing in these measurements selects a production carrier, requires a preparation action or modifies
the installed Automerge package.

Two ordinary tips stay in the saved frontier. The next authored edit or capture carries the derived
join in its own native change. After a local edit folds a pair, an older peer can still supply an edit
based on just one branch. On unrouted opens, reconstruct overlapping clock and erase counts even after
such a fold. Warm, full and checkpoint open now agree on the following edit and retained Versions.
Routed history keeps its reconciliation fallback. Two overwritten cells alone cannot prove concurrency.
An ancestor paired with a descendant used to pass live projection and fail reopening. Verify concurrency
before projecting a folded join. The refusal checks saved bytes, revision and continued typing.

## Work inside publication

The [work archive](work.jsonl.gz.b64) contains three journals. In `bound.jsonl`, the instrumented
editor goes through reopen, first and following local edits, one staged remote insertion and two
more local edits. Verify exact text, Origin, unrelated Blocks, effects and independent cold open
outside those intervals. The 18 fixtures cross existing and generated writers with three unrelated
Block counts, four retained-edit counts and two initial text lengths. All 90 measured intervals
completed. The existing-writer control continues a disposable fixture's sole seed author.

| Seed text units | Writer   | Previous message units | Three message copies in bytes | All bulk copy bytes on first edit |
| --------------: | -------- | ---------------------: | ----------------------------: | --------------------------------: |
|          10,000 | Existing |                 51,109 |                       167,019 |                           305,164 |
|          10,000 | Fresh    |                 51,109 |                       167,028 |                           305,783 |
|         100,000 | Existing |                465,249 |                     1,409,439 |                         1,910,692 |
|         100,000 | Fresh    |                465,249 |                     1,409,448 |                         1,906,903 |

At 100,000 units with the existing writer, native functions 1235 (column splice), 1457 (string
packing) and 3144 (owned string) copied 469,842, 469,852 and 469,745 bytes. On the following edit,
each copied at most 8,876 bytes across these four controls. The initial change was one replacement
of the whole target. The next edit inserted just one character at the beginning.

The 36 controls in `tail.jsonl` hold the next native write and its 200-byte message fixed. They
vary the preceding value, writer and open history without a Coedit editor. With a live writer and
500,000 bytes in the previous message, the next write copied 2,013,604 bytes. Inserting a
100-byte message between those two writes reduced this to 13,972. Keeping the large value in a
native byte scalar instead produced 13,997. The latter is a native diagnostic only. It does not
exercise the command protocol, historical resolution, concurrent admission or recovery. A short
intervening message can still leave a large allocator copy on reopen. Function 684 reallocated
500,752 bytes in that existing-writer sample. No extra change is proposed as an editing prerequisite.

## Delivery and later local edits

The paired journal covers 12 fixtures, two actor orders, two dimensions and three sizes.
All 24 seven-edit receipts projected through one fork each. The first added just the remote author.
The repeat added no actor. The physical record check counts the folded join on the next local edit.
The ordinary single-edit series below uses the existing writer from `bound.jsonl`.

| Prior same-gap edits | Next local copy bytes before receipt | Receipt copy bytes | First local copy bytes after receipt |
| -------------------: | -----------------------------------: | -----------------: | -----------------------------------: |
|                    0 |                               82,520 |            396,549 |                               69,655 |
|                   64 |                               57,226 |            872,584 |                               69,634 |
|                  512 |                               70,202 |          3,169,221 |                               76,405 |
|                1,024 |                               57,062 |          5,876,798 |                               74,513 |

Staging remains costly. All 18 single-edit receipts used one fork and projected without a native
materialization. Function 1829 alone copied 15,684 to 4,344,867 bytes in the series above.
Charge this work to ordinary incoming delivery even though the public effect is one character.
These counts cannot establish seamless user feedback or a latency threshold.

## Reproduction and limits

Use pinned dependencies and Node 24.19.0 on Linux. This run used Automerge 3.4.1, V8
13.6.233.17-node.51, an AMD EPYC 9V74 host with four CPUs available and a 16 GiB memory limit.
From the qualification source, choose fresh output paths and run each command in its own process.

```sh
node --import ./scripts/step3-unit10-memory.mjs scripts/step3-unit10-lifecycle-work.mjs bound.jsonl scripts/step3-unit10-checkpoint.mjs --memory
node --import ./scripts/step3-unit10-memory.mjs scripts/step3-unit10-tail.mjs >tail.jsonl
node scripts/step3-unit10-lifecycle-work.mjs paired.jsonl scripts/step3-unit10-checkpoint.mjs --paired-batch-trace
```

The memory probe matches the Node WASM by digest. It uses V8's disassembly to insert counters
at 167,982 instruction sites in a disposable instance. Counters group executed loads, stores
and byte lengths passed to `memory.copy` and `memory.fill` by native function index. Bulk byte
totals count repeated copies. They exclude scalar traffic and JS copies and do not measure peak
memory, distinct data or time. The paired trace separately observes selected function entries on
the unmodified module. Raw manifests identify the sources and installed binding. UUIDs, allocation
behavior and exact counts vary. These are observations on a pinned runtime.

Decode each archive with `base64 -d FILE | gzip -dc`. Each JSON line contains a journal path,
its UTF-8 content, byte size and SHA-256. Verify size and digest before reading the inner rows.

## Campaign and mounted results

The [candidate run](candidate-run.jsonl.gz.b64) uses the qualification source above. The
[initial run](initial-run.jsonl.gz.b64) used the [earlier guarded revision](https://github.com/benoit-gl/coedit/commit/a5d4ac78438f96d742bcf7f7aabb40daf1631afe)
before the ancestor check. Both used the [trie control](https://github.com/benoit-gl/coedit/commit/d1802941d7fc154af3ba94acd29f6f8f80ebdd14).
Match local and published revisions by Git tree. The local exports used Git metadata from the source checkout.
The two results are distinct observations. The initial run cannot certify the later validation path.

| Scenario | Result on the guarded layout                                                                                       |
| -------- | ------------------------------------------------------------------------------------------------------------------ |
| 1        | Pass. Both actor orders and serial controls passed for split and join on both layouts.                             |
| 2–4      | Pass. Checkpoint recovery matched the authored-base, visibility and independent replay checks.                     |
| 5        | Pass. Both lifecycle cases finished under the original 2,048 MiB old-space setting.                                |
| 6        | **Fail.** The entry-only campaign reports blocked. The separate memory probe establishes the local counterexample. |
| 7        | Pass for semantics. Split, join and all 12 measured correction bursts passed on the candidate.                     |

In the candidate run, the 500 and 5,000 prior edits yielded 523 and 5,023 verified effects,
591,108 and 5,702,845 encoded bytes and peak process RSS of 465,020 and 1,957,516 KiB.
All six forced lower-sorting writers rewrote native actor columns on first use. None of the six
count-ordered writers did. No following local edit registered another writer. The earlier campaign
also completed both lifecycles and all 40 measured correction bursts. Its 24 local p90 cells were
within target in that sample. Do not carry those ranks forward.

The [growth runs](growth.jsonl.gz.b64) used [the concurrency check revision](https://github.com/benoit-gl/coedit/commit/500c056e0e44a4e27633c6c89eb7c792fbfcb4df)
with the same adapter and mounted workload as the candidate run. See the [growth summary](growth.json)
and the raw per-operation ranks. Headless Chromium 156.0.8078.4 ran separate 60 and 80 ms cadence
cells with normal and delayed persistence and delivery. Each cell had one excluded warm-up and two
or three measured bursts. Alice edited while receiving Bob's first input, then sent a seven-edit
correction back. The batch case sent seven edits in each direction. All checks for exact material,
attribution, selection restoration, writer retention and reopen passed. Receipt used live projection.
Frame times end at the first matching animation callback before paint.

| Workload                 | Bursts | Remote median / max ms | Local frames seen / edits | Peak pending keydowns |
| ------------------------ | -----: | ---------------------: | ------------------------: | --------------------: |
| Candidate baseline       |     12 |           13.75 / 16.2 |                   83 / 84 |                     2 |
| 64 retained edits        |     12 |            11.9 / 16.1 |                   84 / 84 |                     1 |
| 64 unrelated Blocks      |     12 |            14.6 / 16.6 |                   84 / 84 |                     1 |
| 1,024 retained edits     |      8 |           12.35 / 16.0 |                   55 / 56 |                     2 |
| Seven edits, 64 retained |     12 |           17.45 / 26.5 |                   84 / 84 |                     1 |

All measured local editing keys published. Two frames coalesced. In the baseline 80 ms normal
cell, the first keydown was already 116 ms late before delivery. In the 1,024-edit 60 ms normal
cell the remote frame appeared about 20 ms after the first keydown. A later Backspace and its
successor arrived 117 and 184 ms late. The burst drained 275 ms after its last deadline.
The timestamps separate both stalls from the measured receipt interval. They do not identify
their causes. Other local work, including diagnostics, overlapped portions of the campaigns.
Treat these runs as characterization. The growth and final baseline per-operation tail results
remain inconclusive. The runs do not prove seamless behavior at larger sizes.

Run the following from the corresponding revision. Use a second checkout at the trie control
with the same pinned dependencies. Set `TRIE` to that path. For the initial campaign use ten
repetitions. The campaign exits 3 for incomplete scenario 6 evidence. Its summary does not
incorporate the separate memory findings.

```sh
node scripts/step3-unit10.mjs --trie-checkout "$TRIE" --adapter scripts/step3-unit10-checkpoint.mjs --native-trace --full-history --repetitions 3
node scripts/step3-unit10-browser.mjs --history 64 --repetitions 3
node scripts/step3-unit10-browser.mjs --blocks 64 --repetitions 3
node scripts/step3-unit10-browser.mjs --history 1024 --repetitions 2
node scripts/step3-unit10-browser.mjs --history 64 --batch --repetitions 3
```
