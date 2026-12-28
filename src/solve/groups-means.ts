// Questions of means: groups of numbers, how many each holds, and the means a statement tells of
// some of them together. A mean says what the numbers of its groups make in all, so each fact is an
// equation between the sums of the groups and the one count that may be unknown.

import type { GroupsScene } from "../kinds/groups.ts";
import { int, isObj, largestNumber, list, type Obj, only, type Problems } from "../read.ts";
import { decided, type Equation, type Reduced, reduce } from "./equal-lines.ts";
import { type Proof, solved, unsolved } from "./proof.ts";

/** The mean of all the numbers of the groups of, 1 to 4 names, together. */
export type MeanFact = { of: string[]; is: number };

export type MeanAsk = "mean" | "number-from-mean" | "count-from-mean";

/** What a statement of means tells: how many numbers each group holds, and the means. */
type Told = { groups?: Record<string, number | "?">; means?: MeanFact[] };

const groupsMost = 4;
const countMost = 1000;
const meansMost = 5;
const answerMost = 1_000_000;
const nameMost = 20;

const quoted = (names: readonly string[]) => names.map((name) => `"${name}"`).join(", ");

/** readNames reads the groups a fact or the question names: 1 to 4 of the givens' groups, none twice. */
function readNames(value: unknown, path: string, names: readonly string[], problems: Problems) {
  const of = list(value, path, problems, 1, groupsMost);
  of.forEach((name, i) => {
    if (typeof name !== "string") problems.push(`${path}[${i}]: must be the name of a group`);
    else if (!names.includes(name)) problems.push(`${path}[${i}]: givens.groups has no "${name}"`);
    else if (of.indexOf(name) < i) problems.push(`${path}[${i}]: "${name}" is named twice`);
  });
}

/** readGroups reads how many numbers each group holds, and gives the groups' names. */
function readGroups(value: unknown, problems: Problems): string[] {
  if (!isObj(value)) {
    problems.push(
      'givens.groups: must say how many numbers each group holds, as {"small": 5, "large": 3}',
    );
    return [];
  }
  const names = Object.keys(value);
  if (names.length < 1 || names.length > groupsMost)
    problems.push(`givens.groups: must hold 1 to ${groupsMost} groups`);
  for (const name of names) {
    if (name.trim() === "" || [...name].length > nameMost)
      problems.push(`givens.groups: a name is a text of 1 to ${nameMost} characters`);
    if (value[name] !== "?") int(value[name], `givens.groups.${name}`, problems, 1, countMost);
  }
  if (names.filter((name) => value[name] === "?").length > 1)
    problems.push('givens.groups: at most one group holds "?" numbers');
  return names;
}

/** checkMeans lists what is wrong with a question of means and its givens; it takes no scene. */
export function checkMeans(
  ask: MeanAsk,
  of: unknown,
  givens: unknown,
  scene: GroupsScene | undefined,
  problems: Problems,
): void {
  if (scene) problems.push(`scene: ${ask} reads no scene; the statement tells the means`);
  if (!isObj(givens)) {
    problems.push(
      'givens: must be an object with groups and means, as {"groups": {"a": 2}, "means": [{"of": ["a"], "is": 7}]}',
    );
    return;
  }
  only(givens, ["groups", "means"], "givens", problems, `the givens of ${ask}`);
  const names = readGroups(givens.groups, problems);
  const means = list(givens.means, "givens.means", problems, 1, meansMost);
  means.forEach((fact, i) => {
    const path = `givens.means[${i}]`;
    if (!isObj(fact)) {
      problems.push(`${path}: must be a mean, as {"of": ["small", "large"], "is": 9}`);
      return;
    }
    only(fact, ["of", "is"], path, problems, "a mean");
    readNames(fact.of, `${path}.of`, names, problems);
    int(fact.is, `${path}.is`, problems, 1, largestNumber);
  });
  readNames(of, "question.of", names, problems);
  if (ask === "count-from-mean") {
    const open = names.find((name) => (givens.groups as Obj)[name] === "?");
    if (open === undefined)
      problems.push('givens.groups: count-from-mean asks how many numbers the group of "?" holds');
    else if (!Array.isArray(of) || of.length !== 1 || of[0] !== open)
      problems.push(`question.of: must be ["${open}"], the group of "?"`);
  }
  if (problems.length === 0) checkFacts(ask, of as string[], givens as Told, problems);
}

const same = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((name) => b.includes(name));

/** checkFacts weighs the facts against one another and against the answer: none idle, none against another. */
function checkFacts(ask: MeanAsk, of: readonly string[], told: Told, problems: Problems): void {
  const means = told.means!;
  means.forEach((fact, i) => {
    const first = means.findIndex((other) => same(other.of, fact.of));
    if (first < i)
      problems.push(`givens.means[${i}]: is of the same groups as givens.means[${first}]`);
    if (ask === "mean" && same(fact.of, of))
      problems.push(`givens.means[${i}]: tells the mean that the question asks`);
  });
  const idle = Object.keys(told.groups!).filter((name) => !means.some((m) => m.of.includes(name)));
  if (idle.length > 0) problems.push(`givens.groups: no mean tells of ${quoted(idle)}`);
  if (problems.length > 0) return;
  const system = systemOf(told, means, of);
  if (!system) {
    problems.push("givens.means: the means contradict each other");
    return;
  }
  if (answerOf(ask, system, told, of) === undefined) return;
  means.forEach((_, i) => {
    const rest = means.filter((_other, j) => j !== i);
    if (answerOf(ask, systemOf(told, rest, of)!, told, of) !== undefined)
      problems.push(`givens.means[${i}]: the answer follows without it; leave it out`);
  });
}

// The unknowns: what the numbers of each group make, in the order of the givens; the count of the
// group of "?", less 1, so that no unknown is below 0; and what the groups of the question make.

/**
 * systemOf writes the means as equations and reduces them; undefined when they contradict each other.
 */
function systemOf(
  told: Told,
  means: readonly MeanFact[],
  of: readonly string[],
): Reduced | undefined {
  const names = Object.keys(told.groups!);
  const width = names.length + 2;
  const equations = means.map((fact): Equation => {
    const terms = Array<number>(width).fill(0);
    let rest = 0;
    names.forEach((name, i) => {
      if (!fact.of.includes(name)) return;
      const count = told.groups![name]!;
      terms[i] = 1;
      if (count === "?") terms[names.length] = -fact.is;
      rest += fact.is * (count === "?" ? 1 : count);
    });
    return { terms, rest };
  });
  const asked = Array<number>(width).fill(0);
  for (const name of of) asked[names.indexOf(name)] = 1;
  asked[width - 1] = -1;
  return reduce([...equations, { terms: asked, rest: 0 }], width);
}

/** openOf is the count of the group of "?" by the equations alone, or undefined. */
function openOf(system: Reduced): number | undefined {
  const less = decided(system, system.width - 2);
  return less === undefined ? undefined : less + 1;
}

/** answerOf is the number the equations alone give the question, whole or not, or undefined. */
function answerOf(
  ask: MeanAsk,
  system: Reduced,
  told: Told,
  of: readonly string[],
): number | undefined {
  const open = openOf(system);
  if (ask === "count-from-mean") return open;
  const all = decided(system, system.width - 1);
  if (ask === "number-from-mean" || all === undefined) return all;
  let count = 0;
  for (const name of of) {
    const held = told.groups![name]!;
    if (held === "?" && open === undefined) return undefined;
    count += held === "?" ? open! : held;
  }
  return all / count;
}

/**
 * holds tells whether numbers from 0 up keep every equation: then some do with as many of the
 * unknowns at 0 as leave the others no choice, so each set of unknowns put to 0 is tried.
 */
function holds(system: Reduced): boolean {
  const unknowns = Array.from({ length: system.width }, (_, i) => i);
  for (let zeros = 0; zeros < 2 ** system.width; zeros++) {
    const none = unknowns.filter((i) => Math.floor(zeros / 2 ** i) % 2 === 1);
    const put = none.map(
      (i): Equation => ({ terms: unknowns.map((j) => (j === i ? 1 : 0)), rest: 0 }),
    );
    const fixed = reduce([...system.rows, ...put], system.width);
    if (fixed && unknowns.every((i) => (decided(fixed, i) ?? -1) >= 0)) return true;
  }
  return false;
}

/** solveMeans answers a question of means that checkMeans has passed. */
export function solveMeans(ask: MeanAsk, of: readonly string[], told: Told): Proof {
  const system = systemOf(told, told.means!, of)!;
  const open = openOf(system);
  if (open !== undefined && (!Number.isInteger(open) || open < 1))
    return unsolved('the means give the group of "?" no whole count from 1', []);
  const answer = answerOf(ask, system, told, of);
  if (answer === undefined) return unsolved("the means leave the answer open", []);
  if (!Number.isInteger(answer) || answer < 1 || answer > answerMost)
    return unsolved(`the means give no whole answer from 1 to ${answerMost}`, []);
  if (!holds(system)) return unsolved("the numbers of a group would make a sum below 0", []);
  return solved({ number: answer }, []);
}
