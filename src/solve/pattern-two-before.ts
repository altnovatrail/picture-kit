// A row of number cards whose statement tells that each card from the third on is the sum of the two
// before it: the given rule of next-in-row and missing-in-row of the solver of patterns.

import type { LineScene } from "../kinds/line.ts";
import { int, largestNumber, type Obj, type Problems, wholeOf } from "../read.ts";
import type { Thing } from "../things.ts";
import type { Proof } from "./proof.ts";
import { settle } from "./settle.ts";

/** The givens of a row whose rule is told: `rule`, and with it `total`, the sum of all its cards. */
export type TwoBeforeGivens = { rule?: "two-before"; total?: number };

/** Every given of a row whose rule is told. */
export const twoBeforeTakes: readonly string[] = ["rule", "total"];

const cardsLeast = 4;
const cardsMost = 10;

const has = (t: Thing, member: string) => typeof t === "object" && member in t;
const numberOf = (t: Thing) => wholeOf((t as { card: string }).card);

/** checkTwoBefore checks the givens and the row: number cards, one "?" and empty places. */
export function checkTwoBefore(
  ask: "next-in-row" | "missing-in-row",
  g: Obj,
  scene: unknown,
  problems: Problems,
): void {
  if (g.rule !== "two-before") {
    problems.push('givens.rule: must be "two-before", or left out with total');
    return;
  }
  if (g.total !== undefined) int(g.total, "givens.total", problems, 1, largestNumber);
  const line = scene as LineScene;
  if (line.kind !== "line" || line.style !== "row" || line.unseen !== undefined) {
    problems.push(
      "scene.kind: a row whose rule is two-before is number cards side by side, a line of style row",
    );
    return;
  }
  const things = line.things!;
  if (things.length < cardsLeast || things.length > cardsMost)
    problems.push(`things: a row by two-before has ${cardsLeast} to ${cardsMost} cards`);
  things.forEach((t, i) => {
    if (!has(t, "ask") && !has(t, "empty") && !(has(t, "card") && numberOf(t) !== undefined))
      problems.push(`things[${i}]: a row by two-before holds number cards, "?" and empty places`);
  });
  const asks = things.flatMap((t, i) => (has(t, "ask") ? [i] : []));
  if (asks.length !== 1)
    problems.push(`question.ask: ${ask} asks of one place, a "?", and the row has ${asks.length}`);
  else if ((asks[0] === things.length - 1) !== (ask === "next-in-row"))
    problems.push(
      ask === "next-in-row"
        ? 'question.ask: the "?" does not end the row; ask missing-in-row'
        : 'question.ask: the "?" ends the row; ask next-in-row',
    );
  if (g.total === undefined && !things.some((t) => has(t, "card")))
    problems.push("things: no card shows a number, and givens.total is not told");
}

/** solveTwoBefore tries every first card and keeps the rows that hold each number told. */
export function solveTwoBefore(scene: LineScene, g: TwoBeforeGivens): Proof {
  const things = scene.things!;
  const reads = things.map((_, i) => `things[${i}]`);
  const shown = things.flatMap((t, i) => (has(t, "card") ? [[i, numberOf(t)!] as const] : []));
  const row = (a: number, b: number) => {
    const out = [a, b];
    while (out.length < things.length) out.push(out.at(-1)! + out.at(-2)!);
    return out;
  };
  const sumOf = (cards: readonly number[]) => cards.reduce((all, v) => all + v, 0);
  // What one told number is of the first two cards: so many times the first and so many the second.
  const [ofFirst, ofSecond] = [row(1, 0), row(0, 1)];
  const [p, q, told] =
    shown.length > 0
      ? [ofFirst[shown[0]![0]]!, ofSecond[shown[0]![0]]!, shown[0]![1]]
      : [sumOf(ofFirst), sumOf(ofSecond), g.total!];
  const askAt = things.findIndex((t) => has(t, "ask"));
  const found = new Set<number>();
  for (let v = 0; v <= largestNumber; v++) {
    const [a, b] = q === 0 ? [told, v] : [v, (told - p * v) / q];
    if (b < 0 || !Number.isInteger(b)) continue;
    const cards = row(a, b);
    if (cards.some((c) => c > largestNumber) || shown.some(([i, c]) => cards[i] !== c)) continue;
    if (g.total !== undefined && sumOf(cards) !== g.total) continue;
    found.add(cards[askAt]!);
  }
  return settle(
    found,
    undefined,
    {
      none: "no such row of whole numbers holds the numbers told",
      many: "rows by the rule differ at the place asked",
    },
    reads,
  );
}
