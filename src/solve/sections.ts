import { figureOf, pieceOf, type SectionsScene } from "../kinds/sections.ts";
import { countsOf, polyShapes, type ShapeName, shapeNames } from "../kinds/sections-parts.ts";
import { oneOf, type Problems } from "../read.ts";
import { article } from "../words.ts";
import { noScene, type Offered, type Proof, type Solver, solved } from "./proof.ts";
import { askOf, noGivens, sceneless } from "./question.ts";

/**
 * The questions of a solid cut by a plane, or with its corners cut off.
 *
 * - `count`: how many faces, edges or corners — `of` — the solid has: whole, or as left once its
 *   corners are cut off; or, cut by a plane, the piece that holds the corner `piece`, by its
 *   letter.
 * - `cut-sides`: how many sides the cut face of a solid with flat faces has.
 * - `cut-shape`: the name of the cut face's shape, the most particular that is true of it: one
 *   of "equilateral triangle", "right-angled isosceles triangle", "isosceles triangle",
 *   "right-angled triangle", "triangle", "square", "rectangle", "rhombus", "parallelogram",
 *   "isosceles trapezium", "trapezium", "kite", "quadrilateral", "pentagon", "regular hexagon",
 *   "hexagon", "circle" and "ellipse". A square is a rectangle and a rhombus too, so a task that
 *   offers a name true of the cut face beside the most particular one is refused.
 *
 * The kind cuts the solid exactly (see sections-parts.ts); every count is a count of its lists
 * of the faces, edges and corners left, at most 14 corners cut off one by one, each cut clipping
 * at most 20 faces.
 */
export type SectionsQuestion =
  | { ask: "count"; of: "faces" | "edges" | "corners"; piece?: string }
  | { ask: "cut-sides" | "cut-shape" };

const members = { count: ["of", "piece"], "cut-sides": [], "cut-shape": [] } as const;
const counted = ["faces", "edges", "corners"] as const;

const flat = (s: SectionsScene) => (polyShapes as readonly string[]).includes(s.shape);

function check(
  question: unknown,
  givens: unknown,
  scene: SectionsScene | undefined,
  offered?: Offered,
): string[] {
  const problems: Problems = [];
  noGivens(givens, problems);
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  if (ask === "count") oneOf(q.of, counted, "question.of", problems);
  if (!scene) {
    sceneless(ask, "a scene of sections", problems);
    return problems;
  }
  if (ask !== "cut-shape" && !flat(scene))
    problems.push(
      `shape: ${ask} counts what a solid with flat faces has, and ${article(scene.shape)} has a curved one`,
    );
  if (ask !== "count" && !scene.cut)
    problems.push(`cut: ${ask} reads the face a plane cuts, and the solid is not cut by one`);
  if (problems.length > 0) return problems;
  const f = figureOf(scene);
  if (ask === "count") {
    if (!scene.cut && q.piece !== undefined)
      problems.push("question.piece: the solid is not cut in two; leave piece out");
    else if (scene.cut && q.piece === undefined)
      problems.push(
        'question.piece: the cut makes two pieces; name a corner of the one to count, as "B"',
      );
    else if (scene.cut) {
      const at = typeof q.piece === "string" ? pieceOf(f, q.piece) : -1;
      const named = f.solid!.names.includes(q.piece as string) && scene.letters === true;
      if (!named) problems.push(`question.piece: no corner is lettered ${String(q.piece)}`);
      else if (at < 0)
        problems.push(`question.piece: ${q.piece} is on the cut; name a corner off it`);
    }
  }
  if (ask === "cut-shape")
    (offered?.options ?? []).forEach((o, i) => {
      if (!("text" in o)) return;
      const name = o.text as ShapeName;
      if (name !== f.name && shapeNames.includes(name) && f.names!.includes(name))
        problems.push(
          `options[${i}]: ${article(f.name!)} is ${article(name)} too, so "${name}" is true of the cut face as well; offer names of which one alone is true`,
        );
    });
  return problems;
}

/** cutReads names what a cut reads: the cut, and each point marked that it goes through. */
function cutReads(scene: SectionsScene): string[] {
  const cut = scene.cut;
  if (!cut) return [];
  const through: readonly string[] = "through" in cut ? cut.through : [];
  return [
    "cut",
    ...(scene.points ?? []).flatMap((m, i) => (through.includes(m.label) ? [`points[${i}]`] : [])),
  ];
}

/** solidReads names what the solid is: its shape, its base's sides, its corners cut off. */
function solidReads(scene: SectionsScene): string[] {
  return [
    "shape",
    ...(scene.sides === undefined ? [] : ["sides"]),
    ...(scene.corners === undefined ? [] : ["corners"]),
  ];
}

function solve(scene: SectionsScene | undefined, question: SectionsQuestion): Proof {
  if (!scene) return noScene;
  const f = figureOf(scene);
  const reads = [...solidReads(scene), ...cutReads(scene)];
  if (question.ask === "count") {
    const counts = question.piece
      ? countsOf(f.pieces![pieceOf(f, question.piece)]!.piece)
      : f.counts!;
    return solved({ number: counts[question.of] }, reads);
  }
  if (question.ask === "cut-sides") return solved({ number: f.face!.length }, reads);
  // The shape of the cut face hangs on the solid's measures, as a count does not.
  return solved({ text: f.name! }, [...reads, ...(scene.size === undefined ? [] : ["size"])]);
}

/**
 * The facts of a solid cut are its shape, the sides of its base, its size, each point marked on
 * an edge, the corners cut off and the cut.
 */
function facts(scene: SectionsScene): string[] {
  return [
    ...solidReads(scene),
    ...(scene.size === undefined ? [] : ["size"]),
    ...(scene.points ?? []).map((_, i) => `points[${i}]`),
    ...(scene.cut === undefined ? [] : ["cut"]),
  ];
}

/** sectionsSolver answers the questions of SectionsQuestion about a solid cut. */
export const sectionsSolver: Solver<SectionsScene, SectionsQuestion, Record<string, never>> = {
  name: "sections",
  kinds: ["sections"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
