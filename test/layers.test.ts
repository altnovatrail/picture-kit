import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import { layers } from "../src/kinds/layers.ts";
import { Tongue } from "../src/lang.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { render } from "../src/render.ts";
import { colors } from "../src/style.ts";
import { drawnWords, examples, latin } from "./uses.ts";

function problems(scene: Obj): string[] {
  const out: string[] = [];
  layers.check(scene, out);
  return out;
}

function draw(scene: Obj): string {
  assert.deepEqual(problems(scene), []);
  const pen = new Pen();
  const { width, height } = layers.draw(scene, pen);
  assert.ok(width > 0 && width <= 640 && height > 0, `size ${width} × ${height}`);
  return pen.markup();
}

const pile = {
  kind: "layers",
  sheets: [
    { shape: "rectangle", color: "red", at: [0, 0], size: [8, 6], label: "B" },
    { shape: "circle", color: "blue", at: [5, 3], size: [6, 6], label: "C" },
    { shape: "triangle", color: "yellow", at: [1, 4], size: [6, 5], label: "A" },
  ],
};

test("each sheet is drawn once, in the order put down, with its label", () => {
  const svg = draw(pile);
  const order = [...svg.matchAll(/class="sheet"[^>]*fill="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(order, [colors.red.fill, colors.blue.fill, colors.yellow.fill]);
  for (const label of ["A", "B", "C"]) assert.equal(svg.split(`>${label}</text>`).length - 1, 1);
});

test("the words tell each sheet and what it lies on and under, never the order itself", () => {
  const words = layers.describe(pile);
  assert.match(
    words,
    /^3 sheets of paper lie on a table, put down one after another; each covers what lies under it\./,
  );
  assert.match(words, /Sheet A: a yellow triangle pointing up at the bottom\./);
  assert.match(words, /Sheet B: a red rectangle at the top\./);
  assert.match(words, /Sheet C: a blue circle at the bottom right\./);
  assert.match(words, /Sheet A lies on sheet B and sheet C\./);
  assert.match(words, /Sheet B lies under sheet A and sheet C\./);
  assert.match(words, /Sheet C lies on sheet B and lies under sheet A\./);
  assert.doesNotMatch(words, /\b(first|second|third|last)\b/);
  const apart = {
    kind: "layers",
    sheets: [
      { shape: "diamond", color: "green", at: [0, 0], size: [4, 4] },
      { shape: "hexagon", color: "orange", at: [6, 0], size: [4, 4] },
    ],
  };
  assert.match(
    layers.describe(apart),
    /The green diamond touches no other sheet\. The orange hexagon touches no other sheet\.$/,
  );
});

test("each limit refuses with its path", () => {
  const sheet = { shape: "rectangle", color: "red", at: [0, 0], size: [4, 4] };
  const other = { shape: "rectangle", color: "blue", at: [6, 0], size: [4, 4] };
  const with1 = (s: Obj) => ({ kind: "layers", sheets: [s, other] });
  const cases: [Obj, string][] = [
    [
      { kind: "layers", sheets: [sheet, other], extra: 1 },
      "scene.extra: not a member of this kind",
    ],
    [{ kind: "layers", sheets: [sheet] }, "sheets: must hold at least 2"],
    [
      { kind: "layers", sheets: Array.from({ length: 9 }, () => sheet) },
      "sheets: must hold at most 8",
    ],
    [
      { kind: "layers", sheets: [1, other] },
      "sheets[0]: must be a sheet: shape, color, at and size",
    ],
    [
      with1({ ...sheet, shape: "star" }),
      "sheets[0].shape: must be one of rectangle, circle, triangle, diamond, hexagon",
    ],
    [with1({ ...sheet, color: "teal" }), "sheets[0].color: must be a colour"],
    [with1({ ...sheet, size: 4 }), "sheets[0].size: must be [width, height] in units of 20 pixels"],
    [with1({ ...sheet, size: [1, 4] }), "sheets[0].size[0]: must be from 2 to 18"],
    [with1({ ...sheet, at: "0,0" }), "sheets[0].at: must be [x, y] of the top-left corner"],
    [with1({ ...sheet, at: [29, 0] }), "sheets[0].at[0]: must be from 0 to 28"],
    [
      with1({ ...sheet, at: [20, 0], size: [12, 4] }),
      "sheets[0]: reaches past the table, 30 units wide and 18 high",
    ],
    [
      with1({ ...sheet, shape: "circle", size: [4, 6] }),
      "sheets[0].size: a circle is as wide as it is high",
    ],
    [with1({ ...sheet, turn: 90 }), "sheets[0].turn: only a triangle turns"],
    [
      with1({ ...sheet, shape: "triangle", turn: 45 }),
      "sheets[0].turn: must be one of 0, 90, 180, 270, clockwise",
    ],
    [with1({ ...sheet, label: "ABC" }), "sheets[0].label: at most 2 characters"],
    [with1({ ...sheet, label: "A" }), "sheets: label every sheet, or none"],
    [
      { kind: "layers", sheets: [sheet, { ...sheet, at: [6, 0] }] },
      "sheets[1]: sheets[0] is a red square too",
    ],
    [
      {
        kind: "layers",
        sheets: [
          { ...sheet, label: "A" },
          { ...other, label: "A" },
        ],
      },
      'sheets[1]: sheets[0] is labelled "A" too',
    ],
    [
      { kind: "layers", sheets: [sheet, { ...other, at: [0, 0], size: [6, 6] }] },
      "sheets[0]: too little of it shows; move it, or the sheets put down after it",
    ],
    [
      {
        kind: "layers",
        sheets: [
          { ...sheet, shape: "diamond", size: [8, 2] },
          { ...other, at: [7, 0] },
        ],
      },
      "sheets[1]: it overlaps sheets[0], but the picture cannot show which lies on top",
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

test("every example passes check, draws, never tells the order, and gives the same bytes twice", () => {
  const scenes = JSON.parse(
    readFileSync(resolve(import.meta.dirname, "../examples/scenes/layers.json"), "utf8"),
  ) as Obj[];
  assert.ok(scenes.length >= 11);
  for (const [i, scene] of scenes.entries()) {
    assert.deepEqual(problems(scene), [], `example ${i + 1}`);
    assert.equal(draw(scene), draw(structuredClone(scene)));
    assert.doesNotMatch(
      layers.describe(scene),
      /\b(first|second|third|last)\b/,
      `example ${i + 1}`,
    );
  }
});

test("the words of layers in Russian tell each sheet and what it lies on and under, in their cases", () => {
  assert.equal(
    layers.describe(pile, new Tongue("ru")),
    "На столе лежат 3 листа бумаги: их клали один за другим, и каждый закрывает то, что лежит под ним. Лист A: жёлтый треугольник вершиной вверх, внизу. Лист B: красный прямоугольник, вверху. Лист C: синий круг, внизу справа. Лист A лежит на листе B и листе C. Лист B лежит под листом A и листом C. Лист C лежит на листе B, а под листом A.",
  );
  const apart = {
    kind: "layers",
    sheets: [
      { shape: "triangle", turn: 90, color: "blue", at: [0, 0], size: [4, 4] },
      { shape: "hexagon", color: "orange", at: [6, 0], size: [4, 4] },
    ],
  };
  assert.equal(
    layers.describe(apart, new Tongue("ru")),
    "На столе лежат 2 листа бумаги: их клали один за другим, и каждый закрывает то, что лежит под ним. Синий треугольник вершиной вправо — слева. Оранжевый шестиугольник — справа. Синий треугольник не касается других листов. Оранжевый шестиугольник не касается других листов.",
  );
  const unlabelled = layers.describe(examples("layers")[0] as Obj, new Tongue("ru"));
  assert.match(unlabelled, /Синий квадрат — в середине./);
  assert.match(unlabelled, /Синий квадрат лежит на красном квадрате, а под жёлтым квадратом./);
});

test("every example of layers has its words in Russian, and never tells the order", () => {
  for (const [i, scene] of examples("layers").entries()) {
    const ru = render(scene, noto, { lang: "ru" });
    assert.deepEqual(latin(ru.alt), [], `example ${i + 1}`);
    assert.deepEqual(latin(drawnWords(ru.svg).join(" ")), [], `example ${i + 1}`);
    assert.doesNotMatch(ru.alt, /перв|втор|трет|последн/, `example ${i + 1}`);
    assert.equal(
      ru.svg.replace(/<title>.*<\/title>/, ""),
      render(scene, noto).svg.replace(/<title>.*<\/title>/, ""),
    );
  }
});
