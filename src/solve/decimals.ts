import type { GridScene } from "../kinds/grid.ts";
import { isObj, only, type Problems } from "../read.ts";
import {
  checkEndlessValue,
  type EndlessValueGivens,
  type EndlessValueQuestion,
  solveEndlessValue,
} from "./decimals-endless.ts";
import {
  checkFromMean,
  type FromMeanGivens,
  type FromMeanQuestion,
  fromMeanTakes,
  solveFromMean,
} from "./decimals-mean.ts";
import {
  checkFromParts,
  type FromPartsGivens,
  type FromPartsQuestion,
  solveFromParts,
} from "./decimals-parts.ts";
import { gridSolver } from "./grid.ts";
import type { Offered, Proof, Solver } from "./proof.ts";
import { askOf } from "./question.ts";
import { checkAmounts } from "./written.ts";

/**
 * The questions of numbers with a decimal point, worked out in fractions and never rounded. The
 * statement tells them, as texts, "30.5" or "-0.5", with a point and at most four digits after it.
 *
 * - `endless-value`: what decimals that never end make, in EndlessValueQuestion.
 * - `from-mean`: the sum, the count or one of some whole numbers, from their mean, in
 *   FromMeanQuestion; it alone may read a scene, a grid of numbers.
 * - `from-parts`: numbers from equalities of their whole parts and tails, in FromPartsQuestion.
 *
 * An answer is a number where it is whole or ends within four digits after the point, 4.8, else a text
 * in lowest terms, "3/11"; one that would take more than 40 characters is none. Refused: two options
 * that name one number, as "6/5" beside 1.2.
 */
export type DecimalsQuestion = EndlessValueQuestion | FromMeanQuestion | FromPartsQuestion;

/** The givens of the questions of decimals, each its own type. */
export type DecimalsGivens = EndlessValueGivens | FromMeanGivens | FromPartsGivens;

const members = {
  "endless-value": ["want"],
  "from-mean": ["want", "which"],
  "from-parts": ["want", "which"],
} as const;

const takes: Record<keyof typeof members, readonly string[]> = {
  "endless-value": ["terms", "does"],
  "from-mean": fromMeanTakes,
  "from-parts": ["facts", "to"],
};

function check(
  question: unknown,
  givens: unknown,
  scene: GridScene | undefined,
  offered?: Offered,
): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  if (!isObj(givens)) {
    problems.push(`givens: must be an object with ${takes[ask][0]}`);
    return problems;
  }
  only(givens, takes[ask], "givens", problems, `the givens of ${ask}`);
  checkAmounts(offered, problems);
  if (ask === "from-mean") {
    checkFromMean(q, givens, scene, problems);
    return problems;
  }
  if (scene) problems.push(`scene: ${ask} reads no scene; the statement tells the numbers`);
  if (ask === "endless-value") checkEndlessValue(q, givens, problems);
  else checkFromParts(q, givens, problems);
  return problems;
}

function solve(
  scene: GridScene | undefined,
  question: DecimalsQuestion,
  givens: DecimalsGivens,
): Proof {
  if (question.ask === "endless-value")
    return solveEndlessValue(question, givens as EndlessValueGivens);
  if (question.ask === "from-mean") return solveFromMean(scene, question, givens as FromMeanGivens);
  return solveFromParts(question, givens as FromPartsGivens);
}

/** decimalsSolver works with endless decimals, means and parts of numbers: the questions of DecimalsQuestion. */
export const decimalsSolver: Solver<GridScene, DecimalsQuestion, DecimalsGivens> = {
  name: "decimals",
  kinds: ["grid"],
  questions: Object.keys(members),
  check,
  facts: gridSolver.facts,
  solve,
};
