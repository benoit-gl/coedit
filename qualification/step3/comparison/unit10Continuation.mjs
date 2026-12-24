/* global document */
import * as A from "@automerge/automerge";
import { captureHistoricalState } from "../integrated/historicalState.ts";
import { frozenPacket } from "./unit10Sync.mjs";
import {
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
} from "./unit10Browser.mjs";

const id = left.inlineContentId;
const native = (p) => p.native.document;
const load = (bytes) => factory().load(bytes);

function insert(bytes, name, offset, text) {
  const p = load(bytes);
  p.applyOrdinaryChange(
    {
      context: { actorId: name, effectId: "edit" },
      payloads: [
        {
          kind: "insert-text",
          inlineContentId: id,
          offset,
          text,
          origin: { kind: "human", id: name },
        },
      ],
    },
    p.readOrdinaryTextRange(id, 0, 0).revision,
  );
  return p;
}

// Count native binding entries from receipt through the next publication.
// Include the operation on the backend even when the call throws.
function instrument(carrier) {
  const backend = Object.getPrototypeOf(A.getBackend(native(carrier)));
  const descriptors = new Map();
  let counts = {};
  function restore() {
    for (const [name, d] of descriptors)
      Object.defineProperty(backend, name, d);
  }
  try {
    for (const name of [
      "fork",
      "materialize",
      "receiveSyncMessage",
      "getChangesMeta",
      "getDecodedChangeByHash",
      "getChanges",
      "save",
      "applyChanges",
    ]) {
      const d = Object.getOwnPropertyDescriptor(backend, name);
      check(typeof d?.value === "function", name);
      descriptors.set(name, d);
      Object.defineProperty(backend, name, {
        ...d,
        value: function (...args) {
          counts[name] = (counts[name] ?? 0) + 1;
          const result = d.value.apply(this, args);
          if (name === "getChanges")
            counts.returnedChanges =
              (counts.returnedChanges ?? 0) + result.length;
          return result;
        },
      });
    }
    return {
      take() {
        const result = counts;
        counts = {};
        return result;
      },
      restore,
    };
  } catch (e) {
    restore();
    throw e;
  }
}

const state = (p) => ({ ...A.stats(native(p)), heads: p.native.heads() });
const visible = (peer, text) => {
  const view = peer.editors.get(id).view;
  return view.dom.textContent === text && view.state.doc.textContent === text;
};
const beforeText = "Ablue greenZ",
  remoteText = "Ablue gr!eenZ",
  localText = "Abxlue gr!eenZ";
let finishTrial;
export async function start({ history, scenario }) {
  const seed = makeBase("pace", { history, blocks: 0 });
  const a = insert(seed, "left", 0, "A");
  const b = insert(seed, "right", 10, "Z");
  const pair = A.save(A.merge(A.load(a.encode()), A.load(b.encode())));
  const capture = scenario === "version";
  const base = capture ? pair : seed;
  const sender = insert(base, "bob", capture ? 8 : 7, "!");
  const packet = frozenPacket(base, native(sender));
  const requested = now();
  const carrier = load(pair);
  const opened = now();
  const host = document.getElementById("alice");
  const peer = {
    name: "alice",
    host,
    carrier,
    editors: new Map(),
    byElement: new WeakMap(),
  };
  const s = {
    mode: "pace",
    remote: [],
    watch: [],
    peers: { bob: { keys: [] } },
  };
  check(carrier.native.heads().length === 2, "reopened pair");
  const token = capture ? carrier.captureHistoricalState() : undefined;
  const saved = carrier.encode();
  const before = state(carrier);
  render(peer);
  alignSelection(peer, id, 2);
  await frame();
  check(visible(peer, beforeText), "reopened editor");
  const key = { effect: "next", editing: true };
  host.addEventListener(
    "keydown",
    (e) => {
      check(e.key === "x", "unexpected key");
      peer.active = key;
      key.keydownAt = now();
    },
    { capture: true, once: true },
  );
  let localFrame;
  const apply = carrier.applyOrdinaryChange.bind(carrier);
  carrier.applyOrdinaryChange = (change, revision) => {
    check(
      key.keydownAt !== undefined && key.publishedAt === undefined,
      "one editing command",
    );
    const result = apply(change, revision);
    key.publishedAt = now();
    // Arm in the page before returning to ProseMirror. The browser may
    // paint before the driver finishes keyup or requests the results.
    localFrame = frame().then(() => {
      key.frameAt = now();
      return visible(peer, localText);
    });
    return result;
  };
  const probe = instrument(carrier);
  let arrival, after;
  try {
    deliver(s, peer, packet, (p) => visible(p, remoteText), ["bob/edit"]);
    arrival = probe.take();
    await frame();
    const remote = s.remote[0];
    remote.frameAt = now();
    remote.visibilityMs = remote.frameAt - remote.receiptAt;
    check(
      s.watch[0].valid() && equal(remote.selection?.restoredDom, [2, 2]),
      "arrival and caret",
    );
    check(arrival.receiveSyncMessage === 1, "one native receive");
    after = state(carrier);
    probe.take();
    finishTrial = async () => {
      try {
        key.collectedAt = now();
        check(localFrame && (await localFrame), "first local frame");
        const local = probe.take();
        probe.restore();
        check(
          visible(peer, localText) && key.publishedAt !== undefined,
          "local edit visible",
        );
        const final = state(carrier);
        check(final.numChanges === after.numChanges + 1, "one local change");
        check(final.heads.length === 1, "linear continuation");
        const cold = load(carrier.encode());
        const union = load(
          A.save(A.merge(A.load(saved), A.load(sender.encode()))),
        );
        check(
          equal(union.native.heads(), after.heads),
          "independent cold settlement",
        );
        const live = readPeer(peer);
        check(equal(live, readPeer({ ...peer, carrier: cold })), "cold reopen");
        check(
          equal(live.ordinary, [localText]) && equal(live.dom, [localText]),
          "ordinary and DOM",
        );
        check(
          equal(live.payloads[0].spans, [
            ["A", "human", "left"],
            ["b", "human", "seed"],
            ["x", "human", "alice"],
            ["lue gr", "human", "seed"],
            ["!", "human", "bob"],
            ["een", "human", "seed"],
            ["Z", "human", "right"],
          ]),
          "Origin spans",
        );
        check(
          equal(
            live.effects,
            [
              "alice/seed",
              "alice/next",
              "left/edit",
              "right/edit",
              "bob/edit",
              ...Array.from({ length: history }, (_, i) => "background/" + i),
            ].sort(),
          ),
          "effects",
        );
        if (token) {
          const canonical = (snapshot) =>
            captureHistoricalState(snapshot, {
              encode: (x) => x,
              decode: (x) => x,
            });
          const expected = canonical(load(pair).snapshot());
          for (const p of [carrier, cold, union])
            check(
              canonical(p.materializeHistoricalState(token)) === expected,
              "retained material",
            );
        }
        return {
          openMs: opened - requested,
          packetBytes: packet.bytes.length,
          before,
          after,
          final,
          arrival,
          local,
          remote,
          key,
        };
      } finally {
        probe.restore();
        for (const editor of peer.editors.values()) editor.unmount();
        host.replaceChildren();
      }
    };
  } catch (e) {
    probe.restore();
    throw e;
  }
}
export function finish() {
  return finishTrial();
}
