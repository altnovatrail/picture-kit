// The numbers on a board that moves change: any two replaced by one until one is left, or some of
// them raised at once until all are alike. It tells which last number, or which common number, can
// come out.

import type { LineScene } from "../kinds/line.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems, wholeOf } from "../read.ts";

/** The members of ParityGivens that tell a board; which stand together is in ParityQuestion. */
export type BoardGivens = {
  /** The numbers on the board. */
  board?: number[];
  /** What is written in place of two numbers. */
  write?: "difference" | "sum";
  /** The sum is written less so many. */
  less?: number;
  /** The sum is written and so many more. */
  more?: number;
  /** Each move adds each to exactly to different numbers. */
  add?: { each: number; to: number };
};

const boardMost = 100;
const raisedMost = 50;

// --- the check -------------------------------------------------------------------------------

/** cardAt is the number a card of a row holds, 1 to 100, or nothing. */
function cardAt(scene: LineScene, i: number): number | undefined {
  const thing = scene.things![i]!;
  const held = typeof thing === "object" && "card" in thing ? wholeOf(thing.card) : undefined;
  return held !== undefined && held >= 1 && held <= boardMost ? held : undefined;
}

const bare = ["labels", "gaps", "lengths", "total", "jumps", "unseen"] as const;

/** checkCards reads the numbers of a board as a row of 3 to 12 cards. */
function checkCards(scene: LineScene, problems: Problems): void {
  if (scene.style !== "row") {
    problems.push(`style: can-it-be reads the cards of a row, style row, not ${scene.style}`);
    return;
  }
  for (const member of bare)
    if (scene[member] !== undefined)
      problems.push(`${member}: can-it-be reads the cards alone; leave ${member} out`);
  const things = scene.things!;
  if (things.length < 3) problems.push("things: can-it-be reads three cards or more");
  things.forEach((_, i) => {
    if (cardAt(scene, i) === undefined)
      problems.push(
        `things[${i}]: must be a card with a whole number from 1 to ${boardMost}, as {"card": "7"}`,
      );
  });
}

/** checkWrite reads the numbers two of which one replaces, on the scene's cards or in the givens. */
function checkWrite(g: Obj, scene: LineScene | undefined, problems: Problems): void {
  const before = problems.length;
  only(
    g,
    ["write", "less", "more", ...(scene ? [] : ["board"])],
    "givens",
    problems,
    scene
      ? "the board of can-it-be with a scene, which shows the numbers"
      : "the board of can-it-be",
  );
  if (scene) checkCards(scene, problems);
  else
    list(g.board, "givens.board", problems, 3, 12).forEach((v, i) => {
      int(v, `givens.board[${i}]`, problems, 1, boardMost);
    });
  const write = oneOf(g.write, ["difference", "sum"], "givens.write", problems);
  const told = (["less", "more"] as const).filter((m) => g[m] !== undefined);
  if (write === "difference") {
    for (const m of told)
      problems.push(`givens.${m}: goes with write "sum"; a difference is written as it is`);
    return;
  }
  if (told.length !== 1) problems.push('givens: write "sum" takes one of less and more');
  for (const m of told) int(g[m], `givens.${m}`, problems, 1, 9);
  if (problems.length > before || told[0] !== "less") return;
  const smallest = Math.min(...boardIn(scene, g as BoardGivens));
  if ((g.less as number) > smallest)
    problems.push(`givens.less: must not be larger than ${smallest}, the smallest number`);
}

/** checkAdd reads the numbers that moves raise. */
function checkAdd(g: Obj, problems: Problems): void {
  only(g, ["board", "add"], "givens", problems, "the givens that add tells");
  const board = list(g.board, "givens.board", problems, 3, 8);
  board.forEach((v, i) => {
    int(v, `givens.board[${i}]`, problems, 1, raisedMost);
  });
  if (!isObj(g.add)) {
    problems.push('givens.add: must be what a move adds and to how many, as {"each": 1, "to": 2}');
    return;
  }
  only(g.add, ["each", "to"], "givens.add", problems, "a move that adds");
  int(g.add.each, "givens.add.each", problems, 1, 9);
  if (board.length >= 3) int(g.add.to, "givens.add.to", problems, 2, board.length - 1);
}

/** tellsBoard tells whether givens are those of a board, not of moves or signs. */
export const tellsBoard = (g: Obj): boolean =>
  g.board !== undefined || g.write !== undefined || g.add !== undefined;

/** checkBoard checks the board of can-it-be. */
export function checkBoard(g: Obj, scene: LineScene | undefined, problems: Problems): void {
  if (g.add === undefined) {
    checkWrite(g, scene, problems);
    return;
  }
  if (scene) problems.push("scene: can-it-be with add reads no scene; the statement tells it all");
  checkAdd(g, problems);
}

// --- the solve -------------------------------------------------------------------------------

/** boardIn are the numbers on the board, on the scene's cards or in the givens. */
const boardIn = (scene: LineScene | undefined, g: BoardGivens): number[] =>
  scene ? scene.things!.map((_, i) => cardAt(scene, i)!) : g.board!;

/** differences are the numbers |a - b| with a of one list and b of another. */
function differences(a: readonly number[], b: readonly number[], into: Uint8Array): void {
  for (const x of a) for (const y of b) into[Math.abs(x - y)] = 1;
}

/**
 * lastByDifference are the numbers that can be left when any two are replaced by the larger less
 * the smaller. The last number is written for two that came each of a part of the board, so the
 * numbers of every set are the differences between those of its two parts, over every way of
 * splitting it in two, the smaller sets first. No number on the way is above the largest there.
 */
export function lastByDifference(board: readonly number[]): Set<number> {
  const all = 2 ** board.length - 1;
  const most = Math.max(...board);
  const comes: number[][] = [[]];
  for (let set = 1; set <= all; set++) {
    const first = set & -set;
    const rest = set ^ first;
    if (rest === 0) {
      comes.push([board[31 - Math.clz32(first)]!]);
      continue;
    }
    const into = new Uint8Array(most + 1);
    // Each split once: the part with the first number, and the other part, which is never empty.
    for (let other = rest; other > 0; other = (other - 1) & rest)
      differences(comes[set ^ other]!, comes[other]!, into);
    comes.push(Array.from(into).flatMap((can, v) => (can ? [v] : [])));
  }
  return new Set(comes[all]);
}

/**
 * raised tells whether moves can bring every number to n, each move adding each to exactly to
 * different numbers: every gap is made of whole steps, all the steps make whole moves, and no
 * number takes a step more often than there are moves. Then the moves can be dealt out: the steps,
 * number after number, put into the moves in turn, never give one move a number twice.
 */
function raised(board: readonly number[], add: { each: number; to: number }, n: number): boolean {
  const steps = board.map((v) => (n - v) / add.each);
  if (!steps.every((s) => s >= 0 && Number.isInteger(s))) return false;
  const moves = steps.reduce((sum, s) => sum + s, 0) / add.to;
  return Number.isInteger(moves) && steps.every((s) => s <= moves);
}

/** boardGives tells which numbers can come out of the board of can-it-be. */
export function boardGives(scene: LineScene | undefined, g: BoardGivens): (n: number) => boolean {
  const board = boardIn(scene, g);
  if (g.add) return (n) => raised(board, g.add!, n);
  if (g.write === "difference") {
    const last = lastByDifference(board);
    return (n) => last.has(n);
  }
  // Whatever two are taken, a move changes the sum of the board by the same.
  const change = (g.more ?? 0) - (g.less ?? 0);
  const last = board.reduce((sum, v) => sum + v, 0) + change * (board.length - 1);
  return (n) => n === last;
}
