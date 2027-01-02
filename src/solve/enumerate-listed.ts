// The questions of enumerate about the numbers that how-many-numbers counts, listed from the
// smallest: the one at a place, all of them added up. And the part that the ways counted are of all
// the ways, for the questions of how many that count by a rule.

import { int, largestNumber, oneOf, type Problems } from "../read.ts";
import { keeps, keptOf, type NumberClue, type Tried } from "./clues.ts";
import type { EnumerateGivens, EnumerateQuestion } from "./enumerate.ts";
import { chosen } from "./enumerate-asks.ts";
import { gcd } from "./equal-lines.ts";
import { type Proof, solved, unsolved } from "./proof.ts";

/**
 * The givens that only the questions of EnumerateListedQuestion take, beside those of
 * how-many-numbers, which are told at EnumerateGivens: at, of `number-at`, the place in the list,
 * 1 to 10 000.
 */
export type EnumerateListedGivens = { at?: number };

/**
 * The questions of enumerate about the very numbers that how-many-numbers counts. Both take its
 * givens — digits, places and repeat, or from, to and match, and keep — and read its scene, one
 * group of digit cards, or none, and refuse what it refuses; each answer is a number.
 *
 * - `number-at`: the number at the place givens.at when the numbers counted are listed from the
 *   smallest: of the numbers of five digits that the cards 1 to 5 make the 50th is 31254; from 1 to
 *   10 000, with the clues square and cube and match "none", the 1000th is 1039. It has no answer
 *   when fewer numbers are counted.
 * - `sum-of-numbers`: the numbers counted, each once, added up; with of "digits", all the digits
 *   they are written with. The cards 1, 4, 7 and 8 make numbers of three digits with the sum 13 320.
 *   Here keep may be left out of a range too: the digits of the numbers from 1 to 999 add up to
 *   13 500. It refuses more than 10 000 numbers and a sum above 100 000 000, and has no answer when
 *   no number is counted.
 */
export type EnumerateListedQuestion =
  { ask: "number-at" } | { ask: "sum-of-numbers"; of?: "digits" };

type ListedAsk = EnumerateListedQuestion["ask"];

/** The members each question takes beside its ask. */
export const listedMembers = {
  "number-at": [],
  "sum-of-numbers": ["of"],
} as const satisfies Record<ListedAsk, readonly string[]>;

const numbersGivens = ["digits", "places", "repeat", "from", "to", "keep", "match"] as const;

/** The givens each question takes. */
export const listedTakes: Record<ListedAsk, readonly string[]> = {
  "number-at": [...numbersGivens, "at"],
  "sum-of-numbers": numbersGivens,
};

const sumMost = 100_000_000;

/** isListed tells whether a question is one of the numbers that how-many-numbers counts. */
export function isListed(question: { ask: string }): question is EnumerateListedQuestion {
  return Object.hasOwn(listedMembers, question.ask);
}

/** How the clues of a range go together. */
export const matchings = ["all", "any", "one", "none"] as const;
export type Matching = (typeof matchings)[number];

/** matches tells whether a number that keeps these of its clues is counted, as match says. */
export function matches(match: Matching, kept: readonly boolean[]): boolean {
  const held = kept.filter(Boolean).length;
  if (match === "all") return held === kept.length;
  if (match === "any") return held > 0;
  return held === (match === "one" ? 1 : 0);
}

/** Counted is which numbers how-many-numbers counts: those tried whose clues go together as match says. */
export type Counted = { tried: Tried; clues: readonly NumberClue[]; match: Matching };

/** countOf counts the numbers, the large ones by their digits. */
export const countOf = ({ tried, clues, match }: Counted): number =>
  keptOf(tried, clues, (kept) => matches(match, kept)).count;

/** numbersOf gives the numbers tried from the smallest up: a range whole, of cards only what they make. */
function* numbersOf({ from, to, digits, cards }: Tried): Generator<number> {
  if (!cards) {
    for (let n = from; n <= to; n++) yield n;
    return;
  }
  const of = cards.of.toSorted((a, b) => a - b);
  function* lay(n: number, left: number, used: readonly number[]): Generator<number> {
    if (left === 0) {
      yield n;
      return;
    }
    for (const d of of)
      if ((n > 0 || d > 0) && (cards!.repeat || !used.includes(d)))
        yield* lay(10 * n + d, left - 1, [...used, d]);
  }
  yield* lay(0, digits!, []);
}

/** listed gives the numbers counted from the smallest up. */
function* listed({ tried, clues, match }: Counted): Generator<number> {
  for (const n of numbersOf(tried))
    if (
      matches(
        match,
        clues.map((c) => keeps(c, n)),
      )
    )
      yield n;
}

const digitSum = (n: number) => [...String(n)].reduce((sum, d) => sum + Number(d), 0);

/** added adds up the numbers counted, or their digits. */
function added(counted: Counted, of: "digits" | undefined): number {
  let sum = 0;
  for (const n of listed(counted)) sum += of ? digitSum(n) : n;
  return sum;
}

/** checkListed checks what a question of the list adds to how-many-numbers, whose own checks passed. */
export function checkListed(
  ask: ListedAsk,
  q: { of?: unknown },
  g: { at?: unknown },
  counted: () => Counted,
  problems: Problems,
): void {
  const before = problems.length;
  if (ask === "number-at") {
    int(g.at, "givens.at", problems, 1, largestNumber);
    return;
  }
  if (q.of !== undefined) oneOf(q.of, ["digits"], "question.of", problems);
  if (problems.length > before) return;
  const count = countOf(counted());
  if (count > largestNumber) {
    problems.push(
      `question.ask: ${count} numbers are counted; sum-of-numbers adds at most ${largestNumber}`,
    );
    return;
  }
  const sum = added(counted(), q.of as "digits" | undefined);
  if (sum > sumMost) problems.push(`question.ask: the sum is above ${sumMost}; count fewer`);
}

/** solveListed answers a question of the numbers counted. */
export function solveListed(
  question: EnumerateListedQuestion,
  at: number | undefined,
  counted: Counted,
  reads: string[],
): Proof {
  if (question.ask === "sum-of-numbers") {
    if (countOf(counted) === 0) return unsolved("no number is counted, so there is no sum", reads);
    return solved({ number: added(counted, question.of) }, reads);
  }
  let place = 0;
  for (const number of listed(counted)) if (++place === at) return solved({ number }, reads);
  return unsolved(`${place} numbers are counted, so none stands at place ${at}`, reads);
}

/** The questions whose answer may be a part of all the ways, and the givens that count some alone. */
const shares = {
  "how-many-numbers": ["keep"],
  "how-many-orders": ["rules"],
  "how-many-chosen": ["sum", "product"],
} as const;
export type ShareAsk = keyof typeof shares;

/** checkShare refuses the part of all the ways where the givens count all of them. */
export function checkShare(ask: ShareAsk, g: object, problems: Problems): void {
  const rules = shares[ask];
  if (!rules.some((m) => (g as Record<string, unknown>)[m] !== undefined))
    problems.push(
      `question.share: is the part that the ways counted are of all the ways, and with no ${rules.map((m) => `givens.${m}`).join(" and no ")} all are counted`,
    );
}

/** allWays counts the ways of a question without the givens that leave some out. */
export function allWays(ask: ShareAsk, g: EnumerateGivens, tried: () => Tried): number {
  if (ask === "how-many-numbers") return countOf({ tried: tried(), clues: [], match: "all" });
  if (ask === "how-many-orders") {
    const { length } = g.things as string[];
    return chosen(length, length, true);
  }
  // Number cards, from the first to the last; with no size every set of them, none among them.
  const [first, last] = g.numbers as [number, number];
  const cards = last - first + 1;
  return g.size === undefined ? 2 ** cards : chosen(cards, g.size, false);
}

/** isShare tells whether a question asks for a part of all the ways. */
export function isShare(
  question: EnumerateQuestion,
): question is Extract<EnumerateQuestion, { ask: ShareAsk }> & { share: true } {
  return Object.hasOwn(shares, question.ask) && (question as { share?: boolean }).share === true;
}

/** shareText writes a part of all the ways in lowest terms: "7/15", "0" or "1". */
export function shareText(ways: number, all: number): string {
  const by = gcd(ways, all);
  return ways === all || ways === 0 ? String(ways / all) : `${ways / by}/${all / by}`;
}
