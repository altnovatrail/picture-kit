// The question missing-from-row of the solver of patterns: a row from 1 on was added up, and some of
// it was left out or counted twice.

import { ofDecimal, type Rat, rat } from "../kinds/exact.ts";
import { int, largestNumber, type Obj, oneOf, type Problems } from "../read.ts";
import { type Proof, solved } from "./proof.ts";
import { settle } from "./settle.ts";

/** The givens of `missing-from-row` of PatternQuestion, which says what each is. */
export type MissingFromRowGivens = {
  sum?: number;
  mean?: string;
  change?: "out" | "twice";
  many?: number;
  leaf?: boolean;
  step?: number;
};

/**
 * `missing-from-row`: the numbers 1, 2, 3 … up to a last one that is not told were to be added, one
 * of them or several side by side were left out, or one was counted twice. Every last number is tried
 * that the sum allows. It reads no scene, and refuses one. `want` is
 *
 * - "changed", the number that was left out or counted twice, the smallest of them where several
 *   were left out;
 * - "together", the sum of those that were left out, or the number counted twice;
 * - "last", the last number of the row;
 * - "can", whether there is such a row at all, a truth.
 *
 * Givens: one of `sum`, what came out, 1 to 10 000, and `mean`, what came out shared equally, a text
 * with a point and at most four digits after it, "13.6", up to 10 000, exact: with change "out"
 * shared by how many numbers were left, with "twice" by how many cards the row has, each once;
 * `change`, "out" or "twice"; `many`, how many numbers side by side were left out, 1 to 10, 1 when it
 * is left out; `leaf`, true where a leaf of a book was, an odd number and the next, the last number
 * of the row even; `step`, 1 to 10, 1 when it is left out: 1, 3, 5 … with step 2. many goes with
 * "out", leaf too, with no many and no step. At least one number of the row is left.
 *
 * Sum 796, two left out: 32 and 33, 65 together, of a row to 41. Mean 13.68, one counted twice: 17, of
 * a row to 25. Not proved where the rows that fit differ in what is asked, the ten smallest its
 * candidates; no answer where none fits, but for "can".
 */
export type MissingFromRowQuestion = {
  ask: "missing-from-row";
  want: "changed" | "together" | "last" | "can";
};

const wants = ["changed", "together", "last", "can"] as const;
const manyMost = 10;
const stepMost = 10;

/** Every given of missing-from-row. */
export const missingFromRowTakes: readonly string[] = [
  "sum",
  "mean",
  "change",
  "many",
  "leaf",
  "step",
];

/** meanIn reads a mean above 0 as a text writes it, "13.6", exactly. */
function meanIn(written: unknown): Rat | undefined {
  if (typeof written !== "string" || !/^(?:0|[1-9]\d{0,4})(?:\.\d{1,4})?$/.test(written))
    return undefined;
  const value = Number(written);
  return value > 0 && value <= largestNumber ? ofDecimal(value) : undefined;
}

/** checkMissingFromRow checks the member and the givens of missing-from-row, and refuses a scene. */
export function checkMissingFromRow(q: Obj, g: Obj, drawn: boolean, problems: Problems): void {
  if (drawn) problems.push("scene: missing-from-row reads no scene; the statement tells the row");
  oneOf(q.want, wants, "question.want", problems);
  if ((g.sum === undefined) === (g.mean === undefined))
    problems.push("givens: missing-from-row takes either sum or mean, one of the two");
  if (g.sum !== undefined) int(g.sum, "givens.sum", problems, 1, largestNumber);
  if (g.mean !== undefined && !meanIn(g.mean))
    problems.push(
      `givens.mean: must be a text of a number above 0, up to ${largestNumber}, with at most four digits after the point, as "13.6"`,
    );
  const change = oneOf(g.change, ["out", "twice"], "givens.change", problems);
  if (g.step !== undefined) int(g.step, "givens.step", problems, 1, stepMost);
  if (g.many !== undefined) {
    int(g.many, "givens.many", problems, 1, manyMost);
    if (change === "twice")
      problems.push("givens.many: one number alone is counted twice; leave many out");
  }
  if (g.leaf === undefined) return;
  if (g.leaf !== true) problems.push("givens.leaf: must be true, or left out");
  if (change === "twice") problems.push('givens.leaf: a leaf is left out; change must be "out"');
  for (const m of ["many", "step"])
    if (g[m] !== undefined)
      problems.push(`givens.${m}: a leaf is two numbers side by side, one apart; leave it out`);
}

/** solveMissingFromRow tries every length of the row, and works out which numbers of it were changed. */
export function solveMissingFromRow(
  { want }: MissingFromRowQuestion,
  g: MissingFromRowGivens,
): Proof {
  const out = g.change === "out";
  const step = g.step ?? 1;
  const many = g.leaf ? 2 : (g.many ?? 1);
  const mean = g.mean === undefined ? undefined : meanIn(g.mean)!;
  const found: { changed: number; together: number; last: number }[] = [];
  const lastOf = (n: number) => 1 + step * (n - 1);
  const sumOf = (n: number) => (n * (1 + lastOf(n))) / 2;
  for (let n = out ? many + 1 : 1; ; n++) {
    const shared = out ? n - many : n;
    const sum = mean ? rat(mean.n * BigInt(shared), mean.d) : rat(g.sum!);
    // The least that can come out: the largest numbers left out, or none counted twice yet.
    if (BigInt(sumOf(shared)) * sum.d > sum.n) break;
    if (sum.d !== 1n || (g.leaf && n % 2 === 1)) continue;
    const together = out ? sumOf(n) - Number(sum.n) : Number(sum.n) - sumOf(n);
    const changed = (together - (step * many * (many - 1)) / 2) / many;
    const at = (changed - 1) / step;
    if (!Number.isInteger(at) || at < 0 || at > n - many || (g.leaf && at % 2 === 1)) continue;
    found.push({ changed, together, last: lastOf(n) });
  }
  if (want === "can") return solved({ truth: found.length > 0 }, []);
  return settle(
    found.map((f) => f[want]),
    undefined,
    { none: "no such row fits what came out", many: `rows that fit differ in "${want}"` },
  );
}
