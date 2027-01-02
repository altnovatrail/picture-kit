// Two kinds joined to each other, as children and the books they have read: the lines counted from
// one side are as many as those counted from the other.

import { int, isObj, largestNumber, list, type Obj, oneOf, only, type Problems } from "../read.ts";
import { type Proof, several, solved, unsolved } from "./proof.ts";

const wants = ["first", "second", "all", "lines"] as const;
type Want = (typeof wants)[number];

/** What two-sides asks; GraphQuestion says each. */
export type SidesQuestion = { ask: "two-sides"; want: Want };

/** What the statement tells of two kinds. */
export type SidesGivens = {
  /** To how many of the second kind each of the first is joined, and each of the second to the first. */
  each?: [number, number];
  /** How many there are of the first kind, or of the second. */
  first?: number;
  second?: number;
  /** The least and the most that both kinds are together. */
  all?: [number, number];
  /** How many more the second kind are than the first. */
  more?: number;
};

const facts = ["first", "second", "all", "more"] as const;
const eachMost = 100;
const kindMost = 1000;

/** checkSides checks a question two-sides, which reads no scene. */
export function checkSides(q: Obj, givens: unknown, scene: unknown, problems: Problems): void {
  const want = oneOf(q.want, wants, "question.want", problems);
  if (scene) problems.push("scene: two-sides reads no scene; the statement tells it all");
  if (!isObj(givens)) {
    problems.push(
      'givens: must be an object with each and one or two of first, second, all and more, as {"each": [5, 3], "all": [21, 29]}',
    );
    return;
  }
  only(givens, ["each", ...facts], "givens", problems, "the givens of two-sides");
  list(givens.each, "givens.each", problems, 2, 2).forEach((v, i) => {
    int(v, `givens.each[${i}]`, problems, 1, eachMost);
  });
  const told = facts.filter((f) => givens[f] !== undefined);
  if (told.length < 1 || told.length > 2)
    problems.push(
      `givens: two-sides takes one or two of first, second, all and more, and this tells ${told.length}`,
    );
  for (const f of told) {
    if (f !== "all") int(givens[f], `givens.${f}`, problems, 1, kindMost);
    else {
      const before = problems.length;
      const range = list(givens.all, "givens.all", problems, 2, 2).map((v, i) =>
        int(v, `givens.all[${i}]`, problems, 2, largestNumber),
      );
      if (problems.length === before && range[0]! > range[1]!)
        problems.push("givens.all: must be the least and then the most of both together");
    }
  }
  const exactly = Array.isArray(givens.all) && givens.all[0] === givens.all[1];
  if (told.includes(want as (typeof facts)[number]) && (want !== "all" || exactly))
    problems.push(`question.want: givens.${want} tells it already`);
}

/** solveSides tries every number of lines that both sides share out, and answers where one fits. */
export function solveSides(q: SidesQuestion, givens: SidesGivens): Proof {
  const [fromFirst, fromSecond] = givens.each!;
  const [least, most] = givens.all ?? [2, Number.POSITIVE_INFINITY];
  const found: number[] = [];
  // So many of the first kind are joined to so many of the second by no line twice, and then such
  // lines can always be drawn.
  // No more of the first kind than these fit what the check lets through: they are as the second kind,
  // or as how many more that is, by the numbers of each.
  for (let first = fromSecond; first <= eachMost * kindMost; first++) {
    const lines = first * fromFirst;
    const second = lines / fromSecond;
    if (!Number.isInteger(second) || second < fromFirst) continue;
    const all = first + second;
    if (givens.first !== undefined && first !== givens.first) continue;
    if (givens.second !== undefined && second !== givens.second) continue;
    if (givens.more !== undefined && second - first !== givens.more) continue;
    if (all >= least && all <= most) found.push({ first, second, all, lines }[q.want]);
  }
  if (found.length === 1) return solved({ number: found[0]! }, []);
  return found.length === 0
    ? unsolved("no numbers of the two kinds fit", [])
    : several(found, "more than one number fits", []);
}
