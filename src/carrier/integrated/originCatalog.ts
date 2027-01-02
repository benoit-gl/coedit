import type {
  IntegratedDocumentCarrier,
  IntegratedDocumentSnapshot,
} from "./carrier.js";
import type { QualificationOriginEvent } from "./effectContext.js";
import type { QualificationOrigin } from "../payload/carrier.js";

/** A detached document-scoped event with its immutable first-use identity. */
export interface QualificationOriginRecord extends QualificationOriginEvent {
  /** Canonical actor/effect pair of the command that introduced the material. */
  readonly createdBy: string;
}

/**
 * Inspect all retained events, including those absent from the current tip.
 * The returned map belongs to the caller. The catalog is derived from the
 * replicated commands and requires no session state or private carrier access.
 */
export function readOriginCatalog<Position>(
  carrier: IntegratedDocumentCarrier<Position>,
): ReadonlyMap<string, QualificationOriginRecord> {
  const catalog = new Map<string, QualificationOriginRecord>();
  for (const [createdBy, { newOrigin }] of carrier.effects()) {
    if (!newOrigin) continue;
    if (catalog.has(newOrigin.id))
      throw new TypeError("Origin ID already belongs to another event.");
    catalog.set(newOrigin.id, Object.freeze({ ...newOrigin, createdBy }));
  }
  return catalog;
}

/**
 * Resolve only the Origins in one detached projection of a command-byte
 * document. Omit the token to read the current tip. The carrier retains a
 * single immutable meaning for each ID across every version, so historical
 * reads cannot expose a newer Origin for the same material.
 *
 * @throws If the token is unknown or a reference is unresolved or conflicting.
 */
export function projectOrigins<Position>(
  carrier: IntegratedDocumentCarrier<Position>,
  token?: string,
): {
  /** Carrier-neutral material at the requested retained state or tip. */
  readonly snapshot: IntegratedDocumentSnapshot<Position>;
  /** Exactly the records referenced by this material, keyed by Origin ID. */
  readonly origins: ReadonlyMap<string, QualificationOriginRecord>;
} {
  const snapshot =
    token === undefined
      ? carrier.snapshot()
      : carrier.materializeHistoricalState(token);
  const catalog = readOriginCatalog(carrier);
  const origins = new Map<string, QualificationOriginRecord>();
  function resolve(origin: QualificationOrigin): void {
    const record = catalog.get(origin.id);
    if (!record || record.kind !== origin.kind)
      throw new TypeError("Missing or conflicting Origin record.");
    origins.set(origin.id, record);
  }
  for (const payload of snapshot.payloads.values()) {
    if (payload.kind === "opaque") resolve(payload.origin);
    else for (const span of payload.spans) resolve(span.origin);
  }
  return { snapshot, origins };
}
