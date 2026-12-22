// A question answered among the task's picture options: scenes the gate gives a solver as the
// choices of what the task offers, lettered A, B, … by their places, as the writer of tasks draws
// them together in one picture of choices.

import { isObj, type Obj, type Problems } from "../read.ts";
import { letters, type Offered, type Proof, solved, unsolved, type Value } from "./proof.ts";

/**
 * choicesOf reads the picture options a question answers among: two or
 * more, each a scene of kind that each finds nothing wrong with, a problem
 * at the choice's path, choices[1]. The gate has checked each scene as
 * render does. It gives the choices typed, every one of them even where one
 * is refused, so a caller reads them only once the problems are none.
 */
export function choicesOf<S>(
  offered: Offered | undefined,
  ask: string,
  kind: string,
  each: (choice: S, path: string, problems: Problems) => void,
  problems: Problems,
): S[] {
  const choices = offered?.choices ?? [];
  if (choices.length < 2)
    problems.push(
      `choices: ${ask} answers by the letter of a picture option, and the task has ${choices.length === 0 ? "none" : "one"}; give two or more`,
    );
  choices.forEach((c, i) => {
    const path = `choices[${i}]`;
    if (!isObj(c) || c.kind !== kind) problems.push(`${path}: must be a scene of ${kind}`);
    else each(c as S, path, problems);
  });
  return choices as S[];
}

/** byCodeUnits orders texts by their UTF-16 code units, as `sort` does with no compare function. */
export const byCodeUnits = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** alike refuses two choices that look the same: keyOf names what a choice shows. */
export function alike<S>(
  choices: readonly S[],
  keyOf: (choice: S) => string,
  problems: Problems,
): void {
  const keys = choices.map(keyOf);
  keys.forEach((k, i) => {
    const first = keys.indexOf(k);
    if (first < i) problems.push(`choices[${i}]: looks the same as choices[${first}]`);
  });
}

/** shows refuses a choice whose show is not the one its question reads, fallback when it names none. */
export function shows(
  choice: Obj,
  path: string,
  show: string,
  fallback: string,
  problems: Problems,
): void {
  if ((choice.show ?? fallback) !== show)
    problems.push(`${path}.show: a picture option shows "${show}"`);
}

/**
 * pick answers a question asked of picture options: the letter of the one
 * choice whose key is the answer's. None that is right has no answer, and
 * two or more have their letters as candidates.
 */
export function pick<S>(
  choices: readonly S[],
  answer: string,
  keyOf: (choice: S) => string,
  reads: string[],
  what: string,
): Proof {
  const right = choices.flatMap((o, i) => (keyOf(o) === answer ? [i] : []));
  if (right.length === 1) return solved({ letter: letters[right[0]!]! }, reads);
  const candidates: Value[] = right.map((i) => ({ letter: letters[i]! }));
  return unsolved(
    right.length === 0 ? `no picture option shows ${what}` : `options alike all show ${what}`,
    reads,
    candidates,
  );
}
