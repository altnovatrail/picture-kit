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
import { int, isObj, largestNumber, list, type Obj, oneOf, only, type Problems } from "../read.ts";
import { listOf } from "../words.ts";
import { checkHeaps, type HeapsGivens, heapsEnd } from "./piles-heaps.ts";
import { checkPlayers, outcomeOf } from "./players.ts";
import {
  noScene,
  nothing,
  type Offered,
  type Proof,
  type Solver,
  say,
  solved,
  unsolved,
  type Value,
} from "./proof.ts";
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
 * - `outcome`: who wins, as `winner` names them, with ", however they play"
 *   where every play of the game ends so, and else with ", but careless moves
 *   can change that", a text: "Ama, however they play". It reads any scene, or
 *   with none a game of heaps parted and joined, told by HeapsGivens. Heaps
 *   of 5, 6 and 7, two made into three: 15 moves, and the first player wins,
 *   however they play.
 * - `moves`: how many moves the game lasts, however it is played, a number;
 *   not proved when the players can make it last more or fewer moves.
 * - `losing-number`: which of the heaps the task offers is bad for the player
 *   who starts, who loses from it however well they play, a number; with
 *   `not`, true, which is the only one that is good for that player. It reads
 *   no scene, and refuses one: its givens tell the game. It answers among
 *   the number options, two different ones or more, each a heap of 1 to
 *   10 000; any other option it passes by. Not proved when no heap offered
 *   fits, or two or more do.
 *
 * With no scene `move` takes the same givens and a `heap`, of any size a
 * picture has no room for: how many to take from it, a number, or "none", a
 * text; not proved when two moves or more win. A question about a scene
 * takes no givens. The texts are in English whatever the language of the
 * task: a translation words "2 from B" and "none" itself.
 */
export type PilesQuestion =
  | { ask: "winner" | "outcome" | "move" | "losing" | "how-many-losing" | "moves" }
  | { ask: "losing-number"; not?: true };

/**
 * The givens of a game of one heap that no scene draws, for `losing-number`
 * and for `move`: `take`, what one move may take, one to ten different
 * amounts from the smallest up, the first of them 1, none above 100;
 * `last`, whether whoever takes the last one "wins", as when it is left
 * out, or "loses"; and `heap`, for `move` alone and always there, how many
 * the heap holds, 1 to 10 000.
 */
export type PilesGivens = { take: number[]; last?: "wins" | "loses"; heap?: number };

const members = {
  winner: [],
  outcome: [],
  move: [],
  losing: [],
  "how-many-losing": [],
  moves: [],
  "losing-number": ["not"],
} as const;

const mostAmounts = 10;
const mostAmount = 100;

/** checkTold refuses givens that do not tell a game of one heap; with heap they tell the heap too. */
function checkTold(givens: Obj, heap: boolean, problems: Problems): void {
  const ask = heap ? "move, with no scene" : "losing-number";
  const known = heap ? ["heap", "take", "last"] : ["take", "last"];
  only(givens, known, "givens", problems, `the givens of ${ask}`);
  if (heap) int(givens.heap, "givens.heap", problems, 1, largestNumber);
  if (givens.last !== undefined) oneOf(givens.last, ["wins", "loses"], "givens.last", problems);
  const before = problems.length;
  const take = list(givens.take, "givens.take", problems, 1, mostAmounts);
  take.forEach((k, i) => {
    int(k, `givens.take[${i}]`, problems, 1, mostAmount);
  });
  if (problems.length > before) return;
  const ks = take as number[];
  if (ks[0] !== 1)
    problems.push("givens.take: must start at 1, so that a move is left until the end");
  else if (ks.some((k, i) => i > 0 && k <= ks[i - 1]!))
    problems.push("givens.take: list the amounts from the smallest up, each once");
}

/** nameOf names the player who wins, "first" or "second" where the game gives no names. */
const nameOf = (players: readonly [string, string] | undefined, first: boolean): string =>
  (players ?? ["first", "second"])[first ? 0 : 1];

/** heapsOf lists the different heaps a task offers: its number options. */
const heapsOf = (offered: Offered): number[] => [
  ...new Set(offered.options.flatMap((o) => ("number" in o ? [o.number] : []))),
];

function checkLosingNumber(
  not: unknown,
  givens: unknown,
  scene: PilesScene | undefined,
  offered: Offered,
  problems: Problems,
): void {
  if (not !== undefined && not !== true) problems.push("question.not: must be true, or left out");
  if (scene) problems.push("scene: losing-number reads no scene; the givens tell the game");
  if (isObj(givens)) checkTold(givens, false, problems);
  else problems.push('givens: must be an object with take, as {"take": [1, 2, 3]}');
  offered.options.forEach((o, i) => {
    if ("number" in o) int(o.number, `options[${i}].number`, problems, 1, largestNumber);
  });
  if (heapsOf(offered).length < 2)
    problems.push("options: losing-number answers among the numbers offered; offer two or more");
}

function check(
  question: unknown,
  givens: unknown,
  scene: PilesScene | undefined,
  offered: Offered = nothing,
): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  if (ask === "losing-number") {
    checkLosingNumber(q.not, givens, scene, offered, problems);
    return problems;
  }
  if (ask === "move" && !scene && isObj(givens)) {
    checkTold(givens, true, problems);
    return problems;
  }
  if (ask === "outcome" && !scene && isObj(givens)) {
    checkHeaps(givens, problems);
    if (givens.players !== undefined) checkPlayers(givens.players, problems);
    return problems;
  }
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

/**
 * lossesOf tells for every heap from 0 to most whether the player to move loses from it: they do
 * when every amount they may take leaves a heap from which the other wins. An empty heap loses,
 * the other having taken the last one, or wins when the last one loses.
 */
function lossesOf(g: PilesGivens, most: number): boolean[] {
  const loses = [g.last !== "loses"];
  for (let heap = 1; heap <= most; heap++)
    loses.push(g.take.every((k) => k > heap || !loses[heap - k]));
  return loses;
}

/** takeFrom is the one amount that wins from the heap the givens tell. */
function takeFrom(g: PilesGivens): Proof {
  const heap = g.heap!;
  const loses = lossesOf(g, heap);
  const winning = g.take.filter((k) => k <= heap && loses[heap - k]);
  if (winning.length === 0) return solved({ text: "none" }, []);
  if (winning.length === 1) return solved({ number: winning[0]! }, []);
  return unsolved(
    `${winning.length} first moves win: ${listOf(winning.map(String))}`,
    [],
    winning.map((number) => ({ number })),
  );
}

/** losingNumber is the one heap offered from which the player who starts loses, or with not wins. */
function losingNumber(not: boolean, g: PilesGivens, offered: Offered): Proof {
  const heaps = heapsOf(offered);
  const loses = lossesOf(g, Math.max(...heaps));
  const fit = heaps.filter((heap) => loses[heap] !== not);
  if (fit.length === 1) return solved({ number: fit[0]! }, []);
  const what = not ? "good" : "bad";
  return unsolved(
    fit.length === 0
      ? `no heap offered is ${what} for the player who starts`
      : `${listOf(fit.map(String))} are ${what} for the player who starts`,
    [],
  );
}

function solve(
  scene: PilesScene | undefined,
  question: PilesQuestion,
  givens: PilesGivens | HeapsGivens | undefined,
  offered: Offered = nothing,
): Proof {
  if (question.ask === "losing-number")
    return givens ? losingNumber(question.not === true, givens as PilesGivens, offered) : noScene;
  if (!scene && question.ask === "outcome" && givens) {
    const g = givens as HeapsGivens;
    const { wins: first, even, odd } = heapsEnd(g);
    return solved(outcomeOf(nameOf(g.players, first), !(even && odd)), []);
  }
  if (!scene) return question.ask === "move" && givens ? takeFrom(givens as PilesGivens) : noScene;
  const s = scene;
  const reads = facts(s);
  const memo = new Map<string, boolean>();
  const start = startOf(s);
  switch (question.ask) {
    case "winner": {
      const first = wins(s, start, memo);
      return solved({ text: nameOf(s.players, first) }, s.players ? [...reads, "players"] : reads);
    }
    case "outcome": {
      // Who makes the last move, and so who wins, is told by whether the number of moves is even.
      const settled = new Set(lengthsOf(s, start).map((k) => k % 2)).size === 1;
      const value = outcomeOf(nameOf(s.players, wins(s, start, memo)), settled);
      return solved(value, s.players ? [...reads, "players"] : reads);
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
 * players, drawn or told by PilesGivens or HeapsGivens.
 */
export const pilesSolver: Solver<PilesScene, PilesQuestion, PilesGivens | HeapsGivens | undefined> =
  {
    name: "piles",
    kinds: ["piles"],
    questions: Object.keys(members),
    check,
    facts,
    solve,
  };
