// The rules by which a row of numbers goes on, each read from the numbers a picture shows: a steady
// step, a step that itself grows, each number so many times the one before, and two such rows that
// take turns. The solver of patterns runs a row on by them.

/** Known are the shown values of a row, each with its place from 0, in order. */
export type Known = readonly (readonly [number, string | number])[];

/** Step gives the number at a place from 0; undefined where the rule puts none. */
export type Step = (i: number) => number | undefined;

/** partOf is the part of p values that repeats through the shown ones, by place, if they show one. */
export function partOf(known: Known, p: number): Map<number, string | number> | undefined {
  const part = new Map<number, string | number>();
  const fits = known.every(([i, v]) => {
    const was = part.get(i % p);
    if (was === undefined) part.set(i % p, v);
    return was === undefined || was === v;
  });
  return fits && known.length - part.size >= Math.max(1, p - 1) ? part : undefined;
}

/**
 * steady gives a row of numbers as its steady step puts them, a function of the place from 0, from
 * three shown; undefined when they show none.
 */
export function steady(known: Known): ((i: number) => number) | undefined {
  if (known.length < 3) return undefined;
  const [a, first] = known[0]! as readonly [number, number];
  const [b, second] = known[1]! as readonly [number, number];
  const d = (second - first) / (b - a);
  const at = (i: number) => first + (i - a) * d;
  return Number.isInteger(d) && d !== 0 && known.every(([i, v]) => at(i) === v) ? at : undefined;
}

/** summed tells whether each number is the sum of the two before it, or each the sum of the two after it. */
const summed = (row: readonly number[]) =>
  [row, [...row].reverse()].some((r) => r.every((v, k) => k < 2 || v === r[k - 1]! + r[k - 2]!));

/** fourOn tells whether at least four numbers are shown, side by side. */
const fourOn = (known: Known) =>
  known.length >= 4 && known.every(([i], k) => i === known[0]![0] + k);

/**
 * bending gives a row of numbers as a step that itself grows by one same whole number puts them,
 * from four shown side by side; undefined when they show none. It goes on past the shown ones, the
 * way they went, up or down: where the step would turn them back, the row tells nothing. Shown
 * numbers that turn back themselves, or that go on by their sums as well, tell nothing either.
 */
function bending(known: Known): Step | undefined {
  if (!fourOn(known)) return undefined;
  const start = known[0]![0];
  const shown = known.map(([, v]) => v as number);
  const first = shown[1]! - shown[0]!;
  const more = shown[2]! - shown[1]! - first;
  const at = (k: number) => shown[0]! + k * first + (more * k * (k - 1)) / 2;
  if (more === 0 || !shown.every((v, k) => at(k) === v) || summed(shown)) return undefined;
  const last = shown.length - 1;
  const step = (k: number) => Math.sign(at(k) - at(k - 1));
  const way = step(last) || step(last - 1);
  if (shown.some((_, k) => k > 0 && step(k) === -way)) return undefined;
  return (i) => {
    const k = i - start;
    return k > last && step(k) !== -way ? at(k) : undefined;
  };
}

/** The least and the most times the number before that a row multiplies by. */
export const timesLeast = 2;
export const timesMost = 10;

/**
 * multiplied gives a row of numbers, each `times` the one before, from one shown or more; undefined
 * when a shown one does not fit. A place before the first shown one whose number would be no whole
 * one has none.
 */
export function multiplied(known: Known, times: number): Step | undefined {
  const [a, first] = known[0]! as readonly [number, number];
  const at = (i: number) => first * times ** (i - a);
  if (first === 0 || !known.every(([i, v]) => at(i) === v)) return undefined;
  return (i) => {
    // A division by the whole power is exact where it comes out whole; a negative power is not.
    const v = i < a ? first / times ** (a - i) : at(i);
    return Number.isInteger(v) || v === Number.POSITIVE_INFINITY ? v : undefined;
  };
}

/** multiplying finds how many times the one before each number is, from four shown side by side. */
function multiplying(known: Known): Step | undefined {
  if (!fourOn(known)) return undefined;
  const times = (known[1]![1] as number) / (known[0]![1] as number);
  if (!Number.isInteger(times) || times < timesLeast || times > timesMost) return undefined;
  return multiplied(known, times);
}

/**
 * stepOf gives a row of numbers by the one rule the shown ones tell: a steady step from three, or,
 * from four side by side, a growing step or each so many times the one before; or by `times`, where
 * the statement tells it. No four numbers fit two of these.
 */
export function stepOf(known: Known, times?: number): Step | undefined {
  if (times !== undefined) return multiplied(known, times);
  return steady(known) ?? bending(known) ?? multiplying(known);
}

/** halvesOf parts a row in two that take turns, the odd places and the even ones, each counted from 0. */
export const halvesOf = (known: Known): [Known, Known] => {
  const half = (r: number): Known =>
    known.filter(([i]) => i % 2 === r).map(([i, v]) => [(i - r) / 2, v] as const);
  return [half(0), half(1)];
};

/** turning gives two rows of numbers that take turns, each by its own rule; undefined when one tells none. */
export function turning(known: Known): Step | undefined {
  const [odd, even] = halvesOf(known).map((half) => stepOf(half));
  if (!odd || !even) return undefined;
  return (i) => (i % 2 === 0 ? odd(i / 2) : even((i - 1) / 2));
}
