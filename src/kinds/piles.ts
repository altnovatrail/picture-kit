import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, narrowWide, type Tongue } from "../lang.ts";
import { type Pen, textWidth } from "../pen.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems, text } from "../read.ts";
import { adjective, agree, counted, formOf, listRu, type Noun, noun } from "../ru.ts";
import { colors, ink, outline, soft } from "../style.ts";
import { n, type P, poly } from "../svg.ts";
import { checkThing, drawThing, nounOf, type Thing, wordOf } from "../things.ts";
import { article, listOf } from "../words.ts";
import { ownShort } from "./spoken.ts";

/**
 * Piles: a game of two players in its first position, the rule on a card
 * above it. The game is one of four.
 *
 * - `piles`: piles of counters; a move takes from one pile any number of
 *   them, or one of the amounts `take` lists; whoever takes the last counter
 *   wins, or, with `last` "loses", loses.
 * - `strip`: a strip of cells with a counter on one; a move takes it one of
 *   the steps `take` lists to the right; whoever brings it to the star on
 *   the last cell wins.
 * - `bar`: a whole bar of chocolate; a move breaks one piece along a groove
 *   into two; whoever cannot move loses.
 * - `board`: a board with a rook, a king or a queen; a move takes it left
 *   or down — a rook any number of cells, a king one cell, also diagonally
 *   left and down, a queen any number of cells, also diagonally —; whoever
 *   brings it to the star in the bottom left corner, a1, wins.
 *
 * players names the two, the first of them moving first. The words hold
 * every count, cell and size the picture shows, as a question reads them
 * off the picture, and the rule; never who wins or how. On a narrow sheet
 * piles that one row would shrink stand in more rows, and the counter of a
 * strip whose cells are small stands on top of its cell, larger.
 */
export const games = ["piles", "strip", "bar", "board"] as const;
export type Game = (typeof games)[number];
export const pieces = ["rook", "king", "queen"] as const;
export type Piece = (typeof pieces)[number];

export type Pile = { count: number; label?: string };
export type PilesScene = {
  kind: "piles";
  game: Game;
  thing?: Thing;
  piles?: Pile[];
  take?: number[];
  last?: "wins" | "loses";
  strip?: { cells: number; at: number };
  bar?: { rows: number; columns: number };
  board?: { rows: number; columns: number; piece: Piece; at: [number, number] };
  players?: [string, string];
};

/**
 * Position is what a move changes: the counts of the piles; the cells left
 * to the star; the breaks left in a bar; the rows and the columns a board's
 * piece stands from the star's corner.
 */
export type Position = readonly number[];

/** Move is one move: the position it leads to, and the pile it takes from and how many. */
export type Move = { to: Position; pile: number; take: number };

/** The most positions a game may have, so that working each out once stays quick. */
export const mostPositions = 4096;
const mostPiles = 4;
const mostInPile = 36;
const mostCells = 20;
const mostSide = 8;
const mostTakes = 4;
const nameMost = 6;
const wide = 616;
const cardSize = 15;
const cardLine = 21;
const pitch = 30;
const thingSize = 27;
const rise = 27;
const square = 36;
const cell = 40;
const letters = "abcdefgh";
/** Under this width a cell of a strip on a narrow sheet is too small to hold the counter. */
const smallCell = 30;
const standing = 30;
const rowGap = 16;

const thingOf = (s: PilesScene): Thing =>
  s.thing ?? (s.game === "piles" ? "nature.rock" : { ball: "red" });

// --- the game ---------------------------------------------------------------------------

/** startOf is the position the scene shows. */
export function startOf(s: PilesScene): Position {
  switch (s.game) {
    case "piles":
      return s.piles!.map((p) => p.count);
    case "strip":
      return [s.strip!.cells - s.strip!.at];
    case "bar":
      return [s.bar!.rows * s.bar!.columns - 1];
    default:
      return [s.board!.at[1] - 1, s.board!.at[0] - 1];
  }
}

/** positionsOf is how many positions the game can pass through from the scene's: the search's bound. */
export function positionsOf(s: PilesScene): number {
  return startOf(s).reduce((all, c) => all * (c + 1), 1);
}

/** movesOf lists every move from a position, pile by pile and the smaller amounts first; a board's piece down, left, then diagonally, the shorter first. */
export function movesOf(s: PilesScene, p: Position): Move[] {
  const out: Move[] = [];
  if (s.game !== "board") {
    p.forEach((count, pile) => {
      const takes =
        s.game === "bar" ? [1] : (s.take ?? Array.from({ length: count }, (_, i) => i + 1));
      for (const k of takes)
        if (k <= count) out.push({ to: p.map((c, j) => (j === pile ? c - k : c)), pile, take: k });
    });
    return out;
  }
  const [rows, columns] = p as [number, number];
  const piece = s.board!.piece;
  const far = piece === "king" ? 1 : Math.max(rows, columns);
  for (let k = 1; k <= far; k++) {
    if (k <= rows) out.push({ to: [rows - k, columns], pile: 0, take: k });
    if (k <= columns) out.push({ to: [rows, columns - k], pile: 0, take: k });
    if (piece !== "rook" && k <= rows && k <= columns)
      out.push({ to: [rows - k, columns - k], pile: 0, take: k });
  }
  return out;
}

/**
 * wins tells whether the player to move wins with best play: some move
 * leaves a position the other loses. With no move left, the player to move
 * has lost — the other took the last counter, made the last break or
 * reached the star —, but in a game of piles whose last counter loses, has
 * won. memo keeps what is worked out, so that each position is worked out
 * once: at most mostPositions, which the check holds.
 */
export function wins(s: PilesScene, p: Position, memo = new Map<string, boolean>()): boolean {
  const key = p.join(",");
  const known = memo.get(key);
  if (known !== undefined) return known;
  const moves = movesOf(s, p);
  const won =
    moves.length === 0
      ? s.game === "piles" && s.last === "loses"
      : moves.some((m) => !wins(s, m.to, memo));
  memo.set(key, won);
  return won;
}

/** lengthsOf lists, smallest first, every number of moves a game from p can last, however it is played. */
export function lengthsOf(
  s: PilesScene,
  p: Position,
  memo = new Map<string, number[]>(),
): number[] {
  const key = p.join(",");
  const known = memo.get(key);
  if (known) return known;
  const moves = movesOf(s, p);
  const all = new Set<number>(moves.length === 0 ? [0] : []);
  for (const m of moves) for (const k of lengthsOf(s, m.to, memo)) all.add(k + 1);
  const out = [...all].sort((a, b) => a - b);
  memo.set(key, out);
  return out;
}

/** cellName names a board's cell by its column's letter from the left and its row's number from the bottom, as "c2". */
export function cellName(column: number, row: number): string {
  return `${letters[column - 1]}${row}`;
}

/** pileName names a pile: its label, or its letter, A first. */
export function pileName(s: PilesScene, i: number): string {
  return s.piles![i]!.label ?? "ABCD"[i]!;
}

// --- words ------------------------------------------------------------------------------

/** amounts says a list of amounts: "1 or 2", "1, 3 or 4". */
function amounts(take: readonly number[], or = "or"): string {
  const ks = take.map((v) => String(v));
  return ks.length === 1 ? ks[0]! : `${ks.slice(0, -1).join(", ")} ${or} ${ks[ks.length - 1]}`;
}

/** theCounter names what a move takes along: "the frog", "the red ball", "the rook". */
function theCounter(s: PilesScene): string {
  return s.game === "board" ? `the ${s.board!.piece}` : `the ${wordOf(thingOf(s))}`;
}

/** ruleOf is the rule as the card says it, a sentence each. */
export function ruleOf(s: PilesScene, tongue: Tongue = english): string[] {
  if (tongue.lang === "ru") return ruleRu(s, tongue);
  const turns = s.players
    ? `${s.players[0]} and ${s.players[1]} take turns; ${s.players[0]} moves first.`
    : "Two players take turns.";
  switch (s.game) {
    case "piles": {
      const one = wordOf(thingOf(s));
      const many = wordOf(thingOf(s), 2);
      const take = s.take
        ? `${amounts(s.take)} ${s.take.length === 1 ? one : many}`
        : `any number of ${many}`;
      const from = s.piles!.length === 1 ? "the pile" : "one pile";
      return [
        `A move takes ${take} from ${from}.`,
        `Whoever takes the last ${one} ${s.last === "loses" ? "loses" : "wins"}.`,
        turns,
      ];
    }
    case "strip": {
      const cells = s.take!.length === 1 ? "cell" : "cells";
      return [
        `A move takes ${theCounter(s)} ${amounts(s.take!)} ${cells} to the right.`,
        "Whoever brings it to the star wins.",
        turns,
      ];
    }
    case "bar":
      return [
        "A move breaks one piece along a groove into two.",
        "Whoever cannot move loses.",
        turns,
      ];
    default: {
      const how = {
        rook: "any number of cells left or down",
        king: "one cell left, down, or diagonally left and down",
        queen: "any number of cells left, down, or diagonally left and down",
      }[s.board!.piece];
      return [
        `A move takes ${theCounter(s)} ${how}.`,
        "Whoever brings it to the star wins.",
        turns,
      ];
    }
  }
}

const sentence = (words: string): string => `${words[0]!.toUpperCase()}${words.slice(1)}`;

function positionWords(s: PilesScene, tongue: Tongue): string {
  if (tongue.lang === "ru") return positionRu(s, tongue);
  const thing = thingOf(s);
  switch (s.game) {
    case "piles": {
      const ps = s.piles!;
      if (ps.length === 1) {
        const label = ps[0]!.label ? `, labelled ${ps[0]!.label}` : "";
        return `A pile of ${ps[0]!.count} ${wordOf(thing, ps[0]!.count)}${label}.`;
      }
      const each = ps.map((p, i) => `pile ${pileName(s, i)} has ${p.count}`);
      const rows = pileRows(s, tongue).length;
      const where = rows > 1 ? `in ${rows} rows, read row by row, left to right` : "left to right";
      return `${ps.length} piles of ${wordOf(thing, 2)}, ${where}: ${listOf(each)}.`;
    }
    case "strip": {
      const { cells, at } = s.strip!;
      return `A strip of ${cells} cells, numbered 1 to ${cells} from the left. ${sentence(article(wordOf(thing)))} is on cell ${at}, and a star marks cell ${cells}, the last.`;
    }
    case "bar": {
      const { rows, columns } = s.bar!;
      const shape =
        rows === 1 ? `one row of ${columns} squares` : `${rows} rows of ${columns} squares each`;
      return `A whole bar of chocolate of ${shape}, with grooves between the squares.`;
    }
    default: {
      const b = s.board!;
      return `A board of ${b.rows} rows and ${b.columns} columns: the columns a to ${letters[b.columns - 1]} from the left, the rows 1 to ${b.rows} from the bottom. A ${b.piece} stands on ${cellName(b.at[0], b.at[1])}, and a star marks a1, the bottom left corner.`;
    }
  }
}

// The Russian words. A thing stands in the nominative or after a number, so that its noun needs no
// other form: "Один ход: 1 или 2 ракушки из кучки", "Кому достанется последняя ракушка".

const last = adjective("последний");
const heap = noun("f", "кучка", "кучки", "кучек", "кучки");
const chunk = noun("f", "долька", "дольки", "долек", "дольки");
const row = noun("m", "ряд", "ряда", "рядов", "ряды");
const column = noun("m", "столбец", "столбца", "столбцов", "столбцы");
const pieceRu: Record<Piece, string> = { rook: "ладья", king: "король", queen: "ферзь" };

function ruleRu(s: PilesScene, tongue: Tongue): string[] {
  const names = s.players?.map((p) => tongue.own(p));
  const turns = names
    ? `${names[0]} и ${names[1]} ходят по очереди; начинает ${names[0]}.`
    : "Два игрока ходят по очереди.";
  switch (s.game) {
    case "piles": {
      const thing = nounOf(thingOf(s), tongue);
      const take = s.take
        ? `${amounts(s.take, "или")} ${formOf(thing, s.take.at(-1)!)}`
        : `любое число ${thing.many}`;
      const from = s.piles!.length === 1 ? "из кучки" : "из одной кучки";
      const end = s.last === "loses" ? "проигрывает" : "выигрывает";
      return [
        `Один ход: ${take} ${from}.`,
        `Кому достанется ${agree(last, thing)} ${thing.one}, тот ${end}.`,
        turns,
      ];
    }
    case "strip": {
      const cells = s.take!.length === 1 ? "клетку" : "клетки";
      return [
        `Один ход: ${nounOf(thingOf(s), tongue).one} сдвигается вправо на ${amounts(s.take!, "или")} ${cells}.`,
        "Выигрывает тот, кто попадёт на звезду.",
        turns,
      ];
    }
    case "bar":
      return [
        "Один ход: разломить один кусок по бороздке на два.",
        "Кто не может сделать ход, тот проигрывает.",
        turns,
      ];
    default: {
      const how = {
        rook: "на любое число клеток влево или вниз",
        king: "на одну клетку влево, вниз или наискосок влево-вниз",
        queen: "на любое число клеток влево, вниз или наискосок влево-вниз",
      }[s.board!.piece];
      return [
        `Один ход: ${pieceRu[s.board!.piece]} идёт ${how}.`,
        "Выигрывает тот, кто попадёт на звезду.",
        turns,
      ];
    }
  }
}

function positionRu(s: PilesScene, tongue: Tongue): string {
  const thing: Noun = nounOf(thingOf(s), tongue);
  switch (s.game) {
    case "piles": {
      const ps = s.piles!;
      if (ps.length === 1) {
        const label = ps[0]!.label ? ` с подписью «${tongue.own(ps[0]!.label)}»` : "";
        return `Кучка${label}, в ней ${counted(ps[0]!.count, thing)}.`;
      }
      const rows = pileRows(s, tongue).length;
      const where = rows > 1 ? `${counted(rows, row)}, в каждом слева направо` : "слева направо";
      const each = ps.map((p, i) => `в кучке ${tongue.own(pileName(s, i))} — ${p.count}`);
      return `${counted(ps.length, heap)}, в них ${thing.pl}; ${where}: ${listRu(each)}.`;
    }
    case "strip": {
      const { cells, at } = s.strip!;
      return `Полоска из ${cells} клеток, пронумерованных слева направо от 1 до ${cells}. На клетке ${at} — ${thing.one}, а на последней клетке, ${cells}, — звезда.`;
    }
    case "bar": {
      const { rows, columns } = s.bar!;
      const each = columns === 1 ? "по одной дольке" : `по ${counted(columns, chunk)}`;
      const shape = rows === 1 ? `один ряд из ${columns} долек` : `${counted(rows, row)} ${each}`;
      return `Целая плитка шоколада: ${shape}, между дольками бороздки.`;
    }
    default: {
      const b = s.board!;
      return `Доска, ${counted(b.rows, row)} и ${counted(b.columns, column)}: столбцы слева направо от a до ${letters[b.columns - 1]}, ряды снизу вверх от 1 до ${b.rows}. На ${cellName(b.at[0], b.at[1])} стоит ${pieceRu[b.piece]}, а на a1, в левом нижнем углу, — звезда.`;
    }
  }
}

// --- drawing ----------------------------------------------------------------------------

/** roomOf is how wide the picture's contents may be on the sheet it is drawn for. */
const roomOf = (tongue: Tongue): number => (tongue.narrow ? narrowWide : wide);

/** heapOf is how many counters lie in each row of a pile, the bottom row first: a heap as narrow as its count lets it be. */
export function heapOf(count: number): number[] {
  let base = 1;
  while ((base * (base + 1)) / 2 < count) base++;
  const rows: number[] = [];
  let left = count;
  for (let w = base; left > 0; w--) {
    rows.push(Math.min(w, left));
    left -= Math.min(w, left);
  }
  return rows;
}

function slotOf(count: number): number {
  return Math.max(heapOf(count)[0]! * pitch + 24, 96);
}

/** unbroken are the words of a sentence, a list of amounts one of them, so that no line breaks it. */
function unbroken(words: string): string[] {
  const all = words.split(" ").filter((w) => w !== "");
  const out: string[] = [];
  for (let i = 0; i < all.length; ) {
    let last = i;
    while (/^\d+,$/.test(all[last]!)) last += 1;
    const list =
      /^\d+$/.test(all[last] ?? "") &&
      /^(?:or|или)$/.test(all[last + 1] ?? "") &&
      /^\d/.test(all[last + 2] ?? "");
    const next = list ? last + 3 : i + 1;
    out.push(all.slice(i, next).join(" "));
    i = next;
  }
  return out;
}

function wrap(words: string, width: number): string[] {
  const out: string[] = [];
  let line = "";
  for (const w of unbroken(words)) {
    const next = line ? `${line} ${w}` : w;
    if (line && textWidth(next, cardSize) > width) {
      out.push(line);
      line = w;
    } else line = next;
  }
  out.push(line);
  return out;
}

/** lines wraps a sentence to a card in a room, its lines as even as their number lets them be. */
function lines(words: string, room: number): string[] {
  const most = room - 28;
  const count = wrap(words, most).length;
  if (count === 1) return [words];
  let lo = 0;
  let hi = most;
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (wrap(words, mid).length <= count) hi = mid;
    else lo = mid;
  }
  return wrap(words, hi);
}

type Plan = { width: number; card: string[]; body: { width: number; height: number } };

function stripCell(s: PilesScene, tongue: Tongue): number {
  return Math.min(44, Math.floor(roomOf(tongue) / s.strip!.cells));
}

/** stands tells whether a strip's counter stands on top of its cell, which is too small to hold it. */
const stands = (s: PilesScene, tongue: Tongue): boolean =>
  tongue.narrow && stripCell(s, tongue) < smallCell;

const labelled = (s: PilesScene): boolean =>
  s.piles!.length > 1 || s.piles![0]!.label !== undefined;

/** A row of piles: the places of its piles in the scene, how wide it is, and how many counters its tallest pile is high. */
type PileRow = { piles: number[]; width: number; tall: number };

/** pileRows stands the piles in one row, or on a narrow sheet in as many as they need. */
function pileRows(s: PilesScene, tongue: Tongue): PileRow[] {
  const out: PileRow[] = [];
  s.piles!.forEach((p, i) => {
    const width = slotOf(p.count);
    const tall = heapOf(p.count).length;
    const at = out.at(-1);
    if (!at || (tongue.narrow && at.width + width > narrowWide))
      out.push({ piles: [i], width, tall });
    else {
      at.piles.push(i);
      at.width += width;
      at.tall = Math.max(at.tall, tall);
    }
  });
  return out;
}

const rowHeight = (s: PilesScene, r: PileRow): number =>
  r.tall * rise + 12 + (labelled(s) ? 26 : 0);

function bodyOf(s: PilesScene, tongue: Tongue): { width: number; height: number } {
  switch (s.game) {
    case "piles": {
      const rows = pileRows(s, tongue);
      return {
        width: Math.max(...rows.map((r) => r.width)),
        height: rows.reduce((all, r) => all + rowHeight(s, r) + rowGap, -rowGap),
      };
    }
    case "strip": {
      const w = stripCell(s, tongue);
      return { width: s.strip!.cells * w, height: w + 22 + (stands(s, tongue) ? standing : 0) };
    }
    case "bar":
      return { width: s.bar!.columns * square, height: s.bar!.rows * square };
    default:
      return { width: s.board!.columns * cell + 22, height: s.board!.rows * cell + 22 };
  }
}

function planOf(s: PilesScene, tongue: Tongue): Plan {
  const body = bodyOf(s, tongue);
  const card = ruleOf(s, tongue).flatMap((v) => lines(v, roomOf(tongue)));
  const width = Math.max(body.width, 300, ...card.map((l) => textWidth(l, cardSize) + 28));
  return { width, card, body };
}

function drawPiles(pen: Pen, s: PilesScene, x0: number, y0: number, plan: Plan): void {
  let y = y0;
  for (const r of pileRows(s, pen.tongue)) {
    let x = x0 + (plan.width - r.width) / 2;
    for (const i of r.piles) {
      drawPile(pen, s, i, x, y + r.tall * rise + 2);
      x += slotOf(s.piles![i]!.count);
    }
    y += rowHeight(s, r) + rowGap;
  }
}

/** drawPile draws a pile from x on, on the ground at a height, its name under it. */
function drawPile(pen: Pen, s: PilesScene, i: number, x: number, ground: number): void {
  const p = s.piles![i]!;
  const slot = slotOf(p.count);
  const cx = x + slot / 2;
  pen.el("rect", {
    x: x + 6,
    y: ground,
    width: slot - 12,
    height: 8,
    rx: 4,
    fill: colors.gray.fill,
    stroke: ink,
    "stroke-width": 2,
  });
  pen.add('<g class="pile">');
  heapOf(p.count).forEach((inRow, level) => {
    for (let k = 0; k < inRow; k++)
      drawThing(
        pen,
        thingOf(s),
        cx + (k - (inRow - 1) / 2) * pitch,
        ground - rise / 2 - level * rise,
        thingSize,
      );
  });
  pen.add("</g>");
  if (!labelled(s)) return;
  const name = p.label
    ? ownShort(pen.tongue, p.label, nameMost, `piles[${i}].label`)
    : `${pen.tongue.lang === "ru" ? "кучка" : "pile"} ${pileName(s, i)}`;
  pen.text(cx, ground + 25, name, { size: 16 });
}

function drawStrip(pen: Pen, s: PilesScene, x0: number, y0: number, plan: Plan): void {
  const w = stripCell(s, pen.tongue);
  const { cells, at } = s.strip!;
  const left = x0 + (plan.width - plan.body.width) / 2;
  const over = stands(s, pen.tongue);
  const top = y0 + (over ? standing : 0);
  // The numbers of small cells are written a little smaller, so that two of them stay apart.
  const number = over ? Math.min(14, (w - 5) / textWidth("20", 1)) : 14;
  for (let c = 1; c <= cells; c++) {
    const x = left + (c - 1) * w;
    pen.el("rect", {
      x,
      y: top,
      width: w,
      height: w,
      fill: c === cells ? colors.yellow.fill : "#ffffff",
      stroke: ink,
      "stroke-width": 2,
      class: "cell",
    });
    pen.text(x + w / 2, top + w + 12, String(c), {
      size: number,
      weight: 600,
      fill: colors.blue.dark,
    });
  }
  const mid = (c: number) => left + (c - 0.5) * w;
  drawThing(pen, "nature.star", mid(cells), top + w / 2, w * (over ? 0.84 : 0.7));
  pen.add('<g class="counter">');
  if (over) drawThing(pen, thingOf(s), mid(at), top - standing / 2, standing);
  else drawThing(pen, thingOf(s), mid(at), top + w / 2, w * 0.74);
  pen.add("</g>");
}

function drawBar(pen: Pen, s: PilesScene, x0: number, y0: number, plan: Plan): void {
  const { rows, columns } = s.bar!;
  const left = x0 + (plan.width - plan.body.width) / 2;
  pen.el("rect", {
    x: left,
    y: y0,
    width: columns * square,
    height: rows * square,
    rx: 5,
    fill: colors.brown.fill,
    stroke: ink,
    "stroke-width": outline,
    "stroke-linejoin": "round",
    class: "bar",
  });
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < columns; c++)
      pen.el("rect", {
        x: left + c * square + 6,
        y: y0 + r * square + 6,
        width: square - 12,
        height: square - 12,
        rx: 3,
        fill: "#b07f58",
        stroke: colors.brown.dark,
        "stroke-width": 1.5,
        class: "square",
      });
  for (let c = 1; c < columns; c++)
    pen.el("path", {
      d: `M${n(left + c * square)} ${n(y0)}V${n(y0 + rows * square)}`,
      stroke: colors.brown.dark,
      "stroke-width": 2.5,
      class: "groove",
    });
  for (let r = 1; r < rows; r++)
    pen.el("path", {
      d: `M${n(left)} ${n(y0 + r * square)}H${n(left + columns * square)}`,
      stroke: colors.brown.dark,
      "stroke-width": 2.5,
      class: "groove",
    });
}

/** The outlines of the chess pieces, in a box from -0.5 to 0.5 each way, y down. */
const outlines: Record<Piece, [number, number][]> = {
  rook: [
    [-0.34, 0.44],
    [0.34, 0.44],
    [0.34, 0.31],
    [0.24, 0.31],
    [0.2, -0.16],
    [0.32, -0.16],
    [0.32, -0.42],
    [0.18, -0.42],
    [0.18, -0.3],
    [0.06, -0.3],
    [0.06, -0.42],
    [-0.06, -0.42],
    [-0.06, -0.3],
    [-0.18, -0.3],
    [-0.18, -0.42],
    [-0.32, -0.42],
    [-0.32, -0.16],
    [-0.2, -0.16],
    [-0.24, 0.31],
    [-0.34, 0.31],
  ],
  king: [
    [-0.34, 0.44],
    [0.34, 0.44],
    [0.34, 0.31],
    [0.22, 0.31],
    [0.32, -0.1],
    [0.12, -0.2],
    [0.06, -0.2],
    [0.06, -0.29],
    [0.15, -0.29],
    [0.15, -0.37],
    [0.06, -0.37],
    [0.06, -0.46],
    [-0.06, -0.46],
    [-0.06, -0.37],
    [-0.15, -0.37],
    [-0.15, -0.29],
    [-0.06, -0.29],
    [-0.06, -0.2],
    [-0.12, -0.2],
    [-0.32, -0.1],
    [-0.22, 0.31],
    [-0.34, 0.31],
  ],
  queen: [
    [-0.34, 0.44],
    [0.34, 0.44],
    [0.34, 0.31],
    [0.22, 0.31],
    [0.38, -0.28],
    [0.19, -0.06],
    [0.12, -0.36],
    [0, -0.1],
    [-0.12, -0.36],
    [-0.19, -0.06],
    [-0.38, -0.28],
    [-0.22, 0.31],
    [-0.34, 0.31],
  ],
};

/** The tips of a queen's crown, each with a ball. */
const tips: [number, number][] = [
  [0.38, -0.28],
  [0.12, -0.36],
  [-0.12, -0.36],
  [-0.38, -0.28],
];

function drawPiece(pen: Pen, piece: Piece, cx: number, cy: number, size: number): void {
  const at = ([x, y]: [number, number]): P => ({ x: cx + x * size, y: cy + y * size });
  const style = { fill: colors.black.fill, stroke: ink, "stroke-width": 2 };
  pen.add('<g class="piece">');
  pen.el("path", {
    d: poly(outlines[piece].map((v) => at(v))),
    ...style,
    "stroke-linejoin": "round",
  });
  if (piece === "queen")
    for (const tip of tips) {
      const p = at(tip);
      pen.el("circle", { cx: p.x, cy: p.y, r: size * 0.06, ...style });
    }
  pen.add("</g>");
}

function drawBoard(pen: Pen, s: PilesScene, x0: number, y0: number, plan: Plan): void {
  const b = s.board!;
  const left = x0 + (plan.width - plan.body.width) / 2 + 22;
  const top = (row: number) => y0 + (b.rows - row) * cell;
  const label = { size: 14, weight: 600, fill: colors.blue.dark };
  for (let r = 1; r <= b.rows; r++) {
    pen.text(left - 11, top(r) + cell / 2, String(r), label);
    for (let c = 1; c <= b.columns; c++)
      pen.el("rect", {
        x: left + (c - 1) * cell,
        y: top(r),
        width: cell,
        height: cell,
        fill: r === 1 && c === 1 ? colors.yellow.fill : (r + c) % 2 === 0 ? soft : "#ffffff",
        stroke: ink,
        "stroke-width": 1.5,
        class: "cell",
      });
  }
  for (let c = 1; c <= b.columns; c++)
    pen.text(left + (c - 0.5) * cell, y0 + b.rows * cell + 12, letters[c - 1]!, label);
  pen.el("rect", {
    x: left,
    y: y0,
    width: b.columns * cell,
    height: b.rows * cell,
    fill: "none",
    stroke: ink,
    "stroke-width": outline,
  });
  drawThing(pen, "nature.star", left + cell / 2, top(1) + cell / 2, cell * 0.7);
  drawPiece(pen, b.piece, left + (b.at[0] - 0.5) * cell, top(b.at[1]) + cell / 2, cell * 0.82);
}

function drawScene(s: PilesScene, pen: Pen): { width: number; height: number } {
  const plan = planOf(s, pen.tongue);
  const h = plan.card.length * cardLine + 12;
  pen.el("rect", {
    x: margin,
    y: margin,
    width: plan.width,
    height: h,
    rx: 8,
    fill: soft,
    stroke: ink,
    "stroke-width": 2,
    class: "rule",
  });
  plan.card.forEach((l, j) => {
    pen.text(margin + plan.width / 2, margin + 6 + cardLine / 2 + j * cardLine, l, {
      size: cardSize,
      weight: 600,
    });
  });
  const y0 = margin + h + 18;
  const draw = { piles: drawPiles, strip: drawStrip, bar: drawBar, board: drawBoard }[s.game];
  draw(pen, s, margin, y0, plan);
  return { width: plan.width + 2 * margin, height: y0 + plan.body.height + margin };
}

// --- checking ---------------------------------------------------------------------------

const parts: Record<Game, readonly string[]> = {
  piles: ["piles", "take", "last"],
  strip: ["strip", "take"],
  bar: ["bar"],
  board: ["board"],
};

function checkTake(take: unknown, problems: Problems, most: number): void {
  const before = problems.length;
  const ks = list(take, "take", problems, 1, mostTakes);
  ks.forEach((k, i) => {
    int(k, `take[${i}]`, problems, 1, most);
  });
  if (problems.length > before) return;
  const t = ks as number[];
  if (t[0] !== 1) problems.push("take: must start at 1, so that a move is left until the end");
  else if (t.some((k, i) => i > 0 && k <= t[i - 1]!))
    problems.push("take: list the amounts from the smallest up, each once");
}

function checkPiles(scene: Obj, problems: Problems): void {
  if (scene.piles === undefined) {
    problems.push('piles: give the piles, as [{"count": 5}, {"count": 3}]');
    return;
  }
  const ps = list(scene.piles, "piles", problems, 1, mostPiles);
  const named = ps.filter((p) => isObj(p) && p.label !== undefined).length;
  ps.forEach((p, i) => {
    const path = `piles[${i}]`;
    if (!isObj(p)) {
      problems.push(`${path}: must be a pile, as {"count": 5}`);
      return;
    }
    only(p, ["count", "label"], path, problems, "a pile");
    int(p.count, `${path}.count`, problems, 1, mostInPile);
    if (p.label === undefined) {
      if (named > 0) problems.push(`${path}.label: label every pile or none`);
      return;
    }
    text(p.label, `${path}.label`, problems, nameMost);
    if (ps.findIndex((q) => isObj(q) && q.label === p.label) < i)
      problems.push(`${path}.label: ${String(p.label)} labels an earlier pile`);
  });
  if (scene.take !== undefined) checkTake(scene.take, problems, mostInPile);
  if (scene.last !== undefined) oneOf(scene.last, ["wins", "loses"], "last", problems);
}

function checkStrip(scene: Obj, problems: Problems): void {
  const st = scene.strip;
  if (!isObj(st)) problems.push('strip: must be a strip, as {"cells": 12, "at": 1}');
  else {
    only(st, ["cells", "at"], "strip", problems, "a strip");
    const cells = int(st.cells, "strip.cells", problems, 3, mostCells);
    int(st.at, "strip.at", problems, 1, cells - 1);
  }
  if (scene.take === undefined) problems.push("take: give the steps a move may take, as [1, 2]");
  else checkTake(scene.take, problems, 6);
}

function checkBar(scene: Obj, problems: Problems): void {
  const b = scene.bar;
  if (!isObj(b)) {
    problems.push('bar: must be a bar, as {"rows": 3, "columns": 4}');
    return;
  }
  only(b, ["rows", "columns"], "bar", problems, "a bar");
  const rows = int(b.rows, "bar.rows", problems, 1, mostSide);
  const columns = int(b.columns, "bar.columns", problems, 1, mostSide);
  if (rows === 1 && columns === 1)
    problems.push("bar: a bar of one square has no groove to break along");
}

function checkBoard(scene: Obj, problems: Problems): void {
  const b = scene.board;
  if (!isObj(b)) {
    problems.push(
      'board: must be a board, as {"rows": 5, "columns": 5, "piece": "rook", "at": [4, 5]}',
    );
    return;
  }
  only(b, ["rows", "columns", "piece", "at"], "board", problems, "a board");
  const rows = int(b.rows, "board.rows", problems, 2, mostSide);
  const columns = int(b.columns, "board.columns", problems, 2, mostSide);
  oneOf(b.piece, pieces, "board.piece", problems);
  if (!Array.isArray(b.at) || b.at.length !== 2) {
    problems.push("board.at: must be the piece's column and row, as [4, 5]");
    return;
  }
  int(b.at[0], "board.at[0]", problems, 1, columns);
  int(b.at[1], "board.at[1]", problems, 1, rows);
  if (b.at[0] === 1 && b.at[1] === 1)
    problems.push("board.at: the piece stands on the star already");
}

function checkCounter(thing: unknown, game: Game, problems: Problems): void {
  if (game === "bar" || game === "board") {
    problems.push(
      `thing: a game of ${game} draws its own ${game === "bar" ? "chocolate" : "piece"}`,
    );
    return;
  }
  const before = problems.length;
  checkThing(thing, "thing", problems);
  if (problems.length > before) return;
  if (thing === "nature.star" || (isObj(thing) && (thing.ask === true || thing.empty === true)))
    problems.push(
      "thing: must be a counter: an object other than the star, a ball, a shape or a card",
    );
}

export const piles: Kind = {
  kind: "piles",
  languages: ["en", "ru"],
  members: ["kind", "game", "thing", "piles", "take", "last", "strip", "bar", "board", "players"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    const before = problems.length;
    const game = oneOf(scene.game, games, "game", problems);
    if (problems.length > before) return;
    for (const m of ["piles", "take", "last", "strip", "bar", "board"])
      if (scene[m] !== undefined && !parts[game].includes(m))
        problems.push(`${m}: a game of ${game} has none`);
    if (scene.thing !== undefined) checkCounter(scene.thing, game, problems);
    if (scene.players !== undefined) {
      const names = list(scene.players, "players", problems, 2, 2);
      names.forEach((p, i) => {
        text(p, `players[${i}]`, problems, nameMost);
      });
      if (names.length === 2 && names[0] === names[1])
        problems.push("players[1]: is the same name as players[0]");
    }
    if (problems.length > before) return;
    ({ piles: checkPiles, strip: checkStrip, bar: checkBar, board: checkBoard })[game](
      scene,
      problems,
    );
    if (problems.length > before) return;
    const s = scene as unknown as PilesScene;
    const positions = positionsOf(s);
    if (positions > mostPositions)
      problems.push(
        `piles: the game has ${positions} positions, more than ${mostPositions} to work out; make the piles smaller or fewer`,
      );
    const plan = planOf(s, english);
    if (plan.width > wide)
      problems.push(
        `piles: the picture would be ${Math.round(plan.width)} px wide, more than ${wide}`,
      );
  },
  draw(scene: Obj, pen: Pen) {
    return drawScene(scene as unknown as PilesScene, pen);
  },
  describe(scene: Obj, tongue: Tongue = english) {
    const s = scene as unknown as PilesScene;
    return [positionWords(s, tongue), ...ruleOf(s, tongue)].join(" ");
  },
};
