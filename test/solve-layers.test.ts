import assert from "node:assert/strict";
import { test } from "node:test";
import { type Layer, type LayersScene, overlaps } from "../src/kinds/layers.ts";
import { check, describe, SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { layersSolver } from "../src/solve/layers.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("layers") as LayersScene[];
const texts = (words: string[]) => words.map((text) => ({ text }));
const at = (scene: unknown, place: unknown) => {
  const proof = prove("layers", scene, { ask: "layer-order" }, { place });
  return proof.proved ? proof.answer : proof.candidates;
};
const refused = (scene: unknown, givens: unknown, question: unknown = { ask: "layer-order" }) => {
  try {
    prove("layers", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const sheet = (color: string, x: number, y: number, w: number, h: number, more: object = {}) =>
  ({ shape: "rectangle", color, at: [x, y], size: [w, h], ...more }) as Layer;

const five = {
  kind: "layers",
  sheets: [
    sheet("red", 0, 0, 8, 8),
    sheet("blue", 5, 2, 8, 8),
    sheet("yellow", 2, 6, 8, 8),
    sheet("green", 8, 8, 8, 8),
    sheet("purple", 12, 4, 8, 8),
  ],
};

test("the topic's example proves its key under every order of the options", () => {
  const task = {
    solver: "layers",
    scene: five,
    question: { ask: "layer-order" },
    givens: { place: "first" },
    options: texts(["red", "blue", "yellow", "green", "purple"]),
    key: 0,
  };
  for (const turned of turns(task)) assert.deepEqual(checkTask(turned), []);
  const order = [1, 2, 3, 4, 5].map((place) => at(five, place));
  assert.deepEqual(order, texts(["red", "blue", "yellow", "green", "purple"]));
  assert.deepEqual(at(five, "last"), { text: "purple" });
});

test("layer-order reads the gallery's piles, by colour or by label", () => {
  assert.deepEqual(at(gallery[0], "first"), { text: "red" });
  assert.deepEqual(at(gallery[0], 2), { text: "blue" });
  assert.deepEqual(at(gallery[0], "last"), { text: "yellow" });
  assert.deepEqual(at(gallery[11], "last"), { text: "green" });
  assert.deepEqual(at(gallery[9], "first"), { text: "7" });
  assert.deepEqual(at(gallery[12], "last"), { text: "C" });
  const proof = prove("layers", gallery[2], { ask: "layer-order" }, { place: "first" });
  assert.deepEqual(proof.reads, layersSolver.facts(gallery[2]!));
});

test("where the overlaps do not decide a place, every sheet that can be there is a candidate", () => {
  // Two sheets apart, and a third lying on both: which of the two came first cannot be told.
  const bridge = {
    kind: "layers",
    sheets: [sheet("red", 0, 0, 6, 6), sheet("blue", 10, 0, 6, 6), sheet("green", 4, 2, 8, 3)],
  };
  assert.deepEqual(check(bridge), []);
  assert.deepEqual(at(bridge, "first"), texts(["red", "blue"]));
  assert.deepEqual(at(bridge, 2), texts(["red", "blue"]));
  assert.deepEqual(at(bridge, "last"), { text: "green" });
  // A colour answers by its word, as the picture's words and the options say it.
  const grey = { kind: "layers", sheets: [sheet("red", 0, 0, 6, 6), sheet("gray", 4, 2, 6, 6)] };
  assert.deepEqual(at(grey, "last"), { text: "grey" });
  const task = {
    solver: "layers",
    scene: bridge,
    question: { ask: "layer-order" },
    givens: { place: "first" },
    options: [...texts(["red", "blue", "green"]), { undecided: true }],
    key: 3,
  };
  for (const turned of turns(task)) assert.deepEqual(checkTask(turned), []);
});

/** said tells, from the kind's words of a labelled pile, which sheets lie on or under which. */
function said(scene: LayersScene): boolean[][] {
  const words = describe(scene).split(/(?<=\.) /);
  return scene.sheets.map((a) => {
    const own = words.find((w) => new RegExp(`^Sheet ${a.label} (lies|touches)`).test(w))!;
    return scene.sheets.map(
      (b) => b !== a && new RegExp(`sheet ${b.label}(?![0-9A-Za-z])`).test(own),
    );
  });
}

test("two sheets overlap where a sample of the picture lies in both, as the kind's words tell", () => {
  const touching = [sheet("red", 0, 0, 4, 4), sheet("blue", 4, 0, 4, 4)];
  assert.deepEqual(overlaps(touching), [
    [false, false],
    [false, false],
  ]);
  const shapes = {
    kind: "layers",
    sheets: [
      { shape: "circle", color: "red", at: [0, 0], size: [6, 6], label: "A" },
      { shape: "triangle", color: "blue", at: [4, 0], size: [6, 6], turn: 90, label: "B" },
      { shape: "diamond", color: "green", at: [8, 2], size: [6, 6], label: "C" },
      { shape: "hexagon", color: "yellow", at: [0, 7], size: [8, 6], label: "D" },
      { shape: "triangle", color: "pink", at: [2, 5], size: [4, 4], turn: 180, label: "E" },
      { shape: "triangle", color: "gray", at: [12, 6], size: [4, 4], turn: 270, label: "F" },
      { shape: "triangle", color: "white", at: [10, 0], size: [4, 4], label: "G" },
    ],
  } as LayersScene;
  assert.deepEqual(check(shapes), []);
  const labelled = [shapes, ...gallery.filter((g) => g.sheets.every((s) => s.label))];
  assert.ok(labelled.length >= 6);
  for (const scene of labelled) assert.deepEqual(overlaps(scene.sheets), said(scene));
});

test("the place is the givens', and unlabelled sheets each need a colour of their own", () => {
  assert.deepEqual(refused(five, undefined), [
    'givens: must give the place asked, as {"place": "first"}',
  ]);
  assert.deepEqual(refused(five, { place: "middle" }), [
    'givens.place: must be "first", "last" or a number from 1, the first',
  ]);
  assert.deepEqual(refused(five, {}), [
    'givens.place: must be "first", "last" or a number from 1, the first',
  ]);
  assert.deepEqual(refused(five, { place: 6 }), ["givens.place: must be from 1 to 5"]);
  assert.deepEqual(refused(five, { place: 1, from: "top" }), [
    "givens.from: not a member of the givens of layer-order",
  ]);
  const twoReds = {
    kind: "layers",
    sheets: [sheet("red", 0, 0, 6, 6), { ...sheet("red", 4, 2, 6, 6), shape: "circle" }],
  };
  assert.deepEqual(refused(twoReds, { place: 1 }), [
    "sheets[1]: is red as sheets[0] is; the answer names a sheet by its colour, so give each its own, or label them",
  ]);
  assert.deepEqual(refused(five, { place: 1 }, { ask: "layer-order", of: "red" }), [
    "question.of: not a member of a question layer-order",
  ]);
  assert.deepEqual(refused(undefined, { place: 8 }), [
    "scene: layer-order reads a scene of layers, the pile, and the task has none",
  ]);
  assert.equal(layersSolver.solve(undefined, { ask: "layer-order" }, { place: 1 }).proved, false);
});
