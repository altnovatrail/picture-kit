import type { ClockScene } from "../kinds/clock.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems } from "../read.ts";
import type { ClockGivens } from "./clock.ts";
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
import { type Proof, solved, unsolved } from "./proof.ts";
import { noGivens } from "./question.ts";

/**
 * The questions that read all the faces of a scene together, in the order the scene gives them. Each
 * face shows its time, with no digits, no "?" and no mirror; more or fewer faces are refused.
 *
 * - `drift-pair`: two clocks set right together some time ago, each going wrong by the same each hour,
 *   read now. The scene is two faces, what each shows; givens.off, what each goes wrong by, two
 *   different whole numbers in the order of the faces, -59 to 59 minutes each hour, below 0 for a slow
 *   clock and 0 for a right one. The faces are as far apart as the shorter way round tells, under 6
 *   hours, and the hours gone are that gap divided by the difference of the two numbers. With want
 *   "true", the real time now, a time; with "set", the time when both were right, a time; with "hours",
 *   how many hours have gone, a number. Refused: two faces alike or 6 hours apart, and a clock behind
 *   that should be ahead. Not proved: a time between two minutes, or hours that are not whole.
 * - `real-among`: the real time by three or four wrong clocks, when nobody knows which is fast, which is
 *   slow, nor which error is whose. The scene is the faces; givens.wrong, by how many minutes the clocks
 *   are wrong, as many different whole numbers, 0 to 59, in any order. Every minute of the 12 hours is
 *   tried; the errors of the clocks, each the shorter way round, have to be those numbers. A time; not
 *   proved when none or several fit, the several its candidates.
 * - `there-and-back`: a way to a place whose clocks differ, and back, both ways equally long. The scene
 *   is four faces: the start by the clock at home, the landing by the clock there, the start there, the
 *   landing at home. No givens. Each landing is later than its start by its own clock, by less than 12
 *   hours, which the statement tells. With want "way", how long one way lasts, half of what the two seem
 *   to last together; with "ahead", by how much the clocks there are ahead of those at home, half of what
 *   the way there seems to last longer; a text as `duration` words it, "4 hours". Refused: a landing at
 *   the time of its start, no whole minutes, and "ahead" unless the way there seems the longer.
 * - `hands`: how many times the two hands `make` "together", one over the other, "opposite", one straight
 *   line, or "right-angle". The scene is one face, the start; givens.hours, how long it goes on, a whole
 *   number, 1 to 48. The moment of the start is not counted, that of the end is. A number.
 */
export type ClockFacesQuestion =
  | { ask: "drift-pair"; want: "true" | "set" | "hours" }
  | { ask: "real-among" }
  | { ask: "there-and-back"; want: "way" | "ahead" }
  | { ask: "hands"; make: "together" | "opposite" | "right-angle" };

export const facesMembers = {
  "drift-pair": ["want"],
  "real-among": [],
  "there-and-back": ["want"],
  hands: ["make"],
} as const;
type Ask = keyof typeof facesMembers;

export function readsFaces(ask: string): ask is Ask {
  return Object.hasOwn(facesMembers, ask);
}

/** How many faces each question reads, the fewest and the most, and what they are. */
const counts: Record<Ask, { least: number; most: number; what: string }> = {
  "drift-pair": { least: 2, most: 2, what: "two clocks, what each shows now" },
  "real-among": { least: 3, most: 4, what: "three or four wrong clocks" },
  "there-and-back": {
    least: 4,
    most: 4,
    what: "four clocks: the start at home, the landing there, the start there, the landing at home",
  },
  hands: { least: 1, most: 1, what: "one clock, the start" },
};

type Make = Extract<ClockFacesQuestion, { ask: "hands" }>["make"];
/** The turns of the minute hand from the hour hand that make each figure, in half degrees. */
const turns: Record<Make, readonly number[]> = {
  together: [0],
  opposite: [360],
  "right-angle": [180, 540],
};
const fullTurn = 720;

// --- the check --------------------------------------------------------------------------------

const timesOf = (scene: ClockScene): number[] => scene.clocks.map((c) => minutesOf(c.time!));

/** givensOf reads the one member of the givens a question takes, or gives nothing for no object. */
function givensOf(givens: unknown, member: string, ask: Ask, example: string, problems: Problems) {
  if (!isObj(givens)) {
    problems.push(`givens: must give ${member}, as ${example}`);
    return undefined;
  }
  only(givens, [member], "givens", problems, `the givens of ${ask}`);
  return givens;
}

/** checkPair reads what the two clocks go wrong by, and that the faces, if given, part that way. */
function checkPair(givens: unknown, times: number[] | undefined, problems: Problems): void {
  const g = givensOf(givens, "off", "drift-pair", '{"off": [5, -4]}', problems);
  if (!g) return;
  const before = problems.length;
  const off = list(g.off, "givens.off", problems, 2, 2);
  off.forEach((o, i) => {
    int(o, `givens.off[${i}]`, problems, -59, 59);
  });
  if (problems.length > before) return;
  const [a, b] = off as [number, number];
  if (a === b) {
    problems.push("givens.off: the two go wrong alike, and never part");
    return;
  }
  if (!times) return;
  const gap = offBy(times[0]!, times[1]!);
  if (gap === 0) problems.push("clocks: the two show the same time, so no time has gone");
  else if (gap === round / 2)
    problems.push("clocks: the two are 6 hours apart, which does not tell the one ahead");
  else if (gap > 0 !== a > b)
    problems.push(
      `clocks: clocks[${a > b ? 0 : 1}] should be ahead by givens.off, and the shorter way round it is behind`,
    );
}

function checkAmong(givens: unknown, scene: ClockScene, problems: Problems): void {
  const g = givensOf(givens, "wrong", "real-among", '{"wrong": [5, 15, 20]}', problems);
  if (!g) return;
  const before = problems.length;
  const wrong = list(g.wrong, "givens.wrong", problems, 3, 4);
  wrong.forEach((w, i) => {
    int(w, `givens.wrong[${i}]`, problems, 0, 59);
    if (wrong.indexOf(w) < i) problems.push(`givens.wrong[${i}]: names ${String(w)} twice`);
  });
  if (problems.length === before && wrong.length !== scene.clocks.length)
    problems.push(
      `givens.wrong: gives ${wrong.length} errors for ${scene.clocks.length} clocks; one for each`,
    );
}

/** seeming are the minutes the way there and the way back seem to last. */
const seeming = ([a, b, c, d]: readonly number[]): [number, number] => [
  between(a!, b!),
  between(c!, d!),
];

function checkWays(want: string, times: number[], problems: Problems): void {
  const [there, back] = seeming(times);
  for (const [i, lasts] of [there, back].entries())
    if (lasts === 0)
      problems.push(
        `clocks[${2 * i + 1}]: a landing at the time of its start leaves no time for the way`,
      );
  if (problems.length > 0) return;
  if ((there + back) % 2 !== 0)
    problems.push(
      `clocks: the ways seem to last ${there + back} minutes together, and half of them is no whole minute`,
    );
  if (want === "ahead" && there <= back)
    problems.push(
      "question.want: the way there does not seem the longer, so the clocks there are not ahead",
    );
}

/** checkFaces refuses what a question of ClockFacesQuestion cannot read; the clocks are plain ones. */
export function checkFaces(
  q: Obj,
  ask: Ask,
  givens: unknown,
  scene: ClockScene,
  problems: Problems,
): void {
  const { least, most, what } = counts[ask];
  if (scene.clocks.length < least || scene.clocks.length > most)
    problems.push(`clocks: ${ask} reads ${what}, and the scene has ${scene.clocks.length}`);
  scene.clocks.forEach((c, i) => {
    if (c.ask) problems.push(`clocks[${i}]: asks its time, and ${ask} reads the time it shows`);
  });
  const times = problems.length === 0 ? timesOf(scene) : undefined;
  if (ask === "hands") {
    oneOf(q.make, Object.keys(turns), "question.make", problems);
    const g = givensOf(givens, "hours", ask, '{"hours": 12}', problems);
    if (g) int(g.hours, "givens.hours", problems, 1, 48);
  } else if (ask === "real-among") checkAmong(givens, scene, problems);
  else if (ask === "drift-pair") {
    oneOf(q.want, ["true", "set", "hours"], "question.want", problems);
    checkPair(givens, times, problems);
  } else {
    const want = oneOf(q.want, ["way", "ahead"], "question.want", problems);
    noGivens(givens, problems);
    if (times && problems.length === 0) checkWays(want, times, problems);
  }
}

// --- the answers ------------------------------------------------------------------------------

/** solvePair works back from two wrong clocks; every quotient is taken last, of whole numbers. */
function solvePair(
  want: "true" | "set" | "hours",
  [a, b]: readonly number[],
  off: readonly number[],
  reads: string[],
): Proof {
  const gap = offBy(a!, b!);
  const each = off[0]! - off[1]!;
  if (want === "hours") {
    const hours = over(gap, each);
    if (Number.isInteger(hours)) return solved({ number: hours }, reads);
    return unsolved(
      `they part by ${Math.abs(each)} minutes an hour, and ${Math.abs(gap)} minutes are no whole number of hours`,
      reads,
    );
  }
  // An hour of real time is 60 minutes on: the face goes back by those too to where it was set right.
  const back = want === "true" ? off[0]! : off[0]! + 60;
  return timeProof(a! - over(back * gap, each), reads);
}

/** solveAmong tries every minute of the face as the real time. */
function solveAmong(times: readonly number[], wrong: readonly number[], reads: string[]): Proof {
  const sorted = (list: readonly number[]) => [...list].sort((x, y) => x - y).join(" ");
  const errors = sorted(wrong);
  const real = Array.from({ length: round }, (_, t) => t).filter(
    (t) => sorted(times.map((c) => Math.abs(offBy(c, t)))) === errors,
  );
  if (real.length === 1) return timeProof(real[0]!, reads);
  return unsolved(
    real.length === 0
      ? "at no time are the clocks wrong by those numbers of minutes"
      : `${real.length} times fit: ${real.map(timeOf).join(", ")}`,
    reads,
    real.map((t) => ({ text: timeOf(t) })),
  );
}

/**
 * meetings counts how many times the hands make a figure in some hours from a time. The minute hand
 * gains 11 half degrees on the hour hand each minute, and at 12:00 the two are together, so in half
 * degrees every place is a whole number and no moment is missed or rounded.
 */
function meetings(make: Make, start: number, hours: number): number {
  const [from, to] = [11 * start, 11 * (start + 60 * hours)];
  const upTo = (end: number, turn: number) => Math.floor((end - turn) / fullTurn);
  return turns[make].reduce((sum, turn) => sum + upTo(to, turn) - upTo(from, turn), 0);
}

export function solveFaces(
  s: ClockScene,
  question: ClockFacesQuestion,
  givens: ClockGivens,
): Proof {
  const times = timesOf(s);
  const reads = s.clocks.map((_, i) => `clocks[${i}]`);
  switch (question.ask) {
    case "drift-pair":
      return solvePair(question.want, times, givens.off!, reads);
    case "real-among":
      return solveAmong(times, givens.wrong!, reads);
    case "hands":
      return solved({ number: meetings(question.make, times[0]!, givens.hours as number) }, reads);
    default: {
      const [there, back] = seeming(times);
      const twice = question.want === "way" ? there + back : there - back;
      return solved({ text: spoken(twice / 2) }, reads);
    }
  }
}
