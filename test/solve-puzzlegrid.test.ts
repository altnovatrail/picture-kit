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
        "question.ask: must be one of in-cell, asked-sum, how-many-solutions, solvable, how-many-marks, most-marks, fewest-marks, whose, what-of, pair-of",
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

const children = (...names: string[]) => names.map((text) => ({ text }));
const told = [...children("Ana", "Ben", "Kim"), { undecided: true as const }, { text: "Nobody" }];

test("grade 1 tasks of Latin squares and of who has what prove their keys", () => {
  const thing = (...list: unknown[]) => list.map((t) => ({ thing: t }));
  const undecided = { undecided: true as const };
  const shapes = [
    { shape: "circle", color: "red" },
    { shape: "square", color: "blue" },
    { shape: "triangle", color: "green" },
    { shape: "star", color: "yellow" },
  ];
  const pets = (...clues: object[]) => ({ clues });
  const tasks = [
    {
      scene: gallery[20],
      question: { ask: "in-cell" },
      options: [
        ...thing("fruit.apple", "fruit.pear", "fruit.banana", "fruit.strawberry"),
        undecided,
      ],
      key: 1,
    },
    {
      scene: gallery[21],
      question: { ask: "in-cell" },
      options: [...thing(...shapes), undecided],
      key: 2,
    },
    {
      scene: gallery[22],
      question: { ask: "in-cell" },
      options: [...thing("animal.cat", "animal.dog", "animal.rabbit", "animal.mouse"), undecided],
      key: 2,
    },
    { scene: gallery[23], question: { ask: "in-cell" }, options: numbers(1, 2, 3, 4, 5), key: 0 },
    {
      scene: gallery[25],
      question: { ask: "whose", of: "animal.dog" },
      givens: pets({ who: "Ben", has: "animal.fish" }, { who: "Kim", has: "animal.cat" }),
      options: told,
      key: 0,
    },
    {
      scene: gallery[25],
      question: { ask: "whose", of: "animal.dog" },
      givens: pets({ who: "Ben", has: "animal.fish" }, { who: "Ana", not: "animal.cat" }),
      options: told,
      key: 0,
    },
    {
      scene: gallery[25],
      question: { ask: "whose", of: "animal.dog" },
      givens: pets({ who: "Ben", has: "animal.fish" }),
      options: told,
      key: 3,
    },
    {
      scene: gallery[26],
      question: { ask: "whose", of: "toy.doll" },
      givens: pets(
        { who: "Ola", not: "toy.soccer-ball" },
        { who: "Ola", not: "toy.doll" },
        { who: "Raj", not: "toy.soccer-ball" },
      ),
      options: [...children("Ola", "Raj", "Eva"), undecided, { text: "Nobody" }],
      key: 1,
    },
    {
      scene: gallery[27],
      question: { ask: "what-of", of: "Ivy" },
      givens: pets({ who: "Zoe", has: "red" }, { who: "Max", not: "blue" }),
      options: [...children("red", "blue", "green"), undecided],
      key: 1,
    },
  ];
  for (const task of tasks)
    for (const turned of turns({ solver: "puzzlegrid", ...task }))
      assert.deepEqual(checkTask(turned), [], JSON.stringify([task.question, task.givens]));
});

test("whose and what-of try every way of giving each child one item", () => {
  const clues = (...list: object[]) => ({ clues: list });
  assert.deepEqual(
    answer(
      gallery[25],
      { ask: "what-of", of: "Kim" },
      clues({ who: "Kim", not: "animal.cat" }, { who: "Kim", not: "animal.fish" }),
    ),
    { thing: "animal.dog" },
  );
  assert.deepEqual(
    answer(gallery[26], { ask: "what-of", of: "Eva" }, clues({ who: "Ola", has: "toy.kite" })),
    {
      why: "2 ways keep the clues, and they answer differently",
      candidates: [{ thing: "toy.doll" }, { thing: "toy.soccer-ball" }],
    },
  );
  // Two children cannot both have the cat: no way keeps the clues, so nothing is proved.
  assert.deepEqual(
    answer(
      gallery[25],
      { ask: "whose", of: "animal.dog" },
      clues({ who: "Ana", has: "animal.cat" }, { who: "Ben", has: "animal.cat" }),
    ),
    { why: "no way of giving each child one item keeps every clue", candidates: [] },
  );
  const proof = prove(
    "puzzlegrid",
    gallery[27],
    { ask: "whose", of: "red" },
    clues({ who: "Zoe", has: "red" }),
  );
  assert.deepEqual(proof.reads, ["names", "items"]);
  assert.deepEqual(puzzlegridSolver.facts(gallery[27]!), ["names", "items"]);
});

test("whose and what-of are refused where the table, the question or the clues do not fit", () => {
  const ok = { clues: [{ who: "Ana", has: "animal.cat" }] };
  const ticked = structuredClone(gallery[25]!);
  ticked.cells[0]![0] = { tick: true };
  ticked.cells[1]![0] = { cross: true };
  const cases: [unknown, unknown, unknown, string[]][] = [
    [
      ticked,
      { ask: "whose", of: "animal.dog" },
      ok,
      [
        "cells: the clues tell who has what, so the table is empty; ticks and crosses are a solution's picture",
      ],
    ],
    [
      gallery[25],
      { ask: "whose", of: "animal.dog" },
      undefined,
      ['givens: must be an object with clues, as {"clues": [{"who": "Ana", "has": "animal.cat"}]}'],
    ],
    [
      gallery[25],
      { ask: "whose", of: "animal.dog" },
      3,
      ['givens: must be an object with clues, as {"clues": [{"who": "Ana", "has": "animal.cat"}]}'],
    ],
    [
      gallery[25],
      { ask: "whose", of: "animal.cow" },
      { ...ok, marks: 2 },
      [
        "givens.marks: not a member of the givens of whose",
        "question.of: must be an item above a column of the table",
      ],
    ],
    [
      gallery[25],
      { ask: "what-of", of: "Eva" },
      { clues: [] },
      [
        "question.of: must be a name of the table, one of Ana, Ben, Kim",
        "givens.clues: must hold at least 1",
      ],
    ],
    [
      gallery[25],
      { ask: "whose", of: "animal.dog" },
      {
        clues: [
          { who: "Eva", has: "animal.cat" },
          { who: "Ana", has: "animal.cat", not: "animal.dog" },
          { who: "Ben", not: "animal.cow" },
          "Kim has the fish",
          { who: "Kim", has: "animal.fish", why: "told" },
        ],
      },
      [
        "givens.clues: must hold at most 4",
        "givens.clues[0].who: must be a name of the table, one of Ana, Ben, Kim",
        "givens.clues[1]: says one of has, not and one-of",
        "givens.clues[2].not: must be an item above a column of the table",
        'givens.clues[3]: must be {"who", "has"}, {"who", "not"} or {"who", "one-of"}',
      ],
    ],
    [
      gallery[20],
      { ask: "whose", of: "fruit.pear" },
      ok,
      ["question.ask: whose reads a table of rule match, and the grid is of rule latin"],
    ],
    [
      gallery[25],
      { ask: "how-many-solutions" },
      undefined,
      [
        "question.ask: how-many-solutions fills a grid of rule latin, marks or tour; a table of rule match answers whose and what-of",
      ],
    ],
    [
      gallery[25],
      { ask: "in-cell" },
      { clues: [] },
      [
        "givens.clues: not a member of the givens of a puzzle grid",
        "question.ask: in-cell fills a grid of rule latin, marks or tour; a table of rule match answers whose and what-of",
      ],
    ],
  ];
  for (const [scene, question, givens, problems] of cases) {
    const got = refused(scene, question, givens);
    for (const p of problems) assert.ok(got.includes(p), `${p}\n  in: ${got.join("\n  ")}`);
  }
  assert.ok(
    refused(
      gallery[25],
      { ask: "whose", of: "animal.dog" },
      { clues: [{ who: "Kim", has: "animal.fish", why: 1 }] },
    ).some((p) => p.startsWith("givens.clues[0].why")),
  );
  assert.deepEqual(puzzlegridSolver.check({ ask: "whose", of: "animal.dog" }, ok, undefined), [
    "scene: whose reads a scene of puzzlegrid, and the task has none",
  ]);
});

test("a clue one-of keeps a child's item among two or more of the table", () => {
  const table = {
    kind: "puzzlegrid",
    rule: "match",
    cells: [
      ["", "", "", ""],
      ["", "", "", ""],
      ["", "", "", ""],
      ["", "", "", ""],
    ],
    names: ["Lou", "Raj", "Ola", "Kai"],
    items: ["red", "blue", "green", "yellow"],
  };
  const clues = [
    { who: "Lou", "one-of": ["red", "blue"] },
    { who: "Raj", has: "blue" },
    { who: "Ola", not: "yellow" },
  ];
  const whose = prove("puzzlegrid", table, { ask: "whose", of: "green" }, { clues });
  assert.deepEqual(whose.proved && whose.answer, { text: "Ola" });
  const lou = prove("puzzlegrid", table, { ask: "what-of", of: "Lou" }, { clues });
  assert.deepEqual(lou.proved && lou.answer, { text: "red" });
  const open = prove(
    "puzzlegrid",
    table,
    { ask: "what-of", of: "Lou" },
    { clues: clues.slice(0, 1) },
  );
  assert.equal(open.proved, false);
  assert.deepEqual(!open.proved && open.candidates, [{ text: "red" }, { text: "blue" }]);
  const task = {
    solver: "puzzlegrid",
    scene: table,
    question: { ask: "whose", of: "green" },
    givens: { clues },
    options: ["Lou", "Raj", "Ola", "Kai"]
      .map((text) => ({ text }))
      .concat([{ undecided: true } as never]),
    key: 2,
  };
  for (const t of turns(task)) assert.deepEqual(checkTask(t), []);
  const bad = (oneOf: unknown) =>
    refused(table, { ask: "whose", of: "green" }, { clues: [{ who: "Lou", "one-of": oneOf }] });
  assert.deepEqual(bad(["red"]), ["givens.clues[0].one-of: must hold at least 2"]);
  assert.deepEqual(bad(["red", "blue", "green", "yellow"]), [
    "givens.clues[0].one-of: must hold at most 3",
  ]);
  assert.deepEqual(bad(["red", "pink", "red"]), [
    "givens.clues[0].one-of[1]: must be an item above a column of the table",
    "givens.clues[0].one-of[2]: names an item twice",
  ]);
});

const pair = (more: object = {}) => ({
  kind: "puzzlegrid",
  rule: "match",
  cells: grid(3, 6),
  names: ["Ada", "Kofi", "Lin"],
  items: ["animal.parrot", "animal.turtle", "animal.rabbit"],
  second: ["red", "yellow", "green"],
  ...more,
});
const joined = {
  clues: [
    { who: "Ada", not: "animal.rabbit" },
    { who: "Ada", not: "red" },
    { who: "animal.parrot", has: "red" },
    { who: "Lin", has: "yellow" },
  ],
};

test("a table of two lists carries what one tells into the other", () => {
  const told = (question: object) => answer(pair(), question, joined);
  assert.deepEqual(told({ ask: "what-of", of: "green" }), { thing: "animal.turtle" });
  assert.deepEqual(told({ ask: "what-of", of: "animal.rabbit" }), { text: "yellow" });
  assert.deepEqual(told({ ask: "what-of", of: "Kofi", list: 2 }), { text: "red" });
  assert.deepEqual(told({ ask: "what-of", of: "Kofi", list: 1 }), { thing: "animal.parrot" });
  assert.deepEqual(told({ ask: "whose", of: "yellow" }), { text: "Lin" });
  assert.deepEqual(told({ ask: "whose", of: "animal.turtle" }), { text: "Ada" });
  assert.deepEqual(told({ ask: "pair-of", of: "Kofi" }), { text: "parrot and red" });
  const reads = ["names", "items", "second"];
  assert.deepEqual(prove("puzzlegrid", pair(), { ask: "pair-of", of: "Lin" }, joined).reads, reads);
  assert.deepEqual(puzzlegridSolver.facts(pair() as PuzzlegridScene), reads);
  // Without the clue that joins the lists, the ways differ.
  const loose = { clues: joined.clues.filter((c) => c.who !== "animal.parrot") };
  assert.deepEqual(answer(pair(), { ask: "what-of", of: "Ada", list: 1 }, loose), {
    why: "4 ways keep the clues, and they answer differently",
    candidates: [{ thing: "animal.parrot" }, { thing: "animal.turtle" }],
  });
  assert.deepEqual(answer(pair(), { ask: "pair-of", of: "Ada" }, loose), {
    why: "4 ways keep the clues, and they answer differently",
    candidates: [{ text: "parrot and green" }, { text: "turtle and green" }],
  });
  assert.deepEqual(
    answer(
      pair(),
      { ask: "whose", of: "red" },
      {
        clues: [
          { who: "Ada", has: "red" },
          { who: "Kofi", has: "red" },
        ],
      },
    ),
    { why: "no way of giving each child one item keeps every clue", candidates: [] },
  );
  const tasks = [
    {
      question: { ask: "what-of", of: "green" },
      options: [
        { thing: "animal.parrot" },
        { thing: "animal.turtle" },
        { thing: "animal.rabbit" },
        { undecided: true as const },
        { text: "No pet" },
      ],
      key: 1,
    },
    {
      question: { ask: "pair-of", of: "Kofi" },
      options: ["turtle and red", "parrot and green", "rabbit and red", "parrot and red"].map(
        (text) => ({ text }),
      ),
      key: 3,
    },
  ];
  for (const task of tasks)
    for (const t of turns({ solver: "puzzlegrid", scene: pair(), givens: joined, ...task }))
      assert.deepEqual(checkTask(t), []);
});

test("four children and two lists: five clues, one item told by the green hat", () => {
  const hats = {
    kind: "puzzlegrid",
    rule: "match",
    cells: grid(4, 8),
    names: ["Eda", "Jon", "Mei", "Sol"],
    items: ["animal.cat", "animal.dog", "animal.fish", "animal.duck"],
    second: ["red", "blue", "green", "white"],
  };
  const clues = [
    { who: "Eda", has: "blue" },
    { who: "Eda", not: "animal.duck" },
    { who: "animal.dog", has: "white" },
    { who: "animal.cat", not: "green" },
    { who: "animal.duck", not: "green" },
  ];
  assert.deepEqual(answer(hats, { ask: "what-of", of: "Eda", list: 1 }, { clues }), {
    thing: "animal.cat",
  });
  assert.deepEqual(answer(hats, { ask: "what-of", of: "green" }, { clues }), {
    thing: "animal.fish",
  });
});

test("two lists agree with trying every table of ticks, whatever the clues", () => {
  const names = ["Ada", "Kofi", "Lin"];
  const things = ["animal.parrot", "animal.turtle", "animal.rabbit"];
  const words = ["red", "yellow", "green"];
  type Way = { thing: string; word: string }[];
  const orders = [
    [0, 1, 2],
    [0, 2, 1],
    [1, 0, 2],
    [1, 2, 0],
    [2, 0, 1],
    [2, 1, 0],
  ];
  const ways: Way[] = orders.flatMap((a) =>
    orders.map((b) => names.map((_, i) => ({ thing: things[a[i]!]!, word: words[b[i]!]! }))),
  );
  type Clue = { who: string; has?: string; not?: string; "one-of"?: string[] };
  const keeps = (way: Way, clue: Clue) => {
    const child = way.find(
      (c, i) => names[i] === clue.who || c.thing === clue.who || c.word === clue.who,
    )!;
    const holds = (item: string) => child.thing === item || child.word === item;
    if (clue["one-of"]) return clue["one-of"].some(holds);
    return clue.has ? holds(clue.has) : !holds(clue.not!);
  };
  // A small generator of its own, so that every run tries the same clues.
  let seed = 7;
  const next = (k: number) => {
    seed = (seed * 48271) % 2147483647;
    return Math.floor((seed / 2147483647) * k);
  };
  const clueOf = (): Clue => {
    const lists = [things, words];
    const from = next(3);
    const other = from === 0 ? words : from === 1 ? things : lists[next(2)]!;
    const who = (from === 0 ? things : from === 1 ? words : names)[next(3)]!;
    const how = next(3);
    if (how === 0) return { who, has: other[next(3)]! };
    if (how === 1) return { who, not: other[next(3)]! };
    const skip = next(3);
    return { who, "one-of": other.filter((_, i) => i !== skip) };
  };
  let decided = 0;
  for (let round = 0; round < 600; round++) {
    // Half the rounds take any clues, half those that are true of one way.
    const truth = ways[next(ways.length)]!;
    const clues = Array.from({ length: 1 + next(6) }, () => {
      let clue = clueOf();
      while (round % 2 === 0 && !keeps(truth, clue)) clue = clueOf();
      return clue;
    });
    const left = ways.filter((w) => clues.every((c) => keeps(w, c)));
    const name = next(3);
    const found = [...new Set(left.map((w) => `${w[name]!.thing.slice(7)} and ${w[name]!.word}`))];
    const whose = [...new Set(left.map((w) => names[w.findIndex((c) => c.word === "red")]!))];
    const check = (question: object, texts: string[]) => {
      const proof = prove("puzzlegrid", pair(), question, { clues });
      assert.equal(proof.proved, texts.length === 1, JSON.stringify(clues));
      if (proof.proved) {
        decided++;
        assert.deepEqual(proof.answer, { text: texts[0] });
      } else
        assert.deepEqual(
          proof.candidates.map((v) => ("text" in v ? v.text : "")).sort(),
          texts.toSorted(),
        );
    };
    check({ ask: "pair-of", of: names[name] }, found);
    check({ ask: "whose", of: "red" }, whose);
  }
  assert.ok(decided > 50);
});

test("a table of two lists refuses a question or a clue that does not fit it", () => {
  const one = { ...pair(), cells: grid(3, 3), second: undefined };
  const red = { clues: [{ who: "Ada", has: "animal.parrot" }] };
  const names = "must be a name of the table, one of Ada, Kofi, Lin";
  const cases: [unknown, unknown, unknown, string[]][] = [
    [
      pair(),
      { ask: "what-of", of: "Ada" },
      joined,
      ["question.list: must be 1 for items or 2 for second, which of the child's two is asked"],
    ],
    [
      pair(),
      { ask: "what-of", of: "Ada", list: 3 },
      joined,
      ["question.list: must be 1 for items or 2 for second, which of the child's two is asked"],
    ],
    [
      pair(),
      { ask: "what-of", of: "green", list: 1 },
      joined,
      ["question.list: an item asks for the one of the other list; leave list out"],
    ],
    [
      one,
      { ask: "what-of", of: "Ada", list: 1 },
      red,
      ["question.list: the table has one list; leave list out"],
    ],
    [one, { ask: "what-of", of: "animal.turtle" }, red, [`question.of: ${names}`]],
    [
      pair(),
      { ask: "what-of", of: "pink" },
      joined,
      [`question.of: ${names}, or an item of either list`],
    ],
    [
      pair(),
      { ask: "whose", of: "red", list: 2 },
      joined,
      ["question.list: not a member of a question whose"],
    ],
    [
      pair(),
      { ask: "whose", of: "pink" },
      joined,
      ["question.of: must be an item above a column of the table"],
    ],
    [
      one,
      { ask: "pair-of", of: "Ada" },
      red,
      ["question.ask: pair-of asks for two items of a child, and the table has no second"],
    ],
    [pair(), { ask: "pair-of", of: "red" }, joined, [`question.of: ${names}`]],
    [
      pair({ items: ["animal.parrot", "parrot", "animal.rabbit"] }),
      { ask: "pair-of", of: "Ada" },
      { clues: [{ who: "Ada", has: "red" }] },
      ["items[1]: another item is a parrot too, and pair-of tells them by their words"],
    ],
    [
      one,
      { ask: "whose", of: "animal.turtle" },
      { clues: [{ who: "animal.parrot", has: "animal.turtle" }] },
      [`givens.clues[0].who: ${names}`],
    ],
    [
      one,
      { ask: "whose", of: "animal.turtle" },
      { clues: Array(5).fill(red.clues[0]) },
      ["givens.clues: must hold at most 4"],
    ],
    [
      pair(),
      { ask: "whose", of: "red" },
      { clues: Array(7).fill(red.clues[0]) },
      ["givens.clues: must hold at most 6"],
    ],
    [
      pair(),
      { ask: "whose", of: "red" },
      {
        clues: [
          { who: "pink", has: "red" },
          { who: "animal.parrot", has: "animal.turtle" },
          { who: "red", not: "green" },
          { who: "Ada", "one-of": ["red", "animal.turtle"] },
          { who: "Ada", "one-of": ["red", "yellow", "green"] },
          { who: "red", "one-of": ["yellow", "green"] },
        ],
      },
      [
        `givens.clues[0].who: ${names}, or an item of either list`,
        "givens.clues[1].has: is of the same list as who; a clue joins one of each list",
        "givens.clues[2].not: is of the same list as who; a clue joins one of each list",
        "givens.clues[3].one-of[1]: is of another list; one-of names items of one",
        "givens.clues[4].one-of: must hold at most 2",
        "givens.clues[5].one-of[0]: is of the same list as who; a clue joins one of each list",
        "givens.clues[5].one-of[1]: is of the same list as who; a clue joins one of each list",
      ],
    ],
    [
      pair({ cells: [["", "", "", { tick: true }, "", ""], ...grid(2, 6)] }),
      { ask: "whose", of: "red" },
      joined,
      [
        "cells: the clues tell who has what, so the table is empty; ticks and crosses are a solution's picture",
      ],
    ],
    [
      pair(),
      { ask: "solvable" },
      undefined,
      [
        "question.ask: solvable fills a grid of rule latin, marks or tour; a table of rule match answers whose, what-of and pair-of",
      ],
    ],
  ];
  for (const [scene, question, givens, problems] of cases)
    assert.deepEqual(refused(JSON.parse(JSON.stringify(scene)), question, givens), problems);
});

test("asked-sum adds two or three places that may differ while their sum does not", () => {
  const Q = { ask: true };
  const latin = (cells: unknown[][], more: object = {}) => ({
    kind: "puzzlegrid",
    rule: "latin",
    cells,
    ...more,
  });
  const square = latin([
    ["3", "", "", ""],
    [Q, "", "", ""],
    [Q, "", "", ""],
    ["", "3", "1", "4"],
  ]);
  assert.deepEqual(prove("puzzlegrid", square, { ask: "asked-sum" }), {
    proved: true,
    answer: { number: 5 },
    reads: ["cells[0][0]", "cells[3][1]", "cells[3][2]", "cells[3][3]"],
  });
  for (const t of turns({
    solver: "puzzlegrid",
    scene: square,
    question: { ask: "asked-sum" },
    options: numbers(3, 4, 5, 6, 7),
    key: 2,
  }))
    assert.deepEqual(checkTask(t), []);
  // Every square of order 3, its symbols 2, 5 and 9: the sums of its fillings are the candidates.
  const symbols = ["2", "5", "9"];
  const fillings: string[][] = [];
  const all = (left: string[]): string[][] =>
    left.length === 0
      ? [[]]
      : left.flatMap((v) => all(left.filter((w) => w !== v)).map((t) => [v, ...t]));
  const rows = all(symbols);
  for (const a of rows)
    for (const b of rows)
      for (const c of rows)
        if ([0, 1, 2].every((k) => new Set([a[k], b[k], c[k]]).size === 3))
          fillings.push([...a, ...b, ...c]);
  assert.equal(fillings.length, 12);
  for (const asked of [
    [0, 1],
    [0, 4],
    [0, 4, 8],
    [1, 5],
    [3, 4, 5],
    [2, 4, 6],
  ])
    for (const given of [undefined, 8, 7]) {
      if (given !== undefined && asked.includes(given)) continue;
      const cells = grid(3, 3);
      for (const c of asked) cells[Math.floor(c / 3)]![c % 3] = Q;
      if (given !== undefined) cells[Math.floor(given / 3)]![given % 3] = "5";
      const sums = new Set(
        fillings
          .filter((f) => given === undefined || f[given] === "5")
          .map((f) => asked.reduce((sum, c) => sum + Number(f[c]), 0)),
      );
      const proof = prove("puzzlegrid", latin(cells, { symbols }), { ask: "asked-sum" });
      const got = proof.proved ? [proof.answer] : proof.candidates;
      assert.deepEqual(
        got.map((v) => ("number" in v ? v.number : -1)).sort((x, y) => x - y),
        [...sums].sort((x, y) => x - y),
      );
    }
  const impossible = latin([
    [Q, "1", "2"],
    [Q, "", ""],
    ["3", "", ""],
  ]);
  assert.deepEqual(answer(impossible, { ask: "asked-sum" }), { why: none, candidates: [] });
  const fits = (scene: unknown, givens?: unknown) => refused(scene, { ask: "asked-sum" }, givens);
  const threes = 'question.ask: asked-sum adds two or three places with a "?", and the grid has';
  assert.deepEqual(fits(latin([[Q, "", ""], ...grid(2, 3)])), [`${threes} 1`]);
  assert.deepEqual(
    fits(
      latin([
        [Q, Q, Q],
        [Q, "", ""],
        ["", "", ""],
      ]),
    ),
    [`${threes} 4`],
  );
  const numbersOnly = "question.ask: asked-sum adds the numbers of a grid of rule latin";
  assert.deepEqual(fits(latin([[Q, Q, ""], ...grid(2, 3)], { symbols: ["A", "B", "C"] })), [
    numbersOnly,
  ]);
  assert.deepEqual(
    fits(
      marks([
        [Q, Q],
        ["1", ""],
      ]),
    ),
    [numbersOnly],
  );
  assert.deepEqual(fits(square, { marks: 3 }), ["givens.marks: only a grid of marks holds marks"]);
  assert.deepEqual(refused(square, { ask: "in-cell" }), [
    'question.ask: in-cell asks about one place with a "?", and the grid has 2',
  ]);
});

const triple = (more: object = {}) => ({
  kind: "puzzlegrid",
  rule: "match",
  cells: grid(3, 9),
  names: ["Ema", "Ola", "Dev"],
  items: ["animal.cat", "animal.dog", "animal.parrot"],
  second: ["red", "blue", "green"],
  third: ["first", "second", "third"],
  ...more,
});
const across = {
  clues: [
    { who: "Ema", has: "first" },
    { who: "Dev", has: "green" },
    { who: "animal.parrot", has: "red" },
    { who: "red", has: "second" },
    { who: "animal.cat", not: "third" },
  ],
};

test("a table of three lists joins any two of them", () => {
  const told = (question: object) => answer(triple(), question, across);
  assert.deepEqual(told({ ask: "whose", of: "animal.dog" }), { text: "Dev" });
  assert.deepEqual(told({ ask: "whose", of: "second" }), { text: "Ola" });
  assert.deepEqual(told({ ask: "what-of", of: "animal.cat", list: 3 }), { text: "first" });
  assert.deepEqual(told({ ask: "what-of", of: "third", list: 1 }), { thing: "animal.dog" });
  assert.deepEqual(told({ ask: "what-of", of: "third", list: 2 }), { text: "green" });
  assert.deepEqual(told({ ask: "what-of", of: "Ola", list: 1 }), { thing: "animal.parrot" });
  assert.deepEqual(told({ ask: "what-of", of: "Ola", list: 3 }), { text: "second" });
  const reads = ["names", "items", "second", "third"];
  assert.deepEqual(puzzlegridSolver.facts(triple() as PuzzlegridScene), reads);
  const task = {
    solver: "puzzlegrid",
    scene: triple(),
    question: { ask: "whose", of: "animal.dog" },
    givens: across,
    options: ["Ema", "Ola", "Dev"].map((text) => ({ text })),
    key: 2,
  };
  for (const t of turns(task)) assert.deepEqual(checkTask(t), []);
  const loose = { clues: across.clues.slice(0, 4) };
  assert.deepEqual(answer(triple(), { ask: "what-of", of: "animal.cat", list: 3 }, loose), {
    why: "2 ways keep the clues, and they answer differently",
    candidates: [{ text: "first" }, { text: "third" }],
  });
});

test("a table of three lists refuses a question or a clue that does not fit it", () => {
  const why = (question: object, clues: object[] = across.clues) =>
    refused(triple(), question, { clues });
  const lists = "question.list: must be 1 for items, 2 for second or 3 for third";
  assert.deepEqual(why({ ask: "what-of", of: "animal.cat" }), [
    `${lists}, which of the child's three is asked`,
  ]);
  assert.deepEqual(why({ ask: "what-of", of: "Ema", list: 4 }), [
    `${lists}, which of the child's three is asked`,
  ]);
  assert.deepEqual(why({ ask: "what-of", of: "red", list: 2 }), [
    "question.list: is the list of question.of itself; name one of the two others",
  ]);
  assert.deepEqual(why({ ask: "what-of", of: "pink", list: 2 }), [
    "question.of: must be a name of the table, one of Ema, Ola, Dev, or an item of any list",
  ]);
  assert.deepEqual(why({ ask: "pair-of", of: "Ema" }), [
    "question.ask: pair-of asks for both items of a child, and with third each has three",
  ]);
  const whose = { ask: "whose", of: "red" };
  assert.deepEqual(why(whose, Array(9).fill({ who: "Ema", not: "red" })), [
    "givens.clues: must hold at most 8",
  ]);
  assert.deepEqual(why(whose, [{ who: "first", has: "third" }]), [
    "givens.clues[0].has: is of the same list as who; a clue joins one of each list",
  ]);
  assert.deepEqual(why({ ask: "solvable" }), [
    "givens.clues: not a member of the givens of a puzzle grid",
    "question.ask: solvable fills a grid of rule latin, marks or tour; a table of rule match answers whose and what-of",
  ]);
});

const row = (more: object = {}) => ({
  kind: "puzzlegrid",
  rule: "match",
  cells: grid(4, 8),
  names: ["Jon", "Mia", "Sol", "Zoe"],
  items: ["first", "second", "third", "fourth"],
  second: ["animal.cat", "animal.dog", "animal.duck", "animal.fish"],
  ...more,
});

test("a clue of places compares where two children stand in an order", () => {
  const houses = {
    clues: [
      { who: "Jon", is: "right-before", of: "animal.dog", by: 1 },
      { who: "Mia", is: "right-before", of: "animal.cat", by: 1 },
      { who: "Mia", is: "next-to", of: "animal.dog", by: 1 },
      { who: "Zoe", is: "next-to", of: "animal.duck", by: 1 },
      { who: "Zoe", not: "animal.dog" },
    ],
  };
  assert.deepEqual(answer(row(), { ask: "whose", of: "animal.fish" }, houses), { text: "Jon" });
  // Two orders of the same children, by height and by age, joined by one who is at an end of both.
  const orders = {
    ...triple({
      items: ["tallest", "middle", "shortest"],
      second: ["oldest", "between", "youngest"],
    }),
    cells: grid(3, 6),
    third: undefined,
  };
  const twice = {
    clues: [
      { who: "Ema", is: "before", of: "Ola", by: 1 },
      { who: "Dev", is: "before", of: "Ema", by: 2 },
      { who: "tallest", has: "youngest" },
      { who: "Dev", not: "middle" },
    ],
  };
  assert.deepEqual(answer(orders, { ask: "what-of", of: "Ola", list: 2 }, twice), {
    why: "2 ways keep the clues, and they answer differently",
    candidates: [{ text: "oldest" }, { text: "between" }],
  });
  assert.deepEqual(answer(orders, { ask: "whose", of: "shortest" }, twice), { text: "Dev" });
  assert.deepEqual(answer(orders, { ask: "what-of", of: "Ema", list: 1 }, twice), {
    text: "tallest",
  });
  // One list alone, places in a race: the names compare.
  const race = { ...orders, cells: grid(3, 3), items: ["first", "second", "third"] };
  const run = { ...race, second: undefined };
  const clues = [
    { who: "Ola", is: "before", of: "Dev", by: 1 },
    { who: "Ema", is: "right-before", of: "Ola", by: 1 },
  ];
  assert.deepEqual(answer(run, { ask: "whose", of: "third" }, { clues }), { text: "Dev" });
  // The owner of the dog is one of the children: no one stands before themselves.
  const self = {
    clues: [
      { who: "Jon", has: "animal.dog" },
      { who: "Jon", is: "before", of: "animal.dog", by: 1 },
    ],
  };
  assert.match(
    (answer(row(), { ask: "whose", of: "first" }, self) as { why: string }).why,
    /^no way/,
  );
});

test("clues of places keep just the ways that every way tried one by one keeps", () => {
  const names = ["Jon", "Mia", "Sol", "Zoe"];
  const pets = ["animal.cat", "animal.dog", "animal.duck", "animal.fish"];
  const lines = names.flatMap((a) =>
    names.flatMap((b) =>
      names.flatMap((c) =>
        names.flatMap((d) => (new Set([a, b, c, d]).size === 4 ? [[a, b, c, d]] : [])),
      ),
    ),
  );
  const keeps = { before: [1, 2, 3], "right-before": [1], "next-to": [1, -1] };
  const asked: { who: string; is: keyof typeof keeps; of: string }[][] = [
    [{ who: "Jon", is: "before", of: "animal.dog" }],
    [
      { who: "animal.cat", is: "right-before", of: "Mia" },
      { who: "Zoe", is: "next-to", of: "animal.cat" },
    ],
    [
      { who: "animal.fish", is: "next-to", of: "animal.duck" },
      { who: "Sol", is: "before", of: "Mia" },
      { who: "Jon", is: "right-before", of: "animal.fish" },
    ],
  ];
  for (const clues of asked)
    for (const pet of pets) {
      // A way is who lives in each house, and who has each pet.
      const found = new Set<string>();
      for (const houses of lines)
        for (const owners of lines) {
          const place = (who: string) =>
            houses.indexOf(pets.includes(who) ? owners[pets.indexOf(who)]! : who);
          if (clues.every((c) => keeps[c.is].includes(place(c.of) - place(c.who))))
            found.add(owners[pets.indexOf(pet)]!);
        }
      const given = { clues: clues.map((c) => ({ ...c, by: 1 })) };
      const proof = prove("puzzlegrid", row(), { ask: "whose", of: pet }, given);
      const got = proof.proved ? [proof.answer] : proof.candidates;
      assert.deepEqual(
        got.map((v) => ("text" in v ? v.text : "")).sort(),
        [...found].sort(),
        JSON.stringify(clues),
      );
    }
});

test("a clue of places is refused where it names no two children or no list of places", () => {
  const whose = { ask: "whose", of: "first" };
  const why = (scene: unknown, ...clues: object[]) => refused(scene, whose, { clues });
  const good = { who: "Jon", is: "before", of: "Mia", by: 1 };
  assert.deepEqual(
    why(
      row(),
      { ...good, by: 3 },
      { ...good, is: "after", has: "animal.cat" },
      { ...good, who: "second" },
      { ...good, of: "Jon" },
      { ...good, who: "animal.dog", of: "animal.dog" },
      { ...good, of: "Ann" },
    ),
    [
      "givens.clues[0].by: must be 1 for items or 2 for second, the list whose items are the places",
      "givens.clues[1].has: not a member of a clue of places",
      "givens.clues[1].is: must be one of before, right-before, next-to",
      "givens.clues[2].who: is a place of the list by itself; name whose place it is",
      "givens.clues[3].of: is the same as who; a clue of places compares two children",
      "givens.clues[4].of: is the same as who; a clue of places compares two children",
      "givens.clues[5].of: must be a name of the table, one of Jon, Mia, Sol, Zoe, or an item of either list",
    ],
  );
  const alone = { ...row(), cells: grid(4, 4), second: undefined };
  assert.deepEqual(why(alone, { ...good, by: 2 }, { ...good, of: "second" }), [
    "givens.clues[0].by: must be 1 for items, the list whose items are the places",
    "givens.clues[1].of: must be a name of the table, one of Jon, Mia, Sol, Zoe",
  ]);
});
