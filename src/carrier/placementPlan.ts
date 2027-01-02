import type {
  Block,
  BlockId,
  DocumentId,
  StructuralOperation,
} from "../domain/index.js";
import {
  planStructuralOperationPlacements,
  projectStructuralSnapshot,
  type ProjectedStructuralBlock,
} from "./structure.js";
import type {
  IntegratedDocumentSnapshot,
  IntegratedDocumentChange,
} from "./integrated/carrier.js";
import {
  fuguePositionAllocator as allocator,
  type FugueStructuralPosition,
} from "./structure/fuguePosition.js";

/** Structural intent for a single command. Placement never accepts a caller-supplied position. */
export type BlockChange =
  | Omit<
      Extract<
        StructuralOperation,
        {
          /** Creation intent. */
          kind: "CreateBlock";
        }
      >,
      "tags" | "childrenPresentation"
    >
  | Extract<
      StructuralOperation,
      {
        /** Existing Block intent. */
        kind: "MoveBlock" | "DeleteBlock";
      }
    >;

function flat(snapshot: IntegratedDocumentSnapshot<FugueStructuralPosition>) {
  return {
    rootId: snapshot.rootId,
    entries: [
      { blockId: snapshot.rootId },
      ...[...snapshot.placements].map(([blockId, placement]) => ({
        blockId,
        placement,
      })),
    ],
  };
}

/** Project parentage without exposing allocator keys. */
export function projectBlocks(
  snapshot: IntegratedDocumentSnapshot<FugueStructuralPosition>,
): readonly ProjectedStructuralBlock[] {
  return projectStructuralSnapshot(flat(snapshot), allocator);
}

/** Plan from the current projected tree. The reducer needs only identity and child order here. */
export function planBlocks(
  documentId: DocumentId,
  snapshot: IntegratedDocumentSnapshot<FugueStructuralPosition>,
  operation: BlockChange,
): IntegratedDocumentChange<FugueStructuralPosition> {
  const nodes = new Map<BlockId, Block & { children: Block[] }>();
  for (const { blockId, parentId } of projectBlocks(snapshot)) {
    const block = {
      id: blockId,
      tags: [],
      contents: [],
      children: [],
      childrenPresentation: "sections" as const,
    };
    nodes.set(blockId, block);
    if (parentId) nodes.get(parentId)!.children.push(block);
  }
  const { kind, blockId } = operation;
  if (kind === "DeleteBlock") {
    const target = nodes.get(blockId);
    if (!target || target.id === snapshot.rootId)
      throw new TypeError("Delete requires a live non-root Block.");
    const subtree: Block[] = [target];
    for (const block of subtree)
      for (const child of block.children) subtree.push(child);
    return { deleteBlockIds: subtree.map((block) => block.id) };
  }
  if (kind !== "CreateBlock" && kind !== "MoveBlock")
    throw new TypeError("Unsupported Block intent.");
  const { parentId, index } = operation;
  const intent: StructuralOperation =
    kind === "CreateBlock"
      ? {
          kind,
          blockId,
          parentId,
          index,
          tags: [],
          childrenPresentation: "sections",
        }
      : { kind, blockId, parentId, index };
  const plan = planStructuralOperationPlacements(
    { id: documentId, root: nodes.get(snapshot.rootId)! },
    flat(snapshot),
    intent,
    allocator,
    {
      normalization: { runNonce: crypto.randomUUID() },
      operation: { runNonce: crypto.randomUUID() },
    },
  );
  if (!plan.ok) throw new TypeError(plan.error.message);
  return {
    placements: [...plan.value.normalizations, ...plan.value.placements],
  };
}
