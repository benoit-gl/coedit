import { expect, it } from "vitest";
import { CollaborativeDocument } from "../../src/carrier/index.js";
import { parseBlockId, parseInlineContentId } from "../../src/domain/index.js";

it("admits exact browser UTF-8 bytes, retries admission and falls back on private read overflow", () => {
  const root = parseBlockId(crypto.randomUUID());
  const id = parseInlineContentId(crypto.randomUUID());
  const doc = CollaborativeDocument.create(root);
  const request = { actorId: "author", effectId: "seed", availableBytes: 6 };
  const mediaType = 'Text/Markdown; charset="UTF-8"';
  const bytes = new TextEncoder().encode("\uFEFF😀");
  const batch = {
    create: [{ blockId: root, inlineContentId: id }],
    edits: [
      { kind: "replace-raw" as const, inlineContentId: id, mediaType, bytes },
    ],
  };
  const base = doc.encode();
  expect(() => doc.apply({ ...request, availableBytes: 5 }, batch)).toThrow(
    /capacity/u,
  );
  expect(doc.encode()).toEqual(base);
  doc.apply(request, batch);
  const token = doc.capture();
  const fragment = doc.copy(token, id, 1, 3);
  const limits = {
    maxEncodedLength: fragment.privateText.length,
    maxSpans: 1,
    maxTextLength: 2,
  };
  for (const [key, budget] of Object.entries(limits)) {
    const peer = doc.clone();
    peer.paste({ ...request, effectId: "paste" }, id, 0, fragment, {
      ...limits,
      [key]: budget - 1,
    });
    expect(peer.origins().size).toBe(2);
    expect(peer.clone().raw(token, id)).toEqual({ mediaType, bytes });
  }
  doc.paste({ ...request, effectId: "paste" }, id, 0, fragment, limits);
  expect(doc.clone().origins().size).toBe(1);
});
