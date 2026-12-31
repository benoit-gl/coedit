import { localDensePositionAllocator } from "../structure/localDensePosition.js";
import {
  createYjsImmutableRunCarrierFactory,
  createAutomergeImmutableRunCarrierFactory,
} from "./automergeCarrier.js";

/** Creation settings shared with the Unit 10 sustained input fixture. Loads follow the saved layout. */
export const commandByteOptions = {
  /** Opt into pure local position decoding. */
  purePositionDecoder: true,
  /** Address split and join destinations at the authored Version. */
  paragraphRoutingVersion: 3,
  /** Place all non-genesis command partitions in native byte values. */
  nativeRecordBytes: "all",
} as const;

/** Command-byte candidate for common semantic fixtures using local dense placements. */
export const commandByteFactory = createAutomergeImmutableRunCarrierFactory(
  localDensePositionAllocator,
  localDensePositionAllocator,
  commandByteOptions,
);

/** Integrated Yjs byte store for the same semantic cases and position codec. */
export const yjsCommandByteFactory = createYjsImmutableRunCarrierFactory(
  localDensePositionAllocator,
  localDensePositionAllocator,
  commandByteOptions,
);
