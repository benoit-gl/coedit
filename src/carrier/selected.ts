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
  index = OriginIndex.rebuild(entries),
) {
  let deletions: Map<string, Set<string>> | undefined;
  index.assertCatalog();
  if (index.has(documentUuid))
    throw new TypeError("Document identity reused as an Origin.");
  for (const { record } of entries) {
    const body = record[10];
    const entity = body[0] === "genesis" ? body[1] : record[4][1];
    if (typeof entity === "string" && index.has(entity))
      throw new TypeError("Entity identity reused as an Origin.");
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
    for (const output of body[6]) {
      if (output[0] === "placement")
        decodeStructuralPlacement(output[2], positions);
      if (body[0] === "apply" && output[0] === "block-delete") {
        deletions ??= new Map();
        const ids = deletions.get(record[2]) ?? new Set<string>();
        ids.add(output[1]);
        deletions.set(record[2], ids);
      }
    }
  }
  // Every placement or payload mutation emits a Block live token. A delete
  // may compete with a concurrent token, never one in the same command.
  if (deletions)
    for (const { record } of entries)
      if (
        record[3] === "live" &&
        record[4][0] === "block" &&
        record[8] !== null &&
        deletions.get(record[8])?.has(record[4][1])
      )
        throw new TypeError(
          "Cannot update a Block deleted in the same command.",
        );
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
