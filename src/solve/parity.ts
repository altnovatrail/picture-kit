import { int, isObj, largestNumber, only, type Problems } from "../read.ts";
import { type Proof, type Solver, solved } from "./proof.ts";
import { askOf } from "./question.ts";

/**
 * The question of two kinds that take turns all the way round a ring — red
 * and blue plates round a table —, which the statement tells in words and no
 * scene draws.
 *
 * - `ring-size`: how many places the ring has, a number. Round a ring that
 *   closes, the place before the first of one kind holds the other kind, so
 *   each place of one kind has a place of the other kind of its own: the two
 *   kinds are as many, and the ring holds twice the count the statement gives.
 *
 * Its givens are `count`, how many places hold one of the two kinds, 1 to
 * 5000, so that the ring holds 10 000 places at most.
 */
export type ParityQuestion = { ask: "ring-size" };

export type ParityGivens = { count: number };

const members = { "ring-size": [] } as const;

function check(question: unknown, givens: unknown): string[] {
  const problems: Problems = [];
  askOf(question, members, problems);
  if (!isObj(givens)) {
    problems.push('givens: must be an object with count, as {"count": 7}');
    return problems;
  }
  only(givens, ["count"], "givens", problems, "the givens of ring-size");
  int(givens.count, "givens.count", problems, 1, largestNumber / 2);
  return problems;
}

function solve(_scene: undefined, _question: ParityQuestion, givens: ParityGivens): Proof {
  return solved({ number: 2 * givens.count }, []);
}

/** paritySolver answers from the statement alone, so it reads no scene: the questions of ParityQuestion. */
export const paritySolver: Solver<undefined, ParityQuestion, ParityGivens> = {
  name: "parity",
  kinds: [],
  questions: Object.keys(members),
  check,
  facts: () => [],
  solve,
};
