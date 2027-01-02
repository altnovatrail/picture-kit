import type { AxesScene, Place } from "../kinds/axes-parts.ts";
import { isObj, only, type Problems } from "../read.ts";
import { gap } from "./axes-gap.ts";
import { twoWalks, under, walk } from "./axes-graphs.ts";
import { type Asked, checkPlaces, type Found } from "./axes-parts.ts";
import { halfway, stepsApart, turnsAbout } from "./axes-points.ts";
import { type Offered, type Proof, type Solver, solved, unsolved } from "./proof.ts";
import { askOf, sceneless } from "./question.ts";

/**
 * A point a question names: the label of one of the scene's points, or [across, up], whole numbers
 * or halves from -10000 to 10000.
 */
export type PointRef = string | Place;

/** A point of a pair of halfway, whose numbers may be the unknowns "x" and "y". */
export type PairPoint = string | [number | "x" | "y", number | "x" | "y"];

/**
 * The questions about points on squared paper and about graphs over time, worked exactly in
 * fractions. Every answer that is a number is a whole number or a half, and so are both numbers of a
 * point, which is a text, "(−2, 3)", with a comma and a true minus, as `pointIn` writes it in
 * English; any other is refused, and so is an option that writes a point otherwise. The facts of a
 * scene are its points, lines and figures, each whole.
 *
 * Three questions are of points. They read a scene of `axes` with no titles, or the givens alone: a
 * point is named by its letter or by its two numbers, and is read either way.
 *
 * - `halfway`: one half turn carries the first point of each of the givens' `pairs`, 1 to 4, onto
 *   the second, or the second onto the first, so one centre is halfway between both of every pair.
 *   Up to two numbers in all of the pairs may be "x" and "y". `want` "centre" is the centre, a
 *   text; "image", with `of` a point, where the half turn carries it, a text; "x", "y" or "x + y"
 *   the unknown or both added, a number. A(−6, 1) and B(2, 5) have the centre "(−2, 3)"; [[3, "y"],
 *   [−7, 4]] and [["x", −2], [1, 8]] make x + y −3. A figure of the scene is read where the
 *   question names one of its corners, or the half turn lays it on itself or on the other figure.
 *   A lettered point the question does not name is read as one more point of the figure, and so is
 *   a line from one point read to another; one that stands where the answer is stays unread, and so
 *   do two lines that cross there.
 *   Refused: pairs with two centres, a pair of one point twice, one pair given twice, an `of` that
 *   stands in a pair, an unknown or a centre the pairs leave open, two figures the half turn does
 *   not lay on one another.
 * - `turns-about`: the givens' `start` makes `times` half turns, 1 to 10000, about the `centres`, 1
 *   to 4, one after another and then again from the first. The answer is where it comes, a text:
 *   (3, 1) over (0, 0), (2, 3) and (5, 1), 2027 times, "(7, 1)". `want` "home" is the fewest half
 *   turns, 1 or more, that bring it back to the start, a number, here 6, with no `times`; it has no
 *   answer where the point never comes back, and is refused where the start is the first centre.
 * - `steps-apart`: steps, each at a quarter turn to the last. The first goes right from `start`,
 *   [0, 0] when left out, and is `first` long, each next one `add` longer, both 0 to 100 and not
 *   both 0. `turns` is how it turns: "free", either way after each step, when left out; "left" or
 *   "right" always; "zigzag", left and right by turns. `want` "end", of `steps` from 1 to 40, is the
 *   last point, a text, refused of free turns; "places", of free ones, at how many points one may
 *   stand after them; "across", of free ones, how far right one may stand at the height `up`, a
 *   whole number, the number across of that point, with no answer where that height is not reached;
 *   "can" whether one can stand at the point `at` after `steps`, a truth; "least" the fewest steps, 1
 *   to 40, after which one can stand at `at`, with no answer where none do. From 1 by 1, 10 steps in
 *   zigzag end at "(25, 30)"; from 2 by 1, one is at [0, 0] again after 8 at the least. A scene may
 *   draw a way, its one line: the first steps, from the start, which must go as the givens say; of
 *   free turns it shows how one may begin and fixes nothing.
 *
 * Four questions read a graph, a scene of `axes` with titles.
 *
 * - `walk`: the one line is a walk, the line up metres or kilometres from home. `want` "fastest" or
 *   "slowest" is the way gone in a unit of time in the steepest piece or the least steep that is not
 *   level, rising or falling; "way" all its rises and falls added; "rest" how long it is level in
 *   all, refused where it never is; "without-rest" how much earlier the end would come if the whole
 *   way, the way back too, were gone as fast as the first piece, refused where that is no earlier or
 *   the first piece is level. All numbers.
 * - `two-walks`: two lines from home, or a second person beside the one line, a time or a speed, a
 *   number. `want` "meet" is when the two lines are first as high as each other after they were not;
 *   no answer where they never are. "farthest" is when they are farthest apart, refused where two
 *   times tie. Both are refused where only one line is drawn for a while and the other standing still
 *   at its end there would change the answer. "least-speed" and "most-speed", with the givens'
 *   `start`, a time: someone leaves home then, goes at one speed and comes to the line on its first
 *   level piece above 0, at its end or its beginning. Level at 1200 from 20 to 30, start 10: 60 and
 *   120. Refused where start is not before that time, or the two would meet before it.
 * - `under`: lines of speed, whose area is a way; `of` is a line by its index or label, left out
 *   where the scene has one. Numbers all. `want` "way" is the way from `from` to `until`, times on
 *   the line, its ends when left out, and "height" the height drawn as "?", from the givens' `way`,
 *   refused where the scene draws it at another: both only of seconds with metres each second, or
 *   minutes with metres each minute. "when" is the time at which the givens' `part` of the whole way,
 *   "1/2", is done, refused where it stands still just then. "level" is when the ways of two lines,
 *   `of` a list of the two, left out where there are no others, are first equal after they were not,
 *   which is not where the lines cross; both begin at one time; no answer where the graph ends
 *   before. "lost" is the time lost by a line that falls below its first height and comes back to it:
 *   the area missing under that height, divided by it.
 * - `gap`: the one line is how far apart two people are on one road. The givens' `moves` tell for
 *   each of the two, in every piece of the line, 1 where they go one way, −1 the other way and 0 where
 *   they stand, each at one steady speed, or 2 and −2 at a second speed, as by bicycle. `start`, 0
 *   when left out, is how far ahead, the way of 1, the second is at first, the height the line begins
 *   at; after every 0 of the line either may be ahead. `told`, [70, null], tells the speed of one. The
 *   speeds, above 0, are solved from all the pieces. `want` "speed" is that of the person `of`, 0 or
 *   1, or with `second` true their second speed; "faster-by" how much more one goes than the other, at
 *   the speeds of 1; "road" the longest way one of them goes one way, rests on it no end. Numbers all.
 *   Line (0, 0), (10, 600), (15, 0), (20, 600), (30, 0), moves [1, 1, 1, 1] and [0, 1, 1, 0]: the
 *   second goes 180. Refused where no speeds fit every piece, or where those that fit give two
 *   answers.
 *
 * Every question but height is refused of a scene with an `ask`.
 */
export type AxesQuestion =
  | { ask: "halfway"; want: "centre" | "x" | "y" | "x + y" }
  | { ask: "halfway"; want: "image"; of: PointRef }
  | { ask: "turns-about"; want?: "home" }
  | { ask: "steps-apart"; want: "end" | "places" | "least" | "across" | "can" }
  | { ask: "walk"; want: "fastest" | "slowest" | "way" | "rest" | "without-rest" }
  | { ask: "two-walks"; want: "meet" | "farthest" | "least-speed" | "most-speed" }
  | { ask: "under"; want: "way"; of?: number | string; from?: number; until?: number }
  | { ask: "under"; want: "height" | "when" | "lost"; of?: number | string }
  | { ask: "under"; want: "level"; of?: [number | string, number | string] }
  | { ask: "gap"; want: "speed"; of: 0 | 1; second?: true }
  | { ask: "gap"; want: "road" | "faster-by" };

/** What the statement tells, each question its own; AxesQuestion says which. */
export type AxesGivens = {
  /** halfway */
  pairs?: [PairPoint, PairPoint][];
  /** turns-about */
  centres?: PointRef[];
  times?: number;
  /** turns-about and steps-apart a point; two-walks a time; gap how far ahead the second is. */
  start?: PointRef | number;
  /** steps-apart */
  first?: number;
  add?: number;
  steps?: number;
  turns?: "free" | "left" | "right" | "zigzag";
  at?: PointRef;
  up?: number;
  /** under */
  way?: number;
  part?: string;
  /** gap */
  moves?: [number[], number[]];
  told?: [number | null, number | null];
};

const members = {
  halfway: ["want", "of"],
  "turns-about": ["want"],
  walk: ["want"],
  "two-walks": ["want"],
  under: ["want", "of", "from", "until"],
  gap: ["want", "of", "second"],
  "steps-apart": ["want"],
} as const;
type Ask = keyof typeof members;

const givensOf: Record<Ask, readonly string[]> = {
  halfway: ["pairs"],
  "turns-about": ["start", "centres", "times"],
  walk: [],
  "two-walks": ["start"],
  under: ["way", "part"],
  gap: ["moves", "start", "told"],
  "steps-apart": ["first", "add", "steps", "turns", "start", "at", "up"],
};

const workers: Record<Ask, (asked: Asked) => Found | undefined> = {
  halfway,
  "turns-about": turnsAbout,
  walk,
  "two-walks": twoWalks,
  under,
  gap,
  "steps-apart": stepsApart,
};

/** The questions of points, which need no scene: a point is told as well as drawn. */
const ofPoints: readonly unknown[] = ["halfway", "turns-about", "steps-apart"];

function work(
  question: unknown,
  givens: unknown,
  scene: AxesScene | undefined,
  problems: Problems,
): Found | undefined {
  const read = askOf(question, members, problems);
  if (!read) return undefined;
  const { q, ask } = read;
  if (givens !== undefined && !isObj(givens)) problems.push("givens: must be an object");
  else if (givens !== undefined)
    only(givens, givensOf[ask], "givens", problems, `the givens of ${ask}`);
  if (!scene && !ofPoints.includes(ask)) sceneless(ask, "a graph of axes", problems);
  if (problems.length > 0) return undefined;
  return workers[ask]({ ask, q, givens: isObj(givens) ? givens : {}, scene, problems });
}

function check(
  question: unknown,
  givens: unknown,
  scene: AxesScene | undefined,
  offered?: Offered,
): string[] {
  const problems: Problems = [];
  work(question, givens, scene, problems);
  if (isObj(question) && ofPoints.includes(question.ask)) checkPlaces(offered, problems);
  return problems;
}

const facts = (scene: AxesScene): string[] =>
  (["points", "lines", "shapes"] as const).flatMap((m) =>
    (scene[m] ?? []).map((_, i) => `${m}[${i}]`),
  );

function solve(
  scene: AxesScene | undefined,
  question: AxesQuestion,
  givens: AxesGivens | undefined,
): Proof {
  const problems: Problems = [];
  const found = work(question, givens, scene, problems);
  if (!found) return unsolved(problems.join("; "), []);
  return "none" in found ? unsolved(found.none, found.reads) : solved(found.answer, found.reads);
}

/** axesSolver reads points on squared paper and graphs over time: the questions of AxesQuestion. */
export const axesSolver: Solver<AxesScene, AxesQuestion, AxesGivens | undefined> = {
  name: "axes",
  kinds: ["axes"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
