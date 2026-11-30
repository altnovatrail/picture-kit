// Reading a question and its givens that came as JSON, the way src/read.ts reads a scene: each
// problem with its path, so that a refused task says exactly what to fix.

import { isObj, type Obj, oneOf, only, type Problems } from "../read.ts";

/** askOf reads a question's ask, and refuses a member that its ask does not take. */
export function askOf<T extends string>(
  question: unknown,
  members: Record<T, readonly string[]>,
  problems: Problems,
): { q: Obj; ask: T } | undefined {
  const asks = Object.keys(members) as T[];
  if (!isObj(question)) {
    problems.push(`question: must be an object with ask, as {"ask": "${asks[0]}"}`);
    return undefined;
  }
  const before = problems.length;
  const ask = oneOf(question.ask, asks, "question.ask", problems);
  if (problems.length > before) return undefined;
  only(question, ["ask", ...members[ask]], "question", problems, `a question ${ask}`);
  return { q: question, ask };
}

/** noGivens refuses givens for a solver that takes none: what it needs is in the scene. */
export function noGivens(givens: unknown, problems: Problems): void {
  if (givens === undefined) return;
  if (!isObj(givens)) problems.push("givens: must be an object");
  else only(givens, [], "givens", problems, "the givens of this solver, which takes none");
}

/**
 * refOf reads a reference to one of a scene's list — a group, a good — as
 * its index in the list or its label, and gives the index.
 */
export function refOf(
  ref: unknown,
  labels: readonly (string | undefined)[],
  list: string,
  path: string,
  problems: Problems,
): number | undefined {
  if (typeof ref === "number" && Number.isInteger(ref)) {
    if (ref >= 0 && ref < labels.length) return ref;
    problems.push(`${path}: there is no ${list}[${ref}]`);
    return undefined;
  }
  if (typeof ref === "string") {
    const at = labels.indexOf(ref);
    if (at >= 0 && labels.lastIndexOf(ref) === at) return at;
    if (at >= 0) problems.push(`${path}: more than one of ${list} is labelled ${ref}`);
    else problems.push(`${path}: none of ${list} is labelled ${ref}`);
    return undefined;
  }
  problems.push(`${path}: must be the index of one of ${list}, or its label`);
  return undefined;
}

/**
 * namedGroups refuses a question that answers with a group's label unless
 * there are two groups or more, each with a label of its own.
 */
export function namedGroups(
  labels: readonly (string | undefined)[],
  ask: string,
  problems: Problems,
): void {
  if (labels.length < 2) problems.push(`question.ask: ${ask} needs two groups or more`);
  const bare = labels.indexOf(undefined);
  if (bare >= 0)
    problems.push(`question.ask: ${ask} names a group by its label, and groups[${bare}] has none`);
  else if (new Set(labels).size < labels.length)
    problems.push(`question.ask: ${ask} names a group by its label, and two groups share one`);
}

/** flagOf reads a member that is true or false, if it is there. */
export function flagOf(value: unknown, path: string, problems: Problems): void {
  if (value !== undefined && typeof value !== "boolean")
    problems.push(`${path}: must be true or false`);
}

/**
 * sceneless refuses a question that reads a scene, asked of a task with none: what names the scene
 * it reads, as "a scene of groups".
 */
export function sceneless(ask: string, what: string, problems: Problems): void {
  problems.push(`scene: ${ask} reads ${what}, and the task has none`);
}
