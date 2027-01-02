import { type Block, type BlocksScene, inBox, isCuboids, type Pips } from "../kinds/blocks.ts";
import type { CuboidsScene } from "../kinds/blocks-cuboids.ts";
import {
  cellKey,
  pictureOfBlocks,
  readable,
  shownOf,
  sizeOf,
  unitsOf,
  type View,
  viewKey,
  viewOf,
  views,
  wholly,
  type Xyz,
} from "../kinds/blocks-parts.ts";
import { beside, faces, openFaces, type Place } from "../kinds/cubes.ts";
import { real } from "../kinds/die.ts";
import { int, type Obj, oneOf, type Problems } from "../read.ts";
import {
  type CuboidsGivens,
  type CuboidsQuestion,
  checkCuboidsQuestion,
  cuboidsFacts,
  solveCuboids,
} from "./blocks-cuboids.ts";
import { alike, choicesOf, pick, shows } from "./choice-scenes.ts";
import { noScene, type Offered, type Proof, type Solver, solved, unsolved } from "./proof.ts";
import { askOf, flagOf, noGivens, refOf, sceneless } from "./question.ts";

/**
 * The questions about cuboid blocks: on a table, in a box or in the corner of
 * a room. The blocks stand as the picture shows them; each shows two of its
 * three faces in sight whole, which tells its size, and is ruled into cubes
 * of side 1 or stands in a ruled box or room, which tells its units.
 *
 * - `volume`: how many cubes of side 1 the blocks fill together, a number.
 * - `surface`: how many squares of side 1 cover the solid the blocks make,
 *   glued where they touch, its bottom too, a number.
 * - `count-painted`: how many of the cubes of side 1 that the painted blocks
 *   are sawn into have exactly `faces` painted faces, a number; each block
 *   is ruled into its cubes and painted on the faces it says, and its
 *   inside is plain.
 * - `fill-count`: how many cubes of side 1 fill the box up to its top with
 *   the blocks in it, a number.
 * - `fit-count`: how many blocks of the size of the block `of`, which lies
 *   beside the box, fit in the box at most, turned any way along its sides,
 *   with the blocks in it left where they are, a number.
 * - `view-count`: how many squares the view of the blocks from `from`,
 *   "front", "right" or "top", shows, a number.
 * - `view`: which picture option, a scene of blocks shown from `from`, is
 *   the view of the blocks from there, its letter; two options with one view
 *   are refused.
 * - `pips-seen`: how many pips the dice show in all, a number.
 * - `pips-hidden`: how many pips lie on the faces of the dice not in sight,
 *   a number: a die's six faces hold 21 pips.
 * - `stack-hidden`: how many pips lie on the tops and the bottoms of the
 *   dice of one tower, but for the top of the tower, a number: 7 for each
 *   die less the pips on top. The bottom of the lowest die, on the table, is
 *   counted, and the sides are not. The scene is 2 to 8 dice, one on
 *   another, at [x, y, 0], [x, y, 1] and so on, in any order, and every one
 *   is read. Refused are a block that is no die, a die beside the tower, a
 *   box, a room, and a tower whose top die is the mirror image of a standard
 *   die, which the kind draws all the same.
 * - `dice-outside`: the largest or the smallest sum, as `want` says, "largest" or "smallest", of the
 *   dots on the faces of glued dice that touch no other die, a number. The scene stands for the dice:
 *   2 to 12 cubes of side 1 that hold together face to face, each a block with at least one face
 *   whole in sight, or several in one larger block ruled into its `cubes` — so eight dice in a cube
 *   are one block of size [2, 2, 2], since a cube out of sight is refused by the kind. Each cube is a
 *   standard die with no dots drawn, whose opposite faces make 7, turned any of its 24 ways whatever
 *   the others do. `table` true leaves out the faces that lie on the table. Refused are a `die`,
 *   a painted block, a box and a room.
 *
 * fit-count tries the ways to lay the blocks, square by square of the box,
 * up to 2 000 000 steps, and stops at once when it lays as many as the room
 * left lets: the free cubes divided by the block's, and the bound of marked
 * cubes, which is exact for a block that is a cube; a search that stops
 * short has no proof.
 *
 * A scene of cuboids, measured by the lengths on their edges, is asked by the questions of
 * CuboidsQuestion.
 */
export type BlocksQuestion = RuledQuestion | CuboidsQuestion;
type RuledQuestion =
  | {
      ask: "volume" | "surface" | "fill-count" | "pips-seen" | "pips-hidden" | "stack-hidden";
    }
  | { ask: "count-painted"; faces: number }
  | { ask: "fit-count"; of: number | string }
  | { ask: "view-count" | "view"; from: View }
  | { ask: "dice-outside"; want: "largest" | "smallest"; table?: boolean };

/** The givens are those of a scene of cuboids; a scene of blocks takes none. */
export type BlocksGivens = CuboidsGivens | undefined;

const members = {
  volume: [],
  surface: [],
  "count-painted": ["faces"],
  "fill-count": [],
  "fit-count": ["of"],
  "view-count": ["from"],
  view: ["from"],
  "pips-seen": [],
  "pips-hidden": [],
  "stack-hidden": [],
  "dice-outside": ["want", "table"],
  edge: [],
  "side-from-painted": [],
  "shortest-surface": [],
} as const;
type Ask = keyof typeof members;

/** The most steps of the search that lays blocks in a box. */
const bound = 2_000_000;

// --- the check --------------------------------------------------------------------------------

/** checkSizes refuses a block whose size the picture does not tell, or whose units it does not show. */
function checkSizes(ask: Ask, scene: BlocksScene, problems: Problems): void {
  const shown = shownOf(scene.blocks, pictureOfBlocks(scene.blocks));
  const ruled = scene.box !== undefined || scene.room !== undefined;
  scene.blocks.forEach((b, i) => {
    if (!readable(shown[i]!))
      problems.push(
        `blocks[${i}]: ${ask} reads its size, and it shows fewer than two of its faces whole`,
      );
    if (!b.cubes && !ruled)
      problems.push(
        `blocks[${i}].cubes: ${ask} reads its size in cubes of side 1; rule it into cubes, or stand it in a box or a room`,
      );
  });
}

/** topOf is the highest block of a tower. */
const topOf = (scene: BlocksScene): Block =>
  scene.blocks.reduce((high, b) => (b.at[2] > high.at[2] ? b : high), scene.blocks[0]!);

/** checkTower holds stack-hidden to one tower of dice whose top a standard die shows. */
function checkTower(scene: BlocksScene, problems: Problems): void {
  for (const shell of ["box", "room"] as const)
    if (scene[shell])
      problems.push(`${shell}: stack-hidden reads a tower on a table; leave it out`);
  const n = scene.blocks.length;
  if (n < 2 || n > 8) problems.push(`blocks: stack-hidden reads a tower of 2 to 8 dice, not ${n}`);
  const [x, y] = scene.blocks[0]!.at;
  scene.blocks.forEach((b, i) => {
    if (b.at[0] !== x || b.at[1] !== y)
      problems.push(`blocks[${i}]: stands beside the tower of blocks[0]; stack them all in one`);
  });
  if (problems.length > 0) return;
  // Nothing stands before the top die, so the kind's check has made it show its three faces.
  const top = topOf(scene);
  const pips = top.die as Required<Pips>;
  if (!real(pips.top, pips.front, pips.right))
    problems.push(
      `blocks[${scene.blocks.indexOf(top)}].die: the mirror image of a standard die, whose 1, 2 and 3 run anticlockwise round their corner; swap front and right`,
    );
}

/** The most dice whose dots outside are asked. */
const mostDice = 12;

/** checkGlued holds dice-outside to dice with no dots drawn, in sight and glued into one. */
function checkGlued(scene: BlocksScene, problems: Problems): void {
  for (const shell of ["box", "room"] as const)
    if (scene[shell]) problems.push(`${shell}: dice-outside reads dice on a table; leave it out`);
  const shown = shownOf(scene.blocks, pictureOfBlocks(scene.blocks));
  scene.blocks.forEach((b, i) => {
    const path = `blocks[${i}]`;
    const one = sizeOf(b).every((v) => v === 1);
    if (b.die) problems.push(`${path}.die: dice-outside turns each die itself; leave its dots out`);
    if (b.painted) problems.push(`${path}.painted: dice-outside reads dice; leave the paint out`);
    if (!one && !b.cubes)
      problems.push(`${path}.cubes: dice-outside reads a larger block as dice; rule it into cubes`);
    if (one ? !faces.some((f) => wholly(shown[i]!, f)) : !readable(shown[i]!))
      problems.push(
        `${path}: dice-outside reads it in the picture, and it shows ${one ? "no face" : "fewer than two of its faces"} whole`,
      );
  });
  const cubes = scene.blocks.flatMap((b) => unitsOf(b));
  if (cubes.length < 2 || cubes.length > mostDice)
    problems.push(`blocks: dice-outside reads 2 to ${mostDice} dice, not ${cubes.length}`);
  else if (!joined(cubes))
    problems.push("blocks: the dice do not hold together; glue face to face");
}

/** joined tells whether cubes hold together face to face. */
function joined(cubes: readonly Place[]): boolean {
  const left = new Map(cubes.map((c) => [cellKey(c), c]));
  const queue = [cubes[0]!];
  left.delete(cellKey(cubes[0]!));
  while (queue.length > 0) {
    const { x, y, z } = queue.pop()!;
    for (const [dx, dy, dz] of beside) {
      const key = cellKey({ x: x + dx, y: y + dy, z: z + dz });
      const next = left.get(key);
      if (!next) continue;
      left.delete(key);
      queue.push(next);
    }
  }
  return left.size === 0;
}

function checkScene(
  ask: Ask,
  q: Record<string, unknown>,
  scene: BlocksScene,
  problems: Problems,
): void {
  if (ask === "edge" || ask === "side-from-painted" || ask === "shortest-surface") {
    problems.push(
      `scene: ${ask} reads cuboids measured by their edges, and the scene draws blocks`,
    );
    return;
  }
  if ((scene.show ?? "picture") !== "picture")
    problems.push(`show: ${ask} reads the picture of the blocks, not a view`);
  if (ask === "dice-outside") {
    oneOf(q.want, ["largest", "smallest"], "question.want", problems);
    flagOf(q.table, "question.table", problems);
    checkGlued(scene, problems);
    return;
  }
  const dice = scene.blocks.filter((b) => b.die).length;
  if (ask === "pips-seen" || ask === "pips-hidden" || ask === "stack-hidden") {
    scene.blocks.forEach((b, i) => {
      if (!b.die) problems.push(`blocks[${i}]: ${ask} reads dice, and this block is none`);
    });
    if (ask === "stack-hidden") checkTower(scene, problems);
    return;
  }
  if (dice > 0) problems.push(`blocks: ${ask} reads no pips; leave the dice out`);
  if (ask === "count-painted") {
    int(q.faces, "question.faces", problems, 0, 6);
    scene.blocks.forEach((b, i) => {
      if (!b.painted || !b.cubes)
        problems.push(
          `blocks[${i}]: count-painted reads blocks painted and ruled into the cubes they are sawn into`,
        );
    });
  }
  if ((ask === "fill-count" || ask === "fit-count") && !scene.box)
    problems.push(`box: ${ask} reads a box, and the scene has none`);
  if (ask === "fill-count" && scene.box)
    scene.blocks.forEach((b, i) => {
      if (!inBox(b, scene.box!))
        problems.push(`blocks[${i}]: fill-count reads the blocks in the box`);
    });
  if (ask === "fit-count" && scene.box) {
    const labels = scene.blocks.map((b) => b.label);
    const of = refOf(q.of, labels, "blocks", "question.of", problems);
    scene.blocks.forEach((b, i) => {
      const beside = !inBox(b, scene.box!);
      if (i === of && !beside) problems.push("question.of: the block to fit lies beside the box");
      if (i !== of && beside)
        problems.push(`blocks[${i}]: fit-count reads one block beside the box`);
      if (i === of && !b.cubes)
        problems.push(
          `blocks[${i}].cubes: fit-count reads the size of the block to fit; rule it into cubes`,
        );
    });
  }
  if (ask === "view" || ask === "view-count") oneOf(q.from, views, "question.from", problems);
  if (problems.length === 0) checkSizes(ask, scene, problems);
}

function check(
  question: unknown,
  givens: unknown,
  scene: BlocksScene | CuboidsScene | undefined,
  offered?: Offered,
): string[] {
  if (scene && isCuboids(scene)) return checkCuboidsQuestion(question, givens, scene);
  const problems: Problems = [];
  noGivens(givens, problems);
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  if (!scene) {
    sceneless(ask, "a scene of blocks", problems);
    return problems;
  }
  checkScene(ask, q, scene, problems);
  if (ask === "view" && problems.length === 0) {
    const from = q.from as View;
    const choices = choicesOf<Obj>(
      offered,
      ask,
      "blocks",
      (o, path) => shows(o, path, from, "picture", problems),
      problems,
    );
    if (problems.length === 0)
      alike(choices, (o) => viewKey(viewOf((o as unknown as BlocksScene).blocks, from)), problems);
  }
  return problems;
}

// --- the answers ------------------------------------------------------------------------------

/** surfaceOf counts the faces of the cubes of side 1 that no other cube touches. */
function surfaceOf(blocks: readonly Block[]): number {
  return openFaces(blocks.flatMap((b) => unitsOf(b))).reduce((sum, v) => sum + v, 0);
}

/** turnsOfDie are the 24 ways a standard die lies, its pips on the sides in the order of beside. */
const turnsOfDie: readonly number[][] = (() => {
  const all: number[][] = [];
  const queue = [[3, 4, 2, 5, 1, 6]];
  while (queue.length > 0) {
    const [a, b, c, d, e, f] = queue.pop()! as [number, number, number, number, number, number];
    if (all.some((t) => t[0] === a && t[2] === c)) continue;
    all.push([a, b, c, d, e, f]);
    // A quarter turn about the upright edge, and one about the edge from left to right.
    queue.push([c, d, b, a, e, f], [a, b, e, f, d, c]);
  }
  return all;
})();

/** diceOutside is the best sum of the dots on the faces that glue does not cover, each die turned by itself. */
function diceOutside(scene: BlocksScene, want: "largest" | "smallest", table: boolean): number {
  const cubes = scene.blocks.flatMap((b) => unitsOf(b));
  const taken = new Set(cubes.map((c) => cellKey(c)));
  const best = want === "largest" ? Math.max : Math.min;
  return cubes.reduce((sum, { x, y, z }) => {
    const open = beside.map(
      ([dx, dy, dz]) =>
        !taken.has(cellKey({ x: x + dx, y: y + dy, z: z + dz })) && !(table && z + dz < 0),
    );
    const sums = turnsOfDie.map((t) => t.reduce((dots, v, k) => dots + (open[k] ? v : 0), 0));
    return sum + best(...sums);
  }, 0);
}

/** paintedOn counts how many painted faces each cube of side 1 of a painted block has. */
function paintedOn(b: Block): number[] {
  const [x0, y0, z0] = b.at;
  const [w, d, h] = sizeOf(b);
  const on = new Set(b.painted ?? []);
  return unitsOf(b).map(
    (c) =>
      [
        on.has("left") && c.x === x0,
        on.has("right") && c.x === x0 + w - 1,
        on.has("back") && c.y === y0,
        on.has("front") && c.y === y0 + d - 1,
        on.has("bottom") && c.z === z0,
        on.has("top") && c.z === z0 + h - 1,
      ].filter((v) => v).length,
  );
}

/** turnsOf are the sizes of a block turned every way along the sides of a box. */
function turnsOf(size: Xyz): Xyz[] {
  const [a, b, c] = size;
  const all: Xyz[] = [
    [a, b, c],
    [a, c, b],
    [b, a, c],
    [b, c, a],
    [c, a, b],
    [c, b, a],
  ];
  return all.filter((t, i) => all.findIndex((u) => String(u) === String(t)) === i);
}

/**
 * marked bounds the blocks of a size that fit in the free squares of a box.
 * Mark the free squares whose places along x, y and z, counted from 0, leave
 * chosen remainders when divided by the block's shortest side a: any a
 * squares in a row hold one marked place, so the block, turned any way,
 * covers at least ⌊b / a⌋ · ⌊c / a⌋ marked squares, b and c its other sides,
 * and no more blocks fit than the marked squares make room for. The least
 * bound over every choice of remainders is taken.
 */
function marked(box: Xyz, free: readonly boolean[], size: Xyz): number {
  const [a, b, c] = [...size].sort((p, q) => p - q) as Xyz;
  const [W, D] = box;
  const counts: number[] = Array.from({ length: a * a * a }, () => 0);
  free.forEach((open, k) => {
    if (!open) return;
    const [x, y, z] = [k % W, Math.floor(k / W) % D, Math.floor(k / (W * D))];
    counts[((x % a) * a + (y % a)) * a + (z % a)]!++;
  });
  return Math.floor(Math.min(...counts) / (Math.floor(b / a) * Math.floor(c / a)));
}

/**
 * fitIn finds the most blocks of a size that fit in the free squares of a
 * box: square by square, from the bottom, the back and the left, a block is
 * laid with its corner there, turned each way, or the square is left empty.
 * It gives undefined when the search passes its bound.
 */
function fitIn(box: Xyz, taken: ReadonlySet<string>, size: Xyz): number | undefined {
  const [W, D, H] = box;
  const free: boolean[] = [];
  for (let z = 0; z < H; z++)
    for (let y = 0; y < D; y++) for (let x = 0; x < W; x++) free.push(!taken.has(`${x},${y},${z}`));
  const index = (x: number, y: number, z: number) => (z * D + y) * W + x;
  const volume = size[0] * size[1] * size[2];
  const turns = turnsOf(size);
  let left = free.filter((v) => v).length;
  const most = Math.min(Math.floor(left / volume), marked(box, free, size));
  let best = 0;
  let steps = 0;
  const fits = (k: number, [w, d, h]: Xyz): number[] | undefined => {
    const [x, y, z] = [k % W, Math.floor(k / W) % D, Math.floor(k / (W * D))];
    if (x + w > W || y + d > D || z + h > H) return undefined;
    const cells: number[] = [];
    for (let c = z; c < z + h; c++)
      for (let b = y; b < y + d; b++)
        for (let a = x; a < x + w; a++) {
          if (!free[index(a, b, c)]) return undefined;
          cells.push(index(a, b, c));
        }
    return cells;
  };
  const search = (from: number, laid: number): void => {
    if (++steps > bound || best === most) return;
    if (laid + Math.floor(left / volume) <= best) return;
    let k = from;
    while (k < free.length && !free[k]) k++;
    if (k === free.length) {
      best = Math.max(best, laid);
      return;
    }
    for (const t of turns) {
      const cells = fits(k, t);
      if (!cells) continue;
      for (const c of cells) free[c] = false;
      left -= volume;
      search(k + 1, laid + 1);
      left += volume;
      for (const c of cells) free[c] = true;
    }
    free[k] = false;
    left--;
    search(k + 1, laid);
    left++;
    free[k] = true;
  };
  search(0, 0);
  if (best < most && steps > bound) return undefined;
  return best;
}

function solveBox(scene: BlocksScene, question: RuledQuestion, reads: string[]): Proof {
  const box = scene.box!;
  if (question.ask === "fill-count") {
    const filled = scene.blocks.reduce((sum, b) => sum + unitsOf(b).length, 0);
    return solved({ number: box[0] * box[1] * box[2] - filled }, reads);
  }
  const labels = scene.blocks.map((b) => b.label);
  const of = refOf((question as { of: number | string }).of, labels, "blocks", "question.of", [])!;
  const taken = new Set(
    scene.blocks.flatMap((b, i) => (i === of ? [] : unitsOf(b).map((c) => cellKey(c)))),
  );
  const most = fitIn(box, taken, sizeOf(scene.blocks[of]!));
  if (most === undefined) return unsolved(`the search stops at ${bound} steps`, reads);
  return solved({ number: most }, reads);
}

function solve(
  scene: BlocksScene | CuboidsScene | undefined,
  asked: BlocksQuestion,
  givens?: BlocksGivens,
  offered?: Offered,
): Proof {
  if (!scene) return noScene;
  if (isCuboids(scene)) return solveCuboids(scene, asked as CuboidsQuestion, givens);
  const question = asked as RuledQuestion;
  const reads = facts(scene);
  const ask = question.ask;
  if (ask === "fill-count" || ask === "fit-count") return solveBox(scene, question, reads);
  if (ask === "volume")
    return solved({ number: scene.blocks.reduce((sum, b) => sum + unitsOf(b).length, 0) }, reads);
  if (ask === "stack-hidden")
    return solved({ number: 7 * scene.blocks.length - topOf(scene).die!.top! }, reads);
  if (ask === "surface") return solved({ number: surfaceOf(scene.blocks) }, reads);
  if (question.ask === "dice-outside")
    return solved({ number: diceOutside(scene, question.want, question.table === true) }, reads);
  if (ask === "count-painted") {
    const k = (question as { faces: number }).faces;
    const count = scene.blocks.flatMap((b) => paintedOn(b)).filter((p) => p === k).length;
    return solved({ number: count }, reads);
  }
  if (ask === "pips-seen" || ask === "pips-hidden") {
    const seen = scene.blocks.reduce(
      (sum, b) => sum + faces.reduce((s, f) => s + (b.die?.[f] ?? 0), 0),
      0,
    );
    return solved({ number: ask === "pips-seen" ? seen : 21 * scene.blocks.length - seen }, reads);
  }
  const from = (question as { from: View }).from;
  const view = viewOf(scene.blocks, from);
  if (ask === "view-count") return solved({ number: view.size }, reads);
  const choices = (offered?.choices ?? []) as BlocksScene[];
  return pick(
    choices,
    viewKey(view),
    (o) => viewKey(viewOf(o.blocks, from)),
    reads,
    `the view from ${from === "top" ? "above" : `the ${from}`}`,
  );
}

function facts(scene: BlocksScene | CuboidsScene): string[] {
  if (isCuboids(scene)) return cuboidsFacts(scene);
  return [
    ...scene.blocks.map((_, i) => `blocks[${i}]`),
    ...(scene.box ? ["box"] : []),
    ...(scene.room ? ["room"] : []),
  ];
}

/** blocksSolver answers the questions of BlocksQuestion about cuboid blocks. */
export const blocksSolver: Solver<BlocksScene | CuboidsScene, BlocksQuestion, BlocksGivens> = {
  name: "blocks",
  kinds: ["blocks"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
