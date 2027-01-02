import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, type Lang, phoneLooks, type Tongue } from "../lang.ts";
import { type Pen, textWidth } from "../pen.ts";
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
  adjective,
  agree,
  colorsRu,
  coloured,
  counted,
  formOf as formRu,
  listRu,
  type Noun,
  noun,
  plural,
} from "../ru.ts";
import { type ColorName, colors, ink, isColor, outline, soft, textOn } from "../style.ts";
import { n } from "../svg.ts";
import { article, capital, listOf } from "../words.ts";
import {
  cellsOf,
  determine,
  type Form,
  Frac,
  formOf,
  type Given,
  heightOf,
  type Model,
  plus,
  type Quantity,
  type Range,
  type Region,
  truthOf,
  widthOf,
} from "./rects-parts.ts";

/**
 * Rects: rectangles cut into rectangles, figures of rectangles, rectangles that overlap, and a
 * sheet folded in stages — the pictures of tasks on areas and perimeters. A part stands on a grid
 * of squares by [x, y, w, h], x to the right and y down: the grid keeps the order of the cuts and
 * which parts touch, not their sizes, so the picture is not to scale. facts give the true width
 * of each column of the grid and the true height of each row, and the check holds every label to
 * them and proves that the labels shown fix the one "?".
 *
 * - With a frame and no overlap, the parts tile the frame, a rectangle cut into rectangles.
 * - With no frame, the parts touch along their sides into one figure, its outline drawn bold.
 * - With overlap, the parts may lie over one another, see-through, as carpets on a floor (the
 *   frame, if any) or panes of glass. On a floor one part is enough — a carpet in a room, a pool
 *   with a path round it, a window in a wall — and it leaves some of the floor bare; with no
 *   floor there are two at least. base says what the floor is — a wall, a garden, a board —, for
 *   the picture's words alone; left out, it is a floor.
 * - With folds, the frame is a sheet, white on its front and back-coloured on its back, folded
 *   over along lines across it in stages drawn left to right, each stage's perimeter beneath it.
 *
 * A part shows its name, a capital letter, in its corner, and inside it its area or perimeter or
 * both, a number or "?"; a square has a tick on each side, or as many as its ticks says, 1 to 3:
 * once one square gives ticks, squares with as many are of one size and squares with other numbers
 * are not, one that gives none having 1, and the prover knows the equal ones; parts with the same
 * twin are identical rectangles, drawn alike. A mark is a bracket along the outline with a length. whole gives,
 * written beneath the picture, the area or perimeter of the whole — the frame, or with no frame the
 * figure the parts make together — and, of parts that overlap, the area they cover, the area of
 * their overlaps, covered twice or more, and the bare area of the floor. One part on a floor
 * overlaps nothing, so it takes no whole.overlap. whole.square, true or left out, says that the
 * frame — the whole rectangle, or the floor of overlap — is a square: the frame is drawn as many
 * squares across as down and the facts make it one. Each side of the outline has a tick, one more
 * than any part where a part is a square too, so that the two are never taken for equal, and beneath stands "The
 * whole is a square." or "The floor is a square.". The prover then knows its width is its height.
 */
export type Label = number | "?";
export type RectPart = {
  at: [number, number, number, number];
  name?: string;
  area?: Label;
  perimeter?: Label;
  fill?: ColorName;
  square?: true;
  ticks?: number;
  twin?: string;
};
export type Mark = { from: [number, number]; to: [number, number]; length: Label };
export const edges = ["left", "right", "top", "bottom"] as const;
export type Edge = (typeof edges)[number];
export type Fold = { edge: Edge; depth: number };
export const units = ["mm", "cm", "dm", "m"] as const;
export type Unit = (typeof units)[number];
/** What the frame of overlap may be: the thing its parts lie on, or in, in both languages. */
const baseWords = {
  floor: { where: "on", ru: "пол", of: "пола", lies: "на нём", its: "его" },
  wall: { where: "on", ru: "стена", of: "стены", lies: "на ней", its: "её" },
  garden: { where: "in", ru: "сад", of: "сада", lies: "в нём", its: "его" },
  yard: { where: "in", ru: "двор", of: "двора", lies: "в нём", its: "его" },
  field: { where: "on", ru: "поле", of: "поля", lies: "на нём", its: "его" },
  board: { where: "on", ru: "доска", of: "доски", lies: "на ней", its: "её" },
  sheet: { where: "on", ru: "лист", of: "листа", lies: "на нём", its: "его" },
  stage: { where: "on", ru: "сцена", of: "сцены", lies: "на ней", its: "её" },
} as const;
export type Base = keyof typeof baseWords;
export const bases = Object.keys(baseWords) as readonly Base[];

export type RectsScene = {
  kind: "rects";
  frame?: [number, number];
  parts?: RectPart[];
  overlap?: boolean;
  base?: Base;
  folds?: Fold[];
  back?: ColorName;
  perimeters?: (Label | null)[];
  marks?: Mark[];
  whole?: {
    area?: Label;
    perimeter?: Label;
    covered?: Label;
    overlap?: Label;
    bare?: Label;
    square?: true;
  };
  unit?: Unit;
  facts: { widths: number[]; heights: number[] };
};

const mostAcross = 16;
const mostDown = 12;
const mostParts = 12;
const mostMarks = 8;
const mostFolds = 3;
/** The most ticks on a side of a square part. */
const mostTicks = 3;
const biggest = 99999;
const largestFact = largestNumber;
const labelSize = 18;
const nameSize = 16;
const lineGap = 22;
const bracketOff = 10;
const bracketLeg = 6;
const overlapColors: ColorName[] = ["blue", "orange", "green", "purple", "red", "yellow"];

// --- the grid ----------------------------------------------------------------------------------

/** The kind of picture a scene is: a frame cut into parts, a figure, parts that overlap, or folds. */
export type Mode = "split" | "figure" | "overlap" | "folds";

export function modeOf(s: RectsScene): Mode {
  if (s.folds !== undefined) return "folds";
  if (s.overlap === true) return "overlap";
  return s.frame === undefined ? "figure" : "split";
}

/** sizeOf is the grid of squares: the frame, or what the parts span. */
export function sizeOf(s: RectsScene): [number, number] {
  if (s.frame) return s.frame;
  const parts = s.parts ?? [];
  return [
    Math.max(...parts.map((p) => p.at[0] + p.at[2])),
    Math.max(...parts.map((p) => p.at[1] + p.at[3])),
  ];
}

/**
 * Cuts are the lines of the grid that part something: where a part, the frame or a mark begins
 * or ends. gx maps a line of squares to the gap it starts, and the gaps between cuts are the
 * columns and rows the words and the prover name.
 */
export type Cuts = { xs: number[]; ys: number[]; gx: Map<number, number>; gy: Map<number, number> };

export function cutsOf(s: RectsScene): Cuts {
  const [w, h] = sizeOf(s);
  const xs = new Set([0, w]);
  const ys = new Set([0, h]);
  if (s.folds) {
    for (let x = 0; x <= w; x++) xs.add(x);
    for (let y = 0; y <= h; y++) ys.add(y);
  }
  for (const p of s.parts ?? []) {
    xs.add(p.at[0]).add(p.at[0] + p.at[2]);
    ys.add(p.at[1]).add(p.at[1] + p.at[3]);
  }
  for (const m of s.marks ?? []) {
    xs.add(m.from[0]).add(m.to[0]);
    ys.add(m.from[1]).add(m.to[1]);
  }
  const sx = [...xs].sort((a, b) => a - b);
  const sy = [...ys].sort((a, b) => a - b);
  return {
    xs: sx,
    ys: sy,
    gx: new Map(sx.map((x, i) => [x, i])),
    gy: new Map(sy.map((y, i) => [y, i])),
  };
}

/** regionOf is where a part stands among the gaps. */
function regionOf(c: Cuts, at: readonly number[]): Region {
  return {
    xs: [c.gx.get(at[0]!)!, c.gx.get(at[0]! + at[2]!)!],
    ys: [c.gy.get(at[1]!)!, c.gy.get(at[1]! + at[3]!)!],
  };
}

/** cover counts, for every square of the grid, the parts over it. */
function coverOf(s: RectsScene): number[][] {
  const [w, h] = sizeOf(s);
  const out = Array.from({ length: h }, () => Array.from({ length: w }, () => 0));
  for (const p of s.parts ?? [])
    for (let y = p.at[1]; y < p.at[1] + p.at[3]; y++)
      for (let x = p.at[0]; x < p.at[0] + p.at[2]; x++) out[y]![x]!++;
  return out;
}

/** shape is the squares the picture covers: the frame and every part. */
function shapeOf(s: RectsScene): boolean[][] {
  const cover = coverOf(s);
  return cover.map((row) => row.map((k) => k > 0 || s.frame !== undefined));
}

// --- the folds ---------------------------------------------------------------------------------

/** A layer of the folded sheet: a square of the sheet along the folds' axis, and whether it lies back up. */
export type Layer = { at: number; back: boolean };

/**
 * A stage of the folded sheet: along the axis the folds cross, each place holds a pile of layers,
 * the lowest first; across it, every row of the sheet as it is.
 */
export type Stage = { piles: Layer[][]; line?: number };

export function acrossOf(s: RectsScene): boolean {
  return s.folds![0]!.edge === "left" || s.folds![0]!.edge === "right";
}

/**
 * stagesOf folds the sheet: the first stage is the sheet as it lies, white side up; each fold
 * lifts the squares beyond its line, depth of them from its edge, and lays them over, turned, the
 * last square of the flap on the first square past the line, so that a place past the sheet's old
 * edge begins a new one. Each stage but the last keeps where its next fold's line is.
 */
export function stagesOf(s: RectsScene): Stage[] {
  const [w, h] = sizeOf(s);
  const length = acrossOf(s) ? w : h;
  let piles: Layer[][] = Array.from({ length }, (_, at) => [{ at, back: false }]);
  const out: Stage[] = [];
  for (const f of s.folds!) {
    const end = f.edge === "right" || f.edge === "bottom";
    const size = piles.length;
    const line = end ? size - f.depth : f.depth;
    out.push({ piles, line });
    const stay = end ? piles.slice(0, line) : piles.slice(line);
    const flap = end ? piles.slice(line) : piles.slice(0, line);
    const turned = flap.map((pile) =>
      [...pile].reverse().map((l) => ({ at: l.at, back: !l.back })),
    );
    // The flap lies over the squares next to the line, its far end the farthest from it.
    const next: Layer[][] = [];
    const reach = Math.max(stay.length, flap.length);
    for (let k = 0; k < reach; k++) {
      const under = end ? stay[stay.length - 1 - k] : stay[k];
      const over = end ? turned[k] : turned[flap.length - 1 - k];
      next.push([...(under ?? []), ...(over ?? [])]);
    }
    piles = end ? next.reverse() : next;
  }
  out.push({ piles });
  return out;
}

// --- the labels and what they measure ---------------------------------------------------------

function checkLabel(value: unknown, path: string, problems: Problems): void {
  if (value === "?") return;
  if (typeof value !== "number" || !Number.isInteger(value)) {
    problems.push(`${path}: must be a whole number, or "?" where the question asks`);
    return;
  }
  int(value, path, problems, 1, biggest);
}

/** A label the scene shows, at its path, and what it measures. */
export type Shown = { path: string; label: Label; of: Quantity };

/** perimeterOf is twice the width and the height of a region. */
function perimeterOf(model: Model, r: Region): Form {
  return plus(plus(new Map(), widthOf(r.xs), Frac.of(2)), heightOf(model, r.ys), Frac.of(2));
}

/** outlineOf is the length round the squares a region of gaps covers: the edges with nothing beyond. */
function outlineOf(model: Model, inside: boolean[][]): Form {
  const vars: number[] = [];
  const at = (a: number, b: number) => inside[b]?.[a] === true;
  for (let b = 0; b < model.n; b++)
    for (let a = 0; a < model.m; a++) {
      if (!at(a, b)) continue;
      if (!at(a, b - 1)) vars.push(a);
      if (!at(a, b + 1)) vars.push(a);
      if (!at(a - 1, b)) vars.push(model.m + b);
      if (!at(a + 1, b)) vars.push(model.m + b);
    }
  return formOf(vars);
}

/** gapCover counts the parts over each cell of the gaps, b by a. */
function gapCover(s: RectsScene, c: Cuts): number[][] {
  const out = Array.from({ length: c.ys.length - 1 }, () =>
    Array.from({ length: c.xs.length - 1 }, () => 0),
  );
  for (const p of s.parts ?? []) {
    const r = regionOf(c, p.at);
    for (let b = r.ys[0]; b < r.ys[1]; b++) for (let a = r.xs[0]; a < r.xs[1]; a++) out[b]![a]!++;
  }
  return out;
}

/** cellsWhere is the form of the area of the cells whose count of parts keeps a rule. */
export function cellsWhere(s: RectsScene, model: Model, keep: (count: number) => boolean): Form {
  const c = cutsOf(s);
  const cover = gapCover(s, c);
  const vars: number[] = [];
  cover.forEach((row, b) => {
    row.forEach((k, a) => {
      if (keep(k)) vars.push(a * model.n + b);
    });
  });
  return formOf(vars);
}

/**
 * Rects is a checked scene read for the prover: its model, the labels it shows and what each
 * measures, and the measures of the whole that a question may ask.
 */
export type Rects = {
  model: Model;
  cuts: Cuts;
  shown: Shown[];
  parts: { area: Quantity; perimeter: Quantity; width: Quantity; height: Quantity }[];
  whole: { area: Quantity; perimeter: Quantity; width: Quantity; height: Quantity };
  stages: { perimeter: Quantity; width: Quantity; height: Quantity }[];
  outline?: Quantity;
};

function rangesOf(c: Cuts, s: RectsScene): { xs: Range[]; ys: Range[] } {
  const xs = new Map<string, Range>();
  const ys = new Map<string, Range>();
  const put = (into: Map<string, Range>, r: Range) => into.set(`${r[0]},${r[1]}`, r);
  for (let a = 0; a + 1 < c.xs.length; a++) put(xs, [a, a + 1]);
  for (let b = 0; b + 1 < c.ys.length; b++) put(ys, [b, b + 1]);
  put(xs, [0, c.xs.length - 1]);
  put(ys, [0, c.ys.length - 1]);
  for (const p of s.parts ?? []) {
    const r = regionOf(c, p.at);
    put(xs, r.xs);
    put(ys, r.ys);
  }
  for (const m of s.marks ?? []) {
    if (m.from[1] === m.to[1])
      put(xs, [c.gx.get(Math.min(m.from[0], m.to[0]))!, c.gx.get(Math.max(m.from[0], m.to[0]))!]);
    else
      put(ys, [c.gy.get(Math.min(m.from[1], m.to[1]))!, c.gy.get(Math.max(m.from[1], m.to[1]))!]);
  }
  return { xs: [...xs.values()], ys: [...ys.values()] };
}

function sumOf(values: readonly number[], from: number, to: number): Frac {
  let s = Frac.of(0);
  for (let i = from; i < to; i++) s = s.add(Frac.of(values[i]!));
  return s;
}

/** markRange is the gaps a mark runs along, and whether it runs across. */
function markRange(c: Cuts, m: Mark): { across: boolean; r: Range } {
  const across = m.from[1] === m.to[1];
  const [p, q] = across ? [m.from[0], m.to[0]] : [m.from[1], m.to[1]];
  const g = across ? c.gx : c.gy;
  return { across, r: [g.get(Math.min(p, q))!, g.get(Math.max(p, q))!] };
}

/** rectsOf reads a checked scene for the prover. */
export function rectsOf(s: RectsScene): Rects {
  const c = cutsOf(s);
  const m = c.xs.length - 1;
  const nn = c.ys.length - 1;
  const truth = {
    w: Array.from({ length: m }, (_, a) => sumOf(s.facts.widths, c.xs[a]!, c.xs[a + 1]!)),
    h: Array.from({ length: nn }, (_, b) => sumOf(s.facts.heights, c.ys[b]!, c.ys[b + 1]!)),
  };
  const ranges = rangesOf(c, s);
  const regions: Region[] = ranges.xs.flatMap((xs) => ranges.ys.map((ys) => ({ xs, ys })));
  const model: Model = { m, n: nn, equations: [], regions, truth };
  const all: Region = { xs: [0, m], ys: [0, nn] };
  const shown: Shown[] = [];
  const show = (path: string, label: Label | null | undefined, of: Quantity) => {
    if (label !== undefined && label !== null) shown.push({ path, label, of });
  };
  const parts = (s.parts ?? []).map((p, i) => {
    const r = regionOf(c, p.at);
    const q = {
      area: { area: cellsOf(model, r) },
      perimeter: { length: perimeterOf(model, r) },
      width: { length: widthOf(r.xs) },
      height: { length: heightOf(model, r.ys) },
    };
    show(`parts[${i}].area`, p.area, q.area);
    show(`parts[${i}].perimeter`, p.perimeter, q.perimeter);
    if (p.square)
      model.equations.push({
        form: plus(q.width.length, q.height.length, Frac.of(-1)),
        c: Frac.of(0),
      });
    return q;
  });
  // Squares with as many ticks are equal, where the ticks tell sizes.
  if (sizedTicks(s))
    (s.parts ?? []).forEach((p, i) => {
      const first = s.parts!.findIndex((q) => p.square && tickOf(q) === tickOf(p));
      if (first < 0 || first === i) return;
      const [a, b] = [parts[first]!.width.length, parts[i]!.width.length];
      model.equations.push({ form: plus(a, b, Frac.of(-1)), c: Frac.of(0) });
    });
  // Identical parts: each like the first of its twins, turned as it is drawn.
  const twins = new Map<string, number>();
  (s.parts ?? []).forEach((p, i) => {
    if (p.twin === undefined) return;
    const first = twins.get(p.twin);
    if (first === undefined) {
      twins.set(p.twin, i);
      return;
    }
    const a = s.parts![first]!;
    const turned = a.at[2] !== p.at[2];
    const [w0, h0] = [parts[first]!.width, parts[first]!.height] as { length: Form }[];
    const [w1, h1] = (
      turned ? [parts[i]!.height, parts[i]!.width] : [parts[i]!.width, parts[i]!.height]
    ) as {
      length: Form;
    }[];
    model.equations.push({ form: plus(w0!.length, w1!.length, Frac.of(-1)), c: Frac.of(0) });
    model.equations.push({ form: plus(h0!.length, h1!.length, Frac.of(-1)), c: Frac.of(0) });
  });
  const inside: boolean[][] = gapCover(s, c).map((row) => row.map((k) => k > 0));
  const mode = modeOf(s);
  const figure = mode === "figure" || (mode === "overlap" && !s.frame);
  const whole = {
    area: { area: figure ? cellsWhere(s, model, (k) => k > 0) : cellsOf(model, all) },
    perimeter: { length: figure ? outlineOf(model, inside) : perimeterOf(model, all) },
    width: { length: widthOf(all.xs) },
    height: { length: heightOf(model, all.ys) },
  };
  if (s.whole?.square)
    model.equations.push({
      form: plus(whole.width.length, whole.height.length, Frac.of(-1)),
      c: Frac.of(0),
    });
  show("whole.area", s.whole?.area, whole.area);
  show("whole.perimeter", s.whole?.perimeter, whole.perimeter);
  const keeps: ["covered" | "overlap" | "bare", (k: number) => boolean][] = [
    ["covered", (k) => k > 0],
    ["overlap", (k) => k > 1],
    ["bare", (k) => k === 0],
  ];
  for (const [m, keep] of keeps)
    show(`whole.${m}`, s.whole?.[m], { area: cellsWhere(s, model, keep) });
  for (const [i, mk] of (s.marks ?? []).entries()) {
    const { across, r } = markRange(c, mk);
    show(`marks[${i}].length`, mk.length, { length: across ? widthOf(r) : heightOf(model, r) });
  }
  const stages: Rects["stages"] = [];
  if (mode === "folds") {
    const across = acrossOf(s);
    stagesOf(s).forEach((st, k) => {
      // Every layer of a place is as wide as the others: the place is as wide as its first.
      for (const pile of st.piles)
        for (const l of pile.slice(1)) {
          const a = across ? l.at : m + l.at;
          const b = across ? pile[0]!.at : m + pile[0]!.at;
          model.equations.push({
            form: plus(formOf([a]), formOf([b]), Frac.of(-1)),
            c: Frac.of(0),
          });
        }
      const along = formOf(st.piles.map((pile) => (across ? pile[0]!.at : m + pile[0]!.at)));
      const other = across ? heightOf(model, all.ys) : widthOf(all.xs);
      const width = across ? along : other;
      const height = across ? other : along;
      const q = {
        perimeter: { length: plus(plus(new Map(), width, Frac.of(2)), height, Frac.of(2)) },
        width: { length: width },
        height: { length: height },
      };
      show(`perimeters[${k}]`, s.perimeters?.[k], q.perimeter);
      stages.push(q);
    });
  }
  const out: Rects = { model, cuts: c, shown, parts, whole, stages };
  if (mode === "figure" || mode === "overlap") out.outline = { length: outlineOf(model, inside) };
  return out;
}

/** givenOf is a label as the prover takes it. */
const givenOf = (x: Shown): Given => ({
  path: x.path,
  of: x.of,
  value: Frac.of(x.label as number),
});

/** givensOf are the numbers the picture shows, as the prover takes them. */
export function givensOf(r: Rects): Given[] {
  return r.shown.filter((x) => x.label !== "?").map((x) => givenOf(x));
}

/** asked is the label "?" of a scene, if it shows one. */
export function asked(r: Rects): Shown | undefined {
  return r.shown.find((x) => x.label === "?");
}

/** fixes tells what the labels shown fix a quantity to: undefined when they leave it open. */
export function fixes(r: Rects, q: Quantity): number | undefined {
  const v = determine(r.model, givensOf(r), [q])[0];
  return v === undefined ? undefined : v.toNumber();
}

// --- the check ---------------------------------------------------------------------------------

function checkAt(
  value: unknown,
  path: string,
  problems: Problems,
): [number, number, number, number] | undefined {
  if (!Array.isArray(value) || value.length !== 4) {
    problems.push(
      `${path}: must be [x, y, w, h], squares of the grid from the top left, as [0, 0, 2, 1]`,
    );
    return undefined;
  }
  const before = problems.length;
  int(value[0], `${path}[0]`, problems, 0, mostAcross - 1);
  int(value[1], `${path}[1]`, problems, 0, mostDown - 1);
  int(value[2], `${path}[2]`, problems, 1, mostAcross);
  int(value[3], `${path}[3]`, problems, 1, mostDown);
  if (problems.length > before) return undefined;
  const at = value as [number, number, number, number];
  if (at[0] + at[2] > mostAcross || at[1] + at[3] > mostDown) {
    problems.push(`${path}: reaches past the grid of ${mostAcross} by ${mostDown} squares`);
    return undefined;
  }
  return at;
}

function checkPoint(
  value: unknown,
  path: string,
  size: [number, number],
  problems: Problems,
): boolean {
  if (!Array.isArray(value) || value.length !== 2) {
    problems.push(`${path}: must be a corner of the grid, [x, y], as [0, 2]`);
    return false;
  }
  const before = problems.length;
  int(value[0], `${path}[0]`, problems, 0, size[0]);
  int(value[1], `${path}[1]`, problems, 0, size[1]);
  return problems.length === before;
}

function checkPart(value: unknown, path: string, problems: Problems): RectPart | undefined {
  if (!isObj(value)) {
    problems.push(`${path}: must be a part, as {"at": [0, 0, 2, 1], "area": 12}`);
    return undefined;
  }
  only(
    value,
    ["at", "name", "area", "perimeter", "fill", "square", "ticks", "twin"],
    path,
    problems,
    "a part",
  );
  const at = checkAt(value.at, `${path}.at`, problems);
  if (value.name !== undefined && (typeof value.name !== "string" || !/^[A-Z]$/.test(value.name)))
    problems.push(`${path}.name: must be one capital letter, as "A"`);
  if (value.area !== undefined) checkLabel(value.area, `${path}.area`, problems);
  if (value.perimeter !== undefined) checkLabel(value.perimeter, `${path}.perimeter`, problems);
  if (value.fill !== undefined && !isColor(value.fill))
    problems.push(`${path}.fill: must be a colour`);
  if (value.square !== undefined && value.square !== true)
    problems.push(`${path}.square: must be true, or left out`);
  if (value.ticks !== undefined) {
    int(value.ticks, `${path}.ticks`, problems, 1, mostTicks);
    if (value.square !== true) problems.push(`${path}.ticks: are on the sides of a square part`);
  }
  if (value.twin !== undefined) text(value.twin, `${path}.twin`, problems, 2);
  if (at && value.square === true && at[2] !== at[3])
    problems.push(
      `${path}.square: is drawn ${at[2]} by ${at[3]} squares of the grid; a square is drawn as many across as down`,
    );
  return at ? (value as RectPart) : undefined;
}

/** tickOf is how many ticks stand on each side of a part, none on a part that is no square. */
const tickOf = (p: RectPart): number => (p.square ? (p.ticks ?? 1) : 0);

/** sizedTicks tells whether the ticks of a picture tell its squares of one size from the others. */
const sizedTicks = (s: RectsScene): boolean => (s.parts ?? []).some((p) => p.ticks !== undefined);

/** checkCover holds the parts to their mode: tiling the frame, one figure, or lying on the floor. */
function checkCover(s: RectsScene, mode: Mode, problems: Problems): void {
  const parts = s.parts!;
  const [w, h] = sizeOf(s);
  if (s.frame)
    parts.forEach((p, i) => {
      if (p.at[0] + p.at[2] > w || p.at[1] + p.at[3] > h)
        problems.push(`parts[${i}].at: reaches past the frame of ${w} by ${h} squares`);
    });
  else if (Math.min(...parts.map((p) => p.at[0])) > 0 || Math.min(...parts.map((p) => p.at[1])) > 0)
    problems.push("parts: with no frame, the parts begin at column 0 and at row 0 of the grid");
  if (problems.length > 0) return;
  const cover = coverOf(s);
  if (mode === "overlap") {
    parts.forEach((p, i) => {
      const own = squaresOf(p).some(([x, y]) => cover[y]![x] === 1);
      if (!own) problems.push(`parts[${i}]: lies wholly under other parts; none of it shows alone`);
    });
    if (parts.length === 1 && !cover.some((row) => row.includes(0)))
      problems.push("parts[0].at: covers the whole floor; one part leaves some of the floor bare");
    return;
  }
  const owner = Array.from({ length: h }, () => Array.from({ length: w }, () => -1));
  parts.forEach((p, i) => {
    for (const [x, y] of squaresOf(p)) {
      const before = owner[y]![x]!;
      if (before >= 0) {
        problems.push(
          `parts[${i}].at: overlaps parts[${before}]; give overlap: true for parts that overlap`,
        );
        return;
      }
      owner[y]![x] = i;
    }
  });
  if (problems.length > 0) return;
  if (mode === "split") {
    const bare = cover.flatMap((row, y) => row.flatMap((k, x) => (k === 0 ? [[x, y]] : [])));
    if (bare.length > 0)
      problems.push(
        `parts: leave ${bare.length} ${bare.length === 1 ? "square" : "squares"} of the frame bare, as [${bare[0]![0]}, ${bare[0]![1]}]; the parts tile the frame`,
      );
    return;
  }
  // A figure is one piece: every part reaches every other along sides.
  const seen = new Set([0]);
  const todo = [0];
  while (todo.length > 0) {
    const i = todo.pop()!;
    parts.forEach((q, j) => {
      if (!seen.has(j) && touch(parts[i]!.at, q.at)) {
        seen.add(j);
        todo.push(j);
      }
    });
  }
  if (seen.size < parts.length)
    problems.push(
      "parts: with no frame, the parts make one figure, each touching another along a side",
    );
}

function squaresOf(p: RectPart): [number, number][] {
  const out: [number, number][] = [];
  for (let y = p.at[1]; y < p.at[1] + p.at[3]; y++)
    for (let x = p.at[0]; x < p.at[0] + p.at[2]; x++) out.push([x, y]);
  return out;
}

/** touch tells whether two rectangles share a piece of a side. */
function touch(a: readonly number[], b: readonly number[]): boolean {
  const [ax, ay, aw, ah] = a as [number, number, number, number];
  const [bx, by, bw, bh] = b as [number, number, number, number];
  const overlapX = Math.min(ax + aw, bx + bw) - Math.max(ax, bx);
  const overlapY = Math.min(ay + ah, by + bh) - Math.max(ay, by);
  return (
    ((ax + aw === bx || bx + bw === ax) && overlapY > 0) ||
    ((ay + ah === by || by + bh === ay) && overlapX > 0)
  );
}

function checkTwins(s: RectsScene, problems: Problems): void {
  const parts = s.parts ?? [];
  for (const at of twinGroups(parts)) {
    if (at.length < 2) {
      problems.push(`parts[${at[0]}].twin: no other part is a twin "${parts[at[0]!]!.twin}"`);
      continue;
    }
    if (!twinWords(s, at))
      problems.push(
        `parts[${at[0]}].twin: the words beneath say which parts are identical by their names, or by a fill only they have; name them, or fill them alike`,
      );
    const a = parts[at[0]!]!.at;
    for (const i of at.slice(1)) {
      const b = parts[i]!.at;
      const same = (a[2] === b[2] && a[3] === b[3]) || (a[2] === b[3] && a[3] === b[2]);
      if (!same)
        problems.push(
          `parts[${i}].twin: is drawn ${b[2]} by ${b[3]} and parts[${at[0]}] ${a[2]} by ${a[3]}; twins are drawn alike`,
        );
    }
  }
}

/** The side a piece of outline faces: where the picture is not. */
type Facing = "up" | "down" | "left" | "right";

/** facingOf tells which way a mark faces off the outline, or why it is not on the outline. */
function facingOf(m: Mark, shape: boolean[][]): { facing: Facing } | { why: string } {
  const across = m.from[1] === m.to[1];
  const at = (x: number, y: number) => shape[y]?.[x] === true;
  const [lo, hi] = across
    ? [Math.min(m.from[0], m.to[0]), Math.max(m.from[0], m.to[0])]
    : [Math.min(m.from[1], m.to[1]), Math.max(m.from[1], m.to[1])];
  let facing: Facing | undefined;
  for (let k = lo; k < hi; k++) {
    const [one, other] = across
      ? [at(k, m.from[1] - 1), at(k, m.from[1])]
      : [at(m.from[0] - 1, k), at(m.from[0], k)];
    if (one === other)
      return { why: "runs where the picture has no edge; a mark runs along the outline" };
    const f: Facing = across ? (one ? "down" : "up") : one ? "right" : "left";
    if (facing !== undefined && facing !== f)
      return { why: "turns from one side of the outline to the other; mark each side apart" };
    facing = f;
  }
  return { facing: facing! };
}

function checkMarks(
  s: RectsScene,
  size: [number, number],
  shape: boolean[][],
  problems: Problems,
): void {
  if (s.marks === undefined) return;
  const used = new Map<string, number>();
  list(s.marks, "marks", problems, 1, mostMarks).forEach((m, i) => {
    const path = `marks[${i}]`;
    if (!isObj(m)) {
      problems.push(`${path}: must be a mark, as {"from": [0, 0], "to": [3, 0], "length": 6}`);
      return;
    }
    only(m, ["from", "to", "length"], path, problems, "a mark");
    checkLabel(m.length, `${path}.length`, problems);
    const ok =
      checkPoint(m.from, `${path}.from`, size, problems) &&
      checkPoint(m.to, `${path}.to`, size, problems);
    if (!ok) return;
    const mk = m as Mark;
    if ((mk.from[0] === mk.to[0]) === (mk.from[1] === mk.to[1])) {
      problems.push(
        `${path}: runs straight across or straight down, between two different corners`,
      );
      return;
    }
    const facing = facingOf(mk, shape);
    if ("why" in facing) {
      problems.push(`${path}: ${facing.why}`);
      return;
    }
    const across = mk.from[1] === mk.to[1];
    const [lo, hi] = across
      ? [Math.min(mk.from[0], mk.to[0]), Math.max(mk.from[0], mk.to[0])]
      : [Math.min(mk.from[1], mk.to[1]), Math.max(mk.from[1], mk.to[1])];
    for (let k = lo; k < hi; k++) {
      const key = across ? `-${k},${mk.from[1]}` : `|${mk.from[0]},${k}`;
      const before = used.get(key);
      if (before !== undefined) {
        problems.push(`${path}: runs along a piece of outline that marks[${before}] marks too`);
        return;
      }
      used.set(key, i);
    }
  });
}

function checkFacts(s: Obj, size: [number, number], problems: Problems): boolean {
  if (!isObj(s.facts)) {
    problems.push(
      'facts: must give the true sizes of the grid, as {"widths": [3, 5], "heights": [2]}: a width for each column, a height for each row',
    );
    return false;
  }
  only(s.facts, ["widths", "heights"], "facts", problems, "the facts of rectangles");
  const before = problems.length;
  for (const [member, count, word] of [
    ["widths", size[0], "column"],
    ["heights", size[1], "row"],
  ] as const) {
    const was = problems.length;
    const values = list(s.facts[member], `facts.${member}`, problems, count, count);
    if (problems.length > was) {
      problems.push(`facts.${member}: one for each ${word} of the grid, ${count} of them`);
      continue;
    }
    values.forEach((v, i) => {
      int(v, `facts.${member}[${i}]`, problems, 1, largestFact);
    });
  }
  return problems.length === before;
}

function checkFolds(s: RectsScene, size: [number, number], problems: Problems): void {
  const folds = list(s.folds, "folds", problems, 1, mostFolds);
  let length: number | undefined;
  let axis: boolean | undefined;
  folds.forEach((f, i) => {
    const path = `folds[${i}]`;
    if (!isObj(f)) {
      problems.push(`${path}: must be a fold, as {"edge": "right", "depth": 2}`);
      return;
    }
    only(f, ["edge", "depth"], path, problems, "a fold");
    const before = problems.length;
    const edge = oneOf(f.edge, edges, `${path}.edge`, problems);
    if (problems.length > before) return;
    const across = edge === "left" || edge === "right";
    if (axis === undefined) {
      axis = across;
      length = across ? size[0] : size[1];
    } else if (axis !== across) {
      problems.push(
        `${path}.edge: every fold is ${axis ? "left or right" : "top or bottom"}, along one way`,
      );
      return;
    }
    if (length! < 2) {
      problems.push(
        `${path}: the sheet is one square ${across ? "across" : "down"} by now, and folds no more`,
      );
      return;
    }
    const depth = int(f.depth, `${path}.depth`, problems, 1, length! - 1);
    if (problems.length > before) return;
    length = Math.max(length! - depth, depth);
  });
  if (s.back !== undefined && (!isColor(s.back) || s.back === "white"))
    problems.push("back: must be a colour other than white, the colour of the back of the sheet");
  if (s.perimeters !== undefined && folds.length > 0) {
    const want = folds.length + 1;
    if (!Array.isArray(s.perimeters) || s.perimeters.length !== want)
      problems.push(
        `perimeters: one for each of the ${want} stages, null for a stage that shows none`,
      );
    else
      s.perimeters.forEach((p, i) => {
        if (p !== null) checkLabel(p, `perimeters[${i}]`, problems);
      });
  }
}

/** sizeWords says how large a part is by the facts: its width by its height. */
function sizeWords(r: Rects, i: number): string {
  const p = r.parts[i]!;
  const w = truthOf(r.model, p.width).toString();
  const h = truthOf(r.model, p.height).toString();
  return `${w} by ${h}`;
}

/** checkTicks holds ticks that tell sizes to the facts: as many on equal squares alone. */
function checkTicks(s: RectsScene, r: Rects, problems: Problems): void {
  if (!sizedTicks(s)) return;
  const squares = s.parts!.flatMap((p, i) =>
    p.square ? [{ i, ticks: tickOf(p), side: truthOf(r.model, r.parts[i]!.width) }] : [],
  );
  squares.forEach((b, k) => {
    const a = squares.slice(0, k).find((q) => (q.ticks === b.ticks) !== q.side.eq(b.side));
    if (!a) return;
    const many = a.ticks === b.ticks;
    problems.push(
      `parts[${b.i}].ticks: ${many ? "as many as" : "not as many as"} on parts[${a.i}], and the facts make the two squares ${many ? "different" : "equal"}`,
    );
  });
}

/**
 * checkTruth holds the picture to the facts — each label, each square, the whole too, each twin
 * like the first of its twins, turned as drawn — and the "?" to what the other labels fix.
 */
function checkTruth(s: RectsScene, problems: Problems): void {
  const r = rectsOf(s);
  if (s.whole?.square) {
    const [w, h] = [r.whole.width, r.whole.height].map((q) => truthOf(r.model, q));
    if (!w!.eq(h!)) problems.push(`whole.square: the facts make it ${w} by ${h}, no square`);
  }
  (s.parts ?? []).forEach((p, i) => {
    const size = () => sizeWords(r, i);
    if (p.square && !truthOf(r.model, r.parts[i]!.width).eq(truthOf(r.model, r.parts[i]!.height)))
      problems.push(`parts[${i}].square: the facts make it ${size()}, no square`);
    const first = (s.parts ?? []).findIndex((q) => q.twin !== undefined && q.twin === p.twin);
    if (p.twin === undefined || first === i) return;
    const a = r.parts[first]!;
    const b = r.parts[i]!;
    const turned = s.parts![first]!.at[2] !== p.at[2];
    const [bw, bh] = turned ? [b.height, b.width] : [b.width, b.height];
    if (
      !truthOf(r.model, a.width).eq(truthOf(r.model, bw)) ||
      !truthOf(r.model, a.height).eq(truthOf(r.model, bh))
    )
      problems.push(
        `parts[${i}].twin: the facts make it ${size()} and parts[${first}] ${sizeWords(r, first)}; twins are alike, turned as drawn`,
      );
  });
  checkTicks(s, r, problems);
  for (const x of r.shown) {
    if (x.label === "?") continue;
    const truth = truthOf(r.model, x.of);
    if (!truth.eq(Frac.of(x.label)))
      problems.push(`${x.path}: shows ${x.label}, and the facts make it ${truth.toString()}`);
  }
  const asks = r.shown.filter((x) => x.label === "?");
  if (asks.length > 1)
    problems.push(`${asks[1]!.path}: a picture asks one "?"; ${asks[0]!.path} asks one too`);
  if (problems.length > 0 || asks.length !== 1) return;
  const ask = asks[0]!;
  const value = determine(r.model, givensOf(r), [ask.of])[0];
  if (value === undefined)
    problems.push(`${ask.path}: the labels shown do not fix the "?"; show one more length or area`);
}

/** checkWhole reads the labels of the whole, and whether it is a square, for parts of a mode. */
function checkWhole(s: Obj, mode: Mode, problems: Problems): void {
  if (!isObj(s.whole)) {
    problems.push('whole: must be the labels of the whole, as {"perimeter": 40}');
    return;
  }
  const labels = ["area", "perimeter", "covered", "overlap", "bare"];
  only(s.whole, [...labels, "square"], "whole", problems, "the labels of the whole");
  for (const m of labels)
    if (s.whole[m] !== undefined) checkLabel(s.whole[m], `whole.${m}`, problems);
  for (const m of ["covered", "overlap", "bare"])
    if (s.whole[m] !== undefined && mode !== "overlap")
      problems.push(`whole.${m}: belongs to parts that overlap; give overlap: true`);
  if (s.whole.bare !== undefined && !s.frame)
    problems.push("whole.bare: is the floor no part covers, and there is no floor; give a frame");
  if (mode === "overlap" && s.whole.overlap !== undefined && (s.parts as unknown[]).length === 1)
    problems.push("whole.overlap: is where parts lie over one another, and there is one part");
  if (s.whole.square === undefined) return;
  if (s.whole.square !== true) problems.push("whole.square: must be true, or left out");
  else if (!s.frame)
    problems.push("whole.square: is said of the frame, a rectangle or a floor; give a frame");
  else {
    const [w, h] = s.frame as [number, number];
    if (w !== h)
      problems.push(
        `whole.square: is drawn ${w} by ${h} squares of the grid; a square is drawn as many across as down`,
      );
  }
}

function checkParts(s: Obj, problems: Problems): void {
  const before = problems.length;
  if (s.frame !== undefined) {
    if (!Array.isArray(s.frame) || s.frame.length !== 2)
      problems.push("frame: must be [w, h], its squares across and down, as [6, 4]");
    else {
      int(s.frame[0], "frame[0]", problems, 1, mostAcross);
      int(s.frame[1], "frame[1]", problems, 1, mostDown);
    }
  }
  for (const m of ["back", "perimeters"])
    if (s[m] !== undefined) problems.push(`${m}: belongs to folds; parts are not folded`);
  if (s.overlap !== undefined && s.overlap !== true)
    problems.push("overlap: must be true, or left out");
  if (s.base !== undefined) {
    oneOf(s.base, bases, "base", problems);
    if (s.overlap !== true || s.frame === undefined)
      problems.push("base: names what parts lie on; give overlap: true and a frame");
  }
  // A frame is cut into two parts at least, and with no floor two lie over each other; one part
  // makes a figure, or lies on a floor.
  const least = (s.overlap === true) === (s.frame !== undefined) ? 1 : 2;
  const parts = list(s.parts, "parts", problems, least, mostParts).map((p, i) =>
    checkPart(p, `parts[${i}]`, problems),
  );
  if (problems.length > before || parts.some((p) => p === undefined)) return;
  const scene = s as unknown as RectsScene;
  const mode = modeOf(scene);
  const names = new Map<string, number>();
  scene.parts!.forEach((p, i) => {
    if (p.name === undefined) return;
    const was = names.get(p.name);
    if (was !== undefined) problems.push(`parts[${i}].name: "${p.name}" names parts[${was}] too`);
    names.set(p.name, i);
  });
  checkTwins(scene, problems);
  checkCover(scene, mode, problems);
  if (problems.length > before) return;
  if (s.whole !== undefined) checkWhole(s, mode, problems);
  const size = sizeOf(scene);
  checkMarks(scene, size, shapeOf(scene), problems);
  if (problems.length > before) return;
  if (!checkFacts(s, size, problems)) return;
  checkTruth(scene, problems);
  if (problems.length > before) return;
  checkRoom(scene, problems);
}

function checkSheet(s: Obj, problems: Problems): void {
  const before = problems.length;
  for (const m of ["parts", "overlap", "whole"])
    if (s[m] !== undefined)
      problems.push(`${m}: a folded sheet has no ${m}; give folds or parts, not both`);
  if (!Array.isArray(s.frame) || s.frame.length !== 2) {
    problems.push("frame: the sheet, [w, h], its squares across and down, as [8, 3]");
    return;
  }
  int(s.frame[0], "frame[0]", problems, 2, mostAcross);
  int(s.frame[1], "frame[1]", problems, 1, mostDown);
  if (problems.length > before) return;
  const size = s.frame as [number, number];
  checkFolds(s as unknown as RectsScene, size, problems);
  if (problems.length > before) return;
  const scene = s as unknown as RectsScene;
  checkMarks(scene, size, shapeOf(scene), problems);
  if (problems.length > before) return;
  if (!checkFacts(s, size, problems)) return;
  // A fold lays each square of the flap on one of the sheet: their sizes along the fold agree.
  const across = acrossOf(scene);
  const sizes = across ? scene.facts.widths : scene.facts.heights;
  stagesOf(scene).forEach((st, k) => {
    for (const pile of st.piles)
      for (const l of pile.slice(1))
        if (sizes[l.at] !== sizes[pile[0]!.at])
          problems.push(
            `folds[${k - 1}]: lays ${across ? "column" : "row"} ${l.at + 1} of the sheet on ${across ? "column" : "row"} ${pile[0]!.at + 1}, and facts.${across ? "widths" : "heights"} make them ${sizes[l.at]} and ${sizes[pile[0]!.at]}; a fold lays a square on one as ${across ? "wide" : "high"}`,
          );
  });
  if (problems.length > before) return;
  checkTruth(scene, problems);
  if (problems.length > before) return;
  checkRoom(scene, problems);
}

// --- the layout --------------------------------------------------------------------------------

type Box = { x: number; y: number; w: number; h: number };
type Text = {
  x: number;
  y: number;
  words: string;
  size: number;
  anchor?: "start" | "middle";
  fill?: string;
};
type Bracket = { line: [number, number, number, number]; legs: [number, number, number, number][] };
/** Ink is what a layout writes and draws beside the shapes, each label's box with its path. */
type Ink = { texts: Text[]; brackets: Bracket[]; boxes: { box: Box; path: string }[] };
type Layout = Ink & { unit: number; problems: string[]; bounds: Box };

// A picture in Russian keeps the layout of the English one: its units are as short, so the labels
// and the marks are laid out by their English words and written in Russian where they stand. The
// lines beneath differ in length, and each is measured in the language it is written in.

const unitWord = (s: RectsScene) => (s.unit ? ` ${s.unit}` : "");

function areaText(s: RectsScene, v: Label): string {
  return `${v}${s.unit ? ` ${s.unit}²` : ""}`;
}

function perimeterText(s: RectsScene, v: Label): string {
  return `P = ${v === "?" ? "?" : `${v}${unitWord(s)}`}`;
}

function lengthText(s: RectsScene, v: Label): string {
  return v === "?" ? "?" : `${v}${unitWord(s)}`;
}

/** labelIn writes a label in the language: its unit, after a number or after "?". */
const labelIn = (words: string, lang: Lang) =>
  lang === "ru"
    ? words.replace(/(?<=[\d?] )(?:mm|cm|dm|m)(?=²|$)/, (u) => unitsRu[u as Unit])
    : words;
const unitsRu: Record<Unit, string> = { mm: "мм", cm: "см", dm: "дм", m: "м" };

const meets = (a: Box, b: Box) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

function boxOf(t: Text): Box {
  const w = textWidth(t.words, t.size) + 6;
  const h = t.size + 4;
  return t.anchor === "start"
    ? { x: t.x - 3, y: t.y - h / 2, w, h }
    : { x: t.x - w / 2, y: t.y - h / 2, w, h };
}

function boundsOf(boxes: readonly Box[]): Box {
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  return {
    x,
    y,
    w: Math.max(...boxes.map((b) => b.x + b.w)) - x,
    h: Math.max(...boxes.map((b) => b.y + b.h)) - y,
  };
}

/** ownRect is the largest rectangle of squares of a part that no other part covers. */
function ownRect(p: RectPart, cover: number[][]): [number, number, number, number] {
  const [x0, y0, w, h] = p.at;
  let best: [number, number, number, number] = [x0, y0, 1, 1];
  let bestArea = 0;
  for (let x = x0; x < x0 + w; x++)
    for (let y = y0; y < y0 + h; y++)
      for (let x2 = x + 1; x2 <= x0 + w; x2++)
        for (let y2 = y + 1; y2 <= y0 + h; y2++) {
          let clear = true;
          for (let yy = y; yy < y2 && clear; yy++)
            for (let xx = x; xx < x2 && clear; xx++) clear = cover[yy]![xx] === 1;
          const area = (x2 - x) * (y2 - y);
          if (clear && area > bestArea) {
            best = [x, y, x2 - x, y2 - y];
            bestArea = area;
          }
        }
  return best;
}

/**
 * labelsIn lays out what a part shows in a box: its name in the top-left corner, and its area and
 * perimeter, one under the other, in the middle, moved down clear of the name if need be.
 */
function labelsIn(s: RectsScene, p: RectPart, box: Box, path: string, out: Layout): void {
  const lines: string[] = [];
  if (p.area !== undefined) lines.push(areaText(s, p.area));
  if (p.perimeter !== undefined) lines.push(perimeterText(s, p.perimeter));
  const color = s.overlap ? ink : textOn(p.fill ?? "white");
  let nameBox: Box | undefined;
  if (p.name) {
    const t: Text = {
      x: box.x + 9,
      y: box.y + 15,
      words: p.name,
      size: nameSize,
      anchor: "start",
      fill: color,
    };
    out.texts.push(t);
    nameBox = boxOf(t);
    out.boxes.push({ box: nameBox, path });
  }
  const small = `${path}: is drawn too small for its labels; give it more squares of the grid`;
  if (lines.length === 0) {
    if (nameBox && (nameBox.w + 10 > box.w || nameBox.h + 8 > box.h)) out.problems.push(small);
    return;
  }
  const blockW = Math.max(...lines.map((l) => textWidth(l, labelSize))) + 10;
  const blockH = lines.length * lineGap;
  let cy = box.y + box.h / 2;
  const block = () => ({
    x: box.x + box.w / 2 - blockW / 2,
    y: cy - blockH / 2,
    w: blockW,
    h: blockH,
  });
  if (nameBox && meets(block(), nameBox)) cy = (nameBox.y + nameBox.h + box.y + box.h) / 2;
  const b = block();
  if (
    b.w > box.w - 4 ||
    b.y < box.y + 2 ||
    b.y + b.h > box.y + box.h - 2 ||
    (nameBox && meets(b, nameBox))
  )
    out.problems.push(small);
  lines.forEach((words, k) => {
    const t: Text = {
      x: box.x + box.w / 2,
      y: cy - blockH / 2 + lineGap / 2 + k * lineGap,
      words,
      size: labelSize,
      fill: color,
    };
    out.texts.push(t);
    out.boxes.push({ box: boxOf(t), path });
  });
}

/** bracketOf lays out a mark: a bracket off the outline, its legs back to it, its length beyond. */
function bracketOf(
  s: RectsScene,
  m: Mark,
  facing: Facing,
  u: number,
  ox: number,
  oy: number,
): { b: Bracket; t: Text } {
  const x1 = ox + Math.min(m.from[0], m.to[0]) * u;
  const x2 = ox + Math.max(m.from[0], m.to[0]) * u;
  const y1 = oy + Math.min(m.from[1], m.to[1]) * u;
  const y2 = oy + Math.max(m.from[1], m.to[1]) * u;
  const words = lengthText(s, m.length);
  const off = bracketOff + bracketLeg;
  if (facing === "up" || facing === "down") {
    const sign = facing === "up" ? -1 : 1;
    const y = y1 + sign * off;
    const leg = y - sign * bracketLeg;
    return {
      b: {
        line: [x1, y, x2, y],
        legs: [
          [x1, y, x1, leg],
          [x2, y, x2, leg],
        ],
      },
      t: { x: (x1 + x2) / 2, y: y + sign * 14, words, size: labelSize },
    };
  }
  const sign = facing === "left" ? -1 : 1;
  const x = x1 + sign * off;
  const leg = x - sign * bracketLeg;
  return {
    b: {
      line: [x, y1, x, y2],
      legs: [
        [x, y1, leg, y1],
        [x, y2, leg, y2],
      ],
    },
    t: {
      x: x + sign * (textWidth(words, labelSize) / 2 + 9),
      y: (y1 + y2) / 2,
      words,
      size: labelSize,
    },
  };
}

/** markInk lays out the marks round a grid whose corner is at ox, oy, a square u pixels. */
function markInk(s: RectsScene, u: number, ox: number, oy: number): Ink {
  const out: Ink = { texts: [], brackets: [], boxes: [] };
  const shape = shapeOf(s);
  (s.marks ?? []).forEach((m, i) => {
    const f = facingOf(m, shape);
    if ("why" in f) return;
    const { b, t } = bracketOf(s, m, f.facing, u, ox, oy);
    out.brackets.push(b);
    out.texts.push(t);
    out.boxes.push({ box: boxOf(t), path: `marks[${i}]` });
  });
  return out;
}

/** clashes lists the labels of marks that would lie over the picture or over another label. */
function clashes(
  ink_: Ink,
  shape: boolean[][],
  u: number,
  ox: number,
  oy: number,
  others: readonly { box: Box; path: string }[],
): string[] {
  const out: string[] = [];
  ink_.boxes.forEach((a, i) => {
    const near = [...others, ...ink_.boxes.slice(0, i)].find((b) => meets(a.box, b.box));
    if (near) {
      out.push(`${a.path}: its length would overlap the labels of ${near.path}`);
      return;
    }
    const over = shape.some((row, y) =>
      row.some(
        (inside, x) =>
          inside && meets(a.box, { x: ox + x * u + 2, y: oy + y * u + 2, w: u - 4, h: u - 4 }),
      ),
    );
    if (over)
      out.push(`${a.path}: its length would lie over the picture; mark a side with room beyond it`);
  });
  return out;
}

/** baseOf names what the parts of overlap lie on: a floor, unless the scene says otherwise. */
const baseOf = (s: RectsScene): Base => s.base ?? "floor";

/** wholeOf names the whole: the frame, the floor, or the figure the parts make together. */
function wholeOf(s: RectsScene): string {
  if (!s.frame) return "the figure";
  return s.overlap ? `the ${baseOf(s)}` : "the whole";
}

/** overlapsOf names the area parts cover twice or more: one overlap of two parts, or overlaps. */
function overlapsOf(s: RectsScene): string {
  return (s.parts ?? []).length === 2 ? "the overlap" : "the overlaps";
}

/** twinGroups is each set of identical parts, by the index of each, in the order of the parts. */
function twinGroups(parts: readonly RectPart[]): number[][] {
  const groups = new Map<string, number[]>();
  parts.forEach((p, i) => {
    if (p.twin !== undefined) groups.set(p.twin, [...(groups.get(p.twin) ?? []), i]);
  });
  return [...groups.values()];
}

/**
 * twinWords names a set of identical parts as the words beneath the picture do: by their names,
 * as all the parts, or by the fill only they have; undefined when none of these tells them apart.
 */
function twinWords(s: RectsScene, at: readonly number[]): string | undefined {
  const parts = s.parts ?? [];
  const group = at.map((i) => parts[i]!);
  const shape = group.every((p) => p.square) ? "squares" : "rectangles";
  if (group.every((p) => p.name !== undefined))
    return `${listOf(group.map((p) => p.name!))} are identical`;
  if (at.length === parts.length) return `all ${at.length} ${shape} are identical`;
  const fill = fillOf(s, group[0]!, at[0]!);
  const own = parts.every((p, i) => (fillOf(s, p, i) === fill) === at.includes(i));
  return own ? `the ${at.length} ${colors[fill].word} ${shape} are identical` : undefined;
}

/** wholeRu names the whole in Russian, in the genitive. */
function wholeRu(s: RectsScene): string {
  if (!s.frame) return "фигуры";
  if (s.overlap) return baseWords[baseOf(s)].of;
  return s.whole?.square ? "всей фигуры" : "всего прямоугольника";
}

/** squareRuOf says in Russian that the whole is a square. */
const squareRuOf = (s: RectsScene): string =>
  `${s.overlap ? baseWords[baseOf(s)].ru : "вся фигура"} — квадрат`;

/** squareLine writes that the whole is a square, as it stands beneath the picture. */
function squareLine(s: RectsScene, lang: Lang): string {
  if (lang === "ru") return `${capital(squareRuOf(s))}.`;
  return `${capital(wholeOf(s))} is a square.`;
}

/** overlapsRu names what the parts cover twice or more in Russian, in the genitive. */
const overlapsRu = (s: RectsScene) =>
  (s.parts ?? []).length === 2 ? "общей части" : "общих частей";

const rectangleRu = noun(
  "m",
  "прямоугольник",
  "прямоугольника",
  "прямоугольников",
  "прямоугольники",
);
const squareRu = noun("m", "квадрат", "квадрата", "квадратов", "квадраты");

/** twinWordsRu names a set of identical parts in Russian, as twinWords does in English. */
function twinWordsRu(s: RectsScene, at: readonly number[]): string {
  const parts = s.parts ?? [];
  const group = at.map((i) => parts[i]!);
  if (group.every((p) => p.name !== undefined))
    return `${listRu(group.map((p) => p.name!))} одинаковы`;
  const shape = group.every((p) => p.square) ? squareRu : rectangleRu;
  const all = at.length === parts.length;
  const what = all ? shape : coloured(fillOf(s, group[0]!, at[0]!), shape);
  const count = at.length === 2 ? "оба" : `${all ? "все " : ""}${at.length}`;
  return `${count} ${formRu(what, at.length)} одинаковы`;
}

function wholeLinesRu(s: RectsScene): string[] {
  const w = s.whole ?? {};
  const out = twinGroups(s.parts ?? []).map((at) => `${capital(twinWordsRu(s, at))}.`);
  if (w.square) out.push(squareLine(s, "ru"));
  const area = (v: Label) => labelIn(areaText(s, v), "ru");
  if (w.area !== undefined) out.push(`Площадь ${wholeRu(s)}: ${area(w.area)}`);
  if (w.perimeter !== undefined)
    out.push(`Периметр ${wholeRu(s)}: ${labelIn(lengthText(s, w.perimeter), "ru")}`);
  if (w.covered !== undefined) out.push(`Покрытая площадь: ${area(w.covered)}`);
  if (w.overlap !== undefined) out.push(`Площадь ${overlapsRu(s)}: ${area(w.overlap)}`);
  if (w.bare !== undefined) out.push(`Непокрытая площадь ${wholeRu(s)}: ${area(w.bare)}`);
  return out;
}

function wholeLines(s: RectsScene, lang: Lang): string[] {
  if (lang === "ru") return wholeLinesRu(s);
  const w = s.whole ?? {};
  const out: string[] = [];
  for (const at of twinGroups(s.parts ?? [])) {
    const words = twinWords(s, at);
    if (words) out.push(`${capital(words)}.`);
  }
  if (w.square) out.push(squareLine(s, "en"));
  if (w.area !== undefined) out.push(`Area of ${wholeOf(s)}: ${areaText(s, w.area)}`);
  if (w.perimeter !== undefined)
    out.push(`Perimeter of ${wholeOf(s)}: ${lengthText(s, w.perimeter)}`);
  if (w.covered !== undefined) out.push(`Area covered: ${areaText(s, w.covered)}`);
  if (w.overlap !== undefined) out.push(`Area of ${overlapsOf(s)}: ${areaText(s, w.overlap)}`);
  if (w.bare !== undefined) out.push(`Bare area of ${wholeOf(s)}: ${areaText(s, w.bare)}`);
  return out;
}

/** layoutAt places every part's labels, the marks and the whole's lines, a square u pixels. */
function layoutAt(s: RectsScene, u: number, lang: Lang): Layout {
  const out: Layout = {
    unit: u,
    texts: [],
    brackets: [],
    boxes: [],
    problems: [],
    bounds: { x: 0, y: 0, w: 0, h: 0 },
  };
  const cover = coverOf(s);
  (s.parts ?? []).forEach((p, i) => {
    const [x, y, w, h] = s.overlap ? ownRect(p, cover) : p.at;
    labelsIn(s, p, { x: x * u, y: y * u, w: w * u, h: h * u }, `parts[${i}]`, out);
  });
  const marks = markInk(s, u, 0, 0);
  out.problems.push(...clashes(marks, shapeOf(s), u, 0, 0, out.boxes));
  out.texts.push(...marks.texts);
  out.brackets.push(...marks.brackets);
  out.boxes.push(...marks.boxes);
  const [w, h] = sizeOf(s);
  const grid: Box = { x: 0, y: 0, w: w * u, h: h * u };
  const bottom = Math.max(grid.h, ...out.boxes.map((b) => b.box.y + b.box.h));
  wholeLines(s, lang).forEach((words, k) => {
    const t: Text = { x: grid.w / 2, y: bottom + 20 + k * lineGap, words, size: labelSize - 1 };
    out.texts.push(t);
    out.boxes.push({ box: boxOf(t), path: "whole" });
  });
  out.bounds = boundsOf([grid, ...out.boxes.map((b) => b.box)]);
  return out;
}

/** The widest a picture draws, its margins left out. */
const widest = 640 - 2 * margin;

/**
 * layoutOf lays out a scene of parts: a square of the grid as large as the frame and the parts
 * allow, up to 84 pixels, and smaller when the marks beside it would make the picture too wide.
 * The lengths written beside the grid keep their size as it shrinks, so the grid takes what room
 * they leave; the labels inside the parts then tell whether it is still large enough.
 */
function layoutOf(s: RectsScene, lang: Lang = "en"): Layout {
  return layoutIn(s, lang, { across: 540, down: 360, widest })!;
}

/**
 * phoneLayoutOf lays out a scene of parts for a phone's sheet: in the first of its widths in which
 * every label has its room, or as for a wide one when there is none.
 */
function phoneLayoutOf(s: RectsScene, lang: Lang): Layout {
  for (const wide of new Set(phoneLooks.map((look) => look.wide))) {
    const room = wide - 2 * margin;
    const out = layoutIn(s, lang, { across: room, down: 320, widest: room });
    if (out && out.problems.length === 0 && out.bounds.w <= room) return out;
  }
  return layoutOf(s, lang);
}

/** Room is the most the grid takes across and down, and the widest a picture draws in it. */
type Room = { across: number; down: number; widest: number };

/** layoutIn lays the parts out in a room, or gives none when the lengths beside the grid leave it none. */
function layoutIn(s: RectsScene, lang: Lang, room: Room): Layout | undefined {
  const [w, h] = sizeOf(s);
  let u = Math.min(84, room.across / w, room.down / h);
  let out = layoutAt(s, u, lang);
  for (let k = 0; k < 3 && out.bounds.w > room.widest; k++) {
    const beside = out.bounds.w - w * u;
    u = (room.widest - 2 - beside) / w;
    if (u <= 0) return undefined;
    out = layoutAt(s, u, lang);
  }
  return out;
}

// The folds' layout: each stage in a slot of its own, left to right, an arrow between.
const arrowGap = 40;

type StageBox = Box & { slot: number; label?: string; labelBox?: Box };
type FoldLayout = { u: number; stages: StageBox[]; marks: Ink; problems: string[]; bounds: Box };

/**
 * foldLayout lays out a folded sheet: a square of the grid as large as the stages allow, up to 44
 * pixels, and smaller when the labels and marks beside them would make the picture too wide.
 */
function foldLayout(s: RectsScene): FoldLayout {
  const stages = stagesOf(s);
  const across = acrossOf(s);
  const [w, h] = s.frame!;
  const along = stages.reduce((sum, st) => sum + st.piles.length, 0);
  const tallest = across ? h : Math.max(...stages.map((st) => st.piles.length));
  let u = Math.min(
    44,
    300 / tallest,
    (560 - arrowGap * (stages.length - 1)) / (across ? along : stages.length * w),
  );
  let out = foldLayoutAt(s, u);
  for (let k = 0; k < 4 && out.bounds.w > widest; k++) {
    u = (u * (widest - 2)) / out.bounds.w;
    out = foldLayoutAt(s, u);
  }
  if (u < 14 || out.bounds.w > widest)
    out.problems.push(
      "folds: the stages are too many squares across to draw; use fewer squares or folds",
    );
  return out;
}

function foldLayoutAt(s: RectsScene, u: number): FoldLayout {
  const stages = stagesOf(s);
  const across = acrossOf(s);
  const [w, h] = s.frame!;
  const tallest = across ? h : Math.max(...stages.map((st) => st.piles.length));
  let x = 0;
  const boxes: StageBox[] = stages.map((st, k) => {
    const bw = (across ? st.piles.length : w) * u;
    const bh = (across ? h : st.piles.length) * u;
    const p = s.perimeters?.[k];
    const label = p === undefined || p === null ? undefined : perimeterText(s, p);
    const slot = Math.max(bw, label ? textWidth(label, labelSize) + 10 : 0);
    const box: StageBox = { x: x + (slot - bw) / 2, y: (tallest * u - bh) / 2, w: bw, h: bh, slot };
    if (label) {
      box.label = label;
      box.labelBox = boxOf({
        x: box.x + bw / 2,
        y: tallest * u + 22,
        words: label,
        size: labelSize,
      });
    }
    x += slot + arrowGap;
    return box;
  });
  const first = boxes[0]!;
  const marks = markInk(s, u, first.x, first.y);
  const labels = boxes.flatMap((b, k) =>
    b.labelBox ? [{ box: b.labelBox, path: `perimeters[${k}]` }] : [],
  );
  const problems = clashes(marks, shapeOf(s), u, first.x, first.y, labels);
  const bounds = boundsOf([
    ...boxes,
    ...labels.map((l) => l.box),
    ...marks.boxes.map((b) => b.box),
  ]);
  return { u, stages: boxes, marks, problems, bounds };
}

function checkRoom(s: RectsScene, problems: Problems): void {
  if (modeOf(s) === "folds") {
    problems.push(...foldLayout(s).problems);
    return;
  }
  problems.push(...layoutOf(s).problems);
}

// --- the drawing -------------------------------------------------------------------------------

function drawText(pen: Pen, t: Text, dx: number, dy: number): void {
  pen.text(t.x + dx, t.y + dy, labelIn(t.words, pen.tongue.lang), {
    size: t.size,
    weight: t.size === nameSize ? 700 : 600,
    ...(t.anchor ? { anchor: t.anchor } : {}),
    ...(t.fill ? { fill: t.fill } : {}),
  });
}

function drawInk(pen: Pen, i: Ink, dx: number, dy: number): void {
  const seg = ([x1, y1, x2, y2]: readonly number[]) =>
    `M${n(x1! + dx)} ${n(y1! + dy)}L${n(x2! + dx)} ${n(y2! + dy)}`;
  for (const b of i.brackets)
    pen.el("path", {
      d: [seg(b.line), ...b.legs.map((l) => seg(l))].join(""),
      fill: "none",
      stroke: ink,
      "stroke-width": 1.8,
      "stroke-linecap": "round",
      class: "mark",
    });
  for (const t of i.texts) drawText(pen, t, dx, dy);
}

/** The most of the side of a square part its area may take with the ticks of its sides beside it. */
const besideTicks = 2 / 3;

/** Full is the area of a square part that fills it from side to side, and the part's place down. */
type Full = { label: Box; top: number; side: number };

/** fullOf lists the areas that leave the ticks of their parts' sides no room beside them. */
function fullOf(s: RectsScene, layout: Layout): Full[] {
  return (s.parts ?? []).flatMap((p, i) => {
    if (!p.square || p.area === undefined) return [];
    const side = p.at[2] * layout.unit;
    const wide = textWidth(areaText(s, p.area), labelSize);
    if (wide <= besideTicks * side) return [];
    const label = layout.boxes.find(
      (b) => b.path === `parts[${i}]` && Math.abs(b.box.w - wide - 6) < 0.01,
    );
    return label ? [{ label: label.box, top: p.at[1] * layout.unit, side }] : [];
  });
}

const beside = (y: number, { label }: Full) => y > label.y && y < label.y + label.h;

/**
 * lowOf is how far down the left and the right side of each square part its tick stands, 1 for the
 * whole side: in the middle, but where an area fills its part there, off that line in every part,
 * so that no tick beside the number is read as its minus.
 */
const lowOf = (full: readonly Full[]): number => lowsOf(full)[0] ?? 1 / 2;

const lowsOf = (full: readonly Full[]): number[] =>
  [1 / 2, 3 / 4, 1 / 4].filter((low) => full.every((f) => !beside(f.top + low * f.side, f)));

/** The least between two ticks on one line down the picture, so that they are not read as "=", two ticks of one side. */
const tickApart = 20;
/** How far apart the ticks of one side stand. */
const tickStep = 5;

/**
 * lowOn is lowOf on a phone's sheet, where parts are small: the first of the places off the areas at
 * which the ticks of two squares side by side stand apart on the side they share.
 */
function lowOn(s: RectsScene, u: number, full: readonly Full[]): number {
  const apart = (low: number) => {
    const ticks = (s.parts ?? []).flatMap(({ at: [x, y, side], square }) =>
      square ? [x, x + side].map((at) => ({ at, y: (y + low * side) * u })) : [],
    );
    return ticks.every((a, i) =>
      ticks.slice(0, i).every((b) => {
        const d = Math.abs(a.y - b.y);
        return a.at !== b.at || d < 0.01 || d >= tickApart;
      }),
    );
  };
  return lowsOf(full).find(apart) ?? lowOf(full);
}

/**
 * lowsSized is lowOf where squares have ticks by their sizes, a place for each part: of the places off
 * the areas, the first at which no ticks stand at the end of another part, whose side would read as
 * one more of them, nor near the ticks of another square on a side the two share, whose count they
 * would change. It is one place for every square, and where there is none, one that each square finds.
 */
function lowsSized(s: RectsScene, u: number, full: readonly Full[]): number[] {
  const parts = s.parts ?? [];
  const placed: { x: number; y: number; ticks: number }[] = [];
  const ticksOf = (p: RectPart, low: number) => {
    const [x, y, side] = p.at;
    return [x, x + side].map((at) => ({ x: at, y: (y + low * side) * u, ticks: tickOf(p) }));
  };
  const clear = (p: RectPart, low: number) =>
    !p.square ||
    ticksOf(p, low).every(
      (t) =>
        placed.every((o) => {
          const d = Math.abs(o.y - t.y);
          return o.x !== t.x || d >= tickApart || (d < 0.01 && o.ticks === t.ticks);
        }) &&
        parts.every(({ at: [a, b, w, h] }) => {
          const meets = [b, b + h].some((end) => Math.abs(end * u - t.y) < tickStep * 2);
          return !meets || t.x < a || t.x > a + w;
        }),
    );
  const place = (p: RectPart, lows: readonly number[]): number | undefined => {
    const low = lows.find((l) => clear(p, l));
    if (low !== undefined && p.square) placed.push(...ticksOf(p, low));
    return low;
  };
  const off = lowsOf(full);
  for (const low of off) {
    placed.length = 0;
    if (parts.every((p) => place(p, [low]) !== undefined)) return parts.map(() => low);
  }
  placed.length = 0;
  const more = [3 / 8, 5 / 8, 1 / 3, 2 / 3, 1 / 5, 4 / 5].filter((low) =>
    full.every((f) => !beside(f.top + low * f.side, f)),
  );
  return parts.map((p) => place(p, [...off, ...more]) ?? lowOf(full));
}

/**
 * drawTicks draws ticks, count of them, across each side of a square part: in the middle of the top
 * and the bottom, and low of the way down the left and the right.
 */
function drawTicks(
  pen: Pen,
  [x, y, side]: readonly [number, number, number],
  low: number,
  count: number,
): void {
  const t = 6;
  const d = Array.from({ length: count }, (_, k) => (k - (count - 1) / 2) * tickStep)
    .flatMap((off) => {
      const [across, down] = [x + side / 2 + off, y + side * low + off];
      return [
        [across, y - t, across, y + t],
        [across, y + side - t, across, y + side + t],
        [x - t, down, x + t, down],
        [x + side - t, down, x + side + t, down],
      ];
    })
    .map(([a, b, c, e]) => `M${n(a!)} ${n(b!)}L${n(c!)} ${n(e!)}`)
    .join("");
  pen.el("path", { d, stroke: ink, "stroke-width": 2, "stroke-linecap": "round", class: "tick" });
}

/** wholeTicks is how many ticks each side of a square whole has: one more than any part has. */
const wholeTicks = (s: RectsScene) => Math.max(0, ...(s.parts ?? []).map(tickOf)) + 1;

/**
 * tickAt is where the ticks of a square whole stand along its top and bottom, axis 0, or its left
 * and right, axis 1, in squares of the grid: at the middle, or beside it where a cut meets one of
 * the two sides there or a square part has a tick of its own, so that no tick is taken for the end
 * of a cut or for a part's, which stands low of the way along a part's side. Cuts and the parts'
 * ticks in the middle of a side stand at halves of a square, so a quarter is then free; where they
 * stand lower, a half or a quarter beside the middle is. No tick stands where clear says a label does.
 */
function tickAt(
  s: RectsScene,
  axis: 0 | 1,
  low = 1 / 2,
  clear: (x: number) => boolean = () => true,
): number {
  const [size] = sizeOf(s);
  const taken = (s.parts ?? []).flatMap(({ at, square }) => {
    const [near, edge] = [at[axis], at[1 - axis]!];
    if (edge > 0 && edge + at[3 - axis]! < size) return [];
    const far = near + at[axis + 2]!;
    return square ? [near, far, near + (far - near) * low] : [near, far];
  });
  const middle = size / 2;
  const free = [0, -0.5, 0.5, -0.25, 0.25]
    .map((off) => middle + off)
    .find((x) => !taken.includes(x) && clear(x));
  return free ?? middle;
}

/** drawWholeTicks draws the ticks across the sides of a whole that is a square. */
function drawWholeTicks(
  pen: Pen,
  s: RectsScene,
  layout: Layout,
  low: number,
  dx: number,
  dy: number,
): void {
  const u = layout.unit;
  const full = fullOf(s, layout);
  const clear = (y: number) => !full.some((f) => beside(y * u, f));
  const places = [tickAt(s, 0) * u, tickAt(s, 1, low, clear) * u];
  const count = wholeTicks(s);
  const side = sizeOf(s)[0] * u;
  const t = 6;
  const d: string[] = [];
  for (let k = 0; k < count; k++) {
    const off = (k - (count - 1) / 2) * tickStep;
    const [x, y] = [dx + places[0]! + off, dy + places[1]! + off];
    for (const at of [0, side]) {
      d.push(`M${n(x)} ${n(dy + at - t)}L${n(x)} ${n(dy + at + t)}`);
      d.push(`M${n(dx + at - t)} ${n(y)}L${n(dx + at + t)} ${n(y)}`);
    }
  }
  pen.el("path", {
    d: d.join(""),
    stroke: ink,
    "stroke-width": 2,
    "stroke-linecap": "round",
    class: "tick",
  });
}

/** outlinePath is the bold edge of the squares a picture covers, piece by piece. */
function outlinePath(shape: boolean[][], u: number, dx: number, dy: number): string {
  const at = (x: number, y: number) => shape[y]?.[x] === true;
  const out: string[] = [];
  shape.forEach((row, y) => {
    row.forEach((inside, x) => {
      if (!inside) return;
      const [l, t, r, b] = [dx + x * u, dy + y * u, dx + (x + 1) * u, dy + (y + 1) * u];
      if (!at(x, y - 1)) out.push(`M${n(l)} ${n(t)}H${n(r)}`);
      if (!at(x, y + 1)) out.push(`M${n(l)} ${n(b)}H${n(r)}`);
      if (!at(x - 1, y)) out.push(`M${n(l)} ${n(t)}V${n(b)}`);
      if (!at(x + 1, y)) out.push(`M${n(r)} ${n(t)}V${n(b)}`);
    });
  });
  return out.join("");
}

/** fillOf is a part's colour: its fill, white, or on a floor the next colour of a list. */
function fillOf(s: RectsScene, p: RectPart, i: number): ColorName {
  return p.fill ?? (s.overlap ? overlapColors[i % overlapColors.length]! : "white");
}

function drawParts(pen: Pen, s: RectsScene): { width: number; height: number } {
  const { lang, phone } = pen.tongue;
  const layout = phone ? phoneLayoutOf(s, lang) : layoutOf(s, lang);
  const u = layout.unit;
  const dx = margin - layout.bounds.x;
  const dy = margin - layout.bounds.y;
  const [w, h] = sizeOf(s);
  const overlap = s.overlap === true;
  if (overlap && s.frame)
    pen.el("rect", {
      x: dx,
      y: dy,
      width: w * u,
      height: h * u,
      fill: soft,
      stroke: ink,
      "stroke-width": outline,
      class: "floor",
    });
  const rect = (p: RectPart) => ({
    x: dx + p.at[0] * u,
    y: dy + p.at[1] * u,
    width: p.at[2] * u,
    height: p.at[3] * u,
  });
  (s.parts ?? []).forEach((p, i) => {
    pen.el("rect", {
      ...rect(p),
      fill: colors[fillOf(s, p, i)].fill,
      ...(overlap ? { "fill-opacity": 0.45 } : {}),
      stroke: ink,
      "stroke-width": 2,
      "stroke-linejoin": "round",
      class: "part",
    });
  });
  // See-through parts show every edge, those under others too.
  if (overlap)
    for (const p of s.parts ?? [])
      pen.el("rect", { ...rect(p), fill: "none", stroke: ink, "stroke-width": outline });
  const full = fullOf(s, layout);
  const parts = s.parts ?? [];
  const low = phone ? lowOn(s, u, full) : lowOf(full);
  const lows = sizedTicks(s) ? lowsSized(s, u, full) : parts.map(() => low);
  parts.forEach((p, i) => {
    const at = [dx + p.at[0] * u, dy + p.at[1] * u, p.at[2] * u] as const;
    if (p.square) drawTicks(pen, at, lows[i]!, tickOf(p));
  });
  if (!(overlap && s.frame))
    pen.el("path", {
      d: outlinePath(shapeOf(s), u, dx, dy),
      fill: "none",
      stroke: ink,
      "stroke-width": 3.5,
      "stroke-linecap": "round",
      class: "outline",
    });
  if (s.whole?.square) drawWholeTicks(pen, s, layout, low, dx, dy);
  drawInk(pen, layout, dx, dy);
  return { width: layout.bounds.w + 2 * margin, height: layout.bounds.h + 2 * margin };
}

function drawArrow(pen: Pen, x: number, y: number): void {
  pen.el("path", {
    d: `M${n(x + 8)} ${n(y)}H${n(x + arrowGap - 10)}M${n(x + arrowGap - 17)} ${n(y - 6)}L${n(x + arrowGap - 10)} ${n(y)}L${n(x + arrowGap - 17)} ${n(y + 6)}`,
    fill: "none",
    stroke: ink,
    "stroke-width": 2.5,
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
    class: "arrow",
  });
}

function drawStage(pen: Pen, s: RectsScene, st: Stage, b: StageBox, u: number): void {
  const across = acrossOf(s);
  const back = colors[s.back ?? "gray"].fill;
  const cell = (i: number) =>
    across ? { x: b.x + i * u, y: b.y, w: u, h: b.h } : { x: b.x, y: b.y + i * u, w: b.w, h: u };
  // Places of one colour side by side are one rectangle, so that no seam shows between them.
  const showsBack = (i: number) => st.piles[i]![st.piles[i]!.length - 1]!.back;
  let i = 0;
  while (i < st.piles.length) {
    let j = i + 1;
    while (j < st.piles.length && showsBack(j) === showsBack(i)) j++;
    const a = cell(i);
    const z = cell(j - 1);
    pen.el("rect", {
      x: a.x,
      y: a.y,
      width: z.x + z.w - a.x,
      height: z.y + z.h - a.y,
      fill: showsBack(i) ? back : "#ffffff",
      class: showsBack(i) ? "back" : "front",
    });
    i = j;
  }
  // An edge shows between two places whose top layers are not one piece of the sheet.
  st.piles.forEach((pile, i) => {
    const next = st.piles[i + 1];
    if (!next) return;
    const a = pile[pile.length - 1]!;
    const c = next[next.length - 1]!;
    if (Math.abs(a.at - c.at) === 1 && a.back === c.back) return;
    const at = cell(i + 1);
    pen.el("path", {
      d: across
        ? `M${n(at.x)} ${n(at.y)}V${n(at.y + at.h)}`
        : `M${n(at.x)} ${n(at.y)}H${n(at.x + at.w)}`,
      stroke: ink,
      "stroke-width": 2,
      class: "edge",
    });
  });
  pen.el("rect", {
    x: b.x,
    y: b.y,
    width: b.w,
    height: b.h,
    fill: "none",
    stroke: ink,
    "stroke-width": outline,
    "stroke-linejoin": "round",
    class: "stage",
  });
  if (st.line === undefined) return;
  const at = cell(st.line);
  pen.el("path", {
    d: across
      ? `M${n(at.x)} ${n(b.y - 7)}V${n(b.y + b.h + 7)}`
      : `M${n(b.x - 7)} ${n(at.y)}H${n(b.x + b.w + 7)}`,
    stroke: colors.blue.dark,
    "stroke-width": 2.5,
    "stroke-dasharray": "6 5",
    class: "line",
  });
}

function drawFolds(pen: Pen, s: RectsScene): { width: number; height: number } {
  const layout = foldLayout(s);
  const dx = margin - layout.bounds.x;
  const dy = margin - layout.bounds.y;
  const stages = stagesOf(s);
  const tallest = Math.max(...layout.stages.map((b) => b.y + b.h));
  stages.forEach((st, k) => {
    const b = layout.stages[k]!;
    drawStage(pen, s, st, { ...b, x: b.x + dx, y: b.y + dy }, layout.u);
    if (b.label)
      pen.text(
        b.x + dx + b.w / 2,
        b.labelBox!.y + b.labelBox!.h / 2 + dy,
        labelIn(b.label, pen.tongue.lang),
        { size: labelSize, weight: 600 },
      );
    if (k + 1 < stages.length)
      drawArrow(pen, b.x + dx + b.w + (b.slot - b.w) / 2, dy + tallest / 2);
  });
  drawInk(pen, layout.marks, dx, dy);
  return { width: layout.bounds.w + 2 * margin, height: layout.bounds.h + 2 * margin };
}

// --- the words ---------------------------------------------------------------------------------

function span(from: number, to: number, word: string): string {
  return to - from === 1 ? `${word} ${from + 1}` : `${word}s ${from + 1} to ${to}`;
}

function placeOf(r: Region): string {
  return `${span(r.xs[0], r.xs[1], "column")}, ${span(r.ys[0], r.ys[1], "row")}`;
}

function sayLabels(s: RectsScene, p: RectPart): string[] {
  const out: string[] = [];
  if (p.area !== undefined) out.push(`area ${areaWords(s, p.area)}`);
  if (p.perimeter !== undefined) out.push(`perimeter ${lengthWords(s, p.perimeter)}`);
  return out;
}

const areaWords = (s: RectsScene, v: Label) =>
  v === "?" ? '"?"' : `${v}${s.unit ? ` square ${unitName(s.unit, v)}` : ""}`;
const lengthWords = (s: RectsScene, v: Label) =>
  v === "?" ? '"?"' : `${v}${s.unit ? ` ${unitName(s.unit, v)}` : ""}`;

function unitName(u: Unit, v: number): string {
  const one = { mm: "millimetre", cm: "centimetre", dm: "decimetre", m: "metre" }[u];
  return v === 1 ? one : `${one}s`;
}

/** isLone tells a figure of one part that no mark cuts: a rectangle or a square alone. */
const isLone = (s: RectsScene, c: Cuts): boolean =>
  isSingle(s) && c.xs.length === 2 && c.ys.length === 2;
/** isSingle tells a figure of one part, whatever its marks are. */
const isSingle = (s: RectsScene): boolean => modeOf(s) === "figure" && s.parts!.length === 1;

const ticksEn = (k: number): string =>
  k === 1 ? "a tick" : `${["two", "three", "four"][k - 2]} ticks`;

function sayPart(s: RectsScene, c: Cuts, p: RectPart, i: number): string {
  const fill = p.fill ?? (s.overlap ? overlapColors[i % overlapColors.length]! : "white");
  const what = p.square ? "square" : "rectangle";
  const who = p.name
    ? `${p.name}, ${article(`${colors[fill].word} ${what}`)}`
    : article(`${colors[fill].word} ${what}`);
  const at = isLone(s, c) ? "" : ` at ${placeOf(regionOf(c, p.at))}`;
  const ticks = sizedTicks(s) && p.square ? [`${ticksEn(tickOf(p))} on each side`] : [];
  return [`${who}${at}`, ...sayLabels(s, p), ...ticks].join(", ");
}

function sayMark(s: RectsScene, c: Cuts, m: Mark, shape: boolean[][]): string {
  const { facing } = facingOf(m, shape) as { facing: Facing };
  const { across, r } = markRange(c, m);
  const words = lengthWords(s, m.length);
  if (across) {
    const row = c.gy.get(m.from[1])!;
    if (isLone(s, c)) return `along its ${facing === "up" ? "top" : "bottom"} side: ${words}`;
    const edge =
      facing === "up" ? `the top edge of row ${row + 1}` : `the bottom edge of row ${row}`;
    return `along ${edge}, over ${span(r[0], r[1], "column")}: ${words}`;
  }
  const col = c.gx.get(m.from[0])!;
  if (isLone(s, c)) return `along its ${facing} side: ${words}`;
  const edge =
    facing === "left" ? `the left edge of column ${col + 1}` : `the right edge of column ${col}`;
  return `along ${edge}, over ${span(r[0], r[1], "row")}: ${words}`;
}

function sayWhole(s: RectsScene): string[] {
  const of = wholeOf(s) === "the whole" ? "the whole rectangle" : wholeOf(s);
  const w = s.whole ?? {};
  const out = twinGroups(s.parts ?? []).flatMap((at) => twinWords(s, at) ?? []);
  if (w.square) out.push(`${of} is a square`);
  if (w.area !== undefined) out.push(`the area of ${of} is ${areaWords(s, w.area)}`);
  if (w.perimeter !== undefined)
    out.push(`the perimeter of ${of} is ${lengthWords(s, w.perimeter)}`);
  if (w.covered !== undefined)
    out.push(
      `the area the ${s.parts!.length === 1 ? "rectangle covers" : "rectangles cover"} is ${areaWords(s, w.covered)}`,
    );
  if (w.overlap !== undefined)
    out.push(`the area of ${overlapsOf(s)}, covered twice or more, is ${areaWords(s, w.overlap)}`);
  if (w.bare !== undefined) out.push(`the bare area of ${of} is ${areaWords(s, w.bare)}`);
  return out.length > 0 ? [`Written beneath: ${listOf(out)}.`] : [];
}

function describeParts(s: RectsScene): string {
  const c = cutsOf(s);
  const cols = c.xs.length - 1;
  const rows = c.ys.length - 1;
  const mode = modeOf(s);
  const parts = s.parts!;
  const grid = `${cols} ${cols === 1 ? "column" : "columns"} and ${rows} ${rows === 1 ? "row" : "rows"}`;
  const counted = "columns are counted from the left and rows from the top";
  const keeps = `which keeps their order and where they touch, not their sizes; ${counted}`;
  const base = baseOf(s);
  const { where } = baseWords[base];
  const lone = `A ${base} with 1 rectangle ${where} it, not drawn to scale. The sides of the rectangle and of the ${base} make a grid of ${grid}, ${keeps}; the ${base} covers the whole grid.`;
  const single = `One ${parts[0]!.square ? "square" : "rectangle"}, not drawn to scale, its outline bold.`;
  const marked = ` The marks along its sides make a grid of ${grid}, which keeps their order, not their sizes; ${counted}.`;
  const opening = isSingle(s)
    ? `${single}${isLone(s, c) ? "" : marked}`
    : mode === "split"
      ? `A rectangle, not drawn to scale, cut into ${parts.length} parts. Its cuts make a grid of ${grid}, ${keeps}.`
      : mode === "figure"
        ? `A figure of ${parts.length} parts that touch along their sides, not drawn to scale, its outline bold. Their sides make a grid of ${grid}, ${keeps}.`
        : parts.length === 1
          ? lone
          : `${s.frame ? `A ${base} with ` : ""}${parts.length} see-through rectangles that may lie over one another, not drawn to scale${s.frame ? `, ${where} the ${base}` : ""}. Their sides${s.frame ? ` and the ${base}'s` : ""} make a grid of ${grid}, ${keeps}${s.frame ? `; the ${base} covers the whole grid` : ""}.`;
  const out = [opening];
  out.push(`${capital(parts.map((p, i) => sayPart(s, c, p, i)).join("; "))}.`);
  const squares = parts.filter((p) => p.square).length;
  if (squares > 0)
    out.push(
      sizedTicks(s)
        ? "The ticks show that the sides of a square are equal, and squares with as many ticks on a side are equal too."
        : `${squares === 1 ? "The square has" : "Each square has"} a tick on each side, to show its sides are equal.`,
    );
  if (s.whole?.square)
    out.push(
      `${s.overlap ? `The ${base}` : "The whole rectangle"} has ${ticksEn(wholeTicks(s))} on each side, to show its sides are equal.`,
    );
  if (s.marks) {
    const shape = shapeOf(s);
    out.push(`Brackets mark lengths: ${s.marks.map((m) => sayMark(s, c, m, shape)).join("; ")}.`);
  }
  out.push(...sayWhole(s));
  return out.join(" ");
}

function describeFolds(s: RectsScene): string {
  const [w, h] = s.frame!;
  const back = colors[s.back ?? "gray"].word;
  const across = acrossOf(s);
  const stages = stagesOf(s);
  const word = across ? "column" : "row";
  const from = across ? "from the left" : "from the top";
  const out = [
    `A sheet of paper, white on the front and ${back} on the back, not drawn to scale, on a grid of ${w} by ${h} squares that keeps the order of its folds. It is shown in ${stages.length} stages from left to right, an arrow between each two.`,
  ];
  stages.forEach((st, k) => {
    const runs: string[] = [];
    let i = 0;
    while (i < st.piles.length) {
      const top = (p: number) => st.piles[p]![st.piles[p]!.length - 1]!.back;
      let j = i;
      while (j < st.piles.length && top(j) === top(i)) j++;
      runs.push(`${j - i} ${top(i) ? back : "white"}`);
      i = j;
    }
    const size = across ? `${st.piles.length} by ${h}` : `${w} by ${st.piles.length}`;
    const p = s.perimeters?.[k];
    const fold = s.folds![k];
    out.push(
      `Stage ${k + 1}: ${size} squares; its ${word}s ${from}: ${runs.join(", ")}${p === undefined || p === null ? "" : `; its perimeter ${lengthWords(s, p)}`}.${fold ? ` A dashed line ${fold.depth} ${fold.depth === 1 ? word : `${word}s`} from its ${fold.edge} edge, where the ${fold.edge} part is folded over.` : ""}`,
    );
  });
  if (s.marks) {
    const c = cutsOf(s);
    const shape = shapeOf(s);
    out.push(
      `Brackets mark lengths on the first stage: ${s.marks.map((m) => sayMark(s, c, m, shape)).join("; ")}.`,
    );
  }
  return out.join(" ");
}

// --- the words in Russian -----------------------------------------------------------------------

const columnRu = noun("m", "столбец", "столбца", "столбцов", "столбцы");
const rowRu = noun("m", "ряд", "ряда", "рядов", "ряды");
const metresRu: Record<Unit, Noun> = {
  mm: noun("m", "миллиметр", "миллиметра", "миллиметров", "миллиметры"),
  cm: noun("m", "сантиметр", "сантиметра", "сантиметров", "сантиметры"),
  dm: noun("m", "дециметр", "дециметра", "дециметров", "дециметры"),
  m: noun("m", "метр", "метра", "метров", "метры"),
};
const squaredRu = adjective("квадратный");
/** Each edge in Russian: its side of the sheet in the genitive, and the part beyond a fold in the accusative. */
const edgesRu: Record<Edge, { of: string; part: string }> = {
  left: { of: "левого", part: "левую" },
  right: { of: "правого", part: "правую" },
  top: { of: "верхнего", part: "верхнюю" },
  bottom: { of: "нижнего", part: "нижнюю" },
};

/** ofRu says how many in the genitive: "из 1 столбца", "из 2 столбцов". */
const ofRu = (k: number, of: Noun) => `${k} ${plural(k, of.few, of.many, of.many)}`;

/** spanRu says a range of columns or rows: "столбец 1", "ряды 1 и 2", "столбцы с 1 по 3". */
function spanRu([from, to]: Range, of: Noun): string {
  if (to - from === 1) return `${of.one} ${from + 1}`;
  if (to - from === 2) return `${of.pl} ${from + 1} и ${to}`;
  return `${of.pl} с ${from + 1} по ${to}`;
}

function lengthRu(s: RectsScene, v: Label): string {
  if (v === "?") return "«?»";
  return s.unit ? counted(v, metresRu[s.unit]) : String(v);
}

function areaRu(s: RectsScene, v: Label): string {
  if (v === "?") return "«?»";
  if (!s.unit) return String(v);
  const metre = metresRu[s.unit];
  return `${v} ${agree(squaredRu, metre, v)} ${formRu(metre, v)}`;
}

const ticksRu = (k: number): string =>
  k === 1 ? "чёрточка" : `${["две", "три", "четыре"][k - 2]} чёрточки`;

function sayPartRu(s: RectsScene, c: Cuts, p: RectPart, i: number): string {
  const what = coloured(fillOf(s, p, i), p.square ? squareRu : rectangleRu).one;
  const r = regionOf(c, p.at);
  return [
    `${p.name ? `${p.name} — ` : ""}${what}`,
    ...(isLone(s, c) ? [] : [spanRu(r.xs, columnRu), spanRu(r.ys, rowRu)]),
    ...(p.area === undefined ? [] : [`площадь ${areaRu(s, p.area)}`]),
    ...(p.perimeter === undefined ? [] : [`периметр ${lengthRu(s, p.perimeter)}`]),
    ...(sizedTicks(s) && p.square ? [`на каждой стороне ${ticksRu(tickOf(p))}`] : []),
  ].join(", ");
}

/** sayMarksRu says the lengths marked, on the stage a sheet's marks stand by. */
function sayMarksRu(s: RectsScene, c: Cuts, stage: string): string[] {
  if (!s.marks) return [];
  const shape = shapeOf(s);
  const each = s.marks.map((m) => {
    const { facing } = facingOf(m, shape) as { facing: Facing };
    const { across, r } = markRange(c, m);
    const at = across ? c.gy.get(m.from[1])! : c.gx.get(m.from[0])!;
    const edge = {
      up: `верхнего края ряда ${at + 1}`,
      down: `нижнего края ряда ${at}`,
      left: `левого края столбца ${at + 1}`,
      right: `правого края столбца ${at}`,
    }[facing];
    const side = { up: "верхней", down: "нижней", left: "левой", right: "правой" }[facing];
    if (isLone(s, c)) return `вдоль ${side} стороны — ${lengthRu(s, m.length)}`;
    return `вдоль ${edge}, ${spanRu(r, across ? columnRu : rowRu)} — ${lengthRu(s, m.length)}`;
  });
  const how = each.length === 1 ? "Скобкой отмечена длина" : "Скобками отмечены длины";
  return [`${how}${stage}: ${each.join("; ")}.`];
}

function sayWholeRu(s: RectsScene): string[] {
  const w = s.whole ?? {};
  const out = twinGroups(s.parts ?? []).map((at) => twinWordsRu(s, at));
  if (w.square) out.push(squareRuOf(s));
  if (w.area !== undefined) out.push(`площадь ${wholeRu(s)} — ${areaRu(s, w.area)}`);
  if (w.perimeter !== undefined) out.push(`периметр ${wholeRu(s)} — ${lengthRu(s, w.perimeter)}`);
  if (w.covered !== undefined)
    out.push(
      `площадь, покрытая ${s.parts!.length === 1 ? "прямоугольником" : "прямоугольниками"}, — ${areaRu(s, w.covered)}`,
    );
  if (w.overlap !== undefined)
    out.push(
      `площадь ${overlapsRu(s)}, где прямоугольники лежат друг на друге, — ${areaRu(s, w.overlap)}`,
    );
  if (w.bare !== undefined) out.push(`непокрытая площадь ${wholeRu(s)} — ${areaRu(s, w.bare)}`);
  return out.length > 0 ? [`Внизу написано: ${out.join("; ")}.`] : [];
}

function describePartsRu(s: RectsScene): string {
  const c = cutsOf(s);
  const parts = s.parts!;
  const k = parts.length;
  const grid = `${ofRu(c.xs.length - 1, columnRu)} и ${ofRu(c.ys.length - 1, rowRu)}`;
  const keeps =
    "она сохраняет порядок частей и места, где они касаются, но не их размеры; столбцы считаются слева, ряды — сверху";
  const marked = "она сохраняет их порядок, но не размеры; столбцы считаются слева, ряды — сверху";
  const partRu = noun("f", "часть", "части", "частей", "части");
  const base = baseWords[baseOf(s)];
  const carpets = `${k} полупрозрачных ${formRu(rectangleRu, k)}`;
  const opening = {
    split: `Прямоугольник, нарисованный не в масштабе, разрезан на ${counted(k, partRu)}. Линии разрезов образуют сетку из ${grid}; ${keeps}.`,
    figure:
      k === 1
        ? `Один ${parts[0]!.square ? "квадрат" : "прямоугольник"}, нарисован не в масштабе, контур жирный.${isLone(s, c) ? "" : ` Отметки на его сторонах образуют сетку из ${grid}; ${marked}.`}`
        : `Фигура из ${ofRu(k, partRu)}, которые касаются сторонами, нарисована не в масштабе, контур жирный. Стороны частей образуют сетку из ${grid}; ${keeps}.`,
    overlap: s.frame
      ? k === 1
        ? `${capital(base.ru)}, ${base.lies} 1 прямоугольник; рисунок не в масштабе. Стороны прямоугольника и ${base.of} образуют сетку из ${grid}; ${keeps}; ${base.ru} занимает всю сетку.`
        : `${capital(base.ru)}, ${base.lies} ${carpets}, которые могут лежать друг на друге; рисунок не в масштабе. Стороны прямоугольников и ${base.of} образуют сетку из ${grid}; ${keeps}; ${base.ru} занимает всю сетку.`
      : `${capital(carpets)}, которые могут лежать друг на друге; рисунок не в масштабе. Их стороны образуют сетку из ${grid}; ${keeps}.`,
  }[modeOf(s) as "split" | "figure" | "overlap"];
  const squares = parts.filter((p) => p.square).length;
  return [
    opening,
    `${capital(parts.map((p, i) => sayPartRu(s, c, p, i)).join("; "))}.`,
    ...(squares === 0
      ? []
      : [
          sizedTicks(s)
            ? "Чёрточки показывают, что стороны квадрата равны; квадраты с одинаковым числом чёрточек на стороне равны."
            : `${squares === 1 ? "У квадрата" : "У каждого квадрата"} на каждой стороне чёрточка: его стороны равны.`,
        ]),
    ...(s.whole?.square
      ? [
          `${s.overlap ? `У ${base.of}` : "У всей фигуры"} на каждой стороне ${ticksRu(wholeTicks(s))}: ${s.overlap ? base.its : "её"} стороны равны.`,
        ]
      : []),
    ...sayMarksRu(s, c, ""),
    ...sayWholeRu(s),
  ].join(" ");
}

function describeFoldsRu(s: RectsScene): string {
  const [w, h] = s.frame!;
  const back = colorsRu[s.back ?? "gray"];
  const across = acrossOf(s);
  const line = across ? columnRu : rowRu;
  const stages = stagesOf(s);
  const size = (a: number, b: number) => `${a} на ${b} ${plural(b, "клетку", "клетки", "клеток")}`;
  const out = [
    `Лист бумаги, спереди белый, сзади ${back.m}, нарисован не в масштабе, на сетке ${size(w, h)}, которая сохраняет порядок сгибов. Показаны ${stages.length} этапа слева направо, между соседними — стрелка.`,
  ];
  stages.forEach((st, k) => {
    const runs: string[] = [];
    const top = (p: number) => st.piles[p]!.at(-1)!.back;
    let i = 0;
    while (i < st.piles.length) {
      let j = i;
      while (j < st.piles.length && top(j) === top(i)) j++;
      runs.push(`${j - i} ${agree(top(i) ? back : colorsRu.white, line, j - i)}`);
      i = j;
    }
    const p = s.perimeters?.[k];
    const label = p === undefined || p === null ? "" : `; периметр ${lengthRu(s, p)}`;
    const fold = s.folds![k];
    const edge = fold && edgesRu[fold.edge];
    out.push(
      `Этап ${k + 1}: ${across ? size(st.piles.length, h) : size(w, st.piles.length)}; ${line.pl} ${across ? "слева направо" : "сверху вниз"}: ${runs.join(", ")}${label}.${fold ? ` Пунктирная линия на расстоянии ${ofRu(fold.depth, line)} от ${edge!.of} края: по ней ${edge!.part} часть загибают поверх остального листа.` : ""}`,
    );
  });
  out.push(...sayMarksRu(s, cutsOf(s), " на первом этапе"));
  return out.join(" ");
}

// --- the kind ----------------------------------------------------------------------------------

export const rects: Kind = {
  kind: "rects",
  languages: ["en", "ru"],
  members: [
    "kind",
    "frame",
    "parts",
    "overlap",
    "base",
    "folds",
    "back",
    "perimeters",
    "marks",
    "whole",
    "unit",
    "facts",
  ],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    if (scene.unit !== undefined) oneOf(scene.unit, units, "unit", problems);
    if (scene.folds !== undefined) checkSheet(scene, problems);
    else checkParts(scene, problems);
  },
  draw(scene: Obj, pen: Pen) {
    const s = scene as unknown as RectsScene;
    return modeOf(s) === "folds" ? drawFolds(pen, s) : drawParts(pen, s);
  },
  describe(scene: Obj, tongue: Tongue = english) {
    const s = scene as unknown as RectsScene;
    if (tongue.lang === "ru")
      return modeOf(s) === "folds" ? describeFoldsRu(s) : describePartsRu(s);
    return modeOf(s) === "folds" ? describeFolds(s) : describeParts(s);
  },
};
