import type { ChoicesScene } from "../kinds/choices.ts";
import { type Clock, type ClockScene, parse } from "../kinds/clock.ts";
import { int, isObj, list, type Obj, only, type Problems } from "../read.ts";
import { choicesOf } from "./choice-scenes.ts";
import {
  letters,
  noScene,
  type Offered,
  type Proof,
  type Solver,
  solved,
  unsolved,
  type Value,
} from "./proof.ts";
import { askOf, noGivens, refOf, sceneless } from "./question.ts";

/** A clock of a scene, by its index in clocks or by its label. */
export type ClockRef = number | string;

/** A step of time-after or time-before, or a stretch of duration's without: hours, minutes, or both. */
export type ClockStep = { hours?: number; minutes?: number };

/**
 * The givens of clocks: hours, the whole hours of each step of later-by
 * (one step or two, one after the other) or of earlier-by; time, "H:MM",
 * the time which-clock asks for; steps, the steps of time-after and
 * time-before, one to three, each of 0 to 12 hours and 0 to 59 minutes, and
 * more than 0; without, the stretches of duration that do not count, one to
 * three, each of 0 to 11 hours and 0 to 59 minutes, and more than 0; fast or
 * slow, the minutes, 1 to 59, by which the clock of real-time is fast or
 * slow.
 */
export type ClockGivens = {
  hours?: number[];
  time?: string;
  steps?: ClockStep[];
  without?: ClockStep[];
  fast?: number;
  slow?: number;
};

/**
 * The questions of an analog clock, read round its 12 hours: a face shows
 * no morning or evening, so 15:30 reads as 3:30, and after 12 comes 1. A
 * time answers as a text "H:MM", H from 1 to 12, "8:30".
 *
 * - `read-time`: the time the clock shows, a time; clock names it where the
 *   scene has more than one.
 * - `which-clock`: the letter of the clock that shows givens.time, of clocks
 *   offered as options: the options of a scene of choices or, with no scene,
 *   the task's picture options, each a clock scene of one clock.
 * - `later-by`, `earlier-by`: the time givens.hours after or before the time
 *   of the clock, a time; it reads the clock that asks, if one does, as the
 *   place of the answer.
 * - `how-long`: the whole hours from the clock from to the later clock to,
 *   the first two when the scene has two, a number; times whose minutes
 *   differ have no answer in whole hours.
 * - `next-clock`: the time of the clock after the last of a row that moves
 *   on by one step, every clock read, the last one the asked one if it asks.
 * - `time-after`, `time-before`: the time givens.steps of hours and minutes
 *   after or before the time of the clock, each step taken in turn, a time;
 *   it reads the clock that asks, if one does, as the place of the answer.
 * - `duration`: how long it is from the time of the clock from to the later
 *   time of the clock to, the first two when the scene has two, less than 12
 *   hours: a text as a child says it, "45 minutes", "1 hour", "2 hours 5
 *   minutes"; or with in "minutes", a number of minutes, up to 300. With
 *   givens.without, the stretches inside that time that do not count — the
 *   stops of a trip — are taken off it; together they are shorter than it.
 * - `real-time`: the real time when the clock is givens.fast or givens.slow
 *   by some minutes, a time.
 *
 * A question that answers with a time answers instead, when the task's
 * options are pictures, by the letter of the picture option whose clock
 * shows that time, each a clock scene of one clock.
 *
 * A clock that shows its time in digits, or in a mirror, is refused: digits
 * read the clock for the learner, and a mirror is a turn of a figure.
 */
export type ClockQuestion =
  | {
      ask: "read-time" | "later-by" | "earlier-by" | "time-after" | "time-before" | "real-time";
      clock?: ClockRef;
    }
  | { ask: "how-long"; from?: ClockRef; to?: ClockRef }
  | { ask: "duration"; from?: ClockRef; to?: ClockRef; in?: "minutes" }
  | { ask: "which-clock" | "next-clock" };

const members = {
  "read-time": ["clock"],
  "which-clock": [],
  "later-by": ["clock"],
  "earlier-by": ["clock"],
  "how-long": ["from", "to"],
  "next-clock": [],
  "time-after": ["clock"],
  "time-before": ["clock"],
  duration: ["from", "to", "in"],
  "real-time": ["clock"],
} as const;
const stepAsks: readonly string[] = ["time-after", "time-before"];
/** The longest duration answered in minutes. */
const minutesMost = 300;

const round = 12 * 60;
type Scene = ClockScene | ChoicesScene;

/** minutesOf is a time as minutes round the face, from 12:00. */
function minutesOf(time: string): number {
  const { h, m } = parse(time)!;
  return (h % 12) * 60 + m;
}

/** timeOf words minutes round the face as a time, "H:MM", H from 1 to 12. */
function timeOf(minutes: number): string {
  const m = ((minutes % round) + round) % round;
  const h = Math.floor(m / 60);
  return `${h === 0 ? 12 : h}:${String(m % 60).padStart(2, "0")}`;
}

/** between is the minutes from one time round the face to the next time it is the other. */
function between(from: number, to: number): number {
  return (((to - from) % round) + round) % round;
}

/** checkStretch reads a stretch of hours and minutes, more than none; none says what one of none is. */
function checkStretch(
  step: unknown,
  path: string,
  hoursMost: number,
  what: { a: string; none: string },
  problems: Problems,
): void {
  if (!isObj(step)) {
    problems.push(`${path}: must be ${what.a}, as {"hours": 1, "minutes": 15}`);
    return;
  }
  only(step, ["hours", "minutes"], path, problems, what.a);
  const before = problems.length;
  const h = step.hours === undefined ? 0 : int(step.hours, `${path}.hours`, problems, 0, hoursMost);
  const m = step.minutes === undefined ? 0 : int(step.minutes, `${path}.minutes`, problems, 0, 59);
  if (problems.length === before && h === 0 && m === 0) problems.push(`${path}: ${what.none}`);
}

/** checkSteps reads the steps of time-after and time-before. */
function checkSteps(ask: string, givens: unknown, problems: Problems): void {
  if (!isObj(givens)) {
    problems.push('givens: must give the steps, as {"steps": [{"hours": 1, "minutes": 15}]}');
    return;
  }
  only(givens, ["steps"], "givens", problems, `the givens of ${ask}`);
  const what = { a: "a step", none: "a step moves the time on" };
  list(givens.steps, "givens.steps", problems, 1, 3).forEach((step, i) => {
    checkStretch(step, `givens.steps[${i}]`, 12, what, problems);
  });
}

/** checkWithout reads the stretches that duration leaves out, if it is given any. */
function checkWithout(givens: unknown, problems: Problems): void {
  if (givens === undefined) return;
  if (!isObj(givens)) {
    problems.push("givens: must be an object");
    return;
  }
  only(givens, ["without"], "givens", problems, "the givens of duration");
  if (givens.without === undefined) return;
  const what = { a: "a stretch", none: "a stretch that does not count lasts more than 0 minutes" };
  list(givens.without, "givens.without", problems, 1, 3).forEach((stretch, i) => {
    checkStretch(stretch, `givens.without[${i}]`, 11, what, problems);
  });
}

/** lengthOf is how many minutes steps or stretches last together. */
function lengthOf(steps: readonly ClockStep[] | undefined): number {
  return (steps ?? []).reduce((sum, s) => sum + (s.hours ?? 0) * 60 + (s.minutes ?? 0), 0);
}

/** checkOff reads by how many minutes the clock of real-time is fast or slow. */
function checkOff(givens: unknown, problems: Problems): void {
  if (!isObj(givens)) {
    problems.push('givens: must say whether the clock is fast or slow, as {"fast": 10}');
    return;
  }
  only(givens, ["fast", "slow"], "givens", problems, "the givens of real-time");
  const said = (["fast", "slow"] as const).filter((m) => givens[m] !== undefined);
  if (said.length !== 1) problems.push("givens: give exactly one of fast and slow");
  for (const m of said) int(givens[m], `givens.${m}`, problems, 1, 59);
}

/** spoken words minutes as a child says a duration: "45 minutes", "1 hour", "2 hours 5 minutes". */
function spoken(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const hours = h === 0 ? "" : `${h} hour${h === 1 ? "" : "s"}`;
  const mins = m === 0 ? "" : `${m} minute${m === 1 ? "" : "s"}`;
  return [hours, mins].filter((w) => w !== "").join(" ");
}

/** plain refuses a clock that shows its time in digits or in a mirror. */
function plain(c: Clock, path: string, problems: Problems): void {
  if (c.digital) problems.push(`${path}.digital: the digits read the clock for the learner`);
  if (c.mirror) problems.push(`${path}.mirror: a clock in a mirror is a turn of a figure`);
}

/** shownRef reads a reference to a clock that shows a time, or the one there is. */
function shownRef(
  ref: unknown,
  scene: ClockScene,
  path: string,
  problems: Problems,
  fallback?: number,
): number | undefined {
  const labels = scene.clocks.map((c) => c.label);
  let at: number | undefined;
  if (ref !== undefined) at = refOf(ref, labels, "clocks", path, problems);
  else if (fallback !== undefined) at = fallback;
  else {
    const shown = scene.clocks.flatMap((c, i) => (c.ask ? [] : [i]));
    if (shown.length === 1) at = shown[0];
    else problems.push(`${path}: name the clock, as the scene shows ${shown.length}`);
  }
  if (at !== undefined && scene.clocks[at]!.ask) {
    problems.push(`${path}: clocks[${at}] asks its time, and shows none`);
    return undefined;
  }
  return at;
}

/** checkLeft refuses a duration with nothing left of it, or too long to answer in minutes. */
function checkLeft(q: Obj, whole: number, off: number, problems: Problems): void {
  if (off >= whole)
    problems.push(
      `givens.without: ${spoken(off)} do not count, and from one clock to the other it is only ${spoken(whole)}`,
    );
  else if (q.in === "minutes" && whole - off > minutesMost)
    problems.push(
      `question.in: ${whole - off} minutes is more than ${minutesMost}; answer in hours and minutes`,
    );
}

function checkClocks(
  q: Obj,
  ask: ClockQuestion["ask"],
  givens: unknown,
  scene: ClockScene,
  problems: Problems,
): void {
  scene.clocks.forEach((c, i) => {
    plain(c, `clocks[${i}]`, problems);
  });
  const asking = scene.clocks.flatMap((c, i) => (c.ask ? [i] : []));
  const before = problems.length;
  if (ask === "later-by" || ask === "earlier-by") {
    if (!isObj(givens)) problems.push('givens: must give hours, as {"hours": [2]}');
    else {
      only(givens, ["hours"], "givens", problems, `the givens of ${ask}`);
      list(givens.hours, "givens.hours", problems, 1, ask === "later-by" ? 2 : 1).forEach(
        (h, i) => {
          int(h, `givens.hours[${i}]`, problems, 1, 12);
        },
      );
    }
  } else if (stepAsks.includes(ask)) checkSteps(ask, givens, problems);
  else if (ask === "real-time") checkOff(givens, problems);
  else if (ask === "duration") checkWithout(givens, problems);
  else noGivens(givens, problems);
  const givensRead = problems.length === before;
  if (ask === "real-time" && asking.length > 0)
    problems.push(`clocks[${asking[0]}]: real-time reads a clock that shows its time`);
  if (ask === "next-clock") {
    if (asking.some((i) => i !== scene.clocks.length - 1))
      problems.push(`clocks[${asking[0]}]: only the last clock of a row asks its time`);
    if (scene.clocks.length - asking.length < 2)
      problems.push("clocks: a row moves on by a step from two clocks or more");
    return;
  }
  if (asking.length > 1) problems.push("clocks: more than one clock asks its time");
  if (ask === "how-long" || ask === "duration") {
    const two = scene.clocks.length === 2 && asking.length === 0;
    if (!two && (q.from === undefined || q.to === undefined))
      problems.push("question: name the clocks from and to, as the scene has more than two");
    const from = shownRef(q.from, scene, "question.from", problems, two ? 0 : undefined);
    const to = shownRef(q.to, scene, "question.to", problems, two ? 1 : undefined);
    if (from === undefined || to === undefined) return;
    if (from === to) problems.push("question.to: is the same clock as question.from");
    const a = minutesOf(scene.clocks[from]!.time!);
    const b = minutesOf(scene.clocks[to]!.time!);
    if (ask === "duration") {
      if (q.in !== undefined && q.in !== "minutes")
        problems.push('question.in: must be "minutes", or left out for hours and minutes');
      if (a === b) problems.push("question: the two clocks show the same time");
      else if (givensRead)
        checkLeft(
          q,
          between(a, b),
          lengthOf((givens as ClockGivens | undefined)?.without),
          problems,
        );
      return;
    }
    if (a % 60 !== b % 60)
      problems.push(
        "question: the minutes of the two clocks differ, so no whole hours lie between",
      );
    else if (a === b) problems.push("question: the two clocks show the same time");
    return;
  }
  shownRef(q.clock, scene, "question.clock", problems);
  if (ask === "read-time" && asking.length > 0)
    problems.push(`clocks[${asking[0]}]: asks a time that read-time does not answer`);
}

/** oneClock refuses an option that is not a clock scene of one plain clock that shows its time. */
function oneClock(option: unknown, path: string, problems: Problems): void {
  const o = option as Obj;
  if (!isObj(o) || o.kind !== "clock" || !Array.isArray(o.clocks) || o.clocks.length !== 1) {
    problems.push(`${path}: must be a clock scene of one clock`);
    return;
  }
  const c = o.clocks[0] as Clock;
  plain(c, `${path}.clocks[0]`, problems);
  if (c.ask) problems.push(`${path}.clocks[0]: asks its time, and shows none`);
}

function checkWhich(
  givens: unknown,
  scene: Scene | undefined,
  offered: Offered | undefined,
  problems: Problems,
): void {
  if (!isObj(givens)) problems.push('givens: must give the time, as {"time": "4:00"}');
  else {
    only(givens, ["time"], "givens", problems, "the givens of which-clock");
    if (typeof givens.time !== "string" || parse(givens.time) === undefined)
      problems.push('givens.time: must be a time "H:MM"');
  }
  const offers = offered?.choices ?? [];
  if (!scene) {
    if (offers.length === 0)
      sceneless(
        "which-clock",
        "clocks offered as options, a scene of choices or the task's picture options",
        problems,
      );
    else choicesOf(offered, "which-clock", "clock", oneClock, problems);
    return;
  }
  if (scene.kind !== "choices") {
    problems.push("scene.kind: which-clock reads a scene of choices, each option a clock");
    return;
  }
  if (offers.length > 0)
    problems.push("choices: the scene of choices draws the clocks; offer them once");
  scene.options.forEach((option, i) => {
    oneClock(option, `options[${i}]`, problems);
  });
}

function check(
  question: unknown,
  givens: unknown,
  scene: Scene | undefined,
  offered?: Offered,
): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  if (ask === "which-clock") {
    checkWhich(givens, scene, offered, problems);
    return problems;
  }
  if (!scene) {
    sceneless(ask, "a scene of clocks", problems);
    return problems;
  }
  if (scene.kind !== "clock") {
    problems.push(`scene.kind: ${ask} reads a scene of clocks`);
    return problems;
  }
  checkClocks(q, ask, givens, scene, problems);
  if ((offered?.choices ?? []).length > 0) {
    if (ask === "how-long" || ask === "duration")
      problems.push(
        ask === "how-long"
          ? "choices: how-long answers with a number of hours, not a picture option"
          : "choices: duration answers how long it is, not by a picture option",
      );
    else choicesOf(offered, ask, "clock", oneClock, problems);
  }
  return problems;
}

/** shows answers by the letter of the one clock offered that shows a time, minutes round the face. */
function shows(clocks: readonly ClockScene[], want: number, reads: string[]): Proof {
  const hits: Value[] = clocks.flatMap((o, i) =>
    minutesOf(o.clocks[0]!.time!) === want ? [{ letter: letters[i]! }] : [],
  );
  if (hits.length === 1) return solved(hits[0]!, reads);
  return unsolved(
    hits.length === 0
      ? `no option shows ${timeOf(want)}`
      : `${hits.length} options show ${timeOf(want)}`,
    reads,
    hits,
  );
}

function solve(
  scene: Scene | undefined,
  question: ClockQuestion,
  givens: ClockGivens,
  offered?: Offered,
): Proof {
  const offers = (offered?.choices ?? []) as ClockScene[];
  if (question.ask === "which-clock") {
    if (scene?.kind === "choices") {
      const options = scene.options as unknown as ClockScene[];
      return shows(
        options,
        minutesOf(givens.time!),
        options.map((_, i) => `options[${i}]`),
      );
    }
    if (offers.length === 0) return noScene;
    return shows(offers, minutesOf(givens.time!), []);
  }
  if (!scene) return noScene;
  const proof = solveClocks(scene as ClockScene, question, givens ?? {});
  if (offers.length === 0 || !proof.proved || !("text" in proof.answer)) return proof;
  return shows(offers, minutesOf(proof.answer.text), proof.reads);
}

function solveClocks(s: ClockScene, question: ClockQuestion, givens: ClockGivens): Proof {
  const labels = s.clocks.map((c) => c.label);
  const indexOf = (ref: ClockRef | undefined, fallback: number) =>
    ref === undefined ? fallback : typeof ref === "number" ? ref : labels.indexOf(ref);
  const shown = s.clocks.flatMap((c, i) => (c.ask ? [] : [i]));
  const asking = s.clocks.flatMap((c, i) => (c.ask ? [`clocks[${i}]`] : []));
  const at = (i: number) => minutesOf(s.clocks[i]!.time!);
  switch (question.ask) {
    case "read-time":
    case "later-by":
    case "earlier-by": {
      const i = indexOf(question.clock, shown[0]!);
      const hours = (givens?.hours ?? []).reduce((a, b) => a + b, 0);
      const by = question.ask === "read-time" ? 0 : question.ask === "later-by" ? hours : -hours;
      const reads = [`clocks[${i}]`, ...(question.ask === "read-time" ? [] : asking)];
      return solved({ text: timeOf(at(i) + by * 60) }, reads);
    }
    case "how-long":
    case "duration": {
      const from = indexOf(question.from, 0);
      const to = indexOf(question.to, 1);
      const reads = [`clocks[${from}]`, `clocks[${to}]`];
      const whole = between(at(from), at(to));
      if (question.ask === "how-long") return solved({ number: whole / 60 }, reads);
      const minutes = whole - lengthOf(givens.without);
      return solved(
        question.in === "minutes" ? { number: minutes } : { text: spoken(minutes) },
        reads,
      );
    }
    case "time-after":
    case "time-before":
    case "real-time": {
      const i = indexOf(question.clock, shown[0]!);
      const reads = [`clocks[${i}]`, ...(question.ask === "real-time" ? [] : asking)];
      const steps = lengthOf(givens.steps);
      const by =
        question.ask === "time-after"
          ? steps
          : question.ask === "time-before"
            ? -steps
            : givens.fast !== undefined
              ? -givens.fast
              : givens.slow!;
      return solved({ text: timeOf(at(i) + by) }, reads);
    }
    default: {
      const reads = s.clocks.map((_, i) => `clocks[${i}]`);
      const times = shown.map(at);
      const steps = times.slice(1).map((t, i) => (((t - times[i]!) % round) + round) % round);
      if (steps.some((d) => d !== steps[0]))
        return unsolved("the clocks of the row do not move on by one step", reads);
      return solved({ text: timeOf(times[times.length - 1]! + steps[0]!) }, reads);
    }
  }
}

/** The facts of clocks are the clocks, each its time or its question mark; of choices, the options. */
function facts(scene: Scene): string[] {
  if (scene.kind === "choices") return scene.options.map((_, i) => `options[${i}]`);
  return scene.clocks.map((_, i) => `clocks[${i}]`);
}

/** clockSolver reads analog clocks: the questions of ClockQuestion. */
export const clockSolver: Solver<Scene, ClockQuestion, ClockGivens> = {
  name: "clock",
  kinds: ["clock", "choices"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
