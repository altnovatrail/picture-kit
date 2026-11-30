import assert from "node:assert/strict";
import { test } from "node:test";
import type { FoldScene } from "../src/kinds/fold.ts";
import { SceneError } from "../src/render.ts";
import { foldSolver } from "../src/solve/fold.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("fold") as FoldScene[];
const letters = (word: string) => [...word].map((letter) => ({ letter }));
const refused = (scene: unknown, question: unknown, givens?: unknown) => {
  try {
    prove("fold", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const open = (scene: FoldScene, more: object = {}) => ({ ...scene, ...more, show: "unfolded" });
const sheet = { rows: 2, cols: 4, color: "blue", grid: true };
const flat = (holes: number[][]) => ({
  kind: "fold",
  sheet,
  holes: holes.map((at) => ({ at, shape: "circle" })),
  show: "unfolded",
});
const punched = {
  kind: "fold",
  sheet,
  folds: ["left onto right"],
  holes: [{ at: [1, 1], shape: "circle" }],
  show: "ask",
} as FoldScene;

test("the topic's example proves its key under every order of the options", () => {
  const choices = [
    flat([
      [1, 2],
      [1, 3],
    ]),
    flat([[1, 3]]),
    flat([
      [1, 1],
      [1, 3],
    ]),
    flat([
      [1, 3],
      [2, 3],
    ]),
    flat([
      [1, 1],
      [1, 4],
    ]),
  ];
  const task = {
    solver: "fold",
    scene: punched,
    question: { ask: "unfolded", choices },
    options: letters("ABCDE"),
    key: 0,
  };
  for (const turned of turns(task)) assert.deepEqual(checkTask(turned), []);
  const one = prove("fold", punched, { ask: "unfolded", option: choices[0] });
  assert.deepEqual(one, {
    proved: true,
    answer: { truth: true },
    reads: ["sheet", "folds[0]", "holes[0]"],
  });
});

test("unfolded opens the gallery's sheets: holes through every layer, mirrored at each fold", () => {
  const cases: [number, object][] = [
    [0, { folds: ["right onto left"] }],
    [2, { folds: ["right onto left", "bottom onto top"] }],
    [
      3,
      {
        holes: [
          { at: [4, 1], shape: "circle" },
          { at: [2, 1], shape: "star" },
        ],
      },
    ],
    [4, { folds: ["bottom onto top"] }],
    [5, { folds: ["left onto right"] }],
    [10, { folds: ["right onto left", "bottom onto top"] }],
  ];
  for (const [n, other] of cases) {
    const scene = gallery[n]!;
    const choices = [open(scene, other), open(scene)];
    const proof = prove("fold", scene, { ask: "unfolded", choices });
    assert.deepEqual(proof.proved && proof.answer, { letter: "B" }, `scene ${n}`);
    assert.deepEqual(proof.reads, foldSolver.facts(scene));
  }
  // A sheet shown in its steps does not draw it open either.
  const steps = gallery[6]!;
  const proof = prove("fold", steps, { ask: "unfolded", option: open(steps) });
  assert.deepEqual(proof.proved && proof.answer, { truth: true });
});

test("two options that look the same are refused, however they are given", () => {
  // Folded first across and then down, or first down and then across, the sheet opens the same.
  const twice = gallery[2]!;
  assert.deepEqual(
    refused(twice, {
      ask: "unfolded",
      choices: [open(twice), open(twice, { folds: ["top onto bottom", "left onto right"] })],
    }),
    ["question.choices[1]: looks the same as question.choices[0]"],
  );
  assert.deepEqual(
    refused(punched, {
      ask: "unfolded",
      choices: [
        flat([
          [1, 2],
          [1, 3],
        ]),
        flat([[1, 3]]),
        open(punched),
      ],
    }),
    ["question.choices[2]: looks the same as question.choices[0]"],
  );
});

test("no option that is right has no answer", () => {
  const proof = prove("fold", punched, {
    ask: "unfolded",
    choices: [flat([[1, 3]]), flat([[1, 2]])],
  });
  assert.deepEqual(proof.proved, false);
  assert.deepEqual(!proof.proved && [proof.why, proof.candidates], [
    "no option shows the sheet opened again",
    [],
  ]);
});

test("the statement folds the sheet, punches or cuts it, and never draws it open", () => {
  const ask = { ask: "unfolded", option: flat([[1, 3]]) };
  assert.deepEqual(refused({ ...punched, folds: [] }, ask), [
    "folds: the sheet is not folded, so opening it changes nothing",
  ]);
  assert.deepEqual(refused({ ...punched, holes: [] }, ask), [
    "holes: the folded sheet is neither punched nor cut",
  ]);
  assert.deepEqual(refused(gallery[1], ask), [
    'show: "result" draws the open sheet, the answer; show "ask" or "steps"',
  ]);
  assert.deepEqual(refused(gallery[9], ask), [
    'show: "unfolded" draws the open sheet, the answer; show "ask" or "steps"',
  ]);
  assert.deepEqual(refused(punched, { ask: "unfolded", option: { ...punched, show: "steps" } }), [
    'question.option.show: an option shows "unfolded"',
  ]);
  assert.deepEqual(refused(punched, { ask: "unfolded", option: { kind: "fold", sheet } }), [
    'question.option.show: an option shows "unfolded"',
  ]);
  assert.deepEqual(refused(punched, ask, { holes: 2 }), [
    "givens.holes: not a member of the givens of this solver, which takes none",
  ]);
  assert.deepEqual(refused(punched, { ask: "folded" }), ["question.ask: must be one of unfolded"]);
  assert.deepEqual(foldSolver.check(ask, undefined, undefined), []);
  assert.equal(foldSolver.solve(undefined, { ask: "unfolded", option: punched }, {}).proved, false);
});
