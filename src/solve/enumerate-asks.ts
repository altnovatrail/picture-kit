// The questions of enumerate that the statement alone tells: numbers found by their product or
// their sum, how large or how small some numbers with a told sum can be, what numbers share, and
// what is left of a sum or a product. enumerate.ts asks checkTold and solveTold for them.

import { int, isObj, largestNumber, list, type Obj, oneOf, only, type Problems } from "../read.ts";
import { isPrime } from "./clue-forms.ts";
import type { SetClue } from "./enumerate-chosen.ts";
import { signedSets } from "./enumerate-signed.ts";
import { gcd } from "./equal-lines.ts";
import { permutations } from "./order.ts";
import { type Proof, several, solved, unsolved } from "./proof.ts";
import { flagOf } from "./question.ts";

/**
 * The givens that only the questions of EnumerateToldQuestion take, and two more of `last-digit`
 * and `how-many-chosen`. from, to, count, digits and places are those of EnumerateGivens. Every
 * number is whole.
 *
 * - `written-to`: from, the first number written, 1 to 10 000, and count, how many digits are
 *   written in all, 1 to 100 000.
 * - `factors-of`: count, how many numbers there are, 2 to 6, or to 12 where from is −1 or 1 and to is
 *   1; product, −10 000 to 10 000 but not 0, or sum, 2 to 10 000, or both, the sum beside a product
 *   from −10 000; from and to, the least and the most each number may be, −10 000 to 10 000, from 1
 *   when it is left out, to not below from, where 0 is never one of the numbers; different, true when
 *   no two are equal; in-a-row, true when each is 1 more than the one before; prime, true when each
 *   is a prime, which 1 is not. Where a number may be below 0, from tells it. With no product, prime
 *   is needed, from is 1 or more and count is 2 or 3.
 * - `largest-shared` and `first-shared`: numbers, two to four, each 2 to 10 000.
 * - `least-largest`, `most-smallest`, `most-largest` and `least-smallest`: count, how many numbers
 *   there are, 2 to 12; sum, 1 to 10 000; different, true when no two are equal; from and to, the
 *   least and the most each number may be, 0 to 10 000, from 1 when it is left out, to not below
 *   from, left out when nothing bounds them but for `least-smallest`, which needs it; together, how
 *   many of the largest, or of the smallest, are added up, 1 to below count, 1 when it is left out.
 * - `most-count`: sum, 1 to 10 000, and from, the least a number may be, 0 to 10 000, 1 when it is
 *   left out. `fewest-count`: these and to, the most a number may be, not below from.
 * - `largest-product`: count, 2 to 4, sum, 2 to 200, and different, true when no two are equal.
 * - `smallest-sum`: count, 2 or 3, and product, 2 to 10 000.
 * - `best-of-cards`: digits, the digits of three to six cards, 0 to 9, two of which may be alike;
 *   places, how many digits each of the two numbers has, as [2, 2], as many as the cards together.
 * - `rest-of`: by, 2 to 100, what is shared by; rests, the remainders of one to eight numbers, 0 to
 *   10 000, each of which may be by or more; does, "sum", "product" or "difference", what is done
 *   with the numbers. "difference" takes just two, the first number less the second; one alone
 *   goes with "sum", and is by or more.
 * - `last-digit`, in the place of factor and count: terms, two to four products of equal numbers,
 *   each a factor, 2 to 1000, and its count, how many times it stands there, 1 to 10 000; does,
 *   "sum" or "product", whether they are added or multiplied.
 * - `how-many-chosen`, in the place of count, size and ordered: parts, two or three groups to
 *   choose from, each its count, 2 to 100, and size, how many of it are chosen, 1 to count. Or, in
 *   the place of count, ordered and parts: numbers, the first and the last of cards that show whole
 *   numbers in a row, `[1, 11]`, 2 to 40 cards from 1 to 100; size, how many are chosen, 1 to 6, or
 *   left out for any number of them, none too, whose sum is 0, and then of 16 cards at most and by
 *   their sum alone; and one of sum and product, what the sum or the product of those chosen keeps
 *   (SetClue).
 */
export type EnumerateToldGivens = {
  product?: number | SetClue;
  sum?: number | SetClue;
  different?: boolean;
  "in-a-row"?: boolean;
  prime?: boolean;
  numbers?: number[];
  together?: number;
  by?: number;
  rests?: number[];
  does?: "sum" | "product" | "difference";
  terms?: { factor: number; count: number }[];
  parts?: { count: number; size: number }[];
};

/** The givens of a question of EnumerateToldQuestion, as its check leaves them. */
export type ToldGivens = Omit<EnumerateToldGivens, "product" | "sum"> & {
  product?: number;
  sum?: number;
  from?: number;
  to?: number;
  count?: number;
  digits?: number[];
  places?: number | [number, number];
};

/**
 * The questions of enumerate that only the statement tells. None reads a scene, and each refuses
 * one; every answer is a number, but for can of factors-of.
 *
 * - `written-to`: the whole numbers are written one after another from givens.from, and each of
 *   their digits is counted: the last number written when the digits come to givens.count. From 1,
 *   423 digits end at 177. It has no answer when no number ends just there.
 * - `factors-of`: givens.count whole numbers have the product, the sum or both that the givens
 *   tell, and keep the rest of the givens; want is the smallest or the largest of them, their sum,
 *   their product, ways, how many different sets of them there are, the order not counted, or can,
 *   whether there is one, a truth. Every set is tried: four numbers that make 2310 and add up to 29 are 5, 6, 7 and 11
 *   alone, the smallest 5.
 *   Five different numbers from −45 to 45 with the product −45 add up to −5.
 *   Where the sets give different answers it is not proved, the ten smallest at most its
 *   candidates; where no set fits it has no answer, ways neither, and can is no. It refuses want sum where the
 *   sum is given and want product where the product is, a sum with neither product nor prime, more
 *   than three numbers with no product, and in-a-row beside different or prime.
 * - `largest-shared`: the largest number that all of givens.numbers can be shared by with nothing
 *   left goes into each of them so many times: want one is how many times into the number at the
 *   place of, counted from 1, sum all those counts added, and product those counts multiplied. 36
 *   and 60 are shared by 12, 3 and 5 times, the sum 8. It refuses an answer above 10 000.
 * - `first-shared`: the first number, above 0, that each of givens.numbers goes into; want and of
 *   say, as in largest-shared, how many times one of them goes into it, or all those counts added
 *   or multiplied. 20, 15 and 6 go into 60, 3, 4 and 10 times, the product 120. It refuses an
 *   answer above 10 000.
 * - `least-largest` and `most-largest`: the least and the most that the largest of givens.count
 *   whole numbers with the sum givens.sum can be, or that the givens.together largest of them can
 *   add up to: six different numbers of sum 47 have a largest of 11 or more.
 * - `least-smallest` and `most-smallest`: the same of the smallest: of five different numbers of
 *   sum 62 the smallest is 10 or less. These four have no answer when no numbers fit the givens.
 * - `most-count` and `fewest-count`: of how many different whole numbers the sum givens.sum can be
 *   made at the most, 50 of 9 numbers, or at the least, 40 of 7 numbers up to 9. One number alone
 *   counts as one. It has no answer when no numbers make the sum.
 * - `largest-product`: the largest product of givens.count whole numbers, each 1 or more, with the
 *   sum givens.sum: three of sum 20 give 294, and three different ones 280. It has no answer when
 *   the sum is too small for so many.
 * - `smallest-sum`: the smallest sum of givens.count whole numbers with the product
 *   givens.product: two that make 96 give 20.
 * - `best-of-cards`: the cards of givens.digits, every one used once, are laid as two numbers of
 *   givens.places digits, neither starting with a 0 nor a 0 alone; which, most or least, asks for
 *   the largest or the smallest of what does says, their product, sum or difference, the larger
 *   less the smaller. 2, 3, 5 and 8 laid as two and two give at most 53 × 82 = 4346. It has no
 *   answer when every way starts a number with 0.
 * - `rest-of`: what is left when the sum, the product or the difference of some numbers is shared
 *   by givens.by, from what each of them leaves: numbers that leave 5 and 6 by 8 have a sum that
 *   leaves 3. In a difference the first number is the larger, whatever they leave: 2 less 5 by 7
 *   leaves 4. One number alone is a remainder by a larger number that givens.by goes into: what
 *   leaves 17 by 24 leaves 5 by 6.
 */
export type EnumerateToldQuestion =
  | {
      ask:
        | "written-to"
        | "least-largest"
        | "most-smallest"
        | "most-largest"
        | "least-smallest"
        | "most-count"
        | "fewest-count"
        | "largest-product"
        | "smallest-sum"
        | "rest-of";
    }
  | { ask: "factors-of"; want: "smallest" | "largest" | "sum" | "product" | "ways" | "can" }
  | { ask: "largest-shared" | "first-shared"; want: "sum" | "product" }
  | { ask: "largest-shared" | "first-shared"; want: "one"; of: number }
  | { ask: "best-of-cards"; which: "most" | "least"; does: "product" | "sum" | "difference" };

type ToldAsk = EnumerateToldQuestion["ask"];

/** The members each question takes beside its ask. */
export const toldMembers = {
  "written-to": [],
  "factors-of": ["want"],
  "largest-shared": ["want", "of"],
  "first-shared": ["want", "of"],
  "least-largest": [],
  "most-smallest": [],
  "most-largest": [],
  "least-smallest": [],
  "most-count": [],
  "fewest-count": [],
  "largest-product": [],
  "smallest-sum": [],
  "best-of-cards": ["which", "does"],
  "rest-of": [],
} as const satisfies Record<ToldAsk, readonly string[]>;

const spreadGivens = ["count", "sum", "different", "from", "to", "together"] as const;

/** The givens each question takes. */
export const toldTakes: Record<ToldAsk, readonly string[]> = {
  "written-to": ["from", "count"],
  "factors-of": ["count", "product", "sum", "from", "to", "different", "in-a-row", "prime"],
  "largest-shared": ["numbers"],
  "first-shared": ["numbers"],
  "least-largest": spreadGivens,
  "most-smallest": spreadGivens,
  "most-largest": spreadGivens,
  "least-smallest": spreadGivens,
  "most-count": ["sum", "from"],
  "fewest-count": ["sum", "from", "to"],
  "largest-product": ["count", "sum", "different"],
  "smallest-sum": ["count", "product"],
  "best-of-cards": ["digits", "places"],
  "rest-of": ["by", "rests", "does"],
};

const wants = ["smallest", "largest", "sum", "product", "ways", "can"] as const;
const sharedWants = ["one", "sum", "product"] as const;
const doings = ["sum", "product", "difference"] as const;
const writtenMost = 100_000;
const waysMost = 1_000_000;

/** isTold tells whether a question is one that the statement alone tells. */
export function isTold(question: { ask: string }): question is EnumerateToldQuestion {
  return Object.hasOwn(toldMembers, question.ask);
}

/** chosen counts the ways to choose so many of a group, in order or not. */
export function chosen(count: number, size: number, inOrder: boolean): number {
  // To choose some is to leave the rest, so the fewer of the two keep the products small.
  const steps = inOrder ? size : Math.min(size, count - size);
  let ways = 1;
  // Each step's product is itself a count of choices, so it divides with nothing left.
  for (let i = 1; i <= steps; i++) ways = (ways * (count - steps + i)) / (inOrder ? 1 : i);
  return ways;
}

/** chosenOfAll counts the ways to choose from every one of the groups. */
export function chosenOfAll(parts: NonNullable<EnumerateToldGivens["parts"]>): number {
  return parts.reduce((ways, { count, size }) => ways * chosen(count, size, false), 1);
}

/** alone refuses the givens that another one stands in the place of. */
function alone(g: Obj, given: string, others: readonly string[], problems: Problems): void {
  for (const m of others)
    if (g[m] !== undefined)
      problems.push(`givens.${m}: givens.${given} stands in its place; leave it out`);
}

/** rowsOf reads a list of objects of the same two whole numbers, each from its least to its most. */
export function rowsOf(
  value: unknown,
  path: string,
  most: number,
  [a, b]: readonly [readonly [string, number, number], readonly [string, number, number]],
  problems: Problems,
  least = 2,
): [number, number][] {
  return list(value, path, problems, least, most).map((row, i) => {
    const at = `${path}[${i}]`;
    if (!isObj(row)) {
      problems.push(`${at}: must be an object, as {"${a[0]}": 6, "${b[0]}": 2}`);
      return [a[1], b[1]];
    }
    only(row, [a[0], b[0]], at, problems, `one of ${path}`);
    return [
      int(row[a[0]], `${at}.${a[0]}`, problems, a[1], a[2]),
      int(row[b[0]], `${at}.${b[0]}`, problems, b[1], b[2]),
    ];
  });
}

/** checkParts reads how-many-chosen told by the parts chosen from. */
export function checkParts(g: Obj, problems: Problems): void {
  alone(g, "parts", ["count", "size", "ordered"], problems);
  const before = problems.length;
  const parts = rowsOf(
    g.parts,
    "givens.parts",
    3,
    [
      ["count", 2, 100],
      ["size", 1, 100],
    ],
    problems,
  );
  if (problems.length > before) return;
  parts.forEach(([count, size], i) => {
    if (size > count)
      problems.push(`givens.parts[${i}].size: ${size} cannot be chosen of ${count}`);
  });
  if (problems.length > before) return;
  if (chosenOfAll(parts.map(([count, size]) => ({ count, size }))) > waysMost)
    problems.push(`givens.parts: more than ${waysMost} ways; choose fewer, or of fewer`);
}

/** checkTerms reads last-digit told by several products of equal numbers. */
export function checkTerms(g: Obj, problems: Problems): void {
  alone(g, "terms", ["factor", "count"], problems);
  rowsOf(
    g.terms,
    "givens.terms",
    4,
    [
      ["factor", 2, 1000],
      ["count", 1, 10_000],
    ],
    problems,
  );
  oneOf(g.does, ["sum", "product"], "givens.does", problems);
}

/** lastDigit is the last digit of a product of so many equal factors, multiplied one at a time. */
export function lastDigit(factor: number, count: number): number {
  let last = 1;
  for (let i = 0; i < count; i++) last = (last * factor) % 10;
  return last;
}

/** lastOfTerms is the last digit of the products of equal numbers, added or multiplied. */
export function lastOfTerms({ terms, does }: EnumerateToldGivens): number {
  const last = terms!.map((t) => lastDigit(t.factor, t.count));
  const none = does === "sum" ? 0 : 1;
  return last.reduce((a, b) => (does === "sum" ? a + b : a * b), none) % 10;
}

/** checkBounds reads the least and the most a number may be, either of them left out. */
function checkBounds(g: Obj, least: number, problems: Problems): void {
  const before = problems.length;
  const from =
    g.from === undefined ? 1 : int(g.from, "givens.from", problems, least, largestNumber);
  if (g.to === undefined) return;
  const to = int(g.to, "givens.to", problems, least, largestNumber);
  if (problems.length === before && to < from)
    problems.push(`givens.to: ${to} is below the least a number may be, ${from}`);
}

function checkFactors(q: Obj, g: Obj, problems: Problems): void {
  const want = oneOf(q.want, wants, "question.want", problems);
  if ((want === "sum" || want === "product") && g[want] !== undefined)
    problems.push(`question.want: givens.${want} tells the ${want}; ask for something else`);
  const least = g.product === undefined ? 1 : -largestNumber;
  const signs = (g.from === -1 || g.from === 1) && g.to === 1;
  const count = int(g.count, "givens.count", problems, 2, signs ? 12 : 6);
  if (g.product !== undefined) {
    if (int(g.product, "givens.product", problems, least, largestNumber) === 0)
      problems.push(
        "givens.product: must not be 0; a number that is 0 tells nothing of the others",
      );
  }
  if (g.sum !== undefined)
    int(g.sum, "givens.sum", problems, g.product === undefined ? 2 : least, largestNumber);
  checkBounds(g, least, problems);
  if (g.from === undefined && typeof g.product === "number" && g.product < 0)
    problems.push("givens.from: a product below 0 needs it, the least that a number may be");
  for (const m of ["different", "in-a-row", "prime"]) flagOf(g[m], `givens.${m}`, problems);
  if (g["in-a-row"] === true)
    for (const m of ["different", "prime"])
      if (g[m] === true) problems.push(`givens.${m}: does not go with givens.in-a-row`);
  if (g.product !== undefined) return;
  if (g.sum === undefined)
    problems.push("givens: factors-of needs the product of the numbers, their sum or both");
  else if (g.prime !== true)
    problems.push("givens.sum: with no givens.product it tells only primes; give prime, true");
  if (count > 3)
    problems.push("givens.count: at most three numbers are found with no givens.product");
}

function checkShared(ask: string, q: Obj, g: Obj, problems: Problems): void {
  const before = problems.length;
  const want = oneOf(q.want, sharedWants, "question.want", problems);
  const numbers = list(g.numbers, "givens.numbers", problems, 2, 4).map((n, i) =>
    int(n, `givens.numbers[${i}]`, problems, 2, largestNumber),
  );
  if (problems.length > before) return;
  if (want === "one") int(q.of, "question.of", problems, 1, numbers.length);
  else if (q.of !== undefined)
    problems.push(`question.of: goes with want one alone; ${want} takes every number`);
  if (problems.length === before && sharedOf(ask, q as Shared, numbers) > largestNumber)
    problems.push(`question.want: the answer is above ${largestNumber}; give other numbers`);
}

function checkSpread(ask: string, g: Obj, problems: Problems): void {
  const count = int(g.count, "givens.count", problems, 2, 12);
  int(g.sum, "givens.sum", problems, 1, largestNumber);
  flagOf(g.different, "givens.different", problems);
  checkBounds(g, 0, problems);
  if (ask === "least-smallest" && g.to === undefined)
    problems.push("givens.to: least-smallest needs it, the most a number may be");
  if (g.together !== undefined)
    int(g.together, "givens.together", problems, 1, Math.max(1, count - 1));
}

function checkCards(q: Obj, g: Obj, problems: Problems): void {
  oneOf(q.which, ["most", "least"], "question.which", problems);
  oneOf(q.does, doings, "question.does", problems);
  const before = problems.length;
  const digits = list(g.digits, "givens.digits", problems, 3, 6);
  digits.forEach((d, i) => {
    int(d, `givens.digits[${i}]`, problems, 0, 9);
  });
  const places = list(g.places, "givens.places", problems, 2, 2).map((p, i) =>
    int(p, `givens.places[${i}]`, problems, 1, 5),
  );
  const all = places.reduce((a, b) => a + b, 0);
  if (problems.length === before && all !== digits.length)
    problems.push(
      `givens.places: ${places.join(" and ")} digits are not the ${digits.length} cards; every card is used once`,
    );
}

function checkRests(g: Obj, problems: Problems): void {
  const before = problems.length;
  const by = int(g.by, "givens.by", problems, 2, 100);
  const rests = list(g.rests, "givens.rests", problems, 1, 8).map((r, i) =>
    int(r, `givens.rests[${i}]`, problems, 0, largestNumber),
  );
  const does = oneOf(g.does, doings, "givens.does", problems);
  if (problems.length > before) return;
  if (does === "difference" && rests.length !== 2)
    problems.push("givens.rests: a difference is of two numbers, the first less the second");
  else if (rests.length === 1 && does !== "sum")
    problems.push("givens.does: one number alone goes with sum");
  else if (rests.length === 1 && rests[0]! < by)
    problems.push(
      `givens.rests[0]: ${rests[0]} is below givens.by, ${by}, so it is its own remainder`,
    );
}

/** checkTold checks the members and the givens of a question that the statement alone tells. */
export function checkTold({ ask, q }: { ask: ToldAsk; q: Obj }, g: Obj, problems: Problems): void {
  switch (ask) {
    case "written-to":
      int(g.from, "givens.from", problems, 1, largestNumber);
      int(g.count, "givens.count", problems, 1, writtenMost);
      break;
    case "factors-of":
      checkFactors(q, g, problems);
      break;
    case "largest-shared":
    case "first-shared":
      checkShared(ask, q, g, problems);
      break;
    case "least-largest":
    case "most-smallest":
    case "most-largest":
    case "least-smallest":
      checkSpread(ask, g, problems);
      break;
    case "most-count":
    case "fewest-count":
      int(g.sum, "givens.sum", problems, 1, largestNumber);
      checkBounds(g, 0, problems);
      if (ask === "fewest-count" && g.to === undefined)
        problems.push("givens.to: fewest-count needs it, the most a number may be");
      break;
    case "largest-product":
      int(g.count, "givens.count", problems, 2, 4);
      int(g.sum, "givens.sum", problems, 2, 200);
      flagOf(g.different, "givens.different", problems);
      break;
    case "smallest-sum":
      int(g.count, "givens.count", problems, 2, 3);
      int(g.product, "givens.product", problems, 2, largestNumber);
      break;
    case "best-of-cards":
      checkCards(q, g, problems);
      break;
    case "rest-of":
      checkRests(g, problems);
      break;
  }
}

function writtenTo(from: number, count: number): Proof {
  let [number, digits] = [from, String(from).length];
  while (digits < count) digits += String(++number).length;
  if (digits === count) return solved({ number }, []);
  return unsolved(`no number ends at ${count} digits; ${number} ends at ${digits}`, []);
}

/**
 * setsOf lists the sets of numbers with the product, the sum or both, each from its smallest number
 * up, so that no set comes twice. The last number of a set is told by the others.
 */
function* setsOf(g: ToldGivens): Generator<number[]> {
  const from = g.from ?? 1;
  if (from < 1) {
    const { product, sum, count } = g;
    const to = g.to ?? largestNumber;
    const ruled = { different: g.different === true, row: g["in-a-row"] === true };
    for (const set of signedSets({ product: product!, sum, count: count!, from, to, ...ruled }))
      if (!g.prime || set.every(isPrime)) yield set;
    return;
  }
  const to = Math.min(g.to ?? largestNumber, g.product ?? g.sum!);
  const pool: number[] = [];
  for (let n = from; n <= to; n++)
    if ((g.product ?? 0) % n === 0 && (!g.prime || isPrime(n))) pool.push(n);
  const known = new Set(pool);
  const follows = (n: number, last: number | undefined) => {
    if (last === undefined) return true;
    if (g["in-a-row"]) return n === last + 1;
    return g.different ? n > last : n >= last;
  };
  function* walk(set: number[], product?: number, sum?: number): Generator<number[]> {
    const left = g.count! - set.length;
    if (left === 1) {
      const n = product ?? sum!;
      if ((sum === undefined || sum === n) && known.has(n) && follows(n, set.at(-1)))
        yield [...set, n];
      return;
    }
    for (const n of pool) {
      if (n ** left > (product ?? Infinity) || n * left > (sum ?? Infinity)) return;
      if ((product ?? 0) % n !== 0 || !follows(n, set.at(-1))) continue;
      yield* walk(
        [...set, n],
        product === undefined ? undefined : product / n,
        sum === undefined ? undefined : sum - n,
      );
    }
  }
  yield* walk([], g.product, g.sum);
}

const added = (numbers: readonly number[]) => numbers.reduce((a, b) => a + b, 0);
const multiplied = (numbers: readonly number[]) => numbers.reduce((a, b) => a * b, 1);

function factorsOf(want: (typeof wants)[number], g: ToldGivens): Proof {
  const answers = new Set<number>();
  let sets = 0;
  for (const set of setsOf(g)) {
    sets++;
    if (want === "smallest") answers.add(set[0]!);
    else if (want === "largest") answers.add(set.at(-1)!);
    else answers.add(want === "sum" ? added(set) : multiplied(set));
  }
  if (want === "can") return solved({ truth: sets > 0 }, []);
  if (sets === 0) return unsolved("no numbers keep all the givens", []);
  if (want === "ways") return solved({ number: sets }, []);
  const found = [...answers].sort((a, b) => a - b);
  if (found.length === 1) return solved({ number: found[0]! }, []);
  return several(found, `${sets} sets of numbers fit, and their answers differ`, []);
}

/** What a question of a shared number says beside its ask. */
type Shared = { want: (typeof sharedWants)[number]; of?: number };

/**
 * sharedOf is the answer of largest-shared and first-shared. Past the whole numbers a double holds
 * the first shared number is not exact, but every count of it is then far above the largest answer.
 */
function sharedOf(ask: string, q: Shared, numbers: number[]): number {
  const largest = numbers.reduce((a, b) => gcd(a, b), 0);
  const first = numbers.reduce((a, b) => (a / gcd(a, b)) * b, 1);
  const counts = numbers.map((n) => (ask === "largest-shared" ? n / largest : first / n));
  if (q.want === "one") return counts[q.of! - 1]!;
  return q.want === "sum" ? added(counts) : multiplied(counts);
}

/**
 * spreadOf reads some whole numbers with a told sum as a row that starts as low as it may, each
 * number the same as the one before or, when they differ, 1 more: extra is what the sum leaves over
 * that row, to be shared out so that the numbers keep their order, and room how much of it one
 * number takes at the most. Nothing comes back when no numbers fit.
 */
function spreadOf(g: ToldGivens) {
  const [count, step] = [g.count!, g.different ? 1 : 0];
  const from = g.from ?? 1;
  const row = Array.from({ length: count }, (_, i) => from + step * i);
  const extra = g.sum! - added(row);
  const room = (g.to ?? Infinity) - row.at(-1)!;
  return extra < 0 || extra > count * room ? undefined : { row, extra, room };
}

/**
 * evenly shares the extra of a row out as evenly as can be, the larger numbers taking what is over:
 * no numbers of the sum have smaller largest ones, larger smallest ones or a larger product.
 */
function evenly({ row, extra }: { row: number[]; extra: number }): number[] {
  const each = Math.floor(extra / row.length);
  const over = extra % row.length;
  return row.map((n, i) => n + each + (i >= row.length - over ? 1 : 0));
}

/**
 * unevenly gives the extra of a row to its largest numbers, each as much as it takes: no numbers of
 * the sum have larger largest ones or smaller smallest ones.
 */
function unevenly({ row, extra, room }: { row: number[]; extra: number; room: number }): number[] {
  let left = extra;
  return row
    .toReversed()
    .map((n) => {
      const more = Math.min(left, room);
      left -= more;
      return n + more;
    })
    .reverse();
}

function solveSpread(ask: string, g: ToldGivens): Proof {
  const spread = spreadOf(g);
  if (!spread) {
    const to = g.to === undefined ? "up" : `to ${g.to}`;
    return unsolved(
      `no ${g.count} ${g.different ? "different " : ""}whole numbers from ${g.from ?? 1} ${to} add up to ${g.sum}`,
      [],
    );
  }
  const even = ask === "least-largest" || ask === "most-smallest";
  const numbers = even ? evenly(spread) : unevenly(spread);
  const together = g.together ?? 1;
  const ends = ask.endsWith("largest") ? numbers.slice(-together) : numbers.slice(0, together);
  return solved({ number: added(ends) }, []);
}

/** countsOf lists of how many different numbers the sum can be made, the fewest first. */
function countsOf(g: ToldGivens): number[] {
  const counts: number[] = [];
  // The numbers of a row of n from 0 add up to more than the sum once n passes this.
  const most = Math.ceil(Math.sqrt(2 * g.sum!)) + 1;
  for (let count = 1; count <= most; count++)
    if (spreadOf({ ...g, count, different: true })) counts.push(count);
  return counts;
}

function solveCount(ask: string, g: ToldGivens): Proof {
  const counts = countsOf(g);
  const number = ask === "most-count" ? counts.at(-1) : counts[0];
  if (number !== undefined) return solved({ number }, []);
  return unsolved(`no different numbers that the givens allow add up to ${g.sum}`, []);
}

function bestOfCards(
  { which, does }: Extract<EnumerateToldQuestion, { ask: "best-of-cards" }>,
  g: ToldGivens,
): Proof {
  const [first] = g.places as [number, number];
  let best: number | undefined;
  for (const order of permutations(g.digits!)) {
    if (order[0] === 0 || order[first] === 0) continue;
    const [a, b] = [Number(order.slice(0, first).join("")), Number(order.slice(first).join(""))];
    const made = { sum: a + b, product: a * b, difference: Math.abs(a - b) }[does];
    if (best === undefined || (which === "most" ? made > best : made < best)) best = made;
  }
  if (best === undefined) return unsolved("every way to lay the cards starts a number with 0", []);
  return solved({ number: best }, []);
}

function restOf({ by, rests, does }: ToldGivens): number {
  const left = rests!.map((r) => r % by!);
  if (does === "difference") return (left[0]! - left[1]! + by!) % by!;
  const none = does === "sum" ? 0 : 1;
  return left.reduce((a, b) => (does === "sum" ? a + b : a * b) % by!, none);
}

/** solveTold answers a question that the statement alone tells. */
export function solveTold(question: EnumerateToldQuestion, g: ToldGivens): Proof {
  switch (question.ask) {
    case "written-to":
      return writtenTo(g.from!, g.count!);
    case "factors-of":
      return factorsOf(question.want, g);
    case "largest-shared":
    case "first-shared":
      return solved({ number: sharedOf(question.ask, question, g.numbers!) }, []);
    case "least-largest":
    case "most-smallest":
    case "most-largest":
    case "least-smallest":
      return solveSpread(question.ask, g);
    case "most-count":
    case "fewest-count":
      return solveCount(question.ask, g);
    case "largest-product": {
      const spread = spreadOf(g);
      if (spread) return solved({ number: multiplied(evenly(spread)) }, []);
      return unsolved(`${g.sum} is too small a sum for ${g.count} such numbers`, []);
    }
    case "smallest-sum": {
      let least = Infinity;
      for (const set of setsOf(g)) least = Math.min(least, added(set));
      return solved({ number: least }, []);
    }
    case "best-of-cards":
      return bestOfCards(question, g);
    case "rest-of":
      return solved({ number: restOf(g) }, []);
  }
}
