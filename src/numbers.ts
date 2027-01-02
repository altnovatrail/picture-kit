// How a number is written in a picture and in its words. A scene writes its numbers one way in every
// language — "1.5", "-3" —, so that a solver reads one scene; the picture writes them as its language
// does: "−3" with a true minus sign in both, and "1,5" with a decimal comma in Russian.

import { commas, listRu, percentRu } from "./ru.ts";

/** A hyphen before a number, a letter or a bracket that nothing it could join stands right before: a minus. */
const before = /(?<![\p{L}\p{N}.,)\]°%?²³-])-(?=\d|\?|\(|\p{L}(?!\p{L}))/gu;
/**
 * A hyphen with a space after it, and one before it or nothing: a minus between two terms, or before
 * the first. A hyphen that is the whole text is the sign on a card.
 */
const between = /(?<=^|\S )-(?= \S)|^-$/gu;
/** A unit after a number, in either language, is no word. */
const units = /(?<=\d ?)(?:kg|km|cm|mm|dm|ml|min|кг|км|см|мм|дм|мл|мин)(?![\p{L}\p{N}])/gu;
/**
 * Two letters in a row, one of them small, make a word, and so do three capitals; two capitals are a
 * segment, AB. A text with a word in it may hold a dash between spaces.
 */
const word = /\p{L}{3}|\p{Ll}\p{L}|\p{L}\p{Ll}/u;
/** A comma between two numbers of a text. */
const parting = /(?<=[\d?%]), (?=[−(]?[\d?])/g;

/**
 * numbersIn writes a number, or every number of a text, as a picture in the language does: "-3" as
 * "−3", "5 - 2b" as "5 − 2b", "-" alone as "−", and in Russian "1.5" as "1,5", "12.5%" as "12,5 %" and "1.5, 2" as
 * "1,5; 2". A hyphen that joins — "A-3", "3-4", "x-ray" — stays one, so a difference is written with
 * spaces.
 */
export function numbersIn(value: number | string, lang: "en" | "ru"): string {
  const text = String(value);
  const signed = (
    word.test(text.replace(units, "")) && !isExpression(text) ? text : text.replace(between, "−")
  ).replace(before, "−");
  if (lang === "en") return signed;
  const written = percentRu(signed);
  const decimal = /\d,\d/;
  return decimal.test(written) && !decimal.test(signed) ? written.replace(parting, "; ") : written;
}

/** listNumbers joins written numbers, a semicolon between them where one has a decimal comma: "0,5; 1 и 1,5". */
export function listNumbers(items: readonly string[], lang: "en" | "ru"): string {
  if (lang === "ru") return listRu(items);
  return items.length < 2 ? (items[0] ?? "") : `${commas(items.slice(0, -1))} and ${items.at(-1)!}`;
}

/** A term of an expression: a number, a letter or both, a power after either — "5", "2b", "ab", "x²". */
const term = "(?=[0-9a-z])(?:\\d+(?:\\.\\d+)?)?[a-z]{0,2}[⁰¹²³⁴⁵⁶⁷⁸⁹]*";
const expression = new RegExp(`^[-−]?${term}(?: [-−+·:×] ${term})*$`, "u");
/** A number with the letter of a unit: "5m" alone is a measure whose space is left out. */
const measure = /^\d+(?:\.\d+)?[ghlmpst]$/;
/** Two letters that end a place, "2nd", or are a unit, "5ft", and no product of two unknowns. */
const ending = /(?<![a-z])(?:st|nd|rd|th|[ckmd]m|[km]g|[cdm]l|ft|in|yd|mi|lb|oz|hr|am|pm)(?![a-z])/;

/**
 * isExpression tells an expression with a letter — "x", "2b", "5 + 2b", "3ab" — from a number, a
 * measure, a place and a word; two letters alone, "ab", may be a word, and "5m" alone is a measure,
 * where "5 + 2m" is an expression.
 */
export function isExpression(text: string): boolean {
  if (!/[a-z]/.test(text) || /^[a-z]{2}$/.test(text)) return false;
  return !measure.test(text) && !ending.test(text) && expression.test(text);
}

/** pointIn writes a place by its two numbers: "(0.5, −1)", in Russian "(0,5; −1)". */
export function pointIn([x, y]: readonly [number, number], lang: "en" | "ru"): string {
  const both = [numbersIn(x, lang), numbersIn(y, lang)];
  return `(${both.join(both.some((v) => v.includes(",")) ? "; " : ", ")})`;
}
