import assert from "node:assert/strict";
import { test } from "node:test";
import type { PuzzlegridScene } from "../src/kinds/puzzlegrid.ts";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { puzzlegridSolver } from "../src/solve/puzzlegrid.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("puzzlegrid") as PuzzlegridScene[];
const numbers = (...list: number[]) => list.map((number) => ({ number }));
const answer = (scene: unknown, question: unknown, givens?: unknown) => {
  const proof = prove("puzzlegrid", scene, question, givens);
  return proof.proved ? proof.answer : { why: proof.why, candidates: proof.candidates };
};
const refused = (scene: unknown, question: unknown, givens?: unknown) => {
  try {
    prove("puzzlegrid", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const grid = (rows: number, cols: number) =>
  Array.from({ length: rows }, () => Array.from({ length: cols }, () => "" as unknown));
const marks = (cells: unknown[][], more: object = {}) => ({
  kind: "puzzlegrid",
  rule: "marks",
  cells,
  ...more,
});
const stopped = "the search stopped after 2000000 steps or 1000 fillings";
const none = "no filling keeps the rule and the clues";

test("tasks of puzzle grids prove their keys under every order of the options", () => {
  const animals = ["animal.cat", "animal.dog", "animal.rabbit", "animal.mouse"];
  const tasks = [
    {
      scene: gallery[0],
      question: { ask: "in-cell" },
      options: [...numbers(1, 2, 3, 4), { undecided: true as const }],
      key: 3,
    },
    {
      scene: gallery[1],
      question: { ask: "in-cell" },
      options: [...animals.map((thing) => ({ thing })), { undecided: true as const }],
      key: 3,
    },
    {
      scene: gallery[3],
      question: { ask: "how-many-solutions" },
      options: numbers(2, 3, 4, 6, 12),
      key: 2,
    },
    {
      scene: gallery[7],
      question: { ask: "in-cell" },
      options: [{ truth: true }, { truth: false }],
      key: 0,
    },
    {
      scene: gallery[12],
      question: { ask: "in-cell" },
      givens: { marks: 5 },
      options: [{ truth: true }, { truth: false }],
      key: 0,
    },
    {
      scene: gallery[13],
      question: { ask: "in-cell" },
      options: numbers(2, 11, 13, 14, 15),
      key: 4,
    },
    {
      scene: gallery[14],
      question: { ask: "most-marks" },
      options: numbers(6, 8, 9, 10, 12),
      key: 2,
    },
    {
      scene: gallery[16],
      question: { ask: "how-many-solutions" },
      options: numbers(1, 2, 3, 4, 6),
      key: 1,
    },
    {
      scene: gallery[19],
      question: { ask: "in-cell" },
      options: numbers(1, 2, 3, 4, 5),
      key: 3,
    },
  ];
  for (const task of tasks)
    for (const turned of turns({ solver: "puzzlegrid", ...task }))
      assert.deepEqual(checkTask(turned), [], JSON.stringify(task.question));
});

test("the gallery's puzzle grids answer their questions", () => {
  const cell = { ask: "in-cell" };
  const cases: [number, unknown, unknown, unknown][] = [
    [0, cell, undefined, { number: 4 }],
    [1, cell, undefined, { thing: "animal.mouse" }],
    [2, cell, undefined, { thing: { shape: "triangle", color: "green" } }],
    [3, { ask: "how-many-solutions" }, undefined, { number: 4 }],
    [3, { ask: "solvable" }, undefined, { truth: true }],
    [4, cell, undefined, { number: 3 }],
    [5, cell, undefined, { number: 3 }],
    [6, cell, undefined, { number: 3 }],
    [7, cell, undefined, { truth: true }],
    [7, cell, { marks: 3 }, { truth: true }],
    [8, cell, undefined, { number: 7 }],
    [9, cell, undefined, { number: 4 }],
    [10, cell, undefined, { number: 2 }],
    [11, { ask: "how-many-solutions" }, undefined, { number: 3 }],
    [11, { ask: "how-many-marks" }, undefined, { number: 4 }],
    [11, { ask: "most-marks" }, undefined, { number: 4 }],
    [12, cell, { marks: 5 }, { truth: true }],
    [13, cell, undefined, { number: 15 }],
    [14, { ask: "most-marks" }, undefined, { number: 9 }],
    [14, { ask: "fewest-marks" }, undefined, { number: 0 }],
    [15, cell, undefined, { number: 5 }],
    [16, { ask: "how-many-solutions" }, undefined, { number: 2 }],
    [17, cell, undefined, { truth: true }],
    [18, cell, undefined, { number: 15 }],
    [19, cell, undefined, { number: 4 }],
  ];
  for (const [i, question, givens, value] of cases)
    assert.deepEqual(
      answer(gallery[i], question, givens),
      value,
      `${i} ${JSON.stringify(question)}`,
    );
});

test("fillings that answer differently, none at all, or too many prove nothing", () => {
  // Without the total, the counts leave five fillings, and (2, 5) holds a star in some of them.
  assert.deepEqual(answer(gallery[12], { ask: "in-cell" }), {
    why: "the grid has 5 fillings, and they answer differently",
    candidates: [{ truth: false }, { truth: true }],
  });
  assert.deepEqual(answer(gallery[12], { ask: "in-cell" }, { marks: 6 }), {
    why: "the grid has 3 fillings, and they answer differently",
    candidates: [{ truth: false }, { truth: true }],
  });
  const free = marks(grid(2, 2), { noTouch: true });
  assert.deepEqual(answer(free, { ask: "how-many-marks" }), {
    why: "the grid has 5 fillings, and they answer differently",
    candidates: numbers(1, 0),
  });
  assert.deepEqual(answer(free, { ask: "how-many-marks" }, { marks: 1 }), { number: 1 });
  const crowded = marks(grid(2, 2), { rowCounts: [2, 2], noTouch: true });
  for (const ask of ["most-marks", "fewest-marks", "how-many-marks"])
    assert.deepEqual(answer(crowded, { ask }), { why: none, candidates: [] }, ask);
  assert.deepEqual(answer(crowded, { ask: "solvable" }), { truth: false });
  assert.deepEqual(answer(crowded, { ask: "how-many-solutions" }), { number: 0 });
  // A cage of 2 round two places of a row asks for 1 twice.
  const cage = {
    kind: "puzzlegrid",
    rule: "latin",
    cells: [
      ["", "", ""],
      ["", { ask: true }, ""],
      ["", "", ""],
    ],
    cages: [
      {
        cells: [
          [1, 1],
          [1, 2],
        ],
        sum: 2,
      },
    ],
  };
  assert.deepEqual(answer(cage, { ask: "in-cell" }), { why: none, candidates: [] });
  // An empty square of 8 has more fillings than the search counts.
  const big = { kind: "puzzlegrid", rule: "latin", cells: grid(8, 8) };
  assert.deepEqual(answer(big, { ask: "how-many-solutions" }), { why: stopped, candidates: [] });
  assert.deepEqual(answer(big, { ask: "solvable" }), { truth: true });
  const asked = grid(8, 8);
  asked[0]![0] = { ask: true };
  assert.deepEqual(answer({ ...big, cells: asked }, { ask: "in-cell" }), {
    why: stopped,
    candidates: [],
  });
  // A tour of 49 places from (1, 2) has none, as a board coloured like a chessboard shows, but
  // the search runs out of steps before it has tried every way.
  const tour = grid(7, 7);
  tour[0]![1] = "1";
  assert.deepEqual(answer({ kind: "puzzlegrid", rule: "tour", cells: tour }, { ask: "solvable" }), {
    why: stopped,
    candidates: [],
  });
  // The most marks with at most one in each two places side by side, and at most two in each
  // block of two by two: half the places.
  for (const window of [
    { rows: 1, cols: 2, marks: 1, most: true },
    { rows: 2, cols: 2, marks: 2, most: true },
  ]) {
    assert.deepEqual(answer(marks(grid(6, 6), { window }), { ask: "most-marks" }), {
      number: 18,
    });
    assert.deepEqual(answer(marks(grid(6, 6), { window }), { ask: "fewest-marks" }), {
      number: 0,
    });
  }
  assert.deepEqual(
    answer(marks(grid(6, 6), { window: { rows: 2, cols: 2, marks: 1 } }), { ask: "fewest-marks" }),
    { number: 9 },
  );
});

test("every proof reads each place that holds something and every clue round the grid", () => {
  for (const [i, question, givens] of [
    [0, { ask: "in-cell" }],
    [2, { ask: "in-cell" }],
    [6, { ask: "in-cell" }],
    [7, { ask: "in-cell" }],
    [9, { ask: "in-cell" }],
    [11, { ask: "how-many-solutions" }],
    [12, { ask: "in-cell" }, { marks: 5 }],
    [14, { ask: "most-marks" }],
    [15, { ask: "in-cell" }],
    [17, { ask: "in-cell" }],
  ] as [number, unknown, unknown][]) {
    const scene = gallery[i]!;
    const proof = prove("puzzlegrid", scene, question, givens);
    assert.deepEqual(proof.reads, puzzlegridSolver.facts(scene), String(i));
  }
  assert.deepEqual(puzzlegridSolver.facts(gallery[3]!), ["cells[0][0]"]);
  assert.deepEqual(puzzlegridSolver.facts(gallery[2]!).slice(-1), ["regions"]);
  assert.deepEqual(puzzlegridSolver.facts(gallery[6]!), ["seen"]);
  assert.deepEqual(puzzlegridSolver.facts(gallery[14]!), []);
  assert.deepEqual(puzzlegridSolver.facts(gallery[17]!), ["rowCounts", "colCounts"]);
  assert.equal(puzzlegridSolver.facts(gallery[9]!).filter((f) => f.startsWith("cages")).length, 12);
  assert.equal(
    puzzlegridSolver.facts(gallery[15]!).filter((f) => f.startsWith("signs")).length,
    18,
  );
  assert.deepEqual(puzzlegridSolver.facts(gallery[18]!), [
    "cells[0][0]",
    "cells[1][1]",
    "cells[1][2]",
    "cells[1][4]",
    "cells[4][1]",
    "cells[4][3]",
    "cells[4][4]",
  ]);
});

test("a question of puzzle grids is refused where its grid or its givens do not fit it", () => {
  const cases: [unknown, unknown, unknown, string[]][] = [
    [
      gallery[0],
      { ask: "fill" },
      undefined,
      [
        "question.ask: must be one of in-cell, how-many-solutions, solvable, how-many-marks, most-marks, fewest-marks",
      ],
    ],
    [gallery[0], { ask: "in-cell" }, 3, ["givens: must be an object"]],
    [
      gallery[7],
      { ask: "in-cell" },
      { marks: 3, stars: 2 },
      ["givens.stars: not a member of the givens of a puzzle grid"],
    ],
    [gallery[7], { ask: "in-cell" }, { marks: 99 }, ["givens.marks: must be from 0 to 64"]],
    [
      gallery[0],
      { ask: "in-cell" },
      { marks: 3 },
      ["givens.marks: only a grid of marks holds marks"],
    ],
    [
      gallery[14],
      { ask: "most-marks" },
      { marks: 3 },
      ["givens.marks: most-marks seeks the number of marks; the givens cannot tell it"],
    ],
    [
      gallery[3],
      { ask: "how-many-marks" },
      undefined,
      ["question.ask: how-many-marks counts the marks of a grid of rule marks"],
    ],
    [
      marks(grid(7, 7), { noTouch: true }),
      { ask: "fewest-marks" },
      undefined,
      ["question.ask: fewest-marks searches a grid of at most 36 places; this one has 49"],
    ],
    [
      gallery[3],
      { ask: "in-cell" },
      undefined,
      ['question.ask: in-cell asks about one place with a "?", and the grid has 0'],
    ],
    [
      gallery[0],
      { ask: "solvable" },
      undefined,
      ['question.ask: solvable asks about the whole grid; a "?" would ask about one place'],
    ],
    [
      undefined,
      { ask: "in-cell" },
      undefined,
      ["scene: in-cell reads a scene of puzzlegrid, and the task has none"],
    ],
    [
      undefined,
      { ask: "in-cell" },
      { marks: "many" },
      [
        "givens.marks: must be a whole number",
        "scene: in-cell reads a scene of puzzlegrid, and the task has none",
      ],
    ],
  ];
  for (const [scene, question, givens, problems] of cases)
    assert.deepEqual(refused(scene, question, givens), problems, JSON.stringify(question));
  assert.equal(puzzlegridSolver.solve(undefined, { ask: "in-cell" }, {}).proved, false);
});
