# Reproduce the writable-open experiments

Use a shell with Git and Python 3. The original machine ran Node 24.19.0, pnpm 11.24.0, Automerge 3.4.1 and
Playwright 1.64.0 with Chromium 156.0.8078.4. The RSS supervisor uses Linux `/proc` and `wait4`.
Start at the root of a checkout containing this evidence. Keep the variables below in the same shell.

## Recover the measured code and original observations

```sh
repo=$(git rev-parse --show-toplevel)
archive="$repo/qualification/step3/comparison/evidence/immutable-runs/writable-open"
base=1e4064bd9e59cb107602f4deadcc91da817e5425
run=$(mktemp -d)
git -C "$repo" worktree add --detach "$run/checkout" "$base"
cd "$run/checkout"
git apply --check "$archive/prototype.patch" "$archive/qualification.patch" "$archive/followup.patch"
git apply "$archive/prototype.patch" "$archive/qualification.patch" "$archive/followup.patch"
npm run bootstrap
python3 "$archive/verify.py.txt" --checkout "$PWD" --extract-to "$run/original"
mkdir "$run/fresh"
out="$run/fresh"
```

The prototype patch contains the three integrated carrier modifications. The qualification patch contains both
candidate harnesses, the optional bucket variant and the editor fixtures used for the original observations.
The follow-up patch adds the three portable probe drivers. It replaces execution-workspace imports and output paths
and formats the drivers. Their [original source bytes](raw/followup/) are archived with the observations.
All patches apply to the same base and touch disjoint files. Every source named by the two original lifecycle
headers is checked against the patched tree. Additional drivers were added after the original long run.

The [manifest](manifest.json) identifies each extracted file by its original name, length and SHA-256. Larger journals,
profiles and native fixture bytes use gzip plus base64. The verifier also compares the bindings in the installed
Automerge package to the copy retained with the experiment, including WASM. The build lockfile and unchanged
lifecycle harness are covered by the original source lists. The original journals retain their execution paths.
New native actor and record IDs, scheduling, timings and encoded sizes can differ on rerun.

The archived samples support independent recomputation of the summaries.

```sh
python3 "$run/original/summarize.py" "$run/original"
cmp "$run/original/summary.json" "$archive/raw/summary.json.txt"
python3 "$run/original/profile-summary.py" "$run/original"
python3 "$archive/frame-ranks.py.txt" "$run/original/replay/browser-paced/bursts.jsonl" > "$run/replay-ranks.json"
cmp "$run/replay-ranks.json" "$run/original/replay/frame-ranks.json"
python3 "$archive/check-followup.py.txt" "$run/original/followup/probe-paragraph-lineage.jsonl" \
  "$run/original/followup/probe-checkpoint-sizes.json" "$run/original/followup/probe-checkpoint-peer.json"
```

Equal-weight entries in the cold profile can appear in a different order. See the
[original profile ranking](raw/cold-profile-summary.json.txt).

## Matched carriers, lifecycle and browser

```sh
node scripts/pair-experiment.mjs "$out/paired-full" 4 32 128
node scripts/writer-cases.mjs "$out/paired-full" "$out/writer-cases.json"
node scripts/bucket-control.mjs "$out/bucket.jsonl"
node scripts/paired-native-trace.mjs "$out/paired-full" "$out/integrated-trace"
```

Use `"$run/original/paired-full"` as the input to the writer or trace runner to reuse the archived physical baselines.
The paired runner generates both physical encodings from each shared logical input. It checks the independent oracle
after reopen. The trace runner separately checks the native registration and first ordinary edit intervals.

The following runs the byte-identical lifecycle harness and retains its exit status, wall time and child RSS for each
case. The one substitution gives the original supervisor a fresh output directory. The harness itself has SHA-256
`8b08b84072571782ff976c44e06bcbd57b376b6b6bfa004d9904b306ad96f24d`.

```sh
python3 - "$run/original/lifecycle-monitor.py" "$run/monitor.py" "$out" <<'PY'
import sys
from pathlib import Path
source, target, out = sys.argv[1:]
code = Path(source).read_text().replace('Path("/workspace/work/runs")', "Path(" + repr(out) + ")")
Path(target).write_text(code)
PY
python3 "$run/monitor.py"
node scripts/pace-experiment.mjs "$out/browser-paced"
node --max-old-space-size=2048 scripts/profile-message-open.mjs 1250 "$out/cold-H1250.json"
python3 "$run/original/summarize.py" "$out"
python3 "$run/original/profile-summary.py" "$out"
```

Expect a terminal `complete` record with `semanticsVerified` and process exit zero for H500 and H5000.
The paced runner must verify all four warm-ups and twenty scored bursts. The summary retains missing frame ranks as
bounds. Use a fresh output directory for every repetition. If Chromium is already installed in a nondefault location,
export its `PLAYWRIGHT_BROWSERS_PATH` before running browser commands.

## Split/join and checkpoint probes

```sh
node scripts/probe-paragraph-lineage.mjs > "$out/lineage.jsonl"
node scripts/probe-checkpoint-sizes.mjs "$out/checkpoint-sizes.json"
node scripts/probe-checkpoint-peer.mjs "$out/checkpoint-peer.json"
python3 "$archive/check-followup.py.txt" "$out/lineage.jsonl" "$out/checkpoint-sizes.json" "$out/checkpoint-peer.json"
```

The checker confirms the recorded **failure** against the intended paragraph outcome, in both delivery directions
and actor orderings. It also checks all 50 checkpoint samples, the three native recovery paths and peer convergence.
A changed failure signature deserves inspection. These checks are specific to the archived prototype.

## Focused compatibility checks

Under the patched factory the first command produces the four expected physical-assumption failures described in the
[report](REPORT.md#paced-chromium). Run the remaining commands independently.

```sh
suite=qualification/step3/immutableRuns
node_modules/.bin/vitest run --maxWorkers=1 "$suite/automergeCarrier.test.ts" "$suite/differential.test.ts" \
  "$suite/rangeTransition.test.ts" "$suite/changeMessageRecords.test.ts"
node scripts/check-message-compat.mjs
npm run test:browser -- "$suite/incrementalEditor.browser.test.ts"
```

## Earlier isolated controls

The [preflight archive](raw/preflight/) preserves the exact original scripts for the preliminary registration and
native text/Origin controls. Run them in a second, unpatched PR 59 checkout with the same dependencies.
The registration driver below redirects the original scratch path to the extracted PR 59 fixtures.

```sh
git -C "$repo" worktree add --detach "$run/preflight" "$base"
cd "$run/preflight"
npm run bootstrap
cp "$run/original/preflight/attributed-native-control.mjs" .
python3 - "$run/original/preflight/actor-preflight.mjs" "$run/original/preflight" <<'PY'
from pathlib import Path
import json, sys
source, data = sys.argv[1:]
code = Path(source).read_text().replace('"/workspace/work"', json.dumps(data))
Path("actor-preflight.mjs").write_text(code)
PY
node actor-preflight.mjs > "$out/actor-preflight.jsonl"
node --max-old-space-size=2048 attributed-native-control.mjs > "$out/attributed-native.log"
```

The [original blocking trace](raw/preflight/blocking.jsonl) covers 4, 32 and 128 unrelated prior commands.
The standalone native-text [reproduction log](raw/preflight/attributed-native-replay.log) was captured while assembling
this archive. It verified 5,000 messages and eight historical views and saved 26,918 bytes. The two native branches
retained the expected Origins after merge. The integrated comparison additionally exercises ownership, liveness,
command metadata and the editor carrier API.

From the unpatched preflight checkout, reproduce both actor controls on the exact saved fixtures. The original
existing-actor run built these fixtures and the fresh-actor run reused them. Compare the six resulting native saves
byte for byte with the archived outputs.

```sh
for mode in existing fresh-before; do
  node scripts/step3-native-publication.mjs --layout change-message --dimension unrelated-packs \
    --mode calls --sizes 4,32,128 --actor "$mode" --fixtures "$run/original/preflight/u-existing" --out "$out/$mode"
  for n in 4 32 128; do
    cmp "$out/$mode/$n-after.am" "$run/original/preflight/$mode/$n-after.am"
  done
done
```

## Zero-history lifecycle control

Reconstruct the earlier source state in its own checkout. Compare all 103 recorded source hashes, the harness hash,
case configuration and terminal semantic result to the archived H0 run.

```sh
git -C "$repo" worktree add --detach "$run/h0" "$base"
cd "$run/h0"
git apply --include=qualification/step3/immutableRuns/nativeDocument.ts "$archive/prototype.patch"
npm run bootstrap
node --max-old-space-size=2048 scripts/step3-immutable-runs.mjs --case baseline --out "$out/H0.jsonl"
python3 - "$run/original/preflight/message-baseline.jsonl" "$out/H0.jsonl" <<'PY'
import json, sys
from pathlib import Path
old, new = ([json.loads(line) for line in Path(p).read_text().splitlines()] for p in sys.argv[1:])
assert old[0]["sourceManifest"] == new[0]["sourceManifest"]
assert old[0]["harness"]["sha256"] == new[0]["harness"]["sha256"]
assert old[0]["configuration"] == new[0]["configuration"]
assert old[-1] == new[-1] == {"kind": "complete", "complete": True, "semanticsVerified": True}
PY
```

## Inspect the independent replay

The extracted `replay/paired-full` contains both physical encodings for each fixture and the second 96-row journal.
The shared logical tapes are under `paired-full`. The archive verifier checks each row's input hash, baseline byte
count and reopened material hash across both runs. It also checks both trace matrices and the prepared-edit controls.
To rerun the writer and trace cases against the replay's exact native baselines, use the fully patched checkout.

```sh
cd "$run/checkout"
replay="$run/original/replay"
node scripts/writer-cases.mjs "$replay/paired-full" "$out/replay-writers.json"
cmp "$out/replay-writers.json" "$replay/writer-cases.json"
node scripts/paired-native-trace.mjs "$replay/paired-full" "$out/replay-trace"
python3 "$run/original/profile-summary.py" "$replay"
python3 "$archive/check-followup.py.txt" "$run/original/followup/probe-paragraph-lineage.jsonl" \
  "$replay/followup/probe-checkpoint-sizes.json" "$replay/followup/probe-checkpoint-peer.json"
```

The profile summary is written to `$replay/cold-profile-summary.json`. The replay's bucket, split/join and preliminary
registration journals matched the archived originals byte for byte. Use those originals for either run.
