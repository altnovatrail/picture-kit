import assert from "node:assert/strict";
import { test } from "node:test";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";

const row = (...cards: unknown[]) => ({
  kind: "line",
  style: "row",
  things: cards.map((card) => (typeof card === "number" ? { card: String(card) } : card)),
});
const proofOf = (scene: unknown, question: object, givens?: unknown) =>
  prove("pattern", scene, question, givens);
const answer = (scene: unknown, question: object, givens?: unknown) => {
  const proof = proofOf(scene, question, givens);
  return proof.proved ? proof.answer : proof.why;
};
const refused = (scene: unknown, question: object, givens?: unknown) => {
  try {
    proofOf(scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const signed = (signs: string, more: object = {}) => ({ ask: "signed-sum", signs, ...more });
const sum = { ask: "row-sum" };
const E = { empty: true };

test("signed-sum adds and takes away by turns, up to a place or to the last number written", () => {
  const down = row(60, 57, 54, 51, 48, 45);
  assert.deepEqual(proofOf(down, signed("+-"), { until: 3 }), {
    proved: true,
    answer: { number: 30 },
    reads: [0, 1, 2, 3, 4, 5].map((i) => `things[${i}]`),
  });
  assert.deepEqual(answer(down, signed("+-"), { upto: 20 }), { number: 30 });
  assert.deepEqual(answer(row(76, 74, 72, 70), signed("++--"), { until: 2 }), { number: 78 });
  const two = row(4, 1, 8, 5, 12, 9);
  assert.deepEqual(answer(two, signed("+-", { turns: 2 }), { upto: 40 }), { number: 60 });
});

test("signed-sum follows a growing row, a multiplying one and one that repeats a part", () => {
  // 1 + 2 - 4 falls below 0; 1 + 2 + 4 - 8 does too.
  const low = "the value or a number would run past 10000, or below none";
  assert.equal(answer(row(1, 2, 4, 8), signed("++-"), { upto: 6 }), low);
  assert.deepEqual(answer(row(30, 28, 25, 21), signed("+-"), { upto: 6 }), {
    number: 30 - 28 + 25 - 21 + 16 - 10,
  });
  assert.deepEqual(answer(row(5, 1, 5, 1, 5), signed("+-"), { upto: 100 }), { number: 200 });
  // Two rows in one: 100, 98, 96 is taken from 105, 110, 115.
  assert.deepEqual(
    answer(row(105, 100, 110, 98, 115, 96), signed("+-", { turns: 2 }), { upto: 8 }),
    { number: 5 + 12 + 19 + 26 },
  );
});

test("signed-sum holds every place at 0 or above, and every number and the end at 10000 or below", () => {
  const low = "the value or a number would run past 10000, or below none";
  // 3 - 5 falls below 0 at the second place, though the row comes back up at the third.
  assert.equal(answer(row(3, 5, 7), signed("+-"), { upto: 5 }), low);
  assert.deepEqual(answer(row(9, 9, 9), signed("+-"), { upto: 4 }), { number: 0 });
  assert.equal(answer(row(6, 4, 2), signed("+-"), { upto: 5 }), low);
  const long = row(9996, 9997, 9998);
  assert.equal(answer(long, signed("++-"), { upto: 5 }), low);
  assert.equal(answer(long, signed("++-"), { upto: 6 }), low);
});

test("until counts the numbers of a row, by a steady, a growing or a told step", () => {
  assert.deepEqual(answer(row(11, 18, 25, 32), sum, { until: 95 }), { number: 689 });
  assert.deepEqual(answer(row(11, 18, 25, 32), sum, { upto: 13 }), { number: 689 });
  assert.deepEqual(answer(row(1, 2, 4, 7), sum, { until: 16 }), { number: 41 });
  assert.deepEqual(answer(row(3, E), sum, { until: 24, times: 2 }), { number: 45 });
  assert.deepEqual(answer(row(10, 20, 30, E, E), sum, { until: 40 }), { number: 100 });
  assert.deepEqual(answer(row(10, 20, 30), sum, { until: 50, from: 3 }), { number: 120 });
  assert.deepEqual(answer(row(9, 6, 3), sum, { until: 0 }), { number: 18 });
});

test("until is refused where the row does not meet it once, or something else tells the end", () => {
  const steady = row(11, 18, 25, 32);
  assert.deepEqual(refused(steady, sum, { until: 96 }), [
    "givens.until: the row does not come to 96 by place 1000",
  ]);
  assert.deepEqual(refused(steady, sum, { until: 32 }), [
    "givens.until: the row shows every number from place 1 to place 4, so the picture answers",
  ]);
  assert.deepEqual(refused(steady, sum, { until: 95, from: 13 }), [
    "givens.from: must be below place 13, where the row holds 95",
  ]);
  assert.deepEqual(refused(steady, sum, { until: 95, upto: 13 }), [
    "givens.until: givens.upto tells the last place; leave one of the two out",
  ]);
  assert.deepEqual(refused(row(3, 97, 6, 94, 9, 91), { ...sum, turns: 2 }, { until: 48 }), [
    "givens.until: with turns the statement tells the last place, givens.upto",
  ]);
  assert.deepEqual(refused(row(5, 1, 5, 1, 5), sum, { until: 1 }), [
    "givens.until: the row shows no step, which counts its numbers; give upto",
  ]);
  // 10, 7, 5, 4 goes on by a step of 0: the row holds 4 twice.
  assert.deepEqual(refused(row(10, 7, 5, 4), sum, { until: 4 }), [
    "givens.until: the row holds 4 at places 4 and 5",
  ]);
  assert.deepEqual(refused(steady, sum, {}), ["givens.upto: must be a whole number"]);
  assert.deepEqual(refused(steady, sum, { upto: 9, from: 9 }), [
    "givens.from: must be below givens.upto",
  ]);
});

test("signed-sum refuses signs it cannot read and a row that shows its value", () => {
  const steady = row(60, 57, 54, 51);
  const signs =
    'question.signs: must be 2 to 4 of "+" and "-", the first "+", with one "-" at least, as "+-"';
  for (const wrong of ["-+", "++", "+", "+-+-+", "+−", 3, undefined])
    assert.deepEqual(refused(steady, { ask: "signed-sum", signs: wrong }, { upto: 9 }), [signs]);
  assert.deepEqual(refused(steady, signed("+-"), { upto: 4 }), [
    "givens.upto: the row shows every number from place 1 to place 4, so the picture answers",
  ]);
  assert.deepEqual(refused(steady, signed("+-"), { upto: 2, from: 1 }), [
    "givens.from: not a member of the givens of signed-sum",
    "givens.upto: must be from 3 to 1000",
  ]);
  assert.deepEqual(refused(row(60, 57, 54, E), signed("+-"), { upto: 9 }), [
    "things[3]: signed-sum reads a whole row; leave out the empty places",
  ]);
  assert.deepEqual(refused(row(60, 57, 54, { ask: true }), signed("+-"), { upto: 9 }), [
    'things[3]: signed-sum asks of no one place; leave out the "?"',
  ]);
  assert.deepEqual(refused(undefined, signed("+-"), { until: 3 }), [
    "scene: signed-sum reads a row: a line of style row, a necklace or tiles, and the task has none",
  ]);
  assert.equal(
    answer(row(1, 5, 2), signed("+-"), { upto: 9 }),
    "the row shows no part that repeats, nor a step, that tells every number",
  );
});

test("signed-sum agrees with the row written out", () => {
  let proved = 0;
  for (const signs of ["+-", "++-", "+--", "++--", "+-+", "+++-"])
    for (const [first, step, grow] of [
      [90, -3, 0],
      [400, -7, 0],
      [5, 4, 0],
      [300, -2, -1],
      [7, 1, 2],
    ] as const)
      for (let upto = 5; upto <= 18; upto++) {
        const all: number[] = [];
        for (let k = 0, at = first as number, by = step as number; k < upto; k++) {
          all.push(at);
          at += by;
          by += grow;
        }
        let value = 0;
        let falls = all.some((v) => v < 0);
        all.forEach((v, k) => {
          value += signs[k % signs.length] === "+" ? v : -v;
          if (value < 0) falls = true;
        });
        const proof = proofOf(row(...all.slice(0, 4)), signed(signs), { upto });
        if (proof.proved) proved++;
        assert.deepEqual(proof.proved ? proof.answer : falls, falls || { number: value });
      }
  assert.ok(proved > 200, `${proved}`);
});

const long = { ask: "long-value" };
const worth = (terms: unknown, signs?: unknown) =>
  answer(undefined, long, signs === undefined ? { terms } : { terms, signs });

test("long-value works out a sum of products as it is written", () => {
  assert.deepEqual(worth([[37, 64], [37, 37], [37]], ["+", "+", "-"]), { number: 3700 });
  assert.deepEqual(worth([[25, 39, 4]]), { number: 3900 });
  assert.deepEqual(worth([[198], [297], [396]]), { number: 891 });
  assert.deepEqual(worth([[5], [5]], ["+", "-"]), { number: 0 });
  assert.deepEqual(worth([[1000, 1000]]), { number: 1_000_000 });
  assert.equal(worth([[1000, 1000], [1]]), "the value is above 1000000");
  assert.deepEqual(worth([[1000, 1000], [1], [1]], ["+", "+", "-"]), { number: 1_000_000 });
  assert.equal(worth([[1], [10000, 10000]]), "term 2 is above 1000000");
  assert.equal(worth([[3], [4], [9]], ["+", "-", "+"]), "the value falls below 0 at term 2");
  assert.deepEqual(
    checkTask({
      solver: "pattern",
      question: long,
      givens: { terms: [[25, 39, 4]] },
      options: [390, 3900, 39000].map((number) => ({ number })),
      key: 1,
    }),
    [],
  );
});

test("long-value refuses a scene, one number alone and signs that do not fit the terms", () => {
  assert.deepEqual(refused(row(1, 2, 3), long, { terms: [[2, 3]] }), [
    "scene: long-value reads no scene; the statement writes the sum",
  ]);
  assert.deepEqual(refused(undefined, long), ["givens.terms: must be a list"]);
  assert.deepEqual(refused(undefined, long, { terms: [[7]], signs: ["-"] }), [
    "givens.terms: one number alone is no sum and no product",
    'givens.signs[0]: the first term is added, "+"',
  ]);
  assert.deepEqual(refused(undefined, long, { terms: [[0, 2], [], 5], signs: ["+", "x"] }), [
    "givens.terms[0][0]: must be from 1 to 10000",
    "givens.terms[1]: must hold at least 1",
    "givens.terms[2]: must be a list",
    "givens.signs: must hold at least 3",
    'givens.signs[1]: must be "+" or "-"',
  ]);
});
