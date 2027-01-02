import assert from "node:assert/strict";
import { test } from "node:test";
import { check, describe, SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { turns } from "./uses.ts";

const asked = { ask: true };
const slot = { ask: "slot" };
const lineSum = { ask: "line-sum" };
const most = { ask: "largest-sum", which: "most" };
const least = { ask: "largest-sum", which: "least" };
const together = { ask: "asked-sum" };
const figure = (shape: string, slots: unknown[], more: object = {}) => ({
  kind: "magic",
  shape,
  slots,
  ...more,
});
const by = (shape: string, slots: unknown[], more: object = {}) =>
  figure(shape, slots, { rule: "product", ...more });
const none = (count: number) => Array<unknown>(count).fill(null);
const answer = (scene: unknown, question: object, givens?: unknown) => {
  const proof = prove("magic", scene, question, givens);
  return proof.proved ? proof.answer : proof.why;
};
const refused = (scene: unknown, question: object, givens?: unknown) => {
  try {
    prove("magic", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const numbers = (...ns: number[]) => ns.map((number) => ({ number }));

const cross = by("cross", [null, null, asked, null, null], { pool: [2, 3, 4, 6, 12] });
const triangle = by("triangle", none(6), { pool: [1, 2, 3, 4, 6, 12] });

test("a figure of products finds a place, the product of the lines, the largest and the smallest", () => {
  assert.deepEqual(prove("magic", cross, slot, { sum: 72 }), {
    proved: true,
    answer: { number: 3 },
    reads: ["slots[0]", "slots[1]", "slots[2]", "slots[3]", "slots[4]", "pool"],
  });
  assert.deepEqual(answer(triangle, most), { number: 72 });
  assert.deepEqual(answer(triangle, least), { number: 24 });
  const task = {
    solver: "magic",
    scene: cross,
    question: slot,
    givens: { sum: 72 },
    options: numbers(2, 3, 4, 6, 12),
    key: 1,
  };
  for (const turn of turns(task)) assert.deepEqual(checkTask(turn), []);
  // With the middle shown the ends of both lines make 24, so each line makes 72.
  const shown = by("cross", [null, null, 3, null, null], { pool: [2, 4, 6, 12] });
  assert.deepEqual(answer(shown, lineSum), { number: 72 });
  const many = prove("magic", triangle, lineSum);
  assert.deepEqual(!many.proved && many.candidates.slice(0, 1), numbers(24));
  assert.match(answer(triangle, lineSum) as string, /^the lines can all multiply to each of: 24, /);
});

test("with no cards a product told, a tag or a full line gives the places, any whole number from 1", () => {
  const square = by("grid", [null, null, 12, 36, 6, asked, null, null, null], { diagonals: true });
  assert.deepEqual(answer(square, slot, { sum: 216 }), { number: 1 });
  assert.deepEqual(
    answer(by("grid", [2, 36, 3, 9, 6, 4, 12, asked, null], { diagonals: true }), slot),
    { number: 1 },
  );
  const tags = by("cross", [5, 2, asked, 7, null], { sums: [42, 60] });
  assert.deepEqual(answer(tags, slot), { number: 3 });
  assert.equal(
    answer(by("cross", [5, 4, asked, 7, null], { sums: [42, 60] }), slot),
    "no way to fill the open places makes every line multiply to its product",
  );
  // One place alone takes no number past 10 000, and the figure then has no filling.
  assert.equal(
    answer(by("cross", [1, 1, 1, asked, 5], { sums: [1_000_000, null] }), slot, { sum: 5 }),
    "no way to fill the open places makes every line multiply to its product",
  );
  const two = prove("magic", by("cross", [null, null, asked, null, 3]), slot, { sum: 6 });
  assert.deepEqual(!two.proved && two.candidates, numbers(1, 2));
  const tied = by("cross", ["a", "a", asked, "a", 4], { sums: [12, 24] });
  assert.deepEqual(answer(tied, slot), { number: 3 });
});

test("cards that can pass the largest product prove nothing, and cards past reckoning are refused", () => {
  const pool = [100, 200, 300, 400, 600, 1200];
  assert.equal(
    answer(by("triangle", none(6), { pool }), most),
    "the cards can make every line multiply to more than 1000000",
  );
  // The least product is told by the layings that keep to the limit, whatever the others make.
  const powers = by("triangle", none(9), { perSide: 4, pool: [1, 2, 4, 8, 16, 64, 128, 256, 512] });
  const past = "the cards can make every line multiply to more than 1000000";
  assert.deepEqual(answer(powers, least), { number: 32_768 });
  assert.equal(answer(powers, most), past);
  assert.equal(answer(powers, lineSum), past);
  assert.equal(answer(by("triangle", none(6), { pool }), least), past);
  const over = by("cross", [null, null, asked, null, null], { pool: [200, 300, 400, 600, 1200] });
  assert.equal(answer(over, slot), "the cards can make every line multiply to more than 1000000");
  const large = by("star", [asked, ...none(9)], {
    points: 5,
    pool: [10000, 10000, 10000, 9999, 9998, 1, 1, 1, 1, 1],
  });
  assert.deepEqual(refused(large, slot, { sum: 9 }), [
    "pool: the largest cards on one line multiply past what the solver reckons",
  ]);
  assert.equal(
    answer(by("cross", none(5), { pool: [2, 3, 5, 7, 11] }), most),
    "no way to fill the open places makes every line multiply to one product",
  );
});

test("a figure of products refuses what no product or card tells", () => {
  const free = by("cross", [null, 2, asked, null, null]);
  assert.deepEqual(refused(free, slot), [
    "pool: with no cards, a figure of the rule product needs a product told or a line of numbers alone",
  ]);
  assert.deepEqual(refused(by("cross", [null, 2, 3, null, null]), lineSum), [
    "pool: line-sum of a figure of the rule product needs the cards that go in the open places",
  ]);
  assert.deepEqual(refused(by("cross", none(5)), most), [
    "pool: largest-sum needs the cards that go in the open places",
  ]);
  assert.deepEqual(refused(cross, slot, { sum: 0 }), ["givens.sum: must be from 1 to 1000000"]);
  assert.deepEqual(refused(cross, slot, { sum: 1_000_001 }), [
    "givens.sum: must be from 1 to 1000000",
  ]);
  const star = by("star", none(10), { points: 5, pool: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] });
  assert.deepEqual(refused(star, lineSum), [
    "slots: line-sum tries every way to fill the figure, at most 9 open places, and there are 10",
  ]);
  assert.deepEqual(
    refused(by("cross", [asked, null, asked, null, null], { pool: [1, 2, 3, 4, 5] }), together),
    ["rule: asked-sum adds places up, and the figure has the rule product"],
  );
});

test("the kind multiplies the lines of a figure of products, and says nothing of it", () => {
  const slots = [4, 2, 3, 12, 6];
  const bare = { ...cross, rule: undefined };
  for (const lang of ["en", "ru"] as const)
    assert.equal(describe(cross, { lang }), describe(bare, { lang }));
  assert.deepEqual(check({ ...cross, facts: { values: slots } }), []);
  assert.deepEqual(check(by("star", none(10), { points: 5 })), []);
  assert.deepEqual(check({ ...cross, facts: { values: [4, 3, 2, 12, 6] } }), [
    "facts.values: the column multiplies to 48, the row to 72; with no sums, every line has one product",
  ]);
  assert.deepEqual(check(by("cross", none(5), { sums: [70, 72], facts: { values: slots } })), [
    "sums[0]: the row multiplies to 72 by facts.values, not 70",
  ]);
  assert.deepEqual(check(by("cross", none(5), { facts: { values: [0, 1, 1, 1, 10001] } })), [
    "facts.values[0]: must be from 1 to 10000",
    "facts.values[4]: must be from 1 to 10000",
  ]);
  const large = [1, 1000, 1000, 2, 1];
  assert.deepEqual(check(by("cross", none(5), { sums: [null, 1000], facts: { values: large } })), [
    "facts.values: the row multiplies to more than 1000000",
  ]);
  assert.deepEqual(
    check(by("cross", [0, null, null, null, null], { sums: [0, 1_000_000], pool: [0, 2] })),
    [
      "slots[0]: a figure of the rule product holds numbers from 1",
      "sums[0]: a figure of the rule product holds numbers from 1",
      "pool[0]: a figure of the rule product holds numbers from 1",
    ],
  );
  assert.deepEqual(check(by("cross", large)), [
    "slots: the numbers on the row multiply to more than 1000000",
  ]);
  assert.deepEqual(check(by("cross", none(5), { sums: [1_000_001, null] })), [
    "sums[0]: must be from 0 to 1000000",
  ]);
  assert.deepEqual(
    check(by("grid", none(4), { rows: 2, columns: 2, sums: [99999, 100000, 1, 1] })),
    ["sums[1]: at most 99999 on a grid, whose columns stand close"],
  );
});

const corners = [asked, null, asked, null, asked, null];

test("asked-sum gives what the asked places make together, though each alone may differ", () => {
  const cards = figure("triangle", corners, { pool: [2, 3, 4, 5, 6, 7] });
  assert.deepEqual(prove("magic", cards, together, { sum: 13 }), {
    proved: true,
    answer: { number: 12 },
    reads: [...corners.map((_, i) => `slots[${i}]`), "pool"],
  });
  const free = prove("magic", cards, together);
  assert.deepEqual(!free.proved && free.candidates, numbers(9, 12, 15, 18));
  // From the equations alone: the row is 5 + ? + ? and the column 7 + ? + 9, so the ends make 16.
  const rows = figure("cross", [7, 5, null, asked, 9]);
  assert.deepEqual(refused(rows, together), [
    'slots: asked-sum takes 2 to 6 places {"ask": true} together; the figure has 1, which slot asks',
  ]);
  const wheel = figure("wheel", [null, asked, 3, 8, asked, 6, 5], { lines: 3 });
  // Its lines through the middle: ? and ?, 3 and 6 … 8 and 5 do not make as many.
  assert.match(answer(wheel, together) as string, /^no way to fill .* contradict each other$/);
  const good = figure("wheel", [null, asked, 3, 8, asked, 10, 5], { lines: 3 });
  assert.deepEqual(answer(good, together), { number: 13 });
  const open = prove(
    "magic",
    figure("wheel", [null, asked, null, 8, asked, asked, 5], { lines: 3 }),
    together,
  );
  assert.deepEqual(!open.proved && open.candidates.slice(0, 2), numbers(13, 14));
  assert.match(!open.proved ? open.why : "", /do not decide what the places asked make/);
  const told = figure("triangle", corners, { sums: [10, null, 12] });
  assert.match(answer(told, together, { sum: 11 }) as string, /for the places asked together$/);
});

test("asked-sum refuses a rule, a tag asked and more places than six", () => {
  const ring = figure("square", [asked, null, asked, 9, null, 7, null, 8], { rule: "neighbours" });
  assert.deepEqual(refused(ring, together), [
    "rule: asked-sum adds places up, and the figure has the rule neighbours",
  ]);
  const seven = figure("grid", [...Array(7).fill(asked), null, null]);
  assert.deepEqual(refused(seven, together, { sum: 9 }), [
    'slots: asked-sum takes 2 to 6 places {"ask": true} together; the figure has 7',
  ]);
  const tag = figure("cross", [asked, asked, null, null, null], { sums: [asked, 9] });
  assert.deepEqual(refused(tag, together), [
    "sums[0]: asks the sum of a line, and asked-sum asks a place",
  ]);
  // The three places of a side make what the statement says they make; two of them do not.
  const pool = [1, 2, 3, 4, 5, 6];
  const side = figure("triangle", [asked, asked, asked, null, null, null], { pool });
  const told =
    "slots: the places asked are one whole line, whose sum 9 is told, so nothing is left to find";
  assert.deepEqual(refused(side, together, { sum: 9 }), [told]);
  assert.deepEqual(refused({ ...side, sums: [9, 9, 9] }, together), [told]);
  const free = prove("magic", side, together);
  assert.deepEqual(!free.proved && free.candidates, numbers(9, 10, 11, 12));
});

/** orders lists every order of the cards. */
const orders = (cards: number[]): number[][] =>
  cards.length === 0
    ? [[]]
    : cards.flatMap((card, i) => orders(cards.filter((_, j) => j !== i)).map((r) => [card, ...r]));

test("products and places asked together agree with every way to lay the cards", () => {
  const lines: Record<string, number[][]> = {
    triangle: [
      [0, 1, 2],
      [2, 3, 4],
      [4, 5, 0],
    ],
    cross: [
      [1, 2, 3],
      [0, 2, 4],
    ],
  };
  let seed = 5;
  const random = (below: number) => {
    seed = (seed * 48271) % 2147483647;
    return seed % below;
  };
  const cardsOf = [1, 2, 3, 4, 6, 8, 9, 12];
  let proved = 0;
  for (let round = 0; round < 160; round++) {
    const shape = random(2) ? "triangle" : "cross";
    const count = shape === "triangle" ? 6 : 5;
    const pool = Array.from({ length: count }, () => cardsOf[random(8)]!);
    const product = random(2) === 0;
    const make = (values: number[]) => values.reduce((a, b) => (product ? a * b : a + b));
    const totals = orders(pool).flatMap((values) => {
      const all = lines[shape]!.map((line) => make(line.map((i) => values[i]!)));
      return all.every((t) => t === all[0]) ? [{ values, total: all[0]! }] : [];
    });
    const unique = (list: number[]) => [...new Set(list)].sort((a, b) => a - b);
    const sums = unique(totals.map((t) => t.total));
    const slots = none(count);
    const more = product ? { rule: "product", pool } : { pool };
    const scene = figure(shape, slots, more);
    const agree = (question: object, want: number[], on: unknown = scene, givens?: object) => {
      const proof = prove("magic", on, question, givens);
      if (proof.proved) proved++;
      const got = proof.proved ? [proof.answer] : proof.candidates;
      assert.deepEqual(got, numbers(...want), JSON.stringify([question, on, givens]));
    };
    agree(lineSum, sums.slice(0, 10));
    agree(most, sums.slice(-1));
    agree(least, sums.slice(0, 1));
    const place = random(count);
    slots[place] = asked;
    agree(slot, unique(totals.map((t) => t.values[place]!)));
    const sum = sums[0];
    if (sum === undefined) continue;
    const with_ = totals.filter((t) => t.total === sum);
    agree(slot, unique(with_.map((t) => t.values[place]!)), scene, { sum });
    if (product) continue;
    const other = (place + 1 + random(count - 1)) % count;
    slots[other] = asked;
    agree(together, unique(with_.map((t) => t.values[place]! + t.values[other]!)), scene, { sum });
  }
  assert.ok(proved > 100, `${proved}`);
});
