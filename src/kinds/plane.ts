import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, type Tongue } from "../lang.ts";
import { type Pen, textWidth } from "../pen.ts";
import { int, isObj, list, type Obj, only, type Problems, text } from "../read.ts";
import { colorsRu, counted, listRu, noun, plural } from "../ru.ts";
import { type ColorName, colorNames, colors, ink, isColor, outline, textOn } from "../style.ts";
import { n, type P, poly } from "../svg.ts";
import { article, listOf } from "../words.ts";
import {
  area,
  around,
  type Box,
  boxAt,
  boxToSegment,
  capital,
  centroid,
  crossing,
  distance,
  label as drawLabel,
  edgesOf,
  gap,
  inside,
  labelSize,
  lerp,
  meet,
  overlap,
  pointOf,
  say,
} from "./plane-parts.ts";

/**
 * Plane: plane figures with their marks — the lengths of sides, ticks that
 * show equal sides, arcs and labels of angles, right-angle marks, letters at
 * the corners and a text inside — one shape or several that touch along
 * their sides, as a staircase or a rectangle cut into parts. A corner is
 * [x, y], x to the right and y downward; sides[k] marks the side from
 * corner k to the next one, angles[k] the angle at corner k. The picture
 * need not be drawn to scale, but the check keeps it close: ticked sides
 * are drawn equal, right-angle marks stand on right angles, a labelled angle
 * is drawn near its size, and lengths that must add up do.
 */
export type SideMark = { label?: string; ticks?: number };
export type AngleMark = { right?: true; arcs?: number; label?: string };
export type PlaneShape = {
  corners: [number, number][];
  color?: ColorName;
  letters?: string[];
  sides?: (SideMark | null)[];
  angles?: (AngleMark | null)[];
  label?: string;
};
export type PlaneScene = { kind: "plane"; shapes: PlaneShape[] };

const span = 40;
const sideSize = 18;
export const angleSize = 16;
export const letterSize = 18;
const insideSize = 18;
export const arcFirst = 17;
export const arcStep = 5;
export const rightSize = 12;
export const tickHalf = 7;
const names = /^[A-Z][0-9]?$/;
const lengthUnits: Record<string, number> = { mm: 1, cm: 10, dm: 100, m: 1000, km: 1000000 };

/** A length a label says: a number and a unit, or a bare number. */
export function lengthOf(label: string): { value: number; unit: string } | undefined {
  const m = /^(\d+(?:[.,]\d+)?)\s*(mm|cm|dm|m|km)?$/.exec(label);
  return m ? { value: Number(m[1]!.replace(",", ".")), unit: m[2] ?? "" } : undefined;
}

/** The size in degrees an angle's label says, as "40°". */
function degreesOf(label: string): number | undefined {
  const m = /^(\d+(?:[.,]\d+)?)°$/.exec(label);
  return m ? Number(m[1]!.replace(",", ".")) : undefined;
}

const unitVector = (a: P, b: P): P => {
  const d = distance(a, b);
  return { x: (b.x - a.x) / d, y: (b.y - a.y) / d };
};

type Corner = { c: P; u: P; v: P; theta: number; convex: boolean; bisector: P };

/** cornerOf is the corner k of a polygon: its two sides as unit vectors and its inside angle. */
function cornerOf(polygon: readonly P[], k: number): Corner {
  const K = polygon.length;
  const c = polygon[k]!;
  const u = unitVector(c, polygon[(k + K - 1) % K]!);
  const v = unitVector(c, polygon[(k + 1) % K]!);
  const sum = { x: u.x + v.x, y: u.y + v.y };
  const len = Math.hypot(sum.x, sum.y);
  const small = (Math.acos(Math.max(-1, Math.min(1, u.x * v.x + u.y * v.y))) * 180) / Math.PI;
  if (len < 1e-9) return { c, u, v, theta: 180, convex: false, bisector: { x: -u.y, y: u.x } };
  const b = { x: sum.x / len, y: sum.y / len };
  const probe = { x: c.x + b.x * 0.5, y: c.y + b.y * 0.5 };
  const convex = inside(probe, polygon);
  return {
    c,
    u,
    v,
    theta: convex ? small : 360 - small,
    convex,
    bisector: convex ? b : { x: -b.x, y: -b.y },
  };
}

type Placed = { text: string; at: P; size: number; fill: string };
type Layout = {
  unit: number;
  polys: P[][];
  ticks: [P, P][];
  arcs: string[];
  rights: string[];
  labels: Placed[];
  problems: string[];
  box: Box;
};

/** Room is the most a figure takes across and down, its labels left out. */
type Room = { across: number; down: number };
const wideRoom: Room = { across: 500, down: 330 };
/** The rooms a phone's sheet tries before the wide one, whose words come out small there. */
const phoneRooms: readonly Room[] = [320, 350, 380, 410, 440].map((across) => ({
  across,
  down: 300,
}));

/** unitOf is how many pixels a unit of the scene takes in a room. */
function unitOf(
  s: PlaneScene,
  { across, down }: Room = wideRoom,
): { unit: number; x0: number; y0: number } {
  const all = s.shapes.flatMap((sh) => sh.corners);
  const xs = all.map((c) => c[0]);
  const ys = all.map((c) => c[1]);
  const w = Math.max(...xs) - Math.min(...xs);
  const h = Math.max(...ys) - Math.min(...ys);
  const unit = Math.min(48, w > 0 ? across / w : 48, h > 0 ? down / h : 48);
  return { unit, x0: Math.min(...xs), y0: Math.min(...ys) };
}

/**
 * layout places every mark and label of a checked scene, each where it
 * covers nothing drawn before it: the angle marks, the ticks, the sides'
 * labels, the angles' labels, the letters and the texts inside. What finds
 * no place is a problem, with its path. own gives the scene's texts in the
 * language they are drawn in, so that each is measured as it is written.
 */
function layout(
  s: PlaneScene,
  own: (text: string) => string = (t) => t,
  room: Room = wideRoom,
): Layout {
  const { unit, x0, y0 } = unitOf(s, room);
  const polys = s.shapes.map((sh) =>
    sh.corners.map(([x, y]) => ({ x: (x - x0) * unit, y: (y - y0) * unit })),
  );
  const out: Layout = {
    unit,
    polys,
    ticks: [],
    arcs: [],
    rights: [],
    labels: [],
    problems: [],
    box: { x0: 0, y0: 0, x1: 0, y1: 0 },
  };
  const lines: [P, P][] = polys.flatMap((p) => edgesOf(p));
  // The marks of angles, as short straight pieces, and how far each reaches from its corner.
  const marks: [P, P][] = [];
  const reachOf = new Map<string, number>();
  const taken: Box[] = [];
  const clear = (box: Box) =>
    Math.min(
      ...lines.map(([a, b]) => boxToSegment(box, a, b) - outline / 2),
      ...out.ticks.map(([a, b]) => boxToSegment(box, a, b) - 1),
      ...marks.map(([a, b]) => boxToSegment(box, a, b) - 1),
      ...taken.map((t) => gap(box, t)),
    );
  const put = (path: string, words: string, at: P | undefined, size: number, fill = ink) => {
    if (!at) {
      out.problems.push(path);
      return;
    }
    const { w, h } = labelSize(words, size);
    taken.push(boxAt(at, w, h));
    out.labels.push({ text: words, at, size, fill });
  };
  // Angle marks first: they sit tight in their corners.
  s.shapes.forEach((sh, i) => {
    sh.angles?.forEach((m, k) => {
      if (!m) return;
      const { c, u, v } = cornerOf(polys[i]!, k);
      if (m.right) {
        const a = { x: c.x + u.x * rightSize, y: c.y + u.y * rightSize };
        const b = { x: a.x + v.x * rightSize, y: a.y + v.y * rightSize };
        const e = { x: c.x + v.x * rightSize, y: c.y + v.y * rightSize };
        out.rights.push(poly([a, b, e], false));
        marks.push([a, b], [b, e]);
        reachOf.set(`${i},${k}`, rightSize * Math.SQRT2);
        return;
      }
      const count = m.arcs ?? 1;
      const sweep = u.x * v.y - u.y * v.x > 0 ? 1 : 0;
      for (let j = 0; j < count; j++) {
        const r = arcFirst + j * arcStep;
        const a = { x: c.x + u.x * r, y: c.y + u.y * r };
        const b = { x: c.x + v.x * r, y: c.y + v.y * r };
        out.arcs.push(`M${n(a.x)} ${n(a.y)}A${n(r)} ${n(r)} 0 0 ${sweep} ${n(b.x)} ${n(b.y)}`);
        // The arc, for what must keep clear of it: pieces of a tenth of it each.
        const turn = Math.acos(Math.max(-1, Math.min(1, u.x * v.x + u.y * v.y)));
        const from = Math.atan2(u.y, u.x);
        const dir = sweep === 1 ? 1 : -1;
        for (let t = 0; t < 10; t++) {
          const a0 = from + (dir * turn * t) / 10;
          const a1 = from + (dir * turn * (t + 1)) / 10;
          marks.push([
            { x: c.x + r * Math.cos(a0), y: c.y + r * Math.sin(a0) },
            { x: c.x + r * Math.cos(a1), y: c.y + r * Math.sin(a1) },
          ]);
        }
      }
      reachOf.set(`${i},${k}`, arcFirst + (count - 1) * arcStep);
    });
  });
  s.shapes.forEach((sh, i) => {
    const p = polys[i]!;
    sh.sides?.forEach((m, k) => {
      if (!m?.ticks) return;
      const a = p[k]!;
      const b = p[(k + 1) % p.length]!;
      const d = unitVector(a, b);
      const mid = lerp(a, b, 0.5);
      for (let j = 0; j < m.ticks; j++) {
        const t = (j - (m.ticks - 1) / 2) * 5;
        const at = { x: mid.x + d.x * t, y: mid.y + d.y * t };
        out.ticks.push([
          { x: at.x - d.y * tickHalf, y: at.y + d.x * tickHalf },
          { x: at.x + d.y * tickHalf, y: at.y - d.x * tickHalf },
        ]);
      }
    });
  });
  s.shapes.forEach((sh, i) => {
    const p = polys[i]!;
    sh.sides?.forEach((m, k) => {
      if (!m?.label) return;
      const a = p[k]!;
      const b = p[(k + 1) % p.length]!;
      const d = unitVector(a, b);
      const mid = lerp(a, b, 0.5);
      let normal = { x: d.y, y: -d.x };
      if (inside({ x: mid.x + normal.x, y: mid.y + normal.y }, p))
        normal = { x: -normal.x, y: -normal.y };
      const words = own(m.label);
      const { w, h } = labelSize(words, sideSize);
      const half = Math.abs(normal.x) * (w / 2) + Math.abs(normal.y) * (h / 2);
      // Beside ticks a label keeps the place it fits at on a slant, and stands past them elsewhere.
      const reaches = m.ticks ? [10, tickHalf + 7] : [6];
      let at: P | undefined;
      for (const reach of reaches.map((r) => r + half)) {
        for (const side of [1, -1]) {
          const spot = { x: mid.x + normal.x * side * reach, y: mid.y + normal.y * side * reach };
          if (clear(boxAt(spot, w, h)) >= 3) {
            at = spot;
            break;
          }
        }
        if (at) break;
      }
      put(
        `shapes[${i}].sides[${k}].label: no room for "${m.label}" beside its side; make the side longer or move what crowds it`,
        words,
        at,
        sideSize,
      );
    });
  });
  s.shapes.forEach((sh, i) => {
    const p = polys[i]!;
    sh.angles?.forEach((m, k) => {
      if (!m?.label) return;
      const { c, bisector } = cornerOf(p, k);
      const words = own(m.label);
      const { w, h } = labelSize(words, angleSize);
      const reach = Math.min(
        Math.abs(bisector.x) > 1e-9 ? w / 2 / Math.abs(bisector.x) : 1e9,
        Math.abs(bisector.y) > 1e-9 ? h / 2 / Math.abs(bisector.y) : 1e9,
      );
      let at: P | undefined;
      for (let d = (reachOf.get(`${i},${k}`) ?? 0) + 4; d <= 100 && !at; d += 2) {
        const spot = { x: c.x + bisector.x * (d + reach), y: c.y + bisector.y * (d + reach) };
        if (inside(spot, p) && clear(boxAt(spot, w, h)) >= 2.5) at = spot;
      }
      put(
        `shapes[${i}].angles[${k}].label: no room for "${m.label}" inside its angle; make the sides near it longer`,
        words,
        at,
        angleSize,
      );
    });
  });
  const lettered = new Map<string, string>();
  s.shapes.forEach((sh, i) => {
    const p = polys[i]!;
    sh.letters?.forEach((letter, k) => {
      const key = `${n(p[k]!.x)},${n(p[k]!.y)}`;
      if (lettered.get(key) === letter) return;
      lettered.set(key, letter);
      const { c, bisector } = cornerOf(p, k);
      const w = textWidth(letter, letterSize) + 2;
      const h = letterSize * 0.78;
      const prefer = Math.atan2(-bisector.y, -bisector.x);
      const outside = (box: Box) => {
        const mid = { x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2 };
        return polys.some((q) => inside(mid, q)) ? -1 : clear(box);
      };
      let spot = around(c, w, h, prefer, outside, 5, [4, 7, 11]);
      if (spot.clear < 3) spot = around(c, w, h, prefer, clear, 5, [4, 7, 11]);
      // At a corner that shapes close all round, as the centre of a hexagon
      // cut into triangles, the letter stands further into the clearest angle.
      if (spot.clear < 2) spot = around(c, w, h, prefer, clear, 4, [16, 21, 26]);
      put(
        `shapes[${i}].letters[${k}]: no room for the letter ${letter} beside its corner; move the marks near it`,
        letter,
        spot.clear >= 2 ? spot.at : undefined,
        letterSize,
      );
    });
  });
  s.shapes.forEach((sh, i) => {
    if (!sh.label) return;
    const p = polys[i]!;
    const words = own(sh.label);
    const { w, h } = labelSize(words, insideSize);
    const bw = w + 8;
    const bh = h + 6;
    const middle = centroid(p);
    const xs = p.map((q) => q.x);
    const ys = p.map((q) => q.y);
    let best: { at: P; score: number; far: number } | undefined;
    for (let y = Math.min(...ys) + bh / 2; y <= Math.max(...ys) - bh / 2; y += 3)
      for (let x = Math.min(...xs) + bw / 2; x <= Math.max(...xs) - bw / 2; x += 3) {
        const at = { x, y };
        const box = boxAt(at, bw, bh);
        const corners = [
          { x: box.x0, y: box.y0 },
          { x: box.x1, y: box.y0 },
          { x: box.x1, y: box.y1 },
          { x: box.x0, y: box.y1 },
        ];
        if (!corners.every((q) => inside(q, p))) continue;
        const score = Math.round(clear(box) * 10) / 10;
        if (score < 1) continue;
        const far = Math.round(distance(at, middle) * 10) / 10;
        if (!best || score > best.score + 4 || (score > best.score - 4 && far < best.far))
          best = { at, score, far };
      }
    put(
      `shapes[${i}].label: no room for "${sh.label}" inside the shape; make it shorter or the shape larger`,
      words,
      best?.at,
      insideSize,
      textOn(sh.color ?? "white"),
    );
  });
  const box: Box = {
    x0: Math.min(...polys.flat().map((q) => q.x)) - outline,
    y0: Math.min(...polys.flat().map((q) => q.y)) - outline,
    x1: Math.max(...polys.flat().map((q) => q.x)) + outline,
    y1: Math.max(...polys.flat().map((q) => q.y)) + outline,
  };
  for (const t of taken) {
    box.x0 = Math.min(box.x0, t.x0);
    box.y0 = Math.min(box.y0, t.y0);
    box.x1 = Math.max(box.x1, t.x1);
    box.y1 = Math.max(box.y1, t.y1);
  }
  out.box = box;
  return out;
}

/** heading says which way a side goes on the picture. */
function heading(a: P, b: P): string {
  const angle = (Math.atan2(a.y - b.y, b.x - a.x) * 180) / Math.PI;
  const near = (to: number) => Math.abs(angle - to) <= 7.5;
  if (near(0)) return "right";
  if (near(90)) return "up";
  if (near(-90)) return "down";
  if (near(180) || near(-180)) return "left";
  if (angle > 0) return angle < 90 ? "up and to the right" : "up and to the left";
  return angle > -90 ? "down and to the right" : "down and to the left";
}

/** where says where a point lies in a box: "top left", "bottom", "middle". */
function where(p: P, box: Box): string {
  const col = (p.x - box.x0) / Math.max(1e-9, box.x1 - box.x0);
  const row = (p.y - box.y0) / Math.max(1e-9, box.y1 - box.y0);
  const v = row < 0.34 ? "top" : row > 0.66 ? "bottom" : "";
  const h = col < 0.34 ? "left" : col > 0.66 ? "right" : "";
  return [v, h].filter(Boolean).join(" ") || "middle";
}

function corners(sh: PlaneShape): P[] {
  return sh.corners.map(([x, y]) => ({ x, y }));
}

function boxOf(points: readonly P[]): Box {
  return {
    x0: Math.min(...points.map((q) => q.x)),
    y0: Math.min(...points.map((q) => q.y)),
    x1: Math.max(...points.map((q) => q.x)),
    y1: Math.max(...points.map((q) => q.y)),
  };
}

/** isRectangle tells a shape of four sides that run across and up and down. */
function isRectangle(p: readonly P[]): boolean {
  return (
    p.length === 4 && p.every((a, k) => a.x === p[(k + 1) % 4]!.x || a.y === p[(k + 1) % 4]!.y)
  );
}

/** kindOf names a shape as it is drawn: a triangle, a rectangle, a square, a shape with k sides. */
function kindOf(sh: PlaneShape, p: readonly P[]): string {
  if (p.length === 3) return "triangle";
  if (!isRectangle(p)) return `shape with ${p.length} sides`;
  const w = Math.abs(p[0]!.x - p[2]!.x);
  const h = Math.abs(p[0]!.y - p[2]!.y);
  // A square as drawn, unless its labels say two different lengths.
  const lengths = (sh.sides ?? [])
    .map((m) => (m?.label === undefined ? undefined : lengthOf(m.label)))
    .filter((l) => l !== undefined)
    .map((l) => l.value * (lengthUnits[l.unit] ?? 1));
  const differ = lengths.some((v) => Math.abs(v - lengths[0]!) > 1e-9);
  return Math.abs(w - h) < 1e-9 && !differ ? "square" : "rectangle";
}

/** turnsOf counts the right angles of a shape whose sides run across and up and down. */
function turnsOf(p: readonly P[]): { outward: number; inward: number } {
  const turns = p.map((_, k) => cornerOf(p, k).theta);
  return {
    outward: turns.filter((t) => Math.abs(t - 90) < 1).length,
    inward: turns.filter((t) => Math.abs(t - 270) < 1).length,
  };
}

/**
 * A shape lying against a side of an earlier one: the earlier shape's side by where it is on the
 * shape, or by its first corner when it is no top, bottom, left or right one.
 */
type Touch = {
  i: number;
  j: number;
  part: boolean;
  side: "top" | "bottom" | "left" | "right" | number;
};

function touching(shapes: readonly P[][]): Touch[] {
  const out: Touch[] = [];
  shapes.forEach((p, i) => {
    for (let j = 0; j < i; j++) {
      const q = shapes[j]!;
      const box = boxOf(q);
      edgesOf(q).forEach(([c, d], l) => {
        const along = edgesOf(p)
          .map(([a, b]) => meet(c, d, a, b, 1e-6))
          .filter((m) => m.how === "along");
        if (along.length === 0) return;
        const part =
          along.reduce((sum, m) => sum + (m.how === "along" ? m.to - m.from : 0), 0) < 1 - 1e-6;
        const side =
          c.y === d.y
            ? c.y === box.y0
              ? "top"
              : c.y === box.y1
                ? "bottom"
                : l
            : c.x === d.x
              ? c.x === box.x0
                ? "left"
                : c.x === box.x1
                  ? "right"
                  : l
              : l;
        out.push({ i, j, part, side });
      });
    }
  });
  return out;
}

const counts = ["no", "one", "two", "three"];
const countWord = (k: number) => counts[k] ?? String(k);
const placeWords = (at: string) => (at === "middle" ? "in the middle" : `at the ${at}`);

export const plane: Kind = {
  kind: "plane",
  members: ["kind", "shapes"],
  languages: ["en", "ru"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    const before = problems.length;
    list(scene.shapes, "shapes", problems, 1, 6).forEach((sh, i) => {
      const path = `shapes[${i}]`;
      if (!isObj(sh)) {
        problems.push(`${path}: must be a shape, as {"corners": [[0, 0], [4, 0], [0, 3]]}`);
        return;
      }
      only(sh, ["corners", "color", "letters", "sides", "angles", "label"], path, problems);
      const cs = list(sh.corners, `${path}.corners`, problems, 3, 12);
      cs.forEach((c, k) => {
        pointOf(c, `${path}.corners[${k}]`, problems, [span, span], 2);
      });
      const K = cs.length;
      if (sh.color !== undefined && !isColor(sh.color))
        problems.push(`${path}.color: must be a colour: ${colorNames.join(", ")}`);
      const each = (member: string, what: string, read: (m: Obj, at: string) => void) => {
        const v = sh[member];
        if (v === undefined) return;
        const items = list(v, `${path}.${member}`, problems, 0);
        if (Array.isArray(v) && items.length !== K)
          problems.push(
            `${path}.${member}: must hold one entry for each ${what}, ${K}: null for one with no marks`,
          );
        items.forEach((m, k) => {
          const at = `${path}.${member}[${k}]`;
          if (m === null) return;
          if (!isObj(m)) {
            problems.push(`${at}: must be null or the marks of the ${what}`);
            return;
          }
          read(m, at);
        });
      };
      each("sides", "side", (m, at) => {
        only(m, ["label", "ticks"], at, problems);
        if (m.label === undefined && m.ticks === undefined)
          problems.push(`${at}: give a label, ticks or both; null for a side with no marks`);
        if (m.label !== undefined) text(m.label, `${at}.label`, problems, 8);
        if (m.ticks !== undefined) int(m.ticks, `${at}.ticks`, problems, 1, 3);
      });
      each("angles", "corner", (m, at) => {
        only(m, ["right", "arcs", "label"], at, problems);
        if (m.right !== undefined && m.right !== true) problems.push(`${at}.right: must be true`);
        if (m.right !== undefined && m.arcs !== undefined)
          problems.push(`${at}: a right angle has its square mark, not arcs`);
        if (m.right === undefined && m.arcs === undefined && m.label === undefined)
          problems.push(`${at}: give right, arcs or a label; null for a corner with no marks`);
        if (m.arcs !== undefined) int(m.arcs, `${at}.arcs`, problems, 1, 3);
        if (m.label !== undefined) text(m.label, `${at}.label`, problems, 5);
      });
      if (sh.letters !== undefined) {
        const letters = list(sh.letters, `${path}.letters`, problems, 0);
        if (Array.isArray(sh.letters) && letters.length !== K)
          problems.push(`${path}.letters: must hold one letter for each corner, ${K}`);
        letters.forEach((l, k) => {
          if (typeof l !== "string" || !names.test(l))
            problems.push(
              `${path}.letters[${k}]: must be a capital letter, maybe with one digit after it`,
            );
        });
      }
      if (sh.label !== undefined) text(sh.label, `${path}.label`, problems, 10);
    });
    if (problems.length > before) return;

    const s = scene as unknown as PlaneScene;
    const { unit } = unitOf(s);
    const shapes = s.shapes.map(corners);
    s.shapes.forEach((_, i) => {
      const p = shapes[i]!;
      const K = p.length;
      for (let k = 0; k < K; k++) {
        const len = distance(p[k]!, p[(k + 1) % K]!) * unit;
        if (len < 24)
          problems.push(
            `shapes[${i}].corners[${(k + 1) % K}]: the side from corners[${k}] is too short to draw; make it at least ${say(24 / unit)} long`,
          );
      }
      if (problems.length > before) return;
      const cross = crossing(p, 1e-6);
      if (cross)
        problems.push(
          `shapes[${i}].corners: the side from corners[${cross[0]}] and the side from corners[${cross[1]}] cross or touch; list the corners in order round the shape`,
        );
      else if (area(p) * unit * unit < 400)
        problems.push(`shapes[${i}].corners: the shape is too thin to draw`);
    });
    if (problems.length > before) return;
    shapes.forEach((p, i) => {
      for (let j = 0; j < i; j++)
        if (overlap(p, shapes[j]!))
          problems.push(
            `shapes[${i}]: overlaps shapes[${j}]; shapes of a figure may touch along their sides, not cover each other`,
          );
    });
    const letterAt = new Map<string, string>();
    const placeOf = new Map<string, string>();
    s.shapes.forEach((sh, i) => {
      sh.letters?.forEach((l, k) => {
        const key = `${sh.corners[k]![0]},${sh.corners[k]![1]}`;
        const had = letterAt.get(key);
        if (had !== undefined && had !== l)
          problems.push(`shapes[${i}].letters[${k}]: the corner is lettered ${had} already`);
        const where_ = placeOf.get(l);
        if (where_ !== undefined && where_ !== key)
          problems.push(`shapes[${i}].letters[${k}]: ${l} names another corner already`);
        letterAt.set(key, l);
        placeOf.set(l, key);
      });
    });
    if (problems.length > before) return;
    // Marks of angles stand on the angles they name.
    const sizes: { at: string; theta: number; arcs: number }[] = [];
    s.shapes.forEach((sh, i) => {
      sh.angles?.forEach((m, k) => {
        if (!m) return;
        const at = `shapes[${i}].angles[${k}]`;
        const { theta } = cornerOf(shapes[i]!, k);
        if (theta >= 179.5) {
          problems.push(
            `${at}: the angle there is ${say(theta)}°, not less than a straight angle; mark only angles under 180°`,
          );
          return;
        }
        if (m.right && Math.abs(theta - 90) > 1)
          problems.push(`${at}.right: the angle is drawn ${say(theta)}°, not a right angle`);
        const degrees = m.label === undefined ? undefined : degreesOf(m.label);
        if (degrees !== undefined && Math.abs(degrees - theta) > 20)
          problems.push(
            `${at}.label: says ${m.label}, but the angle is drawn ${say(theta)}°; draw it closer to its size`,
          );
        if (m.arcs !== undefined && m.arcs > 1) sizes.push({ at, theta, arcs: m.arcs });
      });
    });
    for (const a of sizes)
      for (const b of sizes)
        if (a.at < b.at && a.arcs === b.arcs && Math.abs(a.theta - b.theta) > 2)
          problems.push(
            `${b.at}.arcs: angles with ${a.arcs} arcs are equal, but this one is drawn ${say(b.theta)}° and ${a.at} ${say(a.theta)}°`,
          );
    // The angles of a shape add up as they must.
    s.shapes.forEach((sh, i) => {
      if (!sh.angles) return;
      const K = sh.corners.length;
      const total = (K - 2) * 180;
      let known = 0;
      let unknown = 0;
      sh.angles.forEach((m) => {
        const d = m?.right ? 90 : m?.label === undefined ? undefined : degreesOf(m.label);
        if (d === undefined) unknown++;
        else known += d;
      });
      if (unknown === 0 && Math.abs(known - total) > 0.5)
        problems.push(
          `shapes[${i}].angles: they add up to ${say(known)}°, but the angles of a shape with ${K} corners add up to ${total}°`,
        );
      else if (unknown > 0 && known >= total)
        problems.push(
          `shapes[${i}].angles: the marked ones add up to ${say(known)}° already, and all ${K} angles add up to ${total}°`,
        );
    });
    // Ticked sides are drawn equal and say equal lengths.
    type Side = { at: string; len: number; label?: string; ticks?: number; from: P; to: P };
    const sides: Side[] = [];
    s.shapes.forEach((sh, i) => {
      const p = shapes[i]!;
      p.forEach((a, k) => {
        const b = p[(k + 1) % p.length]!;
        const m = sh.sides?.[k] ?? undefined;
        const side: Side = { at: `shapes[${i}].sides[${k}]`, len: distance(a, b), from: a, to: b };
        if (m?.label !== undefined) side.label = m.label;
        if (m?.ticks !== undefined) side.ticks = m.ticks;
        sides.push(side);
      });
    });
    const lengths = sides.flatMap((x) => {
      const l = x.label === undefined ? undefined : lengthOf(x.label);
      return l ? [{ side: x, ...l }] : [];
    });
    const withUnits = lengths.filter((l) => l.unit !== "").length;
    const comparable = withUnits === 0 || withUnits === lengths.length;
    if (!comparable) {
      const bare = lengths.find((l) => l.unit === "")!;
      const unit = lengths.find((l) => l.unit !== "")!;
      problems.push(
        `${bare.side.at}.label: says ${bare.side.label} with no unit, but ${unit.side.at} says ${unit.side.label}; give every length its unit, or none`,
      );
    }
    const mm = (l: { value: number; unit: string }) => l.value * (lengthUnits[l.unit] ?? 1);
    for (const a of sides)
      for (const b of sides) {
        if (a.at >= b.at || a.ticks === undefined || a.ticks !== b.ticks) continue;
        if (Math.abs(a.len - b.len) > 0.02 * Math.max(a.len, b.len))
          problems.push(
            `${b.at}.ticks: sides with ${a.ticks} tick${a.ticks === 1 ? "" : "s"} are equal, but this one is drawn ${say(b.len)} long and ${a.at} ${say(a.len)}`,
          );
        const la = lengths.find((l) => l.side === a);
        const lb = lengths.find((l) => l.side === b);
        if (comparable && la && lb && Math.abs(mm(la) - mm(lb)) > 1e-9)
          problems.push(
            `${b.at}.label: says ${b.label}, but its ticks make it equal to ${a.at}, ${a.label}`,
          );
      }
    if (comparable && lengths.length >= 2) {
      const ratios = lengths.map((l) => ({ l, r: l.side.len / mm(l) }));
      const lo = ratios.reduce((x, y) => (y.r < x.r ? y : x), ratios[0]!);
      const hi = ratios.reduce((x, y) => (y.r > x.r ? y : x), ratios[0]!);
      if (hi.r > 1.75 * lo.r)
        problems.push(
          `${hi.l.side.at}.label: says ${hi.l.side.label} and is drawn ${say(hi.l.side.len)} long, but ${lo.l.side.at} says ${lo.l.side.label} and is drawn ${say(lo.l.side.len)}; draw the sides closer to the scale of their labels`,
        );
    }
    // In a shape whose sides all run across or up and down, the lengths going
    // one way add up to those going back.
    if (comparable)
      s.shapes.forEach((_, i) => {
        const p = shapes[i]!;
        const ways = new Map<string, { sum: number; open: number }>();
        let straight = true;
        p.forEach((a, k) => {
          const way = heading(a, p[(k + 1) % p.length]!);
          if (
            !["right", "left", "up", "down"].includes(way) ||
            (a.x !== p[(k + 1) % p.length]!.x && a.y !== p[(k + 1) % p.length]!.y)
          )
            straight = false;
          const l = lengths.find((x) => x.side.at === `shapes[${i}].sides[${k}]`);
          const w = ways.get(way) ?? { sum: 0, open: 0 };
          if (l) w.sum += mm(l);
          else w.open++;
          ways.set(way, w);
        });
        if (!straight) return;
        for (const [one, other] of [
          ["right", "left"],
          ["down", "up"],
        ] as const) {
          const a = ways.get(one) ?? { sum: 0, open: 0 };
          const b = ways.get(other) ?? { sum: 0, open: 0 };
          const say_ = (v: number) =>
            say(withUnits > 0 ? v / 10 : v) + (withUnits > 0 ? " cm" : "");
          if (a.open === 0 && b.open === 0 && Math.abs(a.sum - b.sum) > 1e-9)
            problems.push(
              `shapes[${i}].sides: the sides going ${one} add up to ${say_(a.sum)} and those going ${other} to ${say_(b.sum)}; in a closed shape they are equal`,
            );
          else if (a.open === 0 && b.open > 0 && b.sum >= a.sum - 1e-9)
            problems.push(
              `shapes[${i}].sides: the labelled sides going ${other} add up to ${say_(b.sum)} already, as much as all the sides going ${one}, ${say_(a.sum)}`,
            );
          else if (b.open === 0 && a.open > 0 && a.sum >= b.sum - 1e-9)
            problems.push(
              `shapes[${i}].sides: the labelled sides going ${one} add up to ${say_(a.sum)} already, as much as all the sides going ${other}, ${say_(b.sum)}`,
            );
        }
      });
    if (problems.length > before) return;
    for (const p of layout(s).problems) problems.push(p);
  },
  draw(scene: Obj, pen: Pen) {
    const s = scene as unknown as PlaneScene;
    const own = (t: string) => pen.tongue.own(t);
    const rooms = pen.tongue.phone ? phoneRooms : [];
    const roomy = rooms.map((room) => layout(s, own, room)).find((l) => l.problems.length === 0);
    let l = roomy ?? layout(s, own);
    // A text in another language may be wider than the English one the check found room for, and
    // find none: it then stands where the English one does, rather than be left out.
    if (l.problems.length > 0) {
      const placed = layout(s);
      l = { ...placed, labels: placed.labels.map((t) => ({ ...t, text: own(t.text) })) };
    }
    const dx = margin - l.box.x0;
    const dy = margin - l.box.y0;
    const at = (q: P): P => ({ x: q.x + dx, y: q.y + dy });
    s.shapes.forEach((sh, i) => {
      pen.el("path", {
        class: "shape",
        d: poly(l.polys[i]!.map(at)),
        fill: colors[sh.color ?? "white"].fill,
        stroke: ink,
        "stroke-width": outline,
        "stroke-linejoin": "round",
      });
    });
    const move = `translate(${n(dx)} ${n(dy)})`;
    for (const d of l.rights)
      pen.el("path", {
        class: "right",
        d,
        transform: move,
        fill: "none",
        stroke: ink,
        "stroke-width": 2,
        "stroke-linejoin": "round",
      });
    for (const d of l.arcs)
      pen.el("path", {
        class: "arc",
        d,
        transform: move,
        fill: "none",
        stroke: ink,
        "stroke-width": 2,
      });
    for (const [a, b] of l.ticks)
      pen.el("path", {
        class: "tick",
        d: poly([at(a), at(b)], false),
        stroke: ink,
        "stroke-width": 2.2,
        "stroke-linecap": "round",
      });
    for (const t of l.labels) {
      const q = at(t.at);
      drawLabel(pen, q.x, q.y, t.text, t.size, t.fill);
    }
    return { width: l.box.x1 - l.box.x0 + 2 * margin, height: l.box.y1 - l.box.y0 + 2 * margin };
  },
  describe(scene: Obj, tongue: Tongue = english) {
    const s = scene as unknown as PlaneScene;
    if (tongue.lang === "ru") return describeRu(s, tongue);
    const shapes = s.shapes.map(corners);
    const all = shapes.flat();
    const whole = boxOf(all);
    const several = s.shapes.length > 1;
    const out: string[] = [];
    if (several)
      out.push(`A figure made of ${s.shapes.length} shapes that touch along their sides.`);
    s.shapes.forEach((sh, i) => {
      const p = shapes[i]!;
      const K = p.length;
      const name = (k: number) => sh.letters?.[k % K] ?? `corner ${(k % K) + 1}`;
      const box = boxOf(p);
      const color = colors[sh.color ?? "white"].word;
      const what = kindOf(sh, p);
      const head = several
        ? `Shape ${i + 1}, ${placeWords(where(centroid(p), whole))} of the figure, is ${article(color)} ${what}`
        : `${capital(article(color))} ${what}`;
      const square = p.every((a, k) => a.x === p[(k + 1) % K]!.x || a.y === p[(k + 1) % K]!.y);
      let shape = head;
      if (square && K > 4) {
        const { outward, inward } = turnsOf(p);
        shape += `; all its sides run straight across or straight up and down, so its corners are right angles: ${outward} pointing outwards and ${inward} pointing inwards`;
      }
      out.push(`${shape}.`);
      const sideWords = (k: number) => {
        const m = sh.sides?.[k] ?? undefined;
        return [
          m?.label === undefined
            ? ""
            : m.label === "?"
              ? "labelled with a question mark"
              : `labelled ${m.label}`,
          m?.ticks ? `marked with ${countWord(m.ticks)} tick${m.ticks === 1 ? "" : "s"}` : "",
        ].filter(Boolean);
      };
      if (isRectangle(p)) {
        const at = (k: number) => {
          const a = p[k]!;
          const b = p[(k + 1) % K]!;
          if (a.y === b.y) return a.y === box.y0 ? "top" : "bottom";
          return a.x === box.x0 ? "left" : "right";
        };
        if (sh.letters)
          out.push(
            `Its corners: ${listOf(p.map((q, k) => `${name(k)} at the ${where(q, box)}`))}.`,
          );
        const marked = p.map((_, k) => ({ k, words: sideWords(k) })).filter((x) => x.words.length);
        if (marked.length === 0) out.push("Its sides carry no marks.");
        else
          out.push(
            `${capital(marked.map((x) => `its ${at(x.k)} side is ${listOf(x.words)}`).join("; "))}${marked.length < 4 ? "; the other sides carry no marks" : ""}.`,
          );
      } else {
        const marked = p.some((_, k) => sideWords(k).length > 0);
        const steps = p.map((a, k) => {
          const words = sideWords(k);
          const to = k + 1 === K ? `back to ${name(0)}` : `to ${name(k + 1)}`;
          const way = `${to} going ${heading(a, p[(k + 1) % K]!)}`;
          if (!marked) return way;
          return `${way}, ${words.length ? listOf(words) : "unlabelled"}`;
        });
        out.push(
          `Going round from ${name(0)} at the ${where(p[0]!, box)}: ${steps.join("; ")}.${marked ? "" : " Its sides carry no marks."}`,
        );
      }
      const angles = (sh.angles ?? []).flatMap((m, k) => {
        if (!m) return [];
        const label =
          m.label === undefined
            ? ""
            : m.label === "?"
              ? ", labelled with a question mark"
              : `, labelled ${m.label}`;
        if (m.right) return [`at ${name(k)} a right-angle mark${label}`];
        const arcs = m.arcs ?? 1;
        return [`at ${name(k)} ${countWord(arcs)} arc${arcs === 1 ? "" : "s"}${label}`];
      });
      if (angles.length > 0) out.push(`Angles marked: ${angles.join("; ")}.`);
      if (sh.label)
        out.push(`Written inside it: ${sh.label === "?" ? "a question mark" : `"${sh.label}"`}.`);
    });
    if (s.shapes.some((sh) => sh.sides?.some((m) => m?.ticks)))
      out.push("Sides with the same number of ticks are equal.");
    if (s.shapes.some((sh) => sh.angles?.some((m) => (m?.arcs ?? 1) > 1)))
      out.push("Angles with the same number of arcs, two or more, are equal.");
    for (const t of touching(shapes)) {
      const sh = s.shapes[t.j]!;
      const K = shapes[t.j]!.length;
      const named = (k: number) => sh.letters?.[k % K] ?? `corner ${(k % K) + 1}`;
      const side =
        typeof t.side === "number"
          ? `side from ${named(t.side)} to ${named(t.side + 1)}`
          : `${t.side} side`;
      out.push(
        `Shape ${t.i + 1} lies against ${t.part ? "part of " : ""}shape ${t.j + 1}'s ${side}.`,
      );
    }
    // Corners are named "corner 1", "corner 2" only where the picture gives no letter.
    if (/\bcorner \d/.test(out.join(" ")))
      out.splice(
        several ? 1 : 0,
        0,
        several
          ? "Corners that carry no letter in the picture are numbered here from 1, going round each shape."
          : "The corners are not lettered in the picture; here they are numbered from 1, going round the shape.",
      );
    return out.join(" ");
  },
};

// --- words in Russian ------------------------------------------------------------------------

const angleRu = noun("m", "угол", "угла", "углов", "углы");

/** The shapes by their corners in Russian, past the triangle and the rectangle; all masculine. */
const polygonsRu: Readonly<Record<number, string>> = {
  3: "треугольник",
  4: "четырёхугольник",
  5: "пятиугольник",
  6: "шестиугольник",
  7: "семиугольник",
  8: "восьмиугольник",
  9: "девятиугольник",
  10: "десятиугольник",
  11: "одиннадцатиугольник",
  12: "двенадцатиугольник",
};

const kindsRu: Readonly<Record<string, string>> = { square: "квадрат", rectangle: "прямоугольник" };

const placesRu: Readonly<Record<string, string>> = {
  top: "вверху",
  bottom: "внизу",
  left: "слева",
  right: "справа",
  middle: "в середине",
};

/** whereRu says where a point lies in a box: "вверху слева", "внизу", "в середине". */
const whereRu = (p: P, box: Box) =>
  where(p, box)
    .split(" ")
    .map((w) => placesRu[w])
    .join(" ");

const headingsRu: Readonly<Record<string, string>> = {
  right: "вправо",
  left: "влево",
  up: "вверх",
  down: "вниз",
  "up and to the right": "вверх и вправо",
  "up and to the left": "вверх и влево",
  "down and to the right": "вниз и вправо",
  "down and to the left": "вниз и влево",
};

const sidesRu: Readonly<Record<string, { nom: string; dat: string }>> = {
  top: { nom: "верхняя", dat: "верхней" },
  bottom: { nom: "нижняя", dat: "нижней" },
  left: { nom: "левая", dat: "левой" },
  right: { nom: "правая", dat: "правой" },
};

// Ticks and arcs number one to three, as the check allows.
const ticksRu = ["", "одной чёрточкой", "двумя чёрточками", "тремя чёрточками"];
const arcsRu = ["", "одна дуга", "две дуги", "три дуги"];

type Case = "nom" | "gen" | "dat";
const cornerRu: Readonly<Record<Case, string>> = { nom: "вершина", gen: "вершины", dat: "вершине" };

/** describeRu says a plane scene in Russian, as describe does in English. */
function describeRu(s: PlaneScene, tongue: Tongue): string {
  const shapes = s.shapes.map(corners);
  const whole = boxOf(shapes.flat());
  const several = s.shapes.length > 1;
  const out: string[] = [];
  let numbered = false;
  const namer = (sh: PlaneShape, K: number) => (k: number, form: Case) => {
    const letter = sh.letters?.[k % K];
    if (letter !== undefined) return letter;
    numbered = true;
    return `${cornerRu[form]} ${(k % K) + 1}`;
  };
  if (several)
    out.push(
      `Фигура из ${s.shapes.length} ${plural(s.shapes.length, "части", "частей", "частей")}, которые прилегают друг к другу сторонами.`,
    );
  s.shapes.forEach((sh, i) => {
    const p = shapes[i]!;
    const K = p.length;
    const name = namer(sh, K);
    const box = boxOf(p);
    const kind = kindOf(sh, p);
    const what = `${colorsRu[sh.color ?? "white"].m} ${kindsRu[kind] ?? polygonsRu[K]}`;
    let shape = several
      ? `Часть ${i + 1}, ${whereRu(centroid(p), whole)}, — ${what}`
      : capital(what);
    if (K > 4 && p.every((a, k) => a.x === p[(k + 1) % K]!.x || a.y === p[(k + 1) % K]!.y)) {
      const { outward, inward } = turnsOf(p);
      shape += `; все его стороны идут строго по горизонтали или по вертикали, поэтому все его углы прямые: ${counted(outward, angleRu)} ${plural(outward, "смотрит", "смотрят", "смотрят")} наружу, ${counted(inward, angleRu)} — внутрь`;
    }
    out.push(`${shape}.`);
    const sideWords = (k: number) => {
      const m = sh.sides?.[k] ?? undefined;
      return [
        m?.label === undefined
          ? ""
          : m.label === "?"
            ? "подписана знаком вопроса"
            : `подписана ${tongue.own(m.label)}`,
        m?.ticks ? `отмечена ${ticksRu[m.ticks]}` : "",
      ].filter(Boolean);
    };
    if (isRectangle(p)) {
      const at = (k: number) => {
        const a = p[k]!;
        const b = p[(k + 1) % K]!;
        if (a.y === b.y) return a.y === box.y0 ? "top" : "bottom";
        return a.x === box.x0 ? "left" : "right";
      };
      if (sh.letters)
        out.push(`Вершины: ${listRu(p.map((q, k) => `${name(k, "nom")} ${whereRu(q, box)}`))}.`);
      const marked = p.map((_, k) => ({ k, words: sideWords(k) })).filter((x) => x.words.length);
      if (marked.length === 0) out.push("На его сторонах пометок нет.");
      else
        out.push(
          `${capital(marked.map((x) => `${sidesRu[at(x.k)]!.nom} сторона ${x.words.join(" и ")}`).join("; "))}${marked.length < 4 ? "; на остальных сторонах пометок нет" : ""}.`,
        );
    } else {
      const marked = p.some((_, k) => sideWords(k).length > 0);
      const steps = p.map((a, k) => {
        const words = sideWords(k);
        const to = k + 1 === K ? `обратно к ${name(0, "dat")}` : `к ${name(k + 1, "dat")}`;
        const way = `${to} — ${headingsRu[heading(a, p[(k + 1) % K]!)]}`;
        if (!marked) return way;
        return `${way}, ${words.length ? `сторона ${words.join(" и ")}` : "сторона без пометок"}`;
      });
      out.push(
        `Обход от ${name(0, "gen")} ${whereRu(p[0]!, box)}: ${steps.join("; ")}.${marked ? "" : " На его сторонах пометок нет."}`,
      );
    }
    const angles = (sh.angles ?? []).flatMap((m, k) => {
      if (!m) return [];
      const letter = sh.letters?.[k];
      const angle = letter === undefined ? `угол при ${name(k, "dat")}` : `угол ${letter}`;
      const label =
        m.label === undefined
          ? ""
          : m.label === "?"
            ? " и знак вопроса"
            : ` и подпись ${tongue.own(m.label)}`;
      return [`${angle} — ${m.right ? "знак прямого угла" : arcsRu[m.arcs ?? 1]}${label}`];
    });
    if (angles.length > 0) out.push(`Отмечены углы: ${angles.join("; ")}.`);
    if (sh.label)
      out.push(
        sh.label === "?" ? "Внутри — знак вопроса." : `Внутри написано: «${tongue.own(sh.label)}».`,
      );
  });
  if (s.shapes.some((sh) => sh.sides?.some((m) => m?.ticks)))
    out.push("Стороны с одинаковым числом чёрточек равны.");
  if (s.shapes.some((sh) => sh.angles?.some((m) => (m?.arcs ?? 1) > 1)))
    out.push("Углы с одинаковым числом дуг, если их две или больше, равны.");
  for (const t of touching(shapes)) {
    const sh = s.shapes[t.j]!;
    const named = namer(sh, shapes[t.j]!.length);
    const side =
      typeof t.side === "number"
        ? `стороне от ${named(t.side, "gen")} до ${named(t.side + 1, "gen")}`
        : `${sidesRu[t.side]!.dat} стороне`;
    out.push(
      `Часть ${t.i + 1} прилегает к ${side} части ${t.j + 1}${t.part ? ", но не по всей её длине" : ""}.`,
    );
  }
  if (numbered)
    out.splice(
      several ? 1 : 0,
      0,
      several
        ? "Вершины, у которых на рисунке нет буквы, здесь пронумерованы с 1 по порядку обхода каждой части."
        : "Вершины на рисунке не подписаны буквами; здесь они пронумерованы с 1 по порядку обхода.",
    );
  return out.join(" ");
}
