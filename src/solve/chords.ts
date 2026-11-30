import {
  type ChordEnd,
  type ChordsScene,
  chordsOf,
  figureOf,
  labelsOf,
  numbered,
} from "../kinds/chords.ts";
import { triangleCount } from "../kinds/chords-parts.ts";
import { int, type Problems } from "../read.ts";
import { noScene, type Proof, type Solver, solved } from "./proof.ts";
import { askOf, noGivens, sceneless } from "./question.ts";

/**
 * The questions of points on a circle and the chords between them, a number each. The kind finds
 * exactly which chords cross, and where three or more pass through one point (see
 * chords-parts.ts), so every count holds for the picture as drawn.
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
 *   no chords, since none is needed.
 * - `chords-missing`: how many more chords would join every two points.
 * - `arc`: how many degrees the arc marked "?" is, the other arcs between neighbouring points all
 *   marked, the whole circle 360.
 *
 * Every count is a count of the kind's lists — the pairs, the points where chords meet, the
 * triples of chords, the regions traced —, at most 28 chords and so at most 3276 triples tried.
 */
export type ChordsQuestion =
  | {
      ask:
        | "regions"
        | "crossing-points"
        | "crossing-pairs"
        | "triangles"
        | "triangle-regions"
        | "point-triangles"
        | "chords-missing"
        | "arc";
    }
  | { ask: "crossings-of"; chord: [ChordEnd, ChordEnd] }
  | { ask: "region-sides"; region: number };

const members = {
  regions: [],
  "crossing-points": [],
  "crossing-pairs": [],
  "crossings-of": ["chord"],
  triangles: [],
  "triangle-regions": [],
  "region-sides": ["region"],
  "point-triangles": [],
  "chords-missing": [],
  arc: [],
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

function check(question: unknown, givens: unknown, scene: ChordsScene | undefined): string[] {
  const problems: Problems = [];
  noGivens(givens, problems);
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  if (!scene) {
    sceneless(ask, "a scene of chords", problems);
    return problems;
  }
  const drawn = chordsOf(scene).length;
  if (ofChords.includes(ask) && drawn === 0)
    problems.push(`chords: ${ask} counts what chords do, and none is drawn`);
  if (ask === "point-triangles" && drawn > 0)
    problems.push("chords: point-triangles counts triangles of the points alone; draw no chords");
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

function solve(scene: ChordsScene | undefined, question: ChordsQuestion): Proof {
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
    case "point-triangles":
      return solved({ number: (n * (n - 1) * (n - 2)) / 6 }, reads);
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
export const chordsSolver: Solver<ChordsScene, ChordsQuestion, Record<string, never>> = {
  name: "chords",
  kinds: ["chords"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
