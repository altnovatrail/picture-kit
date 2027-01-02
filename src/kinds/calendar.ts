import type { Drawn, Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, type Tongue } from "../lang.ts";
import { type Pen, textWidth } from "../pen.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems, text } from "../read.ts";
import { counted, type Gender, noun, ordinalRu } from "../ru.ts";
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
import { n, type P } from "../svg.ts";
import { checkThing, drawThing, nounOf, type Thing, wordOf } from "../things.ts";
import { article, capital } from "../words.ts";

/**
 * A calendar: a month page, its dates in rows of weeks under the names of
 * the days, the 1st under the weekday the scene names; or a strip of days
 * in a row, one after another, past the end of a month into the next; or
 * torn-off sheets, each with a month, a date and a weekday. A date may be
 * coloured or carry a thing, a "?" may stand in place of a date, and an ink
 * blot may cover one. Dates are named by their number, weekdays by their
 * first three letters: "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun". A
 * month page's first is the weekday of the 1st, and a strip's the weekday of
 * its first cell, the date start, not of the 1st; monthFirst, which the picture
 * does not show, may give a strip the weekday of the 1st, and the check then
 * holds the two against each other. A month page may show "?" in place of the
 * names of some weekdays above their columns, as a torn-off sheet may in place
 * of its weekday.
 */
export const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
export type Weekday = (typeof weekdays)[number];
export const calendarStyles = ["month", "strip", "sheets"] as const;
export type CalendarStyle = (typeof calendarStyles)[number];
export const sheetAsks = ["day", "weekday", "month"] as const;
export type Mark = { day: number; color?: ColorName; thing?: Thing };
export type Sheet = {
  month?: string;
  day?: number;
  weekday?: Weekday;
  ask?: (typeof sheetAsks)[number];
};
export type CalendarScene = {
  kind: "calendar";
  style?: CalendarStyle;
  month?: string;
  /** The weekday of the 1st on a month page, and of the first cell, the date start, on a strip. */
  first?: Weekday;
  days?: number;
  weekStart?: "Mon" | "Sun";
  /** On a strip alone: the weekday of the 1st of the month it starts in, for the check of first. */
  monthFirst?: Weekday;
  start?: number;
  count?: number;
  marks?: Mark[];
  ask?: number[];
  blots?: number[];
  sheets?: Sheet[];
  color?: ColorName;
  askWeekdays?: Weekday[];
};

export const dayWords: Record<Weekday, string> = {
  Mon: "Monday",
  Tue: "Tuesday",
  Wed: "Wednesday",
  Thu: "Thursday",
  Fri: "Friday",
  Sat: "Saturday",
  Sun: "Sunday",
};

/** The members each style takes besides kind and style. */
const styleMembers: Record<CalendarStyle, readonly string[]> = {
  month: ["month", "first", "days", "weekStart", "marks", "ask", "blots", "color", "askWeekdays"],
  strip: [
    "month",
    "first",
    "monthFirst",
    "days",
    "start",
    "count",
    "marks",
    "ask",
    "blots",
    "color",
  ],
  sheets: ["sheets", "color"],
};

const monthMost = 12;
const stripMost = 14;
const sheetsMost = 5;
const askMost = 10;
const cellW = 64;
const cellH = 52;
const dateSize = 21;

function styleOf(c: CalendarScene): CalendarStyle {
  return c.style ?? "month";
}

/** ordinal writes a date as words read it: 1st, 2nd, 3rd, 4th, 11th, 22nd. */
export function ordinal(d: number): string {
  const teen = d % 100 >= 11 && d % 100 <= 13;
  const end = teen ? "th" : d % 10 === 1 ? "st" : d % 10 === 2 ? "nd" : d % 10 === 3 ? "rd" : "th";
  return `${d}${end}`;
}

/** columnsOf is the order of the weekdays across a month page. */
export function columnsOf(c: CalendarScene): Weekday[] {
  return c.weekStart === "Sun" ? ["Sun", ...weekdays.slice(0, 6)] : [...weekdays];
}

/** cellOf is the row and the column, from 0, of a date on a month page. */
export function cellOf(c: CalendarScene, day: number): { row: number; col: number } {
  const offset = columnsOf(c).indexOf(c.first!);
  const i = offset + day - 1;
  return { row: Math.floor(i / 7), col: i % 7 };
}

function rowsOf(c: CalendarScene): number {
  return cellOf(c, c.days!).row + 1;
}

/** datesOf lists the dates a month page or a strip shows, in order. */
export function datesOf(c: CalendarScene): number[] {
  if (styleOf(c) === "strip") {
    const days = c.days ?? 31;
    return Array.from({ length: c.count! }, (_, i) => ((c.start! - 1 + i) % days) + 1);
  }
  return Array.from({ length: c.days! }, (_, i) => i + 1);
}

/** weekdayOf is the weekday of the i-th cell of a strip, from 0. */
function weekdayOf(first: Weekday, i: number): Weekday {
  return weekdays[(weekdays.indexOf(first) + i) % 7]!;
}

// --- checking ---------------------------------------------------------------

function checkDays(
  value: unknown,
  path: string,
  shown: readonly number[],
  most: number,
  problems: Problems,
): number[] {
  const out: number[] = [];
  list(value, path, problems, 1, most).forEach((d, i) => {
    const before = problems.length;
    const day = int(d, `${path}[${i}]`, problems, 1, 31);
    if (problems.length > before) return;
    if (!shown.includes(day)) problems.push(`${path}[${i}]: the calendar shows no date ${day}`);
    else if (out.includes(day)) problems.push(`${path}[${i}]: names the ${ordinal(day)} twice`);
    out.push(day);
  });
  return out;
}

/** checkMonthFirst holds the weekday of a strip's first cell against that of the 1st of its month. */
function checkMonthFirst(scene: Obj, start: number, problems: Problems): void {
  const before = problems.length;
  const monthFirst = oneOf(scene.monthFirst, weekdays, "monthFirst", problems);
  if (scene.first === undefined)
    problems.push("monthFirst: holds the weekday in first to account; give first");
  if (problems.length > before) return;
  const due = weekdayOf(monthFirst, start - 1);
  if (scene.first !== due)
    problems.push(
      `first: the strip starts on the ${ordinal(start)}, a ${dayWords[due]} where the 1st is a ${dayWords[monthFirst]}, not a ${String(dayWords[scene.first as Weekday])}`,
    );
}

function checkPage(scene: Obj, style: "month" | "strip", problems: Problems): void {
  const before = problems.length;
  if (scene.month !== undefined) text(scene.month, "month", problems, monthMost);
  if (style === "month") {
    if (scene.first === undefined)
      problems.push(`first: give the weekday of the 1st: ${weekdays.join(", ")}`);
    else oneOf(scene.first, weekdays, "first", problems);
    int(scene.days, "days", problems, 28, 31);
    if (scene.weekStart !== undefined)
      oneOf(scene.weekStart, ["Mon", "Sun"], "weekStart", problems);
    if (scene.askWeekdays !== undefined) {
      const seen = new Set<unknown>();
      list(scene.askWeekdays, "askWeekdays", problems, 1, 7).forEach((w, i) => {
        const before = problems.length;
        oneOf(w, weekdays, `askWeekdays[${i}]`, problems);
        if (problems.length > before) return;
        if (seen.has(w)) problems.push(`askWeekdays[${i}]: names ${String(w)} twice`);
        seen.add(w);
      });
    }
  } else {
    if (scene.first !== undefined) oneOf(scene.first, weekdays, "first", problems);
    const days = scene.days === undefined ? 31 : int(scene.days, "days", problems, 28, 31);
    const start = int(scene.start, "start", problems, 1, 31);
    int(scene.count, "count", problems, 2, stripMost);
    if (start > days) problems.push(`start: a month of ${days} days has no date ${start}`);
    else if (scene.monthFirst !== undefined) checkMonthFirst(scene, start, problems);
  }
  if (problems.length > before) return;
  const shown = datesOf(scene as unknown as CalendarScene);
  const asked =
    scene.ask === undefined ? [] : checkDays(scene.ask, "ask", shown, askMost, problems);
  const blots =
    scene.blots === undefined ? [] : checkDays(scene.blots, "blots", shown, 31, problems);
  blots.forEach((d, i) => {
    if (asked.includes(d))
      problems.push(`blots[${i}]: the ${ordinal(d)} is asked; a blot covers a date not asked`);
  });
  if (blots.length > 0 && blots.length === shown.length)
    problems.push("blots: at least one date must show");
  if (scene.marks === undefined) return;
  const marked: number[] = [];
  list(scene.marks, "marks", problems, 1, 31).forEach((m, i) => {
    const path = `marks[${i}]`;
    if (!isObj(m)) {
      problems.push(`${path}: must be a mark: a day and a colour, a thing or both`);
      return;
    }
    only(m, ["day", "color", "thing"], path, problems);
    const b = problems.length;
    const day = int(m.day, `${path}.day`, problems, 1, 31);
    if (problems.length === b) {
      if (!shown.includes(day)) problems.push(`${path}.day: the calendar shows no date ${day}`);
      else if (marked.includes(day))
        problems.push(`${path}.day: the ${ordinal(day)} is marked twice`);
      else if (blots.includes(day))
        problems.push(`${path}.day: the ${ordinal(day)} is under a blot; mark a date that shows`);
      marked.push(day);
    }
    if (m.color === undefined && m.thing === undefined)
      problems.push(`${path}: give a colour, a thing or both`);
    if (m.color !== undefined && !isColor(m.color))
      problems.push(`${path}.color: must be a colour: ${colorNames.join(", ")}`);
    if (m.thing !== undefined) {
      checkThing(m.thing, `${path}.thing`, problems);
      if (isObj(m.thing) && (m.thing.ask === true || m.thing.empty === true))
        problems.push(`${path}.thing: must be an object or a drawn thing; a "?" goes in ask`);
    }
  });
}

function checkSheets(scene: Obj, problems: Problems): void {
  list(scene.sheets, "sheets", problems, 1, sheetsMost).forEach((s, i) => {
    const path = `sheets[${i}]`;
    if (!isObj(s)) {
      problems.push(`${path}: must be a sheet: a month, a day, a weekday`);
      return;
    }
    only(s, ["month", "day", "weekday", "ask"], path, problems);
    const asked =
      s.ask === undefined ? undefined : oneOf(s.ask, sheetAsks, `${path}.ask`, problems);
    if (s.month !== undefined) text(s.month, `${path}.month`, problems, 9);
    if (s.day !== undefined) int(s.day, `${path}.day`, problems, 1, 31);
    if (s.weekday !== undefined) oneOf(s.weekday, weekdays, `${path}.weekday`, problems);
    if (asked !== undefined && s[asked] !== undefined)
      problems.push(
        `${path}.${asked}: the sheet asks its ${asked}, so it shows none; leave ${asked} out`,
      );
    if (s.day === undefined && asked !== "day")
      problems.push(`${path}.day: give the date, or "ask": "day"`);
  });
}

// --- drawing ----------------------------------------------------------------

/** blot draws an ink blot, its shape fixed by the date it covers. */
function blot(pen: Pen, cx: number, cy: number, r: number, seed: number): void {
  const k = 11;
  const pts: P[] = [];
  for (let j = 0; j < k; j++) {
    const a = (j * 2 * Math.PI) / k;
    const rr = r * (1 + 0.16 * Math.sin(3 * a + seed) + 0.09 * Math.cos(5 * a + 2 * seed));
    pts.push({ x: cx + rr * Math.cos(a), y: cy + rr * 0.86 * Math.sin(a) });
  }
  const mid = (a: P, b: P): P => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const start = mid(pts[k - 1]!, pts[0]!);
  let d = `M${n(start.x)} ${n(start.y)}`;
  for (let j = 0; j < k; j++) {
    const m = mid(pts[j]!, pts[(j + 1) % k]!);
    d += `Q${n(pts[j]!.x)} ${n(pts[j]!.y)} ${n(m.x)} ${n(m.y)}`;
  }
  pen.el("path", {
    d: `${d}Z`,
    fill: colors.black.fill,
    stroke: ink,
    "stroke-width": 1.5,
    "stroke-linejoin": "round",
    class: "blot",
  });
  const drop = (seed * 1.7) % (2 * Math.PI);
  pen.el("circle", {
    cx: cx + r * 1.22 * Math.cos(drop),
    cy: cy + r * 0.95 * Math.sin(drop),
    r: r * 0.12,
    fill: colors.black.fill,
  });
}

type Look = { mark?: Mark; ask: boolean; blot: boolean };

/** date draws what a cell shows: its number, a "?" or a blot, its colour and its thing. */
function date(pen: Pen, day: number, look: Look, x: number, y: number, w: number, h: number): void {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const fill = look.mark?.color;
  if (fill)
    pen.el("rect", {
      x: x + 4,
      y: y + 4,
      width: w - 8,
      height: h - 8,
      rx: 8,
      fill: colors[fill].fill,
      stroke: ink,
      "stroke-width": 1.5,
      class: "marked",
    });
  if (look.blot) {
    blot(pen, cx, cy, Math.min(w, h) * 0.33, day);
    return;
  }
  const thing = look.mark?.thing;
  // A thing stands in the upper right corner of a wide cell, the date moved
  // down and left; in a narrow cell it stands under the date.
  const wide = w >= 56;
  const side = wide ? 22 : 20;
  const tx = thing === undefined || !wide ? cx : x + w * 0.36;
  const ty = thing === undefined ? cy : wide ? y + h * 0.64 : y + h * 0.33;
  if (look.ask)
    drawThing(pen, { ask: true }, tx, ty, Math.min(40, thing === undefined ? h - 10 : 28));
  else pen.text(tx, ty, String(day), { size: dateSize, fill: fill ? textOn(fill) : ink });
  if (thing === undefined) return;
  if (wide) drawThing(pen, thing, x + w - side / 2 - 6, y + side / 2 + 6, side);
  else drawThing(pen, thing, cx, y + h * 0.75, side);
}

function lookOf(c: CalendarScene, day: number): Look {
  return {
    ...(c.marks?.find((m) => m.day === day) ? { mark: c.marks.find((m) => m.day === day)! } : {}),
    ask: c.ask?.includes(day) ?? false,
    blot: c.blots?.includes(day) ?? false,
  };
}

/** band draws the coloured top of a page with the month's name, round at its top corners. */
function band(pen: Pen, c: CalendarScene, width: number, height: number): void {
  const r = 10;
  const colour = c.color ?? "red";
  pen.el("path", {
    d: `M0 ${n(height)}V${r}A${r} ${r} 0 0 1 ${r} 0H${n(width - r)}A${r} ${r} 0 0 1 ${n(width)} ${r}V${n(height)}Z`,
    fill: colors[colour].fill,
  });
  if (c.month)
    pen.text(width / 2, height / 2, monthOf(c.month, pen.tongue).drawn, {
      size: 22,
      fill: textOn(colour),
    });
}

function monthPage(pen: Pen, c: CalendarScene): Drawn {
  const rows = rowsOf(c);
  const width = 7 * cellW;
  const top = c.month ? 44 : 20;
  const head = 32;
  const grid = top + head;
  const height = grid + rows * cellH;
  pen.el("rect", { x: 0, y: 0, width, height, rx: 10, fill: "#ffffff" });
  band(pen, c, width, top);
  pen.el("rect", { x: 0, y: top, width, height: head, fill: soft });
  columnsOf(c).forEach((w, i) => {
    if (c.askWeekdays?.includes(w))
      drawThing(pen, { ask: true }, (i + 0.5) * cellW, top + head / 2, 28);
    else
      pen.text((i + 0.5) * cellW, top + head / 2, shortOf(w, pen.tongue), {
        size: 15,
        weight: 700,
      });
  });
  for (let day = 1; day <= c.days!; day++) {
    const { row, col } = cellOf(c, day);
    date(pen, day, lookOf(c, day), col * cellW, grid + row * cellH, cellW, cellH);
  }
  let lines = "";
  for (let i = 1; i < 7; i++) lines += `M${i * cellW} ${n(top)}V${n(height)}`;
  for (let r = 0; r < rows; r++) lines += `M0 ${n(grid + r * cellH)}H${width}`;
  pen.el("path", { d: lines, stroke: ink, "stroke-width": 1.5, fill: "none", class: "grid" });
  pen.el("path", { d: `M0 ${n(top)}H${width}`, stroke: ink, "stroke-width": outline });
  pen.el("rect", {
    x: 0,
    y: 0,
    width,
    height,
    rx: 10,
    fill: "none",
    stroke: ink,
    "stroke-width": outline,
  });
  return { width, height };
}

function stripPage(pen: Pen, c: CalendarScene): Drawn {
  const k = c.count!;
  const w = Math.min(72, Math.floor((640 - 2 * margin) / k));
  const width = k * w;
  const top = c.month ? 40 : 0;
  const head = c.first ? 30 : 0;
  const h = 56;
  const height = top + head + h;
  pen.el("rect", { x: 0, y: 0, width, height, rx: 10, fill: "#ffffff" });
  if (c.month) band(pen, c, width, top);
  if (c.first) {
    pen.el("path", {
      d:
        top > 0
          ? `M0 ${top}H${width}V${top + head}H0Z`
          : `M0 ${head}V10A10 10 0 0 1 10 0H${width - 10}A10 10 0 0 1 ${width} 10V${head}Z`,
      fill: soft,
    });
    for (let i = 0; i < k; i++)
      pen.text((i + 0.5) * w, top + head / 2, shortOf(weekdayOf(c.first, i), pen.tongue), {
        size: 15,
      });
  }
  datesOf(c).forEach((day, i) => {
    date(pen, day, lookOf(c, day), i * w, top + head, w, h);
  });
  let lines = "";
  for (let i = 1; i < k; i++) lines += `M${i * w} ${top}V${height}`;
  if (c.first) lines += `M0 ${top + head}H${width}`;
  pen.el("path", { d: lines, stroke: ink, "stroke-width": 1.5, fill: "none", class: "grid" });
  if (c.month) pen.el("path", { d: `M0 ${top}H${width}`, stroke: ink, "stroke-width": outline });
  pen.el("rect", {
    x: 0,
    y: 0,
    width,
    height,
    rx: 10,
    fill: "none",
    stroke: ink,
    "stroke-width": outline,
  });
  return { width, height };
}

function sheetsPage(pen: Pen, c: CalendarScene): Drawn {
  const sheets = c.sheets!;
  const k = sheets.length;
  const gap = 18;
  const w = Math.min(140, Math.floor((640 - 2 * margin - (k - 1) * gap) / k));
  const h = 176;
  const colour = c.color ?? "red";
  sheets.forEach((s, i) => {
    const x = i * (w + gap);
    const y = 10;
    pen.el("rect", {
      x,
      y,
      width: w,
      height: h,
      rx: 8,
      fill: "#ffffff",
      stroke: ink,
      "stroke-width": outline,
      class: "sheet",
    });
    // The band with the month's name, square below, round at the top.
    pen.el("path", {
      d: `M${x} ${y + 40}V${y + 8}A8 8 0 0 1 ${x + 8} ${y}H${x + w - 8}A8 8 0 0 1 ${x + w} ${y + 8}V${y + 40}Z`,
      fill: colors[colour].fill,
      stroke: ink,
      "stroke-width": outline,
      "stroke-linejoin": "round",
    });
    // Two rings that hold the sheet to the pad.
    for (const rx of [x + w * 0.3, x + w * 0.7]) {
      pen.el("rect", {
        x: rx - 4,
        y: y - 10,
        width: 8,
        height: 20,
        rx: 4,
        fill: colors.gray.fill,
        stroke: ink,
        "stroke-width": 2,
      });
    }
    const cx = x + w / 2;
    if (s.ask === "month") drawThing(pen, { ask: true }, cx, y + 23, 30);
    else if (s.month)
      pen.text(cx, y + 23, monthOf(s.month, pen.tongue).drawn, { size: 18, fill: textOn(colour) });
    if (s.ask === "day") drawThing(pen, { ask: true }, cx, y + 92, 66);
    else if (s.day !== undefined) pen.text(cx, y + 92, String(s.day), { size: 58 });
    if (s.ask === "weekday") drawThing(pen, { ask: true }, cx, y + 148, 34);
    else if (s.weekday) {
      const words =
        pen.tongue.lang === "ru" ? capital(weekdaysRu[s.weekday].nom) : dayWords[s.weekday];
      // A long name of a day is made smaller to keep within its sheet.
      const size = Math.min(
        w < 120 ? 15 : 18,
        Math.floor(((w - 8) / textWidth(words, 1)) * 10) / 10,
      );
      pen.text(cx, y + 148, words, { size });
    }
  });
  return { width: k * w + (k - 1) * gap, height: h + 10 };
}

// --- words in Russian -------------------------------------------------------

/** A weekday in Russian: short as a calendar heads its column, and in the cases the words take. */
type DayRu = { short: string; nom: string; gen: string; ins: string };

function day(short: string, nom: string, gen: string, ins: string): DayRu {
  return { short, nom, gen, ins };
}

export const weekdaysRu: Readonly<Record<Weekday, DayRu>> = {
  Mon: day("Пн", "понедельник", "понедельника", "понедельником"),
  Tue: day("Вт", "вторник", "вторника", "вторником"),
  Wed: day("Ср", "среда", "среды", "средой"),
  Thu: day("Чт", "четверг", "четверга", "четвергом"),
  Fri: day("Пт", "пятница", "пятницы", "пятницей"),
  Sat: day("Сб", "суббота", "субботы", "субботой"),
  Sun: day("Вс", "воскресенье", "воскресенья", "воскресеньем"),
};

const monthsRu: Readonly<Record<string, string>> = {
  January: "январь",
  February: "февраль",
  March: "март",
  April: "апрель",
  May: "май",
  June: "июнь",
  July: "июль",
  August: "август",
  September: "сентябрь",
  October: "октябрь",
  November: "ноябрь",
  December: "декабрь",
};

/** shortOf is a weekday as a calendar heads its column: "Mon", "Пн". */
function shortOf(w: Weekday, tongue: Tongue): string {
  return tongue.lang === "ru" ? weekdaysRu[w].short : w;
}

/**
 * monthOf gives the month a scene writes in the language: as drawn, "Июль", "Июнь – Июль"; as
 * said, "июль". Each English name of a month is the calendar's own word; a text with other words
 * is the scene's own, which the tongue gives.
 */
export function monthOf(text: string, tongue: Tongue): { drawn: string; said: string } {
  if (tongue.lang === "en") return { drawn: text, said: text };
  const said = text.replace(/\p{L}+/gu, (w) => (Object.hasOwn(monthsRu, w) ? monthsRu[w]! : w));
  if (/\p{Script=Latin}{2}/u.test(said)) {
    const own = tongue.own(text);
    return { drawn: own, said: own };
  }
  return { drawn: said.replace(/\p{L}+/gu, capital), said };
}

/** A colour after "закрашено": "жёлтым". */
const byColorRu: Readonly<Record<ColorName, string>> = {
  red: "красным",
  orange: "оранжевым",
  yellow: "жёлтым",
  green: "зелёным",
  blue: "синим",
  purple: "фиолетовым",
  pink: "розовым",
  brown: "коричневым",
  gray: "серым",
  white: "белым",
  black: "чёрным",
};

const dayNoun = noun("m", "день", "дня", "дней", "дни");
const row = noun("m", "ряд", "ряда", "рядов", "ряды");
const sheet = noun("m", "листок", "листка", "листков", "листки");

/** past is a short past participle in a gender: "закрашен", "закрашена", "закрашено". */
function past(stem: string, g: Gender): string {
  return `${stem}${g === "m" ? "" : g === "f" ? "а" : "о"}`;
}

/**
 * The place a mark stands at, said as the subject of its sentence, with its gender; aside when its
 * words end in a phrase set off by commas, which a verb after them closes with one.
 */
type Place = { words: string; g: Gender; aside?: boolean };

function sayMarksRu(c: CalendarScene, place: (day: number) => Place): string[] {
  return (c.marks ?? []).map((m) => {
    const at = place(m.day);
    const coloured = m.color ? `${past("закрашен", at.g)} ${byColorRu[m.color]}` : "";
    const thing =
      m.thing === undefined
        ? ""
        : `на ${at.g === "f" ? "ней" : "нём"} ${past("нарисован", nounOf(m.thing).g)} ${wordOf(m.thing, 1, "ru")}`;
    const comma = at.aside ? "," : "";
    if (coloured && thing) return `${at.words}${comma} ${coloured}, и ${thing}.`;
    return `${at.words}${coloured ? `${comma} ${coloured}` : `: ${thing}`}.`;
  });
}

function sayCellRu(c: CalendarScene, day: number): string {
  if (c.ask?.includes(day)) return "?";
  if (c.blots?.includes(day)) return "клякса";
  return String(day);
}

/** dateRu names a date as the words read it: "14-е число". */
const dateRu = (d: number): Place => ({ words: `${d}-е число`, g: "n" });

function describeRu(c: CalendarScene, tongue: Tongue): string {
  const style = styleOf(c);
  if (style === "sheets") {
    const sheets = c.sheets!;
    const one = (s: Sheet) =>
      [
        s.ask === "month" ? "?" : s.month === undefined ? undefined : monthOf(s.month, tongue).said,
        s.ask === "day" ? "?" : s.day,
        s.ask === "weekday" ? "?" : s.weekday ? weekdaysRu[s.weekday].nom : undefined,
      ]
        .filter((x) => x !== undefined)
        .join(", ");
    if (sheets.length === 1) return `Листок отрывного календаря: ${one(sheets[0]!)}.`;
    return `${capital(counted(sheets.length, sheet))} отрывного календаря в ряд. ${sheets
      .map((s, i) => `Листок ${i + 1}: ${one(s)}.`)
      .join(" ")}`;
  }
  if (style === "strip") {
    const dates = datesOf(c);
    const cells = dates.map(
      (d, i) => `${c.first ? `${weekdaysRu[weekdayOf(c.first, i)].nom} ` : ""}${sayCellRu(c, d)}`,
    );
    const where = (day: number): Place => {
      const i = dates.indexOf(day);
      return c.ask?.includes(day)
        ? {
            words: `${capital(ordinalRu(i + 1, "f"))} клетка, со знаком вопроса`,
            g: "f",
            aside: true,
          }
        : dateRu(day);
    };
    return [
      `Полоска календаря${c.month ? ` с подписью «${monthOf(c.month, tongue).drawn}»` : ""}: ${counted(dates.length, dayNoun)} подряд, слева направо: ${cells.join(", ")}.`,
      ...sayMarksRu(c, where),
    ].join(" ");
  }
  const cols = columnsOf(c);
  const rows = rowsOf(c);
  const asked = c.askWeekdays ?? [];
  const columns =
    asked.length === 0
      ? `столбцы от ${weekdaysRu[cols[0]!].gen} до ${weekdaysRu[cols[6]!].gen}`
      : `7 столбцов, слева направо подписаны: ${cols.map((w) => (asked.includes(w) ? "?" : weekdaysRu[w].nom)).join(", ")}`;
  const under = (col: number) =>
    asked.length === 0 ? `под ${weekdaysRu[cols[col]!].ins}` : `в столбце ${col + 1}`;
  const head = `Страница календаря${c.month ? ` за ${monthOf(c.month, tongue).said}` : ""}: ${counted(c.days!, dayNoun)}, ${counted(rows, row)}, по ряду на неделю, ${columns}.`;
  const hidden = (c.ask?.length ?? 0) + (c.blots?.length ?? 0) > 0;
  const out = [head];
  if (!hidden)
    out.push(
      `1-е число стоит в первом ряду ${under(cellOf(c, 1).col)}, дальше числа идут по порядку, по ряду на неделю, до ${c.days}-го.`,
    );
  else
    for (let r = 0; r < rows; r++) {
      const cells: string[] = [];
      for (let col = 0; col < 7; col++) {
        const day = r * 7 + col - cols.indexOf(c.first!) + 1;
        cells.push(day >= 1 && day <= c.days! ? sayCellRu(c, day) : "пусто");
      }
      out.push(`Ряд ${r + 1}: ${cells.join(", ")}.`);
    }
  const where = (day: number): Place => {
    if (!c.ask?.includes(day)) return dateRu(day);
    const { row, col } = cellOf(c, day);
    return { words: `Знак вопроса в ряду ${row + 1} ${under(col)}`, g: "m" };
  };
  out.push(...sayMarksRu(c, where));
  return out.join(" ");
}

// --- words ------------------------------------------------------------------

function sayMarks(c: CalendarScene, place: (day: number) => string): string[] {
  return (c.marks ?? []).map((m) => {
    const what: string[] = [];
    if (m.color) what.push(`is coloured ${colors[m.color].word}`);
    if (m.thing !== undefined) what.push(`has ${article(wordOf(m.thing))} drawn on it`);
    return `${place(m.day)} ${what.join(" and ")}.`;
  });
}

function sayCell(c: CalendarScene, day: number): string {
  if (c.ask?.includes(day)) return "?";
  if (c.blots?.includes(day)) return "a blot";
  return String(day);
}

export const calendar: Kind = {
  kind: "calendar",
  languages: ["en", "ru"],
  members: [
    "kind",
    "style",
    "month",
    "first",
    "monthFirst",
    "days",
    "weekStart",
    "start",
    "count",
    "marks",
    "ask",
    "blots",
    "sheets",
    "color",
    "askWeekdays",
  ],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    const before = problems.length;
    const style =
      scene.style === undefined ? "month" : oneOf(scene.style, calendarStyles, "style", problems);
    if (problems.length > before) return;
    for (const m of this.members) {
      if (m === "kind" || m === "style" || scene[m] === undefined) continue;
      if (!styleMembers[style].includes(m))
        problems.push(
          `${m}: a calendar of style "${style}" has no ${m}; it has ${styleMembers[style].join(", ")}`,
        );
    }
    if (scene.color !== undefined && !isColor(scene.color))
      problems.push(`color: must be a colour: ${colorNames.join(", ")}`);
    if (problems.length > before) return;
    if (style === "sheets") checkSheets(scene, problems);
    else checkPage(scene, style, problems);
  },
  draw(scene: Obj, pen: Pen) {
    const c = scene as unknown as CalendarScene;
    const sub = pen.sub();
    const style = styleOf(c);
    const drawn =
      style === "month"
        ? monthPage(sub, c)
        : style === "strip"
          ? stripPage(sub, c)
          : sheetsPage(sub, c);
    pen.place(sub, margin, margin);
    return { width: drawn.width + 2 * margin, height: drawn.height + 2 * margin };
  },
  describe(scene: Obj, tongue: Tongue = english) {
    const c = scene as unknown as CalendarScene;
    if (tongue.lang === "ru") return describeRu(c, tongue);
    const style = styleOf(c);
    if (style === "sheets") {
      const sheets = c.sheets!;
      const one = (s: Sheet) =>
        [
          s.ask === "month" ? "?" : s.month,
          s.ask === "day" ? "?" : s.day,
          s.ask === "weekday" ? "?" : s.weekday ? dayWords[s.weekday] : undefined,
        ]
          .filter((x) => x !== undefined)
          .join(", ");
      if (sheets.length === 1) return `A torn-off calendar sheet: ${one(sheets[0]!)}.`;
      return `${sheets.length} torn-off calendar sheets in a row. ${sheets
        .map((s, i) => `Sheet ${i + 1}: ${one(s)}.`)
        .join(" ")}`;
    }
    if (style === "strip") {
      const dates = datesOf(c);
      const cells = dates.map(
        (d, i) => `${c.first ? `${dayWords[weekdayOf(c.first, i)]} ` : ""}${sayCell(c, d)}`,
      );
      const where = (day: number) => {
        const i = dates.indexOf(day);
        return c.ask?.includes(day)
          ? `The ${ordinal(i + 1)} cell, with the question mark,`
          : `The ${ordinal(day)}`;
      };
      return [
        `A strip of ${dates.length} days in a row${c.month ? `, headed ${c.month}` : ""}, from the left: ${cells.join(", ")}.`,
        ...sayMarks(c, where),
      ].join(" ");
    }
    const cols = columnsOf(c);
    const rows = rowsOf(c);
    // Once a weekday's name is asked, a column is named by its place, never by its weekday.
    const asked = c.askWeekdays ?? [];
    const columns =
      asked.length === 0
        ? `the columns from ${dayWords[cols[0]!]} to ${dayWords[cols[6]!]}`
        : `in 7 columns headed, from left to right: ${cols.map((w) => (asked.includes(w) ? "?" : dayWords[w])).join(", ")}`;
    const under = (col: number) =>
      asked.length === 0 ? `under ${dayWords[cols[col]!]}` : `in the ${ordinal(col + 1)} column`;
    const head = `A calendar page${c.month ? ` for ${c.month}` : ""}: ${c.days} days in ${rows} rows of weeks, ${columns}.`;
    const hidden = (c.ask?.length ?? 0) + (c.blots?.length ?? 0) > 0;
    const out = [head];
    if (!hidden)
      out.push(
        `The 1st is in the first row ${under(cellOf(c, 1).col)}, and the dates follow in order, a row for each week, up to the ${ordinal(c.days!)}.`,
      );
    else
      for (let r = 0; r < rows; r++) {
        const cells: string[] = [];
        for (let col = 0; col < 7; col++) {
          const day = r * 7 + col - cols.indexOf(c.first!) + 1;
          cells.push(day >= 1 && day <= c.days! ? sayCell(c, day) : "empty");
        }
        out.push(`Row ${r + 1}: ${cells.join(", ")}.`);
      }
    const where = (day: number) => {
      if (!c.ask?.includes(day)) return `The ${ordinal(day)}`;
      const { row, col } = cellOf(c, day);
      return `The question mark in row ${row + 1} ${under(col)}`;
    };
    out.push(...sayMarks(c, where));
    return out.join(" ");
  },
};
