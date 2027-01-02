import assert from "node:assert/strict";
import { test } from "node:test";
import { boardOfScene, type TrihexScene } from "../src/kinds/trihex.ts";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { trihexSolver } from "../src/solve/trihex.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("trihex") as TrihexScene[];
const numbers = (...list: number[]) => list.map((number) => ({ number }));
const answer = (scene: unknown, question: unknown, givens?: unknown) => {
  const proof = prove("trihex", scene, question, givens);
  return proof.proved ? proof.answer : { why: proof.why, candidates: proof.candidates };
};
const refused = (scene: unknown, question: unknown, givens?: unknown) => {
  try {
    prove("trihex", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const pyramid = (rule: string, cells: unknown[], rows = 3) => ({
  kind: "trihex",
  lattice: "hex",
  shape: { triangle: rows },
  rule,
  cells,
});

test("tasks of boards of cells prove their keys under every order of the options", () => {
  const tasks = [
    {
      scene: gallery[0],
      question: { ask: "how-many-cells", fill: "red" },
      options: numbers(2, 3, 4, 5, 6),
      key: 1,
    },
    {
      scene: gallery[1],
      question: { ask: "how-many-triangles" },
      options: numbers(9, 10, 11, 13, 14),
      key: 3,
    },
    {
      scene: gallery[2],
      question: { ask: "in-cell" },
      options: numbers(11, 12, 13, 14, 15),
      key: 2,
    },
    {
      scene: gallery[3],
      question: { ask: "touching", thing: "animal.bee" },
      options: numbers(5, 6, 7, 8, 12),
      key: 2,
    },
    {
      scene: gallery[6],
      question: {
        ask: "fewest-steps",
        from: "animal.bee",
        to: "nature.sunflower",
        avoid: "nature.drop",
      },
      options: numbers(4, 5, 6, 7, 8),
      key: 2,
    },
    {
      scene: gallery[7],
      question: { ask: "in-cell" },
      options: [{ text: "red" }, { text: "yellow" }, { text: "blue" }],
      key: 2,
    },
    {
      scene: gallery[8],
      question: { ask: "same-parts" },
      options: [{ truth: true }, { truth: false }],
      key: 0,
    },
    {
      scene: gallery[13],
      question: { ask: "how-many-marks" },
      options: numbers(3, 4, 5, 6, 7),
      key: 1,
    },
    {
      scene: gallery[16],
      question: { ask: "in-cell" },
      options: [...numbers(0, 1, 2, 3), { undecided: true as const }],
      key: 1,
    },
    {
      scene: gallery[18],
      question: { ask: "in-cell" },
      givens: { marks: 6 },
      options: [{ truth: true }, { truth: false }],
      key: 0,
    },
    {
      scene: gallery[19],
      question: { ask: "fewest-steps", from: "animal.bee", to: "food.honey" },
      options: numbers(5, 6, 7, 8, 9),
      key: 2,
    },
  ];
  for (const task of tasks)
    for (const turned of turns({ solver: "trihex", ...task }))
      assert.deepEqual(checkTask(turned), [], JSON.stringify(task.question));
});

test("the gallery's boards answer their questions", () => {
  const cell = { ask: "in-cell" };
  const cases: [number, unknown, unknown, unknown][] = [
    [0, { ask: "how-many-cells", fill: "red" }, undefined, { number: 3 }],
    [0, { ask: "how-many-cells", fill: "green" }, undefined, { number: 0 }],
    [0, { ask: "touching", fill: "red" }, undefined, { number: 4 }],
    [1, { ask: "how-many-triangles" }, undefined, { number: 13 }],
    [1, { ask: "how-many-cells" }, undefined, { number: 9 }],
    [1, { ask: "perimeter" }, undefined, { number: 9 }],
    [2, cell, undefined, { number: 13 }],
    [3, { ask: "touching", thing: "animal.bee" }, undefined, { number: 7 }],
    [3, { ask: "touching", thing: "nature.sunflower" }, undefined, { number: 3 }],
    [4, { ask: "perimeter", fill: "yellow" }, undefined, { number: 18 }],
    [5, cell, undefined, { number: 5 }],
    [
      6,
      { ask: "fewest-steps", from: "animal.bee", to: "nature.sunflower" },
      undefined,
      { number: 4 },
    ],
    [7, cell, undefined, { text: "blue" }],
    [8, { ask: "how-many-parts" }, undefined, { number: 4 }],
    [9, { ask: "how-many-triangles" }, undefined, { number: 38 }],
    [9, { ask: "how-many-triangles", size: 2 }, undefined, { number: 12 }],
    [10, cell, undefined, { truth: true }],
    [11, cell, undefined, { number: 1 }],
    [12, { ask: "how-many-triangles", fill: "red" }, undefined, { number: 16 }],
    [14, { ask: "perimeter", fill: "blue" }, undefined, { number: 10 }],
    [14, { ask: "how-many-triangles", fill: "blue" }, undefined, { number: 9 }],
    [15, cell, undefined, { text: "red" }],
    [17, { ask: "how-many-parts" }, undefined, { number: 2 }],
    [17, { ask: "same-parts" }, undefined, { truth: true }],
    [20, { ask: "how-many-parts" }, undefined, { number: 4 }],
    [20, { ask: "same-parts" }, undefined, { truth: false }],
  ];
  for (const [i, question, givens, value] of cases)
    assert.deepEqual(
      answer(gallery[i], question, givens),
      value,
      `${i} ${JSON.stringify(question)}`,
    );
});

test("a question the board leaves open, or that no filling answers, proves nothing", () => {
  assert.deepEqual(answer(gallery[18], { ask: "in-cell" }), {
    why: "the board has 10 fillings, and they answer differently",
    candidates: [{ truth: false }, { truth: true }],
  });
  const u = (at: [number, number], text: string) => ({ at, text });
  assert.deepEqual(
    answer(pyramid("sum", [u([1, 1], "13"), { at: [3, 2], ask: true }]), { ask: "in-cell" }),
    {
      why: "the cells given leave it open",
      candidates: [],
    },
  );
  assert.deepEqual(
    answer(pyramid("sum", [u([1, 1], "3"), u([3, 1], "4"), { at: [3, 2], ask: true }]), {
      ask: "in-cell",
    }),
    { why: "no filling keeps the rule and the cells given", candidates: [] },
  );
  const wide = pyramid("sum", [u([1, 1], "999"), { at: [8, 1], ask: true }], 8);
  assert.deepEqual(answer(wide, { ask: "in-cell" }), {
    why: "the fillings of whole numbers were sought among more than 100000 bottom rows",
    candidates: [],
  });
  assert.deepEqual(
    answer(pyramid("difference", [u([1, 1], "2"), u([3, 1], "9"), { at: [3, 2], ask: true }]), {
      ask: "in-cell",
    }),
    { why: "the cells given leave it open", candidates: [] },
  );
  // Counts: a flower whose numbers ask for more stars than the total allows.
  const flower = {
    kind: "trihex",
    lattice: "hex",
    shape: { hexagon: 2 },
    rule: "counts",
    cells: [u([2, 2], "3"), { at: [1, 1], ask: true }],
  };
  assert.deepEqual(answer(flower, { ask: "in-cell" }, { marks: 2 }), {
    why: "no filling keeps the rule and the cells given",
    candidates: [],
  });
  // Every cell of the flower is beside its middle, so its 3 fixes the count; a honeycomb's 1 does not.
  assert.deepEqual(answer({ ...flower, cells: [u([2, 2], "3")] }, { ask: "how-many-marks" }), {
    number: 3,
  });
  const open = {
    kind: "trihex",
    lattice: "hex",
    shape: { honeycomb: [2, 3] },
    rule: "counts",
    cells: [u([1, 1], "1")],
  };
  assert.deepEqual(answer(open, { ask: "how-many-marks" }), {
    why: "the board has 16 fillings, and they answer differently",
    candidates: numbers(4, 3, 2, 1),
  });
  const large = {
    kind: "trihex",
    lattice: "hex",
    shape: { honeycomb: [8, 8] },
    rule: "counts",
    cells: [u([1, 1], "1"), { at: [8, 8], ask: true }],
  };
  assert.deepEqual(answer(large, { ask: "in-cell" }), {
    why: "the search stopped after 2000000 steps or 1000 fillings",
    candidates: [],
  });
  const walled = {
    kind: "trihex",
    lattice: "hex",
    shape: { hexagon: 2 },
    cells: [
      { at: [2, 2], thing: "animal.bee" },
      { at: [1, 1], thing: "food.honey" },
    ],
    walls: [
      [
        [2, 2],
        [1, 1],
      ],
      [
        [2, 2],
        [1, 2],
      ],
      [
        [2, 2],
        [2, 1],
      ],
      [
        [2, 2],
        [2, 3],
      ],
      [
        [2, 2],
        [3, 1],
      ],
      [
        [2, 2],
        [3, 2],
      ],
    ],
  };
  assert.deepEqual(answer(walled, { ask: "fewest-steps", from: "animal.bee", to: "food.honey" }), {
    why: "no way leads there",
    candidates: [],
  });
});

test("every proof reads the cells it looks at and the walls it crosses", () => {
  const reads = (i: number, question: unknown, givens?: unknown) =>
    prove("trihex", gallery[i], question, givens).reads;
  assert.deepEqual(reads(1, { ask: "how-many-triangles" }), []);
  assert.deepEqual(
    reads(0, { ask: "how-many-cells", fill: "red" }),
    trihexSolver.facts(gallery[0]!),
  );
  assert.deepEqual(reads(8, { ask: "how-many-parts" }), trihexSolver.facts(gallery[8]!));
  assert.deepEqual(
    reads(19, { ask: "fewest-steps", from: "animal.bee", to: "food.honey" }),
    trihexSolver.facts(gallery[19]!),
  );
  for (const i of [2, 5, 7, 10, 11, 15, 16])
    assert.deepEqual(reads(i, { ask: "in-cell" }), trihexSolver.facts(gallery[i]!), String(i));
  assert.deepEqual(trihexSolver.facts(gallery[8]!).length, 6);
  assert.deepEqual(trihexSolver.facts(gallery[2]!), [
    "cells[0]",
    "cells[1]",
    "cells[2]",
    "cells[3]",
  ]);
  // A board's colours are facts a count of all its cells does not need.
  assert.deepEqual(
    checkTask({
      solver: "trihex",
      scene: gallery[0],
      question: { ask: "how-many-triangles" },
      options: numbers(9, 10, 11, 13, 14),
      key: 3,
    })[0],
    "scene: cells[0] is a fact the solver did not read; the task does not need it",
  );
});

test("a question of boards is refused where its board or its givens do not fit it", () => {
  const cases: [unknown, unknown, unknown, string[]][] = [
    [
      gallery[0],
      { ask: "count" },
      undefined,
      [
        "question.ask: must be one of how-many-cells, how-many-triangles, touching, fewest-steps, most-dominoes, perimeter, how-many-parts, same-parts, in-cell, how-many-marks",
      ],
    ],
    [
      gallery[0],
      { ask: "how-many-cells", fill: "white" },
      undefined,
      ["question.fill: must be a colour other than white, as a cell's fill"],
    ],
    [
      gallery[0],
      { ask: "how-many-cells", fill: "red", thing: "animal.bee" },
      undefined,
      ["question: how-many-cells counts the cells of one fill, thing or text"],
    ],
    [
      gallery[0],
      { ask: "how-many-cells", colour: "red" },
      undefined,
      ["question.colour: not a member of a question how-many-cells"],
    ],
    [
      gallery[0],
      { ask: "how-many-cells", text: "1234" },
      undefined,
      ["question.text: at most 3 characters"],
    ],
    [
      gallery[0],
      { ask: "touching" },
      undefined,
      ["question: touching names the cells it looks round, by one fill or thing"],
    ],
    [
      gallery[0],
      { ask: "touching", fill: "green" },
      undefined,
      ["question.fill: no cell of the board is green"],
    ],
    [
      gallery[3],
      { ask: "touching", thing: "animal.cat" },
      undefined,
      ["question.thing: no cell of the board holds a cat"],
    ],
    [
      gallery[0],
      { ask: "how-many-triangles", size: 4 },
      undefined,
      ["question.size: the board has 3 rows, so no triangle is larger"],
    ],
    [
      gallery[0],
      { ask: "how-many-triangles", size: 9 },
      undefined,
      ["question.size: must be from 1 to 8"],
    ],
    [
      gallery[3],
      { ask: "how-many-triangles" },
      undefined,
      ["question.ask: how-many-triangles counts the triangles of a board of the triangle lattice"],
    ],
    [
      gallery[6],
      { ask: "fewest-steps", from: "animal.bee" },
      undefined,
      ["question.to: fewest-steps needs the things it goes to"],
    ],
    [
      gallery[6],
      { ask: "fewest-steps", from: "animal.cat", to: "nature.drop", avoidFill: "red" },
      undefined,
      [
        "question.avoidFill: no cell of the board is red",
        "question.from: one cell holds a cat to go from, and the board has 0",
        "question.to: one cell holds a drop to go to, and the board has 4",
      ],
    ],
    [
      gallery[6],
      { ask: "fewest-steps", from: "x", to: "animal.bee", avoid: "y", avoidFill: "white" },
      undefined,
      [
        "question.avoidFill: must be a colour other than white, as a cell's fill",
        'question.from: "x" is not an object of the list',
        'question.avoid: "y" is not an object of the list',
      ],
    ],
    [
      gallery[6],
      { ask: "fewest-steps", from: "animal.bee", to: "nature.sunflower", avoid: "animal.cat" },
      undefined,
      ["question.avoid: no cell of the board holds a cat"],
    ],
    [
      gallery[0],
      { ask: "in-cell" },
      undefined,
      [
        "question.ask: in-cell reads a board with a rule",
        'question.ask: in-cell asks about one cell with a "?", and the board has 0',
      ],
    ],
    [
      gallery[2],
      { ask: "how-many-marks" },
      undefined,
      [
        'question.ask: how-many-marks asks about the whole board; a "?" would ask about one cell',
        "question.ask: how-many-marks counts the marks of a board of rule counts",
      ],
    ],
    [
      gallery[0],
      { ask: "same-parts" },
      undefined,
      ["question.ask: same-parts cuts the board along its walls, and it has none"],
    ],
    [
      gallery[2],
      { ask: "in-cell" },
      { marks: 3 },
      ["givens.marks: only a question of the marks of a board of counts takes them"],
    ],
    [
      gallery[10],
      { ask: "in-cell" },
      { marks: "x", more: 1 },
      [
        "givens.more: not a member of the givens of a board of cells",
        "givens.marks: must be a whole number",
      ],
    ],
    [gallery[10], { ask: "in-cell" }, 5, ["givens: must be an object"]],
    [
      undefined,
      { ask: "perimeter" },
      undefined,
      ["scene: perimeter reads a scene of trihex, and the task has none"],
    ],
  ];
  for (const [scene, question, givens, problems] of cases)
    assert.deepEqual(refused(scene, question, givens), problems, JSON.stringify(question));
  assert.equal(trihexSolver.solve(undefined, { ask: "perimeter" }, {}).proved, false);
});

const board = (lattice: string, shape: object, cells: object[] = []) => ({
  kind: "trihex",
  lattice,
  shape,
  ...(cells.length > 0 ? { cells } : {}),
});
const dominoes = { ask: "most-dominoes" };

test("most-dominoes lays the most pieces of two cells on a board", () => {
  const side = (n: number, cells?: object[]) => board("triangle", { triangle: n }, cells);
  for (const [n, most] of [
    [1, 0],
    [2, 1],
    [3, 3],
    [4, 6],
    [5, 10],
  ] as const)
    assert.deepEqual(answer(side(n), dominoes), { number: most }, `side ${n}`);
  const cut = side(4, [
    { at: [2, 2], fill: "red" },
    { at: [4, 4], thing: "animal.bee" },
  ]);
  const proof = prove("trihex", cut, dominoes);
  assert.deepEqual(proof.proved && proof.answer, { number: 4 });
  assert.deepEqual(proof.reads, ["cells[0]", "cells[1]"]);
  assert.deepEqual(answer(board("hex", { hexagon: 2 }), dominoes), { number: 3 });
  assert.deepEqual(answer(board("hex", { honeycomb: [8, 8] }), dominoes), { number: 32 });
  assert.deepEqual(answer(board("hex", { hexagon: 5 }), dominoes), { number: 30 });
  assert.deepEqual(answer(board("triangle", { hexagon: 4 }), dominoes), { number: 48 });
  // Of a triangle of side 8 the cells that point up are 36 and those that point down 28.
  assert.deepEqual(answer(side(8), dominoes), { number: 28 });
  for (const scene of [side(4), cut]) {
    const key = scene === cut ? 1 : 3;
    const task = {
      solver: "trihex",
      scene,
      question: dominoes,
      options: numbers(3, 4, 5, 6, 7),
      key,
    };
    for (const t of turns(task)) assert.deepEqual(checkTask(t), []);
  }
});

test("most-dominoes agrees with laying the pieces every way", () => {
  let seed = 5;
  const next = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  const shapes: [string, object][] = [
    ["triangle", { triangle: 4 }],
    ["triangle", { hexagon: 2 }],
    ["hex", { triangle: 4 }],
    ["hex", { hexagon: 2 }],
    ["hex", { honeycomb: [3, 4] }],
  ];
  for (let k = 0; k < 100; k++) {
    const [lattice, shape] = shapes[k % shapes.length]!;
    const { rows, next: near } = boardOfScene(board(lattice, shape) as TrihexScene);
    const places = rows.flatMap((n, r) => Array.from({ length: n }, (_, p) => [r + 1, p + 1]));
    const out = places.map(() => next() < 0.25);
    const cells = places.flatMap((at, i) => (out[i] ? [{ at, fill: "blue" }] : []));
    const lay = (i: number, covered: ReadonlySet<number>): number => {
      if (i === places.length) return 0;
      const bare = lay(i + 1, covered);
      if (out[i] || covered.has(i)) return bare;
      return Math.max(
        bare,
        ...near[i]!.filter((j) => j > i && !out[j] && !covered.has(j)).map(
          (j) => 1 + lay(i + 1, new Set([...covered, j])),
        ),
      );
    };
    assert.deepEqual(answer(board(lattice, shape, cells), dominoes), { number: lay(0, new Set()) });
  }
});

test("most-dominoes refuses a board that shows more than the cells left out", () => {
  const shape = { triangle: 3 };
  const cases: [unknown, unknown, string[]][] = [
    [
      pyramid("sum", [
        { at: [3, 1], text: "1" },
        { at: [3, 2], text: "2" },
      ]),
      undefined,
      [
        "rule: most-dominoes covers a board of cells alone; leave rule out",
        "cells[0].text: most-dominoes leaves out a cell with a fill or a thing; leave text out",
        "cells[1].text: most-dominoes leaves out a cell with a fill or a thing; leave text out",
      ],
    ],
    [
      board("triangle", shape, [{ at: [2, 1], text: "A" }]),
      undefined,
      ["cells[0].text: most-dominoes leaves out a cell with a fill or a thing; leave text out"],
    ],
    [
      board("triangle", shape, [{ at: [2, 1], ask: true }]),
      undefined,
      ['question.ask: most-dominoes asks about the whole board; a "?" would ask about one cell'],
    ],
    [
      {
        ...board("triangle", shape),
        walls: [
          [
            [2, 1],
            [2, 2],
          ],
        ],
      },
      undefined,
      ["walls: most-dominoes covers a board of cells alone; leave walls out"],
    ],
    [
      board("triangle", shape),
      { marks: 2 },
      ["givens.marks: only a question of the marks of a board of counts takes them"],
    ],
  ];
  for (const [scene, givens, problems] of cases)
    assert.deepEqual(refused(scene, dominoes, givens), problems);
  assert.deepEqual(refused(board("triangle", shape), { ...dominoes, fill: "red" }), [
    "question.fill: not a member of a question most-dominoes",
  ]);
});
