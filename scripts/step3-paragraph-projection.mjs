/** Cold, read-only qualification of one concurrent insertion across a paragraph transition. */

function unsupported(reason) {
  throw new TypeError(`Unsupported paragraph delivery: ${reason}`);
}

function sameRef(a, b) {
  return a[0] === b[0] && a[1] === b[1];
}

function only(values, what) {
  if (values.length !== 1) unsupported(`expected exactly one ${what}`);
  return values[0];
}

// A historical split shared by both parents does not make a later plain
// delete/edit conflict a paragraph join. Look for a transition on just one side.
function crossesTransition(join, protocol) {
  const sets = join.record[10][0].map((parent) => {
    const transitions = protocol
      .closure(parent)
      .filter((e) => e.record[3] === "transition-v1");
    return new Set(transitions.map((e) => e.key));
  });
  return sets.some((s) => [...s].some((key) => !sets.every((t) => t.has(key))));
}

function commandMembers(command, entry) {
  return command.record[10][5].flatMap((row) => row[2].map(entry));
}

function readInsertion(command, entry) {
  const [, base, , , evidence, operations, structural, descriptors] =
    command.record[10];
  if (
    operations.length !== 1 ||
    operations[0][0] !== "payload" ||
    structural.length ||
    descriptors.length ||
    evidence === null
  ) {
    unsupported("expected a single ordinary payload operation");
  }
  const op = only(
    JSON.parse(entry(evidence).record[10][2]),
    "payload operation",
  );
  if (op.kind !== "insert-text") unsupported("expected an ordinary insertion");
  const members = commandMembers(command, entry);
  const run = only(
    members.filter((e) => e.record[3] === "run"),
    "inserted run",
  );
  const lives = members.filter((e) => e.record[3] === "live");
  if (members.length !== 3 || lives.length !== 2)
    unsupported("unexpected insertion members");
  const [anchor, text, [kind, id]] = run.record[10];
  if (
    anchor === null ||
    run.record[4][1] !== op.inlineContentId ||
    !sameRef(run.record[6][0], base) ||
    text !== op.text
  ) {
    unsupported("expected a committed insertion at an interior source gap");
  }
  return { op, anchor, run, lives, text, origin: { kind, id } };
}

function mapUnit(unit, source, mappings) {
  const row = only(
    mappings.filter(
      ([scope, run, start, end, , , , , relation]) =>
        relation === "lineage" &&
        scope[0] === source[0] &&
        scope[1] === source[1] &&
        sameRef(scope[2], source[2]) &&
        sameRef(run, unit.run) &&
        start <= unit.offset &&
        unit.offset < end,
    ),
    "lineage mapping for a neighboring unit",
  );
  return { scope: row[4], run: row[5], offset: row[6] + unit.offset - row[2] };
}

function matchesUnit(unit, point) {
  return unit.offset === point.offset && sameRef(unit.run, point.run);
}

// Fold UTF-16 source units into attributed text, preserving an exact Origin
// for each unit. The inserted text can contain more than one UTF-16 unit.
function materialize(payload, units) {
  const spans = [];
  for (const { text, origin } of units) {
    const previous = spans.at(-1);
    if (
      previous &&
      previous.origin.id === origin.id &&
      previous.origin.kind === origin.kind
    ) {
      previous.text += text;
    } else {
      spans.push({ text, origin });
    }
  }
  return { ...payload, spans, text: spans.map((span) => span.text).join("") };
}

/**
 * Materialize an immutable-run activation and its corresponding native snapshot.
 * This experiment interprets original run records at a joined frontier. It
 * creates no record, changes no native token, and provides no writable index.
 */
export function projectParagraphDelivery(activation, snapshot) {
  const { protocol, provider, root } = activation;
  const records = protocol.closure(root);
  const crossed = records.filter(
    (e) => e.record[3] === "join" && crossesTransition(e, protocol),
  );
  if (!crossed.length) return snapshot;
  const join = only(crossed, "concurrent transition frontier");
  if (!sameRef(join.ref, root))
    unsupported("later commands on a routed frontier");
  const byRef = new Map(records.map((e) => [JSON.stringify(e.ref), e]));
  const entry = (ref) => {
    const found = byRef.get(JSON.stringify(ref));
    if (!found) unsupported("missing exact record in the selected frontier");
    return found;
  };

  const branches = join.record[10][0].map(entry);
  if (
    branches.length !== 2 ||
    !branches.every(
      (c) => c.record[3] === "manifest" && c.record[10][0] === "apply",
    ) ||
    !sameRef(branches[0].record[10][1], branches[1].record[10][1])
  ) {
    unsupported("expected two direct sibling commands");
  }
  const transitionCommand = only(
    branches.filter((c) =>
      commandMembers(c, entry).some((e) => e.record[3] === "transition-v1"),
    ),
    "transition command",
  );
  const transition = only(
    commandMembers(transitionCommand, entry).filter(
      (e) => e.record[3] === "transition-v1",
    ),
    "transition",
  ).record[10];
  const [, kind, sourceRoot, sources, , mappings] = transition;
  if (kind !== "split" && kind !== "merge")
    unsupported("expected split or join");
  const editCommand = branches.find((c) => c !== transitionCommand);
  const edit = readInsertion(editCommand, entry);
  const authored = provider.authoredBase(editCommand.ref);
  if (!sameRef(authored.semanticRoot, sourceRoot))
    unsupported("insertion and transition have different bases");
  const source = only(
    sources.filter(
      ([block, inline, generation]) =>
        block === authored.view.ownerOf(edit.op.inlineContentId) &&
        inline === edit.op.inlineContentId &&
        generation[0] === edit.run.record[4][2],
    ),
    "edited transition source",
  );
  const original = protocol.projectGeneration(
    authored.semanticRoot,
    source[2],
  ).units;
  const offset = edit.op.offset;
  if (
    offset <= 0 ||
    offset >= original.length ||
    !matchesUnit(original[offset - 1], {
      run: edit.anchor[0],
      offset: edit.anchor[1] - 1,
    })
  ) {
    unsupported("insertion lacks two neighbors at its authored anchor");
  }
  const before = mapUnit(original[offset - 1], source, mappings);
  const after = mapUnit(original[offset], source, mappings);
  const [block, inline, generation] = before.scope;
  if (
    after.scope[0] !== block ||
    after.scope[1] !== inline ||
    !sameRef(after.scope[2], generation)
  ) {
    unsupported("gap crosses a paragraph boundary");
  }

  const view = provider.view(root);
  const descriptor = view.descriptorOf(inline);
  if (
    view.ownerOf(inline) !== block ||
    descriptor?.kind !== "text" ||
    !sameRef(descriptor.generation, generation) ||
    snapshot.payloads.get(inline)?.kind !== "text"
  ) {
    unsupported("mapped destination is no longer selected");
  }
  const destination = protocol.projectGeneration(root, generation).units;
  const index = destination.findIndex((unit) => matchesUnit(unit, before));
  if (
    index < 0 ||
    index + 1 >= destination.length ||
    !matchesUnit(destination[index + 1], after)
  ) {
    unsupported("mapped neighbors are no longer adjacent");
  }
  const result = {
    ...snapshot,
    placements: new Map(snapshot.placements),
    blockLiveness: new Map(snapshot.blockLiveness),
    inlineContentOwners: new Map(snapshot.inlineContentOwners),
    payloads: new Map(snapshot.payloads),
  };

  // Only the insertion's own two liveness contributions follow its text. An
  // independent placement, edit or existing unretired token keeps its scope live.
  for (const [entity, oldId, newId] of [
    ["block", source[0], block],
    ["inline", source[1], inline],
  ]) {
    const token = only(
      edit.lives.filter(
        (e) => e.record[4][0] === entity && e.record[4][1] === oldId,
      ),
      `source ${entity} live token for the insertion`,
    );
    if (oldId === newId) continue;
    const lives = view.liveTokens(entity, oldId);
    if (!lives.some((live) => sameRef(live, token.ref)))
      unsupported("source live token already retired");
    if (lives.some((live) => !sameRef(live, token.ref))) continue;
    if (entity === "block") {
      result.blockLiveness.set(oldId, false);
      result.placements.delete(oldId);
    } else {
      result.inlineContentOwners.delete(oldId);
      result.payloads.delete(oldId);
    }
  }
  for (const [id, owner] of result.inlineContentOwners) {
    if (result.blockLiveness.get(owner)) continue;
    result.inlineContentOwners.delete(id);
    result.payloads.delete(id);
  }

  // If the original generation is still selected and independently live,
  // omit only the units of the transferred run there. Other material survives.
  if (source[1] !== inline && result.payloads.has(source[1])) {
    const selected = view.descriptorOf(source[1]);
    if (selected?.kind === "text" && sameRef(selected.generation, source[2])) {
      const units = protocol.projectGeneration(root, selected.generation).units;
      result.payloads.set(
        source[1],
        materialize(
          result.payloads.get(source[1]),
          units.filter((unit) => !sameRef(unit.run, edit.run.ref)),
        ),
      );
    }
  }
  result.payloads.set(
    inline,
    materialize(snapshot.payloads.get(inline), [
      ...destination.slice(0, index + 1),
      edit,
      ...destination.slice(index + 1),
    ]),
  );
  return result;
}
