// The question row-from-sum of the solver of patterns: which rows of whole numbers with one step
// make a told sum.

import { int, largestNumber, list, type Obj, oneOf, type Problems } from "../read.ts";
import { type Proof, solved } from "./proof.ts";
import { type End, ends, settle } from "./settle.ts";

/** The givens of `row-from-sum` of PatternQuestion, which says what each is. */
export type RowFromSumGivens = {
  sum?: number;
  step?: number;
  least?: number;
  first?: number;
  parity?: "odd" | "even";
  count?: [number, number];
};

/**
 * `row-from-sum`: whole numbers in a row, two or more, each givens.step more than the one before,
 * that make givens.sum together. Every such row is tried. It reads no scene, and refuses one. `want`
 * is
 *
 * - "count", how many numbers the row has, "first", its first and smallest, or "last", its last, a
 *   number: where rows differ in it, `which` says "most" or "least", and without it nothing is
 *   proved, the ten smallest its candidates;
 * - "ways", how many such rows there are, a number, which may be 0;
 * - "can", whether there is one at all, a truth.
 *
 * Givens: `sum`, -10 000 to 10 000; `step`, 1 to 100, 1 when it is left out; `least`, the smallest
 * that the first number may be, -10 000 to 10 000, 1 when it is left out, so that 0 and the numbers
 * below it stand in a row only where least lets them; `first`, the first number where it is told,
 * -10 000 to 10 000, refused beside least and parity and with want "first"; `parity` of the first
 * number, "odd" or "even"; `count`, [fewest, most], how many numbers the row may have, 2 to 20 001,
 * any number of them when it is left out, one number told by naming it twice, which want "count"
 * refuses. which is refused with "ways" and "can".
 *
 * 90 is made in 5 ways, by 12 numbers at most, 2 to 13; 85 by odd numbers, step 2, from 13 on; from
 * -9 on, step 1, 21 ends at 11; 128 by no row. No answer to "count", "first" and "last" where no row
 * makes the sum.
 */
export type RowFromSumQuestion = {
  ask: "row-from-sum";
  want: "count" | "first" | "last" | "ways" | "can";
  which?: End;
};

const wants = ["count", "first", "last", "ways", "can"] as const;
const stepMost = 100;
/** The longest row: from -10 000 up by 1 to 10 000, which makes 0; no longer one makes a sum this small. */
const countMost = 2 * largestNumber + 1;
/** Every given of row-from-sum. */
export const rowFromSumTakes: readonly string[] = [
  "sum",
  "step",
  "least",
  "first",
  "parity",
  "count",
];

/** checkRowFromSum checks the members and the givens of row-from-sum, and refuses a scene. */
export function checkRowFromSum(q: Obj, g: Obj, drawn: boolean, problems: Problems): void {
  if (drawn) problems.push("scene: row-from-sum reads no scene; the statement tells the sum");
  const want = oneOf(q.want, wants, "question.want", problems);
  if (q.which !== undefined) {
    oneOf(q.which, ends, "question.which", problems);
    if (want === "ways" || want === "can")
      problems.push(`question.which: "${want}" is about every row; leave which out`);
  }
  int(g.sum, "givens.sum", problems, -largestNumber, largestNumber);
  if (g.step !== undefined) int(g.step, "givens.step", problems, 1, stepMost);
  for (const m of ["least", "first"] as const)
    if (g[m] !== undefined) int(g[m], `givens.${m}`, problems, -largestNumber, largestNumber);
  if (g.parity !== undefined) oneOf(g.parity, ["odd", "even"], "givens.parity", problems);
  if (g.first !== undefined) {
    for (const m of ["least", "parity"] as const)
      if (g[m] !== undefined) problems.push(`givens.${m}: givens.first tells the first number`);
    if (want === "first") problems.push("givens.first: tells what the question asks");
  }
  if (g.count === undefined) return;
  const before = problems.length;
  const count = list(g.count, "givens.count", problems, 2, 2).map((v, i) =>
    int(v, `givens.count[${i}]`, problems, 2, countMost),
  );
  if (problems.length > before) return;
  const [fewest, most] = count as [number, number];
  if (fewest > most) problems.push("givens.count: must be [fewest, most]");
  if (fewest === most && want === "count")
    problems.push("givens.count: tells what the question asks");
}

/** solveRowFromSum tries every count: the sum is count times the first number and the steps to the rest. */
export function solveRowFromSum({ want, which }: RowFromSumQuestion, g: RowFromSumGivens): Proof {
  const sum = g.sum!;
  const step = g.step ?? 1;
  const least = g.least ?? 1;
  const [fewest, most] = g.count ?? [2, countMost];
  const rows: { count: number; first: number; last: number }[] = [];
  for (let n = fewest; n <= most; n++) {
    const first = (sum - (step * n * (n - 1)) / 2) / n;
    if (!Number.isInteger(first)) continue;
    if (g.first === undefined ? first < least : first !== g.first) continue;
    if (g.parity !== undefined && (first % 2 === 0) !== (g.parity === "even")) continue;
    // A number below none comes out of the division as -0 too, which is no other number than 0.
    rows.push({ count: n, first: first + 0, last: first + step * (n - 1) });
  }
  if (want === "can") return solved({ truth: rows.length > 0 }, []);
  if (want === "ways") return solved({ number: rows.length }, []);
  return settle(
    rows.map((r) => r[want]),
    which,
    { none: `no such row makes ${sum}`, many: `rows that make ${sum} differ in the ${want}` },
  );
}
