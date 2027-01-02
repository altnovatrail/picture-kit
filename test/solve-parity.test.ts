import assert from "node:assert/strict";
import { test } from "node:test";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { paritySolver } from "../src/solve/parity.ts";
import { turns } from "./uses.ts";

const numbers = (...ns: number[]) => ns.map((number) => ({ number }));
const red = { shape: "circle", color: "red" };
const blueDisc = { shape: "circle", color: "blue" };
const row = (...things: unknown[]) => ({ kind: "line", style: "row", things });
/** blue is a row of so many blue discs, after so many red ones. */
const blue = (n: number, reds = 0) => row(...Array(reds).fill(red), ...Array(n).fill(blueDisc));
const ask = (scene: unknown, question: unknown, givens: unknown, offers: number[] = []) =>
  prove("parity", scene, question, givens, { options: numbers(...offers) });
const answer = (...task: Parameters<typeof ask>) => {
  const proof = ask(...task);
  assert.ok(proof.proved, JSON.stringify([task, proof]));
  return proof.answer;
};
const refused = (scene: unknown, question: unknown, givens?: unknown, offers: unknown[] = []) => {
  try {
    prove("parity", scene, question, givens, { options: offers });
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};

test("a ring where two kinds take turns holds twice the count of one kind, read from no scene", () => {
  assert.deepEqual(prove("parity", undefined, { ask: "ring-size" }, { count: 7 }), {
    proved: true,
    answer: { number: 14 },
    reads: [],
  });
  assert.deepEqual(paritySolver.questions, [
    "ring-size",
    "can-it-be",
    "can-flip",
    "fewest-flips",
    "can-come",
    "side-by-side",
    "sums-can-be",
  ]);
});

test("the topic's plates round a table prove their key under every order of the options", () => {
  const task = {
    solver: "parity",
    question: { ask: "ring-size" },
    givens: { count: 7 },
    options: [{ number: 7 }, { number: 13 }, { number: 14 }, { number: 15 }, { number: 16 }],
    key: 2,
  };
  for (const turned of turns(task)) assert.deepEqual(checkTask(turned), []);
});

test("a scene, a wrong question and wrong givens are refused with their paths", () => {
  assert.deepEqual(refused({ kind: "necklace", necklaces: [] }, { ask: "ring-size" }), [
    "scene.kind: the solver parity reads line, groups, round",
  ]);
  assert.deepEqual(refused(blue(3), { ask: "ring-size" }, { count: 2 }), [
    "scene: ring-size reads no scene; the statement tells it all",
  ]);
  assert.deepEqual(refused(undefined, { ask: "ring-size" }), [
    'givens: must be an object with count, as {"count": 7}',
  ]);
  assert.deepEqual(refused(undefined, { ask: "ring-size", of: 2 }, { count: 5001, kinds: 2 }), [
    "question.of: not a member of a question ring-size",
    "givens.kinds: not a member of the givens of ring-size",
    "givens.count: must be from 1 to 5000",
  ]);
  assert.deepEqual(refused(undefined, { ask: "row-size" }, { count: 2 }), [
    "question.ask: must be one of ring-size, can-it-be, can-flip, fewest-flips, can-come, side-by-side, sums-can-be",
  ]);
});

const canBe = { ask: "can-it-be" };
const never = { ask: "can-it-be", not: true };

test("can-it-be proves the one number offered that can come out, or the one that never can", () => {
  const cases: [unknown, unknown, number[], number][] = [
    [canBe, { start: 10, by: [1], way: "either", moves: 5 }, [8, 10, 11, 16, 17], 11],
    [canBe, { start: 0, moves: 9, by: [1, 3, 5], way: "up" }, [7, 28, 36, 37, 51], 37],
    [canBe, { each: [1, 2, 3, 4, 5, 6, 7, 8, 9] }, [12, 20, 27, 34, 46], 27],
    [canBe, { start: 0, by: [2], way: "up" }, [7, 9, 12, 15, 21], 12],
    [never, { start: 0, by: [3, 5], way: "up" }, [0, 3, 7, 8, 10000], 7],
    // Through numbers below 0: 1 - 5 + 9 is 5, though 1 - 5 is none a child writes.
    [canBe, { each: [1, 5, 9] }, [4, 5], 5],
    [canBe, { start: 1, by: [3, 2], way: "either", moves: 2 }, [7, 8], 7],
    [never, { start: 1000, by: [100], way: "up", moves: 100 }, [1000, 1100, 9999, 10000], 0],
  ];
  for (const [question, givens, offers, key] of cases.slice(0, 7)) {
    assert.deepEqual(answer(undefined, question, givens, offers), { number: key });
    const task = { solver: "parity", question, givens, options: numbers(...offers) };
    for (const t of turns({ ...task, key: offers.indexOf(key) }))
      assert.deepEqual(checkTask(t), []);
  }
  const [question, givens, offers] = cases[7]!;
  assert.deepEqual(ask(undefined, question, givens, offers), {
    proved: false,
    candidates: [],
    why: "more than one number offered never can be: 1000, 1100, 9999, 10000",
    reads: [],
  });
  assert.deepEqual(ask(undefined, canBe, { each: [1, 3] }, [1, 3]), {
    proved: false,
    candidates: [],
    why: "no number offered can be",
    reads: [],
  });
});

test("can-it-be agrees with trying every way, move by move and sign by sign", () => {
  const sums = (start: number, steps: number[][]) =>
    steps.reduce(
      (held, step) => new Set(Array.from(held).flatMap((h) => step.map((s) => h + s))),
      new Set([start]),
    );
  const holds = (givens: unknown, can: Set<number>, other = 9999) => {
    for (let n = 0; n <= 40; n++) {
      if (n === other) continue;
      // One number beside another that never comes: the pair is proved where the first can come.
      const proof = ask(undefined, canBe, givens, [n, other]);
      assert.equal(proof.proved, can.has(n), JSON.stringify([givens, n]));
    }
  };
  for (const by of [[1], [2, 4], [1, 3, 5], [3, 7]])
    for (const start of [0, 3])
      for (const moves of [1, 2, 5]) {
        const either = by.flatMap((b) => [b, -b]);
        holds({ start, by, way: "up", moves }, sums(start, Array(moves).fill(by)));
        holds({ start, by, way: "either", moves }, sums(start, Array(moves).fill(either)));
        // Any number of moves, of which 40 pass every number tried; 0 lies below the start.
        if (start > 0) holds({ start, by, way: "up" }, sums(start, Array(40).fill([0, ...by])), 0);
      }
  for (const each of [
    [1, 2],
    [4, 9, 2],
    [3, 3, 3, 3],
    [1, 2, 3, 4, 5, 6],
  ])
    holds(
      { each },
      sums(
        each[0]!,
        each.slice(1).map((e) => [e, -e]),
      ),
    );
});

test("can-it-be refuses givens of no form, and options with no two numbers", () => {
  const two = numbers(1, 2);
  const refusedOf = (givens: unknown, offers: unknown[] = two, question: unknown = canBe) =>
    refused(undefined, question, givens, offers);
  assert.deepEqual(refusedOf(undefined), [
    'givens: must be an object with start, by, way and moves, or each, as {"each": [1, 2, 3]}, or board and write or add, as {"board": [1, 2, 3], "write": "difference"}',
  ]);
  assert.deepEqual(refusedOf({ start: 1001, by: [2, 0, 2], way: "either" }), [
    "givens.start: must be from 0 to 1000",
    "givens.by[1]: must be from 1 to 100",
    "givens.by[2]: 2 is there already",
    'givens.moves: how many moves, which only the way "up" may leave out',
  ]);
  assert.deepEqual(refusedOf({ start: 0, by: [1], way: "down", moves: 101 }), [
    "givens.way: must be one of up, either",
    "givens.moves: must be from 1 to 100",
  ]);
  assert.deepEqual(refusedOf({ each: [1], start: 0 }), [
    "givens.start: not a member of the signs of can-it-be, which each alone tells",
    "givens.each: must hold at least 2",
  ]);
  assert.deepEqual(refusedOf({ each: [1, 101] }, [{ number: 1.5 }, { text: "never" }]), [
    "givens.each[1]: must be from 1 to 100",
    "options[0].number: must be a whole number",
    "options: can-it-be answers among the numbers offered; offer two or more",
  ]);
  assert.deepEqual(refusedOf({ each: [1, 2] }, two, { ask: "can-it-be", not: 1 }), [
    "question.not: must be true or false",
  ]);
  assert.deepEqual(refused(blue(3), canBe, { each: [1, 2] }, two), [
    "scene: can-it-be reads a scene for the numbers on a board alone, with givens.write; the statement tells the rest",
  ]);
});

const flip = { ask: "can-flip", to: red };
const fewest = { ask: "fewest-flips", to: red };

test("can-flip proves how many things can stand the right way, and which number never can", () => {
  assert.deepEqual(ask(blue(7), flip, { flip: 2 }, [1, 3, 5, 6, 7]), {
    proved: true,
    answer: { number: 6 },
    reads: Array.from({ length: 7 }, (_, i) => `things[${i}]`),
  });
  const not = { ...flip, not: true };
  assert.deepEqual(answer(blue(7), not, { flip: 2 }, [2, 3, 4, 6, 0]), { number: 3 });
  // The start's own number counts, and the right side is the one the question names.
  assert.deepEqual(answer(blue(4, 3), flip, { flip: 2 }, [3, 4]), { number: 3 });
  assert.deepEqual(answer(blue(4, 3), { ...flip, to: blueDisc }, { flip: 2 }, [3, 4]), {
    number: 4,
  });
  const things = { ask: "can-flip" };
  assert.deepEqual(answer(undefined, things, { things: 7, up: 0, flip: 2 }, [1, 3, 5, 6, 7]), {
    number: 6,
  });
  // Turning all at each move goes to and fro between two numbers.
  assert.deepEqual(answer(undefined, things, { things: 5, up: 2, flip: 5 }, [1, 3, 4]), {
    number: 3,
  });
  assert.equal(ask(blue(7), flip, { flip: 2 }, [2, 6]).proved, false);
  assert.equal(ask(blue(7), flip, { flip: 2 }, [1, 9]).proved, false);
  const cups = row("thing.cup-down", "thing.cup-up", "thing.cup-down");
  const upright = { ask: "can-flip", to: "thing.cup-up" };
  assert.deepEqual(answer(cups, upright, { flip: 2 }, [0, 2, 3]), { number: 3 });
});

test("fewest-flips finds the fewest moves, or that no moves do it", () => {
  assert.deepEqual(answer(blue(8), fewest, { flip: 5 }), { number: 4 });
  const cases: [number, number, number, number | "never"][] = [
    [7, 0, 3, 3],
    [9, 0, 4, "never"],
    [9, 3, 2, 3],
    [9, 0, 3, 3],
    [10, 0, 4, 3],
    [9, 0, 5, 3],
    [11, 0, 7, 3],
    [8, 0, 3, 4],
    [10, 0, 3, 4],
    [12, 0, 5, 4],
    [7, 0, 2, "never"],
    [8, 3, 2, "never"],
    [30, 0, 30, 1],
    [30, 1, 30, "never"],
  ];
  for (const [things, up, count, want] of cases)
    assert.deepEqual(
      answer(undefined, { ask: "fewest-flips" }, { things, up, flip: count }),
      want === "never" ? { text: "never" } : { number: want },
      `${things} ${up} ${count}`,
    );
  const task = {
    solver: "parity",
    scene: blue(8),
    question: fewest,
    givens: { flip: 5 },
    options: [...numbers(2, 3, 4, 8), { text: "never" }],
    key: 2,
  };
  for (const t of turns(task)) assert.deepEqual(checkTask(t), []);
});

test("the flips agree with turning the things themselves, every choice of them at every move", () => {
  const ones = (n: number) => n.toString(2).replaceAll("0", "").length;
  for (let things = 2; things <= 7; things++)
    for (let count = 1; count <= things; count++) {
      const moves = Array.from({ length: 2 ** things }, (_, m) => m).filter(
        (m) => ones(m) === count,
      );
      for (let up = 0; up < things; up++) {
        const made = new Map([[2 ** up - 1, 0]]);
        for (const [state, k] of made)
          for (const m of moves) if (!made.has(state ^ m)) made.set(state ^ m, k + 1);
        const given = { things, up, flip: count };
        const least = made.get(2 ** things - 1);
        assert.deepEqual(
          answer(undefined, { ask: "fewest-flips" }, given),
          least === undefined ? { text: "never" } : { number: least },
          JSON.stringify(given),
        );
        const stand = new Set([...made.keys()].map(ones));
        for (let n = 0; n <= things; n++)
          assert.equal(
            ask(undefined, { ask: "can-flip" }, given, [n, 99]).proved,
            stand.has(n),
            JSON.stringify([given, n]),
          );
      }
    }
});

test("can-flip and fewest-flips refuse a row they cannot read, and givens that do not fit", () => {
  const two = numbers(1, 2);
  const of = (scene: unknown, givens: unknown = { flip: 2 }, question: unknown = flip) =>
    refused(scene, question, givens, two);
  assert.deepEqual(of(blue(3), undefined, { ask: "can-flip" }), [
    'question.to: must be the right side as a thing, as {"ball": "red"}',
  ]);
  assert.deepEqual(of(blue(3), { flip: 4, things: 3 }), [
    "givens.things: not a member of the givens of can-flip with a scene",
  ]);
  assert.deepEqual(of(blue(3), { flip: 4 }), ["givens.flip: must be from 1 to 3"]);
  assert.deepEqual(of(row(red, blueDisc, { ball: "red" })), [
    "things: 3 kinds, and a thing has two sides; show one kind or two",
  ]);
  assert.deepEqual(of(row(red, blueDisc, red), { flip: 2 }, { ...flip, to: { ball: "red" } }), [
    "question.to: the row shows both sides, and red ball is neither; name one of the two",
  ]);
  assert.deepEqual(of(row(red, { empty: true }), { flip: 2 }, { ...flip, to: { ask: true } }), [
    "question.to: must be a thing, not question mark",
    'things[1]: can-flip reads every thing; a "?" or an empty place shows none',
  ]);
  assert.deepEqual(
    of({ ...blue(3), labels: ["A", "", ""], gaps: ["1", "2"], jumps: [{ from: 1, to: 2 }] }),
    ["labels", "gaps", "jumps"].map((m) => `${m}: can-flip reads the things alone; leave ${m} out`),
  );
  assert.deepEqual(of({ kind: "line", style: "fence", count: 5 }), [
    "style: can-flip reads things in a row, style row, not fence",
  ]);
  assert.deepEqual(of(undefined, { things: 31, flip: 2 }), [
    "question.to: names a side of the things of a scene, and the task has none; givens.up tells how many stand right",
    "givens.things: must be from 2 to 30",
  ]);
  const bare = { ask: "fewest-flips" };
  assert.deepEqual(of(undefined, { things: 5, up: 6, flip: 2 }, bare), [
    "givens.up: must be from 0 to 5",
  ]);
  assert.deepEqual(of(undefined, { things: 5, up: 5, flip: 6 }, bare), [
    "givens.flip: must be from 1 to 5",
    "givens.up: all stand the right way at the start, so no move is needed",
  ]);
  assert.deepEqual(of(blue(0, 3), { flip: 1 }, fewest), [
    "things: all stand the right way at the start, so no move is needed",
  ]);
  assert.deepEqual(of(blue(3), { flip: 1 }, { ...fewest, not: true }), [
    "question.not: not a member of a question fewest-flips",
  ]);
  assert.deepEqual(of(undefined, undefined, bare), ["givens.things: must be a whole number"]);
  assert.deepEqual(refused(undefined, bare, undefined), [
    'givens: must be an object with flip, as {"flip": 2}',
  ]);
  assert.deepEqual(refused(blue(3), flip, { flip: 1 }, numbers(1, 1)), [
    "options: can-flip answers among the numbers offered; offer two or more",
  ]);
});
