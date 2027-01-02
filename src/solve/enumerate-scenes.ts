// What the questions of enumerate that stand in files of their own share: the shape of such a file's
// question, and the rows of number cards that several of them read.

import type { GridScene } from "../kinds/grid.ts";
import type { GroupsScene } from "../kinds/groups.ts";
import type { LineScene } from "../kinds/line.ts";
import { int, list, type Obj, type Problems } from "../read.ts";
import type { Offered, Proof } from "./proof.ts";

/** The scenes that a question told in a file of its own may read. */
export type AskedScene = GroupsScene | LineScene | GridScene;

/**
 * Asking is a question of enumerate told whole by its file: its members beside ask, the givens it
 * takes, the kinds of scene it reads, none when left out, and its check and its answer. check finds
 * the scene, if there is one, of a kind it reads, and no member or given that it does not take.
 */
export type Asking<Q, G> = {
  members: readonly string[];
  takes: readonly string[];
  reads?: readonly AskedScene["kind"][];
  check(q: Obj, g: Obj, scene: AskedScene | undefined, problems: Problems, offered?: Offered): void;
  solve(q: Q, g: G, scene: AskedScene | undefined): Proof;
};

/** rowAlone refuses a line that is no row, and one that shows more than its things. */
export function rowAlone(scene: LineScene, ask: string, problems: Problems): boolean {
  if (scene.style !== "row") {
    problems.push(`style: ${ask} reads things in a row, style row, not ${scene.style}`);
    return false;
  }
  const more = (["labels", "gaps", "lengths", "total", "jumps", "unseen"] as const).filter(
    (m) => scene[m] !== undefined,
  );
  for (const m of more) problems.push(`${m}: ${ask} reads the things of the row alone`);
  return more.length === 0;
}

/** cardNumber is the whole number a card shows, one below zero written "-5". */
export function cardNumber(written: string): number | undefined {
  return /^(?:0|-?[1-9]\d{0,4})$/.test(written) ? Number(written) : undefined;
}

/** Bounds are the least and the most, of a count or of a number. */
export type Bounds = readonly [number, number];

/** checkCard reads a card as a whole number between two bounds, or records why it is none. */
export function checkCard(
  written: string,
  [least, most]: Bounds,
  path: string,
  problems: Problems,
): number {
  const n = cardNumber(written);
  if (n === undefined)
    problems.push(
      written.startsWith("−")
        ? `${path}: write a number below zero with a hyphen, "-5"; the picture draws the minus`
        : `${path}: must be a whole number, as {"card": "14"}`,
    );
  else if (n < least || n > most) problems.push(`${path}: must be from ${least} to ${most}`);
  return n ?? least;
}

/** cardsOf are the numbers that a checked row of number cards shows. */
export const cardsOf = (scene: LineScene): number[] =>
  scene.things!.map((t) => cardNumber((t as { card: string }).card)!);

/**
 * checkCards reads the numbers of a question from the cards of a row, or from a list of the givens
 * where the task has no scene: so many of them, each between its bounds.
 */
export function checkCards(
  ask: string,
  g: Obj,
  member: string,
  scene: AskedScene | undefined,
  size: Bounds,
  range: Bounds,
  problems: Problems,
): number[] {
  if (!scene)
    return list(g[member], `givens.${member}`, problems, ...size).map((n, i) =>
      int(n, `givens.${member}[${i}]`, problems, ...range),
    );
  if (g[member] !== undefined) problems.push(`givens.${member}: the scene draws the numbers`);
  const line = scene as LineScene;
  if (!rowAlone(line, ask, problems)) return [];
  const things = line.things!;
  if (things.length < size[0] || things.length > size[1])
    problems.push(`things: ${ask} reads ${size[0]} to ${size[1]} number cards`);
  return things.map((t, i) => {
    if (typeof t === "object" && "card" in t)
      return checkCard(t.card, range, `things[${i}]`, problems);
    problems.push(`things[${i}]: ${ask} reads number cards alone, as {"card": "14"}`);
    return range[0];
  });
}

/** cardReads are the cards of a row, each read, or nothing where the givens tell the numbers. */
export const cardReads = (scene: AskedScene | undefined): string[] =>
  scene?.kind === "line" ? scene.things!.map((_, i) => `things[${i}]`) : [];

/** distinct refuses a number that stands in a list twice. */
export function distinct(numbers: readonly number[], path: string, problems: Problems): void {
  numbers.forEach((n, i) => {
    if (numbers.indexOf(n) !== i) problems.push(`${path}[${i}]: ${n} stands twice`);
  });
}

/** notTwice refuses a fact that stands in a list twice, for the second tells nothing. */
export function notTwice(facts: readonly unknown[], path: string, problems: Problems): void {
  const written = facts.map((f) => JSON.stringify(f));
  written.forEach((f, i) => {
    const first = written.indexOf(f);
    if (first !== i) problems.push(`${path}[${i}]: tells what ${path}[${first}] tells already`);
  });
}

export const added = (numbers: readonly number[]): number => numbers.reduce((a, b) => a + b, 0);
/** multiplied is a product, and 0 and no −0 where 0 and a number below zero are in it. */
export const multiplied = (numbers: readonly number[]): number =>
  numbers.reduce((a, b) => a * b, 1) + 0;

/** ascending sorts numbers from the smallest, each once. */
export const ascending = (numbers: Iterable<number>): number[] =>
  [...new Set(numbers)].sort((a, b) => a - b);
