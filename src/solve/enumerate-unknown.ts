// The question unknown-card of enumerate: cards with numbers and one or two with the same unknown
// number, told by the mean of all the cards and by the one in the middle when they lie in order.

import type { LineScene } from "../kinds/line.ts";
import { int, largestNumber, list, type Obj, oneOf, type Problems } from "../read.ts";
import {
  type AskedScene,
  type Asking,
  added,
  ascending,
  cardNumber,
  cardReads,
  checkCard,
  rowAlone,
} from "./enumerate-scenes.ts";
import { type Proof, sameValue, several, solved, unsolved } from "./proof.ts";

/**
 * The givens of `unknown-card`, each a whole number. numbers, two to nine, 0 to 1000 each, equal
 * ones too, are the cards whose numbers are known, and copies, 1 or 2, 1 when it is left out, is how
 * many more cards carry the unknown number. Beside a scene numbers is refused, and copies may be
 * told and is then the number of its cards "x". At most one of mean, 1 to 1000, the mean of all the
 * cards, and gap, −1000 to 1000, the middle number less the mean, 0 where they are equal; neither
 * where the statement tells nothing of them. from and to, the least and the most that the unknown
 * number may be, 0 to 10 000, 1 and 10 000 when they are left out, to not below from.
 */
export type UnknownCardGivens = {
  numbers?: number[];
  copies?: number;
  mean?: number;
  gap?: number;
  from?: number;
  to?: number;
};

/**
 * `unknown-card`: one or two cards carry the same unknown whole number, and it keeps givens.mean or
 * givens.gap. The middle number is the one in the middle when all the cards lie in order, the
 * unknown ones among them, and of an even count the number halfway between the two in the middle,
 * which may be a half. want is "number", the unknown one; "sum", all the numbers it can be added up;
 * "ways", how many numbers it can be; "middle", the middle number then; "middles", how many
 * different whole numbers can be the middle, halves not counted, which may be 0. Cards 14, 7, 18,
 * 10, 11, x and x with gap 0 let x be 5, 12 and 19, the sum 36. Every number from givens.from to
 * givens.to is tried. It reads a scene of a line, style row: every card, in any order, the unknown
 * ones `{"card": "x"}`, the others their numbers; or no scene, and givens.numbers. An answer is a
 * number. "number" and "middle" are not proved where several values fit, the ten smallest at most
 * the candidates; where no number fits none of the five has an answer. It refuses mean beside gap,
 * with no givens.to an answer that numbers above 10 000 change, as the ways where nothing is told,
 * a row with no card "x" or more than two, and a card with neither "x" nor a whole number.
 */
export type UnknownCardQuestion = {
  ask: "unknown-card";
  want: "number" | "sum" | "ways" | "middle" | "middles";
};

const wants = ["number", "sum", "ways", "middle", "middles"] as const;
const numberMost = 1000;
const [knownLeast, knownMost] = [2, 9];
/**
 * How far numbers above the largest are looked for, where the givens set no end: no one number that
 * a mean or a gap tells lies further.
 */
const beyond = 40_000;

const isUnknown = (t: unknown) =>
  typeof t === "object" && t !== null && "card" in t && t.card === "x";

/** checkRow reads the cards of a row, the unknown ones among them. */
function checkRow(scene: LineScene, g: Obj, problems: Problems): void {
  if (g.numbers !== undefined) problems.push("givens.numbers: the scene draws the numbers");
  if (!rowAlone(scene, "unknown-card", problems)) return;
  const things = scene.things!;
  const unknown = things.filter(isUnknown).length;
  if (unknown < 1 || unknown > 2)
    problems.push(
      `things: unknown-card reads one or two cards {"card": "x"}, and the row has ${unknown}`,
    );
  else if (g.copies !== undefined && g.copies !== unknown)
    problems.push(`givens.copies: the row has ${unknown} of its cards "x"`);
  const known = things.length - unknown;
  if (known < knownLeast || known > knownMost)
    problems.push(
      `things: unknown-card reads ${knownLeast} to ${knownMost} cards with numbers, and the row has ${known}`,
    );
  things.forEach((t, i) => {
    if (isUnknown(t)) return;
    if (typeof t === "object" && "card" in t)
      checkCard(t.card, [0, numberMost], `things[${i}]`, problems);
    else problems.push(`things[${i}]: unknown-card reads cards alone, as {"card": "14"}`);
  });
}

function check(q: Obj, g: Obj, scene: AskedScene | undefined, problems: Problems): void {
  oneOf(q.want, wants, "question.want", problems);
  if (g.copies !== undefined) int(g.copies, "givens.copies", problems, 1, 2);
  if (scene) checkRow(scene as LineScene, g, problems);
  else
    list(g.numbers, "givens.numbers", problems, knownLeast, knownMost).forEach((n, i) => {
      int(n, `givens.numbers[${i}]`, problems, 0, numberMost);
    });
  if (g.mean !== undefined) int(g.mean, "givens.mean", problems, 1, numberMost);
  if (g.gap !== undefined) int(g.gap, "givens.gap", problems, -numberMost, numberMost);
  if (g.mean !== undefined && g.gap !== undefined)
    problems.push("givens.gap: givens.mean is told; tell one of the two");
  const before = problems.length;
  const [from, to] = [
    g.from === undefined ? 1 : g.from,
    g.to === undefined ? largestNumber : g.to,
  ].map((n, i) => int(n, `givens.${i === 0 ? "from" : "to"}`, problems, 0, largestNumber)) as [
    number,
    number,
  ];
  if (problems.length === before && to < from)
    problems.push(`givens.to: ${to} is below the least the number may be, ${from}`);
  if (problems.length > 0 || g.to !== undefined) return;
  const [asked, told] = [q as UnknownCardQuestion, g as UnknownCardGivens];
  const proof = solve(asked, told, scene);
  if (proof.proved && !sameProof(proof, solve(asked, { ...told, to: beyond }, scene)))
    problems.push(
      `givens.to: a number above ${largestNumber} fits too, and the answer is another with it; tell the most that the number may be`,
    );
}

/** sameProof tells whether two proofs prove one answer. */
const sameProof = (a: Proof, b: Proof) => a.proved && b.proved && sameValue(a.answer, b.answer);

/** knownOf are the numbers of the known cards, and how many cards are unknown. */
function knownOf(
  scene: AskedScene | undefined,
  g: UnknownCardGivens,
): { known: number[]; copies: number } {
  if (!scene) return { known: g.numbers!, copies: g.copies ?? 1 };
  const things = (scene as LineScene).things!;
  const cards = things.filter((t) => !isUnknown(t)) as { card: string }[];
  return {
    known: cards.map(({ card }) => cardNumber(card)!),
    copies: things.length - cards.length,
  };
}

function solve(
  { want }: UnknownCardQuestion,
  g: UnknownCardGivens,
  scene: AskedScene | undefined,
): Proof {
  const { known, copies } = knownOf(scene, g);
  const reads = cardReads(scene);
  const [from, to] = [g.from ?? 1, g.to ?? largestNumber];
  const count = known.length + copies;
  const numbers: number[] = [];
  const middles = new Set<number>();
  for (let x = from; x <= to; x++) {
    const row = [...known, ...Array.from({ length: copies }, () => x)].sort((a, b) => a - b);
    // Twice the middle number is whole for an even count too, and so is every step with it.
    const twice = row[(count - 1) >> 1]! + row[count >> 1]!;
    const total = added(row);
    if (g.mean !== undefined && total !== g.mean * count) continue;
    if (g.gap !== undefined && twice * count !== 2 * (total + g.gap * count)) continue;
    numbers.push(x);
    middles.add(twice / 2);
  }
  if (numbers.length === 0)
    return unsolved(`no whole number from ${from} to ${to} on the unknown card fits`, reads);
  if (want === "sum") return solved({ number: added(numbers) }, reads);
  if (want === "ways") return solved({ number: numbers.length }, reads);
  if (want === "middles")
    return solved({ number: [...middles].filter(Number.isInteger).length }, reads);
  const found = want === "number" ? numbers : ascending(middles);
  if (found.length === 1) return solved({ number: found[0]! }, reads);
  return several(
    found,
    want === "number"
      ? "several numbers fit"
      : `${numbers.length} numbers fit, and their middles differ`,
    reads,
  );
}

export const unknownCard: Asking<UnknownCardQuestion, UnknownCardGivens> = {
  members: ["want"],
  takes: ["numbers", "copies", "mean", "gap", "from", "to"],
  reads: ["line"],
  check,
  solve,
};
