// The options of a question that answers with a fraction or a ratio as a text: written in two ways,
// one amount would be two right answers, or one wrong one twice.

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
