// Explicit private entry point for the carrier regression suite.
export {
  WarmNativeView,
  qualificationKind,
  encodeRefValue,
} from "./immutableRuns/warmView.js";
export {
  type ImmutableRunNativeDescriptorV1,
  type ImmutableRunNativeViewV1,
  type ImmutableRunWarmStateV1,
  type ImmutableRunNativeDeltaV1,
  type ImmutableRunCacheReplayV1,
  type PreparedImmutableRunCommandV1,
  type ImmutableRunUuidSourceV1,
  type PrepareImmutableRunApplyV1,
  type ImmutableRunPreparedTransitionScopeV1,
  type ImmutableRunPreparedTransitionV1,
  type PrepareImmutableRunRestoreV1,
  prepareImmutableRunApplyCommandV1,
  prepareImmutableRunRestoreCommandV1,
  type ImmutableRunAuthoredOutputsV1,
  type ImmutableRunColdViewProviderV1,
  type ValidatedImmutableRunCommandsV1,
  validateImmutableRunCommandsV1,
  validateImmutableRunCommandsReferenceV1,
  validateImmutableRunSuffixV1,
} from "./immutableRuns/commands.js";
export {
  type ImmutableRunProjectedOriginV1,
  type ImmutableRunOriginSpanV1,
  type ImmutableRunObservedIntervalV1,
  type ImmutableRunReachedRunV1,
  type ImmutableRunReachedEraseV1,
  type ImmutableRunSourceUnitV1,
  type ImmutableRunGenerationProjectionV1,
  ImmutableRunProtocolV1,
} from "./immutableRuns/protocol.js";
export {
  type RecordKind,
  type OperationCategory,
  type RecordRef,
  type TextScope,
  type EntityScope,
  type DocumentScope,
  type RecordScope,
  type RecordClock,
  type RecordBase,
  type RecordEffect,
  type RecordOrdinal,
  type RecordOrigin,
  type RecordAnchor,
  type ObservedInterval,
  type OperationRow,
  type StructuralOutput,
  type DescriptorOutput,
  type GenesisBody,
  type CommandBody,
  type ManifestBody,
  type TransitionScope,
  type TransitionRelation,
  type SpanMapping,
  type TransitionBoundary,
  type BoundaryMapping,
  type TransitionBody,
  type RecordBody,
  type CanonicalRecordV1,
  type CanonicalRecordEntry,
  type ImmutableRunApplyEnvelopeV1,
  type ImmutableRunPayloadOperationV1,
  encodeRecordV1,
  decodeRecordV1,
  commitRecordV1,
  decodeRecordKeyV1,
  decodeRecordSetV1,
  matchRecordRefV1,
  decodeImmutableRunApplyEnvelopeV1,
  decodeImmutableRunPayloadOperationsV1,
} from "./immutableRuns/record.js";
export { YjsByteStore } from "./immutableRuns/yjsByteStore.js";
export {
  type Observation,
  YjsImmutableRunDocument,
} from "./immutableRuns/yjsNativeDocument.js";
export {
  packYjsCommand,
  joinOf,
  type YjsCommandPacket,
  unpackYjsCommand,
  orderYjsCommands,
  YjsCommandHistory,
} from "./immutableRuns/yjsCommandHistory.js";
export {
  type ImmutableRunIndexWork,
  type ImmutableRunIndexPosition,
  type ImmutableRunPreparedIndexChange,
  type SourceFact,
  ImmutableRunSourceIndex,
} from "./immutableRuns/sourceIndex.js";
export { CommandRegisters } from "./immutableRuns/commandRegisters.js";
export {
  type OriginClaim,
  originClaim,
  OriginIndex,
} from "./immutableRuns/originIndex.js";
export { prepareLiveProjection } from "./immutableRuns/liveProjection.js";
export {
  copyReference,
  readCopyReference,
  type ImmutableRunCopySourceV1,
  verifyOpaqueCopy,
  inferTextCopy,
} from "./immutableRuns/inferredCopy.js";
export {
  type ImmutableRunParagraphRoute,
  resolveImmutableRunParagraphRoute,
} from "./immutableRuns/joinRoute.js";
export {
  type QualificationIndexedWork,
  type QualificationOrdinaryRange,
  type QualificationWorkCounters,
  type IntegratedCarrierQualificationOptions,
  type IntegratedCarrierCandidate,
  type QualificationStableTextPosition,
  type QualificationTextAffinity,
  type IntegratedTextReplacement,
  type IntegratedOpaqueReplacement,
  type IntegratedTextInsertion,
  type IntegratedTextDeletion,
  type IntegratedPayloadChange,
  type IntegratedPlacementChange,
  type IntegratedInlineContentCreation,
  type IntegratedDocumentChange,
  type IntegratedDocumentSnapshot,
  type IntegratedDocumentCarrier,
  type IntegratedNativeLifecycleCapability,
  type IntegratedDocumentCarrierFactory,
} from "./integrated/carrier.js";
export {
  type QualificationOriginEvent,
  type QualificationEffectContext,
  qualificationEffectIdentity,
  encodeEffectContext,
  decodeEffectContext,
} from "./integrated/effectContext.js";
export {
  encodeAppliedEffectEnvelope,
  encodeRestoreEffectEnvelope,
} from "./integrated/effectEnvelope.js";
export {
  captureHistoricalState,
  decodeHistoricalState,
} from "./integrated/historicalState.js";
export { isOrdinaryTextChange } from "./integrated/ordinaryEdit.js";
export {
  type QualificationOriginRecord,
  readOriginCatalog,
  projectOrigins,
} from "./integrated/originCatalog.js";
export {
  type RecordedPayloadEffect,
  type RecordedReplacementAlternative,
  encodePayloadEffect,
} from "./integrated/replacementEvidence.js";
export {
  type QualificationOriginKind,
  type QualificationOrigin,
  type QualificationTextSpan,
  type QualificationPayloadSnapshot,
  isQualificationFineGrainedMediaType,
  assertTextOffset,
  assertTextRange,
  assertQualificationOrigin,
  encodeQualificationOrigin,
} from "./payload/carrier.js";
export {
  STEP3_PRIVATE_CLIPBOARD_TYPE,
  type PrivateClipboardLimits,
  type ClipboardText,
  type EncodedPrivateClipboard,
  encodePrivateClipboard,
  decodePrivateClipboard,
} from "./editor/clipboard.js";
export {
  type EditorTextBuffer,
  sliceAttributedText,
} from "./editor/semanticText.js";
export {
  type FugueStructuralPosition,
  type FugueAllocationContext,
  fuguePositionAllocator,
} from "./structure/fuguePosition.js";
export { genesis } from "./immutableRuns/yjsCommandCarrier.js";
export {
  encodeChangeMessageV1,
  decodeChangeMessageV1,
} from "./immutableRuns/changeMessageRecords.js";
export {
  PACK_WIDTH_V1,
  type PreparedRecordPackV1,
  equalBytes,
  decodeRecordPackV1,
  checkBody,
  type RecordLocation,
  prepare,
  prepareRecordPacksV1,
} from "./immutableRuns/packedRecordStore.js";
export {
  type NativeProjectionStep,
  type ImmutableRunNativeActivationV1,
  ImmutableRunNativePublicationError,
  validateIdentityFacts,
  commandView,
  captureSnapshot,
  sameCaptureSnapshot,
} from "./immutableRuns/nativeDocument.js";
export {
  type ImmutableRunFixtureScopeV1,
  type ImmutableRunFixtureDestinationV1,
  type ImmutableRunFixtureTransitionV1,
  ImmutableRunCarrier,
  createYjsImmutableRunCarrierFactory,
} from "./immutableRuns/runCarrier.js";
export { selectedStore } from "./selected.js";
