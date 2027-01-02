import assert from "node:assert/strict";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import type { Say } from "../src/lang.ts";
import { check, describe, render } from "../src/render.ts";
import { prove } from "../src/solve/index.ts";
import { motionSolver } from "../src/solve/motion.ts";
import { drawnWords, latin, texts, uses } from "./uses.ts";

const places = {
  Farm: "Ферма",
  Square: "Площадь",
  Bridge: "Мост",
  Village: "Деревня",
  Lake: "Озеро",
};
const ru: Say = { lang: "ru", texts: { ...texts, ...places, Boat: "Лодка", Ball: "Мяч" } };
const phone = (say: Say = {}): Say => ({ ...say, sheet: "phone" });
/** The width a phone gives a picture, in CSS pixels, and the least size at which a word reads there. */
const [phoneWide, legible] = [358, 9];

const road = {
  kind: "motion",
  rate: "untold",
  places: [
    { at: 0, label: "Farm" },
    { at: 10, label: "Square" },
  ],
  movers: [
    { thing: "transport.bus", from: "Farm", way: "right" },
    { thing: "person.girl", from: "Square", way: "left" },
  ],
};
const river = {
  kind: "motion",
  track: "river",
  rate: "untold",
  current: { way: "right" },
  places: [
    { at: 0, label: "A" },
    { at: 50, label: "Bridge" },
    { at: 100, label: "B" },
  ],
  movers: [
    { thing: "transport.sailboat", label: "Boat", from: "Bridge", way: "left" },
    { thing: "toy.soccer-ball", label: "Ball", from: "Bridge", way: "right", speed: 0 },
  ],
};
const ring = {
  kind: "motion",
  track: "ring",
  rate: "untold",
  places: [{ at: 0, label: "S" }],
  movers: [
    { thing: "transport.locomotive", label: "Red", from: "S", way: "clockwise" },
    { thing: "transport.locomotive", label: "Blue", from: "S", way: "clockwise" },
  ],
};
const hills = {
  kind: "motion",
  hills: ["up", "down", "up"],
  places: [{ label: "Village", thing: "place.house" }, { label: "Lake" }],
};

/** sizes are the sizes of a picture's words as a phone shows them. */
function sizes(scene: unknown, say: Say): number[] {
  const { svg, width } = render(scene, noto, phone(say));
  const by = Math.min(1, phoneWide / width);
  return [...svg.matchAll(/<text[^>]* font-size="([\d.]+)"/g)].map((m) => Number(m[1]) * by);
}

test("rate untold writes no speed and no distance, in the picture and in the words", () => {
  assert.deepEqual(drawnWords(render(road, noto).svg), ["Farm", "Square"]);
  assert.equal(
    describe(road),
    "A straight road from Farm on the left to Square on the right. Places along it, from left to right: Farm and Square. A bus at Farm goes right. A girl at Square goes left. No speeds and no distances are shown.",
  );
  assert.deepEqual(drawnWords(render(river, noto).svg).sort(), [
    "A",
    "B",
    "Ball",
    "Boat",
    "Bridge",
    "current",
    "drifts",
  ]);
  assert.equal(
    describe(river),
    "A river flowing from left to right. Piers along it, from left to right: A, Bridge and B. Boat, a sailing boat, at Bridge goes left, upstream. Ball, a football, at Bridge goes right, downstream, drifting with the current. No speeds and no distances are shown.",
  );
  // The ring has nothing in its middle, and two of one place and way have their names apart.
  assert.deepEqual(drawnWords(render(ring, noto).svg).sort(), ["Blue", "Red", "S"]);
  assert.match(
    describe(ring),
    /^A ring track\. Places on it.* No speeds and no distances are shown\.$/,
  );
  const timed = { ...road, clock: "8:00" };
  assert.match(describe(timed), /^The times are clock times; .* goes left, setting off at 8:00\./);
});

test("rate untold is said and drawn in Russian, and reads on a phone in both languages", () => {
  assert.equal(
    describe(river, ru),
    "Река течёт слева направо. Причалы на ней слева направо: A, Мост и B. Лодка, парусник, движется из точки Мост влево, против течения. Мяч, футбольный мяч, движется из точки Мост вправо, по течению, без собственного хода, только вместе с течением. Скорости и расстояния не показаны.",
  );
  assert.match(describe(ring, ru), /^Кольцевая дорожка\. .*Скорости и расстояния не показаны\.$/);
  assert.ok(drawnWords(render(river, noto, ru).svg).includes("течение"));
  for (const scene of [road, river, ring, hills])
    for (const say of [{}, ru]) {
      assert.deepEqual(check(scene, phone(say)), []);
      assert.ok(Math.min(...sizes(scene, say)) >= legible, describe(scene));
      assert.ok(render(scene, noto, phone(say)).width <= 424);
    }
  for (const scene of [road, river, ring, hills]) {
    const { svg, alt } = render(scene, noto, ru);
    assert.deepEqual(latin(`${alt} ${drawnWords(svg).join(" ")}`), []);
  }
});

test("the places of an untold ring stand at their degrees from the top", () => {
  const at = (degrees: number) => {
    const places = [
      { at: 0, label: "S" },
      { at: degrees, label: "M" },
    ];
    const { svg } = render({ ...ring, places, movers: ring.movers.slice(0, 1) }, noto);
    const mark = [...svg.matchAll(/<g class="place"><path d="M([-\d.]+) ([-\d.]+)L/g)][1]!;
    return [Number(mark[1]), Number(mark[2])];
  };
  const [right, low] = [at(90), at(180)];
  assert.ok(Math.abs(right[1]!) < 0.1 && right[0]! > 50);
  assert.ok(Math.abs(low[0]!) < 0.1 && low[1]! > 50);
  const far = { ...ring, places: [{ at: 360, label: "S" }] };
  assert.deepEqual(check(far), ["places[0].at: must be from 0 to 359"]);
});

test("rate untold refuses whatever would tell a speed or a distance", () => {
  const mover = (more: object) => ({ ...road, movers: [{ ...road.movers[0], ...more }] });
  for (const [scene, problem] of [
    [mover({ speed: 50 }), /^movers\[0\]\.speed: rate "untold" tells no speed/],
    [mover({ speed: 0 }), /^movers\[0\]\.speed: only on a river/],
    [mover({ length: 5 }), /^movers\[0\]\.length: rate "untold" draws no train/],
    [mover({ stops: [{ at: "Square", for: 1 }] }), /^movers\[0\]\.stops: rate "untold"/],
    [{ ...road, unit: "m" }, /^unit: rate "untold" shows no speed and no distance/],
    [{ ...road, spans: [{ from: "Farm", to: "Square" }] }, /^spans: rate "untold"/],
    [{ ...road, marks: [{ mover: 0, at: "Square" }] }, /^marks: rate "untold"/],
    [{ ...road, ask: "movers[0].start" }, /^ask: rate "untold"/],
    [{ ...ring, length: 400 }, /^length: rate "untold"/],
    [{ ...river, current: { way: "right", speed: 3 } }, /^current\.speed: rate "untold"/],
    [{ ...river, current: { way: "left" } }, /^movers\[1\]\.way: a raft drifts with the current/],
  ] as const) {
    assert.equal(check(scene).length, 1, JSON.stringify(check(scene)));
    assert.match(check(scene)[0]!, problem);
  }
  const bare = { ...road, rate: "each" };
  assert.deepEqual(check(bare), [
    "movers[0].speed: must be a number with at most two decimals",
    "movers[1].speed: must be a number with at most two decimals",
  ]);
  const { movers: _, ...empty } = road;
  assert.deepEqual(check(empty), ["movers: must be a list"]);
});

test("the questions of movers refuse a scene that tells no speed, and one of hills", () => {
  const refuses = (scene: unknown, question: unknown, problem: RegExp) =>
    assert.throws(() => prove("motion", scene, question), problem);
  for (const question of [
    { ask: "meet-time", of: [0, 1] },
    { ask: "first-to", to: "Square" },
    { ask: "distance", from: "Farm", to: "Square" },
    { ask: "in-the-middle", want: "speed", between: [0, 1] },
  ]) {
    refuses(
      road,
      question,
      /rate: .* needs the speeds and distances, and rate "untold" gives none/,
    );
    refuses(hills, question, /hills: .* reads movers, and a road of hills has none/);
  }
  assert.deepEqual(motionSolver.facts(river as never), [
    "movers[0].from",
    "movers[0].way",
    "movers[1].from",
    "movers[1].way",
    "movers[1].speed",
    "current",
  ]);
  assert.deepEqual(motionSolver.facts(hills as never), ["hills"]);
});

/** corners are the points of the broken line a road of hills is drawn as. */
function corners(scene: unknown, say: Say = {}): { x: number; y: number }[] {
  const d = /<path d="([^"]*)"[^>]*class="hills"/.exec(render(scene, noto, say).svg)![1]!;
  return [...d.matchAll(/[ML]([\d.]+) ([\d.]+)/g)].map((m) => ({
    x: Number(m[1]),
    y: Number(m[2]),
  }));
}

test("a road of hills is drawn as it goes, with no length, and said so", () => {
  for (const ways of [
    ["up", "down", "up"],
    ["level", "down", "up", "level", "down", "level"],
    ["down", "level", "down", "up"],
  ])
    for (const say of [{}, phone()]) {
      const scene = { ...hills, hills: ways };
      // The first point is the stub before the first place.
      const line = corners(scene, say).slice(1);
      const goes = line
        .slice(1)
        .map((p, i) => (p.y < line[i]!.y ? "up" : p.y > line[i]!.y ? "down" : "level"));
      assert.deepEqual(goes, ways);
      const wide = line.slice(1).map((p, i) => Math.round(p.x - line[i]!.x));
      assert.ok(wide.every((w, i) => i === 0 || w !== wide[i - 1]));
      assert.deepEqual(drawnWords(render(scene, noto, say).svg), ["Village", "Lake"]);
    }
  assert.equal(uses(render(hills, noto).svg, "1f3e0"), 1);
  assert.equal(
    describe(hills),
    "A road over hills from Village (a house) on the left to Lake on the right. From left to right it goes up, down, then up. No length is shown.",
  );
  assert.equal(
    describe({ ...hills, track: "road", hills: ["level", "up", "level"] }, ru),
    "Дорога с холмами от точки Деревня (дом) слева до точки Озеро справа. Слева направо она идёт ровно, вверх, потом ровно. Длины не показаны.",
  );
});

test("a road of hills refuses a length, a mover and two pieces that are one", () => {
  const places = hills.places;
  for (const [more, problem] of [
    [{ hills: ["up", "down"] }, "hills: must hold at least 3"],
    [
      { hills: ["up", "up", "down"] },
      "hills[1]: goes up as the piece before it, so the two are one",
    ],
    [{ hills: ["up", "flat", "down"] }, "hills[1]: must be one of up, down, level"],
    [{ hills: "up" }, "hills: must be a list"],
    [{ track: "river" }, "hills: only a road has hills"],
    [{ movers: road.movers }, "scene.movers: not a member of a road of hills"],
    [{ unit: "m" }, "scene.unit: not a member of a road of hills"],
    [{ places: [places[0]] }, "places: must hold at least 2"],
    [{ places: [places[0], places[0]] }, 'places[1].label: "Village" names another place too'],
    [{ places: [places[0], "Lake"] }, 'places[1]: must be a place, as {"label": "Lake"}'],
    [
      { places: [places[0], { label: "Lake", at: 5 }] },
      "places[1].at: a road of hills tells no distance; leave at out",
    ],
    [
      { places: [places[0], { label: "Lake", thing: "lake" }] },
      'places[1].thing: must be an object of the list, as "place.house"',
    ],
  ] as const)
    assert.ok(
      check({ ...hills, ...more }).includes(problem),
      JSON.stringify(check({ ...hills, ...more })),
    );
});
