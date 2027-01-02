// The exact geometry behind the kind sections: solids with flat faces in rational coordinates, cut
// by planes, and the faces, edges and corners of what is left, counted. A regular triangle or
// hexagon has no rational corners in a square grid, so a solid on one stands on a grid of 60°: x
// along the front edge, y along the side 60° from it, z up. Whether two sides are equal, or meet
// at a right angle, is then a sum of rationals still, by that grid's measure of length.

/** A rational number n / d, d > 0, in lowest terms. */
export type Q = { n: bigint; d: bigint };

const gcd = (a: bigint, b: bigint): bigint => {
  let [x, y] = [a < 0n ? -a : a, b < 0n ? -b : b];
  while (y !== 0n) [x, y] = [y, x % y];
  return x;
};

export function rat(n: bigint | number, d: bigint | number = 1n): Q {
  let [p, r] = [BigInt(n), BigInt(d)];
  if (r < 0n) [p, r] = [-p, -r];
  const g = gcd(p, r) || 1n;
  return { n: p / g, d: r / g };
}

export const zero = rat(0);
export const add = (a: Q, b: Q) => rat(a.n * b.d + b.n * a.d, a.d * b.d);
export const sub = (a: Q, b: Q) => rat(a.n * b.d - b.n * a.d, a.d * b.d);
export const mul = (a: Q, b: Q) => rat(a.n * b.n, a.d * b.d);
export const div = (a: Q, b: Q) => rat(a.n * b.d, a.d * b.n);
export const sign = (a: Q): number => (a.n > 0n ? 1 : a.n < 0n ? -1 : 0);
export const same = (a: Q, b: Q) => a.n === b.n && a.d === b.d;
export const num = (a: Q) => Number(a.n) / Number(a.d);

/**
 * fraction reads "p/q", a part of a whole between 0 and 1 with q at most 12, undefined for
 * anything else.
 */
export function fraction(text: unknown): Q | undefined {
  if (typeof text !== "string") return undefined;
  const m = /^([1-9]\d?)\/([1-9]\d?)$/.exec(text);
  if (!m) return undefined;
  const [p, r] = [Number(m[1]), Number(m[2])];
  return p < r && r <= 12 ? rat(p, r) : undefined;
}

export type V = [Q, Q, Q];
export const vsub = (a: V, b: V): V => [sub(a[0], b[0]), sub(a[1], b[1]), sub(a[2], b[2])];
export const vadd = (a: V, b: V): V => [add(a[0], b[0]), add(a[1], b[1]), add(a[2], b[2])];
export const vscale = (a: V, k: Q): V => [mul(a[0], k), mul(a[1], k), mul(a[2], k)];
const dot = (a: V, b: V) => add(add(mul(a[0], b[0]), mul(a[1], b[1])), mul(a[2], b[2]));
const cross = (a: V, b: V): V => [
  sub(mul(a[1], b[2]), mul(a[2], b[1])),
  sub(mul(a[2], b[0]), mul(a[0], b[2])),
  sub(mul(a[0], b[1]), mul(a[1], b[0])),
];
const vsame = (a: V, b: V) => same(a[0], b[0]) && same(a[1], b[1]) && same(a[2], b[2]);
const isZero = (a: V) => a.every((c) => sign(c) === 0);
const v = (x: number | Q, y: number | Q, z: number | Q): V =>
  [x, y, z].map((c) => (typeof c === "number" ? rat(c) : c)) as V;

/** The grid a solid stands on: square, or of 60° for a base of three or six sides. */
export type Grid = "square" | "sixty";

/** measure is the dot product of two vectors by the grid's measure of length. */
export function measure(grid: Grid, a: V, b: V): Q {
  if (grid === "square") return dot(a, b);
  const skew = mul(rat(1, 2), add(mul(a[0], b[1]), mul(a[1], b[0])));
  return add(dot(a, b), skew);
}

/** real is where a point stands, x to the right, y to the back, z up, in units of the grid. */
export function real(grid: Grid, p: V): [number, number, number] {
  const [x, y, z] = p.map((a) => num(a)) as [number, number, number];
  return grid === "square" ? [x, y, z] : [x + y / 2, (y * Math.sqrt(3)) / 2, z];
}

/** A solid with flat faces: its corners, each face a cycle of corners, and each corner's letter. */
export type Solid = { grid: Grid; points: V[]; faces: number[][]; names: string[] };

export const polyShapes = ["cube", "cuboid", "prism", "pyramid"] as const;
export type PolyShape = (typeof polyShapes)[number];

/** baseOf is a base of sides corners, side long, from its front left corner anticlockwise. */
function baseOf(sides: number, side: number): { grid: Grid; pts: V[]; middle: V } {
  const s = side;
  if (sides === 3)
    return {
      grid: "sixty",
      pts: [v(0, 0, 0), v(s, 0, 0), v(0, s, 0)],
      middle: v(rat(s, 3), rat(s, 3), 0),
    };
  if (sides === 6)
    return {
      grid: "sixty",
      pts: [v(0, 0, 0), v(s, 0, 0), v(s, s, 0), v(0, 2 * s, 0), v(-s, 2 * s, 0), v(-s, s, 0)],
      middle: v(0, s, 0),
    };
  return {
    grid: "square",
    pts: [v(0, 0, 0), v(s, 0, 0), v(s, s, 0), v(0, s, 0)],
    middle: v(rat(s, 2), rat(s, 2), 0),
  };
}

/** The letters of corners, A first. */
export const letters = "ABCDEFGHIJKLMN";

/**
 * build makes a solid: a cube of edge a; a cuboid w wide, d deep and h high; an upright prism or a
 * pyramid on a regular base of 3, 4 or 6 sides, each side long, h high. The corners are lettered
 * round the base from the front left, anticlockwise seen from above, then those of the top in the
 * same order, or the apex.
 */
export function build(shape: PolyShape, sides: number, size: readonly number[]): Solid {
  if (shape === "cube" || shape === "cuboid") {
    const [w, d, h] = shape === "cube" ? [size[0]!, size[0]!, size[0]!] : (size as number[]);
    const low = [v(0, 0, 0), v(w!, 0, 0), v(w!, d!, 0), v(0, d!, 0)];
    return prismOf("square", low, h!);
  }
  const [side, h] = size as [number, number];
  const base = baseOf(sides, side);
  if (shape === "prism") return prismOf(base.grid, base.pts, h);
  const k = base.pts.length;
  return {
    grid: base.grid,
    points: [...base.pts, v(base.middle[0], base.middle[1], h)],
    faces: [
      Array.from({ length: k }, (_, i) => k - 1 - i),
      ...Array.from({ length: k }, (_, i) => [i, (i + 1) % k, k]),
    ],
    names: [...letters.slice(0, k + 1)],
  };
}

function prismOf(grid: Grid, low: V[], h: number): Solid {
  const k = low.length;
  const high = low.map((p) => v(p[0], p[1], h));
  return {
    grid,
    points: [...low, ...high],
    faces: [
      Array.from({ length: k }, (_, i) => k - 1 - i),
      Array.from({ length: k }, (_, i) => k + i),
      ...Array.from({ length: k }, (_, i) => [i, (i + 1) % k, k + ((i + 1) % k), k + i]),
    ],
    names: [...letters.slice(0, 2 * k)],
  };
}

/** A plane: the points x with n · x = c. */
export type Plane = { n: V; c: Q };

/** planeThrough is the plane through three points, undefined when they stand in a line. */
export function planeThrough(a: V, b: V, c: V): Plane | undefined {
  const n = cross(vsub(b, a), vsub(c, a));
  return isZero(n) ? undefined : { n, c: dot(n, a) };
}

/** level is the plane z = h. */
export const level = (h: Q): Plane => ({ n: v(0, 0, 1), c: h });

/** sideOf is which side of a plane a point is on: 1, -1, or 0 on it. */
export const sideOf = (p: Plane, x: V) => sign(sub(dot(p.n, x), p.c));

const flip = (p: Plane): Plane => ({ n: vscale(p.n, rat(-1)), c: rat(-p.c.n, p.c.d) });

/** A cut: the piece on the plane's positive side, and the face the plane made, if it made one. */
export type Cut = {
  piece: Solid;
  /** The corners of the new face, in order round it, in the piece's points. */
  face: number[];
  /** For each side of the new face, from face[i] to face[i + 1], the face of the solid it is on. */
  on: number[];
};

/**
 * clip keeps the part of a solid on the positive side of a plane: each face clipped to that side,
 * and the plane's own face, traced along the clipped faces' sides that lie in it. A corner on the
 * plane is kept, and a corner the plane makes on an edge is made once for both faces of the edge.
 */
export function clip(solid: Solid, plane: Plane): Cut {
  const side = solid.points.map((p) => sideOf(plane, p));
  const points: V[] = [];
  const names: string[] = [];
  const index = new Map<string, number>();
  const keep = (i: number) => {
    const key = `${i}`;
    if (!index.has(key)) {
      index.set(key, points.length);
      points.push(solid.points[i]!);
      names.push(solid.names[i]!);
    }
    return index.get(key)!;
  };
  const meet = (i: number, j: number) => {
    const key = i < j ? `${i}-${j}` : `${j}-${i}`;
    if (!index.has(key)) {
      const [a, b] = [solid.points[i]!, solid.points[j]!];
      const fa = sub(dot(plane.n, a), plane.c);
      const fb = sub(dot(plane.n, b), plane.c);
      const t = div(fa, sub(fa, fb));
      index.set(key, points.length);
      points.push(vadd(a, vscale(vsub(b, a), t)));
      names.push("");
    }
    return index.get(key)!;
  };
  const faces: number[][] = [];
  const from: number[] = [];
  solid.faces.forEach((cycle, f) => {
    const out: number[] = [];
    cycle.forEach((e, k) => {
      const s = cycle[(k + cycle.length - 1) % cycle.length]!;
      if (side[e]! >= 0) {
        if (side[s]! < 0 && side[e]! > 0) out.push(meet(s, e));
        out.push(keep(e));
      } else if (side[s]! > 0) out.push(meet(s, e));
    });
    if (out.length >= 3 && out.some((i) => sideOf(plane, points[i]!) > 0)) {
      faces.push(out);
      from.push(f);
    }
  });
  // The new face runs along the sides of clipped faces that lie in the plane, the other way round.
  const next = new Map<number, { to: number; on: number }>();
  faces.forEach((cycle, f) => {
    cycle.forEach((a, k) => {
      const b = cycle[(k + 1) % cycle.length]!;
      if (sideOf(plane, points[a]!) === 0 && sideOf(plane, points[b]!) === 0)
        next.set(b, { to: a, on: from[f]! });
    });
  });
  const face: number[] = [];
  const on: number[] = [];
  if (next.size >= 3) {
    let at = next.keys().next().value!;
    while (face.length <= next.size && !(face.length > 0 && at === face[0])) {
      face.push(at);
      on.push(next.get(at)!.on);
      at = next.get(at)!.to;
    }
    faces.push(face);
    from.push(-1);
  }
  return { piece: { grid: solid.grid, points, faces, names }, face, on };
}

/** pieces cuts a solid in two by a plane: the piece on its positive side, then the other. */
export function pieces(solid: Solid, plane: Plane): [Cut, Cut] {
  return [clip(solid, plane), clip(solid, flip(plane))];
}

/** Counts of a solid with flat faces: its faces, its edges and its corners. */
export type Counts = { faces: number; edges: number; corners: number };

export function countsOf(solid: Solid): Counts {
  const edges = new Set<string>();
  const corners = new Set<number>();
  for (const cycle of solid.faces)
    cycle.forEach((a, k) => {
      const b = cycle[(k + 1) % cycle.length]!;
      edges.add(a < b ? `${a}-${b}` : `${b}-${a}`);
      corners.add(a);
    });
  return { faces: solid.faces.length, edges: edges.size, corners: corners.size };
}

/**
 * cornerPlane is the plane through the points a part `at` of the way along each edge from a
 * corner, which cuts the corner off; undefined when those points do not lie in one plane.
 */
export function cornerPlane(solid: Solid, corner: number, at: Q): Plane | undefined {
  const c = solid.points[corner]!;
  const ends = new Set<number>();
  for (const cycle of solid.faces)
    cycle.forEach((a, k) => {
      const b = cycle[(k + 1) % cycle.length]!;
      if (a === corner) ends.add(b);
      if (b === corner) ends.add(a);
    });
  const marks = [...ends].map((e) => vadd(c, vscale(vsub(solid.points[e]!, c), at)));
  const plane = planeThrough(marks[0]!, marks[1]!, marks[2]!)!;
  if (marks.some((m) => sideOf(plane, m) !== 0)) return undefined;
  // Keep the side away from the corner.
  return sideOf(plane, c) > 0 ? flip(plane) : plane;
}

/** lengthOf is the square of a side's length, by the grid's measure. */
const lengthOf = (grid: Grid, a: V, b: V) => measure(grid, vsub(b, a), vsub(b, a));

/** The whole degrees of an angle that angleAt tells, by the square of its cosine. */
const squares: readonly [number, Q][] = [
  [30, rat(3, 4)],
  [45, rat(1, 2)],
  [60, rat(1, 4)],
  [90, zero],
];
export const angles = [30, 45, 60, 90, 120, 135, 150] as const;

/**
 * angleAt is the angle at a point between the ways to two others, in degrees: exact where it is one
 * of angles, by the squares of the three lengths, else undefined with about how large it is.
 */
export function angleAt(grid: Grid, at: V, a: V, b: V): { exact?: number; about: number } {
  const [u, w] = [vsub(a, at), vsub(b, at)];
  const product = measure(grid, u, w);
  const square = div(mul(product, product), mul(measure(grid, u, u), measure(grid, w, w)));
  const about = (Math.acos(Math.sign(num(product)) * Math.sqrt(num(square))) * 180) / Math.PI;
  const sharp = squares.find(([, c]) => same(c, square))?.[0];
  if (sharp === undefined) return { about };
  return { exact: sign(product) < 0 ? 180 - sharp : sharp, about };
}

/** The names of the shape of a flat face, from the most particular; the first that holds names it. */
export const shapeNames = [
  "equilateral triangle",
  "right-angled isosceles triangle",
  "isosceles triangle",
  "right-angled triangle",
  "triangle",
  "square",
  "rectangle",
  "rhombus",
  "parallelogram",
  "isosceles trapezium",
  "trapezium",
  "kite",
  "quadrilateral",
  "pentagon",
  "regular hexagon",
  "hexagon",
  "circle",
  "ellipse",
] as const;
export type ShapeName = (typeof shapeNames)[number];

/**
 * holds tells whether a name is true of a flat face, its corners in order round it: a square is a
 * rectangle and a rhombus too, a parallelogram a trapezium, and so on, every name that is true.
 */
export function holds(grid: Grid, pts: readonly V[], name: ShapeName): boolean {
  const k = pts.length;
  const side = (i: number) => vsub(pts[(i + 1) % k]!, pts[i]!);
  const len = (i: number) => lengthOf(grid, pts[i]!, pts[(i + 1) % k]!);
  const right = (i: number) => sign(measure(grid, side(i), side((i + 1) % k))) === 0;
  const parallel = (i: number, j: number) => isZero(cross(side(i), side(j)));
  const equal = (i: number, j: number) => same(len(i), len(j));
  const allEqual = () => Array.from({ length: k }, (_, i) => i).every((i) => equal(i, 0));
  const anyRight = () => Array.from({ length: k }, (_, i) => i).some((i) => right(i));
  const pairs = () => [parallel(0, 2), parallel(1, 3)];
  switch (name) {
    case "equilateral triangle":
      return k === 3 && allEqual();
    case "right-angled isosceles triangle":
      return k === 3 && anyRight() && (equal(0, 1) || equal(1, 2) || equal(2, 0));
    case "isosceles triangle":
      return k === 3 && (equal(0, 1) || equal(1, 2) || equal(2, 0));
    case "right-angled triangle":
      return k === 3 && anyRight();
    case "triangle":
      return k === 3;
    case "square":
      return k === 4 && allEqual() && right(0);
    case "rectangle":
      return k === 4 && pairs().every(Boolean) && right(0);
    case "rhombus":
      return k === 4 && allEqual();
    case "parallelogram":
      return k === 4 && pairs().every(Boolean);
    case "isosceles trapezium": {
      if (k !== 4) return false;
      const [a, b] = pairs();
      return a !== b && (a ? equal(1, 3) : equal(0, 2));
    }
    case "trapezium":
      return k === 4 && pairs().some(Boolean);
    case "kite":
      return k === 4 && ((equal(0, 1) && equal(2, 3)) || (equal(1, 2) && equal(3, 0)));
    case "quadrilateral":
      return k === 4;
    case "pentagon":
      return k === 5;
    case "regular hexagon": {
      const turns = Array.from({ length: k }, (_, i) => measure(grid, side(i), side((i + 1) % k)));
      return k === 6 && allEqual() && turns.every((t) => same(t, turns[0]!));
    }
    case "hexagon":
      return k === 6;
    default:
      return false;
  }
}

/** nameOf is the most particular name of a flat face. */
export function nameOf(grid: Grid, pts: readonly V[]): ShapeName {
  return shapeNames.find((name) => holds(grid, pts, name)) ?? "hexagon";
}

/** onEdge is the point a part `at` of the way along the edge from corner a to corner b. */
export function onEdge(solid: Solid, a: number, b: number, at: Q): V {
  const [p, r] = [solid.points[a]!, solid.points[b]!];
  return vadd(p, vscale(vsub(r, p), at));
}

/** isEdge tells whether two corners of a solid are joined by an edge. */
export function isEdge(solid: Solid, a: number, b: number): boolean {
  return solid.faces.some((cycle) =>
    cycle.some((x, k) => {
      const y = cycle[(k + 1) % cycle.length]!;
      return (x === a && y === b) || (x === b && y === a);
    }),
  );
}

/** facesWith lists the faces of a solid that hold two points of its surface, by their places. */
export function facesWith(solid: Solid, a: V, b: V): number[] {
  return solid.faces.flatMap((cycle, i) => {
    const [p, q, r] = cycle.map((c) => solid.points[c]!);
    const plane = planeThrough(p!, q!, r!)!;
    return sideOf(plane, a) === 0 && sideOf(plane, b) === 0 ? [i] : [];
  });
}

/** onFace tells whether a plane holds a whole face of a solid. */
export function onFace(solid: Solid, plane: Plane): boolean {
  return solid.faces.some((cycle) => cycle.every((i) => sideOf(plane, solid.points[i]!) === 0));
}

export { vsame };
