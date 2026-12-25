import assert from "node:assert/strict";
import { test } from "node:test";
import type { PlaneScene } from "../src/kinds/plane.ts";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { planeSolver } from "../src/solve/plane.ts";
import { unread } from "../src/solve/proof.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("plane") as PlaneScene[];
const numbers = (...ns: number[]) => ns.map((number) => ({ number }));
const refused = (scene: unknown, question: unknown, givens?: unknown) => {
  try {
    prove("plane", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail(`${JSON.stringify(question)} was not refused`);
};
const answer = (scene: unknown, question: unknown, givens?: unknown) => {
  const proof = prove("plane", scene, question, givens);
  return proof.proved ? proof.answer : proof;
};
type Mark = { label?: string; ticks?: number } | null;
const shape = (corners: number[][], sides: Mark[], more: object = {}) => ({
  corners,
  sides,
  ...more,
});
const plane = (...shapes: object[]) => ({ kind: "plane", shapes });
const rect = (w: number, h: number) => [
  [0, 0],
  [w, 0],
  [w, h],
  [0, h],
];

test("the topic's figures prove their keys under every order of the options", () => {
  const tasks = [
    { scene: gallery[11], question: { ask: "perimeter" }, options: numbers(30, 15, 24, 27, 36) },
    {
      scene: gallery[12],
      question: { ask: "side-length" },
      givens: { perimeter: 40 },
      options: numbers(6, 12, 26, 13, 54),
    },
    { scene: gallery[13], question: { ask: "perimeter" }, options: numbers(58, 29, 47, 36, 40) },
  ];
  for (const t of tasks)
    for (const turned of turns({ solver: "plane", ...t, key: 0 }))
      assert.deepEqual(checkTask(turned), []);
});

test("perimeter adds the sides, by labels, ticks or the totals across and up and down", () => {
  const triangle = plane(
    shape(
      [
        [0, 6],
        [4, 0],
        [8, 6],
      ],
      [{ label: "7 cm", ticks: 1 }, { ticks: 1 }, { label: "8 cm" }],
    ),
  );
  assert.deepEqual(answer(triangle, { ask: "perimeter" }), { number: 22 });
  const ell = plane(
    shape(
      [
        [0, 0],
        [6, 0],
        [6, 3],
        [3, 3],
        [3, 6],
        [0, 6],
      ],
      [{ label: "6 m" }, null, null, null, null, { label: "6 m" }],
    ),
  );
  assert.deepEqual(answer(ell, { ask: "perimeter" }), { number: 24 });
  const proof = prove("plane", gallery[11], { ask: "perimeter" });
  assert.deepEqual(unread(planeSolver.facts(gallery[11]!), proof.reads), []);
  const two = plane(
    shape(rect(4, 3), [{ label: "4 cm" }, { label: "3 cm" }, null, null], { label: "A" }),
    shape(
      [
        [6, 0],
        [9, 0],
        [9, 3],
        [6, 3],
      ],
      [null, null, null, null],
      { label: "B" },
    ),
  );
  const a = prove("plane", two, { ask: "perimeter", shape: "A" });
  assert.deepEqual(a.proved && a.answer, { number: 14 });
  assert.deepEqual(unread(planeSolver.facts(two as unknown as PlaneScene), a.reads), []);
  assert.deepEqual(answer(two, { ask: "perimeter", shape: 0 }), { number: 14 });
});

test('side-length finds the side "?" by its ticks, its pair, or the perimeter', () => {
  const ticked = plane(
    shape(
      [
        [0, 6],
        [4, 0],
        [8, 6],
      ],
      [{ label: "7 cm", ticks: 1 }, { label: "?", ticks: 1 }, { label: "8 cm" }],
    ),
  );
  assert.deepEqual(answer(ticked, { ask: "side-length" }), { number: 7 });
  const stair = plane(
    shape(
      [
        [0, 0],
        [3, 0],
        [3, 2],
        [6, 2],
        [6, 4],
        [0, 4],
      ],
      [{ label: "3 cm" }, null, { label: "?" }, null, { label: "6 cm" }, null],
    ),
  );
  assert.deepEqual(answer(stair, { ask: "side-length" }), { number: 3 });
  const triangle = plane(
    shape(
      [
        [0, 6],
        [4, 0],
        [8, 6],
      ],
      [{ label: "7 cm" }, { label: "?" }, { label: "8 cm" }],
    ),
  );
  assert.deepEqual(answer(triangle, { ask: "side-length" }, { perimeter: 22 }), { number: 7 });
  assert.deepEqual(answer(gallery[12], { ask: "side-length" }, { perimeter: 40 }), {
    number: 6,
  });
});

test("a figure the marks do not fix, or a question it does not fit, is refused", () => {
  const open = plane(shape(rect(6, 4), [{ label: "6 cm" }, null, null, null]));
  assert.deepEqual(refused(open, { ask: "perimeter" }), [
    "shapes[0].sides: the marks do not fix the length round the figure",
  ]);
  const asked = plane(shape(rect(6, 4), [{ label: "6 cm" }, { label: "?" }, null, null]));
  assert.deepEqual(refused(asked, { ask: "perimeter" }), [
    'shapes[0].sides[1].label: perimeter reads lengths, and this side is a "?"',
  ]);
  assert.deepEqual(refused(asked, { ask: "side-length" }), [
    "shapes[0].sides[1]: the marks do not fix its length",
  ]);
  assert.deepEqual(refused(asked, { ask: "side-length" }, { perimeter: 12 }), [
    "shapes[0].sides[1]: would be 0 long; a side is a whole number from 1",
  ]);
  assert.deepEqual(refused(open, { ask: "side-length" }), [
    'shapes[0].sides: side-length asks the one side labelled "?", and 0 are',
  ]);
  const triangle = plane(
    shape(
      [
        [0, 6],
        [4, 0],
        [8, 6],
      ],
      [{ label: "7 cm" }, { label: "?" }, null],
    ),
  );
  assert.deepEqual(refused(triangle, { ask: "side-length" }, { perimeter: 20 }), [
    "shapes[0].sides[1]: the marks and the perimeter do not fix its length",
  ]);
  const marked = plane(
    shape(rect(6, 4), [{ label: "6 cm" }, { label: "4 cm" }, null, null], {
      angles: [{ right: true }, null, null, null],
      letters: ["A", "B", "C", "D"],
    }),
  );
  assert.deepEqual(refused(marked, { ask: "perimeter" }), [
    "shapes[0].angles: perimeter reads the sides alone; leave the angle marks out",
    "shapes[0].letters: perimeter reads the sides alone; leave the letters out",
  ]);
  const units = plane(shape(rect(6, 4), [{ label: "6 m" }, { label: "400 cm" }, null, null]));
  assert.deepEqual(refused(units, { ask: "perimeter" }), [
    "shapes[0].sides: lengths in two units; give every side one",
  ]);
  const words = plane(shape(rect(6, 4), [{ label: "six" }, { label: "4 cm" }, null, null]));
  assert.deepEqual(refused(words, { ask: "perimeter" }), [
    'shapes[0].sides[0].label: says no length, as "9 cm" or "?"',
  ]);
  const two = plane(
    shape(rect(4, 3), [{ label: "4 cm" }, { label: "3 cm" }, null, null]),
    shape(
      [
        [6, 0],
        [9, 0],
        [9, 3],
        [6, 3],
      ],
      [null, null, null, null],
    ),
  );
  assert.deepEqual(refused(two, { ask: "perimeter" }), [
    "question.shape: the scene has 2 figures; name the one asked by its index or label",
  ]);
  assert.deepEqual(refused(two, { ask: "perimeter", shape: "C" }), [
    "question.shape: none of shapes is labelled C",
  ]);
  assert.deepEqual(refused(open, { ask: "perimeter" }, { perimeter: 20 }), [
    "givens.perimeter: not a member of the givens of perimeter",
  ]);
  assert.deepEqual(refused(asked, { ask: "side-length" }, 20), ["givens: must be an object"]);
  assert.deepEqual(refused(asked, { ask: "side-length" }, { perimeter: 0 }), [
    "givens.perimeter: must be from 1 to 10000",
  ]);
  assert.deepEqual(refused(undefined, { ask: "perimeter" }), [
    "scene: perimeter reads a scene of plane, the figure, and the task has none",
  ]);
  assert.deepEqual(refused(open, { ask: "area" }), [
    "question.ask: must be one of perimeter, side-length",
  ]);
  assert.equal(planeSolver.solve(undefined, { ask: "perimeter" }, undefined).proved, false);
});
