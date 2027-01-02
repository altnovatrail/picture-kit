import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, type Lang, type Tongue } from "../lang.ts";
import { numbersIn } from "../numbers.ts";
import type { Pen } from "../pen.ts";
import { textWidth } from "../pen.ts";
import {
  int,
  isObj,
  largestNumber,
  list,
  type Obj,
  oneOf,
  only,
  type Problems,
  text,
} from "../read.ts";
import {
  type Adjective,
  adjective,
  agree,
  colorsRu,
  commas,
  counted,
  noun,
  plural,
  shapesRu,
} from "../ru.ts";
import { type ColorName, colors, faint, isColor, soft } from "../style.ts";
import { drawThing, type ShapeName, shapeNames } from "../things.ts";
import { article } from "../words.ts";

/**
 * Shapes: geometric shapes of the palette in rows — side by side, standing
 * one on another in a tower, lying one over another in a pile with a clear
 * order, or in equations with operators and totals ("▲ + ▲ = 10") — or in a
 * table whose rows and columns carry totals. A scene may carry its facts, the
 * value of each shape, which the picture does not show: then the check proves
 * that every equation and every total holds.
 */
export const sizes = ["small", "medium", "large"] as const;
export type Size = (typeof sizes)[number];
export const ops = ["+", "-", "×", "=", "<", ">"] as const;
export type Op = (typeof ops)[number];

export type Piece = { shape: ShapeName; color: ColorName; label?: string; size?: Size };
export type PilePiece = { shape: ShapeName; color: ColorName; at?: [number, number] };
export type Item =
  | Piece
  | { op: Op }
  | { number: string }
  | { ask: true }
  | { tower: Piece[] }
  | { pile: PilePiece[] };
export type Row = { items: Item[]; label?: string };
export type Table = { cells: Piece[][]; right?: string[]; below?: string[] };
export type ShapesScene = {
  kind: "shapes";
  rows?: Row[];
  table?: Table;
  facts?: { values: { shape: ShapeName; color: ColorName; value: number }[] };
};

const base = 60;
const least = 0.65;
const room = 640 - 2 * margin;
const scaleOf: Record<Size, number> = { small: 0.55, medium: 0.78, large: 1 };
const opWords: Record<Op, string> = {
  "+": "plus",
  "-": "minus",
  "×": "times",
  "=": "equals",
  "<": "is less than",
  ">": "is greater than",
};
const opGlyph: Record<Op, string> = { "+": "+", "-": "−", "×": "×", "=": "=", "<": "<", ">": ">" };

/** How far each shape reaches above and below its centre, and to each side, per half its size. */
const extent: Record<ShapeName, { top: number; bottom: number; side: number }> = {
  circle: { top: 1, bottom: 1, side: 1 },
  oval: { top: 0.66, bottom: 0.66, side: 1 },
  square: { top: 0.86, bottom: 0.86, side: 0.86 },
  triangle: { top: 0.87, bottom: 0.705, side: 0.91 },
  star: { top: 0.98, bottom: 0.9, side: 0.99 },
  heart: { top: 0.675, bottom: 0.9, side: 0.83 },
  diamond: { top: 1, bottom: 1, side: 1 },
  hexagon: { top: 0.866, bottom: 0.866, side: 1 },
  pentagon: { top: 0.94, bottom: 0.87, side: 0.95 },
  cross: { top: 1, bottom: 1, side: 1 },
  moon: { top: 1, bottom: 1, side: 1 },
};

/** drawThing draws a shape's outline 0.9 of the size it is given, so half of it is r. */
const halfOf = (size: number) => size * 0.45;

function checkPiece(p: unknown, path: string, problems: Problems, members: string[]): void {
  if (!isObj(p)) {
    problems.push(`${path}: must be a shape and a colour`);
    return;
  }
  only(p, members, path, problems);
  oneOf(p.shape, shapeNames, `${path}.shape`, problems);
  if (!isColor(p.color)) problems.push(`${path}.color: must be a colour`);
  if (p.label !== undefined) text(p.label, `${path}.label`, problems, 2);
  if (p.size !== undefined) oneOf(p.size, sizes, `${path}.size`, problems);
}

function isPiece(item: Item): item is Piece {
  return "shape" in item;
}

const pileStep = 0.3;
const pileSize = 1.5;
function pileAt(p: PilePiece, i: number, k: number): [number, number] {
  if (p.at) return p.at;
  return [Math.round((i - (k - 1) / 2) * 1.4 * 10) / 10, i % 2 === 0 ? 0.5 : -0.5];
}

/** box is the size an item takes in a row, at scale 1. */
function box(item: Item): { w: number; h: number } {
  if (isPiece(item)) {
    const s = base * scaleOf[item.size ?? "large"];
    return { w: Math.max(s, base * 0.55) + 8, h: s };
  }
  if ("op" in item) return { w: 40, h: base };
  if ("number" in item) return { w: textWidth(item.number, 34) + 20, h: base };
  if ("ask" in item) return { w: base + 8, h: base };
  if ("tower" in item) {
    let h = 0;
    let w = 0;
    for (const p of item.tower) {
      const r = halfOf(base * scaleOf[p.size ?? "large"]);
      h += r * (extent[p.shape].top + extent[p.shape].bottom);
      w = Math.max(w, 2 * r * extent[p.shape].side);
    }
    return { w: w + 24, h: h + 6 };
  }
  const at = item.pile.map((p, i) => pileAt(p, i, item.pile.length));
  const xs = at.map((a) => a[0]);
  const ys = at.map((a) => a[1]);
  return {
    w: base * pileSize + (Math.max(...xs) - Math.min(...xs)) * pileStep * base + 16,
    h: base * pileSize + (Math.max(...ys) - Math.min(...ys)) * pileStep * base,
  };
}

/** written is a scene with its numbers and totals as the language writes them. */
function written(s: ShapesScene, lang: Lang): ShapesScene {
  const numbers = (totals: string[]) => totals.map((t) => numbersIn(t, lang));
  const t = s.table;
  return {
    ...s,
    ...(s.rows
      ? {
          rows: s.rows.map((row) => ({
            ...row,
            items: row.items.map((item) =>
              "number" in item ? { number: numbersIn(item.number, lang) } : item,
            ),
          })),
        }
      : {}),
    ...(t
      ? {
          table: {
            ...t,
            ...(t.right ? { right: numbers(t.right) } : {}),
            ...(t.below ? { below: numbers(t.below) } : {}),
          },
        }
      : {}),
  };
}

function rowWidth(row: Row): number {
  return (row.label ? 40 : 0) + row.items.reduce((sum, item) => sum + box(item).w, 0);
}

function sayPiece(p: Piece | PilePiece): string {
  const size = "size" in p && p.size && p.size !== "large" ? `${p.size} ` : "";
  const label = "label" in p && p.label ? ` marked ${p.label}` : "";
  return `${size}${colors[p.color].word} ${p.shape}${label}`;
}

function sayItem(item: Item): string {
  if (isPiece(item)) return article(sayPiece(item));
  if ("op" in item) return opWords[item.op];
  if ("number" in item) return item.number === "?" ? "a question mark" : item.number;
  if ("ask" in item) return "a question mark";
  if ("tower" in item)
    return `a tower of ${item.tower.length} shapes standing one on another, from the bottom up: ${item.tower.map((p) => article(sayPiece(p))).join(", ")}`;
  return `a pile of ${item.pile.length} shapes lying one over another, from the bottom one to the top one: ${item.pile.map((p) => article(sayPiece(p))).join(", ")}`;
}

type Values = { shape: ShapeName; color: ColorName; value: number }[];

function worth(values: Values, p: Piece): number | undefined {
  return values.find((v) => v.shape === p.shape && v.color === p.color)?.value;
}

/** sideValue works a side of an equation out, × before + and −; undefined when it cannot. */
export function sideValue(
  items: Item[],
  values: Values,
  missing: (p: Piece) => void,
): number | undefined {
  const terms: (number | Op)[] = [];
  for (const item of items) {
    if (isPiece(item)) {
      const v = worth(values, item);
      if (v === undefined) {
        missing(item);
        return undefined;
      }
      terms.push(v);
    } else if ("op" in item) terms.push(item.op);
    else if ("number" in item && /^\d+$/.test(item.number)) terms.push(Number(item.number));
    else return undefined;
  }
  // A side alternates numbers and + − ×, starting and ending with a number.
  if (terms.length % 2 === 0) return undefined;
  for (let i = 0; i < terms.length; i++)
    if ((i % 2 === 0) !== (typeof terms[i] === "number")) return undefined;
  const sums: number[] = [terms[0] as number];
  const signs: number[] = [1];
  for (let i = 1; i < terms.length; i += 2) {
    const op = terms[i] as Op;
    const v = terms[i + 1] as number;
    if (op === "×") sums[sums.length - 1]! *= v;
    else if (op === "+" || op === "-") {
      sums.push(v);
      signs.push(op === "+" ? 1 : -1);
    } else return undefined;
  }
  return sums.reduce((sum, v, i) => sum + v * signs[i]!, 0);
}

function checkFacts(typed: ShapesScene, problems: Problems): void {
  const values = typed.facts?.values ?? [];
  const missing = (where: string) => (p: Piece) =>
    problems.push(`facts.values: no value for the ${colors[p.color].word} ${p.shape} of ${where}`);
  (typed.rows ?? []).forEach((row, i) => {
    const marks = row.items.filter((item) => "op" in item && ["=", "<", ">"].includes(item.op));
    if (marks.length !== 1) return;
    const mark = marks[0] as { op: Op };
    const at = row.items.indexOf(mark);
    const left = sideValue(row.items.slice(0, at), values, missing(`rows[${i}]`));
    const right = sideValue(row.items.slice(at + 1), values, missing(`rows[${i}]`));
    if (left === undefined || right === undefined) return;
    const holds = mark.op === "=" ? left === right : mark.op === "<" ? left < right : left > right;
    if (!holds)
      problems.push(
        `rows[${i}]: the values make the left side ${left} and the right side ${right}, so "${mark.op}" does not hold`,
      );
  });
  const table = typed.table;
  if (!table) return;
  const cell = (p: Piece, where: string) => {
    const v = worth(values, p);
    if (v === undefined) missing(where)(p);
    return v ?? 0;
  };
  table.right?.forEach((total, r) => {
    const sum = table.cells[r]!.reduce((s, p, c) => s + cell(p, `table.cells[${r}][${c}]`), 0);
    if (/^\d+$/.test(total) && Number(total) !== sum)
      problems.push(`table.right[${r}]: the values make the row ${sum}, not ${total}`);
  });
  table.below?.forEach((total, c) => {
    const sum = table.cells.reduce((s, row, r) => s + cell(row[c]!, `table.cells[${r}][${c}]`), 0);
    if (/^\d+$/.test(total) && Number(total) !== sum)
      problems.push(`table.below[${c}]: the values make the column ${sum}, not ${total}`);
  });
}

function drawRow(pen: Pen, row: Row, x0: number, mid: number, scale: number): void {
  let x = x0;
  if (row.label) {
    pen.text(x + 14 * scale, mid, pen.tongue.own(row.label), { size: 22 });
    x += 40 * scale;
  }
  for (const item of row.items) {
    const b = box(item);
    const cx = x + (b.w * scale) / 2;
    if (isPiece(item)) drawThing(pen, item, cx, mid, base * scaleOf[item.size ?? "large"] * scale);
    else if ("op" in item) pen.text(cx, mid - 2, opGlyph[item.op], { size: 34 * scale });
    else if ("number" in item) pen.text(cx, mid, item.number, { size: 34 * scale });
    else if ("ask" in item) drawThing(pen, { ask: true }, cx, mid, base * scale);
    else if ("tower" in item) {
      // Stand each shape on the one below it, the first at the bottom.
      let y = mid + (b.h * scale) / 2 - 3 * scale;
      for (const p of item.tower) {
        const size = base * scaleOf[p.size ?? "large"] * scale;
        const r = halfOf(size);
        const cy = y - r * extent[p.shape].bottom;
        drawThing(pen, p, cx, cy, size);
        y = cy - r * extent[p.shape].top;
      }
    } else {
      // Each later shape lies over the ones before it: drawn later, outline whole.
      const k = item.pile.length;
      const at = item.pile.map((p, i) => pileAt(p, i, k));
      const mx = (Math.max(...at.map((q) => q[0])) + Math.min(...at.map((q) => q[0]))) / 2;
      const my = (Math.max(...at.map((q) => q[1])) + Math.min(...at.map((q) => q[1]))) / 2;
      item.pile.forEach((p, i) => {
        const [ax, ay] = at[i]!;
        drawThing(
          pen,
          p,
          cx + (ax - mx) * pileStep * base * scale,
          mid + (ay - my) * pileStep * base * scale,
          base * pileSize * scale,
        );
      });
    }
    x += b.w * scale;
  }
}

/** totalSize is the size of a table's totals: smaller once one has four digits, to stay in its column. */
function totalSize(table: Table): number {
  const longest = Math.max(
    ...[...(table.right ?? []), ...(table.below ?? [])].map((t) => t.length),
  );
  return longest > 4 ? 19 : longest === 4 ? 23 : 30;
}

function tableSize(table: Table): { cell: number; w: number; h: number } {
  const cols = table.cells[0]!.length;
  const rows = table.cells.length;
  const cell = 68;
  const w = cols * cell + (table.right ? 72 : 0);
  const h = rows * cell + (table.below ? 56 : 0);
  return { cell, w, h };
}

function drawTable(pen: Pen, table: Table, x0: number, y0: number): void {
  const { cell } = tableSize(table);
  const rows = table.cells.length;
  const cols = table.cells[0]!.length;
  pen.el("rect", {
    x: x0,
    y: y0,
    width: cols * cell,
    height: rows * cell,
    rx: 8,
    fill: soft,
    stroke: faint,
    "stroke-width": 2,
  });
  for (let c = 1; c < cols; c++)
    pen.el("path", {
      d: `M${x0 + c * cell} ${y0 + 4}V${y0 + rows * cell - 4}`,
      stroke: faint,
      "stroke-width": 2,
    });
  for (let r = 1; r < rows; r++)
    pen.el("path", {
      d: `M${x0 + 4} ${y0 + r * cell}H${x0 + cols * cell - 4}`,
      stroke: faint,
      "stroke-width": 2,
    });
  table.cells.forEach((row, r) => {
    row.forEach((p, c) => {
      drawThing(
        pen,
        p,
        x0 + (c + 0.5) * cell,
        y0 + (r + 0.5) * cell,
        cell * 0.8 * scaleOf[p.size ?? "large"],
      );
    });
  });
  table.right?.forEach((total, r) => {
    pen.text(x0 + cols * cell + 40, y0 + (r + 0.5) * cell, total, { size: totalSize(table) });
  });
  table.below?.forEach((total, c) => {
    pen.text(x0 + (c + 0.5) * cell, y0 + rows * cell + 30, total, { size: totalSize(table) });
  });
}

// The words in Russian.

const sizeRu: Record<Size, Adjective | undefined> = {
  small: adjective("маленький"),
  medium: adjective("средний"),
  large: undefined,
};
const opRu: Record<Op, string> = {
  "+": "плюс",
  "-": "минус",
  "×": "умножить на",
  "=": "равно",
  "<": "меньше, чем",
  ">": "больше, чем",
};
const shapeRu = noun("f", "фигура", "фигуры", "фигур", "фигуры");
const rowRu = noun("m", "ряд", "ряда", "рядов", "ряды");

function sayPieceRu(p: Piece | PilePiece): string {
  const of = shapesRu[p.shape];
  const size = "size" in p && p.size ? sizeRu[p.size] : undefined;
  const label = "label" in p && p.label ? ` с надписью ${p.label}` : "";
  return `${size ? `${agree(size, of)} ` : ""}${agree(colorsRu[p.color], of)} ${of.one}${label}`;
}

function sayItemRu(item: Item): string {
  if (isPiece(item)) return sayPieceRu(item);
  if ("op" in item) return opRu[item.op];
  if ("number" in item) return item.number === "?" ? "знак вопроса" : item.number;
  if ("ask" in item) return "знак вопроса";
  if ("tower" in item)
    return `башня из ${item.tower.length} ${plural(item.tower.length, shapeRu.few, shapeRu.many, shapeRu.many)}, стоящих одна на другой, снизу вверх: ${item.tower.map(sayPieceRu).join(", ")}`;
  return `стопка из ${item.pile.length} ${plural(item.pile.length, shapeRu.few, shapeRu.many, shapeRu.many)}, лежащих одна на другой, от нижней к верхней: ${item.pile.map(sayPieceRu).join(", ")}`;
}

function describeRu(typed: ShapesScene, tongue: Tongue): string {
  if (typed.table) {
    const t = typed.table;
    const cols = t.cells[0]!.length;
    const lines = t.cells.map((row, r) => {
      const total = t.right ? `; сумма ряда — ${t.right[r]}` : "";
      return `Ряд ${r + 1}: ${row.map(sayPieceRu).join(", ")}${total}.`;
    });
    const below = t.below ? ` Суммы столбцов слева направо: ${commas(t.below)}.` : "";
    return `Таблица фигур: ${counted(t.cells.length, rowRu)} по ${cols}. ${lines.join(" ")}${below}`.replace(
      /\?/g,
      "знак вопроса",
    );
  }
  const rows = typed.rows ?? [];
  const say = (row: Row) =>
    row.items
      .map((item, i) => {
        const prev = row.items[i - 1];
        const glue =
          i === 0
            ? ""
            : "op" in item || (prev && "op" in prev)
              ? " "
              : row.items.some((x) => "tower" in x || "pile" in x)
                ? "; "
                : ", ";
        return glue + sayItemRu(item);
      })
      .join("");
  if (rows.length === 1 && !rows[0]!.label) {
    const words = say(rows[0]!);
    return `${words[0]!.toUpperCase()}${words.slice(1)}.`;
  }
  return rows
    .map((row, i) => `Ряд ${row.label ? tongue.own(row.label) : i + 1}: ${say(row)}.`)
    .join(" ");
}

export const shapes: Kind = {
  kind: "shapes",
  members: ["kind", "rows", "table", "facts"],
  languages: ["en", "ru"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    if ((scene.rows === undefined) === (scene.table === undefined)) {
      problems.push("scene: must hold rows or a table, one of the two");
      return;
    }
    const pieceMembers = ["shape", "color", "label", "size"];
    if (scene.rows !== undefined) {
      list(scene.rows, "rows", problems, 1, 5).forEach((row, i) => {
        const path = `rows[${i}]`;
        if (!isObj(row)) {
          problems.push(`${path}: must be a row of items`);
          return;
        }
        only(row, ["items", "label"], path, problems);
        if (row.label !== undefined) text(row.label, `${path}.label`, problems, 2);
        const items = list(row.items, `${path}.items`, problems, 1, 10);
        const before = problems.length;
        items.forEach((item, j) => {
          const at = `${path}.items[${j}]`;
          if (!isObj(item)) {
            problems.push(`${at}: must be a shape, an op, a number, ask, a tower or a pile`);
          } else if ("shape" in item) checkPiece(item, at, problems, pieceMembers);
          else if ("op" in item) {
            only(item, ["op"], at, problems);
            oneOf(item.op, ops, `${at}.op`, problems);
          } else if ("number" in item) {
            only(item, ["number"], at, problems);
            text(item.number, `${at}.number`, problems, 5);
          } else if ("ask" in item) {
            only(item, ["ask"], at, problems);
            if (item.ask !== true) problems.push(`${at}.ask: must be true`);
          } else if ("tower" in item) {
            only(item, ["tower"], at, problems);
            list(item.tower, `${at}.tower`, problems, 2, 4).forEach((p, k) => {
              checkPiece(p, `${at}.tower[${k}]`, problems, pieceMembers);
            });
          } else if ("pile" in item) {
            only(item, ["pile"], at, problems);
            const seen = new Set<string>();
            list(item.pile, `${at}.pile`, problems, 2, 5).forEach((p, k) => {
              const pp = `${at}.pile[${k}]`;
              checkPiece(p, pp, problems, ["shape", "color", "at"]);
              if (!isObj(p) || p.at === undefined) return;
              const xy = list(p.at, `${pp}.at`, problems, 2, 2);
              if (xy.length !== 2) return;
              int(xy[0], `${pp}.at[0]`, problems, -3, 3);
              int(xy[1], `${pp}.at[1]`, problems, -2, 2);
              const key = JSON.stringify(xy);
              if (seen.has(key))
                problems.push(
                  `${pp}.at: two shapes of a pile lie in one place; one would hide the other`,
                );
              seen.add(key);
            });
            if (isObj(item) && Array.isArray(item.pile)) {
              const placed = item.pile.filter((p) => isObj(p) && p.at !== undefined).length;
              if (placed !== 0 && placed !== item.pile.length)
                problems.push(`${at}.pile: give every shape its place, or none`);
            }
          } else problems.push(`${at}: must be a shape, an op, a number, ask, a tower or a pile`);
        });
        if (problems.length === before) {
          const w = rowWidth(row as unknown as Row);
          if (w * least > room)
            problems.push(`${path}.items: too wide to draw; use fewer or smaller items`);
        }
      });
    }
    if (scene.table !== undefined) {
      const t = scene.table;
      if (!isObj(t)) {
        problems.push("table: must hold cells");
        return;
      }
      only(t, ["cells", "right", "below"], "table", problems);
      const rows = list(t.cells, "table.cells", problems, 1, 5);
      let cols = 0;
      rows.forEach((row, r) => {
        const cells = list(row, `table.cells[${r}]`, problems, 1, 5);
        if (r === 0) cols = cells.length;
        else if (cells.length !== cols)
          problems.push(`table.cells[${r}]: every row holds as many cells as the first, ${cols}`);
        cells.forEach((p, c) => {
          checkPiece(p, `table.cells[${r}][${c}]`, problems, ["shape", "color", "size"]);
        });
      });
      for (const [side, want, what] of [
        ["right", rows.length, "a total for every row"],
        ["below", cols, "a total for every column"],
      ] as const) {
        if (t[side] === undefined) continue;
        const totals = list(t[side], `table.${side}`, problems, want, want);
        if (totals.length !== want) problems.push(`table.${side}: must hold ${what}, ${want}`);
        totals.forEach((v, i) => {
          text(v, `table.${side}[${i}]`, problems, 5);
        });
      }
    }
    if (scene.facts === undefined || problems.length > 0) return;
    if (!isObj(scene.facts)) {
      problems.push("facts: must hold values");
      return;
    }
    only(scene.facts, ["values"], "facts", problems);
    const seen = new Set<string>();
    list(scene.facts.values, "facts.values", problems, 1, 12).forEach((v, i) => {
      const at = `facts.values[${i}]`;
      if (!isObj(v)) {
        problems.push(`${at}: must be a shape, a colour and a value`);
        return;
      }
      only(v, ["shape", "color", "value"], at, problems);
      oneOf(v.shape, shapeNames, `${at}.shape`, problems);
      if (!isColor(v.color)) problems.push(`${at}.color: must be a colour`);
      int(v.value, `${at}.value`, problems, 0, largestNumber);
      const key = `${String(v.color)} ${String(v.shape)}`;
      if (seen.has(key)) problems.push(`${at}: the ${key} has a value already`);
      seen.add(key);
    });
    if (problems.length > 0) return;
    checkFacts(scene as unknown as ShapesScene, problems);
  },
  draw(scene: Obj, pen: Pen) {
    const typed = written(scene as unknown as ShapesScene, pen.tongue.lang);
    if (typed.table) {
      const { w, h } = tableSize(typed.table);
      drawTable(pen, typed.table, margin, margin);
      return { width: w + 2 * margin, height: h + 2 * margin };
    }
    const rows = typed.rows ?? [];
    const widest = Math.max(...rows.map(rowWidth));
    const scale = Math.min(1, room / widest);
    const labelled = rows.some((r) => r.label);
    let y = margin;
    for (const row of rows) {
      const h = Math.max(...row.items.map((item) => box(item).h)) * scale;
      const x0 = margin + (labelled ? 0 : (widest - rowWidth(row)) * scale * 0.5);
      drawRow(pen, row, x0, y + h / 2, scale);
      y += h + 14;
    }
    return { width: widest * scale + 2 * margin, height: y - 14 + margin };
  },
  describe(scene: Obj, tongue: Tongue = english) {
    const typed = written(scene as unknown as ShapesScene, tongue.lang);
    if (tongue.lang === "ru") return describeRu(typed, tongue);
    if (typed.table) {
      const t = typed.table;
      const rows = t.cells.length;
      const cols = t.cells[0]!.length;
      const lines = t.cells.map((row, r) => {
        const total = t.right ? `; the total of the row is ${t.right[r]}` : "";
        return `Row ${r + 1}: ${row.map((p) => article(sayPiece(p))).join(", ")}${total}.`;
      });
      const below = t.below
        ? ` The totals of the columns, from left to right: ${t.below.join(", ")}.`
        : "";
      return `A table of shapes, ${rows} row${rows === 1 ? "" : "s"} of ${cols}. ${lines.join(" ")}${below}`.replace(
        /\?/g,
        "a question mark",
      );
    }
    const rows = typed.rows ?? [];
    const say = (row: Row) =>
      row.items
        .map((item, i) => {
          const prev = row.items[i - 1];
          const glue =
            i === 0
              ? ""
              : "op" in item || (prev && "op" in prev)
                ? " "
                : row.items.some((x) => "tower" in x || "pile" in x)
                  ? "; "
                  : ", ";
          return glue + sayItem(item);
        })
        .join("");
    if (rows.length === 1 && !rows[0]!.label) {
      const words = say(rows[0]!);
      return `${words[0]!.toUpperCase()}${words.slice(1)}.`;
    }
    return rows.map((row, i) => `Row ${row.label ?? i + 1}: ${say(row)}.`).join(" ");
  },
};
