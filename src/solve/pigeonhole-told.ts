// What is sure of things that the statement alone tells: a container known by promises, numbers
// that go together badly, votes, and the sums of neighbours in a row. pigeonhole.ts asks
// checkTold and solveTold for them.

import type { LineScene } from "../kinds/line.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems, text, wholeOf } from "../read.ts";
import { notTwice } from "./enumerate-scenes.ts";
import { placesIn } from "./masks.ts";
import { type Proof, solved, unsolved } from "./proof.ts";
import { flagOf, sceneless } from "./question.ts";

/**
 * A promise about a container: among any `among` things of it at least
 * `least`, 1 when it is left out, are `of` a kind; or they are of at least
 * `kinds` different kinds.
 */
export type ContainerPromise =
  { among: number; of: string; least?: number } | { among: number; kinds: number };

/** Two numbers that go together badly: one is so many times the other, or they differ by so many. */
export type BadPair = { times: number } | { differ: number };

/**
 * The givens that only the questions of PigeonholeToldQuestion take, each
 * told at its question.
 *
 * - from-promises: `kinds`, 2 to 4 different names of at most 12 characters,
 *   none "all"; `all`, how many things there are, 2 to 100, or left out;
 *   `promises`, 1 to 4, each `among` 2 to 100 and at most `all`, `least` 1 to
 *   `among`, and `kinds` of a promise 2 to as many as there are names; no two
 *   the same.
 * - most-apart: `from` and `to`, 1 to 200, `from` the smaller; `never`, one or
 *   two different of {"times": 2 to 10} and {"differ": 1 to 50}.
 * - sure-votes: `places`, 1 to 5, how many win, always there. With `votes`, 2 to
 *   1000, how many people vote, and `rivals`, from `places` to 20, how many
 *   others stand: also `each`, 1 to 3, 1 when it is left out, how many different
 *   names a person gives, at most all who stand. With `votes` and `had`, 2 to 6
 *   numbers from 0, the votes counted so far of all who stand, the asked one
 *   first, more of them than `places` and together fewer than `votes`: no
 *   `rivals`, and each person gives one name. With `with`, 1 to 200, in the
 *   place of `votes`: how many votes the asked one has, and `rivals`; each
 *   person gives one name.
 * - pieces-of-row: `by`, 2 to 50; `row`, 3 to 16 numbers from 1 to 1000, in the
 *   place of a scene, for how-many and length; `count`, 2 to 100, for sure and
 *   can-avoid; `even`, true when the numbers are all even, for longest-row. For
 *   can-avoid also, in the place of `by`, `of`, the sum a piece may not have,
 *   and `all`, at most 60, what the `count` numbers, 2 to 30, each 1 or more,
 *   add up to: `of` at most `all`.
 */
export type PigeonholeToldGivens = {
  kinds?: string[];
  all?: number;
  promises?: ContainerPromise[];
  from?: number;
  to?: number;
  never?: BadPair[];
  votes?: number;
  places?: number;
  rivals?: number;
  each?: number;
  had?: number[];
  with?: number;
  by?: number;
  row?: number[];
  count?: number;
  even?: boolean;
  of?: number;
};

/**
 * Four more questions of pigeonhole, which read no scene, but for the row of
 * pieces-of-row.
 *
 * - `from-promises`: what a container holds of which only givens.promises are
 *   told, a number: how many things of the kind `want`, or with "all" of every
 *   kind together; `which` asks for the "most" or the "least" it can be. The
 *   container holds things of givens.kinds alone and at least as many as each
 *   promise speaks of. Every sharing of up to 100 things is tried. Not proved
 *   where several numbers fit and no `which` is given; where no sharing fits;
 *   where nothing bounds the number below 100; and where the answer hangs on
 *   whether a kind may be missing. "all" is refused beside givens.all. Among
 *   any 8 a red one and among any 12 a white one, all, most: 18.
 * - `most-apart`: of the numbers from givens.from to givens.to, no two chosen
 *   ones are as givens.never tells, a number: with `want` "most", as when it is
 *   left out, the most one can choose; "sure", one more, the fewest to take
 *   blindly and have two that are so; "sum", the largest sum of a choice. The
 *   numbers fall into parts joined by the rule, and the best of each is found.
 *   Refused: no two numbers that are so, and a part of more than 30 numbers
 *   that is neither a chain nor a ring. 1 to 12, times 2: 8.
 * - `sure-votes`: the fewest votes with which one is sure of one of
 *   givens.places without a lot, fewer than so many others having as many or
 *   more, a number; the text "never" when even all the votes are not enough.
 *   Every person votes. With givens.had it is how many of the votes still to
 *   come the asked one needs, 0 when it needs none; with givens.with the most
 *   people who can vote so that so many votes are sure. 30 votes, 1 place, 2
 *   rivals: 16.
 * - `pieces-of-row`: a piece of a row is one number, or several that stand side
 *   by side; asked are the pieces whose sum givens.by goes into. `want`
 *   "how-many" there are, a number, and "length", how many numbers the one such
 *   piece has, not proved when there is none or more than one: of a scene of
 *   line, style row, 3 things or more, every one a card with a number from 1 to
 *   1000, and nothing else; or of givens.row. "sure", the fewest such pieces
 *   that any row of givens.count whole numbers has, and "longest-row", the most
 *   numbers a row with no such piece can have, both numbers. "can-avoid",
 *   whether a row of givens.count numbers can have no such piece, a truth; or,
 *   with givens.of and givens.all, no piece with just that sum. 12 numbers by
 *   4, sure: 15.
 */
export type PigeonholeToldQuestion =
  | { ask: "from-promises"; want: string; which?: "most" | "least" }
  | { ask: "most-apart"; want?: "most" | "sure" | "sum" }
  | { ask: "sure-votes" }
  | {
      ask: "pieces-of-row";
      want: (typeof rowWants)[number];
    };

const rowWants = ["how-many", "length", "sure", "longest-row", "can-avoid"] as const;
const apartWants = ["most", "sure", "sum"] as const;

export type ToldAsk = PigeonholeToldQuestion["ask"];

export const toldMembers = {
  "from-promises": ["want", "which"],
  "most-apart": ["want"],
  "sure-votes": [],
  "pieces-of-row": ["want"],
} as const satisfies Record<ToldAsk, readonly string[]>;

/** isTold tells whether a question is one that the statement alone tells. */
export function isTold(question: { ask: string }): question is PigeonholeToldQuestion {
  return Object.hasOwn(toldMembers, question.ask);
}

const sum = (numbers: readonly number[]) => numbers.reduce((all, n) => all + n, 0);

// --- a container known by promises ------------------------------------------------------------

/** The most things of a container, and of one promise. */
const mostThings = 100;
const mostKinds = 4;
const mostPromises = 4;

/** Limit is some of the kinds, by their places, and a number that they are fewer than, all together. */
type Limit = { of: number[]; below: number };

/**
 * limitsOf says a promise as limits: whatever things are taken, one of those promised is among them
 * just where the others are too few to be taken alone.
 */
function limitsOf(promise: ContainerPromise, names: readonly string[]): Limit[] {
  const { among } = promise;
  if ("of" in promise) {
    const others = placesIn(2 ** names.length - 1).filter((i) => names[i] !== promise.of);
    return [{ of: others, below: among - (promise.least ?? 1) + 1 }];
  }
  return Array.from({ length: 2 ** names.length }, (_, set) => placesIn(set))
    .filter((of) => of.length === promise.kinds - 1)
    .map((of) => ({ of, below: among }));
}

/** eachSharing looks at every sharing of things among so many kinds, in one list that it writes anew. */
function eachSharing(things: number, kinds: number, look: (shared: readonly number[]) => void) {
  const shared = Array.from({ length: kinds }, () => 0);
  const share = (left: number, at: number): void => {
    if (at === kinds - 1) {
      shared[at] = left;
      look(shared);
      return;
    }
    for (let n = 0; n <= left; n++) {
      shared[at] = n;
      share(left - n, at + 1);
    }
  };
  share(things, 0);
}

function fromPromises(
  { want, which }: Extract<PigeonholeToldQuestion, { ask: "from-promises" }>,
  { kinds, all, promises }: PigeonholeToldGivens,
): Proof {
  const names = kinds!;
  const fit = new Set<number>();
  // The numbers of the sharings that have a thing of every kind.
  const full = new Set<number>();
  const limits = promises!.flatMap((p) => limitsOf(p, names));
  const wanted = names.indexOf(want);
  const fewest = Math.max(...promises!.map((p) => p.among));
  for (let things = all ?? fewest; things <= (all ?? mostThings); things++)
    eachSharing(things, names.length, (shared) => {
      for (const { of, below } of limits) {
        let held = 0;
        for (const i of of) held += shared[i]!;
        if (held >= below) return;
      }
      const number = want === "all" ? things : shared[wanted]!;
      fit.add(number);
      if (!shared.includes(0)) full.add(number);
    });
  if (full.size === 0)
    return unsolved("no sharing with a thing of every kind keeps the promises", []);
  const numbers = [...fit].sort((a, b) => a - b);
  if (which === undefined && numbers.length > 1)
    return unsolved(
      `it can be from ${numbers[0]} to ${numbers.at(-1)}`,
      [],
      numbers.map((number) => ({ number })),
    );
  // A container of more than 100 things keeps its promises when things are taken away down to 100,
  // those wanted last of all: so what 100 things never come near, more things do not reach.
  if (all === undefined && which !== "least" && numbers.at(-1)! > mostThings - names.length)
    return unsolved(`the promises do not bound the number below ${mostThings}`, []);
  const ends =
    which !== "least" ? [numbers.at(-1)!, Math.max(...full)] : [numbers[0]!, Math.min(...full)];
  if (ends[0] !== ends[1])
    return unsolved(
      `it is ${ends[0]} when a kind may be missing, and ${ends[1]} when none is`,
      [],
      ends.map((number) => ({ number: number! })),
    );
  return solved({ number: ends[0]! }, []);
}

function checkPromises(q: Obj, g: Obj, problems: Problems): void {
  if (q.which !== undefined) oneOf(q.which, ["most", "least"], "question.which", problems);
  const before = problems.length;
  const names = list(g.kinds, "givens.kinds", problems, 2, mostKinds);
  names.forEach((name, i) => {
    text(name, `givens.kinds[${i}]`, problems);
    if (name === "all") problems.push(`givens.kinds[${i}]: "all" names every kind together`);
    if (names.indexOf(name) < i) problems.push(`givens.kinds[${i}]: is named twice`);
  });
  const most = g.all === undefined ? mostThings : int(g.all, "givens.all", problems, 2, mostThings);
  const promises = list(g.promises, "givens.promises", problems, 1, mostPromises);
  if (problems.length > before) return;
  const told = names as string[];
  if (q.want !== "all" || g.all !== undefined) {
    if (q.want === "all")
      problems.push("question.want: givens.all tells how many there are in all");
    else oneOf(q.want, told, "question.want", problems);
  }
  promises.forEach((promise, i) => {
    const path = `givens.promises[${i}]`;
    if (!isObj(promise) || (promise.of === undefined) === (promise.kinds === undefined)) {
      problems.push(`${path}: must be {"among": 8, "of": "red"} or {"among": 8, "kinds": 2}`);
      return;
    }
    const kinds = promise.kinds !== undefined;
    only(promise, ["among", ...(kinds ? ["kinds"] : ["of", "least"])], path, problems, "a promise");
    const among = int(promise.among, `${path}.among`, problems, 2, most);
    if (kinds) int(promise.kinds, `${path}.kinds`, problems, 2, told.length);
    else oneOf(promise.of, told, `${path}.of`, problems);
    if (promise.least !== undefined)
      int(promise.least, `${path}.least`, problems, 1, Math.max(1, among));
  });
  if (problems.length === before)
    notTwice(
      promises.map((p) => {
        const { among, of, kinds, least = 1 } = p as Obj;
        return [among, of ?? kinds, least];
      }),
      "givens.promises",
      problems,
    );
}

// --- numbers that go together badly -----------------------------------------------------------

const mostNumber = 200;
const mostJoined = 30;

const isBad = (rule: BadPair, a: number, b: number): boolean =>
  "times" in rule ? a * rule.times === b || b * rule.times === a : Math.abs(a - b) === rule.differ;

/** Part is some numbers that the rules join, and for each the places in the part of those it goes badly with. */
type Part = { numbers: number[]; bad: number[][] };

function partsJoined(from: number, to: number, never: readonly BadPair[]): Part[] {
  const seen = new Set<number>();
  const out: Part[] = [];
  for (let start = from; start <= to; start++) {
    if (seen.has(start)) continue;
    const numbers = [start];
    seen.add(start);
    for (const a of numbers)
      for (let b = from; b <= to; b++)
        if (!seen.has(b) && never.some((rule) => isBad(rule, a, b))) {
          seen.add(b);
          numbers.push(b);
        }
    const bad = numbers.map((a) =>
      numbers.flatMap((b, j) => (never.some((rule) => isBad(rule, a, b)) ? [j] : [])),
    );
    out.push({ numbers, bad });
  }
  return out;
}

const isChainOrRing = ({ bad }: Part) => bad.every((of) => of.length <= 2);

/**
 * bestOf is the most that numbers of a part are worth together, no two of them bad for each other.
 * One with the most bad neighbours left is chosen, or not; once none has more than two, the rest is
 * chains and rings, and each is walked from its end, a ring opened at a number chosen or not.
 */
function bestOf({ numbers, bad }: Part, worth: (n: number) => number): number {
  const best = (left: ReadonlySet<number>): number => {
    const near = (i: number) => bad[i]!.filter((j) => left.has(j));
    const without = (...gone: number[]) => new Set([...left].filter((i) => !gone.includes(i)));
    let busy = -1;
    for (const i of left) if (busy < 0 || near(i).length > near(busy).length) busy = i;
    if (busy < 0) return 0;
    if (near(busy).length > 2 || ![...left].some((i) => near(i).length < 2))
      return Math.max(
        best(without(busy)),
        worth(numbers[busy]!) + best(without(busy, ...near(busy))),
      );
    const end = [...left].find((i) => near(i).length < 2)!;
    let [out, chosen] = [0, 0];
    const walked: number[] = [];
    for (let at: number | undefined = end; at !== undefined; ) {
      [out, chosen] = [Math.max(out, chosen), out + worth(numbers[at]!)];
      walked.push(at);
      at = near(at).find((j) => !walked.includes(j));
    }
    return Math.max(out, chosen) + best(without(...walked));
  };
  return best(new Set(numbers.keys()));
}

function mostApart(
  { want }: Extract<PigeonholeToldQuestion, { ask: "most-apart" }>,
  { from, to, never }: PigeonholeToldGivens,
): Proof {
  const worth = want === "sum" ? (n: number) => n : () => 1;
  const most = sum(partsJoined(from!, to!, never!).map((part) => bestOf(part, worth)));
  return solved({ number: want === "sure" ? most + 1 : most }, []);
}

function checkApart(q: Obj, g: Obj, problems: Problems): void {
  if (q.want !== undefined) oneOf(q.want, apartWants, "question.want", problems);
  const before = problems.length;
  const from = int(g.from, "givens.from", problems, 1, mostNumber);
  const to = int(g.to, "givens.to", problems, 1, mostNumber);
  if (problems.length === before && from >= to)
    problems.push("givens.to: must be more than givens.from");
  const never = list(g.never, "givens.never", problems, 1, 2);
  never.forEach((rule, i) => {
    const path = `givens.never[${i}]`;
    if (!isObj(rule) || (rule.times === undefined) === (rule.differ === undefined)) {
      problems.push(`${path}: must be {"times": 2} or {"differ": 4}`);
      return;
    }
    only(rule, ["times", "differ"], path, problems, "a rule");
    if (rule.times !== undefined) int(rule.times, `${path}.times`, problems, 2, 10);
    else int(rule.differ, `${path}.differ`, problems, 1, 50);
  });
  if (problems.length > before) return;
  const [a, b] = never as Record<string, number>[];
  if (b && a!.times === b.times && a!.differ === b.differ)
    problems.push("givens.never[1]: is the same rule as givens.never[0]");
  const parts = partsJoined(from, to, never as BadPair[]);
  if (parts.every(({ numbers }) => numbers.length === 1))
    problems.push("givens.never: no two of the numbers are so, and all can be chosen");
  const large = parts.find((part) => part.numbers.length > mostJoined && !isChainOrRing(part));
  if (large)
    problems.push(
      `givens.never: joins ${large.numbers.length} numbers in one part, neither a chain nor a ring, and at most ${mostJoined} are tried`,
    );
}

// --- votes ------------------------------------------------------------------------------------

/**
 * sureWith tells whether the asked one, with some of the votes still to come, is sure of a place:
 * the places are lost when as many others as there are places can have as many votes as it, the
 * nearest of them, each from what it had.
 */
function sureWith(
  more: number,
  {
    toCome,
    places,
    own,
    others,
  }: { toCome: number; places: number; own: number; others: number[] },
): boolean {
  const nearest = [...others].sort((a, b) => b - a).slice(0, places);
  const missing = nearest.map((had) => Math.max(0, own + more - had));
  return sum(missing) > toCome - more;
}

function sureVotes(g: PigeonholeToldGivens): Proof {
  const places = g.places!;
  // One more vote for everyone, and as many others as there are places can be level.
  if (g.with !== undefined) return solved({ number: (places + 1) * g.with - 1 }, []);
  const [own, ...others] = g.had ?? Array.from({ length: g.rivals! + 1 }, () => 0);
  // A person who gives more than one name gives more votes, and nobody has more than there are people.
  const toCome = g.votes! * (g.each ?? 1) - sum(g.had ?? []);
  const most = g.had ? toCome : g.votes!;
  for (let more = 0; more <= most; more++)
    if (sureWith(more, { toCome, places, own: own!, others })) return solved({ number: more }, []);
  return solved({ text: "never" }, []);
}

function checkVotes(g: Obj, problems: Problems): void {
  const before = problems.length;
  const places = int(g.places, "givens.places", problems, 1, 5);
  const told = (["votes", "with"] as const).filter((m) => g[m] !== undefined);
  if (told.length !== 1)
    problems.push("givens: must hold votes, or with in its place, and not both");
  const stand = (["rivals", "had"] as const).filter((m) => g[m] !== undefined);
  if (stand.length !== 1)
    problems.push("givens: must hold rivals, or had in its place, and not both");
  if (problems.length > before) return;
  if (g.votes !== undefined) int(g.votes, "givens.votes", problems, 2, 1000);
  else {
    int(g.with, "givens.with", problems, 1, 200);
    if (g.had !== undefined)
      problems.push("givens.had: votes are counted only beside givens.votes");
  }
  if (g.rivals !== undefined) int(g.rivals, "givens.rivals", problems, places, 20);
  if (g.each !== undefined) {
    const each = int(g.each, "givens.each", problems, 1, 3);
    if (each > 1 && (g.had !== undefined || g.with !== undefined))
      problems.push("givens.each: each person gives one name beside givens.had and givens.with");
    else if (each > (g.rivals as number) + 1)
      problems.push(`givens.each: fewer than ${each} stand`);
  }
  if (g.had === undefined) return;
  const had = list(g.had, "givens.had", problems, 2, 6);
  had.forEach((votes, i) => {
    int(votes, `givens.had[${i}]`, problems, 0, 1000);
  });
  if (problems.length > before) return;
  if (had.length <= places)
    problems.push(`givens.had: ${had.length} stand for ${places} places, and each has one`);
  if (sum(had as number[]) >= (g.votes as number))
    problems.push("givens.had: every vote is counted, and none is to come");
}

// --- the sums of neighbours in a row ----------------------------------------------------------

const rowSize = { least: 3, most: 16 };
const mostInRow = 1000;
const mostAll = 60;
const mostParts = 30;

/** piecesOf lists how many numbers each piece has whose sum is shared by so many with nothing left. */
function piecesOf(row: readonly number[], by: number): number[] {
  return row.flatMap((_, i) => {
    let total = 0;
    return row.slice(i).flatMap((n, k) => {
      total += n;
      return total % by === 0 ? [k + 1] : [];
    });
  });
}

/**
 * fewestPieces is the fewest pieces of a row shared by so many: of the totals from the start, the 0
 * before the first number too, each two with the same rest make one, and the rests are spread as
 * evenly as can be. A row of fitting numbers has any totals.
 */
function fewestPieces(count: number, by: number): number {
  const each = Math.floor((count + 1) / by);
  const over = (count + 1) % by;
  return (over * each * (each + 1)) / 2 + ((by - over) * each * (each - 1)) / 2;
}

/**
 * canAvoidSum tells whether so many numbers, each 1 or more, can add up to all with no piece of a
 * sum: whether so many totals, 0 and all among them, can be chosen from 0 to all with no two of them
 * apart by that sum. Totals with the same rest make a chain, and neighbours on it are not both
 * chosen; of a choice with more totals the spare ones are left out.
 */
function canAvoidSum(count: number, all: number, of: number): boolean {
  let most = 0;
  for (let rest = 0; rest < Math.min(of, all + 1); rest++) {
    let out = 0;
    let chosen = Number.NEGATIVE_INFINITY;
    for (let total = rest; total <= all; total += of) {
      const before = Math.max(out, chosen);
      chosen = out + 1;
      out = total === 0 || total === all ? Number.NEGATIVE_INFINITY : before;
    }
    most += Math.max(out, chosen);
  }
  return most >= count + 1;
}

/** numberOf reads the number on a card of the row. */
const numberOf = (thing: unknown): number | undefined =>
  isObj(thing) && typeof thing.card === "string" ? wholeOf(thing.card) : undefined;

function piecesOfRow(
  { want }: Extract<PigeonholeToldQuestion, { ask: "pieces-of-row" }>,
  g: PigeonholeToldGivens,
  scene: LineScene | undefined,
): Proof {
  const by = g.by!;
  if (want === "sure") return solved({ number: fewestPieces(g.count!, by) }, []);
  // Even numbers have even totals, and only half of the rests when the number shared by is even.
  if (want === "longest-row")
    return solved({ number: (g.even && by % 2 === 0 ? by / 2 : by) - 1 }, []);
  if (want === "can-avoid")
    return solved(
      { truth: g.of === undefined ? g.count! < by : canAvoidSum(g.count!, g.all!, g.of) },
      [],
    );
  const reads = scene ? lineFacts(scene) : [];
  const pieces = piecesOf(g.row ?? scene!.things!.map((thing) => numberOf(thing)!), by);
  if (want === "how-many") return solved({ number: pieces.length }, reads);
  if (pieces.length === 1) return solved({ number: pieces[0]! }, reads);
  return unsolved(
    pieces.length === 0
      ? `${by} goes into the sum of no piece`
      : `${by} goes into the sums of ${pieces.length} pieces`,
    reads,
  );
}

function checkRow(q: Obj, g: Obj, scene: LineScene | undefined, problems: Problems): void {
  const before = problems.length;
  const want = oneOf(q.want, rowWants, "question.want", problems);
  if (problems.length > before) return;
  const reads = want === "how-many" || want === "length";
  const exact = want === "can-avoid" && (g.of !== undefined || g.all !== undefined);
  const takes = {
    "how-many": ["by", "row"],
    length: ["by", "row"],
    sure: ["by", "count"],
    "longest-row": ["by", "even"],
    "can-avoid": exact ? ["count", "all", "of"] : ["by", "count"],
  }[want];
  only(g, takes, "givens", problems, `the givens of pieces-of-row, want ${want}`);
  if (exact) {
    const count = int(g.count, "givens.count", problems, 2, mostParts);
    const all = int(g.all, "givens.all", problems, Math.max(2, count), mostAll);
    int(g.of, "givens.of", problems, 1, Math.max(1, all));
  } else int(g.by, "givens.by", problems, 2, 50);
  if (!exact && takes.includes("count")) int(g.count, "givens.count", problems, 2, 100);
  flagOf(g.even, "givens.even", problems);
  if (!reads) {
    if (scene) problems.push(`scene: pieces-of-row with want ${want} reads no scene`);
    return;
  }
  if (!scene && g.row === undefined) {
    sceneless("pieces-of-row", "a scene of line, a row of cards, or givens.row", problems);
    return;
  }
  if (!scene) {
    list(g.row, "givens.row", problems, rowSize.least, rowSize.most).forEach((n, i) => {
      int(n, `givens.row[${i}]`, problems, 1, mostInRow);
    });
    return;
  }
  if (g.row !== undefined)
    problems.push("givens.row: the scene shows the numbers; leave the row out");
  for (const fact of lineFacts(scene))
    if (!fact.startsWith("things["))
      problems.push(`${fact}: pieces-of-row reads the cards of a row, and nothing else`);
  const things = scene.things ?? [];
  if (scene.style !== "row") problems.push("style: pieces-of-row reads a row of cards");
  else if (things.length < rowSize.least)
    problems.push(`things: a row of at least ${rowSize.least} cards, not ${things.length}`);
  things.forEach((thing, i) => {
    const number = numberOf(thing);
    if (number === undefined || number < 1 || number > mostInRow)
      problems.push(`things[${i}]: must be a card with a number from 1 to ${mostInRow}`);
  });
}

// --- the questions ----------------------------------------------------------------------------

/** The facts of a row: each thing of it, and every other member that a line shows. */
export function lineFacts(scene: LineScene): string[] {
  const quiet = ["kind", "style", "color", "of", "things"];
  return [
    ...(scene.things ?? []).map((_, i) => `things[${i}]`),
    ...Object.keys(scene).filter((member) => !quiet.includes(member)),
  ];
}

const takes: Record<Exclude<ToldAsk, "pieces-of-row">, readonly string[]> = {
  "from-promises": ["kinds", "all", "promises"],
  "most-apart": ["from", "to", "never"],
  "sure-votes": ["votes", "places", "rivals", "each", "had", "with"],
};

/** checkTold checks the members, the givens and the scene of a question of PigeonholeToldQuestion. */
export function checkTold(
  { ask, q }: { ask: ToldAsk; q: Obj },
  g: Obj,
  scene: { kind: string } | undefined,
  problems: Problems,
): void {
  if (ask === "pieces-of-row") {
    if (scene && scene.kind !== "line")
      problems.push("scene.kind: pieces-of-row reads a scene of line, a row of cards");
    else checkRow(q, g, scene as LineScene | undefined, problems);
    return;
  }
  if (scene) problems.push(`scene: ${ask} reads no scene; the statement tells the numbers`);
  only(g, takes[ask], "givens", problems, `the givens of ${ask}`);
  if (ask === "from-promises") checkPromises(q, g, problems);
  else if (ask === "most-apart") checkApart(q, g, problems);
  else checkVotes(g, problems);
}

/** solveTold answers a question of PigeonholeToldQuestion. */
export function solveTold(
  question: PigeonholeToldQuestion,
  g: PigeonholeToldGivens,
  scene: LineScene | undefined,
): Proof {
  switch (question.ask) {
    case "from-promises":
      return fromPromises(question, g);
    case "most-apart":
      return mostApart(question, g);
    case "sure-votes":
      return sureVotes(g);
    default:
      return piecesOfRow(question, g, scene);
  }
}
