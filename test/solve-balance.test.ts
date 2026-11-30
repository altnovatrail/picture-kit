import assert from "node:assert/strict";
import { test } from "node:test";
import type { BalanceScene } from "../src/kinds/balance.ts";
import { solve } from "../src/solve/balance.ts";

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
