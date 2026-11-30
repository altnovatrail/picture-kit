import type { Pen } from "../pen.ts";
import { colors, ink, outline } from "../style.ts";
import { n } from "../svg.ts";

// The chess pieces as flat silhouettes in the house style, the cells of a board by their names,
// and the moves of each piece: what a board of chess draws, and what its solver reads.

export const pieceNames = ["king", "queen", "rook", "bishop", "knight"] as const;
export type PieceName = (typeof pieceNames)[number];
export const sides = ["white", "black"] as const;
export type Side = (typeof sides)[number];

// --- the silhouettes --------------------------------------------------------------------------

/**
 * A shape of a piece in a box from -0.5 to 0.5 each way, y down: a path of
 * commands, each a letter and its points, M, L and C as SVG writes them.
 */
type Outline = readonly (readonly [string, ...number[]])[];

const bodies: Record<PieceName, Outline> = {
  king: [
    ["M", -0.22, 0.3],
    ["C", -0.2, 0.1, -0.31, -0.02, -0.26, -0.12],
    ["C", -0.22, -0.21, -0.1, -0.2, -0.06, -0.15],
    ["L", 0.06, -0.15],
    ["C", 0.1, -0.2, 0.22, -0.21, 0.26, -0.12],
    ["C", 0.31, -0.02, 0.2, 0.1, 0.22, 0.3],
  ],
  queen: [
    ["M", -0.2, 0.3],
    ["C", -0.17, 0.14, -0.13, 0.02, -0.15, -0.06],
    ["L", -0.3, -0.24],
    ["L", -0.18, -0.13],
    ["L", -0.15, -0.35],
    ["L", -0.07, -0.15],
    ["L", 0, -0.39],
    ["L", 0.07, -0.15],
    ["L", 0.15, -0.35],
    ["L", 0.18, -0.13],
    ["L", 0.3, -0.24],
    ["L", 0.15, -0.06],
    ["C", 0.13, 0.02, 0.17, 0.14, 0.2, 0.3],
  ],
  rook: [
    ["M", -0.22, 0.3],
    ["L", -0.17, -0.1],
    ["L", -0.25, -0.13],
    ["L", -0.25, -0.38],
    ["L", -0.14, -0.38],
    ["L", -0.14, -0.29],
    ["L", -0.05, -0.29],
    ["L", -0.05, -0.38],
    ["L", 0.05, -0.38],
    ["L", 0.05, -0.29],
    ["L", 0.14, -0.29],
    ["L", 0.14, -0.38],
    ["L", 0.25, -0.38],
    ["L", 0.25, -0.13],
    ["L", 0.17, -0.1],
    ["L", 0.22, 0.3],
  ],
  bishop: [
    ["M", -0.19, 0.3],
    ["C", -0.12, 0.17, -0.08, 0.08, -0.1, 0.02],
    ["C", -0.2, -0.08, -0.15, -0.24, 0, -0.35],
    ["C", 0.15, -0.24, 0.2, -0.08, 0.1, 0.02],
    ["C", 0.08, 0.08, 0.12, 0.17, 0.19, 0.3],
  ],
  knight: [
    ["M", -0.21, 0.3],
    ["C", -0.2, 0.15, -0.11, 0.06, -0.07, -0.02],
    ["C", -0.15, 0.01, -0.22, 0.04, -0.28, 0.0],
    ["C", -0.34, -0.03, -0.33, -0.09, -0.28, -0.13],
    ["L", -0.07, -0.33],
    ["L", -0.03, -0.45],
    ["L", 0.06, -0.35],
    ["C", 0.21, -0.29, 0.29, -0.11, 0.25, 0.3],
  ],
};

/** The crown of a king: a cross. */
const cross: Outline = [
  ["M", -0.045, -0.15],
  ["L", -0.045, -0.27],
  ["L", -0.12, -0.27],
  ["L", -0.12, -0.355],
  ["L", -0.045, -0.355],
  ["L", -0.045, -0.46],
  ["L", 0.045, -0.46],
  ["L", 0.045, -0.355],
  ["L", 0.12, -0.355],
  ["L", 0.12, -0.27],
  ["L", 0.045, -0.27],
  ["L", 0.045, -0.15],
];

/** The balls on the tips of a queen's crown and on a bishop's mitre. */
const balls: Partial<Record<PieceName, readonly [number, number][]>> = {
  queen: [
    [-0.3, -0.24],
    [-0.15, -0.35],
    [0, -0.39],
    [0.15, -0.35],
    [0.3, -0.24],
  ],
  bishop: [[0, -0.39]],
};

function pathOf(shape: Outline, cx: number, cy: number, size: number): string {
  return `${shape
    .map(([cmd, ...v]) => {
      const pts: string[] = [];
      for (let k = 0; k < v.length; k += 2)
        pts.push(`${n(cx + v[k]! * size)} ${n(cy + v[k + 1]! * size)}`);
      return `${cmd}${pts.join(" ")}`;
    })
    .join("")}Z`;
}

/**
 * drawPiece draws a chess piece centred at cx, cy, size pixels tall: a
 * white piece white with an ink outline, a black one black, each on a
 * plinth, its details — a bishop's slit, a knight's eye — in the other
 * colour.
 */
export function drawPiece(
  pen: Pen,
  piece: PieceName,
  side: Side,
  cx: number,
  cy: number,
  size: number,
): void {
  const fill = side === "white" ? "#ffffff" : colors.black.fill;
  const detail = side === "white" ? ink : "#ffffff";
  const style = {
    fill,
    stroke: ink,
    "stroke-width": outline,
    "stroke-linejoin": "round",
  } as const;
  pen.add(`<g class="piece">`);
  pen.el("path", { d: pathOf(bodies[piece], cx, cy, size), ...style });
  if (piece === "king") pen.el("path", { d: pathOf(cross, cx, cy, size), ...style });
  for (const [x, y] of balls[piece] ?? [])
    pen.el("circle", {
      cx: cx + x * size,
      cy: cy + y * size,
      r: size * 0.055,
      ...style,
      "stroke-width": 1.8,
    });
  if (piece === "bishop")
    pen.el("path", {
      d: `M${n(cx + 0.02 * size)} ${n(cy - 0.25 * size)}L${n(cx + 0.09 * size)} ${n(cy - 0.12 * size)}`,
      stroke: detail,
      "stroke-width": 2,
      "stroke-linecap": "round",
    });
  if (piece === "knight")
    pen.el("circle", { cx: cx - 0.1 * size, cy: cy - 0.2 * size, r: size * 0.032, fill: detail });
  pen.el("rect", {
    x: cx - 0.3 * size,
    y: cy + 0.27 * size,
    width: 0.6 * size,
    height: 0.15 * size,
    rx: 0.04 * size,
    ...style,
  });
  pen.add("</g>");
}

// --- the cells ------------------------------------------------------------------------------

export const columnLetters = "abcdefghij";

/** cellName names a cell by its column's letter from the left and its row's number from the bottom, as "c2"; both from 1. */
export function cellName(column: number, row: number): string {
  return `${columnLetters[column - 1]}${row}`;
}

/** cellAt reads a cell's name on a board of so many rows and columns: its column and row from 1, or nothing. */
export function cellAt(name: unknown, rows: number, cols: number): [number, number] | undefined {
  if (typeof name !== "string") return undefined;
  const m = /^([a-j])(10|[1-9])$/.exec(name);
  if (!m) return undefined;
  const column = columnLetters.indexOf(m[1]!) + 1;
  const row = Number(m[2]);
  return column <= cols && row <= rows ? [column, row] : undefined;
}

// --- the moves ------------------------------------------------------------------------------

/**
 * A board as its solver and its check read it: each cell an index, row by
 * row from a1 — (row - 1) × cols + column - 1 —, on the board or cut out
 * of it, holding a rock, a piece or nothing.
 */
export type Board = {
  rows: number;
  cols: number;
  on: boolean[];
  rock: boolean[];
  /** The kind of piece on each cell, or nothing. */
  piece: (PieceName | undefined)[];
  /** The colour of the piece on each cell, or nothing. */
  side: (Side | undefined)[];
};

export const indexOf = (b: Board, column: number, row: number): number =>
  (row - 1) * b.cols + column - 1;

export const nameOf = (b: Board, i: number): string =>
  cellName((i % b.cols) + 1, Math.floor(i / b.cols) + 1);

const lines: Record<PieceName, readonly [number, number][]> = {
  rook: [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ],
  bishop: [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ],
  queen: [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ],
  king: [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ],
  knight: [
    [1, 2],
    [2, 1],
    [2, -1],
    [1, -2],
    [-1, -2],
    [-2, -1],
    [-2, 1],
    [-1, 2],
  ],
};

/** A rook, a bishop and a queen go any number of cells along a line; a king and a knight make one step. */
export const slides = (piece: PieceName): boolean =>
  piece === "rook" || piece === "bishop" || piece === "queen";

/**
 * attacksOf lists the cells a piece of a kind on cell i attacks, in the
 * order of its lines: a king one cell any way, a knight its jump of two and
 * one over anything; a rook, a bishop and a queen along their lines up to
 * the first piece, which is attacked, or a rock or a cell cut out of the
 * board or its edge, which stop it. A rock or a cell cut out is never
 * attacked. taken tells which cells hold a piece, the board's own when it
 * is left out.
 */
export function attacksOf(
  b: Board,
  piece: PieceName,
  i: number,
  taken: (j: number) => boolean = (j) => b.piece[j] !== undefined,
): number[] {
  const column = (i % b.cols) + 1;
  const row = Math.floor(i / b.cols) + 1;
  const out: number[] = [];
  for (const [dc, dr] of lines[piece]) {
    for (let k = 1; ; k++) {
      const c = column + dc * k;
      const r = row + dr * k;
      if (c < 1 || r < 1 || c > b.cols || r > b.rows) break;
      const j = indexOf(b, c, r);
      if (!b.on[j] || b.rock[j]) break;
      out.push(j);
      if (!slides(piece) || taken(j)) break;
    }
  }
  return out;
}

/** stepsOf lists the cells a piece on cell i may move to: the cells it attacks that hold no piece. */
export function stepsOf(b: Board, piece: PieceName, i: number): number[] {
  return attacksOf(b, piece, i).filter((j) => b.piece[j] === undefined);
}

/** shadeOf tells whether a cell is grey: like a chessboard, a1 grey; in stripes, the odd rows. */
export function shadeOf(
  colouring: "chess" | "stripes" | "none",
  column: number,
  row: number,
): boolean {
  if (colouring === "chess") return (column + row) % 2 === 0;
  if (colouring === "stripes") return row % 2 === 1;
  return false;
}
