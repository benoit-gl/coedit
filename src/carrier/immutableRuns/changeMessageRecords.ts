import { fromBase64, toBase64 } from "lib0/buffer";
import {
  decodeRecordPackV1,
  prepareRecordPacksV1,
  type PreparedRecordPackV1,
} from "./packedRecordStore.js";
/** Encodes the prepared partition in the command's native change message. */
export function encodeChangeMessageV1(
  packs: readonly PreparedRecordPackV1[],
): string {
  return JSON.stringify(packs.map(({ key, bytes }) => [key, toBase64(bytes)]));
}

/** Checks the exact message encoding, pack commitments, and partition. */
export function decodeChangeMessageV1(
  message: string | null,
): readonly PreparedRecordPackV1[] {
  if (message === null) throw new TypeError("Missing change message.");
  const tuples: unknown = JSON.parse(message);
  if (!Array.isArray(tuples)) throw new TypeError("Invalid change message.");
  const packs = tuples.map((tuple: unknown) => {
    if (
      !Array.isArray(tuple) ||
      tuple.length !== 2 ||
      typeof tuple[0] !== "string" ||
      typeof tuple[1] !== "string"
    ) {
      throw new TypeError("Invalid change message pack.");
    }
    return decodeRecordPackV1(tuple[0], fromBase64(tuple[1]));
  });
  const prepared = prepareRecordPacksV1(
    packs.flatMap(({ entries }) => entries),
  );
  if (encodeChangeMessageV1(prepared) !== message)
    throw new TypeError("Noncanonical change message partition.");
  return packs;
}
