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
const pie = gallery[5]; // A pie 45, B cake 28, C two biscuits 16; hand: a note of 50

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
    "question: must give one of price, good or buy, the price to pay",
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

const hand = gallery[7]; // 10 × 2, 5 and a coin with "?"
const banks = gallery[12]; // Ann: 5, 1 × 2 = 7; Ben: 2 × 4 = 8

test("difference: how much more money one group holds than the other", () => {
  assert.deepEqual(ask(banks, { ask: "difference", a: "Ben", b: "Ann" }), {
    proved: true,
    answer: { number: 1 },
    reads: ["groups[1].items[0]", "groups[0].items[0]", "groups[0].items[1]"],
  });
  assert.deepEqual(answer(piggies, { ask: "difference", a: 0, b: 1 }), { number: 1 });
  assert.deepEqual(refused(banks, { ask: "difference", a: "Ann", b: 0 }), [
    "question.b: is the same group as question.a",
  ]);
  assert.deepEqual(refused(banks, { ask: "difference", a: "Ann", b: "Zoe" }), [
    "question.b: none of groups is labelled Zoe",
  ]);
  const hidden = {
    kind: "coins",
    groups: [...(hand as { groups: unknown[] }).groups, { items: [{ coin: 5 }] }],
  };
  assert.deepEqual(refused(hidden, { ask: "difference", a: 0, b: 1 }), [
    "groups[0].items[2]: shows ? for its value, which difference has to read",
  ]);
});

test("missing-coin: the value shown with ? from what all the money is worth", () => {
  assert.deepEqual(ask(hand, { ask: "missing-coin", total: 30 }), {
    proved: true,
    answer: { number: 5 },
    reads: ["groups[0].items[0]", "groups[0].items[1]", "groups[0].items[2]"],
  });
  const kite = {
    kind: "coins",
    goods: [{ thing: "toy.kite", price: "9" }],
    groups: [{ holder: "hand", items: [{ coin: 5 }, { coin: "?", count: 2 }] }],
  };
  assert.deepEqual(ask(kite, { ask: "missing-coin", good: 0 }), {
    proved: true,
    answer: { number: 2 },
    reads: ["groups[0].items[0]", "groups[0].items[1]", "goods[0]"],
  });
  const odd = ask(kite, { ask: "missing-coin", total: 10 });
  assert.equal(odd.proved, false);
  assert.match(
    !odd.proved ? odd.why : "",
    /the rest of 10, 5, is no whole worth from 1 for each of 2/,
  );
  assert.match(String(answer(hand, { ask: "missing-coin", total: 25 })), /0, is no whole worth/);
  const two = {
    kind: "coins",
    groups: [
      { label: "A", items: [{ coin: "?" }, { coin: 2 }] },
      { label: "B", items: [{ coin: 5 }, { note: "?" }] },
    ],
  };
  assert.deepEqual(answer(two, { ask: "missing-coin", total: 7, in: "A" }), { number: 5 });
  assert.deepEqual(refused(two, { ask: "missing-coin", total: 30 }), [
    "question.ask: missing-coin finds one value shown with ?, and groups[0].items[0] and groups[1].items[1] show ? each",
  ]);
  assert.deepEqual(refused(purse, { ask: "missing-coin", total: 30 }), [
    "question.ask: missing-coin finds the value shown with ?, and the money shows none",
  ]);
  assert.deepEqual(refused(hand, { ask: "missing-coin", total: 0, price: 3 }), [
    "question.price: not a member of a question missing-coin",
    "question.total: must be from 1 to 100000",
  ]);
  assert.deepEqual(refused(hand, { ask: "missing-coin" }), [
    "question: must give one of total, good or buy, what the money is worth",
  ]);
});

test("the examples of the topic coins prove their keys", () => {
  const numbers = (...ns: number[]) => ns.map((number) => ({ number }));
  const purses = ["A", "B", "C", "D", "They all hold the same"].map((text) => ({ text }));
  const tasks = {
    "coins 1": {
      scene: {
        kind: "coins",
        groups: [{ holder: "purse", items: [{ coin: 5, count: 2 }, { coin: 2 }, { coin: 1 }] }],
      },
      question: { ask: "total" },
      options: numbers(4, 8, 11, 12, 13),
      key: 4,
    },
    "coins 2": {
      scene: {
        kind: "coins",
        goods: [{ thing: "toy.kite", price: "7" }],
        groups: [{ holder: "hand", items: [{ coin: 10 }] }],
      },
      question: { ask: "change", good: 0 },
      options: numbers(3, 4, 7, 10, 17),
      key: 0,
    },
    "coins 3": {
      scene: {
        kind: "coins",
        groups: [
          { holder: "purse", label: "A", items: [{ coin: 1, count: 6 }] },
          { holder: "purse", label: "B", items: [{ coin: 5, count: 2 }, { coin: 2 }] },
          { holder: "purse", label: "C", items: [{ coin: 2, count: 4 }] },
          { holder: "purse", label: "D", items: [{ coin: 10 }] },
        ],
      },
      question: { ask: "which-holder-most" },
      options: purses,
      key: 1,
    },
    "coins 4": {
      scene: {
        kind: "coins",
        goods: [{ thing: "thing.book", price: "8" }],
        groups: [
          { holder: "hand", items: [{ coin: 5 }, { coin: 2, count: 3 }, { coin: 1, count: 2 }] },
        ],
      },
      question: { ask: "fewest-coins", good: 0 },
      options: numbers(2, 3, 4, 5, 8),
      key: 1,
    },
    "coins 5": {
      scene: {
        kind: "coins",
        goods: [{ thing: "thing.book", price: "9" }],
        groups: [{ items: [{ coin: 1 }, { coin: 2 }, { coin: 5 }] }],
      },
      question: { ask: "fewest-coins", good: 0, any: true },
      options: numbers(2, 3, 4, 5, 9),
      key: 1,
    },
  };
  for (const [name, task] of Object.entries(tasks))
    for (const turned of turns({ solver: "coins", ...task }))
      assert.deepEqual(checkTask(turned), [], name);
});

test("the gallery's tasks of the second round of coins prove their keys", () => {
  const numbers = (...ns: number[]) => ns.map((number) => ({ number }));
  const tasks = [
    {
      scene: banks,
      question: { ask: "difference", a: "Ben", b: "Ann" },
      options: numbers(1, 2, 3, 15, 0),
      key: 0,
    },
    {
      scene: hand,
      question: { ask: "missing-coin", total: 30 },
      options: numbers(1, 2, 5, 10, 25),
      key: 2,
    },
  ];
  for (const task of tasks)
    for (const turned of turns({ solver: "coins", ...task }))
      assert.deepEqual(checkTask(turned), [], JSON.stringify(task.question));
});

const numbers = (...ns: number[]) => ns.map((number) => ({ number }));
const tags = (...prices: (number | string)[]) => ({
  kind: "coins",
  goods: prices.map((price, i) => ({
    thing: ["toy.kite", "thing.book", "toy.teddy", "toy.baseball"][i]!,
    price: String(price),
    label: "ABCD"[i]!,
  })),
});
const money = (...items: [number | "?", number][]) => ({
  groups: [{ holder: "purse", items: items.map(([coin, count]) => ({ coin, count })) }],
});
const offers = (scene: unknown, question: unknown, ...prices: number[]) =>
  prove("coins", scene, question, undefined, { options: numbers(...prices) });
const refusedOffers = (scene: unknown, question: unknown, options: object[]) => {
  try {
    prove("coins", scene, question, undefined, { options });
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};

test("buy: the things bought are the price of change, fewest-coins, missing-coin and cost", () => {
  const two = { ...tags(145, 38), ...money([200, 1], [50, 1]) };
  const both = [
    { good: 0, count: 1 },
    { good: 1, count: 1 },
  ];
  assert.deepEqual(ask(two, { ask: "change", buy: both }), {
    proved: true,
    answer: { number: 67 },
    reads: ["groups[0].items[0]", "groups[0].items[1]", "goods[0]", "goods[1]"],
  });
  assert.deepEqual(ask(tags(145, 38), { ask: "change", buy: both, paid: 200 }), {
    proved: true,
    answer: { number: 17 },
    reads: ["goods[0]", "goods[1]"],
  });
  const some = [
    { good: "A", count: 3 },
    { good: "B", count: 1 },
  ];
  assert.deepEqual(ask(tags(40, 25), { ask: "cost", buy: some }), {
    proved: true,
    answer: { number: 145 },
    reads: ["goods[0]", "goods[1]"],
  });
  const purse = { ...tags(40, 25), ...money([50, 2], [20, 2], [5, 3]) };
  // 145 = 50 + 50 + 20 + 20 + 5
  assert.deepEqual(answer(purse, { ask: "fewest-coins", buy: some }), { number: 5 });
  const hidden = { ...tags(40, 25), ...money([50, 1], ["?", 5]) };
  assert.deepEqual(answer(hidden, { ask: "missing-coin", buy: some }), { number: 19 });
  assert.deepEqual(answer(tags(1000), { ask: "cost", buy: [{ good: 0, count: 1 }] }), {
    number: 1000,
  });
});

test("buy: a good twice, a pack, a tag of no number, too much and a wrong member are refused", () => {
  const cost = (...buy: unknown[]) => ({ ask: "cost", buy });
  const good = (at: number | string, count = 1) => ({ good: at, count });
  assert.deepEqual(refused(tags(4, 5), { ask: "cost" }), ["question.buy: must be a list"]);
  assert.deepEqual(refused(tags(4, 5), cost()), ["question.buy: must hold at least 1"]);
  assert.deepEqual(refused(tags(1, 2, 3, 4), cost(good(0), good(1), good(2), good(3))), [
    "question.buy: must hold at most 3",
  ]);
  assert.deepEqual(refused(tags(4, 5), cost(good(0), good("A"))), [
    "question.buy[1].good: is the same good as question.buy[0]",
  ]);
  assert.deepEqual(refused(tags(4, 5), cost(0, { good: 7, count: 0, price: 2 }, good("Z", 10))), [
    'question.buy[0]: must be a good and a count, as {"good": 0, "count": 1}',
    "question.buy[1].price: not a member of a thing bought",
    "question.buy[1].count: must be from 1 to 9",
    "question.buy[1].good: there is no goods[7]",
    "question.buy[2].count: must be from 1 to 9",
    "question.buy[2].good: none of goods is labelled Z",
  ]);
  assert.deepEqual(refused(tags("?", 5), cost(good(0), good(1))), [
    "question.buy[0].good: goods[0] has the price ?, not a whole number from 1 to 100000",
  ]);
  assert.deepEqual(refused(tags(5000, 1), cost(good(0, 2), good(1))), [
    "question.buy: costs 10001, more than 10000",
  ]);
  const pack = { kind: "coins", goods: [{ thing: "toy.baseball", count: 3, price: "12" }] };
  assert.deepEqual(refused(pack, cost(good(0))), [
    "question.buy[0].good: goods[0] is a pack of 3 with one price for all",
  ]);
  assert.deepEqual(refused({ ...tags(4), ...money([5, 1]) }, cost(good(0))), [
    "groups: cost reads the prices alone, and the scene shows money",
  ]);
  const paid = { ...tags(4), ...money([5, 1]) };
  assert.deepEqual(refused(paid, { ask: "change", good: 0, buy: [good(0)] }), [
    "question: must give one of price, good or buy, the price to pay",
  ]);
  assert.deepEqual(refused(paid, { ask: "can-pay", good: 0, buy: [good(0)] }), [
    "question.buy: not a member of a question can-pay",
  ]);
});

test("impossible-price: the one price offered that the money does not pay exactly", () => {
  const two = { kind: "coins", ...money([7, 1], [4, 1]) };
  const any = { ask: "impossible-price", any: true };
  assert.deepEqual(offers(two, any, 15, 17, 18, 22, 25), {
    proved: true,
    answer: { number: 17 },
    reads: ["groups[0].items[0]", "groups[0].items[1]"],
  });
  const purse = { kind: "coins", ...money([7, 1], [4, 2]) };
  const once = offers(purse, { ask: "impossible-price", in: 0 }, 4, 7, 8, 11, 14, 15);
  assert.deepEqual(once.proved && once.answer, { number: 14 });
  const none = offers(two, any, 15, 18, 1000);
  assert.deepEqual(!none.proved && [none.candidates, none.why], [
    [],
    "the money pays every one of 15, 18, 1000",
  ]);
  const both = offers(two, any, 10, 17, 18);
  assert.deepEqual(!both.proved && [both.candidates, both.why], [
    [],
    "the money pays none of 10, 17",
  ]);
  assert.deepEqual(refusedOffers(two, any, [{ number: 0 }, { undecided: true }, { number: 9 }]), [
    "options[0]: impossible-price offers prices, each a whole number from 1 to 10000",
    "options[1]: impossible-price offers prices, each a whole number from 1 to 10000",
  ]);
  assert.deepEqual(refused(undefined, any), [
    "scene: impossible-price reads a scene of coins, and the task has none",
  ]);
  const few = "options: impossible-price asks which of the prices offered; offer two or more";
  assert.deepEqual(refusedOffers(two, any, numbers(9, 9)), [few]);
  assert.deepEqual(refused(two, any), [few]);
  assert.deepEqual(refusedOffers({ kind: "coins", ...money(["?", 1]) }, any, numbers(9, 10)), [
    "groups[0].items[0]: shows ? for its value, which impossible-price has to read",
  ]);
});

test("impossible-price agrees with every way to pay, each coin once or as many as needed", () => {
  for (const [a, b, c] of [
    [7, 4, 30],
    [6, 9, 20],
    [12, 5, 8],
  ] as const) {
    const scene = { kind: "coins", ...money([a, 2], [b, 1], [c, 1]) };
    const once = new Set<number>();
    const any = new Set<number>();
    for (let i = 0; i <= 60; i++)
      for (let j = 0; j <= 60; j++)
        for (let k = 0; k <= 10; k++) {
          const price = i * a + j * b + k * c;
          any.add(price);
          if (i <= 2 && j <= 1 && k <= 1) once.add(price);
        }
    for (let price = 1; price <= 60; price++) {
      if (price === a) continue;
      for (const [reuse, pays] of [
        [false, once],
        [true, any],
      ] as const) {
        const proof = offers(scene, { ask: "impossible-price", any: reuse }, a, price);
        assert.equal(proof.proved, !pays.has(price), `${price} from ${a}, ${b}, ${c}`);
      }
    }
  }
});

const packs = (...ways: [number, number][]) => ({
  kind: "coins",
  goods: ways.map(([count, price]) => ({
    thing: "thing.pencil",
    price: String(price),
    ...(count > 1 ? { count } : {}),
  })),
});

test("least-cost: the least money for exactly so many things, singly and in packs", () => {
  const pencils = packs([1, 12], [3, 27], [4, 35]);
  assert.deepEqual(ask(pencils, { ask: "least-cost", things: 6 }), {
    proved: true,
    answer: { number: 54 },
    reads: ["goods[0]", "goods[1]", "goods[2]"],
  });
  assert.deepEqual(answer(packs([2, 5], [3, 7]), { ask: "least-cost", things: 20 }), {
    number: 47,
  });
  const why = (scene: unknown, things: number) => {
    const proof = ask(scene, { ask: "least-cost", things });
    return proof.proved ? proof.answer : [proof.candidates, proof.why];
  };
  assert.deepEqual(why(packs([2, 5], [4, 9]), 5), [[], "the packs do not make exactly 5"]);
  assert.deepEqual(why(packs([1, 9], [4, 27]), 3), [
    [],
    "4 cost 27, no more than 3, which cost 27",
  ]);
  assert.deepEqual(why(packs([1, 9], [4, 28]), 3), { number: 27 });
  assert.deepEqual(why(packs([2, 9], [3, 5]), 2), [[], "3 cost 5, no more than 2, which cost 9"]);
});

test("least-cost: two things, one size twice, a tag of no number and money are refused", () => {
  const least = (things: unknown) => ({ ask: "least-cost", things });
  assert.deepEqual(refused(packs([1, 12]), least(1)), [
    "question.things: must be from 2 to 100",
    "goods: least-cost compares two or three ways to buy one thing",
  ]);
  assert.deepEqual(refused(packs([1, 2], [2, 3], [3, 4], [4, 5]), least(101)), [
    "question.things: must be from 2 to 100",
    "goods: least-cost compares two or three ways to buy one thing",
  ]);
  assert.deepEqual(refused(packs([2, 12], [2, 11]), least(4)), [
    "goods[1].count: is the same as that of goods[0]",
  ]);
  const mixed = {
    kind: "coins",
    goods: [
      { thing: "toy.kite", price: "?" },
      { thing: "toy.baseball", count: 2, price: "9" },
    ],
  };
  assert.deepEqual(refused(mixed, least(4)), [
    "question.ask: goods[0] has the price ?, not a whole number from 1 to 100000",
    "goods[1]: is baseballs, and least-cost buys one thing, kite",
  ]);
  assert.deepEqual(refused({ ...packs([1, 5], [2, 9]), ...money([5, 1]) }, least(4)), [
    "groups: least-cost reads the prices alone, and the scene shows money",
  ]);
});

test("least-cost agrees with every way to buy, more things than asked too", () => {
  const shelves: [number, number][][] = [];
  for (const single of [5, 8, 12])
    for (const three of [11, 20, 27])
      for (const four of [15, 28, 35])
        shelves.push(
          [
            [1, single],
            [3, three],
            [4, four],
          ],
          [
            [2, single],
            [3, three],
          ],
        );
  for (const shelf of shelves)
    for (let things = 2; things <= 20; things++) {
      const a = shelf[0]!;
      const b = shelf[1]!;
      const c = shelf[2] ?? ([0, 0] as const);
      let exact = Number.POSITIVE_INFINITY;
      let over = Number.POSITIVE_INFINITY;
      for (let i = 0; i <= 45; i++)
        for (let j = 0; j <= 16; j++)
          for (let k = 0; k <= (shelf[2] ? 12 : 0); k++) {
            const got = i * a[0] + j * b[0] + k * c[0];
            const cost = i * a[1] + j * b[1] + k * c[1];
            if (got === things) exact = Math.min(exact, cost);
            else if (got > things) over = Math.min(over, cost);
          }
      const proof = ask(packs(...shelf), { ask: "least-cost", things });
      const told = proof.proved && "number" in proof.answer ? proof.answer.number : undefined;
      const expected = exact < over ? exact : undefined;
      assert.equal(told, expected, `${things} of ${JSON.stringify(shelf)}`);
    }
});

test("the tasks of things bought and packs prove their keys under every order of the options", () => {
  const tasks = [
    {
      scene: { ...tags(145, 38), ...money([200, 1], [50, 1]) },
      question: {
        ask: "change",
        buy: [
          { good: 0, count: 1 },
          { good: 1, count: 1 },
        ],
      },
      options: numbers(67, 105, 133, 183, 433),
      key: 0,
    },
    {
      scene: { kind: "coins", ...money([7, 1], [4, 1]) },
      question: { ask: "impossible-price", any: true },
      options: numbers(15, 17, 18, 22, 25),
      key: 1,
    },
    {
      scene: packs([1, 12], [3, 27], [4, 35]),
      question: { ask: "least-cost", things: 6 },
      options: numbers(54, 59, 62, 66, 72),
      key: 0,
    },
  ];
  for (const task of tasks)
    for (const turned of turns({ solver: "coins", ...task }))
      assert.deepEqual(checkTask(turned), [], JSON.stringify(task.question));
});
