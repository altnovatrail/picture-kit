// A question asked of picture options: the options are scenes of one kind, which the gate names by
// letter and the writer of tasks draws together as a picture of choices, so the question itself
// carries them for the solver to read.

import { isObj, list, type Obj, type Problems } from "../read.ts";
import { check as checkScene } from "../render.ts";
import { type Proof, solved, unsolved, type Value } from "./proof.ts";

/** The letters of the options, as the kind choices draws them. */
const letters = "ABCDEF";

/**
 * Asked is how a question gives the picture options it asks about: choices,
 * the scenes of the options in the order of their letters, A first, the
 * answer the letter of the one that is right; or option, one scene, the
 * answer whether it is right.
 */
export type Asked<S> = { choices: S[]; option?: never } | { option: S; choices?: never };

/**
 * checkAsked records what is wrong with the options of a question: one of
 * choices and option; each a scene of the kind that passes its check and
 * shows as show says, fallback being the kind's show for a scene that names
 * none; and, where keyOf is given, no two that look alike. keyOf names what
 * an option shows, one name for options that look the same; it runs only on
 * options that passed their check and show as they should.
 */
export function checkAsked(
  q: Obj,
  kind: string,
  show: string,
  fallback: string,
  keyOf: ((option: Obj) => string) | undefined,
  problems: Problems,
): void {
  if ((q.choices === undefined) === (q.option === undefined)) {
    problems.push(
      `question: give choices, the scenes of the options in order, or option, one of them`,
    );
    return;
  }
  const named: [unknown, string][] =
    q.option !== undefined
      ? [[q.option, "question.option"]]
      : list(q.choices, "question.choices", problems, 2, letters.length).map(
          (o, i) => [o, `question.choices[${i}]`] as [unknown, string],
        );
  const keys: (string | undefined)[] = [];
  for (const [option, path] of named) {
    if (!isObj(option) || option.kind !== kind) {
      problems.push(`${path}: must be a scene of ${kind}`);
      keys.push(undefined);
      continue;
    }
    const own = checkScene(option);
    for (const p of own) problems.push(`${path}.${p}`);
    const shows = (option.show ?? fallback) === show;
    if (!shows) problems.push(`${path}.show: an option shows "${show}"`);
    keys.push(own.length === 0 && shows && keyOf ? keyOf(option) : undefined);
  }
  keys.forEach((k, i) => {
    const first = keys.indexOf(k);
    if (k !== undefined && first < i)
      problems.push(`${named[i]![1]}: looks the same as ${named[first]![1]}`);
  });
}

/**
 * pick answers a question asked of options: the letter of the option whose
 * key is the answer's, or, of one option, whether it is. No option that is
 * right has no answer; checkAsked refuses options that look alike, so two
 * cannot both be.
 */
export function pick<S>(
  asked: Asked<S>,
  answer: string,
  keyOf: (option: S) => string,
  reads: string[],
  what: string,
): Proof {
  if (asked.option !== undefined) return solved({ truth: keyOf(asked.option) === answer }, reads);
  const right = (asked.choices ?? []).flatMap((o, i) => (keyOf(o) === answer ? [i] : []));
  if (right.length === 1) return solved({ letter: letters[right[0]!]! }, reads);
  const candidates: Value[] = right.map((i) => ({ letter: letters[i]! }));
  return unsolved(
    right.length === 0 ? `no option shows ${what}` : `options alike all show ${what}`,
    reads,
    candidates,
  );
}
