import { parseArgs } from "node:util";

/** Selects one qualification layout before either runner creates evidence. */
export function readImmutableRunLayout(args) {
  const { values } = parseArgs({
    args,
    options: { layout: { type: "string", multiple: true } },
    strict: false,
    allowPositionals: true,
  });
  if (values.layout === undefined) return "trie";
  const [layout] = values.layout;
  if (values.layout.length !== 1 || !["trie", "packed"].includes(layout))
    throw new Error("--layout requires exactly one of trie or packed");
  return layout;
}
