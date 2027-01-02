import assert from "node:assert/strict";
import { test } from "node:test";
import { checkTask, prove } from "../src/solve/index.ts";
import { candidates, enumerated as found, rowOf, turns, unasked } from "./uses.ts";

const sum = (ns: readonly number[]) => ns.reduce((a, b) => a + b, 0);
const product = (ns: readonly number[]) => ns.reduce((a, b) => a * b, 1) + 0;
/** every is every way to take one of each list, each way a list. */
const every = <T>(lists: readonly (readonly T[])[]): T[][] =>
  lists.reduce<T[][]>((ways, l) => ways.flatMap((w) => l.map((x) => [...w, x])), [[]]);
/** turn gives numbers that look random and are the same on every run. */
const turn = (seed: number) => {
  let at = seed;
  return (most: number) => {
    at = (at * 48_271) % 2_147_483_647;
    return at % most;
  };
};
const proves = (task: { question: unknown; givens?: unknown; scene?: unknown }, key: unknown) => {
  const wrong = typeof key === "number" ? { number: key + 1 } : { truth: !key };
  const right = typeof key === "number" ? { number: key } : { truth: key };
  const whole = { solver: "enumerate", ...task, options: [wrong, right], key: 1 };
  for (const t of turns(whole)) assert.deepEqual(checkTask(t), []);
};

// --- best-of-places ------------------------------------------------------------

const best = (which: string, at?: number) => ({
  ask: "best-of-places",
  which,
  ...(at === undefined ? {} : { at }),
});

test("best-of-places lays cards on places that several numbers read", () => {
  const ship = {
    digits: [2, 5, 7, 9],
    numbers: [
      [1, 2],
      [2, 3, 4],
    ],
  };
  assert.equal(found(best("most"), ship), 1031);
  assert.equal(found(best("least"), ship), 331);
  assert.equal(found(best("most", 2), ship), 9);
  assert.equal(
    found(best("most", 1), ship),
    "the best rows have different digits at place 1: 5, 7",
  );
  assert.deepEqual(candidates(best("most", 1), ship), [5, 7]);
  const twos = {
    ...ship,
    numbers: [
      [1, 2],
      [2, 3],
      [3, 4],
    ],
  };
  assert.equal(found(best("most"), twos), 228);
  assert.equal(found(best("least"), twos), 156);
  const less = { digits: [2, 4, 7], numbers: [[1, 2, 3]], less: [[3, 2]] };
  assert.equal(found(best("most"), less), 718);
});

test("best-of-places leaves out a number that begins with 0, and has no answer below 0", () => {
  const one = (digits: number[], ...numbers: number[][]) => ({ digits, numbers });
  // The 0 alone is a number of one place; first of two places it is none.
  assert.equal(found(best("least"), one([0, 1, 2], [1, 2], [3])), 12);
  assert.equal(
    found(best("most"), one([0, 0, 5], [1, 2], [2, 3], [3, 1])),
    "every way to lay the cards starts a number with 0",
  );
  const below = { digits: [1, 2, 3], numbers: [[1]], less: [[2, 3]] };
  assert.equal(found(best("most"), below), "the best total, -9, is below 0");
  assert.equal(found(best("most", 1), below), "the best total, -9, is below 0");
});

test("best-of-places agrees with a plain count of every row", () => {
  const next = turn(7);
  for (let i = 0; i < 40; i++) {
    const count = 3 + next(3);
    const digits = Array.from({ length: count }, () => next(10));
    if (new Set(digits).size === 1) continue;
    const places = digits.map((_, p) => p + 1);
    const some = () => {
      const from = next(count);
      return places.slice(from, from + 1 + next(3));
    };
    const numbers = [places, some(), some()];
    const less = [some()];
    const read = (row: number[], l: number[]) => Number(l.map((p) => row[p - 1]).join(""));
    const totals = every(digits.map(() => digits.map((_, c) => c)))
      .filter((w) => new Set(w).size === count)
      .map((w) => w.map((c) => digits[c]!))
      .filter((row) => [...numbers, ...less].every((l) => l.length === 1 || row[l[0]! - 1] !== 0))
      .map((row) => sum(numbers.map((l) => read(row, l))) - sum(less.map((l) => read(row, l))));
    assert.equal(found(best("most"), { digits, numbers, less }), Math.max(...totals));
    assert.equal(found(best("least"), { digits, numbers, less }), Math.min(...totals));
  }
});

test("best-of-places refuses a place no number reads and cards all alike", () => {
  const numbers = [
    [1, 2],
    [2, 3],
  ];
  assert.deepEqual(unasked(best("most"), { digits: [4, 4, 4], numbers }), [
    "givens.digits: the cards are all alike, so there is one way to lay them",
  ]);
  assert.deepEqual(unasked(best("most"), { digits: [1, 2, 3, 4], numbers }), [
    "givens.numbers: place 4 stands in no number; every card is read",
  ]);
  assert.deepEqual(unasked(best("best", 4), { digits: [1, 2, 3], numbers: [[1, 1, 2, 4]] }), [
    "question.which: must be one of most, least",
    "question.at: must be from 1 to 3",
    "givens.numbers: must hold at least 2",
    "givens.numbers[0][3]: must be from 1 to 3",
    "givens.numbers[0]: a number reads each of its places once",
  ]);
  assert.deepEqual(unasked(best("most"), { digits: [1, 2, 3], numbers }, rowOf("1", "2")), [
    "scene.kind: best-of-places reads no scene; the statement tells it all",
  ]);
});

// --- put-aside -----------------------------------------------------------------

const aside = (want: string) => ({ ask: "put-aside", want });
const even = { heaps: [1, 1], does: "product" };

test("put-aside finds the number that leaves heaps of one product or of told sums", () => {
  const seven = rowOf("3", "5", "8", "12", "14", "18", "20");
  assert.equal(found(aside("number"), even, seven), 14);
  assert.equal(found(aside("number"), { ...even, numbers: [2, 3, 4, 6, 7, 9] }), 7);
  const crates = { numbers: [13, 15, 18, 20, 24, 25], heaps: [1, 3], does: "sum" };
  assert.equal(found(aside("number"), crates), 15);
  assert.equal(found(aside("first"), crates), 25);
  assert.equal(found(aside("last"), crates), 75);
  const twelve = { ...even, numbers: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] };
  assert.equal(found(aside("fewest"), twelve), 3);
  const eight = { ...even, numbers: [1, 2, 3, 4, 5, 6, 7, 8], aside: 0 };
  assert.equal(found(aside("can"), eight), false);
  assert.equal(found(aside("first"), { ...eight, numbers: [2, 3, 6] }), 6);
  assert.equal(
    found(aside("first"), eight),
    "no way to put numbers aside leaves heaps that compare so",
  );
  proves({ scene: seven, question: aside("number"), givens: even }, 14);
  assert.deepEqual(prove("enumerate", seven, aside("can"), even).reads.length, 7);
});

test("put-aside is not proved where ways differ, and proves no heap above a million", () => {
  const sums = { numbers: [1, 2, 3, 4], heaps: [1, 1], does: "sum" };
  assert.equal(
    found(aside("number"), sums),
    "2 ways to put numbers aside fit, and they differ: 2, 4",
  );
  assert.deepEqual(candidates(aside("sum"), sums), [2, 4]);
  const large = { ...even, numbers: [999, 998, 997, 999, 998, 997], aside: 0 };
  assert.equal(found(aside("first"), large), "a heap comes to more than 1000000");
  assert.equal(found(aside("can"), large), true);
  assert.equal(
    found(aside("fewest"), { ...even, numbers: [2, 3, 5] }),
    "no way to put numbers aside leaves heaps that compare so",
  );
});

test("put-aside agrees with every way to give each number a heap or a place aside", () => {
  const next = turn(11);
  for (let i = 0; i < 60; i++) {
    const does = i % 2 ? "sum" : "product";
    const heaps = Array.from({ length: 2 + next(2) }, () => (does === "sum" ? 1 + next(3) : 1));
    const out = next(3);
    const numbers = Array.from({ length: heaps.length + out + next(3) }, () => 1 + next(12));
    if (numbers.length < 3) continue;
    const put = new Set<number>();
    const firsts = new Set<number>();
    let fewest = Infinity;
    for (const way of every(numbers.map(() => [...heaps.keys(), -1]))) {
      const of = (h: number) => numbers.filter((_, j) => way[j] === h);
      if (heaps.some((_, h) => of(h).length === 0)) continue;
      const totals = heaps.map((_, h) => (does === "sum" ? sum(of(h)) : product(of(h))));
      if (!totals.every((t, h) => t * heaps[0]! === totals[0]! * heaps[h]!)) continue;
      fewest = Math.min(fewest, of(-1).length);
      if (of(-1).length !== out) continue;
      put.add(sum(of(-1)));
      firsts.add(totals[0]!);
    }
    const givens = { numbers, heaps, does, aside: out };
    const asked = JSON.stringify(givens);
    assert.equal(found(aside("can"), givens), put.size > 0, asked);
    const answers = [
      [aside("first"), firsts],
      ...(out > 0 ? [[aside("sum"), put] as const] : []),
    ] as const;
    for (const [question, values] of answers) {
      if (values.size === 1) assert.equal(found(question, givens), [...values][0], asked);
      else
        assert.deepEqual(
          candidates(question, givens),
          [...values].sort((a, b) => a - b).slice(0, 10),
          asked,
        );
    }
    const least = found(aside("fewest"), { numbers, heaps, does });
    if (fewest < Infinity) assert.equal(least, fewest, asked);
    else assert.equal(typeof least, "string", asked);
  }
});

test("put-aside is quick at its widest", () => {
  const start = performance.now();
  const wide = { numbers: [2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 3], heaps: [1, 1, 1, 1] };
  assert.equal(found(aside("fewest"), { ...wide, does: "product" }), 4);
  const sums = { numbers: [91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 104], heaps: [1, 2, 3] };
  assert.equal(typeof found(aside("fewest"), { ...sums, does: "sum" }), "number");
  assert.ok(performance.now() - start < 5000);
});

test("put-aside refuses what it cannot compare, and a row that shows more than number cards", () => {
  assert.deepEqual(
    unasked(aside("number"), { numbers: [1, 2, 3], heaps: [1, 2], does: "product" }),
    ["givens.heaps: heaps of one product are each 1; only sums are so many times"],
  );
  assert.deepEqual(unasked(aside("number"), { ...even, numbers: [1, 2, 3, 4], aside: 2 }), [
    "question.want: number is the one put aside, and givens.aside is 2",
  ]);
  assert.deepEqual(unasked(aside("sum"), { ...even, numbers: [1, 2, 3, 4], aside: 0 }), [
    "question.want: sum adds those put aside: none",
  ]);
  assert.deepEqual(unasked(aside("fewest"), { ...even, numbers: [1, 2, 3, 4], aside: 1 }), [
    "givens.aside: fewest asks how many are put aside; leave it out",
  ]);
  assert.deepEqual(
    unasked(aside("can"), { heaps: [1, 1, 1, 1], does: "sum", numbers: [1, 2, 3, 4] }),
    ["givens.heaps: 4 numbers are too few for 4 heaps with 1 put aside"],
  );
  assert.deepEqual(unasked(aside("can"), { ...even, numbers: [1, 2, 3] }, rowOf("1", "2")), [
    "givens.numbers: the scene draws the numbers",
    "things: put-aside reads 3 to 12 number cards",
  ]);
  const odd = rowOf("1", "0", "007", "−5", "x", "fruit.pear", { ball: "red" });
  const fruit = {
    ...odd,
    things: [...(odd as { things: unknown[] }).things.slice(0, 5), "fruit.pear"],
  };
  assert.deepEqual(unasked(aside("can"), even, fruit), [
    "things[1]: must be from 1 to 1000",
    'things[2]: must be a whole number, as {"card": "14"}',
    'things[3]: write a number below zero with a hyphen, "-5"; the picture draws the minus',
    'things[4]: must be a whole number, as {"card": "14"}',
    'things[5]: put-aside reads number cards alone, as {"card": "14"}',
  ]);
  const labelled = { ...rowOf("1", "2", "3"), labels: ["A", "B", "C"], gaps: ["1", "2"] };
  assert.deepEqual(unasked(aside("can"), even, labelled), [
    "labels: put-aside reads the things of the row alone",
    "gaps: put-aside reads the things of the row alone",
  ]);
  assert.deepEqual(unasked(aside("can"), even, { kind: "line", style: "stairs", count: 3 }), [
    "style: put-aside reads things in a row, style row, not stairs",
  ]);
  assert.deepEqual(unasked({ ask: "how-many-pairs-within" }, { count: 4 }, rowOf("1", "2")), [
    "scene.kind: how-many-pairs-within reads no scene; the statement tells it all",
  ]);
});

// --- best-chosen ---------------------------------------------------------------

const chosen = (which: string, does: string) => ({ ask: "best-chosen", which, does });

test("best-chosen takes the cards of the largest or the smallest product or sum", () => {
  assert.equal(found(chosen("most", "product"), { numbers: [-7, -4, -1, 2, 3, 5], size: 3 }), 140);
  const eight = ["-6", "-5", "-2", "-1", "1", "3", "4", "7"];
  assert.equal(found(chosen("least", "product"), { size: 4 }, rowOf(...eight)), -504);
  proves({ scene: rowOf(...eight), question: chosen("least", "sum"), givens: { size: 3 } }, -13);
  const next = turn(5);
  for (let i = 0; i < 30; i++) {
    const numbers = [...new Set(Array.from({ length: 7 }, () => next(41) - 20))];
    const size = 2 + next(Math.min(4, numbers.length - 2));
    const sets = every(numbers.map(() => [true, false]))
      .map((w) => numbers.filter((_, j) => w[j]))
      .filter((s) => s.length === size);
    for (const [does, make] of [
      ["product", product],
      ["sum", sum],
    ] as const) {
      const all = sets.map(make);
      if (Math.max(...all.map(Math.abs)) > 1_000_000) continue;
      assert.equal(found(chosen("most", does), { numbers, size }), Math.max(...all));
      assert.equal(found(chosen("least", does), { numbers, size }), Math.min(...all));
    }
  }
});

test("best-chosen refuses a card twice, every card taken and too large an answer", () => {
  assert.deepEqual(unasked(chosen("most", "sum"), { numbers: [1, 2, 2], size: 2 }), [
    "givens.numbers[2]: 2 stands twice",
  ]);
  assert.deepEqual(unasked(chosen("most", "sum"), { size: 2 }, rowOf("4", "-4", "4")), [
    "things[2]: 4 stands twice",
  ]);
  assert.deepEqual(unasked(chosen("most", "sum"), { numbers: [1, 2, 3], size: 3 }), [
    "givens.size: 3 of 3 cards leave none; take fewer",
  ]);
  const large = { numbers: [100, 99, 98, 97, 96, 95], size: 5 };
  assert.deepEqual(unasked(chosen("most", "product"), large), [
    "question.does: the answer is beyond 1000000; give smaller numbers",
  ]);
});

// --- how-many-chosen of cards --------------------------------------------------

const sets = { ask: "how-many-chosen" };

test("how-many-chosen counts the sets of cards whose sum or product keeps a clue", () => {
  const thirds = { leaves: { by: 3, left: 0 } };
  const count = (numbers: number[], size: number | undefined, clue: object) =>
    found(sets, { numbers, ...(size === undefined ? {} : { size }), ...clue });
  assert.equal(count([1, 11], 3, { sum: { parity: "odd" } }), 80);
  assert.equal(count([1, 20], 2, { sum: thirds }), 64);
  assert.equal(count([1, 9], 3, { product: { leaves: { by: 4, left: 0 } } }), 54);
  assert.equal(count([1, 12], 4, { sum: thirds }), 165);
  assert.equal(count([1, 10], undefined, { sum: { parity: "odd" } }), 512);
  assert.equal(count([1, 9], undefined, { sum: { "more-than": 22 } }), 256);
  // No card at all has the sum 0, which is even and less than 1.
  assert.equal(count([1, 2], undefined, { sum: { "less-than": 1 } }), 1);
  assert.equal(count([1, 3], 2, { sum: { "more-than": 100 } }), 0);
  const odd = { numbers: [1, 7], size: 2, sum: { parity: "odd" } };
  assert.equal(found({ ...sets, share: true }, odd), "4/7");
  assert.equal(found({ ...sets, share: true }, { numbers: [1, 4], sum: { parity: "odd" } }), "1/2");
});

test("how-many-chosen of cards refuses what is no clue of them, and too many sets", () => {
  const sumOdd = { sum: { parity: "odd" } };
  const no = (givens: object) => unasked(sets, givens);
  assert.deepEqual(no({ numbers: [1, 9], size: 3, count: 9, ordered: true, ...sumOdd }), [
    "givens.count: givens.numbers stand in its place; leave it out",
    "givens.ordered: givens.numbers stand in its place; leave it out",
  ]);
  assert.deepEqual(no({ count: 9, size: 3, ...sumOdd }), [
    "givens.count: givens.numbers stand in its place; leave it out",
    "givens.numbers: must be the first and the last number of the cards, as [1, 11]",
  ]);
  assert.deepEqual(no({ numbers: [5, 5], size: 1, ...sumOdd }), [
    "givens.numbers: must be 2 to 40 cards, the first number below the last",
  ]);
  const either = "givens: number cards are chosen by a clue of their sum or of their product";
  assert.deepEqual(no({ numbers: [1, 9], size: 2 }), [either]);
  assert.deepEqual(no({ numbers: [1, 9], size: 2, ...sumOdd, product: sumOdd.sum }), [either]);
  assert.deepEqual(no({ numbers: [1, 9], size: 2, sum: { color: "red" } }), [
    "givens.sum: a number is kept by a test of a number",
  ]);
  assert.deepEqual(no({ numbers: [1, 17], product: { parity: "odd" } }), [
    "givens.size: no card at all has no product; give it",
    "givens.numbers: any number of cards is taken of at most 16",
  ]);
  assert.deepEqual(no({ numbers: [1, 4], size: 5, ...sumOdd }), [
    "givens.size: 5 cannot be chosen of 4",
  ]);
  assert.deepEqual(no({ numbers: [1, 40], size: 6, ...sumOdd }), [
    "givens.size: more than 1000000 sets; choose fewer",
  ]);
  assert.deepEqual(no({ numbers: [1, 9], size: 2, sum: { "more-than": 2 } }), [
    "givens.sum: every choice of cards keeps it, so it tells nothing",
  ]);
});

// --- place-signs ---------------------------------------------------------------

const signs = (want: string, long?: number) => ({
  ask: "place-signs",
  want,
  ...(long === undefined ? {} : { long }),
});

test("place-signs finds what the signs and the joined digits of a row come to", () => {
  const seven = rowOf("2", "4", "6", "8", "1", "3", "5");
  assert.equal(found(signs("number", 2), { join: true, total: 163 }, seven), 81);
  proves({ scene: seven, question: signs("number", 2), givens: { join: true, total: 163 } }, 81);
  assert.equal(found(signs("number", 2), { row: [9, 8, 7, 6, 5], join: true, total: 80 }), 98);
  const six = { row: [1, 2, 3, 4, 5, 6], join: true, total: 300 };
  assert.equal(found(signs("can"), six), false);
  assert.equal(found(signs("ways"), six), 0);
  assert.equal(found(signs("taken"), six), "no way to place the signs comes to 300");
  assert.equal(found(signs("taken"), { upto: 6, total: 11, minuses: 1 }), 5);
  assert.equal(found(signs("can"), { upto: 13, total: 30 }), false);
  assert.equal(found(signs("ways"), { upto: 7, total: 0, first: true }), 8);
  assert.deepEqual(
    candidates(signs("number", 1), { ...six, total: 21, minuses: 0 }),
    [1, 2, 3, 4, 5, 6],
  );
  assert.match(
    String(found(signs("number", 3), { row: [1, 2, 3], join: true, total: 6 })),
    /^1 ways? to place the signs come to 6, and not each has just one number of 3 digits$/,
  );
  // A 0 taken away or added is the same total, in two ways.
  assert.equal(found(signs("ways"), { row: [5, 0, 1], total: 6 }), 2);
  assert.equal(found(signs("taken"), { row: [5, 0, 1], total: 6 }), 0);
});

test("place-signs agrees with every row written out and worked", () => {
  const next = turn(3);
  for (let i = 0; i < 60; i++) {
    const row = Array.from({ length: 3 + next(4) }, () => next(10));
    const first = i % 3 === 0;
    const join = i % 2 === 0;
    const between = join ? ["+", "-", ""] : ["+", "-"];
    const texts = every([first ? ["+", "-"] : ["+"], ...row.slice(1).map(() => between)]).map((w) =>
      w.map((s, j) => `${s}${row[j]}`).join(""),
    );
    const terms = texts
      .map((t) => t.match(/[+-]\d+/g)!)
      .filter((ts) => ts.every((t) => !/^.0\d/.test(t)));
    const totals = terms.map((ts) => sum(ts.map(Number)));
    const small = totals.filter((t) => Math.abs(t) <= 10_000);
    const total = small[next(small.length)]!;
    const right = terms.filter((_, j) => totals[j] === total);
    const givens = { row, total, first, join };
    assert.equal(found(signs("ways"), givens), right.length, JSON.stringify(givens));
    const taken = new Set(
      right.map((ts) => 0 - sum(ts.filter((t) => t.startsWith("-")).map(Number))),
    );
    if (taken.size === 1) assert.equal(found(signs("taken"), givens), [...taken][0]);
    else assert.equal(candidates(signs("taken"), givens).length, Math.min(10, taken.size));
    if (!join) continue;
    const long = right.map((ts) => ts.filter((t) => t.length === 3).map((t) => Number(t.slice(1))));
    const one = new Set(long.flat());
    const sure = long.every((l) => l.length === 1) && one.size === 1;
    const proof = prove("enumerate", undefined, signs("number", 2), givens);
    assert.equal(proof.proved, sure, JSON.stringify(givens));
    if (proof.proved) assert.deepEqual(proof.answer, { number: [...one][0] });
  }
});

test("place-signs refuses a row told twice, and a number where none is joined", () => {
  assert.deepEqual(unasked(signs("number", 2), { row: [1, 2, 3], total: 6 }), [
    "question.want: number asks what digits join to; give givens.join, true",
  ]);
  assert.deepEqual(unasked(signs("ways", 2), { upto: 10, row: [1, 2], join: true, total: 6 }), [
    "givens.upto: givens.row tells the numbers; leave it out",
    "givens.upto: must be from 2 to 9",
    "question.long: goes with want number alone",
  ]);
  assert.deepEqual(unasked(signs("ways"), { upto: 3, total: 6, minuses: 3 }, rowOf("1", "2")), [
    "givens.upto: the scene draws the numbers",
    "givens.minuses: must be from 0 to 2",
  ]);
  assert.deepEqual(unasked(signs("can"), { row: [1, 12], join: true, total: 13 }), [
    "givens.row[1]: must be from 0 to 9",
  ]);
});
