// This repository lives for one qualification process. Its trusted index in
// the native module holds only the digests of checkpoints issued by cold load.
import * as A from "@automerge/automerge";
import { performance } from "node:perf_hooks";

export const validatorVersion = "unit10-trie-routing3-v1";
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
  publish({
    carrier,
    materialize(heads) {
      const doc = A.load(settled);
      return factory().load(A.save(A.clone(A.view(doc, heads))));
    },
  });
  return { status: "editable", trace, timings };
}
