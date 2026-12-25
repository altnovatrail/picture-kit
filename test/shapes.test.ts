import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import { shapes } from "../src/kinds/shapes.ts";
import { Tongue } from "../src/lang.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { render } from "../src/render.ts";
import { drawnWords, examples, latin } from "./uses.ts";

function refuse(scene: Obj): string[] {
  const problems: string[] = [];
  shapes.check(scene, problems);
  return problems;
}

function paint(scene: Obj): string {
  assert.deepEqual(refuse(scene), []);
  const pen = new Pen();
  const { width, height } = shapes.draw(scene, pen);
  assert.ok(width <= 660, `width ${width}`);
  assert.ok(height > 0);
  return pen.markup();
}

/** drawn counts the shapes a picture draws: each is one outlined path of a palette colour. */
const drawn = (svg: string) =>
  (
    svg.match(
      /<path d="[^"]*" fill="#[0-9a-f]{6}" stroke="#1d2433" stroke-width="2.5" stroke-linejoin="round"\/>/g,
    ) ?? []
  ).length;

const red = { shape: "triangle", color: "red" };
const blue = { shape: "circle", color: "blue" };
const eq = (items: unknown[], more: Obj = {}) => ({ kind: "shapes", rows: [{ items }], ...more });

test("every example scene passes the check and draws", () => {
  const scenes = JSON.parse(
    readFileSync(resolve(import.meta.dirname, "../examples/scenes/shapes.json"), "utf8"),
  ) as Obj[];
  assert.ok(scenes.length >= 12);
  for (const scene of scenes) paint(scene);
});

test("the picture holds exactly the shapes of the scene: in rows, towers, piles and tables", () => {
  for (const k of [1, 3, 6, 10])
    assert.equal(drawn(paint(eq(Array.from({ length: k }, () => red)))), k);
  assert.equal(
    drawn(paint(eq([{ tower: [blue, red, blue, red] }, { op: "+" }, { tower: [blue, red] }]))),
    6,
  );
  assert.equal(drawn(paint(eq([{ pile: [blue, red, { shape: "star", color: "yellow" }] }]))), 3);
  const cells = Array.from({ length: 4 }, () => Array.from({ length: 5 }, () => blue));
  assert.equal(drawn(paint({ kind: "shapes", table: { cells } })), 20);
});

test("a pile draws its shapes from the bottom one up, so the last lies on top", () => {
  const svg = paint(eq([{ pile: [blue, red] }]));
  assert.ok(svg.indexOf("#3d7fe0") < svg.indexOf("#e8453c"));
  const turned = paint(eq([{ pile: [red, blue] }]));
  assert.ok(turned.indexOf("#e8453c") < turned.indexOf("#3d7fe0"));
});

test("the facts prove every equation and every total", () => {
  const values = { values: [{ shape: "triangle", color: "red", value: 5 }] };
  assert.deepEqual(
    refuse(eq([red, { op: "+" }, red, { op: "=" }, { number: "10" }], { facts: values })),
    [],
  );
  assert.deepEqual(
    refuse(eq([red, { op: "+" }, red, { op: "=" }, { number: "9" }], { facts: values })),
    ['rows[0]: the values make the left side 10 and the right side 9, so "=" does not hold'],
  );
  assert.deepEqual(
    refuse(
      eq([red, { op: "×" }, { number: "2" }, { op: "-" }, { number: "1" }, { op: ">" }, red], {
        facts: values,
      }),
    ),
    [],
  );
  assert.deepEqual(refuse(eq([red, { op: "=" }, { ask: true }], { facts: values })), []);
  assert.deepEqual(refuse(eq([blue, { op: "=" }, { number: "3" }], { facts: values })), [
    "facts.values: no value for the blue circle of rows[0]",
  ]);
  const table = {
    cells: [
      [red, red],
      [red, red],
    ],
    right: ["10", "9"],
    below: ["?", "10"],
  };
  assert.deepEqual(refuse({ kind: "shapes", table, facts: values }), [
    "table.right[1]: the values make the row 10, not 9",
  ]);
});

test("the words say every shape, operator and total", () => {
  assert.equal(
    shapes.describe(eq([red, { op: "+" }, red, { op: "=" }, { number: "10" }])),
    "A red triangle plus a red triangle equals 10.",
  );
  assert.equal(
    shapes.describe(eq([{ tower: [blue, { ...red, size: "small" }] }])),
    "A tower of 2 shapes standing one on another, from the bottom up: a blue circle, a small red triangle.",
  );
  assert.match(
    shapes.describe({
      kind: "shapes",
      table: { cells: [[red, blue]], right: ["?"], below: ["5", "4"] },
    }),
    /Row 1: a red triangle, a blue circle; the total of the row is a question mark\. The totals of the columns, from left to right: 5, 4\./,
  );
});

test("every limit refuses with its path", () => {
  assert.deepEqual(refuse({ kind: "shapes" }), [
    "scene: must hold rows or a table, one of the two",
  ]);
  assert.deepEqual(refuse(eq(Array.from({ length: 11 }, () => red))), [
    "rows[0].items: must hold at most 10",
  ]);
  assert.deepEqual(
    refuse(eq([{ shape: "blob", color: "red" }]))[0]?.startsWith(
      "rows[0].items[0].shape: must be one of",
    ),
    true,
  );
  assert.deepEqual(refuse(eq([{ ...red, size: "huge" }])), [
    "rows[0].items[0].size: must be one of small, medium, large",
  ]);
  assert.deepEqual(refuse(eq([{ ...red, label: "123" }])), [
    "rows[0].items[0].label: at most 2 characters",
  ]);
  assert.deepEqual(refuse(eq([{ op: "÷" }])), [
    "rows[0].items[0].op: must be one of +, -, ×, =, <, >",
  ]);
  assert.deepEqual(refuse(eq([{ number: "123456" }])), [
    "rows[0].items[0].number: at most 5 characters",
  ]);
  assert.deepEqual(refuse(eq([{ tower: [red] }])), [
    "rows[0].items[0].tower: must hold at least 2",
  ]);
  assert.deepEqual(
    refuse(
      eq([
        {
          pile: [
            { ...red, at: [0, 0] },
            { ...blue, at: [0, 0] },
          ],
        },
      ]),
    ),
    [
      "rows[0].items[0].pile[1].at: two shapes of a pile lie in one place; one would hide the other",
    ],
  );
  assert.deepEqual(refuse(eq([{ pile: [{ ...red, at: [0, 0] }, blue] }])), [
    "rows[0].items[0].pile: give every shape its place, or none",
  ]);
  assert.deepEqual(
    refuse(eq([{ pile: [{ ...red, at: [4, 0] }, blue] }]))[0],
    "rows[0].items[0].pile[0].at[0]: must be from -3 to 3",
  );
  assert.deepEqual(refuse(eq(Array.from({ length: 10 }, () => ({ pile: [red, blue] })))), [
    "rows[0].items: too wide to draw; use fewer or smaller items",
  ]);
  assert.deepEqual(refuse({ kind: "shapes", table: { cells: [[red, red], [red]] } }), [
    "table.cells[1]: every row holds as many cells as the first, 2",
  ]);
  assert.deepEqual(refuse({ kind: "shapes", table: { cells: [[red, red]], below: ["3"] } }), [
    "table.below: must hold at least 2",
    "table.below: must hold a total for every column, 2",
  ]);
  assert.deepEqual(
    refuse(
      eq([red], {
        facts: {
          values: [
            { ...red, value: 1 },
            { ...red, value: 2 },
          ],
        },
      }),
    ),
    ["facts.values[1]: the red triangle has a value already"],
  );
});

const shapesRu: Obj[] = [
  {
    kind: "shapes",
    rows: [
      {
        label: "A",
        items: [
          { shape: "circle", color: "red", size: "small" },
          { op: "+" },
          { shape: "star", color: "blue", size: "medium", label: "1" },
          { op: "×" },
          { number: "2" },
          { op: "=" },
          { number: "?" },
        ],
      },
      {
        items: [
          { shape: "heart", color: "pink" },
          { op: "-" },
          { number: "3" },
          { op: "<" },
          { ask: true },
          { op: ">" },
          { number: "1" },
        ],
      },
      {
        items: [
          {
            tower: [
              { shape: "square", color: "green" },
              { shape: "triangle", color: "yellow", size: "small" },
            ],
          },
          {
            pile: [
              { shape: "circle", color: "red" },
              { shape: "moon", color: "yellow" },
            ],
          },
          { shape: "hexagon", color: "purple" },
        ],
      },
    ],
  },
  {
    kind: "shapes",
    rows: [
      {
        items: [
          { shape: "oval", color: "orange" },
          { shape: "diamond", color: "blue" },
        ],
      },
    ],
  },
  {
    kind: "shapes",
    table: {
      cells: [
        [
          { shape: "circle", color: "red" },
          { shape: "star", color: "blue", size: "small" },
        ],
        [
          { shape: "star", color: "blue" },
          { shape: "circle", color: "red" },
        ],
      ],
      right: ["7", "?"],
      below: ["7", "?"],
    },
  },
];

test("the words of shapes in Russian say every shape, operator, tower, pile and total", () => {
  const said = [
    "Ряд A: маленький красный круг плюс средняя синяя звезда с надписью 1 умножить на 2 равно знак вопроса. Ряд 2: розовое сердечко минус 3 меньше, чем знак вопроса больше, чем 1. Ряд 3: башня из 2 фигур, стоящих одна на другой, снизу вверх: зелёный квадрат, маленький жёлтый треугольник; стопка из 2 фигур, лежащих одна на другой, от нижней к верхней: красный круг, жёлтая луна; фиолетовый шестиугольник.",
    "Оранжевый овал, синий ромб.",
    "Таблица фигур: 2 ряда по 2. Ряд 1: красный круг, маленькая синяя звезда; сумма ряда — 7. Ряд 2: синяя звезда, красный круг; сумма ряда — знак вопроса. Суммы столбцов слева направо: 7, знак вопроса.",
  ];
  shapesRu.forEach((scene, i) => {
    assert.deepEqual(refuse(scene), [], `scene ${i + 1}`);
    assert.equal(shapes.describe(scene, new Tongue("ru")), said[i], `scene ${i + 1}`);
  });
});

test("every example of shapes has its words in Russian, and a row's label is drawn in the language", () => {
  // The signs < and > stand in the markup as &lt; and &gt;, which are no words.
  const words = (svg: string) => drawnWords(svg).join(" ").replace(/&\w+;/g, "");
  for (const [i, scene] of examples("shapes").entries()) {
    const ru = render(scene, noto, { lang: "ru" });
    assert.deepEqual(latin(ru.alt), [], `example ${i + 1}`);
    assert.deepEqual(latin(words(ru.svg)), [], `example ${i + 1}`);
  }
  const labelled = {
    kind: "shapes",
    rows: [{ label: "ab", items: [{ shape: "circle", color: "red" }] }],
  };
  assert.throws(() => render(labelled, noto, { lang: "ru" }), /"ab": no words in ru/);
  const ru = render(labelled, noto, { lang: "ru", texts: { ab: "аб" } });
  assert.deepEqual(drawnWords(ru.svg), ["аб"]);
  assert.equal(ru.alt, "Ряд аб: красный круг.");
});
