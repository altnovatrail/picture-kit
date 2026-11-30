import { q } from "./solids.ts";

/**
 * The geometry of a wire frame: its corners in space, named by letters in a
 * fixed order, its edges and its faces, drawn by the oblique projection of
 * solids — the front true to size, depth running up and to the right at
 * half scale.
 */
export const solidNames = ["cube", "cuboid", "prism", "pyramid", "octahedron"] as const;
export type SolidName = (typeof solidNames)[number];

/** A point in space: x to the right, y back (away from the eye), z up. */
export type P3 = [number, number, number];

/** A frame's shape: its corners' names and places, its edges and faces as corner indices. */
export type Shape = {
  names: string[];
  points: P3[];
  edges: [number, number][];
  /** Each face's corners in order round it, anticlockwise seen from outside. */
  faces: number[][];
};

/** What a scene says of its solid, as the shape reads it. */
export type SolidSpec = { solid: SolidName; sides?: number; size?: readonly number[] };

const letters = "ABCDEFGHIJKL";

/** The proportions a cuboid is drawn in when its scene gives no size. */
export const plainCuboid = [3, 2, 2] as const;

/**
 * How a base of so many sides is turned, in degrees from a side square to the
 * front, and how tall the solid stands on it, for a base whose corners lie on
 * a circle of radius 1: chosen so that, drawn, no corner of a prism or a
 * pyramid hides behind another or lies on an edge it is not on.
 */
const stands: Record<"prism" | "pyramid", Record<number, { turn: number; tall: number }>> = {
  prism: {
    3: { turn: 30, tall: 1.5 },
    4: { turn: 0, tall: 1.5 },
    5: { turn: 25, tall: 1.5 },
    6: { turn: 28, tall: 1.5 },
  },
  pyramid: {
    3: { turn: 20, tall: 1.5 },
    4: { turn: 0, tall: 1.5 },
    5: { turn: 22, tall: 1.3 },
    6: { turn: 20, tall: 1.2 },
  },
};

/** sidesOf is the number of sides of the base of a prism or a pyramid, four for any other solid. */
export function sidesOf(spec: SolidSpec): number {
  if (spec.solid === "prism") return spec.sides ?? 3;
  if (spec.solid === "pyramid") return spec.sides ?? 4;
  return 4;
}

/** base gives the corners of a regular base of so many sides, the first at the front. */
function base(sides: number, turn: number): [number, number][] {
  return Array.from({ length: sides }, (_, k): [number, number] => {
    const t = -Math.PI / 2 - Math.PI / sides + (turn * Math.PI) / 180 + (2 * Math.PI * k) / sides;
    const clean = (v: number) => Math.round(v * 1e9) / 1e9;
    return [clean(Math.cos(t)), clean(Math.sin(t))];
  });
}

/** ring lists the edges round a cycle of corners, the last back to the first. */
function ring(start: number, count: number): [number, number][] {
  return Array.from({ length: count }, (_, k): [number, number] => [
    start + k,
    start + ((k + 1) % count),
  ]);
}

function sum3(points: readonly P3[]): P3 {
  return points.reduce((m, p): P3 => [m[0] + p[0], m[1] + p[1], m[2] + p[2]], [0, 0, 0]);
}

function normalOf(points: readonly P3[], f: readonly number[]): P3 {
  const [a, b, c] = [points[f[0]!]!, points[f[1]!]!, points[f[2]!]!];
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as P3;
  const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]] as P3;
  return [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
}

/** outward turns each face so that its corners run anticlockwise seen from outside. */
function outward(points: readonly P3[], faces: number[][]): number[][] {
  const all = sum3(points);
  return faces.map((f) => {
    const nrm = normalOf(points, f);
    const centre = sum3(f.map((i) => points[i]!));
    // The face's centre less the solid's, each scaled to a sum, points out of the solid.
    const out = [0, 1, 2].reduce(
      (m, k) => m + nrm[k]! * (centre[k]! / f.length - all[k]! / points.length),
      0,
    );
    return out < 0 ? [...f].reverse() : f;
  });
}

function octahedron(): Shape {
  const middle = base(4, 75).map(([x, y]): P3 => [x, y, 0]);
  const points: P3[] = [[0, 0, 1], ...middle, [0, 0, -1]];
  const edges: [number, number][] = [
    ...[1, 2, 3, 4].map((k): [number, number] => [0, k]),
    ...ring(1, 4),
    ...[1, 2, 3, 4].map((k): [number, number] => [k, 5]),
  ];
  const faces = [1, 2, 3, 4].flatMap((k) => {
    const next = (k % 4) + 1;
    return [
      [0, k, next],
      [5, next, k],
    ];
  });
  return { names: [..."ABCDEF"], points, edges, faces: outward(points, faces) };
}

function pyramid(sides: number): Shape {
  const { turn, tall } = stands.pyramid[sides]!;
  const points: P3[] = [...base(sides, turn).map(([x, y]): P3 => [x, y, 0]), [0, 0, tall]];
  const edges: [number, number][] = [
    ...ring(0, sides),
    ...Array.from({ length: sides }, (_, k): [number, number] => [k, sides]),
  ];
  const faces = [
    Array.from({ length: sides }, (_, k) => k),
    ...Array.from({ length: sides }, (_, k) => [k, (k + 1) % sides, sides]),
  ];
  return {
    names: [...letters.slice(0, sides + 1)],
    points,
    edges,
    faces: outward(points, faces),
  };
}

/** shapeOf builds the corners, edges and faces of a scene's solid. */
export function shapeOf(spec: SolidSpec): Shape {
  if (spec.solid === "octahedron") return octahedron();
  const sides = sidesOf(spec);
  if (spec.solid === "pyramid") return pyramid(sides);
  let bottom: [number, number][];
  let height: number;
  if (spec.solid === "prism") {
    const { turn, tall } = stands.prism[sides]!;
    bottom = base(sides, turn);
    height = tall;
  } else {
    const [w, d, h] = spec.solid === "cube" ? [1, 1, 1] : (spec.size ?? plainCuboid);
    bottom = [
      [0, 0],
      [w!, 0],
      [w!, d!],
      [0, d!],
    ];
    height = h!;
  }
  const points: P3[] = [
    ...bottom.map(([x, y]): P3 => [x, y, 0]),
    ...bottom.map(([x, y]): P3 => [x, y, height]),
  ];
  const edges: [number, number][] = [
    ...ring(0, sides),
    ...ring(sides, sides),
    ...Array.from({ length: sides }, (_, k): [number, number] => [k, k + sides]),
  ];
  const faces = [
    Array.from({ length: sides }, (_, k) => k),
    Array.from({ length: sides }, (_, k) => sides + k),
    ...Array.from({ length: sides }, (_, k) => [
      k,
      (k + 1) % sides,
      sides + ((k + 1) % sides),
      sides + k,
    ]),
  ];
  return {
    names: [...letters.slice(0, 2 * sides)],
    points,
    edges,
    faces: outward(points, faces),
  };
}

/** A place of a frame: a corner, or an edge, by its index in the shape. */
export type Place = { corner: number } | { edge: number };

/** edgeOf finds the edge between two corners, either way round, or -1. */
export function edgeOf(shape: Shape, a: number, b: number): number {
  return shape.edges.findIndex(([u, v]) => (u === a && v === b) || (u === b && v === a));
}

/**
 * placeOf reads a place as a scene names it: a corner by its letter, "A", or
 * an edge by the letters of its two ends, "AB" or "BA"; undefined when the
 * solid has no such corner or edge.
 */
export function placeOf(shape: Shape, at: string): Place | undefined {
  const ids = [...at].map((c) => shape.names.indexOf(c));
  if (ids.length < 1 || ids.length > 2 || ids.some((i) => i < 0)) return undefined;
  if (ids.length === 1) return { corner: ids[0]! };
  const edge = edgeOf(shape, ids[0]!, ids[1]!);
  return edge < 0 ? undefined : { edge };
}

/** edgeName names an edge by its two corners, in the order of the shape: "AB". */
export function edgeName(shape: Shape, edge: number): string {
  const [a, b] = shape.edges[edge]!;
  return `${shape.names[a]}${shape.names[b]}`;
}

/** project draws a point of space flat as solids does: x across, depth up and to the right, z up. */
export function project(p: P3): { x: number; y: number } {
  return { x: p[0] + q * p[1], y: p[2] + q * p[1] };
}

/** facing says, for each face, whether the eye of the oblique projection sees its outside. */
export function facing(shape: Shape): boolean[] {
  return shape.faces.map((f) => {
    const nrm = normalOf(shape.points, f);
    // The eye looks along (-q, 1, -q): into the page, to the left and down.
    return -q * nrm[0] + nrm[1] - q * nrm[2] < -1e-9;
  });
}

/** hiddenEdges says, for each edge, whether both faces at it turn away, so that a solid hides it. */
export function hiddenEdges(shape: Shape): boolean[] {
  const seen = facing(shape);
  return shape.edges.map(([a, b]) =>
    shape.faces.every((f, i) => {
      const k = f.indexOf(a);
      const next = f[(k + 1) % f.length];
      const back = f[(k - 1 + f.length) % f.length];
      return k < 0 || (next !== b && back !== b) || !seen[i];
    }),
  );
}

/**
 * measuresOf gives, for a cuboid with a size, the length of each edge: the
 * width along AB and the edges beside it, the depth along BC, the height
 * along BF; undefined for any other solid, or a cuboid with no size.
 */
export function measuresOf(spec: SolidSpec): number[] | undefined {
  if (spec.solid !== "cuboid" || spec.size === undefined) return undefined;
  const shape = shapeOf(spec);
  return shape.edges.map(([a, b]) => {
    const [p, r] = [shape.points[a]!, shape.points[b]!];
    return Math.abs(p[0] - r[0]) + Math.abs(p[1] - r[1]) + Math.abs(p[2] - r[2]);
  });
}
