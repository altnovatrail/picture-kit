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
  ...["balance", "bars", "blocks", "chess", "graph", "groups", "growth", "map", "motion"],
  ...["pie", "pieces", "plane", "pyramid", "rects", "signs", "tanks", "timeline", "tournament"],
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
  for (const kind of ["bars", "graph", "groups", "pie", "pieces", "plane", "pyramid", "tournament"])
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
