// The clues of a number told by its digits put together, by what goes into it, by squares, by what
// each gets of it and by tries at a code: each form with how it is read from JSON, whether a number
// keeps it, and how it is judged digit by digit where its digits alone tell.

import { int, isObj, largestNumber, type Obj, oneOf, only, type Problems } from "../read.ts";
import type { NumberClue } from "./clues.ts";
import { both, type Judge, leftBy, noNeighbours, ordered, productIs } from "./digits.ts";

const keys = [
  "digit-product",
  "times-digit-sum",
  "struck",
  "tried",
  "neighbours",
  "prime",
  "divisors",
  "shares-with",
  "square",
  "shares",
] as const;
type FormKey = (typeof keys)[number];
type ClueOf<K extends FormKey> = Extract<NumberClue, Record<K, unknown>>;
/** FormClue is a clue of this file, told by the one member that names its form. */
export type FormClue = { [K in FormKey]: ClueOf<K> }[FormKey];

/** The members that name a clue of this file. */
export const formKeys: readonly string[] = keys;

/**
 * Form is one form of clue: check records what is wrong with it, keeps tells whether a number keeps
 * it, and judge, left out for a clue that reads the whole number, judges numbers of a length by
 * their digits.
 */
type Form<C> = {
  check(value: Obj, path: string, problems: Problems): void;
  keeps(clue: C, n: number): boolean;
  judge?(clue: C, length: number): Judge;
};

const productMost = 9 ** 6;
const timesMost = 1000;
const lessMost = 9999;
const struckTimesMost = 100;
const divisorsMost = 100;
const sharersMost = 100;
const tryLeast = 3;
const tryMost = 4;

const digitsOf = (n: number) => [...String(n)].map(Number);
const sumOf = (n: number) => digitsOf(n).reduce((sum, d) => sum + d, 0);

/** restOf is the number without its first or its last digit; undefined where no number is left. */
function restOf(n: number, place: "first" | "last"): number | undefined {
  const digits = String(n);
  const rest = place === "first" ? digits.slice(1) : digits.slice(0, -1);
  return rest === "" || rest.startsWith("0") ? undefined : Number(rest);
}

function isPrime(n: number): boolean {
  if (n < 2) return false;
  for (let d = 2; d * d <= n; d++) if (n % d === 0) return false;
  return true;
}

/** divisorsOf counts the numbers that go into a number, two at a time: d and what it goes in times. */
function divisorsOf(n: number): number {
  let found = 0;
  for (let d = 1; d * d <= n; d++) if (n % d === 0) found += d * d === n ? 1 : 2;
  return found;
}

const isSquare = (n: number) => n >= 1 && Math.round(Math.sqrt(n)) ** 2 === n;

/** largestShared is the largest number that goes into both. */
const largestShared = (a: number, b: number): number => (b === 0 ? a : largestShared(b, a % b));

/** part reads the member a clue's name leads to, an object of the members named. */
function part(
  value: Obj,
  key: FormKey,
  members: readonly string[],
  as: string,
  path: string,
  problems: Problems,
): Obj | undefined {
  const inner = value[key];
  if (!isObj(inner)) {
    problems.push(`${path}.${key}: must be ${as}`);
    return undefined;
  }
  only(inner, members, `${path}.${key}`, problems, `a clue ${key}`);
  return inner;
}

/** justOne finds the one member told of those a clue takes one of, or records that there is not one. */
function justOne<T extends string>(
  value: Obj,
  of: readonly T[],
  path: string,
  problems: Problems,
): T | undefined {
  const told = of.filter((m) => value[m] !== undefined);
  if (told.length === 1) return told[0];
  problems.push(`${path}: holds just one of ${of.slice(0, -1).join(", ")} and ${of.at(-1)}`);
  return undefined;
}

const isTrue = (value: unknown, path: string, problems: Problems) => {
  if (value !== true) problems.push(`${path}: must be true`);
};

/** checkTry reads a try at a code: its digits, and how many of them are right. */
function checkTry(value: Obj, path: string, problems: Problems): void {
  const as = 'a try, as {"number": "986", "placed": 0, "moved": 2}';
  const tried = part(value, "tried", ["number", "placed", "moved"], as, path, problems);
  if (!tried) return;
  const at = `${path}.tried`;
  const { number } = tried;
  const before = problems.length;
  if (
    typeof number !== "string" ||
    !/^[1-9]\d*$/.test(number) ||
    number.length < tryLeast ||
    number.length > tryMost ||
    new Set(number).size < number.length
  )
    problems.push(
      `${at}.number: must be a text of three or four digits, no two alike and no 0 first, as "986"`,
    );
  const placed = int(tried.placed, `${at}.placed`, problems, 0, tryMost - 1);
  const moved = int(tried.moved, `${at}.moved`, problems, 0, tryMost);
  if (problems.length > before) return;
  const places = String(number).length;
  if (placed >= places) problems.push(`${at}.placed: must be less than its ${places} digits`);
  else if (placed + moved > places)
    problems.push(`${at}: placed and moved are more than its ${places} digits`);
  else if (placed === places - 1 && moved === 1)
    problems.push(`${at}.moved: with all the other digits placed, the last has no other place`);
}

/** checkSharesWith reads what a number shares with another, which must be able to hold for that other. */
function checkSharesWith(value: Obj, path: string, problems: Problems): void {
  const as = 'what it shares with a number, as {"number": 18, "largest": 6}';
  const w = part(value, "shares-with", ["number", "largest", "first"], as, path, problems);
  if (!w) return;
  const at = `${path}.shares-with`;
  if (w.largest === undefined && w.first === undefined) {
    problems.push(`${at}: holds largest, first or both`);
    return;
  }
  const before = problems.length;
  const number = int(w.number, `${at}.number`, problems, 2, largestNumber);
  const { largest, first } = w;
  if (largest !== undefined) int(largest, `${at}.largest`, problems, 1, largestNumber);
  if (first !== undefined) int(first, `${at}.first`, problems, 1, largestNumber);
  if (problems.length > before) return;
  if (largest !== undefined && number % (largest as number) !== 0)
    problems.push(`${at}.largest: ${number} cannot be shared by ${largest}, so no number keeps it`);
  if (first !== undefined && (first as number) % number !== 0)
    problems.push(`${at}.first: ${number} does not go into ${first}, so no number keeps it`);
}

function checkStruck(value: Obj, path: string, problems: Problems): void {
  const as = 'a digit struck out, as {"place": "last", "less": 1759}';
  const s = part(value, "struck", ["place", "less", "times"], as, path, problems);
  if (!s) return;
  const at = `${path}.struck`;
  oneOf(s.place, ["first", "last"], `${at}.place`, problems);
  const say = justOne(s, ["less", "times"], at, problems);
  if (say === "less") int(s.less, `${at}.less`, problems, 1, lessMost);
  if (say === "times") int(s.times, `${at}.times`, problems, 2, struckTimesMost);
}

function checkSquare(value: Obj, path: string, problems: Problems): void {
  if (value.square === true) return;
  const says = ["times", "plus", "less"] as const;
  const s = part(value, "square", says, 'true, or as {"plus": 361}', path, problems);
  const say = s && justOne(s, says, `${path}.square`, problems);
  if (say) int(s[say], `${path}.square.${say}`, problems, 1, largestNumber);
}

const forms: { [K in FormKey]: Form<ClueOf<K>> } = {
  "digit-product": {
    check: (v, path, problems) => {
      int(v["digit-product"], `${path}.digit-product`, problems, 0, productMost);
    },
    keeps: (c, n) => digitsOf(n).reduce((product, d) => product * d, 1) === c["digit-product"],
    judge: (c) => productIs(c["digit-product"]),
  },
  "times-digit-sum": {
    check: (v, path, problems) => {
      int(v["times-digit-sum"], `${path}.times-digit-sum`, problems, 1, timesMost);
      if (v.more !== undefined) int(v.more, `${path}.more`, problems, 1, lessMost);
      else if (v["times-digit-sum"] === 1)
        problems.push(
          `${path}: only a number of one digit is once the sum of its digits; give more`,
        );
    },
    keeps: (c, n) => c["times-digit-sum"] * sumOf(n) + (c.more ?? 0) === n,
  },
  struck: {
    check: checkStruck,
    keeps: ({ struck }, n) => {
      const rest = restOf(n, struck.place);
      if (rest === undefined) return false;
      return "less" in struck ? n - rest === struck.less : n === struck.times * rest;
    },
  },
  tried: {
    check: checkTry,
    keeps: ({ tried }, n) => {
      const hidden = String(n);
      const placed = [...tried.number].filter((d, i) => hidden[i] === d).length;
      const held = [...tried.number].filter((d) => hidden.includes(d)).length;
      return placed === tried.placed && held - placed === tried.moved;
    },
  },
  neighbours: {
    check: (v, path, problems) => {
      if (v.neighbours !== "different")
        problems.push(`${path}.neighbours: must be "different", no two digits side by side alike`);
    },
    keeps: (_, n) => !/(\d)\1/.test(String(n)),
    judge: () => noNeighbours,
  },
  prime: {
    check: (v, path, problems) => isTrue(v.prime, `${path}.prime`, problems),
    keeps: (_, n) => isPrime(n),
  },
  divisors: {
    check: (v, path, problems) => {
      int(v.divisors, `${path}.divisors`, problems, 1, divisorsMost);
    },
    keeps: (c, n) => divisorsOf(n) === c.divisors,
  },
  "shares-with": {
    check: checkSharesWith,
    keeps: (c, n) => {
      const { number, largest, first } = c["shares-with"];
      const both = largestShared(n, number);
      return (
        (largest === undefined || both === largest) &&
        (first === undefined || (n / both) * number === first)
      );
    },
  },
  square: {
    check: checkSquare,
    keeps: ({ square }, n) => {
      if (square === true) return isSquare(n);
      if ("times" in square) return isSquare(n * square.times);
      return isSquare("plus" in square ? n + square.plus : n - square.less);
    },
  },
  shares: {
    check: (v, path, problems) => {
      const s = part(
        v,
        "shares",
        ["by", "each"],
        'a sharing, as {"by": 12, "each": 15}',
        path,
        problems,
      );
      if (!s) return;
      int(s.by, `${path}.shares.by`, problems, 2, sharersMost);
      if (typeof s.each === "string" && s.each !== "rest")
        problems.push(`${path}.shares.each: must be a whole number, or "rest"`);
      else if (s.each !== "rest") int(s.each, `${path}.shares.each`, problems, 0, largestNumber);
    },
    keeps: ({ shares: { by, each } }, n) =>
      Math.floor(n / by) === (each === "rest" ? n % by : each),
    judge: ({ shares: { by, each } }, length) => {
      // As many each as are left over, q of them, is q × by + q: so many times by + 1, q below by.
      if (each === "rest")
        return both(
          leftBy(by + 1, 0),
          ordered((by + 1) * by, length, (sign) => sign < 0),
        );
      return both(
        ordered(by * each, length, (sign) => sign >= 0),
        ordered(by * (each + 1), length, (sign) => sign < 0),
      );
    },
  },
};

const keyOf = (clue: object) => keys.find((k) => k in clue);

/** formOf is the form of a clue of this file; what is generic over its key is safe by keyOf. */
const formOf = (clue: object) => {
  const key = keyOf(clue);
  return key && (forms[key] as Form<FormClue>);
};

/** isForm tells whether a clue is one of this file. */
export const isForm = (clue: NumberClue): clue is FormClue => keyOf(clue) !== undefined;

/** checkForm records what is wrong with a clue of this file; it gives false for any other. */
export function checkForm(value: Obj, path: string, problems: Problems): boolean {
  const key = keyOf(value);
  if (!key) return false;
  const members = key === "times-digit-sum" ? [key, "more"] : [key];
  only(value, members, path, problems, `a clue ${key}`);
  forms[key].check(value, path, problems);
  return true;
}

export const formKeeps = (clue: FormClue, n: number): boolean => formOf(clue)!.keeps(clue, n);

/** formJudge judges a clue of this file by digits; undefined for one that reads the whole number. */
export const formJudge = (clue: FormClue, length: number): Judge | undefined =>
  formOf(clue)!.judge?.(clue, length);
