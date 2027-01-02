import assert from "node:assert/strict";
import { test } from "node:test";
import type { GridScene } from "../src/kinds/grid.ts";
import { SceneError } from "../src/render.ts";
import { gridSolver } from "../src/solve/grid.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { examples, pictures, turns } from "./uses.ts";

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
    "question.ask: must be one of reaches, fewest-steps, next-to, two-steps, between, how-many-beside, at-cell, at-crossing, pieces-after-cuts, largest-piece, right-cut, from-windows, one-from-each, odd-neighbours, by-marks, same-marks, how-many-fillings",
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
  assert.deepEqual(gridSolver.questions, [
    "reaches",
    "fewest-steps",
    "next-to",
    "two-steps",
    "between",
    "how-many-beside",
    "at-cell",
    "at-crossing",
    "pieces-after-cuts",
    "largest-piece",
    "right-cut",
    "from-windows",
    "one-from-each",
    "odd-neighbours",
    "by-marks",
    "same-marks",
    "how-many-fillings",
  ]);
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

// The boards of things and the cut sheets of grade 1, as the gallery draws them.
const fruit = gallery[53]!; // apple, pear, lemon; strawberry, kiwi, banana; melon, peach, mango
const animals = gallery[54]!; // four rows of animals with empty cells between
const toys = gallery[55]!; // teddy, ball, kite, drum; doll, robot, yo-yo, bell
const crossing = gallery[56]!; // kite, ball, drum; cat, doll, car; duck, teddy, bell
const twoByFour = gallery[58]!; // pieces of 2, 2 and 4
const threeByFour = gallery[59]!; // pieces of 3, 4, 3 and 2
const things = (...ts: string[]) => ts.map((thing) => ({ thing }));

test("the topics' examples of boards and sheets prove their keys under every order of the options", () => {
  const tasks = [
    {
      scene: fruit,
      question: { ask: "two-steps", of: "fruit.lemon", steps: ["left", "down"] },
      options: things(
        "fruit.kiwi",
        "fruit.pear",
        "fruit.banana",
        "fruit.peach",
        "fruit.strawberry",
      ),
      key: 0,
    },
    {
      scene: twoByFour,
      question: { ask: "pieces-after-cuts" },
      options: numbers(1, 2, 3, 4, 8),
      key: 2,
    },
    {
      scene: threeByFour,
      question: { ask: "largest-piece" },
      options: numbers(2, 3, 4, 5, 12),
      key: 2,
    },
    {
      scene: crossing,
      question: { ask: "at-crossing", row: "animal.cat", column: "toy.soccer-ball" },
      options: things("toy.doll", "transport.car", "toy.teddy", "toy.kite", "animal.cat"),
      key: 0,
    },
  ];
  for (const task of tasks)
    for (const turned of turns({ solver: "grid", ...task }))
      assert.deepEqual(checkTask(turned), [], JSON.stringify(task.question));
});

test("the questions of places find a thing by its neighbours, steps, row and column", () => {
  assert.deepEqual(ask(fruit, { ask: "next-to", of: "fruit.kiwi", side: "up" }, undefined), {
    proved: true,
    answer: { thing: "fruit.pear" },
    reads: ["cells"],
  });
  assert.deepEqual(answer(fruit, { ask: "next-to", of: "fruit.kiwi", side: "left" }, undefined), {
    thing: "fruit.strawberry",
  });
  assert.deepEqual(
    answer(animals, { ask: "next-to", of: "animal.rabbit", side: "down" }, undefined),
    "the cell below a rabbit is empty",
  );
  assert.deepEqual(
    answer(
      fruit,
      { ask: "two-steps", of: "fruit.apple", steps: ["down", "right", "right"] },
      undefined,
    ),
    { thing: "fruit.banana" },
  );
  assert.deepEqual(answer(fruit, { ask: "at-cell", row: 3, col: 2 }, undefined), {
    thing: "fruit.peach",
  });
  assert.deepEqual(
    answer(animals, { ask: "at-cell", row: 1, col: 2 }, undefined),
    "the cell at row 1, column 2 is empty",
  );
  assert.deepEqual(
    answer(
      crossing,
      { ask: "at-crossing", row: "toy.soccer-ball", column: "animal.cat" },
      undefined,
    ),
    { thing: "toy.kite" },
  );
  assert.deepEqual(
    answer(animals, { ask: "at-crossing", row: "animal.cat", column: "animal.rabbit" }, undefined),
    "the cell where the row and the column meet is empty",
  );
  // How many beside counts things, not cells, up to the edge.
  assert.deepEqual(
    answer(animals, { ask: "how-many-beside", of: "animal.dog", side: "left" }, undefined),
    { number: 1 },
  );
  assert.deepEqual(
    answer(animals, { ask: "how-many-beside", of: "animal.dog", side: "down" }, undefined),
    { number: 1 },
  );
  assert.deepEqual(
    answer(animals, { ask: "how-many-beside", of: "animal.mouse", side: "up" }, undefined),
    { number: 1 },
  );
  assert.deepEqual(
    answer(toys, { ask: "how-many-beside", of: "toy.robot", side: "right" }, undefined),
    { number: 2 },
  );
  assert.deepEqual(
    answer(toys, { ask: "how-many-beside", of: "toy.teddy", side: "left" }, undefined),
    { number: 0 },
  );
});

test("between names the one thing between two, or counts them", () => {
  const between = (scene: unknown, of: string[], count?: boolean) =>
    ask(scene, { ask: "between", of, ...(count === undefined ? {} : { count }) }, undefined);
  assert.deepEqual(between(toys, ["toy.teddy", "toy.kite"]), {
    proved: true,
    answer: { thing: "toy.soccer-ball" },
    reads: ["cells"],
  });
  assert.deepEqual(
    between(toys, ["toy.drum", "toy.teddy"], true).proved &&
      between(toys, ["toy.drum", "toy.teddy"], true),
    {
      proved: true,
      answer: { number: 2 },
      reads: ["cells"],
    },
  );
  assert.deepEqual(
    answer(fruit, { ask: "between", of: ["fruit.mango", "fruit.lemon"] }, undefined),
    { thing: "fruit.banana" },
  );
  assert.deepEqual(
    answer(animals, { ask: "between", of: ["animal.cat", "animal.duck"], count: true }, undefined),
    { number: 0 },
  );
  const none = between(animals, ["animal.cat", "animal.duck"]);
  assert.equal(none.proved, false);
  assert.deepEqual(!none.proved && none.candidates, []);
  assert.match(!none.proved ? none.why : "", /nothing stands between a cat and a duck/);
  const two = between(toys, ["toy.teddy", "toy.drum"]);
  assert.equal(two.proved, false);
  assert.deepEqual(!two.proved && two.candidates, things("toy.soccer-ball", "toy.kite"));
  assert.deepEqual(
    checkTask({
      solver: "grid",
      scene: toys,
      question: { ask: "between", of: ["toy.teddy", "toy.drum"] },
      options: [
        ...things("toy.soccer-ball", "toy.kite", "toy.doll", "toy.bell"),
        { undecided: true },
      ],
      key: 4,
    }),
    [],
  );
});

test("the questions of places refuse a thing not on the board, a step off it, and givens", () => {
  assert.deepEqual(refused(fruit, { ask: "next-to", of: "fruit.lemon", side: "right" }), [
    "question.side: no cell stands right of a lemon, which is at the edge of the board",
  ]);
  assert.deepEqual(refused(fruit, { ask: "next-to", of: "animal.cat", side: "north" }), [
    "question.of: no cell holds cat",
    "question.side: must be one of left, right, up, down",
  ]);
  assert.deepEqual(refused(fruit, { ask: "two-steps", of: "fruit.lemon", steps: ["up", "left"] }), [
    "question.steps[0]: goes off the board",
  ]);
  assert.deepEqual(refused(fruit, { ask: "two-steps", of: "fruit.lemon", steps: ["left"] }), [
    "question.steps: must hold at least 2",
  ]);
  assert.deepEqual(
    refused(fruit, { ask: "two-steps", of: "fruit.lemon", steps: ["left", "right"] }),
    ["question.steps: come back to where they start, which names the answer"],
  );
  assert.deepEqual(
    refused(fruit, { ask: "two-steps", of: "fruit.lemon", steps: ["left", "back"] }),
    ["question.steps[1]: must be one of left, right, up, down"],
  );
  assert.deepEqual(
    refused(fruit, { ask: "between", of: ["fruit.apple", "fruit.kiwi"], count: 1 }),
    [
      "question.count: must be true or false",
      "question.of: apple and kiwi stand in no one row or column",
    ],
  );
  assert.deepEqual(refused(fruit, { ask: "between", of: ["fruit.apple", "fruit.apple"] }), [
    "question.of[1]: is the thing of question.of[0]; name another",
  ]);
  assert.deepEqual(refused(fruit, { ask: "at-cell", row: 4, col: 0 }), [
    "question.row: must be from 1 to 3",
    "question.col: must be from 1 to 3",
  ]);
  assert.deepEqual(
    refused(fruit, { ask: "at-crossing", row: "fruit.kiwi", column: "fruit.kiwi" }),
    ["question.column: is the thing of question.row; name another"],
  );
  assert.deepEqual(refused(fruit, { ask: "at-cell", row: 1, col: 1 }, { walker: "fruit.apple" }), [
    "givens.walker: not a member of the givens of this solver, which takes none",
  ]);
  const twice = { kind: "grid", cells: [[at("fruit.apple"), at("fruit.apple"), at("fruit.pear")]] };
  assert.deepEqual(refused(twice, { ask: "how-many-beside", of: "fruit.apple", side: "right" }), [
    "question.of: 2 cells hold apples; it stands in one",
  ]);
  const odd = { kind: "grid", cells: [[at("fruit.apple"), "7", { ask: true }, null]] };
  assert.deepEqual(refused(odd, { ask: "at-cell", row: 1, col: 1 }), [
    'cells[0][1]: holds the text "7"; at-cell reads things',
    'cells[0][2]: holds a "?", which would show the answer',
    "cells[0][3]: is left out of the board; at-cell reads whole rows and columns",
  ]);
  assert.deepEqual(refused(undefined, { ask: "at-crossing", row: "fruit.kiwi", column: 3 }), [
    "scene: at-crossing reads a scene of grid, the board, and the task has none",
    "question.column: must be an object id or a thing",
  ]);
  assert.deepEqual(refused(undefined, { ask: "at-cell", row: 11, col: 1 }), [
    "scene: at-cell reads a scene of grid, the board, and the task has none",
    "question.row: must be from 1 to 10",
  ]);
  // Walls are no fact of a question of places: the gate refuses them unread.
  assert.deepEqual(
    checkTask({
      solver: "grid",
      scene: { ...fruit, walls: [{ cell: [1, 1], side: "right" }] },
      question: { ask: "at-cell", row: 1, col: 1 },
      options: things("fruit.apple", "fruit.pear", "fruit.lemon", "fruit.kiwi", "fruit.mango"),
      key: 0,
    }),
    ["scene: walls[0] is a fact the solver did not read; the task does not need it"],
  );
});

test("the cut questions count the pieces of a sheet and the cells of the biggest", () => {
  assert.deepEqual(ask(twoByFour, { ask: "pieces-after-cuts" }, undefined), {
    proved: true,
    answer: { number: 3 },
    reads: ["cells", "walls"],
  });
  assert.deepEqual(answer(twoByFour, { ask: "largest-piece" }, undefined), { number: 4 });
  assert.deepEqual(answer(threeByFour, { ask: "pieces-after-cuts" }, undefined), { number: 4 });
  assert.deepEqual(answer(gallery[60], { ask: "largest-piece" }, undefined), { number: 3 });
  assert.deepEqual(answer(gallery[60], { ask: "pieces-after-cuts" }, undefined), { number: 3 });
  // A sheet with no cuts is one piece; with walls everywhere, a piece a cell; a hole in it counts.
  const plain = {
    kind: "grid",
    cells: [
      ["", ""],
      ["", ""],
    ],
  };
  assert.deepEqual(ask(plain, { ask: "pieces-after-cuts" }, undefined), {
    proved: true,
    answer: { number: 1 },
    reads: ["cells"],
  });
  assert.deepEqual(answer({ ...plain, walls: "all" }, { ask: "largest-piece" }, undefined), {
    number: 1,
  });
  const holed = { kind: "grid", cells: [["", null, ""]] };
  assert.deepEqual(answer(holed, { ask: "pieces-after-cuts" }, undefined), { number: 2 });
});

test("the cut questions refuse a sheet with things, gaps in cuts, and cuts that part nothing", () => {
  const sheet = {
    kind: "grid",
    cells: [
      [at("fruit.apple"), "3", { ask: true }],
      [{ fill: "red" }, "", ""],
    ],
    doors: [{ cell: [2, 2], side: "right" }],
    walls: [
      { cell: [1, 1], side: "top" },
      { cell: [2, 2], side: "right" },
    ],
  };
  assert.deepEqual(refused(sheet, { ask: "pieces-after-cuts" }, {}), [
    "cells[0][0]: holds an apple; pieces-after-cuts reads an empty sheet and its cuts",
    'cells[0][1]: holds the text "3"; pieces-after-cuts reads an empty sheet and its cuts',
    'cells[0][2]: holds a "?"; pieces-after-cuts reads an empty sheet and its cuts',
    "doors: pieces-after-cuts reads cuts from edge to edge, and a door is a gap in one",
    "walls[0]: lies on the edge of the sheet, and cuts nothing",
    "walls[1]: the sheet holds together across it; a cut runs on until it parts the sheet",
  ]);
  const thingAsk = {
    kind: "grid",
    cells: [[{ thing: { ask: true } }, null]],
    walls: [{ cell: [1, 1], side: "right" }],
  };
  assert.deepEqual(refused(thingAsk, { ask: "largest-piece" }), [
    'cells[0][0]: holds a "?"; largest-piece reads an empty sheet and its cuts',
    "walls[0]: lies on the edge of the sheet, and cuts nothing",
  ]);
  assert.deepEqual(refused(undefined, { ask: "largest-piece" }), [
    "scene: largest-piece reads a scene of grid, the sheet and its cuts, and the task has none",
  ]);
  assert.equal(gridSolver.solve(undefined, { ask: "largest-piece" }, undefined).proved, false);
});

const cutOf = (sheet: object, ...walls: [number, number, string][]) => ({
  ...sheet,
  walls: walls.map(([r, c, side]) => ({ cell: [r, c], side })),
});
const cutRefused = (scene: unknown, question: unknown, choices: unknown[]) => {
  try {
    prove("grid", scene, question, undefined, pictures(choices));
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const cutAnswer = (scene: unknown, question: unknown, choices: unknown[]) => {
  const proof = prove("grid", scene, question, undefined, pictures(choices));
  return proof.proved ? proof.answer : proof.why;
};
const sheet = { kind: "grid", cells: [Array(4).fill(""), Array(4).fill("")] };
const halves = cutOf(sheet, [1, 2, "right"], [2, 2, "right"]);
const uneven = cutOf(sheet, [1, 1, "right"], [2, 1, "right"], [1, 3, "right"], [2, 3, "right"]);
const strips = cutOf(
  sheet,
  ...[1, 2, 3].flatMap((c): [number, number, string][] => [
    [1, c, "right"],
    [2, c, "right"],
  ]),
);

test("right-cut picks the one cut into pieces of one shape, k of them, turned over with flip", () => {
  const corner = gallery[61]!;
  const dominoes = cutOf(
    corner,
    [1, 1, "bottom"],
    [1, 2, "bottom"],
    [2, 1, "right"],
    [3, 1, "right"],
    [2, 2, "bottom"],
    [2, 3, "bottom"],
  );
  const square = cutOf(corner, [2, 1, "right"], [3, 1, "right"], [1, 2, "bottom"]);
  const task = {
    solver: "grid",
    scene: corner,
    question: { ask: "right-cut", k: 4 },
    ...pictures([dominoes, square]),
    key: 0,
  };
  for (const t of turns(task)) assert.deepEqual(checkTask(t), []);
  assert.deepEqual(cutAnswer(sheet, { ask: "right-cut", k: 2 }, [halves, uneven, strips]), {
    letter: "A",
  });
  assert.deepEqual(cutAnswer(sheet, { ask: "right-cut", k: 4 }, [halves, uneven, strips]), {
    letter: "C",
  });
  assert.equal(
    cutAnswer(sheet, { ask: "right-cut" }, [halves, uneven, strips]),
    "options alike all show the sheet cut into pieces of one shape",
  );
  // An S and a Z: one shape only when a piece may be turned over.
  const zigzag = {
    kind: "grid",
    cells: [
      [null, "", "", "", "", null],
      ["", "", null, null, "", ""],
    ],
  };
  const zigzags = [
    cutOf(zigzag, [1, 3, "right"]),
    cutOf(zigzag, [1, 2, "right"]),
    cutOf(zigzag, [2, 2, "top"]),
  ];
  assert.deepEqual(cutAnswer(zigzag, { ask: "right-cut", flip: true }, zigzags), {
    letter: "A",
  });
  assert.equal(
    cutAnswer(zigzag, { ask: "right-cut" }, zigzags),
    "no picture option shows the sheet cut into pieces of one shape",
  );
});

test("right-cut refuses a sheet with more than its cells, and options that are no cut of it", () => {
  assert.deepEqual(cutRefused(sheet, { ask: "right-cut", k: 10, flip: 1 }, [halves, uneven]), [
    "question.k: must be from 2 to 9",
    "question.flip: must be true or false",
  ]);
  assert.deepEqual(cutRefused(halves, { ask: "right-cut" }, [halves, uneven]), [
    "walls: the sheet is drawn uncut; each picture option draws its cut",
  ]);
  assert.deepEqual(
    cutRefused({ ...sheet, colLabels: ["a", "b", "c", "d"] }, { ask: "right-cut" }, [
      halves,
      uneven,
    ]),
    ["colLabels: right-cut reads an empty sheet"],
  );
  const ring = {
    kind: "grid",
    cells: [
      ["", "", ""],
      ["", null, ""],
      ["", "", ""],
    ],
  };
  assert.deepEqual(cutRefused(ring, { ask: "right-cut" }, [halves, uneven]), [
    "cells[1][1]: a hole inside the sheet; a place left out reaches its edge",
    "choices[0].cells: a picture option cuts the cells of the sheet",
    "choices[1].cells: a picture option cuts the cells of the sheet",
  ]);
  assert.deepEqual(
    cutRefused(sheet, { ask: "right-cut" }, [
      halves,
      sheet,
      { ...sheet, walls: "all" },
      { ...halves, cells: [Array(4).fill(""), ["", "", "", null]] },
      cutOf(sheet, [1, 2, "right"]),
      { ...halves, colLabels: ["a", "b", "c", "d"] },
    ]),
    [
      "choices[1].walls: a picture option draws its cut as walls",
      "choices[2].walls: a picture option draws its cut as walls",
      "choices[3].cells: a picture option cuts the cells of the sheet",
      "choices[4].walls[0]: the sheet holds together across it; a cut runs on until it parts the sheet",
      "choices[5].colLabels: a cut is its walls alone",
    ],
  );
  assert.deepEqual(
    cutRefused(sheet, { ask: "right-cut" }, [
      halves,
      cutOf(sheet, [2, 2, "right"], [1, 2, "right"]),
    ]),
    ["choices[1]: looks the same as choices[0]"],
  );
});

test("fewest-steps by a thing to fetch first adds the way to it and the way on", () => {
  const cells = (rocks: [number, number][], more: [number, number, string][]) =>
    Array.from({ length: 5 }, (_, r) =>
      Array.from({ length: 5 }, (_, c) => {
        if (rocks.some(([y, x]) => y === r + 1 && x === c + 1)) return at("nature.rock");
        const thing = more.find(([y, x]) => y === r + 1 && x === c + 1);
        return thing ? at(thing[2]) : "";
      }),
    );
  const things: [number, number, string][] = [
    [1, 1, "animal.rabbit"],
    [3, 5, "place.house"],
    [5, 1, "veg.carrot"],
  ];
  const rocks: [number, number][] = [
    [2, 3],
    [3, 3],
    [4, 3],
    [5, 3],
  ];
  const board = { kind: "grid", cells: cells(rocks, things) };
  const fewest = { ask: "fewest-steps" };
  const givens = { walker: "animal.rabbit", goal: "place.house" };
  const via = { ...givens, via: "veg.carrot" };
  assert.deepEqual(answer(board, fewest, givens), { number: 6 });
  assert.deepEqual(answer(board, fewest, via), { number: 14 });
  assert.deepEqual(ask(board, fewest, via).reads, ask(board, fewest, givens).reads);
  // The goal may lie on the way to the thing: the walker passes it and comes back.
  const past = { kind: "grid", cells: [["animal.rabbit", "place.house", "veg.carrot"].map(at)] };
  assert.deepEqual(answer(past, fewest, via), { number: 3 });
  const shut = { kind: "grid", cells: cells([...rocks, [1, 3]], things) };
  assert.equal(answer(shut, fewest, via), "no way leads from carrot to house");
  const lost = { kind: "grid", cells: cells([...rocks, [4, 1], [5, 2]], things) };
  assert.equal(answer(lost, fewest, via), "no way leads from rabbit to carrot");
  assert.deepEqual(refused(board, fewest, { ...givens, via: "animal.rabbit" }), [
    "givens.via: is the walker itself",
  ]);
  assert.deepEqual(refused(board, fewest, { ...givens, via: "place.house" }), [
    "givens.via: is the goal itself",
  ]);
  assert.deepEqual(refused(board, fewest, { ...givens, via: "fruit.pear" }), [
    "givens.via: no cell holds pear",
  ]);
  assert.deepEqual(
    refused(board, { ask: "reaches" }, { walker: "animal.rabbit", via: "veg.carrot" }),
    ["givens.via: not a member of the givens of reaches"],
  );
  // Against every walk of the board, step by step, over cells and whether the thing is fetched.
  for (let seed = 1; seed <= 40; seed++) {
    const free = Array.from({ length: 25 }, (_, i) => i).sort(
      (a, b) => (((a + 3) * seed * 7919) % 101) - (((b + 3) * seed * 7919) % 101) || a - b,
    );
    const spot = (i: number): [number, number] => [Math.floor(i / 5) + 1, (i % 5) + 1];
    const [walker, goal, fetch, ...rest] = free;
    const stones = rest.slice(0, 8);
    let states = new Set([`${walker} 0`]);
    const known = new Set(states);
    let steps = 0;
    while (states.size > 0 && !states.has(`${goal} 1`)) {
      const next = new Set<string>();
      for (const state of states) {
        const [i, done] = state.split(" ").map(Number) as [number, number];
        for (const [to, ok] of [
          [i - 5, i >= 5],
          [i + 5, i < 20],
          [i - 1, i % 5 > 0],
          [i + 1, i % 5 < 4],
        ] as [number, boolean][]) {
          const there = `${to} ${done || to === fetch ? 1 : 0}`;
          if (ok && !stones.includes(to) && !known.has(there)) {
            known.add(there);
            next.add(there);
          }
        }
      }
      states = next;
      steps++;
    }
    const grid = cells(stones.map(spot), [
      [...spot(walker!), "animal.rabbit"],
      [...spot(goal!), "place.house"],
      [...spot(fetch!), "veg.carrot"],
    ]);
    const got = answer({ kind: "grid", cells: grid }, fewest, via);
    if (states.size === 0) assert.match(String(got), /^no way leads/, `seed ${seed}`);
    else assert.deepEqual(got, { number: steps }, `seed ${seed}`);
  }
});
