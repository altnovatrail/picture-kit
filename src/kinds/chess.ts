import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, type Tongue } from "../lang.ts";
import type { Pen } from "../pen.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems, text } from "../read.ts";
import { colors, faint, ink, outline } from "../style.ts";
import { n } from "../svg.ts";
import { article, capital, listOf } from "../words.ts";
import {
  attacksOf,
  type Board,
  cellAt,
  columnLetters,
  drawPiece,
  indexOf,
  nameOf,
  type PieceName,
  pieceNames,
  type Side,
  shadeOf,
  sides,
  slides,
  stepsOf,
} from "./chess-parts.ts";
import { type Group, labelOf, sayRu, titlesRu } from "./chess-ru.ts";

/**
 * Chess: a board of rows and columns, its columns lettered from a on the
 * left and its rows numbered from 1 at the bottom, as a chessboard names its
 * cells; shaded like a chessboard, in stripes or not at all; some cells cut
 * out of it, some blocked, hatched. Kings, queens, rooks, bishops and knights,
 * black or white, stand in its cells.
 *
 * A piece moves as in chess, and attacks each cell it could move to were the
 * cell empty, whatever the colours: a rook, a bishop and a queen go along
 * their lines and stop at the first piece, which they attack, or at a blocked
 * cell, a cell cut out or the edge, which they do not; a king and a knight
 * make one step, a knight over anything. No piece stands on a blocked cell.
 *
 * The board may show, as well: a red dot in each empty cell the pieces
 * attack and a red frame round each piece they attack (`attacked`), or
 * those the pieces of one colour attack, the colour named; a label
 * in a cell, as "B" or "?" (`marks`); the path a piece came along, from cell
 * to cell, to the cell it stands on (`path`); or beside it a second board,
 * the goal, with the pieces where they are to go (`goal`). The words name
 * every cell of all of these, so a question that counts the attacked cells
 * the picture marks reads the count in them.
 */
export type Piece = { piece: PieceName; at: string; color?: Side };
export type Mark = { at: string; label: string };
export const shadings = ["chess", "stripes", "none"] as const;
export type Shading = (typeof shadings)[number];
export type ChessScene = {
  kind: "chess";
  rows: number;
  cols: number;
  shading?: Shading;
  off?: string[];
  blocked?: string[];
  pieces?: Piece[];
  attacked?: boolean | Side;
  marks?: Mark[];
  path?: string[];
  goal?: Piece[];
};

const leastSide = 2;
const mostSide = 10;
const mostPieces = 20;
const mostMarks = 12;
const wide = 616;
const gutter = 22;
const under = 24;
const tall = 480;
const titleHigh = 26;
const boardsGap = 36;

const sideOf = (p: Piece): Side => p.color ?? "black";

// --- the board as numbers ---------------------------------------------------------------------

/** cellsOf turns cell names into cell indices of a board of so many rows and columns, from a1. */
function cellsOf(s: ChessScene, names: readonly string[] | undefined): number[] {
  return (names ?? []).map((name) => {
    const [c, r] = cellAt(name, s.rows, s.cols)!;
    return (r - 1) * s.cols + c - 1;
  });
}

/**
 * boardOf reads a scene's board: which cells are on it, which blocked, and
 * the kind of piece in each cell, of the scene's pieces or, when told, of
 * the goal's.
 */
export function boardOf(s: ChessScene, pieces: readonly Piece[] = s.pieces ?? []): Board {
  const size = s.rows * s.cols;
  const on = Array.from({ length: size }, () => true);
  for (const i of cellsOf(s, s.off)) on[i] = false;
  const rock = Array.from({ length: size }, () => false);
  for (const i of cellsOf(s, s.blocked)) rock[i] = true;
  const piece: (PieceName | undefined)[] = Array.from({ length: size }, () => undefined);
  const side: (Side | undefined)[] = Array.from({ length: size }, () => undefined);
  const at = cellsOf(
    s,
    pieces.map((p) => p.at),
  );
  pieces.forEach((p, k) => {
    piece[at[k]!] = p.piece;
    side[at[k]!] = sideOf(p);
  });
  return { rows: s.rows, cols: s.cols, on, rock, piece, side };
}

/** isFree tells whether a piece may stand on cell i: on the board and not blocked. */
export const isFree = (b: Board, i: number): boolean => b.on[i]! && !b.rock[i]!;

/** pieceCells lists the cells that hold a piece, from a1. */
export const pieceCells = (b: Board): number[] =>
  b.piece.flatMap((p, i) => (p === undefined ? [] : [i]));

/** attackedBy is the set of cells the pieces of a board attack, or its pieces of one colour, each cell once. */
export function attackedBy(b: Board, by?: Side): Set<number> {
  const out = new Set<number>();
  for (const i of pieceCells(b))
    if (by === undefined || b.side[i] === by)
      for (const j of attacksOf(b, b.piece[i]!, i)) out.add(j);
  return out;
}

/** shownBy is the colour of the pieces whose attacks a scene shows; undefined for every piece's. */
export const shownBy = (s: ChessScene): Side | undefined =>
  s.attacked === "white" || s.attacked === "black" ? s.attacked : undefined;

/**
 * isMove tells whether the piece on cell `from` may move to cell `to`, as
 * the board stands, the piece itself on `from`.
 */
export function isMove(b: Board, from: number, to: number): boolean {
  const piece = b.piece[from];
  return piece !== undefined && stepsOf(b, piece, from).includes(to);
}

// --- the check --------------------------------------------------------------------------------

/** checkCell reads a cell's name, and pushes a problem unless it names a cell of the board. */
function checkCell(value: unknown, path: string, s: Obj, problems: Problems): string | undefined {
  const rows = s.rows as number;
  const cols = s.cols as number;
  if (cellAt(value, rows, cols)) return value as string;
  problems.push(
    `${path}: must name a cell of the board, a letter a to ${columnLetters[cols - 1]} and a number 1 to ${rows}, as "b2"`,
  );
  return undefined;
}

/** checkNames reads a list of distinct cells, none of them in `taken`, which says why a cell is not allowed. */
function checkNames(
  value: unknown,
  path: string,
  s: Obj,
  most: number,
  taken: (name: string) => string | undefined,
  problems: Problems,
): string[] | undefined {
  const before = problems.length;
  const names = list(value, path, problems, 1, most);
  names.forEach((v, i) => {
    const name = checkCell(v, `${path}[${i}]`, s, problems);
    if (name === undefined) return;
    if (names.indexOf(name) < i) problems.push(`${path}[${i}]: ${name} is listed already`);
    const why = taken(name);
    if (why) problems.push(`${path}[${i}]: ${name} ${why}`);
  });
  return problems.length === before ? (names as string[]) : undefined;
}

type Taken = Map<string, string>;

function checkPieces(
  value: unknown,
  path: string,
  s: Obj,
  taken: Taken,
  problems: Problems,
): Piece[] | undefined {
  const before = problems.length;
  const own = new Set<string>();
  list(value, path, problems, 1, mostPieces).forEach((p, i) => {
    const at = `${path}[${i}]`;
    if (!isObj(p)) {
      problems.push(`${at}: must be a piece and its cell, as {"piece": "knight", "at": "b1"}`);
      return;
    }
    only(p, ["piece", "at", "color"], at, problems, "a piece");
    oneOf(p.piece, pieceNames, `${at}.piece`, problems);
    if (p.color !== undefined) oneOf(p.color, sides, `${at}.color`, problems);
    const name = checkCell(p.at, `${at}.at`, s, problems);
    if (name === undefined) return;
    const why = taken.get(name) ?? (own.has(name) ? "holds a piece already" : undefined);
    if (why) problems.push(`${at}.at: ${name} ${why}`);
    own.add(name);
  });
  return problems.length === before ? (value as Piece[]) : undefined;
}

/** tallyOf counts the pieces of each kind and colour, by "black knight". */
function tallyOf(pieces: readonly Piece[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const p of pieces) {
    const key = `${sideOf(p)} ${p.piece}`;
    out.set(key, (out.get(key) ?? 0) + 1);
  }
  return out;
}

const placing = (pieces: readonly Piece[]) =>
  pieces
    .map((p) => `${sideOf(p)} ${p.piece} ${p.at}`)
    .sort((a, b) => a.localeCompare(b))
    .join(",");

function checkGoal(s: Obj, pieces: Piece[] | undefined, taken: Taken, problems: Problems): void {
  if (s.goal === undefined) return;
  if (!pieces) {
    problems.push("goal: the pieces go to the goal, and no piece stands");
    return;
  }
  const goal = checkPieces(s.goal, "goal", s, taken, problems);
  if (!goal) return;
  const have = tallyOf(pieces);
  const want = tallyOf(goal);
  if (have.size !== want.size || [...have].some(([k, v]) => want.get(k) !== v))
    problems.push("goal: must hold the same pieces as the board, each kind and colour as many");
  else if (placing(goal) === placing(pieces))
    problems.push("goal: is the board itself; the goal places the pieces elsewhere");
  for (const member of ["path", "attacked", "marks"])
    if (s[member] !== undefined) problems.push(`${member}: a board with a goal shows no ${member}`);
}

function checkPath(
  s: Obj,
  pieces: Piece[] | undefined,
  taken: Taken,
  problems: Problems,
): string[] | undefined {
  if (s.path === undefined) return undefined;
  const size = (s.rows as number) * (s.cols as number);
  const path = checkNames(s.path, "path", s, size, (name) => taken.get(name), problems);
  if (!path || path.length < 2) {
    if (path) problems.push("path: must hold at least 2 cells, from where it starts to the piece");
    return undefined;
  }
  const last = path[path.length - 1]!;
  const mover = pieces?.find((p) => p.at === last);
  if (!mover) {
    problems.push(`path: ends on ${last}, where a piece stands; none stands there`);
    return undefined;
  }
  const scene = s as unknown as ChessScene;
  const board = boardOf(
    scene,
    pieces!.filter((p) => p !== mover),
  );
  const cells = cellsOf(scene, path);
  const before = problems.length;
  path.forEach((name, i) => {
    if (i < path.length - 1 && board.piece[cells[i]!] !== undefined)
      problems.push(`path[${i}]: ${name} holds a piece; the path passes empty cells to its piece`);
  });
  if (problems.length > before) return undefined;
  for (let i = 1; i < path.length; i++) {
    // The piece stands on each cell of the path in turn, and on no other.
    const from = cells[i - 1]!;
    board.piece[from] = mover.piece;
    if (!isMove(board, from, cells[i]!))
      problems.push(`path[${i}]: ${path[i - 1]} to ${path[i]} is not a move of a ${mover.piece}`);
    board.piece[from] = undefined;
  }
  return problems.length > before ? undefined : path;
}

function checkMarks(
  s: Obj,
  taken: Taken,
  path: string[] | undefined,
  dotted: ReadonlySet<string>,
  problems: Problems,
): void {
  if (s.marks === undefined) return;
  const seen = new Set<string>();
  list(s.marks, "marks", problems, 1, mostMarks).forEach((m, i) => {
    const at = `marks[${i}]`;
    if (!isObj(m)) {
      problems.push(`${at}: must be a cell and its label, as {"at": "e5", "label": "B"}`);
      return;
    }
    only(m, ["at", "label"], at, problems, "a mark");
    text(m.label, `${at}.label`, problems, 2);
    const name = checkCell(m.at, `${at}.at`, s, problems);
    if (name === undefined) return;
    const why =
      taken.get(name) ??
      (seen.has(name) ? "holds a mark already" : undefined) ??
      (path?.includes(name) ? "is on the path; a mark stands in a cell of its own" : undefined) ??
      (dotted.has(name) ? "is attacked, and holds a red dot" : undefined);
    if (why) problems.push(`${at}.at: ${name} ${why}`);
    seen.add(name);
  });
}

function checkAttacked(s: Obj, pieces: Piece[] | undefined, problems: Problems): void {
  const shown = s.attacked;
  if (shown === undefined || shown === false) return;
  if (shown !== true && shown !== "white" && shown !== "black")
    problems.push("attacked: must be true, false, white or black");
  else if (s.pieces === undefined)
    problems.push("attacked: marks the cells the pieces attack, and no piece stands");
  else if (shown !== true && pieces && !pieces.some((p) => sideOf(p) === shown))
    problems.push(
      `attacked: marks the cells the ${shown} pieces attack, and no ${shown} piece stands`,
    );
}

function check(s: Obj, problems: Problems): void {
  const before = problems.length;
  int(s.rows, "rows", problems, leastSide, mostSide);
  int(s.cols, "cols", problems, leastSide, mostSide);
  if (problems.length > before) return;
  if (s.shading !== undefined) oneOf(s.shading, shadings, "shading", problems);
  const size = (s.rows as number) * (s.cols as number);
  const taken: Taken = new Map();
  if (s.off !== undefined) {
    const off = checkNames(s.off, "off", s, Math.floor(size / 2), () => undefined, problems);
    for (const name of off ?? []) taken.set(name, "is cut out of the board");
  }
  if (s.blocked !== undefined) {
    const blocked = checkNames(s.blocked, "blocked", s, size, (name) => taken.get(name), problems);
    for (const name of blocked ?? []) taken.set(name, "is blocked");
    if (blocked && size - taken.size < 2)
      problems.push("blocked: leaves fewer than 2 cells a piece may stand on");
  }
  if (problems.length > before) return;
  const pieces =
    s.pieces === undefined ? undefined : checkPieces(s.pieces, "pieces", s, taken, problems);
  checkAttacked(s, pieces, problems);
  if (problems.length > before) return;
  checkGoal(s, pieces, taken, problems);
  const path = checkPath(s, pieces, taken, problems);
  if (path && s.attacked)
    problems.push("attacked: a board shows either the attacked cells or a path");
  const marked = new Map(taken);
  for (const p of pieces ?? []) marked.set(p.at, "holds a piece");
  const scene = s as unknown as ChessScene;
  const dotted = new Set<string>();
  if (s.attacked) {
    const b = boardOf(scene);
    for (const i of attackedBy(b, shownBy(scene))) dotted.add(nameOf(b, i));
  }
  checkMarks(s, marked, path, dotted, problems);
}

// --- words ------------------------------------------------------------------------------------

const cellWords = (names: readonly string[]) =>
  names.length === 1 ? `cell ${names[0]}` : `cells ${listOf(names)}`;

/** byCell orders cell names as a chessboard reads them: by column, then by row. */
function byCell(a: string, b: string): number {
  return a[0] === b[0] ? Number(a.slice(1)) - Number(b.slice(1)) : a.localeCompare(b);
}

const sorted = (names: readonly string[]) => [...names].sort((a, b) => byCell(a, b));

/** groupsOf gathers pieces by kind and colour, in the order of their first one, each group's cells in order. */
function groupsOf(pieces: readonly Piece[]): Group[] {
  const groups: { side: Side; piece: PieceName; at: string[] }[] = [];
  for (const p of pieces) {
    const group = groups.find((g) => g.side === sideOf(p) && g.piece === p.piece);
    if (group) group.at.push(p.at);
    else groups.push({ side: sideOf(p), piece: p.piece, at: [p.at] });
  }
  return groups.map((g) => ({ ...g, at: sorted(g.at) }));
}

/** sayPieces names pieces by kind and colour, in the order of their first one: "a black knight on b1 and white rooks on a1 and h1". */
export function sayPieces(pieces: readonly Piece[]): string {
  return listOf(
    groupsOf(pieces).map((g) =>
      g.at.length === 1
        ? `${article(`${g.side} ${g.piece}`)} on ${g.at[0]}`
        : `${g.at.length} ${g.side} ${g.piece}s on ${listOf(g.at)}`,
    ),
  );
}

/** hitsOf names the cells the scene shows as attacked, the empty ones and those that hold a piece, in order. */
function hitsOf(s: ChessScene): { by: Side | undefined; empty: string[]; held: string[] } {
  const b = boardOf(s);
  const by = shownBy(s);
  const hit = [...attackedBy(b, by)];
  const named = (held: boolean) =>
    sorted(hit.filter((i) => (b.piece[i] !== undefined) === held).map((i) => nameOf(b, i)));
  return { by, empty: named(false), held: named(true) };
}

function describeRu(s: ChessScene, tongue: Tongue): string {
  return sayRu(s, tongue, {
    pieces: groupsOf(s.pieces ?? []),
    goal: groupsOf(s.goal ?? []),
    off: sorted(s.off ?? []),
    blocked: sorted(s.blocked ?? []),
    ...(s.attacked ? { hits: hitsOf(s) } : {}),
    beside: layoutOf(s).sideBySide,
  });
}

/** orList says a list with "or" before the last: "a rook, a bishop or a queen". */
const orList = (items: readonly string[]) =>
  items.length === 1 ? items[0]! : `${items.slice(0, -1).join(", ")} or ${items[items.length - 1]}`;

const moveWords: Record<PieceName, string> = {
  king: "A king moves one cell to any cell round it, along a row, a column or a diagonal.",
  queen: "A queen moves any number of cells along a row, a column or a diagonal.",
  rook: "A rook moves any number of cells along a row or a column.",
  bishop: "A bishop moves any number of cells along a diagonal.",
  knight:
    "A knight jumps two cells along a row or a column and then one cell across, over anything in between.",
};

/** rulesOf words the moves of the kinds of piece a scene shows, and what a piece attacks. */
export function rulesOf(s: ChessScene): string[] {
  const kinds = new Set([...(s.pieces ?? []), ...(s.goal ?? [])].map((p) => p.piece));
  if (kinds.size === 0) return [];
  const out = pieceNames.filter((p) => kinds.has(p)).map((p) => moveWords[p]);
  const sliders = pieceNames.filter((p) => kinds.has(p) && slides(p)).map((p) => article(p));
  if (sliders.length > 0)
    out.push(
      `${capital(orList(sliders))} cannot move past a piece, a blocked cell or a gap in the board.`,
    );
  out.push(
    "A piece attacks every cell it could move to were that cell empty; the colours of the pieces do not change what they attack.",
  );
  return out;
}

function sayShading(s: ChessScene): string {
  const shading = s.shading ?? "chess";
  if (shading === "chess")
    return "shaded like a chessboard: cell a1, in the bottom left corner, is grey, and grey and white cells take turns along every row and column";
  if (shading === "stripes") {
    const grey = Array.from({ length: Math.ceil(s.rows / 2) }, (_, k) => String(2 * k + 1));
    return `in stripes: ${grey.length === 1 ? "row" : "rows"} ${listOf(grey)} ${grey.length === 1 ? "is" : "are"} grey and the others white`;
  }
  return "every cell white";
}

function describe(s: ChessScene): string {
  const last = columnLetters[s.cols - 1];
  const out = [
    `A board of ${s.rows} rows and ${s.cols} columns, ${sayShading(s)}. Its columns are lettered a ${s.cols === 2 ? "and" : "to"} ${last} from the left, and its rows numbered 1 ${s.rows === 2 ? "and" : "to"} ${s.rows} from the bottom; a cell is named by its column and its row, as b3.`,
  ];
  if (s.off)
    out.push(
      `${capital(cellWords(sorted(s.off)))} ${s.off.length === 1 ? "is" : "are"} cut out of the board.`,
    );
  if (s.blocked)
    out.push(
      `${capital(cellWords(sorted(s.blocked)))} ${s.blocked.length === 1 ? "is" : "are"} blocked, hatched: no piece stands on a blocked cell, and only a knight jumps over one.`,
    );
  const pieces = s.pieces ?? [];
  if (pieces.length === 0) out.push("No piece stands on the board.");
  else out.push(`On the board ${pieces.length === 1 ? "stands" : "stand"} ${sayPieces(pieces)}.`);
  out.push(...rulesOf(s));
  if (s.attacked) {
    const { by, empty, held } = hitsOf(s);
    const who = by ? `the ${by} pieces` : "the pieces";
    out.push(
      empty.length === 0
        ? `No empty cell is attacked by ${who}.`
        : `A red dot marks each empty cell ${who} attack: ${listOf(empty)}.`,
    );
    out.push(
      held.length === 0
        ? `No piece is attacked by ${who}.`
        : `A red frame marks each piece ${who} attack: the ${held.length === 1 ? "piece" : "pieces"} on ${listOf(held)}.`,
    );
  }
  if (s.marks)
    out.push(`${capital(listOf(s.marks.map((m) => `cell ${m.at} is marked ${m.label}`)))}.`);
  if (s.path) {
    const end = s.path[s.path.length - 1]!;
    const mover = pieces.find((p) => p.at === end)!;
    out.push(
      `A blue line shows the path the ${mover.piece} came along, move by move: ${s.path.join(", ")}, where it stands now; it started on ${s.path[0]}, which holds a ring.`,
    );
  }
  if (s.goal)
    out.push(
      `The goal, drawn ${layoutOf(s).sideBySide ? "on the right" : "below"}, is the same board with ${sayPieces(s.goal)}.`,
    );
  return out.join(" ");
}

// --- the drawing ------------------------------------------------------------------------------

type Layout = { cell: number; sideBySide: boolean };

function layoutOf(s: ChessScene): Layout {
  const single = Math.min(56, Math.floor(tall / s.rows), Math.floor((wide - gutter) / s.cols));
  if (!s.goal) return { cell: single, sideBySide: false };
  const side = Math.min(
    56,
    Math.floor(tall / s.rows),
    Math.floor((wide - 2 * gutter - boardsGap) / (2 * s.cols)),
  );
  return side >= 36 ? { cell: side, sideBySide: true } : { cell: single, sideBySide: false };
}

/** hatch draws the lines of a blocked cell, a diagonal hatching within its square. */
function hatch(pen: Pen, x: number, y: number, size: number): void {
  const step = size / 5;
  const parts: string[] = [];
  for (let k = 1; k < 10; k++) {
    const d = k * step;
    const a = d <= size ? { x: x + d, y } : { x: x + size, y: y + d - size };
    const b = d <= size ? { x, y: y + d } : { x: x + d - size, y: y + size };
    parts.push(`M${n(a.x)} ${n(a.y)}L${n(b.x)} ${n(b.y)}`);
  }
  pen.el("path", { d: parts.join(""), stroke: "#ffffff", "stroke-width": 2 });
}

type Place = { x: number; y: number; cell: number; s: ChessScene; b: Board };

const centre = (p: Place, i: number) => ({
  x: p.x + ((i % p.s.cols) + 0.5) * p.cell,
  y: p.y + (p.s.rows - Math.floor(i / p.s.cols) - 0.5) * p.cell,
});

/** edges draws the outline of the board: each side of a cell on it with no cell of the board beyond. */
function edges(pen: Pen, p: Place): void {
  const { s, b, cell } = p;
  const parts: string[] = [];
  const onAt = (c: number, r: number) =>
    c >= 1 && r >= 1 && c <= s.cols && r <= s.rows && b.on[indexOf(b, c, r)]!;
  for (let r = 1; r <= s.rows; r++)
    for (let c = 1; c <= s.cols; c++) {
      if (!onAt(c, r)) continue;
      const x = p.x + (c - 1) * cell;
      const y = p.y + (s.rows - r) * cell;
      if (!onAt(c, r + 1)) parts.push(`M${n(x)} ${n(y)}h${n(cell)}`);
      if (!onAt(c, r - 1)) parts.push(`M${n(x)} ${n(y + cell)}h${n(cell)}`);
      if (!onAt(c - 1, r)) parts.push(`M${n(x)} ${n(y)}v${n(cell)}`);
      if (!onAt(c + 1, r)) parts.push(`M${n(x + cell)} ${n(y)}v${n(cell)}`);
    }
  pen.el("path", {
    d: parts.join(""),
    fill: "none",
    stroke: ink,
    "stroke-width": outline,
    "stroke-linecap": "square",
  });
}

function drawCells(pen: Pen, p: Place): void {
  const { s, b, cell } = p;
  const label = { size: pen.tongue.phone ? 17 : 14, weight: 600, fill: colors.blue.dark };
  for (let r = 1; r <= s.rows; r++)
    pen.text(p.x - gutter / 2, p.y + (s.rows - r + 0.5) * cell, String(r), label);
  for (let c = 1; c <= s.cols; c++)
    pen.text(p.x + (c - 0.5) * cell, p.y + s.rows * cell + 13, columnLetters[c - 1]!, label);
  b.on.forEach((on, i) => {
    if (!on) return;
    const column = (i % s.cols) + 1;
    const row = Math.floor(i / s.cols) + 1;
    const x = p.x + (column - 1) * cell;
    const y = p.y + (s.rows - row) * cell;
    const grey = shadeOf(s.shading ?? "chess", column, row);
    pen.el("rect", {
      x,
      y,
      width: cell,
      height: cell,
      fill: b.rock[i] ? colors.gray.dark : grey ? faint : "#ffffff",
      stroke: ink,
      "stroke-width": 1.2,
      class: b.rock[i] ? "blocked" : "cell",
    });
    if (b.rock[i]) hatch(pen, x, y, cell);
  });
  edges(pen, p);
}

function drawMarks(pen: Pen, p: Place): void {
  const size = Math.min(26, Math.max(16, p.cell * 0.46));
  const b = p.b;
  for (const m of p.s.marks ?? []) {
    const [c, r] = cellAt(m.at, p.s.rows, p.s.cols)!;
    const at = centre(p, indexOf(b, c, r));
    pen.add('<g class="mark">');
    pen.text(at.x, at.y, labelOf(pen.tongue, m), { size, weight: 700, fill: colors.blue.dark });
    pen.add("</g>");
  }
}

function drawPath(pen: Pen, p: Place): void {
  const cells = cellsOf(p.s, p.s.path).map((i) => centre(p, i));
  const d = cells.map((q, k) => `${k === 0 ? "M" : "L"}${n(q.x)} ${n(q.y)}`).join("");
  const line = { d, fill: "none", "stroke-linecap": "round", "stroke-linejoin": "round" };
  pen.el("path", { ...line, stroke: ink, "stroke-width": 6 });
  pen.el("path", { ...line, stroke: colors.blue.fill, "stroke-width": 3 });
  const r = Math.max(4, p.cell * 0.09);
  cells.slice(0, -1).forEach((q, k) => {
    pen.el("circle", {
      cx: q.x,
      cy: q.y,
      r: k === 0 ? r * 1.9 : r,
      fill: k === 0 ? "#ffffff" : colors.blue.fill,
      stroke: k === 0 ? colors.blue.dark : ink,
      "stroke-width": k === 0 ? 3 : 1.5,
      class: "visit",
    });
  });
}

function drawAttacked(pen: Pen, p: Place): void {
  const b = p.b;
  const r = Math.max(4.5, p.cell * 0.11);
  for (const i of [...attackedBy(b, shownBy(p.s))].sort((x, y) => x - y)) {
    const column = i % p.s.cols;
    const x = p.x + column * p.cell;
    const y = p.y + (p.s.rows - Math.floor(i / p.s.cols) - 1) * p.cell;
    if (b.piece[i] === undefined) {
      const at = centre(p, i);
      pen.el("circle", {
        cx: at.x,
        cy: at.y,
        r,
        fill: colors.red.fill,
        stroke: ink,
        "stroke-width": 1.5,
        class: "attacked",
      });
    } else
      pen.el("rect", {
        x: x + 3,
        y: y + 3,
        width: p.cell - 6,
        height: p.cell - 6,
        rx: 3,
        fill: "none",
        stroke: colors.red.fill,
        "stroke-width": 3.5,
        class: "attacked",
      });
  }
}

function drawPieces(pen: Pen, p: Place, pieces: readonly Piece[]): void {
  for (const piece of pieces) {
    const [c, r] = cellAt(piece.at, p.s.rows, p.s.cols)!;
    const at = centre(p, indexOf(p.b, c, r));
    drawPiece(pen, piece.piece, sideOf(piece), at.x, at.y + p.cell * 0.02, p.cell * 0.86);
  }
}

function drawBoard(pen: Pen, p: Place, pieces: readonly Piece[], start: boolean): void {
  drawCells(pen, p);
  if (start) {
    drawMarks(pen, p);
    if (p.s.path) drawPath(pen, p);
    if (p.s.attacked) drawAttacked(pen, p);
  }
  drawPieces(pen, p, pieces);
}

function drawScene(s: ChessScene, pen: Pen): { width: number; height: number } {
  const l = layoutOf(s);
  const boardWide = gutter + s.cols * l.cell;
  const boardHigh = s.rows * l.cell + under;
  const titled = s.goal !== undefined;
  const count = s.goal ? 2 : 1;
  const width = Math.max(l.sideBySide ? 2 * boardWide + boardsGap : boardWide, 180);
  const x0 = margin + (width - (l.sideBySide ? 2 * boardWide + boardsGap : boardWide)) / 2;
  const titles = pen.tongue.lang === "ru" ? titlesRu : { Start: "Start", Goal: "Goal" };
  const boards: [string, readonly Piece[]][] = [[titles.Start, s.pieces ?? []]];
  if (s.goal) boards.push([titles.Goal, s.goal]);
  boards.forEach(([title, pieces], k) => {
    const left = x0 + (l.sideBySide ? k * (boardWide + boardsGap) : 0);
    const top = margin + (l.sideBySide ? 0 : k * (boardHigh + (titled ? titleHigh : 0) + 10));
    if (titled) pen.text(left, top + 9, title, { size: 15, weight: 600, anchor: "start" });
    const place: Place = {
      x: left + gutter,
      y: top + (titled ? titleHigh : 0),
      cell: l.cell,
      s,
      b: boardOf(s, pieces),
    };
    drawBoard(pen, place, pieces, k === 0);
  });
  const stacked = l.sideBySide ? 1 : count;
  const height = stacked * (boardHigh + (titled ? titleHigh : 0)) + (stacked - 1) * 10;
  return { width: width + 2 * margin, height: height + 2 * margin };
}

// --- the kind ---------------------------------------------------------------------------------

export const chess: Kind = {
  kind: "chess",
  languages: ["en", "ru"],
  members: [
    "kind",
    "rows",
    "cols",
    "shading",
    "off",
    "blocked",
    "pieces",
    "attacked",
    "marks",
    "path",
    "goal",
  ],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    check(scene, problems);
  },
  draw(scene: Obj, pen: Pen) {
    return drawScene(scene as unknown as ChessScene, pen);
  },
  describe(scene: Obj, tongue: Tongue = english) {
    const s = scene as unknown as ChessScene;
    return tongue.lang === "ru" ? describeRu(s, tongue) : describe(s);
  },
};
