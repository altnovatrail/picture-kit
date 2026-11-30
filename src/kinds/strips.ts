import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { type Pen, textWidth } from "../pen.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems, text } from "../read.ts";
import { type ColorName, colorNames, colors, ink, isColor, outline } from "../style.ts";
import { n } from "../svg.ts";
import { article, capital, listOf } from "../words.ts";
import { arrowHead } from "./containers.ts";
import { mix } from "./cubes.ts";
import { drawArrow } from "./fold.ts";
import { type Fold, foldAll, isFan, lineOf, moves, type Strip, ways } from "./strips-parts.ts";

/**
 * Strips: a strip of paper, a row of square cells numbered 1, 2, 3 … or
 * labelled with letters, folded in turn into a stack, drawn as steps in a
 * row: the strip with the dashed line of its first fold and a curved arrow
 * from the part that moves to where it lands — above the strip when it goes
 * over, dashed below when it goes under —, the strip folded so far with the
 * line of its next fold, and so on to the folded strip. A half fold folds
 * along the line after so many cells, its middle when the scene names none;
 * a fan fold parts the strip into equal parts folded back and forth, as a
 * zigzag. A stack of two layers or more shows paper behind its top cell, two
 * sheets at most, so that the picture never tells how many layers lie there.
 * The steps between show no labels; the folded strip shows the cells on top,
 * or a question mark on each, and may be punched with holes or cut straight
 * across through all its layers. The program folds the strip itself, so the
 * order of the cells in every stack is exactly what the folds make. The words
 * say the cells on top where the picture shows them, so a question of the top
 * is asked of a picture that hides them.
 */
export type StripsScene = {
  kind: "strips";
  cells: number | string[];
  color?: ColorName;
  folds: Fold[];
  ask?: boolean;
  holes?: number[];
  cuts?: number[];
};

export type { Fold, Stack, Strip } from "./strips-parts.ts";

const most = { cells: 16, folds: 5, fan: 8, marks: 3, label: 2 };
const room = 640 - 2 * margin - 4;
const sheet = 4;
const arrowW = 28;
const gap = 12;
const rowGap = 18;

const ordinals = [
  "first",
  "second",
  "third",
  "fourth",
  "fifth",
  "sixth",
  "seventh",
  "eighth",
  "ninth",
  "tenth",
  "eleventh",
  "twelfth",
  "thirteenth",
  "fourteenth",
  "fifteenth",
  "sixteenth",
];

/** labelsOf are the cells' labels from left to right: "1", "2" … or the scene's own. */
export function labelsOf(scene: StripsScene): string[] {
  return typeof scene.cells === "number"
    ? Array.from({ length: scene.cells }, (_, i) => String(i + 1))
    : scene.cells;
}

/** numbered tells whether the cells are numbered 1, 2, 3 … rather than labelled. */
export function numbered(scene: StripsScene): boolean {
  return typeof scene.cells === "number";
}

/** stripsOf is the strip flat and after each fold, worked out by folding it. */
export function stripsOf(scene: StripsScene): Strip[] {
  return foldAll(labelsOf(scene).length, scene.folds);
}

/** finalOf is the strip once every fold is done. */
export function finalOf(scene: StripsScene): Strip {
  const all = stripsOf(scene);
  return all[all.length - 1]!;
}

// --- the check --------------------------------------------------------------------------------

function checkCells(value: unknown, problems: Problems): number {
  if (typeof value === "number") return int(value, "cells", problems, 2, most.cells);
  if (!Array.isArray(value)) {
    problems.push('cells: must be how many cells, as 8, or their labels, as ["A", "B", "C"]');
    return 0;
  }
  const items = list(value, "cells", problems, 2, most.cells);
  const seen = new Set<string>();
  items.forEach((v, i) => {
    const label = text(v, `cells[${i}]`, problems, most.label);
    if (seen.has(label)) problems.push(`cells[${i}]: "${label}" names another cell too`);
    seen.add(label);
  });
  return items.length;
}

const sayCells = (k: number) => `${k} cell${k === 1 ? "" : "s"}`;

function checkFold(value: unknown, path: string, length: number, problems: Problems): boolean {
  if (!isObj(value)) {
    problems.push(
      `${path}: must be a fold, as {"line": 3, "move": "left", "way": "over"} or {"fan": 3}`,
    );
    return false;
  }
  if (length < 2) {
    problems.push(`${path}: the strip is 1 cell long now; it does not fold again`);
    return false;
  }
  const before = problems.length;
  if (value.way !== undefined) oneOf(value.way, ways, `${path}.way`, problems);
  if (value.fan !== undefined) {
    only(value, ["fan", "way"], path, problems, "a fan fold");
    const parts = int(value.fan, `${path}.fan`, problems, 2, most.fan);
    if (problems.length === before && length % parts !== 0)
      problems.push(
        `${path}.fan: the strip is ${sayCells(length)} long now, which do not part into ${parts} equal parts`,
      );
    return problems.length === before;
  }
  only(value, ["line", "move", "way"], path, problems, "a half fold");
  if (value.move !== undefined) oneOf(value.move, moves, `${path}.move`, problems);
  if (value.line !== undefined) int(value.line, `${path}.line`, problems, 1, length - 1);
  else if (length % 2 !== 0)
    problems.push(
      `${path}.line: the strip is ${sayCells(length)} long now and has no middle line; give the line, after so many cells`,
    );
  return problems.length === before;
}

function checkMarks(
  value: unknown,
  path: string,
  length: number,
  taken: Set<number>,
  problems: Problems,
): void {
  if (value === undefined) return;
  list(value, path, problems, 1, most.marks).forEach((c, i) => {
    const at = int(c, `${path}[${i}]`, problems, 0, length - 1);
    if (taken.has(at))
      problems.push(
        `${path}[${i}]: cell ${at} of the folded strip has a hole or a cut already; one mark a cell`,
      );
    taken.add(at);
  });
}

// --- the layout -------------------------------------------------------------------------------

/** cellOf is the side of a cell: as big as the flat strip lets it be, up to 44. */
function cellOf(scene: StripsScene): number {
  return Math.min(44, Math.floor((room - 2 * sheet) / labelsOf(scene).length));
}

/** An arc of a fold's arrow: from a part's middle to where it lands, above or below. */
type Arc = { from: number; to: number; below: boolean };

/** The fold sign drawn on a step: the fold lines, after so many cells, and the arrows. */
type Sign = { lines: number[]; arcs: Arc[] };

function signOf(strip: Strip, f: Fold): Sign {
  const len = strip.length;
  if (isFan(f)) {
    const size = len / f.fan;
    const below = (f.way ?? "under") === "under";
    return {
      lines: Array.from({ length: f.fan - 1 }, (_, i) => (i + 1) * size),
      // Each arrow keeps clear of the next, which starts where it ends.
      arcs: Array.from({ length: f.fan - 1 }, (_, i) => ({
        from: (i + 1.5) * size - 0.2 * Math.min(size, 2),
        to: (i + 0.5) * size + 0.2 * Math.min(size, 2),
        below,
      })),
    };
  }
  const k = lineOf(strip, f);
  const left = (f.move ?? "left") === "left";
  const from = left ? k / 2 : (k + len) / 2;
  // The arrow lands where the middle of the part lands, kept over the strip.
  const to = Math.min(len - 0.5, Math.max(0.5, 2 * k - from));
  return { lines: [k], arcs: [{ from, to, below: (f.way ?? "over") === "under" }] };
}

const arcHeight = (arc: Arc, cell: number) =>
  Math.min(46, Math.max(20, Math.abs(arc.to - arc.from) * cell * 0.4));

/** A step of the picture: a strip, its fold sign, and the room it takes. */
type Frame = {
  strip: Strip;
  sign?: Sign;
  last: boolean;
  width: number;
  above: number;
  below: number;
};

type Layout = {
  cell: number;
  frames: Frame[];
  at: { x: number; y: number }[];
  width: number;
  height: number;
};

function layout(scene: StripsScene): Layout {
  const cell = cellOf(scene);
  const strips = stripsOf(scene);
  const frames: Frame[] = strips.map((strip, i) => {
    const f = scene.folds[i];
    const sign = f ? signOf(strip, f) : undefined;
    const last = i === strips.length - 1;
    const arcs = sign?.arcs ?? [];
    const up = Math.max(0, ...arcs.filter((a) => !a.below).map((a) => arcHeight(a, cell) + 6));
    const down = Math.max(0, ...arcs.filter((a) => a.below).map((a) => arcHeight(a, cell) + 6));
    const cut = last && (scene.cuts ?? []).length > 0 ? 48 : 0;
    return {
      strip,
      ...(sign ? { sign } : {}),
      last,
      width: strip.length * cell + 2 * sheet,
      above: Math.max(2 * sheet + 10, up, cut),
      below: Math.max(14, down),
    };
  });
  // The steps flow in rows, each row as wide as the picture allows, an arrow before each step.
  const at: { x: number; y: number }[] = [];
  const rows: { from: number; to: number }[] = [];
  let x = 0;
  frames.forEach((fr, i) => {
    const need = (i === 0 ? 0 : arrowW + 2 * gap) + fr.width;
    if (i > 0 && x + need > room) {
      rows.push({ from: rows.length === 0 ? 0 : rows[rows.length - 1]!.to, to: i });
      x = 0;
    }
    x += need;
    at.push({ x: x - fr.width, y: 0 });
  });
  rows.push({ from: rows.length === 0 ? 0 : rows[rows.length - 1]!.to, to: frames.length });
  let y = margin;
  let width = 0;
  for (const row of rows) {
    const here = frames.slice(row.from, row.to);
    const above = Math.max(...here.map((f) => f.above));
    const below = Math.max(...here.map((f) => f.below));
    for (let i = row.from; i < row.to; i++) {
      at[i]!.x += margin;
      at[i]!.y = y + above;
      width = Math.max(width, at[i]!.x + frames[i]!.width);
    }
    y += above + cell + below + rowGap;
  }
  return { cell, frames, at, width: width + margin, height: y - rowGap + margin };
}

// --- the drawing ------------------------------------------------------------------------------

function drawStrip(
  pen: Pen,
  scene: StripsScene,
  strip: Strip,
  x0: number,
  y: number,
  cell: number,
  tops: readonly string[] | undefined,
  last: boolean,
): void {
  const color = colors[scene.color ?? "yellow"].fill;
  const face = mix(color, "#ffffff", 0.45);
  const back = mix(color, "#ffffff", 0.7);
  // Paper behind a top cell, deepest first: one sheet for two layers, two for more.
  for (const k of [2, 1])
    strip.forEach((stack, c) => {
      if (stack.length <= k) return;
      pen.el("rect", {
        class: "sheet",
        x: x0 + c * cell + k * sheet,
        y: y - k * sheet,
        width: cell,
        height: cell,
        fill: back,
        stroke: ink,
        "stroke-width": 1.5,
        "stroke-linejoin": "round",
      });
    });
  strip.forEach((_, c) => {
    pen.el("rect", {
      class: "cell",
      x: x0 + c * cell,
      y,
      width: cell,
      height: cell,
      fill: face,
      stroke: ink,
      "stroke-width": outline,
      "stroke-linejoin": "round",
    });
  });
  if (!tops) return;
  const holes = new Set(last ? (scene.holes ?? []) : []);
  const cuts = new Set(last ? (scene.cuts ?? []) : []);
  tops.forEach((label, c) => {
    // A cut column writes its label over the cut, once the cut is drawn.
    if (cuts.has(c)) return;
    const cx = x0 + (c + 0.5) * cell;
    const size = label === "?" ? 20 : label.length > 1 ? 15 : 17;
    pen.text(cx, y + cell * (holes.has(c) ? 0.66 : 0.5), label, { size });
  });
}

function drawHoles(pen: Pen, scene: StripsScene, x0: number, y: number, cell: number): void {
  for (const c of scene.holes ?? [])
    pen.el("circle", {
      class: "hole",
      cx: x0 + (c + 0.5) * cell,
      cy: y + cell * 0.27,
      r: Math.max(5, cell * 0.12),
      fill: "#ffffff",
      stroke: ink,
      "stroke-width": 2,
    });
}

function drawCuts(
  pen: Pen,
  scene: StripsScene,
  tops: readonly string[],
  x0: number,
  y: number,
  cell: number,
): void {
  for (const c of scene.cuts ?? []) {
    const cx = x0 + (c + 0.5) * cell;
    pen.el("path", {
      class: "cut",
      d: `M${n(cx)} ${n(y - 22)}V${n(y + cell + 12)}`,
      stroke: colors.red.fill,
      "stroke-width": outline,
      "stroke-dasharray": "6 4",
      "stroke-linecap": "round",
    });
    pen.emoji("2702", cx, y - 36, 24);
    // The label stays readable over the cut.
    const label = tops[c]!;
    const size = label.length > 1 ? 15 : 17;
    const w = textWidth(label, size) + 6;
    pen.el("rect", {
      x: cx - w / 2,
      y: y + cell / 2 - 11,
      width: w,
      height: 22,
      rx: 4,
      fill: "#ffffff",
    });
    pen.text(cx, y + cell / 2, label, { size });
  }
}

function drawSign(pen: Pen, sign: Sign, x0: number, y: number, cell: number): void {
  for (const k of sign.lines)
    pen.el("path", {
      class: "crease",
      d: `M${n(x0 + k * cell)} ${n(y - 2 * sheet - 6)}V${n(y + cell + 8)}`,
      stroke: ink,
      "stroke-width": 2,
      "stroke-dasharray": "6 5",
      "stroke-linecap": "round",
    });
  for (const arc of sign.arcs) {
    const a = x0 + arc.from * cell;
    const b = x0 + arc.to * cell;
    const edge = arc.below ? y + cell + 4 : y - 2 * sheet - 2;
    const h = arcHeight(arc, cell) * (arc.below ? 1 : -1);
    const cx = (a + b) / 2;
    const cy = edge + 2 * h;
    pen.el("path", {
      class: "fold-arrow",
      d: `M${n(a)} ${n(edge)}Q${n(cx)} ${n(cy)} ${n(b)} ${n(edge)}`,
      fill: "none",
      stroke: ink,
      "stroke-width": outline,
      "stroke-linecap": "round",
      ...(arc.below ? { "stroke-dasharray": "7 5" } : {}),
    });
    arrowHead(pen, b, edge, b - cx, edge - cy);
  }
}

// --- the words --------------------------------------------------------------------------------

const ordinal = (k: number) => ordinals[k] ?? `${k + 1}th`;

function cellsWords(scene: StripsScene): string {
  const labels = labelsOf(scene);
  const color = colors[scene.color ?? "yellow"].word;
  const head = `${article(color)} strip of ${labels.length} square cells in a row`;
  if (numbered(scene)) return `${head}, numbered 1 to ${labels.length} from left to right`;
  const letters = labels.every((l) => /^[A-Z]$/.test(l));
  return `${head}, ${letters ? "with the letters" : "labelled"} ${listOf(labels)} from left to right`;
}

function foldWords(strip: Strip, f: Fold, i: number): string {
  const len = strip.length;
  const now = i === 0 ? "" : `, the strip now ${sayCells(len)} long`;
  if (isFan(f)) {
    const size = len / f.fan;
    const how =
      (f.way ?? "under") === "under"
        ? "each part folded back under the one before, so the first part stays on top"
        : "each part folded back over the one before, so the first part stays at the bottom";
    return `fold ${i + 1}${now}, like a fan into ${f.fan} equal parts of ${sayCells(size)}, ${how}`;
  }
  const k = lineOf(strip, f);
  const left = (f.move ?? "left") === "left";
  const way = (f.way ?? "over") === "over" ? "over onto" : "under";
  const [moving, staying] = left ? ["left", "right"] : ["right", "left"];
  if (f.line === undefined)
    return `fold ${i + 1}${now}, in half along its middle, the ${moving} half folded ${way} the ${staying} half`;
  const [a, b] = left ? [k, len - k] : [len - k, k];
  const past = a > b ? ", reaching past its end" : "";
  const half =
    a === b
      ? `the ${moving} half folded ${way} the ${staying} half`
      : `the ${moving} part, ${sayCells(a)}, folded ${way} the ${staying} part, ${sayCells(b)}${past}`;
  return `fold ${i + 1}${now}, along the line after its ${ordinal(k - 1)} cell from the left, ${half}`;
}

function marksWords(cols: readonly number[]): string {
  return `${listOf(cols.map((c) => ordinal(c)))} cell${cols.length === 1 ? "" : "s"} from the left`;
}

function endWords(scene: StripsScene, strip: Strip): string {
  const len = strip.length;
  const labels = labelsOf(scene);
  const tops = strip.map((s) => labels[s[0]!]!);
  const shown = scene.ask
    ? `a question mark stands for the cell on top${len === 1 ? "" : ` in each of its ${len} places`}`
    : len === 1
      ? `the cell on top is ${tops[0]}`
      : `the cells on top are, from left to right, ${listOf(tops)}`;
  const out = [`At the end the strip lies folded in layers, ${sayCells(len)} long; ${shown}.`];
  const holes = scene.holes ?? [];
  const cuts = scene.cuts ?? [];
  if (holes.length > 0)
    out.push(
      `${holes.length === 1 ? "A hole is" : "Holes are"} punched through all its layers in its ${marksWords(holes)}.`,
    );
  if (cuts.length > 0)
    out.push(
      `It is cut straight across, through all its layers, along the middle of its ${marksWords(cuts)}.`,
    );
  return out.join(" ");
}

// --- the kind ---------------------------------------------------------------------------------

export const strips: Kind = {
  kind: "strips",
  members: ["kind", "cells", "color", "folds", "ask", "holes", "cuts"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    const count = checkCells(scene.cells, problems);
    if (scene.color !== undefined && !isColor(scene.color))
      problems.push(`color: must be a colour: ${colorNames.join(", ")}`);
    if (scene.ask !== undefined && typeof scene.ask !== "boolean")
      problems.push("ask: must be true or false");
    const folds = list(scene.folds, "folds", problems, 1, most.folds);
    if (problems.length > 0) return;
    let strip: Strip = foldAll(count, []).at(-1)!;
    for (const [i, f] of folds.entries()) {
      if (!checkFold(f, `folds[${i}]`, strip.length, problems)) return;
      strip = foldAll(count, folds.slice(0, i + 1) as Fold[]).at(-1)!;
    }
    const taken = new Set<number>();
    checkMarks(scene.holes, "holes", strip.length, taken, problems);
    checkMarks(scene.cuts, "cuts", strip.length, taken, problems);
  },
  draw(scene: Obj, pen: Pen) {
    const s = scene as unknown as StripsScene;
    const lay = layout(s);
    const labels = labelsOf(s);
    const { cell } = lay;
    lay.frames.forEach((fr, i) => {
      const { x, y } = lay.at[i]!;
      if (i > 0) {
        const prev = lay.at[i - 1]!;
        const ax = prev.y === y ? prev.x + lay.frames[i - 1]!.width + gap : x - arrowW - gap;
        drawArrow(pen, ax, y + cell / 2);
      }
      const tops = fr.last
        ? fr.strip.map((st) => (s.ask ? "?" : labels[st[0]!]!))
        : i === 0
          ? labels
          : undefined;
      drawStrip(pen, s, fr.strip, x, y, cell, tops, fr.last);
      if (fr.sign) drawSign(pen, fr.sign, x, y, cell);
      if (fr.last) {
        drawHoles(pen, s, x, y, cell);
        drawCuts(pen, s, tops!, x, y, cell);
      }
    });
    return { width: lay.width, height: lay.height };
  },
  describe(scene: Obj) {
    const s = scene as unknown as StripsScene;
    const all = stripsOf(s);
    const times = ["once", "twice"][s.folds.length - 1] ?? `${s.folds.length} times`;
    const folds = s.folds.map((f, i) => foldWords(all[i]!, f, i));
    return [
      `${capital(cellsWords(s))}.`,
      `It is folded ${times}, ${s.folds.length === 1 ? "the fold drawn on the strip" : "each fold drawn on the strip as folded so far"}, its line dashed and a curved arrow from the part that moves, above the strip for over and dashed below for under.`,
      `${capital(folds.join("; "))}.`,
      endWords(s, all[all.length - 1]!),
    ].join(" ");
  },
};
