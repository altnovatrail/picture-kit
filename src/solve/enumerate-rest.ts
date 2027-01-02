// The question same-rest of enumerate: an unknown number that several numbers leave the same rest by.

import { int, largestNumber, list, type Obj, oneOf, type Problems } from "../read.ts";
import { type Proof, several, solved, unsolved } from "./proof.ts";

/**
 * The givens of `same-rest`, each a whole number: numbers, two to five different ones, each 2 to
 * 10 000; from and to, the least and the most the unknown number may be, 2 to 1000, to not below
 * from; least, the least that a rest may be, 0 to 1000, 0 when it is left out; times, with two
 * numbers alone, 2 to 5: the second leaves not the same as the first but so many times as much.
 */
export type SameRestGivens = {
  numbers?: number[];
  from?: number;
  to?: number;
  least?: number;
  times?: number;
};

/**
 * `same-rest`: all of givens.numbers leave the same when they are shared by one unknown number: want
 * is that number, the divisor; the rest that each of them leaves, with givens.times the first of
 * them; or count, how many such numbers there are from givens.from to givens.to, which may be 0. 260,
 * 398 and 651 leave the same by 23 alone, the rest 7. Every number of the range is tried. It reads no
 * scene. Where several numbers fit the divisor is not proved, the ten smallest at most its
 * candidates, and the rest is proved only where it is the same by all of them; where none fits
 * neither has an answer. A rest of 0 is a rest, and 0 is so many times 0: with least 1 something is
 * left over.
 */
export type SameRestQuestion = { ask: "same-rest"; want: "divisor" | "rest" | "count" };

const wants = ["divisor", "rest", "count"] as const;
const divisorMost = 1000;
const numbersMost = 5;
const timesMost = 5;

/** checkSameRest checks the members and the givens of same-rest. */
export function checkSameRest(q: Obj, g: Obj, problems: Problems): void {
  oneOf(q.want, wants, "question.want", problems);
  const numbers = list(g.numbers, "givens.numbers", problems, 2, numbersMost);
  numbers.forEach((n, i) => {
    int(n, `givens.numbers[${i}]`, problems, 2, largestNumber);
    if (numbers.indexOf(n) !== i) problems.push(`givens.numbers[${i}]: ${n} is named twice`);
  });
  const before = problems.length;
  const from = int(g.from, "givens.from", problems, 2, divisorMost);
  const to = int(g.to, "givens.to", problems, 2, divisorMost);
  if (problems.length === before && to < from)
    problems.push(`givens.to: ${to} is below givens.from, ${from}`);
  if (g.least !== undefined) int(g.least, "givens.least", problems, 0, divisorMost);
  if (g.times === undefined) return;
  int(g.times, "givens.times", problems, 2, timesMost);
  if (numbers.length !== 2)
    problems.push("givens.times: compares the rests of two numbers, and there are not two");
}

/** solveSameRest answers same-rest, trying every number of the range. */
export function solveSameRest({ want }: SameRestQuestion, g: SameRestGivens): Proof {
  const fits: number[] = [];
  const rests = new Set<number>();
  for (let by = g.from!; by <= g.to!; by++) {
    const left = g.numbers!.map((n) => n % by);
    const wanted = left.map((_, i) => left[0]! * (i === 0 ? 1 : (g.times ?? 1)));
    if (left.some((r, i) => r !== wanted[i] || r < (g.least ?? 0))) continue;
    fits.push(by);
    rests.add(left[0]!);
  }
  if (want === "count") return solved({ number: fits.length }, []);
  const found = want === "divisor" ? fits : [...rests].sort((a, b) => a - b);
  if (found.length === 1) return solved({ number: found[0]! }, []);
  if (found.length === 0)
    return unsolved(`no number from ${g.from} to ${g.to} leaves the rests told`, []);
  return several(found, `${fits.length} numbers leave the rests told`, []);
}
