// The geometry of a trihex board, and the algebra of its pyramids. A board's cells stand on the
// triangular lattice: a point is [a, b], at x = a + b/2 and y = b·√3/2 in units of the lattice,
// y down. A triangle cell is its three corners; a hexagon cell its centre, a point of the same
// lattice, one unit from each of its neighbours. The kind trihex draws and checks boards from
// these, and its solver answers from them.

/** A point of the triangular lattice, [a, b]. */
export type Pt = readonly [number, number];

export type LatticeName = "triangle" | "hex";

/**
 * A board's shape: a big triangle of side n pointing up — on the hex lattice, a pyramid of n
 * rows —, a hexagon of side n, or a honeycomb of rows and columns, its 2nd, 4th… rows half a
 * cell to the right.
 */
export type ShapeSpec =
  | { readonly triangle: number }
  | { readonly hexagon: number }
  | { readonly honeycomb: readonly [number, number] };

/** A cell of a board: its row and place, from 1 at the top left; its corners or centre; its centre in units. */
export type BoardCell = {
  readonly row: number;
  readonly place: number;
  readonly points: readonly Pt[];
  readonly up: boolean;
  readonly x: number;
  readonly y: number;
};

/** A board: its cells row by row, each row from the left; the cells sharing a side with each. */
export type Board = {
  readonly lattice: LatticeName;
  readonly cells: readonly BoardCell[];
  readonly next: readonly (readonly number[])[];
  readonly rows: readonly number[];
  readonly sides: 3 | 6;
};

const half = Math.sqrt(3) / 2;

/** xy places a point of the lattice, in units. */
export function xy(p: Pt): { x: number; y: number } {
  return { x: p[0] + p[1] / 2, y: p[1] * half };
}

const up = (a: number, b: number): Pt[] => [
  [a, b],
  [a - 1, b + 1],
  [a, b + 1],
];
const down = (a: number, b: number): Pt[] => [
  [a, b],
  [a + 1, b],
  [a, b + 1],
];

/** The cells of a shape, unordered: corner triples on the triangle lattice, centres on the hex. */
function pointsOf(lattice: LatticeName, shape: ShapeSpec): { points: Pt[]; up: boolean }[] {
  const out: { points: Pt[]; up: boolean }[] = [];
  if (lattice === "triangle") {
    if ("triangle" in shape) {
      for (let b = 0; b < shape.triangle; b++) {
        for (let a = -b; a <= 0; a++) out.push({ points: up(a, b), up: true });
        for (let a = -b; a <= -1; a++) out.push({ points: down(a, b), up: false });
      }
      return out;
    }
    const n = "hexagon" in shape ? shape.hexagon : 0;
    const inside = (p: Pt) =>
      Math.abs(p[0]) <= n && Math.abs(p[1]) <= n && Math.abs(p[0] + p[1]) <= n;
    for (let b = -n; b < n; b++)
      for (let a = -2 * n; a <= 2 * n; a++) {
        if (up(a, b).every((p) => inside(p))) out.push({ points: up(a, b), up: true });
        if (down(a, b).every((p) => inside(p))) out.push({ points: down(a, b), up: false });
      }
    return out;
  }
  const centre = (q: number, r: number) => out.push({ points: [[q, r]], up: false });
  if ("triangle" in shape) {
    for (let r = 0; r < shape.triangle; r++) for (let i = 0; i <= r; i++) centre(i - r, r);
  } else if ("hexagon" in shape) {
    const m = shape.hexagon - 1;
    for (let r = -m; r <= m; r++)
      for (let q = -m; q <= m; q++) if (Math.abs(q + r) <= m) centre(q, r);
  } else {
    const [rows, cols] = shape.honeycomb;
    for (let r = 0; r < rows; r++) for (let i = 0; i < cols; i++) centre(i - Math.floor(r / 2), r);
  }
  return out;
}

const pointKey = (p: Pt) => `${p[0]},${p[1]}`;

/** boardOf lays out a board: its cells in rows by height, each row from the left, and their sides. */
export function boardOf(lattice: LatticeName, shape: ShapeSpec): Board {
  const raw = pointsOf(lattice, shape).map((c) => {
    const ps = c.points.map((p) => xy(p));
    const x = ps.reduce((t, p) => t + p.x, 0) / ps.length;
    const y = ps.reduce((t, p) => t + p.y, 0) / ps.length;
    return {
      ...c,
      x,
      y,
      band: lattice === "triangle" ? Math.min(...c.points.map((p) => p[1])) : c.points[0]![1],
    };
  });
  raw.sort((p, q) => p.band - q.band || p.x - q.x);
  const bands = [...new Set(raw.map((c) => c.band))];
  const rows = bands.map((b) => raw.filter((c) => c.band === b).length);
  const cells: BoardCell[] = raw.map((c) => {
    const row = bands.indexOf(c.band) + 1;
    const place = raw.filter((o) => o.band === c.band && o.x < c.x).length + 1;
    return { row, place, points: c.points, up: c.up, x: c.x, y: c.y };
  });
  const next: number[][] = cells.map(() => []);
  if (lattice === "triangle") {
    const edges = new Map<string, number[]>();
    cells.forEach((c, i) => {
      for (let k = 0; k < 3; k++) {
        const e = [pointKey(c.points[k]!), pointKey(c.points[(k + 1) % 3]!)]
          .sort((s, t) => s.localeCompare(t))
          .join(" ");
        edges.set(e, [...(edges.get(e) ?? []), i]);
      }
    });
    for (const pair of edges.values())
      if (pair.length === 2) {
        next[pair[0]!]!.push(pair[1]!);
        next[pair[1]!]!.push(pair[0]!);
      }
  } else {
    const at = new Map(cells.map((c, i) => [pointKey(c.points[0]!), i]));
    cells.forEach((c, i) => {
      const [q, r] = c.points[0]!;
      for (const [dq, dr] of steps) {
        const j = at.get(pointKey([q + dq, r + dr]));
        if (j !== undefined) next[i]!.push(j);
      }
    });
  }
  for (const list of next) list.sort((p, q) => p - q);
  return { lattice, cells, next, rows, sides: lattice === "triangle" ? 3 : 6 };
}

/** The six steps from a hexagon to its neighbours, in axial units. */
const steps: readonly Pt[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, -1],
  [-1, 1],
];

/** indexOf finds the cell at a row and place of a board, or −1. */
export function indexOf(board: Board, row: number, place: number): number {
  return board.cells.findIndex((c) => c.row === row && c.place === place);
}

/**
 * trianglesOf counts the triangles of a triangle board made of whole cells, every cell one keep
 * allows: of side size, or of every side. A triangle of side k pointing up has its apex at a
 * point and holds k·k cells; one pointing down has its top left corner at a point.
 */
export function trianglesOf(board: Board, keep: (cell: number) => boolean, size?: number): number {
  const kept = board.cells.flatMap((c, i) => (keep(i) ? [c] : []));
  if (kept.length === 0) return 0;
  const as = kept.flatMap((c) => c.points.map((p) => p[0]));
  const bs = kept.flatMap((c) => c.points.map((p) => p[1]));
  const [a0, a1, b0, b1] = [Math.min(...as), Math.max(...as), Math.min(...bs), Math.max(...bs)];
  let count = 0;
  const most = b1 - b0;
  for (let k = size ?? 1; k <= (size ?? most); k++)
    for (let b = b0; b + k <= b1; b++)
      for (let a = a0; a <= a1; a++) {
        const inUp = (p: Pt) => p[1] <= b + k && p[0] <= a && p[0] + p[1] >= a + b;
        const inDown = (p: Pt) => p[1] >= b && p[0] >= a && p[0] + p[1] <= a + b + k;
        for (const inside of [inUp, inDown])
          if (kept.filter((c) => c.points.every((p) => inside(p))).length === k * k) count++;
      }
  return count;
}

/** perimeterOf counts the sides of a set of cells that no other cell of the set shares. */
export function perimeterOf(board: Board, set: ReadonlySet<number>): number {
  let count = 0;
  for (const i of set) count += board.sides - board.next[i]!.filter((j) => set.has(j)).length;
  return count;
}

const wallKey = (i: number, j: number) => (i < j ? `${i} ${j}` : `${j} ${i}`);

/** wallsOf gives the set of walls of a board, each two cells' indices, for partsOf and stepsOf. */
export function wallsOf(pairs: readonly (readonly [number, number])[]): Set<string> {
  return new Set(pairs.map(([i, j]) => wallKey(i, j)));
}

/** partsOf cuts a board along its walls: each part's cells, by the first cell of each. */
export function partsOf(board: Board, walls: ReadonlySet<string>): number[][] {
  const seen = board.cells.map(() => false);
  const parts: number[][] = [];
  board.cells.forEach((_, start) => {
    if (seen[start]) return;
    const part = [start];
    seen[start] = true;
    for (let k = 0; k < part.length; k++)
      for (const j of board.next[part[k]!]!)
        if (!seen[j] && !walls.has(wallKey(part[k]!, j))) {
          seen[j] = true;
          part.push(j);
        }
    parts.push(part.sort((p, q) => p - q));
  });
  return parts;
}

/**
 * stepsOf counts the fewest steps from one cell to another, each step to a cell beside across a
 * side with no wall, never into a blocked cell; undefined when no way leads there.
 */
export function stepsOf(
  board: Board,
  from: number,
  to: number,
  walls: ReadonlySet<string>,
  blocked: ReadonlySet<number>,
): number | undefined {
  const dist = board.cells.map(() => -1);
  dist[from] = 0;
  const todo = [from];
  for (let k = 0; k < todo.length; k++) {
    const here = todo[k]!;
    if (here === to) return dist[here];
    for (const j of board.next[here]!)
      if (dist[j] === -1 && !blocked.has(j) && !walls.has(wallKey(here, j))) {
        dist[j] = dist[here]! + 1;
        todo.push(j);
      }
  }
  return undefined;
}

const turn = (p: Pt): Pt => [-p[1], p[0] + p[1]];
const flip = (p: Pt): Pt => [p[1], p[0]];

/**
 * shapeKey names a set of cells by its shape: the same for two sets that a turn, a flip and a
 * move of the lattice carry one onto the other, and different otherwise.
 */
export function shapeKey(board: Board, cells: readonly number[]): string {
  let best: string | undefined;
  for (let f = 0; f < 2; f++)
    for (let t = 0; t < 6; t++) {
      const moved = cells.map((i) =>
        board.cells[i]!.points.map((p) => {
          let q = f ? flip(p) : p;
          for (let k = 0; k < t; k++) q = turn(q);
          return q;
        }),
      );
      const a0 = Math.min(...moved.flatMap((ps) => ps.map((p) => p[0])));
      const b0 = Math.min(...moved.flatMap((ps) => ps.map((p) => p[1])));
      const key = moved
        .map((ps) =>
          ps
            .map((p) => `${p[0] - a0},${p[1] - b0}`)
            .sort((s, u) => s.localeCompare(u))
            .join(" "),
        )
        .sort((s, u) => s.localeCompare(u))
        .join("|");
      if (best === undefined || key < best) best = key;
    }
  return best ?? "";
}

// --- pyramids -------------------------------------------------------------------------------------

/** A field to solve linear equations in: the fractions, or the numbers modulo 3. */
type Field<T> = {
  zero: T;
  of: (n: number) => T;
  add: (a: T, b: T) => T;
  mul: (a: T, b: T) => T;
  div: (a: T, b: T) => T;
  neg: (a: T) => T;
  isZero: (a: T) => boolean;
};

/** A fraction, its denominator positive and the two sharing no factor. */
export type Frac = { readonly n: bigint; readonly d: bigint };

const gcd = (a: bigint, b: bigint): bigint => {
  let [x, y] = [a < 0n ? -a : a, b < 0n ? -b : b];
  while (y) [x, y] = [y, x % y];
  return x;
};
const frac = (n: bigint, d: bigint): Frac => {
  const g = gcd(n, d) || 1n;
  const s = d < 0n ? -1n : 1n;
  return { n: (s * n) / g, d: (s * d) / g };
};
const fractions: Field<Frac> = {
  zero: { n: 0n, d: 1n },
  of: (k) => ({ n: BigInt(k), d: 1n }),
  add: (a, b) => frac(a.n * b.d + b.n * a.d, a.d * b.d),
  mul: (a, b) => frac(a.n * b.n, a.d * b.d),
  div: (a, b) => frac(a.n * b.d, a.d * b.n),
  neg: (a) => ({ n: -a.n, d: a.d }),
  isZero: (a) => a.n === 0n,
};
const mod3 = (k: number) => ((k % 3) + 3) % 3;
const threes: Field<number> = {
  zero: 0,
  of: (k) => mod3(k),
  add: (a, b) => mod3(a + b),
  mul: (a, b) => mod3(a * b),
  // In the numbers modulo 3, 1 and 2 are each their own inverse.
  div: (a, b) => mod3(a * b),
  neg: (a) => mod3(-a),
  isZero: (a) => a === 0,
};

/**
 * A pyramid rule: sum, each cell the sum of the two it rests on; difference, the larger less the
 * smaller; colour, of three colours, the colour of both when they agree, else the third.
 */
export type PyramidRule = "sum" | "difference" | "colour";

const choose = (n: number, k: number): number => {
  let c = 1;
  for (let i = 0; i < k; i++) c = (c * (n - i)) / (i + 1);
  return c;
};

/**
 * coefficientsOf gives a cell of a pyramid of n rows as a sum of its bottom row: the cell at row
 * r and place p takes the bottom cell p + k as many times as the paths down to it, d over k for
 * d rows below; by the colour rule, numbering the colours 0, 1, 2, a cell is minus the sum of the
 * two below it modulo 3, so the sign flips with each row.
 */
export function coefficientsOf(n: number, row: number, place: number, rule: PyramidRule): number[] {
  const d = n - row;
  const out = Array.from({ length: n }, () => 0);
  for (let k = 0; k <= d; k++)
    out[place - 1 + k] = rule === "colour" ? mod3((d % 2 ? -1 : 1) * choose(d, k)) : choose(d, k);
  return out;
}

/** A pyramid's cells known: each a number, or a colour by its index; undefined where open. */
export type PyramidValues = readonly (readonly (number | undefined)[])[];

/** below applies a rule to the two cells a cell rests on. */
export function below(rule: PyramidRule, l: number, r: number): number {
  if (rule === "sum") return l + r;
  if (rule === "difference") return Math.abs(l - r);
  return mod3(-(l + r));
}

/**
 * Solving a pyramid tells what stands in one cell in every filling of whole numbers from 0, or of
 * colours, that keeps the rule and the cells given: value, when it is fixed and a filling exists;
 * none, when no filling exists; open, when the cells given leave it free; stopped, when a sum
 * pyramid's search for a filling ran out of tries.
 */
export type PyramidSolution =
  | { is: "value"; value: number }
  | { is: "none" }
  | { is: "open" }
  | { is: "stopped" };

/** The most bottom rows a sum pyramid tries in its search of its fillings. */
export const mostTries = 100_000;

/**
 * solvePyramid finds what stands at a cell of a pyramid. Sums and colours are linear in the
 * bottom row, so the cells given are equations in it, solved exactly. Every bottom row of colours
 * is a filling, so a colour is fixed when its sum lies in their span. A sum pyramid tries every
 * bottom row of whole numbers from 0 that keeps them, its free cells from 0 to the largest number
 * given, at most mostTries rows. A difference pyramid only builds up: a cell is fixed when the
 * cells it rests on are.
 */
export function solvePyramid(
  rule: PyramidRule,
  given: PyramidValues,
  row: number,
  place: number,
): PyramidSolution {
  const n = given.length;
  if (rule === "difference") {
    const known = given.map((r) => [...r]);
    for (let r = n - 2; r >= 0; r--)
      for (let p = 0; p <= r; p++) {
        const [l, q] = [known[r + 1]![p], known[r + 1]![p + 1]];
        if (l === undefined || q === undefined) continue;
        const v = below(rule, l, q);
        if (known[r]![p] !== undefined && known[r]![p] !== v) return { is: "none" };
        known[r]![p] = v;
      }
    const v = known[row - 1]![place - 1];
    return v === undefined ? { is: "open" } : { is: "value", value: v };
  }
  return rule === "sum"
    ? solveLinear(fractions, rule, given, row, place)
    : solveLinear(threes, rule, given, row, place);
}

function solveLinear<T>(
  field: Field<T>,
  rule: PyramidRule,
  given: PyramidValues,
  row: number,
  place: number,
): PyramidSolution {
  const n = given.length;
  // Each equation: the bottom row's coefficients, then the value.
  const rows: T[][] = [];
  given.forEach((r, i) => {
    r.forEach((v, p) => {
      if (v === undefined) return;
      rows.push([...coefficientsOf(n, i + 1, p + 1, rule).map((c) => field.of(c)), field.of(v)]);
    });
  });
  const pivots: number[] = [];
  let at = 0;
  for (let col = 0; col < n && at < rows.length; col++) {
    const k = rows.findIndex((r, i) => i >= at && !field.isZero(r[col]!));
    if (k < 0) continue;
    [rows[at], rows[k]] = [rows[k]!, rows[at]!];
    const p = rows[at]!;
    const lead = p[col]!;
    for (let c = 0; c <= n; c++) p[c] = field.div(p[c]!, lead);
    rows.forEach((r, i) => {
      if (i === at || field.isZero(r[col]!)) return;
      const f = r[col]!;
      for (let c = 0; c <= n; c++) r[c] = field.add(r[c]!, field.neg(field.mul(f, p[c]!)));
    });
    pivots.push(col);
    at++;
  }
  if (rows.slice(at).some((r) => !field.isZero(r[n]!))) return { is: "none" };
  if (rule !== "colour")
    return sumsAt(
      rows.slice(0, at) as Frac[][],
      pivots,
      n,
      given,
      coefficientsOf(n, row, place, rule),
    );
  const target = coefficientsOf(n, row, place, rule).map((c) => field.of(c));
  let value = field.zero;
  pivots.forEach((col, i) => {
    const f = target[col]!;
    if (field.isZero(f)) return;
    for (let c = 0; c < n; c++)
      target[c] = field.add(target[c]!, field.neg(field.mul(f, rows[i]![c]!)));
    value = field.add(value, field.mul(f, rows[i]![n]!));
  });
  // Every bottom row of colours is a filling, so the equations alone tell what is fixed.
  if (target.some((c) => !field.isZero(c))) return { is: "open" };
  return { is: "value", value: value as number };
}

/**
 * sumsAt finds what a cell of a sum pyramid holds in every bottom row of whole numbers from 0
 * that keeps the equations, in reduced form, each pivot fixed by the free cells. A free cell
 * that no cell given lies above can be anything: if the asked cell lies above it, the asked
 * cell is open as soon as one filling exists, and otherwise it is 0. Every other free cell lies
 * under a cell given and is at most its number, so the free cells tried from 0 to the largest
 * number given meet every filling.
 */
function sumsAt(
  rows: Frac[][],
  pivots: readonly number[],
  n: number,
  given: PyramidValues,
  target: readonly number[],
): PyramidSolution {
  const free = Array.from({ length: n }, (_, c) => c).filter((c) => !pivots.includes(c));
  const bound = free.filter((c) => rows.some((r) => r[c]!.n !== 0n));
  const loose = free.filter((c) => !bound.includes(c));
  const top = Math.max(0, ...given.flat().filter((v): v is number => v !== undefined));
  if ((top + 1) ** bound.length > mostTries) return { is: "stopped" };
  const x = Array.from({ length: n }, () => 0);
  const fits = () =>
    pivots.every((col, i) => {
      const r = rows[i]!;
      let v = r[n]!;
      for (const c of bound)
        v = fractions.add(v, fractions.neg(fractions.mul(r[c]!, fractions.of(x[c]!))));
      if (v.d !== 1n || v.n < 0n) return false;
      x[col] = Number(v.n);
      return true;
    });
  const values = new Set<number>();
  const go = (k: number): void => {
    if (k === bound.length) {
      if (fits()) values.add(target.reduce((t, c, i) => t + c * x[i]!, 0));
      return;
    }
    for (let v = 0; v <= top; v++) {
      x[bound[k]!] = v;
      go(k + 1);
    }
  };
  go(0);
  if (values.size === 0) return { is: "none" };
  if (values.size > 1 || loose.some((c) => target[c] !== 0)) return { is: "open" };
  return { is: "value", value: [...values][0]! };
}
