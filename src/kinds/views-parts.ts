// What a building of stacked cubes shows from each side, and what views allow of a building: the
// computing behind the kind views and its solver. A building is a height map: rows from the back
// row to the front row, places from left to right, the number of cubes stacked on each.

import { cubesOf, pictureOf } from "./cubes.ts";

export const sides = ["front", "back", "left", "right", "top"] as const;
export type Side = (typeof sides)[number];

/**
 * A view as it is drawn, left to right: from a side, the height of each column of squares; from
 * above, the rows from the back, 1 where a stack stands and 0 where none does.
 */
export type View = number[] | number[][];

/** The tallest a stack may stand. */
export const tallest = 6;

/**
 * viewOf is what a building shows from a side. From the front, the places from left to right; from
 * the back, from right to left; from the left, the rows from the back to the front, as one standing
 * on the left sees them; from the right, from the front to the back. A column is as high as the
 * highest stack behind it.
 */
export function viewOf(heights: readonly (readonly number[])[], side: Side): View {
  if (side === "top") return heights.map((row) => row.map((h) => (h > 0 ? 1 : 0)));
  const front = heights[0]!.map((_, x) => Math.max(...heights.map((row) => row[x]!)));
  const left = heights.map((row) => Math.max(...row));
  if (side === "front") return front;
  if (side === "back") return front.reverse();
  if (side === "left") return left;
  return left.reverse();
}

/** sameView tells whether two views are drawn alike. */
export function sameView(a: View, b: View): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * Bounds are what views tell of a building on a grid of rows by places: each place's column as
 * high as `front`, each row as high as `side`, from the back row to the front, and the places that
 * hold a stack, `top`. A view not given leaves its part out.
 */
export type Bounds = {
  rows: number;
  places: number;
  front?: number[];
  side?: number[];
  top?: number[][];
};

/**
 * readViews reads views as bounds: a view from the back is the front one turned round, and from
 * the right the left one; the size of the grid is what the views show, or else grid, a plan's. It
 * gives the problem instead when opposite views are not mirror images, when two views disagree on
 * the size of the grid, or when they leave a size unknown.
 */
export function readViews(
  given: readonly { side: Side; view: View }[],
  grid?: { rows: number; places: number },
): Bounds | string {
  let front: number[] | undefined;
  let side: number[] | undefined;
  let top: number[][] | undefined;
  for (const { side: from, view } of given) {
    if (from === "top") {
      top = view as number[][];
      continue;
    }
    const seen = (
      from === "back" || from === "right" ? [...view].reverse() : [...view]
    ) as number[];
    const across = from === "front" || from === "back";
    const had = across ? front : side;
    if (had && !sameView(had, seen))
      return `the views from the ${across ? "front and the back" : "left and the right"} must be mirror images`;
    if (across) front = seen;
    else side = seen;
  }
  const rows = top?.length ?? side?.length ?? grid?.rows;
  const places = top?.[0]?.length ?? front?.length ?? grid?.places;
  if (rows === undefined || places === undefined)
    return "the views leave the size of the building unknown: give the view from above, or a view from the front or the back and one from a side";
  if (front && front.length !== places)
    return "the views disagree on how many places wide the building is";
  if (side && side.length !== rows)
    return "the views disagree on how many rows deep the building is";
  return {
    rows,
    places,
    ...(front ? { front } : {}),
    ...(side ? { side } : {}),
    ...(top ? { top } : {}),
  };
}

/** fits tells whether a building shows the views the bounds were read from. */
export function fits(heights: readonly (readonly number[])[], b: Bounds): boolean {
  if (heights.length !== b.rows || heights[0]!.length !== b.places) return false;
  if (b.front && !sameView(viewOf(heights, "front"), b.front)) return false;
  if (b.side && !sameView(viewOf(heights, "left"), b.side)) return false;
  return !b.top || sameView(viewOf(heights, "top"), b.top);
}

/**
 * bounded tells whether the views bound every stack: a view from the front or the back and one
 * from a side bound each place by its column and its row, and the view from above with either of
 * them bounds each place it shows a stack on.
 */
export function bounded(b: Bounds): boolean {
  const across = b.front !== undefined;
  const deep = b.side !== undefined;
  return (across && deep) || (b.top !== undefined && (across || deep));
}

/**
 * highest is the building with the most cubes the views allow: each place as high as both its
 * column and its row let it, where the view from above lets a stack stand, and as high as the
 * tallest stack where no view bounds it. The views agree, some building showing all of them,
 * exactly when this one does.
 */
export function highest(b: Bounds): number[][] {
  return Array.from({ length: b.rows }, (_, y) =>
    Array.from({ length: b.places }, (_, x) =>
      b.top?.[y]?.[x] === 0 ? 0 : Math.min(b.front?.[x] ?? tallest, b.side?.[y] ?? tallest),
    ),
  );
}

/** sum counts the cubes of a building. */
export function sum(heights: readonly (readonly number[])[]): number {
  return heights.flat().reduce((s, h) => s + h, 0);
}

/**
 * fewest is the fewest cubes of a building that shows the views, the views agreeing; with under,
 * the fewest of a building got from that one by taking cubes off the tops of its stacks. Each
 * column of the view from the front needs one stack as high as the column, and each row of the
 * view from a side one as high as the row; every other stack is lowered to one cube where the view
 * from above shows one, and to none where it is not given. A stack of height v is the highest of
 * its column and of its row at once only where both views show v, so the solver pairs as many
 * columns with rows as it can, trying a path of swaps for each column in turn: at most 5 columns,
 * each tried against at most 5 rows. undefined when a column or a row finds no place for its
 * highest stack.
 */
export function fewest(b: Bounds, under?: readonly (readonly number[])[]): number | undefined {
  const base = b.top ? 1 : 0;
  const can = (y: number, x: number, v: number) =>
    b.top?.[y]?.[x] !== 0 && (under?.[y]?.[x] ?? tallest) >= v;
  const front = b.front ?? [];
  const side = b.side ?? [];
  const rows = Array.from({ length: b.rows }, (_, y) => y);
  const places = Array.from({ length: b.places }, (_, x) => x);
  let total = b.top ? sum(b.top) : 0;
  for (const x of places) {
    const v = front[x] ?? 0;
    if (v === 0) continue;
    if (!rows.some((y) => can(y, x, v) && (side[y] ?? tallest) >= v)) return undefined;
    total += v - base;
  }
  for (const y of rows) {
    const v = side[y] ?? 0;
    if (v === 0) continue;
    if (!places.some((x) => can(y, x, v) && (front[x] ?? tallest) >= v)) return undefined;
    total += v - base;
  }
  if (!b.front || !b.side) return total;
  // A stack that is the highest of its column and of its row stands for both.
  const partner = rows.map(() => -1);
  const pair = (x: number, tried: boolean[]): boolean => {
    for (const y of rows) {
      if (tried[y] || side[y] !== front[x] || !can(y, x, front[x]!)) continue;
      tried[y] = true;
      if (partner[y] === -1 || pair(partner[y]!, tried)) {
        partner[y] = x;
        return true;
      }
    }
    return false;
  };
  for (const x of places)
    if (
      front[x]! > 0 &&
      pair(
        x,
        rows.map(() => false),
      )
    )
      total -= front[x]! - base;
  return total;
}

/**
 * completions lists every way to fill the stacks marked "?" of a height map, each from 0 to the
 * tallest, that a test keeps: at most 4 marks, so at most 7 ** 4 = 2401 ways tried.
 */
export function completions(
  heights: readonly (readonly (number | "?")[])[],
  keep: (h: number[][]) => boolean,
): number[][][] {
  const asks = heights.flatMap((row, y) =>
    row.flatMap((h, x) => (h === "?" ? [[y, x] as const] : [])),
  );
  const out: number[][][] = [];
  const values = asks.map(() => 0);
  for (;;) {
    const filled = heights.map((row) => row.map((h) => (h === "?" ? 0 : h)));
    asks.forEach(([y, x], k) => {
      filled[y]![x] = values[k]!;
    });
    if (keep(filled)) out.push(filled);
    let k = 0;
    while (k < values.length && values[k] === tallest) values[k++] = 0;
    if (k === values.length) return out;
    values[k]! += 1;
  }
}

/** pictureKey names the isometric picture of a building, face for face. */
function pictureKey(heights: readonly (readonly number[])[]): string {
  const picture = pictureOf(cubesOf({ heights: heights.map((row) => [...row]) }));
  return [...picture]
    .map(([t, v]) => `${t} ${v.face}`)
    .sort((a, b) => a.localeCompare(b))
    .join(";");
}

/**
 * hidden finds a stack the picture of a building does not show: a place whose height could change
 * alone, to any height up to the tallest, and leave the picture the same, face for face, with the
 * height it could have. Trying every building on grids of up to 3 by 4 places shows that two
 * buildings drawn alike always come with one that differs from either in a single place, so a
 * building this finds nothing in is the only one its picture shows.
 */
export function hidden(
  heights: readonly (readonly number[])[],
): { y: number; x: number; h: number } | undefined {
  const key = pictureKey(heights);
  for (let y = 0; y < heights.length; y++)
    for (let x = 0; x < heights[y]!.length; x++)
      for (let h = 0; h <= tallest; h++) {
        if (h === heights[y]![x]) continue;
        const other = heights.map((row) => [...row]);
        other[y]![x] = h;
        if (pictureKey(other) === key) return { y, x, h };
      }
  return undefined;
}

const steps = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

/**
 * waterOf is how much water stands on each place when rain fills the building: water runs off the
 * edge of the grid, and stands on a place up to the lowest height it would have to climb over to
 * get out. The places are taken lowest first from the edge in, so each is reached by its lowest
 * way out.
 */
export function waterOf(heights: readonly (readonly number[])[]): number[][] {
  const rows = heights.length;
  const places = heights[0]!.length;
  const level = heights.map((row) => row.map(() => Number.POSITIVE_INFINITY));
  const done = heights.map((row) => row.map(() => false));
  const queue: { y: number; x: number; l: number }[] = [];
  heights.forEach((row, y) => {
    row.forEach((h, x) => {
      if (y === 0 || x === 0 || y === rows - 1 || x === places - 1) {
        level[y]![x] = h;
        queue.push({ y, x, l: h });
      }
    });
  });
  while (queue.length > 0) {
    queue.sort((a, b) => a.l - b.l || a.y - b.y || a.x - b.x);
    const { y, x, l } = queue.shift()!;
    if (done[y]![x]) continue;
    done[y]![x] = true;
    for (const [dy, dx] of steps) {
      const [v, u] = [y + dy, x + dx];
      if (v < 0 || u < 0 || v >= rows || u >= places || done[v]![u]) continue;
      const next = Math.max(l, heights[v]![u]!);
      if (next < level[v]![u]!) {
        level[v]![u] = next;
        queue.push({ y: v, x: u, l: next });
      }
    }
  }
  return heights.map((row, y) => row.map((h, x) => level[y]![x]! - h));
}

/** lakesOf counts the pools of water that stand apart: places with water, side by side. */
export function lakesOf(water: readonly (readonly number[])[]): number {
  const seen = water.map((row) => row.map(() => false));
  let lakes = 0;
  water.forEach((row, y) => {
    row.forEach((w, x) => {
      if (w === 0 || seen[y]![x]) return;
      lakes++;
      const stack: [number, number][] = [[y, x]];
      seen[y]![x] = true;
      while (stack.length > 0) {
        const [v, u] = stack.pop()!;
        for (const [dy, dx] of steps) {
          const [a, b] = [v + dy, u + dx];
          if ((water[a]?.[b] ?? 0) > 0 && !seen[a]![b]) {
            seen[a]![b] = true;
            stack.push([a, b]);
          }
        }
      }
    });
  });
  return lakes;
}
