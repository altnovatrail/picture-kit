import assert from "node:assert/strict";
import { test } from "node:test";
import {
  fromBehind,
  type Layer,
  type LayersScene,
  overlaps,
  wordKey,
} from "../src/kinds/layers.ts";
import { check, describe, SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { layersSolver } from "../src/solve/layers.ts";
import { examples, pictures, turns } from "./uses.ts";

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
    const own = words.find((w) => new RegExp(`^Shape ${a.label} (lies|touches)`).test(w))!;
    return scene.sheets.map(
      (b) => b !== a && new RegExp(`shape ${b.label}(?![0-9A-Za-z])`).test(own),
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

const window = {
  kind: "layers",
  sheets: [
    sheet("pink", 0, 2, 9, 6),
    sheet("blue", 6, 0, 7, 6),
    sheet("yellow", 4, 5, 8, 7),
    sheet("green", 10, 4, 8, 5),
  ],
} as LayersScene;
const pile = (...sheets: Layer[]) => ({ kind: "layers", sheets });
const behindOf = (scene: unknown, choices: unknown[]) =>
  prove("layers", scene, { ask: "seen-from-behind" }, undefined, pictures(choices));
const refusedBehind = (scene: unknown, choices: unknown[], givens?: unknown) => {
  try {
    prove("layers", scene, { ask: "seen-from-behind" }, givens, pictures(choices));
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const [greenBack, yellowBack, blueBack, pinkBack] = [
  sheet("green", 0, 4, 8, 5),
  sheet("yellow", 6, 5, 8, 7),
  sheet("blue", 5, 0, 7, 6),
  sheet("pink", 9, 2, 9, 6),
];
const [pink, blue, yellow, green] = window.sheets as [Layer, Layer, Layer, Layer];
const backs = [
  pile(pinkBack, blueBack, yellowBack, greenBack), // left and right alone
  pile(green, yellow, blue, pink), // the order alone
  pile(
    sheet("green", 0, 3, 8, 5),
    sheet("yellow", 6, 0, 8, 7),
    sheet("blue", 5, 6, 7, 6),
    sheet("pink", 9, 4, 9, 6),
  ), // top and bottom changed too
  pile(greenBack, yellowBack, blueBack, pinkBack),
  pile(yellowBack, greenBack, blueBack, pinkBack),
];

test("seen-from-behind mirrors every sheet and turns the pile over, under every order of the options", () => {
  assert.deepEqual(fromBehind(window.sheets), [greenBack, yellowBack, blueBack, pinkBack]);
  assert.deepEqual(behindOf(window, backs), {
    proved: true,
    answer: { letter: "D" },
    reads: ["sheets[0]", "sheets[1]", "sheets[2]", "sheets[3]"],
  });
  const question = { ask: "seen-from-behind" };
  const task = { solver: "layers", scene: window, question, ...pictures(backs), key: 3 };
  for (const turned of turns(task)) assert.deepEqual(checkTask(turned), []);
  assert.deepEqual(checkTask({ ...task, ...pictures(backs.slice(0, 3)), key: 0 }), [
    "options: none matches; the solver proves no answer, no picture option shows the pile seen from behind",
  ]);
});

test("a pile seen from behind twice is the pile, and its triangles point the other way", () => {
  for (const scene of [...gallery, window])
    assert.deepEqual(fromBehind(fromBehind(scene.sheets)), scene.sheets);
  const triangle = (turn: number) =>
    ({ shape: "triangle", color: "red", at: [0, 0], size: [6, 6], turn }) as Layer;
  const other = sheet("blue", 4, 2, 8, 8);
  assert.deepEqual(
    [0, 90, 180, 270].map((t) => fromBehind([triangle(t), other])[1]!.turn),
    [0, 270, 180, 90],
  );
});

test("piles are alike when the picture's words for them are, whatever the sizes", () => {
  // A little narrower and shifted: the same shapes, colours, places and order.
  const near = pile(greenBack, yellowBack, blueBack, sheet("pink", 10, 2, 8, 6));
  assert.deepEqual(check(near), []);
  assert.equal(wordKey(near.sheets), wordKey(backs[3]!.sheets));
  // Alike in words is not enough to be the right one: its sheets are not those of the back.
  const proof = behindOf(window, [backs[0], near]);
  assert.deepEqual(proof, {
    proved: false,
    candidates: [],
    why: "picture option B has the words of the pile seen from behind, but sheets of other sizes or places",
    reads: ["sheets[0]", "sheets[1]", "sheets[2]", "sheets[3]"],
  });
  // The back moved whole on the table is the back still.
  const moved = pile(
    ...((backs[3]!.sheets as Layer[]).map((s) => ({
      ...s,
      at: [s.at[0] + 3, s.at[1] + 2],
    })) as Layer[]),
  );
  const right = behindOf(window, [backs[0], moved]);
  assert.deepEqual(right.proved && right.answer, { letter: "B" });
  assert.deepEqual(refusedBehind(window, [...backs, near]), [
    "choices[5]: looks the same as choices[3]",
  ]);
  // Two piles have one key just when the kind says them alike, the order of its sentences aside.
  const sentences = (sheets: readonly Layer[]) =>
    describe(pile(...sheets))
      .split(/(?<=\.) /)
      .map((s) =>
        s
          .split(/, | and |(?<= lies on )/)
          .sort()
          .join("+"),
      )
      .sort()
      .join(" ");
  const piles = [window, near, ...backs, ...gallery.filter((g) => !g.sheets[0]!.label)].map(
    (g) => g.sheets as Layer[],
  );
  for (const a of piles)
    for (const b of piles)
      assert.equal(
        wordKey(a) === wordKey(b),
        sentences(a) === sentences(b),
        JSON.stringify([a, b]),
      );
});

test("seen-from-behind is refused for labels, one colour twice, and a pile that shows nothing new", () => {
  const labelled = pile(...window.sheets.map((s, i) => ({ ...s, label: "ABCD"[i]! })));
  assert.deepEqual(
    refusedBehind(labelled, backs),
    [0, 1, 2, 3].map((i) => `sheets[${i}].label: seen-from-behind reads a pile with no labels`),
  );
  assert.equal(refusedBehind(window, [backs[3], labelled]).length, 4);
  const circle = { ...sheet("pink", 14, 6, 6, 6), shape: "circle" } as Layer;
  assert.deepEqual(refusedBehind(pile(...window.sheets, circle), backs), [
    "sheets[4]: is pink as sheets[0] is; give each sheet its own colour",
  ]);
  assert.deepEqual(refusedBehind(window, [backs[3], pile(...window.sheets, circle)]), [
    "choices[1].sheets[4]: is pink as sheets[0] is; give each sheet its own colour",
  ]);
  // Two sheets that touch nowhere, one over the other: a mirror and a turned order change nothing.
  const apart = pile(sheet("red", 0, 0, 6, 4), sheet("blue", 0, 6, 6, 4));
  assert.deepEqual(refusedBehind(apart, backs), [
    "sheets: the pile looks the same from behind, so an unchanged one would be right",
  ]);
  // From behind the big sheet, put down first, lies on the small one and hides it.
  const covered = pile(sheet("red", 0, 0, 12, 8), sheet("blue", 8, 2, 3, 3));
  assert.deepEqual(refusedBehind(covered, backs), [
    "sheets: from behind, a sheet hides too much of another for a picture to show it; move them",
  ]);
  assert.deepEqual(refusedBehind(window, backs, { place: 1 }), [
    "givens.place: not a member of the givens of seen-from-behind",
  ]);
  assert.deepEqual(refusedBehind(window, backs, 3), ["givens: must be an object"]);
  assert.deepEqual(refusedBehind(undefined, backs), [
    "scene: seen-from-behind reads a scene of layers, the pile, and the task has none",
  ]);
  assert.deepEqual(refused(window, undefined, { ask: "seen-from-behind" }), [
    "choices: seen-from-behind answers by the letter of a picture option, and the task has none; give two or more",
  ]);
});
