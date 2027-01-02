import assert from "node:assert/strict";
import { test } from "node:test";
import { SceneError } from "../src/render.ts";
import { groupsSolver } from "../src/solve/groups.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("groups");
const ask = (scene: unknown, question: unknown, givens?: unknown) =>
  prove("groups", scene, question, givens);
const answer = (scene: unknown, question: unknown, givens?: unknown) => {
  const proof = ask(scene, question, givens);
  return proof.proved ? proof.answer : proof.why;
};
const refused = (scene: unknown, question: unknown, givens?: unknown) => {
  try {
    prove("groups", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const numbers = (...ns: number[]) => ns.map((number) => ({ number }));
const texts = (...ts: string[]) => ts.map((text) => ({ text }));
const group = (holder: string | undefined, items: [string, number][], label?: string) => ({
  ...(holder ? { holder } : {}),
  items: items.map(([thing, count]) => ({ thing, count })),
  ...(label ? { label } : {}),
});
const scene = (...groups: unknown[]) => ({ kind: "groups", groups });

const twoTrees = gallery[0]; // A: 6 pears, 3 apples; B: 8 pears, 4 apples
const bush = gallery[1]; // 8 roses, 3 butterflies
const baskets = gallery[3]; // A: 7, B: 5, C: 9 tangerines
const jars = gallery[6]; // Ann: 12 sweets, Ben: 8
const balls = gallery[7]; // a box: 4 footballs, 2 basketballs
const cherries = gallery[8]; // a tree: 10 pairs of cherries
const trees = gallery[9]; // 1, 2, 3: 5 apples each
const hens = gallery[18]; // 3 hens, 9 chicks
const birds = gallery[19]; // a tree: 4 birds, 6 peaches
const plate = gallery[20]; // 2 bananas, 1 bunch of grapes, 3 kiwis
const bugs = gallery[28]; // 2 snails, 6 ants, 3 ladybirds
const moreJars = gallery[32]; // Ann: 18 sweets, Ben: 6

test("how-many counts the things of a selection, and reads every item of its holders", () => {
  assert.deepEqual(ask(twoTrees, { ask: "how-many", of: "fruit.pear" }), {
    proved: true,
    answer: { number: 14 },
    reads: ["groups[0].items[0]", "groups[0].items[1]", "groups[1].items[0]", "groups[1].items[1]"],
  });
  assert.deepEqual(ask(twoTrees, { ask: "how-many", in: "B" }), {
    proved: true,
    answer: { number: 12 },
    reads: ["groups[1].items[0]", "groups[1].items[1]"],
  });
  assert.deepEqual(answer(twoTrees, { ask: "how-many", of: "fruit.apple", in: 0 }), { number: 3 });
  assert.deepEqual(answer(twoTrees, { ask: "how-many" }), { number: 21 });
  assert.deepEqual(ask(birds, { ask: "how-many", of: "animal.bird" }), {
    proved: true,
    answer: { number: 4 },
    reads: ["groups[0].items[0]", "groups[0].items[1]"],
  });
});

test("a selection takes several things together, or all but some", () => {
  const all = ["toy.soccer-ball", "toy.basketball"];
  assert.deepEqual(answer(balls, { ask: "how-many", of: all }), { number: 6 });
  assert.deepEqual(answer(balls, { ask: "how-many", not: "toy.basketball" }), { number: 4 });
  assert.deepEqual(answer(bugs, { ask: "how-many", not: ["animal.ant", "animal.snail"] }), {
    number: 3,
  });
  assert.deepEqual(
    answer(twoTrees, { ask: "difference", a: { not: "fruit.apple" }, b: { of: "fruit.apple" } }),
    { number: 7 },
  );
});

test("how-many-kinds counts the different things of a selection", () => {
  assert.deepEqual(ask(plate, { ask: "how-many-kinds" }), {
    proved: true,
    answer: { number: 3 },
    reads: ["groups[0].items[0]", "groups[0].items[1]", "groups[0].items[2]"],
  });
  assert.deepEqual(answer(twoTrees, { ask: "how-many-kinds" }), { number: 2 });
  assert.deepEqual(answer(bugs, { ask: "how-many-kinds", not: "animal.ant" }), { number: 2 });
});

test("how-many-parts adds the parts the statement gives each thing", () => {
  const legs = {
    parts: [
      { thing: "animal.hen", count: 2 },
      { thing: "animal.chick", count: 2 },
    ],
  };
  assert.deepEqual(answer(hens, { ask: "how-many-parts" }, legs), { number: 24 });
  assert.deepEqual(
    answer(cherries, { ask: "how-many-parts" }, { parts: [{ thing: "fruit.cherries", count: 2 }] }),
    { number: 20 },
  );
  const wheels = {
    parts: [
      { thing: "transport.bicycle", count: 2 },
      { thing: "transport.car", count: 4 },
    ],
  };
  const road = scene(
    group(undefined, [
      ["transport.bicycle", 3],
      ["transport.car", 2],
    ]),
  );
  assert.deepEqual(answer(road, { ask: "how-many-parts" }, wheels), { number: 14 });
  assert.deepEqual(
    answer(road, { ask: "how-many-parts", of: "transport.car" }, { parts: [wheels.parts[1]] }),
    { number: 8 },
  );
});

test("which-holder-holds names the one holder with exactly a count; none or two have no answer", () => {
  const five = ask(baskets, { ask: "which-holder-holds", count: 5 });
  assert.deepEqual(five.proved && five.answer, { text: "B" });
  assert.equal(five.reads.length, 6);
  assert.match(answer(baskets, { ask: "which-holder-holds", count: 6 }) as string, /exactly 6/);
  const tie = ask(trees, { ask: "which-holder-holds", count: 5 });
  assert.deepEqual(!tie.proved && tie.candidates, []);
  assert.match(!tie.proved ? tie.why : "", /1, 2 and 3 hold 5 each, a tie/);
  assert.deepEqual(answer(twoTrees, { ask: "which-holder-holds", count: 4, of: "fruit.apple" }), {
    text: "B",
  });
});

test("the moves of the statement come first, and read both holders", () => {
  const two = { moves: [{ from: "Ann", to: "Ben", count: 3 }] };
  assert.deepEqual(ask(moreJars, { ask: "difference", a: { in: "Ann" }, b: { in: "Ben" } }, two), {
    proved: true,
    answer: { number: 6 },
    reads: ["groups[0].items[0]", "groups[1].items[0]"],
  });
  assert.deepEqual(answer(moreJars, { ask: "how-many", in: "Ben" }, two), { number: 9 });
  assert.deepEqual(ask(moreJars, { ask: "how-many", in: "Ben" }, two).reads, [
    "groups[1].items[0]",
    "groups[0].items[0]",
  ]);
  const pears = { moves: [{ from: "A", to: "B", count: 2, thing: "fruit.pear" }] };
  assert.deepEqual(answer(twoTrees, { ask: "how-many", of: "fruit.pear", in: "B" }, pears), {
    number: 10,
  });
  const birdsFly = scene(
    group("tree", [["animal.bird", 7]], "A"),
    group("tree", [["animal.bird", 3]], "B"),
    group("tree", [["animal.owl", 2]], "C"),
  );
  const fly = { moves: [{ from: "A", to: "C", count: 2 }] };
  assert.deepEqual(answer(birdsFly, { ask: "which-holder-most" }, fly), { text: "A" });
  assert.deepEqual(answer(birdsFly, { ask: "how-many-kinds", in: "C" }, fly), { number: 2 });
  assert.deepEqual(answer(birdsFly, { ask: "to-equal", a: "A", b: "B" }, fly), { number: 1 });
  const three = { moves: [{ from: "A", to: "C", count: 3 }] };
  assert.deepEqual(answer(birdsFly, { ask: "which-thing-most", in: "C" }, three), {
    thing: "animal.bird",
  });
  assert.match(answer(birdsFly, { ask: "which-thing-most", in: "C" }, fly) as string, /a tie/);
});

test("the holder with the most and the fewest is named by its label; a tie has no answer", () => {
  const most = ask(baskets, { ask: "which-holder-most" });
  assert.deepEqual(most.proved && most.answer, { text: "C" });
  assert.deepEqual(most.reads, [
    "groups[0].items[0]",
    "groups[0].label",
    "groups[1].items[0]",
    "groups[1].label",
    "groups[2].items[0]",
    "groups[2].label",
  ]);
  assert.deepEqual(answer(baskets, { ask: "which-holder-fewest" }), { text: "B" });
  assert.deepEqual(answer(twoTrees, { ask: "which-holder-fewest", of: "fruit.apple" }), {
    text: "A",
  });
  const tie = ask(trees, { ask: "which-holder-most" });
  assert.equal(tie.proved, false);
  assert.deepEqual(!tie.proved && tie.candidates, []);
  assert.match(!tie.proved ? tie.why : "", /1, 2 and 3 hold 5 each/);
});

test("the thing there are most or fewest of; a tie has no answer", () => {
  assert.deepEqual(answer(bush, { ask: "which-thing-most" }), { thing: "nature.rose" });
  assert.deepEqual(answer(gallery[15], { ask: "which-thing-fewest" }), { thing: "nature.rose" });
  const inB = ask(twoTrees, { ask: "which-thing-most", in: "B" });
  assert.deepEqual(inB.proved && inB.answer, { thing: "fruit.pear" });
  assert.deepEqual(inB.reads, ["groups[1].items[0]", "groups[1].items[1]"]);
  const tied = scene(group(undefined, [["animal.cat", 2]]), group(undefined, [["animal.dog", 2]]));
  assert.match(answer(tied, { ask: "which-thing-most" }) as string, /cats and dogs are 2 each/);
});

test("difference compares two selections, things or holders", () => {
  const things = ask(bush, {
    ask: "difference",
    a: { of: "nature.rose" },
    b: { of: "animal.butterfly" },
  });
  assert.deepEqual(things.proved && things.answer, { number: 5 });
  assert.deepEqual(things.reads, ["groups[0].items[0]", "groups[0].items[1]"]);
  assert.deepEqual(answer(jars, { ask: "difference", a: { in: "Ben" }, b: { in: "Ann" } }), {
    number: 4,
  });
});

test("to-equal halves an even difference; an odd one has no answer", () => {
  assert.deepEqual(answer(jars, { ask: "to-equal", a: "Ann", b: "Ben" }), { number: 2 });
  assert.deepEqual(ask(baskets, { ask: "to-equal", a: 1, b: "C", of: "fruit.tangerine" }), {
    proved: true,
    answer: { number: 2 },
    reads: ["groups[1].items[0]", "groups[2].items[0]"],
  });
  const odd = ask(twoTrees, { ask: "to-equal", a: "A", b: "B" });
  assert.equal(odd.proved, false);
  assert.match(!odd.proved ? odd.why : "", /9 and 12, an odd difference/);
  assert.equal(odd.reads.length, 4);
});

test("to-reach counts how many more reach a number; a selection past it has no answer", () => {
  assert.deepEqual(ask(baskets, { ask: "to-reach", target: 10, in: "B" }), {
    proved: true,
    answer: { number: 5 },
    reads: ["groups[1].items[0]"],
  });
  assert.match(
    answer(baskets, { ask: "to-reach", target: 6, in: "C" }) as string,
    /than 6 already/,
  );
});

test("a question that is wrong, or names what the scene does not hold, is refused with its path", () => {
  assert.deepEqual(refused(twoTrees, "how many?"), [
    'question: must be an object with ask, as {"ask": "how-many"}',
  ]);
  assert.deepEqual(refused(twoTrees, { ask: "how-much" }), [
    "question.ask: must be one of how-many, difference, which-holder-most, which-holder-fewest, which-thing-most, which-thing-fewest, to-equal, to-reach, how-many-kinds, how-many-parts, which-holder-holds, which-holder-fits, parts-to-reach, which-holder-most-parts, things-from-parts, heads-and-legs, total-in-groups, in-each, how-many-groups, double, half, quarter, even-out, shared-left, times-as-many, two-kinds, worth-of, before-moves, kinds-by-fact, mean, number-from-mean, count-from-mean",
  ]);
  assert.deepEqual(refused(twoTrees, { ask: "how-many", of: "fruit.kiwi", in: "C", by: 2 }), [
    "question.by: not a member of a question how-many",
    "question.of: no group holds kiwis",
    "question.in: none of groups is labelled C",
  ]);
  assert.deepEqual(refused(twoTrees, { ask: "how-many", of: "fruit.nothing", in: 7 }), [
    'question.of: "fruit.nothing" is not an object of the list',
    "question.in: there is no groups[7]",
  ]);
  assert.deepEqual(refused(twoTrees, { ask: "how-many", in: true }), [
    "question.in: must be the index of one of groups, or its label",
  ]);
  assert.deepEqual(
    refused(twoTrees, { ask: "how-many", of: ["fruit.pear", "fruit.pear", "fruit.kiwi"] }),
    ["question.of[1]: is named twice", "question.of[2]: no group holds kiwis"],
  );
  assert.deepEqual(refused(twoTrees, { ask: "how-many", of: [] }), [
    "question.of: must hold at least 1",
  ]);
  assert.deepEqual(refused(twoTrees, { ask: "how-many", of: "fruit.pear", not: "fruit.apple" }), [
    "question.not: a selection names either the things it counts or those it leaves",
  ]);
  assert.deepEqual(refused(twoTrees, { ask: "difference", a: "A", b: { in: "A", at: 1 } }), [
    'question.a: must be a selection, as {"of": "fruit.apple", "in": "A"}',
    "question.b.at: not a member of a selection",
  ]);
  assert.deepEqual(refused(twoTrees, { ask: "difference", a: { in: "A" }, b: { in: "A" } }), [
    "question.b: is the same selection as question.a",
  ]);
  assert.deepEqual(refused(twoTrees, { ask: "to-equal", a: "A", b: 0 }), [
    "question.b: is the same group as question.a",
  ]);
  assert.deepEqual(refused(twoTrees, { ask: "to-reach", target: 0 }), [
    "question.target: must be from 1 to 10000",
  ]);
  assert.deepEqual(refused(baskets, { ask: "which-holder-holds", count: -1 }), [
    "question.count: must be from 0 to 24",
  ]);
  assert.deepEqual(refused(bush, { ask: "which-holder-most" }), [
    "question.ask: which-holder-most needs two groups or more",
    "question.ask: which-holder-most names a group by its label, and groups[0] has none",
  ]);
  const twins = scene(
    group(undefined, [["animal.cat", 2]], "A"),
    group(undefined, [["animal.cat", 3]], "A"),
  );
  assert.deepEqual(refused(twins, { ask: "which-holder-most" }), [
    "question.ask: which-holder-most names a group by its label, and two groups share one",
  ]);
  assert.deepEqual(refused(twins, { ask: "how-many", in: "A" }), [
    "question.in: more than one of groups is labelled A",
  ]);
  assert.deepEqual(refused(gallery[5], { ask: "which-thing-fewest" }), [
    "question.ask: which-thing-fewest needs two different things or more in the selection",
  ]);
});

test("givens are moves and parts, and are refused when the holders cannot make them", () => {
  assert.deepEqual(refused(twoTrees, { ask: "how-many" }, 3), ["givens: must be an object"]);
  assert.deepEqual(refused(twoTrees, { ask: "how-many" }, { count: 3 }), [
    "givens.count: not a member of the givens of groups",
  ]);
  assert.deepEqual(
    refused(twoTrees, { ask: "how-many" }, { moves: [2, { from: 0, to: 1, by: 1 }] }),
    [
      'givens.moves[0]: must be a move, as {"from": "A", "to": "B", "count": 2}',
      "givens.moves[1].by: not a member of a move",
      "givens.moves[1].count: must be a whole number",
    ],
  );
  assert.deepEqual(
    refused(
      twoTrees,
      { ask: "how-many" },
      { moves: [{ from: "A", to: "A", count: 1, thing: "fruit.pear" }] },
    ),
    ["givens.moves[0].to: is the same group as givens.moves[0].from"],
  );
  assert.deepEqual(
    refused(twoTrees, { ask: "how-many" }, { moves: [{ from: "A", to: "B", count: 1 }] }),
    [
      "givens.moves[0].thing: groups[0] holds more than one thing at this move; name the thing that moves",
    ],
  );
  assert.deepEqual(
    refused(
      jars,
      { ask: "how-many" },
      {
        moves: [
          { from: "Ann", to: "Ben", count: 12 },
          { from: "Ann", to: "Ben", count: 1 },
        ],
      },
    ),
    ["givens.moves[1].thing: groups[0] holds nothing at this move; name the thing that moves"],
  );
  assert.deepEqual(
    refused(
      twoTrees,
      { ask: "how-many" },
      {
        moves: [{ from: "B", to: "C", count: 9, thing: "fruit.pear" }],
      },
    ),
    ["givens.moves[0].to: none of groups is labelled C"],
  );
  assert.deepEqual(
    refused(
      twoTrees,
      { ask: "how-many" },
      {
        moves: [{ from: "B", to: "A", count: 9, thing: "fruit.pear" }],
      },
    ),
    ["givens.moves[0].count: groups[1] holds 8 pears at this move, fewer than 9"],
  );
  assert.deepEqual(refused(hens, { ask: "how-many-parts" }), [
    "givens.parts: how-many-parts needs how many parts each thing has",
  ]);
  assert.deepEqual(refused(hens, { ask: "how-many-parts" }, {}), [
    "givens.parts: how-many-parts needs how many parts each thing has",
  ]);
  assert.deepEqual(
    refused(hens, { ask: "how-many" }, { parts: [{ thing: "animal.hen", count: 2 }] }),
    ["givens.parts: how-many counts things, not their parts"],
  );
  assert.deepEqual(
    refused(
      hens,
      { ask: "how-many-parts" },
      {
        parts: [
          "legs",
          { thing: "animal.hen", count: 0, legs: 2 },
          { thing: "animal.hen", count: 2 },
          { thing: "animal.duck", count: 2 },
        ],
      },
    ),
    [
      'givens.parts[0]: must be a thing and its parts, as {"thing": "animal.duck", "count": 2}',
      "givens.parts[1].legs: not a member of the parts of a thing",
      "givens.parts[1].count: must be from 1 to 10000",
    ],
  );
  assert.deepEqual(
    refused(
      hens,
      { ask: "how-many-parts" },
      {
        parts: [
          { thing: "animal.hen", count: 2 },
          { thing: "animal.hen", count: 2 },
          { thing: "animal.duck", count: 2 },
        ],
      },
    ),
    [
      "givens.parts[1].thing: the parts of hens are given already",
      "givens.parts[2].thing: the selection holds no ducks",
      "givens.parts: does not say how many parts chicks have",
    ],
  );
});

test("a fact the question does not read refuses the task: the picture distracts", () => {
  const task = {
    solver: "groups",
    scene: twoTrees,
    question: { ask: "how-many", in: "A" },
    options: numbers(9, 12, 21, 6, 8),
    key: 0,
  };
  assert.deepEqual(checkTask(task), [
    "scene: groups[1].items[0] is a fact the solver did not read; the task does not need it",
    "scene: groups[1].items[1] is a fact the solver did not read; the task does not need it",
  ]);
  const birdsOnly = { ...task, scene: birds, question: { ask: "how-many", of: "animal.bird" } };
  for (const turned of turns({ ...birdsOnly, options: numbers(4, 6, 10, 2, 3) }))
    assert.deepEqual(checkTask(turned), []);
});

test("the gallery's tasks of groups prove their keys under every order of the options", () => {
  const tasks = [
    {
      scene: baskets,
      question: { ask: "which-holder-most" },
      options: [...texts("A", "B", "C", "D"), { undecided: true }],
      key: 2,
    },
    {
      scene: jars,
      question: { ask: "to-equal", a: "Ann", b: "Ben" },
      options: numbers(4, 2, 1, 3, 0),
      key: 1,
    },
    {
      scene: bush,
      question: { ask: "difference", a: { of: "nature.rose" }, b: { of: "animal.butterfly" } },
      options: numbers(5, 11, 3, 8, 6),
      key: 0,
    },
    {
      scene: plate,
      question: { ask: "how-many-kinds" },
      options: numbers(3, 6, 2, 4, 1),
      key: 0,
    },
    {
      scene: hens,
      question: { ask: "how-many-parts" },
      givens: {
        parts: [
          { thing: "animal.hen", count: 2 },
          { thing: "animal.chick", count: 2 },
        ],
      },
      options: numbers(12, 24, 6, 18, 48),
      key: 1,
    },
    {
      scene: baskets,
      question: { ask: "which-holder-holds", count: 5 },
      options: [...texts("A", "B", "C", "A and C"), { undecided: true }],
      key: 1,
    },
    {
      scene: moreJars,
      question: { ask: "difference", a: { in: "Ann" }, b: { in: "Ben" } },
      givens: { moves: [{ from: "Ann", to: "Ben", count: 3 }] },
      options: numbers(12, 6, 3, 9, 15),
      key: 1,
    },
    {
      scene: balls,
      question: { ask: "how-many", not: "toy.basketball" },
      options: numbers(2, 4, 6, 1, 3),
      key: 1,
    },
  ];
  for (const task of tasks)
    for (const turned of turns({ solver: "groups", ...task }))
      assert.deepEqual(checkTask(turned), [], JSON.stringify(task.question));
});

test("the examples of the topics count-objects and compare-groups prove their keys", () => {
  const tasks = {
    "count-objects 1": {
      scene: scene(group("pond", [["animal.fish", 6]])),
      question: { ask: "how-many", of: "animal.fish" },
      options: numbers(4, 5, 6, 7, 8),
      key: 2,
    },
    "count-objects 2": {
      scene: scene(
        group("pond", [
          ["animal.duck", 3],
          ["animal.fish", 4],
        ]),
      ),
      question: { ask: "how-many" },
      options: numbers(3, 4, 6, 7, 8),
      key: 3,
    },
    "count-objects 3": {
      scene: scene(
        group("box", [
          ["toy.tennis-racket", 4],
          ["toy.basketball", 2],
          ["toy.volleyball", 3],
        ]),
      ),
      question: { ask: "how-many", of: ["toy.tennis-racket", "toy.basketball", "toy.volleyball"] },
      options: numbers(3, 4, 6, 9, 10),
      key: 3,
    },
    "count-objects 4": {
      scene: scene(
        group("plate", [["fruit.pear", 5]], "A"),
        group(
          "plate",
          [
            ["fruit.apple", 3],
            ["fruit.lemon", 2],
          ],
          "B",
        ),
        group(
          "plate",
          [
            ["fruit.apple", 3],
            ["fruit.lemon", 2],
          ],
          "C",
        ),
      ),
      question: { ask: "which-thing-most" },
      options: [
        { thing: "fruit.apple" },
        { thing: "fruit.pear" },
        { thing: "fruit.lemon" },
        { thing: "fruit.banana" },
        { undecided: true },
      ],
      key: 0,
    },
    "count-objects 5": {
      scene: scene(
        group(
          "basket",
          [
            ["fruit.apple", 2],
            ["fruit.pear", 1],
            ["fruit.lemon", 1],
            ["fruit.banana", 1],
          ],
          "A",
        ),
        group("basket", [["fruit.kiwi", 6]], "B"),
        group(
          "basket",
          [
            ["fruit.watermelon", 2],
            ["fruit.melon", 3],
          ],
          "C",
        ),
      ),
      question: { ask: "which-holder-most" },
      options: texts("A", "B", "C", "A and C", "They all hold the same"),
      key: 1,
    },
    "compare-groups 1": {
      scene: scene(group(undefined, [["animal.dog", 5]]), group(undefined, [["animal.cat", 3]])),
      question: { ask: "difference", a: { of: "animal.dog" }, b: { of: "animal.cat" } },
      options: numbers(1, 2, 3, 5, 8),
      key: 1,
    },
    "compare-groups 2": {
      scene: scene(
        group("plate", [["food.cookie", 8]], "A"),
        group("plate", [["food.cookie", 5]], "B"),
      ),
      question: { ask: "difference", a: { in: "A" }, b: { in: "B" } },
      options: numbers(2, 3, 5, 8, 13),
      key: 1,
    },
    "compare-groups 3": {
      scene: scene(
        group(
          "pond",
          [
            ["animal.fish", 6],
            ["animal.duck", 1],
          ],
          "A",
        ),
        group(
          "pond",
          [
            ["animal.fish", 3],
            ["animal.duck", 5],
          ],
          "B",
        ),
      ),
      question: { ask: "difference", a: { in: "B" }, b: { in: "A" } },
      options: numbers(1, 2, 3, 4, 15),
      key: 0,
    },
    "compare-groups 4": {
      scene: scene(
        group(
          "basket",
          [
            ["fruit.apple", 4],
            ["fruit.pear", 3],
          ],
          "A",
        ),
        group("basket", [["fruit.apple", 6]], "B"),
        group(
          "basket",
          [
            ["fruit.apple", 2],
            ["fruit.pear", 3],
          ],
          "C",
        ),
      ),
      question: { ask: "which-holder-most" },
      options: texts("A", "B", "C", "A and B", "They all hold the same"),
      key: 0,
    },
    "compare-groups 5": {
      scene: scene(
        group("box", [["thing.crayon", 10]], "A"),
        group("box", [["thing.crayon", 4]], "B"),
      ),
      question: { ask: "to-equal", a: "A", b: "B" },
      options: numbers(2, 3, 6, 7, 14),
      key: 1,
    },
  };
  for (const [name, task] of Object.entries(tasks))
    for (const turned of turns({ solver: "groups", ...task }))
      assert.deepEqual(checkTask(turned), [], name);
});

test("the solver lists its questions and reads no missing scene", () => {
  assert.equal(groupsSolver.questions.length, 32);
  assert.deepEqual(groupsSolver.solve(undefined, { ask: "how-many" }, {}).proved, false);
  assert.deepEqual(groupsSolver.facts(gallery[1] as never), [
    "groups[0].items[0]",
    "groups[0].items[1]",
  ]);
});

const wheels = gallery[40]; // 3 bicycles, 1 car
const dogs = gallery[41]; // 2 dogs
const fence = gallery[42]; // a fence alone
const dogAndFence = gallery[43]; // 1 dog, a fence
const pens = gallery[44]; // A: 2 cows; B: 3 hens; C: 1 cow, 1 duck
const fruitBaskets = gallery[46]; // A: 3 apples 1 pear; B: 2 apples 2 lemons; C: 3 apples 2 lemons; D: 4 apples
const plates = gallery[47]; // A: 2 bananas 1 kiwi; B: 2 bananas; C: 1 banana 2 kiwis
const parts = (...ps: [string, number][]) => ({
  parts: ps.map(([thing, count]) => ({ thing, count })),
});
const hen = (count = 2) => ["animal.hen", count] as [string, number];
const dog = (count = 4) => ["animal.dog", count] as [string, number];

test("which-holder-fits names the one holder that holds each thing as fits counts it", () => {
  const fits = (...fs: [string, number][]) => ({
    ask: "which-holder-fits",
    fits: fs.map(([of, count]) => ({ of, count })),
  });
  const c = ask(fruitBaskets, fits(["fruit.apple", 3], ["fruit.pear", 0]));
  assert.deepEqual(c.proved && c.answer, { text: "C" });
  assert.ok(c.reads.includes("groups[3].items[0]") && c.reads.includes("groups[0].label"));
  assert.deepEqual(answer(plates, fits(["fruit.banana", 2], ["fruit.kiwi", 0])), { text: "B" });
  assert.match(answer(fruitBaskets, fits(["fruit.apple", 5])) as string, /no group/);
  const two = ask(fruitBaskets, fits(["fruit.apple", 3]));
  assert.ok(!two.proved && /A and C/.test(two.why));
  assert.deepEqual(refused(fruitBaskets, { ask: "which-holder-fits" }), [
    "question.fits: must be a list",
  ]);
  assert.deepEqual(
    refused(fruitBaskets, {
      ask: "which-holder-fits",
      fits: [
        { of: "fruit.apple", count: 3 },
        { of: "fruit.apple", count: 1 },
        7,
        { of: "x", n: 1 },
      ],
    }),
    [
      "question.fits[1].of: is named twice",
      'question.fits[2]: must be a thing and a count, as {"of": "fruit.apple", "count": 3}',
      "question.fits[3].n: not a member of a thing of fits",
      'question.fits[3].of: "x" is not an object of the list',
      "question.fits[3].count: must be a whole number",
    ],
  );
  assert.deepEqual(refused(fruitBaskets, { ask: "which-holder-fits", fits: [] }), [
    "question.fits: must hold at least 1",
  ]);
  assert.deepEqual(
    refused(scene(group("basket", [["fruit.apple", 3]])), fits(["fruit.apple", 3])),
    [
      "question.ask: which-holder-fits needs two groups or more",
      "question.ask: which-holder-fits names a group by its label, and groups[0] has none",
    ],
  );
  assert.deepEqual(
    refused(
      scene(group("basket", [["fruit.apple", 3]], "A"), { holder: "fence", items: [] }),
      fits(["fruit.apple", 3]),
    ),
    [
      "question.ask: which-holder-fits names a group by its label, and groups[1] has none",
      "groups[1].holder: a fence hides what stands behind it, and which-holder-fits counts what the picture shows",
    ],
  );
  assert.deepEqual(refused(fruitBaskets, fits(["fruit.apple", 3]), parts(["fruit.apple", 0])), [
    "givens.parts: which-holder-fits counts things, not their parts",
  ]);
});

test("parts-to-reach counts the things of one kind that bring the parts to a target", () => {
  const twoDogs = ask(dogs, { ask: "parts-to-reach", of: "animal.dog", target: 16 }, parts(dog()));
  assert.deepEqual(twoDogs, { proved: true, answer: { number: 2 }, reads: ["groups[0].items[0]"] });
  const q = (target: number, of = "transport.car") => ({ ask: "parts-to-reach", of, target });
  const wheeled = parts(["transport.bicycle", 2], ["transport.car", 4]);
  assert.deepEqual(answer(wheels, q(18), wheeled), { number: 2 });
  assert.deepEqual(answer(wheels, q(10), wheeled), { number: 0 });
  assert.match(answer(wheels, q(8), wheeled) as string, /more than 8 already/);
  assert.match(
    answer(wheels, q(12), wheeled) as string,
    /2 more parts are no whole number of cars/,
  );
  assert.deepEqual(
    answer(
      wheels,
      q(14, "animal.hen"),
      parts(["transport.bicycle", 2], ["transport.car", 4], hen()),
    ),
    {
      number: 2,
    },
  );
  assert.deepEqual(refused(wheels, q(18), parts(["transport.bicycle", 2])), [
    "givens.parts: does not say how many parts cars have",
  ]);
  assert.deepEqual(
    refused(wheels, q(18), parts(["transport.bicycle", 2], ["transport.car", 4], dog(), dog())),
    [
      "givens.parts[2].thing: neither the scene nor the question has dogs",
      "givens.parts[3].thing: the parts of dogs are given already",
    ],
  );
  assert.deepEqual(refused(wheels, { ask: "parts-to-reach", of: "x", target: 0 }, wheeled), [
    'question.of: "x" is not an object of the list',
    "question.target: must be from 1 to 10000",
  ]);
  assert.deepEqual(refused(wheels, q(18)), [
    "givens.parts: parts-to-reach needs how many parts each thing has",
  ]);
  assert.deepEqual(refused(wheels, q(18), {}), [
    "givens.parts: parts-to-reach needs how many parts each thing has",
  ]);
  assert.deepEqual(
    refused(
      scene(group("box", [["animal.dog", 2]], "A"), group("box", [], "B")),
      q(18, "animal.dog"),
      {
        ...parts(dog()),
        moves: [{ from: "A", to: "B", count: 1 }],
      },
    ),
    [
      "givens.moves: parts-to-reach takes no moves",
      "groups[1].items: parts-to-reach reads the things of groups, and the holder is empty",
    ],
  );
  assert.deepEqual(refused(dogAndFence, q(16, "animal.dog"), parts(dog())), [
    "groups[1].holder: a fence hides what stands behind it, and parts-to-reach counts what the picture shows",
  ]);
});

test("which-holder-most-parts names the holder whose things have the most parts", () => {
  const most = { ask: "which-holder-most-parts" };
  const legs = parts(["animal.cow", 4], hen(), ["animal.duck", 2]);
  const a = ask(pens, most, legs);
  assert.deepEqual(a.proved && a.answer, { text: "A" });
  assert.deepEqual(a.reads, [
    "groups[0].items[0]",
    "groups[0].label",
    "groups[1].items[0]",
    "groups[1].label",
    "groups[2].items[0]",
    "groups[2].items[1]",
    "groups[2].label",
  ]);
  assert.match(
    answer(pens, most, parts(["animal.cow", 3], ["animal.hen", 2], ["animal.duck", 3])) as string,
    /A, B and C have 6 parts each, a tie/,
  );
  assert.deepEqual(refused(pens, most, parts(["animal.cow", 4], hen())), [
    "givens.parts: does not say how many parts ducks have",
  ]);
  assert.deepEqual(refused(dogs, most, parts(dog())), [
    "question.ask: which-holder-most-parts needs two groups or more",
    "question.ask: which-holder-most-parts names a group by its label, and groups[0] has none",
  ]);
});

test("things-from-parts counts the things behind the fence from the parts in all", () => {
  const hens = (all: number) => ({
    ask: "things-from-parts",
    of: "animal.hen",
    "parts-in-all": all,
  });
  assert.deepEqual(ask(fence, hens(10), parts(hen())), {
    proved: true,
    answer: { number: 5 },
    reads: ["groups[0].holder"],
  });
  assert.deepEqual(ask(dogAndFence, hens(10), parts(dog(), hen())), {
    proved: true,
    answer: { number: 3 },
    reads: ["groups[0].items[0]", "groups[1].holder"],
  });
  assert.match(
    answer(dogAndFence, hens(4), parts(dog(), hen())) as string,
    /leaving none behind the fence/,
  );
  assert.match(
    answer(dogAndFence, hens(9), parts(dog(), hen())) as string,
    /5 parts are no whole number of hens, 2 parts each/,
  );
  assert.deepEqual(refused(dogAndFence, hens(10), parts(hen())), [
    "givens.parts: does not say how many parts dogs have",
  ]);
  assert.deepEqual(
    refused(
      dogAndFence,
      { ask: "things-from-parts", of: "animal.dog", "parts-in-all": 8 },
      parts(dog()),
    ),
    ["question.of: dogs stand in sight, and things-from-parts counts those behind the fence"],
  );
  assert.deepEqual(refused(dogs, hens(10), parts(dog(), hen())), [
    "question.ask: things-from-parts counts the things behind one fence, and the scene has none",
  ]);
  assert.deepEqual(
    refused(
      scene({ holder: "fence", items: [] }, { holder: "fence", items: [] }),
      hens(10),
      parts(hen()),
    ),
    ["question.ask: things-from-parts counts the things behind one fence, and the scene has 2"],
  );
  assert.deepEqual(
    refused(fence, { ask: "things-from-parts", of: "animal.hen", "parts-in-all": 0 }, parts(hen())),
    ["question.parts-in-all: must be from 1 to 10000"],
  );
  assert.deepEqual(
    refused(fence, hens(10), { ...parts(hen()), moves: [{ from: 0, to: 0, count: 1 }] }),
    [
      "givens.moves: things-from-parts takes no moves",
      "givens.moves[0].to: is the same group as givens.moves[0].from",
    ],
  );
});

test("heads-and-legs tells two kinds behind a fence apart by their heads and their legs", () => {
  const rabbits = (heads: number, all: number) => ({
    ask: "heads-and-legs",
    of: "animal.rabbit",
    heads,
    "parts-in-all": all,
  });
  const legs = parts(hen(), ["animal.rabbit", 4]);
  assert.deepEqual(ask(fence, rabbits(5, 14), legs), {
    proved: true,
    answer: { number: 2 },
    reads: ["groups[0].holder"],
  });
  assert.deepEqual(answer(fence, { ...rabbits(5, 14), of: "animal.hen" }, legs), { number: 3 });
  assert.match(
    answer(fence, rabbits(5, 13), legs) as string,
    /no 5 things, some of each, have 13 parts/,
  );
  assert.match(answer(fence, rabbits(5, 20), legs) as string, /no 5 things/);
  assert.deepEqual(refused(fence, rabbits(5, 14), parts(hen())), [
    "givens.parts: heads-and-legs needs the parts of two things, those behind the fence",
    "question.of: givens.parts names no rabbits",
  ]);
  assert.deepEqual(refused(fence, rabbits(5, 14), parts(hen(), ["animal.rabbit", 2])), [
    "givens.parts: the two things have as many parts each, so their parts cannot tell them apart",
  ]);
  assert.deepEqual(refused(fence, rabbits(5, 14), parts(hen(), hen(4))), [
    "question.of: givens.parts names no rabbits",
  ]);
  assert.deepEqual(refused(dogAndFence, rabbits(5, 14), legs), [
    "givens.parts: does not say how many parts dogs have",
  ]);
  assert.deepEqual(refused(fence, { ...rabbits(1, 14), heads: 1 }, legs), [
    "question.heads: must be from 2 to 10000",
  ]);
});

const behind = { holder: "fence", items: [] };
const heads = (of: unknown, count: number, all: number) => ({
  ask: "heads-and-legs",
  of,
  heads: count,
  "parts-in-all": all,
});
const quiz = (yes: number, no: number) => ({
  parts: [
    { thing: { card: "yes" }, count: yes },
    { thing: { card: "no" }, count: no },
  ],
});
const wheeled = parts(["transport.bus", 6], ["transport.car", 4], ["transport.bicycle", 2]);
const buses = scene(group(undefined, [["transport.bus", 3]]), behind);

test("heads-and-legs takes 10000 heads and parts, and a thing that takes parts away", () => {
  const tickets = parts(["thing.crayon", 4], ["thing.pencil", 10]);
  assert.deepEqual(answer(fence, heads("thing.pencil", 30, 180), tickets), { number: 10 });
  const most = parts(["thing.crayon", 9], ["thing.pencil", 11]);
  assert.deepEqual(answer(fence, heads("thing.pencil", 100, 1000), most), { number: 50 });
  assert.deepEqual(answer(fence, heads({ card: "no" }, 1500, 9500), quiz(5, 10)), { number: 400 });
  assert.deepEqual(refused(fence, heads("thing.pencil", 10001, 10001), most), [
    "question.parts-in-all: must be from 1 to 10000",
    "question.heads: must be from 2 to 10000",
  ]);
  assert.deepEqual(answer(fence, heads({ card: "no" }, 20, 24), quiz(3, -1)), { number: 9 });
  assert.deepEqual(answer(fence, heads({ card: "yes" }, 20, 24), quiz(3, -1)), { number: 11 });
  assert.deepEqual(
    answer(fence, heads({ card: "no" }, 20, 25), quiz(3, -1)),
    "no 20 things, some of each, have 25 parts",
  );
  assert.deepEqual(answer(fence, heads({ card: "no" }, 10, 70), quiz(10, -20)), { number: 1 });
  assert.deepEqual(refused(fence, heads({ card: "no" }, 20, 24), quiz(3, -1001)), [
    "givens.parts[1].count: must be from -1000 to -1",
  ]);
  assert.deepEqual(refused(fence, heads({ card: "no" }, 20, 24), quiz(3, 0)), [
    "givens.parts[1].count: must be from 1 to 10000",
  ]);
  assert.deepEqual(refused(fence, heads({ card: "no" }, 20, 24), quiz(-2, -1)), [
    "givens.parts: only one of the two things behind the fence takes parts away",
  ]);
  assert.deepEqual(
    refused(
      fence,
      { ask: "things-from-parts", of: "animal.hen", "parts-in-all": 10 },
      parts(hen(-2)),
    ),
    ["givens.parts[0].count: must be from 1 to 10000"],
  );
});

test("heads-and-legs takes the things in sight off both totals, and reads every one", () => {
  assert.deepEqual(ask(buses, heads("transport.car", 12, 46), wheeled), {
    proved: true,
    answer: { number: 5 },
    reads: ["groups[0].items[0]", "groups[1].holder"],
  });
  assert.deepEqual(answer(buses, heads("transport.bicycle", 12, 46), wheeled), { number: 4 });
  assert.match(
    answer(buses, heads("transport.car", 12, 45), wheeled) as string,
    /no 9 things behind the fence, some of each, have 27 parts/,
  );
  // Two kinds in sight, in two groups, round the fence.
  const yard = scene(
    group(undefined, [
      ["animal.cow", 1],
      ["animal.bee", 2],
    ]),
    behind,
    group(undefined, [["animal.cow", 1]]),
  );
  const legs = parts(["animal.cow", 4], ["animal.bee", 6], hen(), ["animal.rabbit", 3]);
  assert.deepEqual(ask(yard, heads("animal.hen", 9, 33), legs), {
    proved: true,
    answer: { number: 2 },
    reads: ["groups[0].items[0]", "groups[0].items[1]", "groups[2].items[0]", "groups[1].holder"],
  });
});

test("heads-and-legs refuses what the things in sight leave open", () => {
  const two = "givens.parts: heads-and-legs needs the parts of two things, those behind the fence";
  const q = heads("transport.car", 12, 46);
  assert.deepEqual(refused(buses, q, parts(["transport.bus", 6], ["transport.car", 4])), [two]);
  assert.deepEqual(refused(buses, q, { parts: [...wheeled.parts, ...parts(hen()).parts] }), [two]);
  assert.deepEqual(refused(buses, q, parts(["transport.car", 4], ["transport.bicycle", 2])), [
    "givens.parts: does not say how many parts buses have",
  ]);
  assert.deepEqual(
    refused(buses, q, parts(["transport.bus", 6], ["transport.car", 4], ["transport.bicycle", 4])),
    ["givens.parts: the two things have as many parts each, so their parts cannot tell them apart"],
  );
  assert.deepEqual(
    refused(buses, q, parts(["transport.bus", -6], ["transport.car", 4], ["transport.bicycle", 2])),
    [
      "givens.parts[0].count: buses stand in sight, and only a thing behind the fence takes parts away",
    ],
  );
  assert.deepEqual(refused(buses, heads("transport.bus", 12, 46), wheeled), [
    "question.of: buses stand in sight, and heads-and-legs counts those behind the fence",
  ]);
  assert.deepEqual(refused(buses, heads("transport.car", 4, 22), wheeled), [
    "question.heads: 3 of the 4 stand in sight, and heads-and-legs needs two or more behind the fence",
  ]);
  assert.deepEqual(answer(buses, heads("transport.car", 5, 24), wheeled), { number: 1 });
  assert.deepEqual(refused(scene(group(undefined, [["transport.bus", 3]])), q, wheeled), [
    "question.ask: heads-and-legs counts the things behind one fence, and the scene has none",
  ]);
  assert.deepEqual(refused(buses, q, { ...wheeled, moves: [{ from: 0, to: 1, count: 1 }] }), [
    "givens.moves: heads-and-legs takes no moves",
  ]);
});

test("heads-and-legs agrees with a count of every pair, below 0 and beside things in sight", () => {
  for (const seen of [0, 1, 3])
    for (const [mine, other] of [
      [4, 2],
      [2, 5],
      [3, -1],
      [-2, 5],
    ] as const) {
      const at = seen === 0 ? fence : scene(group(undefined, [["animal.cow", seen]]), behind);
      const legs = parts(
        ...(seen ? [["animal.cow", 7] as [string, number]] : []),
        dog(mine),
        hen(other),
      );
      for (let all = seen + 2; all <= seen + 7; all++) {
        const pairs = Array.from({ length: all - seen - 1 }, (_, k) => ({
          dogs: k + 1,
          total: seen * 7 + (k + 1) * mine + (all - seen - k - 1) * other,
        }));
        for (let total = 1; total <= 60; total++) {
          const fit = pairs.filter((p) => p.total === total);
          const got = answer(at, heads("animal.dog", all, total), legs);
          if (fit.length === 1) assert.deepEqual(got, { number: fit[0]!.dogs });
          else assert.equal(typeof got, "string");
          assert.ok(fit.length < 2);
        }
      }
    }
});

const plateOf = (count: number, label?: string, thing = "fruit.strawberry") =>
  group("plate", [[thing, count]], label);
const bigSmall = scene(plateOf(5, "big"), plateOf(3, "small"));
const kinds = (of: unknown, groups: number, all: number) => ({
  ask: "two-kinds",
  of,
  groups,
  "things-in-all": all,
});

test("two-kinds counts the holders like one of the two shown, from how many hold how much", () => {
  assert.deepEqual(ask(bigSmall, kinds("big", 9, 35)), {
    proved: true,
    answer: { number: 4 },
    reads: ["groups[0].items[0]", "groups[0].label", "groups[1].items[0]", "groups[1].label"],
  });
  assert.deepEqual(answer(bigSmall, kinds(1, 9, 35)), { number: 5 });
  assert.deepEqual(answer(bigSmall, kinds("big", 2, 8)), { number: 1 });
  assert.deepEqual(answer(scene(plateOf(9, "A"), plateOf(11, "B")), kinds("B", 100, 1000)), {
    number: 50,
  });
  // Every thing of a holder counts, whatever it is.
  const mixed = scene(
    group(
      "box",
      [
        ["toy.basketball", 2],
        ["toy.soccer-ball", 4],
      ],
      "A",
    ),
    group("box", [["toy.basketball", 4]], "B"),
  );
  assert.deepEqual(answer(mixed, kinds("A", 10, 46)), { number: 3 });
  for (const [groups, all] of [
    [9, 34], // the wrong parity
    [9, 45], // all big: none small
    [9, 27], // all small: none big
  ] as const)
    assert.equal(
      answer(bigSmall, kinds("big", groups, all)),
      `no 9 groups, some of each size, hold ${all} things`,
    );
});

test("two-kinds refuses a scene that does not show one holder of each size", () => {
  const q = kinds(0, 9, 35);
  assert.deepEqual(refused(scene(plateOf(5, "big")), q), [
    "question.ask: two-kinds reads two groups, one of each size, and the scene has 1",
  ]);
  assert.deepEqual(refused(scene(plateOf(5, "A"), plateOf(3, "B"), plateOf(2, "C")), q), [
    "question.ask: two-kinds reads two groups, one of each size, and the scene has 3",
  ]);
  assert.deepEqual(refused(scene(plateOf(5, "big"), plateOf(3)), q), [
    "question.ask: two-kinds names a group by its label, and groups[1] has none",
  ]);
  assert.deepEqual(refused(scene(plateOf(5, "A"), plateOf(3, "A")), q), [
    "question.ask: two-kinds names a group by its label, and two groups share one",
  ]);
  assert.deepEqual(refused(scene(plateOf(5, "A"), plateOf(5, "B")), q), [
    "question.ask: the two groups hold 5 each, so no total tells them apart",
  ]);
  assert.deepEqual(refused(scene(plateOf(5, "A"), { ...behind, label: "B" }), q), [
    "groups[1].holder: a fence hides what stands behind it, and two-kinds counts what the picture shows",
  ]);
  assert.deepEqual(refused(bigSmall, kinds("huge", 1, 10001)), [
    "question.of: none of groups is labelled huge",
    "question.groups: must be from 2 to 10000",
    "question.things-in-all: must be from 3 to 10000",
  ]);
  assert.deepEqual(refused(bigSmall, q, { moves: [{ from: 0, to: 1, count: 1 }] }), [
    "givens.moves: two-kinds takes no moves",
  ]);
  assert.deepEqual(refused(bigSmall, q, parts(["fruit.strawberry", 2])), [
    "givens.parts: two-kinds counts things, not their parts",
  ]);
  assert.deepEqual(groupsSolver.check(q, undefined, undefined), [
    "scene: two-kinds reads a scene of groups, and the task has none",
  ]);
});

test("two-kinds agrees with a count of every mix of the two holders", () => {
  for (const [a, b] of [
    [5, 3],
    [2, 7],
    [6, 4],
  ] as const)
    for (let groups = 2; groups <= 8; groups++)
      for (let all = 3; all <= 60; all++) {
        const fit = Array.from({ length: groups - 1 }, (_, k) => k + 1).filter(
          (n) => n * a + (groups - n) * b === all,
        );
        const got = answer(scene(plateOf(a, "A"), plateOf(b, "B")), kinds("A", groups, all));
        if (fit.length === 1) assert.deepEqual(got, { number: fit[0] });
        else assert.equal(typeof got, "string");
      }
});

test("shared-left is what stays over when all are shared, or what the last bag misses", () => {
  const lemons = scene(...Array.from({ length: 6 }, () => group("basket", [["fruit.lemon", 7]])));
  assert.deepEqual(ask(lemons, { ask: "shared-left", among: 8 }), {
    proved: true,
    answer: { number: 2 },
    reads: Array.from({ length: 6 }, (_, i) => `groups[${i}].items[0]`),
  });
  assert.deepEqual(answer(lemons, { ask: "shared-left", among: 8, missing: true }), { number: 6 });
  const buns = scene(...[7, 7, 7, 7, 7, 6].map((n) => plateOf(n, undefined, "food.cookie")));
  assert.deepEqual(answer(buns, { ask: "shared-left", among: 10, missing: true }), { number: 9 });
  // Fewer things than the bag takes: some are missing, but nothing is shared.
  assert.deepEqual(answer(buns, { ask: "shared-left", in: 5, among: 30, missing: true }), {
    number: 24,
  });
  assert.deepEqual(refused(buns, { ask: "shared-left", in: 5, among: 7 }), [
    "question.among: 6 things are fewer than 7, so nothing is shared and all are left over",
  ]);
  const moved = { moves: [{ from: 0, to: 5, count: 3 }] };
  assert.deepEqual(answer(buns, { ask: "shared-left", in: 5, among: 7 }, moved), { number: 2 });
  assert.deepEqual(ask(buns, { ask: "shared-left", in: 5, among: 7 }, moved).reads, [
    "groups[5].items[0]",
    "groups[0].items[0]",
  ]);
  for (const missing of [{}, { missing: true }])
    assert.deepEqual(refused(lemons, { ask: "shared-left", among: 7, ...missing }), [
      "question.among: 42 things share equally among 7; none are left over",
    ]);
  assert.deepEqual(refused(lemons, { ask: "shared-left", among: 101, missing: false }), [
    "question.among: must be from 2 to 100",
    "question.missing: must be true, or left out",
  ]);
  assert.deepEqual(refused(dogAndFence, { ask: "shared-left", among: 3 }), [
    "groups[1].holder: a fence hides what stands behind it, and shared-left counts what the picture shows",
  ]);
});

test("shared-left agrees with dealing the things out one at a time", () => {
  for (let count = 1; count <= 24; count++)
    for (let among = 2; among <= 30; among++) {
      let bag = 0;
      let bags = 0;
      for (let k = 0; k < count; k++)
        if (++bag === among) {
          bag = 0;
          bags++;
        }
      const at = scene(plateOf(count));
      const left = { ask: "shared-left", among };
      if (bag === 0 || bags === 0) assert.equal(refused(at, left).length, 1);
      else assert.deepEqual(answer(at, left), { number: bag });
      if (bag === 0) assert.equal(refused(at, { ...left, missing: true }).length, 1);
      else assert.deepEqual(answer(at, { ...left, missing: true }), { number: among - bag });
    }
});

const twoOf = (a: number, b: number) =>
  scene(group("tree", [["animal.bird", a]], "A"), group("tree", [["animal.bird", b]], "B"));

test("times-as-many says how many times one selection holds another", () => {
  const q = { ask: "times-as-many", a: { in: "A" }, b: { in: "B" } };
  assert.deepEqual(ask(twoOf(24, 6), q), {
    proved: true,
    answer: { number: 4 },
    reads: ["groups[0].items[0]", "groups[1].items[0]"],
  });
  const fly = { moves: [{ from: "A", to: "B", count: 4 }] };
  assert.deepEqual(answer(twoOf(24, 6), q, fly), { number: 2 });
  assert.deepEqual(
    answer(twoTrees, {
      ask: "times-as-many",
      a: { of: "fruit.pear", in: "A" },
      b: { of: "fruit.apple", in: "A" },
    }),
    { number: 2 },
  );
  assert.deepEqual(refused(twoOf(6, 24), q), [
    "question.a: holds 6, less than twice the 24 of question.b",
  ]);
  assert.deepEqual(refused(twoOf(6, 6), q), [
    "question.a: holds 6, less than twice the 6 of question.b",
  ]);
  assert.deepEqual(refused(twoOf(15, 6), q), [
    "question.a: holds 15, no whole number of times the 6 of question.b",
  ]);
  assert.deepEqual(refused(twoOf(6, 2), q, { moves: [{ from: "B", to: "A", count: 2 }] }), [
    "question.b: the selection holds nothing to compare with",
  ]);
  assert.deepEqual(refused(twoOf(24, 6), { ...q, b: q.a }), [
    "question.b: is the same selection as question.a",
  ]);
  assert.deepEqual(refused(twoOf(24, 6), { ...q, a: "A" }), [
    'question.a: must be a selection, as {"of": "fruit.apple", "in": "A"}',
  ]);
  assert.deepEqual(refused(dogAndFence, { ...q, a: { in: 0 }, b: { in: 1 } }), [
    "groups[1].holder: a fence hides what stands behind it, and times-as-many counts what the picture shows",
  ]);
});

test("to-equal with times moves things until one holder has so many times the other", () => {
  const q = (times: number, a = "A", b = "B") => ({ ask: "to-equal", a, b, times });
  assert.deepEqual(ask(twoOf(14, 10), q(3)), {
    proved: true,
    answer: { number: 4 },
    reads: ["groups[0].items[0]", "groups[1].items[0]"],
  });
  assert.equal(answer(twoOf(18, 6), q(3)), "a holds 3 times as many as b already");
  assert.equal(
    answer(twoOf(14, 11), q(3)),
    "the two hold 25 in all, which 4 equal parts do not share",
  );
  assert.deepEqual(refused(twoOf(14, 10), q(1)), ["question.times: must be from 2 to 9"]);
  assert.deepEqual(refused(twoOf(14, 10), q(10)), ["question.times: must be from 2 to 9"]);
  // Every count of things passed either way, tried one by one.
  for (let a = 1; a <= 16; a++)
    for (let b = 1; b <= 16; b++)
      for (const times of [2, 3, 5, 9]) {
        const passed: number[] = [];
        for (let k = -b; k <= a; k++) if (a - k === times * (b + k)) passed.push(Math.abs(k));
        const got = answer(twoOf(a, b), q(times));
        if (passed.length === 1 && passed[0] !== 0) assert.deepEqual(got, { number: passed[0] });
        else assert.equal(typeof got, "string");
      }
});

test("the new questions prove their keys as whole tasks, under every order of the options", () => {
  const tasks = [
    {
      scene: buses,
      question: heads("transport.car", 12, 46),
      givens: wheeled,
      options: numbers(2, 4, 5, 10, 11),
      key: 2,
    },
    {
      scene: bigSmall,
      question: kinds("big", 9, 35),
      options: numbers(3, 4, 5, 8, 26),
      key: 1,
    },
    {
      scene: twoOf(24, 6),
      question: { ask: "times-as-many", a: { in: "A" }, b: { in: "B" } },
      options: numbers(3, 4, 6, 18, 30),
      key: 1,
    },
    {
      scene: twoOf(14, 10),
      question: { ask: "to-equal", a: "A", b: "B", times: 3 },
      options: numbers(2, 4, 6, 8, 18),
      key: 1,
    },
    {
      scene: twoOf(24, 6),
      question: { ask: "shared-left", among: 7 },
      options: numbers(2, 3, 4, 5, 6),
      key: 0,
    },
  ];
  for (const task of tasks)
    for (const turned of turns({ solver: "groups", ...task }))
      assert.deepEqual(checkTask(turned), [], task.question.ask);
});

test("a fence refuses every question that counts what the picture shows", () => {
  assert.deepEqual(refused(dogAndFence, { ask: "how-many" }), [
    "groups[1].holder: a fence hides what stands behind it, and how-many counts what the picture shows",
  ]);
  assert.deepEqual(groupsSolver.facts(dogAndFence as never), ["groups[0].items[0]"]);
});

test("the examples of the topics legs-and-ears and attributes prove their keys", () => {
  const tasks = {
    "legs-and-ears 1": {
      scene: wheels,
      question: { ask: "how-many-parts" },
      givens: parts(["transport.bicycle", 2], ["transport.car", 4]),
      options: numbers(4, 8, 10, 11, 16),
      key: 2,
    },
    "legs-and-ears 2": {
      scene: dogs,
      question: { ask: "parts-to-reach", of: "animal.dog", target: 16 },
      givens: parts(dog()),
      options: numbers(2, 3, 4, 8, 16),
      key: 0,
    },
    "legs-and-ears 3": {
      scene: fence,
      question: { ask: "things-from-parts", of: "animal.hen", "parts-in-all": 10 },
      givens: parts(hen()),
      options: numbers(4, 5, 6, 10, 20),
      key: 1,
    },
    "legs-and-ears 4": {
      scene: dogAndFence,
      question: { ask: "things-from-parts", of: "animal.hen", "parts-in-all": 10 },
      givens: parts(dog(), hen()),
      options: numbers(2, 3, 4, 5, 6),
      key: 1,
    },
    "legs-and-ears 5": {
      scene: fence,
      question: { ask: "heads-and-legs", of: "animal.rabbit", heads: 5, "parts-in-all": 14 },
      givens: parts(hen(), ["animal.rabbit", 4]),
      options: numbers(1, 2, 3, 4, 5),
      key: 1,
    },
    "legs-and-ears pens": {
      scene: pens,
      question: { ask: "which-holder-most-parts" },
      givens: parts(["animal.cow", 4], hen(), ["animal.duck", 2]),
      options: texts("A", "B", "C", "A and C", "B and C"),
      key: 0,
    },
    "attributes 5": {
      scene: fruitBaskets,
      question: {
        ask: "which-holder-fits",
        fits: [
          { of: "fruit.apple", count: 3 },
          { of: "fruit.pear", count: 0 },
        ],
      },
      options: texts("A", "B", "C", "D", "None of them"),
      key: 2,
    },
  };
  for (const [name, task] of Object.entries(tasks))
    for (const turned of turns({ solver: "groups", ...task }))
      assert.deepEqual(checkTask(turned), [], name);
});

test("equal groups: in all, in each, how many groups, a double, a half and a quarter", () => {
  const plate = scene(group("plate", [["fruit.apple", 7]]));
  assert.deepEqual(answer(plate, { ask: "total-in-groups", groups: 3 }), { number: 21 });
  assert.deepEqual(answer(plate, { ask: "double", of: "fruit.apple" }), { number: 14 });
  assert.deepEqual(answer(gallery[50], { ask: "total-in-groups", in: 1, groups: 5 }), {
    number: 20,
  });
  assert.deepEqual(answer(gallery[50], { ask: "in-each", into: 6 }), { number: 2 });
  assert.deepEqual(answer(gallery[50], { ask: "quarter" }), { number: 3 });
  assert.deepEqual(answer(gallery[52], { ask: "how-many-groups", size: 6, round: "down" }), {
    number: 3,
  });
  assert.deepEqual(answer(gallery[52], { ask: "how-many-groups", size: 2 }), { number: 11 });
  assert.deepEqual(answer(gallery[51], { ask: "half", in: 0 }), { number: 7 });
  assert.deepEqual(ask(gallery[50], { ask: "in-each", into: 4 }).reads, [
    "groups[0].items[0]",
    "groups[1].items[0]",
    "groups[2].items[0]",
  ]);
});

test("even-out moves the fewest things for every group to hold the same, reading every group", () => {
  assert.deepEqual(ask(gallery[49], { ask: "even-out" }), {
    proved: true,
    answer: { number: 3 },
    reads: [
      "groups[0].items[0]",
      "groups[0].label",
      "groups[1].items[0]",
      "groups[1].label",
      "groups[2].items[0]",
      "groups[2].label",
    ],
  });
  assert.deepEqual(answer(baskets, { ask: "even-out", of: "fruit.tangerine" }), { number: 2 });
  assert.deepEqual(
    answer(baskets, { ask: "even-out" }, { moves: [{ from: "C", to: "B", count: 1 }] }),
    { number: 1 },
  );
});

test("a share that leaves some over, or a count past 10000, is refused with its path", () => {
  const plate = scene(group("plate", [["fruit.apple", 7]]));
  const two = scene(
    { items: [{ thing: "fruit.apple", count: 60, packs: true }] },
    group("plate", [["fruit.pear", 6]]),
  );
  assert.deepEqual(refused(plate, { ask: "total-in-groups", groups: 1 }), [
    "question.groups: must be from 2 to 10000",
  ]);
  assert.deepEqual(refused(two, { ask: "total-in-groups", groups: 2 }), [
    "question.in: total-in-groups reads one holder; name it",
  ]);
  assert.deepEqual(refused(two, { ask: "total-in-groups", in: 0, groups: 167 }), [
    "question.groups: 167 groups of 60 make more than 10000",
  ]);
  assert.deepEqual(answer(two, { ask: "double", in: 0 }), { number: 120 });
  assert.deepEqual(answer(two, { ask: "total-in-groups", in: 0, groups: 166 }), { number: 9960 });
  assert.deepEqual(refused(plate, { ask: "in-each", into: 1 }), [
    "question.into: must be from 2 to 100",
  ]);
  assert.deepEqual(refused(plate, { ask: "in-each", into: 2 }), [
    "question.ask: 7 things do not share equally by 2; some are left over",
  ]);
  assert.deepEqual(refused(plate, { ask: "how-many-groups", size: 3, round: "near" }), [
    "question.round: must be one of up, down",
  ]);
  assert.deepEqual(refused(plate, { ask: "how-many-groups", size: 101 }), [
    "question.size: must be from 2 to 100",
  ]);
  assert.deepEqual(refused(plate, { ask: "quarter" }), [
    "question.ask: 7 things do not share equally by 4; some are left over",
  ]);
  assert.deepEqual(refused(plate, { ask: "half" }), [
    "question.ask: 7 things do not share equally by 2; some are left over",
  ]);
  assert.deepEqual(refused(baskets, { ask: "even-out", in: "A" }), [
    "question.in: not a member of a question even-out",
  ]);
  assert.deepEqual(
    refused(
      scene(group("plate", [["fruit.apple", 4]], "A"), group("plate", [["fruit.apple", 3]], "B")),
      { ask: "even-out" },
    ),
    ["question.ask: 7 things do not share equally among 2 groups"],
  );
  assert.deepEqual(
    refused(
      scene(group("plate", [["fruit.apple", 4]], "A"), group("plate", [["fruit.apple", 4]], "B")),
      { ask: "even-out" },
    ),
    ["question.ask: every group holds the same already"],
  );
  assert.deepEqual(refused(trees, { ask: "even-out" }), [
    "question.ask: every group holds the same already",
  ]);
  const five = scene(
    ...[1, 2, 3, 4, 5].map((k) => group("plate", [["fruit.apple", k]], String(k))),
  );
  assert.deepEqual(refused(five, { ask: "even-out" }), [
    "question.ask: even-out reads two to four groups",
  ]);
  assert.deepEqual(refused(gallery[50], { ask: "even-out" }), [
    "question.ask: even-out names a group by its label, and groups[0] has none",
  ]);
});

test("a question of the things groups hold refuses an empty holder", () => {
  const shared = scene(group(undefined, [["fruit.pear", 7]]), group("box", []), group("box", []));
  assert.deepEqual(refused(shared, { ask: "how-many" }), [
    "groups[1].items: how-many reads the things of groups, and the holder is empty",
  ]);
  assert.deepEqual(answer(scene(shared.groups[0]), { ask: "how-many" }), { number: 7 });
});
