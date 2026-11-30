import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { isObject } from "../objects.ts";
import { type Pen, textWidth } from "../pen.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems } from "../read.ts";
import { colors, ink, soft } from "../style.ts";
import { type P, poly } from "../svg.ts";
import { drawThing, wordOf } from "../things.ts";
import { article, capital, listOf } from "../words.ts";
import {
  edgeName,
  edgeOf,
  facing,
  hiddenEdges,
  measuresOf,
  type Place,
  placeOf,
  project,
  type Shape,
  type SolidName,
  shapeOf,
  sidesOf,
  solidNames,
} from "./frame-parts.ts";

/**
 * Frame: the wire frame of a solid — a cube, a cuboid, a prism or a pyramid
 * on a base of 3 to 6 sides, or an octahedron —, drawn in the oblique
 * projection of solids. Its corners are named by letters in a fixed order,
 * written beside them or not: round the bottom (or the base, or the middle
 * of an octahedron) anticlockwise seen from above, starting at the front,
 * then the top ones above them in the same order, or the top of a pyramid; an
 * octahedron's top is A and its bottom the last. A corner may hold a number
 * or "?" in a circle, or a thing — an ant, a ladybird —; an edge a number or
 * "?" in a box on its middle. A wire may be missing, drawn faint and dotted;
 * a walk along the wires is drawn as a band from a dot to an arrow; edges a
 * solid would hide may be drawn dashed, the faces in sight shaded. A cuboid
 * with a size is drawn to it, its width written under AB, its depth beside BC
 * and its height beside AE. The words name every corner, edge and mark, so that a
 * walk or a sum can be read from them as from the picture.
 */
export type FrameMark = { at: string; number?: number; ask?: true; thing?: string };
export type FrameScene = {
  kind: "frame";
  solid: SolidName;
  sides?: number;
  size?: [number, number, number];
  letters?: boolean;
  hidden?: boolean;
  marks?: FrameMark[];
  missing?: string[];
  walk?: string[];
};

export { edgeName, edgeOf, type Place, placeOf, type Shape, shapeOf } from "./frame-parts.ts";

const mostWalk = 30;
const widest = 420;
const tallest = 280;
const largest = 165;
const ring = 15;
const dotR = 4.5;
const thingSize = 36;
const tagH = 22;
const letterGap = 9;

/** markOf finds the mark at a place, if any. */
export function markOf(scene: FrameScene, shape: Shape, place: Place): FrameMark | undefined {
  return (scene.marks ?? []).find((m) => {
    const p = placeOf(shape, m.at);
    return p !== undefined && JSON.stringify(p) === JSON.stringify(place);
  });
}

/** missingOf says, for each edge of the shape, whether its wire is missing. */
export function missingOf(scene: FrameScene, shape: Shape): boolean[] {
  const gone = new Set(
    (scene.missing ?? []).map((m) => {
      const p = placeOf(shape, m);
      return p && "edge" in p ? p.edge : -1;
    }),
  );
  return shape.edges.map((_, i) => gone.has(i));
}

// --- the layout --------------------------------------------------------------------------------

type Tag = { x: number; y: number; w: number; text: string; edge: number };
type Circle = { x: number; y: number; r: number; corner: number };
type Laid = {
  shape: Shape;
  at: P[];
  tags: Tag[];
  circles: Circle[];
  letters: { x: number; y: number; text: string }[];
  width: number;
  height: number;
};

function numberText(m: FrameMark): string {
  return m.ask ? "?" : String(m.number);
}

/**
 * clashOf says what a box on an edge would lie on — another box, a corner's
 * circle, or another wire crossing it, which would leave unclear whose
 * number it is —, or nothing.
 */
function clashOf(
  t: Tag,
  tags: readonly Tag[],
  circles: readonly Circle[],
  shape: Shape,
  at: readonly P[],
): string | undefined {
  for (const u of tags)
    if (Math.abs(t.x - u.x) < (t.w + u.w) / 2 + 2 && Math.abs(t.y - u.y) < tagH + 2)
      return `the number on ${edgeName(shape, u.edge)}`;
  for (const c of circles)
    if (boxGap(c, t.x, t.y, t.w, tagH) < c.r + 2) return `the mark at ${shape.names[c.corner]}`;
  for (const [e, [a, b]] of shape.edges.entries()) {
    if (e === t.edge) continue;
    const crosses = [0, 0.25, 0.5, 0.75, 1].some((f) => {
      const p = {
        x: at[a]!.x + f * (at[b]!.x - at[a]!.x),
        y: at[a]!.y + f * (at[b]!.y - at[a]!.y),
      };
      return boxGap(p, t.x, t.y, t.w, tagH) < 1;
    });
    if (crosses || segmentGap(t, at[a]!, at[b]!) < tagH / 2)
      return `the edge ${edgeName(shape, e)}`;
  }
  return undefined;
}

/** Where along its edge a box may sit, the middle first. */
const slides = [0.5, 0.42, 0.58, 0.35, 0.65, 0.3, 0.7];

/** The edges beside which a cuboid's width, depth and height are written. */
const measuredEdges = ["AB", "BC", "AE"];

/**
 * measureTags writes a cuboid's measures in boxes just outside the frame,
 * beside the front edge at the bottom, the edge at the bottom right and the
 * front edge on the left, where no other wire runs.
 */
function measureTags(shape: Shape, at: readonly P[], measures: readonly number[]): Tag[] {
  const mid = {
    x: at.reduce((m, p) => m + p.x, 0) / at.length,
    y: at.reduce((m, p) => m + p.y, 0) / at.length,
  };
  return measuredEdges.map((name) => {
    const edge = shape.edges.findIndex((_, e) => edgeName(shape, e) === name);
    const [a, b] = shape.edges[edge]!;
    const m = { x: (at[a]!.x + at[b]!.x) / 2, y: (at[a]!.y + at[b]!.y) / 2 };
    const len = Math.hypot(at[b]!.x - at[a]!.x, at[b]!.y - at[a]!.y);
    let n = { x: -(at[b]!.y - at[a]!.y) / len, y: (at[b]!.x - at[a]!.x) / len };
    if ((m.x - mid.x) * n.x + (m.y - mid.y) * n.y < 0) n = { x: -n.x, y: -n.y };
    const text = String(measures[edge]);
    const w = Math.max(26, textWidth(text, 15) + 12);
    const reach = (Math.abs(n.x) * w) / 2 + (Math.abs(n.y) * tagH) / 2 + 5;
    return { x: m.x + n.x * reach, y: m.y + n.y * reach, w, text, edge };
  });
}

/**
 * tagsOf lists the boxes of numbers on edges, or a cuboid's measures. A
 * number sits on the middle of its edge, or slides along it, the edges
 * nearest the eye first, until it is clear of the boxes before it, the
 * circles and the other wires.
 */
function tagsOf(
  scene: FrameScene,
  shape: Shape,
  at: readonly P[],
  circles: readonly Circle[],
): Tag[] {
  const measures = measuresOf(scene);
  if (measures) return measureTags(shape, at, measures);
  const depth = (e: number) =>
    shape.points[shape.edges[e]![0]]![1] + shape.points[shape.edges[e]![1]]![1];
  const order = shape.edges.map((_, i) => i).sort((a, b) => depth(a) - depth(b) || a - b);
  const tags: Tag[] = [];
  for (const i of order) {
    const [a, b] = shape.edges[i]!;
    const mark = markOf(scene, shape, { edge: i });
    if (!mark || mark.thing !== undefined) continue;
    const text = numberText(mark);
    const w = Math.max(26, textWidth(text, 15) + 12);
    const tagAt = (f: number): Tag => ({
      x: at[a]!.x + f * (at[b]!.x - at[a]!.x),
      y: at[a]!.y + f * (at[b]!.y - at[a]!.y),
      w,
      text,
      edge: i,
    });
    const clear = slides.map((f) => tagAt(f)).find((t) => !clashOf(t, tags, circles, shape, at));
    tags.push(clear ?? tagAt(0.5));
  }
  return tags.sort((m, k) => m.edge - k.edge);
}

function circlesOf(scene: FrameScene, shape: Shape, at: readonly P[]): Circle[] {
  return shape.names.flatMap((_, i) => {
    const mark = markOf(scene, shape, { corner: i });
    if (!mark) return [];
    const r = mark.thing === undefined ? ring : thingSize / 2;
    return [{ x: at[i]!.x, y: at[i]!.y, r, corner: i }];
  });
}

/** segmentGap is how far a point lies from a segment. */
function segmentGap(p: P, a: P, b: P): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}

/** boxGap is how far a point lies outside a box centred at x, y, w wide and h high. */
function boxGap(p: P, x: number, y: number, w: number, h: number): number {
  const dx = Math.max(0, Math.abs(p.x - x) - w / 2);
  const dy = Math.max(0, Math.abs(p.y - y) - h / 2);
  return Math.hypot(dx, dy);
}

/**
 * lettersOf puts each corner's letter where it keeps furthest from every
 * wire, circle, box and letter before it, of sixteen places round the
 * corner, the way out from the middle of the frame first among equals.
 */
function lettersOf(
  shape: Shape,
  at: readonly P[],
  circles: readonly Circle[],
  tags: readonly Tag[],
): { x: number; y: number; text: string }[] {
  const mid = {
    x: at.reduce((m, p) => m + p.x, 0) / at.length,
    y: at.reduce((m, p) => m + p.y, 0) / at.length,
  };
  const placed: { x: number; y: number; text: string }[] = [];
  shape.names.forEach((name, i) => {
    const own = circles.find((c) => c.corner === i);
    const reach = (own ? own.r : dotR) + letterGap + 2;
    const out = { x: at[i]!.x - mid.x, y: at[i]!.y - mid.y };
    const len = Math.hypot(out.x, out.y) || 1;
    let best: { x: number; y: number; score: number } | undefined;
    for (let k = 0; k < 16; k++) {
      const t = (k * Math.PI) / 8;
      const p = { x: at[i]!.x + reach * Math.cos(t), y: at[i]!.y + reach * Math.sin(t) };
      const gaps = [
        ...shape.edges.map(([a, b]) => segmentGap(p, at[a]!, at[b]!) - letterGap),
        ...circles
          .filter((c) => c.corner !== i)
          .map((c) => Math.hypot(p.x - c.x, p.y - c.y) - c.r - letterGap),
        ...at.map((c, j) => (j === i ? 99 : Math.hypot(p.x - c.x, p.y - c.y) - dotR - letterGap)),
        ...tags.map((g) => boxGap(p, g.x, g.y, g.w, tagH) - letterGap),
        ...placed.map((l) => Math.hypot(p.x - l.x, p.y - l.y) - 2 * letterGap),
      ];
      const clear = Math.min(8, ...gaps);
      const outward = (Math.cos(t) * out.x + Math.sin(t) * out.y) / len;
      const score = clear + outward * 0.5;
      if (!best || score > best.score + 1e-9) best = { ...p, score };
    }
    placed.push({ x: best!.x, y: best!.y, text: name });
  });
  return placed;
}

/** layout places the frame on the page, with its circles, boxes and letters. */
function layout(scene: FrameScene): Laid {
  const shape = shapeOf(scene);
  const flat = shape.points.map((p) => project(p));
  const xs = flat.map((p) => p.x);
  const ys = flat.map((p) => p.y);
  const w = Math.max(...xs) - Math.min(...xs);
  const h = Math.max(...ys) - Math.min(...ys);
  const s = Math.min(largest, widest / w, tallest / h);
  const raw = flat.map((p) => ({ x: s * (p.x - Math.min(...xs)), y: s * (Math.max(...ys) - p.y) }));
  const circles = circlesOf(scene, shape, raw);
  const tags = tagsOf(scene, shape, raw, circles);
  const letters = scene.letters ? lettersOf(shape, raw, circles, tags) : [];
  const lo = {
    x: Math.min(
      ...raw.map((p) => p.x - dotR),
      ...circles.map((c) => c.x - c.r),
      ...tags.map((t) => t.x - t.w / 2),
      ...letters.map((l) => l.x - letterGap),
    ),
    y: Math.min(
      ...raw.map((p) => p.y - dotR),
      ...circles.map((c) => c.y - c.r),
      ...tags.map((t) => t.y - tagH / 2),
      ...letters.map((l) => l.y - letterGap),
    ),
  };
  const hi = {
    x: Math.max(
      ...raw.map((p) => p.x + dotR),
      ...circles.map((c) => c.x + c.r),
      ...tags.map((t) => t.x + t.w / 2),
      ...letters.map((l) => l.x + letterGap),
    ),
    y: Math.max(
      ...raw.map((p) => p.y + dotR),
      ...circles.map((c) => c.y + c.r),
      ...tags.map((t) => t.y + tagH / 2),
      ...letters.map((l) => l.y + letterGap),
    ),
  };
  const dx = margin + 4 - lo.x;
  const dy = margin + 4 - lo.y;
  const move = <T extends { x: number; y: number }>(p: T): T => ({
    ...p,
    x: p.x + dx,
    y: p.y + dy,
  });
  return {
    shape,
    at: raw.map((p) => move(p)),
    tags: tags.map((p) => move(p)),
    circles: circles.map((p) => move(p)),
    letters: letters.map((p) => move(p)),
    width: hi.x - lo.x + 2 * (margin + 4),
    height: hi.y - lo.y + 2 * (margin + 4),
  };
}

// --- the check ---------------------------------------------------------------------------------

function checkSolid(scene: Obj, problems: Problems): SolidName | undefined {
  const before = problems.length;
  const solid = oneOf(scene.solid, solidNames, "solid", problems);
  if (problems.length > before) return undefined;
  if (scene.sides !== undefined) {
    if (solid !== "prism" && solid !== "pyramid")
      problems.push("sides: only a prism or a pyramid has a base of so many sides");
    else int(scene.sides, "sides", problems, 3, 6);
  }
  if (scene.size !== undefined) {
    if (solid !== "cuboid") problems.push("size: only a cuboid has a size, [width, depth, height]");
    else if (
      !Array.isArray(scene.size) ||
      scene.size.length !== 3 ||
      !scene.size.every((v) => typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 9)
    )
      problems.push("size: must be [width, depth, height], whole numbers from 1 to 9");
  }
  for (const flag of ["letters", "hidden"] as const)
    if (scene[flag] !== undefined && typeof scene[flag] !== "boolean")
      problems.push(`${flag}: must be true or false`);
  return problems.length > before ? undefined : solid;
}

function checkMissing(scene: Obj, shape: Shape, problems: Problems): void {
  if (scene.missing === undefined) return;
  const seen = new Set<number>();
  list(scene.missing, "missing", problems, 1, shape.edges.length - 1).forEach((m, i) => {
    const path = `missing[${i}]`;
    const place = typeof m === "string" ? placeOf(shape, m) : undefined;
    if (!place || !("edge" in place)) {
      problems.push(`${path}: must be an edge, by the letters of its two corners, as "AB"`);
      return;
    }
    if (seen.has(place.edge)) problems.push(`${path}: the edge ${m} is missing already`);
    seen.add(place.edge);
  });
}

function checkMarks(scene: Obj, shape: Shape, problems: Problems): void {
  if (scene.marks === undefined) return;
  const taken = new Map<string, number>();
  const gone = missingOf(scene as unknown as FrameScene, shape);
  const sized = scene.solid === "cuboid" && scene.size !== undefined;
  list(scene.marks, "marks", problems, 1, shape.names.length + shape.edges.length).forEach(
    (m, i) => {
      const path = `marks[${i}]`;
      if (!isObj(m)) {
        problems.push(`${path}: must be a mark, as {"at": "A", "number": 3}`);
        return;
      }
      only(m, ["at", "number", "ask", "thing"], path, problems, "a mark");
      const place = typeof m.at === "string" ? placeOf(shape, m.at) : undefined;
      if (!place) {
        problems.push(
          `${path}.at: must be a corner, as "A", or an edge, as "AB": the corners are ${shape.names.join(", ")}`,
        );
        return;
      }
      const has = (["number", "ask", "thing"] as const).filter((k) => m[k] !== undefined);
      if (has.length !== 1) {
        problems.push(`${path}: give one of number, ask or thing`);
        return;
      }
      if (m.number !== undefined) int(m.number, `${path}.number`, problems, -99, 999);
      if (m.ask !== undefined && m.ask !== true) problems.push(`${path}.ask: must be true`);
      if (m.thing !== undefined) {
        if (typeof m.thing !== "string" || !isObject(m.thing))
          problems.push(`${path}.thing: must be an object of the list, as "animal.ant"`);
        if ("edge" in place) problems.push(`${path}.thing: a thing stands at a corner`);
      }
      const key = JSON.stringify(place);
      const before = taken.get(key);
      if (before !== undefined) problems.push(`${path}.at: marks[${before}] stands there too`);
      else taken.set(key, i);
      if ("edge" in place && gone[place.edge])
        problems.push(`${path}.at: the edge ${m.at} is missing`);
      if ("edge" in place && sized)
        problems.push(
          `${path}.at: a cuboid with a size has its measures on its edges; mark only corners`,
        );
    },
  );
}

function checkWalk(scene: Obj, shape: Shape, problems: Problems): void {
  if (scene.walk === undefined) return;
  const gone = missingOf(scene as unknown as FrameScene, shape);
  const walk = list(scene.walk, "walk", problems, 2, mostWalk);
  walk.forEach((c, k) => {
    const path = `walk[${k}]`;
    const at = typeof c === "string" ? shape.names.indexOf(c) : -1;
    if (at < 0 || typeof c !== "string" || c.length !== 1) {
      problems.push(`${path}: must be a corner's letter: ${shape.names.join(", ")}`);
      return;
    }
    if (k === 0) return;
    const from = shape.names.indexOf(walk[k - 1] as string);
    if (from < 0) return;
    const edge = edgeOf(shape, from, at);
    if (edge < 0) problems.push(`${path}: no edge joins ${walk[k - 1]} and ${c}`);
    else if (gone[edge])
      problems.push(`${path}: the wire between ${walk[k - 1]} and ${c} is missing`);
  });
}

/** checkRoom refuses marks that the drawing would crowd: circles or boxes on each other or on a wire. */
function checkRoom(scene: FrameScene, problems: Problems): void {
  const { shape, at, circles, tags } = layout(scene);
  const where = (corner: number) =>
    (scene.marks ?? []).findIndex((m) => {
      const p = placeOf(shape, m.at);
      return p !== undefined && "corner" in p && p.corner === corner;
    });
  // A size may draw a corner on a wire it is not on, as when the depth puts the back edge on the
  // front one, or two corners so near that their letters would not fit.
  if (scene.size)
    shape.names.forEach((name, i) => {
      for (const [j, other] of shape.names.entries())
        if (j > i && Math.hypot(at[i]!.x - at[j]!.x, at[i]!.y - at[j]!.y) < 24)
          problems.push(
            `size: drawn, the corners ${name} and ${other} would lie too close together; give measures nearer one another`,
          );
      shape.edges.forEach(([a, b], e) => {
        if (a !== i && b !== i && segmentGap(at[i]!, at[a]!, at[b]!) < 8)
          problems.push(
            `size: drawn, the corner ${name} would lie on the edge ${edgeName(shape, e)}; give the cuboid other measures`,
          );
      });
    });
  const tagWhere = (edge: number) =>
    (scene.marks ?? []).findIndex((m) => {
      const p = placeOf(shape, m.at);
      return p !== undefined && "edge" in p && p.edge === edge;
    });
  circles.forEach((c, k) => {
    for (const d of circles.slice(k + 1))
      if (Math.hypot(c.x - d.x, c.y - d.y) < c.r + d.r + 2)
        problems.push(
          `marks[${where(d.corner)}].at: its circle would lie on the one at ${shape.names[c.corner]}; mark fewer corners`,
        );
    shape.edges.forEach(([a, b], e) => {
      if (a === c.corner || b === c.corner) return;
      if (segmentGap(c, at[a]!, at[b]!) < c.r + 1)
        problems.push(
          `marks[${where(c.corner)}].at: its circle would lie on the edge ${edgeName(shape, e)}`,
        );
    });
  });
  for (const t of tags) {
    const clash = clashOf(
      t,
      tags.filter((u) => u !== t),
      circles,
      shape,
      at,
    );
    if (!clash) continue;
    problems.push(
      scene.size
        ? `size: the measure beside ${edgeName(shape, t.edge)} would lie on ${clash}; mark fewer corners or give other measures`
        : `marks[${tagWhere(t.edge)}]: the number on ${edgeName(shape, t.edge)} would lie on ${clash}; mark fewer edges or corners`,
    );
  }
}

// --- the drawing -------------------------------------------------------------------------------

function drawWalk(pen: Pen, lay: Laid, walk: readonly string[]): void {
  const pts = walk.map((c) => lay.at[lay.shape.names.indexOf(c)]!);
  pen.el("path", {
    d: poly(pts, false),
    fill: "none",
    stroke: colors.blue.fill,
    "stroke-width": 9,
    "stroke-linejoin": "round",
    "stroke-linecap": "round",
    "stroke-opacity": 0.55,
    class: "walk",
  });
}

/** drawWalkEnds draws the dot where the walk starts and the arrow where it ends, over the wires. */
function drawWalkEnds(pen: Pen, lay: Laid, walk: readonly string[]): void {
  const idx = walk.map((c) => lay.shape.names.indexOf(c));
  const start = lay.at[idx[0]!]!;
  const startR = lay.circles.find((c) => c.corner === idx[0]) ? ring + 5 : 7;
  pen.el("circle", {
    cx: start.x,
    cy: start.y,
    r: startR,
    fill: "none",
    stroke: colors.blue.dark,
    "stroke-width": 3,
  });
  const end = lay.at[idx[idx.length - 1]!]!;
  const before = lay.at[idx[idx.length - 2]!]!;
  const len = Math.hypot(end.x - before.x, end.y - before.y);
  const ux = (end.x - before.x) / len;
  const uy = (end.y - before.y) / len;
  const own = lay.circles.find((c) => c.corner === idx[idx.length - 1]);
  const back = (own ? own.r : dotR) + 3;
  const tip = { x: end.x - ux * back, y: end.y - uy * back };
  const base = { x: tip.x - ux * 16, y: tip.y - uy * 16 };
  pen.el("path", {
    d: poly([
      tip,
      { x: base.x - uy * 9, y: base.y + ux * 9 },
      { x: base.x + uy * 9, y: base.y - ux * 9 },
    ]),
    fill: colors.blue.dark,
    stroke: "#ffffff",
    "stroke-width": 1.5,
    "stroke-linejoin": "round",
    class: "arrow",
  });
}

function drawFrame(pen: Pen, scene: FrameScene, lay: Laid): void {
  const { shape, at } = lay;
  const gone = missingOf(scene, shape);
  const hidden = scene.hidden ? hiddenEdges(shape) : shape.edges.map(() => false);
  if (scene.hidden) {
    // A face that looks up is lighter than one that looks to a side, as a solid lit from above.
    const up = shape.faces.map((f) => {
      const zs = f.map((i) => shape.points[i]![2]);
      return Math.max(...zs) - Math.min(...zs) < 1e-9;
    });
    facing(shape).forEach((seen, f) => {
      if (seen)
        pen.el("path", {
          d: poly(shape.faces[f]!.map((i) => at[i]!)),
          fill: up[f] ? "#f6f8fb" : soft,
          class: "face",
        });
    });
  }
  if (scene.walk) drawWalk(pen, lay, scene.walk);
  shape.edges.forEach(([a, b], e) => {
    const d = poly([at[a]!, at[b]!], false);
    if (gone[e])
      pen.el("path", {
        d,
        stroke: colors.gray.fill,
        "stroke-width": 2.5,
        "stroke-dasharray": "1 6",
        "stroke-linecap": "round",
        class: "missing",
      });
    else if (hidden[e])
      pen.el("path", {
        d,
        stroke: ink,
        "stroke-width": 2,
        "stroke-dasharray": "6 5",
        "stroke-linecap": "round",
        class: "hidden",
      });
    else
      pen.el("path", {
        d,
        stroke: ink,
        "stroke-width": 3,
        "stroke-linecap": "round",
        class: "wire",
      });
  });
  if (scene.walk) drawWalkEnds(pen, lay, scene.walk);
  for (const t of lay.tags) {
    pen.el("rect", {
      x: t.x - t.w / 2,
      y: t.y - tagH / 2,
      width: t.w,
      height: tagH,
      rx: 7,
      fill: "#ffffff",
      stroke: ink,
      "stroke-width": 1.8,
      "stroke-dasharray": t.text === "?" ? "4 3" : undefined,
      class: "tag",
    });
    pen.text(t.x, t.y, t.text, { size: 15 });
  }
  shape.names.forEach((_, i) => {
    const p = at[i]!;
    const mark = markOf(scene, shape, { corner: i });
    if (mark?.thing !== undefined) {
      pen.add('<g class="thing">');
      drawThing(pen, mark.thing, p.x, p.y, thingSize);
      pen.add("</g>");
    } else if (mark) {
      const text = numberText(mark);
      pen.el("circle", {
        cx: p.x,
        cy: p.y,
        r: ring,
        fill: "#ffffff",
        stroke: ink,
        "stroke-width": 2,
        "stroke-dasharray": mark.ask ? "4 3" : undefined,
        class: "corner",
      });
      pen.text(p.x, p.y, text, { size: text.length > 2 ? 13.5 : 16 });
    } else pen.el("circle", { cx: p.x, cy: p.y, r: dotR, fill: ink, class: "dot" });
  });
  for (const l of lay.letters)
    pen.text(l.x, l.y, l.text, { size: 16, weight: 600, fill: colors.blue.dark });
}

// --- the words ---------------------------------------------------------------------------------

const baseWords = ["", "", "", "triangular", "square", "pentagonal", "hexagonal"];

function solidWords(scene: FrameScene): string {
  const sides = sidesOf(scene);
  switch (scene.solid) {
    case "cube":
      return "a cube";
    case "cuboid": {
      if (!scene.size) return "a cuboid";
      const [w, d, h] = scene.size;
      return `a cuboid ${w} wide, ${d} deep and ${h} tall, its width ${w} written under AB, its depth ${d} beside BC and its height ${h} beside AE`;
    }
    case "prism":
      return `${article(baseWords[sides]!)} prism`;
    case "pyramid":
      return `${article(baseWords[sides]!)} pyramid`;
    default:
      return "an octahedron";
  }
}

function namingWords(scene: FrameScene, shape: Shape): string {
  const names = shape.names;
  const round = "anticlockwise seen from above, starting at the front";
  if (scene.solid === "octahedron")
    return `A at the top, ${listOf(names.slice(1, 5))} round its middle, ${round}, and F at the bottom`;
  const sides = sidesOf(scene);
  if (scene.solid === "pyramid")
    return `${listOf(names.slice(0, sides))} round its base, ${round}, and ${names[sides]}, its top, above the middle of the base`;
  return `${listOf(names.slice(0, sides))} round the bottom, ${round}, and ${listOf(names.slice(sides))} above them in the same order`;
}

function describeFrame(scene: FrameScene): string {
  const shape = shapeOf(scene);
  const gone = missingOf(scene, shape);
  const out = [`A wire frame of ${solidWords(scene)}.`];
  out.push(
    `Its corners: ${namingWords(scene, shape)}. ${scene.letters ? "The letters are written beside the corners." : "No letters are drawn; these name the corners here."}`,
  );
  const there = shape.edges.map((_, e) => edgeName(shape, e)).filter((_, e) => !gone[e]);
  out.push(`Its ${there.length} edges: ${listOf(there)}.`);
  const lost = shape.edges.map((_, e) => edgeName(shape, e)).filter((_, e) => gone[e]);
  if (lost.length > 0)
    out.push(
      `No wire runs along ${listOf(lost)}: ${lost.length === 1 ? "that edge is" : "those edges are"} missing, drawn faint and dotted.`,
    );
  if (scene.hidden) {
    const back = shape.edges
      .map((_, e) => edgeName(shape, e))
      .filter((_, e) => hiddenEdges(shape)[e] && !gone[e]);
    out.push(
      `It is drawn as a solid, its faces in sight shaded${back.length ? `, and the edges behind it dashed: ${listOf(back)}` : ""}.`,
    );
  }
  const corners = shape.names.flatMap((name, i) => {
    const m = markOf(scene, shape, { corner: i });
    return m ? [{ name, m }] : [];
  });
  const numbered = corners.filter(({ m }) => m.thing === undefined);
  if (numbered.length > 0) {
    const said = numbered.map(({ name, m }) =>
      m.ask ? `a question mark at ${name}` : `${m.number} at ${name}`,
    );
    const empty = shape.names.length - numbered.length - (corners.length - numbered.length);
    out.push(
      `In circles at the corners: ${listOf(said)}${empty > 0 ? `; the other ${empty === 1 ? "corner is" : `${empty} corners are`} empty` : ""}.`,
    );
  }
  const things = corners.filter(({ m }) => m.thing !== undefined);
  if (things.length > 0)
    out.push(
      `${capital(listOf(things.map(({ name, m }) => `${article(wordOf(m.thing!))} at ${name}`)))}.`,
    );
  const measures = measuresOf(scene);
  const edges = shape.edges.flatMap((_, e) => {
    const m = markOf(scene, shape, { edge: e });
    return m ? [{ name: edgeName(shape, e), m }] : [];
  });
  if (edges.length > 0 && !measures) {
    const said = edges.map(({ name, m }) =>
      m.ask ? `a question mark on ${name}` : `${m.number} on ${name}`,
    );
    out.push(`In boxes on the edges: ${listOf(said)}.`);
  }
  if (scene.walk)
    out.push(
      `A walk is drawn along the wires, ${scene.walk.join(" to ")}, from a ring at its start to an arrow at its end.`,
    );
  return out.join(" ");
}

export const frame: Kind = {
  kind: "frame",
  members: ["kind", "solid", "sides", "size", "letters", "hidden", "marks", "missing", "walk"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    const solid = checkSolid(scene, problems);
    if (!solid || problems.length > 0) return;
    const shape = shapeOf(scene as unknown as FrameScene);
    checkMissing(scene, shape, problems);
    if (problems.length > 0) return;
    checkMarks(scene, shape, problems);
    checkWalk(scene, shape, problems);
    if (problems.length > 0) return;
    checkRoom(scene as unknown as FrameScene, problems);
  },
  draw(scene: Obj, pen: Pen) {
    const s = scene as unknown as FrameScene;
    const lay = layout(s);
    drawFrame(pen, s, lay);
    return { width: lay.width, height: lay.height };
  },
  describe(scene: Obj) {
    return describeFrame(scene as unknown as FrameScene);
  },
};
