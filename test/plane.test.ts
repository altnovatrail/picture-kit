import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import { render } from "../src/index.ts";
import { plane } from "../src/kinds/plane.ts";
import { Tongue } from "../src/lang.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";

function refuse(scene: Obj): string[] {
  const problems: string[] = [];
  plane.check(scene, problems);
  return problems;
}

function paint(scene: Obj): string {
  assert.deepEqual(refuse(scene), []);
  const pen = new Pen();
  const { width, height } = plane.draw(scene, pen);
  assert.ok(width > 0 && width <= 660 && height > 0, `size ${width} × ${height}`);
  return pen.markup();
}

/** drawn counts the elements of a class: shapes, arcs, right-angle marks, ticks. */
const drawn = (svg: string, what: string) => svg.split(`class="${what}"`).length - 1;
const texts = (svg: string) => (svg.match(/<text /g) ?? []).length;
const written = (svg: string, words: string) => svg.split(`>${words}</text>`).length - 1;
const one = (shape: Obj): Obj => ({ kind: "plane", shapes: [shape] });

const examples = JSON.parse(
  readFileSync(resolve(import.meta.dirname, "../examples/scenes/plane.json"), "utf8"),
) as Obj[];
const example = (k: number) => structuredClone(examples[k - 1]!);

/** The triangle of the angles' example: 50° at A, 70° at B, 60° at C. */
const triangle = (example(6).shapes as Obj[])[0]!;

/** A hexagon cut into six triangles round its centre O, each lettering O. */
function hexagon(angles?: Obj): Obj {
  const r = (v: number) => Math.round(v * 100) / 100;
  const at = (k: number) => [
    r(6 + 4 * Math.cos((k * Math.PI) / 3)),
    r(6 + 4 * Math.sin((k * Math.PI) / 3)),
  ];
  const shapes = Array.from({ length: 6 }, (_, k) => ({
    corners: [[6, 6], at(k), at(k + 1)],
    letters: ["O", `P${k}`, `P${(k + 1) % 6}`],
    ...(angles ? { angles: [angles, null, null] } : {}),
  }));
  return { kind: "plane", shapes };
}

test("every example scene passes the check and draws the same bytes twice", () => {
  assert.equal(examples.length, 16);
  for (const scene of examples) assert.equal(paint(scene), paint(structuredClone(scene)));
});

test("every shape and mark is drawn, and every label and letter once", () => {
  const right = paint(
    one({
      corners: [
        [0, 0],
        [0, 4],
        [3, 4],
      ],
      letters: ["A", "B", "C"],
      sides: [{ label: "4 cm" }, { label: "3 cm" }, { label: "?" }],
      angles: [null, { right: true }, null],
    }),
  );
  assert.equal(drawn(right, "shape"), 1);
  assert.equal(drawn(right, "right"), 1);
  assert.equal(drawn(right, "arc"), 0);
  assert.equal(drawn(right, "tick"), 0);
  assert.equal(texts(right), 6);
  for (const words of ["4 cm", "3 cm", "?", "A", "B", "C"]) assert.equal(written(right, words), 1);
  // The question mark stands in its dashed box.
  assert.equal(right.split("stroke-dasharray").length - 1, 1);

  const isosceles = paint(example(9));
  assert.equal(drawn(isosceles, "arc"), 5);
  assert.equal(drawn(isosceles, "tick"), 2);
  const house = paint(example(10));
  assert.equal(drawn(house, "tick"), 5);
  assert.equal(drawn(house, "right"), 2);
  assert.equal(drawn(house, "arc"), 2);
  const ticks = paint(
    one({
      corners: [
        [0, 0],
        [6, 0],
        [6, 3],
        [0, 3],
      ],
      sides: [{ ticks: 2 }, { ticks: 3 }, { ticks: 2 }, { ticks: 3 }],
    }),
  );
  assert.equal(drawn(ticks, "tick"), 10);
  // A side may carry its ticks and its length together, upright or slanting: the label stands
  // past the ticks.
  const labelled = paint(
    one({
      corners: [
        [0, 0],
        [6, 0],
        [3, 5],
      ],
      sides: [{ ticks: 2, label: "6 cm" }, { ticks: 1, label: "6 cm" }, { ticks: 1 }],
    }),
  );
  assert.equal(drawn(labelled, "tick"), 4);
  assert.equal(written(labelled, "6 cm"), 2);

  const cross = paint(example(11));
  assert.equal(drawn(cross, "shape"), 5);
  assert.equal(texts(cross), 1);
  assert.equal(written(cross, "P = 8 cm"), 1);
  // A corner that several shapes share carries its letter once.
  const fan = paint(hexagon());
  assert.equal(drawn(fan, "shape"), 6);
  assert.equal(written(fan, "O"), 1);
  assert.equal(texts(fan), 7);
});

test("the check keeps the drawing true to its marks", () => {
  const cases: [Obj, string][] = [
    [
      one({
        corners: [
          [0, 0],
          [4, 0],
          [1, 3],
        ],
        angles: [{ right: true }, null, null],
      }),
      "shapes[0].angles[0].right: the angle is drawn 71.57°, not a right angle",
    ],
    [
      one({
        corners: [
          [0, 0],
          [6, 0],
          [6, 3],
          [0, 3],
        ],
        sides: [{ ticks: 1 }, { ticks: 1 }, null, null],
      }),
      "shapes[0].sides[1].ticks: sides with 1 tick are equal, but this one is drawn 3 long and shapes[0].sides[0] 6",
    ],
    [
      one({
        corners: [
          [0, 0],
          [4, 0],
          [4, 4],
          [0, 4],
        ],
        sides: [{ ticks: 1, label: "4 cm" }, { ticks: 1, label: "5 cm" }, null, null],
      }),
      "shapes[0].sides[1].label: says 5 cm, but its ticks make it equal to shapes[0].sides[0], 4 cm",
    ],
    [
      one({
        corners: [
          [0, 0],
          [8, 0],
          [8, 3],
          [0, 3],
        ],
        sides: [{ label: "8 cm" }, null, { label: "7 cm" }, null],
      }),
      "shapes[0].sides: the sides going right add up to 8 cm and those going left to 7 cm; in a closed shape they are equal",
    ],
    [
      one({
        corners: [
          [0, 0],
          [5, 0],
          [5, 2],
          [7, 2],
          [7, 4],
          [0, 4],
        ],
        sides: [{ label: "6 cm" }, null, null, null, { label: "6 cm" }, null],
      }),
      "shapes[0].sides: the labelled sides going right add up to 6 cm already, as much as all the sides going left, 6 cm",
    ],
    [
      one({
        corners: [
          [0, 0],
          [8, 0],
          [8, 3],
          [0, 3],
        ],
        sides: [{ label: "8 cm" }, { label: "8 cm" }, null, null],
      }),
      "shapes[0].sides[0].label: says 8 cm and is drawn 8 long, but shapes[0].sides[1] says 8 cm and is drawn 3; draw the sides closer to the scale of their labels",
    ],
    [
      one({
        corners: [
          [0, 0],
          [8, 0],
          [8, 3],
          [0, 3],
        ],
        sides: [{ label: "8 cm" }, { label: "3" }, null, null],
      }),
      "shapes[0].sides[1].label: says 3 with no unit, but shapes[0].sides[0] says 8 cm; give every length its unit, or none",
    ],
    [
      one({ ...triangle, angles: [{ label: "50°" }, { label: "70°" }, { label: "70°" }] }),
      "shapes[0].angles: they add up to 190°, but the angles of a shape with 3 corners add up to 180°",
    ],
    [
      one({
        corners: [
          [3, 0],
          [5, 10],
          [1, 10],
        ],
        angles: [null, { label: "95°" }, { label: "95°" }],
      }),
      "shapes[0].angles: the marked ones add up to 190° already, and all 3 angles add up to 180°",
    ],
    [
      one({ ...triangle, angles: [{ label: "?" }, { label: "70°" }, { label: "100°" }] }),
      "shapes[0].angles[2].label: says 100°, but the angle is drawn 60°; draw it closer to its size",
    ],
    [
      one({
        corners: [
          [0, 0],
          [6, 0],
          [2, 3],
        ],
        angles: [{ arcs: 2 }, { arcs: 2 }, null],
      }),
      "shapes[0].angles[1].arcs: angles with 2 arcs are equal, but this one is drawn 36.87° and shapes[0].angles[0] 56.31°",
    ],
    [
      one({
        corners: [
          [0, 0],
          [3, 0],
          [3, 4],
          [7, 4],
          [7, 7],
          [0, 7],
        ],
        angles: [null, null, { arcs: 1 }, null, null, null],
      }),
      "shapes[0].angles[2]: the angle there is 270°, not less than a straight angle; mark only angles under 180°",
    ],
    [
      one({
        corners: [
          [0, 0],
          [3, 0],
          [6, 0],
          [6, 3],
          [0, 3],
        ],
        angles: [null, { label: "?" }, null, null, null],
      }),
      "shapes[0].angles[1]: the angle there is 180°, not less than a straight angle; mark only angles under 180°",
    ],
    [
      {
        kind: "plane",
        shapes: [
          {
            corners: [
              [0, 0],
              [4, 0],
              [4, 4],
              [0, 4],
            ],
          },
          {
            corners: [
              [2, 2],
              [6, 2],
              [6, 6],
              [2, 6],
            ],
          },
        ],
      },
      "shapes[1]: overlaps shapes[0]; shapes of a figure may touch along their sides, not cover each other",
    ],
    [
      {
        kind: "plane",
        shapes: [
          {
            corners: [
              [0, 0],
              [6, 0],
              [6, 6],
              [0, 6],
            ],
          },
          {
            corners: [
              [2, 2],
              [4, 2],
              [4, 4],
              [2, 4],
            ],
          },
        ],
      },
      "shapes[1]: overlaps shapes[0]; shapes of a figure may touch along their sides, not cover each other",
    ],
    [
      one({
        corners: [
          [0, 0],
          [4, 4],
          [4, 0],
          [0, 4],
        ],
      }),
      "shapes[0].corners: the side from corners[0] and the side from corners[2] cross or touch; list the corners in order round the shape",
    ],
    [
      one({
        corners: [
          [0, 0],
          [0.2, 0],
          [0, 3],
        ],
      }),
      "shapes[0].corners[1]: the side from corners[0] is too short to draw; make it at least 0.5 long",
    ],
    [
      one({
        corners: [
          [0, 0],
          [10, 0],
          [5, 0.02],
        ],
      }),
      "shapes[0].corners: the shape is too thin to draw",
    ],
  ];
  for (const [scene, problem] of cases) assert.deepEqual(refuse(scene), [problem]);
  // Lengths with no unit at all are compared as they are.
  assert.deepEqual(
    refuse(
      one({
        corners: [
          [0, 0],
          [8, 0],
          [8, 3],
          [0, 3],
        ],
        sides: [{ label: "8" }, { label: "3" }, null, null],
      }),
    ),
    [],
  );
});

test("a corner that two shapes share has one letter, and a letter one corner", () => {
  const square = {
    corners: [
      [0, 0],
      [4, 0],
      [4, 4],
      [0, 4],
    ],
    letters: ["A", "B", "C", "D"],
  };
  const next = (letters: string[]): Obj => ({
    kind: "plane",
    shapes: [
      square,
      {
        corners: [
          [4, 0],
          [8, 0],
          [8, 4],
          [4, 4],
        ],
        letters,
      },
    ],
  });
  const svg = paint(next(["B", "E", "F", "C"]));
  for (const letter of ["A", "B", "C", "D", "E", "F"]) assert.equal(written(svg, letter), 1);
  assert.deepEqual(refuse(next(["E", "F", "G", "C"])), [
    "shapes[1].letters[0]: the corner is lettered B already",
  ]);
  assert.deepEqual(refuse(next(["B", "E", "A", "C"])), [
    "shapes[1].letters[2]: A names another corner already",
  ]);
});

test("a label, a mark or a letter with no room is refused", () => {
  assert.deepEqual(
    refuse({
      kind: "plane",
      shapes: [
        {
          corners: [
            [0, 0],
            [1, 0],
            [1, 4],
            [0, 4],
          ],
          sides: [null, { label: "12 cm" }, null, null],
        },
        {
          corners: [
            [1, 0],
            [2, 0],
            [2, 4],
            [1, 4],
          ],
        },
      ],
    }),
    [
      'shapes[0].sides[1].label: no room for "12 cm" beside its side; make the side longer or move what crowds it',
    ],
  );
  assert.deepEqual(
    refuse(
      one({
        corners: [
          [0, 0],
          [10, 0],
          [10, 1.5],
        ],
        angles: [{ label: "?" }, null, null],
      }),
    ),
    ['shapes[0].angles[0].label: no room for "?" inside its angle; make the sides near it longer'],
  );
  assert.deepEqual(
    refuse(
      one({
        corners: [
          [0, 0],
          [2, 0],
          [0, 2],
        ],
        label: "P = 100 cm",
      }),
    ),
    [
      'shapes[0].label: no room for "P = 100 cm" inside the shape; make it shorter or the shape larger',
    ],
  );
  // Three arcs in every angle round O leave its letter no place.
  assert.deepEqual(refuse(hexagon({ arcs: 3 })), [
    "shapes[0].letters[0]: no room for the letter O beside its corner; move the marks near it",
  ]);
});

test("the words give every shape, side and mark, and never the answer", () => {
  const words = (k: number) => plane.describe(example(k));
  const rectangle = words(1);
  assert.match(rectangle, /^A yellow rectangle\. /);
  assert.match(rectangle, /top side is labelled 8 cm; its right side is labelled 3 cm/);
  assert.match(rectangle, /the other sides carry no marks/);
  assert.doesNotMatch(rectangle, /corner|22/);

  const sides = words(2);
  assert.match(sides, /numbered from 1, going round the shape/);
  for (const label of ["6 cm", "5 cm", "4 cm"]) assert.ok(sides.includes(`labelled ${label}`));
  assert.doesNotMatch(sides, /15/);

  const stairs = words(3);
  assert.match(stairs, /6 pointing outwards and 2 pointing inwards/);
  assert.equal(stairs.split("unlabelled").length - 1, 6);
  assert.doesNotMatch(stairs, /24/);

  const joined = words(4);
  assert.match(joined, /blue square/);
  assert.match(joined, /pink square/);
  assert.match(joined, /Shape 2 lies against part of shape 1's right side\./);
  assert.doesNotMatch(joined, /numbered|20/);

  const isosceles = words(5);
  assert.match(isosceles, /labelled with a question mark and marked with one tick/);
  assert.match(isosceles, /Written inside it: "P = 20 cm"\./);
  assert.match(isosceles, /Sides with the same number of ticks are equal\./);
  assert.doesNotMatch(isosceles, /\b7\b/);

  const angles = words(6);
  assert.match(angles, /at A one arc, labelled 50°; at B one arc, labelled 70°; at C one arc/);
  assert.doesNotMatch(angles, /60|numbered/);

  const parts = words(7);
  assert.match(parts, /A figure made of 3 shapes/);
  assert.match(parts, /Shape 2 lies against shape 1's right side\./);
  assert.match(parts, /Shape 3 lies against shape 2's bottom side\./);
  assert.doesNotMatch(parts, /18/);

  const missing = words(8);
  assert.match(missing, /at corner 1 a right-angle mark/);
  assert.doesNotMatch(missing, /28/);

  const base = words(9);
  assert.match(base, /at B two arcs, labelled with a question mark; at C two arcs/);
  assert.match(base, /Angles with the same number of arcs, two or more, are equal\./);
  assert.doesNotMatch(base, /70/);

  assert.doesNotMatch(words(10), /150/);
  const plus = words(11);
  assert.equal(plus.split(" square.").length - 1, 5);
  assert.doesNotMatch(plus, /24|2 cm/);

  // A shape drawn square whose labels say two lengths is a rectangle.
  const drawnSquare = plane.describe(
    one({
      corners: [
        [0, 0],
        [4, 0],
        [4, 4],
        [0, 4],
      ],
      sides: [{ label: "4 cm" }, { label: "5 cm" }, null, null],
    }),
  );
  assert.match(drawnSquare, /^A white rectangle\./);

  for (const scene of examples) {
    const text = plane.describe(scene);
    assert.doesNotMatch(text, /perimeter|area/i);
    assert.ok(text.length < 1500, text);
  }
});

test("every limit refuses with its path", () => {
  const triangle3 = [
    [0, 0],
    [4, 0],
    [0, 3],
  ];
  const cases: [Obj, string[]][] = [
    [
      { kind: "plane", shapes: [], extra: 1 },
      ["scene.extra: not a member of this kind", "shapes: must hold at least 1"],
    ],
    [
      {
        kind: "plane",
        shapes: Array.from({ length: 7 }, (_, k) => ({
          corners: [
            [k * 4, 0],
            [k * 4 + 4, 0],
            [k * 4, 3],
          ],
        })),
      },
      ["shapes: must hold at most 6"],
    ],
    [{ kind: "plane", shapes: "x" }, ["shapes: must be a list"]],
    [
      { kind: "plane", shapes: [5] },
      ['shapes[0]: must be a shape, as {"corners": [[0, 0], [4, 0], [0, 3]]}'],
    ],
    [
      {
        kind: "plane",
        shapes: [
          {
            corners: [
              [0, 0],
              [4, 0],
            ],
          },
          { corners: Array.from({ length: 13 }, (_, k) => [k, k % 2]) },
          { corners: [[41, 0], [1.234, 0], "x", [0, -1]] },
        ],
      },
      [
        "shapes[0].corners: must hold at least 3",
        "shapes[1].corners: must hold at most 12",
        "shapes[2].corners[0][0]: must be from 0 to 40",
        "shapes[2].corners[1][0]: at most 2 decimal places",
        "shapes[2].corners[2]: must be [x, y], two numbers",
        "shapes[2].corners[3][1]: must be from 0 to 40",
      ],
    ],
    [
      one({
        corners: triangle3,
        color: "violet",
        extra: 1,
        sides: [{ label: "123456789" }, { ticks: 4 }, { size: 1 }],
        angles: [{ right: false }, { right: true, arcs: 2 }, {}],
        label: "12345678901",
      }),
      [
        "shapes[0].extra: not a member of this kind",
        "shapes[0].color: must be a colour: red, orange, yellow, green, blue, purple, pink, brown, gray, white, black",
        "shapes[0].sides[0].label: at most 8 characters",
        "shapes[0].sides[1].ticks: must be from 1 to 3",
        "shapes[0].sides[2].size: not a member of this kind",
        "shapes[0].sides[2]: give a label, ticks or both; null for a side with no marks",
        "shapes[0].angles[0].right: must be true",
        "shapes[0].angles[1]: a right angle has its square mark, not arcs",
        "shapes[0].angles[2]: give right, arcs or a label; null for a corner with no marks",
        "shapes[0].label: at most 10 characters",
      ],
    ],
    [
      one({
        corners: triangle3,
        sides: [null, null],
        angles: [5, null, { arcs: 0, label: "123456", x: 1 }],
        letters: ["a", "AB", "C1", "D"],
      }),
      [
        "shapes[0].sides: must hold one entry for each side, 3: null for one with no marks",
        "shapes[0].angles[0]: must be null or the marks of the corner",
        "shapes[0].angles[2].x: not a member of this kind",
        "shapes[0].angles[2].arcs: must be from 1 to 3",
        "shapes[0].angles[2].label: at most 5 characters",
        "shapes[0].letters: must hold one letter for each corner, 3",
        "shapes[0].letters[0]: must be a capital letter, maybe with one digit after it",
        "shapes[0].letters[1]: must be a capital letter, maybe with one digit after it",
      ],
    ],
    [
      one({ corners: triangle3, sides: "x", angles: [null, null, null, null], letters: "ABC" }),
      [
        "shapes[0].sides: must be a list",
        "shapes[0].angles: must hold one entry for each corner, 3: null for one with no marks",
        "shapes[0].letters: must be a list",
      ],
    ],
    [
      one({
        corners: triangle3,
        sides: [{ label: "" }, null, null],
        angles: [{ arcs: 1.5 }, null, null],
      }),
      [
        "shapes[0].sides[0].label: must be a text",
        "shapes[0].angles[0].arcs: must be a whole number",
      ],
    ],
  ];
  for (const [scene, problems] of cases) assert.deepEqual(refuse(scene), problems);
});

const ru = new Tongue("ru");

test("the words in Russian say what the English ones do", () => {
  const words = (k: number) => plane.describe(example(k), ru);
  assert.equal(
    words(1),
    "Жёлтый прямоугольник. Верхняя сторона подписана 8 см; правая сторона подписана 3 см; на остальных сторонах пометок нет.",
  );
  assert.equal(
    words(2),
    "Вершины на рисунке не подписаны буквами; здесь они пронумерованы с 1 по порядку обхода. Зелёный треугольник. Обход от вершины 1 внизу слева: к вершине 2 — вправо, сторона подписана 6 см; к вершине 3 — вверх и влево, сторона подписана 5 см; обратно к вершине 1 — вниз и влево, сторона подписана 4 см.",
  );
  assert.equal(
    words(4),
    "Фигура из 2 частей, которые прилегают друг к другу сторонами. Часть 1, слева, — синий квадрат. Верхняя сторона подписана 4 см; на остальных сторонах пометок нет. Часть 2, внизу справа, — розовый квадрат. Верхняя сторона подписана 2 см; на остальных сторонах пометок нет. Часть 2 прилегает к правой стороне части 1, но не по всей её длине.",
  );
  assert.equal(
    words(5),
    "Вершины на рисунке не подписаны буквами; здесь они пронумерованы с 1 по порядку обхода. Белый треугольник. Обход от вершины 1 внизу слева: к вершине 2 — вправо, сторона подписана 6 см; к вершине 3 — вверх и влево, сторона отмечена одной чёрточкой; обратно к вершине 1 — вниз и влево, сторона подписана знаком вопроса и отмечена одной чёрточкой. Внутри написано: «P = 20 см». Стороны с одинаковым числом чёрточек равны.",
  );
  assert.equal(
    words(6),
    "Жёлтый треугольник. Обход от A внизу слева: к B — вправо; к C — вверх и влево; обратно к A — вниз и влево. На его сторонах пометок нет. Отмечены углы: угол A — одна дуга и подпись 50°; угол B — одна дуга и подпись 70°; угол C — одна дуга и знак вопроса.",
  );
  const stairs = words(3);
  assert.match(
    stairs,
    /^Вершины на рисунке не подписаны буквами; [^.]+. Оранжевый восьмиугольник; все его стороны идут строго по горизонтали или по вертикали, поэтому все его углы прямые: 6 углов смотрят наружу, 2 угла — внутрь. /,
  );
  assert.equal(stairs.split("сторона без пометок").length - 1, 6);
  assert.match(
    words(8),
    /угол при вершине 1 — знак прямого угла; угол при вершине 5 — знак прямого угла./,
  );
  assert.match(
    words(9),
    /угол B — две дуги и знак вопроса; угол C — две дуги. Стороны с одинаковым числом чёрточек равны. Углы с одинаковым числом дуг, если их две или больше, равны.$/,
  );
  assert.match(words(10), /^[^.]+. Жёлтый пятиугольник. /);
  assert.match(words(7), /Часть 3, внизу, — белый прямоугольник. Правая сторона подписана 2 см;/);
  assert.match(
    words(11),
    /Часть 3, в середине, — жёлтый квадрат. На его сторонах пометок нет. Внутри написано: «P = 8 см»./,
  );

  const lettered: Obj = one({
    corners: [
      [0, 0],
      [6, 0],
      [6, 4],
      [0, 4],
    ],
    letters: ["A", "B", "C", "D"],
    color: "purple",
    sides: [{ ticks: 2 }, { label: "4 dm" }, { ticks: 2 }, { label: "?" }],
    angles: [{ right: true }, null, { right: true, label: "90°" }, null],
  });
  assert.deepEqual(refuse(lettered), []);
  assert.match(plane.describe(lettered), /^A purple rectangle\. Its corners: A at the top left, /);
  assert.equal(
    plane.describe(lettered, ru),
    "Фиолетовый прямоугольник. Вершины: A вверху слева, B вверху справа, C внизу справа и D внизу слева. Верхняя сторона отмечена двумя чёрточками; правая сторона подписана 4 дм; нижняя сторона отмечена двумя чёрточками; левая сторона подписана знаком вопроса. Отмечены углы: угол A — знак прямого угла; угол C — знак прямого угла и подпись 90°. Стороны с одинаковым числом чёрточек равны.",
  );

  const arcs = one({
    corners: [
      [0, 0],
      [4, 0],
      [5, 3],
      [1, 3],
    ],
    angles: [{ arcs: 3 }, null, { arcs: 3, label: "?" }, null],
  });
  assert.deepEqual(refuse(arcs), []);
  assert.match(
    plane.describe(arcs, ru),
    /Белый четырёхугольник. .* Отмечены углы: угол при вершине 1 — три дуги; угол при вершине 3 — три дуги и знак вопроса./,
  );

  // Two triangles that share a slanting side, their corners numbered.
  const halves: Obj = {
    kind: "plane",
    shapes: [
      {
        corners: [
          [0, 0],
          [4, 0],
          [0, 4],
        ],
        color: "blue",
      },
      {
        corners: [
          [4, 0],
          [4, 4],
          [0, 4],
        ],
        label: "?",
      },
    ],
  };
  assert.deepEqual(refuse(halves), []);
  assert.match(
    plane.describe(halves),
    /Corners that carry no letter .* Written inside it: a question mark. Shape 2 lies against shape 1's side from corner 2 to corner 3.$/,
  );
  assert.match(
    plane.describe(halves, ru),
    /^Фигура из 2 частей, [^.]+. Вершины, у которых на рисунке нет буквы, здесь пронумерованы с 1 по порядку обхода каждой части. Часть 1, вверху слева, — синий треугольник. .* Внутри — знак вопроса. Часть 2 прилегает к стороне от вершины 2 до вершины 3 части 1.$/,
  );

  for (const scene of examples) assert.doesNotMatch(plane.describe(scene, ru), /[a-z]{2}/);
});

test("a picture in Russian writes its units in Russian", () => {
  const svg = render(example(1), noto, { lang: "ru" }).svg;
  assert.equal(written(svg, "8 см"), 1);
  assert.equal(written(svg, "3 см"), 1);
  assert.doesNotMatch(svg, /cm</);
  for (const scene of examples)
    assert.doesNotMatch(render(scene, noto, { lang: "ru" }).svg, /\d cm</);

  // "8 мм" is wider than "8 mm" and finds no room in so narrow a shape: it stands where "8 mm" does.
  const narrow = one({
    corners: [
      [0, 0],
      [1.1, 0],
      [1.1, 3],
      [0, 3],
    ],
    label: "8 mm",
  });
  assert.deepEqual(refuse(narrow), []);
  const pen = new Pen(new Set(), ru);
  plane.draw(narrow, pen);
  const en = paint(narrow);
  const ruSvg = pen.markup();
  assert.equal(written(ruSvg, "8 мм"), 1);
  assert.equal(ruSvg.replace(">8 мм<", ">8 mm<"), en);

  // A text with words of its own needs them given in Russian.
  const garden = one({
    corners: [
      [0, 0],
      [6, 0],
      [6, 4],
      [0, 4],
    ],
    label: "bed",
  });
  assert.throws(() => render(garden, noto, { lang: "ru" }), /"bed": no words in ru/);
  assert.equal(
    written(render(garden, noto, { lang: "ru", texts: { bed: "грядка" } }).svg, "грядка"),
    1,
  );
});
