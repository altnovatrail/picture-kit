// A question answered among the numbers or the texts a task offers: which one of them can be, or
// which one never can. What can be may be more than one value, so the answer is the option that
// fits, and it is proved only where exactly one does.

import { int, type Problems } from "../read.ts";
import { type Offered, type Proof, say, solved, unsolved, type Value } from "./proof.ts";

/** numbersOf lists the different numbers a task offers. */
export const numbersOf = (offered: Offered): number[] => [
  ...new Set(offered.options.flatMap((o) => ("number" in o ? [o.number] : []))),
];

/**
 * checkNumbers refuses a question that answers among the numbers offered where there are not two,
 * or where one is no whole number from least to most; options of another kind are passed over.
 */
export function checkNumbers(
  ask: string,
  offered: Offered,
  least: number,
  most: number,
  problems: Problems,
): void {
  offered.options.forEach((o, i) => {
    if ("number" in o) int(o.number, `options[${i}].number`, problems, least, most);
  });
  if (numbersOf(offered).length < 2)
    problems.push(`options: ${ask} answers among the numbers offered; offer two or more`);
}

const asValue = (v: number | string): Value =>
  typeof v === "number" ? { number: v } : { text: v };

/** among answers by the one value offered that can be, or, with not, the one that never can. */
export function among<T extends number | string>(
  values: readonly T[],
  can: (value: T) => boolean,
  not: boolean,
  reads: string[],
  of = "number",
): Proof {
  const fit = values.filter((v) => can(v) !== not).map(asValue);
  if (fit.length === 1) return solved(fit[0]!, reads);
  const what = not ? "never can be" : "can be";
  return unsolved(
    fit.length === 0
      ? `no ${of} offered ${what}`
      : `more than one ${of} offered ${what}: ${fit.map(say).join(", ")}`,
    reads,
  );
}
