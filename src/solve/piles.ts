import {
  cellName,
  lengthsOf,
  type Move,
  movesOf,
  type PilesScene,
  type Position,
  pileName,
  startOf,
  wins,
} from "../kinds/piles.ts";
import type { Problems } from "../read.ts";
import { listOf } from "../words.ts";
import { noScene, type Proof, type Solver, say, solved, unsolved, type Value } from "./proof.ts";
import { askOf, noGivens, sceneless } from "./question.ts";

/**
 * The questions about the game a scene of piles shows, from its first
 * position, the first player to move. Each is worked out over every
 * position the game can reach, back from its end: a position wins for the
 * player to move when some move leaves one that loses. Each position is
 * worked out once, at most 4096 — the kind's check keeps a game of piles
 * within it —, a strip's at most 19, a bar's 63, a board's 64.
 *
 * - `winner`: who wins with best play: the player's name the scene gives,
 *   or "first" or "second", a text.
 * - `move`: the one first move that wins: of one pile, how many to take, a
 *   number; of several, how many from which pile, as "2 from B", a text; of
 *   a strip, the cell the counter moves to, a number; of a board, the cell
 *   the piece moves to, as "c1", a text; or "none" when every move loses.
 *   Not proved when two moves or more win. A bar has none to ask: every
 *   break leaves as many to come.
 * - `losing`: the positions from which the player to move loses, as words
 *   list them, or "none", a text: of one pile, the counts from 1 to the
 *   pile's; of a strip, its cells before the star; of a board, its cells
 *   but a1, column by column from a, each from the bottom up. A game of
 *   several piles or a bar has too many to list.
 * - `how-many-losing`: how many such positions there are, a number.
 * - `moves`: how many moves the game lasts, however it is played, a number;
 *   not proved when the players can make it last more or fewer moves.
 */
export type PilesQuestion = {
  ask: "winner" | "move" | "losing" | "how-many-losing" | "moves";
};

const members = {
  winner: [],
  move: [],
  losing: [],
  "how-many-losing": [],
  moves: [],
} as const;

function check(question: unknown, givens: unknown, scene: PilesScene | undefined): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { ask } = read;
  noGivens(givens, problems);
  if (!scene) {
    sceneless(ask, "a scene of piles, the game and its first position", problems);
    return problems;
  }
  if (ask === "move" && scene.game === "bar")
    problems.push(
      "question.ask: move asks for the one move that wins, and every break of a bar leaves as many breaks to come",
    );
  if ((ask === "losing" || ask === "how-many-losing") && scene.game === "bar")
    problems.push(`question.ask: ${ask} asks about positions a bar's pieces cannot list`);
  if ((ask === "losing" || ask === "how-many-losing") && (scene.piles?.length ?? 1) > 1)
    problems.push(
      `question.ask: ${ask} asks about the positions of one pile; of ${scene.piles!.length} piles they are too many to list`,
    );
  return problems;
}

/** The facts of a scene of piles: the game, its position and its rule. */
function facts(s: PilesScene): string[] {
  const position = { piles: "piles", strip: "strip", bar: "bar", board: "board" }[s.game];
  return [
    "game",
    position,
    ...(s.take !== undefined ? ["take"] : []),
    ...(s.last !== undefined ? ["last"] : []),
  ];
}

function moveValue(s: PilesScene, m: Move): Value {
  switch (s.game) {
    case "piles":
      return s.piles!.length === 1
        ? { number: m.take }
        : { text: `${m.take} from ${pileName(s, m.pile)}` };
    case "strip":
      return { number: s.strip!.cells - m.to[0]! };
    default:
      return { text: cellName(m.to[1]! + 1, m.to[0]! + 1) };
  }
}

/** The positions a question of losing reads, each with its name, in the order the words list them. */
function positionsOf(s: PilesScene): { at: Position; name: string }[] {
  switch (s.game) {
    case "piles":
      return Array.from({ length: s.piles![0]!.count }, (_, i) => ({
        at: [i + 1],
        name: String(i + 1),
      }));
    case "strip":
      return Array.from({ length: s.strip!.cells - 1 }, (_, i) => ({
        at: [s.strip!.cells - 1 - i],
        name: String(i + 1),
      }));
    default: {
      const b = s.board!;
      const out: { at: Position; name: string }[] = [];
      for (let c = 1; c <= b.columns; c++)
        for (let r = 1; r <= b.rows; r++)
          if (c > 1 || r > 1) out.push({ at: [r - 1, c - 1], name: cellName(c, r) });
      return out;
    }
  }
}

function solve(scene: PilesScene | undefined, question: PilesQuestion, _givens: unknown): Proof {
  if (!scene) return noScene;
  const s = scene;
  const reads = facts(s);
  const memo = new Map<string, boolean>();
  const start = startOf(s);
  switch (question.ask) {
    case "winner": {
      const first = wins(s, start, memo);
      const name = s.players ? s.players[first ? 0 : 1] : first ? "first" : "second";
      return solved({ text: name }, s.players ? [...reads, "players"] : reads);
    }
    case "move": {
      const winning = movesOf(s, start).filter((m) => !wins(s, m.to, memo));
      if (winning.length === 0) return solved({ text: "none" }, reads);
      const values = winning.map((m) => moveValue(s, m));
      if (values.length === 1) return solved(values[0]!, reads);
      return unsolved(
        `${values.length} first moves win: ${listOf(values.map((v) => say(v)))}`,
        reads,
        values,
      );
    }
    case "moves": {
      const lengths = lengthsOf(s, start);
      const told = reads.filter((r) => r !== "last");
      if (lengths.length === 1) return solved({ number: lengths[0]! }, told);
      return unsolved(
        `the game can last from ${lengths[0]} to ${lengths[lengths.length - 1]} moves, as the players choose`,
        told,
        lengths.map((k) => ({ number: k })),
      );
    }
    default: {
      const losing = positionsOf(s)
        .filter((p) => !wins(s, p.at, memo))
        .map((p) => p.name);
      if (question.ask === "how-many-losing") return solved({ number: losing.length }, reads);
      return solved({ text: losing.length === 0 ? "none" : listOf(losing) }, reads);
    }
  }
}

/**
 * pilesSolver answers the questions of PilesQuestion about a game of two
 * players.
 */
export const pilesSolver: Solver<PilesScene, PilesQuestion, unknown> = {
  name: "piles",
  kinds: ["piles"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
