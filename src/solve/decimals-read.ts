// Numbers with a decimal point as the statement of a task writes them, read exactly, and the answers
// that the solver of decimals gives.

import { decimal, less, ofDecimal, type Rat, sayRat, toNumber } from "../kinds/exact.ts";
import { largestNumber } from "../read.ts";
import { type Proof, solved, unsolved, type Value } from "./proof.ts";

/** The most digits after the point, of a number told and of one answered as a number. */
export const placesMost = 4;
/** The most characters of an option's text. */
const textMost = 40;

/** decimalIn reads a number as a text writes it, "30.5" or "-0.5", -10 000 to 10 000, exactly. */
export function decimalIn(written: unknown): Rat | undefined {
  if (typeof written !== "string" || !/^-?(?:0|[1-9]\d{0,4})(?:\.\d{1,4})?$/.test(written))
    return undefined;
  const value = Number(written);
  if (Math.abs(value) > largestNumber || Object.is(value, -0)) return undefined;
  return ofDecimal(value);
}

/** What a text of a number must be, for a problem. */
export const decimalForm = `a text of a number from -${largestNumber} to ${largestNumber} with at most ${placesMost} digits after the point, as "30.5"`;

/** valueIn is a number as an answer gives it: {number} where it ends within four digits, else {text}. */
function valueIn(v: Rat): Value {
  return decimal(v, placesMost) ? { number: toNumber(v) } : { text: sayRat(v) };
}

/** answerIn proves one number, unless it is a fraction too long for an option's text. */
export function answerIn(v: Rat, reads: string[] = []): Proof {
  const value = valueIn(v);
  if ("text" in value && value.text.length > textMost)
    return unsolved(`the answer is a fraction of more than ${textMost} characters`, reads);
  return solved(value, reads);
}

/** settleIn answers with the one number that fits, or with the least or the most as which says. */
export function settleIn(
  found: readonly Rat[],
  which: "least" | "most" | undefined,
  none: string,
  many: string,
): Proof {
  const sorted = [...new Map(found.map((v) => [sayRat(v), v])).values()].sort((a, b) =>
    less(a, b) ? -1 : 1,
  );
  if (sorted.length === 0) return unsolved(none, []);
  if (sorted.length === 1 || which === "least") return answerIn(sorted[0]!);
  if (which === "most") return answerIn(sorted.at(-1)!);
  const named = sorted.slice(0, 10);
  const more = sorted.length - named.length;
  return unsolved(
    `${many}: ${named.map(sayRat).join(", ")}${more > 0 ? ` and ${more} more` : ""}`,
    [],
    named.map(valueIn),
  );
}
