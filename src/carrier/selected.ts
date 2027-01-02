import { type BlockId } from "../domain/index.js";
import { decodeStructuralPlacement } from "./structuralCarrier.js";
import { type CanonicalRecordEntry } from "./immutableRuns/record.js";
import { OriginIndex } from "./immutableRuns/originIndex.js";
import { YjsCarrier } from "./immutableRuns/runCarrier.js";
import { YjsImmutableRunDocument } from "./immutableRuns/yjsNativeDocument.js";
import { fuguePositionAllocator as positions } from "./structure/fuguePosition.js";

// The comparison suite also admits legacy attribution and alternate position
// codecs. Validate even superseded placements and retired payloads here,
// before installing any checkpoint, staged union or ordinary append.
function validate(
  entries: readonly CanonicalRecordEntry[],
  documentUuid: string,
) {
  OriginIndex.rebuild(entries).assertCatalog();
  for (const { record } of entries) {
    const body = record[10];
    if (
      record[4][1] === documentUuid ||
      (body[0] === "genesis" && body[1] === documentUuid)
    )
      throw new TypeError("Document identity reused as an entity.");
    if (
      record[3] !== "manifest" ||
      body.length !== 8 ||
      (body[0] !== "apply" && body[0] !== "restore")
    )
      continue;
    for (const output of body[6])
      if (output[0] === "placement")
        decodeStructuralPlacement(output[2], positions);
  }
}
function open(store: YjsImmutableRunDocument) {
  return new YjsCarrier(store, positions, { purePositionDecoder: true });
}
/** Fixed production configuration, shared with the mounted feedback workload. */
export const selectedStore = Object.freeze({
  /** Start an independent lineage for the supplied root. */
  create: (root: BlockId) =>
    open(YjsImmutableRunDocument.create(root, validate)),
  /** Cold-validate and reopen with fresh writer identity. */
  load: (bytes: Uint8Array) =>
    open(YjsImmutableRunDocument.load(bytes, validate)),
});
