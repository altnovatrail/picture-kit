import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, narrowWide, type Tongue } from "../lang.ts";
import { type Pen, textWidth } from "../pen.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems } from "../read.ts";
import { counted, noun } from "../ru.ts";
import { colors, ink, outline, soft } from "../style.ts";
import { n, type P, poly } from "../svg.ts";
import {
  checkThing,
  drawThing,
  nounOf,
  sameThing,
  type Thing,
  thingKey,
  wordOf,
} from "../things.ts";
import { article, capital, listOf } from "../words.ts";

/**
 * Counters: a row of cells, or a ring of them, with counters in some cells
 * and the others empty — frogs and turtles, coins, numbered cards —; under
 * it may stand the goal, the row to reach, and under both the moves allowed,
 * each drawn as a small diagram with its name.
 *
 * - `slide`: a counter moves into an empty cell next to it.
 * - `jump`: a counter jumps over one counter next to it into the empty cell
 *   just beyond.
 * - `swap`: two counters next to each other change places.
 * - `swap-any`: any two counters change places.
 * - `pair`: two counters next to each other move together, in their order,
 *   into two empty cells next to each other anywhere in the row.
 * - `pile`: a single counter jumps, either way, over exactly `over`
 *   counters onto a single counter, making a pile of two; a pile counts as
 *   two counters, empty cells are passed over, and a pile moves no more.
 * - `capture`: a counter jumps over a counter next to it into the empty cell
 *   just beyond, and the counter jumped over is taken off.
 *
 * `pile` and `capture` are games of their own, each the only move of its
 * scene. `ways` lets a kind of counter slide and jump one way only, as frogs
 * to the right. On a ring the cells are numbered clockwise from the top, and
 * the last is next to the first. A cell of the row is a counter, null for an
 * empty cell, or, in the game of piles, a pile of two. The words hold every
 * cell, so a question that counts counters reads its count in them; never how
 * many moves the goal takes. On a narrow sheet the cells are smaller and the
 * diagrams of the moves stand in more lines.
 */
export const moveNames = ["slide", "jump", "swap", "swap-any", "pair", "pile", "capture"] as const;
export type MoveName = (typeof moveNames)[number];
export type Cell = Thing | null | [Thing, Thing];
export type Way = { thing: Thing; way: "right" | "left" | "clockwise" | "anticlockwise" };
export type CountersScene = {
  kind: "counters";
  cells: Cell[];
  goal?: Cell[];
  moves: MoveName[];
  over?: number;
  ways?: Way[];
  ring?: boolean;
};

const mostCells = 12;
const leastRing = 4;
const mostOver = 3;
const wide = 616;
const tileCell = 28;
const captionSize = 14;
const titleSize = 15;

const games: readonly MoveName[] = ["pile", "capture"];
const sideWays = ["right", "left"] as const;
const ringWays = ["clockwise", "anticlockwise"] as const;

// --- the row as numbers -----------------------------------------------------------------------

/**
 * A row is a number for each cell: 0 for an empty one, and otherwise the
 * counter's place in thingsOf, from 1, times 2, plus 1 for a pile of two.
 */
export type Row = number[];

export const isPile = (cell: Cell): cell is [Thing, Thing] => Array.isArray(cell);

/** thingsOf lists the kinds of counter a scene shows, in the order they first stand, the goal's last. */
export function thingsOf(s: CountersScene): Thing[] {
  const out: Thing[] = [];
  for (const cell of [...s.cells, ...(s.goal ?? [])]) {
    if (cell === null) continue;
    const thing = isPile(cell) ? cell[0] : cell;
    if (!out.some((t) => sameThing(t, thing))) out.push(thing);
  }
  return out;
}

/** rowOf turns cells into a row, by the kinds of counter of thingsOf. */
export function rowOf(s: CountersScene, cells: readonly Cell[]): Row {
  const things = thingsOf(s);
  return cells.map((cell) => {
    if (cell === null) return 0;
    const thing = isPile(cell) ? cell[0] : cell;
    return (things.findIndex((t) => sameThing(t, thing)) + 1) * 2 + (isPile(cell) ? 1 : 0);
  });
}

/** heightOf is how many counters a cell of a row holds. */
export const heightOf = (v: number): number => (v === 0 ? 0 : 1 + (v % 2));

/** A move: the row it leads to, and the cell the moving counter stood in, from 0. */
export type Step = { to: Row; from: number };

// A search asks for the ways of one scene at every row it tries, so they are worked out once.
const known = new WeakMap<CountersScene, number[][]>();

/** waysOf gives, for each kind of counter of thingsOf, the steps it may slide or jump: +1 right or clockwise. */
function waysOf(s: CountersScene): number[][] {
  const kept = known.get(s);
  if (kept) return kept;
  const ways = thingsOf(s).map((t) => {
    const way = s.ways?.find((w) => sameThing(w.thing, t))?.way;
    if (way === undefined) return [1, -1];
    return way === "right" || way === "clockwise" ? [1] : [-1];
  });
  known.set(s, ways);
  return ways;
}

/** Moves is what one row of a scene allows: where a cell's step leads, and the moves found. */
type Moves = {
  s: CountersScene;
  row: Row;
  at: (i: number, d: number) => number;
  out: Step[];
};

/** put adds the row a move leads to: the cell it starts from, then each cell changed and its new value. */
function put(m: Moves, from: number, change: readonly number[]): void {
  const to = [...m.row];
  for (let k = 0; k < change.length; k += 2) to[change[k]!] = change[k + 1]!;
  m.out.push({ to, from });
}

/** stepMoves adds the slides, jumps and captures of the counter in cell i, each way it may go. */
function stepMoves(m: Moves, i: number, ways: readonly number[]): void {
  const v = m.row[i]!;
  const kinds = m.s.moves;
  for (const d of ways) {
    const j = m.at(i, d);
    if (j < 0) continue;
    if (kinds.includes("slide") && m.row[j] === 0) put(m, i, [i, 0, j, v]);
    const k = m.at(j, d);
    if (k < 0 || k === i || m.row[j] === 0 || m.row[k] !== 0) continue;
    if (kinds.includes("jump")) put(m, i, [i, 0, k, v]);
    if (kinds.includes("capture")) put(m, i, [i, 0, j, 0, k, v]);
  }
}

/** pileMoves adds the jumps of a single counter over exactly `over` counters onto a single one. */
function pileMoves(m: Moves, i: number): void {
  const size = m.row.length;
  for (const d of [1, -1]) {
    let passed = 0;
    for (let j = m.at(i, d), steps = 1; j >= 0 && steps < size; steps++, j = m.at(j, d)) {
      const w = m.row[j]!;
      if (w === 0) continue;
      if (passed === m.s.over) {
        if (heightOf(w) === 1) put(m, i, [i, 0, j, w + 1]);
        break;
      }
      passed += heightOf(w);
      if (passed > m.s.over!) break;
    }
  }
}

/** swapMoves adds the swaps of the counter in cell i with a counter of another kind: its right neighbour, or any later one. */
function swapMoves(m: Moves, i: number): void {
  const v = m.row[i]!;
  const other = (j: number) => j >= 0 && m.row[j] !== 0 && m.row[j] !== v;
  if (m.s.moves.includes("swap")) {
    const j = m.at(i, 1);
    if (other(j) && j !== i) put(m, i, [i, m.row[j]!, j, v]);
  }
  if (m.s.moves.includes("swap-any"))
    for (let j = i + 1; j < m.row.length; j++) if (other(j)) put(m, i, [i, m.row[j]!, j, v]);
}

/** pairMoves adds the moves of the counters in cell i and the next into every two empty cells side by side. */
function pairMoves(m: Moves, i: number): void {
  const j = m.at(i, 1);
  if (j < 0 || m.row[j] === 0) return;
  for (let p = 0; p < m.row.length; p++) {
    const q = m.at(p, 1);
    if (q >= 0 && m.row[p] === 0 && m.row[q] === 0)
      put(m, i, [i, 0, j, 0, p, m.row[i]!, q, m.row[j]!]);
  }
}

/**
 * nextRows lists every row one move leads to, in the order of the cells the
 * moving counters stand in, each move as the scene allows it.
 */
export function nextRows(s: CountersScene, row: Row): Step[] {
  const size = row.length;
  const ring = s.ring === true;
  const m: Moves = {
    s,
    row,
    at: (i, d) => (ring ? (i + d + size) % size : i + d >= 0 && i + d < size ? i + d : -1),
    out: [],
  };
  const ways = waysOf(s);
  for (let i = 0; i < size; i++) {
    const v = row[i]!;
    if (v === 0) continue;
    stepMoves(m, i, ways[(v >> 1) - 1]!);
    if (s.moves.includes("pile") && heightOf(v) === 1) pileMoves(m, i);
    swapMoves(m, i);
    if (s.moves.includes("pair")) pairMoves(m, i);
  }
  return m.out;
}

/** counterCount is how many counters a row holds, a pile counting two. */
export function counterCount(row: Row): number {
  return row.reduce((all, v) => all + heightOf(v), 0);
}

/** numberOf reads the number a counter carries: a card's, or a labelled ball's or shape's. */
export function numberOf(thing: Thing): number | undefined {
  if (typeof thing !== "object") return undefined;
  const label = "card" in thing ? thing.card : "label" in thing ? thing.label : undefined;
  return label !== undefined && /^\d+$/.test(label) ? Number(label) : undefined;
}

// --- words ------------------------------------------------------------------------------------

function sayCell(cell: Cell): string {
  if (cell === null) return "is empty";
  if (isPile(cell)) return `holds a pile of 2 ${wordOf(cell[0], 2)}`;
  return `holds ${article(wordOf(cell))}`;
}

/** runsOf parts a row into runs of cells alike, each from its first cell to its last, from 0. */
function runsOf(cells: readonly Cell[]): { from: number; to: number; cell: Cell }[] {
  const runs: { from: number; to: number; cell: Cell }[] = [];
  cells.forEach((cell, i) => {
    const last = runs[runs.length - 1];
    if (last && thingKey(last.cell) === thingKey(cell)) last.to = i;
    else runs.push({ from: i, to: i, cell });
  });
  return runs;
}

/** sayCells words a row by runs of cells alike: "cells 1 to 3 hold a frog each, cell 4 is empty". */
export function sayCells(cells: readonly Cell[]): string {
  return listOf(
    runsOf(cells).map((r) => {
      if (r.from === r.to) return `cell ${r.from + 1} ${sayCell(r.cell)}`;
      const many = `cells ${r.from + 1} ${r.to === r.from + 1 ? "and" : "to"} ${r.to + 1}`;
      if (r.cell === null) return `${many} are empty`;
      return `${many} ${sayCell(r.cell).replace(/^holds/, "hold")} each`;
    }),
  );
}

const sayWay: Record<Way["way"], string> = {
  right: "to the right",
  left: "to the left",
  clockwise: "clockwise",
  anticlockwise: "anticlockwise",
};

/** ruleOf words the moves allowed, a sentence each. */
export function ruleOf(s: CountersScene): string[] {
  const out: string[] = [];
  const kinds = new Set(s.moves);
  const may: string[] = [];
  if (kinds.has("slide")) may.push("slide into an empty cell next to it");
  if (kinds.has("jump"))
    may.push("jump over one counter next to it into the empty cell just beyond");
  if (may.length > 0) out.push(`A move: a counter may ${may.join(", or ")}.`);
  if (kinds.has("swap")) out.push("A move: two counters next to each other may swap places.");
  if (kinds.has("swap-any")) out.push("A move: any two counters may swap places.");
  if (kinds.has("pair"))
    out.push(
      "A move: two counters next to each other may move together, in their order, into two empty cells next to each other.",
    );
  if (kinds.has("pile"))
    out.push(
      `A move: a single counter jumps, either way, over exactly ${s.over} counters onto a single counter, making a pile of two; a pile counts as two counters, empty cells are passed over, and a pile moves no more.`,
    );
  if (kinds.has("capture"))
    out.push(
      "A move: a counter jumps over a counter next to it into the empty cell just beyond, and the counter jumped over is taken off.",
    );
  if (s.ways)
    out.push(
      `${capital(listOf(s.ways.map((w) => `${wordOf(w.thing, 2)} move only ${sayWay[w.way]}`)))}.`,
    );
  return out;
}

function describe(s: CountersScene, tongue: Tongue): string {
  if (tongue.lang === "ru") return describeRu(s, tongue);
  const size = s.cells.length;
  const out = [
    s.ring
      ? `A ring of ${size} cells, numbered 1 to ${size} clockwise from the top; cell ${size} is next to cell 1.`
      : `A row of ${size} cells, numbered 1 to ${size} from the left.`,
    `${capital(sayCells(s.cells))}.`,
  ];
  const beside = s.ring === true && layoutOf(s, tongue).sideBySide;
  if (s.goal)
    out.push(`The goal, drawn ${beside ? "on the right" : "below"}: ${sayCells(s.goal)}.`);
  out.push(...ruleOf(s));
  return out.join(" ");
}

// The Russian words. A counter of any kind is a фишка; what stands in a cell is named in the
// nominative, so that its noun needs no other form.

const counterRu = noun("f", "фишка", "фишки", "фишек", "фишки");

const sayWayRu: Record<Way["way"], string> = {
  right: "вправо",
  left: "влево",
  clockwise: "по часовой стрелке",
  anticlockwise: "против часовой стрелки",
};

/** sayCellsRu words a row by runs: "в каждой из клеток с 1 по 3 — лягушка; клетка 4 пустая". */
function sayCellsRu(cells: readonly Cell[], tongue: Tongue): string {
  return runsOf(cells)
    .map(({ from, to, cell }) => {
      const several = to === from + 1 ? `${from + 1} и ${to + 1}` : `с ${from + 1} по ${to + 1}`;
      if (cell === null)
        return from === to ? `клетка ${from + 1} пустая` : `клетки ${several} пустые`;
      const what = isPile(cell)
        ? `стопка из 2 ${nounOf(cell[0], tongue).many}`
        : nounOf(cell, tongue).one;
      return from === to
        ? `в клетке ${from + 1} — ${what}`
        : `в каждой из клеток ${several} — ${what}`;
    })
    .join("; ");
}

function ruleRu(s: CountersScene, tongue: Tongue): string[] {
  const out: string[] = [];
  const kinds = new Set(s.moves);
  const may: string[] = [];
  if (kinds.has("slide")) may.push("перейти на соседнюю пустую клетку");
  if (kinds.has("jump"))
    may.push("перепрыгнуть через одну соседнюю фишку на пустую клетку сразу за ней");
  if (may.length > 0) out.push(`Ход: фишка может ${may.join(" или ")}.`);
  if (kinds.has("swap")) out.push("Ход: две соседние фишки меняются местами.");
  if (kinds.has("swap-any")) out.push("Ход: любые две фишки меняются местами.");
  if (kinds.has("pair"))
    out.push(
      "Ход: две соседние фишки вместе, в том же порядке, переходят на две пустые клетки, которые стоят рядом.",
    );
  if (kinds.has("pile"))
    out.push(
      `Ход: одиночная фишка прыгает влево или вправо ровно через ${s.over === 1 ? "1 фишку" : counted(s.over!, counterRu)} на одиночную фишку, и получается стопка из двух; стопка считается за две фишки, пустые клетки не считаются, а стопка больше не ходит.`,
    );
  if (kinds.has("capture"))
    out.push(
      "Ход: фишка перепрыгивает через соседнюю фишку на пустую клетку сразу за ней, и фишку, через которую перепрыгнули, снимают.",
    );
  if (s.ways)
    out.push(
      `${capital(s.ways.map((w) => `${nounOf(w.thing, tongue).pl} ходят только ${sayWayRu[w.way]}`).join(", "))}.`,
    );
  return out;
}

function describeRu(s: CountersScene, tongue: Tongue): string {
  const size = s.cells.length;
  const out = [
    s.ring
      ? `Кольцо из ${size} клеток, пронумерованных по часовой стрелке от 1 до ${size}, клетка 1 наверху; клетка ${size} — соседняя с клеткой 1.`
      : `Ряд из ${size} клеток, пронумерованных слева направо от 1 до ${size}.`,
    `${capital(sayCellsRu(s.cells, tongue))}.`,
  ];
  const beside = s.ring === true && layoutOf(s, tongue).sideBySide;
  if (s.goal)
    out.push(`Цель нарисована ${beside ? "справа" : "ниже"}: ${sayCellsRu(s.goal, tongue)}.`);
  out.push(...ruleRu(s, tongue));
  return out.join(" ");
}

// --- the check --------------------------------------------------------------------------------

function checkCell(value: unknown, path: string, pile: boolean, problems: Problems): void {
  if (value === null) return;
  if (Array.isArray(value)) {
    if (!pile) {
      problems.push(`${path}: a pile stands only in the game of piles, with the move pile`);
      return;
    }
    if (value.length !== 2) {
      problems.push(`${path}: a pile is two counters alike, as ["thing.coin", "thing.coin"]`);
      return;
    }
    checkThing(value[0], `${path}[0]`, problems);
    checkThing(value[1], `${path}[1]`, problems);
    if (thingKey(value[0]) !== thingKey(value[1]))
      problems.push(`${path}: a pile is two counters alike`);
    return;
  }
  const before = problems.length;
  checkThing(value, path, problems);
  if (problems.length > before) return;
  if (isObj(value) && (value.ask === true || value.empty === true))
    problems.push(
      `${path}: a counter is an object, a ball, a shape or a card; null for an empty cell`,
    );
}

function checkCells(
  value: unknown,
  path: string,
  least: number,
  pile: boolean,
  problems: Problems,
): Cell[] | undefined {
  const before = problems.length;
  const cells = list(value, path, problems, least, mostCells);
  cells.forEach((c, i) => {
    checkCell(c, `${path}[${i}]`, pile, problems);
  });
  return problems.length === before ? (cells as Cell[]) : undefined;
}

function checkMoves(scene: Obj, problems: Problems): MoveName[] | undefined {
  const before = problems.length;
  const moves = list(scene.moves, "moves", problems, 1, 5);
  moves.forEach((m, i) => {
    oneOf(m, moveNames, `moves[${i}]`, problems);
    if (moves.indexOf(m) < i) problems.push(`moves[${i}]: ${String(m)} is listed already`);
  });
  if (problems.length > before) return undefined;
  const names = moves as MoveName[];
  const game = names.find((m) => games.includes(m));
  if (game !== undefined && names.length > 1)
    problems.push(`moves: ${game} is a game of its own, the only move of its scene`);
  if (names.includes("pile")) {
    if (scene.over === undefined) problems.push("over: the move pile jumps over so many counters");
    else int(scene.over, "over", problems, 1, mostOver);
  } else if (scene.over !== undefined)
    problems.push("over: only the move pile jumps over counters");
  return problems.length > before ? undefined : names;
}

function checkWays(
  scene: Obj,
  cells: readonly Cell[],
  moves: readonly MoveName[],
  problems: Problems,
): void {
  if (scene.ways === undefined) return;
  if (!moves.includes("slide") && !moves.includes("jump"))
    problems.push("ways: a way is for the moves slide and jump");
  if (moves.includes("pair") || moves.includes("swap") || moves.includes("swap-any"))
    problems.push("ways: a counter moves one way only when it may only slide and jump");
  const allowed = scene.ring === true ? ringWays : sideWays;
  const seen: Thing[] = [];
  list(scene.ways, "ways", problems, 1, 4).forEach((w, i) => {
    const path = `ways[${i}]`;
    if (!isObj(w)) {
      problems.push(
        `${path}: must be a counter and its way, as {"thing": "animal.frog", "way": "right"}`,
      );
      return;
    }
    only(w, ["thing", "way"], path, problems, "a way");
    oneOf(w.way, allowed, `${path}.way`, problems);
    const before = problems.length;
    checkThing(w.thing, `${path}.thing`, problems);
    if (problems.length > before) return;
    const thing = w.thing as Thing;
    if (!cells.some((c) => c !== null && !isPile(c) && sameThing(c, thing)))
      problems.push(`${path}.thing: no such counter stands in the row`);
    if (seen.some((t) => sameThing(t, thing))) problems.push(`${path}.thing: has a way already`);
    seen.push(thing);
  });
}

/** tally counts each kind of counter of cells, a pile as two, by its key. */
function tally(cells: readonly Cell[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const c of cells) {
    if (c === null) continue;
    const key = thingKey(isPile(c) ? c[0] : c);
    out.set(key, (out.get(key) ?? 0) + (isPile(c) ? 2 : 1));
  }
  return out;
}

function checkGoal(
  scene: Obj,
  cells: readonly Cell[],
  moves: readonly MoveName[],
  problems: Problems,
): void {
  if (scene.goal === undefined) return;
  const pile = moves.includes("pile");
  const goal = checkCells(scene.goal, "goal", 1, pile, problems);
  if (!goal) return;
  if (goal.length !== cells.length) {
    problems.push(`goal: must hold ${cells.length} cells, as the row does`);
    return;
  }
  if (thingKey(goal) === thingKey(cells))
    problems.push("goal: is the row itself; the goal is another row");
  const have = tally(cells);
  const want = tally(goal);
  if (moves.includes("capture")) {
    const extra = [...want].find(([k, v]) => v > (have.get(k) ?? 0));
    if (extra)
      problems.push("goal: holds a counter the row has not; a capture only takes counters off");
    return;
  }
  const same = have.size === want.size && [...have].every(([k, v]) => want.get(k) === v);
  if (!same)
    problems.push("goal: must hold the same counters as the row; a move keeps every counter");
}

// --- the drawing ------------------------------------------------------------------------------

type Layout = {
  cell: number;
  height: number;
  ringR: number;
  ringCell: number;
  rowsDrawn: number;
  sideBySide: boolean;
};

const hasPiles = (s: CountersScene) => s.moves.includes("pile");

/** roomOf is how wide the diagrams of the moves may stand on the sheet the picture is drawn for. */
const roomOf = (tongue: Tongue): number => (tongue.narrow ? narrowWide : wide);

function layoutOf(s: CountersScene, tongue: Tongue): Layout {
  const size = s.cells.length;
  const cell = Math.min(54, Math.floor((tongue.narrow ? narrowWide : 600) / size));
  const height = hasPiles(s) ? Math.round(cell * 1.45) : cell;
  const ringCell = Math.min(24, Math.round(560 / (size * 2.2)));
  const ringR = Math.max(70, (ringCell + 6) / Math.sin(Math.PI / size));
  const ringWide = 2 * (ringR + ringCell + 22);
  return {
    cell,
    height,
    ringR,
    ringCell,
    rowsDrawn: s.goal ? 2 : 1,
    sideBySide: ringWide * 2 + 24 <= roomOf(tongue),
  };
}

function caption(pen: Pen, x: number, y: number, words: string): void {
  pen.text(x, y, words, { size: titleSize, weight: 600, anchor: "start" });
}

/**
 * drawCounterIn draws what a cell holds: a counter in its middle; in the
 * game of piles, its counters standing on the cell's floor, one above the
 * other, each whole.
 */
function drawCounterIn(
  pen: Pen,
  cell: Cell,
  cx: number,
  top: number,
  h: number,
  size: number,
  piles: boolean,
): void {
  if (cell === null) return;
  if (!piles) {
    drawThing(pen, cell as Thing, cx, top + h / 2, size);
    return;
  }
  const gap = (h - 2 * size) / 3;
  const stack = isPile(cell) ? cell : [cell];
  stack.forEach((t, k) => {
    drawThing(pen, t, cx, top + h - gap - size / 2 - k * (size + gap), size);
  });
}

/** drawRow draws a strip of cells at x, y, their counters, and their numbers under them. */
function drawRow(
  pen: Pen,
  cells: readonly Cell[],
  x: number,
  y: number,
  l: Layout,
  piles: boolean,
): void {
  const w = l.cell;
  const h = l.height;
  cells.forEach((_, i) => {
    pen.el("rect", {
      x: x + i * w,
      y,
      width: w,
      height: h,
      fill: "#ffffff",
      stroke: ink,
      "stroke-width": 1.8,
      class: "cell",
    });
    pen.text(x + (i + 0.5) * w, y + h + 12, String(i + 1), {
      size: 14,
      weight: 600,
      fill: colors.blue.dark,
    });
  });
  pen.el("rect", {
    x,
    y,
    width: cells.length * w,
    height: h,
    rx: 4,
    fill: "none",
    stroke: ink,
    "stroke-width": outline,
    "stroke-linejoin": "round",
  });
  const size = piles ? w * 0.6 : w * 0.76;
  cells.forEach((cell, i) => {
    if (cell === null) return;
    pen.add('<g class="counter">');
    drawCounterIn(pen, cell, x + (i + 0.5) * w, y, h, size, piles);
    pen.add("</g>");
  });
}

/** ringPoint is the centre of cell i of a ring of size, cell 1 at the top, clockwise. */
function ringPoint(cx: number, cy: number, r: number, i: number, size: number): P {
  const a = -Math.PI / 2 + (2 * Math.PI * i) / size;
  return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
}

function drawRing(pen: Pen, cells: readonly Cell[], cx: number, cy: number, l: Layout): void {
  const size = cells.length;
  pen.el("circle", {
    cx,
    cy,
    r: l.ringR,
    fill: "none",
    stroke: soft,
    "stroke-width": 10,
  });
  cells.forEach((cell, i) => {
    const p = ringPoint(cx, cy, l.ringR, i, size);
    pen.el("circle", {
      cx: p.x,
      cy: p.y,
      r: l.ringCell,
      fill: "#ffffff",
      stroke: ink,
      "stroke-width": outline,
      class: "cell",
    });
    const q = ringPoint(cx, cy, l.ringR + l.ringCell + 13, i, size);
    pen.text(q.x, q.y, String(i + 1), { size: 14, weight: 600, fill: colors.blue.dark });
    if (cell === null) return;
    pen.add('<g class="counter">');
    drawThing(pen, cell as Thing, p.x, p.y, l.ringCell * 1.5);
    pen.add("</g>");
  });
}

// The tiles of the moves: a few small cells, counters in them, and an arrow of the move.

type Tile = { cells: number; caption: string; draw: (pen: Pen, x: number, y: number) => void };

function miniCells(pen: Pen, x: number, y: number, count: number): void {
  for (let i = 0; i < count; i++)
    pen.el("rect", {
      x: x + i * tileCell,
      y,
      width: tileCell,
      height: tileCell,
      fill: "#ffffff",
      stroke: ink,
      "stroke-width": 1.5,
    });
}

function disc(pen: Pen, x: number, y: number, at: number, fill: string = colors.gray.fill): void {
  pen.el("circle", {
    cx: x + (at + 0.5) * tileCell,
    cy: y + tileCell / 2,
    r: tileCell * 0.34,
    fill,
    stroke: ink,
    "stroke-width": 2,
  });
}

function head(pen: Pen, tip: P, from: P, size = 9): void {
  const len = Math.hypot(tip.x - from.x, tip.y - from.y) || 1;
  const u = { x: (tip.x - from.x) / len, y: (tip.y - from.y) / len };
  const back = { x: tip.x - u.x * size, y: tip.y - u.y * size };
  pen.el("path", {
    d: poly([
      tip,
      { x: back.x - u.y * size * 0.6, y: back.y + u.x * size * 0.6 },
      { x: back.x + u.y * size * 0.6, y: back.y - u.x * size * 0.6 },
    ]),
    fill: colors.red.fill,
    stroke: ink,
    "stroke-width": 1.5,
    "stroke-linejoin": "round",
  });
}

/** hop draws an arc over the tile's cells from the middle of one place to another, its head at the end, or both. */
function hop(pen: Pen, x: number, y: number, a: number, b: number, both = false): void {
  const p0 = { x: x + (a + 0.5) * tileCell, y: y - 2 };
  const p2 = { x: x + (b + 0.5) * tileCell, y: y - 2 };
  const rise = 10 + Math.abs(b - a) * 3;
  const p1 = { x: (p0.x + p2.x) / 2, y: y - 2 - 2 * rise };
  const d = `M${n(p0.x)} ${n(p0.y)}Q${n(p1.x)} ${n(p1.y)} ${n(p2.x)} ${n(p2.y)}`;
  pen.el("path", { d, fill: "none", stroke: ink, "stroke-width": 5, "stroke-linecap": "round" });
  pen.el("path", {
    d,
    fill: "none",
    stroke: colors.red.fill,
    "stroke-width": 2.5,
    "stroke-linecap": "round",
  });
  head(pen, p2, p1);
  if (both) head(pen, p0, p1);
}

/** The words under the diagrams and over the rows, in each language. */
const drawnRu: Record<string, string> = {
  Start: "Начало",
  Goal: "Цель",
  slide: "сдвиг",
  "jump over one": "прыжок через одну",
  "swap neighbours": "обмен соседей",
  "swap any two": "обмен любых двух",
  "move two together": "две соседние вместе",
  "over 1 onto one": "через 1 на одну",
  "over 2 onto one": "через 2 на одну",
  "over 3 onto one": "через 3 на одну",
  "jump and take": "прыгнуть и снять",
  "only right": "только вправо",
  "only left": "только влево",
  "only clockwise": "только по часовой",
  "only anticlockwise": "только против часовой",
};
const drawnIn = (tongue: Tongue, words: string): string =>
  tongue.lang === "ru" ? drawnRu[words]! : words;

function tilesOf(s: CountersScene, tongue: Tongue): Tile[] {
  const out: Tile[] = [];
  for (const m of s.moves) {
    if (m === "slide")
      out.push({
        cells: 2,
        caption: "slide",
        draw: (pen, x, y) => {
          miniCells(pen, x, y, 2);
          disc(pen, x, y, 0);
          hop(pen, x, y, 0, 1);
        },
      });
    if (m === "jump")
      out.push({
        cells: 3,
        caption: "jump over one",
        draw: (pen, x, y) => {
          miniCells(pen, x, y, 3);
          disc(pen, x, y, 0);
          disc(pen, x, y, 1, "#ffffff");
          hop(pen, x, y, 0, 2);
        },
      });
    if (m === "swap")
      out.push({
        cells: 2,
        caption: "swap neighbours",
        draw: (pen, x, y) => {
          miniCells(pen, x, y, 2);
          disc(pen, x, y, 0);
          disc(pen, x, y, 1, "#ffffff");
          hop(pen, x, y, 0, 1, true);
        },
      });
    if (m === "swap-any")
      out.push({
        cells: 3,
        caption: "swap any two",
        draw: (pen, x, y) => {
          miniCells(pen, x, y, 3);
          disc(pen, x, y, 0);
          disc(pen, x, y, 1, colors.gray.fill);
          disc(pen, x, y, 2, "#ffffff");
          hop(pen, x, y, 0, 2, true);
        },
      });
    if (m === "pair")
      out.push({
        cells: 5,
        caption: "move two together",
        draw: (pen, x, y) => {
          miniCells(pen, x, y, 5);
          disc(pen, x, y, 0);
          disc(pen, x, y, 1, "#ffffff");
          hop(pen, x, y, 0.5, 3.5);
        },
      });
    if (m === "pile") {
      const over = s.over!;
      out.push({
        cells: over + 2,
        caption: `over ${over} onto one`,
        draw: (pen, x, y) => {
          miniCells(pen, x, y, over + 2);
          for (let i = 0; i < over + 2; i++)
            disc(pen, x, y, i, i === 0 ? colors.gray.fill : "#ffffff");
          hop(pen, x, y, 0, over + 1);
        },
      });
    }
    if (m === "capture")
      out.push({
        cells: 3,
        caption: "jump and take",
        draw: (pen, x, y) => {
          miniCells(pen, x, y, 3);
          disc(pen, x, y, 0);
          disc(pen, x, y, 1, "#ffffff");
          const c = { x: x + 1.5 * tileCell, y: y + tileCell / 2 };
          const k = tileCell * 0.3;
          for (const [dx, dy] of [
            [1, 1],
            [1, -1],
          ] as const)
            pen.el("path", {
              d: `M${n(c.x - dx * k)} ${n(c.y - dy * k)}L${n(c.x + dx * k)} ${n(c.y + dy * k)}`,
              stroke: colors.red.dark,
              "stroke-width": 3,
              "stroke-linecap": "round",
            });
          hop(pen, x, y, 0, 2);
        },
      });
  }
  for (const w of s.ways ?? []) {
    const right = w.way === "right" || w.way === "clockwise";
    out.push({
      cells: 3,
      caption: `only ${w.way}`,
      draw: (pen, x, y) => {
        const cx = x + (right ? 0.5 : 2.5) * tileCell;
        drawThing(pen, w.thing, cx, y + tileCell / 2, tileCell * 1.05);
        const from = { x: x + (right ? 1.25 : 1.75) * tileCell, y: y + tileCell / 2 };
        const tip = { x: x + (right ? 2.75 : 0.25) * tileCell, y: y + tileCell / 2 };
        const tail = { x: tip.x - (right ? 8 : -8), y: tip.y };
        pen.el("path", {
          d: `M${n(from.x)} ${n(from.y)}L${n(tail.x)} ${n(tail.y)}`,
          stroke: ink,
          "stroke-width": 5,
          "stroke-linecap": "round",
        });
        pen.el("path", {
          d: `M${n(from.x)} ${n(from.y)}L${n(tail.x)} ${n(tail.y)}`,
          stroke: colors.red.fill,
          "stroke-width": 2.5,
          "stroke-linecap": "round",
        });
        head(pen, tip, from);
      },
    });
  }
  return out.map((t) => ({ ...t, caption: drawnIn(tongue, t.caption) }));
}

const tilePad = 10;
const tileTop = 34;
const tileHeight = tileTop + tileCell + 8 + captionSize + 8;

function tileWidth(t: Tile): number {
  return Math.max(t.cells * tileCell, textWidth(t.caption, captionSize)) + 2 * tilePad;
}

/** tileLines puts the tiles on lines no wider than the picture: the tiles of each line. */
function tileLines(tiles: readonly Tile[], room: number): Tile[][] {
  const lines: Tile[][] = [[]];
  let used = 0;
  for (const t of tiles) {
    const w = tileWidth(t);
    if (used > 0 && used + 10 + w > room) {
      lines.push([]);
      used = 0;
    }
    lines[lines.length - 1]!.push(t);
    used += (used > 0 ? 10 : 0) + w;
  }
  return lines;
}

function drawTiles(pen: Pen, tiles: readonly Tile[], x0: number, y0: number, room: number): number {
  const lines = tileLines(tiles, room);
  lines.forEach((line, k) => {
    let x = x0;
    const y = y0 + k * (tileHeight + 10);
    for (const t of line) {
      const w = tileWidth(t);
      pen.el("rect", {
        x,
        y,
        width: w,
        height: tileHeight,
        rx: 8,
        fill: soft,
        stroke: ink,
        "stroke-width": 2,
        class: "tile",
      });
      t.draw(pen, x + (w - t.cells * tileCell) / 2, y + tileTop);
      pen.text(x + w / 2, y + tileTop + tileCell + 8 + captionSize / 2, t.caption, {
        size: captionSize,
        weight: 600,
      });
      x += w + 10;
    }
  });
  return lines.length * (tileHeight + 10) - 10;
}

function rowsWidth(s: CountersScene, l: Layout): number {
  if (!s.ring) return s.cells.length * l.cell;
  const one = 2 * (l.ringR + l.ringCell + 22);
  return s.goal && l.sideBySide ? 2 * one + 24 : one;
}

function drawScene(s: CountersScene, pen: Pen): { width: number; height: number } {
  const l = layoutOf(s, pen.tongue);
  const tiles = tilesOf(s, pen.tongue);
  const room = roomOf(pen.tongue);
  const [start, goal] = [drawnIn(pen.tongue, "Start"), drawnIn(pen.tongue, "Goal")];
  const tilesWide = Math.max(
    ...tileLines(tiles, room).map((line) => line.reduce((a, t) => a + tileWidth(t) + 10, -10)),
  );
  const width = Math.max(rowsWidth(s, l), tilesWide, 240);
  const titled = s.goal !== undefined;
  let y = margin;
  if (!s.ring) {
    const x = margin + (width - s.cells.length * l.cell) / 2;
    const rows: [string, readonly Cell[]][] = [[start, s.cells]];
    if (s.goal) rows.push([goal, s.goal]);
    for (const [title, cells] of rows) {
      if (titled) {
        caption(pen, x, y + 9, title);
        y += 24;
      }
      drawRow(pen, cells, x, y, l, hasPiles(s));
      y += l.height + 34;
    }
  } else {
    const one = 2 * (l.ringR + l.ringCell + 22);
    const rings: [string, readonly Cell[]][] = [[start, s.cells]];
    if (s.goal) rings.push([goal, s.goal]);
    const x0 = margin + (width - rowsWidth(s, l)) / 2;
    rings.forEach(([title, cells], k) => {
      const side = l.sideBySide;
      const left = x0 + (side ? k * (one + 24) : 0);
      const top = y + (side ? 0 : k * (one + (titled ? 24 : 0) + 10));
      if (titled) caption(pen, left, top + 9, title);
      drawRing(pen, cells, left + one / 2, top + (titled ? 24 : 0) + one / 2, l);
    });
    const count = s.goal && !l.sideBySide ? 2 : 1;
    y += count * (one + (titled ? 24 : 0)) + (count - 1) * 10 + 14;
  }
  const tilesHigh = drawTiles(pen, tiles, margin + (width - tilesWide) / 2, y, room);
  return { width: width + 2 * margin, height: y + tilesHigh + margin };
}

// --- the kind ---------------------------------------------------------------------------------

export const counters: Kind = {
  kind: "counters",
  languages: ["en", "ru"],
  members: ["kind", "cells", "goal", "moves", "over", "ways", "ring"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    const moves = checkMoves(scene, problems);
    if (scene.ring !== undefined && typeof scene.ring !== "boolean")
      problems.push("ring: must be true or false");
    if (!moves) return;
    const ring = scene.ring === true;
    const cells = checkCells(
      scene.cells,
      "cells",
      ring ? leastRing : 3,
      moves.includes("pile"),
      problems,
    );
    if (!cells) return;
    if (cells.every((c) => c === null))
      problems.push("cells: at least one counter stands in the row");
    const swaps = moves.every((m) => m === "swap" || m === "swap-any" || m === "pile");
    if (!swaps && !cells.includes(null))
      problems.push("cells: a counter moves into an empty cell, and the row has none");
    if (ring && moves.includes("pile")) problems.push("ring: the game of piles is played on a row");
    checkWays(scene, cells, moves, problems);
    checkGoal(scene, cells, moves, problems);
  },
  draw(scene: Obj, pen: Pen) {
    return drawScene(scene as unknown as CountersScene, pen);
  },
  describe(scene: Obj, tongue: Tongue = english) {
    return describe(scene as unknown as CountersScene, tongue);
  },
};
