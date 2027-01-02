// A question whose facts may leave several numbers: the one that fits, or the most or the least of
// them where the question asks for it.

import { type Proof, several, solved, unsolved } from "./proof.ts";

/** Which of the numbers that fit is asked. */
export const ends = ["most", "least"] as const;
export type End = (typeof ends)[number];

/**
 * settle answers with the one number found, or with the largest or the smallest of them as which
 * says; with none of them why.none, and with several and no which why.many and the ten smallest.
 */
export function settle(
  found: Iterable<number>,
  which: End | undefined,
  why: { none: string; many: string },
  reads: string[] = [],
): Proof {
  const sorted = [...new Set(found)].sort((a, b) => a - b);
  if (sorted.length === 0) return unsolved(why.none, reads);
  if (sorted.length === 1 || which === "least") return solved({ number: sorted[0]! }, reads);
  if (which === "most") return solved({ number: sorted.at(-1)! }, reads);
  return several(sorted, why.many, reads);
}
