import type { BarsScene } from "../kinds/bars-parts.ts";
import type { GridScene } from "../kinds/grid.ts";
import {
  add,
  cmp,
  div,
  mul,
  number,
  type Q,
  q,
  sign,
  sub,
  write,
  zero,
} from "../kinds/motion-parts.ts";
import { int, isObj, largestNumber, list, type Obj, only, type Problems } from "../read.ts";
import { barsSolver } from "./bars.ts";
import { gridSolver } from "./grid.ts";
import { type Offered, type Proof, type Solver, solved, unsolved } from "./proof.ts";
import { askOf } from "./question.ts";
import { checkJobs, leastTime, timesOf } from "./work-jobs.ts";
import { checkStore, type StoreQuestion, type Story, solveStore } from "./work-store.ts";
import { checkWritten } from "./written.ts";

/**
 * The questions of work: workers — taps, painters, printers — who do one job together, each at a
 * steady rate of its own; and a store that grows while it is used up. All but part-done answer a
 * number, and none proves one that is not whole.
 *
 * - `work-time`: after how many units of time the job is done, counted from the start; no members.
 * - `work-alone`: of the one worker given as "?", how long it needs alone, or how much it does in a
 *   unit of time; proved only above 0; no members.
 * - `part-done`: what part of the job is done `at` units of time after the start, 1 to 1000; a text
 *   in lowest terms, "2/3".
 * - `store`: a store grows, or shrinks by itself, by the same amount in each unit of time, and each
 *   eater takes one portion out of it in that time; the two stories of the givens tell how. `want`
 *   is "for-ever", the most eaters with whom it never runs out, the growth rounded down; "growth",
 *   the portions that come in a unit of time, below 0 where the store shrinks; "start", the portions
 *   at first; "time", after how long it is gone with `by` eaters, and with `later`, {after, more},
 *   when so many more come after that time, counted from the start all the same; or "by", how many
 *   eaters empty it in just the `time`. by, time, after and more are 1 to 1000. Refused: a by or a
 *   time of one of the stories, but with later. Nothing is proved of stories by which the store held
 *   nothing at first, of "for-ever" below 1, of a store that never runs out, nor of one that is gone
 *   before the more come, or as they do. 5 eaters for 8 and 8 for 4: 2 for ever, 24 at first.
 * - `share-jobs`: the least time in which all the jobs are done, when a job may be cut anywhere,
 *   several may be at one job at once, each at their own speed, and no one is at two at once; no
 *   members. 10 and 4 for one, 15 and 5 for the other: 8.
 */
export type WorkQuestion =
  | { ask: "work-time" }
  | { ask: "work-alone" }
  | { ask: "part-done"; at: number }
  | StoreQuestion
  | { ask: "share-jobs" };

/**
 * The givens of work. Of the questions of one job — work-time, work-alone and part-done — they name
 * the workers in exactly one of three ways: rates, a list of what each does in one unit of time;
 * times, a list of how many units of time each needs for the whole job alone; or, with a scene of
 * bars and only then, bars, "rates" or "times", what the bars show in place of the list, one bar a
 * worker in the order of the bars. A number is whole, 1 to 1000. In a list, never in bars, a rate
 * may be -1000 to -1, a drain, and so may a time but of work-alone, a drain that empties a full tank
 * in so many units; one worker at least does work. Their scene is bars alone, each a bar of one part
 * labelled with its whole number, 1 to 1000: no braces, total, lines, mean, moves, offset or picture
 * after. Every bar is read.
 *
 * - Of work-time, two or three workers, none of them "?", named in any of the three ways. job, 1 to
 *   10000: with rates how much there is to do, and it must be given; with times how many like jobs
 *   there are, 1 if left out, each time then being that for one of them. late, if some begin later,
 *   a list as long as the workers, 0 to 100, how many units after the start each one begins, 0 for
 *   one at least. leave, if some stop before the end, a list as long as the workers, null for one
 *   who stays, else 1 to 100, how many units after the start that one stops, later than its late; a
 *   drain that leaves is shut. Refused: all leave, or none does. Nothing is proved of a job never
 *   done, as by a drain as strong as the taps, of a drain that opens on nothing to drain, nor of a
 *   job that is done before one leaves, or as it does.
 * - Of work-alone, two or three workers in the list, one of them "?"; with a scene the bars show
 *   the others, one or two, and the one asked is not drawn. With times: together, 1 to 10000, how
 *   long all need together. With rates: job and time, both 1 to 10000, what all do together and in
 *   how long. All begin at once.
 * - Of part-done, one to three workers, none of them "?", by times or by a scene of so many bars that
 *   shows "times"; late and leave as in work-time, and no job, which is one. Refused: a job done by
 *   at, or of which nothing is done then; a late or a leave that is not before at; a drain that
 *   opens on nothing to drain; two options that name one part, as "2/4" beside "1/2".
 * - Of store, with no scene, stories alone: two of {by, time}, by so many eaters the store is gone
 *   after that time, each 1 to 1000 and different in both.
 * - Of share-jobs, with no scene, times alone: a list for each of two or three people of how long
 *   each of one to four jobs takes them alone, 1 to 1000, the jobs in one order. Or a scene of a
 *   grid and no givens: a row for each of them, a column for each job, a whole number in every cell
 *   and no walls, doors, path, or labels on the right or below.
 */
export type WorkGivens = {
  rates?: (number | "?")[];
  times?: (number | "?")[] | number[][];
  bars?: "rates" | "times";
  job?: number;
  late?: number[];
  leave?: (number | null)[];
  together?: number;
  time?: number;
  stories?: Story[];
};

const members = {
  "work-time": [],
  "work-alone": [],
  "part-done": ["at"],
  store: ["want", "by", "time", "later"],
  "share-jobs": [],
} as const;
/** The questions of one job, of which the bars or the givens name the workers. */
type Ask = Exclude<keyof typeof members, "store" | "share-jobs">;
type WorkScene = BarsScene | GridScene;
type Way = "rates" | "times";

const most = 1000;
const latest = 100;
const ways: readonly Way[] = ["rates", "times"];

/** What the givens hold beside the workers, by the question and by how the workers are named. */
const beside: Record<Ask, Record<Way, readonly string[]>> = {
  "work-time": { rates: ["job", "late", "leave"], times: ["job", "late", "leave"] },
  "work-alone": { rates: ["job", "time"], times: ["together"] },
  "part-done": { rates: [], times: ["late", "leave"] },
};
/** The fewest and the most workers of a question, and of a scene's bars, which leave out one asked. */
const workersOf: Record<Ask, { list: [number, number]; bars: [number, number] }> = {
  "work-time": { list: [2, 3], bars: [2, 3] },
  "work-alone": { list: [2, 3], bars: [1, 2] },
  "part-done": { list: [1, 3], bars: [1, 3] },
};

/** barWorkers is what the bars of a scene show, one number a bar. */
const barWorkers = (s: BarsScene): number[] => s.bars.map((b) => b.parts[0]!.label as number);

/** wayOf tells how the givens name the workers, and refuses givens that do so in no way or in two. */
function wayOf(givens: Obj, scene: BarsScene | undefined, problems: Problems): Way | undefined {
  if (scene) {
    for (const w of ways)
      if (givens[w] !== undefined)
        problems.push(`givens.${w}: the bars show the workers; say what they show with bars`);
    if (ways.includes(givens.bars as Way)) return givens.bars as Way;
    problems.push('givens.bars: must say what the bars show, "rates" or "times"');
    return undefined;
  }
  if (givens.bars !== undefined) {
    problems.push("givens.bars: the task has no scene of bars; give the workers in rates or times");
    return undefined;
  }
  const named = ways.filter((w) => givens[w] !== undefined);
  if (named.length === 1) return named[0];
  problems.push('givens: must name the workers by one of rates and times, as {"rates": [40, 30]}');
  return undefined;
}

/** checkBars reads a scene of bars as workers: one numbered part a bar, and nothing beside. */
function checkBars(s: BarsScene, ask: Ask, problems: Problems): void {
  for (const key of ["braces", "total", "lines", "mean", "after", "moves"] as const)
    if (s[key] !== undefined) problems.push(`${key}: work reads bars alone, one a worker`);
  const [least, top] = workersOf[ask].bars;
  if (s.bars.length < least || s.bars.length > top)
    problems.push(
      `bars: ${ask} reads ${least} ${top - least > 1 ? "to" : "or"} ${top} bars${ask === "work-alone" ? ", the workers but the one asked" : ""}`,
    );
  s.bars.forEach((bar, i) => {
    if (bar.offset !== undefined)
      problems.push(`bars[${i}].offset: the bar of a worker starts at the left`);
    const part = bar.parts[0]!;
    if (bar.parts.length !== 1 || part.dashed || typeof part.label !== "number")
      problems.push(`bars[${i}].parts: must be one part with a number, what the worker does`);
    else int(part.label, `bars[${i}].parts[0].label`, problems, 1, most);
  });
}

/** checkList reads the workers of a statement: whole numbers, one "?" where one worker is asked. */
function checkList(value: unknown, way: Way, ask: Ask, problems: Problems): void {
  const workers = list(value, `givens.${way}`, problems, ...workersOf[ask].list);
  const asked = workers.filter((w) => w === "?").length;
  if (asked !== (ask === "work-alone" ? 1 : 0))
    problems.push(
      ask === "work-alone"
        ? `givens.${way}: must hold one "?", the worker asked`
        : `givens.${way}: ${ask} knows every worker; ask work-alone of one given as "?"`,
    );
  const drains = way === "rates" || ask !== "work-alone";
  workers.forEach((w, i) => {
    if (w === "?") return;
    const path = `givens.${way}[${i}]`;
    int(w, path, problems, drains ? -most : 1, most);
    if (w === 0) problems.push(`${path}: a worker does something; leave out one who does not`);
  });
  if (asked === 0 && workers.length > 0 && workers.every((w) => (w as number) < 0))
    problems.push(`givens.${way}: only drains; one at least does work`);
}

function checkLate(value: unknown, workers: number, problems: Problems): void {
  const late = list(value, "givens.late", problems, workers, workers);
  late.forEach((l, i) => {
    int(l, `givens.late[${i}]`, problems, 0, latest);
  });
  if (!late.includes(0))
    problems.push("givens.late: one worker at least begins at the start, with 0");
}

/** checkLeave reads when each one stops: some but not all, each after it has begun. */
function checkLeave(value: unknown, workers: number, late: unknown, problems: Problems): void {
  const leave = list(value, "givens.leave", problems, workers, workers);
  leave.forEach((l, i) => {
    if (l === null) return;
    const path = `givens.leave[${i}]`;
    const before = problems.length;
    int(l, path, problems, 1, latest);
    const begins = Array.isArray(late) ? Number(late[i]) : 0;
    if (problems.length === before && (l as number) <= begins)
      problems.push(`${path}: it begins after ${begins}; it stops later than that`);
  });
  if (!leave.includes(null))
    problems.push("givens.leave: all of them leave; one at least stays, with null");
  else if (leave.every((l) => l === null))
    problems.push("givens.leave: nobody leaves; leave it out");
}

/** checkAt holds the time of part-done: all that is told happens before it, and it cuts the job. */
function checkAt(at: number, crew: Crew, problems: Problems): void {
  for (const key of ["late", "leave"] as const)
    crew[key].forEach((t, i) => {
      if (t !== null && t >= at)
        problems.push(`givens.${key}[${i}]: is not before ${at}, so it changes nothing asked`);
    });
  if (problems.length > 0) return;
  const done = doneBy(crew, at);
  if (typeof done === "string") problems.push(`givens: ${done}`);
  else if (sign(done) <= 0) problems.push(`question.at: nothing is done after ${at}`);
  else {
    const end = doneAt(crew, 1);
    if (typeof end !== "string" && cmp(end, q(at)) <= 0)
      problems.push(`question.at: the job is done after ${write(end)}; ask an earlier time`);
  }
}

function check(
  question: unknown,
  givens: unknown,
  scene: WorkScene | undefined,
  offered?: Offered,
): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q: asked, ask } = read;
  if (ask === "store") {
    checkStore(asked, givens, scene, problems);
    return problems;
  }
  if (ask === "share-jobs") {
    if (scene?.kind === "bars") problems.push("scene: share-jobs reads a table of times, a grid");
    else checkJobs(givens, scene, problems);
    return problems;
  }
  if (scene?.kind === "grid") {
    problems.push(`scene: ${ask} reads bars; only share-jobs reads a grid`);
    return problems;
  }
  if (!isObj(givens)) {
    problems.push('givens: must name the workers, as {"rates": [40, 30], "job": 560}');
    return problems;
  }
  const way = wayOf(givens, scene, problems);
  if (!way) return problems;
  if (ask === "part-done") {
    int(asked.at, "question.at", problems, 1, most);
    checkWritten("part", offered, problems);
    if (way === "rates") {
      problems.push("givens: part-done asks a part of one job; name the workers by their times");
      return problems;
    }
  }
  const own = beside[ask][way];
  const named = scene ? "bars" : way;
  only(
    givens,
    ["rates", "times", "bars", ...own],
    "givens",
    problems,
    `the givens of ${ask} by ${way}`,
  );
  if (scene) checkBars(scene, ask, problems);
  else checkList(givens[named], way, ask, problems);
  for (const key of own) {
    if (key === "late" || key === "leave") continue;
    // Of like jobs whose times are told there is one, unless job says more.
    if (key === "job" && way === "times" && givens.job === undefined) continue;
    int(givens[key], `givens.${key}`, problems, 1, largestNumber);
  }
  const workers = scene ? scene.bars : givens[way];
  if (own.includes("late") && Array.isArray(workers)) {
    if (givens.late !== undefined) checkLate(givens.late, workers.length, problems);
    if (givens.leave !== undefined) checkLeave(givens.leave, workers.length, givens.late, problems);
  }
  if (ask === "part-done" && problems.length === 0)
    checkAt(asked.at as number, crewOf(scene, givens as WorkGivens), problems);
  return problems;
}

const sum = (qs: readonly Q[]): Q => qs.reduce((a, b) => add(a, b), zero);

/** whole is an answer when it is a whole number, and says what it comes to when it is not. */
function whole(x: Q, what: string, reads: string[]): Proof {
  if (x.d !== 1n) return unsolved(`${what} comes to ${write(x)}, which is not whole`, reads);
  return solved({ number: number(x) }, reads);
}

/** Crew is the workers: what each does in a unit of time, when it begins and when it leaves, if it does. */
type Crew = { rates: Q[]; late: number[]; leave: (number | null)[] };

const wayNamed = (g: WorkGivens): Way => g.bars ?? (g.rates ? "rates" : "times");

/** crewOf reads the workers known: a worker named by its time does one job in it. */
function crewOf(scene: BarsScene | undefined, givens: WorkGivens): Crew {
  const way = wayNamed(givens);
  const told = (givens[way] ?? []) as (number | "?")[];
  const known = (scene ? barWorkers(scene) : told).filter((w) => w !== "?");
  return {
    rates: known.map((w) => (way === "times" ? q(1, w) : q(w))),
    late: givens.late ?? known.map(() => 0),
    leave: givens.leave ?? known.map(() => null),
  };
}

/** A stretch of time in which the same workers work: what they do in a unit of it, and its end, if it has one. */
type Stretch = { from: number; to: number | undefined; rate: Q };

/** stretchesOf cuts the time where one begins or leaves: the work done grows steadily between. */
function stretchesOf({ rates, late, leave }: Crew): Stretch[] {
  const cuts = [...new Set([...late, ...leave.filter((t) => t !== null)])].sort((a, b) => a - b);
  return cuts.map((from, k) => {
    const works = rates.filter((_, i) => late[i]! <= from && (leave[i] ?? Infinity) > from);
    return { from, to: cuts[k + 1], rate: sum(works) };
  });
}

const drained = (at: number) => `before ${at} more is let out than there is`;

/** doneAt is when the workers have first done the job, or why they never do. */
function doneAt(crew: Crew, job: number): Q | string {
  let done = zero;
  for (const { from, to, rate } of stretchesOf(crew)) {
    const at = sign(rate) > 0 ? add(q(from), div(sub(q(job), done), rate)) : undefined;
    if (at !== undefined && (to === undefined || cmp(at, q(to)) <= 0)) return at;
    if (to === undefined) break;
    done = add(done, mul(rate, q(to - from)));
    if (sign(done) < 0) return drained(to);
  }
  return "the job is never done: together they bring no more than is let out";
}

/** doneBy is how much of one job is done at a time, or why it cannot be. */
function doneBy(crew: Crew, at: number): Q | string {
  let done = zero;
  for (const { from, to, rate } of stretchesOf(crew)) {
    const end = Math.min(to ?? at, at);
    done = add(done, mul(rate, q(end - from)));
    if (sign(done) < 0) return drained(end);
  }
  return done;
}

function solve(
  scene: WorkScene | undefined,
  question: WorkQuestion,
  givens: WorkGivens | undefined,
): Proof {
  if (question.ask === "store") return solveStore(question, givens!.stories as [Story, Story]);
  if (question.ask === "share-jobs") {
    const times = scene ? timesOf(scene as GridScene) : (givens!.times as number[][]);
    return whole(leastTime(times), "the least time", scene ? ["cells"] : []);
  }
  return solveJob(scene as BarsScene | undefined, question, givens!);
}

function solveJob(
  scene: BarsScene | undefined,
  question: WorkQuestion & { ask: Ask },
  givens: WorkGivens,
): Proof {
  const way = wayNamed(givens);
  const reads = scene ? scene.bars.map((_, i) => `bars[${i}]`) : [];
  const crew = crewOf(scene, givens);
  if (question.ask === "part-done") {
    // The check has refused a time at which this is no part of the job.
    const done = doneBy(crew, question.at) as Q;
    return solved({ text: `${done.n}/${done.d}` }, reads);
  }
  if (question.ask === "work-time") {
    const at = doneAt(crew, givens.job ?? 1);
    if (typeof at === "string") return unsolved(at, reads);
    const last = Math.max(0, ...crew.leave.map((t) => t ?? 0));
    if (cmp(at, q(last)) <= 0)
      return unsolved(
        `the job is done after ${write(at)}, and one leaves only after ${last}`,
        reads,
      );
    return whole(at, "the time", reads);
  }
  const all = way === "times" ? q(1, givens.together!) : q(givens.job!, givens.time!);
  const left = sub(all, sum(crew.rates));
  if (sign(left) <= 0)
    return unsolved("the others do the whole job without the worker asked", reads);
  return way === "times"
    ? whole(div(q(1), left), "the time alone", reads)
    : whole(left, "what the worker does in a unit of time", reads);
}

/**
 * workSolver answers the questions of WorkQuestion from the statement alone, or from a scene of
 * bars, whose facts are those a bar model shows, or of a grid, a table of times.
 */
export const workSolver: Solver<WorkScene, WorkQuestion, WorkGivens | undefined> = {
  name: "work",
  kinds: ["bars", "grid"],
  questions: Object.keys(members),
  check,
  facts: (scene) => (scene.kind === "grid" ? gridSolver.facts(scene) : barsSolver.facts(scene)),
  solve,
};
