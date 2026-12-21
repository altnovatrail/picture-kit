import type { P } from "../svg.ts";

/**
 * The atoms of a sheet of squares: each square cut by its two diagonals into
 * four quarters, the triangles between its sides and its centre. A fold along
 * a line of the squares or along their diagonals, a quarter turn and a flip
 * all take quarters onto quarters, so whatever is folded, punched, cut,
 * turned or laid together stays exact, quarter by quarter.
 */
export const quarters = ["top", "right", "bottom", "left"] as const;
export type Quarter = (typeof quarters)[number];
/** An atom is the quarter q (an index of quarters) of the square at row r, column c, from 0. */
export type Atom = { r: number; c: number; q: number };

/** The parts of a square: whole, the half at a corner, or a quarter. */
export const parts = ["whole", "nw", "ne", "se", "sw", "top", "right", "bottom", "left"] as const;
export type Part = (typeof parts)[number];
export const partQuarters: Record<Part, readonly number[]> = {
  whole: [0, 1, 2, 3],
  nw: [0, 3],
  ne: [0, 1],
  se: [1, 2],
  sw: [2, 3],
  top: [0],
  right: [1],
  bottom: [2],
  left: [3],
};
const halfWords: Record<string, string> = {
  nw: "top-left",
  ne: "top-right",
  se: "bottom-right",
  sw: "bottom-left",
};

/** A map of the plane, x' = a x + c y + e and y' = b x + d y + f, as SVG writes a matrix. */
export type Mat = readonly [number, number, number, number, number, number];
export const identity: Mat = [1, 0, 0, 1, 0, 0];

/** andThen is the map that does m first and k after it. */
export function andThen(m: Mat, k: Mat): Mat {
  return [
    k[0] * m[0] + k[2] * m[1],
    k[1] * m[0] + k[3] * m[1],
    k[0] * m[2] + k[2] * m[3],
    k[1] * m[2] + k[3] * m[3],
    k[0] * m[4] + k[2] * m[5] + k[4],
    k[1] * m[4] + k[3] * m[5] + k[5],
  ];
}

export function apply(m: Mat, p: P): P {
  return { x: m[0] * p.x + m[2] * p.y + m[4], y: m[1] * p.x + m[3] * p.y + m[5] };
}

/** The corners of each quarter, in doubled units: square corners even, the centre odd. */
const corners: readonly (readonly [number, number])[][] = [
  [
    [0, 0],
    [2, 0],
    [1, 1],
  ],
  [
    [2, 0],
    [2, 2],
    [1, 1],
  ],
  [
    [2, 2],
    [0, 2],
    [1, 1],
  ],
  [
    [0, 2],
    [0, 0],
    [1, 1],
  ],
];
const centres: readonly P[] = [
  { x: 0.5, y: 1 / 6 },
  { x: 5 / 6, y: 0.5 },
  { x: 0.5, y: 5 / 6 },
  { x: 1 / 6, y: 0.5 },
];

export function key(a: Atom): number {
  return (a.r * 64 + a.c) * 4 + a.q;
}

export function centreOf(a: Atom): P {
  const local = centres[a.q]!;
  return { x: a.c + local.x, y: a.r + local.y };
}

/** atomAt finds the atom whose centre is at p. */
function atomAt(p: P): Atom {
  const r = Math.floor(p.y);
  const c = Math.floor(p.x);
  const dx = p.x - c - 0.5;
  const dy = p.y - r - 0.5;
  const q = Math.abs(dy) > Math.abs(dx) ? (dy < 0 ? 0 : 2) : dx > 0 ? 1 : 3;
  return { r, c, q };
}

/** mapAtom takes an atom where a map of the squares takes it. */
export function mapAtom(a: Atom, m: Mat): Atom {
  return atomAt(apply(m, centreOf(a)));
}

export function sortAtoms(atoms: Atom[]): Atom[] {
  return atoms.sort((a, b) => key(a) - key(b));
}

export function atomsOf(r: number, c: number, part: Part): Atom[] {
  return partQuarters[part].map((q) => ({ r, c, q }));
}

/** sheetAtoms are every atom of a sheet of rows by cols squares. */
export function sheetAtoms(rows: number, cols: number): Atom[] {
  const out: Atom[] = [];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) for (let q = 0; q < 4; q++) out.push({ r, c, q });
  return out;
}

export type Box = { x0: number; y0: number; x1: number; y1: number };

/** boxOf is the box round some atoms, in squares. */
export function boxOf(atoms: readonly Atom[]): Box {
  const box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const a of atoms)
    for (const [x, y] of corners[a.q]!) {
      box.x0 = Math.min(box.x0, a.c + x / 2);
      box.x1 = Math.max(box.x1, a.c + x / 2);
      box.y0 = Math.min(box.y0, a.r + y / 2);
      box.y1 = Math.max(box.y1, a.r + y / 2);
    }
  return box;
}

type Edge = { a: readonly [number, number]; b: readonly [number, number]; count: number };

/** edgesOf lists each side of the atoms once, with how many of the atoms it bounds. */
function edgesOf(atoms: readonly Atom[]): Edge[] {
  const out = new Map<string, Edge>();
  for (const at of atoms) {
    const v = corners[at.q]!.map(([x, y]) => [2 * at.c + x, 2 * at.r + y] as const);
    for (let i = 0; i < 3; i++) {
      const a = v[i]!;
      const b = v[(i + 1) % 3]!;
      const name = a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]) ? `${a},${b}` : `${b},${a}`;
      const seen = out.get(name);
      if (seen) seen.count++;
      else out.set(name, { a, b, count: 1 });
    }
  }
  return [...out.values()];
}

/**
 * loopsOf chains the outer sides of some atoms into closed loops, in squares,
 * dropping the corners that lie on a straight side; filled with the even-odd
 * rule they draw the atoms, holes and all.
 */
export function loopsOf(atoms: readonly Atom[]): P[][] {
  const edges = edgesOf(atoms).filter((e) => e.count === 1);
  const at = new Map<string, number[]>();
  edges.forEach((e, i) => {
    for (const p of [e.a, e.b]) {
      const name = `${p}`;
      const list = at.get(name);
      if (list) list.push(i);
      else at.set(name, [i]);
    }
  });
  const used = new Set<number>();
  const loops: P[][] = [];
  for (let first = 0; first < edges.length; first++) {
    if (used.has(first)) continue;
    used.add(first);
    const start = edges[first]!.a;
    const points = [start, edges[first]!.b];
    for (;;) {
      const end = points[points.length - 1]!;
      if (end[0] === start[0] && end[1] === start[1]) break;
      const next = at.get(`${end}`)!.find((i) => !used.has(i));
      if (next === undefined) break;
      used.add(next);
      const e = edges[next]!;
      points.push(e.a[0] === end[0] && e.a[1] === end[1] ? e.b : e.a);
    }
    points.pop();
    const kept = points.filter((p, i) => {
      const a = points[(i + points.length - 1) % points.length]!;
      const b = points[(i + 1) % points.length]!;
      return (p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0]) !== 0;
    });
    loops.push(kept.map(([x, y]) => ({ x: x / 2, y: y / 2 })));
  }
  return loops;
}

/**
 * innerLines lists the sides between two of the atoms that pass a test, joined
 * into the longest straight lines, in squares: the lines of the squares on a
 * sheet, or the crease of a fold.
 */
export function innerLines(atoms: readonly Atom[], keep: (a: P, b: P) => boolean): [P, P][] {
  const pieces = edgesOf(atoms)
    .filter((e) => e.count === 2)
    .map(
      (e) =>
        [
          { x: e.a[0] / 2, y: e.a[1] / 2 },
          { x: e.b[0] / 2, y: e.b[1] / 2 },
        ] as [P, P],
    )
    .filter(([a, b]) => keep(a, b));
  // Group the pieces by the line they lie on, then join those that meet.
  const lines = new Map<string, [P, P][]>();
  for (const [a, b] of pieces) {
    const dx = Math.sign(b.x - a.x);
    const dy = Math.sign(b.y - a.y);
    const [u, v] = dx < 0 || (dx === 0 && dy < 0) ? [b, a] : [a, b];
    const d = { x: Math.sign(v.x - u.x), y: Math.sign(v.y - u.y) };
    const name = `${d.x},${d.y},${d.y * u.x - d.x * u.y}`;
    const list = lines.get(name);
    if (list) list.push([u, v]);
    else lines.set(name, [[u, v]]);
  }
  const out: [P, P][] = [];
  for (const list of lines.values()) {
    list.sort((p, q) => p[0].x - q[0].x || p[0].y - q[0].y);
    let cur = list[0]!;
    for (const seg of list.slice(1)) {
      if (seg[0].x === cur[1].x && seg[0].y === cur[1].y) cur = [cur[0], seg[1]];
      else {
        out.push(cur);
        cur = seg;
      }
    }
    out.push(cur);
  }
  return out;
}

/** pieceCount counts the pieces some atoms fall into, atoms joined side to side. */
export function pieceCount(atoms: readonly Atom[]): number {
  const index = new Map(atoms.map((a, i) => [key(a), i]));
  const seen = new Set<number>();
  let pieces = 0;
  const neighbours = (a: Atom): Atom[] => {
    const inCell = [(a.q + 1) % 4, (a.q + 3) % 4].map((q) => ({ r: a.r, c: a.c, q }));
    const across = [
      { r: a.r - 1, c: a.c, q: 2 },
      { r: a.r, c: a.c + 1, q: 3 },
      { r: a.r + 1, c: a.c, q: 0 },
      { r: a.r, c: a.c - 1, q: 1 },
    ][a.q]!;
    return [...inCell, across];
  };
  atoms.forEach((first, i) => {
    if (seen.has(i)) return;
    pieces++;
    seen.add(i);
    const todo = [first];
    while (todo.length > 0) {
      const a = todo.pop()!;
      for (const b of neighbours(a)) {
        if (b.r < 0 || b.c < 0) continue;
        const j = index.get(key(b));
        if (j !== undefined && !seen.has(j)) {
          seen.add(j);
          todo.push(b);
        }
      }
    }
  });
  return pieces;
}

/**
 * cellWords says which part of a square some of its quarters make: "the
 * square", "the top-left half", "the top quarter", "the top and left quarters".
 */
export function cellWords(qs: readonly number[]): string {
  const set = [...new Set(qs)].sort((a, b) => a - b);
  if (set.length === 4) return "the whole square";
  if (set.length === 2) {
    const half = (Object.keys(halfWords) as Part[]).find(
      (p) => partQuarters[p].length === 2 && partQuarters[p].every((q) => set.includes(q)),
    );
    if (half) return `the ${halfWords[half]} half`;
  }
  const names = set.map((q) => quarters[q]!);
  if (names.length === 1) return `the ${names[0]} quarter`;
  return `the ${names.slice(0, -1).join(", ")} and ${names[names.length - 1]} quarters`;
}

/** partWords says a part of a square at its place: "the top-left half of the square at row 1, column 2". */
export function partWords(part: Part, r: number, c: number): string {
  const where = `the square at row ${r}, column ${c}`;
  if (part === "whole") return where;
  return `${cellWords(partQuarters[part])} of ${where}`;
}

/** The four ways a mark can point, clockwise from up, as vectors on the screen. */
export const ways = ["up", "right", "down", "left"] as const;
const wayVectors: readonly P[] = [
  { x: 0, y: -1 },
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
];

/** turnOf is the quarter turn, clockwise in degrees, that takes the way `from` to where a map sends it. */
export function turnOf(m: Mat, from: number): number {
  const v = wayVectors[from]!;
  const w = { x: m[0] * v.x + m[2] * v.y, y: m[1] * v.x + m[3] * v.y };
  const to = wayVectors.findIndex((u) => u.x === w.x && u.y === w.y);
  return ((((to - from) % 4) + 4) % 4) * 90;
}

/** turnMat is the turn clockwise by a multiple of 90 degrees, about the origin. */
export function turnMat(turn: number): Mat {
  const k = (((turn / 90) % 4) + 4) % 4;
  return ([identity, [0, 1, -1, 0, 0, 0], [-1, 0, 0, -1, 0, 0], [0, -1, 1, 0, 0, 0]] as Mat[])[k]!;
}

/** linear is a map without its shift; transposed, an orthogonal one is undone. */
export function transposed(m: Mat): Mat {
  return [m[0], m[2], m[1], m[3], 0, 0];
}

const halvesRu: Record<string, string> = {
  nw: "левая верхняя",
  ne: "правая верхняя",
  se: "правая нижняя",
  sw: "левая нижняя",
};
const quartersRu = ["верхняя", "правая", "нижняя", "левая"] as const;

/** placeRu says a square's place in Russian: "в ряду 1, столбце 2". */
export function placeRu(r: number, c: number): string {
  return `в ряду ${r}, столбце ${c}`;
}

/**
 * partRu says in Russian which part of the square at row r, column c some of its quarters make:
 * "клетка в ряду 1, столбце 2", "левая верхняя половина клетки в ряду 1, столбце 2", "верхняя и
 * левая четверти клетки в ряду 1, столбце 2".
 */
export function partRu(qs: readonly number[], r: number, c: number): string {
  const set = [...new Set(qs)].sort((a, b) => a - b);
  const of = `клетки ${placeRu(r, c)}`;
  if (set.length === 4) return `клетка ${placeRu(r, c)}`;
  if (set.length === 2) {
    const half = (Object.keys(halvesRu) as Part[]).find((p) =>
      partQuarters[p].every((q) => set.includes(q)),
    );
    if (half) return `${halvesRu[half]} половина ${of}`;
  }
  const names = set.map((q) => quartersRu[q]!);
  if (names.length === 1) return `${names[0]} четверть ${of}`;
  return `${names.slice(0, -1).join(", ")} и ${names[names.length - 1]} четверти ${of}`;
}

/** The four ways a mark can point, in Russian, as ways lists them. */
export const waysRu = ["вверх", "вправо", "вниз", "влево"] as const;
