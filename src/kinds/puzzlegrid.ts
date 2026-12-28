import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, narrowWide, type Tongue } from "../lang.ts";
import { isObject } from "../objects.ts";
import { type Pen, textWidth } from "../pen.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems, text } from "../read.ts";
import { adjective, counted, described, listRu, type Noun, noun } from "../ru.ts";
import { colors, ground, ink, soft } from "../style.ts";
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
import type { LatinPuzzle, MarkGroup, MarksPuzzle, TourPuzzle } from "./puzzlegrid-parts.ts";

/**
 * Puzzlegrid: a logic puzzle on a grid of square places, of one of four
 * rules, which the scene names and the statement says in words.
 *
 * - `latin`: a square of 3 to 8 places a side, each row and column holding
 *   each symbol once — the digits 1 to n, or `symbols`, short texts or
 *   things —, and each region too when `regions` outlines them with thick
 *   lines. Number symbols may carry dashed `cages`, each with its sum in its
 *   top left corner; `signs` < and > between two places beside each other,
 *   the point at the smaller; and `seen`, the numbers outside the grid of how
 *   many towers are seen from that side, a place's number its height.
 * - `marks`: places that hold a mark or not, the mark drawn as `mark`, a
 *   thing. A number in a place, on a grey ground, counts the marks in the
 *   eight places round it and holds none itself; `rowCounts` on the right
 *   and `colCounts` below count each row's and column's marks; `window`
 *   says every block of so many rows and columns holds exactly so many
 *   marks, or at most so many; with `noTouch`, no two marks touch, even at
 *   a corner. Marks given are drawn in their places.
 * - `tour`: a walk visits every place once, numbered from 1, each step to a
 *   place beside — `moves` `side`, the default — or touching at a corner too,
 *   `king`; numbers given stand in their places, and a place left out of the
 *   board, null, is no place.
 * - `match`: the table of who has what: `names`, 2 to 5 children, label its
 *   rows on the left, and `items`, things or short words, its columns at
 *   the top, as many as the names; each child has exactly one item and each
 *   item one child, which clues of the statement tell. A place is empty, or,
 *   in the picture of a solution, holds a tick, {"tick": true}, or a cross,
 *   {"cross": true}: at most one tick in a row or a column, and no row or
 *   column crossed all through. The solver answers only from a table with
 *   every place empty. `second`, for three to five children, is a second list
 *   of things or words by the rules of `items`, none of them in `items`: each
 *   child has exactly one of each list. The table is then drawn as two side
 *   by side, the names once on the left, and a row of cells holds twice as
 *   many places as names, the first half under `items`, the second under
 *   `second`; ticks and crosses keep their rule in each half apart. `stacked`,
 *   true, only with `second` and no `third`, draws the second table below
 *   the first instead, the names again at its left and each place as large as
 *   in a table of one list; the places of `cells` keep their order. A table
 *   of two lists to be read on a phone is stacked: side by side its words come
 *   out small there. `third`, only beside `second`, for three or four
 *   children and by its rules, is one list more, no word of it in
 *   either other: three tables, a row of cells three times as many places as
 *   names, the last third under `third`. They stand in one row where their
 *   places keep a size to read, else the third below the first, the names
 *   again at its left, or on a narrow sheet all under one another.
 *
 * A place is [row, column], counted from 1 at the top left. The cells are
 * given row by row from the top: "" for an open place, a text, an object
 * with a thing, a mark or ask, the "?" a question asks about. The check
 * holds the givens to the rule — no symbol twice in a line or a region, a
 * cage's digits within its sum, a count within the places round it, numbers
 * of a tour near enough each other —; whether a filling exists, and how many,
 * is the solver's.
 */
export const rules = ["latin", "marks", "tour", "match"] as const;
export type Rule = (typeof rules)[number];
export type At = [number, number];
export type PuzzleCell =
  | string
  | null
  | { text?: string; thing?: Thing; ask?: true; mark?: true; tick?: true; cross?: true };
export type Cage = { cells: At[]; sum: number };
export type Sign = { cells: [At, At]; sign: "<" | ">" };
export type Seen = {
  top?: (number | null)[];
  bottom?: (number | null)[];
  left?: (number | null)[];
  right?: (number | null)[];
};
export type Window = { rows: number; cols: number; marks: number; most?: boolean };
export type PuzzlegridScene = {
  kind: "puzzlegrid";
  rule: Rule;
  cells: PuzzleCell[][];
  symbols?: (string | Thing)[];
  regions?: string[];
  cages?: Cage[];
  signs?: Sign[];
  seen?: Seen;
  mark?: Thing;
  rowCounts?: (number | null)[];
  colCounts?: (number | null)[];
  window?: Window;
  noTouch?: boolean;
  moves?: "side" | "king";
  names?: string[];
  items?: (string | Thing)[];
  second?: (string | Thing)[];
  third?: (string | Thing)[];
  stacked?: true;
};

/** What stands in a place: nothing yet, no place at all, a "?", a mark, a text or a thing. */
export type Content =
  | { is: "open" }
  | { is: "none" }
  | { is: "ask" }
  | { is: "mark" }
  | { is: "tick" }
  | { is: "cross" }
  | { is: "text"; text: string }
  | { is: "thing"; thing: Thing };

/** A symbol of a Latin square: a short text or a thing. */
export type Sym = { text: string } | { thing: Thing };

const members = [
  "kind",
  "rule",
  "cells",
  "symbols",
  "regions",
  "cages",
  "signs",
  "seen",
  "mark",
  "rowCounts",
  "colCounts",
  "window",
  "noTouch",
  "moves",
  "names",
  "items",
  "second",
  "third",
  "stacked",
] as const;
const own: Record<Rule, readonly string[]> = {
  latin: ["symbols", "regions", "cages", "signs", "seen"],
  marks: ["mark", "rowCounts", "colCounts", "window", "noTouch"],
  tour: ["moves"],
  match: ["names", "items", "second", "third", "stacked"],
};
export const sideNames = ["top", "bottom", "left", "right"] as const;
const most = 8;
const mostCage = 6;
const defaultMark: Thing = { ball: "black" };
/** The most children of a table of rule match, those of one with a third list, and the longest name or word of an item. */
const mostMatch = 5;
const mostOfThree = 4;
const longestName = 8;
const longestWord = 8;
/** The lists of a table of rule match, in the order of its tables, and what a table is called. */
export const listNames = ["items", "second", "third"] as const;
export type ListName = (typeof listNames)[number];

/** An item of a table of rule match: a short word, or a thing. */
export type Item = { text: string } | { thing: Thing };

/** itemsOf gives the items of a list of a table of rule match, each a word or a thing; none for a list the scene has not. */
export function itemsOf(s: PuzzlegridScene, of: ListName = "items"): Item[] {
  return (s[of] ?? []).map((v) =>
    typeof v === "string" && !isObject(v) ? { text: v } : { thing: v as Thing },
  );
}

/** listsOf gives the lists of a table of rule match: its items, and its second and third where it has them. */
export function listsOf(s: PuzzlegridScene): Item[][] {
  return listNames.filter((of) => s[of] !== undefined).map((of) => itemsOf(s, of));
}

/** plainWord is the word of an item with no article: "parrot", "red". */
export function plainWord(item: Item): string {
  return "text" in item ? item.text : wordOf(item.thing);
}

/** itemWords names an item as the words of a picture do: a word as it is, a thing with "a". */
export function itemWords(item: Item): string {
  return "text" in item ? item.text : article(wordOf(item.thing));
}

export function contentOf(cell: PuzzleCell): Content {
  if (cell === null) return { is: "none" };
  if (typeof cell === "string") return cell === "" ? { is: "open" } : { is: "text", text: cell };
  if (cell.ask) return { is: "ask" };
  if (cell.mark) return { is: "mark" };
  if (cell.tick) return { is: "tick" };
  if (cell.cross) return { is: "cross" };
  if (cell.thing !== undefined) return { is: "thing", thing: cell.thing };
  return cell.text === undefined || cell.text === ""
    ? { is: "open" }
    : { is: "text", text: cell.text };
}

/** symbolsOf gives a Latin square's symbols: those the scene names, or the digits 1 to n. */
export function symbolsOf(s: PuzzlegridScene): Sym[] {
  if (!s.symbols)
    return Array.from({ length: s.cells.length }, (_, i) => ({ text: String(i + 1) }));
  return s.symbols.map((v) =>
    typeof v === "string" && !isObject(v) ? { text: v } : { thing: v as Thing },
  );
}

/** valuesOf gives the numbers the symbols stand for, if every one is a whole number. */
export function valuesOf(symbols: readonly Sym[]): number[] | undefined {
  const out = symbols.map((s) =>
    "text" in s && /^[0-9]{1,2}$/.test(s.text) ? Number(s.text) : Number.NaN,
  );
  return out.some((v) => Number.isNaN(v)) ? undefined : out;
}

/** symbolAt gives the index of the symbol a content shows, or undefined. */
export function symbolAt(content: Content, symbols: readonly Sym[]): number | undefined {
  if (content.is === "text") {
    const i = symbols.findIndex((s) => "text" in s && s.text === content.text);
    return i < 0 ? undefined : i;
  }
  if (content.is === "thing") {
    const i = symbols.findIndex((s) => "thing" in s && sameThing(s.thing, content.thing));
    return i < 0 ? undefined : i;
  }
  return undefined;
}

const key = (r: number, c: number) => `${r},${c}`;

/** regionIds gives each place of a square its region, numbered from 0 by first sight. */
export function regionIds(regions: readonly string[]): number[] {
  const names: string[] = [];
  return regions.flatMap((row) =>
    [...row].map((ch) => {
      if (!names.includes(ch)) names.push(ch);
      return names.indexOf(ch);
    }),
  );
}

/** latinOf builds the Latin square of a scene of rule latin, for the search. */
export function latinOf(s: PuzzlegridScene): LatinPuzzle {
  const n_ = s.cells.length;
  const symbols = symbolsOf(s);
  const values = valuesOf(symbols) ?? symbols.map((_, i) => i + 1);
  const index = (at: At) => (at[0] - 1) * n_ + at[1] - 1;
  const views: { cells: number[]; count: number }[] = [];
  const line = (side: (typeof sideNames)[number], k: number): number[] =>
    Array.from({ length: n_ }, (_, j) => {
      if (side === "top") return j * n_ + k;
      if (side === "bottom") return (n_ - 1 - j) * n_ + k;
      if (side === "left") return k * n_ + j;
      return k * n_ + (n_ - 1 - j);
    });
  for (const side of sideNames)
    s.seen?.[side]?.forEach((count, k) => {
      if (count !== null) views.push({ cells: line(side, k), count });
    });
  return {
    n: n_,
    given: s.cells.flat().map((cell) => symbolAt(contentOf(cell), symbols)),
    values,
    ...(s.regions ? { regions: regionIds(s.regions) } : {}),
    cages: (s.cages ?? []).map((c) => ({ cells: c.cells.map((v) => index(v)), sum: c.sum })),
    less: (s.signs ?? []).map((g) => {
      const [a, b] = g.cells.map((v) => index(v)) as [number, number];
      return g.sign === "<" ? ([a, b] as const) : ([b, a] as const);
    }),
    views,
  };
}

/** The places round a place of a board of rows and columns: beside it, and at its corners with king. */
export function around(rows: number, cols: number, c: number, corners: boolean): number[] {
  const r = Math.floor(c / cols);
  const k = c % cols;
  const out: number[] = [];
  for (let dr = -1; dr <= 1; dr++)
    for (let dk = -1; dk <= 1; dk++) {
      if ((dr === 0 && dk === 0) || (!corners && dr !== 0 && dk !== 0)) continue;
      const rr = r + dr;
      const kk = k + dk;
      if (rr >= 0 && rr < rows && kk >= 0 && kk < cols) out.push(rr * cols + kk);
    }
  return out;
}

/**
 * marksOf builds the puzzle of marks of a scene of rule marks, for the search: its places row by
 * row, and a group for each count, each row and column count, each window and, with noTouch, each
 * block of two by two; total, the number of marks the statement gives, is one more group.
 */
export function marksOf(s: PuzzlegridScene, total?: number): MarksPuzzle {
  const rows = s.cells.length;
  const cols = s.cells[0]!.length;
  const contents = s.cells.flat().map((v) => contentOf(v));
  const holds = (c: number) => {
    const is = contents[c]!.is;
    return is === "open" || is === "ask" || is === "mark";
  };
  const groups: MarkGroup[] = [];
  contents.forEach((content, c) => {
    if (content.is !== "text") return;
    const k = Number(content.text);
    groups.push({ cells: around(rows, cols, c, true).filter((v) => holds(v)), least: k, most: k });
  });
  const exactly = (cells: number[], k: number | null | undefined) => {
    if (k !== null && k !== undefined)
      groups.push({ cells: cells.filter((v) => holds(v)), least: k, most: k });
  };
  for (let r = 0; r < rows; r++)
    exactly(
      Array.from({ length: cols }, (_, k) => r * cols + k),
      s.rowCounts?.[r],
    );
  for (let k = 0; k < cols; k++)
    exactly(
      Array.from({ length: rows }, (_, r) => r * cols + k),
      s.colCounts?.[k],
    );
  const blocks = (h: number, w: number, least: number, most_: number) => {
    for (let r = 0; r + h <= rows; r++)
      for (let k = 0; k + w <= cols; k++) {
        const cells: number[] = [];
        for (let i = 0; i < h; i++) for (let j = 0; j < w; j++) cells.push((r + i) * cols + k + j);
        groups.push({ cells: cells.filter((v) => holds(v)), least, most: most_ });
      }
  };
  if (s.window)
    blocks(s.window.rows, s.window.cols, s.window.most ? 0 : s.window.marks, s.window.marks);
  if (s.noTouch) blocks(2, 2, 0, 1);
  if (total !== undefined)
    exactly(
      contents.map((_, c) => c),
      total,
    );
  return {
    size: contents.length,
    fixed: contents.map((content) =>
      content.is === "mark"
        ? true
        : content.is === "open" || content.is === "ask"
          ? undefined
          : false,
    ),
    groups,
  };
}

/** tourOf builds the numbered tour of a scene of rule tour, for the search. */
export function tourOf(s: PuzzlegridScene): TourPuzzle {
  const rows = s.cells.length;
  const cols = s.cells[0]!.length;
  const contents = s.cells.flat().map((v) => contentOf(v));
  return {
    open: contents.map((c) => c.is !== "none"),
    next: contents.map((_, c) => around(rows, cols, c, s.moves === "king")),
    given: contents.map((c) => (c.is === "text" ? Number(c.text) : undefined)),
  };
}

// --- the check ----------------------------------------------------------------------------------

function checkAt(
  value: unknown,
  path: string,
  rows: number,
  cols: number,
  problems: Problems,
): At | undefined {
  if (!Array.isArray(value) || value.length !== 2) {
    problems.push(`${path}: must be [row, column], counted from 1 at the top left`);
    return undefined;
  }
  const before = problems.length;
  const r = int(value[0], `${path}[0]`, problems, 1, rows);
  const c = int(value[1], `${path}[1]`, problems, 1, cols);
  return problems.length > before ? undefined : [r, c];
}

/** connected tells whether places, each [row, column], join into one piece by their sides. */
function connected(places: readonly At[]): boolean {
  const left = new Set(places.map(([r, c]) => key(r, c)));
  const todo = [places[0]!];
  left.delete(key(...places[0]!));
  for (let i = 0; i < todo.length; i++) {
    const [r, c] = todo[i]!;
    for (const [dr, dc] of [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ] as const) {
      const k = key(r + dr, c + dc);
      if (left.has(k)) {
        left.delete(k);
        todo.push([r + dr, c + dc]);
      }
    }
  }
  return left.size === 0;
}

function checkCell(cell: unknown, path: string, problems: Problems): void {
  if (cell === null || typeof cell === "string") {
    if (typeof cell === "string") {
      if ([...cell].length > 2) problems.push(`${path}: at most 2 characters`);
      if (cell === "?")
        problems.push(`${path}: write {"ask": true} for the place the question asks`);
    }
    return;
  }
  if (!isObj(cell)) {
    problems.push(
      `${path}: must be a text, null for no place, or an object with text, thing, mark, ask, tick or cross`,
    );
    return;
  }
  const kinds = ["text", "thing", "ask", "mark", "tick", "cross"];
  only(cell, kinds, path, problems);
  const has = kinds.filter((m) => cell[m] !== undefined);
  if (has.length !== 1) {
    problems.push(`${path}: holds one of text, thing, mark, ask, tick and cross`);
    return;
  }
  for (const m of ["tick", "cross"])
    if (cell[m] !== undefined && cell[m] !== true) problems.push(`${path}.${m}: must be true`);
  if (cell.text !== undefined) text(cell.text, `${path}.text`, problems, 2);
  if (cell.thing !== undefined) checkThing(cell.thing, `${path}.thing`, problems);
  if (cell.ask !== undefined && cell.ask !== true) problems.push(`${path}.ask: must be true`);
  if (cell.mark !== undefined && cell.mark !== true) problems.push(`${path}.mark: must be true`);
}

function checkSymbols(s: Obj, n_: number, problems: Problems): Sym[] {
  if (s.symbols === undefined)
    return Array.from({ length: n_ }, (_, i) => ({ text: String(i + 1) }));
  const out: Sym[] = [];
  list(s.symbols, "symbols", problems, n_, n_).forEach((v, i) => {
    const path = `symbols[${i}]`;
    let sym: Sym | undefined;
    if (typeof v === "string" && !isObject(v)) {
      if (v === "" || [...v].length > 2)
        problems.push(`${path}: must be a text of 1 or 2 characters, or a thing`);
      else sym = { text: v };
    } else {
      const before = problems.length;
      checkThing(v, path, problems);
      if (problems.length > before) return;
      if (isObj(v) && !("shape" in v || "ball" in v))
        problems.push(`${path}: a symbol is a text, an object, a shape or a ball`);
      else sym = { thing: v as Thing };
    }
    if (!sym) return;
    const twice = out.findIndex((o) => thingKey(o) === thingKey(sym));
    if (twice >= 0) problems.push(`${path}: is the same as symbols[${twice}]`);
    out.push(sym);
  });
  return out;
}

function checkRegions(s: Obj, n_: number, problems: Problems): number[] | undefined {
  const before = problems.length;
  const rows = list(s.regions, "regions", problems, n_, n_);
  rows.forEach((row, r) => {
    if (typeof row !== "string" || [...row].length !== n_)
      problems.push(
        `regions[${r}]: must be a text of ${n_} letters, one for each place of row ${r + 1}`,
      );
  });
  if (problems.length > before) return undefined;
  const ids = regionIds(rows as string[]);
  const names = [...new Set((rows as string[]).join(""))];
  if (names.length !== n_)
    problems.push(`regions: name ${n_} regions, one for each symbol; they name ${names.length}`);
  names.forEach((name, g) => {
    const places: At[] = [];
    ids.forEach((id, c) => {
      if (id === g) places.push([Math.floor(c / n_) + 1, (c % n_) + 1]);
    });
    if (places.length !== n_)
      problems.push(
        `regions: the region "${name}" has ${places.length} place${places.length === 1 ? "" : "s"}, and each has ${n_}`,
      );
    else if (!connected(places))
      problems.push(`regions: the region "${name}" is in more than one piece`);
  });
  return problems.length > before ? undefined : ids;
}

function checkCages(s: Obj, n_: number, values: number[], problems: Problems): void {
  const taken = new Map<string, number>();
  const low = Math.min(...values);
  const high = Math.max(...values);
  list(s.cages, "cages", problems, 1, 30).forEach((cage, i) => {
    const path = `cages[${i}]`;
    if (!isObj(cage)) {
      problems.push(`${path}: must be a cage with cells and sum`);
      return;
    }
    only(cage, ["cells", "sum"], path, problems);
    const places: At[] = [];
    list(cage.cells, `${path}.cells`, problems, 1, mostCage).forEach((v, j) => {
      const at = checkAt(v, `${path}.cells[${j}]`, n_, n_, problems);
      if (!at) return;
      const other = taken.get(key(...at));
      if (other !== undefined)
        problems.push(
          `${path}.cells[${j}]: row ${at[0]}, column ${at[1]} is in ${other === i ? "this cage already" : `cages[${other}]`}`,
        );
      else {
        taken.set(key(...at), i);
        places.push(at);
      }
    });
    const before = problems.length;
    const sum = int(cage.sum, `${path}.sum`, problems, 1, 99);
    if (problems.length > before || places.length === 0) return;
    if (!connected(places)) problems.push(`${path}.cells: a cage's places join by their sides`);
    if (sum < places.length * low || sum > places.length * high)
      problems.push(
        `${path}.sum: ${places.length} places hold from ${places.length * low} to ${places.length * high}`,
      );
  });
}

function checkSigns(s: Obj, n_: number, problems: Problems): void {
  const seen = new Set<string>();
  list(s.signs, "signs", problems, 1, 2 * n_ * (n_ - 1)).forEach((sign, i) => {
    const path = `signs[${i}]`;
    if (!isObj(sign)) {
      problems.push(`${path}: must be a sign with cells and sign`);
      return;
    }
    only(sign, ["cells", "sign"], path, problems);
    oneOf(sign.sign, ["<", ">"], `${path}.sign`, problems);
    const pair = list(sign.cells, `${path}.cells`, problems, 2, 2).map((v, j) =>
      checkAt(v, `${path}.cells[${j}]`, n_, n_, problems),
    );
    const [a, b] = pair;
    if (!a || !b) return;
    if (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) !== 1) {
      problems.push(`${path}.cells: a sign stands between two places beside each other`);
      return;
    }
    const k = [key(...a), key(...b)].sort((x, y) => x.localeCompare(y)).join(" ");
    if (seen.has(k)) problems.push(`${path}.cells: another sign stands between these places`);
    seen.add(k);
  });
}

function checkSeen(s: Obj, n_: number, problems: Problems): void {
  if (!isObj(s.seen)) {
    problems.push("seen: must be an object with top, bottom, left or right");
    return;
  }
  only(s.seen, sideNames, "seen", problems, "seen");
  const given = sideNames.filter((side) => (s.seen as Obj)[side] !== undefined);
  if (given.length === 0) problems.push("seen: give top, bottom, left or right");
  for (const side of given)
    list((s.seen as Obj)[side], `seen.${side}`, problems, n_, n_).forEach((v, k) => {
      if (v !== null) int(v, `seen.${side}[${k}]`, problems, 1, n_);
    });
}

/** checkLatin holds a Latin square's givens to its rule, and its members to their limits. */
function checkLatin(s: Obj, cells: PuzzleCell[][], problems: Problems): void {
  const n_ = cells.length;
  if (cells[0]!.length !== n_) problems.push(`cells: a latin grid is square, ${n_} by ${n_}`);
  if (n_ < 3) problems.push("cells: a latin grid has 3 rows or more");
  const before = problems.length;
  const symbols = checkSymbols(s, n_, problems);
  if (problems.length > before) return;
  const values = valuesOf(symbols);
  for (const m of ["cages", "signs", "seen"])
    if (s[m] !== undefined && !values)
      problems.push(`${m}: needs symbols that are whole numbers, as the digits 1 to ${n_}`);
  const regions = s.regions === undefined ? undefined : checkRegions(s, n_, problems);
  if (s.cages !== undefined && values) checkCages(s, n_, values, problems);
  if (s.signs !== undefined && values) checkSigns(s, n_, problems);
  if (s.seen !== undefined && values) checkSeen(s, n_, problems);
  if (problems.length > before) return;
  const given: (number | undefined)[] = [];
  cells.forEach((row, r) => {
    row.forEach((cell, c) => {
      const path = `cells[${r}][${c}]`;
      const content = contentOf(cell);
      if (content.is === "none") problems.push(`${path}: a latin grid has every place`);
      if (content.is === "mark") problems.push(`${path}: only a grid of rule marks holds marks`);
      const sym = symbolAt(content, symbols);
      if ((content.is === "text" || content.is === "thing") && sym === undefined)
        problems.push(`${path}: is none of the symbols`);
      given.push(sym);
    });
  });
  if (problems.length > before) return;
  const say = (sym: number) => {
    const v = symbols[sym]!;
    return "text" in v ? `"${v.text}"` : article(wordOf(v.thing));
  };
  const twice = (places: number[], where: string) => {
    const at = new Map<number, number>();
    for (const c of places) {
      const sym = given[c];
      if (sym === undefined) continue;
      if (at.has(sym))
        problems.push(
          `cells[${Math.floor(c / n_)}][${c % n_}]: ${say(sym)} stands in ${where} twice`,
        );
      at.set(sym, c);
    }
  };
  for (let r = 0; r < n_; r++)
    twice(
      Array.from({ length: n_ }, (_, c) => r * n_ + c),
      `row ${r + 1}`,
    );
  for (let c = 0; c < n_; c++)
    twice(
      Array.from({ length: n_ }, (_, r) => r * n_ + c),
      `column ${c + 1}`,
    );
  if (regions)
    for (let g = 0; g < n_; g++)
      twice(
        regions.flatMap((id, c) => (id === g ? [c] : [])),
        `the region "${[...new Set((s.regions as string[]).join(""))][g]}"`,
      );
  const v = values ?? [];
  (s.cages as Cage[] | undefined)?.forEach((cage, i) => {
    const got = cage.cells.map((at) => given[(at[0] - 1) * n_ + at[1] - 1]);
    const sum = got.reduce<number>((t, sym) => t + (sym === undefined ? 0 : v[sym]!), 0);
    const open = got.filter((sym) => sym === undefined).length;
    if (sum + open * Math.min(...v) > cage.sum || (open === 0 && sum !== cage.sum))
      problems.push(
        `cages[${i}].sum: the digits given in the cage already make it ${open === 0 ? sum : `more than ${cage.sum}`}`,
      );
  });
  (s.signs as Sign[] | undefined)?.forEach((sign, i) => {
    const [a, b] = sign.cells.map((at) => given[(at[0] - 1) * n_ + at[1] - 1]);
    if (a === undefined || b === undefined) return;
    if (sign.sign === "<" ? v[a]! >= v[b]! : v[a]! <= v[b]!)
      problems.push(`signs[${i}]: the digits given break the sign`);
  });
}

/** checkMarks holds a grid of marks to its rule, and its members to their limits. */
function checkMarks(s: Obj, cells: PuzzleCell[][], problems: Problems): void {
  const rows = cells.length;
  const cols = cells[0]!.length;
  const before = problems.length;
  if (s.mark !== undefined) checkThing(s.mark, "mark", problems);
  if (isObj(s.mark) && ("ask" in s.mark || "empty" in s.mark))
    problems.push("mark: a mark is a thing that can be seen, not ask or empty");
  for (const [m, count, most_] of [
    ["rowCounts", rows, cols],
    ["colCounts", cols, rows],
  ] as const)
    if (s[m] !== undefined)
      list(s[m], m, problems, count, count).forEach((v, k) => {
        if (v !== null) int(v, `${m}[${k}]`, problems, 0, most_);
      });
  if (s.window !== undefined) {
    const w = s.window;
    if (!isObj(w)) problems.push("window: must be an object with rows, cols and marks");
    else {
      only(w, ["rows", "cols", "marks", "most"], "window", problems, "a window");
      const h = int(w.rows, "window.rows", problems, 1, rows);
      const k = int(w.cols, "window.cols", problems, 1, cols);
      int(w.marks, "window.marks", problems, 0, h * k);
      if (w.most !== undefined && typeof w.most !== "boolean")
        problems.push("window.most: must be true or false");
      if (h * k === 1) problems.push("window: a window holds two places or more");
    }
  }
  if (s.noTouch !== undefined && typeof s.noTouch !== "boolean")
    problems.push("noTouch: must be true or false");
  const counts = cells.flat().some((c) => contentOf(c).is === "text");
  if (!counts && !s.rowCounts && !s.colCounts && !s.window && s.noTouch !== true)
    problems.push(
      "rule: a grid of marks needs counts in places, rowCounts, colCounts, a window or noTouch",
    );
  if (problems.length > before) return;
  const contents = cells.flat().map((v) => contentOf(v));
  contents.forEach((content, c) => {
    const path = `cells[${Math.floor(c / cols)}][${c % cols}]`;
    if (content.is === "thing")
      problems.push(`${path}: a grid of marks holds counts and marks, not things`);
    if (content.is !== "text") return;
    if (!/^[0-8]$/.test(content.text)) {
      problems.push(`${path}: a number in a grid of marks counts the places round it, 0 to 8`);
      return;
    }
    const k = Number(content.text);
    const round = around(rows, cols, c, true);
    const may = round.filter((x) => ["open", "ask", "mark"].includes(contents[x]!.is)).length;
    const marked = round.filter((x) => contents[x]!.is === "mark").length;
    if (k > may)
      problems.push(`${path}: counts ${k}, and only ${may} places round it can hold a mark`);
    if (marked > k) problems.push(`${path}: counts ${k}, and ${marked} marks round it are given`);
  });
  if (problems.length > before) return;
  const puzzle = marksOf(s as unknown as PuzzlegridScene);
  for (const g of puzzle.groups) {
    const marked = g.cells.filter((c) => puzzle.fixed[c] === true).length;
    if (marked > g.most || g.cells.length < g.least) {
      problems.push(
        g.cells.length < g.least
          ? "cells: a count asks for more marks than its places can hold"
          : "cells: the marks given are more than a count, a window or noTouch allows",
      );
      return;
    }
  }
}

/**
 * checkTicks holds the ticks and crosses of a table of who has what to one item for each child:
 * no line ticked twice, and each line with no tick keeps an empty place whose crossing line has
 * no tick either, where its tick can still go. table says which of several tables it reads.
 */
function checkTicks(
  contents: readonly (readonly string[])[],
  problems: Problems,
  table = "",
): void {
  const n_ = contents.length;
  for (const [line, at] of [
    ["row", (k: number, j: number) => contents[k]![j]!],
    ["column", (k: number, j: number) => contents[j]![k]!],
  ] as const) {
    const ticked = (k: number) => Array.from({ length: n_ }, (_, j) => at(k, j) === "tick");
    const across = (j: number) => Array.from({ length: n_ }, (_, k) => at(k, j)).includes("tick");
    for (let k = 0; k < n_; k++) {
      const ticks = ticked(k).filter(Boolean).length;
      if (ticks > 1)
        problems.push(`cells: ${line} ${k + 1}${table} holds two ticks; each child has one item`);
      const room = Array.from({ length: n_ }, (_, j) => j).some(
        (j) => at(k, j) === "open" && !across(j),
      );
      if (ticks === 0 && !room)
        problems.push(
          `cells: ${line} ${k + 1}${table} has no place left for its tick; each child has one item`,
        );
    }
  }
}

/** checkMatch holds a table of who has what to its rule: names and items, one each a row and a column. */
function checkMatch(s: Obj, cells: PuzzleCell[][], problems: Problems): void {
  const rows = cells.length;
  const cols = cells[0]!.length;
  const three = s.third !== undefined;
  const two = s.second !== undefined;
  if (three && !two) {
    problems.push("third: a third list stands beside a second one; give second");
    return;
  }
  if (s.stacked !== undefined) {
    if (s.stacked !== true) problems.push("stacked: must be true, or left out");
    if (!two) problems.push("stacked: puts the table of second below the first; give second");
    if (three)
      problems.push(
        "stacked: only a table with second alone is stacked; leave out stacked or third",
      );
  }
  const tables = three ? 3 : 2;
  const mostRows = three ? mostOfThree : mostMatch;
  const paired = cols === tables * rows && rows >= 3 && rows <= mostRows;
  if (two && !paired)
    problems.push(
      three
        ? `cells: a table of rule match with third has 3 or ${mostOfThree} rows, one for each child, and three times as many columns, a third for each of items, second and third`
        : `cells: a table of rule match with second has 3 to ${mostMatch} rows, one for each child, and twice as many columns, the first half for items and the second half for second`,
    );
  if (!two && (rows !== cols || rows > mostMatch))
    problems.push(
      `cells: a table of rule match is square, 2 to ${mostMatch} a side, one row for each child and one column for each item`,
    );
  const contents = cells.map((row) => row.map((cell) => contentOf(cell).is));
  contents.forEach((row, r) => {
    row.forEach((is, c) => {
      if (is !== "open" && is !== "tick" && is !== "cross")
        problems.push(
          `cells[${r}][${c}]: a place of a table of rule match is empty, "", or holds a tick or a cross`,
        );
    });
  });
  if (two && paired)
    (three
      ? ["first", "second", "third"]
      : s.stacked
        ? ["upper", "lower"]
        : ["left", "right"]
    ).forEach((table, t) => {
      checkTicks(
        contents.map((row) => row.slice(t * rows, (t + 1) * rows)),
        problems,
        ` of the ${table} table`,
      );
    });
  else if (!two && rows === cols) checkTicks(contents, problems);
  const names = list(s.names, "names", problems, rows, rows);
  names.forEach((v, i) => {
    const path = `names[${i}]`;
    const name = text(v, path, problems, longestName);
    if (name !== "" && !/^[A-Z][a-z]*$/.test(name))
      problems.push(`${path}: a name is one word that starts with a capital, as "Ana"`);
    const twice = names.indexOf(v);
    if (twice < i) problems.push(`${path}: is names[${twice}] again`);
  });
  checkItems(s, "items", two ? rows : cols, problems);
  if (!two) return;
  const before = problems.length;
  checkItems(s, "second", rows, problems);
  if (three) checkItems(s, "third", rows, problems);
  if (problems.length > before) return;
  // A clue names an item by its word alone, so a word of one list stands for nothing of the other.
  const g = s as unknown as PuzzlegridScene;
  const known: { word: string; path: string }[] = itemsOf(g).map((v, i) => ({
    word: plainWord(v),
    path: `items[${i}]`,
  }));
  for (const name of ["second", "third"] as const)
    itemsOf(g, name).forEach((v, i) => {
      const [word, path] = [plainWord(v), `${name}[${i}]`];
      const twice = known.find((o) => o.word === word);
      if (twice) problems.push(`${path}: is ${twice.path} again`);
      known.push({ word, path });
    });
}

/** checkItems reads a list of a table of who has what: things or short words, none twice. */
function checkItems(s: Obj, of: ListName, count: number, problems: Problems): void {
  const seen: string[] = [];
  list(s[of], of, problems, count, count).forEach((v, i) => {
    const path = `${of}[${i}]`;
    if (typeof v === "string" && !isObject(v)) {
      if (!/^[a-z][a-z -]*$/.test(v) || [...v].length > longestWord)
        problems.push(
          `${path}: "${v}" is no object of the list, nor a word of small letters, at most ${longestWord}`,
        );
    } else {
      const before = problems.length;
      checkThing(v, path, problems);
      if (problems.length > before) return;
      if (isObj(v) && ("ask" in v || "empty" in v))
        problems.push(`${path}: an item is a thing that can be seen, not ask or empty`);
    }
    const k = thingKey(v);
    const twice = seen.indexOf(k);
    if (twice >= 0) problems.push(`${path}: is ${of}[${twice}] again`);
    seen.push(k);
  });
}

/** checkTour holds a tour's numbers to its rule, and its members to their limits. */
function checkTour(s: Obj, cells: PuzzleCell[][], problems: Problems): void {
  const cols = cells[0]!.length;
  if (s.moves !== undefined) oneOf(s.moves, ["side", "king"], "moves", problems);
  const contents = cells.flat().map((v) => contentOf(v));
  const last = contents.filter((c) => c.is !== "none").length;
  if (last < 4) problems.push("cells: a tour visits 4 places or more");
  const at = new Map<number, number>();
  contents.forEach((content, c) => {
    const path = `cells[${Math.floor(c / cols)}][${c % cols}]`;
    if (content.is === "mark" || content.is === "thing")
      problems.push(
        `${path}: a tour holds numbers, not ${content.is === "mark" ? "marks" : "things"}`,
      );
    if (content.is !== "text") return;
    const k = Number(content.text);
    if (!/^[1-9][0-9]?$/.test(content.text) || k > last) {
      problems.push(`${path}: a tour numbers its ${last} places from 1 to ${last}`);
      return;
    }
    if (at.has(k)) {
      const o = at.get(k)!;
      problems.push(`${path}: ${k} stands in cells[${Math.floor(o / cols)}][${o % cols}] too`);
    }
    at.set(k, c);
  });
  if (problems.length > 0) return;
  const king = s.moves === "king";
  const ks = [...at.keys()].sort((a, b) => a - b);
  ks.slice(1).forEach((k, i) => {
    const j = ks[i]!;
    const a = at.get(j)!;
    const b = at.get(k)!;
    const dr = Math.abs(Math.floor(a / cols) - Math.floor(b / cols));
    const dc = Math.abs((a % cols) - (b % cols));
    const steps = king ? Math.max(dr, dc) : dr + dc;
    if (steps > k - j)
      problems.push(
        `cells[${Math.floor(b / cols)}][${b % cols}]: ${k} stands ${steps} steps from ${j}, more than ${k - j}`,
      );
  });
}

// --- drawing ------------------------------------------------------------------------------------

/** sizeOf is the side of a place: 68 px, less for a grid of more columns. */
function sizeOf(cols: number): number {
  return Math.min(68, Math.floor(520 / cols));
}

/** cagePath outlines a cage's places, dashed, d px inside its edge. */
function cagePath(cells: readonly At[], s: number, d: number): string {
  const set = new Set(cells.map(([r, c]) => key(r, c)));
  const has = (r: number, c: number) => set.has(key(r, c));
  const end = (side: boolean, across: boolean) => (!side ? d : across ? -d : 0);
  let out = "";
  const line = (a: P, b: P) => {
    out += `M${n(a.x)} ${n(a.y)}L${n(b.x)} ${n(b.y)}`;
  };
  for (const [r, c] of cells) {
    const x0 = (c - 1) * s;
    const y0 = (r - 1) * s;
    const x1 = c * s;
    const y1 = r * s;
    if (!has(r - 1, c))
      line(
        { x: x0 + end(has(r, c - 1), has(r - 1, c - 1)), y: y0 + d },
        { x: x1 - end(has(r, c + 1), has(r - 1, c + 1)), y: y0 + d },
      );
    if (!has(r + 1, c))
      line(
        { x: x0 + end(has(r, c - 1), has(r + 1, c - 1)), y: y1 - d },
        { x: x1 - end(has(r, c + 1), has(r + 1, c + 1)), y: y1 - d },
      );
    if (!has(r, c - 1))
      line(
        { x: x0 + d, y: y0 + end(has(r - 1, c), has(r - 1, c - 1)) },
        { x: x0 + d, y: y1 - end(has(r + 1, c), has(r + 1, c - 1)) },
      );
    if (!has(r, c + 1))
      line(
        { x: x1 - d, y: y0 + end(has(r - 1, c), has(r - 1, c + 1)) },
        { x: x1 - d, y: y1 - end(has(r + 1, c), has(r + 1, c + 1)) },
      );
  }
  return out;
}

const firstOf = (cells: readonly At[]) => [...cells].sort((a, b) => a[0] - b[0] || a[1] - b[1])[0]!;

function drawSign(pen: Pen, sign: Sign, s: number): void {
  const [a, b] = sign.cells;
  const small = sign.sign === "<" ? a : b;
  const big = sign.sign === "<" ? b : a;
  const cx = ((a[1] + b[1]) / 2 - 0.5) * s;
  const cy = ((a[0] + b[0]) / 2 - 0.5) * s;
  const u = { x: small[1] - big[1], y: small[0] - big[0] };
  const p = { x: -u.y, y: u.x };
  pen.el("circle", { cx, cy, r: 12.5, fill: ground, stroke: ink, "stroke-width": 1.6 });
  pen.el("path", {
    class: "sign",
    d: poly(
      [
        { x: cx - u.x * 4 + p.x * 7, y: cy - u.y * 4 + p.y * 7 },
        { x: cx + u.x * 5.5, y: cy + u.y * 5.5 },
        { x: cx - u.x * 4 - p.x * 7, y: cy - u.y * 4 - p.y * 7 },
      ],
      false,
    ),
    fill: "none",
    stroke: ink,
    "stroke-width": 3,
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
  });
}

type Box = { x0: number; y0: number; x1: number; y1: number };

const placeWords = (at: At) => `(${at[0]}, ${at[1]})`;

/** blockWords names a set of places: a block of rows and columns, or the places one by one. */
function blockWords(places: readonly At[]): string {
  const rs = places.map((p) => p[0]);
  const cs = places.map((p) => p[1]);
  const [r0, r1, c0, c1] = [Math.min(...rs), Math.max(...rs), Math.min(...cs), Math.max(...cs)];
  const span = (a: number, b: number, one: string) =>
    a === b ? `${one} ${a}` : `${one}s ${a} to ${b}`;
  if ((r1 - r0 + 1) * (c1 - c0 + 1) === places.length && places.length > 1)
    return `${span(r0, r1, "row")} and ${span(c0, c1, "column")}`;
  return listOf([...places].sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((v) => placeWords(v)));
}

/** The size of a name or a word of a table of rule match, and the room left beside it. */
const labelSize = 20;
const wordSize = 16;
const labelGap = 12;
/** The room between two tables side by side, and from a table to the words above the one below it. */
const tableGap = 28;
const lineGap = 14;
/** The side of a place of three tables: the least where some stand side by side, and the largest by how many do. */
const leastPlace = 40;
const largestPlace: Record<1 | 2 | 3, number> = { 1: 44, 2: 60, 3: 68 };
/** The least room for the words above one of several tables, two lines of them, and how small three lists of them may be written side by side. */
const leastHead = 54;
const leastWord = 12;
/** The widest a picture is. */
const widest = 640;

/** A table of one list and of more children than this fits a narrow sheet, its long words in two lines. */
const fitOver = 4;

/** nameRoom is how far a table's names reach left of its rows. */
function nameRoom(pen: Pen, g: PuzzlegridScene): number {
  const longest = Math.max(...(g.names ?? []).map((v) => [...pen.tongue.own(v)].length));
  return labelGap + longest * labelSize * 0.62;
}

/** widestWord is how wide the widest word of a list is drawn; 0 for a list that holds a thing. */
function widestWord(pen: Pen, items: readonly Item[]): number {
  const wide = items.map((v) =>
    "text" in v ? textWidth(pen.tongue.own(v.text), wordSize) : Number.NaN,
  );
  return wide.some((w) => Number.isNaN(w)) ? 0 : Math.max(0, ...wide);
}

/** widestAt is the room a word has over a column of side s where the words stand in two lines. */
const widestAt = (s: number) => 2 * s - 12;

/**
 * lineSize is the side of a place of so many tables side by side: what a sheet so wide has room
 * for, from a side down, the last word above them too, which may reach past its column. One table
 * by itself is any of those that stand under one another.
 */
function lineSize(
  pen: Pen,
  g: PuzzlegridScene,
  tables: 1 | 2 | 3,
  wide: number,
  from: number,
): number {
  const cols = tables * g.cells.length;
  const room = wide - nameRoom(pen, g) - (tables - 1) * tableGap - 3;
  const last = tables === 1 ? listsOf(g) : [itemsOf(g, listNames[tables - 1])];
  const word = Math.max(...last.map((items) => widestWord(pen, items)));
  let s = from;
  while (cols * s + Math.max(0, (Math.min(word, widestAt(s)) - s) / 2) > room) s--;
  return s;
}

/** How a grid's tables stand: the side of a place, the room for the words above a table, and each table's corner. */
type Layout = { s: number; head: number; tables: P[] };

/**
 * layoutOf lays out a grid's tables. One stands by itself, two side by side, or stacked, one under
 * the other, each as large as one by itself: on a narrow sheet a stacked table, and one of five
 * children, whose places are drawn at a size that fits it. Three stand in one
 * line where the sheet, wide or narrow, has room for places of leastPlace and for words no smaller
 * than leastWord, else the third below the first where it has that room, else all under one another.
 */
function layoutOf(pen: Pen, g: PuzzlegridScene): Layout {
  const rows = g.cells.length;
  const cols = g.cells[0]!.length;
  const lines = (perLine: number, s: number, head: number): Layout => ({
    s,
    head,
    tables: listsOf(g).map((_, t) => ({
      x: (t % perLine) * (rows * s + tableGap),
      y: Math.floor(t / perLine) * (rows * s + lineGap + head),
    })),
  });
  const full = widest - 2 * margin;
  if (g.stacked || (g.rule === "match" && !g.second && rows > fitOver)) {
    const full = sizeOf(rows);
    const s = pen.tongue.narrow ? lineSize(pen, g, 1, narrowWide, full) : full;
    return lines(1, s, Math.max(s, leastHead));
  }
  if (!g.second) return { s: sizeOf(cols), head: sizeOf(cols), tables: [{ x: 0, y: 0 }] };
  if (!g.third) {
    const s = lineSize(pen, g, 2, full, sizeOf(cols));
    return lines(2, s, Math.max(s, leastHead));
  }
  const wide = pen.tongue.narrow ? narrowWide : full;
  const word = Math.max(...listsOf(g).map((items) => widestWord(pen, items)));
  for (const perLine of [3, 2] as const) {
    const s = lineSize(pen, g, perLine, wide, largestPlace[perLine]);
    if (s >= leastPlace && (word * leastWord) / wordSize <= widestAt(s))
      return lines(perLine, s, Math.max(s, leastHead));
  }
  return lines(1, largestPlace[1], leastHead);
}

/**
 * drawLabels writes a table's names left of its rows and its items above its columns, and grows
 * box. Each further list stands above its table, and the names again left of one below the first;
 * of several tables, and of one of five children, a list of words with one too wide for its column is
 * written in two lines, every other word lower, and across three tables too, so that no two words meet.
 */
function drawLabels(pen: Pen, g: PuzzlegridScene, { s, head, tables }: Layout, box: Box): void {
  const lists = listsOf(g);
  lists.forEach((items, t) => {
    const { x, y } = tables[t]!;
    if (x === 0)
      (g.names ?? []).forEach((name, r) => {
        const shown = pen.tongue.own(name);
        pen.text(-labelGap, y + (r + 0.5) * s, shown, { size: labelSize, anchor: "end" });
        box.x0 = Math.min(box.x0, -labelGap - [...shown].length * labelSize * 0.62);
      });
    const lines = (lists.length > 1 || items.length > fitOver) && widestWord(pen, items) > s - 8;
    const lower = lists.length > 2 ? t * items.length : 0;
    items.forEach((item, k) => {
      const cx = x + (k + 0.5) * s;
      if ("thing" in item) {
        drawThing(pen, item.thing, cx, y - head / 2, s * 0.66);
        return;
      }
      // A word of another language may be longer than its column: it is written smaller to fit.
      const shown = pen.tongue.own(item.text);
      const wide = textWidth(shown, wordSize);
      const most = lines ? widestAt(s) : s - 4;
      const off = (k + lower) % 2 === 0 ? -12 : 12;
      pen.text(cx, y - head / 2 + (lines ? off : 0), shown, {
        size: wide > most ? Math.floor((wordSize * most) / wide) : wordSize,
      });
      if (lines) box.x1 = Math.max(box.x1, cx + Math.min(wide, most) / 2);
    });
  });
  box.y0 = Math.min(box.y0, -head);
}

/** drawTick draws a tick or a cross of a table of who has what, centred in its place. */
function drawTick(pen: Pen, is: "tick" | "cross", cx: number, cy: number, s: number): void {
  const k = s * 0.2;
  const d =
    is === "tick"
      ? `M${n(cx - k)} ${n(cy)}L${n(cx - k * 0.3)} ${n(cy + k * 0.75)}L${n(cx + k)} ${n(cy - k * 0.8)}`
      : `M${n(cx - k)} ${n(cy - k)}L${n(cx + k)} ${n(cy + k)}M${n(cx + k)} ${n(cy - k)}L${n(cx - k)} ${n(cy + k)}`;
  pen.el("path", {
    class: is,
    d,
    fill: "none",
    stroke: ink,
    "stroke-width": 4,
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
  });
}

export const puzzlegrid: Kind = {
  kind: "puzzlegrid",
  members,
  languages: ["en", "ru"],
  check(scene: Obj, problems: Problems) {
    only(scene, members, "scene", problems);
    const before = problems.length;
    const rule = oneOf(scene.rule, rules, "rule", problems);
    if (problems.length > before) return;
    for (const r of rules)
      if (r !== rule)
        for (const m of own[r])
          if (scene[m] !== undefined && !own[rule].includes(m))
            problems.push(`${m}: only a grid of rule ${r} has ${m}`);
    const rowsList = list(scene.cells, "cells", problems, 2, most);
    const mostCols =
      rule !== "match" || (scene.second === undefined && scene.third === undefined)
        ? most
        : scene.third === undefined
          ? 2 * mostMatch
          : 3 * mostOfThree;
    let cols = 0;
    rowsList.forEach((row, r) => {
      const cells = list(row, `cells[${r}]`, problems, 2, mostCols);
      if (r === 0) cols = cells.length;
      else if (cells.length !== cols)
        problems.push(`cells[${r}]: must hold ${cols} places, as cells[0] does`);
      cells.forEach((cell, c) => {
        checkCell(cell, `cells[${r}][${c}]`, problems);
      });
    });
    if (problems.length > before) return;
    const cells = scene.cells as PuzzleCell[][];
    if (rule !== "match")
      cells.forEach((row, r) => {
        row.forEach((cell, c) => {
          const is = contentOf(cell).is;
          if (is === "tick" || is === "cross")
            problems.push(`cells[${r}][${c}]: only a table of rule match holds ticks and crosses`);
        });
      });
    if (problems.length > before) return;
    if (rule === "latin") checkLatin(scene, cells, problems);
    else if (rule === "marks") checkMarks(scene, cells, problems);
    else if (rule === "match") checkMatch(scene, cells, problems);
    else checkTour(scene, cells, problems);
  },
  draw(scene: Obj, pen: Pen) {
    const g = scene as unknown as PuzzlegridScene;
    const rows = g.cells.length;
    const cols = g.cells[0]!.length;
    const layout = layoutOf(pen, g);
    const { s, tables } = layout;
    // Of several tables, each has as many columns as rows and stands at a corner of its own.
    const across = g.second ? rows : cols;
    const tableOf = (c: number) => Math.floor(c / across);
    const left = (c: number) => tables[tableOf(c)]!.x + (c % across) * s;
    const top = (r: number, c: number) => tables[tableOf(c)]!.y + r * s;
    const sub = pen.sub();
    const contents = g.cells.map((row) => row.map((v) => contentOf(v)));
    const inBoard = (r: number, c: number) =>
      r >= 1 && r <= rows && c >= 1 && c <= cols && contents[r - 1]![c - 1]!.is !== "none";
    const region = g.regions ? regionIds(g.regions) : undefined;
    // the places' ground
    contents.forEach((row, r) => {
      row.forEach((content, c) => {
        const count = g.rule === "marks" && content.is === "text";
        sub.el("rect", {
          class: content.is === "none" ? "none" : "place",
          x: left(c),
          y: top(r, c),
          width: s,
          height: s,
          fill: content.is === "none" ? colors.gray.fill : count ? soft : ground,
        });
      });
    });
    // thin lines between places, thick ones between regions and round the board
    const thin: string[] = [];
    const thick: string[] = [];
    const edge = (a: P, b: P) => `M${n(a.x)} ${n(a.y)}L${n(b.x)} ${n(b.y)}`;
    for (let r = 1; r <= rows; r++)
      for (let c = 1; c <= cols; c++) {
        if (!inBoard(r, c)) continue;
        for (const [dr, dc] of [
          [0, 1],
          [1, 0],
          [0, -1],
          [-1, 0],
        ] as const) {
          const rr = r + dr;
          const cc = c + dc;
          const x = left(c - 1);
          const y = top(r - 1, c - 1);
          const a: P = { x: dc === 1 ? x + s : x, y: dr === 1 ? y + s : y };
          const b: P = dc !== 0 ? { x: a.x, y: a.y + s } : { x: a.x + s, y: a.y };
          if (!inBoard(rr, cc) || tableOf(c - 1) !== tableOf(cc - 1)) thick.push(edge(a, b));
          else if (dr + dc > 0) {
            const apart =
              region && region[(r - 1) * cols + c - 1] !== region[(rr - 1) * cols + cc - 1];
            (apart ? thick : thin).push(edge(a, b));
          }
        }
      }
    if (thin.length > 0)
      sub.el("path", {
        d: thin.join(""),
        stroke: ink,
        "stroke-width": 1.6,
        "stroke-linecap": "square",
      });
    // cages, dashed inside their places, with their sums
    const labels: { at: At; sum: number }[] = [];
    for (const cage of g.cages ?? []) {
      sub.el("path", {
        class: "cage",
        d: cagePath(cage.cells, s, 5.5),
        fill: "none",
        stroke: ink,
        "stroke-width": 1.6,
        "stroke-dasharray": "4 3",
      });
      labels.push({ at: firstOf(cage.cells), sum: cage.sum });
    }
    sub.el("path", {
      d: thick.join(""),
      stroke: ink,
      "stroke-width": 4.5,
      "stroke-linecap": "round",
    });
    for (const { at, sum } of labels) {
      const t = String(sum);
      const w = t.length * 9.8 + 5;
      sub.el("rect", {
        x: (at[1] - 1) * s + 3.5,
        y: (at[0] - 1) * s + 3.5,
        width: w,
        height: 20,
        fill: ground,
      });
      sub.text((at[1] - 1) * s + 6, (at[0] - 1) * s + 13.5, t, { size: 17, anchor: "start" });
    }
    for (const sign of g.signs ?? []) drawSign(sub, sign, s);
    // the contents
    const mark = g.mark ?? defaultMark;
    contents.forEach((row, r) => {
      row.forEach((content, c) => {
        const cx = left(c) + s / 2;
        const cy = top(r, c) + s / 2;
        if (content.is === "ask") drawThing(sub, { ask: true }, cx, cy, s * 0.62);
        else if (content.is === "mark") drawThing(sub, mark, cx, cy, s * 0.62);
        else if (content.is === "thing") drawThing(sub, content.thing, cx, cy, s * 0.66);
        else if (content.is === "tick" || content.is === "cross")
          drawTick(sub, content.is, cx, cy, s);
        else if (content.is === "text")
          sub.text(cx, cy, content.text, { size: content.text.length > 1 ? s * 0.4 : s * 0.46 });
      });
    });
    // numbers outside the grid
    const box: Box = {
      x0: -3,
      y0: -3,
      x1: Math.max(...tables.map((t) => t.x)) + across * s + 3,
      y1: Math.max(...tables.map((t) => t.y)) + rows * s + 3,
    };
    const outside = (x: number, y: number, v: number | null) => {
      if (v === null) return;
      sub.text(x, y, String(v), { size: 20 });
      box.x0 = Math.min(box.x0, x - 12);
      box.x1 = Math.max(box.x1, x + 12);
      box.y0 = Math.min(box.y0, y - 13);
      box.y1 = Math.max(box.y1, y + 13);
    };
    const along = (vs: readonly (number | null)[] | undefined, at: (k: number) => P) => {
      vs?.forEach((v, k) => {
        const p = at(k);
        outside(p.x, p.y, v);
      });
    };
    along(g.seen?.top, (k) => ({ x: (k + 0.5) * s, y: -22 }));
    along(g.seen?.bottom, (k) => ({ x: (k + 0.5) * s, y: rows * s + 22 }));
    along(g.seen?.left, (k) => ({ x: -22, y: (k + 0.5) * s }));
    along(g.seen?.right, (k) => ({ x: cols * s + 22, y: (k + 0.5) * s }));
    along(g.rowCounts, (k) => ({ x: cols * s + 22, y: (k + 0.5) * s }));
    along(g.colCounts, (k) => ({ x: (k + 0.5) * s, y: rows * s + 22 }));
    if (g.rule === "match") drawLabels(sub, g, layout, box);
    pen.place(sub, margin - box.x0, margin - box.y0);
    return { width: box.x1 - box.x0 + 2 * margin, height: box.y1 - box.y0 + 2 * margin };
  },
  describe(scene: Obj, tongue: Tongue = english) {
    const g = scene as unknown as PuzzlegridScene;
    if (tongue.lang === "ru") return describeRu(g, tongue);
    const rows = g.cells.length;
    const cols = g.cells[0]!.length;
    const mark = g.mark ?? defaultMark;
    const say = (content: Content) => {
      if (content.is === "open") return "empty";
      if (content.is === "none") return "no place";
      if (content.is === "ask") return "?";
      if (content.is === "mark") return article(wordOf(mark));
      if (content.is === "thing") return article(wordOf(content.thing));
      if (content.is === "text") return content.text;
      return `a ${content.is}`;
    };
    if (g.rule === "match") {
      const contents = g.cells.map((row) => row.map((v) => contentOf(v)));
      const empty = contents.flat().every((c) => c.is === "open");
      const words = (of: ListName) => itemsOf(g, of).map(itemWords).join(", ");
      if (g.third) {
        const tables = ["first", "second", "third"];
        const rowOf = (row: readonly Content[]) =>
          tables.map(
            (table, t) =>
              `in the ${table} table ${row
                .slice(t * rows, (t + 1) * rows)
                .map(say)
                .join(", ")}`,
          );
        return [
          `Three tables, each of ${rows} rows and ${rows} columns${empty ? ", every place empty" : ""}.`,
          `The rows of each are named on the left, from the top: ${(g.names ?? []).join(", ")}.`,
          ...listNames.map(
            (of, t) => `Above the columns of the ${tables[t]} table, from the left: ${words(of)}.`,
          ),
          ...(empty
            ? []
            : contents.map(
                (row, r) => `${g.names![r]}'s row, from the left: ${rowOf(row).join("; ")}.`,
              )),
        ].join(" ");
      }
      if (g.second) {
        const [where, one, two] = g.stacked
          ? ["one below the other", "upper", "lower"]
          : ["side by side", "left", "right"];
        return [
          `Two tables${g.stacked ? "," : ""} ${where}, each of ${rows} rows and ${rows} columns${empty ? ", every place empty" : ""}.`,
          `The rows of both are named on the left, from the top: ${(g.names ?? []).join(", ")}.`,
          `Above the columns of the ${one} table, from the left: ${words("items")}.`,
          `Above the columns of the ${two} table, from the left: ${words("second")}.`,
          ...(empty
            ? []
            : contents.map(
                (row, r) =>
                  `${g.names![r]}'s row, from the left: in the ${one} table ${row.slice(0, rows).map(say).join(", ")}; in the ${two} table ${row.slice(rows).map(say).join(", ")}.`,
              )),
        ].join(" ");
      }
      return [
        `A table of ${rows} rows and ${cols} columns${empty ? ", every place empty" : ""}.`,
        `The rows are named on the left, from the top: ${(g.names ?? []).join(", ")}.`,
        `Above the columns, from the left: ${itemsOf(g)
          .map((v) => itemWords(v))
          .join(", ")}.`,
        ...(empty
          ? []
          : contents.map(
              (row, r) => `${g.names![r]}'s row, from the left: ${row.map(say).join(", ")}.`,
            )),
      ].join(" ");
    }
    const out = [
      `A puzzle grid of ${rows} rows and ${cols} columns. Places are (row, column), counted from 1 at the top left.`,
    ];
    const contents = g.cells.map((row) => row.map((v) => contentOf(v)));
    if (contents.flat().every((c) => c.is === "open")) out.push("Every place is empty.");
    else
      contents.forEach((row, r) => {
        out.push(`Row ${r + 1} from the left: ${row.map((v) => say(v)).join(", ")}.`);
      });
    if (contents.flat().some((c) => c.is === "none"))
      out.push("Each square marked no place is grey: it is not a place of the grid.");
    if (g.rule === "marks" && contents.flat().some((c) => c.is === "text"))
      out.push("The places with a number have a grey ground.");
    if (g.regions) {
      const ids = regionIds(g.regions);
      const groups = Array.from({ length: rows }, (_, k) =>
        ids.flatMap((id, c): At[] =>
          id === k ? [[Math.floor(c / cols) + 1, (c % cols) + 1]] : [],
        ),
      );
      out.push(
        `Thick lines divide the grid into ${rows} regions: ${groups.map((v) => blockWords(v)).join("; ")}.`,
      );
    }
    const cages = g.cages ?? [];
    if (cages.length > 0)
      out.push(
        `${cages.length === 1 ? "A dashed cage" : `${cages.length} dashed cages`}, ${cages.length === 1 ? "its" : "each with its"} sum in its top left corner: ${cages
          .map((c) => `${c.sum} round ${blockWords(c.cells)}`)
          .join("; ")}.`,
      );
    const signs = g.signs ?? [];
    if (signs.length > 0)
      out.push(
        `Signs between places beside each other, the point at the smaller: ${signs
          .map((sg) => `${placeWords(sg.cells[0])} ${sg.sign} ${placeWords(sg.cells[1])}`)
          .join("; ")}.`,
      );
    const numbers = (vs: readonly (number | null)[]) =>
      vs.map((v) => (v === null ? "none" : String(v))).join(", ");
    const sides: [keyof Seen, string][] = [
      ["top", "above the columns, from the left"],
      ["bottom", "below the columns, from the left"],
      ["left", "on the left of the rows, from the top"],
      ["right", "on the right of the rows, from the top"],
    ];
    const seen = sides.filter(([side]) => g.seen?.[side]);
    if (seen.length > 0)
      out.push(
        `Numbers outside the grid: ${seen.map(([side, where]) => `${where}, ${numbers(g.seen![side]!)}`).join("; ")}.`,
      );
    if (g.rowCounts) out.push(`On the right of the rows, from the top: ${numbers(g.rowCounts)}.`);
    if (g.colCounts) out.push(`Below the columns, from the left: ${numbers(g.colCounts)}.`);
    return out.join(" ");
  },
};

// --- the words in Russian -------------------------------------------------------------------------

/** A row of a grid is a строка, as a child's puzzles call it. */
const lineRu = noun("f", "строка", "строки", "строк", "строки");
/** A plain square or one table alone says ряд: released tasks have both, and their words stay. */
const plainRowRu = noun("m", "ряд", "ряда", "рядов", "ряды");
const rowRu = (g: PuzzlegridScene): Noun => {
  const plain =
    g.rule === "match" ? !g.second : g.rule === "latin" && !g.regions && !g.signs && !g.seen;
  return plain ? plainRowRu : lineRu;
};
const colRu = noun("m", "столбец", "столбца", "столбцов", "столбцы");
const regionRu = noun("m", "блок", "блока", "блоков", "блоки");
const cageRu = noun("f", "рамка", "рамки", "рамок", "рамки");
const dashed = adjective("пунктирный");

/** blockRu names a set of places, by the word of its rows: "ряды с 1 по 2 и столбец 3", or the places one by one. */
function blockRu(places: readonly At[], row: Noun): string {
  const rs = places.map((p) => p[0]);
  const cs = places.map((p) => p[1]);
  const [r0, r1, c0, c1] = [Math.min(...rs), Math.max(...rs), Math.min(...cs), Math.max(...cs)];
  const span = (a: number, b: number, of: Noun) =>
    a === b ? `${of.one} ${a}` : `${of.pl} с ${a} по ${b}`;
  if ((r1 - r0 + 1) * (c1 - c0 + 1) === places.length && places.length > 1)
    return `${span(r0, r1, row)} и ${span(c0, c1, colRu)}`;
  return listRu([...places].sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((v) => placeWords(v)));
}

function describeRu(g: PuzzlegridScene, tongue: Tongue): string {
  const rows = g.cells.length;
  const cols = g.cells[0]!.length;
  const row = rowRu(g);
  const size = `${counted(rows, row)} и ${counted(cols, colRu)}`;
  const mark = g.mark ?? defaultMark;
  const say = (content: Content) => {
    if (content.is === "open") return "пусто";
    if (content.is === "none") return "нет клетки";
    if (content.is === "ask") return "знак вопроса";
    if (content.is === "mark") return nounOf(mark).one;
    if (content.is === "thing") return nounOf(content.thing).one;
    if (content.is === "text") return content.text;
    return content.is === "tick" ? "галочка" : "крестик";
  };
  if (g.rule === "match") {
    const contents = g.cells.map((row) => row.map((v) => contentOf(v)));
    const empty = contents.flat().every((c) => c.is === "open");
    const words = (of: ListName) =>
      itemsOf(g, of)
        .map((v) => ("text" in v ? tongue.own(v.text) : nounOf(v.thing).one))
        .join(", ");
    if (g.third) {
      const tables = ["первой", "второй", "третьей"];
      const rowOf = (line: readonly Content[]) =>
        tables.map(
          (table, t) =>
            `${t === 1 ? "во" : "в"} ${table} таблице ${line
              .slice(t * rows, (t + 1) * rows)
              .map(say)
              .join(", ")}`,
        );
      return [
        `Три таблицы, в каждой ${counted(rows, row)} и ${counted(rows, colRu)}${empty ? ", все клетки пустые" : ""}.`,
        `${capital(row.pl)} каждой таблицы подписаны слева, сверху вниз: ${(g.names ?? []).map((v) => tongue.own(v)).join(", ")}.`,
        ...listNames.map(
          (of, t) => `Над столбцами ${tables[t]} таблицы, слева направо: ${words(of)}.`,
        ),
        ...(empty
          ? []
          : contents.map(
              (line, r) =>
                `${capital(row.one)} «${tongue.own(g.names![r]!)}», слева направо: ${rowOf(line).join("; ")}.`,
            )),
      ].join(" ");
    }
    if (g.second) {
      const [where, one, two] = g.stacked
        ? [", одна под другой", "верхней", "нижней"]
        : [" рядом", "левой", "правой"];
      return [
        `Две таблицы${where}, в каждой ${counted(rows, row)} и ${counted(rows, colRu)}${empty ? ", все клетки пустые" : ""}.`,
        `${capital(row.pl)} обеих таблиц подписаны слева, сверху вниз: ${(g.names ?? []).map((v) => tongue.own(v)).join(", ")}.`,
        `Над столбцами ${one} таблицы, слева направо: ${words("items")}.`,
        `Над столбцами ${two} таблицы, слева направо: ${words("second")}.`,
        ...(empty
          ? []
          : contents.map(
              (line, r) =>
                `${capital(row.one)} «${tongue.own(g.names![r]!)}», слева направо: в ${one} таблице ${line.slice(0, rows).map(say).join(", ")}; в ${two} таблице ${line.slice(rows).map(say).join(", ")}.`,
            )),
      ].join(" ");
    }
    return [
      `Таблица: ${size}${empty ? ", все клетки пустые" : ""}.`,
      `${capital(row.pl)} подписаны слева, сверху вниз: ${(g.names ?? []).map((v) => tongue.own(v)).join(", ")}.`,
      `Над столбцами, слева направо: ${words("items")}.`,
      ...(empty
        ? []
        : contents.map(
            (line, r) =>
              `${capital(row.one)} «${tongue.own(g.names![r]!)}», слева направо: ${line.map(say).join(", ")}.`,
          )),
    ].join(" ");
  }
  const out = [
    `Головоломка на сетке: ${size}. Клетки обозначены (${row.one}, столбец), счёт от 1 с верхнего левого угла.`,
  ];
  const contents = g.cells.map((row) => row.map((v) => contentOf(v)));
  if (contents.flat().every((c) => c.is === "open")) out.push("Все клетки пустые.");
  else
    contents.forEach((line, r) => {
      out.push(
        `${capital(row.one)} ${r + 1} слева направо: ${line.map((v) => say(v)).join(", ")}.`,
      );
    });
  if (contents.flat().some((c) => c.is === "none"))
    out.push("Квадраты «нет клетки» серые: они не входят в сетку.");
  if (g.rule === "marks" && contents.flat().some((c) => c.is === "text"))
    out.push("Клетки с числом закрашены серым.");
  if (g.regions) {
    const ids = regionIds(g.regions);
    const groups = Array.from({ length: rows }, (_, k) =>
      ids.flatMap((id, c): At[] => (id === k ? [[Math.floor(c / cols) + 1, (c % cols) + 1]] : [])),
    );
    out.push(
      `Толстые линии делят сетку на ${counted(rows, regionRu)}: ${groups.map((v) => blockRu(v, row)).join("; ")}.`,
    );
  }
  const cages = g.cages ?? [];
  if (cages.length > 0)
    out.push(
      `${cages.length === 1 ? "Пунктирная рамка с суммой" : `${described(dashed, cageRu, cages.length)}, у каждой сумма`} в верхнем левом углу: ${cages
        .map((c) => `сумма ${c.sum} — ${blockRu(c.cells, row)}`)
        .join("; ")}.`,
    );
  const signs = g.signs ?? [];
  if (signs.length > 0)
    out.push(
      `Знаки между соседними клетками, остриём к меньшему числу: ${signs
        .map((sg) => `${placeWords(sg.cells[0])} ${sg.sign} ${placeWords(sg.cells[1])}`)
        .join("; ")}.`,
    );
  const numbers = (vs: readonly (number | null)[]) =>
    vs.map((v) => (v === null ? "нет" : String(v))).join(", ");
  const sides: [keyof Seen, string][] = [
    ["top", "над столбцами, слева направо"],
    ["bottom", "под столбцами, слева направо"],
    ["left", `слева от ${row.many}, сверху вниз`],
    ["right", `справа от ${row.many}, сверху вниз`],
  ];
  const seen = sides.filter(([side]) => g.seen?.[side]);
  if (seen.length > 0)
    out.push(
      `Числа вне сетки: ${seen.map(([side, where]) => `${where}, ${numbers(g.seen![side]!)}`).join("; ")}.`,
    );
  if (g.rowCounts) out.push(`Справа от ${row.many}, сверху вниз: ${numbers(g.rowCounts)}.`);
  if (g.colCounts) out.push(`Под столбцами, слева направо: ${numbers(g.colCounts)}.`);
  return out.join(" ");
}
