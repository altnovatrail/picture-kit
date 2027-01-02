// The question long-digits of enumerate: the digits of a number too long to write out, worked from
// the products that make it.

import { int, isObj, largestNumber, list, type Obj, oneOf, only, type Problems } from "../read.ts";
import { type Asking, added } from "./enumerate-scenes.ts";
import { solved, unsolved } from "./proof.ts";

/** A block of digits written several times one after another: write, 1 to 4 digits, times, 1 to 200. `{"write": "9", "times": 30}` is thirty nines. */
export type LongBlock = { write: string; times: number };

/**
 * A term of the number that `long-digits` reads: a product of one to three factors, each a whole
 * number from 1 to 10 000 or a list of one to four blocks (LongBlock) written one after another, the
 * first of which does not begin with a 0; or `{"write": "9", "up-to": 12}`, the block written once,
 * twice and so on up to so many times, 2 to 200, all of these added: 9 + 99 + 999 and on to twelve
 * nines. Its digits do not begin with a 0 either.
 */
export type LongTerm = (number | LongBlock[])[] | { write: string; "up-to": number };

/**
 * The givens of `long-digits`: terms, one to four terms (LongTerm), and signs, "+" or "-", one for
 * each term, the first "+", left out where all are added.
 */
export type LongDigitsGivens = { terms?: LongTerm[]; signs?: ("+" | "-")[] };

/**
 * `long-digits`: what the terms come to is a number too long to write out, and want is how many
 * digits it has, length; what they add up to, digit-sum; or count, how many times digit, 0 to 9,
 * stands in it, which may be 0; digit goes with count alone. An answer is a number. Thirty nines
 * times 46 have 28 nines, the digit-sum 270 and the length 32. It is worked exactly. It reads no
 * scene, refuses one small number alone and a term or a whole of more than 1000 digits, and has no
 * answer where the whole is below 1.
 */
export type LongDigitsQuestion =
  | { ask: "long-digits"; want: "count"; digit: number }
  | { ask: "long-digits"; want: "digit-sum" | "length" };

const lengthMost = 1000;
const timesMost = 200;

const written = (blocks: readonly LongBlock[]) =>
  BigInt(blocks.map((b) => b.write.repeat(b.times)).join(""));

function worth(term: LongTerm): bigint {
  if (Array.isArray(term))
    return term.reduce<bigint>((all, f) => all * (Array.isArray(f) ? written(f) : BigInt(f)), 1n);
  let sum = 0n;
  for (let times = 1; times <= term["up-to"]; times++) sum += written([{ ...term, times }]);
  return sum;
}

const totalOf = (g: LongDigitsGivens): bigint =>
  g.terms!.reduce((sum, t, i) => sum + (g.signs?.[i] === "-" ? -worth(t) : worth(t)), 0n);

/** checkWrite reads the digits of a block, of which the first of a number may not begin with a 0. */
function checkWrite(value: unknown, leads: boolean, path: string, problems: Problems): void {
  if (typeof value !== "string" || !/^\d{1,4}$/.test(value))
    problems.push(`${path}: must be a text of 1 to 4 digits, as "9"`);
  else if (leads && value.startsWith("0")) problems.push(`${path}: a number begins with no 0`);
}

function checkTerm(term: unknown, path: string, problems: Problems): void {
  if (isObj(term)) {
    only(term, ["write", "up-to"], path, problems, "a term written once, twice and so on");
    checkWrite(term.write, true, `${path}.write`, problems);
    int(term["up-to"], `${path}.up-to`, problems, 2, timesMost);
    return;
  }
  list(term, path, problems, 1, 3).forEach((factor, i) => {
    const at = `${path}[${i}]`;
    if (!Array.isArray(factor)) {
      int(factor, at, problems, 1, largestNumber);
      return;
    }
    list(factor, at, problems, 1, 4).forEach((block, j) => {
      const here = `${at}[${j}]`;
      if (!isObj(block)) {
        problems.push(`${here}: must be a block, as {"write": "9", "times": 30}`);
        return;
      }
      only(block, ["write", "times"], here, problems, "a block");
      checkWrite(block.write, j === 0, `${here}.write`, problems);
      int(block.times, `${here}.times`, problems, 1, timesMost);
    });
  });
}

function check(q: Obj, g: Obj, _scene: unknown, problems: Problems): void {
  const want = oneOf(q.want, ["count", "digit-sum", "length"], "question.want", problems);
  if (want === "count") int(q.digit, "question.digit", problems, 0, 9);
  else if (q.digit !== undefined) problems.push("question.digit: goes with want count alone");
  const before = problems.length;
  const terms = list(g.terms, "givens.terms", problems, 1, 4);
  terms.forEach((t, i) => {
    checkTerm(t, `givens.terms[${i}]`, problems);
  });
  if (g.signs !== undefined) {
    const signs = list(g.signs, "givens.signs", problems, terms.length, terms.length);
    signs.forEach((sign, i) => {
      if (sign !== "+" && sign !== "-") problems.push(`givens.signs[${i}]: must be "+" or "-"`);
    });
    if (signs[0] === "-") problems.push('givens.signs[0]: the first term is added, "+"');
  }
  if (problems.length > before) return;
  const read = terms as LongTerm[];
  const [first] = read;
  if (read.length === 1 && Array.isArray(first) && first.length === 1 && !Array.isArray(first[0]))
    problems.push("givens.terms: one number alone is no sum and no product");
  const tooLong = (value: bigint) => String(value).replace("-", "").length > lengthMost;
  read.forEach((t, i) => {
    if (tooLong(worth(t))) problems.push(`givens.terms[${i}]: has more than ${lengthMost} digits`);
  });
  if (problems.length === before && tooLong(totalOf(g as LongDigitsGivens)))
    problems.push(`givens.terms: the whole has more than ${lengthMost} digits`);
}

export const longDigits: Asking<LongDigitsQuestion, LongDigitsGivens> = {
  members: ["want", "digit"],
  takes: ["terms", "signs"],
  check,
  solve(q, g) {
    const total = totalOf(g);
    if (total < 1n) return unsolved("the value is below 1", []);
    const digits = [...String(total)].map(Number);
    if (q.want === "count")
      return solved({ number: digits.filter((d) => d === q.digit).length }, []);
    return solved({ number: q.want === "length" ? digits.length : added(digits) }, []);
  },
};
