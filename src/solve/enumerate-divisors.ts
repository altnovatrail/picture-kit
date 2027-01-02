// The question divisor-count of enumerate: how many numbers go into a product of powers, worked from
// how often each prime stands in it, however large the product.

import { largestNumber, type Obj, oneOf, type Problems } from "../read.ts";
import { rowsOf } from "./enumerate-asks.ts";
import { type Proof, solved } from "./proof.ts";

/** The givens of `divisor-count`: terms, one to four products of equal numbers, each a factor, 2 to 10 000, and its count, how many times it stands there, 1 to 100, all multiplied together. */
export type DivisorCountGivens = { terms?: { factor: number; count: number }[] };

/**
 * `divisor-count`: how many whole numbers, 1 and the product itself among them, go into the product
 * of givens.terms, a number; of counts only the odd ones of them, the square ones, the cube ones, 1
 * among each, or "both", those that are a square and a cube. Four 18s multiplied have 45, 15 of them
 * square. It is worked from the primes, so the product may be of any size. It reads no scene and
 * refuses an answer above 10 000.
 */
export type DivisorCountQuestion = {
  ask: "divisor-count";
  of?: "odd" | "square" | "cube" | "both";
};

const kinds = ["odd", "square", "cube", "both"] as const;

type Terms = readonly { factor: number; count: number }[];

/** primesOf tells how often each prime stands in the product. */
function primesOf(terms: Terms): Map<number, number> {
  const often = new Map<number, number>();
  const add = (p: number, count: number) => often.set(p, (often.get(p) ?? 0) + count);
  for (const { factor, count } of terms) {
    let left = factor;
    for (let p = 2; p * p <= left; p++) for (; left % p === 0; left /= p) add(p, count);
    if (left > 1) add(left, count);
  }
  return often;
}

/**
 * divisorCount multiplies, prime by prime, the ways to take it: none of it up to all, by twos in a
 * square, by threes in a cube, by sixes in both, and no 2 at all in an odd number.
 */
function divisorCount(terms: Terms, of: DivisorCountQuestion["of"]): number {
  const step = of === "square" ? 2 : of === "cube" ? 3 : of === "both" ? 6 : 1;
  let ways = 1;
  for (const [p, often] of primesOf(terms))
    if (of !== "odd" || p !== 2) ways *= Math.floor(often / step) + 1;
  return ways;
}

/** checkDivisorCount checks the members and the givens of divisor-count. */
export function checkDivisorCount(q: Obj, g: Obj, problems: Problems): void {
  const before = problems.length;
  if (q.of !== undefined) oneOf(q.of, kinds, "question.of", problems);
  const terms = rowsOf(
    g.terms,
    "givens.terms",
    4,
    [
      ["factor", 2, largestNumber],
      ["count", 1, 100],
    ],
    problems,
    1,
  ).map(([factor, count]) => ({ factor, count }));
  if (problems.length > before) return;
  if (divisorCount(terms, q.of as DivisorCountQuestion["of"]) > largestNumber)
    problems.push(`question.ask: the answer is above ${largestNumber}; give a smaller product`);
}

/** solveDivisorCount answers divisor-count. */
export const solveDivisorCount = ({ of }: DivisorCountQuestion, g: DivisorCountGivens): Proof =>
  solved({ number: divisorCount(g.terms!, of) }, []);
