import { isCanonicalUuidV4 } from "../../domain/index.js";
import {
  decodeEffectContext,
  type QualificationEffectContext,
} from "../integrated/effectContext.js";
import type { IntegratedPayloadChange } from "../integrated/carrier.js";
import {
  decodeImmutableRunPayloadOperationsV1,
  type CanonicalRecordEntry,
} from "./record.js";

/**
 * A new event ID reserves the identity for all retained versions. Null
 * denotes material in the original fixtures without catalog qualification.
 * An absent claim creates no material, or preserves a validated source.
 */
export type OriginClaim = string | null | undefined;

/**
 * Bind a fresh event to all newly authored material in this command.
 * The separate transition and restore validators prove source preservation.
 */
export function originClaim(
  context: QualificationEffectContext,
  payloads: readonly IntegratedPayloadChange[],
  transition: boolean,
): OriginClaim {
  // Catalog-only paste is verified against its authored frontier by the
  // command validator. It never allocates a new ID.
  if (context.catalogPaste) return;
  const event = context.newOrigin;
  if (transition || context.source) {
    if (event) throw new TypeError("A transition cannot create an Origin.");
    return;
  }
  let authored = false;
  for (const operation of payloads) {
    if (
      operation.kind === "delete-text" ||
      (operation.kind === "replace-text" && !operation.text)
    )
      continue;
    authored = true;
    if (
      event &&
      (operation.origin.id !== event.id || operation.origin.kind !== event.kind)
    )
      throw new TypeError("Material does not match its creating Origin event.");
  }
  if (event && !authored)
    throw new TypeError("An Origin event requires new material.");
  return authored ? (event?.id ?? null) : undefined;
}

/**
 * Rebuildable document-wide uniqueness index. The first authored material
 * determines whether this fixture uses the catalog or the older ID-only
 * probes. The two modes cannot mix, including across branches.
 */
export class OriginIndex {
  readonly #ids = new Set<string>();
  #legacy = false;

  /** Validate all retained commands independent of causal enumeration order. */
  public static rebuild(entries: readonly CanonicalRecordEntry[]): OriginIndex {
    const metadata = new Map<string, CanonicalRecordEntry>();
    for (const entry of entries) {
      const kind = entry.record[3];
      if (kind === "context" || kind === "payload-effect-v2")
        metadata.set(entry.ref[0], entry);
    }
    const index = new OriginIndex();
    for (const { record } of entries) {
      const body = record[10];
      if (record[3] !== "manifest" || body.length !== 8 || body[0] !== "apply")
        continue;
      const context = metadata.get(body[2][0])?.record[10][0];
      const evidence = body[4] && metadata.get(body[4][0])?.record[10][2];
      if (
        typeof context !== "string" ||
        (body[4] && typeof evidence !== "string")
      )
        throw new TypeError("Missing command attribution evidence.");
      const claim = originClaim(
        decodeEffectContext(context),
        typeof evidence === "string"
          ? decodeImmutableRunPayloadOperationsV1(evidence).map(
              (row) => row.operation,
            )
          : [],
        body[5].some((row) => row[0] === "transition"),
      );
      index.add(claim);
    }
    return index;
  }

  /** Isolate one writer from the validated checkpoint and all other writers. */
  public copy(): OriginIndex {
    const index = new OriginIndex();
    index.#legacy = this.#legacy;
    for (const id of this.#ids) index.#ids.add(id);
    return index;
  }

  /** Whether a retained event reserves this identity. */
  public has(id: string): boolean {
    return this.#ids.has(id);
  }

  /** Enforce canonical event identities and reject legacy, ID-only fixtures at production ingress. */
  public assertCatalog(): void {
    if (this.#legacy)
      throw new TypeError("New material requires a recorded Origin event.");
    for (const id of this.#ids)
      if (!isCanonicalUuidV4(id))
        throw new TypeError("Expected a canonical Origin UUID.");
  }

  /** Refuse conflicts before any part of the command becomes visible. */
  public check(claim: OriginClaim): void {
    if (claim === undefined) return;
    if (claim === null ? this.#ids.size > 0 : this.#legacy)
      throw new TypeError("Cannot mix catalog and legacy Origin attribution.");
    if (claim !== null && this.#ids.has(claim))
      throw new TypeError("Origin ID already belongs to another event.");
  }

  /** Advance a validated publication, or a disposable packet preview. */
  public add(claim: OriginClaim): void {
    this.check(claim);
    if (claim === null) this.#legacy = true;
    else if (claim !== undefined) this.#ids.add(claim);
  }
}
