import { SceneError } from "../error.ts";
import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, narrowWide, Tongue } from "../lang.ts";
import { isObject, objects } from "../objects.ts";
import { type Pen, textWidth } from "../pen.ts";
import {
  int,
  isObj,
  largestNumber,
  list,
  type Obj,
  oneOf,
  only,
  type Problems,
  text,
} from "../read.ts";
import { counted, listRu, noun, plural } from "../ru.ts";
import { type ColorName, colors, faint, ink, outline, soft, textOn } from "../style.ts";
import { n } from "../svg.ts";
import { nounOf, wordOf } from "../things.ts";
import { article, listOf } from "../words.ts";

/**
 * Timeline: time drawn left to right, in one of two styles. In bars, a line of time runs from
 * `from` to `to`, marked every `step`, and each row, one under another, holds bars from a start
 * to an end — shows, lessons, the times a friend is busy or free — or the departures of a bus
 * that leaves first at `first` and then every `every`, until `last` if it stops; `means` says
 * whether bars show when each is busy or free, and `slot` is a stretch of time of a length, a
 * meeting or a game, drawn as a dashed bar with "?" above the line: when it can be is to find.
 * In jobs, cards of jobs stand in columns with arrows from a job to one that must wait for it,
 * each card with how long its job takes, and `workers` people may work at once, each on one job
 * at a time to its end.
 *
 * The unit is min or h, or day for jobs; with unit clock the times are clock times, "9:30", and
 * lengths are minutes. Every start, end and departure lies on a mark of the line, so that the
 * picture shows it exactly; a value read off the picture is in the words too, which say every
 * time and length.
 */
export const timelineStyles = ["bars", "jobs"] as const;
export const timelineUnits = ["min", "h", "day", "clock"] as const;
export type TimelineUnit = (typeof timelineUnits)[number];
export type Time = number | string;
export type TimelineBar = { start: Time; end: Time; label?: string };
export type TimelineRow = {
  label: string;
  thing?: string;
  bars?: TimelineBar[];
  first?: Time;
  every?: number;
  last?: Time;
};
export type Job = { label: string; thing?: string; length?: number };
export type Before = { from: string; to: string };
export type TimelineScene = {
  kind: "timeline";
  style?: "bars" | "jobs";
  unit?: TimelineUnit;
  from?: Time;
  to?: Time;
  step?: number;
  means?: "busy" | "free";
  rows?: TimelineRow[];
  slot?: { label: string; length: number };
  jobs?: Job[];
  arrows?: Before[];
  workers?: number;
};

const barMembers = ["from", "to", "step", "means", "rows", "slot"];
const jobMembers = ["jobs", "arrows", "workers"];
const mostRows = 8;
const mostBars = 4;
const mostJobs = 8;
const mostArrows = 12;
const mostWorkers = 4;
const mostTicks = 48;
const latest = 9999;
const rowLabelMost = 12;
const jobLabelMost = 8;

export const styleOf = (s: TimelineScene): "bars" | "jobs" => s.style ?? "bars";
export const unitOf = (s: TimelineScene): TimelineUnit => s.unit ?? "min";
export const isClock = (s: TimelineScene): boolean => unitOf(s) === "clock";

// --- times ------------------------------------------------------------------------------------

const clockPattern = /^([01]?\d|2[0-3]):([0-5]\d)$/;

/** isClockTime tells whether a value is a clock time of the day, "9:30". */
export function isClockTime(value: unknown): value is string {
  return typeof value === "string" && clockPattern.test(value);
}

/** timeOf is a time of the scene as a number: minutes after midnight for a clock time. */
export function timeOf(value: Time): number {
  if (typeof value === "number") return value;
  const m = clockPattern.exec(value)!;
  return Number(m[1]) * 60 + Number(m[2]);
}

/** clockText writes minutes after midnight as a clock does: "9:05". */
export function clockText(minutes: number): string {
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;
}

/** timeText writes a time as the words say it: "9:30", or "40 min" after the start of the line. */
export function timeText(s: TimelineScene, t: number, tongue: Tongue = english): string {
  return isClock(s) ? clockText(t) : `${t} ${unitWord(s, tongue)}`;
}

const daysRu = noun("m", "день", "дня", "дней", "дни");
const unitsRu: Readonly<Record<TimelineUnit, string>> = {
  min: "мин",
  h: "ч",
  day: "дн.",
  clock: "мин",
};

/** unitWord is the unit of the line of time, as the picture writes it under the line. */
function unitWord(s: TimelineScene, tongue: Tongue): string {
  return tongue.lang === "ru" ? unitsRu[unitOf(s)] : unitOf(s);
}

/** lengthText writes a length of time: "45 min", "2 h", "1 day", "3 days"; "3 дня" in Russian. */
export function lengthText(s: TimelineScene, d: number, tongue: Tongue = english): string {
  const unit = unitOf(s);
  if (tongue.lang === "ru") return unit === "day" ? counted(d, daysRu) : `${d} ${unitsRu[unit]}`;
  if (unit === "clock") return `${d} min`;
  if (unit === "day") return `${d} ${d === 1 ? "day" : "days"}`;
  return `${d} ${unit}`;
}

/** barsOf is a row's bars as numbers. */
export function barsOf(row: TimelineRow): { start: number; end: number }[] {
  return (row.bars ?? []).map((b) => ({ start: timeOf(b.start), end: timeOf(b.end) }));
}

export const isPeriodic = (row: TimelineRow): boolean => row.every !== undefined;

/**
 * departures lists when a row's bus leaves from the time `from` to the time `to`, both counted:
 * first, then every `every`, up to its last if it has one. It stops after `most` departures.
 */
export function departures(
  row: TimelineRow,
  from: number,
  to: number,
  most = Number.POSITIVE_INFINITY,
): number[] {
  const first = timeOf(row.first!);
  const every = row.every!;
  const end = row.last === undefined ? to : Math.min(to, timeOf(row.last));
  const out: number[] = [];
  const k0 = from <= first ? 0 : Math.ceil((from - first) / every);
  for (let t = first + k0 * every; t <= end && out.length < most; t += every) out.push(t);
  return out;
}

/** jobIndex is the index of the job a label names, or -1. */
export function jobIndex(s: TimelineScene, label: string): number {
  return (s.jobs ?? []).findIndex((j) => j.label === label);
}

/** before lists, for each job, the jobs that must be done before it. */
export function beforeOf(s: TimelineScene): number[][] {
  const out = (s.jobs ?? []).map((): number[] => []);
  for (const a of s.arrows ?? []) out[jobIndex(s, a.to)]!.push(jobIndex(s, a.from));
  return out;
}

/**
 * levelsOf gives each job its level, the most arrows on a way into it, or the jobs of a circle of
 * arrows when there is one, in their order round it.
 */
export function levelsOf(s: TimelineScene): { levels: number[] } | { circle: number[] } {
  const before = beforeOf(s);
  const levels: number[] = before.map(() => -1);
  const state: number[] = before.map(() => 0);
  const path: number[] = [];
  let circle: number[] | undefined;
  const visit = (j: number): number => {
    if (state[j] === 2) return levels[j]!;
    if (state[j] === 1) {
      circle ??= path.slice(path.indexOf(j));
      return 0;
    }
    state[j] = 1;
    path.push(j);
    let level = 0;
    for (const b of before[j]!) level = Math.max(level, visit(b) + 1);
    path.pop();
    state[j] = 2;
    levels[j] = level;
    return level;
  };
  before.forEach((_, j) => {
    visit(j);
  });
  return circle ? { circle: circle.reverse() } : { levels };
}

// --- the check --------------------------------------------------------------------------------

function timeValue(s: Obj, value: unknown, path: string, problems: Problems): number | undefined {
  if (s.unit === "clock") {
    if (!isClockTime(value)) {
      problems.push(`${path}: must be a clock time, as "9:30"`);
      return undefined;
    }
    return timeOf(value);
  }
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0 || value > latest) {
    problems.push(`${path}: must be a whole number from 0 to ${latest}`);
    return undefined;
  }
  return value;
}

function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) [x, y] = [y, x % y];
  return x;
}

/** stepOf is the step of the marks: the scene's, or the largest that every time lies on. */
export function stepOf(s: TimelineScene): number {
  if (s.step !== undefined) return s.step;
  const from = timeOf(s.from!);
  const to = timeOf(s.to!);
  let g = to - from;
  for (const row of s.rows ?? []) {
    for (const b of barsOf(row)) g = gcd(gcd(g, b.start - from), b.end - from);
    if (isPeriodic(row)) for (const t of departures(row, from, to)) g = gcd(g, t - from);
  }
  return g;
}

function checkBar(
  s: Obj,
  b: unknown,
  path: string,
  problems: Problems,
): { start: number; end: number } | undefined {
  if (!isObj(b)) {
    problems.push(
      `${path}: must be a bar, as {"start": ${s.unit === "clock" ? '"9:00", "end": "10:00"' : '10, "end": 25'}}`,
    );
    return undefined;
  }
  only(b, ["start", "end", "label"], path, problems, "a bar");
  const before = problems.length;
  const start = timeValue(s, b.start, `${path}.start`, problems);
  const end = timeValue(s, b.end, `${path}.end`, problems);
  if (b.label !== undefined) text(b.label, `${path}.label`, problems, rowLabelMost);
  if (problems.length > before || start === undefined || end === undefined) return undefined;
  if (end <= start) {
    problems.push(`${path}.end: a bar ends after it starts`);
    return undefined;
  }
  return { start, end };
}

function checkRow(
  s: Obj,
  row: unknown,
  i: number,
  axis: { from: number; to: number },
  problems: Problems,
): void {
  const path = `rows[${i}]`;
  if (!isObj(row)) {
    problems.push(`${path}: must be a row, as {"label": "Lions", "bars": [...]}`);
    return;
  }
  only(row, ["label", "thing", "bars", "first", "every", "last"], path, problems, "a row");
  text(row.label, `${path}.label`, problems, rowLabelMost);
  if (row.thing !== undefined && (typeof row.thing !== "string" || !isObject(row.thing)))
    problems.push(`${path}.thing: must be an object of the list, as "transport.bus"`);
  const periodic = row.every !== undefined || row.first !== undefined || row.last !== undefined;
  if (periodic === (row.bars !== undefined)) {
    problems.push(`${path}: holds either bars, or the departures of a bus: first and every`);
    return;
  }
  if (periodic) {
    const first = timeValue(s, row.first, `${path}.first`, problems);
    int(row.every, `${path}.every`, problems, 1, largestNumber);
    if (first !== undefined && (first < axis.from || first > axis.to))
      problems.push(`${path}.first: must lie on the line of time, from its start to its end`);
    if (row.last !== undefined) {
      const last = timeValue(s, row.last, `${path}.last`, problems);
      if (last !== undefined && first !== undefined && last < first)
        problems.push(`${path}.last: the last departure comes after the first`);
    }
    return;
  }
  let end = Number.NEGATIVE_INFINITY;
  list(row.bars, `${path}.bars`, problems, 1, mostBars).forEach((b, j) => {
    const bar = checkBar(s, b, `${path}.bars[${j}]`, problems);
    if (!bar) return;
    if (bar.start < axis.from || bar.end > axis.to)
      problems.push(`${path}.bars[${j}]: must lie on the line of time, from its start to its end`);
    if (bar.start < end)
      problems.push(
        `${path}.bars[${j}]: the bars of a row go from left to right, none over another`,
      );
    end = bar.end;
  });
}

function checkBars(scene: Obj, problems: Problems): void {
  for (const key of jobMembers)
    if (scene[key] !== undefined) problems.push(`${key}: belongs to the style jobs`);
  if (scene.unit === "day") problems.push("unit: a line of time is in min, h or clock");
  const before = problems.length;
  const from = timeValue(scene, scene.from, "from", problems);
  const to = timeValue(scene, scene.to, "to", problems);
  if (from !== undefined && to !== undefined && to <= from)
    problems.push("to: the line of time ends after it starts");
  if (scene.means !== undefined) oneOf(scene.means, ["busy", "free"], "means", problems);
  if (problems.length > before) return;
  const axis = { from: from!, to: to! };
  list(scene.rows, "rows", problems, 1, mostRows).forEach((row, i) => {
    checkRow(scene, row, i, axis, problems);
  });
  if (scene.slot !== undefined) {
    if (!isObj(scene.slot))
      problems.push('slot: must be a stretch of time, as {"label": "Meeting", "length": 60}');
    else {
      only(scene.slot, ["label", "length"], "slot", problems, "a slot");
      text(scene.slot.label, "slot.label", problems, rowLabelMost);
      int(scene.slot.length, "slot.length", problems, 1, axis.to - axis.from);
    }
  }
  if (scene.step !== undefined) int(scene.step, "step", problems, 1, axis.to - axis.from);
  if (problems.length > before) return;
  const s = scene as unknown as TimelineScene;
  const step = stepOf(s);
  if ((axis.to - axis.from) % step !== 0)
    problems.push(
      `step: the line of time, ${axis.to - axis.from} long, is no whole number of steps of ${step}`,
    );
  else if ((axis.to - axis.from) / step > mostTicks)
    problems.push(
      `step: ${(axis.to - axis.from) / step} marks are too many to draw; ${s.step === undefined ? "put the times on fewer marks, as every 5 or 10" : "use a larger step"}`,
    );
  const off = (t: number) => (t - axis.from) % step !== 0;
  s.rows!.forEach((row, i) => {
    barsOf(row).forEach((b, j) => {
      if (off(b.start) || off(b.end))
        problems.push(
          `rows[${i}].bars[${j}]: starts or ends between two marks of the line; use a step they lie on`,
        );
    });
    if (isPeriodic(row) && departures(row, axis.from, axis.to).some((t) => off(t)))
      problems.push(
        `rows[${i}]: a departure lies between two marks of the line; use a step they lie on`,
      );
  });
  if (problems.length > before) return;
  problems.push(...barsLayout(s).problems);
}

function checkJobs(scene: Obj, problems: Problems): void {
  const start = problems.length;
  for (const key of barMembers)
    if (scene[key] !== undefined) problems.push(`${key}: belongs to the style bars`);
  if (scene.unit === "clock") problems.push("unit: jobs take min, h or days");
  const labels = new Set<string>();
  list(scene.jobs, "jobs", problems, 2, mostJobs).forEach((job, i) => {
    const path = `jobs[${i}]`;
    if (!isObj(job)) {
      problems.push(`${path}: must be a job, as {"label": "Wash", "length": 10}`);
      return;
    }
    only(job, ["label", "thing", "length"], path, problems, "a job");
    const label = text(job.label, `${path}.label`, problems, jobLabelMost);
    if (labels.has(label)) problems.push(`${path}.label: "${label}" names another job too`);
    labels.add(label);
    if (job.thing !== undefined && (typeof job.thing !== "string" || !isObject(job.thing)))
      problems.push(`${path}.thing: must be an object of the list, as "thing.bucket"`);
    if (job.length !== undefined) int(job.length, `${path}.length`, problems, 1, largestNumber);
  });
  const jobs = Array.isArray(scene.jobs) ? scene.jobs.filter((j) => isObj(j)) : [];
  const timed = jobs.filter((j) => j.length !== undefined).length;
  if (timed > 0 && timed < jobs.length) problems.push("jobs: give every job its length, or none");
  if (scene.workers !== undefined) int(scene.workers, "workers", problems, 1, mostWorkers);
  const seen = new Set<string>();
  if (scene.arrows !== undefined)
    list(scene.arrows, "arrows", problems, 1, mostArrows).forEach((a, k) => {
      const path = `arrows[${k}]`;
      if (!isObj(a)) {
        problems.push(`${path}: must be an arrow, as {"from": "Wash", "to": "Dry"}`);
        return;
      }
      only(a, ["from", "to"], path, problems, "an arrow");
      for (const end of ["from", "to"] as const)
        if (!labels.has(a[end] as string))
          problems.push(`${path}.${end}: must name a job by its label: ${[...labels].join(", ")}`);
      if (a.from === a.to) problems.push(`${path}.to: an arrow goes to another job`);
      const key = `${a.from}>${a.to}`;
      if (seen.has(key)) problems.push(`${path}: joins the same jobs as another arrow`);
      seen.add(key);
    });
  if (problems.length > start) return;
  const s = scene as unknown as TimelineScene;
  const levels = levelsOf(s);
  if ("circle" in levels) {
    const names = levels.circle.map((j) => s.jobs![j]!.label);
    problems.push(`arrows: go round in a circle, ${names.join(", ")}, so no job of it could start`);
    return;
  }
  if (timed === 0 && s.workers !== undefined)
    problems.push("workers: a count of workers needs the length of every job");
  problems.push(...jobsLayout(s, levels.levels).problems);
}

// --- drawing bars -----------------------------------------------------------------------------

const rowHeight = 46;
const barHeight = 26;
const rowThing = 28;
const smallSize = 14;
/**
 * Setting is how wide the line of time is drawn, its rows' names with it, the sizes of its words, and
 * how far apart the labels of its marks stand at least. A narrow sheet takes the narrowest of its
 * settings that holds the scene and labels as many marks as the wide one, and the wide one when none
 * does: a line with fewer labels would be harder to read than one with smaller.
 */
type Setting = {
  widest: number;
  row: number;
  small: number;
  tick: number;
  apart: number;
  /** lines is in how many lines the labels of the marks may stand, by turns: one when none is given. */
  lines?: number;
};
const wideSetting: Setting = { widest: 616, row: 16, small: smallSize, tick: 14, apart: 10 };
const narrowSettings: readonly Setting[] = [narrowWide, 440, 480, 520, 560, 616].map((widest) => ({
  widest,
  row: 17,
  small: 16,
  tick: 15,
  apart: 5,
}));
/** A phone's sheet has larger labels, and stands them in two lines where one has no room for them. */
const phoneSettings: readonly Setting[] = [1, 2].flatMap((lines) =>
  [narrowWide, 424].map((widest) => ({ widest, row: 18, small: 17, tick: 17, apart: 6, lines })),
);
const rowColors: ColorName[] = [
  "blue",
  "red",
  "green",
  "orange",
  "purple",
  "pink",
  "brown",
  "yellow",
];
const widest = 616;

type BarsLayout = {
  setting: Setting;
  x0: number;
  x1: number;
  top: number;
  scale: number;
  labelEvery: number;
  /** unitGap is how far to the left of the first mark the word of the unit ends. */
  unitGap: number;
  /** lower is how far the labels of every second labelled mark stand under the others: 0 in one line. */
  lower: number;
  height: number;
  problems: string[];
};

function rowLabelWidth(
  s: TimelineScene,
  row: TimelineRow,
  tongue: Tongue,
  setting: Setting,
): number {
  const name = textWidth(tongue.own(row.label), setting.row) + (row.thing ? rowThing + 6 : 0);
  return Math.max(name, isPeriodic(row) ? textWidth(everyText(s, row, tongue), setting.small) : 0);
}

function everyText(s: TimelineScene, row: TimelineRow, tongue: Tongue): string {
  if (tongue.lang === "ru") return onceIn(s, row.every!);
  return `every ${lengthText(s, row.every!)}`;
}

/** onceIn says how often in Russian: "раз в 15 мин", "раз в час". */
function onceIn(s: TimelineScene, d: number): string {
  if (d === 1) return unitOf(s) === "h" ? "раз в час" : "раз в минуту";
  return `раз в ${lengthText(s, d, new Tongue("ru"))}`;
}

function tickText(s: TimelineScene, t: number): string {
  return isClock(s) ? clockText(t) : String(t);
}

/** isRound tells whether a length of time is one labels are written apart by: 15 min, an hour, 50. */
function isRound(s: TimelineScene, d: number): boolean {
  if (isClock(s)) return [5, 10, 15, 20, 30, 60, 120, 180, 240].includes(d);
  const e = 10 ** Math.floor(Math.log10(d));
  return [1, 2, 2.5, 5].includes(d / e);
}

function barsLayout(s: TimelineScene, tongue: Tongue = english): BarsLayout {
  const wide = barsLayoutIn(s, tongue, wideSetting);
  if (!tongue.narrow) return wide;
  const settings = [...(tongue.phone ? phoneSettings : []), ...narrowSettings];
  const lays = settings.map((setting) => barsLayoutIn(s, tongue, setting));
  return lays.find((l) => l.problems.length === 0 && l.labelEvery <= wide.labelEvery) ?? wide;
}

function barsLayoutIn(s: TimelineScene, tongue: Tongue, setting: Setting): BarsLayout {
  const { widest, small: smallSize, tick: tickLabelSize, row: rowLabelSize } = setting;
  const lines = setting.lines ?? 1;
  const problems: string[] = [];
  const rows = s.rows!;
  const from = timeOf(s.from!);
  const to = timeOf(s.to!);
  const step = stepOf(s);
  const unitLabel = isClock(s) ? 0 : textWidth(unitWord(s, tongue), tickLabelSize);
  // On a phone's sheet the first label is as wide as it is large, and the unit stands clear of it.
  const half = textWidth(tickText(s, from), tickLabelSize) / 2;
  const unitGap = lines > 1 || tongue.phone ? Math.max(18, half + 9) : 18;
  const labels = Math.max(
    unitLabel + unitGap - 18,
    ...rows.map((r) => rowLabelWidth(s, r, tongue, setting)),
  );
  const x0 = margin + labels + 18;
  const last = textWidth(tickText(s, to), tickLabelSize) / 2;
  const x1 = margin + widest - last;
  // English labels are short enough by their count of letters; a translation may be longer.
  if (x1 - x0 < widest / 2)
    problems.push("rows: their labels leave too little room for the line of time; shorten them");
  const scale = (x1 - x0) / (to - from);
  const ticks = (to - from) / step;
  const tickWidth =
    Math.max(
      textWidth(tickText(s, from), tickLabelSize),
      textWidth(tickText(s, to), tickLabelSize),
    ) + setting.apart;
  // Labels go on every k-th mark: the fewest that leave room for them, a round number of the unit
  // apart if one fits, as every hour of a clock.
  const fits = (k: number) => k * step * scale * lines >= tickWidth && ticks % k === 0;
  const ks = Array.from({ length: ticks }, (_, i) => i + 1);
  const labelEvery =
    ks.find((k) => fits(k) && isRound(s, k * step)) ?? ks.find((k) => fits(k)) ?? ticks;
  rows.forEach((row, i) => {
    barsOf(row).forEach((b, j) => {
      const w = (b.end - b.start) * scale;
      const label = row.bars![j]!.label;
      if (label !== undefined && textWidth(tongue.own(label), smallSize) + 10 > w)
        problems.push(
          `rows[${i}].bars[${j}].label: "${label}" is too wide for its bar; shorten it`,
        );
    });
  });
  const header = s.slot !== undefined || s.means !== undefined ? 44 : 0;
  if (s.slot !== undefined) {
    const w =
      slotWidth(s, scale) +
      textWidth(slotTitle(s, tongue), rowLabelSize) +
      10 +
      (s.means ? 30 + textWidth(meansWord(s, tongue), smallSize) + 24 : 0);
    if (w > widest - labels - 18)
      problems.push("slot: its label and bar do not fit above the line of time; shorten its label");
  }
  const top = margin + header;
  const lower = lines > 1 ? tickLabelSize + 3 : 0;
  const height = top + rows.length * rowHeight + 34 + lower + margin;
  return { setting, x0, x1, top, scale, labelEvery, unitGap, lower, height, problems };
}

function slotTitle(s: TimelineScene, tongue: Tongue): string {
  return `${tongue.own(s.slot!.label)}, ${lengthText(s, s.slot!.length, tongue)}:`;
}

function slotWidth(s: TimelineScene, scale: number): number {
  return Math.max(s.slot!.length * scale, 30);
}

const meansRu = { busy: "занято", free: "свободно" } as const;
const meansWord = (s: TimelineScene, tongue: Tongue): string =>
  tongue.lang === "ru" ? meansRu[s.means!] : s.means!;

function drawBars(s: TimelineScene, pen: Pen): { width: number; height: number } {
  const lay = barsLayout(s, pen.tongue);
  // The check laid the scene out in English; another language's words may need more room.
  if (lay.problems.length > 0) throw new SceneError(lay.problems);
  const { x0, x1, top, scale } = lay;
  const { widest, small: smallSize, tick: tickLabelSize, row: rowLabelSize } = lay.setting;
  const rows = s.rows!;
  const from = timeOf(s.from!);
  const to = timeOf(s.to!);
  const step = stepOf(s);
  const x = (t: number) => x0 + (t - from) * scale;
  const bottom = top + rows.length * rowHeight;
  rows.forEach((_, i) => {
    if (i % 2 === 0)
      pen.el("rect", {
        x: margin,
        y: top + i * rowHeight,
        width: x1 - margin + 4,
        height: rowHeight,
        fill: soft,
        rx: 6,
      });
  });
  for (let t = from, k = 0; t <= to; t += step, k++) {
    const labelled = k % lay.labelEvery === 0;
    const lower = (k / lay.labelEvery) % 2 === 1 ? lay.lower : 0;
    pen.el("path", {
      d: `M${n(x(t))} ${n(top)}V${n(bottom)}`,
      stroke: labelled ? "#b4bccb" : faint,
      "stroke-width": labelled ? 1.5 : 1,
      "stroke-dasharray": labelled ? "none" : "3 4",
    });
    // The line down to a label in the second row runs between two of the first: faint, not to be read as "1".
    if (lower > 0)
      pen.el("path", {
        d: `M${n(x(t))} ${n(bottom)}V${n(bottom + 9 + lower)}`,
        stroke: "#b4bccb",
        "stroke-width": 1.5,
      });
    pen.el("path", {
      d: `M${n(x(t))} ${n(bottom)}V${n(bottom + (labelled ? 9 : 5))}`,
      stroke: ink,
      "stroke-width": 2,
    });
    if (labelled)
      pen.text(x(t), bottom + 22 + lower, tickText(s, t), { size: tickLabelSize, weight: 600 });
  }
  pen.el("path", {
    d: `M${n(x0 - 6)} ${n(bottom)}H${n(x1 + 4)}`,
    stroke: ink,
    "stroke-width": outline,
    class: "axis",
  });
  if (!isClock(s))
    pen.text(x0 - lay.unitGap, bottom + 22, unitWord(s, pen.tongue), {
      size: tickLabelSize,
      weight: 600,
      anchor: "end",
    });
  rows.forEach((row, i) => {
    const cy = top + i * rowHeight + rowHeight / 2;
    const color = rowColors[i % rowColors.length]!;
    const periodic = isPeriodic(row);
    const nameY = periodic ? cy - 8 : cy;
    let lx = margin;
    if (row.thing) {
      pen.emoji(objects[row.thing]!.code, lx + rowThing / 2, nameY, rowThing);
      lx += rowThing + 6;
    }
    pen.text(lx, nameY, pen.tongue.own(row.label), { size: rowLabelSize, anchor: "start" });
    if (periodic) {
      pen.text(margin, cy + 12, everyText(s, row, pen.tongue), {
        size: smallSize,
        weight: 600,
        anchor: "start",
        fill: colors[color].dark,
      });
      const ts = departures(row, from, to);
      pen.add('<g class="departures">');
      pen.el("path", {
        d: `M${n(x(ts[0]!))} ${n(cy)}H${n(x(ts[ts.length - 1]!))}`,
        stroke: colors[color].fill,
        "stroke-width": 3,
      });
      for (const t of ts)
        pen.el("circle", {
          cx: x(t),
          cy,
          r: 7,
          fill: colors[color].fill,
          stroke: ink,
          "stroke-width": 2,
          class: "departure",
        });
      pen.add("</g>");
      return;
    }
    barsOf(row).forEach((b, j) => {
      pen.el("rect", {
        x: x(b.start),
        y: cy - barHeight / 2,
        width: (b.end - b.start) * scale,
        height: barHeight,
        rx: 6,
        fill: colors[color].fill,
        stroke: ink,
        "stroke-width": outline,
        class: "bar",
      });
      const label = row.bars![j]!.label;
      if (label !== undefined)
        pen.text((x(b.start) + x(b.end)) / 2, cy, pen.tongue.own(label), {
          size: smallSize,
          fill: textOn(color),
        });
    });
  });
  drawHeader(s, pen, lay);
  return { width: margin + widest + margin, height: lay.height };
}

function drawHeader(s: TimelineScene, pen: Pen, lay: BarsLayout): void {
  const cy = margin + 18;
  if (s.means !== undefined) {
    pen.el("rect", {
      x: lay.x0,
      y: cy - 9,
      width: 24,
      height: 18,
      rx: 5,
      fill: colors.gray.fill,
      stroke: ink,
      "stroke-width": 2,
    });
    pen.text(lay.x0 + 30, cy, meansWord(s, pen.tongue), {
      size: lay.setting.small,
      anchor: "start",
    });
  }
  if (s.slot === undefined) return;
  const w = slotWidth(s, lay.scale);
  const bx = lay.x1 - w;
  pen.add('<g class="slot">');
  pen.el("rect", {
    x: bx,
    y: cy - barHeight / 2,
    width: w,
    height: barHeight,
    rx: 6,
    fill: "#ffffff",
    stroke: ink,
    "stroke-width": outline,
    "stroke-dasharray": "7 5",
  });
  pen.text(bx + w / 2, cy, "?", { size: 18 });
  pen.add("</g>");
  pen.text(bx - 10, cy, slotTitle(s, pen.tongue), { size: lay.setting.row, anchor: "end" });
}

// --- drawing jobs -----------------------------------------------------------------------------

const cardHeight = 92;
const cardGap = 18;
const columnGap = 40;
const jobThing = 32;
const jobLabelSize = 16;
const workersBand = 46;

type P = { x: number; y: number };

type JobsLayout = {
  w: number;
  at: P[];
  /** paths are the points each arrow goes through, from its job's card to the next one's. */
  paths: P[][];
  columns: number[];
  width: number;
  height: number;
  problems: string[];
};

function cardWidth(s: TimelineScene, tongue: Tongue): number {
  const words = s.jobs!.flatMap((j) => [
    textWidth(tongue.own(j.label), jobLabelSize),
    j.length === undefined ? 0 : textWidth(lengthText(s, j.length, tongue), smallSize) + 16,
  ]);
  return Math.max(76, ...words.map((w) => w + 14));
}

/**
 * columnsOf puts each job in a column: after every job before it, and as near to the jobs that
 * wait for it as that allows, so that an arrow skips as few columns as it can.
 */
function columnsOf(s: TimelineScene, levels: readonly number[]): number[] {
  const after: number[][] = levels.map(() => []);
  beforeOf(s).forEach((bs, j) => {
    for (const b of bs) after[b]!.push(j);
  });
  const columns = [...levels];
  const order = levels.map((_, j) => j).sort((a, b) => levels[b]! - levels[a]!);
  for (const j of order)
    if (after[j]!.length > 0) columns[j] = Math.min(...after[j]!.map((k) => columns[k]!)) - 1;
  return columns;
}

/** A node of a column: a job's card, or the place an arrow passes through a column it skips. */
type Node = { job?: number; arrow?: number; before: number[] };

const passHeight = 20;

/**
 * jobsLayout puts the cards in columns, an arrow that skips a column through a place of its own
 * there, and orders each column by where the nodes before it stand, so that arrows cross little.
 */
function jobsLayout(
  s: TimelineScene,
  levels: readonly number[],
  tongue: Tongue = english,
): JobsLayout {
  const problems: string[] = [];
  const jobs = s.jobs!;
  const w = cardWidth(s, tongue);
  const columns = columnsOf(s, levels);
  const count = Math.max(...columns) + 1;
  const nodes: Node[] = jobs.map((_, j) => ({ job: j, before: [] }));
  const column: number[] = [...columns];
  const route: number[][] = [];
  (s.arrows ?? []).forEach((a, k) => {
    const from = jobIndex(s, a.from);
    const to = jobIndex(s, a.to);
    let last = from;
    const through: number[] = [];
    for (let c = columns[from]! + 1; c < columns[to]!; c++) {
      nodes.push({ arrow: k, before: [last] });
      column.push(c);
      last = nodes.length - 1;
      through.push(last);
    }
    nodes[to]!.before.push(last);
    route.push(through);
  });
  const after: number[][] = nodes.map(() => []);
  nodes.forEach((node, i) => {
    for (const b of node.before) after[b]!.push(i);
  });
  const rank: number[] = nodes.map((_, i) => i);
  const stacks: number[][] = Array.from({ length: count }, (_, c) =>
    nodes.flatMap((_, i) => (column[i] === c ? [i] : [])),
  );
  // One sweep from the left by the nodes before, one back from the right by the nodes after.
  const sweep = (c: number, near: number[][]) => {
    const weight = (i: number) => {
      const ns = near[i]!;
      return ns.length === 0 ? rank[i]! : ns.reduce((sum, b) => sum + rank[b]!, 0) / ns.length;
    };
    stacks[c]!.sort((a, b) => weight(a) - weight(b) || rank[a]! - rank[b]!);
    stacks[c]!.forEach((i, k) => {
      rank[i] = k;
    });
  };
  const before = nodes.map((node) => node.before);
  for (let c = 0; c < count; c++) sweep(c, before);
  for (let c = count - 2; c >= 0; c--) sweep(c, after);
  const heightOf = (i: number) => (nodes[i]!.job === undefined ? passHeight : cardHeight);
  const stackHeight = (stack: number[]) =>
    stack.reduce((h, i) => h + heightOf(i), 0) + Math.max(0, stack.length - 1) * cardGap;
  const inner = Math.max(...stacks.map((st) => stackHeight(st)));
  const band = s.workers === undefined ? 0 : workersBand;
  const at: P[] = nodes.map(() => ({ x: 0, y: 0 }));
  stacks.forEach((stack, c) => {
    let y = margin + band + (inner - stackHeight(stack)) / 2;
    for (const i of stack) {
      at[i] = { x: margin + c * (w + columnGap), y };
      y += heightOf(i) + cardGap;
    }
  });
  const mid = (i: number) => at[i]!.y + heightOf(i) / 2;
  const paths = (s.arrows ?? []).map((a, k) => {
    const from = jobIndex(s, a.from);
    const to = jobIndex(s, a.to);
    const points: P[] = [{ x: at[from]!.x + w, y: mid(from) }];
    for (const v of route[k]!)
      points.push({ x: at[v]!.x, y: mid(v) }, { x: at[v]!.x + w, y: mid(v) });
    points.push({ x: at[to]!.x, y: mid(to) });
    return points;
  });
  const width = margin + count * w + (count - 1) * columnGap + margin;
  if (width > widest + 2 * margin + 1)
    problems.push(
      `arrows: a chain of ${count} jobs, one after another, is ${Math.round(width - 2 * margin)} px wide, more than ${widest}; use fewer jobs in a chain or shorter labels`,
    );
  return {
    w,
    at: at.slice(0, jobs.length),
    paths,
    columns,
    width,
    height: margin + band + inner + margin,
    problems,
  };
}

const workersRu = noun("m", "работник", "работника", "работников", "работники");
const workerThings = ["person.girl", "person.boy", "person.child", "person.girl"];

function drawArrow(pen: Pen, points: readonly P[]): void {
  const a = points[points.length - 2]!;
  const b = points[points.length - 1]!;
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  const u = { x: (b.x - a.x) / len, y: (b.y - a.y) / len };
  const tip = { x: b.x - u.x * 3, y: b.y - u.y * 3 };
  const back = { x: tip.x - u.x * 12, y: tip.y - u.y * 12 };
  const line = [{ x: points[0]!.x + 3, y: points[0]!.y }, ...points.slice(1, -1), back];
  pen.add('<g class="arrow">');
  pen.el("path", {
    d: line.map((p, i) => `${i === 0 ? "M" : "L"}${n(p.x)} ${n(p.y)}`).join(""),
    fill: "none",
    stroke: ink,
    "stroke-width": outline,
    "stroke-linejoin": "round",
  });
  pen.el("path", {
    d: `M${n(tip.x)} ${n(tip.y)}L${n(back.x - u.y * 7)} ${n(back.y + u.x * 7)}L${n(back.x + u.y * 7)} ${n(back.y - u.x * 7)}Z`,
    fill: ink,
  });
  pen.add("</g>");
}

function drawJobs(s: TimelineScene, pen: Pen): { width: number; height: number } {
  const levels = levelsOf(s) as { levels: number[] };
  const lay = jobsLayout(s, levels.levels, pen.tongue);
  if (lay.problems.length > 0) throw new SceneError(lay.problems);
  const { w, at } = lay;
  if (s.workers !== undefined) {
    const cy = margin + 18;
    const title =
      pen.tongue.lang === "ru"
        ? `${counted(s.workers, workersRu)}:`
        : s.workers === 1
          ? "1 worker:"
          : `${s.workers} workers:`;
    pen.text(margin, cy, title, { size: jobLabelSize, anchor: "start" });
    let x = margin + textWidth(title, jobLabelSize) + 8;
    for (let k = 0; k < s.workers; k++) {
      pen.add('<g class="worker">');
      pen.emoji(objects[workerThings[k]!]!.code, x + 15, cy, 30);
      pen.add("</g>");
      x += 34;
    }
  }
  for (const points of lay.paths) drawArrow(pen, points);
  s.jobs!.forEach((job, j) => {
    const { x, y } = at[j]!;
    const color = rowColors[lay.columns[j]! % rowColors.length]!;
    pen.add('<g class="job">');
    pen.el("rect", {
      x,
      y,
      width: w,
      height: cardHeight,
      rx: 10,
      fill: "#ffffff",
      stroke: colors[color].fill,
      "stroke-width": 3,
    });
    pen.add("</g>");
    if (job.thing) pen.emoji(objects[job.thing]!.code, x + w / 2, y + 22, jobThing);
    pen.text(x + w / 2, y + (job.thing ? 50 : 34), pen.tongue.own(job.label), {
      size: jobLabelSize,
    });
    if (job.length !== undefined) {
      const words = lengthText(s, job.length, pen.tongue);
      const pw = textWidth(words, smallSize) + 14;
      pen.el("rect", {
        x: x + (w - pw) / 2,
        y: y + 63,
        width: pw,
        height: 20,
        rx: 10,
        fill: colors[color].fill,
      });
      pen.text(x + w / 2, y + 73, words, { size: smallSize, fill: textOn(color) });
    }
  });
  return { width: lay.width, height: lay.height };
}

// --- the words --------------------------------------------------------------------------------

function sayRow(s: TimelineScene, row: TimelineRow): string {
  const name = row.thing ? `${row.label} (${article(wordOf(row.thing))})` : row.label;
  if (isPeriodic(row)) {
    const last = row.last === undefined ? "" : `, the last at ${timeText(s, timeOf(row.last))}`;
    return `${name}: leaves at ${timeText(s, timeOf(row.first!))} and then every ${lengthText(s, row.every!)}${last}`;
  }
  const bars = barsOf(row).map((b, j) => {
    const label = row.bars![j]!.label;
    return `${timeText(s, b.start)} to ${timeText(s, b.end)}${label === undefined ? "" : ` (${label})`}`;
  });
  return `${name}: ${listOf(bars)}`;
}

function sayBars(s: TimelineScene): string {
  const from = timeOf(s.from!);
  const to = timeOf(s.to!);
  const span = isClock(s)
    ? `from ${clockText(from)} to ${clockText(to)}`
    : `from ${from} to ${to} ${unitOf(s)}`;
  const parts = [`A line of time ${span}, marked every ${lengthText(s, stepOf(s))}.`];
  if (s.means) parts.push(`Bars show when each is ${s.means}.`);
  parts.push(`Rows, from the top: ${s.rows!.map((r) => sayRow(s, r)).join("; ")}.`);
  if (s.slot)
    parts.push(
      `Above the line, ${article(s.slot.label.toLowerCase())} of ${lengthText(s, s.slot.length)}, a dashed bar with a question mark for when it is.`,
    );
  return parts.join(" ");
}

function sayJobs(s: TimelineScene): string {
  const jobs = s.jobs!.map((j) => {
    const name = j.thing ? `${j.label} (${article(wordOf(j.thing))})` : j.label;
    return j.length === undefined ? name : `${name}, ${lengthText(s, j.length)}`;
  });
  const timed = s.jobs!.some((j) => j.length !== undefined);
  const parts = [
    timed ? `Jobs and how long each takes: ${jobs.join("; ")}.` : `Jobs: ${listOf(jobs)}.`,
  ];
  if (s.arrows?.length)
    parts.push(
      `An arrow goes from a job to one that must wait until it is done: ${listOf(s.arrows.map((a) => `${a.from} before ${a.to}`))}.`,
    );
  else parts.push("No job has to wait for another.");
  if (s.workers !== undefined)
    parts.push(
      `${s.workers === 1 ? "1 worker works" : `${s.workers} workers work`} at once, each on one job at a time, and a job once started goes on to its end.`,
    );
  return parts.join(" ");
}

// --- the words in Russian ---------------------------------------------------------------------

function sayRowRu(s: TimelineScene, row: TimelineRow, tongue: Tongue): string {
  const time = (t: number) => timeText(s, t, tongue);
  const name = `${tongue.own(row.label)}${row.thing ? ` (${nounOf(row.thing).one})` : ""}`;
  if (isPeriodic(row)) {
    const last = row.last === undefined ? "" : `, последнее — ${time(timeOf(row.last))}`;
    return `${name}: первое отправление — ${time(timeOf(row.first!))}, затем ${onceIn(s, row.every!)}${last}`;
  }
  const bars = barsOf(row).map((b, j) => {
    const { label } = row.bars![j]!;
    return `с ${time(b.start)} до ${time(b.end)}${label === undefined ? "" : ` (${tongue.own(label)})`}`;
  });
  return `${name}: ${listRu(bars)}`;
}

function sayBarsRu(s: TimelineScene, tongue: Tongue): string {
  const from = timeOf(s.from!);
  const to = timeOf(s.to!);
  const span = isClock(s)
    ? `с ${clockText(from)} до ${clockText(to)}`
    : `от ${from} до ${timeText(s, to, tongue)}`;
  const parts = [`Линия времени ${span}, деления через ${lengthText(s, stepOf(s), tongue)}.`];
  if (s.means)
    parts.push(`Полоски показывают, когда каждый ${s.means === "busy" ? "занят" : "свободен"}.`);
  parts.push(`Ряды сверху вниз: ${s.rows!.map((r) => sayRowRu(s, r, tongue)).join("; ")}.`);
  if (s.slot)
    parts.push(
      `Над линией пунктирная полоска со знаком вопроса: ${tongue.own(s.slot.label)}, ${lengthText(s, s.slot.length, tongue)}, а когда — не сказано.`,
    );
  return parts.join(" ");
}

function sayJobsRu(s: TimelineScene, tongue: Tongue): string {
  const jobs = s.jobs!.map((j) => {
    const name = `${tongue.own(j.label)}${j.thing ? ` (${nounOf(j.thing).one})` : ""}`;
    return j.length === undefined ? name : `${name}, ${lengthText(s, j.length, tongue)}`;
  });
  const timed = s.jobs!.some((j) => j.length !== undefined);
  const parts = [`${timed ? "Дела и сколько длится каждое" : "Дела"}: ${jobs.join("; ")}.`];
  if (s.arrows?.length)
    parts.push(
      `Стрелка идёт от дела к тому, которое можно начать только после него: ${s.arrows.map((a) => `сначала «${tongue.own(a.from)}», потом «${tongue.own(a.to)}»`).join("; ")}.`,
    );
  else parts.push("Ни одно дело не ждёт другого.");
  if (s.workers !== undefined)
    parts.push(
      `Одновременно ${plural(s.workers, "работает", "работают", "работают")} ${counted(s.workers, workersRu)}, каждый делает одно дело за раз, а начатое дело доводят до конца.`,
    );
  return parts.join(" ");
}

export const timeline: Kind = {
  kind: "timeline",
  members: ["kind", "style", "unit", ...barMembers, ...jobMembers],
  languages: ["en", "ru"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    const before = problems.length;
    const style =
      scene.style === undefined ? "bars" : oneOf(scene.style, timelineStyles, "style", problems);
    if (scene.unit !== undefined) oneOf(scene.unit, timelineUnits, "unit", problems);
    if (problems.length > before) return;
    if (style === "bars") checkBars(scene, problems);
    else checkJobs(scene, problems);
  },
  draw(scene: Obj, pen: Pen) {
    const s = scene as unknown as TimelineScene;
    return styleOf(s) === "bars" ? drawBars(s, pen) : drawJobs(s, pen);
  },
  describe(scene: Obj, tongue: Tongue = english) {
    const s = scene as unknown as TimelineScene;
    if (tongue.lang === "ru")
      return styleOf(s) === "bars" ? sayBarsRu(s, tongue) : sayJobsRu(s, tongue);
    return styleOf(s) === "bars" ? sayBars(s) : sayJobs(s);
  },
};
