// The figure of a scene of cut as numbers: its rows of tokens read, each square cut along both
// diagonals into four quarters, so that a half square and a square cut along a diagonal are sets
// of quarters too, and a shape turned or flipped is again a set of quarters.

import type { Problems } from "../read.ts";

/**
 * A token of a row: one symbol for a whole square, or two with a diagonal
 * between them for a square cut along it — "/" from its bottom-left corner
 * to its top-right, "\" from its top-left to its bottom-right —, the first
 * symbol the half above the diagonal and the second the half below.
 */
export type Token = { whole: string } | { diagonal: "/" | "\\"; upper: string; lower: string };

/** The quarters of a square: 0 the top one, 1 the right, 2 the bottom, 3 the left. */
const halves = {
  "/": { upper: [0, 3], lower: [1, 2] },
  "\\": { upper: [0, 1], lower: [2, 3] },
} as const;

/** The half of a square each half's quarters make, by the corner it keeps. */
export const halfNames: Record<string, string> = {
  "0,3": "top-left",
  "0,1": "top-right",
  "1,2": "bottom-right",
  "2,3": "bottom-left",
};

/** tokensOf reads a row into its tokens, each symbol one of symbols; undefined if it cannot. */
export function tokensOf(row: string, symbols: string): Token[] | undefined {
  const out: Token[] = [];
  const chars = [...row];
  let i = 0;
  while (i < chars.length) {
    const a = chars[i]!;
    if (!symbols.includes(a)) return undefined;
    const d = chars[i + 1];
    if (d === "/" || d === "\\") {
      const b = chars[i + 2];
      if (b === undefined || !symbols.includes(b)) return undefined;
      out.push({ diagonal: d, upper: a, lower: b });
      i += 3;
    } else {
      out.push({ whole: a });
      i += 1;
    }
  }
  return out;
}

/** quartersOf gives the symbol of each quarter of a token's square, top, right, bottom, left. */
export function quartersOf(token: Token): string[] {
  if ("whole" in token) return [token.whole, token.whole, token.whole, token.whole];
  const out = ["", "", "", ""];
  const h = halves[token.diagonal];
  for (const q of h.upper) out[q] = token.upper;
  for (const q of h.lower) out[q] = token.lower;
  return out;
}

/**
 * Grid is rows of tokens read: the symbol of every quarter, by row, column
 * and quarter, and how many rows and columns.
 */
export type Grid = { rows: number; cols: number; at: string[][][] };

/**
 * readRows reads rows of tokens, each row as many tokens as the first; a
 * problem at its path, with the words a writer can act on, when it cannot.
 */
export function readRows(
  value: unknown,
  path: string,
  symbols: string,
  sizes: { rows: number; cols: number },
  problems: Problems,
): Grid | undefined {
  if (!Array.isArray(value) || value.length === 0) {
    problems.push(`${path}: must be a list of rows, each a text, as ["##", "#."]`);
    return undefined;
  }
  if (value.length > sizes.rows) {
    problems.push(`${path}: must hold at most ${sizes.rows} rows`);
    return undefined;
  }
  const before = problems.length;
  const rows = value.map((row, r) => {
    const tokens = typeof row === "string" ? tokensOf(row, symbols) : undefined;
    if (!tokens || tokens.length === 0)
      problems.push(
        `${path}[${r}]: must be a text of squares, each one of ${[...symbols].join(" ")}, or two of them with / or \\ between for a square cut along a diagonal`,
      );
    return tokens ?? [];
  });
  if (problems.length > before) return undefined;
  const cols = rows[0]!.length;
  rows.forEach((row, r) => {
    if (row.length !== cols)
      problems.push(`${path}[${r}]: must hold ${cols} squares, as the first row does`);
  });
  if (cols > sizes.cols) problems.push(`${path}[0]: must hold at most ${sizes.cols} squares`);
  if (problems.length > before) return undefined;
  return { rows: rows.length, cols, at: rows.map((row) => row.map((t) => quartersOf(t))) };
}

// --- quarters and shapes ----------------------------------------------------------------------

/** A quarter: [row, column, quarter], the quarter 0 top, 1 right, 2 bottom, 3 left. */
export type Quarter = [number, number, number];
export type Shape = Quarter[];

export const quarterOrder = (a: Quarter, b: Quarter): number =>
  a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
export const quarterKey = (q: Quarter): string => `${q[0]},${q[1]},${q[2]}`;

/** shapeOf lists the quarters of a grid whose symbol `is` accepts, in the order of rows, columns and quarters. */
export function shapeOf(grid: Grid, is: (symbol: string) => boolean): Shape {
  const out: Shape = [];
  grid.at.forEach((row, r) => {
    row.forEach((cell, c) => {
      cell.forEach((symbol, q) => {
        if (is(symbol)) out.push([r, c, q]);
      });
    });
  });
  return out;
}

/** neighboursOf lists the quarters that share a side with a quarter: two in its square, one beyond. */
export function neighboursOf(q: Quarter): Quarter[] {
  const [r, c, k] = q;
  const beyond: Quarter[] = [
    [r - 1, c, 2],
    [r, c + 1, 3],
    [r + 1, c, 0],
    [r, c - 1, 1],
  ];
  return [[r, c, (k + 1) % 4], [r, c, (k + 3) % 4], beyond[k]!];
}

/** isConnected tells whether a shape is one piece: every quarter reached from the first across sides. */
export function isConnected(shape: Shape): boolean {
  if (shape.length === 0) return false;
  const left = new Set(shape.map((q) => quarterKey(q)));
  const stack = [shape[0]!];
  left.delete(quarterKey(shape[0]!));
  while (stack.length > 0) {
    const q = stack.pop()!;
    for (const n of neighboursOf(q)) {
      const k = quarterKey(n);
      if (!left.has(k)) continue;
      left.delete(k);
      stack.push(n);
    }
  }
  return left.size === 0;
}

/** normal moves a shape so that its top row and left column are 0, and sorts its quarters. */
export function normal(shape: Shape): Shape {
  const r0 = Math.min(...shape.map((q) => q[0]));
  const c0 = Math.min(...shape.map((q) => q[1]));
  return shape.map((q): Quarter => [q[0] - r0, q[1] - c0, q[2]]).sort(quarterOrder);
}

/** A quarter turn clockwise: a row becomes a column, and each quarter the next one round. */
export const turned = (shape: Shape): Shape =>
  shape.map((q): Quarter => [q[1], -q[0], (q[2] + 1) % 4]);

/** A mirror image left to right: the right and left quarters change places. */
export const mirrored = (shape: Shape): Shape =>
  shape.map((q): Quarter => [q[0], -q[1], q[2] % 2 === 1 ? 4 - q[2] : q[2]]);

export const shapeKey = (shape: Shape): string =>
  normal(shape)
    .map((q) => quarterKey(q))
    .join(" ");

/** posesOf lists the ways a shape lies, each normal and different: turned, and flipped too if flip. */
export function posesOf(shape: Shape, flip: boolean): Shape[] {
  const out = new Map<string, Shape>();
  for (const start of flip ? [shape, mirrored(shape)] : [shape]) {
    let s = start;
    for (let k = 0; k < 4; k++) {
      const n = normal(s);
      out.set(n.map((q) => quarterKey(q)).join(" "), n);
      s = turned(s);
    }
  }
  return [...out.values()];
}

/** sameShape tells whether a shape lies as another, turned, and flipped too if flip. */
export function sameShape(a: Shape, b: Shape, flip: boolean): boolean {
  if (a.length !== b.length) return false;
  const want = shapeKey(b);
  return posesOf(a, flip).some((p) => p.map((q) => quarterKey(q)).join(" ") === want);
}

/** areaOf is the area of a shape in squares: four quarters a square. */
export const areaOf = (shape: Shape): number => shape.length / 4;
