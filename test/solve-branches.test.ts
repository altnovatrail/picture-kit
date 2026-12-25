import assert from "node:assert/strict";
import { test } from "node:test";
import { check, SceneError } from "../src/render.ts";
import { branchesSolver } from "../src/solve/branches.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { testQuestion, testWords } from "../src/solve/sorting.ts";
import { turns } from "./uses.ts";

type Offer = { options?: readonly unknown[] };
const refused = (scene: unknown, question: unknown, givens?: unknown, offer?: Offer) => {
  try {
    prove("branches", scene, question, givens, offer);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const answer = (scene: unknown, question: unknown, givens?: unknown, offer?: Offer) => {
  const proof = prove("branches", scene, question, givens, offer);
  assert.ok(proof.proved, JSON.stringify(proof));
  return proof.answer;
};
const texts = (...ts: string[]) => ts.map((text) => ({ text }));
const box = (label: string, branch: string, children?: object[]) => ({
  label,
  branch,
  ...(children ? { children } : {}),
});
const card = (n: string) => ({ thing: { card: n } });

/** A tree of numbers: more than 50, then ends in 5. */
const numbers = {
  kind: "branches",
  root: {
    label: "More than 50?",
    children: [
      { ...box("Ends in 5?", "yes"), children: [box("A", "yes"), box("B", "no")] },
      box("C", "no"),
    ],
  },
};
const tests = { "More than 50?": { "more-than": 50 }, "Ends in 5?": { "ends-in": 5 } };

test("goes-to and count-at send shapes and numbers down a tree of questions", () => {
  assert.deepEqual(answer(numbers, { ask: "goes-to", thing: 75 }, { tests }), { text: "A" });
  assert.deepEqual(answer(numbers, { ask: "goes-to", thing: { card: "62" } }, { tests }), {
    text: "B",
  });
  assert.deepEqual(answer(numbers, { ask: "goes-to", thing: 45 }, { tests }), { text: "C" });
  assert.deepEqual(answer(numbers, { ask: "goes-to", thing: 9995 }, { tests }), { text: "A" });
  assert.deepEqual(
    answer(numbers, { ask: "count-at", box: "B" }, { tests, sort: [52, 65, 81, 99, 30, 70] }),
    { number: 4 },
  );
  const shapes = {
    kind: "branches",
    root: {
      label: "Red?",
      children: [
        box("A", "yes"),
        { ...box("A circle?", "no"), children: [box("B", "yes"), box("C", "no")] },
      ],
    },
  };
  const shapeTests = { tests: { "Red?": { color: "red" }, "A circle?": { shape: "circle" } } };
  assert.deepEqual(
    answer(shapes, { ask: "goes-to", thing: { shape: "circle", color: "blue" } }, shapeTests),
    { text: "B" },
  );
  const task = {
    solver: "branches",
    scene: numbers,
    question: { ask: "goes-to", thing: 75 },
    givens: { tests },
    options: texts("A", "B", "C", "None of them", "D"),
    key: 0,
  };
  for (const t of turns(task)) assert.deepEqual(checkTask(t), []);
  assert.deepEqual(branchesSolver.facts(numbers as never), [
    "root",
    "root.children[0]",
    "root.children[0].children[0]",
    "root.children[0].children[1]",
    "root.children[1]",
  ]);
});

/** A tree whose first question is the "?", with the numbers that went to each box under it. */
const missing = {
  kind: "branches",
  root: {
    ask: true,
    children: [
      box("A", "yes", [card("72"), card("95")]),
      {
        ...box("Ends in 5?", "no"),
        children: [box("B", "yes", [card("35")]), box("C", "no", [card("12")])],
      },
    ],
  },
};
const options = texts("More than 50?", "Less than 30?", "Ends in 5?", "Has a 7?", "More than 90?");
const allTests = {
  tests: {
    "More than 50?": { "more-than": 50 },
    "Less than 30?": { "less-than": 30 },
    "Ends in 5?": { "ends-in": 5 },
    "Has a 7?": { "has-digit": 7 },
    "More than 90?": { "more-than": 90 },
  },
};

test("which-question finds the one question that sends every thing to its box", () => {
  assert.deepEqual(answer(missing, { ask: "which-question" }, allTests, { options }), {
    text: "More than 50?",
  });
  const task = {
    solver: "branches",
    scene: missing,
    question: { ask: "which-question" },
    givens: allTests,
    options,
    key: 0,
  };
  for (const t of turns(task)) assert.deepEqual(checkTask(t), []);
  const none = prove("branches", missing, { ask: "which-question" }, allTests, {
    options: texts("Less than 30?", "Has a 7?"),
  });
  assert.equal(none.proved, false);
  const many = prove(
    "branches",
    missing,
    { ask: "which-question" },
    { tests: { ...allTests.tests, "More than 60?": { "more-than": 60 } } },
    { options: texts("More than 50?", "More than 60?") },
  );
  assert.deepEqual(!many.proved && many.candidates, texts("More than 50?", "More than 60?"));
});

test("a tree that is not one of questions, and givens that do not fit, are refused", () => {
  assert.deepEqual(refused(numbers, { ask: "goes-to", thing: 75 }), [
    'givens: must be an object with tests, as {"tests": {"Red?": {"color": "red"}}}',
  ]);
  assert.deepEqual(
    refused(numbers, { ask: "goes-to", thing: 75 }, { tests: { "Ends in 5?": { "ends-in": 5 } } }),
    ['root.label: givens.tests has no test of "More than 50?"'],
  );
  assert.deepEqual(
    refused(numbers, { ask: "goes-to", thing: { shape: "circle", color: "red" } }, { tests }),
    ["question.thing: a test of the tree cannot read it"],
  );
  assert.deepEqual(refused(numbers, { ask: "goes-to", thing: "fruit.apple" }, { tests }), [
    "question.thing: a test reads a shape or a number",
  ]);
  assert.deepEqual(
    refused(numbers, { ask: "goes-to", thing: 10001 }, { tests: { ...tests, bad: { odd: 1 } } }),
    [
      'givens.tests.bad: must be a test, one of {"color"}, {"shape"}, {"more-than"}, {"less-than"}, {"ends-in"}, {"has-digit"}, {"parity"}, {"leaves"}',
    ],
  );
  assert.deepEqual(refused(numbers, { ask: "goes-to", thing: 10001 }, { tests }), [
    "question.thing: must be from 0 to 10000",
  ]);
  assert.deepEqual(refused(numbers, { ask: "count-at", box: "D" }, { tests, sort: [3] }), [
    "question.box: must be the label of an end box",
    "givens.sort: must hold at least 2",
  ]);
  assert.deepEqual(refused(missing, { ask: "goes-to", thing: 75 }, allTests), [
    'root: goes-to reads a tree with no "?" box',
    "root.children[0].children: goes-to reads a tree with nothing under its end boxes",
  ]);
  const flat = {
    kind: "branches",
    root: { label: "A", children: [{ label: "B" }, { label: "C", branch: "maybe" }] },
  };
  assert.deepEqual(refused(flat, { ask: "goes-to", thing: 3 }, { tests: {} }), [
    "root.children[0]: under an end box stand only the things that went there",
    "root.children[1]: under an end box stand only the things that went there",
  ]);
  const lone = { kind: "branches", root: { label: "A" } };
  assert.deepEqual(refused(lone, { ask: "goes-to", thing: 3 }, { tests: {} }), [
    "root: a tree of questions starts with a question box",
  ]);
  const bracket = {
    kind: "branches",
    bracket: true,
    root: { label: "B", children: [{ label: "B" }, { label: "C" }] },
  };
  assert.deepEqual(
    refused(bracket, { ask: "goes-to", thing: 3 }, { tests: {} })[0],
    "bracket: a tree of questions is no bracket",
  );
  const thingBox = {
    kind: "branches",
    root: { thing: "fruit.apple", children: [box("A", "yes"), box("B", "no")] },
  };
  assert.deepEqual(refused(thingBox, { ask: "goes-to", thing: 3 }, { tests: {} }), [
    "root.thing: a question box asks in words, its label",
  ]);
  const endAsk = {
    kind: "branches",
    root: { label: "Red?", children: [{ ask: true, branch: "yes" }, box("B", "no")] },
  };
  assert.deepEqual(
    refused(endAsk, { ask: "which-question" }, { tests: { "Red?": { color: "red" } } }),
    [
      'root.children[0]: a box is a question with a "yes" and a "no" line below it, or an end box with a label',
    ],
  );
  const bare = {
    kind: "branches",
    root: { ask: true, children: [box("A", "yes", [card("72")]), box("B", "no")] },
  };
  assert.deepEqual(
    refused(bare, { ask: "which-question" }, allTests, { options: texts("Red?", "More than 50?") }),
    [
      'root.children[1]: which-question reads the things under each end box below the "?"',
      "options[0]: an option is a question of givens.tests",
    ],
  );
  assert.deepEqual(refused(numbers, { ask: "which-question" }, { tests }), [
    'root: which-question asks of one "?" box, and the tree has 0',
  ]);
  assert.deepEqual(refused(undefined, { ask: "goes-to", thing: 3 }, { tests }), [
    "scene: goes-to reads a tree of questions, a scene of branches, and the task has none",
  ]);
  assert.equal(branchesSolver.solve(undefined, { ask: "which-question" }, {}).proved, false);
});

test("a test words a set's label and a box's question", () => {
  const words = [
    { color: "red" },
    { shape: "circle" },
    { shape: "oval" },
    { shape: "cross" },
    { "more-than": 50 },
    { "less-than": 30 },
    { "ends-in": 5 },
    { "has-digit": 8 },
    { leaves: { by: 3, left: 0 } },
  ] as const;
  assert.deepEqual(
    words.map((t) => [testWords(t), testQuestion(t)]),
    [
      ["red", "Red?"],
      ["circles", "A circle?"],
      ["ovals", "An oval?"],
      ["crosses", "A cross?"],
      ["more than 50", "More than 50?"],
      ["less than 30", "Less than 30?"],
      ["ends in 5", "Ends in 5?"],
      ["has an 8", "Has an 8?"],
      ["shared by 3", "Shared by 3?"],
    ],
  );
});

test("a tree asks who can share a number, with nothing left", () => {
  const shared = (by: number, left = 0) => ({ leaves: { by, left } });
  const scene = {
    kind: "branches",
    root: {
      label: "Shared by 3?",
      children: [
        { ...box("Shared by 100?", "yes"), children: [box("A", "yes"), box("B", "no")] },
        box("C", "no"),
      ],
    },
  };
  const sharing = { "Shared by 3?": shared(3), "Shared by 100?": shared(100) };
  assert.deepEqual(check(scene, { sheet: "narrow" }), []);
  assert.deepEqual(answer(scene, { ask: "goes-to", thing: 84 }, { tests: sharing }), { text: "B" });
  assert.deepEqual(
    answer(scene, { ask: "count-at", box: "A" }, { tests: sharing, sort: [300, 200, 9900, 63] }),
    { number: 2 },
  );
  assert.deepEqual(
    refused(scene, { ask: "goes-to", thing: 84 }, { tests: { ...sharing, C: shared(3, 1) } }),
    ['givens.tests.C.leaves.left: must be 0, for "shared by" says that nothing is left'],
  );
  const asking = {
    kind: "branches",
    root: { ask: true, children: [box("A", "yes", [card("84")]), box("B", "no", [card("85")])] },
  };
  const offered = {
    "Shared by 3?": shared(3),
    "Shared by 5?": shared(5),
    "More than 50?": { "more-than": 50 },
  };
  assert.deepEqual(
    answer(
      asking,
      { ask: "which-question" },
      { tests: offered },
      { options: texts("Shared by 5?", "Shared by 3?", "More than 50?") },
    ),
    { text: "Shared by 3?" },
  );
});
