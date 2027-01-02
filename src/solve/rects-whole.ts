// The question whole-sides of the solver of rects: every width and height is a whole number, and the
// labels alone leave only some of them.

import { type Equation, equation, type Rat, rat, reduce, zero } from "../kinds/exact.ts";
import { asked, givensOf, modeOf, type Rects, type RectsScene, rectsOf } from "../kinds/rects.ts";
import type { Form, Quantity } from "../kinds/rects-parts.ts";
import { largestNumber, type Obj, oneOf, type Problems } from "../read.ts";
import { type Proof, several, solved, unsolved } from "./proof.ts";
import { refOf } from "./question.ts";

/**
 * `whole-sides`: the width of every column and the height of every row of the picture, between the
 * lines where a part or a mark begins or ends, is a whole number of the scene's unit, 1 to 10 000, and
 * with every label that decides what the labels alone leave open; a number. `tell` says what is
 * asked, "width", "height", "area" or "perimeter", `of` whose, a part by its name or index, or
 * "whole". Where several values fit, `which` says "most", "least" or "count", how many different
 * values there are; left out, one value alone is proved.
 *
 * It reads the whole picture — a frame cut into parts, a figure, parts on a floor —, every label and
 * mark, squares, twins and whole.square, and takes no givens. Refused: folds, a "?", and a scene where,
 * once the lengths shown and those that are equal are put in, more than two lengths stay unknown, or
 * two that no area ties to each other.
 *
 * A square and a part beside it that make 95 together: the width of the part is 14 at least, for 95 is
 * 5 by 19 or 1 by 95. A square pool in the corner of a square yard, 96 of the yard bare: the pool is 23,
 * 10, 5 or 2 wide, a count of 4. Not proved where several values fit and which is left out, the ten
 * smallest its candidates. "most" and "count" have no answer where a length above 10 000 fits too, as
 * where nothing shown bounds it.
 */
export type WholeSidesQuestion = {
  ask: "whole-sides";
  tell: "width" | "height" | "area" | "perimeter";
  of: string | number;
  which?: "most" | "least" | "count";
};

/**
 * The longest length tried: no label is larger, so a length that an area or a length shown bounds
 * stays below it, and one that comes above 10 000 shows that the picture does not hold it there.
 */
const triedMost = 100_000;
/** The largest coefficient with which a quadratic of lengths up to triedMost stays exact in a double. */
const exactMost = 200;

/** A length or an area by the two lengths left unknown, x and y: a whole multiple of it, by times. */
type Poly = { xx: number; xy: number; yy: number; x: number; y: number; one: number; by: number };

/** A length as the unknown ones make it: a number, so many times x and so many times y. */
type Linear = readonly [Rat, Rat, Rat];

/** unknownOf puts in the lengths shown and the equal ones, and gives what every length is by the rest. */
function unknownOf(r: Rects): { free: number; lengths: Linear[] } {
  const { model } = r;
  const names = Array.from({ length: model.m + model.n }, (_, v) => String(v));
  const told = (form: Form, value: Rat): Equation =>
    equation(
      [...form].map(([v, c]) => [String(v), c]),
      value,
    );
  const found = reduce(
    [
      ...model.equations.map((e) => told(e.form, e.c)),
      ...givensOf(r).flatMap((g) => ("length" in g.of ? [told(g.of.length, g.value)] : [])),
    ],
    names,
  );
  const free = names.filter((name) => !found.pivots.includes(name));
  const lengths = names.map((name): Linear => {
    const row = found.rows[found.pivots.indexOf(name)];
    const by = (of: string | undefined): Rat => {
      if (of === undefined) return zero;
      if (!row) return rat(of === name ? 1 : 0);
      const c = row.terms.get(of) ?? zero;
      return rat(-c.n, c.d);
    };
    return [row?.value ?? zero, by(free[0]), by(free[1])];
  });
  return { free: free.length, lengths };
}

/** polyOf writes a length or an area, less a number, by x and y, in whole coefficients. */
function polyOf(r: Rects, lengths: readonly Linear[], of: Quantity, less: Rat = zero): Poly {
  const out = { xx: zero, xy: zero, yy: zero, x: zero, y: zero, one: rat(-less.n, less.d) };
  const put = (m: keyof typeof out, c: Rat, a: Rat, b: Rat) => {
    const v = out[m];
    const d = v.d * c.d * a.d * b.d;
    out[m] = rat(v.n * c.d * a.d * b.d + v.d * c.n * a.n * b.n, d);
  };
  const unit = rat(1);
  if ("length" in of)
    for (const [v, c] of of.length) {
      const [one, x, y] = lengths[v]!;
      put("one", c, one, unit);
      put("x", c, x, unit);
      put("y", c, y, unit);
    }
  else
    for (const [cell, c] of of.area) {
      const w = lengths[Math.floor(cell / r.model.n)]!;
      const h = lengths[r.model.m + (cell % r.model.n)]!;
      const powers = [
        ["one", "x", "y"],
        ["x", "xx", "xy"],
        ["y", "xy", "yy"],
      ] as const;
      w.forEach((a, i) => {
        h.forEach((b, j) => {
          put(powers[i]![j]!, c, a, b);
        });
      });
    }
  const by = Object.values(out).reduce((all, c) => all * rat(all, c.d).d, 1n);
  const whole = (c: Rat) => Number((c.n * by) / c.d);
  return {
    xx: whole(out.xx),
    xy: whole(out.xy),
    yy: whole(out.yy),
    x: whole(out.x),
    y: whole(out.y),
    one: whole(out.one),
    by: Number(by),
  };
}

const at = (p: Poly, x: number, y: number) =>
  (p.xx * x + p.xy * y + p.x) * x + (p.yy * y + p.y) * y + p.one;
const holds = (p: Poly, v: "x" | "y") =>
  v === "x" ? p.xx !== 0 || p.xy !== 0 || p.x !== 0 : p.yy !== 0 || p.xy !== 0 || p.y !== 0;

/** The areas shown, each as what it makes of x and y less its number. */
const areasOf = (r: Rects, lengths: readonly Linear[]) =>
  givensOf(r).flatMap((g) => ("area" in g.of ? [polyOf(r, lengths, g.of, g.value)] : []));

/** checkWholeSides checks the members of whole-sides, and holds the scene to two unknown lengths. */
export function checkWholeSides(q: Obj, scene: RectsScene, problems: Problems): void {
  oneOf(q.tell, ["width", "height", "area", "perimeter"], "question.tell", problems);
  if (q.which !== undefined) oneOf(q.which, ["most", "least", "count"], "question.which", problems);
  if (q.of === undefined) problems.push('question.of: name a part, or "whole"');
  else if (q.of !== "whole")
    refOf(
      q.of,
      (scene.parts ?? []).map((p) => p.name),
      "parts",
      "question.of",
      problems,
    );
  if (modeOf(scene) === "folds") {
    problems.push(
      "folds: whole-sides reads rectangles side by side or on a floor, no folded sheet",
    );
    return;
  }
  const r = rectsOf(scene);
  if (asked(r)) return;
  const { free, lengths } = unknownOf(r);
  if (free > 2)
    problems.push(
      `scene: ${free} lengths stay unknown once the lengths shown are put in; whole-sides tries two at most`,
    );
  if (free === 2 && !areasOf(r, lengths).some((p) => holds(p, "x") || holds(p, "y")))
    problems.push("scene: two lengths stay unknown, and no area shown ties them");
}

/** rootsOf are the whole y above 0 that make an area at a told x; nothing where it says nothing of y. */
function rootsOf(p: Poly, x: number): number[] | undefined {
  const b = p.xy * x + p.y;
  const c = (p.xx * x + p.x) * x + p.one;
  if (p.yy === 0) {
    if (b === 0) return c === 0 ? undefined : [];
    return [-c / b];
  }
  const root = Math.sqrt(b * b - 4 * p.yy * c);
  return Number.isInteger(root) ? [(-b + root) / (2 * p.yy), (-b - root) / (2 * p.yy)] : [];
}

/** solveWholeSides tries one unknown length, finds the other from an area, and keeps what fits all. */
export function solveWholeSides(
  scene: RectsScene,
  question: WholeSidesQuestion,
  structure: string[],
): Proof {
  const r = rectsOf(scene);
  const reads = [...structure, ...givensOf(r).map((g) => g.path)];
  const { free, lengths: read } = unknownOf(r);
  const first = areasOf(r, read);
  // The length that is found stands in an area, so that it has few values for each one tried.
  const turned = free === 2 && !first.some((p) => holds(p, "y"));
  const lengths = turned ? read.map(([one, x, y]): Linear => [one, y, x]) : read;
  const areas = turned ? areasOf(r, lengths) : first;
  const { of, tell, which } = question;
  const names = (scene.parts ?? []).map((p) => p.name);
  const measured =
    of === "whole" ? r.whole : r.parts[typeof of === "number" ? of : names.indexOf(of)]!;
  const target = polyOf(r, lengths, measured[tell]);
  const sides = lengths.map((_, v) =>
    polyOf(r, lengths, { length: new Map([[v, rat(1) as never]]) }),
  );
  if (
    [...areas, ...sides].some(
      (p) => Math.max(Math.abs(p.xx), Math.abs(p.xy), Math.abs(p.yy), p.by) > exactMost,
    )
  )
    return unsolved("the labels tie the lengths by numbers too large to try", reads);
  const values = new Set<number>();
  let longest = 0;
  const keep = (x: number, y: number) => {
    if (!areas.every((p) => at(p, x, y) === 0)) return;
    const made = sides.map((p) => at(p, x, y) / p.by);
    if (!made.every((v) => Number.isInteger(v) && v >= 1)) return;
    longest = Math.max(longest, ...made);
    values.add(at(target, x, y) / target.by);
  };
  const tries = free === 0 ? 1 : triedMost;
  for (let x = 1; x <= tries; x++) {
    if (free < 2) {
      keep(x, 0);
      continue;
    }
    let ys: number[] | undefined;
    for (const p of areas) ys ??= rootsOf(p, x);
    for (const y of ys ?? Array.from({ length: triedMost }, (_, i) => i + 1))
      if (Number.isInteger(y) && y >= 1 && y <= triedMost) keep(x, y);
  }
  const sorted = [...values].sort((a, b) => a - b);
  if (sorted.length === 0) return unsolved("no whole lengths fit the labels", reads);
  if (which === "least" || (sorted.length === 1 && which !== "count"))
    return solved({ number: sorted[0]! }, reads);
  if (which === undefined) return several(sorted, "several whole numbers fit the labels", reads);
  if (longest > largestNumber && sorted.length > 1)
    return unsolved(`a length above ${largestNumber} fits the labels too`, reads);
  return solved({ number: which === "most" ? sorted.at(-1)! : sorted.length }, reads);
}
