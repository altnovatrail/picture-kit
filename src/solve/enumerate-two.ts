// The question two-numbers of enumerate: two whole numbers that keep one equality, with their
// product or their squares in it.

import { int, isObj, largestNumber, list, type Obj, oneOf, only, type Problems } from "../read.ts";
import { type Asking, ascending } from "./enumerate-scenes.ts";
import { type Proof, several, solved, unsolved } from "./proof.ts";

/** A term of an equality of two numbers: times, a whole number from −100 to 100, not 0, of x and of y each taken as a factor 0 to 2 times, together once or twice: `{"times": 2, "x": 1, "y": 1}` is 2 × x × y. */
export type TwoNumbersTerm = { times: number; x: number; y: number };

/**
 * The givens of `two-numbers`: terms, one to six terms (TwoNumbersTerm) that added make total, 0 to
 * 10 000; from and to, the least and the most that both numbers may be, each 1 to 10 000, 1 and
 * 10 000 when they are left out, to not below from; order, how the two stand, left out where the
 * statement tells nothing of it: "x-larger", x above y; "not-smaller", x not below y; "different".
 */
export type TwoNumbersGivens = {
  terms?: TwoNumbersTerm[];
  total?: number;
  from?: number;
  to?: number;
  order?: "x-larger" | "not-smaller" | "different";
};

/**
 * `two-numbers`: two whole numbers, x and y, keep the equality of givens.terms and givens.total: want
 * is x, y, their sum, their product, their difference, the larger less the smaller, or ways, how many
 * pairs of an x and a y there are; which, most or least, the largest or the smallest of these, left
 * out where one value fits and refused with ways. x × y + x + y = 54 with x larger gives 10 and 4; x × x + 16 × x − y × y = 0
 * two pairs, the larger x 9. Every x is tried, and y is found from it. It reads no scene; an answer is
 * a number. With no which it is not proved where pairs give different values, the ten smallest at most
 * its candidates, and where no pair fits it has no answer, ways neither. It refuses terms that, put
 * together, hold no x or no y, and, with no givens.to, an equality that a pair with a number from
 * 10 001 to 100 000 keeps too: give to, the most that the statement allows.
 */
export type TwoNumbersQuestion = {
  ask: "two-numbers";
  want: "x" | "y" | "sum" | "difference" | "product" | "ways";
  which?: "most" | "least";
};

const wants = ["x", "y", "sum", "difference", "product", "ways"] as const;
const orders = ["x-larger", "not-smaller", "different"] as const;
/** How far pairs above the largest number are looked for, where the givens set no end. */
const beyond = 100_000;

type Pair = readonly [x: number, y: number];

/** together adds like terms up: how many times x is taken p times and y q times, at [p][q]. */
function together(terms: readonly TwoNumbersTerm[]): number[][] {
  const out = [0, 1, 2].map(() => [0, 0, 0]);
  for (const { times, x, y } of terms) out[x]![y]! += times;
  return out;
}

const inOrder = (order: TwoNumbersGivens["order"], [x, y]: Pair) =>
  order === undefined ||
  (order === "x-larger" ? x > y : order === "not-smaller" ? x >= y : x !== y);

/** pairsOf gives the pairs of numbers of a range that keep the equality, by x from the least. */
function* pairsOf(g: TwoNumbersGivens, from: number, to: number): Generator<Pair> {
  const many = together(g.terms!);
  for (let x = from; x <= to; x++) {
    const square = many[0]![2]!;
    const once = many[0]![1]! + many[1]![1]! * x;
    const rest = many[1]![0]! * x + many[2]![0]! * x * x - g.total!;
    const fits = (y: number) =>
      y >= from && y <= to && square * y * y + once * y + rest === 0 && inOrder(g.order, [x, y]);
    if (square === 0 && once === 0) {
      if (rest === 0) for (let y = from; y <= to; y++) if (fits(y)) yield [x, y];
      continue;
    }
    // A root in doubles may be a little off, so the whole numbers beside it are put in and tried.
    const spread = Math.sqrt(Math.max(0, once * once - 4 * square * rest));
    const roots =
      square === 0
        ? [-rest / once]
        : [(-once - spread) / (2 * square), (-once + spread) / (2 * square)];
    const near = roots.flatMap((r) => [-2, -1, 0, 1, 2].map((d) => Math.round(r) + d));
    for (const y of ascending(near)) if (fits(y)) yield [x, y];
  }
}

function checkTerms(value: unknown, problems: Problems): void {
  const before = problems.length;
  const terms = list(value, "givens.terms", problems, 1, 6);
  terms.forEach((t, i) => {
    const path = `givens.terms[${i}]`;
    if (!isObj(t)) {
      problems.push(`${path}: must be a term, as {"times": 2, "x": 1, "y": 1}`);
      return;
    }
    only(t, ["times", "x", "y"], path, problems, "a term");
    const start = problems.length;
    if (int(t.times, `${path}.times`, problems, -100, 100) === 0)
      problems.push(`${path}.times: must not be 0`);
    const powers = int(t.x, `${path}.x`, problems, 0, 2) + int(t.y, `${path}.y`, problems, 0, 2);
    if (problems.length === start && (powers === 0 || powers > 2))
      problems.push(`${path}: takes x and y as a factor once or twice together, not ${powers}`);
  });
  if (problems.length > before) return;
  const many = together(terms as TwoNumbersTerm[]);
  const holds = {
    x: many[1]!.some((n) => n !== 0) || many[2]![0] !== 0,
    y: many.some((row) => row[1] !== 0 || row[2] !== 0),
  };
  for (const one of ["x", "y"] as const)
    if (!holds[one]) problems.push(`givens.terms: put together, hold no ${one}`);
}

function check(q: Obj, g: Obj, _scene: unknown, problems: Problems): void {
  const want = oneOf(q.want, wants, "question.want", problems);
  if (q.which !== undefined) {
    oneOf(q.which, ["most", "least"], "question.which", problems);
    if (want === "ways") problems.push("question.which: ways counts the pairs; leave it out");
  }
  checkTerms(g.terms, problems);
  int(g.total, "givens.total", problems, 0, largestNumber);
  const before = problems.length;
  const from = g.from === undefined ? 1 : int(g.from, "givens.from", problems, 1, largestNumber);
  const to =
    g.to === undefined ? largestNumber : int(g.to, "givens.to", problems, 1, largestNumber);
  if (problems.length === before && to < from)
    problems.push(`givens.to: ${to} is below the least a number may be, ${from}`);
  if (g.order !== undefined) oneOf(g.order, orders, "givens.order", problems);
  if (problems.length > 0 || g.to !== undefined) return;
  for (const [x, y] of pairsOf(g as TwoNumbersGivens, from, beyond))
    if (Math.max(x, y) > largestNumber) {
      problems.push(
        `givens.to: x ${x} and y ${y} keep the equality too; tell the most that the numbers may be`,
      );
      return;
    }
}

const answerOf = (want: TwoNumbersQuestion["want"], [x, y]: Pair): number => {
  if (want === "x") return x;
  if (want === "y") return y;
  if (want === "sum") return x + y;
  return want === "product" ? x * y : Math.abs(x - y);
};

function solve({ want, which }: TwoNumbersQuestion, g: TwoNumbersGivens): Proof {
  const pairs = [...pairsOf(g, g.from ?? 1, g.to ?? largestNumber)];
  if (pairs.length === 0) return unsolved("no two numbers keep the equality", []);
  if (want === "ways") return solved({ number: pairs.length }, []);
  const found = ascending(pairs.map((p) => answerOf(want, p)));
  if (which) return solved({ number: found.at(which === "most" ? -1 : 0)! }, []);
  if (found.length === 1) return solved({ number: found[0]! }, []);
  return several(found, `${pairs.length} pairs keep the equality, and their answers differ`, []);
}

export const twoNumbers: Asking<TwoNumbersQuestion, TwoNumbersGivens> = {
  members: ["want", "which"],
  takes: ["terms", "total", "from", "to", "order"],
  check,
  solve,
};
