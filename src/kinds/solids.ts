import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, type Lang, type Tongue } from "../lang.ts";
import { type Pen, textWidth } from "../pen.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems, text } from "../read.ts";
import { colorsRu, counted, type Gender, noun, plural as pluralRu } from "../ru.ts";
import { type ColorName, colorNames, colors, faint, ink, isColor, outline } from "../style.ts";
import { n, type P, poly } from "../svg.ts";
import { article } from "../words.ts";
import { mix, tones } from "./cubes.ts";

/**
 * Solids: one to five solids on a table — cubes, cuboids, cylinders, cones,
 * pyramids, prisms and spheres — in oblique projection: the front true to
 * size, depth running up and to the right at half scale. A solid stands on
 * the table, to the right of the one before, or, by `on`, in the middle of the
 * top of a cube, a cuboid or an upright cylinder, so solids stand in towers.
 * Under them, a row of panels may show the solids from the front, back, left,
 * right or top, computed from the solids, or a flat outline given by name;
 * drawn as views, coloured with their edges, or as shadows, flat and gray.
 * `viewsOnly` draws the panels alone, the solids they are computed from
 * unseen, and its words name the panels only.
 */
export const solidShapes = [
  "cube",
  "cuboid",
  "cylinder",
  "cone",
  "pyramid",
  "prism",
  "sphere",
] as const;
export type SolidShape = (typeof solidShapes)[number];
export const directions = ["front", "back", "left", "right", "top"] as const;
export type Direction = (typeof directions)[number];
export const outlines = [
  "circle",
  "square",
  "rectangle",
  "triangle",
  "semicircle",
  "oval",
  "ring",
  "rhombus",
  "trapezoid",
  "pentagon",
  "hexagon",
] as const;
export type Outline = (typeof outlines)[number];
export type Solid = {
  shape: SolidShape;
  size?: number | number[];
  sides?: number;
  lying?: boolean;
  on?: number;
  color?: ColorName;
  label?: string;
};
export type Panel = { from?: Direction; shape?: Outline; label?: string; ask?: boolean };
export type SolidsScene = {
  kind: "solids";
  solids: Solid[];
  hidden?: boolean;
  views?: Panel[];
  shadows?: boolean;
  viewsOnly?: boolean;
};

/** q is how far one unit of depth runs to the right, and up, on the page. */
export const q = Math.SQRT1_2 / 2;
const room = 640 - 2 * margin;
const biggest = 56;
const smallest = 20;
const tallest = 300;
const pad = 12;
const panelGap = 16;
const gapBelow = 30;
const line = { stroke: ink, "stroke-width": outline, "stroke-linejoin": "round" } as const;
const shadowFill = colors.gray.fill;
const outlineFill = mix(colors.gray.fill, "#ffffff", 0.55);
const defaults: Record<SolidShape, { size: number | number[]; color: ColorName }> = {
  cube: { size: 2, color: "red" },
  cuboid: { size: [3, 2, 2], color: "orange" },
  cylinder: { size: [2, 3], color: "blue" },
  cone: { size: [2, 3], color: "yellow" },
  pyramid: { size: [2, 3], color: "green" },
  prism: { size: [2, 3], color: "purple" },
  sphere: { size: 2, color: "pink" },
};
const carriers: readonly SolidShape[] = ["cube", "cuboid", "cylinder"];
const polygonNames = ["", "", "", "triangle", "square", "pentagon", "hexagon"];
const baseNames = ["", "", "", "triangular", "square", "pentagonal", "hexagonal"];
const polygonsRu = ["", "", "", "треугольник", "квадрат", "пятиугольник", "шестиугольник"];
/** The stems of the Russian adjectives of a base: "треугольн" + "ая", "ым", "ой". */
const basesRu = ["", "", "", "треугольн", "квадратн", "пятиугольн", "шестиугольн"];
/** The Russian names of a panel by its side, and the shorter captions drawn under it. */
const sidesRu: Record<Direction, string> = {
  front: "вид спереди",
  back: "вид сзади",
  left: "вид слева",
  right: "вид справа",
  top: "вид сверху",
};
const captionsRu: Record<Direction, string> = {
  front: "спереди",
  back: "сзади",
  left: "слева",
  right: "справа",
  top: "сверху",
};

/** A point of a flat drawing: a to the right, b up. */
export type Pt = { a: number; b: number };

/**
 * ngon is a regular polygon of n sides, w wide, a side flat at the bottom,
 * counterclockwise from its bottom left corner, b running from 0 up; middle is
 * the height of its centre.
 */
export function ngon(sides: number, w: number): { pts: Pt[]; middle: number } {
  const raw = Array.from({ length: sides }, (_, k) => {
    const t = -Math.PI / 2 - Math.PI / sides + (2 * Math.PI * k) / sides;
    return { a: Math.cos(t), b: Math.sin(t) };
  });
  const f = w / (Math.max(...raw.map((p) => p.a)) - Math.min(...raw.map((p) => p.a)));
  const low = Math.min(...raw.map((p) => p.b));
  const clean = (v: number) => Math.round(v * 1e9) / 1e9;
  return {
    pts: raw.map((p) => ({ a: clean(p.a * f), b: clean((p.b - low) * f) })),
    middle: clean(-low * f),
  };
}

/** The measures of a solid: the box it fills, w wide, d deep, h tall; its radius; its polygon. */
export type Measure = {
  w: number;
  d: number;
  h: number;
  r: number;
  pts: Pt[];
  middle: number;
  sides: number;
  lying: boolean;
};

function sizeOf(sol: Solid): number[] {
  const size = sol.size ?? defaults[sol.shape].size;
  return typeof size === "number" ? [size] : size;
}

function measure(sol: Solid): Measure {
  const lying = sol.lying === true;
  const [p = 1, r = 1, t = 1] = sizeOf(sol);
  const box = (w: number, d: number, h: number): Measure => ({
    w,
    d,
    h,
    r: 0,
    pts: [
      { a: -w / 2, b: 0 },
      { a: w / 2, b: 0 },
      { a: w / 2, b: d },
      { a: -w / 2, b: d },
    ],
    middle: d / 2,
    sides: 4,
    lying: false,
  });
  switch (sol.shape) {
    case "cube":
      return box(p, p, p);
    case "cuboid":
      return box(p, r, t);
    case "sphere":
      return { w: p, d: p, h: p, r: p / 2, pts: [], middle: p / 2, sides: 0, lying: false };
    case "cylinder":
    case "cone":
      return lying
        ? { w: p, d: r, h: p, r: p / 2, pts: [], middle: p / 2, sides: 0, lying }
        : { w: p, d: p, h: r, r: p / 2, pts: [], middle: p / 2, sides: 0, lying };
    default: {
      const sides = sol.sides ?? (sol.shape === "pyramid" ? 4 : 3);
      const g = ngon(sides, p);
      const depth = Math.max(...g.pts.map((v) => v.b));
      if (lying) return { w: p, d: r, h: depth, r: 0, pts: g.pts, middle: g.middle, sides, lying };
      // Upright, a polygon of an odd number of sides turns a corner to the front, so two sides show.
      const odd = sides % 2 === 1;
      const pts = odd ? g.pts.map((v) => ({ a: v.a, b: depth - v.b })).reverse() : g.pts;
      const middle = odd ? depth - g.middle : g.middle;
      return { w: p, d: depth, h: r, r: 0, pts, middle, sides, lying };
    }
  }
}

/** A solid in its place: cx the middle of its width, y0 its front, z0 its bottom. */
export type Placed = Measure & {
  i: number;
  tower: number;
  shape: SolidShape;
  color: ColorName;
  cx: number;
  y0: number;
  z0: number;
};

/** place stands each solid on the table, right of the tower before, or on the solid it names. */
export function place(s: SolidsScene): Placed[] {
  const out: Placed[] = [];
  let towers = 0;
  s.solids.forEach((sol, i) => {
    const m = measure(sol);
    const color = sol.color ?? defaults[sol.shape].color;
    const lo = sol.on === undefined ? undefined : out[sol.on - 1];
    if (lo) {
      out.push({
        ...m,
        i,
        tower: lo.tower,
        shape: sol.shape,
        color,
        cx: lo.cx,
        y0: lo.y0 + (lo.d - m.d) / 2,
        z0: lo.z0 + lo.h,
      });
      return;
    }
    // A tower stands clear of the one before it, whose depth runs to the right.
    const before = out.filter((p) => p.tower === towers - 1);
    const x0 =
      before.length === 0
        ? 0
        : Math.max(
            ...before.map((p) => p.cx + p.w / 2 + 1),
            ...before.map((p) => p.cx + p.w / 2 + q * (p.y0 + p.d) + 0.4),
          );
    out.push({ ...m, i, tower: towers, shape: sol.shape, color, cx: x0 + m.w / 2, y0: 0, z0: 0 });
    towers += 1;
  });
  return out;
}

/** corners lists where a solid reaches on the page, in units: X to the right, Y up. */
function reachOf(p: Placed): { x: number; y: number; r: number }[] {
  const cy = p.y0 + p.d / 2;
  const z1 = p.z0 + p.h;
  const at = (x: number, y: number, z: number, r = 0) => ({ x: x + q * y, y: z + q * y, r });
  switch (p.shape) {
    case "sphere":
      return [at(p.cx, cy, p.z0 + p.r, p.r)];
    case "cylinder":
      if (p.lying) return [at(p.cx, p.y0, p.z0 + p.r, p.r), at(p.cx, p.y0 + p.d, p.z0 + p.r, p.r)];
      return [-1, 1].flatMap((side) => [
        at(p.cx + side * p.r, cy, p.z0),
        at(p.cx + side * p.r, cy, z1),
        at(p.cx, cy + side * p.r, p.z0),
        at(p.cx, cy + side * p.r, z1),
      ]);
    case "cone":
      return [
        at(p.cx - p.r, cy, p.z0),
        at(p.cx + p.r, cy, p.z0),
        at(p.cx, cy - p.r, p.z0),
        at(p.cx, cy, z1),
      ];
    case "pyramid":
      return [...p.pts.map((v) => at(p.cx + v.a, p.y0 + v.b, p.z0)), at(p.cx, p.y0 + p.middle, z1)];
    default:
      if (p.lying)
        return p.pts.flatMap((v) => [
          at(p.cx + v.a, p.y0, p.z0 + v.b),
          at(p.cx + v.a, p.y0 + p.d, p.z0 + v.b),
        ]);
      return p.pts.flatMap((v) => [
        at(p.cx + v.a, p.y0 + v.b, p.z0),
        at(p.cx + v.a, p.y0 + v.b, z1),
      ]);
  }
}

// --- views -----------------------------------------------------------------------------

type Form = { type: "poly"; pts: Pt[] } | { type: "circle"; c: Pt; r: number };
/** A piece of a view: one solid as seen from a side, with its inner edges, and in words. */
type Piece = {
  i: number;
  tower: number;
  color: ColorName;
  form: Form;
  lines: [Pt, Pt][];
  dot?: Pt;
  order: number;
  /** words name the outline; detail names the edges inside it, which a shadow does not show. */
  words: Words;
  detail: Detail;
};

/** Words name an outline in English and in Russian, with the gender its Russian colour takes. */
type Words = { en: string; ru: string; g: Gender };
type Detail = { en: string; ru: string };
const none: Detail = { en: "", ru: "" };

const num = (v: number): string => {
  const r = Math.round(v * 1e6) / 1e6;
  return Number.isInteger(r) ? String(r) : `about ${Math.round(v * 10) / 10}`;
};
const numRu = (v: number): string => {
  const r = Math.round(v * 1e6) / 1e6;
  return Number.isInteger(r)
    ? String(r)
    : `около ${String(Math.round(v * 10) / 10).replace(".", ",")}`;
};
const plural = (k: number, word: string) => `${k} ${word}${k === 1 ? "" : "s"}`;

/** linesRu says lines after "с" or "разделённый", in the instrumental: "2 вертикальными линиями". */
const linesRu = (k: number, stem: string) =>
  pluralRu(k, `${k} ${stem}ой линией`, `${k} ${stem}ыми линиями`, `${k} ${stem}ыми линиями`);

/** split names the lines across a rectangle, which is masculine in Russian. */
function split(k: number, en: string, stem: string): Detail {
  return k ? { en: `, split by ${plural(k, en)}`, ru: `, разделённый ${linesRu(k, stem)}` } : none;
}

function rectWords(w: number, h: number): Words {
  return Math.abs(w - h) < 1e-6
    ? { en: `square of side ${num(w)}`, ru: `квадрат со стороной ${numRu(w)}`, g: "m" }
    : {
        en: `rectangle ${num(w)} wide and ${num(h)} high`,
        ru: `прямоугольник шириной ${numRu(w)} и высотой ${numRu(h)}`,
        g: "m",
      };
}

function ngonWords(sides: number, w: number): Words {
  if (sides === 4) return rectWords(w, w);
  if (sides === 3)
    return {
      en: `triangle with equal sides, ${num(w)} wide`,
      ru: `равносторонний треугольник шириной ${numRu(w)}`,
      g: "m",
    };
  return {
    en: `regular ${polygonNames[sides]} ${num(w)} wide`,
    ru: `правильный ${polygonsRu[sides]} шириной ${numRu(w)}`,
    g: "m",
  };
}

const circleWords = (d: number): Words => ({
  en: `circle ${num(d)} across`,
  ru: `круг диаметром ${numRu(d)}`,
  g: "m",
});

const triangleWords = (w: number, h: number): Words => ({
  en: `triangle ${num(w)} wide and ${num(h)} high`,
  ru: `треугольник шириной ${numRu(w)} и высотой ${numRu(h)}`,
  g: "m",
});

/** seen gives the corners of a counterclockwise polygon that one looking from toward sees. */
function seen(pts: readonly Pt[], toward: Pt): number[] {
  const k = pts.length;
  const facing = pts.map((p, i) => {
    const w = pts[(i + 1) % k]!;
    return (w.b - p.b) * toward.a - (w.a - p.a) * toward.b > 1e-9;
  });
  return pts.flatMap((_, i) => (facing[i] || facing[(i - 1 + k) % k] ? [i] : []));
}

const rect = (a0: number, a1: number, b0: number, b1: number): Form => ({
  type: "poly",
  pts: [
    { a: a0, b: b0 },
    { a: a1, b: b0 },
    { a: a1, b: b1 },
    { a: a0, b: b1 },
  ],
});

function pieceOf(p: Placed, dir: Direction): Piece {
  const x0 = p.cx - p.w / 2;
  const x1 = p.cx + p.w / 2;
  const y1 = p.y0 + p.d;
  const z1 = p.z0 + p.h;
  const cy = p.y0 + p.d / 2;
  const piece = (
    form: Form,
    words: Words,
    lines: [Pt, Pt][] = [],
    detail: Detail = none,
    dot?: Pt,
  ): Piece => ({
    i: p.i,
    tower: p.tower,
    color: p.color,
    form,
    lines,
    ...(dot ? { dot } : {}),
    order: dir === "top" ? z1 * 100 + p.i : p.i,
    words,
    detail,
  });
  const inside = (v: number, lo: number, hi: number) => v > lo + 1e-6 && v < hi - 1e-6;
  if (dir === "top") {
    if (p.shape === "sphere" || p.shape === "cone" || (p.shape === "cylinder" && !p.lying)) {
      const c = { a: p.cx, b: cy };
      const words = circleWords(2 * p.r);
      const dot = { en: ", with a dot in its middle", ru: ", с точкой в центре" };
      return p.shape === "cone"
        ? piece({ type: "circle", c, r: p.r }, words, [], dot, c)
        : piece({ type: "circle", c, r: p.r }, words);
    }
    if (p.lying) {
      const lines = seen(p.pts, { a: 0, b: 1 })
        .map((k) => p.cx + p.pts[k]!.a)
        .filter((a) => inside(a, x0, x1))
        .map((a): [Pt, Pt] => [
          { a, b: p.y0 },
          { a, b: y1 },
        ]);
      const detail = split(lines.length, "upright line", "вертикальн");
      return piece(rect(x0, x1, p.y0, y1), rectWords(p.w, p.d), lines, detail);
    }
    const pts = p.pts.map((v) => ({ a: p.cx + v.a, b: p.y0 + v.b }));
    if (p.shape === "cube" || p.shape === "cuboid")
      return piece({ type: "poly", pts }, rectWords(p.w, p.d));
    if (p.shape === "pyramid") {
      const apex = { a: p.cx, b: p.y0 + p.middle };
      return piece(
        { type: "poly", pts },
        ngonWords(p.sides, p.w),
        pts.map((v): [Pt, Pt] => [v, apex]),
        { en: ", with lines from its corners to its middle", ru: ", с линиями от углов к центру" },
      );
    }
    return piece({ type: "poly", pts }, ngonWords(p.sides, p.w));
  }
  const across = dir === "front" || dir === "back";
  const flip = dir === "back" || dir === "left";
  const u = (x: number, y: number) => (across ? x : y) * (flip ? -1 : 1);
  const toward = {
    front: { a: 0, b: -1 },
    back: { a: 0, b: 1 },
    right: { a: 1, b: 0 },
    left: { a: -1, b: 0 },
  }[dir];
  const [lo, hi] = [u(x0, p.y0), u(x1, y1)].sort((m, k) => m - k) as [number, number];
  const uc = u(p.cx, cy);
  switch (p.shape) {
    case "sphere":
      return piece({ type: "circle", c: { a: uc, b: p.z0 + p.r }, r: p.r }, circleWords(2 * p.r));
    case "cone":
      return piece(
        {
          type: "poly",
          pts: [
            { a: uc - p.r, b: p.z0 },
            { a: uc + p.r, b: p.z0 },
            { a: uc, b: z1 },
          ],
        },
        triangleWords(2 * p.r, p.h),
      );
    case "cylinder":
      if (p.lying && across)
        return piece({ type: "circle", c: { a: uc, b: p.z0 + p.r }, r: p.r }, circleWords(2 * p.r));
      return piece(rect(lo, hi, p.z0, z1), rectWords(hi - lo, p.h));
    case "pyramid": {
      const apex = { a: u(p.cx, p.y0 + p.middle), b: z1 };
      const lines = seen(p.pts, toward)
        .map((k) => u(p.cx + p.pts[k]!.a, p.y0 + p.pts[k]!.b))
        .filter((a) => inside(a, lo, hi))
        .map((a): [Pt, Pt] => [{ a, b: p.z0 }, apex]);
      const words = triangleWords(hi - lo, p.h);
      const k = lines.length;
      const detail = k
        ? {
            en: `, with ${plural(k, "line")} from its top corner down to its base`,
            ru: `, с ${k} ${pluralRu(k, "линией", "линиями", "линиями")} от верхней вершины вниз к основанию`,
          }
        : none;
      return piece(
        {
          type: "poly",
          pts: [{ a: lo, b: p.z0 }, { a: hi, b: p.z0 }, apex],
        },
        words,
        lines,
        detail,
      );
    }
    default: {
      if (p.lying) {
        if (across) {
          const pts = p.pts.map((v) => ({ a: u(p.cx + v.a, 0), b: p.z0 + v.b }));
          if (flip) pts.reverse();
          return piece({ type: "poly", pts }, ngonWords(p.sides, p.w));
        }
        const lines = seen(p.pts, { a: toward.a, b: 0 })
          .map((k) => p.z0 + p.pts[k]!.b)
          .filter((b) => inside(b, p.z0, z1))
          .map((b): [Pt, Pt] => [
            { a: lo, b },
            { a: hi, b },
          ]);
        const detail = split(lines.length, "level line", "горизонтальн");
        return piece(rect(lo, hi, p.z0, z1), rectWords(hi - lo, p.h), lines, detail);
      }
      const lines = seen(p.pts, toward)
        .map((k) => u(p.cx + p.pts[k]!.a, p.y0 + p.pts[k]!.b))
        .filter((a) => inside(a, lo, hi))
        .map((a): [Pt, Pt] => [
          { a, b: p.z0 },
          { a, b: z1 },
        ]);
      const detail = split(lines.length, "upright line", "вертикальн");
      return piece(rect(lo, hi, p.z0, z1), rectWords(hi - lo, p.h), lines, detail);
    }
  }
}

function viewOf(placed: readonly Placed[], dir: Direction): Piece[] {
  return placed.map((p) => pieceOf(p, dir)).sort((m, k) => m.order - k.order);
}

const round = (v: number) => Math.round(v * 1e6) / 1e6;

/**
 * viewKey names the view of a scene's solids from a side as the kind draws it: each outline, its
 * inner lines and its dot, in the order drawn and in place from the view's bottom left, colours
 * aside; two views of one key look alike.
 */
export function viewKey(s: SolidsScene, dir: Direction): string {
  const pieces = viewOf(place(s), dir);
  const { lo } = boundsOf(pieces.map((p) => p.form));
  const pt = (v: Pt) => [round(v.a - lo.a), round(v.b - lo.b)];
  return JSON.stringify(
    pieces.map((p) => [
      p.form.type === "circle" ? [pt(p.form.c), round(p.form.r)] : p.form.pts.map(pt),
      p.lines.map(([a, b]) => [pt(a), pt(b)]),
      p.dot ? pt(p.dot) : null,
    ]),
  );
}

/** outlineOf names the outline that solid i of a scene shows from a side: a square, a circle, …. */
export function outlineOf(s: SolidsScene, i: number, dir: Direction): string {
  const [first, second] = pieceOf(place(s)[i]!, dir).words.en.split(" ");
  return first === "regular" ? second! : first!;
}

function boundsOf(forms: readonly Form[]): { lo: Pt; hi: Pt } {
  const as: number[] = [];
  const bs: number[] = [];
  for (const f of forms)
    if (f.type === "circle") {
      as.push(f.c.a - f.r, f.c.a + f.r);
      bs.push(f.c.b - f.r, f.c.b + f.r);
    } else
      for (const v of f.pts) {
        as.push(v.a);
        bs.push(v.b);
      }
  return {
    lo: { a: Math.min(...as), b: Math.min(...bs) },
    hi: { a: Math.max(...as), b: Math.max(...bs) },
  };
}

/** within says whether a point lies in a form, its edge included. */
function within(f: Form, v: Pt): boolean {
  if (f.type === "circle") return Math.hypot(v.a - f.c.a, v.b - f.c.b) <= f.r + 1e-6;
  return f.pts.every((p, i) => {
    const w = f.pts[(i + 1) % f.pts.length]!;
    return (w.a - p.a) * (v.b - p.b) - (w.b - p.b) * (v.a - p.a) >= -1e-6;
  });
}

/** covers says whether one form hides all of another, seen from above. */
function covers(up: Form, low: Form): boolean {
  const edge: Pt[] =
    low.type === "circle"
      ? Array.from({ length: 48 }, (_, k) => ({
          a: low.c.a + low.r * Math.cos((k * Math.PI) / 24),
          b: low.c.b + low.r * Math.sin((k * Math.PI) / 24),
        }))
      : low.pts;
  return edge.every((v) => within(up, v));
}

/** sayView puts a view in words, tower by tower from the left of the panel. */
function sayView(
  pieces: readonly Piece[],
  dir: Direction,
  colour: boolean,
  lang: Lang = "en",
): string {
  const left = (g: readonly Piece[]) => Math.min(...g.map((p) => boundsOf([p.form]).lo.a));
  const groups = [...new Set(pieces.map((p) => p.tower))]
    .map((t) => pieces.filter((p) => p.tower === t).sort((m, k) => m.i - k.i))
    .sort((m, k) => left(m) - left(k));
  const said = groups.map((g) => {
    const shown =
      dir === "top" ? g.filter((p, k) => !g.slice(k + 1).some((up) => covers(up.form, p.form))) : g;
    // Every outline of a view is masculine in Russian, so "на нём" and "внутри него" fit each.
    const words = shown.map((p) =>
      lang === "ru"
        ? colour
          ? `${colorsRu[p.color][p.words.g]} ${p.words.ru}${p.detail.ru}`
          : p.words.ru
        : colour
          ? article(`${colors[p.color].word} ${p.words.en}${p.detail.en}`)
          : article(p.words.en),
    );
    const [on, more] =
      lang === "ru"
        ? dir === "top"
          ? ["внутри него", "а внутри него"]
          : ["на нём", "а на нём"]
        : dir === "top"
          ? ["inside it", "and inside that"]
          : ["on top of it", "and on top of that"];
    return words.map((w, k) => (k === 0 ? w : `, ${k === 1 ? on : more} ${w}`)).join("");
  });
  if (said.length === 1) return said[0]!;
  return lang === "ru"
    ? `слева направо ${said.join("; ")}`
    : `from left to right, ${said.join("; ")}`;
}

// --- outlines given by name ---------------------------------------------------------------

/** shapeOf gives an outline's size in units and its path, drawn from its bottom left at x, y. */
function shapeOf(o: Outline): {
  w: number;
  h: number;
  words: Words;
  path: (x: number, y: number, s: number) => string;
} {
  const polygon = (w: number, h: number, pts: Pt[], words: Words) => ({
    w,
    h,
    words,
    path: (x: number, y: number, s: number) =>
      poly(pts.map((v) => ({ x: x + v.a * s, y: y - v.b * s }))),
  });
  const round = (rx: number, ry: number, half: boolean, hole: number, words: Words) => ({
    w: 2 * rx,
    h: half ? ry : 2 * ry,
    words,
    path: (x: number, y: number, s: number) => {
      const [a, b] = [rx * s, ry * s];
      const cy = half ? y : y - b;
      const arc = (r1: number, r2: number) =>
        `M${n(x + rx * s - r1)} ${n(cy)}A${n(r1)} ${n(r2)} 0 1 0 ${n(x + rx * s + r1)} ${n(cy)}A${n(r1)} ${n(r2)} 0 1 0 ${n(x + rx * s - r1)} ${n(cy)}Z`;
      if (half) return `M${n(x)} ${n(y)}H${n(x + 2 * a)}A${n(a)} ${n(b)} 0 0 0 ${n(x)} ${n(y)}Z`;
      return hole > 0 ? `${arc(a, b)}${arc(hole * s, hole * s)}` : arc(a, b);
    },
  });
  switch (o) {
    case "circle":
      return round(1, 1, false, 0, circleWords(2));
    case "oval":
      return round(1.5, 1, false, 0, {
        en: "oval 3 wide and 2 high",
        ru: "овал шириной 3 и высотой 2",
        g: "m",
      });
    case "semicircle":
      return round(1, 1, true, 0, {
        en: "half circle 2 wide and 1 high",
        ru: "полукруг шириной 2 и высотой 1",
        g: "m",
      });
    case "ring":
      return round(1, 1, false, 0.5, {
        en: "ring 2 across with a hole 1 across",
        ru: "кольцо диаметром 2 с отверстием диаметром 1",
        g: "n",
      });
    case "square":
      return polygon(2, 2, square(2, 2), rectWords(2, 2));
    case "rectangle":
      return polygon(3, 2, square(3, 2), rectWords(3, 2));
    case "triangle":
      return polygon(
        2,
        2,
        [
          { a: 0, b: 0 },
          { a: 2, b: 0 },
          { a: 1, b: 2 },
        ],
        triangleWords(2, 2),
      );
    case "rhombus":
      return polygon(
        2,
        3,
        [
          { a: 1, b: 0 },
          { a: 2, b: 1.5 },
          { a: 1, b: 3 },
          { a: 0, b: 1.5 },
        ],
        { en: "rhombus 2 wide and 3 high", ru: "ромб шириной 2 и высотой 3", g: "m" },
      );
    case "trapezoid":
      return polygon(
        3,
        2,
        [
          { a: 0, b: 0 },
          { a: 3, b: 0 },
          { a: 2, b: 2 },
          { a: 1, b: 2 },
        ],
        {
          en: "trapezoid 3 wide at the bottom, 1 wide at the top and 2 high",
          ru: "трапеция шириной 3 внизу и 1 вверху, высотой 2",
          g: "f",
        },
      );
    default: {
      const g = ngon(o === "pentagon" ? 5 : 6, 2);
      const h = Math.max(...g.pts.map((v) => v.b));
      return polygon(
        2,
        h,
        g.pts.map((v) => ({ a: v.a + 1, b: v.b })),
        ngonWords(o === "pentagon" ? 5 : 6, 2),
      );
    }
  }
}

function square(w: number, h: number): Pt[] {
  return [
    { a: 0, b: 0 },
    { a: w, b: 0 },
    { a: w, b: h },
    { a: 0, b: h },
  ];
}

// --- layout --------------------------------------------------------------------------------

type PanelLay = {
  panel: Panel;
  pieces: Piece[];
  bounds: { lo: Pt; hi: Pt };
  caption: string;
  x: number;
  w: number;
};

type Layout = {
  placed: Placed[];
  s: number;
  ox: number;
  oy: number;
  left: number;
  right: number;
  panels: PanelLay[];
  py: number;
  ph: number;
  width: number;
  height: number;
  /** Which part keeps the scale below the smallest, if one does. */
  tight?: "solids" | "views";
};

function captionOf(v: Panel, tongue: Tongue): string {
  if (v.label !== undefined) return tongue.own(v.label);
  if (v.from === undefined) return "";
  return tongue.lang === "ru" ? captionsRu[v.from] : v.from;
}

function layout(sc: SolidsScene, tongue: Tongue = english): Layout {
  const placed = place(sc);
  const only = sc.viewsOnly === true;
  const reach = placed.flatMap(reachOf);
  const left = Math.min(...reach.map((c) => c.x - c.r));
  const right = Math.max(...reach.map((c) => c.x + c.r));
  const low = Math.min(0, ...reach.map((c) => c.y - c.r));
  const high = Math.max(...reach.map((c) => c.y + c.r));
  const panels = (sc.views ?? []).map((v): Omit<PanelLay, "x" | "w"> => {
    if (v.from) {
      const pieces = viewOf(placed, v.from);
      return {
        panel: v,
        pieces,
        bounds: boundsOf(pieces.map((p) => p.form)),
        caption: captionOf(v, tongue),
      };
    }
    const o = v.shape ? shapeOf(v.shape) : { w: 2, h: 2 };
    return {
      panel: v,
      pieces: [],
      bounds: { lo: { a: 0, b: 0 }, hi: { a: o.w, b: o.h } },
      caption: captionOf(v, tongue),
    };
  });
  const k = panels.length;
  const across = panels.reduce((m, p) => m + p.bounds.hi.a - p.bounds.lo.a, 0);
  const up = Math.max(0, ...panels.map((p) => p.bounds.hi.b - p.bounds.lo.b));
  const forSolids = only ? Infinity : Math.min(room / (right - left), tallest / (high - low));
  const forViews =
    k === 0 ? biggest : Math.min((room - 2 * pad * k - panelGap * (k - 1)) / across, 200 / up);
  const s = Math.min(biggest, forSolids, forViews);
  const tight = s >= smallest ? undefined : forSolids < forViews ? "solids" : "views";
  const widths = panels.map((p) =>
    Math.max(
      (p.bounds.hi.a - p.bounds.lo.a) * s + 2 * pad,
      p.caption ? textWidth(p.caption, 15) + 12 : 0,
    ),
  );
  const row = widths.reduce((m, w) => m + w, 0) + panelGap * Math.max(0, k - 1);
  const inner = only ? row : Math.max((right - left) * s, row);
  const ox = margin + (inner - (right - left) * s) / 2 - left * s;
  const oy = margin + high * s;
  const py = only ? margin : oy - low * s + gapBelow;
  const ph = up * s + 2 * pad;
  let x = margin + (inner - row) / 2;
  const laid = panels.map((p, j) => {
    const at = { ...p, x, w: widths[j]! };
    x += widths[j]! + panelGap;
    return at;
  });
  const captions = panels.some((p) => p.caption);
  const height = k === 0 ? oy - low * s + 6 + margin : py + ph + (captions ? 30 : 4) + margin;
  return {
    placed,
    s,
    ox,
    oy,
    left,
    right,
    panels: laid,
    py,
    ph,
    width: inner + 2 * margin,
    height,
    ...(tight ? { tight } : {}),
  };
}

// --- drawing -------------------------------------------------------------------------------

type Tones = Record<"top" | "front" | "right", string>;

function sideTone(t: Tones, nx: number, ny: number): string {
  const l = Math.hypot(nx, ny) || 1;
  if (nx / l > 0.5) return t.right;
  if (nx / l < -0.5) return mix(t.front, t.top, 0.5);
  return t.front;
}

function drawSolid(
  pen: Pen,
  p: Placed,
  at: (x: number, y: number, z: number) => P,
  s: number,
  hidden: boolean,
): P | undefined {
  const t = tones(p.color);
  const y1 = p.y0 + p.d;
  const z1 = p.z0 + p.h;
  const cy = p.y0 + p.d / 2;
  const face = (pts: P[], fill: string) =>
    pen.el("path", { d: poly(pts), fill, ...line, class: "face" });
  const round = (d: string, fill: string) => pen.el("path", { d, fill, ...line, class: "round" });
  // A label goes in the middle of the largest side in sight.
  let spot: P | undefined;
  let most = 0;
  const side = (pts: P[], fill: string) => {
    face(pts, fill);
    const area = Math.abs(
      pts.reduce((m, v, i) => {
        const w = pts[(i + 1) % pts.length]!;
        return m + v.x * w.y - w.x * v.y;
      }, 0) / 2,
    );
    if (area > most + 1e-6) {
      most = area;
      spot = {
        x: pts.reduce((m, v) => m + v.x, 0) / pts.length,
        y: pts.reduce((m, v) => m + v.y, 0) / pts.length,
      };
    }
  };
  const dash = (d: string) => {
    if (hidden)
      pen.el("path", {
        d,
        fill: "none",
        stroke: ink,
        "stroke-width": 1.8,
        "stroke-dasharray": "5 4",
        "stroke-linecap": "round",
        class: "hidden",
      });
  };
  const rx = p.r * s;
  const ry = q * p.r * s;
  if (p.shape === "sphere") {
    const c = at(p.cx, cy, p.z0 + p.r);
    pen.el("circle", { cx: c.x, cy: c.y, r: rx, fill: t.front, ...line, class: "round" });
    pen.el("path", {
      d: `M${n(c.x - rx)} ${n(c.y)}A${n(rx)} ${n(q * rx)} 0 0 0 ${n(c.x + rx)} ${n(c.y)}`,
      fill: "none",
      stroke: ink,
      "stroke-width": 1.5,
    });
    dash(`M${n(c.x + rx)} ${n(c.y)}A${n(rx)} ${n(q * rx)} 0 0 0 ${n(c.x - rx)} ${n(c.y)}`);
    return;
  }
  if (p.shape === "cylinder" && p.lying) {
    const f = at(p.cx, p.y0, p.z0 + p.r);
    const b = at(p.cx, y1, p.z0 + p.r);
    const m = Math.SQRT1_2 * rx;
    round(
      `M${n(f.x + m)} ${n(f.y + m)}L${n(b.x + m)} ${n(b.y + m)}A${n(rx)} ${n(rx)} 0 0 0 ${n(b.x - m)} ${n(b.y - m)}L${n(f.x - m)} ${n(f.y - m)}A${n(rx)} ${n(rx)} 0 0 0 ${n(f.x + m)} ${n(f.y + m)}Z`,
      mix(t.top, t.right, 0.5),
    );
    dash(`M${n(b.x + m)} ${n(b.y + m)}A${n(rx)} ${n(rx)} 0 0 1 ${n(b.x - m)} ${n(b.y - m)}`);
    pen.el("circle", { cx: f.x, cy: f.y, r: rx, fill: t.front, ...line, class: "round" });
    return;
  }
  if (p.shape === "cylinder") {
    const c0 = at(p.cx, cy, p.z0);
    const c1 = at(p.cx, cy, z1);
    round(
      `M${n(c1.x - rx)} ${n(c1.y)}L${n(c0.x - rx)} ${n(c0.y)}A${n(rx)} ${n(ry)} 0 0 0 ${n(c0.x + rx)} ${n(c0.y)}L${n(c1.x + rx)} ${n(c1.y)}Z`,
      t.front,
    );
    dash(`M${n(c0.x + rx)} ${n(c0.y)}A${n(rx)} ${n(ry)} 0 0 0 ${n(c0.x - rx)} ${n(c0.y)}`);
    pen.el("ellipse", { cx: c1.x, cy: c1.y, rx, ry, fill: t.top, ...line, class: "round" });
    return;
  }
  if (p.shape === "cone") {
    const c0 = at(p.cx, cy, p.z0);
    const apex = at(p.cx, cy, z1);
    const far = (c0.y - apex.y) / ry;
    const k = Math.sqrt(1 - 1 / (far * far));
    const tl = { x: c0.x - rx * k, y: c0.y - ry / far };
    const tr = { x: c0.x + rx * k, y: c0.y - ry / far };
    round(
      `M${n(apex.x)} ${n(apex.y)}L${n(tl.x)} ${n(tl.y)}A${n(rx)} ${n(ry)} 0 1 0 ${n(tr.x)} ${n(tr.y)}Z`,
      t.front,
    );
    dash(`M${n(tr.x)} ${n(tr.y)}A${n(rx)} ${n(ry)} 0 0 0 ${n(tl.x)} ${n(tl.y)}`);
    return;
  }
  const k = p.pts.length;
  if (p.shape === "pyramid") {
    const base = p.pts.map((v) => ({ x: p.cx + v.a, y: p.y0 + v.b }));
    const apex = { x: p.cx, y: p.y0 + p.middle };
    const sides = base.map((v, i) => {
      const w = base[(i + 1) % k]!;
      const [ax, ay] = [w.x - v.x, w.y - v.y];
      const [bx, by, bz] = [apex.x - v.x, apex.y - v.y, p.h];
      const [nx, ny, nz] = [ay * bz, -ax * bz, ax * by - ay * bx];
      return { v, w, nx, ny, shown: -q * nx + ny - q * nz < -1e-9 };
    });
    for (const e of sides)
      if (e.shown)
        side(
          [at(e.v.x, e.v.y, p.z0), at(e.w.x, e.w.y, p.z0), at(apex.x, apex.y, z1)],
          sideTone(t, e.nx, e.ny),
        );
    sides.forEach((e, i) => {
      if (e.shown) return;
      dash(poly([at(e.v.x, e.v.y, p.z0), at(e.w.x, e.w.y, p.z0)], false));
      if (!sides[(i - 1 + k) % k]!.shown)
        dash(poly([at(e.v.x, e.v.y, p.z0), at(apex.x, apex.y, z1)], false));
    });
    return spot;
  }
  if (p.lying) {
    const end = p.pts.map((v) => ({ x: p.cx + v.a, z: p.z0 + v.b }));
    const sides = end.map((v, i) => {
      const w = end[(i + 1) % k]!;
      const l = Math.hypot(w.x - v.x, w.z - v.z);
      const [na, nb] = [(w.z - v.z) / l, -(w.x - v.x) / l];
      return { v, w, na, nb, shown: na + nb > 1e-9 };
    });
    for (const e of sides)
      if (e.shown)
        face(
          [
            at(e.v.x, p.y0, e.v.z),
            at(e.w.x, p.y0, e.w.z),
            at(e.w.x, y1, e.w.z),
            at(e.v.x, y1, e.v.z),
          ],
          e.nb > Math.abs(e.na) ? t.top : e.na > 0 ? t.right : t.front,
        );
    face(
      end.map((v) => at(v.x, p.y0, v.z)),
      t.front,
    );
    sides.forEach((e, i) => {
      if (e.shown) return;
      dash(poly([at(e.v.x, y1, e.v.z), at(e.w.x, y1, e.w.z)], false));
      if (!sides[(i - 1 + k) % k]!.shown)
        dash(poly([at(e.v.x, p.y0, e.v.z), at(e.v.x, y1, e.v.z)], false));
    });
    return;
  }
  const base = p.pts.map((v) => ({ x: p.cx + v.a, y: p.y0 + v.b }));
  const sides = base.map((v, i) => {
    const w = base[(i + 1) % k]!;
    const l = Math.hypot(w.x - v.x, w.y - v.y);
    const [nx, ny] = [(w.y - v.y) / l, -(w.x - v.x) / l];
    return { v, w, nx, ny, shown: -q * nx + ny < -1e-9 };
  });
  for (const e of sides)
    if (e.shown)
      side(
        [
          at(e.v.x, e.v.y, p.z0),
          at(e.w.x, e.w.y, p.z0),
          at(e.w.x, e.w.y, z1),
          at(e.v.x, e.v.y, z1),
        ],
        sideTone(t, e.nx, e.ny),
      );
  face(
    base.map((v) => at(v.x, v.y, z1)),
    t.top,
  );
  sides.forEach((e, i) => {
    if (e.shown) return;
    dash(poly([at(e.v.x, e.v.y, p.z0), at(e.w.x, e.w.y, p.z0)], false));
    if (!sides[(i - 1 + k) % k]!.shown)
      dash(poly([at(e.v.x, e.v.y, p.z0), at(e.v.x, e.v.y, z1)], false));
  });
  return spot;
}

/** labelAt is where the label of a round solid or a lying prism sits: on its front, low on a cone. */
function labelAt(p: Placed, at: (x: number, y: number, z: number) => P, s: number): P {
  const cy = p.y0 + p.d / 2;
  const zm = p.z0 + p.h / 2;
  switch (p.shape) {
    case "sphere":
      return at(p.cx, cy, p.z0 + p.r);
    case "cone": {
      const c = at(p.cx, cy, p.z0);
      return { x: c.x, y: c.y + q * p.r * s * 0.4 - p.h * s * 0.3 };
    }
    case "cylinder": {
      if (p.lying) return at(p.cx, p.y0, p.z0 + p.r);
      const c = at(p.cx, cy, zm);
      return { x: c.x, y: c.y + q * p.r * s };
    }
    default:
      return p.lying ? at(p.cx, p.y0, p.z0 + p.middle) : at(p.cx, p.y0, zm);
  }
}

function tagWidth(label: string): number {
  return Math.max(24, textWidth(label, 15) + 10);
}

function tag(pen: Pen, x: number, y: number, label: string): void {
  const w = tagWidth(label);
  pen.el("rect", {
    x: x - w / 2,
    y: y - 12,
    width: w,
    height: 24,
    rx: 8,
    fill: "#ffffff",
    ...line,
    "stroke-width": 1.5,
  });
  pen.text(x, y, label, { size: 15 });
}

function drawPanel(pen: Pen, lay: Layout, pl: PanelLay, shadows: boolean): void {
  const { s, py, ph } = lay;
  const { x, w, panel } = pl;
  const cx = x + w / 2;
  if (panel.ask) {
    pen.el("rect", {
      x,
      y: py,
      width: w,
      height: ph,
      rx: 10,
      fill: "#ffffff",
      stroke: ink,
      "stroke-width": 2,
      "stroke-dasharray": "6 5",
      class: "ask",
    });
    pen.text(cx, py + ph / 2, "?", { size: 30 });
  } else {
    pen.el("rect", {
      x,
      y: py,
      width: w,
      height: ph,
      rx: 10,
      fill: "#ffffff",
      stroke: faint,
      "stroke-width": 2,
      class: "panel",
    });
    const { lo, hi } = pl.bounds;
    const left = cx - ((hi.a - lo.a) * s) / 2;
    const bottom = py + ph / 2 + ((hi.b - lo.b) * s) / 2;
    const at = (v: Pt): P => ({ x: left + (v.a - lo.a) * s, y: bottom - (v.b - lo.b) * s });
    const shape = (f: Form, values: Record<string, string | number>) => {
      if (f.type === "circle") {
        const c = at(f.c);
        pen.el("circle", { cx: c.x, cy: c.y, r: f.r * s, ...values });
      } else pen.el("path", { d: poly(f.pts.map(at)), ...values });
    };
    if (panel.shape) {
      const o = shapeOf(panel.shape);
      pen.el("path", {
        d: o.path(left, bottom, s),
        fill: shadows ? shadowFill : outlineFill,
        "fill-rule": "evenodd",
        ...line,
        class: "piece",
      });
    } else if (shadows) {
      // Outlines first, twice as wide, then the fills over them: one outline round the whole shadow.
      for (const p of pl.pieces)
        shape(p.form, {
          fill: shadowFill,
          stroke: ink,
          "stroke-width": 2 * outline,
          "stroke-linejoin": "round",
        });
      for (const p of pl.pieces) shape(p.form, { fill: shadowFill, class: "piece" });
    } else
      for (const p of pl.pieces) {
        shape(p.form, {
          fill: p.color === "white" ? "#ffffff" : mix(colors[p.color].fill, "#ffffff", 0.35),
          ...line,
          class: "piece",
        });
        for (const [a, b] of p.lines)
          pen.el("path", {
            d: poly([at(a), at(b)], false),
            stroke: ink,
            "stroke-width": 2,
            "stroke-linecap": "round",
            class: "line",
          });
        if (p.dot) {
          const c = at(p.dot);
          pen.el("circle", { cx: c.x, cy: c.y, r: 3, fill: ink });
        }
      }
  }
  if (pl.caption) pen.text(cx, py + ph + 16, pl.caption, { size: 15 });
}

// --- words ---------------------------------------------------------------------------------

function saySolid(sol: Solid, p: Placed): string {
  const [a = 1, b = 1, c = 1] = sizeOf(sol);
  const what = (() => {
    switch (sol.shape) {
      case "cube":
        return `cube with edges of ${a}`;
      case "cuboid":
        return `cuboid ${a} wide, ${b} deep and ${c} tall`;
      case "sphere":
        return `sphere ${a} across`;
      case "cylinder":
        return p.lying
          ? `cylinder ${a} across and ${b} long, lying with a round face to the front`
          : `upright cylinder ${a} across and ${b} tall`;
      case "cone":
        return `cone ${a} across and ${b} tall`;
      case "pyramid":
        return `pyramid ${b} tall on a ${baseNames[p.sides]} base ${a} wide`;
      default:
        return p.lying
          ? `${baseNames[p.sides]} prism ${b} long, lying with a ${polygonNames[p.sides]} face ${a} wide to the front`
          : `${baseNames[p.sides]} prism ${b} tall, upright on a ${polygonNames[p.sides]} face ${a} wide`;
    }
  })();
  const words = article(`${colors[p.color].word} ${what}`);
  return sol.label ? `solid ${sol.label} (${words})` : words;
}

function sayPanel(pl: PanelLay, shadows: boolean): string {
  const v = pl.panel;
  const name = v.label ? `${v.label}: ` : v.from ? `from the ${v.from}: ` : "";
  if (v.ask) return `${name}a box with a question mark`;
  const content = v.shape
    ? shadows
      ? `a shadow shaped like ${article(shapeOf(v.shape).words.en)}`
      : article(`${colors.gray.word} ${shapeOf(v.shape).words.en}`)
    : shadows
      ? `a shadow shaped like ${sayView(pl.pieces, v.from!, false)}`
      : sayView(pl.pieces, v.from!, true);
  return `${name}${content}`;
}

function saySolidRu(sol: Solid, p: Placed, tongue: Tongue): string {
  const [a = 1, b = 1, c = 1] = sizeOf(sol);
  const base = basesRu[p.sides];
  const [g, what]: [Gender, string] = (() => {
    switch (sol.shape) {
      case "cube":
        return ["m", `куб с ребром ${a}`];
      case "cuboid":
        return ["m", `прямоугольный параллелепипед шириной ${a}, глубиной ${b} и высотой ${c}`];
      case "sphere":
        return ["m", `шар диаметром ${a}`];
      case "cylinder":
        return [
          "m",
          p.lying
            ? `цилиндр диаметром ${a} и длиной ${b}, лежащий на боку, круглым основанием вперёд`
            : `вертикальный цилиндр диаметром ${a} и высотой ${b}`,
        ];
      case "cone":
        return ["m", `конус диаметром ${a} и высотой ${b}`];
      case "pyramid":
        return ["f", `пирамида высотой ${b} с ${base}ым основанием шириной ${a}`];
      default:
        return [
          "f",
          p.lying
            ? `${base}ая призма длиной ${b}, лежащая на боку, ${base}ой гранью шириной ${a} вперёд`
            : `${base}ая призма высотой ${b}, стоящая на ${base}ой грани шириной ${a}`,
        ];
    }
  })();
  const words = `${colorsRu[p.color][g]} ${what}`;
  return sol.label ? `тело ${tongue.own(sol.label)} (${words})` : words;
}

function sayPanelRu(pl: PanelLay, shadows: boolean, tongue: Tongue): string {
  const v = pl.panel;
  const name = v.label ? `${tongue.own(v.label)}: ` : v.from ? `${sidesRu[v.from]}: ` : "";
  if (v.ask) return `${name}рамка со знаком вопроса`;
  const o = v.shape ? shapeOf(v.shape).words : undefined;
  const content = o
    ? shadows
      ? `тень — ${o.ru}`
      : `${colorsRu.gray[o.g]} ${o.ru}`
    : shadows
      ? `тень — ${sayView(pl.pieces, v.from!, false, "ru")}`
      : sayView(pl.pieces, v.from!, true, "ru");
  return `${name}${content}`;
}

const pictureRu = noun("f", "картинка", "картинки", "картинок", "картинки");
const shadowRu = noun("f", "тень", "тени", "теней", "тени");

function describeRu(s: SolidsScene, tongue: Tongue): string {
  const lay = layout(s);
  const k = lay.panels.length;
  const word = s.shadows ? shadowRu : pictureRu;
  const panels = lay.panels.map((pl) => sayPanelRu(pl, s.shadows === true, tongue)).join("; ");
  if (s.viewsOnly === true) {
    const of = s.shadows ? "от тел" : k === 1 ? "с видом тел" : "с видами тел";
    return `${k === 1 ? `Одна ${word.one}` : `${counted(k, word)} в ряд`} ${of}, которые сами не нарисованы: ${panels}.`;
  }
  // Only a cube, a cuboid or a cylinder carries a solid, each masculine: "на нём" fits them all.
  const said = [...new Set(lay.placed.map((p) => p.tower))].map((t) =>
    lay.placed
      .filter((p) => p.tower === t)
      .sort((m, k) => m.z0 - k.z0)
      .map((p, k) => {
        const w = saySolidRu(s.solids[p.i]!, p, tongue);
        return k === 0 ? w : k === 1 ? `, на нём ${w}` : `, а на нём ${w}`;
      })
      .join(""),
  );
  const head = `На столе${said.length > 1 ? " слева направо" : ""}: ${said.join("; ")}.`;
  const hidden = s.hidden ? " Невидимые рёбра показаны пунктиром." : "";
  const below = k
    ? ` Ниже ${k === 1 ? `одна ${word.one}` : `в ряд ${counted(k, word)}`}: ${panels}.`
    : "";
  return `${head}${hidden}${below}`;
}

// --- the check -----------------------------------------------------------------------------

function checkSize(
  shape: SolidShape,
  lying: boolean,
  size: unknown,
  path: string,
  problems: Problems,
): void {
  const whole = (v: unknown, most: number) =>
    typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= most;
  if (shape === "cube" || shape === "sphere") {
    if (!whole(size, 5))
      problems.push(
        `${path}: must be a whole number from 1 to 5, the ${shape === "cube" ? "edge" : "width across"}`,
      );
    return;
  }
  const want =
    shape === "cuboid"
      ? "[width, depth, height]"
      : shape === "cylinder" || shape === "cone"
        ? lying
          ? "[width across, length]"
          : "[width across, height]"
        : lying
          ? "[width, length]"
          : "[width, height]";
  const k = shape === "cuboid" ? 3 : 2;
  if (!Array.isArray(size) || size.length !== k || !size.every((v) => whole(v, 6)))
    problems.push(`${path}: must be ${want}, whole numbers from 1 to 6`);
}

export const solids: Kind = {
  kind: "solids",
  members: ["kind", "solids", "hidden", "views", "shadows", "viewsOnly"],
  languages: ["en", "ru"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    const items = list(scene.solids, "solids", problems, 1, 5);
    items.forEach((sol, i) => {
      const path = `solids[${i}]`;
      if (!isObj(sol)) {
        problems.push(`${path}: must be a solid with a shape`);
        return;
      }
      only(sol, ["shape", "size", "sides", "lying", "on", "color", "label"], path, problems);
      const before = problems.length;
      const shape = oneOf(sol.shape, solidShapes, `${path}.shape`, problems);
      if (problems.length > before) return;
      if (sol.lying !== undefined) {
        if (shape !== "cylinder" && shape !== "prism")
          problems.push(`${path}.lying: only a cylinder or a prism can lie`);
        else if (sol.lying !== true) problems.push(`${path}.lying: must be true, or left out`);
      }
      if (sol.size !== undefined)
        checkSize(shape, sol.lying === true, sol.size, `${path}.size`, problems);
      if (sol.sides !== undefined) {
        if (shape !== "pyramid" && shape !== "prism")
          problems.push(`${path}.sides: only a pyramid or a prism has sides to give`);
        else int(sol.sides, `${path}.sides`, problems, 3, 6);
      }
      if (sol.color !== undefined && !isColor(sol.color))
        problems.push(`${path}.color: must be a colour: ${colorNames.join(", ")}`);
      if (sol.label !== undefined) text(sol.label, `${path}.label`, problems, 3);
      if (sol.on !== undefined) {
        if (i === 0) problems.push(`${path}.on: the first solid stands on the table`);
        else int(sol.on, `${path}.on`, problems, 1, i);
      }
    });
    if (scene.hidden !== undefined && typeof scene.hidden !== "boolean")
      problems.push("hidden: must be true or false");
    if (scene.shadows !== undefined && typeof scene.shadows !== "boolean")
      problems.push("shadows: must be true or false");
    if (scene.shadows === true && scene.views === undefined)
      problems.push("shadows: there are no views to draw as shadows; give views");
    if (scene.viewsOnly !== undefined && scene.viewsOnly !== true)
      problems.push("viewsOnly: must be true, or left out");
    if (scene.viewsOnly === true) {
      if (scene.views === undefined)
        problems.push("viewsOnly: there are no views to draw alone; give views");
      if (scene.hidden !== undefined)
        problems.push("hidden: the solids are not drawn, so neither are their hidden edges");
      items.forEach((sol, i) => {
        if (isObj(sol) && sol.label !== undefined)
          problems.push(
            `solids[${i}].label: the solids are not drawn, so neither are their labels`,
          );
      });
    }
    if (scene.views !== undefined)
      list(scene.views, "views", problems, 1, 5).forEach((v, k) => {
        const path = `views[${k}]`;
        if (!isObj(v)) {
          problems.push(`${path}: must be a view, with from or shape`);
          return;
        }
        only(v, ["from", "shape", "label", "ask"], path, problems);
        if (v.from !== undefined && v.shape !== undefined)
          problems.push(`${path}: give from or shape, not both`);
        if (v.from === undefined && v.shape === undefined && v.ask !== true)
          problems.push(
            `${path}: must give from, the side the solids are seen from, or shape, an outline by name`,
          );
        if (v.from !== undefined) oneOf(v.from, directions, `${path}.from`, problems);
        if (v.shape !== undefined) oneOf(v.shape, outlines, `${path}.shape`, problems);
        if (v.label !== undefined) text(v.label, `${path}.label`, problems, 6);
        if (v.ask !== undefined && v.ask !== true)
          problems.push(`${path}.ask: must be true, or left out`);
        if (v.ask === true && v.shape !== undefined)
          problems.push(`${path}.ask: a question mark stands for a view; leave shape out`);
      });
    if (problems.length > 0) return;
    const s = scene as unknown as SolidsScene;
    const sized = s.solids.map((sol) => measure(sol));
    s.solids.forEach((sol, i) => {
      const path = `solids[${i}]`;
      const m = sized[i]!;
      if (sol.shape === "cone" && 4 * m.h < m.w)
        problems.push(
          `${path}.size: a cone this flat cannot be drawn; make it at least a quarter as tall as it is wide`,
        );
      if (sol.on === undefined) return;
      const lo = s.solids[sol.on - 1]!;
      const below = sized[sol.on - 1]!;
      if (!carriers.includes(lo.shape) || below.lying)
        problems.push(
          `${path}.on: solid ${sol.on} is ${article(below.lying ? `lying ${lo.shape}` : lo.shape)}, with no flat top to stand on; stand it on a cube, a cuboid or an upright cylinder`,
        );
      const first = s.solids.findIndex((o) => o.on === sol.on);
      if (first < i)
        problems.push(
          `${path}.on: solid ${sol.on} already carries solid ${first + 1}; one solid stands on another`,
        );
      if (m.w > below.w + 1e-9 || m.d > below.d + 1e-9)
        problems.push(`${path}.size: wider or deeper than solid ${sol.on}, which it stands on`);
    });
    if (problems.length > 0) return;
    const towers = new Set(place(s).map((p) => p.tower)).size;
    (s.views ?? []).forEach((v, k) => {
      if ((v.from === "left" || v.from === "right") && towers > 1)
        problems.push(
          `views[${k}].from: from the ${v.from} the solids hide one another; view them from the front, back or top`,
        );
    });
    if (problems.length > 0) return;
    const lay = layout(s);
    if (lay.tight === "solids")
      problems.push("solids: too big to draw together; use fewer or smaller solids");
    if (lay.tight === "views")
      problems.push("views: too wide for one row; use fewer views or smaller solids");
    if (lay.width > 640 + 1e-9)
      problems.push("views: too wide for one row; use fewer views or shorter labels");
    lay.placed.forEach((p) => {
      const label = s.solids[p.i]!.label;
      if (label === undefined) return;
      const room_ =
        Math.min(p.w, p.h) * lay.s * (p.shape === "cone" || p.shape === "pyramid" ? 0.55 : 0.85);
      if (room_ < tagWidth(label) || Math.min(p.w, p.h) * lay.s < 34)
        problems.push(
          `solids[${p.i}].label: the solid is too small for its label; make it bigger or the label shorter`,
        );
    });
  },
  draw(scene: Obj, pen: Pen) {
    const s = scene as unknown as SolidsScene;
    const lay = layout(s, pen.tongue);
    if (s.viewsOnly === true) {
      for (const pl of lay.panels) drawPanel(pen, lay, pl, s.shadows === true);
      return { width: lay.width, height: lay.height };
    }
    const at = (x: number, y: number, z: number): P => ({
      x: lay.ox + lay.s * (x + q * y),
      y: lay.oy - lay.s * (z + q * y),
    });
    pen.el("path", {
      d: `M${n(lay.ox + lay.left * lay.s - 10)} ${n(lay.oy + 2)}H${n(lay.ox + lay.right * lay.s + 10)}`,
      stroke: faint,
      "stroke-width": 3,
      "stroke-linecap": "round",
    });
    const order = [...lay.placed].sort((m, k) => m.tower - k.tower || m.z0 - k.z0);
    const spots = new Map<number, P | undefined>();
    for (const p of order) spots.set(p.i, drawSolid(pen, p, at, lay.s, s.hidden === true));
    for (const p of lay.placed) {
      const label = s.solids[p.i]!.label;
      if (label === undefined) continue;
      const c = spots.get(p.i) ?? labelAt(p, at, lay.s);
      tag(pen, c.x, c.y, pen.tongue.own(label));
    }
    for (const pl of lay.panels) drawPanel(pen, lay, pl, s.shadows === true);
    return { width: lay.width, height: lay.height };
  },
  describe(scene: Obj, tongue: Tongue = english) {
    const s = scene as unknown as SolidsScene;
    if (tongue.lang === "ru") return describeRu(s, tongue);
    const lay = layout(s);
    const towers = [...new Set(lay.placed.map((p) => p.tower))].map((t) =>
      lay.placed.filter((p) => p.tower === t).sort((m, k) => m.z0 - k.z0),
    );
    const said = towers.map((g) =>
      g
        .map((p, k) => {
          const w = saySolid(s.solids[p.i]!, p);
          return k === 0 ? w : k === 1 ? ` with ${w} on top` : `, and ${w} on top of that`;
        })
        .join(""),
    );
    const k = lay.panels.length;
    const noun = s.shadows ? "shadow" : "picture";
    if (s.viewsOnly === true)
      return `${k === 1 ? `One ${noun}` : `${k} ${noun}s in a row`} of solids that are not drawn: ${lay.panels
        .map((pl) => sayPanel(pl, s.shadows === true))
        .join("; ")}.`;
    const head = `On a table${said.length > 1 ? ", from left to right" : ""}: ${said.join("; ")}.`;
    const hidden = s.hidden ? " Hidden edges are drawn dashed." : "";
    const panels = k
      ? ` Below, ${k === 1 ? `one ${s.shadows ? "shadow" : "picture"}` : `${k} ${s.shadows ? "shadows" : "pictures"} in a row`}: ${lay.panels
          .map((pl) => sayPanel(pl, s.shadows === true))
          .join("; ")}.`
      : "";
    return `${head}${hidden}${panels}`;
  },
};
