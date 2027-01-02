import {
  type CalendarScene,
  type CalendarStyle,
  cellOf,
  columnsOf,
  datesOf,
  dayWords,
  ordinal,
  type Sheet,
  type Weekday,
  weekdays,
} from "../kinds/calendar.ts";
import { int, isObj, type Obj, oneOf, only, type Problems } from "../read.ts";
import {
  checkHowManyDates,
  type HowManyDatesGivens,
  type HowManyDatesQuestion,
  solveHowManyDates,
} from "./calendar-dates.ts";
import { lengths, type Month, months } from "./calendar-months.ts";
import {
  checkSameDate,
  type SameDateGivens,
  type SameDateQuestion,
  solveSameDate,
} from "./calendar-year.ts";
import { noScene, type Proof, type Solver, solved, unsolved, type Value } from "./proof.ts";
import { askOf, flagOf, sceneless } from "./question.ts";

export { months } from "./calendar-months.ts";

/** A day a count starts from on a month page or a strip: a date, or the nth of a weekday. */
export type DayRef = number | { weekday: Weekday; nth: number };

/**
 * The givens of the calendar: days, how many days are counted, 1 to 1000 for a
 * weekday, 1 to 31 for a date, 1 to 100 for a date across months, 7 to 366 for
 * weekday-times, or the days of the month of first-weekday; on torn-off
 * sheets, sheet, the index of the sheet the statement names (the first
 * when left out), and is, which day that sheet is — today, yesterday or
 * tomorrow, today when left out —, the count running from today; on a
 * month page or a strip, from, the day the count runs from; and for
 * weekday-of-date, date, when the page marks or asks no one date.
 */
export type DaysGivens = {
  days?: number;
  sheet?: number;
  is?: "today" | "yesterday" | "tomorrow";
  from?: DayRef;
  date?: number;
  /** month-after and month-before: how many months are counted. */
  months?: number;
  /** count-weekday: the weekday whose dates are counted. */
  weekday?: Weekday;
  /**
   * weekday-of-date, date-after from a weekday and count-weekday: the month asked about, by its
   * whole English name, another than the scene's, or, with years, of another year.
   */
  month?: string;
  /**
   * weekday-of-date and count-weekday with month, date-after across months and days-between: how
   * many years after the scene's year the next leap year is, a whole number 0 to 3, 0 when it is
   * the scene's own; every fourth year before and after it is one too.
   */
  leap?: number;
  /**
   * weekday-of-date with month and leap: how many calendar years after the scene's year the date
   * asked about lies, a whole number -4 to 4, 0 when left out.
   */
  years?: number;
  /** date-after across months: true when the days are counted back. */
  back?: boolean;
  /** days-between: true when the first and the last day are counted too. */
  both?: boolean;
  /**
   * first-weekday: how many times one to four weekdays come in the month of givens.days, 29 to 31,
   * or of a length not told, each 4 or 5 times.
   */
  counts?: Partial<Record<Weekday, number>>;
};

/** The givens of the calendar: DaysGivens, and those of same-date and of how-many-dates. */
export type CalendarGivens = DaysGivens | SameDateGivens | HowManyDatesGivens;

/**
 * The months in the one run in which the solver counts from month to month, March to February of
 * the next year, each with its days: the end of February, which leap years move, is never passed
 * unless givens.leap tells the leap years.
 */
const run = [...months.slice(2), ...months.slice(0, 2)];
/** How many places in the run the month asked about may be from the scene's. */
const monthsAway = 3;
/** The most days counted for a weekday, and for a date or between two dates over months' ends. */
const weekdayMost = 1000;
const acrossMost = 100;
/** The most days from one sheet to the next date that the other shows, a leap year's. */
const yearMost = 366;
/** How far, in years, the date asked about may lie from the scene's year. */
const yearsAway = 4;
/** The lengths a month may have. */
const monthLengths = [28, 29, 30, 31] as const;

/**
 * The questions of the days of the week. A weekday answers as a text of its
 * whole name, "Monday", as a child reads it, though a scene names it by three
 * letters; a date as a number.
 *
 * - `weekday-after`, `weekday-before`: the weekday givens.days after or
 *   before today, on torn-off sheets, the week going round; it reads the
 *   sheet the statement names, which shows its weekday, and the sheet that
 *   asks the weekday, if one does, whose date must be the day counted to.
 *   givens.days is 1 to 1000.
 * - `weekday-of-date`: the weekday of a date on a month page, a weekday; with
 *   givens.month, of givens.date in another month than the page's, or than
 *   that of one torn-off sheet with a month, a day and a weekday; with
 *   givens.leap too, in any month of the scene's year, and with givens.years
 *   beside it, of a year up to four before or after, the scene's own month too.
 * - `date-after`: the date givens.days after a day: today on torn-off sheets,
 *   the sheet that asks the date, if one does, showing the weekday counted
 *   to; or givens.from on a month page or a strip, within the dates it shows;
 *   or, with givens.month and from a weekday, within another month than the
 *   page's. givens.days is 1 to 31. With across, which counts over the ends of
 *   months, the date givens.days, 1 to 100, after the one torn-off sheet, or
 *   before it with givens.back, a text of its day and month, "6 May"; the
 *   sheet shows a month and a day alone. With givens.leap the count may go over
 *   the end of February.
 * - `month-after`, `month-before`: the month givens.months after or before
 *   the month of a torn-off sheet, the year going round, a text of its whole
 *   name, "January"; it reads the sheet's month and day, and the sheet that
 *   asks the month, if one does, whose day must be the same. A sheet with a
 *   weekday is refused: months later the weekday is not known.
 * - `count-weekday`: how many dates of a month page fall on givens.weekday,
 *   a number, reading its first weekday and its days; a page that marks,
 *   asks or blots a date tells what the question does not read, and is
 *   refused. With givens.month, the dates of another month than the page's;
 *   with givens.leap too, any other month of the page's year.
 * - `days-between`: how many days from the first of two torn-off sheets to the
 *   second, a number, at most 100; with givens.both, the first and the last
 *   day counted too, one more. Each sheet shows a month and a day alone. With
 *   givens.leap the second sheet is the first such date after the first, at
 *   most 366 days on.
 * - `first-weekday`: the weekday of the 1st of a month of givens.days days, 29
 *   to 31, in which each weekday of givens.counts comes that many times, a
 *   weekday; it reads no scene, tries all seven, and is not proved when none or
 *   more than one fits. 28 is refused: each weekday then comes four times,
 *   whatever the 1st is. With givens.days left out it tries every length from 28
 *   to 31, and is proved when one weekday alone fits, for one length or several.
 * - `weekday-times`: how many times one weekday comes at the most, with `is`
 *   "most", or at the least, with `is` "fewest", in givens.days days in a row,
 *   7 to 366, whatever day they begin with, a number; it reads no scene.
 * - `same-date`: one date in the twelve months of a year and its weekdays, in
 *   SameDateQuestion.
 * - `how-many-dates`: how many dates or times are written by a rule, in
 *   HowManyDatesQuestion.
 *
 * A page is read whole — its first weekday, its days, its blots and its
 * question marks —, and of its marks the one on a date the question names.
 * Torn-off sheets show no month's length, so a count past the 28th of a
 * month, or into another month, is refused unless the question counts across.
 *
 * With givens.month, with across and for days-between a month is known by its
 * whole English name and has its own days, February 28; the months stand in
 * one run, March to February of the next year, and no count goes over the end
 * of February. The month of givens.month is at most three places from the
 * scene's in the run, on or back, and is never the scene's own; the page has as
 * many days as its month, asks and blots nothing, and of its marks only the one
 * on the same date, for weekday-of-date, is read; givens.date and givens.from
 * are of the month asked about, and are named.
 *
 * With givens.leap the months run on from year to year instead: the scene's year
 * is that of its sheet, its page or the first of its two sheets, and February has
 * 29 days in a leap year, 28 in another. givens.month without givens.years is
 * then any other month of the scene's own year, so that January and February
 * come before March; the scene's own month is asked about only with givens.years
 * other than 0. A 29 February in a year that is no leap year is refused, and so
 * is a page of February whose days are not its year's. For weekday-of-date and
 * count-weekday givens.leap is read beside givens.month alone, and givens.years
 * beside givens.leap alone.
 */
export type CalendarQuestion =
  | {
      ask:
        | "weekday-after"
        | "weekday-before"
        | "weekday-of-date"
        | "month-after"
        | "month-before"
        | "count-weekday"
        | "days-between"
        | "first-weekday";
    }
  | { ask: "date-after"; across?: boolean }
  | { ask: "weekday-times"; is: "most" | "fewest" }
  | SameDateQuestion
  | HowManyDatesQuestion;

const members = {
  "weekday-after": [],
  "weekday-before": [],
  "weekday-of-date": [],
  "date-after": ["across"],
  "month-after": [],
  "month-before": [],
  "count-weekday": [],
  "days-between": [],
  "first-weekday": [],
  "weekday-times": ["is"],
  "same-date": ["want"],
  "how-many-dates": [],
} as const;

const relative = { yesterday: -1, today: 0, tomorrow: 1 } as const;
const days = ["yesterday", "today", "tomorrow"] as const;
/** The members of a page that every question of a page reads, where they are there. */
const pageMembers = [
  "first",
  "days",
  "start",
  "count",
  "weekStart",
  "month",
  "askWeekdays",
  "ask",
  "blots",
] as const;
/** The last date every month has: sheets show no month's length. */
const surely = 28;

const turn = (w: Weekday, by: number): Weekday =>
  weekdays[(((weekdays.indexOf(w) + by) % 7) + 7) % 7]!;
const styleOf = (c: CalendarScene) => c.style ?? "month";

type Worked = { answer: Value; reads: string[] };

function pageReads(c: CalendarScene): string[] {
  return pageMembers.filter((m) => c[m] !== undefined);
}

/** markOn is the read of the mark on a date, if one is there. */
function markOn(c: CalendarScene, day: number): string[] {
  const at = (c.marks ?? []).findIndex((m) => m.day === day);
  return at < 0 ? [] : [`marks[${at}]`];
}

/** dayCounted words the date a count from a sheet comes to, which may lie outside its month. */
function dayCounted(date: number): string {
  if (date < 1) return "the day before the 1st";
  return date > 31 ? "past the month's end" : `the ${ordinal(date)}`;
}

function onSheets(ask: CalendarQuestion["ask"], g: Obj, c: CalendarScene, problems: Problems) {
  const sheets = c.sheets!;
  const before = problems.length;
  const n = int(g.days, "givens.days", problems, 1, ask === "date-after" ? 31 : weekdayMost);
  const s =
    g.sheet === undefined ? 0 : int(g.sheet, "givens.sheet", problems, 0, sheets.length - 1);
  const is = g.is === undefined ? "today" : oneOf(g.is, days, "givens.is", problems);
  if (problems.length > before) return undefined;
  const start = sheets[s]!;
  const shift = (ask === "weekday-before" ? -n : n) - relative[is];
  const wanted = ask === "date-after" ? "day" : "weekday";
  const asking = sheets.flatMap((sheet, i) => (sheet.ask === wanted && i !== s ? [i] : []));
  if (asking.length > 1)
    problems.push(`sheets: ${asking.length} sheets ask the ${wanted}; the question answers one`);
  const t = asking[0];
  const target: Sheet | undefined = t === undefined ? undefined : sheets[t];
  if (target?.month !== undefined && start.month !== undefined && target.month !== start.month)
    problems.push(
      `sheets[${t}].month: the count runs into another month, and sheets show no month's length`,
    );
  const reads = [`sheets[${s}]`, ...(t === undefined ? [] : [`sheets[${t}]`])];
  const date = start.day === undefined ? undefined : start.day + shift;
  const weekday = start.weekday === undefined ? undefined : turn(start.weekday, shift);
  if (wanted === "weekday") {
    if (weekday === undefined)
      problems.push(`sheets[${s}].weekday: the sheet shows no weekday to count from`);
    if (target?.day !== undefined && date !== undefined && target.day !== date)
      problems.push(
        `sheets[${t}].day: the sheet shows the ${ordinal(target.day)}, and the day counted to is ${dayCounted(date)}`,
      );
    if (problems.length > before) return undefined;
    return { answer: { text: dayWords[weekday!] }, reads };
  }
  if (date === undefined) {
    problems.push(`sheets[${s}].day: the sheet shows no date to count from`);
    return undefined;
  }
  if (date < 1 || date > surely)
    problems.push(
      `givens.days: the count reaches past the ${ordinal(surely)}, and sheets show no month's length`,
    );
  if (target?.weekday !== undefined && weekday !== undefined && target.weekday !== weekday)
    problems.push(
      `sheets[${t}].weekday: the sheet shows ${target.weekday}, and the day counted to is ${weekday}`,
    );
  if (problems.length > before) return undefined;
  return { answer: { number: date }, reads };
}

/** asked checks a date against the question marks of a page: the one it answers, if any. */
function asked(c: CalendarScene, date: number, problems: Problems): void {
  if (c.ask !== undefined && !c.ask.includes(date))
    problems.push(
      `ask: the page asks the ${c.ask.map(ordinal).join(", the ")}, and the question answers the ${ordinal(date)}`,
    );
}

function weekdayOfDate(g: Obj, c: CalendarScene, problems: Problems): Worked | undefined {
  const before = problems.length;
  let date: number;
  if (g.date !== undefined) {
    date = int(g.date, "givens.date", problems, 1, c.days!);
  } else if (c.ask?.length === 1) date = c.ask[0]!;
  else if (c.ask === undefined && c.marks?.length === 1) date = c.marks[0]!.day;
  else {
    problems.push("givens.date: the page marks or asks no one date, so name it");
    return undefined;
  }
  if (problems.length > before) return undefined;
  asked(c, date, problems);
  if (problems.length > before) return undefined;
  const weekday = columnsOf(c)[cellOf(c, date).col]!;
  return { answer: { text: dayWords[weekday] }, reads: [...pageReads(c), ...markOn(c, date)] };
}

function dateAfter(g: Obj, c: CalendarScene, problems: Problems): Worked | undefined {
  const before = problems.length;
  const n = int(g.days, "givens.days", problems, 1, 31);
  const dates = datesOf(c);
  const strip = styleOf(c) === "strip";
  const weekdayAt = (i: number): Weekday | undefined =>
    strip ? (c.first === undefined ? undefined : turn(c.first, i)) : turn(c.first!, i);
  let from: number | undefined;
  if (typeof g.from === "number") {
    from = dates.indexOf(g.from);
    if (from < 0)
      problems.push(`givens.from: the ${strip ? "strip" : "page"} shows no date ${g.from}`);
  } else if (isObj(g.from)) {
    only(g.from, ["weekday", "nth"], "givens.from", problems, "a day of a weekday");
    const weekday = oneOf(g.from.weekday, weekdays, "givens.from.weekday", problems);
    const nth = int(g.from.nth, "givens.from.nth", problems, 1, 5);
    if (strip && c.first === undefined)
      problems.push("givens.from: the strip names no weekdays; count from a date");
    else if (problems.length === before) {
      const firstAt = dates.findIndex((_, i) => weekdayAt(i) === weekday);
      from = firstAt + 7 * (nth - 1);
      if (from >= dates.length)
        problems.push(
          `givens.from: the ${strip ? "strip" : "page"} shows no ${ordinal(nth)} ${weekday}`,
        );
    }
  } else
    problems.push(
      'givens.from: must be a date, or a weekday and nth, as {"weekday": "Sat", "nth": 1}',
    );
  if (problems.length > before) return undefined;
  const to = from! + n;
  if (to >= dates.length) {
    problems.push(
      `givens.days: ${n} days after the ${ordinal(dates[from!]!)} is past the last date the ${strip ? "strip" : "page"} shows`,
    );
    return undefined;
  }
  const date = dates[to]!;
  asked(c, date, problems);
  if (problems.length > before) return undefined;
  const start = dates[from!]!;
  const marks = [...new Set([...markOn(c, start), ...markOn(c, date)])];
  return { answer: { number: date }, reads: [...pageReads(c), ...marks] };
}

/** monthOn counts months on from a torn-off sheet, the year going round. */
function monthOn(
  ask: "month-after" | "month-before",
  g: Obj,
  c: CalendarScene,
  problems: Problems,
) {
  const sheets = c.sheets!;
  const before = problems.length;
  const n = int(g.months, "givens.months", problems, 1, 24);
  const s =
    g.sheet === undefined ? 0 : int(g.sheet, "givens.sheet", problems, 0, sheets.length - 1);
  if (problems.length > before) return undefined;
  const start = sheets[s]!;
  const at = months.indexOf(start.month as (typeof months)[number]);
  if (start.month === undefined) problems.push(`sheets[${s}].month: the sheet shows no month`);
  else if (at < 0)
    problems.push(`sheets[${s}].month: must be the whole name of a month, as "January"`);
  const asking = sheets.flatMap((sheet, i) => (sheet.ask === "month" && i !== s ? [i] : []));
  if (asking.length > 1)
    problems.push(`sheets: ${asking.length} sheets ask the month; the question answers one`);
  const read = [s, ...asking];
  for (const i of read) {
    const sheet = sheets[i]!;
    if (sheet.weekday !== undefined)
      problems.push(`sheets[${i}].weekday: months later the weekday is not known`);
    if (sheet.day !== undefined && sheet.day > surely)
      problems.push(`sheets[${i}].day: not every month has the ${ordinal(sheet.day)}`);
  }
  const t = asking[0];
  if (t !== undefined && sheets[t]!.day !== start.day)
    problems.push(`sheets[${t}].day: months later the date is the same as on sheets[${s}]`);
  if (problems.length > before) return undefined;
  const by = ask === "month-after" ? n : -n;
  const month = months[(((at + by) % 12) + 12) % 12]!;
  return { answer: { text: month }, reads: read.map((i) => `sheets[${i}]`) };
}

/** timesOf is how many dates of a month page fall on a weekday. */
function timesOf(c: CalendarScene, weekday: Weekday): number {
  const cols = columnsOf(c);
  return datesOf(c).filter((d) => cols[cellOf(c, d).col] === weekday).length;
}

/** countWeekday counts the dates of a month page that fall on a weekday. */
function countWeekday(g: Obj, c: CalendarScene, problems: Problems): Worked | undefined {
  const before = problems.length;
  const weekday = oneOf(g.weekday, weekdays, "givens.weekday", problems);
  for (const m of ["marks", "ask", "blots", "askWeekdays"] as const)
    if (c[m] !== undefined)
      problems.push(`${m}: count-weekday reads the month's dates, not its ${m}`);
  if (problems.length > before) return undefined;
  return { answer: { number: timesOf(c, weekday) }, reads: pageReads(c) };
}

/** runAt is a month's place in the run, from a scene or the givens, which name it whole. */
function runAt(month: unknown, path: string, problems: Problems): number {
  const at = run.indexOf(month as Month);
  if (month === undefined) problems.push(`${path}: name the month`);
  else if (at < 0) problems.push(`${path}: must be the whole name of a month, as "January"`);
  return at;
}

/** A date by its days from 1 March, where the run starts. */
function placeOf(at: number, day: number): number {
  return run.slice(0, at).reduce((sum, m) => sum + lengths[m], 0) + day - 1;
}

/** dateAt is the date at a place in the run, "6 May", if the run holds it. */
function dateAt(place: number): string | undefined {
  let left = place;
  if (left < 0) return undefined;
  for (const m of run) {
    if (left < lengths[m]) return `${left + 1} ${m}`;
    left -= lengths[m];
  }
  return undefined;
}

/** lengthIn is how many days a month has, so many years after the scene's; leap as the givens tell it. */
function lengthIn(month: Month, year: number, leap: number | undefined): number {
  return month === "February" && leap !== undefined && (year - leap) % 4 === 0
    ? 29
    : lengths[month];
}

/** yearLength is how many days a year has, so many years after the scene's. */
const yearLength = (year: number, leap: number) => 337 + lengthIn("February", year, leap);

/** A date by its days from 1 January of the scene's year, so many years after it. */
function dayOf(month: Month, day: number, year: number, leap: number): number {
  let place = day - 1;
  for (const m of months.slice(0, months.indexOf(month))) place += lengthIn(m, year, leap);
  for (let y = 0; y < year; y++) place += yearLength(y, leap);
  for (let y = year; y < 0; y++) place -= yearLength(y, leap);
  return place;
}

/** dateOf is the date at a place counted from 1 January of the scene's year, "4 March". */
function dateOf(place: number, leap: number): string {
  let year = 0;
  while (place < dayOf("January", 1, year, leap)) year--;
  while (place >= dayOf("January", 1, year + 1, leap)) year++;
  const month = months.findLast((m) => dayOf(m, 1, year, leap) <= place)!;
  return `${place - dayOf(month, 1, year, leap) + 1} ${month}`;
}

/** leapOf reads which year is the next leap year, if the givens say. */
function leapOf(g: Obj, problems: Problems): number | undefined {
  return g.leap === undefined ? undefined : int(g.leap, "givens.leap", problems, 0, 3);
}

/**
 * sheetPlace reads the month and the day of a sheet, a date its month has, as its place in the run,
 * or, where the givens tell the leap years, from 1 January of the scene's year.
 */
function sheetPlace(
  sheet: Sheet,
  path: string,
  problems: Problems,
  leap?: number,
): number | undefined {
  const at = runAt(sheet.month, `${path}.month`, problems);
  if (at < 0) return undefined;
  const month = run[at]!;
  if (sheet.day === undefined) problems.push(`${path}.day: the sheet shows no date`);
  else if (sheet.day > lengthIn(month, 0, leap))
    problems.push(
      `${path}.day: ${month} has ${lengthIn(month, 0, leap)} days, and no ${ordinal(sheet.day)}`,
    );
  else return leap === undefined ? placeOf(at, sheet.day) : dayOf(month, sheet.day, 0, leap);
  return undefined;
}

/** bareSheet refuses a sheet that shows or asks a weekday to a question of dates alone. */
function bareSheet(sheet: Sheet, path: string, ask: string, problems: Problems): void {
  if (sheet.weekday !== undefined || sheet.ask === "weekday")
    problems.push(`${path}.weekday: ${ask} counts dates, and reads no weekday`);
}

/** dateAcross counts days on or back from the one sheet, over the ends of months. */
function dateAcross(g: Obj, c: CalendarScene, problems: Problems): Worked | undefined {
  const before = problems.length;
  const n = int(g.days, "givens.days", problems, 1, acrossMost);
  flagOf(g.back, "givens.back", problems);
  if (c.sheets!.length !== 1)
    problems.push(`sheets: date-after across months reads one sheet, not ${c.sheets!.length}`);
  const sheet = c.sheets![0]!;
  bareSheet(sheet, "sheets[0]", "date-after across months", problems);
  const leap = leapOf(g, problems);
  const from = sheetPlace(sheet, "sheets[0]", problems, leap);
  if (problems.length > before) return undefined;
  const to = from! + (g.back === true ? -n : n);
  const date = leap === undefined ? dateAt(to) : dateOf(to, leap);
  if (date === undefined) {
    problems.push(
      "givens.days: the count goes over the end of February; tell the leap years with givens.leap",
    );
    return undefined;
  }
  return { answer: { text: date }, reads: ["sheets[0]"] };
}

/**
 * nextPlace is the first date a sheet shows after a place, counted from 1 January of the scene's
 * year: next year's at the latest but for 29 February, which may be years away.
 */
function nextPlace(
  sheet: Sheet,
  path: string,
  after: number,
  leap: number,
  problems: Problems,
): number | undefined {
  const at = runAt(sheet.month, `${path}.month`, problems);
  if (at < 0) return undefined;
  const month = run[at]!;
  const day = sheet.day;
  const most = lengthIn(month, leap, leap);
  if (day === undefined) problems.push(`${path}.day: the sheet shows no date`);
  else if (day > most) problems.push(`${path}.day: ${month} has no ${ordinal(day)}`);
  else
    for (let year = 0; ; year++) {
      if (day > lengthIn(month, year, leap)) continue;
      const place = dayOf(month, day, year, leap);
      if (place > after) return place;
    }
  return undefined;
}

/** daysBetween counts the days from the first of two sheets to the second. */
function daysBetween(g: Obj, c: CalendarScene, problems: Problems): Worked | undefined {
  const before = problems.length;
  flagOf(g.both, "givens.both", problems);
  const sheets = c.sheets!;
  if (sheets.length !== 2) {
    problems.push(`sheets: days-between reads two sheets, not ${sheets.length}`);
    return undefined;
  }
  const leap = leapOf(g, problems);
  sheets.forEach((sheet, i) => {
    bareSheet(sheet, `sheets[${i}]`, "days-between", problems);
  });
  const from = sheetPlace(sheets[0]!, "sheets[0]", problems, leap);
  const to =
    leap === undefined
      ? sheetPlace(sheets[1]!, "sheets[1]", problems)
      : nextPlace(sheets[1]!, "sheets[1]", from ?? 0, leap, problems);
  if (problems.length > before) return undefined;
  const between = to! - from!;
  if (leap !== undefined) {
    if (between > yearMost)
      problems.push(
        `sheets[1].day: the first 29th of February after sheets[0] is ${between} days on, more than ${yearMost}`,
      );
  } else if (between <= 0)
    problems.push("sheets[1]: must be later than sheets[0] in the run from March to February");
  else if (between > acrossMost)
    problems.push(`sheets[1]: is ${between} days after sheets[0], more than ${acrossMost}`);
  if (problems.length > before) return undefined;
  return {
    answer: { number: g.both === true ? between + 1 : between },
    reads: ["sheets[0]", "sheets[1]"],
  };
}

/** shownFirst reads the month a page or the one sheet shows, and the weekday of its 1st. */
function shownFirst(
  c: CalendarScene,
  leap: number | undefined,
  problems: Problems,
): { at: number; first: Weekday } | undefined {
  const before = problems.length;
  if (styleOf(c) === "sheets") {
    const sheet = c.sheets![0]!;
    if (c.sheets!.length !== 1)
      problems.push(`sheets: another month is counted from one sheet, not ${c.sheets!.length}`);
    if (sheet.weekday === undefined)
      problems.push("sheets[0].weekday: the sheet shows no weekday to count from");
    sheetPlace(sheet, "sheets[0]", problems, leap);
    if (problems.length > before) return undefined;
    return { at: run.indexOf(sheet.month as Month), first: turn(sheet.weekday!, 1 - sheet.day!) };
  }
  const at = runAt(c.month, "month", problems);
  const has = at < 0 ? c.days : lengthIn(run[at]!, 0, leap);
  if (c.days !== has) problems.push(`days: ${run[at]} has ${has} days, not ${c.days}`);
  for (const m of ["ask", "blots", "askWeekdays"] as const)
    if (c[m] !== undefined)
      problems.push(`${m}: a question about another month reads the page's days, not its ${m}`);
  return problems.length > before ? undefined : { at, first: c.first! };
}

/** inMonth answers a question about another month than the scene's, on that month's own page. */
function inMonth(
  ask: CalendarQuestion["ask"],
  g: Obj,
  c: CalendarScene,
  problems: Problems,
): Worked | undefined {
  const before = problems.length;
  const to = runAt(g.month, "givens.month", problems);
  const leap = leapOf(g, problems);
  const years =
    g.years === undefined ? 0 : int(g.years, "givens.years", problems, -yearsAway, yearsAway);
  if (g.years !== undefined && leap === undefined)
    problems.push("givens.years: tell the leap years, which move a weekday, with givens.leap");
  const shown = shownFirst(c, leap, problems);
  if (ask === "weekday-of-date" && g.date === undefined)
    problems.push("givens.date: name the date of the month asked about");
  if (ask === "date-after" && !isObj(g.from))
    problems.push(
      'givens.from: in another month a count runs from a weekday and nth, as {"weekday": "Sat", "nth": 1}',
    );
  if (ask !== "weekday-of-date" && c.marks !== undefined)
    problems.push(`marks: ${ask} in another month reads the page's days, not its marks`);
  if (problems.length > before) return undefined;
  const { at, first } = shown!;
  if (at === to && years === 0)
    problems.push(`givens.month: ${run[to]} is the scene's own month; leave it out`);
  else if (leap === undefined && Math.abs(to - at) > monthsAway)
    problems.push(
      `givens.month: ${run[to]} is more than ${monthsAway} months from ${run[at]} in the run from March to February`,
    );
  if (problems.length > before) return undefined;
  const [there, here] = [run[to]!, run[at]!];
  const shift =
    leap === undefined
      ? placeOf(to, 1) - placeOf(at, 1)
      : dayOf(there, 1, years, leap) - dayOf(here, 1, 0, leap);
  const page: CalendarScene = {
    kind: "calendar",
    month: there,
    first: turn(first, shift),
    days: lengthIn(there, years, leap),
  };
  const worked = onPage(ask, g, page, problems);
  if (!worked) return undefined;
  if (styleOf(c) === "sheets") return { answer: worked.answer, reads: ["sheets[0]"] };
  const mark = ask === "weekday-of-date" ? markOn(c, g.date as number) : [];
  return { answer: worked.answer, reads: [...pageReads(c), ...mark] };
}

/** onPage answers a question of a month page, or of a strip, from the dates it shows. */
function onPage(ask: CalendarQuestion["ask"], g: Obj, c: CalendarScene, problems: Problems) {
  if (ask === "count-weekday") return countWeekday(g, c, problems);
  return ask === "weekday-of-date" ? weekdayOfDate(g, c, problems) : dateAfter(g, c, problems);
}

/** checkFirst reads the givens of first-weekday. */
function checkFirst(givens: unknown, scene: unknown, problems: Problems): void {
  if (scene !== undefined)
    problems.push("scene: first-weekday reads no scene; the statement tells it all");
  if (!isObj(givens)) {
    problems.push(
      'givens: must give the days and the counts, as {"days": 30, "counts": {"Sun": 5, "Mon": 4}}',
    );
    return;
  }
  only(givens, ["days", "counts"], "givens", problems, "the givens of first-weekday");
  if (givens.days === 28)
    problems.push(
      "givens.days: in 28 days each weekday comes four times, whatever the 1st is; it is 29 to 31",
    );
  else if (givens.days !== undefined) int(givens.days, "givens.days", problems, 29, 31);
  const counts = givens.counts;
  if (!isObj(counts)) {
    problems.push('givens.counts: must give how many times weekdays come, as {"Sun": 5, "Mon": 4}');
    return;
  }
  only(counts, weekdays, "givens.counts", problems, "the weekdays, Mon to Sun");
  const named = Object.keys(counts);
  if (named.length < 1 || named.length > 4)
    problems.push("givens.counts: must name from one to four weekdays");
  for (const w of weekdays)
    if (counts[w] !== undefined) int(counts[w], `givens.counts.${w}`, problems, 4, 5);
}

/** firstWeekday tries every weekday for the 1st of a month whose weekdays come as told. */
function firstWeekday(givens: DaysGivens): Proof {
  const told = Object.entries(givens.counts!) as [Weekday, number][];
  const tried = givens.days === undefined ? monthLengths : [givens.days];
  const fits = weekdays.filter((first) =>
    tried.some((days) => {
      const page: CalendarScene = { kind: "calendar", first, days };
      return told.every(([weekday, times]) => timesOf(page, weekday) === times);
    }),
  );
  if (fits.length === 1) return solved({ text: dayWords[fits[0]!] }, []);
  return unsolved(
    fits.length === 0
      ? `no month${givens.days === undefined ? "" : ` of ${givens.days} days`} has its weekdays so`
      : `the 1st may be a ${fits.map((w) => dayWords[w]).join(" or a ")}`,
    [],
    fits.map((w) => ({ text: dayWords[w] })),
  );
}

/** checkTimes reads the member and the givens of weekday-times. */
function checkTimes(q: Obj, givens: unknown, scene: unknown, problems: Problems): void {
  oneOf(q.is, ["most", "fewest"], "question.is", problems);
  if (scene !== undefined)
    problems.push("scene: weekday-times reads no scene; the statement tells it all");
  if (!isObj(givens)) {
    problems.push('givens: must give the days in a row, as {"days": 31}');
    return;
  }
  only(givens, ["days"], "givens", problems, "the givens of weekday-times");
  int(givens.days, "givens.days", problems, 7, yearMost);
}

const takes: Record<
  "sheets" | "page" | "across" | "weekday-of-date" | "months" | "count-weekday" | "days-between",
  readonly string[]
> = {
  sheets: ["days", "sheet", "is"],
  page: ["days", "from", "month"],
  across: ["days", "back", "leap"],
  "weekday-of-date": ["date", "month", "leap", "years"],
  months: ["months", "sheet"],
  "count-weekday": ["weekday", "month", "leap"],
  "days-between": ["both", "leap"],
};

/** takenBy names the givens a question takes of a scene. */
function takenBy(q: CalendarQuestion, sheets: boolean): keyof typeof takes {
  if (q.ask === "weekday-of-date" || q.ask === "count-weekday" || q.ask === "days-between")
    return q.ask;
  if (q.ask === "month-after" || q.ask === "month-before") return "months";
  if (q.ask === "date-after" && q.across === true) return "across";
  return sheets ? "sheets" : "page";
}

/** checkStyle refuses a question of a calendar of a style it does not read. */
function checkStyle(q: CalendarQuestion, g: Obj, style: CalendarStyle, problems: Problems): void {
  const { ask } = q;
  const sheets = style === "sheets";
  if ((ask === "month-after" || ask === "month-before") && !sheets)
    problems.push(`style: ${ask} counts from torn-off sheets, not a ${style}`);
  if ((ask === "weekday-after" || ask === "weekday-before") && !sheets)
    problems.push(`style: ${ask} counts from torn-off sheets; a ${style} shows the weekdays`);
  if (ask === "days-between" && !sheets)
    problems.push(`style: days-between reads two torn-off sheets, not a ${style}`);
  if (ask === "date-after") {
    if (q.across === true && !sheets)
      problems.push(`style: date-after across months counts from a torn-off sheet, not a ${style}`);
    else if (g.month !== undefined && style !== "month")
      problems.push(`style: date-after in another month reads a month page, not a ${style}`);
  }
  const page = ask === "weekday-of-date" || ask === "count-weekday";
  const oneSheet = sheets && ask === "weekday-of-date" && g.month !== undefined;
  if (page && style !== "month" && !oneSheet)
    problems.push(
      `style: ${ask} reads a month page, not ${sheets ? "torn-off sheets" : "a strip"}`,
    );
}

/** work answers a question of a scene, or lists why it cannot. */
function work(
  q: CalendarQuestion,
  givens: unknown,
  c: CalendarScene,
  problems: Problems,
): Worked | undefined {
  if (givens !== undefined && !isObj(givens)) {
    problems.push("givens: must be an object");
    return undefined;
  }
  const g: Obj = givens ?? {};
  const style = styleOf(c);
  const sheets = style === "sheets";
  const taken = takenBy(q, sheets);
  only(
    g,
    takes[taken],
    "givens",
    problems,
    `the givens of ${q.ask} ${taken === "across" ? "across months" : `on ${sheets ? "torn-off sheets" : `a ${style}`}`}`,
  );
  checkStyle(q, g, style, problems);
  if (q.ask === "weekday-of-date" || q.ask === "count-weekday")
    for (const m of ["leap", "years"] as const)
      if (g[m] !== undefined && g.month === undefined)
        problems.push(`givens.${m}: ${q.ask} reads it beside givens.month, the month asked about`);
  if (problems.length > 0) return undefined;
  if (q.ask === "month-after" || q.ask === "month-before") return monthOn(q.ask, g, c, problems);
  if (q.ask === "days-between") return daysBetween(g, c, problems);
  if (taken === "across") return dateAcross(g, c, problems);
  if (g.month !== undefined) return inMonth(q.ask, g, c, problems);
  return sheets ? onSheets(q.ask, g, c, problems) : onPage(q.ask, g, c, problems);
}

function check(question: unknown, givens: unknown, scene: CalendarScene | undefined): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  if (!read) return problems;
  if (read.ask === "first-weekday") {
    checkFirst(givens, scene, problems);
    return problems;
  }
  if (read.ask === "weekday-times") {
    checkTimes(read.q, givens, scene, problems);
    return problems;
  }
  if (read.ask === "same-date" || read.ask === "how-many-dates") {
    if (givens !== undefined && !isObj(givens)) problems.push("givens: must be an object");
    const g = isObj(givens) ? givens : {};
    if (read.ask === "same-date") checkSameDate(read.q, g, scene, problems);
    else checkHowManyDates(g, scene !== undefined, problems);
    return problems;
  }
  if (read.ask === "date-after") flagOf(read.q.across, "question.across", problems);
  if (scene) work(read.q as CalendarQuestion, givens, scene, problems);
  else sceneless(read.ask, "a scene of calendar", problems);
  return problems;
}

function solve(
  scene: CalendarScene | undefined,
  question: CalendarQuestion,
  told: CalendarGivens | undefined,
): Proof {
  if (question.ask === "same-date")
    return solveSameDate(scene, question, (told ?? {}) as SameDateGivens);
  if (question.ask === "how-many-dates") return solveHowManyDates(told as HowManyDatesGivens);
  const givens = told as DaysGivens;
  if (question.ask === "first-weekday") return firstWeekday(givens);
  if (question.ask === "weekday-times") {
    // Whole weeks hold each weekday once; the days left over hold some of them once more.
    const weeks = givens.days! / 7;
    return solved({ number: question.is === "most" ? Math.ceil(weeks) : Math.floor(weeks) }, []);
  }
  if (!scene) return noScene;
  const worked = work(question, givens, scene, [])!;
  return solved(worked.answer, worked.reads);
}

/**
 * The facts of a calendar are its sheets, or the members of its page that
 * show what a date is — its first weekday, its days, its blots, its
 * question marks — and its marks.
 */
function facts(scene: CalendarScene): string[] {
  if (styleOf(scene) === "sheets") return (scene.sheets ?? []).map((_, i) => `sheets[${i}]`);
  return [...pageReads(scene), ...(scene.marks ?? []).map((_, i) => `marks[${i}]`)];
}

/** calendarSolver counts the days of the week: the questions of CalendarQuestion. */
export const calendarSolver: Solver<CalendarScene, CalendarQuestion, CalendarGivens | undefined> = {
  name: "calendar",
  kinds: ["calendar"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
