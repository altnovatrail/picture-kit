import assert from "node:assert/strict";
import { test } from "node:test";
import { type DiscsScene, ringAfter } from "../src/kinds/discs.ts";
import { SceneError } from "../src/render.ts";
import { discsSolver } from "../src/solve/discs.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { unread } from "../src/solve/proof.ts";
import { examples, pictures, turns } from "./uses.ts";

const gallery = examples("discs") as DiscsScene[];
const refused = (scene: unknown, question: unknown, givens?: unknown, offered?: object) => {
  try {
    prove("discs", scene, question, givens, offered);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const numbers = (...ns: number[]) => ns.map((number) => ({ number }));

/**
 * The question each scene of the gallery is drawn for, and its answer; a view
 * is a picture option.
 */
const asked: [number, unknown, unknown][] = [
  [0, { ask: "seen-after" }, { text: "3, 7 and 11" }],
  [1, { ask: "which-turn", of: { thing: "animal.bear" } }, { number: 3 }],
  [2, { ask: "shows-after", turns: 5 }, { text: "yellow" }],
  [3, { ask: "sum-after", turns: 2 }, { number: 11 }],
  [4, { ask: "which-turn", of: { number: 7 } }, { number: 9 }],
  [5, { ask: "seen-after" }, { text: "C, G, H and K" }],
  [6, { ask: "seen-after", turns: 2 }, { text: "3 and 5" }],
  [7, { ask: "sum-after", turns: 2 }, { number: 18 }],
  [8, { ask: "largest-sum" }, { number: 19 }],
  [9, { ask: "sum-after", turns: 3 }, { number: 14 }],
  [10, { ask: "turns-back" }, { number: 2 }],
  [11, { ask: "turns-back" }, { number: 6 }],
  [12, { ask: "largest-sum" }, { number: 17 }],
  [13, { ask: "which-turn", of: { thing: "fruit.cherries" } }, { number: 4 }],
  [14, { ask: "sum-after", turns: 7 }, { number: 27 }],
  [16, { ask: "which-turn", of: { text: "red" } }, { number: 3 }],
];

/**
 * viewsOf are the views of a ring's cards after each of the turns, as picture
 * options draw them.
 */
function viewsOf(scene: DiscsScene, ks: readonly number[]): DiscsScene[] {
  return ks.map((k) => ({
    kind: "discs",
    ring: scene.ring!,
    cards: scene.cards.map((c) => ({
      windows: ringAfter(scene, c, k),
      ...(c.color === undefined ? {} : { color: c.color }),
    })),
    show: "view",
  }));
}

test("every scene of the gallery proves the answer of its question, reading every fact", () => {
  assert.equal(asked.length + 1, gallery.length);
  for (const [i, question, value] of asked) {
    const proof = prove("discs", gallery[i], question);
    assert.deepEqual(proof.proved && proof.answer, value, `scene ${i}`);
    assert.deepEqual(unread(discsSolver.facts(gallery[i]!), proof.reads), [], `scene ${i}`);
  }
  // The view of the gallery is what the two cards of scene 11 show after one turn.
  const options = viewsOf(gallery[11]!, [0, 1, 2, 3, 4]);
  assert.deepEqual(options[1], gallery[15]);
  const proof = prove("discs", gallery[11], { ask: "which-view" }, undefined, pictures(options));
  assert.deepEqual(proof.proved && proof.answer, { letter: "B" });
});

test("full tasks of five options prove their keys under every order of the options", () => {
  const tasks = [
    {
      scene: gallery[0],
      question: { ask: "seen-after" },
      options: ["3, 7 and 11", "12, 4 and 8", "2, 6 and 10", "4, 8 and 12", "1, 5 and 9"].map(
        (text) => ({ text }),
      ),
      key: 0,
    },
    {
      scene: gallery[3],
      question: { ask: "sum-after", turns: 2 },
      options: numbers(9, 10, 11, 12, 13),
      key: 2,
    },
    {
      scene: gallery[13],
      question: { ask: "which-turn", of: { thing: "fruit.cherries" } },
      options: [...numbers(2, 3, 4, 5), { text: "never" }],
      key: 2,
    },
    {
      scene: gallery[10],
      question: { ask: "turns-back" },
      options: numbers(1, 2, 4, 8, 16),
      key: 1,
    },
    {
      scene: gallery[11],
      question: { ask: "which-view", turns: 1 },
      ...pictures(viewsOf(gallery[11]!, [0, 1, 2, 3, 4])),
      key: 1,
    },
    {
      scene: gallery[2],
      question: { ask: "shows-after", turns: 5 },
      options: ["red", "yellow", "green", "blue", "orange"].map((text) => ({ text })),
      key: 1,
    },
  ];
  for (const task of tasks)
    for (const turned of turns({ solver: "discs", ...task }))
      assert.deepEqual(checkTask(turned), [], JSON.stringify(task.question));
});

test("turns, slides and what they show", () => {
  const ring: DiscsScene = {
    kind: "discs",
    ring: ["1", "2", "fruit.apple", { fill: "red" }, { text: "5", fill: "blue" }, "F"],
    cards: [{ windows: [1], turn: { steps: 1, way: "clockwise" } }],
  };
  const at = (k: number) => {
    const proof = prove("discs", ring, { ask: "shows-after", turns: k });
    return proof.proved ? proof.answer : proof;
  };
  assert.deepEqual(at(0), { number: 1 });
  assert.deepEqual(at(2), { thing: "fruit.apple" });
  assert.deepEqual(at(3), { text: "red" });
  assert.deepEqual(at(4), { number: 5 });
  assert.deepEqual(at(5), { text: "F" });
  assert.deepEqual(at(7), { number: 2 });
  const blue = prove("discs", ring, { ask: "which-turn", of: { text: "blue" } });
  assert.deepEqual(blue.proved && blue.answer, { number: 4 });
  // Two cards whose windows never meet show nothing.
  const apart: DiscsScene = {
    kind: "discs",
    ring: ["1", "2", "3", "4"],
    cards: [
      { windows: [1, 3], color: "red" },
      { windows: [2], color: "green", turn: { steps: 2, way: "clockwise" } },
    ],
  };
  const none = prove("discs", apart, { ask: "shows-after" });
  assert.deepEqual(none, {
    proved: false,
    candidates: [],
    why: "no place shows after 1 turns",
    reads: ["ring", "cards"],
  });
  const nothing = prove("discs", apart, { ask: "seen-after" });
  assert.ok(!nothing.proved);
  const sum = prove("discs", apart, { ask: "sum-after", turns: 2 });
  assert.deepEqual(sum.proved && sum.answer, { number: 0 });
  // A board whose card slides left until it falls off.
  const board: DiscsScene = {
    kind: "discs",
    grid: [["4", "1", "7", "2"]],
    cards: [{ size: [1, 1], at: [1, 4], windows: [[1, 1]], slide: { right: -1 } }],
  };
  const most = prove("discs", board, { ask: "largest-sum" });
  assert.deepEqual(most.proved && most.answer, { number: 7 });
  const four = prove("discs", board, { ask: "which-turn", of: { number: 4 } });
  assert.deepEqual(four.proved && four.answer, { number: 3 });
  const two = prove("discs", board, { ask: "which-turn", of: { number: 2 } });
  assert.deepEqual(two.proved && two.answer, { text: "never" });
});

test("questions the scene cannot answer are refused with their paths", () => {
  const still: DiscsScene = { kind: "discs", ring: ["1", "2", "3"], cards: [{ windows: [1, 2] }] };
  const things: DiscsScene = {
    kind: "discs",
    ring: ["fruit.apple", "2", "3"],
    cards: [{ windows: [1], turn: { steps: 1, way: "clockwise" } }],
  };
  const cases: [unknown, unknown, string, unknown?, object?][] = [
    [
      gallery[0],
      { ask: "spin" },
      "question.ask: must be one of shows-after, seen-after, sum-after, which-turn, turns-back, largest-sum, which-view",
    ],
    [
      undefined,
      { ask: "sum-after" },
      "scene: sum-after reads a scene of discs, the face and its cards, and the task has none",
    ],
    [gallery[0], { ask: "sum-after" }, "givens: must be an object", 3],
    [gallery[0], { ask: "sum-after", by: 2 }, "question.by: not a member of a question sum-after"],
    [
      gallery[15],
      { ask: "sum-after" },
      'show: a view is a picture option; ask of a scene shown "apart" or "laid"',
    ],
    [
      gallery[0],
      { ask: "sum-after", turns: 0 },
      "question.turns: the picture shows what the windows show as the card lies; ask after a turn or more",
    ],
    [gallery[0], { ask: "sum-after", turns: -1 }, "question.turns: must be from 0 to 1000"],
    [still, { ask: "sum-after" }, "cards: no card turns or slides; give a turn or a slide"],
    [still, { ask: "turns-back" }, "cards: no card turns or slides; give a turn or a slide"],
    [
      gallery[0],
      { ask: "shows-after" },
      "question.ask: shows-after reads one place, and 3 places show after 1 turns; ask seen-after or sum-after",
    ],
    [
      things,
      { ask: "sum-after", turns: 3 },
      "question.ask: adds the numbers seen, and after 3 turns a window shows an apple",
    ],
    [
      things,
      { ask: "largest-sum" },
      "question.ask: adds the numbers seen, and after 0 turns a window shows an apple",
    ],
    [
      gallery[3],
      { ask: "sum-after", turns: 3 },
      "question.turns: after 3 slides window 2 of the card has left the board",
    ],
    [
      gallery[3],
      { ask: "turns-back" },
      "question.ask: a card slid along a board never comes back; ask of a ring",
    ],
    [
      gallery[1],
      { ask: "which-turn", of: { thing: "animal.cow" } },
      "question.of: no place of the face shows it",
    ],
    [
      gallery[1],
      { ask: "which-turn", of: { letter: "A" } },
      'question.of: a place shows a number, a text or a thing, as {"number": 7}',
    ],
    [
      gallery[1],
      { ask: "which-turn", of: 7 },
      'question.of: must be one of {"number"}, {"thing"}, {"text"}, {"letter"}, {"truth"}, {"undecided": true}',
    ],
    [
      gallery[1],
      { ask: "which-turn", of: { thing: "fruit.plum" } },
      'question.of.thing: "fruit.plum" is not an object of the list',
    ],
    [
      gallery[11],
      { ask: "which-view" },
      "choices: which-view answers by the letter of a picture option, and the task has none; give two or more",
    ],
    [
      gallery[11],
      { ask: "which-view" },
      "choices[1]: must be a scene of discs",
      undefined,
      pictures([gallery[15], examples("round")[0]]),
    ],
    [
      gallery[11],
      { ask: "which-view" },
      'choices[0].show: a picture option shows "view"',
      undefined,
      pictures([gallery[0], gallery[15]]),
    ],
    [
      gallery[11],
      { ask: "which-view" },
      "choices[1]: looks the same as choices[0]",
      undefined,
      pictures([gallery[15], gallery[15]]),
    ],
  ];
  for (const [scene, question, problem, givens, offered] of cases) {
    const problems = refused(scene, question, givens, offered);
    assert.ok(problems.includes(problem), `${problem}\n${problems.join("\n")}`);
  }
  // With no picture option that shows it, the view has no answer.
  const options = viewsOf(gallery[11]!, [0, 2]);
  const proof = prove("discs", gallery[11], { ask: "which-view" }, undefined, pictures(options));
  assert.ok(!proof.proved && proof.candidates.length === 0);
  assert.deepEqual(discsSolver.solve(undefined, { ask: "turns-back" }, {}), {
    proved: false,
    candidates: [],
    why: "the solver reads a scene, and there is none",
    reads: [],
  });
});
