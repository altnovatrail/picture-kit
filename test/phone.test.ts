import assert from "node:assert/strict";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import { kinds } from "../src/kinds/index.ts";
import { type Say, type Sheet, tongueOf } from "../src/lang.ts";
import { Pen } from "../src/pen.ts";
import { check, describe, render } from "../src/render.ts";
import { examples } from "./uses.ts";

/** A phone shows a picture of a statement at most this wide, in CSS pixels, and at most this much of its own size. */
const shown = 255;
const most = 0.8;
/** The least size, in CSS pixels, at which a child reads a word there. */
const legible = 9;

const phone: Say = { sheet: "phone" };
const phoneOf = (scene: unknown) => render(scene, noto, phone);
const narrowOf = (scene: unknown) => render(scene, noto, { sheet: "narrow" });

/** leastOf is the smallest word of a scene's picture as a phone shows it. */
function leastOf(scene: unknown, sheet: Sheet, say: Say = {}): number {
  const pen = new Pen(new Set(), tongueOf({ ...say, sheet }));
  const typed = scene as { kind: string };
  const size = kinds.find((k) => k.kind === typed.kind)!.draw(typed, pen);
  return pen.least * Math.min(shown / size.width, most);
}

/** The words of a picture, their heights and whether they are turned to read upwards. */
const labels = (svg: string) =>
  [...svg.matchAll(/(rotate\(-90\)">)?<text\b([^>]*)>([^<]*)/g)].map(([, turn, attrs, words]) => ({
    words: words!,
    y: Number(/ y="([-\d.]+)"/.exec(attrs!)?.[1]),
    turned: turn !== undefined,
  }));

/** The kinds that draw for a phone otherwise than for a narrow sheet. */
const drawnForPhones = [
  ...["balance", "bars", "blocks", "chess", "cut", "graph", "groups", "growth", "map"],
  ...[
    "motion",
    "numberline",
    "pie",
    "pieces",
    "plane",
    "pyramid",
    "rects",
    "shade",
    "signs",
    "tanks",
  ],
  ...["timeline", "tournament"],
];

test("every example is drawn on a phone's sheet, and is said there as on a narrow one", () => {
  for (const { kind } of kinds)
    examples(kind).forEach((scene, i) => {
      const at = `${kind} ${i + 1}`;
      assert.deepEqual(check(scene, phone), [], at);
      assert.equal(describe(scene, phone), describe(scene, { sheet: "narrow" }), at);
    });
});

test("a kind that does not draw for phones gives there what it gives on a narrow sheet", () => {
  for (const { kind } of kinds) {
    // Options hold pictures of the kinds that do.
    if (drawnForPhones.includes(kind) || kind === "choices") continue;
    examples(kind).forEach((scene, i) => {
      assert.equal(phoneOf(scene).svg, narrowOf(scene).svg, `${kind} ${i + 1}`);
    });
  }
});

test("on a phone's sheet no small word gets smaller, and most kinds keep every word legible", () => {
  for (const kind of drawnForPhones)
    examples(kind).forEach((scene, i) => {
      const least = Math.min(leastOf(scene, "narrow"), 8);
      assert.ok(leastOf(scene, "phone") >= least - 0.01, `${kind} ${i + 1}`);
    });
  for (const kind of [
    "bars",
    "graph",
    "groups",
    "numberline",
    "pie",
    "pieces",
    "plane",
    "pyramid",
    "tournament",
  ])
    examples(kind).forEach((scene, i) => {
      // One chart's own slices are too thin for larger numbers.
      if (kind === "pie" && i === 12) return;
      assert.ok(leastOf(scene, "phone") >= legible, `${kind} ${i + 1}`);
    });
});

/** Three shelves, books moved from the first to the third and from the third to the second. */
const shelves = {
  kind: "bars",
  bars: ["Shelf A", "Shelf B", "Shelf C"].map((label) => ({ label, parts: [{}] })),
  total: { bars: [0, 1, 2], label: 240 },
  moves: [
    { from: "Shelf A", to: "Shelf C", label: 15 },
    { from: "Shelf C", to: "Shelf B", label: 22 },
  ],
  after: {
    bars: [1, 3, 2].map((units, i) => ({
      label: `Shelf ${"ABC"[i]}`,
      parts: [{ units }],
    })),
  },
  facts: { values: [[55], [98], [87]], after: [[40], [120], [80]], moves: [15, 22] },
};

test("the moves between two pictures of bars go on in more rows on a phone's sheet alone", () => {
  const rows = (svg: string) =>
    new Set(
      labels(svg)
        .filter((l) => l.words.includes("→"))
        .map((l) => l.y),
    ).size;
  assert.deepEqual(check(shelves), []);
  assert.equal(rows(narrowOf(shelves).svg), 1);
  assert.equal(rows(phoneOf(shelves).svg), 2);
  assert.ok(phoneOf(shelves).width < narrowOf(shelves).width);
});

test("on a phone's sheet the guide of a brace leaves the number of a part whole", () => {
  const skaters = {
    kind: "bars",
    unit: "m",
    bars: [
      { label: "Signe", parts: [{ label: 3000 }] },
      { label: "Raj", parts: [{ label: 1800 }] },
    ],
    braces: [{ from: [1, 1], to: [0, 1], label: 1200 }],
    total: { bars: [0, 1], label: 4800 },
    facts: { values: [[3000], [1800]] },
  };
  /** The guide down from a brace over the bars, at its left end. */
  const guide = (svg: string) =>
    / d="([^"]*)"/.exec(/<path[^>]*class="guide"[^>]*>/.exec(svg)![0])![1]!;
  assert.equal(guide(narrowOf(skaters).svg).split("M").length - 1, 1);
  assert.equal(guide(phoneOf(skaters).svg).split("M").length - 1, 2);
});

test("a wide table of a tournament turns the names over its columns on a phone's sheet", () => {
  const names = ["Storks", "Moles", "Otters", "Toads", "Swans", "Goats"];
  const table = (teams: string[]) => ({
    kind: "tournament",
    rule: "3-1-0",
    show: "points",
    teams,
    cells: teams.map(() => teams.map(() => null)),
    points: teams.map((_, i) => (i === 0 ? "?" : null)),
  });
  const turned = (svg: string) => labels(svg).filter((l) => l.turned && names.includes(l.words));
  assert.equal(turned(narrowOf(table(names)).svg).length, 0);
  assert.equal(turned(phoneOf(table(names)).svg).length, names.length);
  assert.equal(turned(phoneOf(table(["A", "B", "C", "D"])).svg).length, 0);
});

test("the ticks of a long line of time stand on two lines on a phone's sheet", () => {
  const rides = {
    kind: "timeline",
    unit: "min",
    from: 0,
    to: 132,
    step: 12,
    rows: [
      { label: "Horses", thing: "animal.horse", first: 0, every: 48 },
      { label: "Camels", thing: "animal.camel", first: 0, every: 60 },
    ],
  };
  const ticks = (svg: string) =>
    new Set(
      labels(svg)
        .filter((l) => /^\d+$/.test(l.words))
        .map((l) => l.y),
    ).size;
  assert.deepEqual(check(rides), []);
  assert.deepEqual([ticks(narrowOf(rides).svg), ticks(phoneOf(rides).svg)], [1, 2]);
});

test("each of several things over a tank has its size over it on a phone's sheet", () => {
  const blocks = {
    kind: "tanks",
    tanks: [
      {
        size: [60, 25, 30],
        water: 12,
        drop: [
          { block: [25, 20, 27], color: "red" },
          { block: [20, 15, 10], color: "blue" },
        ],
      },
    ],
  };
  assert.ok(leastOf(blocks, "narrow") < legible);
  for (const say of [{}, { lang: "ru" }] as Say[])
    assert.ok(leastOf(blocks, "phone", say) >= legible, say.lang);
  assert.equal(describe(blocks, phone), describe(blocks));
});

/** A pane 40 by 60, its corners joined to a point of its right side, both its sides measured. */
const pane = {
  kind: "shade",
  frame: { rectangle: [40, 60] },
  points: [{ name: "E", on: ["B", "C"], at: "1/3" }],
  regions: [{ path: ["A", "E", "D"], color: "yellow" }],
  lengths: [
    { from: "D", to: "C", label: 40 },
    { from: "B", to: "C", label: 60 },
  ],
  unit: "cm",
};

test("a length keeps its label in every language and on every sheet", () => {
  assert.deepEqual(check(pane), []);
  for (const sheet of ["wide", "narrow", "phone"] as const)
    for (const lang of ["en", "ru"] as const) {
      const { svg } = render(pane, noto, { sheet, lang });
      const said = labels(svg).map((l) => l.words);
      const unit = lang === "ru" ? "см" : "cm";
      assert.deepEqual(said, [`40 ${unit}`, `60 ${unit}`], `${sheet} ${lang}`);
    }
});

test("a length whose unit finds no room in a language stands as its number, and the words say the unit", () => {
  const scene = { ...pane, unit: "el" };
  const texts = { el: "очень длинная старинная пядь" };
  assert.deepEqual(check(scene, { lang: "ru", texts }), []);
  const { svg, alt } = render(scene, noto, { lang: "ru", texts });
  const written = [...svg.matchAll(/<text[^>]*>([^<]*)/g)].map((m) => m[1]!);
  for (const { label } of scene.lengths) {
    const number = String(label);
    assert.ok(
      written.some((t) => t === number || t === `${number} ${texts.el}`),
      number,
    );
    assert.match(alt, new RegExp(`«${number} ${texts.el}»`));
  }
  assert.ok(written.some((t) => /^\d+$/.test(t)));
});

/** A cloth of 7 by 4 squares with a hole of three, and one whose gap opens at its edge. */
const cloth = {
  kind: "cut",
  cells: ["#######", "##...##", "#######", "#######"],
  target: ["#####", "#####", "#####", "#####", "#####"],
};

test("on a phone's sheet a figure with a hole is tinted, so that the hole is no part of it", () => {
  const fills = (svg: string) =>
    new Set([...svg.matchAll(/fill="(#[^"]*)" class="square"/g)].map((m) => m[1]));
  assert.ok(fills(narrowOf(cloth).svg).has("#ffffff"));
  assert.equal(fills(phoneOf(cloth).svg).size, 1);
  assert.ok(!fills(phoneOf(cloth).svg).has("#ffffff"));
  const open = { kind: "cut", cells: ["##...##", "#######"] };
  assert.equal(phoneOf(open).svg, narrowOf(open).svg);
});

test("on a phone's sheet the ticks of two squares side by side do not stand together like =", () => {
  const quilt = {
    kind: "rects",
    unit: "cm",
    parts: [
      { at: [0, 0, 3, 3], area: 196, square: true, fill: "orange" },
      { at: [3, 1, 2, 2], area: 64, square: true, fill: "blue" },
      { at: [0, 3, 5, 5], square: true, fill: "green" },
    ],
    marks: [{ from: [0, 0], to: [0, 8], length: "?" }],
    facts: { widths: [5, 5, 4, 4, 4], heights: [6, 4, 4, 5, 5, 4, 4, 4] },
  };
  assert.deepEqual(check(quilt), []);
  /** The ticks across the sides that run down, each by its place across and down. */
  const across = [...phoneOf(quilt).svg.matchAll(/ d="([^"]*)"[^>]*class="tick"/g)].flatMap(
    ([, d]) =>
      [...d!.matchAll(/M([\d.]+) ([\d.]+)L([\d.]+) ([\d.]+)/g)]
        .filter((m) => m[2] === m[4])
        .map((m) => ({ x: Number(m[1]), y: Number(m[2]) })),
  );
  assert.equal(across.length, 6);
  for (const [i, a] of across.entries())
    for (const b of across.slice(0, i))
      if (Math.abs(a.x - b.x) < 0.1) assert.ok(Math.abs(a.y - b.y) >= 20, `${a.y} and ${b.y}`);
});

test("on a phone's sheet a weight is wider than its words", () => {
  const scene = {
    kind: "balance",
    scales: [{ left: ["fruit.pear"], right: [{ weight: "630 g" }], tilt: "level" }],
  };
  const body = (svg: string) => {
    const d = / d="M([\d.]+) [\d.]+L([\d.]+) [^"]*"[^>]*fill="#5d6676"/.exec(svg)!;
    return Number(d[2]) - Number(d[1]);
  };
  const size = Number(/font-size="([\d.]+)"[^>]*>630 g</.exec(phoneOf(scene).svg)![1]);
  assert.ok(body(phoneOf(scene).svg) > size * 2.66 + 4);
  assert.ok(body(phoneOf(scene).svg) > body(narrowOf(scene).svg));
});
