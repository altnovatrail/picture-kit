import assert from "node:assert/strict";
import { test } from "node:test";
import { asks, numbers } from "./asks.ts";
import { examples } from "./uses.ts";

const { ask, answer, open, refused } = asks("rects");
const whole = (tell: string, of: string | number, which?: string) => ({
  ask: "whole-sides",
  tell,
  of,
  ...(which ? { which } : {}),
});

/** A bed with a strip 1 wide above it and one on its right, and no corner between them. */
const bed = {
  kind: "rects",
  unit: "m",
  parts: [{ at: [0, 0, 3, 1] }, { at: [0, 1, 3, 2], name: "A" }, { at: [3, 1, 1, 2] }],
  marks: [
    { from: [0, 0], to: [0, 1], length: 1 },
    { from: [3, 3], to: [4, 3], length: 1 },
  ],
  whole: { area: 132 },
  facts: { widths: [2, 2, 2, 1], heights: [1, 9, 9] },
};
/** A square pool in the corner of a square yard, so much of the yard bare. */
const pool = {
  kind: "rects",
  frame: [2, 2],
  overlap: true,
  base: "yard",
  unit: "m",
  parts: [{ at: [0, 0, 1, 1], name: "A", square: true }],
  whole: { square: true, bare: 96 },
  facts: { widths: [5, 6], heights: [5, 6] },
};
/** A blue square and a yellow part beside it, which make 95 together. */
const beside = {
  kind: "rects",
  frame: [3, 1],
  unit: "cm",
  parts: [
    { at: [0, 0, 1, 1], name: "A", square: true, fill: "blue" },
    { at: [1, 0, 2, 1], name: "B", fill: "yellow" },
  ],
  whole: { area: 95 },
  facts: { widths: [5, 7, 7], heights: [5] },
};

test("whole-sides finds what whole lengths decide", () => {
  assert.deepEqual(answer(bed, whole("perimeter", "A")), { number: 48 });
  assert.deepEqual(answer(pool, whole("width", "A", "count")), { number: 4 });
  assert.deepEqual(open(pool, whole("width", 0)), numbers(2, 5, 10, 23));
  assert.deepEqual(answer(pool, whole("width", "A", "most")), { number: 23 });
  assert.deepEqual(answer(beside, whole("width", "B", "least")), { number: 14 });
  assert.deepEqual(answer(beside, whole("area", "whole")), { number: 95 });
  assert.deepEqual(answer(beside, whole("perimeter", "whole", "count")), { number: 2 });
  const proof = ask(bed, whole("perimeter", "A"));
  assert.ok(proof.reads.includes("marks[0].length") && proof.reads.includes("whole.area"));
});

/** Two parts side by side which make an area together, the second of a width shown. */
const two = (area: number, second: number, height: number) => ({
  kind: "rects",
  frame: [3, 2],
  unit: "cm",
  parts: [
    { at: [0, 0, 2, 2], name: "A" },
    { at: [2, 0, 1, 2], name: "B" },
  ],
  marks: [{ from: [2, 0], to: [3, 0], length: second }],
  whole: { area },
  facts: {
    widths: [(area / height - second) / 2, (area / height - second) / 2, second],
    heights: [height / 2, height / 2],
  },
});

test("whole-sides agrees with trying every length", () => {
  for (const [area, second, height] of [
    [60, 3, 4],
    [72, 1, 8],
    [96, 4, 12],
    [210, 9, 10],
  ] as const) {
    const scene = two(area, second, height);
    const heights: number[] = [];
    for (let h = 1; h <= area; h++) if (area % h === 0 && area / h > second) heights.push(h);
    const round = heights.map((h) => 2 * (h + area / h));
    assert.deepEqual(answer(scene, whole("height", "B", "count")), { number: heights.length });
    assert.deepEqual(answer(scene, whole("height", "whole", "most")), { number: heights.at(-1)! });
    assert.deepEqual(answer(scene, whole("perimeter", "whole", "least")), {
      number: Math.min(...round),
    });
  }
  // A square frame and a strip of it shown, by the quadratic the strip makes.
  for (const [side, strip] of [
    [7, 2],
    [12, 5],
    [9, 1],
  ] as const) {
    const scene = {
      kind: "rects",
      frame: [2, 2],
      unit: "cm",
      parts: [
        { at: [0, 0, 2, 1], name: "A", area: side * strip },
        { at: [0, 1, 2, 1], name: "B" },
      ],
      whole: { square: true },
      facts: { widths: [1, side - 1], heights: [strip, side - strip] },
    };
    const sides: number[] = [];
    for (let s = 2; s <= side * strip; s++)
      if ((side * strip) % s === 0 && (side * strip) / s < s) sides.push(s);
    assert.deepEqual(answer(scene, whole("width", "whole", "count")), { number: sides.length });
  }
});

test("whole-sides has no largest value where nothing shown bounds a length", () => {
  const wide = {
    kind: "rects",
    frame: [2, 1],
    unit: "cm",
    parts: [
      { at: [0, 0, 1, 1], name: "A" },
      { at: [1, 0, 1, 1], name: "B" },
    ],
    marks: [
      { from: [0, 0], to: [1, 0], length: 4 },
      { from: [0, 0], to: [0, 1], length: 3 },
    ],
    facts: { widths: [4, 6], heights: [3] },
  };
  assert.deepEqual(answer(wide, whole("width", "whole", "least")), { number: 5 });
  assert.deepEqual(open(wide, whole("width", "whole", "most")), []);
  assert.deepEqual(open(wide, whole("width", "B", "count")), []);
  assert.deepEqual(answer(wide, whole("area", "A", "most")), { number: 12 });
  assert.deepEqual(answer(wide, whole("height", "B", "count")), { number: 1 });
  // 20 000 is 10 000 by 2, but 20 000 by 1 too.
  const long = two(20_000, 50, 100);
  assert.deepEqual(open(long, whole("width", "A", "most")), []);
  assert.deepEqual(answer(long, whole("width", "A", "least")), { number: 30 });
  const fixed = { ...wide, marks: [...wide.marks, { from: [1, 0], to: [2, 0], length: 6 }] };
  assert.deepEqual(answer(fixed, whole("width", "whole")), { number: 10 });
});

test("whole-sides refuses a scene it cannot try, and members it does not know", () => {
  const no = (scene: unknown, q: object = whole("area", "A")) => refused(scene, q);
  const bare = {
    kind: "rects",
    frame: [2, 1],
    unit: "cm",
    parts: [
      { at: [0, 0, 1, 1], name: "A" },
      { at: [1, 0, 1, 1], name: "B" },
    ],
    facts: { widths: [2, 3], heights: [3] },
  };
  assert.match(no(bare), /3 lengths stay unknown/);
  const marked = { ...bare, marks: [{ from: [0, 0], to: [1, 0], length: 2 }] };
  assert.match(no(marked), /no area shown ties them/);
  assert.match(no(pool, whole("area", "Z")), /none of parts is labelled Z/);
  assert.match(no(pool, { ask: "whole-sides", tell: "side" }), /question\.tell.*\n.*name a part/);
  assert.match(no(pool, whole("area", "A", "all")), /question\.which/);
  const folded = (examples("rects") as { folds?: unknown }[]).find((s) => s.folds)!;
  assert.match(no(folded, whole("area", "whole")), /no folded sheet/);
  const asked = {
    ...bare,
    marks: [
      { from: [0, 0], to: [1, 0], length: 2 },
      { from: [0, 1], to: [2, 1], length: 5 },
      { from: [1, 0], to: [2, 0], length: "?" },
    ],
  };
  assert.match(no(asked), /the picture asks "\?" here/);
  assert.match(refused(pool, whole("area", "A"), { perimeter: 4 }), /takes none/);
});
