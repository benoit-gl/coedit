# Unit 10 experiment plan for concurrent paragraph edits

Start with the smallest known failure. Alice splits or joins paragraphs while Bob, offline, inserts one character
inside the text that moves. Can both writers recover the intended paragraphs, with Bob's edit visible exactly once?
Then compare ways to validate the same commands on reopen and during live delivery. Use the existing
[unit 10 work order](WORK_PLAN.md#execution-order) and [ordinary-edit design](ORDINARY_EDIT_REPRESENTATION_DESIGN.md).

## 1. Deliver an interior edit across a split or join

Use the [archived journal](evidence/immutable-runs/writable-open/raw/followup/probe-paragraph-lineage.jsonl) as the
negative control. The [reproduction instructions](evidence/immutable-runs/writable-open/REPRODUCE.md) identify the
PR 59 base, patches and driver for the measured writable-open prototype. Preserve those inputs and results.
Run each candidate on the same logical commands, starting Alice and Bob from the same saved state with distinct
writer identities. Bob issues one ordinary insertion with human Origin `bob` at the gap between `r` and the first
`e` in `green`. Use his original command, source position and authored Version throughout delivery.

| Alice's operation                                                                                          | Bob's offline operation                               | Passing result on both peers, after exchange and again after reopen                                     |
| ---------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Split the single left paragraph `blue green` immediately before `green`.                                   | Insert `!` at offset 7 in the original left payload.  | Two ordered paragraphs. The left contains `"blue "` including the space. The right contains `"gr!een"`. |
| From the common, already split state, join the left `"blue "` and right `"green"` into the left paragraph. | Insert `!` at offset 2 in the original right payload. | One paragraph. The left contains `"blue gr!een"`. The consumed right payload stays non-live.            |

Run both operations with Alice receiving Bob's branch and Bob receiving Alice's. Repeat with the native actor IDs
swapped while keeping the semantic actors and effect IDs fixed. These eight observations reproduce the shape of the
archive. In all four archived split observations the right reads `green`. In all four joins it is still live with
`gr!een` while the left reads `blue green`. Both replicas agreed in each case.

For each observation, use expected values written from the fixture inputs. Record each check independently.

- **Structure and text.** Inspect the ordered paragraph projection, Block-to-InlineContent ownership, and live
  payloads. Count the paragraphs as well as comparing their exact text with the table. The archive records live
  payloads. Add the structural projection to the candidate observation so an empty extra paragraph is detectable.
  The left and right identities in the table are fixture inputs.
- **Origin and effects.** Every original text unit keeps human Origin `seed`. Only the single `!` has human Origin
  `bob`. The expected effects are `alice/seed`, `alice/split` and `bob/offline-insert`, plus `alice/join` for
  the join case. Compare the exact set. Duplicate delivery must preserve that set and the projected result.
- **Retained Versions.** Capture the common base and each writer's pre-exchange frontier. After exchange and after
  save/reopen, materialize each and compare its paragraph sequence, text, Origins and effect set with its own
  pre-exchange expectation. For example, Bob's split-case branch still has one paragraph containing `blue gr!een`.
  Alice's has two with the unedited `green`. Check the merged frontier separately against the table.

Exercise the candidate's routing across the recorded transition using the original source gap and its authored
dependencies. Resolving an existing Range across that transition is a separate control. Keep the original eight
failures alongside the candidate rows. A missing or doubled edit, revived payload, wrong Origin, extra effect or
changed historical Version fails this stage even if peers converge. Stop and record the smallest failing case
before scaling the workload. The interior gap leaves exact-boundary affinity and general continuing-identity policy
open for their owning decisions.

### Writable continuation at the authored Version

The [first writable experiment](evidence/immutable-runs/paragraph-delivery/WRITABLE_CONTINUATION.md) reproduced
a failure on both devices. Keep its journals as the baseline. Exercise the
[versioned run design](ORDINARY_EDIT_REPRESENTATION_DESIGN.md#writable-insertion-after-a-paragraph-join) with
the same real ordinary-edit entry points. Run the trie and writable-open change-message layouts with each of the
two native actor ID orderings. Keep the four concurrent cases separate from the serialized positive controls.

1. Alice joins the paragraphs while Bob inserts `!` offline in the right paragraph. Freeze both packets.
   For the versioned concurrent case, let Alice capture a private Version before delivery. This preserves
   distinct native histories when settlement is deterministic. Exchange the original frozen packets.
   Both writable snapshots and ordinary text reads must expose one left paragraph, `blue gr!een`.
   Check that the right Block is retired and its InlineContent cannot be edited.
2. Record Alice's exact post-exchange base V and the revision from her ordinary read. Use that read to locate
   the gap after Bob's `!` and insert `?` there. Inspect the saved command for V, the left destination, Bob's
   exact original run and source-end offset 1. Check that Alice's two liveness contributions target the surviving
   Block and InlineContent. Her ordinary readback must already show `blue gr!?een`.
3. Freeze Alice's successor and Bob's independently merged state. Exchange both packets, deliver each again,
   then reopen each device from its own bytes. After each step check both writable documents against the same
   fixture expectation: one placed left paragraph containing `blue gr!?een`, the original Bob Origin on `!`,
   Alice's on `?`, and seed attribution elsewhere. The right Block is non-live with no placement, visible owner
   or payload. Compare the exact five original effect IDs and both run identities.
4. From each final encoding, materialize the common base, each private branch, and both first-exchange frontiers.
   Require their own original text, liveness, Origins and effects. Include a rejection control that changes the
   predecessor to a run visible elsewhere but absent at the specified gap in V. Reject it before publishing
   any change. Keep the existing ordinary delete/edit and independent-liveness controls.

Score a case as passing only when both reopened writers meet every assertion. Record the four outcomes and the
serialized controls separately before advancing to the recovery and mounted-editor experiments.

## 2. Compare recovery with full replay

For a candidate that delivers the edit correctly, compare direct replay from the common seed with recovery from a
previously validated local checkpoint plus its suffix. Use the same native input and frontiers for both paths.
Bind any reusable validation state to the exact native heads and validator version. Use the existing
[recovery contract](../../../docs/BROWSER_PERSISTENCE.md#6-open-and-recovery) and
[portable History verification](../../../docs/PORTABLE_DOCUMENT_FORMAT.md#10-history-verification).

- On a linear history, advance the validated view along each command's dependencies. Compare the admitted effects,
  materialized Versions, text, structure and Origins with full replay. Record native decode, historical view
  construction, Coedit validation, retained bytes and time to first editable state separately.
- Fork Bob before Alice's checkpoint. Deliver his original edit after Alice has advanced. Reconstruct the view at
  Bob's actual dependencies using full replay where needed. Pair a command valid only at its authored base with a
  malformed control that appears valid only against the receiver's later state. Both recovery paths must agree on
  admission or rejection and on the resulting material. A rejected command must leave the active state intact.
- Exercise an incompatible checkpoint and a fresh import. Record the applicable replay or typed recovery outcome
  and confirm that partial state never becomes visible. Keep checkpoint bytes, replay work and retained history in
  the comparison. Checkpoint cadence and portable encoding remain open.

Use a bounded history to establish equivalence before repeating the archived 500- and 5,000-edit lifecycle cases.
Retain the same heap and peer lifetimes for comparable runs. Separate first and following ordinary edits after
reopen or merge. Trace publication and validation with unrelated state varied independently of target history.
Separate one-time local writer registration under the
[writer experiment](ORDINARY_EDIT_REPRESENTATION_DESIGN.md#writer-registration-and-delivery).
Use these diagnostics to select input cases for the
[local feedback criterion](../../../docs/MVP_VERIFICATION_PLAN.md#66-performance-qualification).
Keep work counts separate from the assessment of uninterrupted input.
Preserve the flat-map, trie and fresh-actor counterexamples when reporting which paths were exercised.

## 3. Measure delivery between two mounted editors

Mount both writers in Chromium. Deliver the other writer's change through native sync and Coedit admission while
local typing continues. Use the interior split/join expectations for the structural cases. For paced bursts, record
the local and remote input sequences and derive the expected combined text and Origins before scoring frames.
Reuse the [paced typing method](../../../docs/MVP_VERIFICATION_PLAN.md#paced-typing-and-correction), including
normal and delayed downstream delivery. Capture three distinct intervals on aligned clocks.

| Interval                       | Start                                              | End                                                                                 |
| ------------------------------ | -------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Open to first editable frame   | Request to open the saved state                    | First observed frame showing the recovered editor with input enabled                |
| Local feedback during delivery | Local keydown                                      | First observed frame containing that edit's revision                                |
| Remote visibility              | Receipt of the peer update at the receiving editor | First observed frame containing the intended remote edit in its surviving paragraph |

Correlate receipt, admission, publication, DOM update and frame with the command or revision. Count absent and
coalesced observations, input backlog and drain time. A frame callback is a pre-paint proxy. Compare raw samples
and percentile bounds using the existing experimental typing targets only for their defined interval.

Measure Bob's single incoming insertion at Alice and the return packet with Alice's seven edits at
Bob separately. Confirm that both use live projection and that all seven effects appear together.
Check the same final text and attribution in both mounted editors and after independent reopen.
Record whether input overlaps receipt on each side. Compare the return trip at 1,024 prior edits
with the [single-command implementation](UNIT10_SCENARIOS.md#live-projection-results). Keep the
burst length as an experimental fixture, independent of any product admission limit.

### Sustained input

Exercise the all-command byte layout with consecutive nine-key correction sequences. Keep a single editor,
a fixed schedule and the same writer throughout each burst. Compare local input alone with repeated incoming
single edits on an independently edited peer. Include ordinary and delayed downstream work, earlier edits at
the target and unrelated Blocks. Verify the edit, selection direction and caret at each step. Observe every
available matching frame. Check the final text, Origins and effects in the live editor and after replay.

Use the same experimental cadences and targets. Record all deadlines, driver issuance, keydowns, publications,
frame observations, missing revisions, persistence and receipt. Keep first keys separate in the raw record.
Inspect queues and drain independently of keydown-to-frame latency. Preserve incomplete cells and examine
misses before classifying any path. A short or incomplete run can expose a counterexample.

## Evidence and disposition

Record candidate and baseline revisions, patch or build identity, dependency and browser versions, machine and
heap settings, fixture bytes or hashes, actor order, delivery direction and exact commands. Preserve per-case
expected and observed values, raw timings and traces, including incomplete runs. Report semantic failures,
resource failures and inconclusive measurements separately. Advance to the next stage when the preceding
semantic checks pass. If a material representation or paragraph policy choice is needed, return it to planning.
The [scaffolding plan](../../../SCAFFOLDING_PLAN.md) owns unit 10 closure, the unit 11 comparison and Gate B.

The [seven-scenario qualification run](UNIT10_SCENARIOS.md) gives the runnable tests, controls, recorded
outcomes and prerequisites for follow-up work.
