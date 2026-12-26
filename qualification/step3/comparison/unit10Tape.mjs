// Each cycle replaces the character at offset 2 and returns the caret
// there. The next cycle starts with the replacement still present.
export function sustainedTape(cycles, target, trackSelection = true) {
  let sequence = 0;
  return Array.from({ length: cycles }, (_, i) => {
    const tail = i ? "ee" : "ue";
    return [
      ["x", "type", "blx" + tail, 3],
      ["y", "type", "blxy" + tail, 4],
      ["Backspace", "backspace", "blx" + tail, 3],
      ["Delete", "forward-delete", "blxe", 3],
      ["ArrowLeft", "select", "blxe", 3, 2],
      ["z", "replace-selection", "blze", 3],
      ["Backspace", "backspace", "ble", 2],
      ["e", "retype", "blee", 3],
      ["ArrowLeft", "move", "blee", 2],
    ].map(([key, op, prefix, anchor, head = anchor]) => ({
      key,
      op,
      prefix,
      target,
      ...(trackSelection ? { selection: [anchor, head] } : {}),
      shift: head !== anchor,
      editing: key !== "ArrowLeft",
      ...(key === "ArrowLeft" ? {} : { effect: "key-" + ++sequence }),
    }));
  }).flat();
}

export const suffix = (count) => " gr" + "!".repeat(count) + "een";

// A later cumulative suffix may already contain the earlier peer edit.
// Do not invent a distinct timestamp or count it as a rejected command.
export function receiptObservations(remote, keys) {
  const late = remote.filter(
    (r) =>
      !(
        keys[0]?.keydownAt < r.receiptAt && r.receiptAt < keys.at(-1)?.keydownAt
      ),
  ).length;
  const missing = remote.filter((r) => r.frameAt === undefined).length;
  const superseded = remote.filter(
    (r, i) =>
      r.frameAt === undefined &&
      remote.slice(i + 1).some((next) => next.frameAt !== undefined),
  ).length;
  return {
    receiptFrames: { late, missing, superseded },
    ...(late || missing
      ? {
          incomplete: true,
          detail: "Incomplete peer overlap or distinct frame observations",
        }
      : {}),
  };
}
