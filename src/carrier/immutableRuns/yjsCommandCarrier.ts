import { type BlockId } from "../../domain/index.js";
import { encodeEffectContext } from "../integrated/effectContext.js";
import { commitRecordV1, type CanonicalRecordEntry } from "./record.js";
const runSourceUnits = 512;

/** Create the shared version-three Yjs command bootstrap. */
export function genesis(root: BlockId, id: string): CanonicalRecordEntry {
  return commitRecordV1([
    "coedit-step3-record",
    1,
    id,
    "manifest",
    ["document"],
    null,
    null,
    ["bootstrap", "bootstrap"],
    id,
    null,
    [
      "genesis",
      root,
      ["settings", 3, runSourceUnits],
      encodeEffectContext({ actorId: "bootstrap", effectId: "bootstrap" }),
    ],
  ]);
}
