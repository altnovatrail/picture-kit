import { type Cuboid, type CuboidsScene, edges } from "../kinds/blocks-cuboids.ts";
import type { Xyz } from "../kinds/blocks-parts.ts";
import { int, isObj, type Obj, only, type Problems } from "../read.ts";
import { type Proof, solved, unsolved } from "./proof.ts";
import { askOf, noGivens, refOf } from "./question.ts";

/** The givens of the questions about cuboids; volume, surface and fit-count take none. */
export type CuboidsGivens = {
  /** edge: the volume of the cuboid with the question mark, or its surface; one of the two. */
  volume?: number;
  surface?: number;
  /** count-painted: the edge of the small cubes, in the scene's unit, that the cuboid is sawn into. */
  cube?: number;
  /** count-painted, of a cube with no lengths: how many small cubes have so many painted faces. */
  known?: { faces: number; count: number };
};

/**
 * The questions about cuboids measured by their edges. A cuboid is named by of — its index or its
 * label —, left out when the scene has one. Each answer is worked out from the lengths by a formula,
 * so the size of the numbers costs nothing.
 *
 * - `volume`: the volume of the cuboid of, or with no of, of all of them together, in cubic units.
 * - `surface`: the area of all six faces of the cuboid of, in square units.
 * - `edge`: the length at the question mark, from givens.volume or givens.surface.
 * - `count-painted`: how many of the equal cubes that a painted cuboid is sawn into have exactly
 *   `faces` painted faces. The cubes are of edge givens.cube, which goes into every edge; a cube
 *   with no lengths takes givens.known in its place, and the answer is proved when every cube of up
 *   to 1000 small ones along an edge that fits it gives the same one.
 * - `fit-count`: how many cuboids like of fill the cuboid `in`, all turned one way and leaving no
 *   room, so that no more could fit; sizes that leave room are refused.
 */
export type CuboidsQuestion =
  | { ask: "volume" | "surface"; of?: number | string }
  | { ask: "edge" }
  | { ask: "count-painted"; faces: number; of?: number | string }
  | { ask: "fit-count"; of: number | string; in: number | string };

const cuboidsMembers = {
  volume: ["of"],
  surface: ["of"],
  edge: [],
  "count-painted": ["faces", "of"],
  "fit-count": ["of", "in"],
} as const;
type Ask = keyof typeof cuboidsMembers;

/** The most small cubes along an edge of a cube whose lengths are not told. */
const alongMost = 1000;
const givenMost = 1_000_000_000;

const volumeOf = ([w, d, h]: Xyz) => w * d * h;
const surfaceOf = ([w, d, h]: Xyz) => 2 * (w * d + d * h + w * h);

/** paintedCount is how many cubes of a painted cuboid, so many along each edge, have k painted faces. */
function paintedCount(along: Xyz, k: number): number {
  // Along one edge a cube lies between two others, at an end, or alone, with two outer faces there.
  const ways = along.map((n) => (n === 1 ? [0, 0, 1] : [n - 2, 2, 0]));
  let counts = [1];
  for (const way of ways) {
    const next: number[] = Array.from({ length: counts.length + 2 }, () => 0);
    counts.forEach((c, i) => {
      way.forEach((v, j) => {
        next[i + j]! += c * v;
      });
    });
    counts = next;
  }
  return counts[k] ?? 0;
}

/** cubesFitting are the counts of small cubes along an edge of a cube that known fits. */
function cubesFitting({ faces, count }: { faces: number; count: number }): number[] {
  return Array.from({ length: alongMost }, (_, i) => i + 1).filter(
    (n) => paintedCount([n, n, n], faces) === count,
  );
}

/** turnedInto is the way a cuboid is turned so that its edges go into another's, if there is one. */
function turnedInto([a, b, c]: Xyz, box: Xyz): Xyz | undefined {
  const turns: Xyz[] = [
    [a, b, c],
    [a, c, b],
    [b, a, c],
    [b, c, a],
    [c, a, b],
    [c, b, a],
  ];
  return turns.find((t) => t.every((v, k) => box[k]! % v === 0));
}

/** edgeFrom is the length of the asked edge that a volume or a surface gives; it may be no whole number. */
function edgeFrom(c: Cuboid, g: CuboidsGivens): number {
  const [a, b] = c.size.filter((_, k) => edges[k] !== c.ask) as [number, number];
  if (g.volume !== undefined) return g.volume / (a * b);
  return (g.surface! / 2 - a * b) / (a + b);
}

// --- the check --------------------------------------------------------------------------------

const labelsOf = (s: CuboidsScene) => s.cuboids.map((c) => c.label);

/** ofOf reads the cuboid a question names, or the one there is. */
function ofOf(q: Obj, s: CuboidsScene, problems: Problems): number | undefined {
  if (q.of !== undefined) return refOf(q.of, labelsOf(s), "cuboids", "question.of", problems);
  if (s.cuboids.length === 1) return 0;
  problems.push("question.of: the scene has several cuboids; name one");
  return undefined;
}

/** measured refuses a cuboid whose lengths are not all told. */
function measured(s: CuboidsScene, i: number, ask: Ask, problems: Problems): void {
  const c = s.cuboids[i]!;
  if (c.bare || c.ask)
    problems.push(
      `cuboids[${i}]: ${ask} reads all its lengths; leave ${c.bare ? "bare" : "ask"} out`,
    );
}

function checkEdge(givens: unknown, s: CuboidsScene, problems: Problems): void {
  const g: Obj = isObj(givens) ? givens : {};
  only(g, ["volume", "surface"], "givens", problems, "the givens of edge");
  const c = s.cuboids.find((one) => one.ask);
  if (!c) problems.push("cuboids: no edge shows a question mark; put ask on the one to find");
  if ((g.volume === undefined) === (g.surface === undefined))
    problems.push("givens: give the volume or the surface, one of the two");
  const before = problems.length;
  for (const m of ["volume", "surface"] as const)
    if (g[m] !== undefined) int(g[m], `givens.${m}`, problems, 1, givenMost);
  if (!c || problems.length > before) return;
  const got = edgeFrom(c, g as CuboidsGivens);
  const drawn = c.size[edges.indexOf(c.ask!)];
  if (problems.length === 0 && got !== drawn)
    problems.push(`givens: they make the ${c.ask} ${got}, and it is drawn ${drawn}`);
}

function checkKnown(known: unknown, problems: Problems): void {
  if (!isObj(known)) {
    problems.push('givens.known: must be a count of small cubes, as {"faces": 0, "count": 27}');
    return;
  }
  only(known, ["faces", "count"], "givens.known", problems, "a count of small cubes");
  const before = problems.length;
  const faces = int(known.faces, "givens.known.faces", problems, 0, 6);
  const count = int(known.count, "givens.known.count", problems, 1, givenMost);
  if (problems.length === before && cubesFitting({ faces, count }).length === 0)
    problems.push(`givens.known: no cube has ${count} small cubes with ${faces} painted faces`);
}

function checkPainted(q: Obj, givens: unknown, s: CuboidsScene, problems: Problems): void {
  int(q.faces, "question.faces", problems, 0, 6);
  const i = ofOf(q, s, problems);
  if (i === undefined) return;
  const c = s.cuboids[i]!;
  if (!c.painted) problems.push(`cuboids[${i}].painted: count-painted reads a painted cuboid`);
  const g: Obj = isObj(givens) ? givens : {};
  if (c.bare) {
    only(g, ["known"], "givens", problems, "the givens of a cube with no lengths");
    checkKnown(g.known, problems);
    return;
  }
  measured(s, i, "count-painted", problems);
  only(g, ["cube"], "givens", problems, "the givens of count-painted");
  const before = problems.length;
  const cube = int(g.cube, "givens.cube", problems, 1, alongMost);
  if (problems.length === before && c.size.some((v) => v % cube !== 0))
    problems.push(`givens.cube: ${cube} does not go into every edge, ${c.size.join(", ")}`);
}

function checkFit(q: Obj, s: CuboidsScene, problems: Problems): void {
  const of = refOf(q.of, labelsOf(s), "cuboids", "question.of", problems);
  const box = refOf(q.in, labelsOf(s), "cuboids", "question.in", problems);
  if (of === undefined || box === undefined) return;
  if (of === box) {
    problems.push("question.in: is the cuboid that fits; name the one it fits in");
    return;
  }
  const before = problems.length;
  measured(s, of, "fit-count", problems);
  measured(s, box, "fit-count", problems);
  if (problems.length > before) return;
  if (!turnedInto(s.cuboids[of]!.size, s.cuboids[box]!.size))
    problems.push(
      "question.in: turned one way, the cuboids leave room in it, so how many fit is not proved; make each edge go into one of its edges",
    );
}

export function checkCuboidsQuestion(
  question: unknown,
  givens: unknown,
  s: CuboidsScene,
): string[] {
  const problems: Problems = [];
  const read = askOf(question, cuboidsMembers, problems);
  if (!read) return problems;
  const { q, ask } = read;
  if (ask === "edge") checkEdge(givens, s, problems);
  else if (ask === "count-painted") checkPainted(q, givens, s, problems);
  else {
    noGivens(givens, problems);
    if (ask === "fit-count") checkFit(q, s, problems);
    else if (ask === "volume" && q.of === undefined)
      s.cuboids.forEach((_, i) => {
        measured(s, i, ask, problems);
      });
    else {
      const i = ofOf(q, s, problems);
      if (i !== undefined) measured(s, i, ask, problems);
    }
  }
  return problems;
}

// --- the answers ------------------------------------------------------------------------------

export function cuboidsFacts(s: CuboidsScene): string[] {
  return s.cuboids.map((_, i) => `cuboids[${i}]`);
}

/** solvePainted counts the small cubes, over every size that fits when the lengths are not told. */
function solvePainted(c: Cuboid, faces: number, g: CuboidsGivens, reads: string[]): Proof {
  if (!c.bare) {
    const along = c.size.map((v) => v / g.cube!) as Xyz;
    return solved({ number: paintedCount(along, faces) }, reads);
  }
  const counts = [
    ...new Set(cubesFitting(g.known!).map((n) => paintedCount([n, n, n], faces))),
  ].slice(0, 3);
  if (counts.length === 1) return solved({ number: counts[0]! }, reads);
  return unsolved(
    `${g.known!.count} small cubes with ${g.known!.faces} painted faces fit cubes of several sizes`,
    reads,
    counts.map((number) => ({ number })),
  );
}

export function solveCuboids(
  s: CuboidsScene,
  question: CuboidsQuestion,
  givens: CuboidsGivens | undefined,
): Proof {
  const all = cuboidsFacts(s);
  if (question.ask === "edge") {
    const i = s.cuboids.findIndex((c) => c.ask);
    return solved({ number: edgeFrom(s.cuboids[i]!, givens!) }, [all[i]!]);
  }
  const at = (ref: number | string) => refOf(ref, labelsOf(s), "cuboids", "", [])!;
  if (question.ask === "fit-count") {
    const [of, box] = [at(question.of), at(question.in)];
    const number = volumeOf(s.cuboids[box]!.size) / volumeOf(s.cuboids[of]!.size);
    return solved({ number }, [all[of]!, all[box]!]);
  }
  if (question.ask === "volume" && question.of === undefined)
    return solved({ number: s.cuboids.reduce((sum, c) => sum + volumeOf(c.size), 0) }, all);
  const i = question.of === undefined ? 0 : at(question.of);
  const c = s.cuboids[i]!;
  if (question.ask === "count-painted") return solvePainted(c, question.faces, givens!, [all[i]!]);
  const number = question.ask === "volume" ? volumeOf(c.size) : surfaceOf(c.size);
  return solved({ number }, [all[i]!]);
}
