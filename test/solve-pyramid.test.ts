import assert from "node:assert/strict";
import { test } from "node:test";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { pyramidSolver } from "../src/solve/pyramid.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("pyramid");
const brick = { ask: "brick" };
const answer = (scene: unknown) => {
  const proof = prove("pyramid", scene, brick);
  return proof.proved ? proof.answer : proof.why;
};
const refused = (scene: unknown, question: unknown = brick, givens?: unknown) => {
  try {
    prove("pyramid", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const asked = { ask: true };
const wall = (rows: unknown[][], rule = "sum") => ({ kind: "pyramid", rows, rule });
const numbers = (...ns: number[]) => ns.map((number) => ({ number }));

test("brick builds the wall up from its bottom row and reads every row", () => {
  assert.deepEqual(prove("pyramid", gallery[0], brick), {
    proved: true,
    answer: { number: 8 },
    reads: ["rows[0]", "rows[1]", "rows[2]"],
  });
  assert.deepEqual(answer(gallery[1]), { number: 4 });
  assert.deepEqual(answer(gallery[2]), { number: 12 });
  assert.deepEqual(answer(gallery[11]), { number: 4 });
  assert.deepEqual(answer(gallery[12]), { number: 3 });
});

test("brick works a wall back from its top, and products too", () => {
  assert.deepEqual(answer(gallery[4]), { number: 4 });
  assert.deepEqual(answer(gallery[5]), { number: 57 });
  assert.deepEqual(answer(gallery[7]), { number: 6 });
  assert.deepEqual(answer(gallery[9]), { number: 5 });
  assert.deepEqual(answer(gallery[6]), { number: 72 });
  assert.deepEqual(answer(gallery[10]), { number: 3 });
});

test("bricks with the same text or the same thing hold the same number", () => {
  const xs = wall([
    [45],
    [asked, null],
    [null, null, null],
    [null, null, null, null],
    [1, "x", 3, "x", 2],
  ]);
  assert.deepEqual(answer(xs), { number: 22 });
  const apple = { thing: "fruit.apple" };
  assert.deepEqual(answer(wall([[asked], [8, 7], [3, apple, 2]])), { number: 15 });
  assert.deepEqual(answer(wall([[16], [asked, null], [apple, 4, apple]])), { number: 8 });
  // Two different texts are two numbers: the wall then does not decide.
  const two = wall([
    [45],
    [asked, null],
    [null, null, null],
    [null, null, null, null],
    [1, "x", 3, "y", 2],
  ]);
  assert.equal(prove("pyramid", two, brick).proved, false);
});

test("a wall that does not decide gives the candidates; one that cannot hold gives none", () => {
  const open = wall([[asked], [null, null], [null, 4, null]]);
  const proof = prove("pyramid", open, brick);
  assert.equal(proof.proved, false);
  assert.ok(!proof.proved && proof.candidates.length > 2);
  assert.deepEqual(
    checkTask({
      solver: "pyramid",
      scene: open,
      question: brick,
      options: [{ undecided: true }, ...numbers(8, 12)],
      key: 0,
    }),
    [],
  );
  const wrong = wall([[10], [asked, 3], [5, 9, null]]);
  const none = prove("pyramid", wrong, brick);
  assert.deepEqual(!none.proved && none.candidates, []);
  assert.match(
    String(answer(wrong)),
    /no whole numbers make every brick the sum of the two under it/,
  );
  assert.match(String(answer(wall([[7], [asked, null], [2, 3, null]], "product"))), /the product/);
});

test("the search names its limit when it passes it", () => {
  const rows = [
    [9999],
    [null, null],
    [null, null, null],
    [null, null, null, null],
    [asked, null, null, null, null],
  ];
  assert.match(String(answer(wall(rows))), /stopped after 1000000 tries/);
});

test("a wall brick cannot answer is refused with its path", () => {
  assert.deepEqual(refused({ kind: "pyramid", rows: [[asked], [1, 2]] }), [
    "rule: brick needs the rule the bricks follow, sum or product",
  ]);
  assert.deepEqual(refused(gallery[3]), [
    'rows: brick needs exactly one {"ask": true}, the brick it asks; the wall has 0',
  ]);
  assert.deepEqual(refused(wall([[asked], [asked, 2]])), [
    'rows: brick needs exactly one {"ask": true}, the brick it asks; the wall has 2',
  ]);
  assert.deepEqual(refused(wall([[asked], [null, null]])), [
    "rows: the wall shows no number to start from",
  ]);
  assert.deepEqual(refused(wall([[asked], [0, null]], "product")), [
    "rows: a product wall that shows 0 may hold any number under the 0",
  ]);
  assert.deepEqual(refused(gallery[0], brick, { sum: 3 }), [
    "givens.sum: not a member of the givens of this solver, which takes none",
  ]);
  assert.deepEqual(refused(gallery[0], { ask: "top" }), [
    "question.ask: must be one of brick, largest-top",
  ]);
});

test("the facts of a wall are its bricks that show a number", () => {
  assert.deepEqual(pyramidSolver.facts(gallery[1] as never), [
    "rows[0][0]",
    "rows[1][0]",
    "rows[2][0]",
    "rows[2][1]",
    "rows[2][2]",
  ]);
  assert.deepEqual(pyramidSolver.facts(gallery[3] as never), [
    "rows[0][0]",
    "rows[1][0]",
    "rows[1][1]",
    "rows[2][0]",
    "rows[2][2]",
  ]);
  assert.equal(pyramidSolver.solve(undefined, brick as never, {}).proved, false);
});

test("the walls of the topic number-puzzles prove their keys under every order of the options", () => {
  const tasks = [
    {
      scene: { ...wall([[asked], [6, 8], [4, 2, 6]]), showRule: true },
      options: numbers(8, 12, 13, 14, 15),
      key: 3,
    },
    {
      scene: {
        ...wall([[14], [null, null], [5, asked, 3]]),
        facts: { values: [[14], [8, 6], [5, 3, 3]] },
      },
      options: numbers(2, 3, 4, 6, 7),
      key: 1,
    },
    { scene: gallery[12], options: numbers(1, 2, 3, 4, 6), key: 2 },
  ];
  for (const task of tasks)
    for (const turned of turns({ solver: "pyramid", question: brick, ...task }))
      assert.deepEqual(checkTask(turned), [], JSON.stringify(task.scene));
});

const bare = (bottom: number) =>
  wall(Array.from({ length: bottom }, (_, i) => Array<null>(i + 1).fill(null)));
const top = (which: string, cards: number[], scene: unknown = bare(cards.length)) =>
  prove("pyramid", scene, { ask: "largest-top", which }, { cards });

test("largest-top lays the cards in every order and gives the largest or the smallest top", () => {
  assert.deepEqual(top("most", [3, 5, 6, 9]), {
    proved: true,
    answer: { number: 53 },
    reads: ["rows[0]", "rows[1]", "rows[2]", "rows[3]"],
  });
  const least = top("least", [3, 5, 6, 9]);
  assert.deepEqual(least.proved && least.answer, { number: 39 });
  // A brick of the bottom row counts at the top as often as ways lead up from it: 1, 4, 6, 4, 1.
  const five = top("most", [0, 0, 7, 1, 1000]);
  assert.deepEqual(five.proved && five.answer, { number: 6000 + 28 + 4 });
  const filled = bare(3);
  filled.rows[2]![1] = { fill: "yellow" } as never;
  const low = top("least", [4, 4, 9], filled);
  assert.deepEqual(low.proved && low.answer, { number: 21 });
  const high = top("most", [1000, 1000, 1000, 1000, 999]);
  assert.deepEqual(!high.proved && high.why, "the top would hold 15999, more than 10000");
});

test("largest-top refuses a wall that is not empty or of sums, and cards that do not fill it", () => {
  const q = { ask: "largest-top", which: "most" };
  const cards = { cards: [1, 2, 3] };
  assert.deepEqual(refused(bare(3), { ask: "largest-top", which: "best" }, { cards: [1, 2] }), [
    "question.which: must be one of most, least",
    "givens.cards: must hold at least 3",
    "givens.cards: 2 cards do not fill the 3 bricks of the bottom row",
  ]);
  assert.deepEqual(refused(bare(3), q), [
    'givens: must be an object with the cards, as {"cards": [3, 5, 6, 9]}',
  ]);
  assert.deepEqual(refused(bare(3), q, { cards: [1001, 2, 3], sum: 4 }), [
    "givens.sum: not a member of the givens of largest-top",
    "givens.cards[0]: must be from 0 to 1000",
  ]);
  assert.deepEqual(refused(bare(3), q, { cards: [4, 4, 4] }), [
    "givens.cards: are all alike, so every order gives one top",
  ]);
  assert.deepEqual(refused(undefined, q, cards), [
    "scene: largest-top reads a scene of pyramid, the wall, and the task has none",
  ]);
  assert.deepEqual(refused(wall([[null], [5, null], [asked, "a", null]], "product"), q, cards), [
    "rule: largest-top reads a wall of sums, whose rule is sum",
    "rows[1][0]: largest-top reads a wall of empty bricks",
    "rows[2][0]: largest-top reads a wall of empty bricks",
    "rows[2][1]: largest-top reads a wall of empty bricks",
  ]);
  assert.deepEqual(
    refused(
      wall([
        [null, null],
        [null, null, null],
      ]),
      q,
      cards,
    ),
    ["rows[0]: largest-top asks the one brick at the top of the wall"],
  );
});
