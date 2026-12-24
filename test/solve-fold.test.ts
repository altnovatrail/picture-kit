import assert from "node:assert/strict";
import { test } from "node:test";
import type { FoldScene } from "../src/kinds/fold.ts";
import { SceneError } from "../src/render.ts";
import { foldSolver } from "../src/solve/fold.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { examples, pictures, turns } from "./uses.ts";

const gallery = examples("fold") as FoldScene[];
const refused = (scene: unknown, question: unknown, choices?: unknown[], givens?: unknown) => {
  try {
    prove("fold", scene, question, givens, choices && pictures(choices));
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
    question: { ask: "unfolded" },
    ...pictures(choices),
    key: 0,
  };
  for (const turned of turns(task)) assert.deepEqual(checkTask(turned), []);
  const one = prove("fold", punched, { ask: "unfolded" }, undefined, pictures(choices));
  assert.deepEqual(one, {
    proved: true,
    answer: { letter: "A" },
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
    const proof = prove("fold", scene, { ask: "unfolded" }, undefined, pictures(choices));
    assert.deepEqual(proof.proved && proof.answer, { letter: "B" }, `scene ${n}`);
    assert.deepEqual(proof.reads, foldSolver.facts(scene));
  }
  // A sheet shown in its steps does not draw it open either.
  const steps = gallery[6]!;
  const proof = prove(
    "fold",
    steps,
    { ask: "unfolded" },
    undefined,
    pictures([open(steps), flat([[1, 1]])]),
  );
  assert.deepEqual(proof.proved && proof.answer, { letter: "A" });
});

test("two options that look the same are refused, however they are given", () => {
  // Folded first across and then down, or first down and then across, the sheet opens the same.
  const twice = gallery[2]!;
  assert.deepEqual(
    refused(twice, { ask: "unfolded" }, [
      open(twice),
      open(twice, { folds: ["top onto bottom", "left onto right"] }),
    ]),
    ["choices[1]: looks the same as choices[0]"],
  );
  assert.deepEqual(
    refused(punched, { ask: "unfolded" }, [
      flat([
        [1, 2],
        [1, 3],
      ]),
      flat([[1, 3]]),
      open(punched),
    ]),
    ["choices[2]: looks the same as choices[0]"],
  );
});

test("no option that is right has no answer", () => {
  const proof = prove(
    "fold",
    punched,
    { ask: "unfolded" },
    undefined,
    pictures([flat([[1, 3]]), flat([[1, 2]])]),
  );
  assert.deepEqual(proof.proved, false);
  assert.deepEqual(!proof.proved && [proof.why, proof.candidates], [
    "no picture option shows the sheet opened again",
    [],
  ]);
});

test("the statement folds the sheet, punches or cuts it, and never draws it open", () => {
  const ask = { ask: "unfolded" };
  const choices = [flat([[1, 3]]), flat([[1, 2]])];
  assert.deepEqual(refused({ ...punched, folds: [] }, ask, choices), [
    "folds: the sheet is not folded, so opening it changes nothing",
  ]);
  assert.deepEqual(refused({ ...punched, holes: [] }, ask, choices), [
    "holes: the folded sheet is neither punched nor cut",
  ]);
  assert.deepEqual(refused(gallery[1], ask, choices), [
    'show: "result" draws the open sheet, the answer; show "ask" or "steps"',
  ]);
  assert.deepEqual(refused(gallery[9], ask, choices), [
    'show: "unfolded" draws the open sheet, the answer; show "ask" or "steps"',
  ]);
  assert.deepEqual(refused(punched, ask, [choices[0], { ...punched, show: "steps" }]), [
    'choices[1].show: a picture option shows "unfolded"',
  ]);
  assert.deepEqual(refused(punched, ask, [choices[0], { kind: "fold", sheet }]), [
    'choices[1].show: a picture option shows "unfolded"',
  ]);
  assert.deepEqual(refused(punched, ask, choices, { holes: 2 }), [
    "givens.holes: not a member of the givens of this solver, which takes none",
  ]);
  assert.deepEqual(refused(punched, { ask: "folded" }), ["question.ask: must be one of unfolded"]);
  assert.deepEqual(refused(undefined, ask, choices), [
    "scene: unfolded reads a scene of fold, the sheet folded, and the task has none",
  ]);
  assert.equal(foldSolver.solve(undefined, { ask: "unfolded" }, {}).proved, false);
});

test("two holes through two folds, and one through three, open to eight", () => {
  const sheet = { rows: 4, cols: 4, color: "orange", grid: true };
  const round = (places: number[][]) => places.map((at) => ({ at, shape: "circle" }));
  const opened = (places: number[][]) => ({
    kind: "fold",
    sheet,
    holes: round(places),
    show: "unfolded",
  });
  const middle = [
    [2, 2],
    [2, 3],
    [3, 2],
    [3, 3],
  ];
  const corners = [
    [1, 1],
    [1, 4],
    [4, 1],
    [4, 4],
  ];
  const eight = [
    [1, 2],
    [1, 3],
    [2, 1],
    [2, 4],
    [3, 1],
    [3, 4],
    [4, 2],
    [4, 3],
  ];
  const twice = {
    kind: "fold",
    sheet,
    folds: ["left onto right", "top onto bottom"],
    holes: round([
      [1, 1],
      [2, 2],
    ]),
    show: "ask",
  };
  const choices = pictures([
    opened(middle),
    opened(corners),
    opened([...middle, ...corners]),
    opened(eight),
  ]);
  const ask = { ask: "unfolded" };
  const two = prove("fold", twice, ask, undefined, choices);
  assert.deepEqual(two.proved && two.answer, { letter: "C" });
  const thrice = {
    ...twice,
    folds: ["left onto right", "top onto bottom", "top-right onto bottom-left"],
    holes: round([[2, 1]]),
  };
  const three = prove("fold", thrice, ask, undefined, choices);
  assert.deepEqual(three.proved && three.answer, { letter: "D" });
});
