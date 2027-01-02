import {
  barsOf,
  beforeOf,
  clockText,
  departures,
  isClock,
  isClockTime,
  isPeriodic,
  styleOf,
  type TimelineScene,
  timeOf,
} from "../kinds/timeline.ts";
import { int, isObj, largestNumber, type Obj, only, type Problems } from "../read.ts";
import { listOf } from "../words.ts";
import { noScene, type Proof, type Solver, solved, unsolved, type Value } from "./proof.ts";
import { askOf, noGivens, refOf, sceneless } from "./question.ts";

/**
 * The questions of a timeline. A row or a job is named by its index or its label. A time is a
 * number of the scene's unit, or with unit clock a clock time, "9:30"; a time answers the same
 * way, a clock time as a text, and a length of time as a number of the unit, of minutes with a
 * clock. "never" answers, as a text, a time that does not come.
 *
 * Of bars, a bar's start counted in it and its end not, so that one ending as another starts
 * does not meet it:
 *
 * - `most-without-overlap`: the most bars one can go to, one at a time, no two at once and at
 *   most one of each row, a number. Every way of choosing is tried: at most 5 ways a row, the
 *   row's bars or none, over at most 8 rows, 390 625 ways.
 * - `count-at`: how many bars are on at the time `at`, a number.
 * - `most-at-once`: the most bars on at one time, a number.
 * - `slot-start`: the earliest time the slot can start and fit on the line of time: inside a bar
 *   of every row when bars show when each is free, else over no bar, a time.
 * - `longest-gap`: the longest stretch of the line of time that fits the same way, a length.
 *
 * Of buses, the rows that leave first at `first` and then every `every`:
 *
 * - `first-after`: the first time the bus `of` leaves at the time `at` or after it, a time.
 * - `wait`: how long one who comes at `at` waits for the bus `of`, a length.
 * - `next-together`: the first time after `after` when the buses `of` — every bus when left out —
 *   all leave at once, a time.
 * - `count-together`: how many times from `from` to `until`, both counted, they all leave at once,
 *   a number.
 * - `count-departures`: how many times the bus `of` leaves from `from` to `until`, by default from
 *   its first to its last, a number.
 * - `oncoming`: how many of the row `of`, which leave the other end of one's road, one meets on the way
 *   when one sets off at `at`, a number: those on the road already then, and those that leave while
 *   one is under way; before its first departure and after its last none leaves. Givens: `ride`, how
 *   long each of them is on the way, and `own`, how long one is oneself, as long when left out, whole
 *   numbers of the scene's unit, of minutes with a clock, 1 to 10000. One that arrives at the moment
 *   one sets off, or leaves at the moment one arrives, is met in the station and not on the way, and
 *   counts with `ends`, true, alone. No other question takes givens.
 *
 * Buses that leave together leave together again after the least common multiple of their
 * periods, and the search goes over the departures of the bus of the longest period, at most
 * 1 000 000 of them; a time further than that has no proof.
 *
 * Of jobs, each done by one worker from its start to its end, after every job an arrow brings
 * to it, with at most `workers` working at once, or as many as the jobs need:
 *
 * - `shortest`: the least time all the jobs take, a length.
 * - `earliest-finish`: the earliest the job `of` can be done, a length after the start.
 * - `first`: the one job no arrow comes to, a text, its label.
 * - `last`: the one job no arrow leaves, a text.
 * - `count-orders`: in how many orders one worker can do all the jobs, keeping every arrow, a
 *   number.
 * - `places-of`: at how many different places, first, second and so on, the job `of` can stand in
 *   those orders, a number. Arrows from A and B to C and from C and D to E, F free: D at 5.
 *
 * For a count of workers, every order of the jobs that keeps the arrows is tried, at most
 * 8! = 40 320 of them, each job of an order put at the earliest time its jobs before are done and
 * a worker is free all through it, which finds the shortest way.
 */
export type TimelineQuestion =
  | { ask: "most-without-overlap" | "most-at-once" | "slot-start" | "longest-gap" }
  | { ask: "count-at"; at: Time }
  | { ask: "first-after" | "wait"; of: Ref; at: Time }
  | { ask: "next-together"; of?: Ref[]; after: Time }
  | { ask: "count-together"; of?: Ref[]; from: Time; until: Time }
  | { ask: "count-departures"; of: Ref; from?: Time; until?: Time }
  | { ask: "oncoming"; of: Ref; at: Time }
  | { ask: "shortest" | "first" | "last" | "count-orders" }
  | { ask: "earliest-finish" | "places-of"; of: Ref };

/** The givens of oncoming, which says what they are; every other question takes none. */
export type TimelineGivens = { ride?: number; own?: number; ends?: true };

type Ref = number | string;
type Time = number | string;

const members = {
  "most-without-overlap": [],
  "count-at": ["at"],
  "most-at-once": [],
  "slot-start": [],
  "longest-gap": [],
  "first-after": ["of", "at"],
  wait: ["of", "at"],
  "next-together": ["of", "after"],
  "count-together": ["of", "from", "until"],
  "count-departures": ["of", "from", "until"],
  oncoming: ["of", "at"],
  shortest: [],
  "earliest-finish": ["of"],
  first: [],
  last: [],
  "count-orders": [],
  "places-of": ["of"],
} as const;
type Ask = keyof typeof members;

const ofBars: readonly Ask[] = [
  "most-without-overlap",
  "count-at",
  "most-at-once",
  "slot-start",
  "longest-gap",
];
const ofBuses: readonly Ask[] = [
  "first-after",
  "wait",
  "next-together",
  "count-together",
  "count-departures",
  "oncoming",
];
const ofJobs: readonly Ask[] = [
  "shortest",
  "earliest-finish",
  "first",
  "last",
  "count-orders",
  "places-of",
];

/** The most departures of one bus a search goes over. */
const departureBound = 1_000_000;

// --- reading the question --------------------------------------------------------------------

function rowRef(
  ref: unknown,
  s: TimelineScene,
  path: string,
  problems: Problems,
): number | undefined {
  const rows = s.rows ?? [];
  return refOf(
    ref,
    rows.map((r) => r.label),
    "rows",
    path,
    problems,
  );
}

const jobRef = (ref: unknown, s: TimelineScene, path: string, problems: Problems) =>
  refOf(
    ref,
    (s.jobs ?? []).map((j) => j.label),
    "jobs",
    path,
    problems,
  );

function busRef(
  ref: unknown,
  s: TimelineScene,
  path: string,
  problems: Problems,
): number | undefined {
  const i = rowRef(ref, s, path, problems);
  if (i !== undefined && !isPeriodic(s.rows![i]!)) {
    problems.push(`${path}: ${s.rows![i]!.label} holds bars, not the departures of a bus`);
    return undefined;
  }
  return i;
}

/** busesOf reads the buses a question names, or every bus of the scene. */
function busesOf(value: unknown, s: TimelineScene, problems: Problems): number[] | undefined {
  if (value === undefined) {
    const all = (s.rows ?? []).flatMap((r, i) => (isPeriodic(r) ? [i] : []));
    if (all.length < 2)
      problems.push("question.of: the scene has fewer than two buses; name two or more");
    return all;
  }
  if (!Array.isArray(value) || value.length < 2) {
    problems.push('question.of: must be two buses or more, as ["Bus 1", "Bus 2"]');
    return undefined;
  }
  const out = value.map((ref, k) => busRef(ref, s, `question.of[${k}]`, problems));
  if (out.some((i) => i === undefined)) return undefined;
  if (new Set(out).size < out.length) problems.push("question.of: names a bus twice");
  return out as number[];
}

/** momentOf reads a time of the question, as the scene writes its times. */
function momentOf(
  value: unknown,
  s: TimelineScene,
  path: string,
  problems: Problems,
): number | undefined {
  if (isClock(s)) {
    if (!isClockTime(value)) {
      problems.push(`${path}: must be a clock time, as "9:30"`);
      return undefined;
    }
    return timeOf(value);
  }
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
    problems.push(`${path}: must be a whole number of ${s.unit ?? "min"}, 0 or more`);
    return undefined;
  }
  return value;
}

/** checkRides reads how long they and oneself are on the way. */
function checkRides(givens: unknown, problems: Problems): void {
  if (!isObj(givens)) {
    problems.push('givens: must give how long each is on the way, as {"ride": 50}');
    return;
  }
  only(givens, ["ride", "own", "ends"], "givens", problems, "the givens of oncoming");
  int(givens.ride, "givens.ride", problems, 1, largestNumber);
  if (givens.own !== undefined) int(givens.own, "givens.own", problems, 1, largestNumber);
  if (givens.ends !== undefined && givens.ends !== true)
    problems.push("givens.ends: must be true, or left out");
}

function check(question: unknown, givens: unknown, scene: TimelineScene | undefined): string[] {
  const problems: Problems = [];
  if ((question as Obj | null)?.ask === "oncoming") checkRides(givens, problems);
  else noGivens(givens, problems);
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  if (!scene) {
    sceneless(ask, "a timeline", problems);
    return problems;
  }
  const s = scene;
  const style = styleOf(s);
  if (ofJobs.includes(ask) && style !== "jobs") {
    problems.push(`question.ask: ${ask} asks of jobs, and the timeline shows bars`);
    return problems;
  }
  if (!ofJobs.includes(ask) && style !== "bars") {
    problems.push(`question.ask: ${ask} asks of a line of time, and the timeline shows jobs`);
    return problems;
  }
  if (ofBuses.includes(ask) && !(s.rows ?? []).some((r) => isPeriodic(r))) {
    problems.push(`question.ask: ${ask} asks of buses, and no row is a bus`);
    return problems;
  }
  if (ofBars.includes(ask) && !(s.rows ?? []).some((r) => !isPeriodic(r)))
    problems.push(`question.ask: ${ask} counts bars, and no row holds any`);
  if (ask === "slot-start" && s.slot === undefined)
    problems.push("question.ask: slot-start places the slot, and the scene has none");
  if (ask === "first-after" || ask === "wait" || ask === "count-departures" || ask === "oncoming")
    busRef(q.of, s, "question.of", problems);
  if (ask === "next-together" || ask === "count-together") busesOf(q.of, s, problems);
  for (const key of ["at", "after", "from", "until"] as const) {
    if (!(members[ask] as readonly string[]).includes(key)) continue;
    if (q[key] !== undefined) momentOf(q[key], s, `question.${key}`, problems);
    else if (ask !== "count-departures") problems.push(`question.${key}: must be a time`);
  }
  if (ask === "count-departures" && q.until === undefined) {
    const i = rowRef(q.of, s, "", []);
    if (i !== undefined && s.rows![i]!.last === undefined)
      problems.push("question.until: the bus has no last departure; say until when to count");
  }
  if (ask === "earliest-finish" || ask === "places-of") jobRef(q.of, s, "question.of", problems);
  if (
    (ask === "shortest" || ask === "earliest-finish") &&
    s.jobs?.some((j) => j.length === undefined)
  )
    problems.push(`question.ask: ${ask} needs how long each job takes, and the cards do not say`);
  return problems;
}

// --- bars --------------------------------------------------------------------------------------

type Span = { start: number; end: number };

function barRows(s: TimelineScene): number[] {
  return s.rows!.flatMap((r, i) => (isPeriodic(r) ? [] : [i]));
}

function mostWithoutOverlap(s: TimelineScene): number {
  const rows = barRows(s).map((i) => barsOf(s.rows![i]!));
  let best = 0;
  const chosen: Span[] = [];
  const go = (k: number) => {
    if (chosen.length + (rows.length - k) <= best) return;
    if (k === rows.length) {
      best = chosen.length;
      return;
    }
    for (const b of rows[k]!) {
      if (chosen.some((c) => c.start < b.end && b.start < c.end)) continue;
      chosen.push(b);
      go(k + 1);
      chosen.pop();
    }
    go(k + 1);
  };
  go(0);
  return best;
}

function allBars(s: TimelineScene): Span[] {
  return barRows(s).flatMap((i) => barsOf(s.rows![i]!));
}

function countAt(s: TimelineScene, t: number): number {
  return allBars(s).filter((b) => b.start <= t && t < b.end).length;
}

/** fits is the stretches of the line of time that fit a slot: all free together. */
function fits(s: TimelineScene): Span[] {
  const from = timeOf(s.from!);
  const to = timeOf(s.to!);
  if (s.means === "free") {
    let out: Span[] = [{ start: from, end: to }];
    for (const i of barRows(s)) {
      const bars = barsOf(s.rows![i]!);
      out = out.flatMap((a) =>
        bars.flatMap((b) => {
          const start = Math.max(a.start, b.start);
          const end = Math.min(a.end, b.end);
          return start < end ? [{ start, end }] : [];
        }),
      );
    }
    return out;
  }
  const bars = allBars(s).sort((a, b) => a.start - b.start);
  const out: Span[] = [];
  let at = from;
  for (const b of bars) {
    if (b.start > at) out.push({ start: at, end: b.start });
    at = Math.max(at, b.end);
  }
  if (at < to) out.push({ start: at, end: to });
  return out;
}

// --- buses -------------------------------------------------------------------------------------

/** leavesAt tells whether a bus leaves at the time t. */
function leavesAt(s: TimelineScene, i: number, t: number): boolean {
  const row = s.rows![i]!;
  const first = timeOf(row.first!);
  if (t < first || (t - first) % row.every! !== 0) return false;
  return row.last === undefined || t <= timeOf(row.last);
}

/**
 * together lists the times from `from` to `until` when every bus of `of` leaves, in order, up to
 * `most`; undefined when the search goes over its bound first.
 */
function together(
  s: TimelineScene,
  of: readonly number[],
  from: number,
  until: number,
  most: number,
): number[] | undefined {
  const lead = [...of].sort((a, b) => s.rows![b]!.every! - s.rows![a]!.every! || a - b)[0]!;
  const times = departures(s.rows![lead]!, from, until, departureBound + 1);
  if (times.length > departureBound) return undefined;
  const out: number[] = [];
  for (const t of times) {
    if (out.length >= most) break;
    if (of.every((i) => leavesAt(s, i, t))) out.push(t);
  }
  return out;
}

/** cycle is the least common multiple of the buses' periods, after which their departures repeat. */
function cycle(s: TimelineScene, of: readonly number[]): number {
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  return of.reduce((l, i) => {
    const e = s.rows![i]!.every!;
    return (l / gcd(l, e)) * e;
  }, 1);
}

// --- jobs --------------------------------------------------------------------------------------

/** orders calls back with every order of the jobs that keeps the arrows, as long as it says go on. */
function orders(s: TimelineScene, visit: (order: readonly number[]) => boolean): void {
  const before = beforeOf(s);
  const n = s.jobs!.length;
  const done: boolean[] = Array.from({ length: n }, () => false);
  const order: number[] = [];
  let going = true;
  const go = () => {
    if (!going) return;
    if (order.length === n) {
      going = visit(order);
      return;
    }
    for (let j = 0; j < n && going; j++) {
      if (done[j] || before[j]!.some((b) => !done[b])) continue;
      done[j] = true;
      order.push(j);
      go();
      order.pop();
      done[j] = false;
    }
  };
  go();
}

/**
 * schedule puts the jobs of an order one by one at the earliest time their jobs before are done
 * and fewer than `workers` jobs already put are going on all through it; it gives each job's end.
 */
function schedule(s: TimelineScene, order: readonly number[], workers: number): number[] {
  const before = beforeOf(s);
  const length = s.jobs!.map((j) => j.length!);
  const start: number[] = s.jobs!.map(() => 0);
  const end: number[] = s.jobs!.map(() => 0);
  const placed: number[] = [];
  for (const j of order) {
    let t = Math.max(0, ...before[j]!.map((b) => end[b]!));
    const candidates = [t, ...placed.map((p) => end[p]!)]
      .filter((c) => c >= t)
      .sort((a, b) => a - b);
    for (const c of candidates) {
      const busy = (x: number) => placed.filter((p) => start[p]! <= x && x < end[p]!).length;
      // The count of jobs going on changes only where one starts, so checking those times is enough.
      const points = [
        c,
        ...placed.map((p) => start[p]!).filter((x) => x > c && x < c + length[j]!),
      ];
      if (points.every((x) => busy(x) < workers)) {
        t = c;
        break;
      }
    }
    start[j] = t;
    end[j] = t + length[j]!;
    placed.push(j);
  }
  return end;
}

/** finishes gives, for every job, the earliest it can end, and the least time all take. */
function finishes(s: TimelineScene): { each: number[]; all: number } {
  const n = s.jobs!.length;
  const workers = s.workers ?? n;
  const each: number[] = s.jobs!.map(() => Number.POSITIVE_INFINITY);
  let all = Number.POSITIVE_INFINITY;
  orders(s, (order) => {
    const end = schedule(s, order, workers);
    end.forEach((e, j) => {
      each[j] = Math.min(each[j]!, e);
    });
    all = Math.min(all, Math.max(...end));
    return true;
  });
  return { each, all };
}

function countOrders(s: TimelineScene): number {
  let count = 0;
  orders(s, () => {
    count++;
    return true;
  });
  return count;
}

// --- answers -----------------------------------------------------------------------------------

function timeValue(s: TimelineScene, t: number): Value {
  return isClock(s) ? { text: clockText(t) } : { number: t };
}

const never: Value = { text: "never" };

function readsOfRows(rows: readonly number[], extra: string[] = []): string[] {
  return [...extra, ...[...rows].sort((a, b) => a - b).map((i) => `rows[${i}]`)];
}

function solve(
  scene: TimelineScene | undefined,
  question: TimelineQuestion,
  givens?: TimelineGivens,
): Proof {
  if (!scene) return noScene;
  const s = scene;
  const q = question as Record<string, unknown>;
  const moment = (v: unknown) => momentOf(v, s, "", [])!;
  switch (question.ask) {
    case "most-without-overlap":
      return solved({ number: mostWithoutOverlap(s) }, readsOfRows(barRows(s)));
    case "count-at":
      return solved({ number: countAt(s, moment(q.at)) }, readsOfRows(barRows(s)));
    case "most-at-once": {
      const most = Math.max(...allBars(s).map((b) => countAt(s, b.start)));
      return solved({ number: most }, readsOfRows(barRows(s)));
    }
    case "slot-start":
    case "longest-gap": {
      const reads = readsOfRows(barRows(s), ["from", "to", ...(s.means ? ["means"] : [])]);
      const stretches = fits(s);
      if (question.ask === "longest-gap") {
        const longest = Math.max(0, ...stretches.map((f) => f.end - f.start));
        return solved({ number: longest }, reads);
      }
      reads.push("slot");
      const fit = stretches.find((f) => f.end - f.start >= s.slot!.length);
      return solved(fit ? timeValue(s, fit.start) : never, reads);
    }
    case "first-after":
    case "wait": {
      const i = rowRef(q.of, s, "", [])!;
      const t = moment(q.at);
      const next = departures(s.rows![i]!, t, Number.POSITIVE_INFINITY, 1)[0];
      const reads = readsOfRows([i]);
      if (next === undefined) return solved(never, reads);
      return solved(question.ask === "wait" ? { number: next - t } : timeValue(s, next), reads);
    }
    case "next-together": {
      const of = busesOf(q.of, s, [])!;
      const after = moment(q.after) + 1;
      const reads = readsOfRows(of);
      const until = after + cycle(s, of) + Math.max(...of.map((i) => timeOf(s.rows![i]!.first!)));
      const found = together(s, of, after, until, 1);
      if (found === undefined)
        return unsolved(`the search goes over ${departureBound} departures`, reads);
      return solved(found.length > 0 ? timeValue(s, found[0]!) : never, reads);
    }
    case "count-together": {
      const of = busesOf(q.of, s, [])!;
      const reads = readsOfRows(of);
      const found = together(s, of, moment(q.from), moment(q.until), Number.POSITIVE_INFINITY);
      if (found === undefined)
        return unsolved(`the search goes over ${departureBound} departures`, reads);
      return solved({ number: found.length }, reads);
    }
    case "count-departures": {
      const i = rowRef(q.of, s, "", [])!;
      const row = s.rows![i]!;
      const from = q.from === undefined ? timeOf(row.first!) : moment(q.from);
      const until = q.until === undefined ? timeOf(row.last!) : moment(q.until);
      return solved({ number: departures(row, from, until).length }, readsOfRows([i]));
    }
    case "oncoming": {
      const i = rowRef(q.of, s, "", [])!;
      const { ride, own = ride, ends } = givens!;
      // Times are whole, so the one just outside the station leaves a unit later, or earlier.
      const on = ends ? 0 : 1;
      const at = moment(q.at);
      const met = departures(s.rows![i]!, at - ride! + on, at + own! - on);
      return solved({ number: met.length }, readsOfRows([i]));
    }
    case "shortest":
    case "earliest-finish": {
      const reads = ["jobs", "arrows", ...(s.workers === undefined ? [] : ["workers"])].filter(
        (k) => k !== "arrows" || s.arrows !== undefined,
      );
      const f = finishes(s);
      if (question.ask === "shortest") return solved({ number: f.all }, reads);
      const j = jobRef(q.of, s, "", [])!;
      return solved({ number: f.each[j]! }, reads);
    }
    case "first":
    case "last":
      return ends(s, question.ask);
    case "places-of": {
      const j = jobRef(q.of, s, "", [])!;
      const places = new Set<number>();
      orders(s, (order) => {
        places.add(order.indexOf(j));
        return places.size < order.length;
      });
      return solved({ number: places.size }, s.arrows ? ["arrows"] : []);
    }
    default:
      return solved({ number: countOrders(s) }, s.arrows ? ["arrows"] : []);
  }
}

/** ends names the one job no arrow comes to, or the one no arrow leaves. */
function ends(s: TimelineScene, which: "first" | "last"): Proof {
  const arrows = s.arrows ?? [];
  const at = s.jobs!.flatMap((j, i) =>
    arrows.some((a) => (which === "first" ? a.to : a.from) === j.label) ? [] : [i],
  );
  const reads = s.arrows ? ["arrows"] : [];
  if (at.length === 1) return solved({ text: s.jobs![at[0]!]!.label }, reads);
  const names = at.map((i) => s.jobs![i]!.label);
  return unsolved(
    `${listOf(names)} have no arrow ${which === "first" ? "coming to them" : "leaving them"}, so any of them can be ${which}`,
    reads,
    names.map((text) => ({ text })),
  );
}

/**
 * The facts of a timeline are each bar, each bus's first departure, period and last, the slot,
 * what bars mean, each job's length, each arrow and the count of workers.
 */
function facts(s: TimelineScene): string[] {
  const out: string[] = [];
  (s.rows ?? []).forEach((row, i) => {
    if (isPeriodic(row)) {
      out.push(`rows[${i}].first`, `rows[${i}].every`);
      if (row.last !== undefined) out.push(`rows[${i}].last`);
    } else
      (row.bars ?? []).forEach((_, j) => {
        out.push(`rows[${i}].bars[${j}]`);
      });
  });
  if (s.slot) out.push("slot");
  if (s.means) out.push("means");
  (s.jobs ?? []).forEach((j, i) => {
    if (j.length !== undefined) out.push(`jobs[${i}].length`);
  });
  (s.arrows ?? []).forEach((_, k) => {
    out.push(`arrows[${k}]`);
  });
  if (s.workers !== undefined) out.push("workers");
  return out;
}

/** timelineSolver answers the questions of TimelineQuestion about bars, buses and jobs. */
export const timelineSolver: Solver<TimelineScene, TimelineQuestion, TimelineGivens> = {
  name: "timeline",
  kinds: ["timeline"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
