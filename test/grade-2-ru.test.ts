import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import { describe, render } from "../src/render.ts";
import { drawnWords, examples, latin } from "./uses.ts";

const grades = (kind: string): { grade: number }[] =>
  JSON.parse(readFileSync(resolve(import.meta.dirname, `../examples/grades/${kind}.json`), "utf8"));
const ru = { lang: "ru" } as const;
// A scene's own words are the module's to translate, as these.
const texts = { Tim: "Тим", Kate: "Кейт", before: "до", after: "после", half: "половина" };

const numbers = [
  "balance",
  "bits",
  "column",
  "codes",
  "groups",
  "fraction",
  "containers",
  "shapes",
  "pyramid",
  "magic",
  "target",
  "machine",
  "states",
  "coins",
];

test("every grade-2 scene of the numbers draws and says itself in Russian, no English left", () => {
  for (const kind of numbers) {
    const levels = grades(kind);
    for (const [i, scene] of examples(kind).entries()) {
      if (levels[i]?.grade !== 2) continue;
      const drawn = render(scene, noto, { lang: "ru", texts });
      // A pyramid's key names its bricks a and b.
      const letters = kind === "pyramid" ? ["a", "b"] : [];
      assert.deepEqual(latin(drawn.alt), [], `${kind} ${i}`);
      assert.deepEqual(latin(drawnWords(drawn.svg).join(" "), letters), [], `${kind} ${i}`);
    }
  }
});

test("every example of bits, column, fraction and containers has its words in Russian", () => {
  for (const kind of ["bits", "column", "fraction", "containers"]) {
    for (const [i, scene] of examples(kind).entries()) {
      const drawn = render(scene, noto, { lang: "ru", texts });
      assert.deepEqual(latin(drawn.alt), [], `${kind} ${i}`);
      assert.deepEqual(
        drawnWords(drawn.svg).filter((w) => /[a-z]/.test(w)),
        [],
        `${kind} ${i}`,
      );
    }
  }
});

test("a column says its rows in Russian: digits, boxes, stars, letters and things", () => {
  const column = examples("column");
  assert.equal(
    describe(column[3], ru),
    "Вычитание в столбик, единицы под единицами: 2 числа одно под другим, слева знак минус, черта, под ней разность. Уменьшаемое: 8, пустое окошко, 5. Вычитаемое: 2, 6, пустое окошко. Разность: 5, 7, 9.",
  );
  assert.match(describe(column[4], ru), /цифры переноса: 1 над десятками и 1 над сотнями\.$/);
  assert.match(describe(column[5], ru), /Первое число: красная звезда, красная звезда\./);
  assert.match(
    describe(column[9], ru),
    /неполные произведения.*первое: .*; под ними ещё одна черта\./,
  );
  assert.match(
    describe(column[15], ru),
    /^Умножение .* Произведение: буква A, буква A, буква A\.$/,
  );
  assert.match(describe(column[28], ru), /Сумма: знак вопроса, 3\.$/);
});

test("vessels say their units, levels and pours in Russian, a cup counted as Russian counts it", () => {
  const vessels = examples("containers");
  assert.equal(
    describe(vessels[27], ru),
    "2 сосуда в ряд: сосуд 1 — кувшин вместимостью 12 чашек; сосуд 2 — стакан вместимостью 2 чашки; на каждом сосуде деления, шаг делений — 2 чашки, каждое пятое деление длиннее. Жидкость синяя. Сейчас сосуд 1 полон: 12 чашек, и сосуд 2 пуст.",
  );
  assert.match(describe(vessels[4], ru), /стрелка из сосуда A в сосуд B с подписью 2 л/);
  assert.match(describe(vessels[3], ru), /со знаком вопроса/);
  assert.match(describe(vessels[6], ru), /Ряд 1: стрелка из крана в сосуд B; после этого/);
  assert.match(describe(vessels[16], { lang: "ru", texts }), /с подписью половина/);
  const one = {
    kind: "containers",
    unit: "mugs",
    vessels: [{ type: "bottle", capacity: 4, color: "green", label: "M", ask: true }],
    steps: [{ levels: [4] }, { levels: [0], pours: [{ from: 1, to: "out" }] }],
  };
  const mugs = { "? mugs": "? кружек" };
  assert.equal(
    describe(one, { lang: "ru", texts: mugs }),
    "Зелёная бутылка, вместо вместимости знак вопроса, подпись M. Жидкость синяя. В начале сосуд M полон. Шаг 1: стрелка из сосуда M в раковину; после этого сосуд M пуст.",
  );
  const marked = {
    kind: "containers",
    marks: 2,
    amounts: true,
    vessels: [{ type: "tank", capacity: 8 }],
    steps: [{ levels: ["?"] }],
  };
  assert.equal(
    describe(marked, ru),
    "Бак вместимостью 8; на сосуде деления, шаг делений — 2 единицы, и на сосуде написано, сколько в нём. Жидкость синяя. Сейчас у сосуда вместо уровня знак вопроса.",
  );
  assert.match(render(one, noto, { lang: "ru", texts: mugs }).svg, />M: \? кружек</);
});

test("shares say their cuts and colours in Russian, agreeing with the figure and its parts", () => {
  const shares = examples("fraction");
  assert.match(
    describe(shares[0], ru),
    /^3 рисунка в ряд, слева направо\. Рисунок A: круг, разрезанный от центра на 2 равных сектора/,
  );
  assert.match(describe(shares[6], ru), /^4 рисунка один под другим, сверху вниз\./);
  assert.match(describe(shares[9], ru), /на 3 сектора, размеры которых относятся как 3 : 1 : 2/);
  assert.match(describe(shares[4], ru), /ширины которых относятся как 1 : 2 : 1/);
  assert.match(describe(shares[3], ru), /горизонтальными линиями на 3 равные полосы; сверху вниз/);
  assert.match(describe(shares[5], ru), /сеткой на 2 × 5 равных частей/);
  assert.equal(
    describe({ kind: "fraction", figures: [{ shape: "bar", color: "red", label: "Q" }] }, ru),
    "Полоска, вся красная, подпись Q.",
  );
  assert.equal(
    describe({ kind: "fraction", figures: [{ shape: "circle", color: "blue" }] }, ru),
    "Круг, весь синий.",
  );
});

test("bits say their cards, lamps, rods and weights in Russian", () => {
  const bits = examples("bits");
  assert.equal(
    describe(bits[27], ru),
    "3 карточки в ряд, слева направо со значениями 1, 0 и 7. Все карточки лежат лицом вверх.",
  );
  assert.match(
    describe(bits[13], ru),
    /Лампочка со значением 64 горит, лампочка со значением 32 не горит/,
  );
  assert.match(describe(bits[1], ru), /На каждой лампочке знак вопроса\. После них знак «= 11»/);
  assert.match(describe(bits[29], ru), /показывает знак вопроса и спица со значением 1: 7 бусин\./);
  assert.match(describe(bits[12], ru), /Ни на одной спице ещё нет бусин\.$/);
  assert.match(describe(bits[17], ru), /помещается до 4 бусин\./);
  assert.match(
    describe(bits[20], ru),
    /Карточка A показывает знак вопроса, карточка B лежит лицом вверх/,
  );
  assert.match(describe(bits[16], ru), /Ни одна лампочка не горит\.$/);
  assert.match(
    describe(bits[15], ru),
    /в килограммах: на левой чаше арбуз с ярлычком «22 кг»; на правой чаше пусто/,
  );
  assert.match(
    describe(bits[22], ru),
    /и гири весом 1 г и 3 г; на правой чаше гиря весом 27 г.*Чаши в равновесии\.$/,
  );
  const named = {
    kind: "bits",
    look: "weights",
    places: [
      { value: 2, label: "P", pan: "right" },
      { value: 5, label: "R", pan: "off" },
    ],
  };
  assert.match(
    describe(named, ru),
    /на левой чаше пусто; на правой чаше гиря P весом 2 г; рядом с весами гиря R весом 5 г\. Правая чаша ниже\.$/,
  );
  assert.match(render(named, noto, ru).svg, />P<\/text>/);
  const rods = {
    kind: "bits",
    look: "rods",
    places: [
      { value: 10, label: "T", beads: "?" },
      { value: 1, label: "U", beads: "?" },
    ],
    total: 23,
  };
  assert.match(
    describe(rods, ru),
    /^Счёты: 2 спицы слева направо: T — значение 10; U — значение 1,/,
  );
  assert.match(describe(rods, ru), /На каждой спице знак вопроса\./);
  assert.match(render(bits[22], noto, ru).svg, />\? г<\/text>/);
});
