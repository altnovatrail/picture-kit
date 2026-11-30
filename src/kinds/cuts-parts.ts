// The pieces a shape falls into along straight cuts, counted exactly: every point the count
// relies on is a crossing of two lines through points of the scene, and the scene's points are
// whole or half units, so each is a fraction of whole numbers and every test is a comparison of
// whole numbers. Coordinates are doubled, to make the halves whole; a scene's points stay within
// -4 and 28 doubled, so a line's coefficients stay within 32 and 1 792, a crossing's within
// 2 048 and 114 688, and every product a test forms within 10^11, far below the 2^53 to which
// JavaScript's numbers are exact.

/** A line a·x + b·y + c = 0 in doubled units, its coefficients whole numbers. */
export type Line = { a: number; b: number; c: number };
/** A point (x / d, y / d) in doubled units, d > 0, all whole numbers. */
export type Point = { x: number; y: number; d: number };

/** lineThrough is the line through two points of the scene, in doubled units. */
export function lineThrough(p: readonly [number, number], q: readonly [number, number]): Line {
  const [x1, y1, x2, y2] = [p[0] * 2, p[1] * 2, q[0] * 2, q[1] * 2];
  const a = y2 - y1;
  const b = x1 - x2;
  return { a, b, c: -(a * x1 + b * y1) };
}

/** point is a point of the scene, in doubled units. */
export function point(p: readonly [number, number]): Point {
  return { x: p[0] * 2, y: p[1] * 2, d: 1 };
}

/** meet is where two lines cross, or undefined for parallel lines. */
export function meet(l: Line, m: Line): Point | undefined {
  const d = l.a * m.b - m.a * l.b;
  if (d === 0) return undefined;
  const x = l.b * m.c - m.b * l.c;
  const y = m.a * l.c - l.a * m.c;
  return d > 0 ? { x, y, d } : { x: -x, y: -y, d: -d };
}

/** side is on which side of a line a point lies: 1, -1, or 0 on it. */
export function side(l: Line, p: Point): number {
  return Math.sign(l.a * p.x + l.b * p.y + l.c * p.d);
}

/** samePoint tells whether two points are one. */
export function samePoint(p: Point, q: Point): boolean {
  return p.x * q.d === q.x * p.d && p.y * q.d === q.y * p.d;
}

/** sameLine tells whether two lines are one: their coefficients in proportion. */
export function sameLine(l: Line, m: Line): boolean {
  return l.a * m.b === m.a * l.b && l.a * m.c === m.a * l.c && l.b * m.c === m.b * l.c;
}

/** where is a point in units, for drawing and for measuring how near things stand. */
export function where(p: Point): { x: number; y: number } {
  return { x: p.x / p.d / 2, y: p.y / p.d / 2 };
}

/**
 * A round shape in doubled units: a disc, or a ring between two circles about
 * one centre. inside tells whether a point lies strictly within it.
 */
export type Round = { cx: number; cy: number; outer: number; inner: number };

function within(r: Round, p: Point, radius: number): number {
  const dx = p.x - r.cx * p.d;
  const dy = p.y - r.cy * p.d;
  return Math.sign(dx * dx + dy * dy - radius * radius * p.d * p.d);
}

export function insideRound(r: Round, p: Point): boolean {
  return within(r, p, r.outer) < 0 && (r.inner === 0 || within(r, p, r.inner) > 0);
}

/** crosses tells whether a line passes through the inside of a circle about the round's centre. */
export function crosses(l: Line, r: Round, radius: number): boolean {
  const s = l.a * r.cx + l.b * r.cy + l.c;
  return s * s < radius * radius * (l.a * l.a + l.b * l.b);
}

/**
 * roundPieces counts the pieces of a disc or a ring along lines, each of
 * which crosses it, no two of them the same, by Euler's formula for the
 * drawing the lines and the circles make: pieces = edges − vertices +
 * parts − holes. A line through the hole of a ring is two pieces of line; a
 * crossing of lines strictly inside is one vertex however many lines meet
 * there, and each line through it is cut there once. The ends of the pieces
 * of line on the circles count two to a piece, as if apart: two that fall on
 * one point of a circle take one vertex and one arc away together, which
 * leaves the count as it is.
 */
export function roundPieces(r: Round, lines: readonly Line[]): number {
  const crossing: Point[] = [];
  const through = lines.map(() => 0);
  lines.forEach((l, i) => {
    for (let j = 0; j < i; j++) {
      const p = meet(l, lines[j]!);
      if (!p || !insideRound(r, p)) continue;
      if (!crossing.some((q) => samePoint(p, q))) crossing.push(p);
    }
  });
  for (const p of crossing)
    lines.forEach((l, i) => {
      if (side(l, p) === 0) through[i]!++;
    });
  const hole = r.inner > 0;
  const holed = lines.filter((l) => hole && crosses(l, r, r.inner)).length;
  const pieces = lines.length + holed;
  const outerEnds = 2 * lines.length;
  const innerEnds = 2 * holed;
  const vertices =
    crossing.length +
    outerEnds +
    innerEnds +
    (outerEnds === 0 ? 1 : 0) +
    (hole && innerEnds === 0 ? 1 : 0);
  const edges =
    pieces +
    through.reduce((s, k) => s + k, 0) +
    Math.max(1, outerEnds) +
    (hole ? Math.max(1, innerEnds) : 0);
  const parts = hole && holed === 0 ? 2 : 1;
  return edges - vertices + parts - (hole ? 1 : 0);
}

/** signsOf is on which side of each line a point lies: in a convex shape, the piece it is on. */
export function signsOf(lines: readonly Line[], p: Point): string {
  return lines.map((l) => (side(l, p) > 0 ? "+" : "-")).join("");
}

// --- shapes of squares ----------------------------------------------------------------------------

/** A convex piece: its corners in order, and for each the line of the side that leaves it. */
type Piece = { cell: number; corners: Point[]; sides: Line[] };

/** The four sides of the square of a cell, in doubled units: top, right, bottom, left. */
function squareOf(cell: number, col: number, row: number): Piece {
  const [x0, y0, x1, y1] = [2 * col, 2 * row, 2 * col + 2, 2 * row + 2];
  const at = (x: number, y: number): Point => ({ x, y, d: 1 });
  return {
    cell,
    corners: [at(x0, y0), at(x1, y0), at(x1, y1), at(x0, y1)],
    sides: [
      { a: 0, b: 1, c: -y0 },
      { a: 1, b: 0, c: -x1 },
      { a: 0, b: 1, c: -y1 },
      { a: 1, b: 0, c: -x0 },
    ],
  };
}

/**
 * split cuts a convex piece along a line that passes through its inside, or
 * gives it back whole. Each new corner is a crossing of the line with the
 * line of a side, so it stays a crossing of two lines of the scene.
 */
function split(piece: Piece, l: Line): Piece[] {
  const s = piece.corners.map((p) => side(l, p));
  if (!s.some((v) => v > 0) || !s.some((v) => v < 0)) return [piece];
  const halves: Piece[] = [];
  for (const keep of [1, -1]) {
    const corners: Point[] = [];
    const sides: Line[] = [];
    const n = piece.corners.length;
    for (let k = 0; k < n; k++) {
      const [sk, sn] = [s[k]! * keep, s[(k + 1) % n]! * keep];
      const here = piece.corners[k]!;
      const along = piece.sides[k]!;
      if (sk > 0 || (sk === 0 && sn > 0)) {
        corners.push(here);
        sides.push(along);
      } else if (sk === 0) {
        corners.push(here);
        sides.push(l);
      }
      if (sk * sn < 0) {
        corners.push(meet(l, along)!);
        sides.push(sk > 0 ? l : along);
      }
    }
    halves.push({ cell: piece.cell, corners, sides });
  }
  return halves;
}

/** The stretch of a piece's outline along a line: the least and most of a coordinate there. */
function stretch(piece: Piece, onX: boolean, at: number): [Point, Point] | undefined {
  const on = piece.corners.filter((p) => (onX ? p.x : p.y) === at * p.d);
  if (on.length < 2) return undefined;
  const key = (p: Point) => (onX ? p.y : p.x);
  const less = (p: Point, q: Point) => key(p) * q.d < key(q) * p.d;
  let lo = on[0]!;
  let hi = on[0]!;
  for (const p of on) {
    if (less(p, lo)) lo = p;
    if (less(hi, p)) hi = p;
  }
  return [lo, hi];
}

/** overlaps tells whether two stretches of one line share more than a point. */
function overlaps(a: [Point, Point], b: [Point, Point], onX: boolean): boolean {
  const key = (p: Point) => (onX ? p.y : p.x);
  // max(lo) < min(hi), each compared as fractions.
  const less = (p: Point, q: Point) => key(p) * q.d < key(q) * p.d;
  const lo = less(a[0], b[0]) ? b[0] : a[0];
  const hi = less(a[1], b[1]) ? a[1] : b[1];
  return less(lo, hi);
}

/** holds tells whether a point lies inside a convex piece or on its outline. */
function holds(piece: Piece, p: Point): boolean {
  return piece.sides.every((l, k) => {
    const s = side(l, p);
    if (s === 0) return true;
    // The inside is the side of this line on which the piece's other corners lie.
    const n = piece.corners.length;
    for (let j = 0; j < n; j++) {
      if (j === k || j === (k + 1) % n) continue;
      const t = side(l, piece.corners[j]!);
      if (t !== 0) return t === s;
    }
    return true;
  });
}

/**
 * Squares: a shape made of unit squares, cell by cell, as rows of columns,
 * and what lines do to it. pieces is how many pieces the lines cut it into;
 * pieceOf says, for a point of the shape, which piece holds it, by a number
 * from 0, or -1 for a point outside.
 */
export type Cutting = { pieces: number; pieceOf: (p: Point) => number };

/**
 * cutSquares cuts every square of a shape along every line, each square into
 * convex pieces, and joins two pieces of neighbouring squares where they
 * share a stretch of the side between the squares, unless a line runs along
 * that side.
 */
export function cutSquares(
  cells: readonly (readonly [number, number])[],
  lines: readonly Line[],
): Cutting {
  const index = new Map(cells.map(([c, r], i) => [`${c},${r}`, i]));
  let pieces: Piece[] = cells.map(([c, r], i) => squareOf(i, c, r));
  for (const l of lines) pieces = pieces.flatMap((p) => split(p, l));
  const owner = pieces.map((_, i) => i);
  const find = (i: number): number => {
    if (owner[i] !== i) owner[i] = find(owner[i]!);
    return owner[i]!;
  };
  const byCell = cells.map(() => [] as number[]);
  pieces.forEach((p, i) => {
    byCell[p.cell]!.push(i);
  });
  cells.forEach(([c, r], i) => {
    for (const [dc, dr] of [
      [1, 0],
      [0, 1],
    ] as const) {
      const j = index.get(`${c + dc},${r + dr}`);
      if (j === undefined) continue;
      const onX = dc === 1;
      const at = onX ? 2 * (c + 1) : 2 * (r + 1);
      const sideLine: Line = onX ? { a: 1, b: 0, c: -at } : { a: 0, b: 1, c: -at };
      if (lines.some((l) => sameLine(l, sideLine))) continue;
      for (const a of byCell[i]!)
        for (const b of byCell[j]!) {
          const sa = stretch(pieces[a]!, onX, at);
          const sb = stretch(pieces[b]!, onX, at);
          if (sa && sb && overlaps(sa, sb, onX)) owner[find(a)] = find(b);
        }
    }
  });
  const roots = [...new Set(pieces.map((_, i) => find(i)))].sort((a, b) => a - b);
  return {
    pieces: roots.length,
    pieceOf: (p) => {
      const k = pieces.findIndex((piece) => holds(piece, p));
      return k < 0 ? -1 : roots.indexOf(find(k));
    },
  };
}

/** crossesSquare tells whether a line passes through the inside of the unit square of a cell. */
export function crossesSquare(l: Line, col: number, row: number): boolean {
  const s = squareOf(0, col, row).corners.map((p) => side(l, p));
  return s.some((v) => v > 0) && s.some((v) => v < 0);
}
