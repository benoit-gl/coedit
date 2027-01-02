import {
  parseBlockId,
  parseInlineContentId,
  type BlockId,
  type InlineContentId,
} from "../../domain/index.js";
import type { QualificationOriginKind } from "../payload/carrier.js";
import type {
  ImmutableRunNativeDescriptorV1,
  ImmutableRunNativeViewV1,
  PreparedImmutableRunCommandV1,
} from "./commands.js";
import type { CanonicalRecordEntry, RecordRef } from "./record.js";
import { OriginIndex, type OriginClaim } from "./originIndex.js";

/** Derived identity, liveness and descriptor caches common to both immutable-run stores. */
export class WarmNativeView implements ImmutableRunNativeViewV1 {
  /** Exact selected semantic root. */
  public root: RecordRef;
  /** Document root identity. */
  public rootBlockId: BlockId;
  /** All observed Block identities. */
  public readonly blockIds = new Set<string>();
  /** All observed InlineContent identities. */
  public readonly inlineIds = new Set<string>();
  readonly #liveBlocks = new Set<string>();
  readonly #liveInline = new Set<string>();
  readonly #owners = new Map<string, BlockId>();
  readonly #descriptors = new Map<string, ImmutableRunNativeDescriptorV1>();
  readonly #tokens = new Map<string, RecordRef[]>();
  readonly #effects = new Map<string, RecordRef>();
  #origins = new OriginIndex();

  public constructor(
    cold: ImmutableRunNativeViewV1,
    entries: readonly CanonicalRecordEntry[],
    origins?: OriginIndex,
  ) {
    this.root = cold.root;
    this.rootBlockId = cold.rootBlockId;
    this.reset(cold, entries, origins);
  }

  /** Replace derived facts from a verified cold projection. */
  public reset(
    cold: ImmutableRunNativeViewV1,
    entries: readonly CanonicalRecordEntry[],
    origins = OriginIndex.rebuild(entries),
  ): void {
    this.root = cold.root;
    this.rootBlockId = cold.rootBlockId;
    this.blockIds.clear();
    this.inlineIds.clear();
    this.#liveBlocks.clear();
    this.#liveInline.clear();
    this.#owners.clear();
    this.#descriptors.clear();
    this.#tokens.clear();
    this.#effects.clear();
    this.#origins = origins;
    this.blockIds.add(cold.rootBlockId);
    this.#liveBlocks.add(cold.rootBlockId);
    for (const entry of entries) this.consumeRecord(entry);
    // Cold entry enumeration is canonical rather than causal. Replace the
    // temporary token lists with the provider's exact root projection.
    this.#tokens.clear();
    for (const id of this.blockIds) {
      const references = cold.liveTokens("block", parseBlockId(id));
      if (references.length > 0)
        this.#tokens.set(`block:${id}`, [...references]);
    }
    for (const id of this.inlineIds) {
      const references = cold.liveTokens("inline", parseInlineContentId(id));
      if (references.length > 0)
        this.#tokens.set(`inline:${id}`, [...references]);
    }
    for (const id of this.inlineIds) {
      const inlineId = parseInlineContentId(id);
      const owner = cold.ownerOf(inlineId);
      const descriptor = cold.descriptorOf(inlineId);
      if (owner !== undefined) this.#owners.set(id, owner);
      if (descriptor !== undefined) this.#descriptors.set(id, descriptor);
    }
    for (const id of this.blockIds)
      if (cold.isBlockLive(parseBlockId(id))) this.#liveBlocks.add(id);
    for (const id of this.inlineIds)
      if (cold.isInlineLive(parseInlineContentId(id))) this.#liveInline.add(id);
  }

  /** Whether this Block identity was ever allocated. */
  public hasBlockIdentity(id: string): boolean {
    return this.blockIds.has(id);
  }
  /** Enumerate retained Block identities. */
  public blockIdentities(): readonly BlockId[] {
    return Object.freeze([...this.blockIds].map(parseBlockId));
  }
  /** Whether this Block is live. */
  public isBlockLive(id: BlockId): boolean {
    return this.#liveBlocks.has(id);
  }
  /** Whether this InlineContent identity was ever allocated. */
  public hasInlineIdentity(id: string): boolean {
    return this.inlineIds.has(id);
  }
  /** Enumerate retained InlineContent identities. */
  public inlineIdentities(): readonly InlineContentId[] {
    return Object.freeze([...this.inlineIds].map(parseInlineContentId));
  }
  /** Whether this InlineContent is live. */
  public isInlineLive(id: InlineContentId): boolean {
    return this.#liveInline.has(id);
  }
  /** Look up an immutable owner. */
  public ownerOf(id: InlineContentId): BlockId | undefined {
    return this.#owners.get(id);
  }
  /** Read the selected generation or opaque descriptor. */
  public descriptorOf(
    id: InlineContentId,
  ): ImmutableRunNativeDescriptorV1 | undefined {
    return this.#descriptors.get(id);
  }
  /** Return live witnesses for an observed removal. */
  public liveTokens(
    kind: "block" | "inline",
    id: BlockId | InlineContentId,
  ): readonly RecordRef[] {
    return this.#tokens.get(`${kind}:${id}`) ?? [];
  }
  /** Find an authored command by attributed effect. */
  public effectRoot(actorId: string, effectId: string): RecordRef | undefined {
    return this.#effects.get(JSON.stringify([actorId, effectId]));
  }

  /** Whether an Origin already reserves a proposed entity identity. */
  public hasOrigin(id: string): boolean {
    return this.#origins.has(id);
  }

  /** Check a proposed reservation without modifying the committed index. */
  public checkOrigin(claim: OriginClaim): void {
    if (
      typeof claim === "string" &&
      (this.blockIds.has(claim) || this.inlineIds.has(claim))
    )
      throw new TypeError("Entity identity reused as an Origin.");
    this.#origins.check(claim);
  }

  /** Advance the derived facts of a verified publication. */
  public adopt(command: PreparedImmutableRunCommandV1): void {
    this.#origins.add(command.originClaim);
    const affected = new Set<string>();
    for (const entry of command.entries) {
      this.consumeRecord(entry);
      if (entry.record[3] === "live" || entry.record[3] === "retire")
        affected.add(`${entry.record[4][0]}:${entry.record[4][1]}`);
    }
    for (const output of command.nativeDelta.structural) {
      if (output[0] === "placement") {
        this.blockIds.add(output[1]);
      } else if (output[0] === "inline-create") {
        this.inlineIds.add(output[1]);
        this.#owners.set(output[1], parseBlockId(output[2]));
      }
    }
    for (const key of affected) {
      const separator = key.indexOf(":");
      const kind = key.slice(0, separator);
      const id = key.slice(separator + 1);
      const live = (this.#tokens.get(key)?.length ?? 0) > 0;
      if (kind === "block") {
        if (live || id === this.rootBlockId) this.#liveBlocks.add(id);
        else this.#liveBlocks.delete(id);
      } else if (live) this.#liveInline.add(id);
      else this.#liveInline.delete(id);
    }
    const effect = command.manifest.record[7];
    if (effect === null) throw new TypeError("Command effect is missing.");
    const effectIdentity = JSON.stringify(effect);
    const manifestBody = command.manifest.record[10];
    const replacementEffectId =
      Array.isArray(manifestBody) && manifestBody[0] === "restore"
        ? undefined
        : effectIdentity;
    for (const output of command.nativeDelta.descriptors) {
      const descriptor: ImmutableRunNativeDescriptorV1 =
        output[0] === "text"
          ? Object.freeze({
              kind: "text",
              mediaType: output[2],
              generation: output[3],
              replacementEffectId,
            })
          : Object.freeze({
              kind: "opaque",
              mediaType: output[2],
              bytes: output[3],
              origin: Object.freeze({ kind: output[4][0], id: output[4][1] }),
              replacementEffectId,
            });
      this.#descriptors.set(output[1], descriptor);
    }
    this.#effects.set(effectIdentity, command.manifest.ref);
    this.root = command.manifest.ref;
  }

  private consumeRecord(entry: CanonicalRecordEntry): void {
    const record = entry.record;
    if (record[4][0] === "block") this.blockIds.add(record[4][1]);
    if (record[4][0] === "inline") this.inlineIds.add(record[4][1]);
    if (record[3] === "live") {
      const key = `${record[4][0]}:${record[4][1]}`;
      const refs = this.#tokens.get(key);
      if (refs === undefined) this.#tokens.set(key, [entry.ref]);
      else refs.push(entry.ref);
    } else if (record[3] === "retire" && Array.isArray(record[10][0])) {
      const retired = new Set(record[10][0].map(encodeRefValue));
      const key = `${record[4][0]}:${record[4][1]}`;
      const refs = this.#tokens.get(key);
      if (refs !== undefined)
        this.#tokens.set(
          key,
          refs.filter((reference) => !retired.has(encodeRefValue(reference))),
        );
    } else if (record[3] === "manifest" && record[7] !== null)
      this.#effects.set(JSON.stringify(record[7]), entry.ref);
  }
}

/** Check the Origin discriminator when projecting a source span. */
export function qualificationKind(value: string): QualificationOriginKind {
  if (
    value !== "human" &&
    value !== "imported" &&
    value !== "automation" &&
    value !== "ai" &&
    value !== "unknown"
  )
    throw new TypeError("Immutable-run Origin kind is invalid.");
  return value;
}

/** Canonical lookup key for a record reference. */
export function encodeRefValue(value: unknown): string {
  if (!Array.isArray(value) || value.length !== 2)
    throw new TypeError("Record Ref is invalid.");
  return JSON.stringify(value);
}
