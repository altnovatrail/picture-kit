// The value of a sum of products as a statement writes it, for the question long-value of the
// solver of patterns: no scene, the terms and their signs alone.

import { int, largestNumber, list, type Obj, type Problems } from "../read.ts";
import { type Proof, solved, unsolved } from "./proof.ts";

const termsMost = 12;
const factorsMost = 4;
/** The most a term, and the whole, comes to. */
const valueMost = 1_000_000;

/** checkValue reads the givens of long-value, the terms and their signs, and refuses a scene. */
export function checkValue(g: Obj, drawn: boolean, problems: Problems): void {
  if (drawn) problems.push("scene: long-value reads no scene; the statement writes the sum");
  const terms = list(g.terms, "givens.terms", problems, 1, termsMost);
  terms.forEach((term, i) => {
    const path = `givens.terms[${i}]`;
    list(term, path, problems, 1, factorsMost).forEach((factor, j) => {
      int(factor, `${path}[${j}]`, problems, 1, largestNumber);
    });
  });
  if (terms.length === 1 && Array.isArray(terms[0]) && terms[0].length === 1)
    problems.push("givens.terms: one number alone is no sum and no product");
  if (g.signs === undefined) return;
  const signs = list(g.signs, "givens.signs", problems, terms.length, terms.length);
  signs.forEach((sign, i) => {
    if (sign !== "+" && sign !== "-") problems.push(`givens.signs[${i}]: must be "+" or "-"`);
  });
  if (signs[0] === "-") problems.push('givens.signs[0]: the first term is added, "+"');
}

/** solveValue works the sum out from the left. */
export function solveValue(g: { terms?: number[][]; signs?: string[] }): Proof {
  let value = 0;
  for (const [i, term] of g.terms!.entries()) {
    const product = term.reduce((all, factor) => all * factor, 1);
    if (product > valueMost) return unsolved(`term ${i + 1} is above ${valueMost}`, []);
    value += g.signs?.[i] === "-" ? -product : product;
    if (value < 0) return unsolved(`the value falls below 0 at term ${i + 1}`, []);
  }
  if (value > valueMost) return unsolved(`the value is above ${valueMost}`, []);
  return solved({ number: value }, []);
}
