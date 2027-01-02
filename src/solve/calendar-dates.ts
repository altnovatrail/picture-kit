// The question how-many-dates of the solver of calendars: how many dates of a year or of several, or
// times of a day, are written so that a rule holds.

import { int, isObj, list, type Obj, oneOf, only, type Problems } from "../read.ts";
import { lengthsOf } from "./calendar-months.ts";
import { type Proof, solved } from "./proof.ts";

/** What is counted: see HowManyDatesQuestion. */
export type DateRule =
  { mirror: true } | { swapped: true } | { product: number } | { only: number[] };

/** The givens of `how-many-dates` of CalendarQuestion, which says what each is. */
export type HowManyDatesGivens = {
  form?: "ddmm" | "ddmmyyyy" | "hhmm";
  from?: number;
  to?: number;
  rule?: DateRule;
};

/**
 * `how-many-dates`: how many dates, or times of a day, written in digits keep a rule; a number, which
 * may be 0. Every one is tried. It reads no scene, and refuses one. Givens:
 *
 * - `form`: "ddmm", the day and the month of a year of 365 days, 0105 for 1 May; "ddmmyyyy", with the
 *   year after them, from the year `from` to the year `to`, 1000 to 9999, both counted and needed for
 *   this form alone, every fourth year with its 29 February, but of the full hundreds only those
 *   that 400 goes into; or "hhmm", the hours and the minutes, 0000 to 2359. Each part has its 0 in
 *   front;
 * - `rule`, one of {"mirror": true}, the digits read the same from the end; {"swapped": true}, for
 *   "ddmm" alone, the day and the month changed over make another date; {"product": 36}, for dates
 *   alone, the day times the month makes it, 1 to 372; and {"only": [0, 1, 2]}, one to nine different
 *   digits, every digit is one of them.
 *
 * Of "ddmm" 6 are mirrors, 132 are another date changed over, 6 make 36, and 40 are written with 0, 1
 * and 2 alone; of "hhmm" 16 are mirrors; and of "ddmmyyyy" 60 from 2000 to 2999.
 */
export type HowManyDatesQuestion = { ask: "how-many-dates" };

const forms = ["ddmm", "ddmmyyyy", "hhmm"] as const;
const rules = ["mirror", "swapped", "product", "only"] as const;
const productMost = 31 * 12;

/** checkHowManyDates checks the givens of how-many-dates, and refuses a scene. */
export function checkHowManyDates(g: Obj, drawn: boolean, problems: Problems): void {
  if (drawn) problems.push("scene: how-many-dates reads no scene; the statement tells it all");
  const before = problems.length;
  const form = oneOf(g.form, forms, "givens.form", problems);
  if (problems.length > before) return;
  only(
    g,
    form === "ddmmyyyy" ? ["form", "from", "to", "rule"] : ["form", "rule"],
    "givens",
    problems,
    `the givens of how-many-dates by ${form}`,
  );
  if (form === "ddmmyyyy") {
    const from = int(g.from, "givens.from", problems, 1000, 9999);
    const to = int(g.to, "givens.to", problems, 1000, 9999);
    if (problems.length === before && to < from)
      problems.push(`givens.to: ${to} is below givens.from, ${from}`);
  }
  const { rule } = g;
  const told = isObj(rule) ? Object.keys(rule) : [];
  if (!isObj(rule) || told.length !== 1 || !(rules as readonly string[]).includes(told[0]!)) {
    problems.push(
      'givens.rule: must be one of {"mirror": true}, {"swapped": true}, {"product": 36}, {"only": [0, 1, 2]}',
    );
    return;
  }
  for (const m of ["mirror", "swapped"] as const)
    if (rule[m] !== undefined && rule[m] !== true) problems.push(`givens.rule.${m}: must be true`);
  if (rule.swapped !== undefined && form !== "ddmm")
    problems.push(`givens.rule.swapped: goes with "ddmm", not with "${form}"`);
  if (rule.product !== undefined) {
    int(rule.product, "givens.rule.product", problems, 1, productMost);
    if (form === "hhmm")
      problems.push("givens.rule.product: is of a day and a month, not of a time");
  }
  if (rule.only === undefined) return;
  const digits = list(rule.only, "givens.rule.only", problems, 1, 9);
  digits.forEach((d, i) => {
    int(d, `givens.rule.only[${i}]`, problems, 0, 9);
    if (digits.indexOf(d) !== i) problems.push(`givens.rule.only[${i}]: ${d} is named twice`);
  });
}

const two = (n: number) => String(n).padStart(2, "0");
const backwards = (written: string) => [...written].reverse().join("");
const isLeap = (year: number) => year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);

/** A date of a year, by its day and its month. */
type DayMonth = { day: number; month: number };

/** datesOf are the dates of a year. */
const datesOf = (leap: boolean): DayMonth[] =>
  lengthsOf(leap).flatMap((days, m) =>
    Array.from({ length: days }, (_, d) => ({ day: d + 1, month: m + 1 })),
  );

/** keeps tells whether a day and a month, or the hours and the minutes, keep a rule by themselves. */
function keeps(rule: DateRule, written: string, { day, month }: DayMonth): boolean {
  if ("mirror" in rule) return written === backwards(written);
  if ("swapped" in rule) return day !== month && day <= 12;
  if ("product" in rule) return day * month === rule.product;
  return [...written].every((d) => rule.only.includes(Number(d)));
}

/** solveHowManyDates tries every date or time; a year that mirrors a day and a month is the one of them. */
export function solveHowManyDates(g: HowManyDatesGivens): Proof {
  const rule = g.rule!;
  const written = ({ day, month }: DayMonth) => `${two(day)}${two(month)}`;
  if (g.form === "hhmm") {
    const times = Array.from({ length: 24 * 60 }, (_, t) => ({
      day: Math.floor(t / 60),
      month: t % 60,
    }));
    return solved({ number: times.filter((t) => keeps(rule, written(t), t)).length }, []);
  }
  const ordinary = datesOf(false);
  if (g.form === "ddmm")
    return solved({ number: ordinary.filter((d) => keeps(rule, written(d), d)).length }, []);
  const [from, to] = [g.from!, g.to!];
  if ("mirror" in rule) {
    const fits = datesOf(true).filter((d) => {
      const year = Number(backwards(written(d)));
      const there = d.month !== 2 || d.day < 29 || isLeap(year);
      return there && year >= from && year <= to;
    });
    return solved({ number: fits.length }, []);
  }
  const inYear = [false, true].map(
    (leap) => datesOf(leap).filter((d) => keeps(rule, written(d), d)).length,
  );
  let number = 0;
  for (let year = from; year <= to; year++)
    if (!("only" in rule) || [...String(year)].every((d) => rule.only.includes(Number(d))))
      number += inYear[isLeap(year) ? 1 : 0]!;
  return solved({ number }, []);
}
