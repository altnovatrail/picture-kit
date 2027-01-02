// Number cards chosen without regard to their order: the question best-chosen of enumerate, and the
// sets of cards that how-many-chosen counts by what their sum or their product keeps.

import { int, type Obj, oneOf, type Problems } from "../read.ts";
import { chosen } from "./enumerate-asks.ts";
import {
  type AskedScene,
  type Asking,
  added,
  cardReads,
  cardsOf,
  checkCards,
  distinct,
  multiplied,
} from "./enumerate-scenes.ts";
import { solved } from "./proof.ts";
import { checkNumberTest, passes, type SortTest } from "./sorting.ts";

/** What the sum or the product of chosen cards keeps, in `how-many-chosen`: a test of a whole number (SortTest), as `{"parity": "odd"}`, `{"leaves": {"by": 3, "left": 0}}`, `{"more-than": 22}` or `{"less-than": 10}`. */
export type SetClue = Exclude<SortTest, { color: unknown } | { shape: unknown }>;

/** The givens of `best-chosen`: numbers, three to eight different whole numbers from −100 to 100, left out where a scene shows them; size, how many of them are taken, 2 to 5, fewer than there are. */
export type BestChosenGivens = { numbers?: number[]; size?: number };

/**
 * `best-chosen`: givens.size of some number cards are taken, and their product or their sum, as does
 * says, is the largest or the smallest, as which says, a number, which may be below 0. Three of −7,
 * −4, −1, 2, 3 and 5 make a product of 140 at the most. It reads a scene of line, style row, with
 * three to eight number cards and nothing more, one below zero written "-5", or givens.numbers, never
 * both. Every choice is tried. It refuses a number that stands twice and an answer beyond 1 000 000
 * on either side of 0.
 */
export type BestChosenQuestion = {
  ask: "best-chosen";
  which: "most" | "least";
  does: "product" | "sum";
};

const answerMost = 1_000_000;
const setsMost = 1_000_000;
/** The most cards to choose from, and the most where any number of them may be taken. */
const cardsMost = 40;
const freeMost = 16;

/** choices gives every choice of so many of some numbers, of any number of them with no size. */
function* choices(
  numbers: readonly number[],
  size: number | undefined,
  from = 0,
  taken: readonly number[] = [],
): Generator<readonly number[]> {
  if (size === undefined || taken.length === size) yield taken;
  if (taken.length === size) return;
  for (let i = from; i < numbers.length; i++)
    yield* choices(numbers, size, i + 1, [...taken, numbers[i]!]);
}

const made = (does: "product" | "sum", taken: readonly number[]) =>
  does === "sum" ? added(taken) : multiplied(taken);

function best({ which, does }: BestChosenQuestion, numbers: readonly number[], size: number) {
  let out: number | undefined;
  for (const taken of choices(numbers, size)) {
    const value = made(does, taken);
    if (out === undefined || (which === "most" ? value > out : value < out)) out = value;
  }
  return out!;
}

function check(q: Obj, g: Obj, scene: AskedScene | undefined, problems: Problems): void {
  oneOf(q.which, ["most", "least"], "question.which", problems);
  oneOf(q.does, ["product", "sum"], "question.does", problems);
  const before = problems.length;
  const numbers = checkCards("best-chosen", g, "numbers", scene, [3, 8], [-100, 100], problems);
  if (problems.length === before) distinct(numbers, scene ? "things" : "givens.numbers", problems);
  const size = int(g.size, "givens.size", problems, 2, 5);
  if (problems.length > 0) return;
  if (size >= numbers.length)
    problems.push(`givens.size: ${size} of ${numbers.length} cards leave none; take fewer`);
  else if (Math.abs(best(q as BestChosenQuestion, numbers, size)) > answerMost)
    problems.push(`question.does: the answer is beyond ${answerMost}; give smaller numbers`);
}

export const bestChosen: Asking<BestChosenQuestion, BestChosenGivens> = {
  members: ["which", "does"],
  takes: ["numbers", "size"],
  reads: ["line"],
  check,
  solve: (q, g, scene) =>
    solved(
      { number: best(q, scene?.kind === "line" ? cardsOf(scene) : g.numbers!, g.size!) },
      cardReads(scene),
    ),
};

/** The givens of how-many-chosen of number cards, as its check leaves them. */
type Sets = { numbers: readonly number[]; size?: number; sum?: SetClue; product?: SetClue };

/** setsKept counts the choices of cards whose sum or product keeps the clue. */
export function setsKept({ numbers, size, sum, product }: Sets): number {
  const [first, last] = numbers as [number, number];
  const cards = Array.from({ length: last - first + 1 }, (_, i) => first + i);
  const does = sum ? "sum" : "product";
  const clue = sum ?? product!;
  let count = 0;
  for (const taken of choices(cards, size)) if (passes(clue, made(does, taken))) count++;
  return count;
}

/** checkSets reads how-many-chosen of number cards from the first to the last, in the place of a count. */
export function checkSets(g: Obj, problems: Problems): void {
  for (const m of ["count", "ordered", "parts"])
    if (g[m] !== undefined)
      problems.push(`givens.${m}: givens.numbers stand in its place; leave it out`);
  const before = problems.length;
  const ends = Array.isArray(g.numbers) ? (g.numbers as unknown[]) : [];
  if (ends.length !== 2) {
    problems.push("givens.numbers: must be the first and the last number of the cards, as [1, 11]");
    return;
  }
  const [first, last] = ends.map((n, i) => int(n, `givens.numbers[${i}]`, problems, 1, 100));
  const cards = last! - first! + 1;
  if (problems.length === before && (cards < 2 || cards > cardsMost))
    problems.push(
      `givens.numbers: must be 2 to ${cardsMost} cards, the first number below the last`,
    );
  if (g.size !== undefined) int(g.size, "givens.size", problems, 1, 6);
  const told = (["sum", "product"] as const).filter((m) => g[m] !== undefined);
  if (told.length !== 1) {
    problems.push("givens: number cards are chosen by a clue of their sum or of their product");
    return;
  }
  const [does] = told;
  checkNumberTest(g[does!], `givens.${does}`, problems);
  if (problems.length > before) return;
  const size = g.size as number | undefined;
  if (size === undefined) {
    if (does === "product") problems.push("givens.size: no card at all has no product; give it");
    if (cards > freeMost)
      problems.push(`givens.numbers: any number of cards is taken of at most ${freeMost}`);
  } else if (size > cards) problems.push(`givens.size: ${size} cannot be chosen of ${cards}`);
  if (problems.length > before) return;
  const all = size === undefined ? 2 ** cards : chosen(cards, size, false);
  if (all > setsMost) problems.push(`givens.size: more than ${setsMost} sets; choose fewer`);
  else if (setsKept(g as Sets) === all)
    problems.push(`givens.${does}: every choice of cards keeps it, so it tells nothing`);
}
