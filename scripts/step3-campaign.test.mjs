import { test } from "vitest";
import { strict as assert } from "node:assert";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { additionalStages, checkOutput, runStage } from "./step3-campaign.mjs";

function fixture(name, exercise) {
  const dir = mkdtempSync(join(tmpdir(), "step3-"));
  try {
    const stage = additionalStages.find((item) => item.name === name);
    const file = join(dir, stage.output ?? stage.stdout);
    exercise(dir, stage, file);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
test("a failed worker leaves its partial stream and errors intact", () => {
  fixture("mixed-history", (directory, stage, file) => {
    const child = {
      ...stage,
      node: [
        "-e",
        'console.log("partial"); console.error("reason"); process.exitCode=3;',
      ],
    };
    assert.equal(runStage(child, directory, process.env).status, 3);
    assert.throws(() => checkOutput(stage, directory));
    assert.throws(() => runStage(child, directory, process.env), /EEXIST/);
    assert.equal(readFileSync(file, "utf8").trim(), "partial");
    assert.equal(
      readFileSync(join(directory, "mixed-history.stderr.log"), "utf8").trim(),
      "reason",
    );
  });
});
test("a complete lifecycle must account for the intended candidate and checkpoints", () => {
  fixture("lifecycle-yjs", (directory, stage, file) => {
    const result = {
      candidate: "yjs",
      profile: { checkpoints: [20, 100, 200] },
      samples: [{ effects: 20 }, { effects: 100 }, { effects: 200 }],
    };
    const check = () => {
      writeFileSync(file, JSON.stringify(result));
      checkOutput(stage, directory);
    };
    check();
    result.candidate = "automerge";
    assert.throws(check);
    result.candidate = "yjs";
    result.samples.pop();
    assert.throws(check);
  });
});
test("the byte journal needs its expected layout, verified shapes and final marker", () => {
  fixture("command-bytes", (directory, stage, file) => {
    const cases = Array.from({ length: 10 }, (_, i) => ({ name: String(i) }));
    const configuration = {
      cases,
      nativeRecordBytes: "all",
      paragraphRoutingVersion: 3,
    };
    const lines = [
      { kind: "header", configuration },
      ...cases.map((shape) => ({
        kind: "case",
        shape,
        semanticsVerified: true,
      })),
    ];
    const check = () => {
      writeFileSync(file, lines.map((line) => JSON.stringify(line)).join("\n"));
      checkOutput(stage, directory);
    };
    assert.throws(check);
    lines.push({ kind: "complete", complete: true, semanticsVerified: true });
    check();
    configuration.nativeRecordBytes = false;
    assert.throws(check);
    configuration.nativeRecordBytes = "all";
    lines[1].semanticsVerified = false;
    assert.throws(check);
    lines.splice(1, 1);
    assert.throws(check);
  });
});
