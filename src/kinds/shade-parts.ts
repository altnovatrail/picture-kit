import { isObj, largestNumber, list, type Obj, only, type Problems, text } from "../read.ts";
import { colorNames, isColor } from "../style.ts";
import type { P } from "../svg.ts";
import {
  add,
  decimal,
  div,
  isZero,
  mul,
  neg,
  ofDecimal,
  one,
  type Rat,
  rat,
  same,
  sayRat,
  sign,
  sub,
  toNumber,
  zero,
} from "./exact.ts";
import {
  covered,
  crossing,
  edgesOf,
  inside,
  lerp,
  meet,
  overlap,
  toSegment,
} from "./plane-parts.ts";

// The exact numbers of shaded figures. A scene of shade lives in one field of numbers a + b√d,
// d 3 — enough for squares, rectangles, triangles, equilateral triangles, hexagons and turns of
// 30° — or 2, for turns of 45°; rational numbers are the numbers with no root. An area adds π
// as a symbol: r + s√d + pπ.

/** F is a number a + b√d of the scene's field. */
export type F = { readonly a: Rat; readonly b: Rat };
/** Pt is a point, x to the right and y down, in the scene's units. */
export type Pt = { readonly x: F; readonly y: F };
/** Amount is an exact area or length: r + s√d + pπ. */
export type Amount = { readonly r: Rat; readonly s: Rat; readonly p: Rat };

export const fOf = (a: Rat, b: Rat = zero): F => ({ a, b });
export const fZero: F = fOf(zero);
export const fAdd = (x: F, y: F): F => fOf(add(x.a, y.a), add(x.b, y.b));
export const fSub = (x: F, y: F): F => fOf(sub(x.a, y.a), sub(x.b, y.b));
export const fScale = (x: F, k: Rat): F => fOf(mul(x.a, k), mul(x.b, k));
export const fIsZero = (x: F): boolean => isZero(x.a) && isZero(x.b);
export const fSame = (x: F, y: F): boolean => same(x.a, y.a) && same(x.b, y.b);
export const fMul = (d: number, x: F, y: F): F =>
  fOf(add(mul(x.a, y.a), mul(mul(x.b, y.b), rat(d))), add(mul(x.a, y.b), mul(x.b, y.a)));
/** fDiv divides by a number that is not 0, by the conjugate: 1 / (a + b√d) = (a − b√d) / (a² − b²d). */
export function fDiv(d: number, x: F, y: F): F {
  const den = sub(mul(y.a, y.a), mul(mul(y.b, y.b), rat(d)));
  return fMul(d, x, fOf(div(y.a, den), div(neg(y.b), den)));
}
export const fNumber = (d: number, x: F): number => toNumber(x.a) + toNumber(x.b) * Math.sqrt(d);

/** fSign is the sign of a + b√d, exactly: when a and b differ in sign, a² against b²d decides. */
export function fSign(d: number, x: F): number {
  const sa = sign(x.a);
  const sb = sign(x.b);
  if (sb === 0 || sa === sb) return sa || sb;
  if (sa === 0) return sb;
  const a2 = mul(x.a, x.a);
  const b2d = mul(mul(x.b, x.b), rat(d));
  return a2.n * b2d.d > b2d.n * a2.d ? sa : sb;
}

export const ptOf = (x: F, y: F): Pt => ({ x, y });
export const ptSub = (p: Pt, q: Pt): Pt => ptOf(fSub(p.x, q.x), fSub(p.y, q.y));
export const ptSame = (p: Pt, q: Pt): boolean => fSame(p.x, q.x) && fSame(p.y, q.y);
/** cross is the cross product of two vectors: 0 when they lie along one line. */
export const cross = (d: number, u: Pt, v: Pt): F => fSub(fMul(d, u.x, v.y), fMul(d, u.y, v.x));
export const dotF = (d: number, u: Pt, v: Pt): F => fAdd(fMul(d, u.x, v.x), fMul(d, u.y, v.y));
/** between is the point a fraction t of the way from p to q. */
export const between = (p: Pt, q: Pt, t: Rat): Pt =>
  ptOf(fAdd(p.x, fScale(fSub(q.x, p.x), t)), fAdd(p.y, fScale(fSub(q.y, p.y), t)));
export const floatOf = (d: number, p: Pt) => ({ x: fNumber(d, p.x), y: fNumber(d, p.y) });

/** meetOf is where the lines through p, q and through r, s cross, or undefined when they are parallel. */
export function meetOf(d: number, p: Pt, q: Pt, r: Pt, s: Pt): Pt | undefined {
  const u = ptSub(q, p);
  const v = ptSub(s, r);
  const den = cross(d, u, v);
  if (fIsZero(den)) return undefined;
  const t = fDiv(d, cross(d, ptSub(r, p), v), den);
  return ptOf(fAdd(p.x, fMul(d, u.x, t)), fAdd(p.y, fMul(d, u.y, t)));
}

/** onSegment tells whether r lies on the segment from p to q, its ends included. */
export function onSegment(d: number, p: Pt, q: Pt, r: Pt): boolean {
  const u = ptSub(q, p);
  const w = ptSub(r, p);
  if (!fIsZero(cross(d, u, w))) return false;
  const t = dotF(d, u, w);
  return fSign(d, t) >= 0 && fSign(d, fSub(dotF(d, u, u), t)) >= 0;
}

// --- turns ------------------------------------------------------------------------------------

/** cosSin is cos and sin of a turn of a whole number of steps, exactly, in the field. */
export function cosSin(d: number, degrees: number): [F, F] {
  const half = rat(1, 2);
  const root = fOf(zero, half);
  const table: Record<number, [F, F]> =
    d === 2
      ? {
          0: [fOf(one), fZero],
          45: [root, root],
          90: [fZero, fOf(one)],
        }
      : {
          0: [fOf(one), fZero],
          30: [root, fOf(half)],
          60: [fOf(half), root],
          90: [fZero, fOf(one)],
        };
  const turn = ((degrees % 360) + 360) % 360;
  const quarter = Math.floor(turn / 90);
  const [c, s] = table[turn - quarter * 90]!;
  const neg1 = (x: F) => fScale(x, rat(-1));
  // Each quarter turn takes (c, s) to (−s, c).
  return [
    [c, s],
    [neg1(s), c],
    [neg1(c), neg1(s)],
    [s, neg1(c)],
  ][quarter] as [F, F];
}

/** rotate turns a vector by degrees, clockwise on the page, where y points down. */
export function rotate(d: number, v: Pt, degrees: number): Pt {
  const [c, s] = cosSin(d, degrees);
  return ptOf(fSub(fMul(d, v.x, c), fMul(d, v.y, s)), fAdd(fMul(d, v.x, s), fMul(d, v.y, c)));
}

export type Way = "clockwise" | "anticlockwise";

/** The square of the cosine of every turn of whole steps of 30° or of 45°, by the degrees past a half turn. */
const cosine2: Record<number, Rat> = {
  0: one,
  30: rat(3, 4),
  45: rat(1, 2),
  60: rat(1, 4),
  90: zero,
  120: rat(1, 4),
  135: rat(1, 2),
  150: rat(3, 4),
};

/**
 * wholeTurn is the turn from vector u to vector v, known nearly in degrees,
 * when it is a whole number of steps of 30° or of 45°, whichever root the
 * field holds: the square of its cosine, exact in the field, proves it.
 */
export function wholeTurn(d: number, u: Pt, v: Pt, nearly: number): number | undefined {
  const degrees = [30, 45]
    .map((step) => Math.round(nearly / step) * step)
    .find((whole) => Math.abs(whole - nearly) < 1e-6);
  if (degrees === undefined) return undefined;
  const dot = dotF(d, u, v);
  const all = fMul(d, dotF(d, u, u), dotF(d, v, v));
  const want = cosine2[((degrees % 180) + 180) % 180]!;
  return fSame(fMul(d, dot, dot), fScale(all, want)) ? degrees : undefined;
}

/**
 * nearTurn is the turn, in degrees and nearly, from p to q round o the way given — above 0 clockwise
 * on the page, below anticlockwise, a whole circle when q is p.
 */
export function nearTurn(d: number, o: Pt, p: Pt, q: Pt, way: Way): number {
  const fu = floatOf(d, ptSub(p, o));
  const fv = floatOf(d, ptSub(q, o));
  const raw = Math.atan2(fv.y, fv.x) - Math.atan2(fu.y, fu.x);
  const full = 2 * Math.PI;
  let turn = ((raw % full) + full) % full;
  if (turn < 1e-9) turn = full;
  if (way === "anticlockwise") turn -= full;
  return (turn * 180) / Math.PI;
}

/** turnOf is nearTurn exactly, undefined unless it is a whole number of steps of 30° or of 45°. */
export const turnOf = (d: number, o: Pt, p: Pt, q: Pt, way: Way): number | undefined =>
  wholeTurn(d, ptSub(p, o), ptSub(q, o), nearTurn(d, o, p, q, way));

/** shortWay is the way round o from p to q that turns less, or undefined for a half turn or none. */
export function shortWay(d: number, o: Pt, p: Pt, q: Pt): Way | undefined {
  const turn = cross(d, ptSub(p, o), ptSub(q, o));
  const s = fSign(d, turn);
  if (s === 0) return undefined;
  return s > 0 ? "clockwise" : "anticlockwise";
}

// --- pieces, areas and lengths -----------------------------------------------------------------

/**
 * A piece of a boundary: straight from one point to the next, or along an arc round o by degrees,
 * exact, but for a loose arc: one that turns by no whole steps of 30° or 45°, its degrees nearly.
 */
export type Piece = {
  from: Pt;
  to: Pt;
  arc?: { o: Pt; r2: F; degrees: number; loose?: boolean };
};

const half = rat(1, 2);

/**
 * The turn of a loose arc of a circle of radius squared r2: nearly, in degrees, and exactly, as the
 * vector a radius pointing right turns to, of any length.
 */
type Loose = { r2: Rat; degrees: number; to: Pt };

/**
 * Sweep is an area still being added up: what is exact of it, and the turns of its loose arcs, each
 * of which adds r2 · degrees / 360 times π.
 */
export type Sweep = { exact: Amount; loose: readonly Loose[] };

/** sweepOf adds sweeps, each taken as many times as its sign says: 1, or -1 to take it off. */
export function sweepOf(parts: readonly (readonly [1 | -1, Sweep])[]): Sweep {
  let exact = noAmount;
  const loose: Loose[] = [];
  for (const [times, part] of parts) {
    exact = times > 0 ? addAmount(exact, part.exact) : subAmount(exact, part.exact);
    for (const l of part.loose)
      loose.push(
        times > 0
          ? l
          : { r2: l.r2, degrees: -l.degrees, to: ptOf(l.to.x, fScale(l.to.y, rat(-1))) },
      );
  }
  return { exact, loose };
}

/** sweepNumber is an area still being added up, nearly. */
export const sweepNumber = (d: number, s: Sweep): number =>
  s.loose.reduce(
    (sum, l) => sum + (toNumber(l.r2) * l.degrees * Math.PI) / 360,
    amountNumber(d, s.exact),
  );

/**
 * settled is the amount an area comes to: the turns of its loose arcs of each radius add up to whole
 * steps of 30° or 45°, as those of the moons on a triangle's sides do, proved exactly by turning one
 * vector by them all; undefined where those of some radius do not.
 */
export function settled(d: number, s: Sweep): Amount | undefined {
  let sum = s.exact;
  const radii = new Map<string, { r2: Rat; degrees: number; to: Pt }>();
  for (const l of s.loose) {
    const key = sayRat(l.r2);
    const now = radii.get(key) ?? { r2: l.r2, degrees: 0, to: right };
    const to = ptOf(
      fSub(fMul(d, now.to.x, l.to.x), fMul(d, now.to.y, l.to.y)),
      fAdd(fMul(d, now.to.x, l.to.y), fMul(d, now.to.y, l.to.x)),
    );
    radii.set(key, { r2: l.r2, degrees: now.degrees + l.degrees, to });
  }
  for (const { r2, degrees, to } of radii.values()) {
    const whole = wholeTurn(d, right, to, degrees);
    if (whole === undefined) return undefined;
    sum = addAmount(sum, amountOf(zero, zero, mul(r2, rat(whole, 360))));
  }
  return sum;
}

const right: Pt = ptOf(fOf(one), fZero);

/**
 * swept is the signed area a piece sweeps, by Green's theorem: half the
 * integral of x dy − y dx along it. Along a whole boundary the pieces add up
 * to the area inside, above 0 when the boundary runs clockwise on the page.
 */
export function swept(d: number, piece: Piece): Sweep {
  const { from: a, to: b, arc } = piece;
  const exact = (f: F, p = zero): Amount => amountOf(f.a, f.b, p);
  if (!arc)
    return {
      exact: exact(fScale(fSub(fMul(d, a.x, b.y), fMul(d, b.x, a.y)), half)),
      loose: [],
    };
  const { o, r2, degrees } = arc;
  const lines = fScale(fAdd(fMul(d, o.x, fSub(b.y, a.y)), fMul(d, o.y, fSub(a.x, b.x))), half);
  if (!arc.loose) return { exact: exact(lines, mul(r2.a, rat(degrees, 360))), loose: [] };
  const [u, v] = [ptSub(a, o), ptSub(b, o)];
  const to = ptOf(dotF(d, u, v), cross(d, u, v));
  return { exact: exact(lines), loose: [{ r2: r2.a, degrees, to }] };
}

/** areaOf is the area a closed boundary holds, never below 0. */
export function areaOf(d: number, pieces: readonly Piece[]): Sweep {
  const area = sweepOf(pieces.map((piece) => [1, swept(d, piece)]));
  return sweepNumber(d, area) < 0 ? sweepOf([[-1, area]]) : area;
}

export const amountOf = (r: Rat, s: Rat = zero, p: Rat = zero): Amount => ({ r, s, p });
export const noAmount: Amount = amountOf(zero);
export const addAmount = (x: Amount, y: Amount): Amount =>
  amountOf(add(x.r, y.r), add(x.s, y.s), add(x.p, y.p));
export const subAmount = (x: Amount, y: Amount): Amount =>
  amountOf(sub(x.r, y.r), sub(x.s, y.s), sub(x.p, y.p));
export const scaleAmount = (x: Amount, k: Rat): Amount =>
  amountOf(mul(x.r, k), mul(x.s, k), mul(x.p, k));
export const sameAmount = (x: Amount, y: Amount): boolean =>
  same(x.r, y.r) && same(x.s, y.s) && same(x.p, y.p);
export const amountNumber = (d: number, x: Amount): number =>
  toNumber(x.r) + toNumber(x.s) * Math.sqrt(d) + toNumber(x.p) * Math.PI;
export const isZeroAmount = (x: Amount): boolean => isZero(x.r) && isZero(x.s) && isZero(x.p);
/** plain tells whether an amount is a number with no root and no π. */
export const plain = (x: Amount): boolean => isZero(x.s) && isZero(x.p);

/** ratSqrt is the square root of a fraction when it is a fraction itself. */
export function ratSqrt(x: Rat): Rat | undefined {
  if (x.n < 0n) return undefined;
  const root = (v: bigint) => {
    if (v < 2n) return v;
    let r = BigInt(Math.floor(Math.sqrt(Number(v))));
    while (r * r > v) r--;
    while ((r + 1n) * (r + 1n) <= v) r++;
    return r;
  };
  const n = root(x.n);
  const d = root(x.d);
  return n * n === x.n && d * d === x.d ? rat(n, d) : undefined;
}

/** sqrtF is the square root of a field number when it is k or k√d, k a fraction; else undefined. */
export function sqrtF(d: number, x: F): F | undefined {
  if (!isZero(x.b)) return undefined;
  const plainRoot = ratSqrt(x.a);
  if (plainRoot) return fOf(plainRoot);
  const rooted = ratSqrt(div(x.a, rat(d)));
  return rooted ? fOf(zero, rooted) : undefined;
}

export const length2 = (d: number, p: Pt, q: Pt): F => {
  const v = ptSub(q, p);
  return dotF(d, v, v);
};

/**
 * pieceLength is how long a piece is, exactly: a segment k or k√d long, an
 * arc of a circle of a whole or fractional radius; undefined otherwise.
 */
export function pieceLength(d: number, piece: Piece): Amount | undefined {
  if (!piece.arc) {
    const root = sqrtF(d, length2(d, piece.from, piece.to));
    return root ? amountOf(root.a, root.b) : undefined;
  }
  const r = isZero(piece.arc.r2.b) ? ratSqrt(piece.arc.r2.a) : undefined;
  return r && !piece.arc.loose
    ? amountOf(zero, zero, mul(r, rat(Math.abs(piece.arc.degrees), 180)))
    : undefined;
}

// --- writing an amount ------------------------------------------------------------------------

/** sayNumber writes a fraction as a decimal of at most 2 places when it is one, else as a/b. */
export function sayNumber(x: Rat): string {
  return decimal(x, 2) ? String(Number((x.n * 100n) / x.d) / 100) : sayRat(x);
}

/** term writes a coefficient with its symbol: "3π", "π/4", "9π/4", "√3", "2√3/3". */
function term(k: Rat, symbol: string): string {
  const n = k.n < 0n ? -k.n : k.n;
  const top = n === 1n ? symbol : `${n}${symbol}`;
  return k.d === 1n ? top : `${top}/${k.d}`;
}

/**
 * sayAmount writes an amount the one way the kind writes it: the number,
 * then the root, then π, each term that is above 0 before those below it,
 * joined by " + " and " - ": "16 - 4π", "4π - 8", "9√3/4", "π/4", "0". A fraction
 * of a figure writes its number as a fraction, "3/8", not "0.375".
 */
export function sayAmount(x: Amount, d: number, fraction = false): string {
  const terms: { k: Rat; text: string }[] = [];
  const size = x.r.n < 0n ? neg(x.r) : x.r;
  if (!isZero(x.r)) terms.push({ k: x.r, text: fraction ? sayRat(size) : sayNumber(size) });
  if (!isZero(x.s)) terms.push({ k: x.s, text: term(x.s, `√${d}`) });
  if (!isZero(x.p)) terms.push({ k: x.p, text: term(x.p, "π") });
  if (terms.length === 0) return "0";
  const ordered = [...terms.filter((t) => t.k.n > 0n), ...terms.filter((t) => t.k.n < 0n)];
  return ordered
    .map((t, i) => {
      const minus = t.k.n < 0n;
      if (i === 0) return minus ? `-${t.text}` : t.text;
      return `${minus ? " - " : " + "}${t.text}`;
    })
    .join("");
}

/** onPage writes an amount for the picture, with a true minus sign. */
export const onPage = (words: string): string => words.replace(/-/g, "−");

const termPattern = /^(\d+(?:\.\d+)?)?(√(\d))?(π)?(?:\/(\d+))?$/;

/**
 * readAmount reads an amount written as sayAmount writes it, or near it: a
 * minus sign or a hyphen, spaces or none. It gives undefined for anything
 * else, or for a root other than the field's.
 */
export function readAmount(words: string, d: number): Amount | undefined {
  const text = words.replace(/−/g, "-").replace(/\s+/g, "");
  if (text === "") return undefined;
  const parts = text.match(/[+-]?[^+-]+/g) ?? [];
  if (parts.join("") !== text) return undefined;
  let out = noAmount;
  for (const part of parts) {
    const minus = part.startsWith("-");
    const m = termPattern.exec(part.replace(/^[+-]/, ""));
    if (!m || (!m[1] && !m[2] && !m[4]) || (m[2] && m[4])) return undefined;
    if (m[3] && Number(m[3]) !== d) return undefined;
    const [whole, fraction = ""] = (m[1] ?? "1").split(".");
    let k = rat(BigInt(`${whole}${fraction}`), 10n ** BigInt(fraction.length));
    if (m[5]) k = div(k, rat(BigInt(m[5])));
    if (minus) k = neg(k);
    const symbol = m[2] ? "s" : m[4] ? "p" : "r";
    out = addAmount(
      out,
      amountOf(symbol === "r" ? k : zero, symbol === "s" ? k : zero, symbol === "p" ? k : zero),
    );
  }
  return out;
}

/**
 * ratioOf is the fraction one amount is of another, when it is an amount
 * too: over a number, over a multiple of the root, or over a multiple of π
 * when the top has π alone; else undefined.
 */
export function ratioOf(top: Amount, bottom: Amount, d: number): Amount | undefined {
  if (plain(bottom)) return scaleAmount(top, div(one, bottom.r));
  if (isZero(bottom.r) && isZero(bottom.p)) {
    // (r + s√d + pπ) / (k√d) is s/k + r√d/(kd), when there is no π.
    if (!isZero(top.p)) return undefined;
    return amountOf(div(top.s, bottom.s), div(top.r, mul(bottom.s, rat(d))));
  }
  if (isZero(bottom.r) && isZero(bottom.s) && isZero(top.r) && isZero(top.s))
    return amountOf(div(top.p, bottom.p));
  return undefined;
}

/** numberWith gives an amount as a number with π taken as pi: undefined while it holds a root. */
export function numberWith(x: Amount, pi: Rat): Rat | undefined {
  return isZero(x.s) ? add(x.r, mul(x.p, pi)) : undefined;
}

// Reading a scene of shade into its figure: every point exact in the scene's field, every
// boundary a list of pieces, every area and length exact; and the checks that need the figure
// whole — regions inside the frame and apart, labels that agree.

/** A number of a scene: a number with at most 2 decimals, or a fraction written "p/q". */
export type Num = number | string;
export type FrameDef =
  | { square: number }
  | { rectangle: [number, number] }
  | { triangle: [number, number]; apex?: Num }
  | { equilateral: number }
  | { hexagon: number }
  | { circle: number }
  | { polygon: [Num, Num][] };
/**
 * A point the scene names: at x, y; a fraction at of the way along the
 * segment on, half way when at is left out; where two lines meet; or on the
 * circle round around, of a radius or through a point, at angle degrees,
 * anticlockwise from the right, as in maths.
 */
export type PointDef = {
  name: string;
  xy?: [Num, Num];
  on?: [string, string];
  at?: Num;
  meet?: [[string, string], [string, string]];
  around?: string;
  angle?: number;
  radius?: Num;
  through?: string;
};
/** A step of a boundary: straight to a point, or along an arc round a centre to a point. */
export type Step = string | { arc: string; to: string; way?: Way };
export type CurveDef = {
  line?: [string, string];
  polygon?: string[];
  circle?: string;
  arc?: string;
  radius?: Num;
  through?: string;
  from?: string;
  to?: string;
  way?: Way;
  dashed?: boolean;
};
export type RegionDef = { path: Step[]; holes?: Step[][]; color?: string; label?: number | string };
export type LengthDef = { from: string; to: string; label?: number | string; ticks?: number };
export type ShadeScene = {
  kind: "shade";
  frame: FrameDef;
  sheet?: boolean;
  points?: PointDef[];
  curves?: CurveDef[];
  regions: RegionDef[];
  lengths?: LengthDef[];
  letters?: boolean | string[];
  unit?: string;
};

export const shapes = [
  "square",
  "rectangle",
  "triangle",
  "equilateral",
  "hexagon",
  "circle",
  "polygon",
] as const;
export type Shape = (typeof shapes)[number];
export const ways = ["clockwise", "anticlockwise"] as const;

/** The most named points: a mesh of 5 by 5 takes the corners, 16 on its sides and some inside. */
export const mostPoints = 24;
export const mostCurves = 10;
export const mostRegions = 10;
export const mostLengths = 8;
const largestSize = largestNumber;
/** How near two lines count as touching. */
const near = 1e-7;
export const pointName = /^[A-Z][0-9]?$/;

/** The figure a scene builds: the points by name, every boundary, every area and length exact. */
export type Figure = {
  d: number;
  shape: Shape;
  /** sheet is whether the frame is a sheet of paper that is not drawn. */
  sheet: boolean;
  points: Map<string, Pt>;
  corners: string[];
  frame: Piece[];
  frameArea: Amount;
  curves: { pieces: Piece[]; dashed: boolean }[];
  /** Each region: sweep, its area as it adds up with others, and area, undefined where loose arcs leave it no amount. */
  regions: { outer: Piece[]; holes: Piece[][]; sweep: Sweep; area: Amount | undefined }[];
  lengths: { from: Pt; to: Pt; length: Amount | undefined }[];
};

export const shapeOf = (frame: FrameDef): Shape =>
  shapes.find((k) => (frame as Obj)[k] !== undefined)!;

// --- reading numbers --------------------------------------------------------------------------

/** numOf reads a number of a scene, exactly, above 0 and at most most. */
export function numOf(value: unknown, path: string, problems: Problems, most = largestSize): Rat {
  if (typeof value === "string") {
    const m = /^(\d+)\/(\d+)$/.exec(value);
    if (!m || BigInt(m[2]!) === 0n) {
      problems.push(`${path}: a fraction is written "p/q", as "1/3"`);
      return rat(1);
    }
    const r = rat(BigInt(m[1]!), BigInt(m[2]!));
    if (r.n === 0n || r.n > BigInt(most) * r.d)
      problems.push(`${path}: must be above 0, at most ${most}`);
    return r;
  }
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0 || value > most) {
    problems.push(`${path}: must be a number above 0, at most ${most}, or a fraction "p/q"`);
    return rat(1);
  }
  if (Math.abs(value * 100 - Math.round(value * 100)) > 1e-9) {
    problems.push(`${path}: at most 2 decimal places; write a fraction as "p/q"`);
    return rat(1);
  }
  return ofDecimal(value);
}

/** fractionOf reads a fraction strictly between 0 and 1. */
function fractionOf(value: unknown, path: string, problems: Problems): Rat {
  const before = problems.length;
  const r = numOf(value, path, problems, 1);
  if (problems.length === before && r.n >= r.d) problems.push(`${path}: must be below 1`);
  return r;
}

/** apexOf reads where a triangle's top stands along its base: 0 above C, 1 above B. */
export function apexOf(value: unknown, problems: Problems): Rat {
  if (value === 0 || (typeof value === "string" && /^0\/[1-9]\d*$/.test(value))) return zero;
  const found: Problems = [];
  const r = numOf(value, "frame.apex", found, 1);
  if (found.length > 0)
    problems.push(
      'frame.apex: must be from 0, above C, to 1, above B, a number or a fraction "p/q"',
    );
  return r;
}

// --- the frame --------------------------------------------------------------------------------

const f = (r: Rat): F => fOf(r);
const p2 = (x: Rat, y: Rat): Pt => ptOf(f(x), f(y));

/** polygonOf reads the corners of a shape of straight sides, in their order round it. */
function polygonOf(value: unknown, problems: Problems): Pt[] {
  const at = "frame.polygon";
  const before = problems.length;
  const corners = list(value, at, problems, 3, 8).map((c, i): Pt => {
    const path = `${at}[${i}]`;
    if (!Array.isArray(c) || c.length !== 2) {
      problems.push(`${path}: must be a corner, as [4, 0]`);
      return p2(zero, zero);
    }
    const [x, y] = c.map((v, k) => (v === 0 ? zero : numOf(v, `${path}[${k}]`, problems)));
    return p2(x!, y!);
  });
  if (problems.length > before) return corners;
  for (const axis of ["x", "y"] as const)
    if (!corners.some((c) => fIsZero(c[axis])))
      problems.push(`${at}: the least ${axis} of the corners must be 0`);
  const n = corners.length;
  corners.forEach((c, i) => {
    const next = corners[(i + 1) % n]!;
    if (ptSame(c, next)) problems.push(`${at}[${(i + 1) % n}]: stands on the corner before it`);
    else if (fIsZero(cross(3, ptSub(next, c), ptSub(corners[(i + 2) % n]!, next))))
      problems.push(
        `${at}[${(i + 1) % n}]: lies on one line with its neighbours, so it is no corner`,
      );
  });
  if (
    problems.length === before &&
    crossing(
      corners.map((c) => floatOf(3, c)),
      near,
    )
  )
    problems.push(
      `${at}: two sides cross or touch; give the corners in their order round the shape`,
    );
  return corners;
}

function frameOf(
  frame: unknown,
  problems: Problems,
): { corners: [string, Pt][]; centre?: Pt; pieces: Piece[]; d?: number } | undefined {
  if (!isObj(frame)) {
    problems.push('frame: must be a frame, as {"square": 8}');
    return undefined;
  }
  const keys = shapes.filter((k) => frame[k] !== undefined);
  if (keys.length !== 1) {
    problems.push(`frame: must name one shape: ${shapes.join(", ")}`);
    return undefined;
  }
  const shape = keys[0]!;
  only(frame, shape === "triangle" ? ["triangle", "apex"] : [shape], "frame", problems);
  const before = problems.length;
  const at = `frame.${shape}`;
  const pair = (): [Rat, Rat] => {
    const v = frame[shape];
    if (!Array.isArray(v) || v.length !== 2) {
      problems.push(`${at}: must be [width, height]`);
      return [rat(1), rat(1)];
    }
    return [numOf(v[0], `${at}[0]`, problems), numOf(v[1], `${at}[1]`, problems)];
  };
  const half = rat(1, 2);
  const mulR = (a: Rat, b: Rat) => rat(a.n * b.n, a.d * b.d);
  const polygon = (corners: [string, Pt][]) =>
    corners.map(([, p], i) => ({ from: p, to: corners[(i + 1) % corners.length]![1] }));
  const names = (k: number) => "ABCDEFGH".slice(0, k).split("");
  let out: { corners: [string, Pt][]; centre?: Pt; pieces: Piece[]; d?: number };
  if (shape === "square" || shape === "rectangle") {
    const side = shape === "square" ? numOf(frame.square, at, problems) : undefined;
    const [w, h] = side ? [side, side] : pair();
    const pts = [p2(zero, zero), p2(w, zero), p2(w, h), p2(zero, h)];
    const corners = names(4).map((n, i): [string, Pt] => [n, pts[i]!]);
    out = { corners, centre: p2(mulR(w, half), mulR(h, half)), pieces: polygon(corners) };
  } else if (shape === "triangle") {
    const [b, h] = pair();
    const apex = frame.apex === undefined ? half : apexOf(frame.apex, problems);
    const pts = [p2(mulR(b, apex), zero), p2(b, h), p2(zero, h)];
    const corners = names(3).map((n, i): [string, Pt] => [n, pts[i]!]);
    out = { corners, pieces: polygon(corners) };
  } else if (shape === "equilateral" || shape === "hexagon") {
    const a = numOf(frame[shape], at, problems);
    const h = fOf(zero, mulR(a, half));
    const x = (k: Rat) => f(mulR(a, k));
    const pts =
      shape === "equilateral"
        ? [ptOf(x(half), f(zero)), ptOf(x(rat(1)), h), ptOf(f(zero), h)]
        : [
            ptOf(x(half), f(zero)),
            ptOf(x(rat(3, 2)), f(zero)),
            ptOf(x(rat(2)), h),
            ptOf(x(rat(3, 2)), fScale(h, rat(2))),
            ptOf(x(half), fScale(h, rat(2))),
            ptOf(f(zero), h),
          ];
    const corners = names(pts.length).map((n, i): [string, Pt] => [n, pts[i]!]);
    const centre =
      shape === "equilateral" ? ptOf(x(half), fOf(zero, mulR(a, rat(1, 3)))) : ptOf(x(rat(1)), h);
    out = { corners, centre, pieces: polygon(corners), d: 3 };
  } else if (shape === "polygon") {
    const pts = polygonOf(frame.polygon, problems);
    const corners = names(pts.length).map((n, i): [string, Pt] => [n, pts[i]!]);
    out = { corners, pieces: polygon(corners) };
  } else {
    const r = numOf(frame.circle, at, problems);
    const o = p2(r, r);
    const start = p2(mulR(r, rat(2)), r);
    out = {
      corners: [],
      centre: o,
      pieces: [{ from: start, to: start, arc: { o, r2: f(mulR(r, r)), degrees: 360 } }],
    };
  }
  return problems.length > before ? undefined : out;
}

// --- the points -------------------------------------------------------------------------------

/** needs is the root a scene's turns need, 2 or 3, or undefined when they need none. */
function needs(s: ShadeScene, problems: Problems): number | undefined {
  const roots = new Set<number>();
  const shape = shapeOf(s.frame);
  if (shape === "equilateral" || shape === "hexagon") roots.add(3);
  (s.points ?? []).forEach((p, k) => {
    if (!isObj(p) || p.angle === undefined) return;
    if (
      typeof p.angle !== "number" ||
      !Number.isInteger(p.angle) ||
      p.angle < 0 ||
      p.angle >= 360
    ) {
      problems.push(`points[${k}].angle: must be a whole number of degrees from 0 to 359`);
      return;
    }
    if (p.angle % 90 === 0) return;
    if (p.angle % 30 === 0) roots.add(3);
    else if (p.angle % 45 === 0) roots.add(2);
    else problems.push(`points[${k}].angle: must be a multiple of 30° or of 45°`);
  });
  if (roots.size > 1)
    problems.push(
      "points: turns of 45° need √2 and turns of 30° or this frame need √3; a figure takes one of them",
    );
  return roots.size === 1 ? [...roots][0] : undefined;
}

function refPoint(
  pts: Map<string, Pt>,
  name: unknown,
  path: string,
  problems: Problems,
): Pt | undefined {
  if (typeof name !== "string" || !pts.has(name)) {
    problems.push(`${path}: must name a corner or a point named before it`);
    return undefined;
  }
  return pts.get(name);
}

function refPair(
  pts: Map<string, Pt>,
  value: unknown,
  path: string,
  problems: Problems,
): [Pt, Pt] | undefined {
  if (!Array.isArray(value) || value.length !== 2) {
    problems.push(`${path}: must be two points, as ["A", "B"]`);
    return undefined;
  }
  const a = refPoint(pts, value[0], `${path}[0]`, problems);
  const b = refPoint(pts, value[1], `${path}[1]`, problems);
  if (!a || !b) return undefined;
  if (ptSame(a, b)) {
    problems.push(`${path}: names one point twice`);
    return undefined;
  }
  return [a, b];
}

/** circleOf reads a circle's radius squared, from a radius or from a point it passes through. */
function circleOf(
  d: number,
  pts: Map<string, Pt>,
  o: Pt,
  c: Obj,
  path: string,
  problems: Problems,
): F | undefined {
  if ((c.radius === undefined) === (c.through === undefined)) {
    problems.push(`${path}: give radius or through, one of them`);
    return undefined;
  }
  if (c.radius !== undefined) {
    const r = numOf(c.radius, `${path}.radius`, problems);
    return f(rat(r.n * r.n, r.d * r.d));
  }
  const q = refPoint(pts, c.through, `${path}.through`, problems);
  if (!q) return undefined;
  const r2 = length2(d, o, q);
  if (fIsZero(r2)) {
    problems.push(`${path}.through: is the centre itself`);
    return undefined;
  }
  if (!fIsZero(fOf(zero, r2.b))) {
    problems.push(`${path}.through: the radius squared must be a number with no root`);
    return undefined;
  }
  return r2;
}

function readPoints(s: ShadeScene, d: number, pts: Map<string, Pt>, problems: Problems): void {
  if (s.points === undefined) return;
  list(s.points, "points", problems, 1, mostPoints).forEach((value, k) => {
    const path = `points[${k}]`;
    if (!isObj(value)) {
      problems.push(`${path}: must be a point, as {"name": "M", "on": ["A", "B"]}`);
      return;
    }
    only(
      value,
      ["name", "xy", "on", "at", "meet", "around", "angle", "radius", "through"],
      path,
      problems,
    );
    const name = value.name;
    if (typeof name !== "string" || !pointName.test(name)) {
      problems.push(`${path}.name: must be a capital letter, maybe with a digit, as "M" or "P1"`);
      return;
    }
    if (pts.has(name)) {
      problems.push(`${path}.name: ${name} names a corner or another point already`);
      return;
    }
    const ways = ["xy", "on", "meet", "around"].filter((key) => value[key] !== undefined);
    if (ways.length !== 1) {
      problems.push(`${path}: give one of xy, on, meet and around`);
      return;
    }
    const before = problems.length;
    let at: Pt | undefined;
    if (value.xy !== undefined) {
      if (!Array.isArray(value.xy) || value.xy.length !== 2)
        problems.push(`${path}.xy: must be [x, y]`);
      else {
        const read = (v: unknown, p: string) =>
          v === 0 ? zero : numOf(v, p, problems, largestSize);
        at = p2(read(value.xy[0], `${path}.xy[0]`), read(value.xy[1], `${path}.xy[1]`));
      }
    } else if (value.on !== undefined) {
      const ends = refPair(pts, value.on, `${path}.on`, problems);
      const t = value.at === undefined ? rat(1, 2) : fractionOf(value.at, `${path}.at`, problems);
      if (ends) at = between(ends[0], ends[1], t);
    } else if (value.meet !== undefined) {
      if (!Array.isArray(value.meet) || value.meet.length !== 2)
        problems.push(`${path}.meet: must be two lines, as [["A", "C"], ["B", "D"]]`);
      else {
        const a = refPair(pts, value.meet[0], `${path}.meet[0]`, problems);
        const b = refPair(pts, value.meet[1], `${path}.meet[1]`, problems);
        if (a && b) {
          at = meetOf(d, a[0], a[1], b[0], b[1]);
          if (!at) problems.push(`${path}.meet: the two lines never meet`);
        }
      }
    } else {
      const o = refPoint(pts, value.around, `${path}.around`, problems);
      if (typeof value.angle !== "number")
        problems.push(`${path}.angle: give the angle in degrees`);
      const r2 = o ? circleOf(d, pts, o, value, path, problems) : undefined;
      if (o && r2 && typeof value.angle === "number" && problems.length === before) {
        // A radius along the angle: the field's turn of the radius pointing right; y points down.
        const r = Math.sqrt(fNumber(d, r2));
        const right = ptOf(f(rootOf(r2) ?? zero), f(zero));
        const turned = rotate(d, right, -value.angle);
        at = ptOf(fAdd(o.x, turned.x), fAdd(o.y, turned.y));
        if (!rootOf(r2))
          problems.push(
            `${path}: a point at an angle needs a radius that is a number, not ${r.toFixed(2)}`,
          );
      }
    }
    if (at && problems.length === before) {
      if (value.at !== undefined && value.on === undefined)
        problems.push(`${path}.at: goes with on`);
      pts.set(name, at);
    }
  });
}

/** rootOf is the radius of a circle from its radius squared, when it is a fraction. */
const rootOf = (r2: F): Rat | undefined => (isZero(r2.b) ? ratSqrt(r2.a) : undefined);

// --- boundaries -------------------------------------------------------------------------------

/** arcPiece builds a piece along the circle round o from a to b, the way given or the short way. */
function arcPiece(
  d: number,
  o: Pt,
  a: Pt,
  b: Pt,
  way: unknown,
  path: string,
  problems: Problems,
): Piece | undefined {
  if (way !== undefined && !(ways as readonly unknown[]).includes(way)) {
    problems.push(`${path}.way: must be clockwise or anticlockwise`);
    return undefined;
  }
  const r2 = length2(d, o, a);
  if (fIsZero(r2)) {
    problems.push(`${path}: starts at its own centre`);
    return undefined;
  }
  if (!fSame(r2, length2(d, o, b))) {
    problems.push(`${path}: its two ends are not the same distance from the centre`);
    return undefined;
  }
  if (!fIsZero(fOf(zero, r2.b))) {
    problems.push(`${path}: the radius squared must be a number with no root`);
    return undefined;
  }
  const w = (way as Way | undefined) ?? shortWay(d, o, a, b);
  if (!w) {
    problems.push(`${path}.way: a half or a whole turn needs its way, clockwise or anticlockwise`);
    return undefined;
  }
  const degrees = turnOf(d, o, a, b, w);
  const arc =
    degrees === undefined
      ? { o, r2, degrees: nearTurn(d, o, a, b, w), loose: true }
      : { o, r2, degrees };
  return { from: a, to: b, arc };
}

/** wayOf builds a way from its steps: straight to a point, or along an arc to it. */
export function wayOf(
  d: number,
  pts: Map<string, Pt>,
  steps: unknown,
  path: string,
  problems: Problems,
  most: number,
): { first: Pt; here: Pt; pieces: Piece[] } | undefined {
  const before = problems.length;
  const items = list(steps, path, problems, 2, most);
  if (problems.length > before) return undefined;
  const first = refPoint(pts, items[0], `${path}[0]`, problems);
  if (!first) return undefined;
  const pieces: Piece[] = [];
  let here = first;
  items.slice(1).forEach((step, i) => {
    const at = `${path}[${i + 1}]`;
    if (typeof step === "string") {
      const next = refPoint(pts, step, at, problems);
      if (!next) return;
      if (ptSame(next, here)) problems.push(`${at}: is where the boundary already stands`);
      else pieces.push({ from: here, to: next });
      here = next;
      return;
    }
    if (!isObj(step)) {
      problems.push(`${at}: must be a point, or an arc as {"arc": "O", "to": "B"}`);
      return;
    }
    only(step, ["arc", "to", "way"], at, problems);
    const o = refPoint(pts, step.arc, `${at}.arc`, problems);
    const next = refPoint(pts, step.to, `${at}.to`, problems);
    if (!o || !next) return;
    const piece = arcPiece(d, o, here, next, step.way, at, problems);
    if (piece) pieces.push(piece);
    here = next;
  });
  return problems.length > before ? undefined : { first, here, pieces };
}

/** boundaryOf builds a closed boundary from its steps: a way, and straight back to its start. */
function boundaryOf(
  d: number,
  pts: Map<string, Pt>,
  steps: unknown,
  path: string,
  problems: Problems,
): Piece[] | undefined {
  const way = wayOf(d, pts, steps, path, problems, 24);
  if (!way) return undefined;
  const { first, here, pieces } = way;
  if (!ptSame(here, first)) pieces.push({ from: here, to: first });
  if (pieces.length < 3 && pieces.every((p) => !p.arc)) {
    problems.push(`${path}: a boundary goes round at least three points or along an arc`);
    return undefined;
  }
  return pieces;
}

// --- floats, for the checks the eye makes -------------------------------------------------------

const gridStep = 5;

/**
 * polyline is a boundary as points, its arcs cut at every 5° of the page and at the points of cuts
 * that lie on them, so that arcs shared by two regions give the same points, one part of the other too.
 */
export function polyline(d: number, pieces: readonly Piece[], cuts: readonly Pt[] = []): P[] {
  const out: P[] = [];
  for (const piece of pieces) {
    const a = floatOf(d, piece.from);
    out.push(a);
    if (!piece.arc) continue;
    const o = floatOf(d, piece.arc.o);
    const r = Math.sqrt(fNumber(d, piece.arc.r2));
    const start = (Math.atan2(a.y - o.y, a.x - o.x) * 180) / Math.PI;
    const end = start + piece.arc.degrees;
    const up = piece.arc.degrees > 0;
    const places: { at: number; p: P }[] = [];
    let g = up ? Math.floor(start / gridStep + 1e-9) + 1 : Math.ceil(start / gridStep - 1e-9) - 1;
    while (up ? g * gridStep < end - 1e-9 : g * gridStep > end + 1e-9) {
      const t = (g * gridStep * Math.PI) / 180;
      places.push({ at: g * gridStep, p: { x: o.x + r * Math.cos(t), y: o.y + r * Math.sin(t) } });
      g += up ? 1 : -1;
    }
    const grid = places.length;
    for (const cut of cuts) {
      if (!fSame(length2(d, piece.arc.o, cut), piece.arc.r2)) continue;
      const p = floatOf(d, cut);
      const turned = (Math.atan2(p.y - o.y, p.x - o.x) * 180) / Math.PI - start;
      const at = start + (up ? (turned + 720) % 360 : -((720 - turned) % 360));
      const within = up
        ? at > start + 1e-6 && at < end - 1e-6
        : at < start - 1e-6 && at > end + 1e-6;
      if (within && !places.some((q) => Math.abs(q.at - at) < 1e-6)) places.push({ at, p });
    }
    if (places.length > grid) places.sort((a, b) => (up ? a.at - b.at : b.at - a.at));
    out.push(...places.map((place) => place.p));
  }
  return out;
}

function onOrInside(p: P, polygon: readonly P[]): boolean {
  if (inside(p, polygon)) return true;
  return polygon.some((a, i) => toSegment(p, a, polygon[(i + 1) % polygon.length]!) < 1e-6);
}

/**
 * leaves tells whether a side between two points of a shape, both in it, runs out of the shape
 * between them, as one past a corner that bends in: its parts between the shape's sides tell.
 */
function leaves(p: P, q: P, polygon: readonly P[]): boolean {
  const cuts = [0, 1];
  for (const [a, b] of edgesOf(polygon)) {
    const m = meet(p, q, a, b, 1e-9);
    if (m.how === "point") cuts.push(m.s);
    else if (m.how === "along") cuts.push(m.from, m.to);
  }
  cuts.sort((x, y) => x - y);
  return cuts.some(
    (c, i) =>
      i > 0 && c - cuts[i - 1]! > 1e-9 && !onOrInside(lerp(p, q, (c + cuts[i - 1]!) / 2), polygon),
  );
}

// --- the figure -------------------------------------------------------------------------------

/**
 * figureOf reads a scene into its figure, recording what is wrong with each
 * member at its path; undefined when the figure cannot be built.
 */
export function figureOf(s: ShadeScene, problems: Problems): Figure | undefined {
  const before = problems.length;
  const frame = frameOf(s.frame, problems);
  if (!frame) return undefined;
  const d = needs(s, problems) ?? frame.d ?? 3;
  if (s.sheet !== undefined && typeof s.sheet !== "boolean")
    problems.push("sheet: must be true or false");
  const sheet = s.sheet === true;
  const shape = shapeOf(s.frame);
  if (sheet && shape !== "square" && shape !== "rectangle")
    problems.push("sheet: a sheet of paper is a square or a rectangle as frame");
  if (problems.length > before) return undefined;
  const corners = sheet ? [] : frame.corners;
  const pts = new Map<string, Pt>(corners);
  if (frame.centre) pts.set("O", frame.centre);
  readPoints(s, d, pts, problems);
  if (problems.length > before) return undefined;
  const curves: Figure["curves"] = [];
  if (s.curves !== undefined)
    list(s.curves, "curves", problems, 1, mostCurves).forEach((value, k) => {
      const path = `curves[${k}]`;
      const c = readCurve(d, pts, value, path, problems);
      if (c) curves.push(c);
    });
  const regions: Figure["regions"] = [];
  list(s.regions, "regions", problems, 1, mostRegions).forEach((value, k) => {
    const path = `regions[${k}]`;
    if (!isObj(value)) {
      problems.push(`${path}: must be a region, as {"path": ["A", "B", "C"]}`);
      return;
    }
    only(value, ["path", "holes", "color", "label"], path, problems);
    if (value.color !== undefined && !isColor(value.color))
      problems.push(`${path}.color: must be a colour: ${colorNames.join(", ")}`);
    const outer = boundaryOf(d, pts, value.path, `${path}.path`, problems);
    const holes = (
      value.holes === undefined ? [] : list(value.holes, `${path}.holes`, problems, 1, 4)
    ).map((h, j) => boundaryOf(d, pts, h, `${path}.holes[${j}]`, problems));
    if (!outer || holes.some((h) => !h)) return;
    const sweep = sweepOf([
      [1, areaOf(d, outer)],
      ...holes.map((h): [-1, Sweep] => [-1, areaOf(d, h!)]),
    ]);
    regions.push({ outer, holes: holes as Piece[][], sweep, area: settled(d, sweep) });
  });
  const lengths: Figure["lengths"] = [];
  if (s.lengths !== undefined)
    list(s.lengths, "lengths", problems, 1, mostLengths).forEach((value, k) => {
      const path = `lengths[${k}]`;
      if (!isObj(value)) {
        problems.push(`${path}: must be a length, as {"from": "A", "to": "B", "label": 8}`);
        return;
      }
      only(value, ["from", "to", "label", "ticks"], path, problems);
      const ends = refPair(pts, [value.from, value.to], path, problems);
      if (ends)
        lengths.push({
          from: ends[0],
          to: ends[1],
          length: pieceLength(d, { from: ends[0], to: ends[1] }),
        });
    });
  if (problems.length > before) return undefined;
  const frameArea = settled(d, areaOf(d, frame.pieces))!;
  return {
    d,
    shape,
    sheet,
    points: pts,
    corners: corners.map(([n]) => n),
    frame: frame.pieces,
    frameArea,
    curves,
    regions,
    lengths,
  };
}

function readCurve(
  d: number,
  pts: Map<string, Pt>,
  value: unknown,
  path: string,
  problems: Problems,
): Figure["curves"][number] | undefined {
  if (!isObj(value)) {
    problems.push(`${path}: must be a curve, as {"line": ["A", "C"]}`);
    return undefined;
  }
  const kinds = ["line", "polygon", "circle", "arc"].filter((key) => value[key] !== undefined);
  if (kinds.length !== 1) {
    problems.push(`${path}: give one of line, polygon, circle and arc`);
    return undefined;
  }
  const kind = kinds[0]!;
  const members: Record<string, string[]> = {
    line: ["line"],
    polygon: ["polygon"],
    circle: ["circle", "radius", "through"],
    arc: ["arc", "from", "to", "way"],
  };
  only(value, [...members[kind]!, "dashed"], path, problems);
  if (value.dashed !== undefined && typeof value.dashed !== "boolean")
    problems.push(`${path}.dashed: must be true or false`);
  const dashed = value.dashed === true;
  if (kind === "line") {
    const ends = refPair(pts, value.line, `${path}.line`, problems);
    return ends ? { pieces: [{ from: ends[0], to: ends[1] }], dashed } : undefined;
  }
  if (kind === "polygon") {
    const pieces = boundaryOf(d, pts, value.polygon, `${path}.polygon`, problems);
    return pieces ? { pieces, dashed } : undefined;
  }
  const o = refPoint(pts, value[kind], `${path}.${kind}`, problems);
  if (!o) return undefined;
  if (kind === "circle") {
    const r2 = circleOf(d, pts, o, value, path, problems);
    if (!r2) return undefined;
    const r = rootOf(r2);
    if (!r) {
      problems.push(`${path}: a circle needs a radius that is a number`);
      return undefined;
    }
    const start = ptOf(fAdd(o.x, f(r)), o.y);
    return { pieces: [{ from: start, to: start, arc: { o, r2, degrees: 360 } }], dashed };
  }
  const a = refPoint(pts, value.from, `${path}.from`, problems);
  const b = refPoint(pts, value.to, `${path}.to`, problems);
  if (!a || !b) return undefined;
  const piece = arcPiece(d, o, a, b, value.way, path, problems);
  return piece ? { pieces: [piece], dashed } : undefined;
}

// --- the checks on the whole figure -------------------------------------------------------------

/** lineAt is the way a piece runs at an end of it, forward or back: along a side, or square to the radius. */
function lineAt(piece: Piece, end: Pt): Pt {
  if (!piece.arc) return ptSub(piece.to, piece.from);
  const radius = ptSub(end, piece.arc.o);
  return ptOf(fScale(radius.y, rat(-1)), radius.x);
}

/**
 * touch tells whether two pieces in a row touch at their common end, as the sides of a cusp do, and
 * so meet nowhere else: a circle and a line, or two circles, that touch have one point in common.
 */
function touch(d: number, one: Piece, two: Piece): boolean {
  if (!one.arc && !two.arc) return false;
  if (one.arc && two.arc && ptSame(one.arc.o, two.arc.o)) return false;
  return fIsZero(cross(d, lineAt(one, one.to), lineAt(two, two.from)));
}

/**
 * crosses tells whether a boundary crosses or touches itself. Its arcs are taken as short straight
 * sides, which cross near a cusp though the arcs do not, so sides of two pieces that touch there are
 * not held against each other.
 */
function crosses(d: number, pieces: readonly Piece[], named: readonly Pt[]): boolean {
  const ways = pieces.map((piece) => polyline(d, [piece], named));
  const of = ways.flatMap((way, i) => way.map(() => i));
  const last = pieces.length - 1;
  const cusp = (i: number, j: number) =>
    (j === i + 1 && touch(d, pieces[i]!, pieces[j]!)) ||
    (i === 0 && j === last && j > 0 && touch(d, pieces[j]!, pieces[i]!));
  return crossing(ways.flat(), near, (i, j) => cusp(of[i]!, of[j]!)) !== undefined;
}

/**
 * figureProblems holds the figure to what a picture can show: each region
 * a simple boundary inside the frame, its holes inside it, no two regions
 * over one another, every length along a line drawn, and every label the
 * area or the length it marks.
 */
export function figureProblems(s: ShadeScene, fig: Figure, problems: Problems): void {
  const { d } = fig;
  const named = [...fig.points.values()];
  const frame = polyline(d, fig.frame, named);
  const shapes = fig.regions.map((r) => ({
    outer: polyline(d, r.outer, named),
    holes: r.holes.map((h) => polyline(d, h, named)),
  }));
  shapes.forEach((r, k) => {
    const path = `regions[${k}]`;
    const { outer, holes } = fig.regions[k]!;
    for (const [poly, pieces, at] of [
      [r.outer, outer, `${path}.path`],
      ...r.holes.map((h, j) => [h, holes[j]!, `${path}.holes[${j}]`] as const),
    ] as const) {
      if (crosses(d, pieces, named)) problems.push(`${at}: the boundary crosses or touches itself`);
      if (
        !poly.every((p) => onOrInside(p, frame)) ||
        (fig.shape === "polygon" && edgesOf(poly).some(([p, q]) => leaves(p, q, frame)))
      )
        problems.push(`${at}: reaches outside the frame`);
    }
    r.holes.forEach((h, j) => {
      if (!h.every((p) => onOrInside(p, r.outer)))
        problems.push(`${path}.holes[${j}]: must lie inside the region`);
    });
    if (sweepNumber(d, fig.regions[k]!.sweep) <= 1e-9) problems.push(`${path}: holds no area`);
  });
  for (let a = 0; a < shapes.length; a++)
    for (let b = a + 1; b < shapes.length; b++) {
      const A = shapes[a]!;
      const B = shapes[b]!;
      if (!overlap(A.outer, B.outer)) continue;
      const inHole = (x: P[], y: { holes: P[][] }) =>
        y.holes.some((h) => x.every((p) => onOrInside(p, h)));
      if (inHole(B.outer, A) || inHole(A.outer, B)) continue;
      problems.push(`regions[${b}]: lies over regions[${a}]; regions do not overlap`);
    }
  // The picture is sized to the frame, so a point or a line beyond it would be cut off.
  const [xs, ys] = [frame.map((p) => p.x), frame.map((p) => p.y)];
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const inBox = (p: P) =>
    p.x >= x0 - 1e-6 && p.x <= x1 + 1e-6 && p.y >= y0 - 1e-6 && p.y <= y1 + 1e-6;
  (s.points ?? []).forEach((p, k) => {
    const at = fig.points.get(p.name);
    if (at && !inBox(floatOf(d, at)))
      problems.push(
        `points[${k}]: ${p.name} lies beyond the frame, where the picture cannot show it`,
      );
  });
  fig.curves.forEach((c, k) => {
    const line = [...polyline(d, c.pieces), ...c.pieces.map((piece) => floatOf(d, piece.to))];
    if (!line.every((p) => inBox(p)))
      problems.push(`curves[${k}]: reaches beyond the frame, where the picture cannot show it`);
  });
  const drawn = segmentsOf(fig);
  fig.lengths.forEach((l, k) => {
    if (!covered(floatOf(d, l.from), floatOf(d, l.to), drawn, 1e-6))
      problems.push(
        `lengths[${k}]: no line of the figure runs from ${s.lengths![k]!.from} to ${s.lengths![k]!.to}; draw one in curves`,
      );
  });
  s.regions.forEach((r, k) => {
    const label = r.label;
    if (label === undefined) return;
    const area = fig.regions[k]!.area;
    if (!area) {
      if (label !== "?" && !(typeof label === "string" && pointName.test(label)))
        problems.push(
          `regions[${k}].label: its arcs turn by no whole number of steps of 30° or 45°, so its area is no number to write; name it with a capital letter`,
        );
      return;
    }
    labelProblem(label, area, d, `regions[${k}].label`, "area", problems, true);
  });
  (s.lengths ?? []).forEach((l, k) => {
    if (l.ticks !== undefined && (!Number.isInteger(l.ticks) || l.ticks < 1 || l.ticks > 3))
      problems.push(`lengths[${k}].ticks: must be from 1 to 3`);
    if (l.label === undefined) {
      if (l.ticks === undefined) problems.push(`lengths[${k}]: give a label, ticks or both`);
      return;
    }
    const length = fig.lengths[k]!.length;
    if (!length) {
      problems.push(
        `lengths[${k}].label: the length from ${l.from} to ${l.to} is no whole number, fraction or multiple of √${d}; mark another`,
      );
      return;
    }
    labelProblem(l.label, length, d, `lengths[${k}].label`, "length", problems, false);
  });
  const asks = [
    ...s.regions.flatMap((r, k) => (r.label === "?" ? [`regions[${k}].label`] : [])),
    ...(s.lengths ?? []).flatMap((l, k) => (l.label === "?" ? [`lengths[${k}].label`] : [])),
  ];
  if (asks.length > 1)
    problems.push(`${asks[1]}: a figure asks with one question mark; ${asks[0]} holds one`);
}

/** labelProblem holds a label to the amount it marks: a number, the amount written out, a name or "?". */
function labelProblem(
  label: unknown,
  amount: Amount,
  d: number,
  path: string,
  what: string,
  problems: Problems,
  names: boolean,
): void {
  if (label === "?") return;
  if (typeof label === "number") {
    const read = Number.isFinite(label) && label > 0 ? ofDecimal(label) : undefined;
    if (!read || !plain(amount) || !sameAmount(amount, { r: read, s: zero, p: zero }))
      problems.push(`${path}: the ${what} is ${sayAmount(amount, d)}, not ${label}`);
    return;
  }
  if (typeof label !== "string" || label === "") {
    problems.push(
      `${path}: must be a number, the ${what} written out, "?"${names ? " or a name" : ""}`,
    );
    return;
  }
  if (names && pointName.test(label)) return;
  text(label, path, problems, 16);
  const read = readAmount(label, d);
  if (!read) {
    problems.push(
      `${path}: write the ${what} as ${sayAmount(amount, d)}${names ? ", or name the region with a capital letter" : ""}`,
    );
    return;
  }
  if (!sameAmount(read, amount))
    problems.push(`${path}: the ${what} is ${sayAmount(amount, d)}, not ${label}`);
  else if (label.replace(/−/g, "-") !== sayAmount(amount, d))
    problems.push(`${path}: write it as ${sayAmount(amount, d)}`);
}

/** segmentsOf lists every line the picture draws, as short straight segments: the frame but a sheet, the curves and the regions' boundaries. */
export function segmentsOf(fig: Figure): [P, P][] {
  const out: [P, P][] = [];
  const add = (pieces: readonly Piece[]) => {
    const line = polyline(fig.d, pieces);
    const closed = pieces.length > 1 || pieces[0]?.arc !== undefined;
    line.forEach((p, i) => {
      if (i + 1 < line.length) out.push([p, line[i + 1]!]);
      else if (closed) out.push([p, line[0]!]);
    });
  };
  if (!fig.sheet) add(fig.frame);
  for (const c of fig.curves) {
    if (c.pieces.length === 1 && !c.pieces[0]!.arc)
      out.push([floatOf(fig.d, c.pieces[0]!.from), floatOf(fig.d, c.pieces[0]!.to)]);
    else if (c.pieces.length === 1 && c.pieces[0]!.arc!.degrees !== 360) {
      const line = polyline(fig.d, c.pieces);
      line.push(floatOf(fig.d, c.pieces[0]!.to));
      line.forEach((p, i) => {
        if (i + 1 < line.length) out.push([p, line[i + 1]!]);
      });
    } else add(c.pieces);
  }
  for (const r of fig.regions) {
    add(r.outer);
    for (const h of r.holes) add(h);
  }
  return out;
}
