import assert from "node:assert/strict";
import { test } from "node:test";
import { type CutsScene, cuts, piecesOf, squaresCrossed } from "../src/kinds/cuts.ts";
import {
  crossesSquare,
  cutSquares,
  lineThrough,
  meet,
  point,
  roundPieces,
  sameLine,
  samePoint,
  side,
  where,
} from "../src/kinds/cuts-parts.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { examples, uses } from "./uses.ts";

function refuse(scene: Obj): string[] {
  const problems: string[] = [];
  cuts.check(scene, problems);
  return problems;
}

function paint(scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(refuse(scene), []);
  const pen = new Pen();
  const size = cuts.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

/** drawn counts the elements of a class: shapes, grids, cuts, labels, things. */
const drawn = (svg: string, what: string) => svg.split(`class="${what}"`).length - 1;

type At = [number, number];
const cut = (a: At, b: At, more: object = {}) => ({ through: [a, b] as [At, At], ...more });
const scene = (more: object): CutsScene => ({ kind: "cuts", ...more }) as CutsScene;
const count = (s: CutsScene) => piecesOf(s, s.cuts ?? []).count;

const cake: Obj = {
  kind: "cuts",
  shape: "circle",
  size: 4,
  color: "pink",
  things: [
    { at: [2, 1.5], thing: "thing.candle" },
    { at: [6, 2], thing: "thing.candle" },
    { at: [5.5, 6.5], thing: "fruit.strawberry" },
  ],
  cuts: [
    cut([0, 4], [8, 4]),
    cut([4, 0], [4, 8], { color: "blue", label: "A" }),
    cut([0, 1], [8, 7], { dashed: true, label: "?" }),
  ],
};

test("every example scene passes the check, keeps its size and draws the same bytes twice", () => {
  const scenes = examples("cuts") as Obj[];
  assert.ok(scenes.length >= 22);
  for (const [i, s] of scenes.entries()) {
    const a = paint(s);
    assert.ok(a.width <= 650 && a.height <= 520, `example ${i}: ${a.width} by ${a.height}`);
    assert.equal(a.svg, paint(structuredClone(s)).svg, `example ${i}`);
  }
});

test("the shape, every cut, tag and thing is drawn once, a grid only where it is ruled", () => {
  const svg = paint(cake).svg;
  assert.equal(drawn(svg, "shape"), 1);
  assert.equal(drawn(svg, "cut"), 3);
  assert.equal(drawn(svg, "label"), 2);
  assert.equal(drawn(svg, "thing"), 3);
  assert.equal(drawn(svg, "grid"), 0);
  assert.equal(uses(svg, "1f56f"), 2);
  assert.equal(uses(svg, "1f353"), 1);
  assert.ok(svg.includes(">A</text>") && svg.includes(">?</text>"));
  // A dashed cut is not made yet; the cuts lie over the things, and the tags over the cuts.
  assert.equal(svg.split('stroke-dasharray="10 7"').length - 1, 1);
  assert.ok(svg.indexOf('class="thing"') < svg.indexOf('class="cut"'));
  assert.ok(svg.lastIndexOf('class="cut"') < svg.indexOf('class="label"'));
  const board = paint({
    kind: "cuts",
    shape: "cells",
    cells: ["###", "#.#", "###"],
    grid: true,
    cuts: [cut([0, 0.5], [3, 2])],
  }).svg;
  assert.equal(drawn(board, "grid"), 1);
  assert.equal(drawn(board, "cut"), 1);
  // A frame with a hole is one outline round the outside and one round the hole.
  assert.equal(board.split("Z").length - 1, 4);
  const ring = paint({ kind: "cuts", shape: "ring", size: [4, 2] }).svg;
  assert.equal(drawn(ring, "shape"), 1);
  assert.equal(drawn(ring, "cut"), 0);
});

test("the words say the shape, every point, thing and cut, and never the pieces", () => {
  assert.equal(
    cuts.describe(cake),
    "A pink circle of radius 4, its centre at (4, 4). A point (x, y) lies x to the right of the top left corner and y down from it. On it: 2 candles, at (2, 1.5) and (6, 2), and a strawberry at (5.5, 6.5). 2 straight cuts, each along the whole line through two points: a cut through (0, 4) and (8, 4); a blue cut A through (4, 0) and (4, 8). A cut not made yet, dashed: a cut marked with a question mark through (0, 1) and (8, 7).",
  );
  assert.equal(
    cuts.describe({
      kind: "cuts",
      shape: "cells",
      cells: ["#.##", "####"],
      grid: true,
      color: "orange",
      cuts: [
        cut([0, 0], [4, 2], { dashed: true, label: "A" }),
        cut([0, 2], [4, 0], { dashed: true, label: "B" }),
      ],
    }),
    "An orange shape of 7 squares of side 1, ruled into squares of side 1, row by row from the top: between y = 0 and y = 1, from x = 0 to 1 and 2 to 4; between y = 1 and y = 2, from x = 0 to 4. A point (x, y) lies x to the right of the top left corner and y down from it. 2 cuts not made yet, dashed: a cut A through (0, 0) and (4, 2); a cut B through (0, 2) and (4, 0).",
  );
  assert.equal(
    cuts.describe({ kind: "cuts", shape: "ring", size: [5, 2] }),
    "An orange ring between circles of radius 5 and 2 about the centre (5, 5). A point (x, y) lies x to the right of the top left corner and y down from it. No cuts are drawn.",
  );
  assert.match(
    cuts.describe({ kind: "cuts", shape: "rectangle", size: [3, 3], cuts: [cut([0, 0], [3, 3])] }),
    /^A white square, 3 by 3, from \(0, 0\) to \(3, 3\)\. .* One straight cut, along the whole line through two points: a cut through \(0, 0\) and \(3, 3\)\.$/,
  );
  assert.match(
    cuts.describe({ kind: "cuts", shape: "rectangle", size: [5, 2] }),
    /^A white rectangle, 5 wide and 2 high, from \(0, 0\) to \(5, 2\)\./,
  );
  for (const s of examples("cuts") as Obj[]) assert.doesNotMatch(cuts.describe(s), /piece/);
});

test("every limit refuses with its path", () => {
  const disc = { kind: "cuts", shape: "circle", size: 3 };
  const lines = (...c: unknown[]) => ({ ...disc, cuts: c });
  const one = cut([0, 3], [6, 3]);
  const on = (...t: unknown[]) => ({ ...disc, things: t });
  const cases: [Obj, string][] = [
    [{ ...disc, slices: 3 }, "scene.slices: not a member of this kind"],
    [{ ...disc, shape: "triangle" }, "shape: must be one of circle, ring, rectangle, cells"],
    [{ ...disc, size: 7 }, "size: must be from 2 to 6"],
    [{ ...disc, size: 2.5 }, "size: must be a whole number"],
    [{ ...disc, cells: ["##"] }, "cells: only a shape of squares has cells"],
    [{ ...disc, grid: true }, "grid: only a rectangle or a shape of squares has a grid"],
    [{ ...disc, grid: "yes" }, "grid: must be true or false"],
    [{ ...disc, color: "teal" }, "color: must be a colour"],
    [{ kind: "cuts", shape: "ring", size: 4 }, "size: must be a list"],
    [{ kind: "cuts", shape: "ring", size: [4] }, "size: must hold at least 2"],
    [{ kind: "cuts", shape: "ring", size: [7, 2] }, "size[0]: must be from 3 to 6"],
    [{ kind: "cuts", shape: "ring", size: [4, 4] }, "size[1]: must be from 1 to 3"],
    [{ kind: "cuts", shape: "rectangle", size: [13, 2] }, "size[0]: must be from 1 to 12"],
    [{ kind: "cuts", shape: "rectangle", size: [2, 0] }, "size[1]: must be from 1 to 12"],
    [
      { kind: "cuts", shape: "cells", cells: ["##"], size: 2 },
      "size: a shape of squares takes its size from cells",
    ],
    [{ kind: "cuts", shape: "cells", cells: "##" }, "cells: must be a list"],
    [{ kind: "cuts", shape: "cells", cells: Array(11).fill("#") }, "cells: must hold at most 10"],
    [
      { kind: "cuts", shape: "cells", cells: ["#x"] },
      'cells[0]: must be a row of "#" for a square and "." for none, as "##.#"',
    ],
    [{ kind: "cuts", shape: "cells", cells: ["#".repeat(11)] }, "cells[0]: at most 10 squares"],
    [{ kind: "cuts", shape: "cells", cells: ["##", ".."] }, "cells[1]: must hold a square"],
    [{ kind: "cuts", shape: "cells", cells: ["#"] }, "cells: must hold at least 2 squares"],
    [
      { kind: "cuts", shape: "cells", cells: ["#.#"] },
      "cells: the squares must hold together, side to side, in one shape",
    ],
    [
      { kind: "cuts", shape: "cells", cells: ["##.", "#.#", "###"] },
      "cells: two squares touch only at a corner, at [2, 1]",
    ],
    [{ ...disc, cuts: "across" }, "cuts: must be a list"],
    [{ ...disc, cuts: [] }, "cuts: must hold at least 1"],
    [lines(...Array(9).fill(one)), "cuts: must hold at most 8"],
    [lines("across"), 'cuts[0]: must be a cut, as {"through": [[0, 1], [6, 4]]}'],
    [lines({ ...one, width: 2 }), "cuts[0].width: not a member of a cut"],
    [lines({ through: [[0, 3]] }), "cuts[0].through: must hold at least 2"],
    [lines({ through: [[0, 3], [6]] }), "cuts[0].through[1]: must be a point [x, y], as [2, 3.5]"],
    [
      lines({
        through: [
          [0, 3.3],
          [6, 3],
        ],
      }),
      "cuts[0].through[0][1]: must be a number from -2 to 14, whole or a half",
    ],
    [
      lines({
        through: [
          [15, 3],
          [6, 3],
        ],
      }),
      "cuts[0].through[0][0]: must be a number from -2 to 14, whole or a half",
    ],
    [
      lines({
        through: [
          [1, 1],
          [1, 1],
        ],
      }),
      "cuts[0].through: the two points must differ",
    ],
    [lines({ ...one, color: "teal" }), "cuts[0].color: must be a colour"],
    [
      lines({ ...one, color: "white" }),
      "cuts[0].color: would not show on the shape; take another colour",
    ],
    [
      lines({ ...one, color: "yellow" }),
      "cuts[0].color: would not show on the shape; take another colour",
    ],
    [lines({ ...one, label: "ABCD" }), "cuts[0].label: at most 3 characters"],
    [
      lines({ ...one, label: "A" }, cut([3, 0], [3, 6], { label: "A" })),
      'cuts[1].label: "A" names another cut too',
    ],
    [lines({ ...one, dashed: "yes" }), "cuts[0].dashed: must be true or false"],
    [
      {
        kind: "cuts",
        shape: "ring",
        size: [4, 2],
        things: [{ at: [1, 4], thing: "thing.candle" }],
      },
      "things: a ring holds no things; draw a circle",
    ],
    [{ ...disc, things: [] }, "things: must hold at least 1"],
    [on(...Array(17).fill({ at: [3, 3], thing: "thing.candle" })), "things: must hold at most 16"],
    [
      on("candle"),
      'things[0]: must be a thing at a point, as {"at": [2, 1], "thing": "thing.candle"}',
    ],
    [
      on({ at: [3, 3], thing: "thing.candle", size: 2 }),
      "things[0].size: not a member of a thing on the shape",
    ],
    [
      on({ at: [0.3, 3], thing: "thing.candle" }),
      "things[0].at[0]: must be a number from -2 to 14, whole or a half",
    ],
    [on({ at: [3, 3], thing: "candle" }), 'things[0].thing: "candle" is not an object of the list'],
  ];
  for (const [s, problem] of cases)
    assert.ok(refuse(s).includes(problem), `${problem}\n${refuse(s).join("\n")}`);
});

test("the check refuses a cut or a thing a child could misread, and lets exact meetings stand", () => {
  const disc = (size: number, ...c: object[]) => ({ kind: "cuts", shape: "circle", size, cuts: c });
  assert.deepEqual(refuse(disc(3, cut([7, 0], [7, 6]))), [
    "cuts[0]: misses the shape; a cut runs across it",
  ]);
  assert.deepEqual(refuse(disc(3, cut([0, 1], [6, 1]), cut([1, 1], [2, 1]))), [
    "cuts[1]: lies on cuts[0]; draw each line once",
  ]);
  assert.deepEqual(refuse(disc(6, cut([0, 4], [4, 0]))), [
    "cuts[0]: only grazes the edge of the shape; move it further in",
  ]);
  assert.deepEqual(
    refuse({ kind: "cuts", shape: "ring", size: [4, 2], cuts: [cut([0, 2], [8, 2])] }),
    ["cuts[0]: grazes the edge of the hole; pass through the hole or keep clear of it"],
  );
  const bar = (...c: object[]) => ({ kind: "cuts", shape: "rectangle", size: [6, 4], cuts: c });
  assert.deepEqual(refuse(bar(cut([-2, -1], [6, 3.5]))), [
    "cuts[0]: passes a hair from the corner [0, 0]; pass through it or keep clear of it",
  ]);
  // Through the corners themselves, the cuts stand.
  assert.deepEqual(refuse(bar(cut([0, 0], [6, 4]), cut([6, 0], [0, 4]))), []);
  assert.deepEqual(refuse(disc(4, cut([0, 4], [8, 4]), cut([0, 3.5], [8, 4.5]))), [
    "cuts[1]: crosses cuts[0] at a sliver of an angle; turn it further",
  ]);
  assert.deepEqual(refuse(disc(4, cut([0, 4], [8, 4]), cut([0, 4.5], [14, 4]))), [
    "cuts[1]: runs a hair from cuts[0]; keep them further apart",
  ]);
  assert.deepEqual(refuse(disc(4, cut([7, 0], [7, 8]), cut([0, 6.5], [8, 6.5]))), [
    "cuts[1]: meets cuts[0] a hair from the edge; meet on it or further in",
  ]);
  // Two cuts that meet on the edge itself stand.
  assert.deepEqual(refuse(disc(4, cut([0, 4], [4, 0]), cut([4, 0], [8, 4]))), []);
  const near = refuse(disc(4, cut([0, 4], [8, 4]), cut([4, 0], [4, 8]), cut([0, 5], [8, 3.5])));
  assert.ok(
    near.includes(
      "cuts[2]: passes a hair from where cuts[0] and cuts[1] meet; pass through it or keep clear of it",
    ),
    near.join("\n"),
  );
  assert.ok(
    near.includes(
      "cuts[2]: crosses cuts[1] a hair from where cuts[0] and cuts[1] meet; meet at one point or further apart",
    ),
    near.join("\n"),
  );
  // Through the very point where the others meet, the third cut stands.
  assert.deepEqual(
    refuse(disc(4, cut([0, 4], [8, 4]), cut([4, 0], [4, 8]), cut([0, 0], [8, 8]))),
    [],
  );
  // With a ruled grid the corners of every square count, not only those of the outline.
  const ruled = {
    kind: "cuts",
    shape: "rectangle",
    size: [7, 5],
    grid: true,
    cuts: [cut([0, 0], [7, 5])],
  };
  assert.ok(refuse(ruled).some((p) => p.startsWith("cuts[0]: passes a hair from the corner")));
  assert.deepEqual(refuse({ ...ruled, grid: false }), []);
  const things = (...t: [number, number][]) => ({
    kind: "cuts",
    shape: "circle",
    size: 3,
    cuts: [cut([0, 3], [6, 3])],
    things: t.map((at) => ({ at, thing: "thing.candle" })),
  });
  assert.deepEqual(refuse(things([0, 2])), [
    "things[0].at: the thing would stand over the edge of the shape; move it in",
  ]);
  assert.deepEqual(refuse(things([3, 3])), [
    "things[0].at: the thing lies on cuts[0]; move it off the cut",
  ]);
  assert.deepEqual(refuse(things([2, 2], [2.5, 2])), [
    "things[1].at: the thing overlaps things[0]",
  ]);
  assert.deepEqual(
    refuse({
      kind: "cuts",
      shape: "rectangle",
      size: [4, 2],
      things: [{ at: [5, 1], thing: "thing.candle" }],
    }),
    ["things[0].at: the thing would stand over the edge of the shape; move it in"],
  );
  // A tag between the teeth of a comb covers the comb; two tags at one end overlap.
  assert.ok(
    refuse({
      kind: "cuts",
      shape: "cells",
      cells: ["#.########", "#.########", "##########"],
      cuts: [cut([1.5, 4], [1.5, -1], { label: "ABC" })],
    }).includes("cuts[0].label: its tag covers the shape; label the other end"),
  );
  const tags = refuse(
    disc(4, cut([0, 4], [8, 4], { label: "A" }), cut([0, 6], [8, 4], { label: "B" })),
  );
  assert.ok(tags.includes("cuts[1].label: its tag overlaps the tag of cuts[0]"), tags.join("\n"));
  const across = refuse({
    kind: "cuts",
    shape: "cells",
    cells: ["#..#", "####"],
    cuts: [cut([-1, 0.5], [5, 0.5]), cut([1.5, 3], [1.5, -1], { label: "B" })],
  });
  assert.deepEqual(across, ["cuts[1].label: its tag covers cuts[0]"]);
  // A scene that fails its members is not laid out.
  assert.deepEqual(
    refuse({ kind: "cuts", shape: "circle", size: 9, cuts: [cut([0, 0], [1, 1])] }),
    ["size: must be from 2 to 6"],
  );
});

test("the pieces are counted exactly: corners, sides, the hole, one point of three cuts", () => {
  const disc = (...c: object[]) => scene({ shape: "circle", size: 4, cuts: c });
  assert.equal(count(disc()), 1);
  assert.equal(count(disc(cut([0, 4], [8, 4]))), 2);
  assert.equal(count(disc(cut([0, 4], [8, 4]), cut([4, 0], [4, 8]), cut([0, 0], [8, 8]))), 6);
  assert.equal(
    count(disc(cut([0, 4], [8, 3.5]), cut([0.5, 1.5], [5.5, 8]), cut([7.5, 1.5], [2.5, 8]))),
    7,
  );
  // Two cuts that meet on the rim part no more than two that never meet.
  assert.equal(count(disc(cut([0, 4], [4, 0]), cut([4, 0], [8, 4]))), 3);
  const ring = (...c: object[]) => scene({ shape: "ring", size: [4, 2], cuts: c });
  assert.equal(count(ring()), 1);
  assert.equal(count(ring(cut([0, 1], [8, 1]))), 2);
  assert.equal(count(ring(cut([0, 4], [8, 4]))), 2);
  assert.equal(count(ring(cut([0, 1], [8, 1]), cut([0, 7], [8, 7]))), 3);
  assert.equal(count(ring(cut([0, 4], [8, 4]), cut([4, 0], [4, 8]))), 4);
  assert.equal(count(ring(cut([0, 3.5], [8, 3.5]), cut([1, 0], [1, 8]))), 4);
  const bar = (...c: object[]) => scene({ shape: "rectangle", size: [6, 4], cuts: c });
  assert.equal(count(bar(cut([0, 0], [6, 4]), cut([6, 0], [0, 4]), cut([0, 2], [6, 2]))), 6);
  // Along a side between squares, and through a corner of a square.
  assert.equal(count(bar(cut([2, -1], [2, 5]))), 2);
  assert.equal(count(bar(cut([2, -1], [2, 5]), cut([0, 0], [4, 4]))), 4);
  const comb = scene({
    shape: "cells",
    cells: ["#.#.#.#", "#.#.#.#", "#######"],
    cuts: [cut([-1, 1.5], [8, 1.5])],
  });
  assert.equal(count(comb), 5);
  // Along the line between the teeth and the back of the comb, the teeth come off.
  assert.equal(count({ ...comb, cuts: [cut([-1, 2], [8, 2])] }), 5);
  const frame = scene({
    shape: "cells",
    cells: ["#####", "#...#", "#...#", "#####"],
    cuts: [cut([2.5, -1], [2.5, 5])],
  });
  assert.equal(count(frame), 2);
  assert.equal(count({ ...frame, cuts: [] }), 1);
  // Which piece holds a point: the same key on one piece, another across a cut.
  const pieces = piecesOf(bar(), [cut([3, 0], [3, 4])]);
  assert.equal(pieces.keyOf([1, 1]), pieces.keyOf([1.5, 3.5]));
  assert.notEqual(pieces.keyOf([1, 1]), pieces.keyOf([5, 1]));
  const round = piecesOf(disc(), [cut([0, 4], [8, 4])]);
  assert.notEqual(round.keyOf([4, 2]), round.keyOf([4, 6]));
  // The squares a cut passes through the inside of, and none along a side.
  const board = scene({ shape: "rectangle", size: [6, 4] });
  assert.equal(squaresCrossed(board, cut([0, 0], [6, 4]) as never).length, 8);
  assert.equal(squaresCrossed(board, cut([2, -1], [2, 5]) as never).length, 0);
  assert.equal(
    squaresCrossed(scene({ shape: "circle", size: 3 }), cut([0, 0], [6, 6]) as never).length,
    0,
  );
});

test("the geometry of fractions: crossings, sides, lines and squares", () => {
  const l = lineThrough([0, 0], [4, 2]);
  const m = lineThrough([0, 2], [4, 0]);
  const at = meet(l, m)!;
  assert.deepEqual(where(at), { x: 2, y: 1 });
  assert.ok(samePoint(at, point([2, 1])));
  assert.equal(meet(l, lineThrough([0, 1], [4, 3])), undefined);
  assert.equal(side(l, point([2, 1])), 0);
  assert.notEqual(side(l, point([0, 1])), side(l, point([1, 0])));
  assert.ok(sameLine(l, lineThrough([6, 3], [-2, -1])));
  assert.ok(!sameLine(l, m));
  assert.ok(crossesSquare(l, 1, 0));
  assert.ok(!crossesSquare(lineThrough([1, 0], [1, 5]), 1, 0));
  // A thirds point is a crossing of two lines of half points, kept as a fraction.
  const third = meet(lineThrough([0, 0], [3, 1]), lineThrough([1, 0], [1, 5]))!;
  assert.ok(samePoint(third, { x: 6, y: 2, d: 3 }));
  assert.equal(roundPieces({ cx: 8, cy: 8, outer: 8, inner: 4 }, []), 1);
  assert.equal(cutSquares([[0, 0]], []).pieces, 1);
  assert.equal(cutSquares([[0, 0]], []).pieceOf(point([5, 5])), -1);
});

/** A small generator of numbers that gives the same run every time. */
function numbers(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
}

/**
 * sampled counts the pieces of a scene the slow way: points of a fine grid inside the shape and
 * off every cut, joined where they stand side by side, step units apart.
 */
function sampled(s: CutsScene, step: number): number {
  const lines = (s.cuts ?? []).map((c) => {
    const [[x1, y1], [x2, y2]] = c.through;
    const len = Math.hypot(x2 - x1, y2 - y1);
    return { a: (y2 - y1) / len, b: (x1 - x2) / len, c: (x2 * y1 - x1 * y2) / len };
  });
  const box =
    s.shape === "circle"
      ? 2 * (s.size as number)
      : s.shape === "ring"
        ? 2 * (s.size as [number, number])[0]
        : 0;
  const w = box || Math.max(...(s.cells ?? []).map((r) => r.length));
  const h = box || (s.cells ?? []).length;
  const inside = (x: number, y: number) => {
    if (s.shape === "circle") return Math.hypot(x - w / 2, y - w / 2) < w / 2;
    if (s.shape === "ring") {
      const d = Math.hypot(x - w / 2, y - w / 2);
      return d < w / 2 && d > (s.size as [number, number])[1];
    }
    return s.cells![Math.floor(y)]?.[Math.floor(x)] === "#";
  };
  const nx = Math.ceil(w / step);
  const ny = Math.ceil(h / step);
  const mark = new Int32Array(nx * ny).fill(-1);
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const x = (i + 0.5) * step;
      const y = (j + 0.5) * step;
      const off = lines.every((l) => Math.abs(l.a * x + l.b * y + l.c) > 0.6 * step);
      if (inside(x, y) && off) mark[j * nx + i] = 0;
    }
  let pieces = 0;
  let label = 0;
  for (let k = 0; k < mark.length; k++) {
    if (mark[k] !== 0) continue;
    label++;
    const todo = [k];
    mark[k] = label;
    let size = 0;
    while (todo.length > 0) {
      const p = todo.pop()!;
      size++;
      const [i, j] = [p % nx, Math.floor(p / nx)];
      for (const [di, dj] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const [a, b] = [i + di, j + dj];
        if (a < 0 || b < 0 || a >= nx || b >= ny || mark[b * nx + a] !== 0) continue;
        mark[b * nx + a] = label;
        todo.push(b * nx + a);
      }
    }
    // A lone sample or two at the tip of a narrow wedge, cut off by the bands, is no piece.
    if (size > 2) pieces++;
  }
  return pieces;
}

test("the exact count agrees with a count of fine samples on random scenes the check passes", () => {
  const next = numbers(20261130);
  const pick = (k: number) => Math.floor(next() * k);
  const half = (lo: number, hi: number) => lo + pick(2 * (hi - lo) + 1) / 2;
  const shapes = [
    () => ({ shape: "circle", size: 2 + pick(3) }),
    () => ({ shape: "ring", size: [3 + pick(2), 1 + pick(2)] }),
    () => {
      const rows = Array.from({ length: 2 + pick(3) }, () =>
        Array.from({ length: 5 }, () => (next() < 0.7 ? "#" : ".")).join(""),
      );
      return { shape: "cells", cells: rows };
    },
  ];
  let tried = 0;
  for (let round = 0; round < 1500 && tried < 45; round++) {
    const s = scene({
      ...shapes[round % 3]!(),
      cuts: Array.from({ length: 1 + pick(4) }, () =>
        cut([half(-1, 9), half(-1, 9)], [half(-1, 9), half(-1, 9)]),
      ),
    });
    if (refuse(s as Obj).length > 0) continue;
    tried++;
    assert.equal(count(s), sampled(s, 0.02), JSON.stringify(s));
  }
  assert.ok(tried >= 45, `only ${tried} random scenes passed the check`);
});

test("on a disc, every cut adds one piece and one more for each crossing inside", () => {
  const next = numbers(7);
  const half = () => Math.floor(next() * 17) / 2;
  let tried = 0;
  for (let round = 0; round < 3000 && tried < 200; round++) {
    const c = Array.from({ length: 1 + Math.floor(next() * 6) }, () =>
      cut([half(), half()], [half(), half()]),
    );
    const s = scene({ shape: "circle", size: 4, cuts: c });
    // Degenerate cuts are refused by the check, which this count does not need.
    const lines = c.map((x) => lineThrough(x.through[0] as At, x.through[1] as At));
    if (lines.some((l, i) => lines.slice(0, i).some((k) => sameLine(l, k)))) continue;
    if (lines.some((l) => !crossesDisc(l))) continue;
    tried++;
    const points: { at: ReturnType<typeof point>; through: number }[] = [];
    lines.forEach((l, i) => {
      for (let j = 0; j < i; j++) {
        const at = meet(l, lines[j]!);
        if (!at || !insideDisc(at)) continue;
        if (!points.some((p) => samePoint(p.at, at))) points.push({ at, through: 0 });
      }
    });
    for (const p of points) p.through = lines.filter((l) => side(l, p.at) === 0).length;
    const expected = 1 + lines.length + points.reduce((sum, p) => sum + p.through - 1, 0);
    assert.equal(count(s), expected, JSON.stringify(c));
  }
  assert.ok(tried >= 200);
});

/** The disc of radius 4 about (4, 4), in doubled units, as the tests above draw it. */
function crossesDisc(l: { a: number; b: number; c: number }): boolean {
  const s = l.a * 8 + l.b * 8 + l.c;
  return s * s < 64 * (l.a * l.a + l.b * l.b);
}

function insideDisc(p: { x: number; y: number; d: number }): boolean {
  const dx = p.x - 8 * p.d;
  const dy = p.y - 8 * p.d;
  return dx * dx + dy * dy < 64 * p.d * p.d;
}
