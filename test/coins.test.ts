import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import { type CoinsScene, coins, holderBoxes } from "../src/kinds/coins.ts";
import { Tongue } from "../src/lang.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { render } from "../src/render.ts";
import { drawnWords, examples, latin, uses } from "./uses.ts";

function checked(scene: Obj): string[] {
  const problems: string[] = [];
  coins.check(scene, problems);
  return problems;
}

function drawn(scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(checked(scene), []);
  const pen = new Pen();
  const size = coins.draw(scene, pen);
  assert.ok(size.width <= 640, `width ${size.width}`);
  return { svg: pen.markup(), ...size };
}

/** parts counts the elements of a class in a picture. */
function parts(svg: string, name: string): number {
  return svg.split(`class="${name}"`).length - 1;
}

/** values lists the texts written in a picture, in order. */
function texts(svg: string): string[] {
  return [...svg.matchAll(/>([^<>]+)<\/text>/g)].map((m) => m[1]!);
}

const group = (holder: string, items: unknown[], more: Obj = {}): Obj => ({
  kind: "coins",
  groups: [{ holder, items, ...more }],
});

test("every holder draws exactly the coins and notes of the scene, each with its value", () => {
  for (const [holder, k] of [
    ["none", 1],
    ["none", 20],
    ["purse", 7],
    ["purse", 20],
    ["piggy", 12],
    ["hand", 6],
  ] as const) {
    const { svg } = drawn(group(holder, [{ coin: 10, count: k }]));
    assert.equal(parts(svg, "coin"), k, `${holder} ${k}`);
    assert.equal(parts(svg, "note"), 0);
    assert.equal(texts(svg).filter((t) => t === "10").length, k);
  }
  const mixed = drawn(
    group("purse", [
      { note: 100, color: "purple" },
      { note: 50, count: 2, color: "blue" },
      { coin: 5, count: 3 },
      { coin: 2 },
      { coin: "?" },
    ]),
  ).svg;
  assert.equal(parts(mixed, "note"), 3);
  assert.equal(parts(mixed, "coin"), 5);
  assert.deepEqual(texts(mixed), ["100", "50", "50", "5", "5", "5", "2", "?"]);
  assert.equal(parts(drawn(group("hand", [{ note: 20, count: 2 }])).svg, "note"), 2);
});

test("goods stand on the shelf in their copies, each lot with one price tag", () => {
  const scene: Obj = {
    kind: "coins",
    goods: [
      { thing: "toy.balloon", count: 3, price: "12" },
      { thing: "fruit.apple", price: "?" },
      { thing: "toy.teddy", count: 2, price: "40", label: "B" },
    ],
  };
  const { svg } = drawn(scene);
  assert.equal(uses(svg, "1f388"), 3);
  assert.equal(uses(svg, "1f34e"), 1);
  assert.equal(uses(svg, "1f9f8"), 2);
  assert.equal(parts(svg, "tag"), 3);
  assert.deepEqual(texts(svg), ["12", "?", "B", "40"]);
});

test("groups flow in rows that keep to the width", () => {
  const purse = { holder: "purse", items: [{ coin: 10, count: 15 }] };
  const { svg, width } = drawn({ kind: "coins", groups: [purse, purse, purse, purse] });
  assert.ok(width <= 640);
  assert.equal(parts(svg, "coin"), 60);
});

test("the words say every coin, note, colour, holder and price, and no sum", () => {
  const scene: Obj = {
    kind: "coins",
    goods: [
      { thing: "toy.kite", price: "12", label: "A" },
      { thing: "toy.balloon", count: 2, price: "?" },
    ],
    groups: [
      {
        holder: "piggy",
        label: "tim",
        items: [{ coin: 10, count: 2 }, { coin: 5, color: "orange" }, { note: 50 }],
      },
      { items: [{ coin: "?", color: "gray" }] },
    ],
  };
  assert.equal(
    coins.describe(scene),
    "Goods on a shelf, each with a price tag: A, a kite: price 12; 2 balloons together: price a question mark. Tim, in a piggy bank: 2 yellow coins of 10, 1 orange coin of 5 and 1 green note of 50. Group 2: 1 grey coin with a question mark instead of the value.",
  );
  assert.equal(
    coins.describe(group("purse", [{ coin: 5 }, { coin: 2, count: 2 }, { coin: 1, count: 3 }])),
    "In a purse: 1 yellow coin of 5, 2 yellow coins of 2 and 3 yellow coins of 1.",
  );
  assert.equal(
    coins.describe(group("hand", [{ coin: 1 }])),
    "On an open hand: 1 yellow coin of 1.",
  );
  assert.doesNotMatch(
    coins.describe(group("purse", [{ coin: 5 }, { coin: 2, count: 2 }, { coin: 1, count: 3 }])),
    /12/,
  );
});

test("every limit refuses with its path", () => {
  const coin = (more: Obj) => group("none", [{ coin: 5, ...more }]);
  const colours =
    "must be a colour: red, orange, yellow, green, blue, purple, pink, brown, gray, white, black";
  const cases: [Obj, string][] = [
    [{ kind: "coins" }, "scene: must give goods, groups of money, or both"],
    [{ kind: "coins", groups: [], size: 2 }, "scene.size: not a member of this kind"],
    [{ kind: "coins", groups: [] }, "groups: must hold at least 1"],
    [
      { kind: "coins", groups: Array.from({ length: 5 }, () => ({ items: [{ coin: 1 }] })) },
      "groups: must hold at most 4",
    ],
    [{ kind: "coins", groups: [3] }, "groups[0]: must be a group of money"],
    [group("bag", [{ coin: 1 }]), "groups[0].holder: must be one of none, purse, piggy, hand"],
    [group("none", [{ coin: 1 }], { label: "Alexandra" }), "groups[0].label: at most 8 characters"],
    [group("purse", [{ coin: 1 }], { color: "teal" }), `groups[0].color: ${colours}`],
    [group("none", []), "groups[0].items: must hold at least 1"],
    [
      group(
        "none",
        Array.from({ length: 7 }, () => ({ coin: 1 })),
      ),
      "groups[0].items: must hold at most 6",
    ],
    [group("none", ["coin"]), "groups[0].items[0]: must be a coin or a note, with a count"],
    [group("none", [{ count: 2 }]), "groups[0].items[0]: must give either coin or note, its value"],
    [
      group("none", [{ coin: 1, note: 5 }]),
      "groups[0].items[0]: must give either coin or note, its value",
    ],
    [coin({ coin: 0 }), 'groups[0].items[0].coin: must be a whole number from 1 to 999, or "?"'],
    [coin({ coin: 1000 }), 'groups[0].items[0].coin: must be a whole number from 1 to 999, or "?"'],
    [coin({ coin: 2.5 }), 'groups[0].items[0].coin: must be a whole number from 1 to 999, or "?"'],
    [
      group("none", [{ note: 10001 }]),
      'groups[0].items[0].note: must be a whole number from 1 to 10000, or "?"',
    ],
    [coin({ count: 0 }), "groups[0].items[0].count: must be from 1 to 20"],
    [coin({ count: 21 }), "groups[0].items[0].count: must be from 1 to 20"],
    [coin({ color: "gold" }), `groups[0].items[0].color: ${colours}`],
    [coin({ shine: true }), "groups[0].items[0].shine: not a member of this kind"],
    [
      group("purse", [
        { coin: 1, count: 15 },
        { coin: 2, count: 6 },
      ]),
      "groups[0].items: at most 20 coins and notes in a purse",
    ],
    [
      group("piggy", [{ coin: 1, count: 13 }]),
      "groups[0].items: at most 12 coins and notes in a piggy bank",
    ],
    [
      group("hand", [{ coin: 1, count: 7 }]),
      "groups[0].items: at most 6 coins and notes in a hand",
    ],
    [group("hand", [{ note: 5, count: 3 }]), "groups[0].items: at most 2 notes in a hand"],
    [
      group("none", [{ note: 5, count: 7 }]),
      "groups[0].items: at most 6 notes in a group without a holder",
    ],
    [{ kind: "coins", goods: [] }, "goods: must hold at least 1"],
    [
      {
        kind: "coins",
        goods: Array.from({ length: 7 }, () => ({ thing: "toy.kite", price: "1" })),
      },
      "goods: must hold at most 6",
    ],
    [{ kind: "coins", goods: ["toy.kite"] }, "goods[0]: must be a thing with a price"],
    [
      { kind: "coins", goods: [{ thing: "toy.plane", price: "1" }] },
      'goods[0].thing: "toy.plane" is not an object of the list',
    ],
    [{ kind: "coins", goods: [{ thing: "toy.kite" }] }, "goods[0].price: must be a text"],
    [
      { kind: "coins", goods: [{ thing: "toy.kite", price: "1234567" }] },
      "goods[0].price: at most 6 characters",
    ],
    [
      { kind: "coins", goods: [{ thing: "toy.kite", price: "1", count: 5 }] },
      "goods[0].count: must be from 1 to 4",
    ],
    [
      { kind: "coins", goods: [{ thing: "toy.kite", price: "1", label: "ABCD" }] },
      "goods[0].label: at most 3 characters",
    ],
    [
      { kind: "coins", goods: [{ thing: "toy.kite", price: "1", tag: "red" }] },
      "goods[0].tag: not a member of this kind",
    ],
    [
      {
        kind: "coins",
        goods: Array.from({ length: 6 }, () => ({ thing: "toy.kite", price: "1", count: 4 })),
      },
      "goods: too wide for one shelf; use fewer goods, fewer copies, or shorter prices",
    ],
  ];
  for (const [scene, problem] of cases)
    assert.ok(checked(scene).includes(problem), `${problem}\n got: ${checked(scene).join(" | ")}`);
});

test("the examples pass, keep to the width and give the same bytes each time", () => {
  const scenes = JSON.parse(
    readFileSync(resolve(import.meta.dirname, "../examples/scenes/coins.json"), "utf8"),
  ) as Obj[];
  assert.ok(scenes.length >= 11);
  for (const s of scenes) assert.equal(drawn(s).svg, drawn(structuredClone(s)).svg);
});

test("all holders of a kind in one scene are drawn the same size, however much each holds", () => {
  for (const holder of ["purse", "piggy", "hand"] as const) {
    const scene: CoinsScene = {
      kind: "coins",
      groups: [
        { holder, items: [{ coin: 1 }] },
        { holder, items: [{ coin: 2, count: 6 }] },
        { holder, items: [{ note: 5 }, { coin: 1, count: 2 }] },
      ],
    };
    const [a, ...rest] = holderBoxes(scene);
    for (const b of rest) assert.deepEqual(b, a, holder);
  }
  for (const [n, scene] of examples("coins").entries()) {
    const s = scene as CoinsScene;
    const boxes = holderBoxes(s);
    const groups = s.groups ?? [];
    for (const [i, g] of groups.entries())
      for (const [j, o] of groups.entries())
        if (g.holder && g.holder !== "none" && g.holder === o.holder)
          assert.deepEqual(boxes[i], boxes[j], `scene ${n + 1}`);
  }
});

/** The words of the examples' own labels in Russian, as a module gives them; names come from the table. */
const coinTexts = { Tim: "Тим", Kate: "Кейт", coins: "монеты", before: "до", after: "после" };

test("the words of money and goods in Russian count the coins and the notes and name the holders", () => {
  const ru = new Tongue("ru", coinTexts);
  const scenes = examples("coins") as Obj[];
  assert.equal(
    coins.describe(scenes[0]!, ru),
    "В кошельке: 1 жёлтая монета с числом 5, 2 жёлтые монеты с числом 2 и 3 жёлтые монеты с числом 1.",
  );
  assert.equal(
    coins.describe(scenes[5]!, ru),
    "Товары на полке, у каждого ценник: A, пирог: цена 45; B, кусок торта: цена 28; C, 2 печенья вместе: цена 16. На открытой ладони: 1 синяя купюра с числом 50.",
  );
  assert.equal(
    coins.describe(scenes[4]!, ru),
    "Товары на полке, у каждого ценник: 3 воздушных шарика вместе: цена 12; 2 воздушных шарика вместе: вместо цены знак вопроса.",
  );
  assert.equal(
    coins.describe(scenes[12]!, ru),
    "Энн, в копилке: 1 жёлтая монета с числом 5 и 2 жёлтые монеты с числом 1. Бен, в копилке: 4 жёлтые монеты с числом 2.",
  );
  assert.equal(
    coins.describe(scenes[8]!, ru),
    "До, на открытой ладони: 1 розовая купюра с числом 50. После: 3 серые монеты с числом 10 и 4 оранжевые монеты с числом 5.",
  );
  assert.equal(
    coins.describe(scenes[7]!, ru),
    "На открытой ладони: 2 жёлтые монеты с числом 10, 1 жёлтая монета с числом 5 и 1 жёлтая монета со знаком вопроса вместо числа.",
  );
  assert.equal(
    coins.describe(
      {
        kind: "coins",
        groups: [{ holder: "purse", items: [{ coin: 1 }] }, { items: [{ coin: 2 }] }],
      },
      ru,
    ),
    "Кошелёк 1: 1 жёлтая монета с числом 1. Группа 2: 1 жёлтая монета с числом 2.",
  );
});

test("money and goods draw their labels and prices in Russian, a long label widening its group", () => {
  const svg = render(examples("coins")[2], noto, { lang: "ru", texts: coinTexts }).svg;
  assert.match(svg, />Тим<\/text>/);
  assert.match(svg, />Кейт<\/text>/);
  const shelf = render(
    { kind: "coins", goods: [{ thing: "toy.kite", price: "5p", label: "Sam" }] },
    noto,
    { lang: "ru" },
  ).svg;
  assert.match(shelf, />5 п<\/text>/);
  assert.match(shelf, />Сэм<\/text>/);
  const scene = {
    kind: "coins",
    groups: [{ holder: "hand", items: [{ coin: 1 }], label: "Savings" }],
  };
  const en = render(scene, noto);
  const ru = render(scene, noto, { lang: "ru", texts: { Savings: "Сбережения на велосипед" } });
  assert.ok(ru.width > en.width, `${ru.width} > ${en.width}`);
  assert.ok(ru.width <= 640);
});

test("every example of money and goods has its words in Russian, in the picture and in its text", () => {
  for (const [i, scene] of examples("coins").entries()) {
    const ru = render(scene, noto, { lang: "ru", texts: coinTexts });
    assert.deepEqual(latin(ru.alt), [], `example ${i + 1}`);
    assert.deepEqual(latin(drawnWords(ru.svg).join(" ")), [], `example ${i + 1}`);
  }
});
