// The clues of a number told by its digits or by what it shares: each read from JSON with its path,
// and tried on every number of so many digits, or of a range, or, where the numbers are too many to
// try, judged by their digits.

import { int, isObj, largestNumber, list, oneOf, only, type Problems } from "../read.ts";
import { checkForm, formJudge, formKeeps, formKeys, isForm } from "./clue-forms.ts";
import {
  type Digits,
  hasDigit,
  type Judge,
  leftBy,
  lowMost,
  noTwoAlike,
  ordered,
  placesAre,
  sumIs,
  type Tally,
  tallied,
} from "./digits.ts";
import { checkNumberTest, passes, type SortTest } from "./sorting.ts";

/** A place of a digit in a number of up to six digits. */
export type DigitPlace =
  "hundred-thousands" | "ten-thousands" | "thousands" | "hundreds" | "tens" | "ones";

/**
 * A clue of a number: a test of the whole number, as `{"more-than": 500}`,
 * `{"parity": "even"}`, `{"has-digit": 4}` or
 * `{"leaves": {"by": 5, "left": 3}}` (a test of a shape is refused); what its
 * digits add up to, 0 to 54; different, no two digits alike; goes-into, 2 to
 * 10 000 things that can be parted into so many equal groups with nothing
 * left; turned, its digits read from the end make a number larger by more, 0
 * to 8999, 0 where it reads the same from both ends, which a number that ends
 * in 0 never keeps; or its digit at a place — is, the digit 0 to 9; times, so
 * many times the digit at the place of, 2 to 9, neither of the two 0; more, so
 * much more than the digit at the place of, 0 to 9. Or one of these:
 *
 * - `digit-product`: its digits multiplied together make this, 0 to 531 441;
 *   with a digit 0 they make 0.
 * - `neighbours`: "different", no two digits side by side alike; refused of
 *   cards each used once, whose digits never are.
 * - `shares`: shared by `by`, 2 to 100, it gives `each` to each, 0 to 10 000,
 *   with some or nothing left over; each "rest", as many as are left over.
 *   `{"by": 12, "each": 15}` keeps 180 to 191.
 * - `times-digit-sum`: it is so many times the sum of its digits, 1 to 1000,
 *   and `more` more, 1 to 9999, left out for nothing more; refused with 1 and
 *   no more.
 * - `struck`: without its `first` or its `last` digit, `place`, the number is
 *   smaller by `less`, 1 to 9999, or `times` times smaller, 2 to 100, just one
 *   of the two told. A number of one digit, and one whose rest would start with
 *   0, never keeps it.
 * - `tried`: a try at a code, `number`, a text of as many digits as the number
 *   has, no two alike and no 0 first: `placed` of them stand in the number at
 *   the same place, and `moved` more at another. Only with givens.places 3 or 4
 *   and beside `{"different": true}`; refused where placed is all of the
 *   digits, the two are more than all, or one digit alone is moved and all the
 *   others placed.
 * - `prime`: true, it is above 1 and only 1 and itself go into it.
 * - `divisors`: just so many numbers go into it, 1 to 100, 1 and itself among
 *   them.
 * - `shares-with`: the largest number that it and `number`, 2 to 10 000, can
 *   both be shared by is `largest`, and the first that both go into `first`,
 *   one of the two or both told, each 1 to 10 000; refused where largest does
 *   not go into number, or number not into first.
 * - `square`: true, it is a whole number from 1 on times itself; or, just one of
 *   the three told, 1 to 10 000, the number `times` so many, so much `plus` it,
 *   or it `less` so much is such a square: `{"plus": 361}` keeps 39, for 400 is
 *   20 times 20.
 *
 * goes-into and turned, and the clues of the list from `times-digit-sum` on, read the whole
 * number, so they are asked only of numbers tried one by one, up to 10 000; every other clue is
 * judged by digits too, of numbers up to 1 000 000. Of the clues of the whole number only goes-into
 * and turned read a larger option of `which-keeps` or a larger number of `which-digit`.
 */
export type NumberClue =
  | SortTest
  | { "digit-sum": number }
  | { different: true }
  | { "goes-into": number }
  | { turned: { more: number } }
  | { place: DigitPlace; is: number }
  | { place: DigitPlace; times: number; of: DigitPlace }
  | { place: DigitPlace; more: number; of: DigitPlace }
  | { "digit-product": number }
  | { neighbours: "different" }
  | { shares: { by: number; each: number | "rest" } }
  | { "times-digit-sum": number; more?: number }
  | { struck: { place: "first" | "last"; less: number } }
  | { struck: { place: "first" | "last"; times: number } }
  | { tried: { number: string; placed: number; moved: number } }
  | { prime: true }
  | { divisors: number }
  | { "shares-with": { number: number; largest?: number; first?: number } }
  | { square: true | { times: number } | { plus: number } | { less: number } };

/** The places of a number, the ones first. */
const places = [
  "ones",
  "tens",
  "hundreds",
  "thousands",
  "ten-thousands",
  "hundred-thousands",
] as const;
export const placesMost = places.length;
export const widest = 10 ** placesMost;
/** What a clue may hold beside a test of the whole number. */
const clueKeys = ["digit-sum", "different", "place", "goes-into", "turned", ...formKeys];
const turnedMost = 8999;
const told = ["one", "two", "three", "four", "five", "six"] as const;

/** sized names the numbers of so many digits: "three-digit number". */
const sized = (digits: number) => `${told[digits - 1]}-digit number`;

/**
 * The numbers a question reads: every number from one to another, of the digits it may have, any or
 * those of cards, each again only with repeat. one names one of them in a problem; digits, how many
 * digits each has, is left out where they have not one length.
 */
export type Tried = {
  from: number;
  to: number;
  one: string;
  digits?: number;
  cards?: { of: readonly number[]; repeat: boolean };
};

/** numbersWith reads every number of so many digits, none with a 0 first: 1 to 9, 10 to 99. */
export function numbersWith(digits: number): Tried {
  const from = 10 ** (digits - 1);
  return { from, to: 10 * from - 1, one: sized(digits), digits };
}

/** numbersFrom reads every number of a range, both ends among them. */
export function numbersFrom(from: number, to: number): Tried {
  return { from, to, one: `number from ${from} to ${to}` };
}

/** onebyone tells whether the numbers are few enough to try each, as the clues of a whole number need. */
const onebyone = (tried: Tried) => tried.to <= largestNumber;

const digitAt = (n: number, place: DigitPlace) => Math.floor(n / 10 ** places.indexOf(place)) % 10;

const reversed = (n: number) => Number([...String(n)].reverse().join(""));

/** keeps tells whether a number keeps a clue. */
export function keeps(clue: NumberClue, n: number): boolean {
  if (isForm(clue)) return formKeeps(clue, n);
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

/** judgeOf judges a clue by the digits of numbers of a length; one of the whole number has none. */
function judgeOf(clue: NumberClue, length: number): Judge | undefined {
  if (isForm(clue)) return formJudge(clue, length);
  if ("digit-sum" in clue) return sumIs(clue["digit-sum"]);
  if ("different" in clue) return noTwoAlike;
  if ("place" in clue) {
    const at = places.indexOf(clue.place);
    if ("is" in clue) return placesAre([at], ([d]) => d === clue.is);
    const pair = [at, places.indexOf(clue.of)];
    if ("times" in clue) return placesAre(pair, ([d, of]) => of! > 0 && d === clue.times * of!);
    return placesAre(pair, ([d, of]) => d === clue.more + of!);
  }
  if ("more-than" in clue) return ordered(clue["more-than"], length, (sign) => sign > 0);
  if ("less-than" in clue) return ordered(clue["less-than"], length, (sign) => sign < 0);
  if ("ends-in" in clue) return placesAre([0], ([d]) => d === clue["ends-in"]);
  if ("has-digit" in clue) return hasDigit(clue["has-digit"]);
  if ("parity" in clue) return leftBy(2, clue.parity === "even" ? 0 : 1);
  if ("leaves" in clue) return leftBy(clue.leaves.by, clue.leaves.left);
  return undefined;
}

/** ofCards tells whether the digits of a number are those of the cards, as they may stand in it. */
function ofCards(n: number, { of, repeat }: NonNullable<Tried["cards"]>): boolean {
  const digits = [...String(n)].map(Number);
  return digits.every((d, i) => of.includes(d) && (repeat || digits.indexOf(d) === i));
}

/** triedOne tries the numbers one by one, and counts them by the clues each keeps. */
function triedOne(tried: Tried, clues: readonly NumberClue[]): Tally[] {
  const out = new Map<string, { kept: boolean[]; count: number; low: number[]; high: number }>();
  for (let n = tried.from; n <= tried.to; n++) {
    if (tried.cards && !ofCards(n, tried.cards)) continue;
    const kept = clues.map((c) => keeps(c, n));
    const name = kept.join();
    const tally = out.get(name);
    if (!tally) out.set(name, { kept, count: 1, low: [n], high: n });
    else {
      tally.count++;
      if (tally.low.length < lowMost) tally.low.push(n);
      tally.high = n;
    }
  }
  return [...out.values()];
}

/**
 * tallyOf counts the numbers read by the clues each keeps, one by one up to 10 000, by their digits
 * beyond; undefined where the clues together tell too many numbers apart to judge by digits.
 */
function tallyOf(tried: Tried, clues: readonly NumberClue[]): Tally[] | undefined {
  if (onebyone(tried)) return triedOne(tried, clues);
  const [short, long] = [String(tried.from).length, String(tried.to).length];
  const lengths = Array.from({ length: long - short + 1 }, (_, i) => short + i);
  const digits: Digits = { of: tried.cards?.of };
  return tallied(lengths, digits, (length) => ({
    bounds: [
      ordered(tried.from, length, (sign) => sign >= 0),
      ordered(tried.to, length, (sign) => sign <= 0),
      ...(tried.cards && !tried.cards.repeat ? [noTwoAlike] : []),
    ],
    clues: clues.map((c) => judgeOf(c, length)!),
  }));
}

/** Kept is what is told of the numbers that keep every clue: how many, the ten smallest, the largest. */
export type Kept = Omit<Tally, "kept">;

/** keptOf gathers the numbers read whose clues go together as fits says, every one of them if not told. */
export function keptOf(
  tried: Tried,
  clues: readonly NumberClue[],
  fits: (kept: readonly boolean[]) => boolean = (kept) => !kept.includes(false),
): Kept {
  const tallies = (tallyOf(tried, clues) ?? []).filter((t) => fits(t.kept));
  return {
    count: tallies.reduce((sum, t) => sum + t.count, 0),
    low: tallies
      .flatMap((t) => t.low)
      .sort((a, b) => a - b)
      .slice(0, lowMost),
    high: Math.max(0, ...tallies.map((t) => t.high)),
  };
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
  if (isObj(value) && checkForm(value, path, problems)) return;
  if (isObj(value) && "digit-sum" in value) {
    only(value, ["digit-sum"], path, problems, "a clue digit-sum");
    int(value["digit-sum"], `${path}.digit-sum`, problems, 0, 9 * placesMost);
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
      int(value.turned.more, `${path}.turned.more`, problems, 0, turnedMost);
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
 * checkTogether records what is wrong with clues, each right by itself, for the numbers they are
 * asked of: a try at a code of other numbers than codes, and a clue of the whole number of one that
 * may be above largestNumber. places is how many digits each number has, left out where givens.places
 * does not tell; most, the largest number asked, left out where judged reads the clues after it.
 */
export function checkTogether(
  clues: readonly NumberClue[],
  asked: { places?: number | undefined; most?: number },
  path: string,
  problems: Problems,
): void {
  const { places, most = 0 } = asked;
  clues.forEach((clue, i) => {
    if (!isForm(clue)) return;
    const at = `${path}[${i}]`;
    if ("tried" in clue) {
      const size = clue.tried.number.length;
      if (places === undefined)
        problems.push(`${at}: a try is at a code of so many digits, givens.places 3 or 4`);
      else if (size !== places)
        problems.push(`${at}.tried.number: has ${size} digits, and the number tried ${places}`);
      if (!clues.some((c) => "different" in c))
        problems.push(`${at}: a try is at a code of different digits; add {"different": true}`);
    } else if (most > largestNumber && !formJudge(clue, 1))
      problems.push(
        `${at}: is asked of numbers up to ${largestNumber}, and one here may be larger`,
      );
  });
}

/**
 * judged tallies the numbers read by their clues, or records why it cannot: a clue of the whole
 * number asked of more than can be tried, or clues that tell too many numbers apart.
 */
export function judged(
  tried: Tried,
  clues: readonly NumberClue[],
  path: string,
  problems: Problems,
): Tally[] | undefined {
  const whole = onebyone(tried) ? -1 : clues.findIndex((c) => !judgeOf(c, 1));
  if (whole >= 0) {
    problems.push(
      `${path}[${whole}]: reads the whole number, which is tried up to ${largestNumber} one by one; ask it of fewer numbers`,
    );
    return undefined;
  }
  const tallies = tallyOf(tried, clues);
  if (!tallies)
    problems.push(
      `${path}: the clues together tell too many numbers apart to judge them by their digits; give fewer, or fewer numbers`,
    );
  return tallies;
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
  const read = clues as NumberClue[];
  if (problems.length === before) checkTogether(read, { places: tried.digits }, path, problems);
  if (problems.length > before) return;
  const tallies = judged(tried, read, path, problems);
  if (!tallies) return;
  read.forEach((_, i) => {
    if (tallies.every((t) => t.kept[i]))
      problems.push(`${path}[${i}]: every ${tried.one} keeps it, so it tells nothing`);
    const alike = read.findIndex((_other, j) => tallies.every((t) => t.kept[i] === t.kept[j]));
    if (alike < i && !tallies.every((t) => t.kept[i]))
      problems.push(`${path}[${i}]: keeps the same numbers as ${path}[${alike}]`);
  });
}
