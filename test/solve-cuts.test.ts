import assert from "node:assert/strict";
import { test } from "node:test";
import { type CutsScene, piecesOf } from "../src/kinds/cuts.ts";
import { SceneError } from "../src/render.ts";
import { type CutsQuestion, cutsSolver } from "../src/solve/cuts.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { unread } from "../src/solve/proof.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("cuts") as CutsScene[];
const refused = (scene: unknown, question: unknown, givens?: unknown) => {
  try {
    prove("cuts", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError, String(error));
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const answer = (scene: unknown, question: unknown) => {
  const proof = prove("cuts", scene, question);
  return proof.proved ? proof.answer : proof;
};
const numbers = (...ns: number[]) => ns.map((number) => ({ number }));
const truths = [{ truth: true }, { truth: false }];

type At = [number, number];
const cut = (a: At, b: At, more: object = {}) => ({ through: [a, b] as [At, At], ...more });
const candles = (...at: At[]) => at.map((p) => ({ at: p, thing: "thing.candle" }));

/** A cake of radius 4 cut across and down its middle, with the candles and the cuts given. */
const cake = (things: At[], ...more: object[]): CutsScene =>
  ({
    kind: "cuts",
    shape: "circle",
    size: 4,
    ...(things.length > 0 ? { things: candles(...things) } : {}),
    cuts: [cut([0, 4], [8, 4]), ...more],
  }) as CutsScene;

/** The question each scene of the gallery is drawn for, and its answer. */
const asked: [number, CutsQuestion, unknown][] = [
  [0, { ask: "pieces" }, { number: 7 }],
  [1, { ask: "pieces" }, { number: 6 }],
  [2, { ask: "cells-crossed" }, { number: 8 }],
  [3, { ask: "one-each" }, { truth: true }],
  [4, { ask: "most-on-a-piece" }, { number: 3 }],
  [5, { ask: "pieces" }, { number: 4 }],
  [6, { ask: "which-cut", goal: "one-each" }, { text: "A" }],
  [7, { ask: "pieces-holding", count: 0 }, { number: 1 }],
  [8, { ask: "pieces" }, { number: 5 }],
  [9, { ask: "pieces" }, { number: 11 }],
  [10, { ask: "pieces" }, { number: 7 }],
  [11, { ask: "pieces" }, { number: 4 }],
  [12, { ask: "which-cut", goal: "most-pieces" }, { text: "A" }],
  [13, { ask: "cells-crossed" }, { number: 12 }],
  [14, { ask: "pieces-holding", count: 2 }, { number: 2 }],
  [15, { ask: "pieces" }, { number: 4 }],
  [16, { ask: "most-pieces" }, { number: 11 }],
  [17, { ask: "pieces" }, { number: 6 }],
  [18, { ask: "most-pieces", cuts: 5 }, { number: 16 }],
  [19, { ask: "pieces" }, { number: 4 }],
  [20, { ask: "pieces" }, { number: 4 }],
  [21, { ask: "pieces" }, { number: 5 }],
  [22, { ask: "pieces-holding", count: 1 }, { number: 3 }],
];

test("every scene of the gallery proves the answer of its question, reading every fact", () => {
  assert.equal(asked.length, gallery.length);
  for (const [i, question, value] of asked) {
    const proof = prove("cuts", gallery[i], question);
    assert.deepEqual(proof.proved && proof.answer, value, `scene ${i}`);
    assert.deepEqual(unread(cutsSolver.facts(gallery[i]!), proof.reads), [], `scene ${i}`);
  }
  // Moved anywhere, the four cuts of the pancake make more pieces than as they lie.
  assert.deepEqual(answer(gallery[16], { ask: "pieces" }), { number: 9 });
});

test("full tasks of five options prove their keys under every order of the options", () => {
  const tasks: [number, unknown[], number][] = [
    [0, numbers(5, 6, 7, 8, 9), 2],
    [9, numbers(8, 10, 11, 12, 16), 2],
    [13, numbers(9, 12, 14, 15, 18), 1],
    [16, numbers(8, 9, 10, 11, 16), 3],
    [18, numbers(10, 15, 16, 25, 32), 2],
    [6, [{ text: "A" }, { text: "B" }, { text: "C" }, { undecided: true }, { text: "D" }], 0],
  ];
  for (const [i, options, key] of tasks) {
    const task = { solver: "cuts", scene: gallery[i], question: asked[i]![1], options, key };
    for (const turned of turns(task))
      assert.deepEqual(checkTask(turned), [], `scene ${i}: ${JSON.stringify(turned.options)}`);
  }
  const yes = {
    solver: "cuts",
    scene: gallery[3],
    question: asked[3]![1],
    options: truths,
    key: 0,
  };
  for (const turned of turns(yes)) assert.deepEqual(checkTask(turned), []);
});

test("the things on the pieces: how many hold some, the most, one each", () => {
  // Across and down the middle: four pieces, a candle on the top left, two on the top right.
  const four = cake(
    [
      [2, 2],
      [5.5, 1.5],
      [6.5, 2.5],
    ],
    cut([4, 0], [4, 8]),
  );
  assert.deepEqual(answer(four, { ask: "pieces-holding", count: 0 }), { number: 2 });
  assert.deepEqual(answer(four, { ask: "pieces-holding", count: 1 }), { number: 1 });
  assert.deepEqual(answer(four, { ask: "pieces-holding", count: 2 }), { number: 1 });
  assert.deepEqual(answer(four, { ask: "pieces-holding", count: 3 }), { number: 0 });
  assert.deepEqual(answer(four, { ask: "most-on-a-piece" }), { number: 2 });
  assert.deepEqual(answer(four, { ask: "one-each" }), { truth: false });
  const each = cake(
    [
      [2, 2],
      [6, 2],
      [2, 6],
      [6, 6],
    ],
    cut([4, 0], [4, 8]),
  );
  assert.deepEqual(answer(each, { ask: "one-each" }), { truth: true });
  // A bar of squares holds things too, piece by piece.
  const bar = {
    kind: "cuts",
    shape: "cells",
    cells: ["####", "#..#"],
    things: candles([0.5, 0.5], [3.5, 1.5]),
    cuts: [cut([2, -1], [2, 3])],
  };
  assert.deepEqual(answer(bar, { ask: "one-each" }), { truth: true });
});

test("which dashed cut: one thing each, a number of pieces, the most pieces", () => {
  const choose = (things: At[], ...dashed: object[]) =>
    cake(things, ...dashed.map((c, i) => ({ ...(c as object), dashed: true, label: "ABCD"[i] })));
  const corners: At[] = [
    [2, 2],
    [6, 2],
    [2, 6],
    [6, 6],
  ];
  const down = cut([4, 0], [4, 8]);
  const slant = cut([0, 2], [8, 6]);
  const low = cut([0, 6.5], [8, 7]);
  assert.deepEqual(answer(choose(corners, down, low), { ask: "which-cut", goal: "one-each" }), {
    text: "A",
  });
  const none = prove("cuts", choose(corners, slant, low), { ask: "which-cut", goal: "one-each" });
  assert.equal(none.proved, false);
  assert.deepEqual(!none.proved && none.why, "no dashed cut does it");
  const two = prove("cuts", choose(corners, down, cut([3, 0], [5, 8])), {
    ask: "which-cut",
    goal: "one-each",
  });
  assert.deepEqual(!two.proved && two.candidates, [{ text: "A" }, { text: "B" }]);
  const sizes = choose([], down, low, cut([0, 2], [8, 1]));
  assert.deepEqual(answer(sizes, { ask: "which-cut", goal: "pieces", pieces: 4 }), { text: "A" });
  assert.deepEqual(answer(sizes, { ask: "which-cut", goal: "most-pieces" }), { text: "A" });
  const tie = prove("cuts", sizes, { ask: "which-cut", goal: "pieces", pieces: 3 });
  assert.deepEqual(!tie.proved && tie.candidates, [{ text: "B" }, { text: "C" }]);
  // Each dashed cut is tried alone with the cuts made.
  const made = sizes.cuts![0]!;
  assert.deepEqual(
    sizes.cuts!.slice(1).map((c) => piecesOf(sizes, [made, c]).count),
    [4, 3, 3],
  );
});

test("the squares crossed, and the most pieces a number of cuts can make", () => {
  const board = (...c: object[]) => ({
    kind: "cuts",
    shape: "rectangle",
    size: [6, 4],
    grid: true,
    cuts: c,
  });
  assert.deepEqual(answer(board(cut([0, 0], [6, 4])), { ask: "cells-crossed" }), { number: 8 });
  // A square two cuts cross counts once; a cut along a side of the squares crosses none.
  const across = board(cut([0, 0], [6, 4]), cut([0, 1.5], [6, 1.5]));
  assert.deepEqual(answer(across, { ask: "cells-crossed" }), { number: 12 });
  // The two diagonals meet at a corner of four squares, and cross none of the same squares.
  const diagonals = board(cut([0, 0], [6, 4]), cut([6, 0], [0, 4]));
  assert.deepEqual(answer(diagonals, { ask: "cells-crossed" }), { number: 16 });
  assert.deepEqual(answer(board(cut([2, -1], [2, 5])), { ask: "cells-crossed" }), { number: 0 });
  const shape = {
    kind: "cuts",
    shape: "cells",
    cells: ["###", "#.#"],
    grid: true,
    cuts: [cut([0, 0], [3, 2])],
  };
  assert.deepEqual(answer(shape, { ask: "cells-crossed" }), { number: 3 });
  const bar = { kind: "cuts", shape: "rectangle", size: [8, 2] };
  for (const [k, most] of [
    [1, 2],
    [2, 4],
    [3, 7],
    [4, 11],
    [8, 37],
  ])
    assert.deepEqual(answer(bar, { ask: "most-pieces", cuts: k }), { number: most });
  // Drawn, the cuts say how many; a picture of the most is counted the same.
  assert.deepEqual(
    answer(gallery[9], { ask: "most-pieces" }),
    answer(gallery[9], { ask: "pieces" }),
  );
});

test("a question that the scene does not fit is refused, saying why", () => {
  const plain = cake([]);
  const lit = cake([[2, 2]]);
  const dashed = cake([], cut([4, 0], [4, 8], { dashed: true, label: "A" }));
  const pair = cake(
    [],
    cut([4, 0], [4, 8], { dashed: true, label: "A" }),
    cut([0, 1], [8, 7], { dashed: true }),
  );
  const ring = { kind: "cuts", shape: "ring", size: [4, 2] };
  const bare = { kind: "cuts", shape: "circle", size: 4 };
  const cases: [unknown, unknown, string[], unknown?][] = [
    [plain, { ask: "pieces" }, ["givens: must be an object"], 3],
    [
      plain,
      { ask: "pieces" },
      ["givens.knife: not a member of the givens of this solver, which takes none"],
      { knife: 1 },
    ],
    [
      plain,
      { ask: "slices" },
      [
        "question.ask: must be one of pieces, pieces-holding, most-on-a-piece, one-each, which-cut, cells-crossed, most-pieces",
      ],
    ],
    [plain, { ask: "pieces", count: 1 }, ["question.count: not a member of a question pieces"]],
    [lit, { ask: "pieces" }, ["things: pieces reads no things; leave them out"]],
    [dashed, { ask: "pieces" }, ["cuts[1].dashed: pieces reads the cuts made; draw it solid"]],
    [bare, { ask: "pieces" }, ["cuts: pieces reads the cuts made, and none is drawn"]],
    [
      plain,
      { ask: "one-each" },
      ["things: one-each reads the things on the shape, and none lie there"],
    ],
    [lit, { ask: "pieces-holding", count: 17 }, ["question.count: must be from 0 to 16"]],
    [lit, { ask: "pieces-holding" }, ["question.count: must be a whole number"]],
    [
      pair,
      { ask: "which-cut", goal: "best" },
      ["question.goal: must be one of one-each, pieces, most-pieces"],
    ],
    [
      { ...pair, cuts: [...pair.cuts!.slice(0, 2), { ...pair.cuts![2]!, label: "B" }] },
      { ask: "which-cut", goal: "pieces" },
      ["question.pieces: must be a whole number"],
    ],
    [
      pair,
      { ask: "which-cut", goal: "most-pieces", pieces: 4 },
      [
        "question.pieces: only the goal pieces reads a number of pieces",
        "cuts[2].label: which-cut answers with the label of a dashed cut",
      ],
    ],
    [
      dashed,
      { ask: "which-cut", goal: "one-each" },
      [
        "things: which-cut with the goal one-each reads the things, and none lie there",
        "cuts: which-cut chooses among dashed cuts; draw two or more",
      ],
    ],
    [
      { ...dashed, things: candles([2, 2]) },
      { ask: "which-cut", goal: "most-pieces" },
      [
        "things: which-cut with the goal most-pieces reads no things; leave them out",
        "cuts: which-cut chooses among dashed cuts; draw two or more",
      ],
    ],
    [
      plain,
      { ask: "cells-crossed" },
      ["grid: cells-crossed counts the squares of a ruled grid; rule the shape"],
    ],
    [
      ring,
      { ask: "most-pieces", cuts: 3 },
      ["shape: most-pieces asks of a circle or a rectangle, not of a ring"],
    ],
    [
      plain,
      { ask: "most-pieces", cuts: 3 },
      ["question.cuts: the scene draws the cuts; ask of as many as it draws"],
    ],
    [bare, { ask: "most-pieces" }, ["question.cuts: the scene draws no cuts; say how many cuts"]],
    [bare, { ask: "most-pieces", cuts: 9 }, ["question.cuts: must be from 1 to 8"]],
  ];
  for (const [scene, question, problems, givens] of cases)
    assert.deepEqual(refused(scene, question, givens), problems, JSON.stringify(question));
});

test("a task with no scene is refused, and the facts are every cut and every thing", () => {
  assert.deepEqual(cutsSolver.check({ ask: "pieces" }, undefined, undefined), [
    "scene: pieces reads a scene of cuts across a shape, and the task has none",
  ]);
  assert.equal(cutsSolver.solve(undefined, { ask: "pieces" }, {}).proved, false);
  assert.deepEqual(cutsSolver.facts(gallery[3]!), [
    ...gallery[3]!.cuts!.map((_, i) => `cuts[${i}]`),
    ...gallery[3]!.things!.map((_, i) => `things[${i}]`),
  ]);
  assert.deepEqual(cutsSolver.facts({ kind: "cuts", shape: "circle", size: 3 }), []);
});
