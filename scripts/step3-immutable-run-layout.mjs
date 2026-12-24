import { parseArgs } from "node:util";

/** Selects one qualification layout before either runner creates evidence. */
export function readImmutableRunLayout(args) {
  const { values } = parseArgs({
    args,
    options: { layout: { type: "string", multiple: true } },
    strict: false,
    allowPositionals: true,
  });
  if (values.layout === undefined) return "deferred-pair";
  const [layout] = values.layout;
  if (
    values.layout.length !== 1 ||
    !["deferred-pair", "trie", "packed", "change-message"].includes(layout)
  )
    throw new Error(
      "--layout requires exactly one of deferred-pair, trie, packed, or change-message",
    );
  return layout;
}
