import { changeOf, type NumberlineScene, writingOf } from "../kinds/numberline.ts";
import { compare, decimalOf, type Num, numText, readNum } from "../kinds/numberline-parts.ts";
import { frac, minus, over, plus, times } from "../kinds/round.ts";
import { int, isObj, list, type Problems } from "../read.ts";
import {
  checkEitherSide,
  type EitherSideGivens,
  type EitherSideQuestion,
  solveEitherSide,
} from "./numberline-sides.ts";
import { noScene, type Proof, type Solver, solved, type Value } from "./proof.ts";
import { askOf, noGivens, refOf, sceneless } from "./question.ts";

/**
 * The questions of a number line. The scale is what the numbers written
 * under the ticks give: the number at the first tick, `from`, and the gap
 * between two ticks, `step`. A point is named by its letter, or by its index
 * among the points; `of` left out names the point marked "?", or the jump
 * marked "?".
 *
 * - `value`: the number at a point.
 * - `point`: the letter of the point that stands at the number `at`, as
 *   "2 1/4", a text; "none" when no point does.
 * - `opposite`: the letter of the point that stands at the number opposite to
 *   the point `of`, a text; "none" when no point does.
 * - `distance`: how far apart the two points of `of` are.
 * - `middle`: the number halfway between the two points of `of`.
 * - `between`: how many whole numbers lie between the two points of `of`,
 *   neither of them counted, a whole number.
 * - `jump`: the change a jump makes, negative for a jump back.
 * - `after`: where a walker stands after `count` jumps, when the jumps drawn
 *   make a chain, each starting where the one before ends, and the walker
 *   goes on jumping them again and again in the same order.
 * - `reach`: after how many jumps of that chain, jumped again and again, the
 *   walker first stands on the point `to`, a whole number; "never" when it
 *   never does, a text.
 * - `either-side`: where points stand, or how far apart, that are told by their
 *   distances alone, in EitherSideQuestion; it alone takes givens, and the
 *   scene may be left out.
 *
 * A number is answered as a number when it is whole, or when the line is
 * written in decimals and it has four decimal places at most; else as a
 * text, a fraction in lowest terms or a mixed number as the line writes
 * them, "-1 1/2". Each is worked out exactly in fractions, and `after` and
 * `reach` sum the chain's repeats, so they search nothing.
 */
export type NumberlineQuestion =
  | { ask: "value" | "jump"; of?: Ref }
  | { ask: "opposite"; of: Ref }
  | { ask: "point"; at: string }
  | { ask: "distance" | "middle" | "between"; of: [Ref, Ref] }
  | { ask: "after"; count: number }
  | { ask: "reach"; to: Ref }
  | EitherSideQuestion;

/** A point's letter, or its index among the points; a jump's index among the jumps. */
type Ref = string | number;

const members = {
  value: ["of"],
  point: ["at"],
  opposite: ["of"],
  distance: ["of"],
  middle: ["of"],
  between: ["of"],
  jump: ["of"],
  after: ["count"],
  reach: ["to"],
  "either-side": ["want", "of", "tell"],
} as const;
type Ask = keyof typeof members;

/** The most jumps after counts. */
const mostCount = 1_000_000;

// --- the check --------------------------------------------------------------------------------

function labelsOf(s: NumberlineScene): (string | undefined)[] {
  return (s.points ?? []).map((p) => p.label);
}

/** onePoint reads `of` naming a point, or the point marked "?" when it is left out. */
function onePoint(q: Record<string, unknown>, s: NumberlineScene, problems: Problems): void {
  if (q.of !== undefined) {
    refOf(q.of, labelsOf(s), "points", "question.of", problems);
    return;
  }
  const asked = (s.points ?? []).filter((p) => p.ask).length;
  if (asked !== 1)
    problems.push(
      `question.of: name the point, for ${asked === 0 ? "no point is" : `${asked} points are`} marked "?"`,
    );
}

function twoPoints(q: Record<string, unknown>, s: NumberlineScene, problems: Problems): void {
  const before = problems.length;
  const refs = list(q.of, "question.of", problems, 2, 2);
  if (problems.length > before) return;
  const at = refs.map((r, i) => refOf(r, labelsOf(s), "points", `question.of[${i}]`, problems));
  if (at[0] !== undefined && at[0] === at[1])
    problems.push("question.of[1]: names the same point as question.of[0]");
}

function oneJump(q: Record<string, unknown>, s: NumberlineScene, problems: Problems): void {
  const jumps = s.jumps ?? [];
  if (q.of !== undefined) {
    refOf(
      q.of,
      jumps.map(() => undefined),
      "jumps",
      "question.of",
      problems,
    );
    return;
  }
  const asked = jumps.filter((j) => j.write === "ask").length;
  if (asked !== 1)
    problems.push(
      `question.of: name the jump, for ${asked === 0 ? "no jump is" : `${asked} jumps are`} marked "?"`,
    );
}

/** chained refuses jumps that do not make a chain, each starting where the one before ends. */
function chained(s: NumberlineScene, ask: Ask, problems: Problems): void {
  const jumps = s.jumps ?? [];
  if (jumps.length === 0) {
    problems.push(`question.ask: ${ask} reads a chain of jumps, and the line has none`);
    return;
  }
  const broken = jumps.findIndex(
    (j, k) => k > 0 && compare(readNum(j.from)!, readNum(jumps[k - 1]!.to)!) !== 0,
  );
  if (broken > 0)
    problems.push(
      `jumps[${broken}]: starts where jumps[${broken - 1}] does not end; ${ask} reads a chain of jumps`,
    );
}

/** labelled refuses a question answered with a point's letter when a point has none. */
function labelled(s: NumberlineScene, ask: Ask, problems: Problems): void {
  const bare = labelsOf(s).indexOf(undefined);
  if (bare >= 0)
    problems.push(
      `question.ask: ${ask} answers with a point's letter, and points[${bare}] has none`,
    );
}

function check(question: unknown, givens: unknown, scene: NumberlineScene | undefined): string[] {
  const problems: Problems = [];
  const sides = isObj(question) && question.ask === "either-side";
  if (!sides) noGivens(givens, problems);
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  if (ask === "either-side") {
    checkEitherSide(q, givens, scene, problems);
    return problems;
  }
  if (!scene) {
    sceneless(ask, "a number line", problems);
    return problems;
  }
  const s = scene;
  if (ask !== "jump" && ask !== "after" && (s.points ?? []).length === 0)
    problems.push(`question.ask: ${ask} reads the points, and the line has none`);
  if (problems.length > 0) return problems;
  switch (ask) {
    case "value":
      onePoint(q, s, problems);
      break;
    case "opposite":
      refOf(q.of, labelsOf(s), "points", "question.of", problems);
      labelled(s, ask, problems);
      break;
    case "point":
      if (typeof q.at !== "string" || readNum(q.at) === undefined)
        problems.push('question.at: must be an exact number, as "3", "-2", "0.25" or "1 1/2"');
      labelled(s, ask, problems);
      break;
    case "distance":
    case "middle":
    case "between":
      twoPoints(q, s, problems);
      break;
    case "jump":
      if ((s.jumps ?? []).length === 0)
        problems.push("question.ask: jump reads the jumps, and the line has none");
      else oneJump(q, s, problems);
      break;
    case "after":
      int(q.count, "question.count", problems, 1, mostCount);
      chained(s, ask, problems);
      break;
    default:
      refOf(q.to, labelsOf(s), "points", "question.to", problems);
      chained(s, ask, problems);
  }
  return problems;
}

// --- the answers --------------------------------------------------------------------------------

/** answerOf writes a number as an answer: a number when whole or a short decimal, else a text. */
function answerOf(s: NumberlineScene, v: Num): Value {
  const writing = writingOf(s);
  if (v.q === 1) return { number: v.p };
  if (writing === "decimal" && decimalOf(v) !== undefined) return { number: v.p / v.q };
  return { text: numText(v, writing === "decimal" ? "fraction" : writing) };
}

function pointAt(s: NumberlineScene, ref: Ref | undefined): number {
  const points = s.points ?? [];
  if (ref === undefined) return points.findIndex((p) => p.ask);
  return typeof ref === "number" ? ref : points.findIndex((p) => p.label === ref);
}

function numAt(s: NumberlineScene, i: number): Num {
  return readNum(s.points![i]!.at)!;
}

const scale = ["from", "step"];

/** labelAt answers with the letter of the point at a number, reading every point. */
function labelAt(s: NumberlineScene, v: Num, also: string[] = []): Proof {
  const points = s.points!;
  const at = points.findIndex((p) => compare(readNum(p.at)!, v) === 0);
  const reads = [...scale, ...points.map((_, i) => `points[${i}]`), ...also];
  return solved({ text: at < 0 ? "none" : points[at]!.label! }, reads);
}

/** The positions of a chain of jumps: where the walker stands after 0, 1, … jumps of one round. */
function chainOf(s: NumberlineScene): { stops: Num[]; round: Num; reads: string[] } {
  const jumps = s.jumps!;
  const start = readNum(jumps[0]!.from)!;
  const stops = [start];
  for (const j of jumps) stops.push(plus(stops.at(-1)!, changeOf(j)));
  const round = minus(stops.at(-1)!, start);
  // The walker is what stands at the start of the chain, if anything does.
  const walker = (s.points ?? []).findIndex((p) => compare(readNum(p.at)!, start) === 0);
  const reads = [
    ...scale,
    ...jumps.map((_, k) => `jumps[${k}]`),
    ...(walker >= 0 ? [`points[${walker}]`] : []),
  ];
  return { stops, round, reads };
}

/** reach is the fewest jumps of the chain, jumped again and again, after which the walker stands at v. */
function reach(stops: readonly Num[], round: Num, v: Num): number | undefined {
  const per = stops.length - 1;
  let best: number | undefined;
  for (let k = 1; k <= per; k++) {
    const gap = minus(v, stops[k]!);
    let rounds: number | undefined;
    if (round.p === 0) rounds = gap.p === 0 ? 0 : undefined;
    else {
      const r = over(gap, round);
      rounds = r.q === 1 && r.p >= 0 ? r.p : undefined;
    }
    if (rounds === undefined) continue;
    const count = rounds * per + k;
    if (best === undefined || count < best) best = count;
  }
  return best;
}

function solve(
  scene: NumberlineScene | undefined,
  question: NumberlineQuestion,
  givens?: EitherSideGivens,
): Proof {
  if (question.ask === "either-side") return solveEitherSide(scene, question, givens!);
  if (!scene) return noScene;
  const s = scene;
  switch (question.ask) {
    case "value": {
      const i = pointAt(s, question.of);
      return solved(answerOf(s, numAt(s, i)), [...scale, `points[${i}]`]);
    }
    case "point": {
      return labelAt(s, readNum(question.at)!);
    }
    case "opposite": {
      const i = pointAt(s, question.of);
      return labelAt(s, minus(frac(0), numAt(s, i)));
    }
    case "distance":
    case "middle":
    case "between": {
      const [i, j] = question.of.map((r) => pointAt(s, r)) as [number, number];
      const a = numAt(s, i);
      const b = numAt(s, j);
      const reads = [...scale, `points[${i}]`, `points[${j}]`];
      const lo = compare(a, b) < 0 ? a : b;
      const hi = lo === a ? b : a;
      if (question.ask === "distance") return solved(answerOf(s, minus(hi, lo)), reads);
      if (question.ask === "middle") return solved(answerOf(s, over(plus(a, b), frac(2))), reads);
      const first = Math.floor(lo.p / lo.q) + 1;
      const last = Math.ceil(hi.p / hi.q) - 1;
      return solved({ number: Math.max(0, last - first + 1) }, reads);
    }
    case "jump": {
      const jumps = s.jumps!;
      const k =
        question.of === undefined ? jumps.findIndex((j) => j.write === "ask") : Number(question.of);
      return solved(answerOf(s, changeOf(jumps[k]!)), [...scale, `jumps[${k}]`]);
    }
    case "after": {
      const { stops, round, reads } = chainOf(s);
      const per = stops.length - 1;
      const rounds = Math.floor(question.count / per);
      const rest = question.count % per;
      const at = plus(stops[rest]!, times(round, frac(rounds)));
      return solved(answerOf(s, at), reads);
    }
    default: {
      const { stops, round, reads } = chainOf(s);
      const i = pointAt(s, question.to);
      const all = [...reads.filter((r) => r !== `points[${i}]`), `points[${i}]`];
      const count = reach(stops, round, numAt(s, i));
      return solved(count === undefined ? { text: "never" } : { number: count }, all);
    }
  }
}

/** The facts of a number line: its scale, every point and every jump. */
function facts(s: NumberlineScene): string[] {
  return [
    ...scale,
    ...(s.points ?? []).map((_, i) => `points[${i}]`),
    ...(s.jumps ?? []).map((_, k) => `jumps[${k}]`),
  ];
}

/** numberlineSolver answers the questions of NumberlineQuestion about a number line. */
export const numberlineSolver: Solver<
  NumberlineScene,
  NumberlineQuestion,
  EitherSideGivens | undefined
> = {
  name: "numberline",
  kinds: ["numberline"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
