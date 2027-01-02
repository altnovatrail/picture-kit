import { int, isObj, list, type Obj, only, type Problems } from "../read.ts";
import { type ColorName, colorNames, isColor } from "../style.ts";
import { byCodeUnit, type P } from "../svg.ts";
import { along, decimal, distance, toLine } from "./plane-parts.ts";

// The figure of a scene of angles, built from its points, lines and shapes, and the chase of its
// angles: every line of the figure turns by an unknown amount from where it is drawn, and every
// mark — a size, a right angle, equal arcs, parallel arrows, equal ticks, a regular shape — says
// something of those turns. The marks are linear in them, so whether they settle an angle is a
// question of linear algebra, answered exactly, whatever the picture's scale.

/** A segment, by the names of its two ends. */
export type Ref = [string, string];
/** An angle at the middle point, between the rays to the first and the last. */
export type At = [string, string, string];
export type AngleMark = { at: At; label?: string; arcs?: number; right?: true };
export type Corners = { corners: string[]; color?: ColorName };
export type Regular = {
  regular: number;
  on: Ref;
  names?: (string | null)[];
  color?: ColorName;
};
export type Shape = Corners | Regular;
/** How long a segment is, its two lettered points on one drawn line: "4 m", or "?". */
export type LengthMark = { of: Ref; label: string };
export type AnglesScene = {
  kind: "angles";
  /** Squared paper behind the figure, a square a unit: every point stands at whole coordinates. */
  grid?: true;
  points: Record<string, [number, number]>;
  lines?: string[][];
  shapes?: Shape[];
  parallel?: Ref[][];
  equal?: Ref[][];
  angles?: AngleMark[];
  lengths?: LengthMark[];
};

/** A lettered point: a capital letter, maybe with a digit. */
export const lettered = /^[A-Z][0-9]?$/;
/** A point with no letter on the picture, which the scene names to build on it. */
const unlettered = /^[a-z][0-9]?$/;
/** The regular shapes, those whose angles are whole degrees. */
export const regulars = [3, 4, 5, 6, 8, 9, 10, 12] as const;
export const span = 40;
/** How many squares the paper of a scene with grid takes, across and down. */
export const paperSpan = { across: 16, down: 12 } as const;
const mostPoints = 20;
const mostCorners = 40;

/** The angle of each corner of a regular shape of n sides. */
export function cornerOf(n: number): number {
  return ((n - 2) * 180) / n;
}

// --- the figure -----------------------------------------------------------------------------

/** A straight line of the figure: the pieces drawn along it joined, its points in order along it. */
export type Line = { from: P; to: P; dir: number; points: string[] };
export type Figure = {
  /** Every point, in scene units: those of the scene, and the corners its shapes build. */
  at: Map<string, P>;
  shapes: { names: string[]; regular?: number; color?: ColorName }[];
  lines: Line[];
  /** How many pixels a unit of the scene takes. */
  unit: number;
  /** The squares of the paper behind it, counted from its left and top edges, with grid alone. */
  paper?: { across: number; down: number };
};

/** How near a point must be to a line, in pixels, to stand on it, and how far to stand clear. */
const onLine = 1.2;
const clearOf = 7;

/** unitOf is how many pixels a unit of the scene takes: the figure fits 500 × 330. */
export function unitOf(points: readonly P[]): number {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const w = Math.max(...xs) - Math.min(...xs);
  const h = Math.max(...ys) - Math.min(...ys);
  return Math.min(48, w > 0 ? 500 / w : 48, h > 0 ? 330 / h : 48);
}

/** The angle of the way from a to b on the picture, in degrees from the right, clockwise. */
export function heading(a: P, b: P): number {
  const d = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
  return d < 0 ? d + 360 : d;
}

/** wrap brings an angle in degrees into (-180, 180]. */
export function wrap(d: number): number {
  let r = d % 360;
  if (r > 180) r -= 360;
  if (r <= -180) r += 360;
  return r;
}

/** The corners of a regular shape built on the way from a to b, going round clockwise. */
export function regularCorners(a: P, b: P, n: number): P[] {
  const turn = (2 * Math.PI) / n;
  const out = [a, b];
  for (let k = 2; k < n; k++) {
    const p = out[k - 1]!;
    const q = out[k - 2]!;
    const dx = p.x - q.x;
    const dy = p.y - q.y;
    out.push({
      x: p.x + dx * Math.cos(turn) - dy * Math.sin(turn),
      y: p.y + dx * Math.sin(turn) + dy * Math.cos(turn),
    });
  }
  return out;
}

const say1 = (v: number) => String(Math.round(v * 100) / 100);

function readPoints(scene: Obj, problems: Problems): Map<string, P> {
  const at = new Map<string, P>();
  if (!isObj(scene.points)) {
    problems.push('points: must be the points by their names, as {"A": [0, 0], "B": [6, 0]}');
    return at;
  }
  const names = Object.keys(scene.points);
  if (names.length < 2) problems.push("points: must hold at least 2");
  if (names.length > mostPoints) problems.push(`points: must hold at most ${mostPoints}`);
  for (const name of names) {
    const path = `points.${name}`;
    if (!lettered.test(name) && !unlettered.test(name)) {
      problems.push(
        `${path}: a name is a capital letter, maybe with a digit, as "A" or "B1", or a small one for a point with no letter, as "p"`,
      );
      continue;
    }
    const v = scene.points[name];
    if (!Array.isArray(v) || v.length !== 2) {
      problems.push(`${path}: must be [x, y], two numbers`);
      continue;
    }
    const before = problems.length;
    const read = (k: 0 | 1, most: number) =>
      scene.grid === true
        ? int(v[k], `${path}[${k}]`, problems, 0, most)
        : decimal(v[k], `${path}[${k}]`, problems, 0, span, 2);
    const x = read(0, paperSpan.across);
    const y = read(1, paperSpan.down);
    if (problems.length === before) at.set(name, { x, y });
  }
  return at;
}

function nameOf(value: unknown, at: Map<string, P>, path: string, problems: Problems): boolean {
  if (typeof value !== "string" || !at.has(value)) {
    problems.push(`${path}: must name a point of the figure`);
    return false;
  }
  return true;
}

function readShape(
  sh: unknown,
  i: number,
  at: Map<string, P>,
  shapes: Figure["shapes"],
  problems: Problems,
  grid: boolean,
): void {
  const path = `shapes[${i}]`;
  if (!isObj(sh)) {
    problems.push(
      `${path}: must be a shape, as {"corners": ["A", "B", "C"]} or {"regular": 5, "on": ["A", "B"]}`,
    );
    return;
  }
  if (sh.color !== undefined && !isColor(sh.color))
    problems.push(`${path}.color: must be a colour: ${colorNames.join(", ")}`);
  const color = isColor(sh.color) ? { color: sh.color } : {};
  if (sh.regular === undefined) {
    only(sh, ["corners", "color"], path, problems, "a shape of corners");
    const before = problems.length;
    const corners = list(sh.corners, `${path}.corners`, problems, 3, 8);
    corners.forEach((c, k) => {
      nameOf(c, at, `${path}.corners[${k}]`, problems);
    });
    if (new Set(corners).size < corners.length)
      problems.push(`${path}.corners: names a corner twice`);
    if (problems.length === before) shapes.push({ names: corners as string[], ...color });
    return;
  }
  only(sh, ["regular", "on", "names", "color"], path, problems, "a regular shape");
  const before = problems.length;
  const n = int(sh.regular, `${path}.regular`, problems, 3, 12);
  if (problems.length === before && !(regulars as readonly number[]).includes(n))
    problems.push(
      `${path}.regular: must be one of ${regulars.join(", ")}, whose angles are whole degrees`,
    );
  if (problems.length === before && grid && n !== 4)
    problems.push(
      `${path}.regular: on squared paper must be 4; the corners of another regular shape stand off the crossings of its lines`,
    );
  const on = list(sh.on, `${path}.on`, problems, 2, 2);
  on.forEach((c, k) => {
    nameOf(c, at, `${path}.on[${k}]`, problems);
  });
  if (on.length === 2 && on[0] === on[1]) problems.push(`${path}.on: two different points`);
  const names =
    sh.names === undefined ? undefined : list(sh.names, `${path}.names`, problems, 0, 10);
  if (names && problems.length === before && names.length !== n - 2)
    problems.push(
      `${path}.names: one name for each corner after the two of on, ${n - 2}; null for a corner with no name`,
    );
  names?.forEach((name, k) => {
    if (
      name !== null &&
      (typeof name !== "string" || !(lettered.test(name) || unlettered.test(name)))
    )
      problems.push(`${path}.names[${k}]: must be a name, as "C", or null`);
  });
  if (problems.length > before) return;
  let corners = regularCorners(at.get(on[0] as string)!, at.get(on[1] as string)!, n);
  if (grid) {
    corners = corners.map((p) => ({ x: Math.round(p.x), y: Math.round(p.y) }));
    if (
      corners.some((p) => Math.min(p.x, p.y) < 0 || p.x > paperSpan.across || p.y > paperSpan.down)
    )
      problems.push(
        `${path}: a corner falls off the paper, ${paperSpan.across} squares across and ${paperSpan.down} down at most`,
      );
  }
  const out = [on[0] as string, on[1] as string];
  for (let k = 2; k < n; k++) {
    const p = corners[k]!;
    const name = (names?.[k - 2] ?? null) as string | null;
    const there = [...at.entries()].find(([, q]) => distance(p, q) < 0.02);
    if (name === null) {
      const id = there ? there[0] : `#${i}.${k}`;
      if (!there) at.set(id, p);
      out.push(id);
      continue;
    }
    const had = at.get(name);
    if (had && distance(had, p) >= 0.02)
      problems.push(
        `${path}.names[${k - 2}]: ${name} stands at [${say1(had.x)}, ${say1(had.y)}], but the shape's corner falls at [${say1(p.x)}, ${say1(p.y)}]`,
      );
    else if (!had && there && !there[0].startsWith("#"))
      problems.push(`${path}.names[${k - 2}]: the corner falls on ${there[0]}; name it so`);
    else if (!had) at.set(name, p);
    out.push(name);
  }
  if (problems.length > before) return;
  shapes.push({ names: out, regular: n, ...color });
}

type Piece = { a: string; b: string };

/** joinPieces merges the pieces that lie along one straight line and touch into lines. */
function joinPieces(at: Map<string, P>, pieces: Piece[], near: number): Line[] {
  const parent = pieces.map((_, i) => i);
  const root = (i: number): number => {
    let r = i;
    while (parent[r] !== r) r = parent[r]!;
    return r;
  };
  const collinear = (p: Piece, q: Piece) => {
    const [a, b, c, d] = [at.get(p.a)!, at.get(p.b)!, at.get(q.a)!, at.get(q.b)!];
    if (toLine(c, a, b) > near || toLine(d, a, b) > near) return false;
    const len = distance(a, b);
    const t0 = along(c, a, b);
    const t1 = along(d, a, b);
    return Math.max(Math.min(t0, t1), 0) * len <= Math.min(Math.max(t0, t1), 1) * len + near;
  };
  for (let i = 0; i < pieces.length; i++)
    for (let j = 0; j < i; j++)
      if (root(i) !== root(j) && collinear(pieces[i]!, pieces[j]!)) parent[root(i)] = root(j);
  const groups = new Map<number, Piece[]>();
  pieces.forEach((p, i) => {
    groups.set(root(i), [...(groups.get(root(i)) ?? []), p]);
  });
  const lines: Line[] = [];
  for (const group of groups.values()) {
    const ends = group.flatMap((p) => [at.get(p.a)!, at.get(p.b)!]);
    let from = ends[0]!;
    let to = ends[1]!;
    for (const p of ends)
      for (const q of ends) if (distance(p, q) > distance(from, to)) [from, to] = [p, q];
    // A line runs from left to right, or downward when it stands upright.
    if (to.x < from.x - 1e-9 || (Math.abs(to.x - from.x) <= 1e-9 && to.y < from.y))
      [from, to] = [to, from];
    lines.push({ from, to, dir: heading(from, to) % 180, points: [] });
  }
  for (const line of lines) {
    const len = distance(line.from, line.to);
    const on = [...at.entries()].filter(
      ([, p]) =>
        toLine(p, line.from, line.to) <= near &&
        along(p, line.from, line.to) * len >= -near &&
        along(p, line.from, line.to) * len <= len + near,
    );
    on.sort((p, q) => along(p[1], line.from, line.to) - along(q[1], line.from, line.to));
    line.points = on.map(([name]) => name);
  }
  return lines;
}

/**
 * figureOf builds the figure of a scene: its points, the corners its regular shapes build, its
 * shapes, and its lines, the pieces drawn along one straight line joined. What is wrong is a
 * problem with its path; the figure is undefined then.
 */
export function figureOf(scene: Obj, problems: Problems): Figure | undefined {
  const before = problems.length;
  const at = readPoints(scene, problems);
  if (problems.length > before) return undefined;
  const shapes: Figure["shapes"] = [];
  if (scene.shapes !== undefined)
    list(scene.shapes, "shapes", problems, 1, 10).forEach((sh, i) => {
      readShape(sh, i, at, shapes, problems, scene.grid === true);
    });
  const throughs: string[][] = [];
  if (scene.lines !== undefined)
    list(scene.lines, "lines", problems, 1, 12).forEach((l, i) => {
      const path = `lines[${i}]`;
      const names = list(l, path, problems, 2, 6);
      const ok = names.every((c, k) => nameOf(c, at, `${path}[${k}]`, problems));
      if (new Set(names).size < names.length) problems.push(`${path}: names a point twice`);
      else if (ok && names.length >= 2) throughs.push(names as string[]);
    });
  if (problems.length > before) return undefined;
  if (at.size > mostCorners)
    problems.push(`shapes: the figure has ${at.size} points; at most ${mostCorners}`);
  if (throughs.length === 0 && shapes.length === 0 && scene.grid !== true)
    problems.push("lines: a figure draws lines, shapes or both");
  if (problems.length > before) return undefined;
  const paper = scene.grid === true ? paperOf([...at.values()]) : undefined;
  const unit = unitOf(
    paper
      ? [
          { x: 0, y: 0 },
          { x: paper.across, y: paper.down },
        ]
      : [...at.values()],
  );
  // On the paper's crossings a point is on a line exactly, or off it.
  const near = paper ? 1e-6 : onLine / unit;
  // The points of a line stand on it, in their order.
  throughs.forEach((names, i) => {
    const a = at.get(names[0]!)!;
    const b = at.get(names[names.length - 1]!)!;
    let last = 0;
    names.forEach((name, k) => {
      const p = at.get(name)!;
      if (k === 0 || k === names.length - 1) return;
      const t = along(p, a, b);
      if (toLine(p, a, b) > near)
        problems.push(
          `lines[${i}][${k}]: ${name} is not on the straight line from ${names[0]} to ${names[names.length - 1]}`,
        );
      else if (t <= last || t >= 1)
        problems.push(`lines[${i}][${k}]: ${name} is out of order along the line`);
      last = t;
    });
  });
  if (problems.length > before) return undefined;
  const pieces: Piece[] = [
    ...throughs.flatMap((names) => names.slice(1).map((b, k) => ({ a: names[k]!, b }))),
    ...shapes.flatMap((s) => s.names.map((a, k) => ({ a, b: s.names[(k + 1) % s.names.length]! }))),
  ];
  const lines = joinPieces(at, pieces, near);
  return { at, shapes, lines, unit, ...(paper ? { paper } : {}) };
}

/** paperOf is the paper behind points: from 0, 0 to the farthest of them, a square more where the first stand off its edge. */
function paperOf(points: readonly P[]): { across: number; down: number } {
  const reach = (vs: number[], most: number) =>
    Math.max(1, Math.min(most, Math.max(...vs) + Math.min(1, ...vs)));
  return {
    across: reach(
      points.map((p) => p.x),
      paperSpan.across,
    ),
    down: reach(
      points.map((p) => p.y),
      paperSpan.down,
    ),
  };
}

/**
 * checkFigure refuses what would draw badly or read two ways: points too close to tell apart, a
 * point that nearly touches a line it is not on, a piece too short to see.
 */
export function checkFigure(fig: Figure, problems: Problems): void {
  const named = [...fig.at.entries()];
  const where = (name: string) => (name.startsWith("#") ? "a corner of a shape" : name);
  for (let i = 0; i < named.length; i++)
    for (let j = 0; j < i; j++) {
      const gap = distance(named[i]![1], named[j]![1]) * fig.unit;
      if (gap < 16)
        problems.push(
          `points: ${where(named[j]![0])} and ${where(named[i]![0])} stand ${Math.round(gap)} px apart; keep points at least 16 px apart`,
        );
    }
  for (const line of fig.lines) {
    for (const [name, p] of named) {
      if (line.points.includes(name)) continue;
      const len = distance(line.from, line.to);
      const t = along(p, line.from, line.to) * len;
      const off = toLine(p, line.from, line.to) * fig.unit;
      if (t > 0 && t < len && off < clearOf)
        problems.push(
          `points.${name}: stands ${Math.round(off)} px from the line through ${line.points.filter((q) => !q.startsWith("#")).join(", ") || "corners of a shape"}; put it on the line or at least ${clearOf} px off it`,
        );
    }
    if (distance(line.from, line.to) * fig.unit < 24)
      problems.push(`lines: the line through ${line.points.join(", ")} is too short to draw`);
  }
}

/** lineOf finds the line through two points, if one is drawn. */
export function lineOf(fig: Figure, a: string, b: string): number {
  return fig.lines.findIndex((l) => l.points.includes(a) && l.points.includes(b));
}

/** rayOf is the way from a point along its line toward another, as drawn, in degrees. */
export function rayOf(fig: Figure, line: number, from: string, toward: string): number {
  const l = fig.lines[line]!;
  const ahead = l.points.indexOf(toward) > l.points.indexOf(from);
  return ahead ? heading(l.from, l.to) : (heading(l.from, l.to) + 180) % 360;
}

// --- the chase --------------------------------------------------------------------------------

/**
 * An angle in terms of the turns of the lines: its size as drawn, base, and how much each turn
 * adds to it, c; a letter of a label is a variable too.
 */
export type Expr = { c: Map<string, number>; base: number };

/** angleOf is an angle as drawn, with the lines of its rays; undefined when no ray is drawn. */
export function angleOf(
  fig: Figure,
  [a, o, b]: At,
): { drawn: number; expr: Expr; lines: [number, number] } | undefined {
  const la = lineOf(fig, o, a);
  const lb = lineOf(fig, o, b);
  if (la < 0 || lb < 0 || a === o || b === o) return undefined;
  const d = wrap(rayOf(fig, lb, o, b) - rayOf(fig, la, o, a));
  const sign = d >= 0 ? 1 : -1;
  const c = new Map<string, number>();
  if (la !== lb) {
    c.set(`L${lb}`, sign);
    c.set(`L${la}`, -sign);
  }
  return { drawn: Math.abs(d), expr: { c, base: Math.abs(d) }, lines: [la, lb] };
}

const tiny = 1e-9;

/** A system of linear equations, Σ c·v = k, kept reduced: each row solved for its own variable. */
export class System {
  private readonly rows: { pivot: string; c: Map<string, number>; k: number }[] = [];

  /** reduce writes an expression in the free variables alone. */
  reduce(expr: Expr): Expr {
    const c = new Map(expr.c);
    let base = expr.base;
    for (const row of this.rows) {
      const f = c.get(row.pivot) ?? 0;
      if (Math.abs(f) < tiny) continue;
      base += f * row.k;
      for (const [v, w] of row.c) c.set(v, (c.get(v) ?? 0) - f * w);
    }
    for (const [v, w] of [...c]) if (Math.abs(w) < tiny) c.delete(v);
    return { c, base };
  }

  /**
   * add takes the equation that expr equals value. It says how far the equation is off when it
   * contradicts those before it, and 0 when it agrees with them or says something new.
   */
  add(expr: Expr, value: number): number {
    const r = this.reduce(expr);
    const k = value - r.base;
    if (r.c.size === 0) return Math.abs(k) < 1e-6 ? 0 : k;
    const vars = [...r.c.keys()].sort((a, b) => byCodeUnit(a, b));
    let pivot = vars[0]!;
    for (const v of vars) if (Math.abs(r.c.get(v)!) > Math.abs(r.c.get(pivot)!) + tiny) pivot = v;
    const f = r.c.get(pivot)!;
    const row = { pivot, c: new Map([...r.c].map(([v, w]) => [v, w / f])), k: k / f };
    for (const other of this.rows) {
      const g = other.c.get(pivot) ?? 0;
      if (Math.abs(g) < tiny) continue;
      for (const [v, w] of row.c) other.c.set(v, (other.c.get(v) ?? 0) - g * w);
      other.k -= g * row.k;
      for (const [v, w] of [...other.c]) if (Math.abs(w) < tiny) other.c.delete(v);
    }
    this.rows.push(row);
    return 0;
  }

  /** value is what the equations make an expression, undefined when they leave it open. */
  value(expr: Expr): number | undefined {
    const r = this.reduce(expr);
    return r.c.size === 0 ? r.base : undefined;
  }
}

export const minus = (a: Expr, b: Expr): Expr => {
  const c = new Map(a.c);
  for (const [v, w] of b.c) c.set(v, (c.get(v) ?? 0) - w);
  return { c, base: a.base - b.base };
};

/** A label's meaning: a size in degrees, a question mark, or k times a letter plus some degrees. */
export type Meaning =
  { degrees: number } | { ask: true } | { letter: string; times: number; plus: number };

export function meaningOf(label: string): Meaning | undefined {
  if (label === "?") return { ask: true };
  const size = /^(\d{1,3}(?:\.\d)?)°$/.exec(label);
  if (size) {
    const d = Number(size[1]);
    return d > 0 && d < 180 ? { degrees: d } : undefined;
  }
  const m = /^([1-9]?)([a-z])(?:([+-])(\d{1,3})°)?$/.exec(label);
  if (!m) return undefined;
  const plus = m[4] === undefined ? 0 : Number(m[4]) * (m[3] === "-" ? -1 : 1);
  return { letter: m[2]!, times: m[1] === "" ? 1 : Number(m[1]), plus };
}

/** A fact of the chase: what it says, in words, and the path of the mark that says it. */
type Fact = { path: string; expr: Expr; value: number; says: string };

/** The facts that the shapes and the marks of a figure state, the sizes of labels last. */
export function factsOf(scene: AnglesScene, fig: Figure): Fact[] {
  const facts: Fact[] = [];
  fig.shapes.forEach((sh, i) => {
    if (sh.regular === undefined) return;
    const k = sh.names.length;
    const each = cornerOf(sh.regular);
    sh.names.forEach((v, j) => {
      const angle = angleOf(fig, [sh.names[(j + k - 1) % k]!, v, sh.names[(j + 1) % k]!]);
      if (angle)
        facts.push({
          path: `shapes[${i}]`,
          expr: angle.expr,
          value: each,
          says: `a corner of a regular shape of ${sh.regular} sides is ${each}°`,
        });
    });
  });
  (scene.parallel ?? []).forEach((group, g) => {
    const lines = group.map((s) => lineOf(fig, s[0], s[1]));
    lines.forEach((l, j) => {
      if (j === 0) return;
      const d = wrap(2 * (fig.lines[lines[0]!]!.dir - fig.lines[l]!.dir)) / 2;
      facts.push({
        path: `parallel[${g}]`,
        expr: {
          c: new Map([
            [`L${l}`, 1],
            [`L${lines[0]}`, -1],
          ]),
          base: 0,
        },
        value: d,
        says: "the lines are parallel",
      });
    });
  });
  for (const [x, y, z] of isosceles(scene, fig)) {
    const one = angleOf(fig, [x, y, z]);
    const two = angleOf(fig, [x, z, y]);
    if (one && two)
      facts.push({
        path: "equal",
        expr: minus(one.expr, two.expr),
        value: 0,
        says: `the angles at ${y} and ${z} of a triangle with ${x}${y} = ${x}${z} are equal`,
      });
  }
  const marks = scene.angles ?? [];
  const firstOf = new Map<number, number>();
  marks.forEach((m, i) => {
    const angle = angleOf(fig, m.at);
    if (!angle) return;
    const path = `angles[${i}]`;
    if (m.right) facts.push({ path, expr: angle.expr, value: 90, says: "a right angle" });
    const arcs = m.arcs ?? 1;
    if (arcs >= 2) {
      const first = firstOf.get(arcs);
      if (first === undefined) firstOf.set(arcs, i);
      else {
        const other = angleOf(fig, marks[first]!.at)!;
        facts.push({
          path,
          expr: minus(angle.expr, other.expr),
          value: 0,
          says: `angles with ${arcs} arcs are equal`,
        });
      }
    }
  });
  marks.forEach((m, i) => {
    const angle = angleOf(fig, m.at);
    const meaning = m.label === undefined ? undefined : meaningOf(m.label);
    if (!angle || !meaning || "ask" in meaning) return;
    const path = `angles[${i}].label`;
    if ("degrees" in meaning)
      facts.push({ path, expr: angle.expr, value: meaning.degrees, says: m.label! });
    else {
      const c = new Map(angle.expr.c);
      c.set(meaning.letter, (c.get(meaning.letter) ?? 0) - meaning.times);
      facts.push({ path, expr: { c, base: angle.expr.base }, value: meaning.plus, says: m.label! });
    }
  });
  return facts;
}

/**
 * isosceles lists the triangles whose two sides from one corner the marks make equal — ticks, or
 * the sides of regular shapes, which are all equal, and equal to every side they share — and
 * whose third side is drawn: [x, y, z] for the corner x and the sides xy and xz.
 */
export function isosceles(scene: AnglesScene, fig: Figure): At[] {
  const key = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
  const parent = new Map<string, string>();
  const root = (k: string): string => {
    let r = k;
    while (parent.has(r) && parent.get(r) !== r) r = parent.get(r)!;
    return r;
  };
  const join = (a: string, b: string) => {
    if (!parent.has(a)) parent.set(a, a);
    if (!parent.has(b)) parent.set(b, b);
    const ra = root(a);
    const rb = root(b);
    if (ra !== rb) parent.set(byCodeUnit(ra, rb) < 0 ? rb : ra, byCodeUnit(ra, rb) < 0 ? ra : rb);
  };
  for (const group of scene.equal ?? [])
    for (const s of group) join(key(group[0]![0], group[0]![1]), key(s[0], s[1]));
  for (const sh of fig.shapes) {
    if (sh.regular === undefined) continue;
    const k = sh.names.length;
    sh.names.forEach((a, j) => {
      join(key(sh.names[0]!, sh.names[1]!), key(a, sh.names[(j + 1) % k]!));
    });
  }
  const segs = [...parent.keys()].sort((a, b) => byCodeUnit(a, b));
  const out: At[] = [];
  for (let i = 0; i < segs.length; i++)
    for (let j = i + 1; j < segs.length; j++) {
      if (root(segs[i]!) !== root(segs[j]!)) continue;
      const [a, b] = segs[i]!.split("|") as [string, string];
      const [c, d] = segs[j]!.split("|") as [string, string];
      const x = [a, b].find((p) => p === c || p === d);
      if (x === undefined) continue;
      const y = a === x ? b : a;
      const z = c === x ? d : c;
      const third = lineOf(fig, y, z);
      if (third < 0 || fig.lines[third]!.points.includes(x)) continue;
      out.push([x, y, z]);
    }
  return out;
}

/** The chase of a figure's angles: the system of its facts, and the first fact that broke it. */
export type Chase = {
  system: System;
  broken?: { fact: Fact; off: number };
};

export function chase(scene: AnglesScene, fig: Figure): Chase {
  const system = new System();
  for (const fact of factsOf(scene, fig)) {
    const off = system.add(fact.expr, fact.value);
    if (off !== 0) return { system, broken: { fact, off } };
  }
  return { system };
}

/** The letters the labels of a scene use, in the order they first appear. */
export function lettersOf(scene: AnglesScene): string[] {
  const out: string[] = [];
  for (const m of scene.angles ?? []) {
    const meaning = m.label === undefined ? undefined : meaningOf(m.label);
    if (meaning && "letter" in meaning && !out.includes(meaning.letter)) out.push(meaning.letter);
  }
  return out;
}

/** The degrees of a size, as the words and the solver say them: at most two decimals. */
export function degrees(v: number): number {
  const r = Math.round(v * 100) / 100;
  return Object.is(r, -0) ? 0 : r;
}

// --- reading the marks ---------------------------------------------------------------------

/** checkRef reads a segment [a, b] whose ends are lettered points on one drawn line. */
export function checkRef(
  value: unknown,
  fig: Figure,
  path: string,
  problems: Problems,
): Ref | undefined {
  if (!Array.isArray(value) || value.length !== 2) {
    problems.push(`${path}: must be a segment, two points, as ["A", "B"]`);
    return undefined;
  }
  const before = problems.length;
  value.forEach((v, k) => {
    if (typeof v !== "string" || !fig.at.has(v) || !lettered.test(v))
      problems.push(`${path}[${k}]: must name a lettered point of the figure`);
  });
  if (problems.length > before) return undefined;
  const [a, b] = value as Ref;
  if (a === b || lineOf(fig, a, b) < 0) {
    problems.push(`${path}: no drawn line joins ${a} and ${b}`);
    return undefined;
  }
  return [a, b];
}

/** checkAt reads an angle [a, o, b] of lettered points, with a drawn ray from o to each. */
export function checkAt(
  value: unknown,
  fig: Figure,
  path: string,
  problems: Problems,
): At | undefined {
  if (!Array.isArray(value) || value.length !== 3) {
    problems.push(
      `${path}: must be an angle, three points with its corner in the middle, as ["A", "O", "B"]`,
    );
    return undefined;
  }
  const before = problems.length;
  value.forEach((v, k) => {
    if (typeof v !== "string" || !fig.at.has(v) || !lettered.test(v))
      problems.push(`${path}[${k}]: must name a lettered point of the figure`);
  });
  if (problems.length > before) return undefined;
  const [a, o, b] = value as At;
  for (const p of [a, b])
    if (p === o || lineOf(fig, o, p) < 0) {
      problems.push(`${path}: no drawn line joins ${o} and ${p}`);
      return undefined;
    }
  const angle = angleOf(fig, [a, o, b])!;
  if (angle.lines[0] === angle.lines[1]) {
    problems.push(`${path}: ${a}, ${o} and ${b} lie on one line; mark only angles under 180°`);
    return undefined;
  }
  const least = fig.paper ? 7 : 15;
  if (angle.drawn < least) {
    problems.push(
      `${path}: the angle is drawn ${degrees(angle.drawn)}°, too thin to mark; draw it at least ${least}°`,
    );
    return undefined;
  }
  return [a, o, b];
}
