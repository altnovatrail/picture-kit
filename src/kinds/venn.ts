import { SceneError } from "../error.ts";
import type { Drawn, Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, type Tongue } from "../lang.ts";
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
import { colorsRu, listRu } from "../ru.ts";
import {
  type ColorName,
  colorNames,
  colors,
  ink,
  isColor,
  outline,
  soft,
  textOn,
} from "../style.ts";
import type { P } from "../svg.ts";
import { checkThing, count, drawThing, nounOf, sameThing, type Thing, wordOf } from "../things.ts";
import { article } from "../words.ts";

/**
 * A Venn or Euler diagram: one to three circles, each a set with a label and
 * a colour of its own, arranged by a layout — overlapping, one inside
 * another, apart, in a chain —, and maybe a box around them, the whole that
 * the sets are taken from. A part of the picture is named by the sets it is
 * inside, "in": [1, 2] for inside sets 1 and 2 and no other, "in": [] for the
 * box outside every circle. A part holds a number, a "?", texts or things;
 * the picture puts each in a place of its own, whole inside its part and
 * clear of every line, so a part shows exactly what the scene says.
 */
export const vennLayouts = ["overlap", "inside", "apart", "chain", "nested"] as const;
export type VennLayout = (typeof vennLayouts)[number];
export type VennSet = { label?: string; thing?: Thing; color?: ColorName };
export type Text = string | { ask: true };
export type Region = { in: number[]; count?: number; texts?: Text[]; things?: Thing[]; ask?: true };
export type VennScene = {
  kind: "venn";
  sets: VennSet[];
  layout?: VennLayout;
  regions?: Region[];
  box?: true | string;
};

type Circle = { x: number; y: number; r: number };
type Rect = { x0: number; y0: number; x1: number; y1: number };
type Shape = {
  /** The circles in units of the radius: centre x, centre y, radius. */
  circles: [number, number, number][];
  /** Where each label sits on its circle, in degrees clockwise from the right. */
  angles: number[];
  /** The parts the picture has, each the list of the sets it is inside. */
  parts: number[][];
};

const shapes: Record<string, Shape> = {
  "1": { circles: [[0, 0, 1]], angles: [270], parts: [[1], []] },
  "2 overlap": {
    circles: [
      [-0.56, 0, 1],
      [0.56, 0, 1],
    ],
    angles: [235, 305],
    parts: [[1], [1, 2], [2], []],
  },
  "2 inside": {
    circles: [
      [0, 0, 1.25],
      [0.4, 0.12, 0.68],
    ],
    angles: [232, 270],
    parts: [[1], [1, 2], []],
  },
  "2 apart": {
    circles: [
      [-1.14, 0, 1],
      [1.14, 0, 1],
    ],
    angles: [270, 270],
    parts: [[1], [2], []],
  },
  "3 overlap": {
    circles: [
      [-0.56, -0.323, 1],
      [0.56, -0.323, 1],
      [0, 0.647, 1],
    ],
    angles: [222, 318, 90],
    parts: [[1], [1, 2], [2], [1, 3], [1, 2, 3], [2, 3], [3], []],
  },
  "3 chain": {
    circles: [
      [-1.3, 0, 1],
      [0, 0, 1],
      [1.3, 0, 1],
    ],
    angles: [235, 270, 305],
    parts: [[1], [1, 2], [2], [2, 3], [3], []],
  },
  "3 nested": {
    circles: [
      [0, 0, 1.5],
      [0.33, 0.08, 1.02],
      [0.62, 0.14, 0.56],
    ],
    angles: [238, 255, 270],
    parts: [[1], [1, 2], [1, 2, 3], []],
  },
  "3 apart": {
    circles: [
      [-2.25, 0, 1],
      [0, 0, 1],
      [2.25, 0, 1],
    ],
    angles: [270, 270, 270],
    parts: [[1], [2], [3], []],
  },
  "3 inside": {
    circles: [
      [0, 0, 1.65],
      [-0.78, 0.12, 0.7],
      [0.78, 0.12, 0.7],
    ],
    angles: [270, 262, 278],
    parts: [[1], [1, 2], [1, 3], []],
  },
};

/** The layouts each number of sets may have. */
const layoutsOf: Record<number, readonly VennLayout[]> = {
  1: [],
  2: ["overlap", "inside", "apart"],
  3: ["overlap", "chain", "nested", "apart", "inside"],
};
const defaultColors: ColorName[] = ["blue", "yellow", "red"];
const mostItems = 12;
const labelMost = 16;
const boxMost = 16;
const textMost = 5;
const thingSize = 34;
const pillH = 30;
const labelSize = 16;
/** The least distance between what a part holds and any line. */
const gap = 4;
const boxPad = 20;
const widest = 640;

function shapeOf(v: VennScene): Shape {
  const k = v.sets.length;
  return shapes[k === 1 ? "1" : `${k} ${v.layout ?? "overlap"}`]!;
}

/** partsOf lists the parts the picture of a scene has, each the list of the sets it is inside. */
export function partsOf(v: VennScene): number[][] {
  return shapeOf(v).parts;
}

function maskOf(sets: readonly number[]): number {
  return sets.reduce((m, s) => m | (1 << (s - 1)), 0);
}

function colorOf(v: VennScene, i: number): ColorName {
  return v.sets[i]!.color ?? defaultColors[i]!;
}

// --- geometry -------------------------------------------------------------

function overlaps(a: Rect, b: Rect, pad = 0): boolean {
  return a.x0 < b.x1 + pad && b.x0 < a.x1 + pad && a.y0 < b.y1 + pad && b.y0 < a.y1 + pad;
}

function around(p: P, hw: number, hh: number): Rect {
  return { x0: p.x - hw, y0: p.y - hh, x1: p.x + hw, y1: p.y + hh };
}

function union(rects: readonly Rect[]): Rect {
  return {
    x0: Math.min(...rects.map((r) => r.x0)),
    y0: Math.min(...rects.map((r) => r.y0)),
    x1: Math.max(...rects.map((r) => r.x1)),
    y1: Math.max(...rects.map((r) => r.y1)),
  };
}

function circleBox(c: Circle): Rect {
  return { x0: c.x - c.r, y0: c.y - c.r, x1: c.x + c.r, y1: c.y + c.r };
}

/** pillWidth is the width of a set's label: its thing, then its words. */
function pillWidth(s: VennSet): number {
  const words = s.label ? textWidth(s.label, labelSize) : 0;
  return 24 + (s.thing !== undefined ? 24 + (s.label ? 6 : 0) : 0) + words;
}

type Layout = {
  circles: Circle[];
  pills: (Rect | undefined)[];
  box: Rect | undefined;
  tab: Rect | undefined;
};

function layoutAt(v: VennScene, R: number, extra: number): Layout {
  const shape = shapeOf(v);
  const circles = shape.circles.map(([x, y, r]) => ({ x: x * R, y: y * R, r: r * R }));
  const pills = v.sets.map((s, i) => {
    if (s.label === undefined && s.thing === undefined) return undefined;
    const c = circles[i]!;
    const a = (shape.angles[i]! * Math.PI) / 180;
    return around(
      { x: c.x + c.r * Math.cos(a), y: c.y + c.r * Math.sin(a) },
      pillWidth(s) / 2,
      pillH / 2,
    );
  });
  const drawn = union([...circles.map(circleBox), ...pills.filter((p) => p !== undefined)]);
  if (v.box === undefined) return { circles, pills, box: undefined, tab: undefined };
  const label = typeof v.box === "string" ? v.box : undefined;
  const box = {
    x0: drawn.x0 - boxPad,
    y0: drawn.y0 - boxPad - (label ? 12 : 0),
    x1: drawn.x1 + boxPad,
    y1: drawn.y1 + boxPad + extra,
  };
  const tab = label
    ? {
        x0: box.x0 + 14,
        y0: box.y0 - 14,
        x1: box.x0 + 14 + textWidth(label, labelSize) + 22,
        y1: box.y0 + 14,
      }
    : undefined;
  return { circles, pills, box, tab };
}

/** extentOf is everything a layout draws, before its contents. */
function extentOf(l: Layout): Rect {
  if (l.box) return l.tab ? union([l.box, l.tab]) : l.box;
  return union([...l.circles.map(circleBox), ...l.pills.filter((p) => p !== undefined)]);
}

/** fits tells whether a box lies whole in a part, gap away from every line and label. */
function fits(r: Rect, mask: number, l: Layout): boolean {
  for (let i = 0; i < l.circles.length; i++) {
    const c = l.circles[i]!;
    if (mask & (1 << i)) {
      // Inside a circle: its farthest point from the centre is a corner.
      for (const x of [r.x0, r.x1])
        for (const y of [r.y0, r.y1]) if (Math.hypot(x - c.x, y - c.y) > c.r - gap) return false;
    } else {
      // Outside a circle: its nearest point to the centre.
      const nx = Math.min(Math.max(c.x, r.x0), r.x1);
      const ny = Math.min(Math.max(c.y, r.y0), r.y1);
      if (Math.hypot(nx - c.x, ny - c.y) < c.r + gap) return false;
    }
  }
  if (mask === 0) {
    const b = l.box;
    if (!b) return false;
    if (r.x0 < b.x0 + gap || r.y0 < b.y0 + gap || r.x1 > b.x1 - gap || r.y1 > b.y1 - gap)
      return false;
  }
  for (const o of [...l.pills, l.tab]) if (o && overlaps(r, o, gap)) return false;
  return true;
}

/** areaOf is a rectangle that holds a part. */
function areaOf(mask: number, l: Layout): Rect {
  if (mask === 0) return l.box!;
  const boxes = l.circles.filter((_, i) => mask & (1 << i)).map(circleBox);
  return {
    x0: Math.max(...boxes.map((b) => b.x0)),
    y0: Math.max(...boxes.map((b) => b.y0)),
    x1: Math.min(...boxes.map((b) => b.x1)),
    y1: Math.min(...boxes.map((b) => b.y1)),
  };
}

/** poleOf is the point of a part farthest from its lines, where one thing sits best. */
function poleOf(mask: number, l: Layout): P {
  const a = areaOf(mask, l);
  let best = { x: (a.x0 + a.x1) / 2, y: (a.y0 + a.y1) / 2 };
  let most = Number.NEGATIVE_INFINITY;
  for (let y = a.y0; y <= a.y1; y += 3)
    for (let x = a.x0; x <= a.x1; x += 3) {
      let room = Number.POSITIVE_INFINITY;
      let inside = true;
      l.circles.forEach((c, i) => {
        const d = Math.hypot(x - c.x, y - c.y);
        const want = (mask & (1 << i)) !== 0;
        if (want !== d < c.r) inside = false;
        room = Math.min(room, Math.abs(d - c.r));
      });
      for (const o of [...l.pills, l.tab])
        if (o) {
          const dx = Math.max(o.x0 - x, 0, x - o.x1);
          const dy = Math.max(o.y0 - y, 0, y - o.y1);
          room = Math.min(room, Math.hypot(dx, dy));
        }
      if (mask === 0 && l.box)
        room = Math.min(room, x - l.box.x0, l.box.x1 - x, y - l.box.y0, l.box.y1 - y);
      if (inside && room > most) {
        most = room;
        best = { x, y };
      }
    }
  return best;
}

/** slotsOf lists the places of a lattice where a box of hw by hh fits whole in a part. */
function slotsOf(mask: number, l: Layout, hw: number, hh: number): P[] {
  const a = areaOf(mask, l);
  const px = 2 * hw + 8;
  const py = 2 * hh + 8;
  let best: P[] = [];
  for (const oy of [0, py / 2])
    for (const ox of [0, px / 3, (2 * px) / 3]) {
      const found: P[] = [];
      for (let row = 0, y = a.y0 + hh + oy; y <= a.y1 - hh; row++, y += py)
        for (let x = a.x0 + hw + ox + (row % 2 === 1 ? px / 2 : 0); x <= a.x1 - hw; x += px)
          if (fits(around({ x, y }, hw, hh), mask, l)) found.push({ x, y });
      if (found.length > best.length) best = found;
    }
  return best;
}

/** sizeOf is the half width and half height of the box each item of a part takes. */
function sizeOf(region: Region): { hw: number; hh: number } {
  if (region.ask) return { hw: 19, hh: 19 };
  if (region.count !== undefined)
    return { hw: textWidth(String(region.count), 26) / 2 + 3, hh: 14 };
  if (region.texts) {
    const asks = region.texts.some((t) => typeof t !== "string");
    const widest_ = Math.max(
      ...region.texts.map((t) => (typeof t === "string" ? textWidth(t, 20) : 30)),
    );
    return { hw: widest_ / 2 + 4, hh: asks ? 16 : 12 };
  }
  return { hw: thingSize / 2, hh: thingSize / 2 };
}

function itemsOf(region: Region): number {
  if (region.texts) return region.texts.length;
  if (region.things) return region.things.length;
  return region.count !== undefined || region.ask ? 1 : 0;
}

/**
 * placeIn finds a place for each item of a part: a single item at the
 * part's pole when it fits there; else the places of a lattice nearest the
 * pole (the box's lower right corner outside every circle), the group then
 * moved as far toward the pole as it still fits.
 */
function placeIn(region: Region, l: Layout): { at: P[]; room: number } {
  const mask = maskOf(region.in);
  const k = itemsOf(region);
  const { hw, hh } = sizeOf(region);
  if (k === 0) return { at: [], room: 0 };
  const pole = mask === 0 ? { x: l.box!.x1, y: l.box!.y1 } : poleOf(mask, l);
  if (k === 1 && mask !== 0 && fits(around(pole, hw, hh), mask, l)) return { at: [pole], room: 1 };
  const slots = slotsOf(mask, l, hw, hh);
  if (slots.length < k) return { at: [], room: slots.length };
  const near = [...slots]
    .sort(
      (a, b) =>
        Math.hypot(a.x - pole.x, a.y - pole.y) - Math.hypot(b.x - pole.x, b.y - pole.y) ||
        a.y - b.y ||
        a.x - b.x,
    )
    .slice(0, k)
    .sort((a, b) => a.y - b.y || a.x - b.x);
  if (mask === 0) return { at: near, room: slots.length };
  const cx = near.reduce((s, p) => s + p.x, 0) / k;
  const cy = near.reduce((s, p) => s + p.y, 0) / k;
  for (const t of [1, 0.75, 0.5, 0.25]) {
    const moved = near.map((p) => ({ x: p.x + (pole.x - cx) * t, y: p.y + (pole.y - cy) * t }));
    if (moved.every((p) => fits(around(p, hw, hh), mask, l)))
      return { at: moved, room: slots.length };
  }
  return { at: near, room: slots.length };
}

type Plan = Layout & { R: number; at: P[][]; short: { region: number; room: number }[] };

/**
 * bandOf lays the things or texts outside every circle out in rows along
 * the bottom of the box, below every circle and label, as even as can be.
 */
function bandOf(region: Region, box: Rect, top: number): { at: P[]; height: number } {
  const k = itemsOf(region);
  const { hw, hh } = sizeOf(region);
  const pitch = 2 * hw + 12;
  const perRow = Math.max(1, Math.floor((box.x1 - box.x0 - 24) / pitch));
  const rows = Math.ceil(k / perRow);
  const rowH = 2 * hh + 10;
  const at: P[] = [];
  const middle = (box.x0 + box.x1) / 2;
  for (let r = 0; r < rows; r++) {
    const m = Math.floor(k / rows) + (r < k % rows ? 1 : 0);
    for (let i = 0; i < m; i++)
      at.push({ x: middle + (i - (m - 1) / 2) * pitch, y: top + (r + 0.5) * rowH });
  }
  return { at, height: rows * rowH };
}

function planAt(v: VennScene, R: number): Plan {
  let l = layoutAt(v, R, 0);
  const regions = v.regions ?? [];
  const at: P[][] = [];
  const short: Plan["short"] = [];
  const out = regions.findIndex((r) => r.in.length === 0 && itemsOf(r) > 0);
  let band: P[] | undefined;
  if (out >= 0 && l.box) {
    const region = regions[out]!;
    // One number or "?" stands in the box's lower right corner when it has room there.
    const corner = itemsOf(region) === 1 ? placeIn(region, l).at : [];
    if (corner.length === 1) band = corner;
    else {
      const top = l.box.y1 - boxPad + 8;
      const laid = bandOf(region, l.box, top);
      l = layoutAt(v, R, laid.height + 18 - boxPad);
      band = laid.at;
    }
  }
  regions.forEach((region, i) => {
    if (i === out && band) {
      at.push(band);
      return;
    }
    const placed = placeIn(region, l);
    if (placed.at.length < itemsOf(region)) short.push({ region: i, room: placed.room });
    at.push(placed.at);
  });
  return { ...l, R, at, short };
}

/** touching tells whether two labels of circles touch. */
function touching(l: Layout): boolean {
  const pills = l.pills.filter((p) => p !== undefined);
  return pills.some((a, i) => pills.slice(i + 1).some((b) => overlaps(a, b, 4)));
}

/** largest is the largest radius at which the picture keeps within the widest. */
function largest(v: VennScene): number {
  for (let R = 150; R > 40; R -= 5) {
    const e = extentOf(layoutAt(v, R, 0));
    if (e.x1 - e.x0 + 2 * margin <= widest) return R;
  }
  return 40;
}

/**
 * plan lays a diagram out at the smallest radius, from a pleasant one up to
 * the largest that fits, at which every part holds what it should and no
 * two labels touch.
 */
function plan(v: VennScene): Plan {
  const most = largest(v);
  let last: Plan | undefined;
  for (let R = Math.min(95, most); R <= most; R += 5) {
    last = planAt(v, R);
    if (last.short.length === 0 && !touching(last)) return last;
  }
  return last ?? planAt(v, most);
}

// --- checking -------------------------------------------------------------

function checkRegion(
  r: unknown,
  path: string,
  sets: number,
  parts: readonly number[][],
  seen: number[],
  problems: Problems,
): void {
  if (!isObj(r)) {
    problems.push(`${path}: must be a part: "in" and one of count, texts, things, ask`);
    return;
  }
  only(r, ["in", "count", "texts", "things", "ask"], path, problems);
  const before = problems.length;
  const inside = list(r.in, `${path}.in`, problems, 0, sets);
  inside.forEach((s, j) => {
    int(s, `${path}.in[${j}]`, problems, 1, sets);
  });
  if (problems.length === before) {
    const sorted = [...(inside as number[])].sort((a, b) => a - b);
    if (new Set(sorted).size !== sorted.length) problems.push(`${path}.in: names a set twice`);
    else {
      const mask = maskOf(sorted);
      if (!parts.some((p) => maskOf(p) === mask))
        problems.push(
          `${path}.in: the picture has no part inside ${sorted.length === 0 ? "no circle" : `exactly the sets ${sorted.join(" and ")}`}; its parts are ${parts.map((p) => `[${p.join(", ")}]`).join(", ")}`,
        );
      else if (seen.includes(mask))
        problems.push(`${path}.in: names the same part as an earlier one`);
      seen.push(mask);
    }
  }
  const contents = ["count", "texts", "things", "ask"].filter((m) => r[m] !== undefined);
  if (contents.length !== 1)
    problems.push(
      `${path}: holds exactly one of count, texts, things and ask${contents.length > 1 ? `, not ${contents.join(" and ")}` : ""}`,
    );
  if (r.count !== undefined) int(r.count, `${path}.count`, problems, 0, largestNumber);
  if (r.ask !== undefined && r.ask !== true) problems.push(`${path}.ask: must be true`);
  if (r.texts !== undefined)
    list(r.texts, `${path}.texts`, problems, 1, mostItems).forEach((t, j) => {
      if (isObj(t)) {
        if (t.ask !== true || Object.keys(t).length !== 1)
          problems.push(`${path}.texts[${j}]: must be a text or {"ask": true}`);
        return;
      }
      text(t, `${path}.texts[${j}]`, problems, textMost);
      if (t === "?")
        problems.push(`${path}.texts[${j}]: write {"ask": true} for the place the question asks`);
    });
  if (r.things !== undefined)
    list(r.things, `${path}.things`, problems, 1, mostItems).forEach((t, j) => {
      checkThing(t, `${path}.things[${j}]`, problems);
      if (isObj(t) && t.empty === true)
        problems.push(
          `${path}.things[${j}]: an empty place is not drawn in a diagram; leave it out`,
        );
    });
}

/** refusals lists what keeps a plan from showing its scene: a part too small, labels that touch. */
function refusals(v: VennScene, p: Plan): string[] {
  const problems: string[] = [];
  for (const { region, room } of p.short) {
    const r = v.regions![region]!;
    const what = r.texts ? "texts" : r.things ? "things" : r.ask ? "ask" : "count";
    problems.push(
      `regions[${region}].${what}: ${itemsOf(r)} do not fit in that part; it holds at most ${room}: give fewer, or shorter texts`,
    );
  }
  if (touching(p)) problems.push("sets: the labels of the circles touch one another; shorten them");
  return problems;
}

/** ownLabels gives a scene its labels, its box and its texts in a tongue, the rest as it stands. */
function ownLabels(v: VennScene, tongue: Tongue): VennScene {
  if (tongue.lang === "en") return v;
  const own = (t: string) => tongue.own(t);
  return {
    ...v,
    sets: v.sets.map((s) => (s.label ? { ...s, label: own(s.label) } : s)),
    ...(typeof v.box === "string" ? { box: own(v.box) } : {}),
    ...(v.regions
      ? {
          regions: v.regions.map((r) =>
            r.texts ? { ...r, texts: r.texts.map((t) => (typeof t === "string" ? own(t) : t)) } : r,
          ),
        }
      : {}),
  };
}

// --- words ------------------------------------------------------------------

function nameOf(v: VennScene, i: number): string {
  const s = v.sets[i]!;
  return s.label ? `"${s.label}"` : `the ${colors[colorOf(v, i)].word} circle`;
}

function circleOf(v: VennScene, i: number): string {
  const s = v.sets[i]!;
  const marked = s.thing !== undefined ? ` marked with ${article(wordOf(s.thing))}` : "";
  return `${article(colors[colorOf(v, i)].word)} circle${s.label ? ` "${s.label}"` : ""}${marked}`;
}

function joinAnd(words: readonly string[]): string {
  if (words.length <= 1) return words.join("");
  return `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
}

function sayCircles(v: VennScene): string {
  const k = v.sets.length;
  const c = (i: number) => circleOf(v, i);
  if (k === 1) return `${c(0)}`;
  const layout = v.layout ?? "overlap";
  if (k === 2) {
    if (layout === "inside") return `${c(0)} and, inside it, ${c(1)}`;
    if (layout === "apart") return `${c(0)} and ${c(1)}, apart from each other`;
    return `${c(0)} and ${c(1)}, overlapping`;
  }
  if (layout === "chain")
    return `${c(0)}, ${c(1)} and ${c(2)} in a row; the middle one overlaps each of the others, and the first and the last do not meet`;
  if (layout === "nested") return `${c(0)}; inside it ${c(1)}; and inside that ${c(2)}`;
  if (layout === "apart") return `${c(0)}, ${c(1)} and ${c(2)}, apart from each other`;
  if (layout === "inside")
    return `${c(0)} and, inside it, ${c(1)} and ${c(2)}, apart from each other`;
  return `${c(0)}, ${c(1)} and ${c(2)}, overlapping so that each two share a part and all three share the middle`;
}

function sayPart(v: VennScene, sets: readonly number[]): string {
  const k = v.sets.length;
  const sorted = [...sets].sort((a, b) => a - b);
  if (sorted.length === 0)
    return k === 1 ? "Outside the circle, in the box" : "Outside every circle, in the box";
  const ins = sorted.map((s) => nameOf(v, s - 1));
  const outs = v.sets.map((_, i) => i + 1).filter((s) => !sorted.includes(s));
  if (outs.length === 0)
    return k === 1 ? `In ${ins[0]}` : k === 2 ? `In both ${joinAnd(ins)}` : "In all three circles";
  return `In ${joinAnd(ins)} but outside ${joinAnd(outs.map((s) => nameOf(v, s - 1)))}`;
}

function sayItems(region: Region): string {
  if (region.ask) return "a question mark";
  if (region.count !== undefined) return `the number ${region.count}`;
  if (region.texts)
    return joinAnd(region.texts.map((t) => (typeof t === "string" ? t : "a question mark")));
  const groups: { thing: Thing; count: number }[] = [];
  for (const thing of region.things ?? []) {
    const seen = groups.find((g) => sameThing(g.thing, thing));
    if (seen) seen.count++;
    else groups.push({ thing, count: 1 });
  }
  return joinAnd(groups.map((g) => count(g.thing, g.count)));
}

// --- words in Russian ----------------------------------------------------------

/** A colour of a circle in the cases a part's sentence takes: "в синем круге", "вне синего круга". */
function colourCases(v: VennScene, i: number): { nom: string; prep: string; gen: string } {
  const nom = colorsRu[colorOf(v, i)].m;
  const stem = nom.slice(0, -2);
  const soft = nom.endsWith("ий");
  return { nom, prep: `${stem}${soft ? "ем" : "ом"}`, gen: `${stem}${soft ? "его" : "ого"}` };
}

/** circleRu names a set's circle in a case: by its label when it has one, else by its colour. */
function circleRu(v: VennScene, i: number, form: "prep" | "gen"): string {
  const label = v.sets[i]!.label;
  const word = form === "prep" ? "круге" : "круга";
  return label ? `${word} «${label}»` : `${colourCases(v, i)[form]} ${word}`;
}

function drawnCircleRu(v: VennScene, i: number, tongue: Tongue): string {
  const s = v.sets[i]!;
  const thing = s.thing !== undefined ? ` с картинкой (${nounOf(s.thing, tongue).one})` : "";
  return `${colourCases(v, i).nom} круг${s.label ? ` «${s.label}»` : ""}${thing}`;
}

function sayCirclesRu(v: VennScene, tongue: Tongue): string {
  const k = v.sets.length;
  const c = (i: number) => drawnCircleRu(v, i, tongue);
  if (k === 1) return c(0);
  const layout = v.layout ?? "overlap";
  if (k === 2) {
    if (layout === "inside") return `${c(0)}, а внутри него ${c(1)}`;
    if (layout === "apart") return `${c(0)} и ${c(1)}, они стоят отдельно друг от друга`;
    return `${c(0)} и ${c(1)}, они пересекаются`;
  }
  if (layout === "chain")
    return `${c(0)}, ${c(1)} и ${c(2)} в ряд; средний круг пересекается с каждым из двух других, а первый и последний не касаются друг друга`;
  if (layout === "nested") return `${c(0)}; внутри него ${c(1)}, а внутри второго ${c(2)}`;
  if (layout === "apart") return `${c(0)}, ${c(1)} и ${c(2)}, они стоят отдельно друг от друга`;
  if (layout === "inside")
    return `${c(0)}, а внутри него ${c(1)} и ${c(2)}, они стоят отдельно друг от друга`;
  return `${c(0)}, ${c(1)} и ${c(2)}; у каждых двух кругов есть общая часть, а в середине пересекаются все три`;
}

function sayPartRu(v: VennScene, sets: readonly number[]): string {
  const k = v.sets.length;
  const sorted = [...sets].sort((a, b) => a - b);
  if (sorted.length === 0) return k === 1 ? "Вне круга, в рамке" : "Вне всех кругов, в рамке";
  const ins = sorted.map((s) => `в ${circleRu(v, s - 1, "prep")}`);
  const outs = v.sets.map((_, i) => i + 1).filter((s) => !sorted.includes(s));
  if (outs.length === 0)
    return k === 1
      ? `В ${circleRu(v, 0, "prep")}`
      : k === 2
        ? `И ${ins.join(", и ")}`
        : "Во всех трёх кругах";
  const out = listRu(outs.map((s) => `вне ${circleRu(v, s - 1, "gen")}`));
  const where = listRu(ins);
  return `${where[0]!.toUpperCase()}${where.slice(1)}, но ${out}`;
}

function sayItemsRu(region: Region, tongue: Tongue): string {
  if (region.ask) return "знак вопроса";
  if (region.count !== undefined) return `число ${region.count}`;
  if (region.texts)
    return listRu(region.texts.map((t) => (typeof t === "string" ? t : "знак вопроса")));
  const groups: { thing: Thing; count: number }[] = [];
  for (const thing of region.things ?? []) {
    const seen = groups.find((g) => sameThing(g.thing, thing));
    if (seen) seen.count++;
    else groups.push({ thing, count: 1 });
  }
  return listRu(groups.map((g) => count(g.thing, g.count, tongue)));
}

/** describeRu says a scene whose own texts are already in Russian. */
function describeRu(v: VennScene, tongue: Tongue): string {
  const k = v.sets.length;
  const box =
    v.box === undefined
      ? ""
      : typeof v.box === "string"
        ? ` в рамке с надписью «${v.box}»`
        : " в рамке";
  const of = ["одного круга", "двух кругов", "трёх кругов"][k - 1];
  const head = `Диаграмма из ${of}${box}: ${sayCirclesRu(v, tongue)}.`;
  const regions = v.regions ?? [];
  const said = regions.map((r) => `${sayPartRu(v, r.in)}: ${sayItemsRu(r, tongue)}.`);
  const tail = emptyTail(v, " Все части пустые.", " Остальные части пустые.");
  return `${head}${said.length > 0 ? ` ${said.join(" ")}` : ""}${tail}`;
}

/** emptyTail says that no part holds anything, or that some parts hold nothing. */
function emptyTail(v: VennScene, none: string, rest: string): string {
  const regions = v.regions ?? [];
  const parts = shapeOf(v).parts.filter((part) => part.length > 0 || v.box !== undefined);
  const filled = regions.filter((r) => itemsOf(r) > 0).map((r) => maskOf(r.in));
  const empty = parts.some((part) => !filled.includes(maskOf(part)));
  return regions.length === 0 ? none : empty ? rest : "";
}

export const venn: Kind = {
  kind: "venn",
  members: ["kind", "sets", "layout", "regions", "box"],
  languages: ["en", "ru"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    const before = problems.length;
    const sets = list(scene.sets, "sets", problems, 1, 3);
    const k = sets.length;
    const colours: unknown[] = [];
    sets.forEach((s, i) => {
      const path = `sets[${i}]`;
      if (!isObj(s)) {
        problems.push(`${path}: must be a set: a label, a thing, a colour`);
        return;
      }
      only(s, ["label", "thing", "color"], path, problems);
      if (s.label !== undefined) text(s.label, `${path}.label`, problems, labelMost);
      if (s.thing !== undefined) {
        checkThing(s.thing, `${path}.thing`, problems);
        if (isObj(s.thing) && (s.thing.ask === true || s.thing.empty === true))
          problems.push(`${path}.thing: must be an object or a drawn thing`);
      }
      if (s.color !== undefined && !isColor(s.color))
        problems.push(`${path}.color: must be a colour: ${colorNames.join(", ")}`);
      const colour = s.color ?? defaultColors[i];
      if (colours.includes(colour))
        problems.push(
          `${path}.color: each circle has a colour of its own; ${String(colour)} is taken`,
        );
      colours.push(colour);
    });
    if (scene.layout !== undefined && k >= 1) {
      if (k === 1) problems.push("layout: a single circle has no layout; leave it out");
      else {
        const allowed = layoutsOf[k] ?? [];
        const layout = oneOf(scene.layout, vennLayouts, "layout", problems);
        if (!allowed.includes(layout) && problems.length === before)
          problems.push(`layout: with ${k} sets it must be one of ${allowed.join(", ")}`);
      }
    }
    if (scene.box !== undefined && scene.box !== true) text(scene.box, "box", problems, boxMost);
    if (problems.length > before || k === 0) return;
    const v = scene as unknown as VennScene;
    const parts = shapeOf(v).parts;
    const seen: number[] = [];
    if (scene.regions !== undefined)
      list(scene.regions, "regions", problems, 1, parts.length).forEach((r, i) => {
        checkRegion(r, `regions[${i}]`, k, parts, seen, problems);
      });
    if (problems.length > before) return;
    (v.regions ?? []).forEach((r, i) => {
      if (r.in.length === 0 && itemsOf(r) > 0 && v.box === undefined)
        problems.push(`regions[${i}]: what stands outside every circle needs the box: give box`);
    });
    if (problems.length > before) return;
    problems.push(...refusals(v, plan(v)));
  },
  draw(scene: Obj, pen: Pen): Drawn {
    const v = ownLabels(scene as unknown as VennScene, pen.tongue);
    const p = plan(v);
    // English is checked before it is drawn; the words of another tongue are measured only here.
    if (pen.tongue.lang !== "en") {
      const problems = refusals(v, p);
      if (problems.length > 0) throw new SceneError(problems);
    }
    const sub = pen.sub();
    if (p.box)
      sub.el("rect", {
        x: p.box.x0,
        y: p.box.y0,
        width: p.box.x1 - p.box.x0,
        height: p.box.y1 - p.box.y0,
        rx: 16,
        fill: "#ffffff",
        stroke: ink,
        "stroke-width": outline,
        class: "box",
      });
    p.circles.forEach((c, i) => {
      sub.el("circle", {
        cx: c.x,
        cy: c.y,
        r: c.r,
        fill: colors[colorOf(v, i)].fill,
        "fill-opacity": 0.22,
      });
    });
    p.circles.forEach((c) => {
      sub.el("circle", {
        cx: c.x,
        cy: c.y,
        r: c.r,
        fill: "none",
        stroke: ink,
        "stroke-width": outline,
        class: "set",
      });
    });
    (v.regions ?? []).forEach((r, i) => {
      const at = p.at[i]!;
      if (r.ask) drawThing(sub, { ask: true }, at[0]!.x, at[0]!.y, 42);
      else if (r.count !== undefined) sub.text(at[0]!.x, at[0]!.y, String(r.count), { size: 26 });
      else if (r.texts)
        r.texts.forEach((t, j) => {
          if (typeof t === "string") sub.text(at[j]!.x, at[j]!.y, t, { size: 20 });
          else drawThing(sub, { ask: true }, at[j]!.x, at[j]!.y, 36);
        });
      else
        r.things?.forEach((t, j) => {
          drawThing(sub, t, at[j]!.x, at[j]!.y, thingSize);
        });
    });
    v.sets.forEach((s, i) => {
      const pill = p.pills[i];
      if (!pill) return;
      const colour = colorOf(v, i);
      sub.el("rect", {
        x: pill.x0,
        y: pill.y0,
        width: pill.x1 - pill.x0,
        height: pillH,
        rx: pillH / 2,
        fill: colors[colour].fill,
        stroke: ink,
        "stroke-width": 2,
        class: "label",
      });
      let x = pill.x0 + 12;
      const y = (pill.y0 + pill.y1) / 2;
      if (s.thing !== undefined) {
        drawThing(sub, s.thing, x + 12, y, 24);
        x += 24 + 6;
      }
      if (s.label)
        sub.text(x, y, s.label, { size: labelSize, anchor: "start", fill: textOn(colour) });
    });
    if (p.tab && typeof v.box === "string") {
      sub.el("rect", {
        x: p.tab.x0,
        y: p.tab.y0,
        width: p.tab.x1 - p.tab.x0,
        height: p.tab.y1 - p.tab.y0,
        rx: 8,
        fill: soft,
        stroke: ink,
        "stroke-width": 2,
      });
      sub.text((p.tab.x0 + p.tab.x1) / 2, (p.tab.y0 + p.tab.y1) / 2, v.box, { size: labelSize });
    }
    const all = [extentOf(p)];
    p.at.forEach((at, i) => {
      const { hw, hh } = sizeOf(v.regions![i]!);
      for (const q of at) all.push(around(q, hw, hh));
    });
    const e = union(all);
    const width = e.x1 - e.x0 + 2 * margin;
    if (pen.tongue.lang !== "en" && width > widest)
      throw new SceneError([
        `sets: the picture is ${Math.round(width)} wide in ${pen.tongue.lang}, wider than ${widest}; shorten the labels`,
      ]);
    pen.place(sub, margin - e.x0, margin - e.y0);
    return { width, height: e.y1 - e.y0 + 2 * margin };
  },
  describe(scene: Obj, tongue: Tongue = english) {
    if (tongue.lang === "ru")
      return describeRu(ownLabels(scene as unknown as VennScene, tongue), tongue);
    const v = scene as unknown as VennScene;
    const k = v.sets.length;
    const box =
      v.box === undefined
        ? ""
        : typeof v.box === "string"
          ? ` in a box labelled "${v.box}"`
          : " in a box";
    const head = `A diagram of ${k === 1 ? "a circle" : `${k} circles`}${box}: ${sayCircles(v)}.`;
    const regions = v.regions ?? [];
    const said = regions.map((r) => `${sayPart(v, r.in)}: ${sayItems(r)}.`);
    const tail = emptyTail(v, " Every part is empty.", " Every other part is empty.");
    return `${head}${said.length > 0 ? ` ${said.join(" ")}` : ""}${tail}`;
  },
};
