/**
 * The computation of pixel pictures: a grid is its rows from the top, each
 * cell the index of its colour in the palette, so that with white and black
 * a white cell is 0 and a black one 1. The operations change a whole grid;
 * the codes say a row in numbers.
 */
export type Grid = number[][];

/** The operations on one card, in the order a scene may name them. */
export const changes = [
  "delete-even-rows",
  "delete-even-columns",
  "turn-right",
  "turn-left",
  "half-turn",
  "mirror",
  "flip",
  "swap",
] as const;
export type Change = (typeof changes)[number];

/** The ways to lay two cards of white and black together, cell by cell. */
export const joins = ["both", "either", "one"] as const;
export type Join = (typeof joins)[number];

export const codes = ["runs", "binary"] as const;
export type Code = (typeof codes)[number];

/** gridOf reads a card's rows, each a text of digits, one for each cell. */
export function gridOf(rows: readonly string[]): Grid {
  return rows.map((r) => [...r].map((c) => Number(c)));
}

/** change applies one operation to a grid and gives the new grid. */
export function change(op: Change, g: Grid): Grid {
  const h = g.length;
  const w = g[0]!.length;
  const make = (rows: number, cols: number, at: (r: number, c: number) => number): Grid =>
    Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => at(r, c)));
  switch (op) {
    case "delete-even-rows":
      return g.filter((_, r) => r % 2 === 0).map((row) => [...row]);
    case "delete-even-columns":
      return g.map((row) => row.filter((_, c) => c % 2 === 0));
    case "turn-right":
      return make(w, h, (r, c) => g[h - 1 - c]![r]!);
    case "turn-left":
      return make(w, h, (r, c) => g[c]![w - 1 - r]!);
    case "half-turn":
      return make(h, w, (r, c) => g[h - 1 - r]![w - 1 - c]!);
    case "mirror":
      return make(h, w, (r, c) => g[r]![w - 1 - c]!);
    case "flip":
      return make(h, w, (r, c) => g[h - 1 - r]![c]!);
    default:
      return make(h, w, (r, c) => 1 - g[r]![c]!);
  }
}

/** joinCell is the colour of a cell of two cards laid together: black, 1, or white, 0. */
export function joinCell(how: Join, a: number, b: number): number {
  if (how === "both") return a === 1 && b === 1 ? 1 : 0;
  if (how === "either") return a === 1 || b === 1 ? 1 : 0;
  return a === b ? 0 : 1;
}

/** join lays two grids of one size together, cell by cell. */
export function join(how: Join, a: Grid, b: Grid): Grid {
  return a.map((row, r) => row.map((v, c) => joinCell(how, v, b[r]![c]!)));
}

/**
 * runsOf says a row of white and black as the lengths of its runs of one
 * colour, the first of white — 0 when the row starts black —, as "0 3 2".
 */
export function runsOf(row: readonly number[]): string {
  const out: number[] = [];
  let colour = 0;
  let length = 0;
  for (const v of row) {
    if (v === colour) length++;
    else {
      out.push(length);
      colour = v;
      length = 1;
    }
  }
  out.push(length);
  return out.join(" ");
}

/** binaryOf reads a row of white and black as a number in binary, black for 1. */
export function binaryOf(row: readonly number[]): string {
  return String(row.reduce((m, v) => 2 * m + v, 0));
}

/** codeOf is the code of a row, as a card writes it beside the row. */
export function codeOf(code: Code, row: readonly number[]): string {
  return code === "runs" ? runsOf(row) : binaryOf(row);
}
