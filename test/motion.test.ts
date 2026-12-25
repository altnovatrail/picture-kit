import assert from "node:assert/strict";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import { type MotionScene, motion } from "../src/kinds/motion.ts";
import {
  ceil,
  decimal,
  firstAt,
  floor,
  meetings,
  mod,
  number,
  q,
  toNumber,
  write,
} from "../src/kinds/motion-parts.ts";
import { Tongue } from "../src/lang.ts";
import { Pen, textWidth } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { check, render } from "../src/render.ts";
import { drawnWords, examples, latin, uses } from "./uses.ts";

function refuse(scene: unknown): string[] {
  const problems: string[] = [];
  motion.check(scene as Obj, problems);
  return problems;
}

function paint(scene: unknown): { svg: string; width: number; height: number } {
  assert.deepEqual(refuse(scene), []);
  const pen = new Pen();
  const size = motion.draw(scene as Obj, pen);
  return { svg: pen.markup(), ...size };
}

/** drawn counts the elements of a class: movers, marks, places, spans. */
const drawn = (svg: string, what: string) => svg.split(`class="${what}"`).length - 1;

const gallery = examples("motion") as MotionScene[];

const road: Obj = {
  kind: "motion",
  places: [
    { at: 0, label: "A", thing: "place.house" },
    { at: 120, label: "B", thing: "place.castle" },
  ],
  spans: [{ from: "A", to: "B" }],
  movers: [
    { thing: "transport.car", from: "A", way: "right", speed: 50 },
    { thing: "transport.truck", from: "B", way: "left", speed: 70 },
  ],
};

const ring: Obj = {
  kind: "motion",
  track: "ring",
  unit: "m",
  per: "s",
  length: 400,
  places: [
    { at: 0, label: "S" },
    { at: 200, label: "M", thing: "thing.flag" },
  ],
  movers: [
    { thing: "person.boy", label: "Tom", from: "S", way: "clockwise", speed: 5 },
    { thing: "person.girl", label: "Ann", from: "S", way: "anticlockwise", speed: 4 },
  ],
  marks: [{ mover: 0, at: "M" }],
};

const river: Obj = {
  kind: "motion",
  track: "river",
  current: { speed: 3, way: "right" },
  places: [
    { at: 0, label: "A" },
    { at: 30, label: "B" },
  ],
  spans: [{ from: "A", to: "B" }],
  movers: [
    { thing: "nature.wood", from: "A", way: "right", speed: 0 },
    { thing: "transport.sailboat", from: "B", way: "left", speed: 12 },
  ],
};

function variant(base: Obj, change: (s: MotionScene) => void): Obj {
  const s = structuredClone(base) as unknown as MotionScene;
  change(s);
  return s as unknown as Obj;
}

test("every example scene passes the check, keeps its width and draws the same bytes twice", () => {
  assert.ok(gallery.length >= 17);
  for (const [i, scene] of gallery.entries()) {
    const a = paint(scene);
    assert.ok(a.width <= 650, `example ${i}: ${a.width} wide`);
    assert.equal(a.svg, paint(structuredClone(scene)).svg, `example ${i}`);
  }
});

test("a road draws each mover, place and span once, its arrows and its ends", () => {
  const { svg } = paint(road);
  assert.equal(drawn(svg, "road"), 1);
  assert.equal(drawn(svg, "mover"), 2);
  assert.equal(drawn(svg, "way"), 2);
  assert.equal(drawn(svg, "place"), 2);
  assert.equal(drawn(svg, "span"), 1);
  assert.equal(drawn(svg, "length"), 1);
  assert.equal(uses(svg, "1f3e0"), 1);
  assert.ok(svg.includes(">120 km</text>"));
  assert.ok(svg.includes(">50 km/h</text>"));
  // The car of the emoji faces left: going right, it is turned; the lorry going left is not.
  assert.equal(svg.split("matrix(-1 0 0 1").length - 1, 1);
});

test("a mover setting off later and a mark show their times, by the clock or after the start", () => {
  const later = paint(variant(road, (s) => (s.movers[1]!.start = 1.5))).svg;
  assert.ok(later.includes(">1.5 h later</text>"));
  const clocked = paint(
    variant(road, (s) => {
      s.clock = "9:00";
      s.movers[1]!.start = 0.5;
      s.marks = [{ mover: 0, at: "B" }];
    }),
  ).svg;
  assert.ok(clocked.includes(">9:30</text>"));
  assert.ok(clocked.includes(">11:24</text>"));
  assert.equal(drawn(clocked, "mark"), 1);
  const asked = paint(
    variant(road, (s) => {
      s.marks = [{ mover: 0, at: "B" }];
      s.ask = "marks[0]";
    }),
  ).svg;
  assert.ok(asked.includes(">?</text>"));
  assert.ok(!asked.includes("2.4"));
});

test("a river draws its current, piers, a raft that drifts and a boat against the current", () => {
  const { svg } = paint(river);
  assert.equal(drawn(svg, "river"), 1);
  assert.equal(drawn(svg, "current"), 1);
  assert.ok(svg.includes(">current 3 km/h</text>"));
  assert.ok(svg.includes(">drifts</text>"));
  const asked = paint(variant(river, (s) => (s.ask = "current"))).svg;
  assert.ok(asked.includes(">current ?</text>"));
});

test("a ring draws its track, each mover on a disc in its lane, its places, marks and spans", () => {
  const { svg, width } = paint(ring);
  assert.ok(width < 640);
  assert.equal(drawn(svg, "ring"), 1);
  assert.equal(drawn(svg, "mover"), 2);
  assert.equal(drawn(svg, "way"), 2);
  assert.equal(drawn(svg, "place"), 2);
  assert.equal(drawn(svg, "mark"), 1);
  assert.ok(svg.includes(">400 m</text>"));
  assert.ok(svg.includes(">after 40 s</text>"));
  assert.equal(uses(svg, "1f6a9"), 1);
  const spans = paint(
    variant(ring, (s) => {
      s.spans = [
        { from: "S", to: "M" },
        { from: "M", to: "S" },
      ];
      s.ask = "length";
      delete s.marks;
    }),
  ).svg;
  assert.equal(drawn(spans, "span"), 2);
  assert.equal(spans.split(">200 m</text>").length - 1, 2);
  assert.ok(spans.includes(">? m</text>"));
  // A second mover from one place one way runs in the outer lane, its words outside the ring.
  const outer = paint(
    variant(ring, (s) => {
      s.movers[1]!.way = "clockwise";
      delete s.marks;
    }),
  );
  assert.equal(drawn(outer.svg, "mover"), 2);
});

test("two marks of one meeting on a ring stand side by side over one time", () => {
  const met = gallery.at(-1)!;
  const apart = structuredClone(met);
  delete apart.marks![1]!.together;
  const [one, two] = [paint(met), paint(apart)];
  assert.equal(drawn(one.svg, "mark"), 2);
  assert.equal(one.svg.split(">after 15 min</text>").length - 1, 1);
  assert.equal(two.svg.split(">after 15 min</text>").length - 1, 2);
  assert.ok(one.height < two.height && one.width <= two.width);
  assert.equal(motion.describe(met), motion.describe(apart));
  // The two face each other, whichever mark comes first.
  const turned = structuredClone(met);
  turned.marks = [
    { mover: 1, at: "M" },
    { mover: 0, at: "M", together: true },
  ];
  assert.equal(paint(turned).svg, one.svg);
  const refused = (change: (s: MotionScene) => void) => {
    const s = structuredClone(met);
    change(s);
    return refuse(s as unknown as Obj);
  };
  const path = "marks[1].together";
  assert.deepEqual(
    refused((s) => Object.assign(s.marks![1]!, { together: false })),
    [`${path}: must be true, or left out`],
  );
  const joins = "joins the mark before it, of one other mover at the same place";
  assert.deepEqual(
    refused((s) => (s.marks = [{ mover: 0, at: "M", together: true }])),
    [`marks[0].together: ${joins}`],
  );
  assert.deepEqual(
    refused((s) => (s.marks![1]!.at = "S")),
    [`${path}: ${joins}`],
  );
  assert.deepEqual(
    refused((s) => {
      s.movers.push({ thing: "transport.car", from: "M", way: "clockwise", speed: 80 });
      s.marks!.push({ mover: 2, at: "M", together: true });
    }),
    [`marks[2].together: ${joins}`],
  );
  assert.deepEqual(
    refused((s) => (s.ask = "marks[0]")),
    [`${path}: writes one time for two marks, and one of them is asked`],
  );
  assert.deepEqual(
    refused((s) => (s.movers[1]!.speed = 25)),
    [`${path}: the two movers get to M at different times`],
  );
  assert.deepEqual(
    refuse(variant(road, (s) => (s.marks = [{ mover: 0, at: "B", together: true }]))),
    ["marks[0].together: belongs to a ring; the marks of a road stand in rows by themselves"],
  );
});

test("the words say every value the picture writes, and a question mark for the one asked", () => {
  assert.equal(
    motion.describe(road),
    "A straight road from A on the left to B on the right. Places along it, from left to right: A (a house) and B (a castle). Distances: from A to B, 120 km. A car at A goes right at 50 km/h. A lorry at B goes left at 70 km/h.",
  );
  assert.equal(
    motion.describe(river),
    "A river flowing from left to right, its current 3 km/h. Piers along it, from left to right: A and B. Distances: from A to B, 30 km. A log raft at A goes right, downstream, with no speed of its own, drifting with the current. A sailing boat at B goes left, upstream, at 12 km/h in still water.",
  );
  assert.equal(
    motion.describe(ring),
    "A ring track, 400 m round. Places on it, clockwise from the top: S and M (a flag). Tom, a boy, at S goes clockwise at 5 m/s. Ann, a girl, at S goes anticlockwise at 4 m/s. Faded marks show where a mover first gets to: Tom at M after 40 s.",
  );
  assert.equal(
    motion.describe(gallery[16]!),
    "A ring track, 6 km round. The times are clock times; the picture starts at 8:00. Places on it, clockwise from the top: A (a house), B (a fir tree) and C (a tent). Distances: clockwise from A to B, 2 km; clockwise from B to C, 2 km. Kim, a bicycle, at A goes clockwise at 15 km/h, setting off at 8:00. Sam, a scooter, at C goes anticlockwise at 25 km/h, setting off at 8:00.",
  );
  assert.match(
    motion.describe(variant(road, (s) => (s.movers[1]!.start = 1))),
    /setting off 1 h later\./,
  );
  // What the picture shows as "?" the words never tell.
  const hidden: [number, string][] = [
    [1, "12 min"],
    [4, "120 km"],
    [8, "50 km/h"],
    [12, "2 km/h"],
    [14, "400"],
    [17, "10:30"],
  ];
  for (const [i, value] of hidden) {
    const words = motion.describe(gallery[i]!);
    assert.ok(words.includes("question mark"), `${i}`);
    assert.ok(!words.includes(value), `${i}: ${words}`);
  }
  assert.match(
    motion.describe(
      variant(road, (s) => {
        s.movers[0]!.start = 2;
        s.ask = "movers[0].start";
      }),
    ),
    /at 50 km\/h, setting off at a time shown as a question mark\./,
  );
});

test("the check refuses what cannot be drawn or would not move", () => {
  const cases: [Obj, string][] = [
    [{ ...road, colour: "red" }, "colour"],
    [{ ...road, track: "lake" }, "track:"],
    [{ ...road, unit: "mi" }, "unit:"],
    [{ ...road, per: "day" }, "per:"],
    [{ ...road, clock: "25:00" }, 'clock: must be a time of day, as "9:00"'],
    [{ ...ring, clock: "9:00" }, "clock: a clock writes minutes; use per h or min"],
    [variant(ring, (s) => delete s.length), "length:"],
    [{ ...road, length: 100 }, "length: only a ring has a length round"],
    [variant(road, (s) => s.places.pop()), "places:"],
    [variant(road, (s) => ((s.places as unknown[])[1] = 3)), "places[1]: must be a place"],
    [
      variant(road, (s) => (s.places[1]!.label = "A")),
      'places[1].label: "A" names another place too',
    ],
    [
      variant(road, (s) => (s.places[1]!.thing = "place.moon")),
      "places[1].thing: must be an object",
    ],
    [variant(road, (s) => (s.places[1]!.at = 0)), "each further than the one before"],
    [variant(ring, (s) => (s.places[1]!.at = 400)), "places[1].at"],
    [
      variant(road, (s) => (s.spans![0]!.to = "Z")),
      "spans[0].to: must name a place by its label: A, B",
    ],
    [variant(road, (s) => (s.spans![0]!.to = "A")), "spans[0].to: a span goes to another place"],
    [
      variant(road, (s) => s.spans!.push({ from: "B", to: "A" })),
      "spans[1]: joins the same places as another span",
    ],
    [variant(road, (s) => ((s.spans as unknown[])[0] = "A")), "spans[0]: must be a span"],
    [variant(road, (s) => ((s.movers as unknown[])[1] = 1)), "movers[1]: must be a mover"],
    [variant(road, (s) => (s.movers[1]!.thing = "transport.ufo")), "movers[1].thing"],
    [
      variant(ring, (s) => (s.movers[1]!.label = "Tom")),
      'movers[1].label: "Tom" names another mover too',
    ],
    [variant(road, (s) => (s.movers[1]!.from = "Z")), "movers[1].from"],
    [variant(road, (s) => (s.movers[1]!.way = "clockwise")), "movers[1].way"],
    [variant(road, (s) => (s.movers[1]!.speed = 1.234)), "at most two decimals"],
    [
      variant(road, (s) => (s.movers[1]!.speed = 10001)),
      "movers[1].speed: must be from 0 to 10000",
    ],
    [variant(road, (s) => (s.movers[1]!.start = -1)), "movers[1].start"],
    [
      variant(road, (s) => (s.movers[1]!.thing = "transport.car")),
      "movers[1].label: another mover is a car too; give each a label",
    ],
    [variant(road, (s) => (s.movers[1]!.speed = 0)), "only on a river does a mover drift"],
    [
      variant(road, (s) => (s.movers[1]!.way = "right")),
      "movers[1].way: it stands at the end of the road and would go off it; a road open right runs on",
    ],
    [
      { ...variant(road, (s) => (s.movers[1]!.way = "right")), open: "left" },
      "movers[1].way: it stands at the end of the road",
    ],
    [variant(river, (s) => (s.movers[1]!.way = "right")), "it stands at the end of the river"],
    [{ ...road, rate: "per" }, "rate: must be one of each"],
    [{ ...road, open: "up" }, "open: must be one of left, right, both"],
    [{ ...ring, open: "right" }, "open: only a road runs on past its places, not a ring"],
    [{ ...river, open: "both" }, "open: only a road runs on past its places, not a river"],
    [{ ...road, open: "both", places: [], spans: undefined }, "places: must hold at least 1"],
    [
      variant(road, (s) => (s.movers[1]!.label = "Max")),
      "movers: give every mover a label, or none",
    ],
    [{ ...road, current: { speed: 2, way: "right" } }, "current: only a river has a current"],
    [variant(river, (s) => delete s.current), "current: a river has a current"],
    [variant(river, (s) => ((s.current as unknown as Obj).way = "up")), "current.way"],
    [variant(river, (s) => (s.movers[1]!.speed = 3)), "make it faster than the current"],
    [
      variant(river, (s) => (s.current!.way = "left")),
      "movers[0].way: a raft drifts with the current, left",
    ],
    [
      variant(road, (s) => {
        s.clock = "9:00";
        s.movers[1]!.start = 0.01;
      }),
      "movers[1].start: sets off between two whole minutes of the clock",
    ],
    [variant(ring, (s) => ((s.marks as unknown[])[0] = 1)), "marks[0]: must be a mark"],
    [variant(ring, (s) => (s.marks![0]!.mover = 5)), "marks[0].mover"],
    [variant(ring, (s) => (s.marks![0]!.at = "Z")), "marks[0].at"],
    [
      variant(ring, (s) => s.marks!.push({ mover: 0, at: "M" })),
      "marks[1]: marks the same mover at the same place again",
    ],
    [
      variant(road, (s) => (s.marks = [{ mover: 0, at: "A" }])),
      "marks[0].at: the car never gets to A; mark a place ahead of it",
    ],
    [
      variant(road, (s) => (s.marks = [{ mover: 1, at: "A" }])),
      "marks[0]: the lorry gets to A after 12/7 h, which the picture cannot write with two decimals",
    ],
    [{ ...road, ask: "colour" }, "ask: must be one value shown as ?"],
    [{ ...road, ask: "movers[3].speed" }, "ask: there is no movers[3]"],
    [{ ...river, ask: "movers[0].speed" }, "ask: a raft has no speed of its own to ask"],
    [{ ...road, ask: "spans[3]" }, "ask: there is no spans[3]"],
    [{ ...road, ask: "marks[0]" }, "ask: there is no marks[0]"],
    [{ ...road, ask: "current" }, "ask: only a river has a current"],
    [{ ...road, ask: "length" }, "ask: only a ring has a length round"],
    [
      variant(road, (s) => s.places.splice(1, 0, { at: 2, label: "C" })),
      "places[1]: A and C stand too close to be drawn apart",
    ],
    [
      variant(road, (s) => {
        s.places.splice(1, 0, { at: 10, label: "C" });
        s.spans = [{ from: "A", to: "C" }];
      }),
      "spans[0]: is too short to hold its length",
    ],
    [
      variant(ring, (s) => (s.places[1]!.at = 6)),
      "places[1]: S and M stand too close round the ring",
    ],
    [
      variant(ring, (s) => {
        s.places[1]!.at = 40;
        s.movers[1]!.from = "M";
        s.movers[1]!.way = "clockwise";
        delete s.marks;
      }),
      "movers[1]: stands over movers[0] or its arrow on the track",
    ],
    [
      variant(ring, (s) => {
        delete s.marks;
        for (const m of s.movers) m.way = "clockwise";
        s.movers.push({ thing: "animal.dog", label: "Rex", from: "S", way: "clockwise", speed: 2 });
      }),
      "movers[2]: a place has two lanes; at most two movers set off from it one way",
    ],
    [
      {
        ...ring,
        places: [
          { at: 100, label: "East", thing: "place.house" },
          { at: 300, label: "West", thing: "place.castle" },
        ],
        movers: [
          { thing: "person.boy", label: "Tom", from: "East", way: "clockwise", speed: 5 },
          { thing: "person.girl", label: "Ann", from: "East", way: "anticlockwise", speed: 4 },
          { thing: "animal.dog", label: "Rex", from: "West", way: "clockwise", speed: 2 },
        ],
        marks: [
          { mover: 0, at: "West" },
          { mover: 1, at: "West" },
          { mover: 2, at: "East" },
        ],
      },
      "places: the ring with its labels, things, marks and spans would be",
    ],
  ];
  for (const [scene, fragment] of cases) {
    const problems = refuse(scene);
    assert.ok(
      problems.some((p) => p.includes(fragment)),
      `${fragment}\n${problems.join("\n")}`,
    );
  }
});

test("the fractions of motion stay exact, and runs meet where the sums say", () => {
  assert.deepEqual(q(2, -4), { n: -1n, d: 2n });
  assert.throws(() => q(1, 0), RangeError);
  assert.equal(floor(q(-3, 2)), -2n);
  assert.equal(ceil(q(-3, 2)), -1n);
  assert.equal(floor(q(7, 2)), 3n);
  assert.deepEqual(mod(q(-1), q(5)), q(4));
  assert.equal(write(q(1, 3)), "1/3");
  assert.equal(write(q(-5, 4)), "-1.25");
  assert.equal(write(q(6)), "6");
  assert.equal(number(q(5, 2)), 2.5);
  assert.equal(toNumber(q(1, 4)), 0.25);
  assert.equal(decimal(q(1, 40)), true);
  assert.equal(decimal(q(1, 6)), false);
  // Two runners round a ring of 10 at 3 and 1, the same way: they meet every 5.
  const a = { p0: q(0), u: q(3), s: q(0) };
  const b = { p0: q(0), u: q(1), s: q(0) };
  assert.deepEqual(meetings(a, b, q(10), q(15), 99), [q(5), q(10), q(15)]);
  assert.deepEqual(meetings(a, b, q(10), undefined, 2), [q(5), q(10)]);
  assert.deepEqual(meetings(b, a, q(10), q(6), 99), [q(5)]);
  // On a road one waits, then sets off after the other, which stops at the end and is caught there.
  const lead = { p0: q(0), u: q(2), s: q(0), e: q(5) };
  const late = { p0: q(0), u: q(5), s: q(1) };
  assert.deepEqual(meetings(lead, late, undefined, undefined, 9), [q(5, 3)]);
  const slow = { p0: q(0), u: q(1), s: q(0), e: q(4) };
  const fast = { p0: q(0), u: q(4), s: q(2) };
  assert.deepEqual(meetings(slow, fast, undefined, undefined, 9), [q(8, 3)]);
  assert.deepEqual(meetings(slow, slow, undefined, undefined, 9), []);
  assert.deepEqual(firstAt(lead, q(6), undefined), q(3));
  assert.equal(firstAt(lead, q(12), undefined), undefined);
  assert.equal(firstAt(lead, q(-1), undefined), undefined);
  assert.equal(firstAt({ p0: q(0), u: q(0), s: q(0) }, q(1), undefined), undefined);
  assert.deepEqual(firstAt({ p0: q(2), u: q(-1), s: q(1) }, q(2), q(10)), q(11));
  assert.deepEqual(firstAt({ p0: q(2), u: q(-1), s: q(0) }, q(9), q(10)), q(3));
});

const bothWays = gallery[20] as unknown as Obj;
const chase = gallery[21] as unknown as Obj;
const lake = gallery[22] as unknown as Obj;

test("rate each writes how far a mover goes in a unit of time, over an arrow as long", () => {
  const each = paint({ ...road, rate: "each" }).svg;
  assert.ok(each.includes(">50 km each hour</text>"));
  assert.ok(each.includes(">120 km</text>"));
  assert.ok(!each.includes("/h"));
  // The words stand clear of the mover: its middle at x, the emoji 20 to each side.
  const words = /<text x="([\d.]+)"[^>]*>50 km each hour</.exec(each)!;
  const car = /<g class="mover"><g transform="matrix\(-1 0 0 1 ([\d.]+) 0\)">/.exec(each)!;
  const half = (textWidth("50 km each hour", 15) + 4) / 2;
  assert.ok(Number(words[1]) - half >= Number(car[1]) / 2 + 20);
  const hidden = { ...road, rate: "each", ask: "movers[0].speed" };
  assert.ok(paint(hidden).svg.includes(">? km each hour</text>"));
  assert.equal(
    motion.describe(hidden),
    "A straight road from A on the left to B on the right. Places along it, from left to right: A (a house) and B (a castle). Distances: from A to B, 120 km. A car at A goes right, ? km each hour. A lorry at B goes left, 70 km each hour.",
  );
  const stream = { ...river, rate: "each" };
  assert.ok(paint(stream).svg.includes(">current 3 km each hour</text>"));
  assert.ok(paint({ ...stream, ask: "current" }).svg.includes(">current ? km each hour</text>"));
  assert.equal(
    motion.describe({ ...stream, ask: "current" }),
    "A river flowing from left to right, its current ? km each hour. Piers along it, from left to right: A and B. Distances: from A to B, 30 km. A log raft at A goes right, downstream, drifting with the current. A sailing boat at B goes left, upstream, 12 km each hour in still water.",
  );
  assert.ok(paint({ ...ring, rate: "each" }).svg.includes(">5 m each second</text>"));
  for (const track of [road, river, ring])
    assert.doesNotMatch(motion.describe({ ...track, rate: "each" }), /speed|\//);
  // On a ring the words stand outside it, of two that go one way one over the other.
  const { svg } = paint(variant(lake, (s) => (s.movers[1]!.way = "clockwise")));
  assert.deepEqual(drawnWords(svg), [
    "T",
    "Mia",
    "50 m each minute",
    "Leo",
    "40 m each minute",
    "900 m",
    "round",
  ]);
});

test("an open road fades out past its end, from one place too, and the words say so", () => {
  const faded = (svg: string) => svg.split("<g opacity=").length - 1;
  assert.equal(faded(paint(bothWays).svg), 8);
  assert.equal(faded(paint(chase).svg), 4);
  assert.equal(faded(paint(road).svg), 0);
  assert.equal(drawn(paint(bothWays).svg, "road"), 1);
  const roads: [Obj, string][] = [
    [bothWays, "A straight road that runs on past T both ways. One place on it: T (a tent)."],
    [
      variant(bothWays, (s) => {
        s.open = "right";
        s.movers.shift();
      }),
      "A straight road that starts at T and runs on to the right. One place",
    ],
    [
      chase,
      "A straight road from B on the left that runs on past A on the right. Places along it, from left to right: B and A.",
    ],
    [
      { ...road, open: "left" },
      "A straight road from B on the right that runs on past A on the left.",
    ],
    [
      { ...road, open: "both" },
      "A straight road that runs on past A on the left and past B on the right.",
    ],
  ];
  for (const [scene, words] of roads) {
    const { width } = paint(scene);
    assert.ok(width <= 641);
    assert.ok(motion.describe(scene).startsWith(words), motion.describe(scene));
  }
});

test("the words of motion in Russian, and the texts drawn on it", () => {
  const ru = new Tongue("ru");
  const cases: [Obj, string, string[]][] = [
    [
      bothWays,
      "Прямая дорога идёт дальше в обе стороны от точки T. Точка на ней: T (палатка). Беа, черепаха, движется из точки T влево, 4 м в минуту. Пип, ёж, движется из точки T вправо, 5 м в минуту.",
      ["4 м в минуту", "Беа", "5 м в минуту", "Пип", "T"],
    ],
    [
      variant(bothWays, (s) => {
        s.open = "left";
        s.movers.pop();
        s.movers[0]!.start = 1.5;
        s.ask = "movers[0].speed";
      }),
      "Прямая дорога начинается в точке T и идёт дальше влево. Точка на ней: T (палатка). Беа, черепаха, движется из точки T влево, ? м в минуту, отправление через 1,5 мин.",
      ["? м в минуту", "через 1,5 мин", "Беа", "T"],
    ],
    [
      chase,
      "Прямая дорога начинается слева в точке B и идёт дальше вправо за точку A. Точки на ней слева направо: B и A. Расстояния: от B до A — 200 м. Ана, девочка, движется из точки A вправо, 40 м в минуту. Бен, мальчик, движется из точки B вправо, 60 м в минуту.",
      ["40 м в минуту", "Ана", "60 м в минуту", "Бен", "B", "A", "200 м"],
    ],
    [
      variant(road, (s) => {
        s.marks = [{ mover: 0, at: "B" }];
        s.movers[1]!.start = 1;
        s.ask = "movers[1].start";
      }),
      "Прямая дорога от точки A слева до точки B справа. Точки на ней слева направо: A (дом) и B (замок). Расстояния: от A до B — 120 км. Машина движется из точки A вправо, скорость 50 км/ч. Грузовик движется из точки B влево, скорость 70 км/ч, время отправления показано знаком вопроса. Бледные картинки показывают, где и когда кто оказывается в первый раз: машина в точке B через 2,4 ч.",
      ["50 км/ч", "70 км/ч", "через ?", "через 2,4 ч", "A", "B", "120 км"],
    ],
    [
      river,
      "Река течёт слева направо, скорость течения 3 км/ч. Причалы на ней слева направо: A и B. Расстояния: от A до B — 30 км. Плот движется из точки A вправо, по течению, без собственного хода, только вместе с течением. Парусник движется из точки B влево, против течения, скорость 12 км/ч в стоячей воде.",
      ["по течению", "12 км/ч", "течение 3 км/ч", "A", "B", "30 км"],
    ],
    [
      { ...river, rate: "each", ask: "current" },
      "Река течёт слева направо, течение ? км в час. Причалы на ней слева направо: A и B. Расстояния: от A до B — 30 км. Плот движется из точки A вправо, по течению, без собственного хода, только вместе с течением. Парусник движется из точки B влево, против течения, 12 км в час в стоячей воде.",
      ["по течению", "12 км в час", "течение ? км в час", "A", "B", "30 км"],
    ],
    [
      ring,
      "Кольцевая дорожка, длина круга 400 м. Точки на ней по часовой стрелке, начиная сверху: S и M (флажок). Том, мальчик, движется из точки S по часовой стрелке, скорость 5 м/с. Энн, девочка, движется из точки S против часовой стрелки, скорость 4 м/с. Бледные картинки показывают, где и когда кто оказывается в первый раз: Том в точке M через 40 с.",
      ["S", "M", "через 40 с", "5 м/с", "Том", "4 м/с", "Энн", "400 м", "по кругу"],
    ],
  ];
  for (const [scene, words, texts] of cases) {
    assert.deepEqual(refuse(scene), []);
    assert.equal(motion.describe(scene, ru), words);
    const picture = render(scene, noto, { lang: "ru" });
    assert.equal(picture.alt, words);
    assert.deepEqual(drawnWords(picture.svg), texts);
  }
  assert.match(
    motion.describe({ ...road, open: "both" }, ru),
    /^Прямая дорога идёт дальше влево за точку A и вправо за точку B\. /,
  );
  assert.match(
    motion.describe({ ...road, open: "left" }, ru),
    /^Прямая дорога начинается справа в точке B и идёт дальше влево за точку A\. /,
  );
  // A name with no Russian is refused; one too long for its place too, though English holds it.
  const named = variant(lake, (s) => (s.movers[0]!.label = "Zq"));
  assert.deepEqual(check(named, { lang: "ru" }), [
    '"Zq": no words in ru; give them in the texts of the language',
  ]);
  const long = check(
    {
      ...road,
      places: [
        { at: 0, label: "Ab" },
        { at: 120, label: "Cd" },
      ],
      spans: undefined,
      movers: [{ thing: "transport.car", from: "Ab", way: "right", speed: 5 }],
    },
    { lang: "ru", texts: { Ab: "А".repeat(60), Cd: "Б" } },
  );
  assert.match(long.join("\n"), /places: the picture would be \d+ px wide|stand too close/);
});

test("every example of motion has its words in Russian, in the picture and in its text", () => {
  for (const [i, scene] of gallery.entries()) {
    const ru = render(scene, noto, { lang: "ru" });
    assert.deepEqual(latin(ru.alt), [], `example ${i + 1}`);
    assert.deepEqual(latin(drawnWords(ru.svg).join(" ")), [], `example ${i + 1}`);
    assert.ok(ru.width <= 641, `example ${i + 1}: ${ru.width} wide`);
  }
});

test("a mark too near its mover stands in a row above it, and one further on in its row", () => {
  const scene = (at: number) => ({
    kind: "motion",
    unit: "km",
    per: "h",
    places: [
      { at: 0, label: "A" },
      { at, label: "M" },
      { at: 100, label: "B" },
    ],
    movers: [
      { thing: "person.child", from: "A", way: "right", speed: 5 },
      { thing: "transport.bicycle", from: "B", way: "left", speed: 5 },
    ],
    marks: [
      { mover: 0, at: "M" },
      { mover: 1, at: "M" },
    ],
  });
  const heights = (at: number) => {
    const { svg, height } = paint(scene(at));
    const ys = [...svg.matchAll(/<text [^>]*y="([\d.]+)"[^>]*>after /g)].map((m) => Number(m[1]));
    return { ys, height };
  };
  const far = heights(50);
  const near = heights(10);
  assert.equal(far.ys.length, 2);
  // A row is 70 px: the child's own, its mark's over it, and the bicycle's mark over both.
  assert.equal(near.height - far.height, 70);
  assert.equal(Math.round(near.ys[0]! - near.ys[1]!), 70);
  assert.equal(Math.round(far.ys[0]! - far.ys[1]!), 70);
});

// --- trains ------------------------------------------------------------------------------------

const train = gallery[24] as unknown as Obj;
const widthOf = (svg: string) => {
  const line = /<path d="M([\d.]+) [\d.]+H([\d.]+)M[^"]*"[^>]*class="train"/.exec(svg)!;
  return Math.abs(Number(line[2]) - Number(line[1]));
};

test("a train is drawn to the scale of its places, its carriages behind it and its length over it", () => {
  const { svg, width } = paint(train);
  assert.ok(width <= 650);
  assert.equal(drawn(svg, "mover"), 1);
  assert.equal(drawn(svg, "train"), 1);
  assert.equal(drawn(svg, "carriage"), 2);
  assert.ok(svg.includes(">160 m</text>"));
  const span = /<path d="M([\d.]+) [\d.]+H([\d.]+)M[^"]*"[^>]*class="span"/.exec(svg)!;
  const px = (Number(span[2]) - Number(span[1])) / 440;
  assert.ok(Math.abs(widthOf(svg) - 160 * px) < 0.1);
  // A short train on a long road keeps its engine and one carriage.
  const short = paint(variant(train, (s) => (s.movers[0]!.length = 5))).svg;
  assert.equal(drawn(short, "carriage"), 1);
  assert.ok(Math.abs(widthOf(short) - 78) < 0.1);
  // By one place there is no scale: the longer of two trains is drawn longer, up to three times.
  const post = (length: number) =>
    paint(
      variant(train, (s) => {
        s.places.pop();
        delete s.spans;
        s.movers[0]!.label = "Tom";
        const two = { ...s.movers[0]!, label: "Max", way: "left" as const, length };
        s.movers = [two, s.movers[0]!];
      }),
    ).svg;
  assert.ok(Math.abs(widthOf(post(240)) - 78 * 1.5) < 0.1);
  assert.ok(Math.abs(widthOf(post(10000)) - 78 * 3) < 0.1);
  const asked = paint(variant(train, (s) => (s.ask = "movers[0].length"))).svg;
  assert.ok(asked.includes(">?</text>"));
  assert.ok(!asked.includes("160"));
});

test("a mark of a train stands with its front at the place, and its time behind its end", () => {
  const scene = variant(train, (s) => {
    delete s.rate;
    s.movers[0]!.start = 5;
    s.marks = [{ mover: 0, at: "B" }];
  });
  const { svg } = paint(scene);
  assert.ok(svg.includes(">5 s later</text>"));
  const place =
    /<g class="place"><circle cx="([\d.]+)"[\s\S]*?<g class="place"><circle cx="([\d.]+)"/;
  const ghost = /<g class="mark"[^>]*><g transform="matrix\(-1 0 0 1 ([\d.]+) 0\)">/.exec(svg)!;
  assert.ok(Math.abs(Number(ghost[1]) / 2 + 15 - Number(place.exec(svg)![2])) < 0.1);
});

test("the words say how long a train is and where its front stands, or a question mark", () => {
  const road = "A straight road that runs on past A on the left and past B on the right.";
  assert.equal(
    motion.describe(train),
    `${road} Places along it, from left to right: A and B. Distances: from A to B, 440 m. A locomotive with carriages, 160 m long, its front at A, goes right, 20 m each second.`,
  );
  assert.match(
    motion.describe(variant(gallery[25] as unknown as Obj, (s) => delete s.rate)),
    /Tom, a locomotive with carriages, 160 m long, its front at A, goes right at 15 m\/s\. Max, a/,
  );
  const asked = variant(train, (s) => (s.ask = "movers[0].length"));
  assert.match(motion.describe(asked), /carriages, its length shown as a question mark, its front/);
  assert.ok(!motion.describe(asked).includes("160"));
  const ru = new Tongue("ru");
  assert.match(
    motion.describe(train, ru),
    /Паровоз с вагонами длиной 160 м, начало поезда в точке A, движется вправо, 20 м в секунду\.$/,
  );
  assert.match(
    motion.describe(asked, ru),
    /Паровоз с вагонами, длина показана знаком вопроса, нач/,
  );
  assert.match(motion.describe(gallery[25]!, ru), /Том, паровоз с вагонами длиной 160 м, начало/);
  for (const scene of [train, asked]) assert.deepEqual(latin(motion.describe(scene, ru)), []);
  const drawnRu = drawnWords(render(train, noto, { lang: "ru" }).svg);
  assert.ok(drawnRu.includes("160 м"));
});

test("trains keep to the widest picture and to a phone, however long they are", () => {
  for (const length of [1, 160, 440, 1500]) {
    const scene = variant(train, (s) => (s.movers[0]!.length = length));
    assert.ok(paint(scene).width <= 650, String(length));
    for (const lang of ["en", "ru"] as const)
      assert.ok(render(scene, noto, { lang, sheet: "narrow" }).width <= 640, String(length));
  }
  assert.match(
    refuse(variant(train, (s) => (s.movers[0]!.length = 10000)))[0]!,
    /places\[1\]: A and B stand too close/,
  );
});

test("a length is a train's alone, on a road that holds it", () => {
  const cases: [Obj, string][] = [
    [variant(train, (s) => (s.movers[0]!.length = 0)), "movers[0].length: must be from 1 to 10000"],
    [
      variant(train, (s) => (s.movers[0]!.length = 1.5)),
      "movers[0].length: must be a whole number",
    ],
    [
      variant(train, (s) => (s.movers[0]!.thing = "transport.bus")),
      "movers[0].length: only a train has a length, a mover whose thing is transport.locomotive",
    ],
    [
      variant(ring, (s) => (s.movers[0]!.length = 5)),
      "movers[0].length: only a mover on a road has a length",
    ],
    [variant(river, (s) => (s.movers[1]!.length = 5)), "only a mover on a road has a length"],
    [
      variant(train, (s) => (s.open = "right")),
      "movers[0].length: its last carriage would stand past A, where the road ends; a road open left runs on",
    ],
    [
      variant(train, (s) => {
        s.open = "left";
        Object.assign(s.movers[0]!, { from: "B", way: "left" });
      }),
      "movers[0].length: its last carriage would stand past B, where the road ends; a road open right runs on",
    ],
    [variant(road, (s) => (s.ask = "movers[0].length")), "ask: movers[0] has no length to ask"],
  ];
  for (const [scene, problem] of cases)
    assert.ok(
      refuse(scene).some((p) => p.includes(problem)),
      `${problem}: ${refuse(scene).join("; ")}`,
    );
  // On a road that ends, a train may stand with its last carriage at the very end.
  const fits = variant(train, (s) => {
    s.open = "right";
    s.movers[0]!.from = "B";
    s.movers[0]!.length = 440;
  });
  assert.deepEqual(refuse(fits), []);
});

test("the words of two who go one way from one place stand one just over the other, off the place", () => {
  const two = (more: Obj = {}): Obj => ({
    kind: "motion",
    track: "ring",
    unit: "m",
    rate: "each",
    per: "min",
    length: 900,
    places: [{ at: 0, label: "S", thing: "nature.fir" }],
    movers: [
      { thing: "animal.horse", from: "S", way: "clockwise", speed: 110 },
      { thing: "animal.sheep", from: "S", way: "clockwise", speed: 60 },
    ],
    ...more,
  });
  const rows = (scene: Obj) =>
    [...paint(scene).svg.matchAll(/<text x="[-\d.]+" y="([-\d.]+)"[^>]*>\d+ m each minute</g)].map(
      (m) => Number(m[1]),
    );
  for (const scene of [
    two(),
    two({
      places: [
        { at: 0, label: "S" },
        { at: 180, label: "M" },
      ],
      spans: [{ from: "S", to: "M" }],
    }),
  ]) {
    const [inner, outer] = rows(scene) as [number, number];
    assert.ok(inner - outer >= 20 && inner - outer < 24, `${inner - outer}`);
  }
});
