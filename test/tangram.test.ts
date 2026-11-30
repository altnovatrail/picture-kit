import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { pieceNames, tangram } from "../src/kinds/tangram.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";

function problems(scene: Obj): string[] {
  const out: string[] = [];
  tangram.check(scene, out);
  return out;
}

function draw(scene: Obj): string {
  assert.deepEqual(problems(scene), []);
  const pen = new Pen();
  const { width, height } = tangram.draw(scene, pen);
  assert.ok(width > 0 && width <= 640 && height > 0, `size ${width} × ${height}`);
  return pen.markup();
}

const count = (svg: string, what: string) => svg.split(`class="${what}"`).length - 1;
const examples = JSON.parse(
  readFileSync(resolve(import.meta.dirname, "../examples/scenes/tangram.json"), "utf8"),
) as Obj[];

const house = {
  kind: "tangram",
  name: "house",
  pieces: [
    { piece: "large triangle", at: [0, 1] },
    { piece: "large triangle", at: [0, 1], turn: 180 },
    { piece: "medium triangle", at: [0, 0], turn: 135, missing: true },
  ],
  apart: [
    { piece: "medium triangle", turn: 315, label: "A" },
    { piece: "square", label: "B" },
    { piece: "small triangle", turn: 45, label: "C" },
  ],
};

test("a figure is drawn piece by piece, a missing piece as a gap with a ?, and the pieces apart below", () => {
  const svg = draw(house);
  assert.equal(count(svg, "piece"), 2);
  assert.equal(count(svg, "gap"), 1);
  assert.equal(count(svg, "apart"), 3);
  assert.equal(svg.split(">?</text>").length - 1, 1);
  for (const label of ["A", "B", "C"]) assert.equal(svg.split(`>${label}</text>`).length - 1, 1);
  const words = tangram.describe(house);
  assert.match(words, /^A house laid from 3 of the 7 pieces of a tangram, 2 units wide and 3 high/);
  assert.match(
    words,
    /a red large triangle at the bottom left, its right angle at the bottom left; a blue large triangle on the right, its right angle at the top right\./,
  );
  assert.match(
    words,
    /its place is left empty, with a question mark, at the top, with the corners \(1, 0\), \(2, 1\), \(0, 1\);/,
  );
  assert.match(
    words,
    /A: a gray medium triangle, its right angle pointing down; B: a gray square, standing on a side; C: a gray small triangle, its right angle pointing left\.$/,
  );
});

test("a silhouette hides the pieces and tells its outline: parts that touch at points, and holes", () => {
  const cat = examples[10]!;
  const svg = draw(cat);
  assert.equal(count(svg, "silhouette"), 7);
  assert.equal(count(svg, "piece"), 0);
  assert.match(
    tangram.describe(cat),
    /It is 3 shapes that touch only at points: one with the corners \(1, 0\), \(2, 1\), \(3, 0\), \(3, 1\), \(2, 2\), \(1, 1\);/,
  );
  const ring = {
    kind: "tangram",
    set: "free",
    look: "silhouette",
    pieces: [
      [0, 0],
      [1, 0],
      [2, 0],
      [0, 1],
      [2, 1],
      [0, 2],
      [1, 2],
      [2, 2],
    ].map((at) => ({ piece: "square", at })),
  };
  assert.equal(count(draw(ring), "silhouette"), 8);
  assert.match(
    tangram.describe(ring),
    /Its outline goes round the corners \(0, 0\), \(3, 0\), \(3, 3\), \(0, 3\); inside it, a hole is left open, one with the corners \(1, 1\), \(1, 2\), \(2, 2\), \(2, 1\);/,
  );
});

test("a flip gives the mirror image, told apart in words", () => {
  const scene = {
    kind: "tangram",
    apart: [
      { piece: "parallelogram" },
      { piece: "parallelogram", flip: true },
      { piece: "trapezoid", turn: 180 },
      { piece: "square", turn: 45 },
    ],
    set: "free",
  };
  assert.equal(count(draw(scene), "apart"), 4);
  assert.equal(
    tangram.describe(scene),
    "4 pieces apart, from left to right: a gray parallelogram, its short sides level and its long sides slanting up to the right; a gray parallelogram, its short sides level and its long sides slanting down to the right; a gray trapezoid, its long side facing up; a gray square, standing on a corner.",
  );
});

test("each limit refuses with its path", () => {
  const square = { piece: "square", at: [0, 0] };
  const base = { kind: "tangram", pieces: [square] };
  // Turned 135, a large triangle lies on its long side, 2.83 units wide.
  const big = { piece: "large triangle", turn: 135 };
  const cases: [Obj, string][] = [
    [{ ...base, extra: 1 }, "scene.extra: not a member of this kind"],
    [{ kind: "tangram" }, "pieces: give the pieces of a figure, or pieces apart, or both"],
    [{ ...base, set: "puzzle" }, "set: must be one of tangram, free"],
    [{ ...base, look: "outline" }, "look: must be one of pieces, silhouette"],
    [{ ...base, color: "teal" }, "color: must be a colour"],
    [{ ...base, name: "a very long name indeed" }, "name: at most 16 characters"],
    [
      {
        ...base,
        set: "free",
        pieces: Array.from({ length: 13 }, (_, i) => ({ piece: "square", at: [i % 12, 0] })),
      },
      "pieces: must hold at most 12",
    ],
    [
      { ...base, apart: Array.from({ length: 9 }, () => ({ piece: "square" })) },
      "apart: must hold at most 8",
    ],
    [{ ...base, pieces: [3] }, "pieces[0]: must be a piece: piece and at"],
    [
      { ...base, pieces: [{ ...square, piece: "circle" }] },
      "pieces[0].piece: must be one of large triangle",
    ],
    [
      { ...base, pieces: [{ ...square, turn: 30 }] },
      "pieces[0].turn: must be one of 0, 45, 90, 135, 180, 225, 270, 315, clockwise",
    ],
    [{ ...base, pieces: [{ ...square, flip: "yes" }] }, "pieces[0].flip: must be true or false"],
    [{ ...base, pieces: [{ ...square, color: "teal" }] }, "pieces[0].color: must be a colour"],
    [
      { ...base, pieces: [{ ...square, at: [-1, 0] }] },
      "pieces[0].at: must be [x, y], the top-left corner of the box round the piece, in units from 0 to 12",
    ],
    [{ ...base, pieces: [{ ...square, missing: false }] }, "pieces[0].missing: must be true"],
    [
      { ...base, look: "silhouette", pieces: [{ ...square, missing: true }] },
      "pieces[0].missing: a silhouette shows no pieces, so none is missing",
    ],
    [{ ...base, apart: [5] }, "apart[0]: must be a piece"],
    [
      { ...base, apart: [{ piece: "square", label: "ABC" }] },
      "apart[0].label: at most 2 characters",
    ],
    [
      { ...base, pieces: [{ piece: "rectangle", at: [0, 0] }] },
      'pieces[0].piece: a tangram has no rectangle; use set "free" for other pieces',
    ],
    [
      { ...base, apart: [{ piece: "trapezoid" }] },
      'apart[0].piece: a tangram has no trapezoid; use set "free" for other pieces',
    ],
    [
      {
        ...base,
        pieces: [
          { piece: "large triangle", at: [0, 0] },
          { piece: "large triangle", at: [0, 0], turn: 180 },
          { piece: "large triangle", at: [2, 0] },
        ],
      },
      "pieces[2].piece: a tangram has two large triangles, and the figure uses more",
    ],
    [
      { ...base, pieces: [{ piece: "large triangle", at: [11, 0] }] },
      "pieces[0].at: the piece reaches past 12 units",
    ],
    [
      { ...base, pieces: [square, { ...square, at: [0.5, 0] }] },
      "pieces[1]: overlaps pieces[0]; move it so that they only touch",
    ],
    [
      { ...base, pieces: [square, { ...square, piece: "small triangle", at: [3, 0] }] },
      "pieces[1]: does not touch the rest of the figure",
    ],
    [
      { kind: "tangram", apart: Array.from({ length: 8 }, () => big) },
      "pieces: the figure and the pieces apart do not fit with a unit of at least 26 pixels",
    ],
    [
      {
        kind: "tangram",
        pieces: [{ piece: "small triangle", at: [0, 0], missing: true }],
        apart: Array.from({ length: 6 }, () => big),
      },
      "pieces[0].missing: its place is too small to hold a question mark at this size",
    ],
  ];
  for (const [scene, expected] of cases) {
    const found = problems(scene);
    assert.ok(
      found.some((p) => p.startsWith(expected)),
      `${JSON.stringify(scene)}\nexpected: ${expected}\nfound: ${found.join(" | ")}`,
    );
  }
});

test("every example passes check, draws, never names a missing piece, and gives the same bytes twice", () => {
  assert.ok(examples.length >= 11);
  for (const [i, scene] of examples.entries()) {
    assert.deepEqual(problems(scene), [], `example ${i + 1}`);
    assert.equal(draw(scene), draw(structuredClone(scene)));
    const gap = /missing: (.*?)(Below it|$)/.exec(tangram.describe(scene))?.[1] ?? "";
    for (const name of pieceNames) assert.ok(!gap.includes(name), `example ${i + 1}: ${name}`);
  }
});
