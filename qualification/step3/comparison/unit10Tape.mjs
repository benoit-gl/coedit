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
