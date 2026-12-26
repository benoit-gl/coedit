/* global document */
import { expectedLayout } from "./unit10Storage.mjs";
import * as A from "@automerge/automerge";
import { mountIncrementalProseMirrorEditor } from "../editor/incrementalProsemirror.ts";
import {
  alignSelection,
  check,
  equal,
  factory,
  frame,
  now,
} from "./unit10Browser.mjs";
import { seed, target, other, origin } from "./unit10DeferredSeed.mjs";

// Independent of the Node memory probe. One trusted key at a time so that
// the next input cannot supersede the frame attributed to this publication.
export function trial(shape, route, nativeRecordBytes) {
  let carrier = seed(() => factory(undefined, nativeRecordBytes), shape);
  const writer = A.getActorId(carrier.native.document);
  const initial = A.stats(carrier.native.document).numChanges;
  check(
    carrier.native.layout === expectedLayout(nativeRecordBytes),
    "guarded layout",
  );
  const element = document.querySelector("#alice");
  const rows = [];
  let editor,
    pending,
    keyFrame,
    prefix = "";
  const body = "q".repeat(shape.targetUnits);
  function unmount() {
    editor?.unmount();
    element.replaceChildren();
  }
  function reopen() {
    unmount();
    const bytes = carrier.encode();
    const heads = carrier.native.heads();
    const prior = A.getActorId(carrier.native.document);
    const start = now();
    carrier = factory(route === "fresh" ? undefined : writer).load(bytes);
    check(
      carrier.native.layout === expectedLayout(nativeRecordBytes),
      "loaded layout",
    );
    check(equal(heads, carrier.native.heads()), "saved heads");
    check(
      (prior !== A.getActorId(carrier.native.document)) === (route === "fresh"),
      "writer identity",
    );
    mount();
    return now() - start;
  }
  function mount() {
    const apply = carrier.applyOrdinaryChange.bind(carrier);
    carrier.applyOrdinaryChange = (change, revision) => {
      check(
        pending?.keydownAt !== undefined &&
          !pending.publishedAt &&
          change.context.effectId === pending.key,
        "one publication for this key",
      );
      const result = apply(change, revision);
      pending.publishedAt = now();
      keyFrame = frame().then(() => {
        pending.frameAt = now();
        const { view } = editor;
        return (
          view.dom.textContent === prefix + body &&
          view.state.doc.textContent === prefix + body &&
          view.state.selection.anchor === 1 &&
          view.state.selection.head === 1
        );
      });
      return result;
    };
    editor = mountIncrementalProseMirrorEditor({
      element,
      carrier,
      inlineContentId: target,
      origin: origin("writer"),
      nextContext: () => ({ actorId: "writer", effectId: pending.key }),
    });
  }
  function verify(d) {
    check(
      A.stats(d.native.document).numChanges === initial + rows.length,
      "one change per key",
    );
    const payloads = d.snapshot().payloads;
    const value = payloads.get(target);
    check(
      value.text === prefix + body &&
        value.spans.length === 2 &&
        value.spans[0].text === prefix &&
        value.spans[0].origin.kind === "human" &&
        value.spans[0].origin.id === "writer" &&
        value.spans[1].text === body &&
        value.spans[1].origin.kind === "human" &&
        value.spans[1].origin.id === "author",
      "target Origin",
    );
    if (shape.otherUnits)
      check(
        payloads.get(other).text === "z".repeat(shape.otherUnits),
        "unrelated text",
      );
    const effects = [...d.effects().values()]
      .map((e) => e.actorId + "/" + e.effectId)
      .sort();
    check(
      equal(
        effects,
        [
          "author/target",
          ...rows.map(({ key }) => "writer/" + key),
          ...(shape.otherUnits ? ["author/background"] : []),
          ...Array.from({ length: shape.history }, (_, i) => "history/" + i),
        ].sort(),
      ),
      "effects",
    );
  }
  return {
    async prepare(key) {
      let openMs = null;
      if (route === "live") {
        if (!rows.length) mount();
      } else if (route !== "once" || !rows.length) openMs = reopen();
      alignSelection({ editors: new Map([[target, editor]]) }, target, 0);
      await frame();
      check(
        editor.view.hasFocus() && editor.view.dom.textContent === prefix + body,
        "ready",
      );
      pending = { key, openMs };
      keyFrame = undefined;
      prefix = key + prefix;
      element.addEventListener(
        "keydown",
        (event) => {
          check(event.isTrusted && event.key === key, "trusted input");
          pending.keydownAt = now();
        },
        { capture: true, once: true },
      );
    },
    async collect() {
      await frame();
      check(keyFrame && (await keyFrame), "matching first frame");
      check(
        pending.keydownAt <= pending.publishedAt &&
          pending.publishedAt <= pending.frameAt,
        "clock order",
      );
      rows.push(pending);
    },
    finish() {
      unmount();
      verify(carrier);
      const cold = factory().load(carrier.encode());
      check(equal(cold.native.heads(), carrier.native.heads()), "cold heads");
      verify(cold);
      return rows;
    },
  };
}
