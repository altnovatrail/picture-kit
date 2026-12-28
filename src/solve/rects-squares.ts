// The largest equal squares a sheet or a figure of rectangles is cut into: the sides of its
// outline, and the search of a square that fits all along them.

import { cutsOf, modeOf, type Rects, type RectsScene } from "../kinds/rects.ts";
import { type Frac, heightOf, type Quantity, type Range, widthOf } from "../kinds/rects-parts.ts";
import type { Problems } from "../read.ts";
import { holesOf } from "./holes.ts";

/** The most parts of a figure with no frame that equal-squares reads. */
const mostParts = 4;

/** insideOf tells which cells of the gaps the sheet covers, by row and column: all of a frame. */
function insideOf(scene: RectsScene): boolean[][] {
  const c = cutsOf(scene);
  const out = c.ys.slice(1).map(() => c.xs.slice(1).map(() => scene.frame !== undefined));
  for (const p of scene.parts!) {
    const [x, y, w, h] = p.at;
    for (let b = c.gy.get(y)!; b < c.gy.get(y + h)!; b++)
      for (let a = c.gx.get(x)!; a < c.gx.get(x + w)!; a++) out[b]![a] = true;
  }
  return out;
}

/**
 * checkSquares holds a scene to one sheet, no square itself: a figure of at most four parts, or a
 * frame cut into parts.
 */
export function checkSquares(want: unknown, scene: RectsScene, r: Rects, problems: Problems): void {
  if (want !== "side" && want !== "count")
    problems.push(
      "question.want: must be side, how long a square is, or count, how many there are",
    );
  const mode = modeOf(scene);
  if (mode !== "figure" && mode !== "split") {
    problems.push(`${mode}: equal-squares cuts one flat sheet, a frame or a figure of parts`);
    return;
  }
  if (mode === "figure" && scene.parts!.length > mostParts)
    problems.push(`parts: equal-squares reads a figure of at most ${mostParts} parts`);
  const inside = insideOf(scene);
  if (holesOf(inside).length > 0)
    problems.push("parts: leave a hole between them; equal-squares reads a figure with none");
  const [wide, high] = [r.model.truth.w, r.model.truth.h].map((lengths) =>
    lengths.reduce((sum, l) => sum + l.toNumber(), 0),
  );
  if (wide === high && inside.every((row) => row.every((on) => on)))
    problems.push("facts: make the sheet a square itself, and there is no cut");
}

/**
 * sidesOf lists the sides of the outline, each a length: a side runs on over the ends of gaps
 * until the outline turns.
 */
export function sidesOf(scene: RectsScene, r: Rects): Quantity[] {
  const inside = insideOf(scene);
  const { m, n } = r.model;
  const at = (a: number, b: number) => inside[b]?.[a] === true;
  const out: Quantity[] = [];
  /** walk reads one line of the grid, the side of the sheet each gap of it has: -1, 1, or 0 for none. */
  const walk = (length: number, facing: (k: number) => number, form: (r: Range) => Quantity) => {
    let from = 0;
    for (let k = 1; k <= length; k++) {
      if (k < length && facing(k) === facing(from)) continue;
      if (facing(from) !== 0) out.push(form([from, k]));
      from = k;
    }
  };
  for (let b = 0; b <= n; b++)
    walk(
      m,
      (a) => Number(at(a, b)) - Number(at(a, b - 1)),
      (xs) => ({ length: widthOf(xs) }),
    );
  for (let a = 0; a <= m; a++)
    walk(
      n,
      (b) => Number(at(a, b)) - Number(at(a - 1, b)),
      (ys) => ({ length: heightOf(r.model, ys) }),
    );
  return out;
}

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

/** Block is a rectangle of the sheet by its true lengths: x0 to x1 across, y0 to y1 down. */
type Block = { x0: number; x1: number; y0: number; y1: number };

/** rowsOf gives the sheet as rectangles, a run of cells of a row each, by the facts. */
function rowsOf(scene: RectsScene, r: Rects): Block[] {
  const inside = insideOf(scene);
  const sums = (lengths: readonly Frac[]) => {
    const out = [0];
    for (const l of lengths) out.push(out.at(-1)! + l.toNumber());
    return out;
  };
  const xs = sums(r.model.truth.w);
  const ys = sums(r.model.truth.h);
  return inside.flatMap((row, b) => {
    const out: Block[] = [];
    row.forEach((k, a) => {
      if (!k) return;
      const last = out.at(-1);
      if (last && last.x1 === xs[a]) last.x1 = xs[a + 1]!;
      else out.push({ x0: xs[a]!, x1: xs[a + 1]!, y0: ys[b]!, y1: ys[b + 1]! });
    });
    return out;
  });
}

/**
 * laid tells whether squares of a side cover the sheet. The highest bare place, the leftmost of
 * them, is a corner that only the corner of a square fills, so each square has one place, and the
 * rows of squares are laid from the top, a run of squares side by side at once.
 */
function laid(blocks: readonly Block[], side: number): boolean {
  type Span = { x0: number; x1: number; y: number };
  // The squares that reach below the row now covered, from the left, with where each ends.
  let over: Span[] = [];
  const bands = [...new Set(blocks.flatMap((b) => [b.y0, b.y1]))].sort((a, b) => a - b);
  for (let i = 0; i + 1 < bands.length; i++) {
    const bottom = bands[i + 1]!;
    const sheet = blocks.filter((b) => b.y0 === bands[i]);
    let y = bands[i]!;
    while (y < bottom) {
      // What reaches down here lies on the sheet, or the squares stick out of it.
      over = over.filter((s) => s.y > y);
      if (!over.every((s) => sheet.some((b) => b.x0 <= s.x0 && s.x1 <= b.x1))) return false;
      for (const b of sheet) {
        const mine = over.filter((s) => b.x0 <= s.x0 && s.x1 <= b.x1);
        const ends = [...mine, { x0: b.x1, x1: b.x1, y }];
        let x = b.x0;
        for (const s of ends) {
          if ((s.x0 - x) % side !== 0) return false;
          if (s.x0 > x) over.push({ x0: x, x1: s.x0, y: y + side });
          x = s.x1;
        }
      }
      over.sort((p, q) => p.x0 - q.x0);
      y = Math.min(bottom, ...over.map((s) => s.y));
    }
  }
  return over.every((s) => s.y <= bands.at(-1)!);
}

/**
 * largestSquares is the side of the largest squares, a whole number, that cover the sheet with
 * nothing left over, and how many there are. The largest number that shares every side of the
 * outline always serves; where the sheet has a step, larger squares may pass it, as two rows of
 * two squares, one row moved along by half a square, so each larger side that could serve is
 * tried.
 */
export function largestSquares(
  scene: RectsScene,
  r: Rects,
  sides: readonly number[],
): { side: number; count: number } {
  const blocks = rowsOf(scene, r);
  const area = blocks.reduce((sum, b) => sum + (b.x1 - b.x0) * (b.y1 - b.y0), 0);
  const shared = sides.reduce((a, b) => gcd(a, b), 0);
  // A block of the top row has a corner at each end, so its width holds whole squares.
  const top = blocks[0]!.x1 - blocks[0]!.x0;
  for (let side = top; side > shared; side--)
    if (top % side === 0 && area % (side * side) === 0 && laid(blocks, side))
      return { side, count: area / (side * side) };
  return { side: shared, count: area / (shared * shared) };
}
