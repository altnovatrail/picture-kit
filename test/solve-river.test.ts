import assert from "node:assert/strict";
import { test } from "node:test";
import type { RiverScene } from "../src/kinds/river.ts";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { type Option, unread, type Value } from "../src/solve/proof.ts";
import { riverSolver } from "../src/solve/river.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("river") as RiverScene[];
const ask = (scene: unknown, question: unknown, givens?: unknown) =>
  prove("river", scene, question, givens);
const answer = (scene: unknown, question: unknown) => {
  const proof = ask(scene, question);
  assert.ok(proof.proved, `${JSON.stringify(question)}: ${JSON.stringify(proof)}`);
  return proof.answer;
};
const unproved = (scene: unknown, question: unknown) => {
  const proof = ask(scene, question);
  assert.ok(!proof.proved, `${JSON.stringify(question)}: ${JSON.stringify(proof)}`);
  return proof;
};
const refuses = (scene: unknown, question: unknown, problem: string, givens?: unknown) => {
  try {
    prove("river", scene, question, givens);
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
const undecided: Option = { undecided: true };
const yes = { truth: true };
const no = { truth: false };
const fewest = { ask: "fewest" };
const next = { ask: "next" };
const quickest = { ask: "quickest" };
const possible = { ask: "possible" };

/** The task each gallery scene was drawn for: its question, its answer and the wrong options. */
const tasks: [number, object, Value, Option[]][] = [
  [0, fewest, number(3), numbers(1, 2, 4, 5)],
  [1, fewest, number(3), numbers(2, 4, 5, 7)],
  [
    2,
    next,
    text("Ann and hen"),
    [...texts("Ann and fox", "Ann and ear of corn", "Ann"), undecided],
  ],
  [3, { ask: "bank", side: "right" }, text("Ben"), texts("Ann and Ben", "Kim", "none", "Ann")],
  [4, quickest, number(9), numbers(5, 7, 10, 11)],
  [5, fewest, number(7), numbers(3, 5, 6, 9)],
  [6, next, text("Tom and rabbit"), [...texts("Tom", "Tom and carrot", "Tom and fox"), undecided]],
  [7, fewest, number(5), numbers(3, 4, 6, 7)],
  [
    8,
    { ask: "bank", side: "left" },
    text("Ben and Leo"),
    texts("Ann and Kim", "Leo", "Ann, Ben and Leo", "none"),
  ],
  [9, { ask: "wrong" }, number(4), [...numbers(2, 3, 5), text("none")]],
  [10, possible, no, [yes]],
  [11, fewest, number(11), numbers(7, 9, 13, 15)],
  [12, quickest, number(17), numbers(15, 18, 19, 21)],
  [13, fewest, number(6), numbers(4, 5, 7, 8)],
  [14, fewest, number(5), numbers(3, 4, 6, 7)],
  [15, { ask: "wrong" }, number(3), [...numbers(1, 2, 4), text("none")]],
  [16, fewest, number(5), numbers(3, 7, 9, 11)],
  [17, possible, no, [yes]],
  [18, fewest, number(9), numbers(5, 7, 11, 13)],
  [19, quickest, number(29), numbers(28, 30, 31, 33)],
  [
    20,
    next,
    text("Tom, rabbit and hen"),
    [...texts("Tom and rabbit", "Tom and hen", "Tom, fox and hen"), undecided],
  ],
  [21, next, text("2 lions"), [...texts("lion", "goat and lion", "2 goats"), undecided]],
  [22, quickest, number(14), numbers(10, 12, 15, 17)],
  [23, fewest, number(7), numbers(5, 6, 8, 9)],
  [24, fewest, number(5), numbers(3, 4, 6, 7)],
  [25, fewest, number(9), numbers(5, 7, 11, 13)],
  [26, next, text("beaver"), [...texts("bear", "2 beavers", "bear and beaver"), undecided]],
  [27, { ask: "wrong" }, number(4), [...numbers(2, 3, 5), text("none")]],
  [
    28,
    next,
    text("Tomas and Mip"),
    [...texts("Tomas and Fip", "Tomas and Bop", "Tomas"), undecided],
  ],
  [29, next, text("2 goats"), [...texts("goat", "horse", "goat and horse"), undecided]],
];

test("the task of every gallery scene is proved, and the gate holds its key among its options in every order", () => {
  assert.equal(tasks.length, gallery.length);
  for (const [n, question, key, others] of tasks) {
    assert.deepEqual(answer(gallery[n], question), key, `scene ${n}`);
    const task = {
      solver: "river",
      scene: gallery[n],
      question,
      options: [key, ...others],
      key: 0,
    };
    for (const t of turns(task)) assert.deepEqual(checkTask(t), [], `scene ${n}`);
  }
  assert.equal(tasks.filter(([, , , others]) => others.length === 4).length, gallery.length - 2);
});

test("who crosses next, where everyone stands, and whether and how fast everyone gets across", () => {
  assert.deepEqual(answer(gallery[5], possible), yes);
  assert.deepEqual(answer(gallery[13], next), text("Tom"));
  assert.deepEqual(answer(gallery[7], next), text("Max and Ivy"));
  assert.deepEqual(answer(gallery[6], { ask: "wrong" }), text("none"));
  assert.deepEqual(answer(gallery[6], { ask: "bank", side: "left" }), text("carrot"));
  assert.deepEqual(answer(gallery[9], { ask: "bank", side: "left" }), text("none"));
  assert.deepEqual(answer(gallery[22], fewest), number(3));
  // From the picture, the slowest pair crosses together once.
  assert.deepEqual(answer({ ...gallery[22]!, log: undefined }, quickest), number(17));
});

test("a crossing that several shortest ways begin, or a river nobody can cross, is not proved", () => {
  const friends = unproved(gallery[0], next);
  assert.deepEqual(friends.candidates, texts("Ann and Ben", "Ann and Kim", "Ben and Kim"));
  assert.equal(
    friends.why,
    '3 crossings begin a shortest way: "Ann and Ben", "Ann and Kim", and "Ben and Kim"',
  );
  const task = {
    solver: "river",
    scene: gallery[11],
    question: next,
    options: [undecided, ...texts("2 goats", "goat", "lion", "3 lions")],
    key: 0,
  };
  for (const t of turns(task)) assert.deepEqual(checkTask(t), []);
  assert.equal(unproved(gallery[17], next).why, "everyone cannot be brought across from here");
  assert.equal(unproved(gallery[17], fewest).why, "everyone cannot be brought across");
  assert.deepEqual(unproved(gallery[10], fewest).candidates, []);
});

test("each wrong question or givens is refused with its path", () => {
  const across = { ...gallery[3]!, log: [[0, 1], [0], [0, 2]] };
  const cases: [unknown, unknown, string, unknown?][] = [
    [gallery[0], { ask: "cross" }, "question.ask: must be one of"],
    [gallery[0], { ask: "fewest", side: "left" }, "question.side: not a member"],
    [gallery[3], { ask: "bank" }, "question.side: must be one of left, right"],
    [gallery[3], { ask: "bank", side: "middle" }, "question.side: must be one of left, right"],
    [gallery[0], fewest, "givens.x: not a member", { x: 1 }],
    [
      gallery[0],
      { ask: "bank", side: "left" },
      "question.ask: bank reads the log, and the scene has none",
    ],
    [gallery[0], { ask: "wrong" }, "question.ask: wrong reads the log, and the scene has none"],
    [gallery[9], fewest, "log[3]: breaks rules[1], so the crossing cannot go on from it"],
    [gallery[15], next, "log[2]: breaks rules[0], so the crossing cannot go on from it"],
    [across, next, "question.ask: next asks how to go on, and everyone is across"],
    [across, fewest, "question.ask: fewest asks how to go on, and everyone is across"],
    [gallery[0], quickest, "question.ask: quickest needs every character's time"],
  ];
  for (const [scene, question, problem, givens] of cases) refuses(scene, question, problem, givens);
  assert.deepEqual(answer(across, possible), yes, "everyone across can be brought across");
});

test("a task with no scene is refused, for every question reads the river", () => {
  for (const a of riverSolver.questions)
    assert.ok(
      riverSolver
        .check({ ask: a }, undefined, undefined)
        .includes(
          `scene: ${a} reads a scene of a river, who stands where and the rules, and the task has none`,
        ),
      a,
    );
  assert.equal(riverSolver.solve(undefined, { ask: "fewest" }, undefined).proved, false);
});

test("the reads cover every fact the question needs: where everyone stands, the rules and the minutes", () => {
  for (const [n, question] of tasks) {
    const proof = ask(gallery[n], question);
    assert.deepEqual(unread(riverSolver.facts(gallery[n]!), proof.reads), [], `scene ${n}`);
  }
  assert.deepEqual(riverSolver.facts(gallery[1]!), [
    "characters[0].bank",
    "characters[0].weight",
    "characters[1].bank",
    "characters[1].weight",
    "characters[2].bank",
    "characters[2].weight",
    "boat.side",
    "boat.seats",
    "boat.limit",
  ]);
  assert.deepEqual(riverSolver.facts(gallery[3]!), [
    "characters[0].bank",
    "characters[1].bank",
    "characters[2].bank",
    "boat.side",
    "boat.seats",
    "log",
  ]);
  // Who stands where does not hang on the rules, nor how many crossings on the minutes: a task
  // that shows them asks the reader to look past them.
  assert.deepEqual(
    unread(riverSolver.facts(gallery[6]!), ask(gallery[6]!, { ask: "bank", side: "left" }).reads),
    ["characters[0].rows", "rules[0]", "rules[1]"],
  );
  assert.deepEqual(unread(riverSolver.facts(gallery[12]!), ask(gallery[12]!, fewest).reads), [
    "characters[0].time",
    "characters[1].time",
    "characters[2].time",
    "characters[3].time",
  ]);
});
