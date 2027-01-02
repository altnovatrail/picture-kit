// The question which-part of the solver of fractions: the largest, the smallest or the middle one of
// the fractions that the task's own options write.

import { less, type Rat, same } from "../kinds/exact.ts";
import { type Obj, oneOf, type Problems } from "../read.ts";
import { partIn } from "./pattern-fractions.ts";
import { nothing, type Offered, type Proof, solved } from "./proof.ts";

/**
 * `which-part`: which fraction of the task's options is the largest, the smallest or, by `want`
 * "middle", the one with as many above it as below, a text: the option as it is written. It reads the
 * options, every one a text of two whole numbers from 1 to 10 000, "33/35", above one too, and
 * compares them exactly; it takes no givens and refuses a scene. Of 16/17, 33/35, 47/50, 65/69 and
 * 95/101 the largest is 33/35, the smallest 47/50 and the middle one 16/17. Refused: an option of
 * another form, "it cannot be told" among them, two options that name one part, fewer than two
 * options, and "middle" of an even number of them.
 */
export type WhichPartQuestion = { ask: "which-part"; want: "largest" | "smallest" | "middle" };

/** checkWhichPart checks the member of which-part and reads the options as fractions. */
export function checkWhichPart(
  q: Obj,
  drawn: boolean,
  offered: Offered | undefined,
  problems: Problems,
): void {
  if (drawn) problems.push("scene: which-part reads no scene; the options write the fractions");
  const want = oneOf(q.want, ["largest", "smallest", "middle"], "question.want", problems);
  const { options } = offered ?? nothing;
  if (options.length < 2) problems.push("options: which-part compares two options or more");
  else if (want === "middle" && options.length % 2 === 0)
    problems.push(`options: ${options.length} fractions have no middle one`);
  const read: { at: number; part: Rat }[] = [];
  options.forEach((o, at) => {
    const part = "text" in o ? partIn(o.text) : undefined;
    if (!part) {
      problems.push(
        `options[${at}]: must be a text of a fraction of two whole numbers from 1 to 10000, as "33/35"`,
      );
      return;
    }
    const twin = read.find((r) => same(r.part, part));
    if (twin) problems.push(`options[${at}]: is the same part as options[${twin.at}]`);
    read.push({ at, part });
  });
}

/** solveWhichPart puts the options in order and takes the one asked. */
export function solveWhichPart({ want }: WhichPartQuestion, { options }: Offered = nothing): Proof {
  const sorted = options
    .map((o) => (o as { text: string }).text)
    .map((text) => ({ text, part: partIn(text)! }))
    .sort((a, b) => (less(a.part, b.part) ? -1 : 1));
  const at = { smallest: 0, middle: (sorted.length - 1) / 2, largest: sorted.length - 1 }[want];
  return solved({ text: sorted[at]!.text }, []);
}
