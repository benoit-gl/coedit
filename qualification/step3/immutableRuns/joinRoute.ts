import {
  decodeImmutableRunPayloadOperationsV1,
  type CanonicalRecordEntry,
  type CommandBody,
  type RecordAnchor,
  type RecordRef,
  type SpanMapping,
  type TransitionBody,
  type TransitionScope,
} from "./record.js";

/** Membership of one concurrent insertion in its destination paragraph at a reconciled Version. */
export interface ImmutableRunParagraphRoute {
  /** Original source run, with its unchanged identity and Origin. */
  readonly run: RecordRef;
  /** Authored owner, InlineContent and generation. */
  readonly source: TransitionScope;
  /** Destination owner, InlineContent and generation. */
  readonly destination: TransitionScope;
  /** Destination boundary corresponding to the source predecessor. */
  readonly anchor: NonNullable<RecordAnchor>;
  /** Destination rank maximum at the structural transition, before subsequent typing. */
  readonly transitionMaximum: bigint;
  /** Block liveness token created by this insertion. */
  readonly blockToken: RecordRef;
  /** InlineContent liveness token created by this insertion. */
  readonly inlineToken: RecordRef;
}

interface SourceUnit {
  readonly run: RecordRef;
  readonly offset: number;
}

function sameRef(left: RecordRef, right: RecordRef): boolean {
  return left[0] === right[0] && left[1] === right[1];
}

function sameScope(left: TransitionScope, right: TransitionScope): boolean {
  return (
    left[0] === right[0] && left[1] === right[1] && sameRef(left[2], right[2])
  );
}

function isApply(
  body: CanonicalRecordEntry["record"][10],
): body is CommandBody {
  return body.length === 8 && body[0] === "apply";
}

function isParagraphTransition(
  body: CanonicalRecordEntry["record"][10],
): body is TransitionBody {
  return body[0] === 1 && (body[1] === "merge" || body[1] === "split");
}

function mappedUnit(
  mappings: readonly SpanMapping[],
  source: TransitionScope,
  unit: SourceUnit,
): { scope: TransitionScope; run: RecordRef; offset: number } | undefined {
  const matches = mappings.filter(
    ([scope, run, start, end, , , , , relation]) =>
      relation === "lineage" &&
      sameScope(scope, source) &&
      sameRef(run, unit.run) &&
      unit.offset >= start &&
      unit.offset < end,
  );
  if (matches.length !== 1) return undefined;
  const mapping = matches[0]!;
  return {
    scope: mapping[4],
    run: mapping[5],
    offset: mapping[6] + unit.offset - mapping[2],
  };
}

/**
 * Resolve a sibling single-insertion/paragraph-transition pair at the two original Versions.
 * Both commands must also pass native authored-base, transition and closed-command validation.
 */
export function resolveImmutableRunParagraphRoute(
  structural: Readonly<{
    entry: CanonicalRecordEntry;
    members: readonly CanonicalRecordEntry[];
  }>,
  insertion: typeof structural,
  project: (
    root: RecordRef,
    generation: RecordRef,
  ) => Readonly<{
    maximumCounter: bigint;
    units: readonly Readonly<{ run: RecordRef; offset: number }>[];
  }>,
): ImmutableRunParagraphRoute | undefined {
  const insertBody = insertion.entry.record[10];
  const transitions = structural.members.filter(
    (e) => e.record[3] === "transition-v1",
  );
  const transition = transitions[0]?.record[10];
  if (
    !isApply(insertBody) ||
    transitions.length !== 1 ||
    !transition ||
    !isParagraphTransition(transition) ||
    insertBody[5].length !== 1 ||
    insertBody[5][0]![0] !== "payload" ||
    insertBody[6].length ||
    insertBody[7].length ||
    !sameRef(insertBody[1], transition[2])
  )
    return undefined;

  const evidence = insertion.members.find(
    (e) => e.record[3] === "payload-effect-v2",
  );
  if (typeof evidence?.record[10][2] !== "string") return undefined;
  const operations = decodeImmutableRunPayloadOperationsV1(
    evidence.record[10][2],
  );
  const operation = operations[0]?.operation;
  if (operations.length !== 1 || operation?.kind !== "insert-text")
    return undefined;
  const runs = insertion.members.filter((e) => e.record[3] === "run");
  const run = runs[0];
  const scope = run?.record[4];
  if (
    runs.length !== 1 ||
    !run ||
    scope?.[0] !== "text" ||
    scope[1] !== operation.inlineContentId ||
    run.record[10][1] !== operation.text
  )
    return undefined;
  const source = transition[3].find(
    (s) => s[1] === scope[1] && s[2][0] === scope[2],
  );
  if (!source) return undefined;

  const lives = insertion.members.filter((e) => e.record[3] === "live");
  const block = lives.find(
    (e) => e.record[4][0] === "block" && e.record[4][1] === source[0],
  );
  const inline = lives.find(
    (e) => e.record[4][0] === "inline" && e.record[4][1] === source[1],
  );
  if (lives.length !== 2 || !block || !inline) return undefined;
  const authored = project(insertBody[1], source[2]).units;
  const preceding = authored[operation.offset - 1],
    following = authored[operation.offset];
  if (!preceding || !following) return undefined;
  const anchor = run.record[10][0] as RecordAnchor;
  if (
    !anchor ||
    !sameRef(anchor[0], preceding.run) ||
    anchor[1] !== preceding.offset + 1
  )
    return undefined;
  const left = mappedUnit(transition[5], source, preceding);
  const right = mappedUnit(transition[5], source, following);
  if (!left || !right) return undefined;
  const destination = transition[4].find(
    (scope) => sameScope(scope, left.scope) && sameScope(scope, right.scope),
  );
  if (
    !destination ||
    sameRef(source[2], destination[2]) ||
    (transition[1] === "merge" &&
      (transition[4].length !== 1 ||
        source[0] === destination[0] ||
        source[1] === destination[1]))
  )
    return undefined;

  const projected = project(structural.entry.ref, destination[2]);
  const index = projected.units.findIndex(
    (u) => sameRef(u.run, left.run) && u.offset === left.offset,
  );
  const next = projected.units[index + 1];
  if (
    index < 0 ||
    !next ||
    !sameRef(next.run, right.run) ||
    next.offset !== right.offset
  )
    return undefined;
  return Object.freeze({
    run: run.ref,
    source,
    destination,
    anchor: Object.freeze([left.run, left.offset + 1] as const),
    transitionMaximum: projected.maximumCounter,
    blockToken: block.ref,
    inlineToken: inline.ref,
  });
}
