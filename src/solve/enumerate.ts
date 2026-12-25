import type { GroupsScene } from "../kinds/groups.ts";
import type { MapScene } from "../kinds/map.ts";
import {
  int,
  isObj,
  largestNumber,
  list,
  type Obj,
  oneOf,
  only,
  type Problems,
  text,
} from "../read.ts";
import { checkThing, sameThing, type Thing, wordOf } from "../things.ts";
import { choicesOf } from "./choice-scenes.ts";
import {
  checkClue,
  checkClues,
  keeps,
  type NumberClue,
  numbersFrom,
  numbersKept,
  numbersWith,
  type Tried,
} from "./clues.ts";
import { permutations } from "./order.ts";
import {
  letters,
  noScene,
  type Offered,
  type Proof,
  type Solver,
  several,
  solved,
  unsolved,
} from "./proof.ts";
import { askOf, flagOf, sceneless } from "./question.ts";

/**
 * A rule of an order of things on a shelf: at and not-at put a thing at an
 * end or in a place counted from the left; next-to and not-next-to, left-of
 * and right-of, place it beside or anywhere left or right of another.
 */
export type ShelfRule =
  | { who: string; is: "at" | "not-at"; place: number | "left-end" | "right-end" }
  | { who: string; is: "next-to" | "not-next-to" | "left-of" | "right-of"; of: string };

/**
 * The givens of enumerate, each question's own:
 *
 * - `how-many-pairs`: counts, the number in each of two groups, 1 to 100, when
 *   the statement tells them and there is no scene; none when the groups are drawn.
 * - `how-many-routes`: from, via and to, the ids of the map's start, stop and
 *   end; via may be left out.
 * - `how-many-pairs-within`: count, the number in the group, 2 to 100, and
 *   eachWay, true when a pair is counted once from each side (a card from A to
 *   B and one from B to A).
 * - `group-from-pairs`: pairs, how many pairs the group makes, 1 to 4950, or
 *   to 9900 with eachWay, true when a pair is counted once from each side.
 * - `which-is-missing`: kinds, the things of each kind a way takes one of.
 * - `how-many-orders`: things, the names of the things to order, and rules.
 * - `how-many-picks`: counts, the number in each of two or three groups, 1 to
 *   20, when there is no scene; never, with a scene, one to three pairs of
 *   things of two different groups that no way takes together.
 * - `how-many-numbers`: digits, the digits of the cards when there is no
 *   scene; places, how many digits a number has, 2 to 4, 2 when it is left
 *   out; repeat, true when a digit may stand more than once in a number;
 *   keep, one or two clues (NumberClue) that every number counted keeps.
 *   With no scene digits may be left out, places then given and repeat not:
 *   a number has any digits, each as often as it likes. In the place of
 *   digits, places and repeat, from and to, the first and the last number
 *   tried, each 1 to 10 000, to above from; keep is then one to three clues,
 *   none of a digit's place, and match may tell how two or three go together:
 *   the numbers counted keep "all" of them, as when it is left out, "any",
 *   at least one, "one", just one, or "none".
 * - `largest-number`, `smallest-number` and `only-number`: places, how many
 *   digits the number has, 1 to 4, or in its place from and to, as
 *   how-many-numbers takes them; keep, one to five clues (NumberClue) it
 *   keeps, with from and to none of a digit's place.
 * - `which-keeps`: keep, one to three clues (NumberClue).
 * - `last-digit`: factor, 2 to 9, and count, how many times it stands in the
 *   product, 2 to 10 000.
 * - `times-written`: from and to, the first and the last number written, 1
 *   to 10 000, to not below from; digit, 0 to 9, left out for every digit.
 * - `ways-to-pay`: coins, the two to four different values of the coins, and
 *   amount, what they pay, each 1 to 10 000.
 */
export type EnumerateGivens = {
  counts?: number[];
  never?: [Thing, Thing][];
  from?: string | number;
  via?: string;
  to?: string | number;
  count?: number;
  eachWay?: boolean;
  kinds?: Thing[][];
  things?: string[];
  rules?: ShelfRule[];
  digits?: number[];
  places?: number;
  repeat?: boolean;
  keep?: NumberClue[];
  match?: "all" | "any" | "one" | "none";
  pairs?: number;
  factor?: number;
  digit?: number;
  coins?: number[];
  amount?: number;
};

/**
 * The questions of how many ways there are, each answered by listing every
 * way:
 *
 * - `how-many-pairs`: the ways to take one thing from each of two groups, a
 *   number; it reads the two groups of a scene of groups, each thing once,
 *   or givens.counts with no scene.
 * - `how-many-routes`: the ways along the roads of a map from givens.from
 *   to givens.to that pass givens.via, none of them through a place twice,
 *   an arrow taken only its way, a number. A map joins two places by one
 *   road at most, so a parallel road goes through a dot of its own. It reads
 *   every place and road.
 * - `how-many-pairs-within`: the pairs a group of givens.count makes, a
 *   number; it reads no scene.
 * - `group-from-pairs`: how many are in the group that makes givens.pairs
 *   pairs, a number: 28 pairs are of 8, 30 with eachWay of 6. It reads no
 *   scene; when no group makes just so many, it has no answer.
 * - `which-is-missing`: the one way of all those that take one thing of
 *   each of givens.kinds that no group of the scene shows, each group a way,
 *   answered by the letter of the task's picture option that shows it, each
 *   a scene of groups of one group, a way.
 * - `how-many-orders`: the orders of givens.things, at most five, that keep
 *   every rule, a number; it reads no scene.
 * - `how-many-picks`: the ways to take one thing from each of two or three
 *   groups, a hat, a scarf and a bag, a number; it reads every group of a
 *   scene of groups, each thing once, or givens.counts with no scene. With
 *   givens.never a way that holds both things of a pair is not counted. There
 *   are at most 400 ways before that rule. It refuses never with no scene, a
 *   thing no group holds, two things of one group, a pair named twice in
 *   either order, and pairs that leave no way.
 * - `how-many-numbers`: the different numbers of givens.places digits that
 *   two to five digit cards make side by side, each card used once in a
 *   number unless givens.repeat, a 0 never first, that keep every clue of
 *   givens.keep, a number, which may be 0; it reads the one group of a scene
 *   of groups, each item a card of one digit, or givens.digits with no scene.
 *   It refuses more places than cards without repeat, and a clue of a place
 *   the number has not. With neither cards nor digits it counts all the
 *   numbers of givens.places digits that keep the clues — with places 3 and
 *   digit-sum 4 there are 10 —, and with givens.from and givens.to the
 *   numbers of that range, both ends tried, that keep them as givens.match
 *   says: from 1 to 60, shared by 4 and shared by 6 with nothing left, all 5,
 *   any 20, one 15 and none 40. These two read no scene, and refuse a clue
 *   that every number tried keeps and two that keep the same numbers.
 * - `largest-number` and `smallest-number`: the largest or the smallest of
 *   the numbers of givens.places digits, a 0 never first, or of those from
 *   givens.from to givens.to, that keep every clue of givens.keep, a number:
 *   with places 3, a digit-sum of 12, different and parity even the largest
 *   is 930. It reads no scene; it refuses a clue of a place the number has
 *   not, any clue of a place with from and to, a clue every number tried
 *   keeps, and two clues that keep the same numbers. It has no answer when no
 *   number keeps them all.
 * - `only-number`: the one number that keeps every clue, a number, with the
 *   givens and the refusals of largest-number. When two or more keep them it
 *   is not proved, at most the ten smallest its candidates; when none does,
 *   it has no answer.
 * - `which-keeps`: the one of the task's options that keeps every clue of
 *   givens.keep, a number: of 215, 241, 342, 413 and 529 only 342 is shared by
 *   3 with nothing left. It reads the numbers from the options, never from the
 *   givens, and no scene; it refuses an option that is no whole number from 1
 *   to 10 000, "it cannot be told" among them, and a clue of a place that a
 *   number of the options has not. It is not proved when two options keep the
 *   clues, and has no answer when none does.
 * - `last-digit`: the last digit of the product in which givens.factor stands
 *   givens.count times, a number 0 to 9: of fifty 7s it is 9. It reads no
 *   scene.
 * - `times-written`: how many times givens.digit is written in all the whole
 *   numbers from givens.from to givens.to, both of them written, a number
 *   that holds it twice counted twice; with no digit, how many digits are
 *   written in all; a number, which may be 0. It reads no scene.
 * - `ways-to-pay`: in how many ways the coins of givens.coins make
 *   givens.amount exactly, as many of each as needed, some not used at all,
 *   the order not counted, a number. It reads no scene and refuses an amount
 *   the coins cannot make.
 */
export type EnumerateQuestion = {
  ask:
    | "how-many-pairs"
    | "how-many-routes"
    | "how-many-pairs-within"
    | "group-from-pairs"
    | "which-is-missing"
    | "how-many-orders"
    | "how-many-picks"
    | "how-many-numbers"
    | "largest-number"
    | "smallest-number"
    | "only-number"
    | "which-keeps"
    | "last-digit"
    | "times-written"
    | "ways-to-pay";
};

const members = {
  "how-many-pairs": [],
  "how-many-routes": [],
  "how-many-pairs-within": [],
  "group-from-pairs": [],
  "which-is-missing": [],
  "how-many-orders": [],
  "how-many-picks": [],
  "how-many-numbers": [],
  "largest-number": [],
  "smallest-number": [],
  "only-number": [],
  "which-keeps": [],
  "last-digit": [],
  "times-written": [],
  "ways-to-pay": [],
} as const;

/** The givens each question takes. */
const takes: Record<EnumerateQuestion["ask"], readonly string[]> = {
  "how-many-pairs": ["counts"],
  "how-many-routes": ["from", "via", "to"],
  "how-many-pairs-within": ["count", "eachWay"],
  "group-from-pairs": ["pairs", "eachWay"],
  "which-is-missing": ["kinds"],
  "how-many-orders": ["things", "rules"],
  "how-many-picks": ["counts", "never"],
  "how-many-numbers": ["digits", "places", "repeat", "from", "to", "keep", "match"],
  "largest-number": ["places", "from", "to", "keep"],
  "smallest-number": ["places", "from", "to", "keep"],
  "only-number": ["places", "from", "to", "keep"],
  "which-keeps": ["keep"],
  "last-digit": ["factor", "count"],
  "times-written": ["from", "to", "digit"],
  "ways-to-pay": ["coins", "amount"],
};

/** The scene each question reads: groups or a map, or none. */
const reading: Record<EnumerateQuestion["ask"], string | undefined> = {
  "how-many-pairs": "groups",
  "how-many-routes": "map",
  "how-many-pairs-within": undefined,
  "group-from-pairs": undefined,
  "which-is-missing": "groups",
  "how-many-orders": undefined,
  "how-many-picks": "groups",
  "how-many-numbers": "groups",
  "largest-number": undefined,
  "smallest-number": undefined,
  "only-number": undefined,
  "which-keeps": undefined,
  "last-digit": undefined,
  "times-written": undefined,
  "ways-to-pay": undefined,
};

/** The most ways how-many-picks counts, before the pairs that never go together. */
const picksMost = 400;
/** The most things of one group how-many-picks and how-many-pairs are told of, and of how-many-pairs-within. */
const pickMost = 20;
const pairMost = 100;
/** The most digit cards, and the most digits of a number they make. */
const cardsMost = 5;
const placesMost = 4;

/** How the clues of a range go together, and the most of them. */
const matchings = ["all", "any", "one", "none"] as const;
const rangeCluesMost = 3;
const factorsMost = 10_000;

const orderMost = 5;
const shelfRules = ["at", "not-at", "next-to", "not-next-to", "left-of", "right-of"] as const;
type Scene = GroupsScene | MapScene;

const sameSet = (a: readonly Thing[], b: readonly Thing[]) =>
  a.length === b.length &&
  a.every((t) => b.some((u) => sameThing(t, u))) &&
  b.every((t) => a.some((u) => sameThing(t, u)));

/** waysOf lists every way that takes one thing of each kind. */
function waysOf(kinds: readonly Thing[][]): Thing[][] {
  return kinds.reduce<Thing[][]>(
    (ways, kind) => ways.flatMap((w) => kind.map((t) => [...w, t])),
    [[]],
  );
}

/**
 * groupThings lists the things of a group, refusing a thing that stands in it twice, and a fence,
 * which hides its things.
 */
function groupThings(scene: GroupsScene, i: number, problems: Problems, at = ""): Thing[] {
  const out: Thing[] = [];
  if (scene.groups[i]!.holder === "fence")
    problems.push(
      `${at}${at ? "." : ""}groups[${i}].holder: a fence hides what stands behind it; a choice is a thing in sight`,
    );
  scene.groups[i]!.items.forEach((item, j) => {
    const path = `${at}${at ? "." : ""}groups[${i}].items[${j}]`;
    if (item.count !== 1)
      problems.push(`${path}.count: each choice stands once; ${item.count} alike are one choice`);
    if (out.some((t) => sameThing(t, item.thing)))
      problems.push(`${path}: ${wordOf(item.thing)} stands in the group twice`);
    out.push(item.thing);
  });
  return out;
}

function checkThings(value: unknown, path: string, problems: Problems, least: number): Thing[] {
  const out: Thing[] = [];
  list(value, path, problems, least, 4).forEach((t, i) => {
    const before = problems.length;
    checkThing(t, `${path}[${i}]`, problems);
    if (problems.length > before) return;
    if (out.some((o) => sameThing(o, t as Thing)))
      problems.push(`${path}[${i}]: ${wordOf(t as Thing)} is named twice`);
    else out.push(t as Thing);
  });
  return out;
}

/** wayOf is the way a picture option shows: the things of its one group, each once. */
function wayOf(choice: GroupsScene): Thing[] {
  return choice.groups[0]!.items.map((item) => item.thing);
}

function checkMissing(
  g: Obj,
  scene: GroupsScene,
  offered: Offered | undefined,
  problems: Problems,
): void {
  const before = problems.length;
  const kinds = list(g.kinds, "givens.kinds", problems, 2, 3).map((k, i) =>
    checkThings(k, `givens.kinds[${i}]`, problems, 2),
  );
  const all = kinds.flat();
  all.forEach((t, i) => {
    if (all.findIndex((o) => sameThing(o, t)) !== i)
      problems.push(`givens.kinds: ${wordOf(t)} is in two kinds`);
  });
  choicesOf<GroupsScene>(
    offered,
    "which-is-missing",
    "groups",
    (o, path) => {
      if (o.groups.length !== 1) problems.push(`${path}: must be a scene of one group, a way`);
      else groupThings(o, 0, problems, path);
    },
    problems,
  );
  if (problems.length > before) return;
  const shown: Thing[][] = [];
  scene.groups.forEach((_, i) => {
    const way = groupThings(scene, i, problems);
    const fits =
      way.length === kinds.length &&
      kinds.every((kind) => way.filter((t) => kind.some((k) => sameThing(k, t))).length === 1);
    if (!fits) problems.push(`groups[${i}]: is not a way, one thing of each kind`);
    else if (shown.some((w) => sameSet(w, way)))
      problems.push(`groups[${i}]: shows the same way as another group`);
    shown.push(way);
  });
  if (waysOf(kinds).length > 12) problems.push("givens.kinds: at most 12 ways for the solver");
}

function checkRules(g: Obj, problems: Problems): void {
  const before = problems.length;
  const things = list(g.things, "givens.things", problems, 2, orderMost);
  things.forEach((t, i) => {
    text(t, `givens.things[${i}]`, problems, 20);
    if (things.indexOf(t) !== i) problems.push(`givens.things[${i}]: ${String(t)} is named twice`);
  });
  if (problems.length > before || g.rules === undefined) return;
  const named = (value: unknown, path: string) => {
    if (typeof value !== "string" || !things.includes(value))
      problems.push(`${path}: must be one of givens.things`);
  };
  list(g.rules, "givens.rules", problems, 1, 6).forEach((r, i) => {
    const path = `givens.rules[${i}]`;
    if (!isObj(r)) {
      problems.push(
        `${path}: must be a rule, as {"who": "kite", "is": "not-at", "place": "left-end"}`,
      );
      return;
    }
    const b = problems.length;
    const is = oneOf(r.is, shelfRules, `${path}.is`, problems);
    if (problems.length > b) return;
    const place = is === "at" || is === "not-at";
    only(r, ["who", "is", place ? "place" : "of"], path, problems, `a rule ${is}`);
    named(r.who, `${path}.who`);
    if (place) {
      if (r.place !== "left-end" && r.place !== "right-end")
        int(r.place, `${path}.place`, problems, 1, things.length);
    } else {
      named(r.of, `${path}.of`);
      if (r.of === r.who) problems.push(`${path}.of: is the same as who`);
    }
  });
}

function checkPicks(g: Obj, scene: GroupsScene | undefined, problems: Problems): void {
  const before = problems.length;
  let sizes: number[];
  const all: Thing[][] = [];
  if (!scene) {
    if (g.never !== undefined)
      problems.push(
        "givens.never: names things of the groups of a scene, and the task has none; counts name no things",
      );
    sizes = list(g.counts, "givens.counts", problems, 2, 3).map((c, i) =>
      int(c, `givens.counts[${i}]`, problems, 1, pickMost),
    );
  } else {
    if (g.counts !== undefined) problems.push("givens.counts: the scene draws the groups");
    if (scene.groups.length < 2 || scene.groups.length > 3)
      problems.push("groups: how-many-picks reads two or three groups");
    sizes = scene.groups.map((_, i) => {
      const things = groupThings(scene, i, problems);
      things.forEach((t, j) => {
        if (all.flat().some((o) => sameThing(o, t)))
          problems.push(`groups[${i}].items[${j}]: ${wordOf(t)} stands in two groups`);
      });
      all.push(things);
      return things.length;
    });
  }
  const ways = sizes.reduce((a, b) => a * b, 1);
  if (problems.length === before && ways > picksMost)
    problems.push(`question.ask: ${ways} ways; how-many-picks counts at most ${picksMost}`);
  if (problems.length === before && g.never !== undefined) checkNever(g.never, all, problems);
}

/** checkNever reads the pairs that never go together, each of two things of two of the groups. */
function checkNever(value: unknown, groups: readonly Thing[][], problems: Problems): void {
  const before = problems.length;
  const pairs: Thing[][] = [];
  list(value, "givens.never", problems, 1, 3).forEach((pair, i) => {
    const path = `givens.never[${i}]`;
    const start = problems.length;
    const things = list(pair, path, problems, 2, 2);
    things.forEach((t, j) => {
      checkThing(t, `${path}[${j}]`, problems);
    });
    if (problems.length > start) return;
    const both = things as Thing[];
    const at = both.map((t) => groups.findIndex((gr) => gr.some((o) => sameThing(o, t))));
    both.forEach((t, j) => {
      if (at[j] === -1) problems.push(`${path}[${j}]: no group holds ${wordOf(t)}`);
    });
    if (problems.length > start) return;
    if (at[0] === at[1])
      problems.push(`${path}: ${wordOf(both[0]!)} and ${wordOf(both[1]!)} stand in one group`);
    if (pairs.some((p) => sameSet(p, both)))
      problems.push(`${path}: names the same two things as another pair`);
    pairs.push(both);
  });
  if (problems.length === before && allowed(groups, pairs) === 0)
    problems.push("givens.never: leaves no way to take one thing from each group");
}

/** allowed counts the ways to take one thing of each group that hold no pair of never. */
function allowed(groups: readonly Thing[][], never: readonly (readonly Thing[])[]): number {
  return waysOf(groups).filter(
    (way) => !never.some((pair) => pair.every((t) => way.some((o) => sameThing(o, t)))),
  ).length;
}

const inRange = (g: Obj | EnumerateGivens) => g.from !== undefined || g.to !== undefined;

/**
 * checkRange reads a range, from and to, in the place of the members beside it, and one clue to
 * most of the numbers in it.
 */
function checkRange(g: Obj, beside: readonly string[], most: number, problems: Problems): void {
  for (const m of beside)
    if (g[m] !== undefined)
      problems.push(`givens.${m}: from and to tell the numbers tried; leave it out`);
  const before = problems.length;
  const from = int(g.from, "givens.from", problems, 1, largestNumber);
  const to = int(g.to, "givens.to", problems, 1, largestNumber);
  if (problems.length === before && to <= from)
    problems.push(`givens.to: must be above givens.from, ${from}`);
  if (problems.length === before)
    checkClues(g.keep, numbersFrom(from, to), "givens.keep", problems, most);
}

/** checkMatch reads how the clues of a range go together, which one clue alone does not. */
function checkMatch(g: Obj, problems: Problems): void {
  if (g.match === undefined) return;
  oneOf(g.match, matchings, "givens.match", problems);
  if (Array.isArray(g.keep) && g.keep.length < 2)
    problems.push("givens.match: tells how two or three clues go together, and there is one");
}

/** checkAnyDigits reads how-many-numbers told neither cards nor digits: every number of so many digits. */
function checkAnyDigits(g: Obj, problems: Problems): void {
  if (g.repeat !== undefined)
    problems.push(
      "givens.repeat: with no cards and no givens.digits a digit stands as often as it likes; leave it out",
    );
  const before = problems.length;
  const places = int(g.places, "givens.places", problems, 2, placesMost);
  if (problems.length === before && g.keep !== undefined)
    checkClues(g.keep, numbersWith(places), "givens.keep", problems, 2);
}

/** checkWhich reads which-keeps: the numbers of the options, and clues each of them can be asked. */
function checkWhich(g: Obj, offered: Offered | undefined, problems: Problems): void {
  const before = problems.length;
  const options = offered?.options ?? [];
  if (options.length < 2)
    problems.push("options: which-keeps reads the task's options, two numbers or more");
  const numbers = options.map((o, i) =>
    int("number" in o ? o.number : undefined, `options[${i}]`, problems, 1, largestNumber),
  );
  const shortest = Math.min(placesMost, ...numbers.map((n) => String(n).length));
  if (problems.length > before) return;
  list(g.keep, "givens.keep", problems, 1, rangeCluesMost).forEach((c, i) => {
    checkClue(c, shortest, `givens.keep[${i}]`, problems);
  });
}

function checkNumbers(g: Obj, scene: GroupsScene | undefined, problems: Problems): void {
  if (g.match !== undefined && !inRange(g))
    problems.push("givens.match: goes with a range of numbers, givens.from and givens.to");
  if (inRange(g)) {
    if (scene) problems.push("scene: how-many-numbers with from and to reads no scene");
    checkRange(g, ["digits", "places", "repeat"], rangeCluesMost, problems);
    checkMatch(g, problems);
    return;
  }
  if (!scene && g.digits === undefined) {
    checkAnyDigits(g, problems);
    return;
  }
  flagOf(g.repeat, "givens.repeat", problems);
  const before = problems.length;
  if (g.places !== undefined) int(g.places, "givens.places", problems, 2, placesMost);
  const size = problems.length > before ? placesMost : ((g.places ?? 2) as number);
  if (g.keep !== undefined)
    list(g.keep, "givens.keep", problems, 1, 2).forEach((c, i) => {
      checkClue(c, size, `givens.keep[${i}]`, problems);
    });
  const enough = (cards: number) => {
    const places = (g.places ?? 2) as number;
    if (cards >= 2 && places > cards && places <= placesMost && g.repeat !== true)
      problems.push(
        `givens.places: ${cards === 2 ? "two" : "three"} cards make no number of ${places === 3 ? "three" : "four"} digits; givens.repeat lets a digit stand again`,
      );
  };
  const digits: number[] = [];
  const add = (d: number, path: string) => {
    if (digits.includes(d)) problems.push(`${path}: the digit ${d} stands twice`);
    digits.push(d);
  };
  if (!scene) {
    list(g.digits, "givens.digits", problems, 2, cardsMost).forEach((d, i) => {
      add(int(d, `givens.digits[${i}]`, problems, 0, 9), `givens.digits[${i}]`);
    });
    enough(digits.length);
    return;
  }
  if (g.digits !== undefined) problems.push("givens.digits: the scene draws the cards");
  if (scene.groups.length !== 1) {
    problems.push("groups: how-many-numbers reads one group of digit cards");
    return;
  }
  const items = scene.groups[0]!.items;
  if (items.length < 2 || items.length > cardsMost)
    problems.push("groups[0].items: how-many-numbers reads two to five cards");
  items.forEach((item, j) => {
    const path = `groups[0].items[${j}]`;
    const t = item.thing;
    if (typeof t !== "object" || !("card" in t) || !/^\d$/.test(t.card)) {
      problems.push(`${path}: must be a card of one digit, as {"card": "4"}`);
      return;
    }
    if (item.count !== 1) problems.push(`${path}.count: each card stands once`);
    add(Number(t.card), path);
  });
  enough(items.length);
}

/** checkClued reads the numbers tried and the clues of largest-number, smallest-number and only-number. */
function checkClued(g: Obj, problems: Problems): void {
  if (inRange(g)) {
    checkRange(g, ["places"], 5, problems);
    return;
  }
  const before = problems.length;
  const digits = int(g.places, "givens.places", problems, 1, placesMost);
  if (problems.length === before) checkClues(g.keep, numbersWith(digits), "givens.keep", problems);
}

function checkWritten(g: Obj, problems: Problems): void {
  const before = problems.length;
  const from = int(g.from, "givens.from", problems, 1, largestNumber);
  const to = int(g.to, "givens.to", problems, 1, largestNumber);
  if (problems.length === before && to < from)
    problems.push(`givens.to: ${to} is below givens.from, ${from}`);
  if (g.digit !== undefined) int(g.digit, "givens.digit", problems, 0, 9);
}

function checkPay(g: Obj, problems: Problems): void {
  const before = problems.length;
  const coins = list(g.coins, "givens.coins", problems, 2, 4).map((c, i) =>
    int(c, `givens.coins[${i}]`, problems, 1, largestNumber),
  );
  coins.forEach((c, i) => {
    if (coins.indexOf(c) !== i) problems.push(`givens.coins[${i}]: the coin ${c} is named twice`);
  });
  const amount = int(g.amount, "givens.amount", problems, 1, largestNumber);
  if (problems.length === before && waysToPay(coins, amount) === 0)
    problems.push(`givens.amount: the coins ${coins.join(", ")} cannot make ${amount} exactly`);
}

/**
 * waysToPay counts the ways the coins make an amount, each way the number of each coin: coin by
 * coin, the ways to make every smaller amount with the coins so far.
 */
function waysToPay(coins: readonly number[], amount: number): number {
  const ways = Array.from({ length: amount + 1 }, (_, i) => (i === 0 ? 1 : 0));
  for (const c of coins) for (let a = c; a <= amount; a++) ways[a]! += ways[a - c]!;
  return ways[amount]!;
}

/** timesWritten counts a digit, or every digit, in the whole numbers from one to another. */
function timesWritten(from: number, to: number, digit: number | undefined): number {
  let found = 0;
  for (let n = from; n <= to; n++)
    for (const d of String(n)) if (digit === undefined || Number(d) === digit) found++;
  return found;
}

/** digitsOf are the digits of the cards, drawn or told. */
function digitsOf(scene: GroupsScene | undefined, g: EnumerateGivens): number[] {
  if (!scene) return g.digits!;
  return scene.groups[0]!.items.map((item) => Number((item.thing as { card: string }).card));
}

/** triedOf are the numbers a question tries: those of its range, or all of so many digits. */
function triedOf(g: EnumerateGivens): Tried {
  return inRange(g) ? numbersFrom(g.from as number, g.to as number) : numbersWith(g.places!);
}

/** matched counts the numbers tried that keep the clues as match says. */
function matched(
  tried: Tried,
  clues: readonly NumberClue[],
  match: (typeof matchings)[number],
): number {
  const fits = {
    all: (kept: number) => kept === clues.length,
    any: (kept: number) => kept > 0,
    one: (kept: number) => kept === 1,
    none: (kept: number) => kept === 0,
  }[match];
  return tried.numbers.filter((n) => fits(clues.filter((c) => keeps(c, n)).length)).length;
}

/** lastDigit is the last digit of a product of so many equal factors, multiplied one at a time. */
function lastDigit(factor: number, count: number): number {
  let last = 1;
  for (let i = 0; i < count; i++) last = (last * factor) % 10;
  return last;
}

/** pairsOf counts the pairs a group makes, each once, or once from each side. */
const pairsOf = (n: number, eachWay: boolean | undefined) =>
  eachWay ? n * (n - 1) : (n * (n - 1)) / 2;

/**
 * numbersOf counts the numbers of so many places the digits, all different, make that keep every
 * clue.
 */
function numbersOf(
  digits: readonly number[],
  places: number,
  repeat: boolean,
  clues: readonly NumberClue[],
): number {
  let numbers = digits.filter((d) => d !== 0);
  for (let p = 1; p < places; p++)
    numbers = numbers.flatMap((n) =>
      digits.filter((d) => repeat || !String(n).includes(String(d))).map((d) => n * 10 + d),
    );
  return numbers.filter((n) => clues.every((c) => keeps(c, n))).length;
}

function placeOf(scene: MapScene, id: unknown, path: string, problems: Problems): void {
  if (typeof id !== "string" || !scene.places.some((p) => p.id === id))
    problems.push(`${path}: must be the id of a place of the map`);
}

function check(
  question: unknown,
  givens: unknown,
  scene: Scene | undefined,
  offered?: Offered,
): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { ask } = read;
  if (givens !== undefined && !isObj(givens)) {
    problems.push("givens: must be an object");
    return problems;
  }
  const g: Obj = givens ?? {};
  only(g, takes[ask], "givens", problems, `the givens of ${ask}`);
  const wants = reading[ask];
  if (scene && scene.kind !== wants)
    problems.push(
      `scene.kind: ${ask} reads ${wants ? `a scene of ${wants}` : "no scene; the statement tells it all"}`,
    );
  if (problems.length > 0) return problems;
  switch (ask) {
    case "how-many-pairs":
      if (!scene) {
        list(g.counts, "givens.counts", problems, 2, 2).forEach((c, i) => {
          int(c, `givens.counts[${i}]`, problems, 1, pairMost);
        });
        break;
      }
      if (g.counts !== undefined) problems.push("givens.counts: the scene draws the groups");
      if ((scene as GroupsScene).groups.length !== 2)
        problems.push("groups: how-many-pairs reads two groups");
      else for (const i of [0, 1]) groupThings(scene as GroupsScene, i, problems);
      break;
    case "how-many-routes": {
      if (!scene) {
        sceneless(ask, "a map", problems);
        break;
      }
      const map = scene as MapScene;
      placeOf(map, g.from, "givens.from", problems);
      placeOf(map, g.to, "givens.to", problems);
      if (g.via !== undefined) placeOf(map, g.via, "givens.via", problems);
      if (g.from === g.to) problems.push("givens.to: is the same place as givens.from");
      if (g.via !== undefined && (g.via === g.from || g.via === g.to))
        problems.push("givens.via: is the start or the end");
      if (map.route !== undefined)
        problems.push("route: a highlighted way draws one of the ways counted");
      break;
    }
    case "how-many-pairs-within":
      int(g.count, "givens.count", problems, 2, pairMost);
      flagOf(g.eachWay, "givens.eachWay", problems);
      break;
    case "group-from-pairs":
      flagOf(g.eachWay, "givens.eachWay", problems);
      int(g.pairs, "givens.pairs", problems, 1, pairsOf(pairMost, g.eachWay === true));
      break;
    case "which-keeps":
      checkWhich(g, offered, problems);
      break;
    case "last-digit":
      int(g.factor, "givens.factor", problems, 2, 9);
      int(g.count, "givens.count", problems, 2, factorsMost);
      break;
    case "which-is-missing":
      if (!scene) sceneless(ask, "the ways shown, a scene of groups", problems);
      else checkMissing(g, scene as GroupsScene, offered, problems);
      break;
    case "how-many-orders":
      checkRules(g, problems);
      break;
    case "how-many-picks":
      checkPicks(g, scene as GroupsScene | undefined, problems);
      break;
    case "how-many-numbers":
      checkNumbers(g, scene as GroupsScene | undefined, problems);
      break;
    case "largest-number":
    case "smallest-number":
    case "only-number":
      checkClued(g, problems);
      break;
    case "times-written":
      checkWritten(g, problems);
      break;
    case "ways-to-pay":
      checkPay(g, problems);
      break;
  }
  return problems;
}

/**
 * routes counts the ways from one place to another along the roads, none
 * through a place twice, that pass via if it is given. The map holds at
 * most 12 places, so the search walks every such way.
 */
function routes(map: MapScene, from: string, to: string, via: string | undefined): number {
  const next = (id: string) =>
    map.roads.flatMap((r) => (r.from === id ? [r.to] : r.to === id && !r.arrow ? [r.from] : []));
  const seen = new Set<string>([from]);
  const walk = (at: string, passed: boolean): number => {
    if (at === to) return passed ? 1 : 0;
    let ways = 0;
    for (const id of next(at)) {
      if (seen.has(id)) continue;
      seen.add(id);
      ways += walk(id, passed || id === via);
      seen.delete(id);
    }
    return ways;
  };
  return walk(from, via === undefined);
}

function keepsRule(order: readonly string[], rule: ShelfRule): boolean {
  const at = order.indexOf(rule.who);
  if ("place" in rule) {
    const place =
      rule.place === "left-end"
        ? 0
        : rule.place === "right-end"
          ? order.length - 1
          : rule.place - 1;
    return rule.is === "at" ? at === place : at !== place;
  }
  const of = order.indexOf(rule.of);
  if (rule.is === "next-to") return Math.abs(at - of) === 1;
  if (rule.is === "not-next-to") return Math.abs(at - of) !== 1;
  return rule.is === "left-of" ? at < of : at > of;
}

function itemReads(scene: GroupsScene): string[] {
  return scene.groups.flatMap((g, i) => g.items.map((_, j) => `groups[${i}].items[${j}]`));
}

function solve(
  scene: Scene | undefined,
  question: EnumerateQuestion,
  givens: EnumerateGivens,
  offered?: Offered,
): Proof {
  const g = givens ?? {};
  switch (question.ask) {
    case "how-many-pairs": {
      if (!scene) return solved({ number: g.counts![0]! * g.counts![1]! }, []);
      const groups = (scene as GroupsScene).groups;
      return solved(
        { number: groups[0]!.items.length * groups[1]!.items.length },
        itemReads(scene as GroupsScene),
      );
    }
    case "how-many-routes": {
      const map = scene as MapScene;
      const reads = [...placeReads(map), ...map.roads.map((_, i) => `roads[${i}]`)];
      return solved({ number: routes(map, g.from as string, g.to as string, g.via) }, reads);
    }
    case "how-many-pairs-within":
      return solved({ number: pairsOf(g.count!, g.eachWay) }, []);
    case "group-from-pairs": {
      for (let n = 2; n <= pairMost; n++)
        if (pairsOf(n, g.eachWay) === g.pairs) return solved({ number: n }, []);
      return unsolved(`no group makes just ${g.pairs} pairs`, []);
    }
    case "which-keeps": {
      const hits = (offered?.options ?? []).filter(
        (o): o is { number: number } =>
          "number" in o && g.keep!.every((clue) => keeps(clue, o.number)),
      );
      if (hits.length === 1) return solved(hits[0]!, []);
      const why = hits.length === 0 ? "no option keeps" : `${hits.length} options keep`;
      return unsolved(`${why} every clue`, [], hits);
    }
    case "last-digit":
      return solved({ number: lastDigit(g.factor!, g.count!) }, []);
    case "which-is-missing": {
      if (!scene) return noScene;
      const groups = scene as GroupsScene;
      const shown = groups.groups.map((gr) => gr.items.map((item) => item.thing));
      const missing = waysOf(g.kinds!).filter((w) => !shown.some((s) => sameSet(s, w)));
      const reads = itemReads(groups);
      const hits = ((offered?.choices ?? []) as GroupsScene[]).flatMap((o, i) =>
        missing.some((w) => sameSet(w, wayOf(o))) ? [{ letter: letters[i]! }] : [],
      );
      if (missing.length === 1 && hits.length === 1) return solved(hits[0]!, reads);
      const ways = missing.map((w) => w.map((t) => wordOf(t)).join(" and "));
      return unsolved(
        missing.length === 0
          ? "the groups show every way"
          : `${ways.join("; ")} ${missing.length === 1 ? "is" : "are"} missing, and ${hits.length} of the options show${hits.length === 1 ? "s" : ""} ${missing.length === 1 ? "it" : "one"}`,
        reads,
        hits,
      );
    }
    case "how-many-picks": {
      if (!scene) return solved({ number: g.counts!.reduce((a, b) => a * b, 1) }, []);
      const things = (scene as GroupsScene).groups.map((gr) => gr.items.map((i) => i.thing));
      return solved({ number: allowed(things, g.never ?? []) }, itemReads(scene as GroupsScene));
    }
    case "how-many-numbers": {
      const cards = scene as GroupsScene | undefined;
      const clues = g.keep ?? [];
      if (!cards && !g.digits)
        return solved({ number: matched(triedOf(g), clues, g.match ?? "all") }, []);
      const found = numbersOf(digitsOf(cards, g), g.places ?? 2, g.repeat === true, clues);
      return solved({ number: found }, cards ? itemReads(cards) : []);
    }
    case "largest-number":
    case "smallest-number":
    case "only-number": {
      const tried = triedOf(g);
      const kept = numbersKept(tried, g.keep!);
      if (kept.length === 0) return unsolved(`no ${tried.one} keeps every clue`, []);
      if (question.ask === "largest-number") return solved({ number: kept.at(-1)! }, []);
      if (question.ask === "smallest-number" || kept.length === 1)
        return solved({ number: kept[0]! }, []);
      return several(kept, `${kept.length} numbers keep every clue`, []);
    }
    case "times-written":
      return solved({ number: timesWritten(g.from as number, g.to as number, g.digit) }, []);
    case "ways-to-pay":
      return solved({ number: waysToPay(g.coins!, g.amount!) }, []);
    case "how-many-orders": {
      let ways = 0;
      for (const order of permutations(g.things!))
        if ((g.rules ?? []).every((r) => keepsRule(order, r))) ways++;
      return solved({ number: ways }, []);
    }
  }
}

/**
 * What a map's places say: each place's name and look. Where a place stands
 * only draws it — the roads join places by their names —, so its `at` is no
 * fact.
 */
function placeReads(map: MapScene): string[] {
  return map.places.flatMap((p, i) =>
    (["id", "look", "label", "color"] as const)
      .filter((m) => p[m] !== undefined)
      .map((m) => `places[${i}].${m}`),
  );
}

/**
 * The facts of a scene of groups are its items; of a map, its places' names
 * and looks, its roads and its highlighted way.
 */
function facts(scene: Scene): string[] {
  if (scene.kind === "groups") return itemReads(scene);
  return [
    ...placeReads(scene),
    ...scene.roads.map((_, i) => `roads[${i}]`),
    ...(scene.route ? ["route"] : []),
  ];
}

/**
 * enumerateSolver lists the ways to choose, to go and to order, and the
 * numbers that keep clues: the questions of EnumerateQuestion. Every way is
 * listed, at most 12 of all that take one thing of each kind and every order
 * of at most five things; a map holds at most 12 places, and every way
 * through them is walked; clues are tried on every number of so many digits,
 * of a range up to 10 000, or of the task's options.
 */
export const enumerateSolver: Solver<Scene, EnumerateQuestion, EnumerateGivens> = {
  name: "enumerate",
  kinds: ["groups", "map"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
