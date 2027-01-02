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

/** A fork in two, the left one again in three, the right one in two. */
const ways = (left: (string | undefined)[] = [], right: (string | undefined)[] = []) => {
  const end = (label: string, branch: string | undefined) => ({
    label,
    ...(branch === undefined ? {} : { branch }),
  });
  return {
    kind: "branches",
    root: {
      label: "Start",
      children: [
        { label: "Left", children: ["A", "B", "C"].map((l, i) => end(l, left[i])) },
        { label: "Right", children: ["C", "D"].map((l, i) => end(l, right[i])) },
      ],
    },
  };
};
const chance = (of: string) => ({ ask: "chance-at", of });

test("chance-at adds the chances of every end with the label", () => {
  const proof = prove("branches", ways(), chance("C"));
  assert.deepEqual(proof.proved && proof.answer, { text: "5/12" });
  assert.deepEqual(proof.reads, branchesSolver.facts(ways() as never));
  assert.deepEqual(answer(ways(), chance("A")), { text: "1/6" });
  assert.deepEqual(answer(ways(), chance("D")), { text: "1/4" });
  // 1/2 of 1/5 and 1/2 of 3/4; a label need not be in lowest terms.
  const said = ways(["1/2", "3/10", "2/10"], ["3/4", "1/4"]);
  assert.deepEqual(answer(said, chance("C")), { text: "19/40" });
  assert.deepEqual(answer(said, chance("B")), { text: "3/20" });
  const sure = {
    kind: "branches",
    root: { label: "Start", children: [{ label: "A" }, { label: "A" }] },
  };
  assert.deepEqual(answer(sure, chance("A")), { text: "1" });
  const task = {
    solver: "branches",
    scene: ways(),
    question: chance("C"),
    options: texts("1/3", "2/5", "5/12", "1/2", "7/12"),
    key: 2,
  };
  for (const t of turns(task)) assert.deepEqual(checkTask(t), []);
});

test("the chances of all ends make one whole, as often as walking every way says", () => {
  let seed = 3;
  const next = (n: number) => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return Math.floor((seed / 2147483648) * n);
  };
  type Node = { label: string; children?: Node[] };
  const grow = (deep: number): Node =>
    deep === 0 || next(4) === 0
      ? { label: "ABC"[next(3)]! }
      : { label: "fork", children: Array.from({ length: 2 + next(2) }, () => grow(deep - 1)) };
  for (let k = 0; k < 60; k++) {
    const root = { label: "fork", children: [grow(2), grow(1)] };
    // 216 walkers part evenly at every fork, in two or in three on three levels.
    const at = new Map<string, number>();
    const walk = (node: Node, walkers: number) => {
      if (node.children) for (const c of node.children) walk(c, walkers / node.children.length);
      else at.set(node.label, (at.get(node.label) ?? 0) + walkers);
    };
    walk(root, 216);
    for (const [label, walkers] of at) {
      const { text } = answer({ kind: "branches", grow: "right", root }, chance(label)) as {
        text: string;
      };
      const [top, bottom = 1] = text.split("/").map(Number);
      assert.equal(top! * 216, walkers * bottom, `${label} ${JSON.stringify(root)}`);
    }
  }
});

test("chance-at refuses a tree that does not say how often each line is taken", () => {
  const said = (left: (string | undefined)[]) => refused(ways(left), chance("C"));
  const how = (i: number) =>
    `root.children[0].children[${i}].branch: must be how often the line is taken, as "1/3", on every line of the fork or on none`;
  assert.deepEqual(said(["1/3", "1/3", undefined]), [how(2)]);
  assert.deepEqual(said(["yes", "1/3", "0/3"]), [how(0), how(2)]);
  assert.deepEqual(said(["1/3", "1/3", "1/4"]), [
    "root.children[0].children: the lines are taken 11/12 of the times in all; make them add up to 1",
  ]);
  assert.deepEqual(refused(ways(), chance("E")), ["question.of: no end has the label E"]);
  assert.deepEqual(refused(ways(), chance("Left")), [
    "root.children[0].label: a way goes on from here; only an end may have the label asked",
    "question.of: no end has the label Left",
  ]);
  assert.deepEqual(refused(ways(), { ask: "chance-at" }), ["question.of: must be a text"]);
  assert.deepEqual(refused(ways(), chance("C"), { tests }), [
    "givens.tests: not a member of the givens of this solver, which takes none",
  ]);
  assert.deepEqual(refused(undefined, chance("C")), [
    "scene: chance-at reads a tree of chances, a scene of branches, and the task has none",
  ]);
  const tree = (children: object[], more: object = {}) => ({
    kind: "branches",
    ...more,
    root: { label: "Start", children },
  });
  assert.deepEqual(refused(tree([{ label: "A" }]), chance("A")), [
    "root.children: a fork of a tree of chances has two lines or more",
  ]);
  assert.deepEqual(refused(tree([{ label: "A" }, { ask: true }]), chance("A")), [
    "root.children[1].ask: chance-at reads every node; show what stands there",
  ]);
  assert.ok(
    refused(
      {
        kind: "branches",
        bracket: true,
        root: { label: "A", children: [{ label: "A" }, { label: "B" }] },
      },
      chance("B"),
    ).includes("bracket: a tree of chances is no bracket"),
  );
  assert.deepEqual(
    refused(ways(), chance("C"), undefined, { options: texts("5/12", "1/2", "2/4") }),
    ["options[2]: 2/4 is the same part as options[1], 1/2"],
  );
});
