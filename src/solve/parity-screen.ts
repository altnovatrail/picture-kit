// The number on a screen that buttons change: which numbers can appear, and, of one that never can,
// the divisor whose rests show it.

import { int, largestNumber, list, type Obj, type Problems } from "../read.ts";
import { among, checkNumbers, numbersOf } from "./among.ts";
import type { ComeGivens } from "./parity-moves.ts";
import { type Offered, type Proof, solved, unsolved } from "./proof.ts";

/** What a button does: a sign with its number, the digits in another order, or a 0 written at the end. */
type Button = { sign: "+" | "-" | "×" | "÷"; by: number } | "reorder" | "0 at the end";

const buttonsMost = 4;
const timesMost = 100;
/** The divisors a proof tries, and those that another order of the digits leaves the rest by. */
const divisors = Array.from({ length: 99 }, (_, i) => i + 2);
const ofDigits = [3, 9];

/** buttonOf reads what a button does, or gives nothing. */
function buttonOf(word: unknown): Button | undefined {
  if (word === "reorder" || word === "0 at the end") return word;
  const said = typeof word === "string" ? /^([+\-×÷])([1-9]\d{0,4})$/.exec(word) : null;
  if (!said) return undefined;
  const [sign, by] = [said[1] as "+" | "-" | "×" | "÷", Number(said[2])];
  const fits = sign === "+" || sign === "-" ? by <= largestNumber : by >= 2 && by <= timesMost;
  return fits ? { sign, by } : undefined;
}

/** checkScreen reads the number, the buttons and the goal, or the numbers offered. */
export function checkScreen(which: boolean, g: Obj, offered: Offered, problems: Problems): void {
  int(g.number, "givens.number", problems, 1, largestNumber);
  list(g.does, "givens.does", problems, 1, buttonsMost).forEach((word, i, all) => {
    if (!buttonOf(word))
      problems.push(
        `givens.does[${i}]: must be "+18" or "-7", with 1 to ${largestNumber}, "×4" or "÷2", with 2 to ${timesMost}, "reorder" or "0 at the end"`,
      );
    else if (all.indexOf(word) < i) problems.push(`givens.does[${i}]: ${word} is there already`);
  });
  if (which) checkNumbers("can-come", offered, 0, largestNumber, problems);
  else {
    int(g.goal, "givens.goal", problems, 0, largestNumber);
    if (g.goal === g.number) problems.push("givens.goal: it is so at the start already");
  }
}

/** ordersOf are the numbers the digits of a number make, none with a 0 in front. */
function ordersOf(digits: string): number[] {
  const out = new Set<string>();
  const go = (made: string, left: string) => {
    if (left === "") out.add(made);
    for (let i = 0; i < left.length; i++)
      if (made !== "" || left[i] !== "0" || left.length === 1)
        go(made + left[i], left.slice(0, i) + left.slice(i + 1));
  };
  go("", digits);
  return [...out].map(Number);
}

/**
 * shownFrom are the numbers from 0 to 10 000 that buttons bring, and whether a way on may have been
 * missed: a button that leads past them is not followed, and - or ÷ may lead back from above, + from
 * below 0. The digits in another order are as many, so that they lead back from neither. ÷ works
 * only where nothing is left over.
 */
function shownFrom(
  start: number,
  buttons: readonly Button[],
): { shown: Set<number>; missed: boolean } {
  const shown = new Set([start]);
  const ordered = new Set<string>();
  const has = (...signs: string[]) =>
    buttons.some((b) => typeof b !== "string" && signs.includes(b.sign));
  const [fromAbove, fromBelow] = [has("-", "÷"), has("+")];
  let missed = false;
  const press = (now: number, button: Button): number[] => {
    if (button === "0 at the end") return [now * 10];
    if (button === "reorder") {
      const digits = [...String(now)].sort().join("");
      if (ordered.has(digits)) return [];
      ordered.add(digits);
      return ordersOf(digits);
    }
    const { sign, by } = button;
    if (sign === "÷") return now % by === 0 ? [now / by] : [];
    return [sign === "+" ? now + by : sign === "-" ? now - by : now * by];
  };
  for (const now of shown)
    for (const button of buttons)
      for (const next of press(now, button)) {
        if (next > largestNumber) missed ||= fromAbove;
        else if (next < 0) missed ||= fromBelow;
        else shown.add(next);
      }
  return { shown, missed };
}

/** restsFrom are the rests by a divisor that buttons can lead to, whatever the numbers are. */
function restsFrom(start: number, by: number, buttons: readonly Button[]): Set<number> {
  const rests = new Set([start % by]);
  const press = (rest: number, button: Button): number[] => {
    if (button === "reorder") return [rest];
    if (button === "0 at the end") return [rest * 10];
    if (button.sign === "+") return [rest + button.by];
    if (button.sign === "-") return [rest - button.by];
    if (button.sign === "×") return [rest * button.by];
    return Array.from({ length: by }, (_, k) => k).filter((k) => (k * button.by) % by === rest);
  };
  for (const rest of rests)
    for (const button of buttons)
      for (const next of press(rest, button)) rests.add(((next % by) + by) % by);
  return rests;
}

/** solveScreen answers want can, or which of the numbers offered can appear. */
export function solveScreen(which: boolean, g: ComeGivens, offered: Offered): Proof {
  const buttons = (g.does as string[]).map((word) => buttonOf(word)!);
  const { shown, missed } = shownFrom(g.number!, buttons);
  const by = buttons.includes("reorder") ? ofDigits : divisors;
  const open = (goal: number) =>
    missed && !shown.has(goal) && !by.some((d) => !restsFrom(g.number!, d, buttons).has(goal % d));
  const asked = which ? numbersOf(offered) : [g.goal as number];
  const untold = asked.find(open);
  if (untold !== undefined)
    return unsolved(
      `${untold} does not come among the numbers from 0 to ${largestNumber}, and no rest shows that it never can`,
      [],
    );
  if (which) return among(asked, (n) => shown.has(n), false, []);
  return solved({ truth: shown.has(g.goal as number) }, []);
}
