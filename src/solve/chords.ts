import {
  type ChordEnd,
  type ChordsScene,
  chordsOf,
  closedFigure,
  evenly,
  figureOf,
  labelsOf,
  numbered,
  stepsOf,
} from "../kinds/chords.ts";
import { triangleCount } from "../kinds/chords-parts.ts";
import { int, isObj, type Obj, only, type Problems } from "../read.ts";
import { alike, byCodeUnits, choicesOf, pick } from "./choice-scenes.ts";
import { noScene, type Offered, type Proof, type Solver, solved } from "./proof.ts";
import { askOf, flagOf, noGivens, sceneless } from "./question.ts";

/**
 * The questions of points on a circle and the chords between them, a number each, but for
 * `same-shape`, a letter. The kind finds exactly which chords cross, and where three or more pass
 * through one point (see chords-parts.ts), so every count holds for the picture as drawn.
 *
 * It takes no givens, and every question reads a scene, but for `different-shapes`.
 *
 * - `regions`: how many regions the chords cut the disc into; refused when the regions are
 *   numbered, for the numbers count them.
 * - `crossing-points`: at how many points inside the circle chords cross; where three chords
 *   meet, that is one point.
 * - `crossing-pairs`: how many pairs of chords cross inside the circle.
 * - `crossings-of`: how many of the other chords the chord `chord` crosses — two points, by label
 *   or by index from 0, as the scene gives a chord.
 * - `triangles`: how many triangles have all three sides along chords: three chords that meet two
 *   by two, inside the circle or at a point of it, and do not all pass through one point.
 * - `triangle-regions`: how many of the regions are triangles, three pieces of chords round them.
 * - `region-sides`: how many sides the region numbered `region` has, each piece of a chord and
 *   each arc of the circle round it one side.
 * - `point-triangles`: how many triangles have their three corners among the points; a scene with
 *   no chords, since none is needed. With `right` true, its only value, those alone with a right
 *   angle, which are those with two corners opposite each other: 12 evenly spaced points give 60,
 *   and 0 where no two points stand opposite. The points stand evenly or at steps.
 * - `point-rectangles`: how many rectangles have their four corners among the points, evenly
 *   spaced or at steps; a scene with no chords. Squares count, unless `squares` is false: 12
 *   evenly spaced points give 15, without squares 12.
 * - `different-shapes`: how many different figures have `corners` corners, 3 to 6, at evenly
 *   spaced points, when figures that fit on each other, turned or turned over, count once. With
 *   `sides` "two-equal", its only value and for three corners alone, only the triangles with at
 *   least two equal sides. The points are those of a scene with no chords, or the givens
 *   `{points}`, 3 to 20, in a task with no scene, as beads on a bracelet. Three corners at 8
 *   points give 5, four at 9 points 10. Refused: points not evenly spaced, more corners than
 *   points, a scene and givens both, or neither.
 * - `same-shape`: the letter of the one picture option whose figure fits on the scene's, turned or
 *   turned over. The scene and every option are scenes of chords of the same number of evenly
 *   spaced points, whose chords make one closed figure, its sides not crossing; no members. Not
 *   proved where no option fits or two do. Refused: any other chords, another number of points, two
 *   options that look the same.
 * - `chords-missing`: how many more chords would join every two points.
 * - `arc`: how many degrees the arc marked "?" is, the other arcs between neighbouring points all
 *   marked, the whole circle 360.
 *
 * Every count is a count of the kind's lists — the pairs, the points where chords meet, the
 * triples of chords, the regions traced —, at most 28 chords and so at most 3276 triples tried. A
 * figure of `different-shapes` and `same-shape` is the row of gaps between its corners, in points,
 * and two fit on each other when their rows are one, read from another corner or backwards.
 */
export type ChordsQuestion =
  | {
      ask:
        | "regions"
        | "crossing-points"
        | "crossing-pairs"
        | "triangles"
        | "triangle-regions"
        | "chords-missing"
        | "arc"
        | "same-shape";
    }
  | { ask: "point-triangles"; right?: true }
  | { ask: "point-rectangles"; squares?: boolean }
  | { ask: "different-shapes"; corners: 3; sides?: "two-equal" }
  | { ask: "different-shapes"; corners: 4 | 5 | 6 }
  | { ask: "crossings-of"; chord: [ChordEnd, ChordEnd] }
  | { ask: "region-sides"; region: number };

/** The givens of different-shapes where the task has no scene: how many points, 3 to 20. */
export type ChordsGivens = { points?: number };

const members = {
  regions: [],
  "crossing-points": [],
  "crossing-pairs": [],
  "crossings-of": ["chord"],
  triangles: [],
  "triangle-regions": [],
  "region-sides": ["region"],
  "point-triangles": ["right"],
  "chords-missing": [],
  arc: [],
  "point-rectangles": ["squares"],
  "different-shapes": ["corners", "sides"],
  "same-shape": [],
} as const;
type Ask = keyof typeof members;

/** The asks that count what chords do, and so need chords drawn. */
const ofChords: readonly Ask[] = [
  "regions",
  "crossing-points",
  "crossing-pairs",
  "crossings-of",
  "triangles",
  "triangle-regions",
  "region-sides",
];

/** indexOf finds a point a question names, by its label or its index, -1 for none. */
function indexOf(scene: ChordsScene, end: unknown): number {
  if (typeof end === "number" && Number.isInteger(end) && end >= 0 && end < scene.points)
    return end;
  if (typeof end === "string") return labelsOf(scene)?.indexOf(end) ?? -1;
  return -1;
}

/** chordAt finds the drawn chord a question names, -1 for none. */
function chordAt(scene: ChordsScene, chord: unknown, problems: Problems): number {
  if (!Array.isArray(chord) || chord.length !== 2) {
    problems.push('question.chord: must be two points, by label or index, as ["A", "C"]');
    return -1;
  }
  const ends = chord.map((e) => indexOf(scene, e));
  ends.forEach((e, k) => {
    if (e < 0) problems.push(`question.chord[${k}]: no point is ${JSON.stringify(chord[k])}`);
  });
  if (ends.some((e) => e < 0)) return -1;
  const [a, b] = [Math.min(ends[0]!, ends[1]!), Math.max(ends[0]!, ends[1]!)];
  const at = chordsOf(scene).findIndex((c) => c[0] === a && c[1] === b);
  if (at < 0) problems.push("question.chord: no such chord is drawn");
  return at;
}

/** The asks of the points alone, and what each counts, for the refusal of a scene with chords. */
const ofPoints: Partial<Record<Ask, string>> = {
  "point-triangles": "triangles",
  "point-rectangles": "rectangles",
  "different-shapes": "figures",
};

const mostCorners = 6;
const mostTold = 20;

/** checkShapes holds different-shapes to evenly spaced points, of a scene or of the givens. */
function checkShapes(
  q: Obj,
  givens: unknown,
  scene: ChordsScene | undefined,
  problems: Problems,
): void {
  const before = problems.length;
  int(q.corners, "question.corners", problems, 3, mostCorners);
  if (q.sides !== undefined) {
    if (q.sides !== "two-equal") problems.push('question.sides: must be "two-equal", or left out');
    else if (q.corners !== 3)
      problems.push("question.sides: tells the triangles with equal sides; only with corners 3");
  }
  const told = givens === undefined ? {} : givens;
  if (!isObj(told)) {
    problems.push("givens: must be an object");
    return;
  }
  only(told, ["points"], "givens", problems, "the givens of different-shapes");
  if (scene) {
    if (told.points !== undefined)
      problems.push("givens.points: the scene shows the points; leave it out");
    if (!evenly(scene)) problems.push("at: different-shapes reads points evenly spaced");
  } else if (told.points === undefined)
    problems.push(
      "scene: different-shapes reads the points of a scene of chords, or givens.points, and the task has neither",
    );
  else int(told.points, "givens.points", problems, 3, mostTold);
  const n = scene ? scene.points : (told.points as number);
  if (problems.length === before && (q.corners as number) > n)
    problems.push(`question.corners: at most ${n}, as many as the points`);
}

/** checkFigure holds a scene, or a choice at a path, to one closed figure at evenly spaced points. */
function checkFigure(s: ChordsScene, path: string, problems: Problems): void {
  if (!evenly(s)) problems.push(`${path}at: same-shape compares figures at evenly spaced points`);
  if (!closedFigure(s))
    problems.push(`${path}chords: must make one closed figure, its sides not crossing`);
}

function checkSame(scene: ChordsScene, offered: Offered | undefined, problems: Problems): void {
  checkFigure(scene, "", problems);
  const before = problems.length;
  const choices = choicesOf<ChordsScene>(
    offered,
    "same-shape",
    "chords",
    (choice, path) => {
      checkFigure(choice, `${path}.`, problems);
      if (choice.points !== scene.points)
        problems.push(`${path}.points: must be ${scene.points}, as in the scene`);
    },
    problems,
  );
  if (problems.length > before) return;
  const look = (s: ChordsScene) =>
    chordsOf(s)
      .map((c) => c.join("-"))
      .sort(byCodeUnits)
      .join(" ");
  alike(choices, look, problems);
}

function check(
  question: unknown,
  givens: unknown,
  scene: ChordsScene | undefined,
  offered?: Offered,
): string[] {
  const problems: Problems = [];
  const shapes = isObj(question) && question.ask === "different-shapes";
  if (!shapes) noGivens(givens, problems);
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  if (shapes) checkShapes(q, givens, scene, problems);
  if (!scene) {
    if (shapes) return problems;
    sceneless(ask, "a scene of chords", problems);
    return problems;
  }
  const drawn = chordsOf(scene).length;
  if (ofChords.includes(ask) && drawn === 0)
    problems.push(`chords: ${ask} counts what chords do, and none is drawn`);
  const counted = ofPoints[ask];
  if (counted && drawn > 0)
    problems.push(`chords: ${ask} counts ${counted} of the points alone; draw no chords`);
  if (q.right !== undefined && q.right !== true)
    problems.push("question.right: must be true, or left out");
  flagOf(q.squares, "question.squares", problems);
  if (ask === "same-shape") checkSame(scene, offered, problems);
  if (ask === "regions" && scene.numbers)
    problems.push("numbers: the numbers count the regions; ask about a region instead");
  if (ask === "region-sides") {
    if (!scene.numbers)
      problems.push("numbers: region-sides names a region by its number; number them");
    else int(q.region, "question.region", problems, 1, numbered(scene).length);
  }
  if (ask === "crossings-of" && problems.length === 0) chordAt(scene, q.chord, problems);
  if (ask === "triangle-regions" && drawn > 0) {
    const traced = numbered(scene).length;
    if (traced !== figureOf(scene).regions)
      problems.push("chords: the regions are too thin to trace; move the points apart");
  }
  if (ask === "arc") {
    const arcs = scene.arcs ?? [];
    const asked = arcs.filter((a) => a === "?").length;
    if (asked !== 1)
      problems.push(`arcs: arc reads the one arc marked "?", and there are ${asked}`);
    else if (arcs.some((a) => a === null))
      problems.push(
        `arcs[${arcs.indexOf(null)}]: arc adds up every other arc; mark each with its degrees`,
      );
  }
  return problems;
}

/** readsOf names what a count of chords reads: the points, where they stand, and the chords. */
function readsOf(scene: ChordsScene): string[] {
  return [
    "points",
    ...(scene.steps === undefined ? [] : ["steps", "at"]),
    ...(scene.all ? ["all"] : (scene.chords ?? []).map((_, i) => `chords[${i}]`)),
    ...(scene.meet ? ["meet"] : []),
  ];
}

/** rowOf is the row of gaps of a figure, one for all figures that fit on each other: the first of its readings from every corner, either way round. */
function rowOf(gaps: readonly number[]): string {
  const ways = [gaps, [...gaps].reverse()];
  const read = ways.flatMap((w) => w.map((_, i) => [...w.slice(i), ...w.slice(0, i)].join(",")));
  return read.sort(byCodeUnits)[0]!;
}

/**
 * shapesOf counts the different figures of so many corners at n evenly spaced points: it tries
 * every row of gaps that add up to n and opens with one of its largest, which every figure has.
 */
function shapesOf(n: number, corners: number, twoEqual: boolean): number {
  const found = new Set<string>();
  const add = (gaps: number[], left: number) => {
    if (gaps.length === corners - 1) {
      const row = [...gaps, left];
      if (left <= row[0]! && (!twoEqual || new Set(row).size < corners)) found.add(rowOf(row));
      return;
    }
    const most = Math.min(gaps[0] ?? n, left - (corners - 1 - gaps.length));
    for (let g = 1; g <= most; g++) add([...gaps, g], left - g);
  };
  add([], n);
  return found.size;
}

/** throughCentre are the lines through the centre that join two points, each by the step of its first end. */
function throughCentre(s: ChordsScene): number[] {
  const { m, at } = stepsOf(s);
  return at.filter((k) => 2 * k < m && at.some((o) => 2 * (o - k) === m));
}

function solve(
  scene: ChordsScene | undefined,
  question: ChordsQuestion,
  givens: ChordsGivens,
  offered?: Offered,
): Proof {
  if (question.ask === "different-shapes") {
    const twoEqual = "sides" in question && question.sides === "two-equal";
    const count = shapesOf(scene?.points ?? givens.points!, question.corners, twoEqual);
    return solved({ number: count }, scene ? readsOf(scene) : []);
  }
  if (!scene) return noScene;
  const reads = readsOf(scene);
  const f = figureOf(scene);
  const n = scene.points;
  switch (question.ask) {
    case "regions":
      return solved({ number: f.regions }, reads);
    case "crossing-points":
      return solved({ number: f.crossings.points.length }, reads);
    case "crossing-pairs":
      return solved({ number: f.crossings.pairs.length }, reads);
    case "crossings-of": {
      const at = chordAt(scene, question.chord, []);
      const count = f.crossings.pairs.filter((p) => p.includes(at)).length;
      return solved({ number: count }, reads);
    }
    case "triangles":
      return solved({ number: triangleCount(f.chords, f.crossings) }, reads);
    case "triangle-regions": {
      const three = numbered(scene).filter(
        (r) => r.sides.length === 3 && r.sides.every((side) => "chord" in side),
      ).length;
      return solved({ number: three }, [...reads, ...(scene.numbers ? ["numbers"] : [])]);
    }
    case "region-sides": {
      const region = numbered(scene)[question.region - 1]!;
      return solved({ number: region.sides.length }, [...reads, "numbers"]);
    }
    case "point-triangles": {
      const all = (n * (n - 1) * (n - 2)) / 6;
      // The longest side of a right-angled triangle goes through the centre.
      return solved(
        { number: question.right ? throughCentre(scene).length * (n - 2) : all },
        reads,
      );
    }
    case "point-rectangles": {
      const lines = throughCentre(scene);
      const { m } = stepsOf(scene);
      // Two lines through the centre are a rectangle's diagonals, and at right angles a square's.
      const pairs = lines.flatMap((a, i) => lines.slice(i + 1).map((b) => 4 * (b - a) === m));
      const count = question.squares === false ? pairs.filter((square) => !square) : pairs;
      return solved({ number: count.length }, reads);
    }
    case "same-shape": {
      const row = (s: ChordsScene) => rowOf(closedFigure(s)!);
      const choices = (offered?.choices ?? []) as ChordsScene[];
      return pick(choices, row(scene), row, reads, "a figure that fits on the one in the scene");
    }
    case "chords-missing":
      return solved({ number: (n * (n - 1)) / 2 - f.chords.length }, reads);
    default: {
      const arcs = scene.arcs!;
      const known = arcs.reduce<number>((s, a) => s + (typeof a === "number" ? a : 0), 0);
      const arcReads = arcs.map((_, i) => `arcs[${i}]`);
      return solved({ number: 360 - known }, [
        "points",
        ...(scene.steps === undefined ? [] : ["steps", "at"]),
        ...arcReads,
      ]);
    }
  }
}

/**
 * The facts of chords are the points and where they stand, each chord or that every two are
 * joined, that chords meet, the numbers of the regions and each arc marked with its degrees.
 */
function facts(scene: ChordsScene): string[] {
  return [
    ...readsOf(scene),
    ...(scene.numbers ? ["numbers"] : []),
    ...(scene.arcs ?? []).flatMap((a, i) => (typeof a === "number" ? [`arcs[${i}]`] : [])),
  ];
}

/** chordsSolver answers the questions of ChordsQuestion about points on a circle and chords. */
export const chordsSolver: Solver<ChordsScene, ChordsQuestion, ChordsGivens> = {
  name: "chords",
  kinds: ["chords"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
