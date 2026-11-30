import assert from "node:assert/strict";
import { test } from "node:test";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { magicSolver } from "../src/solve/magic.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("magic");
const slot = { ask: "slot" };
const answer = (scene: unknown, givens?: unknown) => {
  const proof = prove("magic", scene, slot, givens);
  return proof.proved ? proof.answer : proof.why;
};
const refused = (scene: unknown, givens?: unknown, question: unknown = slot) => {
  try {
    prove("magic", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const asked = { ask: true };
const numbers = (...ns: number[]) => ns.map((number) => ({ number }));
const triangle = (slots: unknown[], more: object = {}) => ({
  kind: "magic",
  shape: "triangle",
  slots,
  ...more,
});

test("slot fills a figure with the cards of its pool, and reads the places, the sums and the pool", () => {
  assert.deepEqual(prove("magic", gallery[1], slot), {
    proved: true,
    answer: { number: 3 },
    reads: [
      "slots[0]",
      "slots[1]",
      "slots[2]",
      "slots[3]",
      "slots[4]",
      "sums[0]",
      "sums[1]",
      "pool",
    ],
  });
  assert.deepEqual(answer(gallery[3]), { number: 4 });
  assert.deepEqual(answer(gallery[11]), { number: 4 });
  assert.deepEqual(answer(gallery[12]), { number: 1 });
});

test("with no sums, every line adds up to one sum, shown by a full line or found from the cards", () => {
  assert.deepEqual(answer(gallery[2]), { number: 1 });
  assert.deepEqual(answer(gallery[5]), { number: 1 });
  assert.deepEqual(answer(gallery[4]), { number: 5 });
  assert.deepEqual(answer(gallery[8]), { number: 6 });
  assert.deepEqual(answer(gallery[9]), { number: 8 });
  assert.deepEqual(answer(gallery[10]), { number: 9 });
});

test("the sum the statement gives stands for every line with no tag", () => {
  assert.deepEqual(answer(gallery[6], { sum: 15 }), { number: 3 });
  const nulls = triangle([7, asked, null, 5, 4, null], { sums: [null, null, null] });
  assert.deepEqual(answer(nulls, { sum: 12 }), { number: 2 });
  const some = triangle([7, asked, null, 5, 4, null], { sums: [12, null, 12] });
  assert.deepEqual(answer(some, { sum: 12 }), { number: 2 });
});

test("places with the same text hold the same number", () => {
  const tied = triangle(["a", 3, "a", asked, 2, null], { sums: [9, 10, 9] });
  assert.deepEqual(answer(tied), { number: 5 });
  const free = triangle(["a", 3, "b", asked, 2, null], { sums: [9, 10, 9] });
  assert.equal(prove("magic", free, slot).proved, false);
});

test("a figure that does not decide gives the candidates; one that cannot add up gives none", () => {
  const open = {
    kind: "magic",
    shape: "cross",
    slots: [asked, null, null, null, null],
    sums: [9, 9],
    pool: [1, 2, 3, 4, 5],
  };
  const proof = prove("magic", open, slot);
  assert.deepEqual(!proof.proved && proof.candidates, numbers(1, 2, 4, 5));
  assert.deepEqual(
    checkTask({
      solver: "magic",
      scene: open,
      question: slot,
      options: [{ undecided: true }, ...numbers(1, 3)],
      key: 0,
    }),
    [],
  );
  const wrong = triangle([1, null, 2, null, 3, asked], { sums: [20, 20, 20], pool: [4, 5, 6] });
  const none = prove("magic", wrong, slot);
  assert.deepEqual(!none.proved && none.candidates, []);
  assert.match(String(answer(wrong)), /no way to fill the open places makes every line add up/);
});

test("the search names its limit when it passes it", () => {
  const big = {
    kind: "magic",
    shape: "grid",
    slots: [asked, null, null, null, null, null, null, null, null],
    sums: [9999, 9999, 9999, 9999, 9999, 9999],
  };
  assert.match(String(answer(big)), /stopped after 1000000 tries/);
});

test("a figure slot cannot answer is refused with its path", () => {
  assert.deepEqual(refused(gallery[0]), [
    'slots: slot needs exactly one {"ask": true}, the place it asks; the figure has 0',
  ]);
  assert.deepEqual(refused(gallery[7]), [
    'slots: slot needs exactly one {"ask": true}, the place it asks; the figure has 0',
    "sums[2]: asks the sum of a line, and slot asks a place",
  ]);
  const nulls = triangle([7, asked, null, 5, 4, null], { sums: [null, 12, 12], pool: [1, 2, 3] });
  assert.deepEqual(refused(nulls), [
    "sums[0]: shows no sum; givens.sum gives the sum the statement names",
  ]);
  assert.deepEqual(refused(gallery[11], { sum: 10 }), ["givens.sum: every line shows its own sum"]);
  assert.deepEqual(
    refused({ ...(gallery[1] as object), pool: [1, 2, "A", 4, 5], facts: undefined }),
    ["pool[2]: A is no number to place"],
  );
  assert.deepEqual(refused(gallery[6]), [
    "slots[2]: lies on no line whose sum is known, and there is no pool; nothing bounds it",
    "slots[3]: lies on no line whose sum is known, and there is no pool; nothing bounds it",
    "slots[5]: lies on no line whose sum is known, and there is no pool; nothing bounds it",
    "slots[6]: lies on no line whose sum is known, and there is no pool; nothing bounds it",
    "slots[7]: lies on no line whose sum is known, and there is no pool; nothing bounds it",
    "slots[8]: lies on no line whose sum is known, and there is no pool; nothing bounds it",
  ]);
  assert.deepEqual(refused(gallery[1], 9), ["givens: must be an object"]);
  assert.deepEqual(refused(gallery[1], { sum: -1, sums: 2 }), [
    "givens.sums: not a member of the givens of a magic figure",
    "givens.sum: must be from 0 to 9999",
  ]);
  assert.deepEqual(refused(gallery[1], undefined, { ask: "sum" }), [
    "question.ask: must be one of slot",
  ]);
});

test("the facts of a magic figure are its numbers, its sums shown and its cards", () => {
  assert.deepEqual(magicSolver.facts(gallery[7] as never), [
    "sums[0]",
    "sums[1]",
    "sums[3]",
    "sums[4]",
    "sums[5]",
    ...Array.from({ length: 9 }, (_, i) => `pool[${i}]`),
  ]);
  assert.deepEqual(magicSolver.facts(gallery[2] as never), [
    "slots[0]",
    "slots[1]",
    "slots[2]",
    "slots[3]",
    "slots[4]",
  ]);
  assert.equal(magicSolver.solve(undefined, slot as never, {}).proved, false);
});

test("the figures of the topic number-puzzles prove their keys under every order of the options", () => {
  const tasks = [
    {
      scene: triangle([7, asked, null, 5, 4, null], {
        sums: [null, null, null],
        pool: [1, 2, 3],
        facts: { values: [7, 2, 3, 5, 4, 1] },
      }),
      givens: { sum: 12 },
      options: numbers(1, 2, 3, 5, 7),
      key: 1,
    },
    { scene: gallery[1], options: numbers(1, 2, 3, 4, 5), key: 2 },
    { scene: gallery[11], options: numbers(2, 4, 5, 6, 10), key: 1 },
  ];
  for (const task of tasks)
    for (const turned of turns({ solver: "magic", question: slot, ...task }))
      assert.deepEqual(checkTask(turned), [], JSON.stringify(task.scene));
});
