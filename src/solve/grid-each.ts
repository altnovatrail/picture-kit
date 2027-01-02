// The question one-from-each of the solver of grids: one cell chosen from every row and every column
// of a square table.

import {
  add,
  div,
  less,
  mul,
  one,
  type Rat,
  rat,
  same,
  sub,
  toNumber,
  zero,
} from "../kinds/exact.ts";
import type { GridScene } from "../kinds/grid.ts";
import { type Obj, oneOf, only, type Problems } from "../read.ts";
import { checkAsks, checkBare, checkNumbers, heldIn, numbersRead } from "./grid-cells.ts";
import { type Proof, solved, unsolved } from "./proof.ts";

/** The givens of `one-from-each` of GridQuestion, which says what each is. */
export type OneFromEachGivens = { same?: "sum" | "product" };

/**
 * `one-from-each`: a cell is chosen from every row and every column of a square table of 3 to 8 rows,
 * so that no two stand in one row or one column; a number. `want` is
 *
 * - "total", what every such choice makes, by `same` of the givens "sum" or "product", which tells
 *   that all choices make the same: each cell is then a number of its row and a number of its column,
 *   added or multiplied;
 * - "cell", the number at the one "?" of such a table, by the same given;
 * - "most" or "least", the largest or the smallest sum of a choice, in a table that shows every
 *   number, by every choice; it takes no givens.
 *
 * It reads a grid of whole numbers, 0 to 10 000, from 1 where products are the same; for total and
 * cell the other cells are empty. Labels on the left and on top may name the rows and the columns.
 * Refused: a table that is not square, a cell left out, a thing, walls, doors, a path, sums beside
 * the table, and a "?" but for the one of cell.
 *
 * In a table of four rows with 7, 12, 9, 14 in the first row, 7, 12, 4, 15 in the first column and the
 * same sum, the total is 52 and the second row's third number 14; in 1 to 16 row by row with 1 and 16
 * exchanged the most is 49 and the least 19. Not proved where tables that hold the numbers shown, of
 * whole numbers from 0, from 1 for a product, differ in what is asked, two such values or more its
 * candidates. No answer where no such table holds them, and where a product is above 1 000 000 000.
 */
export type OneFromEachQuestion = {
  ask: "one-from-each";
  want: "total" | "cell" | "most" | "least";
};

const rowsLeast = 3;
const rowsMost = 8;
const totalMost = 1_000_000_000;

/** checkOneFromEach checks the member, the givens and the table of one-from-each. */
export function checkOneFromEach(q: Obj, g: Obj, scene: GridScene, problems: Problems): void {
  const want = oneOf(q.want, ["total", "cell", "most", "least"], "question.want", problems);
  only(g, ["same"], "givens", problems, "the givens of one-from-each");
  const every = want === "most" || want === "least";
  if (every && g.same !== undefined)
    problems.push(`givens.same: where every choice makes the same there is no "${want}"`);
  if (!every) oneOf(g.same, ["sum", "product"], "givens.same", problems);
  const rows = scene.cells.length;
  if (rows !== scene.cells[0]!.length || rows < rowsLeast || rows > rowsMost)
    problems.push(`cells: one-from-each reads a square table of ${rowsLeast} to ${rowsMost} rows`);
  checkNumbers("one-from-each", scene, problems);
  checkBare(
    "one-from-each",
    scene,
    ["walls", "doors", "path", "rightLabels", "bottomLabels"],
    problems,
  );
  checkAsks(`one-from-each "${want}"`, scene, want === "cell" ? [1, 1] : [0, 0], problems);
  heldIn(scene).forEach((row, r) => {
    row.forEach((held, c) => {
      if (every && held === "empty")
        problems.push(`cells[${r}][${c}]: "${want}" reads a number in every cell`);
      if (g.same === "product" && held === 0)
        problems.push(`cells[${r}][${c}]: where products are the same the numbers are from 1`);
    });
  });
}

/** choiceEnd finds the largest or the smallest sum of a choice: row by row, by which columns are taken. */
function choiceEnd(table: readonly (readonly number[])[], want: "most" | "least"): number {
  const better = want === "most" ? Math.max : Math.min;
  let best = new Map([[0, 0]]);
  for (const row of table) {
    const next = new Map<number, number>();
    for (const [taken, sum] of best)
      row.forEach((v, c) => {
        if (taken & (1 << c)) return;
        const key = taken | (1 << c);
        const made = sum + v;
        next.set(key, better(next.get(key) ?? made, made));
      });
    best = next;
  }
  return [...best.values()][0]!;
}

/** How a cell is made of a number of its row and one of its column, and taken apart again. */
type Way = {
  join: (a: Rat, b: Rat) => Rat;
  part: (whole: Rat, a: Rat) => Rat;
  /** The number that changes nothing. */
  none: Rat;
  /** The most that can be taken from each of the numbers so that they stay whole. */
  shared: (numbers: readonly Rat[]) => Rat;
  fits: (v: Rat) => boolean;
};

function gcdOf(a: Rat, b: Rat): Rat {
  let [x, y] = [a.n * b.d, b.n * a.d];
  while (y !== 0n) [x, y] = [y, x % y];
  return rat(x, a.d * b.d);
}

const ways: Record<"sum" | "product", Way> = {
  sum: {
    join: add,
    part: sub,
    none: zero,
    shared: (numbers) => numbers.reduce((a, b) => (less(b, a) ? b : a)),
    fits: (v) => v.n >= 0n,
  },
  product: {
    join: mul,
    part: div,
    none: one,
    shared: (numbers) => numbers.reduce(gcdOf),
    fits: (v) => v.d === 1n,
  },
};

/** The rows and the columns that the numbers shown tie together, with the number of each. */
type Tied = { rows: Map<number, Rat>; cols: Map<number, Rat> };

/**
 * tiedOf sorts the rows and columns into groups tied by the numbers shown, and gives each row and
 * column its number, the rows of a group as little as they can be; undefined where a number shown
 * contradicts the others, or a cell of a group would hold no such whole number.
 */
function tiedOf(shown: readonly (readonly (number | undefined)[])[], way: Way): Tied[] | undefined {
  const n = shown.length;
  const out: Tied[] = [];
  const grow = (start: Tied): boolean => {
    for (let moved = true; moved; ) {
      moved = false;
      for (let r = 0; r < n; r++)
        for (let c = 0; c < n; c++) {
          const v = shown[r]![c];
          const [a, b] = [start.rows.get(r), start.cols.get(c)];
          if (v === undefined || (a === undefined && b === undefined)) continue;
          if (a && b) {
            if (!same(way.join(a, b), rat(v))) return false;
          } else {
            if (a) start.cols.set(c, way.part(rat(v), a));
            else start.rows.set(r, way.part(rat(v), b!));
            moved = true;
          }
        }
    }
    return true;
  };
  for (let r = 0; r < n; r++) {
    if (out.some((t) => t.rows.has(r))) continue;
    const t: Tied = { rows: new Map([[r, way.none]]), cols: new Map() };
    if (!grow(t)) return undefined;
    const spare = way.shared([...t.rows.values()]);
    for (const [k, a] of t.rows) t.rows.set(k, way.part(a, spare));
    for (const [k, b] of t.cols) t.cols.set(k, way.join(b, spare));
    if (![...t.cols.values()].every(way.fits)) return undefined;
    out.push(t);
  }
  for (let c = 0; c < n; c++)
    if (!out.some((t) => t.cols.has(c)))
      out.push({ rows: new Map(), cols: new Map([[c, way.none]]) });
  return out;
}

/**
 * otherwise gives a group's numbers another way, where the table may hold other numbers for it: what
 * its columns share goes over to its rows; a row or a column tied to nothing takes more.
 */
function otherwise(t: Tied, way: Way): Tied | undefined {
  const alone = t.rows.size === 0 || t.cols.size === 0;
  const moved = alone ? way.part(rat(2), one) : way.shared([...t.cols.values()]);
  if (same(moved, way.none)) return undefined;
  const given = (m: Map<number, Rat>) => new Map([...m].map(([k, v]) => [k, way.join(v, moved)]));
  const taken = (m: Map<number, Rat>) => new Map([...m].map(([k, v]) => [k, way.part(v, moved)]));
  if (alone) return { rows: given(t.rows), cols: given(t.cols) };
  return { rows: given(t.rows), cols: taken(t.cols) };
}

/** solveOneFromEach works out the table that the numbers shown leave, or tries every choice. */
export function solveOneFromEach(
  scene: GridScene,
  { want }: OneFromEachQuestion,
  g: OneFromEachGivens | undefined,
): Proof {
  const reads = numbersRead(scene);
  const held = heldIn(scene);
  if (want === "most" || want === "least")
    return solved({ number: choiceEnd(held as number[][], want) }, reads);
  const way = ways[g!.same!];
  const shown = held.map((row) => row.map((h) => (typeof h === "number" ? h : undefined)));
  const tied = tiedOf(shown, way);
  if (!tied)
    return unsolved(`no such table of whole numbers with the same ${g!.same} holds them`, reads);
  const askedOf = (groups: readonly Tied[]): number => {
    if (want === "total") {
      const all = groups.flatMap((t) => [...t.rows.values(), ...t.cols.values()]);
      return toNumber(all.reduce(way.join, way.none));
    }
    const row = held.findIndex((cells) => cells.includes("ask"));
    const col = held[row]!.indexOf("ask");
    const a = groups.find((t) => t.rows.has(row))!.rows.get(row)!;
    const b = groups.find((t) => t.cols.has(col))!.cols.get(col)!;
    return toNumber(way.join(a, b));
  };
  const values = new Set([askedOf(tied)]);
  tied.forEach((t, i) => {
    const other = otherwise(t, way);
    if (other) values.add(askedOf(tied.with(i, other)));
  });
  if (Math.max(...values) > totalMost) return unsolved(`the ${want} is above ${totalMost}`, reads);
  const sorted = [...values].sort((a, b) => a - b);
  if (sorted.length === 1) return solved({ number: sorted[0]! }, reads);
  return unsolved(
    `tables that hold the numbers shown differ in the ${want}: ${sorted.join(", ")}`,
    reads,
    sorted.map((number) => ({ number })),
  );
}
