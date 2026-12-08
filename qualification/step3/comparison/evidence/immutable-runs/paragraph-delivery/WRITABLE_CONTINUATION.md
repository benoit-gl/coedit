# Writable continuation after a paragraph join

The v1 writer failed all four concurrent destination cases. Alice tried to insert `?` immediately after Bob's
delivered `!`. After both peers exchanged again and reopened, the surviving left payload read `blue gre?en` and the
right Block was still live with `gr!een`. Both effect IDs and attributed insertions survived. The durable anchor,
the placement of the edits and the liveness of the consumed Block failed the experiment.

The intended result was one live left Block with `blue gr!?een`, human Origin `bob` on `!`, human Origin `alice`
on `?` and the seed Origin on the surrounding text. The right Block had to stay non-live, with no placement,
visible owner entry or payload. The fixture started at the join in the [cold delivery experiment](REPORT.md).

| Write attempted                                                                        | Recorded predecessor of Alice's `?`       | Writable state on both reopened peers    |
| -------------------------------------------------------------------------------------- | ----------------------------------------- | ---------------------------------------- |
| Surviving left InlineContent, offset 8 from the cold projection                        | The seed's first `e` in `green`           | Left `blue gre?en`, live right `gr!een`  |
| Original right InlineContent, immediately after the actual Bob run                     | Bob's original `!` at source-end offset 1 | Left `blue green`, live right `gr!?een`  |
| Serial control, Bob inserts on the left after receiving the join, then Alice continues | Bob's original `!` at source-end offset 1 | Left `blue gr!?een`, right Block retired |

The trie and writable-open change-message prototype each ran both native actor orderings. All four original-source
controls found Bob's exact run. All four serial controls met the destination, anchor, attribution, structure and
history checks. [Trie journal](writable-trie.jsonl) · [Change-message journal](writable-change-message.jsonl)

## Method

In the concurrent cases Alice joined the paragraphs while Bob inserted offline in the right paragraph. Both
writers saved their branches before receiving the other's. Each independently merged those branches and produced
its own readiness root. The cold projection of each first-exchange frontier passed the prior experiment's oracle.
At that same frontier the writable carrier already exposed two live Blocks. Alice read a fresh ordinary-edit
revision, submitted one `insert-text` through `applyOrdinaryChange`, and saved the resulting document.

In the destination case the visible left text was `blue gr!een`. Its writable source index still contained
`blue green`. Offset 8 was valid in both views. In the original-source control Alice addressed offset 3 in the
writable right payload. For each command the runner inspected the committed run Ref and source-end offset, checked
the actual authored dependency root, and recorded the Block and InlineContent receiving its liveness contributions.
The original Bob run's content commitment was checked before and after Alice's write.

For the second exchange, each peer received the other's saved packet. Both received the same packets again for
duplicate delivery, then each reopened its own encoding. At each point the runner checked both committed run
identities, the follow-up anchor and Origins, and compared the full writable material against the fixture expectation.
It also rematerialized both pre-successor frontiers from each peer's bytes and checked their results against the
original observations. The first-stage cold reader explicitly refused the successor frontiers. The journals record
that refusal separately from ordinary write acceptance and writable readback.

## Reproduction and disposition

From the root of the experiment checkout, with its pinned dependencies installed, run:

```sh
node scripts/step3-paragraph-delivery.mjs --writable-continuation > /tmp/writable-trie.jsonl
```

For the change-message prototype, follow the [reconstruction and overlay instructions](REPORT.md#reproduce-the-observations)
using this checkout's three `step3-paragraph-*.mjs` scripts and fixture wrapper. From that patched checkout run:

```sh
node scripts/step3-paragraph-delivery.mjs --writable-continuation > /tmp/writable-change-message.jsonl
```

Exit status 2 with a terminal `continuation-complete` row records a completed experiment that missed the writable
criterion. Status 0 means every destination case passed. A failed assertion or setup error interrupts the run.
Each case links to full material rows by index and records the frozen packets, native frontiers, original and
successor run identities, and the writable checks on Alice and Bob in that order. The profile binds the measured
sources and lockfile. Both layouts used Node 24.19.0 and Automerge 3.4.1.

Unit 10 remains open. A writable design must identify the displayed gap in the surviving left paragraph at the
author's actual base, retain its relationship to Bob's source, and direct the new liveness contributions to that
paragraph. The current immutable-run grammar validates an ordinary anchor within one text generation. Choosing
how to encode and validate that relationship was the outstanding design question. The subsequent
[versioned continuation](VERSIONED_CONTINUATION.md) exercises the selected authored-Version design.
[Ordinary-edit representation design](../../../ORDINARY_EDIT_REPRESENTATION_DESIGN.md)
