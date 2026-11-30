import assert from "node:assert/strict";
import { test } from "node:test";
import type { LeverScene } from "../src/kinds/lever.ts";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { leverSolver } from "../src/solve/lever.ts";
import { unread } from "../src/solve/proof.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("lever") as LeverScene[];
const refused = (scene: unknown, question: unknown, givens?: unknown) => {
  try {
    prove("lever", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const w = (x: number | string) => ({ weight: String(x) });
const star = { shape: "star", color: "yellow" };
const moon = { shape: "moon", color: "blue" };
const numbers = (...ns: number[]) => ns.map((number) => ({ number }));
const texts = (...ts: string[]) => ts.map((text) => ({ text }));

/** The question each scene of the gallery is drawn for, its givens, and its answer. */
const asked: [number, unknown, unknown, unknown][] = [
  [0, { ask: "weight-of", of: w("?") }, undefined, { number: 4 }],
  [1, { ask: "tips" }, undefined, { text: "right" }],
  [2, { ask: "where-balance", thing: w(3), side: "right" }, undefined, { number: 3 }],
  [3, { ask: "weight-of", of: "animal.cat" }, undefined, { number: 6 }],
  [4, { ask: "weight-of", of: w("?") }, undefined, { number: 3 }],
  [5, { ask: "how-many", thing: w(2), at: 5 }, undefined, { number: 3 }],
  [6, { ask: "weight-of", of: moon }, { total: 30 }, { number: 12 }],
  [7, { ask: "weight-of", of: w("?") }, undefined, { number: 4 }],
  [8, { ask: "total" }, undefined, { number: 8 }],
  [9, { ask: "weight-of", of: "fruit.apple" }, undefined, { number: 9 }],
  [10, { ask: "tips" }, undefined, { text: "left" }],
  [11, { ask: "where-balance", thing: w(2) }, undefined, { number: 6 }],
  [12, { ask: "how-many", thing: "fruit.apple", at: 3, beam: "B" }, undefined, { number: 4 }],
  [13, { ask: "tips" }, { weights: [{ thing: star, weight: 3 }] }, { text: "left" }],
];

test("every scene of the gallery proves the answer of its question, reading every fact", () => {
  assert.equal(asked.length, gallery.length);
  for (const [i, question, givens, value] of asked) {
    const proof = prove("lever", gallery[i], question, givens);
    assert.deepEqual(proof.proved && proof.answer, value, `scene ${i}`);
    assert.deepEqual(unread(leverSolver.facts(gallery[i]!), proof.reads), [], `scene ${i}`);
  }
});

test("full tasks of five options prove their keys under every order of the options", () => {
  const tasks = [
    {
      scene: gallery[0],
      question: { ask: "weight-of", of: w("?") },
      options: numbers(2, 3, 4, 6, 9),
      key: 2,
    },
    {
      scene: gallery[1],
      question: { ask: "tips" },
      options: [...texts("left", "right", "level"), { undecided: true as const }],
      key: 1,
    },
    {
      scene: gallery[6],
      question: { ask: "weight-of", of: moon },
      givens: { total: 30 },
      options: numbers(6, 10, 12, 15, 18),
      key: 2,
    },
    {
      scene: gallery[11],
      question: { ask: "where-balance", thing: w(2) },
      options: [...numbers(3, 4, 5, 6), { text: "never" }],
      key: 3,
    },
    {
      scene: gallery[12],
      question: { ask: "how-many", thing: "fruit.apple", at: 3, beam: "B" },
      options: numbers(2, 3, 4, 5, 6),
      key: 2,
    },
  ];
  for (const task of tasks)
    for (const turned of turns({ solver: "lever", ...task }))
      assert.deepEqual(checkTask(turned), [], JSON.stringify(task.question));
});

test("hooks and counts that never level a beam, and weights that are not whole", () => {
  const where = prove("lever", gallery[2], { ask: "where-balance", thing: w(3), side: "left" });
  assert.deepEqual(where.proved && where.answer, { text: "never" });
  const far = prove("lever", gallery[2], { ask: "where-balance", thing: w(1) });
  assert.deepEqual(far.proved && far.answer, { text: "never" });
  const uneven = prove("lever", gallery[2], { ask: "where-balance", thing: w(2) });
  assert.deepEqual(uneven.proved && uneven.answer, { text: "never" });
  const many = prove("lever", gallery[5], { ask: "how-many", thing: w(4), at: 5 });
  assert.deepEqual(many.proved && many.answer, { text: "never" });
  const wrong = prove("lever", gallery[5], { ask: "how-many", thing: w(2), at: -5 });
  assert.deepEqual(wrong.proved && wrong.answer, { text: "never" });
  const half: LeverScene = {
    kind: "lever",
    beams: [
      {
        hooks: 3,
        loads: [
          { at: -2, things: [w(3)] },
          { at: 3, things: ["animal.cat"] },
          { at: 1, things: [w(1)] },
        ],
      },
    ],
  };
  const cat = prove("lever", half, { ask: "weight-of", of: "animal.cat" });
  assert.ok(!cat.proved);
  assert.equal(cat.why, "it would weigh 5/3, not a whole number");
  const total = prove("lever", half, { ask: "total" });
  assert.ok(!total.proved);
  assert.equal(total.why, "the total would be 17/3, not a whole number");
  const b = prove("lever", gallery[10], { ask: "total", beam: "A" });
  assert.deepEqual(b.proved && b.answer, { number: 10 });
  const level = prove(
    "lever",
    gallery[10],
    { ask: "tips", beam: 1 },
    { weights: [{ thing: "animal.cat", weight: 4 }] },
  );
  assert.deepEqual(level.proved && level.answer, { text: "left" });
});

test("questions the scene cannot answer are refused with their paths", () => {
  const cases: [unknown, unknown, string, unknown?][] = [
    [
      gallery[0],
      { ask: "lift" },
      "question.ask: must be one of weight-of, tips, where-balance, how-many, total",
    ],
    [
      undefined,
      { ask: "total" },
      "scene: total reads a scene of levers, the beams and what hangs on them, and the task has none",
    ],
    [gallery[0], { ask: "total" }, "givens: must be an object", 5],
    [
      gallery[0],
      { ask: "total" },
      "givens.size: not a member of the givens of levers",
      { size: 1 },
    ],
    [
      gallery[6],
      { ask: "total" },
      "givens.weights[0]: must be a thing and a weight",
      { weights: [3] },
    ],
    [
      gallery[6],
      { ask: "total" },
      "givens.weights[0].size: not a member of a weight given",
      { weights: [{ thing: star, weight: 1, size: 2 }] },
    ],
    [
      gallery[6],
      { ask: "total" },
      "givens.weights[0].thing: no beam holds a cat of unknown weight",
      { weights: [{ thing: "animal.cat", weight: 1 }] },
    ],
    [
      gallery[6],
      { ask: "total" },
      "givens.weights[0].weight: must be from 1 to 10000",
      { weights: [{ thing: star, weight: 0 }] },
    ],
    [gallery[6], { ask: "total" }, "givens.total: must be from 1 to 100000", { total: 0 }],
    [
      gallery[0],
      { ask: "total" },
      "givens: the weights given and the beams drawn level cannot all hold",
      { weights: [{ thing: w("?"), weight: 5 }] },
    ],
    [
      {
        kind: "lever",
        beams: [
          {
            hooks: 3,
            loads: [
              { at: -2, things: [w(6)] },
              { at: 1, things: ["animal.cat"] },
              { at: 3, things: [w("?")] },
            ],
          },
        ],
      },
      { ask: "total" },
      "givens: a weight of ? would weigh -1, and a thing weighs more than 0",
      { weights: [{ thing: "animal.cat", weight: 15 }] },
    ],
    [
      gallery[6],
      { ask: "total" },
      "givens: the weights given and the beams drawn level cannot all hold",
      { weights: [{ thing: star, weight: 2 }], total: 1 },
    ],
    [gallery[0], { ask: "weight-of", of: "animal.cat" }, "question.of: no beam holds a cat"],
    [
      gallery[0],
      { ask: "weight-of", of: w(6) },
      "question.of: a weight with its number shows its weight",
    ],
    [
      gallery[0],
      { ask: "weight-of", of: "fruit.plum" },
      'question.of: "fruit.plum" is not an object of the list',
    ],
    [
      gallery[6],
      { ask: "weight-of", of: moon },
      "question.of: the beams and the givens leave the weight of a blue moon open",
    ],
    [
      gallery[0],
      { ask: "tips" },
      "question.ask: tips reads a beam whose tilt is asked, and every beam shows its tilt",
    ],
    [
      gallery[0],
      { ask: "tips", beam: 0 },
      "beams[0].tilt: tips reads a beam whose tilt is asked, and this one is drawn level",
    ],
    [
      gallery[13],
      { ask: "tips" },
      "beams[0]: the beams and the givens leave which way it turns open",
    ],
    [gallery[4], { ask: "total" }, 'question: total reads one beam of 2; name it, as {"beam": 0}'],
    [gallery[4], { ask: "total", beam: "C" }, "question.beam: none of beams is labelled C"],
    [
      gallery[0],
      { ask: "where-balance", thing: w(2) },
      "beams[0].tilt: the beam is level already; ask of one that tips, or whose tilt is asked",
    ],
    [
      gallery[2],
      { ask: "where-balance", thing: w(2), side: "up" },
      "question.side: must be one of left, right",
    ],
    [
      gallery[2],
      { ask: "where-balance", thing: "animal.cat" },
      "question.thing: no beam holds a cat",
    ],
    [gallery[5], { ask: "how-many", thing: w(2), at: 6 }, "question.at: must be from -5 to 5"],
    [
      gallery[5],
      { ask: "how-many", thing: w(2), at: 0 },
      "question.at: a load hangs on a hook, not at the middle",
    ],
    [gallery[8], { ask: "total" }, "givens.weights: must hold at least 1", { weights: [] }],
    [gallery[6], { ask: "total" }, "beams: the beams and the givens leave the total open"],
  ];
  for (const [scene, question, problem, givens] of cases) {
    const problems = refused(scene, question, givens);
    assert.ok(problems.includes(problem), `${problem}\n${problems.join("\n")}`);
  }
  assert.deepEqual(leverSolver.solve(undefined, { ask: "total" }, {}), {
    proved: false,
    candidates: [],
    why: "the solver reads a scene, and there is none",
    reads: [],
  });
});
