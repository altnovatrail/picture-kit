import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import {
  bordering,
  type CutScene,
  cut,
  figureOf,
  gridOf,
  marksIn,
  partShapes,
  sayArea,
  sayAreaRu,
  sayRows,
} from "../src/kinds/cut.ts";
import {
  areaOf,
  isConnected,
  mirrored,
  posesOf,
  quartersOf,
  type Shape,
  sameShape,
  shapeKey,
  shapeOf,
  tokensOf,
  turned,
} from "../src/kinds/cut-parts.ts";
import { Tongue } from "../src/lang.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { render } from "../src/render.ts";
import { colors } from "../src/style.ts";
import { drawnWords, examples, latin } from "./uses.ts";

function refuse(scene: Obj): string[] {
  const problems: string[] = [];
  cut.check(scene, problems);
  return problems;
}

function paint(scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(refuse(scene), []);
  const pen = new Pen();
  const size = cut.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

/** drawn counts the elements of a class: squares, halves, the cut, things, letters and parts apart. */
const drawn = (svg: string, what: string) => svg.split(`class="${what}"`).length - 1;

const gallery = examples("cut") as Obj[];
const figure = (cells: string[], more: object = {}): Obj => ({ kind: "cut", cells, ...more });
const square = (n: number) => Array.from({ length: n }, () => "#".repeat(n));
const shape = (rows: string[]) => shapeOf(gridOf(rows, "#."), (x) => x === "#");

test("every example passes, keeps its width, draws the same bytes twice and has its grade", () => {
  const grades = JSON.parse(
    readFileSync(resolve(import.meta.dirname, "../examples/grades/cut.json"), "utf8"),
  ) as { grade: number; why: string; skills?: string[] }[];
  assert.ok(gallery.length >= 16);
  assert.equal(grades.length, gallery.length);
  for (const [grade, least] of [
    [4, 5],
    [5, 5],
    [6, 6],
  ] as const)
    assert.ok(grades.filter((g) => g.grade === grade).length >= least, `grade ${grade}`);
  for (const [i, scene] of gallery.entries()) {
    const a = paint(scene);
    assert.ok(a.width <= 650, `example ${i}: ${a.width} wide`);
    assert.equal(a.svg, paint(structuredClone(scene)).svg, `example ${i}`);
    for (const m of a.svg.matchAll(/font-size="([\d.]+)"/g))
      assert.ok(Number(m[1]) >= 14, `example ${i}: text of ${m[1]} px`);
    // Grades 1 and 2 cut whole squares into parts by sight; the searches of cuts start in grade 4.
    const g = grades[i]!;
    assert.ok(g.grade >= 4 || (g.grade <= 2 && g.skills?.includes("cutting")), `example ${i}`);
  }
});

test("every square, half, thing, letter and part apart is drawn once", () => {
  const halves = paint(gallery[4]!).svg;
  assert.equal(drawn(halves, "square"), 8);
  assert.equal(drawn(halves, "half"), 4);
  assert.equal(drawn(halves, "cut"), 0);
  const stars = paint(gallery[0]!).svg;
  assert.equal(drawn(stars, "square"), 16);
  assert.equal(drawn(stars, "mark"), 4);
  const lettered = paint(gallery[1]!).svg;
  assert.equal(drawn(lettered, "label"), 3);
  assert.equal(drawn(lettered, "cut"), 1);
  for (const letter of ["A", "B", "C"]) assert.ok(lettered.includes(`>${letter}</text>`));
  const grey = paint(gallery[9]!).svg;
  assert.equal(grey.split(`fill="${colors.gray.fill}"`).length - 1, 4);
  // The figure, the target and the parts apart: twelve squares each.
  const apart = paint(gallery[12]!).svg;
  assert.equal(drawn(apart, "apart"), 4);
  assert.equal(drawn(apart, "square"), 36);
  for (const title of ["Figure", "Target"]) assert.ok(apart.includes(`>${title}</text>`), title);
  // Diagonals a cut may take are dashed; the cut along them is drawn as any other.
  const crossed = paint(gallery[11]!).svg;
  assert.ok(crossed.includes('stroke-dasharray="3 4"'));
  assert.equal(drawn(crossed, "cut"), 1);
  assert.ok(!paint(gallery[1]!).svg.includes("stroke-dasharray"));
  // A letter stands in a whole square of its part free of things.
  const marked = paint(
    figure(["###", "###"], {
      parts: ["AAB", "ABB"],
      labels: true,
      marks: [{ at: [0, 0], thing: "nature.star" }],
      shaded: [[0, 2]],
    }),
  ).svg;
  assert.equal(drawn(marked, "label"), 2);
  assert.equal(drawn(marked, "mark"), 1);
});

test("a wide piece or target goes below the figure, and the biggest figure keeps its width", () => {
  const long = figure(["############", "############"], {
    target: ["############", "############"],
  });
  const below = paint(long);
  const beside = paint(figure(["####"], { target: ["##", "##"] }));
  assert.ok(below.height > below.width / 3, `${below.width} by ${below.height}`);
  assert.ok(beside.width > beside.height * 2, `${beside.width} by ${beside.height}`);
  assert.ok(!below.svg.includes(">Figure</text>") && below.svg.includes(">Target</text>"));
  assert.match(cut.describe(long), /Below it, the target figure: a rectangle of 24 squares/);
  const big = paint(
    figure(
      Array.from({ length: 10 }, () => "#".repeat(12)),
      {
        piece: ["######", "######"],
        parts: [...Array(5).fill("AAAAAABBBBBB"), ...Array(5).fill("CCCCCCDDDDDD")],
        apart: true,
      },
    ),
  );
  assert.ok(big.width <= 650 && big.height <= 1200, `${big.width} by ${big.height}`);
  // Parts too wide for one row of the picture go on in another.
  const strips = paint(
    figure(["############", "############", "############"], {
      parts: ["AAAAAAAAAAAA", "BBBBBBBBBBBB", "CCCCCCCCCCCC"],
      apart: true,
    }),
  );
  assert.ok(strips.width <= 650);
  assert.equal(drawn(strips.svg, "apart"), 3);
});

test("a token is a square or two halves, and a shape turns and flips as a set of quarters", () => {
  assert.deepEqual(tokensOf("#./#.\\#", "#."), [
    { whole: "#" },
    { diagonal: "/", upper: ".", lower: "#" },
    { diagonal: "\\", upper: ".", lower: "#" },
  ]);
  assert.equal(tokensOf("#/", "#."), undefined);
  assert.equal(tokensOf("#x", "#."), undefined);
  assert.equal(tokensOf("/#", "#."), undefined);
  // "/" runs from the bottom-left corner to the top-right: above it the top and left quarters.
  assert.deepEqual(quartersOf({ diagonal: "/", upper: "A", lower: "B" }), ["A", "B", "B", "A"]);
  assert.deepEqual(quartersOf({ diagonal: "\\", upper: "A", lower: "B" }), ["A", "A", "B", "B"]);
  const ell = shape(["#.", "#.", "##"]);
  assert.equal(areaOf(ell), 4);
  assert.equal(posesOf(ell, false).length, 4);
  assert.equal(posesOf(ell, true).length, 8);
  assert.equal(posesOf(shape(["##", "##"]), true).length, 1);
  assert.equal(posesOf(shape(["###", ".#."]), true).length, 4);
  assert.equal(posesOf(shape(["##.", ".##"]), false).length, 2);
  assert.equal(posesOf(shape(["##.", ".##"]), true).length, 4);
  // Four turns, or two flips, lay a shape on itself; a flip of an L is no turn of it.
  let four: Shape = ell;
  for (let k = 0; k < 4; k++) four = turned(four);
  assert.equal(shapeKey(four), shapeKey(ell));
  assert.equal(shapeKey(mirrored(mirrored(ell))), shapeKey(ell));
  assert.ok(!sameShape(mirrored(ell), ell, false) && sameShape(mirrored(ell), ell, true));
  assert.ok(!sameShape(ell, shape(["###"]), true));
  // A half square turned is the next half round; turned over, the half across the diagonal.
  const half = shape(["#/."]);
  assert.equal(shapeKey(turned(half)), shapeKey(shape(["#\\."])));
  assert.equal(shapeKey(mirrored(half)), shapeKey(shape(["#\\."])));
  assert.equal(posesOf(half, true).length, 4);
  assert.ok(sameShape(half, shape(["./#"]), false));
  // Two squares that touch at a corner alone are two pieces.
  assert.ok(!isConnected(shape(["#.", ".#"])));
  assert.ok(isConnected(shape(["#/#"])));
  assert.ok(!isConnected([]));
});

test("a figure is checked whole, with its things, its cut and what stands beside it", () => {
  const four = square(4);
  // An L and its mirror image: one shape turned over, but no turn of it.
  const cup = ["#..#", "#..#", "####"];
  const cupParts = ["A..B", "A..B", "AABB"];
  const cases: [Obj, string[]][] = [
    [
      figure("##" as unknown as string[]),
      ['cells: must be a list of rows, each a text, as ["##", "#."]'],
    ],
    [figure([]), ['cells: must be a list of rows, each a text, as ["##", "#."]']],
    [figure(square(11)), ["cells: must hold at most 10 rows"]],
    [
      figure(["##", "#x", 3 as unknown as string]),
      [
        "cells[1]: must be a text of squares, each one of # ., or two of them with / or \\ between for a square cut along a diagonal",
        "cells[2]: must be a text of squares, each one of # ., or two of them with / or \\ between for a square cut along a diagonal",
      ],
    ],
    [figure(["##", "###"]), ["cells[1]: must hold 2 squares, as the first row does"]],
    [figure(["#".repeat(13)]), ["cells[0]: must hold at most 12 squares"]],
    [figure([".."]), ['cells: holds no square; "#" is a square']],
    [figure(["#.", ".#"]), ["cells: must be one piece, its squares joined along their sides"]],
    [figure(["#/.", ".\\#"]), ["cells: must be one piece, its squares joined along their sides"]],
    [figure(four, { lines: "curves" }), ["lines: must be one of grid, diagonals"]],
    [figure(four, { piece: square(7) }), ["piece: must hold at most 6 rows"]],
    [
      figure(four, { piece: ["###"] }),
      ["piece: its area, 3 squares, does not divide the figure's, 16"],
    ],
    [
      figure(four, { target: ["######", "######"] }),
      ["target: must have the area of the figure, 16 squares; it has 12"],
    ],
    [
      figure(four, { target: ["#.#"] }),
      ["target: must be one piece, its squares joined along their sides"],
    ],
    [figure(four, { marks: [] }), ["marks: must hold at least 1"]],
    [
      figure(square(5), {
        marks: Array.from({ length: 17 }, (_, i) => ({
          at: [Math.floor(i / 5), i % 5],
          thing: "nature.star",
        })),
      }),
      ["marks: must hold at most 16"],
    ],
    [
      figure(four, {
        marks: [
          "star",
          { at: [0, 0], thing: "nature.star", size: 2 },
          { at: [0, 0], thing: "nature.star" },
          { at: [4, 0], thing: "nature.star" },
          { at: [1], thing: "nature.star" },
          { at: [1, 1], thing: "nature.nothing" },
        ],
      }),
      [
        'marks[0]: must be a square and its thing, as {"at": [0, 1], "thing": "nature.star"}',
        "marks[1].size: not a member of a mark",
        "marks[2].at: [0, 0] holds a thing already",
        "marks[3].at[0]: must be from 0 to 3",
        "marks[4].at: must be a square as [row, column], from 0 at the top left",
        'marks[5].thing: "nature.nothing" is not an object of the list',
      ],
    ],
    [
      figure(["./##", "##"], { marks: [{ at: [0, 0], thing: "nature.star" }] }),
      ["marks[0].at: [0, 0] is not a whole square of the figure"],
    ],
    [
      figure(four, {
        shaded: [
          [0, 0],
          [0, 0],
          [0, 4],
        ],
      }),
      ["shaded[1]: [0, 0] is listed already", "shaded[2][1]: must be from 0 to 3"],
    ],
    [
      figure(four, { labels: true, equal: "turns", apart: true }),
      [
        "labels: is about the parts, and the scene draws none",
        "equal: is about the parts, and the scene draws none",
        "apart: is about the parts, and the scene draws none",
      ],
    ],
    [
      figure(four, { parts: ["AA", "AA"] }),
      ["parts: must hold 4 rows of 4 squares, as the cells do"],
    ],
    [figure(four, { parts: ["AA"] }), ["parts: must hold 4 rows of 4 squares, as the cells do"]],
    [
      figure(four, { parts: ["AAx", "AA", "AA", "AA"] }),
      [
        "parts[0]: must be a text of squares, each one of . A B C D E F G H I J K L M N O P, or two of them with / or \\ between for a square cut along a diagonal",
      ],
    ],
    [
      figure(["##.", "###"], { parts: ["ABA", "A.B"] }),
      [
        'parts[0]: the square 3 from the left is no square of the figure; write "."',
        "parts[1]: the square 2 from the left is a square of the figure, and takes a letter",
      ],
    ],
    [
      figure(["./##", "##"], { parts: ["A/BA", "AA"] }),
      ["parts[0]: the square 1 from the left is half a square, and takes one letter"],
    ],
    [
      figure(["##", "##"], { parts: ["A/BB", "AB"], shaded: [[0, 0]] }),
      [
        'parts[0]: the square 1 from the left is cut along a diagonal; allow it with "lines": "diagonals"',
        "parts[0]: the square 1 from the left holds a thing or is grey, and the cut runs across it",
      ],
    ],
    [
      figure(["##", "##"], { parts: ["AC", "AC"] }),
      ["parts: the letters run from A with none left out, and B is"],
    ],
    [figure(["##", "##"], { parts: ["AA", "AA"] }), ["parts: the cut makes two parts or more"]],
    [
      figure(["###", "###"], { parts: ["ABA", "ABB"] }),
      ["parts: part A falls apart in two pieces or more"],
    ],
    [
      figure(["##", "##"], { parts: ["AB", "AB"], labels: "yes", apart: 1, equal: "mirror" }),
      [
        "labels: must be true or false",
        "apart: must be true or false",
        "equal: must be one of turns, flips",
      ],
    ],
    [
      figure(["##", "##"], {
        parts: ["AB", "AB"],
        labels: true,
        marks: [{ at: [0, 0], thing: "nature.star" }],
        shaded: [[1, 0]],
      }),
      ["labels: part A has no whole square free of things for its letter"],
    ],
    [
      figure(["####", "####"], { parts: ["AABB", "CCCC"], equal: "turns" }),
      ["equal: part C is not part A turned"],
    ],
    [figure(cup, { parts: cupParts, equal: "turns" }), ["equal: part B is not part A turned"]],
    [
      figure(cup, { parts: cupParts, equal: "flips", piece: ["####"] }),
      ["equal: the parts do not take the shape of the piece"],
    ],
    [figure(four, { colour: "red" }), ["scene.colour: not a member of this kind"]],
  ];
  for (const [scene, problems] of cases)
    assert.deepEqual(refuse(scene), problems, JSON.stringify(scene));
  // A cut along a diagonal passes where the scene allows it, and so do equal parts that say so.
  assert.deepEqual(
    refuse(figure(["##", "##"], { lines: "diagonals", parts: ["A\\BA", "BA"] })),
    [],
  );
  assert.deepEqual(
    refuse(figure(cup, { parts: cupParts, equal: "flips", piece: ["#.", "#.", "##"] })),
    [],
  );
  assert.deepEqual(refuse(figure(["./##", "##"], { parts: ["./AB", "AB"] })), []);
});

test("the words say every square, thing and part, and what stands beside, never an answer", () => {
  assert.equal(
    cut.describe(gallery[0]!),
    "A rectangle on squared paper of 16 squares, 4 rows of 4, its rows and columns counted from the top left. Cuts may run along the grid lines. Stars stand in row 1, column 1; row 1, column 4; row 4, column 1; and row 4, column 4.",
  );
  assert.equal(
    cut.describe(gallery[1]!),
    "A figure on squared paper of 13 squares, in 3 rows and 5 columns of squares counted from the top left: row 1: columns 1 to 4; row 2: columns 1 to 5; row 3: columns 2 to 5. Cuts may run along the grid lines. A thick line cuts the figure into 3 parts, A to C. Part A: row 1: columns 1 and 2; row 2: columns 1 and 2. Part B: row 1: columns 3 and 4; row 2: columns 4 and 5. Part C: row 2: column 3; row 3: columns 2 to 5. Each part carries its letter.",
  );
  assert.equal(
    cut.describe(gallery[4]!),
    "A figure on squared paper of 8 whole squares and 4 half squares, in 3 rows and 4 columns of squares counted from the top left: row 1: the bottom-right half of column 1, columns 2 and 3, and the bottom-left half of column 4; row 2: columns 1 to 4; row 3: the top-right half of column 1, columns 2 and 3, and the top-left half of column 4. Cuts may run along the grid lines.",
  );
  assert.equal(
    cut.describe(gallery[11]!),
    "A rectangle on squared paper of 4 squares, 2 rows of 2, its rows and columns counted from the top left. Cuts may run along the grid lines and along the diagonals of the squares, drawn dashed. A thick line cuts the figure into 4 parts, A to D. Part A: row 1: the top-right half of column 1 and the top-left half of column 2. Part B: row 1: the bottom-right half of column 2; row 2: the top-right half of column 2. Part C: row 2: the bottom-right half of column 1 and the bottom-left half of column 2. Part D: row 1: the bottom-left half of column 1; row 2: the top-left half of column 1.",
  );
  assert.equal(
    cut.describe(gallery[12]!),
    "A rectangle on squared paper of 12 squares, 3 rows of 4, its rows and columns counted from the top left. Cuts may run along the grid lines. A thick line cuts the figure into 4 parts, A to D. Part A: row 1: columns 1 and 2; row 2: columns 1 and 2. Part B: row 1: columns 3 and 4; row 2: columns 3 and 4. Part C: row 3: columns 1 and 2. Part D: row 3: columns 3 and 4. Beside it, the target figure: a rectangle of 12 squares, 2 rows of 6. Below, the parts are drawn apart, A to D from the left, each as it lies in the figure.",
  );
  assert.equal(
    cut.describe(gallery[3]!),
    "A rectangle on squared paper of 6 squares, 2 rows of 3, its rows and columns counted from the top left. Cuts may run along the grid lines. Beside it, a piece of 3 squares: row 1: columns 1 and 2; row 2: column 1.",
  );
  assert.equal(
    cut.describe(
      figure(["###"], {
        marks: [{ at: [0, 1], thing: "fruit.strawberry" }],
        shaded: [[0, 2]],
        parts: ["ABB"],
        equal: "flips",
        apart: true,
      }),
    ),
    "A rectangle on squared paper of 3 squares, 1 row of 3, its rows and columns counted from the top left. Cuts may run along the grid lines. A strawberry stands in row 1, column 2. The square in row 1, column 3 is grey. A thick line cuts the figure into 2 parts, A and B. Part A: row 1: column 1. Part B: row 1: columns 2 and 3. The parts are all one shape and size: each is part A turned, or turned over. Below, the parts are drawn apart, A and B from the left, each as it lies in the figure.",
  );
  assert.match(
    cut.describe(figure(["##", "##"], { parts: ["AB", "AB"], equal: "turns" })),
    /each is part A turned\./,
  );
  for (const [i, scene] of gallery.entries())
    assert.doesNotMatch(cut.describe(scene), /\b(?:equal|can be|ways?|answer)\b/, `example ${i}`);
  // Areas and rows, said for a writer to read back.
  assert.equal(sayArea(shape(["#/."])), "1 half square");
  assert.equal(sayArea(shape(["#", "#/."])), "1 whole square and 1 half square");
  assert.equal(sayRows(shape(["##.", "###"])), "row 1: columns 1 and 2; row 2: columns 1 to 3");
  assert.equal(sayRows(shape(["#.##"])), "row 1: columns 1, 3 and 4");
  assert.equal(
    sayRows(shape(["./##.\\#"])),
    "row 1: the bottom-right half of column 1, column 2 and the bottom-left half of column 3",
  );
});

test("the parts, their things and their neighbours are read off the cut", () => {
  const map = gallery[8]! as unknown as CutScene;
  const near = bordering(map);
  assert.equal(near.length, 7);
  assert.deepEqual(
    [...near[1]!].sort((a, b) => a - b),
    [0, 2, 4, 5, 6],
  );
  const stars = gallery[16]! as unknown as CutScene;
  const all = partShapes({
    ...stars,
    parts: ["AAAAAA", "AAAAAA", "AAAAAA", "BBBBBB", "BBBBBB", "BBBBBB"],
  });
  assert.deepEqual([...marksIn(stars, all[0]!).values()], [2, 2]);
  assert.deepEqual(
    [...marksIn({ ...stars, shaded: [[0, 1]] }, all[0]!)].sort((a, b) => a[0].localeCompare(b[0])),
    [
      ['"fruit.strawberry"', 2],
      ['"nature.star"', 2],
      ["grey", 1],
    ],
  );
});

test("the words of a cut in Russian say the figure, its things, its parts and the piece", () => {
  const ru = new Tongue("ru");
  const said = (scene: Obj) => {
    const problems: string[] = [];
    cut.check(scene, problems);
    assert.deepEqual(problems, []);
    return cut.describe(scene, ru);
  };
  assert.equal(
    said({
      kind: "cut",
      cells: ["###", "###"],
      marks: [
        { at: [0, 0], thing: "nature.star" },
        { at: [1, 2], thing: "nature.star" },
        { at: [0, 2], thing: { ball: "red" } },
      ],
      shaded: [[1, 1]],
      parts: ["AAB", "CCB"],
      piece: ["##"],
    }),
    "Прямоугольник на клетчатой бумаге площадью 6 клеток, 2 ряда по 3 клетки, ряды и столбцы считаются от левого верхнего угла. Резать можно по линиям сетки. Звёздочки — в ряду 1, столбце 1 и в ряду 2, столбце 3. Красный шарик — в ряду 1, столбце 3. Клетка в ряду 2, столбце 2 серая. Толстая линия разрезает фигуру на 3 части, от A до C. Часть A: ряд 1: столбцы 1 и 2. Часть B: ряд 1: столбец 3; ряд 2: столбец 3. Часть C: ряд 2: столбцы 1 и 2. Рядом — часть: прямоугольник площадью 2 клетки, 1 ряд по 2 клетки.",
  );
  assert.equal(
    said({
      kind: "cut",
      cells: ["./###.\\#", "####", "#\\.###/."],
      lines: "diagonals",
      shaded: [
        [1, 0],
        [1, 3],
      ],
      target: ["####", "###.", "###."],
    }),
    "Фигура на клетчатой бумаге площадью 8 целых клеток и 4 половинки клеток, в сетке из 3 рядов и 4 столбцов, считая от левого верхнего угла: ряд 1: нижняя правая половинка клетки в столбце 1, столбцы 2 и 3 и нижняя левая половинка клетки в столбце 4; ряд 2: столбцы с 1 по 4; ряд 3: верхняя правая половинка клетки в столбце 1, столбцы 2 и 3 и верхняя левая половинка клетки в столбце 4. Резать можно по линиям сетки и по диагоналям клеток, они нарисованы пунктиром. Серые клетки — в ряду 2, столбце 1 и в ряду 2, столбце 4. Рядом — фигура-цель площадью 10 клеток: ряд 1: столбцы с 1 по 4; ряд 2: столбцы с 1 по 3; ряд 3: столбцы с 1 по 3.",
  );
  assert.equal(
    said({
      kind: "cut",
      cells: ["####", "####"],
      parts: ["AABB", "AABB"],
      equal: "turns",
      labels: true,
      apart: true,
    }),
    "Прямоугольник на клетчатой бумаге площадью 8 клеток, 2 ряда по 4 клетки, ряды и столбцы считаются от левого верхнего угла. Резать можно по линиям сетки. Толстая линия разрезает фигуру на 2 части, A и B. Часть A: ряд 1: столбцы 1 и 2; ряд 2: столбцы 1 и 2. Часть B: ряд 1: столбцы 3 и 4; ряд 2: столбцы 3 и 4. На каждой части — её буква. Все части одной формы и размера: каждая — это часть A, повёрнутая. Ниже части нарисованы по отдельности, A и B слева направо, каждая так, как лежит в фигуре.",
  );
  assert.ok(
    said({
      kind: "cut",
      cells: ["############"],
      parts: ["AAAAAABBBBBB"],
      equal: "flips",
      target: ["############"],
    }).endsWith(
      "каждая — это часть A, повёрнутая или перевёрнутая. Под ним — фигура-цель: прямоугольник площадью 12 клеток, 1 ряд по 12 клеток.",
    ),
  );
  assert.ok(
    said({
      kind: "cut",
      cells: ["############", "#..........."],
      target: ["###########", "##........."],
    }).endsWith(
      "Под ней — фигура-цель площадью 13 клеток: ряд 1: столбцы с 1 по 11; ряд 2: столбцы 1 и 2.",
    ),
  );
});

test("a cut's area in Russian counts its halves of squares", () => {
  const area = (cells: string[]) => sayAreaRu(figureOf({ kind: "cut", cells }).shape);
  assert.equal(area(["./#"]), "1 половинка клетки");
  assert.equal(area(["./#./#"]), "2 половинки клеток");
  assert.equal(area(["##./#"]), "2 целые клетки и 1 половинка клетки");
  assert.equal(area(["#"]), "1 клетка");
});

test("every example of a cut has its words in Russian, in the picture and in its text", () => {
  for (const [i, scene] of examples("cut").entries()) {
    const ru = render(scene, noto, { lang: "ru" });
    assert.deepEqual(latin(ru.alt), [], `example ${i + 1}`);
    assert.deepEqual(latin(drawnWords(ru.svg).join(" ")), [], `example ${i + 1}`);
  }
  const titles = (scene: unknown) =>
    drawnWords(render(scene, noto, { lang: "ru" }).svg).filter((w) => w.length > 1);
  assert.deepEqual(titles(examples("cut")[3]), ["Фигура", "Часть"]);
  assert.deepEqual(titles(examples("cut")[5]), ["Фигура", "Цель"]);
});
