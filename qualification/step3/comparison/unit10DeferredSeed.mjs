// Shared inputs for the guarded editor work and mounted feedback probes.
const id = (i) => "eb000000-0000-4000-8000-" + String(i).padStart(12, "0");
const root = id(1),
  target = id(2),
  other = id(3),
  block = id(4);
const origin = (id) => ({ kind: "human", id });
const fill = (id) => (id === target ? "q" : "z");
const replacement = (inlineContentId, size) => ({
  kind: "replace-text",
  inlineContentId,
  text: fill(inlineContentId).repeat(size),
  mediaType: "text/plain",
  origin: origin("author"),
});

function seed(factory, { targetUnits, otherUnits, history }) {
  const d = factory().create(root);
  if (otherUnits)
    d.applyChange({
      context: { actorId: "author", effectId: "background" },
      inlineContents: [{ blockId: block, inlineContentId: other }],
      placements: [{ blockId: block, placement: { depth: 1, position: "a" } }],
      payloads: [replacement(other, otherUnits)],
    });
  // Alternating edits leave exactly the same visible unrelated text.
  for (let k = 0; k < history; k++) {
    const operation =
      k % 2 === 0
        ? {
            kind: "insert-text",
            inlineContentId: other,
            offset: 0,
            text: "h",
            origin: origin("history"),
          }
        : { kind: "delete-text", inlineContentId: other, start: 0, end: 1 };
    d.applyOrdinaryChange(
      {
        context: { actorId: "history", effectId: String(k) },
        payloads: [operation],
      },
      d.readOrdinaryTextRange(other, 0, 0).revision,
    );
  }
  d.applyChange({
    context: { actorId: "author", effectId: "target" },
    inlineContents: [{ blockId: root, inlineContentId: target }],
    payloads: [replacement(target, targetUnits)],
  });
  return d;
}

export { root, block, other, target, origin, seed };
