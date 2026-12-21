import assert from "node:assert/strict";
import { test } from "node:test";
import { checkTask, type Task } from "../src/solve/index.ts";
import type { Option } from "../src/solve/proof.ts";
import { examples } from "./uses.ts";

/**
 * A task of the gallery's grade-2 scenes of the topics of numbers: the scene by its kind and
 * place, the solver, the question and givens, the key, and four wrong options.
 */
type Case = {
  kind: string;
  at: number;
  solver?: string;
  question: unknown;
  givens?: unknown;
  key: Option;
  wrong: Option[];
};

const n = (...values: number[]): Option[] => values.map((number) => ({ number }));
const t = (...values: string[]): Option[] => values.map((text) => ({ text }));
const thing = (...values: string[]): Option[] => values.map((v) => ({ thing: v }));

const cases: Case[] = [
  // balance
  {
    kind: "balance",
    at: 45,
    question: { ask: "how-many", of: "fruit.strawberry", balance: ["fruit.melon"] },
    key: { number: 12 },
    wrong: n(3, 4, 7, 16),
  },
  {
    kind: "balance",
    at: 46,
    question: { ask: "heaviest" },
    key: { thing: "toy.robot" },
    wrong: [...thing("toy.drum", "toy.teddy", "toy.kite"), { undecided: true }],
  },
  {
    kind: "balance",
    at: 47,
    question: {
      ask: "how-many",
      of: { shape: "circle", color: "blue" },
      balance: [{ shape: "square", color: "green" }],
    },
    key: { number: 6 },
    wrong: n(5, 2, 3, 4),
  },
  // shape-sums
  {
    kind: "shapes",
    at: 34,
    question: { ask: "value" },
    key: { number: 15 },
    wrong: n(10, 5, 25, 20),
  },
  {
    kind: "shapes",
    at: 35,
    question: { ask: "row-value" },
    key: { number: 80 },
    wrong: n(70, 50, 60, 90),
  },
  {
    kind: "shapes",
    at: 36,
    question: { ask: "row-value" },
    key: { number: 28 },
    wrong: n(24, 32, 20, 36),
  },
  {
    kind: "shapes",
    at: 37,
    question: { ask: "value" },
    key: { number: 20 },
    wrong: n(10, 15, 30, 25),
  },
  // digits
  {
    kind: "bits",
    at: 23,
    question: { ask: "shown" },
    key: { number: 53 },
    wrong: n(8, 35, 50, 58),
  },
  {
    kind: "bits",
    at: 24,
    question: { ask: "shown" },
    key: { number: 52 },
    wrong: n(16, 42, 53, 62),
  },
  {
    kind: "bits",
    at: 25,
    question: { ask: "totals", beads: 6 },
    key: { number: 7 },
    wrong: n(5, 6, 8, 12),
  },
  {
    kind: "bits",
    at: 26,
    question: { ask: "move", to: "largest" },
    key: { number: 45 },
    wrong: n(36, 27, 46, 44),
  },
  {
    kind: "bits",
    at: 27,
    question: { ask: "form", to: "difference", digits: 2 },
    key: { number: 61 },
    wrong: n(54, 64, 70, 81),
  },
  {
    kind: "bits",
    at: 28,
    question: { ask: "forms", digits: 2 },
    key: { number: 9 },
    wrong: n(12, 6, 8, 16),
  },
  {
    kind: "bits",
    at: 29,
    solver: "bits",
    question: { ask: "make" },
    key: { number: 4 },
    wrong: n(7, 3, 5, 40),
  },
  { kind: "column", at: 28, question: { ask: "digit" }, key: { number: 7 }, wrong: n(2, 3, 6, 8) },
  {
    kind: "column",
    at: 29,
    question: { ask: "number", row: "result" },
    key: { number: 83 },
    wrong: n(73, 713, 82, 93),
  },
  { kind: "column", at: 30, question: { ask: "digit" }, key: { number: 7 }, wrong: n(3, 4, 6, 8) },
  { kind: "column", at: 31, question: { ask: "digit" }, key: { number: 7 }, wrong: n(5, 6, 8, 3) },
  // missing-digits
  { kind: "column", at: 32, question: { ask: "digit" }, key: { number: 5 }, wrong: n(1, 3, 6, 7) },
  {
    kind: "column",
    at: 33,
    question: { ask: "letter", letter: "A" },
    key: { number: 5 },
    wrong: n(0, 1, 3, 9),
  },
  {
    kind: "column",
    at: 34,
    question: { ask: "number", row: 0 },
    key: { number: 21 },
    wrong: n(11, 12, 20, 22),
  },
  {
    kind: "column",
    at: 35,
    question: { ask: "hidden-sum" },
    key: { number: 11 },
    wrong: n(7, 4, 12, 9),
  },
  {
    kind: "column",
    at: 36,
    question: { ask: "number", row: 1 },
    key: { number: 36 },
    wrong: n(34, 44, 46, 90),
  },
  {
    kind: "codes",
    at: 28,
    question: { ask: "decode" },
    key: { text: "83" },
    wrong: t("38", "86", "11", "88"),
  },
  {
    kind: "codes",
    at: 29,
    question: { ask: "decode" },
    key: { text: "HOUSE" },
    wrong: t("HOSUE", "SHOE", "HOUES", "MOUSE"),
  },
  {
    kind: "codes",
    at: 30,
    question: { ask: "readings" },
    key: { number: 4 },
    wrong: n(1, 2, 3, 5),
  },
  // number-puzzles
  {
    kind: "pyramid",
    at: 13,
    question: { ask: "brick" },
    key: { number: 92 },
    wrong: n(45, 47, 82, 90),
  },
  {
    kind: "pyramid",
    at: 14,
    question: { ask: "brick" },
    key: { number: 27 },
    wrong: n(33, 30, 48, 15),
  },
  {
    kind: "magic",
    at: 28,
    question: { ask: "slot" },
    key: { number: 22 },
    wrong: n(20, 12, 30, 18),
  },
  {
    kind: "magic",
    at: 29,
    question: { ask: "slot" },
    key: { number: 15 },
    wrong: n(12, 13, 11, 14),
  },
  {
    kind: "target",
    at: 28,
    question: { ask: "which-holder-most" },
    key: { text: "Dan" },
    wrong: [...t("Ana", "Ben", "Cleo"), { undecided: true }],
  },
  // coins
  {
    kind: "target",
    at: 29,
    question: { ask: "score" },
    key: { number: 22 },
    wrong: n(4, 17, 20, 27),
  },
  {
    kind: "target",
    at: 30,
    question: { ask: "impossible-total" },
    givens: { darts: 3 },
    key: { number: 17 },
    wrong: n(12, 16, 21, 25),
  },
  {
    kind: "coins",
    at: 13,
    question: { ask: "total" },
    key: { number: 51 },
    wrong: n(6, 31, 47, 53),
  },
  {
    kind: "coins",
    at: 14,
    question: { ask: "which-holder-most" },
    key: { text: "B" },
    wrong: t("A", "C", "D", "They all hold the same"),
  },
  {
    kind: "coins",
    at: 15,
    question: { ask: "change", good: 0 },
    key: { number: 14 },
    wrong: n(26, 86, 16, 36),
  },
  {
    kind: "coins",
    at: 16,
    question: { ask: "missing-coin", good: 0 },
    key: { number: 2 },
    wrong: n(1, 5, 10, 7),
  },
  // compare-groups
  {
    kind: "groups",
    at: 48,
    question: { ask: "difference", a: { in: "A" }, b: { in: "B" } },
    key: { number: 9 },
    wrong: n(1, 11, 85, 19),
  },
  {
    kind: "groups",
    at: 49,
    question: { ask: "even-out" },
    key: { number: 3 },
    wrong: n(2, 5, 7, 4),
  },
  {
    kind: "containers",
    at: 27,
    question: { ask: "how-many-fills", of: 1, from: 0 },
    key: { number: 6 },
    wrong: n(5, 10, 12, 24),
  },
  {
    kind: "containers",
    at: 28,
    question: { ask: "pour-to-equal", a: "A", b: "B" },
    key: { number: 3 },
    wrong: n(6, 5, 2, 4),
  },
  {
    kind: "containers",
    at: 29,
    question: { ask: "how-many-fills", of: 0, into: 1 },
    key: { number: 3 },
    wrong: n(2, 5, 6, 9),
  },
  // equal-groups
  {
    kind: "groups",
    at: 50,
    question: { ask: "how-many", of: "fruit.strawberry" },
    key: { number: 12 },
    wrong: n(4, 7, 3, 16),
  },
  {
    kind: "groups",
    at: 51,
    question: { ask: "half", of: "fruit.tangerine" },
    key: { number: 7 },
    wrong: n(6, 8, 14, 28),
  },
  {
    kind: "groups",
    at: 52,
    question: { ask: "how-many-groups", of: "food.egg", size: 6, round: "up" },
    key: { number: 4 },
    wrong: n(3, 5, 6, 22),
  },
  {
    kind: "groups",
    at: 53,
    question: { ask: "total-in-groups", groups: 3 },
    key: { number: 21 },
    wrong: n(10, 14, 7, 24),
  },
  {
    kind: "fraction",
    at: 11,
    question: { ask: "which-figure-share", share: "1/4", color: "red" },
    key: { text: "A" },
    wrong: t("B", "C", "D", "E"),
  },
  {
    kind: "fraction",
    at: 12,
    question: { ask: "parts-to-colour", share: "1/2" },
    key: { number: 3 },
    wrong: n(4, 1, 2, 5),
  },
  // legs-and-ears
  {
    kind: "groups",
    at: 54,
    question: { ask: "how-many-parts" },
    givens: {
      parts: [
        { thing: "animal.cow", count: 4 },
        { thing: "animal.hen", count: 2 },
      ],
    },
    key: { number: 22 },
    wrong: n(8, 16, 24, 32),
  },
  {
    kind: "groups",
    at: 55,
    question: { ask: "parts-to-reach", of: "animal.duck", target: 30 },
    givens: { parts: [{ thing: "animal.duck", count: 2 }] },
    key: { number: 6 },
    wrong: n(12, 15, 21, 30),
  },
  {
    kind: "groups",
    at: 56,
    question: { ask: "things-from-parts", of: "transport.bicycle", "parts-in-all": 20 },
    givens: {
      parts: [
        { thing: "transport.car", count: 4 },
        { thing: "transport.bicycle", count: 2 },
      ],
    },
    key: { number: 4 },
    wrong: n(5, 8, 10, 17),
  },
  {
    kind: "groups",
    at: 57,
    question: { ask: "heads-and-legs", of: "person.child", heads: 9, "parts-in-all": 26 },
    givens: {
      parts: [
        { thing: "person.child", count: 2 },
        { thing: "animal.dog", count: 4 },
      ],
    },
    key: { number: 5 },
    wrong: n(4, 8, 9, 13),
  },
  {
    kind: "groups",
    at: 58,
    question: { ask: "which-holder-most-parts" },
    givens: {
      parts: [
        { thing: "animal.sheep", count: 4 },
        { thing: "animal.hen", count: 2 },
        { thing: "animal.duck", count: 2 },
      ],
    },
    key: { text: "A" },
    wrong: t("B"),
  },
  // rules
  {
    kind: "machine",
    at: 27,
    question: { ask: "output" },
    key: { number: 51 },
    wrong: n(21, 50, 56, 61),
  },
  {
    kind: "machine",
    at: 28,
    question: { ask: "op" },
    key: { text: "+27" },
    wrong: t("+33", "-27", "+17", "+28"),
  },
  {
    kind: "machine",
    at: 29,
    question: { ask: "input" },
    key: { number: 14 },
    wrong: n(17, 20, 34, 74),
  },
  {
    kind: "machine",
    at: 30,
    question: { ask: "input" },
    key: { number: 23 },
    wrong: n(22, 37, 38, 53),
  },
  {
    kind: "states",
    at: 21,
    question: { ask: "before", steps: 14 },
    key: { thing: "place.house" },
    wrong: thing("place.island", "place.tent", "nature.tree", "place.castle"),
  },
  {
    kind: "states",
    at: 22,
    question: { ask: "after", steps: 23 },
    key: { thing: "nature.sunflower" },
    wrong: thing("nature.daisy", "nature.tulip", "nature.rose", "nature.cactus"),
  },
  // ages: the machine draws a solution's step, an age some years on or before
  {
    kind: "machine",
    at: 31,
    question: { ask: "output" },
    key: { number: 13 },
    wrong: n(3, 8, 12, 5),
  },
  {
    kind: "machine",
    at: 32,
    question: { ask: "output" },
    key: { number: 6 },
    wrong: n(16, 5, 11, 7),
  },
];

const solverOf = (c: Case) => c.solver ?? c.kind;

test("each grade-2 scene of the topics of numbers proves a task of its topic, every fact read", () => {
  const failed: string[] = [];
  for (const c of cases) {
    const options = [c.key, ...c.wrong];
    const task: Task = {
      solver: solverOf(c),
      scene: examples(c.kind)[c.at],
      question: c.question,
      options,
      key: 0,
    };
    if (c.givens !== undefined) task.givens = c.givens;
    for (const problem of checkTask(task)) failed.push(`${c.kind} ${c.at}: ${problem}`);
  }
  assert.deepEqual(failed, []);
});
