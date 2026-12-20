# Unit 10 qualification scenarios

The seven scenarios exercise the ordinary-edit candidate at the carrier, recovery and mounted-editor boundaries.
The [experiment plan](PARAGRAPH_DELIVERY_EXPERIMENT.md) defines the expected text, Block identities, Origins,
effects and retained Versions. These qualification commands are opt-in.

## Run the campaign

From the implementation checkout with its pinned dependencies and Playwright Chromium installed, run:

```sh
node scripts/step3-unit10.mjs --message-checkout /path/to/reconstructed-message-checkout
```

Prepare the second checkout with the
[change-message reproduction instructions](evidence/immutable-runs/paragraph-delivery/VERSIONED_CONTINUATION.md#reproduce-the-four-cases).
Use this checkout's paragraph scripts in both layouts. With the option omitted, the trie cases still run and the
change-message cases are marked blocked. Each invocation creates a fresh directory under `step3-evidence/`.
`--out <parent-directory>` changes the parent. Keep the directory for its raw command output, diagnostics,
individual observations and `summary.json`. The suite prints one JSON record per scenario to standard output.

A **pass** requires the specified behavior on the exercised candidate. A **fail** records an observed mismatch.
A **blocked** case names a missing capability or prerequisite. A passing control belongs to the individual case
that exercised it. The process exits 0 for all passes, 2 for an observed failure, and 3 for blocked scenarios
when no failure occurred. An incomplete or inconsistent runner journal takes precedence and exits 1.

## Results on the PR 67 carrier

The carrier base is Coedit `caf8675`. The test run used Node 24.19.0, Automerge 3.4.1 and headless Chromium 156.0.8078.4
on Linux. The measured command supplied the reconstructed message checkout, `--h500` and `--repetitions 2`.
No checkpoint adapter was supplied. A separate directory holds the raw data for each invocation.

| Scenario                                    | Result      | Observation                                                                                                                                                                                                                                                                                             |
| ------------------------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Writable split                           | **Fail**    | All four concurrent splits yielded `"green"` on the right after the first exchange. Alice could never address Bob's `!`. Four serial split controls, four concurrent joins and four serial join controls passed.                                                                                        |
| 2. Linear checkpoint recovery               | **Blocked** | Full replay recovered `Ablue gr?een~` with four exact Versions. An ordinary write from that revision survived reopen. A replay-only control was rejected as checkpoint reuse.                                                                                                                           |
| 3. Old fork before checkpoint               | **Blocked** | Full replay admitted Bob's original offset-7 edit, giving `Ablue gr!een`. It rejected the offset-8 packet, which only made sense at Alice's later Version. Her previously accepted bytes and writable revision survived rejection.                                                                      |
| 4. Incompatible checkpoint and fresh import | **Blocked** | Valid import and malformed input ran through the full-replay reference. A real checkpoint adapter is needed to exercise fallback, typed refusal and atomic publication.                                                                                                                                 |
| 5. Long-history lifecycle                   | **Blocked** | The current trie completed the 500-edit full-replay control under the original 2,048 MiB old-space setting, including reopen, restore, peer exchange and all 523 effects. The 5,000-edit checkpoint case awaits the earlier semantic passes.                                                            |
| 6. Ordinary-edit work                       | **Blocked** | Six fixtures exercised 24 first/following edits. The selected checks found no full snapshot, copy or enumeration of unrelated IDs, or closure traversal of unrelated records in those edits. Eligibility still needs the corrected candidate and a trace of work inside the native WASM implementation. |
| 7. Two mounted editors                      | **Fail**    | On split, both editors admitted Bob's effect but displayed `"blue "` and `"green"`. On join, both displayed `"blue gr!een"` and retired the right Block. All eight measured paced bursts and all four warm-ups passed their semantic checks.                                                            |

An earlier measured 60 ms delayed burst left an extra `x` on both peers. A controlled run reproduced the
mismatch in the browser fixture. Chromium had selected the character at offsets 3 to 2, while ProseMirror's
model still reported a collapsed selection at 3. On receipt the test adapter now preserves the live DOM
selection through the carrier's original source positions. The same input then yielded `blee gr!een` on
both peers. The earlier burst and both controlled observations are retained alongside the final run.

The [compressed run journals](evidence/immutable-runs/unit10-scenarios.jsonl.gz.b64) include source hashes,
the seven dispositions, retained Versions, phase and memory observations, and raw per-key and remote-frame
samples. Decode base64, then decompress gzip to read the JSON Lines records. Each record names its source journal.
The method distinguishes a missing frame from a revision superseded before a frame. At this sample size,
operation-specific p90 and p99 cannot establish typing eligibility.

## Writable split follow-up

The setting 3 candidate starts from the PR 68 baseline. On the first exchange, Alice and Bob each see two live
Blocks. The left contains `blue ` and the right contains `gr!een`. Alice reads the right Block at Version V
and inserts `?` after Bob's original run. The second exchange, duplicate delivery and independent reopen all
preserve `blue ` and `gr!?een`, their original Block identities and each author's Origin. Both final histories
also materialize the common base, both private branches and both first-exchange Versions.

| Native layout                | Alice's actor ID sorts first | Bob's actor ID sorts first |
| ---------------------------- | ---------------------------- | -------------------------- |
| Automerge trie               | Both reopened peers passed   | Both reopened peers passed |
| Writable-open change message | Both reopened peers passed   | Both reopened peers passed |

All four serialized split controls and all eight join cases passed. Concurrent joins still reopened with
`blue gr!?een` on the left and a retired right Block. In mounted Chromium both editors displayed the expected
result after the first exchange for split and join. All eight measured typing bursts passed their text checks.
Scenarios 1 and 7 therefore pass. Scenarios 2–6 remain blocked on checkpoint recovery. Scenario 6 also needs native
work tracing. The [follow-up journals](evidence/immutable-runs/paragraph-delivery/split-routing.jsonl.gz.b64) record
the layout, source hashes, actor order, expected and observed material, committed predecessor, and browser samples.
Decode base64, decompress gzip, then read one named JSON record per line. Repeat the campaign with the command
above and `--repetitions 2`. Linear checkpoint recovery is the next implementation step.

## What the seven scenarios exercise

1. **Writable split.** Run the existing split continuation and versioned join control on the trie and reconstructed
   change-message layouts, with both native actor orders. Check both writable peers before Alice can address
   Bob's `!`, then check duplicate delivery, independent reopen and the retained Versions.
2. **Linear recovery.** Replay all native changes from empty storage and verify each named Version against the
   fixture. Compare a candidate's checkpoint-plus-suffix path with that reference. Require observable reuse of
   the exact validated prefix, its heads and validator version.
3. **Old fork.** Bob authors an insertion before Alice's checkpoint. A paired packet uses an offset valid only
   in Alice's later Version. Check admission at Bob's actual dependencies and preservation of the accepted
   state on rejection.
4. **Incompatible checkpoint and fresh import.** Exercise a different validator version, mismatched native
   heads, and valid and malformed fresh imports. Check publication, retained Versions and the previously
   editable state. Supply a real candidate via `--adapter <module>` to exercise the recovery comparisons.
   The [recovery runner](../../../scripts/step3-unit10-recovery.mjs) documents its test adapter contract.
5. **Long-history lifecycle.** Reuse the 1,024-unit same-gap workload, overlapping peers, capture, restore,
   merge and first and subsequent edits from the existing immutable-run harness. `--h500` also runs the
   500-edit diagnostic. Use `--full-history` for the gated 5,000-edit run under the original heap budget.
   Before scaling, the runner rechecks the bounded recovery cases with the supplied adapter. Recovered writers
   must use the qualification runtime and match the native frontier, layout and Version settings.
6. **Ordinary-edit work.** Vary unrelated state independently of history at the edited gap. Record work at
   writable reopen and peer merge separately from the first and following edits. Report the coverage of the
   binding and native measurements alongside the results.
7. **Mounted Chromium.** Open independent writable carriers and mount both editors. Exchange frozen native
   sync messages through Coedit admission and check the expected paragraphs, Origins, effects and editor text.
   Exercise normal and delayed two-writer correction bursts. Keep open-to-editable, local keydown-to-frame,
   and receipt-to-remote-frame observations separate. Use `--repetitions N` to collect more paced bursts per
   cell. Browser frame callbacks are pre-paint observations.

## Follow-up order

1. Deliver Bob's existing insertion into the new right Block after Alice's split. Use the passing join and
   serialized controls to detect regressions. Rerun the mounted split when headless delivery passes.
2. Add checkpoint recovery on a linear history. Compare each recovered Version with the full-replay control
   and show which validated prefix the candidate reused.
3. Exercise the old fork against its authored dependencies, including atomic rejection of the malformed command.
   Then verify incompatible-checkpoint fallback and fresh import against the same material expectations.
4. Repeat the long lifecycle and ordinary-edit measurements on that candidate. Use the traces to locate
   document-wide work before changing performance-sensitive code.
5. Rerun the mounted open, local feedback and remote visibility measurements on the surviving candidate.
   Investigate remaining browser failures against their own delivery and frame records.
