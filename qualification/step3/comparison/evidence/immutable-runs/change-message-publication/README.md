# Change-message native publication checkpoint

The change-message layout removes the [flat pack-map copy](../packed-publication/README.md). A valid first edit
after loading a single-head document with a new actor can still traverse unrelated native state. When the new
actor sorts before an existing actor, Automerge 3.4.1 remaps the operation columns and rebuilds the native object
index before committing the edit. The experiment stops at the
[publication gate](../../../ORDINARY_EDIT_REPRESENTATION_DESIGN.md#qualification-order-for-change-messages).
The [500 and 5,000-edit peer lifecycle](../pr55-lifecycle/README.md) and paced browser workload remain unexercised
for this layout.

## Matching a single edit

The [runner](../../../../../../scripts/step3-native-publication.mjs) uses the same logical command as the packed
checkpoint. The existing trie carrier prepares one insertion that changes `seed` to `seXed` with the original
human Origin. Each change-message run reopens a saved baseline and writes the exact same prepared records and
metadata with one of three actors. The existing actor owns all baseline changes. The other two actors are absent
from the baseline and sort before or after it. At paired points, the cases share baseline bytes, record IDs and
the prepared edit. Each resulting document independently reopens and matches the trie oracle's exact canonical
records, registry metadata, target text and Origin. The copy observation and trace reproduce the same native
change hash.

Each publication encodes one pack of seven records, emits two metadata operations to replace the semantic-root
cell, and advances seven Ref entries. There are zero native pack writes. The copy observer attributed only one
copy of the root's eight keys to the pinned WASM binding in all change-message cases. The child placement,
InlineContent owner and descriptor maps grow with unrelated commands and never appear as copy sources. The
earlier flat-map control copied 6 and 34 keys at 4 and 32 prior commands, respectively.

## Attribution

The [pinned actor insertion](https://github.com/automerge/automerge/blob/8d7b12f8da553afbb325e37a6c66942b8dd4d994/rust/automerge/src/automerge.rs#L1201-L1217)
enters an [OpSet rewrite](https://github.com/automerge/automerge/blob/8d7b12f8da553afbb325e37a6c66942b8dd4d994/rust/automerge/src/op_set2/op_set.rs#L1385-L1400)
when it inserts before a retained actor. The rewrite remaps actor indices in the columns and iterates the full
object index to rebuild it. Actor IDs and their relative sort order are valid native state. The selected WASM
interval includes that work in the first ordinary edit after load. This matches single-head activation in the
[landed native loader](../../../../immutableRuns/nativeDocument.ts), which uses a new native actor and only
emits a native-head join when multiple heads remain. An actor appended after all retained actors
still enters the insertion function, and the OpSet skips the rewrite. The existing actor needs neither.
The [change graph's insertion path](https://github.com/automerge/automerge/blob/8d7b12f8da553afbb325e37a6c66942b8dd4d994/rust/automerge/src/change_graph.rs#L151-L166)
still walks cached clocks and fragments for either new actor position. The higher-sorting control separates that
registration work from the OpSet rewrite.

| History varied     | Actor        | Prior commands | WASM calls | Calls in insertion | Loads / stores in insertion |
| ------------------ | ------------ | -------------: | ---------: | -----------------: | --------------------------: |
| Target history     | Existing     |              4 |      6,041 |                  0 |                       0 / 0 |
| Target history     | Existing     |             32 |      6,214 |                  0 |                           — |
| Target history     | Existing     |            128 |      6,185 |                  0 |                       0 / 0 |
| Target history     | Fresh after  |              4 |      6,113 |                 21 |                           — |
| Target history     | Fresh after  |            128 |      6,302 |                 77 |                           — |
| Target history     | Fresh before |              4 |      6,532 |                454 |               1,904 / 1,866 |
| Target history     | Fresh before |             32 |      6,732 |                471 |                           — |
| Target history     | Fresh before |            128 |      6,729 |                512 |               4,053 / 3,316 |
| Unrelated commands | Existing     |              4 |      6,423 |                  0 |                       0 / 0 |
| Unrelated commands | Existing     |             32 |      6,270 |                  0 |                           — |
| Unrelated commands | Existing     |            128 |      6,293 |                  0 |                       0 / 0 |
| Unrelated commands | Fresh after  |              4 |      6,484 |                 20 |                           — |
| Unrelated commands | Fresh after  |            128 |      6,412 |                 68 |                           — |
| Unrelated commands | Fresh before |              4 |      6,922 |                457 |               2,152 / 2,011 |
| Unrelated commands | Fresh before |             32 |      6,809 |                467 |                           — |
| Unrelated commands | Fresh before |            128 |      6,844 |                498 |               9,442 / 6,729 |

The traced stack for the lower actor enters the Rust actor insertion function and calls actor-column remapping
and allocation code beneath it. The dispatcher counts calls and memory events under that function. These
counters include compressed-column and allocation work, so the counts do not estimate the number of logical
objects or latency. The sorted-actor control and pinned object-index iteration identify which work is unrelated
to the one-character command. The experiment keeps the first edit in scope. Moving actor registration outside
edit publication or changing actor identity policy requires a separate plan decision.

## Reproduction

The [machine-readable observations](native-observations.json) preserve fixture, journal and native change hashes,
phase outcomes, measured counters and the runtime binding. Only memory traces report loads and stores. The raw
journals and exact synthetic fixture files were retained in the execution workspace. The runs used Node 24.19.0
and Automerge 3.4.1 on Linux x64.

The first command generates target-history fixtures. Reuse those fixtures for the other actor and trace modes.
A regenerated logical fixture can carry fresh record IDs. Choose a fresh output directory for each run.
Substitute `unrelated-packs` for the independent unrelated-command series.

```text
npm run step3:native-publication -- --layout change-message --actor existing --dimension target-history --mode calls --sizes 4,32,128 --out TARGET_EXISTING
npm run step3:native-publication -- --layout change-message --actor fresh-before --dimension target-history --mode calls --sizes 4,32,128 --fixtures TARGET_EXISTING --out TARGET_BEFORE
npm run step3:native-publication -- --layout change-message --actor fresh-after --dimension target-history --mode calls --sizes 4,128 --fixtures TARGET_EXISTING --out TARGET_AFTER
npm run step3:native-publication -- --layout change-message --actor fresh-before --dimension target-history --mode memory --sizes 4,128 --fixtures TARGET_EXISTING --out TARGET_MEMORY
```

The [focused tests](../../../../immutableRuns/changeMessageRecords.test.ts) cover multi-pack publication with
a large record, exact Ref reads, losing concurrent native changes, duplicate delivery, malformed messages and
UUID equivocation. They exercise physical record storage and leave full closed-command validation to the gated
carrier stage.
