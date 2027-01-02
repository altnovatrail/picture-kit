import assert from "node:assert/strict";
import { test } from "node:test";
import type { BarsScene } from "../src/kinds/bars-parts.ts";
import { SceneError } from "../src/render.ts";
import { barsSolver } from "../src/solve/bars.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { type Option, unread, type Value } from "../src/solve/proof.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("bars") as BarsScene[];
const numbers = (...ns: number[]): Value[] => ns.map((number) => ({ number }));
const texts = (...ts: string[]): Value[] => ts.map((text) => ({ text }));
const undecided: Option = { undecided: true };

const refused = (scene: unknown, question: unknown, givens?: unknown) => {
  try {
    prove("bars", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail(`${JSON.stringify(question)} was not refused`);
};
const refuses = (scene: unknown, question: unknown, problem: string, givens?: unknown) => {
  const found = refused(scene, question, givens);
  assert.ok(
    found.some((p) => p.startsWith(problem)),
    `expected "${problem}", got ${JSON.stringify(found)}`,
  );
};

/** The task each gallery scene is drawn for: its question, key and four wrong options. */
const tasks: [number, object, Option, Option[]][] = [
  [0, { ask: "value" }, { number: 36 }, numbers(24, 84, 60, 34)],
  [1, { ask: "value" }, { number: 17 }, numbers(73, 28, 23, 13)],
  [2, { ask: "value" }, { number: 12 }, numbers(16, 36, 48, 24)],
  [3, { ask: "value" }, { number: 21 }, numbers(15, 9, 6, 27)],
  [4, { ask: "value" }, { number: 43 }, numbers(25, 36, 11, 50)],
  [5, { ask: "value" }, { number: 84 }, numbers(36, 12, 60, 72)],
  [6, { ask: "value" }, { number: 14 }, numbers(32, 23, 9, 18)],
  [7, { ask: "value" }, { number: 23 }, numbers(37, 14, 46, 30)],
  [8, { ask: "value" }, { number: 45 }, numbers(15, 30, 90, 60)],
  [9, { ask: "total", when: "after" }, { number: 68 }, numbers(72, 76, 60, 80)],
  [10, { ask: "value" }, { number: 24 }, numbers(36, 12, 60, 18)],
  [11, { ask: "value" }, { number: 47 }, numbers(55, 38, 52, 8)],
  [12, { ask: "value" }, { number: 60 }, numbers(45, 30, 75, 15)],
  [13, { ask: "value" }, { number: 6 }, numbers(8, 11, 31, 3)],
  [14, { ask: "value" }, { number: 15 }, numbers(20, 12, 47, 16)],
  [
    15,
    { ask: "most", when: "after" },
    { text: "Cal" },
    [...texts("Ann", "Ben", "Ann and Ben"), undecided],
  ],
  [16, { ask: "unit" }, { number: 13 }, numbers(26, 39, 52, 6.5)],
  [17, { ask: "value" }, { number: 30 }, numbers(15, 45, 90, 60)],
  [18, { ask: "bar", of: "Mum" }, { number: 24 }, numbers(36, 6, 48, 18)],
  [19, { ask: "value" }, { number: 45 }, numbers(27, 9, 18, 72)],
  [20, { ask: "value" }, { number: 32 }, numbers(96, 28, 56, 16)],
  [21, { ask: "value" }, { number: 10 }, numbers(15, 17, 22, 5)],
  [22, { ask: "value" }, { number: 1.35 }, numbers(1.8, 0.9, 8.1, 2.7)],
  [
    23,
    { ask: "difference", of: ["Ann", "Ben"], when: "after" },
    { number: 8 },
    numbers(24, 14, 4, 16),
  ],
  [24, { ask: "bar", of: "Blue" }, undecided, numbers(25, 17, 47, 30)],
  [25, { ask: "value" }, { number: 27 }, numbers(36, 9, 54, 45)],
  [26, { ask: "value" }, { number: 56 }, numbers(43, 38, 49, 63)],
  [27, { ask: "bar", of: "Mia" }, { number: 26 }, numbers(33, 29.5, 78, 92)],
  [28, { ask: "value" }, { number: 91 }, numbers(55, 59, 104, 364)],
  [29, { ask: "value" }, { number: 405 }, numbers(270, 315, 360, 810)],
  [30, { ask: "value" }, { number: 9 }, numbers(11.25, 36, 15, 5)],
  [31, { ask: "value" }, { number: 63 }, numbers(54, 61, 72, 9)],
  [32, { ask: "bar", of: "Dad" }, { number: 42 }, numbers(56, 28, 14, 84)],
  [33, { ask: "bar", of: "Eva" }, { number: 6 }, numbers(3, 12, 30, 2)],
  [34, { ask: "total" }, { number: 150 }, numbers(30, 75, 140, 5400)],
  [35, { ask: "value" }, { number: 2000 }, numbers(1955, 2285, 345, 2300)],
  [36, { ask: "value" }, { number: 384 }, numbers(400, 480, 320, 416)],
  [37, { ask: "value" }, { number: 28 }, numbers(21, 35, 14, 24)],
  [38, { ask: "value" }, { number: 20 }, numbers(10, 120, 17, 60)],
  [39, { ask: "value" }, { number: 16 }, numbers(14, 17, 18, 64)],
  [40, { ask: "value" }, { number: 24 }, numbers(19, 20, 43, 100)],
  [
    41,
    { ask: "ratio", of: ["Red", "Green"] },
    { text: "8 : 15" },
    texts("15 : 8", "2 : 3", "4 : 5", "7 : 15"),
  ],
  [42, { ask: "value" }, { number: 18 }, numbers(17, 16, 50, 20)],
  [43, { ask: "value" }, { number: 40 }, numbers(20, 28, 44, 22)],
  [44, { ask: "value" }, { number: 60 }, numbers(45, 30, 75, 40)],
  [45, { ask: "unit" }, { number: 5 }, numbers(1, 4, 10, 6)],
  [46, { ask: "unit" }, { number: 14 }, numbers(4, 5, 9, 7)],
  [47, { ask: "value" }, { number: 30 }, numbers(60, 24, 36, 20)],
  [48, { ask: "value" }, { number: 4 }, numbers(6, 2, 5, 10)],
  [49, { ask: "value" }, { number: 60 }, numbers(18, 54, 90, 36)],
  [
    50,
    { ask: "ratio", of: ["Ann", "Ben"] },
    { text: "1 : 2" },
    texts("2 : 1", "1 : 3", "3 : 1", "2 : 3"),
  ],
  [
    51,
    { ask: "most" },
    { text: "Pump C" },
    [...texts("Pump A", "Pump B", "Pump A and Pump B"), undecided],
  ],
  [52, { ask: "value" }, { number: 15 }, numbers(5, 20, 45, 12)],
  [53, { ask: "value" }, { number: 60 }, numbers(35, 70, 84, 45)],
  [54, { ask: "value" }, { number: 17.5 }, numbers(12.5, 18.5, 42.5, 15)],
  [55, { ask: "most" }, { text: "B" }, [...texts("A", "A + B", "A and B"), undecided]],
  [56, { ask: "value" }, { number: 15 }, numbers(5, 20, 12, 35)],
  [
    57,
    { ask: "ratio", of: ["A", "B"] },
    { text: "2 : 3" },
    texts("3 : 2", "1 : 2", "3 : 4", "1 : 3"),
  ],
];

test("the task of every gallery scene is proved, reading every fact, and its key holds among five options in every order", () => {
  assert.equal(tasks.length, gallery.length);
  for (const [n, question, key, others] of tasks) {
    const options = [key, ...others];
    const proof = prove("bars", gallery[n], question, undefined, { options });
    if ("undecided" in key) assert.ok(!proof.proved && proof.candidates.length >= 2, `scene ${n}`);
    else assert.deepEqual(proof.proved && proof.answer, key, `scene ${n}`);
    assert.deepEqual(unread(barsSolver.facts(gallery[n]!), proof.reads), [], `scene ${n}`);
    const task = { solver: "bars", scene: gallery[n], question, options, key: 0 };
    for (const t of turns(task)) assert.deepEqual(checkTask(t), [], `scene ${n}`);
  }
});

const pair = (a: number | string, b: number | string, more: object = {}) => ({
  kind: "bars",
  bars: [
    { label: "Ann", parts: [{ label: a }] },
    { label: "Ben", parts: [{ label: b }] },
  ],
  facts: { values: [[typeof a === "number" ? a : 9], [typeof b === "number" ? b : 9]] },
  ...more,
});

test("a question the numbers leave open has candidates, and reads every fact", () => {
  const open = prove("bars", gallery[24], { ask: "bar", of: "Blue" });
  assert.equal(open.proved, false);
  assert.deepEqual(!open.proved && open.candidates, numbers(1, 2, 3, 4, 5, 10, 20));
  assert.match(
    !open.proved ? open.why : "",
    /^the numbers shown leave the bar open: 1, 2, 3 and more all fit/,
  );
  assert.deepEqual(unread(barsSolver.facts(gallery[24]!), open.reads), []);
  const totalOnly = {
    kind: "bars",
    bars: [
      { label: "Ann", parts: [{}] },
      { label: "Ben", parts: [{}] },
    ],
    total: { bars: [0, 1], label: 6 },
    facts: { values: [[2], [4]] },
  };
  const diff = prove("bars", totalOnly, { ask: "difference", of: ["Ann", 1] });
  assert.equal(diff.proved, false);
  assert.deepEqual(!diff.proved && diff.candidates, numbers(4, 2, 0));
  assert.match(!diff.proved ? diff.why : "", /leave the difference open: 4, 2 and 0 all fit/);
  const sum = prove("bars", totalOnly, { ask: "total" });
  assert.deepEqual(sum.proved && sum.answer, { number: 6 });
  const same = prove("bars", pair(40, 40), { ask: "most" });
  assert.equal(same.proved, false);
  assert.deepEqual(!same.proved && same.candidates, texts("Ann", "Ben"));
  assert.match(!same.proved ? same.why : "", /do not tell which of Ann and Ben holds most/);
  const ahead = prove("bars", pair(40, 30), { ask: "most" });
  assert.deepEqual(ahead.proved && ahead.answer, { text: "Ann" });
  const both = prove("bars", gallery[15], { ask: "difference", of: ["Cal", "Ann"], when: "after" });
  assert.deepEqual(both.proved && both.answer, { number: 10 });
  const back = prove("bars", gallery[15], { ask: "difference", of: ["Ann", "Cal"], when: "after" });
  assert.deepEqual(back.proved && back.answer, { number: 10 }, "a difference is never below 0");
  const units = {
    kind: "bars",
    bars: [{ parts: [{ units: 2 }, {}] }],
    braces: [{ from: [0, 0], to: [0, 2], label: 10 }],
    facts: { values: [[6, 4]] },
  };
  const unit = prove("bars", units, { ask: "unit" });
  assert.equal(unit.proved, false);
  assert.deepEqual(!unit.proved && unit.candidates, numbers(4.5, 4, 3.5, 3, 2.5));
  const before = prove("bars", gallery[18], { ask: "unit" });
  assert.deepEqual(before.proved && before.answer, { number: 6 });
  const after = prove("bars", gallery[18], { ask: "unit", when: "after" });
  assert.deepEqual(after.proved && after.answer, { number: 18 });
});

test("a task reads only what bears on its question, so a number that does not is refused", () => {
  const extra = {
    kind: "bars",
    bars: [
      { label: "Ann", parts: [{ label: "?" }, { label: 5 }] },
      { label: "Ben", parts: [{ label: 7 }] },
    ],
    braces: [{ from: [0, 0], to: [0, 2], label: 20 }],
    facts: { values: [[15, 5], [7]] },
  };
  const proof = prove("bars", extra, { ask: "value" });
  assert.deepEqual(proof.proved && proof.answer, { number: 15 });
  assert.deepEqual(
    proof.reads.sort((a, b) => a.localeCompare(b)),
    ["bars[0].parts[0]", "bars[0].parts[1]", "braces[0]"],
  );
  const problems = checkTask({
    solver: "bars",
    scene: extra,
    question: { ask: "value" },
    options: numbers(15, 5, 20),
    key: 0,
  });
  assert.ok(problems.some((p) => p.startsWith("scene: bars[1].parts[0] is a fact the solver")));
});

test("a question the scene does not fit is refused, saying why", () => {
  refuses(undefined, { ask: "value" }, "scene: value reads a scene of bars");
  refuses(gallery[0], { ask: "longest" }, "question.ask: must be one of");
  refuses(gallery[0], { ask: "value", when: "after" }, "question.when: not a member");
  refuses(gallery[0], { ask: "value" }, "givens.input: not a member", { input: 3 });
  refuses(
    gallery[9],
    { ask: "total", when: "later" },
    "question.when: must be one of before, after",
  );
  refuses(
    gallery[16],
    { ask: "unit", when: "after" },
    "question.when: the scene draws no picture after",
  );
  refuses(gallery[9], { ask: "value" }, "bars: no part, brace or total shows a question mark");
  refuses(gallery[0], { ask: "total" }, "bars[0].parts[1].label: shows a question mark");
  refuses(pair(3, 4), { ask: "unit" }, "bars: no part of the picture is drawn in units");
  refuses(
    gallery[9],
    { ask: "unit", when: "after" },
    "after.bars: no part of the picture is drawn in units",
  );
  refuses(pair(3, 4), { ask: "bar", of: "Cal" }, "question.of: none of bars is labelled Cal");
  refuses(
    gallery[9],
    { ask: "bar", of: 2, when: "after" },
    "question.of: there is no after.bars[2]",
  );
  refuses(pair(3, 4), { ask: "difference", of: "Ann" }, "question.of: must name two bars");
  refuses(pair(3, 4), { ask: "difference", of: ["Ann", 0] }, "question.of: names one bar twice");
  refuses(pair(3, 4), { ask: "difference", of: ["Ann", "Cal"] }, "question.of[1]: none of bars");
  const lone = { kind: "bars", bars: [{ parts: [{ label: 3 }] }], facts: { values: [[3]] } };
  refuses(lone, { ask: "total" }, "bars: total needs two bars or more");
  refuses(lone, { ask: "most" }, "bars: most needs two bars or more");
  refuses(
    { ...pair(3, 4), bars: [{ parts: [{ label: 3 }] }, { label: "Ben", parts: [{ label: 4 }] }] },
    { ask: "most" },
    "bars: most answers with a bar's label",
  );
  assert.equal(barsSolver.solve(undefined, { ask: "value" }, undefined).proved, false);
  assert.equal(barsSolver.solve(gallery[9], { ask: "value" }, undefined).proved, false);
});

test("the facts are every number shown, the question mark, the parts in units, the lines, the moves and the bars after", () => {
  assert.deepEqual(
    barsSolver.facts(gallery[14]!).sort((a, b) => a.localeCompare(b)),
    ["bars[0].parts[1]", "bars[1].parts[0]", "bars[2].parts[1]", "lines[0]", "total"],
  );
  assert.deepEqual(
    barsSolver.facts(gallery[19]!).sort((a, b) => a.localeCompare(b)),
    [
      "after.bars[0]",
      "after.bars[0].parts[0]",
      "after.bars[1]",
      "after.bars[1].parts[0]",
      "bars[0].parts[0]",
      "bars[1].parts[0]",
      "braces[0]",
      "moves[0]",
    ],
  );
});
