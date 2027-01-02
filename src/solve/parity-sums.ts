// Whether whole numbers can give told sums, or differences, of them two at a time, of neighbours
// round a ring, or along rows and columns: what the total must be divisible by, and then every way.

import { int, largestNumber, list, type Obj, oneOf, only, type Problems } from "../read.ts";
import { notTwice } from "./enumerate-scenes.ts";
import { gcd } from "./equal-lines.ts";
import { placesIn } from "./masks.ts";
import { type Proof, solved, unsolved } from "./proof.ts";

const shapes = ["pairs", "ring", "twos", "heaps"] as const;

/** What the statement tells of sums; which stand together is in ParityQuestion. */
export type SumsGivens = {
  /** How many whole numbers are hidden, below 0 too; or the cards 1 to so many, each used once. */
  numbers?: number;
  cards?: number;
  /** What each sum is of: lists of places, from 1 on, or one of the words. */
  of?: (typeof shapes)[number] | number[][];
  /** How many cards a heap holds. */
  size?: number;
  does?: "sum" | "difference";
  /** The sums, in any order; or the first of them, each one more than the one before; or that alone, the first not told. */
  sums?: number[];
  from?: number;
  "in-a-row"?: true;
};

const hidden = { least: 3, most: 12 };
const cards = { least: 4, most: 15 };
const heap = { least: 3, most: 5 };
/** The most steps of a search. */
const stepsMost = 1_000_000;

const sumOf = (ns: readonly number[]) => ns.reduce((sum, v) => sum + v, 0);
const upTo = (count: number) => Array.from({ length: count }, (_, i) => i);

/** groupsOf are the places, from 0 on, that each sum is of. */
function groupsOf(of: SumsGivens["of"], count: number): number[][] {
  if (Array.isArray(of)) return of.map((places) => places.map((p) => p - 1));
  if (of === "ring") return upTo(count).map((i) => [i, (i + 1) % count]);
  if (of === "twos") return upTo(count / 2).map((i) => [2 * i, 2 * i + 1]);
  return upTo(count).flatMap((i) =>
    upTo(count)
      .slice(i + 1)
      .map((j) => [i, j]),
  );
}

// --- the check -------------------------------------------------------------------------------

function checkHeaps(g: Obj, count: number, problems: Problems): void {
  for (const m of ["does", "sums", "from", "in-a-row"])
    if (g[m] !== undefined)
      problems.push(`givens.${m}: in heaps one card is the sum of the others; leave ${m} out`);
  if (g.cards === undefined)
    problems.push("givens.numbers: heaps are of cards, 1 to so many; give cards");
  const size = int(g.size, "givens.size", problems, heap.least, heap.most);
  if (problems.length === 0 && count % size !== 0)
    problems.push(`givens.size: ${count} cards do not fall into heaps of ${size}`);
}

function checkLists(of: unknown, count: number, problems: Problems): void {
  const before = problems.length;
  const lists = list(of, "givens.of", problems, 3, 12);
  lists.forEach((places, i) => {
    const path = `givens.of[${i}]`;
    list(places, path, problems, 1, count).forEach((p, k, all) => {
      int(p, `${path}[${k}]`, problems, 1, count);
      if (all.indexOf(p) < k) problems.push(`${path}[${k}]: ${String(p)} is there already`);
    });
  });
  if (problems.length === before)
    notTwice(
      (lists as number[][]).map((places) => places.toSorted((a, b) => a - b)),
      "givens.of",
      problems,
    );
}

/** checkSums checks a question sums-can-be, which reads no scene. */
export function checkSums(g: Obj, problems: Problems): void {
  only(
    g,
    ["numbers", "cards", "of", "size", "does", "sums", "from", "in-a-row"],
    "givens",
    problems,
    "the givens of sums-can-be",
  );
  if ((g.numbers === undefined) === (g.cards === undefined)) {
    problems.push("givens: must tell one of numbers, how many are hidden, and cards, 1 to so many");
    return;
  }
  const count =
    g.cards === undefined
      ? int(g.numbers, "givens.numbers", problems, hidden.least, hidden.most)
      : int(g.cards, "givens.cards", problems, cards.least, cards.most);
  const before = problems.length;
  if (Array.isArray(g.of)) checkLists(g.of, count, problems);
  else if (typeof g.of !== "string" || !(shapes as readonly string[]).includes(g.of))
    problems.push(
      `givens.of: must be one of ${shapes.join(", ")}, or lists of places, as [[1, 2], [2, 3], [1, 3]]`,
    );
  if (problems.length > before || count === 0) return;
  if (g.of === "heaps") {
    checkHeaps(g, count, problems);
    return;
  }
  if (g.size !== undefined) problems.push("givens.size: only heaps have a size");
  if (g.does !== undefined) {
    const does = oneOf(g.does, ["sum", "difference"], "givens.does", problems);
    if (does === "difference" && Array.isArray(g.of))
      problems.push("givens.does: a difference is of two numbers, of pairs, a ring or twos");
  }
  if (g.of === "twos" && count % 2 === 1)
    problems.push(`givens.of: ${count} numbers do not fall into twos`);
  const told = ["sums", "from", "in-a-row"].filter((m) => g[m] !== undefined);
  if (told.length !== 1)
    problems.push("givens: must tell the sums by one of sums, from and in-a-row");
  if (g.from !== undefined) int(g.from, "givens.from", problems, 0, largestNumber);
  if (g["in-a-row"] !== undefined && g["in-a-row"] !== true)
    problems.push("givens.in-a-row: must be true, or left out");
  if (problems.length > 0 || g.sums === undefined) return;
  const sums = list(g.sums, "givens.sums", problems);
  const wanted = groupsOf(g.of as SumsGivens["of"], count).length;
  if (sums.length !== wanted)
    problems.push(
      `givens.sums: must be ${wanted}, as many as are added, and here are ${sums.length}`,
    );
  sums.forEach((v, i) => {
    int(v, `givens.sums[${i}]`, problems, 0, largestNumber);
  });
}

// --- the sums looked for ---------------------------------------------------------------------

/** Found is whether there are such numbers, or nothing where the search stops first. */
type Found = boolean | undefined;

/** Left are the sums still to be made: take gives one up, if it is there, and give puts it back. */
type Left = { take(v: number): boolean; give(v: number): void };

/** leftOf holds told sums, each so many times, or so many in a row whose first nobody tells. */
function leftOf(sums: readonly number[] | number): Left {
  const count = new Map<number, number>();
  if (typeof sums === "number") {
    // Numbers all different, none further from another than a row of them reaches, make the row.
    return {
      take(v) {
        if ([...count.keys()].some((w) => w === v || Math.abs(w - v) >= sums)) return false;
        count.set(v, 1);
        return true;
      },
      give(v) {
        count.delete(v);
      },
    };
  }
  for (const v of sums) count.set(v, (count.get(v) ?? 0) + 1);
  return {
    take(v) {
      const there = count.get(v) ?? 0;
      if (there > 0) count.set(v, there - 1);
      return there > 0;
    },
    give(v) {
      count.set(v, count.get(v)! + 1);
    },
  };
}

// --- cards, each way tried --------------------------------------------------------------------

/** inTwos tries every way to lay cards in twos, the largest left with each other one in turn. */
function inTwos(count: number, made: (a: number, b: number) => number, left: Left): Found {
  let steps = stepsMost;
  const go = (open: number[]): boolean => {
    const a = open.at(-1);
    if (a === undefined) return true;
    for (const b of open.slice(0, -1)) {
      if (--steps < 0) return false;
      const v = made(a, b);
      if (!left.take(v)) continue;
      if (go(open.filter((c) => c !== a && c !== b))) return true;
      left.give(v);
    }
    return false;
  };
  const found = go(upTo(count).map((i) => i + 1));
  return found || steps >= 0 ? found : undefined;
}

/** inHeaps tries every way to lay cards in heaps, the largest left the sum of some others. */
function inHeaps(count: number, size: number): Found {
  let steps = stepsMost;
  const go = (open: readonly number[]): boolean => {
    const top = open.at(-1);
    if (top === undefined) return true;
    const pick = (from: number, more: number, rest: number, heap: number[]): boolean => {
      if (--steps < 0) return false;
      if (more === 0) return rest === 0 && go(open.filter((c) => c !== top && !heap.includes(c)));
      for (let i = from; i >= 0 && more * open[i]! >= rest; i--)
        if (open[i]! <= rest && pick(i - 1, more - 1, rest - open[i]!, [...heap, open[i]!]))
          return true;
      return false;
    };
    return pick(open.length - 2, size - 1, top, []);
  };
  const found = go(upTo(count).map((i) => i + 1));
  return found || steps >= 0 ? found : undefined;
}

/** atPlaces tries every card at every place, and gives a way up at the first sum that is not among those left. */
function atPlaces(
  count: number,
  groups: readonly number[][],
  made: (held: number[]) => number,
  ring: boolean,
  left: Left,
): Found {
  const order = [...new Set(groups.flat())];
  const ready = order.map((_, k) =>
    groups.filter((places) => Math.max(...places.map((p) => order.indexOf(p))) === k),
  );
  const held: number[] = [];
  let steps = stepsMost;
  const go = (k: number, used: number): boolean => {
    if (k === order.length) return true;
    for (let card = 1; card <= count; card++) {
      // A ring may be turned till the largest card stands at its first place.
      if ((used >> card) & 1 || (ring && k === 0 && card !== count)) continue;
      if (--steps < 0) return false;
      held[order[k]!] = card;
      const taken: number[] = [];
      const fits = ready[k]!.every((places) => {
        const v = made(places.map((p) => held[p]!));
        const there = left.take(v);
        if (there) taken.push(v);
        return there;
      });
      if (fits && go(k + 1, used | (1 << card))) return true;
      for (const v of taken) left.give(v);
    }
    return false;
  };
  const found = go(0, 0);
  return found || steps >= 0 ? found : undefined;
}

// --- hidden numbers ---------------------------------------------------------------------------

/** Rule is what the sums keep, each taken so many times: a sum that by goes into, or that is 0 where by is 0. */
type Rule = { times: number[]; by: number };

/**
 * rulesOf gives the rules that sums of groups of places keep for whole numbers to make them, and
 * that are enough: the table of which sum counts which place is brought by whole steps to one number
 * a row and a column, and each step on the rows is kept. Unknown in a row, the first sum is one
 * number more to be found.
 */
function rulesOf(groups: readonly number[][], count: number, row: boolean): Rule[] {
  const table = groups.map((places) => [
    ...upTo(count).map((p) => (places.includes(p) ? 1 : 0)),
    ...(row ? [-1] : []),
  ]);
  const kept: number[][] = groups.map((_, i) => groups.map((_g, j) => (i === j ? 1 : 0)));
  const wide = table[0]!.length;
  const rules: Rule[] = [];
  for (let t = 0; t < groups.length; t++) {
    for (;;) {
      let at: [number, number] | undefined;
      for (let i = t; i < table.length; i++)
        for (let j = t; j < wide; j++)
          if (
            table[i]![j] !== 0 &&
            (!at || Math.abs(table[i]![j]!) < Math.abs(table[at[0]]![at[1]]!))
          )
            at = [i, j];
      if (!at) break;
      const [i, j] = at;
      [table[t], table[i]] = [table[i]!, table[t]!];
      [kept[t], kept[i]] = [kept[i]!, kept[t]!];
      for (const line of table) [line[t], line[j]] = [line[j]!, line[t]!];
      const lead = table[t]![t]!;
      let clear = true;
      for (let k = t + 1; k < table.length; k++) {
        const by = Math.trunc(table[k]![t]! / lead);
        table[k] = table[k]!.map((v, c) => v - by * table[t]![c]!);
        kept[k] = kept[k]!.map((v, c) => v - by * kept[t]![c]!);
        clear &&= table[k]![t] === 0;
      }
      for (let c = t + 1; c < wide; c++) {
        const by = Math.trunc(table[t]![c]! / lead);
        for (const line of table) line[c]! -= by * line[t]!;
        clear &&= table[t]![c] === 0;
      }
      if (clear) break;
    }
    const by = Math.abs(table[t]![t] ?? 0);
    if (by !== 1) rules.push({ times: kept[t]!, by });
  }
  return rules;
}

/** ruled tries every order of the sums by the rules; sums taken alike by every rule stand in one order alone. */
function ruled(rules: readonly Rule[], sums: readonly number[]): Found {
  const keyOf = (i: number) => rules.map((r) => r.times[i]).join();
  const order = sums
    .map((_, i) => i)
    .sort((a, b) => (keyOf(a) < keyOf(b) ? -1 : keyOf(a) > keyOf(b) ? 1 : a - b));
  let steps = stepsMost;
  const go = (k: number, open: number, last: number, made: readonly number[]): boolean => {
    if (k === order.length)
      return rules.every((r, n) => (r.by === 0 ? made[n] === 0 : made[n]! % r.by === 0));
    const alike = k > 0 && keyOf(order[k]!) === keyOf(order[k - 1]!);
    for (const i of placesIn(open)) {
      if (alike && i < last) continue;
      if (--steps < 0) return false;
      const next = made.map((v, n) => v + rules[n]!.times[order[k]!]! * sums[i]!);
      if (go(k + 1, open & ~(1 << i), i, next)) return true;
    }
    return false;
  };
  const found =
    rules.length === 0 ||
    go(
      0,
      2 ** sums.length - 1,
      -1,
      rules.map(() => 0),
    );
  return found || steps >= 0 ? found : undefined;
}

/** without is a list with the values taken out, each once, or nothing where one is not there. */
function without(from: readonly number[], values: readonly number[]): number[] | undefined {
  const left = [...from];
  for (const v of values) {
    const at = left.indexOf(v);
    if (at < 0) return undefined;
    left.splice(at, 1);
  }
  return left;
}

/**
 * bySmallest finds numbers from the sums of every two of them: the two smallest sums are of the
 * smallest number and the next two, whose own sum is one of the others; then the smallest sum left
 * is always of the smallest number and a new one.
 */
function bySmallest(count: number, sums: readonly number[]): boolean {
  const sorted = sums.toSorted((a, b) => a - b);
  const [one, two, ...others] = sorted;
  return [...new Set(others)].some((three) => {
    const least = (one! + two! - three) / 2;
    const found = [least, one! - least, two! - least];
    let left = Number.isInteger(least) ? without(sorted, [one!, two!, three]) : undefined;
    while (left && found.length < count) {
      const next = left[0]! - least;
      left = without(
        left,
        found.map((v) => v + next),
      );
      found.push(next);
    }
    return left !== undefined;
  });
}

/** byLargest finds points on a line from how far every two are apart: the furthest left is always from one of the two ends. */
function byLargest(count: number, apart: readonly number[]): Found {
  const sorted = apart.toSorted((a, b) => a - b);
  const wide = sorted.at(-1)!;
  let steps = stepsMost;
  const go = (points: readonly number[], left: readonly number[]): boolean => {
    if (points.length === count) return true;
    for (const at of new Set([left.at(-1)!, wide - left.at(-1)!])) {
      if (--steps < 0) return false;
      const rest = without(
        left,
        points.map((p) => Math.abs(p - at)),
      );
      if (rest && go([...points, at], rest)) return true;
    }
    return false;
  };
  const found = go([0, wide], sorted.slice(0, -1));
  return found || steps >= 0 ? found : undefined;
}

/** comeBack tells whether steps so long, each up or down, lead back to the start: then they go round a ring. */
function comeBack(steps: readonly number[]): boolean {
  let at = new Set([0]);
  for (const step of steps) at = new Set([...at].flatMap((v) => [v + step, v - step]));
  return at.has(0);
}

/** differ tells whether hidden numbers differ so, two at a time or round a ring. */
function differ(of: SumsGivens["of"], count: number, apart: readonly number[]): Found {
  if (of === "pairs") return byLargest(count, apart);
  return of === "twos" || comeBack(apart);
}

// --- the answer ------------------------------------------------------------------------------

/**
 * totalFits tells whether the total of all sums can be as it is. Cards are known one and all: where
 * every place is added as often as every other, the total is that many times all the cards, and
 * else it leaves the rest that goes with what the counts differ by. Hidden numbers give any total
 * that what goes into every count goes into. A difference is odd or even as the sum is.
 */
function totalFits(
  g: SumsGivens,
  groups: readonly number[][],
  count: number,
  total: number,
): boolean {
  const added = upTo(count).map((p) => groups.filter((places) => places.includes(p)).length);
  const odd = g.does === "difference" ? 2 : 0;
  if (g.cards === undefined) return total % added.reduce((all, k) => gcd(all, k), odd) === 0;
  const by = added.reduce((all, k) => gcd(all, k - added[0]!), odd);
  const off = total - added[0]! * ((count * (count + 1)) / 2);
  return by === 0 ? off === 0 : off % by === 0;
}

/** searched tries every way for the sums, or for so many in a row whose first nobody tells. */
function searched(
  g: SumsGivens,
  groups: readonly number[][],
  count: number,
  sums?: number[],
): Found {
  const apart = g.does === "difference";
  if (g.cards !== undefined) {
    const made = ([a, b]: number[]) => (apart ? Math.abs(a! - b!) : a! + b!);
    const left = leftOf(sums ?? groups.length);
    if (g.of === "twos") return inTwos(count, (a, b) => made([a, b]), left);
    // Every two cards are added, wherever they lie, so that one way is all.
    if (g.of === "pairs") return groups.every(([a, b]) => left.take(made([a! + 1, b! + 1])));
    return atPlaces(count, groups, apart ? made : sumOf, g.of === "ring", left);
  }
  if (sums) {
    if (apart) return differ(g.of, count, sums);
    if (g.of === "pairs") return bySmallest(count, sums);
    return ruled(rulesOf(groups, count, false), sums);
  }
  const row = upTo(groups.length);
  if (!apart && g.of !== "pairs") return ruled(rulesOf(groups, count, true), row);
  // Two more in every sum is one more in every number, so the first sum may be 0 or 1. The largest
  // of differences two at a time is two others together, and steps that lead round a ring from a
  // first one larger than all they grow by lead round it from any: no larger first need be tried.
  const firsts = apart ? sumOf(row) + 1 : 2;
  const found = upTo(firsts).map((first) => {
    const from = row.map((k) => first + k);
    return apart ? differ(g.of, count, from) : bySmallest(count, from);
  });
  return found.includes(true) || (found.includes(undefined) ? undefined : false);
}

/** solveSums answers a question checkSums passed. */
export function solveSums(g: SumsGivens): Proof {
  const count = g.cards ?? g.numbers!;
  if (g.of === "heaps") return tell(inHeaps(count, g.size!));
  const groups = groupsOf(g.of, count);
  const sums = g.sums ?? (g.from === undefined ? undefined : groups.map((_, i) => g.from! + i));
  if (sums && !totalFits(g, groups, count, sumOf(sums))) return tell(false);
  return tell(searched(g, groups, count, sums));
}

const tell = (found: Found): Proof =>
  found === undefined
    ? unsolved(`the search stops at ${stepsMost} steps`, [])
    : solved({ truth: found }, []);
