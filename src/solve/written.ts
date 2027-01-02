// The options of a question that answers with a fraction or a ratio as a text: written in two ways,
// one amount would be two right answers, or one wrong one twice.

import { ofDecimal, type Rat, rat, same } from "../kinds/exact.ts";
import type { Problems } from "../read.ts";
import type { Offered } from "./proof.ts";

/** How a text writes two whole numbers: a part, "3/5", or a ratio, "2 : 3". */
const forms = {
  part: /^(\d{1,9})\s*\/\s*(\d{1,9})$/,
  ratio: /^(\d{1,9})\s*:\s*(\d{1,9})$/,
} as const;

/** checkWritten refuses two options that name one part, as "2/4" beside "1/2", or one ratio. */
export function checkWritten(
  form: keyof typeof forms,
  offered: Offered | undefined,
  problems: Problems,
): void {
  const read: { at: number; words: string; top: number; bottom: number }[] = [];
  (offered?.options ?? []).forEach((o, at) => {
    const found = "text" in o ? forms[form].exec(o.text) : null;
    if (!found) return;
    const [top, bottom] = [Number(found[1]), Number(found[2])];
    const twin = read.find((r) => r.top * bottom === r.bottom * top);
    if (twin && bottom > 0)
      problems.push(
        `options[${at}]: ${found[0]} is the same ${form} as options[${twin.at}], ${twin.words}`,
      );
    read.push({ at, words: found[0], top, bottom });
  });
}

/** amountIn is the number that an option names — 5, "4.8", "3/11" —, or undefined. */
function amountIn(o: Offered["options"][number]): Rat | undefined {
  const written = "number" in o ? String(o.number) : "text" in o ? o.text : "";
  const found = /^(-?\d{1,9})(?:\.\d{1,6}|\/(\d{1,9}))?$/.exec(written);
  if (!found || Number(found[2] ?? 1) === 0) return undefined;
  return found[2] === undefined
    ? ofDecimal(Number(written))
    : rat(BigInt(found[1]!), BigInt(found[2]));
}

/**
 * checkAmounts refuses two options that name one number, as the text "6/2" beside the number 3, for
 * a question that answers with a number where it is whole and with a text where it is a fraction.
 */
export function checkAmounts(offered: Offered | undefined, problems: Problems): void {
  const read: { at: number; amount: Rat }[] = [];
  (offered?.options ?? []).forEach((o, at) => {
    const amount = amountIn(o);
    if (!amount) return;
    const twin = read.find((r) => same(r.amount, amount));
    if (twin) problems.push(`options[${at}]: names the number that options[${twin.at}] names`);
    read.push({ at, amount });
  });
}
