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
    "givens.counts[0]: must be from 1 to 12",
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
    ["givens.count: must be from 2 to 12", "givens.eachWay: must be true or false"],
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
    "question.ask: must be one of how-many-pairs, how-many-routes, how-many-pairs-within, which-is-missing, how-many-orders, how-many-picks, how-many-numbers",
  ]);
  assert.deepEqual(refused(snacks, { ask: "how-many-pairs" }, 3), ["givens: must be an object"]);
  assert.deepEqual(enumerateSolver.facts(snacks as never).length, 6);
  // A map's places are facts by their names and looks, never by where they stand.
  const facts = enumerateSolver.facts(maps[0] as never);
  assert.deepEqual(facts.slice(0, 3), ["places[0].id", "places[0].look", "places[0].label"]);
  assert.equal(facts.length, 4 * 3 + 5);
  assert.ok(facts.every((f) => !f.endsWith(".at")));
  assert.equal(enumerateSolver.questions.length, 7);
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
    ["groups: how-many-picks reads two or three groups"],
  );
  assert.deepEqual(refused(undefined, { ask: "how-many-picks" }, { counts: [6, 6, 2] }), [
    "question.ask: 72 ways; how-many-picks counts at most 36",
  ]);
  assert.deepEqual(refused(undefined, { ask: "how-many-picks" }, { counts: [7] }), [
    "givens.counts: must hold at least 2",
    "givens.counts[0]: must be from 1 to 6",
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
    "groups[0].items: how-many-numbers reads two to four cards",
  ]);
  assert.deepEqual(
    refused(
      undefined,
      { ask: "how-many-numbers" },
      { digits: [4, 4], keep: [{ color: "red" }, { odd: 1 }, {}] },
    ),
    [
      "givens.keep: must hold at most 2",
      "givens.keep[0]: a number is kept by a test of a number",
      'givens.keep[1]: must be a test, one of {"color"}, {"shape"}, {"more-than"}, {"less-than"}, {"ends-in"}, {"has-digit"}',
      'givens.keep[2]: must be a test, one of {"color"}, {"shape"}, {"more-than"}, {"less-than"}, {"ends-in"}, {"has-digit"}',
      "givens.digits[1]: the digit 4 stands twice",
    ],
  );
});
