// The clues of a number told by its digits or by what it shares: each read from JSON with its path,
// and tried on every number of so many digits, or of a range, or, where the numbers are too many to
// try, judged by their digits.

import { int, isObj, largestNumber, list, oneOf, only, type Problems } from "../read.ts";
import {
  checkForm,
  type Ends,
  formJudge,
  formKeeps,
  formKeys,
  formOutside,
  isForm,
} from "./clue-forms.ts";
import {
  type Digits,
  dead,
  hasDigit,
  type Judge,
  leftBy,
  lowMost,
  noTwoAlike,
  ordered,
  placesAre,
  type Row,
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
 * much more than the digit at the place of, 0 to 9; above, another place, whose
 * digit is the smaller. Or one of these:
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
 * - `cube`: as square, of a whole number from 1 on taken three times as a factor:
 *   `{"times": 25}` keeps 5, for 125 is 5 × 5 × 5.
 * - `two-squares`: true, it is the sum of two squares, each of a whole number from
 *   1 on, which may be the same: 2029 is 45 × 45 + 2 × 2.
 * - `with-next`: it times the next number can be shared by this, 2 to 10 000, with
 *   nothing left: 675 keeps 324, for 324 × 325 is 675 × 156.
 * - `moved`: `times` so many, 1 to 10, 1 when it is left out, with `add` added, −1000
 *   to 1000, 0 when it is left out, or a list of two to six such, no two alike, the
 *   number keeps `keeps`, and with a list so it does with each one added. `keeps` is one
 *   of `{"prime": true}`, `{"square": true}`, `{"leaves": …}` and `{"divisors": …}`, and
 *   what comes to less than 1 keeps none of them. It is refused where it is the number
 *   itself. `{"times": 2, "add": 7, "keeps": {"prime": true}}` keeps 3, for 13 is a prime.
 * - `written`: the number written `times` times in a row, 2 to 4, is a long number that
 *   keeps `keeps`: one of `{"square": true}`, `{"cube": true}`, `{"leaves": …}` and
 *   `{"in-a-row": 2}`, or 3, the product of so many whole numbers in a row, from 1 on:
 *   474 twice is 474 474 = 77 × 78 × 79. Only where no number asked is above 999.
 * - `row`: how its digits stand from the first to the last: "rising", each larger than
 *   the one before; "falling", smaller; "not-falling", not smaller; or "hill", rising to
 *   the middle digit and falling after it, asked only of numbers that all have three
 *   digits, or all five. Refused where a number asked may have one digit.
 *
 * goes-into and turned, and the clues of the list from `times-digit-sum` on but for `row`, read the
 * whole number, so they are asked only of numbers tried one by one, up to 10 000; every other clue is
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
  | { place: DigitPlace; above: DigitPlace }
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
  | { square: true | { times: number } | { plus: number } | { less: number } }
  | { cube: true | { times: number } | { plus: number } | { less: number } }
  | { "two-squares": true }
  | { "with-next": number }
  | {
      moved: {
        times?: number;
        add?: number | number[];
        keeps: Exclude<WorkedClue, { cube: true } | { "in-a-row": 2 | 3 }>;
      };
    }
  | {
      written: {
        times: number;
        keeps: Exclude<WorkedClue, { prime: true } | { divisors: number }>;
      };
    }
  | { row: Row };

/** What a number worked from the one asked keeps, in the clues `moved` and `written` of NumberClue. */
export type WorkedClue =
  | { prime: true }
  | { square: true }
  | { cube: true }
  | { leaves: { by: number; left: number } }
  | { divisors: number }
  | { "in-a-row": 2 | 3 };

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
    if ("above" in clue) return digit > digitAt(n, clue.above);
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
    if ("above" in clue)
      return placesAre([at, places.indexOf(clue.above)], ([d, other]) => d! > other!);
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
 * eachOf gives the numbers read, from the smallest up, each with the clues it keeps, until take tells
 * that it has enough. They are built digit by digit, a clue that digits judge judged once for all the
 * numbers that begin alike; with all, numbers that one of the clues already drops are left out. What
 * take is given as kept is filled anew for every number.
 */
export function eachOf(
  tried: Tried,
  clues: readonly NumberClue[],
  all: boolean,
  take: (n: number, kept: readonly boolean[]) => boolean,
): void {
  const { from, to, cards } = tried;
  const digits = (cards?.of ?? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]).toSorted((a, b) => a - b);
  const kept = clues.map(() => false);
  for (let length = String(from).length; length <= String(to).length; length++) {
    const judges = [
      ordered(from, length, (sign) => sign >= 0),
      ordered(to, length, (sign) => sign <= 0),
      ...(cards && !cards.repeat ? [noTwoAlike] : []),
      ...clues.map((c) => judgeOf(c, length)),
    ];
    const bounds = judges.length - clues.length;
    const must = all ? judges.length : bounds;
    const states = Array.from({ length: length + 1 }, () => judges.map((j) => j?.start ?? 0));
    const walk = (n: number, place: number): boolean => {
      if (place < 0) {
        const last = states[length]!;
        for (let i = 0; i < bounds; i++) if (!judges[i]!.holds(last[i]!)) return false;
        clues.forEach((c, i) => {
          const judge = judges[bounds + i];
          const state = last[bounds + i]!;
          kept[i] = judge ? state !== dead && judge.holds(state) : keeps(c, n);
        });
        return take(n, kept);
      }
      const now = states[length - 1 - place]!;
      const next = states[length - place]!;
      digit: for (const d of digits) {
        if (d === 0 && place === length - 1) continue;
        for (let i = 0; i < judges.length; i++) {
          const judge = judges[i];
          if (judge) next[i] = now[i] === dead ? dead : judge.step(now[i]!, d, place);
          if (next[i] === dead && i < must) continue digit;
        }
        if (walk(10 * n + d, place - 1)) return true;
      }
      return false;
    };
    if (walk(0, length - 1)) return;
  }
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
  const says = (["is", "times", "more", "above"] as const).filter((m) => clue[m] !== undefined);
  if (says.length !== 1) {
    problems.push(`${path}: a clue of a place holds one of is, times, more and above`);
    return;
  }
  const say = says[0]!;
  const alone = say === "is" || say === "above";
  only(clue, ["place", say, ...(alone ? [] : ["of"])], path, problems, `a clue ${say}`);
  const placed = (member: "place" | "of" | "above") => {
    const before = problems.length;
    const at = oneOf(clue[member], places, `${path}.${member}`, problems);
    if (problems.length === before && places.indexOf(at) >= digits)
      problems.push(`${path}.${member}: a ${sized(digits)} has no ${at}`);
  };
  placed("place");
  if (say === "above") {
    placed("above");
    if (clue.above === clue.place) problems.push(`${path}.above: is the same as place`);
    return;
  }
  int(clue[say], `${path}.${say}`, problems, say === "times" ? 2 : 0, 9);
  if (say === "is") return;
  placed("of");
  if (clue.of === clue.place) problems.push(`${path}.of: is the same as place`);
}

/**
 * checkTogether records what is wrong with clues, each right by itself, for the numbers they are
 * asked of: a try at a code of other numbers than codes, a clue that some number between the ends
 * cannot be asked, and a clue of the whole number of one that may be above largestNumber. places is
 * how many digits each number has, left out where givens.places does not tell; ends, the smallest and
 * the largest number asked; tried, that judged reads the clues after it and tells what it cannot try.
 */
export function checkTogether(
  clues: readonly NumberClue[],
  asked: { places?: number | undefined; ends: Ends; tried?: boolean },
  path: string,
  problems: Problems,
): void {
  const { places, ends, tried } = asked;
  clues.forEach((clue, i) => {
    if (!isForm(clue)) return;
    const at = `${path}[${i}]`;
    const outside = formOutside(clue, ends);
    if (outside) problems.push(`${at}: ${outside}`);
    else if ("tried" in clue) {
      const size = clue.tried.number.length;
      if (places === undefined)
        problems.push(`${at}: a try is at a code of so many digits, givens.places 3 or 4`);
      else if (size !== places)
        problems.push(`${at}.tried.number: has ${size} digits, and the number tried ${places}`);
      if (!clues.some((c) => "different" in c))
        problems.push(`${at}: a try is at a code of different digits; add {"different": true}`);
    } else if (!tried && ends[1] > largestNumber && !formJudge(clue, 1))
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
  const asked = { places: tried.digits, ends: [tried.from, tried.to], tried: true } as const;
  if (problems.length === before) checkTogether(read, asked, path, problems);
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
