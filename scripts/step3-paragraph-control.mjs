import assert from "node:assert/strict";
import { isDeepStrictEqual as equal } from "node:util";

// Recommit a single altered member and every reference to it in the manifest. The native store therefore
// receives well-formed commitments, and replay must examine what the edit actually addressed.
export function checkWrongPosition(
  { aliceBase, bobBase, written, commit },
  { factory, loadNative, commitRecord, frontier },
) {
  const { entries, provider, protocol } = loadNative(written).activate();
  const batch = entries.filter((e) => e.record[8] === commit.manifest[0]);
  const manifest = batch.find((e) => equal(e.ref, commit.manifest));
  const run = batch.find((e) => equal(e.ref, commit.run));
  const evidence = batch.find((e) => e.record[3] === "payload-effect-v2");
  assert.ok(manifest && run && evidence);
  const authored = provider.authoredBase(manifest.ref);
  const generation = authored.view.descriptorOf(commit.scope[1]).generation;
  const units = protocol.projectGeneration(
    authored.semanticRoot,
    generation,
  ).units;
  assert.deepEqual(units[7].run, commit.bobRun);
  assert.equal(units[8].text, "e");

  function packet(member, tuple) {
    const changed = commitRecord(tuple);
    const body = globalThis.structuredClone(manifest.record[10]);
    if (equal(body[4], member.ref)) body[4] = changed.ref;
    for (const row of body[5]) {
      row[2] = row[2].map((ref) =>
        equal(ref, member.ref) ? changed.ref : ref,
      );
    }
    const rootTuple = globalThis.structuredClone(manifest.record);
    rootTuple[10] = body;
    const root = commitRecord(rootTuple);
    const native = loadNative(aliceBase);
    native.publish({
      entries: batch.map((entry) =>
        entry === member ? changed : entry === manifest ? root : entry,
      ),
      manifest: root,
      nativeDelta: { structural: body[6], descriptors: body[7] },
      cacheReplay: { assertCurrent() {}, commit() {} },
    });
    return native.encode();
  }

  function reject(bytes) {
    const peer = factory().load(bobBase);
    const heads = frontier(peer.encode()).heads;
    const snapshot = peer.snapshot();
    const revision = peer.readOrdinaryTextRange(commit.scope[1], 0, 0).revision;
    // The exact semantic error identifies the validation layer. A document-format or commitment failure
    // would not exercise membership of the named predecessor at the author's Version.
    let reason;
    assert.throws(
      () => factory().load(bytes),
      (error) => {
        assert.ok(error instanceof TypeError);
        assert.match(
          error.message,
          /anchor|predecessor|routed|exact operation prefix/i,
        );
        reason = error.message;
        return true;
      },
    );
    assert.throws(
      () => peer.mergeEncoded(bytes),
      (error) => error instanceof TypeError && error.message === reason,
    );
    assert.deepEqual(frontier(peer.encode()).heads, heads);
    assert.deepEqual(peer.snapshot(), snapshot);
    assert.equal(
      peer.readOrdinaryTextRange(commit.scope[1], 0, 0).revision,
      revision,
    );
    return { reason, sha256: frontier(bytes).sha256, preservedHeads: heads };
  }

  const wrongUnit = globalThis.structuredClone(run.record);
  wrongUnit[10][0] = [units[8].run, units[8].offset + 1];
  const wrongOffset = globalThis.structuredClone(evidence.record);
  const operations = JSON.parse(wrongOffset[10][2]);
  assert.equal(operations.length, 1);
  assert.equal(operations[0].offset, 8);
  operations[0].offset = 9;
  wrongOffset[10][2] = JSON.stringify(operations);
  return {
    wrongPredecessor: reject(packet(run, wrongUnit)),
    correctPredecessorAtWrongOffset: reject(packet(evidence, wrongOffset)),
  };
}
