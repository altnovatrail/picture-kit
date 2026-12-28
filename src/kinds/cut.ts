import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, type Lang, narrowWide, type Tongue } from "../lang.ts";
import { type Pen, textWidth } from "../pen.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems } from "../read.ts";
import { adjective, counted, described, listRu, type Noun, noun, plural } from "../ru.ts";
import { colors, ink, outline, soft } from "../style.ts";
import { n } from "../svg.ts";
import { checkThing, drawThing, nounOf, type Thing, thingKey, wordOf } from "../things.ts";
import { article, capital, listOf } from "../words.ts";
import {
  areaOf,
  type Grid,
  halfNames,
  isConnected,
  neighboursOf,
  type Quarter,
  quarterKey,
  readRows,
  type Shape,
  sameShape,
  shapeOf,
} from "./cut-parts.ts";

/**
 * Cut: a figure on squared paper — whole squares, and halves of squares cut
 * along a diagonal —, things standing in some squares and some squares grey;
 * and a cut of it into parts, a thick line along the grid lines, and along
 * the diagonals of squares when the scene allows them. Beside the figure may
 * stand a piece, the shape every part is to take, or a target figure the
 * parts are to be laid into; below it, the parts drawn apart.
 *
 * `cells`, `parts`, `piece` and `target` are rows from the top, a token for
 * each square from the left: one symbol for a whole square, or two with a
 * diagonal between them — "/" from the square's bottom-left corner to its
 * top-right, "\" from its top-left to its bottom-right — for a square cut
 * along it, the first the half above the diagonal and the second the half
 * below. A figure's symbol is "#" for a square of it and "." for none, so
 * "#/." is the top-left half of a square. A part is a letter from A, "." for
 * no square, and "A/B" a square the cut runs across along its diagonal; a
 * half square of the figure takes one letter. `marks` and `shaded` name a
 * square as [row, column], each from 0 at the top left.
 *
 * The check proves that the parts cover the figure, each one piece, and run
 * along the lines allowed; with `equal`, that every part has one shape, each
 * another turned — "turns" —, or turned or turned over — "flips". The words
 * hold every square, thing and part, so a question that counts the squares
 * reads the count in them.
 */
export type Mark = { at: [number, number]; thing: Thing };
export const lineNames = ["grid", "diagonals"] as const;
export const equalNames = ["turns", "flips"] as const;
export type CutScene = {
  kind: "cut";
  cells: string[];
  marks?: Mark[];
  shaded?: [number, number][];
  lines?: (typeof lineNames)[number];
  parts?: string[];
  labels?: boolean;
  equal?: (typeof equalNames)[number];
  piece?: string[];
  target?: string[];
  apart?: boolean;
};

const most = { rows: 10, cols: 12 };
const mostPiece = { rows: 6, cols: 6 };
const mostMarks = 16;
const letters = "ABCDEFGHIJKLMNOP";
const wide = 616;
/** The size of the titles over the figures and of the letters under the parts, and on a narrow sheet. */
const titleSize = 15;
const narrowTitle = 17;
const widthOn = (narrow: boolean) => (narrow ? narrowWide : wide);
const titleOn = (pen: Pen) => (pen.tongue.narrow ? narrowTitle : titleSize);
const gap = 30;
const captionHigh = 26;
/** The side of a square at most: a small figure is drawn big enough to read. */
const biggest = 56;
/** The tint of a figure with a hole and of its target on a phone's sheet, darker than soft: a hole is a few pixels there. */
const cloth = "#d3deef";
/** The largest square of a figure that is a small option: its cut stays bold beside its squares. */
const biggestSmall = 24;

// --- the figure as numbers --------------------------------------------------------------------

/** figureOf reads a scene's figure: its rows and the quarters of its squares. */
export function figureOf(s: CutScene): { grid: Grid; shape: Shape } {
  const grid = readRows(s.cells, "cells", "#.", most, [])!;
  return { grid, shape: shapeOf(grid, (x) => x === "#") };
}

/** gridOf reads rows the check has passed. */
export const gridOf = (rows: readonly string[], symbols: string): Grid =>
  readRows(rows, "rows", symbols, { rows: 99, cols: 99 }, [])!;

/** partsOf reads a scene's cut: the part's letter of each quarter of the figure, by its key. */
export function partsOf(s: CutScene): Map<string, string> {
  const out = new Map<string, string>();
  if (!s.parts) return out;
  const parts = gridOf(s.parts, `.${letters}`);
  const { shape } = figureOf(s);
  for (const q of shape) {
    const cell = parts.at[q[0]]![q[1]]!;
    // A half square of the figure takes the one letter of its token, whichever half that names.
    out.set(quarterKey(q), cell[q[2]] === "." ? cell.find((x) => x !== ".")! : cell[q[2]]!);
  }
  return out;
}

/** partShapes lists each part's quarters, A first. */
export function partShapes(s: CutScene): Shape[] {
  const owner = partsOf(s);
  const out: Shape[] = [];
  for (const q of figureOf(s).shape) {
    const k = letters.indexOf(owner.get(quarterKey(q))!);
    if (!out[k]) out[k] = [];
    out[k].push(q);
  }
  return out;
}

/** marksIn counts the marks a shape's squares hold, by kind: each thing by its key, and "grey" for a grey square. */
export function marksIn(s: CutScene, shape: Shape): Map<string, number> {
  const out = new Map<string, number>();
  const cells = new Set(shape.map((q) => `${q[0]},${q[1]}`));
  const add = (key: string) => out.set(key, (out.get(key) ?? 0) + 1);
  for (const m of s.marks ?? []) if (cells.has(`${m.at[0]},${m.at[1]}`)) add(thingKey(m.thing));
  for (const at of s.shaded ?? []) if (cells.has(`${at[0]},${at[1]}`)) add("grey");
  return out;
}

/** sameMarks tells whether two shapes hold the same marks, as many of each kind. */
export function sameMarks(s: CutScene, a: Shape, b: Shape): boolean {
  const x = marksIn(s, a);
  const y = marksIn(s, b);
  return x.size === y.size && [...x].every(([k, v]) => y.get(k) === v);
}

/** bordering lists, for each part, the parts that share a side with it, A first. */
export function bordering(s: CutScene): Set<number>[] {
  const owner = partsOf(s);
  const shapes = partShapes(s);
  return shapes.map((shape, k) => {
    const out = new Set<number>();
    for (const q of shape)
      for (const m of neighboursOf(q)) {
        const other = owner.get(quarterKey(m));
        if (other !== undefined && letters.indexOf(other) !== k) out.add(letters.indexOf(other));
      }
    return out;
  });
}

// --- the check --------------------------------------------------------------------------------

function checkAt(value: unknown, path: string, grid: Grid, problems: Problems): string | undefined {
  if (!Array.isArray(value) || value.length !== 2) {
    problems.push(`${path}: must be a square as [row, column], from 0 at the top left`);
    return undefined;
  }
  const before = problems.length;
  const r = int(value[0], `${path}[0]`, problems, 0, grid.rows - 1);
  const c = int(value[1], `${path}[1]`, problems, 0, grid.cols - 1);
  if (problems.length > before) return undefined;
  const cell = grid.at[r]![c]!;
  if (cell.some((x) => x !== "#")) {
    problems.push(`${path}: [${r}, ${c}] is not a whole square of the figure`);
    return undefined;
  }
  return `${r},${c}`;
}

function checkMarks(s: Obj, grid: Grid, problems: Problems): Set<string> {
  const taken = new Set<string>();
  if (s.marks !== undefined)
    list(s.marks, "marks", problems, 1, mostMarks).forEach((m, i) => {
      const path = `marks[${i}]`;
      if (!isObj(m)) {
        problems.push(
          `${path}: must be a square and its thing, as {"at": [0, 1], "thing": "nature.star"}`,
        );
        return;
      }
      only(m, ["at", "thing"], path, problems, "a mark");
      checkThing(m.thing, `${path}.thing`, problems);
      const at = checkAt(m.at, `${path}.at`, grid, problems);
      if (at === undefined) return;
      if (taken.has(at))
        problems.push(`${path}.at: [${at.replace(",", ", ")}] holds a thing already`);
      taken.add(at);
    });
  if (s.shaded !== undefined) {
    const grey = new Set<string>();
    list(s.shaded, "shaded", problems, 1, grid.rows * grid.cols).forEach((v, i) => {
      const at = checkAt(v, `shaded[${i}]`, grid, problems);
      if (at === undefined) return;
      if (grey.has(at)) problems.push(`shaded[${i}]: [${at.replace(",", ", ")}] is listed already`);
      grey.add(at);
      taken.add(at);
    });
  }
  return taken;
}

function checkParts(s: Obj, grid: Grid, marked: Set<string>, problems: Problems): void {
  if (s.parts === undefined) {
    for (const m of ["labels", "equal", "apart"])
      if (s[m] !== undefined) problems.push(`${m}: is about the parts, and the scene draws none`);
    return;
  }
  const parts = readRows(s.parts, "parts", `.${letters}`, most, problems);
  if (!parts) return;
  if (parts.rows !== grid.rows || parts.cols !== grid.cols) {
    problems.push(`parts: must hold ${grid.rows} rows of ${grid.cols} squares, as the cells do`);
    return;
  }
  const before = problems.length;
  const diagonals = s.lines === "diagonals";
  grid.at.forEach((row, r) => {
    row.forEach((cell, c) => {
      const part = parts.at[r]![c]!;
      const path = `parts[${r}]: the square ${c + 1} from the left`;
      const inFigure = cell.filter((x) => x === "#").length;
      const named = new Set(part.filter((x, q) => cell[q] === "#" && x !== "."));
      if (inFigure === 0) {
        if (part.some((x) => x !== "."))
          problems.push(`${path} is no square of the figure; write "."`);
        return;
      }
      if (inFigure === 2) {
        if (new Set(part.filter((x) => x !== ".")).size !== 1)
          problems.push(`${path} is half a square, and takes one letter`);
        return;
      }
      if (named.size === 0 || part.includes("."))
        problems.push(`${path} is a square of the figure, and takes a letter`);
      else if (named.size === 2) {
        if (!diagonals)
          problems.push(`${path} is cut along a diagonal; allow it with "lines": "diagonals"`);
        if (marked.has(`${r},${c}`))
          problems.push(`${path} holds a thing or is grey, and the cut runs across it`);
      }
    });
  });
  if (problems.length > before) return;
  const scene = s as unknown as CutScene;
  const shapes = partShapes(scene);
  // A letter left out leaves a hole in the list of parts.
  const missing = [...shapes.keys()].find((k) => !shapes[k]);
  if (missing !== undefined) {
    problems.push(`parts: the letters run from A with none left out, and ${letters[missing]} is`);
    return;
  }
  if (shapes.length < 2) problems.push("parts: the cut makes two parts or more");
  shapes.forEach((shape, k) => {
    if (!isConnected(shape))
      problems.push(`parts: part ${letters[k]} falls apart in two pieces or more`);
  });
  if (problems.length > before) return;
  checkClaims(s, scene, shapes, marked, problems);
}

/** checkClaims holds the parts to what the scene says of them: their letters, equal shapes, a piece. */
function checkClaims(
  s: Obj,
  scene: CutScene,
  shapes: Shape[],
  marked: Set<string>,
  problems: Problems,
): void {
  if (s.labels !== undefined && typeof s.labels !== "boolean")
    problems.push("labels: must be true or false");
  if (s.labels === true)
    shapes.forEach((shape, k) => {
      if (labelCell(shape, marked) === undefined)
        problems.push(
          `labels: part ${letters[k]} has no whole square free of things for its letter`,
        );
    });
  if (s.apart !== undefined && typeof s.apart !== "boolean")
    problems.push("apart: must be true or false");
  if (s.equal !== undefined) {
    const before = problems.length;
    const equal = oneOf(s.equal, equalNames, "equal", problems);
    if (problems.length > before) return;
    const odd = shapes.findIndex((p) => !sameShape(p, shapes[0]!, equal === "flips"));
    if (odd > 0)
      problems.push(
        `equal: part ${letters[odd]} is not part A ${equal === "flips" ? "turned or turned over" : "turned"}`,
      );
  }
  if (scene.piece && s.equal !== undefined) {
    const piece = shapeOf(gridOf(scene.piece, "#."), (x) => x === "#");
    if (!sameShape(shapes[0]!, piece, s.equal === "flips"))
      problems.push("equal: the parts do not take the shape of the piece");
  }
}

function checkShape(
  value: unknown,
  path: string,
  sizes: typeof most,
  problems: Problems,
): Shape | undefined {
  const grid = readRows(value, path, "#.", sizes, problems);
  if (!grid) return undefined;
  const shape = shapeOf(grid, (x) => x === "#");
  if (shape.length === 0) problems.push(`${path}: holds no square; "#" is a square`);
  else if (!isConnected(shape))
    problems.push(`${path}: must be one piece, its squares joined along their sides`);
  return shape;
}

function check(s: Obj, problems: Problems): void {
  const figure = checkShape(s.cells, "cells", most, problems);
  if (s.lines !== undefined) oneOf(s.lines, lineNames, "lines", problems);
  const piece =
    s.piece === undefined ? undefined : checkShape(s.piece, "piece", mostPiece, problems);
  const target =
    s.target === undefined ? undefined : checkShape(s.target, "target", most, problems);
  if (!figure || problems.length > 0) return;
  const grid = readRows(s.cells, "cells", "#.", most, problems)!;
  if (target && target.length !== figure.length)
    problems.push(
      `target: must have the area of the figure, ${areaOf(figure)} squares; it has ${areaOf(target)}`,
    );
  if (piece && figure.length % piece.length !== 0)
    problems.push(
      `piece: its area, ${areaOf(piece)} squares, does not divide the figure's, ${areaOf(figure)}`,
    );
  const marked = checkMarks(s, grid, problems);
  if (problems.length > 0) return;
  checkParts(s, grid, marked, problems);
}

// --- words ------------------------------------------------------------------------------------

/** runs says numbers in runs: "1 to 3, 5 and 7". */
function runs(ns: readonly number[]): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < ns.length) {
    let j = i;
    while (j + 1 < ns.length && ns[j + 1] === ns[j]! + 1) j++;
    if (j >= i + 2) out.push(`${ns[i]} to ${ns[j]}`);
    else for (let k = i; k <= j; k++) out.push(String(ns[k]));
    i = j + 1;
  }
  return out;
}

/** sayRows says a shape's squares row by row from the top, whole squares by their columns, halves by their corner. */
export function sayRows(shape: Shape): string {
  const rows = [...new Set(shape.map((q) => q[0]))].sort((a, b) => a - b);
  return rows
    .map((r) => {
      const cells = new Map<number, number[]>();
      for (const q of shape) if (q[0] === r) cells.set(q[1], [...(cells.get(q[1]) ?? []), q[2]]);
      const columns = [...cells.keys()].sort((a, b) => a - b);
      const isWhole = (c: number) => cells.get(c)!.length === 4;
      const half = (c: number) =>
        `the ${halfNames[[...cells.get(c)!].sort((a, b) => a - b).join(",")]} half of column ${c + 1}`;
      const whole = columns.filter((c) => isWhole(c)).map((c) => c + 1);
      if (whole.length === columns.length)
        return `row ${r + 1}: ${whole.length === 1 ? "column" : "columns"} ${listOf(runs(whole))}`;
      // With halves in the row, the squares are said from the left, whole ones in runs.
      const items: string[] = [];
      let run: number[] = [];
      const flush = () => {
        if (run.length > 0)
          items.push(`${run.length === 1 ? "column" : "columns"} ${listOf(runs(run))}`);
        run = [];
      };
      for (const c of columns) {
        if (isWhole(c)) run.push(c + 1);
        else {
          flush();
          items.push(half(c));
        }
      }
      flush();
      return `row ${r + 1}: ${listOf(items)}`;
    })
    .join("; ");
}

/** sayArea says an area: "12 squares", "10 whole squares and 2 halves". */
export function sayArea(shape: Shape): string {
  const counts = new Map<string, number>();
  for (const q of shape) counts.set(`${q[0]},${q[1]}`, (counts.get(`${q[0]},${q[1]}`) ?? 0) + 1);
  const whole = [...counts.values()].filter((v) => v === 4).length;
  const half = counts.size - whole;
  const squares = `${whole} ${whole === 1 ? "square" : "squares"}`;
  if (half === 0) return squares;
  return `${whole === 0 ? "" : `${whole} whole ${whole === 1 ? "square" : "squares"} and `}${half} ${half === 1 ? "half square" : "half squares"}`;
}

/** rectangleOf gives a shape's rows and columns when it is a whole rectangle. */
function rectangleOf(shape: Shape): [number, number] | undefined {
  const rows = new Set(shape.map((q) => q[0])).size;
  const cols = new Set(shape.map((q) => q[1])).size;
  return rows * cols * 4 === shape.length ? [rows, cols] : undefined;
}

const rowsOf = (rows: number) => `${rows} ${rows === 1 ? "row" : "rows"}`;

/** sayBlock says a piece or the target: a rectangle by its rows, any other shape row by row. */
function sayBlock(shape: Shape): string {
  const box = rectangleOf(shape);
  return box
    ? `: a rectangle of ${sayArea(shape)}, ${rowsOf(box[0])} of ${box[1]}`
    : ` of ${sayArea(shape)}: ${sayRows(shape)}`;
}

function describe(s: CutScene, narrow: boolean): string {
  const { grid, shape } = figureOf(s);
  const box = rectangleOf(shape);
  const out = [
    box
      ? `A rectangle on squared paper of ${sayArea(shape)}, ${rowsOf(box[0])} of ${box[1]}, its rows and columns counted from the top left.`
      : `A figure on squared paper of ${sayArea(shape)}, in ${rowsOf(grid.rows)} and ${grid.cols} ${grid.cols === 1 ? "column" : "columns"} of squares counted from the top left: ${sayRows(shape)}.`,
    s.lines === "diagonals"
      ? "Cuts may run along the grid lines and along the diagonals of the squares, drawn dashed."
      : "Cuts may run along the grid lines.",
  ];
  const at = (a: readonly [number, number]) => `row ${a[0] + 1}, column ${a[1] + 1}`;
  const places = (all: readonly (readonly [number, number])[]) =>
    all.length === 1
      ? at(all[0]!)
      : `${all
          .slice(0, -1)
          .map((p) => at(p))
          .join("; ")}; and ${at(all[all.length - 1]!)}`;
  const things = new Map<string, Mark[]>();
  for (const m of s.marks ?? [])
    things.set(thingKey(m.thing), [...(things.get(thingKey(m.thing)) ?? []), m]);
  for (const marks of things.values()) {
    const thing = marks[0]!.thing;
    out.push(
      marks.length === 1
        ? `${capital(article(wordOf(thing)))} stands in ${at(marks[0]!.at)}.`
        : `${capital(wordOf(thing, marks.length))} stand in ${places(marks.map((m) => m.at))}.`,
    );
  }
  if (s.shaded)
    out.push(
      s.shaded.length === 1
        ? `The square in ${at(s.shaded[0]!)} is grey.`
        : `The grey squares are in ${places(s.shaded)}.`,
    );
  if (s.parts) {
    const shapes = partShapes(s);
    out.push(
      `A thick line cuts the figure into ${shapes.length} parts, A ${shapes.length === 2 ? "and" : "to"} ${letters[shapes.length - 1]}.`,
      ...shapes.map((p, k) => `Part ${letters[k]}: ${sayRows(p)}.`),
    );
    if (s.labels) out.push("Each part carries its letter.");
    if (s.equal)
      out.push(
        `The parts are all one shape and size: each is part A ${s.equal === "flips" ? "turned, or turned over" : "turned"}.`,
      );
  }
  const side = layoutOf(s, narrow).beside ? "Beside it" : "Below it";
  if (s.piece) {
    const piece = shapeOf(gridOf(s.piece, "#."), (x) => x === "#");
    out.push(`${side}, a piece${sayBlock(piece)}.`);
  }
  if (s.target) {
    const target = shapeOf(gridOf(s.target, "#."), (x) => x === "#");
    out.push(`${side}, the target figure${sayBlock(target)}.`);
  }
  if (s.apart)
    out.push(
      `Below, the parts are drawn apart, A ${partShapes(s).length === 2 ? "and" : "to"} ${letters[partShapes(s).length - 1]} from the left, each as it lies in the figure.`,
    );
  return out.join(" ");
}

// --- words in Russian ------------------------------------------------------------------------

const rowRu = noun("m", "ряд", "ряда", "рядов", "ряды");
const columnRu = noun("m", "столбец", "столбца", "столбцов", "столбцы");
const squareRu = noun("f", "клетка", "клетки", "клеток", "клетки");
const halfRu = noun("f", "половинка", "половинки", "половинок", "половинки");
const partRu = noun("f", "часть", "части", "частей", "части");
const wholeRu = adjective("целый");

/** The halves of a square in Russian, by the corner each keeps. */
const halvesRu: Readonly<Record<string, string>> = {
  "0,3": "верхняя левая",
  "0,1": "верхняя правая",
  "1,2": "нижняя правая",
  "2,3": "нижняя левая",
};

/** genitiveRu says a number in the genitive, as after "из": "1 ряда", "3 рядов". */
const genitiveRu = (k: number, w: Noun) => `${k} ${plural(k, w.few, w.many, w.many)}`;

/** eachRu says a number of squares after "по": "по 1 клетке", "по 3 клетки", "по 5 клеток". */
const eachRu = (k: number) => `по ${k} ${plural(k, "клетке", "клетки", "клеток")}`;

/** runsRu says numbers in runs: "с 1 по 3, 5 и 7". */
function runsRu(ns: readonly number[]): string[] {
  return runs(ns).map((r) => r.replace(/^(\d+) to (\d+)$/, "с $1 по $2"));
}

const columnsRu = (cols: readonly number[]) =>
  `${cols.length === 1 ? "столбец" : "столбцы"} ${listRu(runsRu(cols))}`;

/** sayRowsRu says a shape's squares row by row, as sayRows does, in Russian. */
export function sayRowsRu(shape: Shape): string {
  const rows = [...new Set(shape.map((q) => q[0]))].sort((a, b) => a - b);
  return rows
    .map((r) => {
      const cells = new Map<number, number[]>();
      for (const q of shape) if (q[0] === r) cells.set(q[1], [...(cells.get(q[1]) ?? []), q[2]]);
      const columns = [...cells.keys()].sort((a, b) => a - b);
      const isWhole = (c: number) => cells.get(c)!.length === 4;
      const items: string[] = [];
      let run: number[] = [];
      const flush = () => {
        if (run.length > 0) items.push(columnsRu(run));
        run = [];
      };
      for (const c of columns) {
        if (isWhole(c)) run.push(c + 1);
        else {
          flush();
          const corner = [...cells.get(c)!].sort((a, b) => a - b).join(",");
          items.push(`${halvesRu[corner]} половинка клетки в столбце ${c + 1}`);
        }
      }
      flush();
      return `ряд ${r + 1}: ${listRu(items)}`;
    })
    .join("; ");
}

/** sayAreaRu says an area: "12 клеток", "10 целых клеток и 2 половинки клеток". */
export function sayAreaRu(shape: Shape): string {
  const counts = new Map<string, number>();
  for (const q of shape) counts.set(`${q[0]},${q[1]}`, (counts.get(`${q[0]},${q[1]}`) ?? 0) + 1);
  const whole = [...counts.values()].filter((v) => v === 4).length;
  const half = counts.size - whole;
  if (half === 0) return counted(whole, squareRu);
  const halves = `${counted(half, halfRu)} ${half === 1 ? "клетки" : "клеток"}`;
  return whole === 0 ? halves : `${described(wholeRu, squareRu, whole)} и ${halves}`;
}

/** sayBlockRu says a piece or the target, as sayBlock does, in Russian. */
function sayBlockRu(shape: Shape): string {
  const box = rectangleOf(shape);
  return box
    ? `: прямоугольник площадью ${sayAreaRu(shape)}, ${counted(box[0], rowRu)} ${eachRu(box[1])}`
    : ` площадью ${sayAreaRu(shape)}: ${sayRowsRu(shape)}`;
}

/** partsRu names the parts by their letters: "A и B", "от A до C". */
const partsRu = (k: number) => (k === 2 ? "A и B" : `от A до ${letters[k - 1]}`);

const upper = (words: string) => `${words[0]!.toUpperCase()}${words.slice(1)}`;

function describeRu(s: CutScene, narrow: boolean): string {
  const { grid, shape } = figureOf(s);
  const box = rectangleOf(shape);
  const out = [
    box
      ? `Прямоугольник на клетчатой бумаге площадью ${sayAreaRu(shape)}, ${counted(box[0], rowRu)} ${eachRu(box[1])}, ряды и столбцы считаются от левого верхнего угла.`
      : `Фигура на клетчатой бумаге площадью ${sayAreaRu(shape)}, в сетке из ${genitiveRu(grid.rows, rowRu)} и ${genitiveRu(grid.cols, columnRu)}, считая от левого верхнего угла: ${sayRowsRu(shape)}.`,
    s.lines === "diagonals"
      ? "Резать можно по линиям сетки и по диагоналям клеток, они нарисованы пунктиром."
      : "Резать можно по линиям сетки.",
  ];
  const at = (a: readonly [number, number]) => `в ряду ${a[0] + 1}, столбце ${a[1] + 1}`;
  const places = (all: readonly (readonly [number, number])[]) =>
    all.length === 1
      ? at(all[0]!)
      : `${all
          .slice(0, -1)
          .map((p) => at(p))
          .join("; ")} и ${at(all[all.length - 1]!)}`;
  const things = new Map<string, Mark[]>();
  for (const m of s.marks ?? [])
    things.set(thingKey(m.thing), [...(things.get(thingKey(m.thing)) ?? []), m]);
  for (const marks of things.values()) {
    const word = nounOf(marks[0]!.thing);
    out.push(
      `${upper(marks.length === 1 ? word.one : word.pl)} — ${places(marks.map((m) => m.at))}.`,
    );
  }
  if (s.shaded)
    out.push(
      s.shaded.length === 1
        ? `Клетка ${at(s.shaded[0]!)} серая.`
        : `Серые клетки — ${places(s.shaded)}.`,
    );
  if (s.parts) {
    const shapes = partShapes(s);
    out.push(
      `Толстая линия разрезает фигуру на ${counted(shapes.length, partRu)}, ${partsRu(shapes.length)}.`,
      ...shapes.map((p, k) => `Часть ${letters[k]}: ${sayRowsRu(p)}.`),
    );
    if (s.labels) out.push("На каждой части — её буква.");
    if (s.equal)
      out.push(
        `Все части одной формы и размера: каждая — это часть A, ${s.equal === "flips" ? "повёрнутая или перевёрнутая" : "повёрнутая"}.`,
      );
  }
  const side = layoutOf(s, narrow).beside ? "Рядом" : box ? "Под ним" : "Под ней";
  if (s.piece) {
    const piece = shapeOf(gridOf(s.piece, "#."), (x) => x === "#");
    out.push(`${side} — часть${sayBlockRu(piece)}.`);
  }
  if (s.target) {
    const target = shapeOf(gridOf(s.target, "#."), (x) => x === "#");
    out.push(`${side} — фигура-цель${sayBlockRu(target)}.`);
  }
  if (s.apart)
    out.push(
      `Ниже части нарисованы по отдельности, ${partsRu(partShapes(s).length)} слева направо, каждая так, как лежит в фигуре.`,
    );
  return out.join(" ");
}

// --- the drawing ------------------------------------------------------------------------------

type Block = { title?: string; shape: Shape; rows: number; cols: number };

/** The titles over the figure, the piece and the target, in each language. */
const titles = {
  en: { figure: "Figure", piece: "Piece", target: "Target" },
  ru: { figure: "Фигура", piece: "Часть", target: "Цель" },
} as const;

function blocksOf(s: CutScene, lang: Lang = "en"): Block[] {
  const out: Block[] = [];
  for (const [title, rows] of [
    [titles[lang].piece, s.piece],
    [titles[lang].target, s.target],
  ] as const)
    if (rows) {
      const grid = gridOf(rows, "#.");
      out.push({ title, shape: shapeOf(grid, (x) => x === "#"), rows: grid.rows, cols: grid.cols });
    }
  return out;
}

type Layout = { cell: number; beside: boolean };

function layoutOf(s: CutScene, narrow: boolean, most = biggest): Layout {
  const wide = widthOn(narrow);
  const { grid } = figureOf(s);
  const others = blocksOf(s);
  const cols = grid.cols + others.reduce((a, b) => a + b.cols, 0);
  const tall = Math.max(grid.rows, ...others.map((b) => b.rows));
  const side = Math.min(
    biggest,
    Math.floor((wide - others.length * gap) / cols),
    Math.floor(400 / tall),
  );
  // Whether they stand beside the figure is the same at every most: the words say it, not knowing most.
  if (others.length === 0 || side >= 26) return { cell: Math.min(most, side), beside: true };
  const widest = Math.max(grid.cols, ...others.map((b) => b.cols));
  return {
    cell: Math.min(most, Math.floor(wide / widest), Math.floor(400 / grid.rows)),
    beside: false,
  };
}

const corner = (x: number, y: number, s: number, k: number) =>
  [
    { x, y },
    { x: x + s, y },
    { x: x + s, y: y + s },
    { x, y: y + s },
  ][k % 4]!;

/** sideOf is the segment a quarter shares with its neighbour m: half a diagonal, or a side of its square. */
function sideOf(q: Quarter, m: Quarter, x: number, y: number, s: number): string {
  const ox = x + q[1] * s;
  const oy = y + q[0] * s;
  if (m[0] === q[0] && m[1] === q[1]) {
    const k = m[2] === (q[2] + 1) % 4 ? q[2] + 1 : q[2];
    const a = corner(ox, oy, s, k);
    return `M${n(ox + s / 2)} ${n(oy + s / 2)}L${n(a.x)} ${n(a.y)}`;
  }
  const a = corner(ox, oy, s, q[2]);
  const b = corner(ox, oy, s, q[2] + 1);
  return `M${n(a.x)} ${n(a.y)}L${n(b.x)} ${n(b.y)}`;
}

/** squaresOf lists the squares of a shape, each with the quarters of it the shape holds. */
function squaresOf(shape: Shape): [number, number, number[]][] {
  const by = new Map<string, [number, number, number[]]>();
  for (const q of shape) {
    const key = `${q[0]},${q[1]}`;
    if (!by.has(key)) by.set(key, [q[0], q[1], []]);
    by.get(key)![2].push(q[2]);
  }
  return [...by.values()];
}

/** fillShape fills the squares and halves of a shape at x, y, a colour each square by `fill`. */
function fillShape(
  pen: Pen,
  shape: Shape,
  x: number,
  y: number,
  s: number,
  fill: (r: number, c: number) => string,
): void {
  for (const [r, c, quarters] of squaresOf(shape)) {
    const ox = x + c * s;
    const oy = y + r * s;
    const keep = new Set(quarters);
    // A whole square is its four corners; a half, the three corners its two quarters touch.
    const points = [0, 1, 2, 3]
      .filter((k) => keep.has(k) || keep.has((k + 3) % 4))
      .map((k) => corner(ox, oy, s, k));
    pen.el("path", {
      d: `${points.map((p, i) => `${i === 0 ? "M" : "L"}${n(p.x)} ${n(p.y)}`).join("")}Z`,
      fill: fill(r, c),
      class: keep.size === 4 ? "square" : "half",
    });
  }
}

/**
 * lines draws the lines of a shape at x, y: each side between two of its
 * squares thin, each side between two parts the cut, each side it has no
 * square beyond its outline.
 */
function lines(
  pen: Pen,
  shape: Shape,
  x: number,
  y: number,
  s: number,
  owner?: Map<string, string>,
): void {
  const inside = new Set(shape.map((q) => quarterKey(q)));
  const grid: string[] = [];
  const cut: string[] = [];
  const edge: string[] = [];
  for (const q of shape)
    for (const m of neighboursOf(q)) {
      const k = quarterKey(m);
      if (!inside.has(k)) edge.push(sideOf(q, m, x, y, s));
      else if (quarterKey(q) < k) {
        const apart = owner !== undefined && owner.get(quarterKey(q)) !== owner.get(k);
        if (apart) cut.push(sideOf(q, m, x, y, s));
        else if (m[0] !== q[0] || m[1] !== q[1]) grid.push(sideOf(q, m, x, y, s));
      }
    }
  const round = { fill: "none", "stroke-linecap": "round", "stroke-linejoin": "round" } as const;
  if (grid.length > 0)
    pen.el("path", { d: grid.join(""), stroke: colors.gray.dark, "stroke-width": 1.2, ...round });
  if (cut.length > 0)
    pen.el("path", { d: cut.join(""), stroke: ink, "stroke-width": 4.5, class: "cut", ...round });
  pen.el("path", { d: edge.join(""), stroke: ink, "stroke-width": outline, ...round });
}

/** diagonals draws both diagonals of every whole square of a shape, dashed: the lines a cut may take. */
function diagonals(pen: Pen, shape: Shape, x: number, y: number, s: number): void {
  const d = squaresOf(shape)
    .filter(([, , q]) => q.length === 4)
    .map(([r, c]) => {
      const ox = x + c * s;
      const oy = y + r * s;
      return `M${n(ox)} ${n(oy)}L${n(ox + s)} ${n(oy + s)}M${n(ox + s)} ${n(oy)}L${n(ox)} ${n(oy + s)}`;
    })
    .join("");
  pen.el("path", {
    d,
    stroke: colors.gray.dark,
    "stroke-width": 1,
    "stroke-dasharray": "3 4",
    fill: "none",
  });
}

/** labelCell is the square a part's letter stands in: its first whole square free of things. */
function labelCell(shape: Shape, marked: ReadonlySet<string>): [number, number] | undefined {
  const square = squaresOf(shape).find(([r, c, q]) => q.length === 4 && !marked.has(`${r},${c}`));
  return square ? [square[0], square[1]] : undefined;
}

/** holed tells whether a figure has a square with none of it that the figure closes in on every side. */
export function holed(grid: Grid): boolean {
  const empty = (r: number, c: number) => grid.at[r]?.[c]?.includes(".") === true;
  const out = new Set<string>();
  const reach = (r: number, c: number) => {
    if (!empty(r, c) || out.has(`${r},${c}`)) return;
    out.add(`${r},${c}`);
    reach(r - 1, c);
    reach(r + 1, c);
    reach(r, c - 1);
    reach(r, c + 1);
  };
  grid.at.forEach((row, r) => {
    row.forEach((_, c) => {
      if (r === 0 || c === 0 || r === grid.rows - 1 || c === grid.cols - 1) reach(r, c);
    });
  });
  return grid.at.some((row, r) => row.some((_, c) => empty(r, c) && !out.has(`${r},${c}`)));
}

function drawFigure(pen: Pen, s: CutScene, x: number, y: number, size: number): void {
  const { grid, shape } = figureOf(s);
  // On a phone's sheet the squares are small, and a white hole in a white figure reads as one more part.
  const plain = pen.tongue.phone && holed(grid) ? cloth : "#ffffff";
  const grey = new Set((s.shaded ?? []).map((a) => `${a[0]},${a[1]}`));
  fillShape(pen, shape, x, y, size, (r, c) => (grey.has(`${r},${c}`) ? colors.gray.fill : plain));
  if (s.lines === "diagonals") diagonals(pen, shape, x, y, size);
  lines(pen, shape, x, y, size, s.parts ? partsOf(s) : undefined);
  for (const m of s.marks ?? []) {
    pen.add('<g class="mark">');
    drawThing(pen, m.thing, x + (m.at[1] + 0.5) * size, y + (m.at[0] + 0.5) * size, size * 0.66);
    pen.add("</g>");
  }
  if (s.labels) {
    const marked = new Set([...(s.marks ?? []).map((m) => `${m.at[0]},${m.at[1]}`), ...grey]);
    partShapes(s).forEach((p, k) => {
      const [r, c] = labelCell(p, marked)!;
      pen.add('<g class="label">');
      pen.text(x + (c + 0.5) * size, y + (r + 0.5) * size, letters[k]!, {
        size: Math.max(14, size * 0.46),
        fill: colors.blue.dark,
      });
      pen.add("</g>");
    });
  }
}

function drawBlock(pen: Pen, b: Block, x: number, y: number, size: number, tint = soft): void {
  pen.text(x, y + 9, b.title!, { size: titleOn(pen), weight: 600, anchor: "start" });
  const top = y + captionHigh;
  fillShape(pen, b.shape, x, top, size, () => tint);
  lines(pen, b.shape, x, top, size);
}

/** drawApart draws the parts apart in rows no wider than the picture, each with its letter under it; it gives the height. */
function drawApart(
  pen: Pen,
  s: CutScene,
  x0: number,
  y0: number,
  size: number,
  room: number,
): number {
  const shapes = partShapes(s).map((p) => {
    const r0 = Math.min(...p.map((q) => q[0]));
    const c0 = Math.min(...p.map((q) => q[1]));
    const moved = p.map((q): Quarter => [q[0] - r0, q[1] - c0, q[2]]);
    return {
      shape: moved,
      rows: Math.max(...moved.map((q) => q[0])) + 1,
      cols: Math.max(...moved.map((q) => q[1])) + 1,
    };
  });
  let x = x0;
  let y = y0;
  let line = 0;
  for (const [k, p] of shapes.entries()) {
    if (x > x0 && x + p.cols * size > x0 + room) {
      x = x0;
      y += line + 34;
      line = 0;
    }
    pen.add('<g class="apart">');
    fillShape(pen, p.shape, x, y, size, () => soft);
    lines(pen, p.shape, x, y, size);
    pen.add("</g>");
    pen.text(x + (p.cols * size) / 2, y + p.rows * size + 14, letters[k]!, {
      size: titleOn(pen),
      weight: 700,
    });
    x += p.cols * size + gap;
    line = Math.max(line, p.rows * size);
  }
  return y + line + 26 - y0;
}

function drawScene(s: CutScene, pen: Pen): { width: number; height: number } {
  const lang = pen.tongue.lang;
  const { narrow } = pen.tongue;
  const wide = widthOn(narrow);
  const l = layoutOf(s, narrow, pen.small ? biggestSmall : biggest);
  const { grid } = figureOf(s);
  const size = l.cell;
  const others = blocksOf(s, lang);
  const titled = others.length > 0;
  /** across is how wide a figure and its title are: on a narrow sheet a title may be the wider. */
  const across = (cols: number, title?: string) =>
    Math.max(cols * size, narrow && title ? textWidth(title, titleOn(pen)) : 0);
  const own = titled && l.beside ? titles[lang].figure : undefined;
  const top = margin + (titled && l.beside ? captionHigh : 0);
  if (titled && l.beside)
    pen.text(margin, margin + 9, titles[lang].figure, {
      size: titleOn(pen),
      weight: 600,
      anchor: "start",
    });
  const tint = pen.tongue.phone && holed(grid) ? cloth : soft;
  drawFigure(pen, s, margin, top, size);
  let width = across(grid.cols, own);
  let bottom = top + grid.rows * size;
  let x = margin + width + gap;
  for (const b of others) {
    if (l.beside) {
      drawBlock(pen, b, x, margin, size, tint);
      x += across(b.cols, b.title) + gap;
      width = x - gap - margin;
      bottom = Math.max(bottom, margin + captionHigh + b.rows * size);
    } else {
      drawBlock(pen, b, margin, bottom + 18, size, tint);
      bottom += 18 + captionHigh + b.rows * size;
      width = Math.max(width, across(b.cols, b.title));
    }
  }
  if (s.apart) {
    bottom += 30 + drawApart(pen, s, margin, bottom + 30, size, wide);
    width = Math.max(width, widestApart(s, size, wide));
  }
  return { width: width + 2 * margin, height: bottom + margin + outline };
}

/** widestApart is how wide the rows of the parts drawn apart are. */
function widestApart(s: CutScene, size: number, room: number): number {
  let x = 0;
  let widest = 0;
  for (const p of partShapes(s)) {
    const cols = Math.max(...p.map((q) => q[1])) - Math.min(...p.map((q) => q[1])) + 1;
    if (x > 0 && x + cols * size > room) x = 0;
    x += cols * size;
    widest = Math.max(widest, x);
    x += gap;
  }
  return widest;
}

// --- the kind ---------------------------------------------------------------------------------

export const cut: Kind = {
  kind: "cut",
  languages: ["en", "ru"],
  members: [
    "kind",
    "cells",
    "marks",
    "shaded",
    "lines",
    "parts",
    "labels",
    "equal",
    "piece",
    "target",
    "apart",
  ],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    check(scene, problems);
  },
  draw(scene: Obj, pen: Pen) {
    return drawScene(scene as unknown as CutScene, pen);
  },
  describe(scene: Obj, tongue: Tongue = english) {
    const s = scene as unknown as CutScene;
    return tongue.lang === "ru" ? describeRu(s, tongue.narrow) : describe(s, tongue.narrow);
  },
};
