# InlineContent payload contract

**Status:** Gate B closed the carrier and mixed-operation decisions.
Media Type syntax is fixed. Section 6 records the Step 4 implementation and raw profiles.

## 1. Purpose and authority

This document defines the payload owned by an `InlineContent`, the Internet Media Type used to label that payload, the
initial fine-grained capability allowlist, the separation between collaborative state and raw media representation, and
the convergence requirements for whole-payload replacement.

[`PRODUCT_DOMAIN_MODEL.md`](PRODUCT_DOMAIN_MODEL.md) controls product ontology.
[`FINE_GRAINED_TEXT_AND_ORIGIN.md`](FINE_GRAINED_TEXT_AND_ORIGIN.md) owns fine-grained text and Origin behavior.
[`RANGE_MODEL.md`](RANGE_MODEL.md) owns durable references inside fine-grained text.
[`MVP_ARCHITECTURE.md`](MVP_ARCHITECTURE.md) owns the public engine boundary.
[`COLLABORATION_MODEL.md`](COLLABORATION_MODEL.md) owns the later network protocol and causal History model.

This document fixes the accepted Media Type syntax. Step 4 selects and qualifies a parser implementation that conforms
to that syntax and the first raw-media processor capability. It does not redefine which strings are valid Media Type
values.

## 2. Separation of concerns

An `InlineContent` is a durable document entity that owns one collaborative payload and one Internet Media Type that
describes its media representation. The document model owns `InlineContent` identity, ownership, ordering, tags, History
participation, and the supplied Media Type value.

The Media Type answers **what format the media representation has**. Coedit's compile-time allowlist answers **which
formats receive fine-grained text operations in this implementation**. Raw-media processing answers **which
representations the current processor can decode or encode**. These are separate questions.

Block and InlineContent boundaries imply no character, space, line break, paragraph break, or other textual separator.
Application and interchange layers project structure into presentation.

The initial document model does not provide a general-purpose structured-data CRDT or a dynamic payload plugin
framework.

## 3. Media Type preservation and capability dispatch

InlineContent uses an Internet Media Type value as its durable payload-format discriminator. The complete supplied
value, including parameters, is durable metadata and is preserved exactly through ordinary storage, reload, copy,
History, and portable serialization.

Creation of a Media-Type-labelled InlineContent and every whole-payload replacement require an explicit accepted Media
Type value from the caller. The document engine has no default Media Type and does not infer one from payload bytes or
application context. An application that has opaque bytes but no more specific format information can deliberately
supply `application/octet-stream`; that is application policy, not an engine fallback.

Capability matching is separate from preservation and representation support. A supplied value is a valid Coedit Media
Type only when the complete string conforms to the following standards-defined syntax:

- the overall value uses the RFC 9110 section 8.3.1 `media-type` form;
- type and subtype names satisfy the RFC 6838 section 4.2 `restricted-name` grammar;
- each parameter name satisfies the RFC 6838 section 4.3 `restricted-name` grammar and each parameter value uses the RFC
  9110 `token` or `quoted-string` syntax;
- each semicolon introduces a real parameter; empty parameter slots are rejected;
- parameter names are ASCII case-insensitive and a parameter name cannot occur more than once; and
- the entire supplied string must match this syntax. Leading or trailing material outside the media-type value is
  invalid.

These rules use the registered-name syntax without requiring an IANA registry lookup. A syntactically valid but
unfamiliar type is therefore valid document content and initially uses generic opaque handling.

Type and subtype comparison is ASCII case-insensitive. The implementation compares that normalized identity against one
compile-time allowlist. Parameters do not participate in capability lookup. Do not use raw string-prefix matching.

The complete supplied spelling remains durable metadata even when two valid spellings identify the same type/subtype.
Parsing for validation and capability dispatch does not canonicalize the stored value. Parser replacement or upgrade
must preserve these syntax rules and classification results; representative fixtures verify conformance but do not
define a parser-specific accepted-input domain.

References: [RFC 9110 section 8.3.1](https://www.rfc-editor.org/rfc/rfc9110.html#section-8.3.1),
[RFC 9110 section 5.6.6](https://www.rfc-editor.org/rfc/rfc9110.html#section-5.6.6),
[RFC 6838 section 4.2](https://www.rfc-editor.org/rfc/rfc6838.html#section-4.2), and
[RFC 6838 section 4.3](https://www.rfc-editor.org/rfc/rfc6838.html#section-4.3).

The initial fine-grained allowlist contains exactly:

```text
text/markdown
text/plain
```

For example, these values all select the `text/markdown` fine-grained capability while remaining distinct preserved
Media Type values:

```text
text/markdown; charset=UTF-8
Text/Markdown; charset="utf-8"
text/markdown; charset=UTF-8; variant=CommonMark
```

Values such as `text/markdown-extra` and `text/markdown+json` do not match.

Every other accepted Media Type value initially uses generic opaque handling. The document model preserves its exact
Media Type, bytes, and payload-level Origin. It does not require a decoder, renderer, or IANA registry lookup merely to
store the payload.

### 3.1 Acceptance, capability, and representation support are separate

A Media Type value that does not satisfy the syntax contract above is invalid input. A syntactically valid unfamiliar
Media Type value is valid document content and uses generic opaque handling.

An allowlisted type does not fall back to opaque handling merely because a raw processor cannot interpret the supplied
representation. Fine-grained capability is selected from normalized `type/subtype`; raw-media support is checked only
when an operation actually crosses the media byte boundary.

Preserving a Media Type parameter does not imply that the initial raw processor implements every representation profile
defined by that parameter. Processor support may depend on representation-affecting parameters as well as the base
`type/subtype`. If the supplied Media Type requires behavior that the selected processor does not implement, the
raw/coarse operation fails explicitly as an unsupported representation profile.

The processor must not silently ignore a representation-affecting parameter, rewrite the Media Type, transcode to
another representation, substitute content, or reinterpret the payload as opaque. Failure publishes no partial document
change.

The concrete Media Type parser/library choice, representation-affecting parameter semantics for the initial raw-media
processor, supported profile combinations, charset support, raw-media codec/library choice, and profile-specific
transformations belong to Step 4 and its focused verification. The parser must implement the syntax contract above; Step
4 cannot broaden or narrow that syntax by dependency choice.

Reopening already-canonical collaborative state from `.coedit` is not a raw-media boundary and does not rerun Media-Type
representation validation against the stored collaborative value.

| Condition                                                                                    | Required behavior                                                                                                |
| -------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Media Type value that violates the fixed syntax contract                                     | Reject atomically as invalid input.                                                                              |
| Accepted Media Type value not in the fine-grained allowlist                                  | Accept through generic opaque handling, subject to ordinary envelope and resource checks.                        |
| Accepted allowlisted value whose raw representation is unsupported by the selected processor | Fail explicitly at the raw/coarse boundary; do not relabel, transcode silently, or fall back to opaque handling. |
| Invalid bytes for a supported raw representation                                             | Fail explicitly without partial publication.                                                                     |
| Fine-grained text that the selected raw representation cannot encode exactly                 | Fail explicitly; do not substitute or repair content.                                                            |
| Unsupported carrier or container schema                                                      | Report incompatibility; this is not an unknown Media Type.                                                       |
| Exceeded selected implementation guard                                                       | Report capacity/resource failure without partial publication.                                                    |

## 4. Fine-grained text payloads

A payload whose normalized type/subtype is in the compile-time allowlist uses the fine-grained text capability set. The
initial formats are `text/markdown` and `text/plain`.

The collaborative logical text value is a native ECMAScript string at the public JavaScript boundary. Coedit does not
add a general Unicode normalization, repair, or well-formedness subsystem around ordinary fine-grained editing.

A successful fine-grained text operation must preserve the submitted ECMAScript string exactly. Coedit performs no
Unicode normalization, replacement, repair, or other silent transformation. Step 3 must qualify candidate behavior,
including ordinary Unicode text and ill-formed ECMAScript string sequences such as lone surrogates. For each submitted
value, a candidate either preserves the value exactly or rejects the operation atomically. A carrier that accepts an
operation but materializes a different string does not satisfy this contract for that input.

The selected [command-byte path](../qualification/step3/immutableRuns/commandMedia.test.ts) supports
well-formed UTF-16 ECMAScript strings, including empty strings, CR and LF, combining sequences and
supplementary characters. Preserve their exact code units in both allowlisted Media Types. Reject isolated
surrogate units and edits that split a surrogate pair atomically. This is a carrier boundary check.

Fine-grained APIs exchange native strings and operate on the selected carrier's native text representation. They do not
continuously encode text to media bytes and decode it again. Whether a later raw-media operation can represent the
current string is a separate boundary concern.

The text value contains no document-model `HardBreak` item or presentation-break primitive. Line-feed, carriage-return,
and other supported string content are data. Formatting, links, Markdown interpretation, rendering, and embedded HTML
semantics remain application/interchange concerns.

Fine-grained insertion, deletion, replacement, protected fine-grained Origin, text positions, and durable Range
operations are available for allowlisted text.

Coedit collaboration metadata such as Origin, Range lineage, History, and carrier state is not part of the raw
`text/markdown` or `text/plain` media representation. The portable `.coedit` representation preserves that document
state separately.

## 5. Generic opaque payloads

Any accepted Media Type value whose parsed, normalized type/subtype is not in the fine-grained allowlist initially uses
generic opaque-content behavior. The document model preserves the exact supplied Media Type, exact payload bytes, and
payload-level Origin but does not parse or interpret the bytes.

The generic opaque handler has no fine-grained mutation operations. A future implementation can add a Media Type to the
compile-time fine-grained allowlist without relabelling existing documents, but that capability change must not silently
reinterpret payloads or History already stored under generic opaque handling. The focused extension contract must define
compatibility and any required migration or materialization behavior for existing current and historical payload state,
preserve exact materialization of every retained Version, and qualify that behavior before the allowlist changes.

## 6. Raw/coarse media representation boundary

Every payload has a whole-payload/coarse representation boundary. This is a public engine capability, not only an
internal import or codec helper. An application can request the raw/coarse media representation of an InlineContent
against an explicit Version without receiving carrier state.

The same public boundary accepts raw/coarse whole-payload replacement for every payload type. The caller supplies the
replacement Media Type and raw media bytes, and can change the Media Type in the same operation. For an opaque
replacement, the supplied bytes become the exact new opaque payload after ordinary validation. For an allowlisted
replacement, the Media-Type-aware processor converts the raw bytes into the selected carrier's canonical collaborative
representation before publication. Any acceptance, representation-profile, decoding, capacity, or other processing
failure aborts the replacement atomically and leaves the previous complete payload unchanged.

For an opaque payload, raw retrieval returns the exact stored byte sequence.

For an allowlisted text payload, raw/coarse input and output cross a byte boundary through a Media-Type-aware processor:

- raw/coarse input validates the selected processor's supported representation profile and decodes the supplied bytes;
- raw/coarse output validates the selected processor's supported representation profile and encodes the current native
  string;
- ordinary fine-grained string operations and `.coedit` reopening do not perform this conversion;
- unsupported profiles, invalid bytes, or exact-encoding failures fail explicitly without partial publication; and
- the processor must not silently change content or the preserved Media Type.

Step 3 uses representative test codecs only to prove that this boundary is independent of carrier selection. Those
fixtures are not the production codec selection and do not freeze a charset or parameter matrix.

Step 4 uses the [in-tree parser](../src/carrier/payload/carrier.ts) for §3, including quoted pairs,
restricted names, duplicate detection and full input consumption. The [raw processor](../src/carrier/payload/media.ts)
accepts both allowlisted types with no parameters or only an explicit UTF-8 charset. Compare charset
values ASCII case-insensitively after unquoting. Reject every other parameter combination at the raw
boundary, including variants and flowed text. Native edits and checkpoint recovery still preserve these labels.

Use fatal UTF-8 decoding with BOM handling disabled so an initial U+FEFF survives. Reject lone surrogates
before encoding. Preserve line endings and all other characters. Opaque media always bypass the text
codec. The [headless fixtures](../src/carrier/document.test.ts) and
[Chromium cases](../qualification/step4/document.browser.test.ts) cover this policy. Additional raw
profiles can be selected later without rewriting stored values.
Parser upgrades require conformance regression evidence for the fixed syntax and type/subtype classification rules.

The selected carrier can use its own binary encoding for replication and persistence. Carrier bytes are not the raw
media representation.

## 7. Payload creation and replacement identity

Each live InlineContent owns exactly one current payload value consisting of the exact Media Type plus
Media-Type-specific collaborative state. The payload has no independent product identity.

The caller supplies the exact accepted Media Type value when creating that payload. The engine does not choose a default
Media Type when the caller lacks format information.

Whole-payload replacement preserves the `InlineContentId` but atomically replaces the complete payload value.
Replacement can keep the existing Media Type or provide a different one. Application-level format conversion is an
adapter concern; the document model does not define a second conversion operation.

Step 2 continues to use its typed opaque empty `InlineContentValue`. Step 3 qualifies candidate carriers. Step 4 evolves
that opaque boundary into the Media-Type-labelled payload representation without changing completed Step 2 structural
ownership or ordering semantics.

## 8. Universal whole-payload replacement

Every InlineContent supports one logical whole-payload replacement operation. Conceptually:

```text
replaceInlineContentPayload(inlineContentId, mediaType, replacement, origin)
```

The exact public command name and TypeScript shape remain implementation details. Required behavior is:

1. replacement targets one existing InlineContent and preserves its identity;
2. replacement supplies the complete new raw/coarse media bytes and exact Media Type, which can differ from the current
   Media Type;
3. the engine accepts and classifies the replacement Media Type, then preserves opaque bytes exactly or processes
   allowlisted bytes into the carrier's canonical collaborative representation before publication;
4. capability dispatch after success follows the normalized type/subtype of the new Media Type;
5. the operation supplies or derives the Origin information required by the new payload;
6. Media Type, content, and required Origin effect publish atomically;
7. failure leaves the previous complete payload unchanged; and
8. replacement is a semantic payload update for Block liveness and History.

For an opaque payload, replacement is the only initial content mutation and the current value has one payload-level
Origin. For allowlisted text, replacement is available in addition to fine-grained text operations.

## 9. Payload-specific operations

Payload-specific fine-grained operations fail explicitly when used with an incompatible Media Type. Do not sniff payload
contents or reinterpret arbitrary bytes as collaborative text.

| Operation class                                          | `text/markdown` | `text/plain` | Other Media Types |
| -------------------------------------------------------- | --------------- | ------------ | ----------------- |
| Raw/coarse media retrieval and whole-payload replacement | yes             | yes          | yes               |
| Fine-grained text insertion/deletion/replacement         | yes             | yes          | no                |
| Fine-grained Origin                                      | yes             | yes          | no                |
| Text positions and durable text Range operations         | yes             | yes          | no                |

This table defines capability, not exact API surface.

## 10. Convergence of whole-payload replacement

All payloads are collaborative in the sense that replicas that eventually receive the same complete set of valid
Contributions must converge on the same current payload state.

Fine-grained merging is not required for every Media Type. Concurrent whole-payload replacements behave as a convergent
replicated register:

- a causally later replacement supersedes replacements that it observes;
- concurrent replacements choose one current winner deterministically;
- the winner cannot depend on packet arrival order, local wall-clock time, or an unsynchronized local sequence;
- every conforming replica with the same valid causal input chooses the same winner; and
- losing concurrent replacements remain immutable Contributions and their Versions remain exactly materializable through
  History.

For each InlineContent use only the final replacement of that payload within each effect. Remove
replacements causally superseded by another replacement of that payload. Among the remaining writes
choose the greatest key in ECMAScript string order (lexicographic UTF-16 code units). The key is exactly
`JSON.stringify([actorId, effectId])` on the immutable replicated strings, without whitespace or
normalization. Compare the serialized keys, including JSON escaping. A reused identity cannot name a
different effect. Neither a Yjs client ID nor a native map conflict decides the winner.

The [command register](../qualification/step3/immutableRuns/commandRegisters.ts) derives that frontier from
the manifest parent links and joins. Retain all maximal alternatives. For example, if concurrent writes
by `z` and `m` compete, `z` wins. A new replacement by `a` observing only `z` leaves `m` and `a`
maximal, so `m` now wins. Observing and replacing both removes both from contention.

### 10.1 Mixed-operation semantics

An insertion, deletion or splice belongs to the text generation against which it was authored.
It never changes the replacement rank. Project the winning generation with its own edits and Origins.
A concurrent replacement supersedes the previous payload even if the Media Type is unchanged.
Keep edits against the previous or a losing generation on that branch, including when the winner
is opaque. Never reinterpret offsets against the winner. If a losing generation later becomes current,
its edits become visible with it. Preserve each complete branch for causal materialization.
Step 5 supplies the permanent History proof. Gate C decides Range lineage.

## 11. Origin and copy/restore behavior

Origin answers who or what created payload material. Contribution actor answers who performed an operation in this
document.

Allowlisted text has the fine-grained Origin behavior defined by `FINE_GRAINED_TEXT_AND_ORIGIN.md`.

Every Media Type under generic opaque handling has one Origin associated with the current whole-payload creation or
replacement. Moving an InlineContent preserves its complete payload and applicable Origin. Copy and restore behavior
follows the focused attribution and History contracts.

## 12. Range and addressing boundary

The current durable Range service addresses authored text and positions inside allowlisted fine-grained text payloads.
It does not define sub-payload addressing for generic opaque payloads.

A future Media Type that needs stable internal references can qualify for the existing text Range contract or define a
suitable content-local addressing contract without turning Range into a universal binary locator.

## 13. Qualification and staged decisions

Step 3 must qualify both carrier candidates against the same payload contract. At minimum prove:

- exact Media Type preservation and validation against the fixed syntax contract, with parsed type/subtype capability
  dispatch;
- `text/markdown` and `text/plain` use the same fine-grained operation surface;
- representative unfamiliar Media Type values use opaque handling;
- representative test codecs prove the raw/coarse boundary is carrier-independent and fails explicitly for unsupported
  representation capability;
- every successful native-string operation preserves the submitted ECMAScript string exactly; edge cases such as lone
  surrogates are either preserved exactly or rejected atomically, never accepted with a transformed result;
- representative opaque payloads preserve exact bytes and payload-level Origin;
- whole-payload replacement works for fine-grained and opaque payloads;
- concurrent replacement converges deterministically;
- resource behavior is characterized for fine-grained editing, whole-payload replacement, and representative opaque
  payloads so that unsafe work can be refused atomically without turning an implementation limit into document
  semantics; and
- one transaction can span structure and several InlineContents with mixed capability classes.

[ADR 0012](decisions/0012-collaborative-carrier.md) records the Gate B decision and alternatives.

Step 4 selects and qualifies a production Media Type parser implementation and records representative fixtures that
conform to the fixed acceptance and classification contract, including the parsed type/subtype identity used for
capability dispatch. It also selects and qualifies the production raw-media processor and its supported representation
profiles. Supported profiles must work exactly, unsupported profiles must fail explicitly, and the processor must not
silently alter content or Media Type metadata. A later parser/library upgrade must preserve the recorded acceptance and
classification contract or make an explicit compatibility decision against existing portable-format versions.

Step 5 implements first-class Contributions and permanent exact Version materialization, including losing replacement
History. Step 6 / Gate C selects and implements durable text Range lineage. Step 8 freezes portable encoding of exact
Media Type values, supported carrier-native collaborative text state, collaboration metadata, opaque bytes, and the
physical format/version marker used for compatibility decisions.

Accepted design requirements are not claims that these later stages have run.

### 13.1 Payload admission

**Maturity:** Accepted invariant for request admission. **Owner:** This document.
**Change rule:** Repeat the [boundary evidence](../qualification/step3/comparison/UNIT11B_MECHANISMS.md#payload-and-clipboard)
and [atomic batch tests](../qualification/step3/comparison/payloadBudget.test.ts) before changing the charge or refusal
rule. Step 4 must verify the production allowance and failure paths on the supported runtimes.

Use a finite staging allowance in bytes supplied by the implementation for the current request.
Before publishing any part of a batch, subtract two bytes per incoming UTF-16 code unit and one per
opaque byte. Charge every submitted member, including overwritten values. Deletion adds no incoming
material. Refuse the entire request as a capacity failure if a charge exceeds the remaining allowance.
Keep the base, effects and retained state unchanged so the same request can be retried with sufficient space.

The allowance may vary with available resources. It bounds incoming material only. The implementation
must separately handle decoding, native and index expansion and retained state safely. A successful charge
cannot establish safe allocation or authorize partial publication. Fixture budgets set no document limit.
Keep hostile file, storage and network inputs subject to their own admission checks.

## 14. Non-goals

This contract does not:

- define a generic structured-data CRDT;
- infer fine-grained collaboration from every `text/*` Media Type;
- define fine-grained collaborative SVG, image, table, JSON, XML, or binary editing;
- invent a Coedit-specific payload Media Type;
- introduce a dynamic payload capability registry;
- define a separate Media Type conversion operation;
- select the production Media Type parser before Step 4;
- select the production raw-media codec/library, charset set, flowed-text behavior, parameter-support matrix, or other
  raw-media profile details before Step 4;
- require the core collaborative layer to parse Markdown or other application syntax;
- expand the supported collaborative string domain to every ECMAScript code-unit sequence; or
- require a renderer to treat a Block or InlineContent boundary as textual whitespace or a break.
