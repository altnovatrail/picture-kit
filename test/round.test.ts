import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import {
  arcValue,
  drawnPlaces,
  gapsOf,
  nameOf,
  opposite,
  type RoundScene,
  round,
  turnsOf,
  wrap,
} from "../src/kinds/round.ts";
import { objects } from "../src/objects.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { examples, uses } from "./uses.ts";

function checked(scene: Obj): string[] {
  const problems: string[] = [];
  round.check(scene, problems);
  return problems;
}

function drawn(scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(checked(scene), []);
  const pen = new Pen();
  const size = round.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

function parts(svg: string, name: string): number {
  return svg.split(`class="${name}"`).length - 1;
}

const code = (id: string) => objects[id]!.code;
const texts = (svg: string, t: string) => svg.split(`>${t}</text>`).length - 1;
const cat = (at: number, more: Obj = {}): Obj => ({ at, thing: "animal.cat", ...more });

const table: Obj = {
  kind: "round",
  count: 6,
  look: "table",
  places: [
    { at: 1, thing: "person.girl", label: "Mia" },
    { at: 2, thing: "person.boy", label: "Leo" },
    { at: 3, thing: { ask: true } },
    { at: 5, thing: "person.girl", label: "Ivy", fill: "yellow" },
  ],
};

test("every place, thing, name, number, line, arc, jump and cross is drawn once", () => {
  const t = drawn(table).svg;
  assert.equal(parts(t, "place"), 6);
  assert.equal(uses(t, code("person.girl")), 2);
  assert.equal(uses(t, code("person.boy")), 1);
  for (const name of ["Mia", "Leo", "Ivy", "?"]) assert.equal(texts(t, name), 1, name);
  assert.equal(parts(t, "table"), 1);

  const counted = drawn({
    kind: "round",
    count: 16,
    numbers: true,
    places: [cat(3, { thing: undefined, out: true }), cat(8, { out: true }), cat(11)],
    start: 5,
    way: "anticlockwise",
  }).svg;
  assert.equal(parts(counted, "place"), 16);
  for (let k = 1; k <= 16; k++) assert.equal(texts(counted, String(k)), 1, `number ${k}`);
  // A crossed-out place has a cross of two strokes.
  assert.equal(parts(counted, "out"), 4);
  assert.equal(uses(counted, code("animal.cat")), 2);
  assert.equal(parts(counted, "start"), 1);
  assert.equal(texts(counted, "start"), 1);
  assert.equal(parts(counted, "way"), 1);
  assert.equal(parts(counted, "jump"), 0);

  const jumps = drawn({
    kind: "round",
    count: 12,
    numbers: true,
    places: [{ at: 1, thing: "animal.frog" }],
    start: 1,
    jumps: { step: 3, count: 3 },
    look: "lake",
  }).svg;
  assert.equal(parts(jumps, "jump"), 3);
  assert.equal(parts(jumps, "way"), 0, "the jumps show the way round");
  assert.equal(parts(jumps, "lake"), 1);
  assert.equal(uses(jumps, code("animal.frog")), 1);

  const wheel = drawn({ kind: "round", count: 8, look: "wheel" }).svg;
  assert.equal(parts(wheel, "place"), 8);
  assert.equal(wheel.split("<rect").length - 1, 8, "a cabin is a square");

  const plate = drawn({
    kind: "round",
    count: 5,
    look: "plate",
    places: [{ at: 1, thing: "food.cookie" }],
    after: [{ at: 3, thing: "food.cookie" }],
  }).svg;
  assert.equal(parts(plate, "cut"), 10);
  assert.equal(parts(plate, "turn"), 1);
  assert.equal(uses(plate, code("food.cookie")), 2);

  const arcs = drawn(examples("round")[16] as Obj).svg;
  assert.equal(parts(arcs, "arc"), 6);
  assert.equal(parts(arcs, "length"), 6);
  assert.equal(texts(arcs, "?"), 1);
  for (const t of ["7 km", "9 km", "10 km", "8 km", "6 km"]) assert.equal(texts(arcs, t), 1, t);
  const around = drawn(examples("round")[7] as Obj).svg;
  assert.equal(texts(around, "all round"), 1);
  assert.equal(texts(around, "12 km"), 1);
});

test("an unseen ring draws only its listed places, dotted between, and never a hidden number", () => {
  const [, , , , wheel, kids, , , , , table] = examples("round") as Obj[];
  const a = drawn(kids!).svg;
  assert.equal(parts(a, "place"), 6);
  // Places 6, 7, 8 and 21, 22, 23 stand next to each other; the ring is dotted between 8 and 21, and 23 and 6.
  assert.equal(parts(a, "ring"), 4);
  assert.equal(parts(a, "unseen"), 2);
  assert.equal(parts(a, "chord"), 1);
  assert.equal(uses(a, code("person.child")), 6);
  for (const k of [6, 7, 8, 21, 22, 23]) assert.equal(texts(a, String(k)), 1, `number ${k}`);
  assert.equal(texts(a, "30"), 0);
  for (const s of [wheel!, table!]) {
    const { svg } = drawn(s);
    const ask = (s.places as Obj[]).find((p) => (p.thing as Obj | undefined)?.ask)!;
    assert.equal(parts(svg, "place"), 3);
    assert.equal(parts(svg, "unseen"), 3);
    assert.equal(texts(svg, "?"), 1);
    assert.equal(texts(svg, String(ask.at)), 0, "the place asked shows no number");
    assert.equal(texts(svg, String(s.count)), 0);
  }
});

test("the ring's own counting: wrap, opposite, gaps, arcs and turns", () => {
  assert.equal(wrap(12, 13), 1);
  assert.equal(wrap(12, 0), 12);
  assert.equal(wrap(12, -25), 11);
  assert.ok(opposite(30, 4, 19));
  assert.ok(opposite(30, 19, 4));
  assert.ok(!opposite(30, 4, 18));
  assert.ok(!opposite(7, 1, 4));
  assert.deepEqual(gapsOf(6, 5, 2), [5, 6, 1]);
  assert.deepEqual(gapsOf(6, 2, 3), [2]);
  const lake = examples("round")[7] as RoundScene;
  assert.equal(arcValue(lake, { from: 4, to: 1 }), 3);
  assert.equal(arcValue(lake, { from: 1, to: 3 }), 7);
  assert.equal(arcValue(lake), "open");
  const houses = examples("round")[16] as RoundScene;
  assert.equal(arcValue(houses, { from: 1, to: 2 }), 3);
  assert.equal(arcValue(houses, { from: 3, to: 1 }), 13);
  const loose: RoundScene = {
    kind: "round",
    count: 4,
    arcs: [{ from: 1, to: 3, length: 5 }],
  };
  assert.equal(arcValue(loose, { from: 1, to: 2 }), "open");
  assert.equal(arcValue(loose, { from: 1, to: 3 }), 5);
  assert.equal(
    arcValue(
      { ...loose, arcs: [...loose.arcs!, { from: 1, to: 2, length: 6 }] },
      { from: 2, to: 3 },
    ),
    -1,
  );
  assert.equal(
    arcValue({ ...loose, arcs: [...loose.arcs!, { from: 1, to: 3, length: 6 }] }),
    "clash",
  );
  // Three arcs of two gaps each cover the ring twice: each gap is 2.5, solved exactly.
  const thirds: RoundScene = {
    kind: "round",
    count: 3,
    arcs: [
      { from: 1, to: 3, length: 5 },
      { from: 2, to: 1, length: 5 },
      { from: 3, to: 2, length: 5 },
    ],
  };
  assert.equal(arcValue(thirds, { from: 1, to: 2 }), 2.5);
  const plate = examples("round")[23] as RoundScene;
  assert.deepEqual(turnsOf(plate), [2]);
  const sweets = examples("round")[2] as RoundScene;
  assert.deepEqual(turnsOf(sweets), [1]);
  // Two of a kind fit two turns.
  assert.deepEqual(
    turnsOf({
      kind: "round",
      count: 4,
      places: [
        { at: 1, thing: "animal.cat" },
        { at: 3, thing: "animal.cat" },
        { at: 2, thing: "animal.dog" },
      ],
      after: [{ at: 2, thing: "animal.cat" }],
    }),
    [1, 3],
  );
  assert.deepEqual(drawnPlaces(examples("round")[21] as RoundScene), [1, 23, 61]);
  assert.equal(nameOf(examples("round")[25] as RoundScene, 87), "the place with the question mark");
  assert.equal(nameOf(table as RoundScene, 3), "the seat with the question mark");
  assert.equal(nameOf(table as RoundScene, 4), "the 4th seat clockwise from the top");
  assert.equal(nameOf(examples("round")[3] as RoundScene, 1), "the cat");
});

test("each limit refuses with its path", () => {
  const base: Obj = { kind: "round", count: 6, places: [cat(1)] };
  const unseen: Obj = {
    kind: "round",
    count: 30,
    unseen: true,
    numbers: true,
    places: [{ at: 1 }, { at: 16 }],
  };
  const arc = (more: Obj): Obj => ({ ...base, arcs: [{ from: 1, to: 2, ...more }] });
  const cases: [Obj, string][] = [
    [{ ...base, size: 2 }, "scene.size: not a member of this kind"],
    [{ kind: "round", count: 2 }, "count: must be from 3 to 24"],
    [{ kind: "round", count: 25 }, "count: must be from 3 to 24"],
    [{ ...unseen, count: 101 }, "count: must be from 3 to 100"],
    [{ ...base, unseen: "yes" }, "unseen: must be true or false"],
    [{ ...base, look: "pond" }, "look: must be one of seats, table, lake, wheel, plate"],
    [{ ...base, numbers: 1 }, "numbers: must be true or false"],
    [{ ...base, places: [3] }, "places[0]: must be a place"],
    [{ ...base, places: [cat(7)] }, "places[0].at: must be from 1 to 6"],
    [{ ...base, places: [cat(1), cat(1)] }, "places[1].at: place 1 is listed twice"],
    [{ ...base, places: [{ at: 2 }] }, "places[0]: shows nothing"],
    [{ ...base, places: [cat(1, { thing: "animal.dragonx" })] }, "places[0].thing:"],
    [{ ...base, places: [cat(1, { thing: { card: "ABC" } })] }, "places[0].thing"],
    [{ ...base, places: [cat(1, { label: "Abigail" })] }, "places[0].label: at most 6"],
    [{ ...base, places: [cat(1, { fill: "teal" })] }, "places[0].fill: must be a colour"],
    [{ ...base, places: [cat(1, { out: "yes" })] }, "places[0].out: must be true or false"],
    [{ ...base, places: [cat(1, { size: 3 })] }, "places[0].size: not a member"],
    [
      { ...base, places: Array.from({ length: 7 }, (_, i) => cat((i % 6) + 1)) },
      "places: must hold at most 6",
    ],
    [
      { ...base, numbers: true, places: [cat(1, { label: "Al" })] },
      "places[0].label: a numbered ring names its places by number",
    ],
    [{ ...unseen, places: undefined }, "places: an unseen ring draws only its listed places"],
    [{ ...unseen, places: [{ at: 1 }] }, "places: an unseen ring draws only its listed places"],
    [{ ...unseen, numbers: false }, "numbers: an unseen ring names its places by their numbers"],
    [{ ...unseen, look: "plate" }, "look: a plate is drawn whole"],
    [
      {
        ...unseen,
        places: [{ at: 1 }, { at: 8, thing: { ask: true } }, { at: 16, thing: { ask: true } }],
        chords: [[1, 16]],
      },
      "places: an unseen ring has at most one question mark",
    ],
    [
      { ...unseen, places: [{ at: 1 }, { at: 9, thing: { ask: true } }, { at: 16 }] },
      "places[1]: the question mark stands where neither the picture nor the words can place it",
    ],
    [
      { ...unseen, count: 100, places: [{ at: 1 }, { at: 2 }, { at: 51 }] },
      "places: place 1 and place 2 stand too close on a ring of 100",
    ],
    [
      { ...unseen, count: 100, places: Array.from({ length: 17 }, (_, i) => ({ at: 1 + i * 6 })) },
      "places: must hold at most 16",
    ],
    [{ ...unseen, chords: [[1]] }, "chords[0]: must be two places"],
    [{ ...unseen, chords: [[1, 1]] }, "chords[0]: joins a place to itself"],
    [
      {
        ...unseen,
        chords: [
          [1, 16],
          [16, 1],
        ],
      },
      "chords[1]: joins the same places as an earlier one",
    ],
    [{ ...unseen, chords: [[1, 5]] }, "chords[0][1]: place 5 is not drawn on the unseen ring"],
    [
      { ...base, chords: Array.from({ length: 7 }, (_, i) => [1, 2 + (i % 5)]) },
      "chords: must hold at most 6",
    ],
    [{ ...base, arcs: [3] }, "arcs[0]: must be an arc"],
    [arc({ length: 3, colour: "red" }), "arcs[0].colour: not a member"],
    [arc({ to: 1, length: 3 }), "arcs[0].to: must be another place than from"],
    [arc({ length: 3, ask: true }), "arcs[0]: holds a length or ask, one of the two"],
    [arc({}), "arcs[0]: holds a length or ask, one of the two"],
    [arc({ ask: 1 }), "arcs[0].ask: must be true"],
    [arc({ length: 1000 }), "arcs[0].length: must be from 1 to 999"],
    [
      {
        ...base,
        arcs: [
          { from: 1, to: 2, ask: true },
          { from: 2, to: 3, ask: true },
        ],
      },
      "arcs: at most one arc is asked",
    ],
    [
      {
        ...base,
        arcs: Array.from({ length: 7 }, (_, i) => ({ from: 1, to: 2 + (i % 5), length: 3 })),
      },
      "arcs: must hold at most 6",
    ],
    [
      {
        ...base,
        arcs: [
          { from: 1, to: 2, length: 3 },
          { from: 2, to: 3, length: 4 },
          { from: 1, to: 3, length: 5 },
        ],
      },
      "arcs: the lengths contradict one another",
    ],
    [
      {
        ...base,
        arcs: [
          { from: 1, to: 3, length: 5 },
          { from: 1, to: 2, length: 5 },
          { from: 2, to: 3, ask: true },
        ],
      },
      "arcs[2]: the other lengths make it 0, and an arc is longer than 0",
    ],
    [{ ...base, around: 0 }, "around: must be from 1 to 999"],
    [{ ...base, unit: "km" }, "unit: is the unit of the lengths of arcs; there are none"],
    [{ ...arc({ length: 3 }), unit: "kmkm" }, "unit: at most 3 characters"],
    [{ ...arc({ length: 3 }), facts: 3 }, "facts: must hold gaps"],
    [{ ...arc({ length: 3 }), facts: { gaps: [1, 2] } }, "facts.gaps: must hold at least 6"],
    [
      { ...base, facts: { gaps: [1, 1, 1, 1, 1, 1] } },
      "facts.gaps: are the lengths between places",
    ],
    [
      { ...arc({ to: 3, length: 3 }), facts: { gaps: [1, 1, 1, 1, 1, 1] } },
      "arcs[0].length: the gaps make it 2, not 3",
    ],
    [
      { ...arc({ to: 3, length: 2 }), around: 7, facts: { gaps: [1, 1, 1, 1, 1, 1] } },
      "around: the gaps make it 6, not 7",
    ],
    [
      { ...arc({ to: 3, length: 2 }), facts: { gaps: [1, 1, 1, 1, 1, 1], sum: 6 } },
      "facts.sum: not a member",
    ],
    [{ ...base, start: 7 }, "start: must be from 1 to 6"],
    [{ ...unseen, start: 5 }, "start: place 5 is not drawn on the unseen ring"],
    [{ ...base, way: "left" }, "way: must be one of clockwise, anticlockwise"],
    [{ ...base, start: 1, jumps: 3 }, "jumps: must be"],
    [{ ...base, start: 1, jumps: { step: 1, count: 1, size: 2 } }, "jumps.size: not a member"],
    [{ ...base, start: 1, jumps: { step: 4, count: 1 } }, "jumps.step: must be from 1 to 3"],
    [{ ...base, start: 1, jumps: { step: 1, count: 7 } }, "jumps.count: must be from 1 to 6"],
    [{ ...base, jumps: { step: 1, count: 1 } }, "jumps: the jumps go from the start; give start"],
    [
      { ...base, look: "plate", start: 1, jumps: { step: 1, count: 1 } },
      "jumps: a plate has no room inside for jumps",
    ],
    [
      { ...base, start: 1, jumps: { step: 3, count: 3 } },
      "jumps: 3 jumps of 3 go round more than once",
    ],
    [
      { ...unseen, start: 1, jumps: { step: 5, count: 2 } },
      "jumps: jump 1 lands on place 6, which the unseen ring does not draw",
    ],
    [{ ...unseen, after: [{ at: 1 }] }, "after: an unseen ring cannot be shown turned"],
    [{ ...base, count: 11, after: [cat(1)] }, "after: a ring that turns has at most 10 places"],
    [
      {
        ...base,
        places: [cat(1), { at: 2, thing: "animal.dog" }],
        after: [cat(2), { at: 3, thing: { ask: true } }, { at: 4, thing: { ask: true } }],
      },
      "after: at most one place holds a question mark",
    ],
    [{ ...base, after: [{ at: 2, thing: { ask: true } }] }, "after: show at least one place"],
    [
      {
        ...base,
        places: [cat(1), { at: 2, thing: "animal.dog" }],
        after: [cat(2), { at: 5, thing: "animal.dog" }],
      },
      "after: no turn of the ring brings its places to where after shows them",
    ],
    [{ ...base, after: [cat(2, { out: true })] }, "after[0].out: not a member"],
    [
      { ...arc({ length: 1 }), start: 1, jumps: { step: 1, count: 1 }, around: 6 },
      "around: the middle of the ring holds the jumps",
    ],
    [
      { ...arc({ length: 1 }), count: 3, look: "plate", way: "clockwise", around: 6 },
      "way: there is no room in the middle for the arrow and the length round",
    ],
    [
      { ...arc({ length: 1 }), count: 3, look: "plate", around: 6 },
      "around: its text is too wide for the middle of a ring of 3",
    ],
    [
      {
        kind: "round",
        count: 12,
        places: [cat(1)],
        arcs: [
          { from: 3, to: 5, length: 999 },
          { from: 3, to: 5, length: 999 },
          { from: 3, to: 5, length: 999 },
        ],
        unit: "km",
      },
      "arcs[1]: its length finds no spot clear of the other arcs and texts",
    ],
    [
      {
        kind: "round",
        count: 24,
        numbers: true,
        places: [cat(1)],
        arcs: Array.from({ length: 6 }, () => ({ from: 1, to: 24, length: 999 })),
        unit: "km",
      },
      "count: the picture would be 817 px wide, more than 616",
    ],
  ];
  for (const [scene, problem] of cases) {
    const found = checked(scene);
    assert.ok(
      found.some((p) => p.startsWith(problem)),
      `expected "${problem}", got ${JSON.stringify(found)}`,
    );
  }
});

test("the words give every place, name, colour, line, length and mark, and never the count of an unseen ring, the number of its place asked, an asked length or what a turned place hides", () => {
  assert.equal(
    round.describe(table),
    "6 seats round a round table, the first at the top. Clockwise from the top: Mia, a girl; Leo, a boy; a question mark; an empty seat; Ivy, a girl on a yellow seat; an empty seat.",
  );
  assert.equal(
    round.describe({
      kind: "round",
      count: 10,
      numbers: true,
      places: [cat(3, { thing: undefined, out: true }), cat(8, { fill: "blue" })],
      start: 4,
      way: "clockwise",
    }),
    "A ring of 10 places, the first at the top, numbered 1 to 10 clockwise. Place 3: crossed out; place 8: a cat on a blue place; the other 8 places are empty. The start, ringed in red, is place 4. An arrow in the middle points the way round: clockwise.",
  );
  assert.equal(
    round.describe({ kind: "round", count: 4, look: "wheel", numbers: true }),
    "A big wheel with 4 cabins on its rim, the first at the top, numbered 1 to 4 clockwise. Every cabin is empty.",
  );
  assert.equal(
    round.describe(examples("round")[9] as Obj),
    "A ring of 12 places, the first at the top, numbered 1 to 12 clockwise. Place 1: a kangaroo; the other 11 places are empty. The start, ringed in red, is place 1. 2 jumps of 5 places clockwise are drawn from the start: to place 6, then to place 11.",
  );
  assert.equal(
    round.describe(examples("round")[2] as Obj),
    "A round plate cut into 6 equal parts, the first at the top. Clockwise from the top: a biscuit; a strawberry; a doughnut; a cupcake; a lollipop; a chocolate bar. On the right, the same plate after it turned: the 2nd part clockwise from the top holds a biscuit and the 4th part holds a question mark; the other parts are drawn empty.",
  );
  assert.match(
    round.describe(examples("round")[25] as Obj),
    /Drawn: place 1; place 37, a child; a place with a question mark\. No two drawn places stand next to each other\. A straight line joins place 37 and the place with the question mark, through the centre: they stand opposite each other\.$/,
  );
  for (const [i, s] of (examples("round") as RoundScene[]).entries()) {
    const words = round.describe(s as unknown as Obj);
    if (s.unseen) {
      assert.doesNotMatch(words, new RegExp(`\\b${s.count}\\b`), `example ${i + 1}`);
      for (const p of s.places ?? [])
        if (typeof p.thing === "object" && "ask" in p.thing)
          assert.doesNotMatch(words, new RegExp(`\\b${p.at}\\b`), `example ${i + 1}`);
    }
    for (const a of s.arcs ?? []) if (a.ask) assert.match(words, /: \?\./, `example ${i + 1}`);
    if (s.after) {
      const turned = words.slice(words.indexOf("On the right"));
      assert.equal(turned.split(" holds ").length - 1, s.after.length, `example ${i + 1}`);
    }
    if (s.jumps) assert.equal(words.split(", then to ").length, s.jumps.count, `example ${i + 1}`);
  }
});

test("every example passes, keeps to its width and draws the same bytes twice", () => {
  const scenes = examples("round") as Obj[];
  const grades = JSON.parse(
    readFileSync(resolve(import.meta.dirname, "../examples/grades/round.json"), "utf8"),
  ) as { grade: number; why: string; skills?: string[] }[];
  assert.ok(scenes.length >= 24);
  assert.equal(grades.length, scenes.length);
  const least = { 2: 4, 3: 4, 4: 5, 5: 5, 6: 6 } as Record<number, number>;
  for (const [g, most] of Object.entries(least))
    assert.ok(grades.filter((x) => x.grade === Number(g)).length >= most, `grade ${g}`);
  for (const [i, scene] of scenes.entries()) {
    const a = drawn(scene);
    assert.ok(a.width <= 640, `example ${i + 1}: ${a.width} wide`);
    assert.equal(a.svg, drawn(structuredClone(scene)).svg, `example ${i + 1}`);
    assert.equal(
      parts(a.svg, "place"),
      drawnPlaces(scene as unknown as RoundScene).length * (scene.after === undefined ? 1 : 2),
      `example ${i + 1}`,
    );
    for (const m of a.svg.matchAll(/font-size="([\d.]+)"/g))
      assert.ok(Number(m[1]) >= 14, `example ${i + 1}: text of ${m[1]} px`);
    assert.equal(grades[i]!.skills, undefined, `example ${i + 1}`);
  }
});
