import {
  type CountersScene,
  counterCount,
  isPile,
  nextRows,
  numberOf,
  type Row,
  rowOf,
} from "../kinds/counters.ts";
import type { Problems } from "../read.ts";
import { listOf } from "../words.ts";
import { noScene, type Proof, type Solver, solved, unsolved } from "./proof.ts";
import { askOf, noGivens, sceneless } from "./question.ts";

/**
 * The questions of a row of counters and its moves. A move is one of those
 * the scene draws, done to one counter, a pair or a swap at a time, and the
 * rows are reached by moves one after another.
 *
 * `to` names the row to reach: `goal`, the goal drawn under the row, when
 * the scene draws one, and then it may be left out; `sorted`, the counters'
 * numbers from the smallest on the left, in a row with no empty cell, each
 * counter a card or a labelled ball or shape with a number; `piles`, every
 * counter in a pile of two, in the game of piles; `one`, one counter left,
 * in the game of captures.
 *
 * - `fewest-moves`: the fewest moves that reach `to`, a number; it has no
 *   answer when no moves reach it.
 * - `can-reach`: whether moves reach `to` at all, a truth.
 * - `first-move`: the cell, by its number, of the counter that moves first
 *   in every way of reaching `to` in the fewest moves, a number; when the
 *   fewest ways begin in different cells, it cannot be told.
 * - `fewest-left`: in the game of captures, the fewest counters any moves
 *   leave, a number.
 *
 * Every question reads the row, the moves and the ways, and the goal when
 * it reaches the goal. The rows are tried nearest first, each once, at most
 * 200 000 of them; a search that would try more stops, and has no proof
 * then.
 */
export type CountersQuestion =
  | { ask: "fewest-moves" | "can-reach" | "first-move"; to?: Target }
  | { ask: "fewest-left" };

export const targets = ["goal", "sorted", "piles", "one"] as const;
type Target = (typeof targets)[number];

const members = {
  "fewest-moves": ["to"],
  "can-reach": ["to"],
  "first-move": ["to"],
  "fewest-left": [],
} as const;

/** The most rows a search tries. */
export const bound = 200_000;

// --- the check --------------------------------------------------------------------------------

function checkTarget(to: Target, scene: CountersScene, problems: Problems): void {
  if (to !== "goal" && scene.goal)
    problems.push(`goal: the question reaches ${to}, not the goal; leave the goal out`);
  if (to === "goal" && !scene.goal) problems.push("question.to: the scene draws no goal");
  if (to === "sorted") {
    if (scene.cells.includes(null))
      problems.push("cells: sorted puts the counters in order in a row with no empty cell");
    const bare = scene.cells.findIndex(
      (c) => c !== null && (isPile(c) || numberOf(c) === undefined),
    );
    if (bare >= 0)
      problems.push(
        `cells[${bare}]: sorted reads the counters' numbers, each a card or a labelled ball or shape`,
      );
  }
  if (to === "piles" && !scene.moves.includes("pile"))
    problems.push("question.to: piles are made in the game of piles, with the move pile");
  if (to === "one" && !scene.moves.includes("capture"))
    problems.push(
      "question.to: one counter is left in the game of captures, with the move capture",
    );
}

function check(question: unknown, givens: unknown, scene: CountersScene | undefined): string[] {
  const problems: Problems = [];
  noGivens(givens, problems);
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  if (!scene) {
    sceneless(ask, "a scene of counters", problems);
    return problems;
  }
  if (ask === "fewest-left") {
    if (!scene.moves.includes("capture"))
      problems.push("moves: fewest-left reads the game of captures, with the move capture");
    if (scene.goal) problems.push("goal: fewest-left reaches no goal; leave it out");
    return problems;
  }
  if (q.to === undefined) {
    if (!scene.goal)
      problems.push(`question.to: the scene draws no goal; name one of ${targets.join(", ")}`);
    return problems;
  }
  const before = problems.length;
  const to = targets.includes(q.to as Target) ? (q.to as Target) : undefined;
  if (to === undefined) problems.push(`question.to: must be one of ${targets.join(", ")}`);
  if (problems.length > before || to === undefined) return problems;
  checkTarget(to, scene, problems);
  return problems;
}

// --- the search -------------------------------------------------------------------------------

type Found = {
  /** The fewest moves to a row the goal accepts, or -1 when none is reached. */
  moves: number;
  /** The cells the first moves of the fewest ways start from, from 0. */
  firsts: Set<number>;
  /** The fewest counters a row reached holds. */
  least: number;
  /** Whether the search stopped at its bound before it tried every row. */
  stopped: boolean;
};

/**
 * search tries the rows a scene's moves reach from its own, nearest first,
 * each once: the first layer that holds a row the goal accepts gives the
 * fewest moves, and the first moves of all the ways that reach it. With no
 * goal it tries every row, for the fewest counters left.
 */
export function search(scene: CountersScene, goal?: (row: Row) => boolean, most = bound): Found {
  const start = rowOf(scene, scene.cells);
  const key = (row: Row) => String.fromCharCode(...row);
  // Each row of the layer keeps the cells its fewest ways first move from, a bit for each cell.
  const seen = new Set<string>([key(start)]);
  let layer = new Map<string, { row: Row; firsts: number }>([
    [key(start), { row: start, firsts: 0 }],
  ]);
  let least = counterCount(start);
  for (let depth = 0; layer.size > 0; depth++) {
    const hits = goal ? [...layer.values()].filter((r) => goal(r.row)) : [];
    if (hits.length > 0) {
      const mask = hits.reduce((all, r) => all | r.firsts, 0);
      const firsts = new Set(start.flatMap((_, i) => ((mask >> i) & 1 ? [i] : [])));
      return { moves: depth, firsts, least, stopped: false };
    }
    const next = new Map<string, { row: Row; firsts: number }>();
    for (const { row, firsts } of layer.values())
      for (const step of nextRows(scene, row)) {
        const k = key(step.to);
        const into = depth === 0 ? 1 << step.from : firsts;
        const known = next.get(k);
        if (known) known.firsts |= into;
        if (seen.has(k)) continue;
        if (seen.size >= most) return { moves: -1, firsts: new Set(), least, stopped: true };
        seen.add(k);
        next.set(k, { row: step.to, firsts: into });
        least = Math.min(least, counterCount(step.to));
      }
    layer = next;
  }
  return { moves: -1, firsts: new Set(), least, stopped: false };
}

/** goalOf is the test of a row that the question reaches. */
function goalOf(scene: CountersScene, to: Target): (row: Row) => boolean {
  if (to === "goal") {
    const want = rowOf(scene, scene.goal!).join(",");
    return (row) => row.join(",") === want;
  }
  if (to === "piles") return (row) => row.every((v) => v === 0 || v % 2 === 1);
  if (to === "one") return (row) => counterCount(row) === 1;
  const numbers = new Map(
    rowOf(scene, scene.cells).map((v, i) => [v, numberOf(scene.cells[i] as never)!]),
  );
  return (row) => row.every((v, i) => i === 0 || numbers.get(row[i - 1]!)! <= numbers.get(v)!);
}

const said: Record<Target, string> = {
  goal: "the goal",
  sorted: "the counters in order",
  piles: "every counter in a pile of two",
  one: "one counter left",
};

function solve(scene: CountersScene | undefined, question: CountersQuestion): Proof {
  if (!scene) return noScene;
  const reads = [
    "cells",
    "moves",
    ...(scene.over === undefined ? [] : ["over"]),
    ...(scene.ways ? ["ways"] : []),
  ];
  const to: Target = question.ask === "fewest-left" ? "one" : (question.to ?? "goal");
  if (to === "goal") reads.push("goal");
  const found = question.ask === "fewest-left" ? search(scene) : search(scene, goalOf(scene, to));
  if (found.stopped) return unsolved(`the search stops at ${bound} rows`, reads);
  if (question.ask === "fewest-left") return solved({ number: found.least }, reads);
  if (question.ask === "can-reach") return solved({ truth: found.moves >= 0 }, reads);
  if (found.moves < 0) return unsolved(`no moves reach ${said[to]}`, reads);
  if (question.ask === "fewest-moves") return solved({ number: found.moves }, reads);
  if (found.moves === 0) return unsolved(`the row is ${said[to]} already`, reads);
  const cells = [...found.firsts].sort((a, b) => a - b).map((c) => c + 1);
  if (cells.length === 1) return solved({ number: cells[0]! }, reads);
  return unsolved(
    `the fewest ways begin in cells ${listOf(cells.map((c) => String(c)))}`,
    reads,
    cells.map((number) => ({ number })),
  );
}

/** The facts of counters: the row, the moves, how many a pile jumps over, the ways and the goal. */
function facts(scene: CountersScene): string[] {
  return [
    "cells",
    "moves",
    ...(scene.over === undefined ? [] : ["over"]),
    ...(scene.ways ? ["ways"] : []),
    ...(scene.goal ? ["goal"] : []),
  ];
}

/** countersSolver moves counters along a row or a ring: the questions of CountersQuestion. */
export const countersSolver: Solver<CountersScene, CountersQuestion, Record<string, never>> = {
  name: "counters",
  kinds: ["counters"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
