// The question same-date of the solver of calendars: one date in the twelve months of a year, as the
// 13th of each, and the weekdays it falls on.

import { type CalendarScene, dayWords, type Weekday, weekdays } from "../kinds/calendar.ts";
import { int, type Obj, oneOf, only, type Problems } from "../read.ts";
import { lengthsOf, type Month, months } from "./calendar-months.ts";
import { type Proof, solved, unsolved } from "./proof.ts";
import { sceneless } from "./question.ts";

/** The givens of `same-date` of CalendarQuestion, which says what each is. */
export type SameDateGivens = {
  date?: number;
  weekday?: Weekday;
  times?: number;
  year?: "ordinary" | "leap";
};

/**
 * `same-date`: one date, 1 to 28, in each of the twelve months of one year, and the weekdays it falls
 * on. Three of the questions, by `want`, read a scene of one torn-off sheet with a month, a day, 1 to
 * 28, and a weekday, the day being the date:
 *
 * - "months", how many months of the year have the date on `weekday` of the givens, the weekday of
 *   the sheet where it is left out, a number, the month of the sheet counted too;
 * - "next", the first later month of the same year that has the date on the weekday of the sheet, a
 *   text, its whole name; no answer where no later month has;
 * - "page", the one other month that begins with the same weekday and has as many days, a text; no
 *   answer where there is none, not proved where there are two, its candidates.
 *
 * Four read the statement alone, and refuse a scene:
 *
 * - "most" and "fewest", how many months of a year can have the date on one weekday at the most, and
 *   at the least, over all seven beginnings of a year, a number;
 * - "january", the weekday of 1 January of a year in which the date falls on `weekday` in exactly
 *   `times` months, a text, "Monday"; no answer where no beginning fits, not proved where two do;
 * - "happens", whether there is a year in which the date falls on one weekday in exactly `times`
 *   months, a truth.
 *
 * Givens: `year`, "ordinary" or "leap", which most, fewest and happens may leave out: both are then
 * tried; `date`, `weekday`, "Sat", and `times`, 0 to 12. The three of a sheet take year and, months
 * alone, weekday; january needs all four; most, fewest and happens may take date and weekday, which
 * change no answer of theirs, and happens needs times.
 *
 * The 10th on a Saturday in 3 months of an ordinary year: it begins on a Monday. Three months at most
 * have a date on one weekday, one at least.
 */
export type SameDateQuestion = {
  ask: "same-date";
  want: "months" | "next" | "page" | "most" | "fewest" | "january" | "happens";
};

const wants = ["months", "next", "page", "most", "fewest", "january", "happens"] as const;
/** The last date every month has. */
const dateMost = 28;
const takes: Record<SameDateQuestion["want"], readonly (keyof SameDateGivens)[]> = {
  months: ["year", "weekday"],
  next: ["year"],
  page: ["year"],
  most: ["year", "date", "weekday"],
  fewest: ["year", "date", "weekday"],
  january: ["year", "date", "weekday", "times"],
  happens: ["year", "date", "weekday", "times"],
};
const needs: Record<SameDateQuestion["want"], readonly (keyof SameDateGivens)[]> = {
  months: ["year"],
  next: ["year"],
  page: ["year"],
  most: [],
  fewest: [],
  january: ["year", "date", "weekday", "times"],
  happens: ["times"],
};
const ofSheet = (want: SameDateQuestion["want"]) =>
  want === "months" || want === "next" || want === "page";

/** checkSameDate checks the member, the givens and the sheet of same-date. */
export function checkSameDate(
  q: Obj,
  g: Obj,
  scene: CalendarScene | undefined,
  problems: Problems,
): void {
  const before = problems.length;
  const want = oneOf(q.want, wants, "question.want", problems);
  if (problems.length > before) return;
  only(g, takes[want], "givens", problems, `the givens of same-date "${want}"`);
  const read = (m: keyof SameDateGivens, check: () => void) => {
    if (g[m] !== undefined || needs[want].includes(m)) check();
  };
  read("year", () => oneOf(g.year, ["ordinary", "leap"], "givens.year", problems));
  read("date", () => int(g.date, "givens.date", problems, 1, dateMost));
  read("weekday", () => oneOf(g.weekday, weekdays, "givens.weekday", problems));
  read("times", () => int(g.times, "givens.times", problems, 0, months.length));
  if (!ofSheet(want)) {
    if (scene)
      problems.push(`scene: same-date "${want}" reads no scene; the statement tells it all`);
    return;
  }
  if (!scene) {
    sceneless(`same-date "${want}"`, "a scene of calendar, one torn-off sheet", problems);
    return;
  }
  if (scene.style !== "sheets" || scene.sheets!.length !== 1) {
    problems.push(`sheets: same-date "${want}" reads one torn-off sheet`);
    return;
  }
  const sheet = scene.sheets![0]!;
  if (!months.includes(sheet.month as Month))
    problems.push('sheets[0].month: must show the whole name of a month, as "January"');
  if (sheet.day === undefined || sheet.day > dateMost)
    problems.push(`sheets[0].day: must show a date that every month has, 1 to ${dateMost}`);
  if (sheet.weekday === undefined) problems.push("sheets[0].weekday: must show the weekday");
}

/** firstsOf are the weekdays of the 1st of every month, from 0, in a year that begins on one. */
function firstsOf(begins: number, leap: boolean): number[] {
  let at = begins;
  return lengthsOf(leap).map((days) => {
    const first = at;
    at = (at + days) % 7;
    return first;
  });
}

/** timesIn is how many months of a year have its dates on each weekday, for the 1st or any other date. */
function timesIn(firsts: readonly number[]): number[] {
  return weekdays.map((_, w) => firsts.filter((f) => f === w).length);
}

/** solveSameDate lays out the year of the sheet, or every year that there is. */
export function solveSameDate(
  scene: CalendarScene | undefined,
  { want }: SameDateQuestion,
  g: SameDateGivens,
): Proof {
  const kinds = g.year === undefined ? [false, true] : [g.year === "leap"];
  if (ofSheet(want)) return solveSheet(scene!, want, kinds[0]!, g.weekday);
  if (want === "january") {
    // The date stands so many days after the 1st, so its weekday tells the weekday of the 1st.
    const first = weekdays.indexOf(g.weekday!) - ((g.date! - 1) % 7) + 7;
    const fits = weekdays.filter(
      (_, begins) => timesIn(firstsOf(begins, kinds[0]!))[first % 7] === g.times,
    );
    const texts = fits.map((w) => ({ text: dayWords[w] }));
    if (texts.length === 1) return solved(texts[0]!, []);
    return unsolved(
      texts.length === 0
        ? `no such year has the date on ${dayWords[g.weekday!]} in ${g.times} months`
        : `1 January may be a ${texts.map(({ text }) => text).join(" or a ")}`,
      [],
      texts,
    );
  }
  const counts = kinds.flatMap((leap) =>
    weekdays.flatMap((_, begins) => timesIn(firstsOf(begins, leap))),
  );
  if (want === "happens") return solved({ truth: counts.includes(g.times!) }, []);
  return solved({ number: want === "most" ? Math.max(...counts) : Math.min(...counts) }, []);
}

/** solveSheet answers the questions of the year in which the sheet stands. */
function solveSheet(
  scene: CalendarScene,
  want: SameDateQuestion["want"],
  leap: boolean,
  weekday: Weekday | undefined,
): Proof {
  const reads = ["sheets[0]"];
  const sheet = scene.sheets![0]!;
  const at = months.indexOf(sheet.month as Month);
  const own = weekdays.indexOf(sheet.weekday!);
  const days = lengthsOf(leap);
  // Counted from any beginning the months keep their distances, so the sheet sets them all right.
  const from0 = firstsOf(0, leap);
  const falls = from0.map((first) => (own + first - from0[at]! + 7) % 7);
  if (want === "months") {
    const wanted = weekday === undefined ? own : weekdays.indexOf(weekday);
    return solved({ number: falls.filter((w) => w === wanted).length }, reads);
  }
  const found = months.filter((_, m) =>
    want === "next"
      ? m > at && falls[m] === own
      : m !== at && falls[m] === own && days[m] === days[at],
  );
  if (found.length === 0)
    return unsolved(`no ${want === "next" ? "later" : "other"} month of the year is so`, reads);
  // No three months of one length begin on one weekday, in a leap year or another.
  return solved({ text: found[0]! }, reads);
}
