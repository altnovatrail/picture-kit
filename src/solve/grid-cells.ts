// Reading a grid whose cells hold whole numbers, a "?" or nothing, for the questions of numbers of the
// solver of grids.

import type { GridScene } from "../kinds/grid.ts";
import { largestNumber, type Problems, wholeOf } from "../read.ts";

/** What a cell holds: a whole number, a "?", nothing, or null where it is left out of the board. */
export type Held = number | "ask" | "empty" | null;

/** What a grid carries beside its cells. */
type Extra = Exclude<keyof GridScene, "kind" | "cells">;

/** heldIn reads each cell of a grid; undefined for a cell with a thing or a text that is no number. */
export function heldIn(scene: GridScene): (Held | undefined)[][] {
  return scene.cells.map((row) =>
    row.map((cell) => {
      if (cell === null) return null;
      if (cell === "") return "empty";
      const o = typeof cell === "string" ? { text: cell } : cell;
      if (o.ask === true) return "ask";
      if (o.thing !== undefined)
        return typeof o.thing === "object" && "ask" in o.thing ? "ask" : undefined;
      return o.text === undefined ? "empty" : wholeOf(o.text);
    }),
  );
}

/** checkNumbers refuses a cell with a thing or a text that is no number, and one left out unless holes. */
export function checkNumbers(
  ask: string,
  scene: GridScene,
  problems: Problems,
  holes = false,
): void {
  heldIn(scene).forEach((row, r) => {
    row.forEach((held, c) => {
      if (held === undefined)
        problems.push(
          `cells[${r}][${c}]: ${ask} reads whole numbers from 0 to ${largestNumber}, "?" and empty cells`,
        );
      if (held === null && !holes)
        problems.push(`cells[${r}][${c}]: is left out of the board; ${ask} reads every cell`);
    });
  });
}

/** checkAsks refuses a grid whose count of "?" is not from least to most. */
export function checkAsks(
  ask: string,
  scene: GridScene,
  [least, most]: readonly [number, number],
  problems: Problems,
): void {
  const count = heldIn(scene)
    .flat()
    .filter((held) => held === "ask").length;
  if (count >= least && count <= most) return;
  const wanted = most === 0 ? "no" : least === most ? String(least) : `${least} to ${most}`;
  problems.push(`cells: ${ask} reads a grid with ${wanted} "?", and it has ${count}`);
}

/** checkBare refuses what a question does not read beside the cells. */
export function checkBare(
  ask: string,
  scene: GridScene,
  extras: readonly Extra[],
  problems: Problems,
): void {
  for (const extra of extras)
    if (scene[extra] !== undefined)
      problems.push(`${extra}: ${ask} does not read it; leave it out`);
}

/** numbersRead names every cell that holds something or is left out of the board. */
export function numbersRead(scene: GridScene): string[] {
  return heldIn(scene).flatMap((row, r) =>
    row.flatMap((held, c) => (held === "empty" ? [] : [`cells[${r}][${c}]`])),
  );
}
