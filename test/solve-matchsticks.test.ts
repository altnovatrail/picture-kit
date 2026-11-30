import assert from "node:assert/strict";
import { test } from "node:test";
import type { MatchsticksScene } from "../src/kinds/matchsticks.ts";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { matchsticksSolver } from "../src/solve/matchsticks.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("matchsticks") as MatchsticksScene[];
const numbers = (list: number[]) => list.map((number) => ({ number }));
const texts = (list: string[]) => list.map((text) => ({ text }));
/** options, when given, are what the task offers. */
const answer = (scene: unknown, ask: string, givens?: unknown, options?: unknown[]) => {
  const proof = prove("matchsticks", scene, { ask }, givens, options && { options });
  return proof.proved ? proof.answer : { why: proof.why, candidates: proof.candidates };
};
const refused = (scene: unknown, question: unknown, givens?: unknown, options?: unknown[]) => {
  try {
    prove("matchsticks", scene, question, givens, options && { options });
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const text = (t: string) => ({ kind: "matchsticks", text: t });

test("the topic's examples prove their keys under every order of the options", () => {
  const twoSquares = {
    kind: "matchsticks",
    sticks: [
      [0, 0, 1, 0],
      [1, 0, 2, 0],
      [0, 1, 1, 1],
      [1, 1, 2, 1],
      [0, 0, 0, 1],
      [1, 0, 1, 1],
      [2, 0, 2, 1],
    ],
  };
  const oneGone = {
    kind: "matchsticks",
    sticks: [
      [0, 0, 1, 0],
      [1, 0, 2, 0],
      [2, 0, 3, 0],
      [0, 1, 1, 1],
      [1, 1, 2, 1],
      [2, 1, 3, 1],
      [0, 0, 0, 1],
      { at: [1, 0, 1, 1], mark: "ghost" },
      [2, 0, 2, 1],
      [3, 0, 3, 1],
    ],
  };
  const digits = numbers([2, 5, 7, 8, 9]);
  const sums = texts(["5 + 2 = 7", "5 + 3 = 8", "4 + 3 = 7", "6 + 1 = 7", "5 − 3 = 2"]);
  const tasks = [
    {
      scene: text("14"),
      question: { ask: "how-many-matches" },
      options: numbers([2, 4, 5, 6, 14]),
      key: 3,
    },
    {
      scene: twoSquares,
      question: { ask: "how-many-matches" },
      givens: { length: 3 },
      options: numbers([7, 9, 10, 11, 12]),
      key: 2,
    },
    {
      scene: oneGone,
      question: { ask: "count-squares" },
      options: numbers([0, 1, 2, 3, 4]),
      key: 1,
    },
    {
      scene: text("6"),
      question: { ask: "move-one" },
      options: digits,
      key: 4,
    },
    {
      scene: text("5+3=7"),
      question: { ask: "move-one" },
      options: sums,
      key: 0,
    },
  ];
  for (const task of tasks)
    for (const turned of turns({ solver: "matchsticks", ...task }))
      assert.deepEqual(checkTask(turned), []);
});

test("how-many-matches counts the matches of each digit and sign", () => {
  const counts = [6, 2, 5, 5, 4, 5, 6, 3, 7, 6];
  for (const digit of "0123456789")
    assert.deepEqual(
      answer(text(digit), "how-many-matches"),
      { number: counts[Number(digit)] },
      digit,
    );
  assert.deepEqual(answer(text("1+1=2"), "how-many-matches"), { number: 13 });
  assert.deepEqual(answer(text("9−3 = 6"), "how-many-matches"), { number: 20 });
});

test("how-many-matches and count-squares on the gallery's pictures", () => {
  assert.deepEqual(answer(gallery[0], "how-many-matches"), { number: 15 });
  assert.deepEqual(answer(gallery[1], "how-many-matches"), { number: 10 });
  assert.deepEqual(answer(gallery[1], "how-many-matches", { length: 5 }), { number: 16 });
  assert.deepEqual(answer(gallery[1], "count-squares"), { number: 3 });
  assert.deepEqual(answer(gallery[5], "count-squares"), { number: 5 });
  assert.deepEqual(answer(gallery[10], "count-squares"), { number: 14 });
  assert.deepEqual(answer(gallery[7], "how-many-matches"), { number: 9 });
  const ghosts = prove("matchsticks", gallery[9], { ask: "how-many-matches" });
  assert.deepEqual(ghosts.proved && ghosts.answer, { number: 10 });
  assert.equal(ghosts.reads.length, 10);
  const squares = prove("matchsticks", gallery[1], { ask: "count-squares" });
  assert.deepEqual(squares.reads, matchsticksSolver.facts(gallery[1]!));
});

test("a mark on a text, and an empty place a count leaves out, are facts it does not read", () => {
  const task = {
    solver: "matchsticks",
    scene: gallery[3],
    question: { ask: "how-many-matches" },
    options: numbers([16, 17, 18, 19, 20]),
    key: 2,
  };
  assert.deepEqual(checkTask(task), [
    "scene: marks[0] is a fact the solver did not read; the task does not need it",
    "scene: marks[1] is a fact the solver did not read; the task does not need it",
  ]);
  const ghosts = {
    solver: "matchsticks",
    scene: gallery[9],
    question: { ask: "how-many-matches" },
    options: numbers([10, 11, 12, 13, 14]),
    key: 0,
  };
  assert.deepEqual(checkTask(ghosts), [
    "scene: sticks[6] is a fact the solver did not read; the task does not need it",
    "scene: sticks[9] is a fact the solver did not read; the task does not need it",
  ]);
});

test("move-one names the one offered option one match moved reaches", () => {
  assert.deepEqual(answer(gallery[2], "move-one", undefined, texts(["0+4=4", "8+4=4", "6-4=2"])), {
    text: "0+4=4",
  });
  // Both 9 and 0 can be made of a 6: offered together, it cannot be told which is meant.
  assert.deepEqual(answer(text("6"), "move-one", undefined, numbers([0, 9])), {
    why: "more than one option offered is reached by moving one match",
    candidates: numbers([0, 9]),
  });
  assert.deepEqual(answer(text("6"), "move-one", undefined, numbers([5, 8])), {
    why: "no option offered is reached by moving one match",
    candidates: [],
  });
  // A false sum reached is no answer.
  assert.deepEqual(answer(text("5+3=7"), "move-one", undefined, texts(["5+3=9", "6+3=8"])), {
    why: "no option offered is reached by moving one match to a true sum",
    candidates: [],
  });
  // The top of the 7 laid on the 1 makes 1 7: a move between two numbers proves nothing.
  assert.deepEqual(answer(text("7 1"), "move-one", undefined, numbers([17, 77])), {
    why: "only a match moved between two numbers, or between a number and a sign, reaches it",
    candidates: [],
  });
});

test("a question of matches is refused where its picture or its givens do not fit it", () => {
  assert.deepEqual(refused(text("6"), { ask: "count-squares" }), [
    "question.ask: count-squares counts the squares of sticks on a square grid",
  ]);
  assert.deepEqual(refused(gallery[7], { ask: "count-squares" }), [
    "question.ask: count-squares counts the squares of sticks on a square grid",
  ]);
  assert.deepEqual(refused(gallery[1], { ask: "count-squares" }, { length: 4 }), [
    "givens.length: not a member of the givens of count-squares",
  ]);
  assert.deepEqual(refused(gallery[1], { ask: "how-many-matches" }, { length: 3 }), [
    "givens.length: the row drawn has 3 squares already; ask a longer one",
  ]);
  assert.deepEqual(refused(gallery[5], { ask: "how-many-matches" }, { length: 4 }), [
    "givens.length: a longer row is counted from a row of squares side by side, and the picture is none",
  ]);
  assert.deepEqual(refused(text("14"), { ask: "how-many-matches" }, { length: 4 }), [
    "givens.length: a longer row is counted from a row of squares side by side, and the picture is none",
  ]);
  assert.deepEqual(refused(gallery[1], { ask: "how-many-matches" }, { length: 1.5 }), [
    "givens.length: must be a whole number",
  ]);
  assert.deepEqual(refused(gallery[1], { ask: "how-many-matches" }, { options: [] }), [
    "givens.options: not a member of the givens of how-many-matches",
  ]);
  assert.deepEqual(refused(gallery[1], { ask: "move-one" }, undefined, numbers([1, 2])), [
    "question.ask: move-one moves a match of a text of digits",
  ]);
  assert.deepEqual(refused(text("6"), { ask: "move-one" }), [
    "options: move-one asks which option one match moved reaches; offer them",
  ]);
  assert.deepEqual(
    refused(text("5+3=7"), { ask: "move-one" }, undefined, [
      { number: 8 },
      { text: "5 + 2 = 7" },
      { text: "5+2=7" },
      { truth: true },
    ]),
    [
      'options[0]: a sum\'s options are texts, as {"text": "5 + 2 = 7"}',
      "options[2]: is the same as options[1]",
      "options[3]: move-one offers a number or a text",
    ],
  );
  assert.deepEqual(refused(text("6"), { ask: "move-one" }, undefined, numbers([9, 1.5])), [
    "options[1].number: must be a whole number, as a text of digits shows",
  ]);
  assert.deepEqual(refused(text("6"), { ask: "move-one" }, { options: [] }, numbers([9, 0])), [
    "givens.options: not a member of the givens of move-one",
  ]);
  assert.deepEqual(refused(text("6"), { ask: "move-one" }, 9), ["givens: must be an object"]);
  assert.deepEqual(refused(text("6"), { ask: "burn" }), [
    "question.ask: must be one of how-many-matches, count-squares, move-one",
  ]);
  assert.deepEqual(refused(undefined, { ask: "move-one" }, undefined, numbers([1, 2])), [
    "scene: move-one reads a scene of matchsticks, and the task has none",
  ]);
  assert.equal(matchsticksSolver.solve(undefined, { ask: "count-squares" }, {}).proved, false);
});
