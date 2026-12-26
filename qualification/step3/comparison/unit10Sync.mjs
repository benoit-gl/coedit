import * as A from "@automerge/automerge";

// Synchronize two unedited views of the common base first. The next native
// message carries precisely the frozen sender branch against this peer state.
export function frozenPacket(base, authored) {
  const docs = [A.load(base), A.load(base)];
  const states = [A.initSyncState(), A.initSyncState()];
  for (let round = 0; round < 12; round++) {
    let count = 0;
    for (const src of [0, 1]) {
      const dst = 1 - src;
      const [next, packet] = A.generateSyncMessage(docs[src], states[src]);
      states[src] = next;
      if (packet) {
        [docs[dst], states[dst]] = A.receiveSyncMessage(
          docs[dst],
          states[dst],
          packet,
        );
        count++;
      }
    }
    if (!count) {
      const [, packet] = A.generateSyncMessage(authored, states[0]);
      if (!packet) throw Error("native sync produced no branch packet");
      return {
        bytes: packet.slice(),
        frozenAt: globalThis.performance.now(),
        state: states[1],
        heads: A.getHeads(authored),
      };
    }
  }
  throw Error("native sync base handshake did not quiesce");
}
