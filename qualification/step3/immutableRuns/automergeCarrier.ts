import { readCopyReference } from "./inferredCopy.js";
import { YjsImmutableRunDocument } from "./yjsNativeDocument.js";
import {
  WarmNativeView,
  qualificationKind,
  encodeRefValue,
} from "./warmView.js";
import {
  decodeStructuralPlacement,
  type StructuralPlacement,
  type StructuralPositionCodec,
  type StructuralPositionOrdering,
} from "../../../src/carrier/index.js";
import {
  parseBlockId,
  parseInlineContentId,
  type BlockId,
  type InlineContentId,
} from "../../../src/domain/index.js";
import type { QualificationPayloadSnapshot } from "../payload/carrier.js";
import type { QualificationTextSpan } from "../payload/carrier.js";
import {
  decodeEffectContext,
  type QualificationEffectContext,
} from "../integrated/effectContext.js";
import { readOriginCatalog } from "../integrated/originCatalog.js";
import { isOrdinaryTextChange } from "../integrated/ordinaryEdit.js";
import {
  captureHistoricalState,
  decodeHistoricalState,
} from "../integrated/historicalState.js";
import type { RecordedPayloadEffect } from "../integrated/replacementEvidence.js";
import type {
  IntegratedCarrierQualificationOptions,
  IntegratedDocumentCarrier,
  IntegratedDocumentCarrierFactory,
  IntegratedDocumentChange,
  IntegratedPlacementChange,
  IntegratedPayloadChange,
  IntegratedDocumentSnapshot,
  QualificationOrdinaryRange,
  QualificationStableTextPosition,
  QualificationTextAffinity,
} from "../integrated/carrier.js";
import {
  prepareImmutableRunApplyCommandV1,
  prepareImmutableRunRestoreCommandV1,
  type ImmutableRunNativeViewV1,
  type ImmutableRunWarmStateV1,
  type PreparedImmutableRunCommandV1,
} from "./commands.js";
import {
  AutomergeImmutableRunDocument,
  ImmutableRunNativePublicationError,
  type ImmutableRunNativeActivationV1,
  type ImmutableRunRecovery,
} from "./nativeDocument.js";
import {
  decodeImmutableRunPayloadOperationsV1,
  type CanonicalRecordEntry,
  type RecordRef,
  type TransitionBody,
} from "./record.js";
import {
  ImmutableRunSourceIndex,
  type ImmutableRunIndexPosition,
} from "./sourceIndex.js";
import { prepareLiveProjection } from "./liveProjection.js";

/** Explicit logical scope used only by immutable-run transition fixtures. */
export interface ImmutableRunFixtureScopeV1 {
  /** Logical Block identity; no continuing identity is inferred. */
  readonly blockId: BlockId;
  /** Logical InlineContent identity; no continuing identity is inferred. */
  readonly inlineContentId: InlineContentId;
}

/** Explicit destination material for a pure text-preserving fixture transition. */
export interface ImmutableRunFixtureDestinationV1 extends ImmutableRunFixtureScopeV1 {
  /** Exact shared fine-grained Media Type. */
  readonly mediaType: string;
  /** Ordered exact target text and Origin spans. */
  readonly spans: readonly QualificationTextSpan[];
}

/** Qualification-private logical split, merge, or copy request. */
export interface ImmutableRunFixtureTransitionV1<Position> {
  /** Mapping relation; copy does not establish lineage continuation. */
  readonly kind: "split" | "merge" | "copy";
  /** Explicit ordered source logical scopes. */
  readonly sources: readonly ImmutableRunFixtureScopeV1[];
  /** Explicit ordered destination scopes and exact target material. */
  readonly destinations: readonly ImmutableRunFixtureDestinationV1[];
  /** Explicit structural updates, including any newly allocated Blocks. */
  readonly placements?: readonly IntegratedPlacementChange<Position>[];
  /** Blocks explicitly consumed in the same fixture command as the transition. */
  readonly deleteBlockIds?: readonly BlockId[];
  /** Normal actor/effect attribution for this atomic command. */
  readonly context: QualificationEffectContext;
  /** Exact effect identity or retained token for copy. */
  readonly sourceReference?: string;
}

/**
 * Qualification-only integrated carrier backed by immutable source runs.
 *
 * @remarks Warm apply prepares against operation-sized caches and publishes one
 * native command. Both byte stores share the same validated authoring, copy,
 * recovery and projection logic. Native integration remains store-specific.
 */
class ImmutableRunCarrier<
  Position,
> implements IntegratedDocumentCarrier<Position> {
  public readonly candidate: "automerge" | "yjs";
  private activation: ImmutableRunNativeActivationV1;
  private readonly view: WarmNativeView;
  private readonly sourceIndexes = new Map<string, ImmutableRunSourceIndex>();
  private readonly entries = new Map<string, CanonicalRecordEntry>();
  private replicaUuid: string;
  private ordinaryRevision = Symbol("immutable-run-ordinary");
  private derivedStateValid = true;

  public constructor(
    private readonly native:
      AutomergeImmutableRunDocument | YjsImmutableRunDocument,
    private readonly positionCodec: StructuralPositionCodec<Position>,
    private readonly options: IntegratedCarrierQualificationOptions,
  ) {
    this.candidate =
      native instanceof YjsImmutableRunDocument ? "yjs" : "automerge";
    this.activation = native.activate();
    const cold = this.activation.provider.view(this.activation.root);
    this.view = new WarmNativeView(cold, this.activation.entries);
    for (const entry of this.activation.entries)
      this.entries.set(encodeRefValue(entry.ref), entry);
    this.replicaUuid = native.freshReplicaUuid();
    this.rebuildSelectedIndexes();
  }

  /** Applies one attributed or explicitly synthetic qualification command. */
  public applyChange(change: IntegratedDocumentChange<Position>): void {
    this.assertDerivedState();
    // A general position decoder can change or throw between calls. Preserve
    // its full projection preflight; only an explicit lifetime-stable pure
    // decoder qualifies for the bounded ordinary path.
    if (this.options.purePositionDecoder !== true) this.snapshot();
    const context = change.context ?? syntheticContext();
    this.publish(change, context);
  }

  /** Publishes one qualification-private pure split, merge, or copy fixture. */
  public applyFixtureTransition(
    input: ImmutableRunFixtureTransitionV1<Position>,
  ): void {
    this.assertDerivedState();
    if (input.context.newOrigin || input.context.catalogPaste)
      throw new TypeError("A transition cannot create an Origin.");
    for (const block of input.deleteBlockIds ?? []) {
      if (
        input.kind !== "merge" ||
        !input.sources.some((source) => source.blockId === block) ||
        input.destinations.some((destination) => destination.blockId === block)
      )
        throw new TypeError("Only a consumed merge source Block can retire.");
    }
    this.refreshAcceptedView();
    let sourceView = this.activation.provider.view(this.activation.root);
    let context = input.context;
    if (input.kind === "copy") {
      const reference = input.sourceReference;
      if (typeof reference !== "string" || reference.length === 0)
        throw new TypeError("Copy fixture requires an exact source reference.");
      if (
        context.source !== undefined &&
        (context.source.kind !== "copy" ||
          context.source.reference !== reference)
      )
        throw new TypeError("Copy fixture context names a different source.");
      context = Object.freeze({
        ...context,
        source: Object.freeze({ kind: "copy", reference }),
      });
      sourceView = this.resolveCopyReferent(reference);
    } else if (context.source !== undefined) {
      throw new TypeError("Split/merge attribution cannot name copy source.");
    }
    const sourceRoot = sourceView.root;
    const sources = input.sources.map((scope) => {
      const descriptor = sourceView.descriptorOf(scope.inlineContentId);
      if (
        sourceView.ownerOf(scope.inlineContentId) !== scope.blockId ||
        !sourceView.isInlineLive(scope.inlineContentId) ||
        !sourceView.isBlockLive(scope.blockId) ||
        descriptor?.kind !== "text"
      )
        throw new TypeError("Fixture source scope is not live text.");
      return Object.freeze({
        blockId: scope.blockId,
        inlineContentId: scope.inlineContentId,
        generation: descriptor.generation,
        mediaType: descriptor.mediaType,
        projection: this.activation.protocol.projectGeneration(
          sourceRoot,
          descriptor.generation,
        ),
      });
    });
    const placed = new Set(input.placements?.map((value) => value.blockId));
    const inlineContents = input.destinations
      .filter(
        (destination) =>
          !this.view.hasInlineIdentity(destination.inlineContentId),
      )
      .map((destination) => {
        if (
          !this.view.isBlockLive(destination.blockId) &&
          !placed.has(destination.blockId)
        )
          throw new TypeError("Fixture destination owner is not live.");
        return Object.freeze({
          inlineContentId: destination.inlineContentId,
          blockId: destination.blockId,
        });
      });
    for (const destination of input.destinations) {
      const owner = this.view.ownerOf(destination.inlineContentId);
      if (owner !== undefined && owner !== destination.blockId)
        throw new TypeError("Fixture destination changes immutable ownership.");
    }
    // Multiple Origins are preserved by replacing once then inserting each
    // following span at its exact boundary in the same command.
    const expandedPayloads = input.destinations.flatMap((destination) => {
      const [first, ...rest] = destination.spans;
      const operations: IntegratedPayloadChange[] = [
        {
          kind: "replace-text",
          inlineContentId: destination.inlineContentId,
          mediaType: destination.mediaType,
          text: first?.text ?? "",
          origin: first?.origin ?? { kind: "unknown" as const, id: "empty" },
        },
      ];
      let offset = first?.text.length ?? 0;
      for (const span of rest) {
        operations.push({
          kind: "insert-text",
          inlineContentId: destination.inlineContentId,
          offset,
          text: span.text,
          origin: span.origin,
        });
        offset += span.text.length;
      }
      return operations;
    });
    const change: IntegratedDocumentChange<Position> = {
      ...(input.deleteBlockIds === undefined
        ? {}
        : { deleteBlockIds: input.deleteBlockIds }),
      ...(input.placements === undefined
        ? {}
        : { placements: input.placements }),
      ...(inlineContents.length === 0 ? {} : { inlineContents }),
      payloads: expandedPayloads,
      context,
    };
    const command = prepareImmutableRunApplyCommandV1({
      state: {
        view: this.view,
        replicaUuid: this.replicaUuid,
        runSourceUnits: this.native.runSourceUnits,
        sourceIndexes: this.sourceIndexes,
      },
      change,
      context,
      positionCodec: this.positionCodec,
      transition: {
        kind: input.kind,
        sourceRoot,
        sources,
        destinations: input.destinations.map((destination) => ({
          blockId: destination.blockId,
          inlineContentId: destination.inlineContentId,
        })),
      },
    });
    this.publishPrepared(command);
  }

  /** Retains exact current material and native heads as observation metadata. */
  public captureHistoricalState(): string {
    this.assertDerivedState();
    // Capture is an explicit cold transition: retain the complete committed
    // source graph and exact native winner view observed by this token.
    this.refreshAcceptedView();
    const token = crypto.randomUUID();
    const material = captureHistoricalState(
      this.snapshot(),
      this.positionCodec,
    );
    try {
      this.native.capture(token, material);
    } catch (error) {
      if (error instanceof ImmutableRunNativePublicationError)
        this.invalidateDerivedState();
      throw error;
    }
    return token;
  }

  /** Materializes retained exact material without changing the current tip. */
  public materializeHistoricalState(
    token: string,
  ): IntegratedDocumentSnapshot<Position> {
    this.assertDerivedState();
    const capture = this.native.readCapture(token);
    if (capture === undefined)
      throw new TypeError("Unknown retained state token is unknown.");
    return decodeHistoricalState(capture.material, this.positionCodec);
  }

  /** Restores one qualified retained observation in one native command. */
  public restoreHistoricalState(
    token: string,
    context?: QualificationEffectContext,
  ): void {
    this.assertDerivedState();
    const capture = this.native.readCapture(token);
    if (capture === undefined)
      throw new TypeError("Unknown retained state token is unknown.");
    if (
      context?.source !== undefined &&
      (context.source.kind !== "restore" || context.source.reference !== token)
    )
      throw new TypeError(
        "Immutable-run restore context must name the exact retained token.",
      );
    if (context?.newOrigin || context?.catalogPaste)
      throw new TypeError("A restore cannot create an Origin.");
    const baseContext = context ?? syntheticContext();
    const attributed: QualificationEffectContext = Object.freeze({
      actorId: baseContext.actorId,
      effectId: baseContext.effectId,
      source: Object.freeze({ kind: "restore", reference: token }),
    });
    const target = decodeHistoricalState(capture.material, this.positionCodec);
    const command = prepareImmutableRunRestoreCommandV1({
      state: {
        view: this.view,
        replicaUuid: this.replicaUuid,
        runSourceUnits: this.native.runSourceUnits,
        sourceIndexes: this.sourceIndexes,
      },
      target,
      token,
      sourceRoot: capture.root,
      sourceView: this.activation.provider.view(capture.root),
      sourceProtocol: this.activation.protocol,
      context: attributed,
      positionCodec: this.positionCodec,
    });
    this.publishPrepared(command);
  }

  /** Returns detached semantic effect contexts, excluding bootstrap metadata. */
  public effects(): ReadonlyMap<string, QualificationEffectContext> {
    this.assertDerivedState();
    const result = new Map<string, QualificationEffectContext>();
    const byRef = this.entries;
    for (const entry of this.entries.values()) {
      if (entry.record[3] !== "manifest" || entry.record[10][0] === "genesis")
        continue;
      const body = entry.record[10];
      if (!Array.isArray(body) || body.length !== 8) continue;
      const context = byRef.get(encodeRefValue(body[2]));
      if (
        context === undefined ||
        context.record[3] !== "context" ||
        typeof context.record[10][0] !== "string"
      )
        throw new TypeError("Command context record is missing.");
      const decoded = decodeEffectContext(context.record[10][0]);
      result.set(JSON.stringify([decoded.actorId, decoded.effectId]), decoded);
    }
    return result;
  }

  /** Expands v2 root ancestry only for this explicit legacy inspection. */
  public recordedPayloadEffects(): readonly RecordedPayloadEffect[] {
    this.assertDerivedState();
    this.refreshAcceptedView();
    const result: RecordedPayloadEffect[] = [];
    const byRef = this.entries;
    for (const entry of this.entries.values()) {
      if (entry.record[3] !== "payload-effect-v2") continue;
      const body = entry.record[10];
      if (
        typeof body[0] !== "string" ||
        !Array.isArray(body[1]) ||
        typeof body[2] !== "string"
      )
        throw new TypeError("Payload-effect record is invalid.");
      const operations = JSON.parse(body[2]) as readonly Record<
        string,
        string | number | readonly number[]
      >[];
      // Decode through the closed codec before exposing the legacy material.
      decodeImmutableRunPayloadOperationsV1(body[2]);
      result.push({
        effectId: body[0],
        parents: payloadParents(
          decodeRefValue(body[1]),
          this.activation,
          byRef,
        ),
        operations,
      });
    }
    return Object.freeze(
      result.sort((a, b) => a.effectId.localeCompare(b.effectId)),
    );
  }

  /** Returns detached persisted transition tuples for fixture inspection. */
  public fixtureTransitions(): readonly TransitionBody[] {
    this.assertDerivedState();
    return Object.freeze(
      [...this.entries.values()]
        .filter((entry) => entry.record[3] === "transition-v1")
        .map((entry) => entry.record[10] as TransitionBody),
    );
  }

  /** Report the lifecycle of the backing library without simulating compaction. */
  public nativeLifecycle() {
    if (this.candidate === "yjs")
      return {
        kind: "automatic-garbage-collection" as const,
        availability: "supported" as const,
      };
    return {
      kind: "none" as const,
      availability: "unavailable" as const,
    };
  }

  /** Projects detached current native winners and indexed text material. */
  public snapshot(): IntegratedDocumentSnapshot<Position> {
    this.assertDerivedState();
    if (this.options.workCounters) this.options.workCounters.snapshots++;
    const placements = new Map<BlockId, StructuralPlacement<Position>>();
    const blockLiveness = new Map<BlockId, boolean>();
    for (const id of this.view.blockIds) {
      const blockId = parseBlockId(id);
      blockLiveness.set(blockId, this.view.isBlockLive(blockId));
    }
    for (const [id, encoded] of this.native.placements()) {
      const blockId = parseBlockId(id);
      if (!this.view.isBlockLive(blockId)) continue;
      if (this.options.workCounters)
        this.options.workCounters.placementDecodes++;
      placements.set(
        blockId,
        decodeStructuralPlacement(encoded, this.positionCodec),
      );
    }
    const inlineContentOwners = new Map<InlineContentId, BlockId>();
    const payloads = new Map<InlineContentId, QualificationPayloadSnapshot>();
    for (const id of this.view.inlineIds) {
      const inlineId = parseInlineContentId(id);
      const owner = this.view.ownerOf(inlineId);
      if (
        owner === undefined ||
        !this.view.isInlineLive(inlineId) ||
        !this.view.isBlockLive(owner)
      )
        continue;
      const payload = this.projectPayload(inlineId);
      if (payload === undefined) continue;
      inlineContentOwners.set(inlineId, owner);
      payloads.set(inlineId, payload);
    }
    return Object.freeze({
      rootId: this.view.rootBlockId,
      blockLiveness,
      placements,
      inlineContentOwners,
      payloads,
    });
  }

  /** Projects one visible payload without materializing unrelated text. */
  public projectEditorPayload(
    inlineContentId: InlineContentId,
  ): QualificationPayloadSnapshot | undefined {
    this.assertDerivedState();
    if (!this.isLivePayloadTarget(inlineContentId)) return undefined;
    return this.projectPayload(inlineContentId);
  }

  /** Reads live text with a live owner under the explicit pure-decoder opt in. */
  public readOrdinaryTextRange(
    inlineContentId: InlineContentId,
    start: number,
    end: number,
  ): QualificationOrdinaryRange | undefined {
    if (
      !this.derivedStateValid ||
      this.options.purePositionDecoder !== true ||
      !this.isLivePayloadTarget(inlineContentId)
    )
      return undefined;
    const descriptor = this.view.descriptorOf(inlineContentId);
    if (descriptor?.kind !== "text") return undefined;
    const index = this.sourceIndexes.get(descriptor.generation[0]);
    if (index === undefined) return undefined;
    const spans = index.read(start, end).map((span) => ({
      text: span.text,
      origin: { kind: qualificationKind(span.origin.kind), id: span.origin.id },
    }));
    return Object.freeze({
      revision: this.ordinaryRevision,
      length: index.length,
      spans: Object.freeze(spans),
    });
  }

  /** Recovers failed derived state and rebuilds eligible ordinary proof explicitly. */
  public prepareOrdinaryText(): boolean {
    const eligible = this.options.purePositionDecoder === true;
    if (eligible || !this.derivedStateValid) this.coldRefresh();
    return eligible;
  }

  /** Applies a payload-only fine edit against the exact local receipt. */
  public applyOrdinaryChange(
    change: IntegratedDocumentChange<Position>,
    revision: symbol,
  ): symbol {
    this.assertDerivedState();
    if (this.options.purePositionDecoder !== true)
      throw new TypeError(
        "Ordinary immutable-run editing requires a pure decoder opt in.",
      );
    if (revision !== this.ordinaryRevision)
      throw new TypeError("Ordinary immutable-run revision is stale.");
    if (change.context?.catalogPaste || !isOrdinaryTextChange(change))
      throw new TypeError(
        "Ordinary immutable-run change must be payload-only fine text.",
      );
    this.applyChange(change);
    return this.ordinaryRevision;
  }

  /** Captures source neighbours for live text with a live owner in a private cursor. */
  public createStableTextPosition(
    inlineContentId: InlineContentId,
    editorUtf16Offset: number,
    affinity: QualificationTextAffinity,
  ): QualificationStableTextPosition {
    this.assertDerivedState();
    if (!this.isLivePayloadTarget(inlineContentId))
      throw new TypeError("Stable positions require a live text payload.");
    const descriptor = this.view.descriptorOf(inlineContentId);
    if (descriptor?.kind !== "text")
      throw new TypeError("Stable position target is not text.");
    const index = this.sourceIndexes.get(descriptor.generation[0]);
    if (index === undefined)
      throw new TypeError("Text generation index is unavailable.");
    const position = index.createPosition(editorUtf16Offset, affinity);
    if (this.candidate === "yjs")
      return Object.freeze({
        candidate: "yjs",
        inlineContentId,
        encoded: new TextEncoder().encode(JSON.stringify(position)),
      });
    return Object.freeze({
      candidate: "automerge",
      inlineContentId,
      cursor: JSON.stringify(position),
      textObjectId: encodeRefValue(descriptor.generation),
    });
  }

  /** Resolves a private source cursor only for live text, live owners, and the current generation. */
  public resolveStableTextPosition(
    position: QualificationStableTextPosition,
  ): number | undefined {
    if (
      !this.derivedStateValid ||
      position.candidate !== this.candidate ||
      !this.isLivePayloadTarget(position.inlineContentId)
    )
      return undefined;
    const descriptor = this.view.descriptorOf(position.inlineContentId);
    if (
      descriptor?.kind !== "text" ||
      (position.candidate === "automerge" &&
        position.textObjectId !== encodeRefValue(descriptor.generation))
    )
      return undefined;
    const index = this.sourceIndexes.get(descriptor.generation[0]);
    if (index === undefined) return undefined;
    const cursor = decodePosition(
      position.candidate === "yjs"
        ? new TextDecoder("utf-8", { fatal: true }).decode(position.encoded)
        : position.cursor,
    );
    if (
      encodeRefValue(cursor.generation) !==
      encodeRefValue(descriptor.generation)
    )
      return undefined;
    return index.resolvePosition(cursor);
  }

  /** Encodes complete candidate state. */
  public encode(): Uint8Array {
    return this.native.encode();
  }

  /** Receive a native message without serializing an already synchronized peer. */
  public receiveSyncMessage(
    state: Parameters<AutomergeImmutableRunDocument["stageSync"]>[0],
    message: Parameters<AutomergeImmutableRunDocument["stageSync"]>[1],
  ) {
    this.assertDerivedState();
    if (this.native instanceof YjsImmutableRunDocument)
      return this.receiveYjs(this.native, message);
    const packet = this.native.stageSync(
      state,
      message,
      this.activation.recoverOverlaps,
    );
    const receipt = {
      state: packet.state,
      nativeReceivedAt: packet.nativeReceivedAt,
    };
    if (packet.kind === "unchanged")
      return { ...receipt, route: "unchanged" as const };
    if (packet.kind === "project") {
      const prepared = prepareLiveProjection(
        {
          view: this.view,
          replicaUuid: this.replicaUuid,
          runSourceUnits: this.native.runSourceUnits,
          sourceIndexes: this.sourceIndexes,
        },
        this.entries,
        packet,
      );
      if (prepared) {
        const { patches, commands, ids } = prepared;
        for (const patch of patches) patch.assertCurrent();
        packet.commit();
        try {
          for (const patch of patches) patch.commit();
          for (const command of commands) this.adopt(command);
          for (const join of packet.joins)
            this.entries.set(encodeRefValue(join.ref), join);
          this.view.root = packet.root;
          this.ordinaryRevision = Symbol("immutable-run-ordinary");
        } catch (error) {
          this.invalidateDerivedState();
          throw error;
        }
        return { ...receipt, route: "project" as const, inlineContentIds: ids };
      }
    }
    packet.reconcile();
    this.coldRefresh();
    return { ...receipt, route: "reconcile" as const };
  }

  private receiveYjs(native: YjsImmutableRunDocument, message: Uint8Array) {
    let nativeReceivedAt = 0;
    let inlineContentIds: readonly InlineContentId[] = [];
    try {
      const route = native.receive(message, (step, join) => {
        const prepared = prepareLiveProjection(
          {
            view: this.view,
            replicaUuid: this.replicaUuid,
            runSourceUnits: native.runSourceUnits,
            sourceIndexes: this.sourceIndexes,
          },
          this.entries,
          { commands: [step], joins: join ? [join] : [] },
        );
        if (!prepared) {
          // A single fine-text command may edit several targets or carry
          // retained copy evidence. Validate the complete staged union
          // when the one-target projection cannot represent its base.
          const body = step.manifest.record[10];
          if (
            body.length !== 8 ||
            body[0] !== "apply" ||
            body[6].length ||
            body[7].length ||
            !body[4]
          )
            throw new TypeError("Expected an ordinary Yjs command.");
          const evidence = step.entries.find(
            (entry) => entry.ref[0] === body[4]?.[0],
          );
          const encoded = evidence?.record[10][2];
          if (
            evidence?.record[3] !== "payload-effect-v2" ||
            typeof encoded !== "string" ||
            !isOrdinaryTextChange({
              payloads: decodeImmutableRunPayloadOperationsV1(encoded).map(
                (row) => row.operation,
              ),
            })
          )
            throw new TypeError("Expected an ordinary Yjs command.");
          return undefined;
        }
        for (const patch of prepared.patches) patch.assertCurrent();
        return (root) => {
          nativeReceivedAt = performance.now();
          for (const patch of prepared.patches) patch.commit();
          if (join) this.entries.set(encodeRefValue(join.ref), join);
          this.adopt(prepared.commands[0]!);
          this.view.root = root;
          this.ordinaryRevision = Symbol("immutable-run-ordinary");
          inlineContentIds = prepared.ids;
        };
      });
      if (route !== "project") nativeReceivedAt = performance.now();
      if (route === "reconcile") this.coldRefresh();
      return { nativeReceivedAt, route, inlineContentIds };
    } catch (error) {
      if (error instanceof ImmutableRunNativePublicationError)
        this.invalidateDerivedState();
      throw error;
    }
  }

  /** Merges and cold-validates same-bootstrap native state before adoption. */
  public mergeEncoded(encoded: Uint8Array): void {
    this.assertDerivedState();
    this.native.mergeEncoded(encoded);
    this.coldRefresh();
  }

  private publish(
    change: IntegratedDocumentChange<Position>,
    context: QualificationEffectContext,
  ): void {
    const source = context.source;
    const reference = source?.kind === "copy" ? source.reference : undefined;
    if (reference !== undefined) this.refreshAcceptedView();
    const state: ImmutableRunWarmStateV1 = {
      view: this.view,
      replicaUuid: this.replicaUuid,
      runSourceUnits: this.native.runSourceUnits,
      sourceIndexes: this.sourceIndexes,
    };
    const command = prepareImmutableRunApplyCommandV1({
      state,
      change,
      context,
      positionCodec: this.positionCodec,
      ...(context.catalogPaste
        ? { pasteCatalog: readOriginCatalog(this) }
        : {}),
      ...(reference !== undefined
        ? {
            copySource: {
              reference,
              view: this.resolveCopyReferent(
                readCopyReference(reference)?.capture ?? reference,
              ),
              protocol: this.activation.protocol,
            },
          }
        : {}),
    });
    this.publishPrepared(command);
  }

  private publishPrepared(command: PreparedImmutableRunCommandV1): void {
    // A carried insertion can support the destination's liveness while its
    // immutable tokens still name their original owner. A v1 retirement
    // cannot encode that cross-scope observation.
    for (const { record } of command.entries) {
      if (record[3] !== "retire" || !Array.isArray(record[10][0])) continue;
      for (const token of record[10][0]) {
        const original = this.entries.get(encodeRefValue(token));
        if (original && original.record[4][1] !== record[4][1])
          throw new TypeError(
            "Cannot retire a routed token in a different entity scope.",
          );
      }
    }
    try {
      this.native.publish(command);
    } catch (error) {
      if (error instanceof ImmutableRunNativePublicationError)
        this.invalidateDerivedState();
      throw error;
    }
    try {
      this.adopt(command);
      this.ordinaryRevision = Symbol("immutable-run-ordinary");
    } catch (error) {
      // Native state already committed; no partially adopted projection may be
      // exposed. Explicit cold validation recovers the actual committed state.
      this.invalidateDerivedState();
      throw error;
    }
  }

  private invalidateDerivedState(): void {
    this.derivedStateValid = false;
    this.sourceIndexes.clear();
    this.ordinaryRevision = Symbol("immutable-run-ordinary");
  }

  private assertDerivedState(): void {
    if (!this.derivedStateValid)
      throw new TypeError(
        "Immutable-run derived state requires explicit recovery.",
      );
  }

  private resolveCopyReferent(reference: string): ImmutableRunNativeViewV1 {
    const capture = this.native.readCapture(reference);
    let effectRoot: RecordRef | undefined;
    try {
      const identity: unknown = JSON.parse(reference);
      if (
        Array.isArray(identity) &&
        identity.length === 2 &&
        typeof identity[0] === "string" &&
        typeof identity[1] === "string"
      )
        effectRoot = this.view.effectRoot(identity[0], identity[1]);
    } catch {
      // A retained token need not be a JSON effect identity.
    }
    if (capture !== undefined && effectRoot !== undefined)
      throw new TypeError("Copy source reference is ambiguous.");
    const root = capture?.root ?? effectRoot;
    if (root === undefined)
      throw new TypeError("Copy source reference is unresolved.");
    return this.activation.provider.view(root);
  }

  private adopt(command: PreparedImmutableRunCommandV1): void {
    for (const generation of command.cacheReplay.retiredGenerations)
      this.sourceIndexes.delete(generation);
    for (const [generation, index] of command.cacheReplay.indexUpdates)
      this.sourceIndexes.set(generation, index);
    this.view.adopt(command);
    for (const entry of command.entries)
      this.entries.set(encodeRefValue(entry.ref), entry);
  }

  private isLivePayloadTarget(inlineContentId: InlineContentId): boolean {
    const owner = this.view.ownerOf(inlineContentId);
    return (
      owner !== undefined &&
      this.view.isInlineLive(inlineContentId) &&
      this.view.isBlockLive(owner)
    );
  }

  private projectPayload(
    inlineContentId: InlineContentId,
  ): QualificationPayloadSnapshot | undefined {
    const descriptor = this.view.descriptorOf(inlineContentId);
    if (descriptor === undefined) return undefined;
    if (descriptor.kind === "opaque")
      return Object.freeze({
        kind: "opaque",
        mediaType: descriptor.mediaType,
        bytes: new Uint8Array(descriptor.bytes),
        origin: Object.freeze({ ...descriptor.origin }),
      });
    const index = this.sourceIndexes.get(descriptor.generation[0]);
    if (index === undefined)
      throw new TypeError("Selected text index is unavailable.");
    const spans = index.read(0, index.length).map((span) => ({
      text: span.text,
      origin: { kind: qualificationKind(span.origin.kind), id: span.origin.id },
    }));
    return Object.freeze({
      kind: "text",
      mediaType: descriptor.mediaType,
      text: spans.map((span) => span.text).join(""),
      spans: Object.freeze(spans),
    });
  }

  private rebuildSelectedIndexes(): void {
    this.sourceIndexes.clear();
    for (const id of this.view.inlineIdentities()) {
      const descriptor = this.view.descriptorOf(id);
      if (descriptor?.kind !== "text") continue;
      const projection = this.activation.protocol.projectGeneration(
        this.activation.root,
        descriptor.generation,
      );
      this.sourceIndexes.set(
        descriptor.generation[0],
        new ImmutableRunSourceIndex(
          projection,
          undefined,
          this.activation.recoverOverlaps,
        ),
      );
    }
  }

  // Cold inspection or preflight against the same accepted state is not
  // a new edit. Preserve the receipt only if the whole rebuild succeeds.
  // Publication, reconciliation and explicit recovery rotate it separately.
  private refreshAcceptedView(): void {
    const revision = this.ordinaryRevision;
    this.coldRefresh();
    this.ordinaryRevision = revision;
  }

  private coldRefresh(): void {
    // Explicit Yjs recovery starts a new authoring lifetime. A routine
    // refresh or successful reconciliation keeps the current source clock.
    const renewReplica =
      !this.derivedStateValid && this.native instanceof YjsImmutableRunDocument;
    // Recovery remains unavailable if validation or any rebuild step fails.
    this.invalidateDerivedState();
    this.activation = this.native.activate();
    this.view.reset(
      this.activation.provider.view(this.activation.root),
      this.activation.entries,
    );
    this.entries.clear();
    for (const entry of this.activation.entries)
      this.entries.set(encodeRefValue(entry.ref), entry);
    this.rebuildSelectedIndexes();
    if (renewReplica) this.replicaUuid = this.native.freshReplicaUuid();
    this.derivedStateValid = true;
  }
}

/** Integrated Yjs command path using the same immutable runs and private native byte store. */
export function createYjsImmutableRunCarrierFactory<Position>(
  positionCodec: StructuralPositionCodec<Position>,
  positionOrdering: StructuralPositionOrdering<Position>,
  options: IntegratedCarrierQualificationOptions = {},
): IntegratedDocumentCarrierFactory<Position> {
  return Object.freeze({
    candidate: "yjs",
    positionCodec,
    positionOrdering,
    create: (root: BlockId) =>
      new ImmutableRunCarrier(
        YjsImmutableRunDocument.create(root),
        positionCodec,
        options,
      ),
    load: (bytes: Uint8Array) =>
      new ImmutableRunCarrier(
        YjsImmutableRunDocument.load(bytes),
        positionCodec,
        options,
      ),
  });
}

/** Creates the unselected immutable-run Automerge qualification factory. */
export function createAutomergeImmutableRunCarrierFactory<Position>(
  positionCodec: StructuralPositionCodec<Position>,
  positionOrdering: StructuralPositionOrdering<Position>,
  options: IntegratedCarrierQualificationOptions & {
    /** Native writer identity for reproducible peer-ordering experiments. */
    readonly openActor?: string;
    /** At creation, true stores oversized commands and "all" stores every command as bytes. Loads follow the saved layout. */
    readonly nativeRecordBytes?: boolean | "all";
    /** Create a join-aware (setting 2) lineage when paragraphRoutingVersion is omitted. */
    readonly versionedParagraphJoins?: boolean;
    /** Bootstrap routing semantics for new documents: legacy (1), joins (2), or splits and joins (3). */
    readonly paragraphRoutingVersion?: 1 | 2 | 3;
  } = {},
): IntegratedDocumentCarrierFactory<Position> {
  return Object.freeze({
    candidate: "automerge",
    positionCodec,
    positionOrdering,
    create: (rootId: BlockId) =>
      new ImmutableRunCarrier(
        AutomergeImmutableRunDocument.create(
          rootId,
          options.paragraphRoutingVersion ??
            (options.versionedParagraphJoins ? 2 : 1),
          options.nativeRecordBytes,
        ),
        positionCodec,
        options,
      ),
    load: (encoded: Uint8Array, recovery?: ImmutableRunRecovery) =>
      new ImmutableRunCarrier(
        AutomergeImmutableRunDocument.load(
          encoded,
          options.openActor,
          recovery,
        ),
        positionCodec,
        options,
      ),
  });
}

/**
 * Inspects persisted qualification-only transition evidence.
 *
 * @remarks This is deliberately not a common carrier or product Range API.
 */
export function inspectAutomergeImmutableRunTransitionsV1<Position>(
  carrier: IntegratedDocumentCarrier<Position>,
): readonly TransitionBody[] {
  if (!(carrier instanceof ImmutableRunCarrier))
    throw new TypeError("Carrier is not the immutable-run fixture variant.");
  return carrier.fixtureTransitions();
}

/**
 * Applies one explicit qualification-private text transition atomically.
 *
 * @remarks The request supplies every logical source and destination identity;
 * this helper establishes no product split/merge or Range policy.
 */
export function applyAutomergeImmutableRunFixtureTransitionV1<Position>(
  carrier: IntegratedDocumentCarrier<Position>,
  input: ImmutableRunFixtureTransitionV1<Position>,
): void {
  if (!(carrier instanceof ImmutableRunCarrier))
    throw new TypeError("Carrier is not the immutable-run fixture variant.");
  carrier.applyFixtureTransition(input);
}

function payloadParents(
  root: RecordRef,
  activation: ImmutableRunNativeActivationV1,
  byRef: ReadonlyMap<string, CanonicalRecordEntry>,
): readonly string[] {
  const manifests = activation.protocol
    .closure(root)
    .filter(
      (entry) =>
        entry.record[3] === "manifest" &&
        entry.record[10][0] !== "genesis" &&
        Array.isArray(entry.record[10]) &&
        entry.record[10][4] !== null,
    );
  const maximal = manifests.filter((candidate) =>
    manifests.every(
      (other) =>
        sameRef(candidate.ref, other.ref) ||
        !activation.protocol
          .closure(other.ref)
          .some((entry) => sameRef(entry.ref, candidate.ref)),
    ),
  );
  return Object.freeze(
    maximal
      .map((manifest) => {
        const body = manifest.record[10];
        if (!Array.isArray(body) || !Array.isArray(body[4]))
          throw new TypeError("Payload ancestry manifest is invalid.");
        const evidence = byRef.get(encodeRefValue(decodeRefValue(body[4])));
        if (
          evidence === undefined ||
          evidence.record[3] !== "payload-effect-v2" ||
          typeof evidence.record[10][0] !== "string"
        )
          throw new TypeError("Payload ancestry evidence is absent.");
        return evidence.record[10][0];
      })
      .sort(),
  );
}

function syntheticContext(): QualificationEffectContext {
  return Object.freeze({
    actorId: "qualification-synthetic",
    effectId: crypto.randomUUID(),
  });
}

function decodePosition(encoded: string): ImmutableRunIndexPosition {
  const value: unknown = JSON.parse(encoded);
  if (value === null || typeof value !== "object")
    throw new TypeError("Immutable-run position is invalid.");
  const candidate = value as Partial<ImmutableRunIndexPosition>;
  if (
    !Array.isArray(candidate.generation) ||
    (candidate.affinity !== "before" && candidate.affinity !== "after") ||
    !(candidate.left === null || typeof candidate.left === "object") ||
    !(candidate.right === null || typeof candidate.right === "object")
  )
    throw new TypeError("Immutable-run position is invalid.");
  return candidate as ImmutableRunIndexPosition;
}

function decodeRefValue(value: unknown): RecordRef {
  if (
    !Array.isArray(value) ||
    value.length !== 2 ||
    typeof value[0] !== "string" ||
    typeof value[1] !== "string"
  )
    throw new TypeError("Record Ref is invalid.");
  return Object.freeze([value[0], value[1]]);
}

function sameRef(left: RecordRef, right: RecordRef): boolean {
  return left[0] === right[0] && left[1] === right[1];
}
