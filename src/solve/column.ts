import type { ColumnScene, Row } from "../kinds/column.ts";
import { int, type Problems } from "../read.ts";
import { noScene, type Proof, type Solver, solved, unsolved } from "./proof.ts";
import { askOf, noGivens, sceneless } from "./question.ts";

/**
 * The questions about a sum, a difference or a product in columns whose digits are hidden. A digit cell
 * gives its digit; "_" and "*" are each any digit on their own; a letter is one digit wherever it
 * stands and different letters are different digits, though a letter may equal a digit shown;
 * "?" is the digit asked; a row of two cells or more never starts with 0. A filling gives every
 * hidden cell and letter a digit, and holds when the operands add up to the result, the first less
 * the second is the result, or the two multiply to it. Every filling of the operands is tried, at
 * most a million, as they hold at most six letters and hidden cells together; the operands then
 * give the result, whose own hidden cells and letters are read off it. A product that shows its
 * partials is refused.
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

/** The most letters and hidden cells together the operands of a scene hold. */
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

/** triedOf are the unknowns whose digits are tried: those of the operands. The result's own follow. */
const triedOf = (s: ColumnScene, unknowns: readonly Unknown[]) =>
  unknowns.filter((u) => u.cells.some(([r]) => r < s.operands.length));

const numberOf = (digits: readonly number[]) => digits.reduce((all, d) => all * 10 + d, 0);

/** resultOf is what the operands give under the line. */
function resultOf(s: ColumnScene, ops: readonly number[]): number {
  if (s.operator === "+") return ops.reduce((a, b) => a + b, 0);
  return s.operator === "×" ? ops[0]! * ops[1]! : ops[0]! - ops[1]!;
}

/** A filling is the digit of every unknown, in order, and the number of every row. */
type Filling = { digits: readonly number[]; rows: readonly number[] };

/** eachFilling gives every filling that holds to visit, until visit tells it to stop. */
function eachFilling(s: ColumnScene, visit: (f: Filling) => boolean): void {
  const unknowns = unknownsOf(s);
  const tried = triedOf(s, unknowns);
  const under = unknowns.filter((u) => !tried.includes(u));
  const operands = s.operands.map((row) =>
    cellsOf(row).map((c) => (/[0-9]/.test(c) ? Number(c) : 0)),
  );
  /** Each cell of the result is a digit shown, or the unknown it holds. */
  const cells = cellsOf(s.result).map((c, k) =>
    /[0-9]/.test(c)
      ? Number(c)
      : unknowns.find((u) => u.cells.some(([r, j]) => r === operands.length && j === k))!,
  );
  const chosen = new Map<Unknown, number>();
  const letters = new Set<number>();
  /** put gives an unknown a digit, unless another letter holds it. */
  const put = (u: Unknown, d: number): boolean => {
    if (isLetter(u.name)) {
      if (letters.has(d)) return false;
      letters.add(d);
    }
    chosen.set(u, d);
    return true;
  };
  const drop = (u: Unknown) => {
    if (isLetter(u.name) && chosen.has(u)) letters.delete(chosen.get(u)!);
    chosen.delete(u);
  };
  /** read gives the unknowns of the result alone their digits from it, if its cells allow it. */
  const read = (result: number): boolean => {
    const shown = String(result);
    if (result < 0 || shown.length !== cells.length) return false;
    return cells.every((cell, k) => {
      const d = Number(shown[k]);
      if (typeof cell === "number") return cell === d;
      const has = chosen.get(cell);
      return has === undefined ? put(cell, d) : has === d;
    });
  };
  let stopped = false;
  const fill = (i: number) => {
    if (i === tried.length) {
      const rows = operands.map(numberOf);
      rows.push(resultOf(s, rows));
      if (read(rows[operands.length]!))
        stopped = visit({ digits: unknowns.map((u) => chosen.get(u)!), rows });
      under.forEach(drop);
      return;
    }
    const u = tried[i]!;
    for (let d = u.lead ? 1 : 0; d <= 9 && !stopped; d++) {
      if (!put(u, d)) continue;
      for (const [r, k] of u.cells) if (r < operands.length) operands[r]![k] = d;
      fill(i + 1);
      drop(u);
    }
  };
  fill(0);
}

/** some tells whether any filling holds. */
function some(s: ColumnScene): boolean {
  let found = false;
  eachFilling(s, () => {
    found = true;
    return true;
  });
  return found;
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
  if (scene.partials !== undefined) problems.push("partials: the solver reads no partials");
  if (scene.carries !== undefined)
    problems.push("carries: the solver reads no carries; the carry is the step asked");
  const unknowns = unknownsOf(scene);
  const tried = triedOf(scene, unknowns).length;
  if (tried > mostUnknowns)
    problems.push(`operands: hold ${tried} letters and hidden cells, more than ${mostUnknowns}`);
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
  if (ask === "fillings" && problems.length === 0 && !some(scene))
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

/** one is the proof that every filling answers alike, or names each answer they give. */
function one(s: ColumnScene, what: string, answerOf: (f: Filling) => number): Proof {
  const reads = facts(s);
  const found = new Set<number>();
  eachFilling(s, (f) => {
    found.add(answerOf(f));
    return false;
  });
  const distinct = [...found].sort((a, b) => a - b);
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
  const unknowns = unknownsOf(scene);
  switch (question.ask) {
    case "digit": {
      const at = unknowns.findIndex((u) => u.name === "?");
      return one(scene, 'the "?"', (f) => f.digits[at]!);
    }
    case "letter": {
      const at = unknowns.findIndex((u) => u.name === question.letter);
      return one(scene, `the letter ${question.letter}`, (f) => f.digits[at]!);
    }
    case "number": {
      const at = question.row === "result" ? scene.operands.length : question.row;
      return one(scene, "the row", (f) => f.rows[at]!);
    }
    case "hidden-sum":
      return one(scene, "the hidden digits add up to", (f) =>
        f.digits.reduce((all, d) => all + d, 0),
      );
    default: {
      let number = 0;
      eachFilling(scene, () => {
        number++;
        return false;
      });
      return solved({ number }, facts(scene));
    }
  }
}

/** columnSolver answers the questions of ColumnQuestion about sums, differences and products in columns. */
export const columnSolver: Solver<ColumnScene, ColumnQuestion, unknown> = {
  name: "column",
  kinds: ["column"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
