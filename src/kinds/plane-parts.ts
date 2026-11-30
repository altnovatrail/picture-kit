import { type Pen, textWidth } from "../pen.ts";
import { int, type Problems } from "../read.ts";
import { ink } from "../style.ts";
import type { P } from "../svg.ts";

// The parts that the kinds of plane figures share — countfig, dotgrid, plane
// and fraction: geometry on points of the plane, reading a point of a scene,
// placing a label where it covers nothing, and the words that say a figure.

export const sub = (a: P, b: P): P => ({ x: a.x - b.x, y: a.y - b.y });
export const dot = (a: P, b: P): number => a.x * b.x + a.y * b.y;
export const crossOf = (a: P, b: P): number => a.x * b.y - a.y * b.x;
export const distance = (a: P, b: P): number => Math.hypot(a.x - b.x, a.y - b.y);
export const lerp = (a: P, b: P, t: number): P => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
});

/** along is where p falls on the line from a to b: 0 at a, 1 at b. */
export function along(p: P, a: P, b: P): number {
  const d = sub(b, a);
  return dot(sub(p, a), d) / dot(d, d);
}

/** toSegment is the distance from p to the segment from a to b. */
export function toSegment(p: P, a: P, b: P): number {
  return distance(p, lerp(a, b, Math.max(0, Math.min(1, along(p, a, b)))));
}

/** toLine is the distance from p to the whole straight line through a and b. */
export function toLine(p: P, a: P, b: P): number {
  return Math.abs(crossOf(sub(b, a), sub(p, a))) / distance(a, b);
}

/**
 * How two segments meet: not at all; at one point, s along the first and t
 * along the second (0 at the start, 1 at the end); or along a stretch of the
 * same line, from and to along the first.
 */
export type Meeting =
  | { how: "apart" }
  | { how: "point"; at: P; s: number; t: number }
  | { how: "along"; from: number; to: number };

/** meet finds how the segments a–b and c–d meet; near is how far counts as touching. */
export function meet(a: P, b: P, c: P, d: P, near: number): Meeting {
  const r = sub(b, a);
  const q = sub(d, c);
  const lr = Math.hypot(r.x, r.y);
  const lq = Math.hypot(q.x, q.y);
  const denom = crossOf(r, q);
  if (Math.abs(denom) <= 1e-9 * lr * lq) {
    if (toLine(c, a, b) > near) return { how: "apart" };
    const t0 = along(c, a, b);
    const t1 = along(d, a, b);
    const lo = Math.max(0, Math.min(t0, t1));
    const hi = Math.min(1, Math.max(t0, t1));
    if ((hi - lo) * lr > near) return { how: "along", from: lo, to: hi };
    if ((hi - lo) * lr < -near) return { how: "apart" };
    const s = Math.max(0, Math.min(1, (lo + hi) / 2));
    const at = lerp(a, b, s);
    return { how: "point", at, s, t: Math.max(0, Math.min(1, along(at, c, d))) };
  }
  const w = sub(c, a);
  const s = crossOf(w, q) / denom;
  const t = crossOf(w, r) / denom;
  if (s * lr < -near || (s - 1) * lr > near || t * lq < -near || (t - 1) * lq > near)
    return { how: "apart" };
  const cs = Math.max(0, Math.min(1, s));
  return { how: "point", at: lerp(a, b, cs), s: cs, t: Math.max(0, Math.min(1, t)) };
}

/** inside tells whether p lies inside a polygon, by the even-odd rule; a point on an edge may go either way. */
export function inside(p: P, polygon: readonly P[]): boolean {
  let within = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i]!;
    const b = polygon[j]!;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x)
      within = !within;
  }
  return within;
}

/** area is the area a polygon encloses, by the shoelace formula. */
export function area(polygon: readonly P[]): number {
  let twice = 0;
  polygon.forEach((p, i) => {
    const q = polygon[(i + 1) % polygon.length]!;
    twice += p.x * q.y - q.x * p.y;
  });
  return Math.abs(twice) / 2;
}

/** centroid is the centre of mass of a polygon's area. */
export function centroid(polygon: readonly P[]): P {
  let a = 0;
  let x = 0;
  let y = 0;
  polygon.forEach((p, i) => {
    const q = polygon[(i + 1) % polygon.length]!;
    const c = p.x * q.y - q.x * p.y;
    a += c;
    x += (p.x + q.x) * c;
    y += (p.y + q.y) * c;
  });
  if (Math.abs(a) < 1e-12)
    return {
      x: polygon.reduce((s, p) => s + p.x, 0) / polygon.length,
      y: polygon.reduce((s, p) => s + p.y, 0) / polygon.length,
    };
  return { x: x / (3 * a), y: y / (3 * a) };
}

export const edgesOf = (polygon: readonly P[]): [P, P][] =>
  polygon.map((p, i) => [p, polygon[(i + 1) % polygon.length]!]);

/**
 * crossing finds two sides of a polygon that cross or touch, other than
 * neighbours at their common corner, as [i, j]; undefined when it is simple.
 */
export function crossing(polygon: readonly P[], near: number): [number, number] | undefined {
  const edges = edgesOf(polygon);
  const k = edges.length;
  for (let i = 0; i < k; i++)
    for (let j = i + 1; j < k; j++) {
      const [a, b] = edges[i]!;
      const [c, d] = edges[j]!;
      const m = meet(a, b, c, d, near);
      if (m.how === "apart") continue;
      const neighbours = j === i + 1 || (i === 0 && j === k - 1);
      if (neighbours && m.how === "point") continue;
      return [i, j];
    }
  return undefined;
}

/**
 * overlap tells whether the insides of two simple polygons share some area.
 * Every side of each is cut where it meets the other's sides; just off the
 * middle of each piece, on both sides, a point inside both proves it. Where
 * the insides meet, some such piece borders the common part, so none is missed.
 */
export function overlap(a: readonly P[], b: readonly P[]): boolean {
  for (const [own, other] of [
    [a, b],
    [b, a],
  ] as const) {
    for (const [p, q] of edgesOf(own)) {
      const cuts = [0, 1];
      for (const [c, d] of edgesOf(other)) {
        const m = meet(p, q, c, d, 1e-9);
        if (m.how === "point") cuts.push(m.s);
        else if (m.how === "along") cuts.push(m.from, m.to);
      }
      cuts.sort((x, y) => x - y);
      const len = distance(p, q);
      const normal = { x: -(q.y - p.y) / len, y: (q.x - p.x) / len };
      for (let i = 0; i + 1 < cuts.length; i++) {
        if (cuts[i + 1]! - cuts[i]! < 1e-9) continue;
        const mid = lerp(p, q, (cuts[i]! + cuts[i + 1]!) / 2);
        for (const side of [1, -1]) {
          const probe = { x: mid.x + normal.x * side * 1e-7, y: mid.y + normal.y * side * 1e-7 };
          if (inside(probe, a) && inside(probe, b)) return true;
        }
      }
    }
  }
  return false;
}

/** covered tells whether the segment p–q lies wholly on the union of segments. */
export function covered(p: P, q: P, segments: readonly [P, P][], near: number): boolean {
  const len = distance(p, q);
  const spans: [number, number][] = [];
  for (const [a, b] of segments) {
    if (toLine(a, p, q) > near || toLine(b, p, q) > near) continue;
    const t0 = along(a, p, q);
    const t1 = along(b, p, q);
    spans.push([Math.min(t0, t1), Math.max(t0, t1)]);
  }
  spans.sort((x, y) => x[0] - y[0]);
  let reach = 0;
  for (const [lo, hi] of spans) {
    if (lo * len > reach * len + near) return false;
    reach = Math.max(reach, hi);
    if (reach * len >= len - near) return true;
  }
  return reach * len >= len - near;
}

// --- reading -----------------------------------------------------------------

/** decimal reads a number from least to most with at most `places` decimals. */
export function decimal(
  value: unknown,
  path: string,
  problems: Problems,
  least: number,
  most: number,
  places: number,
): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    problems.push(`${path}: must be a number`);
    return least;
  }
  if (value < least || value > most) problems.push(`${path}: must be from ${least} to ${most}`);
  else {
    const scaled = value * 10 ** places;
    if (Math.abs(scaled - Math.round(scaled)) > 1e-6)
      problems.push(`${path}: at most ${places} decimal place${places === 1 ? "" : "s"}`);
  }
  return value;
}

/** pointOf reads [x, y]: whole numbers when places is 0, else numbers with that many decimals. */
export function pointOf(
  value: unknown,
  path: string,
  problems: Problems,
  most: [number, number],
  places: number,
): P | undefined {
  if (!Array.isArray(value) || value.length !== 2) {
    problems.push(`${path}: must be [x, y], two numbers`);
    return undefined;
  }
  const before = problems.length;
  const read = (v: unknown, at: string, top: number) =>
    places === 0 ? int(v, at, problems, 0, top) : decimal(v, at, problems, 0, top, places);
  const x = read(value[0], `${path}[0]`, most[0]);
  const y = read(value[1], `${path}[1]`, most[1]);
  return problems.length > before ? undefined : { x, y };
}

// --- labels ------------------------------------------------------------------

/** A box on the picture, from x0, y0 at the top left to x1, y1. */
export type Box = { x0: number; y0: number; x1: number; y1: number };

export const boxAt = (c: P, w: number, h: number): Box => ({
  x0: c.x - w / 2,
  y0: c.y - h / 2,
  x1: c.x + w / 2,
  y1: c.y + h / 2,
});

/** gap is how far apart two boxes keep; less than 0 when they overlap. */
export function gap(a: Box, b: Box): number {
  const dx = Math.max(a.x0 - b.x1, b.x0 - a.x1);
  const dy = Math.max(a.y0 - b.y1, b.y0 - a.y1);
  if (dx < 0 && dy < 0) return Math.max(dx, dy);
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0));
}

/** toBox is how far a point keeps from a box; 0 inside it. */
export function toBox(p: P, box: Box): number {
  const dx = Math.max(box.x0 - p.x, 0, p.x - box.x1);
  const dy = Math.max(box.y0 - p.y, 0, p.y - box.y1);
  return Math.hypot(dx, dy);
}

/** hits tells whether the segment a–b passes through a box. */
export function hits(a: P, b: P, box: Box): boolean {
  let t0 = 0;
  let t1 = 1;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const clip = (p: number, q: number): boolean => {
    if (p === 0) return q >= 0;
    const r = q / p;
    if (p < 0) {
      if (r > t1) return false;
      if (r > t0) t0 = r;
    } else {
      if (r < t0) return false;
      if (r < t1) t1 = r;
    }
    return true;
  };
  return (
    clip(-dx, a.x - box.x0) &&
    clip(dx, box.x1 - a.x) &&
    clip(-dy, a.y - box.y0) &&
    clip(dy, box.y1 - a.y)
  );
}

/** boxToSegment is how far a box keeps from the segment a–b; 0 when they touch. */
export function boxToSegment(box: Box, a: P, b: P): number {
  if (hits(a, b, box)) return 0;
  const corners: P[] = [
    { x: box.x0, y: box.y0 },
    { x: box.x1, y: box.y0 },
    { x: box.x1, y: box.y1 },
    { x: box.x0, y: box.y1 },
  ];
  return Math.min(...corners.map((c) => toSegment(c, a, b)), toBox(a, box), toBox(b, box));
}

/** The size a label takes: a "?" stands in a dashed box a little larger than itself. */
export function labelSize(words: string, size: number): { w: number; h: number } {
  if (words === "?") return { w: size * 1.45, h: size * 1.45 };
  return { w: textWidth(words, size) + 2, h: size * 0.78 };
}

/** label writes a label centred on x, y; "?" stands in a dashed box, the place a question asks. */
export function label(
  pen: Pen,
  x: number,
  y: number,
  words: string,
  size: number,
  fill = ink,
): void {
  if (words === "?") {
    const s = size * 1.45;
    pen.el("rect", {
      x: x - s / 2,
      y: y - s / 2,
      width: s,
      height: s,
      rx: 6,
      fill: "#ffffff",
      stroke: ink,
      "stroke-width": 2,
      "stroke-dasharray": "4 3",
    });
  }
  pen.text(x, y, words, { size, fill: words === "?" ? ink : fill });
}

/**
 * around finds a place for a label of w × h beside an anchor: in sixteen
 * directions, the preferred one first, at a few gaps from the anchor; the
 * first place whose clearance — how far the box keeps from whatever is in
 * the way — reaches want, else the clearest of all.
 */
export function around(
  anchor: P,
  w: number,
  h: number,
  prefer: number,
  clearance: (box: Box) => number,
  want = 6,
  gaps: readonly number[] = [5, 9, 14],
): { at: P; clear: number } {
  let best = { at: anchor, clear: Number.NEGATIVE_INFINITY };
  const turns: number[] = [0];
  for (let k = 1; k <= 8; k++) turns.push(k, -k);
  for (const g of gaps)
    for (const k of turns.slice(0, 16)) {
      const angle = prefer + (k * Math.PI) / 8;
      const ux = Math.cos(angle);
      const uy = Math.sin(angle);
      // Reach out to the side of the box that faces the anchor.
      const reach =
        g +
        Math.min(
          Math.abs(ux) > 1e-9 ? w / 2 / Math.abs(ux) : 1e9,
          Math.abs(uy) > 1e-9 ? h / 2 / Math.abs(uy) : 1e9,
        );
      const at = { x: anchor.x + ux * reach, y: anchor.y + uy * reach };
      const clear = clearance(boxAt(at, w, h));
      if (clear >= want) return { at, clear };
      if (clear > best.clear + 1e-9) best = { at, clear };
    }
  return best;
}

/** widest is the direction, as an angle, through the middle of the widest gap between directions. */
export function widest(angles: readonly number[], otherwise: number): number {
  if (angles.length === 0) return otherwise;
  const sorted = [...angles].map((a) => ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI));
  sorted.sort((x, y) => x - y);
  let best = otherwise;
  let room = -1;
  sorted.forEach((a, i) => {
    const next = i + 1 < sorted.length ? sorted[i + 1]! : sorted[0]! + 2 * Math.PI;
    if (next - a > room + 1e-9) {
      room = next - a;
      best = (a + next) / 2;
    }
  });
  return best;
}

// --- words -------------------------------------------------------------------

/** say writes a number as a solver reads it: at most two decimals. */
export function say(value: number): string {
  const r = Math.round(value * 100) / 100;
  return Object.is(r, -0) ? "0" : String(r);
}

/** many says a count with its noun: "1 side", "3 sides". */
export function many(k: number, one: string, more = `${one}s`): string {
  return `${k} ${k === 1 ? one : more}`;
}

/** listOf joins words as English does: "a", "a and b", "a, b and c". */
export function listOf(items: readonly string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

/** runs says a sequence of words by runs: "2 gray, then 1 white, then 3 gray". */
export function runs(items: readonly string[]): string {
  const out: { word: string; k: number }[] = [];
  for (const word of items) {
    const last = out[out.length - 1];
    if (last && last.word === word) last.k++;
    else out.push({ word, k: 1 });
  }
  return out.map((r) => `${r.k} ${r.word}`).join(", then ");
}

const ordinals = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth"];

/** ordinal says 1 as "first", up to "eighth", then "9th". */
export function ordinal(k: number): string {
  return ordinals[k - 1] ?? `${k}th`;
}

/** capital starts a sentence with a capital letter. */
export function capital(words: string): string {
  return words.length > 0 ? `${words[0]!.toUpperCase()}${words.slice(1)}` : words;
}
