import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { pointIn } from "../numbers.ts";
import { type Pen, textWidth } from "../pen.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems, text } from "../read.ts";
import { type ColorName, colors, faint, ink, isColor, outline } from "../style.ts";
import { n, type P } from "../svg.ts";
import { checkThing, drawThing, sameThing, type Thing, wordOf } from "../things.ts";
import { article, capital, listOf } from "../words.ts";
import { mix } from "./cubes.ts";
import {
  crosses,
  crossesSquare,
  cutSquares,
  type Line,
  lineThrough,
  meet,
  type Point,
  point,
  type Round,
  roundPieces,
  sameLine,
  samePoint,
  side,
  signsOf,
  where,
} from "./cuts-parts.ts";
import {
  type Box,
  boxAt,
  boxToSegment,
  crossOf,
  gap,
  meet as meetSegments,
  sub,
  toBox,
  toLine,
  toSegment,
} from "./plane-parts.ts";

/**
 * Cuts: straight cuts across a shape — a round cake or pancake, a bagel, a
 * bar or a board of squares, or a shape of squares such as a comb or a
 * letter — with things lying on it (candles, cherries, roses). A cut is the
 * whole straight line through two points, drawn across the shape and a
 * little past it; it may have a colour and a label beside its end, and it
 * may be dashed, a cut not made yet. Points are [x, y] in units from the top
 * left of the shape's box, x to the right and y down, whole or half: a
 * circle of radius r has its centre at [r, r], a ring of radii R and r at
 * [R, R], a rectangle w by h runs from [0, 0] to [w, h], and a shape of
 * squares has its rows from the top, "#" a square of side 1 and "." none.
 * The pieces are counted exactly, every crossing a fraction of whole numbers,
 * not by looking; the check refuses what a child could misread: a cut that
 * only grazes the shape or passes a hair from a corner or from a crossing,
 * crossings a hair apart or a hair from the edge, two cuts that run a hair
 * apart or cross at a sliver of an angle, a thing on a cut.
 */
export const shapes = ["circle", "ring", "rectangle", "cells"] as const;
export type Shape = (typeof shapes)[number];
export type At = [number, number];
export type Cut = { through: [At, At]; color?: ColorName; label?: string; dashed?: boolean };
export type Lying = { at: At; thing: Thing };
export type CutsScene = {
  kind: "cuts";
  shape: Shape;
  size?: number | [number, number];
  cells?: string[];
  grid?: boolean;
  color?: ColorName;
  things?: Lying[];
  cuts?: Cut[];
};

const mostCuts = 8;
const mostThings = 16;
const reach = { least: -2, most: 14 };
const mostSide = 12;
const mostCells = 10;
const overhang = 14;
const tagHeight = 24;
/** How near, in pixels, a cut may pass a corner, a crossing or another cut without meeting it. */
const hair = 12;
/** The narrowest angle at which two cuts may cross near the shape, as its sine: about 8°. */
const narrowest = 0.14;
const defaults: Record<Shape, ColorName> = {
  circle: "yellow",
  ring: "orange",
  rectangle: "white",
  cells: "white",
};

// --- the shape --------------------------------------------------------------------------------

/** squaresOf lists the squares of a rectangle or a shape of squares, each [column, row] from 0. */
export function squaresOf(s: CutsScene): [number, number][] {
  if (s.shape === "rectangle") {
    const [w, h] = s.size as [number, number];
    const out: [number, number][] = [];
    for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) out.push([c, r]);
    return out;
  }
  if (s.shape !== "cells") return [];
  return s.cells!.flatMap((row, r) =>
    [...row].flatMap((ch, c) => (ch === "#" ? [[c, r] as [number, number]] : [])),
  );
}

/** roundOf is a circle or a ring in doubled units. */
export function roundOf(s: CutsScene): Round {
  if (s.shape === "circle") {
    const r = s.size as number;
    return { cx: 2 * r, cy: 2 * r, outer: 2 * r, inner: 0 };
  }
  const [outer, inner] = s.size as [number, number];
  return { cx: 2 * outer, cy: 2 * outer, outer: 2 * outer, inner: 2 * inner };
}

/** extentOf is how wide and how high the shape's box is, in units. */
export function extentOf(s: CutsScene): { w: number; h: number } {
  if (s.shape === "circle") return { w: 2 * (s.size as number), h: 2 * (s.size as number) };
  if (s.shape === "ring") {
    const outer = (s.size as [number, number])[0];
    return { w: 2 * outer, h: 2 * outer };
  }
  if (s.shape === "rectangle") {
    const [w, h] = s.size as [number, number];
    return { w, h };
  }
  return { w: Math.max(...s.cells!.map((row) => row.length)), h: s.cells!.length };
}

/** isRound tells a circle or a ring from a shape of squares. */
export function isRound(s: CutsScene): boolean {
  return s.shape === "circle" || s.shape === "ring";
}

/** linesOf are the lines of cuts, in doubled units. */
export function linesOf(cuts: readonly Cut[]): Line[] {
  return cuts.map((c) => lineThrough(c.through[0], c.through[1]));
}

/**
 * The pieces a shape falls into along cuts: how many, and, for a circle, a
 * rectangle or a shape of squares, which piece holds a point inside one, by
 * a key two points share when one piece holds them.
 */
export type Pieces = { count: number; keyOf: (at: At) => string };

/**
 * piecesOf cuts a checked shape along cuts, each of which crosses it, no two
 * on one line. On a ring the key is not told: the hole may part two points
 * on one side of every cut, and a ring holds no things.
 */
export function piecesOf(s: CutsScene, cuts: readonly Cut[]): Pieces {
  const lines = linesOf(cuts);
  if (isRound(s))
    return { count: roundPieces(roundOf(s), lines), keyOf: (at) => signsOf(lines, point(at)) };
  const cut = cutSquares(squaresOf(s), lines);
  return { count: cut.pieces, keyOf: (at) => String(cut.pieceOf(point(at))) };
}

/** squaresCrossed are the squares of the shape whose inside a cut passes through. */
export function squaresCrossed(s: CutsScene, cut: Cut): [number, number][] {
  const l = lineThrough(cut.through[0], cut.through[1]);
  return squaresOf(s).filter(([c, r]) => crossesSquare(l, c, r));
}

/** squareKeys tells whether a square, by column and row, is one of the shape's. */
function squareKeys(s: CutsScene): (c: number, r: number) => boolean {
  const squares = new Set(squaresOf(s).map(([c, r]) => `${c},${r}`));
  return (c, r) => squares.has(`${c},${r}`);
}

/** The sides between two squares of the shape, each from one end to the other, in units. */
function innerSides(s: CutsScene): [At, At][] {
  const has = squareKeys(s);
  return squaresOf(s).flatMap(([c, r]): [At, At][] => [
    ...(has(c + 1, r)
      ? [
          [
            [c + 1, r],
            [c + 1, r + 1],
          ] as [At, At],
        ]
      : []),
    ...(has(c, r + 1)
      ? [
          [
            [c, r + 1],
            [c + 1, r + 1],
          ] as [At, At],
        ]
      : []),
  ]);
}

/** crossesShape tells whether a line passes through the inside of the shape. */
function crossesShape(s: CutsScene, l: Line): boolean {
  if (isRound(s)) return crosses(l, roundOf(s), roundOf(s).outer);
  if (squaresOf(s).some(([c, r]) => crossesSquare(l, c, r))) return true;
  return innerSides(s).some(([a, b]) => side(l, point(a)) === 0 && side(l, point(b)) === 0);
}

/** The corners of the outline of a rectangle or a shape of squares, in units. */
function outlineCorners(s: CutsScene): At[] {
  const has = squareKeys(s);
  const out: At[] = [];
  const { w, h } = extentOf(s);
  for (let y = 0; y <= h; y++)
    for (let x = 0; x <= w; x++) {
      const k = [has(x - 1, y - 1), has(x, y - 1), has(x - 1, y), has(x, y)].filter((v) => v);
      if (k.length === 1 || k.length === 3) out.push([x, y]);
    }
  return out;
}

/** The corners of every square of the shape, where a ruled grid shows them, in units. */
function gridCorners(s: CutsScene): At[] {
  const seen = new Set<string>();
  const out: At[] = [];
  for (const [c, r] of squaresOf(s))
    for (const at of [
      [c, r],
      [c + 1, r],
      [c, r + 1],
      [c + 1, r + 1],
    ] as At[]) {
      const key = `${at[0]},${at[1]}`;
      if (!seen.has(key)) out.push(at);
      seen.add(key);
    }
  return out;
}

/** The unit sides of the outline of a shape of squares, each from its first corner to its second. */
function outlineSides(s: CutsScene): [At, At][] {
  const has = squareKeys(s);
  return squaresOf(s).flatMap(([c, r]): [At, At][] => [
    // Clockwise round each square: top, right, bottom, left, where no square of the shape is next.
    ...(has(c, r - 1)
      ? []
      : [
          [
            [c, r],
            [c + 1, r],
          ] as [At, At],
        ]),
    ...(has(c + 1, r)
      ? []
      : [
          [
            [c + 1, r],
            [c + 1, r + 1],
          ] as [At, At],
        ]),
    ...(has(c, r + 1)
      ? []
      : [
          [
            [c + 1, r + 1],
            [c, r + 1],
          ] as [At, At],
        ]),
    ...(has(c - 1, r)
      ? []
      : [
          [
            [c, r + 1],
            [c, r],
          ] as [At, At],
        ]),
  ]);
}

/** outlinePath chains the sides of the outline into closed loops, an SVG path in pixels. */
function outlinePath(s: CutsScene, px: (at: At) => P): string {
  const sides = outlineSides(s);
  const from = new Map(sides.map((one, i) => [`${one[0][0]},${one[0][1]}`, i]));
  const used = sides.map(() => false);
  let d = "";
  sides.forEach((_, start) => {
    if (used[start]) return;
    let k = start;
    const loop: At[] = [];
    while (!used[k]) {
      used[k] = true;
      loop.push(sides[k]![0]);
      k = from.get(`${sides[k]![1][0]},${sides[k]![1][1]}`)!;
    }
    // Only the corners where the outline turns are kept.
    const turns = loop.filter((p, i) => {
      const a = loop[(i + loop.length - 1) % loop.length]!;
      const b = loop[(i + 1) % loop.length]!;
      return (p[0] - a[0]) * (b[1] - p[1]) !== (p[1] - a[1]) * (b[0] - p[0]);
    });
    d += `${turns.map((p, i) => `${i === 0 ? "M" : "L"}${n(px(p).x)} ${n(px(p).y)}`).join("")}Z`;
  });
  return d;
}

// --- the layout -------------------------------------------------------------------------------

type Layout = {
  unit: number;
  width: number;
  height: number;
  /** size is how big a thing is drawn. */
  size: number;
  px: (at: At) => P;
  /** Each cut where it runs over the shape, from where it enters to where it leaves, in pixels. */
  inside: [P, P][];
  /** Each cut as drawn, a little past the shape at both ends, in pixels. */
  segments: [P, P][];
  tags: (Box | undefined)[];
};

/** clip is the stretch of a line, from p as 0 toward q as 1, within the closed square of a cell. */
function clip(p: At, q: At, col: number, row: number): [number, number] | undefined {
  let t0 = Number.NEGATIVE_INFINITY;
  let t1 = Number.POSITIVE_INFINITY;
  for (const [d, from, to] of [
    [q[0] - p[0], col - p[0], col + 1 - p[0]],
    [q[1] - p[1], row - p[1], row + 1 - p[1]],
  ] as const) {
    if (d === 0) {
      if (from > 0 || to < 0) return undefined;
      continue;
    }
    t0 = Math.max(t0, Math.min(from / d, to / d));
    t1 = Math.min(t1, Math.max(from / d, to / d));
  }
  return t1 > t0 ? [t0, t1] : undefined;
}

/** span is how far along a cut, from its first point as 0 toward its second as 1, the shape reaches. */
function span(s: CutsScene, cut: Cut): [number, number] {
  const [p, q] = cut.through;
  const dx = q[0] - p[0];
  const dy = q[1] - p[1];
  if (isRound(s)) {
    const r = roundOf(s);
    // |p + t·(q − p) − c|² = R², solved for t.
    const fx = p[0] - r.cx / 2;
    const fy = p[1] - r.cy / 2;
    const a = dx * dx + dy * dy;
    const b = 2 * (fx * dx + fy * dy);
    const c = fx * fx + fy * fy - (r.outer / 2) ** 2;
    const root = Math.sqrt(Math.max(0, b * b - 4 * a * c));
    return [(-b - root) / (2 * a), (-b + root) / (2 * a)];
  }
  const stretches = squaresOf(s).flatMap(([c, r]) => {
    const t = clip(p, q, c, r);
    return t ? [t] : [];
  });
  return [Math.min(...stretches.map((t) => t[0])), Math.max(...stretches.map((t) => t[1]))];
}

function tagWidth(label: string): number {
  return Math.max(28, textWidth(label, 16) + 14);
}

function layout(s: CutsScene): Layout {
  const { w, h } = extentOf(s);
  const unit = Math.min(56, 500 / w, 380 / h);
  const size = Math.min(0.8 * unit, 40);
  const raw = (at: At): P => ({ x: at[0] * unit, y: at[1] * unit });
  const cuts = s.cuts ?? [];
  const along = cuts.map((cut) => {
    const [t0, t1] = span(s, cut);
    const [p, q] = cut.through;
    const at = (t: number): P => raw([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
    const ext = overhang / (Math.hypot(q[0] - p[0], q[1] - p[1]) * unit);
    return { inside: [at(t0), at(t1)] as [P, P], drawn: [at(t0 - ext), at(t1 + ext)] as [P, P] };
  });
  const rawTags = cuts.map((cut, i) => {
    if (cut.label === undefined) return undefined;
    const [a, b] = along[i]!.drawn;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const ux = (b.x - a.x) / len;
    const uy = (b.y - a.y) / len;
    const tw = tagWidth(cut.label);
    // Beyond the end, far enough along the cut that the tag's box keeps clear of it.
    const away = Math.abs(ux) * (tw / 2) + Math.abs(uy) * (tagHeight / 2) + 3;
    return boxAt({ x: b.x + ux * away, y: b.y + uy * away }, tw, tagHeight);
  });
  const boxes: Box[] = [
    { x0: 0, y0: 0, x1: w * unit, y1: h * unit },
    ...along.map(({ drawn: [a, b] }) => ({
      x0: Math.min(a.x, b.x),
      y0: Math.min(a.y, b.y),
      x1: Math.max(a.x, b.x),
      y1: Math.max(a.y, b.y),
    })),
    ...rawTags.flatMap((t) => (t ? [t] : [])),
  ];
  const x0 = Math.min(...boxes.map((b) => b.x0));
  const y0 = Math.min(...boxes.map((b) => b.y0));
  const x1 = Math.max(...boxes.map((b) => b.x1));
  const y1 = Math.max(...boxes.map((b) => b.y1));
  const dx = margin + 3 - x0;
  const dy = margin + 3 - y0;
  const move = (p: P): P => ({ x: p.x + dx, y: p.y + dy });
  return {
    unit,
    width: x1 - x0 + 2 * (margin + 3),
    height: y1 - y0 + 2 * (margin + 3),
    size,
    px: (at) => move(raw(at)),
    inside: along.map(({ inside: [a, b] }) => [move(a), move(b)]),
    segments: along.map(({ drawn: [a, b] }) => [move(a), move(b)]),
    tags: rawTags.map((t) => t && { x0: t.x0 + dx, y0: t.y0 + dy, x1: t.x1 + dx, y1: t.y1 + dy }),
  };
}

// --- the check --------------------------------------------------------------------------------

function checkAt(value: unknown, path: string, problems: Problems): boolean {
  if (!Array.isArray(value) || value.length !== 2) {
    problems.push(`${path}: must be a point [x, y], as [2, 3.5]`);
    return false;
  }
  const before = problems.length;
  value.forEach((v, k) => {
    if (typeof v !== "number" || !Number.isInteger(v * 2) || v < reach.least || v > reach.most)
      problems.push(
        `${path}[${k}]: must be a number from ${reach.least} to ${reach.most}, whole or a half`,
      );
  });
  return problems.length === before;
}

function checkCells(value: unknown, problems: Problems): void {
  const before = problems.length;
  const rows = list(value, "cells", problems, 1, mostCells);
  rows.forEach((row, r) => {
    if (typeof row !== "string" || !/^[#.]+$/.test(row))
      problems.push(`cells[${r}]: must be a row of "#" for a square and "." for none, as "##.#"`);
    else if (row.length > mostCells) problems.push(`cells[${r}]: at most ${mostCells} squares`);
    else if (!row.includes("#")) problems.push(`cells[${r}]: must hold a square`);
  });
  if (problems.length > before) return;
  const s = { kind: "cuts", shape: "cells", cells: rows } as CutsScene;
  const squares = squaresOf(s);
  if (squares.length < 2) {
    problems.push("cells: must hold at least 2 squares");
    return;
  }
  const has = squareKeys(s);
  const reached = new Set([`${squares[0]![0]},${squares[0]![1]}`]);
  const todo = [squares[0]!];
  for (let i = 0; i < todo.length; i++) {
    const [c, r] = todo[i]!;
    for (const [nc, nr] of [
      [c + 1, r],
      [c - 1, r],
      [c, r + 1],
      [c, r - 1],
    ] as const)
      if (has(nc, nr) && !reached.has(`${nc},${nr}`)) {
        reached.add(`${nc},${nr}`);
        todo.push([nc, nr]);
      }
  }
  if (reached.size < squares.length)
    problems.push("cells: the squares must hold together, side to side, in one shape");
  const { w, h } = extentOf(s);
  for (let y = 1; y < h; y++)
    for (let x = 1; x < w; x++) {
      const [a, b, c, d] = [has(x - 1, y - 1), has(x, y - 1), has(x - 1, y), has(x, y)];
      if (a === d && b === c && a !== b)
        problems.push(`cells: two squares touch only at a corner, at [${x}, ${y}]`);
    }
}

function checkShape(scene: Obj, problems: Problems): void {
  const before = problems.length;
  const shape = oneOf(scene.shape, shapes, "shape", problems);
  if (problems.length > before) return;
  if (shape === "cells") {
    if (scene.size !== undefined)
      problems.push("size: a shape of squares takes its size from cells");
    checkCells(scene.cells, problems);
  } else {
    if (scene.cells !== undefined) problems.push("cells: only a shape of squares has cells");
    if (shape === "circle") int(scene.size, "size", problems, 2, 6);
    else {
      const pair = list(scene.size, "size", problems, 2, 2);
      if (pair.length === 2 && shape === "ring") {
        const outer = int(pair[0], "size[0]", problems, 3, 6);
        int(pair[1], "size[1]", problems, 1, outer - 1);
      } else if (pair.length === 2) {
        int(pair[0], "size[0]", problems, 1, mostSide);
        int(pair[1], "size[1]", problems, 1, mostSide);
      }
    }
  }
  if (scene.grid !== undefined && typeof scene.grid !== "boolean")
    problems.push("grid: must be true or false");
  if (scene.grid === true && (shape === "circle" || shape === "ring"))
    problems.push("grid: only a rectangle or a shape of squares has a grid");
  if (scene.color !== undefined && !isColor(scene.color)) problems.push("color: must be a colour");
}

function checkCuts(scene: Obj, problems: Problems): void {
  if (scene.cuts === undefined) return;
  const shown = isColor(scene.color) ? scene.color : defaults[scene.shape as Shape];
  const labels = new Set<string>();
  list(scene.cuts, "cuts", problems, 1, mostCuts).forEach((c, i) => {
    const path = `cuts[${i}]`;
    if (!isObj(c)) {
      problems.push(`${path}: must be a cut, as {"through": [[0, 1], [6, 4]]}`);
      return;
    }
    only(c, ["through", "color", "label", "dashed"], path, problems, "a cut");
    const ends = list(c.through, `${path}.through`, problems, 2, 2);
    if (ends.length === 2) {
      const ok = ends.map((p, k) => checkAt(p, `${path}.through[${k}]`, problems));
      if (ok[0] && ok[1] && String(ends[0]) === String(ends[1]))
        problems.push(`${path}.through: the two points must differ`);
    }
    if (c.color !== undefined && !isColor(c.color))
      problems.push(`${path}.color: must be a colour`);
    else if (c.color === "white" || (c.color !== undefined && c.color === shown))
      problems.push(`${path}.color: would not show on the shape; take another colour`);
    if (c.label !== undefined) {
      const label = text(c.label, `${path}.label`, problems, 3);
      if (labels.has(label)) problems.push(`${path}.label: "${label}" names another cut too`);
      labels.add(label);
    }
    if (c.dashed !== undefined && typeof c.dashed !== "boolean")
      problems.push(`${path}.dashed: must be true or false`);
  });
}

function checkThings(scene: Obj, problems: Problems): void {
  if (scene.things === undefined) return;
  if (scene.shape === "ring") problems.push("things: a ring holds no things; draw a circle");
  list(scene.things, "things", problems, 1, mostThings).forEach((t, i) => {
    const path = `things[${i}]`;
    if (!isObj(t)) {
      problems.push(
        `${path}: must be a thing at a point, as {"at": [2, 1], "thing": "thing.candle"}`,
      );
      return;
    }
    only(t, ["at", "thing"], path, problems, "a thing on the shape");
    checkAt(t.at, `${path}.at`, problems);
    checkThing(t.thing, `${path}.thing`, problems);
  });
}

/** units is a point of the scene as a point of the plane, in units. */
const units = (at: At): P => ({ x: at[0], y: at[1] });

/** onOutline tells whether a crossing lies exactly on the outline of the shape. */
function onOutline(s: CutsScene, at: Point): boolean {
  if (isRound(s)) {
    const r = roundOf(s);
    const on = (radius: number) => {
      const dx = at.x - r.cx * at.d;
      const dy = at.y - r.cy * at.d;
      return dx * dx + dy * dy === radius * radius * at.d * at.d;
    };
    return on(r.outer) || (r.inner > 0 && on(r.inner));
  }
  return outlineSides(s).some(([a, b]) => {
    const [lo, hi] = [2 * Math.min(a[0], b[0]), 2 * Math.max(a[0], b[0])];
    const [top, low] = [2 * Math.min(a[1], b[1]), 2 * Math.max(a[1], b[1])];
    return (
      side(lineThrough(a, b), at) === 0 &&
      at.x >= lo * at.d &&
      at.x <= hi * at.d &&
      at.y >= top * at.d &&
      at.y <= low * at.d
    );
  });
}

/** fromEdge is how far a point keeps from the outline of the shape, in units. */
function fromEdge(s: CutsScene, p: P): number {
  if (isRound(s)) {
    const r = roundOf(s);
    const d = Math.hypot(p.x - r.cx / 2, p.y - r.cy / 2);
    const hole = r.inner > 0 ? Math.abs(d - r.inner / 2) : Number.POSITIVE_INFINITY;
    return Math.min(Math.abs(d - r.outer / 2), hole);
  }
  return Math.min(...outlineSides(s).map(([a, b]) => toSegment(p, units(a), units(b))));
}

/** nearShape tells whether a point lies on the shape or within a unit of it, in units. */
function nearShape(s: CutsScene, p: P): boolean {
  if (isRound(s)) {
    const r = roundOf(s);
    return Math.hypot(p.x - r.cx / 2, p.y - r.cy / 2) < r.outer / 2 + 1;
  }
  return squaresOf(s).some(([c, r]) => p.x > c - 1 && p.x < c + 2 && p.y > r - 1 && p.y < r + 2);
}

/** Each cut alone: across the shape, and well clear of where it only nearly passes. */
function checkEachCut(s: CutsScene, u: number, problems: Problems): void {
  const cuts = s.cuts ?? [];
  const lines = linesOf(cuts);
  const corners = isRound(s) ? [] : s.grid ? gridCorners(s) : outlineCorners(s);
  lines.forEach((l, i) => {
    const path = `cuts[${i}]`;
    if (!crossesShape(s, l)) {
      problems.push(`${path}: misses the shape; a cut runs across it`);
      return;
    }
    for (let j = 0; j < i; j++)
      if (sameLine(l, lines[j]!)) problems.push(`${path}: lies on cuts[${j}]; draw each line once`);
    const [p, q] = cuts[i]!.through.map((at) => units(at)) as [P, P];
    if (isRound(s)) {
      const r = roundOf(s);
      const d = toLine({ x: r.cx / 2, y: r.cy / 2 }, p, q);
      if ((r.outer / 2 - d) * u < hair)
        problems.push(`${path}: only grazes the edge of the shape; move it further in`);
      if (r.inner > 0 && Math.abs(d - r.inner / 2) * u < hair)
        problems.push(
          `${path}: grazes the edge of the hole; pass through the hole or keep clear of it`,
        );
      return;
    }
    for (const corner of corners)
      if (side(l, point(corner)) !== 0 && toLine(units(corner), p, q) * u < hair)
        problems.push(
          `${path}: passes a hair from the corner [${corner[0]}, ${corner[1]}]; pass through it or keep clear of it`,
        );
  });
}

/** Two cuts together: apart, or crossing at an angle one can see. */
function checkPairs(lay: Layout, problems: Problems): void {
  lay.inside.forEach(([a, b], i) => {
    for (let j = 0; j < i; j++) {
      const [c, d] = lay.inside[j]!;
      const m = meetSegments(a, b, c, d, 0);
      if (m.how === "point") {
        const sine =
          Math.abs(crossOf(sub(b, a), sub(d, c))) /
          (Math.hypot(b.x - a.x, b.y - a.y) * Math.hypot(d.x - c.x, d.y - c.y));
        if (sine < narrowest)
          problems.push(`cuts[${i}]: crosses cuts[${j}] at a sliver of an angle; turn it further`);
        continue;
      }
      const apart = Math.min(
        toSegment(a, c, d),
        toSegment(b, c, d),
        toSegment(c, a, b),
        toSegment(d, a, b),
      );
      if (apart < hair)
        problems.push(`cuts[${i}]: runs a hair from cuts[${j}]; keep them further apart`);
    }
  });
}

/**
 * The crossings of cuts on or near the shape: none a hair from the edge,
 * from another crossing, or from a cut that does not pass through it.
 * Exact meetings — cuts that cross on the edge or at one point — stand.
 */
function checkCrossings(s: CutsScene, u: number, problems: Problems): void {
  const cuts = s.cuts ?? [];
  const lines = linesOf(cuts);
  const found: { at: Point; cuts: number[] }[] = [];
  lines.forEach((l, i) => {
    for (let j = 0; j < i; j++) {
      const at = meet(l, lines[j]!);
      if (!at || !nearShape(s, where(at))) continue;
      const known = found.find((f) => samePoint(f.at, at));
      if (!known) found.push({ at, cuts: [j, i] });
      else if (!known.cuts.includes(i)) known.cuts.push(i);
    }
  });
  found.forEach((f, k) => {
    const p = where(f.at);
    const [a, b] = f.cuts as [number, number];
    if (fromEdge(s, p) * u < hair && !onOutline(s, f.at))
      problems.push(`cuts[${b}]: meets cuts[${a}] a hair from the edge; meet on it or further in`);
    lines.forEach((l, i) => {
      if (f.cuts.includes(i) || side(l, f.at) === 0) return;
      const [c, d] = cuts[i]!.through.map((at) => units(at)) as [P, P];
      if (toLine(p, c, d) * u < hair)
        problems.push(
          `cuts[${i}]: passes a hair from where cuts[${a}] and cuts[${b}] meet; pass through it or keep clear of it`,
        );
    });
    for (let j = 0; j < k; j++) {
      const g = found[j]!;
      const q = where(g.at);
      if (Math.hypot(p.x - q.x, p.y - q.y) * u < hair)
        problems.push(
          `cuts[${b}]: crosses cuts[${a}] a hair from where cuts[${g.cuts[0]}] and cuts[${g.cuts[1]}] meet; meet at one point or further apart`,
        );
    }
  });
}

/** tagOnShape tells whether a cut's tag would cover the shape. */
function tagOnShape(s: CutsScene, lay: Layout, tag: Box): boolean {
  if (isRound(s)) {
    const r = roundOf(s);
    return toBox(lay.px([r.cx / 2, r.cy / 2]), tag) < (r.outer / 2) * lay.unit + 3;
  }
  return squaresOf(s).some(([c, r]) => {
    const a = lay.px([c, r]);
    const b = lay.px([c + 1, r + 1]);
    return gap(tag, { x0: a.x, y0: a.y, x1: b.x, y1: b.y }) < 3;
  });
}

/** Things lie on the shape, off the cuts and apart; tags cover nothing. */
function checkPlaces(s: CutsScene, lay: Layout, problems: Problems): void {
  const u = lay.unit;
  const things = s.things ?? [];
  const cuts = s.cuts ?? [];
  const has = squareKeys(s);
  const room = (0.45 * lay.size) / u;
  things.forEach((t, i) => {
    const path = `things[${i}].at`;
    const p = units(t.at);
    const over = isRound(s)
      ? Math.hypot(p.x - roundOf(s).cx / 2, p.y - roundOf(s).cy / 2) + room > roundOf(s).outer / 2
      : !has(Math.floor(p.x), Math.floor(p.y)) || fromEdge(s, p) < room;
    if (over)
      problems.push(`${path}: the thing would stand over the edge of the shape; move it in`);
    cuts.forEach((c, k) => {
      const [a, b] = c.through.map((at) => units(at)) as [P, P];
      if (toLine(p, a, b) * u < 0.55 * lay.size)
        problems.push(`${path}: the thing lies on cuts[${k}]; move it off the cut`);
    });
    for (let j = 0; j < i; j++) {
      const q = things[j]!.at;
      if (Math.hypot(p.x - q[0], p.y - q[1]) * u < 0.92 * lay.size)
        problems.push(`${path}: the thing overlaps things[${j}]`);
    }
  });
  lay.tags.forEach((tag, i) => {
    if (!tag) return;
    if (tagOnShape(s, lay, tag))
      problems.push(`cuts[${i}].label: its tag covers the shape; label the other end`);
    for (let j = 0; j < i; j++) {
      const other = lay.tags[j];
      if (other && gap(tag, other) < 3)
        problems.push(`cuts[${i}].label: its tag overlaps the tag of cuts[${j}]`);
    }
    lay.segments.forEach(([a, b], j) => {
      if (j !== i && boxToSegment(tag, a, b) < 3)
        problems.push(`cuts[${i}].label: its tag covers cuts[${j}]`);
    });
  });
}

// --- the drawing ------------------------------------------------------------------------------

function fillOf(s: CutsScene): string {
  const name = s.color ?? defaults[s.shape];
  return name === "white" ? "#ffffff" : mix(colors[name].fill, "#ffffff", 0.45);
}

function drawShape(pen: Pen, s: CutsScene, lay: Layout): void {
  const line = { stroke: ink, "stroke-width": outline, "stroke-linejoin": "round" } as const;
  if (isRound(s)) {
    const r = roundOf(s);
    const c = lay.px([r.cx / 2, r.cy / 2]);
    const circle = (radius: number) =>
      `M${n(c.x - radius)} ${n(c.y)}a${n(radius)} ${n(radius)} 0 1 0 ${n(2 * radius)} 0a${n(radius)} ${n(radius)} 0 1 0 ${n(-2 * radius)} 0Z`;
    const hole = r.inner > 0 ? circle((r.inner / 2) * lay.unit) : "";
    pen.el("path", {
      d: circle((r.outer / 2) * lay.unit) + hole,
      fill: fillOf(s),
      "fill-rule": "evenodd",
      ...line,
      class: "shape",
    });
    return;
  }
  const d = outlinePath(s, (at) => lay.px(at));
  pen.el("path", { d, fill: fillOf(s), "fill-rule": "evenodd", class: "shape" });
  if (s.grid) {
    const lines = innerSides(s)
      .map(([a, b]) => `M${n(lay.px(a).x)} ${n(lay.px(a).y)}L${n(lay.px(b).x)} ${n(lay.px(b).y)}`)
      .join("");
    pen.el("path", { d: lines, fill: "none", stroke: faint, "stroke-width": 1.5, class: "grid" });
  }
  pen.el("path", { d, fill: "none", ...line });
}

function drawCut(pen: Pen, cut: Cut, seg: [P, P]): void {
  const [a, b] = seg;
  pen.el("path", {
    d: `M${n(a.x)} ${n(a.y)}L${n(b.x)} ${n(b.y)}`,
    stroke: cut.color === undefined ? ink : colors[cut.color].fill,
    "stroke-width": cut.color === undefined ? 3 : 4,
    "stroke-linecap": "round",
    "stroke-dasharray": cut.dashed ? "10 7" : undefined,
    class: "cut",
  });
}

function drawTag(pen: Pen, box: Box, cut: Cut): void {
  pen.el("rect", {
    x: n(box.x0),
    y: n(box.y0),
    width: n(box.x1 - box.x0),
    height: n(box.y1 - box.y0),
    rx: 7,
    fill: "#ffffff",
    stroke: cut.color === undefined ? ink : colors[cut.color].fill,
    "stroke-width": 2,
    class: "label",
  });
  pen.text((box.x0 + box.x1) / 2, (box.y0 + box.y1) / 2, cut.label!, { size: 16 });
}

// --- the words --------------------------------------------------------------------------------

const said = (at: At) => pointIn(at, "en");

function sayCells(s: CutsScene): string {
  const rows = s.cells!.map((row, r) => {
    const runs: string[] = [];
    let start = -1;
    [...row].forEach((ch, c) => {
      if (ch === "#" && start < 0) start = c;
      if (ch === "#" && row[c + 1] !== "#") {
        runs.push(`${start} to ${c + 1}`);
        start = -1;
      }
    });
    return `between y = ${r} and y = ${r + 1}, from x = ${listOf(runs)}`;
  });
  return rows.join("; ");
}

function sayShape(s: CutsScene): string {
  const color = colors[s.color ?? defaults[s.shape]].word;
  if (s.shape === "circle") {
    const r = s.size as number;
    return `${color} circle of radius ${r}, its centre at ${said([r, r])}`;
  }
  if (s.shape === "ring") {
    const [outer, inner] = s.size as [number, number];
    return `${color} ring between circles of radius ${outer} and ${inner} about the centre ${said([outer, outer])}`;
  }
  const ruled = s.grid ? ", ruled into squares of side 1" : "";
  if (s.shape === "rectangle") {
    const [w, h] = s.size as [number, number];
    const what = w === h ? `square, ${w} by ${h}` : `rectangle, ${w} wide and ${h} high`;
    return `${color} ${what}, from ${said([0, 0])} to ${said([w, h])}${ruled}`;
  }
  return `${color} shape of ${squaresOf(s).length} squares of side 1${ruled}, row by row from the top: ${sayCells(s)}`;
}

function sayThings(things: readonly Lying[]): string {
  const groups: { thing: Thing; at: At[] }[] = [];
  for (const t of things) {
    const g = groups.find((x) => sameThing(x.thing, t.thing));
    if (g) g.at.push(t.at);
    else groups.push({ thing: t.thing, at: [t.at] });
  }
  return listOf(
    groups.map((g) =>
      g.at.length === 1
        ? `${article(wordOf(g.thing))} at ${said(g.at[0]!)}`
        : `${g.at.length} ${wordOf(g.thing, g.at.length)}, at ${listOf(g.at.map((at) => said(at)))}`,
    ),
  );
}

function sayCut(cut: Cut): string {
  const what = [
    cut.color === undefined ? "" : colors[cut.color].word,
    "cut",
    cut.label === undefined ? "" : cut.label === "?" ? "marked with a question mark" : cut.label,
  ]
    .filter((w) => w !== "")
    .join(" ");
  return `${article(what)} through ${said(cut.through[0])} and ${said(cut.through[1])}`;
}

function describeCuts(s: CutsScene): string {
  const out = [
    `${capital(article(sayShape(s)))}. A point (x, y) lies x to the right of the top left corner and y down from it.`,
  ];
  if (s.things) out.push(`On it: ${sayThings(s.things)}.`);
  const cuts = s.cuts ?? [];
  const made = cuts.filter((c) => !c.dashed);
  const planned = cuts.filter((c) => c.dashed);
  if (made.length > 0)
    out.push(
      `${made.length === 1 ? "One straight cut, along the whole line" : `${made.length} straight cuts, each along the whole line`} through two points: ${made.map((c) => sayCut(c)).join("; ")}.`,
    );
  if (planned.length > 0)
    out.push(
      `${planned.length === 1 ? "A cut not made yet, dashed" : `${planned.length} cuts not made yet, dashed`}: ${planned.map((c) => sayCut(c)).join("; ")}.`,
    );
  if (cuts.length === 0) out.push("No cuts are drawn.");
  return out.join(" ");
}

export const cuts: Kind = {
  kind: "cuts",
  members: ["kind", "shape", "size", "cells", "grid", "color", "things", "cuts"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    checkShape(scene, problems);
    if (problems.length > 0) return;
    checkCuts(scene, problems);
    checkThings(scene, problems);
    if (problems.length > 0) return;
    const s = scene as unknown as CutsScene;
    const lay = layout(s);
    checkEachCut(s, lay.unit, problems);
    if (problems.length > 0) return;
    checkPairs(lay, problems);
    checkCrossings(s, lay.unit, problems);
    checkPlaces(s, lay, problems);
  },
  draw(scene: Obj, pen: Pen) {
    const s = scene as unknown as CutsScene;
    const lay = layout(s);
    drawShape(pen, s, lay);
    for (const t of s.things ?? []) {
      const { x, y } = lay.px(t.at);
      pen.add('<g class="thing">');
      drawThing(pen, t.thing, x, y, lay.size);
      pen.add("</g>");
    }
    (s.cuts ?? []).forEach((c, i) => {
      drawCut(pen, c, lay.segments[i]!);
    });
    (s.cuts ?? []).forEach((c, i) => {
      const box = lay.tags[i];
      if (box) drawTag(pen, box, c);
    });
    return { width: lay.width, height: lay.height };
  },
  describe(scene: Obj) {
    return describeCuts(scene as unknown as CutsScene);
  },
};
