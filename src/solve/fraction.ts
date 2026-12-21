import { type FractionScene, partsOf } from "../kinds/fraction.ts";
import { type Obj, oneOf, type Problems } from "../read.ts";
import { type ColorName, isColor } from "../style.ts";
import { noScene, type Proof, type Solver, solved } from "./proof.ts";
import { askOf, noGivens, refOf, sceneless } from "./question.ts";

/** A share a question asks of a figure: a half or a quarter. */
export type FractionShare = "1/2" | "1/4";

/**
 * The questions about figures cut into parts, some coloured. The coloured part of a figure is
 * what its parts of `color` take of it, or, with no colour named, every part that is not white.
 *
 * - `which-figure-share`: the one figure whose coloured part is exactly `share` of it, by its
 *   label, a text; every figure needs a label of its own.
 * - `parts-to-colour`: how many more parts of the figure `figure` — its index or label, left out
 *   when the scene has one — to colour so that the coloured parts make `share` of it, a number;
 *   its parts are all equal.
 */
export type FractionQuestion =
  | { ask: "which-figure-share"; share: FractionShare; color?: ColorName }
  | { ask: "parts-to-colour"; share: FractionShare; figure?: number | string; color?: ColorName };

const members = {
  "which-figure-share": ["share", "color"],
  "parts-to-colour": ["share", "figure", "color"],
} as const;

const shares = ["1/2", "1/4"] as const;
const quarters = { "1/2": 2, "1/4": 4 } as const;

const labelsOf = (s: FractionScene) => s.figures.map((f) => f.label);

/** coloured is the share of a figure its coloured parts take, n over d. */
function coloured(s: FractionScene, i: number, color: ColorName | undefined): [number, number] {
  return partsOf(s.figures[i]!)
    .filter((p) => (color === undefined ? p.color !== "white" : p.color === color))
    .reduce<[number, number]>(([n, d], p) => lowest(n * p.d + p.n * d, d * p.d), [0, 1]);
}

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
const lowest = (n: number, d: number): [number, number] => [n / gcd(n, d), d / gcd(n, d)];

/** isShare tells whether n over d is the share, a half or a quarter. */
const isShare = ([n, d]: [number, number], share: FractionShare) => n * quarters[share] === d;

function figureOf(q: Obj, s: FractionScene, problems: Problems): number | undefined {
  if (q.figure !== undefined)
    return refOf(q.figure, labelsOf(s), "figures", "question.figure", problems);
  if (s.figures.length > 1)
    problems.push("question.figure: the scene has several figures; name one");
  return s.figures.length === 1 ? 0 : undefined;
}

function check(question: unknown, givens: unknown, scene: FractionScene | undefined): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  noGivens(givens, problems);
  if (!read) return problems;
  const { q, ask } = read;
  const share = oneOf(q.share, shares, "question.share", problems);
  if (q.color !== undefined && !isColor(q.color))
    problems.push("question.color: must be a colour of the scene");
  if (!scene) {
    sceneless(ask, "a scene of fraction, its figures and their parts", problems);
    return problems;
  }
  const color = q.color as ColorName | undefined;
  if (
    color !== undefined &&
    isColor(color) &&
    !scene.figures.some((_, i) => partsOf(scene.figures[i]!).some((p) => p.color === color))
  )
    problems.push(`question.color: no part of the figures is ${color}`);
  if (problems.length > 0) return problems;
  if (ask === "which-figure-share") {
    const labels = labelsOf(scene);
    if (labels.length < 2) problems.push(`question.ask: ${ask} needs two figures or more`);
    const bare = labels.indexOf(undefined);
    if (bare >= 0)
      problems.push(
        `question.ask: ${ask} names a figure by its label, and figures[${bare}] has none`,
      );
    else if (new Set(labels).size < labels.length)
      problems.push(`question.ask: ${ask} names a figure by its label, and two figures share one`);
    if (problems.length > 0) return problems;
    const hits = scene.figures.filter((_, i) => isShare(coloured(scene, i, color), share)).length;
    if (hits !== 1)
      problems.push(
        `question.share: ${hits === 0 ? "no figure" : `${hits} figures`} ${hits === 1 ? "is" : "are"} coloured ${share}; exactly one must be`,
      );
    return problems;
  }
  const at = figureOf(q, scene, problems);
  if (at === undefined || problems.length > 0) return problems;
  const parts = partsOf(scene.figures[at]!);
  if (parts.some((p) => p.n !== parts[0]!.n || p.d !== parts[0]!.d))
    problems.push(`figures[${at}]: parts-to-colour counts parts, and its parts are not all equal`);
  else if (parts.length % quarters[share] !== 0)
    problems.push(`figures[${at}]: ${parts.length} parts make no ${share} in whole parts`);
  else {
    const have = parts.filter((p) =>
      color === undefined ? p.color !== "white" : p.color === color,
    ).length;
    if (have > parts.length / quarters[share])
      problems.push(`figures[${at}]: ${have} parts are coloured already, more than ${share}`);
  }
  return problems;
}

/** The facts of fraction are its figures, each with its parts and their colours. */
function facts(s: FractionScene): string[] {
  return s.figures.map((_, i) => `figures[${i}]`);
}

function solve(scene: FractionScene | undefined, question: FractionQuestion): Proof {
  if (!scene) return noScene;
  const s = scene;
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
  return solved({ number: parts.length / quarters[question.share] - have }, [`figures[${at}]`]);
}

/** fractionSolver answers the questions of FractionQuestion about figures cut into parts. */
export const fractionSolver: Solver<FractionScene, FractionQuestion, unknown> = {
  name: "fraction",
  kinds: ["fraction"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
