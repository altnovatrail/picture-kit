import {
  asked,
  cellsWhere,
  givensOf,
  modeOf,
  type Rects,
  type RectsScene,
  rectsOf,
} from "../kinds/rects.ts";
import {
  determine,
  type Form,
  Frac,
  type Given,
  needed,
  plus,
  type Quantity,
  truthOf,
} from "../kinds/rects-parts.ts";
import { int, isObj, largestNumber, type Obj, only, type Problems } from "../read.ts";
import { listOf } from "../words.ts";
import { noScene, type Proof, type Solver, solved, unsolved } from "./proof.ts";
import { askOf, noGivens, refOf, sceneless } from "./question.ts";
import { checkSquares, largestSquares, sidesOf } from "./rects-squares.ts";
import { checkWholeSides, solveWholeSides, type WholeSidesQuestion } from "./rects-whole.ts";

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
 *   counted from 1 as the words count them, a number. The perimeter, width and height of a part
 *   or of "whole" may take the given `parts-perimeter`, a whole number from 4 to 10 000: what the
 *   perimeters of all the parts add up to, told by the statement, one more equation beside the
 *   labels, in the scenes parts-perimeter reads. A frame marked 32 along the top, with one cut
 *   along and two across, and 248 give the height of "whole" 20. Refused: a sum the facts do not
 *   make, one the labels do without, `area`, a stage, overlap, folds, a figure of one part.
 * - `parts-perimeter`: the perimeters of all the parts added up, a number, a cut counting for both
 *   parts it borders. The scene is a `frame` cut into parts, or a figure of two parts or more with
 *   no frame. A frame marked 26 by 10 with one cut across gives 92. Refused: overlap, folds, a
 *   figure of one part.
 * - `equal-squares`: the largest equal squares, of whole sides, that the sheet is cut into with
 *   nothing left over: with `want` "side" how long a side of one is, with "count" how many there
 *   are, a number up to 10 000. The sheet is a figure with no frame of one to four parts, or a
 *   frame cut into parts, whose outline alone counts. The labels fix every side of the outline, and
 *   the side is the largest number they all can be shared by, or a larger one where the squares
 *   pass a step of the outline. 108 by 60 gives the side 12 and the count 45. Refused: overlap,
 *   folds, a figure of more parts, parts that leave a hole between them, a sheet that is a square
 *   itself, which nothing cuts. An answer over 10 000 has no proof.
 * - `larger-by`: how much more of part `a` lies outside part `b` than of `b` outside `a`, which
 *   is the area of a less the area of b, a number. The scene is `overlap` with two parts that share
 *   a place, on a floor or on none; the labels fix the area of each, and the size of the shared
 *   place is never needed. Squares with sides 9 and 7 give 32. Refused: one part named twice, an
 *   `a` not larger than `b`, two parts with no shared place, more parts or fewer, any other scene.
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
 *   of another perimeter, an odd perimeter, one outside 4 to 10 000. It has no members. With the
 *   givens `fence`, 3 to 10 000, odd or even, and `wall` true in the place of `perimeter`, a wall is
 *   one side of the rectangle, as wide as it, and the fence makes the other three: the facts of the
 *   scene, its width and two heights, make the fence. A fence of 32 gives 128, 8 by 16, and one of
 *   34 gives 144. The picture shows no wall: the statement tells it.
 * - `whole-sides`: a measure of a part or of the whole where every width and height is a whole
 *   number, which decides what the labels alone leave open; it is in WholeSidesQuestion.
 *
 * largest-by-perimeter always takes givens, perimeter, width and height may, and no other question
 * does. A picture with a "?" is read by `value` alone.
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
 * not fix has no proof. The bound is the 60 rounds the reasoning takes at most, each of which must
 * fix something new; no search runs but that of equal-squares, which lays squares of each larger
 * side that could serve, and that of whole-sides, which tries whole lengths.
 */
export type RectsQuestion =
  | { ask: "value" }
  | { ask: "area" | "perimeter" | "width" | "height"; of?: PartRef; stage?: number }
  | { ask: "covered"; exactly?: number; least?: number }
  | { ask: "outline" }
  | { ask: "parts-perimeter" }
  | { ask: "equal-squares"; want: "side" | "count" }
  | { ask: "larger-by"; a: PartName; b: PartName }
  | { ask: "largest" | "smallest"; by: "area" | "perimeter" }
  | { ask: "largest-by-perimeter" }
  | WholeSidesQuestion;

/**
 * What the statement tells. For largest-by-perimeter, the perimeter, even, 4 to 10 000, or the
 * fence, 3 to 10 000, with wall true; for perimeter, width and height, parts-perimeter, what the
 * perimeters of all the parts add up to, 4 to 10 000.
 */
export type RectsGivens = {
  perimeter?: number;
  fence?: number;
  wall?: true;
  "parts-perimeter"?: number;
};

/** A part's name or its index among the parts. */
type PartName = string | number;
/** A part's name, its index among the parts, or "whole". */
type PartRef = PartName;

const members = {
  value: [],
  area: ["of", "stage"],
  perimeter: ["of", "stage"],
  width: ["of", "stage"],
  height: ["of", "stage"],
  covered: ["exactly", "least"],
  outline: [],
  "parts-perimeter": [],
  "equal-squares": ["want"],
  "larger-by": ["a", "b"],
  largest: ["by"],
  smallest: ["by"],
  "largest-by-perimeter": [],
  "whole-sides": ["tell", "of", "which"],
} as const;
type Measure = "area" | "perimeter" | "width" | "height";

function partRef(ref: unknown, scene: RectsScene, problems: Problems): number | undefined {
  return ref === "whole" ? -1 : partName(ref, "question.of", scene, problems);
}

/** partName reads a part's name or index at a path, and gives its index. */
function partName(ref: unknown, path: string, scene: RectsScene, problems: Problems) {
  return refOf(
    ref,
    (scene.parts ?? []).map((p) => p.name),
    "parts",
    path,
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

/** Told is what the statement tells of largest-by-perimeter: a perimeter, or a fence by a wall. */
type Told = { length: number; wall: boolean };

/** checkPerimeter reads the givens of largest-by-perimeter: the perimeter or the fence, if it is one. */
function checkPerimeter(givens: unknown, problems: Problems): Told | undefined {
  if (!isObj(givens)) {
    problems.push('givens: must tell the perimeter, as {"perimeter": 30}');
    return undefined;
  }
  const of = "the givens of largest-by-perimeter";
  const before = problems.length;
  if (givens.fence !== undefined || givens.wall !== undefined) {
    only(givens, ["fence", "wall"], "givens", problems, `${of} by a wall`);
    const length = int(givens.fence, "givens.fence", problems, 3, largestNumber);
    if (givens.wall !== true)
      problems.push("givens.wall: must be true beside a fence; with no wall, give the perimeter");
    return problems.length > before ? undefined : { length, wall: true };
  }
  only(givens, ["perimeter"], "givens", problems, of);
  const length = int(givens.perimeter, "givens.perimeter", problems, 4, largestNumber);
  if (problems.length > before) return undefined;
  if (length % 2 === 0) return { length, wall: false };
  problems.push(`givens.perimeter: ${length} is odd, and whole sides make an even perimeter`);
  return undefined;
}

/** checkSample holds the scene of largest-by-perimeter to one bare rectangle that fits what is told. */
function checkSample(scene: RectsScene, r: Rects, told: Told | undefined, problems: Problems) {
  if (modeOf(scene) !== "figure" || scene.parts!.length !== 1) {
    problems.push("scene: largest-by-perimeter reads one rectangle, a part with no frame");
    return;
  }
  for (const x of r.shown)
    problems.push(`${x.path}: largest-by-perimeter reads a rectangle with no number; leave it out`);
  if (scene.parts![0]!.square)
    problems.push("parts[0].square: tells the shape the question asks for; leave it out");
  if (told === undefined) return;
  const part = r.parts[0]!;
  const round = truthOf(r.model, part.perimeter).toNumber();
  if (told.wall) {
    const own = round - truthOf(r.model, part.width).toNumber();
    if (own !== told.length)
      problems.push(
        `facts: make a width and two heights of ${own} together, and givens.fence is ${told.length}`,
      );
  } else if (round !== told.length)
    problems.push(
      `facts: make a rectangle of perimeter ${round}, and givens.perimeter is ${told.length}`,
    );
}

/** allRound is the perimeters of all the parts added up. */
function allRound(r: Rects): Quantity {
  const form = r.parts.reduce<Form>(
    (sum, p) => plus(sum, (p.perimeter as { length: Form }).length),
    new Map(),
  );
  return { length: form };
}

/** checkCutUp holds a scene to parts that lie side by side, two or more. */
function checkCutUp(scene: RectsScene, path: string, problems: Problems): boolean {
  const mode = modeOf(scene);
  if (mode === "overlap" || mode === "folds")
    problems.push(`${path}: parts-perimeter reads a frame or a figure cut into parts, no ${mode}`);
  else if (scene.parts!.length < 2)
    problems.push(`${path}: parts-perimeter adds up two parts or more, and there is one`);
  else return true;
  return false;
}

/** The questions that take the given parts-perimeter. */
const summed: readonly unknown[] = ["perimeter", "width", "height"];

/** checkSum reads the given parts-perimeter: a sum the facts make and the answer needs. */
function checkSum(givens: Obj, q: Obj, scene: RectsScene, r: Rects, problems: Problems): void {
  const path = "givens.parts-perimeter";
  const before = problems.length;
  const sum = int(givens["parts-perimeter"], path, problems, 4, largestNumber);
  if (problems.length > before) return;
  if (q.stage !== undefined) {
    problems.push(`${path}: a stage of a folded sheet has no parts`);
    return;
  }
  if (!checkCutUp(scene, path, problems)) return;
  const own = truthOf(r.model, allRound(r)).toNumber();
  if (own !== sum)
    problems.push(`${path}: is ${sum}, and the facts make the perimeters of the parts ${own}`);
  else if (determine(r.model, givensOf(r), targetsOf(scene, r, q as Measured))[0])
    problems.push(`${path}: the labels shown fix the answer without it; leave it out`);
}

/** checkLarger holds a scene of larger-by to two parts that share a place, the first the larger. */
function checkLarger(q: Obj, scene: RectsScene, r: Rects, problems: Problems): void {
  if (modeOf(scene) !== "overlap") {
    problems.push("scene: larger-by reads two parts that share a place; give overlap: true");
    return;
  }
  const parts = scene.parts!;
  if (parts.length !== 2)
    problems.push(
      `parts: larger-by compares the two parts of a scene, and there are ${parts.length}`,
    );
  const a = partName(q.a, "question.a", scene, problems);
  const b = partName(q.b, "question.b", scene, problems);
  if (problems.length > 0) return;
  if (a === b) {
    problems.push("question.b: names the part a names; larger-by compares two");
    return;
  }
  if (truthOf(r.model, { area: cellsWhere(scene, r.model, (k) => k > 1) }).isZero())
    problems.push("parts: lie apart, and larger-by reads two that share a place");
  const [more, less] = [a!, b!].map((i) => truthOf(r.model, r.parts[i]!.area).toNumber());
  if (more! <= less!)
    problems.push(`question.a: covers ${more} and b ${less}; a is the larger one`);
}

function check(question: unknown, givens: unknown, scene: RectsScene | undefined): string[] {
  const problems: Problems = [];
  const fenced = isObj(question) && question.ask === "largest-by-perimeter";
  const told = fenced ? checkPerimeter(givens, problems) : undefined;
  const sum = isObj(question) && summed.includes(question.ask) && isObj(givens);
  if (sum) only(givens, ["parts-perimeter"], "givens", problems, `the givens of ${question.ask}`);
  else if (!fenced) noGivens(givens, problems);
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  if (!scene) {
    sceneless(ask, "a scene of rects", problems);
    return problems;
  }
  const r = rectsOf(scene);
  if (fenced) {
    checkSample(scene, r, told, problems);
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
  if (sum && givens["parts-perimeter"] !== undefined && problems.length === 0)
    checkSum(givens, q, scene, r, problems);
  if (ask === "parts-perimeter") checkCutUp(scene, "scene", problems);
  if (ask === "equal-squares") checkSquares(q.want, scene, r, problems);
  if (ask === "larger-by") checkLarger(q, scene, r, problems);
  if (ask === "whole-sides") checkWholeSides(q, scene, problems);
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

type Measured = Exclude<RectsQuestion, { ask: "largest-by-perimeter" | "whole-sides" }>;

/**
 * targetsOf is the quantity a question asks, or those its answer is made of: every part's measure
 * for largest and smallest, the two areas for larger-by, the sides of the outline for equal-squares.
 */
function targetsOf(scene: RectsScene, r: Rects, question: Measured): Quantity[] {
  const names = (scene.parts ?? []).map((p) => p.name);
  const indexOf = (ref: PartName) => (typeof ref === "number" ? ref : names.indexOf(ref));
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
    case "parts-perimeter":
      return [allRound(r)];
    case "equal-squares":
      return sidesOf(scene, r);
    case "larger-by":
      return [question.a, question.b].map((ref) => r.parts[indexOf(ref)]!.area);
    case "largest":
    case "smallest":
      return r.parts.map((p) => p[question.by]);
    default: {
      if (question.stage !== undefined)
        return [r.stages[question.stage - 1]![question.ask as "width"]];
      const of = question.of!;
      return [of === "whole" ? r.whole[question.ask] : r.parts[indexOf(of)]![question.ask]];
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
    if (givens_!.wall) {
      // A depth of d leaves the fence less 2d along the wall: the most is at a quarter of the fence.
      const fence = givens_!.fence!;
      const depth = Math.max(1, Math.floor(fence / 4));
      const most = Math.max(...[depth, depth + 1].map((d) => d * (fence - 2 * d)));
      return solved({ number: most }, ["parts[0].at"]);
    }
    // Of two whole sides that add up to half the perimeter, the closest two make the most.
    const half = givens_!.perimeter! / 2;
    const side = Math.floor(half / 2);
    return solved({ number: side * (half - side) }, ["parts[0].at"]);
  }
  if (question.ask === "whole-sides") return solveWholeSides(scene, question, structure(scene));
  const r = rectsOf(scene);
  const targets = targetsOf(scene, r, question);
  const givens: Given[] = givensOf(r);
  const sum = givens_?.["parts-perimeter"];
  const told: Given[] =
    sum === undefined ? [] : [{ path: "givens", of: allRound(r), value: Frac.of(sum) }];
  const ask = question.ask === "value" ? [asked(r)!.path] : [];
  const kept = needed(r.model, [...givens, ...told], targets);
  const keep = kept?.filter((g) => !told.includes(g));
  if (!keep)
    return unsolved("the labels shown do not fix it", [
      ...structure(scene),
      ...ask,
      ...givens.map((g) => g.path),
    ]);
  const reads = [...structure(scene), ...ask, ...keep.map((g) => g.path)];
  const values = determine(r.model, kept!, targets).map((v) => v!.toNumber());
  if (question.ask === "equal-squares") {
    const number = largestSquares(scene, r, values)[question.want];
    if (number <= largestNumber) return solved({ number }, reads);
    return unsolved(`the ${question.want} is ${number}, over ${largestNumber}`, reads);
  }
  if (question.ask === "larger-by") return solved({ number: values[0]! - values[1]! }, reads);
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
