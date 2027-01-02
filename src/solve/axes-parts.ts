// What the questions of axes share: an answer a question may have, the lines of a graph as exact
// fractions, and the points a question names.

import { type AxesScene, isGraph, type Place } from "../kinds/axes-parts.ts";
import {
  add,
  div,
  isZero,
  less,
  mul,
  ofDecimal,
  type Rat,
  rat,
  same,
  sayRat,
  sign,
  sub,
  toNumber,
  zero,
} from "../kinds/exact.ts";
import { pointIn } from "../numbers.ts";
import { largestNumber, type Obj, type Problems } from "../read.ts";
import type { Offered, Value } from "./proof.ts";

/** Found is what a question came to: its one answer, or why it has none; and what it read. */
export type Found = { answer: Value; reads: string[] } | { none: string; reads: string[] };

/** Asked is a question as its worker gets it: each problem it finds goes to problems. */
export type Asked = {
  ask: string;
  q: Obj;
  givens: Obj;
  scene: AxesScene | undefined;
  problems: Problems;
};

export const half = rat(1, 2);
export const least = (a: Rat, b: Rat): Rat => (less(b, a) ? b : a);
export const most = (a: Rat, b: Rat): Rat => (less(a, b) ? b : a);
export const size = (a: Rat): Rat => (sign(a) < 0 ? sub(zero, a) : a);

/** isHalf tells a whole number or a half, the only numbers axes answers and reads. */
const isHalf = (a: Rat) => a.d === 1n || a.d === 2n;

/** numberOf is an answer that is a number, refused unless it is whole or a half. */
export function numberOf(a: Rat, reads: string[], problems: Problems): Found | undefined {
  if (isHalf(a)) return { answer: { number: toNumber(a) }, reads };
  problems.push(
    `question: the answer would be ${sayRat(a)}; axes answers whole numbers and halves alone`,
  );
  return undefined;
}

/** placeOf is an answer that is a point, "(−2, 3)", refused unless both its numbers are whole or halves. */
export function placeOf(
  [x, y]: readonly [Rat, Rat],
  reads: string[],
  problems: Problems,
): Found | undefined {
  if (isHalf(x) && isHalf(y))
    return { answer: { text: pointIn([toNumber(x), toNumber(y)], "en") }, reads };
  problems.push(
    `question: the answer would be (${sayRat(x)}, ${sayRat(y)}); axes answers whole numbers and halves alone`,
  );
  return undefined;
}

/** checkPlaces refuses an option that names a point otherwise than an answer does, and so never matches. */
export function checkPlaces(offered: Offered | undefined, problems: Problems): void {
  (offered?.options ?? []).forEach((o, i) => {
    const number = "\\s*([-−]?\\d+(?:[.,]\\d+)?)\\s*";
    const read = "text" in o ? new RegExp(`^\\(${number}[,;]${number}\\)$`).exec(o.text) : null;
    if (!read || !("text" in o)) return;
    const at = [read[1]!, read[2]!].map((v) => Number(v.replace("−", "-").replace(",", ".")));
    const words = pointIn(at as Place, "en");
    if (words !== o.text) problems.push(`options[${i}].text: a point is written ${words}`);
  });
}

/** halfOf reads a number that is whole or a half. */
export function halfOf(
  value: unknown,
  path: string,
  problems: Problems,
  from: number,
  to = largestNumber,
): Rat | undefined {
  if (typeof value !== "number" || !Number.isInteger(2 * value)) {
    problems.push(`${path}: must be a whole number or a half`);
    return undefined;
  }
  if (value < from || value > to) {
    problems.push(`${path}: must be from ${from} to ${to}`);
    return undefined;
  }
  return ofDecimal(value);
}

// --- points ---------------------------------------------------------------------

/** A point as a question names it: each number a fraction, or the letter of an unknown. */
export type Spot = [Rat | string, Rat | string];

/**
 * spotOf reads a point: the letter of a point of the scene, or [across, up], where a letter of
 * unknowns may stand for a number. What the scene shows there is read.
 */
export function spotOf(
  value: unknown,
  path: string,
  { scene, problems }: Asked,
  reads: Set<string>,
  unknowns: readonly string[] = [],
): Spot | undefined {
  if (typeof value === "string") {
    const at = scene?.points?.findIndex((p) => p.label === value) ?? -1;
    if (at < 0) {
      problems.push(`${path}: no point of the scene is labelled ${value}`);
      return undefined;
    }
    reads.add(`points[${at}]`);
    return scene!.points![at]!.at.map(ofDecimal) as [Rat, Rat];
  }
  if (!Array.isArray(value) || value.length !== 2) {
    problems.push(`${path}: must be the letter of a point of the scene, or [across, up]`);
    return undefined;
  }
  const spot = value.map((v: unknown, i) =>
    typeof v === "string" && unknowns.includes(v)
      ? v
      : halfOf(v, `${path}[${i}]`, problems, -largestNumber),
  );
  if (spot.includes(undefined)) return undefined;
  scene?.points?.forEach((p, i) => {
    if (p.at[0] === value[0] && p.at[1] === value[1]) reads.add(`points[${i}]`);
  });
  return spot as Spot;
}

/** knownOf reads a point whose two numbers are known. */
export function knownOf(
  value: unknown,
  path: string,
  asked: Asked,
  reads: Set<string>,
): [Rat, Rat] | undefined {
  return spotOf(value, path, asked, reads) as [Rat, Rat] | undefined;
}

/** onPaper refuses a graph to a question of points. */
export function onPaper({ ask, scene, problems }: Asked): boolean {
  if (!scene || !isGraph(scene)) return true;
  problems.push(
    `scene: ${ask} reads a paper of points, and this is a graph, with titles on its lines`,
  );
  return false;
}

// --- lines of a graph -------------------------------------------------------------

/** A bend of a line: its time and its height. */
export type Bend = { t: Rat; h: Rat };

export const bendsOf = (scene: AxesScene, i: number): Bend[] =>
  scene.lines![i]!.points.map(([t, h]) => ({ t: ofDecimal(t), h: ofDecimal(h) }));

/** Piece is a line between two bends: how long it lasts and how much it rises, below 0 where it falls. */
export type Piece = { from: Bend; to: Bend; long: Rat; rise: Rat };

export const piecesOf = (bends: readonly Bend[]): Piece[] =>
  bends.slice(1).map((to, i) => {
    const from = bends[i]!;
    return { from, to, long: sub(to.t, from.t), rise: sub(to.h, from.h) };
  });

/** heightAt is how high a line is at a time; before its first bend and after its last it stays there. */
export function heightAt(bends: readonly Bend[], t: Rat): Rat {
  if (!less(bends[0]!.t, t)) return bends[0]!.h;
  const p = piecesOf(bends).find((q) => !less(q.to.t, t));
  if (!p) return bends.at(-1)!.h;
  return add(p.from.h, div(mul(p.rise, sub(t, p.from.t)), p.long));
}

/** timesOf are the times of the bends of lines within a stretch of time, its ends with them, in order. */
export function timesOf(lines: readonly (readonly Bend[])[], from: Rat, to: Rat): Rat[] {
  const all = [from, to, ...lines.flat().map((b) => b.t)].filter(
    (t) => !less(t, from) && !less(to, t),
  );
  const sorted = all.sort((a, b) => sign(sub(a, b)));
  return sorted.filter((t, i) => i === 0 || !same(t, sorted[i - 1]!));
}

/** graphOf refuses a question of a graph whose line up shows something else, or hides a height. */
export function graphOf(
  { ask, scene, problems }: Asked,
  what: "from home" | "apart" | "each",
  lines: number,
  asks = false,
): boolean {
  const { up } = scene!;
  const shows = {
    "from home": "a distance from home",
    apart: "how far apart two are",
    each: "a speed",
  };
  if (!up.title?.includes(what)) {
    problems.push(`up.title: ${ask} reads a graph whose line up shows ${shows[what]}`);
    return false;
  }
  const have = scene!.lines?.length ?? 0;
  if (lines > 0 && have !== lines)
    problems.push(
      `lines: ${ask} reads ${lines === 1 ? "one line" : `${lines} lines`}, and the scene has ${have}`,
    );
  if (have === 0 && lines === 0)
    problems.push(`lines: ${ask} reads a line, and the scene has none`);
  if (!asks && scene!.ask !== undefined)
    problems.push(`ask: ${ask} reads every height, and one of them is a "?"`);
  return !(have === 0 || (lines > 0 && have !== lines) || (!asks && scene!.ask !== undefined));
}

/** rootOf is the square root of a fraction, if it is one. */
function rootOf(a: Rat): Rat | undefined {
  const whole = (v: bigint): bigint | undefined => {
    let low = 0n;
    let high = v + 1n;
    while (high - low > 1n) {
      const mid = (low + high) / 2n;
      if (mid * mid > v) high = mid;
      else low = mid;
    }
    return low * low === v ? low : undefined;
  };
  const [p, q] = [whole(a.n), whole(a.d)];
  return p === undefined || q === undefined ? undefined : rat(p, q);
}

/**
 * firstRoot is the first t over 0 and up to long where a·t² + b·t + c is 0: none where there is
 * none, and "irrational" where it is no fraction.
 */
export function firstRoot(a: Rat, b: Rat, c: Rat, long: Rat): Rat | "irrational" | undefined {
  const within = (t: Rat) => sign(t) > 0 && !less(long, t);
  if (isZero(a)) {
    const t = isZero(b) ? zero : div(sub(zero, c), b);
    return within(t) ? t : undefined;
  }
  const square = sub(mul(b, b), mul(rat(4), mul(a, c)));
  if (sign(square) < 0) return undefined;
  const root = rootOf(square);
  const twice = mul(rat(2), a);
  if (root) {
    const both = [sub(sub(zero, b), root), sub(root, b)].map((v) => div(v, twice)).filter(within);
    return both.length === 0 ? undefined : both.reduce(least);
  }
  const at = (t: Rat) => sign(add(mul(add(mul(a, t), b), t), c));
  const turn = div(sub(zero, b), twice);
  const crosses =
    at(long) !== sign(c) || (within(turn) && less(turn, long) && at(turn) !== sign(c));
  return crosses ? "irrational" : undefined;
}
