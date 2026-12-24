# Guarded pair qualification

**Unit 10 remains open.** The current message layout fails the local ordinary-edit criterion in
[verification §6.6](../../../../../../docs/MVP_VERIFICATION_PLAN.md#66-performance-qualification).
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
