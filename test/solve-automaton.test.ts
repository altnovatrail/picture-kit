import assert from "node:assert/strict";
import { test } from "node:test";
import type { AutomatonScene } from "../src/kinds/automaton.ts";
import { SceneError } from "../src/render.ts";
import { automatonSolver } from "../src/solve/automaton.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { type Option, unread, type Value } from "../src/solve/proof.ts";
import { examples, pictures, turns } from "./uses.ts";

const gallery = examples("automaton") as AutomatonScene[];
const ask = (
  scene: unknown,
  question: unknown,
  offered?: { options?: readonly unknown[]; choices?: readonly unknown[] },
) => prove("automaton", scene, question, undefined, offered);
const answer = (
  scene: unknown,
  question: unknown,
  offered?: { options?: readonly unknown[]; choices?: readonly unknown[] },
) => {
  const proof = ask(scene, question, offered);
  assert.ok(proof.proved, `${JSON.stringify(question)}: ${JSON.stringify(proof)}`);
  return proof.answer;
};
const refuses = (
  scene: unknown,
  question: unknown,
  givens: unknown,
  problem: string,
  offered?: { options?: readonly unknown[]; choices?: readonly unknown[] },
) => {
  try {
    prove("automaton", scene, question, givens, offered);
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
const never: Option = { text: "never" };
const cells = (...rows: string[]) => ({ kind: "automaton", start: rows });

/** The cells of gallery[1] after seven steps round its ring, and four that are not. */
const ring = [
  cells("..#....##"),
  cells(".#....##."),
  cells("#..#....#"),
  cells("##..#...."),
  cells("....##..#"),
];

/** The task each gallery scene was drawn for: its question, its answer and four wrong options. */
const tasks: [number, object, Value, Option[]][] = [
  [0, { ask: "filled" }, number(4), numbers(2, 3, 5, 6)],
  [2, { ask: "full" }, number(4), [...numbers(3, 5, 6), never]],
  [3, { ask: "filled" }, number(3), numbers(1, 2, 4, 5)],
  [4, { ask: "stops" }, number(10), [...numbers(7, 8, 9), never]],
  [5, { ask: "full" }, number(5), [...numbers(4, 6, 10), never]],
  [6, { ask: "filled" }, number(5), numbers(3, 4, 6, 7)],
  [7, { ask: "filled" }, number(18), numbers(13, 17, 21, 25)],
  [8, { ask: "stops" }, { text: "never" }, numbers(1, 2, 3, 4)],
  [9, { ask: "stops" }, number(5), [...numbers(1, 2, 3), never]],
  [10, { ask: "full" }, number(6), [...numbers(5, 11, 12), never]],
];

test("the task of every gallery scene is proved, and the gate holds its key among five options in every order", () => {
  for (const [n, question, key, others] of tasks) {
    assert.deepEqual(answer(gallery[n], question), key, `scene ${n}`);
    const task = {
      solver: "automaton",
      scene: gallery[n],
      question,
      options: [key, ...others],
      key: 0,
    };
    for (const t of turns(task)) assert.deepEqual(checkTask(t), [], `scene ${n}`);
  }
  // gallery[1] asks for its cells after seven steps among five pictures.
  assert.deepEqual(answer(gallery[1], { ask: "state" }, pictures(ring)), { letter: "A" });
  const task = {
    solver: "automaton",
    scene: gallery[1],
    question: { ask: "state" },
    ...pictures(ring),
    key: 0,
  };
  for (const t of turns(task)) assert.deepEqual(checkTask(t), []);
  assert.equal(tasks.length + 1, gallery.length);
});

test("the cells after a number of steps, how many are filled, and when they stop or fill", () => {
  assert.deepEqual(answer(gallery[0], { ask: "filled", after: 2 }), number(2));
  assert.deepEqual(answer(gallery[0], { ask: "filled", after: 0 }), number(1));
  assert.deepEqual(answer(gallery[3], { ask: "stops" }), { text: "never" });
  assert.deepEqual(answer(gallery[10], { ask: "stops" }), number(6));
  assert.deepEqual(answer(gallery[4], { ask: "full" }), { text: "never" });
  const blinker = [
    cells(".....", ".....", ".###.", ".....", "....."),
    cells(".....", "..#..", "..#..", "..#..", "....."),
  ];
  assert.deepEqual(answer(gallery[3], { ask: "state" }, pictures(blinker)), { letter: "A" });
  assert.deepEqual(answer(gallery[3], { ask: "state", after: 4 }, pictures(blinker)), {
    letter: "B",
  });
  // A question of another step than the one marked "?" leaves that mark unread.
  const task = {
    solver: "automaton",
    scene: gallery[0],
    question: { ask: "filled", after: 2 },
    options: numbers(2, 1, 3, 4, 5),
    key: 0,
  };
  assert.deepEqual(checkTask(task), [
    "scene: ask is a fact the solver did not read; the task does not need it",
  ]);
});

test("a picture shown twice, or not at all, or a run past the bound, is not proved", () => {
  const twice = ask(gallery[1], { ask: "state" }, pictures([ring[0], ring[1], ring[0]]));
  assert.ok(!twice.proved);
  assert.equal(twice.why, "pictures A and C both show the cells after 7 steps");
  assert.deepEqual(twice.candidates, [{ letter: "A" }, { letter: "C" }]);
  const none = ask(gallery[1], { ask: "state" }, pictures(ring.slice(1)));
  assert.ok(!none.proved);
  assert.equal(none.why, "no picture shows the cells after 7 steps");
  // A rule that mixes a ring of fifteen comes back round only after more than 500 steps.
  const mixed = {
    kind: "automaton",
    start: ["#.............."],
    rule: { row: ["#..", ".##", ".#.", "..#"] },
    ring: true,
  };
  const long = ask(mixed, { ask: "stops" });
  assert.ok(!long.proved);
  assert.equal(long.why, "the cells neither stop nor come back round in 500 steps");
});

test("each wrong question, givens or picture is refused with its path", () => {
  const cases: [
    unknown,
    unknown,
    unknown,
    string,
    { choices?: readonly unknown[]; options?: readonly unknown[] }?,
  ][] = [
    [gallery[0], { ask: "next" }, undefined, "question.ask: must be one of"],
    [gallery[0], { ask: "stops", after: 2 }, undefined, "question.after: not a member"],
    [gallery[0], { ask: "filled" }, 3, "givens: must be an object"],
    [gallery[0], { ask: "filled", after: 501 }, undefined, "question.after: must be from 0 to 500"],
    [
      gallery[2],
      { ask: "filled" },
      undefined,
      'question.after: give the number of steps, or mark a generation "?"',
    ],
    [
      cells("#.#", ".#."),
      { ask: "stops" },
      undefined,
      "question.ask: stops runs the rule, and the scene has none",
    ],
    [
      gallery[1],
      { ask: "state" },
      undefined,
      "choices: state answers among picture options, each a grid of cells; give them",
    ],
    [
      gallery[1],
      { ask: "state" },
      undefined,
      "choices[0]: must be a scene of automaton",
      pictures([{ kind: "clock", clocks: [{ time: "3:00" }] }, ring[0]]),
    ],
    [
      gallery[1],
      { ask: "state" },
      undefined,
      "choices[1]: shows cells alone, with no rule, generations or question",
      pictures([ring[0], gallery[1]]),
    ],
    [
      gallery[1],
      { ask: "state" },
      undefined,
      "choices[0]: must hold 1 by 9 cells, as the scene",
      pictures([cells("..#"), ring[0]]),
    ],
  ];
  for (const [scene, question, givens, problem, offered] of cases)
    refuses(scene, question, givens, problem, offered);
});

test("a task with no scene is refused, for every question runs the cells", () => {
  for (const ask of automatonSolver.questions)
    assert.ok(
      automatonSolver
        .check({ ask }, undefined, undefined)
        .includes(
          `scene: ${ask} reads a scene of automaton, its cells and its rule, and the task has none`,
        ),
      ask,
    );
  assert.equal(automatonSolver.solve(undefined, { ask: "stops" }, undefined).proved, false);
});

test("the reads cover every fact: the start, the rule, a ring and the generation asked", () => {
  for (const [n, question] of tasks) {
    const proof = ask(gallery[n], question);
    assert.deepEqual(unread(automatonSolver.facts(gallery[n]!), proof.reads), [], `scene ${n}`);
  }
  assert.deepEqual(automatonSolver.facts(gallery[1]!), ["start", "rule", "ring", "ask"]);
  assert.deepEqual(automatonSolver.facts(gallery[2]!), ["start", "rule"]);
  assert.deepEqual(ask(gallery[0], { ask: "stops" }).reads, ["start", "rule"]);
});
