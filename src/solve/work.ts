import type { BarsScene } from "../kinds/bars-parts.ts";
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
import { type Proof, type Solver, solved, unsolved } from "./proof.ts";
import { askOf } from "./question.ts";

/**
 * The questions of work: two or three workers — taps, painters, printers — who do one job
 * together, each at a steady rate of its own. Neither has members of its own; both answer a
 * number, and neither proves one that is not whole.
 *
 * - `work-time`: after how many units of time the job is done, counted from the start.
 * - `work-alone`: of the one worker given as "?", how long it needs alone, or how much it does in a
 *   unit of time; proved only above 0.
 */
export type WorkQuestion = { ask: "work-time" } | { ask: "work-alone" };

/**
 * The givens of work. They name the workers in exactly one of three ways: rates, a list of what
 * each does in one unit of time; times, a list of how many units of time each needs for the whole
 * job alone; or, with a scene of bars and only then, bars, "rates" or "times", what the bars show in
 * place of the list, one bar a worker in the order of the bars. A number is whole, 1 to 1000; a rate
 * of a list may be -1000 to -1, a drain, but one worker at least does work.
 *
 * The scene is bars alone, each a bar of one part labelled with its whole number, 1 to 1000: no
 * braces, total, lines, moves, offset or picture after. Every bar is read.
 *
 * - Of work-time, two or three workers, none of them "?". With rates: job, 1 to 10000, and if some
 *   begin later, late, a list as long as the workers, 0 to 100, how many units after the start each
 *   one begins, 0 for one at least. With times neither: the job is one. A job never done, as by a
 *   drain as strong as the taps, proves nothing, nor does a drain that opens on nothing to drain.
 * - Of work-alone, two or three workers in the list, one of them "?"; with a scene the bars show
 *   the others, one or two, and the one asked is not drawn. With times: together, 1 to 10000, how
 *   long all need together. With rates: job and time, both 1 to 10000, what all do together and in
 *   how long. All begin at once.
 */
export type WorkGivens = {
  rates?: (number | "?")[];
  times?: (number | "?")[];
  bars?: "rates" | "times";
  job?: number;
  late?: number[];
  together?: number;
  time?: number;
};

const members = { "work-time": [], "work-alone": [] } as const;
type Ask = keyof typeof members;
type Way = "rates" | "times";

const most = 1000;
const latest = 100;
const ways: readonly Way[] = ["rates", "times"];

/** What the givens hold beside the workers, by the question and by how the workers are named. */
const beside: Record<Ask, Record<Way, readonly string[]>> = {
  "work-time": { rates: ["job", "late"], times: [] },
  "work-alone": { rates: ["job", "time"], times: ["together"] },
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
  for (const key of ["braces", "total", "lines", "after", "moves"] as const)
    if (s[key] !== undefined) problems.push(`${key}: work reads bars alone, one a worker`);
  const [least, top] = ask === "work-time" ? [2, 3] : [1, 2];
  if (s.bars.length < least || s.bars.length > top)
    problems.push(
      `bars: ${ask} reads ${least} or ${top} bars${ask === "work-alone" ? ", the workers but the one asked" : ""}`,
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
  const workers = list(value, `givens.${way}`, problems, 2, 3);
  const asked = workers.filter((w) => w === "?").length;
  if (asked !== (ask === "work-alone" ? 1 : 0))
    problems.push(
      ask === "work-alone"
        ? `givens.${way}: must hold one "?", the worker asked`
        : `givens.${way}: work-time knows every worker; ask work-alone of one given as "?"`,
    );
  workers.forEach((w, i) => {
    if (w === "?") return;
    const path = `givens.${way}[${i}]`;
    int(w, path, problems, way === "rates" ? -most : 1, most);
    if (w === 0) problems.push(`${path}: a worker does something; leave out one who does not`);
  });
  if (way === "rates" && asked === 0 && workers.every((w) => (w as number) < 0))
    problems.push("givens.rates: only drains; one at least does work");
}

function checkLate(value: unknown, workers: number, problems: Problems): void {
  const late = list(value, "givens.late", problems, workers, workers);
  late.forEach((l, i) => {
    int(l, `givens.late[${i}]`, problems, 0, latest);
  });
  if (!late.includes(0))
    problems.push("givens.late: one worker at least begins at the start, with 0");
}

function check(question: unknown, givens: unknown, scene: BarsScene | undefined): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { ask } = read;
  if (!isObj(givens)) {
    problems.push('givens: must name the workers, as {"rates": [40, 30], "job": 560}');
    return problems;
  }
  const way = wayOf(givens, scene, problems);
  if (!way) return problems;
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
  for (const key of own)
    if (key !== "late") int(givens[key], `givens.${key}`, problems, 1, largestNumber);
  if (givens.late !== undefined && own.includes("late")) {
    const workers = scene ? scene.bars : givens[way];
    if (Array.isArray(workers)) checkLate(givens.late, workers.length, problems);
  }
  return problems;
}

const sum = (qs: readonly Q[]): Q => qs.reduce((a, b) => add(a, b), zero);

/** whole is an answer when it is a whole number, and says what it comes to when it is not. */
function whole(x: Q, what: string, reads: string[]): Proof {
  if (x.d !== 1n) return unsolved(`${what} comes to ${write(x)}, which is not whole`, reads);
  return solved({ number: number(x) }, reads);
}

/**
 * doneAt is when workers who begin at their times have first done the job, or why they never do.
 * Between two beginnings the work done grows steadily, so each stretch is worked out at once.
 */
function doneAt(rates: readonly number[], late: readonly number[], job: number): Q | string {
  const begins = [...new Set(late)].sort((a, b) => a - b);
  let done = zero;
  for (const [k, from] of begins.entries()) {
    const rate = q(rates.reduce((r, x, i) => (late[i]! <= from ? r + x : r), 0));
    const next = begins[k + 1];
    const at = sign(rate) > 0 ? add(q(from), div(sub(q(job), done), rate)) : undefined;
    if (at !== undefined && (next === undefined || cmp(at, q(next)) <= 0)) return at;
    if (next === undefined) break;
    done = add(done, mul(rate, q(next - from)));
    if (sign(done) < 0) return `before ${next} more is let out than there is`;
  }
  return "the job is never done: together they bring no more than is let out";
}

function solve(scene: BarsScene | undefined, question: WorkQuestion, givens: WorkGivens): Proof {
  const way: Way = givens.bars ?? (givens.rates ? "rates" : "times");
  const reads = scene ? scene.bars.map((_, i) => `bars[${i}]`) : [];
  const known = (scene ? barWorkers(scene) : givens[way]!).filter((w) => w !== "?");
  const shares = known.map((t) => q(1, t));
  if (question.ask === "work-time") {
    if (way === "times") return whole(div(q(1), sum(shares)), "the time", reads);
    const at = doneAt(known, givens.late ?? known.map(() => 0), givens.job!);
    return typeof at === "string" ? unsolved(at, reads) : whole(at, "the time", reads);
  }
  const all = way === "times" ? q(1, givens.together!) : q(givens.job!, givens.time!);
  const left = sub(all, sum(way === "times" ? shares : known.map((r) => q(r))));
  if (sign(left) <= 0)
    return unsolved("the others do the whole job without the worker asked", reads);
  return way === "times"
    ? whole(div(q(1), left), "the time alone", reads)
    : whole(left, "what the worker does in a unit of time", reads);
}

/**
 * workSolver answers the questions of WorkQuestion from the statement alone, or from a scene of
 * bars, whose facts are those a bar model shows.
 */
export const workSolver: Solver<BarsScene, WorkQuestion, WorkGivens> = {
  name: "work",
  kinds: ["bars"],
  questions: Object.keys(members),
  check,
  facts: (scene) => barsSolver.facts(scene),
  solve,
};
