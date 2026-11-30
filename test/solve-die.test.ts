import assert from "node:assert/strict";
import { test } from "node:test";
import { SceneError } from "../src/render.ts";
import { dieSolver } from "../src/solve/die.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("die");
const ask = (scene: unknown, question: unknown) => prove("die", scene, question);
const answer = (scene: unknown, question: unknown) => {
  const proof = ask(scene, question);
  return proof.proved ? proof.answer : proof.why;
};
const refused = (scene: unknown, question: unknown, givens?: unknown) => {
  try {
    prove("die", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const numbers = (...ns: number[]) => ns.map((number) => ({ number }));

test("opposite-face takes the face in sight across from the one asked from 7, and reads the die", () => {
  assert.deepEqual(ask(gallery[7], { ask: "opposite-face", face: "bottom" }), {
    proved: true,
    answer: { number: 1 },
    reads: ["dice[0]"],
  });
  assert.deepEqual(answer(gallery[7], { ask: "opposite-face", face: "back" }), { number: 4 });
  assert.deepEqual(answer(gallery[7], { ask: "opposite-face", face: "left" }), { number: 2 });
  assert.deepEqual(answer(gallery[0], { ask: "opposite-face", face: "bottom" }), { number: 6 });
  assert.deepEqual(answer(gallery[16], { ask: "opposite-face", face: "bottom" }), { number: 4 });
  assert.deepEqual(answer(gallery[5], { ask: "opposite-face", face: "left", die: "Ben" }), {
    number: 3,
  });
});

test("seen-pips adds the faces in sight of one die, or of every die", () => {
  assert.deepEqual(answer(gallery[0], { ask: "seen-pips" }), { number: 6 });
  assert.deepEqual(ask(gallery[4], { ask: "seen-pips" }), {
    proved: true,
    answer: { number: 15 },
    reads: ["dice[0]", "dice[1]", "dice[2]"],
  });
  assert.deepEqual(answer(gallery[13], { ask: "seen-pips", die: "B" }), { number: 5 });
  assert.deepEqual(answer(gallery[5], { ask: "seen-pips", die: 0 }), { number: 9 });
  // A face laid flat with "?" shows nothing to add.
  assert.deepEqual(ask(gallery[7], { ask: "seen-pips" }).reads, ["dice[0]"]);
});

test("hidden-pips adds the faces out of sight, 21 take away those in sight on each die", () => {
  assert.deepEqual(answer(gallery[0], { ask: "hidden-pips" }), { number: 15 });
  assert.deepEqual(answer(gallery[5], { ask: "hidden-pips", die: "Ann" }), { number: 12 });
  assert.deepEqual(answer(gallery[5], { ask: "hidden-pips" }), { number: 21 });
  assert.deepEqual(answer(gallery[8], { ask: "hidden-pips", die: "C" }), { number: 6 });
});

test("a question the dice cannot answer is refused with its path", () => {
  assert.deepEqual(refused(gallery[2], { ask: "opposite-face", face: "bottom", die: 0 }), [
    "standard: opposite-face reads a standard die, whose faces across add up to 7",
  ]);
  assert.deepEqual(refused(gallery[9], { ask: "hidden-pips" }), [
    "standard: hidden-pips reads a standard die, whose faces across add up to 7",
  ]);
  assert.deepEqual(refused(gallery[1], { ask: "opposite-face", face: "bottom" }), [
    'dice[0].top: shows "?", which opposite-face has to read',
  ]);
  assert.deepEqual(refused(gallery[1], { ask: "seen-pips" }), [
    'dice[0]: shows "?", which seen-pips has to read',
  ]);
  assert.deepEqual(refused(gallery[5], { ask: "opposite-face", face: "back" }), [
    "question.die: the scene shows 2 dice in view; name the one asked",
  ]);
  assert.deepEqual(refused(gallery[7], { ask: "opposite-face", face: "back", die: 1 }), [
    "dice[1]: is a face laid flat; opposite-face reads a die in view",
  ]);
  assert.deepEqual(
    refused({ ...(gallery[13] as object), standard: true }, { ask: "hidden-pips" }),
    ["dice: hidden-pips reads a die in view, and the scene shows none"],
  );
  assert.deepEqual(refused(gallery[5], { ask: "seen-pips", die: "Cat" }), [
    "question.die: none of dice is labelled Cat",
  ]);
  assert.deepEqual(refused(gallery[0], { ask: "opposite-face", face: "top" }), [
    "question.face: must be one of bottom, back, left",
  ]);
  assert.deepEqual(refused(gallery[0], { ask: "seen-pips" }, { faces: 3 }), [
    "givens.faces: not a member of the givens of this solver, which takes none",
  ]);
});

test("the facts of dice are the dice that show dots", () => {
  assert.deepEqual(dieSolver.facts(gallery[7] as never), ["dice[0]"]);
  assert.deepEqual(dieSolver.facts(gallery[6] as never), [
    "dice[0]",
    "dice[1]",
    "dice[2]",
    "dice[4]",
  ]);
  assert.equal(dieSolver.solve(undefined, { ask: "seen-pips" }, {}).proved, false);
  assert.deepEqual(
    checkTask({
      solver: "die",
      scene: gallery[5],
      question: { ask: "seen-pips", die: "Ann" },
      options: numbers(9, 12),
      key: 0,
    }),
    ["scene: dice[1] is a fact the solver did not read; the task does not need it"],
  );
});

test("the dice of the topic cubes-and-dice prove their keys under every order of the options", () => {
  const tasks = [
    {
      scene: {
        kind: "die",
        standard: true,
        dice: [
          { top: 2, front: 3, right: 1 },
          { face: "?", label: "bottom" },
        ],
      },
      question: { ask: "opposite-face", face: "bottom" },
      options: numbers(2, 4, 5, 6, 7),
      key: 2,
    },
    {
      scene: { kind: "die", standard: true, dice: [{ top: 1, front: 2, right: 3 }] },
      question: { ask: "hidden-pips" },
      options: numbers(6, 7, 11, 14, 15),
      key: 4,
    },
    { scene: gallery[14], question: { ask: "seen-pips" }, options: numbers(3, 5, 6, 7, 9), key: 2 },
  ];
  for (const task of tasks)
    for (const turned of turns({ solver: "die", ...task }))
      assert.deepEqual(checkTask(turned), [], JSON.stringify(task.question));
});
