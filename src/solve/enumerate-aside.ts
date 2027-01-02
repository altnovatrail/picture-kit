// The question put-aside of enumerate: some numbers are put aside so that the others fall into heaps
// whose sums or products compare as told.

import { int, list, type Obj, oneOf, type Problems } from "../read.ts";
import {
  type AskedScene,
  type Asking,
  ascending,
  cardReads,
  cardsOf,
  checkCards,
} from "./enumerate-scenes.ts";
import { gcd } from "./equal-lines.ts";
import { type Proof, several, solved, unsolved } from "./proof.ts";

/**
 * The givens of `put-aside`: numbers, 3 to 12 whole numbers from 1 to 1000, which may repeat, left
 * out where a scene shows them; heaps, two to four whole numbers from 1 to 9, how the heaps compare,
 * `[1, 1]` two equal ones, `[1, 3]` the second three times the first; does, "sum" or "product", what
 * of the heaps compares, with "product" every heap 1; aside, how many numbers are put aside, 0 to 3,
 * 1 when it is left out, refused with want fewest.
 */
export type PutAsideGivens = {
  numbers?: number[];
  heaps?: number[];
  does?: "sum" | "product";
  aside?: number;
};

/**
 * `put-aside`: some numbers are put aside, and all the others fall into heaps, none empty, whose sums
 * or products compare as givens.heaps says. want is number, the one put aside; sum, what those put
 * aside add up to; first or last, the total of that heap; fewest, the fewest that must be put aside
 * so that the heaps are possible; or can, whether they are, a truth; the others answer a number. Of
 * 3, 5, 8, 12, 14, 18 and 20 two heaps of one product leave 14 aside; of 13, 15, 18, 20, 24 and 25 a
 * heap and one three times as heavy leave 15, the first heap 25. It reads a scene of line, style row,
 * with 3 to 12 number cards and nothing more, or givens.numbers, never both. Every way to put aside
 * is tried. Where the ways give different answers it is not proved, the ten smallest at most its
 * candidates; where none fits it has no answer, and can is no. It refuses want number with other than
 * one put aside, want sum with none, and fewer numbers than are put aside and heaps need, and proves
 * no total of a heap above 1 000 000.
 */
export type PutAsideQuestion = {
  ask: "put-aside";
  want: "number" | "sum" | "first" | "last" | "fewest" | "can";
};

const wants = ["number", "sum", "first", "last", "fewest", "can"] as const;
const totalMost = 1_000_000;

/** rootOf is the whole number that so many times as a factor makes a number, if there is one. */
function rootOf(n: bigint, times: number): bigint | undefined {
  let [low, high] = [1n, n];
  while (low < high) {
    const middle = (low + high) / 2n;
    if (middle ** BigInt(times) < n) low = middle + 1n;
    else high = middle;
  }
  return low ** BigInt(times) === n ? low : undefined;
}

/** heapsOf gives, for some of the numbers by their bits, the totals of the heaps they fall into, if they do. */
function heapsOf(numbers: readonly number[], heaps: readonly number[], does: "sum" | "product") {
  const none = does === "sum" ? 0n : 1n;
  const totals: bigint[] = [none];
  for (let set = 1; set < 2 ** numbers.length; set++) {
    const at = 31 - Math.clz32(set);
    const rest = totals[set ^ (1 << at)]!;
    totals.push(does === "sum" ? rest + BigInt(numbers[at]!) : rest * BigInt(numbers[at]!));
  }
  // Heaps of 2 and 2 compare as 1 and 1 do, and a total of 18 parts so too.
  const common = heaps.reduce(gcd);
  const shares = BigInt(heaps.reduce((a, b) => a + b, 0) / common);
  const wanted = (set: number): bigint[] | undefined => {
    const all = totals[set]!;
    if (does === "sum")
      return all % shares === 0n
        ? heaps.map((h) => (all / shares) * BigInt(h / common))
        : undefined;
    const each = rootOf(all, heaps.length);
    return each === undefined ? undefined : heaps.map(() => each);
  };
  const fall = (set: number, [first, ...others]: readonly bigint[]): boolean => {
    if (others.length === 0) return set > 0 && totals[set] === first;
    for (let heap = set; heap > 0; heap = (heap - 1) & set)
      if (totals[heap] === first && fall(set ^ heap, others)) return true;
    return false;
  };
  return (set: number): bigint[] | undefined => {
    const each = wanted(set);
    return each && fall(set, each) ? each : undefined;
  };
}

const bits = (set: number): number => {
  let count = 0;
  for (let left = set; left > 0; left &= left - 1) count++;
  return count;
};

/** waysAside gives every way to put so many numbers aside: those put aside, and the heaps' totals. */
function* waysAside(
  numbers: readonly number[],
  { heaps, does }: PutAsideGivens,
  aside: number,
): Generator<{ out: number[]; totals: bigint[] }> {
  const fall = heapsOf(numbers, heaps!, does!);
  const all = 2 ** numbers.length - 1;
  for (let set = 0; set <= all; set++) {
    if (bits(set) !== aside) continue;
    const totals = fall(all ^ set);
    if (totals) yield { out: numbers.filter((_, i) => (set >> i) & 1), totals };
  }
}

function check(q: Obj, g: Obj, scene: AskedScene | undefined, problems: Problems): void {
  const want = oneOf(q.want, wants, "question.want", problems);
  const numbers = checkCards("put-aside", g, "numbers", scene, [3, 12], [1, 1000], problems);
  const heaps = list(g.heaps, "givens.heaps", problems, 2, 4).map((h, i) =>
    int(h, `givens.heaps[${i}]`, problems, 1, 9),
  );
  const before = problems.length;
  const does = oneOf(g.does, ["sum", "product"], "givens.does", problems);
  if (problems.length === before && does === "product" && heaps.some((h) => h !== 1))
    problems.push("givens.heaps: heaps of one product are each 1; only sums are so many times");
  if (want === "fewest") {
    if (g.aside !== undefined)
      problems.push("givens.aside: fewest asks how many are put aside; leave it out");
  } else if (g.aside !== undefined) int(g.aside, "givens.aside", problems, 0, 3);
  if (problems.length > 0) return;
  const aside = want === "fewest" ? 0 : ((g.aside ?? 1) as number);
  if (want === "number" && aside !== 1)
    problems.push(`question.want: number is the one put aside, and givens.aside is ${aside}`);
  if (want === "sum" && aside === 0) problems.push("question.want: sum adds those put aside: none");
  if (numbers.length < aside + heaps.length)
    problems.push(
      `givens.heaps: ${numbers.length} numbers are too few for ${heaps.length} heaps${aside > 0 ? ` with ${aside} put aside` : ""}`,
    );
}

/** fewestAside is how few numbers put aside leave heaps that compare as told. */
function fewestAside(numbers: readonly number[], g: PutAsideGivens): number | undefined {
  for (let aside = 0; aside <= numbers.length - g.heaps!.length; aside++)
    if (!waysAside(numbers, g, aside).next().done) return aside;
  return undefined;
}

function solve(
  { want }: PutAsideQuestion,
  g: PutAsideGivens,
  scene: AskedScene | undefined,
): Proof {
  const numbers = scene?.kind === "line" ? cardsOf(scene) : g.numbers!;
  const reads = cardReads(scene);
  const nothing = "no way to put numbers aside leaves heaps that compare so";
  if (want === "fewest") {
    const number = fewestAside(numbers, g);
    return number === undefined ? unsolved(nothing, reads) : solved({ number }, reads);
  }
  const ways = [...waysAside(numbers, g, g.aside ?? 1)];
  if (want === "can") return solved({ truth: ways.length > 0 }, reads);
  if (ways.length === 0) return unsolved(nothing, reads);
  const found = ascending(
    ways.map(({ out, totals }) => {
      if (want === "first") return Number(totals[0]);
      if (want === "last") return Number(totals.at(-1));
      return out.reduce((a, b) => a + b, 0);
    }),
  );
  if (found.at(-1)! > totalMost) return unsolved(`a heap comes to more than ${totalMost}`, reads);
  if (found.length === 1) return solved({ number: found[0]! }, reads);
  return several(found, `${ways.length} ways to put numbers aside fit, and they differ`, reads);
}

export const putAside: Asking<PutAsideQuestion, PutAsideGivens> = {
  members: ["want"],
  takes: ["numbers", "heaps", "does", "aside"],
  reads: ["line"],
  check,
  solve,
};
