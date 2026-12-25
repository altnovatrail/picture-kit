import assert from "node:assert/strict";
import { test } from "node:test";
import { type MagicScene, magicLines } from "../src/kinds/magic.ts";
import { SceneError } from "../src/render.ts";
import { decided, fill, reduce } from "../src/solve/equal-lines.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { turns } from "./uses.ts";

// The questions about figures whose lines have one sum that nothing tells.

const asked = { ask: true };
const slot = { ask: "slot" };
const lineSum = { ask: "line-sum" };
const most = { ask: "largest-sum", which: "most" };
const least = { ask: "largest-sum", which: "least" };
const empty = (count: number) => Array<null>(count).fill(null);
const numbers = (...ns: number[]) => ns.map((number) => ({ number }));
const from = (first: number, last: number, step = 1) =>
  Array.from({ length: (last - first) / step + 1 }, (_, i) => first + i * step);
const magic = (shape: string, slots: unknown[], more: object = {}) => ({
  kind: "magic",
  shape,
  slots,
  ...more,
});
const square = (slots: unknown[], more: object = {}) =>
  magic("grid", slots, { diagonals: true, ...more });
const answer = (scene: unknown, question: unknown = slot) => {
  const proof = prove("magic", scene, question);
  return proof.proved ? proof.answer : proof.why;
};
const candidates = (scene: unknown, question: unknown = slot) => {
  const proof = prove("magic", scene, question);
  assert.ok(!proof.proved);
  return proof.candidates.map((c) => (c as { number: number }).number);
};
const refused = (scene: unknown, question: unknown, givens?: unknown) => {
  try {
    prove("magic", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
/** random is a fixed run of numbers from 0 up to a bound. */
const randomFrom = (start: number) => {
  let seed = start;
  return (bound: number) => {
    seed = (seed * 48271) % 2147483647;
    return seed % bound;
  };
};

test("slot finds a place where nothing tells the sum, from the lines alone", () => {
  const corner = square([null, 16, 9, 12, null, null, asked, null, null]);
  assert.deepEqual(prove("magic", corner, slot), {
    proved: true,
    answer: { number: 13 },
    reads: from(0, 8).map((i) => `slots[${i}]`),
  });
  assert.deepEqual(answer(square([31, asked, 26, null, 24, null, null, null, null])), {
    number: 15,
  });
  assert.deepEqual(answer(square([31, asked, 26, null, null, null, null, null, 17])), {
    number: 15,
  });
  const task = {
    solver: "magic",
    scene: corner,
    question: slot,
    options: numbers(13, 5, 8, 11, 25),
    key: 0,
  };
  for (const turned of turns(task)) assert.deepEqual(checkTask(turned), []);
  // Other shapes too: two lines of a star cross in an empty place.
  const star = magic("star", [8, 5, 7, null, 4, 6, asked, null, null, null]);
  assert.deepEqual(answer(star), { number: 4 });
  // Places with one letter hold one number, which the row and the column then share.
  assert.deepEqual(answer(magic("cross", ["a", "a", null, asked, 4])), { number: 4 });
});

test("slot is not proved where the lines leave the place open, and names numbers it can take", () => {
  const open = square([null, 16, asked, 12, null, null, null, null, null]);
  assert.match(String(answer(open)), /^the lines do not decide the place asked; it can be 6, 7, /);
  assert.deepEqual(candidates(open), from(6, 15));
  const task = {
    solver: "magic",
    scene: open,
    question: slot,
    options: [{ undecided: true as const }, ...numbers(6, 7, 8, 9)],
    key: 0,
  };
  assert.deepEqual(checkTask(task), []);
});

test("lines that contradict each other, or ask for no whole number, have no answer", () => {
  // Two rows and two columns: 9 + 5 is never 3 + 5 and 9 + 4 at once.
  const cross = magic("grid", [9, null, null, 4, asked, null], { rows: 3, columns: 2 });
  assert.match(String(answer(cross)), /^(no way to fill|the lines give)/);
  // The middle of a magic square is a third of its sum: half of 31 + 18 is no whole number.
  assert.equal(
    answer(square([31, null, null, null, asked, null, null, null, 18])),
    "the lines give the place asked no whole number from 0 to 10000",
  );
  // The place asked would be 5, and the corner below it less than nothing.
  const under = square([null, 1, 20, null, null, null, asked, null, null]);
  assert.deepEqual(candidates(under).length > 0, true);
  const parted = square([40, null, null, null, 5, null, asked, null, null]);
  assert.match(String(answer(parted)), /^no way to fill the open places makes every line add up/);
  assert.deepEqual(candidates(parted), []);
});

test("line-sum adds up what the cards make on the lines of a star, a wheel and a square", () => {
  const star = magic("star", empty(12), { points: 6, pool: from(2, 13) });
  assert.deepEqual(prove("magic", star, lineSum), {
    proved: true,
    answer: { number: 30 },
    reads: [...from(0, 11).map((i) => `slots[${i}]`), "pool"],
  });
  const wheel = magic("wheel", [4, ...empty(6)], { pool: [1, 2, 3, 5, 6, 7] });
  assert.deepEqual(answer(wheel, lineSum), { number: 12 });
  assert.deepEqual(answer(square(empty(9), { pool: from(10, 50, 5) }), lineSum), { number: 90 });
  // A square of four with a number shown on every line: twelve open places, and one filling is enough.
  const dürer = [
    16,
    null,
    null,
    null,
    null,
    10,
    null,
    null,
    null,
    null,
    null,
    12,
    null,
    null,
    14,
    null,
  ];
  const four = square(dürer, {
    rows: 4,
    columns: 4,
    pool: [1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 13, 15],
  });
  assert.deepEqual(answer(four, lineSum), { number: 34 });
  const task = {
    solver: "magic",
    scene: star,
    question: lineSum,
    options: numbers(30, 15, 46, 90, 180),
    key: 0,
  };
  for (const turned of turns(task)) assert.deepEqual(checkTask(turned), []);
});

test("line-sum needs no cards where the lines alone give the sum", () => {
  assert.deepEqual(answer(square([null, null, null, null, 24, null, null, null, null]), lineSum), {
    number: 72,
  });
  assert.deepEqual(candidates(square(empty(9)), lineSum), from(0, 27, 3));
  assert.match(String(answer(square(empty(9)), lineSum)), /^the lines do not decide the sum; it/);
});

test("line-sum names every sum the cards can make, and none where they make no lines equal", () => {
  const triangle = magic("triangle", empty(6), { pool: [2, 3, 4, 5, 6, 8] });
  assert.deepEqual(candidates(triangle, lineSum), [13, 15]);
  const none = magic("star", empty(10), { points: 5, pool: from(1, 10) });
  assert.match(String(answer(none, lineSum)), /^no way to fill the open places/);
  assert.deepEqual(candidates(none, lineSum), []);
  // The cards of a star of five lie on two of its lines each, and 2 × 56 is no five times a sum.
  const odd = magic("star", empty(10), { points: 5, pool: [1, 2, 3, 4, 5, 6, 7, 8, 9, 11] });
  assert.match(String(answer(odd, lineSum)), /^no way to fill the open places/);
  // Rows of four and columns of three share out one total equally only when it is 0.
  const long = magic("grid", empty(12), { rows: 3, columns: 4, pool: from(1, 12) });
  assert.match(String(answer(long, lineSum)), /^no way to fill the open places/);
});

test("largest-sum gives the largest and the smallest sum the lines can have", () => {
  const triangle = magic("triangle", empty(6), { pool: [2, 3, 4, 5, 6, 8] });
  assert.deepEqual(answer(triangle, most), { number: 15 });
  assert.deepEqual(answer(triangle, least), { number: 13 });
  const cross = magic("cross", empty(9), { arm: 2, pool: from(1, 9) });
  assert.deepEqual(answer(cross, most), { number: 27 });
  assert.deepEqual(answer(cross, least), { number: 23 });
  const none = magic("triangle", empty(6), { pool: [1, 1, 1, 1, 1, 2] });
  assert.deepEqual(candidates(none, most), []);
});

test("what tells the sum, or cards that do not fill the figure, is refused", () => {
  const six = [2, 3, 4, 5, 6, 8];
  const triangle = magic("triangle", empty(6), { pool: six });
  assert.deepEqual(refused(triangle, lineSum, { sum: 13 }), [
    "givens.sum: line-sum asks for the sum of the lines; leave it out",
  ]);
  assert.deepEqual(refused({ ...triangle, sums: [13, null, null] }, most), [
    "sums: largest-sum asks for one sum of all lines that nothing tells; leave sums out",
  ]);
  assert.deepEqual(refused(magic("triangle", [asked, ...empty(5)], { pool: six }), lineSum), [
    "slots[0]: asks a place, and line-sum asks no place; leave it empty",
  ]);
  assert.deepEqual(refused(magic("triangle", [1, 2, 3, ...empty(3)]), lineSum), [
    "slots: a line of numbers alone tells the sum that line-sum asks",
  ]);
  assert.deepEqual(refused(magic("triangle", empty(6)), most), [
    "pool: largest-sum needs the cards that go in the open places",
  ]);
  assert.deepEqual(refused(magic("triangle", empty(6), { pool: [1, 2, "A", 4, 5] }), lineSum), [
    "pool[2]: A is no number to place",
    "pool: line-sum puts every card in a place, and 5 cards do not fill 6 open places",
  ]);
  assert.deepEqual(
    refused(magic("triangle", [null, 80, null, 105, null, 95], { rule: "neighbours" }), lineSum),
    ["rule: a figure of the rule neighbours has no line sums, and line-sum asks them"],
  );
  const wide = magic("triangle", empty(12), { perSide: 5, pool: from(1, 12) });
  assert.deepEqual(refused(wide, lineSum), [
    "slots: line-sum tries every way to fill the figure, at most 9 open places, and there are 12",
  ]);
  const star = magic("star", empty(12), { points: 6, pool: from(1, 12) });
  assert.deepEqual(refused(star, most), [
    "slots: largest-sum tries every way to fill the figure, at most 9 open places, and there are 12",
  ]);
  assert.deepEqual(refused(triangle, { ask: "largest-sum", which: "best" }), [
    "question.which: must be one of most, least",
  ]);
  assert.deepEqual(refused(undefined, lineSum), [
    "scene: line-sum reads a scene of magic, the figure, and the task has none",
  ]);
});

test("line-sum and largest-sum find what dealing the cards in every order finds", () => {
  const random = randomFrom(3);
  const figures: [string, object, number][] = [
    ["triangle", {}, 6],
    ["triangle", { centre: true }, 7],
    ["wheel", {}, 7],
    ["cross", {}, 5],
    ["wheel", { lines: 2 }, 5],
    ["square", {}, 8],
    ["grid", { rows: 2, columns: 3 }, 6],
  ];
  const deal = (cards: number[]): number[][] =>
    cards.length === 0
      ? [[]]
      : cards.flatMap((c, i) => deal(cards.filter((_, j) => j !== i)).map((rest) => [c, ...rest]));
  const deals = new Map([3, 4, 5, 6].map((n) => [n, deal(from(0, n - 1))]));
  const seen = { one: 0, several: 0, none: 0 };
  for (let round = 0; round < 250; round++) {
    const [shape, more, count] = figures[random(figures.length)]!;
    const open = Math.max(3, Math.min(6, count - random(3)));
    const places = from(0, count - 1);
    while (places.length > open) places.splice(random(places.length), 1);
    const slots = from(0, count - 1).map((i) => (places.includes(i) ? null : random(5)));
    const pool = places.map(() => random(5));
    const scene = { ...magic(shape, slots, more), pool };
    const lines = magicLines(scene as unknown as MagicScene);
    if (lines.some((line) => line.every((i) => slots[i] !== null))) continue;
    const want = new Set<number>();
    for (const order of deals.get(open)!) {
      const values = [...slots] as number[];
      places.forEach((i, j) => {
        values[i] = pool[order[j]!]!;
      });
      const totals = lines.map((line) => line.reduce((sum, i) => sum + values[i]!, 0));
      if (totals.every((t) => t === totals[0])) want.add(totals[0]!);
    }
    const sums = [...want].sort((a, b) => a - b);
    const proof = prove("magic", scene, lineSum);
    const got = proof.proved ? [proof.answer] : proof.candidates;
    assert.deepEqual(got, numbers(...sums), JSON.stringify(scene));
    if (sums.length > 0) {
      assert.deepEqual(answer(scene, most), { number: sums.at(-1) });
      assert.deepEqual(answer(scene, least), { number: sums[0] });
    } else assert.deepEqual(candidates(scene, most), []);
    seen[sums.length === 0 ? "none" : sums.length === 1 ? "one" : "several"]++;
  }
  assert.ok(seen.one > 20 && seen.several > 5 && seen.none > 20, JSON.stringify(seen));
});

test("slot in a magic square of three finds what every square of its form holds", () => {
  // Every magic square of three is m + a, m - a - b, m + b over m - a + b, m, m + a - b, and so on.
  const random = randomFrom(9);
  const form = (m: number, a: number, b: number) => [
    ...[m + a, m - a - b, m + b],
    ...[m - a + b, m, m + a - b],
    ...[m - b, m + a + b, m - a],
  ];
  const squares: number[][] = [];
  for (let m = 0; m <= 45; m++)
    for (let a = -m; a <= m; a++)
      for (let b = -m; b <= m; b++) {
        const one = form(m, a, b);
        if (one.every((v) => v >= 0)) squares.push(one);
      }
  const seen = { proved: 0, open: 0, none: 0 };
  for (let round = 0; round < 150; round++) {
    const full = [...squares[random(4000)]!];
    if (random(4) === 0) full[random(9)]! += 1;
    const slots: unknown[] = full.map((v) => (random(10) < 4 ? v : null));
    const place = random(9);
    slots[place] = asked;
    const shownLine = magicLines(square(slots) as unknown as MagicScene).some((line) =>
      line.every((i) => typeof slots[i] === "number"),
    );
    if (shownLine) continue;
    const want = new Set<number>();
    for (const one of squares)
      if (slots.every((s, i) => typeof s !== "number" || s === one[i])) want.add(one[place]!);
    const all = [...want].sort((a, b) => a - b);
    const proof = prove("magic", square(slots), slot);
    const at = JSON.stringify(slots);
    if (proof.proved) {
      assert.deepEqual([proof.answer], numbers(...all), at);
      seen.proved++;
    } else if (all.length === 0) {
      assert.deepEqual(proof.candidates, [], at);
      seen.none++;
    } else {
      assert.match(proof.why, /^the lines do not decide the place asked/, at);
      const got = proof.candidates.map((c) => (c as { number: number }).number);
      assert.deepEqual(got.slice(0, 5), all.slice(0, 5), at);
      seen.open++;
    }
  }
  assert.ok(seen.proved > 20 && seen.open > 20 && seen.none > 3, JSON.stringify(seen));
});

test("a system is reduced in whole numbers, and its search counts its steps", () => {
  // Unknown 0 is x + y, and x - y is 1: neither is decided until x is.
  const two = [
    { terms: [-1, 1, 1], rest: 0 },
    { terms: [0, 1, -1], rest: 1 },
  ];
  const system = reduce(two, 3)!;
  assert.equal(decided(system, 0), undefined);
  assert.equal(decided(system, 2), undefined);
  assert.deepEqual(fill(system, { left: 100 }, 5), [1, 1, 0]);
  const known = reduce([...two, { terms: [1, 0, 0], rest: 4 }], 3)!;
  assert.equal(decided(known, 1), 2.5);
  assert.equal(fill(known, { left: 100 }, 5), undefined);
  assert.equal(reduce([...two, { terms: [-1, 0, 2], rest: 7 }], 3), undefined);
  // A place that is 0 is 0, not -0, whatever signs the reduction meets.
  assert.ok(Object.is(decided(reduce([{ terms: [0, -2], rest: 0 }], 2)!, 1), 0));
  const steps = { left: 0 };
  assert.equal(fill(system, steps, 5), undefined);
  assert.ok(steps.left < 0);
});
