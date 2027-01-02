// The question from-mean of the solver of decimals: whole numbers whose mean is told, exact or
// rounded, and what may be their sum, their count or one of them.

import type { GridScene } from "../kinds/grid.ts";
import { int, isObj, largestNumber, type Obj, oneOf, only, type Problems } from "../read.ts";
import { decimalForm, decimalIn, placesMost } from "./decimals-read.ts";
import { checkAsks, checkBare, checkNumbers, heldIn, numbersRead } from "./grid-cells.ts";
import { type Proof, solved } from "./proof.ts";
import { sceneless } from "./question.ts";
import { settle } from "./settle.ts";

/** What happens to the numbers next, and their mean after it: see FromMeanQuestion. */
export type ThenMean = { add: number | "?"; mean: string; rounded?: boolean };

/** The givens of `from-mean` of DecimalsQuestion, which says what each is. */
export type FromMeanGivens = {
  mean?: string;
  rounded?: boolean;
  count?: number;
  from?: number;
  to?: number;
  sum?: number;
  "goes-into"?: number;
  most?: number;
  then?: ThenMean;
};

/**
 * `from-mean`: whole numbers, 0 or more each, with a told mean; a number. `want` is
 *
 * - "sum", what they make together, or "count", how many they are;
 * - "hidden", the number at the one "?" of a grid of 1 to 3 rows that shows all the others, each in a
 *   cell of its own, a cell left out with null where there is none;
 * - "added", the number that is added, where givens.then has "?" for it.
 *
 * Every count and every sum is tried. Where several numbers fit, `which` says "least", "most" or
 * "how-many", how many of them fit; left out, one alone is proved. Every want but hidden refuses a
 * scene.
 *
 * Givens:
 *
 * - `mean`, a text, "3.43", from 0, with at most four digits after the point, and `rounded`, true
 *   where it is rounded to the digits it is written with, a half up; exact when left out;
 * - `count`, how many numbers, 1 to 1000, or `from` and `to`, between which their count lies; left
 *   out, 1 to 1000 are tried, only where sum is told or for want "count" with which "least"; hidden
 *   counts the cells and takes none of them;
 * - `sum`, 0 to 10 000, where it is told, refused with "sum" and "hidden"; `goes-into`, 2 to 100, a
 *   number that the sum can be shared by; `most`, the most that each number may be, 0 to 10 000, any
 *   number when left out;
 * - `then`, {"add": 7, "mean": "4.4", "rounded": true}: one more number, `add`, 0 to 10 000, makes the
 *   mean so; below zero, -10 takes a 10 away, which must be one of them; "?" is a number not told.
 *
 * 9, 6, 8, 10, 7 and "?" with the rounded mean 8 and most 10: at least 5 is hidden. 20 numbers with
 * the rounded mean 3.4 have 2 sums, and a rounded mean 3.43 needs 7 numbers at least. Not proved
 * where several fit and which is left out, the ten smallest its candidates; no answer where none
 * does, but for "how-many", which is 0 then.
 */
export type FromMeanQuestion = {
  ask: "from-mean";
  want: "sum" | "count" | "hidden" | "added";
  which?: "least" | "most" | "how-many";
};

const countMost = 1000;
const rowsMost = 3;
const sharedMost = 100;

/** Every given of from-mean. */
export const fromMeanTakes: readonly string[] = [
  "mean",
  "rounded",
  "count",
  "from",
  "to",
  "sum",
  "goes-into",
  "most",
  "then",
];

function checkMean(g: Obj, path: string, problems: Problems): void {
  const mean = decimalIn(g.mean);
  if (!mean || mean.n < 0n) problems.push(`${path}.mean: must be ${decimalForm}, not below 0`);
  if (g.rounded !== undefined && typeof g.rounded !== "boolean")
    problems.push(`${path}.rounded: must be true or false`);
}

function checkThen(then: unknown, want: string, most: unknown, problems: Problems): void {
  if (want === "added" && !(isObj(then) && then.add === "?"))
    problems.push('givens.then.add: must be "?", the number that "added" asks');
  if (then === undefined) return;
  if (!isObj(then)) {
    problems.push(
      'givens.then: must be a number added and the mean after it, as {"add": 7, "mean": "4.4"}',
    );
    return;
  }
  only(then, ["add", "mean", "rounded"], "givens.then", problems, "a number added");
  checkMean(then, "givens.then", problems);
  if (then.add === "?") return;
  const add = int(then.add, "givens.then.add", problems, -largestNumber, largestNumber);
  if (typeof most === "number" && Math.abs(add) > most)
    problems.push(`givens.then.add: each number is at most ${most}, as givens.most tells`);
}

/** checkHidden reads the grid of want "hidden", and what of the givens its cells tell already. */
function checkHidden(g: Obj, scene: GridScene, problems: Problems): void {
  const ask = 'from-mean "hidden"';
  for (const m of ["count", "from", "to", "sum"])
    if (g[m] !== undefined)
      problems.push(`givens.${m}: the cells of the grid tell it; leave it out`);
  if (scene.cells.length > rowsMost) problems.push(`cells: ${ask} reads 1 to ${rowsMost} rows`);
  checkNumbers(ask, scene, problems, true);
  checkAsks(ask, scene, [1, 1], problems);
  checkBare(
    ask,
    scene,
    ["walls", "doors", "path", "rowLabels", "colLabels", "rightLabels", "bottomLabels"],
    problems,
  );
  heldIn(scene).forEach((row, r) => {
    row.forEach((held, c) => {
      if (held === "empty")
        problems.push(`cells[${r}][${c}]: is empty; show its number, or null where there is none`);
      if (typeof held === "number" && typeof g.most === "number" && held > g.most)
        problems.push(`cells[${r}][${c}]: shows ${held}, more than givens.most, ${g.most}`);
    });
  });
}

/** checkFromMean checks the members, the givens and the scene of from-mean. */
export function checkFromMean(
  q: Obj,
  g: Obj,
  scene: GridScene | undefined,
  problems: Problems,
): void {
  const want = oneOf(q.want, ["sum", "count", "hidden", "added"], "question.want", problems);
  if (q.which !== undefined)
    oneOf(q.which, ["least", "most", "how-many"], "question.which", problems);
  checkMean(g, "givens", problems);
  if (g["goes-into"] !== undefined)
    int(g["goes-into"], "givens.goes-into", problems, 2, sharedMost);
  if (g.most !== undefined) int(g.most, "givens.most", problems, 0, largestNumber);
  checkThen(g.then, want, g.most, problems);
  if (want === "hidden") {
    if (scene) checkHidden(g, scene, problems);
    else sceneless('from-mean "hidden"', 'a scene of grid, the numbers and a "?"', problems);
    return;
  }
  if (scene) problems.push(`scene: from-mean "${want}" reads no scene; the statement tells it all`);
  for (const m of ["sum", "count"] as const)
    if (g[m] !== undefined && want === m)
      problems.push(`givens.${m}: tells what the question asks`);
  if (g.sum !== undefined) int(g.sum, "givens.sum", problems, 0, largestNumber);
  if (g.count !== undefined) {
    int(g.count, "givens.count", problems, 1, countMost);
    if (g.from !== undefined || g.to !== undefined)
      problems.push("givens: from-mean takes count, or from and to, one of the two");
    return;
  }
  if (g.from !== undefined || g.to !== undefined) {
    const before = problems.length;
    const from = int(g.from, "givens.from", problems, 1, countMost);
    const to = int(g.to, "givens.to", problems, 1, countMost);
    if (problems.length === before && to < from)
      problems.push(`givens.to: ${to} is below givens.from, ${from}`);
  } else if (g.sum === undefined && !(want === "count" && q.which === "least"))
    problems.push(
      'givens.count: tell how many numbers there are, or from and to; only a told sum, or the least "count", does without',
    );
}

/** sumsOf are the least and the most whole sum that so many numbers of a told mean make. */
function sumsOf(written: string, rounded: boolean | undefined, count: number): [number, number] {
  const unit = 10 ** placesMost;
  const mean = Math.round(Number(written) * unit);
  if (!rounded) {
    const sum = mean * count;
    return [Math.ceil(sum / unit), Math.floor(sum / unit)];
  }
  // A half of the last digit written lies on either side, the lower end counted and the upper not.
  const half = 10 ** (placesMost - (written.split(".")[1]?.length ?? 0)) / 2;
  const low = Math.ceil(((mean - half) * count) / unit);
  return [Math.max(0, low), Math.ceil(((mean + half) * count) / unit) - 1];
}

/** solveFromMean tries every count and every sum that the mean lets be. */
export function solveFromMean(
  scene: GridScene | undefined,
  { want, which }: FromMeanQuestion,
  g: FromMeanGivens,
): Proof {
  const hidden = want === "hidden";
  const reads = hidden ? numbersRead(scene!) : [];
  const held = hidden ? heldIn(scene!).flat() : [];
  const cells = held.filter((h) => h !== null).length;
  const shown = held.reduce<number>((all, h) => all + (typeof h === "number" ? h : 0), 0);
  const fewest = hidden ? cells : (g.count ?? g.from ?? 1);
  const largest = hidden ? cells : (g.count ?? g.to ?? countMost);
  const most = g.most ?? Number.POSITIVE_INFINITY;
  const { then } = g;
  const found = new Set<number>();
  for (let n = fewest; n <= largest; n++) {
    const [low, high] = sumsOf(g.mean!, g.rounded, n);
    let below = Number.POSITIVE_INFINITY;
    for (let sum = low; sum <= Math.min(high, n * most); sum++) {
      if (g.sum !== undefined && sum !== g.sum) continue;
      if (g["goes-into"] !== undefined && sum % g["goes-into"] !== 0) continue;
      if (hidden && (sum < shown || sum - shown > most)) continue;
      const value = { sum, count: n, hidden: sum - shown, added: undefined }[want];
      if (!then) {
        found.add(value!);
        continue;
      }
      const taken = then.add !== "?" && then.add < 0;
      // What is taken away is one of the numbers: a cell that shows it, or the hidden one.
      if (hidden && taken && value !== -then.add && !held.includes(-then.add)) continue;
      const count = taken ? n - 1 : n + 1;
      if (count === 0) continue;
      const [from, to] = sumsOf(then.mean, then.rounded, count);
      if (then.add !== "?") {
        const left = sum + then.add;
        if (left >= Math.max(0, from) && left <= Math.min(to, count * most)) found.add(value!);
        continue;
      }
      const [first, last] = [Math.max(0, from - sum), Math.min(most, to - sum)];
      if (value !== undefined && first <= last) found.add(value);
      // The next sum lets the added number be as much smaller: only what is new below is put in.
      if (value === undefined)
        for (let add = Math.min(last, below - 1); add >= first; add--) found.add(add);
      below = Math.min(below, first);
    }
  }
  if (which === "how-many") return solved({ number: found.size }, reads);
  return settle(
    found,
    which,
    { none: "no whole numbers have such a mean", many: `several fit the mean as the ${want}` },
    reads,
  );
}
