// This repository lives for one qualification process. Its trusted index in
// the native module holds only the digests of checkpoints issued by cold load.
import * as A from "@automerge/automerge";
import { performance } from "node:perf_hooks";

export const validatorVersion = "unit10-deferred-routing3-v2";
const repository = {};

export function checkpoint({ nativeBytes, Native }) {
  return Native.checkpoint(nativeBytes, repository, validatorVersion);
}

export function recover({
  nativeBytes,
  checkpoint,
  source,
  openActor,
  factory,
  publish,
}) {
  const trace = { reused: [], validated: [], reconstructed: [], generated: [] };
  const timings = { nativeDecodeMs: 0, historicalViewMs: 0 };
  const start = performance.now();
  const input = new Uint8Array(nativeBytes);
  let carrier, settled;
  try {
    carrier = factory(openActor).load(input, {
      repository,
      validatorVersion,
      checkpoint: source === "local" ? checkpoint : undefined,
      trace,
      timings,
    });
    settled = trace.generated.length ? carrier.encode() : input;
  } catch (error) {
    return {
      status: "recovery-error",
      code: "invalid-recovery",
      detail: error.message,
      trace,
      timings,
    };
  } finally {
    timings.coeditValidationMs = Math.max(
      0,
      performance.now() -
        start -
        timings.nativeDecodeMs -
        timings.historicalViewMs,
    );
  }
  // Keep historical materialization independent of subsequent writes to the
  // published carrier, including edits made from the publication callback.
  const joined = trace.generated.map(({ deps }) => [...deps].sort());
  publish({
    carrier,
    materialize(heads) {
      const doc = A.load(settled);
      const requested = [...heads].sort();
      const historical = A.clone(A.view(doc, requested));
      const actual = A.getHeads(historical).sort();
      // A.view accepts lists containing duplicate or dominated heads.
      // Only a maximal frontier can be returned as an exact Version.
      if (
        !requested.length ||
        requested.length !== actual.length ||
        requested.some((hash, i) => hash !== actual[i])
      )
        throw new TypeError("Version requires an exact native frontier.");
      const bytes = A.save(historical);
      // Writable admission can settle wider frontiers. Keep that projection
      // private so encoding a Version never substitutes a synthetic join.
      const original = joined.some(
        (deps) =>
          deps.length === requested.length &&
          deps.every((h, i) => h === requested[i]),
      );
      const view = factory().load(original ? settled : bytes);
      return Object.freeze({
        encode: () => bytes.slice(),
        snapshot: () => view.snapshot(),
        effects: () => view.effects(),
        readOrdinaryTextRange: (...args) => view.readOrdinaryTextRange(...args),
        materializeHistoricalState: (...args) =>
          view.materializeHistoricalState(...args),
      });
    },
  });
  return { status: "editable", trace, timings };
}
