import assert from "node:assert/strict";
import { test } from "node:test";
import type { FigureScene } from "../src/kinds/figure.ts";
import { SceneError } from "../src/render.ts";
import { figureSolver } from "../src/solve/figure.ts";
import { checkTask, prove, turned } from "../src/solve/index.ts";
import { examples, pictures, turns } from "./uses.ts";

const gallery = examples("figure") as FigureScene[];
const refused = (scene: unknown, question: unknown, choices?: unknown[], givens?: unknown) => {
  try {
    prove("figure", scene, question, givens, choices && pictures(choices));
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
/** after is an option: the scene's card after a change of its own, or unchanged. */
const after = (scene: FigureScene, how: object = {}) => ({
  kind: "figure",
  card: scene.card,
  ...how,
  show: "result",
});
const dotted = (colors: string[], cut: string, at: string, dot: string) => ({
  kind: "figure",
  card: { shape: "square", cut, colors, marks: [{ at, dot }] },
  show: "result",
});

const mirror = {
  kind: "figure",
  card: {
    shape: "square",
    cut: "vertical",
    colors: ["red", "white"],
    marks: [{ at: "top-right", dot: "blue" }],
  },
  flip: "horizontal",
  show: "ask",
};
const mirrorChoices = [
  dotted(["red", "white"], "vertical", "top-right", "blue"),
  dotted(["white", "red"], "vertical", "top-left", "blue"),
  dotted(["white", "red"], "vertical", "top-right", "blue"),
  dotted(["white", "red"], "vertical", "bottom-left", "blue"),
  dotted(["red", "white"], "vertical", "bottom-right", "blue"),
];

test("the topic's examples prove their keys under every order of the options", () => {
  const quarter = {
    kind: "figure",
    card: {
      shape: "square",
      cut: "horizontal",
      colors: ["blue", "white"],
      marks: [{ at: "bottom-left", dot: "red" }],
    },
    turn: 90,
    show: "ask",
  };
  const tasks = [
    { scene: mirror, question: { ask: "mirror-image" }, choices: mirrorChoices, key: 1 },
    {
      scene: quarter,
      question: { ask: "turned" },
      choices: [
        dotted(["white", "blue"], "vertical", "top-left", "red"),
        dotted(["blue", "white"], "vertical", "bottom-right", "red"),
        dotted(["white", "blue"], "horizontal", "top-right", "red"),
        dotted(["blue", "white"], "horizontal", "bottom-right", "red"),
        dotted(["white", "blue"], "vertical", "bottom-left", "red"),
      ],
      key: 0,
    },
  ];
  for (const task of tasks)
    for (const turned of turns({ solver: "figure", ...task, ...pictures(task.choices) }))
      assert.deepEqual(checkTask(turned), []);
});

test("a turn of the options letters the picture options anew, and the key keeps its card", () => {
  const task = {
    solver: "figure",
    scene: mirror,
    question: { ask: "mirror-image" },
    ...pictures(mirrorChoices),
    key: 1,
  };
  const t = turned(task, 1);
  assert.deepEqual(t.choices, [...mirrorChoices.slice(1), mirrorChoices[0]]);
  assert.equal(t.key, 0);
  const proof = prove("figure", mirror, { ask: "mirror-image" }, undefined, t);
  assert.deepEqual(proof.proved && proof.answer, { letter: "A" });
});

test("turned picks the gallery's cards after their turn, every part moved together", () => {
  const cross = gallery[0]!; // quarters red, white, blue, white; a quarter turn clockwise
  const choices = [
    after(cross),
    after(cross, { turn: 180 }),
    after(cross, { turn: 90 }),
    after(cross, { turn: 270 }),
  ];
  assert.deepEqual(prove("figure", cross, { ask: "turned" }, undefined, pictures(choices)), {
    proved: true,
    answer: { letter: "C" },
    reads: ["card", "turn"],
  });
  const arrows = gallery[19]!; // an arrow at the top left, a dot at the bottom right; a half turn
  const halfChecked = {
    kind: "figure",
    card: {
      shape: "square",
      colors: ["white"],
      marks: [
        { at: "bottom-right", arrow: "orange" },
        { at: "top-left", dot: "orange" },
      ],
    },
    show: "result",
  };
  const proof = prove(
    "figure",
    arrows,
    { ask: "turned" },
    undefined,
    pictures([
      halfChecked,
      after(arrows),
      after(arrows, { turn: 180 }),
      after(arrows, { turn: 90 }),
    ]),
  );
  assert.deepEqual(proof.proved && proof.answer, { letter: "C" });
  const grid = gallery[6]!; // a grid of nine turned back a quarter turn
  const back = prove(
    "figure",
    grid,
    { ask: "turned" },
    undefined,
    pictures([after(grid, { turn: 90 }), after(grid, { turn: 270 }), after(grid)]),
  );
  assert.deepEqual(back.proved && back.answer, { letter: "B" });
  const switched = gallery[8]!; // stripes turned a quarter turn, red and blue switched
  const both = prove(
    "figure",
    switched,
    { ask: "turned" },
    undefined,
    pictures([
      after(switched, { turn: 90 }),
      after(switched, { turn: 90, swap: [["red", "blue"]] }),
    ]),
  );
  assert.deepEqual(both, {
    proved: true,
    answer: { letter: "B" },
    reads: ["card", "turn", "swap"],
  });
});

test("no option that is right has no answer, so no option matches", () => {
  const task = {
    solver: "figure",
    scene: mirror,
    question: { ask: "mirror-image" },
    ...pictures([mirrorChoices[0], mirrorChoices[2]]),
    key: 0,
  };
  assert.deepEqual(checkTask(task), [
    "options: none matches; the solver proves no answer, no picture option shows the card in the mirror",
  ]);
});

test("a card that looks the same after its change, or two options alike, are refused", () => {
  // A letter mirrored is taken to look the same: children write letters both ways round.
  const plain = { kind: "figure", card: { shape: "circle", colors: ["yellow"] }, show: "result" };
  const letter = gallery[4]!;
  assert.deepEqual(refused(letter, { ask: "mirror-image" }, [after(letter), plain]), [
    "card: looks the same after its change, so the card unchanged would be right as well",
  ]);
  const halves = gallery[16]!; // a card cut down the middle, red and white, in a mirror
  assert.deepEqual(
    refused(halves, { ask: "mirror-image" }, [
      after(halves),
      after(halves, { flip: "horizontal" }),
      after(halves, { flip: "vertical" }),
      after(halves, { turn: 180 }),
    ]),
    ["choices[2]: looks the same as choices[0]", "choices[3]: looks the same as choices[1]"],
  );
  const dot = {
    kind: "figure",
    card: { shape: "circle", colors: ["yellow"], marks: [{ at: "centre", dot: "red" }] },
    turn: 90,
    show: "ask",
  };
  assert.deepEqual(refused(dot, { ask: "turned" }, [after(dot as FigureScene), plain]), [
    "card: looks the same after its change, so the card unchanged would be right as well",
  ]);
});

test("the statement's change is the one the question names, and its picture asks", () => {
  const ask = (question: object) => [question, mirrorChoices] as const;
  assert.deepEqual(refused(gallery[0], ...ask({ ask: "mirror-image" })), [
    "flip: mirror-image asks of a card flipped over; give the scene a flip",
    "turn: mirror-image asks of a mirror alone; a turn and a mirror at once is two",
  ]);
  assert.deepEqual(refused(gallery[16], ...ask({ ask: "turned" })), [
    "turn: turned asks of a card turned; give the scene a turn",
    "flip: turned asks of a turn alone; a turn and a mirror at once is two",
  ]);
  assert.deepEqual(refused(gallery[11], ...ask({ ask: "mirror-image" })), [
    "turn: mirror-image asks of a mirror alone; a turn and a mirror at once is two",
  ]);
  assert.deepEqual(refused(gallery[1], ...ask({ ask: "mirror-image" })), [
    'show: the statement\'s picture asks, show "ask", and draws no answer',
  ]);
});

test("the options are figure scenes that show their card, two or more of them", () => {
  const ask = { ask: "mirror-image" };
  assert.deepEqual(refused(mirror, ask), [
    "choices: mirror-image answers by the letter of a picture option, and the task has none; give two or more",
  ]);
  const clock = examples("clock")[0];
  assert.deepEqual(refused(mirror, ask, [mirrorChoices[1], clock, mirror]), [
    "choices[1]: must be a scene of figure",
    'choices[2].show: a picture option shows "result"',
  ]);
  assert.deepEqual(refused(mirror, ask, [mirrorChoices[1], { ...mirror, card: 3 }]), [
    "choices[1].card: must be a card with a shape and colours",
  ]);
  assert.deepEqual(refused(mirror, ask, [mirrorChoices[1]]), ["choices: must hold at least 2"]);
  assert.deepEqual(refused(mirror, ask, mirrorChoices, { flip: "horizontal" }), [
    "givens.flip: not a member of the givens of this solver, which takes none",
  ]);
  assert.deepEqual(refused(mirror, { ask: "rotated" }), [
    "question.ask: must be one of mirror-image, turned",
  ]);
  assert.deepEqual(refused(undefined, ask, mirrorChoices), [
    "scene: mirror-image reads a scene of figure, the card, and the task has none",
  ]);
  assert.equal(figureSolver.solve(undefined, { ask: "turned" }, {}).proved, false);
});
