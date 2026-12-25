import assert from "node:assert/strict";
import { test } from "node:test";
import { extremes, type ToldSum } from "../src/solve/extremes.ts";

/** chance gives the same numbers from 0 up to 1 on every run. */
function chance(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };
}

/** tried finds the extremes by trying every list of n numbers from 0 to top. */
function tried(n: number, sums: readonly ToldSum[], asked: readonly number[], top: number) {
  const x = Array.from({ length: n }, () => 0);
  const add = (of: readonly number[]) => of.reduce((sum, i) => sum + x[i]!, 0);
  const found: number[] = [];
  for (;;) {
    if (sums.every((s) => add(s.of) === s.total)) found.push(add(asked));
    let i = 0;
    while (i < n && x[i] === top) x[i++] = 0;
    if (i === n) break;
    x[i]!++;
  }
  if (found.length === 0) return "none";
  const [least, most] = [Math.min, Math.max].map((end) => found.reduce((a, b) => end(a, b)));
  return { least, most };
}

test("the extremes of small sums are those of every list of numbers tried", () => {
  const next = chance(7);
  let none = 0;
  for (let round = 0; round < 1500; round++) {
    const top = 2 + Math.floor(next() * 4);
    const x = Array.from({ length: 1 + Math.floor(next() * 5) }, () =>
      Math.floor(next() * (top + 1)),
    );
    const some = () => x.flatMap((_, i) => (next() < 0.5 ? [i] : []));
    const sums = Array.from({ length: Math.floor(next() * 5) }, () => {
      const of = some();
      const off = next() < 0.1 ? 1 : 0;
      return { of, total: of.reduce((sum, i) => sum + x[i]!, 0) + off };
    });
    const asked = some();
    const want = tried(x.length, sums, asked, top);
    if (want === "none") none++;
    assert.deepEqual(extremes(x.length, sums, asked, top), want, JSON.stringify({ sums, asked }));
  }
  assert.ok(none > 20);
});

test("sums that only halves would keep have no extremes, however large", () => {
  const pairs = (total: number) =>
    [
      [0, 1],
      [1, 2],
      [0, 2],
    ].map((of) => ({ of, total }));
  assert.deepEqual(extremes(3, pairs(5000), [0], 10000), { least: 2500, most: 2500 });
  assert.equal(extremes(3, pairs(4999), [0], 10000), "none");
  // The halves leave whole numbers only where a fourth and a fifth make up for them.
  const eased = [...pairs(0).map(({ of }, i) => ({ of: [...of, 3 + i], total: 4999 }))];
  assert.deepEqual(extremes(6, eased, [0, 1, 2], 10000), { least: 0, most: 7498 });
});

test("the extremes are found where every corner of the numbers is a fraction", () => {
  const sums = [
    { of: [0, 3], total: 4 },
    { of: [1, 2, 3], total: 8 },
    { of: [0, 2], total: 6 },
  ];
  assert.deepEqual(extremes(5, sums, [0, 1, 3, 4], 5), { least: 4, most: 13 });
  const large = [
    { of: [1, 5], total: 10287 },
    { of: [2, 5], total: 10228 },
    { of: [1, 2, 3], total: 19400 },
    { of: [1, 4, 5], total: 20171 },
  ];
  assert.deepEqual(extremes(6, large, [0, 4], 10000), { least: 9884, most: 19884 });
});

test("a search with too few tries gives up, and says nothing", () => {
  const sums = [{ of: [0, 1], total: 9 }];
  assert.deepEqual(extremes(2, sums, [0], 10), { least: 0, most: 9 });
  assert.equal(extremes(2, sums, [0], 10, 0), undefined);
  assert.equal(extremes(2, sums, [0], 10, 1), undefined);
});
