import assert from "node:assert/strict";
import { test } from "node:test";
import type { LinesScene } from "../src/kinds/lines.ts";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { type LinesQuestion, linesSolver } from "../src/solve/lines.ts";
import { unread } from "../src/solve/proof.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("lines") as LinesScene[];
const answer = (scene: unknown, question: unknown) => {
  const proof = prove("lines", scene, question);
  return proof.proved ? proof.answer : proof;
};
const refused = (scene: unknown, question: unknown, givens?: unknown) => {
  try {
    prove("lines", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError, String(error));
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const numbers = (...ns: number[]) => ns.map((number) => ({ number }));

/** Three lines through a centre, every slot open, the cards 1 to 7. */
const open = {
  kind: "lines",
  points: [
    { at: [4, 4], slot: null },
    { at: [4, 2], slot: null },
    { at: [4, 0], slot: null },
    { at: [2, 5], slot: null },
    { at: [0, 6], slot: null },
    { at: [6, 5], slot: null },
    { at: [8, 6], slot: null },
  ],
  lines: [{ through: [0, 1, 2] }, { through: [0, 3, 4] }, { through: [0, 5, 6] }],
  sum: "equal",
  pool: [1, 2, 3, 4, 5, 6, 7],
};

/** The same lines with the centre 4 and the sum asked. */
const sumAsked = {
  ...open,
  points: open.points.map((p, i) => (i === 0 ? { ...p, slot: 4 } : p)),
  pool: [1, 2, 3, 5, 6, 7],
  sum: { ask: true },
};

/** Four segments, a red one among them, and a dot on none. */
const segments = {
  kind: "lines",
  points: [
    { at: [0, 1] },
    { at: [6, 3] },
    { at: [1, 5] },
    { at: [5, 0] },
    { at: [0, 3] },
    { at: [6, 5] },
    { at: [3, 0] },
    { at: [2, 6] },
  ],
  lines: [{ through: [0, 1] }, { through: [2, 3] }, { through: [4, 5] }, { through: [6, 7] }],
};

/** The question each scene of the gallery is drawn for, and its answer. */
const asked: [number, LinesQuestion, number | boolean][] = [
  [0, { ask: "slot" }, 5],
  [1, { ask: "slot" }, 4],
  [2, { ask: "count-rows", least: 3 }, 8],
  [3, { ask: "count-crossings" }, 5],
  [4, { ask: "crosses", of: 2 }, 2],
  [5, { ask: "slot" }, 5],
  [6, { ask: "count-rows", least: 3 }, 6],
  [7, { ask: "possible" }, false],
  [8, { ask: "least-sum" }, 12],
  [9, { ask: "count-relabellings" }, 6],
  [10, { ask: "count-relabellings" }, 24],
  [11, { ask: "count-crossings" }, 8],
  [12, { ask: "count-pairs", distance: 5 }, 4],
  [13, { ask: "count-rows", least: 3 }, 10],
  [14, { ask: "slot" }, 7],
  [15, { ask: "most-sum" }, 14],
];

test("every scene of the gallery proves the answer of its question, reading every fact", () => {
  assert.equal(asked.length, gallery.length);
  for (const [i, question, value] of asked) {
    const proof = prove("lines", gallery[i], question);
    const want = typeof value === "boolean" ? { truth: value } : { number: value };
    assert.deepEqual(proof.proved && proof.answer, want, `scene ${i}`);
    assert.deepEqual(unread(linesSolver.facts(gallery[i]!), proof.reads), [], `scene ${i}`);
  }
});

test("full tasks of five options prove their keys under every order of the options", () => {
  const tasks = [
    [0, numbers(3, 4, 5, 6, 8), 2],
    [1, numbers(1, 2, 4, 6, 7), 2],
    [2, numbers(3, 6, 8, 9, 10), 2],
    [13, numbers(6, 8, 9, 10, 12), 3],
    [15, numbers(10, 12, 13, 14, 15), 3],
  ] as const;
  for (const [i, options, key] of tasks) {
    const task = { solver: "lines", scene: gallery[i], question: asked[i]![1], options, key };
    for (const turned of turns(task))
      assert.deepEqual(checkTask(turned), [], `scene ${i}: ${JSON.stringify(turned.options)}`);
  }
});

test("the sums the lines may share, the fillings and what is possible come from the search", () => {
  assert.deepEqual(answer(open, { ask: "least-sum" }), { number: 10 });
  assert.deepEqual(answer(open, { ask: "most-sum" }), { number: 14 });
  // Each of the three centres, 1, 4 and 7, leaves three pairs: 3! orders of the arms, 2 ways each.
  assert.deepEqual(answer(open, { ask: "count-fillings" }), { number: 3 * 48 });
  assert.deepEqual(answer(open, { ask: "possible", sum: 12 }), { truth: true });
  assert.deepEqual(answer(open, { ask: "possible", sum: 11 }), { truth: false });
  const several = prove("lines", open, { ask: "sum" });
  assert.equal(several.proved, false);
  assert.deepEqual(!several.proved && several.candidates, numbers(10, 12, 14));
  assert.deepEqual(answer(sumAsked, { ask: "sum" }), { number: 12 });
  const proof = prove("lines", sumAsked, { ask: "sum" });
  assert.deepEqual(proof.reads, [
    ...open.points.map((_, i) => `points[${i}].slot`),
    "lines[0].through",
    "lines[1].through",
    "lines[2].through",
    "sum",
    "pool",
  ]);
  const none = { ...open, pool: [1, 2, 3, 4, 5, 6, 8] };
  assert.equal(prove("lines", none, { ask: "least-sum" }).proved, true);
  // No two pairs of powers of two add up alike, so no centre leaves three pairs of one sum.
  const never = { ...open, pool: [1, 2, 4, 8, 16, 32, 64] };
  const no = prove("lines", never, { ask: "most-sum" });
  assert.equal(!no.proved && no.why, "no way to fill the slots makes every line add up");
  assert.deepEqual(answer(never, { ask: "possible" }), { truth: false });
});

test("rows, crossings, moves among places and pairs at a distance come from the places", () => {
  assert.deepEqual(answer(segments, { ask: "count-crossings" }), { number: 5 });
  assert.deepEqual(answer(segments, { ask: "crosses", of: 2 }), { number: 2 });
  assert.deepEqual(answer(segments, { ask: "crosses", of: 3 }), { number: 3 });
  assert.deepEqual(answer(segments, { ask: "count-rows", least: 2 }), { number: 28 });
  assert.deepEqual(answer(gallery[2], { ask: "count-rows", exactly: 3 }), { number: 8 });
  assert.deepEqual(answer(gallery[2], { ask: "count-rows", exactly: 2 }), { number: 12 });
  assert.deepEqual(answer(gallery[2], { ask: "count-pairs", distance: 2 }), { number: 12 });
  assert.deepEqual(answer(segments, { ask: "count-relabellings" }), { number: 2 ** 4 * 24 });
  const proof = prove("lines", segments, { ask: "count-crossings" });
  assert.equal(proof.reads.length, 8 + 4);
});

test("a search that reaches its bound proves nothing", () => {
  const wide = {
    kind: "lines",
    points: [0, 3].flatMap((y) =>
      [0, 1.5, 3, 4.5, 6, 7.5].map((x) => ({ at: [x, y], slot: null })),
    ),
    lines: [{ through: [0, 1, 2, 3, 4, 5] }, { through: [6, 7, 8, 9, 10, 11] }],
    sum: "equal",
    pool: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  };
  const fill = prove("lines", wide, { ask: "count-fillings" });
  assert.equal(!fill.proved && fill.why, "the search stopped after 1000000 tries");
  const wheel = {
    kind: "lines",
    points: Array.from({ length: 12 }, (_, i) => ({ at: { on: 0, angle: i * 30 } })),
    lines: [
      { circle: { centre: [4, 4], radius: 4 }, through: Array.from({ length: 12 }, (_, i) => i) },
      { through: [0, 6] },
    ],
  };
  const moves = prove("lines", wheel, { ask: "count-relabellings" });
  assert.equal(!moves.proved && moves.why, "the search stopped after 1000000 tries");
});

test("a question the picture cannot answer is refused with its path", () => {
  const cases: [unknown, unknown, string, unknown?][] = [
    [gallery[0], { ask: "slot" }, "givens: must be an object", 3],
    [
      gallery[0],
      { ask: "volume" },
      "question.ask: must be one of slot, sum, least-sum, most-sum, count-fillings, possible, count-rows, count-crossings, crosses, count-relabellings, count-pairs",
    ],
    [
      segments,
      { ask: "slot" },
      "question.ask: slot fills slots that add up along lines, and the picture has none",
    ],
    [
      open,
      { ask: "slot" },
      'question.ask: slot asks the slot that shows "?", and the picture shows none',
    ],
    [gallery[0], { ask: "count-fillings" }, 'points[1].slot: the picture asks "?" here; ask slot'],
    [sumAsked, { ask: "count-fillings" }, 'sum: the picture asks the sum "?"; ask sum'],
    [gallery[5], { ask: "sum" }, 'points[5].slot: the picture asks "?" here; ask slot'],
    [
      { ...open, sum: 12 },
      { ask: "sum" },
      "question.ask: sum asks the sum the lines share, and the picture shows it or has none",
    ],
    [
      { ...open, sum: 12 },
      { ask: "least-sum" },
      'question.ask: least-sum compares the sums the lines may share; the picture\'s sum must be "equal"',
    ],
    [open, { ask: "possible", sum: 10000 }, "question.sum: must be from 0 to 9999"],
    [
      { ...open, sum: 12 },
      { ask: "possible", sum: 12 },
      'question.sum: names the sum to reach, and only a sum "equal" leaves it open',
    ],
    [
      gallery[0],
      { ask: "count-rows", least: 3 },
      'question.ask: count-rows reads the places, and the picture asks a "?" of its slots',
    ],
    [segments, { ask: "count-rows" }, "question: count-rows takes least or exactly, one of them"],
    [segments, { ask: "count-rows", least: 9 }, "question.least: must be from 2 to 8"],
    [
      gallery[2],
      { ask: "count-crossings" },
      "question.ask: count-crossings needs two straight lines or more",
    ],
    [segments, { ask: "crosses", of: 4 }, "question.of: must be from 0 to 3"],
    [
      gallery[11],
      { ask: "crosses", of: 0 },
      "question.of: lines[0] is a circle; crosses counts straight lines",
    ],
    [
      gallery[2],
      { ask: "count-relabellings" },
      "question.ask: count-relabellings keeps lines, and none is drawn",
    ],
    [
      gallery[13],
      { ask: "count-pairs", distance: 0 },
      "question.distance: must be a number above 0 and up to 30, with at most two decimals",
    ],
  ];
  for (const [scene, question, problem, givens] of cases)
    assert.equal(refused(scene, question, givens)[0], problem, JSON.stringify(question));
  const many = {
    kind: "lines",
    points: [0, 2].flatMap((y) => [0, 1, 2, 3, 4, 5, 6].map((x) => ({ at: [x, y] }))).slice(0, 13),
    lines: [{ through: [0, 1, 2, 3, 4, 5, 6] }, { through: [7, 8, 9, 10, 11, 12] }],
  };
  assert.equal(
    refused(many, { ask: "count-relabellings" })[0],
    "question.ask: count-relabellings moves at most 12 points",
  );
  assert.equal(
    linesSolver.check({ ask: "slot" }, undefined, undefined)[0],
    "scene: slot reads a scene of lines, and the task has none",
  );
});

test("the facts of lines are the numbers its slots show, its sums and its cards", () => {
  assert.deepEqual(linesSolver.facts(gallery[0]!), [
    "points[0].slot",
    "points[3].slot",
    "points[4].slot",
    "lines[0].sum",
    "lines[1].sum",
  ]);
  assert.deepEqual(linesSolver.facts({ ...(open as LinesScene), sum: 12 }), [
    "sum",
    ...open.pool.map((_, i) => `pool[${i}]`),
  ]);
  assert.deepEqual(linesSolver.facts(gallery[2]!), []);
});
