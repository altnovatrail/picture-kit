import assert from "node:assert/strict";
import { test } from "node:test";
import type { SectionsScene } from "../src/kinds/sections.ts";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { unread } from "../src/solve/proof.ts";
import { type SectionsQuestion, sectionsSolver } from "../src/solve/sections.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("sections") as SectionsScene[];
const answer = (scene: unknown, question: unknown) => {
  const proof = prove("sections", scene, question);
  return proof.proved ? proof.answer : proof;
};
const refused = (scene: unknown, question: unknown, givens?: unknown, options?: unknown[]) => {
  try {
    prove("sections", scene, question, givens, options && { options });
  } catch (error) {
    assert.ok(error instanceof SceneError, String(error));
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const numbers = (...ns: number[]) => ns.map((number) => ({ number }));
const texts = (...ts: string[]) => ts.map((text) => ({ text }));

/** The question each scene of the gallery is drawn for, and its answer. */
const asked: [number, SectionsQuestion, unknown][] = [
  [0, { ask: "cut-shape" }, { text: "equilateral triangle" }],
  [1, { ask: "cut-sides" }, { number: 6 }],
  [2, { ask: "cut-shape" }, { text: "rectangle" }],
  [3, { ask: "count", of: "corners" }, { number: 24 }],
  [4, { ask: "count", of: "edges" }, { number: 24 }],
  [5, { ask: "count", of: "faces", piece: "A" }, { number: 6 }],
  [6, { ask: "count", of: "edges" }, { number: 12 }],
  [7, { ask: "count", of: "edges" }, { number: 18 }],
  [8, { ask: "cut-shape" }, { text: "ellipse" }],
  [9, { ask: "cut-shape" }, { text: "isosceles triangle" }],
  [10, { ask: "cut-sides" }, { number: 5 }],
  [11, { ask: "cut-shape" }, { text: "isosceles trapezium" }],
  [12, { ask: "count", of: "faces", piece: "B" }, { number: 4 }],
  [13, { ask: "cut-shape" }, { text: "square" }],
  [14, { ask: "cut-shape" }, { text: "regular hexagon" }],
];

test("every scene of the gallery proves the answer of its question, reading every fact", () => {
  assert.equal(asked.length, gallery.length);
  for (const [i, question, value] of asked) {
    const proof = prove("sections", gallery[i], question);
    assert.deepEqual(proof.proved && proof.answer, value, `scene ${i}`);
    assert.deepEqual(unread(sectionsSolver.facts(gallery[i]!), proof.reads), [], `scene ${i}`);
  }
});

test("the other asks count and name the same pictures", () => {
  assert.deepEqual(answer(gallery[0], { ask: "count", of: "faces", piece: "B" }), { number: 4 });
  assert.deepEqual(answer(gallery[0], { ask: "count", of: "corners", piece: "D" }), { number: 7 });
  assert.deepEqual(answer(gallery[0], { ask: "count", of: "edges", piece: "D" }), { number: 12 });
  assert.deepEqual(answer(gallery[1], { ask: "count", of: "corners", piece: "A" }), { number: 10 });
  assert.deepEqual(answer(gallery[2], { ask: "count", of: "faces", piece: "B" }), { number: 5 });
  assert.deepEqual(answer(gallery[3], { ask: "count", of: "faces" }), { number: 14 });
  assert.deepEqual(answer(gallery[4], { ask: "count", of: "corners" }), { number: 12 });
  assert.deepEqual(answer(gallery[5], { ask: "count", of: "faces", piece: "E" }), { number: 5 });
  assert.deepEqual(answer(gallery[5], { ask: "cut-shape" }), { text: "square" });
  assert.deepEqual(answer(gallery[10], { ask: "cut-shape" }), { text: "pentagon" });
  assert.deepEqual(answer(gallery[12], { ask: "cut-shape" }), { text: "isosceles triangle" });
  assert.deepEqual(answer(gallery[14], { ask: "cut-sides" }), { number: 6 });
});

test("full tasks of five options prove their keys under every order of the options", () => {
  const tasks: [number, SectionsQuestion, { number: number }[] | { text: string }[], number][] = [
    [
      0,
      { ask: "cut-shape" },
      texts("square", "rectangle", "equilateral triangle", "pentagon", "regular hexagon"),
      2,
    ],
    [1, { ask: "cut-sides" }, numbers(3, 4, 5, 6, 8), 3],
    [3, { ask: "count", of: "corners" }, numbers(8, 16, 20, 24, 32), 3],
    [4, { ask: "count", of: "edges" }, numbers(12, 18, 24, 30, 36), 2],
    [7, { ask: "count", of: "edges" }, numbers(12, 15, 18, 20, 24), 2],
    [8, { ask: "cut-shape" }, texts("circle", "ellipse", "rectangle", "square", "triangle"), 1],
    [
      11,
      { ask: "cut-shape" },
      texts("square", "rectangle", "isosceles trapezium", "rhombus", "pentagon"),
      2,
    ],
    [12, { ask: "count", of: "faces", piece: "B" }, numbers(3, 4, 5, 6, 7), 1],
  ];
  for (const [i, question, options, key] of tasks) {
    const task = { solver: "sections", scene: gallery[i], question, options, key };
    for (const turned of turns(task))
      assert.deepEqual(checkTask(turned), [], `scene ${i}: ${JSON.stringify(turned.options)}`);
  }
  // A count reads no size: the size of a solid is a fact the task does not need.
  assert.deepEqual(
    checkTask({
      solver: "sections",
      scene: { ...gallery[7]!, size: [3, 5] },
      question: { ask: "count", of: "edges" },
      options: numbers(12, 18, 24),
      key: 1,
    }),
    ["scene: size is a fact the solver did not read; the task does not need it"],
  );
});

test("a question the scene cannot answer is refused with its path", () => {
  const cases: [unknown, unknown, unknown, unknown[] | undefined, string[]][] = [
    [
      gallery[0],
      { ask: "volume" },
      undefined,
      undefined,
      ["question.ask: must be one of count, cut-sides, cut-shape"],
    ],
    [
      gallery[3],
      { ask: "count", of: "sides" },
      undefined,
      undefined,
      ["question.of: must be one of faces, edges, corners"],
    ],
    [
      gallery[3],
      { ask: "count", of: "faces" },
      { n: 1 },
      undefined,
      ["givens.n: not a member of the givens of this solver, which takes none"],
    ],
    [
      undefined,
      { ask: "cut-shape" },
      undefined,
      undefined,
      ["scene: cut-shape reads a scene of sections, and the task has none"],
    ],
    [
      gallery[8],
      { ask: "count", of: "faces" },
      undefined,
      undefined,
      ["shape: count counts what a solid with flat faces has, and a cylinder has a curved one"],
    ],
    [
      gallery[9],
      { ask: "cut-sides" },
      undefined,
      undefined,
      ["shape: cut-sides counts what a solid with flat faces has, and a cone has a curved one"],
    ],
    [
      gallery[3],
      { ask: "cut-sides" },
      undefined,
      undefined,
      ["cut: cut-sides reads the face a plane cuts, and the solid is not cut by one"],
    ],
    [
      gallery[7],
      { ask: "cut-shape" },
      undefined,
      undefined,
      ["cut: cut-shape reads the face a plane cuts, and the solid is not cut by one"],
    ],
    [
      gallery[3],
      { ask: "count", of: "faces", piece: "A" },
      undefined,
      undefined,
      ["question.piece: the solid is not cut in two; leave piece out"],
    ],
    [
      gallery[0],
      { ask: "count", of: "faces" },
      undefined,
      undefined,
      ['question.piece: the cut makes two pieces; name a corner of the one to count, as "B"'],
    ],
    [
      gallery[0],
      { ask: "count", of: "faces", piece: "Z" },
      undefined,
      undefined,
      ["question.piece: no corner is lettered Z"],
    ],
    [
      gallery[0],
      { ask: "count", of: "faces", piece: 1 },
      undefined,
      undefined,
      ["question.piece: no corner is lettered 1"],
    ],
    [
      gallery[0],
      { ask: "count", of: "faces", piece: "A" },
      undefined,
      undefined,
      ["question.piece: A is on the cut; name a corner off it"],
    ],
    [
      { kind: "sections", shape: "cube", cut: { level: "1/2" } },
      { ask: "count", of: "faces", piece: "A" },
      undefined,
      undefined,
      ["question.piece: no corner is lettered A"],
    ],
    [
      gallery[13],
      { ask: "cut-shape" },
      undefined,
      [...texts("square", "rectangle", "rhombus", "circle"), { number: 3 }],
      [
        'options[1]: a square is a rectangle too, so "rectangle" is true of the cut face as well; offer names of which one alone is true',
        'options[2]: a square is a rhombus too, so "rhombus" is true of the cut face as well; offer names of which one alone is true',
      ],
    ],
  ];
  for (const [scene, question, givens, options, problems] of cases)
    assert.deepEqual(refused(scene, question, givens, options), problems, JSON.stringify(question));
  assert.equal(sectionsSolver.solve(undefined, { ask: "cut-sides" }, {}).proved, false);
});
