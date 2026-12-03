import assert from "node:assert/strict";
import { test } from "node:test";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { pigeonholeSolver } from "../src/solve/pigeonhole.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("groups");
const refused = (scene: unknown, question: unknown, givens?: unknown) => {
  try {
    prove("pigeonhole", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const answer = (scene: unknown, question: unknown, givens?: unknown) => {
  const proof = prove("pigeonhole", scene, question, givens);
  return proof.proved ? proof.answer : proof;
};
const numbers = (...ns: number[]) => ns.map((number) => ({ number }));
const balls = (holder: string, ...piles: [string, number][]) => ({
  kind: "groups",
  groups: [{ holder, items: piles.map(([ball, count]) => ({ thing: { ball }, count })) }],
});

test("the topic's examples prove their keys under every order of the options", () => {
  const tasks = [
    {
      scene: balls("jar", ["yellow", 3], ["green", 3]),
      question: { ask: "sure-k-of" },
      givens: { k: 2 },
      options: numbers(1, 2, 3, 4, 6),
      key: 2,
    },
    {
      scene: balls("jar", ["purple", 5], ["orange", 2]),
      question: { ask: "sure-k-of" },
      givens: { k: 1, of: { ball: "orange" } },
      options: numbers(1, 2, 5, 6, 7),
      key: 3,
    },
    {
      scene: balls("box", ["pink", 2], ["orange", 4], ["purple", 7]),
      question: { ask: "sure-k-of" },
      givens: { k: 2 },
      options: numbers(2, 3, 4, 6, 13),
      key: 2,
    },
    {
      scene: balls("basket", ["red", 5], ["blue", 2]),
      question: { ask: "sure-one-of-each" },
      options: numbers(2, 3, 5, 6, 7),
      key: 3,
    },
    {
      scene: balls("box", ["blue", 3], ["yellow", 4], ["green", 5]),
      question: { ask: "sure-k-of" },
      givens: { k: 2, of: { ball: "yellow" } },
      options: numbers(3, 8, 9, 10, 12),
      key: 3,
    },
  ];
  for (const task of tasks)
    for (const turned of turns({ solver: "pigeonhole", ...task }))
      assert.deepEqual(checkTask(turned), [], JSON.stringify(task.givens ?? task.question));
});

test("the unluckiest handful of the gallery's containers, and one more", () => {
  const flowers = gallery[15]; // 4 tulips, 3 sunflowers, 2 roses
  assert.deepEqual(prove("pigeonhole", flowers, { ask: "sure-k-of" }, { k: 2 }), {
    proved: true,
    answer: { number: 4 },
    reads: ["groups[0].items[0]", "groups[0].items[1]", "groups[0].items[2]"],
  });
  assert.deepEqual(answer(flowers, { ask: "sure-k-of" }, { k: 3 }), { number: 7 });
  assert.deepEqual(answer(flowers, { ask: "sure-one-of-each" }), { number: 8 });
  assert.deepEqual(
    answer(flowers, { ask: "sure-one-of-each" }, { of: ["nature.tulip", "nature.sunflower"] }),
    { number: 7 },
  );
  assert.deepEqual(answer(gallery[7], { ask: "sure-k-of" }, { k: 2, of: "toy.basketball" }), {
    number: 6,
  });
});

test("a sure that cannot happen is never sure, an option of its own", () => {
  const jar = balls("jar", ["green", 1], ["red", 4]);
  const two = prove("pigeonhole", jar, { ask: "sure-k-of" }, { k: 2, of: { ball: "green" } });
  assert.deepEqual(two, {
    proved: true,
    answer: { text: "never" },
    reads: ["groups[0].items[0]", "groups[0].items[1]"],
  });
  const five = prove("pigeonhole", jar, { ask: "sure-k-of" }, { k: 5 });
  assert.deepEqual(five.proved && five.answer, { text: "never" });
  const task = {
    solver: "pigeonhole",
    scene: jar,
    question: { ask: "sure-k-of" },
    givens: { k: 2, of: { ball: "green" } },
    options: [{ number: 2 }, { number: 3 }, { number: 5 }, { text: "never" }],
    key: 3,
  };
  assert.deepEqual(checkTask(task), []);
});

test("a question that does not fit the container is refused with its path", () => {
  assert.deepEqual(refused(gallery[0], { ask: "sure-k-of" }, { k: 2 }), [
    "groups: the things are taken from one container, one group",
  ]);
  assert.deepEqual(refused(gallery[16], { ask: "sure-k-of" }, { k: 2 }), [
    "groups[0]: holds one thing only, so every handful is alike",
  ]);
  const twice = balls("jar", ["red", 2], ["red", 3]);
  assert.deepEqual(refused(twice, { ask: "sure-one-of-each" }), [
    "groups[0].items[1]: red balls stand in two items",
  ]);
  assert.deepEqual(refused(gallery[15], { ask: "sure-k-of" }, { k: 0, of: "fruit.apple", n: 1 }), [
    "givens.n: not a member of the givens of sure-k-of",
    "givens.k: must be from 1 to 24",
    "givens.of: the container holds no apples",
  ]);
  assert.deepEqual(refused(gallery[15], { ask: "sure-one-of-each" }, { k: 2, of: [] }), [
    "givens.k: not a member of the givens of sure-one-of-each",
    "givens.of: must hold at least 1",
  ]);
  assert.deepEqual(refused(gallery[15], { ask: "sure-one-of-each" }, { of: ["nature.oak"] }), [
    'givens.of[0]: "nature.oak" is not an object of the list',
  ]);
  assert.deepEqual(refused(gallery[15], { ask: "sure-k-of" }, "two"), [
    "givens: must be an object",
  ]);
  assert.deepEqual(refused(gallery[15], { ask: "sure" }), [
    "question.ask: must be one of sure-k-of, sure-one-of-each",
  ]);
});

test("the facts are the container's items, and no scene proves nothing", () => {
  assert.deepEqual(pigeonholeSolver.facts(gallery[0] as never), [
    "groups[0].items[0]",
    "groups[0].items[1]",
    "groups[1].items[0]",
    "groups[1].items[1]",
  ]);
  assert.equal(pigeonholeSolver.solve(undefined, { ask: "sure-k-of" }, { k: 2 }).proved, false);
  assert.equal(pigeonholeSolver.questions.length, 2);
});

test("a fence hides its things, so nothing is taken from it", () => {
  const fenced = { kind: "groups", groups: [{ holder: "fence", items: [] }] };
  assert.deepEqual(refused(fenced, { ask: "sure-one-of-each" }), [
    "groups[0].holder: a fence hides what stands behind it; the things are taken from a container",
  ]);
});
