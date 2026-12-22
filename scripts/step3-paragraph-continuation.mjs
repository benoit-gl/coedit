import assert from "node:assert/strict";
import { isDeepStrictEqual as equal } from "node:util";
import { projectParagraphDelivery } from "./step3-paragraph-projection.mjs";

const bobEffect = ["bob", "offline-insert"];
const aliceEffect = ["alice", "follow-up"];
const initialEffects = [
  "alice/seed",
  "alice/split",
  "alice/join",
  "bob/offline-insert",
];

function only(entries) {
  assert.equal(entries.length, 1, "expected one exact committed record");
  return entries[0];
}

export function inspectCommit(activation) {
  const records = activation.protocol.closure(activation.root);
  const find = (kind, effect) =>
    only(
      records.filter(
        ({ record }) => record[3] === kind && equal(record[7], effect),
      ),
    );
  const bob = find("run", bobEffect);
  const alice = find("run", aliceEffect);
  const manifest = find("manifest", aliceEffect);
  const authored = activation.provider.authoredBase(manifest.ref);
  const [anchor, text, origin] = alice.record[10];
  const [anchorRef, end] = anchor;
  const predecessor = only(
    activation.protocol
      .closure(authored.semanticRoot)
      .filter((entry) => equal(entry.ref, anchorRef)),
  );
  const lives = records
    .filter(
      ({ record }) => record[3] === "live" && record[8] === alice.record[8],
    )
    .map(({ record }) => record[4])
    .sort(([a], [b]) => a.localeCompare(b));
  return {
    manifest: manifest.ref,
    authoredBase: authored.semanticRoot,
    run: alice.ref,
    version: alice.record[1],
    runBase: alice.record[6][0],
    scope: alice.record[4],
    text,
    origin,
    lives,
    anchor,
    predecessor: predecessor.record[10][1].slice(end - 1, end),
    predecessorOrigin: predecessor.record[10][2],
    bobRun: bob.ref,
    bobScope: bob.record[4],
    anchorsBob: equal(anchor, [bob.ref, 1]),
  };
}

export function ordinaryRead(carrier, inline) {
  const probe = carrier.readOrdinaryTextRange(inline, 0, 0);
  if (!probe) return undefined;
  const range = carrier.readOrdinaryTextRange(inline, 0, probe.length);
  return {
    text: range.spans.map((s) => s.text).join(""),
    revision: range.revision,
  };
}

// The legacy experiment takes its cursor from a cold projection. The versioned experiment takes both
// the cursor and its revision from the same ordinary writable read.
export function runWritableContinuation({
  factory,
  versioned,
  rejectionControl,
  pair,
  join,
  insert,
  left,
  right,
  actors,
  describe,
  expected,
  frontier,
  historical,
  activate,
  materialId,
  write,
}) {
  const beforeWant = expected(["blue gr!een"], initialEffects, false);
  const afterWant = expected(
    ["blue gr!?een"],
    [...initialEffects, aliceEffect.join("/")],
    false,
  );
  const destination = left.inlineContentId;
  function observe(carrier, bytes) {
    const effects = [...carrier.effects().values()]
      .map((e) => e.actorId + "/" + e.effectId)
      .sort();
    const snapshot = carrier.snapshot(),
      activation = activate(bytes);
    const native = describe(snapshot, effects);
    const result = {
      native: materialId(native),
      root: activation.root,
      rightRetired:
        snapshot.blockLiveness.get(right.blockId) === false &&
        !snapshot.placements.has(right.blockId) &&
        !snapshot.inlineContentOwners.has(right.inlineContentId) &&
        !snapshot.payloads.has(right.inlineContentId),
    };
    if (versioned) {
      for (const scope of [left, right]) {
        const text = ordinaryRead(carrier, scope.inlineContentId)?.text;
        assert.equal(
          text,
          snapshot.payloads.get(scope.inlineContentId)?.text,
          "ordinary read agrees with the writable snapshot",
        );
      }
      return result;
    }
    let cold;
    try {
      cold = {
        material: materialId(
          describe(projectParagraphDelivery(activation, snapshot), effects),
        ),
      };
    } catch (error) {
      if (!(
        error instanceof TypeError &&
        error.message.startsWith("Unsupported paragraph delivery:")
      ))
        throw error;
      cold = { unsupported: error.message };
    }
    return { ...result, cold };
  }

  const wantedBefore = materialId(beforeWant),
    wantedAfter = materialId(afterWant);
  const outcomes = [];
  let sourceControls = 0;
  for (const [aliceActor, bobActor] of [actors, [...actors].reverse()]) {
    const arms = versioned
      ? ["destination", "serial-control"]
      : ["destination", "original-source", "serial-control"];
    for (const arm of arms) {
      const alice = factory(aliceActor).load(pair);
      join(alice);
      const joinBytes = alice.encode();
      const serial = arm === "serial-control";
      const bob = factory(bobActor).load(serial ? joinBytes : pair);
      insert(bob, serial ? left : right, serial ? 7 : 2);
      const bobBytes = bob.encode();
      const bobRun = only(
        activate(bobBytes).entries.filter(
          ({ record }) => record[3] === "run" && equal(record[7], bobEffect),
        ),
      );
      assert.equal(bobRun.record[10][1], "!");
      assert.deepEqual(bobRun.record[10][2], ["human", "bob"]);
      assert.equal(frontier(joinBytes).writer, aliceActor);
      assert.equal(frontier(bobBytes).writer, bobActor);
      // Freeze both outgoing packets before either receives the other's branch.
      // Equal native frontiers now settle identically. Preserve the
      // independent-root control with a private capture after freezing
      // Alice's packet. It changes History without changing any text.
      if (versioned && !serial) alice.captureHistoricalState();
      alice.mergeEncoded(bobBytes);
      bob.mergeEncoded(joinBytes);
      const authors = [alice, bob];
      const packetsBefore = authors.map((c) => c.encode());
      const before = authors.map((c, i) => observe(c, packetsBefore[i]));
      for (const result of before)
        assert.equal(
          versioned ? result.native : result.cold.material,
          wantedBefore,
          "delivered edit before continuing",
        );
      const target = arm === "original-source" ? right : left;
      if (versioned && !serial)
        assert.notDeepEqual(
          before[0].root,
          before[1].root,
          "independently merged readiness roots",
        );
      const nativeTarget = ordinaryRead(alice, target.inlineContentId);
      if (versioned) {
        assert.throws(
          () =>
            alice.applyOrdinaryChange(
              {
                context: {
                  actorId: "alice",
                  effectId: "retired-target-control",
                },
                payloads: [
                  {
                    kind: "insert-text",
                    inlineContentId: right.inlineContentId,
                    offset: 0,
                    text: "x",
                    origin: { kind: "human", id: "alice" },
                  },
                ],
              },
              nativeTarget.revision,
            ),
          /live/i,
        );
        assert.deepEqual(
          frontier(alice.encode()).heads,
          frontier(packetsBefore[0]).heads,
        );
      }
      const displayed = versioned
        ? nativeTarget?.text
        : projectParagraphDelivery(
            activate(packetsBefore[0]),
            alice.snapshot(),
          ).payloads.get(destination).text;
      assert.equal(displayed, "blue gr!een");
      if (
        arm === "original-source" &&
        !nativeTarget &&
        before[0].rightRetired
      ) {
        write({
          kind: "source-control-unavailable",
          aliceActor,
          bobActor,
          reason: "right Block retired",
        });
        continue;
      }
      assert.ok(nativeTarget, "writable target and revision");
      const input = arm === "original-source" ? nativeTarget.text : displayed;
      assert.equal(input.split("!").length, 2, "one addressed insertion");
      const offset = input.indexOf("!") + 1;
      alice.applyOrdinaryChange(
        {
          context: { actorId: aliceEffect[0], effectId: aliceEffect[1] },
          payloads: [
            {
              kind: "insert-text",
              inlineContentId: target.inlineContentId,
              offset,
              text: "?",
              origin: { kind: "human", id: "alice" },
            },
          ],
        },
        nativeTarget.revision,
      );
      const written = alice.encode();
      const commit = inspectCommit(activate(written));
      assert.deepEqual(
        commit.bobRun,
        bobRun.ref,
        "original Bob run survives the write",
      );
      assert.deepEqual(commit.authoredBase, before[0].root);
      assert.deepEqual(commit.runBase, before[0].root);
      if (versioned) {
        assert.equal(commit.version, serial ? 1 : 2);
        assert.equal(commit.anchorsBob, true);
        assert.equal(
          commit.bobScope[1],
          serial ? destination : right.inlineContentId,
        );
      }
      assert.equal(commit.scope[1], target.inlineContentId);
      assert.deepEqual(commit.lives, [
        ["block", target.blockId],
        ["inline", target.inlineContentId],
      ]);
      assert.equal(commit.text, "?");
      assert.deepEqual(commit.origin, ["human", "alice"]);
      const local = observe(alice, written);
      const caseResult = {
        kind: "continuation-case",
        arm,
        aliceActor,
        bobActor,
        wantedBefore,
        wantedAfter,
        commonBase: frontier(pair),
        originalPackets: [frontier(joinBytes), frontier(bobBytes)],
        frontiersBefore: packetsBefore.map(frontier),
        before,
        displayed,
        nativeTarget: nativeTarget.text,
        offset,
        target,
        commit,
        local,
        secondPackets: [frontier(written), frontier(packetsBefore[1])],
        phases: [],
      };

      if (versioned && !serial)
        caseResult.rejectionControl = rejectionControl({
          aliceBase: packetsBefore[0],
          bobBase: packetsBefore[1],
          written,
          commit,
        });
      // A real second bilateral exchange. Bob merges Alice's successor; Alice receives Bob's independently
      // merged frontier. Duplicate delivery reuses the same two packets.
      const received = [packetsBefore[1], written];
      let finalPeers = authors;
      for (const phase of ["exchange", "duplicate", "reopen"]) {
        if (phase === "reopen")
          finalPeers = authors.map((c) => factory().load(c.encode()));
        else
          for (const [i, peer] of authors.entries())
            peer.mergeEncoded(received[i]);
        const tips = [];
        for (const peer of finalPeers) {
          const bytes = peer.encode(),
            state = observe(peer, bytes);
          assert.deepEqual(
            inspectCommit(activate(bytes)),
            commit,
            "original run and successor commitments survive",
          );
          const retained = caseResult.frontiersBefore.map((point, i) => {
            const extracted = historical(bytes, point.heads);
            const old = observe(factory().load(extracted), extracted);
            assert.deepEqual(old, before[i], "retained pre-successor frontier");
            return versioned ? old.native : old.cold.material;
          });
          if (versioned && phase === "reopen") {
            const seedEffects = ["alice/seed", "alice/split"];
            const branches = [
              [pair, expected(["blue ", "green"], seedEffects, true)],
              [
                joinBytes,
                expected(["blue green"], [...seedEffects, "alice/join"], false),
              ],
              [
                bobBytes,
                serial
                  ? beforeWant
                  : expected(
                      ["blue ", "gr!een"],
                      [...seedEffects, "bob/offline-insert"],
                      true,
                    ),
              ],
            ];
            for (const [packet, want] of branches) {
              const extracted = historical(bytes, frontier(packet).heads);
              const old = observe(factory().load(extracted), extracted);
              assert.equal(
                old.native,
                materialId(want),
                "retained common base or private branch",
              );
              retained.push(old.native);
            }
          }
          tips.push({ ...state, retained, sha256: frontier(bytes).sha256 });
        }
        caseResult.phases.push({ phase, tips });
      }
      const observed = [local, ...caseResult.phases.flatMap((p) => p.tips)];
      caseResult.criteria = {
        survivingTarget: target.inlineContentId === destination,
        originalAnchor: commit.anchorsBob,
        initialWritableMaterial: before.every((p) => p.native === wantedBefore),
        rightStayedRetired: [...before, ...observed].every(
          (p) => p.rightRetired,
        ),
        writableMaterialAfterEdit: observed.every(
          (p) => p.native === wantedAfter,
        ),
      };
      caseResult.pass = Object.values(caseResult.criteria).every(Boolean);
      write(caseResult);
      if (serial)
        assert.equal(
          caseResult.pass,
          true,
          "serial control should exercise the complete passing path",
        );
      if (arm === "original-source") {
        assert.equal(
          commit.anchorsBob,
          true,
          "original-source control must reach Bob",
        );
        sourceControls++;
      }
      if (arm === "destination") outcomes.push(caseResult.pass);
    }
  }
  const passed = outcomes.every(Boolean);
  write({
    kind: "continuation-complete",
    destinationCases: outcomes.length,
    passed: outcomes.filter(Boolean).length,
    serialControls: 2,
    originalSourceControls: sourceControls,
  });
  return passed;
}
