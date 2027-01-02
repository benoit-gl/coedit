import {
  parseDocumentId,
  type AttributedSpan,
  type BlockId,
  type DocumentId,
  type InlineContentId,
  type InlinePayload,
  type PayloadOrigin,
} from "../domain/index.js";
import { selectedStore } from "./selected.js";
import {
  type IntegratedInlineContentCreation,
  type IntegratedPayloadChange,
  type IntegratedTextReplacement,
  type IntegratedTextInsertion,
  type IntegratedTextDeletion,
} from "./integrated/carrier.js";
import type { QualificationEffectContext } from "./integrated/effectContext.js";
import {
  readOriginCatalog,
  type QualificationOriginRecord,
} from "./integrated/originCatalog.js";
import {
  type BlockChange,
  planBlocks,
  projectBlocks,
} from "./placementPlan.js";
import { decodeMedia, encodeMedia, type RawMedia } from "./payload/media.js";
import {
  copyReference,
  readCopyReference,
} from "./immutableRuns/inferredCopy.js";
import {
  decodePrivateClipboard,
  encodePrivateClipboard,
  type PrivateClipboardLimits,
  type EncodedPrivateClipboard,
} from "./editor/clipboard.js";
import { sliceAttributedText } from "./editor/semanticText.js";

/** Trusted per-request attribution and staging allowance supplied by the host engine. */
export interface RequestContext {
  /** Identity of the acting contributor. */
  readonly actorId: string;
  /** Unique within this actor's retained history. */
  readonly effectId: string;
  /** Finite incoming-material allowance in bytes, independent of document size. */
  readonly availableBytes: number;
}

/** Native editing and raw replacement never accept client-supplied Origin. */
export type PayloadEdit =
  | Omit<IntegratedTextInsertion, "origin">
  | Omit<IntegratedTextReplacement, "origin">
  | IntegratedTextDeletion
  | (RawMedia & {
      /** Whole-payload byte replacement, including type changes. */
      readonly kind: "replace-raw";
      /** Target payload. */
      readonly inlineContentId: InlineContentId;
    });

/** One atomic placement or retirement together with ownership and payload changes. */
export interface DocumentBatch {
  /** Optional structural intent. */
  readonly block?: BlockChange;
  /** Newly owned payloads. Each requires an explicit replacement in this batch. */
  readonly create?: readonly IntegratedInlineContentCreation[];
  /** Sequential payload operations. */
  readonly edits?: readonly PayloadEdit[];
}

function staging({ actorId, effectId, availableBytes }: RequestContext) {
  if (!Number.isSafeInteger(availableBytes) || availableBytes < 0)
    throw new RangeError("Invalid staging allowance.");
  return {
    identity: { actorId, effectId },
    charge: (cost: number) => {
      if (cost > availableBytes)
        throw new RangeError("Insufficient payload staging capacity.");
      availableBytes -= cost;
    },
  };
}

function admit(
  request: RequestContext,
  ops: readonly IntegratedPayloadChange[],
) {
  const { identity, charge } = staging(request);
  for (const op of ops)
    if (op.kind !== "delete-text")
      charge(
        op.kind === "replace-opaque" ? op.bytes.byteLength : 2 * op.text.length,
      );
  return identity;
}

function textAt(payload: InlinePayload | undefined) {
  if (payload?.kind !== "text") throw new TypeError("Expected live text.");
  return payload;
}

function insertions(
  inlineContentId: InlineContentId,
  start: number,
  spans: readonly AttributedSpan[],
): IntegratedPayloadChange[] {
  return spans.map(({ text, origin }) => {
    const offset = start;
    start += text.length;
    return { kind: "insert-text", inlineContentId, offset, text, origin };
  });
}

function whole(
  inlineContentId: InlineContentId,
  payload: InlinePayload,
): IntegratedPayloadChange[] {
  const { mediaType } = payload;
  if (payload.kind === "opaque")
    return [
      {
        kind: "replace-opaque",
        inlineContentId,
        mediaType,
        bytes: payload.bytes,
        origin: payload.origin,
      },
    ];
  const [first, ...rest] = payload.spans;
  const text = first?.text ?? "";
  return [
    {
      kind: "replace-text",
      inlineContentId,
      mediaType,
      text,
      origin: first?.origin ?? { id: "empty", kind: "unknown" },
    },
    ...insertions(inlineContentId, text.length, rest),
  ];
}

/**
 * Private headless document boundary. A checkpoint is a complete native replica,
 * and a capture is an observation in that replica, not a product Version.
 * Host code supplies trusted identity and finite admission for each request.
 */
export class CollaborativeDocument {
  #store: ReturnType<typeof selectedStore.create>;
  private constructor(store: ReturnType<typeof selectedStore.create>) {
    this.#store = store;
  }
  /** Begin a new document with one immutable root and no payloads. */
  public static create(root: BlockId): CollaborativeDocument {
    return new CollaborativeDocument(selectedStore.create(root));
  }
  /** Fully validate a native checkpoint before returning an independent writer. */
  public static load(bytes: Uint8Array): CollaborativeDocument {
    return new CollaborativeDocument(selectedStore.load(bytes));
  }
  /** Stable document identity bound to this replica lineage. */
  public get id(): DocumentId {
    return parseDocumentId(this.#store.documentUuid);
  }
  /** Detached checkpoint including losing generations and retained observations. */
  public encode(): Uint8Array {
    return this.#store.encode();
  }
  /** Open the current state under a fresh replica identity. */
  public clone(): CollaborativeDocument {
    return CollaborativeDocument.load(this.encode());
  }
  /** Validate an isolated union before adopting any of its projections. */
  public merge(bytes: Uint8Array): void {
    const staged = selectedStore.load(this.encode());
    staged.mergeEncoded(bytes);
    this.#store = staged;
  }
  /** Copy the most recent local append for incremental delivery. */
  public lastUpdate(): Uint8Array {
    return this.#store.lastUpdate();
  }
  /** Receive one ordinary text or observation append. Retry missing dependencies. */
  public receive(bytes: Uint8Array): void {
    this.#store.receiveSyncMessage(undefined, bytes);
  }
  /** Recover the last accepted journal after a torn publication. */
  public recover(): void {
    this.#store.prepareOrdinaryText();
  }
  /** Retain an exact observation, with no semantic change. */
  public capture(): string {
    return this.#store.captureHistoricalState();
  }
  /** Read detached projected material at the current or a retained frontier. */
  public project(token?: string): {
    /** Deterministic flat preorder with projected parents. */
    readonly blocks: ReturnType<typeof projectBlocks>;
    /** Visible immutable ownership. */
    readonly owners: ReadonlyMap<InlineContentId, BlockId>;
    /** Detached payloads, with no implied separator. */
    readonly payloads: ReadonlyMap<InlineContentId, InlinePayload>;
  } {
    const snapshot =
      token === undefined
        ? this.#store.snapshot()
        : this.#store.materializeHistoricalState(token);
    return {
      blocks: projectBlocks(snapshot),
      owners: snapshot.inlineContentOwners,
      payloads: snapshot.payloads,
    };
  }
  /** Detached attribution records, including superseded material. */
  public origins(): ReadonlyMap<string, QualificationOriginRecord> {
    return readOriginCatalog(this.#store);
  }
  /** Inspect the actor and verified derivation for each retained command. */
  public effects(): ReadonlyMap<string, QualificationEffectContext> {
    return this.#store.effects();
  }
  /** Read raw media from an explicitly retained observation. */
  public raw(token: string, id: InlineContentId): RawMedia {
    const payload = this.#store
      .materializeHistoricalState(token)
      .payloads.get(id);
    if (!payload) throw new TypeError("No payload at this observation.");
    return encodeMedia(payload);
  }
  /** Publish one human command, charging every incoming member before publication. */
  public apply(request: RequestContext, batch: DocumentBatch): void {
    const { identity, charge } = staging(request);
    const origin: PayloadOrigin = { kind: "human", id: crypto.randomUUID() };
    const payloads = Array.from(
      batch.edits ?? [],
      (edit): IntegratedPayloadChange => {
        const { inlineContentId, kind } = edit;
        switch (kind) {
          case "replace-raw":
            return { ...decodeMedia(edit, charge), inlineContentId, origin };
          case "replace-text":
          case "insert-text": {
            const { text } = edit;
            if (typeof text !== "string")
              throw new TypeError("Expected native text.");
            charge(2 * text.length);
            return kind === "replace-text"
              ? {
                  kind,
                  inlineContentId,
                  mediaType: edit.mediaType,
                  text,
                  origin,
                }
              : { kind, inlineContentId, offset: edit.offset, text, origin };
          }
          case "delete-text":
            return {
              kind,
              inlineContentId,
              start: edit.start,
              end: edit.end,
            };
          default:
            throw new TypeError("Invalid edit.");
        }
      },
    );
    const createsMaterial = payloads.some(
      (p) =>
        p.kind === "replace-opaque" ||
        (p.kind !== "delete-text" && p.text.length > 0),
    );
    const { block } = batch;
    const structural = block
      ? planBlocks(this.id, this.#store.snapshot(), block)
      : {};
    const inlineContents = Array.from(
      batch.create ?? [],
      ({ blockId, inlineContentId }) => ({ blockId, inlineContentId }),
    );
    if (!block && !payloads.length && !inlineContents.length)
      throw new TypeError("Empty command.");
    this.#store.applyChange({
      ...structural,
      inlineContents,
      payloads,
      context: createsMaterial
        ? { ...identity, newOrigin: { ...origin, agentId: identity.actorId } }
        : identity,
    });
  }
  /** Restore observed material with its original event identities. */
  public restore(request: RequestContext, token: string): void {
    const snapshot = this.#store.materializeHistoricalState(token);
    const ops = [...snapshot.payloads].flatMap(([id, value]) =>
      whole(id, value),
    );
    this.#store.restoreHistoricalState(token, admit(request, ops));
  }
  /** Copy a complete retained entity under a fresh identity, preserving its Media Type and Origins. */
  public duplicate(
    request: RequestContext,
    token: string,
    source: InlineContentId,
    destination: IntegratedInlineContentCreation,
  ): void {
    const value = this.#store
      .materializeHistoricalState(token)
      .payloads.get(source);
    if (!value) throw new TypeError("Unknown source.");
    const { blockId, inlineContentId } = destination;
    const payloads = whole(inlineContentId, value);
    this.#store.applyChange({
      inlineContents: [{ blockId, inlineContentId }],
      payloads,
      context: {
        ...admit(request, payloads),
        source: { kind: "copy", reference: copyReference(token, source) },
      },
    });
  }
  /** Produce self-contained plain and private fragments from one retained interval. */
  public copy(
    token: string,
    id: InlineContentId,
    start: number,
    end: number,
  ): EncodedPrivateClipboard {
    const payload = textAt(
      this.#store.materializeHistoricalState(token).payloads.get(id),
    );
    if (/[\uD800-\uDFFF]/u.test(payload.text.slice(start, end)))
      throw new RangeError("Split surrogate pair.");
    return encodePrivateClipboard(
      payload,
      start,
      end,
      this.id,
      copyReference(token, id, [start, end]),
    );
  }
  /** Validate hostile fragments independently of source availability. Fallback never trusts private attribution. */
  public paste(
    request: RequestContext,
    id: InlineContentId,
    offset: number,
    fragment: Pick<EncodedPrivateClipboard, "plainText"> &
      Partial<Pick<EncodedPrivateClipboard, "privateText">>,
    limits: PrivateClipboardLimits,
  ): void {
    const fallback = { kind: "unknown", id: crypto.randomUUID() } as const;
    const result = decodePrivateClipboard(
      fragment.privateText,
      fragment.plainText,
      this.id,
      this.origins(),
      fallback,
      limits,
      (reference, spans) => {
        const location = readCopyReference(reference);
        if (
          !location ||
          location.start === undefined ||
          location.end === undefined
        )
          return false;
        const source = textAt(
          this.#store
            .materializeHistoricalState(location.capture)
            .payloads.get(location.id),
        );
        const expected = sliceAttributedText(
          source,
          location.start,
          location.end,
        );
        return sameAttribution(expected, spans);
      },
    );
    if (!result.text) throw new TypeError("Empty paste.");
    const payloads = insertions(id, offset, result.spans);
    const identity = admit(request, payloads);
    const provenance = result.source
      ? { source: result.source }
      : result.privateOriginPreserved
        ? { catalogPaste: true as const }
        : { newOrigin: { ...fallback, agentId: "unknown" } };
    this.#store.applyChange({
      payloads,
      context: { ...identity, ...provenance },
    });
  }
}

function sameAttribution(
  left: readonly AttributedSpan[],
  right: readonly AttributedSpan[],
) {
  function merge(spans: readonly AttributedSpan[]) {
    const rows: [string, string, string][] = [];
    for (const {
      text,
      origin: { id, kind },
    } of spans) {
      const prior = rows.at(-1);
      if (prior && prior[0] === id && prior[1] === kind) prior[2] += text;
      else rows.push([id, kind, text]);
    }
    return JSON.stringify(rows);
  }
  return merge(left) === merge(right);
}
