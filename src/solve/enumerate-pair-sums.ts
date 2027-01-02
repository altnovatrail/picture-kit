// The question from-pair-sums of enumerate: a few different numbers, known by the sums of every two
// of them alone, which nobody names.

import { int, list, type Obj, oneOf, type Problems } from "../read.ts";
import { type Asking, added, ascending } from "./enumerate-scenes.ts";
import { type Proof, several, solved, unsolved } from "./proof.ts";
import { flagOf } from "./question.ts";

/**
 * The givens of `from-pair-sums`: count, how many numbers there are, 3 to 5, and how their sums by
 * two are told. Either sums, every one of them — 3 of 3 numbers, 6 of 4, 10 of 5 —, in any order,
 * equal ones as often as they come, each 1 to 2000; or all but one, and lost then true. Or, in the
 * place of sums and lost, total, 3 to 5000, what the numbers add up to, with least and most, the one
 * to three smallest sums and the one to three largest, each list from the outside in: least
 * [15, 19], the smallest first, and most [41, 38], the largest first, no more in both than there are
 * sums.
 */
export type FromPairSumsGivens = {
  count?: number;
  sums?: number[];
  lost?: boolean;
  total?: number;
  least?: number[];
  most?: number[];
};

/**
 * `from-pair-sums`: givens.count different whole numbers from 0 to 1000 are added in every two, and
 * the givens tell the sums without saying whose each is. want is a place, 1 to givens.count, the
 * number at it from the smallest on; "total", what all the numbers add up to; or "lost", the sum
 * that givens.sums leave out. 13, 17, 20, 22, 25, 28, 29, 31, 35 and 40 are the sums of 5, 8, 12, 17
 * and 23. Every set of numbers is found. An answer is a number; it reads no scene. which, most or
 * least, goes with a place alone and asks for the largest or the smallest number that can stand
 * there; without it a place is not proved where sets differ in it, and "total" and "lost" never are
 * where sets differ, the ten smallest values at most the candidates: 12, 15, 19, 21, 25 and 28 come
 * from 3, 9, 12, 16 and from 4, 8, 11, 17. Where no set fits it has no answer. It refuses "lost" where
 * givens.lost is not true, and "total" where givens.total tells it.
 */
export type FromPairSumsQuestion = {
  ask: "from-pair-sums";
  want: number | "total" | "lost";
  which?: "most" | "least";
};

const numberMost = 1000;
const sumMost = 2 * numberMost;
const edgeMost = 3;

/** Found is a set of numbers from its smallest up, and the sum that the givens leave out. */
type Found = { set: readonly number[]; lost?: number };

const sumsBy = (count: number) => (count * (count - 1)) / 2;

const fits = (set: readonly number[]) =>
  set[0]! >= 0 && set.at(-1)! <= numberMost && set.every((n, i) => i === 0 || n > set[i - 1]!);

/**
 * withSums gives every set that has just these sums, all of them, from the smallest up. The smallest
 * two are of the smallest number with the next two; one of the rest is of those two together, and
 * each is tried for it. Then the smallest sum left is always of the smallest number with the next.
 */
function* withSums(sums: readonly number[], count: number): Generator<number[]> {
  const [first, second] = sums as [number, number];
  next: for (const third of new Set(sums.slice(2))) {
    const twice = first + second - third;
    if (twice % 2 !== 0) continue;
    const a = twice / 2;
    const set = [a];
    const left = [...sums];
    for (let n = first - a; ; n = left[0]! - a) {
      for (const before of set) {
        const at = left.indexOf(before + n);
        if (at < 0) continue next;
        left.splice(at, 1);
      }
      set.push(n);
      if (set.length === count) break;
    }
    if (fits(set)) yield set;
  }
}

/** withEnds gives every set of a total whose smallest and largest sums are those told. */
function* withEnds({
  count,
  total,
  least,
  most,
}: Required<FromPairSumsGivens>): Generator<number[]> {
  const [low, high] = [least[0]!, most[0]!];
  for (let a = 0; 2 * a < low; a++)
    for (let e = Math.min(high, numberMost); 2 * e > high; e--) {
      const [b, d] = [low - a, high - e];
      // Of three numbers the middle one stands in both sums; of five one stands in neither.
      if (count === 3 && b !== d) continue;
      const set = { 3: [a, b, e], 4: [a, b, d, e], 5: [a, b, total - low - high, d, e] }[count]!;
      if (!fits(set) || added(set) !== total) continue;
      const sums = set.flatMap((n, i) => set.slice(i + 1).map((m) => n + m));
      sums.sort((x, y) => x - y);
      if (least.every((s, i) => s === sums[i]) && most.every((s, i) => s === sums.at(-1 - i)))
        yield set;
    }
}

/** foundBy gives every set of numbers that the givens allow. */
function* foundBy(g: FromPairSumsGivens): Generator<Found> {
  const count = g.count!;
  if (!g.sums) {
    for (const set of withEnds(g as Required<FromPairSumsGivens>)) yield { set };
    return;
  }
  const inOrder = (sums: readonly number[]) => sums.toSorted((a, b) => a - b);
  if (!g.lost) {
    for (const set of withSums(inOrder(g.sums), count)) yield { set };
    return;
  }
  for (let lost = 1; lost < sumMost; lost++)
    for (const set of withSums(inOrder([...g.sums, lost]), count)) yield { set, lost };
}

/** checkEdge reads some of the smallest or of the largest sums, from the outside in. */
function checkEdge(g: Obj, member: "least" | "most", problems: Problems): number {
  const path = `givens.${member}`;
  const before = problems.length;
  const sums = list(g[member], path, problems, 1, edgeMost).map((s, i) =>
    int(s, `${path}[${i}]`, problems, 1, sumMost),
  );
  if (problems.length > before) return 0;
  const up = member === "least";
  sums.forEach((s, i) => {
    const last = sums[i - 1];
    // The smallest three sums of different numbers always differ, and so do the largest three.
    if (last !== undefined && (up ? s <= last : s >= last))
      problems.push(
        `${path}[${i}]: ${s} must be ${up ? "above" : "below"} ${last}; the sums go from the outside in, and no two of them are equal`,
      );
  });
  return sums.length;
}

function check(q: Obj, g: Obj, _scene: unknown, problems: Problems): void {
  const before = problems.length;
  const count = int(g.count, "givens.count", problems, 3, 5);
  const known = problems.length === before;
  if (typeof q.want === "number") int(q.want, "question.want", problems, 1, known ? count : 5);
  else if (q.want !== "total" && q.want !== "lost")
    problems.push('question.want: must be a place from the smallest number on, "total" or "lost"');
  if (q.which !== undefined) {
    oneOf(q.which, ["most", "least"], "question.which", problems);
    if (typeof q.want !== "number") problems.push("question.which: goes with a place alone");
  }
  flagOf(g.lost, "givens.lost", problems);
  if (q.want === "lost" && g.lost !== true)
    problems.push("question.want: no sum is lost; givens.lost, true, tells that one is left out");
  const all = sumsBy(count);
  if (g.sums === undefined) {
    if (g.lost !== undefined) problems.push("givens.lost: goes with givens.sums alone");
    if (q.want === "total")
      problems.push("question.want: givens.total tells the total; ask for a place");
    int(g.total, "givens.total", problems, 3, 5 * numberMost);
    const told = checkEdge(g, "least", problems) + checkEdge(g, "most", problems);
    if (known && told > all)
      problems.push(`givens.most: ${count} numbers have ${all} sums by two, and ${told} are told`);
    return;
  }
  for (const m of ["total", "least", "most"])
    if (g[m] !== undefined)
      problems.push(`givens.${m}: givens.sums stands in its place; leave it out`);
  const sums = list(g.sums, "givens.sums", problems, 2, 10);
  sums.forEach((s, i) => {
    int(s, `givens.sums[${i}]`, problems, 1, sumMost);
  });
  const need = g.lost === true ? all - 1 : all;
  if (known && Array.isArray(g.sums) && sums.length !== need)
    problems.push(
      `givens.sums: must hold ${need}, ${g.lost === true ? "all but one of" : "all"} the sums by two of ${count} numbers, and ${sums.length} are told`,
    );
}

function solve({ want, which }: FromPairSumsQuestion, g: FromPairSumsGivens): Proof {
  const sets = [...foundBy(g)];
  if (sets.length === 0)
    return unsolved(
      `no ${g.count} different whole numbers from 0 to ${numberMost} have the sums told`,
      [],
    );
  const found = ascending(
    sets.map(({ set, lost }) =>
      want === "total" ? added(set) : want === "lost" ? lost! : set[want - 1]!,
    ),
  );
  if (which) return solved({ number: found.at(which === "most" ? -1 : 0)! }, []);
  if (found.length === 1) return solved({ number: found[0]! }, []);
  return several(found, `${sets.length} sets of numbers fit, and their answers differ`, []);
}

export const fromPairSums: Asking<FromPairSumsQuestion, FromPairSumsGivens> = {
  members: ["want", "which"],
  takes: ["count", "sums", "lost", "total", "least", "most"],
  check,
  solve,
};
