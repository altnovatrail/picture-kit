import assert from "node:assert/strict";
import { test } from "node:test";
import { type CutScene, figureOf, gridOf, marksIn } from "../src/kinds/cut.ts";
import {
  isConnected,
  type Quarter,
  type Shape,
  sameShape,
  shapeOf,
} from "../src/kinds/cut-parts.ts";
import { SceneError } from "../src/render.ts";
import {
  assemble,
  bounds,
  type CutQuestion,
  cutSolver,
  fewestColours,
  waysOf,
} from "../src/solve/cut.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { unread } from "../src/solve/proof.ts";
import { examples, pictures, turns } from "./uses.ts";

const gallery = examples("cut") as CutScene[];
const refused = (scene: unknown, question: unknown, choices?: unknown[], givens?: unknown) => {
  try {
    prove("cut", scene, question, givens, choices && pictures(choices));
  } catch (error) {
    assert.ok(error instanceof SceneError, String(error));
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const numbers = (...ns: number[]) => ns.map((number) => ({ number }));
const truths = [{ truth: true }, { truth: false }];
const figure = (cells: string[], more: object = {}) =>
  ({ kind: "cut", cells, ...more }) as CutScene;
const shape = (rows: string[]) => shapeOf(gridOf(rows, "#."), (x) => x === "#");

/** The question each scene of the gallery is drawn for, and its answer. */
const asked: [number, CutQuestion, number | boolean][] = [
  [0, { ask: "part-size", k: 4 }, 4],
  [1, { ask: "area", of: "B" }, 4],
  [2, { ask: "equal-parts" }, false],
  [3, { ask: "count-ways" }, 2],
  [4, { ask: "area" }, 10],
  [5, { ask: "can-assemble" }, true],
  [6, { ask: "count-ways", k: 2 }, 5],
  [7, { ask: "fewest-colours" }, 3],
  [8, { ask: "neighbours", of: "B" }, 5],
  [9, { ask: "count-ways", k: 4, flip: true }, 9],
  [10, { ask: "count-ways" }, 13],
  [11, { ask: "equal-parts" }, true],
  [12, { ask: "can-assemble" }, true],
  [13, { ask: "count-ways", k: 4, flip: true, alike: true }, 7],
  [14, { ask: "can-assemble" }, true],
  [15, { ask: "count-ways", k: 2, alike: true }, 6],
  [16, { ask: "count-ways", k: 4, flip: true }, 29],
  [17, { ask: "can-cut", flip: true }, false],
  [18, { ask: "equal-parts" }, false],
  [19, { ask: "part-size", k: 2 }, 5],
  [20, { ask: "part-size", k: 3 }, 3],
  [21, { ask: "neighbours", of: "A" }, 2],
  [22, { ask: "count-ways", k: 2 }, 3],
  [23, { ask: "part-size", k: 2 }, 4],
  [24, { ask: "part-size", k: 4 }, 5],
  [25, { ask: "area" }, 11],
  [26, { ask: "can-cut", k: 4 }, true],
  [27, { ask: "equal-parts" }, true],
  [28, { ask: "part-size", k: 3 }, 6],
  [29, { ask: "equal-parts" }, true],
  [30, { ask: "part-size", k: 4 }, 5],
  [31, { ask: "can-assemble" }, true],
  [32, { ask: "can-cut" }, true],
];

test("every scene of the gallery proves the answer of its question, reading every fact", () => {
  assert.equal(asked.length, gallery.length);
  for (const [i, question, value] of asked) {
    const proof = prove("cut", gallery[i], question);
    const want = typeof value === "boolean" ? { truth: value } : { number: value };
    assert.deepEqual(proof.proved && proof.answer, want, `scene ${i}`);
    assert.deepEqual(unread(cutSolver.facts(gallery[i]!), proof.reads), [], `scene ${i}`);
  }
  // The house's halves are mirror images: equal when turned over, not by turns alone.
  const flipped = prove("cut", gallery[18], { ask: "equal-parts", flip: true });
  assert.deepEqual(flipped.proved && flipped.answer, { truth: true });
  // Without alike, every way counts, a turn or a flip of another too.
  const all = prove("cut", gallery[15], { ask: "count-ways", k: 2 });
  assert.deepEqual(all.proved && all.answer, { number: 22 });
  const hole = prove("cut", gallery[13], { ask: "count-ways", k: 4, flip: true });
  assert.deepEqual(hole.proved && hole.answer, { number: 14 });
});

test("full tasks of five options prove their keys under every order of the options", () => {
  const tasks = [
    [0, numbers(2, 3, 4, 5, 8), 2],
    [1, numbers(3, 4, 5, 6, 7), 1],
    [4, numbers(8, 9, 10, 11, 12), 2],
    [6, numbers(3, 4, 5, 6, 7), 2],
    [7, numbers(2, 3, 4, 5, 6), 1],
    [8, numbers(3, 4, 5, 6, 7), 2],
    [9, numbers(4, 6, 8, 9, 12), 3],
    [10, numbers(8, 10, 12, 13, 21), 3],
    [13, numbers(5, 6, 7, 8, 14), 2],
    [15, numbers(4, 5, 6, 8, 22), 2],
    [16, numbers(17, 21, 25, 29, 33), 3],
    [2, truths, 1],
    [5, truths, 0],
    [11, truths, 0],
    [12, truths, 0],
    [14, truths, 0],
    [17, truths, 1],
    [18, truths, 1],
  ] as const;
  for (const [i, options, key] of tasks) {
    const task = { solver: "cut", scene: gallery[i], question: asked[i]![1], options, key };
    for (const turned of turns(task))
      assert.deepEqual(checkTask(turned), [], `scene ${i}: ${JSON.stringify(turned.options)}`);
  }
  // Letters drawn are read only by a question about a part: the area of the whole leaves them unread.
  const task = {
    solver: "cut",
    scene: gallery[1],
    question: { ask: "area" },
    options: numbers(11, 12, 13, 14, 15),
    key: 2,
  };
  assert.ok(
    checkTask(task).includes(
      "scene: labels is a fact the solver did not read; the task does not need it",
    ),
  );
});

test("right-cut picks the one picture option whose parts are equal", () => {
  const plain = gallery[15]!;
  const cuts = [
    ["AABB", "AABB", "CCDD", "CCDD"],
    ["AAAB", "ACBB", "CCDB", "CDDD"],
    ["AABB", "AABB", "CCCD", "CDDD"],
    ["AAAA", "BBBB", "CCCD", "CDDD"],
  ];
  const choices = cuts.map((parts) => ({ ...plain, parts }));
  const task = {
    solver: "cut",
    scene: plain,
    question: { ask: "right-cut" },
    ...pictures(choices),
    key: 0,
  };
  for (const turned of turns(task)) assert.deepEqual(checkTask(turned), [], JSON.stringify(turned));
  const proof = prove("cut", plain, { ask: "right-cut" }, undefined, pictures(choices));
  assert.deepEqual(proof, { proved: true, answer: { letter: "A" }, reads: ["cells"] });
  // Two options of equal parts have no one answer; with k, only the cut into k parts is right.
  const two = [
    { ...plain, parts: ["AABB", "AABB", "AABB", "AABB"] },
    { ...plain, parts: ["AABB", "AABB", "CCDD", "CCDD"] },
    { ...plain, parts: ["AAAB", "ABBB", "CCCD", "CDDD"] },
  ];
  const both = prove("cut", plain, { ask: "right-cut" }, undefined, pictures(two));
  assert.equal(both.proved, false);
  assert.deepEqual("candidates" in both && both.candidates, [
    { letter: "A" },
    { letter: "B" },
    { letter: "C" },
  ]);
  const four = prove("cut", plain, { ask: "right-cut", k: 2 }, undefined, pictures(two));
  assert.deepEqual(four.proved && four.answer, { letter: "A" });
  // Parts must hold the same things as well as take one shape; turned over counts with flip.
  const stars = figure(["##", "##"], {
    marks: [
      { at: [0, 0], thing: "nature.star" },
      { at: [1, 0], thing: "nature.star" },
    ],
  });
  const marked = [
    { ...stars, parts: ["AA", "BB"] },
    { ...stars, parts: ["AB", "AB"] },
  ];
  const right = prove("cut", stars, { ask: "right-cut" }, undefined, pictures(marked));
  assert.deepEqual(right.proved && right.answer, { letter: "A" });
  assert.deepEqual(right.reads, ["cells", "marks"]);
  const cup = figure(["#..#", "#..#", "####"]);
  const mirror = [
    { ...cup, parts: ["A..B", "A..B", "AABB"] },
    { ...cup, parts: ["A..B", "A..B", "ACCB"] },
  ];
  const none = prove("cut", cup, { ask: "right-cut" }, undefined, pictures(mirror));
  assert.equal("why" in none && none.why, "no picture option shows a cut into equal parts");
  const flip = prove("cut", cup, { ask: "right-cut", flip: true }, undefined, pictures(mirror));
  assert.deepEqual(flip.proved && flip.answer, { letter: "A" });
});

// --- the searches against trying everything ---------------------------------------------------

/** unitsOf lists a figure's squares and half squares, each its quarters. */
function unitsOf(s: CutScene): Shape[] {
  const by = new Map<string, Quarter[]>();
  for (const q of figureOf(s).shape)
    by.set(`${q[0]},${q[1]}`, [...(by.get(`${q[0]},${q[1]}`) ?? []), q]);
  return [...by.values()];
}

const sameCount = (a: Map<string, number>, b: Map<string, number>) =>
  a.size === b.size && [...a].every(([key, v]) => b.get(key) === v);

/**
 * everyCut tries every way to share the units among k parts of one area, the
 * part of each unit numbered by first use so that each cut comes once, and
 * keeps those whose parts are one piece each, alike and holding alike.
 */
function everyCut(s: CutScene, k: number, flip: boolean, like?: Shape): Shape[][] {
  const units = unitsOf(s);
  const area = units.reduce((a, u) => a + u.length, 0) / k;
  const parts: Shape[] = [];
  const out: Shape[][] = [];
  const go = (i: number) => {
    if (i === units.length) {
      if (parts.length !== k || parts.some((p) => p.length !== area)) return;
      const first = like ?? parts[0]!;
      const ok = parts.every(
        (p) =>
          isConnected(p) &&
          sameShape(p, first, flip) &&
          sameCount(marksIn(s, p), marksIn(s, parts[0]!)),
      );
      if (ok) out.push(parts.map((p) => [...p]));
      return;
    }
    for (let b = 0; b <= Math.min(parts.length, k - 1); b++) {
      const fresh = b === parts.length;
      if (fresh) parts.push([]);
      if (parts[b]!.length + units[i]!.length <= area) {
        parts[b]!.push(...units[i]!);
        go(i + 1);
        parts[b]!.splice(parts[b]!.length - units[i]!.length);
      }
      if (fresh) parts.pop();
    }
  };
  go(0);
  return out;
}

test("the ways of cutting are what trying every share of the squares gives", () => {
  const cases: [CutScene, number][] = [
    [figure(["####", "####"]), 2],
    [figure(["####", "####"]), 4],
    [figure(["###", "###", "###"]), 3],
    [figure(["####", "####", "####"]), 3],
    [figure(["####", "####", "####"]), 4],
    [figure(["####", "####", "####", "####"]), 2],
    [figure(["###.", "####", ".###"]), 2],
    [figure(["######", "######"]), 3],
    [gallery[4]!, 2],
    [gallery[4]!, 5],
    [
      figure(["####", "####", "####"], {
        marks: [
          { at: [0, 0], thing: "nature.star" },
          { at: [2, 3], thing: "nature.star" },
        ],
      }),
      2,
    ],
    [
      figure(["###", "###", "###"], {
        shaded: [
          [0, 0],
          [1, 1],
          [2, 2],
        ],
      }),
      3,
    ],
  ];
  for (const [i, [s, k]] of cases.entries())
    for (const flip of [false, true]) {
      const want = everyCut(s, k, flip).length;
      assert.equal(waysOf(s, k, flip).count, want, `case ${i}, k ${k}, flip ${flip}`);
    }
  // A piece beside the figure: every part takes its shape.
  for (const [cells, piece] of [
    [
      ["###", "###"],
      ["##", "#."],
    ],
    [["####", "####"], ["##"]],
    [
      ["####", "####", "####"],
      ["##", "#."],
    ],
    [["###", "###", "###"], ["###"]],
    [
      ["####", "####", "####"],
      ["###", ".#."],
    ],
  ] as const)
    for (const flip of [false, true]) {
      const s = figure([...cells], { piece: [...piece] });
      const k = figureOf(s).shape.length / shape([...piece]).length;
      const want = everyCut(s, k, flip, shape([...piece])).length;
      assert.equal(
        waysOf(s, undefined, flip).count,
        want,
        `${cells.join("/")} by ${piece.join("/")}`,
      );
    }
  // Kept, each way is its parts, every unit in exactly one.
  const kept = waysOf(figure(["####", "####"]), 2, false, { keep: true });
  assert.equal(kept.cuts.length, kept.count);
  for (const parts of kept.cuts) assert.equal(parts.flat().length, 32);
  // Enough stops the search with no claim that it stopped at its bound.
  const some = waysOf(gallery[16]!, 4, true, { enough: 3 });
  assert.deepEqual([some.count, some.stopped], [3, false]);
  const cut = waysOf(gallery[16]!, 4, true, { most: 50 });
  assert.equal(cut.stopped, true);
});

/** sym lists the turns and flips that lay a rows by cols rectangle on itself, each on a square. */
function sym(rows: number, cols: number): ((r: number, c: number) => string)[] {
  const out: ((r: number, c: number) => string)[] = [
    (r, c) => `${r},${c}`,
    (r, c) => `${rows - 1 - r},${cols - 1 - c}`,
    (r, c) => `${r},${cols - 1 - c}`,
    (r, c) => `${rows - 1 - r},${c}`,
  ];
  if (rows === cols)
    out.push(
      (r, c) => `${c},${r}`,
      (r, c) => `${cols - 1 - c},${rows - 1 - r}`,
      (r, c) => `${c},${rows - 1 - r}`,
      (r, c) => `${cols - 1 - c},${r}`,
    );
  return out;
}

test("ways alike count once: what trying every turn and flip of the rectangle gives", () => {
  for (const [rows, cols, k, flip] of [
    [4, 4, 2, false],
    [3, 4, 4, true],
    [3, 3, 3, true],
    [3, 4, 2, false],
    [2, 6, 3, true],
  ] as const) {
    const s = figure(Array.from({ length: rows }, () => "#".repeat(cols)));
    const keys = everyCut(s, k, flip).map(
      (parts) =>
        sym(rows, cols)
          .map((move) =>
            parts
              .map((p) =>
                [...new Set(p.map((q) => move(q[0], q[1])))]
                  .sort((a, b) => a.localeCompare(b))
                  .join(" "),
              )
              .sort((a, b) => a.localeCompare(b))
              .join("|"),
          )
          .sort((a, b) => a.localeCompare(b))[0],
    );
    const proof = prove("cut", s, { ask: "count-ways", k, flip, alike: true });
    assert.deepEqual(
      proof.proved && proof.answer,
      { number: new Set(keys).size },
      `${rows} by ${cols}`,
    );
  }
});

test("the parts are laid into the target exactly when they fit it, turned over only with flip", () => {
  const cup = figure(["#..#", "#..#", "####"], { parts: ["A..B", "A..B", "AABB"] });
  const parts = [shape(["#.", "#.", "##"]), shape([".#", ".#", "##"])];
  assert.equal(assemble(parts, shape(["####", "####"]), false), false);
  assert.equal(assemble(parts, shape(["####", "####"]), true), true);
  const laid = prove("cut", { ...cup, target: ["####", "####"] }, { ask: "can-assemble" });
  assert.deepEqual(laid.proved && laid.answer, { truth: false });
  // Laid in a long strip, an L never fits; and the search stops at its bound.
  assert.equal(assemble(parts, shape(["########"]), true), false);
  assert.equal(assemble(parts, shape(["####", "####"]), true, 1), undefined);
  // Every cut found of a figure lays back into it.
  for (const way of waysOf(figure(["####", "####", "####"]), 4, true, { keep: true }).cuts)
    assert.equal(assemble(way, shape(["####", "####", "####"]), true), true);
  // Halves of squares are laid as halves: the octagon's halves fill a rectangle of whole squares.
  const pair = [shape(["./#"]), shape(["#/."])];
  assert.equal(assemble(pair, shape(["#"]), false), true);
  assert.equal(assemble([shape(["./#"]), shape(["./#"])], shape(["#"]), false), true);
  assert.equal(assemble([shape(["./#"]), shape(["#"])], shape(["##"]), false), false);
});

test("the fewest colours are what trying every painting gives", () => {
  const graphs: number[][][] = [
    [[1], [0]],
    [
      [1, 2],
      [0, 2],
      [0, 1],
    ],
    [
      [1, 3],
      [0, 2],
      [1, 3],
      [0, 2],
    ],
    [
      [1, 4],
      [0, 2],
      [1, 3],
      [2, 4],
      [0, 3],
    ],
    [
      [1, 2, 3],
      [0, 2, 3],
      [0, 1, 3],
      [0, 1, 2],
    ],
    [
      [1, 2, 3, 4, 5],
      [0, 2, 5],
      [0, 1, 3],
      [0, 2, 4],
      [0, 3, 5],
      [0, 4, 1],
    ],
    [[], [], []],
  ];
  for (const [i, edges] of graphs.entries()) {
    const near = edges.map((e) => new Set(e));
    let want = 1;
    const fits = (c: number) =>
      Array.from({ length: c ** near.length }, (_, m) =>
        near.map((_, v) => Math.floor(m / c ** v) % c),
      ).some((paint) => near.every((e, v) => [...e].every((u) => paint[u] !== paint[v])));
    while (!fits(want)) want++;
    assert.equal(fewestColours(near), want, `graph ${i}`);
  }
});

// --- what has no answer -----------------------------------------------------------------------

test("a cut that cannot be made has no part size, and a search past its bound proves nothing", () => {
  const none = prove("cut", gallery[15], { ask: "part-size", k: 3 });
  assert.equal(none.proved, false);
  assert.equal("why" in none && none.why, "no cut makes 3 equal parts");
  assert.deepEqual("candidates" in none && none.candidates, []);
  const t = prove("cut", gallery[17], { ask: "can-cut" });
  assert.deepEqual(t.proved && t.answer, { truth: false });
  assert.deepEqual(t.reads, ["cells", "piece"]);
  // Things that do not share out evenly leave no cut at all.
  const odd = figure(["###", "###"], { marks: [{ at: [0, 0], thing: "nature.star" }] });
  assert.equal(waysOf(odd, 2, true).count, 0);
  const stopped = (most: number, i: number, q: CutQuestion) => {
    const kept = bounds.tries;
    bounds.tries = most;
    try {
      const p = prove("cut", gallery[i], q);
      return !p.proved && p.why;
    } finally {
      bounds.tries = kept;
    }
  };
  assert.equal(stopped(5, 16, asked[16]![1]), "the search stops at 5 placings");
  assert.equal(stopped(5, 14, asked[14]![1]), "the search stops at 5 placings");
  assert.equal(stopped(5, 0, asked[0]![1]), "the search stops at 5 placings");
});

test("a question that the scene does not fit is refused, saying why", () => {
  const plain = gallery[15]!;
  const drawn = gallery[2]!;
  const cases: [unknown, unknown, string[], unknown?][] = [
    [plain, "cut", ['question: must be an object with ask, as {"ask": "area"}']],
    [plain, { ask: "area" }, ["givens: must be an object"], 3],
    [plain, { ask: "area", k: 2 }, ["question.k: not a member of a question area"]],
    [plain, { ask: "area", of: "A" }, ["parts: area names a part, and the scene draws no cut"]],
    [drawn, { ask: "area", of: "D" }, ["question.of: must be the letter of a part, A to C"]],
    [drawn, { ask: "area", of: "AB" }, ["question.of: must be the letter of a part, A to C"]],
    [
      drawn,
      { ask: "neighbours", of: "A" },
      ["labels: neighbours names a part, and its letter is not drawn"],
    ],
    [plain, { ask: "can-cut" }, ["question.k: can-cut cuts into k parts; name k"]],
    [plain, { ask: "can-cut", k: 1 }, ["question.k: must be from 2 to 16"]],
    [plain, { ask: "can-cut", k: 2, flip: "yes" }, ["question.flip: must be true or false"]],
    [plain, { ask: "count-ways", k: 2, alike: 1 }, ["question.alike: must be true or false"]],
    [
      gallery[3],
      { ask: "count-ways", k: 2 },
      ["question.k: the piece beside the figure sets k; leave it out"],
    ],
    [
      drawn,
      { ask: "part-size", k: 3 },
      ["parts: part-size searches the cuts itself; draw the figure uncut"],
    ],
    [
      gallery[11],
      { ask: "count-ways", k: 4 },
      [
        "lines: count-ways searches cuts along the grid lines alone",
        "parts: count-ways searches the cuts itself; draw the figure uncut",
      ],
    ],
    [
      { ...plain, target: ["########", "########"] },
      { ask: "can-cut", k: 2 },
      ["target: can-cut lays no part into a target"],
    ],
    [plain, { ask: "equal-parts" }, ["parts: equal-parts reads the cut, and the scene draws none"]],
    [
      { ...drawn, parts: ["AABB", "AABB", "AABB"], equal: "turns" },
      { ask: "equal-parts" },
      ["equal: the scene says the parts are equal, which answers equal-parts"],
    ],
    [
      drawn,
      { ask: "can-assemble" },
      ["target: can-assemble lays the parts into the target, and the scene draws none"],
    ],
    [
      plain,
      { ask: "fewest-colours" },
      ["parts: fewest-colours reads the cut, and the scene draws none"],
    ],
    [
      plain,
      { ask: "neighbours", of: "A" },
      [
        "parts: neighbours reads the cut, and the scene draws none",
        "parts: neighbours names a part, and the scene draws no cut",
      ],
    ],
  ];
  for (const [scene, question, problems, givens] of cases)
    assert.deepEqual(
      refused(scene, question, undefined, givens),
      problems,
      JSON.stringify(question),
    );
  // Picture options: two or more, each the figure of the scene cut, and no two alike.
  const cutOf = (parts: string[], more: object = {}) => ({ ...plain, parts, ...more });
  const halves = ["AABB", "AABB", "AABB", "AABB"];
  const pictureCases: [unknown, unknown[], string[]][] = [
    [plain, [cutOf(halves)], ["choices: must hold at least 2"]],
    [
      plain,
      [cutOf(halves), { kind: "chess", rows: 2, cols: 2 }, plain],
      ["choices[1]: must be a scene of cut", "choices[2].parts: a picture option draws a cut"],
    ],
    [
      plain,
      [cutOf(halves), { ...figure(["####", "####"]), parts: ["AABB", "AABB"] }],
      ["choices[1]: must cut the figure of the scene, its squares, things and grey squares alike"],
    ],
    [
      plain,
      [
        cutOf(halves),
        cutOf(halves, { equal: "turns" }),
        cutOf(["AAAA", "AAAA", "BBBB", "BBBB"], { target: square(4) }),
      ],
      [
        "choices[1].equal: a picture option draws the cut alone",
        "choices[2].target: a picture option draws the cut alone",
      ],
    ],
    [
      plain,
      [cutOf(halves), cutOf(["AAAA", "AAAA", "BBBB", "BBBB"]), cutOf(halves)],
      ["choices[2]: looks the same as choices[0]"],
    ],
    [
      drawn,
      [cutOf(halves), cutOf(["AAAA", "AAAA", "BBBB", "BBBB"])],
      [
        "parts: right-cut reads the cuts of its picture options; draw the figure uncut",
        "choices[0]: must cut the figure of the scene, its squares, things and grey squares alike",
        "choices[1]: must cut the figure of the scene, its squares, things and grey squares alike",
      ],
    ],
  ];
  for (const [scene, choices, problems] of pictureCases)
    assert.deepEqual(
      refused(scene, { ask: "right-cut" }, choices),
      problems,
      JSON.stringify(choices),
    );
  assert.deepEqual(
    refused(plain, { ask: "right-cut", k: 20 }, [
      cutOf(halves),
      cutOf(["AAAA", "AAAA", "BBBB", "BBBB"]),
    ]),
    ["question.k: must be from 2 to 16"],
  );
});

function square(n: number): string[] {
  return Array.from({ length: n }, () => "#".repeat(n));
}

test("a task with no scene is refused, and the facts are the figure and what it shows", () => {
  assert.deepEqual(cutSolver.check({ ask: "area" }, undefined, undefined), [
    "scene: area reads a figure on squared paper, and the task has none",
  ]);
  assert.equal(cutSolver.solve(undefined, { ask: "area" }, {}).proved, false);
  assert.deepEqual(cutSolver.facts(gallery[0]!), ["cells", "marks"]);
  assert.deepEqual(cutSolver.facts(gallery[1]!), ["cells", "parts", "labels"]);
  assert.deepEqual(cutSolver.facts(gallery[9]!), ["cells", "shaded"]);
  assert.deepEqual(cutSolver.facts(gallery[11]!), ["cells", "lines", "parts"]);
  assert.deepEqual(cutSolver.facts(gallery[12]!), ["cells", "parts", "target", "apart"]);
  assert.deepEqual(cutSolver.facts({ ...gallery[3]!, labels: false }), ["cells", "piece"]);
});

test("grade 1: the one right cut among five, of whole squares, the cherries one to a part", () => {
  const cherries = gallery[20]!.marks;
  const cake = (...parts: string[]) => figure(["###", "###", "###"], { parts, marks: cherries });
  const sheet = (...parts: string[]) => figure(["###.", "####", ".#.."], { parts });
  const tasks: [number, number, CutScene[], number][] = [
    [
      20,
      3,
      [
        cake("AAA", "BBB", "CCC"),
        cake("ABC", "ABC", "ABC"),
        cake("AAB", "AAB", "CCB"),
        cake("ABB", "ACB", "ACC"),
        cake("AAB", "CAB", "CCB"),
      ],
      1,
    ],
    [
      23,
      2,
      [
        sheet("AAA.", "BBBB", ".B.."),
        sheet("AAB.", "AABB", ".A.."),
        sheet("AAA.", "AABB", ".A.."),
        sheet("AAA.", "ABBB", ".B.."),
        sheet("ABB.", "AABB", ".A.."),
      ],
      3,
    ],
  ];
  for (const [i, k, choices, key] of tasks) {
    const task = {
      solver: "cut",
      scene: gallery[i],
      question: { ask: "right-cut", k },
      ...pictures(choices),
      key,
    };
    for (const turned of turns(task)) assert.deepEqual(checkTask(turned), [], `scene ${i}`);
  }
  // Turned over, the mirror cut lays its parts on each other too, and two options are right.
  const flipped = prove(
    "cut",
    gallery[23],
    { ask: "right-cut", k: 2, flip: true },
    undefined,
    pictures(tasks[1]![2]),
  );
  assert.deepEqual(flipped.proved ? [] : flipped.candidates, [{ letter: "D" }, { letter: "E" }]);
});

// --- a part's shape, and parts laid into a target ---------------------------------------------

/** one is a picture option of one piece, drawn as rows. */
const one = (...rows: string[]) => ({
  kind: "pieces",
  pieces: [
    {
      color: "green",
      cells: rows.flatMap((row, r) => [...row].flatMap((x, c) => (x === "#" ? [[r, c]] : []))),
    },
  ],
});
const garden = figure(["####", "####", "####", "####", "####"], {
  marks: (
    [
      [0, 0],
      [1, 0],
      [2, 3],
      [3, 2],
    ] as const
  ).map((at) => ({ at, thing: "nature.tree" })),
});
const shapes = [
  one("#####"),
  one("##", "##", "#."),
  one("##", ".#", ".#", ".#"),
  one("##..", ".###"),
  one("###", "###"),
];
const rug = figure(["##....", "###...", "######", "#####."], {
  target: ["####", "####", "####", "####"],
});
const rugCuts = [
  ["AA....", "AAB...", "AABBBB", "AABBB."],
  ["AA....", "AAA...", "BBBBBB", "BBBBB."],
  ["AA....", "AAA...", "AAAAAB", "AAAAA."],
  ["AA....", "AAA...", "AAAABB", "AAAAB."],
  ["AA....", "AAA...", "AAAABB", "AAABB."],
].map((parts) => figure(rug.cells, { parts }));

test("part-shape and makes-target name the one picture option, whatever its place", () => {
  const tasks = [
    { scene: garden, question: { ask: "part-shape", k: 4 }, ...pictures(shapes), key: 2 },
    { scene: rug, question: { ask: "makes-target" }, ...pictures(rugCuts), key: 3 },
  ];
  for (const task of tasks)
    for (const turned of turns({ solver: "cut", ...task }))
      assert.deepEqual(checkTask(turned), [], JSON.stringify(task.question));
  const proof = prove("cut", garden, { ask: "part-shape", k: 4 }, undefined, pictures(shapes));
  assert.deepEqual(proof.reads, ["cells", "marks"]);
  // The mirror image of the part fits only turned over.
  const mirrored = shapes.with(2, one("##", "#.", "#.", "#."));
  const turned = prove("cut", garden, { ask: "part-shape", k: 4 }, undefined, pictures(mirrored));
  assert.deepEqual(turned, {
    proved: false,
    candidates: [],
    why: "no picture option shows the shape of each of 4 equal parts",
    reads: ["cells", "marks"],
  });
  const over = { ask: "part-shape", k: 4, flip: true };
  const flipped = prove("cut", garden, over, undefined, pictures(mirrored));
  assert.deepEqual(flipped.proved && flipped.answer, { letter: "C" });
  // With no trees, the strips fit too: no telling which.
  const bare = figure(garden.cells);
  const two = prove("cut", bare, { ask: "part-shape", k: 4 }, undefined, pictures(shapes));
  assert.deepEqual("candidates" in two && two.candidates, [
    { letter: "A" },
    { letter: "B" },
    { letter: "C" },
  ]);
  const none = pictures(rugCuts.slice(0, 3));
  const no = prove("cut", rug, { ask: "makes-target" }, undefined, none);
  assert.deepEqual("why" in no && [no.why, no.candidates], [
    "no picture option shows parts that cover the target",
    [],
  ]);
});

test("part-shape is what trying every share of the squares gives, of whole and half squares", () => {
  const boards = [
    figure(["####", "####"]),
    figure(["###", "###", "###"]),
    figure(["####", "####", "####"]),
    figure(["####", "####", "####"], {
      shaded: [
        [0, 0],
        [2, 3],
      ],
    }),
  ];
  const parts = [
    ["##"],
    ["###"],
    ["##", "#."],
    ["####"],
    ["##", "##"],
    ["###", "#.."],
    ["###", "..#"],
    ["##.", ".##"],
    ["###", ".#."],
    ["######"],
    ["###", "###"],
    ["##", "##", "#.", "#."],
  ];
  let right = 0;
  for (const s of boards)
    for (const k of [2, 3, 4])
      for (const flip of [false, true])
        for (const rows of parts) {
          const like = shape(rows);
          const area = figureOf(s).shape.length;
          const want = like.length * k === area && everyCut(s, k, flip, like).length > 0;
          // Beside an option that is never right.
          const offered = pictures([one(...rows), one("#")]);
          const proof = prove("cut", s, { ask: "part-shape", k, flip }, undefined, offered);
          assert.equal(proof.proved, want, `${s.cells.join("/")} k ${k} ${rows.join("/")} ${flip}`);
          if (want) right++;
        }
  assert.ok(right > 10);
  // A figure with halves of squares, cut into triangles.
  const half = {
    kind: "pieces",
    pieces: [
      {
        color: "red",
        cells: [
          [0, 0, "se"],
          [0, 1],
        ],
      },
    ],
  };
  const boat = figure(["./####/."]);
  const offered = pictures([one("#"), half]);
  const cut = prove("cut", boat, { ask: "part-shape", k: 2 }, undefined, offered);
  assert.deepEqual(cut.proved && cut.answer, { letter: "B" });
});

test("makes-target is what laying the parts in every place gives", () => {
  type At = [number, number];
  const turn = (cells: At[]): At[] => cells.map(([r, c]) => [c, -r]);
  const over = (cells: At[]): At[] => cells.map(([r, c]) => [r, -c]);
  const laid = (bare: Set<string>, left: At[][], flip: boolean): boolean => {
    const [first, ...rest] = left;
    if (!first) return bare.size === 0;
    for (const start of flip ? [first, over(first)] : [first]) {
      let cells = start;
      for (let k = 0; k < 4; k++) {
        for (let r = -4; r <= 7; r++)
          for (let c = -4; c <= 7; c++) {
            const at = cells.map(([y, x]) => `${y + r},${x + c}`);
            if (!at.every((key) => bare.has(key))) continue;
            if (laid(new Set([...bare].filter((key) => !at.includes(key))), rest, flip))
              return true;
          }
        cells = turn(cells);
      }
    }
    return false;
  };
  const cellsOf = (rows: readonly string[], letter: string): At[] =>
    rows.flatMap((row, r) => [...row].flatMap((x, c): At[] => (x === letter ? [[r, c]] : [])));
  // Every cut in two pieces of an L of eight squares, laid into a rectangle of two rows of four.
  const cells = ["##..", "##..", "####"];
  const target = ["####", "####"];
  const bare = new Set(cellsOf(target, "#").map(([r, c]) => `${r},${c}`));
  const at = cellsOf(cells, "#");
  const scene = figure(cells, { target });
  // An option whose parts, three squares and five in rows, never lie in two rows of four.
  const wrong = figure(cells, { parts: ["AA..", "AA..", "ABBB"] });
  assert.equal(
    laid(
      bare,
      ["A", "B"].map((l) => cellsOf(wrong.parts!, l)),
      true,
    ),
    false,
  );
  const found = { true: 0, false: 0 };
  for (let mask = 1; mask < 1 << (at.length - 1); mask++) {
    const grid = cells.map((row) => [...row]);
    at.forEach(([r, c], i) => {
      grid[r]![c] = i > 0 && (mask >> (i - 1)) & 1 ? "B" : "A";
    });
    const parts = grid.map((row) => row.join(""));
    if (parts.join() === wrong.parts!.join()) continue;
    const two = ["A", "B"].map((l) => cellsOf(parts, l));
    const joined = ["A", "B"].every((l) =>
      isConnected(shapeOf(gridOf(parts, ".AB"), (x) => x === l)),
    );
    if (!joined) continue;
    for (const flip of [false, true]) {
      const offered = pictures([figure(cells, { parts }), wrong]);
      const proof = prove("cut", scene, { ask: "makes-target", flip }, undefined, offered);
      const want = laid(bare, two, flip);
      found[`${want}`]++;
      assert.equal(proof.proved, want, `${parts.join("/")} flip ${flip}`);
      if (proof.proved) assert.deepEqual(proof.answer, { letter: "A" });
    }
  }
  assert.ok(found.true > 0 && found.false > 0);
});

test("a search of any option that stops at its bound leaves no proof", () => {
  const before = bounds.tries;
  bounds.tries = 3;
  try {
    for (const [scene, question, choices] of [
      [garden, { ask: "part-shape", k: 4 }, shapes],
      [rug, { ask: "makes-target" }, rugCuts],
    ] as const) {
      const proof = prove("cut", scene, question, undefined, pictures(choices));
      assert.deepEqual("why" in proof && [proof.why, proof.candidates], [
        "the search stops at 3 placings",
        [],
      ]);
    }
  } finally {
    bounds.tries = before;
  }
});

test("part-shape and makes-target are refused for a scene or options that are not theirs", () => {
  const drawnToo = figure(["##", "##"], {
    parts: ["AA", "BB"],
    piece: ["##"],
    target: ["####"],
    lines: "diagonals",
  });
  assert.deepEqual(refused(drawnToo, { ask: "part-shape" }, [one("##"), one("#")]), [
    "question.k: part-shape cuts into k parts; name k",
    "lines: part-shape searches cuts along the grid lines alone",
    "parts: part-shape reads the figure alone; its picture options are the pieces",
    "piece: part-shape reads the figure alone; its picture options are the pieces",
    "target: part-shape reads the figure alone; its picture options are the pieces",
  ]);
  const domino = one("##").pieces[0]!;
  assert.deepEqual(
    refused(garden, { ask: "part-shape", k: 17 }, [
      { kind: "pieces", pieces: [domino, domino] },
      { ...one("##"), board: { rows: 1, cols: 2 } },
      garden,
    ]),
    [
      "question.k: must be from 2 to 16",
      "choices[0].pieces: an option is one piece",
      "choices[1].board: an option is a piece with no board",
      "choices[2]: must be a scene of pieces",
    ],
  );
  const mirror = [one("##", "#.", "#."), one("##", ".#", ".#"), one("###", "#..")];
  assert.deepEqual(refused(garden, { ask: "part-shape", k: 5 }, mirror), [
    "choices[2]: has the shape of choices[1], turned",
  ]);
  assert.deepEqual(refused(garden, { ask: "part-shape", k: 5, flip: true }, mirror), [
    "choices[1]: has the shape of choices[0], turned or turned over",
    "choices[2]: has the shape of choices[0], turned or turned over",
  ]);
  const { target, ...plain } = rug;
  assert.deepEqual(refused(plain, { ask: "makes-target" }, rugCuts), [
    "target: makes-target lays the parts into the target, and the scene draws none",
  ]);
  const busy = {
    ...rug,
    parts: rugCuts[0]!.parts,
    piece: ["##"],
    marks: [{ at: [0, 0], thing: "nature.star" }],
    shaded: [[0, 1]],
  };
  const same = rugCuts.map((c) => ({ ...c, marks: busy.marks, shaded: busy.shaded }));
  assert.deepEqual(refused(busy, { ask: "makes-target" }, same), [
    "piece: makes-target reads the figure and its target alone",
    "marks: makes-target reads the figure and its target alone",
    "shaded: makes-target reads the figure and its target alone",
    "parts: makes-target reads the cuts of its picture options; draw the figure uncut",
  ]);
  // A cut with its letters changed is the same cut.
  const renamed = { ...rugCuts[1]!, parts: ["BB....", "BBB...", "AAAAAA", "AAAAA."] };
  assert.deepEqual(refused(rug, { ask: "makes-target" }, [rugCuts[1], renamed]), [
    "choices[1]: looks the same as choices[0]",
  ]);
  assert.deepEqual(
    refused(rug, { ask: "makes-target" }, [
      plain,
      { ...rugCuts[0]!, target },
      figure(["##"], { parts: ["AB"] }),
    ]),
    [
      "choices[0].parts: a picture option draws a cut",
      "choices[1].target: a picture option draws the cut alone",
      "choices[2]: must cut the figure of the scene, its squares, things and grey squares alike",
    ],
  );
});

test("fewest-cuts is what trying every line of every piece gives", () => {
  const full = (rows: number, cols: number) => figure(Array(rows).fill("#".repeat(cols)));
  const ask = (rows: number, cols: number, stack?: true) => {
    const proof = prove("cut", full(rows, cols), {
      ask: "fewest-cuts",
      ...(stack ? { stack } : {}),
    });
    assert.deepEqual(proof.reads, ["cells"]);
    return proof.proved && proof.answer;
  };
  const named: [number, number, number, number][] = [
    [4, 6, 23, 5],
    [1, 8, 7, 3],
    [3, 5, 14, 5],
    [1, 2, 1, 1],
    [10, 12, 119, 8],
  ];
  for (const [rows, cols, one, stacked] of named) {
    assert.deepEqual(ask(rows, cols), { number: one });
    assert.deepEqual(ask(rows, cols, true), { number: stacked });
  }
  // One piece a cut, and every piece at once: the least over every line along which the first cut
  // may go, the two pieces it makes cut one after the other, or together.
  const known = new Map<string, number>();
  const least = (r: number, c: number, together: boolean): number => {
    if (r * c === 1) return 0;
    const key = `${r},${c},${together}`;
    const had = known.get(key);
    if (had !== undefined) return had;
    const both = together ? Math.max : (a: number, b: number) => a + b;
    let best = Number.POSITIVE_INFINITY;
    for (let k = 1; k < r; k++)
      best = Math.min(best, 1 + both(least(k, c, together), least(r - k, c, together)));
    for (let k = 1; k < c; k++)
      best = Math.min(best, 1 + both(least(r, k, together), least(r, c - k, together)));
    known.set(key, best);
    return best;
  };
  for (let rows = 1; rows <= 10; rows++)
    for (let cols = rows === 1 ? 2 : 1; cols <= 12; cols++) {
      assert.deepEqual(ask(rows, cols), { number: least(rows, cols, false) }, `${rows} ${cols}`);
      assert.deepEqual(ask(rows, cols, true), { number: least(rows, cols, true) });
    }
  const scene = full(4, 6);
  for (const turned of turns({
    solver: "cut",
    scene,
    question: { ask: "fewest-cuts", stack: true },
    options: numbers(5, 23, 24, 8, 10),
    key: 0,
  }))
    assert.deepEqual(checkTask(turned), []);
});

test("fewest-cuts is refused for anything but an uncut rectangle of whole squares", () => {
  const ask = { ask: "fewest-cuts" };
  const uncut = "fewest-cuts reads the uncut rectangle alone";
  const cases: [CutScene, unknown, string][] = [
    [figure(["###", "##."]), ask, "cells: fewest-cuts reads a full rectangle of whole squares"],
    [figure(["##", "##/."]), ask, "cells: fewest-cuts reads a full rectangle of whole squares"],
    [figure(["#"]), ask, "cells: is a single square, and there is no cut"],
    [
      figure(["####"], { lines: "diagonals" }),
      ask,
      "lines: fewest-cuts cuts along the grid lines alone",
    ],
    [figure(["####"], { parts: ["AABB"] }), ask, `parts: ${uncut}`],
    [figure(["####"], { piece: ["##"] }), ask, `piece: ${uncut}`],
    [figure(["####"], { target: ["##", "##"] }), ask, `target: ${uncut}`],
    [figure(["####"], { shaded: [[0, 0]] }), ask, `shaded: ${uncut}`],
    [figure(["####"], { marks: [{ at: [0, 0], thing: "food.cherries" }] }), ask, `marks: ${uncut}`],
    [figure(["####"]), { ...ask, stack: 1 }, "question.stack: must be true or false"],
    [figure(["####"]), { ...ask, k: 2 }, "question.k: not a member of a question fewest-cuts"],
  ];
  for (const [scene, question, problem] of cases)
    assert.deepEqual(cutSolver.check(question, undefined, scene), [problem]);
});
