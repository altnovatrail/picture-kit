import {
  figureOf,
  linesOn,
  pieceOf,
  pointAt,
  type SectionsFigure,
  type SectionsScene,
  solidOf,
} from "../kinds/sections.ts";
import {
  angleAt,
  angles,
  countsOf,
  polyShapes,
  type ShapeName,
  shapeNames,
  type V,
  vsame,
} from "../kinds/sections-parts.ts";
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
 * - `cut-angle`: the angle, in degrees, a number, of the cut face at its corner `at`, the letter of a
 *   corner of the solid or of a point marked on an edge; or, in a scene with `lines` and no cut, the
 *   angle between the two lines that meet at `at`, an end of both. It is found by the squares of the
 *   three lengths and answered where it is exactly 30, 45, 60, 90, 120, 135 or 150; refused are any
 *   other angle, a letter that is no corner of the cut face, as one on its side, and a scene with no
 *   cut where one line, or three or more, end at `at`.
 *
 * A cut with `hidden`, which the picture does not draw, is read as one that is drawn: the words and
 * the statement tell its three points. Of `lines` a question of a cut reads those that lie in the
 * plane of the cut, as two sides of it drawn to ask of the angle between them; any other line is a
 * fact that no question reads.
 *
 * The kind cuts the solid exactly (see sections-parts.ts); every count is a count of its lists
 * of the faces, edges and corners left, at most 14 corners cut off one by one, each cut clipping
 * at most 20 faces.
 */
export type SectionsQuestion =
  | { ask: "count"; of: "faces" | "edges" | "corners"; piece?: string }
  | { ask: "cut-sides" | "cut-shape" }
  | { ask: "cut-angle"; at: string };

const members = {
  count: ["of", "piece"],
  "cut-sides": [],
  "cut-shape": [],
  "cut-angle": ["at"],
} as const;
const counted = ["faces", "edges", "corners"] as const;

const flat = (s: SectionsScene) => (polyShapes as readonly string[]).includes(s.shape);

/** linesAt lists the lines of a scene that end at a letter, by their places. */
const linesAt = (scene: SectionsScene, at: string): number[] =>
  (scene.lines ?? []).flatMap((line, i) => (line.includes(at) ? [i] : []));

/**
 * armsOf are the corner `at` and the points that its two sides lead to, along the cut face or, in a
 * scene with no cut, along the two lines that meet there; or the problem with `at`.
 */
function armsOf(scene: SectionsScene, f: SectionsFigure, at: unknown): [V, V, V] | string {
  const solid = solidOf(scene);
  const named = scene.letters === true && typeof at === "string";
  const p = named ? pointAt(scene, solid, at) : undefined;
  if (!named || !p) return `question.at: no corner or point is lettered ${String(at)}`;
  if (f.face) {
    const k = f.face.findIndex((v) => vsame(v, p));
    if (k < 0) return `question.at: ${at} is no corner of the cut face; name one that is`;
    return [p, f.face.at(k - 1)!, f.face[(k + 1) % f.face.length]!];
  }
  const lines = linesAt(scene, at);
  if (lines.length !== 2)
    return `question.at: cut-angle reads a cut, or two lines that meet at ${at}, and the lines that end there are ${lines.length}`;
  const ends = lines.map((i) => scene.lines![i]!.find((ref) => ref !== at)!);
  return [p, pointAt(scene, solid, ends[0]!)!, pointAt(scene, solid, ends[1]!)!];
}

/** angleIn is the angle that cut-angle asks, or the problem with it. */
function angleIn(scene: SectionsScene, f: SectionsFigure, at: unknown): number | string {
  const arms = armsOf(scene, f, at);
  if (typeof arms === "string") return arms;
  const { exact, about } = angleAt(solidOf(scene).grid, ...arms);
  if (exact !== undefined) return exact;
  return `question.at: the angle at ${at} is about ${about.toFixed(1)} degrees; cut-angle answers ${angles.slice(0, -1).join(", ")} or ${angles.at(-1)} alone`;
}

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
  if (ask === "cut-angle") {
    if (!flat(scene))
      problems.push(
        `shape: cut-angle reads a corner by its letter, and ${article(scene.shape)} has none`,
      );
    else {
      const angle = angleIn(scene, figureOf(scene), q.at);
      if (typeof angle === "string") problems.push(angle);
    }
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

/** pathsOf names lines of a scene, and each point marked whose letter is among theirs or refs. */
function pathsOf(scene: SectionsScene, lines: readonly number[], refs: readonly string[]) {
  const all = [...refs, ...lines.flatMap((i) => scene.lines![i]!)];
  return [
    ...(scene.points ?? []).flatMap((m, i) => (all.includes(m.label) ? [`points[${i}]`] : [])),
    ...lines.map((i) => `lines[${i}]`),
  ];
}

/** cutReads names what a cut reads: the cut, each point marked that it goes through, each line in it. */
function cutReads(scene: SectionsScene, f: SectionsFigure): string[] {
  const cut = scene.cut;
  if (!cut) return [];
  return ["cut", ...pathsOf(scene, linesOn(scene, f), "through" in cut ? cut.through : [])];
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
  const reads = [...solidReads(scene), ...cutReads(scene, f)];
  // An angle and the shape of the cut face hang on the solid's measures, as a count does not.
  const measured = [...reads, ...(scene.size === undefined ? [] : ["size"])];
  if (question.ask === "cut-angle") {
    const { at } = question;
    const more = pathsOf(scene, scene.cut ? [] : linesAt(scene, at), [at]);
    return solved({ number: angleIn(scene, f, at) as number }, [
      ...new Set([...measured, ...more]),
    ]);
  }
  if (question.ask === "count") {
    const counts = question.piece
      ? countsOf(f.pieces![pieceOf(f, question.piece)]!.piece)
      : f.counts!;
    return solved({ number: counts[question.of] }, reads);
  }
  if (question.ask === "cut-sides") return solved({ number: f.face!.length }, reads);
  return solved({ text: f.name! }, measured);
}

/**
 * The facts of a solid cut are its shape, the sides of its base, its size, each point marked on
 * an edge, the corners cut off, the cut and each line drawn.
 */
function facts(scene: SectionsScene): string[] {
  return [
    ...solidReads(scene),
    ...(scene.size === undefined ? [] : ["size"]),
    ...(scene.points ?? []).map((_, i) => `points[${i}]`),
    ...(scene.cut === undefined ? [] : ["cut"]),
    ...(scene.lines ?? []).map((_, i) => `lines[${i}]`),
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
