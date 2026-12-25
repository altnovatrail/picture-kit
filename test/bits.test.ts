import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import {
  type BitsScene,
  bits,
  loadOf,
  mostOf,
  onPan,
  placeName,
  shownOf,
  sidesOf,
  stateOf,
  tiltOf,
  totalOf,
  waysOf,
} from "../src/kinds/bits.ts";
import { objects } from "../src/objects.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { examples, uses } from "./uses.ts";

function checked(scene: Obj): string[] {
  const problems: string[] = [];
  bits.check(scene, problems);
  return problems;
}

function drawn(scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(checked(scene), []);
  const pen = new Pen();
  const size = bits.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

const parts = (svg: string, name: string) => svg.split(`class="${name}"`).length - 1;
const texts = (svg: string, t: string) => svg.split(`>${t}</text>`).length - 1;
const code = (id: string) => objects[id]!.code;
const gallery = examples("bits") as BitsScene[];
const scene = (more: Obj): Obj => ({ kind: "bits", ...more });
const at = (n: number) => gallery[n] as unknown as Obj;

test("every card, dot, lamp, rod, bead, weight, tag and sign is drawn once", () => {
  const cards = drawn(at(0)).svg;
  assert.equal(parts(cards, "card up"), 3);
  assert.equal(parts(cards, "card down"), 1);
  assert.equal(parts(cards, "dot"), 8 + 2 + 1);
  assert.equal(parts(cards, "tag"), 4);
  assert.equal(parts(cards, "total"), 1);
  assert.equal(texts(cards, "= ?"), 1);

  const faces = drawn(at(3)).svg;
  assert.equal(parts(faces, "card up"), 4);
  assert.equal(parts(faces, "tag"), 0, "a face-up card shows its value, and no tag repeats it");
  for (const v of ["10", "5", "2", "1"]) assert.equal(texts(faces, v), 1, v);
  assert.equal(parts(faces, "total"), 0);

  const asked = drawn(at(20)).svg;
  assert.equal(parts(asked, "card ask"), 4);
  assert.equal(parts(asked, "card up"), 1);
  assert.equal(parts(asked, "card down"), 1);
  assert.equal(parts(asked, "tag"), 5, "every card but the face-up one has its value below");
  for (const l of ["A", "B", "C", "D", "E", "F"]) assert.equal(texts(asked, l), 1, l);
  assert.equal(texts(asked, "= 29"), 1);

  const lamps = drawn(at(13)).svg;
  assert.equal(parts(lamps, "lamp lit"), 4);
  assert.equal(parts(lamps, "lamp unlit"), 3);
  assert.equal(parts(lamps, "tag"), 7);
  assert.equal(parts(drawn(at(1)).svg, "lamp ask"), 4);
  assert.equal(parts(drawn(at(16)).svg, "lamp unlit"), 5);

  const rods = drawn(at(2)).svg;
  assert.equal(parts(rods, "rod"), 3);
  assert.equal(parts(rods, "bead"), 2 + 4 + 5);
  assert.equal(parts(rods, "tag"), 3);
  assert.equal(parts(drawn(at(12)).svg, "bead"), 0);
  const asks = drawn(
    scene({
      look: "rods",
      places: [
        { value: 10, beads: "?" },
        { value: 1, beads: 3 },
      ],
      total: 53,
    }),
  ).svg;
  assert.equal(parts(asks, "bead"), 3);
  assert.equal(texts(asks, "?"), 1);

  const teddy = drawn(at(22)).svg;
  assert.equal(parts(teddy, "weight"), 4);
  assert.equal(parts(teddy, "load"), 1);
  assert.equal(parts(teddy, "beam"), 1);
  assert.equal(uses(teddy, code("toy.teddy")), 1);
  assert.equal(texts(teddy, "? g"), 1);
  for (const v of ["1", "3", "9", "27"]) assert.equal(texts(teddy, v), 1, v);
  const empty = drawn(at(11)).svg;
  assert.equal(parts(empty, "weight"), 4);
  assert.equal(parts(empty, "load"), 0);
  assert.equal(texts(drawn(at(15)).svg, "22 kg"), 1);

  // A sign too wide to stand beside the row goes below it.
  const long = scene({
    look: "cards",
    places: Array.from({ length: 8 }, (_, i) => ({ value: 999 - i, on: "?" })),
    total: 99999,
  });
  const below = drawn(long);
  assert.ok(below.width <= 640);
  assert.ok(
    below.height > drawn(scene({ ...long, places: (long.places as Obj[]).slice(0, 2) })).height,
  );
});

test("the places' own working: states, ways, totals and the balance", () => {
  const cards = gallery[0]!;
  assert.deepEqual(
    cards.places.map((p) => stateOf(cards, p)),
    [1, 0, 1, 1],
  );
  assert.equal(shownOf(cards), 11);
  assert.equal(shownOf(gallery[2]!), 245);
  assert.equal(shownOf(gallery[17]!), 97);
  assert.equal(stateOf(gallery[1]!, gallery[1]!.places[0]!), undefined);
  assert.equal(waysOf(gallery[1]!).length, 16);
  assert.equal(waysOf(gallery[20]!).length, 16, "the face-up and face-down cards keep their state");
  assert.equal(waysOf(gallery[20]!, true).length, 64);
  assert.equal(waysOf(gallery[12]!).length, 1000);
  assert.equal(waysOf(gallery[17]!, true).length, 125, "a rod of most 4 holds 0 to 4 beads");
  assert.equal(mostOf(gallery[17]!), 4);
  assert.equal(mostOf(gallery[2]!), 9);
  assert.equal(totalOf(gallery[10]!, [1, 0, 1, 1, 0, 1]), 45);
  assert.equal(placeName(gallery[10]!, 2), "C");
  assert.equal(placeName(gallery[9]!, 2), "2");

  const cheese = gallery[8]!;
  assert.deepEqual(sidesOf(cheese, 7), [[1, -1, 1]]);
  assert.deepEqual(sidesOf(cheese, 7, false), []);
  assert.deepEqual(sidesOf(gallery[19]!, 11, false), [[1, 1, 0, 1]]);
  assert.equal(tiltOf(cheese), "left");
  assert.equal(tiltOf(gallery[4]!), "level");
  assert.equal(tiltOf(gallery[11]!), "level");
  const heavy = { ...cheese, places: [{ value: 9, pan: "right" as const }] };
  assert.equal(tiltOf(heavy), "right");
  assert.equal(loadOf(gallery[22]!, "left"), 4);
  assert.equal(loadOf(gallery[22]!, "right"), 27);
  assert.equal(shownOf(gallery[22]!), 23);
  assert.equal(onPan(gallery[22]!, "left"), 3, "the thing and two weights");
  assert.equal(onPan(gallery[22]!, "right"), 1);
});

test("each limit refuses with its path", () => {
  const cards = { look: "cards", places: [{ value: 2 }, { value: 1 }] };
  const rods = { look: "rods", places: [{ value: 10 }, { value: 1 }] };
  const weights = { look: "weights", places: [{ value: 1 }, { value: 3 }] };
  const many = (k: number, more: Obj = {}) =>
    Array.from({ length: k }, (_, i) => ({ value: i + 1, ...more }));
  const cases: [Obj, string][] = [
    [scene({ ...cards, size: 3 }), "scene.size: not a member of this kind"],
    [scene({ ...cards, look: "dice" }), "look: must be one of cards, lamps, rods, weights"],
    [scene({ ...cards, thing: "food.cheese" }), "thing: only weights have a thing"],
    [scene({ ...cards, mass: 3 }), "mass: only weights have a mass"],
    [scene({ ...cards, unit: "kg" }), "unit: only weights have a unit"],
    [scene({ ...cards, look: "lamps", dots: true }), "dots: only cards have dots, true or false"],
    [scene({ ...cards, dots: 1 }), "dots: only cards have dots, true or false"],
    [scene({ ...rods, most: 13 }), "most: must be from 1 to 12"],
    [scene({ ...cards, most: 4 }), "most: only rods have most"],
    [scene({ look: "cards", places: [{ value: 1 }] }), "places: must hold at least 2"],
    [scene({ look: "weights", places: [] }), "places: must hold at least 1"],
    [scene({ look: "cards", places: many(9) }), "places: must hold at most 8"],
    [scene({ look: "rods", places: many(6) }), "places: must hold at most 5"],
    [scene({ look: "weights", places: many(7) }), "places: must hold at most 6"],
    [
      scene({ look: "cards", places: [3, { value: 1 }] }),
      'places[0]: must be a place, as {"value": 8}',
    ],
    [
      scene({ look: "cards", places: [{ value: 2, pan: "left" }, { value: 1 }] }),
      "places[0].pan: not a member of a place of cards",
    ],
    [
      scene({ look: "cards", places: [{ value: 1000 }, { value: 1 }] }),
      "places[0].value: must be from 0 to 999",
    ],
    [
      scene({ look: "lamps", places: [{ value: 0 }, { value: 1 }] }),
      "places[0].value: must be from 1 to 999",
    ],
    [
      scene({ look: "cards", dots: true, places: [{ value: 0 }, { value: 1 }] }),
      "dots: a card worth 0 shows no dots; give no dots for a digit card 0",
    ],
    [
      scene({ look: "rods", places: [{ value: 10000 }, { value: 1 }] }),
      "places[0].value: must be from 1 to 9999",
    ],
    [
      scene({
        look: "cards",
        places: [
          { value: 2, label: "Ann" },
          { value: 1, label: "Bobby" },
        ],
      }),
      "places[1].label: at most 3 characters",
    ],
    [
      scene({
        look: "cards",
        places: [
          { value: 2, label: "A" },
          { value: 1, label: "A" },
        ],
      }),
      "places[1].label: A labels an earlier place",
    ],
    [
      scene({ look: "cards", places: [{ value: 2, label: "A" }, { value: 1 }] }),
      "places[1].label: label every place or none",
    ],
    [
      scene({ look: "lamps", places: [{ value: 2, on: true }, { value: 1 }], total: "?" }),
      "places[1].on: give every place's on or none",
    ],
    [
      scene({
        look: "lamps",
        places: [
          { value: 2, on: 1 },
          { value: 1, on: true },
        ],
        total: "?",
      }),
      'places[0].on: must be true, false or "?"',
    ],
    [
      scene({
        look: "rods",
        places: [
          { value: 2, beads: 10 },
          { value: 1, beads: 0 },
        ],
        total: "?",
      }),
      "places[0].beads: must be from 0 to 9",
    ],
    [
      scene({
        look: "rods",
        most: 4,
        places: [
          { value: 5, beads: 5 },
          { value: 1, beads: 0 },
        ],
        total: "?",
      }),
      "places[0].beads: must be from 0 to 4",
    ],
    [
      scene({ look: "weights", places: [{ value: 1, pan: "middle" }] }),
      "places[0].pan: must be one of left, right, off",
    ],
    [
      scene({
        look: "lamps",
        places: [
          { value: 2, on: "?" },
          { value: 1, on: true },
        ],
      }),
      'places: a "?" place needs a total to make, as "total": 13',
    ],
    [scene({ ...weights, total: 4 }), "total: weights have the mass of the thing instead"],
    [
      scene({
        look: "lamps",
        places: [
          { value: 2, on: "?" },
          { value: 1, on: true },
        ],
        total: "?",
      }),
      'total: "?" asks for the number the places show, so every place shows its on',
    ],
    [
      scene({ ...cards, total: "?" }),
      'total: "?" asks for the number the places show, so every place shows its on',
    ],
    [
      scene({
        look: "lamps",
        places: [
          { value: 2, on: "?" },
          { value: 1, on: true },
        ],
        total: 0,
      }),
      "total: must be from 1 to 99999",
    ],
    [
      scene({ ...cards, total: 3 }),
      'total: a number to make needs every place\'s on, "?" where it is to be found',
    ],
    [
      scene({
        look: "rods",
        places: [
          { value: 2, beads: 1 },
          { value: 1, beads: 0 },
        ],
        total: 3,
      }),
      'total: a number to make needs every place\'s beads, "?" where it is to be found',
    ],
    [scene({ ...weights, unit: "lb" }), "unit: must be one of g, kg"],
    [
      scene({ ...weights, thing: "animal.dragonx" }),
      'thing: "animal.dragonx" is not an object of the list',
    ],
    [
      scene({ ...weights, thing: { ask: true } }),
      "thing: must be something to weigh, not ask or empty",
    ],
    [
      scene({ look: "weights", thing: "food.cheese", places: many(4, { pan: "left" }) }),
      "places: the left pan holds at most 4 things, the thing among them",
    ],
    [
      scene({ look: "weights", places: many(5, { pan: "right" }) }),
      "places: the right pan holds at most 4 things",
    ],
    [scene({ ...weights, mass: 3 }), "mass: is the mass of the thing, and there is none"],
    [
      scene({ ...weights, thing: "food.cheese" }),
      'mass: give the thing\'s mass, or "?" for the one the weights balance',
    ],
    [scene({ ...weights, thing: "food.cheese", mass: 0 }), "mass: must be from 1 to 10000"],
    [
      scene({
        look: "weights",
        thing: "food.cheese",
        mass: "?",
        places: [{ value: 1, pan: "left" }],
      }),
      'mass: "?" is what the weights balance, and they would make it 0 or less',
    ],
    [
      scene({ look: "weights", thing: "food.cheese", mass: "?", places: [{ value: 1 }] }),
      'mass: "?" is what the weights balance, and they would make it 0 or less',
    ],
    [
      scene({ look: "cards", dots: true, places: [{ value: 17 }, { value: 1 }] }),
      "dots: a card shows at most 16 dots; give no dots for larger values",
    ],
  ];
  for (const [s, problem] of cases) {
    const found = checked(s);
    assert.ok(
      found.some((p) => p.startsWith(problem)),
      `expected "${problem}", got ${JSON.stringify(found)}`,
    );
  }
});

test("the words give every place's value and state, the total's sign and the balance's loads, and never the number shown", () => {
  assert.equal(
    bits.describe(at(0)),
    'A row of 4 cards, left to right worth 8, 4, 2 and 1. A face-up card shows as many dots as it is worth. The card worth 8 is face up, the card worth 4 is face down, the card worth 2 is face up and the card worth 1 is face up. A sign after them reads "= ?", the number the face-up cards show.',
  );
  assert.equal(
    bits.describe(at(1)),
    'A row of 4 lamps, left to right worth 8, 4, 2 and 1, each value written under its lamp. Every lamp shows a question mark. A sign after them reads "= 11", the number the lit lamps are to make.',
  );
  assert.equal(
    bits.describe(at(3)),
    "A row of 4 cards, left to right worth 10, 5, 2 and 1. Every card lies face up.",
  );
  assert.equal(
    bits.describe(at(16)),
    "A row of 5 lamps, left to right worth 16, 8, 4, 2 and 1, each value written under its lamp. No lamp is lit.",
  );
  assert.equal(
    bits.describe(at(20)),
    'A row of 6 cards, left to right A, worth 32; B, worth 16; C, worth 8; D, worth 4; E, worth 2; F, worth 1. Card A shows a question mark, card B is face up, card C shows a question mark, card D shows a question mark, card E is face down and card F shows a question mark. A sign after them reads "= 29", the number the face-up cards are to make.',
  );
  assert.equal(
    bits.describe(at(13)).split(". ")[1],
    "The lamp worth 64 is lit, the lamp worth 32 is unlit, the lamp worth 16 is lit, the lamp worth 8 is lit, the lamp worth 4 is unlit, the lamp worth 2 is lit and the lamp worth 1 is unlit",
  );
  assert.equal(
    bits.describe(at(2)),
    'An abacus of 3 rods, left to right worth 100, 10 and 1, each value written under its rod; a rod holds up to 9 beads. The rod worth 100 has 2 beads, the rod worth 10 has 4 beads and the rod worth 1 has 5 beads. A sign after them reads "= ?", the number the beads show.',
  );
  assert.equal(
    bits.describe(at(12)),
    "An abacus of 3 rods, left to right worth 100, 10 and 1, each value written under its rod; a rod holds up to 9 beads. No rod has a bead yet.",
  );
  assert.match(bits.describe(at(18)), /the rod worth 1 has 1 bead\.$/);
  assert.match(
    bits.describe(
      scene({
        look: "rods",
        places: [
          { value: 10, label: "T", beads: "?" },
          { value: 1, label: "O", beads: "?" },
        ],
        total: 7,
      }),
    ),
    /^An abacus of 2 rods, left to right T, worth 10; O, worth 1, .* Every rod shows a question mark\. A sign after them reads "= 7"/,
  );
  assert.match(
    bits.describe(
      scene({
        look: "rods",
        places: [
          { value: 10, label: "T", beads: "?" },
          { value: 1, label: "O", beads: 4 },
        ],
        total: 74,
      }),
    ),
    /Rod T shows a question mark and rod O has 4 beads\./,
  );
  assert.equal(
    bits.describe(at(22)),
    "A balance with 4 weights, each marked in grams: on the left pan, a teddy bear with a label reading ? g, and weights of 1 g and 3 g; on the right pan, a weight of 27 g; beside the balance, a weight of 9 g. The pans are level.",
  );
  assert.equal(
    bits.describe(at(15)),
    "A balance with 4 weights, each marked in kilograms: on the left pan, a watermelon with a label reading 22 kg; on the right pan, nothing; beside the balance, weights of 1 kg, 3 kg, 9 kg and 27 kg. The left pan is lower.",
  );
  assert.equal(
    bits.describe(
      scene({
        look: "weights",
        places: [
          { value: 5, label: "X", pan: "right" },
          { value: 2, label: "Y", pan: "left" },
        ],
      }),
    ),
    "A balance with 2 weights, each marked in grams: on the left pan, weight Y of 2 g; on the right pan, weight X of 5 g; nothing beside the balance. The right pan is lower.",
  );
  const shown: [number, number][] = [
    [0, 11],
    [2, 245],
    [4, 6],
    [5, 21],
    [13, 90],
    [17, 97],
    [22, 23],
  ];
  for (const [i, n] of shown)
    assert.doesNotMatch(bits.describe(at(i)), new RegExp(`\\b${n}\\b`), `example ${i}`);
});

test("every example passes, keeps to its width and draws the same bytes twice", () => {
  const scenes = gallery as unknown as Obj[];
  const grades = JSON.parse(
    readFileSync(resolve(import.meta.dirname, "../examples/grades/bits.json"), "utf8"),
  ) as { grade: number; why: string; skills?: string[] }[];
  assert.ok(scenes.length >= 20);
  assert.equal(grades.length, scenes.length);
  const least = { 3: 4, 4: 5, 5: 5, 6: 6 } as Record<number, number>;
  for (const [g, most] of Object.entries(least))
    assert.ok(grades.filter((x) => x.grade === Number(g)).length >= most, `grade ${g}`);
  for (const [i, s] of scenes.entries()) {
    const a = drawn(s);
    assert.ok(a.width <= 640, `example ${i}: ${a.width} wide`);
    assert.equal(a.svg, drawn(structuredClone(s)).svg, `example ${i}`);
    for (const m of a.svg.matchAll(/font-size="([\d.]+)"/g))
      assert.ok(Number(m[1]) >= 14, `example ${i}: text of ${m[1]} px`);
    assert.ok(grades[i]!.why.split(" ").length <= 12, `example ${i}`);
    const b = s as unknown as BitsScene;
    if (b.look === "rods")
      assert.equal(
        parts(a.svg, "bead"),
        b.places.reduce((all, p) => all + (typeof p.beads === "number" ? p.beads : 0), 0),
        `example ${i}`,
      );
    if (b.look === "weights") assert.equal(parts(a.svg, "weight"), b.places.length, `example ${i}`);
  }
});
