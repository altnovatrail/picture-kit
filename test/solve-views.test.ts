import assert from "node:assert/strict";
import { test } from "node:test";
import type { ViewsScene } from "../src/kinds/views.ts";
import type { View } from "../src/kinds/views-parts.ts";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { unread } from "../src/solve/proof.ts";
import { type ViewsQuestion, viewsSolver } from "../src/solve/views.ts";
import { examples, pictures, turns } from "./uses.ts";

const gallery = examples("views") as ViewsScene[];
/** one is a picture option: one view, of no side named. */
const one = (shows: View) => ({ kind: "views", views: [{ shows }] });
const answer = (scene: unknown, question: unknown, choices?: unknown[]) => {
  const proof = prove("views", scene, question, undefined, choices && pictures(choices));
  return proof.proved ? proof.answer : proof;
};
const refused = (scene: unknown, question: unknown, choices?: unknown[], givens?: unknown) => {
  try {
    prove("views", scene, question, givens, choices && pictures(choices));
  } catch (error) {
    assert.ok(error instanceof SceneError, String(error));
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const numbers = (...ns: number[]) => ns.map((number) => ({ number }));

const tops = [
  [
    [1, 1, 1],
    [1, 1, 0],
    [1, 1, 1],
  ],
  [
    [1, 1, 1],
    [1, 1, 1],
    [1, 1, 0],
  ],
  [
    [1, 1, 0],
    [1, 1, 1],
    [1, 1, 1],
  ],
  [
    [1, 1, 1],
    [0, 1, 1],
    [1, 1, 1],
  ],
].map((v) => one(v));
const fronts = [
  [2, 2, 3, 3],
  [2, 2, 3, 1],
  [0, 1, 3, 0],
  [3, 3, 2, 2],
  [3, 2, 3, 3],
].map((v) => one(v));
const lefts = [
  [3, 2, 1],
  [1, 2, 3],
  [3, 2, 2],
  [2, 1, 1],
].map((v) => one(v));

/** The question each scene of the gallery is drawn for, its picture options, and its answer. */
const asked: [number, ViewsQuestion, unknown[] | undefined, unknown][] = [
  [0, { ask: "which-view" }, tops, { letter: "A" }],
  [1, { ask: "which-view" }, fronts, { letter: "A" }],
  [2, { ask: "most-cubes" }, undefined, { number: 14 }],
  [3, { ask: "fewest-cubes" }, undefined, { number: 8 }],
  [4, { ask: "fewest-cubes" }, undefined, { number: 11 }],
  [5, { ask: "stack", at: [1, 1] }, undefined, { number: 3 }],
  [6, { ask: "side", view: "2" }, undefined, { text: "right" }],
  [7, { ask: "spare" }, undefined, { number: 7 }],
  [8, { ask: "water" }, undefined, { number: 6 }],
  [9, { ask: "lakes" }, undefined, { number: 2 }],
  [10, { ask: "how-many-cubes" }, undefined, { number: 13 }],
  [11, { ask: "which-view" }, lefts, { letter: "A" }],
];

test("every scene of the gallery proves the answer of its question, reading every fact", () => {
  assert.equal(asked.length, gallery.length);
  for (const [i, question, choices, value] of asked) {
    const proof = prove("views", gallery[i], question, undefined, choices && pictures(choices));
    assert.deepEqual(proof.proved && proof.answer, value, `scene ${i}`);
    assert.deepEqual(unread(viewsSolver.facts(gallery[i]!), proof.reads), [], `scene ${i}`);
  }
});

test("the other asks answer the same pictures", () => {
  assert.deepEqual(answer(gallery[2], { ask: "fewest-cubes" }), { number: 6 });
  assert.deepEqual(answer(gallery[3], { ask: "most-cubes" }), { number: 19 });
  assert.deepEqual(answer(gallery[4], { ask: "most-cubes" }), { number: 15 });
  assert.deepEqual(answer(gallery[5], { ask: "most-cubes" }), { number: 16 });
  assert.deepEqual(answer(gallery[5], { ask: "fewest-cubes" }), { number: 14 });
  assert.deepEqual(answer(gallery[10], { ask: "stack", at: [0, 0] }), { number: 3 });
  assert.deepEqual(answer(gallery[10], { ask: "stack", at: [1, 1] }), { number: 1 });
  assert.deepEqual(answer(gallery[6], { ask: "side", view: "1" }), { text: "top" });
  assert.deepEqual(answer(gallery[6], { ask: "side", view: 2 }), { text: "front" });
  assert.deepEqual(answer(gallery[8], { ask: "lakes" }), { number: 3 });
  assert.deepEqual(answer(gallery[9], { ask: "water" }), { number: 9 });
  // The views leave the other stack marked "?" open: 0, 1 or 2 cubes.
  const open = answer(gallery[5], { ask: "stack", at: [0, 1] }) as { candidates: unknown };
  assert.deepEqual(open.candidates, numbers(0, 1, 2));
  const total = answer(gallery[5], { ask: "how-many-cubes" }) as { candidates: unknown };
  assert.deepEqual(total.candidates, numbers(14, 15, 16));
  // The view from above and one from the front bound every stack it shows.
  const above: ViewsScene = {
    kind: "views",
    views: [
      { from: "top", shows: [[1, 1]] },
      { from: "front", shows: [2, 1] },
      { from: "back", shows: [1, 2] },
    ],
  };
  assert.deepEqual(answer(above, { ask: "most-cubes" }), { number: 3 });
  assert.deepEqual(answer(above, { ask: "fewest-cubes" }), { number: 3 });
  // One stack marked "?" needs no place named.
  const single: ViewsScene = {
    kind: "views",
    heights: [[2, "?", 1]],
    plan: true,
    views: [{ from: "front", shows: [2, 3, 1] }],
  };
  assert.deepEqual(answer(single, { ask: "stack" }), { number: 3 });
  // A view the same from two sides cannot tell which it is from.
  const even: ViewsScene = {
    kind: "views",
    heights: [
      [1, 2, 1],
      [1, 1, 1],
    ],
    views: [{ shows: [1, 2, 1] }],
  };
  const sides = answer(even, { ask: "side", view: 0 }) as { candidates: unknown };
  assert.deepEqual(sides.candidates, [{ text: "front" }, { text: "back" }]);
  // No picture option of the view asked has no answer.
  const none = answer(gallery[11], { ask: "which-view" }, [lefts[1], lefts[2]]) as {
    candidates: unknown;
    why: string;
  };
  assert.deepEqual(none.candidates, []);
  assert.equal(none.why, "no picture option shows the view from the left");
});

test("full tasks of five options prove their keys under every order of the options", () => {
  const tasks: [number, ViewsQuestion, { number: number }[], number][] = [
    [2, { ask: "most-cubes" }, numbers(6, 9, 12, 14, 18), 3],
    [3, { ask: "fewest-cubes" }, numbers(6, 7, 8, 9, 14), 2],
    [4, { ask: "fewest-cubes" }, numbers(7, 9, 11, 13, 15), 2],
    [7, { ask: "spare" }, numbers(3, 5, 6, 7, 8), 3],
    [8, { ask: "water" }, numbers(3, 5, 6, 7, 9), 2],
    [9, { ask: "lakes" }, numbers(1, 2, 3, 4, 5), 1],
    [10, { ask: "how-many-cubes" }, numbers(11, 12, 13, 14, 15), 2],
  ];
  for (const [i, question, options, key] of tasks) {
    const task = { solver: "views", scene: gallery[i], question, options, key };
    for (const turned of turns(task))
      assert.deepEqual(checkTask(turned), [], `scene ${i}: ${JSON.stringify(turned.options)}`);
  }
  const fronted = {
    solver: "views",
    scene: gallery[1],
    question: { ask: "which-view" },
    ...pictures(fronts),
    key: 0,
  };
  for (const turned of turns(fronted)) assert.deepEqual(checkTask(turned), []);
  const stamps = ["front", "back", "left", "right", "top"].map((text) => ({ text }));
  const side = {
    solver: "views",
    scene: gallery[6],
    question: { ask: "side", view: "2" },
    options: stamps,
    key: 3,
  };
  for (const turned of turns(side)) assert.deepEqual(checkTask(turned), []);
  // A view the question does not need is a fact the task does not need.
  assert.deepEqual(
    checkTask({
      solver: "views",
      scene: { ...gallery[8]!, views: [{ from: "front" }] },
      question: { ask: "water" },
      options: numbers(5, 6, 7),
      key: 1,
    }),
    ["scene: views[0] is a fact the solver did not read; the task does not need it"],
  );
});

test("a question the scene cannot answer is refused with its path", () => {
  const plan: ViewsScene = { kind: "views", heights: [[1, 2]], plan: true };
  const cases: [unknown, unknown, unknown[] | undefined, unknown, string[]][] = [
    [
      gallery[2],
      { ask: "count" },
      undefined,
      undefined,
      [
        "question.ask: must be one of most-cubes, fewest-cubes, how-many-cubes, stack, which-view, side, spare, water, lakes",
      ],
    ],
    [
      gallery[2],
      { ask: "most-cubes" },
      undefined,
      { n: 1 },
      ["givens.n: not a member of the givens of this solver, which takes none"],
    ],
    [
      undefined,
      { ask: "water" },
      undefined,
      undefined,
      ["scene: water reads a scene of views, and the task has none"],
    ],
    [
      gallery[7],
      { ask: "most-cubes" },
      undefined,
      undefined,
      [
        'heights: most-cubes finds what the views leave open, and every stack is told; mark stacks "?" or leave heights out',
      ],
    ],
    [
      { kind: "views", heights: [[1, "?"]], plan: true },
      { ask: "fewest-cubes" },
      undefined,
      undefined,
      ["views: fewest-cubes reads views, each from a side it names"],
    ],
    [
      one([1, 2]),
      { ask: "most-cubes" },
      undefined,
      undefined,
      ["views: most-cubes reads views, each from a side it names"],
    ],
    [
      gallery[2],
      { ask: "how-many-cubes" },
      undefined,
      undefined,
      ['heights: how-many-cubes finds stacks marked "?", and none is'],
    ],
    [
      {
        kind: "views",
        heights: [[1, "?"]],
        plan: true,
        views: [{ from: "top", shows: [[1, 1]] }],
      },
      { ask: "most-cubes" },
      undefined,
      undefined,
      ['views: no view bounds how high the stacks marked "?" stand'],
    ],
    [
      { kind: "views", views: [{ from: "top", shows: [[1, 1]] }] },
      { ask: "most-cubes" },
      undefined,
      undefined,
      [
        "views: most-cubes needs a view from the front or the back and one from a side, or one of them and the view from above",
      ],
    ],
    [
      gallery[5],
      { ask: "stack" },
      undefined,
      undefined,
      ['question.at: 2 stacks are marked "?"; name one, as [row, place]'],
    ],
    [
      gallery[5],
      { ask: "stack", at: [0, 0] },
      undefined,
      undefined,
      ['question.at: must be [row, place], from 0, of a stack marked "?"'],
    ],
    [
      gallery[5],
      { ask: "stack", at: "B2" },
      undefined,
      undefined,
      ['question.at: must be [row, place], from 0, of a stack marked "?"'],
    ],
    [
      gallery[2],
      { ask: "water" },
      undefined,
      undefined,
      ["heights: water reads a building told whole, every stack a number"],
    ],
    [
      gallery[0],
      { ask: "spare" },
      undefined,
      undefined,
      ["views[2].ask: only which-view reads a view asked"],
    ],
    [
      gallery[6],
      { ask: "water" },
      undefined,
      undefined,
      ["views[0]: only side reads a view whose side is for the reader to find"],
    ],
    [
      gallery[7],
      { ask: "which-view" },
      lefts,
      undefined,
      ["views: which-view finds the view asked, and none is; set ask on one"],
    ],
    [
      gallery[0],
      { ask: "which-view" },
      undefined,
      undefined,
      [
        "choices: which-view answers by the letter of a picture option, and the task has none; give two or more",
      ],
    ],
    [
      gallery[0],
      { ask: "which-view" },
      [tops[0], gallery[7], tops[0]],
      undefined,
      ["choices[1]: a picture option of views is one view of no side, and no building"],
    ],
    [
      gallery[0],
      { ask: "which-view" },
      [tops[0], tops[1], tops[0]],
      undefined,
      ["choices[2]: looks the same as choices[0]"],
    ],
    [
      gallery[6],
      { ask: "side", view: "9" },
      undefined,
      undefined,
      ["question.view: none of views is labelled 9"],
    ],
    [
      { ...gallery[7]!, views: [{ from: "front" }, { shows: [2, 2, 1] }] },
      { ask: "side", view: 0 },
      undefined,
      undefined,
      ["question.view: views[0] names its side; ask about a view that does not"],
    ],
    [
      plan,
      { ask: "spare" },
      undefined,
      undefined,
      ["views: spare keeps the views drawn the same, and none is drawn"],
    ],
  ];
  for (const [scene, question, choices, givens, problems] of cases)
    assert.deepEqual(refused(scene, question, choices, givens), problems, JSON.stringify(question));
  assert.deepEqual(viewsSolver.solve(undefined, { ask: "water" }, {}).proved, false);
});
