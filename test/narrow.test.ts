import assert from "node:assert/strict";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import { sizes } from "../src/kinds/containers.ts";
import { kinds } from "../src/kinds/index.ts";
import { type Say, type Sheet, sheets, Tongue, tongueOf } from "../src/lang.ts";
import { Pen, textWidth } from "../src/pen.ts";
import { check, describe, render, SceneError } from "../src/render.ts";
import { examples } from "./uses.ts";

/** The width a phone gives a picture, in CSS pixels, and the least size at which a word reads there. */
const phone = 358;
const legible = 9;

const narrow: Say = { sheet: "narrow" };
const wideOf = (scene: unknown) => render(scene, noto);
const narrowOf = (scene: unknown, say: Say = {}) => render(scene, noto, { ...say, ...narrow });

/** Where each label of a picture stands, nested pictures counted in. */
function labels(svg: string): { words: string; x: number; y: number }[] {
  const out: { words: string; x: number; y: number }[] = [];
  const at = [{ x: 0, y: 0, k: 1 }];
  for (const [, end, tag, attrs, self, words] of svg.matchAll(
    /<(\/?)(g|text)\b([^>]*?)(\/?)>([^<]*)/g,
  )) {
    const by = at.at(-1)!;
    if (tag === "text") {
      const place = / x="([-\d.]+)" y="([-\d.]+)"/.exec(attrs!);
      if (place)
        out.push({
          words: words!,
          x: by.x + by.k * Number(place[1]),
          y: by.y + by.k * Number(place[2]),
        });
    } else if (end) at.pop();
    else if (!self) {
      const move = /translate\(([-\d.]+)[ ,]([-\d.]+)\)/.exec(attrs!);
      const scale = /scale\(([\d.]+)\)/.exec(attrs!);
      at.push({
        x: by.x + by.k * Number(move?.[1] ?? 0),
        y: by.y + by.k * Number(move?.[2] ?? 0),
        k: by.k * Number(scale?.[1] ?? 1),
      });
    }
  }
  return out;
}

/** leastOf is the smallest label of a scene's picture as a phone shows it. */
function leastOf(scene: unknown, say: Say): number {
  const pen = new Pen(new Set(), tongueOf(say));
  const typed = scene as { kind: string };
  const size = kinds.find((k) => k.kind === typed.kind)!.draw(typed, pen);
  return pen.least * Math.min(1, phone / size.width);
}

test("a sheet the package does not know is refused, and a wide one is the default", () => {
  assert.deepEqual([...sheets], ["wide", "narrow", "phone"]);
  assert.equal(new Tongue().narrow, false);
  assert.deepEqual([tongueOf(narrow).narrow, tongueOf(narrow).phone], [true, false]);
  // What a kind does for every narrow sheet it does for a phone's too.
  const phones = tongueOf({ sheet: "phone" });
  assert.deepEqual([phones.narrow, phones.phone], [true, true]);
  assert.throws(
    () => tongueOf({ sheet: "poster" as Sheet }),
    (e) =>
      e instanceof SceneError &&
      /sheet: must be one of wide, narrow, phone, not poster/.test(e.message),
  );
  const scene = examples("signs")[0];
  assert.deepEqual(render(scene, noto, { sheet: "wide" }), wideOf(scene));
  assert.deepEqual(check(scene, { sheet: "poster" as Sheet }), [
    "sheet: must be one of wide, narrow, phone, not poster",
  ]);
});

/** The kinds that draw their pictures otherwise on a narrow sheet. */
const drawnNarrow = [
  ...["balance", "choices", "clock", "commands", "containers", "cut", "growth", "line"],
  ...["axes", "machine", "magic", "motion", "numberline", "signs", "timeline", "views"],
];

test("every example is drawn on a narrow sheet, its words no smaller there than on a wide one", () => {
  // Three balances side by side as options: the letters under them say little, and stay small.
  const known = new Set(["choices 6"]);
  for (const kind of drawnNarrow)
    examples(kind).forEach((scene, i) => {
      const at = `${kind} ${i + 1}`;
      assert.deepEqual(check(scene, narrow), [], at);
      if (known.has(at)) return;
      const small = leastOf(scene, narrow);
      const before = leastOf(scene, {});
      assert.ok(small >= Math.min(before, 14) - 0.01, `${at}: ${before} to ${small}`);
    });
});

test("the wide kinds keep every word legible on a phone", () => {
  for (const kind of ["balance", "growth", "machine", "motion", "signs", "timeline", "views"])
    examples(kind).forEach((scene, i) => {
      // A long line of time keeps all its labels, a little smaller, rather than lose some.
      const least = kind === "timeline" ? 8 : legible;
      assert.ok(leastOf(scene, narrow) >= least, `${kind} ${i + 1}`);
    });
});

const box = (label: string, says?: unknown) => ({ label, says });
const row = (count: number, more: object = {}) => ({
  kind: "signs",
  prize: "toy.kite",
  rule: "all-false",
  items: ["1", "2", "3", "4", "5", "6"]
    .slice(0, count)
    .map((l) => box(l, { prize: "in", at: "1" })),
  ...more,
});

test("more signs than three in a row stand over and under it in turn, on a narrow sheet", () => {
  assert.deepEqual(check(row(5)), []);
  const numbers = (svg: string) => labels(svg).filter((l) => /^\d$/.test(l.words));
  const wide = wideOf(row(5));
  const small = narrowOf(row(5));
  assert.ok(small.width < wide.width);
  // The things themselves stay in one row, in their order.
  for (const svg of [wide.svg, small.svg]) {
    const at = numbers(svg);
    assert.deepEqual(
      at.map((l) => l.words),
      ["1", "2", "3", "4", "5"],
    );
    assert.equal(new Set(at.map((l) => l.y)).size, 1);
    assert.deepEqual(
      at.map((l) => l.x),
      at.map((l) => l.x).sort((a, b) => a - b),
    );
  }
  const y = numbers(small.svg)[0]!.y;
  const says = (svg: string) => labels(svg).filter((l) => /box 1/.test(l.words));
  const over = says(small.svg).filter((l) => l.y < y).length;
  assert.deepEqual([over, says(small.svg).length - over], [3, 2]);
  assert.ok(says(wide.svg).every((l) => l.y < numbers(wide.svg)[0]!.y));
  // Three stand as on a wide sheet, each sign over its own thing.
  const three = narrowOf(row(3)).svg;
  assert.ok(says(three).every((l) => l.y < numbers(three)[0]!.y));
});

test("more than nine cards of a magic figure stand in two rows on a narrow sheet, and in one on a wide one", () => {
  const star = (count: number) => ({
    kind: "magic",
    shape: "star",
    slots: Array(10).fill(null),
    pool: Array.from({ length: count }, (_, i) => i + 1),
  });
  const rows = (svg: string) => {
    const at = labels(svg);
    return [...new Set(at.map((l) => l.y))].map((y) => at.filter((l) => l.y === y).length);
  };
  assert.deepEqual(rows(wideOf(star(12)).svg), [12]);
  assert.deepEqual(rows(narrowOf(star(12)).svg), [6, 6]);
  assert.deepEqual(rows(narrowOf(star(11)).svg), [6, 5]);
  assert.ok(narrowOf(star(12)).width < 400);
  assert.deepEqual(narrowOf(star(9)), wideOf(star(9)));
});

const scale = (label: string) => ({
  left: ["fruit.pear"],
  right: ["fruit.apple"],
  tilt: "level",
  label,
});

test("up to three balances stand under one another on a narrow sheet, their names beside the feet", () => {
  const scene = { kind: "balance", scales: ["1", "2", "3"].map((l) => scale(l)) };
  const at = labels(narrowOf(scene).svg);
  assert.equal(new Set(at.map((l) => l.x)).size, 1);
  assert.ok(at[0]!.y < at[1]!.y && at[1]!.y < at[2]!.y);
  assert.ok(narrowOf(scene).width < wideOf(scene).width);
  const four = labels(
    narrowOf({ kind: "balance", scales: ["1", "2", "3", "4"].map((l) => scale(l)) }).svg,
  );
  assert.deepEqual(
    [new Set(four.map((l) => l.x)).size, new Set(four.map((l) => l.y)).size],
    [2, 2],
  );
});

test("balances a scene puts one to a line stay so on a narrow sheet, however many they are", () => {
  const scene = { kind: "balance", perLine: 1, scales: ["1", "2", "3", "4"].map((l) => scale(l)) };
  assert.equal(new Set(labels(narrowOf(scene).svg).map((l) => l.x)).size, 1);
});

test("names of places near each other stay apart on a narrow sheet", () => {
  const scene = {
    kind: "motion",
    places: [
      { at: 0, label: "School" },
      { at: 1, label: "Park" },
      { at: 7, label: "Station" },
    ],
    movers: [{ thing: "transport.car", from: "School", way: "right", speed: 5 }],
  };
  assert.deepEqual(check(scene), []);
  const at = labels(narrowOf(scene).svg);
  const [school, park] = ["School", "Park"].map((w) => at.find((l) => l.words === w)!);
  assert.ok(park!.x - school!.x > 50);
});

test("growing figures are as large on a phone as their names let them be", () => {
  const scene = { kind: "growth", rule: "dot-squares", stages: [1, 2, 3, 4], ask: 6 };
  const dot = (r: { svg: string; width: number }) =>
    (Number(/<circle[^>]* r="([\d.]+)"/.exec(r.svg)![1]) * phone) / r.width;
  assert.ok(leastOf(scene, narrow) >= leastOf(scene, {}));
  assert.ok(dot(narrowOf(scene)) > 0.7 * dot(wideOf(scene)));
  const three = { kind: "growth", rule: "dot-squares" };
  assert.ok(leastOf(three, narrow) > leastOf(three, {}));
});

test("the word at the front of a narrow plan lies whole within the picture", () => {
  const scene = { kind: "views", plan: true, heights: [[2], [1]] };
  const say: Say = { lang: "ru", ...narrow };
  const word = labels(render(scene, noto, say).svg).find((l) => l.words === "спереди")!;
  const half = textWidth("спереди", 21) / 2;
  assert.ok(word.x - half >= 0 && word.x + half <= render(scene, noto, say).width);
});

test("labels of short jumps, and things on near marks, stand apart on a narrow number line", () => {
  const scene = {
    kind: "line",
    style: "numbers",
    count: 16,
    jumps: [
      { from: 3, to: 4, label: "+10" },
      { from: 4, to: 5, label: "+10" },
    ],
  };
  assert.deepEqual(check(scene), []);
  const tens = labels(narrowOf(scene).svg).filter((l) => l.words === "+10");
  assert.equal(tens.length, 2);
  assert.ok(tens[1]!.x - tens[0]!.x >= textWidth("+10", 17));
  assert.ok(narrowOf(scene).width <= wideOf(scene).width);
});

test("a cut's words place a piece where it is drawn, and its titles lie whole in the picture", () => {
  const cut = (cells: string[], piece: string[]) => ({ kind: "cut", cells, piece });
  const options = (one: object) => ({ kind: "choices", options: [one, one] });
  const twelve = options(cut(["############"], ["###"]));
  assert.deepEqual(check(twelve), []);
  // The figure has a title of its own only where the piece stands beside it.
  const beside = labels(narrowOf(twelve).svg).some((l) => l.words === "Figure");
  assert.equal(/Beside it/.test(describe(twelve, narrow)), beside);
  const small = narrowOf(options(cut(["###", "###"], ["#"])));
  for (const l of labels(small.svg)) {
    if (l.words !== "Piece") continue;
    assert.ok(l.x + textWidth("Piece", 17) * 0.9 <= small.width);
  }
});

test("a line of time keeps as many labels on a narrow sheet", () => {
  const scene = {
    kind: "timeline",
    unit: "min",
    from: 0,
    to: 1440,
    step: 60,
    rows: [{ label: "Train", bars: [{ start: 60, end: 240 }] }],
  };
  assert.deepEqual(check(scene), []);
  const count = (svg: string) => labels(svg).filter((l) => /^\d+$/.test(l.words)).length;
  assert.equal(count(narrowOf(scene).svg), count(wideOf(scene).svg));
});

test("clocks stand two to a row on a narrow sheet, and the words say so", () => {
  const scene = (count: number) => ({
    kind: "clock",
    clocks: ["1:00", "2:00", "3:00", "4:00"].slice(0, count).map((time) => ({ time })),
  });
  assert.ok(narrowOf(scene(4)).width < wideOf(scene(4)).width);
  assert.match(describe(scene(4), narrow), /in 2 rows/);
  assert.doesNotMatch(describe(scene(4)), /in 2 rows/);
  assert.match(describe(scene(3), { lang: "ru", ...narrow }), /в 2 ряда/);
  assert.deepEqual(narrowOf(scene(2)).svg, wideOf(scene(2)).svg);
});

test("a program stands under its board on a narrow sheet, and a tall board is lower there", () => {
  const board = {
    kind: "commands",
    start: { at: [6, 1], facing: "up" },
    board: { rows: 6, cols: 6 },
    commands: [{ repeat: 2, do: ["step", "step", "turn-right"] }],
  };
  assert.deepEqual(check(board), []);
  const wide = wideOf(board);
  const small = narrowOf(board);
  assert.ok(wide.width > wide.height && small.height > small.width);
  assert.ok(small.width < 400);
  const { commands: _, ...alone } = board;
  assert.ok(narrowOf(alone).height < wideOf(alone).height);
});

test("a card on a tall board stays readable, and a long program breaks into lines", () => {
  const card = {
    kind: "commands",
    start: { at: [8, 1] },
    board: { rows: 8, cols: 4, target: { at: [1, 4], thing: { card: "12" } } },
  };
  assert.deepEqual(check(card), []);
  assert.equal(leastOf(card, narrow), leastOf(card, {}));
  const strip = { kind: "commands", commands: Array(12).fill("up") };
  assert.ok(narrowOf(strip).width <= 400);
  const options = { kind: "choices", options: [strip, strip, strip] };
  const scale = /scale\(([\d.]+)\)/.exec(narrowOf(options).svg);
  assert.ok(Number(scale?.[1] ?? 1) >= 0.67);
});

const clockAt = (time: string) => ({ kind: "clock", clocks: [{ time }] });
const letters = (svg: string) => labels(svg).filter((l) => /^\([A-F]\)$/.test(l.words));
const rowsOf = (svg: string) => {
  const rows = new Map<number, string>();
  for (const l of letters(svg)) rows.set(l.y, (rows.get(l.y) ?? "") + l.words[1]!);
  return [...rows.values()];
};

test("five picture options stand in two rows on a narrow sheet, larger than in one", () => {
  const times = ["1:00", "2:00", "3:00", "4:00", "5:00"];
  const five = { kind: "choices", options: times.map(clockAt) };
  assert.deepEqual(rowsOf(wideOf(five).svg), ["ABCDE"]);
  assert.deepEqual(rowsOf(narrowOf(five).svg), ["ABC", "DE"]);
  const shown = (r: { svg: string; width: number }) =>
    (Number(/scale\(([\d.]+)\)/.exec(r.svg)![1]) * phone) / Math.max(phone, r.width);
  assert.ok(shown(narrowOf(five)) > 1.5 * shown(wideOf(five)));
  // Things fit no better in fewer columns than three, and few small ones fit one row.
  const things = ["fruit.pear", "fruit.apple", "fruit.lemon", "animal.cat", "animal.dog"];
  assert.deepEqual(rowsOf(narrowOf({ kind: "choices", options: things }).svg), ["ABC", "DE"]);
  assert.deepEqual(rowsOf(narrowOf({ kind: "choices", options: things.slice(0, 3) }).svg), ["ABC"]);
});

test("pieces drawn at a unit go on in a second row on a narrow sheet", () => {
  const line = (cells: number) => ({
    kind: "pieces",
    pieces: [{ cells: Array.from({ length: cells }, (_, i) => [0, i]), color: "blue" }],
  });
  const scene = { kind: "choices", options: [1, 2, 3, 4, 3].map(line), unit: 40 };
  assert.deepEqual(check(scene), []);
  assert.equal(rowsOf(wideOf(scene).svg).length, 1);
  assert.equal(rowsOf(narrowOf(scene).svg).length, 2);
  assert.ok(narrowOf(scene).width <= 424);
  // A few, or squares too large for two rows, keep to as many rows, in smaller squares.
  const few = { ...scene, options: scene.options.slice(0, 3), unit: 90 };
  assert.deepEqual(rowsOf(narrowOf(few).svg), ["ABC"]);
  const large = { ...scene, unit: 90 };
  assert.equal(rowsOf(narrowOf(large).svg).length, 2);
  assert.ok(narrowOf(large).height < 400);
});

test("programs offered one a line stand closer on a narrow sheet", () => {
  const steps = ["up", "up", "right", "right"];
  const strip = (count: number) => ({
    kind: "commands",
    commands: [{ repeat: 3, do: steps }, ...steps.slice(0, count)],
  });
  const scene = { kind: "choices", options: [1, 2, 3, 1, 2].map(strip) };
  assert.deepEqual(check(scene), []);
  assert.equal(rowsOf(narrowOf(scene).svg).length, 5);
  assert.ok(narrowOf(scene).height < wideOf(scene).height);
});

test("vessels in many rows are lower on a narrow sheet, and marks keep them as tall", () => {
  const scene = {
    kind: "containers",
    amounts: true,
    vessels: [
      { type: "bucket", capacity: 6, label: "A" },
      { type: "jug", capacity: 4, label: "B" },
    ],
    steps: [
      { levels: [6, 0] },
      { pours: [{ from: 1, to: 2 }], levels: [2, 4] },
      { pours: [{ from: 2, to: "out" }], levels: [2, 0] },
      { pours: [{ from: 1, to: 2 }], levels: [0, 2] },
    ],
  };
  assert.deepEqual(check(scene), []);
  const lower = (s: unknown) => wideOf(s).height - narrowOf(s).height;
  assert.ok(lower(scene) > 60);
  // Low, a bucket of 3 and one of 2 would look alike.
  const alike = [10, 3, 2].map((capacity) => ({ type: "bucket" as const, capacity }));
  const bodies = sizes(alike, 6, true);
  assert.deepEqual(bodies, sizes(alike, 6));
  assert.ok(bodies[1]!.h > bodies[2]!.h);
  // The rows alone stand closer.
  assert.equal(lower({ ...scene, marks: true }), 3 * 8);
});
