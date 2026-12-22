import assert from "node:assert/strict";
import { test } from "node:test";
import type { SolidsScene } from "../src/kinds/solids.ts";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { unread } from "../src/solve/proof.ts";
import { solidsSolver } from "../src/solve/solids.ts";
import { examples, pictures, turns } from "./uses.ts";

const gallery = examples("solids") as SolidsScene[];
const refused = (scene: unknown, question: unknown, choices?: unknown[], givens?: unknown) => {
  try {
    prove("solids", scene, question, givens, choices && pictures(choices));
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail(`${JSON.stringify(question)} was not refused`);
};
const answer = (scene: unknown, question: unknown, choices?: unknown[]) => {
  const proof = prove("solids", scene, question, undefined, choices && pictures(choices));
  return proof.proved ? proof.answer : proof;
};
const solids = (list: unknown[], more: object = {}) => ({ kind: "solids", solids: list, ...more });
const top = (list: unknown[]) => solids(list, { viewsOnly: true, views: [{ from: "top" }] });
const towers = [
  solids([
    { shape: "cube", size: 3, color: "red" },
    { shape: "cylinder", size: [2, 3], color: "blue", on: 1 },
  ]),
  solids([
    { shape: "cube", size: 3 },
    { shape: "cone", size: [2, 3], on: 1 },
  ]),
  solids([
    { shape: "cube", size: 3 },
    { shape: "cube", size: 2, on: 1 },
  ]),
];
const tops = [
  top([
    { shape: "cube", size: 3 },
    { shape: "cube", size: 2, on: 1 },
  ]),
  top([
    { shape: "cube", size: 3, color: "red" },
    { shape: "cylinder", size: [2, 3], on: 1 },
  ]),
  top([
    { shape: "cube", size: 3 },
    { shape: "cone", size: [3, 3], on: 1 },
  ]),
];
const asked = solids(
  [
    { shape: "cube", size: 3 },
    { shape: "cylinder", size: [2, 3], on: 1 },
  ],
  { views: [{ from: "top", ask: true }] },
);

test("the topic's solids prove their keys under every order of the options", () => {
  const tasks = [
    {
      scene: gallery[13],
      question: { ask: "which-solid", from: "front" },
      options: ["A", "B", "C", "D"].map((text) => ({ text })),
    },
    {
      scene: gallery[11],
      question: { ask: "flat-faces" },
      options: [5, 4, 6, 8].map((number) => ({ number })),
    },
    { scene: gallery[12], question: { ask: "which-tower" }, ...pictures(towers) },
    { scene: asked, question: { ask: "which-view" }, ...pictures([tops[1], tops[0], tops[2]]) },
  ];
  for (const t of tasks)
    for (const turned of turns({ solver: "solids", ...t, key: 0 }))
      assert.deepEqual(checkTask(turned), []);
  const proof = prove("solids", gallery[13], { ask: "which-solid", from: "front" });
  assert.deepEqual(unread(solidsSolver.facts(gallery[13]!), proof.reads), []);
});

test("the solids answer by their outlines, their views and their faces", () => {
  assert.deepEqual(answer(gallery[13], { ask: "which-solid", from: "front", view: 0 }), {
    text: "A",
  });
  assert.deepEqual(answer(gallery[12], { ask: "which-tower" }, towers), { letter: "A" });
  assert.deepEqual(answer(asked, { ask: "which-view" }, tops), { letter: "B" });
  const labelled = solids([
    { shape: "prism", sides: 5, label: "A" },
    { shape: "cone", label: "B" },
  ]);
  const a = prove("solids", labelled, { ask: "flat-faces", of: "A" });
  assert.deepEqual(a.proved && a.answer, { number: 7 });
  assert.deepEqual(unread(solidsSolver.facts(labelled as SolidsScene), a.reads), ["solids[1]"]);
  assert.deepEqual(answer(labelled, { ask: "flat-faces", of: 1 }), { number: 1 });
  const all = solids([
    { shape: "prism" },
    { shape: "cylinder" },
    { shape: "sphere" },
    { shape: "cuboid" },
  ]);
  assert.deepEqual(answer(all, { ask: "flat-faces" }), { number: 13 });
});

test("a scene the question does not fit, or options that do not tell, are refused", () => {
  assert.deepEqual(refused(gallery[13], { ask: "which-solid", from: "top" }), [
    "views[0].shape: no solid shows it from the top; one solid does",
  ]);
  const twins = solids(
    [
      { shape: "cube", label: "A" },
      { shape: "cube", size: 2, label: "B" },
    ],
    { views: [{ shape: "square", label: "P" }] },
  );
  assert.deepEqual(refused(twins, { ask: "which-solid", from: "front" }), [
    "views[0].shape: solids A and B all show it from the front; one solid does",
  ]);
  assert.deepEqual(refused(twins, { ask: "which-solid", from: "front", view: "Q" }), [
    "question.view: none of views is labelled Q",
  ]);
  assert.deepEqual(refused(twins, { ask: "which-solid", from: "under" }), [
    "question.from: must be one of front, back, left, right, top",
  ]);
  assert.deepEqual(
    refused(solids([{ shape: "cube", label: "A" }], { views: [{ from: "front" }] }), {
      ask: "which-solid",
      from: "front",
    }),
    [
      "views: which-solid reads one panel, an outline by name",
      "solids: which-solid chooses among two solids or more",
    ],
  );
  assert.deepEqual(
    refused(
      solids(
        [
          { shape: "cube", label: "A" },
          { shape: "cube", size: 2, on: 1 },
          { shape: "cuboid", label: "A" },
        ],
        { views: [{ shape: "square" }] },
      ),
      { ask: "which-solid", from: "front" },
    ),
    [
      "solids[1].on: which-solid reads solids that stand alone on the table",
      "solids[1].label: which-solid names a solid by its label; give it one",
      "solids: two solids share a label",
    ],
  );
  assert.deepEqual(refused(asked, { ask: "which-view" }, [tops[1], tops[1]]), [
    "choices[1]: looks the same as choices[0]",
  ]);
  assert.deepEqual(
    refused(asked, { ask: "which-view" }, [
      tops[1],
      solids([{ shape: "cube" }], { views: [{ from: "front" }], viewsOnly: true }),
      solids([{ shape: "cube" }]),
    ]),
    [
      "choices[1]: a picture option draws one panel from the top alone, with viewsOnly",
      "choices[2]: a picture option draws one panel from the top alone, with viewsOnly",
    ],
  );
  assert.deepEqual(refused(tops[0], { ask: "which-view" }, tops), [
    "views: which-view reads one panel, asked from a side, {from, ask: true}",
    "viewsOnly: which-view reads the solids, and the scene draws them",
  ]);
  assert.deepEqual(refused(gallery[12], { ask: "which-tower" }, [towers[0], towers[0]]), [
    "choices[1]: looks the same as choices[0]",
  ]);
  assert.deepEqual(
    refused(gallery[12], { ask: "which-tower" }, [
      towers[0],
      solids([{ shape: "cube" }], { views: [{ from: "top" }] }),
    ]),
    ["choices[1].views: a picture option has no panels"],
  );
  assert.deepEqual(
    refused(
      solids([{ shape: "cube" }], {
        views: [{ from: "left" }, { from: "top", ask: true }, { from: "front" }],
      }),
      { ask: "which-tower" },
      towers,
    ),
    [
      "viewsOnly: which-tower reads a scene drawn by its panels alone",
      "views: which-tower reads one or two panels",
      "views[0]: which-tower reads a view from the front, the back or the top",
      "views[1]: which-tower reads a view from the front, the back or the top",
    ],
  );
  assert.deepEqual(
    refused(solids([{ shape: "prism" }], { views: [{ from: "front" }] }), { ask: "flat-faces" }),
    ["views: flat-faces reads the solids alone; leave the panels out"],
  );
  assert.deepEqual(refused(solids([{ shape: "prism" }]), { ask: "flat-faces", of: "Z" }), [
    "question.of: none of solids is labelled Z",
  ]);
  assert.deepEqual(refused(gallery[11], { ask: "flat-faces" }, undefined, { x: 1 }), [
    "givens.x: not a member of the givens of this solver, which takes none",
  ]);
  assert.deepEqual(refused(undefined, { ask: "flat-faces" }), [
    "scene: flat-faces reads a scene of solids, and the task has none",
  ]);
  assert.equal(solidsSolver.solve(undefined, { ask: "flat-faces" }, {}).proved, false);
});
