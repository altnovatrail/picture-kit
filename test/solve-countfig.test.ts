import assert from "node:assert/strict";
import { test } from "node:test";
import type { CountfigScene } from "../src/kinds/countfig.ts";
import { SceneError } from "../src/render.ts";
import { countfigSolver } from "../src/solve/countfig.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("countfig") as CountfigScene[];
const asks = {
  triangles: "count-triangles",
  squares: "count-squares",
  rectangles: "count-rectangles",
  segments: "count-segments",
} as const;

test("the count of every sort is what the gallery's scenes give as their facts", () => {
  let checked = 0;
  for (const [n, scene] of gallery.entries())
    for (const [sort, given] of Object.entries(scene.facts ?? {})) {
      const proof = prove("countfig", scene, { ask: asks[sort as keyof typeof asks] });
      assert.deepEqual(proof.proved && proof.answer, { number: given }, `${sort} of scene ${n}`);
      checked++;
    }
  assert.ok(checked >= 12);
});

test("the count reads every segment and every point on one, so a task needs no other fact", () => {
  for (const scene of gallery.filter((s) => !s.highlight))
    for (const ask of Object.values(asks)) {
      const proof = prove("countfig", scene, { ask });
      assert.deepEqual(proof.reads, countfigSolver.facts(scene), ask);
    }
});

test("a point on no segment is a fact no count reads", () => {
  const scene = {
    kind: "countfig",
    points: [
      { name: "A", at: [0, 0] },
      { name: "B", at: [4, 0] },
      { name: "C", at: [2, 3] },
      { name: "D", at: [8, 8] },
    ],
    segments: [
      ["A", "B"],
      ["B", "C"],
      ["C", "A"],
    ],
    dots: true,
  };
  const task = {
    solver: "countfig",
    scene,
    question: { ask: "count-triangles" },
    options: [{ number: 1 }, { number: 2 }, { number: 3 }, { number: 4 }, { number: 0 }],
    key: 0,
  };
  assert.deepEqual(checkTask(task), [
    "scene: points[3] is a fact the solver did not read; the task does not need it",
  ]);
});

test("a shaded shape is read when it is of the sort counted, an example of it", () => {
  const scene = gallery[7]!; // a house with its shaded triangle A, B, O
  const triangles = prove("countfig", scene, { ask: "count-triangles" });
  assert.ok(triangles.reads.includes("highlight"));
  const segments = {
    solver: "countfig",
    scene,
    question: { ask: "count-segments" },
    options: [{ number: 12 }, { number: 10 }, { number: 8 }, { number: 9 }, { number: 11 }],
    key: 0,
  };
  assert.deepEqual(checkTask(segments), [
    "scene: highlight is a fact the solver did not read; the task does not need it",
  ]);
  const square = {
    kind: "countfig",
    points: [
      { name: "A", at: [0, 0] },
      { name: "B", at: [4, 0] },
      { name: "C", at: [4, 4] },
      { name: "D", at: [0, 4] },
    ],
    segments: [
      ["A", "B"],
      ["B", "C"],
      ["C", "D"],
      ["D", "A"],
    ],
    highlight: { corners: ["A", "B", "C", "D"] },
  };
  const squares = prove("countfig", square, { ask: "count-squares" });
  assert.deepEqual(squares, {
    proved: true,
    answer: { number: 1 },
    reads: [
      "points[0]",
      "points[1]",
      "points[2]",
      "points[3]",
      "segments[0]",
      "segments[1]",
      "segments[2]",
      "segments[3]",
      "highlight",
    ],
  });
  assert.ok(prove("countfig", square, { ask: "count-rectangles" }).reads.includes("highlight"));
  assert.ok(!prove("countfig", square, { ask: "count-triangles" }).reads.includes("highlight"));
});

test("a question of countfig is one of its counts, with no other member and no givens", () => {
  const problems = (question: unknown, givens?: unknown) => {
    try {
      prove("countfig", gallery[0], question, givens);
    } catch (error) {
      assert.ok(error instanceof SceneError);
      return [...error.problems];
    }
    assert.fail("the question was not refused");
  };
  assert.deepEqual(problems({ ask: "count-circles" }), [
    "question.ask: must be one of count-triangles, count-squares, count-rectangles, count-segments",
  ]);
  assert.deepEqual(problems({ ask: "count-triangles", of: "A" }), [
    "question.of: not a member of a question count-triangles",
  ]);
  assert.deepEqual(problems({ ask: "count-segments" }, { triangles: 3 }), [
    "givens.triangles: not a member of the givens of this solver, which takes none",
  ]);
  assert.equal(countfigSolver.solve(undefined, { ask: "count-squares" }, {}).proved, false);
});

test("the gallery's tasks of countfig prove their keys under every order of the options", () => {
  const task = {
    solver: "countfig",
    scene: gallery[4],
    question: { ask: "count-triangles" },
    options: [{ number: 4 }, { number: 6 }, { number: 8 }, { number: 10 }, { undecided: true }],
    key: 2,
  };
  for (const turned of turns(task)) assert.deepEqual(checkTask(turned), []);
});
