import assert from "node:assert/strict";
import { test } from "node:test";
import { checkTask } from "../src/solve/index.ts";
import { refusals, told } from "./uses.ts";

const both = { when: "start", turn: [1, 2] };
const runOut = (glasses: number[], ...plan: object[]) =>
  told("sandglasses", { ask: "run-out" }, { glasses, plan });
const canTime = (glasses: number[], time: number) =>
  told("sandglasses", { ask: "can-time" }, { glasses, time });
const turns = (glasses: number[], time: number) =>
  told("sandglasses", { ask: "fewest-turns" }, { glasses, time });
const never = (glasses: number[], ...numbers: number[]) =>
  told("sandglasses", { ask: "cannot-time" }, { glasses }, undefined, numbers);

test("run-out plays a plan to the end of the glass turned last", () => {
  assert.equal(runOut([5, 8], both, { when: 1, turn: [1] }, { when: 2, turn: [1] }), 11);
  const begun = { when: 1, turn: [], begin: true };
  assert.equal(runOut([7, 11], both, begun, { when: 2, turn: [2] }), 15);
  assert.equal(runOut([3, 5], both, { when: 1, turn: [1] }, { when: 2, turn: [1] }), 7);
  assert.equal(runOut([4, 9], { when: "start", turn: [2] }), 9);
  // The glasses of 3 and 6 run out together at 6, and one step turns both.
  const twice = [both, { when: 1, turn: [1] }, { when: 2, turn: [1, 2] }, { when: 1, turn: [2] }];
  assert.equal(runOut([3, 6], ...twice), 12);
  // A glass turned while it runs gives back what has run down.
  assert.equal(runOut([2, 9], both, { when: 1, turn: [2] }), 4);
});

test("a step whose glass does not run out next is refused", () => {
  const ask = { ask: "run-out" };
  const problems = (glasses: number[], ...plan: object[]) =>
    refusals("sandglasses", ask, { glasses, plan });
  assert.deepEqual(problems([5, 8], both, { when: 2, turn: [1] }), [
    "givens.plan[1].when: glass 1 runs out next, not glass 2",
  ]);
  assert.deepEqual(
    problems([5, 8, 5], { when: "start", turn: [1, 2, 3] }, { when: 2, turn: [1] }),
    ["givens.plan[1].when: glass 1 and 3 runs out next, not glass 2"],
  );
  const one = { when: "start", turn: [1] };
  const idle = { when: 1, turn: [] };
  assert.deepEqual(problems([5, 8], one, idle, { when: 1, turn: [1] }), [
    "givens.plan[2].when: no glass runs any more",
  ]);
  assert.deepEqual(problems([5, 8], both), [
    "givens.plan[0].turn: run-out asks when the glass turned last runs out; the last step turns one glass",
  ]);
  assert.deepEqual(problems([5, 8], { when: 1, turn: [1, 1] }, [], { when: "start", turn: [3] }), [
    'givens.plan[0].when: the first step is at the "start"',
    "givens.plan[0].turn[1]: glass 1 is turned twice",
    'givens.plan[1]: must be a step, as {"when": "start", "turn": [1, 2]}',
    "givens.plan[2].when: only the first step is at the start; name the glass that runs out",
    "givens.plan[2].turn[0]: must be from 1 to 2",
  ]);
  const begin = { begin: true };
  const late = { when: 1, turn: [1], begin: false };
  assert.deepEqual(problems([5, 8], { ...both, ...begin }, { ...late, ...begin }, late), [
    "givens.plan[2].begin: must be true, or left out",
    "givens.plan[1].begin: the count begins at one step alone",
  ]);
});

test("cannot-time names the one moment that never comes", () => {
  assert.equal(never([7, 9], 9, 11, 12, 14, 16), 12);
  assert.equal(never([7, 9], 9, 11), "no number offered never can be");
  assert.equal(never([7, 9], 8, 9, 12), "more than one number offered never can be: 8, 12");
  assert.equal(canTime([5, 7], 9), true);
  assert.equal(canTime([5, 7], 8), false);
});

test("fewest-turns counts the turns at the start too", () => {
  assert.equal(turns([3, 7], 8), 5);
  assert.equal(turns([4, 7], 10), 4);
  assert.equal(turns([3, 5], 5), 1);
  assert.equal(turns([5, 7], 8), "no glass can run out after 8 minutes");
});

test("the moments are those that glasses watched minute by minute give", () => {
  for (const glasses of [
    [3, 7],
    [4, 7],
    [5, 8],
    [2, 6],
    [3, 4, 5],
  ]) {
    const until = 16;
    const fewest = new Map<number, number>();
    const sets = Array.from({ length: 2 ** glasses.length }, (_, set) =>
      glasses.flatMap((_, g) => (Math.floor(set / 2 ** g) % 2 === 1 ? [g] : [])),
    );
    const seen = new Map<string, number>();
    /** watch lets a minute go by, and turns any glasses where one has just run out. */
    const watch = (minute: number, below: readonly number[], spent: number): void => {
      const key = `${minute} ${below}`;
      if (minute === until || (seen.get(key) ?? Number.POSITIVE_INFINITY) <= spent) return;
      seen.set(key, spent);
      const next = below.map((v, g) => Math.min(glasses[g]!, v + 1));
      const out = next.some((v, g) => v === glasses[g] && below[g] !== v);
      if (!out) {
        watch(minute + 1, next, spent);
        return;
      }
      fewest.set(minute + 1, Math.min(spent, fewest.get(minute + 1) ?? spent));
      for (const set of sets)
        watch(
          minute + 1,
          next.map((v, g) => (set.includes(g) ? glasses[g]! - v : v)),
          spent + set.length,
        );
    };
    for (const set of sets)
      watch(
        0,
        glasses.map((v, g) => (set.includes(g) ? 0 : v)),
        set.length,
      );
    for (let time = 1; time <= until; time++) {
      assert.equal(canTime(glasses, time), fewest.has(time), `${glasses} ${time}`);
      if (fewest.has(time)) assert.equal(turns(glasses, time), fewest.get(time), `${time}`);
    }
  }
});

test("sandglasses refuses what it cannot read", () => {
  const ask = { ask: "can-time" };
  const scene = { kind: "graph", nodes: [] };
  assert.deepEqual(refusals("sandglasses", ask, { glasses: [5, 7], time: 9 }, scene), [
    "scene.kind: the solver sandglasses reads no scene",
  ]);
  assert.deepEqual(refusals("sandglasses", ask), [
    'givens: must be an object, as {"glasses": [5, 7], "time": 9}',
  ]);
  assert.deepEqual(refusals("sandglasses", ask, { glasses: [61], time: 121, plan: [] }), [
    "givens.plan: not a member of the givens of can-time",
    "givens.glasses: must hold at least 2",
    "givens.glasses[0]: must be from 1 to 60",
    "givens.time: must be from 1 to 120",
  ]);
  const offered = [{ number: 9 }, { number: 9 }, { text: "9" }];
  assert.deepEqual(
    refusals("sandglasses", { ask: "cannot-time" }, { glasses: [5, 7] }, undefined, offered),
    ["options: cannot-time answers among the numbers offered; offer two or more"],
  );
});

test("the gate proves the key of a told plan and of a moment that never comes", () => {
  const plan = [both, { when: 1, turn: [1] }, { when: 2, turn: [1] }];
  const numbers = (...all: number[]) => all.map((number) => ({ number }));
  const baked = { question: { ask: "run-out" }, givens: { glasses: [5, 8], plan } };
  const options = numbers(8, 10, 11, 13, 15);
  assert.deepEqual(checkTask({ solver: "sandglasses", ...baked, options, key: 2 }), []);
  const timed = { question: { ask: "cannot-time" }, givens: { glasses: [7, 9] } };
  const moments = numbers(9, 11, 12, 14, 16);
  assert.deepEqual(checkTask({ solver: "sandglasses", ...timed, options: moments, key: 2 }), []);
});
