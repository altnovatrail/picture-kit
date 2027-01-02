// The question from-parts of the solver of decimals: one or two numbers from equalities of the number,
// of its whole part and of its tail, the digits after the point.

import { add, type Rat, rat } from "../kinds/exact.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems } from "../read.ts";
import { answerIn, decimalForm, decimalIn, settleIn } from "./decimals-read.ts";
import { notTwice } from "./enumerate-scenes.ts";
import { type Proof, solved, unsolved } from "./proof.ts";

/** So many times a number, its whole part or its tail: see FromPartsQuestion. */
export type PartTerm = {
  times?: number;
  part: "number" | "whole" | "tail";
  of?: "x" | "y";
  move?: number;
};

/** The givens of `from-parts` of DecimalsQuestion, which says what each is. */
export type FromPartsGivens = { facts?: { terms: PartTerm[]; is: string }[]; to?: number };

/**
 * `from-parts`: one number x, or two, x and y, 0 or more, each a whole part and a tail, which is 0 or
 * more and below 1: 4.8 is 4 and 0.8. Equalities tell of them. `want` is "x", "y" or "both", x and y
 * added up; "all", every x that fits added up, for facts of x alone; or "count", how many numbers fit,
 * or how many pairs of x and y, which may be 0. Where several numbers fit as x, y or both, `which` says
 * "least" or "most"; left out, one alone is proved. It reads no scene, and refuses one.
 *
 * Givens: `facts`, one or two of {"terms": [{"times": 5, "part": "number"}, {"times": -2, "part":
 * "whole"}], "is": "30.5"}: 1 to 4 terms which make `is`, a text, together. A term is `times`, -100 to
 * 100 and not 0, 1 when it is left out, of a `part`, "number", "whole" or "tail", `of` "x", which may be
 * left out, or "y"; and, of a number alone, `move`, how many places its point is moved to the right, -2
 * to 2, to the left below 0. `to`, 1 to 1000, the largest the numbers may be; left out it is 100, and
 * where numbers from there to 1000 fit too there is no answer, for then the statement must tell it.
 *
 * 5 numbers less 2 whole parts are 30.5: 9.7 and 10.1, 19.8 together. A whole part is 5 tails: 0, 1.2,
 * 2.4, 3.6 or 4.8. x and the whole part of y make 8.8, y and the whole part of x 8.7: both make
 * 9.5. Every whole part is tried and the tails are worked out, so refused are facts that leave a
 * tail free, a fact told twice; and a fact of y where none names x. Not proved where several
 * numbers fit and which is left out, the ten smallest its candidates; no answer where none fits,
 * but for "count".
 */
export type FromPartsQuestion = {
  ask: "from-parts";
  want: "x" | "y" | "both" | "all" | "count";
  which?: "least" | "most";
};

const factsMost = 2;
const termsMost = 4;
const timesMost = 100;
const moveMost = 2;
const toMost = 1000;
const toUntold = 100;
/** The most pairs of numbers that are laid out. */
const pairsMost = 100_000;
/** What makes every coefficient whole: two places of a move, and four digits of a told number. */
const unit = 10_000n;

/** A fact by what it takes of each tail and each whole part, and what these make, in whole numbers. */
type Line = { tails: [bigint, bigint]; wholes: [bigint, bigint]; is: bigint };

/** lineOf adds up the terms of a fact. */
function lineOf({ terms, is }: { terms: PartTerm[]; is: string }): Line {
  const told = decimalIn(is)!;
  const out: Line = { tails: [0n, 0n], wholes: [0n, 0n], is: (told.n * unit) / told.d };
  for (const { times = 1, part, of = "x", move = 0 } of terms) {
    const by = (BigInt(times) * unit * 10n ** BigInt(move + moveMost)) / 10n ** BigInt(moveMost);
    const at = of === "x" ? 0 : 1;
    if (part !== "whole") out.tails[at] += by;
    if (part !== "tail") out.wholes[at] += by;
  }
  return out;
}

const names = (facts: readonly { terms: PartTerm[] }[], name: "x" | "y") =>
  facts.some(({ terms }) => terms.some((t) => (t.of ?? "x") === name));
const cross = (a: readonly [bigint, bigint], b: readonly [bigint, bigint]) =>
  a[0] * b[1] - a[1] * b[0];

function checkTerm(term: unknown, path: string, problems: Problems): void {
  if (!isObj(term)) {
    problems.push(`${path}: must be a term, as {"times": 5, "part": "tail"}`);
    return;
  }
  only(term, ["times", "part", "of", "move"], path, problems, "a term");
  const part = oneOf(term.part, ["number", "whole", "tail"], `${path}.part`, problems);
  if (term.of !== undefined) oneOf(term.of, ["x", "y"], `${path}.of`, problems);
  if (term.times !== undefined) {
    int(term.times, `${path}.times`, problems, -timesMost, timesMost);
    if (term.times === 0) problems.push(`${path}.times: 0 times a number is nothing of it`);
  }
  if (term.move === undefined) return;
  int(term.move, `${path}.move`, problems, -moveMost, moveMost);
  if (part !== "number") problems.push(`${path}.move: the point of a number is moved, of no part`);
}

/** checkFromParts checks the members and the givens of from-parts. */
export function checkFromParts(q: Obj, g: Obj, problems: Problems): void {
  const before = problems.length;
  const want = oneOf(q.want, ["x", "y", "both", "all", "count"], "question.want", problems);
  if (q.which !== undefined) {
    oneOf(q.which, ["least", "most"], "question.which", problems);
    if (want === "all" || want === "count")
      problems.push(`question.which: "${want}" is about every number that fits; leave which out`);
  }
  if (g.to !== undefined) int(g.to, "givens.to", problems, 1, toMost);
  list(g.facts, "givens.facts", problems, 1, factsMost).forEach((fact, i) => {
    const path = `givens.facts[${i}]`;
    if (!isObj(fact)) {
      problems.push(`${path}: must be a fact, as {"terms": [{"part": "number"}], "is": "30.5"}`);
      return;
    }
    only(fact, ["terms", "is"], path, problems, "a fact");
    if (!decimalIn(fact.is)) problems.push(`${path}.is: must be ${decimalForm}`);
    list(fact.terms, `${path}.terms`, problems, 1, termsMost).forEach((term, j) => {
      checkTerm(term, `${path}.terms[${j}]`, problems);
    });
  });
  if (problems.length > before) return;
  const facts = (g as FromPartsGivens).facts!;
  notTwice(facts, "givens.facts", problems);
  const two = names(facts, "y");
  if (!names(facts, "x")) problems.push("givens.facts: name the number x; y is the second of two");
  if (!two && (want === "y" || want === "both"))
    problems.push(`question.want: "${want}" is of two numbers, and no fact names y`);
  if (two && want === "all")
    problems.push('question.want: "all" adds up the numbers x alone, and the facts name y');
  if (problems.length > before) return;
  const lines = facts.map(lineOf);
  const fixed = two
    ? lines.length === 2 && cross(lines[0]!.tails, lines[1]!.tails) !== 0n
    : lines.some((l) => l.tails[0] !== 0n);
  if (!fixed)
    problems.push(
      `givens.facts: they leave ${two ? "the tails of the two numbers" : "the tail of the number"} free`,
    );
}

/** Pair is a number that fits, or two. */
type Pair = { x: Rat; y?: Rat };

/** aloneFits are the numbers x up to a bound that keep every fact of x alone. */
function aloneFits(lines: readonly Line[], to: bigint): Pair[] {
  const out: Pair[] = [];
  const by = lines.find((l) => l.tails[0] !== 0n)!;
  for (let w = 0n; w <= to; w++) {
    const tail = rat(by.is - by.wholes[0] * w, by.tails[0]);
    if (tail.n < 0n || tail.n >= tail.d || (w === to && tail.n !== 0n)) continue;
    if (lines.every((l) => l.tails[0] * tail.n === (l.is - l.wholes[0] * w) * tail.d))
      out.push({ x: add(rat(w), tail) });
  }
  return out;
}

const floor = (n: bigint, d: bigint) => n / d - (n % d !== 0n && n < 0n !== d < 0n ? 1n : 0n);

/** pairsFits are the pairs up to a bound that keep both facts; nothing where they are too many. */
function pairsFits(lines: readonly Line[], to: bigint): Pair[] | undefined {
  const out: Pair[] = [];
  const [a, b] = lines as [Line, Line];
  let all = cross(a.tails, b.tails);
  // By the two facts each tail is a whole number over all, which is made above 0.
  const turn = all < 0n ? -1n : 1n;
  all *= turn;
  for (let w = 0n; w <= to; w++) {
    const left = [a, b].map((l) => l.is - l.wholes[0] * w) as [bigint, bigint];
    /** What a tail is by the second whole part: so much, and so much more for each one of it. */
    const tails = [
      [b.tails[1], -a.tails[1]],
      [-b.tails[0], a.tails[0]],
    ].map(([p, q]) => ({
      none: turn * (p! * left[0] + q! * left[1]),
      each: -turn * (p! * a.wholes[1] + q! * b.wholes[1]),
    }));
    let [low, high] = [0n, to];
    for (const { none, each } of tails) {
      // 0 <= none + each v <= all - 1.
      if (each === 0n) {
        if (none < 0n || none >= all) high = -1n;
        continue;
      }
      const [from, till] = each > 0n ? [-none, all - 1n - none] : [none - all + 1n, none];
      const by = each > 0n ? each : -each;
      const first = -floor(-from, by);
      const last = floor(till, by);
      if (first > low) low = first;
      if (last < high) high = last;
    }
    for (let v = low; v <= high; v++) {
      const [s, t] = tails.map(({ none, each }) => rat(none + each * v, all)) as [Rat, Rat];
      if ((w === to && s.n !== 0n) || (v === to && t.n !== 0n)) continue;
      out.push({ x: add(rat(w), s), y: add(rat(v), t) });
      if (out.length > pairsMost) return undefined;
    }
  }
  return out;
}

/** solveFromParts tries every whole part, and works the tails out from the facts. */
export function solveFromParts({ want, which }: FromPartsQuestion, g: FromPartsGivens): Proof {
  const lines = g.facts!.map(lineOf);
  const to = g.to ?? toMost;
  const fits = names(g.facts!, "y") ? pairsFits(lines, BigInt(to)) : aloneFits(lines, BigInt(to));
  if (!fits) return unsolved(`more than ${pairsMost} pairs of numbers fit`, []);
  const above = (v: Rat | undefined) => v !== undefined && v.n > BigInt(toUntold) * v.d;
  if (g.to === undefined && fits.some(({ x, y }) => above(x) || above(y)))
    return unsolved(`numbers above ${toUntold} fit too; tell the largest they may be`, []);
  if (want === "count") return solved({ number: fits.length }, []);
  const none = "no number fits the facts";
  if (want === "all" && fits.length > 0) return answerIn(fits.map(({ x }) => x).reduce(add));
  const values = fits.map(({ x, y }) => (want === "y" ? y! : want === "both" ? add(x, y!) : x));
  return settleIn(values, which, none, `several numbers fit as ${want}`);
}
