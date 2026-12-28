import assert from "node:assert/strict";
import { test } from "node:test";
import type { RectsScene } from "../src/kinds/rects.ts";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { rectsSolver } from "../src/solve/rects.ts";
import { turns } from "./uses.ts";

const answer = (scene: unknown, question: unknown, givens?: unknown) => {
  const proof = prove("rects", scene, question, givens);
  return proof.proved ? proof.answer : proof.why;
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
const proves = (scene: unknown, question: unknown, givens: unknown, options: object[], key = 0) => {
  const task = { solver: "rects", scene, question, givens, options, key };
  for (const turned of turns(task)) assert.deepEqual(checkTask(turned), []);
};
type At = [number, number, number, number];
const each = (n: number, value: number) => Array<number>(n).fill(value);
const mark = (from: number[], to: number[], length: number) => ({ from, to, length });
const open = "the labels shown do not fix it";

/** A frame 26 by 10 with one cut across. */
const cloth = {
  kind: "rects",
  unit: "cm",
  frame: [10, 4],
  parts: [{ at: [0, 0, 4, 4] }, { at: [4, 0, 6, 4], name: "B" }],
  marks: [mark([0, 0], [10, 0], 26), mark([0, 0], [0, 4], 10)],
  facts: { widths: [2, 2, 2, 2, 3, 3, 3, 3, 3, 3], heights: [2, 2, 3, 3] },
};
/** Six pieces of a felt 32 long, one cut along it and two across. */
const felt = {
  kind: "rects",
  unit: "cm",
  frame: [8, 5],
  parts: [
    [0, 0, 2, 2],
    [2, 0, 3, 2],
    [5, 0, 3, 2],
    [0, 2, 2, 3],
    [2, 2, 3, 3],
    [5, 2, 3, 3],
  ].map((at) => ({ at })),
  marks: [mark([0, 0], [8, 0], 32)],
  facts: { widths: each(8, 4), heights: each(5, 4) },
};
/** Two mats, squares with sides 9 and 7, one partly over the other. */
const mats = {
  kind: "rects",
  overlap: true,
  parts: [
    { at: [0, 0, 4, 4], square: true, name: "A" },
    { at: [2, 2, 4, 4], square: true, name: "B" },
  ],
  marks: [mark([0, 0], [4, 0], 9), mark([2, 6], [6, 6], 7)],
  facts: { widths: [2, 2, 2, 3, 1, 1], heights: [2, 2, 2, 3, 1, 1] },
};
const sheet = (parts: At[], widths: number[], heights: number[], marks: object[] = []) => ({
  kind: "rects",
  parts: parts.map((at) => ({ at })),
  ...(marks.length > 0 ? { marks } : {}),
  facts: { widths, heights },
});
const cornerMarks = [
  mark([0, 0], [3, 0], 45),
  mark([0, 0], [0, 5], 75),
  mark([7, 3], [7, 5], 30),
  mark([0, 5], [7, 5], 105),
];
/** A figure with a corner: 45 by 75, and 60 by 30 beside it at its foot. */
const corner = sheet(
  [
    [0, 0, 3, 5],
    [3, 3, 4, 2],
  ],
  each(7, 15),
  each(5, 15),
  cornerMarks,
);

test("parts-perimeter adds up the perimeters of all the parts, a cut twice", () => {
  const ask = { ask: "parts-perimeter" };
  proves(cloth, ask, undefined, numbers(92, 72, 82, 62, 112));
  const square = {
    kind: "rects",
    frame: [4, 4],
    whole: { square: true },
    parts: [
      [0, 0, 1, 2],
      [1, 0, 3, 2],
      [0, 2, 1, 2],
      [1, 2, 3, 2],
    ].map((at) => ({ at })),
    marks: [mark([0, 0], [4, 0], 24)],
    facts: { widths: each(4, 6), heights: each(4, 6) },
  };
  proves(square, ask, undefined, numbers(192, 96, 144, 120, 168));
  // A figure with no frame: 2 × (45 + 75) and 2 × (60 + 30).
  const { marks: _, ...bare } = corner;
  const marked = [cornerMarks[0]!, cornerMarks[1]!, cornerMarks[2]!, mark([3, 5], [7, 5], 60)];
  proves({ ...bare, marks: marked }, ask, undefined, numbers(420, 360, 390, 240, 180));
  assert.equal(answer(felt, ask), open);
});

test("parts-perimeter is refused for one part, parts that overlap, a sheet that folds and a ?", () => {
  const ask = { ask: "parts-perimeter" };
  const one = sheet([[0, 0, 2, 1]], [3, 4], [5]);
  const strip = {
    kind: "rects",
    frame: [4, 2],
    folds: [{ edge: "right", depth: 1 }],
    facts: { widths: each(4, 2), heights: [2, 2] },
  };
  const asking = { ...cloth, parts: [cloth.parts[0], { ...cloth.parts[1], perimeter: "?" }] };
  asking.marks = [...cloth.marks.slice(1), mark([0, 0], [4, 0], 8), mark([4, 0], [10, 0], 18)];
  const cases: [unknown, string][] = [
    [one, "scene: parts-perimeter adds up two parts or more, and there is one"],
    [mats, "scene: parts-perimeter reads a frame or a figure cut into parts, no overlap"],
    [strip, "scene: parts-perimeter reads a frame or a figure cut into parts, no folds"],
    [asking, 'parts[1].perimeter: the picture asks "?" here; ask value, or show a number'],
  ];
  for (const [scene, problem] of cases) assert.deepEqual(refused(scene, ask), [problem]);
  // A number the answer does not need is a fact no read covers.
  const more = { ...cloth, whole: { area: 260 } };
  const options = numbers(92, 72, 82, 62, 112);
  assert.deepEqual(checkTask({ solver: "rects", scene: more, question: ask, options, key: 0 }), [
    "scene: whole.area is a fact the solver did not read; the task does not need it",
  ]);
});

test("the sum of the parts' perimeters, told, gives a side or a perimeter back", () => {
  const givens = { "parts-perimeter": 248 };
  const height = { ask: "height", of: "whole" };
  proves(felt, height, givens, numbers(20, 30, 38, 92, 120));
  assert.equal(answer(felt, height), open);
  assert.equal(answer(felt, height, {}), open);
  assert.deepEqual(answer(felt, { ask: "perimeter", of: "whole" }, givens), { number: 104 });
  assert.equal(answer(felt, { ask: "height", of: 0 }, givens), open);
  // The reads name the scene alone, never the givens.
  assert.ok(prove("rects", felt, height, givens).reads.every((r) => !r.startsWith("givens")));
  // A part of a figure: the sum less what the marks tell is its share.
  const { marks: _, ...bare } = corner;
  const known = { ...bare, marks: [cornerMarks[0]!, cornerMarks[1]!, mark([3, 5], [7, 5], 60)] };
  const part = { ask: "height", of: 1 };
  assert.deepEqual(answer(known, part, { "parts-perimeter": 420 }), { number: 30 });
  assert.deepEqual(
    answer(
      { ...bare, marks: [cornerMarks[0]!, cornerMarks[1]!, cornerMarks[2]!] },
      { ask: "width", of: 1 },
      { "parts-perimeter": 420 },
    ),
    { number: 60 },
  );
});

test("the given parts-perimeter is refused where the facts, the answer or the scene leave it no place", () => {
  const height = { ask: "height", of: "whole" };
  const path = "givens.parts-perimeter";
  const told = (sum: unknown) => ({ "parts-perimeter": sum });
  const cases: [unknown, unknown, unknown, string][] = [
    [
      felt,
      height,
      told(250),
      `${path}: is 250, and the facts make the perimeters of the parts 248`,
    ],
    [felt, height, told(3), `${path}: must be from 4 to 10000`],
    [felt, height, told(10001), `${path}: must be from 4 to 10000`],
    [felt, height, told("248"), `${path}: must be a whole number`],
    [
      felt,
      { ask: "width", of: "whole" },
      told(248),
      `${path}: the labels shown fix the answer without it; leave it out`,
    ],
    [
      sheet([[0, 0, 2, 1]], [3, 4], [5]),
      height,
      told(24),
      `${path}: parts-perimeter adds up two parts or more, and there is one`,
    ],
    [
      mats,
      height,
      told(64),
      `${path}: parts-perimeter reads a frame or a figure cut into parts, no overlap`,
    ],
    [
      felt,
      height,
      { ...told(248), perimeter: 104 },
      "givens.perimeter: not a member of the givens of height",
    ],
    [
      felt,
      { ask: "area", of: "whole" },
      told(248),
      `${path}: not a member of the givens of this solver, which takes none`,
    ],
  ];
  for (const [scene, question, givens, problem] of cases)
    assert.deepEqual(refused(scene, question, givens), [problem]);
  const strip = {
    kind: "rects",
    frame: [4, 2],
    folds: [{ edge: "right", depth: 1 }],
    facts: { widths: each(4, 2), heights: [2, 2] },
  };
  assert.deepEqual(refused(strip, { ask: "height", stage: 1 }, told(24)), [
    `${path}: a stage of a folded sheet has no parts`,
  ]);
});

test("larger-by takes one area from the other, whatever the shared place", () => {
  const ask = { ask: "larger-by", a: "A", b: "B" };
  proves(mats, ask, undefined, numbers(32, 2, 16, 81, 28));
  // Areas shown, on a floor, by index.
  const rug = {
    ...mats,
    frame: [7, 6],
    marks: undefined,
    parts: [
      { at: [0, 0, 4, 4], area: 81 },
      { at: [2, 2, 4, 4], area: 49 },
    ],
    facts: { ...mats.facts, widths: [...mats.facts.widths, 3] },
  };
  const { marks, ...floor } = rug;
  assert.equal(marks, undefined);
  assert.deepEqual(answer(floor, { ask: "larger-by", a: 0, b: 1 }), { number: 32 });
  assert.equal(answer({ ...mats, marks: [mats.marks[0]] }, ask), open);
  const apart = {
    ...mats,
    parts: [mats.parts[0], { ...mats.parts[1], at: [4, 0, 2, 2] }],
    marks: [mats.marks[0], mark([4, 0], [6, 0], 7)],
    facts: { widths: [2, 2, 2, 3, 3, 4], heights: [3, 4, 1, 1] },
  };
  const cases: [unknown, object, string][] = [
    [mats, { a: "B", b: "A" }, "question.a: covers 49 and b 81; a is the larger one"],
    [mats, { a: "A", b: 0 }, "question.b: names the part a names; larger-by compares two"],
    [mats, { a: "A", b: "C" }, "question.b: none of parts is labelled C"],
    [mats, { a: "whole", b: "B" }, "question.a: none of parts is labelled whole"],
    [apart, {}, "parts: lie apart, and larger-by reads two that share a place"],
    [
      { ...cloth, parts: [{ ...cloth.parts[0], name: "A" }, cloth.parts[1]] },
      {},
      "scene: larger-by reads two parts that share a place; give overlap: true",
    ],
  ];
  for (const [scene, more, problem] of cases)
    assert.deepEqual(refused(scene, { ...ask, ...more }), [problem]);
  const three = { ...mats, parts: [...mats.parts, { at: [4, 0, 2, 3], name: "C" }] };
  assert.deepEqual(refused(three, ask), [
    "parts: larger-by compares the two parts of a scene, and there are 3",
  ]);
  // Two alike: neither is the larger.
  const twins = mats.parts.map((p) => ({ ...p, twin: "a" }));
  const same = { ...mats, parts: twins, marks: [mats.marks[0]] };
  same.facts = { widths: [2, 2, 2, 3, 2, 2], heights: [2, 2, 2, 3, 2, 2] };
  assert.deepEqual(refused(same, ask), ["question.a: covers 81 and b 81; a is the larger one"]);
});

test("a fence by a wall encloses the most that trying every depth gives", () => {
  const ask = { ask: "largest-by-perimeter" };
  const bare = (width: number, depth: number) => sheet([[0, 0, 2, 1]], [1, width - 1], [depth]);
  proves(bare(8, 12), ask, { fence: 32, wall: true }, numbers(128, 64, 112, 256, 120));
  for (const fence of [4, 5, 6, 7, 9, 31, 33, 34, 35, 9999, 10000]) {
    let best = 0;
    for (let d = 1; 2 * d < fence; d++) best = Math.max(best, d * (fence - 2 * d));
    assert.deepEqual(answer(bare(fence - 2, 1), ask, { fence, wall: true }), { number: best });
  }
  const least = sheet([[0, 0, 1, 1]], [1], [1]) as unknown as RectsScene;
  const proof = rectsSolver.solve(least, { ask: "largest-by-perimeter" }, { fence: 3, wall: true });
  assert.deepEqual(proof.proved && proof.answer, { number: 1 });
  const cases: [unknown, unknown, string][] = [
    [
      bare(8, 12),
      { fence: 34, wall: true },
      "facts: make a width and two heights of 32 together, and givens.fence is 34",
    ],
    [bare(8, 12), { fence: 2, wall: true }, "givens.fence: must be from 3 to 10000"],
    [
      bare(8, 12),
      { fence: 32 },
      "givens.wall: must be true beside a fence; with no wall, give the perimeter",
    ],
    [bare(8, 12), { wall: true }, "givens.fence: must be a whole number"],
    [
      bare(8, 12),
      { fence: 32, wall: true, perimeter: 40 },
      "givens.perimeter: not a member of the givens of largest-by-perimeter by a wall",
    ],
  ];
  for (const [scene, givens, problem] of cases)
    assert.deepEqual(refused(scene, ask, givens), [problem]);
});

test("equal-squares gives the side and the count of the largest squares of a sheet", () => {
  const side = { ask: "equal-squares", want: "side" };
  const count = { ask: "equal-squares", want: "count" };
  const paper = sheet([[0, 0, 4, 3]], each(4, 27), each(3, 20), [
    mark([0, 0], [4, 0], 108),
    mark([0, 0], [0, 3], 60),
  ]);
  proves(paper, side, undefined, numbers(12, 6, 24, 60, 48));
  proves(paper, count, undefined, numbers(45, 180, 12, 14, 540));
  proves(corner, side, undefined, numbers(15, 5, 30, 45, 3));
  proves(corner, count, undefined, numbers(23, 207, 35, 46, 25));
  // Of a frame cut into parts, the outline alone.
  assert.deepEqual(answer(cloth, side), { number: 2 });
  assert.deepEqual(answer(cloth, count), { number: 65 });
  // Three sides of a step leave the fourth open.
  assert.equal(answer({ ...corner, marks: cornerMarks.slice(0, 3) }, side), open);
  const long = sheet(
    [[0, 0, 2, 1]],
    [100, 101],
    [100],
    [mark([0, 0], [2, 0], 201), mark([0, 0], [0, 1], 100)],
  );
  assert.deepEqual(answer(long, side), { number: 1 });
  assert.equal(answer(long, count), "the count is 20100, over 10000");
});

test("equal-squares is what laying squares of every side by hand gives", () => {
  /** byHand lays squares on a set of unit squares, each with its corner at the first bare one. */
  const byHand = (blocks: At[]) => {
    const cells = new Set<string>();
    for (const [x, y, w, h] of blocks)
      for (let r = y; r < y + h; r++) for (let c = x; c < x + w; c++) cells.add(`${r},${c}`);
    const sorted = [...cells]
      .map((k) => k.split(",").map(Number) as [number, number])
      .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    for (let side = 12; ; side--) {
      const bare = new Set(cells);
      let laid = 0;
      const fits = sorted.every(([r, c]) => {
        if (!bare.has(`${r},${c}`)) return true;
        laid++;
        for (let i = 0; i < side * side; i++)
          if (!bare.delete(`${r + Math.floor(i / side)},${c + (i % side)}`)) return false;
        return true;
      });
      if (fits) return { side, count: laid };
    }
  };
  const plans: At[][] = [
    [
      [0, 0, 2, 1],
      [1, 1, 2, 1],
    ],
    [
      [0, 0, 1, 2],
      [1, 1, 2, 1],
    ],
    [
      [1, 0, 1, 1],
      [0, 1, 3, 1],
    ],
    [
      [0, 0, 2, 1],
      [1, 1, 2, 1],
      [0, 2, 3, 1],
    ],
    [
      [0, 0, 1, 3],
      [1, 0, 2, 1],
      [1, 2, 1, 1],
    ],
  ];
  const sizes = [1, 2, 4];
  let larger = 0;
  let round = 0;
  for (const plan of plans)
    for (const a of sizes)
      for (const b of sizes)
        for (const c of sizes) {
          round++;
          const widths = [a, b, a];
          const heights = [c, sizes[round % 3]!, c];
          const across = Math.max(...plan.map((p) => p[0] + p[2]));
          const down = Math.max(...plan.map((p) => p[1] + p[3]));
          const at = (of: number[], from: number, n: number) =>
            of.slice(from, from + n).reduce((s, v) => s + v, 0);
          const true_ = plan.map(
            ([x, y, w, h]): At => [
              at(widths, 0, x),
              at(heights, 0, y),
              at(widths, x, w),
              at(heights, y, h),
            ],
          );
          // Every edge of the outline marked, a gap at a time: more than a picture has room for.
          const scene = sheet(plan, widths.slice(0, across), heights.slice(0, down));
          const on = (x: number, y: number) =>
            plan.some(([px, py, w, h]) => x >= px && x < px + w && y >= py && y < py + h);
          const marks: object[] = [];
          for (let x = 0; x < across; x++) {
            const y = [0, 1, 2, 3].find((j) => on(x, j))!;
            marks.push(mark([x, y], [x + 1, y], widths[x]!));
          }
          for (let y = 0; y < down; y++) {
            const x = [0, 1, 2, 3].find((i) => on(i, y))!;
            marks.push(mark([x, y], [x, y + 1], heights[y]!));
          }
          const read = { ...scene, marks } as unknown as RectsScene;
          const want = byHand(true_);
          for (const [member, number] of Object.entries(want)) {
            const question = { ask: "equal-squares" as const, want: member as "side" };
            assert.deepEqual(rectsSolver.check(question, undefined, read), []);
            const proof = rectsSolver.solve(read, question, undefined);
            assert.deepEqual(
              proof.proved && proof.answer,
              { number },
              JSON.stringify([plan, widths, heights, member]),
            );
          }
          const sides = true_.flat();
          const shared = sides.reduce((p, q) => {
            let [u, v] = [p, q];
            while (v > 0) [u, v] = [v, u % v];
            return u;
          });
          if (want.side > shared) larger++;
        }
  // Squares that pass a step of the outline are found, not the shared number of the sides alone.
  assert.ok(larger > 0);
});

test("equal-squares is refused but for one flat sheet with no hole", () => {
  const side = { ask: "equal-squares", want: "side" };
  const ring = sheet(
    [
      [0, 0, 3, 1],
      [0, 1, 1, 1],
      [2, 1, 1, 1],
      [0, 2, 3, 1],
    ],
    [2, 2, 2],
    [2, 2, 2],
  );
  const five = sheet(
    [0, 1, 2, 3, 4].map((x): At => [x, 0, 1, x + 1]),
    each(5, 2),
    each(5, 2),
  );
  const strip = {
    kind: "rects",
    frame: [4, 2],
    folds: [{ edge: "right", depth: 1 }],
    facts: { widths: each(4, 2), heights: [2, 2] },
  };
  const cases: [unknown, unknown, string][] = [
    [ring, side, "parts: leave a hole between them; equal-squares reads a figure with none"],
    [five, side, "parts: equal-squares reads a figure of at most 4 parts"],
    [
      sheet([[0, 0, 2, 1]], [5, 7], [12], [mark([0, 0], [2, 0], 12), mark([0, 0], [0, 1], 12)]),
      side,
      "facts: make the sheet a square itself, and there is no cut",
    ],
    [mats, side, "overlap: equal-squares cuts one flat sheet, a frame or a figure of parts"],
    [strip, side, "folds: equal-squares cuts one flat sheet, a frame or a figure of parts"],
    [
      corner,
      { ask: "equal-squares" },
      "question.want: must be side, how long a square is, or count, how many there are",
    ],
    [
      { ...corner, marks: [...cornerMarks.slice(0, 3), { ...cornerMarks[3], length: "?" }] },
      side,
      'marks[3].length: the labels shown do not fix the "?"; show one more length or area',
    ],
  ];
  for (const [scene, question, problem] of cases)
    assert.deepEqual(refused(scene, question), [problem]);
});
