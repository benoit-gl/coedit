# Ordinary-edit representation design

## Decision and status

Step 3 unit 10 will qualify an immutable-run representation through the supported public APIs of pinned Yjs
13.6.32 and Automerge 3.4.1, inside one native document per candidate. Native-library changes, forks,
subdocuments and a cross-document commit coordinator are outside this design. The document's Blocks,
InlineContents, tags, Media Types and attribution requirements remain unchanged.

PR 54 landed this shared design. PR 55 landed the immutable-run implementation and the
[Automerge trie qualification evidence](IMMUTABLE_RUN_RESULTS.md). The trie still exhausts the historical
experimental heap budget while opening the peer in the [5,000-edit lifecycle](evidence/immutable-runs/pr55-lifecycle/README.md).
PR 56 defined [packed Automerge record storage](#automerge-packed-records). Its
[publication checkpoint](evidence/immutable-runs/packed-publication/README.md) rejects the flat map at the first gate.
PR 58 planned [records in native change messages](#automerge-change-messages). The
[publication checkpoint](evidence/immutable-runs/change-message-publication/README.md) finds disqualifying
native actor registration on the first edit by a valid new actor. A separate
[writable-open experiment](evidence/immutable-runs/writable-open/REPORT.md) moved registration to activation and
reached the headless and editor stages. The measured implementation is archived as patches.
The [negative results](ORDINARY_EDIT_RESULT.md) and the open eligibility disposition remain part of the comparison.
Gate B owns carrier and structural allocator selection. Gate C owns the Range representation.

The [assessment](MERGE_10_DESIGN_ASSESSMENT.md) records the source-bound counterexamples and alternatives. The
user selected the public-API direction after comparing native-library maintenance with a richer internal
representation. The additional sequence and projection machinery below is an explicit cost of this direction.

The [scaffolding plan](../../../SCAFFOLDING_PLAN.md) owns work order; the
[verification plan](../../../docs/MVP_VERIFICATION_PLAN.md#66-performance-qualification) owns the mandatory
ordinary-edit criterion. Existing payload, structural, Origin, History and Range authorities continue to
control observable behavior. Neither an internal size parameter nor a native-operation count becomes a product
capacity limit.

The cost gates in the earlier experiments below explain their original disposition. Preserve the
instrumentation and counterexamples. For current qualification, exercise the all-command byte layout under
[sustained input](PARAGRAPH_DELIVERY_EXPERIMENT.md#sustained-input) and judge local feedback and backlog
under §6.6. The structural, semantic, atomicity and lifecycle requirements still apply.

## Live delivery from native changes

Exercise the pinned public Automerge sync API inside the qualification adapter. The native
document remains authoritative. All combinations of legitimate concurrent edits must project,
including unexpected text order or overlapping corrections. Treat a failure to interpret such
a combination as a representation defect. Never reject it merely because the receiver has
edited since the shared version. Store no independent semantic winner or authoritative edit log.

For an ordinary packet on synchronized peers, stage native receipt and project the new source
facts into disposable indexes. Limit defensive checks to the incoming command, its actual base
and affected concurrent work. Do not trust a wire claim of ordinary editing or allow malformed
facts to poison the next save. Publish atomically, keep the writer and invalidate stale receipts.
Retain the existing reconciliation boundary for structural, catch-up and unsupported cases.
Count any fallback on an ordinary workload against ordinary delivery. Leave full replay on
fresh import and use it as a separate correctness oracle after measurement.

Compare against the [ordered writer observations](UNIT10_SCENARIOS.md#ordered-writer-results).
Measure native staging separately from adapter projection and mounted refresh. Check duplicates,
diverging writers, selection, Origins, History, following edits and convergence after reopen.

### Atomic delivery of ordinary edit batches

Classify a sync packet by its actual changes. A short sequence of typing and correction commands
can arrive together, including a join with the receiver's earlier work. Treat that sequence as
ordinary editing. Use the same single staged native receipt and retain the original commands,
join records, attribution and dependency order. Do not publish a join after each command.

Prepare each edit at its own authored gap, including earlier changes in the packet that it observed.
Apply its source facts to the merged preview. Keep one reversible journal per affected text generation
and publish the packet once. Duplicate delivery must leave the revision unchanged. A later unsupported
command sends the whole packet to staged reconciliation. A failed packet must leave the previous
editable state, saved bytes and retained Versions intact. Keep the full replay oracle after delivery.

### Qualification adapter

The [live projection results](UNIT10_SCENARIOS.md#live-projection-results) use an isolated
writable copy for native receipt. Read the actual change delta after sync. A single ordinary
command needs an available predecessor, a warm text generation and an interpretable concurrent
suffix. Check its exact record members by running the command codec for that target at the
authored gap. Temporarily hide concurrent insertions and undo only the relevant erasure counts
for that read. Restore the current view before adding the incoming runs at their source anchors
and counting overlapping erasures. An older writer's different chunk boundaries can still be
legal. Use staged reconciliation on a mismatch, just as for structural work
or an unavailable dependency view. Never replace the sender's command with regenerated bytes.

An incomplete sync packet can be a normal exchange. Automerge can request an omitted dependency
on the next round. Associate the temporary fork with that connection's returned sync state only.
Leave the published heads, editor receipts, other links and saved bytes unchanged. Bring the fork
up to date with local work when the next packet arrives. Project or reconcile only once all
dependencies are present. Dropping the connection discards the pending exchange. Standalone
saves and imports still require complete history.

When frontiers diverge, derive a common join ID and a dedicated one-change actor from the sorted
native heads. Apply that change back to the staged document and retain the editor's original
writer. This adds a second writable copy and another actor to account for on concurrent delivery.
Equal inputs now yield the same join. Three peers can form different intermediate joins. After
checking incoming joins, advertise their shared work without echoing private acknowledgements
back and forth. Derive the same disposable frontier after live receipt, reconciliation and reopen by
walking back through joins whose parents are all joins. Only outgoing messages use this
reduced frontier. If a native peer offers an omitted join that we already hold, include it
in the reply on that connection. This exceptional reply can require an extra native fork.
Keep other connections and any newer private joins out of that acknowledgement.
Receive against the full accepted document so that a hidden join remains available as a
dependency and an explicit duplicate of that join leaves the revision unchanged.
Keep every edit, capture and local readiness root in the saved native document. Peer heads can
differ even at equal material. The next publication carries its actual dependencies.
A packet that needs reconciliation after this optimization still incurs that cost.
For a subsequent Version capture, check its exact maximal heads at cold validation. Automerge can
also list the retained writer's previous change as a dependency of the capture. Omit a redundant
parent from the expected heads only when native ancestry proves it is already covered.

Refresh the affected mounted editor, preserve the live selection through source positions and
keep the active binding current. An inactive editor refreshes on focus. Reject transactions
created for an earlier binding even when its visible string is identical. Check saved state with
detached cold replay after the timed burst. These are qualification changes to Coedit only.

### Settlement investigation

The [paired probes](UNIT10_SCENARIOS.md#native-work-during-delivery) found two native forks and
one additional actor on every repeat concurrent receipt. Isolate the two mechanisms in separate
exports of the change-message experiment using the pinned public Automerge API.

1. Record the accepted heads and writer before native receipt. Try integrating directly during
   a synchronous, private operation. Restore the accepted document from its prior heads on error,
   an incomplete exchange or a transition to full reconciliation. Check the bytes, the next edit,
   pending dependencies, retained Versions and the independently reopened result. Include a native
   failure and a later semantic failure. An inexpensive successful path alone is insufficient.
2. Separately try writing a concurrent join with the retained writer. Give independent joins
   distinct identities. Check following commands, equal material, native heads, saved history and
   reconnects. Measure both one-way delivery and simultaneous sends, including all acknowledgements
   until idle. Account for work moved to another packet or the next local edit.
3. Combine only compatible changes. Keep incomplete, rejected and divergent runs as evidence.
   A candidate must still provide one native head before ordinary editing, bounded local publication,
   private failure and exact replay. Do not relax the current checks to admit an experiment.

If restoration changes the encoding, compare replay in original native order. If independent
joins create more acknowledgements, test retaining the disposable advertisement copy between
sends. Count the initial fork, incremental replay, any repeated scanning of hidden joins, lag
behind local publication and extra retained state. Keep a single authoritative document.
Test divergent third-party input and cold reconnect before recommending either approach.

The [settlement results](UNIT10_SCENARIOS.md#settlement-results) leave the adapter and carrier unchanged.
Ordered replay saved a fork in the sample but retained a new actor per common join. Independent
joins on the existing writer triggered full reconciliation or hid history expected by native peers.
Record any proposal to change the readiness or History contract separately before adoption.

### Deferred join investigation

Test one exception to [single-head readiness](#causal-readiness-roots-and-bounded-ordinary-metadata)
on a separate change-message layout. Keep private staged receipt. When two concurrent ordinary
edit heads remain, project both immediately and cache their exact semantic union. Save and
reopen those two heads without writing a native change. Reconstruct the same union from them.
Keep the existing reconciliation path for wider or unsupported inputs and count its work.

Carry the two-input join record in the next real edit or Version capture. Check the inputs
against the actual native dependencies and the command against that union. Verify that the
mutation creates just one native change, preserves the author and leaves one head. Exercise
two simultaneous successors, a redundant writer dependency, a third concurrent writer, rollback,
independent replay, exact Version material and reconnect. A saved checkpoint still requires a
settled frontier. Distinguish capturing a Version from issuing a validation checkpoint.

Compare complete exchanges through idle and paired seven-edit receipts against the original
layout. Inspect the first local edit after receipt for copies, actor growth, native rewrites,
history traversal and bounded record counts. Time mounted delivery during local typing. Keep
incompatible results and untested cases explicit. The two-head case is an experimental scope,
not a limit on valid documents. This investigation does not adopt a new readiness contract.

The [deferred join results](UNIT10_SCENARIOS.md#deferred-join-results) show the pair surviving
reopen without a new actor. One native staging fork remains per receipt. A third concurrent
edit after reopen or an ordinary edit concurrent with a Version can still require reconciliation.
The experiment keeps the original adapter and checkpoint requirements in force.

### Continuing from a deferred pair

Use a further isolated overlay to investigate the remaining cold paths. Keep the saved native
document authoritative and preserve the prior experiment as a control.

1. Issue a local validation checkpoint for a pair only when activation preserves the exact saved
   heads. Rebuild its temporary semantic union from native evidence. Check empty and nonempty
   suffixes, stale or partial frontiers, damaged receipts, fresh import and retained Versions.
   A wider input requiring a generated change must still be saved before checkpoint issuance.
2. During cold activation recover the counts of concurrent clocks and overlapping erasures needed
   to project an ordinary edit from an earlier common base. Check both full open and checkpoint
   reuse, duplicate delivery, anchored insertion, deletion, rollback and a third concurrent writer.
   Keep the wider settlement visible in work accounting.
3. When a local Version and an incoming ordinary edit observe the same frontier, test whether
   staged projection can settle the maximal edit while preserving the Version. Cover both native
   actor orders, reconnect and independent replay. Continue to cold-validate incoming captures.
4. Compare complete receipt and first local publication on both layouts. Include growing unrelated
   state or History, native forks, generated changes, projection and mounted feedback. Preserve
   failures and fallbacks on ordinary input. Keep the current adapter unchanged.

The [continuation results](UNIT10_SCENARIOS.md#resuming-a-deferred-pair) retain the two native
heads on checkpoint reuse and project both measured ordinary arrivals. Keep the experiment
isolated. Duplicate settlement labels require special care because native concurrency alone
does not establish semantic independence. Wider settlement, failure isolation and recurring
native work remain open.

## Native bytes for oversized commands

Follow the [repeated-copy result](evidence/immutable-runs/guarded/deferred-work/README.md) with a
qualification-only variant of the guarded pair. Keep the original layout as a control. Select
`step3-immutable-runs-root-bytes-v1` at genesis. A load must follow the stored layout. No migration,
extra preparatory write, production format or upstream change is part of this experiment.

Keep the existing canonical pack partition and message encoding. In the experimental layout, a user
command whose complete encoded record set exceeds 8,192 bytes writes those exact UTF-8 bytes as one
native scalar in place of the semantic-root cell’s boolean value. The key still identifies the root.
Use a fixed change-message tag. Splitting on total encoded size covers both a single large record and
many smaller records authored together. The cutoff separates the roughly 4–6 KiB small controls from
the large replacements. It is an experimental routing parameter owned by this qualification layout,
never a content limit. Changing it requires a new variant and repeated qualification.

Read only the authored change to recover its bytes, even if a later edit or a concurrent winner
replaces the cell. Check exact placement, canonical encoding, commitments, root, operation set and
dependencies. Keep metadata, any folded join, and the command in one atomic change. Small commands,
genesis, standalone settlement and Version capture retain their existing encoding.

Exercise malformed and overwritten records, rejection without partial publication, two writers,
retained Versions, checkpoint reuse and cold replay. Re-run the local work and mounted controls
under [verification §6.6](../../../docs/MVP_VERIFICATION_PLAN.md#66-performance-qualification).
Vary History separately, including a series made entirely of small commands. Check which costs
persist on the first and later edits after reopen and during ordinary delivery. Keep unresolved
evidence explicit. A better result for large replacements alone cannot qualify unit 10.

The [integrated results](evidence/immutable-runs/guarded/root-bytes/README.md) show smaller allocator
moves after large replacements. Repeated copying of older small commands still fails the criterion.
The separate native sensitivity control establishes no new Coedit storage contract.

## Native bytes for every authored command

Test the [native-only result](evidence/immutable-runs/guarded/root-bytes/README.md#isolate-the-source-of-the-remaining-cost)
through Coedit. Create a separate qualification lineage, `step3-immutable-runs-command-bytes-v1`,
with `nativeRecordBytes: "all"`. Use the same fixed tag and root scalar as the oversized variant for
every authored command, including an edit carrying a deferred join. Keep the existing message format
for genesis, Version capture and standalone joins. These operations carry no new user command.
Require the saved layout's encoding when reading every change, including overwritten roots. Preserve
the guarded and threshold controls without migration, extra writes or changes to Automerge.

Compare the threshold and all-command layouts with the same small edits, unrelated History, large
replacements and open routes. Check the actual scalar lengths separately from the tag. Include
live and cold replay, exact Versions, checkpoint reuse, concurrent edits, failed delivery and
mounted feedback. Exercise receipt of a single peer edit separately from local publication.
Investigate remaining growth before attributing any work to the previous edit under
[verification §6.6](../../../docs/MVP_VERIFICATION_PLAN.md#66-performance-qualification).
Retain raw observations and keep long lifecycle and paced delivery claims specific to the tested
layout. No production storage selection follows from this experiment.

The [measurements](evidence/immutable-runs/guarded/command-bytes/README.md) separate payload copies
from native change hash growth. The latter still depends on unrelated History at ordinary edit
boundaries, including in continuous input. This layout remains experimental.

### Repeated peer delivery during typing

An incoming change can be concurrent with a growing sequence of the receiver's local changes.
Reading each of their roots via `inspectChange` also decodes the native byte values. In the
[continuous input experiment](evidence/immutable-runs/guarded/continuous-input/README.md), retain
the immutable manifest reference already written by each successfully replayed local command.
Look it up by the exact native change hash when collecting concurrent roots. Read other changes
from the carrier as before. Still enumerate the native differences, inspect incoming changes and
check competing tips and dependencies.

The index is private to the open document. It confers no validation or checkpoint authority and
does not change any stored bytes, metadata or merge policy. Discard it on a successful cold
activation or replacement by the merged document. Budget one entry per local command since that
boundary. Long sessions can grow the index, and collecting concurrent roots still costs work
proportional to the number of differences.

## Writer registration and delivery

For the next Unit 10 experiment, keep the current native change format and generate a fresh writer ID
through an isolated helper. Prefer a fixed-width, big-endian count of registered native actors followed by
an independent random suffix. Use count zero at genesis. Obtain the count through public Automerge statistics
at open so that the first key need not scan or clone History. Reserve the ID without writing a change.
Register it with the first actual mutation. No registration-only change, timestamp prefix or separate
preparation action is needed. Existing native change metadata and required readiness joins are unchanged.

The count hints at sort order only. Independent writers can share a count. Random suffixes distinguish them.
Do not use the prefix to infer time, authorship, causal precedence or a semantic winner. Retain explicit
actor overrides for tests. Exercise legacy IDs, peers with the same prefix, delayed delivery and both sort
orders. Keep the local writer through staged merge. Verify duplicate delivery, retained Versions and exact
material with both old and generated IDs.

Apply [performance qualification](../../../docs/MVP_VERIFICATION_PLAN.md#66-performance-qualification)
to the trie and the change-message experiment. Attribute first-use native work with a pinned trace.
Keep the original first-edit failures under their original criterion. Record registration separately
without excusing other sweeps or treating absence of selected calls as proof of locality.
Isolate deferred work from first-use registration with an existing writer. Exercise the full interaction
under verification §6.6, including native reallocations after reopen. Record new evidence against
the guarded implementation and preserve the previous disposition under its original criterion.
Measure ordinary inbound edits during local typing separately from catch-up or structural reconciliation.
If the ordinary route uses cold admission, record its work and the affected input and frame intervals.
Repeat the checkpoint and long-history controls on the change-message candidate without empty registration
changes before proposing a layout. Retain the trie as a control. No production selection follows from
this experiment alone.

## Why immutable runs

A fixed live length does not bound a mutable native text object's retained formatting, deletion or insertion
history. Putting such objects in a native array can also move the positional search into the array. A derived
index does not remove either native operation. The proposed path therefore never edits an already published
source run and never uses a numeric native sequence insertion to locate existing text.

Each insertion creates bounded, immutable authored runs. Source text remains an exact ECMAScript string in the
record algebra below and must pass the candidate's existing text-domain/exact-preservation preflight. Its
attribution is fixed. Canonical record serialization does not widen that domain or normalize, repair or
transcode source text. Subsequent insertions attach new runs to source boundaries; deletion adds facts
identifying exactly the observed source intervals to hide. The original source and anchors remain available.
Only the local derived index splits or coalesces its display segments.

This is a carrier-private RGA-family text sequence protocol. Coedit owns its ordering, deletion visibility and
derived projection. Yjs and Automerge supply replicated record storage and native atomic publication; their
native text convergence and cursor guarantees do not prove this protocol correct. Its implementation and
maintenance cost must be included in unit 11's adapter-complexity comparison. It is not an already qualified
replacement for native text.

## Private state

The bootstrap fixes the native layout discriminator for the life of the document. The landed Automerge trie
uses `step3-immutable-runs-v1`. The packed qualification variant uses `step3-immutable-runs-packed-v1`.
The experimental change-message storage primitive uses `step3-immutable-runs-change-message-v1`. Each factory verifies its
discriminator before decoding records. All three layouts keep the logical Block registry and payload descriptors,
with text descriptors naming a fresh payload generation. The records below live in a native map for the trie and
flat packed layouts and in native change history for the change-message layout.

```text
native document
  layout discriminator
  structural registry and payload descriptors
  immutable records
    authored runs and observed-source deletions
    Block / InlineContent liveness additions and observed retirements
    qualification contexts, authored envelopes and v2 payload-effect evidence
    command manifests, causal readiness joins and qualification transition mappings
  existing explicit retained-state qualification captures

derived instance state, never serialized as authority
  validated entity / generation / effect indexes
  run-parent and sibling-order indexes
  visible-length rope and source-interval indexes
  instance-local revision receipts
```

Every record has a fresh carrier-private UUID, a kind, its target scope and a content-committed immutable
body. The source string is authoritative in that committed body; no mutable native text object is source
authority. These UUIDs are not Block IDs, InlineContent IDs or public Range identities. Logical actor/effect
pairs retain their current identity, idempotency and conflicting-reuse rules; a private record UUID does not
replace those checks. Existing qualification envelope and payload-effect semantics remain in force.

Ordinary edits append directly addressed records instead of updating broad liveness, context or evidence maps.
Liveness is still the existing observed-token rule: an edit adds fresh live tokens; a deletion retires the
tokens it observed. Unseen concurrent additions survive. The new storage shape must preserve that rule rather
than replace it with a last-writer flag. Structural transitions can do broader work, which is measured
separately.

Run source size is an implementation parameter to profile, not a chosen value in this design. Its direct owner
is the new qualification representation. Values and their change rule must be recorded in the implementation
profile under [capacity maturity rules](../../../docs/CAPACITY_AND_PERFORMANCE_TARGETS.md). No logical payload
is rejected merely because it spans many runs. The existing derived index's 256-unit pieces are not evidence
for a native run-size limit.

## Versioned record algebra and equality

The private layout uses closed JSON tuples rather than native object property order:

```text
Record = ["coedit-step3-record", 1, id, kind, scope, clock, base, effect, batch, ordinal, body]
Ref = [recordUUID, sha256Hex]
RootRef = Ref naming a genesis/command manifest or causal join
Scope = ["text", inlineContentUUID, generationUUID]
      | ["block", blockUUID] | ["inline", inlineContentUUID] | ["document"]
Clock = [counterDecimal, privateReplicaUUID] | null
Base = [acceptedRootRef, previousSameGenerationSourceMemberRefOrNull] | null
Effect = [actorIdString, effectIdString] | null
Ordinal = [operationCategory, operationIndex, memberIndex] | null
Anchor = [runRef, sourceEndOffset] | null
Origin = [qualificationKindString, originIdString]
```

Every tuple has exactly the displayed arity and primitive types. UUIDs use canonical lowercase UUID-v4
spelling; commitments are 64 lowercase hexadecimal characters. Counters are arbitrary-precision nonnegative
decimal strings, without leading zeros except `"0"`, compared numerically rather than lexically or as JS
floating-point numbers. Offsets/indices are nonnegative safe integers excluding negative zero. Strings compare
by exact ECMAScript UTF-16 units without trimming or Unicode normalization. Origin contains precisely the
kind/id fields validated by `assertQualificationOrigin`; this introduces no product Origin-catalog format.

| Kind                | Scope and special fields                                            | Exact body tuple                                                              |
| ------------------- | ------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `manifest`          | Document; clock/base/ordinal null; batch equals id; Effect required | Genesis or command body below                                                 |
| `join`              | Document; clock/base/effect/batch/ordinal null                      | `[sortedUniqueInputRootRefs]`                                                 |
| `generation`        | Text; counter `"0"`; Base required; id equals generation UUID       | `[exactMediaTypeString]`                                                      |
| `run`               | Text; Clock and Base required                                       | `[Anchor, exactSourceString, Origin]`                                         |
| `erase`             | Text; Clock and Base required                                       | `[canonicalObservedIntervals]`                                                |
| `live`              | Block or InlineContent; clock/base null; id is its token UUID       | `[]`                                                                          |
| `retire`            | Same entity scope; clock/base null                                  | `[sortedUniqueLiveRefs]`                                                      |
| `context`           | Document; clock/base null                                           | `[canonicalEncodedContext]`                                                   |
| `envelope`          | Document; clock/base null                                           | `["apply" or "restore", canonicalEncodedEnvelope]`                            |
| `payload-effect-v2` | Document; clock/base null                                           | `[effectIdentityString, acceptedAncestryRootRef, canonicalEncodedOperations]` |
| `transition-v1`     | Document; clock/base null                                           | Transition tuple defined below                                                |

All non-root records require a non-null Effect, batch UUID and ordinal, and exactly one containing command
manifest. Joins contain no semantic members or effects. The sole bootstrap manifest is the only
predecessor-free root. Unknown kinds/layouts/record versions, extra tuple elements and object-valued
extensions are invalid.

Existing qualification context and applied/restore envelope encoders define their embedded strings.
Reconstruct their admitted primitive fields and require exact re-encoding equality: unknown/duplicate embedded
JSON fields are rejected, not discarded by a permissive decoder. Effect must match the embedded logical
actor/effect identity. Ordered operation and placement arrays retain the existing codec order. The v2 payload
operations string is the `operations` array produced by the existing payload-effect operation encoding, with
exactly its allowed per-kind fields, types, Origin encoding and optional replacement-base fields; parse,
reconstruct through that operation codec and require exact JSON re-encoding equality. Its ancestry field is
separately defined below; the old flattened-parent encoder is not used for v2 ordinary publication.

An observed interval is `[runRef, start, end]`, with `start < end`, permitted source boundaries and source
material visible in the accepted base plus preceding same-generation members. Authoring unions
overlapping/touching intervals on one Ref and sorts by UUID, digest, start and end. Received lists must
already be canonical and nonempty. No-op text deletion emits no erase record; existing command/context
behavior remains. Retirement Refs must identify observed live tokens in the identical entity scope. Set-like
Ref lists sort by UUID then digest and contain no duplicates.

Construct fresh primitive tuples after validation, then `C = JSON.stringify(tuple)` without whitespace.
Receive C only when parsing, validation and reconstruction return exactly C; no caller `toJSON` hooks or
native object IDs participate. JSON's well-formed escaping preserves source UTF-16 units. UTF-8 encoding of
that canonical, well-formed JSON string is the digest input. Let `H = SHA-256(UTF8(C))`; a storage key is
`H + ":" + C`, with marker exactly boolean `true`. Record equality is equality of C, not hashes alone.
Recompute H before trusting a key or Ref. Including full C keeps different bodies enumerable even under forced
UUID/hash collisions. One UUID may have only one canonical body; equal duplicates deduplicate and unequal
bodies invalidate the candidate before publication.

Refs commit anchors, interval endpoints, predecessors, roots, lineage mappings and private positions to their
exact source bodies. A missing/mismatched Ref invalidates state, or is unresolved when a live position targets
an obsolete generation. Compare previously accepted keys with a staged incoming state before adoption; removed
commitments, observable non-true markers, equivocation and broken Refs refuse the merge. Cold loading
validates all supplied keys, Refs, memberships and captures, but cannot authenticate a wholly replaced
self-consistent history without a trusted external commitment. This qualification introduces integrity within
its admitted protocol, not authentication.

The implementation will declare direct qualification dev dependency `lib0@0.2.117` (MIT, already transitive in
the lockfile), using public `lib0/hash/sha256` for synchronous digests. Verify Node/browser exports with
known-answer and record fixtures. This planning change edits no dependency files. Digest time, source-copy
work and bundle size count in evidence; this avoids inventing a hash or adding an asynchronous publication
queue.

### Closed command membership and exact base

```text
GenesisBody = ["genesis", rootBlockUUID, ["settings", paragraphRoutingVersion, runSourceUnits], canonicalBootstrapContext]
CommandBody = ["apply" or "restore", acceptedBaseRootRef, contextRef, envelopeRef,
               payloadEvidenceRefOrNull, orderedOperationRows,
               exactStructuralOutputs, exactDescriptorOutputs]
OperationRow = [operationCategory, operationIndex, orderedOutputMemberRefs]
```

Genesis is admitted only as the layout's unique initial trusted root construction, with no
InlineContent/source members or predecessor. It has an explicit synthetic qualification identity matching its
bootstrap context; this is not a product Contribution. Semantic commands require the normal actor/effect pair.
Existing fixtures that omit it must supply a marked synthetic qualification context through the same command
path; the new variant does not admit unbound authored records or a privileged production mutation path.
Capture is an observation of committed state under the existing retained-state seam, not a semantic member;
restore uses a normal attributed command manifest. The bootstrap fixes paragraph routing for every retained Version.
Setting 1 uses same-generation anchors, setting 2 admits the writable join below, and setting 3 also admits interior
split routing. The settings value `runSourceUnits` is a positive safe integer. Runs are nonempty and at most that many UTF-16
units, with permitted boundaries; empty payloads have a generation but no run. Longer logical inputs are partitioned,
not rejected. Record the experimental value in the profile rather than promoting it into a payload-size limit.

Allocate batch UUID before preparing members. A member carries that UUID, not the manifest digest. Hash
members first, then the manifest commits their exact Refs. This avoids a member/manifest hash cycle. Manifest
id equals batch UUID; all members have its Effect. Operation categories, in the existing apply order, are
`block-delete`, `placement`, `inline-create`, `payload`, then optional `transition`; a restore has the single
`restore` operation. Indices are dense within each canonical input vector; payload order remains authored
order. Context, envelope and optional payload evidence occupy reserved metadata ordinals (`context`,
`envelope`, `payload-evidence`, each index/memberIndex zero). All other member ordinals equal their operation
row and position. Metadata Refs in CommandBody plus output rows are the exact member set; none may repeat, and
no other record bearing that batch UUID is admissible.

Validate bidirectionally: every member exists with matching batch, Effect, scope and ordinal; every semantic
record belongs to exactly one valid manifest. Each actor/effect pair and batch UUID identifies one authored
manifest; conflicting reuse rejects even if net visible text happens to agree. A replay reuses the same
committed members/manifest. There is one context and one matching apply/restore envelope, and payload evidence
exactly when the existing command semantics require it. The envelope authoring nonce equals batch UUID.
Dangling, surplus and mismatched members reject atomically.

Replay the envelope and ordered payload operations against the manifest's accepted base using an independent
model. For each insertion/replacement, output runs in member order must concatenate to exactly its submitted
source/Origin; erase outputs must equal its observed source selection, with no extra cancelling run/erase
pairs. New generations occur only for the corresponding whole-text creation/replacement or fixture transition.
Every real payload mutation adds both its owning Block and InlineContent liveness records in that same
operation row; no-op exceptions and structural/restore token additions or observed retirements match the
existing qualified rules. Validate ownership in the deterministic command prefix: the accepted base plus
exactly the earlier `inline-create` rows of this manifest. This admits creating an InlineContent under a Block
and initializing its text or opaque payload in one command. Reject conflicting ownership at creation; payload
members and both liveness records must bind to that prefix's owner. Later rows and concurrent winning owners
cannot substitute for it. A forged extra liveness refresh is invalid.

Structural outputs are closed tuples `['placement', BlockId, canonicalEncodedPlacement]`,
`['inline-create', InlineContentId, BlockId]` or `['block-delete', BlockId]`, in the envelope's existing
order. Output lists contain only the registry/descriptor writes required by that command. Ordinary appends to
an existing text generation leave both lists empty when those registers do not change; never serialize
unaffected descriptors or the document tree into an ordinary manifest. Descriptor outputs, ordered by
InlineContentId, are `['text', InlineContentId, exactMediaType, generationRef]` or
`['opaque', InlineContentId, exactMediaType, canonicalByteArray, Origin]`. Byte entries are integers 0..255.
Compare these with the command's prepared native writes and accepted-base semantics, including the native
replacement/effect proofs already exercised; do not compare an author's output to a later concurrent winner.
Restore's decoded target supplies its exact expected material. All member, structural and descriptor outputs
publish in the one native change.

For generation G, the accepted source base is precisely `projectG(closure(acceptedBaseRoot))` plus preceding
source members of this batch in G, in manifest order. Each source member's Base contains that same accepted
root and exactly the immediately preceding same-generation source member, or null for the first. No arbitrary
parent subset is allowed. A fresh generation has counter zero; a run/erase counter is one greater than that
base's maximum in G. Its anchor must resolve there, and deletion intervals must match the command's actual
visible selection. Validate against the manifest and its evidence, not a record's unverified claim to have
observed a smaller frontier. Cache projections/maxima on the honest authoring path; receive/load validation
may expand and replay. This commits to an exact accepted base, not proof of what an arbitrary author
psychologically saw or omitted from an external history.

### Private replica identity

Allocate a fresh UUID-v4 with trusted Web Crypto for each new authoring instance/branch, including reload and
clone. Store it in its authored clocks, never in a shared mutable replica register; loaded record identities
stay unchanged. It is distinct from Contributor/Origin identity and need not equal the native Automerge actor
or Yjs client ID. Source counters derive from accepted roots and preceding batch members, not from a reset
local timer. Validate canonical replica UUID spelling and clock consistency at load/receive. Correctness does
not assume random collision is impossible: the final run UUID breaks equal counter/replica ties; a repeated
run UUID is either the identical committed record or invalid equivocation. Forced duplicate replica IDs and
complete-rank collisions are qualification cases, never an excuse to order by arrival.

## Causal readiness roots and bounded ordinary metadata

A root's closure is its causal ancestry plus its own members. A join's closure is the union of its input root
closures; it introduces no source, liveness, semantic effect, Contribution, Version or product Checkpoint.
Join inputs are nonempty, sorted, unique valid RootRefs in the same bootstrap lineage. Reject cycles, foreign
genesis roots and invalid members. A join may be wide because it is a transition operation, not ordinary
publication.

After load/merge or explicit recovery, validate the record set and maximal accepted roots, construct their
exact union and generation indexes, persist a join when multiple roots remain, then cache the single resulting
root before issuing an edit-ready receipt. A warm command references that cached root once, publishes its
members/manifest atomically and makes its manifest the next cached root. It never enumerates/sorts/hashes a
maximal source frontier, the document's generation map, or transitive ancestors. Generation maxima and
owner/effect indexes update incrementally.

Persist v2 payload evidence as `[effectIdentity, acceptedAncestryRootRef, canonicalOperations]`, rooted at the
manifest's same accepted base. Project ancestry through joins onto manifests that carry actual payload-effect
evidence under the existing qualification rules; joins and restore-only/capture metadata do not invent
payload-effect IDs. The legacy `RecordedPayloadEffect.parents` result remains available only for explicit
inspection/capture/comparison by expanding roots to maximal real effect IDs, or through equivalent root-aware
policy readers. Update the new variant's replacement/DAG readers accordingly. Neither flattening ancestors nor
the old sorted-parent encoder is allowed on ordinary apply. Older variants/encodings retain their existing
codecs and negative disposition.

Automerge recovery must also leave one native head before readiness. Persisting a join is a real native change
and joins observed heads; when no stored write is needed but multiple native heads remain, use public
`emptyChange` as an explicit recovery action. A no-write read callback does not collapse heads. Verify one
head and unchanged semantic material; this internal native join is not product Checkpoint/history activity.
Ordinary publication may not call `emptyChange`, rebuild readiness, serialize a wide native head list or use
whole-state encoding as a shortcut.

Charge join construction, conflict-union traversal, native-head joining and any replay to transition evidence.
Capture first/following edits and realistic inbound schedules. A merge before every key cannot disappear under
transition accounting. Examine its impact on sustained input under verification §6.6. Lack of
readiness refuses an edit and requires explicit recovery; it is not permission for a per-keystroke rebuild.
Test N-way fan-in followed by recovery and one-unit edits: source/evidence/root metadata in those edits must
stay bounded independently of N, while transition costs and retained join growth remain visible.

## Sequence protocol for qualification

A run records its generation, source text, fixed Origin, insertion anchor and a total ordering rank. Its run
identity is its UUID plus canonical-body digest, not the UUID alone. The anchor is the generation's start
sentinel or a source boundary immediately after an existing source unit. Boundaries use the adapter's private
UTF-16 offsets and existing permitted splice boundaries; they are not a public text-coordinate API. Source
units remain addressable after deletion. A run is divisible in the derived view, not indivisible text.

Resolve an insertion's accepted visible offset to its immediately preceding visible source unit; when there is
none, use the generation start sentinel. An anchor never names an arbitrary zero-offset start inside another
run. This choice is made against the revision receipt, before concurrent integration can change visible
offsets.

Conceptually, a run's first unit is a child of the insertion anchor; each subsequent unit continues after its
previous source unit. Children at one anchor sort by descending `(counter, private replica UUID, run UUID)`
from the record clock and identity. The counter advances beyond every counter in the generation's accepted
base, including preceding source members of its own batch. It is a causal ordering device, not wall-clock
time, and does not choose the continuing Block or InlineContent identity in a logical split/merge.

Validate the source Base against its containing manifest and accepted readiness root so rank and anchor
dependencies are auditable. Keep the observed maximum in derived instance state; do not enumerate old ranks on
a warm edit. Counter encoding and overflow/malformed-input checks are part of the protocol implementation, not
an excuse to order records by arrival or silently wrap a counter.

The canonical sequence is the deterministic depth-first traversal of those conceptual source units.
Continuation units use their run's rank, so a causally later insertion appears before the observed
continuation at its chosen gap. Concurrent siblings have a deterministic order without packet-arrival
arbitration. Runs created for one insertion chain through their preceding run's final source boundary. A
source boundary inside a run can receive new children without copying or retiring the original run.

A deletion record names exactly the source intervals observed in the accepted base, not a numeric interval to
be reapplied to a later projection. Visibility subtracts the union of those intervals. It never deletes an
unseen run merely because that run later appears between the same visible offsets. A fine-grained replacement
publishes its observed deletion and new insertion together.

For example, starting with `ab`, concurrent insertions after `a` both appear once before `b`, in rank order. A
concurrent deletion of the observed `b` removes that source unit while retaining either new insertion.
Inserting into `abcd` at offset 2 attaches after the source boundary following `b`; it does not require a
replicated split of the source run.

This protocol is a mechanism to exercise, not an eligibility proof. Its reference model and differential tests
must cover two- and three-way insert/delete/replace, adjacent boundaries, delayed higher-ranked siblings,
duplicate replay, deep nesting and delivery permutations. A missing causal dependency prevents
activation/publication of that state; the adapter must not guess an anchor or publish a partially resolved
projection. Same-ID/different-body records, invalid ranks, cross-generation anchors, invalid boundaries and
cycles fail validation atomically. The [writable join experiment](#writable-insertion-after-a-paragraph-join)
specifies a separate versioned run for one proven cross-generation predecessor.

### Writable insertion after a paragraph join

For the unit 10 qualification candidate, resolve the location at the exact Version where the author edited. In the
[two-editor fixture](PARAGRAPH_DELIVERY_EXPERIMENT.md#writable-continuation-at-the-authored-version), Alice's Version
V already contains her paragraph join and Bob's concurrent insertion. Its writable left paragraph reads
`blue gr!een`. The predecessor at offset 8 is Bob's original run at source-end offset 1. His earlier private
Version still places that run in the right paragraph.

Use a version 2 `run` record for an insertion whose immediate predecessor reached the destination through this
join. Keep the v1 run fields and body shape. The record's text scope names the destination InlineContent and
generation. Its Base contains V's exact RootRef and its Anchor contains the original predecessor Ref and source-end
offset. The canonical commitment includes the record version. Keep this qualification behavior distinguishable at
bootstrap for each candidate layout so replay of older documents retains their original interpretation. The v1
record grammar still rejects cross-generation anchors. Readers must reject unsupported formats before activation.

At merge or open, construct the writable source index and the visible structure from the same reconciled Version.
Resolve Bob's insertion at his own authored base. Trace its two neighboring source units through the paragraph
join's validated lineage mappings to adjacent units in one live destination generation. Place Bob's exact run at
that gap. Attribute only the liveness contributions of his routed insertion to the destination. An independent
live token on the right keeps its normal effect. In the fixture Alice's join retired the other right-hand tokens.

On ordinary insertion, use the index for the revision Alice read. Commit her destination-scoped run, its anchor,
and the destination's Block and InlineContent liveness in her single command. On receive or reopen, obtain V
from the command's actual native dependencies and check it against its declared base. In the reconciled view at
V, the offset from the command must select the specified predecessor in the specified destination. Require a
unique interior join mapping for the foreign run. A copy, restore, unrelated generation, ambiguous mapping or
different predecessor at that offset fails validation atomically. Missing dependencies defer activation.

Apply the validated insertion to the receiving document's history, preserving concurrent work on that device.
Independently created readiness roots can describe the same visible document. The receiver resolves the author's
exact V even when its own root differs. Retain both original runs and their Origins, and reconstruct membership
for each historical Version. Cache validated mappings and the destination index at activation or merge so a warm
keystroke can look up its predecessor without replaying the document.

### Writable insertion after a paragraph split

In setting 3, use the same authored gap and original run when Alice splits one paragraph and Bob inserts concurrently
from their common Version. Resolve both neighbors of his insertion through the split's validated lineage spans.
They must land in order at adjacent units of the same destination generation. The Block and InlineContent may keep
their identities while receiving a new generation. Reconcile Bob's run and its two liveness contributions with
that destination. Each writer's private Version still has its original paragraphs, text and liveness.

After the exchange, Alice's ordinary read of the right paragraph contains `gr!een`. Her insertion after the
`!` commits that read's Version, the right generation and Bob's original run. The existing version 2 run format
represents this predecessor. An interior route requires one destination for both neighbors. The exact cut, a
copy and a restore supply no such route. The experiment covers one insertion run and sibling commands from a
common base. It leaves general split-boundary affinity open.

No structural position allocator is selected or reused as text semantics. An existing allocator's code or
interface shape may inform a separately reviewed implementation helper, but structural depth, liveness and
Block-order contracts must not enter text ordering accidentally.

## Native storage routes

### Yjs

Use one genesis-created `Y.Map` of canonical storage keys with scalar `true` markers in the existing `Y.Doc`.
Distinct bodies use distinct keys, even when a deliberately reused UUID would otherwise make Yjs hide a map
conflict. Group the publicly enumerable keys by their embedded record UUID and apply the canonical
duplicate/equivocation rule. There is no mutable `Y.Text` or mutable object value holding authoritative
source, and no native array of run positions. A temporary native text object may exercise source-domain
preflight; it is not the persisted authored source.

Add new keys and required descriptor/structural changes in one prepared `document.transact`. Observe
record-key changes and deep changes to other authoritative native namespaces to invalidate stale receipts;
observers never project the complete map during a warm edit. Invalid incoming updates are merged into a staged
candidate and validated before adoption. Direct mutation of an accepted source's committed body is impossible
without changing its storage key; an attempted delete/replacement is caught by monotone-key/Ref validation
before a candidate is published.

All expected validation, ID/token allocation and source preparation precede live mutation, as in the existing
adapter. Yjs callback exceptions are not rollback: partial keys can remain, native observers can fire and a
raw encoded update can contain the partial write. Receipt invalidation alone does not contain that state.

Keep the native document private behind an engine-owned publication gate. Before entering `transact`, mark it
pending and buffer its native update chunks and notifications. Native listeners only collect private data;
they invoke no application, network, persistence or other externally supplied callback. Every public read,
capture, encode/export and edit entry checks the gate before touching the document; pending or quarantined
state refuses access. After normal transaction return and successful internal commit bookkeeping, adopt the
staged index/root, accept the buffered chunks, and release the owned outbox/notifications. Consumer errors
after this commit do not retroactively report a failed mutation. Never expose raw Yjs observers or the raw
`Y.Doc` through the qualification adapter.

For recovery, retain a trusted native baseline from create/load/validated adoption and an in-memory journal of
only successfully accepted native update chunks. Append chunks using constant-work links; do not copy the
previous journal, encode the full document or build a disposable full-document clone per edit. Establishing a
fresh baseline and clearing the journal belongs to an explicit validated transition. This qualification
recovery journal is not a product durability or History service; count its retained bytes and allocations.

If an unexpected exception follows an attempted native write, discard the pending outbox, quarantine and
retire that document, invalidate all receipts, and report failure without exposing its bytes or adopting its
index. Explicit recovery creates a fresh private document from the trusted baseline and accepted chunks,
validates the exact last accepted root/material/evidence, rebuilds indexes, and obtains a fresh authoring
identity before reopening the gate. Never export or replay chunks from the failed transaction. Charge replay
and reconstruction to this exceptional recovery, never an ordinary-edit fallback. Expected preparation
failures leave the accepted instance unchanged. Process termination or inability to retain recovery data has
no universal rollback guarantee; the route must fail closed. Reject the Yjs route if supported APIs and this
owned boundary cannot provide the required observable atomicity.

The growing native map, native transaction cleanup, retained source and serialization costs still require
direct qualification. Keyed insertion alone is not proof of bounded total Yjs work. Private native-item
instrumentation may observe diagnostics for the pin, but production mutation must use supported APIs.

### Automerge

The trie layout uses one genesis-created record namespace in the existing Automerge document. Route a UUID's complete
hexadecimal digits through 32 levels of map keys, with at most 16 child keys at each prefix. Each terminal map
contains its canonical storage key and scalar `true` marker; a valid UUID has one body. Multiple different
bodies under that UUID are a rejected state, not a growing valid collision bucket. Record bodies have their
fixed schema and operation-sized values. This bounds the intended ancestor-map width rather than creating
unbounded hash-prefix collision buckets. It is a layout parameter, not a resource-admission ceiling.

Validate every prefix key and terminal depth: a terminal path must equal its record UUID's complete
hexadecimal digits. No arbitrary keys or early terminal buckets are valid.

In the worst case a fresh UUID creates 32 prefix maps before its terminal map/key; concurrent prefix creation
can retain additional native objects. Bounded width is therefore a significant allocation/storage tradeoff,
not a claim of small memory use. Count native object/encoded growth and reject an unsafe route; do not
silently replace it with an unqualified compressed or mutable trie protocol.

A naive lazily created trie is incorrect: two replicas can create different native objects at the same prefix,
and ordinary materialization shows only one object. A record below the other object then disappears from that
view. This design instead gives the namespace **append-only conflict-union semantics**:

- Never replace, clear or delete an existing prefix, or mutate a published record.
- Append new records through the currently materialized winner path, creating only missing prefixes.
- Semantic reads recursively union the winner and every object alternative returned by public `getConflicts`
  in the proxy traversal context specified below. Ordinary native materialization is not the semantic record
  set.
- Deduplicate equal record IDs with equal canonical bodies; unequal bodies or malformed alternatives are
  invalid. Visitation tracks native object identity so shared traversal paths do not duplicate facts or
  recurse indefinitely.

This union is necessary at nested conflicts as well as at the first prefix. In the pin, `getConflicts` outside
a change callback reifies object alternatives as frozen plain objects, which cannot expose their nested
conflicts. Therefore perform the complete recursive traversal inside a **no-write `Automerge.change`
callback**, where alternatives are native proxies and public `getObjectId` supplies visited-object identity.
Copy only validated primitive canonical keys/markers out of the callback; never retain a proxy or mutate it.
Assert identical returned document, unchanged heads and no emitted change. If those assertions fail, the
traversal is not an admissible read and the route fails.

Public `getConflicts`, `getObjectId`, `change` and save/load provide this route. Losing alternatives must
remain reachable after further winner-path appends and reopen. Neither this read callback, a repair write nor
enumeration of alternatives belongs in a warm edit. Each actual publication appends all prepared keys in one
separate `Automerge.change`.

Full union/validation can be expensive; bounded map width does not bound the number of conflicting
alternatives or native WASM commit/history work. Load and merge must validate the semantic union before
publishing a ready projection. The implementation must measure conflict growth, native copying and transition
cost explicitly. If the pin cannot preserve or expose the required alternatives, or ordinary publication still
copies/traverses unrelated state, this route fails. The design does not silently fall back to the current
flat-map representation and call it eligible.

### Automerge packed records

The [packed prototype](evidence/immutable-runs/packed-prototype/REPORT.md) compares physical record storage on
an exact command tape. Its [5,000-edit continuation](evidence/immutable-runs/packed-h5000/REPORT.md) verifies
exact records and historical projections after reopen within the recorded experimental heap. The full-carrier
checkpoint measures a different workload with native publication metadata and coexisting carriers. The follow-up
qualifies a packed carrier end to end, including the effect of a growing flat native map on ordinary publication.

#### Physical layout and exact identity

Use the packed [layout discriminator](#private-state) and the genesis-created `records` map for immutable
byte scalars in the existing Automerge document. A pack contains canonical UTF-8 JSON for an array of the
existing canonical record tuples. Its key is the lowercase SHA-256 digest of those exact bytes. Sort a
publication's records by UUID and partition that order into packs of 64 records, with any remainder in the final
pack. Publish every pack in the same native change.

The measured width is an experimental encoding parameter owned by this private layout version, under the
[capacity policy](../../../docs/CAPACITY_AND_PERFORMANCE_TARGETS.md). A width change requires a new layout ID,
its own loader, and fresh qualification. Preserve the earlier loader. The width governs pack encoding. Apply
the existing document and resource-admission rules to commands, including those with one large record.
Production selection follows Gate B.

Use the [shared record algebra](#versioned-record-algebra-and-equality) for canonical bytes and Refs. During
load and merge, validate each pack's digest, byte-for-byte canonical encoding, tuple grammar, UUID order and
width. Inspect all native alternatives for a key, including losing values. Deduplicate byte-identical alternatives
and exact logical records. Refuse unequal bytes under a pack key or unequal bodies under a record UUID.
Maintain a derived UUID-to-pack/slot index for exact reads. Resolving a Ref must verify its UUID and commitment
against the addressed record. Rebuild the index from accepted native state and update it from staged publication
deltas while the carrier is ready.

#### Native publication and cold validation

Reuse the shared carrier, sequence/index, command preparation, and registry validation. Change the storage seam
that supplies canonical entries, exact Ref reads and evidence of the native change that authored each entry.
Use the existing command and readiness rules for genesis, semantic commands, joins and capture metadata.
Publish all the packs for one command together with its full native metadata delta in one native change.
Make the prepared lookup and projection updates visible only at the existing accepted-state boundary.

For cold validation, bind each decoded pack write to its actual native change and dependency frontier.
Audit the fixed pack-map identity and the complete native history. Reject writes replacing or deleting packs,
and extra or unauthorized writes, even when the final winner looks valid. For a semantic command, compare the
physical writes with the deterministic packing of its manifest and exact members. Validate the associated
semantic-root and registry writes against that same change. Reuse the shared recovery, join and retained-capture
rules before admitting the staged state. Repeated delivery of the same native change is idempotent. Exact record
equality alone does not establish native command provenance.

Ordinary publication uses prepared packs and exact keys. Enumeration, conflict reconciliation, index rebuilds,
and historical replay belong to the explicit load, merge or recovery paths. Exercise native copying as well as
adapter counters. A flat map can copy unrelated keys during native publication even when the authored delta is
small. This is an early rejection test for the packed route.

#### Packed qualification sequence

1. **Qualify storage and native publication first.** Use the packed tape and the landed trie controls wherever
   they support a matched comparison. Exercise exact and malformed pack reads, duplicate delivery, concurrent
   alternatives, UUID and digest conflicts, hidden rewrites, and multi-pack command atomicity. Measure copied
   map width and native publication work as unrelated packs and prior history grow with a fixed ordinary command.
   Include the ordinary command's metadata writes in the probe and exercise representative large records separately.
   Use the [packed profile](IMMUTABLE_RUN_PROFILE.md#packed-qualification-profile) to bind the native evidence.
   Advance to carrier integration only after verifying the storage invariants and finding a native publication
   path with evidence of localized work.
2. **Exercise the integrated 500-edit lifecycle.** Use the packed profile with the landed lifecycle fixture
   and shared oracles via normal carrier and editor entry points. Verify exact text, Origin, command provenance,
   atomic mixed writes, save/reopen, capture/materialize/restore, peer load, inbound merge and following edits.
   Reuse the semantic and mixed-workload suites, including divergence, invalid input and failure recovery. Repeat
   the publication observations on the integrated path. Keep the trie available for paired evidence and reopen checks.
3. **Repeat the lifecycle at 5,000 edits after the smaller case passes.** Use the packed profile's long-history
   case with the same carrier lifetimes and final semantic oracle. Apply the shared
   [required evidence](#required-evidence-and-costs) to the packed variant before closing unit 10.

If the packed route fails the ordinary-work invariant or the representative lifecycle remains unresolved,
record the disposition and return to the unit 10 planning gate before changing the layout or evaluation scope.
The work order and exit gate are in the [scaffolding plan](../../../SCAFFOLDING_PLAN.md).

### Automerge change messages

Test one qualification-private layout on Automerge 3.4.1. Put each command's prepared records in the message of
the same native change that writes its semantic root and registry delta. Native history already retains one change
per command. This removes the growing map from publication and the per-record trie objects from peer load. Message
encoding, native history handling and both peers' derived indexes still consume resources. Their costs decide whether
the layout advances. The earlier loaders and results remain available under their original discriminators.

Reuse the [flat layout’s pack encoding](#automerge-packed-records). Encode the message as canonical JSON
for an array of the command's packs in partition order, each a pair `[digest, base64]` with standard padded Base64
of its exact bytes. Re-encoding must reproduce the original string. The bootstrap carries the genesis record and
layout header in one change. Apply, restore and semantic join carry exactly their manifest or join and authorized
members. A capture or rootless native-head join carries an empty array and only its permitted native operations.
Retain the actual change hash and dependencies as the provenance of these records. Identical native changes can
arrive repeatedly. A message alone cannot authorize a registry write, a new record or a change of semantic root.

On cold admission, visit the reachable change hashes in dependency order, including concurrent branches. Pinned Automerge
exposes the message, dependencies and operations through `inspectChange`. Recheck this semi-stable API on a version
change.
Check the message against the closed command, actual native operations and dependency frontier. Reject malformed
packs, omitted or extra members, equivocation, unauthorized writes and a mixed layout before exposing staged state.
Build a disposable UUID-to-change/pack/slot index. Verify exact Refs against the addressed record and commitment.
The ready writer uses prepared records and advances its validated index only on successful publication. Instrument
the normal publication and index update together. Reuse existing recovery on failure. Scope decoded messages to the
change being validated and account for retained indexes, encoded bytes and temporary allocations at reopen.

#### Qualification order for change messages

1. **Try to disprove locality first.** Reuse the [packed publication profile](IMMUTABLE_RUN_PROFILE.md#packed-qualification-profile)
   and its one-character command, full metadata writes, paired unrelated-command and target-history fixtures, and
   independent reopen oracle. Bind the candidate layout, message bytes and pinned sources in each run. Inspect
   copying, enumeration, encoding and native history work through publication, including the binding and WASM traces.
   Compare the same semantic change against the flat-map control. Exercise a large record, multi-pack publication,
   concurrent branches, duplicate delivery and malformed messages separately. Advance only with attributable evidence
   that the ordinary edit processes its command and touched state locally. Unexplained growth calls for a targeted
   control. An unresolved result or a demonstrated sweep ends the experiment at this stage.
2. **Reopen peers under the original heap limit.** Use the normal headless carrier and the
   [trie lifecycle fixture](evidence/immutable-runs/pr55-lifecycle/README.md#source-and-method), first at 500 edits,
   then at 5,000. Keep separate edits, live document and peer lifetimes, capture/materialize/restore, inbound merge
   and following edits. Run the independent text, Origin, retained-state and command-provenance checks. Record phase
   completion, process exit and peak memory under the same configured heap. A storage-only replay cannot exercise
   these lifetimes. A failed or incomplete run leaves unit 10 open and returns it to planning.
3. **Exercise the editor only after both stages pass.** Repeat the ordinary-work observations through the mounted
   editor and apply the [paced correction workload](../../../docs/MVP_VERIFICATION_PLAN.md#paced-typing-and-correction).
   Reconcile the shared [eligibility evidence](#required-evidence-and-costs) before advancing to final comparison.

#### Design implications of writable open

Opening one writer in the experiment authors an empty native change. Reopening three times added three native changes
while preserving application effects. A read-only load preserved the heads. A proposed writer-activation boundary
must account for this cost and give independent writers distinct identities. The native-text plus Origin alternative
used much less storage, but its binding copied three registries that grew with unrelated Blocks. A fixed bucket count
still admitted concentrated keys. A retry needs bounded payload and liveness updates and comparable command validation.

The long fixture exercises one 1,024-unit InlineContent at a single gap. It isolates the cost of retained History.
Paragraph split and join exercise a different requirement. The fixture can resolve an older Range through persisted
source mappings, yet a concurrent insertion inside the moved text disappeared from the visible split result or
revived the consumed payload on join. Use the original source position, authored Version and transition evidence to
evaluate edit delivery across generations. Exercise both delivery orders and reopening with an interior insertion
before considering exact-boundary affinity or merged-away identity policy at Gate C.

The cold-open profile points to repeated construction of the historical view for each command base. Evaluate one
validated view advanced along a single-parent chain, with separate views at forks and full replay as the oracle.
A checkpoint for recovery would also need enough validated state to resume that check against each actual dependency.
The [recovery design](../../../docs/BROWSER_PERSISTENCE.md#6-open-and-recovery) and
[portable History verification](../../../docs/PORTABLE_DOCUMENT_FORMAT.md#10-history-verification) own those boundaries.

## Derived index and publication

Reuse the existing staged-edit and receipt discipline. Maintain a per-instance balanced visible-length index,
source interval indexes and ordered children at insertion anchors. Source segments can split locally at
attachment and deletion boundaries; there is no replicated rebalancing operation. Native records remain
immutable.

Ordinary eligibility retains the existing explicit opt-in for a pure, deterministic, lifetime-stable concrete
position decoder. Preserve the general stateful decoder's observable fallback behavior and classify that path
ineligible; do not silently narrow the structural allocator interface.

The index needs stable subtree entry/exit handles or an equivalent dynamic-order representation. A newly
inserted child goes before the next sibling's subtree in rank order, or at the appropriate end boundary when
no successor exists. It must not find a subtree end by walking an ancestor chain or all descendants. It must
skip deleted source using aggregate visible lengths rather than visiting tombstones one by one. Initial
construction may examine the complete state; ordinary offset lookup and staged changes must follow balanced
paths plus affected source segments.

The intended adapter work is logarithmic index navigation plus operation-sized record encoding/hashing,
inserted text and intervals necessarily touched by the requested operation. Cached causal roots keep frontier
width out of ordinary record bodies; count every metadata copy rather than excluding evidence work from the
bound. This is a design obligation, not a claim about measured native complexity. Do not expand every source
character into a replicated record or add one retained Range-holder entry per edit. Profile derived memory,
boundary fragmentation, retained history and all native publication work separately.

For an ordinary edit:

1. Require an active, validated instance/generation/revision receipt. Resolve its visible offsets through the
   index.
2. Prepare exact text/Origin, observed source intervals, anchors, ranks, record IDs, liveness and existing
   qualification evidence. Stage index changes without changing published state.
3. Append the complete batch in one native transaction/change. Publication includes no save, full projection,
   record-set scan, conflict-union traversal or retained-holder rewrite.
4. Adopt the staged index only on success and issue the next instance-local receipt. Preserve the previous
   published state for preparation failures. An attempted unsuccessful native mutation invalidates the
   receipt/index; Yjs additionally quarantines its private document and requires the explicit journal recovery
   above before any further public access. No partial state or pending update crosses the publication gate.

Merge/load/replacement/restore invalidate stale receipts before any further edit. Validate and recover the
index at an explicit transition boundary. A stale mounted action refuses without publication and recovers
through the existing controlled editor path. Recovery must not become an automatic full rebuild on each
keystroke. Record representative inbound schedules and first/following edits: labelling work as a transition
cannot hide routine document-wide work.

## History, logical split/merge and Range compatibility

Distinguish three layers: the Block/InlineContent model, this carrier-private source representation, and the
eventual product History/Range services. Internal source segmentation creates no Block or InlineContent. Local
index splits, joins and balancing create no product Contribution, Version or new authorship. A user edit
retains its one normal semantic publication; supporting native records are its private effects.

Retained qualification captures must materialize the exact record set at their captured native state/frontier,
including conflict alternatives, generations and deletion facts. A logical counter is not a Version selector.
Existing detached capture/materialization surrogates remain surrogates: this unit introduces no product
History API, permanent Version implementation, physical checkpoint policy or public run-ID encoding.

Logical Block/InlineContent split and merge remain attributed operations. The
[accepted lineage behavior](../../../docs/RANGE_MODEL.md#7-structural-lineage-deletion-and-copy) follows
movement, split and lineage-preserving merge, in creation/lineage order, but not copying. Origin is distinct
from that lineage. Qualification fixtures must preserve the before/after source mappings they exercise
independently of whichever structural identity continues. Same-document copying and restore use fresh private
run identities while preserving required Origin; equal text or Origin cannot silently reattach an old
position.

Whole-payload replacement creates a fresh generation. Fine-grained facts retain the generation against which
they were authored, including losing replacement alternatives. Preserve and exercise the existing
replacement/effect evidence mechanisms; do not first select a winner or mixed-operation policy in this design.
A current position from an obsolete generation becomes unresolved. Reload retains valid source identities but
creates a new local receipt.

The existing native-position qualification seam needs new opaque private handles tied to generation/source
boundaries and affinity, with equivalent tested behavior. These are not serialized public Ranges. Greedy Span
boundaries, preceding-sticky positions and replacement versus equivalent delete/insert behavior remain
required feasibility tests. An implementation cannot call its changed anchor semantics equivalent without
exercising those tests.

[Step 6/Gate C](../../../docs/RANGE_MODEL.md#11-implementation-sequence-and-gates) still selects the Range
lineage representation, continuing logical identity rules, merged-away reference behavior, exact
split-boundary tie-breaks and wire/API details. Retain enough immutable source and qualification derivation
facts to keep those choices feasible; do not claim these run IDs automatically implement the final service.
Any compaction must preserve every required retained Version, Origin and lineage; no pruning or canonical
repacking is part of this unit's ordinary-edit path.

### Persisted qualification transition seam

The closed `transition-v1` member uses this tuple, committed with its ordinary command manifest:

```text
Transition = [1, kind, sourceRootRef, orderedSourceScopes, orderedDestinationScopes,
              orderedSpanMappings, orderedBoundaryMappings]
kind = "split" | "merge" | "copy" | "restore"
TransitionScope = [blockUUID, inlineContentUUID, generationRef]
SpanMapping = [sourceScope, sourceRunRef, sourceStart, sourceEnd,
               destinationScope, destinationRunRef, destinationStart, destinationEnd, relation]
Boundary = ["at", runRef, offset] | ["empty", generationRef]
BoundaryMapping = [sourceScope, sourceBoundary, destinationScope, destinationBoundary, relation]
relation = "lineage" | "copy" | "restore"
```

These are exact tuple arities; offsets obey the record grammar and permitted source boundaries. Scope lists
are ordered, duplicate-free and checked against actual Block ownership and generation descriptors in the
declared source root and resulting command state. Span mappings use positive-length intervals of equal length
with exactly equal source text and Origin. Boundary offsets can be zero; this differs from a run insertion
Anchor, which names a preceding source unit. An empty boundary names an empty generation, not an invented
source character. Source/destination Refs must resolve in those scopes. Unlike ordinary run anchors, this
explicit seam permits cross-generation references.

For split, there is one source and at least two destinations; for merge, at least two sources and one
destination. This fixture version exercises pure text-preserving split/merge with the same exact allowlisted
Media Type. Its ordered mappings must cover every selected live source unit and destination unit exactly once
in declared lineage order. Complete source-boundary correspondences follow those intervals, including the two
sides of a split and explicit empty destinations. Do not sort them by current tree order or manufacture
zero-length spans. Broader compatibility policies remain with their existing owners; this fixture subset is
not a new product Media Type restriction.

Only split/merge mappings use `lineage`. Copy and restore use their respective relation tags, preserve Origin
and use fresh destination run identities. Copy may map one source into several explicitly ordered
destinations, each covered exactly; those derivation edges do not authorize Range continuation. Restore names
the root of a validated retained capture as source. Split/merge use the command's accepted base root; copy
uses its resolved source effect or retained capture root, which may be historical. Restore edges alone do not
silently reattach old positions or select the later Range resumption rule.

Bind derivation to the existing `context.source`, not merely to equal text or Origin. Restore requires kind
`restore`; resolve its exact retained-state token in this document/layout and require that capture root to
equal `sourceRootRef` and its material to equal the restore envelope's decoded target. Copy requires kind
`copy`; resolve its reference unambiguously through the existing canonical actor/effect-identity or
retained-token namespace. An effect reference resolves to that authored manifest/root, and a capture token to
its captured root. Require equality with `sourceRootRef`, and validate every mapped source scope/run/interval
in that root. The referent must belong to the same trusted bootstrap lineage and be available in the accepted
base's retained ancestry. Reject missing, ambiguous, foreign, wrong-kind or mismatched references atomically.
A copy from a joined state without an authored effect for that root must use its capture token. Synthetic
qualification contexts must likewise name actual referents. Maintain scoped referent indexes so warm
preparation does not scan history; complete load/receive validation may traverse retained ancestry. This adds
no public Version token encoding or production History resolver.

The fixture supplies its logical source/destination Block and InlineContent identities explicitly. It does not
establish which identity continues by default, how merged-away entity references behave or the final
exact-boundary/affinity tie-breaks. Boundary correspondences retain the available facts, including multiple
correspondences at a split; a qualification probe's explicitly supplied boundary policy is not a Gate C
decision.

Implement the seam through existing atomic primitives where expressible, or a qualification-private atomic
fixture transition with an explicit before/after target and the same manifest validation. It is not a new
production split/merge API. Primitive payload operations create destination generations/runs; mappings
reference those exact members and retained source Refs. For apply commands, the manifest's transition row
contains the mapping member, while primitive mutations occupy their corresponding payload/structural rows. For
restore commands, all restore outputs, including a transition-v1 member, occupy the single restore row;
metadata retain their reserved ordinals. There may be no extra source replacement, mapping, identity reuse or
liveness change outside that closed output set. Publish all of it in one native transaction/change.

For example, a fixture splits `abcd` in `(I1,G1)` into `(I1,G2):ab` and `(I2,G3):cd`, with fresh destination
runs. Its persisted maps carry old `[0,2)` to the left run and `[2,4)` to the right. A retained pre-split span
can therefore resolve through the qualification mapping after reopen even though ordinary run anchors never
cross generations. The simple live-editor position seam still refuses obsolete generations; the separate
retained-Range probe follows explicit lineage facts. Copying `cd` instead emits only copy derivation, so the
old Range cannot follow it.

Reload and retained materialization reconstruct the complete transition set from the chosen committed root.
Test one-to-many/many-to-one mappings, changed tree order, empty boundaries, copy/restore non-reattachment,
atomic failure, invalid coverage/Origin/ownership, mismatched or unresolved copy/restore references and
mappings forged to another command's destination. The public Range service, continuing-identity rules and
portable encoding remain Step 6/Gate C work.

## Compatibility and implementation sequence

Keep the snapshot, targeted, incremental, trie and flat packed variants and their negative probes. Use each layout's own
loader for existing native bytes and its own state when reopening or restoring an old qualification capture.
Refuse native merges across layout IDs. Compare variants from the same logical genesis with fresh private identities.
Use cursors within their original layouts. Production migration and `.coedit` format selection belong to later steps.

PR 55 followed the initial unit 10 sequence below. PR 56 approved the separate
[packed qualification sequence](#packed-qualification-sequence) on that foundation.

### Initial qualification sequence

1. Implement canonical record/hash, manifest, causal-root/v2 evidence and transition fixtures, the reference
   sequence model and native record primitives. First exercise same-UUID equal/different bodies, forced
   identity collisions, post-publication source/marker changes, committed-key deletion, broken Ref commitments
   and save/reopen. Exercise conflicting trie-prefix creation and nested alternatives through the no-write
   proxy traversal, then additional appends/reopen; instrument copied map widths and native work. For Yjs,
   exercise growing record maps, one-time source construction and transaction cleanup. Inject a throw after
   the first native write: raw observers may see it internally, but the owned outbox must emit nothing, public
   reads/encoding must refuse, and journal recovery must reproduce the last accepted state exactly. Reject a
   failing native route before integrating the full adapter.
2. Implement and differentially qualify the derived index/protocol, including adverse deep/tombstoned/boundary
   states, causal dependency handling, idempotency and malformed state. Prove the intended local work with
   independent counters.
3. Integrate each surviving route behind the qualification carrier and incremental editor seams; preserve all
   mixed atomic, attribution, replacement, liveness and capture tests, including same-command InlineContent
   creation followed by text/opaque initialization and forged-owner rejection. Measure transition and
   first/following/warm edits.
4. Commit the profile, environment, methods, raw completion/failure references and durable findings. A
   carrier/layout pair remains failed or inconclusive unless the complete mandatory evidence passes. Shared
   protocol tests alone cannot qualify either native backend. If neither survives, stop and return to
   planning; do not invent a fallback, resource cap, fork or alternate sequence protocol to claim closure.

This is one unit 10 implementation objective, not an additional numbered merge unit. If the scoped
implementation cannot remain one coherent PR, revise the work order through the normal planning process before
splitting it. Units 11 and 12 retain final common-revision comparison and selection of exercised eligible
combinations.

## Unit 10 qualification path

Exercise the guarded deferred pair as the qualification implementation. The exact native frontier may contain
two concurrent ordinary tips while the adapter presents one deterministic semantic root. Bind receipts and
historical views to the complete frontier. Reconstruct the same root on read, fold it into the next authored
change and preserve the original capture dependencies. Opening and duplicate delivery must leave the saved
frontier unchanged. Test interleaved local input and older incoming forks both before and after reopen.

Account for staged native copies and wider settlement on the incoming path. Charge any fallback triggered by
routine editing to ordinary delivery. Compare against independent cold replay, including overlap after deletion,
and keep malformed-input and rollback controls. Preserve the previous layout measurements and experimental
patches at their documented revisions. Eligibility still requires the verification plan’s ordinary work and
feedback evidence. The implementation remains confined to qualification.

## Required evidence and costs

The implementation profile must independently vary target source length, run/Origin boundaries, repeated
same-gap edits, deeply nested anchors, deleted source/history, unrelated Blocks/text/opaque values,
liveness/effect records, causal fan-in and Automerge conflicting prefixes. Preserve raw work observations
separately from timings.

Require exact text/Origin or atomic refusal; causal replay and duplicate/reordered/partitioned delivery;
independent sequence-model agreement; malformed-record rejection; one all-or-none mixed structure/text/opaque
command; stale receipt refusal; replacement alternatives and losing-branch edits; retained
capture/materialization/restore; native save/reopen; private position and logical split/merge feasibility;
mounted editor following edits and affected IME-event, clipboard and undo/redo behavior. Keep existing
expected-failure checks rather than weakening them for the new representation.

Counter coverage must include native publication and hidden work, growing-map/conflict traversal, text
projection, index visits/rebuilds, source copies and metadata enumeration. A native source-code argument or
fast stopwatch is insufficient. Avoid accepting an invasive diagnostic's own overhead as a timing result;
record blind spots and the pin/browser/runtime. Investigate scans of unrelated state, target text,
History or retained holders during ordinary edits.

Costs include more retained source/record objects, a custom sequence protocol, local balanced indexes and
source boundary bookkeeping, conflict-union validation, Yjs publication gating/recovery storage, a new native
encoding and additional differential/lifecycle tests. Measure encoded growth, allocations/RSS,
replay/activation/merge time and index memory as well as edit time. Preserve failed native routes and compare
their maintenance burden openly. No calendar estimate, reliable tail claim, maximum fragment size or
production resource guard follows from this design document.
