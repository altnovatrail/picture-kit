// Reading a question and its givens that came as JSON, the way src/read.ts reads a scene: each
// problem with its path, so that a refused task says exactly what to fix.

import { type GroupsScene, isEmpty } from "../kinds/groups.ts";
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

/** noGivens refuses givens for a solver, or a task, that takes none: what it needs is in the scene. */
export function noGivens(givens: unknown, problems: Problems, of = "this solver"): void {
  if (givens === undefined) return;
  if (!isObj(givens)) problems.push("givens: must be an object");
  else only(givens, [], "givens", problems, `the givens of ${of}, which takes none`);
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

/** The facts of a scene of groups are its items, each a thing and its count, and its empty holders. */
export function groupsFacts(scene: GroupsScene): string[] {
  return scene.groups.flatMap((g, i) =>
    isEmpty(g) ? [`groups[${i}]`] : g.items.map((_, j) => `groups[${i}].items[${j}]`),
  );
}

/** noEmpty refuses an empty holder to a question that counts or picks the things that groups hold. */
export function noEmpty(scene: GroupsScene, ask: string, problems: Problems): void {
  const at = scene.groups.findIndex(isEmpty);
  if (at >= 0)
    problems.push(
      `groups[${at}].items: ${ask} reads the things of groups, and the holder is empty`,
    );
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

/**
 * readIf reads a clue that may be two plain ones joined, {"if": clue, "then": clue}: each part by
 * read, at its own path. It gives the second as clue and the first as when, which a plain clue has
 * not, or nothing where a part is refused.
 */
export function readIf<T>(
  clue: unknown,
  path: string,
  problems: Problems,
  read: (part: unknown, path: string) => T | undefined,
): { when?: T; clue: T } | undefined {
  const joined = (c: unknown): c is Obj => isObj(c) && (c.if !== undefined || c.then !== undefined);
  if (!joined(clue)) {
    const plain = read(clue, path);
    return plain === undefined ? undefined : { clue: plain };
  }
  only(clue, ["if", "then"], path, problems, "a clue with if");
  const [first, second] = (["if", "then"] as const).map((m) => {
    if (joined(clue[m])) {
      problems.push(`${path}.${m}: is a clue with if itself; each part is a plain clue`);
      return undefined;
    }
    return read(clue[m], `${path}.${m}`);
  });
  return first === undefined || second === undefined ? undefined : { when: first, clue: second };
}
