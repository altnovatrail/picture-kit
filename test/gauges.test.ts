import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import { fmt, gauges, marks, turn } from "../src/kinds/gauges.ts";
import { Tongue } from "../src/lang.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { render } from "../src/render.ts";
import { drawnWords, examples, latin, uses } from "./uses.ts";

function checked(scene: Obj): string[] {
  const problems: string[] = [];
  gauges.check(scene, problems);
  return problems;
}

function drawn(scene: Obj): string {
  assert.deepEqual(checked(scene), []);
  const pen = new Pen();
  const { width, height } = gauges.draw(scene, pen);
  assert.ok(width <= 640 && height > 0, `size ${width} × ${height}`);
  return pen.markup();
}

function parts(svg: string, name: string): number {
  return svg.split(`class="${name}"`).length - 1;
}

function texts(svg: string): string[] {
  return [...svg.matchAll(/>([^<>]+)<\/text>/g)].map((m) => m[1]!);
}

const one = (instrument: string, gauge: Obj): Obj => ({
  kind: "gauges",
  instrument,
  gauges: [gauge],
});

test("every instrument draws a mark for every tick and a number for every step", () => {
  const cases: [string, Obj, number, string[]][] = [
    [
      "ruler",
      { from: 0, to: 10, tick: 0.1 },
      101,
      ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10"],
    ],
    [
      "ruler",
      { from: 3, to: 12, broken: "both" },
      10,
      ["3", "4", "5", "6", "7", "8", "9", "10", "11", "12"],
    ],
    ["thermometer", { from: -20, to: 20, step: 10, tick: 2 }, 21, ["−20", "−10", "0", "10", "20"]],
    [
      "scale",
      { from: 0, to: 1000, step: 200, tick: 50 },
      21,
      ["0", "200", "400", "600", "800", "1000"],
    ],
    ["jug", { from: 0.5, to: 2, step: 0.5, tick: 0.1 }, 16, ["0.5", "1", "1.5", "2"]],
  ];
  for (const [instrument, gauge, k, numbers] of cases) {
    const svg = drawn(one(instrument, gauge));
    assert.equal(parts(svg, "mark"), k, `${instrument}: marks`);
    assert.deepEqual(texts(svg), numbers, `${instrument}: numbers`);
    assert.equal(marks(gauge as never).length, k);
  }
  assert.equal(fmt(-0.5), "−0.5");
  assert.equal(fmt(0.1 + 0.2), "0.3");
});

test("a level, a pointer and the ends of a thing stand exactly on their marks", () => {
  // The thermometer's scale runs 220 pixels up from y 264: 14 of 0 to 40 is 77 pixels up.
  const thermo = drawn(one("thermometer", { from: 0, to: 40, step: 10, tick: 2, value: 14 }));
  assert.match(
    thermo,
    /<rect x="26" y="187" width="8" height="109" fill="#e8453c" class="level"\/>/,
  );
  assert.equal(parts(drawn(one("thermometer", { from: 0, to: 40, step: 10 })), "level"), 0);
  // The jug's scale runs 200 pixels up from y 240, from 0: 1.3 of 2 is 130 pixels up.
  assert.match(
    drawn(one("jug", { from: 0.5, to: 2, step: 0.5, tick: 0.1, value: 1.3 })),
    /M17.3 110H/,
  );
  assert.equal(turn({ from: 0, to: 10 }, 4), -27);
  assert.equal(turn({ from: 0, to: 1000 }, 1000), 135);
  const scale = drawn(one("scale", { from: 0, to: 10, value: 4, things: ["fruit.watermelon"] }));
  assert.equal(parts(scale, "pointer"), 1);
  assert.equal(uses(scale, "1f349"), 1);
  // Each end of a thing on a ruler has a dashed guide down to the ruler, on the x of its mark.
  const ruler = drawn(
    one("ruler", {
      from: 0,
      to: 12,
      objects: [
        { object: "pencil", from: 0, to: 7 },
        { object: "caterpillar", from: 3, to: 11.5 },
      ],
      tick: 0.5,
    }),
  );
  const markX = [
    ...ruler.matchAll(/<path d="M([\d.]+) [\d.]+V[\d.]+" stroke="#1d2433"[^>]*class="mark"/g),
  ].map((m) => Number(m[1]));
  const guideX = [...ruler.matchAll(/<path d="M([\d.]+) [\d.]+V[\d.]+" stroke="#77808f"/g)].map(
    (m) => Number(m[1]),
  );
  assert.equal(markX.length, 25);
  assert.deepEqual(guideX, [markX[0], markX[14], markX[6], markX[23]]);
  assert.equal(parts(ruler, "object"), 2);
});

test("every thing laid on a ruler is drawn once", () => {
  for (const object of ["pencil", "crayon", "ribbon", "stick", "nail", "caterpillar"]) {
    const svg = drawn(one("ruler", { from: 0, to: 10, objects: [{ object, from: 1, to: 6 }] }));
    assert.equal(parts(svg, "object"), 1, object);
  }
});

test("the words say the scale, where each reading stands, and never the reading", () => {
  const pencil = one("ruler", {
    from: 0,
    to: 10,
    unit: "cm",
    objects: [{ object: "pencil", from: 3, to: 9 }],
  });
  assert.equal(
    gauges.describe(pencil),
    "A ruler, in cm, its numbers from 0 to 10 in steps of 1 along it, with no small marks between them. Along it lies a red pencil from the mark 3 to the mark 9.",
  );
  assert.equal(
    gauges.describe(
      one("ruler", {
        from: 3,
        to: 12,
        broken: "left",
        objects: [{ object: "nail", from: 4, to: 9, color: "black", label: "A" }],
      }),
    ),
    "A broken piece of a ruler, broken off at the left end, its numbers from 3 to 12 in steps of 1 along it, with no small marks between them. Along it lies A, a black nail from the mark 4 to the mark 9.",
  );
  const thermo = one("thermometer", {
    from: -20,
    to: 20,
    step: 10,
    tick: 2,
    unit: "°C",
    value: -14,
  });
  assert.equal(
    gauges.describe(thermo),
    "A thermometer, in °C, its numbers from minus 20 to 20 in steps of 10 up its side, with 4 small marks between each two numbers; its red column reaches the 3rd small mark above minus 20.",
  );
  assert.doesNotMatch(gauges.describe(thermo), /14/);
  assert.equal(
    gauges.describe({
      kind: "gauges",
      instrument: "scale",
      gauges: [
        {
          from: 0,
          to: 5,
          tick: 0.5,
          unit: "kg",
          value: 3.5,
          things: ["fruit.pear", "fruit.pear", "fruit.melon"],
          label: "A",
        },
        { from: 0, to: 5, tick: 0.5, unit: "kg", value: 2, label: "B" },
      ],
    }),
    "2 kitchen scales side by side, each in kg, its numbers from 0 to 5 in steps of 1 round its dial, with 1 small mark between each two numbers. Kitchen scale A: on its pan 2 pears and 1 melon; the pointer points at the 1st small mark after 3. Kitchen scale B: its pan is empty; the pointer points at the mark 2.",
  );
  assert.equal(
    gauges.describe(
      one("jug", {
        from: 200,
        to: 1000,
        step: 200,
        tick: 100,
        unit: "ml",
        value: 700,
        color: "orange",
      }),
    ),
    "A measuring jug, in ml, its numbers from 200 to 1000 in steps of 200 up its side, with 1 small mark between each two numbers; the orange liquid in it reaches the 1st small mark above 600.",
  );
  assert.doesNotMatch(gauges.describe(pencil), /\b6\b/);
});

test("every limit refuses with its path", () => {
  const colours =
    "must be a colour: red, orange, yellow, green, blue, purple, pink, brown, gray, white, black";
  const ruler = (more: Obj) => one("ruler", { from: 0, to: 10, ...more });
  const many = (instrument: string, k: number) => ({
    kind: "gauges",
    instrument,
    gauges: Array.from({ length: k }, () => ({ from: 0, to: 10 })),
  });
  const cases: [Obj, string][] = [
    [
      { kind: "gauges", instrument: "barometer", gauges: [] },
      "instrument: must be one of ruler, thermometer, scale, jug",
    ],
    [
      { kind: "gauges", instrument: "ruler", gauges: [], light: 1 },
      "scene.light: not a member of this kind",
    ],
    [many("ruler", 4), "gauges: must hold at most 3"],
    [many("thermometer", 6), "gauges: must hold at most 5"],
    [many("scale", 4), "gauges: must hold at most 3"],
    [many("jug", 5), "gauges: must hold at most 4"],
    [{ kind: "gauges", instrument: "jug", gauges: [5] }, "gauges[0]: must be a jug with its scale"],
    [
      ruler({ value: 3 }),
      "gauges[0].value: not a member of a ruler; it takes from, to, step, tick, unit, label, color, objects, broken",
    ],
    [
      one("jug", { from: 0, to: 10, things: ["fruit.apple"] }),
      "gauges[0].things: not a member of a jug; it takes from, to, step, tick, unit, label, color, value",
    ],
    [ruler({ from: "0" }), "gauges[0].from: must be a number with at most two decimals"],
    [ruler({ to: 1.005 }), "gauges[0].to: must be a number with at most two decimals"],
    [ruler({ step: 0 }), "gauges[0].step: must be a positive number with at most two decimals"],
    [ruler({ tick: -1 }), "gauges[0].tick: must be a positive number with at most two decimals"],
    [ruler({ to: 0 }), "gauges[0].to: must be greater than from"],
    [ruler({ tick: 0.3 }), "gauges[0].tick: must divide the step into 1 to 10 equal parts"],
    [ruler({ tick: 0.05 }), "gauges[0].tick: must divide the step into 1 to 10 equal parts"],
    [ruler({ step: 3 }), "gauges[0].to: must be from plus a whole number of steps"],
    [one("jug", { from: -10, to: 10 }), "gauges[0].from: a jug's scale starts at 0 or above"],
    [ruler({ to: 21 }), "gauges[0].step: gives 22 numbers; at most 21 fit, use a bigger step"],
    [
      one("thermometer", { from: 0, to: 13 }),
      "gauges[0].step: gives 14 numbers; at most 13 fit, use a bigger step",
    ],
    [
      ruler({ to: 100, step: 5 }),
      "gauges[0].step: the numbers stand too close to read; use a bigger step",
    ],
    [
      ruler({ to: 20, tick: 0.1 }),
      "gauges[0].tick: the marks stand too close to read; use a bigger tick",
    ],
    [
      one("scale", { from: 0, to: 1000, step: 100 }),
      "gauges[0].step: the numbers stand too close to read; use a bigger step",
    ],
    [
      one("scale", { from: 0, to: 10, value: 11 }),
      "gauges[0].value: must lie on the scale, from 0 to 10",
    ],
    [
      one("thermometer", { from: 0, to: 40, step: 10, tick: 2, value: 15 }),
      "gauges[0].value: the reading must stand on a mark: 0 and every 2 after it",
    ],
    [ruler({ unit: "metre" }), "gauges[0].unit: at most 4 characters"],
    [ruler({ label: "the long one" }), "gauges[0].label: at most 8 characters"],
    [ruler({ color: "teal" }), `gauges[0].color: ${colours}`],
    [ruler({ broken: "middle" }), "gauges[0].broken: must be one of left, right, both"],
    [
      one("scale", { from: 0, to: 10, things: Array.from({ length: 5 }, () => "fruit.apple") }),
      "gauges[0].things: must hold at most 4",
    ],
    [
      one("scale", { from: 0, to: 10, things: ["fruit.plum"] }),
      'gauges[0].things[0]: "fruit.plum" is not an object of the list',
    ],
    [
      ruler({ objects: Array.from({ length: 4 }, () => ({ object: "nail", from: 0, to: 5 })) }),
      "gauges[0].objects: must hold at most 3",
    ],
    [
      ruler({ objects: ["nail"] }),
      "gauges[0].objects[0]: must be an object laid from a mark to a mark",
    ],
    [
      ruler({ objects: [{ object: "spoon", from: 0, to: 5 }] }),
      "gauges[0].objects[0].object: must be one of pencil, crayon, ribbon, stick, nail, caterpillar",
    ],
    [
      ruler({ objects: [{ object: "nail", from: 0.5, to: 5 }] }),
      "gauges[0].objects[0].from: an end must stand on a mark: 0 and every 1 after it",
    ],
    [
      ruler({ objects: [{ object: "nail", from: 0, to: 11 }] }),
      "gauges[0].objects[0].to: must lie on the scale, from 0 to 10",
    ],
    [
      ruler({ objects: [{ object: "nail", from: 5, to: 2 }] }),
      "gauges[0].objects[0].to: must be greater than from",
    ],
    [
      ruler({ objects: [{ object: "nail", from: 5, to: 6 }], to: 20 }),
      "gauges[0].objects[0]: too short to draw; it must span at least 56 pixels of the ruler",
    ],
    [
      ruler({ objects: [{ object: "nail", from: 0, to: 5, color: "silver" }] }),
      `gauges[0].objects[0].color: ${colours}`,
    ],
    [
      ruler({ objects: [{ object: "nail", from: 0, to: 5, label: "nail" }] }),
      "gauges[0].objects[0].label: at most 3 characters",
    ],
    [
      ruler({ objects: [{ object: "nail", from: 0, to: 5, at: 1 }] }),
      "gauges[0].objects[0].at: not a member of this kind",
    ],
    [
      {
        kind: "gauges",
        instrument: "thermometer",
        gauges: Array.from({ length: 5 }, () => ({ from: -1000, to: 1000, step: 500 })),
      },
      "gauges: too wide side by side; use fewer thermometers",
    ],
  ];
  for (const [scene, problem] of cases)
    assert.ok(checked(scene).includes(problem), `${problem}\n got: ${checked(scene).join(" | ")}`);
});

test("the examples pass, keep to the width and give the same bytes each time", () => {
  const scenes = JSON.parse(
    readFileSync(resolve(import.meta.dirname, "../examples/scenes/gauges.json"), "utf8"),
  ) as Obj[];
  assert.equal(scenes.length, 14);
  for (const s of scenes) assert.equal(drawn(s), drawn(structuredClone(s)));
});

const ru = new Tongue("ru");
const dayTexts = { morning: "утро", noon: "полдень", Mon: "Пн", Tue: "Вт", Wed: "Ср" };

test("the words of gauges in Russian say the scale and where each reading stands", () => {
  const scenes = examples("gauges") as Obj[];
  // A grade 2 example: a crayon on a ruler broken at both ends.
  assert.equal(
    gauges.describe(scenes[1]!, ru),
    "Обломок линейки, отломанный с обеих сторон, шкала в см: вдоль края числа от 3 до 12 через 1, мелких делений между ними нет. Вдоль линейки лежит синий мелок от отметки 4 до отметки 9.",
  );
  assert.equal(
    gauges.describe(scenes[13]!, ru),
    "Линейка, шкала в см: вдоль края числа от 0 до 12 через 1, мелких делений между ними нет. Вдоль линейки лежат друг над другом, снизу вверх: зелёный мелок A от отметки 3 до отметки 9; серый гвоздь B от отметки 1 до отметки 8; зелёная гусеница C от отметки 4 до отметки 12.",
  );
  assert.equal(
    gauges.describe(scenes[5]!, ru),
    "Двое кухонных весов рядом, у каждых шкала в кг: по кругу числа от 0 до 10 через 1, мелких делений между ними нет. Весы A: на чаше 1 арбуз; стрелка указывает на отметку 4. Весы B: на чаше 2 ананаса; стрелка указывает на отметку 6.",
  );
  assert.equal(
    gauges.describe(scenes[10]!, ru),
    "2 мерных кувшина рядом. Мерный кувшин A, шкала в л: снизу вверх числа от 0,5 до 2 через 0,5, между каждыми двумя числами 4 мелких деления; синяя жидкость налита до третьего мелкого деления выше 1. Мерный кувшин B, шкала в л: снизу вверх числа от 0,5 до 2 через 0,5, между каждыми двумя числами 1 мелкое деление; оранжевая жидкость налита до первого мелкого деления выше 0,5.",
  );
  assert.equal(
    gauges.describe(scenes[8]!, new Tongue("ru", dayTexts)),
    "3 термометра рядом, у каждого шкала в °C: снизу вверх числа от минус 20 до 20 через 10, между каждыми двумя числами 4 мелких деления. Термометр Пн: красный столбик доходит до второго мелкого деления выше минус 10. Термометр Вт: красный столбик доходит до второго мелкого деления выше 0. Термометр Ср: красный столбик доходит до четвёртого мелкого деления выше минус 20.",
  );
});

test("the Russian words say an empty instrument, a labelled one and rulers one under another", () => {
  assert.equal(
    gauges.describe(one("thermometer", { from: 0, to: 40, step: 10, label: "A" }), ru),
    "Термометр с подписью A, шкала: снизу вверх числа от 0 до 40 через 10, мелких делений между ними нет; красный столбик не нарисован.",
  );
  assert.equal(
    gauges.describe(one("jug", { from: 0, to: 10, value: 0 }), ru),
    "Мерный кувшин, шкала: снизу вверх числа от 0 до 10 через 1, мелких делений между ними нет; он пуст.",
  );
  assert.equal(
    gauges.describe(one("jug", { from: 0, to: 10 }), ru),
    "Мерный кувшин, шкала: снизу вверх числа от 0 до 10 через 1, мелких делений между ними нет; он пуст.",
  );
  assert.equal(
    gauges.describe(
      {
        kind: "gauges",
        instrument: "scale",
        gauges: [
          {
            from: 0,
            to: 5,
            tick: 0.5,
            value: 3.5,
            things: ["fruit.pear", "fruit.pear", "fruit.melon"],
          },
          { from: 0, to: 10 },
        ],
      },
      ru,
    ),
    "Двое кухонных весов рядом. Весы 1, шкала: по кругу числа от 0 до 5 через 1, между каждыми двумя числами 1 мелкое деление; на чаше 2 груши и 1 дыня; стрелка указывает на первое мелкое деление после 3. Весы 2, шкала: по кругу числа от 0 до 10 через 1, мелких делений между ними нет; чаша пуста; стрелка не нарисована.",
  );
  assert.equal(
    gauges.describe(
      {
        kind: "gauges",
        instrument: "ruler",
        gauges: [
          { from: 0, to: 10, label: "A" },
          { from: 3, to: 12, broken: "right", objects: [{ object: "nail", from: 4, to: 9 }] },
        ],
      },
      ru,
    ),
    "2 линейки одна под другой. Линейка A, шкала: вдоль края числа от 0 до 10 через 1, мелких делений между ними нет. Обломок линейки 2, отломанный справа, шкала: вдоль края числа от 3 до 12 через 1, мелких делений между ними нет. Вдоль линейки лежит серый гвоздь от отметки 4 до отметки 9.",
  );
  assert.equal(
    gauges.describe(one("scale", { from: 0, to: 10, value: 4, label: "B" }), ru),
    "Кухонные весы с подписью B, шкала: по кругу числа от 0 до 10 через 1, мелких делений между ними нет; чаша пуста; стрелка указывает на отметку 4.",
  );
});

test("gauges draw their units and labels in Russian", () => {
  const scenes = examples("gauges") as Obj[];
  assert.deepEqual(drawnWords(render(scenes[0], noto, { lang: "ru" }).svg).slice(-1), ["см"]);
  const days = render(scenes[7], noto, { lang: "ru", texts: dayTexts }).svg;
  assert.match(days, />°C<\/text>/);
  assert.match(days, />утро<\/text>/);
  assert.match(days, />полдень<\/text>/);
  const labelled = render(one("ruler", { from: 0, to: 10, unit: "mm", label: "Ben" }), noto, {
    lang: "ru",
  }).svg;
  assert.match(labelled, />мм<\/text>/);
  assert.match(labelled, />Бен<\/text>/);
  assert.throws(
    () => render(one("jug", { from: 0, to: 10, unit: "cups" }), noto, { lang: "ru" }),
    /"cups": no words in ru/,
  );
  for (const [i, scene] of scenes.entries()) {
    const words = render(scene, noto, { lang: "ru", texts: dayTexts });
    assert.deepEqual(latin(words.alt), [], `example ${i + 1}`);
    assert.deepEqual(latin(drawnWords(words.svg).join(" ")), [], `example ${i + 1}`);
  }
});
