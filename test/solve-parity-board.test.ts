import assert from "node:assert/strict";
import { test } from "node:test";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { lastByDifference } from "../src/solve/parity-board.ts";
import { turns } from "./uses.ts";

const numbers = (...ns: number[]) => ns.map((number) => ({ number }));
const canBe = { ask: "can-it-be" };
const never = { ask: "can-it-be", not: true };
const ask = (question: unknown, givens: unknown, offers: number[], scene?: unknown) =>
  prove("parity", scene, question, givens, { options: numbers(...offers) });
const refused = (givens: unknown, scene?: unknown) => {
  try {
    ask(canBe, givens, [1, 2], scene);
  } catch (error) {
    assert.ok(error instanceof SceneError, String(error));
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const cards = (...ns: (number | string)[]) => ({
  kind: "line",
  style: "row",
  things: ns.map((v) => ({ card: `${v}` })),
});
const upTo = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

test("can-it-be proves the last number of a board, and the number all can be", () => {
  const cases: [unknown, unknown, number[], number][] = [
    [canBe, { board: upTo(6), write: "difference" }, [0, 2, 3, 4, 7], 3],
    [canBe, { board: upTo(9), write: "sum", less: 1 }, [36, 37, 44, 45, 53], 37],
    [canBe, { board: [2, 2, 2], write: "sum", more: 2 }, [6, 8, 10], 10],
    [never, { board: [2, 3, 7, 9, 20], write: "difference" }, [1, 5, 11, 13, 19], 11],
    [canBe, { board: [2, 3, 4, 5, 7], add: { each: 1, to: 2 } }, [6, 8, 9, 10, 12], 9],
    [never, { board: [1, 1, 1], add: { each: 3, to: 2 } }, [1, 7, 10, 13], 10],
  ];
  for (const [question, givens, offers, key] of cases) {
    const task = { solver: "parity", question, givens, options: numbers(...offers) };
    for (const t of turns({ ...task, key: offers.indexOf(key) }))
      assert.deepEqual(checkTask(t), []);
  }
  const open = ask(canBe, { board: upTo(6), write: "difference" }, [1, 3]);
  assert.equal(!open.proved && open.why, "more than one number offered can be: 1, 3");
});

test("the board stands on the cards of a row, and every card is read", () => {
  const scene = cards(2, 3, 7, 9, 20);
  assert.deepEqual(ask(canBe, { write: "difference" }, [7, 11, 15, 17], scene), {
    proved: true,
    answer: { number: 17 },
    reads: upTo(5).map((i) => `things[${i - 1}]`),
  });
  const task = {
    solver: "parity",
    scene: cards(...upTo(9)),
    question: canBe,
    givens: { write: "sum", less: 1 },
    options: numbers(36, 37, 44, 45, 53),
    key: 1,
  };
  for (const t of turns(task)) assert.deepEqual(checkTask(t), []);
});

test("the last numbers agree with replacing every two, move by move", () => {
  const last = (board: number[], write: (a: number, b: number) => number): Set<number> => {
    const out = new Set<number>();
    const seen = new Set<string>();
    const go = (on: number[]) => {
      if (on.length === 1) out.add(on[0]!);
      const key = on.toSorted((a, b) => a - b).join();
      if (on.length === 1 || seen.has(key)) return;
      seen.add(key);
      for (let i = 0; i < on.length; i++)
        for (let j = i + 1; j < on.length; j++)
          go([...on.filter((_, k) => k !== i && k !== j), write(on[i]!, on[j]!)]);
    };
    go(board);
    return out;
  };
  const sorted = (s: Set<number>) => [...s].sort((a, b) => a - b);
  for (const board of [
    [1, 2, 3],
    [5, 5, 5],
    [4, 4, 9, 9],
    [2, 3, 7, 9, 20],
    [1, 10, 11, 30, 31],
    upTo(6),
    [6, 6, 8, 15, 40, 90],
  ]) {
    assert.deepEqual(
      sorted(lastByDifference(board)),
      sorted(last(board, (a, b) => Math.abs(a - b))),
      board.join(),
    );
    const sums = last(board, (a, b) => a + b - 1);
    assert.equal(sums.size, 1);
    const [want] = sums;
    const proof = ask(canBe, { board, write: "sum", less: 1 }, [want! - 1, want!, want! + 1]);
    assert.deepEqual(proof.proved && proof.answer, { number: want });
  }
  assert.deepEqual(sorted(lastByDifference(upTo(11))), [0, 2, 4, 6, 8, 10]);
});

test("the number all can be agrees with making the moves", () => {
  const most = 12;
  for (const [board, each, to] of [
    [[2, 3, 4, 5, 7], 1, 2],
    [[1, 1, 5], 1, 2],
    [[1, 2, 2, 4], 1, 3],
    [[1, 3, 7], 2, 2],
    [[1, 2, 3], 2, 2],
  ] as [number[], number, number][]) {
    const alike = new Set<number>();
    const seen = new Set<string>();
    const go = (on: number[]) => {
      const key = on.join();
      if (seen.has(key) || Math.max(...on) > most) return;
      seen.add(key);
      if (new Set(on).size === 1) alike.add(on[0]!);
      for (let set = 0; set < 2 ** on.length; set++) {
        const chosen = on.map((_, i) => (set >> i) & 1);
        if (chosen.filter(Boolean).length === to) go(on.map((v, i) => v + each * chosen[i]!));
      }
    };
    go(board);
    // Beside 10 000, which these moves may bring too, so each number is asked beside 0.
    for (let n = 1; n <= most; n++)
      assert.equal(
        ask(canBe, { board, add: { each, to } }, [n, 0]).proved,
        alike.has(n),
        `${board} ${each} ${to} ${n}`,
      );
  }
});

test("a board, its writing and its moves are refused with their paths", () => {
  assert.deepEqual(refused({ board: [1, 101], write: "product" }), [
    "givens.board: must hold at least 3",
    "givens.board[1]: must be from 1 to 100",
    "givens.write: must be one of difference, sum",
  ]);
  assert.deepEqual(refused({ board: [1, 2, 3], write: "difference", less: 1 }), [
    'givens.less: goes with write "sum"; a difference is written as it is',
  ]);
  const one = 'givens: write "sum" takes one of less and more';
  assert.deepEqual(refused({ board: [1, 2, 3], write: "sum" }), [one]);
  assert.deepEqual(refused({ board: [1, 2, 3], write: "sum", less: 1, more: 1 }), [one]);
  assert.deepEqual(refused({ board: [2, 3, 4], write: "sum", less: 3 }), [
    "givens.less: must not be larger than 2, the smallest number",
  ]);
  assert.deepEqual(refused({ board: [2, 3, 4], write: "sum", more: 10, start: 1 }), [
    "givens.start: not a member of the board of can-it-be",
    "givens.more: must be from 1 to 9",
  ]);
  assert.deepEqual(refused({ board: [1, 2, 3], add: 2 }), [
    'givens.add: must be what a move adds and to how many, as {"each": 1, "to": 2}',
  ]);
  assert.deepEqual(refused({ board: [1, 2, 51], add: { each: 0, to: 3 }, write: "sum" }), [
    "givens.write: not a member of the givens that add tells",
    "givens.board[2]: must be from 1 to 50",
    "givens.add.each: must be from 1 to 9",
    "givens.add.to: must be from 2 to 2",
  ]);
});

test("a row that is no board of cards is refused", () => {
  const write = { write: "difference" };
  assert.deepEqual(refused({ ...write, board: [1, 2, 3] }, cards(1, 2, 3)), [
    "givens.board: not a member of the board of can-it-be with a scene, which shows the numbers",
  ]);
  assert.deepEqual(refused({ write: "sum", less: 3 }, cards(2, 3, 4)), [
    "givens.less: must not be larger than 2, the smallest number",
  ]);
  const held = (i: number) =>
    `things[${i}]: must be a card with a whole number from 1 to 100, as {"card": "7"}`;
  assert.deepEqual(refused(write, cards(0, "A", 101)), [held(0), held(1), held(2)]);
  assert.deepEqual(refused(write, { ...cards(3, 5), labels: ["a", "b"] }), [
    "labels: can-it-be reads the cards alone; leave labels out",
    "things: can-it-be reads three cards or more",
  ]);
  assert.deepEqual(refused(write, { kind: "line", style: "fence", count: 5 }), [
    "style: can-it-be reads the cards of a row, style row, not fence",
  ]);
  assert.deepEqual(refused({ board: [1, 2, 3], add: { each: 1, to: 2 } }, cards(1, 2, 3)), [
    "scene: can-it-be with add reads no scene; the statement tells it all",
  ]);
});
