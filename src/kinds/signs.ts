import { SceneError } from "../error.ts";
import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, nameOf, narrowWide, type Tongue } from "../lang.ts";
import { type Pen, textWidth } from "../pen.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems, text } from "../read.ts";
import {
  type Adjective,
  agree,
  colorsRu,
  counted,
  listRu,
  type Noun,
  noun,
  plural,
} from "../ru.ts";
import { type ColorName, colorNames, colors, ink, isColor, outline } from "../style.ts";
import { n, poly } from "../svg.ts";
import {
  checkThing,
  drawThing,
  lettersWidth,
  type Thing,
  nounOf as thingNoun,
  wordOf,
} from "../things.ts";
import { article, capital, listOf } from "../words.ts";

/**
 * Signs: speakers and signs. Boxes, chests, doors or burrows stand in a row
 * or a grid, each with a sign on a post; or people (or animals) stand in a
 * row, a grid or a ring, each saying something in a bubble. Each says one
 * statement of a small closed language, which the kind words, so that a
 * program can tell whether it is true: where the prize is (here, in B, to
 * the left, in the one above), whether another tells the truth, what the
 * neighbours are, how many of them lie, or two such sentences joined by "and"
 * or "or". The rule says how truth goes: exactly one sign is true, exactly one
 * is false, every sign is false; knights always tell the truth and liars always
 * lie; a chest with gold has a true sign and an empty one a false sign; under
 * half-true each of 2 to 6 says two sentences of where the prize is, or of the
 * race, one true and one false. A ring has one statement that everyone says.
 * A scene may carry facts, who is who and where the prize is, and the check
 * proves the signs and the rule allow them and nothing else.
 *
 * In place of a prize a scene may have racers, 3 to 5 names of at most 8
 * letters, each one word that starts with a capital, and none of them "I":
 * each took one of as many places, no two the same one, and the picture names
 * them and gives no order. A sentence then says that a racer had a place or
 * had it not. The racers need not be among those who speak; one who is, by the
 * same label, says "I". A race goes with every rule but gold, and not with all.
 *
 * The look list is a list that speaks of itself: a sheet of paper with 3 to 12
 * sentences one under another, numbered by their labels, "1", "2" and so on in
 * order, the rule knights-liars, layout left out. A true sentence counts as a
 * knight and a false one as a liar, and the banner says that each is true or
 * false. A sentence says how many of these sentences are true or false, liars
 * or knights, or that another one, of its number, is true or false, or two
 * such joined. A list has no prize, no racers, no all, no thing and no fill,
 * and no sentence of neighbours, of a place or of itself.
 *
 * Under knights-liars a scene may tell in liars how many of its items lie, a
 * number from 1, and the banner says it: "Exactly 2 of them are liars."
 *
 * Left and right are as the picture shows them; "the one left of me" is the
 * next one in the row, "somewhere to the left" and "someone to the left of me"
 * any one before it in the row; above and below are the next one in the column;
 * neighbours share a side, or stand next to each other round the ring.
 */
export const looks = ["boxes", "chests", "doors", "burrows", "people", "list"] as const;
export type Look = (typeof looks)[number];
export const layouts = ["row", "grid", "ring"] as const;
export type Layout = (typeof layouts)[number];
export const rules = [
  "one-true",
  "one-false",
  "all-false",
  "knights-liars",
  "gold",
  "half-true",
] as const;
export type Rule = (typeof rules)[number];
const wheres = [
  "here",
  "not-here",
  "in",
  "not-in",
  "left",
  "right",
  "next",
  "above",
  "below",
] as const;
type Where = (typeof wheres)[number];
const places = ["me", "left", "right", "above", "below", "opposite"] as const;
const groups = ["liars", "knights", "mixed", "a-liar", "a-knight"] as const;
type Group = (typeof groups)[number];

/**
 * Sentence is one plain sentence: where the prize is; what another is; what the neighbours are; how
 * many lie or tell the truth, exactly so many, or with least so many or more, from 1; or that the
 * racer of had the place, counted from 1, or with not that it had another one.
 */
export type Sentence =
  | { prize: Exclude<Where, "in" | "not-in"> }
  | { prize: "in" | "not-in"; at: string }
  | { is: "liar" | "knight"; of: string }
  | { neighbours: Group }
  | { liars: number; least?: true }
  | { knights: number; least?: true }
  | { place: number; of: string; not?: true };

/**
 * Says is a statement: one sentence, or two different ones joined, neither of them joined itself:
 * "and" is true when both are, "or" when one is or both are. Each goes with every rule but half-true.
 */
export type Says = Sentence | { and: [Sentence, Sentence] } | { or: [Sentence, Sentence] };

/** An item says one statement, but two different sentences of the prize or of the race under half-true. */
export type SignsItem = {
  label: string;
  thing?: Thing;
  fill?: ColorName;
  says?: Says | [Sentence, Sentence];
};
export type SignsScene = {
  kind: "signs";
  look?: Look;
  layout?: Layout;
  columns?: number;
  items: SignsItem[];
  all?: Says;
  rule: Rule;
  prize?: Thing;
  racers?: string[];
  /** How many lie, told on the banner under the rule knights-liars. */
  liars?: number;
  facts?: { prize?: string; liars?: string[] };
};

/**
 * World is one way things may stand: where the prize is, as an index of the
 * items, and for each item whether it tells the truth — a knight, a true
 * sign, a chest with gold; under half-true, whether the first of its two
 * sentences is the true one. In a race order holds the racers by their places,
 * the first one first, each an index of racers.
 */
export type World = { prize: number | undefined; truth: boolean[]; order?: number[] };

const mostIn = { row: 6, grid: 12, ring: 12 } as const;
const mostColumns = 4;
const mostRows = 3;
const labelMost = 3;
const racerMost = 8;
/** The most who say two sentences each. */
const pairsMost = 6;
const wide = 616;
const itemTall = 60;
const peopleSize = 52;
/** The fewest and the most sentences of a list. */
const [listLeast, listMost] = [3, 12];
/** How wide an item is drawn with a little air, and a line under it with its label. */
const itemWide = 84;
const labelTall = 34;

/**
 * Setting is how wide the signs go together, how large their words and the rule's are and how far apart
 * their lines, and how many lines a sign holds. A narrow sheet takes the first of its settings that holds
 * the words, those whose words come out largest first, and the wide one when none does.
 */
type Setting = { wide: number; sign: number; gap: number; lines: number; banner: number };
const wideSetting: Setting = { wide, sign: 14, gap: 18, lines: 5, banner: 15 };
const narrowSettings: readonly Setting[] = [
  { wide: narrowWide, sign: 17, gap: 21, lines: 6, banner: 17 },
  { wide: narrowWide, sign: 16, gap: 20, lines: 6, banner: 16 },
  { wide: 440, sign: 17, gap: 21, lines: 6, banner: 17 },
  { wide: 440, sign: 16, gap: 20, lines: 6, banner: 16 },
  { wide: 480, sign: 16, gap: 20, lines: 6, banner: 17 },
  { wide: 540, sign: 16, gap: 20, lines: 6, banner: 17 },
];
/** RingLook is the sizes in the card in the middle of a ring: its words, its head, and a line of it. */
type RingLook = { size: number; head: number; line: number };
const wideRing: RingLook = { size: 15, head: 14, line: 20 };
const phoneRing: RingLook = { size: 17, head: 17, line: 22 };
/** The rule over a ring on a phone's sheet. */
const phoneBanner = 18;
/** A list is one sheet, as wide as a narrow one: its words read on either. */
const listSetting: Setting = { wide: narrowWide, sign: 18, gap: 23, lines: 0, banner: 17 };
/** How many of the settings that hold the words are tried for one that leaves no short word alone. */
const closeSettings = 4;
/**
 * The most signs that stand side by side on a narrow sheet. A longer row keeps its items in one row,
 * for left and right are read along it, and puts its signs over and under the items by turns.
 */
const narrowRow = 3;

const nouns: Record<Exclude<Look, "people">, [string, string]> = {
  boxes: ["box", "boxes"],
  chests: ["chest", "chests"],
  doors: ["door", "doors"],
  burrows: ["burrow", "burrows"],
  list: ["sentence", "sentences"],
};

const lookOf = (s: SignsScene): Look => s.look ?? "boxes";
const layoutOf = (s: SignsScene): Layout => s.layout ?? "row";
const isList = (s: SignsScene) => lookOf(s) === "list";
const isPrizeRule = (r: Rule) => r === "one-true" || r === "one-false" || r === "all-false";

/** joinedOf gives the two sentences of a statement joined by "and" or "or", or undefined. */
function joinedOf(says: Says): { by: "and" | "or"; two: [Sentence, Sentence] } | undefined {
  if ("and" in says) return { by: "and", two: says.and };
  if ("or" in says) return { by: "or", two: says.or };
  return undefined;
}

/** sentencesOf lists every plain sentence of the scene. */
function sentencesOf(s: SignsScene): Sentence[] {
  const all = s.all ? [s.all] : s.items.flatMap((_, i) => statementsOf(s, i));
  return all.flatMap((x) => joinedOf(x)?.two ?? [x as Sentence]);
}

// --- where the items stand --------------------------------------------------------------

/** columnsOf is how many items stand in a line of the picture. */
function columnsOf(s: SignsScene): number {
  const layout = layoutOf(s);
  return layout === "grid" ? (s.columns ?? 2) : layout === "row" ? s.items.length : 1;
}

/** neighboursOf lists the items next to item i: beside it in a row, sharing a side in a grid, either side round a ring. */
export function neighboursOf(s: SignsScene, i: number): number[] {
  const k = s.items.length;
  if (layoutOf(s) === "ring") return [(i + k - 1) % k, (i + 1) % k];
  const c = columnsOf(s);
  const out: number[] = [];
  if (i % c > 0) out.push(i - 1);
  if (i % c < c - 1 && i + 1 < k) out.push(i + 1);
  if (i - c >= 0) out.push(i - c);
  if (i + c < k) out.push(i + c);
  return out.sort((a, b) => a - b);
}

/** placeOf is the one item a word of place names from item i — the next left or right, above or below, opposite — or undefined. */
export function placeOf(s: SignsScene, i: number, place: string): number | undefined {
  const k = s.items.length;
  if (place === "me") return i;
  if (layoutOf(s) === "ring")
    return place === "opposite" && k % 2 === 0 ? (i + k / 2) % k : undefined;
  const c = columnsOf(s);
  if (place === "left") return i % c > 0 ? i - 1 : undefined;
  if (place === "right") return i % c < c - 1 && i + 1 < k ? i + 1 : undefined;
  if (place === "above") return i - c >= 0 ? i - c : undefined;
  if (place === "below") return i + c < k ? i + c : undefined;
  return undefined;
}

/** prizeIn tells whether a statement of where the prize is holds, said by item i, with the prize at item at. */
function prizeIn(
  s: SignsScene,
  i: number,
  says: { prize: Where; at?: string },
  at: number,
): boolean {
  const c = columnsOf(s);
  switch (says.prize) {
    case "here":
      return at === i;
    case "not-here":
      return at !== i;
    case "in":
      return s.items[at]!.label === says.at;
    case "not-in":
      return s.items[at]!.label !== says.at;
    case "left":
      return Math.floor(at / c) === Math.floor(i / c) && at < i;
    case "right":
      return Math.floor(at / c) === Math.floor(i / c) && at > i;
    case "next":
      return neighboursOf(s, i).includes(at);
    case "above":
      return at === placeOf(s, i, "above");
    default:
      return at === placeOf(s, i, "below");
  }
}

/** holds tells whether item i's statement is true in a world. */
export function holds(s: SignsScene, i: number, says: Says, w: World): boolean {
  if ("and" in says) return says.and.every((x) => holds(s, i, x, w));
  if ("or" in says) return says.or.some((x) => holds(s, i, x, w));
  if ("place" in says)
    return (s.racers![w.order![says.place - 1]!] === says.of) === (says.not !== true);
  if ("prize" in says) return w.prize !== undefined && prizeIn(s, i, says, w.prize);
  if ("is" in says) {
    const of = places.includes(says.of as (typeof places)[number])
      ? placeOf(s, i, says.of)
      : s.items.findIndex((it) => it.label === says.of);
    return of !== undefined && of >= 0 && w.truth[of] === (says.is === "knight");
  }
  if ("neighbours" in says) {
    const near = neighboursOf(s, i).map((j) => w.truth[j]!);
    const liars = near.filter((t) => !t).length;
    switch (says.neighbours) {
      case "liars":
        return liars === near.length;
      case "knights":
        return liars === 0;
      case "mixed":
        return liars === 1 && near.length === 2;
      case "a-liar":
        return liars > 0;
      default:
        return liars < near.length;
    }
  }
  const knights = w.truth.filter((v) => v).length;
  const [count, told] =
    "liars" in says ? [w.truth.length - knights, says.liars] : [knights, says.knights];
  return says.least ? count >= told : count === told;
}

/** statementsOf is what item i says: its own statement or the one everyone says, or its two sentences. */
export function statementsOf(s: SignsScene, i: number): Says[] {
  const says = s.all ?? s.items[i]!.says!;
  return Array.isArray(says) ? says : [says];
}

/** fits tells whether a world agrees with every statement and the rule. */
export function fits(s: SignsScene, w: World): boolean {
  const k = s.items.length;
  for (let i = 0; i < k; i++) {
    const [first, second] = statementsOf(s, i);
    if (holds(s, i, first!, w) !== w.truth[i]) return false;
    if (second && holds(s, i, second, w) === w.truth[i]) return false;
  }
  const knights = w.truth.filter((v) => v).length;
  if (s.liars !== undefined && k - knights !== s.liars) return false;
  if (s.rule === "one-true") return knights === 1;
  if (s.rule === "one-false") return knights === k - 1;
  if (s.rule === "all-false") return knights === 0;
  return true;
}

/** ordersOf lists every order of so many racers, each a list of their indices, the first place first. */
function ordersOf(count: number): number[][] {
  let out: number[][] = [[]];
  for (let n = 0; n < count; n++)
    out = out.flatMap((o) =>
      Array.from({ length: count }, (_, r) => r)
        .filter((r) => !o.includes(r))
        .map((r) => [...o, r]),
    );
  return out;
}

/** masksOf lists the ways of telling truth and lies the rule allows, bit i set where item i tells the truth. */
function masksOf(s: SignsScene): number[] {
  const k = s.items.length;
  const every = (1 << k) - 1;
  if (s.rule === "one-true") return s.items.map((_, i) => 1 << i);
  if (s.rule === "one-false") return s.items.map((_, i) => every ^ (1 << (k - 1 - i)));
  if (s.rule === "all-false") return [0];
  return Array.from({ length: every + 1 }, (_, mask) => mask);
}

/**
 * worlds lists every world that fits the statements and the rule: each place
 * of the prize, or each order of the racers, with each way of telling truth
 * and lies — at most 12 items and 120 orders, so at most 120 × 4096 to try.
 */
export function worlds(s: SignsScene): World[] {
  const prizes = s.prize === undefined ? [undefined] : s.items.map((_, i) => i);
  const hidden = s.racers
    ? ordersOf(s.racers.length).map((order) => ({ prize: undefined, order }))
    : prizes.map((prize) => ({ prize }));
  const masks = masksOf(s);
  const out: World[] = [];
  for (const h of hidden)
    for (const mask of masks) {
      const w = { ...h, truth: s.items.map((_, i) => (mask & (1 << i)) !== 0) };
      if (fits(s, w)) out.push(w);
    }
  return out;
}

// --- words of a statement ---------------------------------------------------------------

function prizeWord(s: SignsScene): string {
  return s.prize === undefined ? "prize" : wordOf(s.prize);
}

/** nounOf is the word of one item, "box", or of several, "boxes"; people have none. */
function nounOf(s: SignsScene, many = false): string {
  const look = lookOf(s);
  return look === "people" ? (many ? "people" : "one") : nouns[look][many ? 1 : 0];
}

/** itemName names an item for the words: "box A", or a person's label. */
function itemName(s: SignsScene, label: string): string {
  return lookOf(s) === "people" ? label : `${nounOf(s)} ${label}`;
}

function countWords(s: SignsScene, k: number, liars: boolean, least = false): string {
  const some = least ? "At least" : "Exactly";
  const people = lookOf(s) === "people";
  const one = k === 1;
  if (people) {
    if (k === 0) return liars ? "None of us is a liar." : "None of us is a knight.";
    return `${some} ${k} of us ${one ? "is" : "are"} ${liars ? (one ? "a liar" : "liars") : one ? "a knight" : "knights"}.`;
  }
  if (s.rule === "gold") {
    const nn = nounOf(s, !one);
    if (k === 0) return liars ? `No ${nounOf(s)} is empty.` : `No ${nounOf(s)} holds gold.`;
    return `${some} ${k} ${nn} ${liars ? (one ? "is empty" : "are empty") : one ? "holds gold" : "hold gold"}.`;
  }
  const these = isList(s) ? "of these sentences" : "of these signs";
  if (k === 0) return `None ${these} is ${liars ? "false" : "true"}.`;
  return `${some} ${k} ${these} ${one ? "is" : "are"} ${liars ? "false" : "true"}.`;
}

/** prizeWords words a statement of where the prize is, as its item says it. */
function prizeWords(s: SignsScene, says: { prize: Where; at?: string }): string {
  const p = `the ${prizeWord(s)}`;
  const P = capital(p);
  if (lookOf(s) === "people") {
    switch (says.prize) {
      case "here":
        return `I have ${p}.`;
      case "not-here":
        return `I do not have ${p}.`;
      case "in":
        return `${says.at} has ${p}.`;
      case "not-in":
        return `${says.at} does not have ${p}.`;
      case "left":
        return `Someone to the left of me has ${p}.`;
      case "right":
        return `Someone to the right of me has ${p}.`;
      case "next":
        return `A neighbour of mine has ${p}.`;
      case "above":
        return `The one above me has ${p}.`;
      default:
        return `The one below me has ${p}.`;
    }
  }
  const noun = nounOf(s);
  const inside = lookOf(s) === "doors" ? "behind" : "in";
  switch (says.prize) {
    case "here":
      return `${P} is here.`;
    case "not-here":
      return `${P} is not here.`;
    case "in":
      return `${P} is ${inside} ${noun} ${says.at}.`;
    case "not-in":
      return `${P} is not ${inside} ${noun} ${says.at}.`;
    case "left":
      return `${P} is somewhere to the left.`;
    case "right":
      return `${P} is somewhere to the right.`;
    case "next":
      return `${P} is ${inside} a ${noun} next to this one.`;
    case "above":
      return `${P} is ${inside} the ${noun} above.`;
    default:
      return `${P} is ${inside} the ${noun} below.`;
  }
}

/** isWords words a statement that another tells the truth or lies. */
function isWords(s: SignsScene, says: { is: "liar" | "knight"; of: string }): string {
  const knight = says.is === "knight";
  const at = {
    left: "left of me",
    right: "right of me",
    above: "above me",
    below: "below me",
    opposite: "opposite me",
  } as Record<string, string>;
  if (lookOf(s) === "people") {
    const what = isPrizeRule(s.rule)
      ? knight
        ? "tells the truth"
        : "is lying"
      : knight
        ? "is a knight"
        : "is a liar";
    if (says.of === "me")
      return isPrizeRule(s.rule)
        ? `I am ${knight ? "telling the truth" : "lying"}.`
        : `I am ${knight ? "a knight" : "a liar"}.`;
    return at[says.of] ? `The one ${at[says.of]} ${what}.` : `${says.of} ${what}.`;
  }
  const noun = nounOf(s);
  const where = {
    left: "to the left",
    right: "to the right",
    above: "above",
    below: "below",
  } as Record<string, string>;
  if (s.rule === "gold") {
    const what = knight ? "holds gold" : "is empty";
    if (says.of === "me") return `This ${noun} ${what}.`;
    return where[says.of]
      ? `The ${noun} ${where[says.of]} ${what}.`
      : `${capital(noun)} ${says.of} ${what}.`;
  }
  const what = knight ? "true" : "false";
  if (isList(s)) return `${capital(noun)} ${says.of} is ${what}.`;
  if (says.of === "me") return `This sign is ${what}.`;
  return where[says.of]
    ? `The sign ${where[says.of]} is ${what}.`
    : `The sign on ${noun} ${says.of} is ${what}.`;
}

function neighbourWords(s: SignsScene, g: Group): string {
  const ring = layoutOf(s) === "ring";
  if (lookOf(s) === "people") {
    const all = ring ? "Both my neighbours are" : "All my neighbours are";
    switch (g) {
      case "liars":
        return `${all} liars.`;
      case "knights":
        return `${all} knights.`;
      case "mixed":
        return "My neighbours are a knight and a liar.";
      case "a-liar":
        return "At least one of my neighbours is a liar.";
      default:
        return "At least one of my neighbours is a knight.";
    }
  }
  const noun = nounOf(s);
  const gold = s.rule === "gold";
  const bad = gold ? "empty" : "false";
  const good = gold ? "holds gold" : "true";
  const subject = gold ? `${noun} next to this one` : "sign next to this one";
  switch (g) {
    case "liars":
      return `Every ${subject} is ${bad}.`;
    case "knights":
      return gold ? `Every ${subject} ${good}.` : `Every ${subject} is ${good}.`;
    case "a-liar":
      return `At least one ${subject} is ${bad}.`;
    default:
      return gold ? `At least one ${subject} ${good}.` : `At least one ${subject} is ${good}.`;
  }
}

const ordinals = ["first", "second", "third", "fourth", "fifth"] as const;

/** isSpeaker tells whether a racer is the one who speaks, who says "I". */
const isSpeaker = (s: SignsScene, of: string, i: number | undefined) =>
  i !== undefined && lookOf(s) === "people" && s.items[i]!.label === of;

function placeWords(
  s: SignsScene,
  says: { place: number; of: string; not?: true },
  i: number | undefined,
): string {
  const who = isSpeaker(s, says.of, i) ? "I" : says.of;
  return `${who} was ${says.not ? "not " : ""}${ordinals[says.place - 1]}.`;
}

/** isLabel tells whether a statement of what another is names it by its label, not by a place. */
const isLabel = (of: string) => !(places as readonly string[]).includes(of);

/** isNot tells whether a sentence of the prize says where it is not. */
const isNot = (x: { prize: Where }) => x.prize === "not-here" || x.prize === "not-in";

/** onePrize joins two sentences of the prize, "in box 2 or in box 3"; people have one short form for each. */
function onePrize(
  s: SignsScene,
  a: { prize: Where; at?: string },
  b: { prize: Where; at?: string },
  by: "and" | "or",
): string | undefined {
  const p = `the ${prizeWord(s)}`;
  if (lookOf(s) === "people") {
    if (by === "or" && a.prize === "in" && b.prize === "in") return `${a.at} or ${b.at} has ${p}.`;
    if (by === "and" && a.prize === "not-in" && b.prize === "not-in")
      return `Neither ${a.at} nor ${b.at} has ${p}.`;
    return undefined;
  }
  // "not here or in box 3" could be read as neither, so such a pair keeps two whole sentences.
  if (isNot(a) && !isNot(b)) return undefined;
  const head = `${capital(p)} is `;
  const where = (x: { prize: Where; at?: string }) => prizeWords(s, x).slice(head.length, -1);
  return `${head}${where(a)} ${by} ${where(b)}.`;
}

/** oneIs joins two sentences that two others, by their labels, are both the same: "Ola and Pia are liars." */
function oneIs(s: SignsScene, knight: boolean, a: string, b: string, by: "and" | "or"): string {
  const both = by === "and";
  if (lookOf(s) === "people") {
    const who = `${a} ${by} ${b}`;
    if (isPrizeRule(s.rule)) {
      if (knight) return `${who} ${both ? "tell" : "tells"} the truth.`;
      return `${who} ${both ? "are" : "is"} lying.`;
    }
    const what = knight ? "knight" : "liar";
    return `${who} ${both ? `are ${what}s` : `is a ${what}`}.`;
  }
  const noun = nounOf(s);
  if (s.rule === "gold") {
    if (both)
      return `${capital(nounOf(s, true))} ${a} and ${b} ${knight ? "hold gold" : "are empty"}.`;
    return `${capital(noun)} ${a} or ${noun} ${b} ${knight ? "holds gold" : "is empty"}.`;
  }
  const what = knight ? "true" : "false";
  if (isList(s))
    return both
      ? `${capital(nounOf(s, true))} ${a} and ${b} are ${what}.`
      : `${capital(noun)} ${a} or ${noun} ${b} is ${what}.`;
  return `The ${both ? "signs" : "sign"} on ${noun} ${a} ${by} ${noun} ${b} ${both ? "are" : "is"} ${what}.`;
}

/** onePlace joins two sentences of a race that share the racer or the place: "Zip was first or second." */
function onePlace(
  s: SignsScene,
  a: { place: number; of: string; not?: true },
  b: { place: number; of: string; not?: true },
  by: "and" | "or",
  i: number | undefined,
): string | undefined {
  if (a.not !== b.not) return undefined;
  if (a.of === b.of) {
    const not = a.not ? "not " : "";
    return `${placeWords(s, a, i).slice(0, -1)} ${by} ${not}${ordinals[b.place - 1]}.`;
  }
  if (a.place !== b.place || isSpeaker(s, a.of, i) || isSpeaker(s, b.of, i)) return undefined;
  const at = `was ${ordinals[a.place - 1]}`;
  if (by === "or" && !a.not) return `${a.of} or ${b.of} ${at}.`;
  if (by === "and" && a.not) return `Neither ${a.of} nor ${b.of} ${at}.`;
  return undefined;
}

/** opensWithName tells whether the words of a sentence open with a name, whose capital they keep. */
function opensWithName(s: SignsScene, x: Sentence): boolean {
  if ("place" in x) return true;
  if (lookOf(s) !== "people") return false;
  if ("prize" in x) return x.prize === "in" || x.prize === "not-in";
  return "is" in x && isLabel(x.of);
}

/** joinedWords words two sentences joined: in one short sentence where their parts are alike, else one after the other. */
function joinedWords(
  s: SignsScene,
  [a, b]: [Sentence, Sentence],
  by: "and" | "or",
  i: number | undefined,
): string {
  let short: string | undefined;
  if ("prize" in a && "prize" in b) short = onePrize(s, a, b, by);
  else if ("is" in a && "is" in b && a.is === b.is) {
    const knight = a.is === "knight";
    if (isLabel(a.of) && isLabel(b.of)) short = oneIs(s, knight, a.of, b.of, by);
  } else if ("place" in a && "place" in b) short = onePlace(s, a, b, by, i);
  if (short) return short;
  const second = wordsOf(s, b, i);
  const keeps = opensWithName(s, b) || second.startsWith("I ");
  return `${wordsOf(s, a, i).slice(0, -1)}, ${by} ${keeps ? second : lowered(second)}`;
}

const lowered = (words: string) => `${words[0]!.toLowerCase()}${words.slice(1)}`;

/** wordsOf words a statement the way item i says it, as the picture writes it. */
export function wordsOf(s: SignsScene, says: Says, i?: number): string {
  if ("prize" in says) return prizeWords(s, says);
  if ("is" in says) return isWords(s, says);
  if ("neighbours" in says) return neighbourWords(s, says.neighbours);
  if ("place" in says) return placeWords(s, says, i);
  const joined = joinedOf(says);
  if (joined) return joinedWords(s, joined.two, joined.by, i);
  const count = says as { liars: number; least?: true } | { knights: number; least?: true };
  if ("liars" in count) return countWords(s, count.liars, true, count.least);
  return countWords(s, count.knights, false, count.least);
}

/** raceRule words who tells the truth where racers are named too, so that no "them" means the racers. */
function raceRule(rule: Rule): string {
  switch (rule) {
    case "one-true":
      return "Exactly one speaker tells the truth.";
    case "one-false":
      return "Exactly one speaker is lying.";
    case "all-false":
      return "Every speaker is lying.";
    case "half-true":
      return "Each speaker says two things: one is true, one is false.";
    default:
      return "Each speaker is a knight, who always tells the truth, or a liar, who always lies.";
  }
}

/** liarsWords words how many lie, where the scene tells it. */
function liarsWords(s: SignsScene): string {
  if (s.liars === undefined) return "";
  const k = s.liars === 1 ? "one" : s.liars;
  if (isList(s)) return ` Exactly ${k} of them ${s.liars === 1 ? "is" : "are"} false.`;
  const who = s.racers ? "the speakers" : "them";
  return ` Exactly ${k} of ${who} ${s.liars === 1 ? "is a liar" : "are liars"}.`;
}

/** ruleWords words the rule, and where the prize is hidden or who races. */
function ruleWords(s: SignsScene): string {
  const people = lookOf(s) === "people";
  if (isList(s)) return `Each sentence is true or false.${liarsWords(s)}`;
  if (s.racers) {
    const race = `${listOf(s.racers)} took places 1 to ${s.racers.length} in some order.`;
    const { racers: _, ...rest } = s;
    return `${race} ${people ? `${raceRule(s.rule)}${liarsWords(s)}` : ruleWords(rest)}`;
  }
  const hide =
    s.prize === undefined
      ? ""
      : people
        ? `One of them has the ${prizeWord(s)}. `
        : `One ${nounOf(s)} hides the ${prizeWord(s)}. `;
  const said = people ? "of them tells the truth" : "sign is true";
  const lied = people ? "of them is lying" : "sign is false";
  switch (s.rule) {
    case "one-true":
      return `${hide}Exactly one ${said}.`;
    case "one-false":
      return `${hide}Exactly one ${lied}.`;
    case "all-false":
      return `${hide}${people ? "Every one of them is lying." : "Every sign is false."}`;
    case "knights-liars":
      return `${hide}Each is a knight, who always tells the truth, or a liar, who always lies.${liarsWords(s)}`;
    case "half-true":
      return `${hide}Each ${people ? "one" : "sign"} says two things: one is true, one is false.`;
    default:
      return `A ${nounOf(s)} with gold has a true sign; an empty one has a false sign.`;
  }
}

// --- reading ----------------------------------------------------------------------------

type Ctx = { s: SignsScene; labels: string[]; i: number | undefined };

/** checkTwo reads two different sentences, each by read, at the paths of a list. */
function checkTwo(
  value: unknown,
  path: string,
  problems: Problems,
  ctx: Ctx,
  read: (x: unknown, at: string) => void,
): void {
  const before = problems.length;
  list(value, path, problems, 2, 2).forEach((x, j) => {
    read(x, `${path}[${j}]`);
  });
  if (problems.length > before) return;
  const [a, b] = value as [Sentence, Sentence];
  if (wordsOf(ctx.s, a, ctx.i) === wordsOf(ctx.s, b, ctx.i))
    problems.push(`${path}: the two sentences say the same; give two different ones`);
}

/** checkPair reads the two sentences an item says under half-true. */
function checkPair(value: unknown, path: string, problems: Problems, ctx: Ctx): void {
  if (!Array.isArray(value)) {
    problems.push(
      `${path}: under the rule half-true each says two sentences; give a list of two, as [{"prize": "here"}, {"prize": "in", "at": "B"}]`,
    );
    return;
  }
  checkTwo(value, path, problems, ctx, (x, at) => {
    if (isObj(x) && x.prize === undefined && x.place === undefined)
      problems.push(`${at}: under the rule half-true a sentence is of the prize or of a place`);
    else checkSentence(x, at, problems, ctx);
  });
}

/** checkSays reads a statement: a sentence, or two joined by and or by or. */
function checkSays(value: unknown, path: string, problems: Problems, ctx: Ctx): void {
  const by = isObj(value)
    ? (["and", "or"] as const).find((h) => value[h] !== undefined)
    : undefined;
  if (Array.isArray(value))
    problems.push(
      `${path}: only under the rule half-true does one say two sentences; join them by and or or`,
    );
  if (!isObj(value) || by === undefined) {
    if (!Array.isArray(value)) checkSentence(value, path, problems, ctx);
    return;
  }
  only(value, [by], path, problems, "two sentences joined");
  checkTwo(value[by], `${path}.${by}`, problems, ctx, (x, at) => {
    if (isObj(x) && (x.and !== undefined || x.or !== undefined))
      problems.push(`${at}: is joined itself; join two plain sentences`);
    else checkSentence(x, at, problems, ctx);
  });
}

function checkSentence(value: unknown, path: string, problems: Problems, ctx: Ctx): void {
  const { s, labels, i } = ctx;
  const layout = layoutOf(s);
  const listed = isList(s);
  if (!isObj(value)) {
    problems.push(
      `${path}: must be a statement, as {"prize": "here"} or {"is": "liar", "of": "B"}`,
    );
    return;
  }
  const heads = ["prize", "is", "neighbours", "liars", "knights", "place"].filter(
    (h) => value[h] !== undefined,
  );
  if (heads.length !== 1) {
    problems.push(`${path}: must hold one of prize, is, neighbours, liars, knights or place`);
    return;
  }
  const head = heads[0]!;
  if (listed && head !== "is" && head !== "liars" && head !== "knights") {
    problems.push(
      `${path}.${head}: a sentence of a list says how many of them, or which other one, are true or false`,
    );
    return;
  }
  const others = (place: string) =>
    (i === undefined ? s.items.map((_, j) => j) : [i]).filter(
      (j) => placeOf(s, j, place) === undefined,
    );
  switch (head) {
    case "prize": {
      only(
        value,
        value.prize === "in" || value.prize === "not-in" ? ["prize", "at"] : ["prize"],
        path,
        problems,
        "a statement of where the prize is",
      );
      const before = problems.length;
      const where = oneOf(value.prize, wheres, `${path}.prize`, problems);
      if (problems.length > before) return;
      if (s.rule === "gold")
        problems.push(`${path}.prize: under the rule gold, say what the ${nounOf(s, true)} hold`);
      else if (s.prize === undefined)
        problems.push(`${path}.prize: there is no prize; give the scene a prize`);
      if ((where === "in" || where === "not-in") && !labels.includes(value.at as string))
        problems.push(`${path}.at: must be the label of an item: ${labels.join(", ")}`);
      if ((where === "left" || where === "right" || where === "next") && layout === "ring")
        problems.push(`${path}.prize: a ring has no ${where}; use a row or a grid`);
      if ((where === "above" || where === "below") && layout !== "grid")
        problems.push(`${path}.prize: only a grid has ${where}`);
      return;
    }
    case "is": {
      only(value, ["is", "of"], path, problems, "a statement of what one is");
      oneOf(value.is, ["liar", "knight"], `${path}.is`, problems);
      const of = value.of;
      if (typeof of !== "string") {
        problems.push(
          listed
            ? `${path}.of: must be the number of another sentence, as "2"`
            : `${path}.of: must be a label or one of ${places.join(", ")}`,
        );
        return;
      }
      if (listed) {
        if (!labels.includes(of) || labels[i!] === of)
          problems.push(
            `${path}.of: must be the number of another sentence, one of ${labels.filter((_, j) => j !== i).join(", ")}`,
          );
        return;
      }
      if ((places as readonly string[]).includes(of)) {
        if (of === "me") return;
        if ((of === "left" || of === "right") && layout === "ring")
          problems.push(`${path}.of: a ring has no ${of}; use opposite or neighbours`);
        else if ((of === "above" || of === "below") && layout !== "grid")
          problems.push(`${path}.of: only a grid has ${of}`);
        else if (of === "opposite" && (layout !== "ring" || s.items.length % 2 === 1))
          problems.push(`${path}.of: only a ring of an even count has one opposite`);
        else {
          const none = others(of);
          if (none.length > 0)
            problems.push(
              `${path}.of: ${s.items[none[0]!]!.label} has no one ${of === "left" || of === "right" ? `to the ${of}` : of}`,
            );
        }
        return;
      }
      if (i === undefined)
        problems.push(`${path}.of: everyone says it, so it names no one by label; use a place`);
      else if (!labels.includes(of))
        problems.push(`${path}.of: must be the label of an item: ${labels.join(", ")}`);
      else if (labels[i] === of) problems.push(`${path}.of: is the speaker; use "me"`);
      return;
    }
    case "neighbours":
      only(value, ["neighbours"], path, problems, "a statement of the neighbours");
      oneOf(value.neighbours, groups, `${path}.neighbours`, problems);
      if (value.neighbours === "mixed" && layout !== "ring")
        problems.push(`${path}.neighbours: mixed needs two neighbours each, round a ring`);
      return;
    case "place": {
      only(value, ["place", "of", "not"], path, problems, "a statement of a place in the race");
      if (value.not !== undefined && value.not !== true)
        problems.push(`${path}.not: must be true, or left out`);
      if (!s.racers) {
        problems.push(`${path}.place: there is no race; give the scene racers`);
        return;
      }
      int(value.place, `${path}.place`, problems, 1, s.racers.length);
      if (!s.racers.includes(value.of as string))
        problems.push(`${path}.of: must be one of the racers: ${s.racers.join(", ")}`);
      return;
    }
    default:
      only(value, [head, "least"], path, problems, "a statement of a count");
      if (value.least !== undefined && value.least !== true)
        problems.push(`${path}.least: must be true, or left out`);
      int(value[head], `${path}.${head}`, problems, value.least ? 1 : 0, s.items.length);
  }
}

/** checkRacers reads the names of the racers, and refuses what a race does not go with. */
function checkRacers(scene: Obj, problems: Problems): void {
  const names: unknown[] = [];
  list(scene.racers, "racers", problems, 3, 5).forEach((name, j) => {
    const before = problems.length;
    text(name, `racers[${j}]`, problems, racerMost);
    // A sentence opens with the name, and "I was first" is what a speaker who races says.
    if (problems.length === before && (name === "I" || !/^[A-Z][a-z]*$/.test(name as string)))
      problems.push(
        `racers[${j}]: a name is one word that starts with a capital, as "Zip", and not "I"`,
      );
    if (names.includes(name)) problems.push(`racers[${j}]: ${String(name)} races already`);
    names.push(name);
  });
  if (scene.prize !== undefined) problems.push("racers: a scene has a prize or a race, not both");
  if (scene.rule === "gold") problems.push("racers: the rule gold is of gold, not of a race");
  if (scene.all !== undefined)
    problems.push("racers: in a race each says a statement of its own; leave all out");
}

/** checkListed refuses what a list of sentences does not go with. */
function checkListed(scene: Obj, problems: Problems): void {
  if (scene.rule !== "knights-liars")
    problems.push("rule: each sentence of a list is true or false; use the rule knights-liars");
  const why: Record<string, string> = {
    layout: "the sentences of a list stand one under another",
    columns: "the sentences of a list stand one under another",
    prize: "a list hides nothing",
    racers: "a list speaks of itself, not of a race",
    all: "each sentence of a list is its own",
  };
  for (const [m, words] of Object.entries(why))
    if (scene[m] !== undefined) problems.push(`${m}: ${words}; leave ${m} out`);
}

function checkItems(scene: Obj, problems: Problems): string[] {
  const s = scene as unknown as SignsScene;
  const people = lookOf(s) === "people";
  const listed = isList(s);
  const labels: string[] = [];
  const [least, most] = listed ? [listLeast, listMost] : [2, mostIn[layoutOf(s)]];
  list(scene.items, "items", problems, least, most).forEach((item, i) => {
    const path = `items[${i}]`;
    if (!isObj(item)) {
      problems.push(`${path}: must be an item, as {"label": "A", "says": {"prize": "here"}}`);
      return;
    }
    only(item, ["label", "thing", "fill", "says"], path, problems, "an item");
    const before = problems.length;
    text(item.label, `${path}.label`, problems, labelMost);
    if (problems.length === before) {
      if ((places as readonly string[]).includes(item.label as string))
        problems.push(`${path}.label: ${String(item.label)} is a word of place; use another label`);
      if (labels.includes(item.label as string))
        problems.push(`${path}.label: ${String(item.label)} labels another item too`);
      labels.push(item.label as string);
      if (listed && item.label !== String(i + 1))
        problems.push(
          `${path}.label: the sentences of a list are numbered in order; this is "${i + 1}"`,
        );
    }
    if (listed) {
      for (const m of ["thing", "fill"] as const)
        if (item[m] !== undefined)
          problems.push(`${path}.${m}: a sentence of a list has a number alone; leave ${m} out`);
      return;
    }
    if (item.thing !== undefined) {
      if (!people)
        problems.push(
          `${path}.thing: only people hold a thing; the kind draws the ${nounOf(s, true)}`,
        );
      else checkThing(item.thing, `${path}.thing`, problems);
    }
    if (item.fill !== undefined && !isColor(item.fill))
      problems.push(`${path}.fill: must be a colour: ${colorNames.join(", ")}`);
  });
  return labels;
}

// --- drawing ----------------------------------------------------------------------------

function greedy(words: string, width: number, size: number): string[] {
  const lines: string[] = [];
  for (const w of words.split(" ")) {
    const last = lines[lines.length - 1];
    if (last !== undefined && textWidth(`${last} ${w}`, size) <= width)
      lines[lines.length - 1] = `${last} ${w}`;
    else lines.push(w);
  }
  return lines;
}

/** isLonely tells whether a sign has a short word, as "The" or "is", alone on a line beside others. */
const isLonely = (lines: readonly string[]) =>
  lines.length > 1 && lines.some((l) => [...l].length <= 3);

/**
 * wrapped breaks words into as few lines as width allows, as even as they go, so that no word is left
 * alone on the last; with whole, never so narrow that a short word comes to stand alone on a line.
 */
function wrapped(words: string, width: number, size: number, whole = false): string[] {
  let best = greedy(words, width, size);
  for (let w = width - 4; w > width / 2; w -= 4) {
    const lines = greedy(words, w, size);
    if (lines.length > best.length) break;
    if (whole && isLonely(lines)) continue;
    best = lines;
  }
  return best;
}

/**
 * Plan is the picture laid out: each column's width, the words of every sign, the banner's lines.
 * boards is how wide each sign's place is and where its middle stands, from the left of the items.
 */
type Plan = {
  setting: Setting;
  staggered: boolean;
  boards: { w: number; x: number }[];
  cell: number;
  columns: number;
  rows: number;
  signs: Sign[];
  /** How high the signs of each line of the picture are, in lines of words. */
  plates: number[];
  /** The most lines a sign holds. */
  lines: number;
  banner: string[];
  width: number;
  ring?: { r: number; card: string[]; labelR: number; look: RingLook };
};

/** Sign is what a sign or a bubble says, laid out: the lines of its sentence, or of each of its two. */
type Sign = string[][];

/** Half a line parts the two sentences of a sign. */
const signTall = (sign: Sign) => sign.flat().length + (sign.length - 1) / 2;
/** A sign with two sentences, or with two joined, may hold so many lines more. */
const longLines = 4;

/**
 * nameAt says how far from the middle of a ring of radius r a person's name stands, at angle a, and
 * how far to the side it reaches: a wide name beside a person, as "Mo", stands further out than
 * labelR, clear of the circle, and the picture widens for it.
 */
function nameAt(r: number, labelR: number, a: number, label: string): { at: number; side: number } {
  const half = (lettersWidth(label) * 17) / 2;
  const cos = Math.abs(Math.cos(a));
  const at = r + peopleSize / 2 + 7 + cos * half + Math.abs(Math.sin(a)) * 6;
  return at > labelR ? { at, side: cos * at + half } : { at: labelR, side: 0 };
}

/** The angle of the i-th of k people round a ring, the first at the top. */
const ringAngle = (i: number, k: number) => -Math.PI / 2 + (i * 2 * Math.PI) / k;

function planOf(s: SignsScene, tongue: Tongue = english): Plan {
  if (!tongue.narrow || layoutOf(s) === "ring") return planIn(s, tongue, wideSetting);
  const plans = narrowSettings
    .map((setting) => planIn(s, tongue, setting))
    .filter((plan) => misfits(plan).length === 0);
  return (
    plans.slice(0, closeSettings).find((plan) => !plan.signs.flat().some(isLonely)) ??
    plans[0] ??
    planIn(s, tongue, wideSetting)
  );
}

/** planIn lays the picture out in a look. */
function planIn(s: SignsScene, tongue: Tongue, setting: Setting): Plan {
  const ru = tongue.lang === "ru";
  const say = (x: Says, i?: number) => (ru ? wordsRu(s, x, tongue, i) : wordsOf(s, x, i));
  const wrap = ru ? wrappedRu : wrapped;
  const rule = ru ? ruleRu(s, tongue) : ruleWords(s);
  const layout = layoutOf(s);
  const k = s.items.length;
  const prizeRoom = s.prize === undefined ? 0 : 44;
  if (layout === "ring") {
    const look = tongue.phone ? phoneRing : wideRing;
    // The card in the middle keeps its corners clear of the people: as wide as three lines let it.
    const cardIn = (r: number) => {
      const room = r - peopleSize / 2 - 10;
      const wideAt = (lines: number) =>
        2 * Math.sqrt(room ** 2 - (cardTall(lines, look) / 2) ** 2) - 24;
      const cardOf = (lines: number) => wrap(say(s.all!), wideAt(lines), look.size);
      const most = tongue.phone ? [3, 4, 5, 6] : joinedOf(s.all!) ? [3, 4, 5] : [];
      // Two sentences joined take up to six lines, on a narrower card; a ring's words name no one, so
      // none are longer.
      const tall =
        most.find((lines) => cardOf(lines).length <= lines) ?? (joinedOf(s.all!) ? 6 : 3);
      const card = cardOf(tall);
      const whole = card.every((l) => textWidth(l, look.size) <= wideAt(tall));
      return { r, card, fits: whole && card.length <= tall };
    };
    const least = Math.max(150, (k * 78) / (2 * Math.PI));
    // Larger words may ask for a larger ring.
    const rings = (tongue.phone ? [0, 8, 16, 24, 32] : [0]).map((more) => cardIn(least + more));
    const { r, card } = rings.find((ring) => ring.fits) ?? rings.at(-1)!;
    const labelR = r + peopleSize / 2 + 18;
    const sides = s.items.map(
      (item, i) => nameAt(r, labelR, ringAngle(i, k), tongue.own(item.label)).side,
    );
    const width = 2 * Math.max(labelR + 14, ...sides);
    const ruled = tongue.phone ? { ...setting, banner: phoneBanner } : setting;
    const banner = wrap(rule, width - 24 - prizeRoom, ruled.banner);
    return {
      setting: ruled,
      staggered: false,
      boards: [],
      cell: 0,
      columns: 1,
      rows: 1,
      signs: [],
      plates: [],
      lines: 0,
      banner,
      width,
      ring: { r, card, labelR, look },
    };
  }
  const columns = columnsOf(s);
  const rows = Math.ceil(k / columns);
  const cell = Math.min(180, Math.floor(setting.wide / columns));
  const staggered = setting !== wideSetting && layout === "row" && k > narrowRow;
  // Over the items stand the signs of the first, the third and so on, under them the others: the
  // signs of a line share its width.
  const inLine = (i: number) => (staggered ? Math.ceil((k - (i % 2)) / 2) : columns);
  const boards = s.items.map((_, i) => {
    const w = (cell * columns) / inLine(i);
    return { w, x: w * ((staggered ? Math.floor(i / 2) : i % columns) + 0.5) };
  });
  const whole = setting !== wideSetting;
  const signs = s.items.map((_, i) =>
    statementsOf(s, i).map((x) => wrap(say(x, i), boards[i]!.w - 26, setting.sign, whole)),
  );
  const long = s.items.some((_, i) => {
    const [first, second] = statementsOf(s, i);
    return second !== undefined || joinedOf(first!) !== undefined;
  });
  const lines = setting.lines + (long ? longLines : 0);
  const lineOf = (i: number) => (staggered ? i % 2 : Math.floor(i / columns));
  const plates = Array.from({ length: staggered ? 2 : rows }, (_, r) =>
    Math.max(...signs.filter((_l, i) => lineOf(i) === r).map(signTall)),
  );
  const width = Math.max(cell * columns, 300);
  const banner = wrap(rule, width - 24 - prizeRoom, setting.banner);
  return { setting, staggered, boards, cell, columns, rows, signs, plates, lines, banner, width };
}

/** misfits lists the signs whose words do not fit their board. */
function misfits(plan: Plan): string[] {
  const out: string[] = [];
  plan.signs.forEach((sign, i) => {
    const lines = sign.flat();
    const widest = Math.max(...lines.map((l) => textWidth(l, plan.setting.sign)));
    const { w } = plan.boards[i]!;
    if (lines.length > plan.lines || widest > w - 26)
      out.push(
        `items[${i}].says: its words do not fit a sign ${w} px wide; use fewer in a row or a shorter label`,
      );
  });
  return out;
}

function drawContainer(pen: Pen, s: SignsScene, item: SignsItem, cx: number, top: number): void {
  const look = lookOf(s);
  const fill = colors[item.fill ?? (look === "burrows" ? "green" : "brown")];
  const line = { stroke: ink, "stroke-width": outline, "stroke-linejoin": "round" };
  const bottom = top + itemTall;
  if (look === "boxes") {
    pen.el("rect", {
      x: cx - 32,
      y: top + 14,
      width: 64,
      height: itemTall - 14,
      fill: fill.fill,
      ...line,
    });
    pen.el("rect", {
      x: cx - 36,
      y: top + 4,
      width: 72,
      height: 14,
      rx: 2,
      fill: fill.dark,
      ...line,
    });
    pen.el("path", {
      d: `M${n(cx)} ${n(top + 18)}V${n(bottom)}`,
      stroke: colors.yellow.fill,
      "stroke-width": 6,
    });
    pen.el("rect", {
      x: cx - 32,
      y: top + 14,
      width: 64,
      height: itemTall - 14,
      fill: "none",
      ...line,
    });
  } else if (look === "chests") {
    const mid = top + 26;
    pen.el("path", {
      d: `M${n(cx - 34)} ${n(mid)}V${n(top + 16)}Q${n(cx - 34)} ${n(top + 2)} ${n(cx)} ${n(top + 2)}Q${n(cx + 34)} ${n(top + 2)} ${n(cx + 34)} ${n(top + 16)}V${n(mid)}Z`,
      fill: fill.dark,
      ...line,
    });
    pen.el("rect", {
      x: cx - 34,
      y: mid,
      width: 68,
      height: bottom - mid,
      fill: fill.fill,
      ...line,
    });
    for (const dx of [-22, 22])
      pen.el("path", {
        d: `M${n(cx + dx)} ${n(top + 4)}V${n(bottom - 1.5)}`,
        stroke: colors.yellow.fill,
        "stroke-width": 5,
      });
    pen.el("rect", {
      x: cx - 7,
      y: mid - 7,
      width: 14,
      height: 15,
      rx: 2,
      fill: colors.yellow.fill,
      ...line,
    });
    pen.el("rect", { x: cx - 34, y: mid, width: 68, height: bottom - mid, fill: "none", ...line });
  } else if (look === "doors") {
    pen.el("path", {
      d: `M${n(cx - 24)} ${n(bottom)}V${n(top + 22)}A24 22 0 0 1 ${n(cx + 24)} ${n(top + 22)}V${n(bottom)}Z`,
      fill: fill.fill,
      ...line,
    });
    pen.el("rect", {
      x: cx - 15,
      y: top + 18,
      width: 30,
      height: 16,
      rx: 3,
      fill: "none",
      stroke: fill.dark,
      "stroke-width": 2,
    });
    pen.el("rect", {
      x: cx - 15,
      y: top + 40,
      width: 30,
      height: 14,
      rx: 3,
      fill: "none",
      stroke: fill.dark,
      "stroke-width": 2,
    });
    pen.el("circle", {
      cx: cx + 15,
      cy: top + 37,
      r: 3.5,
      fill: colors.yellow.fill,
      stroke: ink,
      "stroke-width": 1.5,
    });
  } else {
    pen.el("path", {
      d: `M${n(cx - 40)} ${n(bottom)}Q${n(cx - 36)} ${n(top + 8)} ${n(cx)} ${n(top + 8)}Q${n(cx + 36)} ${n(top + 8)} ${n(cx + 40)} ${n(bottom)}Z`,
      fill: fill.fill,
      ...line,
    });
    pen.el("path", {
      d: `M${n(cx - 17)} ${n(bottom)}V${n(top + 40)}A17 14 0 0 1 ${n(cx + 17)} ${n(top + 40)}V${n(bottom)}Z`,
      fill: colors.black.fill,
      ...line,
    });
  }
}

const cardWidth = (card: readonly string[], head: string, look: RingLook) =>
  Math.max(textWidth(head, look.head), ...card.map((l) => textWidth(l, look.size))) + 24;
const cardTall = (lines: number, look: RingLook) => lines * look.line + 34;

/** drawPerson draws one who speaks: a disc, coloured if the item has a fill, with the thing on it. */
function drawPerson(pen: Pen, item: SignsItem, cx: number, cy: number): void {
  pen.el("circle", {
    cx,
    cy,
    r: peopleSize / 2 + 4,
    fill: item.fill ? colors[item.fill].fill : "#ffffff",
    stroke: ink,
    "stroke-width": outline,
  });
  drawThing(pen, item.thing ?? "person.child", cx, cy, peopleSize - 8);
}

/**
 * drawPlate draws a sign's board with its words, its top left at x, top, and its post to the item at
 * to, or a bubble's tail for people: to.y is under a sign that stands over its item, over one that
 * stands under it.
 */
function drawPlate(
  pen: Pen,
  sign: Sign,
  setting: Setting,
  x: number,
  top: number,
  w: number,
  h: number,
  to: { x: number; y: number },
  bubble: boolean,
): void {
  const over = to.y > top;
  // The edge of the board the post leaves, and the way to the item from it.
  const edge = over ? top + h : top;
  const way = over ? 1 : -1;
  if (!bubble)
    pen.el("rect", {
      x: to.x - 4,
      y: over ? edge - 2 : to.y,
      width: 8,
      height: Math.abs(to.y - edge) + 2,
      fill: colors.brown.fill,
      stroke: ink,
      "stroke-width": 2,
    });
  pen.add('<g class="sign">');
  pen.el("rect", {
    x,
    y: top,
    width: w,
    height: h,
    rx: bubble ? 12 : 4,
    fill: bubble ? "#ffffff" : "#fbf3dc",
    stroke: ink,
    "stroke-width": outline,
  });
  if (bubble)
    pen.el("path", {
      d: poly(
        [{ x: to.x - 9, y: edge - way * 1.25 }, to, { x: to.x + 9, y: edge - way * 1.25 }],
        false,
      ),
      fill: "#ffffff",
      stroke: ink,
      "stroke-width": outline,
      "stroke-linejoin": "round",
    });
  const first = top + (h - (signTall(sign) - 1) * setting.gap) / 2;
  let above = 0;
  sign.forEach((lines, part) => {
    lines.forEach((l, j) => {
      const at = first + (above + part / 2 + j) * setting.gap;
      pen.text(x + w / 2, at, l, { size: setting.sign, weight: 600 });
    });
    above += lines.length;
  });
  pen.add("</g>");
}

function drawBanner(
  pen: Pen,
  s: SignsScene,
  plan: Pick<Plan, "setting" | "banner" | "width">,
): number {
  const h = plan.banner.length * 20 + 14;
  pen.el("rect", {
    x: margin,
    y: margin,
    width: plan.width,
    height: h,
    rx: 8,
    fill: "#eef1f6",
    stroke: ink,
    "stroke-width": 2,
    class: "rule",
  });
  const room = s.prize === undefined ? 0 : 44;
  if (s.prize !== undefined) drawThing(pen, s.prize, margin + 12 + 16, margin + h / 2, 32);
  const x = margin + room + (plan.width - room) / 2;
  plan.banner.forEach((l, j) => {
    pen.text(x, margin + 7 + 10 + j * 20, l, { size: plan.setting.banner, weight: 600 });
  });
  return margin + h + 12;
}

/** drawItem draws one who speaks, or one the signs stand on, its top at top. */
function drawItem(pen: Pen, s: SignsScene, item: SignsItem, cx: number, top: number): void {
  pen.add('<g class="item">');
  if (lookOf(s) === "people") drawPerson(pen, item, cx, top + itemTall / 2 + 4);
  else drawContainer(pen, s, item, cx, top);
  pen.add("</g>");
}

/**
 * drawStaggered draws a row on a narrow sheet: the items in one row, each with its label under it,
 * and the signs by turns over the items and under their labels.
 */
function drawStaggered(
  pen: Pen,
  s: SignsScene,
  plan: Plan,
  left: number,
  y0: number,
): { width: number; height: number } {
  const people = lookOf(s) === "people";
  const [over, under] = plan.plates.map((lines) => lines * plan.setting.gap + 14) as [
    number,
    number,
  ];
  const scale = Math.min(1, plan.cell / itemWide);
  const itemTop = y0 + over + 16;
  const labelAt = itemTop + itemTall * scale + 18;
  const underTop = labelAt + 28;
  s.items.forEach((item, i) => {
    const cx = left + plan.cell * (i + 0.5);
    const board = plan.boards[i]!;
    const above = i % 2 === 0;
    drawPlate(
      pen,
      plan.signs[i]!,
      plan.setting,
      left + board.x - board.w / 2 + 5,
      above ? y0 : underTop,
      board.w - 10,
      above ? over : under,
      { x: cx, y: above ? itemTop + (people ? 4 : 2) : labelAt + 12 },
      people,
    );
    const drawn = pen.sub();
    drawItem(drawn, s, item, 0, 0);
    pen.place(drawn, cx, itemTop, scale);
    pen.text(cx, labelAt, pen.tongue.own(item.label), { size: 17 });
  });
  return { width: plan.width + 2 * margin, height: underTop + under + 4 + margin };
}

/** drawList draws a list: the rule, and under it a sheet of paper with each sentence after its number. */
function drawList(pen: Pen, s: SignsScene): { width: number; height: number } {
  const tongue = pen.tongue;
  const ru = tongue.lang === "ru";
  const wrap = ru ? wrappedRu : wrapped;
  const { wide: width, sign: size, gap, banner } = listSetting;
  const rule = wrap(ru ? ruleRu(s, tongue) : ruleWords(s), width - 24, banner);
  const y0 = drawBanner(pen, s, { setting: listSetting, banner: rule, width });
  // The words stand under one another, right of a number of two digits and its point.
  const pad = 16;
  const between = 12;
  const words = pad + textWidth("12. ", size) + 4;
  const said = s.items.map((item) => {
    const says = item.says as Says;
    const all = ru ? wordsRu(s, says, tongue) : wordsOf(s, says);
    return wrap(all, width - words - pad, size, true);
  });
  const lines = said.reduce((sum, l) => sum + l.length, 0);
  const height = lines * gap + (s.items.length - 1) * between + 2 * pad;
  const fold = 22;
  const [right, bottom] = [margin + width, y0 + height];
  pen.el("path", {
    class: "sheet",
    d: `${poly([
      { x: margin, y: y0 },
      { x: right - fold, y: y0 },
      { x: right, y: y0 + fold },
      { x: right, y: bottom },
      { x: margin, y: bottom },
    ])}M${n(right - fold)} ${n(y0)}V${n(y0 + fold)}H${n(right)}`,
    fill: "#fffdf5",
    stroke: ink,
    "stroke-width": outline,
    "stroke-linejoin": "round",
  });
  let y = y0 + pad + gap / 2;
  said.forEach((sentence, i) => {
    pen.add('<g class="item">');
    pen.text(margin + words - 10, y, `${s.items[i]!.label}.`, { size, anchor: "end" });
    sentence.forEach((l, j) => {
      pen.text(margin + words, y + j * gap, l, { size, weight: 600, anchor: "start" });
    });
    pen.add("</g>");
    y += sentence.length * gap + between;
  });
  return { width: width + 2 * margin, height: bottom + margin };
}

function layout(s: SignsScene, pen: Pen): { width: number; height: number } {
  if (isList(s)) return drawList(pen, s);
  const tongue = pen.tongue;
  const plan = planOf(s, tongue);
  // A sign's words in another language may not fit the board their English fitted.
  const misfit = tongue.lang === "en" ? [] : misfits(plan);
  if (misfit.length > 0) throw new SceneError(misfit);
  const head = tongue.lang === "ru" ? "Каждый говорит:" : "Each one says:";
  const y0 = drawBanner(pen, s, plan);
  const people = lookOf(s) === "people";
  if (plan.ring) {
    const { r, card, labelR, look } = plan.ring;
    const cx = margin + plan.width / 2;
    const cy = y0 + labelR + 4;
    pen.el("circle", {
      cx,
      cy,
      r,
      fill: "none",
      stroke: colors.gray.fill,
      "stroke-width": 2,
      "stroke-dasharray": "6 6",
    });
    const ch = cardTall(card.length, look);
    const cw = cardWidth(card, head, look);
    pen.add('<g class="sign">');
    pen.el("rect", {
      x: cx - cw / 2,
      y: cy - ch / 2,
      width: cw,
      height: ch,
      rx: 12,
      fill: "#ffffff",
      stroke: ink,
      "stroke-width": outline,
    });
    pen.text(cx, cy - ch / 2 + 15, head, {
      size: look.head,
      weight: 500,
      fill: colors.gray.dark,
    });
    card.forEach((l, j) => {
      pen.text(cx, cy - ch / 2 + 36 + j * look.line, l, { size: look.size, weight: 600 });
    });
    pen.add("</g>");
    const k = s.items.length;
    s.items.forEach((item, i) => {
      const a = ringAngle(i, k);
      pen.add('<g class="item">');
      drawPerson(pen, item, cx + r * Math.cos(a), cy + r * Math.sin(a));
      pen.add("</g>");
      const label = tongue.own(item.label);
      const { at } = nameAt(r, labelR, a, label);
      pen.text(cx + at * Math.cos(a), cy + at * Math.sin(a), label, { size: 17 });
    });
    return { width: plan.width + 2 * margin, height: cy + labelR + 14 + margin };
  }
  const left = margin + (plan.width - plan.cell * plan.columns) / 2;
  if (plan.staggered) return drawStaggered(pen, s, plan, left, y0);
  let top = y0;
  for (let row = 0; row < plan.rows; row++) {
    const h = plan.plates[row]! * plan.setting.gap + 14;
    const itemTop = top + h + 16;
    for (let c = 0; c < plan.columns; c++) {
      const i = row * plan.columns + c;
      const item = s.items[i]!;
      const cx = left + plan.cell * (c + 0.5);
      drawPlate(
        pen,
        plan.signs[i]!,
        plan.setting,
        cx - plan.cell / 2 + 7,
        top,
        plan.cell - 14,
        h,
        { x: cx, y: itemTop + (people ? 4 : 2) },
        people,
      );
      drawItem(pen, s, item, cx, itemTop);
      pen.text(cx, itemTop + itemTall + 18, tongue.own(item.label), { size: 17 });
    }
    top = itemTop + itemTall + labelTall;
  }
  return { width: plan.width + 2 * margin, height: top - 4 + margin };
}

// --- words ------------------------------------------------------------------------------

function sayItem(s: SignsScene, item: SignsItem): string {
  if (lookOf(s) === "people") {
    const thing = article(wordOf(item.thing ?? "person.child"));
    return `${item.label}, ${thing}${item.fill ? ` on ${article(colors[item.fill].word)} disc` : ""}`;
  }
  return `${itemName(s, item.label)}${item.fill ? `, ${colors[item.fill].word}` : ""}`;
}

/** speakersOf is the word of who speaks: people, animals, or both, or the items of the look. */
function speakersOf(s: SignsScene): string {
  if (lookOf(s) !== "people") return nounOf(s, true);
  const things = s.items.map((it) => it.thing ?? "person.child");
  if (things.every((t) => typeof t === "string" && t.startsWith("animal."))) return "animals";
  if (things.every((t) => typeof t === "string" && t.startsWith("person."))) return "people";
  return "speakers";
}

function sayLayout(s: SignsScene): string {
  const k = s.items.length;
  if (isList(s))
    return `A sheet of paper with ${k} sentences one under another, numbered 1 to ${k}.`;
  const head = `${k} ${speakersOf(s)}`;
  const items = s.items.map((it) => sayItem(s, it));
  if (layoutOf(s) === "ring")
    return `${head} stand in a ring; clockwise from the top: ${items.join("; ")}.`;
  if (layoutOf(s) === "row") return `${head} in a row, left to right: ${items.join("; ")}.`;
  const c = columnsOf(s);
  const rows = Math.ceil(k / c);
  const names = rows === 2 ? ["Top row", "Bottom row"] : ["Top row", "Middle row", "Bottom row"];
  const lines = names.map(
    (name, r) => `${name}, left to right: ${items.slice(r * c, (r + 1) * c).join("; ")}.`,
  );
  return `${head} in ${rows} rows of ${c}. ${lines.join(" ")}`;
}

/** spokenOf tells whether a sentence of another sign speaks of the sign of an item by its label. */
function spokenOf(s: SignsScene, label: string): boolean {
  return sentencesOf(s).some((x) => "is" in x && x.of === label);
}

/**
 * fromThisOne words a sign that says "the box below" as "the box below this one". Where another sign
 * speaks of it, whoever hears the words takes "below" from that other sign, as nobody who sees the
 * signs does.
 */
function fromThisOne(s: SignsScene, item: SignsItem, said: string): string {
  if (!spokenOf(s, item.label)) return said;
  return said.replaceAll(
    new RegExp(`\\b(${nounOf(s)}|sign) (above|below)\\b`, "g"),
    "$1 $2 this one",
  );
}

function sayStatements(s: SignsScene): string[] {
  if (s.all) return [`Each one says: "${wordsOf(s, s.all)}"`];
  return s.items.map((item, i) => {
    const said = statementsOf(s, i)
      .map((x) => wordsOf(s, x, i))
      .join(" ");
    if (isList(s)) return `Sentence ${item.label}: "${said}"`;
    return lookOf(s) === "people"
      ? `${item.label} says: "${said}"`
      : `The sign on ${itemName(s, item.label)} says: "${fromThisOne(s, item, said)}"`;
  });
}

function usesNeighbours(s: SignsScene): boolean {
  return sentencesOf(s).some((x) => "neighbours" in x || ("prize" in x && x.prize === "next"));
}

function usesSides(s: SignsScene): boolean {
  return sentencesOf(s).some(
    (x) =>
      ("prize" in x && (x.prize === "left" || x.prize === "right")) ||
      ("is" in x && (x.of === "left" || x.of === "right")),
  );
}

/**
 * saySides tells how far the lefts and rights on the picture reach: the next one in the row, where a
 * clue speaks of the one there, or any one on that side, where the prize is with someone there. It
 * quotes only the words the picture has. Signs that say only where the prize is keep a line of
 * their own: released pictures have it, and their words never change.
 */
function saySides(s: SignsScene): string {
  const all = sentencesOf(s);
  const sides = ["left", "right"] as const;
  const near = sides.filter((d) => all.some((x) => "is" in x && x.of === d));
  const far = sides.filter((d) => all.some((x) => "prize" in x && x.prize === d));
  const people = lookOf(s) === "people";
  const head = "Left and right are as the picture shows them;";
  if (!people && near.length === 0)
    return `${head} "to the left" and "left of me" mean the next one in the same row, and "somewhere to the left" any one before it in the row.`;
  const it = s.rule === "gold" ? nounOf(s) : "sign";
  const means = (quotes: string[], what: string) =>
    `${listOf(quotes)} ${quotes.length > 1 ? "mean" : "means"} ${what}`;
  const out: string[] = [];
  if (near.length > 0)
    out.push(
      means(
        near.map((d) => (people ? `"the one ${d} of me"` : `"the ${it} to the ${d}"`)),
        "the next one on that side in the same row",
      ),
    );
  if (far.length > 0)
    out.push(
      means(
        far.map((d) => (people ? `"someone to the ${d} of me"` : `"somewhere to the ${d}"`)),
        "any one on that side in the same row",
      ),
    );
  return `${head} ${out.join(", and ")}.`;
}

// --- words in Russian -------------------------------------------------------------------

/** An item of a look in Russian: its noun, and the phrases a sentence of the picture puts it in. */
type SpotRu = {
  noun: Noun;
  /** Where a thing is in or behind it, before its label: «в коробке», «за дверью». */
  at: string;
  /** Where its sign is, before its label: «на коробке», «у норы». */
  on: string;
  next: string;
  /** The word for this one after «над» and «под». */
  that: string;
  /** One of them, opening the sentence that hides the prize. */
  one: string;
};
const spotsRu: Record<Exclude<Look, "people" | "list">, SpotRu> = {
  boxes: {
    noun: noun("f", "коробка", "коробки", "коробок", "коробки"),
    at: "в коробке",
    on: "на коробке",
    next: "в соседней коробке",
    that: "этой",
    one: "В одной из коробок",
  },
  chests: {
    noun: noun("m", "сундук", "сундука", "сундуков", "сундуки"),
    at: "в сундуке",
    on: "на сундуке",
    next: "в соседнем сундуке",
    that: "этим",
    one: "В одном из сундуков",
  },
  doors: {
    noun: noun("f", "дверь", "двери", "дверей", "двери"),
    at: "за дверью",
    on: "на двери",
    next: "за соседней дверью",
    that: "этой",
    one: "За одной из дверей",
  },
  burrows: {
    noun: noun("f", "нора", "норы", "нор", "норы"),
    at: "в норе",
    on: "у норы",
    next: "в соседней норе",
    that: "этой",
    one: "В одной из нор",
  },
};

/** The words of gold in Russian, for the looks the rule gold takes. */
type GoldRu = {
  empty: string;
  this: string;
  inThis: string;
  /** After «в» and a count: one, and more. */
  inOne: string;
  inMany: string;
  none: string;
  allNear: string;
  inAllNear: string;
  oneNear: string;
  inOneNear: string;
  rule: string;
};
const goldRu: Record<"boxes" | "chests", GoldRu> = {
  boxes: {
    empty: "пустая",
    this: "Эта коробка",
    inThis: "В этой коробке",
    inOne: "коробке",
    inMany: "коробках",
    none: "Ни в одной коробке",
    allNear: "Все соседние коробки",
    inAllNear: "Во всех соседних коробках",
    oneNear: "Хотя бы одна соседняя коробка",
    inOneNear: "Хотя бы в одной соседней коробке",
    rule: "На коробке с золотом надпись верна, на пустой — неверна.",
  },
  chests: {
    empty: "пустой",
    this: "Этот сундук",
    inThis: "В этом сундуке",
    inOne: "сундуке",
    inMany: "сундуках",
    none: "Ни в одном сундуке",
    allNear: "Все соседние сундуки",
    inAllNear: "Во всех соседних сундуках",
    oneNear: "Хотя бы один соседний сундук",
    inOneNear: "Хотя бы в одном соседнем сундуке",
    rule: "На сундуке с золотом надпись верна, на пустом — неверна.",
  },
};

const prizeNounRu = noun("m", "приз", "приза", "призов", "призы");
const liarRu = noun("m", "лжец", "лжеца", "лжецов", "лжецы");
const knightRu = noun("m", "рыцарь", "рыцаря", "рыцарей", "рыцари");
const personRu = noun("m", "человек", "человека", "человек", "люди");
const animalRu = noun("n", "животное", "животных", "животных", "животные");
const sentenceRu = noun("n", "предложение", "предложения", "предложений", "предложения");
const heroRu = noun("m", "герой", "героя", "героев", "герои");
const hiddenOneRu = { m: "спрятан", f: "спрятана", n: "спрятано" } as const;
/** hiddenRu agrees with the thing hidden: a noun of the plural alone, as "песочные часы", takes the plural. */
const hiddenRu = (p: Noun) => (p.one === p.pl && p.one !== p.few ? "спрятаны" : hiddenOneRu[p.g]);

const spotOf = (s: SignsScene) => spotsRu[lookOf(s) as keyof typeof spotsRu];
const goldOf = (s: SignsScene) => goldRu[lookOf(s) as "boxes" | "chests"];
const prizeRuOf = (s: SignsScene, tongue: Tongue) =>
  s.prize === undefined ? prizeNounRu : thingNoun(s.prize, tongue);
const right = (yes: boolean) => (yes ? "верна" : "неверна");
/** rightRu says whether sentences of a list are true: one, or several together. */
const rightRu = (yes: boolean, several = false) =>
  `${yes ? "" : "не"}${several ? "верны" : "верно"}`;

/**
 * byRu names whom a prize is with: «у Бена» by a name of the table in its genitive, «у A» by a
 * letter or a number; a label in words the kind cannot decline it names in the nominative, «у того,
 * кого зовут Лев».
 */
function byRu(label: string, tongue: Tongue): string {
  const name = nameOf(label);
  if (name) return `у ${name.ru.gen}`;
  const own = tongue.own(label);
  return /\p{L}{2}/u.test(own) ? `у того, кого зовут ${own}` : `у ${own}`;
}

/** onRu is a colour after «на» before a masculine noun: «на красном круге». */
function onRu(color: Adjective): string {
  return color.m
    .replace(/[ыо]й$/, "ом")
    .replace(/([гкх])ий$/, "$1ом")
    .replace(/ий$/, "ем");
}

function prizeWordsRu(s: SignsScene, says: { prize: Where; at?: string }, tongue: Tongue) {
  const P = capital(prizeRuOf(s, tongue).one);
  if (lookOf(s) === "people") {
    switch (says.prize) {
      case "here":
        return `${P} у меня.`;
      case "not-here":
        return `${P} не у меня.`;
      case "in":
        return `${P} ${byRu(says.at!, tongue)}.`;
      case "not-in":
        return `${P} не ${byRu(says.at!, tongue)}.`;
      case "left":
        return `${P} у кого-то слева от меня.`;
      case "right":
        return `${P} у кого-то справа от меня.`;
      case "next":
        return `${P} у кого-то из моих соседей.`;
      case "above":
        return `${P} у того, кто надо мной.`;
      default:
        return `${P} у того, кто подо мной.`;
    }
  }
  const b = spotOf(s);
  switch (says.prize) {
    case "here":
      return `${P} здесь.`;
    case "not-here":
      return `${P} не здесь.`;
    case "in":
      return `${P} ${b.at} ${tongue.own(says.at!)}.`;
    case "not-in":
      return `${P} не ${b.at} ${tongue.own(says.at!)}.`;
    case "left":
      return `${P} где-то слева.`;
    case "right":
      return `${P} где-то справа.`;
    case "next":
      return `${P} ${b.next}.`;
    case "above":
      return `${P} ${b.at} над ${b.that}.`;
    default:
      return `${P} ${b.at} под ${b.that}.`;
  }
}

function isWordsRu(s: SignsScene, says: { is: "liar" | "knight"; of: string }, tongue: Tongue) {
  const knight = says.is === "knight";
  if (lookOf(s) === "people") {
    const truth = isPrizeRule(s.rule);
    if (says.of === "me")
      return truth
        ? knight
          ? "Я говорю правду."
          : "Я лгу."
        : `Я — ${knight ? "рыцарь" : "лжец"}.`;
    const who =
      (
        {
          left: "Мой сосед слева",
          right: "Мой сосед справа",
          above: "Тот, кто надо мной,",
          below: "Тот, кто подо мной,",
          opposite: "Тот, кто напротив меня,",
        } as Record<string, string>
      )[says.of] ?? tongue.own(says.of);
    return truth
      ? `${who} ${knight ? "говорит правду" : "лжёт"}.`
      : `${who} — ${knight ? "рыцарь" : "лжец"}.`;
  }
  if (isList(s)) return `${capital(sentenceRu.one)} ${says.of} ${rightRu(knight)}.`;
  const b = spotOf(s);
  const sides = { left: "слева", right: "справа" } as Record<string, string>;
  if (s.rule === "gold") {
    const g = goldOf(s);
    if (says.of === "me") return knight ? `${g.inThis} золото.` : `${g.this} ${g.empty}.`;
    const which =
      sides[says.of] ??
      (says.of === "above"
        ? `над ${b.that}`
        : says.of === "below"
          ? `под ${b.that}`
          : tongue.own(says.of));
    return knight
      ? `${capital(b.at)} ${which} золото.`
      : `${capital(b.noun.one)} ${which} ${g.empty}.`;
  }
  if (says.of === "me") return `Эта надпись ${right(knight)}.`;
  const which =
    sides[says.of] ??
    (says.of === "above"
      ? "над этой"
      : says.of === "below"
        ? "под этой"
        : `${b.on} ${tongue.own(says.of)}`);
  return `Надпись ${which} ${right(knight)}.`;
}

function neighbourWordsRu(s: SignsScene, g: Group): string {
  if (lookOf(s) === "people") {
    const all = layoutOf(s) === "ring" ? "Оба моих соседа" : "Все мои соседи";
    switch (g) {
      case "liars":
        return `${all} — лжецы.`;
      case "knights":
        return `${all} — рыцари.`;
      case "mixed":
        return "Один мой сосед — рыцарь, а другой — лжец.";
      case "a-liar":
        return "Хотя бы один из моих соседей — лжец.";
      default:
        return "Хотя бы один из моих соседей — рыцарь.";
    }
  }
  if (s.rule === "gold") {
    const gold = goldOf(s);
    switch (g) {
      case "liars":
        return `${gold.allNear} пустые.`;
      case "knights":
        return `${gold.inAllNear} золото.`;
      case "a-liar":
        return `${gold.oneNear} ${gold.empty}.`;
      default:
        return `${gold.inOneNear} золото.`;
    }
  }
  switch (g) {
    case "liars":
      return "Все соседние надписи неверны.";
    case "knights":
      return "Все соседние надписи верны.";
    case "a-liar":
      return "Хотя бы одна соседняя надпись неверна.";
    default:
      return "Хотя бы одна соседняя надпись верна.";
  }
}

function countWordsRu(s: SignsScene, k: number, liars: boolean, least = false): string {
  const some = least ? "хотя бы" : "ровно";
  if (lookOf(s) === "people") {
    if (k === 0) return `Среди нас нет ${liars ? liarRu.many : knightRu.many}.`;
    return `Среди нас ${some} ${counted(k, liars ? liarRu : knightRu)}.`;
  }
  if (s.rule === "gold") {
    const b = spotOf(s);
    const g = goldOf(s);
    if (k === 0) return liars ? `Пустых ${b.noun.many} нет.` : `${g.none} нет золота.`;
    return liars
      ? `${capital(some)} ${counted(k, b.noun)} ${plural(k, g.empty, "пустые", "пустые")}.`
      : `Золото ${some} в ${k} ${plural(k, g.inOne, g.inMany, g.inMany)}.`;
  }
  if (isList(s)) {
    if (k === 0) return `Среди этих предложений нет ${liars ? "неверных" : "верных"}.`;
    return `${capital(some)} ${k} из этих предложений ${rightRu(!liars, k !== 1)}.`;
  }
  if (k === 0) return `Среди этих надписей нет ${liars ? "неверных" : "верных"}.`;
  const yes = plural(k, right(!liars), `${liars ? "не" : ""}верны`, `${liars ? "не" : ""}верны`);
  return `${capital(some)} ${k} из этих надписей ${yes}.`;
}

const ordinalsRu = ["первом", "втором", "третьем", "четвёртом", "пятом"] as const;

/** placeWordsRu says that a racer had a place in the present, which asks no gender of a name. */
function placeWordsRu(
  s: SignsScene,
  says: { place: number; of: string; not?: true },
  tongue: Tongue,
  i: number | undefined,
): string {
  const who = isSpeaker(s, says.of, i) ? "Я" : tongue.own(says.of);
  return `${who} ${says.not ? "не " : ""}на ${ordinalsRu[says.place - 1]} месте.`;
}

/** onePrizeRu joins two sentences of the prize: «Приз в коробке 2 или в коробке 3.» */
function onePrizeRu(
  s: SignsScene,
  a: { prize: Where; at?: string },
  b: { prize: Where; at?: string },
  and: string,
  tongue: Tongue,
): string | undefined {
  if (isNot(a) && !isNot(b)) return undefined;
  const head = `${capital(prizeRuOf(s, tongue).one)} `;
  const where = (x: { prize: Where; at?: string }) =>
    prizeWordsRu(s, x, tongue).slice(head.length, -1);
  const first = where(a);
  return `${head}${first}${first.includes(",") ? "," : ""} ${and} ${where(b)}.`;
}

/** oneIsRu joins two sentences that two others, by their labels, are both the same: «Ола и Пия — лжецы.» */
function oneIsRu(
  s: SignsScene,
  knight: boolean,
  [a, b]: [string, string],
  both: boolean,
  tongue: Tongue,
): string {
  const and = both ? "и" : "или";
  const A = tongue.own(a);
  const B = tongue.own(b);
  if (lookOf(s) === "people") {
    if (isPrizeRule(s.rule)) {
      const say = both ? ["говорят правду", "лгут"] : ["говорит правду", "лжёт"];
      return `${A} ${and} ${B} ${say[knight ? 0 : 1]}.`;
    }
    const what = knight ? knightRu : liarRu;
    return `${A} ${and} ${B} — ${both ? what.pl : what.one}.`;
  }
  if (isList(s)) {
    const { one, pl } = sentenceRu;
    if (both) return `${capital(pl)} ${A} и ${B} ${rightRu(knight, true)}.`;
    return `${capital(one)} ${A} или ${one} ${B} ${rightRu(knight)}.`;
  }
  const spot = spotOf(s);
  if (s.rule === "gold") {
    if (knight) return `${capital(spot.at)} ${A} ${and} ${spot.at} ${B} золото.`;
    if (both) return `${capital(spot.noun.pl)} ${A} и ${B} пустые.`;
    return `${capital(spot.noun.one)} ${A} или ${spot.noun.one} ${B} ${goldOf(s).empty}.`;
  }
  const what = both ? (knight ? "верны" : "неверны") : right(knight);
  return `${both ? "Надписи" : "Надпись"} ${spot.on} ${A} ${and} ${spot.on} ${B} ${what}.`;
}

/** onePlaceRu joins two sentences of a race that share the racer or the place. */
function onePlaceRu(
  s: SignsScene,
  a: { place: number; of: string; not?: true },
  b: { place: number; of: string; not?: true },
  both: boolean,
  tongue: Tongue,
  i: number | undefined,
): string | undefined {
  if (a.not !== b.not) return undefined;
  const and = both ? "и" : "или";
  const at = (x: { place: number }) => `на ${ordinalsRu[x.place - 1]}`;
  const not = a.not ? "не " : "";
  if (a.of === b.of) {
    const who = isSpeaker(s, a.of, i) ? "Я" : tongue.own(a.of);
    return `${who} ${not}${at(a)} ${and} ${not}${at(b)} месте.`;
  }
  if (a.place !== b.place || isSpeaker(s, a.of, i) || isSpeaker(s, b.of, i)) return undefined;
  if (both !== (a.not === true)) return undefined;
  return `${capital(at(a))} месте ${not}${tongue.own(a.of)} ${and} ${not}${tongue.own(b.of)}.`;
}

/** joinedWordsRu words two sentences joined in Russian, as joinedWords does in English. */
function joinedWordsRu(
  s: SignsScene,
  [a, b]: [Sentence, Sentence],
  by: "and" | "or",
  tongue: Tongue,
  i: number | undefined,
): string {
  const both = by === "and";
  const and = both ? "и" : "или";
  let short: string | undefined;
  if ("prize" in a && "prize" in b) short = onePrizeRu(s, a, b, and, tongue);
  else if ("is" in a && "is" in b && a.is === b.is) {
    if (isLabel(a.of) && isLabel(b.of))
      short = oneIsRu(s, a.is === "knight", [a.of, b.of], both, tongue);
  } else if ("place" in a && "place" in b) short = onePlaceRu(s, a, b, both, tongue, i);
  if (short) return short;
  const second = wordsRu(s, b, tongue, i);
  // A sentence of the prize opens with the prize in Russian, never with a name, and «я» is small.
  const named = !("prize" in b) && opensWithName(s, b) && !second.startsWith("Я ");
  return `${wordsRu(s, a, tongue, i).slice(0, -1)}, ${and} ${named ? second : lowered(second)}`;
}

/** wordsRu words a statement in Russian, the way item i says it. */
export function wordsRu(s: SignsScene, says: Says, tongue: Tongue, i?: number): string {
  if ("prize" in says) return prizeWordsRu(s, says, tongue);
  if ("is" in says) return isWordsRu(s, says, tongue);
  if ("neighbours" in says) return neighbourWordsRu(s, says.neighbours);
  if ("place" in says) return placeWordsRu(s, says, tongue, i);
  const joined = joinedOf(says);
  if (joined) return joinedWordsRu(s, joined.two, joined.by, tongue, i);
  const count = says as { liars: number; least?: true } | { knights: number; least?: true };
  if ("liars" in count) return countWordsRu(s, count.liars, true, count.least);
  return countWordsRu(s, count.knights, false, count.least);
}

/** raceRuleRu words who tells the truth where racers are named too, as raceRule does. */
function raceRuleRu(rule: Rule): string {
  switch (rule) {
    case "one-true":
      return "Из тех, кто говорит, ровно один говорит правду.";
    case "one-false":
      return "Из тех, кто говорит, ровно один лжёт.";
    case "all-false":
      return "Все, кто говорит, лгут.";
    case "half-true":
      return "У каждого, кто говорит, две фразы: одна верна, другая нет.";
    default:
      return "Каждый, кто говорит, — рыцарь, который всегда говорит правду, или лжец, который всегда лжёт.";
  }
}

/** liarsRu words how many lie in Russian, where the scene tells it. */
function liarsRu(s: SignsScene): string {
  if (s.liars === undefined) return "";
  const k = s.liars === 1 ? "один" : s.liars;
  if (isList(s))
    return ` Неверных предложений среди них ровно ${s.liars === 1 ? "одно" : s.liars}.`;
  return s.racers ? ` Из тех, кто говорит, лжецов ровно ${k}.` : ` Лжецов среди них ровно ${k}.`;
}

function ruleRu(s: SignsScene, tongue: Tongue): string {
  const people = lookOf(s) === "people";
  if (isList(s)) return `Каждое предложение верно или неверно.${liarsRu(s)}`;
  if (s.racers) {
    const { racers, ...rest } = s;
    const names = listRu(racers.map((name) => tongue.own(name)));
    const race = `${names} заняли места с 1 по ${racers.length} в каком-то порядке.`;
    return `${race} ${people ? `${raceRuleRu(s.rule)}${liarsRu(s)}` : ruleRu(rest, tongue)}`;
  }
  const p = prizeRuOf(s, tongue);
  const hide =
    s.prize === undefined
      ? ""
      : people
        ? `У кого-то из них ${p.one}. `
        : `${spotOf(s).one} ${hiddenRu(p)} ${p.one}. `;
  switch (s.rule) {
    case "one-true":
      return `${hide}${people ? "Ровно один из них говорит правду." : "Ровно одна надпись верна."}`;
    case "one-false":
      return `${hide}${people ? "Ровно один из них лжёт." : "Ровно одна надпись неверна."}`;
    case "all-false":
      return `${hide}${people ? "Все они лгут." : "Все надписи неверны."}`;
    case "knights-liars":
      return `${hide}Каждый из них — рыцарь, который всегда говорит правду, или лжец, который всегда лжёт.${liarsRu(s)}`;
    case "half-true":
      return `${hide}${people ? "Каждый говорит две фразы" : "В каждой надписи две фразы"}: одна верна, другая нет.`;
    default:
      return goldOf(s).rule;
  }
}

/**
 * wrappedRu wraps Russian words as wrapped does, keeping a dash, a letter and a number off the start
 * of a line and a short preposition off the end of one; a run wider than a line lets its "не" or
 * "ни" go, for a word that does not fit is refused.
 */
function wrappedRu(words: string, width: number, size: number, whole = false): string[] {
  const bound = words
    .replaceAll(" — ", "\u00a0— ")
    .replace(/ (?=[A-Z0-9]{1,3}\b)/g, "\u00a0")
    .replace(/(?<=^|[ \u00a0])(в|во|у|с|за|на|над|под|из|от|не|ни) /giu, "$1\u00a0")
    .split(" ")
    .map((run) => (textWidth(run, size) > width ? run.replace(/^(не|ни)\u00a0/iu, "$1 ") : run))
    .join(" ");
  return wrapped(bound, width, size, whole).map((l) => l.replaceAll("\u00a0", " "));
}

function sayItemRu(s: SignsScene, item: SignsItem, tongue: Tongue): string {
  const label = tongue.own(item.label);
  if (lookOf(s) === "people") {
    const thing = wordOf(item.thing ?? "person.child", 1, tongue);
    return `${label} — ${thing}${item.fill ? ` на ${onRu(colorsRu[item.fill])} круге` : ""}`;
  }
  const b = spotOf(s);
  return `${b.noun.one} ${label}${item.fill ? `, ${agree(colorsRu[item.fill], b.noun)}` : ""}`;
}

function speakersRu(s: SignsScene): Noun {
  if (lookOf(s) !== "people") return spotOf(s).noun;
  const things = s.items.map((it) => it.thing ?? "person.child");
  if (things.every((t) => typeof t === "string" && t.startsWith("animal."))) return animalRu;
  if (things.every((t) => typeof t === "string" && t.startsWith("person."))) return personRu;
  return heroRu;
}

function sayLayoutRu(s: SignsScene, tongue: Tongue): string {
  const k = s.items.length;
  if (isList(s))
    return `На листе бумаги одно под другим ${counted(k, sentenceRu)} с номерами от 1 до ${k}.`;
  const head = counted(k, speakersRu(s));
  const items = s.items.map((it) => sayItemRu(s, it, tongue));
  if (layoutOf(s) === "ring")
    return `${head} стоят по кругу; по часовой стрелке, начиная сверху: ${items.join("; ")}.`;
  if (layoutOf(s) === "row") return `${head} стоят в ряд, слева направо: ${items.join("; ")}.`;
  const c = columnsOf(s);
  const rows = Math.ceil(k / c);
  const names =
    rows === 2 ? ["Верхний ряд", "Нижний ряд"] : ["Верхний ряд", "Средний ряд", "Нижний ряд"];
  const lines = names.map(
    (name, r) => `${name}, слева направо: ${items.slice(r * c, (r + 1) * c).join("; ")}.`,
  );
  return `${head} стоят в ${rows} ряда по ${c}. ${lines.join(" ")}`;
}

function describeRu(s: SignsScene, tongue: Tongue): string {
  const quoted = (says: readonly Says[], i?: number) => {
    const words = says.map((x) => wordsRu(s, x, tongue, i)).join(" ");
    return `«${words.replace(/\.$/, "")}».`;
  };
  const said = s.all
    ? [`Каждый говорит: ${quoted([s.all])}`]
    : s.items.map((item, i) => {
        const label = tongue.own(item.label);
        const words = quoted(statementsOf(s, i), i);
        if (isList(s)) return `${capital(sentenceRu.one)} ${label}: ${words}`;
        return lookOf(s) === "people"
          ? `${label} говорит: ${words}`
          : `${capital(spotOf(s).on)} ${label} надпись: ${words}`;
      });
  const out = [sayLayoutRu(s, tongue), ruleRu(s, tongue), ...said];
  if (usesSides(s))
    out.push(
      "Слева и справа — как на картинке. «Слева» и «справа» без «где-то» и «кто-то» — это ближайший сосед в том же ряду, а «где-то слева» и «у кого-то слева» — любой левее в том же ряду, «где-то справа» и «у кого-то справа» — любой правее.",
    );
  if (layoutOf(s) === "grid" && usesNeighbours(s))
    out.push(
      lookOf(s) === "people"
        ? "Соседи — те, у кого общая сторона."
        : `Соседние ${spotOf(s).noun.pl} — те, у которых общая сторона.`,
    );
  return out.join(" ");
}

// --- the kind ---------------------------------------------------------------------------

export const signs: Kind = {
  kind: "signs",
  members: [
    "kind",
    "look",
    "layout",
    "columns",
    "items",
    "all",
    "rule",
    "prize",
    "racers",
    "liars",
    "facts",
  ],
  languages: ["en", "ru"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    const before = problems.length;
    if (scene.look !== undefined) oneOf(scene.look, looks, "look", problems);
    if (scene.layout !== undefined) oneOf(scene.layout, layouts, "layout", problems);
    oneOf(scene.rule, rules, "rule", problems);
    if (problems.length > before) return;
    const s = scene as unknown as SignsScene;
    const look = lookOf(s);
    const layout = layoutOf(s);
    if (look === "list") {
      checkListed(scene, problems);
      if (problems.length > before) return;
    }
    const labels = checkItems(scene, problems);
    if (problems.length > before) return;
    const k = s.items.length;
    if (layout === "grid") {
      const mark = problems.length;
      int(scene.columns, "columns", problems, 2, mostColumns);
      if (problems.length === mark) {
        if (k % s.columns! !== 0)
          problems.push(`columns: ${k} items do not make full rows of ${s.columns}`);
        else if (k / s.columns! > mostRows || k / s.columns! < 2)
          problems.push(
            `columns: a grid has 2 or 3 rows; ${k} items in rows of ${s.columns} make ${k / s.columns!}`,
          );
      }
    } else if (scene.columns !== undefined) problems.push("columns: only a grid has columns");
    if (layout === "ring") {
      if (look !== "people") problems.push("layout: a ring is of people; use the look people");
      if (s.rule !== "knights-liars") problems.push("rule: a ring is of knights and liars");
      if (k < 3) problems.push("items: a ring has at least 3");
      if (s.all === undefined)
        problems.push("all: everyone round a ring says the same; give it in all");
    }
    if (s.rule === "gold" && look !== "boxes" && look !== "chests")
      problems.push("rule: gold is in boxes or chests");
    if (s.prize !== undefined) {
      checkThing(s.prize, "prize", problems);
      if (s.rule === "gold")
        problems.push("prize: the rule gold has gold for its prize; leave prize out");
      if (s.rule === "knights-liars" && look !== "people")
        problems.push(
          "prize: knights and liars are people; a prize with signs takes a rule of signs",
        );
    }
    if (s.racers !== undefined) checkRacers(scene, problems);
    if (s.liars !== undefined) {
      int(s.liars, "liars", problems, 1, k);
      if (s.rule !== "knights-liars")
        problems.push("liars: only the rule knights-liars has liars to count");
    }
    if (s.rule === "half-true") {
      if (k > pairsMost)
        problems.push(
          `items: under the rule half-true at most ${pairsMost} say two sentences each`,
        );
      if (s.all !== undefined)
        problems.push("all: under the rule half-true each says two sentences of its own");
    }
    if (problems.length > before) return;
    if (s.all !== undefined) {
      checkSays(s.all, "all", problems, { s, labels, i: undefined });
      s.items.forEach((item, i) => {
        if (item.says !== undefined)
          problems.push(`items[${i}].says: everyone says what all says; leave it out`);
      });
    } else
      s.items.forEach((item, i) => {
        if (item.says === undefined)
          problems.push(`items[${i}].says: give what it says, or give all`);
        else {
          const read = s.rule === "half-true" ? checkPair : checkSays;
          read(item.says, `items[${i}].says`, problems, { s, labels, i });
        }
      });
    if (problems.length > before) return;
    if (look !== "list") problems.push(...misfits(planOf(s)));
    if (problems.length > before) return;
    const all = worlds(s);
    if (all.length === 0)
      problems.push(
        "items: no way of telling truth from lies fits every statement and the rule; change one",
      );
    if (s.facts !== undefined) checkFacts(s, labels, all, problems);
  },
  draw(scene: Obj, pen: Pen) {
    return layout(scene as unknown as SignsScene, pen);
  },
  describe(scene: Obj, tongue: Tongue = english) {
    const s = scene as unknown as SignsScene;
    if (tongue.lang === "ru") return describeRu(s, tongue);
    const out = [sayLayout(s), ruleWords(s), ...sayStatements(s)];
    if (usesSides(s)) out.push(saySides(s));
    if (layoutOf(s) === "grid" && usesNeighbours(s))
      out.push(
        lookOf(s) === "people"
          ? "Neighbours are those who share a side."
          : `A ${nounOf(s)} next to another shares a side with it.`,
      );
    return out.join(" ");
  },
};

function sayWorld(s: SignsScene, w: World): string {
  if (s.rule === "half-true") return `the ${prizeWord(s)} in ${s.items[w.prize!]!.label}`;
  const liars = s.items.filter((_, i) => !w.truth[i]).map((it) => it.label);
  const where = w.prize === undefined ? "" : `the ${prizeWord(s)} in ${s.items[w.prize]!.label}, `;
  return `${where}${liars.length === 0 ? "no liars" : `liars ${listOf(liars)}`}`;
}

function checkFacts(
  s: SignsScene,
  labels: readonly string[],
  all: readonly World[],
  problems: Problems,
): void {
  const f = s.facts as unknown;
  if (!isObj(f)) {
    problems.push("facts: must hold prize, liars or both");
    return;
  }
  only(f, ["prize", "liars"], "facts", problems, "the facts");
  const before = problems.length;
  if (f.prize !== undefined) {
    if (s.prize === undefined) problems.push("facts.prize: there is no prize");
    else if (!labels.includes(f.prize as string))
      problems.push(`facts.prize: must be the label of an item: ${labels.join(", ")}`);
  }
  if (f.liars !== undefined && s.rule === "half-true")
    problems.push("facts.liars: under the rule half-true no one only lies");
  else if (f.liars !== undefined)
    list(f.liars, "facts.liars", problems, 0, labels.length).forEach((l, i) => {
      if (!labels.includes(l as string) || (f.liars as unknown[]).indexOf(l) !== i)
        problems.push(`facts.liars[${i}]: must be the label of an item, once`);
    });
  if (problems.length > before) return;
  const agree = (w: World) =>
    (f.prize === undefined || s.items[w.prize!]!.label === f.prize) &&
    (f.liars === undefined ||
      s.items.every((it, i) => w.truth[i] === !(f.liars as string[]).includes(it.label)));
  const fitting = all.filter((v) => agree(v));
  if (fitting.length === 0) {
    problems.push("facts: the statements and the rule do not allow them");
    return;
  }
  const other = all.find((w) => !agree(w));
  if (other) problems.push(`facts: the statements and the rule also allow ${sayWorld(s, other)}`);
}
