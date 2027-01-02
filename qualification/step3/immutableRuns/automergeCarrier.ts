export {
  type ImmutableRunFixtureScopeV1,
  type ImmutableRunFixtureDestinationV1,
  type ImmutableRunFixtureTransitionV1,
  createYjsImmutableRunCarrierFactory,
} from "../../../src/carrier/regression.js";
import {
  type ImmutableRunFixtureTransitionV1,
  ImmutableRunCarrier,
} from "../../../src/carrier/regression.js";
import { encodeRefValue } from "./warmView.js";
import {
  type StructuralPositionCodec,
  type StructuralPositionOrdering,
} from "../../../src/carrier/index.js";
import { type BlockId } from "../../../src/domain/index.js";
import type {
  IntegratedCarrierQualificationOptions,
  IntegratedDocumentCarrier,
  IntegratedDocumentCarrierFactory,
} from "../integrated/carrier.js";
import {
  AutomergeImmutableRunDocument,
  type ImmutableRunRecovery,
} from "./nativeDocument.js";
import { type TransitionBody } from "./record.js";
import { prepareLiveProjection } from "./liveProjection.js";

class BenchmarkCarrier<Position> extends ImmutableRunCarrier<
  Position,
  AutomergeImmutableRunDocument
> {
  /** Receive a native message without serializing an already synchronized peer. */
  public receiveSyncMessage(
    state: Parameters<AutomergeImmutableRunDocument["stageSync"]>[0],
    message: Parameters<AutomergeImmutableRunDocument["stageSync"]>[1],
  ) {
    this.assertDerivedState();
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
      new BenchmarkCarrier(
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
      new BenchmarkCarrier(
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
