import assert from "node:assert/strict";
import { test } from "node:test";
import type { OverlayScene } from "../src/kinds/overlay.ts";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { overlaySolver } from "../src/solve/overlay.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("overlay") as OverlayScene[];
const letters = (word: string) => [...word].map((letter) => ({ letter }));
const refused = (scene: unknown, question: unknown, givens?: unknown) => {
  try {
    prove("overlay", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
/** view is an option: a view drawn as one card, its first card holding the marks, its second none. */
const view = (marks: [number, number, string][]) => ({
  kind: "overlay",
  rows: 3,
  cols: 3,
  show: "together",
  cards: [{ marks: marks.map(([r, c, color]) => ({ at: [r, c], color })) }, { marks: [] }],
});
const together = (scene: OverlayScene, more: object = {}) => ({
  ...scene,
  ...more,
  show: "together",
});
const unmoved = (scene: OverlayScene) =>
  together(scene, { cards: scene.cards.map((c) => ({ marks: c.marks })) });

const laid = {
  kind: "overlay",
  rows: 3,
  cols: 3,
  show: "ask",
  cards: [
    {
      label: "1",
      marks: [
        { at: [1, 1], color: "red" },
        { at: [2, 2], color: "red" },
      ],
    },
    {
      label: "2",
      marks: [
        { at: [2, 2], color: "yellow" },
        { at: [3, 3], color: "yellow" },
      ],
    },
  ],
};
const laidChoices = [
  view([
    [1, 1, "red"],
    [2, 2, "yellow"],
    [3, 3, "yellow"],
  ]),
  view([
    [1, 1, "red"],
    [2, 2, "red"],
    [3, 3, "yellow"],
  ]),
  view([
    [1, 1, "red"],
    [2, 2, "red"],
  ]),
  view([
    [2, 2, "yellow"],
    [3, 3, "yellow"],
  ]),
  view([
    [1, 1, "red"],
    [2, 2, "yellow"],
    [3, 3, "red"],
  ]),
];

test("the topic's example proves its key under every order of the options", () => {
  const task = {
    solver: "overlay",
    scene: laid,
    question: { ask: "seen-together", choices: laidChoices },
    options: letters("ABCDE"),
    key: 0,
  };
  for (const turned of turns(task)) assert.deepEqual(checkTask(turned), []);
  assert.deepEqual(prove("overlay", laid, { ask: "seen-together", option: laidChoices[1] }), {
    proved: true,
    answer: { truth: false },
    reads: ["cards[0]", "cards[1]"],
  });
});

test("seen-together lays the gallery's cards in order, each flipped and turned as it says", () => {
  for (const n of [2, 5, 6]) {
    const scene = gallery[n]!;
    const proof = prove("overlay", scene, {
      ask: "seen-together",
      choices: [unmoved(scene), together(scene)],
    });
    assert.deepEqual(proof.proved && proof.answer, { letter: "B" }, `scene ${n}`);
    assert.deepEqual(proof.reads, overlaySolver.facts(scene));
  }
  // Shapes keep their way when a card is flipped: a triangle turned on a card flipped over.
  const shapes = gallery[9]!;
  const first = together(shapes, { cards: [shapes.cards[0], { marks: [] }] });
  const turned = prove("overlay", shapes, {
    ask: "seen-together",
    choices: [first, together(shapes)],
  });
  assert.deepEqual(turned.proved && turned.answer, { letter: "B" });
  // The upper card's colour is seen where two marks lie on each other.
  const swapped = together(laid as OverlayScene, { cards: [...laid.cards].reverse() });
  const proof = prove("overlay", laid, {
    ask: "seen-together",
    choices: [swapped, laidChoices[0]],
  });
  assert.deepEqual(proof.proved && proof.answer, { letter: "B" });
});

test("no option that is right has no answer, and two options alike are refused", () => {
  const none = prove("overlay", laid, { ask: "seen-together", choices: laidChoices.slice(1) });
  assert.deepEqual(!none.proved && none.why, "no option shows the cards seen together");
  // Black marks look the same whichever card lies on top.
  const black = gallery[0]!;
  assert.deepEqual(
    refused(black, {
      ask: "seen-together",
      choices: [together(black), together(black, { cards: [...black.cards].reverse() })],
    }),
    ["question.choices[1]: looks the same as question.choices[0]"],
  );
});

test("the statement never draws the view, and the options draw nothing else", () => {
  const ask = { ask: "seen-together", option: laidChoices[0] };
  assert.deepEqual(refused(gallery[10], ask), [
    'show: "together" draws the view, the answer; show "ask" or "cards"',
  ]);
  assert.deepEqual(refused(gallery[11], ask), [
    'show: "result" draws the view, the answer; show "ask" or "cards"',
  ]);
  const cards = prove("overlay", gallery[3], {
    ask: "seen-together",
    option: together(gallery[3]!),
  });
  assert.deepEqual(cards.proved && cards.answer, { truth: true });
  assert.deepEqual(refused(laid, { ask: "seen-together", option: laid }), [
    'question.option.show: an option shows "together"',
  ]);
  assert.deepEqual(prove("overlay", laid, ask, {}).proved, true);
});

test("a question of overlay takes no givens and no other member", () => {
  const ask = { ask: "seen-together", option: laidChoices[0] };
  assert.deepEqual(refused(laid, ask, { order: 1 }), [
    "givens.order: not a member of the givens of this solver, which takes none",
  ]);
  assert.deepEqual(refused(laid, { ...ask, cards: 2 }), [
    "question.cards: not a member of a question seen-together",
  ]);
  assert.deepEqual(overlaySolver.check(ask, undefined, undefined), []);
  assert.equal(overlaySolver.solve(undefined, ask as never, {}).proved, false);
});
