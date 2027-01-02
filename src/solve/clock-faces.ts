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
import { noGivens, sceneless } from "./question.ts";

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
 * - `hands-at`: when the two hands, which move evenly, make a told angle. The scene is one face, the
 *   start, whose moment does not count. Givens: `angle`, the smaller one between the hands, a whole
 *   number of degrees, 0 to 180; `side`, where the minute hand is, "behind" the hour hand or "past" it,
 *   either when left out, and refused with 0 and 180, which have no side; and `nth`, the how-manieth time
 *   they make it, 1 to 22, 1 when left out. With want "minutes", how many minutes from the start, a
 *   number; with "time", the time then; with "between", how many minutes from then to the next time the
 *   hands are as the givens say, a number. Not proved where it is no whole minute; but minutes and
 *   between with `in` "h" answer as a part of an hour in its lowest terms, a text, "12/11", "2/5" or
 *   for whole hours "1".
 *   Or givens `swap`, true, alone, with want "minutes" and in "h": how long it is until the hands have
 *   changed places, the hour hand where the minute hand was and the other way round, for the first time,
 *   "12/13". It reads no scene, and refuses one: from a whole minute of a face they do so never but at
 *   12:00, where both are at one place.
 */
export type ClockFacesQuestion =
  | { ask: "drift-pair"; want: "true" | "set" | "hours" }
  | { ask: "real-among" }
  | { ask: "there-and-back"; want: "way" | "ahead" }
  | { ask: "hands"; make: "together" | "opposite" | "right-angle" }
  | { ask: "hands-at"; want: "minutes" | "between"; in?: "h" }
  | { ask: "hands-at"; want: "time" };

export const facesMembers = {
  "drift-pair": ["want"],
  "real-among": [],
  "there-and-back": ["want"],
  hands: ["make"],
  "hands-at": ["want", "in"],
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
  "hands-at": { least: 1, most: 1, what: "one clock, the start" },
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

/** checkAngle reads the angle the hands are to make, or that they are to change places. */
export function checkAngle(
  q: Obj,
  givens: unknown,
  scene: ClockScene | undefined,
  problems: Problems,
): void {
  const want = oneOf(q.want, ["minutes", "time", "between"], "question.want", problems);
  if (q.in !== undefined && (q.in !== "h" || want === "time"))
    problems.push('question.in: must be "h", with want "minutes" or "between", or left out');
  if (!isObj(givens)) {
    problems.push('givens: must give the angle, as {"angle": 42, "side": "past"}');
    return;
  }
  if (givens.swap !== undefined) {
    only(givens, ["swap"], "givens", problems, "the givens of hands-at with swap");
    if (givens.swap !== true) problems.push("givens.swap: must be true, or left out");
    if (want !== "minutes" || q.in !== "h")
      problems.push(
        'question.want: with swap ask the "minutes", with in "h", for they are not whole',
      );
    if (scene)
      problems.push(
        "clocks: from a whole minute of a face the hands never come to change places; ask it with no scene",
      );
    return;
  }
  only(givens, ["angle", "side", "nth"], "givens", problems, "the givens of hands-at");
  const angle = int(givens.angle, "givens.angle", problems, 0, 180);
  if (givens.side !== undefined) {
    oneOf(givens.side, ["behind", "past"], "givens.side", problems);
    if (angle % 180 === 0)
      problems.push(`givens.side: an angle of ${angle} has no side; leave side out`);
  }
  if (givens.nth !== undefined) int(givens.nth, "givens.nth", problems, 1, 22);
  if (!scene) sceneless("hands-at", "a scene of clocks", problems);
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
  } else if (ask === "hands-at") checkAngle(q, givens, scene, problems);
  else if (ask === "real-among") checkAmong(givens, scene, problems);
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

/** partOfHour words some elevenths of a minute, or thirteenths of 12 hours, as a part of an hour. */
function partOfHour(n: number, d: number): string {
  const common = (a: number, b: number): number => (b === 0 ? a : common(b, a % b));
  const by = common(n, d);
  return d === by ? String(n / by) : `${n / by}/${d / by}`;
}

/** solveSwap: when the hour hand has gone x of a round to the minute hand's place, that one 12 x to the other's, 13 x is whole. */
export function solveSwap(): Proof {
  return solved({ text: partOfHour(12, 13) }, []);
}

/**
 * solveAngle finds when the hands make an angle. In half degrees the minute hand gains 11 a minute, so
 * from the start every place they can be at comes after a whole number of elevenths of a minute.
 */
function solveAngle(
  question: Extract<ClockFacesQuestion, { ask: "hands-at" }>,
  start: number,
  { angle, side, nth = 1 }: ClockGivens,
  reads: string[],
): Proof {
  const sides = side === undefined ? [-1, 1] : [side === "past" ? 1 : -1];
  const wins = new Set(
    sides.map((way) => {
      const gap = (((way * 2 * angle! - 11 * start) % fullTurn) + fullTurn) % fullTurn;
      return gap === 0 ? fullTurn : gap;
    }),
  );
  const first = [...wins].sort((a, b) => a - b);
  const won = (k: number) => first[k % first.length]! + fullTurn * Math.floor(k / first.length);
  const at = won(nth - 1);
  const elevenths = question.want === "between" ? won(nth) - at : at;
  if (question.want !== "time" && question.in === "h")
    return solved({ text: partOfHour(elevenths, 11 * 60) }, reads);
  const minutes = over(elevenths, 11);
  if (Number.isNaN(minutes))
    return unsolved(
      `it is ${Math.floor(elevenths / 11)} whole minutes and ${elevenths % 11}/11 of one`,
      reads,
    );
  if (question.want === "time") return timeProof(start + minutes, reads);
  return solved({ number: minutes }, reads);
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
    case "hands-at":
      return solveAngle(question, times[0]!, givens, reads);
    case "hands":
      return solved({ number: meetings(question.make, times[0]!, givens.hours as number) }, reads);
    default: {
      const [there, back] = seeming(times);
      const twice = question.want === "way" ? there + back : there - back;
      return solved({ text: spoken(twice / 2) }, reads);
    }
  }
}
