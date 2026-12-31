import { expect, it } from "vitest";
import {
  parseBlockId,
  parseInlineContentId,
} from "../../../src/domain/index.js";
import { projectOrigins } from "../integrated/originCatalog.js";
import {
  commandByteFactory,
  yjsCommandByteFactory,
} from "./commandByteFixture.js";
const root = parseBlockId("97000000-0000-4000-8000-000000000001");
const id = parseInlineContentId("97000000-0000-4000-8000-000000000002");
const seedOrigin = { id: "seed", kind: "human" } as const;
const origin = { id: "event", kind: "human" } as const;
const text = "😀\r\n**[A\u0301](link)**\uFE0F\nकिताब 한글";
for (const factory of [commandByteFactory, yjsCommandByteFactory]) {
  it.each(['TeXt/PlAiN; Charset="UTF-8"', "TEXT/Markdown; variant=CommonMark"])(
    factory.candidate +
      " preserves %s across editing and refuses malformed mixed inputs without consuming attribution",
    (mediaType) => {
      const carrier = factory.create(root);
      const replace = {
        kind: "replace-text",
        inlineContentId: id,
        text,
        mediaType,
        origin,
      } as const;
      carrier.applyChange({
        context: {
          actorId: "writer",
          effectId: "seed",
          newOrigin: { ...seedOrigin, agentId: "writer" },
        },
        inlineContents: [{ blockId: root, inlineContentId: id }],
        payloads: [{ ...replace, origin: seedOrigin }],
      });
      const context = {
        actorId: "writer",
        effectId: "edit",
        newOrigin: { ...origin, agentId: "writer" },
      };
      const insert = {
        kind: "insert-text",
        inlineContentId: id,
        offset: text.length,
        text: "!",
        origin,
      } as const;
      const encoded = carrier.encode();
      const before = projectOrigins(carrier);
      for (const invalid of [
        { ...replace, mediaType: "text/plain; a=b; A=c" },
        { ...replace, mediaType: "text/plain; ;charset=UTF-8" },
        { ...replace, mediaType: "application/example" },
        { ...replace, text: "\uD800" },
        { ...insert, text: "\uDC00" },
        { ...insert, offset: 1 },
        { kind: "delete-text", inlineContentId: id, start: 0, end: 1 } as const,
        {
          kind: "replace-opaque",
          inlineContentId: id,
          mediaType,
          bytes: Uint8Array.of(0),
          origin,
        } as const,
      ]) {
        expect(() =>
          carrier.applyChange({ context, payloads: [insert, invalid] }),
        ).toThrow();
        expect(carrier.encode()).toEqual(encoded);
        expect(projectOrigins(carrier)).toEqual(before);
      }
      carrier.applyChange({ context, payloads: [insert] });
      const { snapshot, origins } = projectOrigins(
        factory.load(carrier.encode()),
      );
      expect(origins.size).toBe(2);
      expect(snapshot.payloads.get(id)).toEqual({
        kind: "text",
        mediaType,
        text: text + "!",
        spans: [
          { text, origin: seedOrigin },
          { text: "!", origin },
        ],
      });
    },
  );
}
