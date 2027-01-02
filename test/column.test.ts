import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { column } from "../src/kinds/column.ts";
import { Tongue } from "../src/lang.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { colors } from "../src/style.ts";

function checked(scene: Obj): string[] {
  const problems: string[] = [];
  column.check(scene, problems);
  return problems;
}

function drawn(scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(checked(scene), []);
  const pen = new Pen();
  const size = column.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

function parts(svg: string, name: string): number {
  return svg.split(`class="${name}"`).length - 1;
}

function count(svg: string, piece: string): number {
  return svg.split(piece).length - 1;
}

/** texts lists the texts of a size, in the order drawn, each with its x. */
function texts(svg: string, size: number): { x: number; words: string }[] {
  return [...svg.matchAll(/<text x="([^"]*)"[^>]*font-size="([^"]*)"[^>]*>([^<]*)<\/text>/g)]
    .filter((m) => Number(m[2]) === size)
    .map((m) => ({ x: Number(m[1]), words: m[3]! }));
}

test("the units stand in one column, and every row, sign and line is drawn", () => {
  const { svg, width } = drawn({
    kind: "column",
    operator: "+",
    operands: ["123", 45, "6"],
    result: "174",
    carries: "1.",
  });
  const digits = texts(svg, 30);
  assert.deepEqual(
    digits.map((d) => d.words),
    ["1", "2", "3", "4", "5", "6", "1", "7", "4"],
  );
  const x = (i: number) => digits[i]!.x;
  // units, tens and hundreds of each row, the units lined up on the right
  for (const [a, b] of [
    [2, 4],
    [4, 5],
    [5, 8],
    [1, 3],
    [3, 7],
    [0, 6],
  ])
    assert.equal(x(a!), x(b!));
  assert.equal(x(2) - x(1), 46);
  assert.equal(x(1) - x(0), 46);
  const carry = texts(svg, 17);
  assert.deepEqual(carry, [{ x: x(1), words: "1" }]);
  assert.equal(parts(svg, "sign"), 1);
  assert.equal(count(svg, 'stroke-width="3"'), 1);
  assert.ok(width <= 640);
});

test("boxes, stars, asks, letters and masks stand in for digits, one each", () => {
  const { svg } = drawn({
    kind: "column",
    operator: "+",
    operands: ["A_*", "B?C"],
    result: "D_*Z",
    masks: { A: "fruit.pear", B: { shape: "circle", color: "blue" }, C: { ball: "red" } },
  });
  assert.equal(parts(svg, "box"), 2);
  assert.equal(count(svg, `fill="${colors.yellow.fill}"`), 2);
  assert.equal(count(svg, 'stroke-dasharray="5 4"'), 1);
  assert.equal(count(svg, 'href="#e1f350"'), 1);
  assert.deepEqual(
    texts(svg, 30).map((t) => t.words),
    ["D", "Z"],
  );
});

test("a product shows its partials, each one column further left, under a line of their own", () => {
  const { svg, width } = drawn({
    kind: "column",
    operator: "×",
    operands: ["123", "45"],
    partials: ["615", "492"],
    result: "5535",
  });
  const digits = texts(svg, 30);
  assert.deepEqual(digits.map((d) => d.words).join(""), "123" + "45" + "615" + "492" + "5535");
  const units = digits[2]!.x;
  assert.equal(digits[7]!.x, units, "the first partial ends under the units");
  assert.equal(digits[10]!.x, units - 46, "the second ends one column further left");
  assert.equal(digits[14]!.x, units);
  assert.equal(parts(svg, "sign"), 2);
  assert.equal(count(svg, 'stroke-width="3"'), 2);
  assert.ok(width <= 640);
});

test("the widest rows still keep to the width", () => {
  for (const scene of [
    {
      operator: "+",
      operands: Array(4).fill("99999999"),
      result: "_________",
      carries: "33333333.",
    },
    {
      operator: "×",
      operands: ["*******", "**"],
      partials: ["********", "********"],
      result: "?????????",
    },
    { operator: "-", operands: ["_", "_"], result: "_" },
  ]) {
    const { width, height } = drawn({ kind: "column", ...scene });
    assert.ok(width <= 640 && height <= 640, `${width} × ${height}`);
  }
});

const base = { kind: "column", operator: "+", operands: ["1_", "_4"], result: "57" };
const cellWords =
  'a row holds digits, letters, "_" for an empty box, "*" for a star and "?" for the digit asked';

test("each limit refuses with its path and what to write instead", () => {
  const cases: [Obj, string[]][] = [
    [{ ...base, size: 2 }, ["scene.size: not a member of this kind"]],
    [{ ...base, operator: ":" }, ["operator: must be one of +, -, ×, ÷"]],
    [{ ...base, operands: "1_" }, ["operands: must be a list"]],
    [{ ...base, operands: ["1_"] }, ["operands: must hold at least 2"]],
    [{ ...base, operands: Array(5).fill(1) }, ["operands: must hold at most 4"]],
    [{ ...base, operator: "-", operands: [9, 1, 1, 1], result: 6 }, []],
    [
      {
        ...base,
        operator: "-",
        operands: [348, 89, 95],
        result: "_6_",
        facts: { operands: [348, 89, 95], result: 163 },
      },
      ["facts: 348 − 89 − 95 is 164, not 163"],
    ],
    [
      { ...base, operator: "÷", operands: [90, 3, 3], result: 10 },
      ["operands: a quotient has 2 numbers"],
    ],
    [{ ...base, operator: "×", operands: [9, 1, 1] }, ["operands: a product has 2 numbers"]],
    [
      { ...base, operands: [-5, 1] },
      ["operands[0]: must be a whole number from 0, or a text of cells"],
    ],
    [{ ...base, operands: [123456789, 1] }, ["operands[0]: at most 8 digits"]],
    [
      { ...base, operands: ["", 1] },
      [
        'operands[0]: must be a text of cells: digits, letters, "_" for an empty box, "*" for a star, "?" for the digit asked',
      ],
    ],
    [{ ...base, operands: ["1 2", 1] }, [`operands[0]: " " is not a cell; ${cellWords}`]],
    [{ ...base, operands: ["12345678_", 1] }, ["operands[0]: at most 8 cells"]],
    [{ ...base, result: "1234567890" }, ["result: at most 9 cells"]],
    [{ ...base, partials: ["1", "2"] }, ["partials: only a product or a division has partials"]],
    [
      { ...base, operator: "×", operands: ["12", "3"], result: "36", partials: ["36"] },
      ["partials: a product by a one-digit number has none; its result is its only line"],
    ],
    [
      { ...base, operator: "×", operands: ["12", "34"], result: "408", partials: ["48"] },
      ["partials: must be a list of 2 rows, one for each digit of operands[1]"],
    ],
    [
      { ...base, operator: "×", operands: ["12", "34"], result: "408", partials: ["48", "3.6"] },
      [`partials[1]: "." is not a cell; ${cellWords}`],
    ],
    [
      {
        ...base,
        operator: "×",
        operands: ["12345678", "1234"],
        result: "*********",
        partials: ["*", "*", "*", "*********"],
      },
      ["partials: shifted one column further left each, they take 12 columns; at most 9"],
    ],
    [{ ...base, masks: ["fruit.pear"] }, ["masks: must map letters to things"]],
    [
      { ...base, operands: ["A_", "_4"], masks: { AB: "fruit.pear" } },
      ["masks.AB: a mask is named by one letter of a row"],
    ],
    [
      { ...base, operands: ["A_", "_4"], masks: { Z: "fruit.pear" } },
      ["masks.Z: no row holds the letter Z"],
    ],
    [
      { ...base, operands: ["A_", "_4"], masks: { A: { card: "7" } } },
      ["masks.A: must be an object id, a ball or a shape"],
    ],
    [
      { ...base, operands: ["A_", "_4"], masks: { A: "fruit.durian" } },
      ['masks.A: "fruit.durian" is not an object of the list'],
    ],
    [
      { ...base, operands: ["A_", "B4"], masks: { A: "fruit.pear", B: "fruit.pear" } },
      ["masks.B: looks the same as masks.A; different letters need different things"],
    ],
    [{ ...base, operator: "-", carries: "1." }, ["carries: only a sum shows carries"]],
    [
      { ...base, carries: "1x." },
      ['carries: must be a text of carried digits 1 to 9, "." for none'],
    ],
    [{ ...base, carries: "1.." }, ["carries: at most 2 places, one for each column"]],
    [
      { ...base, carries: ".1" },
      ['carries: nothing is carried into the units column; end with "."'],
    ],
  ];
  for (const [scene, want] of cases) assert.deepEqual(checked(scene), want, JSON.stringify(scene));
});

test("the facts prove the shown digits, the letters, the arithmetic, the partials and the carries", () => {
  assert.deepEqual(checked({ ...base, facts: { operands: ["13", "44"], result: "57" } }), []);
  const letters = { ...base, operands: ["AB", "BA"], result: "___" };
  const cases: [Obj, string[]][] = [
    [{ ...base, facts: "13+44" }, ["facts: must hold operands and result, in digits"]],
    [
      { ...base, facts: { operands: ["13", "44"], result: "57", carries: "." } },
      ["facts.carries: not a member of this kind"],
    ],
    [
      { ...base, facts: { operands: ["13"], result: "57" } },
      ["facts.operands: must hold at least 2"],
    ],
    [
      { ...base, facts: { operands: ["130", "44"], result: "57" } },
      ["facts.operands[0]: must be the 2 digits of the row it fills"],
    ],
    [
      { ...base, facts: { operands: ["13", "4A"], result: "57" } },
      ["facts.operands[1]: must be the 2 digits of the row it fills"],
    ],
    [
      { ...base, operands: ["1_", "__"], facts: { operands: ["13", "04"], result: "17" } },
      ["facts.operands[1]: a number of two or more digits does not start with 0"],
    ],
    [
      { ...base, facts: { operands: ["13", "44"], partials: ["1"], result: "57" } },
      ["facts.partials: the scene shows no partials"],
    ],
    [
      { ...base, facts: { operands: ["13", "44"], result: "58" } },
      ["facts.result: has 8 in its 2nd cell, where the picture shows 7"],
    ],
    [
      { ...letters, facts: { operands: ["74", "57"], result: "131" } },
      ["facts.operands[1]: makes B 5, but facts.operands[0] makes it 4"],
    ],
    [
      { ...letters, facts: { operands: ["55", "55"], result: "110" } },
      ["facts: A and B are both 5; different letters stand for different digits"],
    ],
    [{ ...letters, facts: { operands: ["74", "47"], result: "121" } }, []],
    [
      { ...base, operands: ["1_", "_"], facts: { operands: ["13", "4"], result: "57" } },
      ["facts: 13 + 4 is 17, not 57"],
    ],
    [
      {
        ...base,
        operator: "-",
        operands: ["8_5", "26_"],
        result: "579",
        facts: { operands: ["845", "265"], result: "579" },
      },
      ["facts: 845 − 265 is 580, not 579"],
    ],
    [
      {
        kind: "column",
        operator: "×",
        operands: ["1*3", "2*"],
        partials: ["**9", "2*6"],
        result: "30*9",
        facts: { operands: ["133", "23"], partials: ["389", "266"], result: "3059" },
      },
      ["facts.partials[0]: 133 × 3 is 399, not 389"],
    ],
    [
      { ...base, carries: "1.", facts: { operands: ["13", "44"], result: "57" } },
      ["carries: the sum carries 0 into the tens, the picture shows 1"],
    ],
    [
      {
        ...base,
        operands: ["1_", "_7"],
        result: "_0",
        facts: { operands: ["13", "17"], result: "30" },
      },
      [],
    ],
    [
      {
        ...base,
        operands: ["1_", "_7"],
        result: "_0",
        carries: "..",
        facts: { operands: ["13", "17"], result: "30" },
      },
      ["carries: the sum carries 1 into the tens, the picture shows none"],
    ],
  ];
  for (const [scene, want] of cases) assert.deepEqual(checked(scene), want, JSON.stringify(scene));
});

const examples = JSON.parse(
  readFileSync(resolve(import.meta.dirname, "../examples/scenes/column.json"), "utf8"),
) as Obj[];

test("the words say every row cell by cell, the sign and the carries, and work out nothing", () => {
  assert.equal(
    column.describe(examples[1]!),
    "An addition in columns, the units lined up on the right: 2 numbers one under another with a plus sign at the left, a line, and the sum under it. The 1st number: an apple, 1. The 2nd number: 3, an apple. The sum: 7, 5.",
  );
  assert.equal(
    column.describe(examples[3]!),
    "A subtraction in columns, the units lined up on the right: 2 numbers one under another with a minus sign at the left, a line, and the difference under it. The number on top: 8, an empty box, 5. The number taken away: 2, 6, an empty box. The difference: 5, 7, 9.",
  );
  assert.match(
    column.describe(examples[4]!),
    /The sum: a question mark, 2, 5\. Small carried digits stand above the columns: 1 above the tens and 1 above the hundreds\.$/,
  );
  assert.match(
    column.describe(examples[9]!),
    /Under the line, the partial products, each one column further left, with a plus sign at the left: the 1st: a star, a star, 9; the 2nd: 2, a star, 6; then another line\. The product: 3, 0, a star, 9\.$/,
  );
  assert.match(
    column.describe(examples[10]!),
    /The 1st number: the letter S, the letter E, the letter N, the letter D\./,
  );
  assert.match(
    column.describe(examples[5]!),
    /The sum: a green triangle, a blue circle, a green triangle\./,
  );
  for (const [i, scene] of examples.entries()) {
    const { facts: _, ...shown } = scene;
    assert.equal(column.describe(scene), column.describe(shown), `example ${i + 1}`);
  }
});

test("every example passes, keeps to its width and draws the same bytes twice", () => {
  const grades = JSON.parse(
    readFileSync(resolve(import.meta.dirname, "../examples/grades/column.json"), "utf8"),
  ) as { grade: number; why: string }[];
  assert.equal(examples.length, 42);
  assert.equal(grades.length, examples.length);
  for (const [i, scene] of examples.entries()) {
    const a = drawn(scene);
    assert.ok(a.width <= 640, `example ${i + 1}: ${a.width} wide`);
    assert.equal(a.svg, drawn(structuredClone(scene)).svg, `example ${i + 1}`);
    assert.ok(column.describe(scene).length > 40, `example ${i + 1}`);
    const g = grades[i]!;
    assert.ok(Number.isInteger(g.grade) && g.grade >= 1 && g.grade <= 6, `example ${i + 1}`);
    assert.ok(g.why.split(" ").length <= 12, `example ${i + 1}: ${g.why}`);
  }
});

test("a difference of several numbers has a minus before each number taken away, and the words count them", () => {
  const scene = { kind: "column", operator: "-", operands: [348, 89, 95], result: "___" };
  const signs = (operands: number[]) =>
    [
      ...drawn({ ...scene, operands }).svg.matchAll(/class="sign" d="M[\d.]+ ([\d.]+)H[\d.]+"/g),
    ].map((m) => Number(m[1]));
  const [between] = signs([348, 89]);
  assert.deepEqual(signs([348, 89, 95]), [between, between! + 52]);
  assert.equal(
    column.describe(scene),
    "A subtraction in columns, the units lined up on the right: 3 numbers one under another with a minus sign at the left of each but the top one, a line, and the difference under it. The number on top: 3, 4, 8. The 1st number taken away: 8, 9. The 2nd number taken away: 9, 5. The difference: an empty box, an empty box, an empty box.",
  );
  assert.equal(
    column.describe(scene, new Tongue("ru")),
    "Вычитание в столбик, единицы под единицами: 3 числа одно под другим, слева перед каждым, кроме верхнего, знак минус, черта, под ней разность. Уменьшаемое: 3, 4, 8. Первое вычитаемое: 8, 9. Второе вычитаемое: 9, 5. Разность: пустое окошко, пустое окошко, пустое окошко.",
  );
});
