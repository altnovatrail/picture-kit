// The question endless-value of the solver of decimals: what decimals that never end make.

import { add, mul, one, type Rat, rat, sub, zero } from "../kinds/exact.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems } from "../read.ts";
import { answerIn, decimalForm, decimalIn } from "./decimals-read.ts";
import { type Proof, solved } from "./proof.ts";

/** A decimal by its first digits and those that come round for ever after them, so many times. */
export type EndlessTerm = { start: string; round?: string; times?: number };

/** The givens of `endless-value` of DecimalsQuestion, which says what each is. */
export type EndlessValueGivens = { terms?: EndlessTerm[]; does?: "sum" | "product" };

/**
 * `endless-value`: what decimals that never end make together. `want` is "value", the sum or the
 * product itself, or "is-whole", whether it is a whole number, a truth. It reads no scene, and refuses
 * one.
 *
 * Givens: `terms`, 1 to 4 of {"start": "0.41", "round": "6", "times": 2}: start, a text, what stands
 * before the digits that come round, with at most four digits after the point; round, those digits, 1
 * to 3, as they come round from right after start, left out for a decimal that ends; and times, how many
 * times the term is taken, -100 to 100 and not 0, 1 when it is left out. `does`, "sum" or "product" of
 * the terms, a sum when it is left out. start "0" and round "27" are 0.272727…, 3/11; "0.41" and "6"
 * are 0.41666…, 5/12; "3" and "6" are 3.666…, 11/3; 0.333… and 0.666… make 1. A start below zero goes
 * on below it.
 *
 * Refused: terms of which none has a round, a round of zeros alone, and one of nines alone but for "9",
 * which makes 0.999… the whole 1.
 */
export type EndlessValueQuestion = { ask: "endless-value"; want: "value" | "is-whole" };

const termsMost = 4;
const timesMost = 100;

/** checkEndlessValue checks the member and the givens of endless-value. */
export function checkEndlessValue(q: Obj, g: Obj, problems: Problems): void {
  oneOf(q.want, ["value", "is-whole"], "question.want", problems);
  if (g.does !== undefined) oneOf(g.does, ["sum", "product"], "givens.does", problems);
  const terms = list(g.terms, "givens.terms", problems, 1, termsMost);
  terms.forEach((term, i) => {
    const path = `givens.terms[${i}]`;
    if (!isObj(term)) {
      problems.push(`${path}: must be a decimal, as {"start": "0.41", "round": "6"}`);
      return;
    }
    only(term, ["start", "round", "times"], path, problems, "a decimal");
    if (!decimalIn(term.start)) problems.push(`${path}.start: must be ${decimalForm}`);
    if (term.times !== undefined) {
      int(term.times, `${path}.times`, problems, -timesMost, timesMost);
      if (term.times === 0) problems.push(`${path}.times: 0 times a number is nothing of it`);
    }
    const { round } = term;
    if (round === undefined) return;
    if (typeof round !== "string" || !/^\d{1,3}$/.test(round))
      problems.push(`${path}.round: must be a text of 1 to 3 digits, as "27"`);
    else if (/^0+$/.test(round))
      problems.push(`${path}.round: zeros that go on for ever change nothing; leave it out`);
    else if (/^9{2,}$/.test(round)) problems.push(`${path}.round: nines that come round are "9"`);
  });
  if (terms.length > 0 && !terms.some((t) => isObj(t) && t.round !== undefined))
    problems.push("givens.terms: every decimal ends; one of them needs a round");
}

/** termOf is the exact value of a decimal: the digits that come round are so many of 9, 99 or 999. */
function termOf({ start, round, times = 1 }: EndlessTerm): Rat {
  const first = decimalIn(start)!;
  const places = start.split(".")[1]?.length ?? 0;
  const tail =
    round === undefined
      ? zero
      : rat(BigInt(round), (10n ** BigInt(round.length) - 1n) * 10n ** BigInt(places));
  return mul(rat(times), start.startsWith("-") ? sub(first, tail) : add(first, tail));
}

/** solveEndlessValue adds up or multiplies the terms, exactly. */
export function solveEndlessValue({ want }: EndlessValueQuestion, g: EndlessValueGivens): Proof {
  const terms = g.terms!.map(termOf);
  const value = g.does === "product" ? terms.reduce(mul, one) : terms.reduce(add, zero);
  return want === "is-whole" ? solved({ truth: value.d === 1n }, []) : answerIn(value);
}
