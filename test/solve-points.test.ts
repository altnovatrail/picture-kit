import assert from "node:assert/strict";
import { test } from "node:test";
import { SceneError } from "../src/render.ts";
import { countfigSolver } from "../src/solve/countfig.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { unread } from "../src/solve/proof.ts";
import { turns } from "./uses.ts";

type Place = [number, number];
const field = (columns: number, rows: number) => ({
  kind: "dotgrid",
  lattice: "square",
  columns,
  rows,
});
/** figure is a scene of countfig of points, each by its letter, and lines between two letters, "AB". */
const figure = (points: Record<string, readonly number[]>, lines: string[], more: object = {}) => ({
  kind: "countfig",
  points: Object.entries(points).map(([name, at]) => ({ name, at })),
  segments: lines.map((l) => [...l]),
  dots: true,
  ...more,
});
const number = (scene: unknown, question: object) => {
  const proof = prove("countfig", scene, question);
  return proof.proved && "number" in proof.answer ? proof.answer.number : assert.fail("no number");
};
const refused = (scene: unknown, question: object) => {
  try {
    prove("countfig", scene, question);
  } catch (error) {
    assert.ok(error instanceof SceneError, String(error));
    return [...error.problems];
  }
  return assert.fail("the question was not refused");
};

function chosen<T>(list: readonly T[], k: number): T[][] {
  if (k === 0) return [[]];
  return list.flatMap((x, i) => chosen(list.slice(i + 1), k - 1).map((rest) => [x, ...rest]));
}
const cross = ([a, b]: Place, [c, d]: Place, [e, f]: Place) =>
  (c - a) * (f - b) - (d - b) * (e - a);
const far = ([a, b]: Place, [c, d]: Place) => (a - c) ** 2 + (b - d) ** 2;
/** right tells whether the angle at b is right, in whole numbers. */
const right = (a: Place, b: Place, c: Place) => far(a, b) + far(b, c) === far(a, c);
const level = ([a, b]: Place, [c, d]: Place) => a === c || b === d;

test("figures with their corners on a field of dots are those tried one by one", () => {
  const ask = "count-on-dots";
  const sorts: [object, number, number, number][] = [
    // 3 by 3 dots, 4 columns of 3 rows, 4 by 4.
    [{}, 6, 10, 20],
    [{ shape: "square" }, 6, 10, 20],
    [{ shape: "triangle" }, 76, 200, 516],
    [{ shape: "right-triangle", stand: "straight" }, 36, 72, 144],
    [{ shape: "rectangle" }, 10, 20, 44],
    [{ shape: "rectangle", stand: "straight" }, 9, 18, 36],
    [{ shape: "two-equal" }, 36, 68, 148],
  ];
  for (const [more, ...counts] of sorts)
    for (const [i, scene] of [field(3, 3), field(4, 3), field(4, 4)].entries())
      assert.equal(number(scene, { ask, ...more }), counts[i], JSON.stringify(more));
  for (const [columns, rows] of [
    [2, 2],
    [2, 5],
    [5, 3],
    [5, 5],
    [7, 4],
  ] as const) {
    const points = Array.from(
      { length: columns * rows },
      (_, i): Place => [i % columns, Math.floor(i / columns)],
    );
    const count = { triangle: 0, "two-equal": 0, "right-triangle": 0, rectangle: 0, straight: 0 };
    for (const [a, b, c] of chosen(points, 3) as [Place, Place, Place][]) {
      if (cross(a, b, c) === 0) continue;
      count.triangle++;
      if (new Set([far(a, b), far(b, c), far(c, a)]).size < 3) count["two-equal"]++;
      const turns3 = [
        [a, b, c],
        [b, c, a],
        [c, a, b],
      ] as const;
      if (turns3.some(([p, q, r]) => right(p, q, r) && level(p, q) && level(q, r)))
        count["right-triangle"]++;
    }
    if (points.length <= 25)
      for (const [a, b, c, d] of chosen(points, 4) as [Place, Place, Place, Place][]) {
        const order = [
          [a, b, c, d],
          [a, b, d, c],
          [a, c, b, d],
        ].find(([p, q, r, s]) => right(p!, q!, r!) && right(q!, r!, s!) && right(r!, s!, p!));
        if (!order) continue;
        count.rectangle++;
        if (level(order[0]!, order[1]!)) count.straight++;
      }
    const scene = field(columns, rows);
    const of = `${columns} by ${rows}`;
    assert.equal(number(scene, { ask, shape: "triangle" }), count.triangle, of);
    assert.equal(number(scene, { ask, shape: "two-equal" }), count["two-equal"], of);
    const straight = { ask, stand: "straight" };
    assert.equal(number(scene, { ...straight, shape: "right-triangle" }), count["right-triangle"]);
    if (points.length > 25) continue;
    assert.equal(number(scene, { ask, shape: "rectangle" }), count.rectangle, of);
    assert.equal(number(scene, { ...straight, shape: "rectangle" }), count.straight, of);
  }
});

test("a sort of figures on dots that cannot be counted is refused", () => {
  const ask = "count-on-dots";
  const problems = (more: object) => refused(field(3, 3), { ask, ...more });
  assert.deepEqual(problems({ shape: "circle" }), [
    "question.shape: must be one of square, rectangle, triangle, two-equal, right-triangle",
  ]);
  for (const shape of ["triangle", "two-equal"])
    assert.deepEqual(problems({ shape, stand: "straight" }), [
      `question.stand: ${shape} counts triangles however they stand; leave it out`,
    ]);
  assert.deepEqual(problems({ shape: "right-triangle" }), [
    'question.stand: must be "straight"; right-triangle counts only those with a short side along a row and the other along a column',
  ]);
  assert.deepEqual(problems({ shape: "rectangle", stand: "slanting" }), [
    'question.stand: must be "straight", or left out where slanting rectangles count',
  ]);
  assert.deepEqual(problems({ stand: "slanting" }), [
    'question.stand: must be "straight", or left out where slanting squares count',
  ]);
});

const star = figure(
  {
    ...{ A: [7.98, 0.04], B: [12.75, 14.7], C: [15.69, 5.64], D: [3.22, 14.7], E: [0.27, 5.64] },
    ...{ F: [10.93, 9.1], G: [7.98, 11.24], H: [5.04, 9.1], J: [9.8, 5.64], K: [6.16, 5.64] },
  },
  ["AB", "CD", "BE", "DA", "EC"],
);
const byPoints = { ask: "count-by-points" };

/** Triangle paper of side 4: a row of one point, then of two, to one of five. */
function paper(): object {
  const names = "ABCDEFGHJKLMNPQ";
  const name = (r: number, c: number) => names[(r * (r + 1)) / 2 + c]!;
  const points: Record<string, Place> = {};
  const lines: string[] = [];
  for (let r = 0; r < 5; r++)
    for (let c = 0; c <= r; c++)
      points[name(r, c)] = [6 + 3 * c - 1.5 * r, Math.round(26 * r) / 10];
  for (let k = 0; k < 4; k++)
    lines.push(
      name(k + 1, 0) + name(k + 1, k + 1),
      name(k, k) + name(4, k),
      name(k, 0) + name(4, 4 - k),
    );
  return figure(points, lines);
}

test("triangles at any three points of a figure are all threes but those on one line", () => {
  assert.equal(number(star, byPoints), 100);
  assert.equal(number(star, { ask: "count-triangles" }), 10);
  // Every point of the star is an end or a crossing, so it shows with no dots too.
  assert.equal(number({ ...star, dots: false }, byPoints), 100);
  const two = { A: [0, 0], B: [4, 0], C: [8, 0], D: [12, 0], E: [2, 8], F: [6, 8], G: [11, 8] };
  assert.equal(number(figure(two, ["AD", "EG"]), byPoints), 30);
  const arms = {
    ...{ O: [0, 12], A: [3, 12], B: [6, 12], C: [9, 12], D: [12, 12] },
    ...{ E: [0, 9], F: [0, 6], G: [0, 3] },
  };
  assert.equal(number(figure(arms, ["OD", "OG"]), byPoints), 42);
  const sides = {
    ...{ A: [6, 3], B: [3, 9], C: [5, 14], D: [10, 14], E: [15, 14] },
    ...{ F: [10, 2], G: [12, 5], H: [14, 8], J: [16, 11] },
  };
  assert.equal(number(figure(sides, ["AB", "CE", "FJ"]), byPoints), 79);
  assert.equal(number(paper(), byPoints), 407);
  // Points of squared paper on no line of their own, whose straight threes whole numbers tell.
  for (const [dx, dy] of [
    [3, 7],
    [5, 2],
    [4, 5],
  ] as const) {
    const points: Record<string, Place> = {};
    for (let i = 0; i < 12; i++) {
      const at: Place = [3 * ((i * dx) % 5), 3 * ((i * dy + Math.floor(i / 5)) % 5)];
      if (!Object.values(points).some((p) => far(p, at) === 0)) points["ABCDEFGHJKLM"[i]!] = at;
    }
    points.N = [18, 0];
    points.P = [18, 3];
    const places = Object.values(points);
    const straight = chosen(places, 3).filter(([a, b, c]) => cross(a!, b!, c!) === 0).length;
    const k = places.length;
    assert.ok(straight > 0);
    assert.equal(number(figure(points, ["NP"]), byPoints), (k * (k - 1) * (k - 2)) / 6 - straight);
  }
});

test("a full task of points reads every point and line, and its key holds under every order", () => {
  const task = {
    solver: "countfig",
    scene: star,
    question: byPoints,
    options: [10, 100, 115, 120, 600].map((n) => ({ number: n })),
    key: 1,
  };
  for (const turned of turns(task)) assert.deepEqual(checkTask(turned), []);
  // A point on no line counts, and is read.
  const lone = figure({ A: [0, 0], B: [5, 0], C: [0, 5] }, ["AB"]);
  const proof = prove("countfig", lone, byPoints);
  assert.deepEqual(proof.proved && proof.answer, { number: 1 });
  assert.deepEqual(unread(countfigSolver.facts(lone as never), proof.reads), []);
  assert.ok(proof.reads.includes("points[2]"));
});

test("a point near a line of two others is on it, or off it in plain sight, or refused", () => {
  // B stands off the line from A to C, drawn nowhere, by so much; the picture has 24 pixels a unit.
  const near = (off: number) =>
    figure({ A: [0, 0], B: [10, off], C: [20, 0], D: [0, 10], E: [5, 10] }, ["DE"]);
  assert.equal(number(near(0), byPoints), 9);
  assert.equal(number(near(0.02), byPoints), 9);
  assert.equal(number(near(0.38), byPoints), 10);
  for (const off of [0.03, 0.37])
    assert.deepEqual(refused(near(off), byPoints), [
      "points[1]: B stands so near the straight line from A to C that the three look like one line; put it on that line or farther from it",
    ]);
});

test("points that the picture does not show, a shaded shape and another kind are refused", () => {
  const passed = figure({ A: [0, 0], B: [5, 0], C: [10, 0], D: [0, 8] }, ["AC", "AD"]);
  assert.equal(number(passed, byPoints), 3);
  assert.equal(number({ ...passed, dots: false, letters: true }, byPoints), 3);
  assert.deepEqual(refused({ ...passed, dots: false }, byPoints), [
    "points[1]: a line only passes B, and nothing shows the point; set dots to true",
  ]);
  const shaded = figure({ A: [0, 0], B: [5, 0], C: [0, 5] }, ["AB", "BC", "CA"], {
    highlight: { corners: ["A", "B", "C"] },
  });
  assert.deepEqual(refused(shaded, byPoints), [
    "highlight: count-by-points counts triangles of the points alone; shade none",
  ]);
  assert.deepEqual(refused(field(3, 3), byPoints), [
    "scene.kind: count-by-points reads the points of a figure, a scene of countfig",
  ]);
  assert.deepEqual(refused(star, { ask: "count-by-points", with: [1, 1] }), [
    "question.with: not a member of a question count-by-points",
  ]);
});
