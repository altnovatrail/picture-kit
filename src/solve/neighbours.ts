import type { GridScene } from "../kinds/grid.ts";
import type { RoundScene } from "../kinds/round.ts";
import { int, isObj, type Obj, oneOf, only, type Problems } from "../read.ts";
import {
  besideOnBoard,
  besideOnRing,
  known,
  type Square,
  squaresFew,
  squaresOf,
} from "./places.ts";
import { noScene, type Proof, type Solver, solved } from "./proof.ts";
import { askOf, flagOf, sceneless } from "./question.ts";

/** The rules of most-places; the first two speak of the next place clockwise, of a ring alone. */
const rules = ["below-next", "goes-into-next", "between", "below-mean"] as const;

/**
 * The givens of numbers on places. `ring`, 3 to 16, how many places a ring
 * has, in the place of a scene and refused beside one. And, each for its own
 * question:
 *
 * - can-differ: `but`, 0 to 3, 0 when it is left out, and no more than there
 *   are places: so many places are free of the rule.
 * - most-places: `rule`, always there, what a place keeps by its number:
 *   "below-next", it is less than that of the next place clockwise, and
 *   "goes-into-next", it goes into that one with nothing left, both of a ring
 *   alone; "between", at least one neighbour has a larger and at least one a
 *   smaller number; "below-mean", it is less than the mean of its neighbours'.
 *   And `different`, true when all the numbers are different.
 * - sure-window: `window`, always there: 2 to 6 places side by side, fewer
 *   than a ring has, in a row or a column of a board; or [2, 2], a square of
 *   2 by 2 of a board.
 */
export type NeighboursGivens = {
  ring?: number;
  but?: number;
  rule?: (typeof rules)[number];
  different?: boolean;
  window?: number | [number, number];
};

/**
 * The questions about a number on every place of a ring or a board, each
 * judged by those beside it: on a ring the one before and the one after, on a
 * board those that share a side. The places are those of a scene of round with
 * no place listed, its `count` 3 to 16 and `look` all it shows; or of a scene
 * of grid whose cells are all "", at most 20, null for a square left out, its
 * `cells` all it shows; or of givens.ring, with no scene.
 *
 * - `can-differ`: every number is the mean of its neighbours', but on
 *   givens.but places, which hold any number: can two of the numbers be
 *   different? A truth. The equations of the rule are solved exactly. On a
 *   board of one piece it is no with `but` 0 and 1, and yes from 2 on,
 *   wherever the free places stand, in whole numbers from 1 on too.
 * - `most-places`: the most places that can keep givens.rule at once, a
 *   number; with `all` true, whether every place can, a truth. The numbers are
 *   whole, from 1 on, and may be equal unless givens.different. Every order of
 *   the places by their numbers is reckoned, so the answer is always proved.
 *   A ring of 7, below-next: 6; 3 by 4, between: 10.
 * - `sure-window`: the numbers 1, 2, 3 and so on stand on the 6 to 10 places,
 *   each once: the largest sum of a givens.window that is there in every
 *   order, a number; with `below`, 1 to 100, whether some order has all its
 *   sums less than that, a truth. Every order is tried. A ring of 8, window 4:
 *   19; 3 by 3, window [2, 2]: 16.
 *
 * Refused: a place with no neighbour, and a window that has no place on the
 * board.
 */
export type NeighboursQuestion =
  | { ask: "can-differ" }
  | { ask: "most-places"; all?: boolean }
  | { ask: "sure-window"; below?: number };

type Scene = RoundScene | GridScene;

const members = {
  "can-differ": [],
  "most-places": ["all"],
  "sure-window": ["below"],
} as const;

type Ask = keyof typeof members;

const takes: Record<Ask, readonly string[]> = {
  "can-differ": ["ring", "but"],
  "most-places": ["ring", "rule", "different"],
  "sure-window": ["ring", "window"],
};

const ringSize = { least: 3, most: 16 };
const mostFree = 3;
/** How many places sure-window puts numbers on: every order of ten is still tried in a moment. */
const ordered = { least: 6, most: 10 };
const windowSize = { least: 2, most: 6 };

const isGrid = (scene: Scene): scene is GridScene => scene.kind === "grid";

/** Places are the neighbours of each place, and where the squares of a board stand. */
type Places = { near: number[][]; squares?: Square[] };

function placesOf(scene: Scene | undefined, g: NeighboursGivens): Places {
  if (!scene) return { near: besideOnRing(g.ring!) };
  if (!isGrid(scene)) return { near: besideOnRing(scene.count) };
  const squares = squaresOf(scene.cells);
  return { near: besideOnBoard(squares), squares };
}

/** choices lists the ways to choose k of the numbers from 0 to n - 1. */
function* choices(n: number, k: number, from = 0): Generator<number[]> {
  if (k === 0) yield [];
  else
    for (let i = from; i <= n - k; i++)
      for (const rest of choices(n, k - 1, i + 1)) yield [i, ...rest];
}

/**
 * rankOf is how many of some sums of unknowns are independent. Each step divides by the lead of the
 * one before, which always goes, so the numbers stay whole and small.
 */
function rankOf(rows: readonly (readonly bigint[])[]): number {
  let left = rows;
  let rank = 0;
  let before = 1n;
  for (let c = 0; left.length > 0 && c < left[0]!.length; c++) {
    const lead = left.find((row) => row[c] !== 0n);
    if (!lead) continue;
    rank++;
    const by = before;
    left = left
      .filter((row) => row !== lead)
      .map((row) => row.map((v, j) => (v * lead[c]! - lead[j]! * row[c]!) / by));
    before = lead[c]!;
  }
  return rank;
}

/**
 * canDiffer tells whether some choice of so many free places lets two numbers differ. Numbers all
 * alike always keep the rule, so two can differ when the equations leave more than one thing open.
 */
function canDiffer(near: readonly number[][], but: number): boolean {
  const n = near.length;
  const equations = near.map((beside, i) =>
    near.map((_, j) => (i === j ? BigInt(beside.length) : beside.includes(j) ? -1n : 0n)),
  );
  for (const free of choices(n, but))
    if (n - rankOf(equations.filter((_, i) => !free.includes(i))) > 1) return true;
  return false;
}

/** partsOf is how many pieces the places fall into, each joined through neighbours. */
function partsOf(near: readonly number[][]): number {
  const seen = new Set<number>();
  let parts = 0;
  near.forEach((_, start) => {
    if (seen.has(start)) return;
    parts++;
    const open = [start];
    seen.add(start);
    for (const at of open)
      for (const next of near[at]!)
        if (!seen.has(next)) {
          seen.add(next);
          open.push(next);
        }
  });
  return parts;
}

/**
 * mostKept is the most places that keep a rule in some order of all the places from the smallest
 * number to the largest, where keeps tells it of a place from the set of those smaller than it, a
 * sum of powers of 2. Whatever two equal numbers keep, they keep as well when one is made a little
 * larger, for the rules ask for more and for less: so orders with no two alike are enough.
 */
function mostKept(n: number, keeps: (place: number, smaller: number) => boolean): number {
  const best = new Int8Array(2 ** n);
  for (let placed = 1; placed < best.length; placed++)
    for (let v = 0; v < n; v++) {
      if (!(placed & (1 << v))) continue;
      const smaller = placed ^ (1 << v);
      const kept = best[smaller]! + (keeps(v, smaller) ? 1 : 0);
      if (kept > best[placed]!) best[placed] = kept;
    }
  return best[best.length - 1]!;
}

function mostPlaces(near: readonly number[][], g: NeighboursGivens): number {
  const n = near.length;
  // Equal numbers go into one another.
  if (g.rule === "goes-into-next" && g.different !== true) return n;
  // The largest of each piece is not below a mean of numbers no larger. All the others can be: the
  // number of a place is then less the more steps a walk at random takes from it to that largest.
  if (g.rule === "below-mean") return n - partsOf(near);
  if (g.rule === "between") {
    const beside = near.map((of) => of.reduce((sum, j) => sum | (1 << j), 0));
    return mostKept(
      n,
      (v, smaller) => (beside[v]! & smaller) !== 0 && (beside[v]! & ~smaller) !== 0,
    );
  }
  // A number that goes into another one is smaller, and powers of 2 go into every larger one: the
  // two rules about the next place keep the same orders.
  return mostKept(n, (v, smaller) => !(smaller & (1 << ((v + 1) % n))));
}

/** windowsOf lists the places of every window of a ring or of a board. */
function windowsOf({ near, squares }: Places, window: number | [number, number]): number[][] {
  const n = near.length;
  if (!squares)
    return near.map((_, i) => Array.from({ length: window as number }, (_, k) => (i + k) % n));
  const shapes: [number, number][] =
    typeof window === "number"
      ? [
          [1, window],
          [window, 1],
        ]
      : [window];
  const at = new Map(squares.map(({ row, column }, i) => [`${row},${column}`, i]));
  return shapes.flatMap(([rows, columns]) =>
    squares.flatMap(({ row, column }) => {
      const places = Array.from({ length: rows * columns }, (_, k) =>
        at.get(`${row + Math.floor(k / columns)},${column + (k % columns)}`),
      );
      return places.includes(undefined) ? [] : [places as number[]];
    }),
  );
}

/**
 * leastLargest is the least that the largest sum of a window can be, over every order of the
 * numbers 1 to n on n places: a limit is raised from the least sum of a window until some order
 * keeps it. An order is given up once a window is past the limit, or has to be with the smallest
 * numbers in the places left. round tells that a turn changes no window: the largest number then
 * stands at the first place.
 */
function leastLargest(n: number, windows: readonly number[][], round: boolean): number {
  const of = Array.from({ length: n }, (_, p) =>
    windows.flatMap((w, i) => (w.includes(p) ? [i] : [])),
  );
  const sums = windows.map(() => 0);
  const open = windows.map((w) => w.length);
  const used = Array.from({ length: n + 1 }, () => false);
  const fits = (p: number, limit: number): boolean => {
    if (p === n) return true;
    for (let v = n; v >= (round && p === 0 ? n : 1); v--) {
      if (used[v]) continue;
      used[v] = true;
      let kept = true;
      for (const w of of[p]!) {
        sums[w]! += v;
        open[w]!--;
        if (sums[w]! + (open[w]! * (open[w]! + 1)) / 2 > limit) kept = false;
      }
      const found = kept && fits(p + 1, limit);
      for (const w of of[p]!) {
        sums[w]! -= v;
        open[w]!++;
      }
      used[v] = false;
      if (found) return true;
    }
    return false;
  };
  const size = windows[0]!.length;
  for (let limit = (size * (size + 1)) / 2; ; limit++) if (fits(0, limit)) return limit;
}

/** checkScene refuses a ring or a board that shows more than its empty places. */
function checkScene(scene: Scene, problems: Problems): void {
  const why = "the places are empty, and the scene shows nothing else";
  if (!isGrid(scene)) {
    known(scene, ["count", "look"], why, problems);
    if (scene.count > ringSize.most)
      problems.push(`count: a ring of at most ${ringSize.most} places, not ${scene.count}`);
    return;
  }
  known(scene, ["cells"], why, problems);
  scene.cells.forEach((row, r) => {
    row.forEach((cell, c) => {
      if (cell !== null && cell !== "")
        problems.push(`cells[${r}][${c}]: must be "", an empty place, or null`);
    });
  });
  squaresFew(squaresOf(scene.cells), problems);
}

function checkWindow(window: unknown, places: Places, problems: Problems): void {
  const path = "givens.window";
  if (Array.isArray(window)) {
    if (window.length !== 2 || window[0] !== 2 || window[1] !== 2)
      problems.push(`${path}: must be a number of places side by side, or [2, 2]`);
    else if (!places.squares)
      problems.push(`${path}: [2, 2] is a square of a board, not of a ring`);
  } else {
    const before = problems.length;
    const size = int(window, path, problems, windowSize.least, windowSize.most);
    if (problems.length === before && !places.squares && size >= places.near.length)
      problems.push(`${path}: must be fewer than the ${places.near.length} places of the ring`);
  }
  if (problems.length > 0) return;
  if (windowsOf(places, window as number | [number, number]).length === 0)
    problems.push(`${path}: has no place on the board`);
}

function check(question: unknown, givens: unknown, scene: Scene | undefined): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  if (givens !== undefined && !isObj(givens)) {
    problems.push("givens: must be an object");
    return problems;
  }
  const g: Obj = givens ?? {};
  only(g, takes[ask], "givens", problems, `the givens of ${ask}`);
  if (scene) {
    checkScene(scene, problems);
    if (g.ring !== undefined)
      problems.push("givens.ring: the scene shows the places; leave the number out");
  } else if (g.ring === undefined)
    sceneless(ask, "empty places, a scene of round or grid, or givens.ring", problems);
  else int(g.ring, "givens.ring", problems, ringSize.least, ringSize.most);
  if (ask === "can-differ" && g.but !== undefined) int(g.but, "givens.but", problems, 0, mostFree);
  if (ask === "most-places") {
    flagOf(q.all, "question.all", problems);
    flagOf(g.different, "givens.different", problems);
    const rule = oneOf(g.rule, rules, "givens.rule", problems);
    if (scene && isGrid(scene) && rule.endsWith("-next"))
      problems.push(
        `givens.rule: ${rule} speaks of the next place clockwise, and a board has none`,
      );
  }
  if (ask === "sure-window" && q.below !== undefined)
    int(q.below, "question.below", problems, 1, 100);
  if (problems.length > 0) return problems;
  const places = placesOf(scene, g as NeighboursGivens);
  const count = places.near.length;
  const alone = places.near.findIndex((beside) => beside.length === 0);
  if (alone >= 0) {
    const { row, column } = places.squares![alone]!;
    problems.push(`cells[${row}][${column}]: has no neighbour`);
  }
  if (ask === "can-differ" && Number(g.but ?? 0) > count)
    problems.push(`givens.but: must be at most ${count}, for there are no more places`);
  if (ask === "sure-window") {
    if (count < ordered.least || count > ordered.most)
      problems.push(
        `${scene ? (isGrid(scene) ? "cells" : "count") : "givens.ring"}: sure-window puts numbers on ${ordered.least} to ${ordered.most} places, not ${count}`,
      );
    checkWindow(g.window, places, problems);
  }
  return problems;
}

/** A scene of empty places tells how many there are, and which squares a board has. */
const facts = (scene: Scene): string[] => [isGrid(scene) ? "cells" : "count"];

function solve(
  scene: Scene | undefined,
  question: NeighboursQuestion,
  givens: NeighboursGivens | undefined,
): Proof {
  const g = givens ?? {};
  if (!scene && g.ring === undefined) return noScene;
  const reads = scene ? facts(scene) : [];
  const places = placesOf(scene, g);
  const { near, squares } = places;
  switch (question.ask) {
    case "can-differ":
      return solved({ truth: canDiffer(near, g.but ?? 0) }, reads);
    case "most-places": {
      const number = mostPlaces(near, g);
      return solved(question.all ? { truth: number === near.length } : { number }, reads);
    }
    default: {
      const number = leastLargest(near.length, windowsOf(places, g.window!), !squares);
      return solved(
        question.below === undefined ? { number } : { truth: number < question.below },
        reads,
      );
    }
  }
}

/**
 * neighboursSolver answers what numbers on a ring or a board can do when each is judged by those
 * beside it: the questions of NeighboursQuestion.
 */
export const neighboursSolver: Solver<Scene, NeighboursQuestion, NeighboursGivens | undefined> = {
  name: "neighbours",
  kinds: ["round", "grid"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
