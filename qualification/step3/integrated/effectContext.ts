import {
  assertQualificationOrigin,
  type QualificationOrigin,
} from "../payload/carrier.js";

/** Trusted source event first published in its creating command. */
export interface QualificationOriginEvent extends QualificationOrigin {
  /** Stable source agent, independent of the actor importing material. */
  readonly agentId: string;
  /** Descriptive external source reference when available. */
  readonly source?: string;
}

/** Attribution for one qualification-only semantic effect. */
export interface QualificationEffectContext {
  /**
   * Stable, caller-generated effect component, unique for this actor.
   *
   * @remarks
   * The actor/effect pair identifies one replicated semantic effect. Reusing
   * that pair for distinct effects is rejected from its immutable authored
   * envelope before a merge can combine or discard retained evidence.
   */
  readonly effectId: string;
  /** Acting actor identity, distinct from payload material Origin. */
  readonly actorId: string;
  /** Optional source of a copy or restore, not a Range lineage edge. */
  readonly source?: {
    /** Type of derivation that produced this effect. */
    readonly kind: "copy" | "restore";
    /** Stable source effect or retained historical-state token. */
    readonly reference: string;
  };
  /**
   * Opt in to catalog qualification with the first authored material.
   * A new event belongs to this actor/effect pair. Copies and restores
   * refer to their retained source and preserve its existing records.
   */
  readonly newOrigin?: QualificationOriginEvent;
  /** Trusted private fragment with known document Origins but no resolved source Version. */
  readonly catalogPaste?: true;
}

/** Return the canonical qualification-only identity for one actor/effect pair. */
export function qualificationEffectIdentity(
  context: QualificationEffectContext,
): string {
  const { actorId, effectId } = normalizeContext(context);
  return JSON.stringify([actorId, effectId]);
}

/** Serialize validated primitives, without invoking caller JSON hooks. */
export function encodeEffectContext(
  context: QualificationEffectContext,
): string {
  return JSON.stringify(normalizeContext(context));
}

/** Decode a native replicated effect context through the same validation seam. */
export function decodeEffectContext(
  encoded: string,
): QualificationEffectContext {
  return normalizeContext(JSON.parse(encoded));
}

function normalizeContext(value: unknown): QualificationEffectContext {
  if (
    typeof value !== "object" ||
    value === null ||
    !("effectId" in value) ||
    !("actorId" in value)
  )
    throw new TypeError("Replicated qualification effect context is invalid.");
  const { effectId, actorId } = value;
  if (
    typeof effectId !== "string" ||
    effectId.length === 0 ||
    typeof actorId !== "string" ||
    actorId.length === 0
  )
    throw new TypeError("Qualification actor/effect identity is invalid.");
  const source = "source" in value ? value.source : undefined;
  const event = "newOrigin" in value ? value.newOrigin : undefined;
  if ("catalogPaste" in value && value.catalogPaste !== undefined) {
    if (
      value.catalogPaste !== true ||
      source !== undefined ||
      event !== undefined
    )
      throw new TypeError(
        "Catalog paste cannot claim a source or a new event.",
      );
    return { actorId, effectId, catalogPaste: true };
  }
  if (source !== undefined) {
    if (event !== undefined)
      throw new TypeError("Copy or restore cannot create an Origin.");
    if (
      typeof source !== "object" ||
      source === null ||
      !("kind" in source) ||
      !("reference" in source)
    )
      throw new TypeError("Replicated qualification derivation is invalid.");
    const { kind, reference } = source;
    if (
      !(kind === "copy" || kind === "restore") ||
      typeof reference !== "string" ||
      reference.length === 0
    )
      throw new TypeError("Qualification derivation reference is invalid.");
    return { effectId, actorId, source: { kind, reference } };
  }
  if (event === undefined) return { effectId, actorId };
  return { effectId, actorId, newOrigin: originEvent(event, actorId) };
}

function originEvent(
  value: unknown,
  actorId: string,
): QualificationOriginEvent {
  if (
    typeof value !== "object" ||
    value === null ||
    !("id" in value) ||
    !("agentId" in value) ||
    !("kind" in value)
  )
    throw new TypeError("Invalid Origin event.");
  const { id, kind, agentId } = value;
  const source = "source" in value ? value.source : undefined;
  if (
    typeof id !== "string" ||
    !id ||
    typeof agentId !== "string" ||
    !agentId ||
    (kind === "human" && agentId !== actorId) ||
    (source !== undefined && (typeof source !== "string" || !source))
  )
    throw new TypeError("Invalid Origin event identity or source.");
  const origin = { id, kind: kind as QualificationOrigin["kind"] };
  assertQualificationOrigin(origin);
  return { ...origin, agentId, ...(source === undefined ? {} : { source }) };
}
