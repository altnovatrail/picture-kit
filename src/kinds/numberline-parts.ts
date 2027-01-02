// Exact numbers as a scene writes them and as a picture shows them: whole numbers, decimals,
// fractions and mixed numbers, negative or not, kept as fractions in lowest terms so that no
// rounding ever enters what a picture says. The number line and the charts of parts share them.

import type { Lang } from "../lang.ts";
import { numbersIn } from "../numbers.ts";
import { type Pen, textWidth } from "../pen.ts";
import { ink } from "../style.ts";
import { n } from "../svg.ts";
import { frac, minus } from "./round.ts";

/** Num is an exact number, p over q in lowest terms, q positive. */
export type Num = ReturnType<typeof frac>;

/** How a number that is not whole is written: 5/4, 1 1/4 or 1.25. */
export const writings = ["fraction", "mixed", "decimal"] as const;
export type Writing = (typeof writings)[number];

/** The largest numerator or denominator a scene writes, so that sums of them stay exact. */
const largest = 100_000;

const shape = /^([-−]?)(?:(\d+) (\d+)\/(\d+)|(\d+)\/(\d+)|(\d+)(?:\.(\d{1,4}))?)$/;

/**
 * readNum reads a number as a scene writes it — "3", "-2", "0.25", "3/4",
 * "-1 1/2" —, or undefined when the text is none of these, a part is larger
 * than 100 000, a denominator is 0 or a mixed number's fraction is 0 or
 * not less than 1.
 */
export function readNum(text: string): Num | undefined {
  const m = shape.exec(text);
  if (!m) return undefined;
  const sign = m[1] ? -1 : 1;
  const parts = m.slice(2).map((v) => (v === undefined ? undefined : Number(v)));
  const [w, a, b, c, d, whole, decimals] = parts;
  if (parts.some((v) => v !== undefined && v > largest)) return undefined;
  if (w !== undefined) {
    if (a === 0 || a! >= b!) return undefined;
    return frac(sign * (w * b! + a!), b!);
  }
  if (c !== undefined) return d === 0 ? undefined : frac(sign * c, d!);
  const places = m[8]?.length ?? 0;
  return frac(sign * (whole! * 10 ** places + (decimals ?? 0)), 10 ** places);
}

/** compare tells whether a is less than b (negative), equal (0) or greater (positive). */
export function compare(a: Num, b: Num): number {
  return minus(a, b).p;
}

/** sameNum tells whether two numbers are equal. */
export function sameNum(a: Num, b: Num): boolean {
  return a.p === b.p && a.q === b.q;
}

/** places is how many decimal places a number needs, or undefined when its decimal never ends. */
export function places(a: Num): number | undefined {
  let q = a.q;
  let twos = 0;
  let fives = 0;
  while (q % 2 === 0) {
    q /= 2;
    twos++;
  }
  while (q % 5 === 0) {
    q /= 5;
    fives++;
  }
  return q === 1 ? Math.max(twos, fives) : undefined;
}

/** decimalOf writes a number as a decimal, "-1.25", or undefined when it needs more than most places. */
export function decimalOf(a: Num, most = 4): string | undefined {
  const k = places(a);
  if (k === undefined || k > most) return undefined;
  const scaled = Math.abs(a.p) * (10 ** k / a.q);
  const digits = String(Math.round(scaled)).padStart(k + 1, "0");
  const body = k === 0 ? digits : `${digits.slice(0, -k)}.${digits.slice(-k)}`;
  return `${a.p < 0 ? "-" : ""}${body}`;
}

/** Pieces are the parts of a written number: its sign, its whole part and its fraction. */
export type Pieces = { sign: string; whole: string; top: string; bottom: string };

/**
 * piecesOf splits a number into what is written: a sign — "−" before a
 * negative number, and "+" before a positive one when signed —, a whole part
 * and a fraction, by the writing, a decimal as the language writes it. A decimal that would need more
 * than four places is written as a fraction.
 */
export function piecesOf(a: Num, writing: Writing, signed = false, lang: Lang = "en"): Pieces {
  const sign = a.p < 0 ? "−" : signed && a.p > 0 ? "+" : "";
  const p = Math.abs(a.p);
  if (a.q === 1) return { sign, whole: String(p), top: "", bottom: "" };
  if (writing === "decimal") {
    const d = decimalOf({ p, q: a.q });
    if (d !== undefined) return { sign, whole: numbersIn(d, lang), top: "", bottom: "" };
  }
  if (writing === "mixed" && p > a.q)
    return {
      sign,
      whole: String(Math.floor(p / a.q)),
      top: String(p % a.q),
      bottom: String(a.q),
    };
  return { sign, whole: "", top: String(p), bottom: String(a.q) };
}

/** numText writes a number as a scene and a solver's answer do, in every language: "-1 1/4", "1.25", "+3/4" when signed. */
export const numText = (a: Num, writing: Writing, signed = false): string =>
  sayNum(a, writing, signed).replace("−", "-");

/** sayNum writes a number for words: "−1 1/4", "5/4", "1.25" or in Russian "1,25", "+3/4" when signed. */
export function sayNum(a: Num, writing: Writing, signed = false, lang: Lang = "en"): string {
  const p = piecesOf(a, writing, signed, lang);
  const fraction = p.top ? `${p.top}/${p.bottom}` : "";
  return `${p.sign}${p.whole}${p.whole && fraction ? " " : ""}${fraction}`;
}

/** The size of the digits of a fraction against the size of a whole number beside it. */
const small = 0.9;

/** numBox is the width and the height a written number takes at a size. */
export function numBox(p: Pieces, size: number): { w: number; h: number } {
  const s = Math.max(14, size * small);
  const head = textWidth(`${p.sign}${p.whole}`, size) + (p.sign === "−" ? size * 0.06 : 0);
  const fraction = p.top
    ? Math.max(textWidth(p.top, s), textWidth(p.bottom, s)) + 6 + (head > 0 ? 3 : 0)
    : 0;
  return { w: head + fraction, h: p.top ? s * 2 + 6 : size };
}

/**
 * drawNum writes a number centred at x, y: its sign and whole part in a
 * line, its fraction stacked, the top over a bar over the bottom, its digits
 * never smaller than 14 px.
 */
export function drawNum(
  pen: Pen,
  x: number,
  y: number,
  p: Pieces,
  size: number,
  fill = ink,
  weight = 700,
): void {
  const box = numBox(p, size);
  const s = Math.max(14, size * small);
  let at = x - box.w / 2;
  const head = `${p.sign}${p.whole}`;
  if (head) {
    pen.text(at, y, head, { size, fill, weight, anchor: "start" });
    at += textWidth(head, size) + (p.sign === "−" ? size * 0.06 : 0) + (p.top ? 3 : 0);
  }
  if (!p.top) return;
  const w = Math.max(textWidth(p.top, s), textWidth(p.bottom, s)) + 6;
  const mid = at + w / 2;
  pen.text(mid, y - s * 0.56 - 1.5, p.top, { size: s, fill, weight });
  pen.el("path", {
    d: `M${n(at)} ${n(y)}H${n(at + w)}`,
    stroke: fill,
    "stroke-width": 1.8,
    "stroke-linecap": "round",
  });
  pen.text(mid, y + s * 0.56 + 1.5, p.bottom, { size: s, fill, weight });
}
