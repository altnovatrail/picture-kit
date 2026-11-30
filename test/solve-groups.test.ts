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
    "question.ask: must be one of how-many, difference, which-holder-most, which-holder-fewest, which-thing-most, which-thing-fewest, to-equal, to-reach, how-many-kinds, how-many-parts, which-holder-holds",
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
    "question.target: must be from 1 to 100",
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
      "givens.parts[1].count: must be from 1 to 100",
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
  assert.equal(groupsSolver.questions.length, 11);
  assert.deepEqual(groupsSolver.solve(undefined, { ask: "how-many" }, {}).proved, false);
  assert.deepEqual(groupsSolver.facts(gallery[1] as never), [
    "groups[0].items[0]",
    "groups[0].items[1]",
  ]);
});
