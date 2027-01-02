import assert from "node:assert/strict";
import { test } from "node:test";
import type { ChordsScene } from "../src/kinds/chords.ts";
import { SceneError } from "../src/render.ts";
import { type ChordsQuestion, chordsSolver } from "../src/solve/chords.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { unread } from "../src/solve/proof.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("chords") as ChordsScene[];
const answer = (scene: unknown, question: unknown) => {
  const proof = prove("chords", scene, question);
  return proof.proved ? proof.answer : proof;
};
const refused = (scene: unknown, question: unknown, givens?: unknown) => {
  try {
    prove("chords", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError, String(error));
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const numbers = (...ns: number[]) => ns.map((number) => ({ number }));

/** The question each scene of the gallery is drawn for, and its answer. */
const asked: [number, ChordsQuestion, number][] = [
  [0, { ask: "crossing-points" }, 5],
  [1, { ask: "triangles" }, 35],
  [2, { ask: "regions" }, 30],
  [3, { ask: "regions" }, 31],
  [4, { ask: "crossing-points" }, 16],
  [5, { ask: "triangles" }, 6],
  [6, { ask: "region-sides", region: 6 }, 4],
  [7, { ask: "arc" }, 90],
  [8, { ask: "point-triangles" }, 84],
  [9, { ask: "crossing-points" }, 1],
  [10, { ask: "regions" }, 8],
  [11, { ask: "crossings-of", chord: ["A", "E"] }, 4],
];

test("every scene of the gallery proves the answer of its question, reading every fact", () => {
  assert.equal(asked.length, gallery.length);
  for (const [i, question, number] of asked) {
    const proof = prove("chords", gallery[i], question);
    assert.deepEqual(proof.proved && proof.answer, { number }, `scene ${i}`);
    assert.deepEqual(unread(chordsSolver.facts(gallery[i]!), proof.reads), [], `scene ${i}`);
  }
});

test("the other asks count the same pictures", () => {
  assert.deepEqual(answer(gallery[9], { ask: "crossing-pairs" }), { number: 15 });
  assert.deepEqual(answer(gallery[2], { ask: "crossing-points" }), { number: 13 });
  assert.deepEqual(answer(gallery[2], { ask: "crossing-pairs" }), { number: 15 });
  assert.deepEqual(answer(gallery[8], { ask: "chords-missing" }), { number: 36 });
  assert.deepEqual(answer(gallery[5], { ask: "chords-missing" }), { number: 21 - 5 });
  assert.deepEqual(answer(gallery[6], { ask: "triangle-regions" }), { number: 1 });
  assert.deepEqual(answer(gallery[1], { ask: "triangle-regions" }), { number: 10 });
  assert.deepEqual(answer(gallery[11], { ask: "crossings-of", chord: [4, 0] }), { number: 4 });
  assert.deepEqual(answer(gallery[6], { ask: "region-sides", region: 1 }), { number: 3 });
  // Three diameters of a hexagon meet at its centre: the disc has 30 regions, not 31, and the
  // 15 chords of six points have one triangle fewer for each three of them through one point.
  assert.deepEqual(answer(gallery[2], { ask: "triangles" }), { number: 110 });
  assert.deepEqual(answer(gallery[3], { ask: "triangles" }), { number: 111 });
});

test("full tasks of five options prove their keys under every order of the options", () => {
  const tasks: [number, { number: number }[], number][] = [
    [0, numbers(3, 4, 5, 6, 9), 2],
    [1, numbers(10, 20, 30, 35, 40), 3],
    [2, numbers(29, 30, 31, 32, 16), 1],
    [3, numbers(30, 31, 32, 25, 16), 1],
    [7, numbers(60, 75, 90, 100, 120), 2],
    [9, numbers(1, 6, 12, 15, 30), 0],
    [10, numbers(6, 7, 8, 9, 10), 2],
  ];
  for (const [i, options, key] of tasks) {
    const task = { solver: "chords", scene: gallery[i], question: asked[i]![1], options, key };
    for (const turned of turns(task))
      assert.deepEqual(checkTask(turned), [], `scene ${i}: ${JSON.stringify(turned.options)}`);
  }
  // A chord the question does not need is still read, but arcs it does not need are refused.
  const arcs = { ...gallery[7]!, chords: [["A", "C"]] };
  assert.deepEqual(
    checkTask({
      solver: "chords",
      scene: arcs,
      question: { ask: "arc" },
      options: numbers(60, 90, 120),
      key: 1,
    }),
    ["scene: chords[0] is a fact the solver did not read; the task does not need it"],
  );
  const marked = { ...gallery[0]!, arcs: [60, null, null, null, null, null] };
  assert.deepEqual(
    checkTask({
      solver: "chords",
      scene: marked,
      question: { ask: "crossing-points" },
      options: numbers(4, 5, 6),
      key: 1,
    }),
    ["scene: arcs[0] is a fact the solver did not read; the task does not need it"],
  );
});

test("a question the scene cannot answer is refused with its path", () => {
  const bare = { kind: "chords", points: 5, labels: true };
  const cases: [unknown, unknown, unknown, string[]][] = [
    [
      gallery[0],
      { ask: "how-many" },
      undefined,
      [
        "question.ask: must be one of regions, crossing-points, crossing-pairs, crossings-of, triangles, triangle-regions, region-sides, point-triangles, chords-missing, arc, point-rectangles, different-shapes, same-shape",
      ],
    ],
    [
      gallery[0],
      { ask: "regions", of: 1 },
      undefined,
      ["question.of: not a member of a question regions"],
    ],
    [
      gallery[0],
      { ask: "regions" },
      { n: 1 },
      ["givens.n: not a member of the givens of this solver, which takes none"],
    ],
    [
      bare,
      { ask: "regions" },
      undefined,
      ["chords: regions counts what chords do, and none is drawn"],
    ],
    [
      gallery[0],
      { ask: "point-triangles" },
      undefined,
      ["chords: point-triangles counts triangles of the points alone; draw no chords"],
    ],
    [
      gallery[6],
      { ask: "regions" },
      undefined,
      ["numbers: the numbers count the regions; ask about a region instead"],
    ],
    [
      gallery[0],
      { ask: "region-sides", region: 1 },
      undefined,
      ["numbers: region-sides names a region by its number; number them"],
    ],
    [
      gallery[6],
      { ask: "region-sides", region: 9 },
      undefined,
      ["question.region: must be from 1 to 8"],
    ],
    [
      gallery[11],
      { ask: "crossings-of", chord: "AE" },
      undefined,
      ['question.chord: must be two points, by label or index, as ["A", "C"]'],
    ],
    [
      gallery[11],
      { ask: "crossings-of", chord: ["A", "Z"] },
      undefined,
      ['question.chord[1]: no point is "Z"'],
    ],
    [
      gallery[11],
      { ask: "crossings-of", chord: [0, 9] },
      undefined,
      ["question.chord[1]: no point is 9"],
    ],
    [
      gallery[11],
      { ask: "crossings-of", chord: ["A", "B"] },
      undefined,
      ["question.chord: no such chord is drawn"],
    ],
    [
      gallery[8],
      { ask: "crossings-of", chord: [0, 1] },
      undefined,
      ["chords: crossings-of counts what chords do, and none is drawn"],
    ],
    [
      gallery[0],
      { ask: "arc" },
      undefined,
      ['arcs: arc reads the one arc marked "?", and there are 0'],
    ],
    [
      { ...gallery[7]!, arcs: [60, 90, 60, null, "?"] },
      { ask: "arc" },
      undefined,
      ["arcs[3]: arc adds up every other arc; mark each with its degrees"],
    ],
    [
      { ...gallery[7]!, arcs: [60, "?", 60, 60, "?"] },
      { ask: "arc" },
      undefined,
      ['arcs: arc reads the one arc marked "?", and there are 2'],
    ],
    [
      undefined,
      { ask: "regions" },
      undefined,
      ["scene: regions reads a scene of chords, and the task has none"],
    ],
  ];
  for (const [scene, question, givens, problems] of cases)
    assert.deepEqual(refused(scene, question, givens), problems, JSON.stringify(question));
  assert.deepEqual(chordsSolver.solve(undefined, { ask: "regions" }, {}).proved, false);
});
