import assert from "node:assert/strict";
import { test } from "node:test";
import { checkTask, prove } from "../src/solve/index.ts";
import { candidates, enumerated as found, lot, rowOf, turns, unasked } from "./uses.ts";

const sum = (ns: readonly number[]) => ns.reduce((a, b) => a + b, 0);
const sorted = (ns: Iterable<number>) => [...new Set(ns)].sort((a, b) => a - b);
const pairs = (set: readonly number[]) =>
  set.flatMap((n, i) => set.slice(i + 1).map((m) => n + m)).sort((a, b) => a - b);
/** sets lists every set of so many numbers from one to another, each from its smallest up. */
function sets(count: number, from: number, to: number, different = true): number[][] {
  if (count === 0) return [[]];
  const out: number[][] = [];
  for (let n = from; n <= to; n++)
    for (const rest of sets(count - 1, different ? n + 1 : n, to, different))
      out.push([n, ...rest]);
  return out;
}
/** agrees holds a question to the values a plain count gives: one, several or none. */
const agrees = (question: object, givens: object, values: readonly number[], scene?: object) => {
  const [asked, all] = [JSON.stringify([question, givens, scene]), sorted(values)];
  if (all.length === 1) assert.equal(found(question, givens, scene), all[0], asked);
  else assert.deepEqual(candidates(question, givens, scene), all.slice(0, 10), asked);
};
const proves = (task: { question: unknown; givens?: unknown; scene?: unknown }, key: number) => {
  const options = [{ number: key + 1 }, { number: key }];
  for (const t of turns({ solver: "enumerate", ...task, options, key: 1 }))
    assert.deepEqual(checkTask(t), []);
};

// --- from-pair-sums --------------------------------------------------------------

const place = (want: number | string, which?: string) => ({
  ask: "from-pair-sums",
  want,
  ...(which === undefined ? {} : { which }),
});
const noSet = (count: number) =>
  `no ${count} different whole numbers from 0 to 1000 have the sums told`;

test("from-pair-sums finds numbers from their sums by two", () => {
  const five = { count: 5, sums: [31, 13, 17, 20, 40, 22, 25, 28, 29, 35] };
  assert.deepEqual(
    [1, 2, 3, 4, 5].map((n) => found(place(n), five)),
    [5, 8, 12, 17, 23],
  );
  assert.equal(found(place("total"), five), 65);
  proves({ question: place(5), givens: five }, 23);
  const four = { count: 4, sums: [10, 13, 17, 19, 23, 26] };
  assert.equal(found(place("total"), four), 36);
  const lost = { count: 4, sums: [10, 13, 17, 23, 26], lost: true };
  assert.equal(found(place("lost"), lost), 19);
  const two = { count: 4, sums: [12, 15, 19, 21, 25, 28] };
  assert.equal(found(place(4, "most"), two), 17);
  assert.equal(found(place(4, "least"), two), 16);
  assert.equal(found(place("total"), two), 40);
  assert.equal(found(place(4), two), "2 sets of numbers fit, and their answers differ: 16, 17");
  const ends = { count: 5, total: 70, least: [15, 19], most: [41] };
  assert.equal(found(place(1), ends), 5);
  assert.equal(found(place(3), ends), 14);
});

test("from-pair-sums agrees with every set of numbers tried", () => {
  const next = lot(7);
  for (const [count, most] of [
    [3, 14],
    [4, 11],
    [5, 10],
  ] as const) {
    // Each number stands in two sums or more, so none is above the largest sum told.
    const all = sets(count, 0, 2 * most - 1).map((set) => ({ set, sums: pairs(set) }));
    const small = all.filter((o) => o.set.at(-1)! <= most);
    for (let i = 0; i < 60; i++) {
      const { set, sums } = small[next(small.length)]!;
      const told = sums.toSorted(() => next(3) - 1);
      const same = all.filter((o) => o.sums.every((v, at) => v === sums[at]));
      const at = i % sums.length;
      const left = sums.toSpliced(at, 1);
      const lost = all.flatMap((o) => {
        const gone = o.sums.findIndex((v, n) => v !== left[n]);
        return left.every((v, n) => v === o.sums[n < gone ? n : n + 1])
          ? [{ set: o.set, gone: o.sums[gone]! }]
          : [];
      });
      const ends = {
        total: sum(set),
        least: sums.slice(0, 1 + next(count === 3 ? 2 : 3)),
        most: sums.toReversed().slice(0, count === 3 ? 1 : 1 + next(3)),
      };
      const wide = all.filter(
        (o) =>
          sum(o.set) === ends.total &&
          ends.least.every((v, n) => v === o.sums[n]) &&
          ends.most.every((v, n) => v === o.sums.at(-1 - n)),
      );
      const holed = { count, sums: left.toReversed(), lost: true };
      for (let n = 1; n <= count; n++) {
        const at = (o: { set: number[] }) => o.set[n - 1]!;
        agrees(place(n), { count, sums: told }, same.map(at));
        agrees(place(n), holed, lost.map(at));
        agrees(place(n), { count, ...ends }, wide.map(at));
      }
      const gone = lost.map((o) => o.gone);
      const totals = lost.map((o) => sum(o.set));
      agrees(place("lost"), holed, gone);
      agrees(place("total"), holed, totals);
    }
  }
});

test("from-pair-sums keeps to numbers from 0 to 1000 and answers nothing where none fits", () => {
  assert.equal(found(place(1), { count: 3, sums: [1, 1000, 1001] }), 0);
  assert.equal(found(place(3), { count: 3, sums: [1997, 1998, 1999] }), 1000);
  assert.equal(found(place(1), { count: 3, sums: [1998, 1999, 2000] }), noSet(3));
  assert.equal(found(place(1), { count: 3, sums: [3, 4, 8] }), noSet(3));
  assert.equal(found(place(1), { count: 3, sums: [3, 4, 6] }), noSet(3));
  assert.equal(found(place(1), { count: 3, sums: [6, 6, 8] }), noSet(3));
  assert.equal(found(place("total"), { count: 4, sums: [3, 4, 5, 5, 6, 9] }), noSet(4));
  assert.equal(found(place(1), { count: 3, total: 10, least: [3], most: [8] }), noSet(3));
});

test("from-pair-sums refuses what it cannot read", () => {
  const sums = [10, 13, 17, 19, 23, 26];
  assert.deepEqual(unasked(place("lost", "most"), { count: 4, sums, total: 36 }), [
    "question.which: goes with a place alone",
    "question.want: no sum is lost; givens.lost, true, tells that one is left out",
    "givens.total: givens.sums stands in its place; leave it out",
  ]);
  assert.deepEqual(unasked(place(5), { count: 4, sums: sums.slice(1) }), [
    "question.want: must be from 1 to 4",
    "givens.sums: must hold 6, all the sums by two of 4 numbers, and 5 are told",
  ]);
  assert.deepEqual(unasked(place(2, "best"), { count: 4, sums, lost: true }), [
    "question.which: must be one of most, least",
    "givens.sums: must hold 5, all but one of the sums by two of 4 numbers, and 6 are told",
  ]);
  assert.deepEqual(unasked(place("all"), { count: 6, sums: [0, 2001] }), [
    "givens.count: must be from 3 to 5",
    'question.want: must be a place from the smallest number on, "total" or "lost"',
    "givens.sums[0]: must be from 1 to 2000",
    "givens.sums[1]: must be from 1 to 2000",
  ]);
  const ends = { count: 3, total: 20, least: [11, 11], most: [13, 15], lost: false };
  assert.deepEqual(unasked(place("total"), ends), [
    "givens.lost: goes with givens.sums alone",
    "question.want: givens.total tells the total; ask for a place",
    "givens.least[1]: 11 must be above 11; the sums go from the outside in, and no two of them are equal",
    "givens.most[1]: 15 must be below 13; the sums go from the outside in, and no two of them are equal",
    "givens.most: 3 numbers have 3 sums by two, and 4 are told",
  ]);
  assert.deepEqual(unasked(place(1), { count: 4 }), [
    "givens.total: must be a whole number",
    "givens.least: must be a list",
    "givens.most: must be a list",
  ]);
  assert.deepEqual(unasked(place(1), { count: 3, sums: [3, 4, 5] }, rowOf("3", "4")), [
    "scene.kind: from-pair-sums reads no scene; the statement tells it all",
  ]);
});

// --- the middle number told --------------------------------------------------------

const spreads = ["most-largest", "least-largest", "most-smallest", "least-smallest"];
const hidden = (count: number, middle: number | string) =>
  rowOf(...Array.from({ length: count }, (_, i) => (i === (count - 1) / 2 ? `${middle}` : "?")));

test("how large or small the ends of a row can be with its middle told", () => {
  const different = true;
  const eight = { count: 8, sum: 88, middle: 9, different };
  assert.equal(found({ ask: "most-largest" }, eight), 41);
  proves({ question: { ask: "most-largest" }, givens: eight }, 41);
  const five = { count: 5, sum: 60, different };
  assert.equal(found({ ask: "most-largest" }, { ...five, middle: 9 }), 38);
  assert.equal(found({ ask: "least-largest" }, { ...five, middle: 10 }), 17);
  assert.equal(found({ ask: "most-smallest" }, { count: 7, sum: 84, different, middle: 14 }), 6);
  const rounds = { sum: 49, from: 0, to: 10 };
  assert.equal(found({ ask: "least-smallest" }, { ...rounds, count: 7, middle: 6 }), 1);
  assert.equal(found({ ask: "least-smallest" }, rounds, hidden(7, 6)), 1);
});

test("the middle number told agrees with every set of numbers tried", () => {
  for (const count of [3, 4, 5, 6])
    for (const different of [false, true])
      for (const [from, to] of count < 6
        ? [
            [0, 8],
            [1, 9],
            [2, 7],
          ]
        : [[1, 8]]) {
        const ends = new Map<string, number[][]>();
        for (const set of sets(count, from!, to!, different)) {
          const twice = set[(count - 1) >> 1]! + set[count >> 1]!;
          if (twice % 2 !== 0) continue;
          const key = `${twice / 2} ${sum(set)}`;
          ends.set(key, [...(ends.get(key) ?? []), set]);
        }
        for (let middle = from!; middle <= to!; middle++)
          for (let s = 1; s <= count * to!; s++) {
            const fits = ends.get(`${middle} ${s}`) ?? [];
            const given = { sum: s, from, to, ...(different ? { different } : {}) };
            for (const ask of spreads) {
              const all = fits.map((set) => (ask.endsWith("largest") ? set.at(-1)! : set[0]!));
              const best = ask.startsWith("most") ? Math.max(...all) : Math.min(...all);
              const key = all.length > 0 ? [best] : [];
              agrees({ ask }, { ...given, count, middle }, key);
              if (count % 2 === 1) agrees({ ask }, given, key, hidden(count, middle));
            }
          }
      }
});

test("a row of cards tells how many numbers there are and the middle one", () => {
  const ask = { ask: "most-largest" };
  const givens = { sum: 60, different: true };
  assert.deepEqual(prove("enumerate", hidden(5, 9), ask, givens), {
    proved: true,
    answer: { number: 38 },
    reads: [0, 1, 2, 3, 4].map((i) => `things[${i}]`),
  });
  proves({ scene: hidden(5, 9), question: ask, givens }, 38);
  const marks = rowOf({ ask: true }, "9", { ask: true });
  assert.equal(found(ask, { sum: 30 }, marks), 20);
  assert.deepEqual(unasked(ask, { ...givens, count: 5, middle: 9 }, hidden(5, 9)), [
    "givens.count: the scene draws the row of cards",
    "givens.middle: the scene draws the row of cards",
  ]);
  const odd =
    "things: most-largest reads an odd row of 3 cards or more, the middle one with its number";
  assert.deepEqual(unasked(ask, givens, rowOf("?", "9", "9", "?")), [odd]);
  assert.deepEqual(unasked(ask, givens, rowOf("9", "?")), [odd]);
  assert.deepEqual(unasked(ask, givens, rowOf("1", "?", { ball: "red" })), [
    'things[0]: must be a card "?"; the middle card alone shows its number',
    'things[1]: must be a whole number, as {"card": "14"}',
    'things[2]: must be a card "?"; the middle card alone shows its number',
  ]);
  assert.deepEqual(unasked(ask, givens, rowOf("?", { ball: "red" }, "?")), [
    'things[1]: must be a whole number, as {"card": "14"}',
  ]);
  assert.deepEqual(unasked(ask, givens, { kind: "line", style: "fence", count: 3 }), [
    "style: most-largest reads things in a row, style row, not fence",
  ]);
});

test("the middle number told refuses what does not go with it", () => {
  const ask = { ask: "most-largest" };
  assert.deepEqual(unasked(ask, { count: 2, sum: 9, middle: -1, together: 1 }), [
    "givens.count: must be from 3 to 12",
    "givens.middle: must be from 0 to 10000",
    "givens.together: with the middle number told, one number alone is asked; leave it out",
  ]);
  assert.deepEqual(unasked({ ask: "least-smallest" }, { count: 3, sum: 9, middle: 3 }), [
    "givens.to: least-smallest needs it, the most a number may be",
  ]);
  assert.equal(
    found(ask, { count: 5, sum: 20, middle: 9, different: true }),
    "no 5 different whole numbers from 1 up with 9 in the middle add up to 20",
  );
  assert.equal(found(ask, { count: 4, sum: 10_000, middle: 2500 }), 4999);
});

// --- unknown-card ------------------------------------------------------------------

const card = (want: string) => ({ ask: "unknown-card", want });
const wants = ["number", "sum", "ways", "middle", "middles"];

test("unknown-card finds the number of a card from the mean and the middle", () => {
  const seven = rowOf("14", "7", "18", "10", "11", "x", "x");
  assert.equal(found(card("sum"), { copies: 2, gap: 0 }, seven), 36);
  assert.equal(found(card("ways"), { gap: 0 }, seven), 3);
  proves({ scene: seven, question: card("sum"), givens: { gap: 0 } }, 36);
  assert.deepEqual(candidates(card("number"), { gap: 0 }, seven), [5, 12, 19]);
  assert.equal(
    found(card("middle"), { gap: 0 }, seven),
    "3 numbers fit, and their middles differ: 10, 12, 14",
  );
  assert.equal(found(card("middle"), { numbers: [6, 14, 3, 9], mean: 10 }), 9);
  assert.equal(found(card("middles"), { numbers: [14, 3, 20, 8] }), 7);
  assert.equal(found(card("number"), { numbers: [6, 9, 13, 16], gap: 1 }), 16);
  assert.equal(found(card("sum"), { numbers: [6, 9, 13, 16], gap: 0 }), 33);
  assert.equal(found(card("sum"), { numbers: [7, 4, 15], gap: 0 }), 30);
  // Of an even count the middle may be a half: 4, 7, 12 and 15 have 9.5.
  assert.equal(found(card("middle"), { numbers: [7, 4, 15], gap: 0, to: 12 }), 9.5);
  assert.equal(found(card("middles"), { numbers: [7, 4, 15], gap: 0, to: 12 }), 0);
});

test("unknown-card agrees with every number tried", () => {
  const next = lot(11);
  for (let i = 0; i < 400; i++) {
    const numbers = Array.from({ length: 2 + next(5) }, () => next(12));
    const copies = 1 + next(2);
    const told = [{}, { mean: 1 + next(12) }, { gap: next(5) - 2 }][i % 3] as {
      mean?: number;
      gap?: number;
    };
    const [from, to] = [next(3), 20 + next(30)];
    const fits: [number, number][] = [];
    for (let x = from; x <= to; x++) {
      const row = [...numbers, x, ...(copies === 2 ? [x] : [])].sort((a, b) => a - b);
      const half = row.length / 2;
      const middle = row.length % 2 ? row[half - 0.5]! : (row[half - 1]! + row[half]!) / 2;
      const mean = sum(row) / row.length;
      const close = (a: number, b: number) => Math.abs(a - b) < 1e-9;
      if (told.mean !== undefined && !close(mean, told.mean)) continue;
      if (told.gap !== undefined && !close(middle - mean, told.gap)) continue;
      fits.push([x, middle]);
    }
    const middles = sorted(fits.map(([, m]) => m));
    const values = {
      number: fits.map(([x]) => x),
      sum: [sum(fits.map(([x]) => x))],
      ways: [fits.length],
      middle: middles,
      middles: [middles.filter((m) => m % 1 === 0).length],
    };
    const scene = rowOf("x", ...numbers.map(String), ...(copies === 2 ? ["x"] : []));
    for (const [want, all] of Object.entries(values)) {
      const key = fits.length > 0 ? all : [];
      agrees(card(want), { ...told, from, to, numbers, copies }, key);
      agrees(card(want), { ...told, from, to }, key, scene);
    }
  }
});

test("unknown-card has no answer where no number fits", () => {
  for (const want of wants)
    assert.equal(
      found(card(want), { numbers: [1, 2], mean: 1000, to: 50 }),
      "no whole number from 1 to 50 on the unknown card fits",
    );
  assert.equal(found(card("number"), { numbers: [0, 0], mean: 1000 }), 3000);
  assert.equal(found(card("number"), { numbers: [0, 0], mean: 1, from: 3, to: 3 }), 3);
});

test("unknown-card refuses a row without its card and givens that do not go together", () => {
  const ask = card("number");
  assert.deepEqual(unasked(ask, { numbers: [3, 4] }, rowOf("3", "4", "x")), [
    "givens.numbers: the scene draws the numbers",
  ]);
  assert.deepEqual(unasked(ask, { copies: 2 }, rowOf("3", "4", "x")), [
    'givens.copies: the row has 1 of its cards "x"',
  ]);
  assert.deepEqual(unasked(ask, {}, rowOf("3", "y", { ball: "red" })), [
    'things: unknown-card reads one or two cards {"card": "x"}, and the row has 0',
    'things[1]: must be a whole number, as {"card": "14"}',
    'things[2]: unknown-card reads cards alone, as {"card": "14"}',
  ]);
  assert.deepEqual(unasked(ask, {}, rowOf("x", "1001", "x", "x")), [
    'things: unknown-card reads one or two cards {"card": "x"}, and the row has 3',
    "things: unknown-card reads 2 to 9 cards with numbers, and the row has 1",
    "things[1]: must be from 0 to 1000",
  ]);
  assert.deepEqual(unasked(ask, {}, { kind: "line", style: "fence", count: 3 }), [
    "style: unknown-card reads things in a row, style row, not fence",
  ]);
  assert.deepEqual(
    unasked(card("x"), { numbers: [3], copies: 3, mean: 4, gap: 0, from: 9, to: 8 }),
    [
      "question.want: must be one of number, sum, ways, middle, middles",
      "givens.copies: must be from 1 to 2",
      "givens.numbers: must hold at least 2",
      "givens.gap: givens.mean is told; tell one of the two",
      "givens.to: 8 is below the least the number may be, 9",
    ],
  );
});

test("unknown-card refuses an answer that its own end alone gives", () => {
  const end =
    "givens.to: a number above 10000 fits too, and the answer is another with it; tell the most that the number may be";
  // Of 2, 6, x and x the middle is 1 above the mean for every x from 6 on.
  const family = { numbers: [2, 6], copies: 2, gap: 1 };
  assert.deepEqual(unasked(card("ways"), family), [end]);
  assert.deepEqual(unasked(card("sum"), { numbers: [3, 8] }), [end]);
  assert.equal(found(card("ways"), { ...family, to: 20 }), 15);
  // The numbers that fit go on and on, but the middle stays one of these.
  assert.equal(found(card("middles"), { numbers: [3, 8, 9] }), 3);
  assert.deepEqual(unasked(card("number"), { numbers: [3, 8], mean: 5, from: null, to: null }), [
    "givens.from: must be a whole number",
    "givens.to: must be a whole number",
  ]);
});
