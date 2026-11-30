import assert from "node:assert/strict";
import { test } from "node:test";
import {
  allItems,
  type BinsScene,
  bins,
  capacityOf,
  loadOf,
  lookOf,
  waitingOf,
} from "../src/kinds/bins.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { examples, uses } from "./uses.ts";

function refuse(scene: Obj): string[] {
  const problems: string[] = [];
  bins.check(scene, problems);
  return problems;
}

function paint(scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(refuse(scene), []);
  const pen = new Pen();
  const size = bins.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

/** drawn counts the elements of a class: bins, items, tags. */
const drawn = (svg: string, what: string) => svg.split(`class="${what}"`).length - 1;
/** texts are the words a picture writes, in order. */
const texts = (svg: string) => [...svg.matchAll(/>([^<>]+)<\/text>/g)].map((m) => m[1]);
/** sizesOf are the heights, or the widths, of the blocks drawn to scale, in order. */
const sizesOf = (svg: string, side: "height" | "width") =>
  [...svg.matchAll(new RegExp(`class="item"[^>]* ${side}="([\\d.]+)"`, "g"))].map((m) =>
    Number(m[1]),
  );

const sacks: Obj = {
  kind: "bins",
  look: "columns",
  capacity: 10,
  unit: "kg",
  bins: [{ items: [{ size: 6 }, { size: 3, label: "Q" }] }, { capacity: 8, label: "B" }],
  items: [{ size: 4 }, { size: 2, color: "red" }],
};

const shelves: Obj = {
  kind: "bins",
  look: "shelves",
  unit: "cm",
  capacity: 12,
  bins: [{ label: "Top", items: [{ size: 6 }, { size: 3 }] }, { label: "Low" }],
  items: [{ size: 4 }, { size: 2 }],
};

const fruit: Obj = {
  kind: "bins",
  look: "baskets",
  unit: "kg",
  bins: [{ capacity: 9, items: [{ size: 4, thing: "fruit.melon" }] }, { capacity: 6 }],
  items: [
    { size: 5, thing: "fruit.watermelon", label: "W" },
    { size: 2, thing: "fruit.lemon" },
  ],
};

const teams: Obj = {
  kind: "bins",
  look: "teams",
  bins: [{ label: "Reds", items: [{ size: 5, thing: "person.girl" }] }, { label: "Blues" }],
  items: [{ size: 4, thing: "person.boy" }, { size: 3 }],
};

const train: Obj = {
  kind: "bins",
  look: "carriages",
  capacity: 40,
  bins: [{ items: [{ size: 18 }, { size: 15 }] }, {}],
  items: [{ size: 12 }],
};

function variant(base: Obj, change: (s: Obj) => void): Obj {
  const s = structuredClone(base);
  change(s);
  return s;
}

const binsOf = (s: Obj) => s.bins as Obj[];

test("every example scene passes the check, keeps its width and draws the same bytes twice", () => {
  const scenes = examples("bins") as Obj[];
  assert.ok(scenes.length >= 14);
  for (const [i, scene] of scenes.entries()) {
    const a = paint(scene);
    assert.ok(a.width <= 640, `example ${i}: ${a.width} wide`);
    assert.equal(a.svg, paint(structuredClone(scene)).svg, `example ${i}`);
  }
});

test("every bin, item and tag is drawn once", () => {
  const columns = paint(sacks).svg;
  assert.equal(drawn(columns, "bin"), 2);
  assert.equal(drawn(columns, "item"), 4);
  assert.equal(drawn(columns, "tag"), 2);
  assert.ok(texts(columns).includes("max 10 kg") && texts(columns).includes("max 8 kg"));
  assert.ok(texts(columns).includes("B"));
  const baskets = paint(fruit).svg;
  assert.equal(drawn(baskets, "bin"), 2);
  assert.equal(drawn(baskets, "item"), 3);
  assert.equal(uses(baskets, "1f349"), 1, "the watermelon");
  assert.ok(texts(baskets).includes("W"));
  const groups = paint(teams).svg;
  assert.equal(drawn(groups, "bin"), 2);
  assert.equal(drawn(groups, "item"), 3);
  assert.equal(drawn(groups, "tag"), 0, "a team carries its name, not a tag");
  assert.ok(texts(groups).includes("Reds") && texts(groups).includes("Blues"));
  const carriages = paint(train).svg;
  assert.equal(drawn(carriages, "bin"), 2);
  assert.equal(drawn(carriages, "item"), 3);
  assert.equal(drawn(carriages, "tag"), 2);
  const boxes = paint({ ...train, look: "boxes", color: "green" }).svg;
  assert.equal(drawn(boxes, "bin"), 2);
  assert.equal(drawn(paint(shelves).svg, "bin"), 2);
});

test("columns and shelves are drawn to scale, and so is the room left", () => {
  const tall = sizesOf(paint(sacks).svg, "height");
  // The blocks of 6 and 3 in the first column, then those waiting, of 4 and 2.
  const unit = (tall[0]! + 2) / 6;
  assert.deepEqual(
    tall.map((h) => Math.round((h + 2) / unit)),
    [6, 3, 4, 2],
  );
  const long = sizesOf(paint(shelves).svg, "width");
  const per = (long[0]! + 2) / 6;
  assert.deepEqual(
    long.map((w) => Math.round((w + 2) / per)),
    [6, 3, 4, 2],
  );
  // Many items waiting stand under the columns, not beside them.
  const below = paint({
    ...sacks,
    bins: Array.from({ length: 4 }, () => ({})),
    items: Array.from({ length: 6 }, () => ({ size: 3 })),
  });
  assert.ok(below.height > paint(sacks).height + 60);
});

test("what the bins hold: capacities, loads and the items waiting", () => {
  const s = sacks as BinsScene;
  assert.equal(lookOf(s), "columns");
  assert.equal(lookOf({ kind: "bins", bins: s.bins }), "boxes");
  assert.equal(capacityOf(s, s.bins[0]!), 10);
  assert.equal(capacityOf(s, s.bins[1]!), 8);
  assert.equal(capacityOf(teams as BinsScene, (teams as BinsScene).bins[0]!), undefined);
  assert.equal(loadOf(s.bins[0]!), 9);
  assert.equal(loadOf(s.bins[1]!), 0);
  assert.deepEqual(
    waitingOf(s).map((it) => it.size),
    [4, 2],
  );
  assert.deepEqual(waitingOf({ kind: "bins", bins: s.bins }), []);
  assert.deepEqual(
    allItems(s).map((it) => it.size),
    [4, 2, 6, 3],
  );
});

test("the words say every bin, its capacity and what it holds, and every item waiting", () => {
  assert.equal(
    bins.describe(sacks),
    "2 open columns, drawn to scale: each is as tall as it holds, and its blocks, stacked from the bottom, as tall as their marks, from the left. The 1st column, which holds at most 10 kg, has in it a block marked 6 kg and a block Q marked 3 kg. Column B, which holds at most 8 kg, is empty. Waiting beside them to be put in the columns, from the left: a block marked 4 kg and a red block marked 2 kg.",
  );
  assert.equal(
    bins.describe(shelves),
    "2 shelves, one under another, drawn to scale: each is as long as it holds, and its blocks, side by side from the left, as long as their marks, from the top. Shelf Top, which holds at most 12 cm, has in it a block marked 6 cm and a block marked 3 cm. Shelf Low, which holds at most 12 cm, is empty. Waiting below them to be put in the shelves, from the left: a block marked 4 cm and a block marked 2 cm.",
  );
  assert.equal(
    bins.describe(fruit),
    "2 baskets, from the left. The 1st basket, which holds at most 9 kg, has in it a melon marked 4 kg. The 2nd basket, which holds at most 6 kg, is empty. Waiting above them to be put in the baskets, from the left: a watermelon W marked 5 kg and a lemon marked 2 kg.",
  );
  assert.equal(
    bins.describe(teams),
    "2 teams, from the left. Reds has in it a girl marked 5. Blues is empty. Waiting above them to be shared out, from the left: a boy marked 4 and a card marked 3.",
  );
  assert.equal(
    bins.describe({ ...train, bins: [{}] }),
    "A carriage. The carriage, which holds at most 40, is empty. Waiting above it to be put in the carriage, from the left: a card marked 12.",
  );
  assert.ok(
    bins
      .describe({ ...train, look: "boxes" })
      .startsWith("2 boxes, from the left. The 1st box, which holds at most 40, has in it a card"),
  );
  assert.ok(bins.describe({ ...shelves, bins: [{}] }).startsWith("A shelf, drawn to scale: it is"));
  assert.ok(
    bins.describe({ ...sacks, bins: [{}] }).startsWith("An open column, drawn to scale: it is"),
  );
  assert.ok(bins.describe({ ...train, look: "baskets", bins: [{}] }).startsWith("A basket."));
  assert.ok(bins.describe({ ...train, look: "boxes", bins: [{}] }).startsWith("A box."));
});

test("every limit refuses with its path", () => {
  const many = (k: number, make: (i: number) => unknown) =>
    Array.from({ length: k }, (_, i) => make(i));
  const cases: [Obj, string][] = [
    [{ ...sacks, size: 3 }, "scene.size: not a member of this kind"],
    [
      { ...sacks, look: "crates" },
      "look: must be one of columns, shelves, boxes, baskets, carriages, teams",
    ],
    [{ ...teams, capacity: 10 }, "capacity: teams have no capacity"],
    [{ ...sacks, capacity: 0 }, "capacity: must be from 1 to 999"],
    [{ ...sacks, unit: "kilos" }, "unit: at most 4 characters"],
    [{ ...sacks, color: "teal" }, "color: must be a colour"],
    [{ ...sacks, bins: [] }, "bins: must hold at least 1"],
    [{ ...teams, bins: [{ label: "Reds" }] }, "bins: must hold at least 2"],
    [{ ...sacks, bins: many(7, () => ({})) }, "bins: must hold at most 6"],
    [{ ...train, bins: many(5, () => ({})) }, "bins: must hold at most 4"],
    [
      { ...sacks, bins: ["box"] },
      'bins[0]: must be a bin, as {"capacity": 10, "items": [{"size": 4}]}',
    ],
    [variant(sacks, (s) => (binsOf(s)[0]!.lid = true)), "bins[0].lid: not a member of a bin"],
    [
      variant(teams, (s) => (binsOf(s)[0]!.capacity = 9)),
      "bins[0].capacity: a team has no capacity",
    ],
    [
      variant(sacks, (s) => (binsOf(s)[0]!.capacity = 1000)),
      "bins[0].capacity: must be from 1 to 999",
    ],
    [
      { ...sacks, capacity: undefined },
      "bins[0].capacity: give the bin's capacity, or every bin's as capacity",
    ],
    [
      variant(sacks, (s) => (binsOf(s)[1]!.label = "Bin number 2")),
      "bins[1].label: at most 10 characters",
    ],
    [
      variant(teams, (s) => (binsOf(s)[1]!.label = "Reds")),
      "bins[1].label: Reds names an earlier bin",
    ],
    [
      variant(teams, (s) => delete binsOf(s)[1]!.label),
      'bins[1].label: a team is named, as "Team A"',
    ],
    [
      variant(sacks, (s) => (binsOf(s)[1]!.items = many(11, () => ({ size: 1 })))),
      "bins[1].items: must hold at most 10",
    ],
    [
      variant(sacks, (s) => (binsOf(s)[1]!.items = [3])),
      'bins[1].items[0]: must be an item, as {"size": 3}',
    ],
    [{ ...fruit, items: many(15, () => ({ size: 1 })) }, "items: must hold at most 14"],
    [{ ...sacks, items: [{ size: 2, weight: 2 }] }, "items[0].weight: not a member of an item"],
    [{ ...sacks, items: [{ size: 0 }] }, "items[0].size: must be from 1 to 999"],
    [{ ...sacks, items: [{ size: 2.5 }] }, "items[0].size: must be a whole number"],
    [
      { ...fruit, items: [{ size: 2, thing: "fruit.durian" }] },
      'items[0].thing: "fruit.durian" is not an object of the list',
    ],
    [
      { ...fruit, items: [{ size: 2, thing: { ask: true } }] },
      "items[0].thing: must be a thing to pack: an object, a ball, a shape or a card",
    ],
    [{ ...sacks, items: [{ size: 2, label: "ABCD" }] }, "items[0].label: at most 3 characters"],
    [{ ...sacks, items: [{ size: 2, color: "teal" }] }, "items[0].color: must be a colour"],
    [
      {
        ...fruit,
        bins: [
          { capacity: 99, items: many(10, () => ({ size: 1 })) },
          { capacity: 99, items: many(10, () => ({ size: 1 })) },
        ],
      },
      "items: 22 items in all; at most 20",
    ],
    [{ ...sacks, bins: [{}], items: [] }, "items: there is nothing to pack; give items"],
    [
      { ...sacks, items: [{ size: 2, thing: "fruit.lemon" }] },
      "items: a look drawn to scale draws blocks, and item 1 is a thing",
    ],
    [
      variant(
        sacks,
        (s) => binsOf(s)[0]!.items && (binsOf(s)[0]!.items as Obj[]).push({ size: 3 }),
      ),
      "bins[0]: holds 12 kg, more than its capacity of 10 kg",
    ],
    [
      { ...sacks, items: [{ size: 2, label: "Q" }] },
      "bins[0].items[1].label: Q names items[0] too",
    ],
    [
      { ...train, unit: "tons", items: many(14, () => ({ size: 999 })), capacity: 999, bins: [{}] },
      "items: too many items waiting to stand in two rows; take fewer",
    ],
    [
      {
        ...train,
        look: "boxes",
        unit: "tons",
        capacity: 999,
        items: [],
        bins: many(5, () => ({ items: [{ size: 999 }] })),
      },
      "bins: the bins would need more than two rows; take fewer or smaller bins",
    ],
    [
      { ...sacks, capacity: 50, items: [{ size: 1 }] },
      "items: a block of 1 would be 5 px tall, too thin to mark; take sizes nearer one another",
    ],
    [
      { ...sacks, capacity: 999, unit: "tons", bins: many(6, () => ({})), items: [{ size: 600 }] },
      "bins: the columns would be",
    ],
    [
      { ...sacks, items: many(11, () => ({ size: 1 })) },
      "items: too many items waiting to stand in a row; take fewer",
    ],
    [
      { ...shelves, capacity: 100, items: [{ size: 1 }] },
      "items: a block of 1 would be 5 px long, too short to mark",
    ],
    [
      { ...shelves, capacity: 10, items: many(3, () => ({ size: 10 })) },
      "items: too many items waiting to lie in two rows; take fewer",
    ],
  ];
  for (const [scene, problem] of cases) {
    const got = refuse(scene);
    assert.ok(
      got.some((p) => p.startsWith(problem)),
      `expected "${problem}", got ${JSON.stringify(got)}`,
    );
  }
});
