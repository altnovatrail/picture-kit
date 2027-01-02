// The places of a ring or of a board that neighbours and claims read: which stand side by side, and
// which members of a scene such a solver knows.

import type { Cell, GridScene } from "../kinds/grid.ts";
import type { RoundScene } from "../kinds/round.ts";
import type { Problems } from "../read.ts";

/** The most squares of a board whose places a solver tries in every way. */
export const mostSquares = 20;

/** Square is a square of a board by its row and its column, from 0 at the top left. */
export type Square = { row: number; column: number; cell: Exclude<Cell, null> };

/** squaresOf lists the squares of a board row by row, those left out of it passed by. */
export function squaresOf(cells: readonly (readonly Cell[])[]): Square[] {
  return cells.flatMap((line, row) =>
    line.flatMap((cell, column) => (cell === null ? [] : [{ row, column, cell }])),
  );
}

/** besideOnBoard lists, for each square, the squares that share a side with it. */
export function besideOnBoard(squares: readonly Omit<Square, "cell">[]): number[][] {
  return squares.map((a) =>
    squares.flatMap((b, j) =>
      Math.abs(a.row - b.row) + Math.abs(a.column - b.column) === 1 ? [j] : [],
    ),
  );
}

/** besideOnRing lists, for each of count places of a ring, the place before it and the one after. */
export function besideOnRing(count: number): number[][] {
  return Array.from({ length: count }, (_, i) => [(i + count - 1) % count, (i + 1) % count]);
}

/** known refuses every member of a ring or a board that a solver does not read, with its why. */
export function known(
  scene: RoundScene | GridScene,
  members: readonly string[],
  why: string,
  problems: Problems,
): void {
  for (const member of Object.keys(scene))
    if (member !== "kind" && !members.includes(member)) problems.push(`${member}: ${why}`);
}

/** squaresFew refuses a board of more squares than are tried in every way. */
export function squaresFew(squares: readonly unknown[], problems: Problems): void {
  if (squares.length > mostSquares)
    problems.push(`cells: a board of at most ${mostSquares} squares, not ${squares.length}`);
}
