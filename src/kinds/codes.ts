import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, type Tongue } from "../lang.ts";
import type { Pen } from "../pen.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems } from "../read.ts";
import { listRu, plural as pluralRu } from "../ru.ts";
import { colors, faint, ink, outline, soft } from "../style.ts";
import { byCodeUnit } from "../svg.ts";
import { listOf } from "../words.ts";
import {
  cardWidth,
  chipWidth,
  drawCard,
  drawChip,
  drawCode,
  drawFlow,
  drawGlyph,
  drawPanel,
  drawTape,
  isLook,
  type Look,
  lookKey,
  lookWord,
  lookWordRu,
  namedLooks,
  pitch,
  smudge,
} from "./codes-parts.ts";

/**
 * Codes: a code and a message in it. The glyphs are a small alphabet, each
 * symbol a scene writes drawn as a look of its own — dots and dashes,
 * arrows, short and tall bars, small and big circles, digits, or shapes of
 * the palette. The key is one of three:
 *
 * - `table`: entries, each a value — a letter, a digit or a word — beside
 *   its code of glyphs. `by` "letter" makes the entries words in a script
 *   whose every glyph stands for one letter, the code as long as the word;
 *   `shuffled` then draws the words numbered and their meanings apart, in
 *   alphabetical order, so that which is which has to be worked out.
 * - `square`: a code square, letters in rows and columns, each row and
 *   column marked by a glyph; a letter's code is its row's mark, then its
 *   column's.
 * - `grid`: a grid of rows and columns into which a message is written in
 *   one order and read out in another, a transposition; its message is
 *   letters, not glyphs.
 *
 * `strip` is the message: a list of codes drawn with gaps between them, or
 * one string drawn with no gaps, so that where a code ends has to be found;
 * "?" in it is a smudged glyph. The words name every glyph of every code,
 * as a question reads them off the picture, and never what the message
 * says.
 */
export type Entry = { value: string; code: string };
export type Square = { rows: string; columns: string; letters: string[] };
export type Order = "rows" | "columns";
export type Grid = { rows: number; columns: number; write: Order; read: Order };
export type CodesScene = {
  kind: "codes";
  glyphs?: Record<string, Look>;
  table?: Entry[];
  by?: "code" | "letter";
  shuffled?: boolean;
  square?: Square;
  grid?: Grid;
  strip?: string | string[];
};

/** The most ways a strip may be read, so that every reading can be listed. */
export const mostReadings = 5000;
/** The most entries a shuffled table may have: its words are paired with their meanings in every order, at most 720. */
export const mostShuffled = 6;
const mostGlyphs = 8;
const mostEntries = 26;
const mostCode = 6;
const mostStripCodes = 12;
const mostStripGlyphs = 24;
const valueMost = 8;
const wide = 616;
const rowGap = 38;
const pad = 14;
const codeGap = 20;
const letterPitch = 24;
const squareCell = 36;
const gridCell = 32;
const orders = ["rows", "columns"] as const;

// --- the code's own working --------------------------------------------------------------

const symbolsOf = (code: string): string[] => [...code];
const glyphsOf = (s: CodesScene): Record<string, Look> => s.glyphs ?? {};

/** keyOf lists the entries of a table read by codes, or of a square, each letter with its code; none for a key by letters or a grid. */
export function keyOf(s: CodesScene): Entry[] {
  if (s.table && s.by !== "letter") return s.table;
  if (!s.square) return [];
  const { rows, columns, letters } = s.square;
  const out: Entry[] = [];
  symbolsOf(rows).forEach((r, i) => {
    symbolsOf(columns).forEach((c, j) => {
      const letter = [...letters[i]!][j]!;
      if (letter !== ".") out.push({ value: letter, code: `${r}${c}` });
    });
  });
  return out;
}

/** joinOf is what stands between the values of a reading: nothing when every value is one character, a space otherwise. */
export function joinOf(key: readonly Entry[]): string {
  return key.every((e) => [...e.value].length === 1) ? "" : " ";
}

/** fits tells whether a code of the strip, "?" for a smudged glyph, can be the code of a key. */
export function fits(written: string, code: string): boolean {
  const a = symbolsOf(written);
  const b = symbolsOf(code);
  return a.length === b.length && a.every((g, i) => g === smudge || g === b[i]);
}

/** parsesOf counts the ways the strip splits into codes of the key, a smudged glyph fitting any. */
export function parsesOf(s: CodesScene, key: readonly Entry[]): number {
  const strip = s.strip!;
  if (Array.isArray(strip))
    return strip.reduce((all, c) => all * key.filter((e) => fits(c, e.code)).length, 1);
  const g = symbolsOf(strip);
  const ways = new Array<number>(g.length + 1).fill(0);
  ways[g.length] = 1;
  for (let i = g.length - 1; i >= 0; i--)
    for (const e of key) {
      const len = symbolsOf(e.code).length;
      if (i + len <= g.length && fits(g.slice(i, i + len).join(""), e.code))
        ways[i]! += ways[i + len]!;
    }
  return ways[0]!;
}

/**
 * readingsOf lists every different text the strip reads as, the values of
 * its codes joined, in the order the codes of the key are tried. The kind's
 * check keeps the ways to split it within mostReadings.
 */
export function readingsOf(s: CodesScene, key: readonly Entry[]): string[] {
  const strip = s.strip!;
  const join = joinOf(key);
  const found = new Set<string>();
  const go = (parts: readonly string[], rest: readonly string[]): void => {
    if (Array.isArray(strip)) {
      if (parts.length === strip.length) {
        found.add(parts.join(join));
        return;
      }
      for (const e of key) if (fits(strip[parts.length]!, e.code)) go([...parts, e.value], rest);
      return;
    }
    if (rest.length === 0) {
      found.add(parts.join(join));
      return;
    }
    for (const e of key) {
      const len = symbolsOf(e.code).length;
      if (len <= rest.length && fits(rest.slice(0, len).join(""), e.code))
        go([...parts, e.value], rest.slice(len));
    }
  };
  go([], Array.isArray(strip) ? [] : symbolsOf(strip));
  return [...found];
}

/** pairOf is the map from glyph to letter that a word and its code make, or undefined when they disagree with it. */
function pairOf(
  map: Map<string, string>,
  value: string,
  code: string,
): Map<string, string> | undefined {
  const letters = [...value];
  const glyphs = symbolsOf(code);
  if (letters.length !== glyphs.length) return undefined;
  const out = new Map(map);
  for (let i = 0; i < glyphs.length; i++) {
    const g = glyphs[i]!;
    const l = letters[i]!;
    const had = out.get(g);
    if (had !== undefined && had !== l) return undefined;
    if (had === undefined && [...out.values()].includes(l)) return undefined;
    out.set(g, l);
  }
  return out;
}

/**
 * lettersOf lists every map from glyph to letter that the words of a table
 * by letters allow, each glyph one letter and each letter one glyph: the one
 * the words give, or, when the meanings are shuffled, one for each way to
 * pair the words with their meanings that agrees, at most 720.
 */
export function lettersOf(s: CodesScene): Map<string, string>[] {
  const table = s.table!;
  if (!s.shuffled) {
    let map: Map<string, string> | undefined = new Map();
    for (const e of table) map = map && pairOf(map, e.value, e.code);
    return map ? [map] : [];
  }
  const out: Map<string, string>[] = [];
  const go = (i: number, used: readonly boolean[], map: Map<string, string>): void => {
    if (i === table.length) {
      out.push(map);
      return;
    }
    table.forEach((m, j) => {
      if (used[j]) return;
      const next = pairOf(map, m.value, table[i]!.code);
      if (next)
        go(
          i + 1,
          used.map((u, k) => u || k === j),
          next,
        );
    });
  };
  go(
    0,
    table.map(() => false),
    new Map(),
  );
  return out;
}

/** spell reads a strip by a map from glyph to letter, its codes as words; undefined when a glyph has no letter. */
export function spell(
  strip: string | readonly string[],
  map: ReadonlyMap<string, string>,
): string | undefined {
  const words = Array.isArray(strip) ? strip : [strip as string];
  const out: string[] = [];
  for (const w of words) {
    const letters = symbolsOf(w).map((g) => map.get(g));
    if (letters.some((l) => l === undefined)) return undefined;
    out.push(letters.join(""));
  }
  return out.join(" ");
}

/** cellsOf lists a grid's cells as row and column, in the order rows or columns take them. */
export function cellsOf(grid: Grid, by: Order): [number, number][] {
  const out: [number, number][] = [];
  const outer = by === "rows" ? grid.rows : grid.columns;
  const inner = by === "rows" ? grid.columns : grid.rows;
  for (let a = 0; a < outer; a++)
    for (let b = 0; b < inner; b++) out.push(by === "rows" ? [a, b] : [b, a]);
  return out;
}

/** transpose writes letters into a grid's cells in one order and reads them out in another. */
export function transpose(grid: Grid, letters: string, from: Order, to: Order): string {
  const cells = new Map<string, string>();
  const chars = [...letters];
  cellsOf(grid, from).forEach(([r, c], i) => {
    cells.set(`${r},${c}`, chars[i]!);
  });
  return cellsOf(grid, to)
    .map(([r, c]) => cells.get(`${r},${c}`))
    .join("");
}

/** encodeBy writes a text in the codes of a key, a code for each value: each character, or each word when the values are words; undefined when one is not in the key. */
export function encodeBy(key: readonly Entry[], words: string): string[] | undefined {
  const parts = joinOf(key) === "" ? [...words.replaceAll(" ", "")] : words.split(" ");
  const out: string[] = [];
  for (const p of parts) {
    const e = key.find((k) => k.value === p);
    if (!e) return undefined;
    out.push(e.code);
  }
  return out;
}

/** looksOf is a list of codes as the glyphs it shows, the same for the same picture whatever symbols a scene writes. */
export function looksOf(s: CodesScene, codes: readonly string[]): string[] {
  const glyphs = glyphsOf(s);
  return codes.map((c) =>
    symbolsOf(c)
      .map((g) => lookKey(g === smudge ? undefined : glyphs[g], g))
      .join("+"),
  );
}

// --- words ---------------------------------------------------------------------------------

function allDigits(s: CodesScene): boolean {
  return Object.values(glyphsOf(s)).every((l) => l === "digit");
}

/** codeWords names a code's glyphs in order: "dot, dash", "red circle, smudge", or a run of digits, "101". */
export function codeWords(s: CodesScene, code: string): string {
  if (allDigits(s) && !code.includes(smudge)) return code;
  const glyphs = glyphsOf(s);
  return symbolsOf(code)
    .map((g) => (g === smudge ? "smudge" : lookWord(glyphs[g]!, g)))
    .join(", ");
}

const plural = (k: number, one: string, many = `${one}s`): string => `${k} ${k === 1 ? one : many}`;

function orderWords(by: Order): string {
  return by === "rows"
    ? "row by row, each from left to right, the top row first"
    : "column by column, each from top to bottom, the left column first";
}

function keyWords(s: CodesScene): string {
  if (s.grid) {
    const g = s.grid;
    return `A grid of ${plural(g.rows, "row")} and ${plural(g.columns, "column")}: a message is written into it ${orderWords(g.write)}, and read out ${orderWords(g.read)}, as the numbered arrows show.`;
  }
  if (s.square) {
    const { rows, columns, letters } = s.square;
    const mark = (g: string) => codeWords(s, g);
    const each = symbolsOf(rows).map(
      (r, i) =>
        `row ${mark(r)} holds ${listOf([...letters[i]!].map((l) => (l === "." ? "an empty cell" : l)))}`,
    );
    return `A code square of ${plural(symbolsOf(rows).length, "row")} and ${plural(symbolsOf(columns).length, "column")}. The rows are marked ${listOf(symbolsOf(rows).map((g) => mark(g)))} from the top, and the columns ${listOf(symbolsOf(columns).map((g) => mark(g)))} from the left; ${each.join("; ")}. A letter's code is its row's mark, then its column's mark.`;
  }
  if (!s.table) return "";
  const t = s.table;
  if (s.shuffled) {
    const words = t.map((e, i) => `word ${i + 1} is ${codeWords(s, e.code)}`);
    const meanings = t.map((e) => e.value).sort((a, b) => byCodeUnit(a, b));
    return `${plural(t.length, "word")} in a secret script, numbered 1 to ${t.length}, each glyph standing for one letter: ${words.join("; ")}. Their meanings, in alphabetical order and not in the order of the words: ${listOf(meanings)}.`;
  }
  const entries = t.map((e) => `${e.value} is ${codeWords(s, e.code)}`).join("; ");
  if (s.by === "letter")
    return `A table of ${plural(t.length, "word")} in a code where each glyph stands for one letter: ${entries}.`;
  return `A code table of ${plural(t.length, "entry", "entries")}, each a value and its code: ${entries}.`;
}

function stripWords(s: CodesScene): string {
  const strip = s.strip;
  if (strip === undefined) return "";
  const smudged = (Array.isArray(strip) ? strip.join("") : strip).includes(smudge)
    ? " A smudge is a glyph that cannot be read."
    : "";
  if (s.grid)
    return `The message read out, ${plural([...(strip as string)].length, "letter")}: ${strip as string}.`;
  if (Array.isArray(strip))
    return strip.length === 1
      ? `A message of 1 code: ${codeWords(s, strip[0]!)}.${smudged}`
      : `A message of ${strip.length} codes, with gaps between them: ${strip.map((c) => codeWords(s, c)).join("; ")}.${smudged}`;
  const run = allDigits(s) && !strip.includes(smudge) ? strip : codeWords(s, strip);
  return `A message of ${plural(symbolsOf(strip).length, "glyph")} in a row, with no gaps between the codes: ${run}.${smudged}`;
}

// --- words in Russian ----------------------------------------------------------------------

/** codeWordsRu names a code's glyphs in order in Russian: "точка, тире", "красный круг, клякса", or a run of digits. */
function codeWordsRu(s: CodesScene, code: string): string {
  if (allDigits(s) && !code.includes(smudge)) return code;
  const glyphs = glyphsOf(s);
  return symbolsOf(code)
    .map((g) => (g === smudge ? "клякса" : lookWordRu(glyphs[g]!, g)))
    .join(", ");
}

/** markRu names a glyph that marks a row or a column, its words in quotes: «точка», or a digit as itself. */
function markRu(s: CodesScene, glyph: string): string {
  const words = codeWordsRu(s, glyph);
  return /\p{L}{2}/u.test(words) ? `«${words}»` : words;
}

/** ofRu says how many after "из": "из 1 ряда", "из 3 рядов". */
const ofRu = (k: number, one: string, many: string): string =>
  `${k} ${pluralRu(k, one, many, many)}`;

function orderWordsRu(by: Order): string {
  return by === "rows"
    ? "по рядам, каждый ряд слева направо, начиная с верхнего"
    : "по столбцам, каждый столбец сверху вниз, начиная с левого";
}

function keyWordsRu(s: CodesScene): string {
  if (s.grid) {
    const g = s.grid;
    return `Таблица из ${ofRu(g.rows, "ряда", "рядов")} и ${ofRu(g.columns, "столбца", "столбцов")}: сообщение записывают в неё ${orderWordsRu(g.write)}, а читают ${orderWordsRu(g.read)}, как показывают пронумерованные стрелки.`;
  }
  if (s.square) {
    const { rows, columns, letters } = s.square;
    const each = symbolsOf(rows).map(
      (r, i) =>
        `ряд ${markRu(s, r)}: ${listRu([...letters[i]!].map((l) => (l === "." ? "пустая клетка" : l)))}`,
    );
    return `Кодовый квадрат из ${ofRu(symbolsOf(rows).length, "ряда", "рядов")} и ${ofRu(symbolsOf(columns).length, "столбца", "столбцов")}. Ряды отмечены сверху вниз: ${listRu(symbolsOf(rows).map((g) => markRu(s, g)))}, а столбцы слева направо: ${listRu(symbolsOf(columns).map((g) => markRu(s, g)))}; ${each.join("; ")}. Код буквы — знак её ряда, а за ним знак её столбца.`;
  }
  if (!s.table) return "";
  const t = s.table;
  if (s.shuffled) {
    const words = t.map((e, i) => `слово ${i + 1} — ${codeWordsRu(s, e.code)}`);
    const meanings = t.map((e) => e.value).sort((a, b) => byCodeUnit(a, b));
    return `${t.length} ${pluralRu(t.length, "слово", "слова", "слов")} тайным письмом, с номерами от 1 до ${t.length}; каждый знак означает одну букву: ${words.join("; ")}. Их значения, по алфавиту, а не в порядке слов: ${listRu(meanings)}.`;
  }
  const entries = t.map((e) => `${e.value} — ${codeWordsRu(s, e.code)}`).join("; ");
  if (s.by === "letter")
    return `Таблица из ${ofRu(t.length, "слова", "слов")}, записанных кодом, где каждый знак означает одну букву: ${entries}.`;
  return `Кодовая таблица из ${ofRu(t.length, "строки", "строк")}, в каждой значение и его код: ${entries}.`;
}

function stripWordsRu(s: CodesScene): string {
  const strip = s.strip;
  if (strip === undefined) return "";
  const smudged = (Array.isArray(strip) ? strip.join("") : strip).includes(smudge)
    ? " Клякса — знак, который нельзя прочитать."
    : "";
  if (s.grid) {
    const k = [...(strip as string)].length;
    return `Прочитанное сообщение, ${k} ${pluralRu(k, "буква", "буквы", "букв")}: ${strip as string}.`;
  }
  if (Array.isArray(strip))
    return strip.length === 1
      ? `Сообщение из 1 кода: ${codeWordsRu(s, strip[0]!)}.${smudged}`
      : `Сообщение из ${ofRu(strip.length, "кода", "кодов")}, с промежутками между ними: ${strip.map((c) => codeWordsRu(s, c)).join("; ")}.${smudged}`;
  const run = allDigits(s) && !strip.includes(smudge) ? strip : codeWordsRu(s, strip);
  return `Сообщение из ${ofRu(symbolsOf(strip).length, "знака", "знаков")} подряд, без промежутков между кодами: ${run}.${smudged}`;
}

// --- drawing -------------------------------------------------------------------------------

type Part = { width: number; height: number; draw: (pen: Pen, x: number, y: number) => void };

function longest(codes: readonly string[]): number {
  return Math.max(1, ...codes.map((c) => symbolsOf(c).length));
}

/** columnsFor is how many columns of cells of a width fit the picture, evened out over the rows. */
function columnsFor(count: number, cellW: number, gap: number): number {
  let c = Math.max(1, Math.min(count, Math.floor((wide - 2 * pad + gap) / (cellW + gap))));
  const rows = Math.ceil(count / c);
  c = Math.ceil(count / rows);
  return c;
}

function tablePart(s: CodesScene): Part {
  const t = s.table!;
  const glyphs = glyphsOf(s);
  const shuffled = s.shuffled === true;
  const label = (i: number) => (shuffled ? String(i + 1) : t[i]!.value);
  const valueW = Math.max(...t.map((_, i) => cardWidth(label(i))));
  const chipW = chipWidth(longest(t.map((e) => e.code)));
  const cellW = valueW + 6 + chipW;
  const gap = 22;
  const cols = columnsFor(t.length, cellW, gap);
  const rows = Math.ceil(t.length / cols);
  const tableW = cols * cellW + (cols - 1) * gap;
  const meanings = t.map((e) => e.value).sort((a, b) => byCodeUnit(a, b));
  const meaningW = meanings.reduce((all, m) => all + cardWidth(m) + 10, -10);
  const width = Math.max(tableW, shuffled ? meaningW : 0) + 2 * pad;
  const height = rows * rowGap - 8 + 2 * pad + (shuffled ? rowGap + 12 : 0);
  return {
    width,
    height,
    draw(pen, x, y) {
      drawPanel(pen, x, y, width, height, "key");
      const left = x + (width - tableW) / 2;
      t.forEach((e, i) => {
        const cx = left + (i % cols) * (cellW + gap);
        const cy = y + pad + 15 + Math.floor(i / cols) * rowGap;
        drawCard(pen, label(i), cx, cy, valueW, shuffled ? faint : "#ffffff");
        drawChip(pen, e.code, glyphs, cx + valueW + 6, cy);
      });
      if (!shuffled) return;
      const lineY = y + pad + rows * rowGap - 4;
      pen.el("path", {
        d: `M${x + pad} ${lineY}H${x + width - pad}`,
        stroke: faint,
        "stroke-width": 2,
        "stroke-dasharray": "6 5",
      });
      let mx = x + (width - meaningW) / 2;
      for (const m of meanings) {
        drawCard(pen, m, mx, lineY + 8 + 15 + 4, cardWidth(m), colors.yellow.fill);
        mx += cardWidth(m) + 10;
      }
    },
  };
}

function squarePart(s: CodesScene): Part {
  const { rows, columns, letters } = s.square!;
  const glyphs = glyphsOf(s);
  const r = symbolsOf(rows);
  const c = symbolsOf(columns);
  const width = (c.length + 1) * squareCell;
  const height = (r.length + 1) * squareCell;
  return {
    width,
    height,
    draw(pen, x, y) {
      const cellAt = (i: number, j: number, fill: string) =>
        pen.el("rect", {
          x: x + j * squareCell,
          y: y + i * squareCell,
          width: squareCell,
          height: squareCell,
          fill,
          stroke: ink,
          "stroke-width": 1.5,
        });
      c.forEach((g, j) => {
        cellAt(0, j + 1, soft);
        drawGlyph(pen, glyphs[g], g, x + (j + 1.5) * squareCell, y + squareCell / 2);
      });
      r.forEach((g, i) => {
        cellAt(i + 1, 0, soft);
        drawGlyph(pen, glyphs[g], g, x + squareCell / 2, y + (i + 1.5) * squareCell);
        [...letters[i]!].forEach((l, j) => {
          cellAt(i + 1, j + 1, "#ffffff");
          if (l !== ".")
            pen.text(x + (j + 1.5) * squareCell, y + (i + 1.5) * squareCell, l, { size: 19 });
        });
      });
      pen.el("rect", {
        x: x + squareCell,
        y: y + squareCell,
        width: c.length * squareCell,
        height: r.length * squareCell,
        fill: "none",
        stroke: ink,
        "stroke-width": outline,
        class: "square",
      });
    },
  };
}

function gridPart(s: CodesScene): Part {
  const g = s.grid!;
  const one = g.columns * gridCell + 22;
  const width = 2 * one + 36;
  const top = 46;
  const height = g.rows * gridCell + top;
  return {
    width,
    height,
    draw(pen, x, y) {
      const ru = pen.tongue.lang === "ru";
      const sides: [string, Order, "blue" | "orange"][] = [
        [ru ? "пишем" : "write in", g.write, "blue"],
        [ru ? "читаем" : "read out", g.read, "orange"],
      ];
      sides.forEach(([title, by, color], k) => {
        const gx = x + k * (one + 36) + 22;
        const gy = y + top;
        pen.text(gx + (g.columns * gridCell) / 2, y + 10, title, {
          size: 16,
          fill: colors[color].dark,
        });
        for (let i = 0; i < g.rows; i++)
          for (let j = 0; j < g.columns; j++)
            pen.el("rect", {
              x: gx + j * gridCell,
              y: gy + i * gridCell,
              width: gridCell,
              height: gridCell,
              fill: "#ffffff",
              stroke: ink,
              "stroke-width": 1.5,
              class: "cell",
            });
        pen.el("rect", {
          x: gx,
          y: gy,
          width: g.columns * gridCell,
          height: g.rows * gridCell,
          fill: "none",
          stroke: ink,
          "stroke-width": outline,
        });
        drawFlow(pen, by, g.rows, g.columns, gx, gy, gridCell, color);
      });
    },
  };
}

function stripPart(s: CodesScene): Part {
  const strip = s.strip!;
  const glyphs = glyphsOf(s);
  const height = 42;
  if (s.grid) {
    const letters = [...(strip as string)];
    const width = letters.length * letterPitch + 2 * pad;
    return {
      width,
      height,
      draw(pen, x, y) {
        drawTape(pen, x, y, width, height);
        letters.forEach((l, i) => {
          pen.add('<g class="letter">');
          pen.text(x + pad + (i + 0.5) * letterPitch, y + height / 2, l, { size: 19 });
          pen.add("</g>");
        });
      },
    };
  }
  const codes = Array.isArray(strip) ? strip : [strip];
  const glyphCount = codes.reduce((all, c) => all + symbolsOf(c).length, 0);
  const width = glyphCount * pitch + (codes.length - 1) * codeGap + 2 * pad;
  return {
    width,
    height,
    draw(pen, x, y) {
      drawTape(pen, x, y, width, height);
      let gx = x + pad;
      codes.forEach((c, i) => {
        if (i > 0) {
          pen.el("path", {
            d: `M${gx + codeGap / 2} ${y + 11}V${y + height - 11}`,
            stroke: colors.brown.fill,
            "stroke-width": 2,
            "stroke-linecap": "round",
            class: "gap",
          });
          gx += codeGap;
        }
        drawCode(pen, c, glyphs, gx, y + height / 2);
        gx += symbolsOf(c).length * pitch;
      });
    },
  };
}

/** keyPart is the part that draws the key, and the member it draws. */
function keyPart(s: CodesScene): { member: string; part: Part } | undefined {
  if (s.grid) return { member: "grid", part: gridPart(s) };
  if (s.square) return { member: "square", part: squarePart(s) };
  if (s.table) return { member: "table", part: tablePart(s) };
  return undefined;
}

function partsOf(s: CodesScene): { member: string; part: Part }[] {
  const key = keyPart(s);
  return [
    ...(key ? [key] : []),
    ...(s.strip === undefined ? [] : [{ member: "strip", part: stripPart(s) }]),
  ];
}

function drawScene(s: CodesScene, pen: Pen): { width: number; height: number } {
  const parts = partsOf(s).map((p) => p.part);
  const inner = Math.max(200, ...parts.map((p) => p.width));
  let y = margin;
  for (const p of parts) {
    p.draw(pen, margin + (inner - p.width) / 2, y);
    y += p.height + 16;
  }
  return { width: inner + 2 * margin, height: y - 16 + margin };
}

// --- checking ------------------------------------------------------------------------------

function checkGlyphs(value: unknown, problems: Problems): Record<string, Look> {
  if (!isObj(value)) {
    problems.push('glyphs: must name each symbol\'s look, as {".": "dot", "-": "dash"}');
    return {};
  }
  const symbols = Object.keys(value);
  if (symbols.length < 2 || symbols.length > mostGlyphs)
    problems.push(`glyphs: must name from 2 to ${mostGlyphs} symbols`);
  const seen = new Map<string, string>();
  for (const g of symbols) {
    const look = value[g];
    if ([...g].length !== 1 || g === smudge || g.trim() === "")
      problems.push(`glyphs.${g}: a symbol is one character, not a space or "?"`);
    if (!isLook(look)) {
      problems.push(
        `glyphs.${g}: must be one of ${namedLooks.join(", ")}, or a shape and a colour, as {"shape": "circle", "color": "red"}`,
      );
      continue;
    }
    if (look === "digit" && !/^\d$/.test(g))
      problems.push(`glyphs.${g}: a digit's symbol is the digit itself`);
    const key = lookKey(look, g);
    const other = seen.get(key);
    if (other !== undefined) problems.push(`glyphs.${g}: looks the same as glyphs.${other}`);
    seen.set(key, g);
  }
  return value as Record<string, Look>;
}

function checkCode(
  code: unknown,
  path: string,
  glyphs: Record<string, Look>,
  problems: Problems,
  smudges: boolean,
  most = mostCode,
): void {
  if (typeof code !== "string" || code === "") {
    problems.push(`${path}: must be a code, the glyphs' symbols in a row, as ".-"`);
    return;
  }
  const g = symbolsOf(code);
  if (g.length > most) problems.push(`${path}: at most ${most} glyphs`);
  const bad = g.filter((x) => !Object.hasOwn(glyphs, x) && !(smudges && x === smudge));
  if (bad.length > 0)
    problems.push(
      `${path}: "${bad[0]}" is not a symbol of glyphs: ${Object.keys(glyphs).join(" ")}${smudges ? ", or ? for a smudge" : ""}`,
    );
}

function checkValue(value: unknown, path: string, problems: Problems, letters: boolean): void {
  if (typeof value !== "string" || value === "") {
    problems.push(`${path}: must be a text`);
    return;
  }
  if ([...value].length > valueMost) problems.push(`${path}: at most ${valueMost} characters`);
  if (letters ? !/^[A-Z]+$/.test(value) : !/^[A-Za-z0-9]+$/.test(value))
    problems.push(`${path}: must be ${letters ? "capital letters" : "letters or digits"} only`);
}

function checkTable(scene: Obj, glyphs: Record<string, Look>, problems: Problems): void {
  const by = scene.by === undefined ? "code" : oneOf(scene.by, ["code", "letter"], "by", problems);
  if (scene.shuffled !== undefined) {
    if (typeof scene.shuffled !== "boolean") problems.push("shuffled: must be true or false");
    else if (scene.shuffled && by !== "letter")
      problems.push('shuffled: only a table by "letter" has its meanings shuffled');
  }
  const most = scene.shuffled === true ? mostShuffled : mostEntries;
  const entries = list(scene.table, "table", problems, scene.shuffled === true ? 2 : 1, most);
  const before = problems.length;
  entries.forEach((e, i) => {
    const path = `table[${i}]`;
    if (!isObj(e)) {
      problems.push(`${path}: must be an entry, as {"value": "A", "code": ".-"}`);
      return;
    }
    only(e, ["value", "code"], path, problems, "an entry");
    checkValue(e.value, `${path}.value`, problems, by === "letter");
    checkCode(e.code, `${path}.code`, glyphs, problems, false);
    const at = entries.findIndex((o) => isObj(o) && o.value === e.value);
    if (at < i) problems.push(`${path}.value: ${String(e.value)} is the value of table[${at}] too`);
    const same = entries.findIndex((o) => isObj(o) && o.code === e.code);
    if (by === "code" && same < i) problems.push(`${path}.code: is the code of table[${same}] too`);
    if (by === "letter" && typeof e.value === "string" && typeof e.code === "string")
      if ([...e.value].length !== symbolsOf(e.code).length)
        problems.push(`${path}.code: must have a glyph for each letter of ${e.value}`);
  });
  if (problems.length > before || by !== "letter") return;
  const s = scene as unknown as CodesScene;
  if (lettersOf({ ...s, shuffled: false }).length === 0)
    problems.push(
      "table: a glyph stands for two letters, or a letter for two glyphs; each glyph is one letter",
    );
  if (s.shuffled) {
    const sorted = s.table!.map((e) => e.value).sort((a, b) => byCodeUnit(a, b));
    if (sorted.every((v, i) => v === s.table![i]!.value))
      problems.push(
        "table: its meanings in alphabetical order are its own order; list the words in another",
      );
  }
}

function checkSquare(value: unknown, glyphs: Record<string, Look>, problems: Problems): void {
  if (!isObj(value)) {
    problems.push(
      'square: must be a square, as {"rows": "12", "columns": "12", "letters": ["AB", "CD"]}',
    );
    return;
  }
  only(value, ["rows", "columns", "letters"], "square", problems, "a square");
  for (const side of ["rows", "columns"] as const) {
    const marks = value[side];
    const before = problems.length;
    checkCode(marks, `square.${side}`, glyphs, problems, false);
    if (problems.length > before) continue;
    const g = symbolsOf(marks as string);
    if (g.length < 2) problems.push(`square.${side}: must mark at least 2`);
    if (new Set(g).size < g.length) problems.push(`square.${side}: a mark stands twice`);
  }
  const rows = typeof value.rows === "string" ? symbolsOf(value.rows).length : 0;
  const columns = typeof value.columns === "string" ? symbolsOf(value.columns).length : 0;
  const letters = list(value.letters, "square.letters", problems, rows, rows);
  const seen = new Set<string>();
  letters.forEach((row, i) => {
    if (typeof row !== "string" || [...row].length !== columns) {
      problems.push(`square.letters[${i}]: must be ${columns} letters, "." for an empty cell`);
      return;
    }
    for (const l of row) {
      if (l === ".") continue;
      if (!/^[A-Za-z0-9]$/.test(l)) problems.push(`square.letters[${i}]: "${l}" is not a letter`);
      if (seen.has(l)) problems.push(`square.letters[${i}]: ${l} stands twice`);
      seen.add(l);
    }
  });
}

function checkGrid(value: unknown, problems: Problems): void {
  if (!isObj(value)) {
    problems.push(
      'grid: must be a grid, as {"rows": 3, "columns": 4, "write": "rows", "read": "columns"}',
    );
    return;
  }
  only(value, ["rows", "columns", "write", "read"], "grid", problems, "a grid");
  const rows = int(value.rows, "grid.rows", problems, 2, 6);
  const columns = int(value.columns, "grid.columns", problems, 2, 6);
  if (rows * columns > mostStripGlyphs)
    problems.push(`grid: at most ${mostStripGlyphs} cells, so that its message fits one strip`);
  const write = oneOf(value.write, orders, "grid.write", problems);
  const read = oneOf(value.read, orders, "grid.read", problems);
  if (write === read) problems.push("grid.read: must differ from grid.write, or nothing moves");
}

function checkStrip(scene: Obj, glyphs: Record<string, Look>, problems: Problems): void {
  const strip = scene.strip;
  if (isObj(scene.grid)) {
    const g = scene.grid;
    const cells = (g.rows as number) * (g.columns as number);
    if (typeof strip !== "string" || !/^[A-Z]+$/.test(strip))
      problems.push("strip: a grid's message is a string of capital letters");
    else if (strip.length !== cells)
      problems.push(`strip: must have ${cells} letters, one for each cell of the grid`);
    return;
  }
  if (typeof strip === "string") {
    checkCode(strip, "strip", glyphs, problems, true, mostStripGlyphs);
    return;
  }
  const codes = list(strip, "strip", problems, 1, mostStripCodes);
  codes.forEach((c, i) => {
    checkCode(c, `strip[${i}]`, glyphs, problems, true);
  });
}

function checkScene(scene: Obj, problems: Problems): void {
  const keys = ["table", "square", "grid"].filter((m) => scene[m] !== undefined);
  if (keys.length > 1) problems.push(`${keys[1]}: a scene has one key, and ${keys[0]} is one`);
  if (keys.length === 0 && scene.strip === undefined)
    problems.push("table: give a table, a square, a grid or a strip");
  for (const m of ["by", "shuffled"])
    if (scene[m] !== undefined && scene.table === undefined)
      problems.push(`${m}: only a table has ${m}`);
  if (problems.length > 0) return;
  if (scene.grid !== undefined) {
    if (scene.glyphs !== undefined)
      problems.push("glyphs: a grid's message is letters, not glyphs");
    checkGrid(scene.grid, problems);
    if (problems.length === 0 && scene.strip !== undefined) checkStrip(scene, {}, problems);
    return;
  }
  const glyphs = checkGlyphs(scene.glyphs, problems);
  if (problems.length > 0) return;
  if (scene.table !== undefined) checkTable(scene, glyphs, problems);
  if (scene.square !== undefined) checkSquare(scene.square, glyphs, problems);
  if (scene.strip !== undefined) checkStrip(scene, glyphs, problems);
}

export const codes: Kind = {
  kind: "codes",
  members: ["kind", "glyphs", "table", "by", "shuffled", "square", "grid", "strip"],
  languages: ["en", "ru"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    const before = problems.length;
    checkScene(scene, problems);
    if (problems.length > before) return;
    const s = scene as unknown as CodesScene;
    for (const { member, part } of partsOf(s))
      if (part.width > wide)
        problems.push(
          `${member}: would be ${Math.round(part.width)} px wide, more than ${wide}; make it shorter`,
        );
    const key = keyOf(s);
    if (s.strip !== undefined && key.length > 0) {
      const ways = parsesOf(s, key);
      if (ways > mostReadings)
        problems.push(
          `strip: reads in ${ways} ways, more than ${mostReadings} to list; make it shorter or show its gaps`,
        );
    }
  },
  draw(scene: Obj, pen: Pen) {
    return drawScene(scene as unknown as CodesScene, pen);
  },
  describe(scene: Obj, tongue: Tongue = english) {
    const s = scene as unknown as CodesScene;
    if (tongue.lang === "ru")
      return [keyWordsRu(s), stripWordsRu(s)].filter((w) => w !== "").join(" ");
    return [keyWords(s), stripWords(s)].filter((w) => w !== "").join(" ");
  },
};
