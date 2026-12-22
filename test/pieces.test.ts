import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import { pieces } from "../src/kinds/pieces.ts";
import { Tongue } from "../src/lang.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { render } from "../src/render.ts";
import { colors } from "../src/style.ts";
import { drawnWords, examples, latin } from "./uses.ts";

function problems(scene: Obj): string[] {
  const out: string[] = [];
  pieces.check(scene, out);
  return out;
}

function draw(scene: Obj): string {
  assert.deepEqual(problems(scene), []);
  const pen = new Pen();
  const { width, height } = pieces.draw(scene, pen);
  assert.ok(width > 0 && width <= 640 && height > 0, `size ${width} × ${height}`);
  return pen.markup();
}

/** drawn counts the squares of a class drawn in a fill. */
function drawn(svg: string, what: string, fill: string): number {
  return svg
    .split(`class="${what}"`)
    .filter((part, i) => i > 0 && part.split("/>")[0]!.includes(`fill="${fill}"`)).length;
}

const line = (k: number) => Array.from({ length: k }, (_, i) => [0, i]);

test("each piece shows exactly its squares, in its colour, with its label", () => {
  const scene = {
    kind: "pieces",
    pieces: [
      { cells: line(1), color: "red", label: "A" },
      { cells: line(2), color: "blue", label: "B" },
      { cells: line(3), color: "green", label: "C" },
      { cells: line(4), color: "yellow", label: "D" },
      {
        cells: [
          [0, 0],
          [1, 0],
          [1, 1],
        ],
        color: "blue",
        label: "E",
      },
    ],
    board: { rows: 1, cols: 10 },
  };
  const svg = draw(scene);
  assert.equal(drawn(svg, "square", colors.red.fill), 1);
  assert.equal(drawn(svg, "square", colors.blue.fill), 5);
  assert.equal(drawn(svg, "square", colors.green.fill), 3);
  assert.equal(drawn(svg, "square", colors.yellow.fill), 4);
  assert.equal(svg.split('class="board"').length - 1, 10);
  for (const label of ["A", "B", "C", "D", "E"]) assert.ok(svg.includes(`>${label}</text>`), label);
  const words = pieces.describe(scene);
  assert.match(words, /^5 pieces/);
  assert.match(words, /Piece D: yellow, 4 squares in a row\./);
  assert.match(
    words,
    /Piece E: blue, 3 squares, 2 rows by 2 columns from the top left \(row 1: column 1; row 2: column 1, column 2\)\./,
  );
  assert.match(words, /a board to cover: a strip of 10 squares in a row\./);
});

test("half squares are triangles, and a board may have them too", () => {
  const scene = {
    kind: "pieces",
    pieces: [
      {
        cells: [
          [0, 0],
          [0, 1],
          [1, 0],
          [1, 1],
        ],
        color: "yellow",
      },
      {
        cells: [
          [0, 0, "se"],
          [0, 1],
          [0, 2],
          [0, 3, "sw"],
        ],
        color: "blue",
      },
    ],
    board: {
      cells: [
        [0, 1],
        [0, 2],
        [1, 1],
        [1, 2],
        [2, 0, "ne"],
        [2, 1],
        [2, 2],
        [2, 3, "nw"],
      ],
      label: "boat",
    },
  };
  const svg = draw(scene);
  assert.equal(drawn(svg, "square", colors.blue.fill), 2);
  assert.equal(drawn(svg, "square-half", colors.blue.fill), 2);
  assert.equal(svg.split('class="board"').length - 1, 6);
  assert.equal(svg.split('class="board-half"').length - 1, 2);
  assert.ok(svg.includes(">boat</text>"));
  const words = pieces.describe(scene);
  assert.match(words, /Piece 2: blue, 2 squares and 2 half squares/);
  assert.match(words, /the bottom-right half of column 1/);
  assert.match(words, /labelled "boat"/);
  assert.match(
    pieces.describe({ kind: "pieces", pieces: [{ cells: [[0, 0, "nw"]], color: "red" }] }),
    /Piece 1: red, a triangle, the top-left half of a square cut along a diagonal\./,
  );
});

test("pieces that do not fit in one row wrap, and every one is drawn", () => {
  const scene = {
    kind: "pieces",
    pieces: Array.from({ length: 10 }, (_, i) => ({
      cells: line(4),
      color: i % 2 ? "red" : "green",
    })),
  };
  const svg = draw(scene);
  assert.equal(drawn(svg, "square", colors.red.fill), 20);
  assert.equal(drawn(svg, "square", colors.green.fill), 20);
});

test("each limit refuses with its path", () => {
  const one = { cells: [[0, 0]], color: "red" };
  const cases: [Obj, string][] = [
    [{ kind: "pieces", pieces: [] }, "pieces: must hold at least 1"],
    [
      { kind: "pieces", pieces: Array.from({ length: 11 }, () => one) },
      "pieces: must hold at most 10",
    ],
    [
      {
        kind: "pieces",
        pieces: [
          { cells: [...line(6), ...line(6).map(([r, c]) => [r! + 1, c])], color: "red" },
          {
            cells: [
              [0, 0],
              [1, 0],
              [2, 0],
              [3, 0],
              [4, 0],
              [5, 0],
              [6, 0],
            ],
            color: "red",
          },
        ],
      },
      "pieces[1].cells: a shape spans at most 6 rows and 6 columns",
    ],
    [
      {
        kind: "pieces",
        pieces: [
          { cells: Array.from({ length: 13 }, (_, i) => [Math.floor(i / 5), i % 5]), color: "red" },
        ],
      },
      "pieces[0].cells: must hold at most 12",
    ],
    [
      {
        kind: "pieces",
        pieces: [
          {
            cells: [
              [0, 0],
              [0, 2],
            ],
            color: "red",
          },
        ],
      },
      "pieces[0].cells: the squares must join side to side into one piece",
    ],
    [
      {
        kind: "pieces",
        pieces: [
          {
            cells: [
              [0, 0],
              [1, 1],
            ],
            color: "red",
          },
        ],
      },
      "pieces[0].cells: the squares must join side to side into one piece",
    ],
    [
      {
        kind: "pieces",
        pieces: [
          {
            cells: [
              [0, 0, "nw"],
              [0, 1, "nw"],
            ],
            color: "red",
          },
        ],
      },
      "pieces[0].cells: the squares must join side to side into one piece",
    ],
    [
      {
        kind: "pieces",
        pieces: [
          {
            cells: [
              [0, 0],
              [0, 0],
            ],
            color: "red",
          },
        ],
      },
      "pieces[0].cells[1]: the square 0, 0 is named twice",
    ],
    [
      { kind: "pieces", pieces: [{ cells: [[0, 0, "up"]], color: "red" }] },
      "pieces[0].cells[0][2]: must be one of nw, ne, sw, se",
    ],
    [
      { kind: "pieces", pieces: [{ cells: [[0, 10]], color: "red" }] },
      "pieces[0].cells[0][1]: must be from 0 to 9",
    ],
    [
      { kind: "pieces", pieces: [{ cells: [0, 1], color: "red" }] },
      "pieces[0].cells[0]: must be [row, column] or [row, column, half]",
    ],
    [
      { kind: "pieces", pieces: [{ cells: [[0, 0]], color: "teal" }] },
      "pieces[0].color: must be a colour",
    ],
    [
      { kind: "pieces", pieces: [{ cells: [[0, 0]], color: "red", label: "ABCDE" }] },
      "pieces[0].label: at most 4 characters",
    ],
    [
      { kind: "pieces", pieces: [one], board: { rows: 2, cols: 2, cells: [[0, 0]] } },
      "board: has either rows and cols, or cells, not both",
    ],
    [{ kind: "pieces", pieces: [one], board: {} }, "board: must have rows and cols, or cells"],
    [
      { kind: "pieces", pieces: [one], board: { rows: 13, cols: 2 } },
      "board.rows: must be from 1 to 12",
    ],
    [{ kind: "pieces", pieces: [one], board: { rows: 2 } }, "board.cols: must be a whole number"],
    [
      {
        kind: "pieces",
        pieces: [one],
        board: {
          cells: [
            [0, 0],
            [5, 5],
          ],
        },
      },
      "board.cells: the squares must join side to side into one piece",
    ],
    [
      { kind: "pieces", pieces: [one], board: { rows: 1, cols: 1, label: "a very long name" } },
      "board.label: at most 12 characters",
    ],
    [
      { kind: "pieces", pieces: [one], board: { rows: 1, cols: 1, color: "teal" } },
      "board.color: must be a colour",
    ],
    [
      { kind: "pieces", pieces: [{ ...one, turn: 90 }] },
      "pieces[0].turn: not a member of this kind",
    ],
  ];
  for (const [scene, problem] of cases) {
    const found = problems(scene);
    assert.ok(
      found.some((p) => p.startsWith(problem)),
      `${JSON.stringify(scene)}: expected "${problem}", got ${JSON.stringify(found)}`,
    );
  }
});

test("every example passes check, draws, and gives the same bytes twice", () => {
  const scenes = JSON.parse(
    readFileSync(resolve(import.meta.dirname, "../examples/scenes/pieces.json"), "utf8"),
  ) as Obj[];
  assert.ok(scenes.length >= 12);
  for (const [i, scene] of scenes.entries()) {
    assert.deepEqual(problems(scene), [], `example ${i + 1}`);
    assert.equal(draw(scene), draw(structuredClone(scene)));
  }
});

test("the words of pieces in Russian give each piece's colour and squares, and the board", () => {
  const ru = new Tongue("ru", { lid: "крышка", rug: "коврик" });
  assert.equal(
    pieces.describe(
      {
        kind: "pieces",
        pieces: [
          { cells: [[0, 0, "nw"]], color: "red", label: "Ann" },
          {
            cells: [
              [0, 0],
              [0, 1, "ne"],
              [1, 0, "sw"],
            ],
            color: "blue",
            label: "lid",
          },
          {
            cells: [
              [0, 0],
              [1, 0],
              [1, 1, "se"],
            ],
            color: "green",
            label: "B",
          },
          { cells: [[0, 0]], color: "pink" },
          {
            cells: [
              [0, 0],
              [0, 1],
              [1, 0],
              [1, 1],
              [2, 0],
              [2, 1],
            ],
            color: "orange",
          },
          {
            cells: [
              [0, 0],
              [0, 1],
              [1, 1],
            ],
            color: "purple",
          },
        ],
        board: { rows: 3, cols: 1, color: "yellow" },
      },
      ru,
    ),
    "6 фигурок, вырезанных из бумаги в клетку, лежат отдельно в ряд слева направо. Энн: красная, треугольник — левая верхняя половина клетки, разрезанной по диагонали. Крышка: синяя, 1 клетка и 2 половинки клеток (половинки клеток, разрезанных по диагонали), 2 ряда на 2 столбца, считая от левого верхнего угла (ряд 1: столбец 1, правая верхняя половина клетки в столбце 2; ряд 2: левая нижняя половина клетки в столбце 1). Фигурка B: зелёная, 2 клетки и 1 половинка клетки (половина клетки, разрезанной по диагонали), 2 ряда на 2 столбца, считая от левого верхнего угла (ряд 1: столбец 1; ряд 2: столбец 1, правая нижняя половина клетки в столбце 2). Фигурка 4: розовая, 1 клетка. Фигурка 5: оранжевая, прямоугольник 3 на 2 из 6 клеток (3 ряда по 2). Фигурка 6: фиолетовая, 3 клетки, 2 ряда на 2 столбца, считая от левого верхнего угла (ряд 1: столбец 1, столбец 2; ряд 2: столбец 2). Под ними жёлтое поле, которое нужно закрыть: полоска из 3 клеток в столбец.",
  );
  assert.equal(
    pieces.describe(
      {
        kind: "pieces",
        pieces: [
          {
            cells: [
              [0, 0],
              [0, 1],
            ],
            color: "red",
          },
        ],
        board: { rows: 1, cols: 5, label: "rug" },
      },
      ru,
    ),
    "1 фигурка, вырезанная из бумаги в клетку. Фигурка 1: красная, 2 клетки в ряд. Под ней поле с подписью «коврик», которое нужно закрыть: полоска из 5 клеток в ряд.",
  );
  assert.match(
    pieces.describe(
      {
        kind: "pieces",
        pieces: [
          {
            cells: [
              [0, 0],
              [1, 0],
            ],
            color: "red",
          },
          {
            cells: [
              [0, 0],
              [1, 0],
              [2, 0],
            ],
            color: "blue",
          },
        ],
        board: {
          cells: [
            [0, 0],
            [0, 1],
            [1, 0],
          ],
        },
      },
      ru,
    ),
    /^2 фигурки, вырезанные из бумаги в клетку, .* Фигурка 1: красная, 2 клетки в столбец\. .* Под ними поле, которое нужно закрыть: 3 клетки, 2 ряда на 2 столбца,/,
  );
});

test("every example of pieces has its words in Russian, its labels drawn in Russian", () => {
  const texts = {
    boat: "лодка",
    house: "домик",
    stairs: "лесенка",
    "whole bar": "целая плитка",
    bench: "скамейка",
  };
  for (const [i, scene] of examples("pieces").entries()) {
    const ru = render(scene, noto, { lang: "ru", texts });
    assert.deepEqual(latin(ru.alt), [], `example ${i + 1}`);
    assert.deepEqual(latin(drawnWords(ru.svg).join(" ")), [], `example ${i + 1}`);
  }
  const labelled = render(
    {
      kind: "pieces",
      pieces: [{ cells: [[0, 0]], color: "red", label: "Ben" }],
      board: { rows: 1, cols: 2, label: "boat" },
    },
    noto,
    { lang: "ru", texts },
  );
  assert.deepEqual(drawnWords(labelled.svg), ["Бен", "лодка"]);
});
