import assert from "node:assert/strict";
import { test } from "node:test";
import type { ChordsScene } from "../src/kinds/chords.ts";
import { type Pt, spot } from "../src/kinds/chords-parts.ts";
import { SceneError } from "../src/render.ts";
import { chordsSolver } from "../src/solve/chords.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { unread } from "../src/solve/proof.ts";
import { pictures, turns } from "./uses.ts";

const ring = (points: number, more: object = {}) => ({ kind: "chords", points, ...more });
/** Ten of twelve places on a circle, a gap after the fifth and the last. */
const lamps = ring(10, { steps: 12, at: [0, 1, 2, 3, 4, 6, 7, 8, 9, 10] });
const number = (scene: unknown, question: object, givens?: object) => {
  const proof = prove("chords", scene, question, givens);
  return proof.proved && "number" in proof.answer ? proof.answer.number : assert.fail("no number");
};
const refused = (
  scene: unknown,
  question: unknown,
  givens?: unknown,
  choices?: readonly unknown[],
) => {
  try {
    prove("chords", scene, question, givens, choices && pictures(choices));
  } catch (error) {
    assert.ok(error instanceof SceneError, String(error));
    return [...error.problems];
  }
  return assert.fail("the question was not refused");
};

/** chosen are all ways to choose k of a list. */
function chosen<T>(list: readonly T[], k: number): T[][] {
  if (k === 0) return [[]];
  return list.flatMap((x, i) => chosen(list.slice(i + 1), k - 1).map((rest) => [x, ...rest]));
}

/** square tells whether the angle at b is right, by the places of the drawing. */
const right = (a: Pt, b: Pt, c: Pt) =>
  Math.abs((a.x - b.x) * (c.x - b.x) + (a.y - b.y) * (c.y - b.y)) < 1e-9;
const length = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

test("right-angled triangles and rectangles at points of a circle are those tried one by one", () => {
  const triangles = { ask: "point-triangles", right: true };
  assert.equal(number(ring(12), triangles), 60);
  assert.equal(number(ring(10), triangles), 40);
  assert.equal(number(ring(7), triangles), 0);
  assert.equal(number(ring(12), { ask: "point-triangles" }), 220);
  const rectangles = { ask: "point-rectangles" };
  assert.equal(number(ring(8), rectangles), 6);
  assert.equal(number(ring(12), rectangles), 15);
  assert.equal(number(ring(12), { ...rectangles, squares: true }), 15);
  assert.equal(number(ring(12), { ...rectangles, squares: false }), 12);
  assert.equal(number(lamps, rectangles), 10);
  const scenes = [
    ...[2, 3, 4, 6, 9, 11, 12].map((n) => ring(n)),
    lamps,
    ring(5, { steps: 8, at: [0, 2, 3, 4, 6] }),
    ring(6, { steps: 15, at: [0, 1, 5, 7, 8, 12] }),
    ring(9, { steps: 24, at: [0, 2, 3, 6, 9, 12, 14, 18, 21] }),
  ] as ChordsScene[];
  for (const s of scenes) {
    const at = s.at ?? Array.from({ length: s.points }, (_, i) => i);
    const places = at.map((k) => spot(s.steps ?? s.points, k));
    const threes = chosen(places, 3).filter(
      ([a, b, c]) => right(a!, b!, c!) || right(b!, c!, a!) || right(c!, a!, b!),
    );
    const fours = chosen(places, 4).filter(
      ([a, b, c, d]) => right(a!, b!, c!) && right(b!, c!, d!) && right(c!, d!, a!),
    );
    const squares = fours.filter(([a, b, c]) => Math.abs(length(a!, b!) - length(b!, c!)) < 1e-9);
    const of = JSON.stringify(s);
    assert.equal(number(s, triangles), threes.length, of);
    assert.equal(number(s, rectangles), fours.length, of);
    assert.equal(number(s, { ...rectangles, squares: false }), fours.length - squares.length, of);
  }
  const proof = prove("chords", lamps, rectangles);
  assert.deepEqual(unread(chordsSolver.facts(lamps as ChordsScene), proof.reads), []);
});

test("different figures on a circle are the choices of corners that no turn makes alike", () => {
  const shapes = (corners: number, more: object = {}) => ({
    ask: "different-shapes",
    corners,
    ...more,
  });
  const twoEqual = shapes(3, { sides: "two-equal" });
  for (const [n, corners, count] of [
    [8, 3, 5],
    [9, 3, 7],
    [12, 3, 12],
    [8, 4, 8],
    [9, 4, 10],
  ] as const) {
    assert.equal(number(ring(n), shapes(corners)), count);
    assert.equal(number(undefined, shapes(corners), { points: n }), count);
  }
  assert.equal(number(ring(12), twoEqual), 5);
  assert.equal(number(ring(6, { steps: 24, at: [0, 4, 8, 12, 16, 20] }), shapes(3)), 3);
  for (let n = 3; n <= 13; n++)
    for (let corners = 3; corners <= Math.min(6, n); corners++) {
      const seen = new Set<string>();
      let different = 0;
      let equal = 0;
      for (const figure of chosen([...Array(n).keys()], corners)) {
        if (seen.has(figure.join())) continue;
        different++;
        const [a, b, c] = figure as [number, number, number];
        const side = (p: number, q: number) => Math.min(Math.abs(p - q), n - Math.abs(p - q));
        if (new Set([side(a, b), side(b, c), side(c, a)]).size < 3) equal++;
        for (let turn = 0; turn < n; turn++)
          for (const sign of [1, -1])
            seen.add(
              figure
                .map((p) => (((sign * p + turn) % n) + n) % n)
                .sort((p, q) => p - q)
                .join(),
            );
      }
      assert.equal(number(undefined, shapes(corners), { points: n }), different, `${corners}/${n}`);
      if (corners === 3) assert.equal(number(undefined, twoEqual, { points: n }), equal, `${n}`);
    }
  // The greatest the givens allow.
  assert.equal(number(undefined, shapes(6), { points: 20 }), 1032);
  assert.deepEqual(prove("chords", undefined, shapes(3), { points: 9 }).reads, []);
});

/** figure is a closed figure on a circle of evenly spaced points by the gaps between its corners. */
function figure(gaps: readonly number[], from = 0): object {
  const n = gaps.reduce((s, g) => s + g, 0);
  const corners = gaps.map((_, i) => (from + gaps.slice(0, i).reduce((s, g) => s + g, 0)) % n);
  return ring(n, { chords: corners.map((c, i) => [c, corners[(i + 1) % corners.length]]) });
}

test("the figure that fits on the one shown is the one with its gaps, turned or turned over", () => {
  const scene = figure([1, 2, 3, 4]);
  const wrong = [
    figure([1, 3, 2, 4]),
    figure([2, 2, 3, 3], 1),
    figure([1, 1, 4, 4]),
    figure([2, 3, 5], 4),
  ];
  for (const fits of [figure([4, 3, 2, 1], 3), figure([1, 2, 3, 4], 5), figure([3, 4, 1, 2])]) {
    const task = {
      solver: "chords",
      scene,
      question: { ask: "same-shape" },
      ...pictures([...wrong, fits]),
      key: 4,
    };
    for (const turned of turns(task)) assert.deepEqual(checkTask(turned), []);
  }
  const none = prove("chords", scene, { ask: "same-shape" }, undefined, pictures(wrong));
  assert.ok(!none.proved);
  assert.deepEqual(none.candidates, []);
  const two = [...wrong, figure([4, 3, 2, 1]), figure([1, 2, 3, 4], 2)];
  const both = prove("chords", scene, { ask: "same-shape" }, undefined, pictures(two));
  assert.ok(!both.proved);
  assert.deepEqual(both.candidates, [{ letter: "E" }, { letter: "F" }]);
});

test("a question of points on a circle that the scene cannot answer is refused with its path", () => {
  const drawn = ring(8, { chords: [[0, 4]] });
  const uneven = ring(4, { steps: 12, at: [0, 1, 6, 7] });
  const shapes = (more: object) => ({ ask: "different-shapes", corners: 3, ...more });
  const cases: [unknown, object, unknown, string[]][] = [
    [
      ring(8),
      { ask: "point-triangles", right: false },
      undefined,
      ["question.right: must be true, or left out"],
    ],
    [
      drawn,
      { ask: "point-rectangles" },
      undefined,
      ["chords: point-rectangles counts rectangles of the points alone; draw no chords"],
    ],
    [
      ring(8),
      { ask: "point-rectangles", squares: "no" },
      undefined,
      ["question.squares: must be true or false"],
    ],
    [
      ring(8),
      { ask: "point-rectangles" },
      { points: 8 },
      ["givens.points: not a member of the givens of this solver, which takes none"],
    ],
    [
      drawn,
      shapes({}),
      undefined,
      ["chords: different-shapes counts figures of the points alone; draw no chords"],
    ],
    [uneven, shapes({}), undefined, ["at: different-shapes reads points evenly spaced"]],
    [
      ring(8),
      shapes({}),
      { points: 8 },
      ["givens.points: the scene shows the points; leave it out"],
    ],
    [
      undefined,
      shapes({}),
      undefined,
      [
        "scene: different-shapes reads the points of a scene of chords, or givens.points, and the task has neither",
      ],
    ],
    [undefined, shapes({}), [8], ["givens: must be an object"]],
    [undefined, shapes({}), { points: 21 }, ["givens.points: must be from 3 to 20"]],
    [
      undefined,
      shapes({}),
      { points: 8, beads: 3 },
      ["givens.beads: not a member of the givens of different-shapes"],
    ],
    [ring(8), shapes({ corners: 7 }), undefined, ["question.corners: must be from 3 to 6"]],
    [
      ring(4),
      shapes({ corners: 5 }),
      undefined,
      ["question.corners: at most 4, as many as the points"],
    ],
    [
      ring(8),
      shapes({ sides: "equal" }),
      undefined,
      ['question.sides: must be "two-equal", or left out'],
    ],
    [
      ring(8),
      shapes({ corners: 4, sides: "two-equal" }),
      undefined,
      ["question.sides: tells the triangles with equal sides; only with corners 3"],
    ],
    [
      undefined,
      { ask: "point-rectangles" },
      undefined,
      ["scene: point-rectangles reads a scene of chords, and the task has none"],
    ],
  ];
  for (const [scene, question, givens, problems] of cases)
    assert.deepEqual(refused(scene, question, givens), problems, JSON.stringify(question));
  const same = (scene: unknown, ...choices: unknown[]) =>
    refused(scene, { ask: "same-shape" }, undefined, choices);
  const [one, other, crossed] = [
    figure([1, 2, 3, 4]),
    figure([5, 5, 2]),
    ring(10, {
      chords: [
        [0, 4],
        [4, 2],
        [2, 6],
        [6, 0],
      ],
    }),
  ];
  const open = ring(10, { chords: [[0, 1]] });
  const unclosed = "chords: must make one closed figure, its sides not crossing";
  assert.deepEqual(same(one, other, crossed, open, ring(10)), [
    "choices[0].points: must be 10, as in the scene",
    `choices[1].${unclosed}`,
    `choices[2].${unclosed}`,
    `choices[3].${unclosed}`,
  ]);
  assert.deepEqual(same(crossed, one, figure([1, 3, 2, 4])), [unclosed]);
  assert.deepEqual(same(one, one, { ...one, color: "red" }), [
    "choices[1]: looks the same as choices[0]",
  ]);
  const skew = {
    ...uneven,
    chords: [
      [0, 1],
      [1, 2],
      [0, 2],
    ],
  };
  assert.deepEqual(same(skew, figure([1, 1, 2]), figure([2, 1, 1])), [
    "at: same-shape compares figures at evenly spaced points",
  ]);
  assert.match(
    refused(one, { ask: "same-shape" })[0]!,
    /^choices: same-shape answers by the letter of a picture option, and the task has none/,
  );
});
