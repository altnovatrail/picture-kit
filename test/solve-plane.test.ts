import assert from "node:assert/strict";
import { test } from "node:test";
import type { PlaneScene } from "../src/kinds/plane.ts";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { planeSolver } from "../src/solve/plane.ts";
import { unread } from "../src/solve/proof.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("plane") as PlaneScene[];
const numbers = (...ns: number[]) => ns.map((number) => ({ number }));
const refused = (scene: unknown, question: unknown, givens?: unknown) => {
  try {
    prove("plane", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail(`${JSON.stringify(question)} was not refused`);
};
const answer = (scene: unknown, question: unknown, givens?: unknown) => {
  const proof = prove("plane", scene, question, givens);
  return proof.proved ? proof.answer : proof;
};
type Mark = { label?: string; ticks?: number } | null;
const shape = (corners: number[][], sides: Mark[], more: object = {}) => ({
  corners,
  sides,
  ...more,
});
const plane = (...shapes: object[]) => ({ kind: "plane", shapes });
const rect = (w: number, h: number) => [
  [0, 0],
  [w, 0],
  [w, h],
  [0, h],
];

test("the topic's figures prove their keys under every order of the options", () => {
  const tasks = [
    { scene: gallery[11], question: { ask: "perimeter" }, options: numbers(30, 15, 24, 27, 36) },
    {
      scene: gallery[12],
      question: { ask: "side-length" },
      givens: { perimeter: 40 },
      options: numbers(6, 12, 26, 13, 54),
    },
    { scene: gallery[13], question: { ask: "perimeter" }, options: numbers(58, 29, 47, 36, 40) },
  ];
  for (const t of tasks)
    for (const turned of turns({ solver: "plane", ...t, key: 0 }))
      assert.deepEqual(checkTask(turned), []);
});

test("perimeter adds the sides, by labels, ticks or the totals across and up and down", () => {
  const triangle = plane(
    shape(
      [
        [0, 6],
        [4, 0],
        [8, 6],
      ],
      [{ label: "7 cm", ticks: 1 }, { ticks: 1 }, { label: "8 cm" }],
    ),
  );
  assert.deepEqual(answer(triangle, { ask: "perimeter" }), { number: 22 });
  const ell = plane(
    shape(
      [
        [0, 0],
        [6, 0],
        [6, 3],
        [3, 3],
        [3, 6],
        [0, 6],
      ],
      [{ label: "6 m" }, null, null, null, null, { label: "6 m" }],
    ),
  );
  assert.deepEqual(answer(ell, { ask: "perimeter" }), { number: 24 });
  const proof = prove("plane", gallery[11], { ask: "perimeter" });
  assert.deepEqual(unread(planeSolver.facts(gallery[11]!), proof.reads), []);
  const two = plane(
    shape(rect(4, 3), [{ label: "4 cm" }, { label: "3 cm" }, null, null], { label: "A" }),
    shape(
      [
        [6, 0],
        [9, 0],
        [9, 3],
        [6, 3],
      ],
      [null, null, null, null],
      { label: "B" },
    ),
  );
  const a = prove("plane", two, { ask: "perimeter", shape: "A" });
  assert.deepEqual(a.proved && a.answer, { number: 14 });
  assert.deepEqual(unread(planeSolver.facts(two as unknown as PlaneScene), a.reads), []);
  assert.deepEqual(answer(two, { ask: "perimeter", shape: 0 }), { number: 14 });
});

test('side-length finds the side "?" by its ticks, its pair, or the perimeter', () => {
  const ticked = plane(
    shape(
      [
        [0, 6],
        [4, 0],
        [8, 6],
      ],
      [{ label: "7 cm", ticks: 1 }, { label: "?", ticks: 1 }, { label: "8 cm" }],
    ),
  );
  assert.deepEqual(answer(ticked, { ask: "side-length" }), { number: 7 });
  const stair = plane(
    shape(
      [
        [0, 0],
        [3, 0],
        [3, 2],
        [6, 2],
        [6, 4],
        [0, 4],
      ],
      [{ label: "3 cm" }, null, { label: "?" }, null, { label: "6 cm" }, null],
    ),
  );
  assert.deepEqual(answer(stair, { ask: "side-length" }), { number: 3 });
  const triangle = plane(
    shape(
      [
        [0, 6],
        [4, 0],
        [8, 6],
      ],
      [{ label: "7 cm" }, { label: "?" }, { label: "8 cm" }],
    ),
  );
  assert.deepEqual(answer(triangle, { ask: "side-length" }, { perimeter: 22 }), { number: 7 });
  assert.deepEqual(answer(gallery[12], { ask: "side-length" }, { perimeter: 40 }), {
    number: 6,
  });
});

test("a figure the marks do not fix, or a question it does not fit, is refused", () => {
  const open = plane(shape(rect(6, 4), [{ label: "6 cm" }, null, null, null]));
  assert.deepEqual(refused(open, { ask: "perimeter" }), [
    "shapes[0].sides: the marks do not fix the length round the figure",
  ]);
  const asked = plane(shape(rect(6, 4), [{ label: "6 cm" }, { label: "?" }, null, null]));
  assert.deepEqual(refused(asked, { ask: "perimeter" }), [
    'shapes[0].sides[1].label: perimeter reads lengths, and this side is a "?"',
  ]);
  assert.deepEqual(refused(asked, { ask: "side-length" }), [
    "shapes[0].sides[1]: the marks do not fix its length",
  ]);
  assert.deepEqual(refused(asked, { ask: "side-length" }, { perimeter: 12 }), [
    "shapes[0].sides[1]: would be 0 long; a side is a whole number from 1",
  ]);
  assert.deepEqual(refused(open, { ask: "side-length" }), [
    'shapes[0].sides: side-length asks the one side labelled "?", and 0 are',
  ]);
  const triangle = plane(
    shape(
      [
        [0, 6],
        [4, 0],
        [8, 6],
      ],
      [{ label: "7 cm" }, { label: "?" }, null],
    ),
  );
  assert.deepEqual(refused(triangle, { ask: "side-length" }, { perimeter: 20 }), [
    "shapes[0].sides[1]: the marks and the perimeter do not fix its length",
  ]);
  const marked = plane(
    shape(rect(6, 4), [{ label: "6 cm" }, { label: "4 cm" }, null, null], {
      angles: [{ right: true }, null, null, null],
      letters: ["A", "B", "C", "D"],
    }),
  );
  assert.deepEqual(refused(marked, { ask: "perimeter" }), [
    "shapes[0].angles: perimeter reads the sides alone; leave the angle marks out",
    "shapes[0].letters: perimeter reads the sides alone; leave the letters out",
  ]);
  const units = plane(shape(rect(6, 4), [{ label: "6 m" }, { label: "400 cm" }, null, null]));
  assert.deepEqual(refused(units, { ask: "perimeter" }), [
    "shapes[0].sides: lengths in two units; give every side one",
  ]);
  const words = plane(shape(rect(6, 4), [{ label: "six" }, { label: "4 cm" }, null, null]));
  assert.deepEqual(refused(words, { ask: "perimeter" }), [
    'shapes[0].sides[0].label: says no length, as "9 cm" or "?"',
  ]);
  const two = plane(
    shape(rect(4, 3), [{ label: "4 cm" }, { label: "3 cm" }, null, null]),
    shape(
      [
        [6, 0],
        [9, 0],
        [9, 3],
        [6, 3],
      ],
      [null, null, null, null],
    ),
  );
  assert.deepEqual(refused(two, { ask: "perimeter" }), [
    "question.shape: the scene has 2 figures; name the one asked by its index or label",
  ]);
  assert.deepEqual(refused(two, { ask: "perimeter", shape: "C" }), [
    "question.shape: none of shapes is labelled C",
  ]);
  assert.deepEqual(refused(open, { ask: "perimeter" }, { perimeter: 20 }), [
    "givens.perimeter: not a member of the givens of perimeter",
  ]);
  assert.deepEqual(refused(asked, { ask: "side-length" }, 20), ["givens: must be an object"]);
  assert.deepEqual(refused(asked, { ask: "side-length" }, { perimeter: 0 }), [
    "givens.perimeter: must be from 1 to 10000",
  ]);
  assert.deepEqual(refused(undefined, { ask: "perimeter" }), [
    "scene: perimeter reads a scene of plane, the figure, and the task has none",
  ]);
  assert.deepEqual(refused(open, { ask: "sides" }), [
    "question.ask: must be one of perimeter, side-length, area",
  ]);
  assert.equal(planeSolver.solve(undefined, { ask: "perimeter" }, undefined).proved, false);
});

/** A figure from its sides, drawn to their lengths: [way, length, mark], marked with its length when none is given. */
function walked(sides: ["r" | "l" | "d" | "u", number, Mark?][], more: object = {}) {
  let [x, y] = [0, 0];
  const corners = sides.map(([way, len]) => {
    const from = [x, y];
    if (way === "r") x += len;
    if (way === "l") x -= len;
    if (way === "d") y += len;
    if (way === "u") y -= len;
    return from;
  });
  assert.deepEqual([x, y], [0, 0]);
  return plane(
    shape(
      corners,
      sides.map(([, len, mark]) => (mark === undefined ? { label: String(len) } : mark)),
      more,
    ),
  );
}

test("area adds up a figure with steps, its open sides found by the totals of their pairs", () => {
  const step = walked([
    ["r", 10],
    ["d", 6],
    ["r", 8],
    ["d", 8],
    ["l", 18, null],
    ["u", 14, null],
  ]);
  assert.deepEqual(prove("plane", step, { ask: "area" }), {
    proved: true,
    answer: { number: 204 },
    reads: ["shapes[0]"],
  });
  for (const turned of turns({
    solver: "plane",
    scene: step,
    question: { ask: "area", shape: 0 },
    options: numbers(204, 252, 140, 64, 188),
    key: 0,
  }))
    assert.deepEqual(checkTask(turned), []);
  assert.deepEqual(answer(gallery[13], { ask: "area" }), { number: 198 });
  // The two totals give the way round a staircase, and not its area.
  assert.deepEqual(refused(gallery[11], { ask: "area" }), [
    "shapes[0].sides[0]: the marks do not fix its length",
  ]);
});

test("area reads ticks, a pair at a time, and lengths in tenths", () => {
  // Two equal tops on the sides of a notch: 10 is 4 and twice 3.
  const notch = walked([
    ["r", 3, { ticks: 1 }],
    ["d", 3],
    ["r", 4],
    ["u", 3],
    ["r", 3, { ticks: 1 }],
    ["d", 8],
    ["l", 10],
    ["u", 8, null],
  ]);
  assert.deepEqual(answer(notch, { ask: "area" }), { number: 68 });
  // The side with ticks is found down and up first, and then stands across too.
  const both = walked([
    ["r", 4, { ticks: 2 }],
    ["d", 4, { ticks: 2 }],
    ["r", 5],
    ["d", 3],
    ["l", 9, null],
    ["u", 7],
  ]);
  assert.deepEqual(answer(both, { ask: "area" }), { number: 43 });
  const tenths = plane(shape(rect(5, 3), [{ label: "2.5 cm" }, { label: "1,5 cm" }, null, null]));
  assert.deepEqual(answer(tenths, { ask: "area" }), { number: 3.75 });
});

test("area is what counting the squares inside gives, whichever sides are left open", () => {
  // Every ladder of two or three steps: tops of 1 to 3 and drops of 1 to 3, then the bottom and
  // the left side; one side across and one side down is left open, each in turn.
  const inside = (corners: number[][], x: number, y: number) =>
    corners.filter(([a, b], k) => {
      const [c, d] = corners[(k + 1) % corners.length]!;
      return a === c && a! > x && Math.min(b!, d!) < y && y < Math.max(b!, d!);
    }).length %
      2 ===
    1;
  let tried = 0;
  for (let code = 0; code < 3 ** 6; code += 5) {
    const digit = (i: number) => (Math.floor(code / 3 ** i) % 3) + 1;
    const steps = [0, 1, 2].slice(0, 2 + (code % 2));
    const sides: ["r" | "l" | "d" | "u", number][] = steps.flatMap((i) => [
      ["r", digit(2 * i)],
      ["d", digit(2 * i + 1)],
    ]);
    const total = (way: string) => sides.reduce((m, [w, len]) => m + (w === way ? len : 0), 0);
    sides.push(["l", total("r")], ["u", total("d")]);
    const scene = walked(sides) as { shapes: { corners: number[][]; sides: Mark[] }[] };
    const { corners } = scene.shapes[0]!;
    let want = 0;
    for (let x = 0; x < total("r"); x++)
      for (let y = 0; y < total("d"); y++) if (inside(corners, x + 0.5, y + 0.5)) want++;
    const [across, down] = [0, 1].map((i) => sides.flatMap((_, k) => (k % 2 === i ? [k] : [])));
    const [a, b] = [across![code % across!.length]!, down![(code + 1) % down!.length]!];
    const marks = scene.shapes[0]!.sides.map((m, k) => (k === a || k === b ? null : m));
    const figure = { kind: "plane", shapes: [{ corners, sides: marks }] } as unknown as PlaneScene;
    assert.deepEqual(planeSolver.check({ ask: "area" }, undefined, figure), [], String(code));
    const proof = planeSolver.solve(figure, { ask: "area" }, undefined);
    assert.deepEqual(proof.proved && proof.answer, { number: want }, String(code));
    tried++;
  }
  assert.ok(tried > 100);
});

test("area is refused where a side slants or stays open, or the lengths make no figure", () => {
  const ell: ["r" | "l" | "d" | "u", number][] = [
    ["r", 10],
    ["d", 6],
    ["r", 8],
    ["d", 8],
    ["l", 18],
    ["u", 14],
  ];
  const but = (marks: Record<number, Mark>) =>
    walked(ell.map(([way, len], k) => (k in marks ? [way, len, marks[k]!] : [way, len])));
  assert.deepEqual(refused(but({ 0: null, 2: null }), { ask: "area" }), [
    "shapes[0].sides[0]: the marks do not fix its length",
  ]);
  assert.deepEqual(refused(but({ 0: null, 4: null }), { ask: "area" }), [
    "shapes[0].sides[0]: the marks do not fix its length",
  ]);
  assert.deepEqual(refused(but({ 4: { label: "?" } }), { ask: "area" }), [
    'shapes[0].sides[4].label: area reads lengths, and this side is a "?"',
  ]);
  const triangle = plane(
    shape(
      [
        [0, 6],
        [4, 0],
        [8, 6],
      ],
      [{ label: "7 cm" }, { label: "7 cm" }, { label: "8 cm" }],
    ),
  );
  assert.deepEqual(refused(triangle, { ask: "area" }), [
    "shapes[0].sides[0]: slants; area reads sides that run across or up and down",
  ]);
  assert.deepEqual(refused(but({}), { ask: "area" }, { perimeter: 64 }), [
    "givens.perimeter: not a member of the givens of area",
  ]);
  const lettered = plane(
    shape(rect(6, 4), [{ label: "6" }, { label: "4" }, null, null], {
      letters: ["A", "B", "C", "D"],
    }),
  );
  assert.deepEqual(refused(lettered, { ask: "area" }), [
    "shapes[0].letters: area reads the sides alone; leave the letters out",
  ]);
  // The kind keeps a picture close to its labels; the solver holds the figure to them by itself.
  const check = (sides: ["r" | "l" | "d" | "u", number, Mark?][], labels: Mark[]) => {
    const s = walked(sides) as { shapes: { sides: Mark[] }[] };
    s.shapes[0]!.sides = labels;
    return planeSolver.check({ ask: "area" }, undefined, s as unknown as PlaneScene);
  };
  const say = (...lens: (number | null)[]) =>
    lens.map((l) => (l === null ? null : { label: String(l) }));
  assert.deepEqual(check(ell, say(10, 6, 8, 8, null, 5)), [
    "shapes[0].sides: the lengths do not go once round a figure; its sides do not close, cross or touch",
  ]);
  assert.deepEqual(check(ell, say(10, 6, null, 8, 9, 14)), [
    "shapes[0].sides[2]: would be -1 long; a side is a whole number from 1, or as fine as the labels",
  ]);
  const u: ["r" | "l" | "d" | "u", number][] = [
    ["r", 3],
    ["d", 3],
    ["r", 4],
    ["u", 3],
    ["r", 3],
    ["d", 8],
    ["l", 10],
    ["u", 8],
  ];
  // A notch as deep as the figure is high touches its bottom, and a deeper one crosses it.
  for (const deep of [8, 9])
    assert.deepEqual(check(u, say(3, deep, 4, deep, 3, 8, 10, 8)), [
      "shapes[0].sides: the lengths do not go once round a figure; its sides do not close, cross or touch",
    ]);
  assert.deepEqual(check(u, say(3, 7, 4, 7, 3, 8, 10, 8)), []);
  const [t] = [{ ticks: 1 }];
  assert.deepEqual(check(u, [t, ...say(3, 5, 3), t, ...say(8, 10, 8)]), [
    "shapes[0].sides[0]: would be 2.5 long; a side is a whole number from 1, or as fine as the labels",
  ]);
});
