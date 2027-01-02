import { tapeOriginId } from "./unit10Tape.mjs";
import { fuguePositionAllocator } from "../structure/fuguePosition.ts";
import { createAutomergeImmutableRunCarrierFactory } from "../immutableRuns/automergeCarrier.ts";
import { selectedStore } from "../../../src/carrier/regression.ts";
import { commandByteOptions } from "../immutableRuns/commandByteFixture.ts";
import { projectOrigins } from "../integrated/originCatalog.ts";
import * as A from "@automerge/automerge";
import {
  createYjsCommandCarrier,
  loadYjsCommandCarrier,
} from "../immutableRuns/yjsCommandCarrier.ts";

const now = () => globalThis.performance.now();
const bases = new Map();

function totalBytes(updates) {
  return updates.reduce((sum, bytes) => sum + bytes.byteLength, 0);
}

/**
 * Opt-in hooks for a matched sustained trial. Cache only the serialized base
 * across repetitions in this page. Open two fresh, independent writable views
 * every time and assign roles by native writer ID before mounting.
 */
export function pairedTrial(
  { carrier, aliceFirst, integrated = false },
  factory,
) {
  const yjs = carrier === "yjs";
  const source = integrated
    ? yjs
      ? selectedStore
      : createAutomergeImmutableRunCarrierFactory(
          fuguePositionAllocator,
          fuguePositionAllocator,
          commandByteOptions,
        )
    : yjs
      ? { create: createYjsCommandCarrier, load: loadYjsCommandCarrier }
      : factory(undefined, "all");
  const { create, load } = source;
  const transport = (c) => (integrated ? c.native : c);
  const writer = (c) =>
    yjs ? transport(c).writerId() : A.getActorId(c.native.document);
  const stats = (c) =>
    yjs
      ? transport(c).storageStats()
      : { clients: A.stats(c.native.document).numActors };
  const report = {
    carrier,
    aliceFirst,
    reopened: {},
    ...(integrated ? { integrated, allocator: "fugue" } : {}),
  };

  return {
    yjs,
    integrated,
    transport,
    report,
    writer,
    create,
    positions(count) {
      if (!integrated) return;
      const allocation = fuguePositionAllocator.allocateRun({
        count,
        context: { runNonce: "ae000000-0000-4000-8000-000000000001" },
      });
      if (!allocation.ok) throw Error("Fugue fixture allocation failed");
      return allocation.value;
    },
    checkOrigins(c) {
      if (!integrated) return;
      const { origins } = projectOrigins(c);
      for (const record of origins.values()) {
        const [agent, effect] = JSON.parse(record.createdBy);
        if (
          record.agentId !== agent ||
          record.id !== tapeOriginId(agent + "/" + effect)
        )
          throw Error("Origin catalog does not match the creating effect");
      }
    },
    rotate(c) {
      if (!yjs || integrated) return load(c.encode());
      c.rotateWriter();
      return c;
    },
    recordBase(seed, growth) {
      report.base = stats(seed);
      if (report.base.clients !== growth.clients)
        throw Error("Unexpected number of retained native writers");
    },
    open(build, growth) {
      const key = JSON.stringify([carrier, integrated, growth]);
      const start = now();
      report.reused = bases.has(key);
      if (!report.reused)
        bases.set(key, { bytes: build(), stats: report.base });
      const base = bases.get(key);
      report.base = base.stats;
      report.setupMs = now() - start;
      function openOne() {
        const before = now();
        const carrier = load(base.bytes);
        return { carrier, loadMs: now() - before, actor: writer(carrier) };
      }
      const pair = [openOne(), openOne()];
      const [a, b] = pair.map(({ actor }) => (yjs ? Number(actor) : actor));
      if (a === b) throw Error("Peers must have different writer IDs");
      if (a < b !== aliceFirst) pair.reverse();
      this.loaded = { alice: pair[0], bob: pair[1] };
      return base.bytes;
    },

    // Outside the input interval, catch up the other mounted writer from
    // Alice's stored Yjs updates or Automerge's complete encoded document.
    async catchUp(s, render, frame) {
      const { alice, bob } = s.peers;
      report.journalBytes = totalBytes(this.updates);
      const start = now();
      const updates = yjs
        ? this.updates.slice(s.bobEffects.length)
        : [alice.carrier.encode()];
      const sent = now();
      for (const bytes of updates) {
        if (yjs) bob.carrier.receiveSyncMessage(undefined, bytes);
        else bob.carrier.mergeEncoded(bytes);
      }
      const merged = now();
      render(bob);
      await frame();
      const visible = now();
      report.catchUp = {
        bytes: totalBytes(updates),
        packets: updates.length,
        prepareMs: sent - start,
        mergeMs: merged - sent,
        toFrameMs: visible - sent,
      };
    },
    reopen(peer) {
      const start = now();
      const bytes = peer.carrier.encode();
      const encoded = now();
      const cold = load(bytes);
      report.reopened[peer.name] = {
        encodeMs: encoded - start,
        bytes: bytes.length,
        loadMs: now() - encoded,
        storage: stats(peer.carrier),
      };
      return cold;
    },

    // Replay the actual IndexedDB values against the pre-burst checkpoint
    // in causal order (Bob's private branch, then Alice's observed branch).
    recover(base) {
      const start = now();
      let cold;
      if (yjs) {
        cold = load(base);
        for (const bytes of this.updates)
          cold.receiveSyncMessage(undefined, bytes);
      } else {
        const [doc] = A.applyChanges(A.load(base), this.updates);
        cold = load(A.save(doc));
      }
      report.recoveryMs = now() - start;
      return cold;
    },
  };
}
