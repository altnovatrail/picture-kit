// share-jobs, a question of work: two or three people and one to four jobs that may be cut anywhere,
// each person at their own speed at each job, and the least time in which all the jobs are done.

import type { Cell, GridScene } from "../kinds/grid.ts";
import { add, cmp, div, type Q, q, zero } from "../kinds/motion-parts.ts";
import { int, isObj, list, only, type Problems, wholeOf } from "../read.ts";

const people = [2, 3] as const;
const jobs = [1, 4] as const;
const most = 1000;

const textOf = (cell: Cell): string | undefined => (typeof cell === "string" ? cell : cell?.text);

/** checkJobs reads the times of share-jobs, from the table of a grid or from the givens. */
export function checkJobs(givens: unknown, scene: GridScene | undefined, problems: Problems): void {
  if (!scene) {
    if (!isObj(givens)) {
      problems.push('givens: must hold the times of each one, as {"times": [[10, 4], [15, 5]]}');
      return;
    }
    only(givens, ["times"], "givens", problems, "the givens of share-jobs");
    const rows = list(givens.times, "givens.times", problems, ...people);
    rows.forEach((row, i) => {
      const path = `givens.times[${i}]`;
      const times = list(row, path, problems, ...jobs);
      times.forEach((t, j) => {
        int(t, `${path}[${j}]`, problems, 1, most);
      });
      if (Array.isArray(rows[0]) && times.length !== rows[0].length)
        problems.push(`${path}: must hold a time for each job, as the first row does`);
    });
    return;
  }
  if (givens !== undefined && !(isObj(givens) && Object.keys(givens).length === 0))
    problems.push("givens: the table tells the times; leave givens out");
  for (const key of ["walls", "doors", "path", "rightLabels", "bottomLabels"] as const)
    if (scene[key] !== undefined)
      problems.push(`${key}: share-jobs reads a table of times alone; leave ${key} out`);
  list(scene.cells, "cells", problems, ...people).forEach((row, r) => {
    list(row, `cells[${r}]`, problems, ...jobs).forEach((cell, c) => {
      const path = `cells[${r}][${c}]`;
      const time = wholeOf(textOf(cell as Cell) ?? "");
      if (time === undefined)
        problems.push(`${path}: must be a whole number, how long the one of its row needs alone`);
      else int(time, path, problems, 1, most);
    });
  });
}

/** timesOf are the times of a checked table, a row for each one and a column for each job. */
export const timesOf = (scene: GridScene): number[][] =>
  scene.cells.map((row) => row.map((cell) => Number(textOf(cell))));

/**
 * leastTime is the least time in which all the jobs are done. Give an hour of each person a worth,
 * the worths adding up to 1. Whoever does a job, doing it costs at least the cheapest way, its
 * time by one person at that one's worth, and in the least time people can spend at most that time
 * in worth; so the sum of the cheapest ways is never above it, and by the duality of linear
 * programs it is the least time for the best worths. That sum, least over people and added over
 * jobs, is flat between the lines on which two people are as cheap at a job, so its largest value
 * is where such lines cross: each crossing is tried, in whole numbers.
 */
export function leastTime(times: readonly (readonly number[])[]): Q {
  const count = times[0]!.length;
  const columns = Array.from({ length: count }, (_, j) => times.map((row) => BigInt(row[j]!)));
  let best = zero;
  /** tryAt tries worths that are as their numbers to one another. */
  const tryAt = (worths: readonly bigint[]) => {
    const all = worths.reduce((a, b) => a + b, 0n);
    if (worths.some((w) => w <= 0n)) return;
    const cost = columns
      .map((t) => t.map((v, i) => q(v * worths[i]!)).reduce((a, b) => (cmp(a, b) <= 0 ? a : b)))
      .reduce(add, zero);
    const time = div(cost, q(all));
    if (cmp(time, best) > 0) best = time;
  };
  if (times.length === 2) {
    for (const [a, b] of columns) tryAt([b!, a!]);
    return best;
  }
  /** Each line holds the worths at which two people, i and k, are as cheap at a job: t_i w_i = t_k w_k. */
  const lines = columns.flatMap(([a, b, c]) => [
    [a!, -b!, 0n],
    [a!, 0n, -c!],
    [0n, b!, -c!],
  ]);
  lines.forEach((u, i) => {
    for (const v of lines.slice(i + 1)) {
      const at = [0, 1, 2].map((k) => {
        const [m, n] = [(k + 1) % 3, (k + 2) % 3];
        return u[m]! * v[n]! - u[n]! * v[m]!;
      });
      tryAt(at.every((w) => w <= 0n) ? at.map((w) => -w) : at);
    }
  });
  return best;
}
