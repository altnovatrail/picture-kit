import assert from "node:assert/strict";
import { test } from "node:test";
import type { CountersScene } from "../src/kinds/counters.ts";
import { SceneError } from "../src/render.ts";
import { type CountersQuestion, countersSolver, search } from "../src/solve/counters.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { unread } from "../src/solve/proof.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("counters") as CountersScene[];
const answer = (scene: unknown, question: unknown) => {
  const proof = prove("counters", scene, question);
  return proof.proved ? proof.answer : proof;
};
const refused = (scene: unknown, question: unknown, givens?: unknown) => {
  try {
    prove("counters", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError, String(error));
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const numbers = (...ns: number[]) => ns.map((number) => ({ number }));

/** The question each scene of the gallery is drawn for, and its answer. */
const asked: [number, CountersQuestion, number | boolean][] = [
  [0, { ask: "fewest-moves" }, 8],
  [1, { ask: "fewest-moves", to: "sorted" }, 3],
  [2, { ask: "fewest-moves" }, 3],
  [3, { ask: "first-move", to: "one" }, 1],
  [4, { ask: "fewest-moves" }, 15],
  [5, { ask: "fewest-moves", to: "piles" }, 4],
  [6, { ask: "first-move" }, 4],
  [7, { ask: "fewest-moves" }, 5],
  [8, { ask: "fewest-left" }, 2],
  [9, { ask: "fewest-moves" }, 4],
  [10, { ask: "fewest-moves", to: "sorted" }, 4],
  [11, { ask: "fewest-moves" }, 11],
  [12, { ask: "fewest-moves", to: "piles" }, 5],
  [13, { ask: "fewest-moves" }, 10],
  [14, { ask: "fewest-moves" }, 24],
  [15, { ask: "fewest-left" }, 3],
  [16, { ask: "can-reach" }, false],
  [17, { ask: "fewest-moves", to: "sorted" }, 10],
  [18, { ask: "fewest-moves" }, 5],
  [19, { ask: "fewest-moves" }, 10],
  [20, { ask: "fewest-moves" }, 3],
  [21, { ask: "fewest-moves" }, 6],
  [22, { ask: "fewest-moves" }, 6],
  [23, { ask: "fewest-moves" }, 5],
];

test("every scene of the gallery proves the answer of its question, reading every fact", () => {
  assert.equal(asked.length, gallery.length);
  for (const [i, question, value] of asked) {
    const proof = prove("counters", gallery[i], question);
    const want = typeof value === "boolean" ? { truth: value } : { number: value };
    assert.deepEqual(proof.proved && proof.answer, want, `scene ${i}`);
    assert.deepEqual(unread(countersSolver.facts(gallery[i]!), proof.reads), [], `scene ${i}`);
  }
});

test("full tasks of five options prove their keys under every order of the options", () => {
  const tasks = [
    [0, numbers(4, 6, 8, 9, 10), 2],
    [1, numbers(2, 3, 4, 5, 6), 1],
    [3, numbers(1, 2, 3, 4, 5), 0],
    [4, numbers(9, 12, 15, 16, 18), 2],
    [6, numbers(1, 2, 3, 4, 5), 3],
    [10, numbers(3, 4, 5, 6, 15), 1],
    [14, numbers(16, 20, 24, 25, 32), 2],
    [15, numbers(1, 2, 3, 4, 5), 2],
  ] as const;
  for (const [i, options, key] of tasks) {
    const task = { solver: "counters", scene: gallery[i], question: asked[i]![1], options, key };
    for (const turned of turns(task))
      assert.deepEqual(checkTask(turned), [], `scene ${i}: ${JSON.stringify(turned.options)}`);
  }
  const yes = {
    solver: "counters",
    scene: gallery[16],
    question: { ask: "can-reach" },
    options: [{ truth: true }, { truth: false }],
    key: 1,
  };
  for (const turned of turns(yes)) assert.deepEqual(checkTask(turned), []);
  // Frogs on either side of a gap in the middle may begin either way, so it cannot be told.
  const either = {
    solver: "counters",
    scene: gallery[4],
    question: { ask: "first-move" },
    options: [...numbers(3, 5, 1, 7), { undecided: true }],
    key: 4,
  };
  for (const turned of turns(either)) assert.deepEqual(checkTask(turned), []);
});

test("a goal no moves reach has no fewest moves and no first move", () => {
  const r = { ball: "red" };
  const b = { ball: "blue" };
  // On a row with slides alone, no counter passes another.
  const stuck = { kind: "counters", cells: [r, b, null], goal: [b, r, null], moves: ["slide"] };
  for (const ask of ["fewest-moves", "first-move"]) {
    const proof = prove("counters", stuck, { ask });
    assert.equal(proof.proved, false);
    assert.equal("why" in proof && proof.why, "no moves reach the goal");
    assert.deepEqual("candidates" in proof && proof.candidates, []);
  }
  assert.deepEqual(answer(stuck, { ask: "can-reach" }), { truth: false });
  // Eight coins jumping over one counter never all pile up.
  const coins = { kind: "counters", cells: Array(8).fill("thing.coin"), moves: ["pile"], over: 1 };
  assert.deepEqual(answer(coins, { ask: "can-reach", to: "piles" }), { truth: false });
  // Cards already in order need no move, and so no first move.
  const sorted = {
    kind: "counters",
    cells: [{ card: "1" }, { card: "2" }, { card: "2" }],
    moves: ["swap"],
  };
  assert.deepEqual(answer(sorted, { ask: "fewest-moves", to: "sorted" }), { number: 0 });
  const none = prove("counters", sorted, { ask: "first-move", to: "sorted" });
  assert.equal("why" in none && none.why, "the row is the counters in order already");
  // When the fewest ways begin in different cells, each is a candidate.
  const frogs = prove("counters", gallery[0], { ask: "first-move" });
  assert.equal(frogs.proved, false);
  assert.deepEqual("candidates" in frogs && frogs.candidates, numbers(2, 4));
  assert.equal("why" in frogs && frogs.why, "the fewest ways begin in cells 2 and 4");
});

test("a search with too many rows stops, and proves nothing", () => {
  const cards = [...Array.from({ length: 11 }, (_, i) => ({ card: String(i + 1) })), null];
  const big = {
    kind: "counters",
    cells: cards,
    goal: [...cards].reverse(),
    moves: ["slide", "jump"],
  };
  const proof = prove("counters", big, { ask: "fewest-moves" });
  assert.equal(proof.proved, false);
  assert.equal("why" in proof && proof.why, "the search stops at 200000 rows");
  // The search of every row, for the fewest counters left, stops at its bound too.
  const pegs = gallery[15]!;
  assert.equal(search(pegs).stopped, false);
  assert.equal(search(pegs, undefined, 5).stopped, true);
  assert.equal(search(big as unknown as CountersScene, () => false, 50).stopped, true);
});

test("a question that the scene does not fit is refused, saying why", () => {
  const cards = {
    kind: "counters",
    cells: [{ card: "2" }, { card: "1" }, null],
    moves: ["slide", "jump"],
  };
  const goal = { ...cards, goal: [null, { card: "1" }, { card: "2" }] };
  const capture = {
    kind: "counters",
    cells: ["thing.coin", "thing.coin", null],
    moves: ["capture"],
  };
  const cases: [unknown, unknown, string[], unknown?][] = [
    [goal, "go", ['question: must be an object with ask, as {"ask": "fewest-moves"}']],
    [
      goal,
      { ask: "fewest-moves" },
      ["givens.n: not a member of the givens of this solver, which takes none"],
      { n: 1 },
    ],
    [
      goal,
      { ask: "fewest-moves", from: 1 },
      ["question.from: not a member of a question fewest-moves"],
    ],
    [
      cards,
      { ask: "fewest-moves" },
      ["question.to: the scene draws no goal; name one of goal, sorted, piles, one"],
    ],
    [
      goal,
      { ask: "fewest-moves", to: "home" },
      ["question.to: must be one of goal, sorted, piles, one"],
    ],
    [cards, { ask: "fewest-moves", to: "goal" }, ["question.to: the scene draws no goal"]],
    [
      goal,
      { ask: "fewest-moves", to: "sorted" },
      [
        "goal: the question reaches sorted, not the goal; leave the goal out",
        "cells: sorted puts the counters in order in a row with no empty cell",
      ],
    ],
    [
      { kind: "counters", cells: [{ card: "2" }, "thing.coin", { card: "1" }], moves: ["swap"] },
      { ask: "can-reach", to: "sorted" },
      ["cells[1]: sorted reads the counters' numbers, each a card or a labelled ball or shape"],
    ],
    [
      cards,
      { ask: "fewest-moves", to: "piles" },
      ["question.to: piles are made in the game of piles, with the move pile"],
    ],
    [
      cards,
      { ask: "first-move", to: "one" },
      ["question.to: one counter is left in the game of captures, with the move capture"],
    ],
    [
      cards,
      { ask: "fewest-left" },
      ["moves: fewest-left reads the game of captures, with the move capture"],
    ],
    [
      { ...capture, goal: [null, null, "thing.coin"] },
      { ask: "fewest-left" },
      ["goal: fewest-left reaches no goal; leave it out"],
    ],
  ];
  for (const [scene, question, problems, givens] of cases)
    assert.deepEqual(refused(scene, question, givens), problems, JSON.stringify(question));
  assert.deepEqual(
    answer({ ...capture, goal: [null, null, "thing.coin"] }, { ask: "fewest-moves" }),
    { number: 1 },
  );
});

test("a task with no scene is refused, and the facts are the row, the moves, the ways and the goal", () => {
  assert.deepEqual(countersSolver.check({ ask: "fewest-moves" }, undefined, undefined), [
    "scene: fewest-moves reads a scene of counters, and the task has none",
  ]);
  assert.equal(countersSolver.solve(undefined, { ask: "fewest-left" }, {}).proved, false);
  assert.deepEqual(countersSolver.facts(gallery[0]!), ["cells", "moves", "ways", "goal"]);
  assert.deepEqual(countersSolver.facts(gallery[5]!), ["cells", "moves", "over"]);
  // A goal the question does not reach is a fact it does not read, and the gate refuses the task.
  const task = {
    solver: "counters",
    scene: { ...gallery[0], goal: undefined },
    question: { ask: "fewest-moves" },
    options: numbers(1, 2),
    key: 0,
  };
  assert.deepEqual(checkTask(task), [
    "question.to: the scene draws no goal; name one of goal, sorted, piles, one",
  ]);
});
