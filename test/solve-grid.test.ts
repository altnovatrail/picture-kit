import assert from "node:assert/strict";
import { test } from "node:test";
import type { GridScene } from "../src/kinds/grid.ts";
import { SceneError } from "../src/render.ts";
import { gridSolver } from "../src/solve/grid.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("grid") as GridScene[];
const ask = (scene: unknown, question: unknown, givens: unknown) =>
  prove("grid", scene, question, givens);
const answer = (scene: unknown, question: unknown, givens: unknown) => {
  const proof = ask(scene, question, givens);
  return proof.proved ? proof.answer : proof.why;
};
const refused = (scene: unknown, question: unknown, givens?: unknown) => {
  try {
    prove("grid", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};

/** A door between two cells beside each other, on the side of the first that faces the second. */
const door = (a: [number, number], b: [number, number]) => ({
  cell: a,
  side: a[0] === b[0] ? (b[1] > a[1] ? "right" : "left") : b[0] > a[0] ? "bottom" : "top",
});
const at = (thing: string) => ({ thing });
const numbers = (...ns: number[]) => ns.map((number) => ({ number }));

// The examples of the topic of mazes and paths, built as its words say.
const mouseMaze = {
  kind: "grid",
  cells: [
    [at("food.cheese"), "", at("fruit.apple")],
    ["", at("animal.mouse"), at("fruit.pear")],
    [at("veg.carrot"), "", at("food.cookie")],
  ],
  walls: "all",
  doors: [
    door([2, 2], [1, 2]),
    door([1, 2], [1, 1]),
    door([2, 2], [2, 1]),
    door([1, 3], [2, 3]),
    door([2, 3], [3, 3]),
    door([3, 1], [3, 2]),
    door([3, 2], [3, 3]),
  ],
};
const snail = {
  kind: "grid",
  cells: [
    [at("nature.leaf"), "", "", ""],
    ["", "", "", ""],
    [at("nature.rock"), at("nature.rock"), "", ""],
    [at("animal.snail"), "", "", ""],
  ],
};
const catRooms = {
  kind: "grid",
  cells: [
    ["", "", ""],
    ["", at("animal.cat"), ""],
    ["", "", at("animal.fish")],
  ],
  walls: "all",
  doors: [
    door([2, 2], [1, 2]),
    door([1, 2], [1, 3]),
    door([1, 3], [2, 3]),
    door([2, 3], [3, 3]),
    door([2, 2], [3, 2]),
    door([3, 2], [3, 1]),
    door([3, 1], [2, 1]),
    door([2, 1], [1, 1]),
    door([1, 1], [1, 2]),
  ],
};

test("the topic's examples of grids prove their keys under every order of the options", () => {
  const tasks = [
    {
      scene: mouseMaze,
      question: { ask: "reaches" },
      givens: { walker: "animal.mouse" },
      options: ["food.cheese", "fruit.apple", "fruit.pear", "food.cookie", "veg.carrot"].map(
        (thing) => ({ thing }),
      ),
      key: 0,
    },
    {
      scene: snail,
      question: { ask: "fewest-steps" },
      givens: { walker: "animal.snail", goal: "nature.leaf" },
      options: numbers(3, 5, 6, 7, 8),
      key: 3,
    },
    {
      scene: catRooms,
      question: { ask: "fewest-steps" },
      givens: { walker: "animal.cat", goal: "animal.fish" },
      options: numbers(2, 3, 4, 5, 8),
      key: 2,
    },
  ];
  for (const task of tasks)
    for (const turned of turns({ solver: "grid", ...task }))
      assert.deepEqual(checkTask(turned), [], JSON.stringify(task.question));
});

test("reaches finds the one thing the gaps lead to, and reads every thing, wall and door", () => {
  assert.deepEqual(ask(mouseMaze, { ask: "reaches" }, { walker: "animal.mouse" }), {
    proved: true,
    answer: { thing: "food.cheese" },
    reads: [
      "cells[0][0]",
      "cells[0][2]",
      "cells[1][1]",
      "cells[1][2]",
      "cells[2][0]",
      "cells[2][2]",
      "walls",
      "doors",
    ],
  });
  const robot = gallery[14]!; // the robot, a rock and the gift, with a drawn way
  assert.deepEqual(answer(robot, { ask: "reaches" }, { walker: "toy.robot" }), {
    thing: "toy.gift",
  });
  // From the pear's room, the gaps lead to the apple, the biscuit and the carrot.
  const pear = { ...mouseMaze, cells: mouseMaze.cells.map((row) => [...row]) };
  pear.cells[1]![1] = "";
  pear.cells[1]![2] = at("animal.mouse");
  assert.match(
    String(answer(pear, { ask: "reaches" }, { walker: "animal.mouse" })),
    /reaches an apple and a carrot and a biscuit/,
  );
  const shut = { ...mouseMaze, doors: mouseMaze.doors.slice(3) };
  const none = ask(shut, { ask: "reaches" }, { walker: "animal.mouse" });
  assert.equal(none.proved, false);
  assert.deepEqual(!none.proved && none.candidates, []);
  assert.match(!none.proved ? none.why : "", /reaches none of the things/);
});

test("fewest-steps counts steps, not squares, round rocks and through gaps", () => {
  assert.deepEqual(
    ask(snail, { ask: "fewest-steps" }, { walker: "animal.snail", goal: "nature.leaf" }),
    {
      proved: true,
      answer: { number: 7 },
      reads: ["cells[0][0]", "cells[2][0]", "cells[2][1]", "cells[3][0]"],
    },
  );
  assert.deepEqual(
    answer(catRooms, { ask: "fewest-steps" }, { walker: "animal.cat", goal: "animal.fish" }),
    { number: 4 },
  );
  assert.deepEqual(
    answer(gallery[9], { ask: "fewest-steps" }, { walker: "animal.snail", goal: "nature.leaf" }),
    { number: 10 },
  );
  assert.deepEqual(
    answer(gallery[14], { ask: "fewest-steps" }, { walker: "toy.robot", goal: "toy.gift" }),
    { number: 8 },
  );
  // A cell left out of the board is in the way, and is read.
  const holed = { ...snail, cells: snail.cells.map((row): unknown[] => [...row]) };
  holed.cells[1]![2] = null;
  const round = ask(
    holed,
    { ask: "fewest-steps" },
    { walker: "animal.snail", goal: "nature.leaf" },
  );
  assert.deepEqual(round.proved && round.answer, { number: 9 });
  assert.ok(round.reads.includes("cells[1][2]"));
  // A wall in a list closes its line, and a door in it opens it again.
  const walled = { ...snail, walls: [{ cell: [3, 3], side: "top" }] };
  assert.deepEqual(
    answer(walled, { ask: "fewest-steps" }, { walker: "animal.snail", goal: "nature.leaf" }),
    { number: 9 },
  );
  const opened = { ...walled, doors: [{ cell: [3, 3], side: "top" }] };
  assert.deepEqual(
    answer(opened, { ask: "fewest-steps" }, { walker: "animal.snail", goal: "nature.leaf" }),
    { number: 7 },
  );
});

test("the gallery's winding maze leads from the mouse to the cheese, row by row", () => {
  const maze = gallery[3]!;
  const proof = ask(maze, { ask: "fewest-steps" }, { walker: "animal.mouse", goal: "food.cheese" });
  assert.deepEqual(proof.proved && proof.answer, { number: 24 });
  assert.deepEqual(proof.reads, ["cells[0][0]", "cells[4][4]", "walls", "doors"]);
});

test("a goal no way leads to has no answer", () => {
  const maze = gallery[3]! as { walls: object[] };
  const closed = { ...maze, walls: [...maze.walls, { cell: [2, 3], side: "right" }] };
  const proof = ask(
    closed,
    { ask: "fewest-steps" },
    { walker: "animal.mouse", goal: "food.cheese" },
  );
  assert.equal(proof.proved, false);
  assert.deepEqual(!proof.proved && proof.candidates, []);
  assert.match(!proof.proved ? proof.why : "", /no way leads from mouse to piece of cheese/);
});

test("a question, givens or cells the questions do not read are refused with their paths", () => {
  assert.deepEqual(refused(snail, { ask: "where" }, {}), [
    "question.ask: must be one of reaches, fewest-steps",
  ]);
  assert.deepEqual(refused(snail, { ask: "reaches", of: 1 }, { walker: "animal.snail" }), [
    "question.of: not a member of a question reaches",
  ]);
  assert.deepEqual(refused(snail, { ask: "reaches" }), [
    'givens: must be an object with walker, as {"walker": "animal.mouse"}',
  ]);
  assert.deepEqual(
    refused(snail, { ask: "reaches" }, { walker: "animal.snail", goal: "nature.leaf" }),
    ["givens.goal: not a member of the givens of reaches"],
  );
  assert.deepEqual(refused(snail, { ask: "fewest-steps" }, { walker: "animal.cat" }), [
    "givens.walker: no cell holds cat",
    "givens.goal: must be an object id or a thing",
  ]);
  assert.deepEqual(
    refused(snail, { ask: "fewest-steps" }, { walker: "nature.rock", goal: "animal.snail" }),
    [
      "givens.walker: is a rock, which only stands in the way; it is no walker",
      "givens.walker: 2 cells hold rocks; it stands in one",
    ],
  );
  assert.deepEqual(
    refused(snail, { ask: "fewest-steps" }, { walker: "animal.snail", goal: "animal.snail" }),
    ["givens.goal: is the walker itself"],
  );
  assert.deepEqual(refused(gallery[2], { ask: "reaches" }, { walker: "animal.cat" }), [
    "givens.walker: no cell holds cat",
    'cells[0][0]: holds the text "2"; reaches reads things, rocks, walls and doors',
    'cells[0][1]: holds the text "7"; reaches reads things, rocks, walls and doors',
    'cells[0][2]: holds the text "6"; reaches reads things, rocks, walls and doors',
    'cells[1][0]: holds the text "9"; reaches reads things, rocks, walls and doors',
    'cells[1][1]: holds the text "5"; reaches reads things, rocks, walls and doors',
    'cells[1][2]: holds the text "1"; reaches reads things, rocks, walls and doors',
    'cells[2][0]: holds the text "4"; reaches reads things, rocks, walls and doors',
    'cells[2][1]: holds a "?", which would show the answer',
    'cells[2][2]: holds the text "8"; reaches reads things, rocks, walls and doors',
  ]);
  const alone = { kind: "grid", cells: [[at("animal.cat"), at("nature.rock"), ""]] };
  assert.deepEqual(refused(alone, { ask: "reaches" }, { walker: "animal.cat" }), [
    "question.ask: reaches needs a thing on the board besides the walker and rocks",
  ]);
  const text = {
    kind: "grid",
    cells: [[at("animal.cat"), { text: "A", fill: "red" }, { thing: { ask: true } }]],
  };
  assert.deepEqual(refused(text, { ask: "reaches" }, { walker: "animal.cat" }), [
    'cells[0][1]: holds the text "A"; reaches reads things, rocks, walls and doors',
    'cells[0][2]: holds a "?", which would show the answer',
  ]);
  // A broken scene is told first; the question and givens are read once the scene passes.
  assert.deepEqual(refused({ kind: "grid", cells: [] }, { ask: "reaches" }, { walker: 3 }), [
    "cells: must hold at least 1",
  ]);
  assert.deepEqual(refused(undefined, { ask: "reaches" }, { walker: 3 }), [
    "scene: reaches reads a scene of grid, the maze, and the task has none",
    "givens.walker: must be an object id or a thing",
  ]);
});

test("a drawn way, or a sum beside the rows, is a fact the questions do not read", () => {
  const task = {
    solver: "grid",
    scene: gallery[14],
    question: { ask: "fewest-steps" },
    givens: { walker: "toy.robot", goal: "toy.gift" },
    options: numbers(8, 5, 6, 7, 9),
    key: 0,
  };
  assert.deepEqual(checkTask(task), [
    "scene: path is a fact the solver did not read; the task does not need it",
  ]);
  const summed = {
    ...snail,
    rightLabels: ["1", "2", "3", "4"],
    bottomLabels: ["5", "6", "7", "8"],
  };
  assert.deepEqual(
    checkTask({
      ...task,
      scene: summed,
      givens: { walker: "animal.snail", goal: "nature.leaf" },
      options: numbers(7, 5, 6, 8, 9),
    }),
    [
      "scene: rightLabels is a fact the solver did not read; the task does not need it",
      "scene: bottomLabels is a fact the solver did not read; the task does not need it",
    ],
  );
});

test("the solver lists its questions and facts, and reads no missing scene", () => {
  assert.deepEqual(gridSolver.questions, ["reaches", "fewest-steps"]);
  assert.equal(
    gridSolver.solve(undefined, { ask: "reaches" }, { walker: "animal.cat" }).proved,
    false,
  );
  assert.deepEqual(gridSolver.facts(gallery[3]!).slice(0, 3), [
    "cells[0][0]",
    "cells[4][4]",
    "walls[0]",
  ]);
  assert.deepEqual(gridSolver.facts(mouseMaze as GridScene).slice(-8), [
    "walls",
    "doors[0]",
    "doors[1]",
    "doors[2]",
    "doors[3]",
    "doors[4]",
    "doors[5]",
    "doors[6]",
  ]);
  const left = { kind: "grid", cells: [[null, "", { fill: "red" }, "7"]] } as GridScene;
  assert.deepEqual(gridSolver.facts(left), ["cells[0][0]", "cells[0][3]"]);
});
