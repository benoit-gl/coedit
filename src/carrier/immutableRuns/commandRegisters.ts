import type { ImmutableRunNativeDescriptorV1 } from "./commands.js";
import type { ImmutableRunProtocolV1 } from "./protocol.js";
import type {
  CanonicalRecordEntry,
  DescriptorOutput,
  RecordRef,
} from "./record.js";
import { encodeRefValue } from "./warmView.js";

interface Write {
  readonly root: RecordRef;
  readonly rank: string;
  readonly value: DescriptorOutput | string;
}

type Registers = ReadonlyMap<string, readonly Write[]>;

function descriptor(write: Write): ImmutableRunNativeDescriptorV1 {
  const output = write.value;
  if (typeof output === "string")
    throw new TypeError("Expected a payload descriptor.");
  const replacementEffectId = write.rank || undefined;
  return output[0] === "text"
    ? {
        kind: "text",
        mediaType: output[2],
        generation: output[3],
        replacementEffectId,
      }
    : {
        kind: "opaque",
        mediaType: output[2],
        bytes: output[3],
        origin: { kind: output[4][0], id: output[4][1] },
        replacementEffectId,
      };
}

/**
 * Select the greatest serialized actor/effect pair among
 * causally maximal writes. A fine edit leaves its generation's rank alone.
 * Keep every maximal write at intermediate joins. A successor can supersede
 * the current winner on one branch while another alternative remains live.
 */
export class CommandRegisters {
  readonly #roots = new Map<string, Registers>();
  readonly #protocol: ImmutableRunProtocolV1;
  readonly #entries: Map<string, CanonicalRecordEntry>;

  public constructor(protocol: ImmutableRunProtocolV1) {
    this.#protocol = protocol;
    this.#entries = new Map(
      protocol.canonicalEntries.map((e) => [encodeRefValue(e.ref), e]),
    );
    const createdBlocks = new Set<string>();
    for (const root of protocol.causalRoots) {
      const key = encodeRefValue(root);
      const { record } = this.#entries.get(key)!;
      const body = record[10];
      if (record[3] === "join") {
        this.#roots.set(key, this.#join(body[0] as readonly RecordRef[]));
      } else if (body[0] === "genesis") {
        this.#roots.set(key, new Map());
      } else if (
        body.length === 8 &&
        (body[0] === "apply" || body[0] === "restore")
      ) {
        const previous = this.#at(body[1]);
        if (!body[6].length && !body[7].length) {
          this.#roots.set(key, previous);
          continue;
        }
        const next = new Map(previous);
        const rank = JSON.stringify(record[7]);
        for (const output of body[6]) {
          if (output[0] === "block-delete") continue;
          const field = output[0] + ":" + output[1];
          // Placement registers survive retirement. Two independent first
          // placements cannot name the same Block, even after a later move.
          if (output[0] === "placement" && !previous.has(field)) {
            if (createdBlocks.has(output[1]))
              throw new TypeError(
                "Block identity has multiple creation facts.",
              );
            createdBlocks.add(output[1]);
          }
          next.set(field, [{ root, rank, value: output[2] }]);
        }
        for (const output of body[7])
          next.set("payload:" + output[1], [{ root, rank, value: output }]);
        this.#roots.set(key, next);
      } else throw new TypeError("Unknown register root.");
    }
  }

  #at(root: RecordRef): Registers {
    const value = this.#roots.get(encodeRefValue(root));
    if (!value) throw new TypeError("Missing causal register state.");
    return value;
  }

  #join(parents: readonly RecordRef[]): Registers {
    const merged = new Map<string, readonly Write[]>();
    for (const parent of parents) {
      for (const [key, incoming] of this.#at(parent)) {
        const prior = merged.get(key);
        if (!prior || prior === incoming) {
          merged.set(key, incoming);
          continue;
        }
        const all = new Map(
          [...prior, ...incoming].map((w) => [encodeRefValue(w.root), w]),
        );
        const maximal = new Map(all);
        for (const [id, write] of all)
          for (const entry of this.#protocol.closure(write.root)) {
            if (entry.record[3] !== "manifest") continue;
            const ancestor = encodeRefValue(entry.ref);
            if (ancestor !== id) maximal.delete(ancestor);
          }
        merged.set(
          key,
          [...maximal.values()].sort((a, b) =>
            a.rank > b.rank ? -1 : a.rank < b.rank ? 1 : 0,
          ),
        );
      }
    }
    return merged;
  }

  /** Read the live generation, including the empty replacement base of a restore. */
  public descriptors(
    root: RecordRef,
  ): ReadonlyMap<string, ImmutableRunNativeDescriptorV1> {
    const outputs = new Map<string, ImmutableRunNativeDescriptorV1>();
    for (const [key, writes] of this.#at(root)) {
      if (!key.startsWith("payload:")) continue;
      const write = writes[0]!;
      const value = descriptor(write);
      const restored =
        this.#entries.get(encodeRefValue(write.root))!.record[10][0] ===
        "restore";
      outputs.set(
        key.slice("payload:".length),
        restored ? { ...value, replacementEffectId: undefined } : value,
      );
    }
    return outputs;
  }

  /** Placement and immutable ownership fields encoded inside a Yjs command. */
  public structural(
    root: RecordRef,
    kind: "placement" | "inline-create",
  ): ReadonlyMap<string, string> {
    const result = new Map<string, string>();
    for (const [key, writes] of this.#at(root)) {
      if (!key.startsWith(kind + ":")) continue;
      const value = writes[0]!.value;
      if (typeof value !== "string")
        throw new TypeError("Expected a structural field.");
      result.set(key.slice(kind.length + 1), value);
    }
    return result;
  }
}
