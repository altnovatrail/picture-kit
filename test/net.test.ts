import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import { net } from "../src/kinds/net.ts";
import { Tongue } from "../src/lang.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { check as checkIn, render } from "../src/render.ts";
import { drawnWords, examples, latin } from "./uses.ts";

function check(scene: Obj): string[] {
  const problems: string[] = [];
  net.check(scene, problems);
  return problems;
}

function draw(scene: Obj): string {
  assert.deepEqual(check(scene), []);
  const pen = new Pen();
  const { width } = net.draw(scene, pen);
  assert.ok(width <= 640, `width ${width}`);
  return pen.markup();
}

const blank = Array.from({ length: 6 }, () => ({}));
const one = (rows: string[], faces: Obj[] = blank, more: Obj = {}): Obj => ({
  kind: "net",
  nets: [{ rows, faces, ...more }],
});

/** The 11 nets of a cube. */
const elevenNets = [
  ["#...", "####", "#..."],
  ["#...", "####", ".#.."],
  ["#...", "####", "..#."],
  ["#...", "####", "...#"],
  [".#..", "####", ".#.."],
  [".#..", "####", "..#."],
  ["##..", ".###", ".#.."],
  ["##..", ".###", "..#."],
  ["##..", ".###", "...#"],
  ["##..", ".##.", "..##"],
  ["###..", "..###"],
];

test("each of the 11 nets passes, turned and mirrored too, and draws six squares", () => {
  const turn = (rows: string[]) =>
    [...rows[0]!].map((_, c) =>
      rows
        .map((r) => r[c])
        .reverse()
        .join(""),
    );
  const mirror = (rows: string[]) => rows.map((r) => [...r].reverse().join(""));
  for (const rows of elevenNets) {
    let r = rows;
    for (let k = 0; k < 4; k++) {
      for (const shape of [r, mirror(r)]) {
        const svg = draw(one(shape));
        assert.equal(svg.split("<rect").length - 1, 6, shape.join("/"));
      }
      r = turn(r);
    }
  }
});

test("shapes that do not fold into a cube are refused", () => {
  for (const rows of [
    ["##..", "##..", "##.."],
    ["#####", "#...."],
    ["######"],
    ["###", "###"],
    ["#....", "#####"],
    ["##..", ".##.", ".##."],
  ])
    assert.deepEqual(
      check(one(rows)),
      ["nets[0].rows: these 6 squares do not fold into a cube; use one of the 11 nets of a cube"],
      rows.join("/"),
    );
  assert.deepEqual(check(one(["###", "...", "###"])), [
    "nets[0].rows: the squares must hold together edge to edge",
  ]);
  assert.deepEqual(check(one(["#...", "###.", "#..."])), [
    'nets[0].rows: must hold exactly 6 squares "#", not 5',
  ]);
  assert.deepEqual(check(one(["#...", "#x##", "#..."])), [
    'nets[0].rows[1]: must be 1 to 6 of "#" (a square) and "." (none)',
  ]);
});

test("faces show exactly their pips, things and question marks", () => {
  const scene = one(
    [".#..", "####", ".#.."],
    [{ pips: 1 }, { pips: 2 }, { pips: 3 }, { pips: 5 }, { pips: 4 }, { pips: 6 }],
    { standard: true },
  );
  assert.equal(draw(scene).split("<circle").length - 1, 21);
  assert.match(net.describe(scene), /1\) white with 1 dot; 2\) white with 2 dots/);
  const stickers = one(
    ["#...", "####", "#..."],
    [
      { thing: "animal.cat" },
      { thing: "animal.cat" },
      { thing: "fruit.pear" },
      { color: "red" },
      { ask: true },
      { text: "7", color: "blue" },
    ],
  );
  const svg = draw(stickers);
  assert.equal(svg.split('href="#e1f408"').length - 1, 2);
  assert.equal(svg.split('href="#e1f350"').length - 1, 1);
  assert.equal(svg.split(">?</text>").length - 1, 1);
  assert.match(
    net.describe(stickers),
    /row 1: column 1; row 2: columns 1, 2, 3, 4; row 3: column 1/,
  );
  assert.match(
    net.describe(stickers),
    /4\) red, blank; 5\) white with a question mark; 6\) blue with "7"/,
  );
});

test("invalid faces and every limit refuse with their paths", () => {
  const cross = [".#..", "####", ".#.."];
  const cases: [Obj, string][] = [
    [one(cross, blank.slice(0, 5)), "nets[0].faces: must hold at least 6"],
    [one(cross, [...blank, {}]), "nets[0].faces: must hold at most 6"],
    [one(cross, [{ pips: 7 }, ...blank.slice(1)]), "nets[0].faces[0].pips: must be from 1 to 6"],
    [
      one(cross, [{ pips: 2, text: "2" }, ...blank.slice(1)]),
      "nets[0].faces[0]: carries at most one of pips, text, thing, ask, not pips and text",
    ],
    [
      one(cross, [{ text: "1234" }, ...blank.slice(1)]),
      "nets[0].faces[0].text: at most 3 characters",
    ],
    [
      one(cross, [{ color: "teal" }, ...blank.slice(1)]),
      "nets[0].faces[0].color: must be a colour: red, orange, yellow, green, blue, purple, pink, brown, gray, white, black",
    ],
    [
      one(cross, [{ thing: "fruit.durian" }, ...blank.slice(1)]),
      'nets[0].faces[0].thing: "fruit.durian" is not an object of the list',
    ],
    [
      one(cross, [{ pips: 1 }, { pips: 2 }, { pips: 3 }, { pips: 4 }, { pips: 5 }, { pips: 6 }], {
        standard: true,
      }),
      "nets[0].faces[3].pips: it folds opposite faces[1], and 2 + 4 is not 7",
    ],
    [
      one(cross, [{ pips: 1 }, { pips: 2 }, {}, { pips: 5 }, { pips: 4 }, { pips: 6 }], {
        standard: true,
      }),
      "nets[0].faces[2]: with standard, every face has pips or ask",
    ],
    [one(cross, blank, { label: "far too long" }), "nets[0].label: at most 10 characters"],
    [one(["#", "#", "#", "#", "#", "#", "#"]), "nets[0].rows: must hold at most 6"],
    [
      { kind: "net", nets: Array.from({ length: 5 }, () => ({ rows: cross, faces: blank })) },
      "nets: must hold at most 4",
    ],
    [
      {
        kind: "net",
        nets: Array.from({ length: 4 }, () => ({ rows: ["###..", "..###"], faces: blank })),
      },
      "nets: too wide to draw side by side with squares of at least 34 pixels; use fewer nets, or nets of fewer columns",
    ],
  ];
  for (const [scene, problem] of cases)
    assert.ok(check(scene).includes(problem), `${problem}\n got ${check(scene).join("\n")}`);
});

test("the examples pass the check and draw", () => {
  const scenes = JSON.parse(
    readFileSync(resolve(import.meta.dirname, "../examples/scenes/net.json"), "utf8"),
  ) as Obj[];
  assert.ok(scenes.length >= 8);
  for (const scene of scenes) draw(scene);
});

test("with maybe, six squares that hold together pass though they may not fold, and never with standard", () => {
  const maybe = { maybe: true };
  for (const rows of [
    ["###", "###"],
    ["######"],
    ["##.", ".#.", "###"],
    ["##..", ".##.", "..##"],
  ]) {
    assert.equal(draw(one(rows, blank, maybe)).split("<rect").length - 1, 6);
    assert.match(net.describe(one(rows, blank, maybe)), /^A shape of 6 squares in /);
  }
  assert.deepEqual(check(one(["###", "...", "###"], blank, maybe)), [
    "nets[0].rows: the squares must hold together edge to edge",
  ]);
  assert.deepEqual(check(one(["###", "##."], blank, maybe)), [
    'nets[0].rows: must hold exactly 6 squares "#", not 5',
  ]);
  assert.deepEqual(check(one(["#...", "####", "#..."], blank, { maybe: false })), [
    "nets[0].maybe: must be true",
  ]);
  const dots = [1, 2, 3, 5, 4, 6].map((pips) => ({ pips }));
  assert.deepEqual(check(one([".#..", "####", ".#.."], dots, { maybe: true, standard: true })), [
    "nets[0].maybe: does not go with standard, for a shape that may not fold has no opposite faces",
  ]);
  // The picture is that of the same net without maybe: only its words change.
  const cross = [".#..", "####", ".#.."];
  assert.equal(draw(one(cross, blank, maybe)), draw(one(cross)));
});

test("the words of maybe say a shape, and never whether it folds", () => {
  assert.equal(
    net.describe(one(["######"], blank, { maybe: true })),
    "A shape of 6 squares in 1 row (row 1: columns 1, 2, 3, 4, 5, 6). The squares in reading order, left to right and row by row: 1) white, blank; 2) white, blank; 3) white, blank; 4) white, blank; 5) white, blank; 6) white, blank.",
  );
  const pair = {
    kind: "net",
    nets: [
      { rows: ["###", "###"], faces: blank, maybe: true, label: "A" },
      { rows: ["##..", ".##.", "..##"], faces: blank },
    ],
  };
  assert.match(
    net.describe(pair),
    /^2 shapes of 6 squares, side by side\. Shape A: 6 squares in 2 rows .* Shape 2, a net of a cube: 6 squares in 3 rows /,
  );
  assert.match(
    net.describe(pair, new Tongue("ru")),
    /^2 фигуры из 6 квадратов, лежат рядом\. Фигура A: 6 квадратов в 2 рядах .* Фигура 2, развёртка кубика: 6 квадратов в 3 рядах /,
  );
});

test("the words of nets in Russian give the places of the squares and what each carries", () => {
  const ru = new Tongue("ru", { cat: "кот", left: "слева" });
  const things = ["nature.star", "fruit.apple", "nature.sun", "nature.cloud", "nature.moon"];
  assert.equal(
    net.describe(
      one(
        ["#...", "####", "..#."],
        [...things, "nature.tulip"].map((thing) => ({ thing })),
      ),
      ru,
    ),
    "Развёртка кубика: 6 квадратов в 3 рядах (ряд 1: место 1; ряд 2: места 1, 2, 3, 4; ряд 3: место 3). Квадраты по порядку, слева направо и ряд за рядом: 1) белый, на нём звёздочка; 2) белый, на нём яблоко; 3) белый, на нём солнце; 4) белый, на нём облако; 5) белый, на нём луна; 6) белый, на нём тюльпан.",
  );
  assert.equal(
    net.describe(one(["###", "###"], blank, { maybe: true }), ru),
    "Фигура из 6 квадратов в 2 рядах (ряд 1: места 1, 2, 3; ряд 2: места 1, 2, 3). Квадраты по порядку, слева направо и ряд за рядом: 1) белый, пустой; 2) белый, пустой; 3) белый, пустой; 4) белый, пустой; 5) белый, пустой; 6) белый, пустой.",
  );
  assert.match(
    net.describe(one(["######"], blank, { maybe: true }), ru),
    /^Фигура из 6 квадратов в 1 ряду \(ряд 1: места 1, 2, 3, 4, 5, 6\)/,
  );
  const cross = [".#..", "####", ".#.."];
  const dots = [1, 2, 3, 5, 4].map((pips) => ({ pips }));
  assert.equal(
    net.describe(
      {
        kind: "net",
        nets: [
          { rows: cross, faces: [...dots, { ask: true }], standard: true, label: "A" },
          {
            rows: cross,
            faces: [{ color: "red" }, { color: "blue", text: "cat" }, { text: "7" }, {}, {}, {}],
            label: "left",
          },
          { rows: cross, faces: blank },
        ],
      },
      ru,
    ),
    "3 развёртки кубика, лежат рядом. Развёртка A: 6 квадратов в 3 рядах (ряд 1: место 2; ряд 2: места 1, 2, 3, 4; ряд 3: место 2). Квадраты по порядку, слева направо и ряд за рядом: 1) белый, на нём 1 точка; 2) белый, на нём 2 точки; 3) белый, на нём 3 точки; 4) белый, на нём 5 точек; 5) белый, на нём 4 точки; 6) белый, на нём знак вопроса. Кубик обычный: на противоположных гранях вместе 7 точек. Слева: 6 квадратов в 3 рядах (ряд 1: место 2; ряд 2: места 1, 2, 3, 4; ряд 3: место 2). Квадраты по порядку, слева направо и ряд за рядом: 1) красный, пустой; 2) синий, на нём «кот»; 3) белый, на нём «7»; 4) белый, пустой; 5) белый, пустой; 6) белый, пустой. Развёртка 3: 6 квадратов в 3 рядах (ряд 1: место 2; ряд 2: места 1, 2, 3, 4; ряд 3: место 2). Квадраты по порядку, слева направо и ряд за рядом: 1) белый, пустой; 2) белый, пустой; 3) белый, пустой; 4) белый, пустой; 5) белый, пустой; 6) белый, пустой.",
  );
});

test("every example of nets has its words in Russian, its texts and labels drawn in Russian", () => {
  for (const [i, scene] of examples("net").entries()) {
    const ru = render(scene, noto, { lang: "ru" });
    assert.deepEqual(latin(ru.alt), [], `example ${i + 1}`);
    assert.deepEqual(latin(drawnWords(ru.svg).join(" ")), [], `example ${i + 1}`);
  }
  const cat = one([".#..", "####", ".#.."], [{ text: "cat" }, ...blank.slice(1)], {
    label: "back",
  });
  const said = render(cat, noto, { lang: "ru", texts: { cat: "кот", back: "сзади" } });
  assert.deepEqual(drawnWords(said.svg), ["кот", "сзади"]);
  assert.deepEqual(checkIn(cat, { lang: "ru", texts: { cat: "котёнок", back: "сзади" } }), [
    'nets: "котёнок", the words of "cat" in ru, are too long for a square',
  ]);
  const four = {
    kind: "net",
    nets: Array.from({ length: 4 }, () => ({
      rows: [".#.", "###", ".#.", ".#."],
      faces: blank,
      label: "first",
    })),
  };
  const named = (words: string) => ({ lang: "ru", texts: { first: words } }) as const;
  assert.deepEqual(checkIn(four, named("первая")), []);
  assert.deepEqual(checkIn(four, named("развёртка с длинной подписью")), [
    "nets: the labels in ru are too long to stand side by side; use shorter words",
  ]);
});
