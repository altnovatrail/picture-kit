import {
  attackedBy,
  boardOf,
  type ChessScene,
  isFree,
  type Piece,
  pieceCells,
  shownBy,
} from "../kinds/chess.ts";
import {
  attacksOf,
  type Board,
  cellAt,
  indexOf,
  type PieceName,
  pieceNames,
  type Side,
  stepsOf,
} from "../kinds/chess-parts.ts";
import { int, oneOf, type Problems } from "../read.ts";
import { among, checkNumbers, numbersOf } from "./among.ts";
import {
  noScene,
  nothing,
  type Offered,
  type Proof,
  type Solver,
  solved,
  unsolved,
} from "./proof.ts";
import { askOf, flagOf, noGivens, sceneless } from "./question.ts";

/**
 * The questions of a board of chess. A piece moves and attacks as the kind
 * says: a move goes to an empty cell, and a piece never takes another. A
 * cell is named as the board names it, "b1"; `of` is the cell of the piece
 * asked about, and may be left out when one piece stands on the board.
 *
 * Of the pieces as they stand:
 *
 * - `attacks`: how many cells the piece `of` attacks, with a piece or
 *   empty, a number.
 * - `safe-cells`: how many empty cells no piece attacks, a number.
 * - `all-attacked`: whether the pieces attack every empty cell, a truth.
 * - `peaceful`: whether no piece attacks another, a truth.
 *
 * Of moves, other pieces standing still; with `safe`, the piece never stops
 * on a cell a piece of the other colour attacks:
 *
 * - `fewest-moves`: the fewest moves that take the piece `of` to the cell
 *   `to`, a number; or, with no `to`, that take the pieces, one move at a
 *   time, to the goal drawn, pieces of one kind and colour alike, a number.
 *   It has no answer when no moves get there.
 * - `can-reach`: whether moves get there at all, a truth.
 * - `reach-count`: how many cells, its own not counted, the piece `of` can
 *   get to in at most `within` moves, or in any number of moves when it is
 *   left out, a number.
 * - `can-tour`: whether the king or knight `of`, alone on the board, can go
 *   on to stand on every other cell a piece may stand on, each once, a move
 *   at a time — from the start of the path drawn, the path's cells counted
 *   as visited already; with `closed`, its last move then ends one move from
 *   where it started; a truth.
 * - `moves-can-be`: which of the numbers a task offers can be the number of
 *   moves that take the piece `of`, a king or a knight alone on the board, to
 *   the cell `to`, its own cell too, or with `not` true which one never can; a
 *   number, that option. A cell may be entered again. It reads two or more
 *   different number options, whole ones from 1 to 100, passes over options of
 *   another kind, and proves nothing where none of them answers, or more than
 *   one does. Refused with a goal.
 *
 * Of a board with no piece, the pieces placed by the question, all of the
 * kind `piece`:
 *
 * - `most`: the most of them the board's cells can hold with no two
 *   attacking each other, a number.
 * - `fewest-cover`: the fewest of them that stand on or attack every cell a
 *   piece may stand on, a number.
 *
 * Of a board of 2 to 8 cells a side with no piece, no marks and no goal:
 *
 * - `most-dominoes`: the most dominoes that lie on it at once, each on two
 *   cells that share a side, no cell covered twice and none that is cut out or
 *   blocked covered at all, a number.
 *
 * The searches are bounded: moves to the goal try at most 200 000 places of
 * the pieces; a tour, at most 2 000 000 steps of the walk, a knight's turned
 * back at once when the cells of its two colours cannot take turns; `most`
 * and `fewest-cover`, at most 1 000 000 tries of a cell. `most` splits the
 * cells into lines and blocks no two cells of which may both hold a piece —
 * a row for rooks, a diagonal for bishops, a square of four for kings, a
 * pair for knights — and gives up a try once even a piece in every one of
 * them left would not beat the best found. A search that stops at its bound
 * has no proof.
 */
export type ChessQuestion =
  | { ask: "attacks"; of?: string }
  | { ask: "safe-cells" | "all-attacked" | "peaceful" }
  | { ask: "fewest-moves" | "can-reach"; of?: string; to?: string; safe?: boolean }
  | { ask: "reach-count"; of?: string; within?: number; safe?: boolean }
  | { ask: "can-tour"; of?: string; closed?: boolean }
  | { ask: "moves-can-be"; of?: string; to: string; not?: boolean }
  | { ask: "most-dominoes" }
  | { ask: "most" | "fewest-cover"; piece: PieceName };

const members = {
  attacks: ["of"],
  "safe-cells": [],
  "all-attacked": [],
  peaceful: [],
  "fewest-moves": ["of", "to", "safe"],
  "can-reach": ["of", "to", "safe"],
  "reach-count": ["of", "within", "safe"],
  "can-tour": ["of", "closed"],
  most: ["piece"],
  "fewest-cover": ["piece"],
  "moves-can-be": ["of", "to", "not"],
  "most-dominoes": [],
} as const;
type Ask = keyof typeof members;

/** The bounds of the searches. */
export const bounds = { places: 200_000, steps: 2_000_000, tries: 1_000_000 };

const mostWithin = 20;
const movesMost = 100;
const dominoSide = 8;
const seen: readonly Ask[] = ["attacks", "safe-cells", "all-attacked", "peaceful"];

// --- the check --------------------------------------------------------------------------------

/** checkOf reads the piece a question is about: the cell `of`, or the one piece on the board. */
function checkOf(q: Record<string, unknown>, s: ChessScene, problems: Problems): void {
  const pieces = s.pieces ?? [];
  if (pieces.length === 0) {
    problems.push(`pieces: ${String(q.ask)} reads a piece, and no piece stands on the board`);
    return;
  }
  if (q.of === undefined) {
    if (pieces.length > 1)
      problems.push(
        `question.of: ${pieces.length} pieces stand on the board; name the cell of the one asked about`,
      );
    return;
  }
  if (!cellAt(q.of, s.rows, s.cols))
    problems.push(`question.of: must name a cell of the board, as "${pieces[0]!.at}"`);
  else if (!pieces.some((p) => p.at === q.of))
    problems.push(`question.of: no piece stands on ${String(q.of)}`);
}

function checkTo(q: Record<string, unknown>, s: ChessScene, problems: Problems): void {
  if (s.goal) {
    if (q.to !== undefined) problems.push("question.to: the scene draws a goal; leave to out");
    if (q.of !== undefined) problems.push("question.of: the goal moves every piece; leave of out");
    if (q.safe !== undefined)
      problems.push("question.safe: the goal moves every piece, and no piece stays to attack");
    return;
  }
  checkOf(q, s, problems);
  if (q.to === undefined) {
    problems.push("question.to: name the cell to reach, or draw a goal");
    return;
  }
  const i = checkCell(q.to, s, problems);
  if (i !== undefined && boardOf(s).piece[i] !== undefined)
    problems.push(`question.to: ${String(q.to)} holds a piece`);
}

/** checkCell reads the cell `to` as one a piece may stand on, and gives it from 0. */
function checkCell(to: unknown, s: ChessScene, problems: Problems): number | undefined {
  const at = cellAt(to, s.rows, s.cols);
  if (!at) {
    problems.push('question.to: must name a cell of the board, as "e5"');
    return undefined;
  }
  const b = boardOf(s);
  const i = indexOf(b, at[0], at[1]);
  if (isFree(b, i)) return i;
  problems.push(`question.to: ${String(to)} is ${b.on[i] ? "blocked" : "cut out of the board"}`);
  return undefined;
}

function checkSafe(q: Record<string, unknown>, s: ChessScene, problems: Problems): void {
  flagOf(q.safe, "question.safe", problems);
  if (q.safe !== true || problems.length > 0) return;
  const b = boardOf(s);
  const enemy = otherSide(b.side[pieceAt(s, b, q.of as string | undefined)]!);
  if (!b.side.includes(enemy))
    problems.push(`question.safe: no ${enemy} piece stands to attack a cell`);
  else if (s.attacked && shownBy(s) !== enemy)
    problems.push(
      `attacked: safe keeps off the cells the ${enemy} pieces attack; show those, as "attacked": "${enemy}"`,
    );
}

const otherSide = (side: Side): Side => (side === "white" ? "black" : "white");

function checkTour(q: Record<string, unknown>, s: ChessScene, problems: Problems): void {
  flagOf(q.closed, "question.closed", problems);
  checkWalker("a tour is walked", q, s, problems);
}

/** checkWalker reads the piece of a question that a king or a knight alone on the board answers. */
function checkWalker(
  what: string,
  q: Record<string, unknown>,
  s: ChessScene,
  problems: Problems,
): void {
  checkOf(q, s, problems);
  const pieces = s.pieces ?? [];
  if (pieces.length > 1) problems.push(`pieces: ${what} by one piece alone on the board`);
  else if (pieces.length === 1 && !["king", "knight"].includes(pieces[0]!.piece))
    problems.push(
      `pieces[0].piece: ${what} by a king or a knight, one cell a move, and this is a ${pieces[0]!.piece}`,
    );
}

function checkMovesCanBe(
  q: Record<string, unknown>,
  s: ChessScene,
  offered: Offered,
  problems: Problems,
): void {
  flagOf(q.not, "question.not", problems);
  checkWalker("the moves of moves-can-be are made", q, s, problems);
  checkCell(q.to, s, problems);
  if (s.goal) problems.push("goal: moves-can-be goes to the cell to; leave the goal out");
  checkNumbers("moves-can-be", offered, 1, movesMost, problems);
}

function checkDominoes(s: ChessScene, problems: Problems): void {
  if (Math.max(s.rows, s.cols) > dominoSide)
    problems.push(`rows, cols: most-dominoes reads a board of at most ${dominoSide} cells a side`);
  for (const m of ["pieces", "marks", "goal"] as const)
    if (s[m] !== undefined)
      problems.push(`${m}: most-dominoes covers a board that holds nothing; leave ${m} out`);
}

function check(
  question: unknown,
  givens: unknown,
  scene: ChessScene | undefined,
  offered: Offered = nothing,
): string[] {
  const problems: Problems = [];
  noGivens(givens, problems);
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  if (!scene) {
    sceneless(ask, "a board of chess", problems);
    return problems;
  }
  if (scene.attacked && seen.includes(ask))
    problems.push(`attacked: the picture marks the attacked cells, which answer ${ask}`);
  if (ask === "attacks") checkOf(q, scene, problems);
  if ((ask === "safe-cells" || ask === "all-attacked" || ask === "peaceful") && !scene.pieces)
    problems.push(`pieces: ${ask} reads the pieces, and no piece stands on the board`);
  if (ask === "fewest-moves" || ask === "can-reach") {
    checkTo(q, scene, problems);
    if (!scene.goal) checkSafe(q, scene, problems);
  }
  if (ask === "reach-count") {
    checkOf(q, scene, problems);
    checkSafe(q, scene, problems);
    if (q.within !== undefined) int(q.within, "question.within", problems, 1, mostWithin);
  }
  if (ask === "can-tour") checkTour(q, scene, problems);
  if (ask === "moves-can-be") checkMovesCanBe(q, scene, offered, problems);
  if (ask === "most-dominoes") checkDominoes(scene, problems);
  if (ask === "most" || ask === "fewest-cover") {
    oneOf(q.piece, pieceNames, "question.piece", problems);
    if (scene.pieces)
      problems.push(`pieces: ${ask} places its own pieces on an empty board; leave pieces out`);
  }
  return problems;
}

// --- moves of one piece -----------------------------------------------------------------------

/** pieceAt is the cell of the piece a question is about, from 0. */
function pieceAt(s: ChessScene, b: Board, of: string | undefined): number {
  if (of === undefined) return pieceCells(b)[0]!;
  const [c, r] = cellAt(of, s.rows, s.cols)!;
  return indexOf(b, c, r);
}

/**
 * distancesOf gives the fewest moves of the piece on cell `from` to each
 * cell, -1 where it never gets: the other pieces stand still, and with
 * `safe` it never stops on a cell the pieces of the other colour attack.
 */
export function distancesOf(b: Board, from: number, safe: boolean): number[] {
  const piece = b.piece[from]!;
  const rest: Board = {
    ...b,
    piece: b.piece.map((p, i) => (i === from ? undefined : p)),
    side: b.side.map((p, i) => (i === from ? undefined : p)),
  };
  const danger = safe ? attackedBy(rest, otherSide(b.side[from]!)) : new Set<number>();
  const far = b.piece.map(() => -1);
  far[from] = 0;
  let layer = [from];
  for (let d = 1; layer.length > 0; d++) {
    const next: number[] = [];
    for (const i of layer)
      for (const j of stepsOf(rest, piece, i)) {
        if (far[j] !== -1 || danger.has(j)) continue;
        far[j] = d;
        next.push(j);
      }
    layer = next;
  }
  return far;
}

/** walksTo lists, for each number of moves up to most, whether so many end on the cell `to`, cells entered again allowed. */
function walksTo(b: Board, from: number, to: number, most: number): boolean[] {
  const empty: Board = { ...b, piece: b.piece.map(() => undefined) };
  const out = [from === to];
  let on = new Set([from]);
  for (let k = 1; k <= most; k++) {
    on = new Set([...on].flatMap((i) => attacksOf(empty, b.piece[from]!, i)));
    out.push(on.has(to));
  }
  return out;
}

// --- moves to the goal ------------------------------------------------------------------------

type Found = { moves: number; stopped: boolean };

/**
 * goalMoves finds the fewest moves, one piece at a time, from the pieces as
 * they stand to the goal, pieces of one kind and colour alike: each place
 * of the pieces is tried once, nearest first, at most `most` of them.
 */
export function goalMoves(s: ChessScene, most = bounds.places): Found {
  const board = boardOf(s);
  const kindOf = (p: { color?: string; piece: string }) => `${p.color ?? "black"} ${p.piece}`;
  const pieces = s.pieces ?? [];
  const order = [...new Set(pieces.map((p) => kindOf(p)))];
  const pieceOf = order.map((k) => pieces.find((p) => kindOf(p) === k)!.piece);
  // A place of the pieces: for each kind and colour of `order`, its cells, sorted.
  const placeOf = (list: readonly Piece[]): number[][] =>
    order.map((k) =>
      list
        .filter((p) => kindOf(p) === k)
        .map((p) => {
          const [c, r] = cellAt(p.at, s.rows, s.cols)!;
          return indexOf(board, c, r);
        })
        .sort((a, b) => a - b),
    );
  const keyOf = (place: readonly number[][]) => place.map((cells) => cells.join(".")).join("|");
  const first = placeOf(pieces);
  const want = keyOf(placeOf(s.goal ?? []));
  const tried = new Set([keyOf(first)]);
  let layer = [first];
  for (let depth = 0; layer.length > 0; depth++) {
    if (layer.some((p) => keyOf(p) === want)) return { moves: depth, stopped: false };
    const next: number[][][] = [];
    for (const place of layer) {
      const piece: (PieceName | undefined)[] = board.piece.map(() => undefined);
      place.forEach((cells, k) => {
        for (const i of cells) piece[i] = pieceOf[k];
      });
      const b: Board = { ...board, piece };
      for (const [k, cells] of place.entries())
        for (const [m, from] of cells.entries())
          for (const to of stepsOf(b, pieceOf[k]!, from)) {
            const moved = place.map((cs, kk) =>
              kk === k ? cs.map((c, mm) => (mm === m ? to : c)).sort((x, y) => x - y) : cs,
            );
            const key = keyOf(moved);
            if (tried.has(key)) continue;
            if (tried.size >= most) return { moves: -1, stopped: true };
            tried.add(key);
            next.push(moved);
          }
    }
    layer = next;
  }
  return { moves: -1, stopped: false };
}

// --- a tour -----------------------------------------------------------------------------------

/**
 * tourOf tells whether the piece on cell `from` can stand on every free
 * cell not in `visited` once, a move at a time, ending one move from `home`
 * when `closed`; true, false, or undefined when the walk stops at `most`
 * steps.
 */
export function tourOf(
  b: Board,
  from: number,
  visited: readonly number[],
  closed: boolean,
  home: number,
  most = bounds.steps,
): boolean | undefined {
  const piece = b.piece[from]!;
  const empty: Board = { ...b, piece: b.piece.map(() => undefined) };
  const near = b.piece.map((_, i) => (isFree(b, i) ? attacksOf(empty, piece, i) : []));
  const done = b.piece.map(() => false);
  for (const i of [...visited, from]) done[i] = true;
  const left = () => near.filter((_, i) => isFree(b, i) && !done[i]).length;
  let remaining = left();
  if (remaining === 0) return !closed || near[from]!.includes(home);
  if (piece === "knight" && !coloursAlternate(b, done, from, remaining)) return false;
  // free[v] is how many cells not yet visited are one move from v.
  const free = near.map((cells) => cells.filter((j) => !done[j]).length);
  let steps = 0;
  const walk = (at: number): boolean | undefined => {
    if (remaining === 0) return !closed || near[at]!.includes(home);
    if (++steps > most) return undefined;
    const next = near[at]!.filter((j) => !done[j]).sort((x, y) => free[x]! - free[y]! || x - y);
    // A cell no other cell left leads to can only be the last; two such leave no tour.
    const dead = next.filter((j) => free[j] === 0);
    if (dead.length > 1 || (dead.length === 1 && remaining > 1)) return false;
    for (const j of next) {
      done[j] = true;
      remaining--;
      for (const k of near[j]!) free[k]!--;
      const found = walk(j);
      for (const k of near[j]!) free[k]!++;
      remaining++;
      done[j] = false;
      if (found !== false) return found;
    }
    return false;
  };
  return walk(from);
}

/** colourOf is a cell's colour on a chessboard, 0 grey as a1, or 1. */
const colourOf = (b: Board, i: number): number => ((i % b.cols) + Math.floor(i / b.cols)) % 2;

/** coloursAlternate tells whether a knight on `from` could stand on the cells left in turn by colour: it changes colour at every move. */
function coloursAlternate(b: Board, done: boolean[], from: number, remaining: number): boolean {
  const own = done.filter(
    (d, i) => !d && isFree(b, i) && colourOf(b, i) === colourOf(b, from),
  ).length;
  return own === Math.floor(remaining / 2) && remaining - own === Math.ceil(remaining / 2);
}

// --- pieces placed by the question ------------------------------------------------------------

/** seesOf lists, for each free cell, the free cells a piece of a kind there attacks on the empty board. */
function seesOf(b: Board, piece: PieceName): number[][] {
  const empty: Board = { ...b, piece: b.piece.map(() => undefined) };
  return b.piece.map((_, i) => (isFree(b, i) ? attacksOf(empty, piece, i) : []));
}

/**
 * mostApart finds the most pieces of a kind that the free cells can hold
 * with no two attacking, trying at most `most` cells; -1 when it stops.
 * Pieces of one kind attack each other exactly when they are on one line
 * with no blocked cell between, or a step apart, so the empty board's
 * attacks decide it.
 */
export function mostApart(b: Board, piece: PieceName, most = bounds.tries): number {
  const sees = seesOf(b, piece);
  const free = sees.flatMap((_, i) => (isFree(b, i) ? [i] : []));
  // Blocks: each a set of free cells any two of which attack each other.
  const blocks: number[][] = [];
  const inBlock = new Set<number>();
  for (const i of free) {
    if (inBlock.has(i)) continue;
    const block = [i];
    for (const j of free)
      if (!inBlock.has(j) && j !== i && block.every((k) => sees[k]!.includes(j))) block.push(j);
    for (const k of block) inBlock.add(k);
    blocks.push(block);
  }
  const hit = b.piece.map(() => 0);
  let best = 0;
  let tries = 0;
  const open = (k: number) => blocks[k]!.some((i) => hit[i] === 0);
  const place = (k: number, placed: number): boolean => {
    if (k === blocks.length) {
      best = Math.max(best, placed);
      return true;
    }
    let bound = placed;
    for (let m = k; m < blocks.length; m++) if (open(m)) bound++;
    if (bound <= best) return true;
    for (const i of blocks[k]!) {
      if (hit[i] !== 0) continue;
      if (++tries > most) return false;
      hit[i]!++;
      for (const j of sees[i]!) hit[j]!++;
      const going = place(k + 1, placed + 1);
      hit[i]!--;
      for (const j of sees[i]!) hit[j]!--;
      if (!going) return false;
    }
    return place(k + 1, placed);
  };
  return place(0, 0) ? best : -1;
}

/**
 * fewestCover finds the fewest pieces of a kind that stand on or attack
 * every free cell, trying at most `most` cells; -1 when it stops. Each try
 * covers the first cell not yet covered, by each cell that covers it.
 */
export function fewestCover(b: Board, piece: PieceName, most = bounds.tries): number {
  const sees = seesOf(b, piece);
  const free = sees.flatMap((_, i) => (isFree(b, i) ? [i] : []));
  const covers = sees.map((cells, i) => (isFree(b, i) ? [i, ...cells] : []));
  const coveredBy = b.piece.map((): number[] => []);
  for (const i of free) for (const j of covers[i]!) coveredBy[j]!.push(i);
  const widest = Math.max(...covers.map((c) => c.length));
  const times = b.piece.map(() => 0);
  let bare = free.length;
  let tries = 0;
  const cover = (pieces: number): boolean | undefined => {
    if (bare === 0) return true;
    if (pieces === 0 || bare > pieces * widest) return false;
    const first = free.find((i) => times[i] === 0)!;
    for (const i of coveredBy[first]!) {
      if (++tries > most) return undefined;
      for (const j of covers[i]!) if (times[j]!++ === 0) bare--;
      const found = cover(pieces - 1);
      for (const j of covers[i]!) if (--times[j]! === 0) bare++;
      if (found !== false) return found;
    }
    return false;
  };
  for (let k = 1; k <= free.length; k++) {
    const found = cover(k);
    if (found === undefined) return -1;
    if (found) return k;
  }
  return free.length;
}

// --- dominoes ---------------------------------------------------------------------------------

/**
 * mostDominoes finds the most dominoes that lie on the free cells, two cells that share a side to
 * each: a domino covers a cell of either colour of a chessboard, so each grey cell in turn looks
 * for a white one, and one that is taken is given up when the grey cell that holds it finds
 * another.
 */
export function mostDominoes(b: Board): number {
  const free = b.on.flatMap((_, i) => (isFree(b, i) ? [i] : []));
  const beside = (i: number, j: number) => {
    const across = Math.abs((i % b.cols) - (j % b.cols));
    return across + Math.abs(Math.floor(i / b.cols) - Math.floor(j / b.cols)) === 1;
  };
  const held = new Map<number, number>();
  const lay = (grey: number, tried: Set<number>): boolean => {
    for (const white of free) {
      if (tried.has(white) || !beside(grey, white)) continue;
      tried.add(white);
      const holder = held.get(white);
      if (holder !== undefined && !lay(holder, tried)) continue;
      held.set(white, grey);
      return true;
    }
    return false;
  };
  return free.filter((i) => colourOf(b, i) === 0 && lay(i, new Set())).length;
}

// --- the answers ------------------------------------------------------------------------------

function boardReads(s: ChessScene): string[] {
  return ["rows", "cols", ...(s.off ? ["off"] : []), ...(s.blocked ? ["blocked"] : [])];
}

function movesProof(
  s: ChessScene,
  q: ChessQuestion & { ask: "fewest-moves" | "can-reach" },
): Proof {
  const reads = [...boardReads(s), "pieces"];
  if (s.goal) {
    reads.push("goal");
    const found = goalMoves(s);
    if (found.stopped)
      return unsolved(`the search stops at ${bounds.places} places of the pieces`, reads);
    if (q.ask === "can-reach") return solved({ truth: found.moves >= 0 }, reads);
    if (found.moves < 0) return unsolved("no moves take the pieces to the goal", reads);
    return solved({ number: found.moves }, reads);
  }
  if (s.marks?.some((m) => m.at === q.to)) reads.push("marks");
  if (q.safe) reads.push(...(s.attacked ? ["attacked"] : []));
  const b = boardOf(s);
  const from = pieceAt(s, b, q.of);
  const [c, r] = cellAt(q.to, s.rows, s.cols)!;
  const far = distancesOf(b, from, q.safe === true)[indexOf(b, c, r)]!;
  if (q.ask === "can-reach") return solved({ truth: far >= 0 }, reads);
  if (far < 0) return unsolved(`no moves take the ${b.piece[from]} to ${q.to}`, reads);
  return solved({ number: far }, reads);
}

function seenProof(s: ChessScene, q: ChessQuestion & { ask: (typeof seen)[number] }): Proof {
  const reads = [...boardReads(s), "pieces"];
  const b = boardOf(s);
  if (q.ask === "attacks") {
    const at = pieceAt(s, b, q.of);
    return solved({ number: attacksOf(b, b.piece[at]!, at).length }, reads);
  }
  const hit = attackedBy(b);
  if (q.ask === "peaceful")
    return solved({ truth: pieceCells(b).every((i) => !hit.has(i)) }, reads);
  const safe = b.piece.filter((p, i) => isFree(b, i) && p === undefined && !hit.has(i)).length;
  if (q.ask === "safe-cells") return solved({ number: safe }, reads);
  return solved({ truth: safe === 0 }, reads);
}

function reachProof(s: ChessScene, q: { of?: string; within?: number; safe?: boolean }): Proof {
  const reads = [...boardReads(s), "pieces", ...(q.safe && s.attacked ? ["attacked"] : [])];
  const b = boardOf(s);
  const far = distancesOf(b, pieceAt(s, b, q.of), q.safe === true);
  const within = q.within ?? Number.POSITIVE_INFINITY;
  return solved({ number: far.filter((d) => d > 0 && d <= within).length }, reads);
}

function tourProof(s: ChessScene, q: { of?: string; closed?: boolean }): Proof {
  const reads = [...boardReads(s), "pieces", ...(s.path ? ["path"] : [])];
  const b = boardOf(s);
  const from = pieceAt(s, b, q.of);
  const visited = (s.path ?? []).slice(0, -1).map((name) => {
    const [c, r] = cellAt(name, s.rows, s.cols)!;
    return indexOf(b, c, r);
  });
  const found = tourOf(b, from, visited, q.closed === true, visited[0] ?? from);
  if (found === undefined) return unsolved(`the search stops at ${bounds.steps} steps`, reads);
  return solved({ truth: found }, reads);
}

function movesCanBeProof(
  s: ChessScene,
  q: ChessQuestion & { ask: "moves-can-be" },
  offered: Offered,
): Proof {
  const reads = [...boardReads(s), "pieces"];
  if (s.marks?.some((m) => m.at === q.to)) reads.push("marks");
  const b = boardOf(s);
  const [c, r] = cellAt(q.to, s.rows, s.cols)!;
  const numbers = numbersOf(offered);
  const can = walksTo(b, pieceAt(s, b, q.of), indexOf(b, c, r), Math.max(...numbers));
  return among(numbers, (n) => can[n]!, q.not === true, reads);
}

function placedProof(s: ChessScene, q: { ask: "most" | "fewest-cover"; piece: PieceName }): Proof {
  const reads = boardReads(s);
  const b = boardOf(s);
  const found = q.ask === "most" ? mostApart(b, q.piece) : fewestCover(b, q.piece);
  if (found < 0) return unsolved(`the search stops at ${bounds.tries} tries`, reads);
  return solved({ number: found }, reads);
}

function solve(
  scene: ChessScene | undefined,
  q: ChessQuestion,
  _givens?: unknown,
  offered: Offered = nothing,
): Proof {
  if (!scene) return noScene;
  switch (q.ask) {
    case "attacks":
    case "safe-cells":
    case "all-attacked":
    case "peaceful":
      return seenProof(scene, q);
    case "fewest-moves":
    case "can-reach":
      return movesProof(scene, q);
    case "reach-count":
      return reachProof(scene, q);
    case "can-tour":
      return tourProof(scene, q);
    case "moves-can-be":
      return movesCanBeProof(scene, q, offered);
    case "most-dominoes":
      return solved({ number: mostDominoes(boardOf(scene)) }, boardReads(scene));
    default:
      return placedProof(scene, q);
  }
}

/** The facts of a board of chess: its size, its gaps and blocked cells, the pieces, and what else it shows. */
function facts(scene: ChessScene): string[] {
  return [
    ...boardReads(scene),
    ...(["pieces", "attacked", "marks", "path", "goal"] as const).filter(
      (m) => scene[m] !== undefined && scene[m] !== false,
    ),
  ];
}

/** chessSolver answers the questions of a board of chess: ChessQuestion. */
export const chessSolver: Solver<ChessScene, ChessQuestion, Record<string, never>> = {
  name: "chess",
  kinds: ["chess"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
