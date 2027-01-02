// Numbers that a rule joins in twos, in place of a drawn graph: two that add up to a square, that
// differ by 3 or 5, one of which goes into the other. A crowd of them has more lines than a picture
// holds.

import { int, isObj, largestNumber, list, type Obj, oneOf, type Problems } from "../read.ts";

/**
 * Which two numbers are joined: `sum`, two whose sum is a square number, a prime one or one of a
 * list, 1 to 12 different numbers from 2 to 20 000; `differ`, two whose difference, the larger less
 * the smaller, is one of a list, 1 to 12 different numbers from 1 to 9999; `divides`, two of which
 * one goes into the other with nothing left over.
 */
export type JoinRule =
  { sum: "square" | "prime" | number[] } | { differ: number[] } | { divides: true };

/** What the statement tells of numbers a rule joins; which a question takes is in GraphQuestion. */
export type RuleGivens = {
  /** The first of the numbers, every whole number from it to `to`. */
  from?: number;
  to?: number;
  /** The numbers one by one, all different. */
  numbers?: number[];
  rule?: JoinRule;
};

const rules = ["sum", "differ", "divides"] as const;
const mostListed = 12;

function checkListed(value: unknown, path: string, from: number, to: number, problems: Problems) {
  list(value, path, problems, 1, mostListed).forEach((v, i, all) => {
    int(v, `${path}[${i}]`, problems, from, to);
    if (all.indexOf(v) < i) problems.push(`${path}[${i}]: ${String(v)} is there already`);
  });
}

/** checkRule reads givens.rule. */
function checkRule(rule: unknown, problems: Problems): void {
  const told = isObj(rule) ? Object.keys(rule) : [];
  if (!isObj(rule) || told.length !== 1 || !(rules as readonly string[]).includes(told[0]!)) {
    problems.push(
      'givens.rule: must say which two numbers are joined, as {"sum": "square"}, {"differ": [3, 5]} or {"divides": true}',
    );
    return;
  }
  if (rule.divides !== undefined) {
    if (rule.divides !== true) problems.push("givens.rule.divides: must be true");
  } else if (rule.differ !== undefined)
    checkListed(rule.differ, "givens.rule.differ", 1, largestNumber - 1, problems);
  else if (typeof rule.sum === "string")
    oneOf(rule.sum, ["square", "prime"], "givens.rule.sum", problems);
  else checkListed(rule.sum, "givens.rule.sum", 2, 2 * largestNumber, problems);
}

/** checkTold reads the numbers of the givens, from and to or numbers, least to most of them. */
function checkTold(g: Obj, least: number, most: number, problems: Problems): number[] {
  if (g.numbers !== undefined) {
    if (g.from !== undefined || g.to !== undefined)
      problems.push("givens: tell the numbers by from and to, or one by one by numbers");
    return list(g.numbers, "givens.numbers", problems, least, most).map((v, i, all) => {
      if (all.indexOf(v) < i) problems.push(`givens.numbers[${i}]: ${String(v)} is there already`);
      return int(v, `givens.numbers[${i}]`, problems, 1, largestNumber);
    });
  }
  const before = problems.length;
  const from = int(g.from, "givens.from", problems, 1, largestNumber);
  const to = int(g.to, "givens.to", problems, 1, largestNumber);
  if (problems.length > before) return [];
  const count = to - from + 1;
  if (count < least || count > most) {
    problems.push(
      `givens.to: must leave ${least} to ${most} numbers from ${from} on, and this leaves ${Math.max(0, count)}`,
    );
    return [];
  }
  return Array.from({ length: count }, (_, i) => from + i);
}

/**
 * ruledNumbers reads numbers and the rule that joins them, and gives the numbers, the least first:
 * those of the givens, or those of the cards where a scene shows them. It refuses a rule that joins
 * no two of them.
 */
export function ruledNumbers(
  g: Obj,
  cards: readonly number[] | undefined,
  least: number,
  most: number,
  problems: Problems,
): number[] {
  const before = problems.length;
  const numbers = (cards ?? checkTold(g, least, most, problems)).toSorted((a, b) => a - b);
  checkRule(g.rule, problems);
  if (problems.length === before && joinedBy(numbers, g.rule as JoinRule).every((n) => n === 0))
    problems.push("givens.rule: joins no two of the numbers");
  return numbers;
}

const isSquare = (n: number) => Number.isInteger(Math.sqrt(n));
function isPrime(n: number): boolean {
  for (let d = 2; d * d <= n; d++) if (n % d === 0) return false;
  return n > 1;
}

/** joinedBy gives, for each number, the numbers the rule joins it to, as the bits of one number. */
export function joinedBy(numbers: readonly number[], rule: JoinRule): number[] {
  const fits = (small: number, large: number): boolean => {
    if ("divides" in rule) return large % small === 0;
    if ("differ" in rule) return rule.differ.includes(large - small);
    if (rule.sum === "square") return isSquare(small + large);
    return rule.sum === "prime" ? isPrime(small + large) : rule.sum.includes(small + large);
  };
  return numbers.map((a, i) =>
    numbers.reduce(
      (set, b, j) => (i !== j && fits(Math.min(a, b), Math.max(a, b)) ? set | (1 << j) : set),
      0,
    ),
  );
}
