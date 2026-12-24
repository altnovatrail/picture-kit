import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import { fold } from "../src/kinds/fold.ts";
import { partRu } from "../src/kinds/fold-parts.ts";
import { Tongue } from "../src/lang.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { render } from "../src/render.ts";
import { drawnWords, examples, latin } from "./uses.ts";

function problems(scene: Obj): string[] {
  const out: string[] = [];
  fold.check(scene, out);
  return out;
}

function draw(scene: Obj): string {
  assert.deepEqual(problems(scene), []);
  const pen = new Pen();
  const { width, height } = fold.draw(scene, pen);
  assert.ok(width > 0 && width <= 640 && height > 0, `size ${width} × ${height}`);
  return pen.markup();
}

/** open lists round holes in the squares of a sheet of four columns, row after row. */
const open = (k: number) =>
  Array.from({ length: k }, (_, i) => ({
    at: [1 + Math.floor(i / 4), 1 + (i % 4)],
    shape: "circle",
  }));

const count = (svg: string, what: string) => svg.split(`class="${what}"`).length - 1;

test("the steps show each fold's crease and arrow, the punched hole, and a ? for the unfolded sheet", () => {
  const scene = {
    kind: "fold",
    sheet: { rows: 4, cols: 4 },
    folds: ["left onto right", "top onto bottom"],
    holes: [{ at: [1, 1], shape: "circle" }],
    show: "ask",
  };
  const svg = draw(scene);
  assert.equal(count(svg, "crease"), 2);
  assert.equal(count(svg, "fold-arrow"), 2);
  assert.equal(count(svg, "hole"), 1);
  assert.equal(svg.split(">?</text>").length - 1, 1);
  const words = fold.describe(scene);
  assert.match(
    words,
    /It is folded in half twice: first the left half onto the right half, then the top half onto the bottom half\./,
  );
  assert.match(
    words,
    /Folded, it is a square, 2 squares wide and 2 high, with 4 layers of paper\./,
  );
  assert.match(words, /a round hole in the square at row 1, column 1\./);
  assert.match(words, /a question mark stands for what it looks like\.$/);
  // The unfolded sheet is the answer: neither its holes nor their count are told.
  assert.doesNotMatch(words, /Unfolded again|4 holes|row 2, column 2/);
});

test("unfolded, every layer has its hole, at the mirror places", () => {
  const scene = {
    kind: "fold",
    sheet: { rows: 4, cols: 4 },
    folds: ["left onto right", "top onto bottom"],
    holes: [{ at: [1, 1], shape: "circle" }],
    show: "result",
  };
  const svg = draw(scene);
  assert.equal(count(svg, "hole"), 1 + 4);
  assert.match(
    fold.describe(scene),
    /Unfolded again, it is a yellow square sheet of paper, 4 squares wide and 4 high, with 4 holes: 4 round holes at row 2, column 2; row 2, column 3; row 3, column 2; row 3, column 3\.$/,
  );
});

test("a hole that points somewhere is mirrored by each fold", () => {
  const heart = {
    kind: "fold",
    sheet: { rows: 4, cols: 2, color: "blue" },
    folds: ["top onto bottom"],
    holes: [{ at: [1, 1], shape: "heart" }],
    show: "result",
  };
  assert.equal(count(draw(heart), "hole"), 1 + 2);
  assert.match(
    fold.describe(heart),
    /with 2 holes: a heart-shaped hole with its tip up at row 2, column 1; and a heart-shaped hole with its tip down at row 3, column 1\.$/,
  );
  const triangle = {
    kind: "fold",
    sheet: { rows: 4, cols: 4, color: "green" },
    folds: ["top-right onto bottom-left"],
    holes: [{ at: [4, 1], shape: "triangle" }],
    show: "result",
  };
  const words = fold.describe(triangle);
  assert.match(
    words,
    /Folded, it is a triangle with its right angle at the bottom left, 4 squares wide and 4 high, with 2 layers of paper\./,
  );
  assert.match(
    words,
    /a triangular hole pointing left at row 1, column 4; and a triangular hole pointing up at row 4, column 1\.$/,
  );
  const turned = { ...triangle, holes: [{ at: [4, 1], shape: "triangle", turn: 90 }] };
  assert.match(
    fold.describe(turned),
    /a triangular hole pointing right in the square at row 4, column 1/,
  );
  assert.match(fold.describe(turned), /a triangular hole pointing down at row 1, column 4/);
});

test("a cut is dashed on the folded sheet, gone from every layer, and may part the sheet", () => {
  const scene = {
    kind: "fold",
    sheet: { rows: 1, cols: 4, color: "red" },
    folds: ["left onto right"],
    cuts: [[1, 1]],
    show: "result",
  };
  const svg = draw(scene);
  assert.equal(count(svg, "cut"), 1);
  assert.match(
    fold.describe(scene),
    /with cut away: the square at row 1, column 2; the square at row 1, column 3; it is in 2 pieces\.$/,
  );
  const corner = {
    kind: "fold",
    sheet: { rows: 4, cols: 4, color: "purple" },
    folds: ["left onto right", "top onto bottom"],
    cuts: [[1, 1, "nw"]],
    show: "result",
  };
  assert.match(
    fold.describe(corner),
    /with cut away: the bottom-right half of the square at row 2, column 2; the bottom-left half of the square at row 2, column 3; the top-right half of the square at row 3, column 2; the top-left half of the square at row 3, column 3\.$/,
  );
});

test("the sheet alone, unfolded, is told hole by hole", () => {
  const scene = {
    kind: "fold",
    sheet: { rows: 2, cols: 3, color: "orange", grid: true },
    holes: [
      { at: [1, 1], shape: "star" },
      { at: [2, 3], shape: "square" },
    ],
    show: "unfolded",
  };
  const svg = draw(scene);
  assert.equal(count(svg, "hole"), 2);
  assert.equal(count(svg, "crease"), 0);
  assert.equal(
    fold.describe(scene),
    "An orange sheet of paper, 3 squares wide and 2 high, with the lines of its squares drawn on it, with 2 holes: a star-shaped hole with a point up at row 1, column 1; and a square hole at row 2, column 3.",
  );
});

test("each limit refuses with its path", () => {
  const base = { kind: "fold", sheet: { rows: 4, cols: 4 }, folds: ["left onto right"] };
  const diagonal = {
    kind: "fold",
    sheet: { rows: 4, cols: 4 },
    folds: ["top-right onto bottom-left"],
  };
  const cases: [Obj, string][] = [
    [{ ...base, extra: 1 }, "scene.extra: not a member of this kind"],
    [{ kind: "fold" }, "sheet: must be the sheet's rows and cols, and its color"],
    [{ ...base, sheet: { rows: 9, cols: 4 } }, "sheet.rows: must be from 1 to 8"],
    [{ ...base, sheet: { rows: 4, cols: 0 } }, "sheet.cols: must be from 1 to 8"],
    [
      { ...base, sheet: { rows: 4, cols: 4, color: "white" } },
      "sheet.color: must be a colour other than white",
    ],
    [{ ...base, sheet: { rows: 4, cols: 4, grid: "yes" } }, "sheet.grid: must be true or false"],
    [
      {
        ...base,
        folds: ["left onto right", "top onto bottom", "left onto right", "top onto bottom"],
      },
      "folds: must hold at most 3",
    ],
    [{ ...base, folds: ["in half"] }, "folds[0]: must be one of left onto right"],
    [{ ...base, show: "maybe" }, "show: must be one of steps, result, ask, unfolded"],
    [
      { ...base, sheet: { rows: 4, cols: 3 } },
      "folds[0]: the sheet is 3 squares wide here, so its middle line runs through squares",
    ],
    [
      { ...base, sheet: { rows: 3, cols: 4 }, folds: ["top onto bottom"] },
      "folds[0]: the sheet is 3 squares high here, so its middle line runs through squares",
    ],
    [
      { ...base, sheet: { rows: 2, cols: 4 }, folds: ["top-right onto bottom-left"] },
      "folds[0]: the sheet as folded so far, 4 by 2 squares, has no halves that lie on each other",
    ],
    [
      { ...base, sheet: { rows: 3, cols: 4 }, folds: ["top-left onto bottom-right"] },
      "folds[0]: the slanting line through the middle of the sheet does not run along the diagonals of its squares",
    ],
    [
      {
        ...base,
        holes: Array.from({ length: 7 }, (_, i) => ({ at: [i % 4, 1], shape: "circle" })),
      },
      "holes: must hold at most 6",
    ],
    // Shown unfolded, a sheet folded still has the holes of a folded one.
    [
      {
        ...base,
        holes: Array.from({ length: 7 }, (_, i) => ({ at: [i % 4, 1], shape: "circle" })),
        show: "unfolded",
      },
      "holes: must hold at most 6",
    ],
    // In steps, a sheet not folded is the folded sheet of no folds.
    [{ kind: "fold", sheet: base.sheet, holes: open(7) }, "holes: must hold at most 6"],
    [
      { kind: "fold", sheet: base.sheet, holes: open(9), show: "unfolded" },
      "holes: must hold at most 8",
    ],
    [{ ...base, holes: [7] }, "holes[0]: must be a hole: at and shape"],
    [{ ...base, holes: [{ at: [1, 1], shape: "ring" }] }, "holes[0].shape: must be one of circle"],
    [
      { ...base, holes: [{ at: [1, 1], shape: "heart", turn: 45 }] },
      "holes[0].turn: must be one of 0, 90, 180, 270, clockwise",
    ],
    [{ ...base, holes: [{ at: [1, 3], shape: "circle" }] }, "holes[0].at[1]: must be from 1 to 2"],
    [
      { ...base, holes: [{ at: "1,1", shape: "circle" }] },
      "holes[0].at: must be [row, column], counted from 1 at the top left of the folded sheet",
    ],
    [
      { ...diagonal, holes: [{ at: [1, 1], shape: "circle" }] },
      "holes[0].at: the square at row 1, column 1 is not a whole square of the folded sheet",
    ],
    [
      {
        ...base,
        holes: [
          { at: [2, 1], shape: "circle" },
          { at: [2, 1], shape: "star" },
        ],
      },
      "holes[1].at: holes[0] is in that square already",
    ],
    [
      { ...base, cuts: Array.from({ length: 9 }, (_, i) => [1 + (i % 4), 1, "top"]) },
      "cuts: must hold at most 8",
    ],
    [
      { ...base, cuts: [[1]] },
      "cuts[0]: must be [row, column] for a whole square, or [row, column, part]",
    ],
    [{ ...base, cuts: [[1, 1, "middle"]] }, "cuts[0][2]: must be one of whole, nw, ne"],
    [{ ...base, cuts: [[5, 1]] }, "cuts[0][0]: must be from 1 to 4"],
    [
      { ...diagonal, cuts: [[1, 2, "ne"]] },
      "cuts[0]: that part of the square at row 1, column 2 is not on the folded sheet",
    ],
    [
      {
        ...base,
        cuts: [
          [1, 1],
          [1, 1, "nw"],
        ],
      },
      "cuts[1]: overlaps cuts[0]; each part is cut once",
    ],
    [
      { ...base, holes: [{ at: [3, 2], shape: "circle" }], cuts: [[3, 2, "top"]] },
      "cuts[0]: holes[0] is in that square; a hole needs a whole square",
    ],
    [
      {
        kind: "fold",
        sheet: { rows: 1, cols: 2 },
        folds: ["left onto right"],
        cuts: [[1, 1]],
      },
      "cuts: they cut away the whole folded sheet; leave some of it",
    ],
    [
      {
        kind: "fold",
        sheet: { rows: 8, cols: 8 },
        folds: ["left onto right", "top onto bottom", "left onto right"],
        show: "ask",
      },
      "sheet: the steps do not fit side by side with squares of at least 22 pixels",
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

test("every example passes check, draws, never tells an answer it hides, and gives the same bytes twice", () => {
  const scenes = JSON.parse(
    readFileSync(resolve(import.meta.dirname, "../examples/scenes/fold.json"), "utf8"),
  ) as Obj[];
  assert.ok(scenes.length >= 11);
  for (const [i, scene] of scenes.entries()) {
    assert.deepEqual(problems(scene), [], `example ${i + 1}`);
    assert.equal(draw(scene), draw(structuredClone(scene)));
    const show = scene.show ?? "steps";
    if (show === "ask" || show === "steps")
      assert.doesNotMatch(fold.describe(scene), /Unfolded again/, `example ${i + 1}`);
  }
});

const ru = new Tongue("ru");

test("a sheet folded three times, punched and opened again, in Russian", () => {
  assert.equal(
    fold.describe(
      {
        kind: "fold",
        sheet: { rows: 4, cols: 4, color: "blue", grid: true },
        folds: ["left onto right", "top onto bottom", "top-left onto bottom-right"],
        holes: [{ at: [2, 2], shape: "diamond" }],
        show: "result",
      },
      ru,
    ),
    "Синий квадратный лист бумаги, 4 клетки в ширину и 4 в высоту, расчерченный на клетки. Его складывают пополам три раза: сначала левую половину на правую, затем верхнюю половину на нижнюю, затем левую верхнюю половину на правую нижнюю, по косой линии из левого нижнего угла в правый верхний. В сложенном виде это треугольник с прямым углом справа снизу, 2 клетки в ширину и 2 в высоту, в 8 слоёв бумаги. Сквозь все слои пробито отверстие, клетки считаются от левого верхнего угла сложенного листа: отверстие в форме ромба в ряду 2, столбце 2. Развёрнутый лист: синий квадратный лист бумаги, 4 клетки в ширину и 4 в высоту, расчерченный на клетки. В нём 8 отверстий: 8 отверстий в форме ромба — в ряду 1, столбце 1; в ряду 1, столбце 4; в ряду 2, столбце 2; в ряду 2, столбце 3; в ряду 3, столбце 2; в ряду 3, столбце 3; в ряду 4, столбце 1; в ряду 4, столбце 4.",
  );
});

test("a sheet cut through its layers falls into pieces, in Russian", () => {
  assert.equal(
    fold.describe(
      {
        kind: "fold",
        sheet: { rows: 2, cols: 4 },
        folds: ["right onto left"],
        cuts: [
          [1, 2],
          [2, 2, "nw"],
        ],
        show: "result",
      },
      ru,
    ),
    "Жёлтый лист бумаги, 4 клетки в ширину и 2 в высоту. Его складывают пополам один раз: правую половину на левую. В сложенном виде это квадрат, 2 клетки в ширину и 2 в высоту, в 2 слоя бумаги. Сквозь все слои вырезано, клетки считаются от левого верхнего угла сложенного листа: клетка в ряду 1, столбце 2; левая верхняя половина клетки в ряду 2, столбце 2. Развёрнутый лист: жёлтый лист бумаги, 4 клетки в ширину и 2 в высоту. Вырезано: клетка в ряду 1, столбце 2; клетка в ряду 1, столбце 3; левая верхняя половина клетки в ряду 2, столбце 2; правая верхняя половина клетки в ряду 2, столбце 3. Он разрезан на 3 части.",
  );
  assert.equal(
    fold.describe(
      {
        kind: "fold",
        sheet: { rows: 3, cols: 3 },
        holes: [
          { at: [1, 1], shape: "moon", turn: 90 },
          { at: [2, 2], shape: "star" },
        ],
        show: "ask",
      },
      ru,
    ),
    "Жёлтый квадратный лист бумаги, 3 клетки в ширину и 3 в высоту. В нём 2 отверстия: отверстие в форме полумесяца рожками вниз в ряду 1, столбце 1; и отверстие в форме звезды лучом вверх в ряду 2, столбце 2. После стрелки — знак вопроса.",
  );
});

test("the parts of a square in Russian: whole, a half, one quarter or more", () => {
  assert.equal(partRu([0, 1, 2, 3], 1, 2), "клетка в ряду 1, столбце 2");
  assert.equal(partRu([2, 1], 1, 2), "правая нижняя половина клетки в ряду 1, столбце 2");
  assert.equal(partRu([0], 3, 1), "верхняя четверть клетки в ряду 3, столбце 1");
  assert.equal(partRu([2, 0], 1, 1), "верхняя и нижняя четверти клетки в ряду 1, столбце 1");
  assert.equal(
    partRu([3, 0, 1], 1, 1),
    "верхняя, правая и левая четверти клетки в ряду 1, столбце 1",
  );
});

test("every hole, every fold and every example of fold has its words in Russian", () => {
  const scenes: Obj[] = [
    {
      kind: "fold",
      sheet: { rows: 4, cols: 4 },
      folds: ["top-right onto bottom-left"],
      holes: [
        { at: [4, 1], shape: "cross" },
        { at: [3, 1], shape: "square" },
        { at: [4, 2], shape: "heart" },
        { at: [2, 1], shape: "triangle", turn: 180 },
        { at: [4, 3], shape: "circle" },
      ],
      show: "ask",
    },
    {
      kind: "fold",
      sheet: { rows: 4, cols: 4 },
      folds: ["bottom-left onto top-right", "top-left onto bottom-right"],
    },
    ...examples("fold"),
  ] as Obj[];
  for (const [i, scene] of scenes.entries()) {
    const said = render(scene, noto, { lang: "ru" });
    assert.deepEqual(latin(said.alt), [], `scene ${i + 1}`);
    assert.deepEqual(latin(drawnWords(said.svg).join(" ")), [], `scene ${i + 1}`);
  }
});

test("an open sheet shows up to eight holes, as many as two make through two folds", () => {
  const scene = { kind: "fold", sheet: { rows: 4, cols: 4 }, holes: open(8), show: "unfolded" };
  assert.deepEqual(problems(scene), []);
  assert.deepEqual(problems({ ...scene, folds: [] }), []);
  assert.equal(draw(scene).split('class="hole"').length - 1, 8);
  assert.match(fold.describe(scene), /with 8 holes: 8 round holes at row 1, column 1; /);
  assert.match(fold.describe(scene, new Tongue("ru")), /8 круглых отверстий/);
});
