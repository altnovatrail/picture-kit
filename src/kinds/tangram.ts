import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, type Tongue } from "../lang.ts";
import { numbersIn } from "../numbers.ts";
import type { Pen } from "../pen.ts";
import { isObj, list, type Obj, oneOf, only, type Problems, text } from "../read.ts";
import { colorsRu, counted, type Gender, noun, ordinalRu, plural } from "../ru.ts";
import { type ColorName, colorNames, colors, ink, isColor, outline } from "../style.ts";
import { type P, poly } from "../svg.ts";
import { article } from "../words.ts";

/**
 * Tangram: a figure laid from the pieces of a tangram — two large triangles,
 * a medium one, two small ones, a square and a parallelogram, all cut from one
 * square — or from a free set of such pieces and of rectangles and
 * trapezoids; and pieces apart, in a row below it, such as the options of a
 * question. The unit is the side of the square piece: a small triangle has
 * legs of 1, a medium one legs of √2 (1.414), a large one legs of 2; the
 * parallelogram has sides of 1 and √2, a rectangle is 2 by 1, a trapezoid has
 * sides of 1 and 3 and is 1 high.
 *
 * A piece has a pose: turn, clockwise in steps of 45 degrees, after flip, a
 * mirror image from left to right; and, in the figure, at: the top-left corner
 * of the box round it, in units. Upright, a triangle has its right angle at
 * the bottom left, the parallelogram its sides of 1 at the top and the bottom
 * and leans to the right, a trapezoid its long side at the bottom. A piece of
 * the figure may be missing: its place is left empty with a "?". The figure
 * is drawn piece by piece, or as a silhouette in one colour, its pieces not
 * shown. The check proves that the pieces of the figure hold together and
 * nowhere overlap.
 */
export const pieceNames = [
  "large triangle",
  "medium triangle",
  "small triangle",
  "square",
  "parallelogram",
  "rectangle",
  "trapezoid",
] as const;
export type PieceName = (typeof pieceNames)[number];
export const sets = ["tangram", "free"] as const;
export const looks = ["pieces", "silhouette"] as const;
export const turns = [0, 45, 90, 135, 180, 225, 270, 315] as const;

export type Placed = {
  piece: PieceName;
  at: [number, number];
  turn?: number;
  flip?: boolean;
  color?: ColorName;
  missing?: boolean;
};
export type Apart = {
  piece: PieceName;
  turn?: number;
  flip?: boolean;
  color?: ColorName;
  label?: string;
};
export type TangramScene = {
  kind: "tangram";
  set?: (typeof sets)[number];
  pieces?: Placed[];
  apart?: Apart[];
  look?: (typeof looks)[number];
  color?: ColorName;
  name?: string;
};

const r2 = Math.SQRT2;
/** The corners of each piece upright, clockwise on the screen, in units. */
const outlines: Record<PieceName, P[]> = {
  "large triangle": [
    { x: 0, y: 0 },
    { x: 2, y: 2 },
    { x: 0, y: 2 },
  ],
  "medium triangle": [
    { x: 0, y: 0 },
    { x: r2, y: r2 },
    { x: 0, y: r2 },
  ],
  "small triangle": [
    { x: 0, y: 0 },
    { x: 1, y: 1 },
    { x: 0, y: 1 },
  ],
  square: [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 1, y: 1 },
    { x: 0, y: 1 },
  ],
  parallelogram: [
    { x: 1, y: 0 },
    { x: 2, y: 0 },
    { x: 1, y: 1 },
    { x: 0, y: 1 },
  ],
  rectangle: [
    { x: 0, y: 0 },
    { x: 2, y: 0 },
    { x: 2, y: 1 },
    { x: 0, y: 1 },
  ],
  trapezoid: [
    { x: 1, y: 0 },
    { x: 2, y: 0 },
    { x: 3, y: 1 },
    { x: 0, y: 1 },
  ],
};
const tangramSet: Partial<Record<PieceName, number>> = {
  "large triangle": 2,
  "medium triangle": 1,
  "small triangle": 2,
  square: 1,
  parallelogram: 1,
};
/** The colours of a classic set, by piece and by how many of it came before. */
const classic: Record<PieceName, ColorName[]> = {
  "large triangle": ["red", "blue"],
  "medium triangle": ["purple"],
  "small triangle": ["green", "orange"],
  square: ["yellow"],
  parallelogram: ["pink"],
  rectangle: ["brown"],
  trapezoid: ["gray"],
};

const most = { pieces: 12, apart: 8, extent: 12 };
const biggest = 52;
const smallest = 26;
const room = 640 - 2 * margin - 2 * outline;
const tallest = 400;
const gapApart = 28;
const labelRow = 30;
/** Lengths, in units, below which two corners are the same and an overlap is none. */
const near = 0.02;
const tiny = 0.004;

const cosines = [1, Math.SQRT1_2, 0, -Math.SQRT1_2, -1, -Math.SQRT1_2, 0, Math.SQRT1_2];

/** posed turns and flips a piece, its box's top-left corner at 0, 0. */
function posed(piece: PieceName, turn = 0, flip = false): P[] {
  const k = (((turn / 45) % 8) + 8) % 8;
  const cos = cosines[k]!;
  const sin = cosines[(k + 6) % 8]!;
  const pts = outlines[piece].map((p) => {
    const x = flip ? -p.x : p.x;
    return { x: x * cos - p.y * sin, y: x * sin + p.y * cos };
  });
  // A mirror image runs the other way round; reversed, it runs clockwise again.
  if (flip) pts.reverse();
  const x0 = Math.min(...pts.map((p) => p.x));
  const y0 = Math.min(...pts.map((p) => p.y));
  return pts.map((p) => ({ x: p.x - x0, y: p.y - y0 }));
}

function placed(p: Placed): P[] {
  return posed(p.piece, p.turn, p.flip).map((q) => ({ x: q.x + p.at[0], y: q.y + p.at[1] }));
}

type Box = { x0: number; y0: number; x1: number; y1: number };

function boxOf(points: readonly P[]): Box {
  return {
    x0: Math.min(...points.map((p) => p.x)),
    y0: Math.min(...points.map((p) => p.y)),
    x1: Math.max(...points.map((p) => p.x)),
    y1: Math.max(...points.map((p) => p.y)),
  };
}

function area(points: readonly P[]): number {
  let sum = 0;
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length]!;
    sum += p.x * q.y - q.x * p.y;
  });
  return Math.abs(sum) / 2;
}

/** overlap is the area two convex pieces share, by clipping one with each side of the other. */
function overlap(a: readonly P[], b: readonly P[]): number {
  let out: P[] = [...a];
  for (let i = 0; i < b.length && out.length > 0; i++) {
    const p = b[i]!;
    const q = b[(i + 1) % b.length]!;
    const side = (s: P) => (q.x - p.x) * (s.y - p.y) - (q.y - p.y) * (s.x - p.x);
    const next: P[] = [];
    out.forEach((s, j) => {
      const e = out[(j + 1) % out.length]!;
      const ds = side(s);
      const de = side(e);
      if (ds >= 0) next.push(s);
      if (ds >= 0 !== de >= 0) {
        const t = ds / (ds - de);
        next.push({ x: s.x + t * (e.x - s.x), y: s.y + t * (e.y - s.y) });
      }
    });
    out = next;
  }
  return out.length < 3 ? 0 : area(out);
}

function distanceTo(p: P, a: P, b: P): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}

/** touch tells whether two pieces meet, along a side or at a corner. */
function touch(a: readonly P[], b: readonly P[]): boolean {
  const meets = (ps: readonly P[], qs: readonly P[]) =>
    ps.some((p) => qs.some((q, i) => distanceTo(p, q, qs[(i + 1) % qs.length]!) < near));
  return meets(a, b) || meets(b, a);
}

/**
 * outlineOf is the outer outline of pieces laid side by side: every side of
 * every piece, less the stretches another piece's side runs along.
 */
function outlineOf(pieces: readonly P[][]): [P, P][] {
  const out: [P, P][] = [];
  pieces.forEach((piece, i) => {
    piece.forEach((a, k) => {
      const b = piece[(k + 1) % piece.length]!;
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      const u = { x: (b.x - a.x) / len, y: (b.y - a.y) / len };
      let left: [number, number][] = [[0, len]];
      pieces.forEach((other, j) => {
        if (j === i) return;
        other.forEach((c, m) => {
          const d = other[(m + 1) % other.length]!;
          const off = (p: P) => Math.abs((p.x - a.x) * u.y - (p.y - a.y) * u.x);
          if (off(c) > near || off(d) > near) return;
          const tc = (c.x - a.x) * u.x + (c.y - a.y) * u.y;
          const td = (d.x - a.x) * u.x + (d.y - a.y) * u.y;
          const lo = Math.min(tc, td);
          const hi = Math.max(tc, td);
          left = left.flatMap(([s, e]) => {
            if (hi <= s + near || lo >= e - near) return [[s, e] as [number, number]];
            const keep: [number, number][] = [];
            if (lo > s + near) keep.push([s, lo]);
            if (hi < e - near) keep.push([hi, e]);
            return keep;
          });
        });
      });
      for (const [s, e] of left)
        out.push([
          { x: a.x + u.x * s, y: a.y + u.y * s },
          { x: a.x + u.x * e, y: a.y + u.y * e },
        ]);
    });
  });
  return out;
}

/** inCircle is the centre and radius of the largest circle in a piece, for its "?". */
function inCircle(points: readonly P[]): { c: P; r: number } {
  if (points.length === 3) {
    const [a, b, c] = points as [P, P, P];
    const la = Math.hypot(b.x - c.x, b.y - c.y);
    const lb = Math.hypot(a.x - c.x, a.y - c.y);
    const lc = Math.hypot(a.x - b.x, a.y - b.y);
    const s = la + lb + lc;
    return {
      c: { x: (la * a.x + lb * b.x + lc * c.x) / s, y: (la * a.y + lb * b.y + lc * c.y) / s },
      r: (2 * area(points)) / s,
    };
  }
  const c = {
    x: points.reduce((sum, p) => sum + p.x, 0) / points.length,
    y: points.reduce((sum, p) => sum + p.y, 0) / points.length,
  };
  const r = Math.min(...points.map((p, i) => distanceTo(c, p, points[(i + 1) % points.length]!)));
  return { c, r };
}

/** colorsOf gives each piece its colour: its own, or the next of the classic set. */
function colorsOf(pieces: readonly (Placed | Apart)[], fallback?: ColorName): ColorName[] {
  const used: Partial<Record<PieceName, number>> = {};
  return pieces.map((p) => {
    if (p.color) return p.color;
    if (fallback) return fallback;
    const k = used[p.piece] ?? 0;
    used[p.piece] = k + 1;
    const list_ = classic[p.piece];
    return list_[k % list_.length]!;
  });
}

type Layout = {
  s: number;
  figure?: { box: Box; x: number; y: number };
  apart: { pts: P[]; x: number; w: number }[];
  apartY: number;
  apartH: number;
  width: number;
  height: number;
};

function layoutOf(scene: TangramScene): Layout {
  const figurePts = (scene.pieces ?? []).flatMap(placed);
  const figBox = figurePts.length > 0 ? boxOf(figurePts) : undefined;
  const shapes = (scene.apart ?? []).map((p) => posed(p.piece, p.turn, p.flip));
  const boxes = shapes.map(boxOf);
  const apartUnits = boxes.reduce((sum, b) => sum + b.x1, 0);
  const apartGaps = Math.max(0, shapes.length - 1) * gapApart;
  const apartHigh = Math.max(0, ...boxes.map((b) => b.y1));
  const figW = figBox ? figBox.x1 - figBox.x0 : 0;
  const figH = figBox ? figBox.y1 - figBox.y0 : 0;
  const labelled = (scene.apart ?? []).some((p) => p.label !== undefined);
  const fixed = (figBox && shapes.length > 0 ? 30 : 0) + (labelled ? labelRow : 0);
  const s = Math.min(
    biggest,
    figW > 0 ? room / figW : biggest,
    apartUnits > 0 ? (room - apartGaps) / apartUnits : biggest,
    (tallest - fixed) / (figH + apartHigh),
  );
  const inner = Math.max(figW * s, apartUnits * s + apartGaps);
  const left = margin + outline;
  let y = margin + outline;
  const out: Layout = {
    s,
    apart: [],
    apartY: 0,
    apartH: apartHigh * s,
    width: inner + 2 * left,
    height: 0,
  };
  if (figBox) {
    out.figure = { box: figBox, x: left + (inner - figW * s) / 2, y };
    y += figH * s + (shapes.length > 0 ? 30 : 0);
  }
  let x = left + (inner - apartUnits * s - apartGaps) / 2;
  shapes.forEach((pts, i) => {
    const b = boxes[i]!;
    out.apart.push({ pts, x, w: b.x1 * s });
    x += b.x1 * s + gapApart;
  });
  out.apartY = y;
  if (shapes.length > 0) y += apartHigh * s + (labelled ? labelRow : 0);
  out.height = y + outline + margin;
  return out;
}

// Words.

const waysOf = [
  "up",
  "up and right",
  "right",
  "down and right",
  "down",
  "down and left",
  "left",
  "up and left",
];

function directionWords(v: P): string {
  const angle = Math.atan2(v.x, -v.y);
  const k = ((Math.round(angle / (Math.PI / 4)) % 8) + 8) % 8;
  return waysOf[k]!;
}

/** lineWords says which way a side runs: across, up and down, or aslant. */
function lineWords(v: P): string {
  const w = directionWords(v);
  if (w === "left" || w === "right") return "level";
  if (w === "up" || w === "down") return "upright";
  return w === "up and right" || w === "down and left"
    ? "slanting up to the right"
    : "slanting down to the right";
}

/** sides lists a piece's sides as vectors, with their lengths. */
function sides(pts: readonly P[]): { v: P; len: number; at: number }[] {
  return pts.map((p, i) => {
    const q = pts[(i + 1) % pts.length]!;
    const v = { x: q.x - p.x, y: q.y - p.y };
    return { v, len: Math.hypot(v.x, v.y), at: i };
  });
}

const cornerWords: Record<string, string> = {
  "up and right": "top right",
  "down and right": "bottom right",
  "down and left": "bottom left",
  "up and left": "top left",
};

/**
 * Pose is how a piece lies, in the words of the English: the way a triangle's right angle points,
 * whether a square stands on a side, the way the sides of the others run.
 */
type Pose =
  | { right: string }
  | { square: "side" | "corner" }
  | { long: string }
  | { facing: string }
  | { short: string; long: string };

/** poseOf finds how a piece lies, so that its pose can be drawn again from the words. */
function poseOf(name: PieceName, pts: readonly P[]): Pose {
  const all = sides(pts);
  const longest = all.reduce((a, b) => (b.len > a.len + near ? b : a), all[0]!);
  const centre = {
    x: pts.reduce((sum, p) => sum + p.x, 0) / pts.length,
    y: pts.reduce((sum, p) => sum + p.y, 0) / pts.length,
  };
  if (name.endsWith("triangle")) {
    // The right angle faces away from the long side, from its middle.
    const a = pts[longest.at]!;
    const right = pts[(longest.at + 2) % 3]!;
    const way = directionWords({
      x: right.x - (a.x + longest.v.x / 2),
      y: right.y - (a.y + longest.v.y / 2),
    });
    return { right: way };
  }
  if (name === "square")
    return {
      square:
        lineWords(all[0]!.v) === "level" || lineWords(all[0]!.v) === "upright" ? "side" : "corner",
    };
  if (name === "rectangle") return { long: lineWords(longest.v) };
  if (name === "trapezoid") {
    const a = pts[longest.at]!;
    const mid = { x: a.x + longest.v.x / 2, y: a.y + longest.v.y / 2 };
    return { facing: directionWords({ x: mid.x - centre.x, y: mid.y - centre.y }) };
  }
  // A parallelogram: the ways its sides of 1 and of √2 run tell its pose, and which of its mirror images it is.
  const short = all.find((side) => side.len < longest.len - near)!;
  return { short: lineWords(short.v), long: lineWords(longest.v) };
}

/** poseWords says how a piece lies. */
function poseWords(name: PieceName, pts: readonly P[]): string {
  const pose = poseOf(name, pts);
  if ("right" in pose)
    return cornerWords[pose.right]
      ? `its right angle at the ${cornerWords[pose.right]}`
      : `its right angle pointing ${pose.right}`;
  if ("square" in pose) return `standing on a ${pose.square}`;
  if ("facing" in pose) return `its long side facing ${pose.facing}`;
  if ("short" in pose) return `its short sides ${pose.short} and its long sides ${pose.long}`;
  return `its long sides ${pose.long}`;
}

/** placeOf finds where a piece lies in the figure: across, "left" or "right", and down, "top" or "bottom", or neither. */
function placeOf(pts: readonly P[], box: Box): { across: string; down: string } {
  const c = {
    x: pts.reduce((s, p) => s + p.x, 0) / pts.length,
    y: pts.reduce((s, p) => s + p.y, 0) / pts.length,
  };
  const x = box.x1 > box.x0 ? (c.x - box.x0) / (box.x1 - box.x0) : 0.5;
  const y = box.y1 > box.y0 ? (c.y - box.y0) / (box.y1 - box.y0) : 0.5;
  const across = x < 0.36 ? "left" : x > 0.64 ? "right" : "";
  const down = y < 0.36 ? "top" : y > 0.64 ? "bottom" : "";
  return { across, down };
}

function placeWords(pts: readonly P[], box: Box): string {
  const { across, down } = placeOf(pts, box);
  if (!across && !down) return "in the middle";
  if (!across) return `at the ${down}`;
  if (!down) return `on the ${across}`;
  return `at the ${down} ${across}`;
}

function number(v: number): string {
  return String(Math.round(v * 100) / 100);
}

// Words in Russian.

/** The pieces in Russian. */
const piecesRu: Readonly<Record<PieceName, { g: Gender; word: string }>> = {
  "large triangle": { g: "m", word: "большой треугольник" },
  "medium triangle": { g: "m", word: "средний треугольник" },
  "small triangle": { g: "m", word: "маленький треугольник" },
  square: { g: "m", word: "квадрат" },
  parallelogram: { g: "m", word: "параллелограмм" },
  rectangle: { g: "m", word: "прямоугольник" },
  trapezoid: { g: "f", word: "трапеция" },
};

/** The ways of waysOf in Russian. */
const waysRu: Readonly<Record<string, string>> = {
  up: "вверх",
  "up and right": "вверх и вправо",
  right: "вправо",
  "down and right": "вниз и вправо",
  down: "вниз",
  "down and left": "вниз и влево",
  left: "влево",
  "up and left": "вверх и влево",
};

/** The ways a side runs, of lineWords, in Russian: the sides are said in the plural. */
const linesRu: Readonly<Record<string, string>> = {
  level: "горизонтальные",
  upright: "вертикальные",
  "slanting up to the right": "идут наискосок вверх направо",
  "slanting down to the right": "идут наискосок вниз направо",
};

const acrossRu: Readonly<Record<string, string>> = { left: "слева", right: "справа" };
const downRu: Readonly<Record<string, string>> = { top: "вверху", bottom: "внизу" };

const partRu = noun("f", "часть", "части", "частей", "части");

/** numberRu writes a number as Russian does, with a decimal comma: "1,41". */
const numberRu = (v: number) => numbersIn(number(v), "ru");

/** pieceRu names a piece with its colour: "красный большой треугольник". */
function pieceRu(name: PieceName, color: ColorName): string {
  const p = piecesRu[name];
  return `${colorsRu[color][p.g]} ${p.word}`;
}

function poseWordsRu(name: PieceName, pts: readonly P[]): string {
  const pose = poseOf(name, pts);
  const its = piecesRu[name].g === "f" ? "её" : "его";
  if ("right" in pose) {
    const corner = pose.right.split(" and ");
    return corner.length === 2
      ? `${its} прямой угол ${downRu[corner[0] === "up" ? "top" : "bottom"]} ${acrossRu[corner[1]!]}`
      : `${its} прямой угол смотрит ${waysRu[pose.right]}`;
  }
  if ("square" in pose) return pose.square === "side" ? "стоит на стороне" : "стоит на углу";
  if ("facing" in pose) return `${its} длинная сторона обращена ${waysRu[pose.facing]}`;
  if ("short" in pose)
    return `${its} короткие стороны ${linesRu[pose.short]}, а длинные ${linesRu[pose.long]}`;
  return `${its} длинные стороны ${linesRu[pose.long]}`;
}

function placeWordsRu(pts: readonly P[], box: Box): string {
  const { across, down } = placeOf(pts, box);
  if (!across && !down) return "в середине";
  return [downRu[down], acrossRu[across]].filter(Boolean).join(" ");
}

/** cornersRu lists corners as cornersFrom does, each point as Russian writes it: "(1,41; 2)". */
function cornersRu(pts: readonly P[], box: Box): string {
  return cornersFrom(pts, box, (x, y) => `(${numberRu(x)}; ${numberRu(y)})`);
}

/** The words of a figure's coordinates in Russian. */
const countedFromRu =
  "координаты углов отсчитываются от левого верхнего края фигуры, x — вправо, y — вниз";

function describeRu(typed: TangramScene, tongue: Tongue): string {
  const pieces = typed.pieces ?? [];
  const set = typed.set ?? "tangram";
  const out: string[] = [];
  if (pieces.length > 0) {
    const shapes = pieces.map(placed);
    const box = boxOf(shapes.flat());
    const name = typed.name ? `фигура «${tongue.own(typed.name)}»` : "фигура";
    const of = (k: number) => `${k} ${plural(k, "части", "частей", "частей")}`;
    const from =
      set === "tangram"
        ? pieces.length === 7
          ? "из всех 7 частей танграма"
          : `из ${pieces.length} из 7 частей танграма`
        : `из ${of(pieces.length)}`;
    const size = `ширина ${numberRu(box.x1 - box.x0)}, высота ${numberRu(box.y1 - box.y0)} (за единицу взята сторона квадрата)`;
    if ((typed.look ?? "pieces") === "silhouette") {
      const loops = chain(outlineOf(shapes));
      const outer = loops.filter((loop) => !loop.hole).map((loop) => cornersRu(loop.corners, box));
      const holes = loops.filter((loop) => loop.hole).map((loop) => cornersRu(loop.corners, box));
      const each = (all: string[]) =>
        all.map((c, i) => `${ordinalRu(i + 1, "f")} с углами ${c}`).join("; ");
      const parts =
        outer.length === 1
          ? `Его контур проходит через углы ${outer[0]}`
          : `Он состоит из ${outer.length} фигур, которые касаются друг друга только точками: ${each(outer)}`;
      const gaps =
        holes.length === 0
          ? ""
          : holes.length === 1
            ? `; внутри остаётся дырка с углами ${holes[0]}`
            : `; внутри остаются ${counted(holes.length, hole)}: ${each(holes)}`;
      out.push(
        `Силуэт ${typed.name ? `фигуры «${tongue.own(typed.name)}»` : "фигуры"}, весь ${colorsRu[typed.color ?? "black"].m}, выложенной ${from}; части не видны; ${size}. ${parts}${gaps}; ${countedFromRu}.`,
      );
    } else {
      const fills = colorsOf(pieces);
      const shown = pieces
        .map((p, i) => ({ p, i }))
        .filter(({ p }) => !p.missing)
        .map(
          ({ p, i }) =>
            `${pieceRu(p.piece, fills[i]!)} ${placeWordsRu(shapes[i]!, box)}, ${poseWordsRu(p.piece, shapes[i]!)}`,
        );
      const gaps = pieces
        .map((p, i) => ({ p, i }))
        .filter(({ p }) => p.missing)
        .map(({ i }) => `${placeWordsRu(shapes[i]!, box)}, с углами ${cornersRu(shapes[i]!, box)}`);
      out.push(
        `${cap(name)}, выложенная ${from}: ${size}; нарисована по частям: ${shown.join("; ")}.${
          gaps.length > 0
            ? ` ${gaps.length === 1 ? "Одной части не хватает: её место пустое, в нём знак вопроса," : `Не хватает ${of(gaps.length)}: их места пустые, в каждом знак вопроса,`} ${gaps.join("; ")}; ${countedFromRu}.`
            : ""
        }`,
      );
    }
  }
  const apart = typed.apart ?? [];
  if (apart.length > 0) {
    const fills = colorsOf(apart, "gray");
    const items = apart.map((p, i) => {
      const pts = posed(p.piece, p.turn, p.flip);
      const what = `${pieceRu(p.piece, fills[i]!)}, ${poseWordsRu(p.piece, pts)}`;
      return p.label !== undefined ? `${p.label}: ${what}` : what;
    });
    out.push(
      `${pieces.length > 0 ? "Ниже отдельно" : "Отдельно"} ${counted(apart.length, partRu)}, слева направо: ${items.join("; ")}.`,
    );
  }
  return out.join(" ");
}

// Checking.

function checkPose(p: Obj, path: string, problems: Problems): void {
  oneOf(p.piece, pieceNames, `${path}.piece`, problems);
  if (p.turn !== undefined && !(turns as readonly unknown[]).includes(p.turn))
    problems.push(`${path}.turn: must be one of ${turns.join(", ")}, clockwise`);
  if (p.flip !== undefined && typeof p.flip !== "boolean")
    problems.push(`${path}.flip: must be true or false`);
  if (p.color !== undefined && !isColor(p.color))
    problems.push(`${path}.color: must be a colour: ${colorNames.join(", ")}`);
}

export const tangram: Kind = {
  kind: "tangram",
  languages: ["en", "ru"],
  members: ["kind", "set", "pieces", "apart", "look", "color", "name"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    const set = scene.set === undefined ? "tangram" : oneOf(scene.set, sets, "set", problems);
    const look = scene.look === undefined ? "pieces" : oneOf(scene.look, looks, "look", problems);
    if (scene.color !== undefined && !isColor(scene.color))
      problems.push(`color: must be a colour: ${colorNames.join(", ")}`);
    if (scene.name !== undefined) text(scene.name, "name", problems, 16);
    const figure =
      scene.pieces === undefined ? [] : list(scene.pieces, "pieces", problems, 0, most.pieces);
    const apart =
      scene.apart === undefined ? [] : list(scene.apart, "apart", problems, 0, most.apart);
    if (figure.length === 0 && apart.length === 0)
      problems.push("pieces: give the pieces of a figure, or pieces apart, or both");
    figure.forEach((p, i) => {
      const path = `pieces[${i}]`;
      if (!isObj(p)) {
        problems.push(`${path}: must be a piece: piece and at`);
        return;
      }
      only(p, ["piece", "at", "turn", "flip", "color", "missing"], path, problems);
      checkPose(p, path, problems);
      if (
        !Array.isArray(p.at) ||
        p.at.length !== 2 ||
        !p.at.every(
          (v) => typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= most.extent,
        )
      )
        problems.push(
          `${path}.at: must be [x, y], the top-left corner of the box round the piece, in units from 0 to ${most.extent}`,
        );
      if (p.missing !== undefined && p.missing !== true)
        problems.push(`${path}.missing: must be true`);
      if (p.missing === true && look === "silhouette")
        problems.push(`${path}.missing: a silhouette shows no pieces, so none is missing`);
    });
    apart.forEach((p, i) => {
      const path = `apart[${i}]`;
      if (!isObj(p)) {
        problems.push(`${path}: must be a piece`);
        return;
      }
      only(p, ["piece", "turn", "flip", "color", "label"], path, problems);
      checkPose(p, path, problems);
      if (p.label !== undefined) text(p.label, `${path}.label`, problems, 2);
    });
    if (problems.length > 0) return;
    const typed = scene as unknown as TangramScene;
    const pieces = typed.pieces ?? [];
    if (set === "tangram") {
      for (const [where, group] of [
        ["pieces", pieces],
        ["apart", typed.apart ?? []],
      ] as const) {
        const counts: Partial<Record<PieceName, number>> = {};
        group.forEach((p, i) => {
          const allowed = tangramSet[p.piece];
          if (allowed === undefined) {
            problems.push(
              `${where}[${i}].piece: a tangram has no ${p.piece}; use set "free" for other pieces`,
            );
            return;
          }
          counts[p.piece] = (counts[p.piece] ?? 0) + 1;
          if (where === "pieces" && counts[p.piece]! > allowed)
            problems.push(
              `${where}[${i}].piece: a tangram has ${allowed === 1 ? "one" : "two"} ${p.piece}${allowed === 1 ? "" : "s"}, and the figure uses more`,
            );
        });
      }
    }
    const shapes = pieces.map(placed);
    shapes.forEach((a, i) => {
      const box = boxOf(a);
      if (box.x1 > most.extent + near || box.y1 > most.extent + near)
        problems.push(`pieces[${i}].at: the piece reaches past ${most.extent} units`);
      shapes.forEach((b, j) => {
        if (j >= i) return;
        if (overlap(a, b) > tiny)
          problems.push(`pieces[${i}]: overlaps pieces[${j}]; move it so that they only touch`);
      });
    });
    if (problems.length > 0) return;
    if (shapes.length > 1) {
      const seen = new Set([0]);
      const todo = [0];
      while (todo.length > 0) {
        const i = todo.pop()!;
        shapes.forEach((b, j) => {
          if (!seen.has(j) && touch(shapes[i]!, b)) {
            seen.add(j);
            todo.push(j);
          }
        });
      }
      const lost = shapes.findIndex((_, j) => !seen.has(j));
      if (lost >= 0)
        problems.push(
          `pieces[${lost}]: does not touch the rest of the figure; a figure is one shape, its pieces meeting side to side or corner to corner`,
        );
    }
    if (problems.length > 0) return;
    const layout = layoutOf(typed);
    if (layout.s < smallest)
      problems.push(
        `pieces: the figure and the pieces apart do not fit with a unit of at least ${smallest} pixels; use fewer pieces apart, or a smaller figure`,
      );
    pieces.forEach((p, i) => {
      if (p.missing && inCircle(shapes[i]!).r * layout.s < 10)
        problems.push(
          `pieces[${i}].missing: its place is too small to hold a question mark at this size`,
        );
    });
  },
  draw(scene: Obj, pen: Pen) {
    const typed = scene as unknown as TangramScene;
    const layout = layoutOf(typed);
    const { s } = layout;
    const pieces = typed.pieces ?? [];
    const look = typed.look ?? "pieces";
    if (layout.figure) {
      const { box, x, y } = layout.figure;
      const at = (p: P): P => ({ x: x + (p.x - box.x0) * s, y: y + (p.y - box.y0) * s });
      const shapes = pieces.map(placed);
      if (look === "silhouette") {
        const fill = colors[typed.color ?? "black"].fill;
        // Each piece is edged in the fill itself, so that no seam shows between them.
        for (const pts of shapes)
          pen.el("path", {
            class: "silhouette",
            d: poly(pts.map(at)),
            fill,
            stroke: fill,
            "stroke-width": 1.5,
            "stroke-linejoin": "round",
          });
        pen.el("path", {
          d: outlineOf(shapes)
            .map(([a, b]) => poly([at(a), at(b)], false))
            .join(""),
          fill: "none",
          stroke: ink,
          "stroke-width": outline,
          "stroke-linecap": "round",
        });
      } else {
        const fills = colorsOf(pieces);
        shapes.forEach((pts, i) => {
          const missing = pieces[i]!.missing === true;
          pen.el("path", {
            class: missing ? "gap" : "piece",
            d: poly(pts.map(at)),
            fill: missing ? "#ffffff" : colors[fills[i]!].fill,
            stroke: ink,
            "stroke-width": outline,
            "stroke-linejoin": "round",
          });
        });
        shapes.forEach((pts, i) => {
          if (!pieces[i]!.missing) return;
          const { c, r } = inCircle(pts);
          const p = at(c);
          pen.text(p.x, p.y, "?", { size: Math.min(30, r * s * 1.3) });
        });
      }
    }
    const apart = typed.apart ?? [];
    const fills = colorsOf(apart, "gray");
    layout.apart.forEach((one, i) => {
      const item = apart[i]!;
      const top = layout.apartY + (layout.apartH - Math.max(...one.pts.map((p) => p.y)) * s) / 2;
      pen.el("path", {
        class: "apart",
        d: poly(one.pts.map((p) => ({ x: one.x + p.x * s, y: top + p.y * s }))),
        fill: colors[fills[i]!].fill,
        stroke: ink,
        "stroke-width": outline,
        "stroke-linejoin": "round",
      });
      if (item.label !== undefined)
        pen.text(one.x + one.w / 2, layout.apartY + layout.apartH + 18, item.label, { size: 18 });
    });
    return { width: layout.width, height: layout.height };
  },
  describe(scene: Obj, tongue: Tongue = english) {
    const typed = scene as unknown as TangramScene;
    if (tongue.lang === "ru") return describeRu(typed, tongue);
    const pieces = typed.pieces ?? [];
    const set = typed.set ?? "tangram";
    const out: string[] = [];
    if (pieces.length > 0) {
      const shapes = pieces.map(placed);
      const box = boxOf(shapes.flat());
      const name = typed.name ? article(typed.name) : "a figure";
      const from =
        set === "tangram"
          ? pieces.length === 7
            ? "the 7 pieces of a tangram"
            : `${pieces.length} of the 7 pieces of a tangram`
          : `${pieces.length} piece${pieces.length === 1 ? "" : "s"}`;
      const size = `${number(box.x1 - box.x0)} units wide and ${number(box.y1 - box.y0)} high, a unit being the side of the square piece`;
      if ((typed.look ?? "pieces") === "silhouette") {
        const loops = chain(outlineOf(shapes));
        const outer = loops
          .filter((loop) => !loop.hole)
          .map((loop) => cornersFrom(loop.corners, box));
        const holes = loops
          .filter((loop) => loop.hole)
          .map((loop) => cornersFrom(loop.corners, box));
        const parts =
          outer.length === 1
            ? `Its outline goes round the corners ${outer[0]}`
            : `It is ${outer.length} shapes that touch only at points: ${outer.map((c, i) => `${i === outer.length - 1 ? "and " : ""}one with the corners ${c}`).join("; ")}`;
        const gaps =
          holes.length === 0
            ? ""
            : `; inside it, ${holes.length === 1 ? "a hole is" : `${holes.length} holes are`} left open, ${holes.map((c) => `one with the corners ${c}`).join("; ")}`;
        out.push(
          `The silhouette of ${name}, all ${colors[typed.color ?? "black"].word}, laid from ${from}, its pieces not shown; it is ${size}. ${parts}${gaps}; corners are counted from its top left, x to the right and y down.`,
        );
      } else {
        const fills = colorsOf(pieces);
        const shown = pieces
          .map((p, i) => ({ p, i }))
          .filter(({ p }) => !p.missing)
          .map(
            ({ p, i }) =>
              `${article(`${colors[fills[i]!].word} ${p.piece}`)} ${placeWords(shapes[i]!, box)}, ${poseWords(p.piece, shapes[i]!)}`,
          );
        const gaps = pieces
          .map((p, i) => ({ p, i }))
          .filter(({ p }) => p.missing)
          .map(
            ({ i }) =>
              `${placeWords(shapes[i]!, box)}, with the corners ${cornersFrom(shapes[i]!, box)}`,
          );
        out.push(
          `${cap(name)} laid from ${from}, ${size}, drawn piece by piece: ${shown.join("; ")}.${
            gaps.length > 0
              ? ` ${gaps.length === 1 ? "One piece is missing: its place is left empty, with a question mark," : `${gaps.length} pieces are missing: their places are left empty, each with a question mark,`} ${gaps.join("; ")}; corners are counted from the figure's top left, x to the right and y down.`
              : ""
          }`,
        );
      }
    }
    const apart = typed.apart ?? [];
    if (apart.length > 0) {
      const fills = colorsOf(apart, "gray");
      const items = apart.map((p, i) => {
        const pts = posed(p.piece, p.turn, p.flip);
        const what = `${article(`${colors[fills[i]!].word} ${p.piece}`)}, ${poseWords(p.piece, pts)}`;
        return p.label !== undefined ? `${p.label}: ${what}` : what;
      });
      out.push(
        `${pieces.length > 0 ? "Below it, " : ""}${apart.length} piece${apart.length === 1 ? "" : "s"} apart, from left to right: ${items.join("; ")}.`,
      );
    }
    return out.join(" ");
  },
};

/**
 * chain joins the outline's sides into closed lines of corners, dropping the
 * corners on straight sides. Every side runs clockwise round its piece, so a
 * line round the figure runs clockwise and a line round a hole the other way;
 * where two lines touch at a point, the sharpest turn to the right keeps them
 * apart.
 */
function chain(segments: readonly [P, P][]): { corners: P[]; hole: boolean }[] {
  const same = (a: P, b: P) => Math.hypot(a.x - b.x, a.y - b.y) < near;
  const used = new Set<number>();
  const loops: { corners: P[]; hole: boolean }[] = [];
  // Start each line at its top-left corner, so that the words read from there.
  const order = segments
    .map((seg, i) => ({ seg, i }))
    .sort((p, q) => p.seg[0].y - q.seg[0].y || p.seg[0].x - q.seg[0].x);
  for (const { i: first } of order) {
    if (used.has(first)) continue;
    used.add(first);
    const loop = [segments[first]![0], segments[first]![1]];
    for (;;) {
      const end = loop[loop.length - 1]!;
      if (same(end, loop[0]!)) break;
      const from = loop[loop.length - 2]!;
      const d = { x: end.x - from.x, y: end.y - from.y };
      let next = -1;
      let sharpest = -Infinity;
      segments.forEach((seg, i) => {
        if (used.has(i) || !same(seg[0], end)) return;
        const v = { x: seg[1].x - seg[0].x, y: seg[1].y - seg[0].y };
        const turn = Math.atan2(d.x * v.y - d.y * v.x, d.x * v.x + d.y * v.y);
        if (turn > sharpest) {
          sharpest = turn;
          next = i;
        }
      });
      if (next < 0) break;
      used.add(next);
      loop.push(segments[next]![1]);
    }
    if (same(loop[loop.length - 1]!, loop[0]!)) loop.pop();
    const kept = loop.filter((p, i) => {
      const a = loop[(i + loop.length - 1) % loop.length]!;
      const b = loop[(i + 1) % loop.length]!;
      return Math.abs((p.x - a.x) * (b.y - p.y) - (p.y - a.y) * (b.x - p.x)) > 1e-6;
    });
    let sum = 0;
    kept.forEach((p, i) => {
      const q = kept[(i + 1) % kept.length]!;
      sum += p.x * q.y - q.x * p.y;
    });
    loops.push({ corners: kept, hole: sum < 0 });
  }
  return loops;
}

/** cornersFrom lists corners from the top-left one on, counted from the figure's top left. */
function cornersFrom(
  pts: readonly P[],
  box: Box,
  point = (x: number, y: number) => `(${number(x)}, ${number(y)})`,
): string {
  let first = 0;
  pts.forEach((p, i) => {
    const q = pts[first]!;
    if (p.y < q.y - near || (Math.abs(p.y - q.y) <= near && p.x < q.x)) first = i;
  });
  const ordered = [...pts.slice(first), ...pts.slice(0, first)];
  return ordered.map((p) => point(p.x - box.x0, p.y - box.y0)).join(", ");
}

function cap(words: string): string {
  return `${words[0]!.toUpperCase()}${words.slice(1)}`;
}

const hole = noun("f", "дырка", "дырки", "дырок", "дырки");
