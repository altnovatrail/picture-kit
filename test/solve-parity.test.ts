import assert from "node:assert/strict";
import { test } from "node:test";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { paritySolver } from "../src/solve/parity.ts";
import { turns } from "./uses.ts";

const refused = (scene: unknown, question: unknown, givens?: unknown) => {
  try {
    prove("parity", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};

test("a ring where two kinds take turns holds twice the count of one kind, read from no scene", () => {
  assert.deepEqual(prove("parity", undefined, { ask: "ring-size" }, { count: 7 }), {
    proved: true,
    answer: { number: 14 },
    reads: [],
  });
  assert.deepEqual(paritySolver.facts(undefined), []);
  assert.deepEqual(paritySolver.questions, ["ring-size"]);
});

test("the topic's plates round a table prove their key under every order of the options", () => {
  const task = {
    solver: "parity",
    question: { ask: "ring-size" },
    givens: { count: 7 },
    options: [{ number: 7 }, { number: 13 }, { number: 14 }, { number: 15 }, { number: 16 }],
    key: 2,
  };
  for (const turned of turns(task)) assert.deepEqual(checkTask(turned), []);
});

test("a scene, a wrong question and wrong givens are refused with their paths", () => {
  assert.deepEqual(refused({ kind: "necklace", necklaces: [] }, { ask: "ring-size" }), [
    "scene.kind: the solver parity reads no scene",
  ]);
  assert.deepEqual(refused(undefined, { ask: "ring-size" }), [
    'givens: must be an object with count, as {"count": 7}',
  ]);
  assert.deepEqual(refused(undefined, { ask: "ring-size", of: 2 }, { count: 5001, kinds: 2 }), [
    "question.of: not a member of a question ring-size",
    "givens.kinds: not a member of the givens of ring-size",
    "givens.count: must be from 1 to 5000",
  ]);
  assert.deepEqual(refused(undefined, { ask: "row-size" }, { count: 2 }), [
    "question.ask: must be one of ring-size",
  ]);
});
