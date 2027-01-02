import type { Kind } from "../kind.ts";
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
  wholeOf,
} from "../read.ts";
import { colorsRu, commas, counted, type Noun, noun } from "../ru.ts";
import { type ColorName, colors, faint, ink, isColor, outline, textOn } from "../style.ts";
import { n, poly } from "../svg.ts";
import { checkThing, drawThing, isLong, nounOf, type Thing, wordOf } from "../things.ts";
import { article, capital } from "../words.ts";

/**
 * A line: points along a line and the gaps between them, in one of six
 * styles — a fence of posts joined by rails, things in a row, a log with cut
 * lines, a number line with ticks, stairs with steps, a strip with holes. The
 * picture draws exactly as many posts, things, cuts, ticks, steps or holes as
 * the scene counts, each in a place of its own; labels go on the points, on
 * the gaps between them and on the whole length, and "?" marks the asked one.
 * A fence, a row or a strip may go on unseen in its middle: dots stand in one
 * gap, so that a task asks how many posts or gaps there are and the picture
 * does not count them for the learner. A log is of wood, or `of` card: a flat
 * strip, cut the same way.
 */
export const lineStyles = ["fence", "row", "log", "numbers", "stairs", "belt"] as const;
export type LineStyle = (typeof lineStyles)[number];

export type Jump = { from: number; to: number; label?: string };
export type Mark = { at: number; thing: Thing };
export type LineScene = {
  kind: "line";
  style: LineStyle;
  count?: number;
  things?: Thing[];
  start?: number;
  by?: number;
  labels?: string[];
  gaps?: string[];
  lengths?: number[];
  total?: string;
  jumps?: Jump[];
  marks?: Mark[];
  color?: ColorName;
  unseen?: number;
  of?: "card";
};

/** The members each style takes besides kind and style. */
const styleMembers: Record<LineStyle, readonly string[]> = {
  fence: ["count", "labels", "gaps", "lengths", "total", "color", "unseen"],
  row: ["things", "labels", "gaps", "lengths", "total", "jumps", "unseen"],
  log: ["count", "gaps", "lengths", "total", "color", "of"],
  numbers: ["count", "start", "by", "labels", "jumps", "marks"],
  stairs: ["count", "labels", "marks", "color"],
  belt: ["count", "labels", "gaps", "lengths", "total", "color", "unseen"],
};

/** What count counts in each style, and its limits. */
const countOf: Record<Exclude<LineStyle, "row">, { word: string; least: number; most: number }> = {
  fence: { word: "posts", least: 2, most: 16 },
  log: { word: "cut lines", least: 1, most: 12 },
  numbers: { word: "ticks", least: 2, most: 21 },
  stairs: { word: "steps", least: 2, most: 10 },
  belt: { word: "holes", least: 2, most: 14 },
};
const rowMost = 12;
const defaultColor: Record<LineStyle, ColorName> = {
  fence: "brown",
  row: "green",
  log: "brown",
  numbers: "blue",
  stairs: "orange",
  belt: "yellow",
};

/** The colour of a strip of card, a log's `of`, when the scene names none. */
const cardColor: ColorName = "yellow";

/** Room for a gap, in pixels: what it is drawn at, at least, and the longest line. */
const room: Record<
  "fence" | "row" | "log" | "belt",
  { prefer: number; least: number; most: number }
> = {
  fence: { prefer: 72, least: 28, most: 560 },
  row: { prefer: 96, least: 50, most: 572 },
  log: { prefer: 96, least: 40, most: 560 },
  belt: { prefer: 70, least: 30, most: 540 },
};

/** The longest line a narrow sheet tries first, and what it takes of the room a gap is drawn at. */
const narrowMost = 372;
const narrowShare = 0.7;
/** The size of a tag, the label of a gap among them, on a narrow sheet. */
const narrowTag = 17;

const thingSize = 46;
/** How far left of its middle a flag's pole meets the ground, as a share of its size. */
const flagPole = 0.33;
/** The most characters of a point's label, and of what a gap or the whole is worth. */
const labelMost = 6;
const gapMost = 8;
/** The most things of a row with a card of four digits or more: a longer one shrinks them too far. */
const rowOfLong = 8;
/** The most characters of a jump's label, and of a label under a tick or a step that is no number. */
const jumpMost = 6;
const tickMost = 3;
/** The room of a number line between two ticks, in pixels: what it is drawn at, and the longest line. */
const tickRoom = { prefer: 56, most: 560 };

/** points is how many points the line has: posts, things, cuts, ticks, steps or holes. */
function points(scene: LineScene): number {
  return scene.style === "row" ? (scene.things?.length ?? 0) : (scene.count ?? 0);
}

/** gapCount is how many gaps can be labelled: a log's pieces are one more than its cuts. */
function gapCount(scene: LineScene): number {
  if (scene.style === "stairs" || scene.style === "numbers") return 0;
  return scene.style === "log" ? points(scene) + 1 : points(scene) - 1;
}

/**
 * spread places the boundaries of the gaps along the line, from 0, each gap
 * as long as its length says; undefined when the shortest gap would be too
 * short to draw beside the longest.
 */
function spread(
  style: keyof typeof room,
  lengths: readonly number[],
  gaps: readonly string[] = [],
): number[] | undefined {
  return spreadIn(room[style], lengths, gaps);
}

/** pointsOf is spread for a checked scene on the sheet of a tongue: shorter on a narrow one, if it holds the labels. */
function pointsOf(scene: LineScene, style: keyof typeof room, { narrow }: Tongue): number[] {
  const r = room[style];
  const lengths = lengthsOf(scene);
  const xs = narrow
    ? spreadIn(
        { prefer: r.prefer * narrowShare, least: r.least, most: Math.min(r.most, narrowMost) },
        lengths,
        scene.gaps,
      )
    : undefined;
  const half = (i: number) => textWidth(scene.labels?.[i] ?? "", narrowTag) / 2 + 3;
  if (xs?.every((x, i) => i === 0 || x - xs[i - 1]! >= half(i - 1) + half(i))) return xs;
  return spread(style, lengths, scene.gaps)!;
}

function spreadIn(
  r: (typeof room)[keyof typeof room],
  lengths: readonly number[],
  gaps: readonly string[] = [],
): number[] | undefined {
  // A gap that carries a label is at least as wide as the widest label.
  const label = Math.max(0, ...gaps.map((g) => (g === "" ? 0 : textWidth(g, 16) + 22)));
  const need = Math.max(r.least, label);
  const sum = lengths.reduce((a, b) => a + b, 0);
  const least = Math.min(...lengths);
  let span = Math.min(r.most, Math.max(r.prefer, label + 16) * lengths.length);
  if ((span * least) / sum < need) span = Math.min(r.most, (need * sum) / least);
  if ((span * least) / sum < r.least - 0.01) return undefined;
  const xs = [0];
  let at = 0;
  for (const l of lengths) {
    at += l;
    xs.push((span * at) / sum);
  }
  return xs;
}

/** The unseen middle of a line is this much wider than its other gaps: room for its dots. */
const unseenLength = 2.2;

function lengthsOf(scene: LineScene): number[] {
  return (
    scene.lengths ??
    Array.from({ length: gapCount(scene) }, (_, i) => (i + 1 === scene.unseen ? unseenLength : 1))
  );
}

/** dots draws the three dots of a line's unseen middle, centred at x, y. */
function dots(pen: Pen, x: number, y: number): void {
  pen.add('<g class="unseen">');
  for (const dx of [-12, 0, 12]) pen.el("circle", { cx: x + dx, cy: y, r: 3.6, fill: ink });
  pen.add("</g>");
}

/** valueAt is the number a tick of a number line stands for. */
function valueAt(scene: LineScene, i: number): number {
  return (scene.start ?? 0) + i * (scene.by ?? 1);
}

/** tickOf is the place of a number on a number line, or -1 when no tick has it. */
function tickOf(scene: LineScene, value: number): number {
  const by = scene.by ?? 1;
  const d = value - (scene.start ?? 0);
  if (d < 0 || d % by !== 0) return -1;
  const i = d / by;
  return i < points(scene) ? i : -1;
}

function checkLabels(
  value: unknown,
  path: string,
  how: number,
  most: number,
  problems: Problems,
  numbers = false,
): void {
  const items = list(value, path, problems, how, how);
  if (Array.isArray(value) && value.length !== how)
    problems.push(`${path}: must hold exactly ${how}, one for each, "" for none`);
  items.forEach((l, i) => {
    if (l === "" || (numbers && typeof l === "string" && wholeOf(l) !== undefined)) return;
    text(l, `${path}[${i}]`, problems, most);
  });
}

/** tickLabels are the labels under the ticks of a number line: the scene's own, or the numbers. */
function tickLabels(scene: LineScene): string[] {
  return Array.from(
    { length: points(scene) },
    (_, i) => scene.labels?.[i] ?? String(valueAt(scene, i)),
  );
}

const tickStep = (p: number) => Math.min(tickRoom.prefer, tickRoom.most / (p - 1));

/** ems is the width two neighbouring labels take between their ticks, half of each, in letters' sizes. */
const ems = (a: string, b: string) => (textWidth(a, 1) + textWidth(b, 1)) / 2;

/**
 * checkTicks refuses numbers of four digits or more whose ticks stand so close that the numbers
 * would touch in the size a narrow sheet writes them.
 */
function checkTicks(scene: LineScene, problems: Problems): void {
  const labels = tickLabels(scene);
  const step = tickStep(labels.length);
  const near = labels.findIndex((l, i) => {
    const next = labels[i + 1];
    if (!l || !next || Math.max(l.length, next.length) <= tickMost) return false;
    return ems(l, next) * narrowTag + 5 > step;
  });
  if (near >= 0)
    problems.push(
      `count: "${labels[near]}" and "${labels[near + 1]}" would touch under ${labels.length} ticks; draw fewer, or label fewer`,
    );
}

// --- drawing helpers ---------------------------------------------------------

/** tag writes a label on a white ground; "?" stands in a dashed box. */
export function tag(
  pen: Pen,
  x: number,
  y: number,
  label: string,
  size = pen.tongue.narrow ? narrowTag : 16,
): void {
  const ask = label === "?";
  const w = Math.max(ask ? 26 : 0, textWidth(label, size) + 10);
  pen.el("rect", {
    x: x - w / 2,
    y: y - 13,
    width: w,
    height: 26,
    rx: 7,
    fill: "#ffffff",
    stroke: ask ? ink : "none",
    "stroke-width": ask ? 2 : undefined,
    "stroke-dasharray": ask ? "4 3" : undefined,
  });
  pen.text(x, y, label, { size });
}

/** dim draws a measure from x1 to x2 at y, with its label on the middle of it. */
function dim(pen: Pen, a: number, b: number, y: number, label: string): void {
  // Neighbouring measures keep apart, so that each shows its own two ends.
  const x1 = a + 2;
  const x2 = b - 2;
  pen.el("path", {
    d: `M${n(x1)} ${n(y - 7)}V${n(y + 7)}M${n(x2)} ${n(y - 7)}V${n(y + 7)}M${n(x1)} ${n(y)}H${n(x2)}`,
    fill: "none",
    stroke: ink,
    "stroke-width": 1.8,
    class: "measure",
  });
  if (label) tag(pen, (x1 + x2) / 2, y, label);
}

/**
 * dims draws the gaps' measures below a line, on two rows when a label is
 * wider than its gap, and the whole length under them; it returns the y
 * below the last.
 */
function dims(
  pen: Pen,
  xs: readonly number[],
  gaps: readonly string[] | undefined,
  total: { from: number; to: number; label: string } | undefined,
  y: number,
): number {
  let bottom = y;
  if (gaps?.some((g) => g !== "")) {
    const tight = gaps.some((g, i) => g !== "" && textWidth(g, 16) + 16 > xs[i + 1]! - xs[i]! - 4);
    gaps.forEach((g, i) => {
      if (g === "") return;
      dim(pen, xs[i]!, xs[i + 1]!, y + 14 + (tight && i % 2 === 1 ? 30 : 0), g);
    });
    bottom = y + 30 + (tight ? 30 : 0);
  }
  if (total) {
    dim(pen, total.from, total.to, bottom + 16, total.label);
    bottom += 34;
  }
  return bottom;
}

/** arrowHead is a filled head with its tip at x, y, pointing along dx, dy. */
export function arrowHead(pen: Pen, x: number, y: number, dx: number, dy: number, size = 11): void {
  const l = Math.hypot(dx, dy) || 1;
  const ux = dx / l;
  const uy = dy / l;
  pen.el("path", {
    d: poly([
      { x, y },
      { x: x - ux * size - uy * size * 0.55, y: y - uy * size + ux * size * 0.55 },
      { x: x - ux * size + uy * size * 0.55, y: y - uy * size - ux * size * 0.55 },
    ]),
    fill: ink,
    stroke: ink,
    "stroke-width": 1.5,
    "stroke-linejoin": "round",
  });
}

/** arc draws a jump from x1 to x2, rising h above y (or falling, h < 0), its head at x2. */
export function arc(pen: Pen, x1: number, x2: number, y: number, h: number, label?: string): void {
  const dx = x2 - x1;
  const k = h * 1.33;
  const c1 = { x: x1 + dx * 0.12, y: y - k };
  const c2 = { x: x2 - dx * 0.12, y: y - k };
  pen.el("path", {
    d: `M${n(x1)} ${n(y)}C${n(c1.x)} ${n(c1.y)} ${n(c2.x)} ${n(c2.y)} ${n(x2)} ${n(y)}`,
    fill: "none",
    stroke: ink,
    "stroke-width": 2.5,
    "stroke-linecap": "round",
    class: "jump",
  });
  arrowHead(pen, x2, y, x2 - c2.x, y - c2.y);
  if (label) tag(pen, (x1 + x2) / 2, y - h - (h > 0 ? 14 : -14), label);
}

export function arcHeight(dx: number): number {
  return Math.min(70, 22 + Math.abs(dx) * 0.18);
}

// --- the styles --------------------------------------------------------------

type Drawn = { width: number; height: number };

function drawFence(scene: LineScene, pen: Pen): Drawn {
  const xs0 = pointsOf(scene, "fence", pen.tongue);
  const left = margin + 30;
  const xs = xs0.map((x) => left + x);
  const c = colors[scene.color ?? defaultColor.fence];
  const top = margin + (scene.labels?.some((l) => l !== "") ? 32 : 4);
  const postW = 14;
  const postH = 82;
  const ground = top + postH;
  pen.el("path", {
    d: `M${n(xs[0]! - 26)} ${n(ground)}H${n(xs.at(-1)! + 26)}`,
    stroke: colors.green.fill,
    "stroke-width": 5,
    "stroke-linecap": "round",
  });
  for (let i = 0; i + 1 < xs.length; i++) {
    // The unseen middle shows only the ends of its rails, as if they went on, and dots.
    const pieces: [number, number][] =
      i + 1 === scene.unseen
        ? [
            [xs[i]!, xs[i]! + 16],
            [xs[i + 1]! - 16, xs[i + 1]!],
          ]
        : [[xs[i]!, xs[i + 1]!]];
    for (const y of [top + 22, top + 52])
      for (const [a, b] of pieces)
        pen.el("rect", {
          x: a,
          y,
          width: b - a,
          height: 10,
          fill: c.fill,
          stroke: ink,
          "stroke-width": outline,
          class: pieces.length === 1 ? "rail" : "rail-end",
        });
  }
  if (scene.unseen) dots(pen, (xs[scene.unseen - 1]! + xs[scene.unseen]!) / 2, top + 42);
  xs.forEach((x, i) => {
    pen.el("path", {
      d: poly([
        { x: x - postW / 2, y: ground },
        { x: x - postW / 2, y: top + 8 },
        { x, y: top },
        { x: x + postW / 2, y: top + 8 },
        { x: x + postW / 2, y: ground },
      ]),
      fill: c.dark,
      stroke: ink,
      "stroke-width": outline,
      "stroke-linejoin": "round",
      class: "post",
    });
    const label = scene.labels?.[i];
    if (label) tag(pen, x, top - 18, label);
  });
  const total = scene.total ? { from: xs[0]!, to: xs.at(-1)!, label: scene.total } : undefined;
  const bottom = dims(pen, xs, scene.gaps, total, ground + 6);
  return { width: xs.at(-1)! + 30 + margin, height: bottom + margin };
}

/**
 * offTick is how far to the right a thing stands off its place in a row: none, but for a flag, whose
 * pole is at the left of its emoji and marks the place, so that a gap is measured from pole to pole.
 */
function offTick(t: Thing): number {
  return t === "thing.flag" ? thingSize * flagPole : 0;
}

function drawRow(scene: LineScene, pen: Pen): Drawn {
  const xs0 = pointsOf(scene, "row", pen.tongue);
  const left = margin + 30;
  const xs = xs0.map((x) => left + x);
  const jumps = scene.jumps ?? [];
  const lift = Math.max(0, ...jumps.map((j) => arcHeight(xs[j.to - 1]! - xs[j.from - 1]!)));
  const top = margin + (jumps.length > 0 ? lift + 30 : 0);
  const cy = top + thingSize / 2;
  const ground = top + thingSize + 2;
  pen.el("path", {
    d: `M${n(xs[0]! - 30)} ${n(ground)}H${n(xs.at(-1)! + 30)}`,
    stroke: faint,
    "stroke-width": 3,
    "stroke-linecap": "round",
  });
  scene.things!.forEach((t, i) => {
    drawThing(pen, t, xs[i]! + offTick(t), cy, thingSize);
  });
  if (scene.unseen) dots(pen, (xs[scene.unseen - 1]! + xs[scene.unseen]!) / 2, cy);
  for (const j of jumps) {
    const x1 = xs[j.from - 1]!;
    const x2 = xs[j.to - 1]!;
    arc(
      pen,
      x1 + (x2 > x1 ? 6 : -6),
      x2 + (x2 > x1 ? -6 : 6),
      top - 2,
      arcHeight(x2 - x1),
      j.label,
    );
  }
  let y = ground;
  if (scene.labels?.some((l) => l !== "")) {
    scene.labels.forEach((l, i) => {
      if (l) tag(pen, xs[i]!, ground + 18, l);
    });
    y += 32;
  }
  const total = scene.total ? { from: xs[0]!, to: xs.at(-1)!, label: scene.total } : undefined;
  const bottom = dims(pen, xs, scene.gaps, total, y + 4);
  return { width: xs.at(-1)! + 30 + margin, height: bottom + margin };
}

/** drawCutLines draws the lines cuts go along, across a log or a strip of card h high. */
function drawCutLines(pen: Pen, xs: readonly number[], top: number, h: number): void {
  for (let i = 1; i + 1 < xs.length; i++) {
    pen.el("path", {
      d: `M${n(xs[i]!)} ${n(top - 12)}V${n(top + h + 12)}`,
      stroke: colors.red.fill,
      "stroke-width": 4,
      "stroke-dasharray": "7 5",
      "stroke-linecap": "round",
      class: "cut",
    });
  }
}

function drawLog(scene: LineScene, pen: Pen): Drawn {
  const xs0 = pointsOf(scene, "log", pen.tongue);
  const left = margin + 14;
  const xs = xs0.map((x) => left + x);
  const card = scene.of === "card";
  const c = colors[scene.color ?? (card ? cardColor : defaultColor.log)];
  const top = margin + 14;
  const h = 56;
  const x0 = xs[0]!;
  const x1 = xs.at(-1)!;
  if (card) {
    // Card is flat: a plain rectangle, with no bark and no round end.
    pen.el("rect", {
      x: x0,
      y: top,
      width: x1 - x0,
      height: h,
      fill: c.fill,
      stroke: ink,
      "stroke-width": outline,
      "stroke-linejoin": "round",
      class: "card",
    });
    drawCutLines(pen, xs, top, h);
    const whole = scene.total ? { from: x0, to: x1, label: scene.total } : undefined;
    const foot = dims(pen, xs, scene.gaps, whole, top + h + 14);
    return { width: x1 + 14 + margin, height: foot + margin };
  }
  pen.el("path", {
    d: `M${n(x1)} ${n(top)}H${n(x0 + 12)}Q${n(x0)} ${n(top)} ${n(x0)} ${n(top + 12)}V${n(top + h - 12)}Q${n(x0)} ${n(top + h)} ${n(x0 + 12)} ${n(top + h)}H${n(x1)}`,
    fill: c.fill,
    stroke: ink,
    "stroke-width": outline,
    "stroke-linejoin": "round",
  });
  // Bark: a few short strokes in every piece, the same for the same scene.
  for (let i = 0; i + 1 < xs.length; i++) {
    const a = xs[i]!;
    const b = xs[i + 1]!;
    const w = b - a;
    for (const [fx, fy, fl] of [
      [0.2, 0.3, 0.35],
      [0.45, 0.68, 0.4],
      [0.15, 0.8, 0.2],
    ] as const) {
      const sx = a + w * fx;
      pen.el("path", {
        d: `M${n(sx)} ${n(top + h * fy)}H${n(Math.min(b - 12, sx + Math.min(60, w * fl)))}`,
        stroke: c.dark,
        "stroke-width": 3,
        "stroke-linecap": "round",
      });
    }
  }
  pen.el("ellipse", {
    cx: x1,
    cy: top + h / 2,
    rx: 13,
    ry: h / 2,
    fill: colors.yellow.fill,
    stroke: ink,
    "stroke-width": outline,
  });
  pen.el("ellipse", {
    cx: x1,
    cy: top + h / 2,
    rx: 6,
    ry: h / 4,
    fill: "none",
    stroke: c.dark,
    "stroke-width": 2,
  });
  drawCutLines(pen, xs, top, h);
  const total = scene.total ? { from: x0, to: x1 + 13, label: scene.total } : undefined;
  const ends = [...xs];
  ends[ends.length - 1] = x1 + 13;
  const bottom = dims(pen, ends, scene.gaps, total, top + h + 14);
  return { width: x1 + 13 + 14 + margin, height: bottom + margin };
}

function drawBelt(scene: LineScene, pen: Pen): Drawn {
  const xs0 = pointsOf(scene, "belt", pen.tongue);
  const left = margin + 40;
  const xs = xs0.map((x) => left + x);
  const c = colors[scene.color ?? defaultColor.belt];
  const top = margin + (scene.labels?.some((l) => l !== "") ? 32 : 2);
  const h = 46;
  const a = xs[0]! - 36;
  const b = xs.at(-1)! + 36;
  pen.el("rect", {
    x: a,
    y: top,
    width: b - a,
    height: h,
    rx: 10,
    fill: c.fill,
    stroke: ink,
    "stroke-width": outline,
  });
  for (const y of [top + 7, top + h - 7])
    pen.el("path", {
      d: `M${n(a + 9)} ${n(y)}H${n(b - 9)}`,
      stroke: c.dark,
      "stroke-width": 2,
      "stroke-dasharray": "6 5",
    });
  if (scene.unseen) {
    // The unseen middle is torn out of the strip: two jagged edges, and dots between them.
    const l = xs[scene.unseen - 1]! + 15;
    const r = xs[scene.unseen]! - 15;
    const zig = (x: number, dir: number) =>
      Array.from({ length: 7 }, (_, j) => ({
        x: x + (j % 2 === 0 ? 0 : dir * 6),
        y: top - 3 + (j * (h + 6)) / 6,
      }));
    const left = zig(l, 1);
    const right = zig(r, -1).reverse();
    pen.el("path", { d: poly([...left, ...right]), fill: "#ffffff", stroke: "none" });
    for (const edge of [left, right])
      pen.el("path", {
        d: poly(edge, false),
        fill: "none",
        stroke: ink,
        "stroke-width": outline,
        "stroke-linejoin": "round",
      });
    dots(pen, (l + r) / 2, top + h / 2);
  }
  xs.forEach((x, i) => {
    pen.el("circle", {
      cx: x,
      cy: top + h / 2,
      r: 7.5,
      fill: "#ffffff",
      stroke: ink,
      "stroke-width": outline,
      class: "hole",
    });
    const label = scene.labels?.[i];
    if (label) tag(pen, x, top - 18, label);
  });
  const total = scene.total ? { from: xs[0]!, to: xs.at(-1)!, label: scene.total } : undefined;
  const bottom = dims(pen, xs, scene.gaps, total, top + h + 8);
  return { width: b + margin, height: bottom + margin };
}

function drawNumbers(scene: LineScene, pen: Pen): Drawn {
  const p = points(scene);
  const labels = tickLabels(scene);
  const widest = Math.max(...labels.map((l) => [...l].length));
  const wide = tickStep(p);
  // A narrow sheet takes the marks as close as labels of the size of a point's keep apart.
  const jumps = scene.jumps ?? [];
  const marks = scene.marks ?? [];
  const ticks = (d: number) => Math.max(1, Math.abs(d) / (scene.by ?? 1));
  const step = pen.tongue.narrow
    ? Math.min(
        wide,
        Math.max(
          narrowMost / (p - 1),
          widest * 0.6 * narrowTag + 6,
          // A jump holds its label, and the things on two marks stand clear of each other.
          ...jumps.map(
            (j) => (j.label ? textWidth(j.label, narrowTag) + 12 : 0) / ticks(j.to - j.from),
          ),
          ...marks.flatMap((m, i) =>
            marks.slice(i + 1).map((o) => (thingSize - 6) / ticks(o.at - m.at)),
          ),
        ),
      )
    : wide;
  const left = margin + 24;
  const xs = Array.from({ length: p }, (_, i) => left + i * step);
  const at = (v: number) => xs[tickOf(scene, v)]!;
  const ahead = jumps.filter((j) => j.to > j.from);
  const back = jumps.filter((j) => j.to < j.from);
  const markRoom = marks.length > 0 ? 44 : 0;
  // A jump rises over any thing that stands on the line.
  const rise = (dx: number) => Math.max(arcHeight(dx), markRoom + 10);
  const lift = Math.max(markRoom, ...ahead.map((j) => rise(at(j.to) - at(j.from))));
  const y = margin + (ahead.length > 0 ? lift + 30 : markRoom) + 8;
  // Of numbers of four digits or more one alone may be the widest, as 10000 ends a line of thousands.
  const letters =
    widest > tickMost
      ? Math.max(...labels.map((l, i) => (l && labels[i + 1] ? ems(l, labels[i + 1]!) : 1)))
      : widest * 0.6;
  const size = Math.max(14, Math.min(18, (step - 6) / letters));
  pen.el("path", {
    d: `M${n(xs[0]! - 18)} ${n(y)}H${n(xs.at(-1)! + 24)}`,
    stroke: ink,
    "stroke-width": 3,
    "stroke-linecap": "round",
  });
  arrowHead(pen, xs.at(-1)! + 34, y, 1, 0, 13);
  xs.forEach((x, i) => {
    pen.el("path", {
      d: `M${n(x)} ${n(y - 9)}V${n(y + 9)}`,
      stroke: ink,
      "stroke-width": 2.5,
      "stroke-linecap": "round",
      class: "tick",
    });
    const l = labels[i]!;
    if (l === "?") tag(pen, x, y + 26, l, size);
    else if (l) pen.text(x, y + 26, l, { size });
  });
  for (const j of ahead) {
    const x1 = at(j.from);
    const x2 = at(j.to);
    arc(pen, x1 + 3, x2 - 3, y - 6, rise(x2 - x1), j.label);
  }
  for (const m of marks)
    drawThing(pen, m.thing, at(m.at), y - 8 - (thingSize - 8) / 2, thingSize - 8);
  let bottom = y + 42;
  if (back.length > 0) {
    const drop = Math.max(...back.map((j) => arcHeight(at(j.from) - at(j.to))));
    for (const j of back) {
      const x1 = at(j.from);
      const x2 = at(j.to);
      arc(pen, x1 - 3, x2 + 3, bottom, -arcHeight(x1 - x2), j.label);
    }
    bottom += drop + 30;
  }
  return { width: xs.at(-1)! + 36 + margin, height: bottom + margin };
}

function drawStairs(scene: LineScene, pen: Pen): Drawn {
  const p = points(scene);
  const c = colors[scene.color ?? defaultColor.stairs];
  const w = Math.min(60, 540 / (p + 1));
  const h = Math.min(34, 250 / p);
  const s = Math.min(thingSize, w - 4);
  const marks = scene.marks ?? [];
  const high = Math.max(p * h, ...marks.map((m) => m.at * h + s + 4));
  const ground = margin + high + 4;
  const left = margin + 8;
  pen.el("path", {
    d: `M${n(left - 4)} ${n(ground)}H${n(left + (p + 1) * w + 10)}`,
    stroke: ink,
    "stroke-width": 3,
    "stroke-linecap": "round",
  });
  for (let i = 1; i <= p; i++) {
    const x = left + i * w;
    const top = ground - i * h;
    pen.el("rect", {
      x,
      y: top,
      width: w,
      height: i * h,
      fill: c.fill,
      stroke: ink,
      "stroke-width": outline,
      "stroke-linejoin": "round",
      class: "step",
    });
    pen.el("rect", {
      x,
      y: top,
      width: w,
      height: 7,
      fill: c.dark,
      stroke: ink,
      "stroke-width": outline,
    });
    const label = scene.labels?.[i - 1];
    if (label === "?") tag(pen, x + w / 2, top + 7 + (h - 7) / 2 + 1, label, 15);
    else if (label)
      pen.text(x + w / 2, top + 7 + (h - 7) / 2, label, {
        size: Math.min(18, h - 14),
        fill: textOn(scene.color ?? defaultColor.stairs),
      });
  }
  for (const m of marks) {
    drawThing(pen, m.thing, left + m.at * w + w / 2, ground - m.at * h - s / 2 - 1, s);
  }
  return { width: left + (p + 1) * w + 10 + margin, height: ground + 2 + margin };
}

// --- words -------------------------------------------------------------------

export function ordinal(i: number): string {
  const tail = i % 100 >= 11 && i % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][i % 10] ?? "th");
  return `${i}${tail}`;
}

const a = (thing: Thing) => article(wordOf(thing));

/** dotted puts "…" where a line's unseen middle stands, after its unseen-th point. */
function dotted(words: string[], unseen: number | undefined, gaps = false): string[] {
  if (!unseen) return words;
  return gaps
    ? words.map((w, i) => (i + 1 === unseen ? "…" : w))
    : [...words.slice(0, unseen), "…", ...words.slice(unseen)];
}

function sayGaps(gaps: readonly string[] | undefined, what: string, unseen?: number): string {
  if (!gaps?.some((g) => g !== "")) return "";
  return ` The ${what}, from left to right: ${dotted(
    gaps.map((g) => (g === "" ? "not marked" : g)),
    unseen,
    true,
  ).join(", ")}.`;
}

function sayLabels(labels: readonly string[] | undefined, what: string, unseen?: number): string {
  if (!labels?.some((l) => l !== "")) return "";
  return ` The ${what} are marked, from left to right: ${dotted(
    labels.map((l) => (l === "" ? "no mark" : l)),
    unseen,
  ).join(", ")}.`;
}

/**
 * sayUnseen says that a line goes on unseen in its middle, and never how many points it holds:
 * the count is what a task asks.
 */
function sayUnseen(s: LineScene, line: string, what: string): string {
  if (!s.unseen) return "";
  return ` The ${line} goes on; its middle is not shown: dots stand between the ${what} at its left end and those at its right end.`;
}

/**
 * sayTotal says the label of the whole line, a length or a time alike: "The whole, from the first
 * post to the last, is marked 6 m."
 */
function sayTotal(s: LineScene, whole: string): string {
  if (!s.total) return "";
  return s.total === "?"
    ? ` ${capital(whole)} is marked ?: it is asked.`
    : ` ${capital(whole)} is marked ${s.total}.`;
}

// --- words in Russian --------------------------------------------------------

/**
 * ownTexts gives a scene its texts in a tongue — the labels of its points and gaps, its total and
 * its jumps' labels —, the rest as it stands, so that the picture measures what it draws.
 */
function ownTexts(s: LineScene, tongue: Tongue): LineScene {
  const own = (t: string) => (t === "" ? t : tongue.own(t));
  return {
    ...s,
    ...(s.labels ? { labels: s.labels.map(own) } : {}),
    ...(s.gaps ? { gaps: s.gaps.map(own) } : {}),
    ...(s.total === undefined ? {} : { total: own(s.total) }),
    ...(s.jumps
      ? { jumps: s.jumps.map((j) => (j.label === undefined ? j : { ...j, label: own(j.label) })) }
      : {}),
  };
}

/** The Russian of what a line's points are, counted, and as "between them" says them. */
type PointsRu = { noun: Noun; between: string };
const pointsRu: Record<"fence" | "row" | "belt", PointsRu> = {
  fence: {
    noun: noun("m", "столбик", "столбика", "столбиков", "столбики"),
    between: "столбиками",
  },
  row: {
    noun: noun("f", "картинка", "картинки", "картинок", "картинки"),
    between: "картинками",
  },
  belt: {
    noun: noun("f", "дырка", "дырки", "дырок", "дырки"),
    between: "дырками",
  },
};
const stepRu = noun("f", "ступенька", "ступеньки", "ступенек", "ступеньки");
const cutRu = noun("f", "линия распила", "линии распила", "линий распила", "линии распила");
const cardCutRu = noun("f", "линия разреза", "линии разреза", "линий разреза", "линии разреза");
const pieceRu = noun("m", "кусок", "куска", "кусков", "куски");
const tickRu = noun("n", "деление", "деления", "делений", "деления");

const capitalRu = (words: string) => `${words[0]!.toUpperCase()}${words.slice(1)}`;
const thingRu = (t: Thing) => nounOf(t).one;

function sayGapsRu(
  gaps: readonly string[] | undefined,
  what: string,
  own: (t: string) => string,
  unseen?: number,
): string {
  if (!gaps?.some((g) => g !== "")) return "";
  return ` ${what} слева направо: ${commas(
    dotted(
      gaps.map((g) => (g === "" ? "без подписи" : own(g))),
      unseen,
      true,
    ),
  )}.`;
}

function sayLabelsRu(
  labels: readonly string[] | undefined,
  of: string,
  way: string,
  own: (t: string) => string,
  unseen?: number,
): string {
  if (!labels?.some((l) => l !== "")) return "";
  return ` Подписи у ${of} ${way}: ${commas(
    dotted(
      labels.map((l) => (l === "" ? "без подписи" : own(l))),
      unseen,
    ),
  )}.`;
}

/** sayUnseenRu says that a line goes on unseen in its middle, and never how many points it holds. */
function sayUnseenRu(s: LineScene, line: string, its: string, between: string): string {
  if (!s.unseen) return "";
  return ` ${line} продолжается, ${its} середина не показана: между ${between} у левого конца и у правого стоят точки.`;
}

/** sayTotalRu says the label of the whole line: "Весь промежуток от первого столбика до последнего подписан: 6 м." */
function sayTotalRu(
  s: LineScene,
  whole: string,
  signed: string,
  own: (t: string) => string,
): string {
  if (!s.total) return "";
  return s.total === "?"
    ? ` ${whole} ${signed} знаком вопроса: это и спрашивается.`
    : ` ${whole} ${signed}: ${own(s.total)}.`;
}

function describeRu(s: LineScene, tongue: Tongue): string {
  const p = points(s);
  const own = (t: string) => tongue.own(t);
  const color = (fallback: ColorName) => colorsRu[s.color ?? fallback];
  const span = (first: string, last: string) => `Весь промежуток от ${first} до ${last}`;
  switch (s.style) {
    case "fence": {
      const w = pointsRu.fence;
      return `${capitalRu(color("brown").m)} забор: ${s.unseen ? w.noun.pl : counted(p, w.noun)} в ряд, соседние столбики соединены перекладинами.${sayUnseenRu(s, "Забор", "его", w.between)}${sayLabelsRu(s.labels, w.noun.many, "слева направо", own, s.unseen)}${sayGapsRu(s.gaps, `Промежутки между соседними ${w.between}`, own, s.unseen)}${sayTotalRu(s, span("первого столбика", "последнего"), "подписан", own)}`;
    }
    case "row": {
      const things = s.things!.map(
        (t, i) => `${thingRu(t)}${s.labels?.[i] ? ` (${own(s.labels[i])})` : ""}`,
      );
      const jumps = (s.jumps ?? [])
        .map(
          (j) =>
            ` Стрелка идёт от ${j.from}-й картинки к ${j.to}-й${j.label ? `, подпись: ${own(j.label)}` : ""}.`,
        )
        .join("");
      const w = pointsRu.row;
      return `${s.unseen ? "Картинки" : counted(p, w.noun)} в ряд, слева направо: ${dotted(things, s.unseen).join(", ")}.${sayUnseenRu(s, "Ряд", "его", w.between)}${sayGapsRu(s.gaps, `Промежутки между соседними ${w.between}`, own, s.unseen)}${sayTotalRu(s, span("первой картинки", "последней"), "подписан", own)}${jumps}`;
    }
    case "log":
      if (s.of === "card")
        return `${capitalRu(color(cardColor).f)} полоска картона: поперёк неё ${counted(p, cardCutRu)}, ${p === 1 ? "она делит" : "они делят"} её на ${counted(p + 1, pieceRu)}.${sayGapsRu(s.gaps, "Куски", own)}${sayTotalRu(s, "Вся полоска", "подписана", own)}`;
      return `${capitalRu(color("brown").n)} бревно: поперёк него ${counted(p, cutRu)}, ${p === 1 ? "она делит" : "они делят"} его на ${counted(p + 1, pieceRu)}.${sayGapsRu(s.gaps, "Куски", own)}${sayTotalRu(s, "Всё бревно", "подписано", own)}`;
    case "belt": {
      const w = pointsRu.belt;
      return `${capitalRu(color("yellow").f)} полоска: ${s.unseen ? w.noun.pl : counted(p, w.noun)} в ряд.${sayUnseenRu(s, "Полоска", "её", w.between)}${sayLabelsRu(s.labels, w.noun.many, "слева направо", own, s.unseen)}${sayGapsRu(s.gaps, `Промежутки между соседними ${w.between}`, own, s.unseen)}${sayTotalRu(s, span("первой дырки", "последней"), "подписан", own)}`;
    }
    case "numbers": {
      const by = s.by ?? 1;
      const changed = (s.labels ?? [])
        .map((l, i) => ({ l, i }))
        .filter(({ l, i }) => l !== String(valueAt(s, i)));
      const hidden = changed.length
        ? ` ${capitalRu(
            changed
              .map(({ l, i }) =>
                l === ""
                  ? `у ${i + 1}-го деления число не написано`
                  : `у ${i + 1}-го деления вместо числа написано ${own(l)}`,
              )
              .join("; "),
          )}.`
        : "";
      const shown = changed.length
        ? ` Написано: ${commas(tickLabels(s).map((l) => (l ? own(l) : "пусто")))}.`
        : "";
      const jumps = (s.jumps ?? [])
        .map(
          (j) =>
            ` Стрелка-прыжок от ${j.from} до ${j.to}${j.label ? `, подпись: ${own(j.label)}` : ""}.`,
        )
        .join("");
      const marks = (s.marks ?? [])
        .map((m) => ` ${capitalRu(thingRu(m.thing))} стоит у числа ${m.at}.`)
        .join("");
      return `Числовая прямая: ${counted(p, tickRu)}, числа от ${valueAt(s, 0)} до ${valueAt(s, p - 1)}${by === 1 ? "" : `, шаг ${by}`}.${hidden}${shown}${marks}${jumps}`;
    }
    case "stairs": {
      const marks = (s.marks ?? [])
        .map((m) => {
          const who = capitalRu(thingRu(m.thing));
          return m.at === 0
            ? ` ${who} стоит на полу перед первой ступенькой.`
            : ` ${who} стоит на ${m.at}-й ступеньке снизу.`;
        })
        .join("");
      return `${capitalRu(color("orange").f)} лестница: ${counted(p, stepRu)}, она поднимается слева направо.${sayLabelsRu(s.labels, stepRu.many, "снизу вверх", own)}${marks}`;
    }
  }
}

// --- the kind ----------------------------------------------------------------

export const line: Kind = {
  kind: "line",
  languages: ["en", "ru"],
  members: [
    "kind",
    "style",
    "count",
    "things",
    "start",
    "by",
    "labels",
    "gaps",
    "lengths",
    "total",
    "jumps",
    "marks",
    "color",
    "unseen",
    "of",
  ],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    if (
      typeof scene.style !== "string" ||
      !(lineStyles as readonly string[]).includes(scene.style)
    ) {
      oneOf(scene.style, lineStyles, "style", problems);
      return;
    }
    const style = scene.style as LineStyle;
    const takes = styleMembers[style];
    for (const key of Object.keys(scene)) {
      if (key === "kind" || key === "style" || !this.members.includes(key)) continue;
      if (!takes.includes(key))
        problems.push(
          `${key}: not a member of a line of style ${style}; it takes ${takes.join(", ")}`,
        );
    }
    let p: number;
    if (style === "row") {
      const things = list(scene.things, "things", problems, 2, rowMost);
      things.forEach((t, i) => {
        checkThing(t, `things[${i}]`, problems);
      });
      if (things.length > rowOfLong && things.some((t) => isObj(t) && isLong(t.card)))
        problems.push(
          `things: a row with a card of four digits or more holds at most ${rowOfLong}, to be read on a phone`,
        );
      p = things.length;
      if (p < 2 || p > rowMost) return;
    } else {
      const c = countOf[style];
      p = int(scene.count, "count", problems, c.least, c.most);
      if (p < c.least || p > c.most) return;
    }
    const typed = scene as unknown as LineScene;
    const g = style === "log" ? p + 1 : style === "stairs" || style === "numbers" ? 0 : p - 1;
    if (scene.labels !== undefined && takes.includes("labels"))
      checkLabels(
        scene.labels,
        "labels",
        p,
        style === "stairs" || style === "numbers" ? tickMost : labelMost,
        problems,
        style === "numbers",
      );
    if (scene.gaps !== undefined && takes.includes("gaps"))
      checkLabels(scene.gaps, "gaps", g, gapMost, problems);
    if (scene.total !== undefined && takes.includes("total"))
      text(scene.total, "total", problems, 8);
    if (scene.color !== undefined && takes.includes("color") && !isColor(scene.color))
      problems.push(`color: must be a colour: ${Object.keys(colors).join(", ")}`);
    if (scene.of !== undefined && takes.includes("of") && scene.of !== "card")
      problems.push('of: must be "card", or left out for a log of wood');
    if (scene.lengths !== undefined && takes.includes("lengths")) {
      const before = problems.length;
      const lengths = list(scene.lengths, "lengths", problems, g, g);
      if (Array.isArray(scene.lengths) && scene.lengths.length !== g)
        problems.push(`lengths: must hold exactly ${g}, one for each gap`);
      lengths.forEach((l, i) => {
        int(l, `lengths[${i}]`, problems, 1, largestNumber);
      });
      if (
        problems.length === before &&
        spread(
          style as keyof typeof room,
          lengths as number[],
          Array.isArray(scene.gaps) ? scene.gaps.map(String) : [],
        ) === undefined
      )
        problems.push(
          `lengths: too uneven to draw; the shortest gap would be under ${room[style as keyof typeof room].least} px beside the others, so make them closer or fewer`,
        );
    }
    if (scene.unseen !== undefined && takes.includes("unseen")) {
      const before = problems.length;
      const u = int(scene.unseen, "unseen", problems, 1, p - 1);
      if (problems.length === before) {
        if (scene.lengths !== undefined)
          problems.push(
            "lengths: a line whose middle is not shown has its gaps equal; leave lengths out",
          );
        else if (
          spread(style as keyof typeof room, lengthsOf({ ...typed, unseen: u })) === undefined
        )
          problems.push(
            `unseen: no room for the unseen middle beside ${p - 1} gaps; draw fewer ${style === "row" ? "things" : countOf[style as "fence" | "belt"].word}`,
          );
        if (
          Array.isArray(scene.gaps) &&
          scene.gaps[u - 1] !== undefined &&
          scene.gaps[u - 1] !== ""
        )
          problems.push(
            `gaps[${u - 1}]: the unseen middle is not one gap, so it carries no measure; write "" there`,
          );
        if (scene.jumps !== undefined)
          problems.push("jumps: a row whose middle is not shown takes no jumps");
      }
    }
    if (style === "numbers") {
      const start =
        scene.start === undefined ? 0 : int(scene.start, "start", problems, 0, largestNumber);
      const by = scene.by === undefined ? 1 : int(scene.by, "by", problems, 1, largestNumber);
      if (start + (p - 1) * by > largestNumber)
        problems.push(
          `count: the last tick would be ${start + (p - 1) * by}; numbers go up to ${largestNumber}`,
        );
      if (problems.length === 0) checkTicks(typed, problems);
    }
    const isTick = (v: unknown, path: string): boolean => {
      if (style === "numbers") {
        if (typeof v !== "number" || !Number.isInteger(v)) {
          problems.push(`${path}: must be a whole number on the line`);
          return false;
        }
        if (tickOf({ ...typed, count: p }, v) < 0) {
          problems.push(
            `${path}: ${v} is not on the line; its ticks are ${valueAt(typed, 0)} to ${valueAt(typed, p - 1)} by ${typed.by ?? 1}`,
          );
          return false;
        }
        return true;
      }
      const least = style === "stairs" ? 0 : 1;
      const before = problems.length;
      int(v, path, problems, least, p);
      return problems.length === before;
    };
    if (scene.jumps !== undefined && takes.includes("jumps")) {
      list(scene.jumps, "jumps", problems, 1, 8).forEach((j, i) => {
        const path = `jumps[${i}]`;
        if (!isObj(j)) {
          problems.push(`${path}: must be a jump with from, to and a label`);
          return;
        }
        only(j, ["from", "to", "label"], path, problems);
        const ok = isTick(j.from, `${path}.from`) && isTick(j.to, `${path}.to`);
        if (ok && j.from === j.to) problems.push(`${path}.to: must differ from from`);
        if (j.label === undefined) return;
        const label = text(j.label, `${path}.label`, problems, jumpMost);
        // Two jumps side by side keep their labels apart: a long one is no wider than its jump.
        if (!ok || label.length <= 4) return;
        const step = style === "numbers" ? tickStep(p) : room.row.least;
        const ticks =
          Math.abs((j.to as number) - (j.from as number)) /
          (style === "numbers" ? (typed.by ?? 1) : 1);
        if (textWidth(label, narrowTag) > step * ticks)
          problems.push(`${path}.label: "${label}" is wider than its jump; write it shorter`);
      });
    }
    if (scene.marks !== undefined && takes.includes("marks")) {
      const seen = new Set<unknown>();
      list(scene.marks, "marks", problems, 1, 4).forEach((m, i) => {
        const path = `marks[${i}]`;
        if (!isObj(m)) {
          problems.push(`${path}: must be a mark with at and a thing`);
          return;
        }
        only(m, ["at", "thing"], path, problems);
        if (isTick(m.at, `${path}.at`)) {
          if (seen.has(m.at)) problems.push(`${path}.at: another mark stands there`);
          seen.add(m.at);
        }
        checkThing(m.thing, `${path}.thing`, problems);
      });
    }
  },
  draw(scene: Obj, pen: Pen) {
    const typed = ownTexts(scene as unknown as LineScene, pen.tongue);
    switch (typed.style) {
      case "fence":
        return drawFence(typed, pen);
      case "row":
        return drawRow(typed, pen);
      case "log":
        return drawLog(typed, pen);
      case "belt":
        return drawBelt(typed, pen);
      case "numbers":
        return drawNumbers(typed, pen);
      case "stairs":
        return drawStairs(typed, pen);
    }
  },
  describe(scene: Obj, tongue: Tongue = english) {
    if (tongue.lang === "ru") return describeRu(scene as unknown as LineScene, tongue);
    const s = ownTexts(scene as unknown as LineScene, tongue);
    const p = points(s);
    const color = (fallback: ColorName) => colors[s.color ?? fallback].word;
    switch (s.style) {
      case "fence":
        return `${capital(article(color("brown")))} fence of ${s.unseen ? "" : `${p} `}posts in a row, every two neighbouring posts joined by rails.${sayUnseen(s, "fence", "posts")}${sayLabels(s.labels, "posts", s.unseen)}${sayGaps(s.gaps, "gaps between neighbouring posts", s.unseen)}${sayTotal(s, "the whole, from the first post to the last,")}`;
      case "row": {
        const things = s.things!.map(
          (t, i) => `${a(t)}${s.labels?.[i] ? ` (${s.labels[i]})` : ""}`,
        );
        const jumps = (s.jumps ?? [])
          .map(
            (j) =>
              ` An arrow goes from the ${ordinal(j.from)} to the ${ordinal(j.to)}${j.label ? `, marked ${j.label}` : ""}.`,
          )
          .join("");
        return `${s.unseen ? "Things" : `${p} things`} in a row, from left to right: ${dotted(things, s.unseen).join(", ")}.${sayUnseen(s, "row", "things")}${sayGaps(s.gaps, "gaps between neighbours", s.unseen)}${sayTotal(s, "the whole, from the first to the last,")}${jumps}`;
      }
      case "log":
        if (s.of === "card")
          return `${capital(article(color(cardColor)))} strip of card with ${p} cut line${p === 1 ? "" : "s"} across it, which make ${p + 1} pieces.${sayGaps(s.gaps, "pieces")}${sayTotal(s, "the whole strip")}`;
        return `${capital(article(color("brown")))} log with ${p} cut line${p === 1 ? "" : "s"} across it, which make ${p + 1} pieces.${sayGaps(s.gaps, "pieces")}${sayTotal(s, "the whole log")}`;
      case "belt":
        return `${capital(article(color("yellow")))} strip with ${s.unseen ? "" : `${p} `}holes in a row.${sayUnseen(s, "strip", "holes")}${sayLabels(s.labels, "holes", s.unseen)}${sayGaps(s.gaps, "gaps between neighbouring holes", s.unseen)}${sayTotal(s, "the whole, from the first hole to the last,")}`;
      case "numbers": {
        const by = s.by ?? 1;
        const changed = (s.labels ?? [])
          .map((l, i) => ({ l, i }))
          .filter(({ l, i }) => l !== String(valueAt(s, i)));
        const hidden = changed.length
          ? ` ${capital(
              changed
                .map(({ l, i }) =>
                  l === ""
                    ? `the number at the ${ordinal(i + 1)} tick is not written`
                    : `the ${ordinal(i + 1)} tick shows ${l} instead of its number`,
                )
                .join("; "),
            )}.`
          : "";
        const shown = changed.length
          ? ` Written: ${tickLabels(s)
              .map((l) => l || "blank")
              .join(", ")}.`
          : "";
        const jumps = (s.jumps ?? [])
          .map(
            (j) =>
              ` A jump arrow from ${j.from} to ${j.to}${j.label ? `, marked ${j.label}` : ""}.`,
          )
          .join("");
        const marks = (s.marks ?? [])
          .map((m) =>
            ` ${a(m.thing)} stands at ${m.at}.`.replace(/^ a/, " A").replace(/^ an/, " An"),
          )
          .join("");
        return `A number line with ${p} ticks for the numbers ${valueAt(s, 0)} to ${valueAt(s, p - 1)}${by === 1 ? "" : `, counting by ${by}`}.${hidden}${shown}${marks}${jumps}`;
      }
      case "stairs": {
        const marks = (s.marks ?? [])
          .map((m) => {
            const who = a(m.thing);
            const big = who[0]!.toUpperCase() + who.slice(1);
            return m.at === 0
              ? ` ${big} stands on the floor before the first step.`
              : ` ${big} stands on the ${ordinal(m.at)} step from the bottom.`;
          })
          .join("");
        return `${color("orange")[0]!.toUpperCase()}${color("orange").slice(1)} stairs of ${p} steps going up from left to right.${sayLabels(s.labels, "steps").replace("from left to right", "from the bottom up")}${marks}`;
      }
    }
  },
};
