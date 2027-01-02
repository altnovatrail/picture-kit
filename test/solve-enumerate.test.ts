import assert from "node:assert/strict";
import { test } from "node:test";
import { SceneError } from "../src/render.ts";
import { enumerateSolver } from "../src/solve/enumerate.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { examples, pictures, turns } from "./uses.ts";

const groups = examples("groups");
const maps = examples("map");
const refused = (scene: unknown, question: unknown, givens?: unknown, choices?: unknown[]) => {
  try {
    prove("enumerate", scene, question, givens, choices && pictures(choices));
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const answer = (scene: unknown, question: unknown, givens?: unknown) => {
  const proof = prove("enumerate", scene, question, givens);
  return proof.proved ? proof.answer : proof;
};
/** told answers a question with no scene, from its givens alone. */
const told = (ask: string, givens: unknown) => answer(undefined, { ask }, givens);
const numbers = (...ns: number[]) => ns.map((number) => ({ number }));
const letters = (...ls: string[]) => ls.map((letter) => ({ letter }));
const once = (holder: string, things: string[]) => ({
  holder,
  items: things.map((thing) => ({ thing, count: 1 })),
});
const dot = (id: string, at: number[]) => ({ id, at, look: "dot" });

const snacks = {
  kind: "groups",
  groups: [
    once("plate", ["fruit.apple", "fruit.pear", "fruit.banana", "fruit.peach"]),
    once("none", ["food.milk", "food.juice"]),
  ],
};
const foxMap = {
  kind: "map",
  places: [
    { id: "H", at: [0, 2], look: "place.house" },
    { id: "T", at: [3, 2], look: "nature.tree" },
    { id: "C", at: [6, 2], look: "place.castle" },
    dot("a", [1, 0]),
    dot("b", [2, 2]),
    dot("c", [1, 4]),
    dot("d", [4, 0]),
    dot("e", [5, 2]),
    dot("f", [4, 4]),
  ],
  roads: [
    ["H", "a"],
    ["a", "T"],
    ["H", "b"],
    ["b", "T"],
    ["H", "c"],
    ["c", "T"],
    ["T", "d"],
    ["d", "C"],
    ["T", "e"],
    ["e", "C"],
    ["T", "f"],
    ["f", "C"],
  ].map(([from, to]) => ({ from, to })),
};
const outfits = {
  kind: "groups",
  groups: [
    once("none", ["thing.cap", "thing.t-shirt"]),
    once("none", ["thing.cap", "thing.dress"]),
    once("none", ["thing.hat", "thing.t-shirt"]),
    once("none", ["thing.crown", "thing.t-shirt"]),
    once("none", ["thing.crown", "thing.dress"]),
  ],
};
/** way is a picture option of a way: a scene of one group, the things it takes. */
const way = (...things: string[]) => ({ kind: "groups", groups: [once("none", things)] });
const dressUp = {
  kinds: [
    ["thing.cap", "thing.hat", "thing.crown"],
    ["thing.t-shirt", "thing.dress"],
  ],
};
const dressUpWays = [
  way("thing.hat", "thing.dress"),
  way("thing.cap", "thing.dress"),
  way("thing.hat", "thing.crown"),
  way("thing.t-shirt", "thing.dress"),
  way("thing.crown", "thing.t-shirt"),
];
const shelf = {
  things: ["drum", "kite", "teddy"],
  rules: [
    { who: "kite", is: "not-at", place: "left-end" },
    { who: "teddy", is: "not-at", place: "right-end" },
  ],
};

test("the topic's examples prove their keys under every order of the options", () => {
  const withScene = [
    {
      scene: snacks,
      question: { ask: "how-many-pairs" },
      options: numbers(2, 4, 6, 8, 10),
      key: 3,
    },
    {
      scene: foxMap,
      question: { ask: "how-many-routes" },
      givens: { from: "H", via: "T", to: "C" },
      options: numbers(3, 6, 8, 9, 12),
      key: 3,
    },
    {
      scene: outfits,
      question: { ask: "which-is-missing" },
      givens: dressUp,
      ...pictures(dressUpWays),
      key: 0,
    },
    {
      question: { ask: "how-many-pairs-within" },
      givens: { count: 4, eachWay: true },
      options: numbers(3, 4, 6, 12, 16),
      key: 3,
    },
    {
      question: { ask: "how-many-orders" },
      givens: shelf,
      options: numbers(2, 3, 4, 5, 6),
      key: 1,
    },
  ];
  for (const task of withScene)
    for (const turned of turns({ solver: "enumerate", ...task }))
      assert.deepEqual(checkTask(turned), [], JSON.stringify(task.question));
});

test("pairs from two groups: each thing of one with each of the other", () => {
  assert.deepEqual(prove("enumerate", groups[33], { ask: "how-many-pairs" }), {
    proved: true,
    answer: { number: 6 },
    reads: [
      "groups[0].items[0]",
      "groups[0].items[1]",
      "groups[0].items[2]",
      "groups[1].items[0]",
      "groups[1].items[1]",
    ],
  });
  assert.deepEqual(told("how-many-pairs", { counts: [3, 3] }), { number: 9 });
  assert.deepEqual(refused(groups[10], { ask: "how-many-pairs" }), [
    "groups[0].items[0].count: each choice stands once; 5 alike are one choice",
    "groups[1].items[0].count: each choice stands once; 3 alike are one choice",
  ]);
  assert.deepEqual(refused(groups[34], { ask: "how-many-pairs" }, { counts: [2, 2] }), [
    "givens.counts: the scene draws the groups",
    "groups: how-many-pairs reads two groups",
  ]);
  const twice = {
    kind: "groups",
    groups: [once("none", ["fruit.apple", "fruit.apple"]), once("none", ["food.milk"])],
  };
  assert.deepEqual(refused(twice, { ask: "how-many-pairs" }), [
    "groups[0].items[1]: apple stands in the group twice",
  ]);
  assert.deepEqual(enumerateSolver.check({ ask: "how-many-pairs" }, { counts: [0] }, undefined), [
    "givens.counts: must hold at least 2",
    "givens.counts[0]: must be from 1 to 100",
  ]);
});

test("routes through a stop: every way along the roads, an arrow taken its way", () => {
  assert.deepEqual(answer(maps[2], { ask: "how-many-routes" }, { from: "A", via: "D", to: "G" }), {
    number: 4,
  });
  assert.deepEqual(answer(maps[2], { ask: "how-many-routes" }, { from: "G", to: "A" }), {
    number: 0,
  });
  const proof = prove("enumerate", maps[10], { ask: "how-many-routes" }, { from: "1", to: "6" });
  assert.equal(proof.proved, true);
  const around = prove("enumerate", maps[8], { ask: "how-many-routes" }, { from: "H", to: "S" });
  assert.deepEqual(
    around.reads.filter((r) => r.startsWith("roads")).length,
    (maps[8] as { roads: unknown[] }).roads.length,
  );
  assert.deepEqual(
    refused(maps[3], { ask: "how-many-routes" }, { from: "1", via: "1", to: "Z", by: 2 }),
    ["givens.by: not a member of the givens of how-many-routes"],
  );
  assert.deepEqual(refused(maps[3], { ask: "how-many-routes" }, { from: "1", via: "1", to: "Z" }), [
    "givens.to: must be the id of a place of the map",
    "givens.via: is the start or the end",
    "route: a highlighted way draws one of the ways counted",
  ]);
  assert.deepEqual(refused(maps[2], { ask: "how-many-routes" }, { from: "A", to: "A" }), [
    "givens.to: is the same place as givens.from",
  ]);
  assert.deepEqual(enumerateSolver.check({ ask: "how-many-routes" }, {}, undefined), [
    "scene: how-many-routes reads a map, and the task has none",
  ]);
  assert.deepEqual(enumerateSolver.facts(maps[3] as never).at(-1), "route");
});

test("every map of the gallery with no highlighted way proves a count of its routes, its places read by name", () => {
  for (const [i, map] of maps.entries()) {
    const m = map as { places: { id: string }[]; route?: string[] };
    if (m.route) continue;
    const from = m.places[0]!.id;
    const to = m.places.at(-1)!.id;
    const question = { ask: "how-many-routes" };
    const givens = { from, to };
    const proof = prove("enumerate", map, question, givens);
    assert.ok(proof.proved, `map ${i}`);
    const n = (proof.answer as { number: number }).number;
    const task = { solver: "enumerate", scene: map, question, givens };
    const options = numbers(n, n + 1, n + 2, n + 3);
    for (const turned of turns({ ...task, options, key: 0 }))
      assert.deepEqual(checkTask(turned), [], `map ${i}`);
    assert.ok(
      proof.reads.every((r) => !r.endsWith(".at")),
      `map ${i}`,
    );
  }
});

test("pairs within one group, once in all or once from each side", () => {
  assert.deepEqual(told("how-many-pairs-within", { count: 4 }), { number: 6 });
  assert.deepEqual(told("how-many-pairs-within", { count: 3, eachWay: true }), { number: 6 });
  assert.deepEqual(
    enumerateSolver.check({ ask: "how-many-pairs-within" }, { count: 1, eachWay: 1 }, undefined),
    ["givens.count: must be from 2 to 100", "givens.eachWay: must be true or false"],
  );
  assert.deepEqual(refused(snacks, { ask: "how-many-pairs-within" }, { count: 4 }), [
    "scene.kind: how-many-pairs-within reads no scene; the statement tells it all",
  ]);
});

test("the missing way is the letter of the option that shows it", () => {
  const missing = { ask: "which-is-missing" };
  const proof = prove("enumerate", outfits, missing, dressUp, pictures(dressUpWays));
  assert.deepEqual(proof.proved && proof.answer, { letter: "A" });
  assert.equal(proof.reads.length, 10);
  const none = prove(
    "enumerate",
    outfits,
    missing,
    dressUp,
    pictures([way("thing.cap", "thing.dress"), way("thing.hat", "thing.crown")]),
  );
  assert.equal(none.proved, false);
  assert.match(
    !none.proved ? none.why : "",
    /hat and dress is missing, and 0 of the options show it/,
  );
  const two = prove(
    "enumerate",
    { kind: "groups", groups: outfits.groups.slice(0, 3) },
    missing,
    dressUp,
    pictures(dressUpWays),
  );
  assert.equal(two.proved, false);
  assert.deepEqual(!two.proved && two.candidates, letters("A", "E"));
  const all = prove(
    "enumerate",
    { kind: "groups", groups: [...outfits.groups, once("none", ["thing.hat", "thing.dress"])] },
    missing,
    dressUp,
    pictures(dressUpWays),
  );
  assert.match(!all.proved ? all.why : "", /the groups show every way/);
  assert.deepEqual(
    refused(
      {
        kind: "groups",
        groups: [
          once("none", ["thing.cap", "thing.hat"]),
          once("none", ["thing.cap", "thing.dress"]),
          once("none", ["thing.dress", "thing.cap"]),
        ],
      },
      missing,
      dressUp,
      dressUpWays,
    ),
    [
      "groups[0]: is not a way, one thing of each kind",
      "groups[2]: shows the same way as another group",
    ],
  );
  assert.deepEqual(
    refused(outfits, missing, { kinds: [["thing.cap", "thing.cap"], ["thing.cap"]] }, [
      way("thing.hat"),
      { kind: "groups", groups: [once("none", ["thing.cap"]), once("none", ["thing.hat"])] },
    ]),
    [
      "givens.kinds[0][1]: cap is named twice",
      "givens.kinds[1]: must hold at least 2",
      "givens.kinds: cap is in two kinds",
      "choices[1]: must be a scene of one group, a way",
    ],
  );
  assert.deepEqual(refused(outfits, missing, { ...dressUp, options: [] }, dressUpWays), [
    "givens.options: not a member of the givens of which-is-missing",
  ]);
  assert.deepEqual(refused(outfits, missing, dressUp, [dressUpWays[0], maps[0]]), [
    "choices[1]: must be a scene of groups",
  ]);
  assert.deepEqual(refused(outfits, missing, dressUp), [
    "choices: which-is-missing answers by the letter of a picture option, and the task has none; give two or more",
  ]);
  const many = ["animal.cat", "animal.dog", "animal.cow", "animal.pig"];
  assert.deepEqual(
    refused(
      outfits,
      missing,
      { kinds: [many, ["thing.cap", "thing.hat", "thing.crown", "thing.dress"]] },
      dressUpWays,
    ).at(-1),
    "givens.kinds: at most 12 ways for the solver",
  );
  assert.deepEqual(refused(undefined, missing, dressUp, dressUpWays), [
    "scene: which-is-missing reads the ways shown, a scene of groups, and the task has none",
  ]);
});

test("orders of things that keep every rule", () => {
  assert.deepEqual(told("how-many-orders", shelf), { number: 3 });
  assert.deepEqual(told("how-many-orders", { things: ["A", "B", "C"] }), { number: 6 });
  const ab = (is: string) => ({ things: ["A", "B", "C"], rules: [{ who: "A", is, of: "B" }] });
  assert.deepEqual(told("how-many-orders", ab("next-to")), { number: 4 });
  assert.deepEqual(told("how-many-orders", ab("not-next-to")), { number: 2 });
  assert.deepEqual(told("how-many-orders", ab("left-of")), { number: 3 });
  assert.deepEqual(told("how-many-orders", ab("right-of")), { number: 3 });
  assert.deepEqual(
    told("how-many-orders", {
      things: ["A", "B", "C", "D"],
      rules: [
        { who: "A", is: "at", place: 2 },
        { who: "D", is: "at", place: "right-end" },
      ],
    }),
    { number: 2 },
  );
  assert.deepEqual(
    enumerateSolver.check(
      { ask: "how-many-orders" },
      {
        things: ["A", "A", "C"],
        rules: [
          { who: "A", is: "under", of: "C" },
          { who: "Z", is: "at", place: 5 },
          { who: "A", is: "next-to", of: "A", place: 1 },
          "A first",
        ],
      },
      undefined,
    ),
    ["givens.things[1]: A is named twice"],
  );
  assert.deepEqual(
    enumerateSolver.check(
      { ask: "how-many-orders" },
      {
        things: ["A", "B", "C"],
        rules: [
          { who: "A", is: "under", of: "C" },
          { who: "Z", is: "at", place: 5 },
          { who: "A", is: "next-to", of: "A", place: 1 },
          "A first",
        ],
      },
      undefined,
    ),
    [
      "givens.rules[0].is: must be one of at, not-at, next-to, not-next-to, left-of, right-of",
      "givens.rules[1].who: must be one of givens.things",
      "givens.rules[1].place: must be from 1 to 3",
      "givens.rules[2].place: not a member of a rule next-to",
      "givens.rules[2].of: is the same as who",
      'givens.rules[3]: must be a rule, as {"who": "kite", "is": "not-at", "place": "left-end"}',
    ],
  );
  assert.deepEqual(
    enumerateSolver.check({ ask: "how-many-orders" }, { things: ["A"], count: 2 }, undefined),
    ["givens.count: not a member of the givens of how-many-orders"],
  );
  assert.deepEqual(
    enumerateSolver.check({ ask: "how-many-orders" }, { things: ["A"] }, undefined),
    ["givens.things: must hold at least 2"],
  );
});

test("a question of no scene, or of the wrong scene, is refused, and the facts are listed", () => {
  assert.deepEqual(refused(maps[0], { ask: "how-many-pairs" }), [
    "scene.kind: how-many-pairs reads a scene of groups",
  ]);
  assert.deepEqual(refused(snacks, { ask: "how-many" }), [
    "question.ask: must be one of how-many-pairs, how-many-routes, how-many-pairs-within, group-from-pairs, which-is-missing, how-many-orders, how-many-chosen, how-many-picks, how-many-numbers, largest-number, smallest-number, only-number, any-number, which-keeps, which-digit, last-digit, times-written, ways-to-pay, written-to, factors-of, largest-shared, first-shared, least-largest, most-smallest, most-largest, least-smallest, most-count, fewest-count, largest-product, smallest-sum, best-of-cards, rest-of, number-at, sum-of-numbers, same-rest, divisor-count, best-of-places, put-aside, two-numbers, long-digits, amounts, place-signs, best-chosen, by-answers, how-many-rows, how-many-shares, ways-to-lay, from-pair-sums, unknown-card",
  ]);
  assert.deepEqual(refused(snacks, { ask: "how-many-pairs" }, 3), ["givens: must be an object"]);
  assert.deepEqual(enumerateSolver.facts(snacks as never).length, 6);
  // A map's places are facts by their names and looks, never by where they stand.
  const facts = enumerateSolver.facts(maps[0] as never);
  assert.deepEqual(facts.slice(0, 3), ["places[0].id", "places[0].look", "places[0].label"]);
  assert.equal(facts.length, 4 * 3 + 5);
  assert.ok(facts.every((f) => !f.endsWith(".at")));
  assert.equal(enumerateSolver.questions.length, 49);
});

test("a fence hides its things, so it is no group of choices", () => {
  const fenced = {
    kind: "groups",
    groups: [once("none", ["fruit.apple", "fruit.pear"]), { holder: "fence", items: [] }],
  };
  assert.deepEqual(refused(fenced, { ask: "how-many-pairs" }), [
    "groups[1].holder: a fence hides what stands behind it; a choice is a thing in sight",
  ]);
});

const wardrobe = {
  kind: "groups",
  groups: [
    once("none", ["thing.hat", "thing.cap", "thing.crown"]),
    once("none", ["thing.scarf", "thing.gloves"]),
    once("none", ["thing.backpack", "thing.umbrella"]),
  ],
};
const cards = (...ds: string[]) => ({
  kind: "groups",
  groups: [{ holder: "none", items: ds.map((card) => ({ thing: { card }, count: 1 })) }],
});

test("grade 2 counts the picks of one thing from each group, and the numbers of digit cards", () => {
  assert.deepEqual(prove("enumerate", wardrobe, { ask: "how-many-picks" }), {
    proved: true,
    answer: { number: 12 },
    reads: wardrobe.groups.flatMap((g, i) => g.items.map((_, j) => `groups[${i}].items[${j}]`)),
  });
  assert.deepEqual(told("how-many-picks", { counts: [2, 3, 2] }), { number: 12 });
  assert.deepEqual(told("how-many-picks", { counts: [6, 6] }), { number: 36 });
  assert.deepEqual(answer(cards("1", "4", "7"), { ask: "how-many-numbers" }), { number: 6 });
  assert.deepEqual(answer(cards("0", "3", "5"), { ask: "how-many-numbers" }), { number: 4 });
  assert.deepEqual(answer(cards("0", "3", "5"), { ask: "how-many-numbers" }, { repeat: true }), {
    number: 6,
  });
  assert.deepEqual(
    answer(cards("2", "5", "8"), { ask: "how-many-numbers" }, { keep: [{ "more-than": 50 }] }),
    { number: 4 },
  );
  assert.deepEqual(
    told("how-many-numbers", {
      digits: [1, 2, 3, 4],
      keep: [{ "less-than": 40 }, { "has-digit": 4 }],
    }),
    { number: 3 },
  );
  assert.deepEqual(told("how-many-numbers", { digits: [3, 6], keep: [{ "ends-in": 6 }] }), {
    number: 1,
  });
  const tasks = [
    {
      scene: wardrobe,
      question: { ask: "how-many-picks" },
      options: numbers(7, 9, 12, 6, 14),
      key: 2,
    },
    {
      scene: cards("1", "4", "7"),
      question: { ask: "how-many-numbers" },
      options: numbers(3, 6, 9, 5, 4),
      key: 1,
    },
  ];
  for (const task of tasks)
    for (const t of turns({ solver: "enumerate", ...task })) assert.deepEqual(checkTask(t), []);
});

test("how-many-picks and how-many-numbers refuse what they cannot count", () => {
  assert.deepEqual(refused(wardrobe, { ask: "how-many-picks" }, { counts: [2, 2] }), [
    "givens.counts: the scene draws the groups",
  ]);
  const shared = {
    kind: "groups",
    groups: [once("none", ["thing.scarf"]), once("none", ["thing.scarf", "thing.gloves"])],
  };
  assert.deepEqual(refused(shared, { ask: "how-many-picks" }), [
    "groups[1].items[0]: scarf stands in two groups",
  ]);
  assert.deepEqual(
    refused({ kind: "groups", groups: [once("none", ["thing.scarf"])] }, { ask: "how-many-picks" }),
    ["groups: how-many-picks reads two, three or four groups"],
  );
  assert.deepEqual(told("how-many-picks", { counts: [20, 10, 2] }), { number: 400 });
  assert.deepEqual(told("how-many-picks", { counts: [5, 4, 3, 2, 1, 100] }), { number: 12000 });
  assert.deepEqual(refused(undefined, { ask: "how-many-picks" }, { counts: [100, 100, 100, 2] }), [
    "question.ask: 2000000 ways; how-many-picks counts at most 1000000",
  ]);
  assert.deepEqual(refused(undefined, { ask: "how-many-picks" }, { counts: [101] }), [
    "givens.counts: must hold at least 2",
    "givens.counts[0]: must be from 1 to 100",
  ]);
  assert.deepEqual(
    refused(cards("1", "1", "12"), { ask: "how-many-numbers" }, { digits: [1, 2], repeat: 1 }),
    [
      "givens.repeat: must be true or false",
      "givens.digits: the scene draws the cards",
      "groups[0].items[1]: the digit 1 stands twice",
      'groups[0].items[2]: must be a card of one digit, as {"card": "4"}',
    ],
  );
  assert.deepEqual(refused(wardrobe, { ask: "how-many-numbers" }), [
    "groups: how-many-numbers reads one group of digit cards",
  ]);
  assert.deepEqual(
    refused(
      {
        kind: "groups",
        groups: [
          {
            holder: "none",
            items: [
              { thing: { card: "3" }, count: 2 },
              { thing: "fruit.apple", count: 1 },
            ],
          },
        ],
      },
      { ask: "how-many-numbers" },
    ),
    [
      "groups[0].items[0].count: each card stands once",
      'groups[0].items[1]: must be a card of one digit, as {"card": "4"}',
    ],
  );
  assert.deepEqual(refused(cards("5"), { ask: "how-many-numbers" }), [
    "groups[0].items: how-many-numbers reads two to ten cards",
  ]);
  assert.deepEqual(
    refused(
      undefined,
      { ask: "how-many-numbers" },
      { digits: [4, 4], keep: [{ color: "red" }, { odd: 1 }, {}, { square: true }] },
    ),
    [
      "givens.keep: must hold at most 3",
      "givens.keep[0]: a number is kept by a test of a number",
      'givens.keep[1]: must be a test, one of {"color"}, {"shape"}, {"more-than"}, {"less-than"}, {"ends-in"}, {"has-digit"}, {"parity"}, {"leaves"}, {"digit-sum"}, {"different"}, {"place"}, {"goes-into"}, {"turned"}, {"digit-product"}, {"times-digit-sum"}, {"struck"}, {"tried"}, {"neighbours"}, {"prime"}, {"divisors"}, {"shares-with"}, {"square"}, {"shares"}, {"cube"}, {"two-squares"}, {"with-next"}, {"moved"}, {"written"}, {"row"}',
      'givens.keep[2]: must be a test, one of {"color"}, {"shape"}, {"more-than"}, {"less-than"}, {"ends-in"}, {"has-digit"}, {"parity"}, {"leaves"}, {"digit-sum"}, {"different"}, {"place"}, {"goes-into"}, {"turned"}, {"digit-product"}, {"times-digit-sum"}, {"struck"}, {"tried"}, {"neighbours"}, {"prime"}, {"divisors"}, {"shares-with"}, {"square"}, {"shares"}, {"cube"}, {"two-squares"}, {"with-next"}, {"moved"}, {"written"}, {"row"}',
      "givens.digits[1]: the digit 4 stands twice",
    ],
  );
});

/** numbersOf lists the numbers of so many digits, none with a 0 first, written as texts. */
const numbersOf = (places: number) =>
  Array.from({ length: 1000 }, (_, n) => String(n)).filter(
    (n) => n.length === places && n[0] !== "0",
  );

test("grade 3 counts the numbers of three places the cards make", () => {
  const three = (digits: number[], more: object = {}) =>
    told("how-many-numbers", { digits, places: 3, ...more });
  assert.deepEqual(three([0, 2, 5]), { number: 4 });
  assert.deepEqual(three([0, 3, 5, 8]), { number: 18 });
  assert.deepEqual(three([0, 2, 5], { repeat: true }), { number: 18 });
  assert.deepEqual(three([2, 4, 7, 9], { keep: [{ "more-than": 400 }] }), { number: 18 });
  assert.deepEqual(three([1, 2, 4], { keep: [{ parity: "even" }] }), { number: 4 });
  assert.deepEqual(three([1, 2, 4], { keep: [{ parity: "odd" }] }), { number: 2 });
  assert.deepEqual(three([4, 7], { repeat: true }), { number: 8 });
  assert.deepEqual(
    answer(cards("0", "2", "5"), { ask: "how-many-numbers" }, { places: 3, repeat: false }),
    { number: 4 },
  );
  assert.deepEqual(told("how-many-numbers", { digits: [0, 3, 5], places: 2 }), { number: 4 });
  for (const digits of [
    [0, 1],
    [3, 8],
    [0, 4, 9],
    [1, 5, 6],
    [0, 2, 7, 8],
    [1, 3, 5, 9],
  ])
    for (const places of [2, 3])
      for (const repeat of [false, true]) {
        if (digits.length < places && !repeat) continue;
        const want = numbersOf(places).filter(
          (n) =>
            [...n].every((d) => digits.includes(Number(d))) &&
            (repeat || new Set(n).size === n.length),
        ).length;
        const name = JSON.stringify({ digits, places, repeat });
        assert.deepEqual(
          told("how-many-numbers", { digits, places, repeat }),
          { number: want },
          name,
        );
      }
});

test("a number of three or four places needs as many cards or a digit that stands again", () => {
  const ask = { ask: "how-many-numbers" };
  const short =
    "givens.places: two cards make no number of three digits; givens.repeat lets a digit stand again";
  assert.deepEqual(refused(undefined, ask, { digits: [2, 5], places: 3 }), [short]);
  assert.deepEqual(refused(cards("2", "5"), ask, { places: 3, repeat: false }), [short]);
  assert.deepEqual(refused(undefined, ask, { digits: [2, 5], places: 7 }), [
    "givens.places: must be from 2 to 6",
  ]);
  assert.deepEqual(
    refused(undefined, ask, {
      digits: [2, 5],
      keep: [{ "more-than": 1000001 }, { parity: "both" }],
    }),
    [
      "givens.keep[0].more-than: must be from 0 to 1000000",
      "givens.keep[1].parity: must be one of even, odd",
    ],
  );
  assert.deepEqual(answer(undefined, ask, { digits: [2, 5], keep: [{ "digit-sum": 7 }] }), {
    number: 2,
  });
});

const picnic = {
  kind: "groups",
  groups: [
    once("box", ["fruit.apple", "fruit.pear", "fruit.banana", "fruit.grapes"]),
    once("box", ["food.cheese", "food.cookie", "food.cupcake"]),
    once("box", ["food.milk", "food.juice"]),
  ],
};

test("a pick that holds two things that never go together is not counted, once if it breaks two rules", () => {
  const picks = { ask: "how-many-picks" };
  const banana = ["fruit.banana", "food.cheese"];
  const milk = ["food.cheese", "food.milk"];
  assert.deepEqual(prove("enumerate", picnic, picks, { never: [banana, milk] }), {
    proved: true,
    answer: { number: 19 },
    reads: picnic.groups.flatMap((g, i) => g.items.map((_, j) => `groups[${i}].items[${j}]`)),
  });
  assert.deepEqual(answer(picnic, picks), { number: 24 });
  assert.deepEqual(answer(picnic, picks, { never: [banana] }), { number: 22 });
  assert.deepEqual(answer(picnic, picks, { never: [["food.milk", "food.cheese"]] }), {
    number: 20,
  });
  const two = { kind: "groups", groups: picnic.groups.slice(1) };
  assert.deepEqual(answer(two, picks, { never: [milk] }), { number: 5 });
  for (const t of turns({
    solver: "enumerate",
    scene: picnic,
    question: picks,
    givens: { never: [banana, milk] },
    options: numbers(18, 19, 20, 22, 24),
    key: 1,
  }))
    assert.deepEqual(checkTask(t), []);
});

test("how-many-picks refuses pairs it cannot keep apart", () => {
  const picks = { ask: "how-many-picks" };
  const never = (...pairs: unknown[]) => refused(picnic, picks, { never: pairs });
  assert.deepEqual(refused(undefined, picks, { counts: [2, 2], never: [["a", "b"]] }), [
    "givens.never: names things of the groups of a scene, and the task has none; counts name no things",
  ]);
  assert.deepEqual(never(["fruit.peach", "food.milk"]), [
    "givens.never[0][0]: no group holds peach",
  ]);
  assert.deepEqual(never(["fruit.apple", "fruit.pear"]), [
    "givens.never[0]: apple and pear stand in one group",
  ]);
  assert.deepEqual(never(["fruit.apple", "food.milk"], ["food.milk", "fruit.apple"]), [
    "givens.never[1]: names the same two things as another pair",
  ]);
  assert.deepEqual(never(["fruit.apple"], ["fruit.apple", "fruit.durian"]), [
    "givens.never[0]: must hold at least 2",
    'givens.never[1][1]: "fruit.durian" is not an object of the list',
  ]);
  assert.deepEqual(never(), ["givens.never: must hold at least 1"]);
  const one = {
    kind: "groups",
    groups: [once("none", ["food.milk"]), once("none", ["food.cheese", "food.cookie"])],
  };
  assert.deepEqual(
    refused(one, picks, {
      never: [
        ["food.milk", "food.cheese"],
        ["food.milk", "food.cookie"],
      ],
    }),
    ["givens.never: leaves no way to take one thing from each group"],
  );
  const things = ["fruit.apple", "fruit.pear", "fruit.banana", "fruit.grapes"];
  const big = {
    kind: "groups",
    groups: [
      once("none", things),
      once("none", ["food.cheese", "food.cookie", "food.cupcake", "food.milk"]),
      once("none", ["thing.hat", "thing.scarf", "thing.cap"]),
    ],
  };
  assert.deepEqual(answer(big, picks, { never: [["fruit.apple", "food.milk"]] }), { number: 45 });
});

const locker = [
  { different: true },
  { "digit-sum": 15 },
  { place: "hundreds", times: 2, of: "ones" },
  { "more-than": 500 },
];

test("the largest, the smallest and the only number that keep the clues", () => {
  const sum12 = { places: 3, keep: [{ "digit-sum": 12 }, { different: true }, { parity: "even" }] };
  assert.deepEqual(told("largest-number", sum12), { number: 930 });
  assert.deepEqual(told("smallest-number", { places: 3, keep: [{ "digit-sum": 20 }] }), {
    number: 299,
  });
  assert.deepEqual(
    prove("enumerate", undefined, { ask: "only-number" }, { places: 3, keep: locker }),
    {
      proved: true,
      answer: { number: 834 },
      reads: [],
    },
  );
  assert.deepEqual(told("only-number", { places: 3, keep: locker.slice(0, 3) }), {
    proved: false,
    candidates: numbers(492, 834),
    why: "2 numbers keep every clue: 492, 834",
    reads: [],
  });
  const many = prove(
    "enumerate",
    undefined,
    { ask: "only-number" },
    {
      places: 2,
      keep: [{ "has-digit": 1 }],
    },
  );
  assert.ok(!many.proved);
  assert.deepEqual(many.candidates, numbers(10, 11, 12, 13, 14, 15, 16, 17, 18, 19));
  assert.match(many.why, /^18 numbers keep every clue: 10, .*, 19 and 8 more$/);
  for (const ask of ["largest-number", "smallest-number", "only-number"])
    assert.deepEqual(
      told(ask, { places: 3, keep: [{ "digit-sum": 27 }, { parity: "even" }] }),
      { proved: false, candidates: [], why: "no three-digit number keeps every clue", reads: [] },
      ask,
    );
  assert.deepEqual(told("smallest-number", { places: 1, keep: [{ parity: "even" }] }), {
    number: 2,
  });
  // A 0 is no times of a digit: 200 is not told by "twice the ones".
  assert.deepEqual(
    told("smallest-number", { places: 3, keep: [{ place: "tens", times: 2, of: "ones" }] }),
    { number: 121 },
  );
  for (const t of turns({
    solver: "enumerate",
    question: { ask: "only-number" },
    givens: { places: 3, keep: locker },
    options: numbers(438, 492, 663, 834, 843),
    key: 3,
  }))
    assert.deepEqual(checkTask(t), []);
});

test("each clue keeps the numbers a list by hand keeps", () => {
  const at = (n: string, place: string) =>
    Number(n.at(-1 - ["ones", "tens", "hundreds"].indexOf(place)));
  const cluesOf = (places: number): [object, (n: string) => boolean][] => [
    [{ "digit-sum": 9 }, (n) => [...n].map(Number).reduce((a, b) => a + b) === 9],
    [{ different: true }, (n) => !/(.).*\1/.test(n)],
    [{ parity: "odd" }, (n) => /[13579]$/.test(n)],
    [{ parity: "even" }, (n) => /[02468]$/.test(n)],
    [{ "more-than": places * 100 - 147 }, (n) => Number(n) >= places * 100 - 146],
    [{ "less-than": places * 400 - 715 }, (n) => Number(n) <= places * 400 - 716],
    [{ "has-digit": 6 }, (n) => n.includes("6")],
    [{ "ends-in": 7 }, (n) => n.endsWith("7")],
    [{ place: "tens", is: 5 }, (n) => at(n, "tens") === 5],
    [
      { place: "tens", times: 3, of: "ones" },
      (n) => ["31", "62", "93"].some((end) => n.endsWith(end)),
    ],
    [
      { place: "ones", more: 4, of: "tens" },
      (n) => ["04", "15", "26", "37", "48", "59"].some((end) => n.endsWith(end)),
    ],
    [{ place: "ones", more: 0, of: "tens" }, (n) => at(n, "ones") === at(n, "tens")],
  ];
  for (const places of [2, 3])
    cluesOf(places).forEach(([a, keepsA], i) => {
      for (const [b, keepsB] of cluesOf(places).slice(i + 1)) {
        const want = numbersOf(places)
          .filter((n) => keepsA(n) && keepsB(n))
          .map(Number);
        const givens = { places, keep: [a, b] };
        const name = JSON.stringify(givens);
        const got = prove("enumerate", undefined, { ask: "only-number" }, givens);
        const largest = told("largest-number", givens);
        const smallest = told("smallest-number", givens);
        assert.deepEqual(
          got.proved ? [got.answer] : got.candidates,
          numbers(...want.slice(0, 10)),
          name,
        );
        if (want.length === 0) continue;
        assert.deepEqual(largest, { number: want.at(-1) }, name);
        assert.deepEqual(smallest, { number: want[0] }, name);
      }
    });
});

test("a clue that says nothing, says it twice or names no place of the number is refused", () => {
  const clued = (places: unknown, keep: unknown, ask = "largest-number") =>
    refused(undefined, { ask }, { places, keep });
  assert.deepEqual(clued(7, [{ different: true }]), ["givens.places: must be from 1 to 6"]);
  assert.deepEqual(clued(3, []), ["givens.keep: must hold at least 1"]);
  assert.deepEqual(clued(2, Array(6).fill({ different: true })), [
    "givens.keep: must hold at most 5",
  ]);
  assert.deepEqual(clued(1, [{ different: true }]), [
    "givens.keep[0]: every one-digit number keeps it, so it tells nothing",
  ]);
  assert.deepEqual(clued(3, [{ "more-than": 99 }, { "less-than": 1000 }]), [
    "givens.keep[0]: every three-digit number keeps it, so it tells nothing",
    "givens.keep[1]: every three-digit number keeps it, so it tells nothing",
  ]);
  assert.deepEqual(
    clued(3, [{ "digit-sum": 9 }, { "ends-in": 4 }, { "digit-sum": 9 }, { place: "ones", is: 4 }]),
    [
      "givens.keep[2]: keeps the same numbers as givens.keep[0]",
      "givens.keep[3]: keeps the same numbers as givens.keep[1]",
    ],
  );
  assert.deepEqual(
    clued(2, [
      { place: "hundreds", is: 4 },
      { place: "tens", times: 1, of: "hundreds" },
      { place: "tens", more: 10, of: "tens" },
      { place: "tens", is: 1, of: "ones" },
      { place: "tens", is: 1, more: 2 },
    ]),
    [
      "givens.keep[0].place: a two-digit number has no hundreds",
      "givens.keep[1].times: must be from 2 to 9",
      "givens.keep[1].of: a two-digit number has no hundreds",
      "givens.keep[2].more: must be from 0 to 9",
      "givens.keep[2].of: is the same as place",
      "givens.keep[3].of: not a member of a clue is",
      "givens.keep[4]: a clue of a place holds one of is, times, more and above",
    ],
  );
  assert.deepEqual(
    clued(3, [
      { "digit-sum": 55 },
      { different: false },
      { color: "red" },
      { odd: true },
      { place: "units", is: 3 },
    ]),
    [
      "givens.keep[0].digit-sum: must be from 0 to 54",
      "givens.keep[1].different: must be true",
      "givens.keep[2]: a number is kept by a test of a number",
      'givens.keep[3]: must be a test, one of {"color"}, {"shape"}, {"more-than"}, {"less-than"}, {"ends-in"}, {"has-digit"}, {"parity"}, {"leaves"}, {"digit-sum"}, {"different"}, {"place"}, {"goes-into"}, {"turned"}, {"digit-product"}, {"times-digit-sum"}, {"struck"}, {"tried"}, {"neighbours"}, {"prime"}, {"divisors"}, {"shares-with"}, {"square"}, {"shares"}, {"cube"}, {"two-squares"}, {"with-next"}, {"moved"}, {"written"}, {"row"}',
      "givens.keep[4].place: must be one of ones, tens, hundreds, thousands, ten-thousands, hundred-thousands",
    ],
  );
  assert.deepEqual(refused(snacks, { ask: "only-number" }, { places: 3, keep: locker }), [
    "scene.kind: only-number reads no scene; the statement tells it all",
  ]);
});

/** shared is the clue that so many share a number equally with some left. */
const shared = (by: number, left = 0) => ({ leaves: { by, left } });

test("a number is told by what it leaves when it is shared", () => {
  assert.deepEqual(
    told("smallest-number", { places: 4, keep: [{ different: true }, shared(2), shared(9)] }),
    { number: 1026 },
  );
  const clued = (clue: unknown) =>
    refused(undefined, { ask: "smallest-number" }, { places: 2, keep: [clue] });
  assert.deepEqual(clued(shared(3, 3)), ["givens.keep[0].leaves.left: must be from 0 to 2"]);
  assert.deepEqual(clued(shared(1)), ["givens.keep[0].leaves.by: must be from 2 to 10000"]);
  assert.deepEqual(clued(shared(10001, 99)), ["givens.keep[0].leaves.by: must be from 2 to 10000"]);
  assert.deepEqual(told("smallest-number", { places: 3, keep: [shared(100, 99)] }), {
    number: 199,
  });
  assert.deepEqual(clued({ leaves: 3 }), [
    'givens.keep[0].leaves: must be a sharing, as {"by": 3, "left": 0}',
  ]);
  assert.deepEqual(clued({ leaves: { by: 3, rest: 1 } }), [
    "givens.keep[0].leaves.rest: not a member of leaves",
    "givens.keep[0].leaves.left: must be a whole number",
  ]);
  assert.deepEqual(
    refused(
      undefined,
      { ask: "only-number" },
      { places: 3, keep: [{ parity: "even" }, shared(2)] },
    ),
    ["givens.keep[1]: keeps the same numbers as givens.keep[0]"],
  );
});

test("the numbers tried are those of a range, both ends among them", () => {
  const range = (from: number, to: number, ...keep: object[]) => ({ from, to, keep });
  assert.deepEqual(told("only-number", range(21, 49, shared(5, 3), shared(6, 2))), { number: 38 });
  assert.deepEqual(told("only-number", range(40, 60, shared(6), shared(8))), { number: 48 });
  assert.deepEqual(
    told("smallest-number", range(1, 1000, shared(5, 3), shared(6, 4), shared(8, 6))),
    { number: 118 },
  );
  assert.deepEqual(told("smallest-number", range(1, 1000, shared(4), shared(6), shared(9))), {
    number: 36,
  });
  assert.deepEqual(told("how-many-numbers", range(1, 100, shared(4, 1), shared(5, 2))), {
    number: 5,
  });
  assert.deepEqual(told("smallest-number", range(30, 60, shared(6))), { number: 30 });
  assert.deepEqual(told("largest-number", range(30, 60, shared(6))), { number: 60 });
  assert.deepEqual(told("largest-number", range(1, 10000, shared(100), { "digit-sum": 1 })), {
    number: 10000,
  });
  assert.deepEqual(told("only-number", range(1, 100, shared(6), shared(8))), {
    proved: false,
    candidates: numbers(24, 48, 72, 96),
    why: "4 numbers keep every clue: 24, 48, 72, 96",
    reads: [],
  });
  assert.deepEqual(told("largest-number", range(1, 20, shared(6), shared(8))), {
    proved: false,
    candidates: [],
    why: "no number from 1 to 20 keeps every clue",
    reads: [],
  });
  assert.deepEqual(told("how-many-numbers", range(1, 20, shared(6), shared(8))), { number: 0 });
});

test("a range agrees with a search by hand, whatever its clues leave", () => {
  for (const [a, b] of [
    [4, 6],
    [5, 7],
    [3, 9],
    [10, 8],
  ] as const)
    for (let r = 0; r < a; r++)
      for (let s = 0; s < b; s++) {
        const given = { from: 7, to: 131, keep: [shared(a, r), shared(b, s)] };
        const by = [0, 0, 0];
        const all: number[] = [];
        for (let n = 7; n <= 131; n++) {
          let kept = 0;
          for (const [q, left] of [
            [a, r],
            [b, s],
          ] as const) {
            let rest = n;
            while (rest >= q) rest -= q;
            if (rest === left) kept++;
          }
          by[kept]!++;
          if (kept === 2) all.push(n);
        }
        const name = JSON.stringify(given);
        const [none, one, both] = by as [number, number, number];
        const wants = { none, one, all: both, any: one + both };
        for (const [match, number] of Object.entries(wants))
          assert.deepEqual(
            told("how-many-numbers", { ...given, match }),
            { number },
            `${name} ${match}`,
          );
        if (all.length === 0) continue;
        assert.deepEqual(told("smallest-number", given), { number: all[0] }, name);
        assert.deepEqual(told("largest-number", given), { number: all.at(-1) }, name);
      }
});

test("match counts the numbers that keep every clue, some, just one or none", () => {
  const given = { from: 1, to: 60, keep: [shared(4), shared(6)] };
  const how = (more: object) => told("how-many-numbers", { ...given, ...more });
  assert.deepEqual(how({}), { number: 5 });
  assert.deepEqual(how({ match: "all" }), { number: 5 });
  assert.deepEqual(how({ match: "any" }), { number: 20 });
  assert.deepEqual(how({ match: "one" }), { number: 15 });
  assert.deepEqual(how({ match: "none" }), { number: 40 });
  // Of three clues "one" is just one: 30 of the numbers to 30 keeps all three.
  assert.deepEqual(
    told("how-many-numbers", {
      from: 1,
      to: 30,
      keep: [shared(2), shared(3), shared(5)],
      match: "one",
    }),
    { number: 14 },
  );
  const no = (givens: object) => refused(undefined, { ask: "how-many-numbers" }, givens);
  assert.deepEqual(no({ ...given, match: "both" }), [
    "givens.match: must be one of all, any, one, none",
  ]);
  for (const match of ["all", "any", "one"])
    assert.deepEqual(no({ from: 1, to: 60, keep: [shared(4)], match }), [
      'givens.match: tells how two or three clues go together, and there is one; with one, only "none", the numbers that do not keep it',
    ]);
  assert.deepEqual(no({ places: 2, keep: [shared(4), shared(6)], match: "any" }), [
    "givens.match: goes with a range of numbers, givens.from and givens.to",
  ]);
  for (const t of turns({
    solver: "enumerate",
    question: { ask: "how-many-numbers" },
    givens: { ...given, match: "any" },
    options: numbers(5, 15, 20, 25, 40),
    key: 2,
  }))
    assert.deepEqual(checkTask(t), []);
});

test("none of one clue counts the numbers of a range that do not keep it", () => {
  const without = (from: number, to: number, clue: object) =>
    told("how-many-numbers", { from, to, keep: [clue], match: "none" });
  assert.deepEqual(without(1000, 9999, { different: true }), { number: 4464 });
  assert.deepEqual(without(1, 60, shared(4)), { number: 45 });
  for (const [from, to] of [
    [1, 30],
    [95, 1203],
    [990, 10_000],
  ] as const) {
    const all = Array.from({ length: to - from + 1 }, (_, i) => from + i);
    const alike = all.filter((n) => new Set(String(n)).size < String(n).length);
    assert.deepEqual(without(from, to, { different: true }), { number: alike.length });
  }
  assert.deepEqual(
    refused(
      undefined,
      { ask: "how-many-numbers" },
      { from: 1, to: 9, keep: [{ different: true }], match: "none" },
    ),
    ["givens.keep[0]: every number from 1 to 9 keeps it, so it tells nothing"],
  );
});

test("a range refuses what stands in its place and clues that tell nothing of it", () => {
  const no = (givens: object, ask = "how-many-numbers", scene?: unknown) =>
    refused(scene, { ask }, givens);
  const keep = [shared(4)];
  assert.deepEqual(no({ from: 1, to: 60, digits: [1, 2], places: 2, repeat: true, keep }), [
    "givens.digits: from and to tell the numbers tried; leave it out",
    "givens.places: from and to tell the numbers tried; leave it out",
    "givens.repeat: from and to tell the numbers tried; leave it out",
  ]);
  assert.deepEqual(no({ from: 1, to: 60, places: 2, keep }, "only-number"), [
    "givens.places: from and to tell the numbers tried; leave it out",
  ]);
  assert.deepEqual(no({ from: 60, to: 60, keep }), ["givens.to: must be above givens.from, 60"]);
  assert.deepEqual(no({ from: 0, to: 1000001, keep }, "largest-number"), [
    "givens.from: must be from 1 to 1000000",
    "givens.to: must be from 1 to 1000000",
  ]);
  assert.deepEqual(no({ from: 5, keep }), ["givens.to: must be a whole number"]);
  assert.deepEqual(no({ to: 5, keep }, "only-number"), ["givens.from: must be a whole number"]);
  assert.deepEqual(no({ from: 1, to: 60 }), ["givens.keep: must be a list"]);
  assert.deepEqual(no({ from: 1, to: 60, keep: [2, 3, 5, 7].map((by) => shared(by)) }), [
    "givens.keep: must hold at most 3",
  ]);
  assert.deepEqual(
    told("smallest-number", { from: 1, to: 999, keep: [2, 3, 5, 7].map((by) => shared(by)) }),
    { number: 210 },
  );
  assert.deepEqual(no({ from: 100, to: 200, keep: [{ place: "ones", is: 4 }] }, "only-number"), [
    "givens.keep[0]: a clue of a digit's place reads numbers of so many digits, givens.places, not a range",
  ]);
  assert.deepEqual(
    no({ from: 11, to: 14, keep: [{ "has-digit": 1 }, shared(4), { "ends-in": 2 }] }),
    [
      "givens.keep[0]: every number from 11 to 14 keeps it, so it tells nothing",
      "givens.keep[2]: keeps the same numbers as givens.keep[1]",
    ],
  );
  assert.deepEqual(no({ from: 1, to: 60, keep }, "how-many-numbers", cards("1", "4")), [
    "scene: how-many-numbers with from and to reads no scene",
  ]);
});

test("which-keeps finds the one option that keeps every clue", () => {
  const ask = { ask: "which-keeps" };
  const which = (keep: object[], options: unknown[], scene?: unknown) =>
    prove("enumerate", scene, ask, { keep }, { options });
  const five = numbers(215, 241, 342, 413, 529);
  assert.deepEqual(which([shared(3)], five), {
    proved: true,
    answer: { number: 342 },
    reads: [],
  });
  assert.deepEqual(which([{ place: "ones", is: 5 }, shared(5)], five), {
    proved: true,
    answer: { number: 215 },
    reads: [],
  });
  assert.deepEqual(which([{ parity: "odd" }, { "more-than": 412 }], five), {
    proved: false,
    candidates: numbers(413, 529),
    why: "2 options keep every clue",
    reads: [],
  });
  assert.deepEqual(which([shared(100)], five), {
    proved: false,
    candidates: [],
    why: "no option keeps every clue",
    reads: [],
  });
  const no = (keep: unknown, options: unknown[], scene?: unknown) => {
    try {
      prove("enumerate", scene, ask, { keep }, { options });
    } catch (error) {
      assert.ok(error instanceof SceneError);
      return [...error.problems];
    }
    assert.fail("the question was not refused");
  };
  assert.deepEqual(
    no(
      [shared(3)],
      [{ number: 0 }, { number: 10000 }, { number: 1000001 }, { text: "9" }, { undecided: true }],
    ),
    [
      "options[0]: must be from 1 to 1000000",
      "options[2]: must be from 1 to 1000000",
      "options[3]: must be a whole number",
      "options[4]: must be a whole number",
    ],
  );
  assert.deepEqual(no([shared(3)], []), [
    "options: which-keeps reads the task's options, two numbers or more",
  ]);
  assert.deepEqual(no([{ place: "hundreds", is: 2 }], numbers(215, 41)), [
    "givens.keep[0].place: a two-digit number has no hundreds",
  ]);
  assert.deepEqual(which([{ place: "thousands", is: 1 }], numbers(1500, 10000)).proved, true);
  assert.deepEqual(
    no(
      [2, 3, 5, 7].map((by) => shared(by)),
      five,
    ),
    ["givens.keep: must hold at most 3"],
  );
  assert.deepEqual(no([shared(3)], five, snacks), [
    "scene.kind: which-keeps reads no scene; the statement tells it all",
  ]);
  for (const t of turns({
    solver: "enumerate",
    question: ask,
    givens: { keep: [shared(3)] },
    options: five,
    key: 2,
  }))
    assert.deepEqual(checkTask(t), []);
});

test("goes-into and turned tell a number by the groups it parts and by its digits read back", () => {
  const bags = { from: 1, to: 36, keep: [{ "goes-into": 24 }, { "goes-into": 36 }] };
  assert.deepEqual(told("largest-number", bags), { number: 12 });
  assert.deepEqual(told("how-many-numbers", bags), { number: 6 });
  assert.deepEqual(told("largest-number", { places: 2, keep: [{ "goes-into": 60 }] }), {
    number: 60,
  });
  assert.deepEqual(
    told("only-number", { places: 2, keep: [{ turned: { more: 27 } }, { "digit-sum": 9 }] }),
    { number: 36 },
  );
  for (const places of [2, 3])
    for (const more of [9, 18, 27, 99, 198, 792]) {
      const want = numbersOf(places)
        .filter((n) => !n.endsWith("0"))
        .filter((n) => Number([...n].reverse().join("")) === Number(n) + more);
      const got = prove(
        "enumerate",
        undefined,
        { ask: "only-number" },
        { places, keep: [{ turned: { more } }] },
      );
      assert.deepEqual(
        got.proved ? [got.answer] : got.candidates,
        numbers(...want.slice(0, 10).map(Number)),
        `${places} places, ${more} more`,
      );
    }
  const clued = (clue: object) =>
    refused(undefined, { ask: "only-number" }, { places: 2, keep: [clue] });
  assert.deepEqual(clued({ "goes-into": 1 }), [
    "givens.keep[0].goes-into: must be from 2 to 10000",
  ]);
  assert.deepEqual(clued({ "goes-into": 6, more: 1 }), [
    "givens.keep[0].more: not a member of a clue goes-into",
  ]);
  assert.deepEqual(clued({ turned: 27 }), [
    'givens.keep[0].turned: must be a turn, as {"more": 27}',
  ]);
  assert.deepEqual(clued({ turned: { more: -1, less: 2 } }), [
    "givens.keep[0].turned.less: not a member of a turn",
    "givens.keep[0].turned.more: must be from 0 to 8999",
  ]);
});

test("the last digit of a product of equal numbers", () => {
  assert.deepEqual(told("last-digit", { factor: 7, count: 50 }), { number: 9 });
  assert.deepEqual(told("last-digit", { factor: 2, count: 10000 }), { number: 6 });
  for (let factor = 2; factor <= 9; factor++)
    for (let count = 2; count <= 40; count++)
      assert.deepEqual(
        told("last-digit", { factor, count }),
        { number: Number(String(BigInt(factor) ** BigInt(count)).at(-1)) },
        `${count} times ${factor}`,
      );
  assert.deepEqual(refused(undefined, { ask: "last-digit" }, { factor: 1001, count: 1 }), [
    "givens.factor: must be from 2 to 1000",
    "givens.count: must be from 2 to 10000",
  ]);
  assert.deepEqual(refused(snacks, { ask: "last-digit" }, { factor: 7, count: 50 }), [
    "scene.kind: last-digit reads no scene; the statement tells it all",
  ]);
});

test("a group is told by its pairs, when a group makes just so many", () => {
  assert.deepEqual(told("group-from-pairs", { pairs: 28 }), { number: 8 });
  assert.deepEqual(told("group-from-pairs", { pairs: 30, eachWay: true }), { number: 6 });
  for (const eachWay of [false, true])
    for (let count = 2; count <= 100; count++) {
      const pairs = told("how-many-pairs-within", { count, eachWay }) as { number: number };
      assert.deepEqual(told("group-from-pairs", { pairs: pairs.number, eachWay }), {
        number: count,
      });
    }
  assert.deepEqual(told("group-from-pairs", { pairs: 30 }), {
    proved: false,
    candidates: [],
    why: "no group makes just 30 pairs",
    reads: [],
  });
  const no = (givens: object, scene?: unknown) =>
    refused(scene, { ask: "group-from-pairs" }, givens);
  assert.deepEqual(no({ pairs: 4951 }), ["givens.pairs: must be from 1 to 4950"]);
  assert.deepEqual(no({ pairs: 9901, eachWay: true }), ["givens.pairs: must be from 1 to 9900"]);
  assert.deepEqual(no({ pairs: 28, eachWay: 1 }), ["givens.eachWay: must be true or false"]);
  assert.deepEqual(no({ pairs: 28 }, snacks), [
    "scene.kind: group-from-pairs reads no scene; the statement tells it all",
  ]);
});

test("how-many-numbers keeps clues of digits, of cards or of every number of so many places", () => {
  const how = (givens: object) => told("how-many-numbers", givens);
  assert.deepEqual(how({ places: 3, keep: [{ "digit-sum": 4 }] }), { number: 10 });
  assert.deepEqual(how({ places: 3, keep: [{ place: "hundreds", times: 2, of: "ones" }] }), {
    number: 40,
  });
  assert.deepEqual(how({ places: 3 }), { number: 900 });
  for (const places of [2, 3])
    for (const sum of [1, 5, 9, 14]) {
      const want = numbersOf(places).filter(
        (n) => new Set(n).size === places && [...n].reduce((a, d) => a + Number(d), 0) === sum,
      );
      assert.deepEqual(
        how({ places, keep: [{ "digit-sum": sum }, { different: true }] }),
        { number: want.length },
        `${places} places, ${sum}`,
      );
    }
  assert.deepEqual(
    answer(
      cards("1", "2", "4", "8"),
      { ask: "how-many-numbers" },
      { places: 3, keep: [{ place: "hundreds", times: 2, of: "ones" }] },
    ),
    { number: 6 },
  );
  const no = (givens: object) => refused(undefined, { ask: "how-many-numbers" }, givens);
  assert.deepEqual(no({ digits: [1, 2, 3], keep: [{ place: "hundreds", is: 1 }] }), [
    "givens.keep[0].place: a two-digit number has no hundreds",
  ]);
  assert.deepEqual(no({ places: 2, keep: [{ place: "hundreds", is: 1 }] }), [
    "givens.keep[0].place: a two-digit number has no hundreds",
  ]);
  assert.deepEqual(no({ keep: [{ "digit-sum": 4 }] }), ["givens.places: must be a whole number"]);
  assert.deepEqual(no({ places: 3, repeat: true, keep: [{ "more-than": 99 }] }), [
    "givens.repeat: with no cards and no givens.digits a digit stands as often as it likes; leave it out",
    "givens.keep[0]: every three-digit number keeps it, so it tells nothing",
  ]);
  assert.deepEqual(no({ places: 3, keep: [2, 3, 5, 7].map((by) => shared(by)) }), [
    "givens.keep: must hold at most 3",
  ]);
});

test("how many times a digit, or every digit, is written from one number to another", () => {
  const written = (from: number, to: number, digit?: number) =>
    told("times-written", { from, to, ...(digit === undefined ? {} : { digit }) });
  assert.deepEqual(written(1, 130, 3), { number: 24 });
  assert.deepEqual(written(1, 120), { number: 252 });
  assert.deepEqual(written(1, 100, 7), { number: 20 });
  assert.deepEqual(written(33, 33, 3), { number: 2 });
  assert.deepEqual(written(1, 9, 0), { number: 0 });
  assert.deepEqual(written(1000, 1000, 0), { number: 3 });
  for (const [from, to] of [
    [1, 1000],
    [98, 203],
    [57, 57],
  ] as const) {
    const text = Array.from({ length: to - from + 1 }, (_, i) => from + i).join(" ");
    assert.deepEqual(written(from, to), { number: text.replaceAll(" ", "").length });
    for (let d = 0; d <= 9; d++)
      assert.deepEqual(written(from, to, d), { number: text.split(String(d)).length - 1 });
  }
  const ask = { ask: "times-written" };
  assert.deepEqual(refused(undefined, ask, { from: 9, to: 8 }), [
    "givens.to: 8 is below givens.from, 9",
  ]);
  assert.deepEqual(refused(undefined, ask, { from: 0, to: 1000001, digit: 10 }), [
    "givens.from: must be from 1 to 1000000",
    "givens.to: must be from 1 to 1000000",
    "givens.digit: must be from 0 to 9",
  ]);
  assert.deepEqual(refused(undefined, ask, { from: "A" }), [
    "givens.from: must be a whole number",
    "givens.to: must be a whole number",
  ]);
  assert.deepEqual(refused(snacks, ask, { from: 1, to: 2 }), [
    "scene.kind: times-written reads no scene; the statement tells it all",
  ]);
});

test("in how many ways coins make an amount", () => {
  assert.deepEqual(told("ways-to-pay", { coins: [10, 5, 2], amount: 20 }), { number: 6 });
  assert.deepEqual(told("ways-to-pay", { coins: [2, 5, 10], amount: 20 }), { number: 6 });
  assert.deepEqual(told("ways-to-pay", { coins: [100, 1], amount: 200 }), { number: 3 });
  const byHand = (coins: readonly number[], left: number): number =>
    coins.length === 0
      ? Number(left === 0)
      : Array.from({ length: Math.floor(left / coins[0]!) + 1 }, (_, k) =>
          byHand(coins.slice(1), left - k * coins[0]!),
        ).reduce((a, b) => a + b);
  for (const coins of [
    [3, 7],
    [10, 5, 2],
    [1, 2, 5, 20],
    [50, 20, 10, 5],
  ])
    for (const amount of [1, 11, 25, 40, 73]) {
      const want = byHand(coins, amount);
      if (want > 0) assert.deepEqual(told("ways-to-pay", { coins, amount }), { number: want });
      else
        assert.deepEqual(refused(undefined, { ask: "ways-to-pay" }, { coins, amount }), [
          `givens.amount: the coins ${coins.join(", ")} cannot make ${amount} exactly`,
        ]);
    }
  assert.deepEqual(
    refused(undefined, { ask: "ways-to-pay" }, { coins: [5, 5, 10001], amount: 10001 }),
    [
      "givens.coins[2]: must be from 1 to 10000",
      "givens.coins[1]: the coin 5 is named twice",
      "givens.amount: must be from 1 to 10000",
    ],
  );
  assert.deepEqual(refused(snacks, { ask: "ways-to-pay" }, { coins: [1, 2], amount: 3 }), [
    "scene.kind: ways-to-pay reads no scene; the statement tells it all",
  ]);
});
