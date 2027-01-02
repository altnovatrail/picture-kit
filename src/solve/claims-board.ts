// The places that the two players of claims take: read from a scene of grid, round or graph, or
// from the givens of a row or of cards, with the places already taken and the sets that win.

import { type GraphNode, type GraphScene, nodeNames } from "../kinds/graph.ts";
import type { Cell, GridScene } from "../kinds/grid.ts";
import type { RoundScene } from "../kinds/round.ts";
import type { Problems } from "../read.ts";
import type { Thing } from "../things.ts";
import { type Held, placesIn, setOf } from "./claims-play.ts";
import {
  besideOnBoard,
  besideOnRing,
  known,
  mostSquares,
  squaresFew,
  squaresOf,
} from "./places.ts";

export type ClaimsScene = GridScene | RoundScene | GraphScene;

/** Spot is where a place of a board or a row stands, its row and column from 0. */
type Spot = { row: number; column: number };

/** Board is the places of a game: of each its name, "" where it has none, and its neighbours as a set. */
export type Board = {
  names: string[];
  near: number[];
  held: Held;
  /** The squares of a board or of a row, and how many rows and columns they span. */
  spots?: { of: Spot[]; rows: number; columns: number };
  /** How many places a ring has. */
  ring?: number;
  /** The numbers on the cards. */
  cards?: readonly number[];
};

/** What a set that wins is: so many in a line, three cards of a sum, or a way between two nodes. */
export type Sets = { row: 3 | 4 } | { sum: number } | { way: [string, string] };

type Owner = "red" | "blue";

/** ownerOf is the player whose ball a thing is, or nothing where it is no red or blue ball. */
const ownerOf = (thing: Thing | undefined): Owner | undefined =>
  typeof thing === "object" && "ball" in thing && (thing.ball === "red" || thing.ball === "blue")
    ? thing.ball
    : undefined;

/** heldBy gathers the places of red and of blue. */
const heldBy = (owners: readonly (Owner | undefined)[]): Held => {
  const of = (color: Owner) => setOf(owners.flatMap((o, i) => (o === color ? [i] : [])));
  return [of("red"), of("blue")];
};

const sets = (near: readonly (readonly number[])[]) => near.map(setOf);

/** rowOf is the board of so many places in a row, 1 at its left end. */
export function rowOf(count: number): Board {
  const of = Array.from({ length: count }, (_, column) => ({ row: 0, column }));
  return {
    names: of.map(({ column }) => String(column + 1)),
    near: sets(besideOnBoard(of)),
    held: [0, 0],
    spots: { of, rows: 1, columns: count },
  };
}

/** cardsOf is the board of cards on a table, each named by its number and beside no other. */
export function cardsOf(cards: readonly number[]): Board {
  return { names: cards.map(String), near: cards.map(() => 0), held: [0, 0], cards };
}

const nameOfCell = (cell: Exclude<Cell, null>): string =>
  typeof cell === "string" ? cell : (cell.text ?? "");

function gridBoard(scene: GridScene, problems: Problems): Board {
  known(
    scene,
    ["cells", "rowLabels", "colLabels"],
    "a game on a board reads its squares alone",
    problems,
  );
  const squares = squaresOf(scene.cells);
  squaresFew(squares, problems);
  const seen = new Set<string>();
  const owners = squares.map(({ row, column, cell }) => {
    const path = `cells[${row}][${column}]`;
    if (typeof cell === "object" && cell.ask) problems.push(`${path}: a place has a name, no "?"`);
    const thing = typeof cell === "object" ? cell.thing : undefined;
    const owner = ownerOf(thing);
    if (thing !== undefined && !owner)
      problems.push(`${path}.thing: must be a red ball, the first player's, or a blue one`);
    const name = nameOfCell(cell);
    if (name !== "" && seen.has(name))
      problems.push(`${path}: another square is named ${name} too`);
    seen.add(name);
    return owner;
  });
  return {
    names: squares.map(({ cell }) => nameOfCell(cell)),
    near: sets(besideOnBoard(squares)),
    held: heldBy(owners),
    spots: { of: squares, rows: scene.cells.length, columns: scene.cells[0]!.length },
  };
}

function ringBoard(scene: RoundScene, problems: Problems): Board {
  known(
    scene,
    ["count", "look", "places", "numbers"],
    "a game on a ring reads its places alone",
    problems,
  );
  if (scene.count > mostSquares)
    problems.push(`count: a ring of at most ${mostSquares} places, not ${scene.count}`);
  const owners: (Owner | undefined)[] = Array.from({ length: scene.count }, () => undefined);
  scene.places?.forEach((place, i) => {
    const owner = ownerOf(place.thing);
    if (!owner || place.label !== undefined || place.out)
      problems.push(
        `places[${i}]: must hold a red ball, the first player's, or a blue one, and nothing else`,
      );
    owners[place.at - 1] = owner;
  });
  return {
    names: owners.map((_, i) => (scene.numbers ? String(i + 1) : "")),
    near: sets(besideOnRing(scene.count)),
    held: heldBy(owners),
    ring: scene.count,
  };
}

/** ownerOfNode is the player who has a node: a ball, or a circle of the ball's colour. */
const ownerOfNode = ({ look, color }: GraphNode): Owner | undefined =>
  typeof look === "string" && look !== "circle"
    ? undefined
    : (ownerOf(look as Thing | undefined) ??
      (color === "red" || color === "blue" ? color : undefined));

/** nearNodes lists, for each node of a graph, those a line joins it to. */
function nearNodes(scene: GraphScene): number[][] {
  const at = new Map(scene.nodes.map((node, i) => [node.id, i]));
  const near = scene.nodes.map((): number[] => []);
  for (const { from, to } of scene.edges ?? []) {
    near[at.get(from)!]!.push(at.get(to)!);
    near[at.get(to)!]!.push(at.get(from)!);
  }
  return near;
}

function graphBoard(scene: GraphScene, problems: Problems): Board {
  if (scene.highlight)
    problems.push("highlight: a game on the nodes of a graph reads no marked lines");
  scene.edges?.forEach((edge, i) => {
    for (const member of ["arrow", "label"] as const)
      if (edge[member])
        problems.push(`edges[${i}].${member}: a line of the game joins two nodes, and no more`);
  });
  return {
    names: nodeNames(scene),
    near: sets(nearNodes(scene)),
    held: heldBy(scene.nodes.map(ownerOfNode)),
  };
}

/** boardOf reads the places of a scene, and refuses what is no place of a game. */
export function boardOf(scene: ClaimsScene, problems: Problems): Board {
  if (scene.kind === "grid") return gridBoard(scene, problems);
  return scene.kind === "round" ? ringBoard(scene, problems) : graphBoard(scene, problems);
}

// --- the sets that win ------------------------------------------------------------------------

/** rowsOf lists every so many squares side by side in a row, a column or slantwise. */
function rowsOf({ spots }: Board, size: number): number[] {
  const at = new Map(spots!.of.map(({ row, column }, i) => [`${row},${column}`, i]));
  return spots!.of.flatMap(({ row, column }) =>
    [
      [0, 1],
      [1, 0],
      [1, 1],
      [1, -1],
    ].flatMap(([down, right]) => {
      const line = Array.from({ length: size }, (_, k) =>
        at.get(`${row + k * down!},${column + k * right!}`),
      );
      return line.includes(undefined) ? [] : [setOf(line as number[])];
    }),
  );
}

/** threesOf lists every three cards that add up to a sum. */
function threesOf(cards: readonly number[], sum: number): number[] {
  const out: number[] = [];
  for (let a = 0; a < cards.length; a++)
    for (let b = a + 1; b < cards.length; b++)
      for (let c = b + 1; c < cards.length; c++)
        if (cards[a]! + cards[b]! + cards[c]! === sum) out.push(setOf([a, b, c]));
  return out;
}

/** endsOfWay finds the two nodes that a way joins. */
const endsOfWay = ({ names }: Board, way: readonly string[]): [number, number] => [
  names.indexOf(way[0]!),
  names.indexOf(way[1]!),
];

/** takenOn is the places the players of a race take: on a way between two nodes, every node but these. */
export function takenOn(board: Board, sets: Sets): number {
  const all = 2 ** board.names.length - 1;
  return "way" in sets ? all & ~setOf(endsOfWay(board, sets.way)) : all;
}

/** hasSet tells whether some places hold a set that wins. */
export function hasSet(board: Board, sets: Sets): (places: number) => boolean {
  if ("way" in sets) {
    const [from, to] = endsOfWay(board, sets.way);
    return (places) => {
      let reached = board.near[from]! & places;
      for (let edge = reached; edge !== 0; ) {
        const next = placesIn(edge).reduce((set, p) => set | board.near[p]!, 0) & places & ~reached;
        reached |= next;
        edge = next;
      }
      return (reached & board.near[to]!) !== 0;
    };
  }
  const all = "sum" in sets ? threesOf(board.cards!, sets.sum) : rowsOf(board, sets.row);
  return (places) => all.some((set) => (set & places) === set);
}

/** checkSets refuses sets that the places of a game cannot hold. */
export function checkSets(board: Board, sets: Sets, graph: boolean, problems: Problems): void {
  const path = "givens.sets";
  if ("row" in sets) {
    if (!board.spots) problems.push(`${path}.row: a line of places needs a board or a row`);
  } else if ("sum" in sets) {
    if (!board.cards) problems.push(`${path}.sum: three cards need givens.cards`);
  } else if (!graph) problems.push(`${path}.way: a way needs a scene of graph`);
  else {
    sets.way.forEach((name, i) => {
      if (!board.names.includes(name)) problems.push(`${path}.way[${i}]: no node is named ${name}`);
    });
    const [from, to] = endsOfWay(board, sets.way);
    if (from < 0 || to < 0) return;
    if (from === to) problems.push(`${path}.way: joins two different nodes`);
    else if (board.near[from]! & (1 << to))
      problems.push(`${path}.way: a line joins its two ends, so nobody can stop it`);
    if ((board.held[0] | board.held[1]) & setOf([from, to]))
      problems.push(`${path}.way: nobody takes its ends, and one of them is taken`);
  }
  if (problems.length === 0 && !hasSet(board, sets)(takenOn(board, sets)))
    problems.push(`${path}: the places hold no such set, so nobody can have one`);
}

// --- strings between pegs ---------------------------------------------------------------------

type Point = readonly [number, number];

/** turn is above 0 when c lies to one side of the line from a to b, below 0 to the other, 0 on it. */
const turn = (a: Point, b: Point, c: Point): number =>
  (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);

/** onOneLine finds three points on one line. */
export function onOneLine(points: readonly Point[]): [number, number, number] | undefined {
  for (let a = 0; a < points.length; a++)
    for (let b = a + 1; b < points.length; b++)
      for (let c = b + 1; c < points.length; c++)
        if (turn(points[a]!, points[b]!, points[c]!) === 0) return [a, b, c];
  return undefined;
}

/**
 * stringsOf is how many straight strings join points, no three on one line, when no more fit
 * without crossing, however they were laid: every room inside the outer ring is a triangle then,
 * so there are three for each point, less 3, less one for each point on the outside.
 */
export function stringsOf(points: readonly Point[]): number {
  // A point is on the outside when some line through it has all the others on one side.
  const outside = points.filter((p) =>
    points.some((q) => q !== p && points.every((r) => r === p || r === q || turn(p, q, r) > 0)),
  ).length;
  return 3 * points.length - 3 - outside;
}
