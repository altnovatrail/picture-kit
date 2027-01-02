import assert from "node:assert/strict";
import { test } from "node:test";
import { asks, numbers } from "./asks.ts";

const { answer, open, refused } = asks("pattern");
const none = undefined;

const halves = { start: [11], rule: [{ if: { parity: "even" }, do: ["÷2"] }, { do: ["+7"] }] };
const products = { start: [2, 7], rule: [{ do: ["product", "last digit"] }] };
const rule = (want: string, givens: object) => answer(none, { ask: "by-rule", want }, givens);

test("by-rule follows a told rule until the row runs round", () => {
  assert.deepEqual(rule("number", { ...halves, place: 100 }), { number: 1 });
  assert.deepEqual(rule("round", halves), { number: 4 });
  assert.deepEqual(rule("before", halves), { number: 4 });
  assert.deepEqual(rule("number", { ...products, place: 40 }), { number: 8 });
  assert.deepEqual(rule("round", products), { number: 6 });
  assert.deepEqual(rule("before", products), { number: 2 });
  // A row that runs round from its first number on has none before.
  const turn = { start: [3], rule: [{ do: ["×3", "last digit"] }] };
  assert.deepEqual(rule("before", turn), { number: 0 });
  assert.deepEqual(rule("round", turn), { number: 4 });
  assert.deepEqual(rule("count", { ...turn, of: 7, upto: 11 }), { number: 3 });
  assert.deepEqual(rule("sum", { ...turn, upto: 6 }), { number: 32 });
  // A number that stays is a round of one.
  const stays = { start: [18], rule: [{ do: ["digit sum"] }] };
  assert.deepEqual(rule("round", stays), { number: 1 });
  assert.deepEqual(rule("before", stays), { number: 1 });
});

test("by-rule finds each place, count and sum of the row as it is written out", () => {
  const rules: { givens: { start: number[]; rule: unknown }; next: (r: number[]) => number }[] = [
    {
      givens: { start: [9], rule: [{ do: ["digit squares"] }] },
      next: (r) => [...String(r.at(-1))].reduce((s, d) => s + Number(d) ** 2, 0),
    },
    {
      givens: {
        start: [5],
        rule: [
          { if: { "more-than": 20 }, do: ["-13"] },
          { if: { leaves: { by: 3, left: 2 } }, do: ["×2", "+1"] },
          { do: ["+4"] },
        ],
      },
      next: (r) => {
        const v = r.at(-1)!;
        return v > 20 ? v - 13 : v % 3 === 2 ? 2 * v + 1 : v + 4;
      },
    },
    {
      givens: { start: [1, 1], rule: [{ do: ["sum", "last digit"] }] },
      next: (r) => (r.at(-1)! + r.at(-2)!) % 10,
    },
  ];
  for (const { givens, next } of rules) {
    const row = [...givens.start];
    while (row.length < 200) row.push(next(row));
    for (const n of [3, 20, 61, 200]) {
      const first = row.slice(0, n);
      assert.deepEqual(rule("number", { ...givens, place: n }), { number: row[n - 1] });
      assert.deepEqual(rule("sum", { ...givens, upto: n }), {
        number: first.reduce((a, b) => a + b, 0),
      });
      const of = row[5]!;
      assert.deepEqual(rule("count", { ...givens, upto: n, of }), {
        number: first.filter((v) => v === of).length,
      });
    }
  }
});

test("by-rule has no answer where the row does not run round, or leaves the whole numbers", () => {
  const q = { ask: "by-rule", want: "round" };
  for (const [start, op] of [
    [1, "+1"],
    [5, "÷2"],
    [5, "-13"],
    [300, "square"],
  ] as const)
    assert.deepEqual(open(none, q, { start: [start], rule: [{ do: [op] }] }), []);
  const big = { start: [9999], rule: [{ do: ["+1", "-1"] }], upto: 1000 };
  assert.deepEqual(open(none, { ask: "by-rule", want: "sum" }, big), []);
  // The product of two cards may be large on the way to its last digit.
  assert.deepEqual(
    rule("number", { start: [9999, 9999], rule: [{ do: ["product", "last digit"] }], place: 3 }),
    { number: 1 },
  );
});

test("by-rule refuses a scene, a place that is told and a rule it cannot follow", () => {
  const q = { ask: "by-rule", want: "number" };
  const line = { kind: "line", style: "row", things: [{ card: "1" }, { card: "2" }] };
  assert.match(refused(line, q, { ...halves, place: 5 }), /by-rule reads no scene/);
  assert.match(refused(none, q, { ...products, place: 2 }), /tells the number at place 2/);
  assert.match(refused(none, q, { ...halves, place: 9, upto: 3 }), /givens\.upto: not a member/);
  assert.match(refused(none, q), /givens\.start: must be a list/);
  const bad = (r: unknown[], start = [1]) => refused(none, q, { start, rule: r, place: 9 });
  assert.match(bad([{ if: { parity: "odd" }, do: ["+1"] }]), /the last case is for every other/);
  assert.match(bad([{ do: ["+1"] }, { do: ["+2"] }]), /rule\[0\]\.if: must be a test/);
  assert.match(bad([{ do: ["product"] }]), /"product" is of the two numbers before/);
  assert.match(bad([{ do: ["+1"] }], [1, 2]), /must be "sum" or "product"/);
  assert.match(bad([{ do: ["/2"] }]), /do\[0\]: must be an operation/);
  assert.match(bad(["+1"]), /rule\[0\]: must be a case/);
  assert.match(refused(none, { ask: "by-rule", want: "last" }, halves), /question\.want/);
});

const sumRow = (q: object, givens: object) => answer(none, { ask: "row-from-sum", ...q }, givens);

test("row-from-sum tries every row that makes the sum", () => {
  const most = { want: "count", which: "most" };
  assert.deepEqual(sumRow({ want: "ways" }, { sum: 90 }), { number: 5 });
  assert.deepEqual(sumRow(most, { sum: 90 }), { number: 12 });
  assert.deepEqual(sumRow({ want: "ways" }, { sum: 45 }), { number: 5 });
  assert.deepEqual(sumRow({ want: "first" }, { sum: 85, step: 2, parity: "odd" }), { number: 13 });
  assert.deepEqual(sumRow({ want: "count" }, { sum: 110, first: 5 }), { number: 11 });
  assert.deepEqual(sumRow({ want: "first" }, { sum: 49, count: [3, 100] }), { number: 4 });
  assert.deepEqual(sumRow({ want: "count" }, { sum: 49, count: [3, 100] }), { number: 7 });
  assert.deepEqual(sumRow({ want: "can" }, { sum: 128 }), { truth: false });
  assert.deepEqual(sumRow({ want: "can" }, { sum: 129 }), { truth: true });
});

test("row-from-sum goes below zero where the givens let it", () => {
  const most = { want: "count", which: "most" };
  assert.deepEqual(sumRow({ want: "last" }, { sum: 21, first: -9 }), { number: 11 });
  assert.deepEqual(sumRow(most, { sum: 30, least: -10_000 }), { number: 60 });
  assert.deepEqual(sumRow({ want: "count" }, { sum: 0, first: -20 }), { number: 41 });
  assert.deepEqual(sumRow({ want: "last" }, { sum: 30, step: 2, first: -12 }), { number: 16 });
  assert.deepEqual(sumRow({ want: "count" }, { sum: 20, step: 2, first: -7 }), { number: 10 });
  assert.deepEqual(sumRow({ want: "ways" }, { sum: 45, least: -10_000 }), { number: 11 });
  // The longest row of all, and 0 among the numbers that start a row.
  assert.deepEqual(sumRow({ want: "count" }, { sum: 0, first: -10_000 }), { number: 20_001 });
  assert.deepEqual(sumRow({ want: "ways" }, { sum: 3, least: 0 }), { number: 2 });
  assert.deepEqual(sumRow({ want: "first", which: "least" }, { sum: 3, least: 0 }), { number: 0 });
});

test("row-from-sum agrees with every row written out", () => {
  for (const [step, least] of [
    [1, 1],
    [2, 0],
    [3, -6],
  ] as const)
    for (let sum = -12; sum <= 60; sum++) {
      const rows = new Set<string>();
      for (let first = least; first <= 60; first++) {
        let all = first;
        for (let n = 2; n <= 25; n++) {
          all += first + step * (n - 1);
          if (all === sum) rows.add(`${first} ${n}`);
        }
      }
      assert.deepEqual(sumRow({ want: "ways" }, { sum, step, least }), { number: rows.size });
    }
});

test("row-from-sum proves no more than the sum tells, and refuses what tells the answer", () => {
  const q = { ask: "row-from-sum", want: "first" };
  assert.deepEqual(open(none, q, { sum: 45 }), numbers(1, 5, 7, 14, 22));
  assert.deepEqual(open(none, q, { sum: 128 }), []);
  const line = { kind: "line", style: "row", things: [{ card: "1" }, { card: "2" }] };
  assert.match(refused(line, q, { sum: 45 }), /reads no scene/);
  assert.match(refused(none, q, { sum: 45, first: 5 }), /tells what the question asks/);
  assert.match(
    refused(none, { ...q, want: "last" }, { sum: 45, first: 5, least: 1, parity: "odd" }),
    /givens\.least: givens\.first tells.*\ngivens\.parity/,
  );
  assert.match(
    refused(none, { ...q, want: "count" }, { sum: 45, count: [3, 3] }),
    /givens\.count: tells/,
  );
  assert.match(refused(none, q, { sum: 45, count: [5, 3] }), /must be \[fewest, most\]/);
  assert.match(refused(none, q, { sum: 45, count: [1, 3] }), /count\[0\]: must be from 2/);
  assert.match(refused(none, { ...q, want: "can", which: "most" }, { sum: 45 }), /leave which out/);
  assert.match(refused(none, q, { sum: 10_001 }), /givens\.sum: must be from/);
});

const fractions = (givens: object) => answer(none, { ask: "fraction-row" }, givens);

test("fraction-row adds fractions up exactly", () => {
  const parts = ["1/10", "1/40", "1/88", "1/154", "1/238", "1/340"];
  assert.deepEqual(fractions({ parts }), { text: "3/20" });
  assert.deepEqual(fractions({ under: [11, 12], step: 1, count: 9 }), { text: "9/220" });
  assert.deepEqual(fractions({ under: [2, 7], step: 5, count: 8 }), { text: "2/21" });
  assert.deepEqual(fractions({ under: [2], times: 2, count: 10 }), { text: "1023/1024" });
  assert.deepEqual(fractions({ parts: ["3/4", "5/36", "7/144", "9/400", "11/900"] }), {
    text: "35/36",
  });
  const row = Array.from({ length: 10 }, (_, i) => `${2 ** (i + 1) - 1}/${2 ** (i + 1)}`);
  assert.deepEqual(fractions({ parts: row, "lacks-to": 10 }), { text: "1023/1024" });
  assert.deepEqual(fractions({ parts: ["1/2", "1/3", "1/6"] }), { number: 1 });
  assert.deepEqual(fractions({ under: [1, 2, 3], step: 1, count: 2, over: 4 }), { text: "5/6" });
  // The longest row, told by the difference of its ends: 1/1 - 1/1001.
  assert.deepEqual(fractions({ under: [1, 2], step: 1, count: 1000 }), { text: "1000/1001" });
});

test("fraction-row has no answer where the sum is not below the number, or too long to write", () => {
  const q = { ask: "fraction-row" };
  assert.deepEqual(open(none, q, { parts: ["1/2", "1/2"], "lacks-to": 1 }), []);
  assert.deepEqual(open(none, q, { under: [1], step: 1, count: 1000 }), []);
  assert.deepEqual(open(none, q, { under: [1000], times: 10, count: 1000 }), []);
});

test("fraction-row refuses a row told twice, a part out of form and options that name one part", () => {
  const q = { ask: "fraction-row" };
  const parts = ["1/2", "1/3"];
  const no = (givens: object, options?: unknown[]) =>
    refused(none, q, givens, options && { options });
  assert.match(no({ parts, under: [1] }), /either parts or under/);
  assert.match(no({ parts, count: 2 }), /givens\.count: goes with under/);
  assert.match(no({ parts: ["1/2", "0/3", "1/10001"] }), /parts\[1\].*\n.*parts\[2\]/);
  assert.match(no({ under: [1, 2], times: 2, count: 3 }), /multiplies one number/);
  assert.match(no({ under: [1], count: 3 }), /either step or times/);
  assert.match(
    no({ parts }, [{ text: "5/6" }, { number: 3 }, { text: "10/12" }, { text: "6/2" }]),
    /options\[2\].*options\[0\].*\noptions\[3\].*options\[1\]/,
  );
  const line = { kind: "line", style: "row", things: [{ card: "1" }, { card: "2" }] };
  assert.match(refused(line, q, { parts }), /reads no scene/);
});

const missing = (want: string, givens: object) =>
  answer(none, { ask: "missing-from-row", want }, givens);

test("missing-from-row finds what was left out of a row, or counted twice", () => {
  const two = { sum: 796, change: "out", many: 2 };
  assert.deepEqual(missing("changed", two), { number: 32 });
  assert.deepEqual(missing("last", two), { number: 41 });
  assert.deepEqual(missing("together", two), { number: 65 });
  const twice = { mean: "13.68", change: "twice" };
  assert.deepEqual(missing("changed", twice), { number: 17 });
  assert.deepEqual(missing("last", twice), { number: 25 });
  const out = { mean: "13.6", change: "out" };
  assert.deepEqual(missing("changed", out), { number: 11 });
  assert.deepEqual(missing("last", out), { number: 26 });
  assert.deepEqual(missing("changed", { sum: 100, change: "out" }), { number: 5 });
  assert.deepEqual(missing("changed", { sum: 200, change: "twice" }), { number: 10 });
  assert.deepEqual(missing("changed", { sum: 129, change: "out", step: 2 }), { number: 15 });
  const leaf = { sum: 603, change: "out", leaf: true };
  assert.deepEqual(missing("changed", leaf), { number: 31 });
  assert.deepEqual(missing("last", leaf), { number: 36 });
  assert.deepEqual(missing("can", { sum: 2, change: "out", step: 9 }), { truth: false });
  assert.deepEqual(missing("can", { sum: 2, change: "out" }), { truth: true });
});

test("missing-from-row agrees with every row written out", () => {
  for (const { change, many, step } of [
    { change: "out", many: 1, step: 1 },
    { change: "out", many: 3, step: 2 },
    { change: "twice", many: 1, step: 3 },
  ]) {
    const made = new Map<number, Set<number>>();
    for (let n = change === "out" ? many + 1 : 1; n <= 40; n++) {
      const row = Array.from({ length: n }, (_, i) => 1 + step * i);
      const all = row.reduce((a, b) => a + b, 0);
      for (let i = 0; i + many <= n; i++) {
        const part = row.slice(i, i + many).reduce((a, b) => a + b, 0);
        const sum = change === "out" ? all - part : all + part;
        made.set(sum, (made.get(sum) ?? new Set()).add(row[i]!));
      }
    }
    const extra = change === "out" ? { many } : {};
    for (let sum = 1; sum <= 120; sum++) {
      const found = [...(made.get(sum) ?? [])].sort((a, b) => a - b);
      const q = { ask: "missing-from-row", want: "changed" };
      const givens = { sum, change, step, ...extra };
      if (found.length === 1) assert.deepEqual(answer(none, q, givens), { number: found[0] });
      else assert.deepEqual(open(none, q, givens), numbers(...found.slice(0, 10)));
    }
  }
});

test("missing-from-row refuses a sum beside a mean, and what goes with the other change", () => {
  const q = { ask: "missing-from-row", want: "changed" };
  const no = (givens: object) => refused(none, q, givens);
  assert.match(no({ sum: 5, mean: "3", change: "out" }), /either sum or mean/);
  assert.match(no({ mean: "3.14159", change: "out" }), /givens\.mean: must be a text/);
  assert.match(no({ mean: "0", change: "out" }), /givens\.mean: must be a text/);
  assert.match(no({ sum: 5, change: "twice", many: 2 }), /one number alone is counted twice/);
  assert.match(no({ sum: 5, change: "twice", leaf: true }), /a leaf is left out/);
  assert.match(no({ sum: 5, change: "out", leaf: true, step: 2 }), /givens\.step: a leaf is two/);
  assert.match(no({ sum: 5, change: "out", leaf: false }), /must be true, or left out/);
  const line = { kind: "line", style: "row", things: [{ card: "1" }, { card: "2" }] };
  assert.match(refused(line, q, { sum: 5, change: "out" }), /reads no scene/);
});

const Q = { ask: true };
const E = { empty: true };
const row = (...ts: (number | object)[]) => ({
  kind: "line",
  style: "row",
  things: ts.map((t) => (typeof t === "number" ? { card: String(t) } : t)),
});
const told = { rule: "two-before" };

test("two-before fills a row from two of its numbers, or from one and the sum", () => {
  const q = { ask: "missing-in-row" };
  assert.deepEqual(answer(row(4, Q, E, E, E, 57), q, told), { number: 9 });
  assert.deepEqual(answer(row(Q, E, 10, E, E, 46), q, told), { number: 2 });
  assert.deepEqual(answer(row(3, Q, E, E, E, E), q, { ...told, total: 108 }), { number: 7 });
  // No other rule is tried: 2, 4, 6 steps by 2, and by the told rule goes on with 10.
  assert.deepEqual(answer(row(2, 4, 6, Q), { ask: "next-in-row" }, told), { number: 10 });
});

test("two-before agrees with every row written out", () => {
  const q = { ask: "missing-in-row" };
  for (const [first, last] of [
    [1, 8],
    [0, 21],
    [5, 23],
    [6, 7],
  ] as const) {
    const fits: number[] = [];
    for (let b = 0; b <= 50; b++) {
      const r = [first, b];
      while (r.length < 6) r.push(r.at(-1)! + r.at(-2)!);
      if (r[5] === last) fits.push(b);
    }
    const scene = row(first, Q, E, E, E, last);
    if (fits.length === 1) assert.deepEqual(answer(scene, q, told), { number: fits[0] });
    else assert.deepEqual(open(scene, q, told), numbers(...fits));
  }
  // One number alone leaves the row open.
  assert.deepEqual(open(row(E, E, Q, 4), q, told), numbers(2, 3, 4));
});

test("two-before refuses a row that is no such row", () => {
  const q = { ask: "missing-in-row" };
  assert.match(refused(row(1, Q, 3), q, told), /has 4 to 10 cards/);
  assert.match(refused(row(1, Q, Q, 3), q, told), /the row has 2/);
  assert.match(refused(row(1, 2, 3, Q), q, told), /ask next-in-row/);
  assert.match(refused(row(1, Q, 3, 4), { ask: "next-in-row" }, told), /ask missing-in-row/);
  assert.match(refused(row(E, Q, E, E), q, told), /no card shows a number/);
  assert.match(refused(row(1, Q, { ball: "red" }, 4), q, told), /things\[2\]: a row by two-before/);
  assert.match(refused(row(1, Q, 3, 4), q, { total: 5 }), /givens\.rule: must be "two-before"/);
  const beads = { kind: "necklace", necklaces: [{ open: true, beads: [Q, E, E, E] }] };
  assert.match(refused(beads, q, told), /number cards side by side/);
});
