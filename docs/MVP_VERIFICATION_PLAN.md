# MVP verification plan

**Status:** Accepted verification strategy.

## 1. Purpose and authority

This document defines how the document-engine MVP is verified. It maps the MVP contract and implementation risks to
executable evidence.

It does not redefine product behavior. `MVP_CONTRACT.md` defines what must be proved. The focused technical
specifications define the behavior under test. `CAPACITY_AND_PERFORMANCE_TARGETS.md` defines how capacity and
performance numbers are interpreted; this plan owns experimental shared qualification workloads and performance targets
until evidence promotes or retires them.

This document is the RUP-inspired Test Plan for the MVP. It is intentionally lightweight.

## 2. Verification principles

Use tests at the lowest meaningful boundary.

Prefer deterministic tests with injected IDs, clocks, and selected resource-guard fixtures. Experimental capacity or
performance candidates produce characterization evidence rather than correctness failures. Use browser end-to-end tests
only for behavior that requires a real browser integration boundary.

A successful happy path is insufficient when a capability can lose, reorder, corrupt, or silently replace user work.
Data-loss and failure-path tests are required for those capabilities.

Do not use a test-count target. Require coverage of behavior, invariants, boundaries, and identified risks.

## 3. Test layers

Use these layers in order:

1. pure domain invariant tests;
2. headless Media-Type-labelled-payload, attributed allowlisted fine-grained text, and carrier-qualification tests;
3. operation and History tests;
4. headless allowlisted fine-grained text Range creation, resolution, serialization, and scaling tests;
5. Markdown planning, export, and round-trip fixtures;
6. `.coedit` round-trip and hostile-input tests;
7. in-memory and IndexedDB repository-adapter contract tests;
8. editor integration tests with real collaborative allowlisted fine-grained text state;
9. component interaction and accessibility tests; and
10. a small browser end-to-end suite for the complete vertical slice.

A higher-level test does not replace a lower-level invariant test.

## 4. Documentation baseline and carrier gate

Before implementation begins, verify documentation consistency manually and mechanically where practical.

The Step 0 gate requires:

- every current authority to be local to `main`;
- the documentation index to identify direct authority;
- the preserved-branch reconciliation record to classify material decisions;
- retained/adapted decisions to agree with current authoritative documents;
- superseded decisions to identify the replacement and rationale;
- deferred decisions to be explicit; and
- no implementation-blocking decision to remain open.

The documented baseline closes the former `TextAnchor` blocker by assigning payload-neutral InlineContent ownership,
protected fine-grained text Origin, opaque-payload Origin, durable text Range values, Range-holder lifecycles,
application-owned formatting/link interpretation, and transient selections to distinct mechanisms. A mechanical scan
must find no normative external formatting/provenance Range, engine-owned formatting/link state, universal hard-break
content-item requirement, implicit Block/InlineContent text separator, or single-InlineContent durable-target assumption
outside an explicitly superseded historical statement.

The Media-Type-labelled-payload decision and Range authority revalidate the Step 0 authority baseline without reopening
completed structural semantics in Steps 1 and 2. Gate B selects the collaborative carrier, records the required carrier
text-domain behavior, closes the observable concurrent-replacement winner rule, its private implementation, mixed
replacement/text-edit semantics, and payload/carrier resource-admission behavior. Step 4 selects and qualifies the
production Media Type parser implementation and the first raw-media processor capability. Gate C selects the text Range
representation after Step 6 and before `.coedit` version 1 freezes a portable Range encoding.

The carrier qualification compares pinned Yjs v13 and Automerge under the same fixtures from
`INLINE_CONTENT_PAYLOADS.md`, `FINE_GRAINED_TEXT_AND_ORIGIN.md`, `RANGE_MODEL.md`, and `STRUCTURAL_CARRIER_MODEL.md`. It
records exact dependency versions, license review, adapter complexity, the observable deterministic whole-payload
replacement winner rule and the carrier-private mechanism that implements it, mixed replacement/text-edit semantics,
carrier text-domain evidence, payload/carrier resource-admission evidence and decision, evidence that raw/coarse media
conversion is independent of carrier selection, the actual qualification hardware/software environment, measurements,
scaling behavior, and the selection rationale. Use one reproducible qualification runner and one run-specific fixture
profile for the comparative evidence. Commit the shared fixture profile, summarized measurements, resource
characterization, environment capture, and other selection evidence needed to review and reproduce the decision. Publish
machine-readable raw results as GitHub Actions artifacts for review and debugging rather than committing bulky run
output. Treat the committed fixture profile, method, and summarized evidence as the durable qualification record;
Actions artifacts are supplementary. The resource-admission decision can use an adaptive host/runtime-dependent
mechanism. [Gate B](decisions/0012-collaborative-carrier.md) chose supplied budgets. Exercise admission
at, below and beyond those budgets in production, including retry and private clipboard fallback.
Step 4 owns the production Media Type parser, raw-media processor and supported representation profiles.
Yjs v14 is rerun only after stable release; Loro remains a benchmark unless a later decision changes the candidate set.

### 4.1 Step 1 tooling and platform evidence

Before Step 1 exits, verify the coding/tooling contract in `CODING_STYLE.md`. From clean checkouts, run this exact
sequence:

```text
npm run bootstrap
npm run check
npm run build
```

Retain successful evidence from one native Windows environment and one Linux environment. The Linux environment can be
native, a disposable VM, or a container; the Windows run must exercise native Windows package-script behavior rather
than WSL. Run a macOS smoke check when hardware or a hosted environment is available, but absence of that optional
evidence does not block Step 1.

Verify that:

- package, Node.js, and pnpm versions are pinned as specified;
- npm is sufficient to bootstrap the exact pinned pnpm version, with no global pnpm or Corepack prerequisite;
- the lockfile is committed and frozen installation does not change it;
- `npm run test` runs once and exits while only `npm run test:watch` watches;
- ESLint uses flat typed configuration, accepts zero warnings, and excludes generated build output from source linting;
- TSDoc syntax, exported-API documentation, internal links, documentation paths, and exported-symbol references validate
  with warnings treated as failures;
- Prettier check performs no write and repository text is UTF-8/LF;
- Markdown prose has a 120-character line limit without automatic reflow; and
- dependency-cruiser rejects cycles and forbidden architectural edges;
- import path spelling works on a case-sensitive Linux filesystem;
- required scripts use no OS-specific shell, utility, path, symlink, permission, environment-assignment, or glob
  assumption;
- the production build performs no unexpected outbound request;
- the production build emits relative asset URLs, keeps JavaScript minified, and emits usable external source maps for
  the JavaScript bundles;
- `npm run preview` serves the production build locally over HTTP;
- `npm run check` and `npm run build` are non-interactive and leave tracked source unchanged;
- after `npm run build` creates `dist`, a subsequent `npm run check` still passes without linting generated bundle
  files; and
- the root README documents commands and platform tiers accurately.

The permanent Linux CI job runs the canonical sequence and then runs `npm run check` again after the build. A separate
CI-only build or test path fails this contract. Native Windows evidence remains required for changes to
platform-sensitive developer tooling as defined by `CODING_STYLE.md`.

## 5. Domain and structural verification

Verify at least:

- `createEmptyDocument(...)` or its equivalent creates exactly one root from trusted, supplied IDs;
- the root is present in genesis, is never created by `CreateBlock`, and cannot move or delete;
- pure reducers never generate IDs and reject duplicate Block and InlineContent IDs in the live candidate;
- Step 2 keeps no lifetime-ID registry; retained-lifetime non-reuse is verified at the History and portable boundaries;
- no Block has two parents;
- no InlineContent has two owners;
- completed Step 2 creates InlineContents only with the typed, opaque, valid empty `InlineContentValue` and never with
  partially valid attributed text;
- structural operations never inspect `InlineContentValue` internals;
- evolving the opaque Step 2 value to Media-Type-labelled payloads in Step 4 does not change structural ownership or
  ordering semantics;
- every materialized Step 4 InlineContent has exactly one caller-supplied accepted Media Type value and the engine
  supplies no default Media Type;
- Block and InlineContent boundaries imply no stored text character or separator;
- cycles are rejected;
- vector order is exact;
- invalid indices fail without mutation;
- former finite Step 2 tag, count, and depth boundaries no longer reject otherwise valid state;
- deep trees are operated on without recursive stack growth;
- moving a subtree retains identity;
- moving into self or a descendant fails;
- subtree deletion removes all live descendants and owned InlineContents;
- contentless grouping Blocks remain valid; and
- every failed operation leaves its input unchanged.

## 6. Typed payload and carrier verification

Run the same carrier-neutral suite against both candidates before selecting one, then retain it as a production
regression suite for the winner.

### 6.1 Media Types and universal replacement

Verify:

- each materialized InlineContent carries a Media Type value accepted by the fixed Media Type syntax contract;
  allowlisted fine-grained text selects the fine-grained text capability set and accepted unfamiliar values select
  generic opaque handling;
- creation and whole-payload replacement require an explicit accepted Media Type value, the engine does not infer or
  default it, and `application/octet-stream` is used only when an application deliberately supplies it;
- a Media Type value rejected by the fixed Media Type syntax contract, an accepted unfamiliar value, and an accepted
  allowlisted value whose raw representation is unsupported by the selected processor are distinct cases;
- Step 3 exercises the fixed RFC 9110/RFC 6838 Media Type syntax, including accepted case/parameter variants and
  rejected malformed, duplicate-parameter, empty-parameter-slot, and invalid-name cases;
- case variants and parameters accepted by the selected parser give consistent type/subtype capability matching without
  a registry lookup while the complete supplied Media Type survives unchanged;
- Step 3 uses representative test codec fixtures to prove exact supported conversion, explicit unsupported-profile
  failure, invalid-input failure, and exact-representation failure independently of carrier selection without selecting
  the production processor/profile set;
- Step 4 records the selected production parser implementation and conformance fixtures for the fixed Media Type syntax,
  and records the selected raw-media processor and supported representation profiles;
- preserving a Media Type parameter does not by itself claim processor support for the representation profile that
  parameter defines;
- a supported raw-media profile produces the exact expected representation, while an unsupported profile fails
  explicitly without relabelling, silent transcoding, parameter ignoring, content substitution or repair, or opaque
  fallback;
- the public engine can materialize raw/coarse media for an explicit Version and InlineContent without carrier access;
  opaque payloads return their exact stored bytes and supported allowlisted-text profiles return their exact media
  representation;
- each materialized InlineContent has one Media Type and ordinary replacement preserves the InlineContent identity;
- payload-specific operations reject an incompatible Media Type explicitly rather than coercing content;
- no separate Media Type conversion operation is required; type change occurs only as part of atomic whole-payload
  replacement;
- whole-payload replacement is available for every accepted Media Type value and can keep or change the Media Type;
- a replacement publishes its complete Media Type, Media-Type-specific content, and required Origin effect atomically;
- malformed replacement, unsupported raw-media profile, decode/encode failure, resource-admission refusal, or a selected
  resource-guard failure leaves the base unchanged;
- Step 3 characterizes fine-grained editing, whole-payload replacement, and representative opaque-payload resource
  behavior and records the admission/failure seam without treating a fixture size as a semantic or fixed implementation
  maximum;
- detached opaque payload bytes and caller-owned replacement buffers cannot mutate engine state after submission;
- opaque payload bytes round trip exactly and the current opaque payload value has one payload-level Origin;
- moving an opaque InlineContent preserves bytes and Origin;
- same-document opaque payload copy and restore preserve source Origin according to the payload contract while recording
  actor/derivation separately;
- a causally later whole-payload replacement supersedes replacements that it observes;
- concurrent whole-payload replacements select the same deterministic current winner on every replica with the same
  valid causal input;
- the winner is unchanged by duplicate, delayed, reordered, partitioned, or reconnected delivery;
- wall-clock values, packet-arrival order, and carrier-specific incidental ordering do not define the observable winner;
- Gate B records one observable concurrent-replacement winner rule and verifies that each qualified adapter implements
  it; and
- Step 3 retains both concurrent replacement inputs/effects as carrier-level evidence and can reconstruct each
  replacement value independently; section 7 verifies permanent losing-Contribution and Version materialization after
  Step 5 implements first-class History.

Do not require the carrier to merge opaque payload bytes or the internal structure of an opaque payload.

Verify the selected [mixed-operation rule](INLINE_CONTENT_PAYLOADS.md#101-mixed-operation-semantics)
for same-type and cross-type replacement against insertion, deletion and edits to a replacement that
loses. Test reordered and duplicate delivery, reload, atomic Origin effects and causal recoverability.
Step 4 retains the selected cases as regressions. Step 5 supplies the permanent History proof.

### 6.2 Allowlisted fine-grained text carrier

Verify:

- empty and realistic supported native ECMAScript strings, including line-feed, carriage-return, supplementary
  characters, combining sequences, variation selectors, and representative complex scripts;
- both candidates characterize isolated high and low surrogate behavior and other ill-formed ECMAScript string edge
  cases, and every accepted operation preserves the submitted string exactly; unsupported values are rejected
  atomically;
- Gate B records the selected carrier's exact-preservation support domain without introducing an independent Unicode
  representation or normalization subsystem;
- `text/markdown` and `text/plain` use the same carrier-neutral fine-grained text operation surface while preserving
  their distinct full Media Type values;
- insertion, deletion, and replacement at the start, middle, end, and exact operation boundaries;
- concurrent insertion, deletion, and replacement under equivalent transaction shapes and delivery faults;
- supported carrier-native strings remain exact collaborative text without a Unicode normalization or repair pass;
- an explicit carrier rejection of a native-string edge case propagates through the operation error path and publishes
  no partial document change;
- the canonical projection contains no separate hard-break content item or sentinel;
- line-feed, carriage-return, or another supported native-string value is not rejected merely because a renderer or
  raw-media processor cannot present or encode it;
- Markdown delimiters, link syntax, and other application syntax remain ordinary source-string content to the document
  engine;
- the engine does not create, preserve, or require a parallel formatting-mark or link-object model for allowlisted text;
- editor-to-carrier-to-editor projection preserves supported canonical native strings and Origin without making editor
  formatting state a second document authority;
- fine-grained text operations never alter Origin except through the explicit trusted insertion/replacement attribution
  rules; and
- malformed carrier state or input that exceeds a selected carrier resource guard fails without changing the base.

Formatting commands, Markdown rendering, and link activation can be tested at the application/editor adapter boundary
where those features exist. Such tests must assert the resulting source-string or structural operations, not a hidden
engine-owned formatting representation.

### 6.3 Protected allowlisted fine-grained text Origin carrier

Verify:

- every live fine-grained authored text unit has exactly one valid Origin;
- insertion before, inside, and after another Contributor's text receives only the inserting actor's new Origin;
- newline characters and other supported native string content receive Origin exactly like ordinary inserted text;
- separate Contributions by the same author receive distinct Origin records whose `agentId` can still support an
  author-level projection;
- ordinary client and text-edit operations cannot assign, inherit, spoof, clear, or rewrite Origin;
- imported, unknown, automation, and AI fixtures can be represented even when their product UI is deferred;
- a public fine-grained-text projection returns text and detached carrier-neutral Origin state for the same Version;
- every live logical authored text unit in that projection maps to exactly one `OriginId`, and every referenced
  immutable OriginRecord can be inspected without private carrier access;
- derived display runs can coalesce adjacent equal Origin without changing the exact underlying attribution or becoming
  durable range entities; and
- detached values cannot mutate engine state.

### 6.4 Complete editor paths and lineage

Use a real browser where required to verify typing, backspace/delete, selection replacement, structural split/merge,
application line-break intent, IME, cut, paste, undo, redo, and editor mount/unmount.

Verify that the application/editor adapter translates paragraph, formatting, link, or line-break intent into explicit
source-string and/or structural operations. No editor action relies on a document-level hard-break item, an engine-owned
formatting/link model, or on a Block/InlineContent boundary implicitly inserting a character.

Verify same-document entity copy creates fresh entity and carrier identities and preserves Origin.
Require its acting Contributor and source derivation. Separately verify that a validated same-document
private text paste creates fresh carrier identities, preserves the resolved Origins and records the paster.
Check derivation with matching retained material. Check its absence for unresolved and nonmatching sources,
including after reload and later source delivery. Verify ordinary HTML/plain paste strips private Origin and receives
imported/unknown Origin rather than false authorship. Verify a private fragment from another document also follows the
imported/unknown path until cross-document lineage is implemented. Verify restore uses fresh text carrier identities,
preserves historical Origin, and records the restoring actor and target Version. Before Step 3 closes, also verify that
malformed or over-capacity private fragments fail atomically while ordinary HTML/plain fallback remains available.

### 6.5 Convergence, atomicity, Range feasibility, and growth

**Maturity:** Experimental targets.

**Owner:** This document.

**Promotion gate:** Step 3 carrier qualification.

Use 100,000 ECMAScript UTF-16 code units in representative allowlisted fine-grained text and 5,000 Contributions in
representative History as initial characterization points. This is a JavaScript-runtime workload metric, not a semantic
character unit. These points are not hard limits, semantic maxima, implementation acceptance ceilings, product
guarantees, or correctness-test thresholds. Run smaller growth points and larger characterization points when practical
so scaling behavior is visible. Include representative opaque payload values in the qualification profile without
treating their size as a semantic maximum.

Before comparing carrier candidates, record one run-specific fixture profile for both candidates. It must state whether
content and History loads are combined or separate, their Media-Type/source-text/Origin/InlineContent distribution, the
operations performed, warm-up and sample counts, the reported tail percentile, and the exact measured interval. Those
details make one comparison reproducible without freezing it as a permanent cross-version benchmark.

Verify:

- pairwise and three-way fine-grained text insert/delete/replace at identical and adjacent boundaries under duplicate,
  delayed, reordered, partitioned, and reconnected updates;
- pairwise concurrent whole-payload replacement under the same delivery faults, including same-Media-Type and
  different-Media-Type concurrent replacements;
- equal logical Media Type and payload state, fine-grained supported native-string/Origin projection, opaque payload
  bytes/Origin, deterministic replacement winner, and durable text Range-position behavior rather than merely equal
  rendered output;
- one atomic command spanning Block structure, an allowlisted fine-grained text InlineContent, an opaque InlineContent,
  Origins, and Contribution metadata publishes all or none;
- a command that explicitly targets only one InlineContent cannot mutate unrelated InlineContents or Block structure;
- direct one-span and multi-span Range creation is feasible only against allowlisted fine-grained text through the same
  carrier-neutral abstraction for each candidate;
- Range creation targeting opaque payload fails explicitly and atomically;
- greedy Span boundaries and Block-local preceding-sticky Positional boundaries survive ordinary text edits and
  transaction-shape variation;
- one Range retains creation and lineage order across split, merge, and Block move, including several current spans in
  one allowlisted fine-grained text InlineContent;
- whole-payload replacement involving allowlisted fine-grained text, including replacement to or from another Media
  Type, can be represented without preventing the Step 6 replacement-lineage decision;
- an unresolved or ambiguous member is omitted without silent reattachment;
- lazy Range resolution does not require normal edits or Block moves to scan all retained Range holders;
- every Version and required text Range lineage survive the candidate's supported garbage-collection/compaction cycle;
  and
- characterize load, edit, replacement, growth, materialization, and portable-open behavior at the experimental content
  and History points defined above.

### 6.6 Performance qualification

Use paired, same-machine measurements for Yjs and Automerge and record OS, Node/browser versions, CPU, RAM, and exact
carrier/library versions. Warm up each case and repeat it. Record median and tail latency rather than one stopwatch
value.

For Step 3 unit 11b, compare both command-byte candidates in the same job on the same cloud
runner, using the same browser build, logical inputs, starting conditions and cadence. Alternate
order. If the matrix spans jobs, pair within each job, retain each host profile and compare within
pairs. Record sample counts, both absolute observations and the Yjs minus Automerge differences.
Do not infer a carrier difference from results on different machines. A separate desktop run is
optional. Preserve earlier desktop and shared-host observations with their original scope.

This section owns an **experimental** 2× and 3× safety factor for slower local processing. Report
both scenarios for measured edit processing from keydown to canonical publication and for separate
synchronous processing stages where available. Compare with the available input interval and
identify limited headroom. Apply neither multiplier to elapsed time waiting for dispatch, browser
frames, network, persistence or queue drain. Report actual feedback and interruptions directly.
These scenarios estimate sensitivity to processing cost. They cannot establish desktop performance,
excuse a missed frame or backlog, fail correctness CI or introduce a product limit. Step 3 may
revise or retire them with paired evidence under the [target policy](CAPACITY_AND_PERFORMANCE_TARGETS.md).

Separate visible editor feedback from canonical local-model publication. Visible typing feedback is the critical hot
path and must not wait for persistence, History materialization, network/replica delivery, or another slow subsystem.
Use 50 ms from a normal local edit to canonical local collaborative state and projection back as an experimental
calibration point. Missing that point records evidence; it does not alone fail correctness or select a carrier. Step 3
may promote, replace, or retire it after the run-specific method and target environment are recorded. It is not a
throughput rate, product guarantee, or universal hardware requirement.

Exercise ordinary typing, delete/backspace, insertion at start/middle/end, selection replacement, application line-feed
insertion where supported, Markdown/source-syntax editing, Unicode-aware editor cases, and explicit characterization
cases for ill-formed native ECMAScript strings. Use smaller growth points plus the representative text workload defined
in section 6.5 and multiple InlineContents. The mandatory ordinary-edit performance
criterion is uninterrupted local feedback during continuous typing, including corrections, caret motion and
directed selection. Exercise this with and without concurrent delivery. The editor must accept the first input
without a separate preparation action. Include it in the observations. Opening for reading preserves the saved
frontier.

Step 3 requires the comparison and an explicit disposition of each interruption. Gate B can select a
functionally qualified carrier while the integrated typing path fails this criterion. Keep the failures
as regressions. The [Step 4 optimization unit](../SCAFFOLDING_PLAN.md#continuous-typing-optimization-and-acceptance)
must meet the criterion on the selected implementation before production core acceptance. Repeat the paced
workloads without diagnostic instrumentation, including cases that previously stalled. Retain the original
measurements alongside the new evidence. Recheck when later editor or persistence integration changes the path.

Measure work wherever it runs. Publication, validation, persistence, History processing and synchronization
may finish later if local feedback stays responsive and pending work drains. Verify exact publication, ordering,
attribution, convergence and recovery independently. Deferral does not authorize losing an input, exposing
partial state or weakening any acknowledgment or durability guarantee. A proposed future scheduling change
cannot establish responsiveness for the path under test.

Treat scans, copies, repacking and native buffer growth as diagnostics. Vary the preceding edit, unrelated
content and retained History independently. Identify which costs recur, including after reopening. Measure
first-use writer registration in both actor orders separately from following edits and keep the writer across
delivery. Neither a work count nor an isolated fast key decides eligibility. Exercise known growth points
during sustained input. Include time waiting for the browser to dispatch keys, stalls between frames and time
to catch up. An interruption to local feedback or an accumulating backlog fails the exercised path even if
the keydown-to-frame percentiles look good.

Distinguish two incoming workloads by the changes delivered, independent of the transport or implementation.

- **Ordinary remote editing.** On already synchronized peers, delivery of a routine typing or correction
  change must be seamless for the local user, including a peer's first edit and concurrent local typing.
  Measure receipt through native integration, validation, publication, projection and the first frame showing
  the edit. Check local feedback, input backlog, selection and exact text and attribution during delivery.
  A full reload or reconciliation performed internally for each such packet still counts as ordinary delivery.
  Exercise growing unrelated state and retained History. A small passing example alone cannot establish
  responsiveness at scale.
- **Bulk synchronization and reconciliation.** Initial transfer, substantial catch-up, and structural
  reconciliation may require additional work. Account for that work separately, including effects on ongoing
  local input. Verify atomicity, exact History and convergence in both workloads.

Keep the local feedback targets below on their specified interval. Report remote visibility separately.
A timing miss requires investigation. Do not infer a new latency threshold or introduce speculative input
buffering from these measurements.

Measure whole-payload replacement separately for representative text and opaque payload values. Measure Block create,
move, subtree move, delete, and structure-plus-multiple-InlineContent atomic changes separately. Characterize
open/reload, carrier serialization, checkpoint-state capture, historical materialization, export, convergence workloads,
serialized-state growth, and supported garbage collection/compaction. Repeat critical measurements after
reload/compaction. Deliberately slow persistence and replica delivery in browser tests; local typing must remain
responsive.

#### Paced typing and correction

In mounted Chromium, repeat a deterministic typing burst that includes Backspace, forward Delete, keyboard selection,
typing over that selection and retyping. Reuse the [editor workload cases](../qualification/step3/comparison/editorWorkloads.browser.test.ts)
and their text/publication checks. Drive a recorded key sequence against one live editor per burst. Give inputs
absolute deadlines on a monotonic clock independent of completion of the preceding edit. Start with experimental
inter-key intervals of 80 and 60 ms. Record scheduled and actual input times, burst length, warm-ups, repetitions,
browser refresh rate and machine profile. Repeat with delayed persistence and replica delivery. Verify exact final
editor and carrier text and Origin against an independent expected edit sequence.

For each editing key, correlate its sequence number with browser keydown, canonical publication, the
updated editor DOM and the first frame observation containing the corresponding revision. State the frame signal and
clock alignment. A requestAnimationFrame callback is a pre-paint proxy. Physical keypress-to-display claims require
independent input and display instrumentation. Track issued, received, published and frame-observed revisions over
time, including revisions superseded between frames. Count scheduled edits still awaiting issue as driver backlog.
Report missed deadlines, maximum backlog and time to drain
after the last scheduled key so delays in the input driver or editor remain visible.

Report nearest-rank p90 and p99 by operation and cadence, with raw samples, sample counts and omitted or coalesced
observations. If missing or superseded samples could change a percentile, report it as bounded or inconclusive.
Collect enough repeated bursts to support each reported tail and label sparse groups inconclusive.
Compare the browser keydown-to-frame observations with experimental p90 of 50 ms and p99 of 75 ms and examine
whether backlog grows across the burst. Repeat consecutive correction sequences without resetting the editor
or waiting for frames. Check text, caret and both selection endpoints. Report planned input to keydown, publication,
local frame, peer visibility and persistence separately. Inspect individual stalls, including the final drain.
A timing miss calls for investigation. If the evidence cannot distinguish a stall from measurement noise or a
missing observation, retain the uncertainty. This section owns these workload and feedback targets. Step 3 may revise,
promote or retire them after representative measurements. They have no effect on correctness CI or admission. The
canonical round-trip calibration above has a different endpoint.

### 6.7 Structural carrier qualification

Run the complete structural suite in `STRUCTURAL_CARRIER_MODEL.md` against both candidates. This section records the
high-risk acceptance cases; it does not replace that authority.

Verify at least:

- `CreateBlock` and `MoveBlock` map to projected preorder at first, middle, and last child positions;
- a created or moved semantic run receives the minimum valid indicated depths for the target projection without
  rewriting stationary indicated depths, receives fresh ordered positions, and preserves identity and internal order;
- concurrent moves to different destinations converge;
- move versus delete keeps the moved Block alive after full peer convergence;
- payload update versus delete keeps the updated Block alive after full peer convergence for both fine-grained text
  edits and whole-payload replacement;
- move and payload-update liveness effects participate directly in the replicated conflict that determines Block
  existence;
- a nested-only activity representation is rejected when deletion of its enclosing entry can discard the activity before
  existence resolution;
- payload mutation, logical activity, and required liveness effect publish in one logical carrier change;
- update-over-delete behavior survives the candidate's supported serialization/reload and garbage-collection or
  compaction path;
- descendant activity does not keep a deleted ancestor alive;
- ordinary allocation avoids exact primary-position collisions where practical;
- insertion inside two-way and multi-way collision runs preserves the previous projected order and replicates required
  normalization;
- any residual normalization-versus-delete behavior is recorded;
- concurrent subtree/run insertion measures non-interleaving behavior;
- narrow-gap stress verifies ordering under repeated allocation; representative key growth, comparison/sort cost,
  serialized carrier growth, and exhaustion measurements are recorded by the later comparative-evidence merge unit;
- duplicate, delayed, reordered, partitioned, and reconnected updates converge to equal projected structure and
  logically equivalent Media-Type-labelled payload state; and
- supported carrier-native text in allowlisted payloads survives the same convergence/reload path without normalization
  or silent repair.

Functional invariants are mandatory and cannot be traded for a faster carrier. Select Yjs unless Automerge passes the
same suite and materially reduces custom protected-metadata, replacement-register, structural, heads, Range-position, or
storage machinery enough to outweigh its integration maturity risk. This Gate B decision does not select the Step 4
raw-media processor or supported representation profiles, and it does not select the Step 6 Range-tracking
representation.

## 7. History verification

Verify at least:

- genesis contains the initial root and no Contribution;
- the first successful user mutation creates the first Contribution and resulting Version;
- later successful durable commands each create exactly one logical Contribution and resulting Version;
- structural creation, movement, ownership/order, tag, and child-presentation changes are attributable through their
  Contributions and do not create structural Origin records;
- assigning any durable ID from a retained lifetime to a different entity, record, or lifetime is rejected even when the
  original entity is no longer live;
- a failed command publishes neither;
- same-base concurrent local commands produce one success and one conflict under the expected-Version boundary;
- valid post-MVP concurrent replacement Contributions from different replicas can both remain in the causal History
  while deterministic materialization chooses one current payload winner;
- losing whole-payload replacement Contributions and their Versions remain exactly materializable;
- stale commands publish nothing;
- exact CommandId retry returns the original receipt and creates no new Contribution;
- conflicting CommandId reuse fails;
- historical materializations are exact, detached, and read-only;
- every created Version remains exactly materializable after later edits, physical checkpoints, reload, and supported
  compaction;
- physical materialization snapshots create no product Version;
- semantic Checkpoint creation adds one attributed Contribution and one content-identical Version;
- multiple semantic Checkpoints remain separately materializable;
- restore appends a new Contribution and does not rewind History;
- local restore preserves historical fine-grained text Origin and opaque-payload Origin while recording the restoring
  actor and target Version;
- Contributor display names beyond the former planning boundary recorded in
  [`ADR 0008`](decisions/0008-capacity-contract-maturity.md) remain valid through History and portable round trip;
- restore preserves prior Contributions, Checkpoints, and Contributors; and
- successful publication emits one invalidation event while failures and exact retries emit none.

## 8. Durable allowlisted fine-grained text Range verification

Run the complete Step 6 suite in `RANGE_MODEL.md` against the selected carrier and every remaining
lineage-representation candidate. Retain the winner's suite as production regression evidence.

Verify at least:

- atomic direct one-span, multi-span, and Positional Range creation, including complete failure when any supplied target
  does not resolve as allowlisted fine-grained text at the visible tip;
- explicit rejection of opaque payload sub-content as a Range target;
- preservation of arbitrary creation order, overlap, duplication, adjacency, sparsity, and zero-length Span members
  without normalization;
- immutable Span and Positional kinds after complete deletion or coincident Span boundaries;
- greedy Span insertion and replacement at both boundaries, independent of editor transaction shape;
- Block-local preceding-stickiness without migration to a preceding Block when the target content becomes empty;
- the accepted behavior for split exactly at a Positional Range;
- split, merge, deletion, move, and owning-allowlisted fine-grained text whole-payload replacement;
- each split and merge applies the accepted continuing-identity rule for Blocks and InlineContents;
- references to identities consumed by a merge exhibit the accepted follow-lineage, historical-only, or unresolved
  behavior;
- operations without a naturally designated semantic continuation select the same identity deterministically on every
  replica without clocks or arrival order;
- complete one-to-many split and many-to-one merge lineage remains resolvable independently of whichever entity identity
  continues;
- no Range continuation through copy, clone, import, paste, or shared Origin and derivation;
- an exact-boundary Span split creates no zero-length descendant on the other side;
- zero, one, and several resolved spans, including several in one InlineContent;
- independent enumeration in creation and descendant lineage order, regardless of current tree order;
- exact native-string concatenation without inferred structural separators, with duplicated output for overlaps and
  duplicates and no output for missing members;
- separator-like characters already stored in supported text, including line-feed and carriage-return, remain in exact
  resolved output;
- explicit rationalization that merges only consecutive exact adjacency caused by a lineage-preserving structural merge;
- no implicit rationalization during editing or ordinary resolution;
- no silent rebinding by coincidental identity or quote equality;
- serialization as a rebase against one explicit Version;
- best-effort parsing that omits unresolved or ambiguous members and rebases the surviving Range to the selected
  Version;
- rejection when a resolution target predates or does not descend from the Range's creation Version;
- document-relative Range-fragment parse/serialize round trip;
- application-owned external document URI parsing and document selection;
- application-holder round trip in which a serialized Range is stored in a representative link/comment/navigation holder
  and later passed back through the public parse/resolve API, without an engine reinjection operation, holder-specific
  fallback, or link/comment semantics;
- reload and supported compaction; and
- edit and Block-move cost independent of the total retained Range count.

Record the compared lineage representations, continuing-identity rules, merged-away-reference behavior, whole-payload
replacement behavior, fixtures, measurements, rejected alternatives, and final selection. Gate C cannot pass on equal
visible text alone; it requires equal entity-identity results, Range behavior, creation order, lineage order, omission,
and rationalization behavior.

## 9. Editor durability and semantic-group verification

One successful editor command is one immutable Contribution and Version. Several prompt Contributions can share a
semantic group ID for presentation. The repository Contribution/effect records are the crash journal; no later process
turns unsealed private rows into Product History.

Verify:

- the text editor binds only allowlisted fine-grained text and an incompatible payload is rejected or not offered;
- IME composition is not split mid-composition;
- paste, cut, replacement, undo, and redo are atomic actions;
- paragraph, formatting, link, and line-break intent are translated explicitly to application/source-string or
  structural operations rather than relying on canonical engine formatting/link state or a hard-break content item;
- unrelated dirty work submits before an atomic action;
- insertion/deletion mode change, configured idle, real focus/owner departure, and controlled transitions seal the
  current semantic group;
- clean navigation creates no command;
- a controlled transition freezes, submits required work in FIFO order, and drains before replacing or invalidating the
  editor context;
- every successful command is durably committed before notification/success;
- a failed commit retains the exact detached command/draft for retry;
- no later command overtakes a failed head;
- quota/conflict/degraded durability is visible;
- typing is not blocked by queued complete-artifact writes; and
- History grouping never deletes, rewrites, or changes the Version identity of underlying Contributions.

Use fake clocks and deterministic semantic group IDs for grouping tests. The experimental comparison fixtures owned by
`MVP_IMPLEMENTATION_SPEC.md` can seed measurements but are not normative assertions.

## 10. Markdown verification

Every successfully imported Markdown fixture must run the full round-trip property defined in `MARKDOWN_INTERCHANGE.md`:

```text
Markdown A -> Coedit X -> Markdown B -> Coedit Y
```

Verify `X` and `Y` with the documented Markdown equivalence relation.

The suite must prove the adapter-specific distinction between Markdown syntax and generic text semantics. Recognized
structural syntax is consumed into Blocks and can be emitted with deterministic structural spelling. Structural
container prefixes, including required continuation indentation, can be consumed line by line when they exist only to
establish the recognized structure; the importer must not otherwise trim or dedent payload whitespace. Multi-line
list-item paragraphs remain one textual payload when the parsed Markdown paragraph remains one node. Unconsumed inline
Markdown remains canonical source text. In particular, alternative emphasis/strong delimiters, inline-code and link
spelling, and distinct CommonMark soft/hard line-break spellings must remain literal payload source and survive
export/re-import unchanged unless `MARKDOWN_INTERCHANGE.md` explicitly defines a normalization. No line-break spelling
creates a document-level hard-break item or an implicit Block/InlineContent separator.

Every imported textual InlineContent must use the exact initial Media Type `text/markdown; charset=UTF-8`. The import
path decodes source as UTF-8 under the focused interchange contract and does not exercise arbitrary charset conversion.
Invalid UTF-8 source is an interchange-input failure; this does not add a general Unicode well-formedness validator to
ordinary fine-grained editing.

The suite must also verify stable diagnostics for normalization, unsupported-source literal preservation, unsupported
nodes, and any selected opaque/non-text export case. Once Step 7 selects importer guards, verify the top-level
distinction among malformed source and capacity failure, exercise each selected guard, and prove that failure publishes
no candidate. Experimental guard candidates produce characterization evidence only. Markdown link destinations remain
source text and are interpreted or activated only by the application.

Do not require `Markdown A` and `Markdown B` to be byte-for-byte equal because structural spelling can be regenerated.
For inline source retained in a `text/markdown` payload, however, compare the preserved native string exactly except for
explicit normalizations defined by `MARKDOWN_INTERCHANGE.md`.

## 11. Portable-format verification

Treat `.coedit` input as hostile.

Verify:

- realistic current and historical state round trips;
- Media Type is preserved exactly for every InlineContent;
- supported allowlisted fine-grained native strings and fine-grained Origin round trip exactly;
- the portable codec performs no Unicode normalization or silent repair of supported carrier-native strings;
- the final version-1 container encoding represents every supported native string that can exist in accepted carrier
  state losslessly; carrier behavior for ill-formed ECMAScript string edge cases is not promoted into a broader portable
  string requirement;
- opaque payload bytes and payload-level Origin round trip exactly;
- whole-payload replacement History, including deterministic concurrent-winner evidence where represented, survives
  round trip without rewriting Contributions;
- Contributors, Origins, Contributions, derivation, semantic Checkpoints, Version identity, and command idempotency
  survive;
- corrupt checksum fails;
- unsupported versions fail;
- unknown properties fail for version 1;
- accepted unfamiliar Media Type values round trip through generic opaque handling with their exact labels, bytes, and
  Origins, without a registry lookup or renderer;
- malformed Media Type acceptance fails separately from carrier/schema incompatibility and portable corruption;
- reopening canonical collaborative state does not invoke raw-media decoding or encoding, and does not reject canonical
  text merely because the selected raw-media processor does not support the preserved representation profile;
- unsupported carrier/schema versions, malformed base64/binary values, missing/mis-hashed chunks, and unreachable
  references fail with the appropriate invalid-input or incompatibility result;
- malformed trees and ownership fail;
- broken graph/frontier links and Contributor/Origin references fail;
- identity reuse across retained lifetimes fails;
- every portable resource guard selected and promoted under `PORTABLE_DOCUMENT_FORMAT.md` fails safely when exceeded;
- a failed open never replaces the active engine;
- stale serialization returns no artifact;
- supported native strings, Origin, copy/restore lineage, actor distinction, and required Range-tracking lineage round
  trip exactly;
- a serialized Range value retained by the test outside the `.coedit` artifact resolves to the same surviving spans and
  exact concatenated native string before and after Save/Open; the format need not invent an engine-owned holder record
  for that Range;
- reconstruction from physical checkpoint plus effects equals direct materialization; and
- successful format-version-1 encode is always accepted by the format-version-1 decoder.

Raw/coarse Media Type representation failures are tested in section 6.1. They are not portable-open validation rules for
already-canonical collaborative strings.

## 12. Browser durability verification

Run the same repository contract against the in-memory and IndexedDB adapters where applicable.

Verify:

- atomic Contribution/effect/head commit and reopen;
- browser reload preserves Media Types, opaque payload bytes, supported native string state, and Origins;
- document isolation;
- failed-commit reporting;
- corrupt local record handling;
- over-capacity recovery fails atomically after Step 13 selects its guard behavior;
- stale-head and competing-writer detection;
- explicit overwrite behavior where supported;
- browser storage never parses or becomes authoritative for semantic engine state;
- injected failure at every transaction boundary leaves no published partial state;
- checkpoint-plus-effect recovery and safe unreachable-chunk cleanup;
- quota exhaustion, storage unavailability, and persistent-storage denial;
- visible degraded durability, exact retry, and explicit `.coedit` backup; and
- `BroadcastChannel` acts only as invalidation, never ordering authority.

## 13. UI and accessibility verification

Verify keyboard-only structural creation and movement, predictable focus after operations, single-text-editor ownership
for allowlisted fine-grained text, payload-aware rendering, historical read-only behavior, visible failure/retry state,
and no direct React mutation of durable document state.

When a renderer, navigation path, or another application adapter activates inert Markdown, embedded HTML, links, or
other payload-derived content, verify the selected application sanitization and activation policy against representative
hostile source. Source-preservation tests do not substitute for activation-boundary security tests, and this plan does
not preselect a sanitizer or URL-policy library.

Use a real browser for IME, focus transfer, clipboard behavior, activation-boundary security behavior, and other
interactions that cannot be qualified reliably in a simulated DOM.

## 14. End-to-end MVP suite

Keep the end-to-end suite small and high value. It must prove at least:

1. obtain a free-form human Contributor display name and create a blank document;
2. import a realistic Markdown fixture;
3. inspect and edit structure;
4. edit attributed allowlisted fine-grained source text through semantic grouping, including application formatting/link
   actions that compile to source-string or structural operations;
5. create an opaque InlineContent and replace its bytes with explicit Origin;
6. verify internal and external text paste lineage;
7. create a semantic Checkpoint;
8. inspect and restore History while preserving text and opaque-payload Origin and attributing the restore actor;
9. create, resolve as spans and exact text, rationalize, serialize, store in a representative application-owned holder,
   and later parse/resolve multi-span and Positional text Ranges;
10. export Markdown and re-import it to an equivalent Coedit text document;
11. save `.coedit` and reopen it with supported native string and opaque payload state intact;
12. persist and reload through the incremental IndexedDB repository; and
13. recover safely from representative stale, quota, failed-commit, and malformed-open cases.

Carrier qualification additionally proves deterministic concurrent whole-payload replacement; the browser MVP need not
expose a networked conflict UI.

## 15. Pre-network collaboration gate

Before real clients connect, qualify:

- the exact causal Contribution envelope and atomic metadata/effect publication;
- Principal, Contributor, Origin, Replica, Session, and connection separation;
- a two-engine fault bus with duplicate, delay, reorder, missing dependency, partition, reconnect, and conflicting-ID
  cases;
- convergence of Contribution graph/frontier, hidden carrier state, Block tree, Media Types, deterministic
  whole-replacement winners, supported allowlisted fine-grained native-string/Origin state, opaque payload bytes/payload
  Origin, and every Version materialization;
- a causally later whole-payload replacement supersedes observed replacements while concurrent replacements use the
  qualified deterministic order;
- losing concurrent replacement Contributions remain available in History;
- the accepted flat structural carrier and Block liveness semantics when effects travel through the causal Contribution
  envelope;
- causal restore that compensates only work observed by its author, preserves unseen concurrent inserts/replacements,
  and surfaces unresolved overlap;
- restart-safe outbox/inbox, catch-up, bootstrap, authorization/schema/resource-capacity rejection, and quarantine; and
- checkpoint/compaction that preserves every Version, Origin, required text Range lineage, Range behavior, and later
  comment-holder behavior.

Carrier convergence alone cannot pass this gate. History, transport, authorization, restore, and structural integration
must pass together.

## 16. Later feature gates

- **Additional fine-grained payload capabilities:** explicit semantics, Origin granularity, operations, content-local
  addressing if needed, portable representation, and convergence tests. Valid unfamiliar Media Types already use generic
  opaque handling; they do not require a new fine-grained contract.
- **Comments:** text Range-holder state, multi-span presentation, confidence policy, explicit repair, restore, and
  compaction fixtures.
- **AI:** explicit source Version, typed operations, software-agent Origin, separate human acceptance,
  provider/model/version/derivation, and stale proposal behavior.
- **Cross-document lineage:** private fragment versioning, origin-catalog import, source accessibility/privacy, and
  spoof resistance.
- **Signed publication:** local assertion versus authenticated enforcement versus C2PA/equivalent export attestation,
  including tamper/key/revocation tests.
- **Storage/platform replacement:** measured evidence plus the existing engine/repository/portable contract suite for
  OPFS, SQL, or a native shell.

## 17. Traceability rule

Each MVP-contract scenario must link to one or more tests or qualification records before the MVP is declared complete.

When an implementation or specification changes a behavior that affects a recorded preserved decision, update
`PRESERVED_BRANCH_RECONCILIATION.md` and the affected verification cases in the same change.
