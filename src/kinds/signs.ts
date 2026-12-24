import { SceneError } from "../error.ts";
import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, nameOf, narrowWide, type Tongue } from "../lang.ts";
import { type Pen, textWidth } from "../pen.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems, text } from "../read.ts";
import { type Adjective, agree, colorsRu, counted, type Noun, noun, plural } from "../ru.ts";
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
 * neighbours are, how many of them lie. The rule says how truth goes: exactly
 * one sign is true, exactly one is false, every sign is false; knights always
 * tell the truth and liars always lie; a chest with gold has a true sign and
 * an empty one a false sign. A ring has one statement that everyone says.
 * A scene may carry facts, who is who and where the prize is, and the check
 * proves the signs and the rule allow them and nothing else.
 *
 * Left and right are as the picture shows them; "the one left of me" is the
 * next one in the row, "somewhere to the left" and "someone to the left of me"
 * any one before it in the row; above and below are the next one in the column;
 * neighbours share a side, or stand next to each other round the ring.
 */
export const looks = ["boxes", "chests", "doors", "burrows", "people"] as const;
export type Look = (typeof looks)[number];
export const layouts = ["row", "grid", "ring"] as const;
export type Layout = (typeof layouts)[number];
export const rules = ["one-true", "one-false", "all-false", "knights-liars", "gold"] as const;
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

/** Says is a statement: where the prize is, what another is, what the neighbours are, or a count. */
export type Says =
  | { prize: Exclude<Where, "in" | "not-in"> }
  | { prize: "in" | "not-in"; at: string }
  | { is: "liar" | "knight"; of: string }
  | { neighbours: Group }
  | { liars: number }
  | { knights: number };

export type SignsItem = { label: string; thing?: Thing; fill?: ColorName; says?: Says };
export type SignsScene = {
  kind: "signs";
  look?: Look;
  layout?: Layout;
  columns?: number;
  items: SignsItem[];
  all?: Says;
  rule: Rule;
  prize?: Thing;
  facts?: { prize?: string; liars?: string[] };
};

/**
 * World is one way things may stand: where the prize is, as an index of the
 * items, and for each item whether it tells the truth — a knight, a true
 * sign, a chest with gold.
 */
export type World = { prize: number | undefined; truth: boolean[] };

const mostIn = { row: 6, grid: 12, ring: 12 } as const;
const mostColumns = 4;
const mostRows = 3;
const labelMost = 3;
const wide = 616;
const itemTall = 60;
const peopleSize = 52;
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
};

const lookOf = (s: SignsScene): Look => s.look ?? "boxes";
const layoutOf = (s: SignsScene): Layout => s.layout ?? "row";
const isPrizeRule = (r: Rule) => r === "one-true" || r === "one-false" || r === "all-false";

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
  if ("liars" in says) return w.truth.length - knights === says.liars;
  return knights === says.knights;
}

/** saysOf is what item i says: its own statement, or the one everyone says. */
export function saysOf(s: SignsScene, i: number): Says {
  return s.all ?? s.items[i]!.says!;
}

/** fits tells whether a world agrees with every statement and the rule. */
export function fits(s: SignsScene, w: World): boolean {
  const k = s.items.length;
  for (let i = 0; i < k; i++) if (holds(s, i, saysOf(s, i), w) !== w.truth[i]) return false;
  const knights = w.truth.filter((v) => v).length;
  if (s.rule === "one-true") return knights === 1;
  if (s.rule === "one-false") return knights === k - 1;
  if (s.rule === "all-false") return knights === 0;
  return true;
}

/**
 * worlds lists every world that fits the statements and the rule: each place
 * of the prize, if there is one, with each way of telling truth and lies —
 * at most 12 items, so at most 12 × 4096 to try.
 */
export function worlds(s: SignsScene): World[] {
  const k = s.items.length;
  const prizes = s.prize === undefined ? [undefined] : s.items.map((_, i) => i);
  const out: World[] = [];
  for (const prize of prizes)
    for (let mask = 0; mask < 1 << k; mask++) {
      const w = { prize, truth: s.items.map((_, i) => (mask & (1 << i)) !== 0) };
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

function countWords(s: SignsScene, k: number, liars: boolean): string {
  const people = lookOf(s) === "people";
  const one = k === 1;
  if (people) {
    if (k === 0) return liars ? "None of us is a liar." : "None of us is a knight.";
    return `Exactly ${k} of us ${one ? "is" : "are"} ${liars ? (one ? "a liar" : "liars") : one ? "a knight" : "knights"}.`;
  }
  if (s.rule === "gold") {
    const nn = nounOf(s, !one);
    if (k === 0) return liars ? `No ${nounOf(s)} is empty.` : `No ${nounOf(s)} holds gold.`;
    return `Exactly ${k} ${nn} ${liars ? (one ? "is empty" : "are empty") : one ? "holds gold" : "hold gold"}.`;
  }
  if (k === 0) return liars ? "None of these signs is false." : "None of these signs is true.";
  return `Exactly ${k} of these signs ${one ? "is" : "are"} ${liars ? "false" : "true"}.`;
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

/** wordsOf words a statement the way its item says it, as the picture writes it. */
export function wordsOf(s: SignsScene, says: Says): string {
  if ("prize" in says) return prizeWords(s, says);
  if ("is" in says) return isWords(s, says);
  if ("neighbours" in says) return neighbourWords(s, says.neighbours);
  if ("liars" in says) return countWords(s, says.liars, true);
  return countWords(s, says.knights, false);
}

/** ruleWords words the rule, and where the prize is hidden. */
function ruleWords(s: SignsScene): string {
  const people = lookOf(s) === "people";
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
      return `${hide}Each is a knight, who always tells the truth, or a liar, who always lies.`;
    default:
      return `A ${nounOf(s)} with gold has a true sign; an empty one has a false sign.`;
  }
}

// --- reading ----------------------------------------------------------------------------

type Ctx = { s: SignsScene; labels: string[]; i: number | undefined };

function checkSays(value: unknown, path: string, problems: Problems, ctx: Ctx): void {
  const { s, labels, i } = ctx;
  const layout = layoutOf(s);
  if (!isObj(value)) {
    problems.push(
      `${path}: must be a statement, as {"prize": "here"} or {"is": "liar", "of": "B"}`,
    );
    return;
  }
  const heads = ["prize", "is", "neighbours", "liars", "knights"].filter(
    (h) => value[h] !== undefined,
  );
  if (heads.length !== 1) {
    problems.push(`${path}: must hold one of prize, is, neighbours, liars or knights`);
    return;
  }
  const head = heads[0]!;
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
        problems.push(`${path}.of: must be a label or one of ${places.join(", ")}`);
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
    default:
      only(value, [head], path, problems, "a statement of a count");
      int(value[head], `${path}.${head}`, problems, 0, s.items.length);
  }
}

function checkItems(scene: Obj, problems: Problems): string[] {
  const s = scene as unknown as SignsScene;
  const people = lookOf(s) === "people";
  const labels: string[] = [];
  list(scene.items, "items", problems, 2, mostIn[layoutOf(s)]).forEach((item, i) => {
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
 * Plan is the picture laid out: each column's width, the lines of every sign, the banner's lines.
 * boards is how wide each sign's place is and where its middle stands, from the left of the items.
 */
type Plan = {
  setting: Setting;
  staggered: boolean;
  boards: { w: number; x: number }[];
  cell: number;
  columns: number;
  rows: number;
  signs: string[][];
  plates: number[];
  banner: string[];
  width: number;
  ring?: { r: number; card: string[]; labelR: number };
};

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
    plans.slice(0, closeSettings).find((plan) => !plan.signs.some(isLonely)) ??
    plans[0] ??
    planIn(s, tongue, wideSetting)
  );
}

/** planIn lays the picture out in a look. */
function planIn(s: SignsScene, tongue: Tongue, setting: Setting): Plan {
  const ru = tongue.lang === "ru";
  const say = (x: Says) => (ru ? wordsRu(s, x, tongue) : wordsOf(s, x));
  const wrap = ru ? wrappedRu : wrapped;
  const rule = ru ? ruleRu(s, tongue) : ruleWords(s);
  const layout = layoutOf(s);
  const k = s.items.length;
  const prizeRoom = s.prize === undefined ? 0 : 44;
  if (layout === "ring") {
    const r = Math.max(150, (k * 78) / (2 * Math.PI));
    const labelR = r + peopleSize / 2 + 18;
    // The card in the middle keeps its corners clear of the people: as wide as three lines let it.
    const room = r - peopleSize / 2 - 10;
    const card = wrap(say(s.all!), 2 * Math.sqrt(room ** 2 - 47 ** 2) - 24, 15);
    const sides = s.items.map(
      (item, i) => nameAt(r, labelR, ringAngle(i, k), tongue.own(item.label)).side,
    );
    const width = 2 * Math.max(labelR + 14, ...sides);
    const banner = wrap(rule, width - 24 - prizeRoom, setting.banner);
    return {
      setting,
      staggered: false,
      boards: [],
      cell: 0,
      columns: 1,
      rows: 1,
      signs: [],
      plates: [],
      banner,
      width,
      ring: { r, card, labelR },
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
    wrap(say(saysOf(s, i)), boards[i]!.w - 26, setting.sign, whole),
  );
  const lineOf = (i: number) => (staggered ? i % 2 : Math.floor(i / columns));
  const plates = Array.from({ length: staggered ? 2 : rows }, (_, r) =>
    Math.max(...signs.filter((_l, i) => lineOf(i) === r).map((l) => l.length)),
  );
  const width = Math.max(cell * columns, 300);
  const banner = wrap(rule, width - 24 - prizeRoom, setting.banner);
  return { setting, staggered, boards, cell, columns, rows, signs, plates, banner, width };
}

/** misfits lists the signs whose words do not fit their board. */
function misfits(plan: Plan): string[] {
  const out: string[] = [];
  plan.signs.forEach((lines, i) => {
    const widest = Math.max(...lines.map((l) => textWidth(l, plan.setting.sign)));
    const { w } = plan.boards[i]!;
    if (lines.length > plan.setting.lines || widest > w - 26)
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

const cardWidth = (card: readonly string[], head: string) =>
  Math.max(textWidth(head, 14), ...card.map((l) => textWidth(l, 15))) + 24;
const cardHeight = (card: readonly string[]) => card.length * 20 + 34;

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
 * drawPlate draws a sign's board with its lines, its top left at x, top, and its post to the item at
 * to, or a bubble's tail for people: to.y is under a sign that stands over its item, over one that
 * stands under it.
 */
function drawPlate(
  pen: Pen,
  lines: readonly string[],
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
  const first = top + (h - (lines.length - 1) * setting.gap) / 2;
  lines.forEach((l, j) => {
    pen.text(x + w / 2, first + j * setting.gap, l, { size: setting.sign, weight: 600 });
  });
  pen.add("</g>");
}

function drawBanner(pen: Pen, s: SignsScene, plan: Plan): number {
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

function layout(s: SignsScene, pen: Pen): { width: number; height: number } {
  const tongue = pen.tongue;
  const plan = planOf(s, tongue);
  // A sign's words in another language may not fit the board their English fitted.
  const misfit = tongue.lang === "en" ? [] : misfits(plan);
  if (misfit.length > 0) throw new SceneError(misfit);
  const head = tongue.lang === "ru" ? "Каждый говорит:" : "Each one says:";
  const y0 = drawBanner(pen, s, plan);
  const people = lookOf(s) === "people";
  if (plan.ring) {
    const { r, card, labelR } = plan.ring;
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
    const ch = cardHeight(card);
    const cw = cardWidth(card, head);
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
      size: 14,
      weight: 500,
      fill: colors.gray.dark,
    });
    card.forEach((l, j) => {
      pen.text(cx, cy - ch / 2 + 36 + j * 20, l, { size: 15, weight: 600 });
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

function sayStatements(s: SignsScene): string[] {
  if (s.all) return [`Each one says: "${wordsOf(s, s.all)}"`];
  return s.items.map((item) =>
    lookOf(s) === "people"
      ? `${item.label} says: "${wordsOf(s, item.says!)}"`
      : `The sign on ${itemName(s, item.label)} says: "${wordsOf(s, item.says!)}"`,
  );
}

function usesNeighbours(s: SignsScene): boolean {
  const all = s.all ? [s.all] : s.items.map((it) => it.says!);
  return all.some((x) => "neighbours" in x || ("prize" in x && x.prize === "next"));
}

function usesSides(s: SignsScene): boolean {
  const all = s.all ? [s.all] : s.items.map((it) => it.says!);
  return all.some(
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
  const all = s.all ? [s.all] : s.items.map((it) => it.says!);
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
const spotsRu: Record<Exclude<Look, "people">, SpotRu> = {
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
const heroRu = noun("m", "герой", "героя", "героев", "герои");
const hiddenRu = { m: "спрятан", f: "спрятана", n: "спрятано" } as const;

const spotOf = (s: SignsScene) => spotsRu[lookOf(s) as Exclude<Look, "people">];
const goldOf = (s: SignsScene) => goldRu[lookOf(s) as "boxes" | "chests"];
const prizeRuOf = (s: SignsScene, tongue: Tongue) =>
  s.prize === undefined ? prizeNounRu : thingNoun(s.prize, tongue);
const right = (yes: boolean) => (yes ? "верна" : "неверна");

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

function countWordsRu(s: SignsScene, k: number, liars: boolean): string {
  if (lookOf(s) === "people") {
    if (k === 0) return `Среди нас нет ${liars ? liarRu.many : knightRu.many}.`;
    return `Среди нас ровно ${counted(k, liars ? liarRu : knightRu)}.`;
  }
  if (s.rule === "gold") {
    const b = spotOf(s);
    const g = goldOf(s);
    if (k === 0) return liars ? `Пустых ${b.noun.many} нет.` : `${g.none} нет золота.`;
    return liars
      ? `Ровно ${counted(k, b.noun)} ${plural(k, g.empty, "пустые", "пустые")}.`
      : `Золото ровно в ${k} ${plural(k, g.inOne, g.inMany, g.inMany)}.`;
  }
  if (k === 0) return `Среди этих надписей нет ${liars ? "неверных" : "верных"}.`;
  const yes = plural(k, right(!liars), `${liars ? "не" : ""}верны`, `${liars ? "не" : ""}верны`);
  return `Ровно ${k} из этих надписей ${yes}.`;
}

/** wordsRu words a statement in Russian, the way its item says it. */
export function wordsRu(s: SignsScene, says: Says, tongue: Tongue): string {
  if ("prize" in says) return prizeWordsRu(s, says, tongue);
  if ("is" in says) return isWordsRu(s, says, tongue);
  if ("neighbours" in says) return neighbourWordsRu(s, says.neighbours);
  if ("liars" in says) return countWordsRu(s, says.liars, true);
  return countWordsRu(s, says.knights, false);
}

function ruleRu(s: SignsScene, tongue: Tongue): string {
  const people = lookOf(s) === "people";
  const p = prizeRuOf(s, tongue);
  const hide =
    s.prize === undefined
      ? ""
      : people
        ? `У кого-то из них ${p.one}. `
        : `${spotOf(s).one} ${hiddenRu[p.g]} ${p.one}. `;
  switch (s.rule) {
    case "one-true":
      return `${hide}${people ? "Ровно один из них говорит правду." : "Ровно одна надпись верна."}`;
    case "one-false":
      return `${hide}${people ? "Ровно один из них лжёт." : "Ровно одна надпись неверна."}`;
    case "all-false":
      return `${hide}${people ? "Все они лгут." : "Все надписи неверны."}`;
    case "knights-liars":
      return `${hide}Каждый из них — рыцарь, который всегда говорит правду, или лжец, который всегда лжёт.`;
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
  const quoted = (says: Says) => `«${wordsRu(s, says, tongue).replace(/\.$/, "")}».`;
  const said = s.all
    ? [`Каждый говорит: ${quoted(s.all)}`]
    : s.items.map((item) =>
        lookOf(s) === "people"
          ? `${tongue.own(item.label)} говорит: ${quoted(item.says!)}`
          : `${capital(spotOf(s).on)} ${tongue.own(item.label)} надпись: ${quoted(item.says!)}`,
      );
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
  members: ["kind", "look", "layout", "columns", "items", "all", "rule", "prize", "facts"],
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
        else checkSays(item.says, `items[${i}].says`, problems, { s, labels, i });
      });
    if (problems.length > before) return;
    problems.push(...misfits(planOf(s)));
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
  if (f.liars !== undefined)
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
