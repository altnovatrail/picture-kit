// The question fraction-row of the solver of patterns: what a row of fractions makes together.

import { add, less, type Rat, rat, sayRat, sub, zero } from "../kinds/exact.ts";
import { int, largestNumber, list, type Obj, type Problems } from "../read.ts";
import { type Proof, solved, unsolved } from "./proof.ts";

/** The givens of `fraction-row` of PatternQuestion, which says what each is. */
export type FractionRowGivens = {
  parts?: string[];
  under?: number[];
  step?: number;
  times?: number;
  over?: number;
  count?: number;
  "lacks-to"?: number;
};

/**
 * `fraction-row`: the sum of a row of fractions, worked out exactly: a number where it is whole,
 * else a text in lowest terms, "3/20". It reads no scene, and refuses one. The givens tell the row in
 * one of two ways:
 *
 * - `parts`, 2 to 12 fractions as texts, "1/28", each of two whole numbers 1 to 10 000;
 * - `under`, one to three whole numbers 1 to 1000, which multiplied make the number below the line
 *   of the first fraction; either `step`, 1 to 100, which each of them grows by from one fraction to
 *   the next, or, where under is one number, `times`, 2 to 10, which it is multiplied by; `over`, the
 *   number above every line, 1 to 100, 1 when it is left out; and `count`, how many fractions, 2 to
 *   1000. {"under": [11, 12], "step": 1, "count": 9} is 1/(11 × 12) + 1/(12 × 13) + … + 1/(19 × 20)
 *   and makes 9/220; {"under": [2], "times": 2, "count": 10} is 1/2 + 1/4 + … and makes 1023/1024.
 *
 * With `lacks-to` of the givens, 1 to 1000, it asks in place of the sum how much the sum lacks to
 * that number; there is no answer where the sum is not below it. Nor is there where the answer would
 * take more than 40 characters: an option's text may have 60, but so long a fraction is no answer to
 * choose by. Refused: two options that name one part.
 */
export type FractionRowQuestion = { ask: "fraction-row" };

const partsMost = 12;
const factorsMost = 3;
const factorMost = 1000;
const stepMost = 100;
const overMost = 100;
const countMost = 1000;
const lacksMost = 1000;
const timesMost = 10;
/** The longest answer in characters, shorter than an option's text may be. */
const textMost = 40;

/** Every given of fraction-row. */
export const fractionRowTakes: readonly string[] = [
  "parts",
  "under",
  "step",
  "times",
  "over",
  "count",
  "lacks-to",
];

/** partIn reads a fraction of two whole numbers from 1 to 10 000 as "1/28" writes it. */
export function partIn(written: unknown): Rat | undefined {
  const found =
    typeof written === "string" ? /^([1-9]\d{0,4})\/([1-9]\d{0,4})$/.exec(written) : null;
  const [over, under] = [Number(found?.[1]), Number(found?.[2])];
  return over <= largestNumber && under <= largestNumber ? rat(over, under) : undefined;
}

/** checkFractionRow checks the givens of fraction-row, and refuses a scene. */
export function checkFractionRow(g: Obj, drawn: boolean, problems: Problems): void {
  if (drawn)
    problems.push("scene: fraction-row reads no scene; the statement writes the fractions");
  if (g["lacks-to"] !== undefined) int(g["lacks-to"], "givens.lacks-to", problems, 1, lacksMost);
  if ((g.parts === undefined) === (g.under === undefined)) {
    problems.push("givens: fraction-row takes either parts or under, one of the two");
    return;
  }
  if (g.parts !== undefined) {
    for (const m of ["step", "times", "over", "count"])
      if (g[m] !== undefined) problems.push(`givens.${m}: goes with under, and parts tell the row`);
    list(g.parts, "givens.parts", problems, 2, partsMost).forEach((part, i) => {
      if (!partIn(part))
        problems.push(
          `givens.parts[${i}]: must be a fraction of two whole numbers from 1 to ${largestNumber}, as "1/28"`,
        );
    });
    return;
  }
  const under = list(g.under, "givens.under", problems, 1, factorsMost);
  under.forEach((v, i) => {
    int(v, `givens.under[${i}]`, problems, 1, factorMost);
  });
  if ((g.step === undefined) === (g.times === undefined))
    problems.push("givens: under goes on by either step or times, one of the two");
  if (g.step !== undefined) int(g.step, "givens.step", problems, 1, stepMost);
  if (g.times !== undefined) {
    int(g.times, "givens.times", problems, 2, timesMost);
    if (under.length > 1) problems.push("givens.times: multiplies one number; under holds more");
  }
  if (g.over !== undefined) int(g.over, "givens.over", problems, 1, overMost);
  int(g.count, "givens.count", problems, 2, countMost);
}

/** fractionsOf are the fractions of the row. */
function fractionsOf(g: FractionRowGivens): Rat[] {
  if (g.parts) return g.parts.map((p) => partIn(p)!);
  return Array.from({ length: g.count! }, (_, k) => {
    const factors = g.under!.map((u) =>
      g.times === undefined ? BigInt(u + g.step! * k) : BigInt(u) * BigInt(g.times) ** BigInt(k),
    );
    return rat(
      g.over ?? 1,
      factors.reduce((all, f) => all * f, 1n),
    );
  });
}

/** sumOf adds fractions up by halves of the row, so that the long numbers meet only at the end. */
function sumOf(parts: readonly Rat[]): Rat {
  if (parts.length <= 1) return parts[0] ?? zero;
  const half = parts.length >> 1;
  return add(sumOf(parts.slice(0, half)), sumOf(parts.slice(half)));
}

/** solveFractionRow adds the row up, and takes the sum from lacks-to where it is told. */
export function solveFractionRow(g: FractionRowGivens): Proof {
  const sum = sumOf(fractionsOf(g));
  const to = g["lacks-to"];
  if (to !== undefined && !less(sum, rat(to))) return unsolved(`the sum is not below ${to}`, []);
  const found = to === undefined ? sum : sub(rat(to), sum);
  if (found.d === 1n) return solved({ number: Number(found.n) }, []);
  const text = sayRat(found);
  if (text.length > textMost)
    return unsolved(`the answer is a fraction of more than ${textMost} characters`, []);
  return solved({ text }, []);
}
