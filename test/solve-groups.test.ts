import assert from "node:assert/strict";
import { test } from "node:test";
import { SceneError } from "../src/render.ts";
import { groupsSolver } from "../src/solve/groups.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("groups");
const ask = (scene: unknown, question: unknown) => prove("groups", scene, question);
const refused = (scene: unknown, question: unknown, givens?: unknown) => {
  try {
    prove("groups", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};

const twoTrees = gallery[0]; // A: 6 pears, 3 apples; B: 8 pears, 4 apples
const baskets = gallery[3]; // A: 7, B: 5, C: 9 tangerines
const bush = gallery[1]; // 8 roses, 3 butterflies

test("how-many counts a thing, a holder, or everything, and names the items it read", () => {
  assert.deepEqual(ask(twoTrees, { ask: "how-many", of: "fruit.pear" }), {
    proved: true,
    answer: { number: 14 },
    reads: ["groups[0].items[0]", "groups[1].items[0]"],
  });
  assert.deepEqual(ask(twoTrees, { ask: "how-many", in: "B" }), {
    proved: true,
    answer: { number: 12 },
    reads: ["groups[1].items[0]", "groups[1].items[1]"],
  });
  assert.deepEqual(ask(twoTrees, { ask: "how-many", of: "fruit.apple", in: 0 }).proved, true);
  const all = ask(twoTrees, { ask: "how-many" });
  assert.deepEqual(all.proved && all.answer, { number: 21 });
  assert.equal(all.reads.length, 4);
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
  const fewest = ask(baskets, { ask: "which-holder-fewest" });
  assert.deepEqual(fewest.proved && fewest.answer, { text: "B" });
  const apples = ask(twoTrees, { ask: "which-holder-fewest", of: "fruit.apple" });
  assert.deepEqual(apples.proved && apples.answer, { text: "A" });
  const tie = ask(gallery[9], { ask: "which-holder-most" });
  assert.equal(tie.proved, false);
  assert.deepEqual(!tie.proved && tie.candidates, []);
  assert.match(!tie.proved ? tie.why : "", /1 and 2 and 3 hold 5 each/);
});

test("the thing there are most or fewest of; a tie has no answer", () => {
  const most = ask(bush, { ask: "which-thing-most" });
  assert.deepEqual(most.proved && most.answer, { thing: "nature.rose" });
  const fewest = ask(gallery[15], { ask: "which-thing-fewest" });
  assert.deepEqual(fewest.proved && fewest.answer, { thing: "nature.rose" });
  const inB = ask(twoTrees, { ask: "which-thing-most", in: "B" });
  assert.deepEqual(inB.proved && inB.answer, { thing: "fruit.pear" });
  assert.deepEqual(inB.reads, ["groups[1].items[0]", "groups[1].items[1]"]);
  const tied = {
    kind: "groups",
    groups: [
      { items: [{ thing: "animal.cat", count: 2 }] },
      { items: [{ thing: "animal.dog", count: 2 }] },
    ],
  };
  const tie = ask(tied, { ask: "which-thing-most" });
  assert.equal(tie.proved, false);
  assert.match(!tie.proved ? tie.why : "", /cats and dogs are 2 each/);
});

test("difference compares two selections, things or holders", () => {
  const things = ask(bush, {
    ask: "difference",
    a: { of: "nature.rose" },
    b: { of: "animal.butterfly" },
  });
  assert.deepEqual(things.proved && things.answer, { number: 5 });
  assert.deepEqual(things.reads, ["groups[0].items[0]", "groups[0].items[1]"]);
  const holders = ask(gallery[6], { ask: "difference", a: { in: "Ben" }, b: { in: "Ann" } });
  assert.deepEqual(holders.proved && holders.answer, { number: 4 });
});

test("to-equal halves an even difference; an odd one has no answer", () => {
  const jars = ask(gallery[6], { ask: "to-equal", a: "Ann", b: "Ben" });
  assert.deepEqual(jars.proved && jars.answer, { number: 2 });
  const tangerines = ask(baskets, { ask: "to-equal", a: 1, b: "C", of: "fruit.tangerine" });
  assert.deepEqual(tangerines, {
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
  const more = ask(baskets, { ask: "to-reach", target: 10, in: "B" });
  assert.deepEqual(more, { proved: true, answer: { number: 5 }, reads: ["groups[1].items[0]"] });
  const past = ask(baskets, { ask: "to-reach", target: 6, in: "C" });
  assert.equal(past.proved, false);
  assert.match(!past.proved ? past.why : "", /more than 6 already/);
});

test("a question that is wrong, or names what the scene does not hold, is refused with its path", () => {
  assert.deepEqual(refused(twoTrees, "how many?"), [
    'question: must be an object with ask, as {"ask": "how-many"}',
  ]);
  assert.deepEqual(refused(twoTrees, { ask: "how-much" }), [
    "question.ask: must be one of how-many, difference, which-holder-most, which-holder-fewest, which-thing-most, which-thing-fewest, to-equal, to-reach",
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
  assert.deepEqual(refused(twoTrees, { ask: "how-many" }, { count: 3 }), [
    "givens.count: not a member of the givens of this solver, which takes none",
  ]);
  assert.deepEqual(refused(twoTrees, { ask: "how-many" }, 3), ["givens: must be an object"]);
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
  assert.deepEqual(refused(bush, { ask: "which-holder-most" }), [
    "question.ask: which-holder-most needs two groups or more",
    "question.ask: which-holder-most names a group by its label, and groups[0] has none",
  ]);
  const twins = {
    kind: "groups",
    groups: [
      { label: "A", items: [{ thing: "animal.cat", count: 2 }] },
      { label: "A", items: [{ thing: "animal.cat", count: 3 }] },
    ],
  };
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

test("a fact the question does not read refuses the task: the picture distracts", () => {
  const task = {
    solver: "groups",
    scene: twoTrees,
    question: { ask: "how-many", of: "fruit.pear" },
    options: [{ number: 14 }, { number: 9 }, { number: 21 }, { number: 6 }, { number: 8 }],
    key: 0,
  };
  assert.deepEqual(checkTask(task), [
    "scene: groups[0].items[1] is a fact the solver did not read; the task does not need it",
    "scene: groups[1].items[1] is a fact the solver did not read; the task does not need it",
  ]);
  const pears = {
    kind: "groups",
    groups: [
      { holder: "tree", label: "A", items: [{ thing: "fruit.pear", count: 6 }] },
      { holder: "tree", label: "B", items: [{ thing: "fruit.pear", count: 8 }] },
    ],
  };
  for (const turned of turns({ ...task, scene: pears })) assert.deepEqual(checkTask(turned), []);
});

test("the gallery's tasks of groups prove their keys under every order of the options", () => {
  const numbers = (...ns: number[]) => ns.map((number) => ({ number }));
  const tasks = [
    {
      scene: baskets,
      question: { ask: "which-holder-most" },
      options: [{ text: "A" }, { text: "B" }, { text: "C" }, { text: "D" }, { undecided: true }],
      key: 2,
    },
    {
      scene: gallery[6],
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
  ];
  for (const task of tasks)
    for (const turned of turns({ solver: "groups", ...task }))
      assert.deepEqual(checkTask(turned), [], JSON.stringify(task.question));
});

test("the solver lists its questions and reads no missing scene", () => {
  assert.equal(groupsSolver.questions.length, 8);
  assert.deepEqual(groupsSolver.solve(undefined, { ask: "how-many" }, {}).proved, false);
  assert.deepEqual(groupsSolver.facts(gallery[1] as never), [
    "groups[0].items[0]",
    "groups[0].items[1]",
  ]);
});
