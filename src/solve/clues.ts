// The clues of a number told by its digits: each read from JSON with its path, and tried on every
// number of so many digits.

import { int, isObj, list, oneOf, only, type Problems } from "../read.ts";
import { checkTest, onShapes, passes, type SortTest } from "./sorting.ts";

/** A place of a digit in a number of up to four digits. */
export type DigitPlace = "thousands" | "hundreds" | "tens" | "ones";

/**
 * A clue of a number: a test of the whole number, as `{"more-than": 500}`,
 * `{"parity": "even"}` or `{"has-digit": 4}` (a test of a shape is refused);
 * what its digits add up to, 0 to 36; different, no two digits alike; or
 * its digit at a place — is, the digit 0 to 9; times, so many times the
 * digit at the place of, 2 to 9, neither of the two 0; more, so much more
 * than the digit at the place of, 0 to 9.
 */
export type NumberClue =
  | SortTest
  | { "digit-sum": number }
  | { different: true }
  | { place: DigitPlace; is: number }
  | { place: DigitPlace; times: number; of: DigitPlace }
  | { place: DigitPlace; more: number; of: DigitPlace };

/** The places of a number, the ones first. */
const places = ["ones", "tens", "hundreds", "thousands"] as const;
const told = ["one", "two", "three", "four"] as const;

/** sized names the numbers of so many digits: "three-digit number". */
export const sized = (digits: number) => `${told[digits - 1]}-digit number`;

/** numbersWith lists every number of so many digits, none with a 0 first: 1 to 9, 10 to 99, up to 1000 to 9999. */
function numbersWith(digits: number): number[] {
  const first = 10 ** (digits - 1);
  return Array.from({ length: 9 * first }, (_, i) => first + i);
}

const digitAt = (n: number, place: DigitPlace) => Math.floor(n / 10 ** places.indexOf(place)) % 10;

/** keeps tells whether a number keeps a clue. */
function keeps(clue: NumberClue, n: number): boolean {
  if ("digit-sum" in clue)
    return [...String(n)].reduce((s, d) => s + Number(d), 0) === clue["digit-sum"];
  if ("different" in clue) return new Set(String(n)).size === String(n).length;
  if ("place" in clue) {
    const digit = digitAt(n, clue.place);
    if ("is" in clue) return digit === clue.is;
    const of = digitAt(n, clue.of);
    return "times" in clue ? of > 0 && digit === clue.times * of : digit === clue.more + of;
  }
  return passes(clue, n);
}

/** numbersKept lists, the smallest first, the numbers of so many digits that keep every clue. */
export function numbersKept(digits: number, clues: readonly NumberClue[]): number[] {
  return numbersWith(digits).filter((n) => clues.every((c) => keeps(c, n)));
}

/** checkClue records what is wrong with a clue, by itself, of a number of so many digits. */
function checkClue(value: unknown, digits: number, path: string, problems: Problems): void {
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
  if (!isObj(value) || !("place" in value)) {
    const test = checkTest(value, path, problems, ["digit-sum", "different", "place"]);
    if (test && onShapes(value as SortTest))
      problems.push(`${path}: a number is kept by a test of a number`);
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
 * checkClues records what is wrong with one to five clues of a number of so many digits: a clue on
 * its own, one that every such number keeps, and one that keeps the very numbers another keeps.
 */
export function checkClues(value: unknown, digits: number, path: string, problems: Problems): void {
  const before = problems.length;
  const clues = list(value, path, problems, 1, 5);
  clues.forEach((c, i) => {
    checkClue(c, digits, `${path}[${i}]`, problems);
  });
  if (problems.length > before) return;
  const kept = clues.map((c) => numbersKept(digits, [c as NumberClue]).join());
  const all = numbersKept(digits, []).join();
  kept.forEach((k, i) => {
    if (k === all)
      problems.push(`${path}[${i}]: every ${sized(digits)} keeps it, so it tells nothing`);
    else if (kept.indexOf(k) !== i)
      problems.push(`${path}[${i}]: keeps the same numbers as ${path}[${kept.indexOf(k)}]`);
  });
}
