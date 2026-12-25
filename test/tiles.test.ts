import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { noto, symbolOf } from "../src/emoji.ts";
import type { Kind } from "../src/kind.ts";
import { tiles } from "../src/kinds/tiles.ts";
import { Tongue } from "../src/lang.ts";
import { Pen, textWidth } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { render } from "../src/render.ts";
import { drawnWords, examples, latin, uses } from "./uses.ts";

const emoji = noto;

/** paint checks and draws a scene of a kind the way render does. */
function paint(kind: Kind, scene: Obj): string {
  const problems: string[] = [];
  kind.check(scene, problems);
  assert.deepEqual(problems, []);
  const pen = new Pen();
  const { width, height } = kind.draw(scene, pen);
  assert.ok(width <= 660, `width ${width}`);
  const defs = [...pen.codes].map((c) => symbolOf(c, emoji(c))).join("");
  return `<svg viewBox="0 0 ${width} ${height}"><defs>${defs}</defs>${pen.markup()}</svg>`;
}

function refuse(scene: Obj): string[] {
  const problems: string[] = [];
  tiles.check(scene, problems);
  return problems;
}

/** faces counts the tiles drawn whole; dashed counts the missing ones. */
const faces = (svg: string) => (svg.match(/<path d="[^"]*" fill="#[0-9a-f]{6}"\/>/g) ?? []).length;
const dashed = (svg: string) => svg.split('stroke-dasharray="6 5"').length - 1;
const links = (svg: string) =>
  (svg.match(/fill="none" stroke="#1d2433" stroke-width="(?!2\.5")/g) ?? []).length;

const link = { from: "top", to: "left", color: "red" };

test("every example scene passes the check and draws", () => {
  const scenes = JSON.parse(
    readFileSync(resolve(import.meta.dirname, "../examples/scenes/tiles.json"), "utf8"),
  ) as Obj[];
  assert.ok(scenes.length >= 12);
  for (const scene of scenes) paint(tiles, scene);
});

test("the picture holds exactly the tiles of the scene, whole or missing", () => {
  for (const shape of ["square", "hexagon"]) {
    for (const k of [1, 4, 7, 13, 24]) {
      const list = Array.from({ length: k }, (_, i) =>
        i % 5 === 4 ? { ask: true } : { fill: "blue" },
      );
      const svg = paint(tiles, { kind: "tiles", shape, layout: "grid", columns: 5, tiles: list });
      const asked = list.filter((t) => "ask" in t).length;
      assert.equal(faces(svg), k - asked, `${shape} ${k}`);
      assert.equal(dashed(svg), asked, `${shape} ${k} asked`);
    }
  }
  const ring = paint(tiles, {
    kind: "tiles",
    shape: "square",
    layout: "ring",
    columns: 5,
    rows: 4,
    tiles: Array.from({ length: 14 }, () => ({ fill: "red" })),
  });
  assert.equal(faces(ring), 14);
});

test("lines, dots and things are drawn as many as the tile says", () => {
  const svg = paint(tiles, {
    kind: "tiles",
    shape: "hexagon",
    layout: "row",
    tiles: [
      {
        links: [
          { from: "top-right", to: "left", color: "red" },
          { from: "right", to: "bottom-left", color: "blue" },
          { from: "bottom-right", to: "top-left", color: "green", straight: true },
        ],
      },
      { dots: { count: 7 } },
      { thing: "fruit.pear" },
    ],
  });
  assert.equal(links(svg), 3);
  assert.equal(svg.split("<circle").length - 1, 7);
  assert.equal(uses(svg, "1f350"), 1);
});

test("a turned tile is exactly the tile whose pattern sits a step on", () => {
  const one = (tile: Obj, shape = "square") =>
    paint(tiles, { kind: "tiles", shape, layout: "row", tiles: [tile] });
  assert.equal(
    one({ turn: 1, links: [link] }),
    one({ links: [{ ...link, from: "right", to: "top" }] }),
  );
  assert.equal(
    one({ turn: 2, parts: [{ part: "quarter", color: "blue" }] }),
    one({ parts: [{ part: "quarter", color: "blue", at: 2 }] }),
  );
  assert.equal(
    one({ turn: 3, parts: [{ part: "corner", color: "blue", at: 1 }] }),
    one({ parts: [{ part: "corner", color: "blue" }] }),
  );
  const hex = { from: "top-right", to: "bottom-right", color: "red" };
  assert.equal(
    one({ turn: 4, links: [hex] }, "hexagon"),
    one({ links: [{ ...hex, from: "left", to: "top-right" }] }, "hexagon"),
  );
  assert.equal(
    one({ turn: 2, parts: [{ part: "third", color: "red", at: 5 }] }, "hexagon"),
    one({ parts: [{ part: "third", color: "red", at: 1 }] }, "hexagon"),
  );
});

test("the words say every tile, as it is seen", () => {
  const words = tiles.describe({
    kind: "tiles",
    shape: "square",
    layout: "row",
    apart: true,
    tiles: [
      { turn: 1, links: [link], label: "A" },
      { dots: { count: 3, color: "red" }, label: "B" },
      { ask: true, label: "C" },
    ],
  });
  assert.match(words, /^A row of 3 square tiles, apart/);
  assert.match(words, /Tile A: white, with a red arc joining the right and top edges\./);
  assert.match(words, /Tile B: white, with 3 red dots\./);
  assert.match(words, /Tile C: a question mark\./);
});

test("a label of four digits stands clear of its neighbours and reads on a phone", () => {
  const numbers = Array.from({ length: 8 }, (_, i) => ({ label: String(2593 + i) }));
  for (const shape of ["square", "hexagon"])
    for (const apart of [false, true])
      for (const sheet of ["wide", "narrow"] as const) {
        const scene = { kind: "tiles", shape, layout: "row", apart, tiles: numbers };
        const { svg, width } = render(scene, noto, { sheet });
        const at = [...svg.matchAll(/<text x="([\d.]+)"[^>]*font-size="([\d.]+)"[^>]*>(\d{4})</g)];
        assert.equal(at.length, 8);
        const size = Number(at[0]![2]);
        assert.ok(size * Math.min(1, 358 / width) >= 9, `${shape} ${width}`);
        for (const [i, label] of at.slice(1).entries())
          assert.ok(Number(label[1]) - Number(at[i]![1]) >= textWidth(label[3]!, size) + 8);
      }
  const five = { kind: "tiles", shape: "square", layout: "row", tiles: [{ label: "10000" }] };
  assert.deepEqual(refuse(five), ["tiles[0].label: at most 4 characters"]);
});

test("one tile alone is one tile in its words", () => {
  const one = { kind: "tiles", shape: "square", layout: "row", tiles: [{ fill: "blue" }] };
  assert.match(tiles.describe(one), /^One square tile: /);
  assert.match(tiles.describe(one, new Tongue("ru")), /^Одна квадратная плитка: /);
});

test("every limit refuses with its path", () => {
  const row = (list: unknown[], more: Obj = {}) => ({
    kind: "tiles",
    shape: "square",
    layout: "row",
    tiles: list,
    ...more,
  });
  assert.deepEqual(refuse(row(Array.from({ length: 9 }, () => ({})))), [
    "tiles: must hold at most 8",
  ]);
  assert.deepEqual(refuse(row([{ turn: 4 }])), ["tiles[0].turn: must be from 0 to 3"]);
  assert.deepEqual(refuse({ ...row([{ turn: 6 }]), shape: "hexagon" }), [
    "tiles[0].turn: must be from 0 to 5",
  ]);
  assert.deepEqual(
    refuse(row([{ links: [link, { from: "left", to: "bottom", color: "blue" }] }])),
    ["tiles[0].links[1].from: the left edge already has a line"],
  );
  assert.deepEqual(refuse(row([{ links: [{ from: "top", to: "top", color: "red" }] }])), [
    "tiles[0].links[0].to: the top edge already has a line",
    "tiles[0].links[0].to: a line joins two different edges",
  ]);
  assert.match(
    refuse({ ...row([{ links: [link] }]), shape: "hexagon" })[0]!,
    /^tiles\[0\]\.links\[0\]\.from: must be one of top-right/,
  );
  assert.deepEqual(refuse(row([{ dots: { count: 10 } }])), [
    "tiles[0].dots.count: must be from 1 to 9",
  ]);
  assert.deepEqual(refuse(row([{ dots: { count: 2 }, thing: "fruit.pear" }])), [
    "tiles[0].thing: a tile holds dots or a thing, not both",
  ]);
  assert.deepEqual(refuse(row([{ ask: true, fill: "red" }])), [
    "tiles[0].fill: a tile that is ask or empty has no pattern",
  ]);
  assert.deepEqual(refuse(row([{ parts: [{ part: "third", color: "red" }] }])), [
    "tiles[0].parts[0].part: must be one of half, diagonal, quarter, wedge, corner",
  ]);
  assert.deepEqual(
    refuse(row([{ fill: "teal" }]))[0]?.startsWith("tiles[0].fill: must be a colour"),
    true,
  );
  assert.deepEqual(refuse({ ...row([{ label: "A" }]), layout: "grid" }), [
    "tiles[0].label: a label goes only under a row",
  ]);
  assert.deepEqual(refuse({ ...row(Array.from({ length: 7 }, () => ({}))), layout: "ring" }), [
    "tiles: a ring of 3 by 3 squares holds exactly 8, clockwise from the top left",
  ]);
  assert.deepEqual(
    refuse({
      ...row(Array.from({ length: 6 }, () => ({}))),
      shape: "hexagon",
      layout: "ring",
      columns: 3,
    }),
    ["columns: a ring of hexagons is always 6 round one"],
  );
  assert.deepEqual(
    refuse({ ...row(Array.from({ length: 21 }, () => ({}))), layout: "grid", columns: 3 }),
    ["tiles: a grid holds at most 6 rows"],
  );
  assert.deepEqual(refuse({ ...row([{}]), centre: {} }), ["centre: only a ring has a centre"]);
  assert.deepEqual(refuse({ ...row([{}]), colour: "red" }), [
    "scene.colour: not a member of this kind",
  ]);
});

const tilesRu: Obj[] = [
  {
    kind: "tiles",
    shape: "square",
    layout: "row",
    apart: true,
    tiles: [
      { fill: "yellow", dots: { count: 3, color: "red" }, label: "A" },
      { thing: "fruit.pear", turn: 1, label: "B" },
      { thing: "animal.turtle", turn: 2 },
      { thing: { ball: "blue" }, turn: 3 },
      {
        parts: [
          { part: "half", color: "red" },
          { part: "diagonal", color: "blue", at: 1 },
        ],
      },
      {
        parts: [
          { part: "quarter", color: "green" },
          { part: "wedge", color: "orange", at: 2 },
          { part: "corner", color: "pink", at: 3 },
        ],
      },
      {
        links: [
          { from: "top", to: "bottom", color: "blue" },
          { from: "left", to: "right", color: "red", straight: true },
        ],
      },
      { ask: true },
    ],
  },
  {
    kind: "tiles",
    shape: "square",
    layout: "row",
    tiles: [{ links: [{ from: "top", to: "right", color: "green" }], turn: 1 }, { empty: true }],
  },
  {
    kind: "tiles",
    shape: "hexagon",
    layout: "grid",
    columns: 2,
    tiles: [
      { parts: [{ part: "wedge", color: "red" }] },
      { parts: [{ part: "third", color: "blue", at: 1 }], turn: 1 },
      { parts: [{ part: "half", color: "green" }] },
      {
        links: [
          { from: "top-right", to: "bottom-left", color: "red" },
          { from: "right", to: "left", color: "blue" },
        ],
      },
      { thing: "fruit.apple", turn: 2 },
    ],
  },
  {
    kind: "tiles",
    shape: "square",
    layout: "ring",
    tiles: [
      { fill: "red" },
      { fill: "blue" },
      { fill: "red" },
      { fill: "blue" },
      { fill: "red" },
      { fill: "blue" },
      { fill: "red" },
      { ask: true },
    ],
    centre: { fill: "green" },
  },
  {
    kind: "tiles",
    shape: "hexagon",
    layout: "ring",
    apart: true,
    tiles: [
      { fill: "red" },
      { fill: "blue" },
      { fill: "red" },
      { fill: "blue" },
      { fill: "red" },
      { ask: true },
    ],
    centre: { empty: true },
  },
];

test("the words of tiles in Russian say every tile, its parts, lines, dots and things, as seen", () => {
  const said = [
    "Ряд: 8 квадратных плиток, на расстоянии друг от друга, слева направо. Плитка A: жёлтая, на ней: 3 красные точки. Плитка B: белая, на ней: груша, повёрнутая на четверть оборота по часовой стрелке. Плитка 3: белая, на ней: черепаха, перевёрнутая вверх ногами. Плитка 4: белая, на ней: синий шарик, повёрнутый на четверть оборота против часовой стрелки. Плитка 5: белая, на ней: красная верхняя половина; синяя верхняя правая половина, отрезанная по диагонали. Плитка 6: белая, на ней: зелёная верхняя левая четверть; оранжевый треугольник от центра к нижней стороне; розовая четверть круга в нижнем левом углу. Плитка 7: белая, на ней: синяя линия, соединяющая верхнюю и нижнюю стороны; красная линия, соединяющая левую и правую стороны. Плитка 8: знак вопроса.",
    "Ряд: 2 квадратные плитки, вплотную, слева направо. Плитка 1: белая, на ней: зелёная дуга, соединяющая правую и нижнюю стороны. Плитка 2: пустое место.",
    "Сетка: 5 шестиугольных плиток, вплотную, 3 ряда, до 2 плиток в ряду (каждый второй ряд сдвинут на полплитки вправо), по рядам, начиная слева сверху. Ряд 1, плитка 1: белая, на ней: красный клин у верхней правой стороны. Ряд 1, плитка 2: белая, на ней: синяя треть у нижней правой и нижней левой сторон. Ряд 2, плитка 1: белая, на ней: зелёная половина вдоль верхней правой, правой и нижней правой сторон. Ряд 2, плитка 2: белая, на ней: красная линия, соединяющая верхнюю правую и нижнюю левую стороны; синяя линия, соединяющая правую и левую стороны. Ряд 3, плитка 1: белая, на ней: яблоко, повёрнутое на 120 градусов по часовой стрелке.",
    "Кольцо: 8 квадратных плиток по краю квадрата 3 на 3, вплотную, по часовой стрелке, начиная слева сверху. Плитка 1: красная, без узора. Плитка 2: синяя, без узора. Плитка 3: красная, без узора. Плитка 4: синяя, без узора. Плитка 5: красная, без узора. Плитка 6: синяя, без узора. Плитка 7: красная, без узора. Плитка 8: знак вопроса. В середине: зелёная, без узора.",
    "Кольцо: 6 шестиугольных плиток вокруг места в середине, на расстоянии друг от друга, по часовой стрелке, начиная слева сверху. Плитка 1: красная, без узора. Плитка 2: синяя, без узора. Плитка 3: красная, без узора. Плитка 4: синяя, без узора. Плитка 5: красная, без узора. Плитка 6: знак вопроса. В середине: пустое место.",
  ];
  tilesRu.forEach((scene, i) => {
    assert.deepEqual(refuse(scene), [], `scene ${i + 1}`);
    assert.equal(tiles.describe(scene, new Tongue("ru")), said[i], `scene ${i + 1}`);
  });
});

test("every example of tiles has its words in Russian, and a label is drawn in the language", () => {
  for (const [i, scene] of examples("tiles").entries()) {
    const ru = render(scene, noto, { lang: "ru" });
    assert.deepEqual(latin(ru.alt), [], `example ${i + 1}`);
    assert.deepEqual(latin(drawnWords(ru.svg).join(" ")), [], `example ${i + 1}`);
  }
  const sun = {
    kind: "tiles",
    shape: "square",
    layout: "row",
    tiles: [{ fill: "yellow", label: "Sun" }, { ask: true }],
  };
  const ru = render(sun, noto, { lang: "ru", texts: { Sun: "Солнце" } });
  assert.deepEqual(drawnWords(ru.svg), ["?", "Солнце"]);
  assert.match(ru.alt, /Плитка Солнце: жёлтая, без узора\./);
  assert.deepEqual(drawnWords(render(sun, noto).svg), ["?", "Sun"]);
});
