import assert from "node:assert/strict";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import { Tongue } from "../src/lang.ts";
import { isExpression, listNumbers, numbersIn, pointIn } from "../src/numbers.ts";
import { labelOf, textWidth } from "../src/pen.ts";
import { check, describe, render, SceneError } from "../src/render.ts";
import { colourOf, noun, numberRu, ofPlaceRu } from "../src/ru.ts";
import { fitSize, roomyWidth, wordOf } from "../src/things.ts";
import { drawnWords } from "./uses.ts";

test("a number is written with a true minus, and in Russian with a decimal comma", () => {
  const written: [number | string, string, string][] = [
    [1.5, "1.5", "1,5"],
    [-3, "−3", "−3"],
    ["-0.25", "−0.25", "−0,25"],
    ["12.5%", "12.5%", "12,5 %"],
    ["5 - 2b", "5 − 2b", "5 − 2b"],
    ["12 - 3ab", "12 − 3ab", "12 − 3ab"],
    ["(-2)", "(−2)", "(−2)"],
    ["-x", "−x", "−x"],
    ["-?", "−?", "−?"],
    ["- 120", "− 120", "− 120"],
    ["- x + 5", "− x + 5", "− x + 5"],
    ["5 - 2 kg", "5 − 2 kg", "5 − 2 kg"],
    ["5 - 2 кг", "5 − 2 кг", "5 − 2 кг"],
    ["AC - AB", "AC − AB", "AC − AB"],
    ["1.5, 2", "1.5, 2", "1,5; 2"],
    ["(-1.5, 2)", "(−1.5, 2)", "(−1,5; 2)"],
    ["2, -3", "2, −3", "2, −3"],
    ["1.5 kg", "1.5 kg", "1,5 kg"],
    ["2⁵", "2⁵", "2⁵"],
    ["-", "−", "−"],
    ["", "", ""],
  ];
  for (const [value, en, ru] of written) {
    assert.equal(numbersIn(value, "en"), en);
    assert.equal(numbersIn(value, "ru"), ru);
  }
});

test("a hyphen that joins stays a hyphen", () => {
  for (const words of [
    "A-3",
    "3-4",
    "x-ray",
    "10²-3",
    "Ann - home",
    "- home",
    "AB - home",
    "USA - UK",
    "-er",
  ])
    assert.equal(numbersIn(words, "en"), words);
});

test("numbers of a list are parted by semicolons where one has a decimal comma", () => {
  assert.equal(listNumbers(["0.5", "1", "1.5"], "en"), "0.5, 1 and 1.5");
  assert.equal(listNumbers(["0,5", "1", "1,5"], "ru"), "0,5; 1 и 1,5");
  assert.equal(listNumbers(["1", "2", "3"], "ru"), "1, 2 и 3");
  assert.equal(listNumbers(["1"], "ru"), "1");
  assert.equal(listNumbers([], "en"), "");
});

test("a weight is written with the numbers of the language in English too", () => {
  assert.equal(wordOf({ weight: "-2 kg" }), "weight of −2 kg");
  assert.equal(wordOf({ weight: "1.5 kg" }, 2, "ru"), "гири 1,5 кг");
});

test("the numbers of trees, circles, rings and sums are written by the language in both", () => {
  const scenes = [
    {
      kind: "branches",
      root: { label: "-4", children: [{ label: "-1.5", branch: "-2" }, { label: "3" }] },
    },
    { kind: "venn", sets: [{ label: "-4" }], box: "-3", regions: [{ in: [1], texts: ["-1.5"] }] },
    {
      kind: "round",
      count: 3,
      places: [
        { at: 1, label: "-1.5" },
        { at: 2, label: "-2" },
        { at: 3, label: "3" },
      ],
    },
    {
      kind: "shapes",
      rows: [{ items: [{ shape: "star", color: "red" }, { op: "=" }, { number: "-1.5" }] }],
    },
    {
      kind: "shapes",
      table: {
        cells: [
          [
            { shape: "star", color: "red" },
            { shape: "heart", color: "red" },
          ],
        ],
        right: ["-3"],
        below: ["-1.5", "2"],
      },
    },
  ];
  for (const scene of scenes)
    for (const lang of ["en", "ru"] as const) {
      const { svg, alt } = render(scene, noto, { lang });
      for (const words of [drawnWords(svg).join(" | "), alt]) {
        assert.ok(words.includes(lang === "en" ? "−1.5" : "−1,5"), `${scene.kind} ${words}`);
        assert.doesNotMatch(words, /-\d/, scene.kind);
      }
    }
  assert.match(said(scenes[4], "ru").words, /слева направо: −1,5; 2\.$/);
});

test("a place is written by its two numbers", () => {
  assert.equal(pointIn([0.5, -1], "en"), "(0.5, −1)");
  assert.equal(pointIn([0.5, -1], "ru"), "(0,5; −1)");
  assert.equal(pointIn([2, -1], "ru"), "(2, −1)");
});

test("an expression with a letter is told from a number, a measure and a word", () => {
  for (const text of [
    "x",
    "2b",
    "5 + 2b",
    "12 - 3ab",
    "x²",
    "-x",
    "2x · 3",
    "1.5a",
    "2 × n",
    "5 + 2m",
    "3t - 1",
  ])
    assert.ok(isExpression(text), text);
  for (const text of [
    "5",
    "2⁵",
    "ab",
    "5 m",
    "5m",
    "35p",
    "Ann",
    "red",
    "5 + ",
    "two b",
    "A",
    "2nd",
    "5ft",
    "9am",
    "5cm + 3cm",
  ])
    assert.ok(!isExpression(text), text);
});

test("a picture in Russian takes an expression as it stands and still refuses a word", () => {
  const ru = new Tongue("ru");
  assert.equal(ru.own("5 + 2b"), "5 + 2b");
  assert.equal(ru.own("12 - 3ab"), "12 − 3ab");
  assert.equal(ru.own("2.5 kg"), "2,5 кг");
  assert.equal(new Tongue("en").own("-2.5 kg"), "−2.5 kg");
  // A letter of an expression is no unit, and a date no decimal.
  assert.equal(ru.own("5 + 2m"), "5 + 2m");
  assert.equal(ru.own("3t - 1"), "3t − 1");
  assert.equal(ru.own("01.09"), "01.09");
  assert.equal(ru.own("12.5.27"), "12.5.27");
  for (const words of ["Shelf", "2nd", "9am"]) assert.throws(() => ru.own(words), SceneError);
});

test("a colour that is a label agrees in Russian with what it is said of", () => {
  const snake = noun("f", "змейка", "змейки", "змеек", "змейки");
  assert.equal(colourOf("red", snake, false), "красная");
  assert.equal(colourOf("Blue", snake, true), "Синие");
  assert.equal(colourOf("Ann", snake, false), undefined);
  const ru = new Tongue("ru", { red: "красный", long: "длинная" });
  assert.equal(ru.own("red"), "красный");
  assert.equal(ru.naming(snake).own("red"), "красная");
  assert.equal(ru.naming(snake, true).own("red"), "красные");
  assert.equal(ru.naming(snake).own("long"), "длинная");
  assert.equal(new Tongue("en").naming(snake).own("red"), "red");
  const phone = new Tongue("ru", {}, "phone").naming(snake);
  assert.ok(phone.phone && phone.narrow);
});

test("Russian says a number with its minus and a feminine place in its other cases", () => {
  assert.equal(numberRu(-1.5), "−1,5");
  assert.deepEqual([1, 2, 3, 6, 21].map(ofPlaceRu), [
    "первой",
    "второй",
    "третьей",
    "шестой",
    "21-й",
  ]);
});

test("a power the fonts have no glyph of is drawn as smaller raised digits", () => {
  assert.equal(labelOf("2⁴ < x²", 20), "2⁴ &lt; x²");
  const raised = labelOf("2⁵ + 1", 20);
  assert.match(
    raised,
    /^2<tspan dy="-7\.2" font-size="12\.8">5<\/tspan><tspan dy="7\.2"> \+ 1<\/tspan>$/,
  );
  // Every power of the label is drawn so, and none of the raised signs is left.
  const both = labelOf("x² · 10⁻ⁿ", 20);
  assert.equal(both.split("font-size").length - 1, 2);
  assert.match(both, />−n<\/tspan>$/);
  assert.match(labelOf("⁵", 10), /^<tspan dy="-3\.6" font-size="6\.4">5<\/tspan>$/);
  assert.ok(textWidth("2⁵", 20) < textWidth("25", 20));
});

test("words are written as large as their place lets them be", () => {
  assert.equal(fitSize("ab", 20, 500), 20);
  const size = fitSize("5 + 2b − 3c", 20, 60);
  assert.ok(size < 20);
  assert.ok(textWidth("5 + 2b − 3c", size) <= 60 + 1e-9);
  assert.equal(fitSize("", 20, 60), 20);
});

const said = (scene: unknown, lang: "en" | "ru") => {
  assert.deepEqual(check(scene), []);
  return { drawn: drawnWords(render(scene, noto, { lang }).svg), words: describe(scene, { lang }) };
};

test("a grid, a pyramid and a card write a number in the language of the picture", () => {
  const grid = {
    kind: "grid",
    cells: [
      ["-3", "1.5"],
      ["5 + 2b", "2⁵"],
    ],
    rowLabels: ["A", "2x + 1"],
    colLabels: ["-1", "a - b"],
  };
  const [en, ru] = [said(grid, "en"), said(grid, "ru")];
  for (const words of ["−3", "1.5", "5 + 2b", "2x + 1", "−1", "a − b"])
    assert.ok(en.drawn.includes(words), words);
  for (const words of ["−3", "1,5", "5 + 2b", "2x + 1"]) assert.ok(ru.drawn.includes(words), words);
  assert.match(en.words, /−3/);
  assert.match(ru.words, /1,5/);
  assert.doesNotMatch(`${en.words}${ru.words}`, /-\d/);

  const pyramid = { kind: "pyramid", rows: [["x"], ["5 + 2b", "12 - 3ab"], ["-1.5", null, 1]] };
  const tower = [said(pyramid, "en"), said(pyramid, "ru")];
  assert.ok(tower[0]!.drawn.includes("12 − 3ab") && tower[0]!.drawn.includes("−1.5"));
  assert.ok(tower[1]!.drawn.includes("−1,5"));
  assert.match(tower[1]!.words, /−1,5/);
  assert.doesNotMatch(tower[1]!.words, /«−1,5»/);

  const row = {
    kind: "groups",
    groups: [
      {
        items: [
          { thing: { card: "-1.5" }, count: 1 },
          { thing: { card: "0.25" }, count: 2 },
        ],
      },
    ],
  };
  assert.ok(said(row, "en").drawn.includes("−1.5"));
  assert.ok(said(row, "ru").drawn.includes("0,25"));
  assert.match(said(row, "ru").words, /−1,5/);
});

test("a long expression widens the bricks of a pyramid and shrinks into the cell of a grid", () => {
  const brick = (text: string) => {
    const { svg } = render({ kind: "pyramid", rows: [["1"], ["2", text]] }, noto);
    return Math.max(...[...svg.matchAll(/<rect [^>]*width="([\d.]+)"/g)].map((m) => Number(m[1])));
  };
  assert.ok(brick("12 - 3ab") >= brick("3"));
  const size = (text: string) => {
    const cells = [Array.from({ length: 10 }, (_, c) => (c === 0 ? text : ""))];
    const { svg } = render({ kind: "grid", cells }, noto);
    return Number(/<text [^>]*font-size="([\d.]+)"/.exec(svg)![1]);
  };
  assert.ok(size("12 - 3ab") < size("12"));
});

test("a log that lies has its own word in Russian", () => {
  const thing = (id: string) => ({
    kind: "groups",
    groups: [{ items: [{ thing: id, count: 1 }] }],
  });
  assert.match(describe(thing("nature.log"), { lang: "ru" }), /бревно/);
  assert.match(describe(thing("nature.wood"), { lang: "ru" }), /полено/);
  assert.equal(describe(thing("nature.log")), describe(thing("nature.wood")));
});

test("a list of decimals in Russian words has semicolons between them", () => {
  const ru = { lang: "ru" } as const;
  const grid = { kind: "grid", cells: [["1.5", "2"]], colLabels: ["0.5", "1"] };
  assert.match(describe(grid, ru), /слева направо: 0,5; 1\..*«1,5»; «2»/);
  const wall = { kind: "pyramid", rows: [["4"], ["1.5", "2.5"]] };
  assert.match(describe(wall, ru), /слева направо: 1,5; 2,5\./);
  assert.match(describe(wall), /left to right: 1\.5, 2\.5\./);
});

test("an expression of wide letters keeps within its cell by the wider guess", () => {
  for (const words of ["2m + 3m", "12 - 3w"])
    assert.ok(roomyWidth(words) * fitSize(words, 40, 60) <= 60 + 1e-9, words);
});
