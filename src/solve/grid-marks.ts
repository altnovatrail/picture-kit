// The questions by-marks and same-marks of the solver of grids: a table whose coloured cells mark its
// columns, each column by its rows.

import type { GridScene } from "../kinds/grid.ts";
import { list, type Obj, type Problems } from "../read.ts";
import { checkBare, heldIn } from "./grid-cells.ts";
import { type Proof, solved, unsolved } from "./proof.ts";

/**
 * `by-marks`: the column that is coloured in just the rows of `on`, one or more of the row labels, and
 * in no other; a text, the label of the column. With the rows A 0110101, B 1010011 and C 1101001, a
 * coloured cell for each 1, and on A and C it is 2.
 *
 * `same-marks`: the two columns coloured in the same rows; a text, their labels from the left, "3 and
 * 6".
 *
 * Both read a grid of 2 to 5 rows and 2 to 10 columns, each cell empty or filled with a colour, one
 * and the same wherever it is and not white, with a different label on the left of every row and on
 * top of every column; they take no givens. Refused: anything else in a cell or a cell left out,
 * walls, doors, a path and labels on the right or at the bottom, and for by-marks a label of on that
 * no row has or that is named twice. Not proved where two columns, or two pairs of them, fit, which
 * are then its candidates; no answer where none does.
 */
export type MarksQuestion = { ask: "by-marks"; on: string[] } | { ask: "same-marks" };

const rowsLeast = 2;
const rowsMost = 5;
const colsLeast = 2;

/** fillOf is the colour of a cell of a table of marks, or nothing. */
function fillOf(scene: GridScene, r: number, c: number): string | undefined {
  const cell = scene.cells[r]![c]!;
  return typeof cell === "object" && cell ? cell.fill : undefined;
}

/** checkMarks checks the table, and the rows that by-marks names. */
export function checkMarks(
  ask: MarksQuestion["ask"],
  q: Obj,
  scene: GridScene,
  problems: Problems,
): void {
  const [rows, cols] = [scene.cells.length, scene.cells[0]!.length];
  if (rows < rowsLeast || rows > rowsMost || cols < colsLeast)
    problems.push(`cells: ${ask} reads ${rowsLeast} to ${rowsMost} rows and 2 to 10 columns`);
  const fills = new Set<string>();
  heldIn(scene).forEach((row, r) => {
    row.forEach((held, c) => {
      if (held !== "empty")
        problems.push(
          `cells[${r}][${c}]: ${ask} reads cells that are empty or filled with a colour`,
        );
      const fill = fillOf(scene, r, c);
      if (fill !== undefined) fills.add(fill);
    });
  });
  if (fills.has("white"))
    problems.push("cells: a white cell looks empty; fill it or leave it empty");
  if (fills.size !== 1)
    problems.push(`cells: ${ask} reads marks of one colour, and the grid has ${fills.size}`);
  for (const side of ["rowLabels", "colLabels"] as const) {
    const own = scene[side];
    if (!own) problems.push(`${side}: ${ask} names the rows and the columns by their labels`);
    else if (new Set(own).size < own.length) problems.push(`${side}: two labels are the same`);
  }
  checkBare(ask, scene, ["walls", "doors", "path", "rightLabels", "bottomLabels"], problems);
  if (ask !== "by-marks") return;
  const on = list(q.on, "question.on", problems, 1, rows);
  on.forEach((label, i) => {
    if (!(scene.rowLabels ?? []).includes(label as string))
      problems.push(`question.on[${i}]: no row is labelled ${String(label)}`);
    else if (on.indexOf(label) !== i) problems.push(`question.on[${i}]: ${label} is named twice`);
  });
}

/** solveMarks compares the columns by the rows they are coloured in. */
export function solveMarks(scene: GridScene, question: MarksQuestion): Proof {
  const reads = ["cells", "rowLabels", "colLabels"];
  const labels = scene.colLabels!;
  const marks = labels.map((_, c) =>
    scene.cells.map((_, r) => (fillOf(scene, r, c) === undefined ? "0" : "1")).join(""),
  );
  const found =
    question.ask === "by-marks"
      ? labels.filter(
          (_, c) =>
            marks[c] ===
            scene.rowLabels!.map((l) => (question.on.includes(l) ? "1" : "0")).join(""),
        )
      : labels.flatMap((a, i) =>
          labels.flatMap((b, j) => (i < j && marks[i] === marks[j] ? [`${a} and ${b}`] : [])),
        );
  if (found.length === 1) return solved({ text: found[0]! }, reads);
  const by = question.ask === "by-marks" ? "in just these rows" : "in the same rows as another";
  if (found.length === 0) return unsolved(`no column is coloured ${by}`, reads);
  return unsolved(
    `more than one answer fits: ${found.join("; ")}`,
    reads,
    found.map((text) => ({ text })),
  );
}
