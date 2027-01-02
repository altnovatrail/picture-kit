// The questions of bits that read no scene and ask how often a few answers, or a few rounds, have
// to come: a count that grows as fast as one round lets it, and tests of two answers that name one
// thing.

import { int, isObj, largestNumber, type Obj, only, type Problems } from "../read.ts";
import { type Proof, solved } from "./proof.ts";
import { flagOf } from "./question.ts";

/**
 * The questions about rounds and tests, which the solver of bits answers from the givens alone; they
 * take no scene and no member beside ask, and the answer is a number.
 *
 * - `fewest-rounds`: the fewest rounds in which a count comes from givens `from` to `to`, or past
 *   it. One round makes the count at most `times` times as large and, with `most`, adds at most so
 *   many: pieces laid together and cut once, news that each one who knows tells to one more, and,
 *   backwards, the numbers that questions with yes or no leave. From 1 to 100 by 2 it is 7, from 2 to
 *   60 by 2 it is 5, and from 1 to 20 by 2 with `most` 4 it is 6: 1, 2, 4, 8, 12, 16, 20.
 * - `fewest-tests`: the fewest tests that are sure to name one thing of givens `things`. Every test
 *   answers yes or no, all are planned before the first answer comes, and a test answers yes when the
 *   one thing stands in it. 20 things take 5. With `none` true perhaps none of the things is the one,
 *   and the tests must tell that too: 16 take 5. With `most-on` a thing stands in at most so many
 *   tests: 16 with 2 take 5. With `nights` the tests run so many nights, and a test that has not
 *   answered is used again the next night, so that each answers on one of the nights or never: 16 with
 *   3 nights take 2.
 * - `most-told`: the same turned round: the most things among which givens `tests` are sure to name
 *   the one. 4 tell 16 apart, and 5 with `most-on` 2 tell 16.
 *
 * Nothing is searched: a count grows as fast as it may, and every thing has its own set of answers.
 */
export type RoundsQuestion = { ask: "fewest-rounds" | "fewest-tests" | "most-told" };

/** The givens of fewest-rounds. */
export type RoundsGivens = {
  /** The count at the start, 1 to 10 000. */
  from: number;
  /** The count to come to, more than from and up to 10 000. */
  to: number;
  /** The most one round multiplies the count by. */
  times: 2 | 3;
  /** The most one round adds to the count, 1 to 10 000; left out, there is no such limit. */
  most?: number;
};

/** The givens of fewest-tests, which takes things, and of most-told, which takes tests. */
export type TestsGivens = {
  /** fewest-tests: how many things there are, 2 to 10 000. */
  things?: number;
  /** most-told: how many tests there are, 1 to 10. */
  tests?: number;
  /** Whether perhaps none of the things is the one; left out, one of them is. */
  none?: boolean;
  /** The most tests one thing can stand in, 1 to 5. It does not stand beside nights. */
  "most-on"?: number;
  /** How many nights the tests run, 2 to 4. It does not stand beside most-on. */
  nights?: number;
};

export const roundsAsks = { "fewest-rounds": [], "fewest-tests": [], "most-told": [] } as const;

/** isRounds tells the questions of this file from the others of bits. */
export const isRounds = (ask: string): ask is RoundsQuestion["ask"] =>
  Object.hasOwn(roundsAsks, ask);

const examples: Record<RoundsQuestion["ask"], string> = {
  "fewest-rounds": '{"from": 1, "to": 100, "times": 2}',
  "fewest-tests": '{"things": 20}',
  "most-told": '{"tests": 4}',
};

/** checkRounds lists what is wrong with the givens of a question of this file, and refuses a scene. */
export function checkRounds(
  ask: RoundsQuestion["ask"],
  givens: unknown,
  scene: unknown,
  problems: Problems,
): void {
  if (scene !== undefined) problems.push(`scene: ${ask} reads the givens alone; it takes no scene`);
  if (!isObj(givens)) {
    problems.push(`givens: must be an object, as ${examples[ask]}`);
    return;
  }
  if (ask === "fewest-rounds") checkGrowth(givens, problems);
  else checkTests(ask, givens, problems);
}

function checkGrowth(g: Obj, problems: Problems): void {
  only(g, ["from", "to", "times", "most"], "givens", problems, "the givens of fewest-rounds");
  const before = problems.length;
  const from = int(g.from, "givens.from", problems, 1, largestNumber);
  const to = int(g.to, "givens.to", problems, 1, largestNumber);
  if (problems.length === before && to <= from)
    problems.push(`givens.to: must be more than from, ${from}`);
  int(g.times, "givens.times", problems, 2, 3);
  if (g.most !== undefined) int(g.most, "givens.most", problems, 1, largestNumber);
}

function checkTests(ask: "fewest-tests" | "most-told", g: Obj, problems: Problems): void {
  const of = ask === "fewest-tests" ? "things" : "tests";
  only(g, [of, "none", "most-on", "nights"], "givens", problems, `the givens of ${ask}`);
  if (of === "things") int(g.things, "givens.things", problems, 2, largestNumber);
  else int(g.tests, "givens.tests", problems, 1, 10);
  flagOf(g.none, "givens.none", problems);
  if (g["most-on"] !== undefined) int(g["most-on"], "givens.most-on", problems, 1, 5);
  if (g.nights !== undefined) int(g.nights, "givens.nights", problems, 2, 4);
  if (g["most-on"] !== undefined && g.nights !== undefined)
    problems.push("givens.nights: does not stand beside most-on; give one of them");
}

/** roundsOf is the fewest rounds from a count to another, each round taking all it may. */
function roundsOf({ from, to, times, most }: RoundsGivens): number {
  let rounds = 0;
  for (let count = from; count < to; rounds++)
    count += Math.min(count * (times - 1), most ?? largestNumber);
  return rounds;
}

/**
 * toldBy is how many things so many tests tell apart: one for each set of answers, but the one in
 * which no test answers where that means none of them.
 */
function toldBy(tests: number, g: TestsGivens): number {
  const on = g["most-on"];
  let sets = ((g.nights ?? 1) + 1) ** tests;
  if (on !== undefined) {
    sets = 0;
    // ways is how many sets hold k of the tests.
    for (let k = 0, ways = 1; k <= Math.min(on, tests); k++) {
      sets += ways;
      ways = (ways * (tests - k)) / (k + 1);
    }
  }
  return sets - (g.none ? 1 : 0);
}

/** solveRounds answers a question of this file. */
export function solveRounds(ask: RoundsQuestion["ask"], givens: RoundsGivens | TestsGivens): Proof {
  if (ask === "fewest-rounds") return solved({ number: roundsOf(givens as RoundsGivens) }, []);
  const g = givens as TestsGivens;
  if (ask === "most-told") return solved({ number: toldBy(g.tests!, g) }, []);
  let tests = 1;
  while (toldBy(tests, g) < g.things!) tests++;
  return solved({ number: tests }, []);
}
