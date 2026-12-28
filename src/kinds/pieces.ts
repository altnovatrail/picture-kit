import type { Drawn, Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, nameOf, type Tongue } from "../lang.ts";
import type { Pen } from "../pen.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems, text } from "../read.ts";
import { colorsRu, plural } from "../ru.ts";
import {
  type ColorName,
  colorNames,
  colors,
  faint,
  ground,
  ink,
  isColor,
  outline,
} from "../style.ts";
import { type P, poly } from "../svg.ts";
import { article } from "../words.ts";

/**
 * Pieces: polyomino pieces cut from squared paper, drawn apart in a row, each
 * a list of its squares, a colour and an optional label under it; and
 * optionally a board, the outline of squares the pieces are to cover, drawn
 * below at the same scale. A square is [row, column], counted from 0 at the
 * top left of its piece, or [row, column, half] for the triangle left when a
 * square is cut along a diagonal: "nw" keeps the half at the top-left corner,
 * "ne", "sw" and "se" the others. Every piece is drawn square by square, its
 * inner lines showing, so the squares can be counted.
 */
export const halves = ["nw", "ne", "sw", "se"] as const;
export type Half = (typeof halves)[number];
export type Square = [number, number] | [number, number, Half];
export type Piece = { cells: Square[]; color: ColorName; label?: string };
export type Board = {
  rows?: number;
  cols?: number;
  cells?: Square[];
  color?: ColorName;
  label?: string;
};
export type PiecesScene = { kind: "pieces"; pieces: Piece[]; board?: Board };

type Side = "top" | "right" | "bottom" | "left";
const opposite: Record<Side, Side> = {
  top: "bottom",
  bottom: "top",
  left: "right",
  right: "left",
};
const step: Record<Side, [number, number]> = {
  top: [-1, 0],
  bottom: [1, 0],
  left: [0, -1],
  right: [0, 1],
};
const unitSide: Record<Side, [P, P]> = {
  top: [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
  ],
  right: [
    { x: 1, y: 0 },
    { x: 1, y: 1 },
  ],
  bottom: [
    { x: 0, y: 1 },
    { x: 1, y: 1 },
  ],
  left: [
    { x: 0, y: 0 },
    { x: 0, y: 1 },
  ],
};
/** The corners and the whole sides of a square and of each half of one. */
const forms: Record<Half | "full", { points: P[]; sides: Side[]; cut?: [P, P] }> = {
  full: {
    points: [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 1, y: 1 },
      { x: 0, y: 1 },
    ],
    sides: ["top", "right", "bottom", "left"],
  },
  nw: {
    points: [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 0, y: 1 },
    ],
    sides: ["top", "left"],
    cut: [
      { x: 1, y: 0 },
      { x: 0, y: 1 },
    ],
  },
  ne: {
    points: [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 1, y: 1 },
    ],
    sides: ["top", "right"],
    cut: [
      { x: 0, y: 0 },
      { x: 1, y: 1 },
    ],
  },
  sw: {
    points: [
      { x: 0, y: 0 },
      { x: 1, y: 1 },
      { x: 0, y: 1 },
    ],
    sides: ["left", "bottom"],
    cut: [
      { x: 0, y: 0 },
      { x: 1, y: 1 },
    ],
  },
  se: {
    points: [
      { x: 1, y: 0 },
      { x: 1, y: 1 },
      { x: 0, y: 1 },
    ],
    sides: ["right", "bottom"],
    cut: [
      { x: 1, y: 0 },
      { x: 0, y: 1 },
    ],
  },
};

/** The side of a square of a piece, at the picture's own size. */
export const square = 36;
const most = { pieces: 10, squares: 12, extent: 6, boardExtent: 12, boardSquares: 144 };
const halfWords: Record<Half, string> = {
  nw: "top-left",
  ne: "top-right",
  sw: "bottom-left",
  se: "bottom-right",
};

type Sq = { r: number; c: number; form: Half | "full" };

/** squaresOf moves a shape's squares so that its top row and left column are 0. */
function squaresOf(cells: readonly Square[]): Sq[] {
  const r0 = Math.min(...cells.map((s) => s[0]));
  const c0 = Math.min(...cells.map((s) => s[1]));
  return cells.map((s) => ({ r: s[0] - r0, c: s[1] - c0, form: s[2] ?? "full" }));
}

function boardSquares(board: Board): Sq[] {
  if (board.cells) return squaresOf(board.cells);
  const out: Sq[] = [];
  for (let r = 0; r < (board.rows ?? 1); r++)
    for (let c = 0; c < (board.cols ?? 1); c++) out.push({ r, c, form: "full" });
  return out;
}

function extent(squares: readonly Sq[]): { rows: number; cols: number } {
  return {
    rows: Math.max(...squares.map((s) => s.r)) + 1,
    cols: Math.max(...squares.map((s) => s.c)) + 1,
  };
}

/** joined tells whether a square meets the next one along a side, whole side to whole side. */
function joined(squares: readonly Sq[], sq: Sq, side: Side): boolean {
  if (!forms[sq.form].sides.includes(side)) return false;
  const [dr, dc] = step[side];
  const other = squares.find((o) => o.r === sq.r + dr && o.c === sq.c + dc);
  return other !== undefined && forms[other.form].sides.includes(opposite[side]);
}

function connected(squares: readonly Sq[]): boolean {
  const seen = new Set<Sq>([squares[0]!]);
  const todo = [squares[0]!];
  while (todo.length > 0) {
    const sq = todo.pop()!;
    for (const side of forms[sq.form].sides) {
      if (!joined(squares, sq, side)) continue;
      const [dr, dc] = step[side];
      const other = squares.find((o) => o.r === sq.r + dr && o.c === sq.c + dc)!;
      if (!seen.has(other)) {
        seen.add(other);
        todo.push(other);
      }
    }
  }
  return seen.size === squares.length;
}

function checkSquares(
  value: unknown,
  path: string,
  problems: Problems,
  count: number,
  span: number,
  wide: number,
): void {
  const before = problems.length;
  const cells = list(value, path, problems, 1, count);
  const seen = new Set<string>();
  cells.forEach((sq, i) => {
    const at = `${path}[${i}]`;
    if (!Array.isArray(sq) || sq.length < 2 || sq.length > 3) {
      problems.push(`${at}: must be [row, column] or [row, column, half], counted from 0`);
      return;
    }
    const r = int(sq[0], `${at}[0]`, problems, 0, span - 1);
    const c = int(sq[1], `${at}[1]`, problems, 0, span - 1);
    if (sq.length === 3) oneOf(sq[2], halves, `${at}[2]`, problems);
    if (seen.has(`${r},${c}`)) problems.push(`${at}: the square ${r}, ${c} is named twice`);
    seen.add(`${r},${c}`);
  });
  if (problems.length > before) return;
  const squares = squaresOf(cells as Square[]);
  const { rows, cols } = extent(squares);
  if (rows > wide || cols > wide)
    problems.push(`${path}: a shape spans at most ${wide} rows and ${wide} columns`);
  if (!connected(squares))
    problems.push(`${path}: the squares must join side to side into one piece`);
}

/** outlineOf chains the outer sides of a shape's squares into closed loops. */
function outlineOf(squares: readonly Sq[]): P[][] {
  const segments: [P, P][] = [];
  for (const sq of squares) {
    const at = (p: P): P => ({ x: sq.c + p.x, y: sq.r + p.y });
    for (const side of forms[sq.form].sides)
      if (!joined(squares, sq, side)) segments.push([at(unitSide[side][0]), at(unitSide[side][1])]);
    const cut = forms[sq.form].cut;
    if (cut) segments.push([at(cut[0]), at(cut[1])]);
  }
  const key = (p: P) => `${p.x},${p.y}`;
  const used = new Set<number>();
  const loops: P[][] = [];
  for (let first = 0; first < segments.length; first++) {
    if (used.has(first)) continue;
    used.add(first);
    const loop = [segments[first]![0], segments[first]![1]];
    for (;;) {
      const end = key(loop[loop.length - 1]!);
      const next = segments.findIndex(
        (seg, i) => !used.has(i) && (key(seg[0]) === end || key(seg[1]) === end),
      );
      if (next < 0) break;
      used.add(next);
      const seg = segments[next]!;
      loop.push(key(seg[0]) === end ? seg[1] : seg[0]);
    }
    loops.push(loop);
  }
  return loops;
}

/** drawShape draws a shape's squares, each size pixels square, at x, y: fills, lines, outline. */
function drawShape(
  pen: Pen,
  squares: readonly Sq[],
  x: number,
  y: number,
  size: number,
  fill: string,
  lines: string,
  what: string,
  dashed = false,
): void {
  for (const sq of squares) {
    pen.el("path", {
      class: sq.form === "full" ? what : `${what}-half`,
      d: poly(
        forms[sq.form].points.map((p) => ({
          x: x + (sq.c + p.x) * size,
          y: y + (sq.r + p.y) * size,
        })),
      ),
      fill,
    });
  }
  for (const sq of squares)
    for (const side of ["right", "bottom"] as const) {
      if (!joined(squares, sq, side)) continue;
      const [a, b] = unitSide[side];
      pen.el("path", {
        d: poly(
          [
            { x: x + (sq.c + a.x) * size, y: y + (sq.r + a.y) * size },
            { x: x + (sq.c + b.x) * size, y: y + (sq.r + b.y) * size },
          ],
          false,
        ),
        stroke: lines,
        "stroke-width": 1.8,
        "stroke-dasharray": dashed ? "4 4" : undefined,
      });
    }
  const loops = outlineOf(squares).map((loop) => {
    const closed =
      loop.length > 2 &&
      loop[0]!.x === loop[loop.length - 1]!.x &&
      loop[0]!.y === loop[loop.length - 1]!.y;
    const pts = (closed ? loop.slice(0, -1) : loop).map((p) => ({
      x: x + p.x * size,
      y: y + p.y * size,
    }));
    return poly(pts, closed);
  });
  pen.el("path", {
    d: loops.join(""),
    fill: "none",
    stroke: ink,
    "stroke-width": outline,
    "stroke-linejoin": "round",
    "stroke-linecap": "round",
  });
}

/** sayShape says a shape's squares, row by row, so that it can be drawn again from the words. */
export function sayShape(squares: readonly Sq[]): string {
  const { rows, cols } = extent(squares);
  const whole = squares.filter((s) => s.form === "full").length;
  const cut = squares.length - whole;
  const amount = [
    whole > 0 ? `${whole} square${whole === 1 ? "" : "s"}` : "",
    cut > 0
      ? `${cut} half square${cut === 1 ? " (half of a square cut along a diagonal)" : "s (halves of squares cut along a diagonal)"}`
      : "",
  ]
    .filter((part) => part !== "")
    .join(" and ");
  const lone = squares[0]!;
  if (squares.length === 1 && lone.form !== "full")
    return `a triangle, the ${halfWords[lone.form]} half of a square cut along a diagonal`;
  if (cut === 0 && whole === rows * cols) {
    if (whole === 1) return "1 square";
    if (rows === 1) return `${whole} squares in a row`;
    if (cols === 1) return `${whole} squares in a column`;
    return `${article(String(rows))} by ${cols} rectangle of ${whole} squares (${rows} rows of ${cols})`;
  }
  const byRow: string[] = [];
  for (let r = 0; r < rows; r++) {
    const parts = squares
      .filter((s) => s.r === r)
      .sort((a, b) => a.c - b.c)
      .map((s) =>
        s.form === "full"
          ? `column ${s.c + 1}`
          : `the ${halfWords[s.form]} half of column ${s.c + 1}`,
      );
    byRow.push(`row ${r + 1}: ${parts.join(", ")}`);
  }
  return `${amount}, ${rows} row${rows === 1 ? "" : "s"} by ${cols} column${
    cols === 1 ? "" : "s"
  } from the top left (${byRow.join("; ")})`;
}

const halfWordsRu: Record<Half, string> = {
  nw: "левая верхняя",
  ne: "правая верхняя",
  sw: "левая нижняя",
  se: "правая нижняя",
};

const squaresRu = (k: number): string => `${k} ${plural(k, "клетка", "клетки", "клеток")}`;
/** ofRu says how many squares after "из": "из 1 клетки", "из 6 клеток". */
const ofRu = (k: number): string => `${k} ${plural(k, "клетки", "клеток", "клеток")}`;

/** sayShapeRu says a shape's squares in Russian, row by row, as sayShape does. */
function sayShapeRu(squares: readonly Sq[]): string {
  const { rows, cols } = extent(squares);
  const whole = squares.filter((s) => s.form === "full").length;
  const cut = squares.length - whole;
  const amount = [
    whole > 0 ? squaresRu(whole) : "",
    cut > 0
      ? `${cut} ${plural(cut, "половинка", "половинки", "половинок")} ${
          cut === 1
            ? "клетки (половина клетки, разрезанной по диагонали)"
            : "клеток (половинки клеток, разрезанных по диагонали)"
        }`
      : "",
  ]
    .filter((part) => part !== "")
    .join(" и ");
  const lone = squares[0]!;
  if (squares.length === 1 && lone.form !== "full")
    return `треугольник — ${halfWordsRu[lone.form]} половина клетки, разрезанной по диагонали`;
  if (cut === 0 && whole === rows * cols) {
    if (whole === 1) return "1 клетка";
    if (rows === 1) return `${squaresRu(whole)} в ряд`;
    if (cols === 1) return `${squaresRu(whole)} в столбец`;
    return `прямоугольник ${rows} на ${cols} из ${ofRu(whole)} (${rows} ${plural(rows, "ряд", "ряда", "рядов")} по ${cols})`;
  }
  const byRow: string[] = [];
  for (let r = 0; r < rows; r++) {
    const parts = squares
      .filter((s) => s.r === r)
      .sort((a, b) => a.c - b.c)
      .map((s) =>
        s.form === "full"
          ? `столбец ${s.c + 1}`
          : `${halfWordsRu[s.form]} половина клетки в столбце ${s.c + 1}`,
      );
    byRow.push(`ряд ${r + 1}: ${parts.join(", ")}`);
  }
  return `${amount}, ${rows} ${plural(rows, "ряд", "ряда", "рядов")} на ${cols} ${plural(cols, "столбец", "столбца", "столбцов")}, считая от левого верхнего угла (${byRow.join("; ")})`;
}

/**
 * describeRu says the pieces in Russian. A piece labelled with a name or a word is named by its
 * label alone, in the nominative — «Зара: красная, …» —, else by its letter or its place —
 * «Фигурка A: красная, …»; the board's label stands in quotes.
 */
function describeRu(typed: PiecesScene, tongue: Tongue): string {
  const k = typed.pieces.length;
  const out = [
    `${k} ${plural(k, "фигурка", "фигурки", "фигурок")}, ${plural(k, "вырезанная", "вырезанные", "вырезанных")} из бумаги в клетку${k > 1 ? ", лежат отдельно в ряд слева направо" : ""}.`,
  ];
  typed.pieces.forEach((p, i) => {
    const label = p.label === undefined ? undefined : tongue.own(p.label);
    const head =
      label === undefined
        ? `Фигурка ${i + 1}`
        : nameOf(p.label!) || /\p{L}{2}/u.test(label)
          ? `${label[0]!.toUpperCase()}${label.slice(1)}`
          : `Фигурка ${label}`;
    out.push(`${head}: ${colorsRu[p.color].f}, ${sayShapeRu(squaresOf(p.cells))}.`);
  });
  if (typed.board) {
    const b = typed.board;
    const squares = boardSquares(b);
    const { rows, cols } = extent(squares);
    const shape =
      !b.cells && rows === 1
        ? `полоска из ${ofRu(cols)} в ряд`
        : !b.cells && cols === 1
          ? `полоска из ${ofRu(rows)} в столбец`
          : sayShapeRu(squares);
    out.push(
      `Под ${k === 1 ? "ней" : "ними"} ${b.color ? `${colorsRu[b.color].n} ` : ""}поле${
        b.label ? ` с подписью «${tongue.own(b.label)}»` : ""
      }, которое нужно закрыть: ${shape}.`,
    );
  }
  return out.join(" ");
}

/**
 * drawPieces draws a scene of pieces with squares size pixels square, the outlines as wide at
 * every size: a picture of choices draws pieces at the scale of the task's own picture so.
 */
export function drawPieces(scene: Obj, pen: Pen, size = square): Drawn {
  const typed = scene as unknown as PiecesScene;
  const room = 640 - 2 * margin;
  const gap = 30;
  // Pieces in a row make a picture wide, so that on a phone's sheet their letters are larger.
  const label = pen.tongue.phone ? 23 : 18;
  const shapes = typed.pieces.map((p) => {
    const squares = squaresOf(p.cells);
    const { rows, cols } = extent(squares);
    return { piece: p, squares, w: cols * size, h: rows * size };
  });
  const rows: (typeof shapes)[] = [];
  let width = 0;
  for (const shape of shapes) {
    const row = rows[rows.length - 1];
    const used = row ? row.reduce((sum, s) => sum + s.w + gap, -gap) : 0;
    if (row && used + gap + shape.w <= room) row.push(shape);
    else rows.push([shape]);
  }
  const rowWidth = (row: typeof shapes) => row.reduce((sum, s) => sum + s.w + gap, -gap);
  width = Math.max(...rows.map(rowWidth));
  const board = typed.board ? boardSquares(typed.board) : undefined;
  const boardSize = board ? extent(board) : undefined;
  if (boardSize) width = Math.max(width, boardSize.cols * size);
  let y = margin + outline;
  for (const row of rows) {
    const h = Math.max(...row.map((s) => s.h));
    const labelled = row.some((s) => s.piece.label);
    let x = margin + (width - rowWidth(row)) / 2;
    for (const s of row) {
      const c = colors[s.piece.color];
      drawShape(pen, s.squares, x, y + (h - s.h) / 2, size, c.fill, c.dark, "square");
      if (s.piece.label)
        pen.text(x + s.w / 2, y + h + 20, pen.tongue.own(s.piece.label), { size: label });
      x += s.w + gap;
    }
    y += h + (labelled ? 36 : 0) + gap;
  }
  if (board && boardSize && typed.board) {
    y += 6;
    const color = typed.board.color;
    drawShape(
      pen,
      board,
      margin + (width - boardSize.cols * size) / 2,
      y,
      size,
      color ? colors[color].fill : ground,
      color ? colors[color].dark : faint,
      "board",
      !color,
    );
    y += boardSize.rows * size;
    if (typed.board.label) {
      pen.text(margin + width / 2, y + 20, pen.tongue.own(typed.board.label), { size: label });
      y += 36;
    }
    y += gap;
  }
  return { width: width + 2 * margin, height: y - gap + outline + margin };
}

export const pieces: Kind = {
  kind: "pieces",
  members: ["kind", "pieces", "board"],
  languages: ["en", "ru"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    list(scene.pieces, "pieces", problems, 1, most.pieces).forEach((piece, i) => {
      const path = `pieces[${i}]`;
      if (!isObj(piece)) {
        problems.push(`${path}: must be a piece with cells and a color`);
        return;
      }
      only(piece, ["cells", "color", "label"], path, problems);
      checkSquares(piece.cells, `${path}.cells`, problems, most.squares, 10, most.extent);
      if (!isColor(piece.color))
        problems.push(`${path}.color: must be a colour: ${colorNames.join(", ")}`);
      if (piece.label !== undefined) text(piece.label, `${path}.label`, problems, 4);
    });
    if (scene.board === undefined) return;
    const board = scene.board;
    if (!isObj(board)) {
      problems.push("board: must be rows and cols, or cells");
      return;
    }
    only(board, ["rows", "cols", "cells", "color", "label"], "board", problems);
    const sized = board.rows !== undefined || board.cols !== undefined;
    if (sized && board.cells !== undefined)
      problems.push("board: has either rows and cols, or cells, not both");
    else if (board.cells !== undefined)
      checkSquares(
        board.cells,
        "board.cells",
        problems,
        most.boardSquares,
        most.boardExtent,
        most.boardExtent,
      );
    else if (!sized) problems.push("board: must have rows and cols, or cells");
    else {
      int(board.rows, "board.rows", problems, 1, most.boardExtent);
      int(board.cols, "board.cols", problems, 1, most.boardExtent);
    }
    if (board.color !== undefined && !isColor(board.color))
      problems.push(`board.color: must be a colour: ${colorNames.join(", ")}`);
    if (board.label !== undefined) text(board.label, "board.label", problems, 12);
  },
  draw(scene: Obj, pen: Pen) {
    return drawPieces(scene, pen);
  },
  describe(scene: Obj, tongue: Tongue = english) {
    const typed = scene as unknown as PiecesScene;
    if (tongue.lang === "ru") return describeRu(typed, tongue);
    const k = typed.pieces.length;
    const out = [
      `${k} piece${k === 1 ? "" : "s"} cut from squared paper, drawn apart in a row${k > 1 ? " from the left" : ""}.`,
    ];
    typed.pieces.forEach((p, i) => {
      out.push(
        `Piece ${p.label ?? i + 1}: ${colors[p.color].word}, ${sayShape(squaresOf(p.cells))}.`,
      );
    });
    if (typed.board) {
      const b = typed.board;
      const squares = boardSquares(b);
      const { rows, cols } = extent(squares);
      const shape =
        !b.cells && rows === 1
          ? `a strip of ${cols} squares in a row`
          : !b.cells && cols === 1
            ? `a strip of ${rows} squares in a column`
            : sayShape(squares);
      out.push(
        `Below them, ${article(`${b.color ? `${colors[b.color].word} ` : ""}board`)} to cover${
          b.label ? `, labelled "${b.label}"` : ""
        }: ${shape}.`,
      );
    }
    return out.join(" ");
  },
};
