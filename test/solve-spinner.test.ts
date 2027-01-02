import assert from "node:assert/strict";
import { test } from "node:test";
import type { SpinnerScene } from "../src/kinds/spinner.ts";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { unread } from "../src/solve/proof.ts";
import { chanceText, spinnerSolver } from "../src/solve/spinner.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("spinner") as SpinnerScene[];
const refused = (scene: unknown, question: unknown, givens?: unknown) => {
  try {
    prove("spinner", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const texts = (...ts: string[]) => ts.map((text) => ({ text }));
const numbers = (...ns: number[]) => ns.map((number) => ({ number }));
const ball = (color: string) => ({ thing: { ball: color } });

/** The question each scene of the gallery is drawn for, and its answer. */
const asked: [number, unknown, unknown][] = [
  [0, { ask: "chance", of: { text: "red" } }, { text: "1/2" }],
  [1, { ask: "most-likely" }, { text: "red" }],
  [2, { ask: "chance", of: ball("blue") }, { text: "1/2" }],
  [3, { ask: "least-likely" }, { text: "blue" }],
  [4, { ask: "better", of: ball("red") }, { text: "A" }],
  [5, { ask: "sure-k-of", k: 2 }, { number: 4 }],
  [6, { ask: "chance", of: { thing: "fruit.pear" } }, { text: "1/5" }],
  [7, { ask: "count-result", result: 5 }, { number: 3 }],
  [8, { ask: "likeliest-result" }, { number: 7 }],
  [9, { ask: "chance-result", result: 12 }, { text: "1/9" }],
  [10, { ask: "chance", of: { text: "blue" } }, { text: "1/3" }],
  [11, { ask: "chance-result", result: 5 }, { text: "5/12" }],
  [12, { ask: "sure-one-of-each" }, { number: 13 }],
  [13, { ask: "better", of: { text: "green" } }, { text: "A" }],
  [14, { ask: "sure-k-of", k: 2, of: "fruit.apple" }, { number: 7 }],
  [15, { ask: "count-result", result: 6 }, { number: 2 }],
  [16, { ask: "count-result", result: 1 }, { number: 3 }],
];

test("every scene of the gallery proves the answer of its question, reading every fact", () => {
  assert.equal(asked.length, gallery.length);
  for (const [i, question, value] of asked) {
    const proof = prove("spinner", gallery[i], question);
    assert.deepEqual(proof.proved && proof.answer, value, `scene ${i}`);
    assert.deepEqual(unread(spinnerSolver.facts(gallery[i]!), proof.reads), [], `scene ${i}`);
  }
});

test("full tasks of five options prove their keys under every order of the options", () => {
  const tasks = [
    {
      scene: gallery[0],
      question: { ask: "chance", of: { text: "red" } },
      options: texts("1/4", "1/2", "3/4", "1/3", "2/4"),
      key: 1,
    },
    {
      scene: gallery[1],
      question: { ask: "most-likely" },
      options: [...texts("red", "blue", "green"), { undecided: true as const }, ...texts("yellow")],
      key: 0,
    },
    {
      scene: gallery[4],
      question: { ask: "better", of: ball("red") },
      options: [...texts("A", "B"), { undecided: true as const }],
      key: 0,
    },
    {
      scene: gallery[8],
      question: { ask: "likeliest-result" },
      options: numbers(6, 7, 8, 12, 2),
      key: 1,
    },
    {
      scene: gallery[11],
      question: { ask: "chance-result", result: 5 },
      options: texts("1/3", "5/12", "1/2", "1/12", "1/6"),
      key: 1,
    },
    {
      scene: gallery[12],
      question: { ask: "sure-k-of", k: 3 },
      options: [...numbers(3, 7, 9, 12), { text: "never" }],
      key: 2,
    },
    {
      scene: gallery[7],
      question: { ask: "likeliest-result" },
      options: [...numbers(4, 5, 6, 7), { undecided: true as const }],
      key: 4,
    },
  ];
  for (const task of tasks)
    for (const turned of turns({ solver: "spinner", ...task }))
      assert.deepEqual(checkTask(turned), [], JSON.stringify(task.question));
});

test("outcomes, chances and what is sure", () => {
  const fruit = gallery[6]!;
  const most = prove("spinner", fruit, { ask: "most-likely" });
  assert.deepEqual(most.proved && most.answer, { thing: "fruit.apple" });
  const colour = prove("spinner", fruit, { ask: "most-likely", by: "colour" });
  assert.ok(!colour.proved);
  assert.deepEqual(colour.candidates, texts("yellow", "green"));
  const least = prove("spinner", fruit, { ask: "least-likely" });
  assert.ok(!least.proved);
  assert.deepEqual(least.candidates, [{ thing: "fruit.pear" }, { thing: "fruit.lemon" }]);
  const none = prove("spinner", gallery[0], { ask: "chance", of: { text: "green" } });
  assert.deepEqual(none.proved && none.answer, { text: "0" });
  const numbered: SpinnerScene = {
    kind: "spinner",
    spinners: [
      {
        sectors: [
          { color: "red", text: "1" },
          { color: "blue", text: "X" },
        ],
        label: "A",
      },
    ],
    bags: [{ items: [{ thing: { ball: "red" }, count: 3 }], label: "B" }],
  };
  const one = prove("spinner", numbered, { ask: "chance", spinner: "A", of: { number: 1 } });
  assert.deepEqual(one.proved && one.answer, { text: "1/2" });
  const x = prove("spinner", numbered, { ask: "chance", spinner: 0, of: { text: "X" } });
  assert.deepEqual(x.proved && x.answer, { text: "1/2" });
  const sure = prove("spinner", numbered, { ask: "chance", bag: "B", of: ball("red") });
  assert.deepEqual(sure.proved && sure.answer, { text: "1" });
  const tie = prove("spinner", numbered, { ask: "better", of: { text: "red" }, by: "colour" });
  assert.deepEqual(tie.proved && tie.answer, { text: "A" });
  const jar = prove("spinner", numbered, { ask: "sure-k-of", k: 2, of: { ball: "red" } });
  assert.deepEqual(jar.proved && jar.answer, { number: 2 });
  const never = prove("spinner", gallery[5], { ask: "sure-k-of", k: 2, of: { ball: "green" } });
  assert.deepEqual(never.proved && never.answer, { text: "never" });
  const each = prove("spinner", gallery[2], {
    ask: "sure-one-of-each",
    of: [{ ball: "red" }, { ball: "green" }],
  });
  assert.deepEqual(each.proved && each.answer, { number: 9 });
  const red = prove("spinner", gallery[13], { ask: "better", of: { text: "red" } });
  assert.deepEqual(red.proved && red.answer, { text: "B" });
  const even: SpinnerScene = {
    kind: "spinner",
    spinners: [
      { sectors: [{ color: "red" }, { color: "blue" }], label: "A" },
      { sectors: [{ color: "red" }, { color: "green" }], label: "B" },
    ],
  };
  const both = prove("spinner", even, { ask: "better", of: { text: "red" } });
  assert.ok(!both.proved);
  assert.deepEqual(both.candidates, texts("A", "B"));
  const sums = prove("spinner", gallery[11], { ask: "likeliest-result" });
  assert.deepEqual(sums.proved && sums.answer, { number: 5 });
  const product = prove("spinner", gallery[15], { ask: "chance-result", result: 7 });
  assert.deepEqual(product.proved && product.answer, { text: "0" });
  assert.equal(chanceText({ p: 3, q: 8 }), "3/8");
  assert.equal(chanceText({ p: 1, q: 1 }), "1");
});

test("a spinner its kind refuses to draw proves nothing, and is proved once its angles are written", () => {
  const scene = {
    kind: "spinner",
    spinners: [
      {
        sectors: [
          { color: "red", angle: 24 },
          { color: "blue", angle: 336 },
        ],
      },
    ],
  };
  for (const question of [{ ask: "most-likely" }, { ask: "chance", of: { text: "red" } }]) {
    assert.match(refused(scene, question).join(" "), /degrees/);
    assert.equal(prove("spinner", { ...scene, degrees: true }, question).proved, true);
  }
});

test("questions the scene cannot answer are refused with their paths", () => {
  const plain: SpinnerScene = {
    kind: "spinner",
    spinners: [{ sectors: [{ color: "red" }, { color: "red" }] }],
  };
  const twoJars = gallery[4]!;
  const cases: [unknown, unknown, string][] = [
    [
      gallery[0],
      { ask: "spin" },
      "question.ask: must be one of most-likely, least-likely, chance, better, count-result, chance-result, likeliest-result, sure-k-of, sure-one-of-each, chance-steps, best-split",
    ],
    [
      undefined,
      { ask: "most-likely" },
      "scene: most-likely reads a scene of spinners, jars or a table, and the task has none",
    ],
    [gallery[0], { ask: "chance" }, "question.of: chance reads the outcome it is asked of"],
    [
      gallery[0],
      { ask: "chance", of: { letter: "A" } },
      'question.of: an outcome is a number, a text or a thing, as {"text": "red"}',
    ],
    [
      gallery[0],
      { ask: "chance", of: 3 },
      'question.of: must be one of {"number"}, {"thing"}, {"text"}, {"letter"}, {"truth"}, {"undecided": true}',
    ],
    [gallery[0], { ask: "most-likely", by: "size" }, "question.by: must be one of colour"],
    [
      gallery[2],
      { ask: "most-likely", by: "colour" },
      "question.by: a jar's things answer by themselves; leave by out",
    ],
    [
      plain,
      { ask: "most-likely" },
      "spinners[0]: every outcome is alike, so none is more likely than another",
    ],
    [
      twoJars,
      { ask: "most-likely" },
      'question: most-likely reads one spinner or jar of 2; name it, as {"spinner": 0}',
    ],
    [twoJars, { ask: "most-likely", bag: "C" }, "question.bag: none of bags is labelled C"],
    [
      gallery[13],
      { ask: "chance", spinner: 5, of: { text: "red" } },
      "question.spinner: there is no spinners[5]",
    ],
    [
      gallery[13],
      { ask: "chance", spinner: 0, bag: 0, of: { text: "red" } },
      "question: name a spinner or a jar, not both",
    ],
    [
      gallery[8],
      { ask: "most-likely" },
      "scene: most-likely reads a spinner or jar, and the scene has none",
    ],
    [
      gallery[0],
      { ask: "better", of: { text: "red" } },
      "question.ask: better compares two spinners or jars, or more",
    ],
    [
      { kind: "spinner", spinners: [plain.spinners![0], plain.spinners![0]] },
      { ask: "better", of: { text: "red" } },
      "question.ask: better answers by a label, and a spinner or a jar has none",
    ],
    [
      gallery[0],
      { ask: "count-result", result: 5 },
      "scene: count-result reads two spinners, or a table of two dice",
    ],
    [gallery[7], { ask: "count-result", result: -1 }, "question.result: must be from 0 to 1000"],
    [
      gallery[13],
      { ask: "likeliest-result" },
      "scene: likeliest-result reads two spinners, or a table of two dice",
    ],
    [
      { kind: "spinner", spinners: [gallery[0]!.spinners![0], gallery[0]!.spinners![0]] },
      { ask: "chance-result", result: 2 },
      "spinners[0].sectors[0]: chance-result reads a whole number on every part, and this part has none",
    ],
    [
      gallery[11],
      { ask: "count-result", result: 5 },
      "spinners[0].sectors: count-result counts outcomes alike in chance, and the parts are unequal; ask chance-result",
    ],
    [
      gallery[0],
      { ask: "sure-k-of", k: 2 },
      "scene: sure-k-of reads a jar, and the scene has none",
    ],
    [
      twoJars,
      { ask: "sure-one-of-each" },
      'question: sure-one-of-each reads one jar of 2; name it, as {"bag": 0}',
    ],
    [
      twoJars,
      { ask: "sure-k-of", spinner: 0, k: 2 },
      "question.spinner: not a member of a question sure-k-of",
    ],
    [gallery[2], { ask: "sure-k-of", k: 0 }, "question.k: must be from 1 to 24"],
    [
      gallery[2],
      { ask: "sure-k-of", k: 2, of: { ball: "pink" } },
      "question.of: the jar holds no pink balls",
    ],
    [
      gallery[2],
      { ask: "sure-one-of-each", of: [{ ball: "red" }, "fruit.plum"] },
      'question.of[1]: "fruit.plum" is not an object of the list',
    ],
    [gallery[2], { ask: "sure-one-of-each", of: [] }, "question.of: must hold at least 1"],
    [
      { kind: "spinner", bags: [{ items: [{ thing: { ball: "red" }, count: 3 }] }] },
      { ask: "sure-one-of-each" },
      "bags[0]: holds one thing only, so every handful is alike",
    ],
    [gallery[0], { ask: "chance", of: { text: "red" } }, "givens: must be an object"],
  ];
  for (const [scene, question, problem] of cases) {
    const problems = refused(scene, question, problem.startsWith("givens") ? 5 : undefined);
    assert.ok(problems.includes(problem), `${problem}\n${problems.join("\n")}`);
  }
  assert.deepEqual(spinnerSolver.solve(undefined, { ask: "likeliest-result" }, {}), {
    proved: false,
    candidates: [],
    why: "the solver reads a scene, and there is none",
    reads: [],
  });
});
