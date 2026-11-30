import { type Countable, type CountfigScene, countShapes, lonePoints } from "../kinds/countfig.ts";
import type { Problems } from "../read.ts";
import { noScene, type Proof, type Solver, solved } from "./proof.ts";
import { askOf, noGivens } from "./question.ts";

/**
 * The questions about a figure of points and segments, each how many shapes
 * of one sort the figure holds, a number — counted the way the kind checks
 * a scene's facts: the triangles, squares and rectangles whose sides lie
 * along the lines of the figure, with corners at its points, a square a
 * rectangle too; and the segments between two points along its lines.
 *
 * - `count-triangles`, `count-squares`, `count-rectangles`, `count-segments`.
 *
 * The count reads every segment and every point on a segment; a point on
 * none is no corner of any shape, so a picture that shows one shows a fact
 * the count does not need. A shaded shape is read when it is of the sort
 * counted — three corners for triangles, four for squares and rectangles —,
 * an example of what to count. It takes no givens.
 */
export type CountfigQuestion = {
  ask: "count-triangles" | "count-squares" | "count-rectangles" | "count-segments";
};

const sorts: Record<CountfigQuestion["ask"], Countable> = {
  "count-triangles": "triangles",
  "count-squares": "squares",
  "count-rectangles": "rectangles",
  "count-segments": "segments",
};

const members = {
  "count-triangles": [],
  "count-squares": [],
  "count-rectangles": [],
  "count-segments": [],
} as const;

function check(question: unknown, givens: unknown): string[] {
  const problems: Problems = [];
  noGivens(givens, problems);
  askOf(question, members, problems);
  return problems;
}

function solve(scene: CountfigScene | undefined, question: CountfigQuestion): Proof {
  if (!scene) return noScene;
  const sort = sorts[question.ask];
  const lone = lonePoints(scene);
  const reads = [
    ...scene.points.flatMap((_, i) => (lone[i] ? [] : [`points[${i}]`])),
    ...scene.segments.map((_, j) => `segments[${j}]`),
  ];
  const corners = scene.highlight?.corners.length;
  if (
    (sort === "triangles" && corners === 3) ||
    ((sort === "squares" || sort === "rectangles") && corners === 4)
  )
    reads.push("highlight");
  return solved({ number: countShapes(scene)[sort] }, reads);
}

/** The facts of a figure are its points, its segments and its shaded shape. */
function facts(scene: CountfigScene): string[] {
  return [
    ...scene.points.map((_, i) => `points[${i}]`),
    ...scene.segments.map((_, j) => `segments[${j}]`),
    ...(scene.highlight ? ["highlight"] : []),
  ];
}

/** countfigSolver counts the shapes of a figure: the questions of CountfigQuestion. */
export const countfigSolver: Solver<CountfigScene, CountfigQuestion, Record<string, never>> = {
  name: "countfig",
  kinds: ["countfig"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
