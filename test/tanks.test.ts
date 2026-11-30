import assert from "node:assert/strict";
import { test } from "node:test";
import {
  cubic,
  facesOf,
  pouredOf,
  rateOf,
  statesOf,
  type TanksScene,
  tanks,
  unknownOf,
} from "../src/kinds/tanks.ts";
import {
  fill,
  levelOf,
  noLoad,
  places,
  rat,
  same,
  say,
  toNumber,
  waterAt,
} from "../src/kinds/tanks-parts.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { examples, uses } from "./uses.ts";

function refuse(scene: Obj): string[] {
  const problems: string[] = [];
  tanks.check(scene, problems);
  return problems;
}

function paint(scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(refuse(scene), []);
  const pen = new Pen();
  const size = tanks.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

/** drawn counts the elements of a class: tanks, water, blocks, stones, levels, taps, drains. */
const drawn = (svg: string, what: string) => svg.split(`class="${what}"`).length - 1;

const gallery = examples("tanks") as Obj[];
const scene = (s: unknown) => s as TanksScene;

const drop: Obj = {
  kind: "tanks",
  tanks: [{ size: [25, 20, 30], water: 12, drop: [{ block: [10, 10, 10], color: "gray" }] }],
};
const pair: Obj = {
  kind: "tanks",
  tanks: [
    { label: "before", size: [40, 25, 30], water: 18, drop: [{ stone: "?" }] },
    { label: "after", after: true, water: 21, things: [{ stone: "?" }] },
  ],
};
const pour: Obj = {
  kind: "tanks",
  tanks: [
    { label: "A", size: [20, 15, 12], water: "full" },
    { label: "B", size: [30, 20, 10] },
  ],
  pour: { from: "A", to: "B" },
};
const box: Obj = { kind: "tanks", tanks: [{ size: [4, 3, 5], lid: true, show: "faces" }] };
const turn: Obj = {
  kind: "tanks",
  tanks: [
    { size: [30, 10, 20], lid: true, water: 15 },
    { after: true, size: [30, 20, 10], water: "?" },
  ],
};
const cubes: Obj = {
  kind: "tanks",
  tanks: [
    { size: [25, 15, 20], water: 8, drop: [{ block: [5, 5, 5], color: "yellow", count: 3 }] },
    { after: true, water: "?", things: [{ block: [5, 5, 5], color: "yellow", count: 3 }] },
  ],
};
const metres: Obj = {
  kind: "tanks",
  unit: "m",
  litres: true,
  tanks: [{ size: [2, 1, 1], water: 0.5, tap: 50, drain: 25 }],
};
const coins: Obj = {
  kind: "tanks",
  tanks: [
    {
      label: "P",
      size: [30, 20, 20],
      water: 10,
      drop: [
        { stone: "?", thing: "thing.coin", count: 2 },
        { stone: 40, thing: "nature.shell" },
      ],
    },
    {
      label: "Q",
      after: true,
      water: 11,
      things: [
        { stone: 40, thing: "nature.shell" },
        { stone: "?", thing: "thing.coin", count: 2 },
      ],
    },
  ],
};
const brim: Obj = {
  kind: "tanks",
  tanks: [
    { size: [20, 20, 15], water: 13, drop: [{ block: [10, 10, 10], color: "blue" }] },
    { after: true, water: "full", things: [{ block: [10, 10, 10], color: "blue" }] },
  ],
};

function variant(base: Obj, change: (s: Obj) => void): Obj {
  const s = structuredClone(base);
  change(s);
  return s;
}
const first = (base: Obj, change: (t: Obj) => void) =>
  variant(base, (s) => change((s.tanks as Obj[])[0]!));
const second = (base: Obj, change: (t: Obj) => void) =>
  variant(base, (s) => change((s.tanks as Obj[])[1]!));

test("every example scene passes the check, keeps its width and draws the same bytes twice", () => {
  assert.equal(gallery.length, 18);
  for (const [i, s] of gallery.entries()) {
    const a = paint(s);
    assert.ok(a.width <= 640, `example ${i}: ${a.width} wide`);
    assert.equal(a.svg, paint(structuredClone(s)).svg, `example ${i}`);
  }
});

test("every tank, block, stone, level, tap, drain, drop and pour is drawn once", () => {
  const counts = (s: Obj) => {
    const svg = paint(s).svg;
    return [
      "tank",
      "water",
      "level",
      "block",
      "stone",
      "drop",
      "stream",
      "tap",
      "drain",
      "pour",
      "ask",
    ]
      .map((c) => drawn(svg, c))
      .join(" ");
  };
  // tank water level block stone drop stream tap drain pour ask
  assert.equal(counts(drop), "1 1 1 1 0 1 0 0 0 0 0");
  assert.equal(counts(pair), "2 2 2 0 2 1 0 0 0 0 0");
  assert.equal(counts(pour), "2 1 0 0 0 0 0 0 0 1 0");
  assert.equal(counts(box), "1 0 0 0 0 0 0 0 0 0 0");
  assert.equal(counts(cubes), "2 1 1 6 0 1 0 0 0 0 1");
  assert.equal(counts(turn), "2 1 1 0 0 0 0 0 0 0 1");
  assert.equal(counts(metres), "1 1 1 0 0 0 1 1 1 0 0");
  assert.equal(counts(brim), "2 2 1 2 0 1 0 0 0 0 0");
  assert.equal(counts(gallery[2]!), "1 1 1 0 12 1 0 0 0 0 0");
  assert.equal(counts(gallery[4]!), "1 0 0 0 0 0 1 1 0 0 0");
  assert.equal(counts(gallery[10]!), "2 1 1 0 0 0 2 2 0 0 0");
  assert.equal(counts(gallery[13]!), "1 1 1 0 0 0 0 0 1 0 0");
  const shells = paint(coins).svg;
  assert.equal(drawn(shells, "stone"), 6);
  assert.equal(uses(shells, "1fa99"), 4);
  assert.equal(uses(shells, "1f41a"), 2);
  assert.equal(uses(paint(gallery[16]!).svg, "1faa8"), 3);
  for (const k of [1, 4, 12]) {
    const balls = first(gallery[2]!, (t) => {
      (t.drop as Obj[])[0]!.count = k;
    });
    assert.equal(drawn(paint(balls).svg, "stone"), k);
  }
});

test("the picture writes the edges, the faces, the level and the rates in the scene's units", () => {
  const svg = paint(drop).svg;
  for (const mark of [">25 cm<", ">20 cm<", ">30 cm<", ">12 cm<", ">10 cm<"])
    assert.ok(svg.includes(mark), mark);
  const faces = paint(box).svg;
  for (const mark of [">20 cm²<", ">12 cm²<", ">15 cm²<"]) assert.ok(faces.includes(mark), mark);
  assert.ok(!faces.includes(">4 cm<"));
  const big = paint(metres).svg;
  for (const mark of [">2 m<", ">0.5 m<", ">50 l/min<", ">25 l/min<"])
    assert.ok(big.includes(mark), mark);
  assert.ok(paint(gallery[2]!).svg.includes(">25 cm³ each<"));
  assert.ok(paint(gallery[16]!).svg.includes(">each rock: 200 cm³<"));
  // A level asked is a question mark, and its water is not drawn.
  const asked = paint(cubes).svg;
  assert.ok(asked.includes(">?</text>"));
  assert.ok(!asked.includes(">9 cm<"));
});

test("the words say every tank, edge, level, thing, tap and drain, and never the answer", () => {
  assert.equal(
    tanks.describe(drop),
    "A glass tank open at the top, 25 centimetres long, 20 centimetres wide and 30 centimetres tall; the water in it stands 12 centimetres deep; above it, with an arrow down into it, a grey cube with edges of 10 centimetres.",
  );
  assert.equal(
    tanks.describe(coins),
    "2 pictures of tanks side by side, from left to right, drawn to one scale. P: a glass tank open at the top, 30 centimetres long, 20 centimetres wide and 20 centimetres tall; the water in it stands 10 centimetres deep; above it, with an arrow down into it, 2 coins with a question mark for the volume of each and a shell of 40 cubic centimetres. Q: an arrow leads to the same tank once what was above it has fallen in; the water in it stands 11 centimetres deep; on its bottom lie a shell of 40 cubic centimetres and 2 coins with a question mark for the volume of each.",
  );
  assert.equal(
    tanks.describe(metres),
    "A glass tank open at the top, 2 metres long, 1 metre wide and 1 metre tall; the water in it stands 0.5 metres deep; a tap fills it with 50 litres a minute; a drain at its bottom lets out 25 litres a minute.",
  );
  assert.equal(
    tanks.describe(gallery[3]!),
    "A glass tank open at the top, 20 centimetres long, 15 centimetres wide and 20 centimetres tall; the water in it stands 6 centimetres deep; above it, with an arrow down into it, a red block 10 centimetres long, 5 centimetres wide and 15 centimetres tall.",
  );
  assert.equal(
    tanks.describe(pour),
    "2 pictures of tanks side by side, from left to right, drawn to one scale. A: a glass tank open at the top, 20 centimetres long, 15 centimetres wide and 12 centimetres tall; it is full of water to the top. B: a glass tank open at the top, 30 centimetres long, 20 centimetres wide and 10 centimetres tall; it is empty. A curved arrow from tank A to tank B: all the water of tank A is poured into tank B.",
  );
  assert.equal(
    tanks.describe(box),
    "A closed glass tank; the areas of its faces are written on them: the front 20 square centimetres, the top 12 square centimetres and the right side 15 square centimetres.",
  );
  assert.equal(
    tanks.describe(turn),
    "2 pictures of tanks side by side, from left to right, drawn to one scale. A closed glass tank, 30 centimetres long, 10 centimetres wide and 20 centimetres tall; the water in it stands 15 centimetres deep. An arrow leads to the same closed tank turned onto another face, now 30 centimetres long, 20 centimetres wide and 10 centimetres tall; a question mark stands for how deep its water is.",
  );
  assert.equal(
    tanks.describe(brim),
    "2 pictures of tanks side by side, from left to right, drawn to one scale. A glass tank open at the top, 20 centimetres long, 20 centimetres wide and 15 centimetres tall; the water in it stands 13 centimetres deep; above it, with an arrow down into it, a blue cube with edges of 10 centimetres. An arrow leads to the same tank once what was above it has fallen in; it is full of water to the top; on its bottom lies a blue cube with edges of 10 centimetres.",
  );
  assert.equal(
    tanks.describe({
      kind: "tanks",
      unit: "dm",
      tanks: [{ size: [6, 4, 5], lid: true, show: "none" }],
    }),
    "A closed glass tank; it is empty.",
  );
  assert.match(
    tanks.describe(gallery[16]!),
    /on its bottom lie 3 rocks of 200 cubic centimetres each\.$/,
  );
  // The words never say what the question asks: the new level, the stone's volume, a time.
  assert.doesNotMatch(tanks.describe(cubes), /9 centimetres/);
  assert.doesNotMatch(tanks.describe(turn), /7\.5/);
  assert.doesNotMatch(tanks.describe(pair), /3000|cubic/);
  assert.doesNotMatch(tanks.describe(drop), /14 centimetres/);
  for (const s of gallery) assert.doesNotMatch(tanks.describe(s), /minutes|spills/);
});

test("the water is worked out exactly: levels, the stone, the pour and the rates", () => {
  const states = statesOf(scene(drop));
  assert.ok(same(states[0]!.water!, rat(6000)));
  assert.ok(same(states[0]!.fallen!.level, rat(14)));
  // A block taller than the water narrows the base the water stands on.
  assert.ok(same(statesOf(scene(gallery[3]!))[0]!.fallen!.level, rat(36, 5)));
  // The cube in a tank nearly full makes it spill.
  const spilt = statesOf(scene(brim));
  assert.ok(same(spilt[0]!.fallen!.spill, rat(200)));
  assert.ok(same(spilt[1]!.level!, rat(15)));
  assert.ok(same(spilt[1]!.water!, rat(5000)));
  // The stone of volume "?" is the rise of the water times the base.
  assert.deepEqual(unknownOf(scene(pair)), { panel: 0, count: 1, volume: rat(3000) });
  assert.deepEqual(unknownOf(scene(coins)), { panel: 0, count: 2, volume: rat(280) });
  assert.equal(unknownOf(scene(drop)), undefined);
  // A level at the top does not tell the stone: some water may have spilled.
  assert.deepEqual(
    unknownOf(
      scene(
        second(
          first(pair, (t) => (t.water = 29)),
          (t) => (t.water = 30),
        ),
      ),
    ),
    { panel: 0, count: 1 },
  );
  assert.ok(same(statesOf(scene(turn))[1]!.level!, rat(15, 2)));
  assert.ok(same(pouredOf(scene(pour))!.level, rat(6)));
  assert.equal(pouredOf(scene(drop)), undefined);
  assert.ok(same(rateOf(scene(metres), 0), rat(1, 40)));
  assert.ok(same(cubic(scene(metres), 1000), rat(1)));
  assert.deepEqual(facesOf([4, 3, 5]), [20, 12, 15]);
});

test("fractions keep a level exact, and blocks of several heights narrow the water in steps", () => {
  assert.deepEqual(rat(6, -4), { n: -3n, d: 2n });
  assert.equal(places(rat(29, 4)), 2);
  assert.equal(places(rat(22, 3)), undefined);
  assert.equal(say(rat(29, 4)), "7.25");
  assert.equal(say(rat(22, 3)), "22/3");
  assert.equal(toNumber(rat(1, 8)), 0.125);
  const load = {
    blocks: [
      { foot: rat(20), height: rat(2) },
      { foot: rat(40), height: rat(5) },
    ],
    stones: rat(0),
  };
  // A base of 100: up to 2 the water has 40 of it, up to 5 then 60, and above that all 100.
  assert.ok(same(levelOf(rat(100), load, rat(80)), rat(2)));
  assert.ok(same(levelOf(rat(100), load, rat(200)), rat(4)));
  assert.ok(same(levelOf(rat(100), load, rat(360)), rat(6)));
  assert.ok(same(waterAt(rat(100), load, rat(6)), rat(360)));
  assert.deepEqual(fill(rat(100), rat(5), noLoad, rat(700)), { level: rat(5), spill: rat(200) });
});

test("every limit refuses with its path", () => {
  const cases: [Obj, string][] = [
    [{ ...drop, colour: "red" }, "scene.colour: not a member of this kind"],
    [{ ...drop, unit: "mm" }, "unit: must be one of cm, dm, m"],
    [{ ...drop, litres: "yes" }, "litres: must be true or false"],
    [{ ...drop, tanks: [] }, "tanks: must hold at least 1"],
    [
      {
        kind: "tanks",
        tanks: ["A", "B", "C", "D", "E"].map((label) => ({ label, size: [5, 5, 5] })),
      },
      "tanks: must hold at most 4",
    ],
    [{ ...drop, tanks: ["tank"] }, 'tanks[0]: must be a tank, as {"size": [30, 20, 25]}'],
    [first(drop, (t) => (t.colour = "red")), "tanks[0].colour: not a member of a tank"],
    [
      first(drop, (t) => (t.size = [0, 20, 30])),
      "tanks[0].size: must be [length, width, height], whole numbers from 1 to 500",
    ],
    [
      first(drop, (t) => (t.size = [501, 20, 30])),
      "tanks[0].size: must be [length, width, height], whole numbers from 1 to 500",
    ],
    [
      first(drop, (t) => (t.size = [20, 30])),
      "tanks[0].size: must be [length, width, height], whole numbers from 1 to 500",
    ],
    [first(drop, (t) => delete t.size), "tanks[0].size: must be [length, width, height]"],
    [first(drop, (t) => (t.label = "the big one")), "tanks[0].label: at most 8 characters"],
    [second(pour, (t) => (t.label = "A")), 'tanks[1].label: "A" names another tank too'],
    [
      second(pour, (t) => delete t.label),
      'tanks[1].label: each of two tanks or more has a label, as "A"',
    ],
    [
      first(drop, (t) => (t.after = true)),
      "tanks[0].after: the first tank has no tank before it to follow",
    ],
    [second(pair, (t) => (t.after = false)), "tanks[1].after: must be true, or left out"],
    [first(drop, (t) => (t.show = "all")), "tanks[0].show: must be one of edges, faces, none"],
    [first(drop, (t) => (t.lid = false)), "tanks[0].lid: must be true, or left out"],
    [
      second(turn, (t) => (t.lid = true)),
      "tanks[1].lid: a tank after an arrow is the tank before; leave lid out",
    ],
    [
      first(drop, (t) => (t.water = -1)),
      'tanks[0].water: must be a level above 0 with at most 2 decimal places, "full" or "?"',
    ],
    [
      first(drop, (t) => (t.water = 12.345)),
      'tanks[0].water: must be a level above 0 with at most 2 decimal places, "full" or "?"',
    ],
    [first(drop, (t) => (t.things = [])), "tanks[0].things: must hold at least 1"],
    [
      first(drop, (t) => (t.things = [{ stone: 5 }, { stone: 5 }, { stone: 5 }, { stone: 5 }])),
      "tanks[0].things: must hold at most 3",
    ],
    [
      first(drop, (t) => (t.drop = ["nature.rock"])),
      'tanks[0].drop[0]: must be a block, {"block": [l, w, h]}, or stones, {"stone": 20}',
    ],
    [
      first(drop, (t) => ((t.drop as Obj[])[0]!.color = "teal")),
      "tanks[0].drop[0].color: must be a colour: red, orange, yellow, green, blue, purple, pink, brown, gray, white, black",
    ],
    [
      first(drop, (t) => ((t.drop as Obj[])[0]!.count = 5)),
      "tanks[0].drop[0].count: must be from 1 to 4",
    ],
    [
      first(drop, (t) => ((t.drop as Obj[])[0]!.size = 3)),
      "tanks[0].drop[0].size: not a member of a block",
    ],
    [
      first(drop, (t) => ((t.drop as Obj[])[0]!.block = [10, 10])),
      "tanks[0].drop[0].block: must be [length, width, height], whole numbers from 1 to 500",
    ],
    [
      first(drop, (t) => (t.drop = [{ stone: 0 }])),
      'tanks[0].drop[0].stone: must be the volume of one, or "?", a number above 0 and up to 100000, with at most 2 decimal places',
    ],
    [
      first(drop, (t) => (t.drop = [{ stone: 100_001 }])),
      'tanks[0].drop[0].stone: must be the volume of one, or "?", a number above 0 and up to 100000, with at most 2 decimal places',
    ],
    [
      first(drop, (t) => (t.drop = [{ stone: 20, thing: "fruit.apple" }])),
      "tanks[0].drop[0].thing: must be a ball or a thing that sinks: nature.rock, nature.shell, thing.gem, thing.coin, thing.key, thing.ring, thing.magnet",
    ],
    [
      first(drop, (t) => (t.drop = [{ stone: 20, thing: "fruit.plum" }])),
      'tanks[0].drop[0].thing: "fruit.plum" is not an object of the list',
    ],
    [
      first(drop, (t) => (t.drop = [{ stone: 2, count: 13 }])),
      "tanks[0].drop[0].count: must be from 1 to 12",
    ],
    [
      first(drop, (t) => (t.drop = [{ stone: 2, color: "red" }])),
      "tanks[0].drop[0].color: not a member of stones",
    ],
    [
      first(drop, (t) => {
        delete t.drop;
        t.tap = 0;
      }),
      "tanks[0].tap: must be how much it brings a minute, a number above 0 and up to 1000, with at most 2 decimal places",
    ],
    [
      first(drop, (t) => {
        delete t.drop;
        t.drain = 2000;
      }),
      "tanks[0].drain: must be how much it lets out a minute, a number above 0 and up to 1000, with at most 2 decimal places",
    ],
    [{ ...pour, pour: "A" }, 'pour: must be {"from": "A", "to": "B"}'],
    [{ ...pour, pour: { from: "A", to: "B", by: 1 } }, "pour.by: not a member of a pour"],
    [{ ...pour, pour: { from: 1, to: "B" } }, "pour.from: must be a text"],
    [
      first(box, (t) => delete t.lid),
      "tanks[0].show: only a closed tank, with a lid, shows the areas of its faces",
    ],
    [
      first(box, (t) => (t.water = 2)),
      "tanks[0].water: a tank that shows the areas of its faces holds no water",
    ],
    [
      first(drop, (t) => (t.lid = true)),
      "tanks[0].lid: nothing goes into a closed tank or out of it; leave out things, drop, tap and drain",
    ],
    [
      first(drop, (t) => (t.tap = 2)),
      "tanks[0].tap: a tank has a tap or a drop above it, not both",
    ],
    [
      first(drop, (t) => (t.water = 31)),
      "tanks[0].water: a level of 31 is above the tank's height, 30",
    ],
    [
      first(drop, (t) => (t.water = "?")),
      'tanks[0].water: a "?" stands for where the water reaches after an arrow; before one, show the level',
    ],
    [
      first(drop, (t) => ((t.drop as Obj[])[0]!.block = [30, 10, 10])),
      "tanks[0]: a block of 30 by 10 by 10 does not fit in a tank of 25 by 20 by 30",
    ],
    [
      first(drop, (t) => (t.things = [{ stone: "?" }])),
      'tanks[0].things: a stone of volume "?" is one dropped in from the tank before; give its volume',
    ],
    [
      second(cubes, (t) => (t.tap = 3)),
      "tanks[1]: a tank after an arrow shows the tank before after its drop; it has no tap or drain",
    ],
    [
      first(turn, (t) => delete t.lid),
      "tanks[1].size: only a closed tank turns onto another face; give it the size of the tank before",
    ],
    [
      second(turn, (t) => (t.size = [30, 20, 20])),
      "tanks[1].size: a turned tank keeps its edges, 30, 10, 20, in another order",
    ],
    [
      second(turn, (t) => (t.things = [{ stone: 50 }])),
      "tanks[1]: a tank that is turned holds no things",
    ],
    [
      first(cubes, (t) => delete t.drop),
      "tanks[1].after: the tank before drops nothing in, so a panel after it shows nothing new",
    ],
    [
      second(cubes, (t) => ((t.things as Obj[])[0]!.count = 2)),
      "tanks[1].things: after the drop the tank holds what it held and what fell in, and nothing else",
    ],
    [
      second(pair, (t) => (t.water = "?")),
      "tanks: a picture shows one question mark at most, where its question asks",
    ],
    [
      { kind: "tanks", tanks: [(pair.tanks as Obj[])[0]] },
      'tanks[0].drop: a stone of volume "?" needs a panel after it that shows the tank once it has fallen in',
    ],
    [{ ...pour, pour: { from: "C", to: "B" } }, "pour.from: must name a tank by its label"],
    [
      second(pour, (t) => (t.drop = [{ stone: 50 }])),
      "pour.to: a tank that pours or is poured into is open and has no drop, tap or drain, and follows no arrow",
    ],
    [{ ...pour, pour: { from: "A", to: "A" } }, "pour.to: must name another tank than from"],
    [first(pour, (t) => delete t.water), "pour.from: the tank that pours must show its water"],
    [
      {
        kind: "tanks",
        tanks: ["A", "B", "C", "D"].map((label) => ({
          label,
          size: [10, 10, 60],
          water: 50,
          things: [{ block: [5, 5, 45], color: "red" }],
        })),
      },
      "tanks: 4 tanks with their labels and lines are 817 px across, more than 640; use fewer tanks, shorter labels or fewer things",
    ],
    [
      {
        kind: "tanks",
        tanks: [
          { label: "A", size: [100, 100, 100] },
          { label: "B", size: [5, 5, 5] },
        ],
      },
      "tanks[1].size: drawn to the scale of the others it is too small; make the tanks closer in size",
    ],
    [
      first(drop, (t) => (t.size = [400, 400, 20])),
      "tanks[0].size: it is too flat or too thin to draw; make its edges closer in size",
    ],
    [
      first(drop, (t) => {
        delete t.drop;
        t.things = [{ block: [10, 10, 10], count: 3 }];
      }),
      "tanks[0].things: they do not fit side by side on the bottom; use fewer or smaller things, or a longer tank",
    ],
    [
      first(drop, (t) => ((t.drop as Obj[])[0]!.block = [1, 1, 1])),
      "tanks[0]: a block of 1 by 1 by 1 is too small to draw beside the tank; make it bigger",
    ],
    [
      { kind: "tanks", tanks: [{ size: [60, 6, 40], water: 30, things: [{ stone: 2000 }] }] },
      "tanks[0].size: the tank is too narrow for its stones to lie in it; make it wider",
    ],
    [
      second(pair, (t) => (t.water = 18)),
      "tanks[1].water: the water does not rise, so the stone dropped in has no volume; raise the level after it",
    ],
    [
      {
        kind: "tanks",
        unit: "dm",
        tanks: [{ size: [10, 10, 10], water: 9, things: [{ stone: 1000 }] }],
      },
      "tanks[0].water: at this level the things on the bottom take more room than there is; raise the level or take things out",
    ],
    [
      second(cubes, (t) => (t.water = 10)),
      "tanks[1].water: the water before stands so that it reaches 9 now, not 10",
    ],
    [
      second(brim, (t) => (t.water = 14)),
      "tanks[1].water: the water before stands so that it reaches 15 now, the top, and spills, not 14",
    ],
    [
      second(cubes, (t) => (t.water = "full")),
      "tanks[1].water: the water reaches 9 now, not the top",
    ],
    [
      second(cubes, (t) => delete t.water),
      'tanks[1].water: the water of the tank before is still in it; show its level, "full" or "?"',
    ],
    [
      first(drop, (t) => {
        t.water = 1;
        delete t.drop;
        t.things = [{ stone: 500 }];
      }),
      "tanks[0].things: the stones are drawn 9.8 cm tall and would stand out of water 1 deep; stones lie under water, so raise the level",
    ],
  ];
  for (const [s, problem] of cases)
    assert.ok(refuse(s).includes(problem), `${problem}\n${refuse(s).join("\n")}`);
});
