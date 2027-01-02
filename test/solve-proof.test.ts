import assert from "node:assert/strict";
import { test } from "node:test";
import { SceneError } from "../src/render.ts";
import { checkTask, prove, solvers, turned } from "../src/solve/index.ts";
import {
  checkOption,
  matches,
  type Option,
  type Proof,
  provesKey,
  sameValue,
  say,
  unread,
  type Value,
} from "../src/solve/proof.ts";
import { turns } from "./uses.ts";

const proved = (answer: Value): Proof => ({ proved: true, answer, reads: [] });
const open = (...candidates: Value[]): Proof => ({
  proved: false,
  candidates,
  why: "the picture allows each",
  reads: [],
});

test("an option of each shape matches the answer of its shape and value alone", () => {
  const cases: [Value, Value][] = [
    [{ number: 6 }, { number: 7 }],
    [{ thing: { ball: "red", label: "A" } }, { thing: { ball: "blue", label: "A" } }],
    [{ text: "Ann" }, { text: "ann" }],
    [{ letter: "B" }, { letter: "C" }],
    [{ truth: true }, { truth: false }],
  ];
  for (const [value, other] of cases) {
    assert.ok(matches(value, proved(value)), JSON.stringify(value));
    assert.ok(!matches(other, proved(value)), JSON.stringify(other));
    assert.ok(!matches(value, open(value, other)), JSON.stringify(value));
    for (const [shape] of cases) if (shape !== value) assert.ok(!sameValue(shape, value));
  }
  assert.ok(!matches({ text: "6" }, proved({ number: 6 })));
  assert.ok(!matches({ thing: "fruit.apple" }, proved({ text: "fruit.apple" })));
});

test("'it cannot be told' matches an unproved answer with two candidates or more", () => {
  const undecided: Option = { undecided: true };
  assert.ok(matches(undecided, open({ number: 1 }, { number: 2 })));
  assert.ok(!matches(undecided, open({ number: 1 })));
  assert.ok(!matches(undecided, open()));
  assert.ok(!matches(undecided, proved({ number: 1 })));
});

test("provesKey wants exactly one matching option, and it is the key", () => {
  const options: Option[] = [
    { number: 3 },
    { number: 4 },
    { number: 5 },
    { number: 6 },
    { undecided: true },
  ];
  assert.deepEqual(provesKey(proved({ number: 5 }), options, 2), []);
  assert.deepEqual(provesKey(proved({ number: 5 }), options, 1), [
    "key: options[2] matches, not options[1]",
  ]);
  assert.deepEqual(provesKey(proved({ number: 9 }), options, 0), [
    "options: none matches; the answer is 9",
  ]);
  assert.deepEqual(provesKey(open({ number: 1 }, { number: 2 }), options, 4), []);
  assert.deepEqual(provesKey(open(), options, 4), [
    "options: none matches; the solver proves no answer, the picture allows each",
  ]);
  const twice: Option[] = [{ text: "A" }, { text: "B" }, { text: "A" }];
  assert.deepEqual(provesKey(proved({ text: "A" }), twice, 0), [
    'options: options[0], options[2] all match; the answer is "A"',
  ]);
  const undecided: Option[] = [{ undecided: true }, { undecided: true }];
  assert.deepEqual(provesKey(open({ letter: "A" }, { letter: "B" }), undecided, 0), [
    "options: options[0], options[1] all match; the solver proves no answer, the picture allows each, so it cannot be told",
  ]);
});

test("say words each value for a problem", () => {
  assert.deepEqual(
    [
      { number: 4 },
      { thing: "fruit.pear" },
      { text: "A" },
      { letter: "C" },
      { truth: true },
      { truth: false },
    ].map((v) => say(v as Value)),
    ["4", "pear", '"A"', "the letter C", "yes", "no"],
  );
});

test("a read covers its member and every member inside it, and nothing beside it", () => {
  const facts = ["groups[0].items[0]", "groups[1].items[0]", "groups[10].items[0]", "goods[0]"];
  assert.deepEqual(unread(facts, ["groups[1]", "goods[0]"]), [
    "groups[0].items[0]",
    "groups[10].items[0]",
  ]);
  assert.deepEqual(unread(facts, ["groups[1].items[0]"]), [
    "groups[0].items[0]",
    "groups[10].items[0]",
    "goods[0]",
  ]);
  assert.deepEqual(unread(["highlight"], ["highlight"]), []);
});

test("an option of no known shape, or a wrong value, is refused with its path", () => {
  const problems = (option: unknown) => {
    const out: string[] = [];
    checkOption(option, "options[0]", out);
    return out;
  };
  const shapes =
    'options[0]: must be one of {"number"}, {"thing"}, {"text"}, {"letter"}, {"truth"}, {"undecided": true}';
  assert.deepEqual(problems(5), [shapes]);
  assert.deepEqual(problems({ number: 5, text: "5" }), [shapes]);
  assert.deepEqual(problems({ word: "five" }), [shapes]);
  assert.deepEqual(problems({ number: "5" }), ["options[0].number: must be a number"]);
  assert.deepEqual(problems({ thing: "fruit.nothing" }), [
    'options[0].thing: "fruit.nothing" is not an object of the list',
  ]);
  assert.deepEqual(problems({ text: "" }), ["options[0].text: must be a text"]);
  assert.deepEqual(problems({ text: "x".repeat(61) }), ["options[0].text: at most 60 characters"]);
  assert.deepEqual(problems({ letter: "b" }), [
    'options[0].letter: must be a capital letter, as "B"',
  ]);
  assert.deepEqual(problems({ truth: "yes" }), ["options[0].truth: must be true or false"]);
  assert.deepEqual(problems({ undecided: false }), ["options[0].undecided: must be true"]);
  assert.deepEqual(problems({ number: 5, note: "x" }), [
    "options[0].note: not a member of an option",
  ]);
  for (const ok of [
    { number: 5 },
    { thing: "fruit.pear" },
    { text: "Ann" },
    { text: "x".repeat(60) },
    { letter: "B" },
    { truth: false },
    { undecided: true },
  ])
    assert.deepEqual(problems(ok), [], JSON.stringify(ok));
});

test("prove refuses an unknown solver, a missing scene, a scene of another kind or a bad one", () => {
  const problems = (name: string, scene: unknown, question: unknown) => {
    try {
      prove(name, scene, question);
    } catch (error) {
      assert.ok(error instanceof SceneError);
      return [...error.problems];
    }
    assert.fail("the task was not refused");
  };
  assert.deepEqual(problems("ropes", undefined, {}), [
    `solver: must be one of ${solvers.map((s) => s.name).join(", ")}`,
  ]);
  assert.deepEqual(problems("groups", undefined, { ask: "how-many" }), [
    "scene: how-many reads a scene of groups, and the task has none",
  ]);
  assert.deepEqual(problems("groups", { kind: "die", dice: [{ top: 1 }] }, { ask: "how-many" }), [
    "scene.kind: the solver groups reads groups",
  ]);
  assert.deepEqual(problems("coins", { kind: "coins" }, { ask: "total" }), [
    "scene: must give goods, groups of money, or both",
  ]);
  // The solver's own check runs on a scene that passed its check, so a broken scene comes first.
  assert.deepEqual(problems("coins", { kind: "coins" }, 7), [
    "scene: must give goods, groups of money, or both",
  ]);
  assert.deepEqual(problems("coins", { kind: "coins", groups: [{ items: [{ coin: 5 }] }] }, 7), [
    'question: must be an object with ask, as {"ask": "total"}',
  ]);
  const names = solvers.map((s) => s.name);
  assert.deepEqual(names.slice(0, 4), ["balance", "groups", "coins", "countfig"]);
  assert.equal(new Set(names).size, names.length);
});

test("checkTask checks the options and the key before it proves", () => {
  const scene = { kind: "groups", groups: [{ items: [{ thing: "animal.cat", count: 3 }] }] };
  const task = { solver: "groups", scene, question: { ask: "how-many" } };
  assert.deepEqual(checkTask({ ...task, options: [{ number: 3 }], key: 1 }), [
    "options: must hold at least 2",
    "key: must be from 0 to 0",
  ]);
  assert.deepEqual(checkTask({ ...task, options: [{ number: 3 }, { count: 2 }], key: 0 }), [
    'options[1]: must be one of {"number"}, {"thing"}, {"text"}, {"letter"}, {"truth"}, {"undecided": true}',
  ]);
  assert.deepEqual(checkTask({ ...task, options: "3", key: 0 } as never), [
    "options: must be a list",
  ]);
  assert.deepEqual(checkTask({ ...task, scene: [], options: [], key: 0 }), [
    "scene: must be an object with a kind",
    "options: must hold at least 2",
  ]);
  const good = {
    ...task,
    options: [{ number: 1 }, { number: 2 }, { number: 3 }, { number: 4 }, { number: 5 }],
    key: 2,
  };
  for (const turned of turns(good)) assert.deepEqual(checkTask(turned), []);
  assert.deepEqual(checkTask({ ...good, key: 3 }), ["key: options[2] matches, not options[3]"]);
});

test("a task with no scene reaches its solver, which refuses a question that reads one", () => {
  const options = [{ number: 2 }, { number: 3 }, { number: 4 }];
  for (const solver of solvers) {
    if (solver.kinds.length === 0) continue;
    for (const ask of solver.questions) {
      const problems = checkTask({ solver: solver.name, question: { ask }, options, key: 0 });
      const told = problems.some((p) => p.startsWith(`scene: ${ask} reads `));
      // order, enumerate, parity and work answer some questions from the statement alone, and so
      // do a few questions of calendar, pattern, piles, balance, bits, graph, tournament, groups,
      // pigeonhole, motion, clock, shade, gears, axes, solids, angles, mirror, signs, knows, rules,
      // labels, fraction, grid, numberline, decimals, do, a, few, questions, of, containers,
      // machine and spinner.
      const alone =
        ["order", "enumerate", "parity", "work"].includes(solver.name) ||
        [
          "halfway",
          "turns-about",
          "steps-apart",
          "first-weekday",
          "weekday-times",
          "member-from-sum",
          "long-value",
          "mean",
          "number-from-mean",
          "count-from-mean",
          "sure-in-one",
          "things-for",
          "boxes-for",
          "count-from-sure",
          "losing-number",
          "fewest-weighings",
          "most-things",
          "first-weighing",
          "false-bag",
          "fewest-weights-to",
          "count-edges",
          "fewest-colours",
          "visit-all",
          "home-again",
          "fewest-calls",
          "two-sides",
          "can-be-degrees",
          "total",
          "draws-from-points",
          "knock-out",
          "points-for-place",
          "mean-speed",
          "from-faces",
          "scaled",
          "teeth",
          "hills",
          "usual-day",
          "share-a-ride",
          "ways-while",
          "sticks",
          "ball",
          "lost-thing",
          "ring-pair",
          "meet-places",
          "hands-at",
          "from-promises",
          "most-apart",
          "sure-votes",
          "pieces-of-row",
          "two-kinds",
          "talk-day",
          "told-crowd",
          "round-talk",
          "who-has",
          "cards-left",
          "what-follows",
          "broken",
          "same-rule",
          "where-to-look",
          "fewest-looks",
          "by-rule",
          "row-from-sum",
          "fraction-row",
          "missing-from-row",
          "which-part",
          "same-date",
          "how-many-dates",
          "how-many-fillings",
          "either-side",
          "endless-value",
          "from-mean",
          "from-parts",
          "can-find",
          "first-mix",
          "fewest-presses",
          "fewest-rounds",
          "fewest-tests",
          "most-told",
          "pure-after",
          "chance-steps",
          "best-split",
        ].includes(ask);
      if (!told) assert.ok(alone, `${solver.name} ${ask}`);
    }
  }
});

test("what a task offers is checked: its options, and its picture options lettered by their places", () => {
  const card = (dot: string, at = "top-left") => ({
    kind: "figure",
    card: { shape: "square", colors: ["white"], marks: [{ at, dot }] },
    show: "result",
  });
  const scene = {
    kind: "figure",
    card: { shape: "square", colors: ["white"], marks: [{ at: "top-left", dot: "red" }] },
    flip: "horizontal",
    show: "ask",
  };
  const task = {
    solver: "figure",
    scene,
    question: { ask: "mirror-image" },
    options: [{ letter: "A" }, { letter: "B" }],
    key: 0,
  };
  assert.deepEqual(checkTask({ ...task, choices: [card("red")] }), [
    "choices: must hold at least 2",
    "choices: 1 scenes for 2 letter options; each picture option is a letter option with its scene",
  ]);
  assert.deepEqual(checkTask({ ...task, choices: "x" } as never), [
    "choices: must be a list",
    "choices: 0 scenes for 2 letter options; each picture option is a letter option with its scene",
  ]);
  assert.deepEqual(
    checkTask({
      ...task,
      choices: [{ kind: "choices", options: ["fruit.pear", "fruit.apple"] }, 7, { kind: "figure" }],
      options: [{ letter: "A" }, { letter: "C" }, { letter: "B" }],
    }),
    [
      "choices[0]: a picture option is a scene of another kind than choices",
      "choices[1]: must be an object with a kind",
      "choices[2].card: must be a card with a shape and colours",
      "options[1].letter: must be B; a picture option is lettered by its place among the letter options, A first",
      "options[2].letter: must be C; a picture option is lettered by its place among the letter options, A first",
    ],
  );
  // The card in the mirror is B's scene, so the key at A is wrong and at B is right.
  const right = { ...task, choices: [card("red"), card("red", "top-right")] };
  assert.deepEqual(checkTask(right), ["key: options[1] matches, not options[0]"]);
  assert.deepEqual(checkTask({ ...right, key: 1 }), []);
  assert.throws(
    () => prove("figure", scene, { ask: "mirror-image" }, undefined, { options: [5] }),
    (error: unknown) =>
      error instanceof SceneError && error.problems[0]!.startsWith("options[0]: must be one of"),
  );
});

test("a turn of the options moves each picture option's scene with it and letters them anew", () => {
  const task = {
    solver: "figure",
    question: { ask: "mirror-image" },
    options: [{ letter: "A" }, { undecided: true as const }, { letter: "B" }, { letter: "C" }],
    choices: ["a", "b", "c"],
    key: 2,
  };
  assert.deepEqual(turned(task, 1), {
    ...task,
    options: [{ undecided: true }, { letter: "A" }, { letter: "B" }, { letter: "C" }],
    choices: ["b", "c", "a"],
    key: 1,
  });
  assert.deepEqual(turned(task, 2).options, [
    { letter: "A" },
    { letter: "B" },
    { letter: "C" },
    { undecided: true },
  ]);
  assert.deepEqual(turned(task, 2).choices, ["b", "c", "a"]);
  assert.deepEqual(turned(task, 2).key, 0);
  const { choices: _, ...plain } = task;
  assert.deepEqual(turned(plain, 1).options, [
    { undecided: true },
    { letter: "B" },
    { letter: "C" },
    { letter: "A" },
  ]);
});
