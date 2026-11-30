import assert from "node:assert/strict";
import { test } from "node:test";
import type { BalanceScene } from "../src/kinds/balance.ts";
import { SceneError } from "../src/render.ts";
import { balanceSolver, solve } from "../src/solve/balance.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { turns } from "./uses.ts";

const A = { ball: "red", label: "A" } as const;
const B = { ball: "blue", label: "B" } as const;
const C = { ball: "green", label: "C" } as const;
const D = { ball: "purple", label: "D" } as const;

function scene(...scales: BalanceScene["scales"]): BalanceScene {
  return { kind: "balance", scales };
}

test("one balance proves which of two things is heavier", () => {
  const s = scene({ left: ["fruit.pear"], right: ["fruit.apple"], tilt: "left" });
  assert.deepEqual(solve(s, { ask: "heaviest" }), { proved: true, answer: "fruit.pear" });
  assert.deepEqual(solve(s, { ask: "lightest" }), { proved: true, answer: "fruit.apple" });
});

test("a chain of balances proves the heaviest and the lightest", () => {
  const s = scene({ left: [A], right: [B], tilt: "left" }, { left: [B], right: [C], tilt: "left" });
  assert.deepEqual(solve(s, { ask: "heaviest" }), { proved: true, answer: A });
  assert.deepEqual(solve(s, { ask: "lightest" }), { proved: true, answer: C });
});

test("two balances that share the heaviest leave the lightest open", () => {
  const s = scene({ left: [A], right: [B], tilt: "left" }, { left: [A], right: [C], tilt: "left" });
  assert.deepEqual(solve(s, { ask: "heaviest" }), { proved: true, answer: A });
  const lightest = solve(s, { ask: "lightest" });
  assert.equal(lightest.proved, false);
});

test("level balances give how many of one thing balance another", () => {
  const s = scene(
    {
      left: ["fruit.watermelon"],
      right: ["fruit.pear", "fruit.pear", "fruit.pear"],
      tilt: "level",
    },
    { left: ["fruit.pear"], right: ["fruit.apple", "fruit.apple"], tilt: "level" },
  );
  assert.deepEqual(
    solve(s, { ask: "how-many", of: "fruit.apple", balance: ["fruit.watermelon"] }),
    {
      proved: true,
      answer: 6,
    },
  );
});

test("given weights prove which ball weighs 30 g, though not which weighs 10 g", () => {
  const s = scene(
    { left: [A, B], right: [C], tilt: "right" },
    { left: [D], right: [A, B], tilt: "level" },
  );
  const givens = { weights: [10, 20, 30, 40] };
  assert.deepEqual(solve(s, { ask: "weighs", weight: 30 }, givens), { proved: true, answer: D });
  assert.deepEqual(solve(s, { ask: "weighs", weight: 40 }, givens), { proved: true, answer: C });
  assert.equal(solve(s, { ask: "weighs", weight: 10 }, givens).proved, false);
});

test("balances that contradict each other prove nothing", () => {
  const s = scene({ left: [A], right: [B], tilt: "left" }, { left: [B], right: [A], tilt: "left" });
  assert.equal(solve(s, { ask: "heaviest" }).proved, false);
});

const ask = (s: unknown, question: unknown, givens?: unknown) =>
  prove("balance", s, question, givens);
const refused = (s: unknown, question: unknown, givens?: unknown) => {
  try {
    prove("balance", s, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};

test("the solver of balances reads every balance and answers a thing, a number or a truth", () => {
  const s = scene({ left: [A], right: [B], tilt: "left" }, { left: [B], right: [C], tilt: "left" });
  assert.deepEqual(ask(s, { ask: "heaviest" }), {
    proved: true,
    answer: { thing: A },
    reads: ["scales[0]", "scales[1]"],
  });
  const heavier = ask(s, { ask: "heavier", a: C, b: A });
  assert.deepEqual(heavier.proved && heavier.answer, { truth: false });
  const level = scene(
    { left: ["fruit.watermelon"], right: ["fruit.pear", "fruit.pear"], tilt: "level" },
    { left: ["fruit.pear"], right: ["fruit.apple", "fruit.apple"], tilt: "level" },
  );
  const many = ask(level, { ask: "how-many", of: "fruit.apple", balance: ["fruit.watermelon"] });
  assert.deepEqual(many.proved && many.answer, { number: 4 });
  const givens = { weights: [10, 20, 30, 40] };
  const s4 = scene(
    { left: [A, B], right: [C], tilt: "right" },
    { left: [D], right: [A, B], tilt: "level" },
  );
  const weighs = ask(s4, { ask: "weighs", weight: 30 }, givens);
  assert.deepEqual(weighs.proved && weighs.answer, { thing: D });
  assert.deepEqual(balanceSolver.facts(s4), ["scales[0]", "scales[1]"]);
});

test("a possible tie leaves the heaviest or lightest undecided among the things it may be", () => {
  const s = scene({ left: [A], right: [B], tilt: "left" }, { left: [A], right: [C], tilt: "left" });
  const lightest = ask(s, { ask: "lightest" });
  assert.deepEqual(lightest, {
    proved: false,
    candidates: [{ thing: B }, { thing: C }],
    why: "a tie is possible, and the balances allow each of them",
    reads: ["scales[0]", "scales[1]"],
  });
  const task = {
    solver: "balance",
    scene: s,
    question: { ask: "lightest" },
    options: [{ thing: A }, { thing: B }, { thing: C }, { undecided: true }, { thing: D }],
    key: 3,
  };
  for (const turned of turns(task)) assert.deepEqual(checkTask(turned), []);
});

test("candidates that solve names become values; reasons leave a proof with none", () => {
  const s = scene({ left: [A, B], right: [C], tilt: "level" });
  const open = ask(s, { ask: "heavier", a: A, b: B });
  assert.deepEqual(!open.proved && open.candidates, [{ truth: false }, { truth: true }]);
  const contradict = scene(
    { left: [A], right: [B], tilt: "left" },
    { left: [B], right: [A], tilt: "left" },
  );
  assert.deepEqual(ask(contradict, { ask: "heaviest" }), {
    proved: false,
    candidates: [],
    why: "the balances contradict each other",
    reads: ["scales[0]", "scales[1]"],
  });
  const nothing = ask(s, { ask: "weighs", weight: 40 }, { weights: [10, 20, 30, 40] });
  assert.deepEqual(!nothing.proved && nothing.why, "nothing weighs that");
  const half = scene({ left: [A, A], right: [B, B, B], tilt: "level" });
  const ratio = ask(half, { ask: "how-many", of: A, balance: [B] }, { weights: [2, 3] });
  assert.deepEqual(ratio, {
    proved: false,
    candidates: [],
    why: "no whole number of things balances",
    reads: ["scales[0]"],
  });
  assert.equal(balanceSolver.solve(undefined, { ask: "heaviest" }, {}).proved, false);
});

test("a question about balances that is wrong, or names a thing on no balance, is refused", () => {
  const s = scene({ left: [A], right: [B], tilt: "left" });
  assert.deepEqual(refused(s, { ask: "weighs", weight: 0 }), [
    "question.weight: must be from 1 to 1000",
  ]);
  assert.deepEqual(refused(s, { ask: "heavier", a: C, b: "fruit.nothing" }), [
    "question.a: green ball C is on no balance",
    'question.b: "fruit.nothing" is not an object of the list',
  ]);
  assert.deepEqual(refused(s, { ask: "how-many", of: A, balance: [] }), [
    "question.balance: must hold at least 1",
  ]);
  assert.deepEqual(refused(s, { ask: "heaviest" }, { weights: [1], order: true }), [
    "givens.order: not a member of the givens of balances",
    "givens.weights: 1 weights for 2 different things",
  ]);
  assert.deepEqual(refused(s, { ask: "heaviest" }, { weights: [0, 2] }), [
    "givens.weights[0]: must be from 1 to 1000",
  ]);
  assert.deepEqual(refused(s, { ask: "heaviest" }, []), ["givens: must be an object"]);
  const crowd = scene({
    left: [A, B, C, D],
    right: ["fruit.pear", "fruit.apple", "fruit.lemon", "fruit.kiwi"],
    tilt: "level",
  });
  assert.deepEqual(refused(crowd, { ask: "heaviest" }), [
    "scales: at most 7 different things for the solver",
  ]);
});
