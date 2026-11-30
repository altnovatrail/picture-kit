import assert from "node:assert/strict";
import { test } from "node:test";
import { noto } from "../src/index.ts";
import { trihex } from "../src/kinds/trihex.ts";
import {
  boardOf,
  coefficientsOf,
  indexOf,
  partsOf,
  perimeterOf,
  shapeKey,
  solvePyramid,
  stepsOf,
  trianglesOf,
  wallsOf,
} from "../src/kinds/trihex-parts.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { render } from "../src/render.ts";
import { examples, uses } from "./uses.ts";

const gallery = examples("trihex") as Obj[];

function checked(scene: Obj): string[] {
  const problems: string[] = [];
  trihex.check(scene, problems);
  return problems;
}

function drawn(scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(checked(scene), []);
  const pen = new Pen();
  const size = trihex.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

const parts = (svg: string, name: string) => svg.split(`class="${name}"`).length - 1;
const texts = (svg: string, words: string) => svg.split(`>${words}</text>`).length - 1;
const tri = (shape: object, more: Obj = {}): Obj => ({
  kind: "trihex",
  lattice: "triangle",
  shape,
  ...more,
});
const hex = (shape: object, more: Obj = {}): Obj => ({
  kind: "trihex",
  lattice: "hex",
  shape,
  ...more,
});

test("every cell, wall, number and thing of a board is drawn once", () => {
  const sizes: [Obj, number][] = [
    [tri({ triangle: 1 }), 1],
    [tri({ triangle: 8 }), 64],
    [tri({ hexagon: 1 }), 6],
    [tri({ hexagon: 4 }), 96],
    [hex({ triangle: 8 }), 36],
    [hex({ hexagon: 2 }), 7],
    [hex({ hexagon: 5 }), 61],
    [hex({ honeycomb: [8, 8] }), 64],
    [hex({ honeycomb: [1, 2] }), 2],
  ];
  for (const [scene, cells] of sizes) {
    const { svg, width, height } = drawn(scene);
    assert.equal(parts(svg, "cell"), cells, JSON.stringify(scene));
    assert.ok(width <= 640 && height <= 640, `${width} ${height}`);
  }
  const walls = drawn(gallery[19]!).svg;
  assert.equal(parts(walls, "cell"), 37);
  assert.equal(parts(walls, "wall"), 10);
  assert.equal(uses(walls, "1f41d"), 1);
  const cut = drawn(gallery[8]!).svg;
  assert.equal(parts(cut, "wall"), 6);
  const sums = drawn(gallery[16]!).svg;
  for (const k of ["57", "13", "6", "3", "4", "?"]) assert.equal(texts(sums, k), 1, k);
  const stars = drawn(
    hex(
      { hexagon: 2 },
      {
        rule: "counts",
        mark: "nature.star",
        cells: [
          { at: [2, 2], text: "2" },
          { at: [1, 1], mark: true },
          { at: [3, 2], mark: true },
        ],
      },
    ),
  ).svg;
  assert.equal(uses(stars, "2b50"), 2);
  assert.match(stars, /class="cell"[^>]*fill="#eef1f6"/);
  const green = drawn(
    tri({ triangle: 2 }, { cells: [{ at: [2, 2], fill: "green", text: "12" }] }),
  ).svg;
  assert.match(green, /class="cell"[^>]*fill="#3cae5c"/);
  assert.match(green, /fill="#ffffff"[^>]*>12<\/text>/);
});

test("each limit is refused with its path", () => {
  const two = (more: Obj) => tri({ triangle: 2 }, more);
  const pyramid = (rule: string, cells: unknown[], more: Obj = {}) =>
    hex({ triangle: 3 }, { rule, cells, ...more });
  const flower = (cells: unknown[], more: Obj = {}) =>
    hex({ hexagon: 2 }, { rule: "counts", cells, ...more });
  const cases: [Obj, string[]][] = [
    [{ kind: "trihex" }, ["lattice: must be one of triangle, hex"]],
    [
      tri(3 as unknown as object, { size: 1 }),
      [
        "scene.size: not a member of this kind",
        'shape: must be {"triangle": n}, {"hexagon": n} or {"honeycomb": [rows, columns]}',
      ],
    ],
    [tri({}), ["shape: give one of triangle, hexagon and honeycomb"]],
    [tri({ triangle: 3, hexagon: 2 }), ["shape: give one of triangle, hexagon and honeycomb"]],
    [
      tri({ circle: 3 }),
      [
        "shape.circle: not a member of a shape",
        "shape: give one of triangle, hexagon and honeycomb",
      ],
    ],
    [tri({ triangle: 9 }), ["shape.triangle: must be from 1 to 8"]],
    [tri({ hexagon: 5 }), ["shape.hexagon: must be from 1 to 4"]],
    [hex({ triangle: 1 }), ["shape.triangle: must be from 2 to 8"]],
    [hex({ hexagon: 6 }), ["shape.hexagon: must be from 2 to 5"]],
    [tri({ honeycomb: [2, 3] }), ["shape.honeycomb: a honeycomb is of hexagons; give lattice hex"]],
    [hex({ honeycomb: [2] }), ["shape.honeycomb: must hold at least 2"]],
    [
      hex({ honeycomb: [9, 1] }),
      ["shape.honeycomb[0]: must be from 1 to 8", "shape.honeycomb[1]: must be from 2 to 8"],
    ],
    [
      two({
        cells: [
          7,
          { at: [1, 1] },
          { at: [3, 1], fill: "red" },
          { at: [2, 4], fill: "white", text: "1234", thing: "x" },
          { at: [1, 1], ask: 1, mark: 2 },
          { at: [2, 1], fill: "red", colour: 1 },
          { at: [2], text: "1" },
        ],
      }),
      [
        "cells: must hold at most 4",
        "cells[0]: must be a cell with at, and fill, text, thing, mark or ask",
        "cells[1]: give fill, text, thing, mark or ask",
        "cells[2].at[0]: must be from 1 to 2",
        "cells[3].at[1]: must be from 1 to 3",
        "cells[3].fill: must be a colour other than white, the ground of every cell",
        "cells[3]: holds one of text, thing, mark and ask",
        "cells[3].text: at most 3 characters",
        'cells[3].thing: "x" is not an object of the list',
        "cells[4].at: cells[1] stands there too",
        "cells[4]: holds one of text, thing, mark and ask",
        "cells[4].ask: must be true",
        "cells[4].mark: must be true",
        "cells[5].colour: not a member of this kind",
        "cells[6].at: must be [row, place], counted from 1 at the top and the left",
      ],
    ],
    [two({ cells: [] }), ["cells: must hold at least 1"]],
    [
      two({
        walls: [
          [
            [1, 1],
            [2, 2],
          ],
          [
            [1, 1],
            [2, 1],
          ],
          [
            [2, 2],
            [1, 1],
          ],
          [[1, 1]],
          7,
          [
            [1, 1],
            [3, 1],
          ],
        ],
      }),
      [
        "walls[1]: a wall stands between two cells that share a side",
        "walls[2]: another wall stands between these cells",
        "walls[3]: must hold at least 2",
        "walls[4]: must be a list",
        "walls[5][1][0]: must be from 1 to 2",
      ],
    ],
    [two({ rule: "magic" }), ["rule: must be one of sum, difference, colour, counts"]],
    [
      two({
        colours: ["red", "blue", "green"],
        mark: "nature.star",
        cells: [{ at: [1, 1], mark: true }],
      }),
      [
        "colours: only a board of rule colour has colours",
        "mark: only a board of rule counts has mark",
        "cells[0]: only a board of rule counts holds marks",
      ],
    ],
    [
      tri({ triangle: 3 }, { rule: "sum" }),
      ['rule: sum builds a pyramid of hexagons; give lattice hex and shape {"triangle": n}'],
    ],
    [
      pyramid("sum", [
        { at: [1, 1], thing: "animal.bee" },
        { at: [2, 1], text: "x" },
        { at: [3, 1], text: "-1" },
      ]),
      [
        "cells[0]: a pyramid holds numbers and ?, not things",
        "cells[1].text: a pyramid of sums holds whole numbers",
        "cells[2].text: a pyramid of sums holds whole numbers",
      ],
    ],
    [
      pyramid("difference", [{ at: [2, 1], text: "x" }]),
      ["cells[0].text: a pyramid of differences holds whole numbers"],
    ],
    [
      pyramid("sum", [
        { at: [1, 1], text: "10" },
        { at: [2, 1], text: "5" },
        { at: [2, 2], text: "4" },
        { at: [3, 1], text: "2" },
        { at: [3, 2], text: "3" },
      ]),
      ["cells[0]: the cells below (1, 1) make it 9"],
    ],
    [
      pyramid("difference", [
        { at: [2, 1], text: "5" },
        { at: [3, 1], text: "2" },
        { at: [3, 2], text: "3" },
      ]),
      ["cells[0]: the cells below (2, 1) make it 1"],
    ],
    [
      pyramid("colour", [{ at: [1, 1], ask: true }], { colours: ["red", "red", "white"] }),
      ["colours[1]: names red twice", "colours[2]: must be a colour other than white"],
    ],
    [pyramid("colour", [{ at: [1, 1], ask: true }]), ["colours: must be a list"]],
    [
      pyramid(
        "colour",
        [
          { at: [1, 1], text: "1" },
          { at: [2, 1], fill: "green" },
          { at: [3, 1], fill: "red" },
          { at: [3, 2], fill: "blue" },
        ],
        { colours: ["red", "blue", "yellow"] },
      ),
      [
        "cells[0]: a pyramid of colours holds colours and ?",
        "cells[1].fill: must be one of the colours, red, blue and yellow",
      ],
    ],
    [
      pyramid(
        "colour",
        [
          { at: [2, 1], fill: "red" },
          { at: [3, 1], fill: "red" },
          { at: [3, 2], fill: "blue" },
        ],
        { colours: ["red", "blue", "yellow"] },
      ),
      ["cells[0]: the cells below (2, 1) make it yellow"],
    ],
    [
      flower([
        { at: [2, 2], text: "7" },
        { at: [1, 1], text: "x" },
        { at: [3, 1], thing: "animal.bee" },
      ]),
      [
        "cells[0]: counts 7, and only 5 cells beside it can hold a mark",
        "cells[1].text: a number on a board of counts counts the cells beside it",
        "cells[2]: a board of counts holds numbers and marks, not things",
      ],
    ],
    [
      flower(
        [
          { at: [1, 1], text: "1" },
          { at: [1, 2], mark: true },
          { at: [2, 2], mark: true },
        ],
        { mark: { ask: true } },
      ),
      [
        "mark: a mark is a thing that can be seen, not ask or empty",
        "cells[0]: counts 1, and 2 marks beside it are given",
      ],
    ],
    [flower([{ at: [1, 1], mark: true }]), ["rule: a board of counts needs a number in a cell"]],
    [
      flower([{ at: [1, 1], text: "1" }], { mark: "thing.nope" }),
      ['mark: "thing.nope" is not an object of the list'],
    ],
  ];
  for (const [scene, problems] of cases)
    assert.deepEqual(checked(scene), problems, JSON.stringify(scene));
});

test("the words name the board, its rows, every cell that holds something and every wall", () => {
  assert.equal(
    trihex.describe(
      tri(
        { triangle: 2 },
        {
          walls: [
            [
              [1, 1],
              [2, 2],
            ],
          ],
          cells: [{ at: [2, 1], fill: "green", thing: "animal.bee" }],
        },
      ),
    ),
    "A big triangle of side 2, pointing up, cut into 4 small triangles in 2 rows of 1 and 3: in each row from the left they point up and down in turn, the first pointing up. Two small triangles touch when they share a side. Cells are (row, place), counted from 1 at the top, and from the left in each row. (2, 1) is green and holds a bee. Every other cell is white and empty. A thick line stands between (1, 1) and (2, 2).",
  );
  assert.match(
    trihex.describe(gallery[9]!),
    /^A hexagon of side 2 cut into 24 small triangles in 4 rows of 5, 7, 7 and 5: in each row from the left they point up and down in turn, the first pointing up in rows 1 and 2 and down in the others\..* Every cell is white and empty\.$/,
  );
  assert.match(
    trihex.describe(gallery[16]!),
    /^A pyramid of 15 hexagons in 5 rows, a point of each at the top: 1, 2, 3, 4 and 5 from the top\. Each hexagon above the bottom row rests on the two below it\..* \(1, 1\) holds 57; \(3, 2\) holds 13; \(4, 2\) holds 6; \(5, 1\) holds 3; \(5, 3\) holds \?; \(5, 5\) holds 4\./,
  );
  assert.match(
    trihex.describe(gallery[4]!),
    /^A hexagon of hexagons, side 3, a point of each at the top: 19 hexagons in 5 rows of 3, 4, 5, 4 and 3\./,
  );
  assert.match(
    trihex.describe(gallery[10]!),
    /^A honeycomb of 20 hexagons, a point of each at the top, in 4 rows of 5, rows 2 and 4 standing half a hexagon to the right of the others\..*The cells with a number have a grey ground\.$/,
  );
  assert.match(
    trihex.describe(
      hex(
        { honeycomb: [2, 3] },
        {
          rule: "counts",
          cells: [
            { at: [1, 1], text: "1" },
            { at: [2, 2], mark: true },
          ],
        },
      ),
    ),
    /in 2 rows of 3, row 2 standing half a hexagon to the right of the 1st\..* \(2, 2\) holds a black ball\./,
  );
  assert.match(
    trihex.describe(hex({ honeycomb: [1, 3] })),
    /^A honeycomb of 3 hexagons, a point of each at the top, in 1 row of 3\./,
  );
  assert.match(
    trihex.describe(gallery[19]!),
    /\(4, 7\) holds a pot of honey\. Every other cell is white and empty\. Thick lines stand between \(4, 1\) and \(4, 2\), \(3, 1\) and \(4, 2\),/,
  );
});

test("the board's geometry counts triangles, sides, parts and steps", () => {
  // Triangles of every size in a big triangle of side n: 1, 5, 13, 27, 48, 78, 118, 170.
  [1, 5, 13, 27, 48, 78, 118, 170].forEach((k, i) => {
    const b = boardOf("triangle", { triangle: i + 1 });
    assert.equal(
      trianglesOf(b, () => true),
      k,
      String(i + 1),
    );
  });
  const hexagon = boardOf("triangle", { hexagon: 2 });
  assert.equal(
    trianglesOf(hexagon, () => true),
    38,
  );
  assert.equal(
    trianglesOf(hexagon, () => true, 2),
    12,
  );
  assert.equal(
    trianglesOf(hexagon, () => false),
    0,
  );
  const all = (b: ReturnType<typeof boardOf>) => new Set(b.cells.map((_, i) => i));
  assert.equal(perimeterOf(hexagon, all(hexagon)), 12);
  const flower = boardOf("hex", { hexagon: 2 });
  assert.equal(perimeterOf(flower, all(flower)), 18);
  assert.deepEqual(flower.rows, [2, 3, 2]);
  assert.deepEqual(boardOf("hex", { honeycomb: [3, 2] }).next[0], [1, 2]);
  // The flower's middle touches all six, and a corner three.
  assert.equal(flower.next[indexOf(flower, 2, 2)]!.length, 6);
  assert.equal(flower.next[indexOf(flower, 1, 1)]!.length, 3);
  assert.equal(indexOf(flower, 4, 1), -1);
  // A wall round the middle leaves it alone, and no step reaches it.
  const middle = indexOf(flower, 2, 2);
  const ring = wallsOf(flower.next[middle]!.map((j) => [middle, j] as const));
  assert.equal(partsOf(flower, ring).length, 2);
  assert.equal(stepsOf(flower, 0, middle, ring, new Set()), undefined);
  assert.equal(stepsOf(flower, 0, 6, new Set(), new Set()), 2);
  assert.equal(stepsOf(flower, 0, 6, new Set(), new Set([middle])), 3);
  assert.equal(stepsOf(flower, 0, 0, new Set(), new Set()), 0);
  // Shapes: a turned or flipped piece has the key of the piece; a different piece does not.
  const big = boardOf("triangle", { triangle: 4 });
  const at = (...places: [number, number][]) => places.map(([r, p]) => indexOf(big, r, p));
  const top = shapeKey(big, at([1, 1], [2, 1], [2, 2], [2, 3]));
  assert.equal(shapeKey(big, at([3, 1], [4, 1], [4, 2], [4, 3])), top);
  assert.equal(shapeKey(big, at([3, 2], [3, 3], [3, 4], [4, 4])), top);
  const strip = shapeKey(big, at([3, 1], [3, 2], [3, 3], [3, 4]));
  assert.notEqual(strip, top);
  assert.equal(shapeKey(big, at([4, 4], [4, 5], [4, 6], [4, 7])), strip);
  assert.equal(shapeKey(big, at([4, 3], [4, 4], [4, 5], [4, 6])), strip);
});

test("a pyramid is solved exactly where its cells fix the asked one, and only there", () => {
  assert.deepEqual(coefficientsOf(4, 1, 1, "sum"), [1, 3, 3, 1]);
  assert.deepEqual(coefficientsOf(4, 2, 2, "sum"), [0, 1, 2, 1]);
  assert.deepEqual(coefficientsOf(4, 1, 1, "colour"), [2, 0, 0, 2]);
  const u = undefined;
  // Sums: the top from the bottom; a bottom cell from the top and the others.
  assert.deepEqual(solvePyramid("sum", [[u], [u, u], [4, 2, 5]], 1, 1), { is: "value", value: 13 });
  assert.deepEqual(solvePyramid("sum", [[13], [u, u], [4, u, 5]], 3, 2), { is: "value", value: 2 });
  // The top alone leaves the middle open; a top too small for the bottom leaves no filling.
  assert.deepEqual(solvePyramid("sum", [[13], [u, u], [u, u, u]], 3, 2), { is: "open" });
  assert.deepEqual(solvePyramid("sum", [[3], [u, u], [4, u, u]], 3, 2), { is: "none" });
  // A fraction or a number below 0 is no filling: 2x = 3, and 1 − 2 = x.
  assert.deepEqual(solvePyramid("sum", [[3], [u, u], [0, u, 0]], 3, 2), { is: "none" });
  assert.deepEqual(solvePyramid("sum", [[u], [1, u], [2, u, u]], 3, 2), { is: "none" });
  // Two cells giving the same sum twice are one equation, and contradicting it, none.
  assert.deepEqual(solvePyramid("sum", [[u], [6, u], [2, 4, u]], 1, 1), { is: "open" });
  assert.deepEqual(solvePyramid("sum", [[u], [6, u], [2, 5, u]], 1, 1), { is: "none" });
  // (2, 2) is 5 − 1 = 4, but then the bottom's middle is 1 − 2, below 0: no filling.
  assert.deepEqual(solvePyramid("sum", [[u], [1, u], [2, u, 5]], 2, 2), { is: "none" });
  assert.deepEqual(solvePyramid("sum", [[u], [3, u], [2, u, 5]], 2, 2), { is: "value", value: 6 });
  // The top of 8 rows is fixed, but a bottom row under it is sought among too many.
  const wide: (number | undefined)[][] = Array.from({ length: 8 }, (_, r) =>
    Array.from({ length: r + 1 }, () => undefined),
  );
  wide[0]![0] = 999;
  assert.deepEqual(solvePyramid("sum", wide, 1, 1), { is: "stopped" });
  // Colours: red 0, yellow 1, blue 2.
  assert.deepEqual(solvePyramid("colour", [[u], [u, u], [0, 2, 2]], 1, 1), {
    is: "value",
    value: 0,
  });
  assert.deepEqual(solvePyramid("colour", [[1], [u, u], [0, u, 2]], 3, 2), {
    is: "value",
    value: 1,
  });
  assert.deepEqual(solvePyramid("colour", [[1], [u, u], [u, u, u]], 3, 2), { is: "open" });
  assert.deepEqual(solvePyramid("colour", [[u], [0, u], [1, 1, u]], 3, 3), { is: "none" });
  // Differences build up only.
  assert.deepEqual(solvePyramid("difference", [[u], [u, u], [9, 4, 7]], 1, 1), {
    is: "value",
    value: 2,
  });
  assert.deepEqual(solvePyramid("difference", [[2], [u, u], [9, u, 7]], 3, 2), { is: "open" });
  assert.deepEqual(solvePyramid("difference", [[0], [u, u], [9, 4, 7]], 1, 1), { is: "none" });
});

test("every example passes its check and draws the same bytes twice", () => {
  assert.ok(gallery.length >= 20);
  for (const scene of gallery) {
    assert.deepEqual(checked(scene), [], JSON.stringify(scene));
    const a = render(scene, noto);
    assert.equal(a.svg, render(scene, noto).svg);
    assert.ok(a.width <= 640, String(a.width));
  }
});
