import assert from "node:assert/strict";
import * as A from "@automerge/automerge";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

export const sha256 = (bytes) =>
  createHash("sha256").update(bytes).digest("hex");

// Identical source can exercise multiple native layouts. Never reuse a
// successful prerequisite from another layout to launch the long workers.
export function qualificationCandidateSha256(manifest, layout) {
  return sha256(
    JSON.stringify({
      layout,
      sources: manifest.sources.filter(
        ({ path }) => !path.startsWith("scripts/"),
      ),
      automergeVersion: manifest.automergeVersion,
      nativeJavaScript: manifest.nativeJavaScript,
      nativeWasm: manifest.nativeWasm,
    }),
  );
}

// Bind the writer and native implementation to the modules that authored the fixture.
// Supply this factory to an adapter so it can use the identical Vite module instances.
export function bindQualificationCandidate(
  seed,
  factory,
  expectedLayout = "step3-immutable-runs-deferred-pair-v1",
) {
  const native = Reflect.get(seed, "native");
  const protocol = Reflect.get(seed, "activation").protocol;
  const genesis = protocol.genesisRoot;
  const settings = Reflect.get(seed, "entries").get(JSON.stringify(genesis))
    .record[10][2];
  assert.equal(native.layout, expectedLayout);
  assert.equal(settings[0], "settings");
  assert.equal(settings[1], 3, "fixture lacks split-aware versioned genesis");
  return {
    factory,
    Native: native.constructor,
    verify(carrier, expectedHeads, actor) {
      assert.equal(
        Object.getPrototypeOf(carrier),
        Object.getPrototypeOf(seed),
        "recovery published a different carrier implementation",
      );
      const loaded = Reflect.get(carrier, "native");
      assert.equal(
        Object.getPrototypeOf(loaded),
        Object.getPrototypeOf(native),
        "recovery published a different native implementation",
      );
      assert.equal(loaded.layout, native.layout, "recovered native layout");
      const admitted = Reflect.get(carrier, "activation").protocol;
      assert.equal(
        Object.getPrototypeOf(admitted),
        Object.getPrototypeOf(protocol),
        "recovered validator implementation",
      );
      assert.deepEqual(admitted.genesisRoot, genesis, "recovered genesis Ref");
      assert.deepEqual(
        Reflect.get(carrier, "entries").get(JSON.stringify(genesis))
          .record[10][2],
        settings,
        "recovered genesis settings",
      );
      const actualHeads = [...A.getHeads(loaded.document)].sort();
      assert.deepEqual(
        actualHeads,
        [...expectedHeads].sort(),
        "recovered native frontier",
      );
      if (actor !== undefined)
        assert.equal(
          A.getActorId(loaded.document),
          actor,
          "recovered writer identity",
        );
      return { nativeLayout: loaded.layout, genesis, settings, actualHeads };
    },
  };
}

// Use the same candidate adapter as the bounded replay-equivalence tests. A
// full replay silently substituted for checkpoint reuse does not meet this case.
export async function recoveryAt(path) {
  const file = resolve(path);
  const adapterSha256 = sha256(readFileSync(file));
  const adapter = await import(pathToFileURL(file));
  const { validatorVersion } = adapter;
  assert.equal(typeof validatorVersion, "string");
  assert.ok(validatorVersion.length > 0);
  return {
    adapterSha256,
    validatorVersion,
    async checkpoint(carrier, binding) {
      const nativeBytes = carrier.encode();
      const heads = Reflect.get(carrier, "native").heads();
      const bytes = await adapter.checkpoint({
        nativeBytes,
        validatorVersion,
        factory: binding.factory,
        Native: binding.Native,
      });
      assert.ok(bytes instanceof Uint8Array && bytes.length > 0);
      return { bytes, heads, validatorVersion };
    },
    suffix(carrier, checkpoint) {
      const doc = Reflect.get(carrier, "native").document;
      return {
        heads: A.getHeads(doc),
        changes: A.getChangesMetaSince(doc, checkpoint.heads).map(
          ({ hash, deps }) => ({ hash, deps }),
        ),
      };
    },
    async open(nativeBytes, checkpoint, suffix, binding, openActor, report) {
      let carrier;
      let publications = 0;
      const result = await adapter.recover({
        nativeBytes,
        checkpoint,
        validatorVersion,
        source: "local",
        openActor,
        factory: binding.factory,
        Native: binding.Native,
        publish(state) {
          publications++;
          carrier = state.carrier;
        },
      });
      assert.equal(result.status, "editable");
      assert.equal(publications, 1);
      assert.ok(carrier);
      const verified = binding.verify(carrier, suffix.heads, openActor);
      assert.ok(
        result.trace.reused.some(
          (entry) =>
            entry.validatorVersion === validatorVersion &&
            JSON.stringify([...entry.heads].sort()) ===
              JSON.stringify([...checkpoint.heads].sort()),
        ),
        "recovery did not reuse the supplied checkpoint at its exact heads",
      );
      assert.ok(
        result.trace.validated.length > 0,
        "recovery validated no suffix",
      );
      assert.deepEqual(
        result.trace.validated.map(({ hash, deps }) => ({ hash, deps })),
        suffix.changes,
        "linear recovery must validate exactly the suffix with its actual dependencies",
      );
      report({
        adapterSha256,
        validatorVersion,
        checkpointHeads: checkpoint.heads,
        ...verified,
        checkpointBytes: checkpoint.bytes.length,
        nativeBytes: nativeBytes.length,
        nativeSha256: sha256(nativeBytes),
        validated: result.trace.validated.length,
        timings: result.timings,
      });
      return carrier;
    },
  };
}
