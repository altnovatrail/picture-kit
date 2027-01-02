import assert from "node:assert/strict";
import { test } from "node:test";
import type { CountfigScene } from "../src/kinds/countfig.ts";
import { SceneError } from "../src/render.ts";
import { countfigSolver } from "../src/solve/countfig.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("countfig") as CountfigScene[];
const asks = {
  triangles: "count-triangles",
  squares: "count-squares",
  rectangles: "count-rectangles",
  segments: "count-segments",
} as const;

test("the count of every sort is what the gallery's scenes give as their facts", () => {
  let checked = 0;
  for (const [n, scene] of gallery.entries())
    for (const [sort, given] of Object.entries(scene.facts ?? {})) {
      const proof = prove("countfig", scene, { ask: asks[sort as keyof typeof asks] });
      assert.deepEqual(proof.proved && proof.answer, { number: given }, `${sort} of scene ${n}`);
      checked++;
    }
  assert.ok(checked >= 12);
});

test("the count reads every segment and every point on one, so a task needs no other fact", () => {
  for (const scene of gallery.filter((s) => !s.highlight))
    for (const ask of Object.values(asks)) {
      const proof = prove("countfig", scene, { ask });
      assert.deepEqual(proof.reads, countfigSolver.facts(scene), ask);
    }
});

test("a point on no segment is a fact no count reads", () => {
  const scene = {
    kind: "countfig",
    points: [
      { name: "A", at: [0, 0] },
      { name: "B", at: [4, 0] },
      { name: "C", at: [2, 3] },
      { name: "D", at: [8, 8] },
    ],
    segments: [
      ["A", "B"],
      ["B", "C"],
      ["C", "A"],
    ],
    dots: true,
  };
  const task = {
    solver: "countfig",
    scene,
    question: { ask: "count-triangles" },
    options: [{ number: 1 }, { number: 2 }, { number: 3 }, { number: 4 }, { number: 0 }],
    key: 0,
  };
  assert.deepEqual(checkTask(task), [
    "scene: points[3] is a fact the solver did not read; the task does not need it",
  ]);
});

test("a shaded shape is read when it is of the sort counted, an example of it", () => {
  const scene = gallery[7]!; // a house with its shaded triangle A, B, O
  const triangles = prove("countfig", scene, { ask: "count-triangles" });
  assert.ok(triangles.reads.includes("highlight"));
  const segments = {
    solver: "countfig",
    scene,
    question: { ask: "count-segments" },
    options: [{ number: 12 }, { number: 10 }, { number: 8 }, { number: 9 }, { number: 11 }],
    key: 0,
  };
  assert.deepEqual(checkTask(segments), [
    "scene: highlight is a fact the solver did not read; the task does not need it",
  ]);
  const square = {
    kind: "countfig",
    points: [
      { name: "A", at: [0, 0] },
      { name: "B", at: [4, 0] },
      { name: "C", at: [4, 4] },
      { name: "D", at: [0, 4] },
    ],
    segments: [
      ["A", "B"],
      ["B", "C"],
      ["C", "D"],
      ["D", "A"],
    ],
    highlight: { corners: ["A", "B", "C", "D"] },
  };
  const squares = prove("countfig", square, { ask: "count-squares" });
  assert.deepEqual(squares, {
    proved: true,
    answer: { number: 1 },
    reads: [
      "points[0]",
      "points[1]",
      "points[2]",
      "points[3]",
      "segments[0]",
      "segments[1]",
      "segments[2]",
      "segments[3]",
      "highlight",
    ],
  });
  assert.ok(prove("countfig", square, { ask: "count-rectangles" }).reads.includes("highlight"));
  assert.ok(!prove("countfig", square, { ask: "count-triangles" }).reads.includes("highlight"));
});

test("a question of countfig is one of its counts, with no other member and no givens", () => {
  const problems = (question: unknown, givens?: unknown) => {
    try {
      prove("countfig", gallery[0], question, givens);
    } catch (error) {
      assert.ok(error instanceof SceneError);
      return [...error.problems];
    }
    assert.fail("the question was not refused");
  };
  assert.deepEqual(problems({ ask: "count-circles" }), [
    "question.ask: must be one of count-triangles, count-squares, count-rectangles, count-segments, count-of-size, count-on-dots, count-by-points",
  ]);
  assert.deepEqual(problems({ ask: "count-triangles", of: "A" }), [
    "question.of: not a member of a question count-triangles",
  ]);
  assert.deepEqual(problems({ ask: "count-segments" }, { triangles: 3 }), [
    "givens.triangles: not a member of the givens of this solver, which takes none",
  ]);
  assert.equal(countfigSolver.solve(undefined, { ask: "count-squares" }, {}).proved, false);
});

test("the gallery's tasks of countfig prove their keys under every order of the options", () => {
  const task = {
    solver: "countfig",
    scene: gallery[4],
    question: { ask: "count-triangles" },
    options: [{ number: 4 }, { number: 6 }, { number: 8 }, { number: 10 }, { undecided: true }],
    key: 2,
  };
  for (const turned of turns(task)) assert.deepEqual(checkTask(turned), []);
});

const grids = examples("grid");
const dots = examples("dotgrid");
const numbers = (...ns: number[]) => ns.map((number) => ({ number }));
const refused = (scene: unknown, question: unknown) => {
  try {
    prove("countfig", scene, question);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};

test("a figure of cells counts its blocks of cells all on the figure, and reads every cell", () => {
  const four = grids[32]; // two by two, every cell yellow
  assert.deepEqual(prove("countfig", four, { ask: "count-squares" }), {
    proved: true,
    answer: { number: 5 },
    reads: ["cells[0][0]", "cells[0][1]", "cells[1][0]", "cells[1][1]"],
  });
  const rectangles = prove("countfig", four, { ask: "count-rectangles" });
  assert.deepEqual(rectangles.proved && rectangles.answer, { number: 9 });
  const stairs = {
    kind: "grid",
    cells: [
      ["", null, null],
      ["", "", null],
      ["", "", ""],
    ],
  };
  const squares = prove("countfig", stairs, { ask: "count-squares" });
  assert.deepEqual(squares.proved && squares.answer, { number: 7 });
  assert.equal(squares.reads.length, 6);
  const cross = {
    kind: "grid",
    cells: [
      [null, "", null],
      ["", "", ""],
      [null, "", null],
    ],
  };
  const across = prove("countfig", cross, { ask: "count-rectangles" });
  assert.deepEqual(across.proved && across.answer, { number: 11 });
});

test("a grid that is no figure of cells to count is refused", () => {
  assert.deepEqual(refused(grids[32], { ask: "count-triangles" }), [
    "question.ask: a figure of cells is counted by its squares or its rectangles",
  ]);
  assert.deepEqual(refused(grids[7], { ask: "count-squares" }), [
    'cells[0][1]: a figure of cells to count shows nothing in its cells but a colour; write ""',
    'cells[1][0]: a figure of cells to count shows nothing in its cells but a colour; write ""',
    'cells[1][1]: a figure of cells to count shows nothing in its cells but a colour; write ""',
    'cells[1][2]: a figure of cells to count shows nothing in its cells but a colour; write ""',
    'cells[2][1]: a figure of cells to count shows nothing in its cells but a colour; write ""',
  ]);
  assert.deepEqual(refused(grids[4], { ask: "count-squares" }).slice(0, 2), [
    "walls: a figure of cells to count has none; leave it out",
    "doors: a figure of cells to count has none; leave it out",
  ]);
  const ring = {
    kind: "grid",
    cells: [
      ["", "", ""],
      ["", null, ""],
      ["", "", ""],
    ],
  };
  assert.deepEqual(refused(ring, { ask: "count-squares" }), [
    'cells[1][1]: a place left out inside the figure, whose outline the lines draw as a square; make it a cell, "", or open it to the edge',
  ]);
  const open = {
    kind: "grid",
    cells: [
      ["", null, ""],
      ["", null, ""],
      ["", "", ""],
    ],
  };
  assert.deepEqual(prove("countfig", open, { ask: "count-squares" }).proved, true);
});

test("shapes on dot paper count by their corners, a turned square too, and read every shape", () => {
  const band = dots[13]; // a geoboard with one square band
  assert.deepEqual(prove("countfig", band, { ask: "count-squares" }), {
    proved: true,
    answer: { number: 1 },
    reads: ["shapes[0]"],
  });
  const three = dots[3]; // a square A, a triangle B, a five-cornered C
  for (const [ask, n] of [
    ["count-squares", 1],
    ["count-rectangles", 1],
    ["count-triangles", 1],
  ] as const) {
    const proof = prove("countfig", three, { ask });
    assert.deepEqual(proof.proved && proof.answer, { number: n }, ask);
    assert.deepEqual(proof.reads, ["shapes[0]", "shapes[1]", "shapes[2]"]);
  }
  assert.deepEqual(refused(dots[6], { ask: "count-squares" }), [
    "shapes[1]: touches or crosses shapes[0], so their lines make figures of their own; keep the shapes apart",
  ]);
  assert.deepEqual(refused(band, { ask: "count-segments" }), [
    "question.ask: shapes on dot paper count no segments",
  ]);
  const nested = {
    kind: "dotgrid",
    lattice: "square",
    columns: 6,
    rows: 6,
    look: "board",
    shapes: [
      {
        corners: [
          [0, 0],
          [5, 0],
          [5, 5],
          [0, 5],
        ],
        color: "red",
        style: "band",
      },
      {
        corners: [
          [2, 2],
          [3, 2],
          [3, 3],
          [2, 3],
        ],
        color: "blue",
        style: "band",
      },
    ],
  };
  assert.deepEqual(refused(nested, { ask: "count-squares" }), [
    "shapes[1]: touches or crosses shapes[0], so their lines make figures of their own; keep the shapes apart",
  ]);
  const empty = { kind: "dotgrid", lattice: "square", columns: 3, rows: 3 };
  assert.deepEqual(refused(empty, { ask: "count-squares" }), [
    "shapes: the dot paper shows no shape to count",
  ]);
});

test("the gallery's figures of cells and dot paper prove their keys", () => {
  const tasks = [
    {
      scene: grids[32],
      question: { ask: "count-squares" },
      options: numbers(4, 5, 6, 1, 9),
      key: 1,
    },
    {
      scene: dots[13],
      question: { ask: "count-squares" },
      options: numbers(1, 4, 5, 2, 0),
      key: 0,
    },
  ];
  for (const task of tasks)
    for (const turned of turns({ solver: "countfig", ...task }))
      assert.deepEqual(checkTask(turned), [], JSON.stringify(task.question));
});

test("the examples of the topic figure-counting prove their keys", () => {
  const points = (...ps: [string, number, number][]) =>
    ps.map(([name, x, y]) => ({ name, at: [x, y] }));
  const letters = "ABCDEFGHIJKL";
  const at = (x: number, y: number) => letters[y * 4 + x]!;
  const cells = Array.from({ length: 12 }, (_, i) => ({
    name: letters[i]!,
    at: [i % 4, Math.floor(i / 4)],
  }));
  const tasks = {
    "figure-counting 1": {
      scene: {
        kind: "countfig",
        points: points(["C", 3, 0], ["A", 0, 8], ["B", 9, 8], ["M", 1.5, 4]),
        segments: [
          ["A", "B"],
          ["B", "C"],
          ["C", "A"],
          ["B", "M"],
        ],
        facts: { triangles: 3 },
      },
      question: { ask: "count-triangles" },
      options: numbers(1, 2, 3, 4, 5),
      key: 2,
    },
    "figure-counting 2": {
      scene: {
        kind: "dotgrid",
        lattice: "square",
        columns: 9,
        rows: 5,
        look: "board",
        shapes: [
          {
            corners: [
              [0, 0],
              [2, 0],
              [2, 2],
              [0, 2],
            ],
            color: "red",
            style: "band",
          },
          {
            corners: [
              [4, 0],
              [5, 1],
              [4, 2],
              [3, 1],
            ],
            color: "blue",
            style: "band",
          },
          {
            corners: [
              [6, 0],
              [8, 0],
              [8, 1],
              [6, 1],
            ],
            color: "green",
            style: "band",
          },
          {
            corners: [
              [0, 3],
              [2, 3],
              [0, 4],
            ],
            color: "orange",
            style: "band",
          },
          {
            corners: [
              [4, 3],
              [6, 3],
              [7, 4],
              [3, 4],
            ],
            color: "purple",
            style: "band",
          },
        ],
      },
      question: { ask: "count-squares" },
      options: numbers(1, 2, 3, 4, 5),
      key: 1,
    },
    "figure-counting 3": {
      scene: {
        kind: "countfig",
        points: points(
          ["A", 0, 0],
          ["B", 2, 0],
          ["C", 4, 0],
          ["D", 0, 2],
          ["E", 2, 2],
          ["F", 0, 4],
          ["G", 2, 4],
          ["H", 4, 4],
        ),
        segments: [
          ["A", "C"],
          ["F", "H"],
          ["A", "F"],
          ["C", "H"],
          ["B", "G"],
          ["D", "E"],
        ],
        facts: { squares: 3 },
      },
      question: { ask: "count-squares" },
      options: numbers(2, 3, 4, 5, 6),
      key: 1,
    },
    "figure-counting 4": {
      scene: {
        kind: "countfig",
        points: points(
          ["A", 0, 0],
          ["M", 2, 0],
          ["B", 4, 0],
          ["C", 4, 4],
          ["N", 2, 4],
          ["D", 0, 4],
          ["O", 2, 2],
        ),
        segments: [
          ["A", "B"],
          ["B", "C"],
          ["C", "D"],
          ["D", "A"],
          ["A", "C"],
          ["M", "N"],
        ],
        facts: { triangles: 4 },
      },
      question: { ask: "count-triangles" },
      options: numbers(2, 3, 4, 5, 6),
      key: 2,
    },
    "figure-counting 5": {
      scene: {
        kind: "countfig",
        points: cells,
        segments: [
          ...[0, 1, 2].map((y) => [at(0, y), at(3, y)]),
          ...[0, 1, 2, 3].map((x) => [at(x, 0), at(x, 2)]),
        ],
        facts: { squares: 8 },
      },
      question: { ask: "count-squares" },
      options: numbers(6, 7, 8, 9, 11),
      key: 2,
    },
  };
  for (const [name, task] of Object.entries(tasks))
    for (const turned of turns({ solver: "countfig", ...task }))
      assert.deepEqual(checkTask(turned), [], name);
});
