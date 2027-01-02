import { type FractionScene, partsOf, shownSize } from "../kinds/fraction.ts";
import { int, isObj, largestNumber, list, type Obj, oneOf, only, type Problems } from "../read.ts";
import { type ColorName, isColor } from "../style.ts";
import { listOf } from "../words.ts";
import { checkWhichPart, solveWhichPart, type WhichPartQuestion } from "./fraction-part.ts";
import { noScene, type Offered, type Proof, type Solver, solved, unsolved } from "./proof.ts";
import { askOf, noGivens, refOf, sceneless } from "./question.ts";
import { checkWritten } from "./written.ts";

/**
 * A share a question asks of a figure, or a step takes: a half, a third or a quarter; or parts of
 * so many equal parts of it, three eighths as {"parts": 3, "of": 8}: of 2 to 100, and parts from 1 to
 * one fewer. {"parts": 1, "of": 4} is "1/4". Refused: parts and of that a number from 2 shares
 * both, as 2 of 4.
 */
export type FractionShare = "1/2" | "1/3" | "1/4" | { parts: number; of: number };

/**
 * A step takes a share of the whole, or of the rest: what is left before that step, for the first
 * step the whole. of left out is the rest. The of of a share that is an object stands inside share.
 */
export type FractionTake = { share: FractionShare; of?: "whole" | "rest" };

/** The givens of the questions of fraction; the first two questions and which-part take none. */
export type FractionGivens = {
  /** left-after, whole-from-part and part-left: the shares taken one after another, 1 to 3 steps. */
  takes?: FractionTake[];
  /** left-after: how many the whole holds, 2 to 10 000, when the figure is drawn uncut. */
  whole?: number;
  /** whole-from-part: how many stay after all the steps, 1 to 10 000. */
  left?: number;
  /** whole-from-part: how many one step takes, its count from 1 to 10 000; the first step is 1. */
  taken?: { step: number; count: number };
  /** largest-share: how many the whole of each figure holds, 2 to 10 000, in the figures' order. */
  wholes?: number[];
};

/**
 * The questions about figures cut into parts, some coloured. The coloured part of a figure is
 * what its parts of `color` take of it, or, with no colour named, every part that is not white.
 *
 * - `which-figure-share`: the one figure whose coloured part is exactly `share` of it, by its
 *   label, a text; every figure needs a label of its own.
 * - `parts-to-colour`: how many more parts of the figure `figure` — its index or label, left out
 *   when the scene has one — to colour so that the coloured parts make `share` of it, a number;
 *   its parts are all equal.
 * - `largest-share`: the figure whose coloured part is the most, by its label, a text, of two to
 *   six figures. With no givens the shares are compared, and every figure must be of one shape
 *   drawn at one size; with givens.wholes the amounts are, a figure's share times its whole, each
 *   a whole number. Every figure needs a label of its own and something coloured. When two or
 *   more are level for the most it cannot be told, and their labels are the candidates.
 *
 * Three questions tell of a whole from which givens.takes takes shares, one after another. The scene
 * is one figure, the whole, and something must stay after every step. In the first two every step
 * takes a whole number, at least 1.
 *
 * - `left-after`: how many are left after all the steps, or with `taken`, the number of a step
 *   from 1, how many that step takes; a number. The whole is the count of the figure's parts, all
 *   equal and of one colour, or givens.whole when the figure is uncut: one of the two, never both.
 * - `whole-from-part`: how many there were at first, a number, from exactly one of givens.left
 *   and givens.taken. The figure is uncut. A story that fits no whole number up to 10 000 is refused.
 * - `part-left`: what part of the whole is left after all the steps, or with `taken`, the number of
 *   a step from 1, what part of the whole that step takes; a text in lowest terms, "3/5". No number
 *   is told: givens hold takes alone, 1 to 3 steps, and the figure is uncut, of one colour. Refused:
 *   a step that takes all that is left or more, a taken beyond the last step, and two options that
 *   name one part, as "2/4" beside "1/2".
 *
 * `which-part` compares the fractions that the task's own options write, and reads no scene: it is
 * in WhichPartQuestion.
 */
export type FractionQuestion =
  | { ask: "which-figure-share"; share: FractionShare; color?: ColorName }
  | { ask: "parts-to-colour"; share: FractionShare; figure?: number | string; color?: ColorName }
  | { ask: "left-after"; taken?: number }
  | { ask: "whole-from-part" }
  | { ask: "part-left"; taken?: number }
  | { ask: "largest-share"; color?: ColorName }
  | WhichPartQuestion;

const members = {
  "which-figure-share": ["share", "color"],
  "parts-to-colour": ["share", "figure", "color"],
  "left-after": ["taken"],
  "whole-from-part": [],
  "part-left": ["taken"],
  "largest-share": ["color"],
  "which-part": ["want"],
} as const;
type Ask = keyof typeof members;

const shares = ["1/2", "1/3", "1/4"] as const;
/** The most equal parts the whole of a share has. */
const partMost = 100;
/** A whole of a hundred parts, whose parts are percents. */
const percents = 100;
/** A share in numbers: p of d equal parts. */
type Told = { p: number; d: number };
const told = (share: FractionShare): Told =>
  typeof share === "string"
    ? { p: 1, d: Number(share[2]) }
    : { p: share.parts / gcd(share.parts, share.of), d: share.of / gcd(share.parts, share.of) };
const sayShare = (share: FractionShare) =>
  typeof share === "string" ? share : `${share.parts}/${share.of}`;
/** The most steps of a story, and the most its whole holds. */
const stepMost = 3;
const wholeMost = largestNumber;

const labelsOf = (s: FractionScene) => s.figures.map((f) => f.label);

/** coloured is the share of a figure its coloured parts take, n over d. */
function coloured(s: FractionScene, i: number, color: ColorName | undefined): [number, number] {
  return partsOf(s.figures[i]!)
    .filter((p) => (color === undefined ? p.color !== "white" : p.color === color))
    .reduce<[number, number]>(([n, d], p) => lowest(n * p.d + p.n * d, d * p.d), [0, 1]);
}

const gcd = (a: number, b: number): number => (b === 0 ? Math.abs(a) : gcd(b, a % b));
const lowest = (n: number, d: number): [number, number] => [n / gcd(n, d), d / gcd(n, d)];

/** isShare tells whether n over d is the share. */
const isShare = ([n, d]: [number, number], share: FractionShare) =>
  n * told(share).d === told(share).p * d;

/** checkShare reads a share: a text of shares, or so many parts of so many, in lowest terms unless they are percents, parts of 100. */
function checkShare(value: unknown, path: string, problems: Problems): void {
  if (!isObj(value)) {
    if (!(shares as readonly unknown[]).includes(value))
      problems.push(
        `${path}: must be one of ${shares.join(", ")}, or parts as {"parts": 3, "of": 8}`,
      );
    return;
  }
  only(value, ["parts", "of"], path, problems, "a share");
  const before = problems.length;
  const of = int(value.of, `${path}.of`, problems, 2, partMost);
  if (problems.length > before) return;
  const parts = int(value.parts, `${path}.parts`, problems, 1, of - 1);
  const by = gcd(parts, of);
  if (problems.length === before && by > 1 && of !== percents)
    problems.push(`${path}: ${parts} parts of ${of} are ${parts / by} of ${of / by}; write that`);
}

/** partsIn is how many of a figure's equal parts make the share. */
const partsIn = (count: number, share: FractionShare) => (count / told(share).d) * told(share).p;

function figureOf(q: Obj, s: FractionScene, problems: Problems): number | undefined {
  if (q.figure !== undefined)
    return refOf(q.figure, labelsOf(s), "figures", "question.figure", problems);
  if (s.figures.length > 1)
    problems.push("question.figure: the scene has several figures; name one");
  return s.figures.length === 1 ? 0 : undefined;
}

const noFigures = (ask: Ask, problems: Problems) =>
  sceneless(ask, "a scene of fraction, its figures and their parts", problems);

function checkColor(q: Obj, scene: FractionScene | undefined, problems: Problems): void {
  if (q.color === undefined) return;
  if (!isColor(q.color)) problems.push("question.color: must be a colour of the scene");
  else if (scene && !scene.figures.some((f) => partsOf(f).some((p) => p.color === q.color)))
    problems.push(`question.color: no part of the figures is ${q.color}`);
}

/** checkLabels refuses figures an answer cannot name: fewer than two, or without labels of their own. */
function checkLabels(ask: Ask, scene: FractionScene, problems: Problems): void {
  const labels = labelsOf(scene);
  if (labels.length < 2) problems.push(`question.ask: ${ask} needs two figures or more`);
  const bare = labels.indexOf(undefined);
  if (bare >= 0)
    problems.push(
      `question.ask: ${ask} names a figure by its label, and figures[${bare}] has none`,
    );
  else if (new Set(labels).size < labels.length)
    problems.push(`question.ask: ${ask} names a figure by its label, and two figures share one`);
}

/** amountOf is a figure's coloured share of its whole, n over d. */
function amountOf(s: FractionScene, i: number, color?: ColorName, whole = 1): [number, number] {
  const [n, d] = coloured(s, i, color);
  return lowest(n * whole, d);
}

/** checkLargest reads largest-share: the figures' labels and shares, and their wholes if given. */
function checkLargest(
  q: Obj,
  givens: unknown,
  scene: FractionScene | undefined,
  problems: Problems,
): string[] {
  const g: Obj = isObj(givens) ? givens : {};
  if (givens !== undefined && !isObj(givens)) problems.push("givens: must be an object");
  only(g, ["wholes"], "givens", problems, "the givens of largest-share");
  checkColor(q, scene, problems);
  if (g.wholes !== undefined) {
    const count = scene?.figures.length;
    const wholes = list(g.wholes, "givens.wholes", problems, 0);
    if (Array.isArray(g.wholes) && count !== undefined && wholes.length !== count)
      problems.push(`givens.wholes: must hold one whole for each figure, ${count}`);
    wholes.forEach((w, i) => {
      int(w, `givens.wholes[${i}]`, problems, 2, wholeMost);
    });
  }
  if (!scene) {
    noFigures("largest-share", problems);
    return problems;
  }
  checkLabels("largest-share", scene, problems);
  if (problems.length > 0) return problems;
  const color = q.color as ColorName | undefined;
  const wholes = g.wholes as number[] | undefined;
  const first = scene.figures[0]!;
  const size = shownSize(scene, first, false);
  scene.figures.forEach((f, i) => {
    const at = `figures[${i}]`;
    if (coloured(scene, i, color)[0] === 0)
      problems.push(`${at}: nothing of it is ${color ?? "coloured"}; largest-share compares parts`);
    if (wholes) {
      const [n, d] = amountOf(scene, i, color, wholes[i]);
      if (d !== 1)
        problems.push(
          `givens.wholes[${i}]: the coloured part of ${wholes[i]} is ${n}/${d}, no whole number`,
        );
      return;
    }
    const own = shownSize(scene, f, false);
    if (f.shape !== first.shape)
      problems.push(
        `${at}: is a ${f.shape}, and figures[0] a ${first.shape}; give wholes to compare them`,
      );
    else if (Math.abs(own.w - size.w) > 1e-6 || Math.abs(own.h - size.h) > 1e-6)
      problems.push(`${at}: is drawn at another size than figures[0]; give wholes to compare them`);
  });
  return problems;
}

/** Story is a whole and what each step takes of it, with what stays at the end. */
type Story = { taken: number[]; left: number };

/** tell runs the steps on a whole: what each takes, or the first that breaks a rule, with why. */
function tell(
  whole: number,
  takes: readonly FractionTake[],
): Story | { step: number; why: string } {
  let left = whole;
  const taken: number[] = [];
  for (const [step, t] of takes.entries()) {
    const of = t.of === "whole" ? whole : left;
    const { p, d } = told(t.share);
    if (of % d !== 0) return { step, why: `${sayShare(t.share)} of ${of} is no whole number` };
    const takesNow = (of / d) * p;
    if (takesNow >= left)
      return {
        step,
        why: `takes ${takesNow}, and ${left} are left before it: something must stay`,
      };
    taken.push(takesNow);
    left -= takesNow;
  }
  return { taken, left };
}

/** partsTold is the share of the whole that each step takes, and that stays, each n over d. */
function partsTold(takes: readonly FractionTake[]): {
  taken: [number, number][];
  left: [number, number];
} {
  let left: [number, number] = [1, 1];
  const taken = takes.map((t): [number, number] => {
    const [n, d] = t.of === "whole" ? [1, 1] : left;
    const share = told(t.share);
    const now = lowest(n * share.p, d * share.d);
    left = lowest(left[0] * now[1] - now[0] * left[1], left[1] * now[1]);
    return now;
  });
  return { taken, left };
}

/** wholeOf is the one whole of which a told part — the rest, or what one step takes — is given. */
function wholeOf(g: FractionGivens): [number, number] {
  const all = partsTold(g.takes!);
  const [n, d] = g.taken ? all.taken[g.taken.step - 1]! : all.left;
  return lowest((g.taken?.count ?? g.left!) * d, n);
}

function checkTakes(value: unknown, problems: Problems): void {
  list(value, "givens.takes", problems, 1, stepMost).forEach((t, i) => {
    const path = `givens.takes[${i}]`;
    if (!isObj(t)) {
      problems.push(
        `${path}: must be a step, as {"share": "1/3"} or {"share": "1/4", "of": "whole"}`,
      );
      return;
    }
    only(t, ["share", "of"], path, problems, "a step");
    checkShare(t.share, `${path}.share`, problems);
    if (t.of !== undefined) oneOf(t.of, ["whole", "rest"], `${path}.of`, problems);
  });
}

/** checkSpent refuses steps of which one takes all that is left before it, or more. */
function checkSpent(takes: readonly FractionTake[], problems: Problems): void {
  const spent = takes.findIndex((_, i) => partsTold(takes.slice(0, i + 1)).left[0] <= 0);
  if (spent >= 0)
    problems.push(`givens.takes[${spent}]: takes all that is left or more; something must stay`);
}

/** checkFigure reads the one figure of a story, and gives the count of its parts. */
function checkFigure(ask: Ask, scene: FractionScene, problems: Problems): number | undefined {
  if (scene.figures.length > 1) {
    problems.push(`figures: ${ask} reads one figure, the whole`);
    return undefined;
  }
  const parts = partsOf(scene.figures[0]!);
  if (parts.some((p) => p.n !== parts[0]!.n || p.d !== parts[0]!.d))
    problems.push(`figures[0]: ${ask} counts parts, and its parts are not all equal`);
  if (parts.some((p) => p.color !== parts[0]!.color))
    problems.push(`figures[0]: ${ask} reads a figure all of one colour`);
  return parts.length;
}

/** checkUncut refuses a figure cut into parts, where their count would tell the whole. */
function checkUncut(count: number, problems: Problems): void {
  if (count > 1)
    problems.push(
      `figures[0]: is cut into ${count} parts, which would tell the whole; draw it uncut`,
    );
}

/** checkPart reads part-left: its steps, a figure uncut, and options that each name another part. */
function checkPart(
  q: Obj,
  givens: unknown,
  scene: FractionScene | undefined,
  offered: Offered | undefined,
  problems: Problems,
): string[] {
  if (!scene) noFigures("part-left", problems);
  if (!isObj(givens)) {
    problems.push('givens: must be an object with takes, as {"takes": [{"share": "1/4"}]}');
    return problems;
  }
  only(givens, ["takes"], "givens", problems, "the givens of part-left, which tells no number");
  checkTakes(givens.takes, problems);
  const steps = Array.isArray(givens.takes) ? Math.max(1, givens.takes.length) : stepMost;
  if (q.taken !== undefined) int(q.taken, "question.taken", problems, 1, steps);
  if (scene) {
    const count = checkFigure("part-left", scene, problems);
    if (count !== undefined) checkUncut(count, problems);
  }
  checkWritten("part", offered, problems);
  if (problems.length === 0) checkSpent(givens.takes as FractionTake[], problems);
  return problems;
}

/** checkStory reads left-after and whole-from-part: their steps, their whole and their figure. */
function checkStory(
  ask: "left-after" | "whole-from-part",
  q: Obj,
  givens: unknown,
  scene: FractionScene | undefined,
  problems: Problems,
): string[] {
  if (!scene) noFigures(ask, problems);
  if (!isObj(givens)) {
    problems.push('givens: must be an object with takes, as {"takes": [{"share": "1/3"}]}');
    return problems;
  }
  const own = ask === "left-after" ? ["takes", "whole"] : ["takes", "left", "taken"];
  only(givens, own, "givens", problems, `the givens of ${ask}`);
  checkTakes(givens.takes, problems);
  const steps = Array.isArray(givens.takes) ? Math.max(1, givens.takes.length) : stepMost;
  if (ask === "left-after") {
    if (q.taken !== undefined) int(q.taken, "question.taken", problems, 1, steps);
    if (givens.whole !== undefined) int(givens.whole, "givens.whole", problems, 2, wholeMost);
  } else {
    if ((givens.left === undefined) === (givens.taken === undefined))
      problems.push("givens: give exactly one of left and taken");
    if (givens.left !== undefined) int(givens.left, "givens.left", problems, 1, wholeMost);
    const taken = givens.taken;
    if (isObj(taken)) {
      only(taken, ["step", "count"], "givens.taken", problems, "what a step takes");
      int(taken.step, "givens.taken.step", problems, 1, steps);
      int(taken.count, "givens.taken.count", problems, 1, wholeMost);
    } else if (taken !== undefined)
      problems.push('givens.taken: must be a step and its count, as {"step": 1, "count": 6}');
  }
  if (!scene) return problems;
  const count = checkFigure(ask, scene, problems);
  if (count !== undefined) {
    const cut = count > 1;
    if (ask === "whole-from-part") checkUncut(count, problems);
    if (ask === "left-after" && cut && givens.whole !== undefined)
      problems.push(
        `givens.whole: the figure's ${count} parts are the whole; draw it uncut, or leave whole out`,
      );
    if (ask === "left-after" && !cut && givens.whole === undefined)
      problems.push("givens.whole: the figure is uncut, so tell how many the whole holds");
  }
  if (problems.length > 0) return problems;
  const g = givens as FractionGivens;
  if (ask === "whole-from-part") {
    checkSpent(g.takes!, problems);
    if (problems.length > 0) return problems;
    const [n, d] = wholeOf(g);
    if (d !== 1 || n > wholeMost) {
      const path = g.taken ? "givens.taken.count" : "givens.left";
      problems.push(
        d === 1
          ? `${path}: the whole would be ${n}, more than ${wholeMost}`
          : `${path}: the whole would be ${n}/${d}, no whole number`,
      );
      return problems;
    }
  }
  const whole = ask === "left-after" ? (g.whole ?? count!) : wholeOf(g)[0];
  const story = tell(whole, g.takes!);
  if ("why" in story)
    problems.push(`givens.takes[${story.step}]: of a whole of ${whole}, ${story.why}`);
  return problems;
}

function check(
  question: unknown,
  givens: unknown,
  scene: FractionScene | undefined,
  offered?: Offered,
): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  if (!read) {
    noGivens(givens, problems);
    return problems;
  }
  const { q, ask } = read;
  if (ask === "left-after" || ask === "whole-from-part")
    return checkStory(ask, q, givens, scene, problems);
  if (ask === "part-left") return checkPart(q, givens, scene, offered, problems);
  if (ask === "largest-share") return checkLargest(q, givens, scene, problems);
  noGivens(givens, problems);
  if (ask === "which-part") {
    checkWhichPart(q, scene !== undefined, offered, problems);
    return problems;
  }
  checkShare(q.share, "question.share", problems);
  checkColor(q, scene, problems);
  if (!scene) {
    noFigures(ask, problems);
    return problems;
  }
  const color = q.color as ColorName | undefined;
  if (problems.length > 0) return problems;
  const share = q.share as FractionShare;
  if (ask === "which-figure-share") {
    checkLabels(ask, scene, problems);
    if (problems.length > 0) return problems;
    const hits = scene.figures.filter((_, i) => isShare(coloured(scene, i, color), share)).length;
    if (hits !== 1)
      problems.push(
        `question.share: ${hits === 0 ? "no figure" : `${hits} figures`} ${hits === 1 ? "is" : "are"} coloured ${sayShare(share)}; exactly one must be`,
      );
    return problems;
  }
  const at = figureOf(q, scene, problems);
  if (at === undefined || problems.length > 0) return problems;
  const parts = partsOf(scene.figures[at]!);
  if (parts.some((p) => p.n !== parts[0]!.n || p.d !== parts[0]!.d))
    problems.push(`figures[${at}]: parts-to-colour counts parts, and its parts are not all equal`);
  else if (parts.length % told(share).d !== 0)
    problems.push(
      `figures[${at}]: ${parts.length} parts make no ${sayShare(share)} in whole parts`,
    );
  else {
    const have = parts.filter((p) =>
      color === undefined ? p.color !== "white" : p.color === color,
    ).length;
    if (have > partsIn(parts.length, share))
      problems.push(
        `figures[${at}]: ${have} parts are coloured already, more than ${sayShare(share)}`,
      );
  }
  return problems;
}

/** The facts of fraction are its figures, each with its parts and their colours. */
function facts(s: FractionScene): string[] {
  return s.figures.map((_, i) => `figures[${i}]`);
}

/** solveLargest compares the figures' coloured parts, as shares or as amounts of their wholes. */
function solveLargest(s: FractionScene, color?: ColorName, wholes?: readonly number[]): Proof {
  const reads = [...facts(s), ...s.figures.map((_, i) => `figures[${i}].label`)];
  const amounts = s.figures.map((_, i) => amountOf(s, i, color, wholes?.[i]));
  const most = amounts.reduce((a, b) => (b[0] * a[1] > a[0] * b[1] ? b : a), amounts[0]!);
  const top = s.figures.flatMap((f, i) =>
    amounts[i]![0] === most[0] && amounts[i]![1] === most[1] ? [f.label!] : [],
  );
  if (top.length === 1) return solved({ text: top[0]! }, reads);
  return unsolved(
    `the coloured parts of ${listOf(top)} are the same, and the most`,
    reads,
    top.map((text) => ({ text })),
  );
}

function solve(
  scene: FractionScene | undefined,
  question: FractionQuestion,
  givens: FractionGivens | undefined,
  offered?: Offered,
): Proof {
  if (question.ask === "which-part") return solveWhichPart(question, offered);
  if (!scene) return noScene;
  const s = scene;
  if (question.ask === "largest-share") return solveLargest(s, question.color, givens?.wholes);
  if (question.ask === "whole-from-part")
    return solved({ number: wholeOf(givens!)[0] }, ["figures[0]"]);
  if (question.ask === "part-left") {
    const all = partsTold(givens!.takes!);
    const [n, d] = question.taken === undefined ? all.left : all.taken[question.taken - 1]!;
    return solved({ text: `${n}/${d}` }, ["figures[0]"]);
  }
  if (question.ask === "left-after") {
    const whole = givens!.whole ?? partsOf(s.figures[0]!).length;
    const story = tell(whole, givens!.takes!) as Story;
    const number = question.taken === undefined ? story.left : story.taken[question.taken - 1]!;
    return solved({ number }, ["figures[0]"]);
  }
  if (question.ask === "which-figure-share") {
    const at = s.figures.findIndex((_, i) =>
      isShare(coloured(s, i, question.color), question.share),
    );
    return solved({ text: s.figures[at]!.label! }, [
      ...facts(s),
      ...s.figures.map((_, i) => `figures[${i}].label`),
    ]);
  }
  const at =
    question.figure === undefined
      ? 0
      : typeof question.figure === "number"
        ? question.figure
        : s.figures.findIndex((f) => f.label === question.figure);
  const parts = partsOf(s.figures[at]!);
  const have = parts.filter((p) =>
    question.color === undefined ? p.color !== "white" : p.color === question.color,
  ).length;
  return solved({ number: partsIn(parts.length, question.share) - have }, [`figures[${at}]`]);
}

/** fractionSolver answers the questions of FractionQuestion about figures cut into parts. */
export const fractionSolver: Solver<FractionScene, FractionQuestion, FractionGivens | undefined> = {
  name: "fraction",
  kinds: ["fraction"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
