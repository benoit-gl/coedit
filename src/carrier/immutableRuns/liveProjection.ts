import {
  type InlineContentId,
  parseInlineContentId,
} from "../../domain/index.js";
import { decodeEffectContext } from "../integrated/effectContext.js";
import { isOrdinaryTextChange } from "../integrated/ordinaryEdit.js";
import {
  prepareImmutableRunApplyCommandV1,
  type ImmutableRunWarmStateV1,
  type ImmutableRunNativeViewV1,
  type PreparedImmutableRunCommandV1,
} from "./commands.js";
import { OriginIndex } from "./originIndex.js";
import {
  decodeImmutableRunPayloadOperationsV1,
  type CanonicalRecordEntry,
  type CommandBody,
  type ObservedInterval,
  type RecordAnchor,
  type RecordOrigin,
  type RecordRef,
} from "./record.js";
import type {
  ImmutableRunSourceIndex,
  ImmutableRunPreparedIndexChange,
  SourceFact,
} from "./sourceIndex.js";
import type { NativeProjectionStep } from "./nativeDocument.js";

function fineCommand(entry: CanonicalRecordEntry): CommandBody | undefined {
  const body = entry.record[10];
  if (
    entry.record[3] !== "manifest" ||
    body.length !== 8 ||
    body[0] !== "apply" ||
    body[6].length ||
    body[7].length ||
    body[5].some((row) => row[0] !== "payload")
  )
    return;
  return body;
}

// The closed record codec has already checked these tuples, including clocks,
// reference syntax and interval bounds. Only read source facts for this target.
function facts(
  entries: readonly CanonicalRecordEntry[],
  generation: string,
  receiver?: ImmutableRunSourceIndex,
) {
  const result: SourceFact[] = [];
  for (const { ref, record } of entries) {
    if (
      record[4][0] !== "text" ||
      (record[3] !== "run" && record[3] !== "erase")
    )
      continue;
    const local = record[4][2] === generation;
    if (!local && !receiver?.hasRoutedRuns) continue;
    const clock = record[5]!;
    const rank = { counter: BigInt(clock[0]), replicaUuid: clock[1] };
    if (record[3] === "run") {
      // A concurrent source edit can already appear at a mapped gap in
      // this receiver's index, yet be absent from the author's base.
      if (!local) {
        const routed = receiver?.routedRun(ref);
        if (routed) result.push(routed);
        continue;
      }
      const [anchor, source, origin] = record[10] as readonly [
        RecordAnchor,
        string,
        RecordOrigin,
      ];
      result.push({
        ...rank,
        run: ref,
        source,
        origin: { kind: origin[0], id: origin[1] },
        anchor: anchor && { run: anchor[0], sourceEndOffset: anchor[1] },
      });
    } else if (record[3] === "erase") {
      const observed = record[10][0] as readonly ObservedInterval[];
      const intervals = local
        ? observed
        : observed.filter(([run]) => receiver?.routedRun(run));
      if (!intervals.length) continue;
      result.push({
        ...rank,
        erase: ref,
        intervals: intervals.map(([run, start, end]) => ({ run, start, end })),
      });
    }
  }
  return result;
}

// Ordinary changes can only add live tokens to already live scopes. Ownership,
// descriptor and replacement base are therefore unchanged along this suffix.
function targets(
  view: ImmutableRunNativeViewV1,
  root: RecordRef,
): ImmutableRunNativeViewV1 {
  return {
    root,
    rootBlockId: view.rootBlockId,
    ownerOf: (id) => view.ownerOf(id),
    descriptorOf: (id) => view.descriptorOf(id),
    isInlineLive: (id) => view.isInlineLive(id),
    isBlockLive: (id) => view.isBlockLive(id),
    effectRoot: (actor, effect) => view.effectRoot(actor, effect),
    ...(view.checkOrigin && { checkOrigin: view.checkOrigin.bind(view) }),
    hasInlineIdentity: (id) => view.hasInlineIdentity(id),
    hasBlockIdentity: (id) => view.hasBlockIdentity(id),
    liveTokens: () => {
      throw new Error("Ordinary text cannot retire live tokens.");
    },
  };
}

interface PlannedEdit {
  readonly id: InlineContentId;
  readonly index: ImmutableRunSourceIndex;
  readonly apply: () => PreparedImmutableRunCommandV1 | undefined;
}

// Decode each target once before entering its index journal. Ownership,
// liveness and generation are stable for the whole ordinary packet.
function planEdit(
  state: ImmutableRunWarmStateV1,
  resolve: (key: string) => CanonicalRecordEntry | undefined,
  packet: NativeProjectionStep,
): PlannedEdit | undefined {
  const body = fineCommand(packet.manifest);
  if (!body || !body[4]) return;
  const lookup = new Map(
    packet.entries.map((entry) => [JSON.stringify(entry.ref), entry]),
  );
  const context = lookup.get(JSON.stringify(body[2]));
  const evidence = lookup.get(JSON.stringify(body[4]));
  const encoded = context?.record[10][0];
  const operations = evidence?.record[10][2];
  if (
    context?.record[3] !== "context" ||
    evidence?.record[3] !== "payload-effect-v2" ||
    typeof encoded !== "string" ||
    typeof operations !== "string"
  )
    return;
  const payloads = decodeImmutableRunPayloadOperationsV1(operations).map(
    (row) => row.operation,
  );
  const id = payloads[0]?.inlineContentId;
  if (
    !id ||
    !isOrdinaryTextChange({ payloads }) ||
    payloads.some((p) => p.inlineContentId !== id)
  )
    return;
  const descriptor = state.view.descriptorOf(parseInlineContentId(id));
  if (descriptor?.kind !== "text") return;
  const generation = descriptor.generation[0];
  const index = state.sourceIndexes.get(generation);
  if (!index) return;

  const other: CanonicalRecordEntry[] = [];
  for (const root of packet.concurrent) {
    const entry = resolve(JSON.stringify(root));
    if (!entry) return;
    if (entry.record[3] === "join") continue;
    const concurrent = fineCommand(entry);
    if (!concurrent) return;
    for (const row of concurrent[5])
      for (const ref of row[2]) other.push(resolve(JSON.stringify(ref))!);
  }
  const concurrent = facts(other, generation, index);
  const incoming = facts(
    body[5].flatMap((row) =>
      row[2].map((ref) => lookup.get(JSON.stringify(ref))!),
    ),
    generation,
  );
  // Use authored IDs in operation order, independent of pack or trie order.
  const ids = [
    packet.manifest.ref,
    ...body[5].flatMap((row) => row[2]),
    body[2],
    body[4],
    body[3],
  ];
  return {
    index,
    id,
    apply: () => {
      let cursor = 0;
      // An older writer may have partitioned a legal insertion differently.
      // A mismatch only disqualifies this shortcut. The original bytes must
      // still pass the full staged oracle before they can be published.
      let command: PreparedImmutableRunCommandV1;
      try {
        command = index.atDependency(concurrent, () =>
          prepareImmutableRunApplyCommandV1({
            state: {
              ...state,
              view: targets(state.view, body[1]),
              replicaUuid: incoming[0]?.replicaUuid ?? state.replicaUuid,
            },
            context: decodeEffectContext(encoded),
            change: { payloads },
            positionCodec: {
              encode: () => {
                throw new Error("Unexpected placement.");
              },
              decode: () => {
                throw new Error("Unexpected placement.");
              },
            },
            uuids: { nextUuid: () => ids[cursor++]![0] },
          }),
        );
      } catch (error) {
        if (error instanceof TypeError || error instanceof RangeError) return;
        throw error;
      }
      if (
        command.entries.length !== lookup.size ||
        command.entries.some(
          (e) => lookup.get(JSON.stringify(e.ref))?.canonical !== e.canonical,
        )
      )
        return;
      // Merge the original anchors and observed erasures into the preview.
      // The author's ordinal offsets alone would erase concurrent insertions.
      index.integrate(incoming, concurrent);
      return command;
    },
  };
}

/**
 * Prepare one atomic projection of an ordinary native packet. Commands for
 * each target share one reversible preview. Reconstruct each authored gap
 * against the packet prefix, then restore every index before publication.
 * An unsupported command sends the entire packet to staged reconciliation.
 */
export function prepareLiveProjection(
  state: ImmutableRunWarmStateV1,
  known: ReadonlyMap<string, CanonicalRecordEntry>,
  packet: {
    readonly commands: readonly NativeProjectionStep[];
    readonly joins: readonly CanonicalRecordEntry[];
  },
):
  | {
      /** Commands to adopt in native dependency order. */
      readonly commands: readonly PreparedImmutableRunCommandV1[];
      /** Affected editor bindings, once each. */
      readonly ids: readonly InlineContentId[];
      /** One staged replay per touched generation. */
      readonly patches: readonly ImmutableRunPreparedIndexChange<boolean>[];
    }
  | undefined {
  const staged = new Map<string, CanonicalRecordEntry>();
  const resolve = (key: string) => staged.get(key) ?? known.get(key);
  for (const join of packet.joins) staged.set(JSON.stringify(join.ref), join);
  const targets = new Map<
    ImmutableRunSourceIndex,
    { position: number; edit: PlannedEdit }[]
  >();
  const ids = new Set<InlineContentId>();
  for (const [position, step] of packet.commands.entries()) {
    const edit = planEdit(state, resolve, step);
    if (!edit) return;
    for (const entry of step.entries)
      staged.set(JSON.stringify(entry.ref), entry);
    const edits = targets.get(edit.index) ?? [];
    edits.push({ position, edit });
    targets.set(edit.index, edits);
    ids.add(edit.id);
  }

  const commands: PreparedImmutableRunCommandV1[] = [];
  const patches: ImmutableRunPreparedIndexChange<boolean>[] = [];
  for (const [index, edits] of targets) {
    const patch = index.stage(() => {
      for (const { position, edit } of edits) {
        const command = edit.apply();
        if (!command) return false;
        commands[position] = command;
      }
      return true;
    });
    if (!patch.value) return;
    patches.push(patch);
  }
  // Each target was previewed against the same committed index. Two edits
  // in the packet must not reserve one ID even across different targets.
  if (commands.length > 1) {
    const pending = new OriginIndex();
    for (const command of commands) pending.add(command.originClaim);
  }
  return { commands, ids: [...ids], patches };
}
