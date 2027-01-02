import type { ChoicesScene } from "../kinds/choices.ts";
import { type Clock, type ClockScene, type Face, parse } from "../kinds/clock.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems } from "../read.ts";
import { choicesOf } from "./choice-scenes.ts";
import {
  type ClockFacesQuestion,
  checkAngle,
  checkFaces,
  facesMembers,
  readsFaces,
  solveFaces,
  solveSwap,
} from "./clock-faces.ts";
import {
  between,
  minutesOf,
  offBy,
  over,
  round,
  spoken,
  timeOf,
  timeProof,
} from "./clock-parts.ts";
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

/**
 * A step of time-after or time-before, or a stretch of duration's without: hours, minutes and
 * seconds, one of them at least, minutes 0 to 1440 in a step and 0 to 59 in a stretch, seconds 0 to
 * 59; and times, 2 to 100, so many such steps one after another, one when it is left out. All the
 * steps, or stretches, together are whole minutes.
 */
export type ClockStep = { hours?: number; minutes?: number; seconds?: number; times?: number };

/**
 * The givens of clocks: hours, the whole hours of each step of later-by
 * (one step or two, one after the other) or of earlier-by, and of hands how
 * many, a number, 1 to 48; time, "H:MM", the time which-clock asks for; steps, the steps of time-after and
 * time-before, one to three, each of 0 to 12 hours, 0 to 1440 minutes and 0
 * to 59 seconds, more than 0, and maybe times; without, the stretches of
 * duration that do not count, one to three, the same but of 0 to 11 hours and
 * 0 to 59 minutes; fast or slow, the minutes, 1 to 59, by which the clock of real-time is fast
 * or slow.
 *
 * Of drift: set, "H:MM", when the clock was right, or, with want "set-to",
 * right, "H:MM", when it will be right; and, but with want "rate",
 * exactly one of gains and loses, 1 to 59, what it goes wrong by each hour, in
 * minutes, or in seconds with unit "seconds". Of drift-gap: off, a list of
 * one or two whole numbers, -59 to 59 but 0, the minutes each clock goes wrong
 * by each hour, below 0 for a slow one, a single one beside a clock that is
 * right; with want "apart" hours, a number here, 1 to 1000; with want "hours"
 * or "time" apart, 1 to 720 minutes; with want "right" off alone.
 *
 * Of drift-pair: off, two different whole numbers, -59 to 59 and 0 too, in
 * the order of the clocks. Of real-among: wrong, by how many minutes the
 * clocks are wrong, 0 to 59, one number for each clock, all different.
 *
 * Of hands-at: angle, 0 to 180 whole degrees, with side and nth, or swap alone,
 * as the question says.
 */
export type ClockGivens = {
  hours?: number[] | number;
  time?: string;
  steps?: ClockStep[];
  without?: ClockStep[];
  fast?: number;
  slow?: number;
  set?: string;
  gains?: number;
  loses?: number;
  unit?: "seconds";
  off?: number[];
  apart?: number;
  right?: string;
  wrong?: number[];
  angle?: number;
  side?: "behind" | "past";
  nth?: number;
  swap?: true;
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
 * - `drift`: a clock that gains or loses the same each hour. The hours run
 *   from givens.set round the face, more than none and under 12. With want
 *   "shows", what the wrong clock shows when the clock of the scene shows the
 *   real time, a time; with "true", the real time when the clock of the scene
 *   is the wrong one, a time — none when two real times under 12 hours fit, as
 *   of a fast clock that may have gone round once more. Both read one clock,
 *   and one that asks as the place of the answer. With "rate", the minutes the
 *   clock gains or loses each hour, a number that says not which: it reads
 *   two clocks, clock the wrong one and real the right one, the one left out
 *   being the other of two, less than an hour apart and not alike. With
 *   "set-to", what the clock must be set to now, ahead for one that loses and
 *   back for one that gains, so that it is right at givens.right, a time: the
 *   clock of the scene shows the real time now, more than none and under 12
 *   hours before. An answer that is no whole minute is not proved.
 * - `drift-gap`: clocks that go wrong by the same each hour, set right
 *   together at the time the scene shows, on one face or on two alike. In an
 *   hour they part by the difference of the two givens.off, or by the single
 *   one. With want "apart", how many minutes they are apart after so many
 *   hours, a number; with "hours", after how many hours they are givens.apart
 *   minutes apart, a number, not proved unless whole; with "time", the real
 *   time then, a time, under 12 hours on. With "right", after how many hours
 *   every clock first shows the right time again at the same moment, each wrong
 *   by a whole number of times 12 hours, more than none: a number, not proved
 *   unless whole; or with in "days" the days, refused unless whole. Two that
 *   go wrong alike are refused.
 *
 * The questions of ClockFacesQuestion read all the faces of a scene together:
 * two wrong clocks, three or four, a way there and back, the hands as they turn,
 * of which `hands-at` with givens.swap reads no scene.
 *
 * A question that answers with a time answers instead, when the task's
 * options are pictures, by the letter of the picture option whose clock
 * shows that time, each a clock scene of one clock.
 *
 * A clock that shows its time in digits is refused: digits read the clock for
 * the learner. A clock in a mirror is read by its time, what it shows without
 * the mirror, by read-time, time-after, time-before, duration and drift, but
 * for a face of ticks alone, which looks right at another time; the other
 * questions and the picture options refuse it.
 */
export type ClockQuestion =
  | {
      ask: "read-time" | "later-by" | "earlier-by" | "time-after" | "time-before" | "real-time";
      clock?: ClockRef;
    }
  | { ask: "how-long"; from?: ClockRef; to?: ClockRef }
  | { ask: "duration"; from?: ClockRef; to?: ClockRef; in?: "minutes" }
  | { ask: "drift"; want: "shows" | "true" | "set-to"; clock?: ClockRef }
  | { ask: "drift"; want: "rate"; clock?: ClockRef; real?: ClockRef }
  | { ask: "drift-gap"; want: "apart" | "hours" | "time" }
  | { ask: "drift-gap"; want: "right"; in?: "days" }
  | { ask: "which-clock" | "next-clock" }
  | ClockFacesQuestion;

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
  drift: ["want", "clock", "real"],
  "drift-gap": ["want", "in"],
  ...facesMembers,
} as const;
const stepAsks: readonly string[] = ["time-after", "time-before"];
/** The questions that read a clock in a mirror. */
const mirrorAsks: readonly string[] = [...stepAsks, "read-time", "duration", "drift"];
const wants = {
  drift: ["shows", "true", "rate", "set-to"],
  "drift-gap": ["apart", "hours", "time", "right"],
} as const;
/** The longest duration answered in minutes. */
const minutesMost = 300;

type Scene = ClockScene | ChoicesScene;

/**
 * checkStretch reads a stretch of hours, minutes and seconds, more than none, and how many times it
 * comes; none says what one of none is.
 */
function checkStretch(
  step: unknown,
  path: string,
  most: { hours: number; minutes: number },
  what: { a: string; none: string },
  problems: Problems,
): void {
  if (!isObj(step)) {
    problems.push(`${path}: must be ${what.a}, as {"hours": 1, "minutes": 15}`);
    return;
  }
  only(step, ["hours", "minutes", "seconds", "times"], path, problems, what.a);
  const before = problems.length;
  const h =
    step.hours === undefined ? 0 : int(step.hours, `${path}.hours`, problems, 0, most.hours);
  const m =
    step.minutes === undefined
      ? 0
      : int(step.minutes, `${path}.minutes`, problems, 0, most.minutes);
  const s = step.seconds === undefined ? 0 : int(step.seconds, `${path}.seconds`, problems, 0, 59);
  if (step.times !== undefined) int(step.times, `${path}.times`, problems, 2, 100);
  if (problems.length === before && h + m + s === 0) problems.push(`${path}: ${what.none}`);
}

/** wholeMinutes refuses steps or stretches that together end between two minutes. */
function wholeMinutes(steps: unknown, path: string, before: number, problems: Problems): void {
  if (problems.length > before) return;
  const minutes = lengthOf(steps as ClockStep[]);
  if (!Number.isInteger(minutes))
    problems.push(
      `${path}: together they last ${Math.round(minutes * 60)} seconds, not whole minutes, which a clock face does not show`,
    );
}

/** checkSteps reads the steps of time-after and time-before. */
function checkSteps(ask: string, givens: unknown, problems: Problems): void {
  if (!isObj(givens)) {
    problems.push('givens: must give the steps, as {"steps": [{"hours": 1, "minutes": 15}]}');
    return;
  }
  only(givens, ["steps"], "givens", problems, `the givens of ${ask}`);
  const what = { a: "a step", none: "a step moves the time on" };
  const before = problems.length;
  list(givens.steps, "givens.steps", problems, 1, 3).forEach((step, i) => {
    checkStretch(step, `givens.steps[${i}]`, { hours: 12, minutes: 1440 }, what, problems);
  });
  wholeMinutes(givens.steps, "givens.steps", before, problems);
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
  const before = problems.length;
  list(givens.without, "givens.without", problems, 1, 3).forEach((stretch, i) => {
    checkStretch(stretch, `givens.without[${i}]`, { hours: 11, minutes: 59 }, what, problems);
  });
  wholeMinutes(givens.without, "givens.without", before, problems);
}

/** lengthOf is how many minutes steps or stretches last together. */
function lengthOf(steps: readonly ClockStep[] | undefined): number {
  const one = (s: ClockStep) => (s.hours ?? 0) * 3600 + (s.minutes ?? 0) * 60 + (s.seconds ?? 0);
  return (steps ?? []).reduce((sum, s) => sum + one(s) * (s.times ?? 1), 0) / 60;
}

/** checkDrift reads when a clock of drift was or will be right, and what it goes wrong by each hour. */
function checkDrift(want: unknown, givens: unknown, problems: Problems): void {
  const when = want === "set-to" ? "right" : "set";
  const is = want === "set-to" ? "will be" : "was";
  if (!isObj(givens)) {
    problems.push(
      `givens: must say when the clock ${is} right, as {"${when}": "7:00", "loses": 6}`,
    );
    return;
  }
  const rate = want === "rate";
  const own = rate ? ["set"] : [when, "gains", "loses", "unit"];
  only(givens, own, "givens", problems, `the givens of drift${rate ? " that asks the rate" : ""}`);
  const time = givens[when];
  if (typeof time !== "string" || parse(time) === undefined)
    problems.push(`givens.${when}: must be the time "H:MM" when the clock ${is} right`);
  if (rate) return;
  const said = (["gains", "loses"] as const).filter((m) => givens[m] !== undefined);
  if (said.length !== 1) problems.push("givens: give exactly one of gains and loses");
  for (const m of said) int(givens[m], `givens.${m}`, problems, 1, 59);
  if (givens.unit !== undefined && givens.unit !== "seconds")
    problems.push('givens.unit: must be "seconds", or left out for minutes');
}

/** checkGap reads what the clocks of drift-gap go wrong by, and how long or how far it is asked for. */
function checkGap(want: unknown, givens: unknown, problems: Problems): void {
  if (!isObj(givens)) {
    problems.push(
      `givens: must say how the clocks go wrong, as {"off": [6, -4]${want === "right" ? "" : ', "hours": 5'}}`,
    );
    return;
  }
  const told = want === "right" ? undefined : want === "apart" ? "hours" : "apart";
  const own = told === undefined ? ["off"] : ["off", told];
  only(givens, own, "givens", problems, `the givens of drift-gap that asks ${want}`);
  if (told !== undefined)
    int(givens[told], `givens.${told}`, problems, 1, told === "hours" ? 1000 : round);
  const off = list(givens.off, "givens.off", problems, 1, 2);
  off.forEach((o, i) => {
    int(o, `givens.off[${i}]`, problems, -59, 59);
    if (o === 0)
      problems.push(`givens.off[${i}]: a clock that is right goes wrong by nothing; leave it out`);
  });
  if (off.length === 2 && off[0] === off[1])
    problems.push("givens.off: the two go wrong alike, and never part");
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

/**
 * plain refuses a clock that shows its time in digits, or in a mirror; read says that the question
 * reads one in a mirror, which a face of marks alone does not tell from a plain one.
 */
function plain(c: Clock, path: string, problems: Problems, read?: { face: Face }): void {
  if (c.digital) problems.push(`${path}.digital: the digits read the clock for the learner`);
  if (!c.mirror) return;
  if (!read) problems.push(`${path}.mirror: a clock in a mirror is a turn of a figure`);
  else if (read.face === "ticks")
    problems.push(
      `${path}.mirror: a face of marks alone looks right in a mirror, at another time; give it numbers`,
    );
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
  const mirror = mirrorAsks.includes(ask) ? { face: scene.face ?? "numbers" } : undefined;
  scene.clocks.forEach((c, i) => {
    plain(c, `clocks[${i}]`, problems, mirror);
  });
  if (ask === "drift-gap") {
    checkTogether(q, givens, scene, problems);
    return;
  }
  if (readsFaces(ask)) {
    checkFaces(q, ask, givens, scene, problems);
    return;
  }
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
  else if (ask === "drift")
    checkDrift(oneOf(q.want, wants.drift, "question.want", problems), givens, problems);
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
  if (ask === "drift" && q.want === "rate") {
    checkRate(q, scene, givensRead ? (givens as ClockGivens).set : undefined, problems);
    return;
  }
  if (ask === "drift" && q.real !== undefined)
    problems.push('question.real: only want "rate" reads a right clock beside the wrong one');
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
  const shown = shownRef(q.clock, scene, "question.clock", problems);
  if (ask === "read-time" && asking.length > 0)
    problems.push(`clocks[${asking[0]}]: asks a time that read-time does not answer`);
  if (ask === "drift" && shown !== undefined && givensRead)
    checkSince(q.want, scene.clocks[shown]!.time!, givens as ClockGivens, problems);
}

/** checkSince refuses a clock with no time between the one it shows and the one it is right at. */
function checkSince(want: unknown, time: string, givens: ClockGivens, problems: Problems): void {
  if (want !== "set-to") sinceSet(time, givens.set!, problems);
  else if (minutesOf(time) === minutesOf(givens.right!))
    problems.push(
      `givens.right: it is ${givens.right} now; the clock is to be right later, under 12 hours on`,
    );
}

/** sinceSet refuses a clock that shows the time it was set right at: no hours have gone. */
function sinceSet(time: string, set: string, problems: Problems): void {
  if (minutesOf(time) === minutesOf(set))
    problems.push(`givens.set: the clock still shows ${set}; some of the 12 hours have to go by`);
}

/** rateClocks are the wrong clock and the right one of drift's rate: of two, one names the other. */
function rateClocks(q: Obj, scene: ClockScene, problems: Problems): [number, number] | undefined {
  const two = scene.clocks.length === 2;
  if (q.clock === undefined && q.real === undefined) {
    problems.push("question: name the wrong clock, clock, or the right one, real");
    return undefined;
  }
  const labels = scene.clocks.map((c) => c.label);
  const other = (ref: unknown) => {
    const at = two && ref !== undefined ? refOf(ref, labels, "clocks", "", []) : undefined;
    return at === undefined ? undefined : 1 - at;
  };
  const wrong = shownRef(q.clock, scene, "question.clock", problems, other(q.real));
  const real = shownRef(q.real, scene, "question.real", problems, other(q.clock));
  if (wrong === undefined || real === undefined) return undefined;
  if (wrong !== real) return [wrong, real];
  problems.push("question.real: is the same clock as question.clock");
  return undefined;
}

/** checkRate reads the two clocks of drift's rate: alike they show no rate, an hour apart too much. */
function checkRate(q: Obj, scene: ClockScene, set: string | undefined, problems: Problems): void {
  const asks = scene.clocks.findIndex((c) => c.ask);
  if (asks >= 0) problems.push(`clocks[${asks}]: a rate is no time for a clock to ask`);
  const pair = rateClocks(q, scene, problems);
  if (!pair) return;
  const [wrong, real] = pair.map((i) => scene.clocks[i]!.time!) as [string, string];
  const off = offBy(minutesOf(wrong), minutesOf(real));
  if (off === 0) problems.push("clocks: the two show the same time, so neither is wrong");
  else if (Math.abs(off) >= 60)
    problems.push("clocks: the wrong clock is an hour or more off, and may have gone round");
  if (set !== undefined) sinceSet(real, set, problems);
}

/** checkTogether reads the clocks of drift-gap: one or two, alike, at the time they were set right. */
function checkTogether(q: Obj, givens: unknown, scene: ClockScene, problems: Problems): void {
  const want = oneOf(q.want, wants["drift-gap"], "question.want", problems);
  const before = problems.length;
  checkGap(want, givens, problems);
  if (q.in !== undefined && (want !== "right" || q.in !== "days"))
    problems.push('question.in: must be "days", with want "right" alone, or left out for hours');
  else if (q.in === "days" && problems.length === before) {
    const hours = rightAgain((givens as ClockGivens).off!);
    if (!Number.isInteger(hours / 24))
      problems.push(
        `question.in: both are right again after ${round} ÷ ${round / hours} hours, no whole number of days`,
      );
  }
  if (scene.clocks.length > 2)
    problems.push("clocks: drift-gap reads one clock or two, at the time they were set right");
  const asks = scene.clocks.findIndex((c) => c.ask);
  if (asks >= 0) problems.push(`clocks[${asks}]: must show the time the clocks were set right`);
  else if (new Set(scene.clocks.map((c) => minutesOf(c.time!))).size > 1)
    problems.push("clocks: set right together, the two show one time");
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

/** noTime says how a question answers when it is not by a time, which no picture option shows. */
function noTime(ask: string, want: unknown): string | undefined {
  if (ask === "how-long") return "with a number of hours, not a picture option";
  if (ask === "duration") return "how long it is, not by a picture option";
  if (ask === "there-and-back") return "how long it is, not by a picture option";
  if (ask === "hands-at" && want !== "time")
    return `${want} with a length of time, not a picture option`;
  if (ask === "hands") return "with a number of times, not a picture option";
  if (want === "rate" || want === "apart" || want === "hours" || want === "right")
    return `${want} with a number, not a picture option`;
  return undefined;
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
    if (ask === "hands-at") {
      checkAngle(q, givens, undefined, problems);
      if ((offered?.choices ?? []).length > 0)
        problems.push(`choices: ${ask} answers ${noTime(ask, q.want)}`);
    } else sceneless(ask, "a scene of clocks", problems);
    return problems;
  }
  if (scene.kind !== "clock") {
    problems.push(`scene.kind: ${ask} reads a scene of clocks`);
    return problems;
  }
  checkClocks(q, ask, givens, scene, problems);
  if ((offered?.choices ?? []).length > 0) {
    const said = noTime(ask, q.want);
    if (said !== undefined) problems.push(`choices: ${ask} answers ${said}`);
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
  if (!scene) return question.ask === "hands-at" ? solveSwap() : noScene;
  const proof = solveClocks(scene as ClockScene, question, givens ?? {});
  if (offers.length === 0 || !proof.proved || !("text" in proof.answer)) return proof;
  return shows(offers, minutesOf(proof.answer.text), proof.reads);
}

/** rightAgain is after how many hours clocks that go wrong by some minutes each hour are all right at once. */
function rightAgain(off: readonly number[]): number {
  const common = (a: number, b: number): number => (b === 0 ? a : common(b, a % b));
  return round / off.map(Math.abs).reduce((a, b) => common(a, b), 0);
}

/**
 * drifted answers the time of drift from the clock shown. The wrong clock runs `goes` minutes, or
 * seconds, in a real hour of `hour` of them; every quotient is taken last, of whole numbers.
 */
function drifted(
  want: "shows" | "true" | "set-to",
  shown: number,
  givens: ClockGivens,
  reads: string[],
): Proof {
  const hour = givens.unit === "seconds" ? 3600 : 60;
  const goes = hour + (givens.gains ?? -givens.loses!);
  if (want === "set-to") {
    const until = between(shown, minutesOf(givens.right!));
    return timeProof(shown + over(until * (hour - goes), hour), reads);
  }
  const set = minutesOf(givens.set!);
  const since = between(set, shown);
  if (want === "shows") return timeProof(set + over(since * goes, hour), reads);
  // A fast clock may have gone round once more than the hours since it was set.
  const real = [since, since + round].map((w) => w * hour).filter((w) => w < round * goes);
  const times = real.map((w) => set + over(w, goes));
  if (real.length === 0)
    return unsolved("the real hours since the clock was right are 12 or more", reads);
  if (real.length === 1) return timeProof(times[0]!, reads);
  return unsolved(
    "two real times fit, as the clock may have gone round once more",
    reads,
    times.filter((t) => Number.isInteger(t)).map((t) => ({ text: timeOf(t) })),
  );
}

/** parted answers drift-gap: the clocks part by one number of minutes each hour. */
function parted(
  question: Extract<ClockQuestion, { ask: "drift-gap" }>,
  shown: number,
  givens: ClockGivens,
  reads: string[],
): Proof {
  const { want } = question;
  if (want === "right") {
    const again = rightAgain(givens.off!);
    if (question.in === "days") return solved({ number: again / 24 }, reads);
    if (Number.isInteger(again)) return solved({ number: again }, reads);
    return unsolved(
      `both are right again after ${round} ÷ ${round / again} hours, no whole number of hours`,
      reads,
    );
  }
  const [a, b = 0] = givens.off!;
  const each = Math.abs(a! - b);
  if (want === "apart") return solved({ number: each * (givens.hours as number) }, reads);
  const hours = over(givens.apart!, each);
  if (Number.isNaN(hours))
    return unsolved(
      `they part by ${each} minutes an hour, and ${givens.apart} minutes are no whole number of hours`,
      reads,
    );
  if (want === "hours") return solved({ number: hours }, reads);
  if (hours >= 12)
    return unsolved(`it takes ${hours} hours, and a face tells no time 12 hours on or more`, reads);
  return timeProof(shown + hours * 60, reads);
}

function solveClocks(s: ClockScene, question: ClockQuestion, givens: ClockGivens): Proof {
  if (readsFaces(question.ask)) return solveFaces(s, question as ClockFacesQuestion, givens);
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
      const hours = ((givens.hours ?? []) as number[]).reduce((a, b) => a + b, 0);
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
    case "drift": {
      if (question.want !== "rate") {
        const i = indexOf(question.clock, shown[0]!);
        return drifted(question.want, at(i), givens, [`clocks[${i}]`, ...asking]);
      }
      const [wrong, real] = rateClocks(question as Obj, s, [])!;
      const reads = [`clocks[${wrong}]`, `clocks[${real}]`];
      const off = Math.abs(offBy(at(wrong), at(real)));
      const each = over(off * 60, between(minutesOf(givens.set!), at(real)));
      if (!(each <= 59))
        return unsolved("it goes wrong by no whole number of minutes each hour, 1 to 59", reads);
      return solved({ number: each }, reads);
    }
    case "drift-gap":
      return parted(
        question,
        at(0),
        givens,
        s.clocks.map((_, i) => `clocks[${i}]`),
      );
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
