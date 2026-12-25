// worth-of, a question about a scene of groups: what one of things alike is worth, and what follows.

import { int, isObj, largestNumber, type Obj, oneOf, only, type Problems } from "../read.ts";
import type { GroupsGivens } from "./groups.ts";

const wants = ["worth", "count", "left", "during"] as const;
export type WorthWant = (typeof wants)[number];

const most = { for: 100, during: 100, count: 1000, sum: largestNumber } as const;
type Member = keyof typeof most;

/** The givens each want needs beside worth, and those it takes as well, for and during, both or neither. */
const needs: Record<WorthWant, readonly Member[]> = {
  worth: ["count"],
  count: ["sum"],
  left: ["sum"],
  during: ["for", "count", "sum"],
};
const timed: readonly WorthWant[] = ["worth", "count"];

/** checkWorth checks what worth-of wants and its givens, which need no scene. */
export function checkWorth(q: Obj, givens: unknown, problems: Problems): void {
  const before = problems.length;
  const want = oneOf(q.want, wants, "question.want", problems);
  if (problems.length > before) return;
  if (q.round !== undefined) {
    if (want !== "count") problems.push(`question.round: goes with want count, not ${want}`);
    else if (q.round !== "down") problems.push('question.round: must be "down", or left out');
  }
  if (!isObj(givens)) {
    problems.push('givens: must be an object with worth, as {"worth": 240, "count": 9}');
    return;
  }
  const times = timed.includes(want) ? (["for", "during"] as const) : [];
  const own = [...needs[want], ...times];
  only(givens, ["worth", ...own], "givens", problems, `the givens of worth-of with want ${want}`);
  int(givens.worth, "givens.worth", problems, 1, largestNumber);
  for (const name of own)
    if (needs[want].includes(name) || givens[name] !== undefined)
      int(givens[name], `givens.${name}`, problems, 1, most[name]);
  if (times.length > 0 && (givens.for === undefined) !== (givens.during === undefined))
    problems.push("givens: give both for and during, or neither");
}

/**
 * worthOf answers worth-of about things that are together worth givens.worth: the number, or the
 * problem that leaves it with none.
 */
export function worthOf(
  things: number,
  q: { want: WorthWant; round?: "down" },
  g: GroupsGivens,
): number | string {
  const { count = 1, sum = 0, during = 1 } = g;
  const worth = g.worth!;
  const span = g.for ?? 1;
  if (things === 0) return "question: the selection holds nothing, so nothing has a worth";
  if (worth % (things * span) !== 0)
    return `givens.worth: ${worth} shared by ${things} things${g.for === undefined ? "" : ` and by ${span}`} is no whole number`;
  const one = worth / (things * span);
  if (q.want === "worth") {
    const all = one * count * during;
    return all > largestNumber
      ? `givens.count: the answer would be ${all}, more than ${largestNumber}`
      : all;
  }
  const each = q.want === "during" ? one * count : one * during;
  const rest = sum % each;
  if (q.want === "left") {
    if (sum < each) return `givens.sum: ${sum} buys none, for one is worth ${each}`;
    return rest === 0 ? `givens.sum: ${sum} buys ${sum / each} exactly, and nothing is left` : rest;
  }
  if (rest !== 0 && q.round === undefined)
    return `givens.sum: ${sum} is no whole number of times ${each}`;
  return (sum - rest) / each;
}
