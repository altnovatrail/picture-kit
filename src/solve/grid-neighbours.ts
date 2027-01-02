// The question odd-neighbours of the solver of grids: numbers in the cells, an odd one beside every
// even one.

import type { GridScene } from "../kinds/grid.ts";
import { int, list, type Obj, oneOf, only, type Problems } from "../read.ts";
import {
  checkAsks,
  checkBare,
  checkNumbers,
  type Held,
  heldIn,
  numbersRead,
} from "./grid-cells.ts";
import { type Proof, solved, unsolved } from "./proof.ts";

/** The givens of `odd-neighbours` of GridQuestion, which says what each is. */
export type OddNeighboursGivens = { from?: number; to?: number; numbers?: number[] };

/**
 * `odd-neighbours`: told whole numbers are to stand in the cells, each once, so that any two cells
 * that share a side make an odd sum: one holds an odd number and the other an even one. `want` is
 *
 * - "most" or "least", the largest or the smallest sum of the cells with "?", one to eight of them, a
 *   number;
 * - "can", whether the numbers can stand so with those the grid shows where they are, a truth; the
 *   grid has no "?".
 *
 * Givens: `from` and `to`, 1 to 100, every whole number from the one to the other; or `numbers`, 2 to
 * 64 different ones, 1 to 1000; as many as the grid has cells. It reads a grid whose cells are empty,
 * "?", one of these numbers that stands there already, each once, or null where there is none.
 * Refused: things, walls, doors, a path and labels.
 *
 * The cells that hang together by their sides are painted in two colours, both ways round, each part
 * by itself; a way counts where the odd numbers are as many as the cells painted for them and the
 * numbers shown stand on their colours. Four by four without its first cell, 1 to 15, "?" in the
 * other three cells of that diagonal: most 36, least 12. No answer to most and least where no way
 * counts.
 */
export type OddNeighboursQuestion = { ask: "odd-neighbours"; want: "most" | "least" | "can" };

const toMost = 100;
const numbersMost = 64;
const numberMost = 1000;
const asksMost = 8;

/** numbersOf are the numbers that the givens tell. */
function numbersOf({ from, to, numbers }: OddNeighboursGivens): number[] {
  return numbers ?? Array.from({ length: to! - from! + 1 }, (_, i) => from! + i);
}

/** checkOddNeighbours checks the member, the givens and the grid of odd-neighbours. */
export function checkOddNeighbours(q: Obj, g: Obj, scene: GridScene, problems: Problems): void {
  const want = oneOf(q.want, ["most", "least", "can"], "question.want", problems);
  only(g, ["from", "to", "numbers"], "givens", problems, "the givens of odd-neighbours");
  checkNumbers("odd-neighbours", scene, problems, true);
  checkAsks(`odd-neighbours "${want}"`, scene, want === "can" ? [0, 0] : [1, asksMost], problems);
  checkBare(
    "odd-neighbours",
    scene,
    ["walls", "doors", "path", "rowLabels", "colLabels", "rightLabels", "bottomLabels"],
    problems,
  );
  const before = problems.length;
  if (g.numbers !== undefined) {
    if (g.from !== undefined || g.to !== undefined)
      problems.push("givens: odd-neighbours takes from and to, or numbers, one of the two");
    const numbers = list(g.numbers, "givens.numbers", problems, 2, numbersMost);
    numbers.forEach((n, i) => {
      int(n, `givens.numbers[${i}]`, problems, 1, numberMost);
      if (numbers.indexOf(n) !== i) problems.push(`givens.numbers[${i}]: ${n} is named twice`);
    });
  } else {
    const from = int(g.from, "givens.from", problems, 1, toMost);
    const to = int(g.to, "givens.to", problems, 1, toMost);
    if (problems.length === before && to < from)
      problems.push(`givens.to: ${to} is below givens.from, ${from}`);
  }
  if (problems.length > before) return;
  const numbers = numbersOf(g as OddNeighboursGivens);
  const held = heldIn(scene);
  const count = held.flat().filter((h) => h !== null).length;
  if (numbers.length !== count)
    problems.push(`givens: ${numbers.length} numbers are told, and the grid has ${count} cells`);
  const seen = new Set<number>();
  held.forEach((row, r) => {
    row.forEach((h, c) => {
      if (typeof h !== "number") return;
      if (!numbers.includes(h))
        problems.push(`cells[${r}][${c}]: shows ${h}, which is none of the numbers told`);
      if (seen.has(h)) problems.push(`cells[${r}][${c}]: shows ${h}, which stands elsewhere too`);
      seen.add(h);
    });
  });
}

/** A way to paint one part: how many of its cells take odd numbers, and how many of these are asked. */
type Painted = { odd: number; asked: number };

/** waysOf paints each part that hangs together both ways, and keeps the ways the numbers shown allow. */
function waysOf(held: readonly (readonly (Held | undefined)[])[]): Painted[][] {
  const seen = new Set<string>();
  const out: Painted[][] = [];
  held.forEach((row, r0) => {
    row.forEach((first, c0) => {
      if (first === null || seen.has(`${r0},${c0}`)) return;
      seen.add(`${r0},${c0}`);
      const part = [[r0, c0] as const];
      for (const [r, c] of part)
        for (const [dr, dc] of [
          [0, 1],
          [1, 0],
          [0, -1],
          [-1, 0],
        ] as const) {
          const key = `${r + dr},${c + dc}`;
          if ((held[r + dr]?.[c + dc] ?? null) === null || seen.has(key)) continue;
          seen.add(key);
          part.push([r + dr, c + dc]);
        }
      out.push(
        [0, 1].flatMap((side) => {
          const isOdd = ([r, c]: readonly [number, number]) => (r + c) % 2 === side;
          const at = ([r, c]: readonly [number, number]) => held[r]![c]!;
          const fits = part.every((p) => {
            const h = at(p);
            return typeof h !== "number" || (h % 2 === 1) === isOdd(p);
          });
          const odd = part.filter(isOdd);
          return fits
            ? [{ odd: odd.length, asked: odd.filter((p) => at(p) === "ask").length }]
            : [];
        }),
      );
    });
  });
  return out;
}

/** solveOddNeighbours joins the ways of every part, and puts the largest or the smallest numbers at "?". */
export function solveOddNeighbours(
  scene: GridScene,
  { want }: OddNeighboursQuestion,
  g: OddNeighboursGivens,
): Proof {
  const reads = numbersRead(scene);
  const held = heldIn(scene);
  const numbers = numbersOf(g);
  const odds = numbers.filter((n) => n % 2 === 1).length;
  let ways = [{ odd: 0, asked: 0 }];
  for (const part of waysOf(held)) {
    const joined = ways.flatMap((w) =>
      part.map((p) => ({ odd: w.odd + p.odd, asked: w.asked + p.asked })),
    );
    ways = [...new Map(joined.map((w) => [`${w.odd} ${w.asked}`, w])).values()];
  }
  const fits = ways.filter((w) => w.odd === odds);
  if (want === "can") return solved({ truth: fits.length > 0 }, reads);
  if (fits.length === 0)
    return unsolved("the numbers cannot stand so that every two neighbours make an odd sum", reads);
  const cells = held.flat();
  const asks = cells.filter((h) => h === "ask").length;
  const free = numbers
    .filter((n) => !cells.includes(n))
    .sort((a, b) => (want === "most" ? b - a : a - b));
  const made = fits.map(({ asked }) =>
    [
      ...free.filter((n) => n % 2 === 1).slice(0, asked),
      ...free.filter((n) => n % 2 === 0).slice(0, asks - asked),
    ].reduce((a, b) => a + b, 0),
  );
  return solved({ number: want === "most" ? Math.max(...made) : Math.min(...made) }, reads);
}
