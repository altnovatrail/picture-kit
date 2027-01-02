import assert from "node:assert/strict";
import { test } from "node:test";
import type { NumberlineScene } from "../src/kinds/numberline.ts";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { numberlineSolver } from "../src/solve/numberline.ts";
import { type Option, unread, type Value } from "../src/solve/proof.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("numberline") as NumberlineScene[];
const ask = (scene: unknown, question: unknown, givens?: unknown) =>
  prove("numberline", scene, question, givens);
const answer = (scene: unknown, question: unknown) => {
  const proof = ask(scene, question);
  assert.ok(proof.proved, `${JSON.stringify(question)}: ${JSON.stringify(proof)}`);
  return proof.answer;
};
const refuses = (scene: unknown, question: unknown, givens: unknown, problem: string) => {
  try {
    prove("numberline", scene, question, givens);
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
const text = (t: string): Value => ({ text: t });
const number = (n: number): Value => ({ number: n });
const texts = (...ts: string[]) => ts.map((t) => text(t));
const numbers = (...ns: number[]) => ns.map((n) => number(n));

/** The task each gallery scene was drawn for: its question, its answer and four wrong options. */
const tasks: [number, object, Value, Option[]][] = [
  [0, { ask: "distance", of: ["A", "B"] }, text("3/4"), texts("1/2", "1", "1 1/4", "3/8")],
  [1, { ask: "value" }, number(0.7), numbers(0.6, 0.8, 7, 0.07)],
  [2, { ask: "value" }, number(150), numbers(103, 130, 160, 175)],
  [3, { ask: "after", count: 10 }, text("7 1/2"), texts("7", "7 3/4", "30", "10 3/4")],
  [4, { ask: "after", count: 25 }, number(27), numbers(25, 26, 28, 75)],
  [5, { ask: "middle", of: ["A", "B"] }, number(1.9), numbers(1.4, 1.8, 2, 3.8)],
  [6, { ask: "between", of: ["A", "B"] }, number(6), numbers(5, 7, 8, 1)],
  [7, { ask: "jump" }, number(-2), [...numbers(2, -1, 1), text("-1 1/2")]],
  [8, { ask: "opposite", of: "A" }, text("D"), texts("B", "C", "A", "none")],
  [9, { ask: "reach", to: "F" }, number(10), [...numbers(5, 6, 8), text("never")]],
  [10, { ask: "value" }, number(-0.75), numbers(-0.25, 0.75, -0.7, -1.25)],
  [11, { ask: "middle", of: ["A", "B"] }, text("1 1/2"), texts("1 1/3", "1 2/3", "1 5/6", "1 1/6")],
  [12, { ask: "point", at: "-1 1/4" }, text("B"), texts("A", "C", "D", "none")],
  [13, { ask: "distance", of: ["K", "M"] }, number(3.5), numbers(0.5, 3, 4, -3.5)],
  [14, { ask: "after", count: 9 }, text("-5 1/2"), texts("-4 1/2", "-6", "-5", "-13 1/2")],
  [15, { ask: "distance", of: ["A", "B"] }, number(15), numbers(5, 14, 16, 30)],
];

test("the task of every gallery scene is proved, and the gate holds its key among five options in every order", () => {
  assert.equal(tasks.length, gallery.length);
  for (const [n, question, key, others] of tasks) {
    assert.deepEqual(answer(gallery[n], question), key, `scene ${n}`);
    const task = {
      solver: "numberline",
      scene: gallery[n],
      question,
      options: [key, ...others],
      key: 0,
    };
    for (const t of turns(task)) assert.deepEqual(checkTask(t), [], `scene ${n}`);
  }
});

test("numbers are read off the scale and worked out exactly", () => {
  assert.deepEqual(answer(gallery[0], { ask: "value", of: "B" }), text("1 1/2"));
  assert.deepEqual(answer(gallery[0], { ask: "value", of: 0 }), text("3/4"));
  assert.deepEqual(answer(gallery[0], { ask: "middle", of: [0, 1] }), text("1 1/8"));
  assert.deepEqual(answer(gallery[0], { ask: "between", of: ["B", "A"] }), number(1));
  assert.deepEqual(answer(gallery[0], { ask: "point", at: "0.75" }), text("A"));
  assert.deepEqual(answer(gallery[0], { ask: "point", at: "2" }), text("none"));
  assert.deepEqual(answer(gallery[6], { ask: "middle", of: ["A", "B"] }), text("1/2"));
  assert.deepEqual(answer(gallery[6], { ask: "opposite", of: "B" }), text("none"));
  assert.deepEqual(answer(gallery[8], { ask: "opposite", of: "B" }), text("C"));
  // Whole numbers between two whole numbers leave both out.
  assert.deepEqual(answer(gallery[8], { ask: "between", of: ["A", "D"] }), number(7));
  assert.deepEqual(answer(gallery[8], { ask: "between", of: ["A", "B"] }), number(1));
  // A fraction line that a decimal cannot write answers in fractions.
  const thirds = {
    kind: "numberline",
    from: "0",
    step: "0.5",
    ticks: 5,
    points: [
      { at: "0.5", label: "P" },
      { at: "1", label: "Q" },
    ],
  };
  assert.deepEqual(answer(thirds, { ask: "middle", of: ["P", "Q"] }), number(0.75));
  const sevenths = { ...thirds, step: "1/7", ticks: 8, write: "decimal", numbers: ["0", "1"] };
  assert.deepEqual(
    answer(
      {
        ...sevenths,
        points: [
          { at: "1/7", label: "P" },
          { at: "2/7", label: "Q" },
        ],
      },
      {
        ask: "middle",
        of: ["P", "Q"],
      },
    ),
    text("3/14"),
  );
  // A jump named by its index; the frog's own jumps.
  assert.deepEqual(answer(gallery[3], { ask: "jump", of: 1 }), text("3/4"));
  assert.deepEqual(answer(gallery[4], { ask: "jump", of: 1 }), number(-1));
  // After a whole number of rounds, and after a part of one.
  assert.deepEqual(answer(gallery[4], { ask: "after", count: 4 }), number(4));
  assert.deepEqual(answer(gallery[4], { ask: "after", count: 6 }), number(6));
  assert.deepEqual(answer(gallery[9], { ask: "after", count: 1 }), number(-1));
  // Reaching: the kangaroo comes back to 0 never; a chain that goes nowhere stands on its stops only.
  assert.deepEqual(answer(gallery[4], { ask: "reach", to: 0 }), text("never"));
  assert.deepEqual(answer(gallery[3], { ask: "reach", to: 0 }), text("never"));
  const swing = {
    kind: "numberline",
    from: "0",
    step: "1",
    ticks: 6,
    points: [
      { at: "1", label: "S" },
      { at: "4", label: "T" },
      { at: "5", label: "U" },
    ],
    jumps: [
      { from: "1", to: "4" },
      { from: "4", to: "1" },
    ],
  };
  assert.deepEqual(answer(swing, { ask: "reach", to: "T" }), number(1));
  assert.deepEqual(answer(swing, { ask: "reach", to: "S" }), number(2));
  assert.deepEqual(answer(swing, { ask: "reach", to: "U" }), text("never"));
  assert.deepEqual(answer(swing, { ask: "after", count: 999_999 }), number(4));
});

test("each wrong question or givens is refused with its path", () => {
  const plain = { kind: "numberline", from: "0", step: "1", ticks: 5 };
  const cases: [unknown, unknown, unknown, string][] = [
    [gallery[0], { ask: "sum" }, undefined, "question.ask: must be one of"],
    [gallery[0], { ask: "value", at: "1" }, undefined, "question.at: not a member"],
    [gallery[0], { ask: "value" }, { k: 1 }, "givens.k: not a member"],
    [
      gallery[0],
      { ask: "value" },
      undefined,
      'question.of: name the point, for no point is marked "?"',
    ],
    [
      {
        ...gallery[1]!,
        points: [
          { at: "0.7", ask: true },
          { at: "0.3", ask: true },
        ],
      },
      { ask: "value" },
      undefined,
      'question.of: name the point, for 2 points are marked "?"',
    ],
    [gallery[0], { ask: "value", of: "C" }, undefined, "question.of: none of points is labelled C"],
    [gallery[0], { ask: "value", of: 2 }, undefined, "question.of: there is no points[2]"],
    [
      plain,
      { ask: "value", of: 0 },
      undefined,
      "question.ask: value reads the points, and the line has none",
    ],
    [gallery[0], { ask: "distance", of: "A" }, undefined, "question.of: must be a list"],
    [gallery[0], { ask: "distance", of: ["A"] }, undefined, "question.of: must hold at least 2"],
    [
      gallery[0],
      { ask: "middle", of: ["A", 0] },
      undefined,
      "question.of[1]: names the same point as question.of[0]",
    ],
    [
      gallery[0],
      { ask: "between", of: ["A", "Z"] },
      undefined,
      "question.of[1]: none of points is labelled Z",
    ],
    [
      gallery[0],
      { ask: "point", at: "one" },
      undefined,
      'question.at: must be an exact number, as "3", "-2", "0.25" or "1 1/2"',
    ],
    [
      gallery[3],
      { ask: "point", at: "0" },
      undefined,
      "question.ask: point answers with a point's letter, and points[0] has none",
    ],
    [
      gallery[3],
      { ask: "opposite", of: 0 },
      undefined,
      "question.ask: opposite answers with a point's letter, and points[0] has none",
    ],
    [
      gallery[0],
      { ask: "jump" },
      undefined,
      "question.ask: jump reads the jumps, and the line has none",
    ],
    [
      gallery[3],
      { ask: "jump" },
      undefined,
      'question.of: name the jump, for no jump is marked "?"',
    ],
    [
      gallery[3],
      { ask: "jump", of: "first" },
      undefined,
      "question.of: none of jumps is labelled first",
    ],
    [gallery[3], { ask: "jump", of: 2 }, undefined, "question.of: there is no jumps[2]"],
    [
      {
        ...gallery[7]!,
        jumps: [
          { from: "1/2", to: "-1 1/2", write: "ask" },
          { from: "0", to: "1", write: "ask" },
        ],
      },
      { ask: "jump" },
      undefined,
      'question.of: name the jump, for 2 jumps are marked "?"',
    ],
    [
      gallery[3],
      { ask: "after", count: 0 },
      undefined,
      "question.count: must be from 1 to 1000000",
    ],
    [gallery[3], { ask: "after" }, undefined, "question.count: must be a whole number"],
    [
      gallery[0],
      { ask: "after", count: 3 },
      undefined,
      "question.ask: after reads a chain of jumps, and the line has none",
    ],
    [
      {
        ...gallery[3]!,
        jumps: [
          { from: "0", to: "3/4" },
          { from: "1", to: "1 1/2" },
        ],
      },
      { ask: "after", count: 3 },
      undefined,
      "jumps[1]: starts where jumps[0] does not end; after reads a chain of jumps",
    ],
    [gallery[9], { ask: "reach", to: "G" }, undefined, "question.to: none of points is labelled G"],
    [
      {
        ...gallery[9]!,
        jumps: [
          { from: "-6", to: "-1" },
          { from: "0", to: "-4" },
        ],
      },
      { ask: "reach", to: "F" },
      undefined,
      "jumps[1]: starts where jumps[0] does not end; reach reads a chain of jumps",
    ],
  ];
  for (const [scene, question, givens, problem] of cases) refuses(scene, question, givens, problem);
});

test("a task with no scene is refused, for every question but either-side reads the line", () => {
  for (const a of numberlineSolver.questions.filter((q) => q !== "either-side"))
    assert.ok(
      numberlineSolver
        .check({ ask: a }, undefined, undefined)
        .includes(`scene: ${a} reads a number line, and the task has none`),
      a,
    );
  assert.equal(numberlineSolver.solve(undefined, { ask: "value" }, undefined).proved, false);
});

test("the reads cover every fact of the line: its scale, its points and its jumps", () => {
  for (const [n, question] of tasks) {
    const proof = ask(gallery[n], question);
    assert.deepEqual(unread(numberlineSolver.facts(gallery[n]!), proof.reads), [], `scene ${n}`);
  }
  assert.deepEqual(numberlineSolver.facts(gallery[3]!), [
    "from",
    "step",
    "points[0]",
    "jumps[0]",
    "jumps[1]",
  ]);
  // A point's number does not need the other point: a task asking it shows a point too many.
  assert.deepEqual(ask(gallery[0], { ask: "value", of: "A" }).reads, ["from", "step", "points[0]"]);
  assert.deepEqual(
    checkTask({
      solver: "numberline",
      scene: gallery[0],
      question: { ask: "value", of: "A" },
      options: texts("3/4", "1/2", "1", "1 1/4", "3/8"),
      key: 0,
    }),
    ["scene: points[1] is a fact the solver did not read; the task does not need it"],
  );
});
