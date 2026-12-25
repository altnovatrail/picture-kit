import type { CoinsScene } from "../kinds/coins.ts";
import { int, isObj, largestNumber, list, only, type Problems } from "../read.ts";
import { sameThing, wordOf } from "../things.ts";
import { listOf } from "../words.ts";
import type { HolderRef } from "./groups.ts";
import { noScene, type Offered, type Proof, type Solver, solved, unsolved } from "./proof.ts";
import { askOf, flagOf, namedGroups, noGivens, refOf, sceneless } from "./question.ts";

/** A good on the shelf of a scene of coins, by its index in goods or by its label. */
export type GoodRef = number | string;

/** One line of what is bought: a good on the shelf, and how many of it, 1 to 9. */
export type Bought = { good: GoodRef; count: number };

/**
 * The questions about a scene of coins. A price is the question's own,
 * price, or the tag of a good on the shelf, good — the tag is the price of
 * all the copies it stands under —, or what the things of buy cost together:
 * 1 to 3 goods, none named twice, each its tag × its count, at most 10 000 in
 * all. A question gives exactly one of those its type names; can-pay takes
 * no buy, and cost buy alone. A good with a count over 1 on the shelf has a
 * pack's tag, so buy refuses it.
 * Money is the coins and notes of one group, in, or of all the groups; a
 * coin or note shown with "?", or a price tag that is not a whole number,
 * cannot be read, so a question that needs it is refused.
 *
 * - `total`: how much the money is worth, a number.
 * - `can-pay`: whether the money pays the price, a truth: it is enough,
 *   change given; with exact, some of the coins and notes make the price
 *   exactly, every sum of them tried.
 * - `fewest-coins`: the fewest coins and notes, alike, that make the price
 *   exactly: from the money itself, each piece once; with any, from the
 *   values the money shows, as many of each as needed. A price they cannot
 *   make has no answer.
 * - `impossible-price`: which of the prices the task's options offer the
 *   money cannot pay exactly, a number; the money as fewest-coins takes it,
 *   each piece once, or with any the values it shows, as many of each as
 *   needed. The options are two different whole numbers or more, 1 to 10 000,
 *   and nothing else. Where the money pays every one, or two or more cannot
 *   be paid, there is no answer.
 * - `change`: the change from paying the price with paid, or with all the
 *   money when paid is not given, a number; less than the price has no
 *   answer.
 * - `cost`: what the things of buy cost together, a number. It reads tags
 *   alone: a scene that shows money is refused.
 * - `least-cost`: the least money for exactly so many things, 2 to 100, of
 *   one thing sold in two or three ways, a number. The goods of the shelf
 *   are those ways: all the same thing, each with a count of its own — 1,
 *   left out, is a single one — and a tag for all its copies, and each is
 *   bought as many times as wished. Another thing or money in the scene is
 *   refused. A number of things the packs do not make, or more things for
 *   the same money or less, has no answer.
 * - `which-holder-most`, `which-holder-fewest`: the group with the most or
 *   the least money, named by its label as a text; every group needs a label.
 *   A tie has no answer.
 * - `difference`: how much more money one group holds than the other, a
 *   number.
 * - `missing-coin`: what the coins or notes shown with "?" are each worth,
 *   when the money is worth total, or the price of good or of buy, a number; the "?"
 *   stands on one item of the money, which it reads too. A worth that is no
 *   whole number from 1 has no answer.
 *
 * It takes no givens.
 */
export type CoinsQuestion =
  | { ask: "total"; in?: HolderRef }
  | { ask: "can-pay"; price?: number; good?: GoodRef; in?: HolderRef; exact?: boolean }
  | {
      ask: "fewest-coins";
      price?: number;
      good?: GoodRef;
      buy?: Bought[];
      in?: HolderRef;
      any?: boolean;
    }
  | { ask: "impossible-price"; in?: HolderRef; any?: boolean }
  | {
      ask: "change";
      price?: number;
      good?: GoodRef;
      buy?: Bought[];
      paid?: number;
      in?: HolderRef;
    }
  | { ask: "cost"; buy: Bought[] }
  | { ask: "least-cost"; things: number }
  | { ask: "which-holder-most" | "which-holder-fewest" }
  | { ask: "difference"; a: HolderRef; b: HolderRef }
  | { ask: "missing-coin"; total?: number; good?: GoodRef; buy?: Bought[]; in?: HolderRef };

const members = {
  total: ["in"],
  "can-pay": ["price", "good", "in", "exact"],
  "fewest-coins": ["price", "good", "buy", "in", "any"],
  "impossible-price": ["in", "any"],
  change: ["price", "good", "buy", "paid", "in"],
  cost: ["buy"],
  "least-cost": ["things"],
  "which-holder-most": [],
  "which-holder-fewest": [],
  difference: ["a", "b"],
  "missing-coin": ["total", "good", "buy", "in"],
} as const;

/** The largest price or sum a question names: the searches below run up to it. */
const top = 100000;
/** The largest cost of the things bought, and the largest price impossible-price is offered. */
const topBought = largestNumber;
const whole = /^[0-9]+$/;

const groupsOf = (scene: CoinsScene) => scene.groups ?? [];
const goodsOf = (scene: CoinsScene) => scene.goods ?? [];

/** A piece is one coin or note, its value NaN when it shows "?". */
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
          const shown = item.coin ?? item.note;
          const value = shown === "?" ? Number.NaN : (shown as number);
          return Array.from({ length: item.count ?? 1 }, () => ({
            value,
            path: `groups[${i}].items[${j}]`,
          }));
        }),
  );
}

const readsOf = (pieces: readonly Piece[]) => [...new Set(pieces.map((p) => p.path))];
const sum = (pieces: readonly Piece[]) => pieces.reduce((s, p) => s + p.value, 0);

/** priceOf is the price or total a question names, and the paths of the goods it read, if any. */
function priceOf(
  scene: CoinsScene,
  q: { price?: number; total?: number; good?: GoodRef; buy?: Bought[] },
) {
  const given = q.price ?? q.total;
  if (given !== undefined) return { price: given, reads: [] };
  const goods = goodsOf(scene);
  const bought = (q.buy ?? [{ good: q.good!, count: 1 }]).map(({ good, count }) => ({
    at: typeof good === "number" ? good : goods.findIndex((g) => g.label === good),
    count,
  }));
  return {
    price: bought.reduce((s, b) => s + Number(goods[b.at]!.price) * b.count, 0),
    reads: bought.map((b) => `goods[${b.at}]`),
  };
}

/** tagOf reads the tag of a good for a question, at the path that needs it: a whole number from 1. */
function tagOf(
  scene: CoinsScene,
  at: number,
  path: string,
  problems: Problems,
): number | undefined {
  const tag = goodsOf(scene)[at]!.price;
  if (whole.test(tag) && Number(tag) >= 1 && Number(tag) <= top) return Number(tag);
  problems.push(`${path}: goods[${at}] has the price ${tag}, not a whole number from 1 to ${top}`);
  return undefined;
}

/** checkBuy reads the things bought: each good once, sold singly, and all of them within topBought. */
function checkBuy(buy: unknown, scene: CoinsScene, problems: Problems): void {
  const goods = goodsOf(scene);
  const before = problems.length;
  const seen = new Map<number, number>();
  let price = 0;
  list(buy, "question.buy", problems, 1, 3).forEach((b, i) => {
    const path = `question.buy[${i}]`;
    if (!isObj(b)) {
      problems.push(`${path}: must be a good and a count, as {"good": 0, "count": 1}`);
      return;
    }
    only(b, ["good", "count"], path, problems, "a thing bought");
    const count = int(b.count, `${path}.count`, problems, 1, 9);
    const labels = goods.map((g) => g.label);
    const at = refOf(b.good, labels, "goods", `${path}.good`, problems);
    if (at === undefined) return;
    if (seen.has(at))
      problems.push(`${path}.good: is the same good as question.buy[${seen.get(at)}]`);
    else seen.set(at, i);
    const copies = goods[at]!.count ?? 1;
    if (copies > 1)
      problems.push(`${path}.good: goods[${at}] is a pack of ${copies} with one price for all`);
    price += (tagOf(scene, at, `${path}.good`, problems) ?? 0) * count;
  });
  if (problems.length === before && price > topBought)
    problems.push(`question.buy: costs ${price}, more than ${topBought}`);
}

/** checkPacks reads the shelf of least-cost: one thing, in two or three packs of different sizes. */
function checkPacks(scene: CoinsScene, problems: Problems): void {
  const goods = goodsOf(scene);
  if (goods.length < 2 || goods.length > 3)
    problems.push("goods: least-cost compares two or three ways to buy one thing");
  goods.forEach((g, i) => {
    const copies = g.count ?? 1;
    if (!sameThing(g.thing, goods[0]!.thing))
      problems.push(
        `goods[${i}]: is ${wordOf(g.thing, copies)}, and least-cost buys one thing, ${wordOf(goods[0]!.thing, goods[0]!.count ?? 1)}`,
      );
    const first = goods.findIndex((o) => (o.count ?? 1) === copies);
    if (first !== i) problems.push(`goods[${i}].count: is the same as that of goods[${first}]`);
    tagOf(scene, i, "question.ask", problems);
  });
}

/** pricesOf are the prices the options offer, each once. */
const pricesOf = (offered: Offered | undefined) => [
  ...new Set((offered?.options ?? []).flatMap((o) => ("number" in o ? [o.number] : []))),
];

/** checkPrices reads the options of impossible-price: two different whole prices or more. */
function checkPrices(offered: Offered | undefined, problems: Problems): void {
  (offered?.options ?? []).forEach((o, i) => {
    if (!("number" in o && Number.isInteger(o.number) && o.number >= 1 && o.number <= topBought))
      problems.push(
        `options[${i}]: impossible-price offers prices, each a whole number from 1 to ${topBought}`,
      );
  });
  if (pricesOf(offered).length < 2)
    problems.push("options: impossible-price asks which of the prices offered; offer two or more");
}

function check(
  question: unknown,
  givens: unknown,
  scene: CoinsScene | undefined,
  offered?: Offered,
): string[] {
  const problems: Problems = [];
  noGivens(givens, problems);
  const read = askOf(question, members, problems);
  if (!read) return problems;
  if (!scene) {
    sceneless(read.ask, "a scene of coins", problems);
    return problems;
  }
  const { q, ask } = read;
  const groups = groupsOf(scene);
  const labels = groups.map((g) => g.label);
  const tagsAlone = ask === "cost" || ask === "least-cost";
  if (tagsAlone && groups.length > 0)
    problems.push(`groups: ${ask} reads the prices alone, and the scene shows money`);
  if (!tagsAlone && groups.length === 0 && !(ask === "change" && q.paid !== undefined))
    problems.push(`question.ask: ${ask} counts money, and the scene shows none`);
  if (q.in !== undefined) refOf(q.in, labels, "groups", "question.in", problems);
  const amount = ask === "missing-coin" ? "total" : "price";
  if (ask === "can-pay" || ask === "fewest-coins" || ask === "change" || ask === "missing-coin") {
    const ways = members[ask].filter((m) => m === amount || m === "good" || m === "buy");
    if (ways.filter((m) => q[m] !== undefined).length !== 1)
      problems.push(
        `question: must give ${ways.length === 2 ? "either" : "one of"} ${ways.slice(0, -1).join(", ")} or ${ways.at(-1)}, ${ask === "missing-coin" ? "what the money is worth" : "the price to pay"}`,
      );
    if (q[amount] !== undefined) int(q[amount], `question.${amount}`, problems, 1, top);
    if (q.good !== undefined) {
      const names = goodsOf(scene).map((g) => g.label);
      const at = refOf(q.good, names, "goods", "question.good", problems);
      if (at !== undefined) tagOf(scene, at, "question.good", problems);
    }
  }
  if (ask === "cost" || q.buy !== undefined) checkBuy(q.buy, scene, problems);
  if (ask === "least-cost") {
    int(q.things, "question.things", problems, 2, 100);
    checkPacks(scene, problems);
  }
  if (ask === "impossible-price") checkPrices(offered, problems);
  if (ask === "change" && q.paid !== undefined) int(q.paid, "question.paid", problems, 1, top);
  flagOf(q.exact, "question.exact", problems);
  flagOf(q.any, "question.any", problems);
  if (ask === "which-holder-most" || ask === "which-holder-fewest")
    namedGroups(labels, ask, problems);
  if (ask === "difference") {
    const a = refOf(q.a, labels, "groups", "question.a", problems);
    const b = refOf(q.b, labels, "groups", "question.b", problems);
    if (a !== undefined && a === b) problems.push("question.b: is the same group as question.a");
  }
  if (problems.length > 0 || (ask === "change" && q.paid !== undefined)) return problems;
  const read_ =
    ask === "difference"
      ? [q.a as HolderRef, q.b as HolderRef]
      : ask === "which-holder-most" || ask === "which-holder-fewest" || q.in === undefined
        ? undefined
        : [q.in as HolderRef];
  const asked: string[] = [];
  groups.forEach((g, i) => {
    if (read_ && !read_.some((h) => h === i || h === g.label)) return;
    g.items.forEach((item, j) => {
      if ((item.coin ?? item.note) === "?") asked.push(`groups[${i}].items[${j}]`);
    });
  });
  if (ask !== "missing-coin")
    for (const at of asked) problems.push(`${at}: shows ? for its value, which ${ask} has to read`);
  else if (asked.length !== 1)
    problems.push(
      asked.length === 0
        ? "question.ask: missing-coin finds the value shown with ?, and the money shows none"
        : `question.ask: missing-coin finds one value shown with ?, and ${listOf(asked)} show ? each`,
    );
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

/**
 * cheapestOf is the least money for exactly m things, for each m up to most, each pack bought as
 * many times as wished; infinite where the packs do not make m.
 */
function cheapestOf(packs: readonly { count: number; price: number }[], most: number): number[] {
  const best = [0];
  for (let m = 1; m <= most; m++)
    best.push(
      Math.min(
        ...packs.map((p) =>
          p.count > m ? Number.POSITIVE_INFINITY : best[m - p.count]! + p.price,
        ),
      ),
    );
  return best;
}

/** leastCost answers least-cost, once more things for the same money or less are ruled out. */
function leastCost(scene: CoinsScene, things: number): Proof {
  const packs = goodsOf(scene).map((g) => ({ count: g.count ?? 1, price: Number(g.price) }));
  const reads = packs.map((_, i) => `goods[${i}]`);
  // The cheapest way to more things holds no pack it could do without, or without that pack it
  // would be cheaper still: so it has fewer things over than the largest pack holds.
  const best = cheapestOf(packs, things + Math.max(...packs.map((p) => p.count)) - 1);
  const cost = best[things]!;
  if (cost === Number.POSITIVE_INFINITY)
    return unsolved(`the packs do not make exactly ${things}`, reads);
  const more = best.findIndex((c, m) => m > things && c <= cost);
  if (more > 0)
    return unsolved(
      `${more} cost ${best[more]}, no more than ${things}, which cost ${cost}`,
      reads,
    );
  return solved({ number: cost }, reads);
}

function solve(
  scene: CoinsScene | undefined,
  question: CoinsQuestion,
  _givens?: Record<string, never>,
  offered?: Offered,
): Proof {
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
    case "impossible-price": {
      const pieces = piecesOf(scene, question.in);
      const values = pieces.map((p) => p.value);
      const offers = pricesOf(offered);
      const cannot = offers.filter((p) => fewestOf(values, p, question.any === true) === undefined);
      if (cannot.length === 1) return solved({ number: cannot[0]! }, readsOf(pieces));
      return unsolved(
        cannot.length === 0
          ? `the money pays every one of ${offers.join(", ")}`
          : `the money pays none of ${cannot.join(", ")}`,
        readsOf(pieces),
      );
    }
    case "cost": {
      const { price, reads } = priceOf(scene, question);
      return solved({ number: price }, reads);
    }
    case "least-cost":
      return leastCost(scene, question.things);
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
      return unsolved(`${listOf(at)} hold ${best} each, a tie`, reads);
    }
    case "difference": {
      const a = piecesOf(scene, question.a);
      const b = piecesOf(scene, question.b);
      return solved({ number: Math.abs(sum(a) - sum(b)) }, [...readsOf(a), ...readsOf(b)]);
    }
    case "missing-coin": {
      const pieces = piecesOf(scene, question.in);
      const { price: total, reads } = priceOf(scene, question);
      const all = [...readsOf(pieces), ...reads];
      const asked = pieces.filter((p) => Number.isNaN(p.value));
      const left = total - sum(pieces.filter((p) => !Number.isNaN(p.value)));
      const each = left / asked.length;
      if (!Number.isInteger(each) || each < 1)
        return unsolved(
          `the money shown is worth ${total - left}, and the rest of ${total}, ${left}, is no whole worth from 1 for ${asked.length === 1 ? "the piece" : `each of ${asked.length} pieces`} shown with ?`,
          all,
        );
      return solved({ number: each }, all);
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
