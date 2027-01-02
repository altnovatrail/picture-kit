// A row of numbers that a told rule makes, each from the one before or from the two before, for the
// question by-rule of the solver of patterns: no scene, the first numbers and the rule alone.

import { opOf, run } from "../kinds/machine.ts";
import { int, isObj, largestNumber, list, type Obj, oneOf, only, type Problems } from "../read.ts";
import { type Proof, solved, unsolved } from "./proof.ts";
import { checkNumberTest, passes, type SortTest } from "./sorting.ts";

/** When a case of a rule is taken: a test of the last number of the row so far, as SortTest has it. */
export type RowTest = Exclude<SortTest, { color: unknown } | { shape: unknown }>;

/** A case of a rule: what is done, one operation after another, and when, `if`, which the last case has not. */
export type RowCase = { if?: RowTest; do: string[] };

/** The givens of `by-rule` of PatternQuestion, which says what each is. */
export type ByRuleGivens = {
  start?: number[];
  rule?: RowCase[];
  place?: number;
  of?: number;
  upto?: number;
};

/**
 * `by-rule`: a row of whole numbers from 0 to 10 000 that a told rule makes until it runs round, a
 * number. It reads no scene, and refuses one. `want` is
 *
 * - "number", the number at givens.place, 1 to 10 000, counted from the start, past the numbers of
 *   givens.start;
 * - "count", how many of the first givens.upto numbers, 1 to 10 000, are givens.of, 0 to 10 000;
 * - "sum", the sum of the first givens.upto numbers, which has no answer above 1 000 000;
 * - "round", how many numbers come again and again;
 * - "before", how many stand before the first of these, and never come again.
 *
 * Givens: `start`, the first number of the row or the first two, each 0 to 10 000; `rule`, one to
 * three cases tried in their order, `{"if": test, "do": [operations]}`, the last with no `if` and
 * every other with one. A test reads the last number so far and is one of `{"parity": "even"}`,
 * `{"more-than": 20}`, `{"less-than": 20}`, `{"ends-in": 5}`, `{"has-digit": 5}` and `{"leaves":
 * {"by": 3, "left": 1}}`.
 * `do` is one to three operations, each of what the one before gave, written as a box of a number
 * machine writes them — "+5", "-13", "×2", "÷2", "halve", "double", "reverse", "digit sum",
 * "square" —, or "digit squares", the squares of the digits added up, or "last digit". With two
 * numbers in start the first operation of every case is "sum" or "product" of the two numbers
 * before, and with one it never is.
 *
 * {"start": [11], "rule": [{"if": {"parity": "even"}, "do": ["÷2"]}, {"do": ["+7"]}]} makes 11, 18,
 * 9, 16, 8, 4, 2, 1, 8 …: place 100 holds 1, the round is 4 long and 4 stand before it. {"start":
 * [2, 7], "rule": [{"do": ["product", "last digit"]}]} makes 2, 7, 4, 8, 2, 6, 2, 2, 4, 8 …: place
 * 40 holds 8, the round is 6, and 2 stand before it. With one number in start the round begins where
 * a number comes again, with two where a pair of neighbours does.
 *
 * It has no answer, whatever is asked, where nothing comes again in the first 1000 steps, where a
 * number of the row would be no whole one, below 0 or above 10 000, and where a number on the way
 * to it, but for the product of the two before, is above 999 999.
 */
export type ByRuleQuestion = {
  ask: "by-rule";
  want: "number" | "count" | "sum" | "round" | "before";
};

const wants = ["number", "count", "sum", "round", "before"] as const;
/** The givens that each want takes beside start and rule. */
const takes: Record<ByRuleQuestion["want"], readonly (keyof ByRuleGivens)[]> = {
  number: ["place"],
  count: ["of", "upto"],
  sum: ["upto"],
  round: [],
  before: [],
};
/** Every given of by-rule. */
export const byRuleTakes: readonly string[] = ["start", "rule", "place", "of", "upto"];

const pairs: readonly string[] = ["sum", "product"];
const casesMost = 3;
const opsMost = 3;
const placeMost = 10_000;
const stepsMost = 1000;
const sumMost = 1_000_000;

const digitsOf = (n: number) => [...String(n)].map(Number);

/** done does one operation to a number; undefined where no whole number from 0 to 999 999 comes out. */
function done(written: string, v: number): number | undefined {
  if (written === "last digit") return v % 10;
  if (written === "digit squares") return digitsOf(v).reduce((sum, d) => sum + d * d, 0);
  return run(opOf(written)!, v);
}

function checkOps(value: unknown, path: string, pair: boolean, problems: Problems): void {
  list(value, path, problems, 1, opsMost).forEach((op, i) => {
    const at = `${path}[${i}]`;
    if (pair && i === 0) {
      if (!pairs.includes(op as string))
        problems.push(
          `${at}: with two numbers in start must be "sum" or "product" of the two before`,
        );
      return;
    }
    if (pairs.includes(op as string)) {
      problems.push(
        `${at}: "${op}" is of the two numbers before; it is the first operation, and givens.start holds two`,
      );
      return;
    }
    const known = op === "last digit" || op === "digit squares";
    if (!known && (typeof op !== "string" || opOf(op) === undefined))
      problems.push(
        `${at}: must be an operation, as "+5", "-13", "×2", "÷2", "digit sum", "square", "digit squares" or "last digit"`,
      );
  });
}

/** checkByRule checks the member and the givens of by-rule, and refuses a scene. */
export function checkByRule(q: Obj, g: Obj, drawn: boolean, problems: Problems): void {
  if (drawn) problems.push("scene: by-rule reads no scene; the statement tells the rule");
  const before = problems.length;
  const want = oneOf(q.want, wants, "question.want", problems);
  if (problems.length === before)
    only(g, ["start", "rule", ...takes[want]], "givens", problems, `the givens of by-rule ${want}`);
  const start = list(g.start, "givens.start", problems, 1, 2);
  start.forEach((v, i) => {
    int(v, `givens.start[${i}]`, problems, 0, largestNumber);
  });
  const cases = list(g.rule, "givens.rule", problems, 1, casesMost);
  cases.forEach((c, i) => {
    const path = `givens.rule[${i}]`;
    if (!isObj(c)) {
      problems.push(`${path}: must be a case, as {"if": {"parity": "even"}, "do": ["÷2"]}`);
      return;
    }
    only(c, ["if", "do"], path, problems, "a case of a rule");
    const last = i === cases.length - 1;
    if (last && c.if !== undefined)
      problems.push(`${path}.if: the last case is for every other number, and has no if`);
    else if (!last) checkNumberTest(c.if, `${path}.if`, problems);
    checkOps(c.do, `${path}.do`, start.length === 2, problems);
  });
  for (const m of takes[want])
    int(g[m], `givens.${m}`, problems, m === "of" ? 0 : 1, m === "of" ? largestNumber : placeMost);
  if (want === "number" && problems.length === before && (g.place as number) <= start.length)
    problems.push(`givens.place: givens.start tells the number at place ${g.place}`);
}

/** Round is a row followed until it runs round: its numbers, and where the round begins. */
type Round = { row: number[]; before: number };

/** roundOf follows a row until a number, or a pair of two starts, comes again; or says why it cannot. */
function roundOf(start: readonly number[], rule: readonly RowCase[]): Round | string {
  const row = [...start];
  const pair = start.length === 2;
  const seen = new Map<number, number>();
  const width = largestNumber + 1;
  for (let step = 0; step <= stepsMost; step++) {
    const last = row.at(-1)!;
    const state = pair ? row.at(-2)! * width + last : last;
    const at = seen.get(state);
    // A row that has come to a state again holds the round once, and its first numbers a second time.
    if (at !== undefined) return { row: row.slice(0, row.length - start.length), before: at };
    seen.set(state, step);
    const { do: ops } = rule.find((c) => c.if === undefined || passes(c.if, last))!;
    let v: number | undefined = last;
    for (const [i, op] of ops.entries()) {
      if (v === undefined) break;
      if (pair && i === 0) v = op === "sum" ? row.at(-2)! + last : row.at(-2)! * last;
      else v = done(op, v);
    }
    if (v === undefined || v > largestNumber)
      return `place ${row.length + 1} of the row would hold no whole number from 0 to ${largestNumber}`;
    row.push(v);
  }
  return `no ${pair ? "pair of neighbours" : "number"} comes again within ${stepsMost} steps`;
}

/** solveByRule follows the row until it runs round, and answers from the round. */
export function solveByRule({ want }: ByRuleQuestion, g: ByRuleGivens): Proof {
  const found = roundOf(g.start!, g.rule!);
  if (typeof found === "string") return unsolved(found, []);
  const { row, before } = found;
  const round = row.length - before;
  if (want === "round") return solved({ number: round }, []);
  if (want === "before") return solved({ number: before }, []);
  const at = (place: number) =>
    row[place <= row.length ? place - 1 : before + ((place - 1 - before) % round)]!;
  if (want === "number") return solved({ number: at(g.place!) }, []);
  const first = Array.from({ length: g.upto! }, (_, i) => at(i + 1));
  if (want === "count") return solved({ number: first.filter((v) => v === g.of).length }, []);
  const sum = first.reduce((all, v) => all + v, 0);
  if (sum > sumMost) return unsolved(`the sum is above ${sumMost}`, []);
  return solved({ number: sum }, []);
}
