// Whole numbers with a told sum that enumerate shares out without a list of them: how large or how
// small the largest or the smallest of them can be, with the number in the middle told or not.

import type { LineScene } from "../kinds/line.ts";
import { int, largestNumber, type Obj, type Problems } from "../read.ts";
import type { ToldGivens } from "./enumerate-asks.ts";
import {
  type AskedScene,
  added,
  cardNumber,
  cardReads,
  checkCard,
  rowAlone,
} from "./enumerate-scenes.ts";
import { type Proof, solved, unsolved } from "./proof.ts";
import { flagOf } from "./question.ts";

/** checkBounds reads the least and the most a number may be, either of them left out. */
export function checkBounds(g: Obj, least: number, problems: Problems): void {
  const before = problems.length;
  const from =
    g.from === undefined ? 1 : int(g.from, "givens.from", problems, least, largestNumber);
  if (g.to === undefined) return;
  const to = int(g.to, "givens.to", problems, least, largestNumber);
  if (problems.length === before && to < from)
    problems.push(`givens.to: ${to} is below the least a number may be, ${from}`);
}

/** checkRow reads a row of cards in order that shows the number in the middle and hides the others. */
function checkRow(ask: string, scene: LineScene, problems: Problems): void {
  if (!rowAlone(scene, ask, problems)) return;
  const things = scene.things!;
  if (things.length < 3 || things.length % 2 === 0) {
    problems.push(
      `things: ${ask} reads an odd row of 3 cards or more, the middle one with its number`,
    );
    return;
  }
  const middle = (things.length - 1) / 2;
  things.forEach((t, i) => {
    const path = `things[${i}]`;
    const written =
      typeof t !== "object" ? undefined : "card" in t ? t.card : "ask" in t ? "?" : "";
    if (i === middle) checkCard(written ?? "", [0, largestNumber], path, problems);
    else if (written !== "?")
      problems.push(`${path}: must be a card "?"; the middle card alone shows its number`);
  });
}

/** checkSpread reads what some numbers with a told sum are, and the row of cards they may stand on. */
export function checkSpread(
  ask: string,
  g: Obj,
  scene: AskedScene | undefined,
  problems: Problems,
): void {
  const midst = scene !== undefined || g.middle !== undefined;
  if (scene) {
    for (const m of ["count", "middle"])
      if (g[m] !== undefined) problems.push(`givens.${m}: the scene draws the row of cards`);
    checkRow(ask, scene as LineScene, problems);
  }
  const count = scene ? 0 : int(g.count, "givens.count", problems, midst ? 3 : 2, 12);
  int(g.sum, "givens.sum", problems, 1, largestNumber);
  flagOf(g.different, "givens.different", problems);
  checkBounds(g, 0, problems);
  if (ask === "least-smallest" && g.to === undefined)
    problems.push("givens.to: least-smallest needs it, the most a number may be");
  if (g.middle !== undefined) int(g.middle, "givens.middle", problems, 0, largestNumber);
  if (g.together === undefined) return;
  if (midst)
    problems.push(
      "givens.together: with the middle number told, one number alone is asked; leave it out",
    );
  else int(g.together, "givens.together", problems, 1, Math.max(1, count - 1));
}

/**
 * spreadOf reads some whole numbers with a told sum as a row that starts as low as it may, each
 * number the same as the one before or, when they differ, 1 more: extra is what the sum leaves over
 * that row, to be shared out so that the numbers keep their order, and room how much of it one
 * number takes at the most. Nothing comes back when no numbers fit.
 */
export function spreadOf(g: ToldGivens) {
  const [count, step] = [g.count!, g.different ? 1 : 0];
  const from = g.from ?? 1;
  const row = Array.from({ length: count }, (_, i) => from + step * i);
  const extra = g.sum! - added(row);
  const room = (g.to ?? Infinity) - row.at(-1)!;
  return extra < 0 || extra > count * room ? undefined : { row, extra, room };
}

/**
 * evenly shares the extra of a row out as evenly as can be, the larger numbers taking what is over:
 * no numbers of the sum have smaller largest ones, larger smallest ones or a larger product.
 */
export function evenly({ row, extra }: { row: number[]; extra: number }): number[] {
  const each = Math.floor(extra / row.length);
  const over = extra % row.length;
  return row.map((n, i) => n + each + (i >= row.length - over ? 1 : 0));
}

/**
 * unevenly gives the extra of a row to its largest numbers, each as much as it takes: no numbers of
 * the sum have larger largest ones or smaller smallest ones.
 */
function unevenly({ row, extra, room }: { row: number[]; extra: number; room: number }): number[] {
  let left = extra;
  return row
    .toReversed()
    .map((n) => {
      const more = Math.min(left, room);
      left -= more;
      return n + more;
    })
    .reverse();
}

/** shared is a row whose extra goes out the way that a question of its largest or smallest number needs. */
function shared(ask: string, spread: NonNullable<ReturnType<typeof spreadOf>>): number[] {
  return ask === "least-largest" || ask === "most-smallest" ? evenly(spread) : unevenly(spread);
}

/** sumsOf gives the least and the most that some numbers between two bounds add up to; every sum between is theirs too. */
function sumsOf(g: ToldGivens): [number, number] | undefined {
  const sum = added(
    Array.from({ length: g.count! }, (_, i) => (g.from ?? 1) + (g.different ? i : 0)),
  );
  const spread = spreadOf({ ...g, sum });
  return spread && [sum, sum + g.count! * spread.room];
}

/**
 * midway answers a question of the largest or the smallest number with the middle one told. An even
 * row has two in the middle, and every two that stand as far from the told number are tried. They
 * part the rest into as many before as after, each with bounds and a sum of its own; the further the
 * sum of the numbers asked about goes up, the further up their largest and smallest can go.
 */
function midway(ask: string, g: ToldGivens): number | undefined {
  const middle = g.middle!;
  const even = g.count! % 2 === 0;
  const count = Math.ceil(g.count! / 2) - 1;
  const step = g.different ? 1 : 0;
  const pick = ask.startsWith("most") ? Math.max : Math.min;
  let best: number | undefined;
  for (let off = even ? step : 0; off <= (even ? middle : 0); off++) {
    const before = { ...g, count, to: middle - off - step };
    const after = { ...g, count, from: middle + off + step };
    const rest = g.sum! - middle * (even ? 2 : 1);
    const [own, others] = ask.endsWith("largest") ? [after, before] : [before, after];
    const [sums, left] = [sumsOf(own), sumsOf(others)];
    if (!sums || !left) continue;
    const low = Math.max(sums[0], rest - left[1]);
    const high = Math.min(sums[1], rest - left[0]);
    if (low > high) continue;
    const spread = spreadOf({ ...own, sum: pick(low, high) })!;
    const numbers = shared(ask, spread);
    const end = ask.endsWith("largest") ? numbers.at(-1)! : numbers[0]!;
    best = best === undefined ? end : pick(best, end);
  }
  return best;
}

/** solveSpread answers how large or how small the largest or the smallest of some numbers can be. */
export function solveSpread(ask: string, given: ToldGivens, scene: AskedScene | undefined): Proof {
  const reads = cardReads(scene);
  const things = (scene as LineScene | undefined)?.things;
  const shown = things?.[(things.length - 1) / 2] as { card: string } | undefined;
  const g = shown ? { ...given, count: things!.length, middle: cardNumber(shown.card)! } : given;
  const none = () => {
    const to = g.to === undefined ? "up" : `to ${g.to}`;
    const midst = g.middle === undefined ? "" : ` with ${g.middle} in the middle`;
    return unsolved(
      `no ${g.count} ${g.different ? "different " : ""}whole numbers from ${g.from ?? 1} ${to}${midst} add up to ${g.sum}`,
      reads,
    );
  };
  if (g.middle !== undefined) {
    const number = midway(ask, g);
    return number === undefined ? none() : solved({ number }, reads);
  }
  const spread = spreadOf(g);
  if (!spread) return none();
  const numbers = shared(ask, spread);
  const together = g.together ?? 1;
  const ends = ask.endsWith("largest") ? numbers.slice(-together) : numbers.slice(0, together);
  return solved({ number: added(ends) }, reads);
}
