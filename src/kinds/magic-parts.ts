import { numbersIn } from "../numbers.ts";
import type { Pen } from "../pen.ts";
import { textWidth } from "../pen.ts";
import { int, isObj, only, type Problems } from "../read.ts";
import { colorsRu } from "../ru.ts";
import {
  type ColorName,
  colorNames,
  colors,
  ink,
  isColor,
  outline,
  soft,
  textOn,
} from "../style.ts";
import { checkThing, drawThing, type Thing, wordOf } from "../things.ts";

// The parts that the figures of numbers share — the slots of a magic figure
// and the bricks of a pyramid hold entries; a number beside a line of a
// figure is a tag; the numbers to place are cards.

/** A plain entry: a number, or a short text such as a letter. */
export type Plain = number | string;
/** An entry with a fill: one of a value, a thing and ask, or none for an empty place. */
export type EntryObj = { value?: Plain; thing?: Thing; ask?: true; fill?: ColorName };
/**
 * An entry is what stands in a place of a figure: a number, a short text,
 * null (or "") for an empty place, {"ask": true} for the place the question
 * asks about, or an object with a fill of the palette and at most one of
 * value, thing and ask.
 */
export type Entry = Plain | null | EntryObj;
export type EntryLimits = { biggest: number; chars: number };

/** Content is an entry as the picture draws it. */
export type Content = { text?: string; thing?: Thing; ask?: true; fill?: ColorName };

function expected(limits: EntryLimits): string {
  return `a whole number from 0 to ${limits.biggest}, a text of at most ${limits.chars} characters, null for an empty place, {"ask": true}, or an object with a fill and one of value, thing and ask`;
}

function checkPlain(value: unknown, path: string, problems: Problems, limits: EntryLimits): void {
  if (typeof value === "number") {
    int(value, path, problems, 0, limits.biggest);
    return;
  }
  if (typeof value !== "string") {
    problems.push(`${path}: must be ${expected(limits)}`);
    return;
  }
  if (value.trim() === "?") {
    problems.push(`${path}: write {"ask": true} for the place the question asks`);
    return;
  }
  if (value !== value.trim()) problems.push(`${path}: no spaces before or after the text`);
  if ([...value].length > limits.chars)
    problems.push(`${path}: at most ${limits.chars} characters`);
}

/** checkEntry records what is wrong with an entry at a path. */
export function checkEntry(
  value: unknown,
  path: string,
  problems: Problems,
  limits: EntryLimits,
): void {
  if (value === null || value === "") return;
  if (typeof value === "number" || typeof value === "string") {
    checkPlain(value, path, problems, limits);
    return;
  }
  if (!isObj(value)) {
    problems.push(`${path}: must be ${expected(limits)}`);
    return;
  }
  only(value, ["value", "thing", "ask", "fill"], path, problems);
  const contents = ["value", "thing", "ask"].filter((m) => value[m] !== undefined);
  if (contents.length > 1)
    problems.push(`${path}: holds one of value, thing and ask, not ${contents.join(" and ")}`);
  if (value.value !== undefined && value.value !== null && value.value !== "")
    checkPlain(value.value, `${path}.value`, problems, limits);
  if (value.thing !== undefined) {
    const t = value.thing;
    if (typeof t === "string" || (isObj(t) && ("ball" in t || "shape" in t)))
      checkThing(t, `${path}.thing`, problems);
    else problems.push(`${path}.thing: must be an object id, a ball or a shape`);
  }
  if (value.ask !== undefined && value.ask !== true) problems.push(`${path}.ask: must be true`);
  if (value.fill !== undefined && !isColor(value.fill))
    problems.push(`${path}.fill: must be a colour: ${colorNames.join(", ")}`);
}

/** contentOf is what a checked entry draws. */
export function contentOf(entry: Entry): Content {
  if (entry === null || entry === "") return {};
  if (typeof entry === "number") return { text: String(entry) };
  if (typeof entry === "string") return { text: entry };
  const out: Content = {};
  if (entry.value !== undefined && entry.value !== null && entry.value !== "")
    out.text = String(entry.value);
  if (entry.thing !== undefined) out.thing = entry.thing;
  if (entry.ask === true) out.ask = true;
  if (entry.fill !== undefined) out.fill = entry.fill;
  return out;
}

/** numberOf is the number an entry shows, if it shows one. */
export function numberOf(entry: Entry): number | undefined {
  const text = contentOf(entry).text;
  return text !== undefined && /^\d+$/.test(text) ? Number(text) : undefined;
}

/** A number as a picture writes it: with its minus and its decimal point or comma. */
const number = /^−?\d+(?:[.,]\d+)?$/;

/** sayText says a text: a number as it is, anything else in quotes. */
export function sayText(text: string): string {
  return number.test(text) ? text : `"${text}"`;
}

/** sayEntry says an entry for the words of a picture: "5", "\"A\"", "?", "empty", "pear on yellow". */
export function sayEntry(entry: Entry): string {
  const c = contentOf(entry);
  const what = c.ask
    ? "?"
    : c.text !== undefined
      ? sayText(numbersIn(c.text, "en"))
      : c.thing !== undefined
        ? wordOf(c.thing)
        : undefined;
  if (c.fill) return what ? `${what} on ${colors[c.fill].word}` : `empty ${colors[c.fill].word}`;
  return what ?? "empty";
}

/** sayTextRu says a text in Russian: a number as it is, anything else in Russian quotes. */
export function sayTextRu(text: string): string {
  return number.test(text) ? text : `«${text}»`;
}

/**
 * onColourRu says "on a colour" in Russian, the adjective in the prepositional case: "на жёлтом
 * фоне", "на синем фоне".
 */
export function onColourRu(color: ColorName): string {
  const m = colorsRu[color].m;
  return `на ${m.slice(0, -2)}${m.endsWith("ий") ? "ем" : "ом"} фоне`;
}

/** sayEntryRu says an entry in Russian: "5", "«A»", "?", "пусто", "груша на жёлтом фоне". */
export function sayEntryRu(entry: Entry): string {
  const c = contentOf(entry);
  const what = c.ask
    ? "?"
    : c.text !== undefined
      ? sayTextRu(numbersIn(c.text, "ru"))
      : c.thing !== undefined
        ? wordOf(c.thing, 1, "ru")
        : undefined;
  if (c.fill) return `${what ?? "пусто"} ${onColourRu(c.fill)}`;
  return what ?? "пусто";
}

/** fillOf is the fill of an entry's place, white unless it names one. */
export function fillOf(entry: Entry, base: ColorName = "white"): ColorName {
  return contentOf(entry).fill ?? base;
}

/** textSize is the size of a label of so many characters in a place size pixels across. */
export function textSize(chars: number, size: number): number {
  return size * (chars <= 2 ? 0.5 : chars === 3 ? 0.4 : chars === 4 ? 0.33 : 0.27);
}

/**
 * drawContent draws what stands in a place, centred at cx, cy, the place
 * size pixels across; its outline is the caller's. In a dashed place, a
 * question is a bare "?"; elsewhere it is the dashed circle with "?". A text
 * takes the size options.text gives, or one that fits the place.
 */
export function drawContent(
  pen: Pen,
  entry: Entry,
  cx: number,
  cy: number,
  size: number,
  options: { base?: ColorName; dashed?: boolean; text?: number } = {},
): void {
  const c = contentOf(entry);
  const fill = c.fill ?? options.base ?? "white";
  if (c.ask) {
    if (options.dashed) pen.text(cx, cy, "?", { size: size * 0.56, fill: textOn(fill) });
    else drawThing(pen, { ask: true }, cx, cy, size * 0.8);
    return;
  }
  if (c.thing !== undefined) {
    drawThing(pen, c.thing, cx, cy, size * 0.8);
    return;
  }
  if (c.text !== undefined)
    pen.text(cx, cy, numbersIn(c.text, pen.tongue.lang), {
      size: options.text ?? textSize([...c.text].length, size),
      fill: textOn(fill),
    });
}

export const tagHeight = 32;
const tagText = 19;
const tightText = 14;

/** tagWidth is how wide the tag of a text is; a tight one of up to five digits is no wider than a cell. */
export function tagWidth(text: string, tight = false): number {
  return Math.max(42, tight ? textWidth(text, tightText) + 11 : textWidth(text, tagText) + 22);
}

/** drawTag draws a number beside a line: a soft pill with the number, centred at cx, cy. */
export function drawTag(pen: Pen, cx: number, cy: number, text: string, tight = false): void {
  const w = tagWidth(text, tight);
  pen.el("rect", {
    class: "tag",
    x: cx - w / 2,
    y: cy - tagHeight / 2,
    width: w,
    height: tagHeight,
    rx: tagHeight / 2,
    fill: soft,
    stroke: ink,
    "stroke-width": 2,
  });
  pen.text(cx, cy, text, { size: tight ? tightText : tagText });
}

/** A card of the numbers to place is so many pixels across and high. */
export const cardWidth = 40;
/** The width of a card with a number of four digits or more. */
export const cardWidthLong = 50;
export const cardHeight = 48;

/** drawCard draws a card with a number or a short text, centred at cx, cy. */
export function drawCard(pen: Pen, cx: number, cy: number, text: string, width = cardWidth): void {
  pen.el("rect", {
    class: "card",
    x: cx - width / 2,
    y: cy - cardHeight / 2,
    width,
    height: cardHeight,
    rx: 6,
    fill: soft,
    stroke: ink,
    "stroke-width": outline,
  });
  pen.text(cx, cy, text, { size: textSize([...text].length, 46) });
}

/** ordinal writes 1st, 2nd, 3rd, 4th … */
export function ordinal(k: number): string {
  const tail = k % 100 >= 11 && k % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][k % 10] ?? "th");
  return `${k}${tail}`;
}

/** sayList joins words with commas and a final "and". */
export function sayList(words: readonly string[]): string {
  if (words.length <= 1) return words.join("");
  return `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
}

/** plural writes "1 circle", "3 circles". */
export function plural(k: number, word: string, words = `${word}s`): string {
  return `${k} ${k === 1 ? word : words}`;
}
