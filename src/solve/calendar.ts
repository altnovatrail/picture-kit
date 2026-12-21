import {
  type CalendarScene,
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
import { noScene, type Proof, type Solver, solved, type Value } from "./proof.ts";
import { askOf, sceneless } from "./question.ts";

/** A day a count starts from on a month page or a strip: a date, or the nth of a weekday. */
export type DayRef = number | { weekday: Weekday; nth: number };

/**
 * The givens of the calendar: days, how many days are counted; on torn-off
 * sheets, sheet, the index of the sheet the statement names (the first
 * when left out), and is, which day that sheet is — today, yesterday or
 * tomorrow, today when left out —, the count running from today; on a
 * month page or a strip, from, the day the count runs from; and for
 * weekday-of-date, date, when the page marks or asks no one date.
 */
export type CalendarGivens = {
  days?: number;
  sheet?: number;
  is?: "today" | "yesterday" | "tomorrow";
  from?: DayRef;
  date?: number;
  /** month-after and month-before: how many months are counted. */
  months?: number;
  /** count-weekday: the weekday whose dates are counted. */
  weekday?: Weekday;
};

/** The months of a year in order, as a torn-off sheet names them. */
export const months = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

/**
 * The questions of the days of the week. A weekday answers as a text of its
 * whole name, "Monday", as a child reads it, though a scene names it by three
 * letters; a date as a number.
 *
 * - `weekday-after`, `weekday-before`: the weekday givens.days after or
 *   before today, on torn-off sheets, the week going round; it reads the
 *   sheet the statement names, which shows its weekday, and the sheet that
 *   asks the weekday, if one does, whose date must be the day counted to.
 * - `weekday-of-date`: the weekday of a date on a month page, a weekday.
 * - `date-after`: the date givens.days after a day: today on torn-off sheets,
 *   the sheet that asks the date, if one does, showing the weekday counted
 *   to; or givens.from on a month page or a strip, within the dates it shows.
 * - `month-after`, `month-before`: the month givens.months after or before
 *   the month of a torn-off sheet, the year going round, a text of its whole
 *   name, "January"; it reads the sheet's month and day, and the sheet that
 *   asks the month, if one does, whose day must be the same. A sheet with a
 *   weekday is refused: months later the weekday is not known.
 * - `count-weekday`: how many dates of a month page fall on givens.weekday,
 *   a number, reading its first weekday and its days; a page that marks,
 *   asks or blots a date tells what the question does not read, and is
 *   refused.
 *
 * A page is read whole — its first weekday, its days, its blots and its
 * question marks —, and of its marks the one on a date the question names.
 * Torn-off sheets show no month's length, so a count past the 28th of a
 * month, or into another month, is refused.
 */
export type CalendarQuestion = {
  ask:
    | "weekday-after"
    | "weekday-before"
    | "weekday-of-date"
    | "date-after"
    | "month-after"
    | "month-before"
    | "count-weekday";
};

const members = {
  "weekday-after": [],
  "weekday-before": [],
  "weekday-of-date": [],
  "date-after": [],
  "month-after": [],
  "month-before": [],
  "count-weekday": [],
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

function onSheets(ask: CalendarQuestion["ask"], g: Obj, c: CalendarScene, problems: Problems) {
  const sheets = c.sheets!;
  const before = problems.length;
  const n = int(g.days, "givens.days", problems, 1, 31);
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
        `sheets[${t}].day: the sheet shows the ${ordinal(target.day)}, and the day counted to is the ${date >= 1 ? ordinal(date) : "day before the 1st"}`,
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

/** countWeekday counts the dates of a month page that fall on a weekday. */
function countWeekday(g: Obj, c: CalendarScene, problems: Problems): Worked | undefined {
  const before = problems.length;
  const weekday = oneOf(g.weekday, weekdays, "givens.weekday", problems);
  for (const m of ["marks", "ask", "blots", "askWeekdays"] as const)
    if (c[m] !== undefined)
      problems.push(`${m}: count-weekday reads the month's dates, not its ${m}`);
  if (problems.length > before) return undefined;
  const cols = columnsOf(c);
  const count = datesOf(c).filter((d) => cols[cellOf(c, d).col] === weekday).length;
  return { answer: { number: count }, reads: pageReads(c) };
}

const takes: Record<
  "sheets" | "page" | "weekday-of-date" | "months" | "count-weekday",
  readonly string[]
> = {
  sheets: ["days", "sheet", "is"],
  page: ["days", "from"],
  "weekday-of-date": ["date"],
  months: ["months", "sheet"],
  "count-weekday": ["weekday"],
};

/** work answers a question of a scene, or lists why it cannot. */
function work(
  ask: CalendarQuestion["ask"],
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
  const byMonths = ask === "month-after" || ask === "month-before";
  only(
    g,
    takes[
      ask === "weekday-of-date" || ask === "count-weekday"
        ? ask
        : byMonths
          ? "months"
          : sheets
            ? "sheets"
            : "page"
    ],
    "givens",
    problems,
    `the givens of ${ask} on ${sheets ? "torn-off sheets" : `a ${style}`}`,
  );
  if (byMonths && !sheets)
    problems.push(`style: ${ask} counts from torn-off sheets, not a ${style}`);
  if ((ask === "weekday-after" || ask === "weekday-before") && !sheets)
    problems.push(`style: ${ask} counts from torn-off sheets; a ${style} shows the weekdays`);
  if ((ask === "weekday-of-date" || ask === "count-weekday") && style !== "month")
    problems.push(
      `style: ${ask} reads a month page, not ${sheets ? "torn-off sheets" : "a strip"}`,
    );
  if (problems.length > 0) return undefined;
  if (byMonths) return monthOn(ask, g, c, problems);
  if (ask === "count-weekday") return countWeekday(g, c, problems);
  if (sheets) return onSheets(ask, g, c, problems);
  return ask === "weekday-of-date" ? weekdayOfDate(g, c, problems) : dateAfter(g, c, problems);
}

function check(question: unknown, givens: unknown, scene: CalendarScene | undefined): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  if (read && scene) work(read.ask, givens, scene, problems);
  else if (read) sceneless(read.ask, "a scene of calendar", problems);
  return problems;
}

function solve(
  scene: CalendarScene | undefined,
  question: CalendarQuestion,
  givens: CalendarGivens,
): Proof {
  if (!scene) return noScene;
  const worked = work(question.ask, givens, scene, [])!;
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
export const calendarSolver: Solver<CalendarScene, CalendarQuestion, CalendarGivens> = {
  name: "calendar",
  kinds: ["calendar"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
