# Concurrent paragraph edit delivery at a retained frontier

The bounded cold projection delivered Bob's interior insertion on both layouts. A split produced the two paragraphs
`"blue "` and `"gr!een"`. A join retired the right Block and InlineContent in the projected state and produced the
single left paragraph `"blue gr!een"`. The writable carrier still loses the visible insertion on split and revives the
right Block on join. Unit 10 remains open. [Experiment plan](../../../PARAGRAPH_DELIVERY_EXPERIMENT.md)

## What happened to the right Block

| Observation                                                | Writable carrier with explicit Block retirement                                      | Cold projection of the same commands                                                                             |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| Alice joins before exchange                                | Right Block non-live, with no placement or visible payload. Left reads `blue green`. | Same.                                                                                                            |
| Bob's offline edit arrives, or Alice's join arrives at Bob | Two live, placed Blocks. Left reads `blue green`. Right reads `gr!een`.              | Right Block non-live, with no placement, visible owner entry or payload. One left paragraph reads `blue gr!een`. |
| Duplicate delivery and save/reopen                         | Both Blocks remain live.                                                             | Right stays retired. The left still contains one Bob-attributed `!`.                                             |

Alice's join includes the existing observed Block deletion in the same command as the paragraph transition.
It retires the tokens she saw. Bob's original insertion, authored on the older source, supplies new liveness tokens
for its InlineContent and owning Block. Both survive native merge. This accounts for the extra Block even though
Alice's local join was correct. The two layouts yielded the same outcomes in both actor orders and both directions.
The script checks liveness, placements, projected Block order, owner IDs, payloads, per-span Origin and effect IDs
independently of the routing algorithm. [Trie journal](trie.jsonl) · [Change-message journal](change-message.jsonl)

## How the cold projection routes one insertion

The reader starts from validated immutable records at the selected frontier. It looks for two sibling commands
authored against the same base. One records a split or join and the other inserts a single source run. At the edit's
actual dependency view, the reader verifies the anchor and finds the source units to either side. Both units must
map through lineage to adjacent units in one live destination generation. The reader inserts the original run text
and Origin there. It treats only that insertion's two liveness contributions as supporting the destination. An
independent live token still supports the old owner. All original commands and native heads remain available for
historical reads. [Projection code](../../../../../../scripts/step3-paragraph-projection.mjs)

Each row compares the common base, Alice's private branch, Bob's private branch and the merged frontier with
independent expectations. It extracts the exact native heads from the combined document after exchange, duplicate
delivery and reopen, clones the historical view before saving it, and verifies the extracted heads before reading.
Both layouts preserved the text and Origin on each historical branch and the exact set of effects. The join adds
`alice/join` once. Bob's contribution to the fixture remains the original `bob/offline-insert` effect.

Three controls isolate the result. An ordinary Block deletion concurrent with Bob's edit leaves the right Block
live in all four peer/order cases per layout. Omitting the explicit Block retirement from a join leaves an empty
right Block visible even when the cold reader delivers Bob's edit to the left. An insertion at the exact split
boundary produces an unsupported result. The interior cases provide no evidence for selecting a boundary affinity.

This is a read-only, full-history materialization experiment. It does not supply an ordinary writable index for the
merged result. The [writable continuation experiment](WRITABLE_CONTINUATION.md) tested a following ordinary edit
at the delivered insertion. Both layouts preserved the two effects but placed them in different live paragraphs.
Checkpoint recovery, mounted-editor delivery and ordinary-edit eligibility remain open.

## Reproduce the observations

From the repository root with the pinned dependencies installed, run the following in a shell. The trie harness
prints one JSON Lines journal to stdout. A completed run ends with a `complete` row. Each case refers to a dictionary
of material observations by index. `expected` comes from the command tape, `native` from the standard carrier
snapshot, and `candidate` from the cold projection. A mismatch exits unsuccessfully.

```sh
experiment=$(pwd)
node scripts/step3-paragraph-delivery.mjs > /tmp/paragraph-trie.jsonl
```

For the writable-open comparison, reconstruct the measured PR 59 checkout using the
[archive instructions](../writable-open/REPRODUCE.md#recover-the-measured-code-and-original-observations).
From its patched checkout, reproduce the original eight-row journal before adding the experiment files.
Then copy the harness, projector and fixture wrapper from the experiment checkout. Keep the archived native
document and record-store implementations in place.

```sh
archive=qualification/step3/comparison/evidence/immutable-runs/writable-open
node scripts/probe-paragraph-lineage.mjs > /tmp/paragraph-original.jsonl
cmp /tmp/paragraph-original.jsonl "$experiment/$archive/raw/followup/probe-paragraph-lineage.jsonl"
cp "$experiment"/scripts/step3-paragraph-*.mjs scripts/
cp "$experiment/qualification/step3/immutableRuns/automergeCarrier.ts" qualification/step3/immutableRuns/
mkdir -p "$archive/raw/followup"
cp "$experiment/$archive/raw/followup/probe-paragraph-lineage.jsonl" "$archive/raw/followup/"
node scripts/step3-paragraph-delivery.mjs > /tmp/paragraph-change-message.jsonl
```

The reproduced negative control matched the archived journal byte for byte. Both candidate journals record source and
lockfile hashes, layout, native frontier hashes and encoded fixture hashes. Fresh immutable record IDs can change
those fixture hashes on rerun. Node 24.19.0 and Automerge 3.4.1 ran headless on Linux. No timings were scored.

## Writable continuation after splitting a Block

Alice splits `blue green` before `green`. Offline, Bob inserts `!` after the `r` in the original Block.
After exchanging both packets, both peers must read `"blue "` in the original left Block and `"gr!een"` in
the new right Block. Alice uses that right paragraph's ordinary text and revision to insert `?` immediately
after `!`. After a second exchange, duplicate delivery and independent reopen, both Blocks must still be live
and in the same order, with their original InlineContent owners. The left must read `"blue "` and the right
`"gr!?een"`. The test checks the effect IDs and each character's Origin along with the text.
Each peer also reads the common base and both
private branches from its merged history. After Alice's follow-up, each peer must also recover the two Versions
from the first exchange, including Bob's `!` and the original Block identities.

On the carrier from PR #66, all four concurrent cases stopped at the first exchange. Both peers read
`"blue "` and `"green"`, so Alice could not address Bob's `!`. The four serialized controls gave Bob Alice's
split first and had him insert into the new right Block. All four passed through reopen.
[Trie results](writable-split-trie.jsonl) · [Change-message results](writable-split-change-message.jsonl)

Run the following in the implementation checkout, then in the
[reconstructed change-message checkout](VERSIONED_CONTINUATION.md#reproduce-the-four-cases)
with the same experiment scripts. Each layout runs both native actor orders. The command exits with status 2
if a case or control misses the expected material and 0 when all four runs in that layout pass.

```sh
node scripts/step3-paragraph-delivery.mjs --writable-split
```
