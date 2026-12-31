/* global document, performance, requestAnimationFrame, cancelAnimationFrame, MutationObserver, setTimeout */
import { sustainedTape, suffix, receiptObservations } from "./unit10Tape.mjs";

const now = () => performance.now();
const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
const initial = "blue green";
const same = ([a, b], [c, d]) => a === c && b === d;
function check(ok, detail) {
  if (!ok) throw Error(detail);
}

function textarea(host, applied) {
  const element = document.createElement("textarea");
  element.value = initial;
  host.append(element);
  element.addEventListener("input", applied);
  return {
    element,
    text: () => element.value,
    matches: (text) => element.value === text,
    selection() {
      const {
        selectionStart: a,
        selectionEnd: b,
        selectionDirection,
      } = element;
      return selectionDirection === "backward" ? [b, a] : [a, b];
    },
    focus() {
      element.focus();
      element.setSelectionRange(2, 2);
    },
    insert(at) {
      const { selectionStart, selectionEnd, selectionDirection } = element;
      element.setRangeText("!", at, at, "preserve");
      element.setSelectionRange(
        selectionStart,
        selectionEnd,
        selectionDirection,
      );
    },
    destroy: () => element.remove(),
  };
}

async function prosemirror(host, applied) {
  const { EditorView } = await import("prosemirror-view");
  const { EditorState, TextSelection } = await import("prosemirror-state");
  const { qualificationProseMirrorSchema: schema } =
    await import("../editor/prosemirrorAdapter.ts");
  const state = EditorState.create({
    schema,
    doc: schema.node("doc", null, schema.text(initial)),
  });
  const view = new EditorView(host, {
    state,
    dispatchTransaction(tr) {
      view.updateState(view.state.apply(tr));
      if (tr.docChanged && !tr.getMeta("peer")) applied();
    },
  });
  return {
    element: view.dom,
    text: () => view.dom.textContent,
    matches: (text) =>
      view.dom.textContent === text && view.state.doc.textContent === text,
    selection() {
      const s = document.getSelection();
      check(
        view.dom.contains(s.anchorNode) && view.dom.contains(s.focusNode),
        "Lost selection",
      );
      return [
        view.posAtDOM(s.anchorNode, s.anchorOffset),
        view.posAtDOM(s.focusNode, s.focusOffset),
      ];
    },
    focus() {
      view.focus();
      view.dispatch(
        view.state.tr.setSelection(TextSelection.create(view.state.doc, 2)),
      );
    },
    insert(at, [anchor, head]) {
      const tr = view.state.tr.insertText("!", at, at).setMeta("peer", true);
      // Preserve live directed endpoints even before selectionchange updates state.
      view.dispatch(
        tr.setSelection(TextSelection.create(tr.doc, anchor, head)),
      );
    },
    destroy: () => view.destroy(),
  };
}

let session;
async function start({ comparison, sustain, cadence, local, delayed }) {
  session = undefined;
  const control = comparison.carrier;
  check(control === "textarea" || control === "prosemirror", "Unknown control");
  const plan = sustainedTape(sustain);
  const delay = { delivery: delayed ? 220 : 0 };
  const keys = { alice: [] },
    remote = [],
    frameTimes = [],
    errors = [];
  const result = { control, cadence, delay, keys, remote, frameTimes, errors };
  let latest, inbound, raf;
  const host = document.querySelector("#alice");
  const editor = await (control === "textarea" ? textarea : prosemirror)(
    host,
    applied,
  );
  const matches = (row) =>
    (!row.editing || row.appliedAt !== undefined) &&
    editor.matches(row.prefix + suffix(remote.length)) &&
    same(editor.selection(), row.selection);
  function previous() {
    if (!latest) return;
    latest.matched = matches(latest);
    if (!latest.matched)
      errors.push("Text or selection mismatch at key " + keys.alice.length);
  }
  function keydown(e) {
    const spec = plan[keys.alice.length];
    check(
      e.isTrusted && spec?.key === e.key && spec.shift === e.shiftKey,
      "Unexpected key",
    );
    const keydownAt = now();
    previous();
    if (latest && latest.frameAt === undefined) latest.superseded = true;
    latest = { ...spec, keydownAt };
    keys.alice.push(latest);
  }
  function applied() {
    check(
      latest?.editing && latest.appliedAt === undefined,
      "Unexpected local edit",
    );
    latest.appliedAt = now();
    if (keys.alice.length === 1) {
      const start = latest.appliedAt;
      inbound = Promise.allSettled(
        Array.from({ length: local ? 0 : sustain }, async (_, i) => {
          const due =
            start + i * (plan.length / sustain) * cadence + delay.delivery;
          await new Promise((resolve) =>
            setTimeout(resolve, Math.max(0, due - now())),
          );
          check(remote.length === i, "Out of order suffix insertion");
          const receiptAt = now();
          const before = editor.selection();
          const text = editor.text();
          check(text.endsWith(suffix(i)), "Unexpected incoming base");
          editor.insert(text.length - 3, before);
          const after = editor.selection();
          const refreshAt = now();
          check(
            same(before, after) && editor.matches(text.slice(0, -3) + "!een"),
            "Peer disturbed local state",
          );
          remote.push({ due, receiptAt, refreshAt, before, after, index: i });
        }),
      );
    }
    if (control === "textarea") observe(false);
  }
  function observe(isFrame) {
    const at = now();
    if (isFrame) frameTimes.push(at);
    if (latest && latest.frameAt === undefined && matches(latest)) {
      latest.domAt ??= at;
      if (isFrame) {
        latest.frameAt = at;
        latest.feedbackMs = at - latest.keydownAt;
      }
    }
    // A later suffix must never count as a distinct frame for an earlier one.
    const receipt = remote.at(-1);
    if (
      receipt &&
      receipt.frameAt === undefined &&
      editor.text().endsWith(suffix(remote.length))
    ) {
      receipt.domAt ??= at;
      if (isFrame) receipt.frameAt = at;
    }
  }
  function tick() {
    observe(true);
    raf = requestAnimationFrame(tick);
  }
  const observer = new MutationObserver(() => observe(false));
  observer.observe(document.body, {
    childList: true,
    characterData: true,
    subtree: true,
  });
  host.addEventListener("keydown", keydown, true);
  raf = requestAnimationFrame(tick);
  await frame();
  check(
    editor.matches(initial) &&
      editor.element.getBoundingClientRect().height > 0,
    "Control failed to mount",
  );
  session = {
    result,
    async prepare() {
      editor.focus();
      await frame();
      await frame();
      check(same(editor.selection(), [2, 2]), "Wrong initial selection");
      return plan.map(({ key, shift, op, effect }) => ({
        key,
        shift,
        op,
        effect,
      }));
    },
    async finish() {
      check(inbound, "First key did not apply");
      for (const p of await inbound)
        if (p.status === "rejected") errors.push(String(p.reason));
      await frame();
      await frame();
      previous();
      const finalText = editor.text();
      const finalSelection = editor.selection();
      const expected = "blee" + suffix(local ? 0 : sustain);
      cancelAnimationFrame(raf);
      observer.disconnect();
      host.removeEventListener("keydown", keydown, true);
      // The suffix grows monotonically. Check its largest extent outside
      // the measured callback loop so a clipped textarea cannot pass.
      const { scrollHeight, clientHeight, scrollWidth, clientWidth } =
        editor.element;
      const bounds = { scrollHeight, clientHeight, scrollWidth, clientWidth };
      editor.destroy();
      const ok =
        clientHeight > 0 &&
        clientWidth > 0 &&
        scrollHeight <= clientHeight &&
        scrollWidth <= clientWidth &&
        !errors.length &&
        finalText === expected &&
        same(finalSelection, [2, 2]) &&
        keys.alice.length === plan.length &&
        keys.alice.every((k) => k.matched);
      return {
        ...result,
        expected,
        finalText,
        finalSelection,
        bounds,
        status: ok ? "pass" : "fail",
        ...receiptObservations(remote, keys.alice),
      };
    },
  };
  return [];
}
globalThis.unit10 = {
  start,
  prepare: () => session.prepare(),
  finish: () => session.finish(),
  partial: () => session?.result,
};
