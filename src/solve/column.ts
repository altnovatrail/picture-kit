import { type ColumnScene, type Row, workOf } from "../kinds/column.ts";
import { int, list, type Problems } from "../read.ts";
import { listOf } from "../words.ts";
import { noScene, type Proof, type Solver, solved, unsolved } from "./proof.ts";
import { askOf, noGivens, sceneless } from "./question.ts";

/**
 * The questions about a sum, a difference or a product in columns, or a division written out,
 * whose digits are hidden. A digit cell gives its digit; "_" and "*" are each any digit on their
 * own; a letter is one digit wherever it stands and different letters are different digits, though
 * a letter may equal a digit shown; "?" is the digit asked; a row of two cells or more never
 * starts with 0. A filling gives every hidden cell and letter a digit, and holds when the operands
 * add up to the result, the first less all the others is the result, or the two multiply to it, each
 * partial the first operand times one digit of the second. A division holds when the answer times
 * the divisor is the number shared, and its partials and rests are what the division by hand
 * writes. The column is filled from the ones, as it is worked by hand: a digit of the operands is
 * tried only where the columns before it hold, and the digits under the line follow from them; of
 * a division the answer and the divisor are tried so, and the rest follows. A scene with more than
 * two million digits to try is refused, and so is a division with partials whose answer some
 * filling gives a 0: some write a row for that step and some do not.
 *
 * - `digit`: the digit of the one "?", the same in every filling that holds, a number.
 * - `letter`: the digit the letter `letter` stands for, a number.
 * - `number`: the whole number of one row, `row` "result" or an operand from 0, the top one, a
 *   number; of a division 0 is the number shared and 1 the divisor; the row holds a hidden cell or
 *   a letter.
 * - `hidden-sum`: what the digits of every "_" and "*" add up to, each cell once, those of partials
 *   and rests too, a number; refused in a scene with a letter. With `of`, one to six different
 *   letters of the rows, it is what the digits of those letters add up to instead, each letter once
 *   however often it stands: of A and B in AB + BA = CDC it is 11, though neither is known alone.
 *   The scene may then hold "_" and "*" too, which are not added.
 * - `fillings`: how many fillings hold, two different where any cell or letter differs, a
 *   number.
 *
 * Every answer but `fillings` is not proved when the fillings that hold give it two values, and
 * has no answer when none holds.
 */
export type ColumnQuestion =
  | { ask: "digit" | "fillings" }
  | { ask: "hidden-sum"; of?: string[] }
  | { ask: "letter"; letter: string }
  | { ask: "number"; row: "result" | number };

const members = {
  digit: [],
  letter: ["letter"],
  number: ["row"],
  "hidden-sum": ["of"],
  fillings: [],
} as const;

/** The most digits tried in the search for the fillings that hold. */
const mostTried = 2_000_000;
const mostLetters = 10;
/** The most letters hidden-sum adds. */
const mostAdded = 6;
/** The most answers named when the fillings that hold give several. */
const namedMost = 10;

const cellsOf = (row: Row): string[] => [...String(row)];
const isLetter = (c: string) => /^[A-Za-z]$/.test(c);
const isHidden = (c: string) => c === "_" || c === "*" || c === "?";

/** The rows of a scene: the operands, the partials, the rests of a division, the result last. */
const rowsOf = (s: ColumnScene): Row[] => [
  ...s.operands,
  ...(s.partials ?? []),
  ...(s.rests ?? []),
  s.result,
];

/** partialsOf are the partials the columns of a product add; a division's follow from its answer. */
const partialsOf = (s: ColumnScene): Row[] => (s.operator === "×" ? (s.partials ?? []) : []);

/**
 * factorsOf are the two rows that multiply and the row they give: of a division, the answer, the
 * divisor and the number shared.
 */
function factorsOf(s: ColumnScene): { by: [number, number]; into: number } {
  const result = rowsOf(s).length - 1;
  return s.operator === "÷" ? { by: [result, 1], into: 0 } : { by: [0, 1], into: result };
}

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

const numberOf = (digits: readonly number[]) => digits.reduce((all, d) => all * 10 + d, 0);

/** A filling is the digit of every unknown, in order, and the number of every row. */
type Filling = { digits: readonly number[]; rows: readonly number[] };

/** Filler holds the digits given so far to the cells of a scene's rows. */
class Filler {
  readonly unknowns: Unknown[];
  /** Each row's cells from the ones: a digit shown, or the unknown there. */
  private readonly rows: (number | Unknown)[][];
  private readonly given = new Map<Unknown, number>();
  private readonly letters = new Set<number>();

  constructor(s: ColumnScene) {
    this.unknowns = unknownsOf(s);
    const at = new Map(this.unknowns.flatMap((u) => u.cells.map(([r, k]) => [`${r} ${k}`, u])));
    this.rows = rowsOf(s).map((row, r) =>
      cellsOf(row)
        .map((c, k) => at.get(`${r} ${k}`) ?? Number(c))
        .reverse(),
    );
  }

  /** open is the unknown at a place of a row that has no digit yet. */
  open(row: number, place: number): Unknown | undefined {
    const cell = this.rows[row]![place];
    return typeof cell === "object" && !this.given.has(cell) ? cell : undefined;
  }

  /** digit is the digit at a place of a row, 0 past its first cell. */
  digit(row: number, place: number): number {
    const cell = this.rows[row]![place] ?? 0;
    return typeof cell === "number" ? cell : this.given.get(cell)!;
  }

  /** give gives an unknown a digit, unless it starts a row with 0 or another letter holds it. */
  give(u: Unknown, d: number): boolean {
    if (u.lead && d === 0) return false;
    if (isLetter(u.name)) {
      if (this.letters.has(d)) return false;
      this.letters.add(d);
    }
    this.given.set(u, d);
    return true;
  }

  take(u: Unknown): void {
    if (isLetter(u.name)) this.letters.delete(this.given.get(u)!);
    this.given.delete(u);
  }

  /** meet holds a place of a row to a digit, and gives it to the unknown there: undefined when it cannot. */
  meet(row: number, place: number, d: number): Unknown[] | undefined {
    const u = this.open(row, place);
    if (u) return this.give(u, d) ? [u] : undefined;
    const length = this.rows[row]!.length;
    if (d === 0 && length > 1 && place === length - 1) return undefined;
    return this.digit(row, place) === d ? [] : undefined;
  }

  /** number is the number of a row whose every cell has a digit. */
  number(row: number): number {
    return numberOf(this.rows[row]!.map((_, k) => this.digit(row, k)).reverse());
  }

  filling(): Filling {
    return {
      digits: this.unknowns.map((u) => this.given.get(u)!),
      rows: this.rows.map((_, r) => this.number(r)),
    };
  }
}

/** Due is a digit that a column puts at a place of a row, and the carries it leaves. */
type Due = { row: number; place: number; digit: number };
type Worked = { due: Due[]; carries: number[] };

/** worked works a column, from the ones, by its operator: what stands under the line, and the carries. */
function worked(
  s: ColumnScene,
  digits: Filler,
  column: number,
  carries: readonly number[],
): Worked {
  const result = rowsOf(s).length - 1;
  const at = (row: number, place = column) => digits.digit(row, place);
  if (s.operator === "+") {
    const sum = s.operands.reduce<number>((all, _, r) => all + at(r), carries[0]!);
    return {
      due: [{ row: result, place: column, digit: sum % 10 }],
      carries: [Math.floor(sum / 10)],
    };
  }
  if (s.operator === "-") {
    const left =
      s.operands.reduce<number>((all, _, r) => (r === 0 ? all : all - at(r)), at(0)) - carries[0]!;
    // Tens are borrowed from the next column, one for each time the numbers taken away go below 0.
    const borrowed = Math.ceil(Math.max(0, -left) / 10);
    return {
      due: [{ row: result, place: column, digit: left + 10 * borrowed }],
      carries: [borrowed],
    };
  }
  const { by, into } = factorsOf(s);
  let sum = carries[0]!;
  for (let k = 0; k <= column; k++) sum += at(by[0], column - k) * at(by[1], k);
  const due = [{ row: into, place: column, digit: sum % 10 }];
  const next = [Math.floor(sum / 10)];
  partialsOf(s).forEach((_, i) => {
    const carry = carries[i + 1]!;
    if (i > column) {
      next.push(carry);
      return;
    }
    const part = at(0, column - i) * at(1, i) + carry;
    due.push({ row: s.operands.length + i, place: column - i, digit: part % 10 });
    next.push(Math.floor(part / 10));
  });
  return { due, carries: next };
}

/** workDue are the digits of a division's partials and rests, once its three numbers are filled. */
function workDue(s: ColumnScene, digits: Filler): Due[] {
  if (s.operator !== "÷" || !s.partials) return [];
  const { by, into } = factorsOf(s);
  const work = workOf(
    String(digits.number(into)),
    digits.number(by[1]),
    String(digits.number(by[0])),
  );
  return [...work.partials, ...work.rests].flatMap((number, i) => {
    const row = s.operands.length + i;
    const written = [...String(number)].reverse();
    const cells = cellsOf(rowsOf(s)[row]!).length;
    return Array.from({ length: Math.max(cells, written.length) }, (_, place) => ({
      row,
      place,
      digit: Number(written[place] ?? 0),
    }));
  });
}

/**
 * eachFilling gives every filling that holds to visit, until visit tells it to stop. It tells
 * whether it came to its end within the digits it may try.
 */
function eachFilling(s: ColumnScene, visit: (f: Filling) => boolean): boolean {
  const digits = new Filler(s);
  const lengths = rowsOf(s).map((row) => cellsOf(row).length);
  const { by } = factorsOf(s);
  const tries = s.operator === "÷" ? by : s.operands.map((_, r) => r);
  // A product has as many columns as its two numbers have digits together, and a row under the line
  // that is longer is read to its end, where it can only be 0.
  const shifted = lengths.map((n, r) => {
    const partial = r - s.operands.length;
    return partial >= 0 && partial < partialsOf(s).length ? n + partial : n;
  });
  const multiplied = s.operator === "×" || s.operator === "÷";
  const reach = Math.max(...shifted, multiplied ? lengths[by[0]]! + lengths[by[1]]! : 0);
  let tried = 0;
  let stopped = false;
  /** hold holds rows to the digits due there, and goes on when all of them can. */
  const hold = (due: readonly Due[], then: () => void) => {
    const met: Unknown[] = [];
    const holds = due.every(({ row, place, digit }) => {
      const given = digits.meet(row, place, digit);
      met.push(...(given ?? []));
      return given !== undefined;
    });
    if (holds) then();
    for (const u of met) digits.take(u);
  };
  /** close holds what a column gives to the rows under the line, and goes on to the next. */
  const close = (column: number, carries: readonly number[]) => {
    const { due, carries: next } = worked(s, digits, column, carries);
    hold(due, () => fill(column + 1, next));
  };
  const fill = (column: number, carries: readonly number[]) => {
    if (column > reach) {
      if (carries.every((c) => c === 0))
        hold(workDue(s, digits), () => {
          stopped = visit(digits.filling());
        });
      return;
    }
    const row = tries.find((r) => digits.open(r, column));
    if (row === undefined) {
      close(column, carries);
      return;
    }
    const u = digits.open(row, column)!;
    for (let d = 0; d <= 9 && !stopped; d++) {
      if (++tried > mostTried) return;
      if (!digits.give(u, d)) continue;
      fill(column, carries);
      digits.take(u);
    }
  };
  fill(0, [0, ...partialsOf(s).map(() => 0)]);
  return tried <= mostTried;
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
  if (scene.carries !== undefined)
    problems.push("carries: the solver reads no carries; the carry is the step asked");
  const unknowns = unknownsOf(scene);
  const letters = unknowns.filter((u) => isLetter(u.name)).length;
  if (letters > mostLetters)
    problems.push(`scene: ${letters} letters cannot be ${mostLetters} different digits`);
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
  if (ask === "hidden-sum" && q.of !== undefined) {
    const of = list(q.of, "question.of", problems, 1, mostAdded);
    of.forEach((letter, i) => {
      const path = `question.of[${i}]`;
      if (typeof letter !== "string" || !isLetter(letter))
        problems.push(`${path}: must be a letter, as "A"`);
      else if (!unknowns.some((u) => u.name === letter))
        problems.push(`${path}: no row holds the letter ${letter}`);
      else if (of.indexOf(letter) < i)
        problems.push(`${path}: ${letter} is named twice; each letter is added once`);
    });
  } else if (ask === "hidden-sum") {
    if (!unknowns.some((u) => u.name === "_" || u.name === "*"))
      problems.push(
        'question.ask: hidden-sum adds the digits of "_" and "*", and the scene has none',
      );
    if (unknowns.some((u) => isLetter(u.name)))
      problems.push("question.ask: hidden-sum reads no letters; name those to add in of");
  }
  if (problems.length > 0) return problems;
  let holds = false;
  let zero = false;
  const written = scene.operator === "÷" && scene.partials !== undefined;
  const ended = eachFilling(scene, (f) => {
    holds = true;
    zero ||= written && String(f.rows.at(-1)).includes("0");
    return false;
  });
  if (!ended)
    problems.push(
      `scene: its letters and hidden cells take more than ${mostTried} digits to try; show more of them`,
    );
  else if (zero)
    problems.push(
      "result: a filling gives the answer a 0, a step some write a row for and some do not; show more of the cells",
    );
  else if (ask === "fillings" && !holds)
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

/** The facts of a column are its rows: each operand, each partial, each rest and the result. */
function facts(s: ColumnScene): string[] {
  return [
    ...s.operands.map((_, i) => `operands[${i}]`),
    ...(s.partials ?? []).map((_, i) => `partials[${i}]`),
    ...(s.rests ?? []).map((_, i) => `rests[${i}]`),
    "result",
  ];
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
  const named = distinct.slice(0, namedMost);
  const more = distinct.length - named.length;
  return unsolved(
    `the fillings that hold make ${what} ${named.join(" or ")}${more > 0 ? `, or ${more} more` : ""}`,
    reads,
    named.map((number) => ({ number })),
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
      const at = question.row === "result" ? rowsOf(scene).length - 1 : question.row;
      return one(scene, "the row", (f) => f.rows[at]!);
    }
    case "hidden-sum": {
      const { of } = question;
      if (of) {
        const at = of.map((letter) => unknowns.findIndex((u) => u.name === letter));
        const what = of.length > 1 ? `the letters ${listOf(of)} add up to` : `the letter ${of[0]}`;
        return one(scene, what, (f) => at.reduce((all, i) => all + f.digits[i]!, 0));
      }
      return one(scene, "the hidden digits add up to", (f) =>
        f.digits.reduce((all, d) => all + d, 0),
      );
    }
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

/** columnSolver answers the questions of ColumnQuestion about sums, differences, products and divisions in columns. */
export const columnSolver: Solver<ColumnScene, ColumnQuestion, unknown> = {
  name: "column",
  kinds: ["column"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
