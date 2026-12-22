import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { prove } from "../src/solve/index.ts";
import { examples } from "./uses.ts";

/** sceneOf finds a gallery scene of a kind by the words its grade gives it. */
function sceneOf(kind: string, why: string): unknown {
  const path = resolve(import.meta.dirname, `../examples/grades/${kind}.json`);
  const grades = JSON.parse(readFileSync(path, "utf8")) as { why: string }[];
  const at = grades.findIndex((g) => g.why === why);
  assert.ok(at >= 0, `${kind}: ${why}`);
  return examples(kind)[at];
}

/** The grade-2 scenes of the logic topics, each with a question its topic asks and the answer. */
const asked: {
  kind: string;
  why: string;
  solver: string;
  question: unknown;
  givens?: unknown;
  offered?: { options?: unknown[] };
  answer: unknown;
}[] = [
  {
    kind: "line",
    why: "number cards grow by five past a ten: the next",
    solver: "pattern",
    question: { ask: "next-in-row" },
    answer: { number: 37 },
  },
  {
    kind: "line",
    why: "a star and two moons repeat: where the twelfth star stands",
    solver: "pattern",
    question: { ask: "place-of", of: "nature.star", nth: 12 },
    answer: { number: 34 },
  },
  {
    kind: "line",
    why: "three number cards repeat: the card at place twenty-five",
    solver: "pattern",
    question: { ask: "at-place" },
    givens: { place: 25 },
    answer: { number: 4 },
  },
  {
    kind: "necklace",
    why: "four beads repeat on a string: the blue ones among thirty",
    solver: "pattern",
    question: { ask: "how-many-of", of: { ball: "blue" } },
    givens: { length: 30 },
    answer: { number: 8 },
  },
  {
    kind: "necklace",
    why: "which labelled string can be read round the necklace",
    solver: "pattern",
    question: { ask: "part-of-ring" },
    answer: { text: "B" },
  },
  {
    kind: "venn",
    why: "twelve swim, nine run, seventeen in all: both",
    solver: "venn",
    question: { ask: "count-in", in: [1, 2] },
    givens: { sets: [12, 9], all: 17 },
    answer: { number: 4 },
  },
  {
    kind: "venn",
    why: "numbers sorted by more than 50 and ends in 5",
    solver: "venn",
    question: { ask: "misplaced" },
    givens: { tests: [{ "more-than": 50 }, { "ends-in": 5 }] },
    answer: { text: "65" },
  },
  {
    kind: "venn",
    why: "shapes sorted by red and circles, one in a wrong part",
    solver: "venn",
    question: { ask: "misplaced" },
    givens: { tests: [{ color: "red" }, { shape: "circle" }] },
    answer: { thing: { shape: "triangle", color: "blue" } },
  },
  {
    kind: "branches",
    why: "numbers go down a tree of two questions to three boxes",
    solver: "branches",
    question: { ask: "goes-to", thing: 75 },
    givens: { tests: { "More than 50?": { "more-than": 50 }, "Ends in 5?": { "ends-in": 5 } } },
    answer: { text: "A" },
  },
  {
    kind: "branches",
    why: "numbers go down a tree of two questions to three boxes",
    solver: "branches",
    question: { ask: "count-at", box: "B" },
    givens: {
      tests: { "More than 50?": { "more-than": 50 }, "Ends in 5?": { "ends-in": 5 } },
      sort: [52, 65, 81, 99, 30, 70],
    },
    answer: { number: 4 },
  },
  {
    kind: "branches",
    why: "the numbers under each box tell the missing question",
    solver: "branches",
    question: { ask: "which-question" },
    givens: {
      tests: {
        "More than 50?": { "more-than": 50 },
        "Less than 30?": { "less-than": 30 },
        "Ends in 5?": { "ends-in": 5 },
        "Has a 7?": { "has-digit": 7 },
        "More than 90?": { "more-than": 90 },
      },
    },
    offered: {
      options: [
        { text: "More than 50?" },
        { text: "Less than 30?" },
        { text: "Ends in 5?" },
        { text: "Has a 7?" },
        { text: "More than 90?" },
      ],
    },
    answer: { text: "More than 50?" },
  },
  {
    kind: "features",
    why: "ten creatures: count those with spots or two horns",
    solver: "features",
    question: {
      ask: "how-many",
      either: true,
      with: [
        { feature: "pattern", is: "spots" },
        { feature: "horns", is: 2 },
      ],
    },
    answer: { number: 5 },
  },
  {
    kind: "line",
    why: "five children by height: the fewest swaps of neighbours",
    solver: "order",
    question: { ask: "fewest-swaps" },
    givens: { target: ["Ana", "Bo", "Cy", "Dee", "Eva"] },
    answer: { number: 4 },
  },
  {
    kind: "line",
    why: "five children by height: the fewest swaps of neighbours",
    solver: "order",
    question: { ask: "fewest-swaps", swap: "any" },
    givens: { target: ["Ana", "Bo", "Cy", "Dee", "Eva"] },
    answer: { number: 2 },
  },
  {
    kind: "line",
    why: "six runners in places; a pass and a swap change them",
    solver: "order",
    question: { ask: "place-of" },
    givens: {
      events: [
        { who: "animal.turtle", does: "passes", whom: "animal.fox" },
        { who: "animal.snail", does: "swaps", whom: "animal.rabbit" },
      ],
      child: "animal.fox",
    },
    answer: { number: 3 },
  },
  {
    kind: "line",
    why: "a queue of six behind the ice cream van",
    solver: "order",
    question: { ask: "at-place", from: "right" },
    givens: {
      marker: true,
      place: 2,
      events: [{ who: "animal.cow", does: "passes", whom: "animal.hen" }],
    },
    answer: { thing: "animal.duck" },
  },
  {
    kind: "line",
    why: "Ola first, four places to fill from height clues",
    solver: "order",
    question: { ask: "last" },
    givens: {
      fill: ["Raj", "Mei", "Tom", "Ben"],
      clues: [
        { who: "Raj", is: "ahead", of: "Mei" },
        { who: "Tom", is: "right-behind", of: "Mei" },
        { who: "Ben", is: "at", place: 2 },
      ],
    },
    answer: { text: "Tom" },
  },
  {
    kind: "clock",
    why: "a quarter to ten, then thirty minutes later",
    solver: "clock",
    question: { ask: "time-after" },
    givens: { steps: [{ minutes: 30 }] },
    answer: { text: "10:15" },
  },
  {
    kind: "clock",
    why: "a lesson's start and end: how long it lasts",
    solver: "clock",
    question: { ask: "duration" },
    answer: { text: "45 minutes" },
  },
  {
    kind: "clock",
    why: "a walk of fifty minutes: the clock at the end",
    solver: "clock",
    question: { ask: "time-after", clock: "A" },
    givens: { steps: [{ minutes: 50 }] },
    answer: { text: "4:10" },
  },
  {
    kind: "clock",
    why: "a clock ten minutes fast: the real time",
    solver: "clock",
    question: { ask: "real-time" },
    givens: { fast: 10 },
    answer: { text: "7:55" },
  },
  {
    kind: "clock",
    why: "clocks move on by twenty-five minutes: the next",
    solver: "clock",
    question: { ask: "next-clock" },
    answer: { text: "10:25" },
  },
  {
    kind: "calendar",
    why: "October the fifth, and the same day four months on",
    solver: "calendar",
    question: { ask: "month-after" },
    givens: { months: 4 },
    answer: { text: "February" },
  },
  {
    kind: "calendar",
    why: "the same date seven months later: which month",
    solver: "calendar",
    question: { ask: "month-after" },
    givens: { months: 7 },
    answer: { text: "January" },
  },
  {
    kind: "calendar",
    why: "a month of 31 days from a Friday: its Sundays",
    solver: "calendar",
    question: { ask: "count-weekday" },
    givens: { weekday: "Sun" },
    answer: { number: 5 },
  },
  {
    kind: "calendar",
    why: "two weeks and three days after a marked date",
    solver: "calendar",
    question: { ask: "date-after" },
    givens: { days: 17, from: 6 },
    answer: { number: 23 },
  },
  {
    kind: "line",
    why: "sixteen posts two metres apart, the middle hidden",
    solver: "gaps",
    question: { ask: "gaps" },
    givens: { points: 16 },
    answer: { number: 30 },
  },
  {
    kind: "line",
    why: "seven trees five metres apart: the whole length",
    solver: "gaps",
    question: { ask: "gaps" },
    answer: { number: 30 },
  },
  {
    kind: "line",
    why: "a log with five cut lines, each cut takes minutes",
    solver: "gaps",
    question: { ask: "cuts" },
    givens: { per: 4 },
    answer: { number: 20 },
  },
  {
    kind: "necklace",
    why: "twelve beads round a ring and ten on a string",
    solver: "gaps",
    question: { ask: "gaps" },
    answer: { number: 21 },
  },
  {
    kind: "puzzlegrid",
    why: "four children, four colours: a tick, a cross, one of two",
    solver: "puzzlegrid",
    question: { ask: "whose", of: "green" },
    givens: {
      clues: [
        { who: "Lou", "one-of": ["red", "blue"] },
        { who: "Raj", has: "blue" },
        { who: "Ola", not: "yellow" },
      ],
    },
    answer: { text: "Ola" },
  },
  {
    kind: "puzzlegrid",
    why: "four friends and their pets from three clues",
    solver: "puzzlegrid",
    question: { ask: "what-of", of: "Ivy" },
    givens: {
      clues: [
        { who: "Ada", "one-of": ["animal.cat", "animal.dog"] },
        { who: "Eli", not: "animal.cat" },
        { who: "Eli", "one-of": ["animal.dog", "animal.fish"] },
        { who: "Gus", has: "animal.cat" },
      ],
    },
    answer: { thing: "animal.parrot" },
  },
  {
    kind: "puzzlegrid",
    why: "three children, three snacks from two clues",
    solver: "puzzlegrid",
    question: { ask: "whose", of: "food.cookie" },
    givens: {
      clues: [
        { who: "Mo", not: "food.cookie" },
        { who: "Pia", "one-of": ["fruit.apple", "fruit.banana"] },
      ],
    },
    answer: { text: "Sol" },
  },
  {
    kind: "line",
    why: "five houses in a street: who lives where",
    solver: "order",
    question: { ask: "place-of" },
    givens: {
      fill: ["Ann", "Bo", "Cy", "Dan", "Eve"],
      child: "Cy",
      clues: [
        { who: "Ann", is: "at", place: 1 },
        { who: "Bo", is: "next-to", of: "Ann" },
        { who: "Eve", is: "at", place: "last" },
        { who: "Dan", is: "next-to", of: "Eve" },
      ],
    },
    answer: { number: 3 },
  },
  {
    kind: "features",
    why: "four children drew four creature cards: whose is which",
    solver: "features",
    question: { ask: "whose", of: "C" },
    givens: {
      children: ["Lia", "Max", "Noa", "Oli"],
      clues: [
        { who: "Lia", has: { feature: "legs", is: 4 } },
        { who: "Max", not: { feature: "horns", is: 0 } },
        { who: "Max", not: { feature: "hat", is: true } },
        { who: "Noa", has: { feature: "pattern", is: "spots" } },
      ],
    },
    answer: { text: "Lia" },
  },
  {
    kind: "gears",
    why: "seven gears in a chain: which turn like the first",
    solver: "gears",
    question: { ask: "same-way-as" },
    answer: { text: "C, E and G" },
  },
  {
    kind: "gears",
    why: "seven gears in a chain: which turn like the first",
    solver: "gears",
    question: { ask: "how-many-same-way" },
    answer: { number: 3 },
  },
  {
    kind: "line",
    why: "a frog jumps every second stone of twelve",
    solver: "pattern",
    question: { ask: "lands-on", not: true },
    answer: { number: 6 },
  },
  {
    kind: "round",
    why: "twelve numbered places: jumps of two from the top",
    solver: "round",
    question: { ask: "after-jumps" },
    givens: { jumps: 23 },
    answer: { number: 11 },
  },
  {
    kind: "necklace",
    why: "squares and circles take turns on a string",
    solver: "pattern",
    question: { ask: "how-many-of", of: { shape: "square", color: "yellow" } },
    givens: { length: 25 },
    answer: { number: 13 },
  },
  {
    kind: "signs",
    why: "four boxes, one true sign: where the key is",
    solver: "signs",
    question: { ask: "where" },
    answer: { text: "C" },
  },
  {
    kind: "signs",
    why: "four doors, every sign false: where the puppy is",
    solver: "signs",
    question: { ask: "where" },
    answer: { text: "D" },
  },
  {
    kind: "signs",
    why: "three children, knights and liars: who lies",
    solver: "signs",
    question: { ask: "which", are: "liars" },
    answer: { text: "Ben and Cat" },
  },
  {
    kind: "signs",
    why: "three children, knights and liars: who lies",
    solver: "signs",
    question: { ask: "how-many", are: "liars" },
    answer: { number: 2 },
  },
  {
    kind: "signs",
    why: "four friends, one tells the truth: who has the ball",
    solver: "signs",
    question: { ask: "where" },
    answer: { text: "Lev" },
  },
  {
    kind: "round",
    why: "sixteen children in a ring: who stands opposite",
    solver: "round",
    question: { ask: "opposite", of: 3 },
    answer: { number: 11 },
  },
  {
    kind: "round",
    why: "a ring not all drawn: five faces thirteen",
    solver: "round",
    question: { ask: "count-places" },
    answer: { number: 16 },
  },
  {
    kind: "round",
    why: "eight children count off in threes: who leaves third",
    solver: "round",
    question: { ask: "nth-out" },
    givens: { step: 3, nth: 3 },
    answer: { number: 1 },
  },
  {
    kind: "round",
    why: "eight children count off in threes: who leaves third",
    solver: "round",
    question: { ask: "last-left" },
    givens: { step: 3 },
    answer: { number: 7 },
  },
  {
    kind: "round",
    why: "six seats round a table, five friends from clues",
    solver: "round",
    question: { ask: "who-at" },
    givens: {
      fill: ["Eli", "Gus", "Ivy", "Kim", "Lev"],
      clues: [
        { who: "Gus", is: "clockwise-of", of: "Ada" },
        { who: "Eli", is: "opposite", of: "Gus" },
        { who: "Ivy", is: "next-to", of: "Eli" },
        { who: "Ivy", is: "not-next-to", of: "Ada" },
      ],
    },
    answer: { text: "Ivy" },
  },
];

test("the grade-2 scenes of the logic topics answer their topics' questions", () => {
  for (const a of asked) {
    const proof = prove(a.solver, sceneOf(a.kind, a.why), a.question, a.givens, a.offered);
    assert.deepEqual(proof.proved && proof.answer, a.answer, `${a.kind}: ${a.why}`);
  }
});
