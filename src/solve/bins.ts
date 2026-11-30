import { allItems, type BinsScene, capacityOf, loadOf, lookOf, waitingOf } from "../kinds/bins.ts";
import { oneOf, type Problems } from "../read.ts";
import { noScene, type Proof, type Solver, solved, unsolved } from "./proof.ts";
import { askOf, noGivens, refOf, sceneless } from "./question.ts";

/**
 * The questions of bins and the items to pack in them. A bin holds items
 * whose sizes add up to its capacity at most; the items in a bin stay
 * there, and the items waiting may go into any bin they fit, each whole and
 * once. A bin is named by its label, or by its index among the bins.
 *
 * - `load`: how much the bin `of` holds, a number.
 * - `room`: how much more the bin `of` takes, a number.
 * - `total`: the sizes of every item, waiting or packed, added up, a number.
 * - `fits`: whether every item waiting fits into the bins at once, a truth.
 * - `most-items`: the most items waiting that fit into the bins at once, a
 *   number.
 * - `most-load`: the largest total of items waiting that fits into the bins
 *   at once, a number — the heaviest load a lorry can take.
 * - `fewest-bins`: the fewest bins of the bins' one capacity that hold every
 *   item, those packed now too, a number; none when an item is larger.
 * - `closest-split`: the least difference between the fullest bin and the
 *   emptiest once every item waiting is put into one, within capacities if
 *   the bins have them — the split into teams as even as can be —, a
 *   number.
 * - `first-fit`: how many bins hold something when the items waiting go, one
 *   by one from the left — or, with `order` "largest-first", the largest
 *   first, the leftmost of equals first —, each into the first bin with room
 *   for it, a new bin of the one capacity opened after the last when none
 *   has room, a number.
 *
 * Teams have no capacity, so only `load`, `total` and `closest-split` read
 * them. `fits`, `most-items`, `most-load`, `fewest-bins` and
 * `closest-split` try the ways to pack, the largest item first, a bin no
 * one tried before with the same room, and drop a way that cannot beat the
 * best found: at most 2 000 000 tries, enough for 14 items in 6 bins, and
 * no proof when the search stops short.
 */
export type BinsQuestion =
  | { ask: "load" | "room"; of: BinRef }
  | { ask: "total" | "fits" | "most-items" | "most-load" | "fewest-bins" | "closest-split" }
  | { ask: "first-fit"; order?: "as-drawn" | "largest-first" };

/** A bin's label, or its index among the bins. */
type BinRef = string | number;

const members = {
  load: ["of"],
  room: ["of"],
  total: [],
  fits: [],
  "most-items": [],
  "most-load": [],
  "fewest-bins": [],
  "closest-split": [],
  "first-fit": ["order"],
} as const;
type Ask = keyof typeof members;

/** The asks that read the bins' capacities, which teams do not have. */
const capacious: readonly Ask[] = [
  "room",
  "fits",
  "most-items",
  "most-load",
  "fewest-bins",
  "first-fit",
];

/** The most tries a search of packings makes. */
const bound = 2_000_000;

// --- the check --------------------------------------------------------------------------------

/** oneCapacity is the capacity every bin shares, undefined when they differ. */
function oneCapacity(s: BinsScene): number | undefined {
  const caps = new Set(s.bins.map((b) => capacityOf(s, b)));
  return caps.size === 1 ? capacityOf(s, s.bins[0]!) : undefined;
}

function check(question: unknown, givens: unknown, scene: BinsScene | undefined): string[] {
  const problems: Problems = [];
  noGivens(givens, problems);
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  if (!scene) {
    sceneless(ask, "a scene of bins", problems);
    return problems;
  }
  if (lookOf(scene) === "teams" && capacious.includes(ask))
    problems.push(`question.ask: ${ask} reads the bins' capacities, and teams have none`);
  if (ask === "load" || ask === "room")
    refOf(
      q.of,
      scene.bins.map((b) => b.label),
      "bins",
      "question.of",
      problems,
    );
  if ((ask === "fewest-bins" || ask === "first-fit") && oneCapacity(scene) === undefined)
    problems.push(`question.ask: ${ask} takes bins of one capacity, and the bins differ`);
  if (ask === "first-fit" && q.order !== undefined)
    oneOf(q.order, ["as-drawn", "largest-first"], "question.order", problems);
  if (
    ask !== "load" &&
    ask !== "room" &&
    ask !== "total" &&
    ask !== "fewest-bins" &&
    waitingOf(scene).length === 0
  )
    problems.push(`items: ${ask} packs the items waiting, and none wait`);
  return problems;
}

// --- the searches -----------------------------------------------------------------------------

type Search = { done: true; best: number } | { done: false };

/**
 * pack tries every way to put the items, the largest first, into the
 * rooms, an item left out when leave allows, and keeps the best by worth:
 * the most items or the largest load. A way that cannot beat the best is
 * dropped, and bins with the same room are tried once.
 */
function pack(
  sizes: readonly number[],
  rooms: number[],
  leave: boolean,
  worth: "items" | "load",
): Search {
  const items = [...sizes].sort((a, b) => b - a);
  const rest = items.map((_, k) => items.slice(k).reduce((sum, v) => sum + v, 0));
  let best = -1;
  let tries = 0;
  const goal = worth === "items" ? items.length : (rest[0] ?? 0);
  const go = (k: number, got: number): boolean => {
    if (++tries > bound) return false;
    if (k === items.length) {
      best = Math.max(best, got);
      return true;
    }
    const most = got + (worth === "items" ? items.length - k : rest[k]!);
    if (most <= best || best === goal) return true;
    const size = items[k]!;
    const tried = new Set<number>();
    for (let b = 0; b < rooms.length; b++) {
      const room = rooms[b]!;
      if (room < size || tried.has(room)) continue;
      tried.add(room);
      rooms[b] = room - size;
      const ok = go(k + 1, got + (worth === "items" ? 1 : size));
      rooms[b] = room;
      if (!ok) return false;
    }
    return leave ? go(k + 1, got) : true;
  };
  if (!go(0, 0)) return { done: false };
  return { done: true, best };
}

/**
 * fewest finds the fewest bins of a capacity that hold every size, trying more bins in turn; a
 * bin for each item always holds them, so it is not tried.
 */
function fewest(sizes: readonly number[], capacity: number): Search {
  const sum = sizes.reduce((a, v) => a + v, 0);
  let m = Math.max(1, Math.ceil(sum / capacity));
  for (; m < sizes.length; m++) {
    const got = pack(
      sizes,
      Array.from({ length: m }, () => capacity),
      false,
      "items",
    );
    if (!got.done) return got;
    if (got.best === sizes.length) break;
  }
  return { done: true, best: m };
}

/**
 * closest tries every way to put each item waiting, the largest first, into
 * a bin with room, and keeps the least difference between the fullest bin
 * and the emptiest; a way that cannot come below the best is dropped.
 */
function closest(
  sizes: readonly number[],
  loads: number[],
  caps: readonly (number | undefined)[],
): Search {
  const items = [...sizes].sort((a, b) => b - a);
  const rest = items.map((_, k) => items.slice(k).reduce((sum, v) => sum + v, 0));
  const total = loads.reduce((a, v) => a + v, 0) + (rest[0] ?? 0);
  const floor = total % loads.length === 0 ? 0 : 1;
  let best = Number.POSITIVE_INFINITY;
  let tries = 0;
  const go = (k: number): boolean => {
    if (++tries > bound) return false;
    const high = Math.max(...loads);
    const low = Math.min(...loads);
    if (k === items.length) {
      best = Math.min(best, high - low);
      return true;
    }
    if (Math.max(floor, high - low - rest[k]!) >= best || best === floor) return true;
    const size = items[k]!;
    const tried = new Set<string>();
    for (let b = 0; b < loads.length; b++) {
      const load = loads[b]!;
      const cap = caps[b];
      const twin = `${load}/${cap}`;
      if ((cap !== undefined && load + size > cap) || tried.has(twin)) continue;
      tried.add(twin);
      loads[b] = load + size;
      const ok = go(k + 1);
      loads[b] = load;
      if (!ok) return false;
    }
    return true;
  };
  if (!go(0)) return { done: false };
  return { done: true, best };
}

/** firstFit puts the sizes one by one into the first bin with room, opening a new bin when none has. */
function firstFit(sizes: readonly number[], loads: number[], capacity: number): number {
  for (const size of sizes) {
    const at = loads.findIndex((load) => load + size <= capacity);
    if (at >= 0) loads[at]! += size;
    else loads.push(size);
  }
  return loads.filter((load) => load > 0).length;
}

// --- the answers --------------------------------------------------------------------------------

function binOf(s: BinsScene, ref: BinRef): number {
  return typeof ref === "number" ? ref : s.bins.findIndex((b) => b.label === ref);
}

const stopped = `the search stops at ${bound} tries`;

function solve(scene: BinsScene | undefined, question: BinsQuestion): Proof {
  if (!scene) return noScene;
  const s = scene;
  const cap = s.capacity !== undefined ? ["capacity"] : [];
  const everything = [
    ...cap,
    ...s.bins.map((_, i) => `bins[${i}]`),
    ...waitingOf(s).map((_, k) => `items[${k}]`),
  ];
  const waiting = waitingOf(s).map((it) => it.size);
  const rooms = () => s.bins.map((b) => (capacityOf(s, b) ?? 0) - loadOf(b));
  switch (question.ask) {
    case "load":
    case "room": {
      const i = binOf(s, question.of);
      const bin = s.bins[i]!;
      if (question.ask === "load") return solved({ number: loadOf(bin) }, [`bins[${i}]`]);
      const own = bin.capacity === undefined ? cap : [];
      return solved({ number: capacityOf(s, bin)! - loadOf(bin) }, [...own, `bins[${i}]`]);
    }
    case "total":
      return solved({ number: allItems(s).reduce((sum, it) => sum + it.size, 0) }, everything);
    case "fits":
    case "most-items":
    case "most-load": {
      const worth = question.ask === "most-load" ? "load" : "items";
      const got = pack(waiting, rooms(), true, worth);
      if (!got.done) return unsolved(stopped, everything);
      if (question.ask === "fits")
        return solved({ truth: got.best === waiting.length }, everything);
      return solved({ number: got.best }, everything);
    }
    case "fewest-bins": {
      const capacity = oneCapacity(s)!;
      const sizes = allItems(s).map((it) => it.size);
      const large = sizes.find((v) => v > capacity);
      if (large !== undefined)
        return unsolved(`an item of ${large} is larger than a bin holds`, everything);
      const got = fewest(sizes, capacity);
      if (!got.done) return unsolved(stopped, everything);
      return solved({ number: got.best }, everything);
    }
    case "closest-split": {
      const got = closest(
        waiting,
        s.bins.map((b) => loadOf(b)),
        s.bins.map((b) => capacityOf(s, b)),
      );
      if (!got.done) return unsolved(stopped, everything);
      if (got.best === Number.POSITIVE_INFINITY)
        return unsolved("the items waiting do not all fit into the bins", everything);
      return solved({ number: got.best }, everything);
    }
    default: {
      const order = waitingOf(s)
        .map((it, k) => ({ size: it.size, k }))
        .sort((a, b) =>
          question.order === "largest-first" ? b.size - a.size || a.k - b.k : a.k - b.k,
        )
        .map((x) => x.size);
      const used = firstFit(
        order,
        s.bins.map((b) => loadOf(b)),
        oneCapacity(s)!,
      );
      return solved({ number: used }, everything);
    }
  }
}

/** The facts of bins: the capacity every bin shares, every bin and every item waiting. */
function facts(s: BinsScene): string[] {
  return [
    ...(s.capacity !== undefined ? ["capacity"] : []),
    ...s.bins.map((_, i) => `bins[${i}]`),
    ...waitingOf(s).map((_, k) => `items[${k}]`),
  ];
}

/** binsSolver answers the questions of BinsQuestion about bins and items to pack. */
export const binsSolver: Solver<BinsScene, BinsQuestion, undefined> = {
  name: "bins",
  kinds: ["bins"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
