import { finalOf, labelsOf, numbered, type StripsScene } from "../kinds/strips.ts";
import { cellsIn, piecesAfter, type Strip } from "../kinds/strips-parts.ts";
import { int, type Problems } from "../read.ts";
import { noScene, type Proof, type Solver, solved, unsolved, type Value } from "./proof.ts";
import { askOf, noGivens, sceneless } from "./question.ts";

/**
 * The questions of a strip of cells folded into a stack. A place of the
 * folded strip is named by its `column`, from 0 at the left, and may be left
 * out when the folded strip is one cell long; a cell is named by its label,
 * a number on a numbered strip, else its text. A cell's place in a stack
 * counts from 1 at the top. A cell's answer is its label: a number on a
 * numbered strip, else a text.
 *
 * - `top`: the cell on top of the stack at `column`; asked only of a picture
 *   that hides the cells on top with question marks.
 * - `bottom`: the cell at the bottom of that stack.
 * - `at`: the cell at `place` from the top of that stack.
 * - `place-of`: the place of `cell` from the top of its stack, a number.
 * - `under`: the cell right under `cell` in its stack; it has no answer when
 *   `cell` lies at the bottom.
 * - `order`: the cells of that stack from the top down, a text, as
 *   "7, 2, 3, 6".
 * - `pieces`: how many pieces the strip comes apart into, cut as drawn, a
 *   number.
 * - `holes`: how many holes the strip has once unfolded, a number.
 * - `holed`: the cells with a hole, from left to right along the flat strip,
 *   a text, as "1, 6".
 *
 * The folds are done one by one, as the kind does them; there is no search.
 */
export type StripsQuestion =
  | { ask: "top" | "bottom" | "order"; column?: number }
  | { ask: "at"; place: number; column?: number }
  | { ask: "place-of" | "under"; cell: string | number }
  | { ask: "pieces" | "holes" | "holed" };

const members = {
  top: ["column"],
  bottom: ["column"],
  at: ["place", "column"],
  "place-of": ["cell"],
  under: ["cell"],
  order: ["column"],
  pieces: [],
  holes: [],
  holed: [],
} as const;

/** answerOf is a cell's label as an answer: a number on a numbered strip, else a text. */
function answerOf(scene: StripsScene, cell: number): Value {
  const label = labelsOf(scene)[cell]!;
  return numbered(scene) ? { number: Number(label) } : { text: label };
}

function textOf(scene: StripsScene, cells: readonly number[]): Value {
  const labels = labelsOf(scene);
  return { text: cells.map((c) => labels[c]!).join(", ") };
}

/** cellOf is the place in the flat strip of the cell a question names, or a problem. */
function cellOf(scene: StripsScene, ref: unknown, problems: Problems): number | undefined {
  const labels = labelsOf(scene);
  const label = typeof ref === "number" && numbered(scene) ? String(ref) : ref;
  const at = typeof label === "string" ? labels.indexOf(label) : -1;
  if (at >= 0) return at;
  problems.push(
    numbered(scene)
      ? `question.cell: must be one of the numbers 1 to ${labels.length} on the strip`
      : `question.cell: must be one of the labels on the strip: ${labels.join(", ")}`,
  );
  return undefined;
}

/** columnOf is the stack a question asks about, or a problem. */
function columnOf(strip: Strip, ref: unknown, problems: Problems): number | undefined {
  if (ref === undefined) {
    if (strip.length === 1) return 0;
    problems.push(
      `question.column: the folded strip is ${strip.length} cells long; name a place, from 0 at the left`,
    );
    return undefined;
  }
  const before = problems.length;
  const c = int(ref, "question.column", problems, 0, strip.length - 1);
  return problems.length === before ? c : undefined;
}

/** stackWith is the column a cell lies in and its place there, from 0 at the top. */
function stackWith(strip: Strip, cell: number): { column: number; place: number } {
  const column = strip.findIndex((s) => s.includes(cell));
  return { column, place: strip[column]!.indexOf(cell) };
}

function readsOf(scene: StripsScene, also: "holes" | "cuts" | undefined): string[] {
  return ["cells", ...scene.folds.map((_, i) => `folds[${i}]`), ...(also ? [also] : [])];
}

function check(question: unknown, givens: unknown, scene: StripsScene | undefined): string[] {
  const problems: Problems = [];
  noGivens(givens, problems);
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  if (!scene) {
    sceneless(ask, "a folded strip", problems);
    return problems;
  }
  const strip = finalOf(scene);
  if (ask === "place-of" || ask === "under") {
    cellOf(scene, q.cell, problems);
    return problems;
  }
  if (ask === "pieces" && !scene.cuts)
    problems.push("question.ask: pieces reads the cuts of the folded strip, and it has none");
  if ((ask === "holes" || ask === "holed") && !scene.holes)
    problems.push(`question.ask: ${ask} reads the holes in the folded strip, and it has none`);
  if (ask === "pieces" || ask === "holes" || ask === "holed") return problems;
  const c = columnOf(strip, q.column, problems);
  if (c === undefined) return problems;
  const depth = strip[c]!.length;
  if (ask === "at") {
    const before = problems.length;
    const place = int(q.place, "question.place", problems, 1, depth);
    if (problems.length > before) return problems;
    if (place === 1 && !scene.ask)
      problems.push(
        "question.place: the picture shows the cell on top; set ask to hide it, or ask another place",
      );
  }
  if (ask === "top" && !scene.ask)
    problems.push("question.ask: the picture shows the cell on top; set ask to hide it");
  return problems;
}

function solve(scene: StripsScene | undefined, question: StripsQuestion): Proof {
  if (!scene) return noScene;
  const strip = finalOf(scene);
  const reads = readsOf(scene, undefined);
  switch (question.ask) {
    case "pieces":
      return solved({ number: piecesAfter(strip, scene.cuts ?? []) }, readsOf(scene, "cuts"));
    case "holes":
      return solved({ number: cellsIn(strip, scene.holes ?? []).length }, readsOf(scene, "holes"));
    case "holed":
      return solved(textOf(scene, cellsIn(strip, scene.holes ?? [])), readsOf(scene, "holes"));
    case "place-of":
    case "under": {
      const cell = cellOf(scene, question.cell, [])!;
      const { column, place } = stackWith(strip, cell);
      if (question.ask === "place-of") return solved({ number: place + 1 }, reads);
      const below = strip[column]![place + 1];
      if (below === undefined)
        return unsolved(`${labelsOf(scene)[cell]} lies at the bottom of its stack`, reads);
      return solved(answerOf(scene, below), reads);
    }
    default: {
      const stack = strip[columnOf(strip, question.column, [])!]!;
      if (question.ask === "order") return solved(textOf(scene, stack), reads);
      const place =
        question.ask === "at" ? question.place - 1 : question.ask === "top" ? 0 : stack.length - 1;
      return solved(answerOf(scene, stack[place]!), reads);
    }
  }
}

/** The facts of a folded strip: its cells, each fold, and its holes and cuts. */
function facts(scene: StripsScene): string[] {
  return [
    "cells",
    ...scene.folds.map((_, i) => `folds[${i}]`),
    ...(scene.holes ? ["holes"] : []),
    ...(scene.cuts ? ["cuts"] : []),
  ];
}

/** stripsSolver answers the questions of StripsQuestion about a strip folded into a stack. */
export const stripsSolver: Solver<StripsScene, StripsQuestion, Record<string, never>> = {
  name: "strips",
  kinds: ["strips"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
