import assert from "node:assert/strict";
import { test } from "node:test";
import { SceneError } from "../src/render.ts";
import { coinsSolver } from "../src/solve/coins.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("coins");
const ask = (scene: unknown, question: unknown) => prove("coins", scene, question);
const refused = (scene: unknown, question: unknown) => {
  try {
    prove("coins", scene, question);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const answer = (scene: unknown, question: unknown) => {
  const proof = ask(scene, question);
  return proof.proved ? proof.answer : proof.why;
};

const purse = gallery[0]; // 5, 2 × 2, 1 × 3 = 12
const shop = gallery[1]; // ball 6, teddy 9, kite 12, yo-yo 4; hand: 5, 2, 1
const piggies = gallery[2]; // Tim: 10 × 4, 2 × 3 = 46; Kate: 20 × 2, 5, 1 × 2 = 47
const values = gallery[3]; // robot 37; one coin of each of 1, 2, 5, 10, 20
const pie = gallery[5]; // A pie 45, B cake 28, C two cookies 16; hand: a note of 50

test("total adds the coins and notes of a group or of all, and reads each item", () => {
  assert.deepEqual(ask(purse, { ask: "total" }), {
    proved: true,
    answer: { number: 12 },
    reads: ["groups[0].items[0]", "groups[0].items[1]", "groups[0].items[2]"],
  });
  assert.deepEqual(answer(piggies, { ask: "total", in: "Kate" }), { number: 47 });
  assert.deepEqual(answer(piggies, { ask: "total", in: 0 }), { number: 46 });
  assert.deepEqual(answer(piggies, { ask: "total" }), { number: 93 });
  assert.deepEqual(answer(gallery[10], { ask: "total" }), { number: 235 });
});

test("can-pay: enough money, or the price exactly from some of the pieces", () => {
  assert.deepEqual(answer(shop, { ask: "can-pay", good: 0 }), { truth: true });
  assert.deepEqual(answer(shop, { ask: "can-pay", good: 2 }), { truth: false });
  assert.deepEqual(answer(shop, { ask: "can-pay", price: 4, exact: true }), { truth: false });
  assert.deepEqual(answer(shop, { ask: "can-pay", price: 7, exact: true }), { truth: true });
  assert.deepEqual(answer(pie, { ask: "can-pay", good: "B", exact: true }), { truth: false });
  assert.deepEqual(answer(pie, { ask: "can-pay", good: "B" }), { truth: true });
  assert.deepEqual(ask(shop, { ask: "can-pay", good: 1 }).reads, [
    "groups[0].items[0]",
    "groups[0].items[1]",
    "groups[0].items[2]",
    "goods[1]",
  ]);
});

test("fewest-coins: from the money itself, or from its values as many times as needed", () => {
  assert.deepEqual(answer(values, { ask: "fewest-coins", good: 0, any: true }), { number: 4 });
  assert.deepEqual(answer(values, { ask: "fewest-coins", price: 40, any: true }), { number: 2 });
  assert.deepEqual(answer(values, { ask: "fewest-coins", price: 23 }), { number: 3 });
  assert.deepEqual(answer(values, { ask: "fewest-coins", price: 37 }), { number: 4 });
  assert.match(String(answer(values, { ask: "fewest-coins", price: 39 })), /make 39/);
  assert.deepEqual(answer(purse, { ask: "fewest-coins", price: 8 }), { number: 3 });
  const proof = ask(purse, { ask: "fewest-coins", price: 13 });
  assert.equal(proof.proved, false);
  assert.deepEqual(!proof.proved && proof.candidates, []);
});

test("change from a price, paid with the money or with what the question gives", () => {
  assert.deepEqual(ask(pie, { ask: "change", good: "A" }), {
    proved: true,
    answer: { number: 5 },
    reads: ["groups[0].items[0]", "goods[0]"],
  });
  assert.deepEqual(answer(pie, { ask: "change", good: "C" }), { number: 34 });
  assert.deepEqual(answer(gallery[4], { ask: "change", good: 0, paid: 20 }), { number: 8 });
  assert.deepEqual(ask(gallery[4], { ask: "change", good: 0, paid: 20 }).reads, ["goods[0]"]);
  assert.match(String(answer(pie, { ask: "change", price: 60 })), /50 is less than the price, 60/);
});

test("the group with the most or the least money is named by its label; a tie has no answer", () => {
  assert.deepEqual(answer(piggies, { ask: "which-holder-most" }), { text: "Kate" });
  assert.deepEqual(answer(piggies, { ask: "which-holder-fewest" }), { text: "Tim" });
  assert.deepEqual(answer(gallery[9], { ask: "which-holder-most" }), { text: "A" });
  assert.deepEqual(answer(gallery[9], { ask: "which-holder-fewest" }), { text: "C" });
  const tied = {
    kind: "coins",
    groups: [
      { label: "Ann", items: [{ coin: 5 }] },
      { label: "Ben", items: [{ coin: 2 }, { coin: 2 }, { coin: 1 }] },
    ],
  };
  assert.match(String(answer(tied, { ask: "which-holder-most" })), /Ann and Ben hold 5 each/);
});

test("a question that is wrong, or reads what cannot be read, is refused with its path", () => {
  assert.deepEqual(refused(shop, { ask: "can-pay" }), [
    "question: must give either price or good, the price to pay",
  ]);
  assert.deepEqual(refused(shop, { ask: "change", price: 0, good: 9, paid: 0.5, in: "Z" }), [
    "question.in: none of groups is labelled Z",
    "question: must give either price or good, the price to pay",
    "question.price: must be from 1 to 100000",
    "question.good: there is no goods[9]",
    "question.paid: must be a whole number",
  ]);
  assert.deepEqual(refused(gallery[4], { ask: "total" }), [
    "question.ask: total counts money, and the scene shows none",
  ]);
  assert.deepEqual(refused(gallery[4], { ask: "change", good: 1, paid: 20 }), [
    "question.good: goods[1] has the price ?, not a whole number from 1 to 100000",
  ]);
  assert.deepEqual(refused(shop, { ask: "can-pay", price: 3, exact: "yes", any: 1 }), [
    "question.any: not a member of a question can-pay",
    "question.exact: must be true or false",
    "question.any: must be true or false",
  ]);
  assert.deepEqual(refused(purse, { ask: "which-holder-fewest" }), [
    "question.ask: which-holder-fewest needs two groups or more",
    "question.ask: which-holder-fewest names a group by its label, and groups[0] has none",
  ]);
  assert.deepEqual(refused(gallery[7], { ask: "total" }), [
    "groups[0].items[2]: shows ? for its value, which total has to read",
  ]);
  assert.deepEqual(refused(gallery[7], { ask: "can-pay", price: 3, in: 0 }), [
    "groups[0].items[2]: shows ? for its value, which can-pay has to read",
  ]);
});

test("the facts of coins are the money whose value shows and the goods with a whole price", () => {
  assert.deepEqual(coinsSolver.facts(gallery[7] as never), [
    "groups[0].items[0]",
    "groups[0].items[1]",
  ]);
  assert.deepEqual(coinsSolver.facts(gallery[4] as never), ["goods[0]"]);
  assert.equal(coinsSolver.solve(undefined, { ask: "total" }, {}).proved, false);
  assert.deepEqual(
    checkTask({
      solver: "coins",
      scene: shop,
      question: { ask: "can-pay", good: 0 },
      options: [{ truth: true }, { truth: false }],
      key: 0,
    }),
    [
      "scene: goods[1] is a fact the solver did not read; the task does not need it",
      "scene: goods[2] is a fact the solver did not read; the task does not need it",
      "scene: goods[3] is a fact the solver did not read; the task does not need it",
    ],
  );
});

test("the gallery's tasks of coins prove their keys under every order of the options", () => {
  const numbers = (...ns: number[]) => ns.map((number) => ({ number }));
  const tasks = [
    { scene: purse, question: { ask: "total" }, options: numbers(10, 11, 12, 9, 13), key: 2 },
    {
      scene: values,
      question: { ask: "fewest-coins", good: 0, any: true },
      options: numbers(3, 4, 5, 6, 7),
      key: 1,
    },
    {
      scene: piggies,
      question: { ask: "which-holder-most" },
      options: [{ text: "Tim" }, { text: "Kate" }, { undecided: true }, { text: "both" }],
      key: 1,
    },
  ];
  for (const task of tasks)
    for (const turned of turns({ solver: "coins", ...task }))
      assert.deepEqual(checkTask(turned), [], JSON.stringify(task.question));
});
