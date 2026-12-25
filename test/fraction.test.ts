import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { type Figure, fraction, shareOf } from "../src/kinds/fraction.ts";
import { Tongue } from "../src/lang.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";

function refuse(scene: Obj): string[] {
  const problems: string[] = [];
  fraction.check(scene, problems);
  return problems;
}

function paint(scene: Obj): string {
  assert.deepEqual(refuse(scene), []);
  const pen = new Pen();
  const { width, height } = fraction.draw(scene, pen);
  assert.ok(width > 0 && width <= 660 && height > 0, `size ${width} × ${height}`);
  return pen.markup();
}

const parts = (svg: string) => svg.split('class="part"').length - 1;
const texts = (svg: string) => (svg.match(/<text /g) ?? []).length;
const figures = (...list: Obj[]): Obj => ({ kind: "fraction", figures: list });

const examples = JSON.parse(
  readFileSync(resolve(import.meta.dirname, "../examples/scenes/fraction.json"), "utf8"),
) as Obj[];
const example = (k: number) => structuredClone(examples[k - 1]!);
const first = (k: number) => (example(k).figures as Figure[])[0]!;

/** A grid of rows × columns, all white. */
const white = (rows: number, columns: number): unknown[][] =>
  Array.from({ length: rows }, () => Array.from({ length: columns }, () => "white"));

/** A part cut k times, one cut inside another, its first part red each time. */
const deep = (k: number): unknown =>
  k === 0 ? "red" : { cut: k % 2 ? "rows" : "columns", parts: [deep(k - 1), "white"] };

test("every example scene passes the check and draws the same bytes twice", () => {
  assert.equal(examples.length, 17);
  for (const scene of examples) assert.equal(paint(scene), paint(structuredClone(scene)));
});

test("every part is drawn once, in a row or one under another, with its label", () => {
  const row = paint(example(1));
  assert.equal(parts(row), 2 + 3 + 4);
  assert.equal(texts(row), 3);
  assert.equal(parts(paint(example(2))), 6);
  assert.equal(parts(paint(example(6))), 10);
  // Sixteen cells, four of them cut along a diagonal into two triangles.
  assert.equal(parts(paint(example(8))), 12 + 4 * 2);
  assert.equal(parts(paint(example(9))), 4);
  assert.equal(parts(paint(example(11))), 3 + 4);
  assert.equal(parts(paint(figures({ shape: "circle", color: "red" }))), 1);
  assert.equal(parts(paint(figures({ shape: "square", color: "blue" }))), 1);
  const column = paint(example(7));
  assert.equal(parts(column), 2 + 3 + 4 + 6);
  assert.equal(texts(column), 4);
  // A row too wide for the picture is scaled down to fit it.
  const wide = paint(
    figures(...Array.from({ length: 6 }, () => ({ shape: "square", parts: ["red", "white"] }))),
  );
  assert.equal(parts(wide), 12);
});

test("the share of a colour is worked out exactly, and a wrong fact is refused", () => {
  assert.equal(shareOf(first(2), "pink"), "1/2");
  assert.equal(shareOf(first(5), "white"), "1/2");
  assert.equal(shareOf(first(6), "brown"), "7/10");
  assert.equal(shareOf(first(8), "gray"), "3/8");
  assert.equal(shareOf(first(9), "gray"), "5/8");
  assert.equal(shareOf(first(10), "yellow"), "1/6");
  assert.equal(shareOf(first(11), "gray"), "9/16");
  assert.equal(shareOf(first(11), "white"), "7/16");
  assert.equal(shareOf(first(11), "red"), "0");
  assert.equal(shareOf({ shape: "circle", color: "red" }, "red"), "1");
  const scene = (shares: Obj[]): Obj => ({
    kind: "fraction",
    figures: [{ shape: "circle", parts: ["gray", "white", "white"] }],
    facts: { shares },
  });
  // A fact may give its fraction in any terms.
  assert.deepEqual(
    refuse(
      scene([
        { figure: 0, color: "white", share: "4/6" },
        { figure: 0, color: "red", share: "0" },
      ]),
    ),
    [],
  );
  assert.deepEqual(refuse(scene([{ figure: 0, color: "gray", share: "1/2" }])), [
    "facts.shares[0].share: grey takes 1/3 of figures[0], not 1/2",
  ]);
});

test("the words give every cut and the colour of every part, never a fraction", () => {
  const words = (k: number) => fraction.describe(example(k));
  const row = words(1);
  assert.match(row, /^3 pictures, in a row, from the left\. Picture A: a circle/);
  assert.match(row, /Picture B: a square, cut by upright lines into 3 columns of equal width/);
  assert.match(row, /Picture C: a bar, cut by upright lines into 4 pieces/);
  assert.match(
    words(2),
    /6 equal sectors, the first starting at the top; going clockwise: 2 pink, then 1 white, then 1 pink, then 2 white\./,
  );
  assert.match(words(5), /in the ratio 1 : 2 : 1; from the left: 1 red, then 1 white, then 1 red/);
  assert.match(
    words(6),
    /grid of 2 rows of 5 equal parts; the rows from the top, each from the left: row 1: white, white, brown, brown, brown; row 2: white, brown, brown, brown, brown\./,
  );
  assert.match(words(7), /^4 pictures, one under another, from the top\./);
  assert.match(words(9), /from the left: grey, then \(a part cut by lines across into 2 rows/);
  assert.match(words(10), /3 sectors whose sizes are in the ratio 3 : 1 : 2/);
  assert.match(words(11), /the top-right one white, the bottom-left one grey/);
  assert.match(
    words(11),
    /along both diagonals into 4 triangles: the top one grey, the right one white/,
  );
  assert.equal(
    fraction.describe(figures({ shape: "square", color: "blue" })),
    "A square, all blue.",
  );
  for (const scene of examples) {
    const text = fraction.describe(scene);
    assert.doesNotMatch(text, /\d\/\d|half|halves|quarter|third|fifth|sixth|eighth|tenth|share/i);
  }
});

test("every limit refuses with its path", () => {
  const tiny = white(1, 10);
  tiny[0]![0] = {
    cut: "columns",
    parts: ["red", "white", "red", "white", "red", "white", "red", "white"],
  };
  const many = white(10, 10);
  many[0]![0] = { cut: "columns", parts: ["red", "white"] };
  const cases: [Obj, string[]][] = [
    [
      { kind: "fraction", figures: [], extra: 1, layout: "grid" },
      [
        "scene.extra: not a member of this kind",
        "figures: must hold at least 1",
        "layout: must be one of row, column",
      ],
    ],
    [
      figures(...Array.from({ length: 7 }, () => ({ shape: "circle", color: "red" }))),
      ["figures: must hold at most 6"],
    ],
    [{ kind: "fraction", figures: "x" }, ["figures: must be a list"]],
    [
      { kind: "fraction", figures: [5] },
      ['figures[0]: must be a figure, as {"shape": "circle", "parts": ["red", "white"]}'],
    ],
    [
      figures({ shape: "triangle", color: "red" }),
      ["figures[0].shape: must be one of circle, bar, rectangle, square"],
    ],
    [
      figures({ shape: "circle", color: "red", parts: ["red", "white"] }, { shape: "square" }),
      [
        "figures[0]: give one of color and parts: a whole colour, the parts of a cut",
        "figures[1]: give one of color, parts and grid: a whole colour, the parts of a cut or a grid",
      ],
    ],
    [
      figures(
        { shape: "square", color: "violet" },
        { shape: "rectangle", color: "red", cut: "rows", sizes: [1] },
        { shape: "square", grid: [["red", "white"]], cut: "rows", sizes: [1, 2] },
      ),
      [
        "figures[0].color: must be a colour: red, orange, yellow, green, blue, purple, pink, brown, gray, white, black",
        "figures[1].cut: a figure all of one colour has no cut",
        "figures[1].sizes: a figure all of one colour has no sizes",
        "figures[2].cut: a grid has no cut",
        "figures[2].sizes: a grid has no sizes",
      ],
    ],
    [
      figures(
        { shape: "circle", parts: ["red"] },
        { shape: "circle", parts: Array.from({ length: 17 }, () => "red") },
        { shape: "circle", parts: [{ cut: "rows", parts: ["red", "white"] }, "white"] },
        { shape: "circle", parts: ["red", "white", "blue"], sizes: [1, 2] },
        { shape: "circle", parts: ["red", "white"], sizes: [13, 1.5] },
      ),
      [
        "figures[0].parts: must hold at least 2",
        "figures[1].parts: must hold at most 16",
        "figures[2].parts[0]: must be a colour: a sector is not cut again",
        "figures[3].sizes: must hold one size for each sector, 3",
        "figures[4].sizes[0]: must be from 1 to 12",
        "figures[4].sizes[1]: must be a whole number",
      ],
    ],
    [
      figures(
        { shape: "bar", cut: "rows", parts: ["red", "white"] },
        { shape: "bar", grid: [["red", "white"]], color: "red" },
        { shape: "rectangle", cut: "zigzag", parts: ["red", "white"] },
      ),
      [
        "figures[0].cut: not a member of this kind",
        "figures[1].grid: not a member of this kind",
        "figures[1]: give one of color and parts: a whole colour, the parts of a cut",
        "figures[2].cut: must be one of columns, rows, diagonal, anti-diagonal, diagonals",
      ],
    ],
    [
      figures(
        { shape: "rectangle", cut: "columns", parts: ["red"] },
        { shape: "rectangle", cut: "rows", parts: ["red", "white", "blue"], sizes: [1, 2] },
        { shape: "rectangle", parts: Array.from({ length: 17 }, () => "red") },
      ),
      [
        "figures[0].parts: must hold at least 2",
        "figures[1].sizes: must hold one size for each part, 3",
        "figures[2].parts: must hold at most 16",
      ],
    ],
    [
      figures(
        { shape: "square", cut: "diagonal", parts: ["red", "white", "blue"] },
        {
          shape: "square",
          cut: "diagonals",
          sizes: [1, 1, 1, 1],
          parts: ["red", "white", "red", "white"],
        },
        {
          shape: "square",
          cut: "anti-diagonal",
          parts: [{ cut: "rows", parts: ["red", "white"] }, "white"],
        },
      ),
      [
        "figures[0].parts: a diagonal cut makes 2 triangles; give a colour for each",
        "figures[1].sizes: a diagonals cut has no sizes; its triangles are what they are",
        "figures[2].parts[0]: a triangle of a diagonal cut is not cut again; give its colour",
      ],
    ],
    [
      figures({
        shape: "rectangle",
        cut: "columns",
        parts: [5, "violet", { cut: "rows", parts: ["red", "white"], extra: 1 }],
      }),
      [
        'figures[0].parts[0]: must be a colour or a part cut again, as {"cut": "rows", "parts": ["red", "white"]}',
        "figures[0].parts[1]: must be a colour: red, orange, yellow, green, blue, purple, pink, brown, gray, white, black, or a part cut again",
        "figures[0].parts[2].extra: not a member of this kind",
      ],
    ],
    [
      figures({ shape: "rectangle", cut: "columns", parts: [deep(4), "white"] }),
      [
        "figures[0].parts[0].parts[0].parts[0].parts[0]: cut too deep; at most 4 cuts one inside another",
      ],
    ],
    [
      figures(
        { shape: "rectangle", grid: Array.from({ length: 11 }, () => ["red", "white"]) },
        {
          shape: "rectangle",
          grid: [
            ["red", "white", "red"],
            ["red", "white"],
          ],
        },
        { shape: "square", grid: [["red"]] },
        {
          shape: "square",
          cut: "columns",
          parts: [{ grid: [["red", "white"]], cut: "rows" }, "white"],
        },
      ),
      [
        "figures[0].grid: must hold at most 10",
        "figures[1].grid[1]: must hold 3 parts, as figures[1].grid[0] does",
        "figures[2].grid: a grid of one part is no cut; give its colour",
        "figures[3].parts[0].cut: not a member of this kind",
      ],
    ],
    [
      figures({ shape: "circle", color: "red", label: "ABCD" }),
      ["figures[0].label: at most 3 characters"],
    ],
    [
      { kind: "fraction", figures: [{ shape: "circle", color: "red" }], facts: 5 },
      ['facts: must hold shares, as {"shares": [{"figure": 0, "color": "gray", "share": "3/8"}]}'],
    ],
    [
      {
        kind: "fraction",
        figures: [{ shape: "circle", color: "red" }],
        facts: { shares: [], extra: 1 },
      },
      ["facts.extra: not a member of this kind", "facts.shares: must hold at least 1"],
    ],
    [
      {
        kind: "fraction",
        figures: [{ shape: "circle", color: "red" }],
        facts: { shares: [5, { figure: 3, color: "x", share: "0.5", extra: 1 }] },
      },
      [
        "facts.shares[0]: must be a figure, a colour and a share",
        "facts.shares[1].extra: not a member of this kind",
        "facts.shares[1].figure: must be from 0 to 0",
        "facts.shares[1].color: must be a colour",
        'facts.shares[1].share: must be a fraction, as "3/8", or a whole number, as "1" or "0"',
      ],
    ],
    [figures({ shape: "rectangle", grid: many }), ["figures[0]: 101 parts; at most 100"]],
    [
      figures({ shape: "rectangle", grid: tiny }),
      ["figures[0]: a part is too small to see; cut it into fewer or larger parts"],
    ],
    [
      figures({ shape: "circle", parts: ["red", "white", "blue"], sizes: [1, 12, 12] }),
      ["figures[0]: a part is too small to see; cut it into fewer or larger parts"],
    ],
    [
      figures(
        ...Array.from({ length: 2 }, () => ({
          shape: "bar",
          parts: Array.from({ length: 16 }, (_, k) => (k % 2 ? "red" : "white")),
        })),
        ...Array.from({ length: 4 }, () => ({ shape: "circle", color: "red" })),
      ),
      [
        "figures[0]: a part is too small to see; cut it into fewer or larger parts",
        "figures[1]: a part is too small to see; cut it into fewer or larger parts",
      ],
    ],
  ];
  for (const [scene, problems] of cases) assert.deepEqual(refuse(scene), problems);
  // Four cuts, one inside another, are drawn.
  paint(figures({ shape: "rectangle", cut: "columns", parts: [deep(3), "white"] }));
});

test("the words say how a rectangle's grid stands as it is drawn", () => {
  const grid = (rows: number, columns: number) => ({
    shape: "rectangle",
    grid: white(rows, columns),
  });
  for (const [rows, columns, en, ru] of [
    [2, 5, "A rectangle, wider than it is tall", "Прямоугольник, вытянутый в ширину"],
    [8, 5, "A rectangle, taller than it is wide", "Прямоугольник, вытянутый в высоту"],
    [6, 6, "A square", "Квадрат"],
  ] as const) {
    const scene = figures(grid(rows, columns));
    assert.ok(fraction.describe(scene).startsWith(`${en}, cut into a grid`), en);
    assert.ok(fraction.describe(scene, new Tongue("ru")).startsWith(`${ru}, `), ru);
  }
});

test("sameSize draws a rectangle's grid as large as a cut rectangle", () => {
  const grid = { shape: "rectangle", grid: white(2, 3) };
  const cut = { shape: "rectangle", cut: "rows", parts: ["red", "white", "white"] };
  const frames = (scene: Obj) =>
    [...paint(scene).matchAll(/<rect [^>]*width="([\d.]+)" height="([\d.]+)" fill="none"/g)].map(
      (m) => `${m[1]} ${m[2]}`,
    );
  const plain = frames(figures(grid, cut));
  const same = frames({ ...figures(grid, cut), sameSize: true });
  assert.equal(plain.length, 2);
  assert.notEqual(plain[0], plain[1]);
  assert.equal(same[0], same[1]);
  assert.equal(
    fraction.describe({ ...figures(grid, cut), sameSize: true }),
    fraction.describe(figures(grid, cut)),
  );
  assert.deepEqual(refuse({ ...figures(grid, cut), sameSize: false }), [
    "sameSize: must be true, or left out",
  ]);
  for (const scene of [figures(grid), figures(cut, cut)])
    assert.match(
      refuse({ ...scene, sameSize: true })[0]!,
      /^sameSize: draws a rectangle with a grid/,
    );
});
