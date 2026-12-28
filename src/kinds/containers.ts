import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, type Tongue } from "../lang.ts";
import { type Pen, textWidth } from "../pen.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems, text } from "../read.ts";
import { colorsRu, counted, formOf, type Noun, noun } from "../ru.ts";
import { type ColorName, colorNames, colors, faint, ink, isColor, outline } from "../style.ts";
import { n, type P, poly } from "../svg.ts";
import { article } from "../words.ts";
import { mix } from "./cubes.ts";

/**
 * Containers: vessels that hold a liquid — jugs, glasses, bottles, buckets,
 * tanks — each with its capacity, in rows of steps. The first row is the
 * start; each next row shows the arrows of its pours, from a vessel, or from
 * the tap, into another vessel, or out into the sink, and the levels after
 * them. A level is drawn exactly: a vessel neither empty nor full shows its
 * marks, a line every so many units, or its amount in words, and the check
 * proves that every row's levels follow from the row above and its pours.
 */
export const vesselTypes = ["jug", "glass", "bottle", "bucket", "tank"] as const;
export type VesselType = (typeof vesselTypes)[number];
export type Vessel = {
  type: VesselType;
  capacity: number;
  label?: string;
  ask?: boolean;
  color?: ColorName;
};
export type Pour = { from: number | "tap"; to: number | "out"; amount?: number; label?: string };
export type Level = number | "?";
export type Step = { levels: Level[]; pours?: Pour[]; label?: string };
export type ContainersScene = {
  kind: "containers";
  vessels: Vessel[];
  steps: Step[];
  unit?: string;
  liquid?: ColorName;
  marks?: boolean | number;
  amounts?: boolean;
};

/** markStep is how many units lie between two marks; 0 where a scene has none. */
function markStep(s: { marks?: unknown }): number {
  return s.marks === true ? 1 : typeof s.marks === "number" ? s.marks : 0;
}

const room = 640 - 2 * margin;
const columnGap = 24;
const stationW = 64;
/**
 * The look of each vessel: the height of its body to its width, its widest
 * body, how far its wall goes above the capacity line (brim), what stands
 * above the brim (crown) and below the bottom (foot), and what it carries on
 * each side.
 */
const shapes: Record<
  VesselType,
  {
    aspect: number;
    most: number;
    brim: number;
    crown: number;
    foot: number;
    left: number;
    right: number;
    color: ColorName;
  }
> = {
  glass: { aspect: 1.25, most: 66, brim: 7, crown: 0, foot: 8, left: 0, right: 0, color: "blue" },
  bottle: { aspect: 2, most: 58, brim: 0, crown: 50, foot: 0, left: 0, right: 0, color: "red" },
  jug: { aspect: 1.2, most: 92, brim: 10, crown: 5, foot: 0, left: 10, right: 26, color: "blue" },
  bucket: {
    aspect: 0.95,
    most: 104,
    brim: 6,
    crown: 26,
    foot: 0,
    left: 0,
    right: 0,
    color: "orange",
  },
  tank: { aspect: 1.15, most: 140, brim: 8, crown: 3, foot: 18, left: 0, right: 18, color: "gray" },
};
const glassTint = "#e7f4fd";
const line = { stroke: ink, "stroke-width": outline, "stroke-linejoin": "round" } as const;

/**
 * The height of the tallest body in a picture of so many rows, and on a narrow sheet, where many
 * rows of bodies so tall would not stay on the screen.
 */
const bodies = [180, 180, 140, 112, 92, 80, 72];
const lowBodies = [180, 180, 140, 96, 62, 56, 52];

/** tallest is the height of the tallest body in a picture of so many rows, low for a narrow sheet. */
function tallest(rows: number, low: boolean): number {
  const most = low ? lowBodies : bodies;
  return most[Math.min(rows, most.length - 1)]!;
}

type Size = { w: number; h: number };

/**
 * sizes gives each vessel a body whose area is its capacity, in its own
 * shape: the largest as tall as the rows allow and no wider than its kind.
 */
export function sizes(vessels: readonly Vessel[], rows: number, low = false): Size[] {
  const raw = vessels.map((v) => {
    const a = shapes[v.type].aspect;
    const w = Math.sqrt(v.capacity / a);
    return { w, h: a * w };
  });
  const f = Math.min(
    tallest(rows, low) / Math.max(...raw.map((r) => r.h)),
    ...raw.map((r, i) => shapes[vessels[i]!.type].most / r.w),
  );
  const drawn = raw.map((r) => ({ w: Math.max(34, r.w * f), h: Math.max(30, r.h * f) }));
  // Two low bodies at the least size look alike, whatever they hold: then all stay tall.
  const alike = (i: number, j: number) =>
    vessels[i]!.type === vessels[j]!.type &&
    vessels[i]!.capacity !== vessels[j]!.capacity &&
    drawn[i]!.w === drawn[j]!.w &&
    drawn[i]!.h === drawn[j]!.h;
  if (low && drawn.some((_, i) => drawn.some((_, j) => alike(i, j)))) return sizes(vessels, rows);
  return drawn;
}

/** walls are a body's left and right x at a height up it, a glass and a bucket wider at the top. */
function walls(type: VesselType, { w, h }: Size): (up: number) => [number, number] {
  const taper = type === "glass" ? 0.09 : type === "bucket" ? 0.1 : 0;
  const top = h + shapes[type].brim;
  return (up) => {
    const inset = taper * w * (1 - up / top);
    return [inset, w - inset];
  };
}

function columnWidth(v: Vessel, size: Size, label: string): number {
  const s = shapes[v.type];
  return Math.max(s.left + size.w + s.right, textWidth(label, 15) + 6);
}

// A unit in Russian: a noun that takes its number's form, or an abbreviation that takes none.
const unitsRu: Readonly<Record<string, Noun | string>> = {
  cups: noun("f", "чашка", "чашки", "чашек", "чашки"),
  glasses: noun("m", "стакан", "стакана", "стаканов", "стаканы"),
  l: "л",
  dl: "дл",
  ml: "мл",
};

/**
 * amountOf writes an amount with the scene's unit in the tongue: "3 l" is "3 л", "2 cups" "2
 * чашки"; another unit is the scene's own text, translated by the tongue or refused.
 */
function amountOf(amount: number | "?", unit: string | undefined, tongue: Tongue): string {
  if (!unit) return String(amount);
  if (tongue.lang === "en") return `${amount} ${unit}`;
  const ru = unitsRu[unit];
  if (ru === undefined) return tongue.own(`${amount} ${unit}`);
  return `${amount} ${typeof ru === "string" ? ru : formOf(ru, amount === "?" ? 5 : amount)}`;
}

function capWords(v: Vessel, unit: string | undefined, tongue: Tongue): string {
  return amountOf(v.ask ? "?" : v.capacity, unit, tongue);
}

function labelOf(v: Vessel, unit: string | undefined, tongue: Tongue = english): string {
  return v.label
    ? `${tongue.own(v.label)}: ${capWords(v, unit, tongue)}`
    : capWords(v, unit, tongue);
}

/** rise gives how far above its bottom a vessel's highest point and its mouth stand. */
function rise(v: Vessel, size: Size): { top: number; mouth: number } {
  const s = shapes[v.type];
  const mouth = v.type === "bottle" ? size.h + 50 : size.h + s.brim + (v.type === "tank" ? 3 : 0);
  return { top: size.h + s.brim + s.crown, mouth };
}

/** drawVessel draws a vessel with its level, its body's bottom left at x, y. */
function drawVessel(
  pen: Pen,
  v: Vessel,
  size: Size,
  level: Level,
  x: number,
  y: number,
  scene: ContainersScene,
): void {
  const s = shapes[v.type];
  const { w, h } = size;
  const c = colors[v.color ?? s.color];
  const wall = walls(v.type, size);
  const at = (up: number, side: 0 | 1) => x + wall(up)[side];
  const liquid = colors[scene.liquid ?? "blue"];
  const top = y - h - s.brim;
  const cx = x + w / 2;
  const r = v.type === "glass" || v.type === "bucket" ? 5 : 9;
  /** body runs up the left wall from upTo, round the bottom, and up the right wall. */
  const body = (inset: number, upTo: number) => {
    const rr = Math.max(0, Math.min(r - inset, upTo / 2));
    const yb = y - inset;
    return `M${n(at(upTo, 0) + inset)} ${n(y - upTo)}L${n(at(0, 0) + inset)} ${n(yb - rr)}Q${n(at(0, 0) + inset)} ${n(yb)} ${n(at(0, 0) + inset + rr)} ${n(yb)}H${n(at(0, 1) - inset - rr)}Q${n(at(0, 1) - inset)} ${n(yb)} ${n(at(0, 1) - inset)} ${n(yb - rr)}L${n(at(upTo, 1) - inset)} ${n(y - upTo)}`;
  };
  // what stands behind the body
  if (v.type === "jug") {
    const reach = Math.min(h * 0.8, 84);
    const loop = `M${n(x + w - 2)} ${n(top + 10)}C${n(x + w + 34)} ${n(top + 4)} ${n(x + w + 32)} ${n(top + reach + 4)} ${n(x + w - 2)} ${n(top + reach)}`;
    pen.el("path", {
      d: loop,
      fill: "none",
      stroke: ink,
      "stroke-width": 11,
      "stroke-linecap": "round",
    });
    pen.el("path", {
      d: loop,
      fill: "none",
      stroke: c.fill,
      "stroke-width": 5.5,
      "stroke-linecap": "round",
    });
  }
  if (v.type === "bucket") {
    const arc = `M${n(x + 4)} ${n(top + 2)}C${n(x + 6)} ${n(top - 34)} ${n(x + w - 6)} ${n(top - 34)} ${n(x + w - 4)} ${n(top + 2)}`;
    pen.el("path", {
      d: arc,
      fill: "none",
      stroke: ink,
      "stroke-width": 6,
      "stroke-linecap": "round",
    });
    pen.el("path", {
      d: arc,
      fill: "none",
      stroke: colors.gray.fill,
      "stroke-width": 2.5,
      "stroke-linecap": "round",
    });
  }
  if (v.type === "tank") {
    for (const dx of [w * 0.14, w * 0.86 - 12])
      pen.el("rect", {
        x: x + dx,
        y: y + 2,
        width: 12,
        height: s.foot - 2,
        rx: 3,
        fill: c.dark,
        ...line,
      });
    for (const [stroke, width] of [
      [ink, 9],
      [colors.gray.fill, 4],
    ] as const)
      pen.el("path", {
        d: `M${n(x + w)} ${n(y - 14)}h12v11`,
        fill: "none",
        stroke,
        "stroke-width": width,
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
      });
  }
  // the body, glass to see the liquid through
  let shell = body(0, h + s.brim);
  if (v.type === "jug")
    shell = `M${n(x - 10)} ${n(top - 5)}Q${n(x)} ${n(top + 1)} ${n(x)} ${n(top + 12)}L${n(x)} ${n(y - r)}Q${n(x)} ${n(y)} ${n(x + r)} ${n(y)}H${n(x + w - r)}Q${n(x + w)} ${n(y)} ${n(x + w)} ${n(y - r)}V${n(top)}H${n(x + 14)}Q${n(x + 2)} ${n(top)} ${n(x - 10)} ${n(top - 5)}Z`;
  if (v.type === "bottle") {
    const nw = Math.max(16, w * 0.38);
    shell = `${body(0, h)}Q${n(x + w)} ${n(y - h - 18)} ${n(cx + nw / 2)} ${n(y - h - 20)}V${n(y - h - 38)}H${n(cx - nw / 2)}V${n(y - h - 20)}Q${n(x)} ${n(y - h - 18)} ${n(x)} ${n(y - h)}Z`;
  }
  pen.el("path", { d: shell, fill: glassTint });
  if (v.type === "glass")
    pen.el("path", {
      d: `M${n(at(0, 0))} ${n(y)}H${n(at(0, 1))}V${n(y + s.foot - 5)}Q${n(at(0, 1))} ${n(y + s.foot)} ${n(at(0, 1) - 5)} ${n(y + s.foot)}H${n(at(0, 0) + 5)}Q${n(at(0, 0))} ${n(y + s.foot)} ${n(at(0, 0))} ${n(y + s.foot - 5)}Z`,
      fill: mix(glassTint, ink, 0.14),
    });
  if (typeof level === "number" && level > 0) {
    // With no marks and no amounts a level is empty or full, and a full vessel is full to the rim: the
    // capacity line, a little below it, would read as a vessel not quite full.
    const brimful = level === v.capacity && !scene.amounts && markStep(scene) === 0;
    const up = (h * level) / v.capacity + (brimful ? Math.max(0, s.brim - 2.5) : 0);
    pen.el("path", {
      d: `${body(outline / 2, up)}Z`,
      fill: mix(liquid.fill, "#ffffff", 0.45),
      class: "liquid",
    });
    pen.el("path", {
      d: `M${n(at(up, 0) + outline / 2)} ${n(y - up)}H${n(at(up, 1) - outline / 2)}`,
      stroke: liquid.dark,
      "stroke-width": 2.5,
    });
  }
  const every = markStep(scene);
  if (every > 0)
    for (let k = every; k <= v.capacity; k += every) {
      const up = (h * k) / v.capacity;
      const l = at(up, 0);
      pen.el("path", {
        d: `M${n(l + 1)} ${n(y - up)}H${n(l + ((k / every) % 5 === 0 ? 14 : 9))}`,
        stroke: ink,
        "stroke-width": 2,
        class: "mark",
      });
    }
  if (v.type === "glass")
    pen.el("path", {
      d: `M${n(at(h + s.brim, 0))} ${n(top)}L${n(at(0, 0))} ${n(y + s.foot - 5)}Q${n(at(0, 0))} ${n(y + s.foot)} ${n(at(0, 0) + 5)} ${n(y + s.foot)}H${n(at(0, 1) - 5)}Q${n(at(0, 1))} ${n(y + s.foot)} ${n(at(0, 1))} ${n(y + s.foot - 5)}L${n(at(h + s.brim, 1))} ${n(top)}`,
      fill: "none",
      ...line,
      class: "vessel",
    });
  else pen.el("path", { d: shell, fill: "none", ...line, class: "vessel" });
  // what stands in front: a bucket's rim, a tank's lid, a bottle's cap
  if (v.type === "bucket")
    pen.el("path", {
      d: poly([
        { x: at(h + s.brim, 0) - 2, y: top },
        { x: at(h + s.brim, 1) + 2, y: top },
        { x: at(h + s.brim - 9, 1) + 1, y: top + 9 },
        { x: at(h + s.brim - 9, 0) - 1, y: top + 9 },
      ]),
      fill: c.fill,
      ...line,
    });
  if (v.type === "tank")
    pen.el("rect", { x: x - 3, y: top - 3, width: w + 6, height: 8, rx: 3, fill: c.fill, ...line });
  if (v.type === "bottle") {
    const nw = Math.max(16, w * 0.38);
    pen.el("rect", {
      x: cx - nw / 2 - 3,
      y: y - h - 50,
      width: nw + 6,
      height: 13,
      rx: 3,
      fill: c.fill,
      ...line,
    });
  }
  // the level in words
  if (level === "?") {
    const rr = Math.min(16, h / 2 - 3, w / 2 - 6);
    pen.el("circle", {
      cx,
      cy: y - h / 2,
      r: rr,
      fill: "#ffffff",
      stroke: ink,
      "stroke-width": 2,
      "stroke-dasharray": "4 3",
    });
    pen.text(cx, y - h / 2, "?", { size: Math.max(14, rr * 1.2) });
  } else if (scene.amounts) {
    const up = (h * level) / v.capacity;
    const words = amountOf(level, scene.unit, pen.tongue);
    const yy = up >= 24 ? y - up / 2 : level === 0 ? y - 14 : y - up - 13;
    const ww = textWidth(words, 15) + 8;
    const dx = every > 0 ? 5 : 0;
    pen.el("rect", {
      x: cx - ww / 2 + dx,
      y: yy - 10,
      width: ww,
      height: 20,
      rx: 6,
      fill: "#ffffff",
    });
    pen.text(cx + dx, yy, words, { size: 15 });
  }
}

/** drawTap draws a tap whose spout opens at x, y. */
export function drawTap(pen: Pen, x: number, y: number): void {
  const pipe = `M${n(x - 30)} ${n(y - 16)}H${n(x)}V${n(y - 2)}`;
  for (const [stroke, width] of [
    [ink, 13],
    [colors.gray.fill, 7.5],
  ] as const)
    pen.el("path", {
      d: pipe,
      fill: "none",
      stroke,
      "stroke-width": width,
      "stroke-linejoin": "round",
    });
  pen.el("path", { d: `M${n(x - 12)} ${n(y - 22)}V${n(y - 32)}`, stroke: ink, "stroke-width": 3 });
  pen.el("rect", {
    x: x - 22,
    y: y - 38,
    width: 20,
    height: 7,
    rx: 3,
    fill: colors.red.fill,
    ...line,
    "stroke-width": 2,
    class: "tap",
  });
  pen.el("rect", {
    x: x - 6,
    y: y - 3,
    width: 12,
    height: 5,
    rx: 2,
    fill: colors.gray.dark,
    ...line,
    "stroke-width": 2,
  });
}

/** drawSink draws a sink whose basin opens at x, y. */
function drawSink(pen: Pen, x: number, y: number): void {
  pen.el("path", {
    d: poly([
      { x: x - 28, y },
      { x: x + 28, y },
      { x: x + 20, y: y + 22 },
      { x: x - 20, y: y + 22 },
    ]),
    fill: colors.gray.fill,
    ...line,
    class: "sink",
  });
  pen.el("ellipse", { cx: x, cy: y + 14, rx: 6, ry: 3, fill: ink });
}

/** bend gives the height of the controls that take an arc from a to b through apex halfway. */
function bend(a: P, b: P, apex: number): number {
  return (apex - 0.125 * (a.y + b.y)) / 0.75;
}

/** along gives points of the arc from a to b whose controls stand at height c. */
function along(a: P, b: P, c: number): P[] {
  const c1 = a.x + (b.x - a.x) * 0.08;
  const c2 = b.x - (b.x - a.x) * 0.08;
  return Array.from({ length: 41 }, (_, i) => {
    const t = i / 40;
    const u = 1 - t;
    return {
      x: u * u * u * a.x + 3 * u * u * t * c1 + 3 * u * t * t * c2 + t * t * t * b.x,
      y: u * u * u * a.y + 3 * u * t * c + t * t * t * b.y,
    };
  });
}

export function arrowHead(pen: Pen, x: number, y: number, dx: number, dy: number): void {
  const l = Math.hypot(dx, dy) || 1;
  const ux = dx / l;
  const uy = dy / l;
  const s = 11;
  pen.el("path", {
    d: poly([
      { x, y },
      { x: x - ux * s - uy * s * 0.55, y: y - uy * s + ux * s * 0.55 },
      { x: x - ux * s + uy * s * 0.55, y: y - uy * s - ux * s * 0.55 },
    ]),
    fill: ink,
    ...line,
    "stroke-width": 1.5,
  });
}

/** tag writes a label on a white ground; "?" stands in a dashed box. */
export function tag(pen: Pen, x: number, y: number, label: string, size = 15): void {
  const ask = label === "?";
  const w = Math.max(ask ? 26 : 0, textWidth(label, size) + 10);
  pen.el("rect", {
    x: x - w / 2,
    y: y - 12,
    width: w,
    height: 24,
    rx: 7,
    fill: "#ffffff",
    stroke: ask ? ink : "none",
    "stroke-width": ask ? 2 : undefined,
    "stroke-dasharray": ask ? "4 3" : undefined,
  });
  pen.text(x, y, label, { size });
}

// --- layout --------------------------------------------------------------------------

type Layout = {
  sizes: Size[];
  columns: number[];
  tapX?: number;
  sinkX?: number;
  left: number;
  width: number;
};

function usesTap(s: ContainersScene): boolean {
  return s.steps.some((st) => (st.pours ?? []).some((p) => p.from === "tap"));
}

function usesSink(s: ContainersScene): boolean {
  return s.steps.some((st) => (st.pours ?? []).some((p) => p.to === "out"));
}

/** layout places the columns of a row: the tap, each vessel's body, the sink. */
function layout(s: ContainersScene, tongue: Tongue = english): Layout {
  // Marks need the room of tall bodies to be told apart.
  const low = tongue.narrow && markStep(s) === 0;
  const all = sizes(s.vessels, s.steps.length, low);
  const pad = Math.max(
    0,
    ...s.steps.map((st) => (st.label ? textWidth(tongue.own(st.label), 16) + 14 : 0)),
  );
  let x = pad;
  let tapX: number | undefined;
  if (usesTap(s)) {
    tapX = x + 38;
    x += stationW;
  }
  const columns = s.vessels.map((v, i) => {
    const size = all[i]!;
    const w = columnWidth(v, size, labelOf(v, s.unit, tongue));
    const sh = shapes[v.type];
    const at = x + (w - (sh.left + size.w + sh.right)) / 2 + sh.left;
    x += w + columnGap;
    return at;
  });
  x -= columnGap;
  let sinkX: number | undefined;
  if (usesSink(s)) {
    sinkX = x + 46;
    x += stationW + 12;
  }
  return {
    sizes: all,
    columns,
    ...(tapX === undefined ? {} : { tapX }),
    ...(sinkX === undefined ? {} : { sinkX }),
    left: pad,
    width: x,
  };
}

/** mouthOf is how far from its middle an arrow may leave or reach a vessel's mouth. */
const mouthOf = (v: Vessel, size: Size) =>
  v.type === "bottle" ? 9 : Math.min(26, Math.max(12, size.w * 0.34));

/**
 * mouthShifts gives how far from a vessel's middle each pour of a row leaves it and reaches it, where
 * one vessel both gives and takes: its arrows then stand apart along its mouth, those to the left on
 * its left, a longer one over a shorter, so that an arrow in and an arrow out do not read as one.
 */
function mouthShifts(
  s: ContainersScene,
  pours: readonly Pour[],
  all: readonly Size[],
  middles: readonly number[],
  [tapX, sinkX]: readonly [number, number],
): { from?: number; to?: number }[] {
  const out: { from?: number; to?: number }[] = pours.map(() => ({}));
  s.vessels.forEach((v, i) => {
    const ends = pours.flatMap((p, j): { j: number; end: "from" | "to"; away: number }[] => {
      if (p.from === i + 1) {
        const other = p.to === "out" ? sinkX : middles[p.to - 1]!;
        return [{ j, end: "from", away: other - middles[i]! }];
      }
      if (p.to !== i + 1) return [];
      const other = p.from === "tap" ? tapX : middles[p.from - 1]!;
      return [{ j, end: "to", away: other - middles[i]! }];
    });
    if (new Set(ends.map((e) => e.end)).size < 2) return;
    // From the left of the mouth: the arrows to the left, the shortest first; then those to the right,
    // the longest first. Between the same two vessels the later pour, whose arrow is higher, is the outer.
    ends.sort((a, b) =>
      a.away < 0 !== b.away < 0
        ? a.away - b.away
        : b.away - a.away || (a.away < 0 ? a.j - b.j : b.j - a.j),
    );
    const reach = mouthOf(v, all[i]!);
    ends.forEach((e, k) => {
      out[e.j]![e.end] = -reach + (2 * reach * k) / (ends.length - 1);
    });
  });
  return out;
}

// --- the check -----------------------------------------------------------------------

const nameOf = (s: ContainersScene, i: number) =>
  s.vessels[i]?.label ? `vessel ${s.vessels[i]!.label}` : `vessel ${i + 1}`;

function checkPour(p: unknown, path: string, k: number, problems: Problems): void {
  if (!isObj(p)) {
    problems.push(`${path}: must be a pour, from and to`);
    return;
  }
  only(p, ["from", "to", "amount", "label"], path, problems);
  const end = (value: unknown, word: string, p_: string) => {
    if (value === word) return;
    if (typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > k)
      problems.push(`${p_}: must be a vessel's number, 1 to ${k}, or "${word}"`);
  };
  end(p.from, "tap", `${path}.from`);
  end(p.to, "out", `${path}.to`);
  if (p.from === p.to) problems.push(`${path}.to: must be another vessel than from`);
  if (p.from === "tap" && p.to === "out")
    problems.push(`${path}: the tap pours into a vessel, not out`);
  if (p.amount !== undefined) int(p.amount, `${path}.amount`, problems, 1, 100);
  if (p.label !== undefined) text(p.label, `${path}.label`, problems, 6);
}

/** simulate runs the pours of every step and records where a row's levels disagree. */
function simulate(s: ContainersScene, problems: Problems): void {
  const caps = s.vessels.map((v) => v.capacity);
  let state: (number | undefined)[] = s.steps[0]!.levels.map((l) => (l === "?" ? undefined : l));
  s.steps.forEach((step, k) => {
    if (k === 0) return;
    const now = [...state];
    (step.pours ?? []).forEach((p, j) => {
      const path = `steps[${k}].pours[${j}]`;
      const from = p.from === "tap" ? undefined : p.from - 1;
      const to = p.to === "out" ? undefined : p.to - 1;
      const has = from === undefined ? Number.POSITIVE_INFINITY : now[from];
      const room_ =
        to === undefined
          ? Number.POSITIVE_INFINITY
          : now[to] === undefined
            ? undefined
            : caps[to]! - now[to]!;
      let moved: number | undefined;
      if (p.amount !== undefined) {
        moved = p.amount;
        // A pour that cannot be leaves the vessels unknown, so the rows below raise nothing more.
        if (has !== undefined && p.amount > has) {
          problems.push(`${path}.amount: ${nameOf(s, from!)} holds only ${has}`);
          moved = undefined;
        }
        if (room_ !== undefined && p.amount > room_) {
          problems.push(`${path}.amount: only ${room_} more fits in ${nameOf(s, to!)}`);
          moved = undefined;
        }
      } else if (has !== undefined && room_ !== undefined) moved = Math.min(has, room_);
      if (moved === 0)
        problems.push(
          `${path}: moves nothing, ${has === 0 ? `${nameOf(s, from!)} is empty` : `${nameOf(s, to!)} is full`}`,
        );
      if (from !== undefined)
        now[from] = moved === undefined || now[from] === undefined ? undefined : now[from]! - moved;
      if (to !== undefined)
        now[to] = moved === undefined || now[to] === undefined ? undefined : now[to]! + moved;
    });
    step.levels.forEach((l, i) => {
      if (l === "?") return;
      if (now[i] !== undefined && now[i] !== l)
        problems.push(
          `steps[${k}].levels[${i}]: the pours leave ${now[i]} in ${nameOf(s, i)}, not ${l}`,
        );
      now[i] = l;
    });
    state = now;
  });
}

// --- words -------------------------------------------------------------------------------

/** callOf names a vessel in words: by its label, or by its place among several. */
function callOf(s: ContainersScene, i: number): string {
  return s.vessels[i]!.label ?? (s.vessels.length === 1 ? "the vessel" : `vessel ${i + 1}`);
}

function sayLevels(s: ContainersScene, levels: readonly Level[]): string {
  const u = s.unit ? ` ${s.unit}` : "";
  const said = levels.map((l, i) => {
    const v = s.vessels[i]!;
    const name = callOf(s, i);
    if (l === "?") return `${name} shows a question mark instead of its level`;
    if (l === 0) return `${name} is empty`;
    // A full vessel whose capacity is asked tells its amount only where the picture writes it.
    if (l === v.capacity)
      return v.ask && !s.amounts ? `${name} is full` : `${name} is full with ${l}${u}`;
    return `${name} holds ${l}${u}`;
  });
  return said.length === 1 ? said[0]! : `${said.slice(0, -1).join(", ")} and ${said.at(-1)}`;
}

function sayPour(s: ContainersScene, p: Pour): string {
  const who = (end: number | "tap" | "out") =>
    end === "tap" ? "the tap" : end === "out" ? "the sink" : callOf(s, end - 1);
  const marked =
    p.label !== undefined
      ? p.label === "?"
        ? ", marked with a question mark"
        : `, marked ${p.label}`
      : p.amount !== undefined
        ? `, marked ${p.amount}${s.unit ? ` ${s.unit}` : ""}`
        : "";
  return `from ${who(p.from)} into ${who(p.to)}${marked}`;
}

const vesselsRu: Readonly<Record<VesselType, Noun>> = {
  jug: noun("m", "кувшин", "кувшина", "кувшинов", "кувшины"),
  glass: noun("m", "стакан", "стакана", "стаканов", "стаканы"),
  bottle: noun("f", "бутылка", "бутылки", "бутылок", "бутылки"),
  bucket: noun("n", "ведро", "ведра", "вёдер", "вёдра"),
  tank: noun("m", "бак", "бака", "баков", "баки"),
};
const vesselRu = noun("m", "сосуд", "сосуда", "сосудов", "сосуды");
const unitRu = noun("f", "единица", "единицы", "единиц", "единицы");

/** callRu names a vessel in Russian, "сосуд A" or "сосуд 2", in the case the words need. */
function callRu(
  s: ContainersScene,
  i: number,
  tongue: Tongue,
  form: "nom" | "gen" | "prep",
): string {
  const word = { nom: "сосуд", gen: "сосуда", prep: "сосуде" }[form];
  const label = s.vessels[i]!.label;
  if (label !== undefined) return `${word} ${tongue.own(label)}`;
  return s.vessels.length === 1 ? word : `${word} ${i + 1}`;
}

function sayLevelsRu(s: ContainersScene, levels: readonly Level[], tongue: Tongue): string {
  const said = levels.map((l, i) => {
    const v = s.vessels[i]!;
    if (l === "?") return `у ${callRu(s, i, tongue, "gen")} вместо уровня знак вопроса`;
    const name = callRu(s, i, tongue, "nom");
    if (l === 0) return `${name} пуст`;
    if (l === v.capacity)
      return v.ask && !s.amounts
        ? `${name} полон`
        : `${name} полон: ${amountOf(l, s.unit, tongue)}`;
    return `в ${callRu(s, i, tongue, "prep")} ${amountOf(l, s.unit, tongue)}`;
  });
  // Each vessel is a clause of its own, so a comma stands before the last "и" too.
  return said.length < 2 ? said.join("") : `${said.slice(0, -1).join(", ")}, и ${said.at(-1)}`;
}

function sayPourRu(s: ContainersScene, p: Pour, tongue: Tongue): string {
  const from = p.from === "tap" ? "из крана" : `из ${callRu(s, p.from - 1, tongue, "gen")}`;
  const to = p.to === "out" ? "в раковину" : `в ${callRu(s, p.to - 1, tongue, "nom")}`;
  const marked =
    p.label !== undefined
      ? p.label === "?"
        ? " со знаком вопроса"
        : ` с подписью ${tongue.own(p.label)}`
      : p.amount !== undefined
        ? ` с подписью ${amountOf(p.amount, s.unit, tongue)}`
        : "";
  return `${from} ${to}${marked}`;
}

function describeRu(s: ContainersScene, tongue: Tongue): string {
  const one = s.vessels.length === 1;
  const vessels = s.vessels.map((v, i) => {
    const type = vesselsRu[v.type];
    const what = v.color ? `${colorsRu[v.color][type.g]} ${type.one}` : type.one;
    const cap = v.ask
      ? ", вместо вместимости знак вопроса"
      : ` вместимостью ${amountOf(v.capacity, s.unit, tongue)}`;
    if (one)
      return `${what[0]!.toUpperCase()}${what.slice(1)}${cap}${v.label ? `, подпись ${tongue.own(v.label)}` : ""}`;
    return `${callRu(s, i, tongue, "nom")} — ${what}${cap}`;
  });
  const every = markStep(s);
  const fifth = every > 0 && s.vessels.some((v) => v.capacity >= 5 * every);
  const how = [
    every > 0
      ? `на ${one ? "сосуде" : "каждом сосуде"} деления, шаг делений — ${s.unit ? amountOf(every, s.unit, tongue) : counted(every, unitRu)}${fifth ? ", каждое пятое деление длиннее" : ""}`
      : "",
    s.amounts ? `на ${one ? "сосуде" : "каждом сосуде"} написано, сколько в нём` : "",
  ].filter(Boolean);
  const liquid = `Жидкость ${colorsRu[s.liquid ?? "blue"].f}.`;
  const head = `${one ? vessels[0] : `${counted(s.vessels.length, vesselRu)} в ряд: ${vessels.join("; ")}`}${how.length ? `; ${how.join(", и ")}` : ""}. ${liquid}`;
  const rows = s.steps.map((step, k) => {
    const levels = sayLevelsRu(s, step.levels, tongue);
    const label = step.label === undefined ? undefined : tongue.own(step.label);
    if (label !== undefined && k === 0) return `Ряд ${label}: ${levels}.`;
    if (k === 0) return s.steps.length > 1 ? `В начале ${levels}.` : `Сейчас ${levels}.`;
    const when = label !== undefined ? `Ряд ${label}` : `Шаг ${k}`;
    const pours = (step.pours ?? []).map((p) => sayPourRu(s, p, tongue));
    if (pours.length === 0) return `${when}: ${levels}.`;
    return `${when}: стрелка ${pours.join(", затем стрелка ")}; после ${pours.length > 1 ? "них" : "этого"} ${levels}.`;
  });
  return `${head} ${rows.join(" ")}`;
}

export const containers: Kind = {
  kind: "containers",
  members: ["kind", "vessels", "steps", "unit", "liquid", "marks", "amounts"],
  languages: ["en", "ru"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    if (scene.unit !== undefined) text(scene.unit, "unit", problems, 5);
    if (scene.liquid !== undefined && !isColor(scene.liquid))
      problems.push(`liquid: must be a colour: ${colorNames.join(", ")}`);
    if (scene.amounts !== undefined && typeof scene.amounts !== "boolean")
      problems.push("amounts: must be true or false");
    if (
      scene.marks !== undefined &&
      typeof scene.marks !== "boolean" &&
      !(
        Number.isInteger(scene.marks) &&
        (scene.marks as number) >= 1 &&
        (scene.marks as number) <= 50
      )
    )
      problems.push(
        "marks: must be true (a mark for every unit), false, or a whole number of units from 1 to 50 between marks",
      );
    const every = markStep(scene);
    const vessels = list(scene.vessels, "vessels", problems, 1, 5);
    const caps: number[] = [];
    vessels.forEach((v, i) => {
      const path = `vessels[${i}]`;
      if (!isObj(v)) {
        problems.push(`${path}: must be a vessel with a type and a capacity`);
        caps.push(1);
        return;
      }
      only(v, ["type", "capacity", "label", "ask", "color"], path, problems);
      oneOf(v.type, vesselTypes, `${path}.type`, problems);
      caps.push(int(v.capacity, `${path}.capacity`, problems, 1, 100));
      if (v.label !== undefined) text(v.label, `${path}.label`, problems, 3);
      if (v.ask !== undefined && v.ask !== true)
        problems.push(`${path}.ask: must be true, or left out`);
      if (v.color !== undefined && !isColor(v.color))
        problems.push(`${path}.color: must be a colour: ${colorNames.join(", ")}`);
    });
    const before = problems.length;
    const steps = list(scene.steps, "steps", problems, 1, 6);
    steps.forEach((st, k) => {
      const path = `steps[${k}]`;
      if (!isObj(st)) {
        problems.push(`${path}: must be a step with the levels of the vessels`);
        return;
      }
      only(st, ["levels", "pours", "label"], path, problems);
      if (st.label !== undefined) text(st.label, `${path}.label`, problems, 6);
      const levels = list(st.levels, `${path}.levels`, problems, 0);
      if (Array.isArray(st.levels) && levels.length !== vessels.length)
        problems.push(
          `${path}.levels: must hold one level for each of the ${vessels.length} vessels`,
        );
      levels.forEach((l, i) => {
        if (l === "?" || i >= caps.length) return;
        const cap = caps[i]!;
        if (typeof l !== "number" || !Number.isInteger(l) || l < 0 || l > cap) {
          problems.push(`${path}.levels[${i}]: must be a whole number from 0 to ${cap}, or "?"`);
          return;
        }
        if (l > 0 && l < cap && scene.amounts !== true) {
          if (every === 0)
            problems.push(
              `${path}.levels[${i}]: a vessel neither empty nor full cannot be read; set marks or amounts`,
            );
          else if (l % every !== 0)
            problems.push(
              `${path}.levels[${i}]: stands between two marks, one every ${every}; set amounts, or a level on a mark`,
            );
        }
      });
      if (st.pours !== undefined) {
        if (k === 0) problems.push(`${path}.pours: the first step is the start; it has no pours`);
        list(st.pours, `${path}.pours`, problems, 1, 3).forEach((p, j) => {
          checkPour(p, `${path}.pours[${j}]`, vessels.length, problems);
        });
      }
    });
    if (problems.length > 0) return;
    const s = scene as unknown as ContainersScene;
    if (every > 0) {
      const all = sizes(s.vessels, s.steps.length);
      s.vessels.forEach((v, i) => {
        if ((all[i]!.h * every) / v.capacity < 6)
          problems.push(
            `vessels[${i}].capacity: too many marks for its size; leave marks out, or use smaller capacities`,
          );
      });
    }
    if (layout(s).width > room)
      problems.push(
        "vessels: too wide side by side; use fewer or narrower vessels, or shorter labels",
      );
    if (problems.length > before) return;
    simulate(s, problems);
  },
  draw(scene: Obj, pen: Pen) {
    const s = scene as unknown as ContainersScene;
    const lay = layout(s, pen.tongue);
    const width = lay.width + 2 * margin;
    const x0 = margin;
    const reach = Math.max(
      ...s.vessels.map((v, i) => lay.sizes[i]!.h + shapes[v.type].brim + shapes[v.type].crown),
    );
    const low = Math.max(...s.vessels.map((v) => shapes[v.type].foot));
    // Many rows show the vessels' names and capacities under the first row only.
    const named = (k: number) => k === 0 || s.steps.length < 3;
    const middle = (i: number) => x0 + lay.columns[i]! + lay.sizes[i]!.w / 2;
    let y = margin;
    s.steps.forEach((step, k) => {
      const pours = step.pours ?? [];
      // The row is laid out on a base line at 0 first, then moved down to its place.
      const ups = s.vessels.map((v, i) => rise(v, lay.sizes[i]!));
      const extent = s.vessels.map((v, i) => {
        const sh = shapes[v.type];
        const l = x0 + lay.columns[i]! - sh.left;
        return { l, r: l + sh.left + lay.sizes[i]!.w + sh.right };
      });
      const tapAt = { x: x0 + (lay.tapX ?? 0), y: 10 - reach };
      const sinkAt = { x: x0 + (lay.sinkX ?? 0), y: low - 22 };
      const middles = s.vessels.map((_, i) => middle(i));
      const shift = mouthShifts(s, pours, lay.sizes, middles, [tapAt.x, sinkAt.x]);
      const arcs = pours.map((p, j) => {
        const start =
          p.from === "tap"
            ? { x: tapAt.x, y: tapAt.y + 8 }
            : { x: middle(p.from - 1), y: -ups[p.from - 1]!.mouth };
        const end =
          p.to === "out"
            ? { x: sinkAt.x, y: sinkAt.y + 2 }
            : { x: middle(p.to - 1), y: -ups[p.to - 1]!.mouth };
        const dir = end.x > start.x ? 1 : -1;
        const a = { x: start.x + (shift[j]!.from ?? dir * 8), y: start.y - 5 };
        const b = { x: end.x + (shift[j]!.to ?? -dir * 8), y: end.y - 5 };
        const words =
          p.label !== undefined
            ? pen.tongue.own(p.label)
            : p.amount !== undefined
              ? amountOf(p.amount, s.unit, pen.tongue)
              : "";
        const ends = [p.from, p.to].filter((e) => typeof e === "number").map((e) => e - 1);
        return { j, a, b, lo: Math.min(a.x, b.x), hi: Math.max(a.x, b.x), ends, words };
      });
      // Each arc stands over the vessels it passes, a shorter one lower, one that spans another above it.
      const placed: { lo: number; hi: number; apex: number }[] = [];
      const drawn = new Map<number, { apex: number; c: number; path: P[] }>();
      for (const arc of [...arcs].sort((u, v) => u.hi - u.lo - (v.hi - v.lo) || u.j - v.j)) {
        const under = extent.flatMap((e, i) => (e.l <= arc.hi && e.r >= arc.lo ? [i] : []));
        let apex = Math.min(arc.a.y, arc.b.y, ...under.map((i) => -ups[i]!.top)) - 28;
        for (const o of placed)
          if (o.lo < arc.hi && arc.lo < o.hi) apex = Math.min(apex, o.apex - 28);
        const between = under.filter((i) => !arc.ends.includes(i));
        let c = bend(arc.a, arc.b, apex);
        let path = along(arc.a, arc.b, c);
        const clears = () =>
          between.every((i) =>
            path.every(
              (q) => q.x < extent[i]!.l - 4 || q.x > extent[i]!.r + 4 || q.y <= -ups[i]!.top - 10,
            ),
          );
        for (let tries = 0; tries < 40 && !clears(); tries++) {
          apex -= 6;
          c = bend(arc.a, arc.b, apex);
          path = along(arc.a, arc.b, c);
        }
        placed.push({ lo: arc.lo, hi: arc.hi, apex });
        drawn.set(arc.j, { apex, c, path });
      }
      const tops = [
        ...ups.map((u) => -u.top),
        ...(pours.some((p) => p.from === "tap") ? [tapAt.y - 40] : []),
        ...arcs.flatMap((arc) => {
          const d = drawn.get(arc.j)!;
          return [...d.path.map((q) => q.y - 2), ...(arc.words ? [d.apex - 13] : [])];
        }),
      ];
      const base = y - Math.min(...tops);
      const sub = pen.sub();
      s.vessels.forEach((v, i) => {
        drawVessel(sub, v, lay.sizes[i]!, step.levels[i]!, x0 + lay.columns[i]!, base, s);
      });
      pen.add(sub.markup());
      pen.el("path", {
        d: `M${n(x0 + lay.left - 4)} ${n(base + low + 2)}H${n(x0 + lay.width + 4)}`,
        stroke: faint,
        "stroke-width": 3,
        "stroke-linecap": "round",
      });
      if (named(k))
        s.vessels.forEach((v, i) => {
          pen.text(middle(i), base + low + 20, labelOf(v, s.unit, pen.tongue), { size: 15 });
        });
      if (step.label)
        pen.text(
          x0,
          base - lay.sizes.reduce((m, z) => Math.max(m, z.h), 0) / 2,
          pen.tongue.own(step.label),
          {
            size: 16,
            anchor: "start",
          },
        );
      if (pours.some((p) => p.from === "tap")) drawTap(pen, tapAt.x, base + tapAt.y);
      if (pours.some((p) => p.to === "out")) drawSink(pen, sinkAt.x, base + sinkAt.y);
      for (const arc of arcs) {
        const { apex, c } = drawn.get(arc.j)!;
        const { a, b } = arc;
        const c1x = a.x + (b.x - a.x) * 0.08;
        const c2x = b.x - (b.x - a.x) * 0.08;
        pen.el("path", {
          d: `M${n(a.x)} ${n(base + a.y)}C${n(c1x)} ${n(base + c)} ${n(c2x)} ${n(base + c)} ${n(b.x)} ${n(base + b.y)}`,
          fill: "none",
          stroke: ink,
          "stroke-width": 2.5,
          "stroke-linecap": "round",
          class: "pour",
        });
        arrowHead(pen, b.x, base + b.y, b.x - c2x, b.y - c);
        if (arc.words) tag(pen, (a.x + b.x) / 2, base + apex, arc.words);
      }
      y =
        base +
        low +
        (named(k) ? 32 : 8) +
        (k < s.steps.length - 1 ? (pen.tongue.narrow ? 6 : 14) : 0);
    });
    return { width, height: y + margin };
  },
  describe(scene: Obj, tongue: Tongue = english) {
    const s = scene as unknown as ContainersScene;
    if (tongue.lang === "ru") return describeRu(s, tongue);
    const u = s.unit ? ` ${s.unit}` : "";
    const one = s.vessels.length === 1;
    const liquid = `${colors[s.liquid ?? "blue"].word} liquid`;
    const vessels = s.vessels.map((v, i) => {
      const what = article(`${v.color ? `${colors[v.color].word} ` : ""}${v.type}`);
      const cap = v.ask
        ? "with a question mark instead of its capacity"
        : `that holds ${v.capacity}${u}`;
      if (one)
        return `${what[0]!.toUpperCase()}${what.slice(1)} ${cap}${v.label ? `, named ${v.label}` : ""}, with ${liquid}`;
      return `${callOf(s, i)}, ${what} ${cap}`;
    });
    const every = markStep(s);
    const fifth = every > 0 && s.vessels.some((v) => v.capacity >= 5 * every);
    const how = [
      every > 0
        ? `${one ? "it has" : "each vessel has"} a mark every ${every}${u || (every === 1 ? " unit" : " units")}${fifth ? ", every fifth mark longer" : ""}`
        : "",
      s.amounts ? `the amount in ${one ? "it" : "each"} is written on it` : "",
    ].filter(Boolean);
    const head = `${one ? vessels[0] : `${s.vessels.length} vessels side by side with ${liquid}: ${vessels.join("; ")}`}${how.length ? `; ${how.join(", and ")}` : ""}.`;
    const rows = s.steps.map((step, k) => {
      const levels = sayLevels(s, step.levels);
      if (step.label && k === 0) return `Row ${step.label}: ${levels}.`;
      if (k === 0) return s.steps.length > 1 ? `At the start, ${levels}.` : `Now ${levels}.`;
      const when = step.label ? `Row ${step.label}` : `Step ${k}`;
      const pours = (step.pours ?? []).map((p) => sayPour(s, p));
      if (pours.length === 0) return `${when}: ${levels}.`;
      return `${when}: an arrow ${pours.join(", then an arrow ")}; after ${pours.length > 1 ? "them" : "it"}, ${levels}.`;
    });
    return `${head} ${rows.join(" ")}`;
  },
};
