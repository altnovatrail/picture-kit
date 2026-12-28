// The searches that work a number out before they try one, each against a search by hand that tries
// every number.

import assert from "node:assert/strict";
import { test } from "node:test";
import { prove } from "../src/solve/index.ts";

type Outcome = { answers: number[] };
const asked = { ask: true };

/** told is what a solver finds: its answer, or its candidates in order. */
function told(solver: string, scene: unknown, question: unknown, givens?: unknown): Outcome {
  const proof = prove(solver, scene, question, givens);
  const found = proof.proved ? [proof.answer] : proof.candidates;
  return { answers: found.map((a) => (a as { number: number }).number) };
}

/** numbers gives a fixed row of whole numbers from 0 below a bound, by a step that visits them all. */
function numbers(seed: number): (below: number) => number {
  let at = seed;
  return (below) => {
    at = (at * 1103515245 + 12345) % 2147483648;
    return Math.floor(at / 65536) % below;
  };
}

/** sorted are the numbers of a set from the smallest on, as a proof names its candidates. */
const sorted = (found: Set<number>) => [...found].sort((a, b) => a - b);

test("a wall's bricks worked back from its shown numbers are those a search by hand finds", () => {
  const next = numbers(7);
  for (const rule of ["sum", "product"]) {
    const least = rule === "sum" ? 0 : 1;
    const up = (a: number, b: number) => (rule === "sum" ? a + b : a * b);
    for (let round = 0; round < 60; round++) {
      const bottom = [next(4), next(4), next(4)].map((v) => (least === 0 ? v : 1 + (v % 3)));
      if (round % 3 === 0) bottom[2] = bottom[0]!;
      const built = (b: number[]) => {
        const second = [up(b[0]!, b[1]!), up(b[1]!, b[2]!)];
        return [[up(second[0]!, second[1]!)], second, b];
      };
      const truth = built(bottom).flat();
      const hidden = truth.map(() => next(2) === 0);
      const at = next(6);
      hidden[at] = true;
      hidden[(at + 1 + next(5)) % 6] = false;
      const tied = round % 3 === 0 && hidden[3] && hidden[5] && at !== 3 && at !== 5;
      const cell = (i: number) => {
        if (i === at) return asked;
        if (tied && (i === 3 || i === 5)) return "x";
        return hidden[i] ? null : truth[i]!;
      };
      const rows = [[cell(0)], [cell(1), cell(2)], [cell(3), cell(4), cell(5)]];
      const top = Math.max(...truth.filter((_, i) => !hidden[i]));
      const found = new Set<number>();
      for (let a = least; a <= top; a++)
        for (let b = least; b <= top; b++)
          for (let c = least; c <= top; c++) {
            const all = built([a, b, c]).flat();
            if (tied && a !== c) continue;
            if (all.every((v, i) => hidden[i] || v === truth[i])) found.add(all[at]!);
          }
      const scene = { kind: "pyramid", rows, rule };
      assert.deepEqual(
        told("pyramid", scene, { ask: "brick" }).answers,
        sorted(found),
        JSON.stringify(rows),
      );
    }
  }
});

test("a wall of numbers to 10000 is worked out from its shown bricks at once", () => {
  const wall = (rows: unknown[][], rule = "sum") => ({ kind: "pyramid", rows, rule });
  const brick = { ask: "brick" };
  const big = wall([[9900], [null, 5400], [null, asked, null], [1500, null, null, 2400]]);
  assert.deepEqual(told("pyramid", big, brick).answers, [2000]);
  const product = wall([[10000], [100, null], [null, asked, null]], "product");
  assert.deepEqual(told("pyramid", product, brick).answers, [1, 2, 4, 5, 10, 20, 25, 50, 100]);
  assert.deepEqual(
    told("pyramid", wall([[7], [2, null], [null, asked, 1]], "product"), brick).answers,
    [],
  );
});

test("a sum, a difference and a product by a digit are filled as a search by hand fills them", () => {
  const next = numbers(11);
  const works = {
    "+": (a: number, b: number) => a + b,
    "-": (a: number, b: number) => a - b,
    "×": (a: number, b: number) => a * b,
  };
  for (const operator of ["+", "-", "×"] as const)
    for (let round = 0; round < 60; round++) {
      const a = 100 + next(900);
      const b = 2 + next(8);
      const written = [String(a), String(b), String(works[operator](a, b))];
      const masks = written.map((w) => [...w].map(() => next(5) < 2));
      masks[2]![0] = true;
      const operands = written.slice(0, 2).map((w, r) => hide(w, masks[r]!));
      const scene = { kind: "column", operator, operands, result: hide(written[2]!, masks[2]!) };
      const fits = (n: number, r: number) => {
        const s = String(n);
        return (
          s.length === written[r]!.length &&
          [...s].every((d, k) => masks[r]![k] || d === written[r]![k])
        );
      };
      const found = new Set<number>();
      for (let x = 100; x < 1000; x++)
        for (let y = 0; y < 10; y++)
          if (fits(x, 0) && fits(y, 1) && fits(works[operator](x, y), 2))
            found.add(works[operator](x, y));
      // An open question names ten answers at most.
      assert.deepEqual(
        told("column", scene, { ask: "number", row: "result" }).answers,
        sorted(found).slice(0, 10),
        JSON.stringify(scene),
      );
    }
  /** hide writes a number with some of its digits as empty boxes. */
  function hide(words: string, mask: boolean[]): string {
    return [...words].map((d, k) => (mask[k] ? "_" : d)).join("");
  }
});

test("the letters of a product stand for digits of their own, in its result too", () => {
  const scene = { kind: "column", operator: "×", operands: ["ABCD", 4], result: "DCBA" };
  assert.deepEqual(told("column", scene, { ask: "number", row: 0 }).answers, [2178]);
  assert.deepEqual(told("column", scene, { ask: "letter", letter: "B" }).answers, [1]);
  const under = { kind: "column", operator: "×", operands: ["2_3", 4], result: "A_B" };
  assert.deepEqual(told("column", under, { ask: "fillings" }).answers, [5]);
});

test("the values of shapes that equations give are those a search by hand finds", () => {
  const next = numbers(23);
  const P = (shape: string, color: string) => ({ shape, color });
  const three = [P("triangle", "red"), P("circle", "blue"), P("square", "green")];
  type Term = { sign: number; of: (number | string)[] };
  for (let round = 0; round < 80; round++) {
    const truth = three.map(() => 1 + next(6));
    const value = (v: number[], terms: Term[]) =>
      terms.reduce(
        (all, t) =>
          all +
          t.sign *
            t.of.reduce<number>((p, f) => p * (typeof f === "number" ? v[f]! : Number(f)), 1),
        0,
      );
    const rows: { terms: Term[]; mark: string; right: number }[] = [];
    for (let r = 0; r < 3; r++) {
      const terms: Term[] = [
        { sign: 1, of: [next(3), ...(next(3) === 0 ? [next(3)] : next(3) === 0 ? ["2"] : [])] },
        { sign: next(3) === 0 ? -1 : 1, of: [next(3)] },
      ];
      const right = value(truth, terms);
      if (right < 0) terms[1]!.sign = 1;
      const sum = value(truth, terms);
      const mark = r === 2 && next(2) === 0 ? "<" : "=";
      rows.push({ terms, mark, right: mark === "<" ? sum + 1 + next(3) : sum });
    }
    const used = [...new Set(rows.flatMap((r) => r.terms.flatMap((t) => t.of)))].filter(
      (f) => typeof f === "number",
    );
    const at = used[next(used.length)]!;
    const items = rows.map(({ terms, mark, right }) => [
      ...terms.flatMap((t, k) => [
        ...(k > 0 ? [{ op: t.sign > 0 ? "+" : "-" }] : []),
        ...t.of.flatMap((f, j) => [
          ...(j > 0 ? [{ op: "×" }] : []),
          typeof f === "number" ? three[f]! : { number: f },
        ]),
      ]),
      { op: mark },
      { number: String(right) },
    ]);
    const scene = {
      kind: "shapes",
      rows: [...items.map((i) => ({ items: i })), { items: [three[at]!, { op: "=" }, asked] }],
    };
    // The largest number shown, or 20 where every one is smaller, bounds what a shape stands for.
    const top = Math.max(20, ...rows.map((r) => r.right));
    const taken = three.map(() => new Set<number>());
    const all = three.map((_, k) => (used.includes(k) ? top : 1));
    for (let a = 1; a <= all[0]!; a++)
      for (let b = 1; b <= all[1]!; b++)
        for (let c = 1; c <= all[2]!; c++)
          if (
            rows.every(({ terms, mark, right }) => {
              const left = value([a, b, c], terms);
              return mark === "=" ? left === right : left < right;
            })
          )
            for (const [k, v] of [a, b, c].entries()) taken[k]!.add(v);
    // One number for the shape asked proves nothing while another shape may take two.
    const loose = taken[at]!.size === 1 && taken.some((t) => t.size > 1);
    assert.deepEqual(
      told("shapes", scene, { ask: "value" }).answers,
      loose ? [] : sorted(taken[at]!),
      JSON.stringify(scene),
    );
  }
});

test("equations of numbers to 10000 are solved without trying each", () => {
  const N = (n: number) => ({ number: String(n) });
  const [a, b, c] = [
    { shape: "triangle", color: "red" },
    { shape: "circle", color: "blue" },
    { shape: "square", color: "green" },
  ];
  const plus = { op: "+" };
  const eq = { op: "=" };
  const rows = (...all: unknown[][]) => ({ kind: "shapes", rows: all.map((items) => ({ items })) });
  const scene = rows(
    [a, plus, a, eq, N(9000)],
    [a, plus, b, eq, N(7250)],
    [b, { op: "-" }, c, eq, N(1500)],
    [c, eq, asked],
  );
  assert.deepEqual(told("shapes", scene, { ask: "value" }).answers, [1250]);
});

test("a magic square with a sum of thousands is filled from the places its lines leave one open in", () => {
  const slot = { ask: "slot" };
  const square = (slots: unknown[]) => ({ kind: "magic", shape: "grid", slots });
  const slots = [1200, null, null, null, 1000, null, asked, 1300, 800];
  assert.deepEqual(told("magic", square(slots), slot, { sum: 3000 }).answers, [900]);
  // Every number of a square is a whole one from 0 on, so a line over its sum has no answer.
  assert.deepEqual(told("magic", square(slots), slot, { sum: 2000 }).answers, []);
});

test("operands all hidden under a hidden result are counted, and none is kept", () => {
  const wide = { kind: "column", operator: "+", operands: ["___", "___"], result: "____" };
  let many = 0;
  for (let a = 100; a < 1000; a++) for (let b = 100; b < 1000; b++) if (a + b >= 1000) many++;
  assert.deepEqual(told("column", wide, { ask: "fillings" }).answers, [many]);
});

test("the masses that weights of thousands weigh are counted on one pan and on both", () => {
  const values = [1000, 2000, 3000, 7000, 9000, 10000];
  const scene = { kind: "bits", look: "weights", places: values.map((value) => ({ value })) };
  for (const pans of ["one", "both"]) {
    const sides = pans === "one" ? [0, 1] : [-1, 0, 1];
    const found = new Set<number>();
    for (let way = 0; way < sides.length ** 6; way++) {
      const mass = values.reduce(
        (all, v, i) => all + v * sides[Math.floor(way / sides.length ** i) % sides.length]!,
        0,
      );
      if (mass > 0) found.add(mass);
    }
    const question = pans === "one" ? { ask: "totals", pans } : { ask: "totals" };
    assert.deepEqual(told("bits", scene, question).answers, [found.size]);
  }
});

test("a ring of boxes too large to try stops, and proves nothing", () => {
  const ring = (shown: number) => ({
    kind: "magic",
    shape: "square",
    rule: "neighbours",
    slots: [null, shown, null, asked, null, shown, null, null],
  });
  const why = (shown: number) => {
    const proof = prove("magic", ring(shown), { ask: "slot" });
    assert.ok(!proof.proved);
    return proof.why;
  };
  assert.match(why(9000), /stopped after 2000000 tries/);
  assert.doesNotMatch(why(9), /stopped/);
});
