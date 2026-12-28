// The fewest squares a figure on squared paper is cut into, of any whole sides: the search and what
// it reads.

import { type CutScene, figureOf } from "../kinds/cut.ts";
import type { Problems } from "../read.ts";
import { holesOf } from "./holes.ts";

/** The most rows and columns of a figure that fewest-squares cuts. */
const most = 8;

/** cellsOf gives the whole squares of a figure, by row and column. */
const cellsOf = (s: CutScene): boolean[][] =>
  figureOf(s).grid.at.map((row) => row.map((cell) => cell.every((x) => x === "#")));

/** checkFewest holds a scene to one uncut figure of whole squares, with no hole and no square itself. */
export function checkFewest(s: CutScene, problems: Problems): void {
  if (s.lines === "diagonals")
    problems.push("lines: fewest-squares cuts along the grid lines alone");
  for (const m of ["marks", "shaded", "parts", "piece", "target"] as const)
    if (s[m] !== undefined) problems.push(`${m}: fewest-squares reads the uncut figure alone`);
  const { grid, shape } = figureOf(s);
  if (grid.rows > most || grid.cols > most)
    problems.push(
      `cells: fewest-squares cuts a figure of at most ${most} rows and ${most} columns`,
    );
  if (grid.at.some((row) => row.some((cell) => new Set(cell).size > 1))) {
    problems.push("cells: fewest-squares reads whole squares, and a half square is in no square");
    return;
  }
  if (holesOf(cellsOf(s)).length > 0)
    problems.push("cells: fewest-squares reads a figure with no hole");
  const wide = new Set(shape.map((q) => q[1])).size;
  const high = new Set(shape.map((q) => q[0])).size;
  if (wide === high && shape.length === 4 * wide * high)
    problems.push("cells: is a square itself, and there is no cut");
}

/**
 * fewestSquares is the fewest squares the figure falls into, by trying at its first bare square, the
 * leftmost of the highest, every square whose corner it is; what is left is known by how far down
 * each column is covered, and solved once. undefined when it stops at `tries` squares laid.
 */
export function fewestSquares(s: CutScene, tries: number): number | undefined {
  const cells = cellsOf(s);
  const rows = cells.length;
  const known = new Map<string, number>();
  let laid = 0;
  /** below is the row of the next square of a column that is bare from a row down. */
  const below = (c: number, from: number) => {
    let r = from;
    while (r < rows && !cells[r]![c]) r++;
    return r;
  };
  const least = (reach: readonly number[]): number => {
    const r = Math.min(...reach);
    if (r === rows) return 0;
    const key = reach.join();
    const had = known.get(key);
    if (had !== undefined) return had;
    const c = reach.indexOf(r);
    let best = Number.POSITIVE_INFINITY;
    for (let side = 1; r + side <= rows; side++) {
      const last = c + side - 1;
      // A larger square needs the next column bare from this row down, and every place it covers.
      if (reach[last] !== r) break;
      const covers = Array.from({ length: side }, (_, i) => i).every(
        (i) => cells[r + side - 1]![c + i] && cells[r + i]![last],
      );
      if (!covers || ++laid > tries) break;
      best = Math.min(
        best,
        1 + least(reach.map((from, k) => (k < c || k > last ? from : below(k, r + side)))),
      );
    }
    known.set(key, best);
    return best;
  };
  const fewest = least(cells[0]!.map((_, c) => below(c, 0)));
  return laid > tries ? undefined : fewest;
}
