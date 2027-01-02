import assert from "node:assert/strict";
import { test } from "node:test";
import type { RectsScene } from "../src/kinds/rects.ts";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { unread } from "../src/solve/proof.ts";
import { type RectsQuestion, rectsSolver } from "../src/solve/rects.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("rects") as RectsScene[];
const answer = (scene: unknown, question: unknown) => {
  const proof = prove("rects", scene, question);
  return proof.proved ? proof.answer : proof;
};
const refused = (scene: unknown, question: unknown, givens?: unknown) => {
  try {
    prove("rects", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError, String(error));
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const numbers = (...ns: number[]) => ns.map((number) => ({ number }));

/** A rectangle cut in four, three areas shown: the fourth is fixed, no side is. */
const four = {
  kind: "rects",
  frame: [2, 2],
  unit: "cm",
  parts: [
    { at: [0, 0, 1, 1], name: "A", area: 6 },
    { at: [1, 0, 1, 1], name: "B", area: 12 },
    { at: [0, 1, 1, 1], name: "C", area: 10 },
    { at: [1, 1, 1, 1], name: "D" },
  ],
  facts: { widths: [2, 4], heights: [3, 5] },
};

/** A figure of a square of side 6 and one of side 2 at its foot. */
const steps = {
  kind: "rects",
  unit: "cm",
  parts: [
    { at: [0, 0, 2, 2], square: true },
    { at: [2, 1, 1, 1], square: true },
  ],
  marks: [
    { from: [0, 0], to: [2, 0], length: 6 },
    { from: [3, 1], to: [3, 2], length: 2 },
  ],
  facts: { widths: [3, 3, 2], heights: [4, 2] },
};

/** Two carpets of 16 on a floor of 36, 8 of it bare. */
const carpets = {
  kind: "rects",
  frame: [3, 3],
  overlap: true,
  unit: "m",
  parts: [
    { at: [0, 0, 2, 2], name: "A", area: 16 },
    { at: [1, 1, 2, 2], name: "B", area: 16 },
  ],
  whole: { area: 36, bare: 8 },
  facts: { widths: [2, 2, 2], heights: [2, 2, 2] },
};

/** A strip 4 high folded once from the right, its fold 2 long. */
const strip = {
  kind: "rects",
  frame: [4, 2],
  unit: "cm",
  folds: [{ edge: "right", depth: 1 }],
  marks: [
    { from: [3, 0], to: [4, 0], length: 2 },
    { from: [0, 0], to: [0, 2], length: 4 },
  ],
  perimeters: [26, null],
  facts: { widths: [3, 2, 2, 2], heights: [2, 2] },
};

/** The question each scene of the gallery is drawn for, and its answer. */
const asked: [number, RectsQuestion, number, object?][] = [
  [0, { ask: "value" }, 35],
  [1, { ask: "value" }, 30],
  [2, { ask: "value" }, 4],
  [3, { ask: "value" }, 56],
  [4, { ask: "value" }, 36],
  [5, { ask: "value" }, 12],
  [6, { ask: "value" }, 26],
  [7, { ask: "value" }, 6],
  [8, { ask: "value" }, 52],
  [9, { ask: "value" }, 3],
  [10, { ask: "value" }, 10],
  [11, { ask: "value" }, 84],
  [12, { ask: "value" }, 42],
  [13, { ask: "value" }, 54],
  [14, { ask: "value" }, 29],
  [15, { ask: "value" }, 34],
  [16, { ask: "value" }, 24],
  [17, { ask: "outline" }, 72],
  [18, { ask: "outline" }, 36],
  [19, { ask: "perimeter", of: "whole" }, 96],
  [20, { ask: "covered", exactly: 0 }, 28],
  [21, { ask: "value" }, 88],
  [22, { ask: "value" }, 54],
  [23, { ask: "value" }, 2800],
  [24, { ask: "equal-squares", want: "side" }, 12],
  [25, { ask: "equal-squares", want: "side" }, 12],
  [26, { ask: "largest-by-perimeter" }, 144, { perimeter: 48 }],
  [27, { ask: "value" }, 27],
  [28, { ask: "value" }, 6],
  // Two squares with as many ticks are equal, so each is half as wide as the one beside them.
  [29, { ask: "value" }, 16],
  [30, { ask: "value" }, 2800],
];

test("every scene of the gallery proves the answer of its question, reading every fact", () => {
  assert.equal(asked.length, gallery.length);
  for (const [i, question, number, givens] of asked) {
    const proof = prove("rects", gallery[i], question, givens);
    assert.deepEqual(proof.proved && proof.answer, { number }, `scene ${i}`);
    assert.deepEqual(unread(rectsSolver.facts(gallery[i]!), proof.reads), [], `scene ${i}`);
  }
});

test("full tasks of five options prove their keys under every order of the options", () => {
  const tasks = [
    [0, numbers(30, 35, 40, 45, 20), 1],
    [2, numbers(2, 4, 6, 8, 10), 1],
    [3, numbers(42, 49, 56, 63, 70), 2],
    [7, numbers(5, 6, 8, 9, 12), 1],
    [10, numbers(9, 10, 12, 14, 20), 1],
    [14, numbers(26, 27, 28, 29, 30), 3],
  ] as const;
  for (const [i, options, key] of tasks) {
    const task = { solver: "rects", scene: gallery[i], question: asked[i]![1], options, key };
    for (const turned of turns(task))
      assert.deepEqual(checkTask(turned), [], `scene ${i}: ${JSON.stringify(turned.options)}`);
  }
});

test("a part's area, a side, the whole and the largest part come from the labels alone", () => {
  assert.deepEqual(answer(four, { ask: "area", of: "D" }), { number: 20 });
  assert.deepEqual(answer(four, { ask: "area", of: 3 }), { number: 20 });
  assert.deepEqual(answer(four, { ask: "area", of: "whole" }), { number: 48 });
  assert.deepEqual(answer(four, { ask: "largest", by: "area" }), { text: "D" });
  assert.deepEqual(answer(four, { ask: "smallest", by: "area" }), { text: "A" });
  // Areas alone fix no side: a part twice as wide and half as high has the same area.
  const side = prove("rects", four, { ask: "width", of: "A" });
  assert.equal(side.proved, false);
  assert.equal(!side.proved && side.why, "the labels shown do not fix it");
  assert.deepEqual(unread(rectsSolver.facts(four as RectsScene), side.reads), []);
  const proof = prove("rects", four, { ask: "area", of: "D" });
  assert.deepEqual(proof.reads, [
    "frame",
    "parts[0].at",
    "parts[1].at",
    "parts[2].at",
    "parts[3].at",
    "parts[0].area",
    "parts[1].area",
    "parts[2].area",
  ]);
  const even = {
    ...four,
    parts: four.parts.map((p) => ({ ...p, area: 9 })),
    facts: { widths: [3, 3], heights: [3, 3] },
  };
  const tie = prove("rects", even, { ask: "largest", by: "area" });
  assert.equal(!tie.proved && tie.why, "A, B, C and D are as large as each other");
  const low = prove("rects", even, { ask: "smallest", by: "perimeter" });
  assert.equal(low.proved, false);
});

test("the figure's sides, its outline and area come from its marks and its squares", () => {
  assert.deepEqual(answer(steps, { ask: "outline" }), { number: 28 });
  assert.deepEqual(answer(steps, { ask: "area", of: "whole" }), { number: 40 });
  assert.deepEqual(answer(steps, { ask: "perimeter", of: "whole" }), { number: 28 });
  assert.deepEqual(answer(steps, { ask: "height", of: 1 }), { number: 2 });
  assert.deepEqual(answer(steps, { ask: "width", of: 0 }), { number: 6 });
  assert.deepEqual(answer(steps, { ask: "perimeter", of: 0 }), { number: 24 });
});

test("the floor covered once, twice or not at all comes from the areas shown", () => {
  assert.deepEqual(answer(carpets, { ask: "covered", exactly: 2 }), { number: 4 });
  assert.deepEqual(answer(carpets, { ask: "covered", exactly: 1 }), { number: 24 });
  assert.deepEqual(answer(carpets, { ask: "covered", exactly: 0 }), { number: 8 });
  assert.deepEqual(answer(carpets, { ask: "covered", least: 1 }), { number: 28 });
  // No length is shown, so the outline is not fixed: the same areas fit carpets long and thin.
  assert.equal(prove("rects", carpets, { ask: "outline" }).proved, false);
  const proof = prove("rects", carpets, { ask: "covered", least: 1 });
  assert.deepEqual(proof.reads, [
    "frame",
    "parts[0].at",
    "parts[1].at",
    "whole.area",
    "whole.bare",
  ]);
  const tie = prove("rects", carpets, { ask: "largest", by: "area" });
  assert.equal(!tie.proved && tie.why, "A and B are as large as each other");
});

test("each stage of a folded sheet has its size and perimeter fixed by the fold", () => {
  assert.deepEqual(answer(strip, { ask: "perimeter", stage: 2 }), { number: 22 });
  assert.deepEqual(answer(strip, { ask: "width", stage: 2 }), { number: 7 });
  assert.deepEqual(answer(strip, { ask: "height", stage: 1 }), { number: 4 });
  assert.deepEqual(answer(strip, { ask: "width", of: "whole" }), { number: 9 });
  assert.deepEqual(answer(strip, { ask: "area", of: "whole" }), { number: 36 });
  const proof = prove("rects", strip, { ask: "perimeter", stage: 2 });
  assert.deepEqual(proof.reads, ["frame", "folds", "marks[0].length", "perimeters[0]"]);
  // Without the height, the perimeter of the sheet fixes its width and height together, not apart.
  const low = { ...strip, marks: strip.marks.slice(0, 1) };
  assert.deepEqual(answer(low, { ask: "perimeter", stage: 2 }), { number: 22 });
  assert.equal(prove("rects", low, { ask: "width", stage: 2 }).proved, false);
});

test("a question the picture cannot answer is refused with its path", () => {
  const cases: [unknown, unknown, string, unknown?][] = [
    [four, { ask: "area", of: "D" }, "givens: must be an object", 3],
    [
      four,
      { ask: "volume" },
      "question.ask: must be one of value, area, perimeter, width, height, covered, outline, parts-perimeter, equal-squares, larger-by, largest, smallest, largest-by-perimeter, whole-sides",
    ],
    [four, { ask: "value" }, 'question.ask: value asks the "?" of the picture, and it shows none'],
    [
      gallery[0],
      { ask: "area", of: "A" },
      'parts[3].area: the picture asks "?" here; ask value, or show a number',
    ],
    [four, { ask: "area" }, 'question.of: name a part, or "whole"'],
    [four, { ask: "area", of: "E" }, "question.of: none of parts is labelled E"],
    [four, { ask: "area", of: 7 }, "question.of: there is no parts[7]"],
    [four, { ask: "perimeter", stage: 1 }, "question.stage: only a folded sheet has stages"],
    [strip, { ask: "perimeter", stage: 3 }, "question.stage: must be from 1 to 2"],
    [
      strip,
      { ask: "perimeter", stage: 1, of: "whole" },
      "question.of: a stage is the whole sheet as it lies then; leave of out",
    ],
    [
      strip,
      { ask: "area", stage: 1 },
      "question.ask: a stage has its perimeter, width and height asked",
    ],
    [
      strip,
      { ask: "area", of: 0 },
      'question.of: a folded sheet has no parts; ask of "whole" or of a stage',
    ],
    [four, { ask: "covered", least: 1 }, "question.ask: covered reads parts that overlap"],
    [
      carpets,
      { ask: "covered", least: 1, exactly: 1 },
      "question: covered takes exactly or least, one of them",
    ],
    [carpets, { ask: "covered", exactly: 3 }, "question.exactly: must be from 0 to 2"],
    [
      { ...carpets, frame: undefined, whole: undefined },
      { ask: "covered", exactly: 0 },
      "question.exactly: must be from 1 to 2",
    ],
    [carpets, { ask: "covered", least: 0 }, "question.least: must be from 1 to 2"],
    [
      four,
      { ask: "outline" },
      "question.ask: outline reads a figure or parts that overlap; of a frame, ask its perimeter",
    ],
    [four, { ask: "largest", by: "size" }, "question.by: must be area or perimeter"],
    [
      strip,
      { ask: "smallest", by: "perimeter" },
      "question.ask: smallest compares parts, and a folded sheet has none",
    ],
    [
      steps,
      { ask: "largest", by: "area" },
      "question.ask: largest answers with a part's name, and some parts have none",
    ],
  ];
  for (const [scene, question, problem, givens] of cases)
    assert.equal(refused(scene, question, givens)[0], problem, JSON.stringify(question));
  assert.equal(
    rectsSolver.check({ ask: "value" }, undefined, undefined)[0],
    "scene: value reads a scene of rects, and the task has none",
  );
});

test("the facts of a picture are the numbers it shows, never its question", () => {
  assert.deepEqual(rectsSolver.facts(gallery[2]!), [
    "parts[0].area",
    "parts[1].area",
    "whole.area",
    "whole.bare",
  ]);
  assert.deepEqual(rectsSolver.facts(gallery[13]!), ["perimeters[0]", "perimeters[2]"]);
  assert.deepEqual(rectsSolver.questions, [
    "value",
    "area",
    "perimeter",
    "width",
    "height",
    "covered",
    "outline",
    "parts-perimeter",
    "equal-squares",
    "larger-by",
    "largest",
    "smallest",
    "largest-by-perimeter",
    "whole-sides",
  ]);
});

/** n equal strips, one under another, that make a square; the first shows what `more` says. */
const strips = (n: number, k: number, more: object) => ({
  kind: "rects",
  frame: [n, n],
  parts: Array.from({ length: n }, (_, i) => ({
    at: [0, i, n, 1],
    twin: "a",
    ...(i === 0 ? more : {}),
  })),
  whole: { square: true },
  facts: { widths: Array(n).fill(k), heights: Array(n).fill(k) },
});

test("a square whole is found from the perimeter of one of its equal strips", () => {
  const three = strips(3, 3, { perimeter: 24 });
  assert.deepEqual(prove("rects", three, { ask: "perimeter", of: "whole" }), {
    proved: true,
    answer: { number: 36 },
    reads: [
      "frame",
      "whole.square",
      "parts[0].at",
      "parts[0].twin",
      "parts[1].at",
      "parts[1].twin",
      "parts[2].at",
      "parts[2].twin",
      "parts[0].perimeter",
    ],
  });
  assert.deepEqual(answer(three, { ask: "width", of: "whole" }), { number: 9 });
  assert.deepEqual(answer(strips(4, 6, { perimeter: 60 }), { ask: "perimeter", of: "whole" }), {
    number: 96,
  });
  assert.equal(
    prove("rects", { ...three, whole: undefined }, { ask: "perimeter", of: "whole" }).proved,
    false,
  );
  // From the square's area too, and back from the whole to a strip.
  const bare = strips(3, 3, {});
  const told = { ...bare, whole: { square: true, area: 81 } };
  assert.deepEqual(answer(told, { ask: "perimeter", of: 0 }), { number: 24 });
  const asks = { ...three, whole: { square: true, perimeter: "?" } };
  assert.deepEqual(answer(asks, { ask: "value" }), { number: 36 });
  for (const turned of turns({
    solver: "rects",
    scene: three,
    question: { ask: "perimeter", of: "whole" },
    options: numbers(36, 72, 24, 96, 81),
    key: 0,
  }))
    assert.deepEqual(checkTask(turned), []);
  // A strip of a square with side s, one of n, has the perimeter 2s + 2s/n and no other.
  for (let n = 2; n <= 6; n++)
    for (let k = 1; k <= 5; k++)
      assert.deepEqual(
        answer(strips(n, k, { perimeter: 2 * n * k + 2 * k }), { ask: "area", of: "whole" }),
        { number: (n * k) ** 2 },
      );
});

test("a square floor gives its height from its width", () => {
  const floor = {
    kind: "rects",
    frame: [4, 4],
    overlap: true,
    parts: [{ at: [1, 1, 2, 2], area: 30 }],
    marks: [{ from: [0, 0], to: [4, 0], length: 9 }],
    whole: { square: true },
    facts: { widths: [2, 3, 3, 1], heights: [2, 2, 3, 2] },
  };
  assert.deepEqual(answer(floor, { ask: "covered", exactly: 0 }), { number: 51 });
  assert.equal(
    prove("rects", { ...floor, whole: undefined }, { ask: "covered", exactly: 0 }).proved,
    false,
  );
});

/** A carpet 5 by 4 on a floor 8 by 6, or a pool in its path, by the lengths along the outline. */
const onFloor = (across: number[], down: number[]) => ({
  kind: "rects",
  frame: [across.length, down.length],
  overlap: true,
  unit: "m",
  parts: [{ at: [1, 1, across.length - 2, down.length - 2] }],
  facts: { widths: across, heights: down },
});

test("one part on a floor leaves the rest of it bare", () => {
  const across = [1, 1, 1, 1, 1, 1, 1, 1];
  const carpet = {
    ...onFloor(across, across.slice(2)),
    marks: [
      { from: [0, 6], to: [8, 6], length: 8 },
      { from: [8, 0], to: [8, 6], length: 6 },
      { from: [1, 0], to: [6, 0], length: 5 },
      { from: [0, 1], to: [0, 5], length: 4 },
    ],
    parts: [{ at: [1, 1, 5, 4] }],
  };
  const bare = prove("rects", carpet, { ask: "covered", exactly: 0 });
  assert.deepEqual(bare.proved && bare.answer, { number: 28 });
  assert.deepEqual(unread(rectsSolver.facts(carpet as unknown as RectsScene), bare.reads), []);
  assert.deepEqual(answer(carpet, { ask: "covered", exactly: 1 }), { number: 20 });
  const pool = {
    ...onFloor([1, 10, 1], [1, 6, 1]),
    marks: [
      ...[1, 10, 1].map((length, i) => ({ from: [i, 0], to: [i + 1, 0], length })),
      ...[1, 6, 1].map((length, i) => ({ from: [0, i], to: [0, i + 1], length })),
    ],
  };
  assert.deepEqual(answer(pool, { ask: "covered", exactly: 0 }), { number: 36 });
  assert.equal(
    refused(pool, { ask: "covered", least: 2 })[0],
    "question.least: must be from 1 to 1",
  );
});

/** One rectangle with no number, w by h. */
const fence = (w: number, h: number, more: object = {}) => ({
  kind: "rects",
  unit: "m",
  parts: [{ at: [0, 0, 3, 2], ...more }],
  facts: { widths: [w - 2, 1, 1], heights: [h - 1, 1] },
});

test("largest-by-perimeter is what trying every whole side gives", () => {
  const ask = { ask: "largest-by-perimeter" };
  assert.deepEqual(prove("rects", fence(10, 5), ask, { perimeter: 30 }), {
    proved: true,
    answer: { number: 56 },
    reads: ["parts[0].at"],
  });
  for (const perimeter of [10, 12, 14, 30, 36, 38, 100, 502, 9998, 10000]) {
    let best = 0;
    for (let w = 1; 2 * w < perimeter; w++) best = Math.max(best, w * (perimeter / 2 - w));
    const proof = prove("rects", fence(3, perimeter / 2 - 3), ask, { perimeter });
    assert.deepEqual(proof.proved && proof.answer, { number: best }, String(perimeter));
  }
  const least = {
    kind: "rects",
    parts: [{ at: [0, 0, 1, 1] }],
    facts: { widths: [1], heights: [1] },
  };
  assert.deepEqual(rectsSolver.check(ask, { perimeter: 4 }, least as unknown as RectsScene), []);
  assert.deepEqual(
    rectsSolver.solve(
      least as unknown as RectsScene,
      { ask: "largest-by-perimeter" },
      { perimeter: 4 },
    ),
    { proved: true, answer: { number: 1 }, reads: ["parts[0].at"] },
  );
});

test("largest-by-perimeter is refused for any scene but one bare rectangle of that perimeter", () => {
  const ask = { ask: "largest-by-perimeter" };
  const cases: [unknown, unknown, string][] = [
    [fence(10, 5), undefined, 'givens: must tell the perimeter, as {"perimeter": 30}'],
    [fence(10, 5), {}, "givens.perimeter: must be a whole number"],
    [fence(10, 5), { perimeter: 2 }, "givens.perimeter: must be from 4 to 10000"],
    [
      fence(10, 5),
      { perimeter: 31 },
      "givens.perimeter: 31 is odd, and whole sides make an even perimeter",
    ],
    [
      fence(10, 5),
      { perimeter: 32 },
      "facts: make a rectangle of perimeter 30, and givens.perimeter is 32",
    ],
    [
      fence(10, 5),
      { perimeter: 30, area: 5 },
      "givens.area: not a member of the givens of largest-by-perimeter",
    ],
    [
      fence(10, 5, { area: 50 }),
      { perimeter: 30 },
      "parts[0].area: largest-by-perimeter reads a rectangle with no number; leave it out",
    ],
    [
      { ...fence(10, 5), whole: { perimeter: 30 } },
      { perimeter: 30 },
      "whole.perimeter: largest-by-perimeter reads a rectangle with no number; leave it out",
    ],
    [
      {
        ...fence(9, 9),
        parts: [{ at: [0, 0, 2, 2], square: true }],
        facts: { widths: [8, 1], heights: [8, 1] },
      },
      { perimeter: 36 },
      "parts[0].square: tells the shape the question asks for; leave it out",
    ],
    [
      steps,
      { perimeter: 28 },
      "scene: largest-by-perimeter reads one rectangle, a part with no frame",
    ],
    [
      strip,
      { perimeter: 26 },
      "scene: largest-by-perimeter reads one rectangle, a part with no frame",
    ],
  ];
  for (const [scene, givens, problem] of cases)
    assert.deepEqual(refused(scene, ask, givens), [problem]);
  assert.equal(
    refused(fence(10, 5), { ask: "area", of: 0 }, { perimeter: 30 })[0],
    "givens.perimeter: not a member of the givens of this solver, which takes none",
  );
  assert.deepEqual(rectsSolver.check(ask, { perimeter: 30 }, undefined), [
    "scene: largest-by-perimeter reads a scene of rects, and the task has none",
  ]);
});
