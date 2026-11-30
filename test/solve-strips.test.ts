import assert from "node:assert/strict";
import { test } from "node:test";
import type { StripsScene } from "../src/kinds/strips.ts";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { unread } from "../src/solve/proof.ts";
import { stripsSolver } from "../src/solve/strips.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("strips") as StripsScene[];
const answer = (scene: unknown, question: unknown) => {
  const proof = prove("strips", scene, question);
  return proof.proved ? proof.answer : proof;
};
const refused = (scene: unknown, question: unknown, givens?: unknown) => {
  try {
    prove("strips", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const numbers = (...ns: number[]) => ns.map((number) => ({ number }));
const texts = (...ts: string[]) => ts.map((text) => ({ text }));

/** The question each scene of the gallery is drawn for, and its answer. */
const asked: [number, unknown, unknown][] = [
  [0, { ask: "top" }, { number: 7 }],
  [1, { ask: "order" }, { text: "1, 8, 5, 4, 3, 6, 7, 2" }],
  [2, { ask: "bottom" }, { number: 16 }],
  [3, { ask: "place-of", cell: 7 }, { number: 4 }],
  [4, { ask: "order" }, { text: "H, E, D, A, B, C, F, G" }],
  [5, { ask: "pieces" }, { number: 4 }],
  [6, { ask: "pieces" }, { number: 7 }],
  [7, { ask: "under", cell: 4 }, { number: 1 }],
  [8, { ask: "holed" }, { text: "2, 3, 6, 7, 10, 11" }],
  [9, { ask: "at", place: 3, column: 0 }, { number: 6 }],
  [10, { ask: "holes" }, { number: 6 }],
  [11, { ask: "top" }, { number: 2 }],
  [12, { ask: "pieces" }, { number: 9 }],
  [13, { ask: "under", cell: "Tu" }, { text: "We" }],
];

test("every scene of the gallery proves the answer of its question, reading every fact", () => {
  assert.equal(asked.length, gallery.length);
  for (const [i, question, value] of asked) {
    const proof = prove("strips", gallery[i], question);
    assert.deepEqual(proof.proved && proof.answer, value, `scene ${i}`);
    assert.deepEqual(unread(stripsSolver.facts(gallery[i]!), proof.reads), [], `scene ${i}`);
  }
});

test("the facts are the cells, each fold, the holes and the cuts", () => {
  assert.deepEqual(stripsSolver.facts(gallery[0]!), ["cells", "folds[0]", "folds[1]", "folds[2]"]);
  assert.deepEqual(stripsSolver.facts(gallery[5]!), ["cells", "folds[0]", "cuts"]);
  assert.deepEqual(stripsSolver.facts(gallery[8]!), ["cells", "folds[0]", "folds[1]", "holes"]);
  // A question of the order reads no holes: a task that punches them asks of them.
  const proof = prove("strips", gallery[8], { ask: "order", column: 1 });
  assert.deepEqual(unread(stripsSolver.facts(gallery[8]!), proof.reads), ["holes"]);
});

test("full tasks of five options prove their keys under every order of the options", () => {
  const tasks = [
    { scene: gallery[0], question: { ask: "top" }, options: numbers(1, 4, 5, 7, 8), key: 3 },
    { scene: gallery[12], question: { ask: "pieces" }, options: numbers(2, 4, 8, 9, 16), key: 3 },
    {
      scene: gallery[4],
      question: { ask: "order" },
      options: texts(
        "H, E, D, A, B, C, F, G",
        "A, B, C, D, E, F, G, H",
        "A, D, E, H, G, F, C, B",
        "H, G, F, E, D, C, B, A",
        "D, A, B, C, F, G, H, E",
      ),
      key: 0,
    },
    {
      scene: gallery[13],
      question: { ask: "under", cell: "Tu" },
      options: texts("Mo", "We", "Th", "Fr", "Sa"),
      key: 1,
    },
    {
      scene: gallery[3],
      question: { ask: "place-of", cell: 7 },
      options: numbers(1, 2, 3, 4, 5),
      key: 3,
    },
  ];
  for (const task of tasks)
    for (const turned of turns({ solver: "strips", ...task }))
      assert.deepEqual(checkTask(turned), [], JSON.stringify(task.question));
});

test("tops, bottoms, places, cells under others, pieces and holes of other questions", () => {
  assert.deepEqual(answer(gallery[0], { ask: "order" }), { text: "7, 2, 3, 6, 5, 4, 1, 8" });
  assert.deepEqual(answer(gallery[0], { ask: "at", place: 1 }), { number: 7 });
  assert.deepEqual(answer(gallery[0], { ask: "bottom" }), { number: 8 });
  assert.deepEqual(answer(gallery[2], { ask: "top" }), { number: 15 });
  assert.deepEqual(answer(gallery[3], { ask: "order", column: 0 }), { text: "5, 2, 10, 9, 1, 6" });
  assert.deepEqual(answer(gallery[3], { ask: "top", column: 1 }), { number: 4 });
  assert.deepEqual(answer(gallery[4], { ask: "place-of", cell: "A" }), { number: 4 });
  assert.deepEqual(answer(gallery[7], { ask: "place-of", cell: "4" }), { number: 2 });
  assert.deepEqual(answer(gallery[9], { ask: "bottom", column: 1 }), { number: 16 });
  assert.deepEqual(answer(gallery[10], { ask: "holed" }), { text: "1, 3, 4, 6, 7, 9" });
  assert.deepEqual(answer(gallery[13], { ask: "top" }), { text: "Fr" });
  const bottom = prove("strips", gallery[7], { ask: "under", cell: 1 });
  assert.ok(!bottom.proved);
  assert.equal(bottom.why, "1 lies at the bottom of its stack");
  assert.deepEqual(bottom.candidates, []);
});

test("a question is refused when the scene cannot answer it", () => {
  const cases: [unknown, unknown, string, unknown?][] = [
    [gallery[0], "top", 'question: must be an object with ask, as {"ask": "top"}'],
    [
      gallery[0],
      { ask: "middle" },
      "question.ask: must be one of top, bottom, at, place-of, under, order, pieces, holes, holed",
    ],
    [gallery[0], { ask: "top", cell: 3 }, "question.cell: not a member of a question top"],
    [
      gallery[3],
      { ask: "top" },
      "question.column: the folded strip is 2 cells long; name a place, from 0 at the left",
    ],
    [gallery[3], { ask: "top", column: 2 }, "question.column: must be from 0 to 1"],
    [gallery[3], { ask: "top", column: "left" }, "question.column: must be a whole number"],
    [gallery[0], { ask: "at", place: 9 }, "question.place: must be from 1 to 8"],
    [
      gallery[9],
      { ask: "at", place: 1, column: 0 },
      "question.place: the picture shows the cell on top; set ask to hide it, or ask another place",
    ],
    [
      gallery[9],
      { ask: "top", column: 0 },
      "question.ask: the picture shows the cell on top; set ask to hide it",
    ],
    [
      gallery[0],
      { ask: "under", cell: 9 },
      "question.cell: must be one of the numbers 1 to 8 on the strip",
    ],
    [
      gallery[4],
      { ask: "place-of", cell: "Z" },
      "question.cell: must be one of the labels on the strip: A, B, C, D, E, F, G, H",
    ],
    [
      gallery[4],
      { ask: "place-of", cell: 1 },
      "question.cell: must be one of the labels on the strip: A, B, C, D, E, F, G, H",
    ],
    [
      gallery[0],
      { ask: "pieces" },
      "question.ask: pieces reads the cuts of the folded strip, and it has none",
    ],
    [
      gallery[5],
      { ask: "holed" },
      "question.ask: holed reads the holes in the folded strip, and it has none",
    ],
    [
      gallery[0],
      { ask: "top" },
      "givens.column: not a member of the givens of this solver, which takes none",
      { column: 0 },
    ],
    [undefined, { ask: "top" }, "scene: top reads a folded strip, and the task has none"],
  ];
  for (const [scene, question, problem, givens] of cases)
    assert.ok(
      refused(scene, question, givens).includes(problem),
      `${problem}\n${refused(scene, question, givens).join("\n")}`,
    );
  assert.equal(stripsSolver.solve(undefined, { ask: "top" }, {}).proved, false);
});
