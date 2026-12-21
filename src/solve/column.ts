import type { ColumnScene, Row } from "../kinds/column.ts";
import { int, type Problems } from "../read.ts";
import { noScene, type Proof, type Solver, solved, unsolved } from "./proof.ts";
import { askOf, noGivens, sceneless } from "./question.ts";

/**
 * The questions about a sum or a difference in columns whose digits are hidden. A digit cell
 * gives its digit; "_" and "*" are each any digit on their own; a letter is one digit wherever it
 * stands and different letters are different digits, though a letter may equal a digit shown;
 * "?" is the digit asked; a row of two cells or more never starts with 0. A filling gives every
 * hidden cell and letter a digit, and holds when the operands add up to the result, or the first
 * less the second is the result. Every filling is tried, at most a million, as a scene holds at
 * most six letters and hidden cells together.
 *
 * - `digit`: the digit of the one "?", the same in every filling that holds, a number.
 * - `letter`: the digit the letter `letter` stands for, a number.
 * - `number`: the whole number of one row, `row` "result" or an operand from 0, the top one, a
 *   number; the row holds a hidden cell or a letter.
 * - `hidden-sum`: what the digits of every "_" and "*" add up to, each cell once, a number.
 * - `fillings`: how many fillings hold, two different where any cell or letter differs, a
 *   number.
 *
 * Every answer but `fillings` is not proved when the fillings that hold give it two values, and
 * has no answer when none holds.
 */
export type ColumnQuestion =
  | { ask: "digit" | "hidden-sum" | "fillings" }
  | { ask: "letter"; letter: string }
  | { ask: "number"; row: "result" | number };

const members = {
  digit: [],
  letter: ["letter"],
  number: ["row"],
  "hidden-sum": [],
  fillings: [],
} as const;

/** The most letters and hidden cells together a scene holds. */
const mostUnknowns = 6;

const cellsOf = (row: Row): string[] => [...String(row)];
const isLetter = (c: string) => /^[A-Za-z]$/.test(c);
const isHidden = (c: string) => c === "_" || c === "*" || c === "?";

/** The rows of a scene, operands first and the result last. */
const rowsOf = (s: ColumnScene): Row[] => [...s.operands, s.result];

/**
 * An unknown is a letter, one for every cell it stands in, or a hidden cell on its own, with the
 * cells it fills by their row and place, and whether one of them starts a row of two cells or more.
 */
type Unknown = { name: string; cells: [number, number][]; lead: boolean };

function unknownsOf(s: ColumnScene): Unknown[] {
  const out: Unknown[] = [];
  rowsOf(s).forEach((row, r) => {
    const cells = cellsOf(row);
    cells.forEach((c, k) => {
      const lead = k === 0 && cells.length > 1;
      if (isLetter(c)) {
        const known = out.find((u) => u.name === c);
        if (known) {
          known.cells.push([r, k]);
          known.lead ||= lead;
        } else out.push({ name: c, cells: [[r, k]], lead });
      } else if (isHidden(c)) out.push({ name: c, cells: [[r, k]], lead });
    });
  });
  return out;
}

/** numbersOf is each row's number in a filling: digits by their row and place. */
const numbersOf = (digits: readonly number[][]): number[] =>
  digits.map((row) => row.reduce((all, d) => all * 10 + d, 0));

function holds(s: ColumnScene, values: readonly number[]): boolean {
  const ops = values.slice(0, -1);
  const result = values[values.length - 1]!;
  if (s.operator === "+") return ops.reduce((a, b) => a + b, 0) === result;
  return ops[0]! - ops[1]! === result;
}

/**
 * fillingsOf lists every filling that holds, each the digit of every unknown in order, with the
 * number of every row.
 */
function fillingsOf(s: ColumnScene): { digits: number[]; rows: number[] }[] {
  const unknowns = unknownsOf(s);
  const digits = rowsOf(s).map((row) => cellsOf(row).map((c) => (/[0-9]/.test(c) ? Number(c) : 0)));
  const out: { digits: number[]; rows: number[] }[] = [];
  const chosen: number[] = [];
  const fill = (i: number) => {
    if (i === unknowns.length) {
      const rows = numbersOf(digits);
      if (holds(s, rows)) out.push({ digits: [...chosen], rows });
      return;
    }
    const u = unknowns[i]!;
    const letter = isLetter(u.name);
    for (let d = u.lead ? 1 : 0; d <= 9; d++) {
      if (letter && unknowns.some((o, j) => j < i && isLetter(o.name) && chosen[j] === d)) continue;
      for (const [r, k] of u.cells) digits[r]![k] = d;
      chosen[i] = d;
      fill(i + 1);
    }
  };
  fill(0);
  return out;
}

function check(question: unknown, givens: unknown, scene: ColumnScene | undefined): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  noGivens(givens, problems);
  if (!read) return problems;
  const { q, ask } = read;
  if (!scene) {
    sceneless(ask, "a scene of a column", problems);
    return problems;
  }
  if (scene.operator === "×")
    problems.push("operator: the solver reads a sum or a difference, not a product");
  if (scene.partials !== undefined) problems.push("partials: the solver reads no partials");
  if (scene.carries !== undefined)
    problems.push("carries: the solver reads no carries; the carry is the step asked");
  const unknowns = unknownsOf(scene);
  if (unknowns.length > mostUnknowns)
    problems.push(
      `scene: holds ${unknowns.length} letters and hidden cells, more than ${mostUnknowns}`,
    );
  const asks = unknowns.filter((u) => u.name === "?").length;
  if (ask === "digit" && asks !== 1)
    problems.push(`question.ask: digit reads one "?", and the scene holds ${asks}`);
  if (ask !== "digit" && asks > 0)
    problems.push(`question.ask: ${ask} reads no "?"; draw the cells asked as "_" or letters`);
  if (ask === "letter") {
    if (typeof q.letter !== "string" || !isLetter(q.letter))
      problems.push('question.letter: must be a letter, as "A"');
    else if (!unknowns.some((u) => u.name === q.letter))
      problems.push(`question.letter: no row holds the letter ${String(q.letter)}`);
  }
  if (ask === "number") checkRow(q.row, scene, problems);
  if (ask === "hidden-sum") {
    if (!unknowns.some((u) => u.name === "_" || u.name === "*"))
      problems.push(
        'question.ask: hidden-sum adds the digits of "_" and "*", and the scene has none',
      );
    if (unknowns.some((u) => isLetter(u.name)))
      problems.push("question.ask: hidden-sum reads no letters");
  }
  if (ask === "fillings" && problems.length === 0 && fillingsOf(scene).length === 0)
    problems.push("scene: no filling makes it hold, so there is nothing to count");
  return problems;
}

function checkRow(row: unknown, s: ColumnScene, problems: Problems): void {
  if (row !== "result") {
    if (typeof row === "string") {
      problems.push('question.row: must be "result" or the index of an operand');
      return;
    }
    const before = problems.length;
    int(row, "question.row", problems, 0, s.operands.length - 1);
    if (problems.length > before) return;
  }
  const at = row === "result" ? s.result : s.operands[row as number]!;
  if (!cellsOf(at).some((c) => isLetter(c) || isHidden(c)))
    problems.push(
      "question.row: the row shows every digit; ask a row with a hidden cell or a letter",
    );
}

/** The facts of a column are its rows, each operand and the result. */
function facts(s: ColumnScene): string[] {
  return [...s.operands.map((_, i) => `operands[${i}]`), "result"];
}

function one(found: number[], reads: string[], what: string): Proof {
  const distinct = [...new Set(found)].sort((a, b) => a - b);
  if (distinct.length === 1) return solved({ number: distinct[0]! }, reads);
  if (distinct.length === 0) return unsolved("no filling makes the column hold", reads);
  return unsolved(
    `the fillings that hold make ${what} ${distinct.join(" or ")}`,
    reads,
    distinct.map((number) => ({ number })),
  );
}

function solve(scene: ColumnScene | undefined, question: ColumnQuestion): Proof {
  if (!scene) return noScene;
  const reads = facts(scene);
  const unknowns = unknownsOf(scene);
  const found = fillingsOf(scene);
  switch (question.ask) {
    case "digit": {
      const at = unknowns.findIndex((u) => u.name === "?");
      return one(
        found.map((f) => f.digits[at]!),
        reads,
        'the "?"',
      );
    }
    case "letter": {
      const at = unknowns.findIndex((u) => u.name === question.letter);
      return one(
        found.map((f) => f.digits[at]!),
        reads,
        `the letter ${question.letter}`,
      );
    }
    case "number": {
      const at = question.row === "result" ? scene.operands.length : question.row;
      return one(
        found.map((f) => f.rows[at]!),
        reads,
        "the row",
      );
    }
    case "hidden-sum":
      return one(
        found.map((f) => f.digits.reduce((all, d) => all + d, 0)),
        reads,
        "the hidden digits add up to",
      );
    default:
      return solved({ number: found.length }, reads);
  }
}

/** columnSolver answers the questions of ColumnQuestion about sums and differences in columns. */
export const columnSolver: Solver<ColumnScene, ColumnQuestion, unknown> = {
  name: "column",
  kinds: ["column"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
