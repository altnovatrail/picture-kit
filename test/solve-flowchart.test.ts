import assert from "node:assert/strict";
import { test } from "node:test";
import type { FlowchartScene } from "../src/kinds/flowchart.ts";
import { SceneError } from "../src/render.ts";
import { type FlowchartQuestion, flowchartSolver } from "../src/solve/flowchart.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { unread } from "../src/solve/proof.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("flowchart") as FlowchartScene[];
const answer = (scene: unknown, question: unknown) => {
  const proof = prove("flowchart", scene, question);
  return proof.proved ? proof.answer : proof;
};
const refused = (scene: unknown, question: unknown, givens?: unknown) => {
  try {
    prove("flowchart", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError, String(error));
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const numbers = (...ns: number[]) => ns.map((number) => ({ number }));
const texts = (...ts: string[]) => ts.map((text) => ({ text }));
const open = (steps: unknown[], output?: number) => ({
  kind: "flowchart",
  input: "?",
  steps,
  ...(output === undefined ? {} : { output }),
});
const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i);

/** The question each scene of the gallery is drawn for, and its answer. */
const asked: [number, FlowchartQuestion, object][] = [
  [0, { ask: "loops" }, { number: 8 }],
  [1, { ask: "input" }, { number: 12 }],
  [2, { ask: "output" }, { number: 127 }],
  [3, { ask: "output" }, { number: 82 }],
  [4, { ask: "count-inputs", from: 1, to: 30, end: "B" }, { number: 10 }],
  [5, { ask: "end" }, { text: "red" }],
  [6, { ask: "output" }, { number: 8 }],
  [7, { ask: "largest-input", from: 1, to: 100 }, { number: 64 }],
  [8, { ask: "count-inputs", from: 1, to: 50 }, { number: 7 }],
  [9, { ask: "loops" }, { number: 6 }],
  [10, { ask: "output" }, { number: 8 }],
  [11, { ask: "input" }, { number: 7 }],
  [12, { ask: "boxes" }, { number: 6 }],
  [13, { ask: "smallest-input", from: 1, to: 100 }, { number: 5 }],
];

test("every scene of the gallery proves the answer of its question, reading every fact", () => {
  assert.equal(asked.length, gallery.length);
  for (const [i, question, value] of asked) {
    const proof = prove("flowchart", gallery[i], question);
    assert.deepEqual(proof.proved && proof.answer, value, `scene ${i}`);
    assert.deepEqual(unread(flowchartSolver.facts(gallery[i]!), proof.reads), [], `scene ${i}`);
  }
});

test("full tasks of five options prove their keys under every order of the options", () => {
  const tasks: [number, object[], number][] = [
    [0, numbers(5, 6, 7, 8, 9), 3],
    [1, numbers(12, 19, 24, 40, 62), 0],
    [2, numbers(63, 100, 127, 128, 255), 2],
    [3, numbers(28, 54, 80, 82, 162), 3],
    [4, numbers(5, 7, 10, 12, 15), 2],
    [6, numbers(5, 8, 9, 35, 44), 1],
    [7, numbers(32, 50, 64, 96, 100), 2],
    [8, numbers(6, 7, 8, 9, 14), 1],
    [9, numbers(4, 5, 6, 7, 131), 2],
    [10, numbers(1, 3, 6, 8, 13), 3],
    [11, numbers(5, 7, 8, 49, 50), 1],
    [12, numbers(3, 4, 6, 8, 12), 2],
    [13, numbers(5, 6, 10, 15, 30), 0],
  ];
  for (const [i, options, key] of tasks) {
    const task = { solver: "flowchart", scene: gallery[i], question: asked[i]![1], options, key };
    for (const turned of turns(task))
      assert.deepEqual(checkTask(turned), [], `scene ${i}: ${JSON.stringify(turned.options)}`);
  }
  const ends = {
    solver: "flowchart",
    scene: gallery[5],
    question: asked[5]![1],
    options: texts("red", "blue"),
    key: 0,
  };
  for (const turned of turns(ends)) assert.deepEqual(checkTask(turned), []);
});

// --- the answers against the rules the flowcharts follow -------------------------------------------

test("the answers agree with what each flowchart works out, input by input", () => {
  // Halving while even leaves the odd part of a number: 1 for the powers of 2 alone.
  const halve = gallery[7]!;
  const powers = range(1, 100).filter((n) => (n & (n - 1)) === 0);
  assert.deepEqual(answer(halve, { ask: "count-inputs", from: 1, to: 100 }), {
    number: powers.length,
  });
  assert.deepEqual(answer(halve, { ask: "smallest-input", from: 1, to: 100 }), { number: 1 });
  // Taking 7 away while 7 or more is left leaves the remainder by 7.
  const sevens = gallery[8]!;
  for (const n of range(0, 40)) {
    const shown = { kind: "flowchart", input: n, steps: sevens.steps };
    assert.deepEqual(answer(shown, { ask: "loops" }), { number: Math.floor(n / 7) });
    assert.deepEqual(answer(shown, { ask: "output" }), { number: n % 7 });
  }
  assert.deepEqual(answer(sevens, { ask: "count-inputs", from: 1, to: 50 }), {
    number: range(1, 50).filter((n) => n % 7 === 3).length,
  });
  // Adding the digits while more than 9 is left gives the digital root.
  const root = { ...gallery[6]!, input: "?" };
  for (const n of [1, 9, 10, 99, 98765, 999_999])
    assert.deepEqual(answer(root, { ask: "output", input: n }), { number: 1 + ((n - 1) % 9) });
  // The ends of the tree: A for multiples of 6, B for the other even numbers, C and D for odd ones.
  const tree = gallery[4]!;
  for (const [end, keep] of [
    ["A", (n: number) => n % 6 === 0],
    ["B", (n: number) => n % 2 === 0 && n % 3 !== 0],
    ["C", (n: number) => n % 2 === 1 && n > 15],
    ["D", (n: number) => n % 2 === 1 && n <= 15],
  ] as const) {
    assert.deepEqual(answer(tree, { ask: "count-inputs", from: 1, to: 30, end }), {
      number: range(1, 30).filter((n) => keep(n)).length,
    });
    for (const n of range(1, 30).filter((n) => keep(n)))
      assert.deepEqual(answer(tree, { ask: "end", input: n }), { text: end }, `${end} ${n}`);
  }
  // 3n + 1: the times round, counted by hand.
  const collatz = { ...gallery[0]!, input: "?" };
  for (const n of range(1, 30)) {
    let [m, times] = [n, 0];
    while (m !== 1) [m, times] = [m % 2 === 0 ? m / 2 : 3 * m + 1, times + 1];
    assert.deepEqual(answer(collatz, { ask: "loops", input: n }), { number: times }, `${n}`);
  }
  // Odd numbers are tripled and even ones halved before 4 is added: 19 comes of 5 and of 30.
  const both = prove("flowchart", gallery[13], { ask: "input", from: 1, to: 100 });
  assert.equal(both.proved, false);
  assert.deepEqual(!both.proved && both.candidates, numbers(5, 30));
  assert.match(!both.proved ? both.why : "", /^more than one input from 1 to 100 gives 19: 5, 30$/);
  assert.deepEqual(answer(gallery[13], { ask: "largest-input", from: 1, to: 100 }), { number: 30 });
  assert.deepEqual(answer(gallery[13], { ask: "count-inputs", from: 1, to: 100 }), { number: 2 });
  // The default inputs run from 0 to 1000.
  assert.deepEqual(answer(gallery[13], { ask: "count-inputs" }), { number: 2 });
  const many = prove("flowchart", open([{ while: "> 9", do: ["digit sum"] }], 1), { ask: "input" });
  assert.match(
    !many.proved ? many.why : "",
    /^more than one input from 0 to 1000 gives 1: 1, 10, 19, 28, 37 and more$/,
  );
});

test("a run that cannot go on, or ends elsewhere, has no answer, and a search past it none either", () => {
  const cases: [unknown, unknown, string][] = [
    [
      { ...gallery[0]!, input: "?" },
      { ask: "output", input: 0 },
      "0 goes in, and then the run takes more than 1000 steps",
    ],
    [
      gallery[7],
      { ask: "largest-input" },
      "0 goes in, and then the run takes more than 1000 steps, so whether it gives 1 is not known",
    ],
    [
      open([{ repeat: 2, do: ["square"] }], 1),
      { ask: "largest-input", from: 30, to: 40 },
      "32 goes in, and then 1024 squared passes 1000000, so whether it gives 1 is not known",
    ],
    [
      open([
        { if: "even", yes: [{ end: "A" }] },
        { repeat: 2, do: ["+ 1"] },
      ]),
      { ask: "end", input: 3 },
      "3 comes out at OUT and stops at no end",
    ],
    [
      open([
        { if: "even", yes: [{ end: "A" }] },
        { repeat: 2, do: ["+ 1"] },
      ]),
      { ask: "output", input: 4 },
      '4 stops at the end "A", so nothing comes out',
    ],
    [
      open(
        [
          { if: "even", yes: ["÷ 2"] },
          { repeat: 2, do: ["+ 1"] },
        ],
        1,
      ),
      { ask: "smallest-input" },
      "no input from 0 to 1000 gives 1",
    ],
    [
      gallery[4],
      { ask: "input", from: 31, to: 31, end: "A" },
      'no input from 31 to 31 stops at the end "A"',
    ],
  ];
  for (const [scene, question, why] of cases) {
    const proof = prove("flowchart", scene, question);
    assert.equal(proof.proved, false, why);
    assert.equal(!proof.proved && proof.why, why);
  }
  // An input whose run would leave the whole numbers does not go through: odd numbers cannot be halved.
  const halves = open(
    [
      { if: "> 10", yes: ["÷ 2"] },
      { repeat: 2, do: ["+ 1"] },
    ],
    8,
  );
  assert.deepEqual(answer(halves, { ask: "count-inputs", from: 0, to: 30 }), { number: 2 });
  assert.deepEqual(answer(halves, { ask: "input", from: 0, to: 9 }), { number: 6 });
  assert.equal(flowchartSolver.solve(undefined, { ask: "output" }, undefined).proved, false);
});

test("a question that the scene does not fit is refused, saying why", () => {
  const digits = [{ while: "> 9", do: ["digit sum"] }];
  const shut = { kind: "flowchart", input: 7, steps: digits };
  const cases: [unknown, unknown, string[], unknown?][] = [
    [shut, "output", ['question: must be an object with ask, as {"ask": "output"}']],
    [shut, { ask: "output", by: 1 }, ["question.by: not a member of a question output"]],
    [
      shut,
      { ask: "run" },
      [
        "question.ask: must be one of output, end, loops, boxes, input, smallest-input, largest-input, count-inputs",
      ],
    ],
    [shut, { ask: "output", input: 3 }, ["question.input: the picture shows 7 going in"]],
    [open(digits), { ask: "output" }, ["question.input: must be a whole number"]],
    [open(digits), { ask: "boxes", input: -1 }, ["question.input: must be from 0 to 1000000"]],
    [
      gallery[1],
      { ask: "output", input: 3 },
      ['output: OUT shows 31, which output does not read; draw it as "?"'],
    ],
    [
      gallery[4],
      { ask: "output", input: 3 },
      ["question: output asks what comes out, and every way stops at an end"],
    ],
    [
      gallery[2],
      { ask: "end" },
      ["question: end asks which end the run stops at, and the flowchart has none"],
    ],
    [
      { kind: "flowchart", input: 4, steps: [{ if: "even", yes: ["+ 1"] }] },
      { ask: "loops" },
      ["question: loops counts the times round a loop, and the flowchart has none"],
    ],
    [
      gallery[2],
      { ask: "count-inputs" },
      [
        'input: the picture shows 3 going in, and count-inputs asks what goes in; draw it as "?"',
        "output: count-inputs asks what gives the output, and OUT shows none; give it a number or ask of an end",
      ],
    ],
    [gallery[1], { ask: "input", from: -1 }, ["question.from: must be from 0 to 1000000"]],
    [gallery[1], { ask: "input", to: 0.5 }, ["question.to: must be a whole number"]],
    [
      gallery[1],
      { ask: "input", from: 10, to: 5 },
      ["question.to: must be 10 or more, as from is"],
    ],
    [
      gallery[1],
      { ask: "input", from: 0, to: 10000 },
      ["question.to: at most 10000 inputs are tried, 0 to 9999"],
    ],
    [
      gallery[4],
      { ask: "input", end: "E" },
      ["question.end: must be an end of the flowchart: A, B, C, D"],
    ],
    [gallery[4], { ask: "input", end: 3 }, ["question.end: must be a text"]],
    [
      gallery[1],
      { ask: "smallest-input", end: "A" },
      [
        "question.end: must be an end of the flowchart, and it has none",
        'output: OUT shows 31, and the question asks of the end "A"; draw it as "?"',
      ],
    ],
    [shut, { ask: "output" }, ["givens: must be an object"], 3],
    [
      shut,
      { ask: "output" },
      ["givens.numbers: not a member of the givens of this solver, which takes none"],
      { numbers: [1] },
    ],
  ];
  for (const [scene, question, problems, givens] of cases)
    assert.deepEqual(refused(scene, question, givens), problems, JSON.stringify(question));
});

test("a task with no scene is refused, and the facts are the steps and the numbers IN and OUT show", () => {
  assert.deepEqual(flowchartSolver.check({ ask: "output" }, undefined, undefined), [
    "scene: output reads a flowchart, and the task has none",
  ]);
  assert.equal(flowchartSolver.check({ ask: "flow" }, undefined, undefined).length, 1);
  assert.deepEqual(flowchartSolver.facts(gallery[0]!), ["steps", "input"]);
  assert.deepEqual(flowchartSolver.facts(gallery[1]!), ["steps", "output"]);
  assert.deepEqual(flowchartSolver.facts(gallery[4]!), ["steps"]);
  // A question that names the input reads only the steps.
  assert.deepEqual(prove("flowchart", gallery[4], { ask: "end", input: 6 }).reads, ["steps"]);
  assert.deepEqual(prove("flowchart", gallery[0], { ask: "boxes" }).reads, ["steps", "input"]);
});
