import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import { areaOf, type DotgridScene, type DotShape, dotgrid } from "../src/kinds/dotgrid.ts";
import { Tongue } from "../src/lang.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { render } from "../src/render.ts";
import { drawnWords, examples, latin } from "./uses.ts";

function refuse(scene: Obj): string[] {
  const problems: string[] = [];
  dotgrid.check(scene, problems);
  return problems;
}

function paint(scene: Obj): string {
  assert.deepEqual(refuse(scene), []);
  const pen = new Pen();
  const { width, height } = dotgrid.draw(scene, pen);
  assert.ok(width > 0 && width <= 660 && height > 0, `size ${width} × ${height}`);
  return pen.markup();
}

/** drawn counts the elements of a class: dots, pegs, lines, shapes, bands. */
const drawn = (svg: string, what: string) => svg.split(`class="${what}"`).length - 1;
const texts = (svg: string) => (svg.match(/<text /g) ?? []).length;

const paper = (more: Obj = {}): Obj => ({
  kind: "dotgrid",
  lattice: "square",
  columns: 6,
  rows: 5,
  ...more,
});
const rect = (x0: number, y0: number, x1: number, y1: number, color = "red", more: Obj = {}) => ({
  corners: [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
  ],
  color,
  ...more,
});

test("every example scene passes the check and draws the same bytes twice", () => {
  const scenes = JSON.parse(
    readFileSync(resolve(import.meta.dirname, "../examples/scenes/dotgrid.json"), "utf8"),
  ) as Obj[];
  assert.ok(scenes.length >= 11);
  for (const scene of scenes) assert.equal(paint(scene), paint(structuredClone(scene)));
});

test("every point of the lattice is drawn once: dots, pegs or the crossings of lines", () => {
  for (const [lattice, columns, rows] of [
    ["square", 2, 2],
    ["square", 6, 5],
    ["square", 13, 11],
    ["triangle", 2, 2],
    ["triangle", 7, 4],
    ["triangle", 12, 10],
  ] as const) {
    const scene = { kind: "dotgrid", lattice, columns, rows };
    assert.equal(drawn(paint(scene), "dot"), columns * rows, `${lattice} ${columns}×${rows}`);
    const board = paint({ ...scene, look: "board" });
    assert.equal(drawn(board, "peg"), columns * rows);
    assert.equal(drawn(board, "dot"), 0);
  }
  // Squared paper: a line for each row and each column of crossings.
  assert.equal(drawn(paint(paper({ look: "lines" })), "line"), 6 + 5);
  // Triangular paper of 3 rows of 3: 3 rows, and 3 lines in each of the two slanting directions.
  assert.equal(
    drawn(
      paint({ kind: "dotgrid", lattice: "triangle", columns: 3, rows: 3, look: "lines" }),
      "line",
    ),
    3 + 3 + 3,
  );
});

test("every shape is drawn whole, shaded or as a band, with its label inside", () => {
  const scene = paper({
    shapes: [
      rect(0, 0, 2, 2, "blue", { label: "A" }),
      rect(3, 0, 5, 3, "green", { style: "band", label: "B" }),
      {
        corners: [
          [0, 3],
          [2, 3],
          [0, 4],
        ],
        color: "yellow",
      },
    ],
  });
  const svg = paint(scene);
  assert.equal(drawn(svg, "shape"), 2);
  assert.equal(drawn(svg, "band"), 1);
  assert.equal(texts(svg), 2);
  assert.match(svg, /fill="#ffffff"[^>]*>A<\/text>/);
  assert.match(svg, /fill="#1d2433"[^>]*>B<\/text>/);
  // The one dot inside the blue square shows white on it; the dots on its outline stay dark.
  assert.equal((svg.match(/class="dot" [^>]*fill="#ffffff"/g) ?? []).length, 1);
});

test("the area is counted in unit squares or in small triangles", () => {
  const square = paper() as unknown as DotgridScene;
  const area = (corners: [number, number][]) =>
    areaOf(square, { corners, color: "red" } as DotShape);
  assert.equal(
    area([
      [0, 0],
      [3, 0],
      [3, 2],
      [0, 2],
    ]),
    6,
  );
  assert.equal(
    area([
      [0, 0],
      [2, 0],
      [0, 2],
    ]),
    2,
  );
  assert.equal(
    area([
      [1, 0],
      [4, 1],
      [3, 4],
      [0, 3],
    ]),
    10,
  );
  assert.equal(
    area([
      [0, 1],
      [3, 0],
      [5, 4],
      [2, 4],
    ]),
    11.5,
  );
  const tri = {
    kind: "dotgrid",
    lattice: "triangle",
    columns: 7,
    rows: 5,
  } as unknown as DotgridScene;
  const small = (corners: [number, number][]) => areaOf(tri, { corners, color: "red" } as DotShape);
  assert.equal(
    small([
      [0, 0],
      [1, 0],
      [0, 1],
    ]),
    1,
  );
  assert.equal(
    small([
      [1, 2],
      [1, 1],
      [2, 1],
      [3, 2],
      [2, 3],
      [1, 3],
    ]),
    6,
  );
  assert.equal(
    small([
      [2, 0],
      [4, 4],
      [0, 4],
    ]),
    16,
  );
  assert.equal(
    small([
      [1, 0],
      [3, 0],
      [4, 2],
      [2, 2],
    ]),
    8,
  );
});

test("the facts are worked out, and a wrong area is refused", () => {
  const scene = paper({ shapes: [rect(0, 0, 2, 2), rect(3, 0, 5, 3, "blue")] });
  assert.deepEqual(refuse({ ...scene, facts: { areas: [4, 6] } }), []);
  assert.deepEqual(refuse({ ...scene, facts: { areas: [4, 5] } }), [
    "facts.areas[1]: the shape covers 6 unit squares, not 5",
  ]);
  assert.deepEqual(refuse({ ...scene, facts: { areas: [4] } }), [
    "facts.areas: must hold at least 2",
    "facts.areas: must hold one area for each shape, 2",
  ]);
  const tri = {
    kind: "dotgrid",
    lattice: "triangle",
    columns: 5,
    rows: 3,
    shapes: [
      {
        corners: [
          [0, 0],
          [2, 0],
          [1, 2],
        ],
        color: "red",
      },
    ],
  };
  assert.deepEqual(refuse({ ...tri, facts: { areas: [3] } }), [
    "facts.areas[0]: the shape covers 4 small triangles, not 3",
  ]);
});

test("the words give the lattice and every corner of every shape, never an area", () => {
  const scene = paper({
    shapes: [
      rect(0, 0, 2, 2, "blue", { label: "A" }),
      rect(3, 0, 5, 3, "green", { style: "band" }),
    ],
    facts: { areas: [4, 6] },
  });
  const words = dotgrid.describe(scene);
  assert.match(
    words,
    /^Dot paper: dots in a square lattice, 6 across and 5 down, each 1 unit from the next; a dot is \(x, y\), x counted from 0 at the left and y from 0 at the top\./,
  );
  assert.match(
    words,
    /Shape A \(the letter stands inside it\): shaded blue, with corners at 4 dots, in order round it: \(0, 0\), \(2, 0\), \(2, 2\) and \(0, 2\)\./,
  );
  assert.match(words, /The second shape: a green outline, not shaded, with corners at 4 dots/);
  assert.doesNotMatch(words, /area|unit squares|\b6\b.*squares/);
  assert.match(
    dotgrid.describe({
      ...scene,
      look: "board",
      shapes: [rect(0, 0, 2, 2, "red", { style: "band" })],
    }),
    /A geoboard: pegs in a square lattice.*A shape: a red rubber band stretched round 4 pegs/,
  );
  assert.match(
    dotgrid.describe(paper({ look: "lines" })),
    /^Squared paper of 5 by 4 squares, each 1 unit a side;.*Nothing is drawn on the crossings\./,
  );
  assert.match(
    dotgrid.describe({ kind: "dotgrid", lattice: "triangle", columns: 4, rows: 3 }),
    /^Triangular dot paper: dots in 3 rows of 4; each dot is 1 unit from the dots next to it in its row and in the rows above and below, and every odd row \(counting the top row as row 0\) is shifted half a unit to the right\./,
  );
});

test("every limit refuses with its path", () => {
  assert.deepEqual(refuse(paper({ colour: "red" })), ["scene.colour: not a member of this kind"]);
  assert.deepEqual(refuse(paper({ lattice: "hex" })), ["lattice: must be one of square, triangle"]);
  assert.deepEqual(refuse(paper({ columns: 14 })), ["columns: must be from 2 to 13"]);
  assert.deepEqual(refuse({ kind: "dotgrid", lattice: "triangle", columns: 13, rows: 3 }), [
    "columns: must be from 2 to 12",
  ]);
  assert.deepEqual(refuse(paper({ rows: 1 })), ["rows: must be from 2 to 11"]);
  assert.deepEqual(refuse(paper({ look: "paper" })), ["look: must be one of dots, lines, board"]);
  assert.deepEqual(
    refuse(paper({ shapes: Array.from({ length: 9 }, (_, i) => rect(i % 5, 0, (i % 5) + 1, 1)) })),
    ["shapes: must hold at most 8"],
  );
  assert.deepEqual(
    refuse(
      paper({
        shapes: [
          {
            corners: [
              [0, 0],
              [1, 0],
            ],
            color: "red",
          },
        ],
      }),
    ),
    ["shapes[0].corners: must hold at least 3"],
  );
  assert.deepEqual(refuse(paper({ shapes: [rect(0, 0, 6, 1)] })), [
    "shapes[0].corners[1][0]: must be from 0 to 5",
    "shapes[0].corners[2][0]: must be from 0 to 5",
  ]);
  assert.deepEqual(refuse(paper({ shapes: [rect(0, 0, 1.5, 1)] })), [
    "shapes[0].corners[1][0]: must be a whole number",
    "shapes[0].corners[2][0]: must be a whole number",
  ]);
  assert.deepEqual(
    refuse(paper({ shapes: [rect(0, 0, 1, 1, "teal")] }))[0]?.startsWith(
      "shapes[0].color: must be a colour:",
    ),
    true,
  );
  assert.deepEqual(refuse(paper({ shapes: [rect(0, 0, 1, 1, "red", { style: "dashed" })] })), [
    "shapes[0].style: must be one of fill, band",
  ]);
  assert.deepEqual(refuse(paper({ shapes: [rect(0, 0, 2, 2, "red", { label: "ABC" })] })), [
    "shapes[0].label: at most 2 characters",
  ]);
  assert.deepEqual(
    refuse(
      paper({
        shapes: [
          {
            corners: [
              [0, 0],
              [2, 0],
              [0, 0],
              [0, 2],
            ],
            color: "red",
          },
        ],
      }),
    ),
    ["shapes[0].corners[2]: the point (0, 0) is corners[0] already"],
  );
  assert.deepEqual(
    refuse(
      paper({
        shapes: [
          {
            corners: [
              [0, 0],
              [1, 0],
              [2, 0],
              [2, 2],
            ],
            color: "red",
          },
        ],
      }),
    ),
    ["shapes[0].corners[1]: lies on the straight side from (0, 0) to (2, 0); leave it out"],
  );
  assert.deepEqual(
    refuse(
      paper({
        shapes: [
          {
            corners: [
              [0, 0],
              [2, 2],
              [2, 0],
              [0, 2],
            ],
            color: "red",
          },
        ],
      }),
    ),
    [
      "shapes[0].corners: the side from (0, 0) and the side from (2, 0) cross or touch; list the corners in order round the shape",
    ],
  );
  assert.deepEqual(refuse(paper({ shapes: [rect(0, 0, 2, 2), rect(1, 1, 3, 3, "blue")] })), [
    "shapes[1]: overlaps shapes[0]; a shaded shape would hide part of another",
  ]);
  assert.deepEqual(refuse(paper({ shapes: [rect(0, 0, 2, 2), rect(0, 0, 2, 2, "blue")] })), [
    "shapes[1]: overlaps shapes[0]; a shaded shape would hide part of another",
  ]);
  // Shaded shapes may share a side; bands may cross; a band may not run along another outline.
  assert.deepEqual(refuse(paper({ shapes: [rect(0, 0, 2, 2), rect(2, 0, 4, 2, "blue")] })), []);
  const band = { style: "band" };
  assert.deepEqual(
    refuse(paper({ shapes: [rect(0, 0, 3, 3, "red", band), rect(1, 1, 4, 4, "blue", band)] })),
    [],
  );
  assert.deepEqual(
    refuse(paper({ shapes: [rect(0, 0, 2, 2, "red", band), rect(2, 0, 4, 2, "blue", band)] })),
    ["shapes[1]: runs along an outline of shapes[0]; one would hide the other where they meet"],
  );
  assert.deepEqual(
    refuse(
      paper({
        shapes: [
          {
            corners: [
              [0, 0],
              [1, 0],
              [0, 1],
            ],
            color: "red",
            label: "A",
          },
        ],
      }),
    ),
    [
      'shapes[0].label: no room for "A" inside the shape, clear of its lines and dots; leave the label out or make the shape larger',
    ],
  );
  assert.deepEqual(refuse(paper({ facts: { sizes: [] } })), [
    "facts.sizes: not a member of this kind",
    "facts.areas: must be a list",
  ]);
});

test("the words of dot paper in Russian say the lattice, every shape's colour and its corners", () => {
  const ru = new Tongue("ru");
  const scenes = examples("dotgrid") as Obj[];
  assert.equal(
    dotgrid.describe(scenes[11]!, ru),
    "Бумага в клетку: 6 на 3 клетки, сторона каждой клетки 1; пересечение линий — это (x, y), x считается от 0 слева, y — от 0 сверху. Фигура A (буква стоит внутри неё): закрашена синим, вершины в 4 пересечениях, по порядку обхода: (1, 1), (3, 1), (3, 2) и (1, 2). Фигура B (буква стоит внутри неё): закрашена оранжевым, вершины в 4 пересечениях, по порядку обхода: (4, 0), (5, 0), (5, 3) и (4, 3).",
  );
  assert.equal(
    dotgrid.describe(scenes[6]!, ru),
    "Геоборд: колышки квадратной сеткой, 5 в ширину и 5 в высоту, расстояние между соседними — 1; колышек — это (x, y), x считается от 0 слева, y — от 0 сверху. Первая фигура: красная резинка натянута на 4 колышка, по порядку обхода: (0, 0), (3, 0), (3, 3) и (0, 3). Вторая фигура: синяя резинка натянута на 4 колышка, по порядку обхода: (1, 1), (4, 1), (4, 4) и (1, 4).",
  );
  assert.equal(
    dotgrid.describe(scenes[19]!, ru),
    "Бумага в точку: точки квадратной сеткой, 5 в ширину и 5 в высоту, расстояние между соседними — 1; точка — это (x, y), x считается от 0 слева, y — от 0 сверху. Первая фигура: синий контур без заливки, вершины в 4 точках, по порядку обхода: (0, 0), (4, 0), (4, 4) и (0, 4). Вторая фигура: закрашена жёлтым, вершины в 3 точках, по порядку обхода: (0, 0), (4, 2) и (2, 4).",
  );
  assert.equal(
    dotgrid.describe(scenes[25]!, ru),
    "Треугольная бумага в точку: точки в 6 рядах по 7; соседние точки в одном ряду и в рядах выше и ниже — на расстоянии 1, и каждый нечётный ряд (верхний ряд — ряд 0) сдвинут на пол-единицы вправо. Точка — это (x, y): номер x в ряду y, оба считаются от 0, x слева, y сверху. Фигура: закрашена фиолетовым, вершины в 3 точках, по порядку обхода: (0, 0), (5, 1) и (2, 5).",
  );
  assert.match(
    dotgrid.describe(scenes[8]!, ru),
    /^Треугольная бумага: линии трёх направлений делят её на маленькие равносторонние треугольники со стороной 1, их вершины — в 5 рядах по 12; соседние пересечения /,
  );
  assert.equal(
    dotgrid.describe(
      { kind: "dotgrid", lattice: "triangle", columns: 5, rows: 4, look: "board" },
      ru,
    ),
    "Геоборд: колышки в 4 рядах по 5; соседние колышки в одном ряду и в рядах выше и ниже — на расстоянии 1, и каждый нечётный ряд (верхний ряд — ряд 0) сдвинут на пол-единицы вправо. Колышек — это (x, y): номер x в ряду y, оба считаются от 0, x слева, y сверху. На колышках ничего не нарисовано.",
  );
});

test("every example of dot paper has its words in Russian, in the picture and in its text", () => {
  for (const [i, scene] of examples("dotgrid").entries()) {
    const ru = render(scene, noto, { lang: "ru" });
    assert.deepEqual(latin(ru.alt), [], `example ${i + 1}`);
    assert.deepEqual(latin(drawnWords(ru.svg).join(" ")), [], `example ${i + 1}`);
  }
});
