import assert from "node:assert/strict";
import { test } from "node:test";
import type { TubesScene } from "../src/kinds/tubes.ts";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { unread } from "../src/solve/proof.ts";
import { tubesSolver } from "../src/solve/tubes.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("tubes") as TubesScene[];
const answer = (scene: unknown, question: unknown) => {
  const proof = prove("tubes", scene, question);
  return proof.proved ? proof.answer : proof;
};
const refused = (scene: unknown, question: unknown, givens?: unknown) => {
  try {
    prove("tubes", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const numbers = (...ns: number[]) => ns.map((number) => ({ number }));
const b = (ball: string) => ({ ball });

/** The question each scene of the gallery is drawn for, and its answer. */
const asked: [number, unknown, unknown][] = [
  [0, { ask: "top-after" }, { thing: b("red") }],
  [1, { ask: "fewest-moves" }, { number: 3 }],
  [2, { ask: "who-took", of: { card: "B", color: "red" } }, { text: "Mia" }],
  [3, { ask: "fewest-moves" }, { number: 3 }],
  [4, { ask: "fewest-moves" }, { number: 7 }],
  [5, { ask: "top-after", stack: "B" }, { thing: "fruit.banana" }],
  [6, { ask: "top-after" }, { thing: { card: "4", color: "yellow" } }],
  [7, { ask: "fewest-moves", sorted: true }, { number: 6 }],
  [8, { ask: "fewest-moves" }, { number: 15 }],
  [9, { ask: "moved-on", move: 6, onto: "B" }, { number: 2 }],
  [10, { ask: "fewest-moves" }, { number: 6 }],
  [11, { ask: "what-took", who: "Eve" }, { thing: "toy.robot" }],
  [12, { ask: "fewest-moves", sorted: true, same: true }, { number: 6 }],
  [13, { ask: "fewest-moves", onto: "C" }, { number: 9 }],
  [14, { ask: "moved-on", move: 12 }, { number: 3 }],
  [15, { ask: "count-after" }, { number: 5 }],
  [16, { ask: "fewest-moves", sorted: true }, { number: 9 }],
  [17, { ask: "fewest-moves", onto: "D" }, { number: 9 }],
  [18, { ask: "moved-on", move: 20 }, { number: 3 }],
  [19, { ask: "fewest-moves", onto: "D" }, { number: 17 }],
  [20, { ask: "fewest-moves", sorted: true, same: true }, { number: 10 }],
  [21, { ask: "fewest-moves" }, { number: 10 }],
  [22, { ask: "where-after", of: "animal.fish" }, { text: "B" }],
  [23, { ask: "fewest-moves" }, { number: 11 }],
];

test("every scene of the gallery proves the answer of its question, reading every fact", () => {
  assert.equal(asked.length, gallery.length);
  for (const [i, question, value] of asked) {
    const proof = prove("tubes", gallery[i], question);
    assert.deepEqual(proof.proved && proof.answer, value, `scene ${i}`);
    assert.deepEqual(unread(tubesSolver.facts(gallery[i]!), proof.reads), [], `scene ${i}`);
  }
});

test("full tasks of five options prove their keys under every order of the options", () => {
  const tasks = [
    {
      scene: gallery[0],
      question: { ask: "top-after" },
      options: ["red", "blue", "yellow", "green", "pink"].map((c) => ({ thing: b(c) })),
      key: 0,
    },
    {
      scene: gallery[4],
      question: { ask: "fewest-moves" },
      options: numbers(5, 6, 7, 8, 9),
      key: 2,
    },
    {
      scene: gallery[2],
      question: { ask: "who-took", of: { card: "B", color: "red" } },
      options: ["Tom", "Mia", "Leo", "Ann", "Kim"].map((text) => ({ text })),
      key: 1,
    },
    {
      scene: gallery[14],
      question: { ask: "moved-on", move: 12 },
      options: [...numbers(1, 2, 3, 4), { undecided: true }],
      key: 2,
    },
    {
      scene: gallery[22],
      question: { ask: "where-after", of: "animal.fish" },
      options: [{ text: "A" }, { text: "B" }, { text: "C" }, { undecided: true }, { text: "D" }],
      key: 1,
    },
  ];
  for (const task of tasks)
    for (const turned of turns({ solver: "tubes", ...task }))
      assert.deepEqual(checkTask(turned), [], JSON.stringify(task.question));
});

test("the cards are done in turn: tops, counts, places and takes", () => {
  const scene = {
    kind: "tubes",
    stacks: [
      { label: "A", items: [b("red"), b("blue")], capacity: 3 },
      { label: "B", items: [b("green")], capacity: 3 },
    ],
    ops: [
      { do: "move", from: "A", to: "B" },
      { do: "take", from: "B", who: "Ann" },
      { do: "take", from: "A", who: "Bo" },
      { do: "undo" },
      { do: "take", from: "B", who: "Cy" },
    ],
  };
  assert.deepEqual(answer(scene, { ask: "top-after", stack: "A" }), { thing: b("red") });
  assert.deepEqual(answer(scene, { ask: "count-after", stack: "B" }), { number: 0 });
  assert.deepEqual(answer(scene, { ask: "who-took", of: b("green") }), { text: "Cy" });
  assert.deepEqual(answer(scene, { ask: "what-took", who: "Ann" }), { thing: b("blue") });
  assert.deepEqual(answer(scene, { ask: "where-after", of: b("red") }), { text: "A" });
  const empty = prove("tubes", scene, { ask: "top-after", stack: "B" });
  assert.deepEqual(empty, {
    proved: false,
    candidates: [],
    why: "tube B is empty after the cards",
    reads: ["stacks", "ops"],
  });
  const gone = prove("tubes", scene, { ask: "where-after", of: b("blue") });
  assert.ok(!gone.proved && gone.why === "a card took a blue ball away");
});

test("moves: a goal no move reaches, a move past the fewest, and ways that differ", () => {
  const stuck = {
    kind: "tubes",
    stacks: [
      { label: "A", items: [b("red"), b("blue")], capacity: 2 },
      { label: "B", items: [b("blue"), b("red")], capacity: 2 },
    ],
    goal: [{ items: [b("blue"), b("red")] }, { items: [b("red"), b("blue")] }],
  };
  const none = prove("tubes", stuck, { ask: "fewest-moves" });
  assert.ok(!none.proved && none.why === "no moves reach the goal");
  const three = gallery[4]!;
  const past = prove("tubes", three, { ask: "moved-on", move: 8 });
  assert.ok(!past.proved && past.why === "the fewest moves are 7, so there is no move 8");
  const done = prove(
    "tubes",
    { ...three, goal: three.stacks.map((s) => ({ items: s.items })) },
    {
      ask: "fewest-moves",
    },
  );
  assert.deepEqual(done.proved && done.answer, { number: 0 });
  // Two balls of one colour can go first either way: which moves first cannot be told.
  const either = {
    kind: "tubes",
    stacks: [
      { label: "A", items: [b("red"), b("blue")], capacity: 2 },
      { label: "B", items: [b("blue"), b("red")], capacity: 2 },
      { label: "C", items: [], capacity: 2 },
    ],
  };
  const first = prove("tubes", either, { ask: "moved-on", move: 1, sorted: true });
  assert.ok(!first.proved);
  assert.deepEqual(first.candidates, [{ thing: b("blue") }, { thing: b("red") }]);
  assert.equal(first.why, "the ways of fewest moves move a blue ball or a red ball on move 1");
  const task = {
    solver: "tubes",
    scene: either,
    question: { ask: "moved-on", move: 1, sorted: true },
    options: [{ thing: b("blue") }, { thing: b("red") }, { undecided: true }],
    key: 2,
  };
  for (const turned of turns(task)) assert.deepEqual(checkTask(turned), []);
});

test("the search of moves stops at its bound", () => {
  const colours = ["red", "blue", "green", "yellow", "purple", "pink"];
  const scene = {
    kind: "tubes",
    stacks: colours.map((_, i) => ({
      label: String(i + 1),
      items: Array.from({ length: 6 }, (_, j) => b(colours[(i + j) % 6]!)),
      capacity: 8,
    })),
  };
  const proof = prove("tubes", scene, { ask: "fewest-moves", sorted: true });
  assert.ok(!proof.proved && proof.why === "the search stops at 100000 positions");
});

test("a question is refused when the scene cannot answer it", () => {
  const cards = gallery[11]!;
  const fruit = gallery[5]!;
  const pegs = gallery[4]!;
  const balls = gallery[1]!;
  const cases: [unknown, unknown, string, unknown?][] = [
    [
      cards,
      { ask: "top" },
      "question.ask: must be one of top-after, count-after, where-after, who-took, what-took, fewest-moves, moved-on",
    ],
    [
      cards,
      { ask: "top-after", of: "toy.kite" },
      "question.of: not a member of a question top-after",
    ],
    [
      cards,
      { ask: "top-after" },
      "givens.place: not a member of the givens of this solver, which takes none",
      { place: 1 },
    ],
    [
      fruit,
      { ask: "top-after" },
      "question.stack: there are several stacks; name one by its label",
    ],
    [fruit, { ask: "count-after", stack: "Z" }, "question.stack: none of stacks is labelled Z"],
    [
      cards,
      { ask: "what-took", who: "Cy" },
      "question.who: Cy takes nothing after the undos; ask of one who takes once",
    ],
    [
      cards,
      { ask: "who-took", of: "toy.ball" },
      'question.of: "toy.ball" is not an object of the list',
    ],
    [
      cards,
      { ask: "who-took", of: "toy.teddy" },
      "question.of: no card takes a teddy bear; ask of a thing taken once",
    ],
    [
      {
        ...cards,
        ops: [{ do: "take" }, { do: "put", item: "toy.kite" }, { do: "take", who: "Al" }],
      },
      { ask: "who-took", of: "toy.kite" },
      "question.of: a kite is taken 2 times; ask of a thing taken once",
    ],
    [
      { ...cards, ops: [{ do: "take" }] },
      { ask: "who-took", of: "toy.kite" },
      "question.of: card 1 takes it, and names no one",
    ],
    [
      {
        ...cards,
        ops: [
          { do: "take", who: "Al" },
          { do: "take", who: "Al" },
        ],
      },
      { ask: "what-took", who: "Al" },
      "question.who: Al takes 2 times after the undos; ask of one who takes once",
    ],
    [
      cards,
      { ask: "where-after", of: "toy.doll" },
      "question.ask: where-after needs two stacks or more",
    ],
    [
      fruit,
      { ask: "where-after", of: "fruit.kiwi" },
      "question.of: neither the stacks nor the cards hold a kiwi",
    ],
    [
      {
        ...fruit,
        ops: [{ do: "move", from: "B", to: "A" }],
        stacks: [
          { ...fruit.stacks[0]!, items: ["fruit.apple"] },
          { ...fruit.stacks[1]!, items: ["fruit.apple"] },
        ],
      },
      { ask: "where-after", of: "fruit.apple" },
      "question.of: 2 of an apple stand in the stacks after the cards; ask of one",
    ],
    [
      pegs,
      { ask: "where-after", of: "fruit.apple" },
      "question.ask: where-after reads the cards, and the scene has none",
    ],
    [
      { ...pegs, goal: undefined, ops: [{ do: "move", from: "A", to: "C" }] },
      { ask: "where-after", of: "fruit.apple" },
      'question.of: on pegs an item is a disc, as {"disc": 3}',
    ],
    [
      { ...pegs, ops: [{ do: "move", from: "A", to: "C" }] },
      { ask: "where-after", of: { disc: 1 } },
      "goal: the cards' questions do not read a goal; leave it out",
    ],
    [
      { ...pegs, ops: [{ do: "move", from: "A", to: "C" }] },
      { ask: "fewest-moves" },
      "ops: the moves start from the stacks as drawn and read no cards; leave them out",
    ],
    [
      pegs,
      { ask: "fewest-moves", sorted: true },
      "question.sorted: discs of a tower are not sorted by kind",
    ],
    [
      pegs,
      { ask: "fewest-moves", same: true },
      "question.same: discs move by their sizes, not by kind",
    ],
    [pegs, { ask: "fewest-moves", same: 1 }, "question.same: must be true or false"],
    [
      pegs,
      { ask: "fewest-moves", onto: "C" },
      "goal: the scene draws a goal, which the question then does not read; leave it out",
    ],
    [
      { ...balls, goal: undefined },
      { ask: "fewest-moves", sorted: true, onto: "C" },
      "question.onto: the goal is either sorted or onto one stack",
    ],
    [
      { ...balls, goal: undefined },
      { ask: "fewest-moves", onto: "Q" },
      "question.onto: none of stacks is labelled Q",
    ],
    [
      { ...balls, goal: undefined },
      { ask: "fewest-moves" },
      "question.ask: the scene draws no goal; give sorted, or onto a stack",
    ],
    [
      { ...balls, goal: [{ items: [b("red")] }, { items: [] }, { items: [] }] },
      { ask: "fewest-moves" },
      "goal: holds other things than the stacks, and moves keep the same things",
    ],
    [pegs, { ask: "moved-on", move: 0 }, "question.move: must be from 1 to 1000"],
  ];
  for (const [scene, question, problem, givens] of cases)
    assert.ok(
      refused(scene, question, givens).includes(problem),
      `${problem}\n${refused(scene, question, givens).join("\n")}`,
    );
});

test("a task whose picture shows what its question does not read is refused", () => {
  const task = {
    solver: "tubes",
    scene: { ...gallery[4], goal: undefined, ops: undefined },
    question: { ask: "fewest-moves", onto: "C" },
    options: numbers(5, 6, 7, 8, 9),
    key: 2,
  };
  assert.deepEqual(checkTask(task), []);
  const facts = tubesSolver.facts(gallery[1]!);
  assert.deepEqual(facts, [
    "stacks[0].items[0]",
    "stacks[0].items[1]",
    "stacks[0].capacity",
    "stacks[1].items[0]",
    "stacks[1].items[1]",
    "stacks[1].capacity",
    "stacks[2].capacity",
    "goal[0].items[0]",
    "goal[0].items[1]",
    "goal[1].items[0]",
    "goal[1].items[1]",
  ]);
  assert.deepEqual(tubesSolver.facts(gallery[0]!).slice(-4), [
    "ops[0]",
    "ops[1]",
    "ops[2]",
    "ops[3]",
  ]);
  assert.deepEqual(tubesSolver.check({ ask: "fewest-moves", sorted: true }, undefined, undefined), [
    "scene: fewest-moves reads a scene of tubes, the stacks, and the task has none",
  ]);
  assert.deepEqual(tubesSolver.check({ ask: "nothing" }, undefined, undefined).length, 1);
  assert.deepEqual(tubesSolver.solve(undefined, { ask: "count-after" }, {}), {
    proved: false,
    candidates: [],
    why: "the solver reads a scene, and there is none",
    reads: [],
  });
});
