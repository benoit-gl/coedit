# Writable paragraph join at the authored Version

Alice joined the left `blue ` and right `green` while Bob inserted `!` in the right paragraph offline. After both
peers exchanged changes, their ordinary reads showed one left paragraph containing `blue gr!een`. Alice located
the gap after `!` using that writable read and submitted `?` with the same revision. Each peer then received
the other's frozen packet, received it again, and reopened its own saved document.

| Layout                       | Native actor sorting first | Alice's reopened left | Bob's reopened left | Right Block on both |
| ---------------------------- | -------------------------- | --------------------- | ------------------- | ------------------- |
| Automerge trie               | Alice                      | `blue gr!?een`        | `blue gr!?een`      | Retired             |
| Automerge trie               | Bob                        | `blue gr!?een`        | `blue gr!?een`      | Retired             |
| Writable-open change message | Alice                      | `blue gr!?een`        | `blue gr!?een`      | Retired             |
| Writable-open change message | Bob                        | `blue gr!?een`        | `blue gr!?een`      | Retired             |

The right Block had no placement, visible InlineContent owner or payload after either exchange, duplicate
delivery or reopen. Both peers retained the five original effects. The `!` kept Bob's human Origin, the `?`
kept Alice's and the surrounding characters kept the seed Origin. The four serialized controls reached the same
material with a v1 same-generation run. The [prior writer](WRITABLE_CONTINUATION.md) failed all four concurrent
cases. [Trie journal](versioned-trie.jsonl) · [Change-message journal](versioned-change-message.jsonl)

## Authored position and replay

The concurrent writers independently formed readiness roots on their first exchange. Alice's v2 run for `?`
names her own exact post-exchange root V, the left InlineContent and generation, and Bob's original run at
source-end offset 1. The original Bob run remains committed in the right generation. The successor's liveness
records belong to the left Block and InlineContent. The runner checks those commitments before and after the
second exchange and rejects a separate attempt to write in the retired right paragraph. The material dictionary
comes from the fixture text, structure, effects and Origins independently of the routing algorithm.

Each reopened copy also materialized the common base, Alice's join, Bob's pre-exchange edit and both
first-exchange frontiers from its saved history. Bob's private edit still belongs to the right paragraph.
Both first-exchange frontiers contain his edit in the left paragraph without Alice's later `?`.

The malformed controls recommit a successor with the seed's visible `e` as its predecessor at offset 8, or with
Bob's genuine predecessor and offset 9. Both packets carry valid record and manifest commitments. Open and staged
receive reject each, and Bob's accepted heads, snapshot and ordinary revision survive the failed receive.
A separate plain delete concurrent with an edit keeps the edited Block live. Omitting the Block retirement
from an otherwise identical join leaves an independently live empty right Block.

## Reproduce the four cases

Use the implementation checkout with its pinned dependencies. The profile records the source and lockfile hashes,
the native layout and the runtime. Each concurrent row contains the writers' native actor order, original heads,
authored root, source and successor Refs, duplicate/reopen results and per-peer historical material.

```sh
experiment=$(git rev-parse --show-toplevel)
node scripts/step3-paragraph-delivery.mjs --versioned-continuation > /tmp/versioned-trie.jsonl
```

For the second layout, first reconstruct the
[archived writable-open checkout](../writable-open/REPRODUCE.md#recover-the-measured-code-and-original-observations).
Run the following from that checkout with `experiment` pointing to the implementation checkout. Apply the new
bootstrap and liveness changes to the message-native document so it continues to use its archived publication,
activation and provenance paths. Use PR 69 as the last shared native
patch because later checkpoint changes target the trie alone. Copy the common qualification sources and runner
from the implementation.

```sh
field=qualification/step3/immutableRuns
plan=3c21c9118c9da63adf5389b70a335de0b00f5b90
archive=qualification/step3/comparison/evidence/immutable-runs/writable-open
git -C "$experiment" diff "$plan" 44fc5659dcac25f3f42ec05dd1a6f182dbf9571a -- "$field/nativeDocument.ts" > /tmp/versioned-native.patch
git apply --check /tmp/versioned-native.patch
git apply /tmp/versioned-native.patch
for module in automergeCarrier commands joinRoute liveProjection protocol record sourceIndex; do
  cp "$experiment/$field/$module.ts" "$field/"
done
cp "$experiment"/scripts/step3-paragraph-*.mjs scripts/
mkdir -p "$archive/raw/followup"
cp "$experiment/$archive/raw/followup/probe-paragraph-lineage.jsonl" "$archive/raw/followup/"
node scripts/step3-paragraph-delivery.mjs --versioned-continuation > /tmp/versioned-message.jsonl
```

Each layout must exit zero and end with `{"kind":"versioned-complete","passed":true}` after both actor orders,
the two serialized controls and liveness controls. The observations qualify a single interior concurrent insertion
across one paragraph join. Checkpoint recovery, mounted-editor delivery and ordinary-edit performance have separate
experiments in the [unit 10 plan](../../../PARAGRAPH_DELIVERY_EXPERIMENT.md).

Only documents created with the version 2 bootstrap setting opt in. A v1 document keeps its original
same-generation semantics. The versioned candidate refuses a deletion that would erase routed foreign units, and
a structural retirement that would retire a token across entity scopes, before publishing the command. These
limits leave general selection, deletion and later structural edits open.
