import { SceneError } from "../error.ts";
import type { Kind } from "../kind.ts";
import { english, type Lang, type Tongue } from "../lang.ts";
import { numbersIn } from "../numbers.ts";
import type { Pen } from "../pen.ts";
import { textWidth } from "../pen.ts";
import { type Obj, only, type Problems, text } from "../read.ts";
import { colorsRu, counted, listRu, measuresRu, noun } from "../ru.ts";
import { type ColorName, colors, ink, textOn } from "../style.ts";
import { n, type P } from "../svg.ts";
import { roomyWidth } from "../things.ts";
import { article, capital, listOf } from "../words.ts";
import { type Rat, rat, toNumber } from "./exact.ts";
import {
  around,
  type Box,
  boxAt,
  boxToSegment,
  label as drawLabel,
  gap,
  inside,
  labelSize,
  meet,
} from "./plane-parts.ts";
import {
  apexOf,
  type Figure,
  figureOf,
  figureProblems,
  floatOf,
  fNumber,
  length2,
  numOf,
  onPage,
  type Piece,
  type PointDef,
  pointName,
  polyline,
  type RegionDef,
  type ShadeScene,
  type Step,
  segmentsOf,
} from "./shade-parts.ts";
import {
  apexTold,
  asksLength,
  bare,
  nearerTo,
  placesOf,
  saidPoints,
  sayingOf,
  sayPlaces,
  sayPlacesRu,
  shownLetters,
  throughOf,
  toldPart,
  usesCentre,
} from "./shade-places.ts";

/**
 * Shade: a figure drawn to scale — a square, a rectangle, a triangle, an
 * equilateral triangle, a regular hexagon, a circle or a polygon told by its
 * corners — with lines, circles and arcs inside it, and regions shaded, each with a label: its area, "?",
 * or a capital letter that names it. The frame's corners are A, B, C …
 * clockwise from the top left, or from the top for a triangle; those of a
 * polygon, {"polygon": [[0, 6], [4, 0], [10, 4], [6, 10]]}, three to eight,
 * in the order given round the shape, which may bend in at a corner, its
 * least x and least y 0. O is the centre of every frame but a triangle and a
 * polygon. With `sheet` true, a square or a rectangle as frame is the sheet of
 * paper the figure stands on: it is not drawn, its corners have no names, and
 * O is its centre. More points are named on segments at
 * a fraction of the way, where two lines meet, at x, y, or on a circle at an
 * angle. A region is the inside of a boundary that runs straight from point
 * to point or along an arc round a centre to a point as far from it, maybe
 * with holes; the check finds its area exactly, π kept as a symbol and roots
 * of 3 or 2 kept too, and holds every label to it. Where its arcs turn by no
 * whole steps of 30° or 45°, and do not add up to some, its area is no amount
 * to write, so its label is "?", a name or none. Lengths may be marked along lines: a number, the
 * length written out, "?", or ticks that show equal lengths. The words tell no number the picture
 * does not show where a length may be asked: they say then in what order the points stand.
 */
export const members = [
  "kind",
  "frame",
  "sheet",
  "points",
  "curves",
  "regions",
  "lengths",
  "letters",
  "unit",
] as const;

const frameW = 380;
const frameH = 300;
/** How far the frame stands from the edges of the picture, a length's label beside it; more where one finds no room. */
const pads = [56, 62, 68, 76, 84, 96] as const;
/** The same round a sheet, whose edge is not drawn, so that a label may stand near it. */
const sheetPads = [14, 24, 36, 48, 62, 84] as const;
/** How clear of the lines and the edges a label beside a line stands on a phone's sheet, if a wider pad gives it that. */
const roomyClear = 4;
const labelFont = 18;
const letterFont = 18;
const dot = 3.5;

/**
 * words is what a label shows in the language: a number with the unit for a length, an amount with a
 * true minus sign.
 */
function words(label: number | string, unit: string | undefined, lang: Lang = "en"): string {
  if (label === "?") return "?";
  const shown = numbersIn(onPage(String(label)), lang);
  return unit === undefined || pointName.test(shown) ? shown : `${shown} ${unit}`;
}

/**
 * unitIn is the scene's unit in the tongue: in Russian the unit of measures that Russian writes —
 * "cm" is "см" —, else the words the caller gave for it.
 */
export function unitIn(unit: string | undefined, tongue: Tongue): string | undefined {
  if (unit === undefined || tongue.lang === "en") return unit;
  const measured = measuresRu(`1 ${unit}`).slice(2);
  return measured !== unit ? measured : tongue.own(unit);
}

/** centred is whether the words say that O is the centre: a circle's do so themselves, and the O of a sheet or a polygon is a point like any other. */
const centred = (fig: Figure) => fig.shape !== "circle" && fig.shape !== "polygon" && !fig.sheet;

// --- the layout -------------------------------------------------------------------------------

type Placed = { at: P; text: string };
export type ShadeLayout = {
  width: number;
  height: number;
  px: (p: P) => P;
  scale: number;
  segments: [P, P][];
  regions: (Placed | undefined)[];
  lengths: (Placed | undefined)[];
  letters: (Placed & { point: P })[];
  /** clear is how far the label of a length that stands nearest to a line, a label or an edge keeps from it. */
  clear: number;
  /** settled is how many lengths stand in a place that is not the best: inside the side they mark, or with no unit. */
  settled: number;
};

/** clearOf is how far a box keeps from every line, from boxes placed, and inside the picture. */
function clearOf(box: Box, segments: [P, P][], boxes: Box[], width: number, height: number) {
  let clear = Math.min(box.x0, box.y0, width - box.x1, height - box.y1);
  for (const [a, b] of segments) {
    if (
      Math.min(a.x, b.x) > box.x1 + clear ||
      Math.max(a.x, b.x) < box.x0 - clear ||
      Math.min(a.y, b.y) > box.y1 + clear ||
      Math.max(a.y, b.y) < box.y0 - clear
    )
      continue;
    clear = Math.min(clear, boxToSegment(box, a, b));
  }
  for (const b of boxes) clear = Math.min(clear, gap(box, b));
  return clear;
}

/** insideRegion tells whether a point of the page lies in a region and in none of its holes. */
const insideRegion = (p: P, outer: P[], holes: P[][]) =>
  inside(p, outer) && !holes.some((h) => inside(p, h));

/**
 * layout scales the frame to the picture and places every label: a region's
 * where it keeps furthest from every line, a length's beside the middle of
 * its line, away from the middle of the figure, a letter beside its point.
 * It records the labels it finds no room for.
 */
export function layout(
  s: ShadeScene,
  fig: Figure,
  problems: Problems,
  tongue: Tongue = english,
  pad: number = pads[0],
): ShadeLayout {
  const { d } = fig;
  const frame = polyline(d, fig.frame);
  const xs = frame.map((p) => p.x);
  const ys = frame.map((p) => p.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const scale = Math.min(frameW / (x1 - x0), frameH / (y1 - y0));
  const px = (p: P): P => ({ x: pad + (p.x - x0) * scale, y: pad + (p.y - y0) * scale });
  const width = Math.round((x1 - x0) * scale + 2 * pad);
  const height = Math.round((y1 - y0) * scale + 2 * pad);
  const segments = segmentsOf(fig).map(([a, b]): [P, P] => [px(a), px(b)]);
  const middle = px({ x: (x0 + x1) / 2, y: (y0 + y1) / 2 });
  const boxes: Box[] = [];
  const regions = s.regions.map((r, k): Placed | undefined => {
    if (r.label === undefined) return undefined;
    const shown = words(r.label, undefined, tongue.lang);
    const size = labelSize(shown, labelFont);
    const outer = polyline(d, fig.regions[k]!.outer).map((p) => px(p));
    const holes = fig.regions[k]!.holes.map((h) => polyline(d, h).map((p) => px(p)));
    const rx = outer.map((p) => p.x);
    const ry = outer.map((p) => p.y);
    const area = (Math.max(...rx) - Math.min(...rx)) * (Math.max(...ry) - Math.min(...ry));
    const step = Math.max(3, Math.sqrt(area / 900));
    let best = { at: outer[0]!, clear: Number.NEGATIVE_INFINITY };
    for (let y = Math.min(...ry) + step / 2; y < Math.max(...ry); y += step)
      for (let x = Math.min(...rx) + step / 2; x < Math.max(...rx); x += step) {
        const at = { x, y };
        if (!insideRegion(at, outer, holes)) continue;
        const clear = clearOf(boxAt(at, size.w, size.h), segments, boxes, width, height);
        if (clear > best.clear + 1e-9) best = { at, clear };
      }
    if (best.clear < 2) {
      problems.push(
        `regions[${k}].label: finds no room inside the region; give the region more room or a shorter label`,
      );
      return undefined;
    }
    boxes.push(boxAt(best.at, size.w, size.h));
    return { at: best.at, text: shown };
  });
  // Letters go before lengths: a letter must stand by its point, a length may stand off its line.
  const letters = shownLetters(s, fig).flatMap((name, k) => {
    const where = fig.points.get(name);
    if (!where) return [];
    const point = px(floatOf(d, where));
    const size = { w: textWidth(name, letterFont) + 2, h: letterFont * 0.78 };
    const away = { x: point.x - middle.x, y: point.y - middle.y };
    const prefer = Math.hypot(away.x, away.y) < 1 ? -Math.PI / 4 : Math.atan2(away.y, away.x);
    const placed = around(point, size.w, size.h, prefer, (box) =>
      clearOf(box, segments, boxes, width, height),
    );
    if (placed.clear < 1) {
      const path = Array.isArray(s.letters) ? `letters[${k}]` : "letters";
      problems.push(`${path}: finds no room for ${name} beside its point`);
      return [];
    }
    boxes.push(boxAt(placed.at, size.w, size.h));
    return [{ at: placed.at, text: name, point }];
  });
  let clearest = Number.POSITIVE_INFINITY;
  let settled = 0;
  const filled = (fig.sheet ? fig.regions.map((r) => r.outer) : [fig.frame]).map((b) =>
    polyline(d, b).map((p) => px(p)),
  );
  const open = (p: P) => !filled.some((shape) => inside(p, shape));
  const lengths = (s.lengths ?? []).map((l, k): Placed | undefined => {
    if (l.label === undefined) return undefined;
    const a = px(floatOf(d, fig.lengths[k]!.from));
    const b = px(floatOf(d, fig.lengths[k]!.to));
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    let normal = Math.atan2(b.x - a.x, -(b.y - a.y));
    const out = { x: mid.x - middle.x, y: mid.y - middle.y };
    const beside = (way: number, by: number): P => ({
      x: mid.x + Math.cos(way) * by,
      y: mid.y + Math.sin(way) * by,
    });
    // A side with the ground beyond it has its length there: inside, it reads as another line's.
    const [there, back] = [open(beside(normal, 4)), open(beside(normal + Math.PI, 4))];
    const edge = there !== back;
    if (edge ? back : Math.cos(normal) * out.x + Math.sin(normal) * out.y < 0) normal += Math.PI;
    const clear = (box: Box) => clearOf(box, segments, boxes, width, height);
    const start = beside(normal, 4);
    // Outside, with no other line between the label and its side.
    const outside = (box: Box) => {
      const at = { x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2 };
      const cut = segments.some(([p, q]) => meet(start, at, p, q, 0).how !== "apart");
      return open(at) && !cut ? clear(box) : -1;
    };
    const sizeOf = (shown: string) => {
      const size = labelSize(shown, labelFont);
      if (tongue.phone && shown !== "?") size.w = roomyWidth(shown) * labelFont + 2;
      return size;
    };
    const full = words(l.label, unitIn(s.unit, tongue), tongue.lang);
    // Where the number fits and its unit does not, the number stands alone: the words say the unit.
    for (const shown of new Set([full, words(l.label, undefined, tongue.lang)])) {
      const size = sizeOf(shown);
      for (const room of edge ? [outside, clear] : [clear]) {
        const best = shown === full && (!edge || room === outside);
        const placed = around(mid, size.w, size.h, normal, room);
        if (placed.clear < 1) continue;
        clearest = Math.min(clearest, placed.clear);
        if (!best) settled++;
        boxes.push(boxAt(placed.at, size.w, size.h));
        return { at: placed.at, text: shown };
      }
    }
    problems.push(`lengths[${k}].label: finds no room beside its line`);
    return undefined;
  });
  return {
    width,
    height,
    px,
    scale,
    segments,
    regions,
    lengths,
    letters,
    clear: clearest,
    settled,
  };
}

/**
 * laidOut lays out a scene in a tongue with the least pad that gives every label its room, and the
 * most of them their best place: the check measured the English, and "60 см" is wider than "60 cm". A
 * label that finds none is refused, never left out.
 */
function laidOut(s: ShadeScene, fig: Figure, tongue: Tongue): ShadeLayout {
  const lays = (fig.sheet ? sheetPads : pads).map((pad) => {
    const problems: Problems = [];
    return { problems, ...layout(s, fig, problems, tongue, pad) };
  });
  const drawn = lays.filter((l) => l.problems.length === 0);
  const least = Math.min(...drawn.map((l) => l.settled));
  const whole = drawn.filter((l) => l.settled === least);
  const found = (tongue.phone && whole.find((l) => l.clear >= roomyClear)) || whole[0];
  if (!found)
    throw new SceneError(lays[0]!.problems.map((p) => `${p}, with its labels in ${tongue.lang}`));
  return found;
}

// --- the check --------------------------------------------------------------------------------

function check(scene: Obj, problems: Problems): void {
  only(scene, members, "scene", problems);
  const before = problems.length;
  if (scene.unit !== undefined) {
    text(scene.unit, "unit", problems, 4);
    if (typeof scene.unit === "string" && /\d/.test(scene.unit))
      problems.push('unit: must be a word, as "cm" or "m", with no digits');
  }
  const s = scene as ShadeScene;
  const fig = figureOf(s, problems);
  if (!fig || problems.length > before) return;
  if (s.letters !== undefined && typeof s.letters !== "boolean") {
    if (!Array.isArray(s.letters)) problems.push("letters: must be true or a list of names");
    else
      s.letters.forEach((name, k) => {
        if (typeof name !== "string" || !fig.points.has(name))
          problems.push(`letters[${k}]: names no point of the figure`);
      });
  }
  figureProblems(s, fig, problems);
  if (problems.length > before) return;
  if (!fig.sheet) {
    layout(s, fig, problems);
    return;
  }
  const tries = sheetPads.map((pad) => {
    const found: Problems = [];
    layout(s, fig, found, english, pad);
    return found;
  });
  if (tries.every((found) => found.length > 0)) problems.push(...tries.at(-1)!);
}

// --- the drawing ------------------------------------------------------------------------------

/** hundredth writes a coordinate of a boundary with arcs: to a hundredth of a pixel, no "-0". */
const hundredth = (value: number) => String(Math.round(value * 100) / 100 + 0);

/**
 * pathOf writes a boundary as SVG path data, on the page. An arc is drawn from its two ends and its
 * radius, and a half turn told so is bent by far more than its numbers are rounded: a radius half a
 * tenth too long shifts the middle of a large one by several pixels. So an arc goes in turns of 90° at
 * most, its numbers to a hundredth, which keep every point of it within a tenth of a pixel.
 */
function pathOf(fig: Figure, pieces: readonly Piece[], px: (p: P) => P, scale: number): string {
  const at = (p: Piece["from"]) => px(floatOf(fig.d, p));
  const write = pieces.some((piece) => piece.arc) ? hundredth : n;
  const start = at(pieces[0]!.from);
  let out = `M${write(start.x)} ${write(start.y)}`;
  for (const piece of pieces) {
    const to = at(piece.to);
    if (!piece.arc) {
      out += `L${write(to.x)} ${write(to.y)}`;
      continue;
    }
    const { degrees } = piece.arc;
    const r = Math.sqrt(fNumber(fig.d, piece.arc.r2)) * scale;
    const o = at(piece.arc.o);
    const from = at(piece.from);
    const first = Math.atan2(from.y - o.y, from.x - o.x);
    const turns = Math.ceil(Math.abs(degrees) / 90 - 1e-9);
    for (let k = 1; k <= turns; k++) {
      const a = first + (((degrees * Math.PI) / 180) * k) / turns;
      const end = k === turns ? to : { x: o.x + r * Math.cos(a), y: o.y + r * Math.sin(a) };
      out += `A${write(r)} ${write(r)} 0 0 ${degrees > 0 ? 1 : 0} ${write(end.x)} ${write(end.y)}`;
    }
  }
  const closed = pieces.length > 1 || Math.abs(pieces[0]!.arc?.degrees ?? 0) === 360;
  return closed ? `${out}Z` : out;
}

const colorOf = (r: RegionDef): ColorName => (r.color as ColorName | undefined) ?? "gray";

function draw(scene: Obj, pen: Pen) {
  const s = scene as ShadeScene;
  const fig = figureOf(s, [])!;
  const pl = laidOut(s, fig, pen.tongue);
  const line = {
    stroke: ink,
    "stroke-width": 2.5,
    "stroke-linejoin": "round",
    "stroke-linecap": "round",
  };
  fig.regions.forEach((r, k) => {
    const d = [r.outer, ...r.holes].map((b) => pathOf(fig, b, pl.px, pl.scale)).join("");
    pen.el("path", {
      class: "region",
      d,
      fill: colors[colorOf(s.regions[k]!)].fill,
      "fill-rule": "evenodd",
      ...line,
    });
  });
  if (!fig.sheet)
    pen.el("path", {
      class: "frame",
      d: pathOf(fig, fig.frame, pl.px, pl.scale),
      fill: "none",
      ...line,
    });
  for (const c of fig.curves)
    pen.el("path", {
      class: "curve",
      d: pathOf(fig, c.pieces, pl.px, pl.scale),
      fill: "none",
      ...line,
      "stroke-dasharray": c.dashed ? "7 6" : undefined,
    });
  (s.lengths ?? []).forEach((l, k) => {
    if (!l.ticks) return;
    const a = pl.px(floatOf(fig.d, fig.lengths[k]!.from));
    const b = pl.px(floatOf(fig.d, fig.lengths[k]!.to));
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const u = { x: (b.x - a.x) / len, y: (b.y - a.y) / len };
    for (let t = 0; t < l.ticks; t++) {
      const off = (t - (l.ticks - 1) / 2) * 6;
      const c = { x: (a.x + b.x) / 2 + u.x * off, y: (a.y + b.y) / 2 + u.y * off };
      pen.el("path", {
        class: "tick",
        d: `M${n(c.x - u.y * 7)} ${n(c.y + u.x * 7)}L${n(c.x + u.y * 7)} ${n(c.y - u.x * 7)}`,
        stroke: ink,
        "stroke-width": 2.5,
        "stroke-linecap": "round",
      });
    }
  });
  for (const letter of pl.letters) {
    if (!fig.corners.includes(letter.text))
      pen.el("circle", { class: "dot", cx: letter.point.x, cy: letter.point.y, r: dot, fill: ink });
    pen.text(letter.at.x, letter.at.y, letter.text, { size: letterFont });
  }
  s.regions.forEach((r, k) => {
    const placed = pl.regions[k];
    if (placed)
      drawLabel(pen, placed.at.x, placed.at.y, placed.text, labelFont, textOn(colorOf(r)));
  });
  for (const placed of pl.lengths)
    if (placed) drawLabel(pen, placed.at.x, placed.at.y, placed.text, labelFont);
  return { width: pl.width, height: pl.height };
}

// --- the words --------------------------------------------------------------------------------

const fractions: Record<string, string> = {
  "1/2": "half",
  "1/3": "a third",
  "2/3": "two thirds",
  "1/4": "a quarter",
  "3/4": "three quarters",
  "1/5": "a fifth",
  "2/5": "two fifths",
  "3/5": "three fifths",
  "4/5": "four fifths",
  "1/6": "a sixth",
  "5/6": "five sixths",
  "1/8": "an eighth",
  "3/8": "three eighths",
  "5/8": "five eighths",
  "7/8": "seven eighths",
  "1/12": "a twelfth",
  "5/12": "five twelfths",
  "7/12": "seven twelfths",
  "11/12": "eleven twelfths",
};

/** sayFraction says a fraction in words: "a third", "two fifths", "3/7". */
export function sayFraction(t: Rat): string {
  const key = `${t.n}/${t.d}`;
  return fractions[key] ?? key;
}

/** arcWords names the part of a circle an arc turns: "a quarter circle", "a semicircle", "a sixth of a circle". */
export function arcWords(degrees: number): string {
  const turn = rat(Math.abs(degrees), 360);
  const key = `${turn.n}/${turn.d}`;
  if (key === "1/4") return "a quarter circle";
  if (key === "1/2") return "a semicircle";
  if (key === "1/1") return "a whole circle";
  return `${fractions[key] ?? key} of a circle`;
}

/** arcSaid is arcWords of an arc of a figure, a loose one plainly an arc: its ends and its way tell it. */
const arcSaid = (arc: NonNullable<Piece["arc"]>) => (arc.loose ? "an arc" : arcWords(arc.degrees));

const sayPair = (a: string, b: string) => `${a}${b}`;

/** The numbers of straight sides a polygon has, in words. */
const sidesSaid = ["three", "four", "five", "six", "seven", "eight"];

function sayFrame(s: ShadeScene, fig: Figure): string {
  const shape = fig.shape;
  const corners = fig.corners.join("");
  const where4 =
    "A at the top left, B at the top right, C at the bottom right and D at the bottom left";
  const where3 = "A at the top, B at the bottom right and C at the bottom left";
  const frame = s.frame as Obj;
  if (fig.sheet) return "A drawing on a sheet of paper.";
  if (shape === "polygon")
    return `A shape with ${sidesSaid[fig.corners.length - 3]} straight sides, ${corners}.`;
  if (shape === "square") return `A square ${corners}: ${where4}.`;
  if (shape === "rectangle") {
    const [w, h] = (frame.rectangle as unknown[]).map((v) => toNumber(numOf(v, "", []))) as [
      number,
      number,
    ];
    const how =
      w === h
        ? "as wide as it is tall"
        : w > h
          ? "wider than it is tall"
          : "taller than it is wide";
    return `A rectangle ${corners}, ${how}: ${where4}.`;
  }
  if (shape === "triangle") {
    const apex = frame.apex === undefined ? rat(1, 2) : apexOf(frame.apex, []);
    const top =
      apex.n === 0n
        ? ", with a right angle at C"
        : apex.n === apex.d
          ? ", with a right angle at B"
          : apex.n * 2n === apex.d
            ? ", its top straight above the middle of CB"
            : !apexTold(s, fig)
              ? `, its top above CB, ${nearer(apex, "C", "B")}`
              : `, its top above the point ${sayFraction(apex)} of the way from C to B`;
    return `A triangle ${corners}${top}: ${where3}.`;
  }
  if (shape === "equilateral") return `An equilateral triangle ${corners}: ${where3}.`;
  if (shape === "hexagon")
    return `A regular hexagon ${corners}, its corners named clockwise from the top left, its top and bottom sides level.`;
  return "A circle, its centre O.";
}

/** nearer says which end of the way from a to b a fraction of it that is not told stands nearer to. */
function nearer(t: Rat, a: string, b: string): string {
  const end = nearerTo(t, a, b);
  return end === undefined ? "about halfway" : `nearer to ${end}`;
}

/** sayPoint says a point by its own definition, one among the points the words name. */
function sayPoint(s: ShadeScene, fig: Figure, p: PointDef): string {
  if (p.on) {
    const t = p.at === undefined ? rat(1, 2) : numOf(p.at, "", []);
    if (p.at !== undefined && !toldPart(s, fig, t, p.on, p.name))
      return `${p.name} lies on ${sayPair(...p.on)}, ${nearer(t, ...p.on)}.`;
    if (t.n * 2n === t.d) return `${p.name} is the midpoint of ${sayPair(p.on[0], p.on[1])}.`;
    return `${p.name} is ${sayFraction(t)} of the way from ${p.on[0]} to ${p.on[1]}.`;
  }
  if (p.meet)
    return `${p.name} is where the lines ${sayPair(...p.meet[0])} and ${sayPair(...p.meet[1])} cross.`;
  if (p.xy)
    return `${p.name} stands ${p.xy[0]} across and ${p.xy[1]} down from the top left corner of the frame.`;
  const through = p.through ?? roundOf(s, fig, p);
  const circle =
    through === undefined
      ? `a circle centred at ${p.around}`
      : `the circle centred at ${p.around} through ${through}`;
  return `${p.name} lies on ${circle}, ${p.angle}° anticlockwise from the right of ${p.around}.`;
}

/** roundOf is a point told before that the circle a point stands on passes through. */
function roundOf(s: ShadeScene, fig: Figure, p: PointDef): string | undefined {
  const o = fig.points.get(p.around!)!;
  return throughOf(s, fig, o, length2(fig.d, o, fig.points.get(p.name)!), p.name);
}

/** ownPoints are the points the words say by their own definitions. */
function ownPoints(s: ShadeScene, fig: Figure): PointDef[] {
  const said = new Set(saidPoints(s, fig));
  return (s.points ?? []).filter((p) => said.has(p.name) && sayingOf(s, fig, p, said) === "own");
}

/** circleThrough is the point a circle whose radius is not told is said to pass through, if the words name one. */
function circleThrough(s: ShadeScene, fig: Figure, k: number): string | undefined {
  const { o, r2 } = fig.curves[k]!.pieces[0]!.arc!;
  return throughOf(s, fig, o, r2);
}

/** sayBoundary says a boundary: its corners when it is straight, else the way round it, step by step. */
function sayBoundary(steps: readonly Step[], pieces: readonly Piece[]): string {
  const names = steps.map((st) => (typeof st === "string" ? st : st.to));
  if (pieces.every((p) => !p.arc)) return `with corners ${listOf(names)}`;
  if (pieces.length === 1) {
    const step = steps[1] as { arc: string };
    return `filling the inside of the circle centred at ${step.arc} through ${names[0]}`;
  }
  const first = names[0]!;
  const parts = pieces.map((p, i) => {
    const step = steps[i + 1];
    const to = i + 1 < names.length ? names[i + 1]! : first;
    const back = to === first && i === pieces.length - 1 ? "back " : "";
    if (!p.arc || typeof step === "string" || step === undefined) return `straight ${back}to ${to}`;
    const way = p.arc.degrees > 0 ? "clockwise" : "anticlockwise";
    return `along ${arcSaid(p.arc)} centred at ${step.arc}, ${way}, ${back}to ${to}`;
  });
  return `bounded from ${first} ${listOf(parts)}`;
}

function sayLabel(label: number | string | undefined, unit: string | undefined): string {
  if (label === undefined) return "";
  if (label === "?") return ", marked with a question mark";
  if (typeof label === "string" && pointName.test(label)) return `, named ${label}`;
  return `, marked ${words(label, unit)}`;
}

function describe(scene: Obj, tongue: Tongue = english): string {
  const s = scene as ShadeScene;
  const fig = figureOf(s, [])!;
  if (tongue.lang === "ru") return describeRu(s, fig, tongue);
  const out = [`${sayFrame(s, fig)} The figure is drawn to scale.`];
  const letters = shownLetters(s, fig);
  // The words name O even where the picture writes no letters, so they say where O is.
  if (centred(fig) && (letters.includes("O") || usesCentre(s, fig))) out.push("O is its centre.");
  for (const p of ownPoints(s, fig)) out.push(sayPoint(s, fig, p));
  const places = placesOf(s, fig);
  if (places) out.push(...sayPlaces(places));
  if (letters.length === 0) out.push("The picture writes no letters; they name the points here.");
  const unlettered = bare(s, fig);
  if (unlettered.length > 0)
    out.push(
      `${listOf(unlettered)} ${unlettered.length === 1 ? "has no letter" : "have no letters"} in the picture.`,
    );
  (s.curves ?? []).forEach((c, k) => {
    const dashed = c.dashed ? "dashed " : "";
    if (c.line)
      out.push(capital(`${article(`${dashed}line`)} joins ${c.line[0]} and ${c.line[1]}.`));
    else if (c.polygon)
      out.push(capital(`${dashed}lines join ${listOf(c.polygon)}, and back to ${c.polygon[0]}.`));
    else if (c.circle) {
      const through = c.through ?? (asksLength(s) ? circleThrough(s, fig, k) : undefined);
      const how = through
        ? `passes through ${through}`
        : asksLength(s)
          ? "is drawn"
          : `has radius ${words(c.radius!, s.unit)}`;
      out.push(capital(`${article(`${dashed}circle`)} centred at ${c.circle} ${how}.`));
    } else {
      const arc = fig.curves[k]!.pieces[0]!.arc!;
      const way = arc.degrees > 0 ? "clockwise" : "anticlockwise";
      out.push(
        capital(
          `${arcSaid(arc)} centred at ${c.arc}${c.dashed ? ", dashed," : ""} runs ${way} from ${c.from} to ${c.to}.`,
        ),
      );
    }
  });
  s.regions.forEach((r, k) => {
    const color = colors[colorOf(r)].word;
    const region = fig.regions[k]!;
    const holes = (r.holes ?? []).map(
      (h, j) => `, less a hole ${sayBoundary(h, region.holes[j]!)}`,
    );
    out.push(
      `${capital(article(`${color} region`))} ${sayBoundary(r.path, region.outer)}${holes.join("")}${sayLabel(r.label, undefined)}.`,
    );
  });
  for (const l of s.lengths ?? []) {
    const marked =
      l.label === undefined
        ? ""
        : ` is marked ${l.label === "?" ? "with a question mark" : words(l.label, s.unit)}`;
    const ticks = l.ticks
      ? `${marked ? " and" : ""} has ${l.ticks === 1 ? "1 tick" : `${l.ticks} ticks`}`
      : "";
    out.push(`The line from ${l.from} to ${l.to}${marked}${ticks}.`);
  }
  if ((s.lengths ?? []).some((l) => l.ticks)) out.push("Lines with as many ticks are as long.");
  return out.join(" ");
}

export const shade: Kind = {
  kind: "shade",
  members,
  languages: ["en", "ru"],
  check,
  draw,
  describe,
};

// --- the words in Russian -----------------------------------------------------------------------

/** A fraction in Russian, in the nominative: "треть", "две пятых". */
const fractionsRu: Record<string, string> = {
  "1/2": "половина",
  "1/3": "треть",
  "2/3": "две трети",
  "1/4": "четверть",
  "3/4": "три четверти",
  "1/5": "одна пятая",
  "2/5": "две пятых",
  "3/5": "три пятых",
  "4/5": "четыре пятых",
  "1/6": "одна шестая",
  "5/6": "пять шестых",
  "1/8": "одна восьмая",
  "3/8": "три восьмых",
  "5/8": "пять восьмых",
  "7/8": "семь восьмых",
  "1/12": "одна двенадцатая",
  "5/12": "пять двенадцатых",
  "7/12": "семь двенадцатых",
  "11/12": "одиннадцать двенадцатых",
};

/** sayFractionRu says a fraction in Russian words: "треть", "две пятых", "3/7". */
export function sayFractionRu(t: Rat): string {
  const key = `${t.n}/${t.d}`;
  return fractionsRu[key] ?? key;
}

/** arcWordsRu names the part of a circle an arc turns: "четверть окружности", "полуокружность". */
export function arcWordsRu(degrees: number): string {
  const turn = rat(Math.abs(degrees), 360);
  const key = `${turn.n}/${turn.d}`;
  if (key === "1/2") return "полуокружность";
  if (key === "1/1") return "целая окружность";
  return `${fractionsRu[key] ?? key} окружности`;
}

const wayRu = (degrees: number) => (degrees > 0 ? "по часовой стрелке" : "против часовой стрелки");

const tick = noun("f", "чёрточка", "чёрточки", "чёрточек", "чёрточки");

// The Russian words name a segment by its ends, "от A до B", never "AB": a Russian screen reader
// reads two Latin capitals in a row as a word.

const segmentRu = (a: string, b: string) => `отрезка от ${a} до ${b}`;

/** The numbers of straight sides a polygon has, in the instrumental. */
const sidesRu = ["тремя", "четырьмя", "пятью", "шестью", "семью", "восемью"];

function sayFrameRu(s: ShadeScene, fig: Figure): string {
  const shape = fig.shape;
  const where4 = "A вверху слева, B вверху справа, C внизу справа и D внизу слева";
  const where3 = "A вверху, B внизу справа и C внизу слева";
  const frame = s.frame as Obj;
  if (fig.sheet) return "Рисунок на листе бумаги.";
  if (shape === "polygon")
    return `Фигура с ${sidesRu[fig.corners.length - 3]} прямыми сторонами и вершинами ${listRu(fig.corners)}.`;
  if (shape === "square") return `Квадрат: ${where4}.`;
  if (shape === "rectangle") {
    const [w, h] = (frame.rectangle as unknown[]).map((v) => toNumber(numOf(v, "", []))) as [
      number,
      number,
    ];
    const how =
      w === h ? "ширина равна высоте" : w > h ? "ширина больше высоты" : "высота больше ширины";
    return `Прямоугольник, ${how}: ${where4}.`;
  }
  if (shape === "triangle") {
    const apex = frame.apex === undefined ? rat(1, 2) : apexOf(frame.apex, []);
    const top =
      apex.n === 0n
        ? " с прямым углом при вершине C"
        : apex.n === apex.d
          ? " с прямым углом при вершине B"
          : apex.n * 2n === apex.d
            ? `, вершина A точно над серединой ${segmentRu("C", "B")}`
            : !apexTold(s, fig)
              ? `, вершина A над отрезком от C до B, ${nearerRu(apex, "C", "B")}`
              : `, вершина A над точкой ${segmentRu("C", "B")}, и от C до этой точки — ${sayFractionRu(apex)} отрезка`;
    return `Треугольник${top}: ${where3}.`;
  }
  if (shape === "equilateral") return `Равносторонний треугольник: ${where3}.`;
  if (shape === "hexagon")
    return `Правильный шестиугольник с вершинами ${listRu(fig.corners)}, названными по часовой стрелке начиная с верхней левой; верхняя и нижняя стороны горизонтальны.`;
  return "Круг с центром O.";
}

function nearerRu(t: Rat, a: string, b: string): string {
  const end = nearerTo(t, a, b);
  return end === undefined ? "примерно посередине" : `ближе к ${end}`;
}

function sayPointRu(s: ShadeScene, fig: Figure, p: PointDef): string {
  if (p.on) {
    const t = p.at === undefined ? rat(1, 2) : numOf(p.at, "", []);
    const [a, b] = p.on;
    if (p.at !== undefined && !toldPart(s, fig, t, p.on, p.name))
      return `${p.name} лежит на отрезке от ${a} до ${b}, ${nearerRu(t, a, b)}.`;
    if (t.n * 2n === t.d) return `${p.name} — середина ${segmentRu(a, b)}.`;
    return `${p.name} лежит на отрезке от ${a} до ${b}, и от ${a} до ${p.name} — ${sayFractionRu(t)} отрезка.`;
  }
  if (p.meet)
    return `${p.name} — точка, где пересекаются прямая через ${listRu(p.meet[0])} и прямая через ${listRu(p.meet[1])}.`;
  if (p.xy) {
    const [x, y] = p.xy.map((v) => numbersIn(String(v), "ru"));
    return `Точка ${p.name} отстоит от верхнего левого угла рамки на ${x} вправо и на ${y} вниз.`;
  }
  const through = p.through ?? roundOf(s, fig, p);
  const circle = through === undefined ? "" : `, проходящей через ${through}`;
  return `${p.name} лежит на окружности с центром ${p.around}${circle}, на ${numbersIn(p.angle!, "ru")}° против часовой стрелки от луча, идущего из ${p.around} вправо.`;
}

/** sayBoundaryRu says a boundary after "область": its corners, a circle, or the way round it. */
function sayBoundaryRu(steps: readonly Step[], pieces: readonly Piece[]): string {
  const names = steps.map((st) => (typeof st === "string" ? st : st.to));
  if (pieces.every((p) => !p.arc)) return `с вершинами ${listRu(names)}`;
  if (pieces.length === 1) {
    const step = steps[1] as { arc: string };
    return `в виде круга с центром ${step.arc}, окружность которого проходит через ${names[0]}`;
  }
  const first = names[0]!;
  const parts = pieces.map((p, i) => {
    const step = steps[i + 1];
    const to = i + 1 < names.length ? names[i + 1]! : first;
    const back = to === first && i === pieces.length - 1 ? "обратно " : "";
    if (!p.arc || typeof step === "string" || step === undefined) return `прямо ${back}к ${to}`;
    const part = p.arc.loose ? "" : ` (${arcWordsRu(p.arc.degrees)})`;
    return `по дуге с центром ${step.arc}${part} ${wayRu(p.arc.degrees)} ${back}к ${to}`;
  });
  return `с границей, которая идёт от ${first} ${listRu(parts)}`;
}

function sayLabelRu(label: number | string | undefined): string {
  if (label === undefined) return "";
  if (label === "?") return ", на ней знак вопроса";
  if (typeof label === "string" && pointName.test(label)) return `, она обозначена буквой ${label}`;
  return `, на ней написано «${words(label, undefined, "ru")}»`;
}

function describeRu(s: ShadeScene, fig: Figure, tongue: Tongue): string {
  const unit = unitIn(s.unit, tongue);
  const out = [`${sayFrameRu(s, fig)} Фигура нарисована в масштабе.`];
  const letters = shownLetters(s, fig);
  if (centred(fig) && (letters.includes("O") || usesCentre(s, fig))) out.push("O — её центр.");
  for (const p of ownPoints(s, fig)) out.push(sayPointRu(s, fig, p));
  const places = placesOf(s, fig);
  if (places) out.push(...sayPlacesRu(places));
  if (letters.length === 0) out.push("Буквы на картинке не написаны, здесь ими названы точки.");
  const unlettered = bare(s, fig);
  if (unlettered.length > 0)
    out.push(
      unlettered.length === 1
        ? `У точки ${unlettered[0]} на картинке буквы нет.`
        : `У точек ${listRu(unlettered)} на картинке букв нет.`,
    );
  (s.curves ?? []).forEach((c, k) => {
    if (c.line)
      out.push(`${c.dashed ? "Пунктирная линия" : "Линия"} соединяет ${c.line[0]} и ${c.line[1]}.`);
    else if (c.polygon)
      out.push(
        `${c.dashed ? "Пунктирные линии" : "Линии"} соединяют ${listRu(c.polygon)} и возвращаются к ${c.polygon[0]}.`,
      );
    else if (c.circle) {
      const through = c.through ?? (asksLength(s) ? circleThrough(s, fig, k) : undefined);
      const circle = `${c.dashed ? "пунктирная окружность" : "окружность"} с центром ${c.circle}`;
      const how = through
        ? `проходит через ${through}`
        : `имеет радиус ${words(c.radius!, unit, "ru")}`;
      out.push(
        through === undefined && asksLength(s)
          ? `Нарисована ${circle}.`
          : `${capital(circle)} ${how}.`,
      );
    } else {
      const { degrees, loose } = fig.curves[k]!.pieces[0]!.arc!;
      const arc = loose ? "дуга" : arcWordsRu(degrees);
      out.push(
        `${arc[0]!.toUpperCase()}${arc.slice(1)} с центром ${c.arc} идёт ${c.dashed ? "пунктиром " : ""}${wayRu(degrees)} от ${c.from} к ${c.to}.`,
      );
    }
  });
  s.regions.forEach((r, k) => {
    const color = colorsRu[colorOf(r)].f;
    const region = fig.regions[k]!;
    const holes = (r.holes ?? []).map(
      (h, j) => `, с отверстием ${sayBoundaryRu(h, region.holes[j]!)}`,
    );
    out.push(
      `${color[0]!.toUpperCase()}${color.slice(1)} область ${sayBoundaryRu(r.path, region.outer)}${holes.join("")}${sayLabelRu(r.label)}.`,
    );
  });
  for (const l of s.lengths ?? []) {
    // A length has a label, ticks or both.
    const ticks = l.ticks ? counted(l.ticks, tick) : "";
    if (l.label === undefined) {
      out.push(`На отрезке от ${l.from} до ${l.to} ${ticks}.`);
      continue;
    }
    const marked = l.label === "?" ? "знаком вопроса" : `«${words(l.label, unit, "ru")}»`;
    out.push(
      `Отрезок от ${l.from} до ${l.to} подписан ${marked}${ticks ? `, на нём ${ticks}` : ""}.`,
    );
  }
  if ((s.lengths ?? []).some((l) => l.ticks))
    out.push("Отрезки с одинаковым числом чёрточек равны.");
  return out.join(" ");
}
