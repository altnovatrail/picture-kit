import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, type Tongue } from "../lang.ts";
import type { Pen } from "../pen.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems, text } from "../read.ts";
import { colorsRu, counted, listRu, noun, plural } from "../ru.ts";
import { type ColorName, colors, ground, ink, isColor, outline, soft, textOn } from "../style.ts";
import { n, type P, poly } from "../svg.ts";
import { checkThing, drawThing, type Thing, wordOf } from "../things.ts";
import { article, listOf } from "../words.ts";
import type { MarkGroup, MarksPuzzle } from "./puzzlegrid-parts.ts";
import { ownShort } from "./spoken.ts";
import {
  type Board,
  below,
  boardOf,
  indexOf,
  type LatticeName,
  type PyramidRule,
  type ShapeSpec,
  wallsOf,
  xy,
} from "./trihex-parts.ts";

/**
 * Trihex: a board of triangle or hexagon cells. On the `triangle` lattice
 * the cells are small triangles: a big triangle of side n pointing up, or a
 * hexagon of side n. On the `hex` lattice they are hexagons, a point at the
 * top: a pyramid of n rows, each hexagon resting on the two below it; a
 * hexagon of side n, a flower of 7 for side 2; or a honeycomb of rows and
 * columns, the 2nd, 4th… rows half a hexagon to the right. A cell is [row,
 * place], from 1 at the top and from the left of its row.
 *
 * `cells` lists the cells that hold something: a fill, and a short text, a
 * thing, a mark or the "?" a question asks about. `walls` are thick lines
 * between two cells that share a side, cutting the board into parts. A
 * `rule` makes the board a puzzle, the statement saying it in words: `sum`,
 * `difference` and `colour` build a pyramid of hexagons, each cell from the
 * two it rests on — their sum; the larger less the smaller; of `colours`,
 * three, the colour of both when they agree and the third when they do not
 * —; with `counts`, a number in a cell, on a grey ground, counts the marks
 * in the cells that share a side with it, the mark drawn as `mark`. The
 * check holds the cells given to the rule where the cells below them are
 * given too.
 */
export const rules = ["sum", "difference", "colour", "counts"] as const;
export type TrihexRule = (typeof rules)[number];
export type At = [number, number];
export type TrihexCell = {
  at: At;
  fill?: ColorName;
  text?: string;
  thing?: Thing;
  ask?: true;
  mark?: true;
};
export type TrihexScene = {
  kind: "trihex";
  lattice: LatticeName;
  shape: ShapeSpec;
  cells?: TrihexCell[];
  walls?: [At, At][];
  rule?: TrihexRule;
  colours?: ColorName[];
  mark?: Thing;
};

const members = ["kind", "lattice", "shape", "cells", "walls", "rule", "colours", "mark"] as const;
const lattices = ["triangle", "hex"] as const;
const contents = ["text", "thing", "ask", "mark"] as const;
const defaultMark: Thing = { ball: "black" };
/** The most characters of a cell's text. */
const textMost = 3;
/** The sides a shape may have, by lattice: the board stays within 640 px with labels of 14 px. */
const limits = {
  triangle: { triangle: [1, 8], hexagon: [1, 4] },
  hex: { triangle: [2, 8], hexagon: [2, 5] },
} as const;

/** boardOfScene lays out a scene's board. */
export function boardOfScene(s: TrihexScene): Board {
  return boardOf(s.lattice, s.shape);
}

/** entriesOf gives, for each cell of a board, its entry in the scene's cells, or undefined. */
export function entriesOf(s: TrihexScene, board: Board): (TrihexCell | undefined)[] {
  const out: (TrihexCell | undefined)[] = board.cells.map(() => undefined);
  for (const c of s.cells ?? []) out[indexOf(board, c.at[0], c.at[1])] = c;
  return out;
}

/** wallSetOf gives a scene's walls as pairs of the board's cells. */
export function wallSetOf(s: TrihexScene, board: Board): Set<string> {
  return wallsOf(
    (s.walls ?? []).map(
      ([p, q]) => [indexOf(board, p[0], p[1]), indexOf(board, q[0], q[1])] as const,
    ),
  );
}

/** cellValue reads an entry of a pyramid: a number, a colour by its index, or undefined. */
function cellValue(s: TrihexScene, entry: TrihexCell | undefined): number | undefined {
  if (!entry || entry.ask) return undefined;
  if (s.rule === "colour") return entry.fill ? (s.colours ?? []).indexOf(entry.fill) : undefined;
  return entry.text === undefined ? undefined : Number(entry.text);
}

/** pyramidOf gives a pyramid scene's cells known, row by row from the top. */
export function pyramidOf(s: TrihexScene, board: Board): (number | undefined)[][] {
  const entries = entriesOf(s, board);
  const rows: (number | undefined)[][] = board.rows.map(() => []);
  board.cells.forEach((c, i) => {
    rows[c.row - 1]!.push(cellValue(s, entries[i]));
  });
  return rows;
}

/**
 * marksOfScene builds the puzzle of marks of a scene of rule counts: each cell with a number holds
 * none and counts the marks of the cells beside it; total, the marks the statement gives, is one
 * more group.
 */
export function marksOfScene(s: TrihexScene, board: Board, total?: number): MarksPuzzle {
  const entries = entriesOf(s, board);
  const counts = entries.map((e) => e?.text !== undefined);
  const groups: MarkGroup[] = [];
  entries.forEach((e, i) => {
    if (e?.text === undefined) return;
    const k = Number(e.text);
    groups.push({ cells: board.next[i]!.filter((j) => !counts[j]), least: k, most: k });
  });
  if (total !== undefined)
    groups.push({ cells: board.cells.map((_, i) => i), least: total, most: total });
  return {
    size: board.cells.length,
    fixed: entries.map((e) => (e?.mark ? true : e?.text !== undefined ? false : undefined)),
    groups,
  };
}

// --- the check ----------------------------------------------------------------------------------

function checkShape(
  lattice: LatticeName,
  value: unknown,
  problems: Problems,
): ShapeSpec | undefined {
  const say = 'shape: must be {"triangle": n}, {"hexagon": n} or {"honeycomb": [rows, columns]}';
  if (!isObj(value)) {
    problems.push(say);
    return undefined;
  }
  const before = problems.length;
  only(value, ["triangle", "hexagon", "honeycomb"], "shape", problems, "a shape");
  const has = ["triangle", "hexagon", "honeycomb"].filter((k) => value[k] !== undefined);
  if (has.length !== 1) problems.push("shape: give one of triangle, hexagon and honeycomb");
  if (problems.length > before) return undefined;
  if (value.honeycomb !== undefined) {
    if (lattice !== "hex") {
      problems.push("shape.honeycomb: a honeycomb is of hexagons; give lattice hex");
      return undefined;
    }
    const [rows, cols] = list(value.honeycomb, "shape.honeycomb", problems, 2, 2);
    if (problems.length > before) return undefined;
    const r = int(rows, "shape.honeycomb[0]", problems, 1, 8);
    const c = int(cols, "shape.honeycomb[1]", problems, 2, 8);
    return problems.length > before ? undefined : { honeycomb: [r, c] };
  }
  const k = has[0] as "triangle" | "hexagon";
  const [low, high] = limits[lattice][k];
  const side = int(value[k], `shape.${k}`, problems, low, high);
  if (problems.length > before) return undefined;
  return k === "triangle" ? { triangle: side } : { hexagon: side };
}

function checkAt(
  value: unknown,
  path: string,
  board: Board,
  problems: Problems,
): number | undefined {
  if (!Array.isArray(value) || value.length !== 2) {
    problems.push(`${path}: must be [row, place], counted from 1 at the top and the left`);
    return undefined;
  }
  const before = problems.length;
  const row = int(value[0], `${path}[0]`, problems, 1, board.rows.length);
  if (problems.length > before) return undefined;
  const place = int(value[1], `${path}[1]`, problems, 1, board.rows[row - 1]!);
  return problems.length > before ? undefined : indexOf(board, row, place);
}

function checkCells(s: Obj, board: Board, problems: Problems): void {
  const taken = new Map<number, number>();
  list(s.cells, "cells", problems, 1, board.cells.length).forEach((c, i) => {
    const path = `cells[${i}]`;
    if (!isObj(c)) {
      problems.push(`${path}: must be a cell with at, and fill, text, thing, mark or ask`);
      return;
    }
    only(c, ["at", "fill", ...contents], path, problems);
    const at = checkAt(c.at, `${path}.at`, board, problems);
    if (at !== undefined) {
      const other = taken.get(at);
      if (other !== undefined) problems.push(`${path}.at: cells[${other}] stands there too`);
      taken.set(at, i);
    }
    if (c.fill !== undefined && (!isColor(c.fill) || c.fill === "white"))
      problems.push(`${path}.fill: must be a colour other than white, the ground of every cell`);
    const has = contents.filter((m) => c[m] !== undefined);
    if (has.length > 1) problems.push(`${path}: holds one of text, thing, mark and ask`);
    if (has.length === 0 && c.fill === undefined)
      problems.push(`${path}: give fill, text, thing, mark or ask`);
    if (c.text !== undefined) text(c.text, `${path}.text`, problems, textMost);
    if (c.thing !== undefined) checkThing(c.thing, `${path}.thing`, problems);
    if (c.ask !== undefined && c.ask !== true) problems.push(`${path}.ask: must be true`);
    if (c.mark !== undefined && c.mark !== true) problems.push(`${path}.mark: must be true`);
  });
}

function checkWalls(s: Obj, board: Board, problems: Problems): void {
  const seen = new Set<string>();
  list(s.walls, "walls", problems, 1, 4 * board.cells.length).forEach((w, i) => {
    const path = `walls[${i}]`;
    const [p, q] = list(w, path, problems, 2, 2).map((v, j) =>
      checkAt(v, `${path}[${j}]`, board, problems),
    );
    if (p === undefined || q === undefined) return;
    if (!board.next[p]!.includes(q)) {
      problems.push(`${path}: a wall stands between two cells that share a side`);
      return;
    }
    const k = p < q ? `${p} ${q}` : `${q} ${p}`;
    if (seen.has(k)) problems.push(`${path}: another wall stands between these cells`);
    seen.add(k);
  });
}

const placeWords = (at: readonly number[]) => `(${at[0]}, ${at[1]})`;

/** checkRule holds the cells to a scene's rule, and its members to the rule. */
function checkRule(s: TrihexScene, board: Board, problems: Problems): void {
  const rule = s.rule;
  const start = problems.length;
  if (s.colours !== undefined && rule !== "colour")
    problems.push("colours: only a board of rule colour has colours");
  if (s.mark !== undefined && rule !== "counts")
    problems.push("mark: only a board of rule counts has mark");
  const cells = s.cells ?? [];
  cells.forEach((c, i) => {
    if (c.mark && rule !== "counts")
      problems.push(`cells[${i}]: only a board of rule counts holds marks`);
  });
  if (rule === undefined || problems.length > start) return;
  if (rule === "counts") {
    checkCounts(s, board, problems);
    return;
  }
  if (s.lattice !== "hex" || !("triangle" in s.shape)) {
    problems.push(
      `rule: ${rule} builds a pyramid of hexagons; give lattice hex and shape {"triangle": n}`,
    );
    return;
  }
  if (rule === "colour") {
    const before = problems.length;
    const named = list(s.colours, "colours", problems, 3, 3);
    named.forEach((v, k) => {
      if (!isColor(v) || v === "white")
        problems.push(`colours[${k}]: must be a colour other than white`);
      else if (named.indexOf(v) !== k) problems.push(`colours[${k}]: names ${v} twice`);
    });
    if (problems.length > before) return;
    cells.forEach((c, i) => {
      if (c.text !== undefined || c.thing !== undefined)
        problems.push(`cells[${i}]: a pyramid of colours holds colours and ?`);
      else if (c.fill !== undefined && !named.includes(c.fill))
        problems.push(`cells[${i}].fill: must be one of the colours, ${listOf(named as string[])}`);
    });
  } else
    cells.forEach((c, i) => {
      if (c.thing !== undefined)
        problems.push(`cells[${i}]: a pyramid holds numbers and ?, not things`);
      else if (c.text !== undefined && !/^[0-9]{1,3}$/.test(c.text))
        problems.push(
          `cells[${i}].text: a pyramid of ${rule === "sum" ? "sums" : "differences"} holds whole numbers`,
        );
    });
  if (problems.length > start) return;
  const values = pyramidOf(s, board);
  const entries = entriesOf(s, board);
  const say = (v: number) => (rule === "colour" ? colors[s.colours![v]!].word : String(v));
  values.slice(0, -1).forEach((row, r) => {
    row.forEach((v, p) => {
      const [l, q] = [values[r + 1]![p], values[r + 1]![p + 1]];
      if (v === undefined || l === undefined || q === undefined) return;
      const made = below(rule as PyramidRule, l, q);
      if (made !== v) {
        const at = entries[indexOf(board, r + 1, p + 1)]!.at;
        problems.push(
          `cells[${cells.indexOf(entries[indexOf(board, r + 1, p + 1)]!)}]: the cells below ${placeWords(at)} make it ${say(made)}`,
        );
      }
    });
  });
}

function checkCounts(s: TrihexScene, board: Board, problems: Problems): void {
  if (s.mark !== undefined) {
    const before = problems.length;
    checkThing(s.mark, "mark", problems);
    if (problems.length === before && isObj(s.mark) && ("ask" in s.mark || "empty" in s.mark))
      problems.push("mark: a mark is a thing that can be seen, not ask or empty");
  }
  const entries = entriesOf(s, board);
  const cells = s.cells ?? [];
  cells.forEach((c, i) => {
    const path = `cells[${i}]`;
    if (c.thing !== undefined) {
      problems.push(`${path}: a board of counts holds numbers and marks, not things`);
      return;
    }
    if (c.text === undefined) return;
    if (!/^[0-9]$/.test(c.text)) {
      problems.push(`${path}.text: a number on a board of counts counts the cells beside it`);
      return;
    }
    const k = Number(c.text);
    const round = board.next[indexOf(board, c.at[0], c.at[1])]!;
    const may = round.filter((j) => entries[j]?.text === undefined).length;
    const marked = round.filter((j) => entries[j]?.mark).length;
    if (k > may)
      problems.push(`${path}: counts ${k}, and only ${may} cells beside it can hold a mark`);
    if (marked > k) problems.push(`${path}: counts ${k}, and ${marked} marks beside it are given`);
  });
  if (!cells.some((c) => c.text !== undefined))
    problems.push("rule: a board of counts needs a number in a cell");
}

// --- drawing ------------------------------------------------------------------------------------

/** cornersOf gives a cell's corners, in units: a triangle's three, a hexagon's six, a point up. */
function cornersOf(board: Board, i: number): P[] {
  const c = board.cells[i]!;
  if (board.lattice === "triangle") return c.points.map((p) => xy(p));
  const r = 1 / Math.sqrt(3);
  return [-90, -30, 30, 90, 150, 210].map((deg) => ({
    x: c.x + r * Math.cos((deg * Math.PI) / 180),
    y: c.y + r * Math.sin((deg * Math.PI) / 180),
  }));
}

/** sideOf gives the side between two cells — or between a cell and where a neighbour would stand. */
function sideOf(board: Board, i: number, toward: P): [P, P] {
  const c = board.cells[i]!;
  if (board.lattice === "triangle") {
    const corners = cornersOf(board, i);
    const far = corners.reduce(
      (best, p) =>
        Math.hypot(p.x - toward.x, p.y - toward.y) >
        Math.hypot(best.x - toward.x, best.y - toward.y)
          ? p
          : best,
      corners[0]!,
    );
    const two = corners.filter((p) => p !== far);
    return [two[0]!, two[1]!];
  }
  const m = { x: (c.x + toward.x) / 2, y: (c.y + toward.y) / 2 };
  const d = { x: toward.x - c.x, y: toward.y - c.y };
  const len = Math.hypot(d.x, d.y);
  const h = 1 / (2 * Math.sqrt(3));
  return [
    { x: m.x - (d.y / len) * h, y: m.y + (d.x / len) * h },
    { x: m.x + (d.y / len) * h, y: m.y - (d.x / len) * h },
  ];
}

/** The places just beyond each side of a cell, where a neighbour would stand, in units. */
function aroundOf(board: Board, i: number): P[] {
  const c = board.cells[i]!;
  if (board.lattice === "hex")
    return [0, 60, 120, 180, 240, 300].map((deg) => ({
      x: c.x + Math.cos((deg * Math.PI) / 180),
      y: c.y + Math.sin((deg * Math.PI) / 180),
    }));
  // A triangle's neighbour across a side is its mirror image in that side: its corners are the
  // side's two and the far corner's image, a + b − k, so its centre is (2a + 2b − k) / 3.
  const k = cornersOf(board, i);
  return [0, 1, 2].map((j) => {
    const a = k[(j + 1) % 3]!;
    const b = k[(j + 2) % 3]!;
    return { x: (2 * a.x + 2 * b.x - k[j]!.x) / 3, y: (2 * a.y + 2 * b.y - k[j]!.y) / 3 };
  });
}

/** shifted says which rows of a honeycomb stand half a hexagon to the right: the 2nd, the 4th… */
function shifted(rows: number): string {
  const evens = Array.from({ length: Math.floor(rows / 2) }, (_, k) => String(2 * k + 2));
  if (evens.length === 0) return "";
  return `, ${evens.length === 1 ? "row 2 standing" : `rows ${listOf(evens)} standing`} half a hexagon to the right of the ${rows === 2 ? "1st" : "others"}`;
}

/** cellsSaid are the cells that hold something in the order the words take, their texts as the tongue writes them. */
function cellsSaid(s: TrihexScene, tongue: Tongue): TrihexCell[] {
  return textsOf(s, tongue).sort((a, b) => a.at[0] - b.at[0] || a.at[1] - b.at[1]);
}

/** textsOf gives a scene's cells with their texts in a tongue. */
function textsOf(s: TrihexScene, tongue: Tongue): TrihexCell[] {
  return (s.cells ?? []).map((c, i) =>
    c.text === undefined
      ? c
      : { ...c, text: ownShort(tongue, c.text, textMost, `cells[${i}].text`) },
  );
}

/** firstTurns tells of each row of a board of triangles whether its first one points up. */
function firstTurns(board: Board): boolean[] {
  return board.rows.map((_, r) => board.cells.find((c) => c.row === r + 1 && c.place === 1)!.up);
}

const smallRu = noun(
  "m",
  "маленький треугольник",
  "маленьких треугольника",
  "маленьких треугольников",
  "маленькие треугольники",
);
const rowRu = noun("m", "ряд", "ряда", "рядов", "ряды");

/** boardRu says a board's figure, its rows and which cells are neighbours, in Russian. */
function boardRu(s: TrihexScene, board: Board): string {
  const { rows } = board;
  const long = listRu(rows.map(String));
  const inRows = `${rows.length} ${plural(rows.length, "ряду", "рядах", "рядах")}`;
  const { shape } = s;
  if (s.lattice === "triangle") {
    const up = firstTurns(board);
    const ups = up.flatMap((v, r) => (v ? [String(r + 1)] : []));
    const first = up.every((v) => v)
      ? "первый — вверх"
      : up.every((v) => !v)
        ? "первый — вниз"
        : `первый в ${ups.length === 1 ? "ряду" : "рядах"} ${listRu(ups)} — вверх, в остальных — вниз`;
    const figure =
      "triangle" in shape
        ? `Большой треугольник со стороной ${shape.triangle}, вершиной вверх,`
        : `Шестиугольник со стороной ${"hexagon" in shape ? shape.hexagon : 0}`;
    const turns =
      board.cells.length === 1
        ? "он смотрит вверх"
        : `в каждом ряду слева направо они смотрят вверх и вниз по очереди, ${first}`;
    return `${figure} разрезан на ${counted(board.cells.length, smallRu)} в ${inRows}, сверху вниз: ${long}; ${turns}. Соседние маленькие треугольники — те, у которых есть общая сторона.`;
  }
  const k = board.cells.length;
  const of = `из ${k} ${plural(k, "шестиугольника", "шестиугольников", "шестиугольников")}`;
  const even = rows.flatMap((_, r) => (r % 2 === 1 ? [String(r + 1)] : []));
  const figure =
    "triangle" in shape
      ? `Пирамида ${of}, каждый вершиной вверх, в ${inRows}, сверху вниз: ${long}. Каждый шестиугольник выше нижнего ряда опирается на два под ним`
      : "hexagon" in shape
        ? `Большой шестиугольник со стороной ${shape.hexagon} ${of}, каждый вершиной вверх, в ${inRows}, сверху вниз: ${long}`
        : `Соты ${of}, каждый вершиной вверх: ${counted(rows.length, rowRu)} по ${rows[0]}${even.length === 0 ? "" : `; ${even.length === 1 ? "ряд" : "ряды"} ${listRu(even)} ${even.length === 1 ? "сдвинут" : "сдвинуты"} вправо на половину шестиугольника`}`;
  return `${figure}. Соседние шестиугольники — те, у которых есть общая сторона: в одном ряду или в рядах друг под другом.`;
}

function describeRu(s: TrihexScene, tongue: Tongue): string {
  const board = boardOfScene(s);
  const cells = cellsSaid(s, tongue);
  const out = [
    boardRu(s, board),
    "Клетка названа парой (ряд, место): ряды считаются сверху, места — слева, с 1.",
  ];
  const say = (c: TrihexCell) => {
    const held = c.ask
      ? "знак вопроса"
      : c.mark
        ? wordOf(s.mark ?? defaultMark, 1, tongue)
        : c.thing !== undefined
          ? wordOf(c.thing, 1, tongue)
          : c.text;
    const words = [c.fill && colorsRu[c.fill].f, held].filter((v) => v !== undefined);
    return `${placeWords(c.at)} — ${words.join(", в ней ")}`;
  };
  if (cells.length === 0) out.push("Все клетки белые и пустые.");
  else {
    const rest = cells.length < board.cells.length ? " Остальные клетки белые и пустые." : "";
    out.push(`${cells.map(say).join("; ")}.${rest}`);
  }
  if (s.rule === "counts") out.push("Фон клеток с числами серый.");
  const walls = (s.walls ?? []).map(([p, q]) => `${placeWords(p)} и ${placeWords(q)}`);
  if (walls.length > 0)
    out.push(
      `${walls.length === 1 ? "Толстая линия проведена между клетками" : "Толстые линии проведены между клетками:"} ${walls.join("; ")}.`,
    );
  return out.join(" ");
}

/** unitOf is the length of a unit of the lattice in px: as large as fits 560 by 520. */
function unitOf(board: Board): { u: number; x0: number; y0: number; w: number; h: number } {
  const all = board.cells.flatMap((_, i) => cornersOf(board, i));
  const xs = all.map((p) => p.x);
  const ys = all.map((p) => p.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const most = board.lattice === "triangle" ? 84 : 68;
  const u = Math.min(most, 560 / (x1 - x0), 520 / (y1 - y0));
  return { u, x0, y0, w: (x1 - x0) * u, h: (y1 - y0) * u };
}

export const trihex: Kind = {
  kind: "trihex",
  members,
  languages: ["en", "ru"],
  check(scene: Obj, problems: Problems) {
    only(scene, members, "scene", problems);
    const before = problems.length;
    const lattice = oneOf(scene.lattice, lattices, "lattice", problems);
    if (problems.length > before) return;
    const shape = checkShape(lattice, scene.shape, problems);
    if (!shape) return;
    const board = boardOf(lattice, shape);
    if (scene.cells !== undefined) checkCells(scene, board, problems);
    if (scene.walls !== undefined) checkWalls(scene, board, problems);
    if (scene.rule !== undefined) oneOf(scene.rule, rules, "rule", problems);
    if (problems.length > before) return;
    checkRule(scene as unknown as TrihexScene, board, problems);
  },
  draw(scene: Obj, pen: Pen) {
    const typed = scene as unknown as TrihexScene;
    const s = typed.cells ? { ...typed, cells: textsOf(typed, pen.tongue) } : typed;
    const board = boardOfScene(s);
    const { u, x0, y0, w, h } = unitOf(board);
    const at = (p: P): P => ({ x: (p.x - x0) * u, y: (p.y - y0) * u });
    const entries = entriesOf(s, board);
    const counts = s.rule === "counts";
    const sub = pen.sub();
    board.cells.forEach((_, i) => {
      const e = entries[i];
      sub.el("path", {
        class: "cell",
        d: poly(cornersOf(board, i).map((p) => at(p))),
        fill: e?.fill ? colors[e.fill].fill : counts && e?.text !== undefined ? soft : ground,
        stroke: ink,
        "stroke-width": outline,
        "stroke-linejoin": "round",
      });
    });
    const edge = (pair: [P, P]) => {
      const [a, b] = pair.map((p) => at(p)) as [P, P];
      return `M${n(a.x)} ${n(a.y)}L${n(b.x)} ${n(b.y)}`;
    };
    const rim: string[] = [];
    board.cells.forEach((_, i) => {
      for (const p of aroundOf(board, i)) {
        const shared = board.next[i]!.some((j) => {
          const o = board.cells[j]!;
          return Math.hypot(o.x - p.x, o.y - p.y) < 1e-6;
        });
        if (!shared) rim.push(edge(sideOf(board, i, p)));
      }
    });
    sub.el("path", {
      d: rim.join(""),
      fill: "none",
      stroke: ink,
      "stroke-width": 4,
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
    });
    for (const [p, q] of s.walls ?? []) {
      const i = indexOf(board, p[0], p[1]);
      const j = indexOf(board, q[0], q[1]);
      const o = board.cells[j]!;
      sub.el("path", {
        class: "wall",
        d: edge(sideOf(board, i, { x: o.x, y: o.y })),
        stroke: ink,
        "stroke-width": 6.5,
        "stroke-linecap": "round",
      });
    }
    const mark = s.mark ?? defaultMark;
    const thing = board.lattice === "triangle" ? 0.42 * u : 0.62 * u;
    board.cells.forEach((c, i) => {
      const e = entries[i];
      if (!e) return;
      const p = at({ x: c.x, y: c.y });
      if (e.ask) drawThing(sub, { ask: true }, p.x, p.y, thing);
      else if (e.mark) drawThing(sub, mark, p.x, p.y, thing);
      else if (e.thing !== undefined) drawThing(sub, e.thing, p.x, p.y, thing);
      else if (e.text !== undefined) {
        const len = [...e.text].length;
        const size =
          board.lattice === "triangle"
            ? Math.min(0.34 * u, (0.5 * u) / (0.6 * len))
            : Math.min(0.42 * u, (0.78 * u) / (0.6 * len));
        sub.text(
          p.x,
          p.y + (board.lattice === "triangle" ? (c.up ? 0.03 : -0.02) * u : 0),
          e.text,
          {
            size,
            fill: e.fill ? textOn(e.fill) : ink,
          },
        );
      }
    });
    pen.place(sub, margin + 3, margin + 3);
    return { width: w + 2 * margin + 6, height: h + 2 * margin + 6 };
  },
  describe(scene: Obj, tongue: Tongue = english) {
    const s = scene as unknown as TrihexScene;
    if (tongue.lang === "ru") return describeRu(s, tongue);
    const board = boardOfScene(s);
    const rows = board.rows;
    const out: string[] = [];
    const nRows = `${rows.length} row${rows.length === 1 ? "" : "s"}`;
    if (s.lattice === "triangle") {
      const firstUp = firstTurns(board);
      const turns =
        firstUp.every((v) => v) || firstUp.every((v) => !v)
          ? `in each row from the left they point up and down in turn, the first pointing ${firstUp[0] ? "up" : "down"}`
          : `in each row from the left they point up and down in turn, the first pointing up in rows ${listOf(firstUp.flatMap((v, r) => (v ? [String(r + 1)] : [])))} and down in the others`;
      const what =
        "triangle" in s.shape
          ? `A big triangle of side ${s.shape.triangle}, pointing up,`
          : `A hexagon of side ${"hexagon" in s.shape ? s.shape.hexagon : 0}`;
      out.push(
        `${what} cut into ${board.cells.length} small triangles in ${nRows} of ${listOf(rows.map((k) => String(k)))}: ${turns}. Two small triangles touch when they share a side.`,
      );
    } else {
      const counts = listOf(rows.map((k) => String(k)));
      if ("triangle" in s.shape)
        out.push(
          `A pyramid of ${board.cells.length} hexagons in ${nRows}, a point of each at the top: ${counts} from the top. Each hexagon above the bottom row rests on the two below it.`,
        );
      else if ("hexagon" in s.shape)
        out.push(
          `A hexagon of hexagons, side ${s.shape.hexagon}, a point of each at the top: ${board.cells.length} hexagons in ${nRows} of ${counts}.`,
        );
      else
        out.push(
          `A honeycomb of ${board.cells.length} hexagons, a point of each at the top, in ${nRows} of ${board.rows[0]}${shifted(rows.length)}.`,
        );
      out.push(
        "Two hexagons touch when they share a side: the ones beside each other in a row, and those in the rows above and below that overlap it.",
      );
    }
    out.push("Cells are (row, place), counted from 1 at the top, and from the left in each row.");
    const mark = s.mark ?? defaultMark;
    const cells = cellsSaid(s, tongue);
    const say = (c: TrihexCell) => {
      const held = c.ask
        ? "holds ?"
        : c.mark
          ? `holds ${article(wordOf(mark))}`
          : c.thing !== undefined
            ? `holds ${article(wordOf(c.thing))}`
            : c.text !== undefined
              ? `holds ${c.text}`
              : undefined;
      const fill = c.fill ? `is ${colors[c.fill].word}` : undefined;
      return `${placeWords(c.at)} ${[fill, held].filter((v) => v !== undefined).join(" and ")}`;
    };
    if (cells.length === 0) out.push("Every cell is white and empty.");
    else out.push(`${cells.map((c) => say(c)).join("; ")}. Every other cell is white and empty.`);
    if (s.rule === "counts") out.push("The cells with a number have a grey ground.");
    const walls = s.walls ?? [];
    if (walls.length > 0)
      out.push(
        `${walls.length === 1 ? "A thick line stands" : "Thick lines stand"} between ${listOf(walls.map(([p, q]) => `${placeWords(p)} and ${placeWords(q)}`))}.`,
      );
    return out.join(" ");
  },
};
