import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, narrowWide, type Tongue } from "../lang.ts";
import type { Pen } from "../pen.ts";
import { isObj, list, type Obj, only, type Problems } from "../read.ts";
import { check, drawScene, sayScene } from "../render.ts";
import { checkThing, drawThing, type Thing, wordOf } from "../things.ts";
import { type CommandsScene, countSize, repeats } from "./commands.ts";
import { drawPieces } from "./pieces.ts";

/**
 * Choices: the options of a question, (A) to (F), each a thing or a whole
 * scene of another kind in a cell. Every scene is drawn at one scale, so that a
 * short strip of commands looks short beside a long one and size reads as size.
 * The format may keep each option as its own picture; this kind draws them
 * together, as a booklet does.
 *
 * The options stand in one row of small cells while that keeps them legible.
 * A strip of commands is legible when its tiles are not shrunk much, and the
 * count of a repeat is no smaller than the letters of the options; where one
 * row would shrink them more, the cells take the options' own shape, in fewer
 * columns, down to one strip a line, its letter on its left. `unit` draws
 * pieces after the task's own picture: the side of its square, in
 * pixels, as `unitOf` of `src/unit.ts` gives it for that picture's scene.
 * All stand in one row, at that unit or at the largest smaller one the row
 * fits, so that the picture stays low beside the task's own on a phone; only
 * where a row would draw a square too small to count do they stand in more
 * rows, at the unit itself or the one the widest fits.
 *
 * On a narrow sheet a row of five small cells shows an option no larger than a
 * fingertip: there the options stand in a row only where they fit it at their
 * own size, else in two rows, or two to a row where a label of an option would
 * be too small to read; pieces at a unit stand in two rows at the largest unit
 * that lets them; and strips of commands one a line stand closer.
 */
export type ChoicesScene = { kind: "choices"; options: (Thing | Obj)[]; unit?: number };

const cellW = 150;
const cellH = 120;
const letters = "ABCDEF";
/** The size of an option's letter, and the band above a cell it stands in. */
const letterSize = 18;
const band = 30;
/** The room a letter takes on the left of an option, when the options stand one a line. */
const beside = 44;
const gapX = 10;
const gapY = 14;
/** The gap between strips of commands one a line on a narrow sheet, their margins left out. */
const stripGap = 10;
/** The widest the cells go together: about 640 px less the margins. */
const wide = 616;
/** The tallest an option is drawn on a narrow sheet, and the least size of a label in one. */
const narrowTall = 150;
const narrowLabel = 10.7;
/** A thing option is drawn this size, in a cell room wide and tall. */
const thingSize = 76;
const room = 100;
/** The least scale at which a strip's tiles still read as tiles. */
const stripFloor = 0.75;
/** The sides of a square that unit takes, in pixels at the picture's own size. */
const units = { least: 12, most: 90 };
/** The least side of a square at which pieces stand in one row, and in two on a narrow sheet. */
const rowUnit = 28;
const narrowUnit = 18;

function isScene(option: unknown): option is Obj {
  return isObj(option) && "kind" in option;
}

/** floor is the least scale an option stays legible at: none but for a strip of commands. */
function floor(option: Obj): number {
  if (option.kind !== "commands") return 0;
  const strip = option as unknown as CommandsScene;
  return repeats(strip.commands ?? []) ? letterSize / countSize : stripFloor;
}

type Cell = { sub?: Pen; w: number; h: number };

/** flowWidth is the width an option takes in a row of cells each as wide as its option. */
const flowWidth = (c: Cell) => Math.max(c.w, 2 * letterSize);

/** flowRows are the rows of such cells, as many to a row as a width holds, each cell by its index. */
function flowRows(cells: readonly Cell[], across: number): number[][] {
  const rows: number[][] = [];
  let used = 0;
  cells.forEach((cell, i) => {
    const w = flowWidth(cell);
    const last = rows[rows.length - 1];
    if (last && used + gapX + w <= across) {
      last.push(i);
      used += gapX + w;
    } else {
      rows.push([i]);
      used = w;
    }
  });
  return rows;
}

/** small: one row of small cells; flow: rows of cells each as wide as its option; else columns. */
type Layout = { small: boolean; flow: boolean; columns: number; scale: number };

/**
 * layout is how the cells stand and the scale of every scene: one row of small cells while it
 * keeps each option legible, else the most columns that do, else one column; pieces drawn at a
 * unit keep their own size and stand in rows as long as the picture's width lets them.
 */
function layout(
  options: readonly unknown[],
  cells: readonly Cell[],
  narrow: boolean,
  unit?: number,
): Layout {
  const across = narrow ? narrowWide : wide;
  const scenes = cells.filter((c) => c.sub);
  const most = {
    w: Math.max(1, ...scenes.map((c) => c.w)),
    h: Math.max(1, ...scenes.map((c) => c.h)),
  };
  const need = Math.max(0, ...options.map((o) => (isScene(o) ? floor(o) : 0)));
  const k = options.length;
  if (unit !== undefined) return { small: false, flow: true, columns: k, scale: 1 };
  if (narrow && need === 0) return narrowLayout(cells, most);
  const row = narrow ? 0 : Math.min(1, cellW / most.w, cellH / most.h);
  if (row >= need) return { small: true, flow: false, columns: k, scale: row };
  const want = Math.max(1, need);
  for (let columns = k; columns > 1; columns--) {
    const scale = Math.min(want, (across - (columns - 1) * gapX) / columns / most.w);
    if (scale >= need) return { small: false, flow: false, columns, scale };
  }
  return {
    small: false,
    flow: false,
    columns: 1,
    scale: Math.min(want, (across - beside) / most.w),
  };
}

/** narrowLayout is layout for a narrow sheet, but for strips of commands. */
function narrowLayout(cells: readonly Cell[], most: { w: number; h: number }): Layout {
  const k = cells.length;
  const things = cells.some((c) => !c.sub) ? room : 0;
  const full = Math.min(1, narrowTall / most.h);
  const scaleAt = (columns: number) =>
    Math.min(full, (narrowWide - (columns - 1) * gapX) / columns / most.w);
  const least = Math.min(...cells.map((c) => c.sub?.least ?? Number.POSITIVE_INFINITY));
  const wideAt = (columns: number) =>
    columns * Math.max(most.w * full, things, 2 * letterSize) + (columns - 1) * gapX;
  const two = k > 3 ? Math.ceil(k / 2) : k;
  const columns = [k, two, 2].find((c, i) => {
    if (i === 0) return wideAt(c) <= narrowWide && least * full >= narrowLabel;
    return least * scaleAt(c) >= narrowLabel;
  });
  const chosen = columns ?? two;
  return { small: false, flow: false, columns: chosen, scale: scaleAt(chosen) };
}

export const choices: Kind = {
  kind: "choices",
  members: ["kind", "options", "unit"],
  languages: ["en", "ru"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    const options = list(scene.options, "options", problems, 2, 6);
    options.forEach((option, i) => {
      if (isScene(option)) {
        if (option.kind === "choices") problems.push(`options[${i}]: a choice cannot hold choices`);
        else for (const p of check(option)) problems.push(`options[${i}].${p}`);
      } else checkThing(option, `options[${i}]`, problems);
    });
    if (scene.unit === undefined) return;
    if (typeof scene.unit !== "number" || !(scene.unit >= units.least && scene.unit <= units.most))
      problems.push(
        `unit: must be the side of a square in pixels, ${units.least} to ${units.most}`,
      );
    if (options.some((o) => !isScene(o) || o.kind !== "pieces"))
      problems.push("unit: only options that are all scenes of pieces take a unit");
  },
  draw(scene: Obj, pen: Pen) {
    const typed = scene as unknown as ChoicesScene;
    const options = typed.options;
    const unit = typed.unit;
    const cellsAt = (at: number | undefined): Cell[] =>
      options.map((option) => {
        if (!isScene(option)) return { w: room, h: room };
        const sub = pen.sub();
        sub.small = pen.tongue.narrow;
        // Pieces at a unit are drawn at its size, not scaled to it, so their lines keep their width.
        const drawn = at === undefined ? drawScene(option, sub) : drawPieces(option, sub, at);
        return { sub, w: drawn.width, h: drawn.height };
      });
    const { narrow } = pen.tongue;
    const across = narrow ? narrowWide : wide;
    let cells = cellsAt(unit);
    if (unit !== undefined) {
      const most = narrow && options.length > 3 ? 2 : 1;
      for (let at = unit; at >= Math.min(unit, narrow ? narrowUnit : rowUnit); at--) {
        const drawn = cellsAt(at);
        if (flowRows(drawn, across).length > most) continue;
        cells = drawn;
        break;
      }
    }
    // A piece's width is its squares and its outline, which a smaller unit does not shrink: so the
    // unit shrinks by the widest piece's share of the width, then by a pixel till that fits.
    for (let at = unit; at !== undefined && at > 1; ) {
      const widest = Math.max(...cells.map((c) => c.w));
      if (widest <= across) break;
      at = Math.min(at - 1, Math.floor((at * across) / widest));
      cells = cellsAt(at);
    }
    const { small, flow, columns, scale } = layout(options, cells, narrow, unit);
    const size = (c: Cell) => (c.sub ? { w: c.w * scale, h: c.h * scale } : { w: room, h: room });
    /** put places option i in a box at x, y, w by h: centred, or at its left. */
    const put = (i: number, x: number, y: number, w: number, h: number, centred: boolean) => {
      const c = cells[i]!;
      const at = size(c);
      const left = centred ? x + (w - at.w) / 2 : x;
      if (c.sub) pen.place(c.sub, left, y + (h - at.h) / 2, scale);
      else drawThing(pen, options[i] as Thing, left + room / 2, y + h / 2, thingSize);
    };
    const letter = (i: number, x: number, y: number) =>
      pen.text(x, y, `(${letters[i]})`, { size: letterSize });
    if (small) {
      // One row of small cells, the letter above each.
      options.forEach((_, i) => {
        const x = margin + i * (cellW + gapX);
        letter(i, x + cellW / 2, margin + 12);
        put(i, x, margin + band, cellW, cellH, true);
      });
      return {
        width: margin * 2 + options.length * (cellW + gapX) - gapX,
        height: margin * 2 + band + cellH,
      };
    }
    if (flow) {
      // Rows of cells each as wide as its option, as many to a row as the width holds, the letter
      // above each, each row as tall as its tallest option.
      const rows = flowRows(cells, across);
      let y = margin;
      let width = 0;
      for (const row of rows) {
        const h = Math.max(...row.map((i) => cells[i]!.h));
        let x = margin;
        for (const i of row) {
          const w = flowWidth(cells[i]!);
          letter(i, x + w / 2, y + 12);
          put(i, x, y + band, w, h, true);
          x += w + gapX;
        }
        width = Math.max(width, x - gapX - margin);
        y += band + h + gapY;
      }
      return { width: margin * 2 + width, height: y - gapY + margin };
    }
    const w = Math.max(...cells.map((c) => size(c).w));
    if (columns === 1) {
      // One option a line, its letter on its left, each line as tall as its option; the options
      // start at one edge, so that a short strip looks short.
      // Strips on a narrow sheet share the margins between them.
      const between = narrow ? stripGap - 2 * margin * scale : gapY;
      let y = margin;
      options.forEach((_, i) => {
        const h = Math.max(size(cells[i]!).h, 28);
        letter(i, margin + beside / 2 - 4, y + h / 2);
        put(i, margin + beside, y, w, h, false);
        y += h + between;
      });
      return { width: margin * 2 + beside + w, height: y - between + margin };
    }
    // Rows of cells as wide as the widest option, the letter above each, each row as tall as its
    // tallest option.
    const cell = Math.max(w, 2 * letterSize);
    let y = margin;
    for (let from = 0; from < options.length; from += columns) {
      const row = options.slice(from, from + columns).map((_, j) => from + j);
      const h = Math.max(...row.map((i) => size(cells[i]!).h));
      row.forEach((i, j) => {
        const x = margin + j * (cell + gapX);
        letter(i, x + cell / 2, y + 12);
        put(i, x, y + band, cell, h, true);
      });
      y += band + h + gapY;
    }
    return {
      width: margin * 2 + columns * cell + (columns - 1) * gapX,
      height: y - gapY + margin,
    };
  },
  describe(scene: Obj, tongue: Tongue = english) {
    const options = (scene as unknown as ChoicesScene).options;
    return options
      .map(
        (option, i) =>
          `(${letters[i]}) ${isScene(option) ? sayScene(option, tongue) : wordOf(option as Thing, 1, tongue.lang)}`,
      )
      .join(" ");
  },
};
