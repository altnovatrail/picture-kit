// The clues of a number told by its digits or by what it shares: each read from JSON with its path,
// and tried on every number of so many digits, or of a range.

import { int, isObj, largestNumber, list, oneOf, only, type Problems } from "../read.ts";
import { checkNumberTest, passes, type SortTest } from "./sorting.ts";

/** A place of a digit in a number of up to four digits. */
export type DigitPlace = "thousands" | "hundreds" | "tens" | "ones";

/**
 * A clue of a number: a test of the whole number, as `{"more-than": 500}`,
 * `{"parity": "even"}`, `{"has-digit": 4}` or
 * `{"leaves": {"by": 5, "left": 3}}` (a test of a shape is refused); what its
 * digits add up to, 0 to 36; different, no two digits alike; goes-into, 2 to
 * 10 000 things that can be parted into so many equal groups with nothing
 * left; turned, its digits read from the end make a number larger by more, 1
 * to 8999, which a number that ends in 0 never keeps; or its digit at a
 * place — is, the digit 0 to 9; times, so many times the digit at the place
 * of, 2 to 9, neither of the two 0; more, so much more than the digit at the
 * place of, 0 to 9.
 */
export type NumberClue =
  | SortTest
  | { "digit-sum": number }
  | { different: true }
  | { "goes-into": number }
  | { turned: { more: number } }
  | { place: DigitPlace; is: number }
  | { place: DigitPlace; times: number; of: DigitPlace }
  | { place: DigitPlace; more: number; of: DigitPlace };

/** The places of a number, the ones first. */
const places = ["ones", "tens", "hundreds", "thousands"] as const;
/** What a clue may hold beside a test of the whole number. */
const clueKeys = ["digit-sum", "different", "place", "goes-into", "turned"] as const;
const turnedMost = 8999;
const told = ["one", "two", "three", "four"] as const;

/** sized names the numbers of so many digits: "three-digit number". */
const sized = (digits: number) => `${told[digits - 1]}-digit number`;

/**
 * The numbers a question tries, the smallest first; one names one of them in a problem; digits,
 * how many digits each has, is left out where they have not one length.
 */
export type Tried = { numbers: readonly number[]; one: string; digits?: number };

const span = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i);

/** numbersWith tries every number of so many digits, none with a 0 first: 1 to 9, 10 to 99, up to 1000 to 9999. */
export function numbersWith(digits: number): Tried {
  const first = 10 ** (digits - 1);
  return { numbers: span(first, 10 * first - 1), one: sized(digits), digits };
}

/** numbersFrom tries every number of a range, both ends among them. */
export function numbersFrom(from: number, to: number): Tried {
  return { numbers: span(from, to), one: `number from ${from} to ${to}` };
}

const digitAt = (n: number, place: DigitPlace) => Math.floor(n / 10 ** places.indexOf(place)) % 10;

const reversed = (n: number) => Number([...String(n)].reverse().join(""));

/** keeps tells whether a number keeps a clue. */
export function keeps(clue: NumberClue, n: number): boolean {
  if ("digit-sum" in clue)
    return [...String(n)].reduce((s, d) => s + Number(d), 0) === clue["digit-sum"];
  if ("different" in clue) return new Set(String(n)).size === String(n).length;
  if ("goes-into" in clue) return clue["goes-into"] % n === 0;
  if ("turned" in clue) return n % 10 !== 0 && reversed(n) - n === clue.turned.more;
  if ("place" in clue) {
    const digit = digitAt(n, clue.place);
    if ("is" in clue) return digit === clue.is;
    const of = digitAt(n, clue.of);
    return "times" in clue ? of > 0 && digit === clue.times * of : digit === clue.more + of;
  }
  return passes(clue, n);
}

/** numbersKept lists, the smallest first, the numbers tried that keep every clue. */
export function numbersKept(tried: Tried, clues: readonly NumberClue[]): number[] {
  return tried.numbers.filter((n) => clues.every((c) => keeps(c, n)));
}

/**
 * checkClue records what is wrong with a clue, by itself, of a number of so many digits; with
 * digits undefined the numbers have not one length, and a clue of a place is refused.
 */
export function checkClue(
  value: unknown,
  digits: number | undefined,
  path: string,
  problems: Problems,
): void {
  if (isObj(value) && "digit-sum" in value) {
    only(value, ["digit-sum"], path, problems, "a clue digit-sum");
    int(value["digit-sum"], `${path}.digit-sum`, problems, 0, 36);
    return;
  }
  if (isObj(value) && "different" in value) {
    only(value, ["different"], path, problems, "a clue different");
    if (value.different !== true) problems.push(`${path}.different: must be true`);
    return;
  }
  if (isObj(value) && "goes-into" in value) {
    only(value, ["goes-into"], path, problems, "a clue goes-into");
    int(value["goes-into"], `${path}.goes-into`, problems, 2, largestNumber);
    return;
  }
  if (isObj(value) && "turned" in value) {
    only(value, ["turned"], path, problems, "a clue turned");
    if (!isObj(value.turned)) problems.push(`${path}.turned: must be a turn, as {"more": 27}`);
    else {
      only(value.turned, ["more"], `${path}.turned`, problems, "a turn");
      int(value.turned.more, `${path}.turned.more`, problems, 1, turnedMost);
    }
    return;
  }
  if (!isObj(value) || !("place" in value)) {
    checkNumberTest(value, path, problems, clueKeys);
    return;
  }
  if (digits === undefined) {
    problems.push(
      `${path}: a clue of a digit's place reads numbers of so many digits, givens.places, not a range`,
    );
    return;
  }
  const clue = value;
  const says = (["is", "times", "more"] as const).filter((m) => clue[m] !== undefined);
  if (says.length !== 1) {
    problems.push(`${path}: a clue of a place holds one of is, times and more`);
    return;
  }
  const say = says[0]!;
  only(clue, ["place", say, ...(say === "is" ? [] : ["of"])], path, problems, `a clue ${say}`);
  const placed = (member: "place" | "of") => {
    const before = problems.length;
    const at = oneOf(clue[member], places, `${path}.${member}`, problems);
    if (problems.length === before && places.indexOf(at) >= digits)
      problems.push(`${path}.${member}: a ${sized(digits)} has no ${at}`);
  };
  placed("place");
  int(clue[say], `${path}.${say}`, problems, say === "times" ? 2 : 0, 9);
  if (say === "is") return;
  placed("of");
  if (clue.of === clue.place) problems.push(`${path}.of: is the same as place`);
}

/**
 * checkClues records what is wrong with one clue to most of the numbers tried: a clue on its own,
 * one that every such number keeps, and one that keeps the very numbers another keeps.
 */
export function checkClues(
  value: unknown,
  tried: Tried,
  path: string,
  problems: Problems,
  most = 5,
): void {
  const before = problems.length;
  const clues = list(value, path, problems, 1, most);
  clues.forEach((c, i) => {
    checkClue(c, tried.digits, `${path}[${i}]`, problems);
  });
  if (problems.length > before) return;
  const kept = clues.map((c) => numbersKept(tried, [c as NumberClue]).join());
  const all = tried.numbers.join();
  kept.forEach((k, i) => {
    if (k === all) problems.push(`${path}[${i}]: every ${tried.one} keeps it, so it tells nothing`);
    else if (kept.indexOf(k) !== i)
      problems.push(`${path}[${i}]: keeps the same numbers as ${path}[${kept.indexOf(k)}]`);
  });
}
