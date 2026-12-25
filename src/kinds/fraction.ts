import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, type Tongue } from "../lang.ts";
import type { Pen } from "../pen.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems, text } from "../read.ts";
import {
  adjective,
  agree,
  colorsRu,
  counted,
  described,
  type Gender,
  type Noun,
  noun,
} from "../ru.ts";
import { type ColorName, colorNames, colors, ink, isColor, outline } from "../style.ts";
import { n, type P, poly } from "../svg.ts";
import { article } from "../words.ts";
import { capital, runs } from "./plane-parts.ts";

/**
 * Fraction: shapes cut into parts, some of them coloured — a circle cut from
 * its centre into sectors, a bar cut across into pieces, a rectangle or a
 * square cut into columns, rows, a grid or along its diagonals — and any
 * part of a rectangle cut again, as deep as four cuts. The parts of a cut
 * are equal unless the scene gives their sizes. One to six such pictures
 * stand in a row, or one under another, each with its label. The words say
 * every cut and the colour of every part, never the fraction a question asks
 * for; the scene may carry the fractions as facts, and the check works them
 * out itself.
 */
export const figureShapes = ["circle", "bar", "rectangle", "square"] as const;
export type FigureShape = (typeof figureShapes)[number];
export const cuts = ["columns", "rows", "diagonal", "anti-diagonal", "diagonals"] as const;
export type Cut = (typeof cuts)[number];
export type Part = ColorName | { cut: Cut; sizes?: number[]; parts: Part[] } | { grid: Part[][] };
export type Figure = {
  shape: FigureShape;
  color?: ColorName;
  cut?: Cut;
  sizes?: number[];
  parts?: Part[];
  grid?: Part[][];
  label?: string;
};
export type Share = { figure: number; color: ColorName; share: string };
export type FractionScene = {
  kind: "fraction";
  figures: Figure[];
  layout?: "row" | "column";
  /** Whether a rectangle with a grid is drawn as large as one with a cut, whatever its grid. */
  sameSize?: boolean;
  facts?: { shares: Share[] };
};

export const layouts = ["row", "column"] as const;
const deepest = 4;
const mostParts = 100;
const room = 640 - 2 * margin;
const labelSize = 18;
const triangles: Record<"diagonal" | "anti-diagonal" | "diagonals", number> = {
  diagonal: 2,
  "anti-diagonal": 2,
  diagonals: 4,
};

/** A fraction, n over d, kept in lowest terms. */
type Q = { n: number; d: number };
const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
const q = (num: number, den: number): Q => {
  const g = gcd(num, den) || 1;
  return { n: num / g, d: den / g };
};
const times = (a: Q, b: Q) => q(a.n * b.n, a.d * b.d);
const plus = (a: Q, b: Q) => q(a.n * b.d + b.n * a.d, a.d * b.d);
const sayQ = (a: Q) => (a.d === 1 ? String(a.n) : `${a.n}/${a.d}`);

function isGrid(p: Part): p is { grid: Part[][] } {
  return typeof p === "object" && "grid" in p;
}

/** The whole of a figure as a part: its cut, its grid or its one colour. */
function rootOf(f: Figure): Part {
  if (f.grid) return { grid: f.grid };
  if (f.parts) {
    const out: { cut: Cut; sizes?: number[]; parts: Part[] } = {
      cut: f.shape === "bar" || f.shape === "circle" ? "columns" : (f.cut ?? "columns"),
      parts: f.parts,
    };
    if (f.sizes) out.sizes = f.sizes;
    return out;
  }
  return f.color ?? "white";
}

/** leaves lists the coloured parts of a part with the share of the whole each takes. */
function leaves(p: Part, share: Q = q(1, 1)): { color: ColorName; share: Q }[] {
  if (typeof p === "string") return [{ color: p, share }];
  if (isGrid(p)) {
    const k = p.grid.length * p.grid[0]!.length;
    return p.grid.flat().flatMap((c) => leaves(c, times(share, q(1, k))));
  }
  const sizes = p.sizes ?? p.parts.map(() => 1);
  const total = sizes.reduce((s, v) => s + v, 0);
  return p.parts.flatMap((c, i) => leaves(c, times(share, q(sizes[i]!, total))));
}

/** shareOf is the part of a figure's area that a colour takes, as a fraction. */
export function shareOf(f: Figure, color: ColorName): string {
  return sayQ(
    leaves(rootOf(f))
      .filter((l) => l.color === color)
      .reduce((s, l) => plus(s, l.share), q(0, 1)),
  );
}

/** partsOf lists the parts of a figure, each its colour and the share n over d of the whole it takes, in lowest terms. */
export function partsOf(f: Figure): { color: ColorName; n: number; d: number }[] {
  return leaves(rootOf(f)).map((l) => ({ color: l.color, n: l.share.n, d: l.share.d }));
}

/** The natural size of a figure, before a row scales it to fit; the figures of a scene share one scale. */
function sizeOf(f: Figure, alone: boolean): { w: number; h: number } {
  const big = alone ? 1.25 : 1;
  switch (f.shape) {
    case "circle":
      return { w: 136 * big, h: 136 * big };
    case "square":
      return { w: 150 * big, h: 150 * big };
    case "bar":
      return { w: 330 * big, h: 46 * big };
    case "rectangle": {
      if (f.grid) {
        const r = f.grid.length;
        const c = f.grid[0]!.length;
        const cell = Math.min(46 * big, (330 * big) / c, (230 * big) / r);
        return { w: c * cell, h: r * cell };
      }
      return { w: 216 * big, h: 144 * big };
    }
  }
}

/** shownSize is a figure's natural size in its scene: with sameSize, a grid's rectangle is as large as a cut one. */
export function shownSize(s: FractionScene, f: Figure, alone: boolean): { w: number; h: number } {
  return sizeOf(s.sameSize ? { shape: f.shape } : f, alone);
}

type Laid = { x: number; y: number; w: number; h: number; scale: number };

/** place lays the figures out: in a row, scaled down together if they are too wide, or one under another. */
function place(s: FractionScene): { laid: Laid[]; width: number; height: number } {
  const alone = s.figures.length === 1;
  const sizes = s.figures.map((f) => shownSize(s, f, alone));
  const labelled = s.figures.some((f) => f.label);
  if ((s.layout ?? "row") === "column") {
    const gutter = labelled ? 34 : 0;
    const wide = Math.max(...sizes.map((z) => z.w));
    const scale = Math.min(1, (room - gutter) / wide);
    let y = margin;
    const laid = sizes.map((z) => {
      const one = {
        x: margin + gutter + ((wide - z.w) * scale) / 2,
        y,
        w: z.w * scale,
        h: z.h * scale,
        scale,
      };
      y += z.h * scale + 18;
      return one;
    });
    return { laid, width: wide * scale + gutter + 2 * margin, height: y - 18 + margin };
  }
  const gutter = 26;
  const total = sizes.reduce((sum, z) => sum + z.w, 0);
  const scale = Math.min(1, (room - gutter * (sizes.length - 1)) / total);
  const tallest = Math.max(...sizes.map((z) => z.h)) * scale;
  let x = margin;
  const laid = sizes.map((z) => {
    const one = {
      x,
      y: margin + (tallest - z.h * scale) / 2,
      w: z.w * scale,
      h: z.h * scale,
      scale,
    };
    x += z.w * scale + gutter;
    return one;
  });
  return {
    laid,
    width: x - gutter + margin,
    height: margin + tallest + (labelled ? 34 : 0) + margin,
  };
}

/** regions draws (or, with no pen, measures) a part cut into a rectangle of the picture. */
function regions(
  p: Part,
  x: number,
  y: number,
  w: number,
  h: number,
  each: (points: P[], color: ColorName) => void,
): void {
  if (typeof p === "string") {
    each(
      [
        { x, y },
        { x: x + w, y },
        { x: x + w, y: y + h },
        { x, y: y + h },
      ],
      p,
    );
    return;
  }
  if (isGrid(p)) {
    const r = p.grid.length;
    const c = p.grid[0]!.length;
    p.grid.forEach((row, i) => {
      row.forEach((cell, j) => {
        regions(cell, x + (j * w) / c, y + (i * h) / r, w / c, h / r, each);
      });
    });
    return;
  }
  const tl = { x, y };
  const tr = { x: x + w, y };
  const br = { x: x + w, y: y + h };
  const bl = { x, y: y + h };
  const mid = { x: x + w / 2, y: y + h / 2 };
  const colorOf = (k: number) => p.parts[k] as ColorName;
  if (p.cut === "diagonal") {
    each([tl, tr, br], colorOf(0));
    each([tl, br, bl], colorOf(1));
    return;
  }
  if (p.cut === "anti-diagonal") {
    each([tl, tr, bl], colorOf(0));
    each([tr, br, bl], colorOf(1));
    return;
  }
  if (p.cut === "diagonals") {
    each([tl, tr, mid], colorOf(0));
    each([tr, br, mid], colorOf(1));
    each([br, bl, mid], colorOf(2));
    each([bl, tl, mid], colorOf(3));
    return;
  }
  const sizes = p.sizes ?? p.parts.map(() => 1);
  const total = sizes.reduce((s, v) => s + v, 0);
  let at = 0;
  p.parts.forEach((c, i) => {
    const t0 = at / total;
    at += sizes[i]!;
    const t1 = at / total;
    if (p.cut === "rows") regions(c, x, y + t0 * h, w, (t1 - t0) * h, each);
    else regions(c, x + t0 * w, y, (t1 - t0) * w, h, each);
  });
}

/**
 * sectorPath is a sector of a circle from angle a0 to a1, clockwise from the
 * top. Its arc goes in pieces of at most a quarter turn: the ends of an arc
 * are rounded, and a rounded end moves the centre of an arc near a half turn
 * by pixels, so the sector would stand off its circle.
 */
export function sectorPath(c: P, r: number, a0: number, a1: number): string {
  const at = (a: number) => ({ x: c.x + r * Math.sin(a), y: c.y - r * Math.cos(a) });
  const p0 = at(a0);
  const k = Math.max(1, Math.ceil((a1 - a0) / (Math.PI / 2) - 1e-9));
  let d = `M${n(c.x)} ${n(c.y)}L${n(p0.x)} ${n(p0.y)}`;
  for (let j = 1; j <= k; j++) {
    const p = at(a0 + ((a1 - a0) * j) / k);
    d += `A${n(r)} ${n(r)} 0 0 1 ${n(p.x)} ${n(p.y)}`;
  }
  return `${d}Z`;
}

/** circlePath is a whole circle, in four quarter arcs for the same reason. */
export function circlePath(c: P, r: number): string {
  const at = (a: number) => ({ x: c.x + r * Math.sin(a), y: c.y - r * Math.cos(a) });
  const start = at(0);
  let d = `M${n(start.x)} ${n(start.y)}`;
  for (let j = 1; j <= 4; j++) {
    const p = at((j * Math.PI) / 2);
    d += `A${n(r)} ${n(r)} 0 0 1 ${n(p.x)} ${n(p.y)}`;
  }
  return `${d}Z`;
}

function checkPart(
  p: unknown,
  path: string,
  problems: Problems,
  depth: number,
  inTriangle = false,
): void {
  if (typeof p === "string") {
    if (!isColor(p))
      problems.push(`${path}: must be a colour: ${colorNames.join(", ")}, or a part cut again`);
    return;
  }
  if (inTriangle) {
    problems.push(`${path}: a triangle of a diagonal cut is not cut again; give its colour`);
    return;
  }
  if (!isObj(p)) {
    problems.push(
      `${path}: must be a colour or a part cut again, as {"cut": "rows", "parts": ["red", "white"]}`,
    );
    return;
  }
  if (depth >= deepest) {
    problems.push(`${path}: cut too deep; at most ${deepest} cuts one inside another`);
    return;
  }
  if ("grid" in p) {
    only(p, ["grid"], path, problems);
    checkGrid(p.grid, `${path}.grid`, problems, depth + 1);
    return;
  }
  only(p, ["cut", "sizes", "parts"], path, problems);
  const cut = oneOf(p.cut, cuts, `${path}.cut`, problems);
  checkCut(cut, p.sizes, p.parts, path, problems, depth + 1);
}

function checkGrid(g: unknown, path: string, problems: Problems, depth: number): void {
  const rows = list(g, path, problems, 1, 10);
  let cols = 0;
  rows.forEach((row, i) => {
    const cells = list(row, `${path}[${i}]`, problems, 1, 10);
    if (i === 0) cols = cells.length;
    else if (cells.length !== cols)
      problems.push(`${path}[${i}]: must hold ${cols} parts, as ${path}[0] does`);
    cells.forEach((c, j) => {
      checkPart(c, `${path}[${i}][${j}]`, problems, depth);
    });
  });
  if (rows.length * cols === 1)
    problems.push(`${path}: a grid of one part is no cut; give its colour`);
}

function checkCut(
  cut: Cut,
  sizes: unknown,
  parts: unknown,
  path: string,
  problems: Problems,
  depth: number,
): void {
  if (cut === "columns" || cut === "rows") {
    const items = list(parts, `${path}.parts`, problems, 2, 16);
    items.forEach((c, i) => {
      checkPart(c, `${path}.parts[${i}]`, problems, depth);
    });
    if (sizes !== undefined) {
      const values = list(sizes, `${path}.sizes`, problems, 0);
      if (Array.isArray(sizes) && values.length !== items.length)
        problems.push(`${path}.sizes: must hold one size for each part, ${items.length}`);
      values.forEach((v, i) => {
        int(v, `${path}.sizes[${i}]`, problems, 1, 12);
      });
    }
    return;
  }
  const k = triangles[cut];
  const items = list(parts, `${path}.parts`, problems, 0);
  if (Array.isArray(parts) && items.length !== k)
    problems.push(
      `${path}.parts: ${article(cut)} cut makes ${k} triangles; give a colour for each`,
    );
  items.forEach((c, i) => {
    checkPart(c, `${path}.parts[${i}]`, problems, depth, true);
  });
  if (sizes !== undefined)
    problems.push(
      `${path}.sizes: ${article(cut)} cut has no sizes; its triangles are what they are`,
    );
}

const cutWords: Record<
  "diagonal" | "anti-diagonal" | "diagonals",
  { how: string; names: string[] }
> = {
  diagonal: {
    how: "along its diagonal from the top-left corner to the bottom-right corner into 2 triangles",
    names: ["the top-right one", "the bottom-left one"],
  },
  "anti-diagonal": {
    how: "along its diagonal from the top-right corner to the bottom-left corner into 2 triangles",
    names: ["the top-left one", "the bottom-right one"],
  },
  diagonals: {
    how: "along both diagonals into 4 triangles",
    names: ["the top one", "the right one", "the bottom one", "the left one"],
  },
};

const word = (c: ColorName) => colors[c].word;

/** item says a part in a list: its colour, or in brackets how it is cut again. */
const item = (p: Part): string => (typeof p === "string" ? word(p) : `(a part ${sayPart(p)})`);

/** sayPart says a part: its colour, or how it is cut and what each of its parts is. */
function sayPart(p: Part, pieces = "columns"): string {
  if (typeof p === "string") return word(p);
  if (isGrid(p)) {
    const r = p.grid.length;
    const c = p.grid[0]!.length;
    const rows = p.grid.map((row, i) => `row ${i + 1}: ${row.map(item).join(", ")}`);
    return `cut into a grid of ${r} row${r === 1 ? "" : "s"} of ${c} equal parts; the rows from the top, each from the left: ${rows.join("; ")}`;
  }
  if (p.cut in triangles) {
    const words = cutWords[p.cut as keyof typeof cutWords];
    return `cut ${words.how}: ${p.parts.map((c, i) => `${words.names[i]} ${sayPart(c)}`).join(", ")}`;
  }
  const k = p.parts.length;
  const flat = p.parts.every((c) => typeof c === "string");
  const how =
    p.cut === "rows"
      ? `cut by lines across into ${k} rows`
      : `cut by upright lines into ${k} ${pieces}`;
  const size = p.sizes
    ? p.sizes.every((v) => v === p.sizes![0])
      ? " of equal size"
      : ` whose ${p.cut === "rows" ? "heights" : "widths"} are in the ratio ${p.sizes.join(" : ")}`
    : ` of equal ${p.cut === "rows" ? "height" : "width"}`;
  const from = p.cut === "rows" ? "from the top" : "from the left";
  const items = flat
    ? runs(p.parts.map((c) => word(c as ColorName)))
    : p.parts.map(item).join(", then ");
  return `${how}${size}; ${from}: ${items}`;
}

/** How a rectangle is drawn: a grid's cells are square, so more rows than columns stand taller than wide. */
function stands(f: Figure, sameSize?: boolean): "wide" | "tall" | "square" {
  if (!f.grid || sameSize) return "wide";
  const rows = f.grid.length;
  const columns = f.grid[0]!.length;
  return columns > rows ? "wide" : columns < rows ? "tall" : "square";
}

const standsEn = {
  wide: "a rectangle, wider than it is tall",
  tall: "a rectangle, taller than it is wide",
  square: "a square",
};

function sayFigure(f: Figure, sameSize?: boolean): string {
  if (f.shape === "circle") {
    if (!f.parts) return `a circle, all ${word(f.color ?? "white")}`;
    const k = f.parts.length;
    const sizes = f.sizes && !f.sizes.every((v) => v === f.sizes![0]);
    return `a circle cut from its centre into ${k} ${sizes ? `sectors whose sizes are in the ratio ${f.sizes!.join(" : ")}` : "equal sectors"}, the first starting at the top; going clockwise: ${runs(f.parts.map((c) => word(c as ColorName)))}`;
  }
  const name =
    f.shape === "bar" ? "a bar" : f.shape === "square" ? "a square" : standsEn[stands(f, sameSize)];
  const root = rootOf(f);
  if (typeof root === "string") return `${name}, all ${word(root)}`;
  return `${name}, ${sayPart(root, f.shape === "bar" ? "pieces" : "columns")}`;
}

const partRu = noun("f", "часть", "части", "частей", "части");
const stripRu = noun("f", "полоса", "полосы", "полос", "полосы");
const sectorRu = noun("m", "сектор", "сектора", "секторов", "секторы");
const pictureRu = noun("m", "рисунок", "рисунка", "рисунков", "рисунки");
const equalRu = adjective("равный");
const cutRu = adjective("разрезанный");
const wholeRu: Record<Gender, string> = { m: "весь", f: "вся", n: "всё" };
const cutWordsRu: Record<
  "diagonal" | "anti-diagonal" | "diagonals",
  { how: string; names: string[] }
> = {
  diagonal: {
    how: "по диагонали из левого верхнего угла в правый нижний на 2 треугольника",
    names: ["правый верхний", "левый нижний"],
  },
  "anti-diagonal": {
    how: "по диагонали из правого верхнего угла в левый нижний на 2 треугольника",
    names: ["левый верхний", "правый нижний"],
  },
  diagonals: {
    how: "по обеим диагоналям на 4 треугольника",
    names: ["верхний", "правый", "нижний", "левый"],
  },
};

/** runsRu says colours in a row as runs that agree with their noun: "2 красные, затем 1 белая". */
function runsRu(items: readonly ColorName[], of: Noun): string {
  const out: { c: ColorName; k: number }[] = [];
  for (const c of items) {
    const last = out[out.length - 1];
    if (last && last.c === c) last.k++;
    else out.push({ c, k: 1 });
  }
  return out.map((r) => `${r.k} ${agree(colorsRu[r.c], of, r.k)}`).join(", затем ");
}

/** sayPartRu says a part in Russian, agreeing in a gender: its colour, or how it is cut. */
function sayPartRu(p: Part, g: Gender, pieces: Noun = stripRu): string {
  if (typeof p === "string") return colorsRu[p][g];
  const item = (c: Part, of: Noun) =>
    typeof c === "string" ? colorsRu[c][of.g] : `(часть, ${sayPartRu(c, "f")})`;
  if (isGrid(p)) {
    const r = p.grid.length;
    const c = p.grid[0]!.length;
    const rows = p.grid.map(
      (row, i) => `ряд ${i + 1}: ${row.map((x) => item(x, partRu)).join(", ")}`,
    );
    return `${cutRu[g]} сеткой на ${r} × ${c} равных частей; ряды сверху вниз, каждый слева направо: ${rows.join("; ")}`;
  }
  if (p.cut in triangles) {
    const words = cutWordsRu[p.cut as keyof typeof cutWordsRu];
    return `${cutRu[g]} ${words.how}: ${p.parts.map((c, i) => `${words.names[i]} — ${sayPartRu(c, "m")}`).join(", ")}`;
  }
  const k = p.parts.length;
  const flat = p.parts.every((c) => typeof c === "string");
  const lines = p.cut === "rows" ? "горизонтальными" : "вертикальными";
  const equal = !p.sizes || p.sizes.every((v) => v === p.sizes![0]);
  const into = equal
    ? described(equalRu, pieces, k)
    : `${counted(k, pieces)}, ${p.cut === "rows" ? "высоты" : "ширины"} которых относятся как ${p.sizes!.join(" : ")}`;
  const from = p.cut === "rows" ? "сверху вниз" : "слева направо";
  const items = flat
    ? runsRu(p.parts as ColorName[], pieces)
    : p.parts.map((c) => item(c, pieces)).join(", затем ");
  return `${cutRu[g]} ${lines} линиями на ${into}; ${from}: ${items}`;
}

const standsRu = {
  wide: "прямоугольник, вытянутый в ширину",
  tall: "прямоугольник, вытянутый в высоту",
  square: "квадрат",
};

function sayFigureRu(f: Figure, sameSize?: boolean): string {
  if (f.shape === "circle") {
    if (!f.parts) return `круг, весь ${colorsRu[f.color ?? "white"].m}`;
    const k = f.parts.length;
    const sizes = f.sizes && !f.sizes.every((v) => v === f.sizes![0]);
    const into = sizes
      ? `${counted(k, sectorRu)}, размеры которых относятся как ${f.sizes!.join(" : ")}`
      : described(equalRu, sectorRu, k);
    return `круг, разрезанный от центра на ${into}, первый начинается сверху; по часовой стрелке: ${runsRu(f.parts as ColorName[], sectorRu)}`;
  }
  const [name, g]: [string, Gender] =
    f.shape === "bar"
      ? ["полоска", "f"]
      : f.shape === "square"
        ? ["квадрат", "m"]
        : [standsRu[stands(f, sameSize)], "m"];
  const root = rootOf(f);
  if (typeof root === "string") return `${name}, ${wholeRu[g]} ${colorsRu[root][g]}`;
  return `${name}, ${sayPartRu(root, g, f.shape === "bar" ? partRu : stripRu)}`;
}

function describeRu(s: FractionScene, tongue: Tongue): string {
  if (s.figures.length === 1) {
    const f = s.figures[0]!;
    return `${capital(sayFigureRu(f, s.sameSize))}${f.label ? `, подпись ${tongue.own(f.label)}` : ""}.`;
  }
  const column = (s.layout ?? "row") === "column";
  const intro = `${counted(s.figures.length, pictureRu)} ${column ? "один под другим, сверху вниз" : "в ряд, слева направо"}.`;
  const each = s.figures.map(
    (f, i) => `Рисунок ${f.label ? tongue.own(f.label) : i + 1}: ${sayFigureRu(f, s.sameSize)}.`,
  );
  return [intro, ...each].join(" ");
}

/** The smallest part of a figure at its size: the narrowest side of a piece, or the narrowest sector, in pixels. */
function smallest(f: Figure, w: number, h: number): number {
  if (f.shape === "circle") {
    if (!f.parts) return w;
    const sizes = f.sizes ?? f.parts.map(() => 1);
    const total = sizes.reduce((s, v) => s + v, 0);
    return (Math.min(...sizes) / total) * Math.PI * w;
  }
  let least = Number.POSITIVE_INFINITY;
  regions(rootOf(f), 0, 0, w, h, (points) => {
    const xs = points.map((p) => p.x);
    const ys = points.map((p) => p.y);
    const side = Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
    least = Math.min(least, points.length === 3 ? side / 2 : side);
  });
  return least;
}

export const fraction: Kind = {
  kind: "fraction",
  members: ["kind", "figures", "layout", "sameSize", "facts"],
  languages: ["en", "ru"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    const before = problems.length;
    const figures = list(scene.figures, "figures", problems, 1, 6);
    figures.forEach((f, i) => {
      const path = `figures[${i}]`;
      if (!isObj(f)) {
        problems.push(
          `${path}: must be a figure, as {"shape": "circle", "parts": ["red", "white"]}`,
        );
        return;
      }
      const shape = oneOf(f.shape, figureShapes, `${path}.shape`, problems);
      const allowed =
        shape === "circle" || shape === "bar"
          ? ["shape", "color", "parts", "sizes", "label"]
          : ["shape", "color", "cut", "parts", "sizes", "grid", "label"];
      only(f, allowed, path, problems);
      if (f.label !== undefined) text(f.label, `${path}.label`, problems, 3);
      const given = ["color", "parts", "grid"].filter((m) => f[m] !== undefined);
      if (given.length !== 1) {
        problems.push(
          `${path}: give one of ${shape === "circle" || shape === "bar" ? "color and parts" : "color, parts and grid"}: a whole colour, the parts of a cut${shape === "circle" || shape === "bar" ? "" : " or a grid"}`,
        );
        return;
      }
      if (f.color !== undefined) {
        if (!isColor(f.color))
          problems.push(`${path}.color: must be a colour: ${colorNames.join(", ")}`);
        for (const m of ["cut", "sizes"])
          if (f[m] !== undefined)
            problems.push(`${path}.${m}: a figure all of one colour has no ${m}`);
        return;
      }
      if (f.grid !== undefined) {
        for (const m of ["cut", "sizes"])
          if (f[m] !== undefined) problems.push(`${path}.${m}: a grid has no ${m}`);
        checkGrid(f.grid, `${path}.grid`, problems, 1);
        return;
      }
      if (shape === "circle") {
        const parts = list(f.parts, `${path}.parts`, problems, 2, 16);
        parts.forEach((c, j) => {
          if (!isColor(c))
            problems.push(`${path}.parts[${j}]: must be a colour: a sector is not cut again`);
        });
        if (f.sizes !== undefined) {
          const values = list(f.sizes, `${path}.sizes`, problems, 0);
          if (Array.isArray(f.sizes) && values.length !== parts.length)
            problems.push(`${path}.sizes: must hold one size for each sector, ${parts.length}`);
          values.forEach((v, j) => {
            int(v, `${path}.sizes[${j}]`, problems, 1, 12);
          });
        }
        return;
      }
      const cut =
        shape === "bar"
          ? "columns"
          : f.cut === undefined
            ? "columns"
            : oneOf(f.cut, cuts, `${path}.cut`, problems);
      checkCut(cut, f.sizes, f.parts, path, problems, 1);
    });
    if (scene.layout !== undefined) oneOf(scene.layout, layouts, "layout", problems);
    if (scene.sameSize !== undefined && scene.sameSize !== true)
      problems.push("sameSize: must be true, or left out");
    else if (
      scene.sameSize &&
      (figures.length < 2 ||
        !figures.some((f) => isObj(f) && f.shape === "rectangle" && f.grid !== undefined))
    )
      problems.push(
        "sameSize: draws a rectangle with a grid as large as the other rectangles; give two figures or more, one of them such a grid",
      );
    const facts = scene.facts;
    if (facts !== undefined) {
      if (!isObj(facts))
        problems.push(
          'facts: must hold shares, as {"shares": [{"figure": 0, "color": "gray", "share": "3/8"}]}',
        );
      else {
        only(facts, ["shares"], "facts", problems);
        list(facts.shares, "facts.shares", problems, 1, 24).forEach((sh, k) => {
          const at = `facts.shares[${k}]`;
          if (!isObj(sh)) {
            problems.push(`${at}: must be a figure, a colour and a share`);
            return;
          }
          only(sh, ["figure", "color", "share"], at, problems);
          int(sh.figure, `${at}.figure`, problems, 0, Math.max(0, figures.length - 1));
          if (!isColor(sh.color)) problems.push(`${at}.color: must be a colour`);
          if (typeof sh.share !== "string" || !/^\d+(\/[1-9]\d*)?$/.test(sh.share))
            problems.push(
              `${at}.share: must be a fraction, as "3/8", or a whole number, as "1" or "0"`,
            );
        });
      }
    }
    if (problems.length > before) return;

    const s = scene as unknown as FractionScene;
    s.figures.forEach((f, i) => {
      const k = f.shape === "circle" ? (f.parts?.length ?? 1) : leaves(rootOf(f)).length;
      if (k > mostParts) problems.push(`figures[${i}]: ${k} parts; at most ${mostParts}`);
    });
    if (problems.length > before) return;
    // A row is scaled down to fit the width; what that leaves too small is refused below.
    const { laid } = place(s);
    s.figures.forEach((f, i) => {
      const l = laid[i]!;
      const least = smallest(f, f.shape === "circle" ? l.w / 2 : l.w, l.h);
      if (f.shape === "circle" ? least < 14 : least < 9)
        problems.push(
          `figures[${i}]: a part is too small to see; cut it into fewer or larger parts`,
        );
    });
    if (problems.length > before || !s.facts) return;
    s.facts.shares.forEach((sh, k) => {
      const got = shareOf(s.figures[sh.figure]!, sh.color);
      const [a, b = "1"] = sh.share.split("/");
      const want = sayQ(q(Number(a), Number(b)));
      if (got !== want)
        problems.push(
          `facts.shares[${k}].share: ${word(sh.color)} takes ${got} of figures[${sh.figure}], not ${sh.share}`,
        );
    });
  },
  draw(scene: Obj, pen: Pen) {
    const s = scene as unknown as FractionScene;
    const { laid, width, height } = place(s);
    const column = (s.layout ?? "row") === "column";
    s.figures.forEach((f, i) => {
      const l = laid[i]!;
      if (f.shape === "circle") {
        const r = l.w / 2;
        const c = { x: l.x + r, y: l.y + r };
        if (!f.parts) {
          pen.el("path", {
            class: "part",
            d: circlePath(c, r),
            fill: colors[f.color ?? "white"].fill,
          });
        } else {
          const sizes = f.sizes ?? f.parts.map(() => 1);
          const total = sizes.reduce((sum, v) => sum + v, 0);
          let at = 0;
          f.parts.forEach((color, j) => {
            const a0 = (at / total) * 2 * Math.PI;
            at += sizes[j]!;
            const a1 = (at / total) * 2 * Math.PI;
            pen.el("path", {
              class: "part",
              d: sectorPath(c, r, a0, a1),
              fill: colors[color as ColorName].fill,
              stroke: ink,
              "stroke-width": 2,
              "stroke-linejoin": "round",
            });
          });
        }
        pen.el("path", { d: circlePath(c, r), fill: "none", stroke: ink, "stroke-width": outline });
      } else {
        regions(rootOf(f), l.x, l.y, l.w, l.h, (points, color) => {
          pen.el("path", {
            class: "part",
            d: poly(points),
            fill: colors[color].fill,
            stroke: ink,
            "stroke-width": 2,
            "stroke-linejoin": "round",
          });
        });
        pen.el("rect", {
          x: l.x,
          y: l.y,
          width: l.w,
          height: l.h,
          fill: "none",
          stroke: ink,
          "stroke-width": outline,
          "stroke-linejoin": "round",
        });
      }
      if (!f.label) return;
      const label = pen.tongue.own(f.label);
      if (column) pen.text(margin + 10, l.y + l.h / 2, label, { size: labelSize });
      else pen.text(l.x + l.w / 2, height - margin - 14, label, { size: labelSize });
    });
    return { width, height };
  },
  describe(scene: Obj, tongue: Tongue = english) {
    const s = scene as unknown as FractionScene;
    if (tongue.lang === "ru") return describeRu(s, tongue);
    if (s.figures.length === 1) {
      const f = s.figures[0]!;
      return `${capital(sayFigure(f, s.sameSize))}${f.label ? `, labelled ${f.label}` : ""}.`;
    }
    const column = (s.layout ?? "row") === "column";
    const intro = `${s.figures.length} pictures, ${column ? "one under another, from the top" : "in a row, from the left"}.`;
    const each = s.figures.map(
      (f, i) =>
        `${f.label ? `Picture ${f.label}` : `Picture ${i + 1}`}: ${sayFigure(f, s.sameSize)}.`,
    );
    return [intro, ...each].join(" ");
  },
};
