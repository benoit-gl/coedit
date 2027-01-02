/* global document, window, performance, requestAnimationFrame, cancelAnimationFrame, MutationObserver, indexedDB, crypto, setTimeout */
import {
  sustainedTape,
  suffix,
  receiptObservations,
  tapeOriginId,
} from "./unit10Tape.mjs";
import { expectedLayout } from "./unit10Storage.mjs";
import { frozenPacket } from "./unit10Sync.mjs";
import * as A from "@automerge/automerge";
import { TextSelection } from "prosemirror-state";
import { projectStructuralSnapshot } from "../../../src/carrier/index.ts";
import { mountIncrementalProseMirrorEditor } from "../editor/incrementalProsemirror.ts";
import {
  applyAutomergeImmutableRunFixtureTransitionV1 as transition,
  createAutomergeImmutableRunCarrierFactory,
} from "../immutableRuns/automergeCarrier.ts";

const id = (n) => "ec000000-0000-4000-8000-" + String(n).padStart(12, "0");
const root = id(1);
const left = { blockId: id(2), inlineContentId: id(4) };
const right = { blockId: id(3), inlineContentId: id(5) };
const names = ["alice", "bob"];

const origin = (id) => ({ id, kind: "human" });
const context = (actorId, effectId) => ({ actorId, effectId });
const compare = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const ordering = { compare, comparePrimary: compare };
const factory = (openActor, nativeRecordBytes = false) =>
  createAutomergeImmutableRunCarrierFactory(
    { encode: (x) => x, decode: (x) => x },
    ordering,
    {
      purePositionDecoder: true,
      paragraphRoutingVersion: 3,
      nativeRecordBytes,
      openActor,
    },
  );
const now = () => performance.now();
const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const check = (ok, message) => {
  if (!ok) throw Error("fixture assertion: " + message);
};

function restructure(carrier, split) {
  const dest = (scope, text) => ({
    ...scope,
    mediaType: "text/plain",
    spans: [{ text, origin: origin("seed") }],
  });
  transition(
    carrier,
    split
      ? {
          kind: "split",
          sources: [left],
          destinations: [dest(left, "blue "), dest(right, "green")],
          placements: [
            { blockId: right.blockId, placement: { depth: 1, position: "b" } },
          ],
          context: context("alice", "split"),
        }
      : {
          kind: "merge",
          sources: [left, right],
          destinations: [dest(left, "blue green")],
          deleteBlockIds: [right.blockId],
          context: context("alice", "join"),
        },
  );
}

function unrelatedScope(i) {
  return { blockId: id(100 + 2 * i), inlineContentId: id(101 + 2 * i) };
}

// Attach the trusted authorship event before applying the same edit to
// either byte store. Motions, selections and deletions create no material.
function attributed(change, pair) {
  if (!pair?.integrated || !change.payloads?.some((p) => "origin" in p))
    return change;
  const { actorId, effectId } = change.context;
  const event = origin(tapeOriginId(actorId + "/" + effectId));
  return {
    ...change,
    context: { ...change.context, newOrigin: { ...event, agentId: actorId } },
    payloads: change.payloads.map((p) =>
      "origin" in p ? { ...p, origin: event } : p,
    ),
  };
}

function makeBase(mode, growth, nativeRecordBytes, pair) {
  const positions = pair?.positions(growth.blocks + 1);
  let seed = (pair ?? factory(undefined, nativeRecordBytes)).create(root);
  seed.applyChange(
    attributed(
      {
        context: context("alice", "seed"),
        inlineContents: [left],
        placements: [
          {
            blockId: left.blockId,
            placement: { depth: 1, position: positions?.[0] ?? "a" },
          },
        ],
        payloads: [
          {
            kind: "replace-text",
            inlineContentId: left.inlineContentId,
            mediaType: "text/plain",
            text: "blue green",
            origin: origin("seed"),
          },
        ],
      },
      pair,
    ),
  );
  if (mode === "join") restructure(seed, true);
  for (let i = 0; i < growth.blocks; i++) {
    const scope = unrelatedScope(i);
    seed.applyChange(
      attributed(
        {
          context: context("background", String(i)),
          inlineContents: [scope],
          placements: [
            {
              blockId: scope.blockId,
              placement: {
                depth: 1,
                position:
                  positions?.[i + 1] ?? "u" + String(i).padStart(12, "0"),
              },
            },
          ],
          payloads: [
            {
              kind: "replace-text",
              inlineContentId: scope.inlineContentId,
              mediaType: "text/plain",
              text: "u",
              origin: origin("seed"),
            },
          ],
        },
        pair,
      ),
    );
  }
  const units = growth.precedingUnits ?? 1;
  for (let i = 0; i < growth.history; i++) {
    const inlineContentId = left.inlineContentId;
    seed.applyOrdinaryChange(
      attributed(
        {
          context: context("background", String(i)),
          payloads: [
            i % 2 === 0
              ? {
                  kind: "insert-text",
                  inlineContentId,
                  offset: 1,
                  text: "h".repeat(units),
                  origin: origin("seed"),
                }
              : {
                  kind: "delete-text",
                  inlineContentId,
                  start: 1,
                  end: 1 + units,
                },
          ],
        },
        pair,
      ),
      seed.readOrdinaryTextRange(inlineContentId, 0, 0).revision,
    );
    if (i + 1 < growth.clients) seed = pair.rotate(seed);
  }
  pair?.recordBase(seed, growth);
  return seed.encode();
}

function paragraphs(snapshot) {
  const entries = [...snapshot.blockLiveness]
    .filter(([, live]) => live)
    .map(([blockId]) => ({
      blockId,
      placement: snapshot.placements.get(blockId),
    }));
  return projectStructuralSnapshot({ rootId: root, entries }, ordering)
    .filter(({ blockId }) => blockId !== root)
    .map(({ blockId }) => ({
      blockId,
      inlineContentId:
        [...snapshot.inlineContentOwners].find(
          ([, owner]) => owner === blockId,
        )?.[0] ?? null,
    }));
}

function readPeer(peer) {
  const snap = peer.carrier.snapshot();
  const scopes = paragraphs(snap);
  return {
    scopes,
    payloads: [...snap.payloads]
      .sort(([a], [b]) => compare(a, b))
      .map(([id, p]) => ({
        id,
        text: p.text,
        spans: p.spans.map((s) => [s.text, s.origin.kind, s.origin.id]),
      })),
    rightLive: snap.blockLiveness.get(right.blockId) ?? null,
    dom: [...peer.host.querySelectorAll(".ProseMirror")].map(
      (el) => el.textContent,
    ),
    ordinary: scopes.map(({ inlineContentId }) => {
      const r = peer.carrier.readOrdinaryTextRange(inlineContentId, 0, 0);
      return r
        ? peer.carrier
            .readOrdinaryTextRange(inlineContentId, 0, r.length)
            .spans.map((s) => s.text)
            .join("")
        : null;
    }),
    effects: [...peer.carrier.effects().values()]
      .map((e) => e.actorId + "/" + e.effectId)
      .sort(),
  };
}

function expectation(texts, effects, rightLive, paced = false) {
  const scopes = [left, right].slice(0, texts.length);
  return {
    scopes,
    payloads: texts.map((text, i) => ({
      id: scopes[i].inlineContentId,
      text,
      spans: paced
        ? [
            ["bl", "human", "seed"],
            ["e", "human", "alice"],
            ["e gr", "human", "seed"],
            ["!", "human", "bob"],
            ["een", "human", "seed"],
          ]
        : text
            .split(/(!)/)
            .filter(Boolean)
            .map((t) => [t, "human", t === "!" ? "bob" : "seed"]),
    })),
    rightLive,
    dom: texts,
    ordinary: texts,
    effects: [...effects].sort(),
  };
}

function alignSelection(peer, id, anchor, head = anchor) {
  const view = peer.editors.get(id).view;
  view.focus();
  view.dispatch(
    view.state.tr.setSelection(
      TextSelection.create(view.state.doc, anchor, head),
    ),
  );
}

function render(peer) {
  const scopes = paragraphs(peer.carrier.snapshot());
  const ids = scopes.map((s) => s.inlineContentId);
  for (const [id, editor] of peer.editors) {
    if (!ids.includes(id)) {
      const container = editor.view.dom.parentNode;
      editor.unmount();
      container.remove();
      peer.editors.delete(id);
    }
  }
  for (const id of ids) {
    if (!id) continue;
    let editor = peer.editors.get(id);
    if (editor) editor.refresh();
    else {
      const element = document.createElement("div");
      editor = mountIncrementalProseMirrorEditor({
        element,
        refreshOnFocus: true,
        observeEdit:
          peer.integrated && peer.name === "alice"
            ? (timing, completedAt) => {
                const row = peer.active;
                check(
                  row?.editing &&
                    row.publishedAt !== undefined &&
                    !row.dispatch,
                  "missing or duplicate dispatch",
                );
                row.dispatch = { ...timing, completedAt };
              }
            : undefined,
        carrier: peer.carrier,
        inlineContentId: id,
        // Stage the same event in the editor's forward and inverse slices
        // that the carrier will publish for this gesture.
        get origin() {
          return origin(
            peer.integrated
              ? tapeOriginId(peer.name + "/" + peer.active.effect)
              : peer.name,
          );
        },
        nextContext: () => {
          check(
            peer.active?.editing,
            "ordinary publication without an editing key",
          );
          return context(peer.name, peer.active.effect);
        },
      });
      peer.host.append(element);
      peer.editors.set(id, editor);
      peer.byElement.set(editor.view.dom, [id, editor]);
    }
  }
}

function currentDomSelection(view) {
  const selection = view.dom.ownerDocument.getSelection();
  check(
    selection &&
      view.dom.contains(selection.anchorNode) &&
      view.dom.contains(selection.focusNode),
    "focused editor has no mappable DOM selection",
  );
  return [
    view.posAtDOM(selection.anchorNode, selection.anchorOffset),
    view.posAtDOM(selection.focusNode, selection.focusOffset),
  ];
}

function deliver(s, peer, packet, visible, effects) {
  const trace = {
    receiver: peer.name,
    workload:
      s.mode === "pace" && effects.length === 1
        ? "ordinary-remote-edit"
        : s.mode === "pace"
          ? "ordinary-remote-batch"
          : "structural-reconciliation",
    packetFrozenAt: packet.frozenAt,
    senderPublications: effects.map((effect) => {
      const [name, id] = effect.split("/");
      return {
        effect,
        publishedAt:
          s.peers[name].keys.find((k) => k.effect === id)?.publishedAt ??
          s.structuralPublishedAt,
      };
    }),
    effects,
    byteLength: packet.bytes.byteLength,
    heads: packet.heads,
    receiptAt: now(),
  };
  s.remote.push(trace);
  const active = peer.byElement.get(document.activeElement);
  let stable;
  if (active && s.mode === "pace") {
    const [id, e] = active;
    // A keyboard selection may already be visible before ProseMirror processes
    // selectionchange. Preserve both directed endpoints from the live DOM.
    trace.selection = {
      inlineContentId: id,
      model: [e.view.state.selection.anchor, e.view.state.selection.head],
      dom: currentDomSelection(e.view),
    };
    stable = trace.selection.dom.map((offset) =>
      peer.carrier.createStableTextPosition(id, offset, "before"),
    );
  }
  const delivery = peer.carrier.receiveSyncMessage(packet.state, packet.bytes);
  trace.nativeReceivedAt = delivery.nativeReceivedAt;
  trace.admittedAt = now();
  trace.route = delivery.route;
  check(
    s.pair?.yjs
      ? s.pair.transport(peer.carrier).hasUpdate(packet.bytes)
      : A.hasHeads(peer.carrier.native.document, packet.heads),
    "incoming native heads absent at receipt",
  );
  if (delivery.route === "project") {
    const affected = new Set(delivery.inlineContentIds);
    // Refresh each affected editor once, including the current binding if
    // another paragraph changed its document-wide revision.
    if (active) affected.add(active[0]);
    for (const id of affected) {
      const target = peer.editors.get(id);
      check(target, "projected scope missing");
      target.refresh();
    }
  } else if (delivery.route === "reconcile") render(peer);
  if (stable) {
    const points = stable.map((p) => peer.carrier.resolveStableTextPosition(p));
    check(
      points.every((p) => p !== undefined),
      "cannot recover focused selection at its original source gap",
    );
    alignSelection(peer, active[0], ...points);
    trace.selection.resolved = points;
    trace.selection.restoredDom = currentDomSelection(active[1].view);
    check(
      equal(trace.selection.restoredDom, points),
      "restored DOM selection disagrees with source anchors",
    );
  }
  trace.refreshAt = now();
  s.watch.push({ trace, valid: () => visible(peer) });
}

function indexedRequest(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

// Archive the actual native bytes for each acknowledged local key in the paced
// trials. Persistence runs outside dispatch, independently of the inbound timer.
async function openKeyStore() {
  const request = indexedDB.open("unit10-" + crypto.randomUUID(), 1);
  request.onupgradeneeded = () => request.result.createObjectStore("keys");
  return indexedRequest(request);
}

function automergeChange(peer) {
  // The qualification carrier has no incremental transport getter. Read the
  // just-published native change through the same test seam as the paced archive.
  const doc = peer.carrier.native.document;
  const heads = A.getHeads(doc);
  check(heads.length === 1, "local publication must expose one native head");
  const bytes = A.getLastLocalChange(doc);
  check(bytes, "native change unavailable for delayed persistence");
  return bytes;
}

function persistKey(s, peer, row) {
  const bytes = s.pair?.yjs
    ? s.pair.transport(peer.carrier).lastUpdate()
    : automergeChange(peer);
  if (s.pair) row.updateBytes = bytes.byteLength;
  const due = now() + s.delay.persist;
  const job = (async () => {
    if (s.barrier) await s.barrier.promise;
    await sleep(Math.max(0, due - now()));
    if (s.traceWrites) row.storeStartedAt = now();
    const tx = s.db.transaction("keys", "readwrite");
    const done = new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onabort = () => reject(tx.error);
      tx.onerror = () => reject(tx.error);
    });
    tx.objectStore("keys").put(bytes, peer.name + "/" + row.effect);
    await done;
    row.storedAt = now();
  })();
  s.stores.push(job);
  return bytes;
}

async function openPeer(s, name, expectedTexts) {
  const trace = { peer: name, requestAt: now() };
  const host = document.getElementById(name);
  const loaded = s.pair?.loaded[name];
  const carrier = loaded?.carrier ?? factory().load(s.base);
  trace.actor = loaded?.actor ?? A.getActorId(carrier.native.document);
  const peer = {
    name,
    host,
    carrier,
    integrated: s.pair?.integrated,
    editors: new Map(),
    byElement: new WeakMap(),
    active: null,
    latest: null,
    keys: [],
  };
  s.peers[name] = peer;
  render(peer);
  // Instrument the adapter boundary only for the local renderer diagnostic.
  // Includes encoding and index work inside native.publish, not just the library.
  if (s.traceWrites && name === "alice") {
    const native = carrier.native;
    const publish = native.publish.bind(native);
    native.publish = (command) => {
      const row = peer.active;
      check(
        row?.editing && row.nativeStart === undefined,
        "native publication mismatch",
      );
      row.nativeStart = now();
      const result = publish(command);
      row.nativeEnd = now();
      return result;
    };
  }
  const apply = carrier.applyOrdinaryChange.bind(carrier);
  carrier.applyOrdinaryChange = (change, revision) => {
    const row = peer.active;
    check(
      row && row.effect === change.context.effectId && !row.publishedAt,
      "key/command correlation failed",
    );
    const publication = attributed(change, s.pair);
    if (publication.context.newOrigin) {
      const event = publication.context.newOrigin;
      for (const p of change.payloads)
        if ("origin" in p)
          check(
            p.origin.id === event.id && p.origin.kind === event.kind,
            "editor staged a different Origin",
          );
    }
    if (s.traceWrites) row.applyStartedAt = now();
    const result = apply(publication, revision);
    row.publishedAt = now();
    if (peer.latest && peer.latest !== row && peer.latest.frameAt === undefined)
      peer.latest.superseded = true;
    peer.latest = row;
    const bytes = s.mode === "pace" && persistKey(s, peer, row);
    if (s.sustain && name === "bob") {
      // Freeze one dependent change per packet before the local tape starts.
      if (s.pair?.yjs) s.packets.push({ bytes, frozenAt: now() });
      else {
        const doc = carrier.native.document;
        s.packets.push(frozenPacket(s.previous ?? s.base, doc));
        s.previous = A.save(doc);
      }
    }
    if (s.mode === "pace" && name === "alice" && peer.keys.length === 1) {
      if (s.sustain) {
        s.inbound = schedulePackets(s, peer, row.publishedAt);
        return result;
      }
      s.inbound = (async () => {
        await sleep(s.delay.delivery);
        deliver(
          s,
          peer,
          s.bobPacket,
          (p) =>
            p.editors
              .get(left.inlineContentId)
              .view.dom.textContent.endsWith(" gr!een"),
          s.bobEffects,
        );
        s.bobVisible = true;
      })();
    }
    return result;
  };
  peer.keydown = (e) => {
    if (e.key === "Shift") return;
    const i = peer.keys.length;
    const planned = peer.plan?.[i];
    if (!planned || planned.key !== e.key || !!planned.shift !== e.shiftKey) {
      s.errors.push("unexpected " + name + " key " + e.key + " at " + i);
      return;
    }
    const keydownAt = now();
    if (s.sustain && name === "alice") {
      check(e.isTrusted, "untrusted input");
      checkPrevious(s, peer);
    }
    const row = { ...planned, keydownAt };
    peer.keys.push(row);
    peer.active = row;
    if (row.selection) {
      if (peer.latest && peer.latest.frameAt === undefined)
        peer.latest.superseded = true;
      peer.latest = row;
    }
  };
  peer.host.addEventListener("keydown", peer.keydown, true);
  await frame();
  check(
    equal(
      [...peer.editors.values()].map((e) => e.view.dom.textContent),
      expectedTexts,
    ) &&
      [...peer.editors.values()].every(
        (e) =>
          e.view.editable &&
          e.view.dom.isContentEditable &&
          e.view.dom.getBoundingClientRect().height > 0,
      ),
    "open frame lacks expected editable text",
  );
  trace.frameAt = now();
  trace.ms = trace.frameAt - trace.requestAt;
  if (loaded) {
    trace.mountMs = trace.ms;
    trace.loadMs = loaded.loadMs;
    trace.ms += trace.loadMs;
  }
  s.open.push(trace);
  return peer;
}

// Independently verify the visible result before the next key, including
// revisions that never occupied a distinct frame. Keep those frames missing.
function matchesInput(s, peer, row) {
  const view = peer.editors.get(row.target).view;
  const text = row.prefix + suffix(s.received);
  return (
    (!row.editing || row.publishedAt !== undefined) &&
    view.dom.textContent === text &&
    view.state.doc.textContent === text &&
    equal(currentDomSelection(view), row.selection)
  );
}

function checkPrevious(s, peer) {
  const row = peer.latest;
  if (!row) return;
  row.matched = matchesInput(s, peer, row);
  if (!row.matched)
    s.errors.push("text or selection mismatch at " + peer.keys.length);
}

function schedulePackets(s, peer, start) {
  return Promise.allSettled(
    s.packets.map(async (packet, i) => {
      const due =
        start +
        i * (peer.plan.length / s.sustain) * s.cadence +
        s.delay.delivery;
      await sleep(Math.max(0, due - now()));
      check(s.received === i, "out-of-order packet");
      const ending = suffix(++s.received);
      deliver(
        s,
        peer,
        packet,
        (p) =>
          p.editors
            .get(left.inlineContentId)
            .view.dom.textContent.endsWith(ending),
        [s.bobEffects[i]],
      );
      s.remote.at(-1).due = due;
    }),
  ).then((results) => {
    for (const result of results)
      if (result.status === "rejected") s.errors.push(String(result.reason));
  });
}

function observe(s, isFrame) {
  const at = now();
  for (const peer of Object.values(s.peers)) {
    const row = peer.latest;
    if (!row || row.frameAt !== undefined || row.superseded) continue;
    const editor = peer.editors.get(row.target);
    const expected =
      row.prefix !== undefined
        ? row.prefix + (s.bobVisible ? " gr!een" : " green")
        : row.text;
    if (
      row.selection
        ? matchesInput(s, peer, row)
        : editor?.view.dom.textContent === expected &&
          editor.view.state.doc.textContent === expected
    ) {
      row.domAt ??= at;
      if (isFrame) {
        row.frameAt = at;
        row.feedbackMs = at - row.keydownAt;
      }
    }
  }
  for (const { trace, valid } of s.watch) {
    if (trace.frameAt === undefined && valid()) {
      trace.domAt ??= at;
      if (isFrame) {
        trace.frameAt = at;
        trace.visibilityMs = at - trace.receiptAt;
      }
    }
  }
}

let session;
async function start({
  mode,
  comparison,
  sustain,
  local,
  nativeRecordBytes = false,
  batch = false,
  cadence = 0,
  delayed = false,
  growth = { blocks: 0, history: 0 },
}) {
  session = undefined;
  const pair =
    comparison &&
    (await import("./unit10bBrowser.mjs")).pairedTrial(comparison, factory);
  const build = () => makeBase(mode, growth, nativeRecordBytes, pair);
  const s = {
    pair,
    mode,
    sustain,
    packets: [],
    received: 0,
    cadence,
    delay: { persist: delayed ? 120 : 0, delivery: delayed ? 220 : 0 },
    growth,
    base: pair ? pair.open(build, growth) : build(),
    peers: {},
    errors: [],
    watch: [],
    open: [],
    remote: [],
    stores: [],
    frameIntervals: [],
    frameTimes: [],
    bobVisible: false,
  };
  if (comparison?.traceWrites) {
    check(
      pair.integrated &&
        sustain &&
        local &&
        !delayed &&
        ["normal", "held"].includes(comparison.traceWrites),
      "invalid storage diagnostic",
    );
    s.traceWrites = comparison.traceWrites;
    if (s.traceWrites === "held") s.barrier = Promise.withResolvers();
  }
  session = s;
  if (mode === "pace") s.db = await openKeyStore();
  const texts = mode === "join" ? ["blue ", "green"] : ["blue green"];
  for (let i = 0; i < growth.blocks; i++) texts.push("u");
  for (const name of names) {
    await openPeer(s, name, texts);
    check(
      pair?.yjs ||
        s.peers[name].carrier.native.layout ===
          expectedLayout(nativeRecordBytes),
      "loaded peer layout",
    );
  }
  const observer = new MutationObserver(() => observe(s, false));
  observer.observe(document.body, {
    childList: true,
    characterData: true,
    subtree: true,
  });
  let last;
  function sample() {
    const at = now();
    if (s.sustain) s.frameTimes.push(at);
    if (last !== undefined) s.frameIntervals.push(at - last);
    last = at;
    observe(s, true);
    s.raf = requestAnimationFrame(sample);
  }
  s.observer = observer;
  s.raf = requestAnimationFrame(sample);
  const { alice, bob } = s.peers;
  if (mode !== "pace") {
    restructure(alice.carrier, mode === "split");
    s.structuralPublishedAt = now();
    render(alice);
  }
  const scope = mode === "join" ? right : left;
  bob.plan = [
    {
      key: "!",
      editing: true,
      effect: "offline-insert",
      target: scope.inlineContentId,
      text: mode === "join" ? "gr!een" : "blue gr!een",
    },
  ];
  if (batch && mode === "pace") {
    // Same visible punctuation as the single-edit control, but six more
    // native changes with authored dependencies and overlapping anchors.
    const corrections = [
      ["a", "a"],
      ["b", "ab"],
      ["c", "abc"],
      ["Backspace", "ab"],
      ["Backspace", "a"],
      ["Backspace", ""],
    ];
    bob.plan.unshift(
      ...corrections.map(([key, middle], i) => ({
        key,
        editing: true,
        effect: "correction-" + (i + 1),
        target: scope.inlineContentId,
        text: "blue gr" + middle + "een",
      })),
    );
  }
  if (sustain) {
    bob.plan = Array.from({ length: local ? 0 : sustain }, (_, i) => ({
      key: "!",
      editing: true,
      effect: "insert-" + i,
      target: left.inlineContentId,
      text: "blue" + suffix(i + 1),
    }));
  }
  s.bobEffects = bob.plan.map(({ effect }) => "bob/" + effect);
  alignSelection(bob, scope.inlineContentId, mode === "join" ? 2 : 7);
  return bob.plan.map(({ key }) => key);
}

async function prepare() {
  const s = session,
    { alice, bob } = s.peers;
  await frame();
  await frame();
  check(
    bob.keys.length === bob.plan.length &&
      bob.keys.every((k) => k.publishedAt !== undefined) &&
      (!bob.plan.length ||
        bob.editors.get(bob.plan.at(-1).target).view.dom.textContent ===
          bob.plan.at(-1).text),
    "Bob keyboard did not publish the expected corrections",
  );
  if (!s.sustain)
    s.bobPacket = frozenPacket(s.base, bob.carrier.native.document);
  const privateEffects =
    s.mode === "join" ? ["alice/seed", "alice/split"] : ["alice/seed"];
  if (s.mode === "pace") {
    // Preserve the paired experiment's edit-only frame observer.
    alice.plan = sustainedTape(
      s.sustain ?? 1,
      left.inlineContentId,
      !!s.sustain,
    );
    alignSelection(alice, left.inlineContentId, 2);
    return alice.plan.map(({ key, shift, op, effect }) => ({
      key,
      shift,
      op,
      effect,
    }));
  }
  const texts = s.mode === "split" ? ["blue ", "gr!een"] : ["blue gr!een"];
  s.expected = expectation(
    texts,
    [...privateEffects, "alice/" + s.mode, "bob/offline-insert"],
    s.mode === "split",
  );
  // Both packets are frozen while their authors still hold private branches.
  const alicePacket = frozenPacket(s.base, alice.carrier.native.document);
  s.privateBranches = names.map((name) => readPeer(s.peers[name]));
  s.privateExpected = [
    expectation(
      s.mode === "split" ? ["blue ", "green"] : ["blue green"],
      [...privateEffects, "alice/" + s.mode],
      s.mode === "split",
    ),
    expectation(
      s.mode === "split" ? ["blue gr!een"] : ["blue ", "gr!een"],
      [...privateEffects, "bob/offline-insert"],
      s.mode === "split" ? null : true,
    ),
  ];
  const visible = (p) =>
    equal(
      [...p.host.querySelectorAll(".ProseMirror")].map((e) => e.textContent),
      texts,
    );
  deliver(s, alice, s.bobPacket, visible, ["bob/offline-insert"]);
  deliver(s, bob, alicePacket, visible, ["alice/" + s.mode]);
  return [];
}

async function finish() {
  const s = session,
    { alice, bob } = s.peers;
  if (s.mode === "pace") {
    check(s.inbound, "local burst did not start inbound delivery");
    await s.inbound;
    if (s.sustain) {
      await frame();
      await frame();
      checkPrevious(s, alice);
    }
    const edits = alice.plan
      .filter((k) => k.editing)
      .map((k) => "alice/" + k.effect);
    s.expected = expectation(
      ["blee gr!een"],
      ["alice/seed", ...s.bobEffects, ...edits],
      null,
      true,
    );
    if (s.sustain) {
      const count = s.bobEffects.length;
      const expected = "blee" + suffix(count);
      s.expected.dom = [expected];
      s.expected.ordinary = [expected];
      const payload = s.expected.payloads[0];
      payload.text = expected;
      if (count) payload.spans[3][0] = "!".repeat(count);
      else payload.spans.splice(2, 3, ["e green", "human", "seed"]);
    }
    if (s.pair?.integrated) {
      const spans = s.expected.payloads[0].spans;
      for (const span of spans) if (span[2] === "seed") span[2] = "alice/seed";
      spans[1][2] = edits.at(-1);
      if (s.bobEffects.length)
        spans.splice(3, 1, ...s.bobEffects.map((id) => ["!", "human", id]));
    }
    // Include all unrelated paragraphs in both DOM and model oracles.
    for (let i = 0; i < s.growth.blocks; i++) {
      const scope = unrelatedScope(i);
      s.expected.scopes.push(scope);
      s.expected.payloads.push({
        id: scope.inlineContentId,
        text: "u",
        spans: [
          ["u", "human", s.pair?.integrated ? "background/" + i : "seed"],
        ],
      });
    }
    if (s.pair?.integrated)
      for (const payload of s.expected.payloads)
        for (const span of payload.spans) span[2] = tapeOriginId(span[2]);
    const extra = Array(s.growth.blocks).fill("u");
    s.expected.dom = [...s.expected.dom, ...extra];
    s.expected.ordinary = [...s.expected.ordinary, ...extra];
    for (let i = 0; i < s.growth.blocks + s.growth.history; i++)
      s.expected.effects.push("background/" + i);
    s.expected.effects.sort();
    // The sustained interval isolates the typing receiver. The paired
    // seven-edit trial above remains the return-path qualification.
    if (!s.sustain) {
      const alicePacket = frozenPacket(s.base, alice.carrier.native.document);
      deliver(
        s,
        bob,
        alicePacket,
        (p) =>
          p.editors.get(left.inlineContentId).view.dom.textContent ===
          "blee gr!een",
        edits,
      );
    }
    if (s.barrier) check(s.releasedAt, "diagnostic storage still held");
    await Promise.all(s.stores);
    const storedKeys = await indexedRequest(
      s.db.transaction("keys").objectStore("keys").getAllKeys(),
    );
    if (!equal(storedKeys, [...edits, ...s.bobEffects].sort()))
      s.errors.push("IndexedDB native key change set mismatch");
    if (s.pair) {
      const values = await indexedRequest(
        s.db.transaction("keys").objectStore("keys").getAll(),
      );
      const journal = new Map(storedKeys.map((key, i) => [key, values[i]]));
      s.pair.updates = [...s.bobEffects, ...edits].map((key) =>
        journal.get(key),
      );
    }
    s.db.close();
    await indexedRequest(indexedDB.deleteDatabase(s.db.name));
  }
  await frame();
  await frame();
  cancelAnimationFrame(s.raf);
  s.observer.disconnect();
  // Check before catch-up remounts or refreshes the editor. A successful
  // carrier replay alone cannot verify the local attribution index.
  if (s.pair?.integrated) {
    check(
      alice.keys.every((row) => row.editing === Boolean(row.dispatch)),
      "incomplete edit dispatch timings",
    );
    const id = left.inlineContentId;
    const spans = (xs) =>
      xs.map(({ text, origin }) => [text, origin.kind, origin.id]);
    for (const peer of [alice, bob]) {
      const editor = peer.editors.get(id);
      const end = editor.view.state.doc.content.size;
      const current = peer.carrier.readOrdinaryTextRange(id, 0, end);
      check(
        current?.length === end &&
          equal(spans(editor.read(0, end)), spans(current.spans)),
        "mounted Origin index diverged before catch-up",
      );
    }
  }
  if (s.pair) await s.pair.catchUp(s, render, frame);
  const receivers = s.sustain && !s.pair ? ["alice"] : names;
  const observed = receivers.map((name) => readPeer(s.peers[name]));
  const checks = Object.fromEntries(
    receivers.map((name, i) => [name, equal(observed[i], s.expected)]),
  );
  // Replay is an untimed oracle. Compare the durable representation against
  // the same independently derived expectations as the mounted projection.
  checks.reopened = receivers.every((name) => {
    const peer = s.peers[name];
    const reopened = s.pair
      ? s.pair.reopen(peer)
      : factory().load(peer.carrier.encode());
    s.pair?.checkOrigins(reopened);
    const { dom, ...actual } = readPeer({ ...peer, carrier: reopened });
    const { dom: expectedDom, ...expected } = s.expected;
    return equal(actual, expected) && equal(dom, expectedDom);
  });
  if (s.pair) {
    const recovered = s.pair.recover(s.base);
    s.pair.checkOrigins(recovered);
    checks.journalRecovery = equal(
      readPeer({ ...alice, carrier: recovered }),
      s.expected,
    );
  }
  if (s.privateExpected)
    checks.privateBranches = equal(s.privateBranches, s.privateExpected);
  checks.writersRetained = names.every(
    (name, i) =>
      (s.pair?.writer(s.peers[name].carrier) ??
        A.getActorId(s.peers[name].carrier.native.document)) ===
      s.open[i].actor,
  );
  if (!s.sustain)
    checks.remoteFrames =
      s.remote.length === 2 && s.remote.every((r) => r.frameAt !== undefined);
  if (s.sustain) {
    const keys = alice.keys;
    checks.keySequence =
      keys.length === alice.plan.length && keys.every((k) => k.matched);
    checks.ordinaryProjection =
      s.remote.length === s.bobEffects.length &&
      s.remote.every((r) => r.route === "project");
  } else if (s.mode === "pace") {
    const keys = alice.keys;
    checks.ordinaryProjection = s.remote[0]?.route === "project";
    checks.batchProjection = s.remote[1]?.route === "project";
    checks.keySequence =
      keys.length === alice.plan.length &&
      keys.filter((k) => k.editing).every((k) => k.publishedAt !== undefined);
    const received = s.remote[0].receiptAt;
    checks.deliveryDuringBurst =
      keys.some((k) => k.keydownAt < received) &&
      keys.some((k) => k.keydownAt > received);
  }
  const keys = Object.fromEntries(
    names.map((name) => [name, s.peers[name].keys]),
  );
  for (const peer of Object.values(s.peers)) {
    peer.host.removeEventListener("keydown", peer.keydown, true);
    for (const editor of peer.editors.values()) editor.unmount();
    peer.host.replaceChildren();
  }
  const digest = await crypto.subtle.digest("SHA-256", s.base);
  return {
    mode: s.mode,
    ...(s.traceWrites
      ? { traceWrites: s.traceWrites, releasedAt: s.releasedAt }
      : {}),
    cadence: s.cadence,
    delay: s.delay,
    checks,
    ...(s.sustain ? receiptObservations(s.remote, alice.keys) : {}),
    semanticChecks: Object.fromEntries(
      receivers.map((name, i) => [
        name,
        Object.fromEntries(
          Object.entries(s.expected).map(([field, want]) => [
            field,
            equal(observed[i][field], want),
          ]),
        ),
      ]),
    ),
    status:
      Object.values(checks).every(Boolean) && !s.errors.length
        ? "pass"
        : "fail",
    expected: s.expected,
    observed,
    privateExpected: s.privateExpected,
    privateBranches: s.privateBranches,
    baseBytes: s.base.length,
    baseSha256: [...new Uint8Array(digest)]
      .map((n) => n.toString(16).padStart(2, "0"))
      .join(""),
    nativeActors: s.open.map((o) => o.actor),
    nativeLayout: s.pair?.yjs
      ? "yjs-command-bytes"
      : alice.carrier.native.layout,
    comparison: s.pair?.report,
    open: s.open,
    remote: s.remote,
    keys,
    errors: s.errors,
    frameIntervals: s.frameIntervals,
    ...(s.sustain ? { frameTimes: s.frameTimes } : {}),
  };
}
// Keep observations made before a failed return, storage read or cold replay.
function partial() {
  if (!session?.pair) return;
  const { peers, remote, open, frameTimes, errors, pair } = session;
  return {
    keys: { alice: peers.alice?.keys, bob: peers.bob?.keys },
    remote,
    open,
    frameTimes,
    errors,
    comparison: pair.report,
  };
}
// Release inside the end marker task so trace transfer cannot delay the drain.
function releaseWrites() {
  if (!session.barrier) return;
  check(!session.releasedAt, "diagnostic storage already released");
  session.releasedAt = now();
  session.barrier.resolve();
}
window.unit10 = { start, prepare, finish, partial, releaseWrites };

// Share the same mounted editor, stable selection and delivery instrumentation
// with the opt-in continuation probe.
export {
  alignSelection,
  check,
  deliver,
  equal,
  factory,
  frame,
  left,
  makeBase,
  now,
  readPeer,
  render,
};
