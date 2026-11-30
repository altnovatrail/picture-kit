import type { CoinsScene } from "../kinds/coins.ts";
import { int, type Problems } from "../read.ts";
import type { HolderRef } from "./groups.ts";
import { noScene, type Proof, type Solver, solved, unsolved } from "./proof.ts";
import { askOf, flagOf, namedGroups, noGivens, refOf } from "./question.ts";

/** A good on the shelf of a scene of coins, by its index in goods or by its label. */
export type GoodRef = number | string;

/**
 * The questions about a scene of coins. A price is the question's own,
 * price, or the tag of a good on the shelf, good — the tag is the price of
 * all the copies it stands under. Money is the coins and notes of one group,
 * in, or of all the groups; a coin or note shown with "?", or a price tag
 * that is not a whole number, cannot be read, so a question that needs it is
 * refused.
 *
 * - `total`: how much the money is worth, a number.
 * - `can-pay`: whether the money pays the price, a truth: it is enough,
 *   change given; with exact, some of the coins and notes make the price
 *   exactly, every sum of them tried.
 * - `fewest-coins`: the fewest coins and notes, alike, that make the price
 *   exactly: from the money itself, each piece once; with any, from the
 *   values the money shows, as many of each as needed. A price they cannot
 *   make has no answer.
 * - `change`: the change from paying the price with paid, or with all the
 *   money when paid is not given, a number; less than the price has no
 *   answer.
 * - `which-holder-most`, `which-holder-fewest`: the group with the most or
 *   the least money, named by its label as a text; every group needs a label.
 *   A tie has no answer.
 *
 * It takes no givens.
 */
export type CoinsQuestion =
  | { ask: "total"; in?: HolderRef }
  | { ask: "can-pay"; price?: number; good?: GoodRef; in?: HolderRef; exact?: boolean }
  | { ask: "fewest-coins"; price?: number; good?: GoodRef; in?: HolderRef; any?: boolean }
  | { ask: "change"; price?: number; good?: GoodRef; paid?: number; in?: HolderRef }
  | { ask: "which-holder-most" | "which-holder-fewest" };

const members = {
  total: ["in"],
  "can-pay": ["price", "good", "in", "exact"],
  "fewest-coins": ["price", "good", "in", "any"],
  change: ["price", "good", "paid", "in"],
  "which-holder-most": [],
  "which-holder-fewest": [],
} as const;

/** The largest price or sum a question names: the searches below run up to it. */
const top = 100000;
const whole = /^[0-9]+$/;

const groupsOf = (scene: CoinsScene) => scene.groups ?? [];
const goodsOf = (scene: CoinsScene) => scene.goods ?? [];

type Piece = { value: number; path: string };

/** piecesOf lists every coin and note of the money, one by one, with the path of its item. */
function piecesOf(scene: CoinsScene, holder: HolderRef | undefined): Piece[] {
  const groups = groupsOf(scene);
  const at =
    holder === undefined
      ? undefined
      : typeof holder === "number"
        ? holder
        : groups.findIndex((g) => g.label === holder);
  return groups.flatMap((g, i) =>
    at !== undefined && i !== at
      ? []
      : g.items.flatMap((item, j) => {
          const value = (item.coin ?? item.note) as number;
          return Array.from({ length: item.count ?? 1 }, () => ({
            value,
            path: `groups[${i}].items[${j}]`,
          }));
        }),
  );
}

const readsOf = (pieces: readonly Piece[]) => [...new Set(pieces.map((p) => p.path))];
const sum = (pieces: readonly Piece[]) => pieces.reduce((s, p) => s + p.value, 0);

/** priceOf is the price a question names, and the path of the good it read, if any. */
function priceOf(scene: CoinsScene, q: { price?: number; good?: GoodRef }) {
  if (q.price !== undefined) return { price: q.price, reads: [] };
  const goods = goodsOf(scene);
  const at = typeof q.good === "number" ? q.good : goods.findIndex((g) => g.label === q.good);
  return { price: Number(goods[at]!.price), reads: [`goods[${at}]`] };
}

function check(question: unknown, givens: unknown, scene: CoinsScene | undefined): string[] {
  const problems: Problems = [];
  noGivens(givens, problems);
  const read = askOf(question, members, problems);
  if (!read || !scene) return problems;
  const { q, ask } = read;
  const groups = groupsOf(scene);
  const labels = groups.map((g) => g.label);
  if (groups.length === 0 && !(ask === "change" && q.paid !== undefined))
    problems.push(`question.ask: ${ask} counts money, and the scene shows none`);
  if (q.in !== undefined) refOf(q.in, labels, "groups", "question.in", problems);
  if (ask === "can-pay" || ask === "fewest-coins" || ask === "change") {
    if ((q.price === undefined) === (q.good === undefined))
      problems.push("question: must give either price or good, the price to pay");
    if (q.price !== undefined) int(q.price, "question.price", problems, 1, top);
    if (q.good !== undefined) {
      const goods = goodsOf(scene);
      const at = refOf(
        q.good,
        goods.map((g) => g.label),
        "goods",
        "question.good",
        problems,
      );
      const tag = at === undefined ? "" : goods[at]!.price;
      if (at !== undefined && !(whole.test(tag) && Number(tag) >= 1 && Number(tag) <= top))
        problems.push(
          `question.good: goods[${at}] has the price ${tag}, not a whole number from 1 to ${top}`,
        );
    }
  }
  if (ask === "change" && q.paid !== undefined) int(q.paid, "question.paid", problems, 1, top);
  flagOf(q.exact, "question.exact", problems);
  flagOf(q.any, "question.any", problems);
  if (ask === "which-holder-most" || ask === "which-holder-fewest")
    namedGroups(labels, ask, problems);
  if (problems.length > 0 || (ask === "change" && q.paid !== undefined)) return problems;
  const holder = q.in as HolderRef | undefined;
  groups.forEach((g, i) => {
    g.items.forEach((item, j) => {
      const inside = holder === undefined || holder === i || holder === g.label;
      if (inside && (item.coin ?? item.note) === "?")
        problems.push(`groups[${i}].items[${j}]: shows ? for its value, which ${ask} has to read`);
    });
  });
  return problems;
}

/**
 * fewestOf is the fewest of values that make amount exactly: each value once, or with reuse as
 * many times as needed; undefined when none do. It tries every sum up to amount.
 */
function fewestOf(values: readonly number[], amount: number, reuse: boolean): number | undefined {
  const none = Number.POSITIVE_INFINITY;
  const best = new Array<number>(amount + 1).fill(none);
  best[0] = 0;
  for (const v of values) {
    if (reuse) for (let s = v; s <= amount; s++) best[s] = Math.min(best[s]!, best[s - v]! + 1);
    else for (let s = amount; s >= v; s--) best[s] = Math.min(best[s]!, best[s - v]! + 1);
  }
  return best[amount] === none ? undefined : best[amount];
}

function solve(scene: CoinsScene | undefined, question: CoinsQuestion): Proof {
  if (!scene) return noScene;
  switch (question.ask) {
    case "total": {
      const pieces = piecesOf(scene, question.in);
      return solved({ number: sum(pieces) }, readsOf(pieces));
    }
    case "can-pay": {
      const pieces = piecesOf(scene, question.in);
      const { price, reads } = priceOf(scene, question);
      const all = [...readsOf(pieces), ...reads];
      const pays = question.exact
        ? fewestOf(
            pieces.map((p) => p.value),
            price,
            false,
          ) !== undefined
        : sum(pieces) >= price;
      return solved({ truth: pays }, all);
    }
    case "fewest-coins": {
      const pieces = piecesOf(scene, question.in);
      const { price, reads } = priceOf(scene, question);
      const all = [...readsOf(pieces), ...reads];
      const values = question.any
        ? [...new Set(pieces.map((p) => p.value))]
        : pieces.map((p) => p.value);
      const k = fewestOf(values, price, question.any === true);
      if (k === undefined) return unsolved(`no coins and notes of the money make ${price}`, all);
      return solved({ number: k }, all);
    }
    case "change": {
      const pieces = question.paid === undefined ? piecesOf(scene, question.in) : [];
      const paid = question.paid ?? sum(pieces);
      const { price, reads } = priceOf(scene, question);
      const all = [...readsOf(pieces), ...reads];
      if (paid < price) return unsolved(`${paid} is less than the price, ${price}`, all);
      return solved({ number: paid - price }, all);
    }
    case "which-holder-most":
    case "which-holder-fewest": {
      const groups = groupsOf(scene);
      const worth = groups.map((_, i) => piecesOf(scene, i));
      const reads = worth.flatMap((p, i) => [...readsOf(p), `groups[${i}].label`]);
      const values = worth.map(sum);
      const best = question.ask === "which-holder-most" ? Math.max(...values) : Math.min(...values);
      const at = groups.filter((_, i) => values[i] === best).map((g) => g.label!);
      if (at.length === 1) return solved({ text: at[0]! }, reads);
      return unsolved(`${at.join(" and ")} hold ${best} each, a tie`, reads);
    }
  }
}

/**
 * The facts of a scene of coins are its coins and notes whose value shows,
 * each item with its count, and its goods whose price is a whole number.
 */
function facts(scene: CoinsScene): string[] {
  return [
    ...groupsOf(scene).flatMap((g, i) =>
      g.items.flatMap((item, j) =>
        (item.coin ?? item.note) === "?" ? [] : [`groups[${i}].items[${j}]`],
      ),
    ),
    ...goodsOf(scene).flatMap((g, k) => (whole.test(g.price) ? [`goods[${k}]`] : [])),
  ];
}

/** coinsSolver counts the money of a scene of coins: the questions of CoinsQuestion. */
export const coinsSolver: Solver<CoinsScene, CoinsQuestion, Record<string, never>> = {
  name: "coins",
  kinds: ["coins"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
