import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { chart } from "../src/kinds/chart.ts";
import { objects } from "../src/objects.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { colors } from "../src/style.ts";
import { uses } from "./uses.ts";

function problems(scene: Obj): string[] {
  const out: string[] = [];
  chart.check(scene, out);
  return out;
}

function draw(scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(problems(scene), []);
  const pen = new Pen();
  const size = chart.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

function parts(svg: string, name: string): number {
  return svg.split(`class="${name}"`).length - 1;
}

/** bars reads each bar's rect: where it stands and how large it is. */
function bars(svg: string): { x: number; y: number; w: number; h: number; fill: string }[] {
  return [
    ...svg.matchAll(
      /<rect class="bar" x="([\d.-]+)" y="([\d.-]+)" width="([\d.]+)" height="([\d.]+)" fill="([^"]+)"/g,
    ),
  ].map((m) => ({
    x: Number(m[1]),
    y: Number(m[2]),
    w: Number(m[3]),
    h: Number(m[4]),
    fill: m[5]!,
  }));
}

/** asks counts the dashed circles of "?". */
function asks(svg: string): number {
  return svg.split('stroke-dasharray="5 4"').length - 1;
}

const code = (id: string) => objects[id]!.code;

test("each bar stands as high as its value, against a line at every step", () => {
  const scene = {
    kind: "chart",
    max: 8,
    bars: [
      { label: "cats", value: 5, color: "orange" },
      { label: "dogs", value: 8, color: "brown" },
      { label: "fish", value: 2 },
      { label: "mice", value: 0 },
    ],
  };
  const { svg } = draw(scene);
  assert.equal(parts(svg, "line"), 8);
  const drawn = bars(svg);
  assert.equal(drawn.length, 3);
  const unit = drawn[1]!.h / 8;
  assert.ok(Math.abs(drawn[0]!.h - 5 * unit) < 0.2);
  assert.ok(Math.abs(drawn[2]!.h - 2 * unit) < 0.2);
  // Every bar stands on the same line.
  const feet = drawn.map((b) => Math.round((b.y + b.h) * 10) / 10);
  assert.equal(new Set(feet).size, 1);
  assert.deepEqual(
    drawn.map((b) => b.fill),
    [colors.orange.fill, colors.brown.fill, colors.blue.fill],
  );
  for (const n of ["0", "1", "2", "3", "4", "5", "6", "7", "8"])
    assert.ok(svg.includes(`>${n}</text>`), n);
  assert.equal(
    chart.describe(scene),
    'A bar chart with 4 bars standing side by side on a line. The scale at the left goes from 0 to 8, with a line at every 1. From the left: "cats": the orange bar reaches 5; "dogs": the brown bar reaches 8; "fish": the blue bar reaches 2; "mice": no bar, it is at 0.',
  );
});

test("a bar between two lines ends halfway, and lying bars grow from the left", () => {
  const scene = {
    kind: "chart",
    horizontal: true,
    step: 10,
    bars: [
      { thing: "fruit.apple", value: 35 },
      { thing: "fruit.pear", value: 50 },
      { thing: "fruit.lemon", value: 20 },
    ],
  };
  const { svg, width } = draw(scene);
  assert.ok(width <= 640);
  assert.equal(parts(svg, "line"), 5);
  const drawn = bars(svg);
  assert.equal(drawn.length, 3);
  assert.equal(new Set(drawn.map((b) => b.x)).size, 1);
  const unit = drawn[1]!.w / 50;
  assert.ok(Math.abs(drawn[0]!.w - 35 * unit) < 0.2);
  assert.ok(Math.abs(drawn[2]!.w - 20 * unit) < 0.2);
  for (const id of ["fruit.apple", "fruit.pear", "fruit.lemon"])
    assert.equal(uses(svg, code(id)), 1);
  const words = chart.describe(scene);
  assert.match(words, /lying one under another/);
  assert.match(words, /apples: the bar ends halfway between 30 and 40; pears: the bar reaches 50/);
});

test("a missing bar is a question mark in its place, and the words do not give it", () => {
  const scene = {
    kind: "chart",
    step: 2,
    max: 12,
    bars: [
      { label: "Mon", value: 6 },
      { label: "Tue", ask: true },
      { label: "Wed", value: 10 },
    ],
  };
  const { svg } = draw(scene);
  assert.equal(bars(svg).length, 2);
  assert.equal(asks(svg), 1);
  const words = chart.describe(scene);
  assert.match(words, /"Tue": the bar is missing, a question mark stands in its place/);
  assert.match(words, /goes from 0 to 12, with a line at every 2/);
});

test("a picture chart draws a whole icon for each unit and half an icon for a half", () => {
  const scene = {
    kind: "chart",
    style: "pictures",
    horizontal: true,
    icon: "nature.star",
    unit: 2,
    bars: [
      { label: "Mon", value: 6 },
      { label: "Tue", value: 3 },
      { label: "Wed", value: 8 },
      { label: "Thu", value: 1 },
    ],
  };
  const { svg } = draw(scene);
  // 3 + 1 + 4 + 0 whole stars, 2 halves, and 1 in the key.
  assert.equal(parts(svg, "half"), 2);
  assert.equal(uses(svg, code("nature.star")), 3 + 1 + 4 + 0 + 2 + 1);
  assert.equal(parts(svg, "key"), 1);
  assert.ok(svg.includes(">= 2</text>"));
  assert.equal(
    chart.describe(scene),
    'A picture chart in 4 rows, the pictures in a line from the left. A key below says: one star stands for 2. From the top: "Mon": 3 stars; "Tue": 1 star and half a star; "Wed": 4 stars; "Thu": half a star.',
  );
});

test("without an icon each bar is drawn with its own thing, and an asked key hides the unit", () => {
  const own = {
    kind: "chart",
    style: "pictures",
    bars: [
      { thing: "fruit.apple", value: 4 },
      { thing: "fruit.pear", value: 2 },
      { thing: "fruit.banana", ask: true },
    ],
  };
  const a = draw(own).svg;
  // Each thing also names its column once.
  assert.equal(uses(a, code("fruit.apple")), 4 + 1);
  assert.equal(uses(a, code("fruit.pear")), 2 + 1);
  assert.equal(uses(a, code("fruit.banana")), 1);
  assert.equal(asks(a), 1);
  assert.equal(parts(a, "key"), 0);
  assert.match(chart.describe(own), /apples: 4 apples; pears: 2 pears; bananas: a question mark/);
  const asked = {
    kind: "chart",
    style: "pictures",
    icon: "food.cookie",
    unit: 4,
    key: "ask",
    bars: [
      { label: "Ann", value: 10 },
      { label: "Ben", value: 4 },
    ],
  };
  const b = draw(asked).svg;
  assert.equal(parts(b, "half"), 1);
  assert.equal(uses(b, code("food.cookie")), 2 + 1 + 1 + 1);
  assert.equal(asks(b), 1);
  const words = chart.describe(asked);
  assert.match(words, /one biscuit stands for \?/);
  assert.doesNotMatch(words, /stands for 4/);
});

test("each limit refuses with its path", () => {
  const two = [
    { label: "a", value: 1 },
    { label: "b", value: 2 },
  ];
  const many = (k: number, label = "ab") => Array.from({ length: k }, () => ({ label, value: 1 }));
  const cases: [Obj, string][] = [
    [{ kind: "chart", bars: [{ label: "a", value: 1 }] }, "bars: must hold at least 2"],
    [{ kind: "chart", bars: many(13) }, "bars: must hold at most 12"],
    [{ kind: "chart", horizontal: true, bars: many(11) }, "bars: must hold at most 10"],
    [{ kind: "chart", style: "pictures", bars: many(9) }, "bars: must hold at most 8"],
    [{ kind: "chart", style: "graph", bars: two }, "style: must be one of bars, pictures"],
    [{ kind: "chart", horizontal: "yes", bars: two }, "horizontal: must be true or false"],
    [{ kind: "chart", title: "x".repeat(31), bars: two }, "title: at most 30 characters"],
    [{ kind: "chart", bars: [{ value: 1 }, two[1]!] }, "bars[0]: give a label, a thing or both"],
    [
      { kind: "chart", bars: [{ label: "abcdefghijk", value: 1 }, two[1]!] },
      "bars[0].label: at most 10",
    ],
    [
      { kind: "chart", bars: [{ thing: "fruit.durian", value: 1 }, two[1]!] },
      'bars[0].thing: "fruit.durian"',
    ],
    [
      { kind: "chart", bars: [{ thing: { ask: true }, value: 1 }, two[1]!] },
      "bars[0].thing: must be an object",
    ],
    [{ kind: "chart", bars: [{ label: "a" }, two[1]!] }, "bars[0].value: give the bar's value"],
    [
      { kind: "chart", bars: [{ label: "a", value: 1.5 }, two[1]!] },
      "bars[0].value: must be a whole number",
    ],
    [
      { kind: "chart", bars: [{ label: "a", value: -1 }, two[1]!] },
      "bars[0].value: must be from 0 to 10000",
    ],
    [
      { kind: "chart", bars: [{ label: "a", ask: true, value: 3 }, two[1]!] },
      "bars[0].value: a missing bar shows no value",
    ],
    [
      { kind: "chart", bars: [{ label: "a", ask: false, value: 3 }, two[1]!] },
      "bars[0].ask: must be true",
    ],
    [
      { kind: "chart", bars: [{ label: "a", value: 1, color: "teal" }, two[1]!] },
      "bars[0].color: must be a colour",
    ],
    [
      {
        kind: "chart",
        bars: [
          { label: "a", ask: true },
          { label: "b", ask: true },
        ],
      },
      "bars: at least one bar must show its value",
    ],
    [{ kind: "chart", max: 7, step: 2, bars: two }, "max: must be a multiple of the step, 2"],
    [{ kind: "chart", max: 2, step: 2, bars: two }, "max: the scale needs at least 2 lines"],
    [
      { kind: "chart", max: 26, step: 2, bars: two },
      "max: 26 with step 2 makes 13 lines; at most 12",
    ],
    [
      { kind: "chart", max: 4, bars: [{ label: "a", value: 5 }, two[1]!] },
      "bars[0].value: 5 is above the top of the scale, 4",
    ],
    [
      { kind: "chart", bars: [{ label: "a", value: 20 }, two[1]!] },
      "step: the scale up to 20 needs 20 lines with step 1; at most 12: use a step of at least 2",
    ],
    [
      {
        kind: "chart",
        step: 4,
        bars: [
          { label: "a", value: 6 },
          { label: "b", value: 5 },
        ],
      },
      "bars[1].value: 5 must be a multiple of 2, so that the bar ends on a line of the scale or halfway between two",
    ],
    [
      {
        kind: "chart",
        step: 5,
        bars: [
          { label: "a", value: 10 },
          { label: "b", value: 12 },
        ],
      },
      "bars[1].value: 12 must be a multiple of 5, so that the bar ends on a line of the scale",
    ],
    [
      { kind: "chart", bars: many(9, "Wednesday") },
      'bars[0].label: "Wednesday" is too wide under a bar when there are 9 bars',
    ],
    [
      {
        kind: "chart",
        horizontal: true,
        step: 1000,
        max: 12000,
        bars: [{ label: "abcdefghij", thing: "fruit.apple", value: 1000 }, two[1]!],
      },
      "max: must be from 1 to 10000",
    ],
    [
      {
        kind: "chart",
        horizontal: true,
        step: 500,
        max: 6000,
        bars: [
          { label: "abcdefghij", thing: "fruit.apple", value: 500 },
          { label: "b", value: 6000 },
        ],
      },
      "max: the numbers of the scale do not fit along the bottom",
    ],
    [
      { kind: "chart", icon: "nature.star", bars: two },
      'icon: only a chart of style "pictures" has icon',
    ],
    [
      { kind: "chart", style: "pictures", step: 2, icon: "nature.star", bars: two },
      'step: only a chart of style "bars" has step',
    ],
    [
      {
        kind: "chart",
        style: "pictures",
        bars: [
          { label: "a", value: 1, color: "red" },
          { thing: "fruit.apple", value: 2 },
        ],
      },
      'bars[0].color: only a chart of style "bars" has colours',
    ],
    [
      { kind: "chart", style: "pictures", unit: 2, bars: two },
      "icon: with a unit of 2 every bar shows one icon",
    ],
    [
      {
        kind: "chart",
        style: "pictures",
        key: "show",
        bars: [
          { thing: "fruit.apple", value: 1 },
          { thing: "fruit.pear", value: 1 },
        ],
      },
      "icon: the key shows the icon of every bar",
    ],
    [
      { kind: "chart", style: "pictures", bars: two },
      "bars[0].thing: without an icon a bar is drawn with its own thing",
    ],
    [
      { kind: "chart", style: "pictures", icon: "nature.star", unit: 0, bars: two },
      "unit: must be from 1 to 1000",
    ],
    [
      { kind: "chart", style: "pictures", icon: "nature.star", key: "maybe", bars: two },
      "key: must be one of show, ask, none",
    ],
    [
      {
        kind: "chart",
        style: "pictures",
        icon: "nature.star",
        unit: 4,
        bars: [{ label: "a", value: 3 }, two[1]!],
      },
      "bars[0].value: 3 is not a whole number of icons or a half more; with a unit of 4 it must be a multiple of 2",
    ],
    [
      {
        kind: "chart",
        style: "pictures",
        icon: "nature.star",
        unit: 3,
        bars: [{ label: "a", value: 4 }, two[1]!],
      },
      "bars[0].value: 4 is not a whole number of icons; with a unit of 3 it must be a multiple of 3",
    ],
    [
      {
        kind: "chart",
        style: "pictures",
        icon: "nature.star",
        bars: [{ label: "a", value: 9 }, two[1]!],
      },
      "bars[0].value: 9 needs 9 icons; at most 8 fit in a column: use a larger unit",
    ],
    [
      {
        kind: "chart",
        style: "pictures",
        horizontal: true,
        icon: "nature.star",
        unit: 2,
        bars: [{ label: "a", value: 21 }, two[1]!],
      },
      "bars[0].value: 21 needs 11 icons; at most 10 fit in a row",
    ],
    [
      { kind: "chart", style: "pictures", icon: "nature.star", bars: many(8, "Wednesday") },
      'bars[0].label: "Wednesday" is too wide for a column when there are 8',
    ],
    [{ kind: "chart", bars: two, legend: true }, "scene.legend: not a member of this kind"],
    [
      { kind: "chart", bars: [{ label: "a", value: 1, size: 2 }, two[1]!] },
      "bars[0].size: not a member of this kind",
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

test("every example passes check, keeps within 640 pixels, and gives the same bytes twice", () => {
  const read = (folder: string) =>
    JSON.parse(
      readFileSync(resolve(import.meta.dirname, `../examples/${folder}/chart.json`), "utf8"),
    ) as Obj[];
  const scenes = read("scenes");
  const grades = read("grades");
  assert.equal(scenes.length, 11);
  assert.equal(grades.length, scenes.length);
  for (const [i, scene] of scenes.entries()) {
    const { svg, width } = draw(scene);
    assert.ok(width <= 640, `example ${i + 1}: ${width} wide`);
    assert.equal(svg, draw(structuredClone(scene)).svg, `example ${i + 1}`);
    assert.ok(chart.describe(scene).length > 40);
    const g = grades[i]!;
    assert.ok(Number.isInteger(g.grade) && (g.grade as number) >= 1 && (g.grade as number) <= 6);
    assert.ok(String(g.why).split(" ").length <= 12, `grade ${i + 1}: why too long`);
  }
});
