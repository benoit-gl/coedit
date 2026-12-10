import assert from "node:assert/strict";
import {
  inspectCommit,
  ordinaryRead,
} from "./step3-paragraph-continuation.mjs";

export function runWritableSplit({
  factory,
  single,
  split,
  insert,
  left,
  right,
  actors,
  describe,
  expected,
  activate,
  frontier,
  historical,
  materialId,
  write,
}) {
  const splitEffects = ["alice/seed", "alice/split"];
  const deliveredEffects = [...splitEffects, "bob/offline-insert"];
  const seedOnly = expected(["blue green"], ["alice/seed"], null);
  const splitOnly = expected(["blue ", "green"], splitEffects, true);
  const editOnly = expected(
    ["blue gr!een"],
    ["alice/seed", "bob/offline-insert"],
    null,
  );
  const before = expected(["blue ", "gr!een"], deliveredEffects, true);
  const after = expected(
    ["blue ", "gr!?een"],
    [...deliveredEffects, "alice/follow-up"],
    true,
  );

  function observe(peer, want) {
    const effects = [...peer.effects().values()]
      .map((e) => e.actorId + "/" + e.effectId)
      .sort();
    const material = materialId(describe(peer.snapshot(), effects));
    const texts = [left, right].map(
      (scope) => ordinaryRead(peer, scope.inlineContentId)?.text ?? null,
    );
    const pass =
      material === materialId(want) &&
      texts.every((text, i) => text === (want.payloads[i]?.[2] ?? null));
    return { material, texts, pass };
  }

  function runCase(aliceActor, bobActor, serial) {
    const alice = factory(aliceActor).load(single);
    split(alice);
    const splitBytes = alice.encode();
    const bob = factory(bobActor).load(serial ? splitBytes : single);
    insert(bob, serial ? right : left, serial ? 2 : 7);
    const editBytes = bob.encode();
    assert.equal(frontier(splitBytes).writer, aliceActor);
    assert.equal(frontier(editBytes).writer, bobActor);
    const bobWant = serial ? before : editOnly;
    assert.ok(observe(alice, splitOnly).pass, "Alice's private split");
    assert.ok(observe(bob, bobWant).pass, "Bob's private insertion");

    const history = [
      { name: "seed", heads: frontier(single).heads, want: seedOnly },
      { name: "split", heads: frontier(splitBytes).heads, want: splitOnly },
      { name: "edit", heads: frontier(editBytes).heads, want: bobWant },
    ];
    const phases = [];
    function check(phase, peers, want, retained = []) {
      const observations = peers.map((peer) => {
        const current = observe(peer, want);
        const bytes = peer.encode();
        const versions = retained.map(({ name, heads, want: pastWant }) => {
          const past = factory().load(historical(bytes, heads));
          return {
            name,
            heads,
            expected: materialId(pastWant),
            ...observe(past, pastWant),
          };
        });
        return {
          ...current,
          versions,
          pass: current.pass && versions.every((v) => v.pass),
        };
      });
      phases.push({ phase, expected: materialId(want), observations });
      return observations.every((state) => state.pass);
    }
    const peers = [alice, bob];
    alice.mergeEncoded(editBytes);
    bob.mergeEncoded(splitBytes);
    // A cursor after Bob's edit exists only if ordinary delivery exposed it in the right paragraph.
    if (!check("first-exchange", peers, before, history))
      return { phases, pass: false };

    history.push(
      {
        name: "alice-first-exchange",
        heads: frontier(alice.encode()).heads,
        want: before,
      },
      {
        name: "bob-first-exchange",
        heads: frontier(bob.encode()).heads,
        want: before,
      },
    );
    const version = activate(alice.encode()).root;
    const target = ordinaryRead(alice, right.inlineContentId);
    assert.equal(target.text, "gr!een");
    alice.applyOrdinaryChange(
      {
        context: { actorId: "alice", effectId: "follow-up" },
        payloads: [
          {
            kind: "insert-text",
            inlineContentId: right.inlineContentId,
            offset: target.text.indexOf("!") + 1,
            text: "?",
            origin: { kind: "human", id: "alice" },
          },
        ],
      },
      target.revision,
    );
    check("local-write", [alice], after);

    const alicePacket = alice.encode();
    const commit = inspectCommit(activate(alicePacket));
    assert.deepEqual(commit.authoredBase, version);
    assert.deepEqual(commit.runBase, version);
    assert.equal(commit.version, serial ? 1 : 2);
    assert.equal(
      commit.bobScope[1],
      serial ? right.inlineContentId : left.inlineContentId,
    );
    assert.equal(commit.anchorsBob, true);
    assert.equal(commit.scope[1], right.inlineContentId);
    assert.deepEqual(commit.lives, [
      ["block", right.blockId],
      ["inline", right.inlineContentId],
    ]);
    const bobPacket = bob.encode();
    for (const phase of ["second-exchange", "duplicate"]) {
      alice.mergeEncoded(bobPacket);
      bob.mergeEncoded(alicePacket);
      check(phase, peers, after, history);
    }
    check(
      "reopen",
      peers.map((peer) => factory().load(peer.encode())),
      after,
      history,
    );
    return {
      phases,
      commit,
      pass: phases.every(({ observations }) =>
        observations.every((state) => state.pass),
      ),
    };
  }

  const outcomes = [];
  for (const [aliceActor, bobActor] of [actors, [...actors].reverse()]) {
    for (const serial of [false, true]) {
      const result = runCase(aliceActor, bobActor, serial);
      const arm = serial ? "serial-control" : "concurrent";
      write({
        kind: "writable-split-case",
        arm,
        aliceActor,
        bobActor,
        ...result,
      });
      outcomes.push({ serial, pass: result.pass });
    }
  }
  write({
    kind: "writable-split-complete",
    concurrentPassed: outcomes.filter((row) => !row.serial && row.pass).length,
    serialPassed: outcomes.filter((row) => row.serial && row.pass).length,
  });
  return outcomes.every((row) => row.pass);
}
