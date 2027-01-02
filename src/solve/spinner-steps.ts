// chance-steps, a question of chance: several steps, one after another — spinners spun, things taken
// out of a jar —, and how often the lucky outcome comes among them, worked in exact fractions.

import { add, mul, type Q, q, sub, zero } from "../kinds/motion-parts.ts";
import { int, list, type Problems } from "../read.ts";

/**
 * Steps are what several steps are worked from: of each outcome, how likely it is at each step, in
 * the order of the steps; or, of things taken out of a jar and not put back, how many of each there
 * are and how many are taken.
 */
export type Steps = { chances: Q[][] } | { counts: number[]; draws: number };

/** Come is how often the lucky outcome is to come, or when it first does. */
export type Come = "all" | "none" | "some" | "same" | "first" | number;

export const mostSteps = 6;
export const comes = ["all", "none", "some", "same", "first"] as const;

const one = q(1);
const total = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0);

/** lengthOf is how many steps there are. */
export const lengthOf = (s: Steps): number => ("counts" in s ? s.draws : s.chances[0]!.length);

/** readPart reads a part of 1 as a statement tells it, "3/8", more than 0 and less than 1. */
export function readPart(value: unknown, path: string, problems: Problems): Q | undefined {
  const said = typeof value === "string" ? /^([1-9]\d{0,3})\/([1-9]\d{0,3})$/.exec(value) : null;
  if (said && Number(said[1]) < Number(said[2])) return q(Number(said[1]), Number(said[2]));
  problems.push(`${path}: must be a chance more than 0 and less than 1, as "1/2"`);
  return undefined;
}

/** sayPart writes a part of 1 in lowest terms: "3/8", "0" or "1". */
export const sayPart = (x: Q): string => (x.d === 1n ? String(x.n) : `${x.n}/${x.d}`);

/** checkCome reads how often the lucky outcome comes among so many steps, and with "first" at which step. */
export function checkCome(come: unknown, at: unknown, steps: number, problems: Problems): void {
  if (typeof come === "number") int(come, "question.come", problems, 0, steps);
  else if (!(comes as readonly unknown[]).includes(come))
    problems.push(
      `question.come: must be one of ${comes.join(", ")}, or how many of the steps are lucky`,
    );
  if (come !== "first") {
    if (at !== undefined)
      problems.push('question.at: names the step of the first lucky outcome; ask it with "first"');
    return;
  }
  if (!Array.isArray(at)) {
    int(at, "question.at", problems, 1, steps);
    return;
  }
  list(at, "question.at", problems, 1, steps).forEach((k, i) => {
    int(k, `question.at[${i}]`, problems, 1, steps);
    if (at.indexOf(k) < i) problems.push(`question.at[${i}]: names step ${k} twice`);
  });
}

/** luckyAt is how likely a step is lucky, the steps before it having been lucky so many times. */
function luckyAt(s: Steps, lucky: readonly number[], step: number, before: number): Q {
  if ("chances" in s) return lucky.map((v) => s.chances[v]![step]!).reduce(add, zero);
  const left = total(lucky.map((v) => s.counts[v]!)) - before;
  return q(Math.max(0, left), total(s.counts) - step);
}

/** timesOf gives, for 0, 1, 2 … times, how likely the lucky outcome comes just so often in the first steps. */
function timesOf(s: Steps, lucky: readonly number[], steps: number): Q[] {
  let out: Q[] = [one];
  for (let step = 0; step < steps; step++) {
    const next = Array.from({ length: step + 2 }, () => zero);
    out.forEach((p, k) => {
      const hit = luckyAt(s, lucky, step, k);
      next[k + 1] = add(next[k + 1]!, mul(p, hit));
      next[k] = add(next[k]!, mul(p, sub(one, hit)));
    });
    out = next;
  }
  return out;
}

/** chanceOf is how likely the lucky outcomes, named by their places in the steps, come as asked. */
export function chanceOf(
  s: Steps,
  lucky: readonly number[],
  come: Come,
  at: number | readonly number[] | undefined,
): Q {
  const steps = lengthOf(s);
  if (come === "same") {
    const outcomes = "counts" in s ? s.counts : s.chances;
    return outcomes.map((_, v) => timesOf(s, [v], steps)[steps]!).reduce(add, zero);
  }
  if (come === "first")
    return [at!]
      .flat()
      .map((k) => mul(timesOf(s, lucky, k - 1)[0]!, luckyAt(s, lucky, k - 1, 0)))
      .reduce(add, zero);
  const times = timesOf(s, lucky, steps);
  if (come === "some") return sub(one, times[0]!);
  return times[come === "all" ? steps : come === "none" ? 0 : come]!;
}
