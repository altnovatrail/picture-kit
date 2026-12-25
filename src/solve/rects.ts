import {
  asked,
  cellsWhere,
  givensOf,
  modeOf,
  type Rects,
  type RectsScene,
  rectsOf,
} from "../kinds/rects.ts";
import { determine, type Given, needed, type Quantity, truthOf } from "../kinds/rects-parts.ts";
import { int, isObj, largestNumber, only, type Problems } from "../read.ts";
import { listOf } from "../words.ts";
import { noScene, type Proof, type Solver, solved, unsolved } from "./proof.ts";
import { askOf, noGivens, refOf, sceneless } from "./question.ts";

/**
 * The questions of rectangles cut into rectangles, figures of rectangles, rectangles that overlap
 * and a sheet folded in stages. The picture is not to scale: every answer comes from the labels
 * it shows — areas, perimeters, lengths marked, the whole's area or perimeter — with the squares
 * and the identical parts it marks, never from the facts behind it. A part is named by its name or
 * by its index among the parts.
 *
 * - `value`: the number the one "?" of the picture stands for.
 * - `area`, `perimeter`, `width`, `height`: of the part `of`; of "whole" — the frame, the figure,
 *   the floor or the sheet as it lies first —; or, of a folded sheet, of the stage `stage`,
 *   counted from 1 as the words count them, a number.
 * - `covered`: the area of the floor or the figure covered by exactly `exactly` parts, or by
 *   `least` of them at least, a number; 0 parts is the floor left bare.
 * - `outline`: the perimeter of the outline of the parts together, a number.
 * - `largest`, `smallest`: the name of the part with the largest or smallest area or perimeter,
 *   `by`, a text.
 * - `largest-by-perimeter`: the largest area of a rectangle whose sides are whole numbers and
 *   whose perimeter is `perimeter` of the givens, a number: half the perimeter shared as evenly as
 *   it goes, 7 by 8 and so 56 for 30. The scene is one such rectangle, a figure of one part with no
 *   frame: its facts have that perimeter, and it shows no number — no area, perimeter, mark or
 *   whole — and is not marked square, which would tell the shape. Refused: any other scene, facts
 *   of another perimeter, an odd perimeter, one outside 4 to 10 000. It has no members, and is the
 *   one question here that takes givens.
 *
 * `whole.square`, where the picture says it, is read by every question: the width of "whole" is its
 * height, so three equal strips that make a square, one of them with perimeter 24, give the square's
 * side 9.
 *
 * Reasoning is exact, in fractions: a part's area is its width times its height, a square's sides
 * are equal, identical parts have equal sides, a fold lays a square on one as wide; lengths that
 * add up, and areas that do, are solved as linear equations, and a region whose area and one side
 * are known gives the other side. The labels proved are the fewest found that fix the answer: each
 * label is left out in turn and stays out while the rest still fix it. A question the labels do
 * not fix has no proof. No search runs: the bound is the 60 rounds the reasoning takes at most,
 * each of which must fix something new.
 */
export type RectsQuestion =
  | { ask: "value" }
  | { ask: "area" | "perimeter" | "width" | "height"; of?: PartRef; stage?: number }
  | { ask: "covered"; exactly?: number; least?: number }
  | { ask: "outline" }
  | { ask: "largest" | "smallest"; by: "area" | "perimeter" }
  | { ask: "largest-by-perimeter" };

/** The givens of largest-by-perimeter: the perimeter the statement tells, even, 4 to 10 000. */
export type RectsGivens = { perimeter?: number };

/** A part's name, its index among the parts, or "whole". */
type PartRef = string | number;

const members = {
  value: [],
  area: ["of", "stage"],
  perimeter: ["of", "stage"],
  width: ["of", "stage"],
  height: ["of", "stage"],
  covered: ["exactly", "least"],
  outline: [],
  largest: ["by"],
  smallest: ["by"],
  "largest-by-perimeter": [],
} as const;
type Measure = "area" | "perimeter" | "width" | "height";

function partRef(ref: unknown, scene: RectsScene, problems: Problems): number | undefined {
  if (ref === "whole") return -1;
  return refOf(
    ref,
    (scene.parts ?? []).map((p) => p.name),
    "parts",
    "question.of",
    problems,
  );
}

function checkMeasure(
  ask: Measure,
  q: Record<string, unknown>,
  scene: RectsScene,
  problems: Problems,
) {
  const folds = modeOf(scene) === "folds";
  if (q.stage !== undefined) {
    if (!folds) problems.push("question.stage: only a folded sheet has stages");
    else int(q.stage, "question.stage", problems, 1, scene.folds!.length + 1);
    if (q.of !== undefined)
      problems.push("question.of: a stage is the whole sheet as it lies then; leave of out");
    if (ask === "area")
      problems.push("question.ask: a stage has its perimeter, width and height asked");
    return;
  }
  if (q.of === undefined) {
    problems.push('question.of: name a part, or "whole"');
    return;
  }
  if (folds && q.of !== "whole")
    problems.push('question.of: a folded sheet has no parts; ask of "whole" or of a stage');
  else partRef(q.of, scene, problems);
}

/** checkPerimeter reads the givens of largest-by-perimeter: the perimeter, if it is one. */
function checkPerimeter(givens: unknown, problems: Problems): number | undefined {
  if (!isObj(givens)) {
    problems.push('givens: must tell the perimeter, as {"perimeter": 30}');
    return undefined;
  }
  only(givens, ["perimeter"], "givens", problems, "the givens of largest-by-perimeter");
  const before = problems.length;
  const perimeter = int(givens.perimeter, "givens.perimeter", problems, 4, largestNumber);
  if (problems.length > before) return undefined;
  if (perimeter % 2 === 0) return perimeter;
  problems.push(`givens.perimeter: ${perimeter} is odd, and whole sides make an even perimeter`);
  return undefined;
}

/** checkSample holds the scene of largest-by-perimeter to one bare rectangle of that perimeter. */
function checkSample(
  scene: RectsScene,
  r: Rects,
  perimeter: number | undefined,
  problems: Problems,
) {
  if (modeOf(scene) !== "figure" || scene.parts!.length !== 1) {
    problems.push("scene: largest-by-perimeter reads one rectangle, a part with no frame");
    return;
  }
  for (const x of r.shown)
    problems.push(`${x.path}: largest-by-perimeter reads a rectangle with no number; leave it out`);
  if (scene.parts![0]!.square)
    problems.push("parts[0].square: tells the shape the question asks for; leave it out");
  if (perimeter === undefined) return;
  const own = truthOf(r.model, r.parts[0]!.perimeter).toNumber();
  if (own !== perimeter)
    problems.push(
      `facts: make a rectangle of perimeter ${own}, and givens.perimeter is ${perimeter}`,
    );
}

function check(question: unknown, givens: unknown, scene: RectsScene | undefined): string[] {
  const problems: Problems = [];
  const fenced = isObj(question) && question.ask === "largest-by-perimeter";
  const perimeter = fenced ? checkPerimeter(givens, problems) : undefined;
  if (!fenced) noGivens(givens, problems);
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  if (!scene) {
    sceneless(ask, "a scene of rects", problems);
    return problems;
  }
  const r = rectsOf(scene);
  if (fenced) {
    checkSample(scene, r, perimeter, problems);
    return problems;
  }
  const question_ = asked(r);
  if (ask === "value") {
    if (!question_)
      problems.push('question.ask: value asks the "?" of the picture, and it shows none');
    return problems;
  }
  if (question_)
    problems.push(`${question_.path}: the picture asks "?" here; ask value, or show a number`);
  const mode = modeOf(scene);
  if (ask === "area" || ask === "perimeter" || ask === "width" || ask === "height")
    checkMeasure(ask, q, scene, problems);
  if (ask === "covered") {
    if (mode !== "overlap") problems.push("question.ask: covered reads parts that overlap");
    const by = ["exactly", "least"].filter((m) => q[m] !== undefined);
    if (by.length !== 1) problems.push("question: covered takes exactly or least, one of them");
    const most = (scene.parts ?? []).length;
    if (q.exactly !== undefined)
      int(q.exactly, "question.exactly", problems, scene.frame ? 0 : 1, most);
    if (q.least !== undefined) int(q.least, "question.least", problems, 1, most);
  }
  if (ask === "outline" && mode !== "overlap" && mode !== "figure")
    problems.push(
      "question.ask: outline reads a figure or parts that overlap; of a frame, ask its perimeter",
    );
  if (ask === "largest" || ask === "smallest") {
    if (q.by !== "area" && q.by !== "perimeter")
      problems.push("question.by: must be area or perimeter");
    if (mode === "folds")
      problems.push(`question.ask: ${ask} compares parts, and a folded sheet has none`);
    else if ((scene.parts ?? []).some((p) => p.name === undefined))
      problems.push(`question.ask: ${ask} answers with a part's name, and some parts have none`);
  }
  return problems;
}

/** targetOf is the quantity a question asks, or every part's measure for largest and smallest. */
function targetsOf(
  scene: RectsScene,
  r: Rects,
  question: Exclude<RectsQuestion, { ask: "largest-by-perimeter" }>,
): Quantity[] {
  switch (question.ask) {
    case "value":
      return [asked(r)!.of];
    case "covered": {
      const k = question.exactly ?? question.least!;
      const keep = question.exactly !== undefined ? (c: number) => c === k : (c: number) => c >= k;
      return [{ area: cellsWhere(scene, r.model, keep) }];
    }
    case "outline":
      return [r.outline!];
    case "largest":
    case "smallest":
      return r.parts.map((p) => p[question.by]);
    default: {
      if (question.stage !== undefined)
        return [r.stages[question.stage - 1]![question.ask as "width"]];
      const names = (scene.parts ?? []).map((p) => p.name);
      const at =
        question.of === "whole"
          ? -1
          : typeof question.of === "number"
            ? question.of
            : names.indexOf(question.of);
      return [at < 0 ? r.whole[question.ask] : r.parts[at]![question.ask]];
    }
  }
}

/** structure is what every answer reads besides labels: the grid, the parts' places, the squares, the whole too, twins and folds. */
function structure(scene: RectsScene): string[] {
  const out = scene.frame ? ["frame"] : [];
  if (scene.whole?.square) out.push("whole.square");
  (scene.parts ?? []).forEach((p, i) => {
    out.push(`parts[${i}].at`);
    if (p.square) out.push(`parts[${i}].square`);
    if (p.twin !== undefined) out.push(`parts[${i}].twin`);
  });
  if (scene.folds) out.push("folds");
  return out;
}

function solve(
  scene: RectsScene | undefined,
  question: RectsQuestion,
  givens_?: RectsGivens,
): Proof {
  if (!scene) return noScene;
  if (question.ask === "largest-by-perimeter") {
    // Of two whole sides that add up to half the perimeter, the closest two make the most.
    const half = givens_!.perimeter! / 2;
    const side = Math.floor(half / 2);
    return solved({ number: side * (half - side) }, ["parts[0].at"]);
  }
  const r = rectsOf(scene);
  const targets = targetsOf(scene, r, question);
  const givens: Given[] = givensOf(r);
  const ask = question.ask === "value" ? [asked(r)!.path] : [];
  const keep = needed(r.model, givens, targets);
  if (!keep)
    return unsolved("the labels shown do not fix it", [
      ...structure(scene),
      ...ask,
      ...givens.map((g) => g.path),
    ]);
  const reads = [...structure(scene), ...ask, ...keep.map((g) => g.path)];
  const values = determine(r.model, keep, targets).map((v) => v!.toNumber());
  if (question.ask === "largest" || question.ask === "smallest") {
    const best = question.ask === "largest" ? Math.max(...values) : Math.min(...values);
    const at = (scene.parts ?? []).filter((_, i) => values[i] === best).map((p) => p.name!);
    if (at.length > 1)
      return unsolved(
        `${listOf(at)} are as ${question.ask === "largest" ? "large" : "small"} as each other`,
        reads,
      );
    return solved({ text: at[0]! }, reads);
  }
  return solved({ number: values[0]! }, reads);
}

/** The facts of rects are the numbers it shows: areas, perimeters, marked lengths and the whole's. */
function facts(scene: RectsScene): string[] {
  return rectsOf(scene)
    .shown.filter((x) => x.label !== "?")
    .map((x) => x.path);
}

/** rectsSolver answers the questions of RectsQuestion about rectangles and folded sheets. */
export const rectsSolver: Solver<RectsScene, RectsQuestion, RectsGivens | undefined> = {
  name: "rects",
  kinds: ["rects"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
