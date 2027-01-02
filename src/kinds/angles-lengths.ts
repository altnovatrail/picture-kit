import { isObj, list, type Obj, only, type Problems, text } from "../read.ts";
import { byCodeUnit } from "../svg.ts";
import {
  type AnglesScene,
  angleOf,
  chase,
  checkRef,
  degrees,
  type Expr,
  type Figure,
  type LengthMark,
  lineOf,
  minus,
  type Ref,
  rayOf,
  type System,
  wrap,
} from "./angles-parts.ts";
import {
  add,
  equation,
  fixedBy,
  isZero,
  neg,
  one,
  type Rat,
  rat,
  reduce,
  type Solved,
  same,
  sayRat,
  sign,
  sub,
  toNumber,
  zero,
} from "./exact.ts";
import { distance } from "./plane-parts.ts";

// The lengths of a figure of angles, and the chase that carries "equal" from sides to angles and
// back. Each piece of a line between two neighbouring points is an unknown length, every mark and
// every fact of the figure a linear equality of them, solved exactly beside the equalities of the
// angles: two equal angles of a triangle give two equal sides, two equal sides two equal angles,
// until neither gives the other anything new.

/** A sum of lengths: pieces of lines by their names, each so many times. */
export type Sum = [string, Rat][];

const mostLengths = 8;
const longest = 1000;
/** How far a drawn length may stand from its label, of the measure all labels share. */
const share = 0.1;
/** How far, in degrees, the angle that three lengths make may stand from the marks' one: a label is a whole number. */
const nearly = 1;

/** lengthOf is what the label of a length says: a whole number and its unit, maybe none. */
export function lengthOf(label: string): { value: number; unit: string } | undefined {
  const m = /^([1-9]\d*) ?(mm|cm|dm|m|km)?$/.exec(label);
  const value = Number(m?.[1]);
  return m && value <= longest ? { value, unit: m[2] ?? "" } : undefined;
}

/** sumOf is the way from a to b along their line, piece by piece. */
export function sumOf(fig: Figure, [a, b]: Ref): Sum {
  const on = fig.lines[lineOf(fig, a, b)]!.points;
  const [i, j] = [on.indexOf(a), on.indexOf(b)].sort((x, y) => x - y) as [number, number];
  return on.slice(i, j).map((p, k) => [`${p}|${on[i + k + 1]!}`, one]);
}

/** less is one sum without another. */
const less = (a: Sum, b: Sum): Sum => [...a, ...b.map(([k, c]): [string, Rat] => [k, neg(c)])];

/** wayRound is the way round corners, each joined to the next by a line. */
export const wayRound = (fig: Figure, corners: readonly string[]): Sum =>
  corners.flatMap((a, k) => sumOf(fig, [a, corners[(k + 1) % corners.length]!]));

/** trianglesOf lists the triangles whose three sides are drawn, each by its corners. */
function trianglesOf(fig: Figure): [string, string, string][] {
  const names = [...fig.at.keys()];
  const joined = new Map<string, Map<string, number>>(names.map((p) => [p, new Map()]));
  fig.lines.forEach((l, i) => {
    for (const p of l.points) for (const q of l.points) if (p !== q) joined.get(p)!.set(q, i);
  });
  return names.flatMap((a, i) =>
    names.slice(i + 1).flatMap((b, j) => {
      const ab = joined.get(a)!.get(b);
      if (ab === undefined) return [];
      return names.slice(i + j + 2).flatMap((c): [string, string, string][] => {
        const ac = joined.get(a)!.get(c);
        return ac === undefined || ac === ab || !joined.get(b)!.has(c) ? [] : [[a, b, c]];
      });
    }),
  );
}

/** turnsOf is the three ways to name a triangle by one corner and the other two. */
const turnsOf = ([a, b, c]: readonly [string, string, string]) =>
  [
    [a, b, c],
    [b, a, c],
    [c, a, b],
  ] as const;

/** headingOf is the way from a to b as drawn, with the turn of its line. */
function headingOf(fig: Figure, [a, b]: Ref): Expr {
  const l = lineOf(fig, a, b);
  return { c: new Map([[`L${l}`, 1]]), base: rayOf(fig, l, a, b) };
}

/** The steps along the six ways 60° apart, by the first way and the second. */
const sixWays = [
  [1, 0],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [0, -1],
  [1, -1],
] as const;

/** What the marks of a figure make of its angles and its lengths, and the first fact that contradicts the others. */
export type Measured = {
  system: System;
  lengths: Solved;
  broken?: { path: string; says: string };
};

/**
 * The chase of a figure's angles and lengths together. Each rule adds what it can to one of the two
 * sets of equalities, and sets more when that was new; a fact that contradicts them stops the chase.
 */
class Chase {
  readonly system: System;
  lengths: Solved;
  broken: { path: string; says: string } | undefined;
  private more = false;
  private readonly fig: Figure;
  private readonly pieces: string[];
  private readonly triangles: [string, string, string][];
  private readonly quads: [string, string, string, string][];

  constructor(s: AnglesScene, fig: Figure) {
    this.fig = fig;
    this.pieces = fig.lines.flatMap((l) => l.points.slice(1).map((p, k) => `${l.points[k]!}|${p}`));
    this.triangles = trianglesOf(fig);
    this.quads = quadsOf(fig);
    this.lengths = reduce([], this.pieces);
    const { system, broken } = chase(s, fig);
    this.system = system;
    if (broken) this.wrong(broken.fact.path, `${broken.fact.says}, which the marks contradict`);
  }

  private wrong(path: string, says: string): void {
    this.broken ??= { path, says };
  }

  /** tell adds an equality of lengths, which one that contradicts the others is not. */
  tell(sum: Sum, value: Rat, path: string, says: string): void {
    const now = fixedBy(this.lengths, sum);
    if (now === undefined) {
      this.lengths = reduce([...this.lengths.rows, equation(sum, value)], this.pieces);
      this.more = true;
    } else if (!same(now, value)) this.wrong(path, says);
  }

  private equal(p: Ref, q: Ref, why: string): void {
    this.tell(
      less(sumOf(this.fig, p), sumOf(this.fig, q)),
      zero,
      "lengths",
      `${say(...p)} and ${say(...q)} are not equal, but ${why}`,
    );
  }

  /** areEqual tells whether the lengths so far make two segments equal. */
  private areEqual(p: Ref, q: Ref): boolean {
    const off = fixedBy(this.lengths, less(sumOf(this.fig, p), sumOf(this.fig, q)));
    return off !== undefined && isZero(off);
  }

  /** settled tells whether the marks make an angle a size, but for whole stretches of `of` degrees. */
  private settled(e: Expr, size: number, of = 360): boolean {
    const v = this.system.value(e);
    return v !== undefined && Math.abs(wrapTo(v - size, of)) < 1e-6;
  }

  /** follow goes round the rules until none gives anything new. */
  follow(): void {
    do {
      this.more = false;
      for (const t of this.triangles)
        for (const turn of turnsOf(t)) {
          this.sides(turn);
          this.middles(turn);
        }
      for (const quad of this.quads) this.across(quad);
      this.fig.shapes.forEach((sh, i) => {
        this.round(sh.names, i);
      });
    } while (this.more && !this.broken);
    if (this.broken) return;
    const off = misfit(this.fig, this.system, this.lengths, this.triangles);
    if (off) this.wrong("lengths", off);
  }

  /** Two sides from one corner of a triangle, and the angles across from them: equal or not, both alike. */
  private sides([x, y, z]: readonly [string, string, string]): void {
    const size = (a: string, o: string, b: string) => angleOf(this.fig, [a, o, b])!.expr;
    const off = minus(size(x, y, z), size(x, z, y));
    if (this.settled(off, 0)) {
      this.equal([x, y], [x, z], `the angles at ${say(y)} and ${say(z)} are`);
      return;
    }
    if (!this.areEqual([x, y], [x, z])) return;
    if (this.system.add(off, 0) !== 0)
      this.wrong(
        "angles",
        `the angles at ${say(y)} and ${say(z)} are not equal, but ${say(x, y)} and ${say(x, z)} are`,
      );
    this.more = true;
  }

  /** The middle of the side across from a right angle, joined to its corner, is as far from it as from the ends. */
  private middles([x, y, z]: readonly [string, string, string]): void {
    if (!this.settled(angleOf(this.fig, [y, x, z])!.expr, 90)) return;
    for (const m of this.fig.lines[lineOf(this.fig, y, z)]!.points)
      if (m !== y && m !== z && lineOf(this.fig, m, x) >= 0 && this.areEqual([m, y], [m, z]))
        this.equal(
          [m, x],
          [m, y],
          `${say(m)} is the middle of ${say(y, z)}, across from the right angle at ${say(x)}`,
        );
  }

  /** In a shape with two pairs of parallel sides the sides across from each other are equal. */
  private across([a, b, c, d]: readonly [string, string, string, string]): void {
    const parallel = (p: Ref, q: Ref) =>
      this.settled(minus(headingOf(this.fig, p), headingOf(this.fig, q)), 0, 180);
    if (!parallel([a, b], [d, c]) || !parallel([a, d], [b, c])) return;
    const why = `${say(a, b, c, d)} has two pairs of parallel sides`;
    this.equal([a, b], [d, c], why);
    this.equal([a, d], [b, c], why);
  }

  /** Round a shape whose angles are all settled as multiples of 60° the steps come back to the start. */
  private round(names: readonly string[], i: number): void {
    const sides = names.map((a, k): Ref => [a, names[(k + 1) % names.length]!]);
    const first = headingOf(this.fig, sides[0]!);
    const ways = sides.map((side) => {
      const v = this.system.value(minus(headingOf(this.fig, side), first));
      return v === undefined || Math.abs(wrapTo(v, 60)) > 1e-6
        ? undefined
        : sixWays[((Math.round(v / 60) % 6) + 6) % 6]!;
    });
    if (ways.includes(undefined)) return;
    for (const k of [0, 1] as const)
      this.tell(
        sides.flatMap((side, j) =>
          sumOf(this.fig, side).map(([p]): [string, Rat] => [p, rat(ways[j]![k])]),
        ),
        zero,
        `shapes[${i}]`,
        "its sides do not come back to where they start",
      );
  }
}

/**
 * measure chases the angles and the lengths of a figure together. The equalities of lengths: the
 * labels; segments with the same ticks; the sides of a regular shape; the way round the first shape,
 * if it is given; across from two angles of a triangle that the marks make equal, settled or not,
 * two equal sides; between two parallel lines, equal pieces of two lines parallel to each other; the
 * middle of the longest side of a right triangle as far from the right angle as from the ends; and
 * round a shape whose every angle is settled as a multiple of 60°, the steps that come back to the
 * start. Two equal sides of a triangle give the angles two equal ones.
 */
export function measure(s: AnglesScene, fig: Figure, perimeter?: number): Measured {
  const both = new Chase(s, fig);
  const against = "which the other lengths contradict";
  for (const sh of fig.shapes)
    if (sh.regular !== undefined)
      for (const side of sh.names.map((a, k): Ref => [a, sh.names[(k + 1) % sh.names.length]!]))
        both.tell(
          less(sumOf(fig, side), sumOf(fig, [sh.names[0]!, sh.names[1]!])),
          zero,
          "shapes",
          `the sides of a regular shape are equal, ${against}`,
        );
  (s.equal ?? []).forEach((group, g) => {
    group.forEach((ref, k) => {
      const sum = less(sumOf(fig, ref), sumOf(fig, group[0]!));
      both.tell(sum, zero, `equal[${g}][${k}]`, `ticks make the segments equal, ${against}`);
    });
  });
  (s.lengths ?? []).forEach((m, i) => {
    const length = lengthOf(m.label);
    if (length)
      both.tell(
        sumOf(fig, m.of),
        rat(length.value),
        `lengths[${i}].label`,
        `${m.of.join("")} is ${m.label}, ${against}`,
      );
  });
  both.follow();
  // The way round comes last, so that what contradicts it is told of it.
  if (perimeter !== undefined && !both.broken) {
    both.tell(
      wayRound(fig, fig.shapes[0]!.names),
      rat(perimeter),
      "givens.perimeter",
      `the way round shapes[0] is ${perimeter}, ${against}`,
    );
    both.follow();
  }
  const { system, lengths, broken } = both;
  return broken ? { system, lengths, broken } : { system, lengths };
}

/** wrapTo brings a number into the half-open stretch of `of` round 0. */
const wrapTo = (v: number, of: number) => (wrap((v * 360) / of) * of) / 360;

/** quadsOf lists the shapes of four drawn sides with no two on one line: the crossings of two lines with two others. */
function quadsOf(fig: Figure): [string, string, string, string][] {
  const out: [string, string, string, string][] = [];
  const cross = fig.lines.map((l) =>
    fig.lines.map((m) => (l === m ? undefined : l.points.find((p) => m.points.includes(p)))),
  );
  const n = fig.lines.length;
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      // Two lines that meet are not parallel.
      if (cross[i]![j] !== undefined) continue;
      const over = fig.lines.flatMap((_, k) =>
        cross[i]![k] !== undefined && cross[j]![k] !== undefined ? [k] : [],
      );
      over.forEach((k, x) => {
        for (const l of over.slice(x + 1))
          if (cross[k]![l] === undefined)
            out.push([cross[i]![k]!, cross[i]![l]!, cross[j]![l]!, cross[j]![k]!]);
      });
    }
  return out;
}

/**
 * misfit tells what no figure has: a piece or a side of no length, a side of a triangle as long as
 * the other two, or an angle other than its three sides make.
 */
function misfit(
  fig: Figure,
  system: System,
  solved: Solved,
  triangles: readonly (readonly [string, string, string])[],
): string | undefined {
  const long = (ref: Ref) => fixedBy(solved, sumOf(fig, ref));
  for (const line of fig.lines)
    for (let i = 0; i + 1 < line.points.length; i++) {
      const v = long([line.points[i]!, line.points[i + 1]!]);
      if (v && sign(v) <= 0)
        return `they make ${say(line.points[i]!, line.points[i + 1]!)} ${sayRat(v)} long`;
    }
  for (const t of triangles) {
    const all = turnsOf(t).map(([, y, z]) => long([y, z]));
    if (all.includes(undefined)) continue;
    const [a, b, c] = all as [Rat, Rat, Rat];
    if ([sub(add(a, b), c), sub(add(b, c), a), sub(add(a, c), b)].some((v) => sign(v) <= 0))
      return `one side of ${say(...t)} is as long as the other two or longer`;
    for (const [k, [x, y, z]] of turnsOf(t).entries()) {
      const marked = system.value(angleOf(fig, [y, x, z])!.expr);
      if (marked === undefined) continue;
      const [far, p, q] = [k, (k + 1) % 3, (k + 2) % 3].map((i) => toNumber(all[i]!)) as [
        number,
        number,
        number,
      ];
      const made = (Math.acos((p * p + q * q - far * far) / (2 * p * q)) * 180) / Math.PI;
      if (Math.abs(made - marked) > nearly)
        return `the sides of ${say(...t)} make the angle at ${say(x)} ${degrees(made)}°, and the marks make it ${degrees(marked)}°`;
    }
  }
  return undefined;
}

/** say names a segment, a corner or a shape by its letters, a corner with none by a stroke. */
const say = (...names: readonly string[]): string =>
  names.map((p) => (p.startsWith("#") ? "-" : p)).join("");

/** checkLengths reads the lengths of a scene: their segments, their labels in one unit, and one "?" at most. */
export function checkLengths(scene: Obj, fig: Figure, problems: Problems): void {
  if (scene.lengths === undefined) return;
  const seen = new Map<string, string>();
  let unit: { path: string; label: string; unit: string } | undefined;
  const asked = ((scene.angles ?? []) as { label?: unknown }[]).findIndex((m) => m?.label === "?");
  let asker = asked < 0 ? undefined : `angles[${asked}]`;
  list(scene.lengths, "lengths", problems, 1, mostLengths).forEach((m, i) => {
    const path = `lengths[${i}]`;
    if (!isObj(m)) {
      problems.push(`${path}: must be a length, as {"of": ["A", "B"], "label": "4 m"}`);
      return;
    }
    only(m, ["of", "label"], path, problems, "a length");
    const ref = checkRef(m.of, fig, `${path}.of`, problems);
    if (ref) {
      const key = [...ref].sort((a, b) => byCodeUnit(a, b)).join("");
      if (seen.has(key)) problems.push(`${path}.of: ${seen.get(key)} says this length already`);
      else seen.set(key, path);
    }
    const before = problems.length;
    const label = text(m.label, `${path}.label`, problems, 7);
    if (problems.length > before) return;
    if (label === "?") {
      if (asker !== undefined)
        problems.push(`${path}.label: ${asker} asks already; ask one length or one angle`);
      asker = path;
      return;
    }
    const length = lengthOf(label);
    if (!length)
      problems.push(
        `${path}.label: must be a whole number from 1 to ${longest}, maybe with a unit — mm, cm, dm, m or km —, as "4 m"; or "?"`,
      );
    else if (unit && unit.unit !== length.unit)
      problems.push(
        `${path}.label: says ${label}, but ${unit.path} says ${unit.label}; give every length the same unit`,
      );
    else unit ??= { path, label, unit: length.unit };
  });
}

/** checkScale holds the drawn lengths to one measure: each within a tenth of it, the one asked too where the marks settle it. */
export function checkScale(s: AnglesScene, fig: Figure, m: Measured, problems: Problems): void {
  const drawn = (s.lengths ?? []).flatMap((mark, i) => {
    const value = fixedBy(m.lengths, sumOf(fig, mark.of));
    if (value === undefined) return [];
    const long = distance(fig.at.get(mark.of[0])!, fig.at.get(mark.of[1])!);
    return [{ i, mark, long, value, each: long / toNumber(value) }];
  });
  if (drawn.length < 2) return;
  const [lo] = drawn.reduce((a, b) => (b.each < a[0]!.each ? [b] : a), [drawn[0]!]);
  const [hi] = drawn.reduce((a, b) => (b.each > a[0]!.each ? [b] : a), [drawn[0]!]);
  if (hi!.each * (1 - share) <= lo!.each * (1 + share) + 1e-9) return;
  const told = (d: (typeof drawn)[number]) =>
    `${d.mark.of.join("")}, ${sayRat(d.value)}, is drawn ${degrees(d.long)} long`;
  problems.push(
    `lengths[${hi!.i}]: ${told(hi!)}, but ${told(lo!)}; draw every length within a tenth of one measure`,
  );
}

/** askedLength is the place of the length marked "?", or -1. */
export const askedLength = (s: AnglesScene): number =>
  (s.lengths ?? []).findIndex((m: LengthMark) => m.label === "?");
