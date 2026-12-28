import { type Cuboid, type CuboidsScene, edges, isCube } from "../kinds/blocks-cuboids.ts";
import type { Xyz } from "../kinds/blocks-parts.ts";
import { int, isObj, largestNumber, list, type Obj, oneOf, only, type Problems } from "../read.ts";
import { type Proof, several, solved, unsolved } from "./proof.ts";
import { askOf, noGivens, refOf } from "./question.ts";

/** The givens of the questions about cuboids; surface and fit-count take none. */
export type CuboidsGivens = {
  /** edge: the volume of the cuboid with the question mark, or its surface; one of volume, surface, as. */
  volume?: number;
  surface?: number;
  /** edge: another cuboid of the scene, its label or its index, that has the same volume. */
  as?: number | string;
  /**
   * volume of one cuboid: the two sides of the sheet that it is folded from, a tray with no lid, 1 to
   * 10 000 each and in either order, and the side of the square cut out of each corner of the sheet, 1
   * to 1000. Both or neither.
   */
  sheet?: [number, number];
  corner?: number;
  /** count-painted: the edge of the small cubes, in the scene's unit, that the cuboid is sawn into. */
  cube?: number;
  /**
   * count-painted and side-from-painted, of a cube with no lengths: known, how many small cubes have
   * so many painted faces, 0 to 6; or alike, two different numbers of painted faces, 0 to 3: as many
   * small cubes have the one as the other, and more than none. One of the two.
   */
  known?: { faces: number; count: number };
  alike?: [number, number];
};

/**
 * The questions about cuboids measured by their edges. A cuboid is named by of — its index or its
 * label —, left out when the scene has one. Each answer is a number, worked out from the lengths by a
 * formula, so the size of the numbers costs nothing. A cuboid with `ask` or `bare` has lengths that
 * are not told, and is refused but where a question names it below; one with a hole is read by volume
 * and surface alone.
 *
 * - `volume`: the volume of the cuboid of, or with no of, of all of them together, in cubic units, a
 *   hole taken off. With givens.sheet and givens.corner, of one cuboid that is a tray folded from the
 *   sheet: refused unless the sheet, less two corners along each side, makes the width and the depth
 *   drawn, either way round, and the corner the height, and refused for a cuboid with a hole.
 * - `surface`: the area of all six faces of the cuboid of, in square units; of one with a hole, its
 *   four walls counted and its two mouths not.
 * - `edge`: the length at the question mark, from givens.volume, from givens.surface or from
 *   givens.as, another cuboid that has the same volume, as when one is melted or built anew into the
 *   other. Refused when they do not make the length drawn. The scene holds that length for the drawing
 *   alone, so it is no fact of the picture, and a proof names the other two and the question mark.
 * - `count-painted`: how many of the equal cubes that a painted cuboid is sawn into have exactly
 *   `faces` painted faces, 0 to 6. The cubes are of edge givens.cube, which goes into every edge; a
 *   cube with no lengths takes givens.known or givens.alike in its place, and the answer is proved when
 *   every cube of up to 1000 small ones along an edge that fits it gives the same one. Refused when no
 *   cube fits it.
 * - `side-from-painted`: how large a painted cube with no lengths is, from givens.known or
 *   givens.alike: with `want` "side", how many small cubes stand along its edge, and with "cubes", how
 *   many it is sawn into. Tried are 1 to 1000 along an edge; refused when none fits, not proved when
 *   several do. The pairs of alike that a cube has are 0 and 1, 8 along an edge, and 0 and 3, and 1 and
 *   2, 4 along an edge.
 * - `fit-count`: how many cuboids like of fill the cuboid `in`, all turned one way and leaving no
 *   room, so that no more could fit. A cube may leave room: the answer is then how many go whole along
 *   each edge, multiplied, the most when each lies along the edges, as sawn from the cuboid or stacked
 *   in it, which the statement tells. Refused are a brick that is no cube and leaves room, and a cube
 *   longer than an edge.
 */
export type CuboidsQuestion =
  | { ask: "volume" | "surface"; of?: number | string }
  | { ask: "edge" }
  | { ask: "count-painted"; faces: number; of?: number | string }
  | { ask: "side-from-painted"; want: "side" | "cubes"; of?: number | string }
  | { ask: "fit-count"; of: number | string; in: number | string };

const cuboidsMembers = {
  volume: ["of"],
  surface: ["of"],
  edge: [],
  "count-painted": ["faces", "of"],
  "side-from-painted": ["want", "of"],
  "fit-count": ["of", "in"],
} as const;
type Ask = keyof typeof cuboidsMembers;

/** The most small cubes along an edge of a cube whose lengths are not told. */
const alongMost = 1000;
const givenMost = 1_000_000_000;

const boxOf = ([w, d, h]: Xyz) => w * d * h;

/** volumeOf is the volume of a cuboid, less its hole. */
function volumeOf({ size, hole }: Cuboid): number {
  if (!hole) return boxOf(size);
  return boxOf(size) - hole.size[0] * hole.size[1] * size[edges.indexOf(hole.through)]!;
}

/** surfaceOf is the area of a cuboid's six faces, with the walls of its hole and without its mouths. */
function surfaceOf({ size: [w, d, h], hole }: Cuboid): number {
  const faces = 2 * (w * d + d * h + w * h);
  if (!hole) return faces;
  const [a, b] = hole.size;
  return faces + 2 * (a + b) * [w, d, h][edges.indexOf(hole.through)]! - 2 * a * b;
}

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

type Told = Pick<CuboidsGivens, "known" | "alike">;

/** cubesFitting are the counts of small cubes along an edge of a cube that known or alike fits. */
function cubesFitting({ known, alike }: Told): number[] {
  const fits = (n: number) => {
    const count = (faces: number) => paintedCount([n, n, n], faces);
    if (known) return count(known.faces) === known.count;
    return count(alike![0]) > 0 && count(alike![0]) === count(alike![1]);
  };
  return Array.from({ length: alongMost }, (_, i) => i + 1).filter(fits);
}

/** toldIn words what known or alike tells of the small cubes. */
function toldIn({ known, alike }: Told): string {
  if (known) return `${known.count} small cubes with ${known.faces} painted faces`;
  return `as many small cubes with ${alike![0]} painted faces as with ${alike![1]}`;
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
function edgeFrom(c: Cuboid, g: { volume?: number; surface?: number }): number {
  const [a, b] = c.size.filter((_, k) => edges[k] !== c.ask) as [number, number];
  if (g.volume !== undefined) return g.volume / (a * b);
  return (g.surface! / 2 - a * b) / (a + b);
}

/** cubesInto is how many cubes of an edge go whole along each edge of a cuboid, multiplied. */
const cubesInto = (edge: number, box: Xyz): number =>
  boxOf(box.map((v) => Math.floor(v / edge)) as Xyz);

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

/** whole refuses a cuboid with a hole. */
function whole(s: CuboidsScene, i: number, ask: Ask | "a sheet", problems: Problems): void {
  if (s.cuboids[i]!.hole)
    problems.push(`cuboids[${i}].hole: ${ask} reads a cuboid with no hole; leave it out`);
}

const ways = ["volume", "surface", "as"] as const;

/** checkAs reads the cuboid with the same volume as the asked one, and gives that volume. */
function checkAs(as: unknown, asked: number, s: CuboidsScene, problems: Problems) {
  const i = refOf(as, labelsOf(s), "cuboids", "givens.as", problems);
  if (i === undefined) return undefined;
  if (i === asked) {
    problems.push("givens.as: is the cuboid with the question mark; name another");
    return undefined;
  }
  const before = problems.length;
  measured(s, i, "edge", problems);
  whole(s, i, "edge", problems);
  return problems.length > before ? undefined : volumeOf(s.cuboids[i]!);
}

function checkEdge(givens: unknown, s: CuboidsScene, problems: Problems): void {
  const g: Obj = isObj(givens) ? givens : {};
  only(g, ways, "givens", problems, "the givens of edge");
  const at = s.cuboids.findIndex((one) => one.ask);
  if (at < 0) problems.push("cuboids: no edge shows a question mark; put ask on the one to find");
  else whole(s, at, "edge", problems);
  if (ways.filter((m) => g[m] !== undefined).length !== 1)
    problems.push("givens: give one of volume, surface and as");
  const before = problems.length;
  for (const m of ["volume", "surface"] as const)
    if (g[m] !== undefined) int(g[m], `givens.${m}`, problems, 1, givenMost);
  const volume = g.as === undefined || at < 0 ? undefined : checkAs(g.as, at, s, problems);
  if (at < 0 || problems.length > before) return;
  const c = s.cuboids[at]!;
  const got = edgeFrom(c, volume === undefined ? (g as CuboidsGivens) : { volume });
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
  int(known.faces, "givens.known.faces", problems, 0, 6);
  int(known.count, "givens.known.count", problems, 1, givenMost);
}

function checkAlike(alike: unknown, problems: Problems): void {
  const before = problems.length;
  const two = list(alike, "givens.alike", problems, 2, 2);
  two.forEach((v, i) => {
    int(v, `givens.alike[${i}]`, problems, 0, 3);
  });
  if (problems.length === before && two[0] === two[1])
    problems.push("givens.alike: names one number of painted faces twice; give two");
}

/** checkTold reads what the statement tells of a painted cube with no lengths: known or alike. */
function checkTold(g: Obj, problems: Problems): void {
  only(g, ["known", "alike"], "givens", problems, "the givens of a cube with no lengths");
  if (g.known !== undefined && g.alike !== undefined) {
    problems.push("givens: give one of known and alike");
    return;
  }
  const before = problems.length;
  if (g.alike === undefined) checkKnown(g.known, problems);
  else checkAlike(g.alike, problems);
  if (problems.length === before && cubesFitting(g as Told).length === 0)
    problems.push(
      `givens.${g.alike === undefined ? "known" : "alike"}: no cube has ${toldIn(g as Told)}`,
    );
}

/** checkSide reads the painted cube with no lengths of side-from-painted. */
function checkSide(q: Obj, givens: unknown, s: CuboidsScene, problems: Problems): void {
  oneOf(q.want, ["side", "cubes"], "question.want", problems);
  const i = ofOf(q, s, problems);
  if (i !== undefined) {
    const c = s.cuboids[i]!;
    if (!c.painted) problems.push(`cuboids[${i}].painted: side-from-painted reads a painted cube`);
    if (!c.bare)
      problems.push(`cuboids[${i}].bare: its lengths tell its size; side-from-painted finds it`);
  }
  checkTold(isObj(givens) ? givens : {}, problems);
}

/** checkTray reads the sheet a cuboid is folded from, if volume is given one: it makes the tray drawn. */
function checkTray(q: Obj, givens: unknown, s: CuboidsScene, problems: Problems): void {
  if (givens === undefined) return;
  if (!isObj(givens)) {
    problems.push("givens: must be an object");
    return;
  }
  only(givens, ["sheet", "corner"], "givens", problems, "the givens of volume");
  if (givens.sheet === undefined && givens.corner === undefined) return;
  // A cuboid that the question names wrongly is told of once, where volume reads it.
  const i = ofOf(q, s, q.of === undefined ? problems : []);
  const before = problems.length;
  const sheet = list(givens.sheet, "givens.sheet", problems, 2, 2);
  sheet.forEach((v, k) => {
    int(v, `givens.sheet[${k}]`, problems, 1, largestNumber);
  });
  const corner = int(givens.corner, "givens.corner", problems, 1, alongMost);
  if (i === undefined || problems.length > before) return;
  whole(s, i, "a sheet", problems);
  const [w, d, h] = s.cuboids[i]!.size;
  const [a, b] = sheet.map((v) => (v as number) - 2 * corner) as [number, number];
  if (corner !== h || !((a === w && b === d) || (a === d && b === w)))
    problems.push(
      `givens.sheet: folds into a tray ${a} by ${b} and ${corner} high, and cuboids[${i}] is ${w} by ${d} and ${h} high`,
    );
}

function checkPainted(q: Obj, givens: unknown, s: CuboidsScene, problems: Problems): void {
  int(q.faces, "question.faces", problems, 0, 6);
  const i = ofOf(q, s, problems);
  if (i === undefined) return;
  const c = s.cuboids[i]!;
  if (!c.painted) problems.push(`cuboids[${i}].painted: count-painted reads a painted cuboid`);
  whole(s, i, "count-painted", problems);
  const g: Obj = isObj(givens) ? givens : {};
  if (c.bare) {
    checkTold(g, problems);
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
  whole(s, of, "fit-count", problems);
  whole(s, box, "fit-count", problems);
  if (problems.length > before) return;
  const [brick, room] = [s.cuboids[of]!, s.cuboids[box]!.size];
  if (isCube(brick)) {
    if (cubesInto(brick.size[0], room) === 0)
      problems.push("question.in: the cube is longer than one of its edges, so none fits");
  } else if (!turnedInto(brick.size, room))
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
  else if (ask === "side-from-painted") checkSide(q, givens, s, problems);
  else {
    if (ask === "volume") checkTray(q, givens, s, problems);
    else noGivens(givens, problems);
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

/**
 * factsOf are the facts of one cuboid: the whole of it, or, where it hides a length, every member but
 * the lengths not written, which only the drawing reads.
 */
function factsOf(c: Cuboid, i: number): string[] {
  const at = `cuboids[${i}]`;
  if (!c.ask && !c.bare) return [at];
  const lengths = edges.flatMap((e, k) => (c.bare || e === c.ask ? [] : [`${at}.size[${k}]`]));
  const members = Object.keys(c).filter((m) => m !== "size");
  return [...lengths, ...members.map((m) => `${at}.${m}`)];
}

export function cuboidsFacts(s: CuboidsScene): string[] {
  return s.cuboids.flatMap((c, i) => factsOf(c, i));
}

/** solvePainted counts the small cubes, over every size that fits when the lengths are not told. */
function solvePainted(c: Cuboid, faces: number, g: CuboidsGivens, reads: string[]): Proof {
  if (!c.bare) {
    const along = c.size.map((v) => v / g.cube!) as Xyz;
    return solved({ number: paintedCount(along, faces) }, reads);
  }
  const counts = [...new Set(cubesFitting(g).map((n) => paintedCount([n, n, n], faces)))].slice(
    0,
    3,
  );
  if (counts.length === 1) return solved({ number: counts[0]! }, reads);
  return unsolved(
    `${toldIn(g)} fit cubes of several sizes`,
    reads,
    counts.map((number) => ({ number })),
  );
}

/** solveSide finds the size of a painted cube from its small cubes, when one size fits. */
function solveSide(want: "side" | "cubes", g: CuboidsGivens, reads: string[]): Proof {
  const sizes = cubesFitting(g).map((n) => (want === "side" ? n : n ** 3));
  if (sizes.length === 1) return solved({ number: sizes[0]! }, reads);
  return several(sizes, `${toldIn(g)} fit cubes of several sizes`, reads);
}

export function solveCuboids(
  s: CuboidsScene,
  question: CuboidsQuestion,
  givens: CuboidsGivens | undefined,
): Proof {
  const read = (...at: number[]) => at.flatMap((i) => factsOf(s.cuboids[i]!, i));
  const at = (ref: number | string) => refOf(ref, labelsOf(s), "cuboids", "", [])!;
  if (question.ask === "edge") {
    const i = s.cuboids.findIndex((c) => c.ask);
    const c = s.cuboids[i]!;
    if (givens!.as === undefined) return solved({ number: edgeFrom(c, givens!) }, read(i));
    const as = at(givens!.as);
    const volume = volumeOf(s.cuboids[as]!);
    return solved({ number: edgeFrom(c, { volume }) }, read(i, as));
  }
  if (question.ask === "fit-count") {
    const [of, box] = [at(question.of), at(question.in)];
    const [brick, room] = [s.cuboids[of]!, s.cuboids[box]!.size];
    const number = isCube(brick) ? cubesInto(brick.size[0], room) : boxOf(room) / boxOf(brick.size);
    return solved({ number }, read(of, box));
  }
  if (question.ask === "volume" && question.of === undefined)
    return solved({ number: s.cuboids.reduce((sum, c) => sum + volumeOf(c), 0) }, cuboidsFacts(s));
  const i = question.of === undefined ? 0 : at(question.of);
  const c = s.cuboids[i]!;
  if (question.ask === "count-painted") return solvePainted(c, question.faces, givens!, read(i));
  if (question.ask === "side-from-painted") return solveSide(question.want, givens!, read(i));
  const number = question.ask === "volume" ? volumeOf(c) : surfaceOf(c);
  return solved({ number }, read(i));
}
