import assert from "node:assert/strict";
import { test } from "node:test";
import type { RoundScene } from "../src/kinds/round.ts";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { type Option, unread, type Value } from "../src/solve/proof.ts";
import { leaving, roundSolver } from "../src/solve/round.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("round") as RoundScene[];
const ask = (scene: unknown, question: unknown, givens?: unknown) =>
  prove("round", scene, question, givens);
const answer = (scene: unknown, question: unknown, givens?: unknown) => {
  const proof = ask(scene, question, givens);
  assert.ok(proof.proved, `${JSON.stringify(question)}: ${JSON.stringify(proof)}`);
  return proof.answer;
};
const refused = (scene: unknown, question: unknown, givens?: unknown) => {
  try {
    prove("round", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail(`${JSON.stringify(question)} was not refused`);
};
const refuses = (scene: unknown, question: unknown, givens: unknown, problem: string) => {
  const found = refused(scene, question, givens);
  assert.ok(
    found.some((p) => p.startsWith(problem)),
    `expected "${problem}", got ${JSON.stringify(found)}`,
  );
};
const text = (t: string): Value => ({ text: t });
const number = (n: number): Value => ({ number: n });
const thing = (t: string): Value => ({ thing: t });
const undecided: Option = { undecided: true };

const sixSeats: RoundScene = {
  kind: "round",
  count: 6,
  look: "table",
  places: [
    { at: 1, label: "Ann" },
    { at: 2, thing: { ask: true } },
    { at: 4, label: "Bo" },
  ],
};

/** The task each gallery scene was drawn for: its question, givens, answer and four wrong options. */
const tasks: [number, object, object | undefined, Value, Option[]][] = [
  [
    0,
    { ask: "opposite", of: "Mia" },
    undefined,
    text("Sam"),
    ["Leo", "Zoe", "Ivy", "Tom"].map((t) => text(t)),
  ],
  [1, { ask: "after-jumps" }, { jumps: 5 }, number(3), [1, 5, 7, 2].map((n) => number(n))],
  [
    2,
    { ask: "after-turn" },
    undefined,
    thing("food.doughnut"),
    ["food.cookie", "fruit.strawberry", "food.cupcake", "food.lollipop"].map((t) => thing(t)),
  ],
  [
    3,
    { ask: "last-left" },
    { step: 2 },
    thing("animal.rabbit"),
    ["animal.cat", "animal.dog", "animal.mouse", "animal.bear"].map((t) => thing(t)),
  ],
  [
    4,
    { ask: "opposite", of: 4 },
    { count: 30 },
    number(19),
    [15, 16, 18, 20].map((n) => number(n)),
  ],
  [5, { ask: "count-places" }, undefined, number(30), [28, 29, 31, 32].map((n) => number(n))],
  [
    6,
    { ask: "who-at" },
    {
      fill: ["Ben", "Ola", "Tom"],
      clues: [
        { who: "Ben", is: "opposite", of: "Nia" },
        { who: "Tom", is: "not-next-to", of: "Nia" },
      ],
    },
    text("Tom"),
    [text("Ben"), text("Ola"), text("Kim"), undecided],
  ],
  [7, { ask: "arc" }, undefined, number(3), [2, 4, 5, 12].map((n) => number(n))],
  [8, { ask: "last-left" }, { step: 2 }, number(5), [1, 3, 9, 10].map((n) => number(n))],
  [9, { ask: "after-jumps" }, { jumps: 7 }, number(12), [11, 1, 6, 8].map((n) => number(n))],
  [
    10,
    { ask: "opposite", of: 33 },
    { count: 40 },
    number(13),
    [12, 14, 7, 20].map((n) => number(n)),
  ],
  [
    11,
    { ask: "after-turn" },
    undefined,
    thing("animal.giraffe"),
    ["animal.horse", "animal.unicorn", "animal.camel", "animal.tiger"].map((t) => thing(t)),
  ],
  [
    12,
    { ask: "who-at" },
    {
      fill: ["Fay", "Hal", "Ivo", "Jo"],
      clues: [
        { who: "Ivo", is: "clockwise-of", of: "Ada" },
        { who: "Hal", is: "next-to", of: "Ada" },
        { who: "Fay", is: "not-next-to", of: "Eli" },
      ],
    },
    text("Fay"),
    [text("Hal"), text("Ivo"), text("Jo"), undecided],
  ],
  [13, { ask: "nth-out" }, { step: 4, nth: 3 }, number(5), [6, 1, 4, 7].map((n) => number(n))],
  [14, { ask: "last-left" }, { step: 3 }, number(13), [1, 7, 11, 12].map((n) => number(n))],
  [15, { ask: "count-places" }, undefined, number(50), [25, 42, 49, 51].map((n) => number(n))],
  [16, { ask: "arc" }, undefined, number(3), [2, 4, 5, 6].map((n) => number(n))],
  [
    17,
    { ask: "after-jumps" },
    { jumps: 20, step: 5 },
    number(9),
    [5, 1, 4, 8].map((n) => number(n)),
  ],
  [18, { ask: "after-jumps" }, { jumps: 100 }, number(12), [2, 3, 7, 10].map((n) => number(n))],
  [
    19,
    { ask: "who-at" },
    {
      fill: ["Lia", "Max", "Ned", "Ona", "Pat"],
      clues: [
        { who: "Max", is: "opposite", of: "Uma" },
        { who: "Lia", is: "next-to", of: "Kai" },
        { who: "Ned", is: "clockwise-of", of: "Wes" },
        { who: "Ona", is: "not-next-to", of: "Uma" },
      ],
    },
    text("Ona"),
    [text("Lia"), text("Max"), text("Pat"), undecided],
  ],
  [20, { ask: "last-left" }, { step: 3 }, number(4), [1, 5, 13, 16].map((n) => number(n))],
  [21, { ask: "count-places" }, undefined, number(76), [38, 61, 75, 84].map((n) => number(n))],
  [22, { ask: "arc" }, undefined, number(12), [10, 11, 13, 15].map((n) => number(n))],
  [23, { ask: "turn-by" }, undefined, number(2), [1, 3, 7, 8].map((n) => number(n))],
  [
    24,
    { ask: "who-at" },
    {
      fill: ["Abe", "Bea", "Cal", "Dot", "Eve", "Fin", "Gil"],
      clues: [
        { who: "Abe", is: "clockwise-of", of: "Dee" },
        { who: "Bea", is: "opposite", of: "Abe" },
        { who: "Cal", is: "clockwise-of", of: "Bea" },
        { who: "Dot", is: "next-to", of: "Bea" },
      ],
    },
    text("Dot"),
    [text("Abe"), text("Bea"), text("Cal"), undecided],
  ],
  [
    25,
    { ask: "opposite", of: 37 },
    { count: 100 },
    number(87),
    [63, 73, 86, 88].map((n) => number(n)),
  ],
  [26, { ask: "after-jumps" }, { jumps: 23 }, number(11), [1, 9, 10, 12].map((n) => number(n))],
  [27, { ask: "opposite", of: 3 }, undefined, number(11), [8, 10, 12, 13].map((n) => number(n))],
  [28, { ask: "count-places" }, undefined, number(16), [8, 13, 14, 18].map((n) => number(n))],
  [29, { ask: "nth-out" }, { step: 3, nth: 3 }, number(1), [3, 6, 7, 9].map((n) => number(n))],
  [
    30,
    { ask: "who-at" },
    {
      fill: ["Eli", "Gus", "Ivy", "Kim", "Lev"],
      clues: [
        { who: "Gus", is: "clockwise-of", of: "Ada" },
        { who: "Eli", is: "opposite", of: "Gus" },
        { who: "Ivy", is: "next-to", of: "Eli" },
        { who: "Ivy", is: "not-next-to", of: "Ada" },
      ],
    },
    text("Ivy"),
    [text("Eli"), text("Gus"), text("Kim"), undecided],
  ],
  [31, { ask: "after-jumps" }, { jumps: 4 }, number(1), [3, 9, 13, 17].map((n) => number(n))],
  [
    32,
    { ask: "after-jumps" },
    { step: 1, jumps: 49 },
    text("9"),
    [text("3"), text("7"), text("1"), undecided],
  ],
  [33, { ask: "count-places" }, undefined, number(8), [2, 6, 7, 9].map((n) => number(n))],
  [34, { ask: "count-places" }, undefined, number(7), [5, 6, 8, 14].map((n) => number(n))],
  [35, { ask: "count-places" }, undefined, number(8), [3, 5, 7, 9].map((n) => number(n))],
  [36, { ask: "count-places" }, undefined, number(9), [3, 6, 8, 10].map((n) => number(n))],
];

test("the task of every gallery scene is proved, and the gate holds its key among five options in every order", () => {
  assert.equal(tasks.length, gallery.length);
  for (const [n, question, givens, key, others] of tasks) {
    assert.deepEqual(answer(gallery[n], question, givens), key, `scene ${n}`);
    const task = {
      solver: "round",
      scene: gallery[n],
      question,
      givens,
      options: [key, ...others],
      key: 0,
    };
    for (const t of turns(task)) assert.deepEqual(checkTask(t), [], `scene ${n}`);
  }
});

test("count-places counts a ring drawn whole, and an unseen one by a line through the centre or its last place", () => {
  assert.deepEqual(answer(gallery[0], { ask: "count-places" }), number(6));
  assert.deepEqual(answer(gallery[8], { ask: "count-places" }), number(10));
  const lastBesideFirst: RoundScene = {
    kind: "round",
    count: 36,
    unseen: true,
    numbers: true,
    places: [{ at: 1 }, { at: 18 }, { at: 36 }],
  };
  const proof = ask(lastBesideFirst, { ask: "count-places" });
  assert.deepEqual(proof, {
    proved: true,
    answer: number(36),
    reads: ["places[0]", "places[1]", "places[2]", "numbers"],
  });
  // A line to the place with the question mark tells no count, for that place shows no number.
  for (const n of [4, 10, 25])
    refuses(
      gallery[n],
      { ask: "count-places" },
      undefined,
      "chords: an unseen ring tells its count",
    );
  refuses(
    { ...lastBesideFirst, places: [{ at: 1 }, { at: 18 }] },
    { ask: "count-places" },
    undefined,
    "chords: an unseen ring tells its count",
  );
});

test("opposite and next-to name a place by its label, its number or its one thing", () => {
  assert.deepEqual(
    answer(gallery[0], { ask: "next-to", of: "Leo", way: "anticlockwise" }),
    text("Mia"),
  );
  assert.deepEqual(
    answer(gallery[0], { ask: "next-to", of: "Tom", way: "clockwise" }),
    text("Mia"),
  );
  assert.deepEqual(
    answer(gallery[11], { ask: "opposite", of: "animal.horse" }),
    thing("animal.zebra"),
  );
  assert.deepEqual(
    answer(gallery[13], { ask: "next-to", of: { ball: "red" }, way: "anticlockwise" }),
    number(9),
  );
  assert.deepEqual(answer(gallery[5], { ask: "opposite", of: 6 }, { count: 30 }), number(21));
  assert.deepEqual(
    answer(gallery[5], { ask: "next-to", of: 23, way: "clockwise" }, { count: 30 }),
    number(24),
  );
  refuses(
    gallery[24],
    { ask: "opposite", of: "Dee" },
    undefined,
    "question.of: place 5 has no label, no number and no one thing that names it",
  );
});

test("the jumps, the counting out and the turns", () => {
  // Seven in a ring, every third leaves, from place 1: the classic order.
  assert.deepEqual(leaving(7, [1, 2, 3, 4, 5, 6, 7], 1, 3, "clockwise"), [3, 6, 2, 7, 5, 1, 4]);
  assert.deepEqual(leaving(7, [1, 2, 3, 4, 5, 6, 7], 1, 3, "anticlockwise"), [6, 3, 7, 2, 4, 1, 5]);
  assert.deepEqual(leaving(6, [1, 3, 5], 3, 1, "clockwise"), [3, 5, 1]);
  assert.deepEqual(answer(gallery[8], { ask: "nth-out" }, { step: 2, nth: 1 }), number(2));
  assert.deepEqual(
    answer(gallery[3], { ask: "nth-out" }, { step: 2, nth: 1 }),
    thing("animal.dog"),
  );
  assert.deepEqual(
    answer(gallery[20], { ask: "last-left" }, { step: 1 }),
    number(4),
    "one by one from 5, the last still in is the one just before it",
  );
  assert.deepEqual(
    answer({ ...gallery[0], start: 1 }, { ask: "last-left" }, { step: 2, way: "anticlockwise" }),
    text("Zoe"),
    "Tom, Sam, Leo, Ivy and Mia leave in turn",
  );
  assert.deepEqual(
    answer(gallery[1], { ask: "after-jumps" }, { jumps: 4 }),
    number(1),
    "four jumps of two go round a ring of eight once",
  );
  assert.deepEqual(answer(gallery[2], { ask: "turn-by" }), number(1));
  assert.deepEqual(answer(gallery[11], { ask: "turn-by" }), number(5));
});

test("questions the picture cannot answer are not proved, and say why", () => {
  // Cy sits beside Bo, and any of the other three may sit at the question mark.
  const open = ask(
    sixSeats,
    { ask: "who-at" },
    {
      fill: ["Cy", "Di", "Ed", "Flo"],
      clues: [{ who: "Cy", is: "next-to", of: "Bo" }],
    },
  );
  assert.ok(!open.proved);
  assert.deepEqual(open.candidates, [text("Di"), text("Ed"), text("Flo")]);
  assert.match(
    open.why,
    /^12 seatings keep every clue, and they seat "Di" or "Ed" or "Flo" there$/,
  );
  const none = ask(
    sixSeats,
    { ask: "who-at" },
    {
      fill: ["Cy", "Di", "Ed", "Flo"],
      clues: [
        { who: "Cy", is: "opposite", of: "Ann" },
        { who: "Di", is: "not-opposite", of: "Ed" },
      ],
    },
  );
  assert.deepEqual(none, {
    proved: false,
    candidates: [],
    why: "no seating keeps every clue",
    reads: ["count", "places[0]", "places[1]", "places[2]"],
  });
  const task = {
    solver: "round",
    scene: sixSeats,
    question: { ask: "who-at" },
    givens: { fill: ["Cy", "Di", "Ed", "Flo"], clues: [{ who: "Cy", is: "next-to", of: "Bo" }] },
    options: [undecided, text("Cy"), text("Di"), text("Ed"), text("Flo")],
    key: 0,
  };
  for (const t of turns(task)) assert.deepEqual(checkTask(t), []);
  // Two cats: the turn by one and the turn by three both fit the one cat shown after it.
  const twins: RoundScene = {
    kind: "round",
    count: 4,
    places: [
      { at: 1, thing: "animal.cat" },
      { at: 2, thing: "animal.dog" },
      { at: 3, thing: "animal.cat" },
      { at: 4, thing: "animal.mouse" },
    ],
    after: [
      { at: 2, thing: "animal.cat" },
      { at: 3, thing: { ask: true } },
    ],
  };
  const turned = ask(twins, { ask: "after-turn" });
  assert.ok(!turned.proved);
  assert.deepEqual(turned.candidates, [thing("animal.dog"), thing("animal.mouse")]);
  const by = ask(twins, { ask: "turn-by" });
  assert.ok(!by.proved);
  assert.deepEqual(by.candidates, [number(1), number(3)]);
  // A place asked that held nothing before the turn answers nothing.
  const bare = ask(
    {
      kind: "round",
      count: 4,
      places: [{ at: 1, thing: "animal.cat" }],
      after: [
        { at: 2, thing: "animal.cat" },
        { at: 4, thing: { ask: true } },
      ],
    },
    { ask: "after-turn" },
  );
  assert.ok(!bare.proved && bare.why === "the place asked held nothing before the turn");
  const loose = ask(
    {
      kind: "round",
      count: 4,
      places: [{ at: 1, label: "A" }],
      arcs: [
        { from: 1, to: 3, length: 5 },
        { from: 1, to: 2, ask: true },
      ],
    },
    { ask: "arc" },
  );
  assert.ok(!loose.proved && loose.why === "the lengths given leave the asked arc open");
});

test("each wrong question, givens or scene is refused with its path", () => {
  const unseen: RoundScene = {
    kind: "round",
    count: 30,
    unseen: true,
    numbers: true,
    places: [{ at: 1 }, { at: 16 }],
  };
  const cases: [unknown, unknown, unknown, string][] = [
    [gallery[0], { ask: "who-sits" }, undefined, "question.ask: must be one of"],
    [
      gallery[0],
      { ask: "opposite", of: "Mia", way: "clockwise" },
      undefined,
      "question.way: not a member",
    ],
    [gallery[0], { ask: "count-places" }, 3, "givens: must be an object"],
    [
      gallery[0],
      { ask: "count-places" },
      { jumps: 3 },
      "givens.jumps: not a member of the givens of count-places",
    ],
    [
      gallery[0],
      { ask: "next-to", of: "Mia", way: "left" },
      undefined,
      "question.way: must be one of",
    ],
    [
      gallery[12],
      { ask: "opposite", of: "Ada" },
      undefined,
      "count: a ring of 7 places has none opposite another",
    ],
    [
      gallery[5],
      { ask: "opposite", of: 6 },
      undefined,
      "givens.count: an unseen ring does not show how many places it has",
    ],
    [
      gallery[5],
      { ask: "opposite", of: 6 },
      { count: 31 },
      "givens.count: is 31, and the scene's ring has 30",
    ],
    [
      gallery[5],
      { ask: "opposite", of: 6 },
      { count: 1001 },
      "givens.count: must be from 3 to 1000",
    ],
    [
      gallery[0],
      { ask: "opposite", of: "Mia" },
      { count: 6 },
      "givens.count: the ring is drawn whole",
    ],
    [gallery[0], { ask: "opposite", of: 1 }, undefined, "question.of: the ring is not numbered"],
    [gallery[8], { ask: "opposite", of: 11 }, undefined, "question.of: must be from 1 to 10"],
    [
      gallery[0],
      { ask: "opposite", of: "Zed" },
      undefined,
      "question.of: no place is labelled Zed",
    ],
    [
      gallery[0],
      { ask: "opposite", of: "animal.cat" },
      undefined,
      "question.of: no place holds it",
    ],
    [
      gallery[0],
      { ask: "opposite", of: "person.girl" },
      undefined,
      "question.of: more than one place holds it",
    ],
    [gallery[0], { ask: "opposite", of: { ball: "teal" } }, undefined, "question.of.ball"],
    [gallery[5], { ask: "opposite", of: 2 }, { count: 30 }, "question.of: place 2 is not drawn"],
    [
      gallery[25],
      { ask: "opposite", of: 87 },
      { count: 100 },
      "question.of: place 87 shows a question mark, not its number",
    ],
    [
      gallery[6],
      { ask: "next-to", of: "Kim", way: "clockwise" },
      undefined,
      "question.of: place 2 has no label, no number and no one thing that names it",
    ],
    [
      gallery[0],
      { ask: "after-jumps" },
      { jumps: 2, step: 1 },
      "start: the jumps start at the start; mark it",
    ],
    [
      gallery[0],
      { ask: "after-jumps" },
      { jumps: 2, step: 1 },
      "givens.way: the picture shows no way round; give it",
    ],
    [
      gallery[17],
      { ask: "after-jumps" },
      { jumps: 2 },
      "givens.step: the picture draws no jump; give the step",
    ],
    [
      gallery[17],
      { ask: "after-jumps" },
      { jumps: 2, step: 13 },
      "givens.step: must be from 1 to 12",
    ],
    [
      gallery[9],
      { ask: "after-jumps" },
      { jumps: 2, step: 5 },
      "givens.step: the picture draws the step; leave it out",
    ],
    [
      gallery[17],
      { ask: "after-jumps" },
      { jumps: 2, step: 1, way: "clockwise" },
      "givens.way: the picture shows the way round; leave it out",
    ],
    [gallery[9], { ask: "after-jumps" }, { jumps: 10001 }, "givens.jumps: must be from 1 to 10000"],
    [
      { ...unseen, places: [{ at: 1 }, { at: 16 }], start: 1 },
      { ask: "after-jumps" },
      { jumps: 1, step: 5, way: "clockwise", count: 30 },
      "givens.jumps: the jumper lands on place 6, which is not drawn",
    ],
    [
      { ...sixSeats, start: 1, way: "clockwise" },
      { ask: "after-jumps" },
      { jumps: 1, step: 2 },
      "givens.jumps: place 3 has no label, no number and no one thing that names it",
    ],
    [
      gallery[0],
      { ask: "last-left" },
      { step: 2, way: "clockwise" },
      "start: the count starts at the start; mark it",
    ],
    [
      { ...gallery[20], start: 3 },
      { ask: "last-left" },
      { step: 2 },
      "start: the start has left already; start at one still in",
    ],
    [gallery[8], { ask: "last-left" }, { step: 101 }, "givens.step: must be from 1 to 100"],
    [gallery[8], { ask: "nth-out" }, { step: 2, nth: 11 }, "givens.nth: must be from 1 to 10"],
    [
      {
        kind: "round",
        count: 5,
        numbers: true,
        places: [1, 2, 3, 4].map((at) => ({ at, out: true })),
        start: 5,
        way: "clockwise",
      },
      { ask: "last-left" },
      { step: 2 },
      "places: at least two must still be in the ring",
    ],
    [
      { ...unseen, start: 1 },
      { ask: "last-left" },
      { step: 2, way: "clockwise", count: 30 },
      "unseen: counting out needs every place drawn",
    ],
    [
      { ...sixSeats, start: 1, way: "clockwise" },
      { ask: "last-left" },
      { step: 2 },
      "places: place 5 has no label, no number and no one thing that names it",
    ],
    [
      gallery[0],
      { ask: "after-turn" },
      undefined,
      "after: the question is about the ring after a turn; draw it",
    ],
    [
      gallery[23],
      { ask: "after-turn" },
      undefined,
      "after: put a question mark on the place asked",
    ],
    [gallery[0], { ask: "arc" }, undefined, "arcs: mark the arc asked with ask"],
    [
      gallery[8],
      { ask: "who-at" },
      { fill: [] },
      "numbers: who-at names who sits where by their labels",
    ],
    [
      gallery[0],
      { ask: "who-at" },
      { fill: [] },
      "places: who-at asks who sits at the one place with a question mark",
    ],
    [
      gallery[6],
      { ask: "who-at" },
      undefined,
      "givens.fill: name who sits at the 3 places with no label",
    ],
    [gallery[6], { ask: "who-at" }, { fill: ["Ben", "Ola"] }, "givens.fill: must name exactly 3"],
    [
      gallery[6],
      { ask: "who-at" },
      { fill: ["Kim", "Ola", "Tom"] },
      "givens.fill[0]: Kim is named twice",
    ],
    [
      gallery[6],
      { ask: "who-at" },
      { fill: ["Ben", "Ben", "Tom"] },
      "givens.fill[1]: Ben is named twice",
    ],
    [
      gallery[6],
      { ask: "who-at" },
      { fill: ["Ben", "Ola", "Bartholomewjr"] },
      "givens.fill[2]: at most 12",
    ],
    [
      gallery[6],
      { ask: "who-at" },
      { fill: ["Ben", "Ola", "Tom"], clues: [3] },
      "givens.clues[0]: must be a clue",
    ],
    [
      gallery[6],
      { ask: "who-at" },
      { fill: ["Ben", "Ola", "Tom"], clues: [{ who: "Zed", is: "next-to", of: "Ben", by: 2 }] },
      "givens.clues[0].who: Zed is not round the table",
    ],
    [
      gallery[6],
      { ask: "who-at" },
      { fill: ["Ben", "Ola", "Tom"], clues: [{ who: "Ben", is: "next-to", of: "Ben" }] },
      "givens.clues[0].of: is the same as who",
    ],
    [
      gallery[6],
      { ask: "who-at" },
      { fill: ["Ben", "Ola", "Tom"], clues: [{ who: "Ben", is: "beside", of: "Ola" }] },
      "givens.clues[0].is: must be one of",
    ],
    [
      gallery[6],
      { ask: "who-at" },
      { fill: ["Ben", "Ola", "Tom"], clues: [{ who: "Ben", is: "next-to", of: "Ola", by: 2 }] },
      "givens.clues[0].by: not a member of a clue",
    ],
    [
      { ...unseen, places: [{ at: 1 }, { at: 2, thing: { ask: true } }] },
      { ask: "who-at" },
      { fill: ["Ann"] },
      "unseen: who-at needs every seat drawn",
    ],
  ];
  for (const [scene, question, givens, problem] of cases) refuses(scene, question, givens, problem);
});

test("a task with no scene is refused, for every question reads the ring", () => {
  for (const ask of roundSolver.questions)
    assert.ok(
      roundSolver
        .check({ ask }, undefined, undefined)
        .includes(
          `scene: ${ask} reads a scene of round, the places round a circle, and the task has none`,
        ),
      ask,
    );
  assert.deepEqual(
    checkTask({
      solver: "round",
      question: { ask: "count-places" },
      options: [number(6), number(7)],
      key: 0,
    }),
    [
      "scene: count-places reads a scene of round, the places round a circle, and the task has none",
    ],
  );
  assert.equal(roundSolver.solve(undefined, { ask: "count-places" }, {}).proved, false);
});

test("the reads cover every fact a task needs, and a mark the question does not read is refused", () => {
  for (const [n, question, givens] of tasks) {
    const proof = ask(gallery[n], question, givens);
    assert.deepEqual(unread(roundSolver.facts(gallery[n]!), proof.reads), [], `scene ${n}`);
  }
  // The kangaroo's start and jumps are drawn, and a question about the place opposite reads neither.
  assert.deepEqual(
    checkTask({
      solver: "round",
      scene: gallery[9],
      question: { ask: "opposite", of: 1 },
      options: [number(7), number(6)],
      key: 0,
    }),
    [
      "scene: start is a fact the solver did not read; the task does not need it",
      "scene: jumps is a fact the solver did not read; the task does not need it",
    ],
  );
  // On a ring drawn whole, its count is a fact; the numbers are not read to count the places.
  assert.deepEqual(roundSolver.facts(gallery[16]!).slice(0, 2), ["count", "places[0]"]);
  assert.ok(!roundSolver.facts(gallery[21]!).includes("count"), "an unseen ring hides its count");
});

test("jumps-until counts the jumps to a place, and home again to the start", () => {
  const pads = (count: number, more: object = {}) => ({
    kind: "round",
    count,
    numbers: true,
    start: 1,
    ...more,
  });
  const q = (at: unknown) => ({ ask: "jumps-until", at });
  assert.deepEqual(ask(pads(10), q(1), { step: 4, way: "clockwise" }), {
    proved: true,
    answer: { number: 5 },
    reads: ["count", "numbers", "start"],
  });
  assert.deepEqual(answer(pads(10), q(3), { step: 4, way: "clockwise" }), number(3));
  assert.deepEqual(answer(pads(10), q(3), { step: 4, way: "anticlockwise" }), number(2));
  const drawn = pads(10, { way: "clockwise", jumps: { step: 4, count: 1 } });
  assert.deepEqual(ask(drawn, q(7)).reads, ["count", "numbers", "start", "way", "jumps"]);
  assert.deepEqual(answer(drawn, q(7)), number(4));
  const never = ask(pads(10), q(4), { step: 4, way: "clockwise" });
  assert.deepEqual(!never.proved && [never.why, never.candidates], [
    "the jumper never stands there",
    [],
  ]);
  // A place goes by its label or its one thing too.
  const named = {
    kind: "round",
    count: 5,
    start: 1,
    places: [
      { at: 2, thing: "food.cheese" },
      { at: 4, label: "Ann" },
    ],
  };
  assert.deepEqual(answer(named, q("Ann"), { step: 2, way: "clockwise" }), number(4));
  assert.deepEqual(answer(named, q("food.cheese"), { step: 2, way: "clockwise" }), number(3));
  // Every ring up to 9, start, step and way agree with a walk of single steps.
  for (let count = 3; count <= 9; count++)
    for (let start = 1; start <= count; start++)
      for (let step = 1; step <= count; step++)
        for (const way of ["clockwise", "anticlockwise"])
          for (let at = 1; at <= count; at++) {
            let stands = start;
            let first: number | undefined;
            for (let k = 1; k <= 3 * count && first === undefined; k++) {
              for (let i = 0; i < step; i++)
                stands =
                  way === "clockwise" ? (stands % count) + 1 : ((stands + count - 2) % count) + 1;
              if (stands === at) first = k;
            }
            const proof = ask(pads(count, { start }), q(at), { step, way });
            assert.deepEqual(
              proof.proved ? proof.answer : undefined,
              first === undefined ? undefined : number(first),
            );
          }
  const clockwise = { step: 4, way: "clockwise" };
  refuses(pads(10, { start: undefined }), q(1), clockwise, "start: the jumps start at the start");
  refuses(pads(10), q(11), clockwise, "question.at: must be from 1 to 10");
  refuses(pads(10), q("Ann"), clockwise, "question.at: no place is labelled Ann");
  refuses(pads(10), { ask: "jumps-until" }, clockwise, "question.at: ");
  refuses(pads(10), q(1), { ...clockwise, jumps: 2 }, "givens.jumps: not a member");
  refuses(pads(10), q(1), { way: "clockwise" }, "givens.step: the picture draws no jump");
  refuses(pads(10), q(1), { step: 4 }, "givens.way: the picture shows no way round");
  refuses(drawn, q(1), { step: 4 }, "givens.step: the picture draws the step");
  const unseen = gallery.find((s) => s.unseen)!;
  refuses({ ...unseen, start: 1 }, q(1), clockwise, "unseen: jumps-until needs every place drawn");
});

/** A ring with a ball at each place: r a red one, w a white one. */
const ring = (balls: string) => ({
  kind: "round",
  count: balls.length,
  places: [...balls].map((b, i) => ({ at: i + 1, thing: { ball: b === "r" ? "red" : "white" } })),
});
const halves = { ask: "halves-by-turn" };

test("halves-by-turn tells whether half a turn carries each thing to one of the other kind", () => {
  const truth = (t: boolean): Value => ({ truth: t });
  assert.deepEqual(answer(ring("rwrwrw"), halves), truth(true));
  assert.deepEqual(answer(ring("rwrwrwrw"), halves), truth(false));
  assert.deepEqual(answer(ring("rrrwww"), halves), truth(true));
  // Every ring of six, eight and ten balls of two colours: the red ones turned by half stand just where no red one was.
  for (const n of [6, 8, 10])
    for (let m = 1; m < 2 ** n - 1; m++) {
      const red = Array.from({ length: n }, (_, i) => ((m >> i) & 1) === 1);
      const turned = new Set(red.flatMap((is, i) => (is ? [(i + n / 2) % n] : [])));
      const all = red.every((is, i) => is !== turned.has(i));
      const scene = ring(red.map((is) => (is ? "r" : "w")).join(""));
      const proof = roundSolver.solve(scene as RoundScene, halves as never, {});
      assert.deepEqual(proof.proved && proof.answer, truth(all), `${n}: ${m}`);
    }
  const task = { solver: "round", scene: ring("rwrwrw"), question: halves, key: 0 };
  assert.deepEqual(checkTask({ ...task, options: [truth(true), truth(false)] }), []);
});

test("halves-by-turn refuses an odd ring, an empty place, a mark that is no thing and other than two kinds", () => {
  const cases: [object, string][] = [
    [ring("rwrwr"), "count: half a turn carries no place of a ring of 5 to another place"],
    [
      { kind: "round", count: 6, places: ring("rwrwr").places },
      "places: place 6 holds no thing; give each place one",
    ],
    [ring("rrrrrr"), "places: the things must be of two kinds, and they are of 1"],
    [
      { ...ring("rwrwrw"), places: [...ring("rwrwr").places, { at: 6, thing: { ball: "blue" } }] },
      "places: the things must be of two kinds, and they are of 3",
    ],
    [
      { ...ring("rwrwrw"), places: [...ring("rwrwr").places, { at: 6, thing: { ask: true } }] },
      "places: place 6 holds no thing",
    ],
    [
      {
        ...ring("rwrwrw"),
        places: [...ring("rwrwr").places, { at: 6, thing: { ball: "white" }, out: true }],
      },
      "places[5].out: halves-by-turn reads things alone; leave it out",
    ],
    [gallery.find((s) => s.unseen)!, "unseen: halves-by-turn needs every place drawn"],
  ];
  for (const [scene, problem] of cases) refuses(scene, halves, undefined, problem);
  refuses(ring("rwrwrw"), halves, { count: 6 }, "givens.count: not a member");
});
