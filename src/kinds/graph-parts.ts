import { phoneLooks } from "../lang.ts";
import { textWidth } from "../pen.ts";
import type { ColorName } from "../style.ts";
import type { P } from "../svg.ts";
import { roomyWidth, type Thing } from "../things.ts";
import {
  type Box,
  boxAt,
  boxToSegment,
  distance,
  gap,
  lerp,
  toBox,
  toSegment,
} from "./plane-parts.ts";

// Where the parts of a graph stand on the picture: the nodes at their places, scaled to fit, each
// edge a straight line or an arc between two nodes, cut back at their rims, the tags of edges at
// their middles and the names of nodes beside them, each where it covers nothing. check and draw
// both lay a scene out here, so that what check passed is what draw draws.

/** How a node looks: a dot, a circle with its name inside, or a thing with its name beside. */
export type Look = "dot" | "circle" | Thing;
export type GraphNode = {
  id: string;
  at: [number, number];
  look?: Look;
  label?: string;
  color?: ColorName;
};
export const edgeStyles = ["line", "bridge", "dashed"] as const;
export type EdgeStyle = (typeof edgeStyles)[number];
export type GraphEdge = {
  from: string;
  to: string;
  label?: string;
  arrow?: boolean;
  bend?: number;
  style?: EdgeStyle;
  color?: ColorName;
};

/** An edge as drawn: its curve from where it leaves one rim to where it meets the other. */
export type Curve = {
  /** The whole curve, centre to centre: start, control point and end of a quadratic Bézier. */
  a: P;
  c: P;
  b: P;
  /** Where the drawn part starts and ends along the whole curve, 0 to 1. */
  t0: number;
  t1: number;
  /** Points along the drawn part, for measuring how near it passes. */
  points: P[];
  length: number;
};

export type Layout = {
  width: number;
  height: number;
  at: Map<string, P>;
  curves: Curve[];
  /** The tag of each edge's label, at the middle of its drawn part. */
  tags: (Box | undefined)[];
  /** The box of each node's name beside it; undefined inside a circle, or when names are left out. */
  names: (Box | undefined)[];
  /** Problems of the layout, each with its path: what stands too close, what overlaps. */
  problems: string[];
};

/** The size of a thing drawn as a node. */
export const thingSize = 44;
/** Room is how large a graph is laid out: the most of a step of its places, of its width and its height, and the size of its labels; roomy keeps their edges clear of the tag's by the larger guess of their width. */
export type Room = { unit: number; wide: number; high: number; size: number; roomy?: boolean };
export const wideRoom: Room = { unit: 80, wide: 500, high: 360, size: 16 };
/** The rooms of a phone's sheet: its places nearer, between margins and nodes, its labels as large or larger. */
export const phoneRooms: readonly Room[] = phoneLooks.map(({ wide, size }) => ({
  unit: 80,
  wide: wide - 80,
  high: 360,
  size,
  roomy: true,
}));
const pad = 6;
const sideGap = 4;

/** radiusOf is how far a node reaches from its centre. */
export function radiusOf(node: GraphNode): number {
  const look = node.look ?? "circle";
  return look === "dot" ? 7 : look === "circle" ? 19 : thingSize / 2;
}

/** nameOf is a node's shown name: its label, or its id. */
export function nameOf(node: GraphNode): string {
  return node.label ?? node.id;
}

/** inside tells whether a node shows its name inside itself, as a circle does. */
export function inside(node: GraphNode): boolean {
  return (node.look ?? "circle") === "circle";
}

/** pairOf names the two ends of an edge, the same whichever comes first. */
export function pairOf(e: { from: string; to: string }): string {
  return e.from < e.to ? `${e.from}\u0000${e.to}` : `${e.to}\u0000${e.from}`;
}

/** sideOf is an edge's bend as seen from the end that comes first: two edges of one pair with the same side lie on each other. */
export function sideOf(e: GraphEdge): number {
  const bend = e.bend ?? 0;
  return e.from < e.to ? bend : -bend;
}

/** bezier is the point of a quadratic Bézier at t. */
export function bezier(a: P, c: P, b: P, t: number): P {
  const u = 1 - t;
  return {
    x: u * u * a.x + 2 * u * t * c.x + t * t * b.x,
    y: u * u * a.y + 2 * u * t * c.y + t * t * b.y,
  };
}

/** tangent is the way a quadratic Bézier runs at t, a unit vector. */
export function tangent(a: P, c: P, b: P, t: number): P {
  const d = {
    x: 2 * (1 - t) * (c.x - a.x) + 2 * t * (b.x - c.x),
    y: 2 * (1 - t) * (c.y - a.y) + 2 * t * (b.y - c.y),
  };
  const l = Math.hypot(d.x, d.y) || 1;
  return { x: d.x / l, y: d.y / l };
}

/**
 * part is the piece of a quadratic Bézier from t0 to t1, as a quadratic
 * Bézier of its own: its start, control point and end.
 */
export function part(cv: Curve): { a: P; c: P; b: P } {
  const { a, c, b, t0, t1 } = cv;
  const p0 = bezier(a, c, b, t0);
  const p1 = bezier(a, c, b, t1);
  // The control point of the piece lies where the tangents at its two ends meet: the
  // derivative at t0, scaled by the length of the piece in t, from p0.
  const d0 = {
    x: 2 * (1 - t0) * (c.x - a.x) + 2 * t0 * (b.x - c.x),
    y: 2 * (1 - t0) * (c.y - a.y) + 2 * t0 * (b.y - c.y),
  };
  const k = (t1 - t0) / 2;
  return { a: p0, c: { x: p0.x + d0.x * k, y: p0.y + d0.y * k }, b: p1 };
}

function curveOf(a: P, b: P, bend: number, ra: number, rb: number): Curve {
  const len = distance(a, b);
  const ux = (b.x - a.x) / len;
  const uy = (b.y - a.y) / len;
  // The bend lifts the middle of the edge to its left, seen from its start, by up to 28 pixels a
  // step: a control point twice as far lifts the curve's middle that far.
  const lift = bend * Math.min(0.26 * len, 28);
  const mid = lerp(a, b, 0.5);
  const c = { x: mid.x + 2 * lift * uy, y: mid.y - 2 * lift * ux };
  // The drawn part starts and ends a little outside each node's rim.
  const steps = 400;
  let t0 = 0;
  while (t0 < 0.5 && distance(bezier(a, c, b, t0), a) < ra + sideGap) t0 += 1 / steps;
  let t1 = 1;
  while (t1 > 0.5 && distance(bezier(a, c, b, t1), b) < rb + sideGap) t1 -= 1 / steps;
  const points: P[] = [];
  const n = 48;
  for (let i = 0; i <= n; i++) points.push(bezier(a, c, b, t0 + ((t1 - t0) * i) / n));
  let length = 0;
  for (let i = 1; i < points.length; i++) length += distance(points[i - 1]!, points[i]!);
  return { a, c, b, t0, t1, points, length };
}

/** toCurve is how near a point keeps to the drawn part of an edge. */
export function toCurve(p: P, cv: Curve): number {
  let near = Number.POSITIVE_INFINITY;
  for (let i = 1; i < cv.points.length; i++)
    near = Math.min(near, toSegment(p, cv.points[i - 1]!, cv.points[i]!));
  return near;
}

/** boxToCurve is how near a box keeps to the drawn part of an edge; 0 when it touches it. */
export function boxToCurve(box: Box, cv: Curve): number {
  let near = Number.POSITIVE_INFINITY;
  for (let i = 1; i < cv.points.length; i++)
    near = Math.min(near, boxToSegment(box, cv.points[i - 1]!, cv.points[i]!));
  return near;
}

/** middleOf is the middle of an edge's drawn part. */
export function middleOf(cv: Curve): P {
  return bezier(cv.a, cv.c, cv.b, (cv.t0 + cv.t1) / 2);
}

/** tagSize is the width of the tag an edge's label stands in. */
export function tagWidth(label: string, { size, roomy }: Room = wideRoom): number {
  const wide = roomy ? roomyWidth(label) * size : textWidth(label, size);
  return Math.max(label === "?" ? 28 : 0, wide + 12);
}

function nameWidth(name: string, size: number): number {
  return textWidth(name, size) + 10;
}

/** The eight places a name may stand beside its node, below first. */
function spotsOf(r: number, w: number, size: number): P[] {
  const d = r * 0.72;
  const down = r + size / 2 + 7;
  return [
    { x: 0, y: down },
    { x: 0, y: -down },
    { x: r + w / 2 + 5, y: 0 },
    { x: -(r + w / 2 + 5), y: 0 },
    { x: d + w / 2, y: d + 9 },
    { x: -(d + w / 2), y: d + 9 },
    { x: d + w / 2, y: -(d + 9) },
    { x: -(d + w / 2), y: -(d + 9) },
  ];
}

/**
 * layout places a checked graph: the scale that fits its places into the
 * picture, the curves of its edges, the tags of their labels and the names
 * beside nodes, none of them when named is false; and lists what stands too
 * close or overlaps, with paths.
 */
export function layout(
  nodes: readonly GraphNode[],
  edges: readonly GraphEdge[],
  named = true,
  most: Room = wideRoom,
): Layout {
  const tagHeight = most.size + 8;
  const nameHeight = most.size + 6;
  const problems: string[] = [];
  const xs = nodes.map((nd) => nd.at[0]);
  const ys = nodes.map((nd) => nd.at[1]);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const spanX = Math.max(...xs) - minX;
  const spanY = Math.max(...ys) - minY;
  const unit = Math.min(most.unit, most.wide / Math.max(1, spanX), most.high / Math.max(1, spanY));
  const raw = new Map<string, P>();
  for (const nd of nodes)
    raw.set(nd.id, { x: (nd.at[0] - minX) * unit, y: (nd.at[1] - minY) * unit });
  const byId = new Map(nodes.map((nd) => [nd.id, nd]));
  const where = (i: number) => `nodes[${i}]`;

  nodes.forEach((p, i) => {
    for (let j = 0; j < i; j++) {
      const q = nodes[j]!;
      const room = radiusOf(p) + radiusOf(q) + 16;
      if (distance(raw.get(p.id)!, raw.get(q.id)!) < room)
        problems.push(
          `${where(i)}.at: stands too close to ${q.id} at this scale; keep the places further apart`,
        );
    }
  });

  const rawCurves = edges.map((e) => {
    const a = byId.get(e.from)!;
    const b = byId.get(e.to)!;
    return curveOf(raw.get(a.id)!, raw.get(b.id)!, e.bend ?? 0, radiusOf(a), radiusOf(b));
  });

  edges.forEach((e, i) => {
    const cv = rawCurves[i]!;
    for (const nd of nodes) {
      if (nd.id === e.from || nd.id === e.to) continue;
      // The whole curve, centre to centre, keeps clear of every node it does not join.
      const whole = curveOf(cv.a, cv.b, e.bend ?? 0, 0, 0);
      if (toCurve(raw.get(nd.id)!, whole) < radiusOf(nd) + 6)
        problems.push(
          `edges[${i}]: runs through ${nd.id}, which it does not join; move ${nd.id}, bend the edge, or join through ${nd.id} with two edges`,
        );
    }
    const least = e.label === undefined ? 22 : tagWidth(e.label, most) + 18;
    if (cv.length < least)
      problems.push(
        `edges[${i}]: ${e.from} and ${e.to} stand too close for ${e.label === undefined ? "an edge" : "an edge with a label"}`,
      );
  });

  const rawTags = edges.map((e, i) =>
    e.label === undefined
      ? undefined
      : boxAt(middleOf(rawCurves[i]!), tagWidth(e.label, most), tagHeight),
  );
  rawTags.forEach((tag, i) => {
    if (!tag) return;
    for (const nd of nodes)
      if (toBox(raw.get(nd.id)!, tag) < radiusOf(nd) + 2)
        problems.push(`edges[${i}].label: its tag covers ${nd.id}`);
    for (let j = 0; j < i; j++) {
      const other = rawTags[j];
      if (other && gap(tag, other) < 3)
        problems.push(`edges[${i}].label: its tag overlaps the tag of edges[${j}]`);
    }
    edges.forEach((_, j) => {
      if (j !== i && boxToCurve(tag, rawCurves[j]!) < 2)
        problems.push(`edges[${i}].label: its tag covers edges[${j}]`);
    });
  });

  const rawNames: (Box | undefined)[] = [];
  nodes.forEach((nd, i) => {
    if (inside(nd) || !named) {
      rawNames.push(undefined);
      return;
    }
    const here = raw.get(nd.id)!;
    const w = nameWidth(nameOf(nd), most.size);
    // The ways the edges leave this node, to stand the name away from them.
    const ways = edges.flatMap((e, k) => {
      if (e.from !== nd.id && e.to !== nd.id) return [];
      const cv = rawCurves[k]!;
      const t = tangent(cv.a, cv.c, cv.b, e.from === nd.id ? cv.t0 : cv.t1);
      const out = e.from === nd.id ? t : { x: -t.x, y: -t.y };
      return [Math.atan2(out.y, out.x)];
    });
    const clear = (box: Box) =>
      nodes.every((o) => o.id === nd.id || toBox(raw.get(o.id)!, box) > radiusOf(o) + 2) &&
      rawCurves.every((cv) => boxToCurve(box, cv) > 2) &&
      rawTags.every((tag) => !tag || gap(box, tag) > 3) &&
      rawNames.every((name) => !name || gap(box, name) > 3);
    const scored = spotsOf(radiusOf(nd), w, most.size).map((s, k) => {
      const angle = Math.atan2(s.y, s.x);
      const far = Math.min(
        Math.PI,
        ...ways.map((a) => {
          const diff = Math.abs(a - angle) % (2 * Math.PI);
          return Math.min(diff, 2 * Math.PI - diff);
        }),
      );
      return { box: boxAt({ x: here.x + s.x, y: here.y + s.y }, w, nameHeight), far, k };
    });
    // The clear spot farthest from the edges; below first among those as far.
    scored.sort((p, q) => q.far - p.far || p.k - q.k);
    const best = scored.find((s) => clear(s.box));
    if (!best) {
      problems.push(
        `${where(i)}: no room for the name ${nameOf(nd)} beside it; move it or its neighbours apart`,
      );
      rawNames.push(scored[0]!.box);
    } else rawNames.push(best.box);
  });

  // The picture's box holds every node, curve, tag and name, inside the margin and a pad.
  const boxes: Box[] = [
    ...nodes.map((nd) => boxAt(raw.get(nd.id)!, 2 * radiusOf(nd), 2 * radiusOf(nd))),
    ...rawCurves.flatMap((cv) => cv.points.map((p) => boxAt(p, 3, 3))),
    ...rawTags.flatMap((t) => (t ? [t] : [])),
    ...rawNames.flatMap((t) => (t ? [t] : [])),
  ];
  const x0 = Math.min(...boxes.map((b) => b.x0));
  const y0 = Math.min(...boxes.map((b) => b.y0));
  const x1 = Math.max(...boxes.map((b) => b.x1));
  const y1 = Math.max(...boxes.map((b) => b.y1));
  const shift = { x: 12 + pad - x0, y: 12 + pad - y0 };
  const move = (p: P): P => ({ x: p.x + shift.x, y: p.y + shift.y });
  const moveBox = (b: Box | undefined): Box | undefined =>
    b && { x0: b.x0 + shift.x, y0: b.y0 + shift.y, x1: b.x1 + shift.x, y1: b.y1 + shift.y };
  const at = new Map([...raw].map(([id, p]) => [id, move(p)]));
  const curves = rawCurves.map((cv) => ({
    ...cv,
    a: move(cv.a),
    c: move(cv.c),
    b: move(cv.b),
    points: cv.points.map((p) => move(p)),
  }));
  return {
    width: x1 - x0 + 2 * (12 + pad),
    height: y1 - y0 + 2 * (12 + pad),
    at,
    curves,
    tags: rawTags.map((t) => moveBox(t)),
    names: rawNames.map((t) => moveBox(t)),
    problems,
  };
}
