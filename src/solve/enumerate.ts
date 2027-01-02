import type { GridScene } from "../kinds/grid.ts";
import { type GroupsScene, isEmpty } from "../kinds/groups.ts";
import type { LineScene } from "../kinds/line.ts";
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
  checkTogether,
  judged,
  keeps,
  keptOf,
  type NumberClue,
  numbersFrom,
  numbersWith,
  placesMost,
  type Tried,
  widest,
} from "./clues.ts";
import { type AmountsGivens, type AmountsQuestion, amounts } from "./enumerate-amounts.ts";
import {
  type ByAnswersGivens,
  type ByAnswersQuestion,
  byAnswers,
  cellFacts,
} from "./enumerate-answers.ts";
import { type PutAsideGivens, type PutAsideQuestion, putAside } from "./enumerate-aside.ts";
import {
  checkParts,
  checkTerms,
  checkTold,
  chosen,
  chosenOfAll,
  type EnumerateToldGivens,
  type EnumerateToldQuestion,
  isTold,
  lastDigit,
  lastOfTerms,
  solveTold,
  type ToldGivens,
  toldMembers,
  toldReads,
  toldTakes,
} from "./enumerate-asks.ts";
import {
  type BestChosenGivens,
  type BestChosenQuestion,
  bestChosen,
  checkSets,
  setsKept,
} from "./enumerate-chosen.ts";
import {
  checkDivisorCount,
  type DivisorCountGivens,
  type DivisorCountQuestion,
  solveDivisorCount,
} from "./enumerate-divisors.ts";
import {
  allWays,
  type Counted,
  checkListed,
  checkShare,
  countOf,
  type EnumerateListedGivens,
  type EnumerateListedQuestion,
  isListed,
  isShare,
  listedMembers,
  listedTakes,
  matchings,
  type ShareAsk,
  shareText,
  solveListed,
} from "./enumerate-listed.ts";
import { type LongDigitsGivens, type LongDigitsQuestion, longDigits } from "./enumerate-long.ts";
import {
  type FromPairSumsGivens,
  type FromPairSumsQuestion,
  fromPairSums,
} from "./enumerate-pair-sums.ts";
import {
  type BestOfPlacesGivens,
  type BestOfPlacesQuestion,
  bestOfPlaces,
} from "./enumerate-places.ts";
import {
  checkSameRest,
  type SameRestGivens,
  type SameRestQuestion,
  solveSameRest,
} from "./enumerate-rest.ts";
import {
  type HowManyRowsGivens,
  type HowManyRowsQuestion,
  type HowManySharesGivens,
  type HowManySharesQuestion,
  howManyRows,
  howManyShares,
  type WaysToLayGivens,
  type WaysToLayQuestion,
  waysToLay,
} from "./enumerate-rows.ts";
import type { AskedScene, Asking } from "./enumerate-scenes.ts";
import { type PlaceSignsGivens, type PlaceSignsQuestion, placeSigns } from "./enumerate-signs.ts";
import { type TwoNumbersGivens, type TwoNumbersQuestion, twoNumbers } from "./enumerate-two.ts";
import {
  type UnknownCardGivens,
  type UnknownCardQuestion,
  unknownCard,
} from "./enumerate-unknown.ts";
import { lineFacts } from "./gaps.ts";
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
import { askOf, flagOf, groupsFacts, sceneless } from "./question.ts";
import { sumOf } from "./sum-text.ts";

/**
 * A rule of an order of things on a shelf: at and not-at put a thing at an
 * end or in a place counted from the left; next-to and not-next-to, left-of
 * and right-of, place it beside or anywhere left or right of another.
 */
export type ShelfRule =
  | { who: string; is: "at" | "not-at"; place: number | "left-end" | "right-end" }
  | { who: string; is: "next-to" | "not-next-to" | "left-of" | "right-of"; of: string };

/** The givens that the files of the questions tell themselves. */
type GivensOfFiles =
  | EnumerateToldGivens
  | EnumerateListedGivens
  | SameRestGivens
  | DivisorCountGivens
  | BestOfPlacesGivens
  | PutAsideGivens
  | TwoNumbersGivens
  | LongDigitsGivens
  | AmountsGivens
  | PlaceSignsGivens
  | BestChosenGivens
  | ByAnswersGivens
  | HowManyRowsGivens
  | HowManySharesGivens
  | WaysToLayGivens
  | FromPairSumsGivens
  | UnknownCardGivens;

/** AnyOf holds every member of some types, each left out or as any one of them has it. */
type AnyOf<T> = {
  [K in T extends unknown ? keyof T : never]?: T extends unknown
    ? K extends keyof T
      ? Exclude<T[K], undefined>
      : never
    : never;
};

/**
 * The givens of enumerate, each question's own; those of the questions of EnumerateToldQuestion
 * are told at EnumerateToldGivens, those of `number-at` and `sum-of-numbers` at
 * EnumerateListedGivens, of `same-rest` at SameRestGivens, of `divisor-count` at
 * DivisorCountGivens, of `best-of-places` at BestOfPlacesGivens, of `put-aside` at PutAsideGivens,
 * of `two-numbers` at TwoNumbersGivens, of `long-digits` at LongDigitsGivens, of `amounts` at
 * AmountsGivens, of `place-signs` at PlaceSignsGivens, of `best-chosen` at BestChosenGivens, of
 * `by-answers` at ByAnswersGivens, of `how-many-rows` at HowManyRowsGivens, of `how-many-shares` at
 * HowManySharesGivens, of `ways-to-lay` at WaysToLayGivens, of `from-pair-sums` at
 * FromPairSumsGivens and of `unknown-card` at UnknownCardGivens:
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
 * - `how-many-chosen`: count, how many there are, 2 to 100, size, how many of
 *   them are chosen, 1 to count, and ordered, true when the order they are
 *   chosen in tells two ways apart; or parts alone, in their place: two or
 *   three groups to choose from, each its count and size, as
 *   `[{"count": 6, "size": 2}, {"count": 4, "size": 1}]`; or numbers, size and one
 *   of sum and product, sets of number cards by what these keep, told at
 *   EnumerateToldGivens.
 * - `how-many-picks`: counts, the number in each of two to six groups, 1 to
 *   100, when there is no scene; never, with a scene, one to three pairs of
 *   things of two different groups that no way takes together.
 * - `how-many-numbers`: digits, the digits of the cards when there is no
 *   scene; places, how many digits a number has, 2 to 6, 2 when it is left
 *   out; repeat, true when a digit may stand more than once in a number;
 *   keep, one to three clues (NumberClue) that every number counted keeps.
 *   With no scene digits may be left out, places then given and repeat not:
 *   a number has any digits, each as often as it likes. In the place of
 *   digits, places and repeat, from and to, the first and the last number
 *   tried, each 1 to 1 000 000, to above from; keep is then one to three clues,
 *   none of a digit's place, and match may tell how two or three go together:
 *   the numbers counted keep "all" of them, as when it is left out, "any",
 *   at least one, "one", just one, or "none". With one clue match may be "none"
 *   alone: the numbers counted are those that do not keep it.
 * - `largest-number`, `smallest-number`, `only-number` and `any-number`: places, how many
 *   digits the number has, 1 to 6, or in its place from and to, as
 *   how-many-numbers takes them; keep, one to five clues (NumberClue) it
 *   keeps, with from and to none of a digit's place. With digits, and repeat
 *   or without it, the numbers are those the cards of these digits make, as
 *   how-many-numbers has them: places is then 2 to 6, and keep one to three.
 * - `which-keeps`: keep, one to three clues (NumberClue), none of a digit's place
 *   when the options are sums or differences.
 * - `which-digit`: number, a text of digits with "?" at one place or more, up to
 *   nine, as "7?32", and keep, one to three clues (NumberClue).
 * - `last-digit`: factor, 2 to 1000, and count, how many times it stands in the
 *   product, 2 to 10 000; or in their place terms, two to four such products,
 *   each its factor and its count, there from 1, and does, "sum" or "product",
 *   whether they are added or multiplied.
 * - `times-written`: from and to, the first and the last number written, 1
 *   to 1 000 000, to not below from; digit, 0 to 9, left out for every digit.
 * - `ways-to-pay`: coins, the two to four different values of the coins, and
 *   amount, what they pay, each 1 to 10 000.
 */
export type EnumerateGivens = AnyOf<GivensOfFiles | OwnGivens>;

/** The givens of the questions that this file answers itself. */
type OwnGivens = {
  counts?: number[];
  never?: [Thing, Thing][];
  from?: string | number;
  via?: string;
  to?: string | number;
  count?: number;
  size?: number;
  ordered?: boolean;
  number?: string;
  eachWay?: boolean;
  kinds?: Thing[][];
  things?: string[];
  rules?: ShelfRule[];
  digits?: number[];
  places?: number | [number, number];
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
 * way, or by a count that comes to the same; those of EnumerateToldQuestion
 * read the statement alone, four of them a row of cards too, and are told there; `number-at` and
 * `sum-of-numbers` are told at EnumerateListedQuestion, `same-rest` at
 * SameRestQuestion and `divisor-count` at DivisorCountQuestion, and each question that stands in a
 * file of its own at its own type: BestOfPlacesQuestion, PutAsideQuestion, TwoNumbersQuestion,
 * LongDigitsQuestion, AmountsQuestion, PlaceSignsQuestion, BestChosenQuestion, ByAnswersQuestion,
 * HowManyRowsQuestion, HowManySharesQuestion, WaysToLayQuestion, FromPairSumsQuestion and
 * UnknownCardQuestion. With share, `how-many-orders`, `how-many-chosen` and `how-many-numbers`
 * answer the part that the ways counted are of all the ways there are without
 * givens.rules, givens.sum or givens.product, or givens.keep and givens.match,
 * a text in lowest terms, "7/15", "0" or "1": from 1 to 30, the numbers that 3
 * or 5 goes into are 7/15 of all. share is refused where none of those givens
 * is there, and where two options name one part, as 14/30 beside 7/15:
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
 * - `how-many-orders`: the orders of givens.things, at most seven, or ten with no
 *   rules, that keep every rule, a number; it reads no scene.
 * - `how-many-chosen`: the ways to choose givens.size of givens.count, a number:
 *   3 of 10 in 120 ways, or with ordered 720; with givens.parts the ways to
 *   choose from every part, multiplied: 2 of 6 and 1 of 4 in 60; with
 *   givens.numbers the sets of those cards, the order not counted, whose sum or
 *   product keeps givens.sum or givens.product: 3 of the cards 1 to 11 with an
 *   odd sum in 80. It reads no scene and refuses more than 1 000 000 ways, or
 *   sets to try, and a clue that every set keeps.
 * - `how-many-picks`: the ways to take one thing from each of two to six
 *   groups, two to four of them drawn, a hat, a scarf and a bag, a number; it reads every group of a
 *   scene of groups, each thing once, or givens.counts with no scene. With
 *   givens.never a way that holds both things of a pair is not counted. There
 *   are at most 10 000 ways before that rule, or 1 000 000 told by counts. It refuses never with no scene, a
 *   thing no group holds, two things of one group, a pair named twice in
 *   either order, and pairs that leave no way.
 * - `how-many-numbers`: the different numbers of givens.places digits that
 *   two to ten digit cards make side by side, each card used once in a
 *   number unless givens.repeat, a 0 never first, that keep every clue of
 *   givens.keep, a number, which may be 0; it reads the one group of a scene
 *   of groups, each item a card of one digit, or givens.digits with no scene.
 *   It refuses more places than cards without repeat, and a clue of a place
 *   the number has not. With neither cards nor digits it counts all the
 *   numbers of givens.places digits that keep the clues — with places 3 and
 *   digit-sum 4 there are 10 —, and with givens.from and givens.to the
 *   numbers of that range, both ends tried, that keep them as givens.match
 *   says: from 1 to 60, shared by 4 and shared by 6 with nothing left, all 5,
 *   any 20, one 15 and none 40; from 1000 to 9999, none of the one clue
 *   different, at least two digits the same, 4464. These two read no scene,
 *   and refuse a clue that every number tried keeps and two that keep the same
 *   numbers.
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
 * - `any-number`: whether some number keeps every clue, a truth, with the
 *   givens and the refusals of only-number: no number from 1 to 100 is a square
 *   and a prime, so no. Where several keep them the answer is yes as well.
 * - `which-keeps`: the one of the task's options that keeps every clue of
 *   givens.keep, a number: of 215, 241, 342, 413 and 529 only 342 is shared by
 *   3 with nothing left. It reads the numbers from the options, never from the
 *   givens, and no scene; it refuses an option that is no whole number from 1
 *   to 1 000 000, "it cannot be told" among them, and a clue of a place that a
 *   number of the options has not. It is not proved when two options keep the
 *   clues, and has no answer when none does. In the place of numbers the
 *   options may all be texts of a sum or a difference, two or three whole
 *   numbers from 1 to 1 000 000 with + or − (U+2212) between them, a space on
 *   each side of the sign, the digits of a number of five digits or more
 *   parted by threes with a space: "7200 + 45", "12 600 − 33". The clues are
 *   tried on what each comes to, worked from the left, and the answer is the
 *   option as it is written, a text. It then refuses a number among the texts,
 *   a text that comes to less than 1 or more than 1 000 000 or goes below 0 on
 *   the way, and a clue of a digit's place.
 * - `which-digit`: the digit that stands at every "?" of givens.number, one and the
 *   same, so that the number keeps every clue, a number 0 to 9: 7?32 can be
 *   shared by 11 with an 8. It reads no scene; a "?" at the front is no 0. It is
 *   not proved when two digits fit, and has no answer when none does.
 * - `last-digit`: the last digit of the product in which givens.factor stands
 *   givens.count times, a number 0 to 9: of fifty 7s it is 9; or of the
 *   products of givens.terms added or multiplied: of 45 twos and 31 threes 9 as
 *   a sum, 4 as a product. It reads no scene.
 * - `times-written`: how many times givens.digit is written in all the whole
 *   numbers from givens.from to givens.to, both of them written, a number
 *   that holds it twice counted twice; with no digit, how many digits are
 *   written in all; a number, which may be 0. It reads no scene.
 * - `ways-to-pay`: in how many ways the coins of givens.coins make
 *   givens.amount exactly, as many of each as needed, some not used at all,
 *   the order not counted, a number. It reads no scene and refuses an amount
 *   the coins cannot make.
 */
export type EnumerateQuestion =
  | {
      ask:
        | "how-many-pairs"
        | "how-many-routes"
        | "how-many-pairs-within"
        | "group-from-pairs"
        | "which-is-missing"
        | "how-many-picks"
        | "largest-number"
        | "smallest-number"
        | "only-number"
        | "any-number"
        | "which-keeps"
        | "which-digit"
        | "last-digit"
        | "times-written"
        | "ways-to-pay";
    }
  | { ask: "how-many-orders" | "how-many-chosen" | "how-many-numbers"; share?: boolean }
  | EnumerateToldQuestion
  | EnumerateListedQuestion
  | SameRestQuestion
  | DivisorCountQuestion
  | OwnFileQuestion;

/** The questions that stand in files of their own, each told whole there. */
type OwnFileQuestion =
  | BestOfPlacesQuestion
  | PutAsideQuestion
  | TwoNumbersQuestion
  | LongDigitsQuestion
  | AmountsQuestion
  | PlaceSignsQuestion
  | BestChosenQuestion
  | ByAnswersQuestion
  | HowManyRowsQuestion
  | HowManySharesQuestion
  | WaysToLayQuestion
  | FromPairSumsQuestion
  | UnknownCardQuestion;
type FileAsk = OwnFileQuestion["ask"];

const files: Record<FileAsk, Asking<never, never>> = {
  "best-of-places": bestOfPlaces,
  "put-aside": putAside,
  "two-numbers": twoNumbers,
  "long-digits": longDigits,
  amounts,
  "place-signs": placeSigns,
  "best-chosen": bestChosen,
  "by-answers": byAnswers,
  "how-many-rows": howManyRows,
  "how-many-shares": howManyShares,
  "ways-to-lay": waysToLay,
  "from-pair-sums": fromPairSums,
  "unknown-card": unknownCard,
};

/** ofFiles gathers one member of every question that stands in a file of its own. */
const ofFiles = <T>(member: (asking: Asking<never, never>) => T) =>
  Object.fromEntries(Object.entries(files).map(([ask, asking]) => [ask, member(asking)])) as Record<
    FileAsk,
    T
  >;

/** inFile tells whether a question stands in a file of its own. */
const inFile = (question: { ask: string }): question is OwnFileQuestion =>
  Object.hasOwn(files, question.ask);

const members = {
  "how-many-pairs": [],
  "how-many-routes": [],
  "how-many-pairs-within": [],
  "group-from-pairs": [],
  "which-is-missing": [],
  "how-many-orders": ["share"],
  "how-many-chosen": ["share"],
  "how-many-picks": [],
  "how-many-numbers": ["share"],
  "largest-number": [],
  "smallest-number": [],
  "only-number": [],
  "any-number": [],
  "which-keeps": [],
  "which-digit": [],
  "last-digit": [],
  "times-written": [],
  "ways-to-pay": [],
  ...toldMembers,
  ...listedMembers,
  "same-rest": ["want"],
  "divisor-count": ["of"],
  ...ofFiles((asking) => asking.members),
} as const;

/** The givens each question takes. */
const takes: Record<EnumerateQuestion["ask"], readonly string[]> = {
  "how-many-pairs": ["counts"],
  "how-many-routes": ["from", "via", "to"],
  "how-many-pairs-within": ["count", "eachWay"],
  "group-from-pairs": ["pairs", "eachWay"],
  "which-is-missing": ["kinds"],
  "how-many-orders": ["things", "rules"],
  "how-many-chosen": ["count", "size", "ordered", "parts", "numbers", "sum", "product"],
  "how-many-picks": ["counts", "never"],
  "how-many-numbers": ["digits", "places", "repeat", "from", "to", "keep", "match"],
  "largest-number": ["digits", "places", "repeat", "from", "to", "keep"],
  "smallest-number": ["digits", "places", "repeat", "from", "to", "keep"],
  "only-number": ["digits", "places", "repeat", "from", "to", "keep"],
  "any-number": ["digits", "places", "repeat", "from", "to", "keep"],
  "which-keeps": ["keep"],
  "which-digit": ["number", "keep"],
  "last-digit": ["factor", "count", "terms", "does"],
  "times-written": ["from", "to", "digit"],
  "ways-to-pay": ["coins", "amount"],
  ...toldTakes,
  ...listedTakes,
  "same-rest": ["numbers", "from", "to", "least", "times"],
  "divisor-count": ["terms"],
  ...ofFiles((asking) => asking.takes),
};

/** The scene each question reads, of one kind or of either of two, or none. */
const reading: Partial<Record<EnumerateQuestion["ask"], string | undefined>> = {
  "how-many-pairs": "groups",
  "how-many-routes": "map",
  "how-many-pairs-within": undefined,
  "group-from-pairs": undefined,
  "which-is-missing": "groups",
  "how-many-orders": undefined,
  "how-many-chosen": undefined,
  "how-many-picks": "groups",
  "how-many-numbers": "groups",
  "number-at": "groups",
  "sum-of-numbers": "groups",
  "largest-number": undefined,
  "smallest-number": undefined,
  "only-number": undefined,
  "which-keeps": undefined,
  "which-digit": undefined,
  "last-digit": undefined,
  "times-written": undefined,
  "ways-to-pay": undefined,
  ...toldReads,
  ...ofFiles((asking) => asking.reads?.join(" or ")),
};

/** The most ways how-many-picks lists of groups drawn, before the pairs that never go together, and the most it counts. */
const picksMost = largestNumber;
const waysMost = 1_000_000;
/** The most groups of how-many-picks told and drawn, and the most things of a group. */
const pickedMost = 6;
const drawnMost = 4;
const pairMost = 100;
const cardsMost = 10;
/** The most digits of a number with a digit to find. */
const patternMost = 9;

/** The most clues of the numbers of a range and of those of cards or of so many digits. */
const rangeCluesMost = 3;
const factorsMost = 10_000;

const factorMost = 1000;
/** The most things to order, with rules, each order of them tried, and with none. */
const orderMost = 7;
const counting = ["", "one", "two", "three", "four", "five", "six"] as const;
const freeOrderMost = 10;
const shelfRules = ["at", "not-at", "next-to", "not-next-to", "left-of", "right-of"] as const;
type Scene = GroupsScene | MapScene | LineScene | GridScene;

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
 * groupThings lists the things of a group, refusing a thing that stands in it twice, a fence, which
 * hides its things, and an empty holder.
 */
function groupThings(scene: GroupsScene, i: number, problems: Problems, at = ""): Thing[] {
  const out: Thing[] = [];
  if (scene.groups[i]!.holder === "fence")
    problems.push(
      `${at}${at ? "." : ""}groups[${i}].holder: a fence hides what stands behind it; a choice is a thing in sight`,
    );
  if (isEmpty(scene.groups[i]!))
    problems.push(`${at}${at ? "." : ""}groups[${i}].items: an empty holder leaves no choice`);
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
  const things = list(
    g.things,
    "givens.things",
    problems,
    2,
    g.rules === undefined ? freeOrderMost : orderMost,
  );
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
    sizes = list(g.counts, "givens.counts", problems, 2, pickedMost).map((c, i) =>
      int(c, `givens.counts[${i}]`, problems, 1, pairMost),
    );
  } else {
    if (g.counts !== undefined) problems.push("givens.counts: the scene draws the groups");
    if (scene.groups.length < 2 || scene.groups.length > drawnMost)
      problems.push("groups: how-many-picks reads two, three or four groups");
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
  const most = scene ? picksMost : waysMost;
  if (problems.length === before && ways > most)
    problems.push(`question.ask: ${ways} ways; how-many-picks counts at most ${most}`);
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
 * most of the numbers in it, or with bare none.
 */
function checkRange(
  g: Obj,
  beside: readonly string[],
  most: number,
  problems: Problems,
  bare = false,
): void {
  for (const m of beside)
    if (g[m] !== undefined)
      problems.push(`givens.${m}: from and to tell the numbers tried; leave it out`);
  const before = problems.length;
  const from = int(g.from, "givens.from", problems, 1, widest);
  const to = int(g.to, "givens.to", problems, 1, widest);
  if (problems.length === before && to <= from)
    problems.push(`givens.to: must be above givens.from, ${from}`);
  if (problems.length === before && !(bare && g.keep === undefined))
    checkClues(g.keep, numbersFrom(from, to), "givens.keep", problems, most);
}

/** checkMatch reads how the clues of a range go together; of one clue alone it can tell only that no number keeps it. */
function checkMatch(g: Obj, problems: Problems): void {
  if (g.match === undefined) return;
  oneOf(g.match, matchings, "givens.match", problems);
  if (Array.isArray(g.keep) && g.keep.length < 2 && g.match !== "none")
    problems.push(
      'givens.match: tells how two or three clues go together, and there is one; with one, only "none", the numbers that do not keep it',
    );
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
    checkClues(g.keep, numbersWith(places), "givens.keep", problems, rangeCluesMost);
}

const endsOf = (numbers: readonly number[]) =>
  [Math.min(...numbers), Math.max(...numbers)] as const;

/** checkSums reads the options of which-keeps written as sums, and clues of what they come to. */
function checkSums(g: Obj, options: Offered["options"], problems: Problems): void {
  const before = problems.length;
  const sums = options.map((o, i) => {
    const sum = "text" in o ? sumOf(o.text) : undefined;
    if (sum === undefined)
      problems.push(
        `options[${i}]: options[0] is a text, so each is a sum or a difference of two or three numbers up to ${widest}, never below 0 on the way, as "7200 + 45" or "12 600 − 33"`,
      );
    else if (sum < 1 || sum > widest)
      problems.push(`options[${i}]: comes to ${sum}, and must come to 1 to ${widest}`);
    return sum ?? 0;
  });
  if (problems.length > before) return;
  list(g.keep, "givens.keep", problems, 1, rangeCluesMost).forEach((c, i) => {
    if (isObj(c) && "place" in c)
      problems.push(
        `givens.keep[${i}]: a clue of a digit's place is asked of options that are numbers, not sums`,
      );
    else checkClue(c, undefined, `givens.keep[${i}]`, problems);
  });
  if (problems.length === before)
    checkTogether(g.keep as NumberClue[], { ends: endsOf(sums) }, "givens.keep", problems);
}

/** checkWhich reads which-keeps: the numbers of the options, and clues each of them can be asked. */
function checkWhich(g: Obj, offered: Offered | undefined, problems: Problems): void {
  const before = problems.length;
  const options = offered?.options ?? [];
  if (options.length >= 2 && "text" in options[0]!) {
    checkSums(g, options, problems);
    return;
  }
  if (options.length < 2)
    problems.push("options: which-keeps reads the task's options, two numbers or more");
  const numbers = options.map((o, i) =>
    int("number" in o ? o.number : undefined, `options[${i}]`, problems, 1, widest),
  );
  const shortest = Math.min(placesMost, ...numbers.map((n) => String(n).length));
  if (problems.length > before) return;
  list(g.keep, "givens.keep", problems, 1, rangeCluesMost).forEach((c, i) => {
    checkClue(c, shortest, `givens.keep[${i}]`, problems);
  });
  if (problems.length === before)
    checkTogether(g.keep as NumberClue[], { ends: endsOf(numbers) }, "givens.keep", problems);
}

/** checkPattern reads which-digit: a number with a digit to find, and clues it can be asked. */
function checkPattern(g: Obj, problems: Problems): void {
  const before = problems.length;
  const { number } = g;
  if (
    typeof number !== "string" ||
    !/^[1-9?][\d?]*$/.test(number) ||
    !number.includes("?") ||
    number.length < 2 ||
    number.length > patternMost
  ) {
    problems.push(
      `givens.number: must be 2 to ${patternMost} digits, "?" for the one to find, as "7?32", no 0 first`,
    );
    return;
  }
  list(g.keep, "givens.keep", problems, 1, rangeCluesMost).forEach((c, i) => {
    checkClue(c, Math.min(placesMost, number.length), `givens.keep[${i}]`, problems);
  });
  const ends = [10 ** (number.length - 1), 10 ** number.length - 1] as const;
  if (problems.length === before)
    checkTogether(g.keep as NumberClue[], { ends }, "givens.keep", problems);
}

/** patternDigits are the digits that make the number with a digit to find keep every clue. */
function patternDigits(number: string, clues: readonly NumberClue[]): number[] {
  return [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].filter(
    (d) =>
      !(d === 0 && number.startsWith("?")) &&
      clues.every((c) => keeps(c, Number(number.replaceAll("?", String(d))))),
  );
}

function checkChosen(g: Obj, problems: Problems): void {
  if (g.numbers !== undefined || g.sum !== undefined || g.product !== undefined) {
    checkSets(g, problems);
    return;
  }
  if (g.parts !== undefined) {
    checkParts(g, problems);
    return;
  }
  const before = problems.length;
  const count = int(g.count, "givens.count", problems, 2, pairMost);
  const size = int(g.size, "givens.size", problems, 1, pairMost);
  flagOf(g.ordered, "givens.ordered", problems);
  if (problems.length > before) return;
  if (size > count) problems.push(`givens.size: ${size} cannot be chosen of ${count}`);
  else if (chosen(count, size, g.ordered === true) > waysMost)
    problems.push(`givens.size: more than ${waysMost} ways; choose fewer, or of fewer`);
}

/** checkNumbers reads the numbers that how-many-numbers counts, for it and for what is asked of their list. */
function checkNumbers(
  ask: "how-many-numbers" | EnumerateListedQuestion["ask"],
  g: Obj,
  scene: GroupsScene | undefined,
  problems: Problems,
): void {
  if (g.match !== undefined && !inRange(g))
    problems.push("givens.match: goes with a range of numbers, givens.from and givens.to");
  if (inRange(g)) {
    if (scene) problems.push(`scene: ${ask} with from and to reads no scene`);
    const bare = ask === "sum-of-numbers";
    checkRange(g, ["digits", "places", "repeat"], rangeCluesMost, problems, bare);
    checkMatch(g, problems);
    if (bare && g.match !== undefined && g.keep === undefined)
      problems.push(
        "givens.match: tells how the clues of givens.keep go together, and there are none",
      );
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
    list(g.keep, "givens.keep", problems, 1, rangeCluesMost).forEach((c, i) => {
      checkClue(c, size, `givens.keep[${i}]`, problems);
      if (g.repeat !== true && isObj(c) && "neighbours" in c)
        problems.push(
          `givens.keep[${i}]: cards each used once never put two alike side by side, so it tells nothing`,
        );
    });
  const { from, to } = numbersWith(size);
  const asked = { places: size, ends: [from, to], tried: true } as const;
  if (g.keep !== undefined && problems.length === before)
    checkTogether(g.keep as NumberClue[], asked, "givens.keep", problems);
  const enough = (cards: number) => {
    const places = (g.places ?? 2) as number;
    if (problems.length === before && g.keep !== undefined)
      judged(ofCards(digits, g), g.keep as NumberClue[], "givens.keep", problems);
    if (cards >= 2 && places > cards && places <= placesMost && g.repeat !== true)
      problems.push(
        `givens.places: ${counting[cards]} cards make no number of ${counting[places]} digits; givens.repeat lets a digit stand again`,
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
    problems.push(`groups: ${ask} reads one group of digit cards`);
    return;
  }
  const items = scene.groups[0]!.items;
  if (items.length < 2 || items.length > cardsMost)
    problems.push(`groups[0].items: ${ask} reads two to ten cards`);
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

/** checkClued reads the numbers tried and the clues of largest-number, smallest-number, only-number and any-number. */
function checkClued(g: Obj, problems: Problems): void {
  if (inRange(g)) {
    checkRange(g, ["digits", "places", "repeat"], 5, problems);
    return;
  }
  const before = problems.length;
  if (g.digits !== undefined) {
    int(g.places, "givens.places", problems, 2, placesMost);
    checkNumbers("how-many-numbers", { ...g, keep: undefined }, undefined, problems);
    if (problems.length > before) return;
    const cards = ofCards(g.digits as number[], g);
    const one = `${cards.one} of these cards`;
    checkClues(g.keep, { ...cards, one }, "givens.keep", problems, rangeCluesMost);
    return;
  }
  if (g.repeat !== undefined)
    problems.push("givens.repeat: goes with givens.digits, the digits of cards; leave it out");
  const digits = int(g.places, "givens.places", problems, 1, placesMost);
  if (problems.length === before) checkClues(g.keep, numbersWith(digits), "givens.keep", problems);
}

function checkWritten(g: Obj, problems: Problems): void {
  const before = problems.length;
  const from = int(g.from, "givens.from", problems, 1, widest);
  const to = int(g.to, "givens.to", problems, 1, widest);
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

/**
 * writtenUpTo counts a digit in the whole numbers from 1 to n, place by place: the numbers with the
 * digit at a place are those of every full round of the digits before it, and what the last, broken
 * round holds. A 0 at the front is not written, so its rounds begin one later.
 */
function writtenUpTo(n: number, digit: number): number {
  let found = 0;
  for (let unit = 1; unit <= n; unit *= 10) {
    const rounds = Math.floor(n / (10 * unit)) - (digit === 0 ? 1 : 0);
    const last = (n % (10 * unit)) - digit * unit + 1;
    if (rounds >= 0) found += rounds * unit + Math.min(unit, Math.max(0, last));
  }
  return found;
}

/** ofCards are the numbers of the places asked that the digits of cards make. */
function ofCards(of: readonly number[], { places, repeat }: Obj | EnumerateGivens): Tried {
  return { ...numbersWith((places ?? 2) as number), cards: { of, repeat: repeat === true } };
}

/** timesWritten counts a digit, or every digit, in the whole numbers from one to another. */
function timesWritten(from: number, to: number, digit: number | undefined): number {
  const digits = digit === undefined ? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] : [digit];
  return digits.reduce((sum, d) => sum + writtenUpTo(to, d) - writtenUpTo(from - 1, d), 0);
}

/** digitsOf are the digits of the cards, drawn or told. */
function digitsOf(scene: GroupsScene | undefined, g: EnumerateGivens): number[] {
  if (!scene) return g.digits!;
  return scene.groups[0]!.items.map((item) => Number((item.thing as { card: string }).card));
}

/** triedOf are the numbers a question reads: those of its range, or all of so many digits. */
function triedOf(g: EnumerateGivens): Tried {
  return inRange(g)
    ? numbersFrom(g.from as number, g.to as number)
    : numbersWith(g.places as number);
}

/** countedOf are the numbers that how-many-numbers counts, of cards drawn or told or of no cards. */
function countedOf(scene: GroupsScene | undefined, g: EnumerateGivens): Counted {
  const tried = scene || g.digits ? ofCards(digitsOf(scene, g), g) : triedOf(g);
  return { tried, clues: g.keep ?? [], match: g.match ?? "all" };
}

/** pairsOf counts the pairs a group makes, each once, or once from each side. */
const pairsOf = (n: number, eachWay: boolean | undefined) =>
  eachWay ? n * (n - 1) : (n * (n - 1)) / 2;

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
  if (scene && !wants?.split(" or ").includes(scene.kind))
    problems.push(
      `scene.kind: ${ask} reads ${wants ? `a scene of ${wants}` : "no scene; the statement tells it all"}`,
    );
  if (problems.length > 0) return problems;
  if (isTold(read)) checkTold(read, g, scene as AskedScene | undefined, problems);
  if (inFile(read)) {
    files[read.ask].check(read.q, g, scene as AskedScene | undefined, problems, offered);
    return problems;
  }
  flagOf(read.q.share, "question.share", problems);
  if (read.q.share === true) checkShare(ask as ShareAsk, g, offered, problems);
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
      if (g.terms !== undefined) {
        checkTerms(g, problems);
        break;
      }
      if (g.does !== undefined)
        problems.push("givens.does: tells how givens.terms go together, and there are none");
      int(g.factor, "givens.factor", problems, 2, factorMost);
      int(g.count, "givens.count", problems, 2, factorsMost);
      break;
    case "which-is-missing":
      if (!scene) sceneless(ask, "the ways shown, a scene of groups", problems);
      else checkMissing(g, scene as GroupsScene, offered, problems);
      break;
    case "which-digit":
      checkPattern(g, problems);
      break;
    case "how-many-chosen":
      checkChosen(g, problems);
      break;
    case "how-many-orders":
      checkRules(g, problems);
      break;
    case "how-many-picks":
      checkPicks(g, scene as GroupsScene | undefined, problems);
      break;
    case "how-many-numbers":
      checkNumbers(ask, g, scene as GroupsScene | undefined, problems);
      break;
    case "number-at":
    case "sum-of-numbers": {
      const cards = scene as GroupsScene | undefined;
      checkNumbers(ask, g, cards, problems);
      if (problems.length === 0)
        checkListed(ask, read.q, g, () => countedOf(cards, g as EnumerateGivens), problems);
      break;
    }
    case "same-rest":
      checkSameRest(read.q, g, problems);
      break;
    case "divisor-count":
      checkDivisorCount(read.q, g, problems);
      break;
    case "largest-number":
    case "smallest-number":
    case "only-number":
    case "any-number":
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

/** solveShare answers the part that the ways a question counts are of all the ways. */
function solveShare(
  scene: Scene | undefined,
  question: Extract<EnumerateQuestion, { share?: boolean }>,
  g: EnumerateGivens,
): Proof {
  const proof = solve(scene, { ask: question.ask }, g);
  if (!proof.proved || !("number" in proof.answer)) return proof;
  const tried = () => countedOf(scene as GroupsScene | undefined, g).tried;
  return solved(
    { text: shareText(proof.answer.number, allWays(question.ask, g, tried)) },
    proof.reads,
  );
}

function solve(
  scene: Scene | undefined,
  question: EnumerateQuestion,
  givens: EnumerateGivens,
  offered?: Offered,
): Proof {
  const g = givens ?? {};
  if (isTold(question))
    return solveTold(question, g as ToldGivens, scene as AskedScene | undefined);
  if (inFile(question))
    return files[question.ask].solve(
      question as never,
      g as never,
      scene as AskedScene | undefined,
    );
  if (isListed(question)) {
    const cards = scene as GroupsScene | undefined;
    return solveListed(question, g.at, countedOf(cards, g), cards ? itemReads(cards) : []);
  }
  if (isShare(question)) return solveShare(scene, question, g);
  switch (question.ask) {
    case "same-rest":
      return solveSameRest(question, g as SameRestGivens);
    case "divisor-count":
      return solveDivisorCount(question, g as DivisorCountGivens);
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
        (o): o is { number: number } | { text: string } => {
          const n = "number" in o ? o.number : "text" in o ? sumOf(o.text) : undefined;
          return n !== undefined && g.keep!.every((clue) => keeps(clue, n));
        },
      );
      if (hits.length === 1) return solved(hits[0]!, []);
      const why = hits.length === 0 ? "no option keeps" : `${hits.length} options keep`;
      return unsolved(`${why} every clue`, [], hits);
    }
    case "which-digit": {
      const digits = patternDigits(g.number!, g.keep!);
      if (digits.length === 1) return solved({ number: digits[0]! }, []);
      if (digits.length === 0) return unsolved("no digit makes the number keep every clue", []);
      return several(digits, `${digits.length} digits fit`, []);
    }
    case "how-many-chosen": {
      if (g.numbers) return solved({ number: setsKept(g as Parameters<typeof setsKept>[0]) }, []);
      const number = g.parts ? chosenOfAll(g.parts) : chosen(g.count!, g.size!, !!g.ordered);
      return solved({ number }, []);
    }
    case "last-digit":
      return solved(
        { number: g.terms ? lastOfTerms(g as ToldGivens) : lastDigit(g.factor!, g.count!) },
        [],
      );
    case "which-is-missing": {
      if (!scene) return noScene;
      const groups = scene as GroupsScene;
      const shown = groups.groups.map((gr) => gr.items.map((item) => item.thing));
      const missing = waysOf(g.kinds as Thing[][]).filter((w) => !shown.some((s) => sameSet(s, w)));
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
      return solved(
        { number: allowed(things, (g.never ?? []) as [Thing, Thing][]) },
        itemReads(scene as GroupsScene),
      );
    }
    case "how-many-numbers": {
      const cards = scene as GroupsScene | undefined;
      return solved({ number: countOf(countedOf(cards, g)) }, cards ? itemReads(cards) : []);
    }
    case "largest-number":
    case "smallest-number":
    case "only-number":
    case "any-number": {
      const { tried } = countedOf(undefined, g);
      const { count, low, high } = keptOf(tried, g.keep!);
      if (question.ask === "any-number") return solved({ truth: count > 0 }, []);
      if (count === 0) return unsolved(`no ${tried.one} keeps every clue`, []);
      if (question.ask === "largest-number") return solved({ number: high }, []);
      if (question.ask === "smallest-number" || count === 1) return solved({ number: low[0]! }, []);
      return several(low, `${count} numbers keep every clue`, [], count);
    }
    case "times-written":
      return solved({ number: timesWritten(g.from as number, g.to as number, g.digit) }, []);
    case "ways-to-pay":
      return solved({ number: waysToPay(g.coins!, g.amount!) }, []);
    case "how-many-orders": {
      const things = g.things as string[];
      if (!g.rules) return solved({ number: chosen(things.length, things.length, true) }, []);
      let ways = 0;
      for (const order of permutations(things))
        if (g.rules.every((r) => keepsRule(order, r))) ways++;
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
 * The facts of a scene of groups are its items and its empty holders; of a map, its places' names
 * and looks, its roads and its highlighted way; of a line, all it shows; of a grid, its cells.
 */
function facts(scene: Scene): string[] {
  if (scene.kind === "groups") return groupsFacts(scene);
  if (scene.kind === "line") return lineFacts(scene);
  if (scene.kind === "grid") return cellFacts(scene);
  return [
    ...placeReads(scene),
    ...scene.roads.map((_, i) => `roads[${i}]`),
    ...(scene.route ? ["route"] : []),
  ];
}

/**
 * enumerateSolver lists the ways to choose, to go and to order, and the
 * numbers that keep clues or a told sum or product: the questions of
 * EnumerateQuestion. Every way is listed, at most 12 of all that take one
 * thing of each kind and every order of at most seven things; a map holds at
 * most 12 places, and every way through them is walked; clues are tried on
 * every number up to 10 000, or of the task's options, and judged by the
 * digits of numbers up to 1 000 000.
 */
export const enumerateSolver: Solver<Scene, EnumerateQuestion, EnumerateGivens> = {
  name: "enumerate",
  kinds: ["groups", "map", "line", "grid"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
