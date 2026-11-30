import { type Cube, type CubesScene, cubesOf, type Face, faces } from "../kinds/cubes.ts";
import { int, isObj, list, type Obj, only, type Problems } from "../read.ts";
import { noScene, type Proof, type Solver, solved } from "./proof.ts";
import { askOf, refOf } from "./question.ts";

/** A structure of a scene of cubes, by its index in structures or by its label. */
export type StructureRef = number | string;

/**
 * Where the statement says the cubes stand: "row", in the one row of the
 * picture; or the squares of the table the building stands on, each [x, y]
 * as a cube's at has them — x along a row from the left, y the row from the
 * back —, each holding at least one cube and none standing elsewhere.
 */
export type Ground = "row" | [number, number][];

/**
 * The questions about a building of cubes, a number each.
 *
 * - `how-many-cubes`: how many cubes the structure `of` holds, or every
 *   structure without it, the hidden cubes it must have included; the givens
 *   say where the cubes stand, `{"on": "row"}` or `{"on": [[0, 0], [1, 0]]}`.
 *   Every cube stands on the table or on a cube, as the statement says. The
 *   solver tries every building on that ground that the picture shows the
 *   same, face for face, and the question is refused unless all of them hold
 *   the same number of cubes: a place where a cube could hide unseen, or a
 *   hidden cube that holds nothing up, leaves the count open. A cube hidden
 *   under a cube in sight is proved, for that cube stands on it. The search
 *   tries at most 100 000 buildings, the heights of the squares together,
 *   and refuses a building that needs more.
 * - `cubes-to-complete`: how many cubes to add to the structure `of` to make
 *   a wall, one row of cubes all of one height: of the givens' length and
 *   height, `{"length": 3, "height": 3}`, or as high and as long as the
 *   structure `to`, a wall drawn beside it, which takes no givens. The
 *   building stands in one row, as the statement says, and fits in the wall.
 *
 * A structure's marks are facts no count reads, and its colours carry none.
 */
export type CubesQuestion =
  | { ask: "how-many-cubes"; of?: StructureRef }
  | { ask: "cubes-to-complete"; of?: StructureRef; to?: StructureRef };

/** The givens of a question of cubes: where the cubes stand, or the size of the wall. */
export type CubesGivens = { on?: Ground; length?: number; height?: number };

const members = {
  "how-many-cubes": ["of"],
  "cubes-to-complete": ["of", "to"],
} as const;

/** The highest place a cube may have, as the kind's check allows: coordinates from 0 to 9. */
const reach = 9;
const most = 100_000;

type Place = { x: number; y: number; z: number };

/**
 * trianglesOf names the two small triangles of the isometric grid that a
 * face of a cube covers, as the kind's drawing lays them; the triangle shows
 * the face of the cube nearest the eye, the one whose x + y + z is greatest.
 */
function trianglesOf(c: Place, face: Face): string[] {
  const u = 3 * (c.x - c.y);
  const v = c.x + c.y - 2 * c.z;
  if (face === "top") return [`${u - 1},${v - 1}`, `${u + 1},${v - 1}`];
  if (face === "front") return [`${u - 1},${v + 1}`, `${u - 2},${v}`];
  return [`${u + 1},${v + 1}`, `${u + 2},${v}`];
}

/**
 * pictureOf is what a building shows: each small triangle in sight and the
 * face of a cube it shows, top, front or right. Two buildings with the same
 * picture are drawn alike, but for their colours.
 */
export function pictureOf(cubes: readonly Place[]): Map<string, { face: Face; cube: number }> {
  const out = new Map<string, { face: Face; cube: number }>();
  const depth = (c: Place) => c.x + c.y + c.z;
  cubes.forEach((c, i) => {
    for (const face of faces)
      for (const t of trianglesOf(c, face)) {
        const was = out.get(t);
        if (was === undefined || depth(cubes[was.cube]!) < depth(c)) out.set(t, { face, cube: i });
      }
  });
  return out;
}

function samePicture(a: Map<string, { face: Face }>, b: Map<string, { face: Face }>): boolean {
  if (a.size !== b.size) return false;
  for (const [t, seen] of a) if (b.get(t)?.face !== seen.face) return false;
  return true;
}

const at = (c: Place) => `${c.x},${c.y},${c.z}`;

/** floating is the first cube that stands neither on the table nor on a cube, if one does. */
function floating(cubes: readonly Cube[]): number {
  const taken = new Set(cubes.map(at));
  return cubes.findIndex((c) => c.z > 0 && !taken.has(at({ ...c, z: c.z - 1 })));
}

/** squaresOf lists the squares a ground names for a structure; "row" is the row of its cubes. */
function squaresOf(cubes: readonly Cube[], on: Ground): [number, number][] {
  if (on !== "row") return on;
  const y = cubes[0]!.y;
  return Array.from({ length: reach + 1 }, (_, x) => [x, y] as [number, number]);
}

/**
 * counts lists the numbers of cubes of every building on the ground that
 * the picture shows as it shows the structure, each cube on the table or on
 * a cube; undefined when there are more than most buildings to try. Every
 * cube of such a building covers only triangles the structure covers, which
 * bounds the height of each square.
 */
function counts(cubes: readonly Cube[], on: Ground): number[] | undefined {
  const picture = pictureOf(cubes);
  const squares = squaresOf(cubes, on);
  const least = on === "row" ? 0 : 1;
  const inside = (p: Place) => faces.every((f) => trianglesOf(p, f).every((t) => picture.has(t)));
  const tops = squares.map(([x, y]) => {
    let h = 0;
    while (h <= reach && inside({ x, y, z: h })) h++;
    return h;
  });
  let ways = 1;
  for (const top of tops) {
    ways *= Math.max(0, top - least + 1);
    if (ways > most) return undefined;
  }
  const found = new Set<number>();
  const heights = tops.map(() => least);
  if (tops.some((top) => top < least)) return [];
  for (;;) {
    const building: Place[] = squares.flatMap(([x, y], i) =>
      Array.from({ length: heights[i]! }, (_, z) => ({ x, y, z })),
    );
    if (samePicture(pictureOf(building), picture)) found.add(building.length);
    let i = 0;
    while (i < heights.length && heights[i] === tops[i]) heights[i++] = least;
    if (i === heights.length) break;
    heights[i]! += 1;
  }
  return [...found].sort((a, b) => a - b);
}

function checkGround(
  on: unknown,
  cubes: readonly Cube[] | undefined,
  path: string,
  problems: Problems,
): void {
  if (on === "row") {
    if (cubes && new Set(cubes.map((c) => c.y)).size > 1)
      problems.push(`${path}: the cubes stand in more than one row, not "row"`);
    return;
  }
  if (!Array.isArray(on)) {
    problems.push(
      `${path}: must be "row", or the squares the building stands on, as [[0, 0], [1, 0]]`,
    );
    return;
  }
  const before = problems.length;
  const named = new Set<string>();
  list(on, path, problems, 1, 20).forEach((sq, i) => {
    const p = `${path}[${i}]`;
    if (!Array.isArray(sq) || sq.length !== 2) {
      problems.push(`${p}: must be [x, y], a square of the table as a cube's at has it`);
      return;
    }
    const x = int(sq[0], `${p}[0]`, problems, 0, reach);
    const y = int(sq[1], `${p}[1]`, problems, 0, reach);
    if (named.has(`${x},${y}`)) problems.push(`${p}: is named already`);
    named.add(`${x},${y}`);
  });
  if (!cubes || problems.length > before) return;
  const used = new Set(cubes.map((c) => `${c.x},${c.y}`));
  for (const sq of used)
    if (!named.has(sq)) problems.push(`${path}: a cube stands on [${sq}], which it does not name`);
  for (const sq of named) if (!used.has(sq)) problems.push(`${path}: no cube stands on [${sq}]`);
}

type Read = { index: number; cubes: Cube[] };

const labelsOf = (scene: CubesScene) => scene.structures.map((st) => st.label);
const shapeOf = (scene: CubesScene, i: number) =>
  `structures[${i}].${scene.structures[i]!.heights ? "heights" : "cubes"}`;

/** builtOf is the structure a question names, or every structure; undefined for a bad reference. */
function builtOf(scene: CubesScene, ref: unknown, problems: Problems): Read[] | undefined {
  if (ref === undefined)
    return scene.structures.map((st, index) => ({ index, cubes: cubesOf(st) }));
  const index = refOf(ref, labelsOf(scene), "structures", "question.of", problems);
  return index === undefined ? undefined : [{ index, cubes: cubesOf(scene.structures[index]!) }];
}

/** wall reads a structure as a wall: one row of cubes, every place filled to one height. */
function wallOf(cubes: readonly Cube[]): { length: number; height: number } | undefined {
  if (new Set(cubes.map((c) => c.y)).size > 1) return undefined;
  const xs = cubes.map((c) => c.x);
  const length = Math.max(...xs) - Math.min(...xs) + 1;
  const height = Math.max(...cubes.map((c) => c.z)) + 1;
  return cubes.length === length * height ? { length, height } : undefined;
}

function checkHowMany(scene: CubesScene, q: Obj, givens: Obj, problems: Problems): void {
  const read = builtOf(scene, q.of, problems);
  if (!read) return;
  for (const { index, cubes } of read) {
    const path = `structures[${index}]`;
    const off = floating(cubes);
    if (off >= 0) {
      const c = cubes[off]!;
      problems.push(
        `${path}: the cube at [${c.x}, ${c.y}, ${c.z}] stands on no cube; the count holds each cube on the table or on a cube`,
      );
      continue;
    }
    const before = problems.length;
    checkGround(givens.on, cubes, "givens.on", problems);
    if (problems.length > before) continue;
    const found = counts(cubes, givens.on as Ground);
    if (found === undefined)
      problems.push(
        `${path}: on that ground the picture leaves more than ${most} buildings to try; name fewer squares, or build it lower`,
      );
    else if (found.length > 1)
      problems.push(
        `${path}: a cube could hide there, or a hidden one be missing: on that ground the picture shows ${found.join(" or ")} cubes alike; build it so that every place is in sight, or a hidden cube holds one up`,
      );
  }
}

function checkComplete(scene: CubesScene, q: Obj, givens: Obj | undefined, problems: Problems) {
  const labels = labelsOf(scene);
  const to =
    q.to === undefined ? undefined : refOf(q.to, labels, "structures", "question.to", problems);
  let of: number | undefined;
  if (q.of !== undefined) of = refOf(q.of, labels, "structures", "question.of", problems);
  else {
    const rest = scene.structures.map((_, i) => i).filter((i) => i !== to);
    if (rest.length === 1) of = rest[0];
    else problems.push("question.of: name the structure to complete");
  }
  if (q.to !== undefined && to === undefined) return;
  if (of === undefined) return;
  if (of === to) problems.push("question.to: is the structure to complete itself");
  const cubes = cubesOf(scene.structures[of]!);
  if (new Set(cubes.map((c) => c.y)).size > 1)
    problems.push(`structures[${of}]: stands on more than one row; a wall is one row of cubes`);
  let size: { length: number; height: number } | undefined;
  if (to !== undefined) {
    if (givens !== undefined)
      problems.push("givens: the wall drawn as question.to gives its size; give no givens");
    size = wallOf(cubesOf(scene.structures[to]!));
    if (!size)
      problems.push(
        `structures[${to}]: is no wall: one row of cubes, every place filled to one height`,
      );
  } else {
    const g = givens ?? {};
    const length = int(g.length, "givens.length", problems, 1, reach + 1);
    const height = int(g.height, "givens.height", problems, 1, reach + 1);
    size = { length, height };
  }
  if (!size || problems.length > 0) return;
  const xs = cubes.map((c) => c.x);
  if (Math.max(...xs) - Math.min(...xs) + 1 > size.length)
    problems.push(`structures[${of}]: is longer than the wall, ${size.length} cubes`);
  if (Math.max(...cubes.map((c) => c.z)) + 1 > size.height)
    problems.push(`structures[${of}]: is higher than the wall, ${size.height} cubes`);
}

function check(question: unknown, givens: unknown, scene: CubesScene | undefined): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  if (givens !== undefined && !isObj(givens)) {
    problems.push("givens: must be an object");
    return problems;
  }
  const g = isObj(givens) ? givens : undefined;
  if (!read) return problems;
  const { q, ask } = read;
  if (ask === "how-many-cubes") {
    if (g) only(g, ["on"], "givens", problems, "the givens of how-many-cubes");
    if (g?.on === undefined)
      problems.push(
        'givens.on: say where the cubes stand, "row" or the squares of the table, as the statement does',
      );
    else if (!scene) checkGround(g.on, undefined, "givens.on", problems);
    if (scene && problems.length === 0) checkHowMany(scene, q, g!, problems);
    return problems;
  }
  if (g) only(g, ["length", "height"], "givens", problems, "the givens of cubes-to-complete");
  if (scene && problems.length === 0) checkComplete(scene, q, g, problems);
  return problems;
}

function solve(
  scene: CubesScene | undefined,
  question: CubesQuestion,
  givens: CubesGivens = {},
): Proof {
  if (!scene) return noScene;
  const labels = labelsOf(scene);
  const index = (ref: StructureRef) => (typeof ref === "number" ? ref : labels.indexOf(ref));
  if (question.ask === "how-many-cubes") {
    const read =
      question.of === undefined ? scene.structures.map((_, i) => i) : [index(question.of)];
    const total = read.reduce((sum, i) => sum + cubesOf(scene.structures[i]!).length, 0);
    return solved(
      { number: total },
      read.map((i) => shapeOf(scene, i)),
    );
  }
  const to = question.to === undefined ? undefined : index(question.to);
  const of =
    question.of === undefined ? scene.structures.findIndex((_, i) => i !== to) : index(question.of);
  const size = to === undefined ? givens : wallOf(cubesOf(scene.structures[to]!))!;
  const reads = [shapeOf(scene, of), ...(to === undefined ? [] : [shapeOf(scene, to)])];
  const have = cubesOf(scene.structures[of]!).length;
  return solved({ number: size.length! * size.height! - have }, reads);
}

/** The facts of a building are the cubes of each structure and the marks on their faces. */
function facts(scene: CubesScene): string[] {
  return scene.structures.flatMap((st, i) => [
    shapeOf(scene, i),
    ...(st.marks ?? []).map((_, j) => `structures[${i}].marks[${j}]`),
  ]);
}

/** cubesSolver counts the cubes of a building: the questions of CubesQuestion. */
export const cubesSolver: Solver<CubesScene, CubesQuestion, CubesGivens> = {
  name: "cubes",
  kinds: ["cubes"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
