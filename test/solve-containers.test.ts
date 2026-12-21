import assert from "node:assert/strict";
import { test } from "node:test";
import { SceneError } from "../src/render.ts";
import { containersSolver } from "../src/solve/containers.ts";
import { prove } from "../src/solve/index.ts";
import { examples } from "./uses.ts";

const gallery = examples("containers");
const answer = (scene: unknown, question: unknown) => {
  const proof = prove("containers", scene, question);
  return proof.proved ? proof.answer : proof.why;
};
const refused = (scene: unknown, question: unknown, givens?: unknown) => {
  try {
    prove("containers", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const jugs = (levels: number[], capacities = [10, 10]) => ({
  kind: "containers",
  unit: "cups",
  marks: true,
  vessels: capacities.map((capacity, i) => ({ type: "jug", capacity, label: "AB"[i] })),
  steps: [{ levels }],
});

test("how-many-fills counts the fills a vessel gives or takes, reading both vessels and their levels", () => {
  assert.deepEqual(prove("containers", gallery[27], { ask: "how-many-fills", of: 1, from: 0 }), {
    proved: true,
    answer: { number: 6 },
    reads: ["vessels[1]", "vessels[0]", "steps[0].levels[1]", "steps[0].levels[0]"],
  });
  assert.deepEqual(answer(gallery[29], { ask: "how-many-fills", of: 0, into: 1 }), { number: 3 });
  assert.equal(
    answer(jugs([7, 0], [10, 2]), { ask: "how-many-fills", of: "B", from: "A" }),
    "7 is no whole number of fills of 2",
  );
  assert.equal(
    answer(jugs([10, 0], [10, 2]), { ask: "how-many-fills", of: "B", into: "A" }),
    "0 is no whole number of fills of 2",
  );
});

test("pour-to-equal pours half the gap, when it is even and there is room", () => {
  assert.deepEqual(answer(gallery[28], { ask: "pour-to-equal", a: "A", b: "B" }), { number: 3 });
  assert.equal(
    answer(gallery[28], { ask: "pour-to-equal", a: "B", b: "A" }),
    "the vessel a holds no more than the vessel b",
  );
  assert.equal(
    answer(jugs([7, 2]), { ask: "pour-to-equal", a: 0, b: 1 }),
    "the levels differ by 5, an odd gap",
  );
  assert.equal(
    answer(jugs([12, 2], [12, 4]), { ask: "pour-to-equal", a: 0, b: 1 }),
    "the vessel b has no room for 5 more",
  );
});

test("each wrong question, scene or givens is refused with its path", () => {
  assert.deepEqual(refused(gallery[27], { ask: "how-many-fills", of: 1 }), [
    "question.from: give exactly one of from and into",
  ]);
  assert.deepEqual(refused(gallery[27], { ask: "how-many-fills", of: 1, from: 1 }), [
    "question.from: names a vessel the question names already",
  ]);
  assert.deepEqual(refused(gallery[27], { ask: "how-many-fills", of: 0, from: 1 }), [
    "question.of: the vessel filled starts empty, and the picture shows it holding some",
  ]);
  assert.deepEqual(refused(gallery[28], { ask: "pour-to-equal", a: "A", b: "C" }), [
    "question.b: none of vessels is labelled C",
  ]);
  assert.deepEqual(refused(gallery[28], { ask: "pour-to-equal", a: "A", b: 1 }, { cups: 2 }), [
    "givens.cups: not a member of the givens of this solver, which takes none",
  ]);
  assert.deepEqual(refused(jugs(["?", 2] as never), { ask: "pour-to-equal", a: 0, b: 1 }), [
    "steps[0].levels[0]: pour-to-equal reads the level of question.a; draw it",
  ]);
  const poured = gallery.find((s) => (s as { steps: unknown[] }).steps.length > 1) as object;
  assert.deepEqual(
    refused(poured, { ask: "pour-to-equal", a: 0, b: 1 })[0],
    ["steps: pour-to-equal reads the vessels before any pour, one row of levels and no more"][0],
  );
  const asked = {
    ...jugs([4, 2]),
    vessels: [
      { type: "jug", capacity: 10, ask: true },
      { type: "jug", capacity: 10 },
    ],
  };
  assert.deepEqual(refused(asked, { ask: "pour-to-equal", a: 0, b: 1 }), [
    "vessels[0].ask: pour-to-equal reads the capacity of question.a; draw it",
  ]);
  assert.deepEqual(refused(undefined, { ask: "pour-to-equal", a: 0, b: 1 }), [
    "scene: pour-to-equal reads a scene of containers, its vessels and their levels, and the task has none",
  ]);
});

test("the facts of containers are each vessel and its first level, and every row after", () => {
  assert.deepEqual(containersSolver.facts(gallery[28] as never), [
    "vessels[0]",
    "vessels[1]",
    "steps[0].levels[0]",
    "steps[0].levels[1]",
  ]);
  assert.equal(
    containersSolver.solve(undefined, { ask: "pour-to-equal", a: 0, b: 1 }, undefined).proved,
    false,
  );
});
