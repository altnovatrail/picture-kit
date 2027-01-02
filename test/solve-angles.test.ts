import assert from "node:assert/strict";
import { test } from "node:test";
import type { AnglesScene } from "../src/kinds/angles.ts";
import type { ClockScene } from "../src/kinds/clock.ts";
import { SceneError } from "../src/render.ts";
import { anglesSolver } from "../src/solve/angles.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { type Option, unread, type Value } from "../src/solve/proof.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("angles") as AnglesScene[];
const clocks = examples("clock") as ClockScene[];
const ask = (scene: unknown, question: unknown, givens?: unknown) =>
  prove("angles", scene, question, givens);
const answer = (scene: unknown, question: unknown) => {
  const proof = ask(scene, question);
  assert.ok(proof.proved, `${JSON.stringify(question)}: ${JSON.stringify(proof)}`);
  return proof.answer;
};
const refuses = (scene: unknown, question: unknown, givens: unknown, problem: string) => {
  try {
    prove("angles", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    assert.ok(
      error.problems.some((p) => p.startsWith(problem)),
      `expected "${problem}", got ${JSON.stringify(error.problems)}`,
    );
    return;
  }
  assert.fail(`${JSON.stringify(question)} was not refused`);
};
const number = (n: number): Value => ({ number: n });
const numbers = (...ns: number[]) => ns.map((n) => number(n));
const undecided: Option = { undecided: true };
const angle = { ask: "angle" };

/** The task each gallery scene was drawn for: its question, its answer and four wrong options. */
const tasks: [number, object, Value, Option[]][] = [
  [0, angle, number(65), numbers(47, 68, 75, 115)],
  [1, angle, number(75), numbers(80, 85, 90, 105)],
  [2, angle, number(75), numbers(40, 65, 105, 140)],
  [3, angle, number(118), numbers(28, 62, 128, 152)],
  [4, angle, number(75), numbers(35, 40, 85, 105)],
  [5, angle, number(65), numbers(48, 67, 113, 132)],
  [6, angle, number(40), numbers(20, 55, 70, 110)],
  [7, angle, number(75), numbers(15, 30, 60, 90)],
  [8, angle, number(42), numbers(30, 36, 48, 60)],
  [9, { ask: "sum" }, number(180), numbers(90, 270, 360, 540)],
  [10, { ask: "letter", of: "x" }, number(40), numbers(20, 30, 60, 120)],
  [11, angle, number(65), numbers(15, 50, 70, 115)],
  [12, angle, number(60), numbers(30, 45, 90, 120)],
  [13, angle, number(144), numbers(36, 72, 108, 136)],
  [14, angle, number(55), numbers(35, 45, 70, 110)],
  [15, angle, number(90), numbers(60, 80, 100, 120)],
  [16, { ask: "letter", of: "x" }, number(50), numbers(30, 60, 75, 100)],
  [17, { ask: "ring" }, number(4), [...numbers(5, 6, 8), { text: "never" }]],
  [18, angle, number(36), numbers(30, 45, 72, 108)],
  [19, { ask: "sum" }, number(90), numbers(45, 75, 80, 135)],
  [20, angle, number(45), numbers(30, 40, 50, 60)],
  [21, { ask: "length" }, number(3), numbers(4, 5, 7, 8)],
  [22, { ask: "length" }, number(3), numbers(2, 4, 5, 6)],
  [23, { ask: "perimeter", of: ["A", "M", "N"] }, number(23), numbers(10, 13, 20, 26)],
  [26, angle, number(90), numbers(45, 60, 80, 100)],
];
/** The scenes of the gallery that the solver mirror reads. */
const mirrored = 2;

/** gallery[0] with the 47° alone: the line, two segments, and nothing to fix the second. */
const loose = { ...gallery[0]!, angles: [gallery[0]!.angles![0]!] } as AnglesScene;

/** Two octagons apart, which share no side. */
const apart = {
  kind: "angles",
  points: { p: [2, 8], q: [5, 8], s: [20, 8], t: [23, 8] },
  shapes: [
    { regular: 8, on: ["p", "q"] },
    { regular: 8, on: ["s", "t"] },
  ],
};

test("the task of every gallery scene is proved, and the gate holds its key among five options in every order", () => {
  assert.equal(tasks.length, gallery.length - mirrored);
  for (const [n, question, key, others] of tasks) {
    assert.deepEqual(answer(gallery[n], question), key, `scene ${n}`);
    const task = {
      solver: "angles",
      scene: gallery[n],
      question,
      options: [key, ...others],
      key: 0,
    };
    for (const t of turns(task)) assert.deepEqual(checkTask(t), [], `scene ${n}`);
  }
});

test("an angle named by its points, a sum by its arcs, and how many shapes close a ring", () => {
  assert.deepEqual(answer(loose, { ask: "angle", at: ["C", "O", "B"] }), number(133));
  assert.deepEqual(answer(gallery[3], { ask: "angle", at: ["A", "E", "G"] }), number(118));
  assert.deepEqual(answer(gallery[16], { ask: "angle", at: ["A", "E", "F"] }), number(80));
  assert.deepEqual(answer(gallery[15], { ask: "sum" }), number(180));
  assert.deepEqual(answer(gallery[9], { ask: "sum", arcs: 1 }), number(180));
  assert.deepEqual(answer(gallery[13], { ask: "ring" }), number(10));
  const ring = (regular: number) =>
    answer(
      {
        kind: "angles",
        points: { p: [6, 8], q: [8, 8] },
        shapes: [
          { regular, on: ["p", "q"] },
          { regular, on: ["q", "p"] },
        ],
      },
      { ask: "ring" },
    );
  assert.deepEqual(ring(6), number(6));
  assert.deepEqual(ring(12), number(3));
  for (const n of [3, 4, 9, 10]) assert.deepEqual(ring(n), { text: "never" }, `${n} sides`);
  const task = {
    solver: "angles",
    scene: gallery[0],
    question: { ask: "angle", at: ["A", "O", "D"] },
    options: numbers(112, 47, 68, 65, 133),
    key: 0,
  };
  // The scene asks its own angle with "?", which a question of another angle leaves unread.
  assert.deepEqual(checkTask(task), [
    "scene: angles[2] is a fact the solver did not read; the task does not need it",
  ]);
});

test("the angle between the hands of a clock, the hour hand moving on with the minutes", () => {
  assert.deepEqual(answer(clocks[12], { ask: "hands" }), number(100));
  assert.deepEqual(answer(clocks[0], { ask: "hands" }), number(90));
  assert.deepEqual(answer(clocks[15], { ask: "hands" }), number(45));
  assert.deepEqual(answer(clocks[14], { ask: "hands", clock: 1 }), number(90));
  assert.deepEqual(answer(clocks[7], { ask: "hands", clock: "Milk" }), number(152.5));
  const task = {
    solver: "angles",
    scene: clocks[12],
    question: { ask: "hands" },
    options: numbers(100, 80, 90, 110, 120),
    key: 0,
  };
  for (const t of turns(task)) assert.deepEqual(checkTask(t), []);
});

test("what the marks leave open is not proved, and names two sizes it may have", () => {
  const open = ask(loose, { ask: "angle", at: ["C", "O", "D"] });
  assert.ok(!open.proved);
  assert.equal(open.candidates.length, 2);
  assert.match(
    open.why,
    /^the marks leave angle COD open: it is drawn [\d.]+°, and the lines may turn$/,
  );
  const task = {
    solver: "angles",
    scene: loose,
    question: { ask: "angle", at: ["C", "O", "D"] },
    options: [undecided, ...numbers(47, 65, 68, 133)],
    key: 0,
  };
  for (const t of turns(task)) assert.deepEqual(checkTask(t), []);
  const marks = [{ at: ["A", "O", "C"], arcs: 1 }, { at: ["D", "O", "B"] }];
  const sum = ask({ ...gallery[0]!, angles: marks }, { ask: "sum" });
  assert.ok(!sum.proved);
  assert.match(sum.why, /^the marks leave the sum open/);
  // Two angles with three arcs are equal, and the half turn they share with the two-arc ones splits any way.
  assert.equal(ask(gallery[15], { ask: "sum", arcs: 3 }).proved, false);
});

test("each wrong question or givens is refused with its path", () => {
  const cases: [unknown, unknown, unknown, string][] = [
    [gallery[0], { ask: "size" }, undefined, "question.ask: must be one of"],
    [gallery[0], { ask: "angle", of: "x" }, undefined, "question.of: not a member"],
    [gallery[0], angle, 3, "givens: must be an object"],
    [gallery[0], angle, { x: 40 }, "givens.x: not a member of the givens of this solver"],
    [
      gallery[0],
      { ask: "angle", at: ["A", "O"] },
      undefined,
      'question.at: must be an angle, three points with its corner in the middle, as ["A", "O", "B"]',
    ],
    [
      gallery[0],
      { ask: "angle", at: ["A", "O", "B"] },
      undefined,
      "question.at: A, O and B lie on one line; mark only angles under 180°",
    ],
    [gallery[9], angle, undefined, 'question.at: name the angle, or mark it "?" in the scene'],
    [
      gallery[0],
      { ask: "letter", of: "x" },
      undefined,
      "question.ask: letter asks a letter, and no label uses one",
    ],
    [
      gallery[10],
      { ask: "letter", of: "y" },
      undefined,
      "question.of: must be a letter the labels use: x",
    ],
    [
      gallery[0],
      { ask: "sum" },
      undefined,
      "question.ask: sum adds two angles or more marked with arcs and no label",
    ],
    [gallery[15], { ask: "sum", arcs: 4 }, undefined, "question.arcs: must be from 1 to 3"],
    [
      gallery[0],
      { ask: "ring" },
      undefined,
      "question.ask: ring needs two shapes or more, all the same regular shape, as the start of the ring",
    ],
    [
      gallery[8],
      { ask: "ring" },
      undefined,
      "question.ask: ring needs two shapes or more, all the same regular shape",
    ],
    [apart, { ask: "ring" }, undefined, "shapes[0]: shares no side with another shape"],
    [gallery[0], { ask: "hands" }, undefined, "question.ask: hands reads a scene of clocks"],
    [
      clocks[12],
      angle,
      undefined,
      "question.ask: angle reads a figure of angles, and the scene is of clocks",
    ],
    [
      clocks[14],
      { ask: "hands" },
      undefined,
      "question.clock: name the clock, by its index or its label",
    ],
    [
      clocks[1],
      { ask: "hands", clock: "D" },
      undefined,
      "question.clock: clocks[3] asks its time and shows no hands",
    ],
    [
      clocks[1],
      { ask: "hands", clock: "Z" },
      undefined,
      "question.clock: none of clocks is labelled Z",
    ],
  ];
  for (const [scene, question, givens, problem] of cases) refuses(scene, question, givens, problem);
});

test("a task with no scene is refused, for every question but sticks reads a figure or a clock", () => {
  for (const ask of anglesSolver.questions) {
    if (ask === "sticks") continue;
    const what = ask === "hands" ? "a scene of clocks" : "a figure of angles";
    assert.ok(
      anglesSolver
        .check({ ask }, undefined, undefined)
        .includes(`scene: ${ask} reads ${what}, and the task has none`),
      ask,
    );
  }
  assert.equal(anglesSolver.solve(undefined, { ask: "ring" }, undefined).proved, false);
  // A question of the other kind of scene proves nothing, should one reach solve unchecked.
  assert.deepEqual(anglesSolver.solve(clocks[0], { ask: "ring" }, undefined), {
    proved: false,
    candidates: [],
    why: "a scene of clocks shows no figure",
    reads: [],
  });
  assert.equal(anglesSolver.solve(gallery[0], { ask: "hands" }, undefined).proved, false);
});

test("the reads cover every fact: each line, shape, group of segments and mark, or the clock", () => {
  for (const [n, question] of tasks) {
    const proof = ask(gallery[n], question);
    assert.deepEqual(unread(anglesSolver.facts(gallery[n]!), proof.reads), [], `scene ${n}`);
  }
  assert.deepEqual(anglesSolver.facts(gallery[14]!), [
    "lines[0]",
    "shapes[0]",
    "parallel[0]",
    "parallel[1]",
    "equal[0]",
    "angles[0]",
    "angles[1]",
  ]);
  assert.deepEqual(anglesSolver.facts(clocks[14]!), ["clocks[0]", "clocks[1]"]);
  assert.deepEqual(ask(gallery[17], { ask: "ring" }).reads, ["shapes[0]", "shapes[1]"]);
  assert.deepEqual(ask(clocks[14], { ask: "hands", clock: 1 }).reads, ["clocks[1]"]);
});

test("a length or a way round that the picture or the statement tells itself is refused", () => {
  const kite = {
    kind: "angles",
    points: { A: [0, 5], B: [6, 5], C: [3, 0] },
    shapes: [{ corners: ["A", "B", "C"] }],
    equal: [
      [
        ["A", "C"],
        ["C", "B"],
      ],
    ],
  };
  const marked = { ...kite, lengths: [{ of: ["A", "B"], label: "6 cm" }] };
  const length = (...of: string[]) => ({ ask: "length", of });
  for (const corners of [
    ["A", "B"],
    ["B", "A"],
  ])
    refuses(
      marked,
      length(...corners),
      undefined,
      "lengths[0].label: tells what the question asks",
    );
  const round = { perimeter: 16 };
  for (const corners of [
    ["A", "B", "C"],
    ["C", "B", "A"],
  ])
    refuses(
      kite,
      { ask: "perimeter", of: corners },
      round,
      "givens.perimeter: tells what the question",
    );
  const proof = ask(marked, length("A", "C"), round);
  assert.deepEqual(proof.proved && proof.answer, number(5));
});
