# Packed native publication checkpoint

The flat packed Automerge layout fails the
[ordinary-edit work criterion](../../../../../../docs/MVP_VERIFICATION_PLAN.md#66-performance-qualification).
Publishing one attributed character copied the complete existing pack map as unrelated commands or prior target edits
accumulated. This is a shallow copy of the map's own keys and values. The observation does not measure recursive
copying of all retained byte scalars. The [packed qualification sequence](../../../ORDINARY_EDIT_REPRESENTATION_DESIGN.md#packed-qualification-sequence)
stops before integration at this gate. The full packed carrier and its 500- and 5,000-edit lifecycles were not exercised.

## What the ordinary edit did

The landed trie carrier authored genuine commands through its usual API. During fixture construction, the packed
publisher consumed each command's prepared entries and shared registry writer. It appended the new packs and applied
the complete metadata delta in one public Automerge change. Each measured edit inserted `X` into `seed` at offset two.
The seven resulting records fit in one pack. The decoded change contained one pack insertion and two operations
replacing the semantic-root cell. It authored zero placement, ownership or descriptor changes.

A separate untimed worker indexed the baseline document and its top-level maps by JavaScript object identity before
publication. It intercepted successful `Object.assign` calls inside publication and recorded the source object, its
precomputed width and the immediate pinned WASM binding caller. At all four points, this identified the existing
`records` map as a copy source. The document root also contributed a constant nine keys. With unrelated commands, the
target history stayed fixed. With alternating target insertions and deletions, unrelated state stayed fixed.
The edit, visible target and Origin were equivalent across the four points.

| Dimension       | Prior commands | Pack keys copied | Reopened records | WASM calls | WASM loads | WASM stores |
| --------------- | -------------: | ---------------: | ---------------: | ---------: | ---------: | ----------: |
| unrelated-packs |              4 |                6 |               58 |     10,266 |     59,489 |      48,191 |
| unrelated-packs |             32 |               34 |              338 |     11,007 |     66,749 |      53,206 |
| target-history  |              4 |                6 |               46 |      9,205 |     54,494 |      43,466 |
| target-history  |             32 |               34 |              242 |     10,212 |     62,168 |      48,667 |

Calls and memory instructions were traced separately on the same saved baseline and command at each point.
At each point, both traces counted the same function entries between the native boundaries. The copy observation
and both traces produced the same native change hash. Reopening each traced output reproduced
the trie oracle's complete canonical record set and registry metadata. The shared protocol projected the exact
target text `seXed` and its original human attribution. This oracle checks physical storage and projection.
Full carrier activation, closed-command authorization, readiness and editor lifecycle remain outside this checkpoint.
The copy attribution comes from the binding observation. Aggregate instruction counts do not identify map keys
or measure edit latency.

## Storage checks

The [detached H500 tape](../packed-prototype/inputs-manifest.json) supplied 502 original command groups and
3,511 canonical records. Replaying these into the new storage primitive, saving and reopening produced 502 packs.
All 3,511 exact Refs resolved through their physical slots. The semantic digest matched the archived trie inputs,
`234827865c404f1ba7451d29aedec6bdb262a5eb6b074ba125f7f3ca6498ebd7`.
This replay exercises the physical store separately from the measured one-character command.

The [focused storage tests](../../../../immutableRuns/packedRecordStore.test.ts) cover canonical bytes and
UUID ordering, concurrent alternatives, duplicate delivery, conflicting bodies, hidden rewrites and multi-pack
atomicity. A separate large-record case reopens a 328,205-byte single-record pack and checks its exact source and Origin.

## Reproduction

The [run archive](native-runs.zip) contains the four exact input fixtures and four complete native-run journals.
The runs used Node 24.19.0 and Automerge 3.4.1. Each journal records runtime sources, JavaScript and WASM hashes,
V8, fixture identities and phase
results. The call and memory workers share the same inputs and run separately from the binding observation.
The archive contains experimental fixtures and counter summaries. Full V8 instruction streams were discarded
by the [profile's streaming counter](../../../IMMUTABLE_RUN_PROFILE.md#native-publication-diagnostic).

Extract both dimension directories from the ZIP into a fresh directory named `INPUTS` at the repository root.
Use your system’s archive utility, such as **Extract All** in Windows File Explorer. From the repository root,
supply the chosen dimension’s extracted directory as `--fixtures` in both modes. Each run needs its own new output
directory. The
[packed native profile](../../../IMMUTABLE_RUN_PROFILE.md#packed-qualification-profile) also describes fixture generation.

```text
npm run step3:native-publication -- --layout packed --dimension unrelated-packs --mode calls --fixtures INPUTS/unrelated-packs --out NEW_CALLS
npm run step3:native-publication -- --layout packed --dimension unrelated-packs --mode memory --fixtures INPUTS/unrelated-packs --out NEW_MEMORY
node qualification/step3/comparison/evidence/immutable-runs/packed-publication/replay-tape.mjs
```

For the target-history pair, select `--dimension target-history` and `--fixtures INPUTS/target-history`.
