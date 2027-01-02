import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, type Tongue } from "../lang.ts";
import { numbersIn } from "../numbers.ts";
import { labelOf, type Pen, textWidth } from "../pen.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems, text } from "../read.ts";
import { colorsRu, commas, counted, described, noun } from "../ru.ts";
import {
  type ColorName,
  colorNames,
  colors,
  font,
  ground,
  ink,
  isColor,
  outline,
  textOn,
} from "../style.ts";
import { esc, n, type P, poly } from "../svg.ts";
import { checkThing, drawThing, fitSize, roomyWidth, type Thing, wordOf } from "../things.ts";
import { article, capital } from "../words.ts";
import { weekdays } from "./calendar.ts";

/**
 * A grid of square cells, up to 10 by 10, given row by row from the top: a
 * cell is a text, a number or an expression with a letter ("" for an empty one), null for a cell left out of the
 * board, or an object with a fill of the palette and one of a text, a thing
 * or ask. Walls are thick lines on the sides of cells, every side with
 * "all", and doors are gaps in them; a path runs over the cells, as a line
 * through their centres or as jumps from cell to cell with labels. A place
 * is [row, column], counted from 1 at the top left, so cells[0][0] is [1, 1].
 * Rows and columns may have labels on any side: rowLabels on the left and
 * colLabels on top name them, and rightLabels and bottomLabels stand beside
 * them on the right and below, as the sums of each row and column do.
 */
export type At = [number, number];
export type CellObj = { fill?: ColorName; text?: string; thing?: Thing; ask?: true };
export type Cell = string | null | CellObj;
export const sides = ["top", "right", "bottom", "left"] as const;
export type Side = (typeof sides)[number];
export type Edge = { cell: At; side: Side };
export const pathStyles = ["line", "jumps"] as const;
export type GridPath = {
  through: At[];
  style?: (typeof pathStyles)[number];
  labels?: string[];
  color?: ColorName;
};
export type GridScene = {
  kind: "grid";
  cells: Cell[][];
  walls?: "all" | Edge[];
  doors?: Edge[];
  path?: GridPath;
  rowLabels?: string[];
  colLabels?: string[];
  rightLabels?: string[];
  bottomLabels?: string[];
};

const most = 10;
/** The most characters of a cell, "12 − 3ab", and of a label beside a row or a column. */
const chars = { cell: 8, label: 6 };
const wallWidth = 7;

/** edgeKey names the line a side of a cell lies on: h<line>,<column> or v<row>,<line>. */
export function edgeKey(at: At, side: Side): string {
  const r = at[0] - 1;
  const c = at[1] - 1;
  if (side === "top") return `h${r},${c}`;
  if (side === "bottom") return `h${r + 1},${c}`;
  if (side === "left") return `v${r},${c}`;
  return `v${r},${c + 1}`;
}

type Line = { key: string; a: P; b: P; cells: (At | undefined)[] };

function inBoard(cells: Cell[][], r: number, c: number): boolean {
  return (
    r >= 0 && r < cells.length && c >= 0 && c < (cells[0]?.length ?? 0) && cells[r]![c] !== null
  );
}

/** linesOf lists every line of the board once, with the cells on its two sides. */
function linesOf(cells: Cell[][], s: number): Map<string, Line> {
  const out = new Map<string, Line>();
  const at = (r: number, c: number): At | undefined =>
    inBoard(cells, r, c) ? [r + 1, c + 1] : undefined;
  cells.forEach((row, r) => {
    row.forEach((cell, c) => {
      if (cell === null) return;
      for (const side of sides) {
        const key = edgeKey([r + 1, c + 1], side);
        if (out.has(key)) continue;
        const h = key[0] === "h";
        const [i, j] = key.slice(1).split(",").map(Number) as [number, number];
        out.set(key, {
          key,
          a: { x: j * s, y: i * s },
          b: h ? { x: (j + 1) * s, y: i * s } : { x: j * s, y: (i + 1) * s },
          cells: h ? [at(i - 1, j), at(i, j)] : [at(i, j - 1), at(i, j)],
        });
      }
    });
  });
  return out;
}

function cellObj(cell: Cell): CellObj {
  if (cell === null) return {};
  if (typeof cell === "string") return cell === "" ? {} : { text: cell };
  return cell;
}

function checkCell(cell: unknown, path: string, problems: Problems): void {
  if (cell === null) return;
  if (typeof cell === "string") {
    if ([...cell].length > chars.cell) problems.push(`${path}: at most ${chars.cell} characters`);
    if (cell === "?") problems.push(`${path}: write {"ask": true} for the place the question asks`);
    return;
  }
  if (!isObj(cell)) {
    problems.push(`${path}: must be a text, null for a cell left out, or a cell object`);
    return;
  }
  only(cell, ["fill", "text", "thing", "ask"], path, problems);
  if (cell.fill !== undefined && !isColor(cell.fill))
    problems.push(`${path}.fill: must be a colour: ${colorNames.join(", ")}`);
  const contents = ["text", "thing", "ask"].filter((m) => cell[m] !== undefined);
  if (contents.length > 1)
    problems.push(`${path}: holds one of text, thing and ask, not ${contents.join(" and ")}`);
  if (cell.text !== undefined) {
    text(cell.text, `${path}.text`, problems, chars.cell);
    if (cell.text === "?")
      problems.push(`${path}.text: write "ask": true for the place the question asks`);
  }
  if (cell.thing !== undefined) checkThing(cell.thing, `${path}.thing`, problems);
  if (cell.ask !== undefined && cell.ask !== true) problems.push(`${path}.ask: must be true`);
}

function checkAt(
  value: unknown,
  path: string,
  problems: Problems,
  cells: Cell[][],
): At | undefined {
  if (!Array.isArray(value) || value.length !== 2) {
    problems.push(`${path}: must be [row, column], counted from 1 at the top left`);
    return undefined;
  }
  const before = problems.length;
  const r = int(value[0], `${path}[0]`, problems, 1, cells.length);
  const c = int(value[1], `${path}[1]`, problems, 1, cells[0]!.length);
  if (problems.length > before) return undefined;
  if (cells[r - 1]![c - 1] === null) {
    problems.push(`${path}: row ${r}, column ${c} is left out of the board`);
    return undefined;
  }
  return [r, c];
}

function checkEdges(
  value: unknown,
  path: string,
  problems: Problems,
  cells: Cell[][],
  most_: number,
): string[] {
  const keys: string[] = [];
  list(value, path, problems, 1, most_).forEach((e, i) => {
    const at = `${path}[${i}]`;
    if (!isObj(e)) {
      problems.push(`${at}: must be a cell and a side`);
      return;
    }
    only(e, ["cell", "side"], at, problems);
    const cell = checkAt(e.cell, `${at}.cell`, problems, cells);
    const before = problems.length;
    const side = oneOf(e.side, sides, `${at}.side`, problems);
    if (!cell || problems.length > before) return;
    const key = edgeKey(cell, side);
    if (keys.includes(key)) problems.push(`${at}: names the same line as an earlier one`);
    keys.push(key);
  });
  return keys;
}

/** cellSize is the side of a cell: 64 px, smaller for a grid of 9 or 10 columns. */
function cellSize(cols: number): number {
  return Math.min(64, Math.floor(560 / cols));
}

/** textFor is the size of a cell's text: an expression is as large as the cell's sides let it be. */
function textFor(words: string, s: number): number {
  const long = [...words].length;
  return long > 3 ? fitSize(words, s * 0.34, s - 8) : s * (long > 2 ? 0.34 : 0.44);
}

function haloText(
  pen: Pen,
  x: number,
  y: number,
  words: string,
  size: number,
  fill: string,
  halo: string,
): void {
  pen.add(
    `<text x="${n(x)}" y="${n(y + size * 0.36)}" font-size="${n(size)}" font-weight="700" text-anchor="middle" fill="${fill}" stroke="${halo}" stroke-width="6" stroke-linejoin="round" paint-order="stroke" font-family="${esc(font)}">${labelOf(words, size)}</text>`,
  );
}

function arrowHead(pen: Pen, tip: P, dir: P, color: string, size: number): void {
  const len = Math.hypot(dir.x, dir.y) || 1;
  const u = { x: dir.x / len, y: dir.y / len };
  const back = { x: tip.x - u.x * size, y: tip.y - u.y * size };
  pen.el("path", {
    d: poly([
      tip,
      { x: back.x - u.y * size * 0.62, y: back.y + u.x * size * 0.62 },
      { x: back.x + u.y * size * 0.62, y: back.y - u.x * size * 0.62 },
    ]),
    fill: color,
    stroke: ink,
    "stroke-width": 2,
    "stroke-linejoin": "round",
  });
}

type Jump = { p0: P; p1: P; p2: P; apex: P };
type Box = { x0: number; y0: number; x1: number; y1: number };

function around(p: P, rx: number, ry: number): Box {
  return { x0: p.x - rx, y0: p.y - ry, x1: p.x + rx, y1: p.y + ry };
}

function overlap(a: Box, b: Box): number {
  return (
    Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) *
    Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0))
  );
}

/**
 * labelPlace finds a spot on a jump's arc, or near it, where a label covers
 * nothing taken; failing that, the spot where it covers least.
 */
function labelPlace(j: Jump, w: number, h: number, taken: readonly Box[]): P {
  const mid = { x: (j.p0.x + j.p2.x) / 2, y: (j.p0.y + j.p2.y) / 2 };
  const len = Math.hypot(j.p1.x - mid.x, j.p1.y - mid.y) || 1;
  const out = { x: (j.p1.x - mid.x) / len, y: (j.p1.y - mid.y) / len };
  let best = j.apex;
  let least = Number.POSITIVE_INFINITY;
  for (const push of [0, 8, 16, -8, 26, -16, 36])
    for (const t of [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8]) {
      const q = 1 - t;
      const p = {
        x: q * q * j.p0.x + 2 * q * t * j.p1.x + t * t * j.p2.x + out.x * push,
        y: q * q * j.p0.y + 2 * q * t * j.p1.y + t * t * j.p2.y + out.y * push,
      };
      const box = around(p, w / 2, h / 2);
      const covered = taken.reduce((sum, b) => sum + overlap(b, box), 0);
      if (covered === 0) return p;
      if (covered < least) {
        least = covered;
        best = p;
      }
    }
  return best;
}

/** jumpOf is the arc of a jump from one cell's centre to another's, bowed up, or right when it goes mostly up or down. */
function jumpOf(a: P, b: P, s: number): Jump {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  const u = { x: dx / len, y: dy / len };
  const left = { x: u.y, y: -u.x };
  const up = Math.abs(dx) >= Math.abs(dy) ? left.y < 0 : left.x > 0;
  const side = up ? left : { x: -left.x, y: -left.y };
  const e = 0.3 * s;
  const h = 0.8 * s + 0.22 * len;
  const p0 = { x: a.x + side.x * e + u.x * 0.1 * s, y: a.y + side.y * e + u.y * 0.1 * s };
  const p2 = { x: b.x + side.x * e - u.x * 0.1 * s, y: b.y + side.y * e - u.y * 0.1 * s };
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const p1 = { x: mid.x + side.x * h, y: mid.y + side.y * h };
  const apex = {
    x: 0.25 * p0.x + 0.5 * p1.x + 0.25 * p2.x,
    y: 0.25 * p0.y + 0.5 * p1.y + 0.25 * p2.y,
  };
  return { p0, p1, p2, apex };
}

function name(g: GridScene, at: At): string {
  return `row ${g.rowLabels?.[at[0] - 1] ?? at[0]}, column ${g.colLabels?.[at[1] - 1] ?? at[1]}`;
}

function sayCell(cell: Cell): string {
  if (cell === null) return "no cell";
  const o = cellObj(cell);
  const what = o.ask
    ? "?"
    : o.text !== undefined
      ? `"${o.text}"`
      : o.thing !== undefined
        ? wordOf(o.thing)
        : undefined;
  if (what && o.fill) return `${what} on ${colors[o.fill].word}`;
  return what ?? (o.fill ? colors[o.fill].word : "empty");
}

/** writtenOf is the scene with every text written as the picture writes it: a minus is a true one. */
function writtenOf(g: GridScene): GridScene {
  const all = (labels?: string[]) => labels?.map((l) => numbersIn(l, "en"));
  const cells = g.cells.map((cells) =>
    cells.map((cell): Cell => {
      if (typeof cell === "string") return numbersIn(cell, "en");
      if (cell?.text === undefined) return cell;
      return { ...cell, text: numbersIn(cell.text, "en") };
    }),
  );
  const path = g.path && { ...g.path, labels: all(g.path.labels) };
  return {
    ...g,
    cells,
    path,
    rowLabels: all(g.rowLabels),
    colLabels: all(g.colLabels),
    rightLabels: all(g.rightLabels),
    bottomLabels: all(g.bottomLabels),
  } as GridScene;
}

function sayLine(g: GridScene, line: Line): string {
  const [a, b] = line.cells;
  if (a && b) return `between ${name(g, a)} and ${name(g, b)}`;
  const at = (a ?? b)!;
  const h = line.key[0] === "h";
  const side = h ? (a ? "bottom" : "top") : a ? "right" : "left";
  return `along the ${side} of ${name(g, at)}`;
}

/**
 * The days of the week as a grid laid out as a month's page names its columns. They come before
 * the table of names, where "Mo" is a name.
 */
const weekdaysRu: Readonly<Record<string, string>> = {
  Mo: "Пн",
  Tu: "Вт",
  We: "Ср",
  Th: "Чт",
  Fr: "Пт",
  Sa: "Сб",
  Su: "Вс",
};

/**
 * daysOf writes the labels of a side that are days of three letters, "Mon" to "Sun", as the days
 * of two, which the picture has words for. Two different days at least stand there: one alone, "Sun", may be
 * another word. A label whose words the caller gave keeps them.
 */
function daysOf(labels: string[] | undefined, tongue: Tongue): string[] | undefined {
  const isDay = (l: string) => (weekdays as readonly string[]).includes(l);
  if (!labels || new Set(labels.filter(isDay)).size < 2) return labels;
  return labels.map((l) => (isDay(l) && !tongue.gives(l) ? l.slice(0, 2) : l));
}

/** inRussian is a scene whose sides name their days by the two letters weekdaysRu knows. */
function inRussian(g: GridScene, tongue: Tongue): GridScene {
  if (tongue.lang !== "ru") return g;
  const sides = ["rowLabels", "colLabels", "rightLabels", "bottomLabels"] as const;
  const own = sides.flatMap((m) => (g[m] ? [[m, daysOf(g[m], tongue)]] : []));
  return { ...g, ...Object.fromEntries(own) };
}

/** symbolOf gives a cell's text or a label in the language: a day of the week, or the scene's own. */
function symbolOf(text: string, tongue: Tongue): string {
  return tongue.lang === "ru" && Object.hasOwn(weekdaysRu, text)
    ? weekdaysRu[text]!
    : tongue.own(text);
}

const row = noun("m", "ряд", "ряда", "рядов", "ряды");
const column = noun("m", "столбец", "столбца", "столбцов", "столбцы");
const cellRu = noun("f", "клетка", "клетки", "клеток", "клетки");
const place = noun("n", "место", "места", "мест", "места");
const jump = noun("m", "прыжок", "прыжка", "прыжков", "прыжки");

/** A colour after "на": the cell's text or thing stands on it. */
const onRu: Readonly<Record<ColorName, string>> = {
  red: "красном",
  orange: "оранжевом",
  yellow: "жёлтом",
  green: "зелёном",
  blue: "синем",
  purple: "фиолетовом",
  pink: "розовом",
  brown: "коричневом",
  gray: "сером",
  white: "белом",
  black: "чёрном",
};

const sideRu: Readonly<Record<Side, string>> = {
  top: "верхней",
  right: "правой",
  bottom: "нижней",
  left: "левой",
};

function nameRu(g: GridScene, at: At, tongue: Tongue): string {
  const r = g.rowLabels?.[at[0] - 1];
  const c = g.colLabels?.[at[1] - 1];
  return `(ряд ${r === undefined ? at[0] : symbolOf(r, tongue)}, столбец ${c === undefined ? at[1] : symbolOf(c, tongue)})`;
}

function sayCellRu(cell: Cell, tongue: Tongue): string {
  if (cell === null) return "нет клетки";
  const o = cellObj(cell);
  const what = o.ask
    ? "?"
    : o.text !== undefined
      ? `«${symbolOf(o.text, tongue)}»`
      : o.thing !== undefined
        ? wordOf(o.thing, 1, "ru")
        : undefined;
  if (what && o.fill) return `${what} на ${onRu[o.fill]}`;
  return what ?? (o.fill ? colorsRu[o.fill].f : "пустая");
}

function sayLineRu(g: GridScene, line: Line, tongue: Tongue): string {
  const [a, b] = line.cells;
  if (a && b) return `между клетками ${nameRu(g, a, tongue)} и ${nameRu(g, b, tongue)}`;
  const at = (a ?? b)!;
  const h = line.key[0] === "h";
  const side: Side = h ? (a ? "bottom" : "top") : a ? "right" : "left";
  return `по ${sideRu[side]} стороне клетки ${nameRu(g, at, tongue)}`;
}

function describeRu(g: GridScene, tongue: Tongue): string {
  const rows = g.cells.length;
  const cols = g.cells[0]!.length;
  const out: string[] = [];
  const left: string[] = [];
  const sym = (t: string) => symbolOf(t, tongue);
  const name = (at: At) => nameRu(g, at, tongue);
  g.cells.forEach((cells, r) => {
    cells.forEach((cell, c) => {
      if (cell === null) left.push(name([r + 1, c + 1]));
    });
  });
  out.push(
    `Сетка: ${counted(rows, row)}, ${counted(cols, column)}${
      left.length > 0 ? `; ${counted(left.length, place)} вне поля: ${left.join("; ")}` : ""
    }.`,
  );
  if (g.rowLabels) out.push(`Ряды подписаны сверху вниз: ${commas(g.rowLabels.map(sym))}.`);
  if (g.colLabels) out.push(`Столбцы подписаны слева направо: ${commas(g.colLabels.map(sym))}.`);
  if (g.rightLabels) out.push(`Справа от рядов, сверху вниз: ${commas(g.rightLabels.map(sym))}.`);
  if (g.bottomLabels) out.push(`Под столбцами, слева направо: ${commas(g.bottomLabels.map(sym))}.`);
  const shown = g.cells.some((cells) => cells.some((c) => c !== null && sayCell(c) !== "empty"));
  if (shown)
    g.cells.forEach((cells, r) => {
      const label = g.rowLabels?.[r];
      out.push(
        `Ряд ${label === undefined ? r + 1 : sym(label)} слева направо: ${commas(cells.map((c) => sayCellRu(c, tongue)))}.`,
      );
    });
  else out.push("Все клетки пустые.");
  const fills = new Map<ColorName, number>();
  let plain = 0;
  for (const cells of g.cells)
    for (const cell of cells) {
      if (cell === null) continue;
      const fill = cellObj(cell).fill;
      if (fill) fills.set(fill, (fills.get(fill) ?? 0) + 1);
      else plain++;
    }
  if (fills.size > 0)
    out.push(
      `Цвета клеток: ${[...fills].map(([c, k]) => described(colorsRu[c], cellRu, k)).join(", ")}${
        plain > 0 ? `; ещё ${counted(plain, cellRu)} без цвета` : ""
      }.`,
    );
  const lines = linesOf(g.cells, 1);
  if (g.walls === "all") out.push("Каждая клетка — комната со стенами со всех сторон.");
  else if (g.walls)
    out.push(
      `Толстые стены: ${g.walls.map((w) => sayLineRu(g, lines.get(edgeKey(w.cell, w.side))!, tongue)).join("; ")}.`,
    );
  if (g.doors)
    out.push(
      `Проходы в стенах: ${g.doors.map((d) => sayLineRu(g, lines.get(edgeKey(d.cell, d.side))!, tongue)).join("; ")}.`,
    );
  if (g.path) {
    const color = colorsRu[g.path.color ?? "red"];
    const through = g.path.through;
    if ((g.path.style ?? "line") === "line")
      out.push(
        `${capital(color.f)} линия со стрелкой идёт от клетки ${name(through[0]!)}${
          through.length > 2
            ? ` через ${through.length > 3 ? "клетки" : "клетку"} ${through
                .slice(1, -1)
                .map(name)
                .join(", затем ")}`
            : ""
        } к клетке ${name(through[through.length - 1]!)}.`,
      );
    else {
      const labels = g.path.labels;
      out.push(
        `${capital(described(color, jump, through.length - 1))}: ${through
          .slice(1)
          .map(
            (at, i) =>
              `из клетки ${name(through[i]!)} в клетку ${name(at)}${
                labels ? `, с подписью «${sym(labels[i]!)}»` : ""
              }`,
          )
          .join("; ")}.`,
      );
    }
  }
  return out.join(" ");
}

export const grid: Kind = {
  kind: "grid",
  languages: ["en", "ru"],
  members: [
    "kind",
    "cells",
    "walls",
    "doors",
    "path",
    "rowLabels",
    "colLabels",
    "rightLabels",
    "bottomLabels",
  ],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    const before = problems.length;
    const rows = list(scene.cells, "cells", problems, 1, most);
    let cols = 0;
    rows.forEach((row, r) => {
      const cells = list(row, `cells[${r}]`, problems, 1, most);
      if (r === 0) cols = cells.length;
      else if (cells.length !== cols)
        problems.push(`cells[${r}]: must hold ${cols} cells, as cells[0] does`);
      cells.forEach((cell, c) => {
        checkCell(cell, `cells[${r}][${c}]`, problems);
      });
    });
    if (problems.length > before || rows.length === 0) return;
    const cells = scene.cells as Cell[][];
    if (cells.every((row) => row.every((c) => c === null)))
      problems.push("cells: at least one cell must be on the board");
    let walls: string[] | "all" = [];
    if (scene.walls === "all") walls = "all";
    else if (scene.walls !== undefined)
      walls = checkEdges(scene.walls, "walls", problems, cells, 220);
    if (scene.doors !== undefined) {
      const doors = checkEdges(scene.doors, "doors", problems, cells, 60);
      if (scene.walls === undefined) problems.push('doors: a door needs walls, a list or "all"');
      else if (walls !== "all")
        doors.forEach((key, i) => {
          if (!walls.includes(key)) problems.push(`doors[${i}]: must be on a wall`);
        });
    }
    if (scene.path !== undefined) {
      const p = scene.path;
      if (!isObj(p)) problems.push("path: must be an object with through");
      else {
        only(p, ["through", "style", "labels", "color"], "path", problems);
        const through = list(p.through, "path.through", problems, 2, 40).map((at, i) =>
          checkAt(at, `path.through[${i}]`, problems, cells),
        );
        through.forEach((at, i) => {
          const prev = through[i - 1];
          if (i > 0 && at && prev && at[0] === prev[0] && at[1] === prev[1])
            problems.push(`path.through[${i}]: a step must go to another cell`);
        });
        if (p.style !== undefined) oneOf(p.style, pathStyles, "path.style", problems);
        if (p.color !== undefined && !isColor(p.color))
          problems.push(`path.color: must be a colour: ${colorNames.join(", ")}`);
        if (p.labels !== undefined) {
          if (p.style !== "jumps")
            problems.push('path.labels: only a path of style "jumps" has labels');
          const labels = list(p.labels, "path.labels", problems, 1, 39);
          if (Array.isArray(p.through) && labels.length !== p.through.length - 1)
            problems.push(
              `path.labels: must hold one label for each jump, ${p.through.length - 1}`,
            );
          labels.forEach((l, i) => {
            text(l, `path.labels[${i}]`, problems, chars.label);
          });
        }
      }
    }
    for (const [member, count] of [
      ["rowLabels", cells.length],
      ["colLabels", cols],
      ["rightLabels", cells.length],
      ["bottomLabels", cols],
    ] as const) {
      if (scene[member] === undefined) continue;
      const labels = list(scene[member], member, problems, count, count);
      labels.forEach((l, i) => {
        text(l, `${member}[${i}]`, problems, chars.label);
      });
    }
  },
  draw(scene: Obj, pen: Pen) {
    const g = inRussian(scene as unknown as GridScene, pen.tongue);
    const say = (t: string) => symbolOf(t, pen.tongue);
    const rows = g.cells.length;
    const cols = g.cells[0]!.length;
    const s = cellSize(cols);
    const sub = pen.sub();
    const lines = linesOf(g.cells, s);
    const walls = new Set(
      g.walls === "all" ? lines.keys() : (g.walls ?? []).map((w) => edgeKey(w.cell, w.side)),
    );
    const doors = new Set((g.doors ?? []).map((d) => edgeKey(d.cell, d.side)));
    const centre = (at: At): P => ({ x: (at[1] - 0.5) * s, y: (at[0] - 0.5) * s });
    const box: Box = { x0: 0, y0: 0, x1: cols * s, y1: rows * s };
    const grow = (p: P, rx = 0, ry = rx) => {
      box.x0 = Math.min(box.x0, p.x - rx);
      box.x1 = Math.max(box.x1, p.x + rx);
      box.y0 = Math.min(box.y0, p.y - ry);
      box.y1 = Math.max(box.y1, p.y + ry);
    };
    // fills, one rect for each cell of the board
    g.cells.forEach((row, r) => {
      row.forEach((cell, c) => {
        if (cell === null) return;
        const fill = cellObj(cell).fill;
        sub.el("rect", {
          class: "cell",
          x: c * s,
          y: r * s,
          width: s,
          height: s,
          fill: fill ? colors[fill].fill : ground,
        });
      });
    });
    // the thin lines between cells
    for (const line of lines.values()) {
      if (walls.has(line.key) || !line.cells[0] || !line.cells[1]) continue;
      sub.el("path", {
        d: poly([line.a, line.b], false),
        stroke: ink,
        "stroke-width": 1.8,
      });
    }
    const path = g.path;
    const color = colors[path?.color ?? "red"].fill;
    const style = path?.style ?? "line";
    if (path && style === "line") {
      const points = path.through.map(centre);
      const last = path.through[path.through.length - 1]!;
      const end = points[points.length - 1]!;
      const prev = points[points.length - 2]!;
      const dir = { x: end.x - prev.x, y: end.y - prev.y };
      const len = Math.hypot(dir.x, dir.y);
      const lastCell = cellObj(g.cells[last[0] - 1]![last[1] - 1]!);
      const filled = lastCell.text !== undefined || lastCell.thing !== undefined || lastCell.ask;
      const back = filled ? 0.3 * s : 0.08 * s;
      const tip = { x: end.x - (dir.x / len) * back, y: end.y - (dir.y / len) * back };
      const shaft = { x: tip.x - (dir.x / len) * 9, y: tip.y - (dir.y / len) * 9 };
      const d = poly([...points.slice(0, -1), shaft], false);
      sub.el("path", {
        d,
        fill: "none",
        stroke: ink,
        "stroke-width": 8,
        "stroke-linejoin": "round",
        "stroke-linecap": "round",
      });
      sub.el("path", {
        d,
        fill: "none",
        stroke: color,
        "stroke-width": 4.5,
        "stroke-linejoin": "round",
        "stroke-linecap": "round",
      });
      sub.el("circle", {
        cx: points[0]!.x,
        cy: points[0]!.y,
        r: 7,
        fill: color,
        stroke: ink,
        "stroke-width": 2,
      });
      arrowHead(sub, tip, dir, color, 15);
    }
    // the border and the walls, doors left open
    for (const line of lines.values()) {
      const wall = walls.has(line.key);
      const border = !line.cells[0] || !line.cells[1];
      if (!wall && !border) continue;
      const at = (t: number): P => ({
        x: line.a.x + (line.b.x - line.a.x) * t,
        y: line.a.y + (line.b.y - line.a.y) * t,
      });
      const width = wall ? wallWidth : outline + 0.5;
      const cap = wall ? "round" : "square";
      const parts: [number, number][] = doors.has(line.key)
        ? [
            [0, 0.22],
            [0.78, 1],
          ]
        : [[0, 1]];
      for (const [t0, t1] of parts)
        sub.el("path", {
          d: poly([at(t0), at(t1)], false),
          stroke: ink,
          "stroke-width": width,
          "stroke-linecap": cap,
        });
    }
    // jumps, under the cells' contents
    const jumps =
      path && style === "jumps"
        ? path.through.slice(1).map((at, i) => jumpOf(centre(path.through[i]!), centre(at), s))
        : [];
    for (const j of jumps) {
      const d = `M${n(j.p0.x)} ${n(j.p0.y)}Q${n(j.p1.x)} ${n(j.p1.y)} ${n(j.p2.x)} ${n(j.p2.y)}`;
      sub.el("path", {
        d,
        fill: "none",
        stroke: ink,
        "stroke-width": 6.5,
        "stroke-linecap": "round",
      });
      sub.el("path", {
        d,
        fill: "none",
        stroke: color,
        "stroke-width": 3.5,
        "stroke-linecap": "round",
      });
      arrowHead(sub, j.p2, { x: j.p2.x - j.p1.x, y: j.p2.y - j.p1.y }, color, 13);
      for (let t = 0; t <= 1; t += 0.1) {
        const q = 1 - t;
        grow(
          {
            x: q * q * j.p0.x + 2 * q * t * j.p1.x + t * t * j.p2.x,
            y: q * q * j.p0.y + 2 * q * t * j.p1.y + t * t * j.p2.y,
          },
          5,
        );
      }
    }
    // the contents of the cells
    const halo = path !== undefined;
    g.cells.forEach((row, r) => {
      row.forEach((cell, c) => {
        if (cell === null) return;
        const o = cellObj(cell);
        const p = centre([r + 1, c + 1]);
        if (o.ask) drawThing(sub, { ask: true }, p.x, p.y, s * 0.74);
        else if (o.thing !== undefined) drawThing(sub, o.thing, p.x, p.y, s * 0.72);
        else if (o.text !== undefined) {
          const words = say(o.text);
          const size = textFor(words, s);
          const ink_ = o.fill ? textOn(o.fill) : ink;
          if (halo)
            haloText(sub, p.x, p.y, words, size, ink_, o.fill ? colors[o.fill].fill : ground);
          else sub.text(p.x, p.y, words, { size, fill: ink_ });
        }
      });
    });
    // the jumps' labels, on top, each where it covers no cell's content
    const taken: Box[] = [];
    g.cells.forEach((row, r) => {
      row.forEach((cell, c) => {
        const o = cell === null ? {} : cellObj(cell);
        const p = centre([r + 1, c + 1]);
        if (o.ask || o.thing !== undefined) taken.push(around(p, 0.37 * s, 0.37 * s));
        else if (o.text !== undefined) {
          const words = say(o.text);
          const size = textFor(words, s);
          taken.push(around(p, textWidth(words, size) / 2 + 4, size * 0.45));
        }
      });
    });
    jumps.forEach((j, i) => {
      const given = path?.labels?.[i];
      if (!given) return;
      const label = say(given);
      const size = 17;
      const w = textWidth(label, size) + 14;
      const h = 25;
      const at = labelPlace(j, w, h, taken);
      taken.push(around(at, w / 2, h / 2));
      sub.el("rect", {
        x: at.x - w / 2,
        y: at.y - h / 2,
        width: w,
        height: h,
        rx: h / 2,
        fill: ground,
        stroke: ink,
        "stroke-width": 2,
      });
      sub.text(at.x, at.y, label, { size });
      grow(at, w / 2 + 2, h / 2 + 2);
    });
    // labels of rows on the left, of columns above everything else
    g.rowLabels?.map(say).forEach((label, r) => {
      const x = [...label].length > 3 ? -(roomyWidth(label) * 20) / 2 - 8 : -20;
      sub.text(x, (r + 0.5) * s, label, { size: 20 });
      grow(
        { x, y: (r + 0.5) * s },
        ([...label].length > 3 ? roomyWidth(label) * 20 : textWidth(label, 20)) / 2 + 10,
        12,
      );
    });
    const along = (label: string) =>
      [...label].length > 3 ? { size: fitSize(label, 20, s - 6) } : { size: 20 };
    const top = Math.min(box.y0, -wallWidth / 2) - 18;
    g.colLabels?.map(say).forEach((label, c) => {
      sub.text((c + 0.5) * s, top, label, along(label));
      grow({ x: (c + 0.5) * s, y: top }, 10, 14);
    });
    // labels on the right of the rows and below the columns, outside everything drawn so far
    const right = Math.max(box.x1, cols * s + wallWidth / 2) + 12;
    g.rightLabels?.map(say).forEach((label, r) => {
      sub.text(right, (r + 0.5) * s, label, { size: 20, anchor: "start" });
      grow(
        { x: right + textWidth(label, 20) / 2, y: (r + 0.5) * s },
        textWidth(label, 20) / 2 + 4,
        12,
      );
    });
    const bottom = Math.max(box.y1, rows * s + wallWidth / 2) + 20;
    g.bottomLabels?.map(say).forEach((label, c) => {
      sub.text((c + 0.5) * s, bottom, label, along(label));
      grow({ x: (c + 0.5) * s, y: bottom }, textWidth(label, 20) / 2 + 4, 14);
    });
    const pad = wallWidth / 2;
    box.x0 = Math.min(box.x0, -pad);
    box.y0 = Math.min(box.y0, -pad);
    box.x1 = Math.max(box.x1, cols * s + pad);
    box.y1 = Math.max(box.y1, rows * s + pad);
    pen.place(sub, margin - box.x0, margin - box.y0);
    return { width: box.x1 - box.x0 + 2 * margin, height: box.y1 - box.y0 + 2 * margin };
  },
  describe(scene: Obj, tongue: Tongue = english) {
    if (tongue.lang === "ru")
      return describeRu(inRussian(scene as unknown as GridScene, tongue), tongue);
    const g = writtenOf(scene as unknown as GridScene);
    const rows = g.cells.length;
    const cols = g.cells[0]!.length;
    const out: string[] = [];
    const left: string[] = [];
    g.cells.forEach((row, r) => {
      row.forEach((cell, c) => {
        if (cell === null) left.push(name(g, [r + 1, c + 1]));
      });
    });
    out.push(
      `A grid of ${rows} row${rows === 1 ? "" : "s"} and ${cols} column${cols === 1 ? "" : "s"}${
        left.length > 0
          ? `, ${left.length} of its places left out of the board (${left.join("; ")})`
          : ""
      }.`,
    );
    if (g.rowLabels) out.push(`The rows are labelled ${g.rowLabels.join(", ")} from the top.`);
    if (g.colLabels) out.push(`The columns are labelled ${g.colLabels.join(", ")} from the left.`);
    if (g.rightLabels)
      out.push(`On the right of the rows, from the top: ${g.rightLabels.join(", ")}.`);
    if (g.bottomLabels) out.push(`Below the columns, from the left: ${g.bottomLabels.join(", ")}.`);
    const shown = g.cells.some((row) => row.some((c) => c !== null && sayCell(c) !== "empty"));
    if (shown)
      g.cells.forEach((row, r) => {
        out.push(`Row ${g.rowLabels?.[r] ?? r + 1} from the left: ${row.map(sayCell).join(", ")}.`);
      });
    else out.push("Every cell is empty.");
    const fills = new Map<ColorName, number>();
    let plain = 0;
    for (const row of g.cells)
      for (const cell of row) {
        if (cell === null) continue;
        const fill = cellObj(cell).fill;
        if (fill) fills.set(fill, (fills.get(fill) ?? 0) + 1);
        else plain++;
      }
    if (fills.size > 0)
      out.push(
        `Coloured cells: ${[...fills].map(([c, k]) => `${k} ${colors[c].word}`).join(", ")}${
          plain > 0 ? `; ${plain} not coloured` : ""
        }.`,
      );
    const lines = linesOf(g.cells, 1);
    if (g.walls === "all") out.push("Every cell is a room with walls on all its sides.");
    else if (g.walls)
      out.push(
        `Thick walls: ${g.walls.map((w) => sayLine(g, lines.get(edgeKey(w.cell, w.side))!)).join("; ")}.`,
      );
    if (g.doors)
      out.push(
        `Openings in the walls: ${g.doors.map((d) => sayLine(g, lines.get(edgeKey(d.cell, d.side))!)).join("; ")}.`,
      );
    if (g.path) {
      const color = colors[g.path.color ?? "red"].word;
      const through = g.path.through;
      if ((g.path.style ?? "line") === "line")
        out.push(
          `${capital(article(color))} line with an arrow goes from ${name(g, through[0]!)}${
            through.length > 2
              ? ` through ${through
                  .slice(1, -1)
                  .map((at) => name(g, at))
                  .join(", then ")}`
              : ""
          } to ${name(g, through[through.length - 1]!)}.`,
        );
      else
        out.push(
          `${through.length - 1} ${color} jump${through.length > 2 ? "s" : ""}: ${through
            .slice(1)
            .map(
              (at, i) =>
                `from ${name(g, through[i]!)} to ${name(g, at)}${
                  g.path?.labels ? `, labelled "${g.path.labels[i]}"` : ""
                }`,
            )
            .join("; ")}.`,
        );
    }
    return out.join(" ");
  },
};
