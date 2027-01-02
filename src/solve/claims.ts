import { nodeNames } from "../kinds/graph.ts";
import {
  int,
  isObj,
  largestNumber,
  list,
  type Obj,
  oneOf,
  only,
  type Problems,
  text,
  wholeOf,
} from "../read.ts";
import { listOf } from "../words.ts";
import {
  type Board,
  boardOf,
  type ClaimsScene,
  cardsOf,
  checkSets,
  hasSet,
  onOneLine,
  rowOf,
  type Sets,
  stringsOf,
  takenOn,
} from "./claims-board.ts";
import {
  bounds,
  copies,
  endings,
  fewestTurns,
  type Last,
  type Looked,
  moverOf,
  movesOf,
  placesIn,
  type Race,
  setOf,
  settled,
  shutBy,
  winningMoves,
  wonBy,
} from "./claims-play.ts";
import { checkPlayers, outcomeOf } from "./players.ts";
import { noScene, type Proof, type Solver, say, solved, unsolved, type Value } from "./proof.ts";
import { askOf, flagOf, sceneless } from "./question.ts";

/**
 * The givens of a game of two in which places are taken, one move after another, and never given
 * back.
 *
 * The places are those of a scene, or with no scene `row`, 3 to 20 places side by side named 1, 2,
 * 3 and so on, or `cards`, 4 to 12 different numbers from 1 to 10 000, each its own name.
 *
 * `players`, two different names of at most 12 characters, the first of whom moves first; always
 * there for the question outcome, and otherwise left out or not.
 *
 * `game` is one of three:
 *
 * - "last": whoever cannot move loses. `apart` true: a move takes one place, and never one beside a
 *   taken place. Or `take`: how many places one move takes, [1], [2] or [1, 2], two of them side by
 *   side; [1] when both are left out. Beside are places that share a side, neighbours on a ring or in
 *   a row, nodes joined by a line. Cards lie beside no other, so they have no such game.
 * - "strings": a move joins two nodes of a scene of graph by a straight line that meets no other but
 *   at a node, and no two nodes twice; whoever cannot move loses. The graph has 4 to 10 nodes, no
 *   three on one line, and no lines.
 * - "line": whoever takes a whole set of places wins. `sets`, always there: {"row": 3} or {"row": 4},
 *   so many squares of a board or a row side by side in a row, a column or slantwise; {"sum": 15},
 *   three cards that add up to it; {"way": ["S", "T"]}, the nodes of a way along the lines of a graph
 *   between two nodes, by the names shown, that nobody takes. `goal`, always there: "both", the first
 *   who has a set wins, and with all places taken nobody does; "second", the second player wins with a
 *   set, and the first when all places are taken and there is none.
 */
export type ClaimsGivens = {
  game: (typeof games)[number];
  players?: [string, string];
  row?: number;
  cards?: number[];
  apart?: boolean;
  take?: number[];
  sets?: Sets;
  goal?: (typeof goals)[number];
};

/**
 * The questions about a game of two on places taken for good, both playing as well as they can. A
 * scene tells the places, and nothing else:
 *
 * - grid, at most 20 squares, null for none: a cell's text is the name of a free square, all
 *   different, "" one with no name; a red ball is the first player's, a blue one the second's. Labels
 *   of rows and columns may stand by it.
 * - round, 3 to 20 places, each named by its number when the scene writes `numbers`; a place listed
 *   holds a red or a blue ball and nothing else.
 * - graph: each node named as the scene shows it; one drawn as a red or blue ball, or as a circle of
 *   that colour, is taken. Its lines have no arrow and no label.
 *
 * Whose turn it is the balls tell: the first player's when there are as many red as blue, the
 * second's with one red more. In a game "last" balls may lie only where a move takes one place, and
 * with `apart` no two side by side.
 *
 * - `first-move`: the one place that makes the player whose turn it is sure to win, taken now: a
 *   number when the place's name is a whole number, else a text, its name; a move of two places is a
 *   text, "6 and 7", in the order of the scene. "none", a text, when no move does, as where nobody can
 *   force a win; not proved when two or more do. 3 by 5, apart: 8. Every free place has a name. Strings
 *   have no such move, and are refused.
 * - `outcome`: who wins, a text: the name of a player, or "Nobody" in a game "line" for both, with
 *   ", however they play" where every play ends so, and else with ", but careless moves can change
 *   that".
 * - `plan-holds`: whether a player who answers every move of the other at its partner places can do so
 *   to the end, a truth; in a game "last" on a board, a ring or a row. `mirror` tells the partner:
 *   "turn", the place half a turn away, "left-right" or "up-down", the place across the middle line;
 *   the first place of a ring is at its top, and only one with an even number has a half turn or an
 *   "up-down". `after` is the name of the place that the copying player, whose turn it is, takes first,
 *   or a list of two different ones; left out, the other player moves now. A place that is its own
 *   partner, or has none on the board, breaks the plan.
 * - `fewest-turns`: with how many places of their own, those already drawn counted, the first player is
 *   sure to have a set at the latest, a number, in a game "line" with `goal` "both"; no answer when it
 *   cannot be forced. 4 by 4, three in a row: 3.
 *
 * Every position is looked at once, and past 2 000 000 there is no proof. Refused: a board with no
 * move left, one on which a player already has a set, and sets that the places cannot hold.
 */
export type ClaimsQuestion =
  | { ask: "first-move" }
  | { ask: "outcome" }
  | {
      ask: "plan-holds";
      mirror: (typeof mirrors)[number];
      after?: number | string | (number | string)[];
    }
  | { ask: "fewest-turns" };

const games = ["last", "strings", "line"] as const;
const goals = ["both", "second"] as const;
const mirrors = ["turn", "left-right", "up-down"] as const;
type Mirror = (typeof mirrors)[number];

const members = {
  "first-move": [],
  outcome: [],
  "plan-holds": ["mirror", "after"],
  "fewest-turns": [],
} as const;

const takes: Record<ClaimsGivens["game"], readonly string[]> = {
  last: ["game", "players", "row", "apart", "take"],
  strings: ["game", "players"],
  line: ["game", "players", "row", "cards", "sets", "goal"],
};

const pegs = { least: 4, most: 10 };

const tooMany = (reads: string[]) =>
  unsolved(`the search stops at ${bounds.positions} positions`, reads);

const lastOf = (board: Board, g: ClaimsGivens): Last => ({
  near: board.near,
  apart: g.apart === true,
  take: g.take ?? [1],
});

const raceOf = (board: Board, g: ClaimsGivens): Race => ({
  all: takenOn(board, g.sets!),
  has: hasSet(board, g.sets!),
  both: g.goal === "both",
});

/** partnerOf gives the partner of a place across the middle of a board, a row or a ring. */
function partnerOf({ spots, ring }: Board, mirror: Mirror): (place: number) => number | undefined {
  if (ring !== undefined) {
    const half = ring / 2;
    if (mirror === "turn") return (p) => (p + half) % ring;
    return (p) => (ring - p + (mirror === "up-down" ? half : 0)) % ring;
  }
  const { of, rows, columns } = spots!;
  return (p) => {
    const row = mirror === "left-right" ? of[p]!.row : rows - 1 - of[p]!.row;
    const column = mirror === "up-down" ? of[p]!.column : columns - 1 - of[p]!.column;
    const at = of.findIndex((o) => o.row === row && o.column === column);
    return at < 0 ? undefined : at;
  };
}

/** placesNamed finds the places that after names, one or two. */
const placesNamed = ({ names }: Board, after: unknown): number[] =>
  (Array.isArray(after) ? after : [after]).map((name) => names.indexOf(String(name)));

// --- checking ---------------------------------------------------------------------------------

/** checkSetsShape reads what a set is, before the places are known. */
function checkSetsShape(value: unknown, problems: Problems): void {
  const path = "givens.sets";
  const named = isObj(value) ? Object.keys(value) : [];
  if (!isObj(value) || named.length !== 1 || !["row", "sum", "way"].includes(named[0]!)) {
    problems.push(`${path}: must be one of {"row": 3}, {"sum": 15}, {"way": ["S", "T"]}`);
    return;
  }
  if (value.row !== undefined) int(value.row, `${path}.row`, problems, 3, 4);
  else if (value.sum !== undefined) int(value.sum, `${path}.sum`, problems, 1, largestNumber);
  else
    list(value.way, `${path}.way`, problems, 2, 2).forEach((name, i) => {
      text(name, `${path}.way[${i}]`, problems);
    });
}

/** checkPlaces reads the places that the givens tell, or refuses them beside a scene. */
function checkPlaces(g: Obj, scene: ClaimsScene | undefined, ask: string, problems: Problems) {
  const told = (["row", "cards"] as const).filter((m) => g[m] !== undefined);
  if (scene) {
    for (const m of told) problems.push(`givens.${m}: the scene shows the places; leave it out`);
    return;
  }
  if (told.length !== 1) {
    sceneless(
      ask,
      `a scene of grid, round or graph${g.game === "strings" ? "" : ", or one of givens.row and givens.cards"}`,
      problems,
    );
    return;
  }
  if (told[0] === "row") int(g.row, "givens.row", problems, 3, 20);
  else {
    const cards = list(g.cards, "givens.cards", problems, 4, 12);
    cards.forEach((card, i) => {
      int(card, `givens.cards[${i}]`, problems, 1, largestNumber);
      if (cards.indexOf(card) < i) problems.push(`givens.cards[${i}]: another card is ${card} too`);
    });
  }
}

function checkStrings(scene: ClaimsScene | undefined, ask: string, problems: Problems): void {
  if (ask === "first-move")
    problems.push(
      "question.ask: first-move asks for the one move that wins, and with strings every first move leaves as many to come",
    );
  if (!scene) return;
  if (scene.kind !== "graph") {
    problems.push("scene.kind: strings join the nodes of a scene of graph");
    return;
  }
  for (const member of ["edges", "highlight"] as const)
    if (scene[member]) problems.push(`${member}: strings start with no lines between the nodes`);
  const { nodes } = scene;
  if (nodes.length < pegs.least || nodes.length > pegs.most)
    problems.push(`nodes: strings join ${pegs.least} to ${pegs.most} nodes, not ${nodes.length}`);
  const line = onOneLine(nodes.map((node) => node.at));
  if (line)
    problems.push(
      `nodes: ${listOf(line.map((i) => nodeNames(scene)[i]!))} stand on one line, and no three may`,
    );
}

/** checkTurn refuses balls that tell no turn. */
function checkTurn(board: Board, problems: Problems): void {
  const [red, blue] = board.held.map((held) => placesIn(held).length) as [number, number];
  if (red - blue !== 0 && red - blue !== 1)
    problems.push(
      `scene: ${red} red and ${blue} blue places taken; there are as many of each, or one red more`,
    );
}

function checkLast(board: Board, g: ClaimsGivens, problems: Problems): void {
  const game = lastOf(board, g);
  const taken = board.held[0] | board.held[1];
  if (taken !== 0 && game.take.includes(2))
    problems.push("scene: balls tell whose turn it is only where a move takes one place");
  if (game.apart && placesIn(taken).some((p) => board.near[p]! & taken))
    problems.push("scene: two taken places are side by side, and the game keeps them apart");
  if (problems.length === 0 && movesOf(game, shutBy(game, taken)).length === 0)
    problems.push("scene: no move is left, and the game is over");
}

function checkLine(board: Board, g: ClaimsGivens, graph: boolean, problems: Problems): void {
  checkSets(board, g.sets!, graph, problems);
  if (problems.length > 0) return;
  const race = raceOf(board, g);
  board.held.forEach((held, i) => {
    if ((race.both || i === 1) && race.has(held))
      problems.push(`scene: the ${i === 0 ? "first" : "second"} player already has a set`);
  });
  if ((race.all & ~(board.held[0] | board.held[1])) === 0)
    problems.push("scene: no place is free, and the game is over");
}

/** checkNames refuses a free place with no name to a question that names a place. */
function checkNames(
  board: Board,
  scene: ClaimsScene | undefined,
  free: number,
  problems: Problems,
) {
  const bare = placesIn(free).find((p) => board.names[p] === "");
  if (scene?.kind === "round" && bare !== undefined)
    problems.push("numbers: must be true, for the places are named by their numbers");
  else if (bare !== undefined) {
    const { row, column } = board.spots!.of[bare]!;
    problems.push(`cells[${row}][${column}]: a free square has a name, for the answer names one`);
  }
  if (scene?.kind === "graph" && scene.labels === false)
    problems.push("labels: must not be false, for the answer names a node");
}

function checkPlan(q: Obj, board: Board, g: ClaimsGivens, problems: Problems): void {
  const before = problems.length;
  const mirror = oneOf(q.mirror, mirrors, "question.mirror", problems);
  if (!board.spots && board.ring === undefined)
    problems.push("scene.kind: plan-holds copies across the middle of a board, a ring or a row");
  if ((board.ring ?? 0) % 2 === 1 && mirror !== "left-right")
    problems.push(
      `question.mirror: ${mirror} gives no partner on a ring of ${board.ring} places, an odd number`,
    );
  if (q.after === undefined || problems.length > before) return;
  const places = placesNamed(board, q.after);
  const twice = places.findIndex((p, i) => p >= 0 && places.indexOf(p) < i);
  if (twice >= 0) {
    problems.push(`question.after[${twice}]: ${board.names[places[twice]!]} stands twice`);
    return;
  }
  if (places.some((p) => p < 0 || board.names[p] === "")) {
    problems.push(`question.after: must name a place, or two in a list: ${board.names.join(", ")}`);
    return;
  }
  const game = lastOf(board, g);
  const shut = shutBy(game, board.held[0] | board.held[1]);
  if (!movesOf(game, shut).includes(setOf(places)))
    problems.push("question.after: is no move of the game");
}

function check(question: unknown, givens: unknown, scene: ClaimsScene | undefined): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  if (!isObj(givens)) {
    problems.push('givens: must be an object with the game, as {"game": "last", "apart": true}');
    if (!scene)
      sceneless(ask, "a scene of grid, round or graph, or givens that tell the places", problems);
    return problems;
  }
  const game = oneOf(givens.game, games, "givens.game", problems);
  if (problems.length > 0) return problems;
  only(givens, takes[game], "givens", problems, `the givens of a game "${game}"`);
  if (ask === "outcome" || givens.players !== undefined) checkPlayers(givens.players, problems);
  if (ask === "plan-holds" && game !== "last")
    problems.push('givens.game: plan-holds asks of a game "last"');
  if (ask === "fewest-turns" && (game !== "line" || givens.goal === "second"))
    problems.push('givens.game: fewest-turns asks of a game "line" with the goal "both"');
  checkPlaces(givens, scene, ask, problems);
  if (game === "strings") {
    checkStrings(scene, ask, problems);
    return problems;
  }
  if (game === "line") {
    checkSetsShape(givens.sets, problems);
    oneOf(givens.goal, goals, "givens.goal", problems);
  } else {
    flagOf(givens.apart, "givens.apart", problems);
    if (givens.take !== undefined) {
      const take = list(givens.take, "givens.take", problems, 1, 2);
      if (!["1", "2", "1,2"].includes(take.join()))
        problems.push("givens.take: must be [1], [2] or [1, 2]");
      if (givens.apart) problems.push("givens.take: a move of a game apart takes one place");
    }
  }
  if (problems.length > 0) return problems;
  const g = givens as ClaimsGivens;
  const board = placesOf(scene, g, problems);
  if (problems.length > 0) return problems;
  checkTurn(board, problems);
  if (game === "line") checkLine(board, g, scene?.kind === "graph", problems);
  else checkLast(board, g, problems);
  if (problems.length > 0) return problems;
  const free = (g.sets ? takenOn(board, g.sets) : -1) & ~(board.held[0] | board.held[1]);
  if (ask === "first-move")
    checkNames(board, scene, free & (2 ** board.names.length - 1), problems);
  if (ask === "plan-holds") checkPlan(q, board, g, problems);
  return problems;
}

// --- answering --------------------------------------------------------------------------------

function placesOf(scene: ClaimsScene | undefined, g: ClaimsGivens, problems: Problems = []): Board {
  if (scene) return boardOf(scene, problems);
  return g.cards ? cardsOf(g.cards) : rowOf(g.row!);
}

/** The members of a scene that show a place or a line of the game; how the picture looks shows none. */
const quiet = ["kind", "look", "rowLabels", "colLabels", "labels", "water"];
const facts = (scene: ClaimsScene): string[] =>
  Object.keys(scene).filter((member) => !quiet.includes(member));

function moveValue({ names }: Board, move: number): Value {
  const taken = placesIn(move).map((p) => names[p]!);
  const number = taken.length === 1 ? wholeOf(taken[0]!) : undefined;
  return number === undefined ? { text: taken.join(" and ") } : { number };
}

function oneMove(board: Board, winning: readonly number[], reads: string[]): Proof {
  const values = winning.map((move) => moveValue(board, move));
  if (values.length === 0) return solved({ text: "none" }, reads);
  if (values.length === 1) return solved(values[0]!, reads);
  return unsolved(
    `${values.length} moves make the player sure to win: ${listOf(values.map((v) => say(v)))}`,
    reads,
    values,
  );
}

function solveLast(
  board: Board,
  question: ClaimsQuestion,
  g: ClaimsGivens,
  reads: string[],
): Proof {
  const game = lastOf(board, g);
  const start = shutBy(game, board.held[0] | board.held[1]);
  if (question.ask === "plan-holds") {
    const first = question.after === undefined ? 0 : setOf(placesNamed(board, question.after));
    const shut = start | shutBy(game, first);
    return solved({ truth: copies(game, shut, partnerOf(board, question.mirror)) }, reads);
  }
  const end = endings(game);
  if (question.ask === "first-move")
    return oneMove(
      board,
      movesOf(game, start).filter((m) => !end(start | shutBy(game, m)).wins),
      reads,
    );
  const { wins, even, odd } = end(start);
  const mover = moverOf(board.held);
  const winner = g.players![wins ? mover : 1 - mover]!;
  return solved(outcomeOf(winner, !(even && odd)), reads);
}

function solveLine(
  board: Board,
  question: ClaimsQuestion,
  g: ClaimsGivens,
  reads: string[],
): Proof {
  const race = raceOf(board, g);
  const looked: Looked = { left: bounds.positions };
  if (question.ask === "first-move") {
    const winning = winningMoves(race, board.held, looked);
    return winning
      ? oneMove(
          board,
          winning.map((p) => 1 << p),
          reads,
        )
      : tooMany(reads);
  }
  if (question.ask === "fewest-turns") {
    const turns = fewestTurns(race, board.held, looked);
    if (turns === undefined) return tooMany(reads);
    return turns === "never"
      ? unsolved("the first player cannot be sure of a set", reads)
      : solved({ number: turns }, reads);
  }
  const won = wonBy(race, board.held, looked);
  const same = won === undefined ? undefined : settled(race, board.held, looked);
  if (won === undefined || same === undefined) return tooMany(reads);
  const winner = won === "nobody" ? "Nobody" : g.players![won]!;
  return solved(outcomeOf(winner, same), reads);
}

function solve(
  scene: ClaimsScene | undefined,
  question: ClaimsQuestion,
  givens: ClaimsGivens,
): Proof {
  if (!scene && givens?.row === undefined && givens?.cards === undefined) return noScene;
  const reads = scene ? facts(scene) : [];
  if (givens.game === "strings") {
    const strings = stringsOf(
      (scene as Extract<ClaimsScene, { kind: "graph" }>).nodes.map((n) => n.at),
    );
    return solved(outcomeOf(givens.players![strings % 2 === 1 ? 0 : 1], true), reads);
  }
  const board = placesOf(scene, givens);
  return givens.game === "last"
    ? solveLast(board, question, givens, reads)
    : solveLine(board, question, givens, reads);
}

/**
 * claimsSolver works out games of two on places that are taken for good: the questions of
 * ClaimsQuestion.
 */
export const claimsSolver: Solver<ClaimsScene, ClaimsQuestion, ClaimsGivens> = {
  name: "claims",
  kinds: ["grid", "round", "graph"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
