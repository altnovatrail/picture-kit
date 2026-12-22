import assert from "node:assert/strict";
import { test } from "node:test";
import type { MachineScene } from "../src/kinds/machine.ts";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { machineSolver } from "../src/solve/machine.ts";
import { type Option, unread, type Value } from "../src/solve/proof.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("machine") as MachineScene[];
const numbers = (...ns: number[]): Value[] => ns.map((number) => ({ number }));
const texts = (...ts: string[]): Value[] => ts.map((text) => ({ text }));
const undecided: Option = { undecided: true };

const refused = (scene: unknown, question: unknown, givens?: unknown, options?: Option[]) => {
  try {
    prove("machine", scene, question, givens, options ? { options } : undefined);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail(`${JSON.stringify(question)} was not refused`);
};
const refuses = (
  scene: unknown,
  question: unknown,
  problem: string,
  givens?: unknown,
  options?: Option[],
) => {
  const found = refused(scene, question, givens, options);
  assert.ok(
    found.some((p) => p.startsWith(problem)),
    `expected "${problem}", got ${JSON.stringify(found)}`,
  );
};
const one = (ops: string[], values: unknown[]) => ({ kind: "machine", chains: [{ ops, values }] });

/** The task each gallery scene is drawn for: its question, givens, key and four wrong options. */
const tasks: [number, object, object | undefined, Option, Option[]][] = [
  [0, { ask: "value" }, undefined, { number: 24 }, numbers(14, 19, 22, 26)],
  [1, { ask: "value" }, undefined, { number: 13 }, numbers(5, 9, 23, 31)],
  [2, { ask: "value" }, undefined, { number: 15 }, numbers(8, 13, 31, 69)],
  [3, { ask: "op" }, undefined, { text: "×2" }, texts("+5", "-10", "÷2", "+20")],
  [4, { ask: "value" }, undefined, { number: 8 }, numbers(16, 11, 7, 23)],
  [5, { ask: "value" }, undefined, { number: 53 }, numbers(35, 42, 24, 62)],
  [6, { ask: "input" }, undefined, { number: 15 }, numbers(12, 24, 30, 42)],
  [7, { ask: "same" }, undefined, { number: 8 }, numbers(4, 5, 10, 16)],
  [8, { ask: "output", times: 3 }, undefined, { number: 31 }, numbers(7, 15, 21, 63)],
  [9, { ask: "value" }, undefined, { number: 76 }, numbers(38, 86, 58, 80)],
  [10, { ask: "could-go-in" }, undefined, { number: 43 }, numbers(26, 18, 62, 55)],
  [11, { ask: "input" }, undefined, { number: 7 }, numbers(6, 8, 49, 5)],
  [12, { ask: "value" }, undefined, { number: 8 }, numbers(26, 13, 11, 52)],
  [13, { ask: "same" }, undefined, { number: 12 }, numbers(4, 8, 10, 16)],
  [14, { ask: "op" }, undefined, { text: "square" }, texts("×3", "+9", "double", "÷9")],
  [15, { ask: "input" }, undefined, { number: 15 }, numbers(5, 13, 17, 45)],
  [16, { ask: "could-go-in" }, undefined, { number: 24 }, numbers(42, 21, 48, 12)],
  [17, { ask: "output", times: 4 }, undefined, { number: 161 }, numbers(53, 17, 159, 485)],
  [18, { ask: "same" }, undefined, { number: 6 }, numbers(2, 3, 5, 36)],
  [19, { ask: "op" }, undefined, { text: "÷4" }, texts("-4", "÷5", "-10", "halve")],
  [20, { ask: "input" }, undefined, undecided, numbers(6, 18, 12, 36)],
  [21, { ask: "output", times: 7 }, undefined, { number: 40 }, numbers(13, 31, 4, 49)],
  [22, { ask: "output" }, undefined, { number: 10 }, numbers(2, 6, 9, 11)],
  [23, { ask: "output" }, undefined, { number: 8 }, numbers(6, 9, 10, 12)],
  [24, { ask: "input" }, undefined, { number: 7 }, numbers(6, 8, 12, 17)],
  [25, { ask: "value" }, undefined, { number: 10 }, numbers(7, 9, 11, 13)],
  [26, { ask: "op" }, undefined, { text: "-4" }, texts("+4", "-2", "+2", "-5")],
  [27, { ask: "output" }, undefined, { number: 51 }, numbers(21, 50, 56, 61)],
  [28, { ask: "op" }, undefined, { text: "+27" }, texts("+33", "-27", "+17", "+28")],
  [29, { ask: "input" }, undefined, { number: 14 }, numbers(17, 20, 34, 74)],
  [30, { ask: "input" }, undefined, { number: 23 }, numbers(22, 37, 38, 53)],
  [31, { ask: "output" }, undefined, { number: 13 }, numbers(3, 8, 12, 5)],
  [32, { ask: "output" }, undefined, { number: 6 }, numbers(16, 5, 11, 7)],
  [33, { ask: "input" }, undefined, { number: 7 }, numbers(27, 17, 10, 6)],
  [34, { ask: "output" }, undefined, { number: 32 }, numbers(37, 42, 4, 23)],
];

test("the task of every gallery scene is proved, reading every fact, and its key holds among five options in every order", () => {
  assert.equal(tasks.length, gallery.length);
  for (const [n, question, givens, key, others] of tasks) {
    const options = [key, ...others];
    const proof = prove("machine", gallery[n], question, givens, { options });
    if ("undecided" in key) assert.ok(!proof.proved && proof.candidates.length >= 2, `scene ${n}`);
    else assert.deepEqual(proof.proved && proof.answer, key, `scene ${n}`);
    assert.deepEqual(unread(machineSolver.facts(gallery[n]!), proof.reads), [], `scene ${n}`);
    const task = { solver: "machine", scene: gallery[n], question, givens, options, key: 0 };
    for (const t of turns(task)) assert.deepEqual(checkTask(t), [], `scene ${n}`);
  }
});

test("a number goes through forwards, backwards, several times, or from the statement", () => {
  const empty = one(["×2", "+1"], [null, null, null]);
  assert.deepEqual(prove("machine", empty, { ask: "output" }, { input: 5 }), {
    proved: true,
    answer: { number: 11 },
    reads: ["chains[0].ops[0]", "chains[0].ops[1]"],
  });
  assert.deepEqual(
    prove("machine", empty, { ask: "output", times: 2 }, { input: 5 }),
    prove("machine", empty, { ask: "output" }, { input: 11 }),
  );
  const back = prove(
    "machine",
    one(["×2", "+1"], ["?", null, null]),
    { ask: "input" },
    {
      output: 21,
    },
  );
  assert.deepEqual(back.proved && back.answer, { number: 10 });
  // A run that stops on its way round again has no answer.
  const halves = one(["halve"], [6, null]);
  const stops = prove("machine", halves, { ask: "output", times: 2 });
  assert.equal(stops.proved, false);
  assert.match(!stops.proved ? stops.why : "", /run 2 stops/);
  // The digits reversed give many numbers that go in.
  const many = prove("machine", one(["reverse"], ["?", 3]), { ask: "input" });
  assert.equal(many.proved, false);
  assert.deepEqual(!many.proved && many.candidates, numbers(3, 30, 300, 3000, 30000));
  const digits = prove("machine", one(["digit sum"], ["?", 9]), { ask: "value" });
  assert.equal(digits.proved, false);
  assert.match(!digits.proved ? digits.why : "", /^many numbers all fit/);
  const none = prove("machine", one(["×2", "?"], [3, 6, 7]), { ask: "op" }, undefined, {
    options: texts("×3", "halve"),
  });
  assert.equal(none.proved, false);
  assert.deepEqual(!none.proved && none.candidates, []);
  const both = prove("machine", gallery[3], { ask: "op" }, undefined, {
    options: texts("×2", "double", "+3"),
  });
  assert.deepEqual(!both.proved && both.candidates, texts("×2", "double"));
  assert.match(!both.proved ? both.why : "", /"×2" and "double" both fit/);
  const nobody = prove("machine", gallery[10], { ask: "could-go-in" }, undefined, {
    options: [...numbers(1, 2, 3.5, -7), { text: "seven" }],
  });
  assert.equal(nobody.proved, false);
  const named = prove("machine", gallery[7], { ask: "value", chain: "B" });
  assert.equal(named.proved, false, "B alone takes any number in");
  assert.ok(named.reads.every((r) => r.startsWith("chains[1]")));
  const pair = {
    kind: "machine",
    chains: [
      { label: "A", ops: ["square"], values: [null, null] },
      { label: "B", ops: ["×5", "+6"], values: [null, null, null] },
    ],
  };
  const byIndex = prove("machine", pair, { ask: "output", chain: 1 }, { input: 4 });
  assert.deepEqual(byIndex.proved && byIndex.answer, { number: 26 });
  const apart = prove(
    "machine",
    {
      kind: "machine",
      chains: [
        { label: "A", ops: ["+1"], values: ["?", null] },
        { label: "B", ops: ["+2"], values: ["?", null] },
      ],
    },
    { ask: "same" },
  );
  assert.equal(apart.proved, false, "adding 1 and adding 2 never agree");
});

test("a question the scene does not fit is refused, saying why", () => {
  refuses(undefined, { ask: "value" }, "scene: value reads a scene of machine");
  refuses(gallery[0], { ask: "twice" }, "question.ask: must be one of");
  refuses(gallery[0], { ask: "value", times: 2 }, "question.times: not a member");
  refuses(gallery[0], { ask: "value" }, "givens.input: not a member", { input: 3 });
  refuses(gallery[0], { ask: "value" }, "givens: must be an object", 3);
  refuses(gallery[7], { ask: "value" }, "question.chain: the scene has two machines");
  refuses(gallery[7], { ask: "value", chain: "C" }, "question.chain: none of chains is labelled C");
  refuses(gallery[8], { ask: "value" }, "chains[0].values: no tile shows a question mark");
  refuses(gallery[3], { ask: "value" }, "chains[0].ops: a box shows a question mark");
  refuses(
    one(["+1", "+1"], [null, "?", 9]),
    { ask: "value" },
    "chains[0].values[0]: the number that goes in is needed",
  );
  refuses(gallery[2], { ask: "output" }, "chains[0].values: only the tile out may show");
  refuses(gallery[8], { ask: "output" }, "givens.input: the picture shows what goes in", {
    input: 4,
  });
  refuses(
    one(["+1"], [null, null]),
    { ask: "output" },
    "givens.input: the picture shows no number",
  );
  refuses(gallery[8], { ask: "output", times: 11 }, "question.times: must be from 1 to 10");
  refuses(gallery[0], { ask: "input" }, "chains[0].values: only the tile in may show");
  refuses(gallery[8], { ask: "input" }, 'chains[0].values[0]: input asks what goes in; show "?"');
  refuses(gallery[6], { ask: "input" }, "givens.output: the picture shows what comes out", {
    output: 9,
  });
  refuses(
    one(["+1"], ["?", null]),
    { ask: "input" },
    "chains[0].values: the chain shows no number to work back from",
  );
  refuses(gallery[10], { ask: "could-go-in" }, "options: could-go-in answers among the numbers");
  refuses(gallery[0], { ask: "op" }, "chains[0].ops: no box shows a question mark");
  refuses(gallery[0], { ask: "op" }, "chains[0].values: a tile shows a question mark");
  refuses(gallery[0], { ask: "same" }, "chains: same asks for a number that goes into two");
  refuses(
    {
      kind: "machine",
      chains: [
        { label: "A", ops: ["+1"], values: [3, null] },
        { label: "B", ops: ["+2"], values: ["?", null] },
      ],
    },
    { ask: "same" },
    "chains[0].values[0]: the number that goes into both is asked",
  );
  assert.deepEqual(machineSolver.solve(undefined, { ask: "value" }, {}).proved, false);
});

test("the facts are every box and every tile that shows a number or a question mark", () => {
  assert.deepEqual(machineSolver.facts(gallery[2]!), [
    "chains[0].ops[0]",
    "chains[0].ops[1]",
    "chains[0].values[0]",
    "chains[0].values[1]",
    "chains[0].values[2]",
  ]);
  // A task about one machine of two leaves the other's facts unread.
  const problems = checkTask({
    solver: "machine",
    scene: gallery[7],
    question: { ask: "value", chain: "A" },
    options: [...numbers(1, 2), undecided],
    key: 2,
  });
  assert.ok(problems.some((p) => p.startsWith("scene: chains[1].ops[0] is a fact the solver")));
});
