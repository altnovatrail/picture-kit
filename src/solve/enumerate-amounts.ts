// The question amounts of enumerate: a few named whole numbers told by sums and bounds, every set of
// them that keeps what is told.

import {
  int,
  isObj,
  largestNumber,
  list,
  type Obj,
  oneOf,
  only,
  type Problems,
  text,
} from "../read.ts";
import { type Asking, ascending, notTwice } from "./enumerate-scenes.ts";
import { type Proof, several, solved, unsolved } from "./proof.ts";
import { flagOf } from "./question.ts";
import { type Row, someWhole } from "./whole.ts";

/**
 * A fact of `amounts`: times, a whole number from −1000 to 1000 for each of the names, in their order
 * and not all 0, and what the numbers taken so many times add up to, each from −10 000 to 10 000:
 * is, just so much, least, no less, or most, no more, one of the three. With the names moons and
 * stars, `{"times": [-2, 1], "least": 1}` tells that there are more than twice as many stars.
 */
export type AmountFact = { times: number[] } & (
  | { is: number }
  | { least: number }
  | { most: number }
);

/**
 * The givens of `amounts`: names, one to four different words of up to 12 characters, one for each
 * number; facts, one to eight of AmountFact; from, the least that each number may be, 0 or 1, 1 when
 * it is left out; different, true when no two of the numbers are equal.
 */
export type AmountsGivens = {
  names?: string[];
  facts?: AmountFact[];
  from?: number;
  different?: boolean;
};

/**
 * `amounts`: the whole numbers of givens.names keep every one of givens.facts. want is a list of the
 * names, whose numbers are added up; ways, how many different sets of numbers there are, which may be
 * 0; or can, whether there is one, a truth; the others answer a number. which, most or least, goes
 * with a list and asks for the largest or the smallest it can be, left out where one value fits. 13
 * pens and 9 pads for 150 are 14 things, 6 of them pens. It reads no scene. Every set is tried, the
 * facts narrowing each number as the others are set. Without which a list is not proved where sets
 * give it different values, the ten smallest at most its candidates; where no set fits it has no
 * answer. It refuses a fact told twice, facts that leave a number free to pass 10 000, so a
 * smallest one takes a most too, and facts that leave more than 5 000 000 tries, where each
 * narrowing of all the numbers counts as two.
 */
export type AmountsQuestion = {
  ask: "amounts";
  want: string[] | "ways" | "can";
  which?: "most" | "least";
};

const factMost = 1000;
const namesMost = 4;
const triesMost = 5_000_000;
/** How many tries of one set take as long as one narrowing of the numbers by all the facts. */
const narrowing = 2;
const says = ["is", "least", "most"] as const;

/** Bound is a fact with both of its ends, either of them infinite. */
type Bound = { times: readonly number[]; low: number; high: number };

const boundsOf = (facts: readonly AmountFact[]): Bound[] =>
  facts.map((f) => ({
    times: f.times,
    low: "is" in f ? f.is : "least" in f ? f.least : -Infinity,
    high: "is" in f ? f.is : "most" in f ? f.most : Infinity,
  }));

/** Ends are the least and the most that each number may still be. */
type Ends = { low: number[]; high: number[] };

/** Budget is how many tries are left; below 0 the search stops. */
type Budget = { left: number };

/** narrow takes from the ends of every number what no fact allows, again until nothing changes, or tells that none is left. */
function narrow({ low, high }: Ends, facts: readonly Bound[], budget: Budget): boolean {
  for (let changed = true; changed; ) {
    changed = false;
    budget.left -= narrowing;
    if (budget.left < 0) return false;
    for (const fact of facts) {
      const { times } = fact;
      let least = 0;
      let most = 0;
      for (let i = 0; i < times.length; i++) {
        const t = times[i]!;
        least += t * (t > 0 ? low[i]! : high[i]!);
        most += t * (t > 0 ? high[i]! : low[i]!);
      }
      if (least > fact.high || most < fact.low) return false;
      for (let i = 0; i < times.length; i++) {
        const t = times[i]!;
        if (t === 0) continue;
        // What the fact leaves for this number, with the others as small, or as large, as they go.
        const upper = fact.high - least + t * (t > 0 ? low[i]! : high[i]!);
        const lower = fact.low - most + t * (t > 0 ? high[i]! : low[i]!);
        const newLow = Math.ceil((t > 0 ? lower : upper) / t);
        const newHigh = Math.floor((t > 0 ? upper : lower) / t);
        if (newLow > low[i]!) {
          low[i] = newLow;
          changed = true;
        }
        if (newHigh < high[i]!) {
          high[i] = newHigh;
          changed = true;
        }
        if (low[i]! > high[i]!) return false;
      }
    }
  }
  return true;
}

/** How many tries tell whether any whole numbers fit, before every set of them is tried. */
const fewTries = 100_000;

/**
 * someFit tells, exactly and not by every set, whether any numbers keep the facts, with the one of
 * past, if it is named, above the largest number; where it cannot tell, they may.
 */
function someFit(g: AmountsGivens, past?: number): boolean {
  const row = (sign: 1 | -1, times: readonly number[], value: number): Row => ({
    by: times.map((t) => BigInt(sign * t)),
    value: BigInt(sign * value),
  });
  const alone = (i: number) => g.names!.map((_, j) => Number(i === j));
  const equations = g.facts!.flatMap((f) => ("is" in f ? [row(1, f.times, f.is)] : []));
  const bounds = [
    ...g.names!.map((_, i) => row(1, alone(i), i === past ? largestNumber + 1 : (g.from ?? 1))),
    ...g.facts!.flatMap((f) => ("least" in f ? [row(1, f.times, f.least)] : [])),
    ...g.facts!.flatMap((f) => ("most" in f ? [row(-1, f.times, f.most)] : [])),
  ];
  return someWhole(equations, bounds, g.names!.length, fewTries) !== "none";
}

/** setsOf gives every set of numbers that keeps the facts, each as the list it fills anew, until the tries run out. */
function* setsOf(g: AmountsGivens, budget: Budget): Generator<readonly number[]> {
  const facts = boundsOf(g.facts!);
  const allowed = (set: readonly number[]) =>
    !g.different || set.every((n, i) => set.indexOf(n) === i);
  function* walk(ends: Ends): Generator<readonly number[]> {
    if (!narrow(ends, facts, budget)) return;
    const { low, high } = ends;
    const open = low.flatMap((l, i) => (l < high[i]! ? [i] : []));
    if (open.length === 0) {
      if (allowed(low)) yield low;
      return;
    }
    const room = (i: number) => high[i]! - low[i]!;
    const at = open.reduce((a, b) => (room(b) < room(a) ? b : a));
    const set = [...low];
    for (let n = low[at]!; n <= high[at]!; n++) {
      if (open.length === 1) {
        // With the others set, every number between the ends keeps every fact.
        if (--budget.left < 0) return;
        set[at] = n;
        if (allowed(set)) yield set;
        continue;
      }
      const next = { low: [...low], high: [...high] };
      next.low[at] = n;
      next.high[at] = n;
      yield* walk(next);
      if (budget.left < 0) return;
    }
  }
  const count = g.names!.length;
  if (!someFit(g)) return;
  yield* walk({
    low: Array.from({ length: count }, () => g.from ?? 1),
    high: Array.from({ length: count }, () => largestNumber),
  });
}

function checkFacts(value: unknown, names: number, problems: Problems): void {
  list(value, "givens.facts", problems, 1, 8).forEach((f, i) => {
    const path = `givens.facts[${i}]`;
    const told = isObj(f) ? says.filter((m) => f[m] !== undefined) : [];
    if (!isObj(f) || told.length !== 1) {
      problems.push(
        `${path}: must be a fact with one of is, least and most, as {"times": [1, 2], "is": 23}`,
      );
      return;
    }
    only(f, ["times", told[0]!], path, problems, "a fact");
    const before = problems.length;
    const times = list(f.times, `${path}.times`, problems, names, names).map((t, j) =>
      int(t, `${path}.times[${j}]`, problems, -factMost, factMost),
    );
    if (problems.length === before && times.every((t) => t === 0))
      problems.push(`${path}.times: are all 0, so the fact tells nothing`);
    int(f[told[0]!], `${path}.${told[0]}`, problems, -largestNumber, largestNumber);
  });
}

function check(q: Obj, g: Obj, _scene: unknown, problems: Problems): void {
  const names = list(g.names, "givens.names", problems, 1, namesMost);
  names.forEach((n, i) => {
    text(n, `givens.names[${i}]`, problems);
    if (names.indexOf(n) !== i) problems.push(`givens.names[${i}]: ${String(n)} is named twice`);
  });
  if (Array.isArray(q.want)) {
    const want = list(q.want, "question.want", problems, 1, namesMost);
    want.forEach((n, i) => {
      if (!names.includes(n)) problems.push(`question.want[${i}]: must be one of givens.names`);
      else if (want.indexOf(n) !== i)
        problems.push(`question.want[${i}]: ${String(n)} is named twice`);
    });
  } else if (q.want !== "ways" && q.want !== "can")
    problems.push('question.want: must be a list of names, "ways" or "can"');
  if (q.which !== undefined) {
    oneOf(q.which, ["most", "least"], "question.which", problems);
    if (!Array.isArray(q.want)) problems.push("question.which: goes with a list of names alone");
  }
  checkFacts(g.facts, names.length, problems);
  if (g.from !== undefined) int(g.from, "givens.from", problems, 0, 1);
  flagOf(g.different, "givens.different", problems);
  if (problems.length > 0) return;
  notTwice(g.facts as unknown[], "givens.facts", problems);
  if (problems.length > 0) return;
  const told = g as AmountsGivens;
  const past = told.names!.find((_, i) => someFit(told, i));
  if (past !== undefined) {
    problems.push(
      `givens.facts: let ${past} be above ${largestNumber}; tell the most that it may be`,
    );
    return;
  }
  const budget = { left: triesMost };
  const sets = setsOf(told, budget);
  while (!sets.next().done);
  if (budget.left < 0)
    problems.push(
      `givens.facts: leave more than ${triesMost} sets of numbers to try; tell more of them`,
    );
}

function solve({ want, which }: AmountsQuestion, g: AmountsGivens): Proof {
  const at = Array.isArray(want) ? want.map((n) => g.names!.indexOf(n)) : [];
  const values = new Set<number>();
  let ways = 0;
  for (const set of setsOf(g, { left: triesMost })) {
    if (want === "can") return solved({ truth: true }, []);
    ways++;
    values.add(at.reduce((sum, i) => sum + set[i]!, 0));
  }
  if (want === "can") return solved({ truth: false }, []);
  if (want === "ways") return solved({ number: ways }, []);
  if (ways === 0) return unsolved("no numbers keep every fact", []);
  const found = ascending(values);
  if (which) return solved({ number: found.at(which === "most" ? -1 : 0)! }, []);
  if (found.length === 1) return solved({ number: found[0]! }, []);
  return several(found, `${ways} sets of numbers keep every fact, and their answers differ`, []);
}

export const amounts: Asking<AmountsQuestion, AmountsGivens> = {
  members: ["want", "which"],
  takes: ["names", "facts", "from", "different"],
  check,
  solve,
};
