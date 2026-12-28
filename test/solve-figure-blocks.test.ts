import assert from "node:assert/strict";
import { test } from "node:test";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { turns } from "./uses.ts";

const answer = (scene: unknown, question: unknown, givens?: unknown) => {
  const proof = prove("countfig", scene, question, givens);
  return proof.proved ? proof.answer : proof.why;
};
const refused = (scene: unknown, question: unknown, givens?: unknown) => {
  try {
    prove("countfig", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError, String(error));
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const numbers = (...ns: number[]) => ns.map((number) => ({ number }));

const grid = (rows: number, cols: number, cells: Record<string, unknown> = {}) => ({
  kind: "grid",
  cells: Array.from({ length: rows }, (_, r) =>
    Array.from({ length: cols }, (_, c) => {
      const cell = cells[`${r + 1},${c + 1}`];
      return cell === undefined ? "" : cell;
    }),
  ),
});
const dots = (columns: number, rows: number, more: object = {}) => ({
  kind: "dotgrid",
  lattice: "square",
  columns,
  rows,
  ...more,
});
const red = { fill: "red" };
const proves = (scene: unknown, question: unknown, options: object[], key: number) => {
  for (const turned of turns({ solver: "countfig", scene, question, options, key }))
    assert.deepEqual(checkTask(turned), []);
};

test("with counts the figures that hold the one coloured cell, and without those that do not", () => {
  const pane = grid(4, 5, { "2,3": red });
  const rectangles = { ask: "count-rectangles", with: [2, 3] };
  proves(pane, rectangles, numbers(54, 96, 150, 20, 45), 0);
  proves(pane, { ...rectangles, without: true }, numbers(54, 96, 150, 20, 45), 1);
  // Every block of a grid with a corner left out, tried one by one.
  const cells = { "1,4": null, "1,5": null, "3,2": red };
  const steps = grid(4, 5, cells);
  const on = (r: number, c: number) => cells[`${r},${c}` as "1,4"] !== null;
  for (const [name, square] of [
    ["count-rectangles", false],
    ["count-squares", true],
  ] as const) {
    let held = 0;
    let all = 0;
    for (let r = 1; r <= 4; r++)
      for (let c = 1; c <= 5; c++)
        for (let r2 = r; r2 <= 4; r2++)
          for (let c2 = c; c2 <= 5; c2++) {
            if (square && r2 - r !== c2 - c) continue;
            let whole = true;
            for (let i = r; i <= r2; i++) for (let j = c; j <= c2; j++) whole &&= on(i, j);
            if (!whole) continue;
            all++;
            if (r <= 3 && r2 >= 3 && c <= 2 && c2 >= 2) held++;
          }
    assert.deepEqual(answer(steps, { ask: name }), { number: all });
    assert.deepEqual(answer(steps, { ask: name, with: [3, 2] }), { number: held });
    const rest = answer(steps, { ask: name, with: [3, 2], without: true });
    assert.deepEqual(rest, { number: all - held });
  }
});

test("with is refused but for the one coloured cell of a grid", () => {
  const pane = grid(4, 5, { "2,3": red });
  const ask = { ask: "count-squares" };
  const cases: [unknown, object, string][] = [
    [
      pane,
      { with: [1, 1] },
      "question.with: the cell has no colour, and the picture does not show it",
    ],
    [pane, { with: [5, 1] }, "question.with[0]: must be from 1 to 4"],
    [pane, { with: [2, 0] }, "question.with[1]: must be from 1 to 5"],
    [pane, { with: 2 }, "question.with: must be a cell, its row and its column from 1, as [2, 3]"],
    [pane, { with: [2, 3], without: false }, "question.without: must be true, or left out"],
    [
      pane,
      { without: true },
      "question.without: leaves out the figures with a cell; name it in with",
    ],
    [
      grid(4, 5, { "2,3": { fill: "white" } }),
      { with: [2, 3] },
      "question.with: the cell has no colour, and the picture does not show it",
    ],
    [
      grid(4, 5, { "2,3": red, "4,5": null }),
      { with: [4, 5] },
      "question.with: is a place left out of the figure",
    ],
    [
      grid(4, 5, { "2,3": red, "4,5": red }),
      { with: [2, 3] },
      "cells[3][4].fill: a second coloured cell; only the cell of with has a colour",
    ],
  ];
  for (const [scene, more, problem] of cases)
    assert.equal(refused(scene, { ...ask, ...more })[0], problem);
  const band = {
    corners: [
      [0, 0],
      [1, 0],
      [1, 1],
    ],
    color: "red",
  };
  assert.deepEqual(refused(dots(4, 4, { shapes: [band] }), { ...ask, with: [1, 1] }), [
    "question.with: names a cell of a grid, and the scene is none",
  ]);
  assert.deepEqual(refused(pane, { ask: "count-triangles", with: [2, 3] }), [
    "question.with: not a member of a question count-triangles",
    "question.ask: a figure of cells is counted by its squares or its rectangles",
  ]);
});

test("count-of-size counts the places of a block, turned too when it may be", () => {
  const wall = grid(5, 7);
  const size = { ask: "count-of-size", size: [2, 3] };
  proves(wall, { ...size, turned: true }, numbers(38, 20, 18, 40, 35), 0);
  proves(wall, size, numbers(38, 20, 18, 40, 35), 1);
  // A corner left out counts against the blocks that would need it.
  const steps = grid(5, 7, { "1,7": null });
  assert.deepEqual(answer(steps, size), { number: 19 });
  assert.deepEqual(answer(steps, { ...size, turned: true }), { number: 36 });
  assert.deepEqual(answer(wall, { ask: "count-of-size", size: [5, 7] }), { number: 1 });
  // One way alone fits.
  const strip = grid(1, 6);
  assert.deepEqual(answer(strip, { ask: "count-of-size", size: [4, 1], turned: true }), {
    number: 3,
  });
  const cases: [unknown, object, string][] = [
    [strip, { size: [4, 1] }, "question.size: a block of 4 by 1 fits nowhere in the figure"],
    [
      wall,
      { size: [2, 2], turned: true },
      "question.turned: a square block turned is the same block; leave it out",
    ],
    [wall, { size: [2, 9] }, "question.size[1]: must be from 1 to 8"],
    [wall, {}, "question.size: must be the rows and the columns of a block, as [2, 3]"],
    [wall, { size: [2, 3], turned: 1 }, "question.turned: must be true or false"],
    [
      { ...wall, walls: "all" },
      { size: [2, 3] },
      "walls: a figure of cells to count has none; leave it out",
    ],
    [
      grid(5, 7, { "1,1": "4" }),
      { size: [2, 3] },
      'cells[0][0]: a figure of cells to count shows nothing in its cells but a colour; write ""',
    ],
    [
      dots(4, 4),
      { size: [2, 3] },
      "scene.kind: count-of-size reads a figure of cells, a scene of grid",
    ],
  ];
  for (const [scene, more, problem] of cases)
    assert.deepEqual(refused(scene, { ask: "count-of-size", ...more }), [problem]);
});

test("count-on-dots is what trying every four dots gives", () => {
  const ask = { ask: "count-on-dots" };
  proves(dots(4, 4), ask, numbers(9, 14, 20, 16, 36), 2);
  proves(
    dots(4, 4, { look: "board" }),
    { ...ask, stand: "straight" },
    numbers(9, 14, 20, 16, 36),
    1,
  );
  const proof = prove("countfig", dots(6, 4), ask);
  assert.deepEqual(proof, { proved: true, answer: { number: 40 }, reads: ["columns", "rows"] });
  for (let columns = 2; columns <= 7; columns++)
    for (let rows = 2; rows <= 7; rows++) {
      const on = (x: number, y: number) => x >= 0 && x < columns && y >= 0 && y < rows;
      let all = 0;
      let straight = 0;
      // A square by its topmost corner, the leftmost of two, and the side that leaves it rightward.
      for (let x = 0; x < columns; x++)
        for (let y = 0; y < rows; y++)
          for (let u = 1; u < 7; u++)
            for (let v = 0; v < 7; v++)
              if (on(x + u, y + v) && on(x + u - v, y + v + u) && on(x - v, y + u)) {
                all++;
                if (v === 0) straight++;
              }
      const scene = dots(columns, rows);
      assert.deepEqual(answer(scene, ask), { number: all }, `${columns} by ${rows}`);
      assert.deepEqual(answer(scene, { ...ask, stand: "straight" }), { number: straight });
    }
});

test("count-on-dots is refused but for a bare field of 2 to 7 dots each way", () => {
  const ask = { ask: "count-on-dots" };
  const shapes = [
    {
      corners: [
        [0, 0],
        [1, 0],
        [1, 1],
      ],
      color: "red",
    },
  ];
  const cases: [unknown, object, string][] = [
    [dots(8, 4), {}, "columns: must be from 2 to 7"],
    [dots(4, 8), {}, "rows: must be from 2 to 7"],
    [
      dots(4, 4, { shapes }),
      {},
      "shapes: count-on-dots reads a bare field of dots; leave the shapes out",
    ],
    [
      dots(4, 4, { lattice: "triangle" }),
      {},
      "lattice: count-on-dots reads dots in rows and columns, a square lattice",
    ],
    [
      dots(4, 4),
      { stand: "slanting" },
      'question.stand: must be "straight", or left out where slanting squares count',
    ],
    [grid(4, 4), {}, "scene.kind: count-on-dots reads a field of dots, a scene of dotgrid"],
  ];
  for (const [scene, more, problem] of cases)
    assert.deepEqual(refused(scene, { ...ask, ...more }), [problem]);
});
