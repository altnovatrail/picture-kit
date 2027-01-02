import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, type Tongue } from "../lang.ts";
import type { Pen } from "../pen.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems } from "../read.ts";
import {
  type Adjective,
  adjective,
  agree,
  colorsRu,
  counted,
  formOf,
  noun,
  numberRu,
} from "../ru.ts";
import { type ColorName, colorNames, colors, ink, isColor, outline } from "../style.ts";
import { n, type P, poly } from "../svg.ts";
import { shapePath } from "../things.ts";
import { article, listOf } from "../words.ts";
import {
  type Atom,
  andThen,
  atomsOf,
  type Box,
  boxOf,
  centreOf,
  identity,
  innerLines,
  key,
  loopsOf,
  type Mat,
  mapAtom,
  type Part,
  partQuarters,
  partRu,
  parts,
  partWords,
  pieceCount,
  placeRu,
  sheetAtoms,
  transposed,
  turnMat,
  turnOf,
  ways,
  waysRu,
} from "./fold-parts.ts";

/**
 * Fold: a sheet of paper, a rectangle of squares, folded in half one to three
 * times, then punched with holes or cut, drawn as steps in a row: the sheet
 * with the dashed line of its first fold and a curved arrow from the half that
 * moves to the half it lies on, the folded sheet with its next fold, and so on
 * to the folded sheet with its holes and its cuts, the parts cut off dashed.
 * After an arrow the picture may end with the sheet unfolded again, or with a
 * "?" in its place; or it may show the unfolded sheet alone, as an option of a
 * choice. The program unfolds the sheet itself, quarter of a square by
 * quarter, so the unfolded sheet is exactly what the folds, holes and cuts
 * make, every hole turned or mirrored as the folds turn it.
 *
 * A fold is named by the half that moves and the half it lies on — "left
 * onto right", "top-right onto bottom-left" — and folds the sheet as folded so
 * far along its middle line of that direction. A place on the folded sheet is
 * [row, column], counted from 1 at the top left of the folded sheet. A hole is
 * punched in the middle of a whole square of it; a cut takes off a square or a
 * part of one: "nw", "ne", "se", "sw", the half at that corner of a square cut
 * along a diagonal, or "top", "right", "bottom", "left", the quarter between
 * that side and the centre. A sheet folded, or drawn in steps, has up to six
 * holes; a sheet shown unfolded with no folds, the option of a choice, up to
 * eight, as many as two holes make through two folds.
 */
export const foldNames = [
  "left onto right",
  "right onto left",
  "top onto bottom",
  "bottom onto top",
  "top-right onto bottom-left",
  "bottom-left onto top-right",
  "top-left onto bottom-right",
  "bottom-right onto top-left",
] as const;
export type FoldName = (typeof foldNames)[number];
export const holeShapes = [
  "circle",
  "square",
  "triangle",
  "diamond",
  "star",
  "heart",
  "moon",
  "cross",
] as const;
export type HoleShape = (typeof holeShapes)[number];
export const shows = ["steps", "result", "ask", "unfolded"] as const;
export type Show = (typeof shows)[number];
export const holeTurns = [0, 90, 180, 270] as const;

export type Hole = { at: [number, number]; shape: HoleShape; turn?: number };
export type Cut = [number, number] | [number, number, Part];
export type Sheet = { rows: number; cols: number; color?: ColorName; grid?: boolean };
export type FoldScene = {
  kind: "fold";
  sheet: Sheet;
  folds?: FoldName[];
  holes?: Hole[];
  cuts?: Cut[];
  show?: Show;
};

const most = { side: 8, folds: 3, holes: 6, openHoles: 8, cuts: 8 };
const biggest = 40;
const smallest = 22;
const room = 640 - 2 * margin - 2 * outline;
const arrowW = 28;
const gap = 9;
const holeSize = 0.6;

type Dir = "vertical" | "horizontal" | "diagonal" | "anti";
const foldDir: Record<FoldName, Dir> = {
  "left onto right": "vertical",
  "right onto left": "vertical",
  "top onto bottom": "horizontal",
  "bottom onto top": "horizontal",
  "top-right onto bottom-left": "diagonal",
  "bottom-left onto top-right": "diagonal",
  "top-left onto bottom-right": "anti",
  "bottom-right onto top-left": "anti",
};
/** Whether a point lies on the side of the line that moves; k places the line. */
const moves: Record<FoldName, (p: P, k: number) => boolean> = {
  "left onto right": (p, k) => p.x < k,
  "right onto left": (p, k) => p.x > k,
  "top onto bottom": (p, k) => p.y < k,
  "bottom onto top": (p, k) => p.y > k,
  "top-right onto bottom-left": (p, k) => p.x - p.y > k,
  "bottom-left onto top-right": (p, k) => p.x - p.y < k,
  "top-left onto bottom-right": (p, k) => p.x + p.y < k,
  "bottom-right onto top-left": (p, k) => p.x + p.y > k,
};
const lineWords: Record<Dir, string> = {
  vertical: "",
  horizontal: "",
  diagonal: ", along the slanting line from its top left down to its bottom right",
  anti: ", along the slanting line from its bottom left up to its top right",
};

/** The way each hole points when it is punched upright, as an index of ways; none for a round one. */
const holeWay: Record<HoleShape, number | undefined> = {
  circle: undefined,
  square: undefined,
  diamond: undefined,
  cross: undefined,
  triangle: 0,
  star: 0,
  heart: 2,
  moon: 1,
};

type Line = { dir: Dir; k: number; mirror: Mat };

function lineOf(name: FoldName, box: Box): Line {
  const dir = foldDir[name];
  const cx = (box.x0 + box.x1) / 2;
  const cy = (box.y0 + box.y1) / 2;
  if (dir === "vertical") return { dir, k: cx, mirror: [-1, 0, 0, 1, 2 * cx, 0] };
  if (dir === "horizontal") return { dir, k: cy, mirror: [1, 0, 0, -1, 0, 2 * cy] };
  if (dir === "diagonal") {
    const k = cx - cy;
    return { dir, k, mirror: [0, 1, 1, 0, k, -k] };
  }
  const k = cx + cy;
  return { dir, k, mirror: [0, -1, -1, 0, k, k] };
}

/** A step is the sheet as folded so far and the fold made next. */
type Step = { region: Atom[]; name: FoldName; line: Line; moving: Atom[]; staying: Atom[] };
type Folded = {
  steps: Step[];
  final: Atom[];
  /** Where each atom of the flat sheet lies once folded, and the map that took it there. */
  pos: Atom[];
  maps: Mat[];
};

/** foldSheet folds the sheet; it records a problem and stops at the first fold it cannot make. */
function foldSheet(
  sheet: Sheet,
  folds: readonly FoldName[],
  problems?: Problems,
): Folded | undefined {
  const pos = sheetAtoms(sheet.rows, sheet.cols);
  const maps: Mat[] = pos.map(() => identity);
  const steps: Step[] = [];
  let region = pos.map((a) => ({ ...a }));
  for (const [i, name] of folds.entries()) {
    const box = boxOf(region);
    const line = lineOf(name, box);
    const w = box.x1 - box.x0;
    const h = box.y1 - box.y0;
    if (!Number.isInteger(line.k)) {
      problems?.push(
        line.dir === "vertical"
          ? `folds[${i}]: the sheet is ${w} squares wide here, so its middle line runs through squares; fold it in half from left to right only when its width is even`
          : line.dir === "horizontal"
            ? `folds[${i}]: the sheet is ${h} squares high here, so its middle line runs through squares; fold it in half from top to bottom only when its height is even`
            : `folds[${i}]: the slanting line through the middle of the sheet does not run along the diagonals of its squares`,
      );
      return undefined;
    }
    const inRegion = new Set(region.map(key));
    if (!region.every((a) => inRegion.has(key(mapAtom(a, line.mirror))))) {
      problems?.push(
        `folds[${i}]: the sheet as folded so far, ${w} by ${h} squares, has no halves that lie on each other along that line; fold a rectangle across its middle, a square also along a diagonal, a triangle along its middle line`,
      );
      return undefined;
    }
    const moving = region.filter((a) => moves[name](centreOf(a), line.k));
    const staying = region.filter((a) => !moves[name](centreOf(a), line.k));
    steps.push({ region, name, line, moving, staying });
    pos.forEach((a, j) => {
      if (!moves[name](centreOf(a), line.k)) return;
      pos[j] = mapAtom(a, line.mirror);
      maps[j] = andThen(maps[j]!, line.mirror);
    });
    region = staying;
  }
  return { steps, final: region, pos, maps };
}

/** origin is the top-left square of the folded sheet, from which its places count. */
function originOf(final: readonly Atom[]): { r: number; c: number; rows: number; cols: number } {
  const box = boxOf(final);
  const r = Math.floor(box.y0);
  const c = Math.floor(box.x0);
  return { r, c, rows: Math.ceil(box.y1) - r, cols: Math.ceil(box.x1) - c };
}

/**
 * Image is a hole as it lies on the sheet laid open: its square, from 0 at the top left, its shape,
 * and its turn, 0 for a shape that looks the same turned.
 */
export type Image = { r: number; c: number; shape: HoleShape; turn: number };

/**
 * unfold works out the sheet of a checked scene laid open, as the kind draws and words it: the
 * atoms of the sheet that stay, the parts cut away gone, and every image of every hole, in the
 * order of their squares. An open sheet, with no folds, is itself.
 */
export function unfold(scene: FoldScene): { atoms: Atom[]; holes: Image[] } {
  return laidOpen(scene, foldSheet(scene.sheet, scene.folds ?? [])!);
}

/** laidOpen is unfold of a sheet already folded. */
function laidOpen(scene: FoldScene, folded: Folded): { atoms: Atom[]; holes: Image[] } {
  const o = originOf(folded.final);
  const cut = new Set<number>();
  for (const c of scene.cuts ?? [])
    for (const a of atomsOf(o.r + c[0] - 1, o.c + c[1] - 1, c[2] ?? "whole")) cut.add(key(a));
  const flat = sheetAtoms(scene.sheet.rows, scene.sheet.cols);
  const atoms = flat.filter((_, i) => !cut.has(key(folded.pos[i]!)));
  const holes: Image[] = [];
  for (let r = 0; r < scene.sheet.rows; r++)
    for (let c = 0; c < scene.sheet.cols; c++) {
      const i = (r * scene.sheet.cols + c) * 4;
      const at = folded.pos[i]!;
      const whole = [1, 2, 3].every((q) => {
        const p = folded.pos[i + q]!;
        return p.r === at.r && p.c === at.c;
      });
      if (!whole) continue;
      const hole = (scene.holes ?? []).find(
        (h) => o.r + h.at[0] - 1 === at.r && o.c + h.at[1] - 1 === at.c,
      );
      if (!hole) continue;
      // The hole was punched upright, turned by its turn, on the folded sheet;
      // on the flat sheet it lies as the folds that took this square there,
      // undone, make it.
      const pose = andThen(turnMat(hole.turn ?? 0), transposed(folded.maps[i]!));
      const way = holeWay[hole.shape];
      holes.push({ r, c, shape: hole.shape, turn: way === undefined ? 0 : turnOf(pose, way) });
    }
  return { atoms, holes };
}

function cutAtoms(scene: FoldScene, final: readonly Atom[]): Atom[] {
  const o = originOf(final);
  return (scene.cuts ?? []).flatMap((c) =>
    atomsOf(o.r + c[0] - 1, o.c + c[1] - 1, c[2] ?? "whole"),
  );
}

// Checking.

function checkSheet(sheet: unknown, problems: Problems): void {
  if (!isObj(sheet)) {
    problems.push("sheet: must be the sheet's rows and cols, and its color");
    return;
  }
  only(sheet, ["rows", "cols", "color", "grid"], "sheet", problems);
  int(sheet.rows, "sheet.rows", problems, 1, most.side);
  int(sheet.cols, "sheet.cols", problems, 1, most.side);
  if (sheet.color !== undefined && (!isColor(sheet.color) || sheet.color === "white"))
    problems.push(
      `sheet.color: must be a colour other than white, which would hide the white holes: ${colorNames.filter((c) => c !== "white").join(", ")}`,
    );
  if (sheet.grid !== undefined && typeof sheet.grid !== "boolean")
    problems.push("sheet.grid: must be true or false");
}

function checkHoles(scene: Obj, final: readonly Atom[], problems: Problems): void {
  if (scene.holes === undefined) return;
  const o = originOf(final);
  const inFinal = new Set(final.map(key));
  const seen = new Map<string, number>();
  const { folds = [], show } = scene;
  const open = show === "unfolded" && Array.isArray(folds) && folds.length === 0;
  list(scene.holes, "holes", problems, 0, open ? most.openHoles : most.holes).forEach((h, i) => {
    const path = `holes[${i}]`;
    if (!isObj(h)) {
      problems.push(`${path}: must be a hole: at and shape`);
      return;
    }
    only(h, ["at", "shape", "turn"], path, problems);
    oneOf(h.shape, holeShapes, `${path}.shape`, problems);
    if (h.turn !== undefined && !(holeTurns as readonly unknown[]).includes(h.turn))
      problems.push(`${path}.turn: must be one of ${holeTurns.join(", ")}, clockwise`);
    const at = placeOf(h.at, `${path}.at`, o, problems);
    if (!at) return;
    const whole = atomsOf(o.r + at[0] - 1, o.c + at[1] - 1, "whole").every((a) =>
      inFinal.has(key(a)),
    );
    if (!whole)
      problems.push(
        `${path}.at: the square at row ${at[0]}, column ${at[1]} is not a whole square of the folded sheet; punch a hole in a whole one`,
      );
    const name = `${at}`;
    const other = seen.get(name);
    if (other !== undefined) problems.push(`${path}.at: holes[${other}] is in that square already`);
    seen.set(name, i);
  });
}

function placeOf(
  value: unknown,
  path: string,
  o: { rows: number; cols: number },
  problems: Problems,
): [number, number] | undefined {
  if (!Array.isArray(value) || value.length !== 2) {
    problems.push(
      `${path}: must be [row, column], counted from 1 at the top left of the folded sheet`,
    );
    return undefined;
  }
  const before = problems.length;
  const r = int(value[0], `${path}[0]`, problems, 1, o.rows);
  const c = int(value[1], `${path}[1]`, problems, 1, o.cols);
  return problems.length > before ? undefined : [r, c];
}

function checkCuts(scene: Obj, final: readonly Atom[], problems: Problems): void {
  if (scene.cuts === undefined) return;
  const o = originOf(final);
  const inFinal = new Set(final.map(key));
  const taken = new Map<number, number>();
  const holes = (Array.isArray(scene.holes) ? scene.holes : []) as Hole[];
  list(scene.cuts, "cuts", problems, 0, most.cuts).forEach((cut, i) => {
    const path = `cuts[${i}]`;
    if (!Array.isArray(cut) || cut.length < 2 || cut.length > 3) {
      problems.push(
        `${path}: must be [row, column] for a whole square, or [row, column, part] with a part: ${parts.slice(1).join(", ")}`,
      );
      return;
    }
    const before = problems.length;
    const at = placeOf(cut.slice(0, 2), path, o, problems);
    const part = cut.length === 3 ? oneOf(cut[2], parts, `${path}[2]`, problems) : "whole";
    if (!at || problems.length > before) return;
    const atoms = atomsOf(o.r + at[0] - 1, o.c + at[1] - 1, part);
    if (!atoms.every((a) => inFinal.has(key(a)))) {
      problems.push(
        `${path}: that part of the square at row ${at[0]}, column ${at[1]} is not on the folded sheet`,
      );
      return;
    }
    for (const a of atoms) {
      const other = taken.get(key(a));
      if (other !== undefined) {
        problems.push(`${path}: overlaps cuts[${other}]; each part is cut once`);
        return;
      }
    }
    for (const a of atoms) taken.set(key(a), i);
    const hole = holes.findIndex(
      (h) => isObj(h) && Array.isArray(h.at) && h.at[0] === at[0] && h.at[1] === at[1],
    );
    if (hole >= 0)
      problems.push(`${path}: holes[${hole}] is in that square; a hole needs a whole square`);
  });
  if (problems.length === 0 && final.every((a) => taken.has(key(a))))
    problems.push("cuts: they cut away the whole folded sheet; leave some of it");
}

// Laying the picture out.

type Frame =
  | { what: "fold"; step: Step; box: Box }
  | { what: "folded"; atoms: Atom[]; box: Box }
  | { what: "flat"; box: Box }
  | { what: "ask"; box: Box };

function framesOf(scene: FoldScene, folded: Folded): Frame[] {
  const flat: Box = { x0: 0, y0: 0, x1: scene.sheet.cols, y1: scene.sheet.rows };
  const show = scene.show ?? "steps";
  if (show === "unfolded") return [{ what: "flat", box: flat }];
  const frames: Frame[] = folded.steps.map((step) => ({
    what: "fold",
    step,
    box: boxOf(step.region),
  }));
  frames.push({ what: "folded", atoms: folded.final, box: boxOf(folded.final) });
  if (show === "result") frames.push({ what: "flat", box: flat });
  if (show === "ask") frames.push({ what: "ask", box: flat });
  return frames;
}

/** sizeOf is the side of a square in pixels, so that the frames fit side by side. */
function sizeOf(frames: readonly Frame[]): number {
  const squares = frames.reduce((sum, f) => sum + f.box.x1 - f.box.x0, 0);
  const joins = (frames.length - 1) * (arrowW + 2 * gap);
  return Math.min(biggest, (room - joins) / squares);
}

// Drawing.

function drawAtoms(
  pen: Pen,
  atoms: readonly Atom[],
  at: (p: P) => P,
  fill: string,
  stroke: Record<string, string | number>,
): void {
  pen.el("path", {
    d: loopsOf(atoms)
      .map((loop) => poly(loop.map(at)))
      .join(""),
    fill,
    "fill-rule": "evenodd",
    ...stroke,
  });
}

/** drawPaper draws paper: its fill, the lines of its squares when asked, its outline. */
function drawPaper(pen: Pen, atoms: readonly Atom[], at: (p: P) => P, scene: FoldScene): void {
  const color = colors[scene.sheet.color ?? "yellow"];
  drawAtoms(pen, atoms, at, color.fill, {});
  if (scene.sheet.grid) {
    const lines = innerLines(
      atoms,
      (a, b) =>
        Number.isInteger(a.x) &&
        Number.isInteger(a.y) &&
        Number.isInteger(b.x) &&
        Number.isInteger(b.y),
    );
    if (lines.length > 0)
      pen.el("path", {
        d: lines.map(([a, b]) => poly([at(a), at(b)], false)).join(""),
        stroke: color.dark,
        "stroke-width": 1.5,
      });
  }
  drawAtoms(pen, atoms, at, "none", {
    stroke: ink,
    "stroke-width": outline,
    "stroke-linejoin": "round",
  });
}

function drawHole(pen: Pen, shape: HoleShape, turn: number, x: number, y: number, s: number): void {
  pen.el("path", {
    class: "hole",
    // A radius of whole tenths: shapePath writes a circle as two arcs whose
    // radius and chord it rounds apart, and a radius rounded up bulges them.
    d: shapePath(shape, x, y, Math.round(s * holeSize * 5) / 5),
    fill: "#ffffff",
    stroke: ink,
    "stroke-width": 2,
    "stroke-linejoin": "round",
    transform: turn === 0 ? undefined : `rotate(${turn} ${n(x)} ${n(y)})`,
  });
}

/** drawFoldSign draws a fold's dashed crease and a curved arrow from the half that moves onto the other. */
function drawFoldSign(pen: Pen, step: Step, at: (p: P) => P): void {
  const crease = innerLines(step.region, (a, b) => onLine(step.line, a) && onLine(step.line, b));
  pen.el("path", {
    class: "crease",
    d: crease.map(([a, b]) => poly([at(a), at(b)], false)).join(""),
    stroke: ink,
    "stroke-width": 2,
    "stroke-dasharray": "6 5",
    "stroke-linecap": "round",
  });
  const mean = (atoms: readonly Atom[]): P => {
    const ps = atoms.map(centreOf);
    return at({
      x: ps.reduce((s, p) => s + p.x, 0) / ps.length,
      y: ps.reduce((s, p) => s + p.y, 0) / ps.length,
    });
  };
  const from = mean(step.moving);
  const to = mean(step.staying);
  const d = { x: to.x - from.x, y: to.y - from.y };
  const a = { x: from.x + d.x * 0.08, y: from.y + d.y * 0.08 };
  const b = { x: to.x - d.x * 0.08, y: to.y - d.y * 0.08 };
  // The arrow bows away from the paper's bottom right, so that it reads as a
  // flap lifted over the line, the same way for every fold.
  let side = { x: d.y, y: -d.x };
  if (side.y > 0 || (side.y === 0 && side.x > 0)) side = { x: -side.x, y: -side.y };
  const c = { x: (a.x + b.x) / 2 + side.x * 0.45, y: (a.y + b.y) / 2 + side.y * 0.45 };
  pen.el("path", {
    class: "fold-arrow",
    d: `M${n(a.x)} ${n(a.y)}Q${n(c.x)} ${n(c.y)} ${n(b.x)} ${n(b.y)}`,
    fill: "none",
    stroke: ink,
    "stroke-width": outline,
    "stroke-linecap": "round",
  });
  const t = { x: b.x - c.x, y: b.y - c.y };
  const len = Math.hypot(t.x, t.y);
  const u = { x: t.x / len, y: t.y / len };
  pen.el("path", {
    d: poly([
      { x: b.x + u.x * 4, y: b.y + u.y * 4 },
      { x: b.x - u.x * 9 - u.y * 7, y: b.y - u.y * 9 + u.x * 7 },
      { x: b.x - u.x * 9 + u.y * 7, y: b.y - u.y * 9 - u.x * 7 },
    ]),
    fill: ink,
    stroke: ink,
    "stroke-width": 1.5,
    "stroke-linejoin": "round",
  });
}

function onLine(line: Line, p: P): boolean {
  const v =
    line.dir === "vertical"
      ? p.x
      : line.dir === "horizontal"
        ? p.y
        : line.dir === "diagonal"
          ? p.x - p.y
          : p.x + p.y;
  return Math.abs(v - line.k) < 1e-9;
}

/** drawArrow draws the grey arrow from one step to the next. */
export function drawArrow(pen: Pen, x: number, mid: number): void {
  const b = x + arrowW;
  pen.el("path", {
    d: poly([
      { x, y: mid - 4 },
      { x: b - 12, y: mid - 4 },
      { x: b - 12, y: mid - 11 },
      { x: b, y: mid },
      { x: b - 12, y: mid + 11 },
      { x: b - 12, y: mid + 4 },
      { x, y: mid + 4 },
    ]),
    fill: colors.gray.fill,
    stroke: ink,
    "stroke-width": 2,
    "stroke-linejoin": "round",
  });
}

// Words.

function holeWords(shape: HoleShape, turn: number): string {
  const way = holeWay[shape];
  const pointing = way === undefined ? "" : ways[(way + turn / 90) % 4]!;
  switch (shape) {
    case "circle":
      return "round hole";
    case "square":
      return "square hole";
    case "diamond":
      return "diamond-shaped hole";
    case "cross":
      return "cross-shaped hole";
    case "triangle":
      return `triangular hole pointing ${pointing}`;
    case "star":
      return `star-shaped hole with a point ${pointing}`;
    case "heart":
      return `heart-shaped hole with its tip ${pointing}`;
    case "moon":
      return `crescent-shaped hole with its tips ${pointing}`;
  }
}

function sheetWords(sheet: Sheet): string {
  const color = colors[sheet.color ?? "yellow"].word;
  const form = sheet.rows === sheet.cols ? "square " : "";
  return `${article(`${color} ${form}sheet`)} of paper, ${sheet.cols} square${sheet.cols === 1 ? "" : "s"} wide and ${sheet.rows} high${sheet.grid ? ", with the lines of its squares drawn on it" : ""}`;
}

/** shapeWords says what shape the folded sheet is. */
function shapeWords(atoms: readonly Atom[]): string {
  const box = boxOf(atoms);
  const w = box.x1 - box.x0;
  const h = box.y1 - box.y0;
  const size = `${w} square${w === 1 ? "" : "s"} wide and ${h} high`;
  const loops = loopsOf(atoms);
  const pts = loops[0]!;
  if (loops.length === 1 && pts.length === 4)
    return `${w === h ? "a square" : "a rectangle"}, ${size}`;
  if (loops.length === 1 && pts.length === 3) {
    const right = pts.find((p, i) => {
      const a = pts[(i + 1) % 3]!;
      const b = pts[(i + 2) % 3]!;
      return Math.abs((a.x - p.x) * (b.x - p.x) + (a.y - p.y) * (b.y - p.y)) < 1e-9;
    })!;
    const across = right.x === box.x0 ? "left" : right.x === box.x1 ? "right" : "";
    const down = right.y === box.y0 ? "top" : right.y === box.y1 ? "bottom" : "";
    if (across && down) return `a triangle with its right angle at the ${down} ${across}, ${size}`;
    const way = across || (down === "top" ? "up" : "down");
    const long = { left: "right", right: "left", up: "bottom", down: "top" }[way] ?? "";
    return `a triangle pointing ${way}, its long side on the ${long}, ${size}`;
  }
  return `a shape ${size}`;
}

function sayPlace(r: number, c: number): string {
  return `row ${r}, column ${c}`;
}

/** flatWords says the sheet unfolded: its holes, the parts cut away, the pieces it falls into. */
function flatWords(scene: FoldScene, folded: Folded): string {
  const { atoms, holes } = laidOpen(scene, folded);
  const out: string[] = [];
  const groups = new Map<string, { count: number; places: string[] }>();
  for (const h of holes) {
    const name = holeWords(h.shape, h.turn);
    const g = groups.get(name) ?? { count: 0, places: [] };
    g.count++;
    g.places.push(sayPlace(h.r + 1, h.c + 1));
    groups.set(name, g);
  }
  if (holes.length > 0)
    out.push(
      `with ${holes.length} hole${holes.length === 1 ? "" : "s"}: ${[...groups.entries()]
        .map(
          ([name, g]) =>
            `${g.count === 1 ? article(name) : `${g.count} ${name.replace("hole", "holes")}`} at ${g.places.join("; ")}`,
        )
        .join("; and ")}`,
    );
  const kept = new Set(atoms.map(key));
  const gone: string[] = [];
  for (let r = 0; r < scene.sheet.rows; r++)
    for (let c = 0; c < scene.sheet.cols; c++) {
      const qs = [0, 1, 2, 3].filter((q) => !kept.has(key({ r, c, q })));
      if (qs.length === 0) continue;
      const part = (Object.keys(partQuarters) as Part[]).find(
        (p) => partQuarters[p].length === qs.length && partQuarters[p].every((q) => qs.includes(q)),
      );
      gone.push(
        part
          ? partWords(part, r + 1, c + 1)
          : `the ${listOf(qs.map((q) => ["top", "right", "bottom", "left"][q]!))} quarters of the square at ${sayPlace(r + 1, c + 1)}`,
      );
    }
  if (gone.length > 0) out.push(`with cut away: ${gone.join("; ")}`);
  const pieces = pieceCount(atoms);
  const words = `${sheetWords(scene.sheet)}${out.length > 0 ? `, ${out.join(", and ")}` : ""}`;
  return pieces > 1 ? `${words}; it is in ${pieces} pieces` : words;
}

function cap(words: string): string {
  return `${words[0]!.toUpperCase()}${words.slice(1)}`;
}

// Words in Russian.

const squareRu = noun("f", "клетка", "клетки", "клеток", "клетки");
const holeRu = noun("n", "отверстие", "отверстия", "отверстий", "отверстия");
const layerRu = noun("m", "слой", "слоя", "слоёв", "слои");
const pieceRu = noun("f", "часть", "части", "частей", "части");

/** The halves a fold names, as it moves them and lays them: "левую половину на правую". */
const halvesRu: Record<string, string> = {
  left: "левую",
  right: "правую",
  top: "верхнюю",
  bottom: "нижнюю",
  "top-right": "правую верхнюю",
  "bottom-left": "левую нижнюю",
  "top-left": "левую верхнюю",
  "bottom-right": "правую нижнюю",
};
const lineRu: Record<Dir, string> = {
  vertical: "",
  horizontal: "",
  diagonal: ", по косой линии из левого верхнего угла в правый нижний",
  anti: ", по косой линии из левого нижнего угла в правый верхний",
};
const timesRu = ["один раз", "два раза", "три раза"];

/** A hole in Russian: an adjective before "отверстие", or words after it, and how it points. */
function holeRu_(shape: HoleShape, turn: number): { before?: Adjective; after: string } {
  const way = holeWay[shape];
  const pointing = way === undefined ? "" : waysRu[(way + turn / 90) % 4]!;
  switch (shape) {
    case "circle":
      return { before: adjective("круглый"), after: "" };
    case "square":
      return { before: adjective("квадратный"), after: "" };
    case "diamond":
      return { after: "в форме ромба" };
    case "cross":
      return { after: "в форме крестика" };
    case "triangle":
      return { before: adjective("треугольный"), after: `вершиной ${pointing}` };
    case "star":
      return { after: `в форме звезды лучом ${pointing}` };
    case "heart":
      return { after: `в форме сердечка кончиком ${pointing}` };
    case "moon":
      return { after: `в форме полумесяца рожками ${pointing}` };
  }
}

/** holesRu says some holes of one kind, one with no number, more with theirs: "2 круглых отверстия". */
function holesRu(shape: HoleShape, turn: number, count?: number): string {
  const { before, after } = holeRu_(shape, turn);
  const word = count === undefined ? holeRu.one : formOf(holeRu, count);
  const words = [before ? agree(before, holeRu, count) : "", word, after].filter(Boolean).join(" ");
  return count === undefined ? words : `${count} ${words}`;
}

function sheetRu(sheet: Sheet): string {
  const color = colorsRu[sheet.color ?? "yellow"].m;
  const form = sheet.rows === sheet.cols ? "квадратный " : "";
  return `${color} ${form}лист бумаги, ${counted(sheet.cols, squareRu)} в ширину и ${sheet.rows} в высоту${sheet.grid ? ", расчерченный на клетки" : ""}`;
}

function shapeRu(atoms: readonly Atom[]): string {
  const box = boxOf(atoms);
  const w = box.x1 - box.x0;
  const h = box.y1 - box.y0;
  // A height of half squares keeps its point: the words of released pictures hold it.
  const size = `${numberRu(w)} ${formOf(squareRu, w)} в ширину и ${numberRu(h)} в высоту`;
  const loops = loopsOf(atoms);
  const pts = loops[0]!;
  if (loops.length === 1 && pts.length === 4)
    return `${w === h ? "квадрат" : "прямоугольник"}, ${size}`;
  if (loops.length === 1 && pts.length === 3) {
    const right = pts.find((p, i) => {
      const a = pts[(i + 1) % 3]!;
      const b = pts[(i + 2) % 3]!;
      return Math.abs((a.x - p.x) * (b.x - p.x) + (a.y - p.y) * (b.y - p.y)) < 1e-9;
    })!;
    const across = right.x === box.x0 ? "слева" : right.x === box.x1 ? "справа" : "";
    const down = right.y === box.y0 ? "сверху" : right.y === box.y1 ? "снизу" : "";
    if (across && down) return `треугольник с прямым углом ${across} ${down}, ${size}`;
    const way = across === "слева" ? 3 : across === "справа" ? 1 : down === "сверху" ? 0 : 2;
    const long = ["снизу", "слева", "сверху", "справа"][way];
    return `треугольник вершиной ${waysRu[way]}, длинной стороной ${long}, ${size}`;
  }
  return `фигура ${size}`;
}

/** flatRu says the sheet unfolded, in sentences: its holes, the parts cut away, the pieces it falls into. */
function flatRu(scene: FoldScene, folded: Folded): string {
  const { atoms, holes } = laidOpen(scene, folded);
  const out = [sheetRu(scene.sheet)];
  const groups = new Map<string, { shape: HoleShape; turn: number; places: string[] }>();
  for (const h of holes) {
    const name = holeWords(h.shape, h.turn);
    const g = groups.get(name) ?? { shape: h.shape, turn: h.turn, places: [] };
    g.places.push(placeRu(h.r + 1, h.c + 1));
    groups.set(name, g);
  }
  if (holes.length > 0)
    out.push(
      `В нём ${counted(holes.length, holeRu)}: ${[...groups.values()]
        .map((g) =>
          g.places.length === 1
            ? `${holesRu(g.shape, g.turn)} ${g.places[0]}`
            : `${holesRu(g.shape, g.turn, g.places.length)} — ${g.places.join("; ")}`,
        )
        .join("; и ")}`,
    );
  const kept = new Set(atoms.map(key));
  const gone: string[] = [];
  for (let r = 0; r < scene.sheet.rows; r++)
    for (let c = 0; c < scene.sheet.cols; c++) {
      const qs = [0, 1, 2, 3].filter((q) => !kept.has(key({ r, c, q })));
      if (qs.length > 0) gone.push(partRu(qs, r + 1, c + 1));
    }
  if (gone.length > 0) out.push(`Вырезано: ${gone.join("; ")}`);
  const pieces = pieceCount(atoms);
  if (pieces > 1) out.push(`Он разрезан на ${counted(pieces, pieceRu)}`);
  return out.join(". ");
}

function describeRu(typed: FoldScene): string {
  const folded = foldSheet(typed.sheet, typed.folds ?? [])!;
  const show = typed.show ?? "steps";
  const folds = typed.folds ?? [];
  if (show === "unfolded" || folds.length === 0) {
    const words = `${cap(flatRu(typed, folded))}.`;
    return show === "ask" ? `${words} После стрелки — знак вопроса.` : words;
  }
  const out = [`${cap(sheetRu(typed.sheet))}.`];
  const each = folded.steps.map((step) => {
    const [moving, staying] = step.name.split(" onto ") as [string, string];
    return `${halvesRu[moving]} половину на ${halvesRu[staying]}${lineRu[step.line.dir]}`;
  });
  out.push(
    `Его складывают пополам ${timesRu[folds.length - 1]}: ${
      each.length === 1
        ? each[0]
        : `сначала ${each.slice(0, -1).join(", затем ")}, затем ${each[each.length - 1]}`
    }.`,
  );
  out.push(
    `В сложенном виде это ${shapeRu(folded.final)}, в ${counted(2 ** folds.length, layerRu)} бумаги.`,
  );
  const holes = typed.holes ?? [];
  const counting = "клетки считаются от левого верхнего угла сложенного листа";
  if (holes.length > 0)
    out.push(
      `Сквозь все слои пробито ${holes.length === 1 ? "отверстие" : counted(holes.length, holeRu)}, ${counting}: ${holes
        .map((h) => `${holesRu(h.shape, h.turn ?? 0)} ${placeRu(h.at[0], h.at[1])}`)
        .join("; ")}.`,
    );
  const cuts = typed.cuts ?? [];
  if (cuts.length > 0)
    out.push(
      `${holes.length > 0 ? "Затем сквозь все слои вырезано" : `Сквозь все слои вырезано, ${counting}`}: ${cuts
        .map((c) => partRu(partQuarters[c[2] ?? "whole"], c[0], c[1]))
        .join("; ")}.`,
    );
  if (show === "ask")
    out.push("Затем лист снова разворачивают: знак вопроса стоит на месте того, каким он станет.");
  if (show === "result") out.push(`Развёрнутый лист: ${flatRu(typed, folded)}.`);
  return out.join(" ");
}

export const fold: Kind = {
  kind: "fold",
  members: ["kind", "sheet", "folds", "holes", "cuts", "show"],
  languages: ["en", "ru"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    checkSheet(scene.sheet, problems);
    if (scene.folds !== undefined)
      list(scene.folds, "folds", problems, 0, most.folds).forEach((f, i) => {
        oneOf(f, foldNames, `folds[${i}]`, problems);
      });
    if (scene.show !== undefined) oneOf(scene.show, shows, "show", problems);
    if (problems.length > 0) return;
    const typed = scene as unknown as FoldScene;
    const folded = foldSheet(typed.sheet, typed.folds ?? [], problems);
    if (!folded) return;
    checkHoles(scene, folded.final, problems);
    checkCuts(scene, folded.final, problems);
    if (problems.length > 0) return;
    if (sizeOf(framesOf(typed, folded)) < smallest)
      problems.push(
        `sheet: the steps do not fit side by side with squares of at least ${smallest} pixels; use a sheet of fewer squares, fewer folds, or show less`,
      );
  },
  draw(scene: Obj, pen: Pen) {
    const typed = scene as unknown as FoldScene;
    const folded = foldSheet(typed.sheet, typed.folds ?? [])!;
    const frames = framesOf(typed, folded);
    const s = sizeOf(frames);
    const high = Math.max(...frames.map((f) => f.box.y1 - f.box.y0)) * s;
    const mid = margin + outline + high / 2;
    let x = margin + outline;
    frames.forEach((frame, i) => {
      const { box } = frame;
      const w = (box.x1 - box.x0) * s;
      const top = mid - ((box.y1 - box.y0) * s) / 2;
      const at = (p: P): P => ({ x: x + (p.x - box.x0) * s, y: top + (p.y - box.y0) * s });
      if (frame.what === "fold") {
        drawPaper(pen, frame.step.region, at, typed);
        drawFoldSign(pen, frame.step, at);
      } else if (frame.what === "folded") {
        const cut = cutAtoms(typed, folded.final);
        const gone = new Set(cut.map(key));
        drawPaper(
          pen,
          folded.final.filter((a) => !gone.has(key(a))),
          at,
          typed,
        );
        if (cut.length > 0)
          drawAtoms(pen, cut, at, "none", {
            class: "cut",
            stroke: ink,
            "stroke-width": 2,
            "stroke-dasharray": "5 4",
            "stroke-linejoin": "round",
          });
        const o = originOf(folded.final);
        for (const h of typed.holes ?? []) {
          const c = at({ x: o.c + h.at[1] - 0.5, y: o.r + h.at[0] - 0.5 });
          drawHole(pen, h.shape, h.turn ?? 0, c.x, c.y, s);
        }
      } else if (frame.what === "flat") {
        const { atoms, holes } = laidOpen(typed, folded);
        drawPaper(pen, atoms, at, typed);
        for (const h of holes) {
          const c = at({ x: h.c + 0.5, y: h.r + 0.5 });
          drawHole(pen, h.shape, h.turn, c.x, c.y, s);
        }
      } else {
        pen.el("rect", {
          x,
          y: top,
          width: w,
          height: (box.y1 - box.y0) * s,
          fill: "#ffffff",
          stroke: ink,
          "stroke-width": outline,
          "stroke-dasharray": "7 6",
        });
        pen.text(x + w / 2, mid, "?", {
          size: Math.max(28, Math.min(64, Math.min(w, high) * 0.5)),
        });
      }
      x += w;
      if (i < frames.length - 1) {
        drawArrow(pen, x + gap, mid);
        x += arrowW + 2 * gap;
      }
    });
    return { width: x + outline + margin, height: mid + high / 2 + outline + margin };
  },
  describe(scene: Obj, tongue: Tongue = english) {
    const typed = scene as unknown as FoldScene;
    if (tongue.lang === "ru") return describeRu(typed);
    const folded = foldSheet(typed.sheet, typed.folds ?? [])!;
    const show = typed.show ?? "steps";
    const folds = typed.folds ?? [];
    if (show === "unfolded" || folds.length === 0) {
      const words = `${cap(flatWords(typed, folded))}.`;
      return show === "ask" ? `${words} After an arrow, a question mark.` : words;
    }
    const out = [`${cap(sheetWords(typed.sheet))}.`];
    const times = ["once", "twice", "three times"][folds.length - 1];
    const each = folded.steps.map((step) => {
      const [moving, staying] = step.name.split(" onto ");
      return `the ${moving} half onto the ${staying} half${lineWords[step.line.dir]}`;
    });
    out.push(
      `It is folded in half ${times}: ${
        each.length === 1
          ? each[0]
          : `first ${each.slice(0, -1).join(", then ")}, then ${each[each.length - 1]}`
      }.`,
    );
    out.push(
      `Folded, it is ${shapeWords(folded.final)}, with ${2 ** folds.length} layers of paper.`,
    );
    const holes = typed.holes ?? [];
    if (holes.length > 0)
      out.push(
        `${holes.length === 1 ? "A hole is" : `${holes.length} holes are`} punched through all the layers, its squares counted from the top left of the folded sheet: ${holes
          .map(
            (h) =>
              `${article(holeWords(h.shape, h.turn ?? 0))} in the square at ${sayPlace(h.at[0], h.at[1])}`,
          )
          .join("; ")}.`,
      );
    const cuts = typed.cuts ?? [];
    if (cuts.length > 0)
      out.push(
        `${holes.length > 0 ? "Then " : ""}${cuts.map((c) => partWords(c[2] ?? "whole", c[0], c[1])).join("; ")} ${cuts.length === 1 ? "is" : "are"} cut off through all the layers${holes.length > 0 ? "" : ", its squares counted from the top left of the folded sheet"}.`.replace(
          /^t/,
          "T",
        ),
      );
    if (show === "ask")
      out.push("Then the sheet is unfolded again: a question mark stands for what it looks like.");
    if (show === "result") out.push(`Unfolded again, it is ${flatWords(typed, folded)}.`);
    return out.join(" ");
  },
};
