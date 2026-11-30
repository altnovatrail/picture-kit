import { decimal, type Rat, rat, sayRat, toNumber } from "../kinds/exact.ts";
import {
  type Amount,
  addAmount,
  amountNumber,
  type Figure,
  figureOf,
  isZeroAmount,
  noAmount,
  numberWith,
  type Piece,
  pieceLength,
  plain,
  pointName,
  ratioOf,
  type ShadeScene,
  sayAmount,
  subAmount,
} from "../kinds/shade-parts.ts";
import { isObj, type Obj, oneOf, only, type Problems } from "../read.ts";
import { colorNames, colors, isColor } from "../style.ts";
import { noScene, type Proof, type Solver, solved, unsolved, type Value } from "./proof.ts";
import { askOf, refOf, sceneless } from "./question.ts";

/** A region of a figure, by its index in regions or by the capital letter that labels it. */
export type RegionRef = number | string;

/**
 * The questions about shaded figures. Each answers from the figure's exact
 * areas and lengths, π and roots kept: a number when the answer has neither,
 * or when givens.pi takes π as 3, 3.14 or "22/7"; else a text written as the
 * kind writes it, "16 - 4π", "9√3/4". The shaded regions are those of any
 * colour but white.
 *
 * - `area`: the area of the region of — its index or its letter —, or of
 *   the region marked "?", or of the only region.
 * - `shaded`: the area of the regions of color, or of every shaded region.
 * - `fraction`: what part of the frame the region of, the regions of color,
 *   or every shaded region cover, a text: "3/8", "π/4", "1 - π/4".
 * - `perimeter`: how long the boundary of a region is, chosen as for area,
 *   its holes' boundaries included.
 * - `length`: the length marked "?".
 * - `compare`: which of the two colours of covers more, its word, or "the
 *   same".
 *
 * area, shaded, perimeter and length need the picture to show a number — a
 * length or an area — that fixes its size.
 */
export type ShadeQuestion =
  | { ask: "area" | "perimeter"; of?: RegionRef }
  | { ask: "shaded"; color?: string }
  | { ask: "fraction"; of?: RegionRef; color?: string }
  | { ask: "length" }
  | { ask: "compare"; of: [string, string] };

/** What the statement adds: the value π is taken as, for an answer that is a number. */
export type ShadeGivens = { pi?: number | string };

const members = {
  area: ["of"],
  perimeter: ["of"],
  shaded: ["color"],
  fraction: ["of", "color"],
  length: [],
  compare: ["of"],
} as const;
type Ask = keyof typeof members;

const pis: Record<string, Rat> = { "3": rat(3), "3.14": rat(314, 100), "22/7": rat(22, 7) };
const sized: readonly Ask[] = ["area", "shaded", "perimeter", "length"];
const same = "the same";

const colorOf = (s: ShadeScene, k: number) => s.regions[k]!.color ?? "gray";
const shadedRegions = (s: ShadeScene) =>
  s.regions.flatMap((_, k) => (colorOf(s, k) === "white" ? [] : [k]));
const ofColor = (s: ShadeScene, color: string) =>
  s.regions.flatMap((_, k) => (colorOf(s, k) === color ? [k] : []));

/** regionAsked finds the region a question means: the one it names, the one marked "?", or the only one. */
function regionAsked(s: ShadeScene, ref: unknown, problems: Problems): number | undefined {
  if (ref !== undefined)
    return refOf(
      ref,
      s.regions.map((r) =>
        typeof r.label === "string" && pointName.test(r.label) ? r.label : undefined,
      ),
      "regions",
      "question.of",
      problems,
    );
  const asked = s.regions.findIndex((r) => r.label === "?");
  if (asked >= 0) return asked;
  if (s.regions.length === 1) return 0;
  problems.push(
    "question.of: the figure has several regions; name one, by its index or its letter",
  );
  return undefined;
}

/** perimeterOf is how long a region's boundaries are, or undefined when a piece is no exact length. */
function perimeterOf(fig: Figure, k: number): Amount | undefined {
  const region = fig.regions[k]!;
  let sum = noAmount;
  for (const piece of [region.outer, ...region.holes].flat() as Piece[]) {
    const l = pieceLength(fig.d, piece);
    if (!l) return undefined;
    sum = addAmount(sum, l);
  }
  return sum;
}

/** areaOfAll adds the areas of regions. */
const areaOfAll = (fig: Figure, ks: readonly number[]) =>
  ks.reduce((sum, k) => addAmount(sum, fig.regions[k]!.area), noAmount);

type Found = { amount: Amount; fraction?: boolean } | { value: Value };

/** found works out what a question asks, recording why it cannot be asked. */
function found(
  s: ShadeScene,
  fig: Figure,
  q: Obj,
  ask: Ask,
  problems: Problems,
): Found | undefined {
  if (ask === "area" || ask === "perimeter") {
    const k = regionAsked(s, q.of, problems);
    if (k === undefined) return undefined;
    if (ask === "area") return { amount: fig.regions[k]!.area };
    const p = perimeterOf(fig, k);
    if (!p)
      problems.push(
        `regions[${k}]: a side of it is no whole number, fraction or multiple of √${fig.d} long, nor an arc of such a radius`,
      );
    return p ? { amount: p } : undefined;
  }
  if (ask === "length") {
    const k = (s.lengths ?? []).findIndex((l) => l.label === "?");
    if (k < 0) {
      problems.push('lengths: no length is marked "?"; length answers one');
      return undefined;
    }
    return { amount: fig.lengths[k]!.length! };
  }
  if (ask === "compare") {
    if (!Array.isArray(q.of) || q.of.length !== 2 || q.of[0] === q.of[1]) {
      problems.push('question.of: must name two colours of the regions, as ["gray", "white"]');
      return undefined;
    }
    const [a, b] = (q.of as unknown[]).map((c, i) => {
      if (!isColor(c) || ofColor(s, c).length === 0)
        problems.push(
          `question.of[${i}]: no region is ${String(c)}; the colours are ${colorNames.join(", ")}`,
        );
      return c as string;
    }) as [string, string];
    if (problems.length > 0) return undefined;
    const diff = subAmount(areaOfAll(fig, ofColor(s, a)), areaOfAll(fig, ofColor(s, b)));
    if (isZeroAmount(diff)) return { value: { text: same } };
    const larger = amountNumber(fig.d, diff) > 0 ? a : b;
    return { value: { text: colors[larger as keyof typeof colors].word } };
  }
  let ks = shadedRegions(s);
  if (q.color !== undefined) {
    oneOf(q.color, colorNames, "question.color", problems);
    ks = ofColor(s, q.color as string);
    if (problems.length === 0 && ks.length === 0)
      problems.push(`question.color: no region is ${String(q.color)}`);
  }
  if (ask === "fraction" && q.of !== undefined) {
    if (q.color !== undefined) problems.push("question.color: of names the region already");
    const k = regionAsked(s, q.of, problems);
    if (k !== undefined) ks = [k];
  }
  if (problems.length > 0) return undefined;
  if (ks.length === 0) {
    problems.push("regions: none is shaded; every region is white");
    return undefined;
  }
  const area = areaOfAll(fig, ks);
  if (ask === "shaded") return { amount: area };
  const ratio = ratioOf(area, fig.frameArea, fig.d);
  if (!ratio)
    problems.push("question.ask: the fraction is no number, root and π added up; ask the area");
  return ratio ? { amount: ratio, fraction: true } : undefined;
}

/** valueOf gives an amount as an answer: a number when it can be one, else a text. */
function answerOf(f: Found, d: number, pi: Rat | undefined): Value | string {
  if ("value" in f) return f.value;
  if (f.fraction) return { text: sayAmount(f.amount, d, true) };
  if (plain(f.amount) && decimal(f.amount.r, 2)) return { number: toNumber(f.amount.r) };
  if (pi === undefined || (plain(f.amount) && !decimal(f.amount.r, 2)))
    return { text: sayAmount(f.amount, d) };
  const v = numberWith(f.amount, pi);
  if (!v)
    return `the answer ${sayAmount(f.amount, d)} holds √${d}, which π alone cannot make a number`;
  if (!decimal(v, 4))
    return `with π as ${sayRat(pi)} the answer comes to ${sayRat(v)}, no decimal; take π as 3.14`;
  return { number: toNumber(v) };
}

function check(question: unknown, givens: unknown, scene: ShadeScene | undefined): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  if (givens !== undefined && !isObj(givens)) {
    problems.push("givens: must be an object");
    return problems;
  }
  const g: Obj = givens ?? {};
  only(g, sized.includes(ask) ? ["pi"] : [], "givens", problems, `the givens of ${ask}`);
  if (g.pi !== undefined && pis[String(g.pi)] === undefined)
    problems.push('givens.pi: must be 3, 3.14 or "22/7"');
  if (!scene) {
    sceneless(ask, "a scene of shade, a shaded figure", problems);
    return problems;
  }
  if (problems.length > 0) return problems;
  const fig = figureOf(scene, [])!;
  if (sized.includes(ask)) {
    const sizes = [
      ...(scene.lengths ?? []).map((l) => l.label),
      ...scene.regions.map((r) => r.label),
    ].filter(
      (l) => typeof l === "number" || (typeof l === "string" && l !== "?" && !pointName.test(l)),
    );
    if (sizes.length === 0)
      problems.push(
        `lengths: the picture shows no length or area to fix its size, so ${ask} has no answer; mark one, or ask fraction`,
      );
  }
  const f = found(scene, fig, q, ask, problems);
  if (!f || problems.length > 0) return problems;
  const answer = answerOf(f, fig.d, g.pi === undefined ? undefined : pis[String(g.pi)]);
  if (typeof answer === "string") problems.push(`givens.pi: ${answer}`);
  return problems;
}

/** facts are the figure: its frame, every point, curve, region and length, which the answer reads whole. */
function facts(scene: ShadeScene): string[] {
  return [
    "frame",
    ...(scene.points ?? []).map((_, k) => `points[${k}]`),
    ...(scene.curves ?? []).map((_, k) => `curves[${k}]`),
    ...scene.regions.map((_, k) => `regions[${k}]`),
    ...(scene.lengths ?? []).map((_, k) => `lengths[${k}]`),
  ];
}

function solve(
  scene: ShadeScene | undefined,
  question: ShadeQuestion,
  givens: ShadeGivens | undefined,
): Proof {
  if (!scene) return noScene;
  if (check(question, givens, scene).length > 0)
    return unsolved("the question does not fit the scene", facts(scene));
  const fig = figureOf(scene, [])!;
  const f = found(scene, fig, question as Obj, question.ask, [])!;
  const pi = givens?.pi === undefined ? undefined : pis[String(givens.pi)];
  return solved(answerOf(f, fig.d, pi) as Value, facts(scene));
}

export const shadeSolver: Solver<ShadeScene, ShadeQuestion, ShadeGivens | undefined> = {
  name: "shade",
  kinds: ["shade"],
  questions: Object.keys(members),
  check: (question, givens, scene) => check(question, givens, scene),
  facts,
  solve: (scene, question, givens) => solve(scene, question, givens),
};
