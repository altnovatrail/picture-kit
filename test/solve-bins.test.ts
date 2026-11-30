import assert from "node:assert/strict";
import { test } from "node:test";
import type { BinsScene } from "../src/kinds/bins.ts";
import { SceneError } from "../src/render.ts";
import { binsSolver } from "../src/solve/bins.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { type Option, unread, type Value } from "../src/solve/proof.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("bins") as BinsScene[];
const ask = (scene: unknown, question: unknown, givens?: unknown) =>
  prove("bins", scene, question, givens);
const answer = (scene: unknown, question: unknown) => {
  const proof = ask(scene, question);
  assert.ok(proof.proved, `${JSON.stringify(question)}: ${JSON.stringify(proof)}`);
  return proof.answer;
};
const refuses = (scene: unknown, question: unknown, givens: unknown, problem: string) => {
  try {
    prove("bins", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    assert.ok(
      error.problems.some((p) => p.startsWith(problem)),
      `expected "${problem}", got ${JSON.stringify(error.problems)}`,
    );
    return;
  }
  assert.fail(`${JSON.stringify(question)} was not refused`);
};
const number = (n: number): Value => ({ number: n });
const numbers = (...ns: number[]) => ns.map((n) => number(n));

/** The task each gallery scene was drawn for: its question, its answer and four wrong options. */
const tasks: [number, object, Value, Option[]][] = [
  [0, { ask: "most-items" }, number(3), numbers(1, 2, 4, 0)],
  [1, { ask: "fewest-bins" }, number(3), numbers(2, 4, 5, 1)],
  [2, { ask: "closest-split" }, number(1), numbers(0, 2, 3, 5)],
  [3, { ask: "most-items" }, number(4), numbers(2, 3, 5, 1)],
  [4, { ask: "most-load" }, number(46), numbers(41, 43, 55, 35)],
  [5, { ask: "most-load" }, number(26), numbers(25, 27, 30, 23)],
  [6, { ask: "fewest-bins" }, number(3), numbers(2, 4, 5, 6)],
  [7, { ask: "first-fit" }, number(4), numbers(3, 5, 6, 2)],
  [8, { ask: "closest-split" }, number(1), numbers(0, 2, 3, 4)],
  [9, { ask: "most-load" }, number(20), numbers(19, 18, 17, 37)],
  [10, { ask: "most-items" }, number(3), numbers(1, 2, 4, 5)],
  [11, { ask: "first-fit", order: "largest-first" }, number(3), numbers(4, 5, 2, 7)],
  [12, { ask: "closest-split" }, number(1), numbers(0, 2, 3, 5)],
  [13, { ask: "fewest-bins" }, number(3), numbers(4, 2, 5, 6)],
];

test("the task of every gallery scene is proved, and the gate holds its key among five options in every order", () => {
  assert.equal(tasks.length, gallery.length);
  for (const [n, question, key, others] of tasks) {
    assert.deepEqual(answer(gallery[n], question), key, `scene ${n}`);
    const task = { solver: "bins", scene: gallery[n], question, options: [key, ...others], key: 0 };
    for (const t of turns(task)) assert.deepEqual(checkTask(t), [], `scene ${n}`);
  }
});

test("loads, room, totals and whether everything fits", () => {
  assert.deepEqual(answer(gallery[0], { ask: "load", of: 0 }), number(9));
  assert.deepEqual(answer(gallery[0], { ask: "room", of: 1 }), number(5));
  assert.deepEqual(answer(gallery[5], { ask: "room", of: "B" }), number(12));
  assert.deepEqual(answer(gallery[2], { ask: "load", of: "Team A" }), number(0));
  assert.deepEqual(answer(gallery[0], { ask: "total" }), number(32));
  assert.deepEqual(answer(gallery[2], { ask: "total" }), number(33));
  assert.deepEqual(answer(gallery[0], { ask: "fits" }), { truth: false });
  assert.deepEqual(answer(gallery[12], { ask: "fits" }), { truth: true });
  // The fewest bins counts what is packed now too; the first fit keeps it where it is.
  assert.deepEqual(answer(gallery[0], { ask: "fewest-bins" }), number(4));
  assert.deepEqual(answer(gallery[0], { ask: "first-fit" }), number(4));
  assert.deepEqual(answer(gallery[7], { ask: "fewest-bins" }), number(3));
  assert.deepEqual(answer(gallery[11], { ask: "first-fit", order: "as-drawn" }), number(4));
  assert.deepEqual(answer(gallery[11], { ask: "fewest-bins" }), number(3));
  assert.deepEqual(answer(gallery[12], { ask: "most-load" }), number(29));
  // Items each more than half a bin take a bin each.
  const halves = { ...gallery[1]!, items: [{ size: 6 }, { size: 7 }, { size: 8 }] };
  assert.deepEqual(answer(halves, { ask: "fewest-bins" }), number(3));
  assert.deepEqual(answer({ ...halves, items: [{ size: 6 }] }, { ask: "fewest-bins" }), number(1));
  assert.deepEqual(answer(gallery[4], { ask: "most-items" }), number(3));
  // A split into bins with capacities keeps within them.
  assert.deepEqual(answer({ ...gallery[12]!, capacity: 16 }, { ask: "closest-split" }), number(1));
  const tight = { ...gallery[12]!, capacity: 14 };
  assert.deepEqual(answer(tight, { ask: "fits" }), { truth: false });
  const split = ask(tight, { ask: "closest-split" });
  assert.ok(!split.proved);
  assert.equal(split.why, "the items waiting do not all fit into the bins");
  // An item larger than a bin leaves the fewest bins unproved.
  const large = ask({ ...gallery[1]!, items: [{ size: 12 }, { size: 3 }] }, { ask: "fewest-bins" });
  assert.ok(!large.proved);
  assert.equal(large.why, "an item of 12 is larger than a bin holds");
  // Truths take two options.
  assert.deepEqual(
    checkTask({
      solver: "bins",
      scene: gallery[0],
      question: { ask: "fits" },
      options: [{ truth: false }, { truth: true }],
      key: 0,
    }),
    [],
  );
});

test("a search that would take more than its 2 000 000 tries gives no proof", () => {
  // Twenty items waiting are more than a scene holds; the solver itself still stops short.
  const sizes = [
    274, 208, 464, 320, 424, 424, 412, 204, 316, 252, 476, 456, 444, 416, 228, 240, 496, 328, 276,
    408,
  ];
  const items = sizes.map((size) => ({ size }));
  const three = { kind: "bins", capacity: 2354, bins: [{}, {}, {}], items } as BinsScene;
  for (const a of ["fits", "most-items", "most-load"] as const) {
    const proof = binsSolver.solve(three, { ask: a }, undefined);
    assert.ok(!proof.proved, a);
    assert.equal(!proof.proved && proof.why, "the search stops at 2000000 tries");
  }
  const four = {
    kind: "bins",
    look: "teams",
    bins: ["A", "B", "C", "D"].map((label) => ({ label })),
    items,
  } as BinsScene;
  assert.ok(!binsSolver.solve(four, { ask: "closest-split" }, undefined).proved);
  const triples = [
    282, 338, 330, 274, 258, 282, 306, 266, 290, 266, 330, 258, 306, 330, 314, 290, 330, 258, 314,
    274,
  ];
  const one = {
    kind: "bins",
    capacity: 1000,
    bins: [{}],
    items: triples.map((size) => ({ size })),
  } as BinsScene;
  assert.ok(!binsSolver.solve(one, { ask: "fewest-bins" }, undefined).proved);
});

test("each wrong question or givens is refused with its path", () => {
  const cases: [unknown, unknown, unknown, string][] = [
    [gallery[0], { ask: "pack" }, undefined, "question.ask: must be one of"],
    [gallery[0], { ask: "fits", of: 0 }, undefined, "question.of: not a member"],
    [gallery[0], { ask: "fits" }, { capacity: 9 }, "givens.capacity: not a member"],
    [
      gallery[0],
      { ask: "load" },
      undefined,
      "question.of: must be the index of one of bins, or its label",
    ],
    [gallery[0], { ask: "room", of: 3 }, undefined, "question.of: there is no bins[3]"],
    [gallery[0], { ask: "room", of: "A" }, undefined, "question.of: none of bins is labelled A"],
    [
      gallery[2],
      { ask: "fits" },
      undefined,
      "question.ask: fits reads the bins' capacities, and teams have none",
    ],
    [
      gallery[2],
      { ask: "room", of: 0 },
      undefined,
      "question.ask: room reads the bins' capacities, and teams have none",
    ],
    [
      gallery[5],
      { ask: "fewest-bins" },
      undefined,
      "question.ask: fewest-bins takes bins of one capacity, and the bins differ",
    ],
    [
      gallery[5],
      { ask: "first-fit" },
      undefined,
      "question.ask: first-fit takes bins of one capacity, and the bins differ",
    ],
    [
      gallery[7],
      { ask: "first-fit", order: "smallest-first" },
      undefined,
      "question.order: must be one of as-drawn, largest-first",
    ],
    [
      gallery[13],
      { ask: "most-items" },
      undefined,
      "items: most-items packs the items waiting, and none wait",
    ],
    [
      gallery[13],
      { ask: "closest-split" },
      undefined,
      "items: closest-split packs the items waiting, and none wait",
    ],
  ];
  for (const [scene, question, givens, problem] of cases) refuses(scene, question, givens, problem);
});

test("a task with no scene is refused, for every question reads the bins", () => {
  for (const a of binsSolver.questions)
    assert.ok(
      binsSolver
        .check({ ask: a }, undefined, undefined)
        .includes(`scene: ${a} reads a scene of bins, and the task has none`),
      a,
    );
  assert.equal(binsSolver.solve(undefined, { ask: "total" }, undefined).proved, false);
});

test("the reads cover every fact of the bins: their capacity, every bin and every item waiting", () => {
  for (const [n, question] of tasks) {
    const proof = ask(gallery[n], question);
    assert.deepEqual(unread(binsSolver.facts(gallery[n]!), proof.reads), [], `scene ${n}`);
  }
  assert.deepEqual(binsSolver.facts(gallery[5]!), [
    "bins[0]",
    "bins[1]",
    "items[0]",
    "items[1]",
    "items[2]",
    "items[3]",
    "items[4]",
  ]);
  // The room of one bin reads that bin and the capacity it shares; a task showing more is refused.
  assert.deepEqual(ask(gallery[0], { ask: "room", of: 2 }).reads, ["capacity", "bins[2]"]);
  assert.deepEqual(ask(gallery[5], { ask: "room", of: 0 }).reads, ["bins[0]"]);
  const shown = checkTask({
    solver: "bins",
    scene: gallery[6],
    question: { ask: "room", of: 0 },
    options: numbers(200, 0, 130, 70, 100),
    key: 0,
  });
  assert.equal(shown.length, 6);
  assert.equal(
    shown[0],
    "scene: items[0] is a fact the solver did not read; the task does not need it",
  );
});
