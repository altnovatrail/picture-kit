import { hexEdges, squareEdges, type Tile, type TilesScene } from "../kinds/tiles.ts";
import { int, isObj, only, type Problems } from "../read.ts";
import { alike, byCodeUnits, choicesOf, pick } from "./choice-scenes.ts";
import { noScene, type Offered, type Proof, type Solver, solved } from "./proof.ts";
import { askOf, sceneless } from "./question.ts";

/**
 * The questions about a tile and its turns, the way clock hands go, each
 * read off the tiles as they are drawn: a tile looks as its fill, its parts
 * and its lines show it, each where its own turn puts it, so two tiles that
 * look the same are the same.
 *
 * - `turned-tile`: the letter of the one picture option, a tiles scene of
 *   one tile, that is the scene's one tile turned by the givens' `turn`
 *   quarter turns, or sixth turns of a hexagon; with no givens, turned by any
 *   number of them, an option that looks like the tile unturned being
 *   refused. A tile that looks the same after its turn, or, with no turn
 *   given, after some turn, is refused, as are two options alike.
 * - `quarter-turns`: how many quarter turns, the fewest, take the first of
 *   the scene's two square tiles to the second, a number from 1 to 3. A
 *   second tile that is no turn of the first is refused, as are two tiles
 *   alike and a tile that looks the same after a turn.
 *
 * A tile with dots or a thing, an empty place or a "?" is refused: the
 * solver reads fills, parts and lines.
 */
export type TilesQuestion = { ask: "turned-tile" } | { ask: "quarter-turns" };

/** The givens of turned-tile: the turns the statement names, if it names them. */
export type TilesGivens = { turn?: number };

const members = { "turned-tile": [], "quarter-turns": [] } as const;

/**
 * The points a square tile is looked at by, its half 1: a set that every
 * quarter turn and every mirror image takes to itself, none on a line any
 * part is drawn along.
 */
const samples = (() => {
  const out: [number, number][] = [];
  const m = 8;
  for (let i = 0; i < m; i++)
    for (let j = 0; j < m; j++) {
      const a = (i + 0.25) / m;
      const b = (j + 0.75) / m;
      for (const [x, y] of [
        [a, b],
        [b, a],
      ] as const)
        for (const sx of [-1, 1]) for (const sy of [-1, 1]) out.push([sx * x, sy * y]);
    }
  return out;
})();

/** back turns a point of a square tile back by k quarter turns, as the kind turns them forward. */
function back(p: [number, number], k: number): [number, number] {
  let [x, y] = p;
  for (let i = 0; i < ((k % 4) + 4) % 4; i++) [x, y] = [y, -x];
  return [x, y];
}

/** within tells whether a point of a square tile, its half 1, lies in a part laid at place 0. */
function within(part: string, [x, y]: [number, number]): boolean {
  switch (part) {
    case "half":
      return y < 0;
    case "diagonal":
      return x + y < 0;
    case "quarter":
      return x < 0 && y < 0;
    case "wedge":
      return y < 0 && Math.abs(x) < -y;
    default:
      return (x + 1) ** 2 + (y + 1) ** 2 < 1;
  }
}

/**
 * lookOf names a tile as it is drawn, mirrored left to right when mirror is true: the colour at
 * each sample of a square tile, or of each sixth of a hexagon, and its lines by the edges they
 * join, each with its colour.
 */
function lookOf(t: Tile, shape: TilesScene["shape"], mirror = false): string {
  const sides = shape === "square" ? 4 : 6;
  const turn = t.turn ?? 0;
  const edges: readonly string[] = shape === "square" ? squareEdges : hexEdges;
  const flip = (e: number) => (mirror ? (shape === "square" ? (4 - e) % 4 : 5 - e) : e);
  const fill = t.fill ?? "white";
  let face: string[];
  if (shape === "square")
    face = samples.map(([x, y]) => {
      const p: [number, number] = mirror ? [-x, y] : [x, y];
      let color: string = fill;
      for (const part of t.parts ?? [])
        if (within(part.part, back(p, (part.at ?? 0) + turn))) color = part.color;
      return color;
    });
  else {
    face = Array.from({ length: 6 }, () => fill as string);
    for (const part of t.parts ?? []) {
      const span = part.part === "wedge" ? 1 : part.part === "third" ? 2 : 3;
      for (let i = 0; i < span; i++) face[((part.at ?? 0) + turn + i) % 6] = part.color;
    }
    if (mirror) face = face.map((_, j) => face[5 - j]!);
  }
  const lines = (t.links ?? [])
    .map((l) => {
      const a = flip((edges.indexOf(l.from) + turn) % sides);
      const b = flip((edges.indexOf(l.to) + turn) % sides);
      const straight = l.straight === true || Math.abs(a - b) === sides / 2;
      return `${Math.min(a, b)} ${Math.max(a, b)} ${straight} ${l.color}`;
    })
    .sort(byCodeUnits);
  return JSON.stringify([face, lines]);
}

const turnedBy = (t: Tile, k: number, sides: number): Tile => ({
  ...t,
  turn: ((t.turn ?? 0) + k) % sides,
});

/** checkTile refuses what the solver does not read on a tile. */
function checkTile(t: Tile, path: string, problems: Problems): void {
  if (t.ask === true || t.empty === true)
    problems.push(`${path}: is ${t.ask ? 'a "?"' : "an empty place"}; the question reads a tile`);
  if (t.dots !== undefined) problems.push(`${path}.dots: the question reads no dots on a tile`);
  if (t.thing !== undefined) problems.push(`${path}.thing: the question reads no thing on a tile`);
}

/** symmetric gives the first turn after which a tile looks as it did, if one does. */
function symmetric(t: Tile, shape: TilesScene["shape"]): number | undefined {
  const sides = shape === "square" ? 4 : 6;
  const look = lookOf(t, shape);
  for (let k = 1; k < sides; k++) if (lookOf(turnedBy(t, k, sides), shape) === look) return k;
  return undefined;
}

function check(
  question: unknown,
  givens: unknown,
  scene: TilesScene | undefined,
  offered?: Offered,
): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { ask } = read;
  let turn: number | undefined;
  if (givens !== undefined) {
    if (!isObj(givens)) problems.push("givens: must be an object");
    else {
      only(
        givens,
        ask === "turned-tile" ? ["turn"] : [],
        "givens",
        problems,
        `the givens of ${ask}`,
      );
      if (givens.turn !== undefined) {
        const before = problems.length;
        int(givens.turn, "givens.turn", problems, 1, scene?.shape === "hexagon" ? 5 : 3);
        if (problems.length === before) turn = givens.turn as number;
      }
    }
  }
  if (!scene) {
    sceneless(ask, "a scene of tiles, the tile", problems);
    return problems;
  }
  const want = ask === "turned-tile" ? 1 : 2;
  if (scene.tiles.length !== want || scene.centre !== undefined)
    problems.push(`tiles: ${ask} reads ${want === 1 ? "one tile" : "two tiles"}, and no other`);
  if (scene.layout !== "row") problems.push(`layout: ${ask} reads tiles in a row`);
  if (ask === "quarter-turns" && scene.shape !== "square")
    problems.push("shape: quarter-turns turns square tiles");
  scene.tiles.forEach((t, i) => {
    checkTile(t, `tiles[${i}]`, problems);
  });
  if (problems.length > 0) return problems;
  const tile = scene.tiles[0]!;
  const sides = scene.shape === "square" ? 4 : 6;
  const same = symmetric(tile, scene.shape);
  const mirror = lookOf(tile, scene.shape, true);
  if (
    [...Array(sides).keys()].some((k) => lookOf(turnedBy(tile, k, sides), scene.shape) === mirror)
  )
    problems.push(
      "tiles[0]: its mirror image is one of its turns, so a turn cannot be told from it",
    );
  if (ask === "quarter-turns") {
    const second = lookOf(scene.tiles[1]!, scene.shape);
    if (same !== undefined)
      problems.push(`tiles[0]: looks the same after ${same} quarter turn${same === 1 ? "" : "s"}`);
    else if (lookOf(tile, scene.shape) === second)
      problems.push("tiles[1]: looks the same as tiles[0], with no turn between them");
    else if (![1, 2, 3].some((k) => lookOf(turnedBy(tile, k, 4), scene.shape) === second))
      problems.push("tiles[1]: is no turn of tiles[0]");
    return problems;
  }
  if (
    turn !== undefined &&
    lookOf(turnedBy(tile, turn, sides), scene.shape) === lookOf(tile, scene.shape)
  )
    problems.push("tiles[0]: looks the same after its turn, so the tile unturned is right as well");
  if (turn === undefined && same !== undefined)
    problems.push(`tiles[0]: looks the same after ${same} turn${same === 1 ? "" : "s"}`);
  const choices = choicesOf<TilesScene>(
    offered,
    ask,
    "tiles",
    (o, path, problems) => {
      if (o.tiles.length !== 1 || o.centre !== undefined)
        problems.push(`${path}.tiles: a picture option is one tile`);
      if (o.shape !== scene.shape)
        problems.push(`${path}.shape: a picture option is a tile of the scene's shape`);
      if (o.tiles[0]) checkTile(o.tiles[0], `${path}.tiles[0]`, problems);
    },
    problems,
  );
  if (problems.length > 0) return problems;
  alike(choices, (o) => lookOf(o.tiles[0]!, scene.shape), problems);
  if (turn === undefined) {
    const unturned = lookOf(tile, scene.shape);
    choices.forEach((o, i) => {
      if (lookOf(o.tiles[0]!, scene.shape) === unturned)
        problems.push(`choices[${i}]: looks like the tile unturned, which turns by no turn at all`);
    });
  }
  return problems;
}

function solve(
  scene: TilesScene | undefined,
  question: TilesQuestion,
  givens: TilesGivens | undefined,
  offered?: Offered,
): Proof {
  if (!scene) return noScene;
  const tile = scene.tiles[0]!;
  const sides = scene.shape === "square" ? 4 : 6;
  const reads = scene.tiles.map((_, i) => `tiles[${i}]`);
  if (question.ask === "quarter-turns") {
    const second = lookOf(scene.tiles[1]!, scene.shape);
    const k = [1, 2, 3].find((k) => lookOf(turnedBy(tile, k, 4), scene.shape) === second)!;
    return solved({ number: k }, reads);
  }
  const choices = (offered?.choices ?? []) as TilesScene[];
  const turns =
    givens?.turn === undefined ? [...Array(sides - 1).keys()].map((k) => k + 1) : [givens.turn];
  const right = new Set(turns.map((k) => lookOf(turnedBy(tile, k, sides), scene.shape)));
  return pick(
    choices,
    "right",
    (o) => (right.has(lookOf(o.tiles[0]!, scene.shape)) ? "right" : "wrong"),
    reads,
    "the tile turned",
  );
}

/** The facts of a tile to turn: each tile. */
function facts(scene: TilesScene): string[] {
  return scene.tiles.map((_, i) => `tiles[${i}]`);
}

/** tilesSolver turns tiles: the questions of TilesQuestion. */
export const tilesSolver: Solver<TilesScene, TilesQuestion, TilesGivens | undefined> = {
  name: "tiles",
  kinds: ["tiles"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
