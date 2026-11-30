import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { type Pen, textWidth } from "../pen.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems, text } from "../read.ts";
import { type ColorName, colorNames, colors, ink, isColor, outline, textOn } from "../style.ts";
import { n } from "../svg.ts";
import { capital } from "../words.ts";
import { circlePath, sectorPath } from "./fraction.ts";
import {
  decimalOf,
  drawNum,
  type Num,
  numBox,
  type Pieces,
  piecesOf,
  readNum,
  sayNum,
} from "./numberline-parts.ts";
import { frac, plus, times } from "./round.ts";

/**
 * Pie: the parts of a whole, in one of three styles — a pie chart, a circle
 * cut from its centre into sectors, the first starting at the top and the
 * rest clockwise; a percent bar, a strip cut across into parts from the
 * left; or a hundred square, 10 rows of 10 small squares coloured row by
 * row from the top left. A part takes its exact share of the whole, as the
 * scene writes it — "1/4", "25%", "12.5%", "0.4" or "90°" —, so that the
 * picture is drawn to it, and it carries a colour and, if any part does, a
 * name the key gives. On a part is written its share as a percent, a
 * fraction or degrees, or how many of the whole it is, worked out from the
 * share and the total; or "?" where a question asks; or nothing. A chart
 * may carry a title above and its total below, written or "?". cells cuts
 * every circle or bar into that many equal slices by thin lines, each part
 * a whole number of them, so that a learner can count them; a hundred square
 * is always counted in its small squares. Where a part can be counted so,
 * the words necessarily say how many slices or squares it takes, since that
 * is what the picture shows; otherwise they say only what is written.
 * One to three pies stand side by side, one to four bars one under another,
 * and a hundred square stands alone.
 */
export const pieStyles = ["pie", "bar", "square"] as const;
export type PieStyle = (typeof pieStyles)[number];
export const partWritings = ["percent", "fraction", "degrees", "count", "none"] as const;
export type PartWriting = (typeof partWritings)[number];
export const totalWritings = ["number", "ask", "none"] as const;
export type TotalWriting = (typeof totalWritings)[number];

export type PiePart = {
  share: string;
  color: ColorName;
  label?: string;
  write?: PartWriting;
  ask?: true;
};
export type PieChart = {
  parts: PiePart[];
  title?: string;
  total?: number;
  writeTotal?: TotalWriting;
};
export type PieScene = {
  kind: "pie";
  style?: PieStyle;
  charts: PieChart[];
  write?: PartWriting;
  unit?: string;
  cells?: number;
};

const mostCharts: Record<PieStyle, number> = { pie: 3, bar: 4, square: 1 };
const mostParts: Record<PieStyle, number> = { pie: 8, bar: 6, square: 6 };
const mostCells: Record<PieStyle, number> = { pie: 36, bar: 20, square: 100 };
const labelMost = 12;
const titleMost = 24;
const unitMost = 12;
const totalMost = 100_000;
/** The widest picture, its margins left out. */
const wide = 616;
const radii = [118, 100, 78];
const valueSize = 18;
const keySize = 15;
const titleSize = 16;
const totalSize = 15;
const barWidth = 520;
const barHeight = 54;
const cell = 26;
/** The smallest sector a pie draws, in degrees, and the narrowest part of a bar, in pixels. */
const thinnest = 9;
const narrowest = 16;

// --- what a part is and what is written on it ----------------------------------------------

/**
 * readShare reads a share as a scene writes it: a fraction "3/8", a decimal
 * "0.375", a percent "37.5%" or degrees "135°"; undefined when it is none.
 */
export function readShare(text: string): Num | undefined {
  if (text.endsWith("%")) {
    const p = readNum(text.slice(0, -1));
    return p && frac(p.p, p.q * 100);
  }
  if (text.endsWith("°")) {
    const d = readNum(text.slice(0, -1));
    return d && frac(d.p, d.q * 360);
  }
  return readNum(text);
}

/** shareOf is a part's share of its whole. */
export function shareOf(part: PiePart): Num {
  return readShare(part.share)!;
}

/** writingOf is what is written on a part, "ask" where it shows "?". */
export function writingOf(s: PieScene, part: PiePart): PartWriting | "ask" {
  return part.ask ? "ask" : (part.write ?? s.write ?? "percent");
}

/** styleOf is the scene's style, a pie unless it says otherwise. */
export function styleOf(s: PieScene): PieStyle {
  return s.style ?? "pie";
}

/** cellsOf is how many equal slices or squares a whole is cut into, so that parts are counted; 0 when none. */
export function cellsOf(s: PieScene): number {
  return styleOf(s) === "square" ? 100 : (s.cells ?? 0);
}

/** totalShown is how a chart's total is written: its number, "?" or nothing. */
export function totalShown(chart: PieChart): TotalWriting {
  return chart.total === undefined ? "none" : (chart.writeTotal ?? "number");
}

/** percentOf writes a share as a percent, "12.5%", or undefined when it takes more than two places. */
export function percentOf(share: Num): string | undefined {
  const d = decimalOf(times(share, frac(100)), 2);
  return d === undefined ? undefined : `${d}%`;
}

/** degreesOf is a share of a whole turn in degrees, when it is a whole number of them. */
export function degreesOf(share: Num): number | undefined {
  const d = times(share, frac(360));
  return d.q === 1 ? d.p : undefined;
}

/** countOf is how many of the chart's total a part is, when the total is known and the count whole. */
export function countOf(chart: PieChart, part: PiePart): number | undefined {
  if (chart.total === undefined) return undefined;
  const c = times(shareOf(part), frac(chart.total));
  return c.q === 1 ? c.p : undefined;
}

/** The written value of a part: what is drawn on it or beside it, undefined for none. */
type Written = { pieces: Pieces; ask: boolean } | undefined;

function writtenOf(s: PieScene, chart: PieChart, part: PiePart): Written {
  const plain = (whole: string): Pieces => ({ sign: "", whole, top: "", bottom: "" });
  switch (writingOf(s, part)) {
    case "ask":
      return { pieces: plain("?"), ask: true };
    case "percent":
      return { pieces: plain(percentOf(shareOf(part))!), ask: false };
    case "fraction":
      return { pieces: piecesOf(shareOf(part), "fraction"), ask: false };
    case "degrees":
      return { pieces: plain(`${degreesOf(shareOf(part))}°`), ask: false };
    case "count":
      return { pieces: plain(String(countOf(chart, part))), ask: false };
    default:
      return undefined;
  }
}

/** boxOf is the room a written value takes: "?" stands in a dashed box. */
function boxOf(w: Written, size: number): { w: number; h: number } {
  if (!w) return { w: 0, h: 0 };
  if (w.ask) return { w: 30, h: 30 };
  const b = numBox(w.pieces, size);
  return { w: b.w + 4, h: b.h + 2 };
}

function drawWritten(pen: Pen, w: Written, x: number, y: number, size: number, fill: string) {
  if (!w) return;
  if (w.ask) {
    pen.el("rect", {
      x: x - 14,
      y: y - 14,
      width: 28,
      height: 28,
      rx: 7,
      fill: "#ffffff",
      stroke: ink,
      "stroke-width": 2,
      "stroke-dasharray": "4 3",
      class: "ask",
    });
    pen.text(x, y, "?", { size: 18 });
    return;
  }
  drawNum(pen, x, y, w.pieces, size, fill);
}

// --- layout ---------------------------------------------------------------------------------

type Box = { x0: number; y0: number; x1: number; y1: number };
const overlaps = (a: Box, b: Box, gap = 3) =>
  a.x0 < b.x1 + gap && b.x0 < a.x1 + gap && a.y0 < b.y1 + gap && b.y0 < a.y1 + gap;

/** A written value placed on a pie, relative to the centre; out when it stands outside the circle. */
type Spot = { x: number; y: number; out: boolean };

/** The angles of a pie's sectors, clockwise from the top, in radians. */
function anglesOf(chart: PieChart): { a0: number; a1: number }[] {
  let at = frac(0);
  return chart.parts.map((part) => {
    const a0 = (at.p / at.q) * 2 * Math.PI;
    at = plus(at, shareOf(part));
    return { a0, a1: (at.p / at.q) * 2 * Math.PI };
  });
}

/** inside tells whether a point, relative to the centre, lies in a sector with room to spare. */
function inside(x: number, y: number, r: number, a0: number, a1: number): boolean {
  const d = Math.hypot(x, y);
  if (d > r - 5) return false;
  let phi = Math.atan2(x, -y);
  if (phi < 0) phi += 2 * Math.PI;
  if (phi < a0 || phi > a1) return d < 1e-9;
  const away = (a: number) => {
    // The distance from the point to the edge of the sector at angle a.
    const ux = Math.sin(a);
    const uy = -Math.cos(a);
    const along = x * ux + y * uy;
    return along <= 0 ? d : Math.abs(x * uy - y * ux);
  };
  return a1 - a0 >= 2 * Math.PI - 1e-9 || Math.min(away(a0), away(a1)) >= 4;
}

/**
 * spotsOf places each part's written value: inside its sector, as near the
 * middle of it as fits, or outside the circle by the middle of its arc.
 */
function spotsOf(s: PieScene, chart: PieChart, r: number): (Spot | undefined)[] {
  const angles = anglesOf(chart);
  return chart.parts.map((part, i) => {
    const w = writtenOf(s, chart, part);
    if (!w) return undefined;
    const { a0, a1 } = angles[i]!;
    const b = boxOf(w, valueSize);
    const mid = (a0 + a1) / 2;
    const ux = Math.sin(mid);
    const uy = -Math.cos(mid);
    for (const k of [0.62, 0.52, 0.72, 0.42]) {
      const x = ux * r * k;
      const y = uy * r * k;
      const corners: [number, number][] = [
        [x - b.w / 2, y - b.h / 2],
        [x + b.w / 2, y - b.h / 2],
        [x - b.w / 2, y + b.h / 2],
        [x + b.w / 2, y + b.h / 2],
      ];
      if (corners.every(([cx, cy]) => inside(cx, cy, r, a0, a1))) return { x, y, out: false };
    }
    const reach = r + 12 + Math.abs(ux) * (b.w / 2) + Math.abs(uy) * (b.h / 2);
    return { x: ux * reach, y: uy * reach, out: true };
  });
}

/** keyOf lists the names of the key, each with its colour, in the order they first come. */
function keyOf(s: PieScene): { label: string; color: ColorName }[] {
  const out: { label: string; color: ColorName }[] = [];
  for (const chart of s.charts)
    for (const part of chart.parts)
      if (part.label !== undefined && !out.some((k) => k.label === part.label))
        out.push({ label: part.label, color: part.color });
  return out;
}

const swatch = 18;

/** keyRows lays a key out in rows no wider than a width: the entries of each row, and its width. */
function keyRows(s: PieScene, width: number): { entries: number[]; w: number }[] {
  const rows: { entries: number[]; w: number }[] = [];
  keyOf(s).forEach((k, i) => {
    const w = swatch + 8 + textWidth(k.label, keySize);
    const last = rows.at(-1);
    if (last && last.w + 22 + w <= width) {
      last.entries.push(i);
      last.w += 22 + w;
    } else rows.push({ entries: [i], w });
  });
  return rows;
}

type PieLayout = {
  width: number;
  height: number;
  /** The centres of the pies, or the top left corners of the bars and of the square. */
  at: { x: number; y: number }[];
  r: number;
  spots: (Spot | undefined)[][];
  key: { x: number; y: number; column: boolean } | undefined;
  /** The middle of the line of a total under a pie or a square. */
  totalY: number;
  /** A problem of the layout, with the path it starts at, when it cannot be drawn well. */
  problem?: string;
};

function totalWords(s: PieScene, chart: PieChart): string {
  const shown = totalShown(chart);
  const value = shown === "ask" ? "?" : String(chart.total);
  return `Total: ${value}${s.unit ? ` ${s.unit}` : ""}`;
}

function pieLayout(s: PieScene): PieLayout {
  const k = s.charts.length;
  const r = radii[k - 1]!;
  const spots = s.charts.map((c) => spotsOf(s, c, r));
  const titled = s.charts.some((c) => c.title !== undefined);
  const totalled = s.charts.some((c) => totalShown(c) !== "none");
  let problem: string | undefined;
  // The extent of each pie with its outside values, relative to its centre.
  const extents = s.charts.map((chart, i) => {
    const box: Box = { x0: -r, y0: -r, x1: r, y1: r };
    const placed: Box[] = [];
    chart.parts.forEach((part, j) => {
      const at = spots[i]![j];
      if (!at?.out) return;
      const b = boxOf(writtenOf(s, chart, part), valueSize);
      const own = {
        x0: at.x - b.w / 2,
        y0: at.y - b.h / 2,
        x1: at.x + b.w / 2,
        y1: at.y + b.h / 2,
      };
      const clash = placed.findIndex((p) => overlaps(p, own));
      if (clash >= 0 && !problem)
        problem = `charts[${i}].parts[${j}]: its sector is too narrow for what is written on it, and outside the circle it meets another; make it larger or write none`;
      placed.push(own);
      box.x0 = Math.min(box.x0, own.x0);
      box.y0 = Math.min(box.y0, own.y0);
      box.x1 = Math.max(box.x1, own.x1);
      box.y1 = Math.max(box.y1, own.y1);
    });
    const title = chart.title ? textWidth(chart.title, titleSize) : 0;
    const total =
      totalShown(chart) !== "none" ? textWidth(totalWords(s, chart), totalSize) + 30 : 0;
    const half = Math.max(-box.x0, box.x1, title / 2, total / 2);
    return { ...box, half };
  });
  const up = Math.max(...extents.map((e) => -e.y0));
  const down = Math.max(...extents.map((e) => e.y1));
  const top = margin + (titled ? 30 : 0);
  const cy = top + up;
  let x = margin;
  const at = extents.map((e) => {
    const c = { x: x + e.half, y: cy };
    x += 2 * e.half + 28;
    return c;
  });
  let width = x - 28 + margin;
  let height = cy + down + (totalled ? 34 : 4) + margin;
  const names = keyOf(s);
  let key: PieLayout["key"];
  if (names.length > 0) {
    const column = Math.max(...names.map((nm) => swatch + 8 + textWidth(nm.label, keySize)));
    if (k === 1 && width + 18 + column <= wide + 2 * margin) {
      const tall = names.length * 30;
      key = { x: width - margin + 18, y: cy - tall / 2, column: true };
      width += 18 + column;
    } else {
      const rows = keyRows(s, wide);
      key = { x: margin, y: height - margin + 4, column: false };
      width = Math.max(width, Math.max(...rows.map((row) => row.w)) + 2 * margin);
      height += rows.length * 30 + 4;
    }
  }
  if (width > wide + 2 * margin && !problem)
    problem = `charts: the pies would be ${Math.round(width)} px wide, more than ${wide + 2 * margin}; take fewer charts or shorter titles`;
  const totalY = cy + down + 20;
  return { width, height, at, r, spots, key, totalY, ...(problem ? { problem } : {}) };
}

function barLayout(s: PieScene): PieLayout {
  const headed = (c: PieChart) => c.title !== undefined || totalShown(c) !== "none";
  let y = margin;
  const at = s.charts.map((c) => {
    if (headed(c)) y += 30;
    const one = { x: margin, y };
    y += barHeight + 22;
    return one;
  });
  let height = y - 22 + margin;
  let problem: string | undefined;
  s.charts.forEach((chart, i) => {
    const title = chart.title ? textWidth(chart.title, titleSize) : 0;
    const total =
      totalShown(chart) !== "none" ? textWidth(totalWords(s, chart), totalSize) + 30 : 0;
    if (title + total + 24 > barWidth && !problem)
      problem = `charts[${i}].title: the title and the total do not fit above the bar together; shorten the title`;
    chart.parts.forEach((part, j) => {
      const share = shareOf(part);
      const w = (share.p / share.q) * barWidth;
      const b = boxOf(writtenOf(s, chart, part), 16);
      if (problem) return;
      if (w < narrowest)
        problem = `charts[${i}].parts[${j}]: too narrow to see in a bar; give it a larger share`;
      else if (b.w > 0 && b.w + 6 > w)
        problem = `charts[${i}].parts[${j}]: what is written does not fit in its part of the bar; make the part larger or write none`;
    });
  });
  let key: PieLayout["key"];
  if (keyOf(s).length > 0) {
    const rows = keyRows(s, barWidth);
    key = { x: margin, y: height - margin + 6, column: false };
    height += rows.length * 30 + 6;
  }
  return {
    width: barWidth + 2 * margin,
    height,
    at,
    r: 0,
    spots: [],
    key,
    totalY: 0,
    ...(problem ? { problem } : {}),
  };
}

/** The column of names in the key of a hundred square: its width, 0 when the parts have none. */
function namesWidth(chart: PieChart): number {
  const widths = chart.parts.map((part) => (part.label ? textWidth(part.label, keySize) + 14 : 0));
  return Math.max(...widths);
}

/** The width of the key of a hundred square: a swatch, a column of names, then what is written. */
function squareKeyWidth(s: PieScene): number {
  const chart = s.charts[0]!;
  const written = chart.parts.map((part) => boxOf(writtenOf(s, chart, part), 16).w);
  return swatch + 10 + namesWidth(chart) + Math.max(...written);
}

function squareLayout(s: PieScene): PieLayout {
  const chart = s.charts[0]!;
  const top = margin + (chart.title ? 30 : 0);
  const side = cell * 10;
  const keyW = squareKeyWidth(s);
  const width = margin + side + 24 + keyW + margin;
  const height = top + side + (totalShown(chart) !== "none" ? 34 : 0) + margin;
  // Names of 12 letters at most and values of 6 keep the key, and a title of 24 letters, in the width.
  const title = chart.title ? textWidth(chart.title, titleSize) : 0;
  const rows = chart.parts.length;
  return {
    width: Math.max(width, margin * 2 + title),
    height,
    at: [{ x: margin, y: top }],
    r: 0,
    spots: [],
    key: { x: margin + side + 24, y: top + side / 2 - (rows * 38) / 2, column: true },
    totalY: top + side + 20,
  };
}

function layoutOf(s: PieScene): PieLayout {
  const style = styleOf(s);
  return style === "pie" ? pieLayout(s) : style === "bar" ? barLayout(s) : squareLayout(s);
}

// --- drawing ----------------------------------------------------------------------------------

function drawTitle(pen: Pen, x: number, y: number, title: string | undefined, anchor = "middle") {
  if (title)
    pen.text(x, y, title, { size: titleSize, anchor: anchor as "middle" | "start" | "end" });
}

function drawTotal(pen: Pen, s: PieScene, chart: PieChart, x: number, y: number, anchor: string) {
  const shown = totalShown(chart);
  if (shown === "none") return;
  const words = totalWords(s, chart);
  const w = textWidth(words, totalSize);
  const left = anchor === "middle" ? x - w / 2 : anchor === "end" ? x - w : x;
  pen.add('<g class="total">');
  if (shown === "number")
    pen.text(left, y, words, { size: totalSize, weight: 600, anchor: "start" });
  else {
    const before = "Total: ";
    pen.text(left, y, before, { size: totalSize, weight: 600, anchor: "start" });
    const qx = left + textWidth(before, totalSize) + 16;
    drawWritten(
      pen,
      { pieces: { sign: "", whole: "?", top: "", bottom: "" }, ask: true },
      qx,
      y,
      16,
      ink,
    );
    if (s.unit) pen.text(qx + 20, y, s.unit, { size: totalSize, weight: 600, anchor: "start" });
  }
  pen.add("</g>");
}

function drawPies(pen: Pen, s: PieScene, lay: PieLayout): void {
  const cells = cellsOf(s);
  s.charts.forEach((chart, i) => {
    const c = lay.at[i]!;
    const r = lay.r;
    const angles = anglesOf(chart);
    chart.parts.forEach((part, j) => {
      const { a0, a1 } = angles[j]!;
      pen.el("path", {
        class: "part",
        d: sectorPath(c, r, a0, a1),
        fill: colors[part.color].fill,
        stroke: ink,
        "stroke-width": 2,
        "stroke-linejoin": "round",
      });
      if (cells > 0) {
        // The thin lines between the slices of a part, in its own darker colour.
        const k = Math.round(((a1 - a0) / (2 * Math.PI)) * cells);
        for (let m = 1; m < k; m++) {
          const a = a0 + (m * 2 * Math.PI) / cells;
          pen.el("path", {
            class: "slice",
            d: `M${n(c.x)} ${n(c.y)}L${n(c.x + r * Math.sin(a))} ${n(c.y - r * Math.cos(a))}`,
            stroke: colors[part.color].dark,
            "stroke-width": 1.4,
          });
        }
      }
    });
    pen.el("path", { d: circlePath(c, r), fill: "none", stroke: ink, "stroke-width": outline });
    chart.parts.forEach((part, j) => {
      const at = lay.spots[i]![j];
      if (!at) return;
      const w = writtenOf(s, chart, part);
      if (at.out) {
        const mid = (angles[j]!.a0 + angles[j]!.a1) / 2;
        pen.el("path", {
          d: `M${n(c.x + 0.9 * r * Math.sin(mid))} ${n(c.y - 0.9 * r * Math.cos(mid))}L${n(c.x + (r + 8) * Math.sin(mid))} ${n(c.y - (r + 8) * Math.cos(mid))}`,
          stroke: ink,
          "stroke-width": 1.6,
          "stroke-linecap": "round",
        });
      }
      drawWritten(pen, w, c.x + at.x, c.y + at.y, valueSize, at.out ? ink : textOn(part.color));
    });
    drawTitle(pen, c.x, margin + 12, chart.title);
    drawTotal(pen, s, chart, c.x, lay.totalY, "middle");
  });
}

function drawBars(pen: Pen, s: PieScene, lay: PieLayout): void {
  const cells = cellsOf(s);
  s.charts.forEach((chart, i) => {
    const { x, y } = lay.at[i]!;
    drawTitle(pen, x, y - 16, chart.title, "start");
    drawTotal(pen, s, chart, x + barWidth, y - 16, "end");
    let from = frac(0);
    chart.parts.forEach((part) => {
      const share = shareOf(part);
      const x0 = x + (from.p / from.q) * barWidth;
      from = plus(from, share);
      const x1 = x + (from.p / from.q) * barWidth;
      pen.el("rect", {
        class: "part",
        x: x0,
        y,
        width: x1 - x0,
        height: barHeight,
        fill: colors[part.color].fill,
        stroke: ink,
        "stroke-width": 2,
      });
      if (cells > 0) {
        const k = Math.round((share.p / share.q) * cells);
        for (let m = 1; m < k; m++) {
          const at = x0 + (m * barWidth) / cells;
          pen.el("path", {
            class: "slice",
            d: `M${n(at)} ${n(y)}V${n(y + barHeight)}`,
            stroke: colors[part.color].dark,
            "stroke-width": 1.4,
          });
        }
      }
      drawWritten(
        pen,
        writtenOf(s, chart, part),
        (x0 + x1) / 2,
        y + barHeight / 2,
        16,
        textOn(part.color),
      );
    });
    pen.el("rect", {
      x,
      y,
      width: barWidth,
      height: barHeight,
      rx: 3,
      fill: "none",
      stroke: ink,
      "stroke-width": outline,
    });
  });
}

/** squareCells are the colours of a hundred square's small squares, row by row from the top left. */
export function squareCells(chart: PieChart): ColorName[] {
  return chart.parts.flatMap((part) => {
    const k = times(shareOf(part), frac(100)).p;
    return Array.from({ length: k }, () => part.color);
  });
}

function drawSquare(pen: Pen, s: PieScene, lay: PieLayout): void {
  const chart = s.charts[0]!;
  const { x, y } = lay.at[0]!;
  squareCells(chart).forEach((color, i) => {
    pen.el("rect", {
      class: "cell",
      x: x + (i % 10) * cell,
      y: y + Math.floor(i / 10) * cell,
      width: cell,
      height: cell,
      fill: colors[color].fill,
      stroke: ink,
      "stroke-width": 1.2,
    });
  });
  pen.el("rect", {
    x,
    y,
    width: cell * 10,
    height: cell * 10,
    fill: "none",
    stroke: ink,
    "stroke-width": outline,
  });
  drawTitle(pen, x + cell * 5, margin + 12, chart.title);
  drawTotal(pen, s, chart, x + cell * 5, lay.totalY, "middle");
  const key = lay.key!;
  chart.parts.forEach((part, j) => {
    const ky = key.y + j * 38 + 19;
    drawSwatch(pen, key.x, ky, part.color);
    const kx = key.x + swatch + 10;
    if (part.label) pen.text(kx, ky, part.label, { size: keySize, weight: 600, anchor: "start" });
    const w = writtenOf(s, chart, part);
    const b = boxOf(w, 16);
    drawWritten(pen, w, kx + namesWidth(chart) + b.w / 2, ky, 16, ink);
  });
}

function drawSwatch(pen: Pen, x: number, cy: number, color: ColorName): void {
  pen.el("rect", {
    class: "swatch",
    x,
    y: cy - swatch / 2,
    width: swatch,
    height: swatch,
    rx: 4,
    fill: colors[color].fill,
    stroke: ink,
    "stroke-width": 2,
  });
}

function drawKey(pen: Pen, s: PieScene, lay: PieLayout): void {
  const key = lay.key;
  if (!key || styleOf(s) === "square") return;
  const names = keyOf(s);
  pen.add('<g class="key">');
  if (key.column) {
    names.forEach((nm, i) => {
      const cy = key.y + i * 30 + 15;
      drawSwatch(pen, key.x, cy, nm.color);
      pen.text(key.x + swatch + 8, cy, nm.label, { size: keySize, weight: 600, anchor: "start" });
    });
  } else {
    const width = styleOf(s) === "bar" ? barWidth : wide;
    keyRows(s, width).forEach((row, r) => {
      const cy = key.y + r * 30 + 15;
      let x = key.x + (lay.width - 2 * margin - row.w) / 2;
      for (const i of row.entries) {
        const nm = names[i]!;
        drawSwatch(pen, x, cy, nm.color);
        pen.text(x + swatch + 8, cy, nm.label, { size: keySize, weight: 600, anchor: "start" });
        x += swatch + 8 + textWidth(nm.label, keySize) + 22;
      }
    });
  }
  pen.add("</g>");
}

// --- checking -----------------------------------------------------------------------------------

const chartMembers = ["parts", "title", "total", "writeTotal"];
const partMembers = ["share", "color", "label", "write", "ask"];

function checkPart(
  s: Obj,
  chart: Obj,
  part: unknown,
  path: string,
  style: PieStyle,
  problems: Problems,
): Num | undefined {
  if (!isObj(part)) {
    problems.push(`${path}: must be a part, as {"share": "1/4", "color": "red"}`);
    return undefined;
  }
  only(part, partMembers, path, problems, "a part");
  if (!isColor(part.color))
    problems.push(`${path}.color: must be a colour: ${colorNames.join(", ")}`);
  if (part.label !== undefined) text(part.label, `${path}.label`, problems, labelMost);
  if (part.ask !== undefined && part.ask !== true)
    problems.push(`${path}.ask: must be true, for "?" where a question asks`);
  const before = problems.length;
  if (part.write !== undefined) oneOf(part.write, partWritings, `${path}.write`, problems);
  const share = typeof part.share === "string" ? readShare(part.share) : undefined;
  if (share === undefined) {
    problems.push(
      `${path}.share: must be the part's exact share of the whole, as "1/4", "0.25", "25%" or "90°"`,
    );
    return undefined;
  }
  if (share.p <= 0 || share.p >= share.q) {
    problems.push(`${path}.share: must be more than 0 and less than the whole`);
    return undefined;
  }
  if (problems.length > before) return share;
  const write = part.ask ? "ask" : ((part.write ?? s.write ?? "percent") as PartWriting);
  const cells = style === "square" ? 100 : typeof s.cells === "number" ? s.cells : 0;
  if (cells > 0 && times(share, frac(cells)).q !== 1)
    problems.push(
      `${path}.share: ${part.share} of ${cells} ${style === "square" ? "small squares" : "slices"} is not a whole number of them`,
    );
  if (write === "percent" && percentOf(share) === undefined)
    problems.push(
      `${path}.share: ${part.share} is not a percent with at most two decimal places; write it as a fraction`,
    );
  if (write === "degrees" && degreesOf(share) === undefined)
    problems.push(`${path}.share: ${part.share} is not a whole number of degrees`);
  if (write === "count") {
    const total = chart.total;
    if (typeof total !== "number")
      problems.push(`${path}.write: a count is worked out from the chart's total; give the total`);
    else if (times(share, frac(total)).q !== 1)
      problems.push(`${path}.share: ${part.share} of ${total} is not a whole number`);
  }
  return share;
}

function checkChart(s: Obj, chart: unknown, i: number, style: PieStyle, problems: Problems): void {
  const path = `charts[${i}]`;
  if (!isObj(chart)) {
    problems.push(`${path}: must be a chart, as {"parts": [{"share": "1/2", "color": "red"}, …]}`);
    return;
  }
  only(chart, chartMembers, path, problems, "a chart");
  if (chart.title !== undefined) text(chart.title, `${path}.title`, problems, titleMost);
  if (chart.total !== undefined) int(chart.total, `${path}.total`, problems, 1, totalMost);
  if (chart.writeTotal !== undefined) {
    oneOf(chart.writeTotal, totalWritings, `${path}.writeTotal`, problems);
    if (chart.total === undefined)
      problems.push(`${path}.writeTotal: the chart has no total to write`);
  }
  const parts = list(chart.parts, `${path}.parts`, problems, 2, mostParts[style]);
  const before = problems.length;
  const shares = parts.map((p, j) =>
    checkPart(s, chart, p, `${path}.parts[${j}]`, style, problems),
  );
  if (problems.length > before) return;
  const ps = parts as PiePart[];
  ps.forEach((p, j) => {
    if (ps.findIndex((q) => q.color === p.color) < j)
      problems.push(`${path}.parts[${j}].color: ${p.color} is the colour of an earlier part`);
    if (p.label !== undefined && ps.findIndex((q) => q.label === p.label) < j)
      problems.push(`${path}.parts[${j}].label: ${p.label} names an earlier part`);
  });
  const sum = shares.reduce<Num>((a, b) => plus(a, b!), frac(0));
  if (sum.p !== sum.q)
    problems.push(
      `${path}.parts: the shares add up to ${sayNum(sum, "fraction")}, and the parts of a whole make 1`,
    );
  if (style === "pie")
    shares.forEach((sh, j) => {
      if ((sh!.p / sh!.q) * 360 < thinnest)
        problems.push(
          `${path}.parts[${j}].share: a sector of less than ${thinnest}° is too thin to see`,
        );
    });
}

/** checkNames holds the key to one colour for each name: every part named or none, a name one colour. */
function checkNames(s: PieScene, problems: Problems): void {
  const parts = s.charts.flatMap((c, i) =>
    c.parts.map((p, j) => ({ p, at: `charts[${i}].parts[${j}]` })),
  );
  const named = parts.filter(({ p }) => p.label !== undefined);
  if (named.length > 0 && named.length < parts.length) {
    const bare = parts.find(({ p }) => p.label === undefined)!;
    problems.push(`${bare.at}.label: name every part or none, so that the key names them all`);
    return;
  }
  for (const { p, at } of named) {
    const other = named.find(({ p: q }) => (q.label === p.label) !== (q.color === p.color));
    if (other) {
      problems.push(
        `${at}: across the charts a name keeps one colour and a colour one name, as the key shows them; ${other.at} breaks it`,
      );
      return;
    }
  }
}

// --- words ----------------------------------------------------------------------------------

function writtenWords(s: PieScene, chart: PieChart, part: PiePart): string {
  const w = writtenOf(s, chart, part);
  if (!w) return "nothing written";
  if (w.ask) return "a question mark";
  const { whole, top, bottom } = w.pieces;
  const sign = w.pieces.sign === "−" ? "-" : w.pieces.sign;
  return top ? `${sign}${whole ? `${whole} ` : ""}${top}/${bottom}` : `${sign}${whole}`;
}

function partWords(s: PieScene, chart: PieChart, part: PiePart): string {
  const cells = cellsOf(s);
  const name = part.label === undefined ? "" : ` "${part.label}"`;
  const count =
    cells > 0
      ? `, ${times(shareOf(part), frac(cells)).p} ${cells === 100 ? "small squares" : "slices"}`
      : "";
  return `${colors[part.color].word}${name}${count}, ${writtenWords(s, chart, part)}`;
}

function totalSentence(s: PieScene, chart: PieChart, where: string): string {
  const shown = totalShown(chart);
  if (shown === "none") return "";
  const unit = s.unit ? ` ${s.unit}` : "";
  return shown === "ask"
    ? ` ${where}: "Total: ?${unit}", with a question mark for the total.`
    : ` ${where}: "Total: ${chart.total}${unit}".`;
}

function chartWords(s: PieScene, chart: PieChart): string {
  const k = chart.parts.length;
  const cells = cellsOf(s);
  const parts = chart.parts.map((p) => partWords(s, chart, p)).join("; ");
  switch (styleOf(s)) {
    case "pie": {
      const cut =
        cells > 0
          ? `cut from its centre into ${cells} equal slices by thin lines, and into ${k} coloured sectors`
          : `cut from its centre into ${k} sectors`;
      return `${cut}, the first starting at the top; going clockwise: ${parts}.`;
    }
    case "bar": {
      const cut =
        cells > 0
          ? `cut across into ${cells} equal slices by thin lines, and into ${k} coloured parts`
          : `cut across into ${k} parts`;
      return `${cut}; from the left: ${parts}.`;
    }
    default:
      return `coloured row by row from the top left; the key beside it gives each colour with what is written: ${parts}.`;
  }
}

function sceneWords(s: PieScene): string {
  const style = styleOf(s);
  if (style === "square") {
    const chart = s.charts[0]!;
    const titled = chart.title ? `, titled "${chart.title}"` : "";
    return `A hundred square${titled}: 10 rows of 10 small squares, ${chartWords(s, chart)}${totalSentence(s, chart, "Under it")}`;
  }
  const what = style === "pie" ? "pie chart" : "bar";
  if (s.charts.length === 1) {
    const chart = s.charts[0]!;
    const titled = chart.title ? `, titled "${chart.title}",` : "";
    const lead = style === "pie" ? `A ${what}${titled}` : `A percent ${what}${titled}`;
    return `${lead} ${chartWords(s, chart)}${totalSentence(s, chart, style === "pie" ? "Under it" : "Above it, on the right")}`;
  }
  const lay = style === "pie" ? "side by side, from the left" : "one under another, from the top";
  const intro = `${s.charts.length} ${style === "pie" ? "pie charts" : "percent bars"}, ${lay}.`;
  const each = s.charts.map((chart, i) => {
    const name = chart.title ? `, titled "${chart.title}",` : "";
    const where = style === "pie" ? "Under it" : "Above it, on the right";
    return `${capital(style === "pie" ? "pie" : "bar")} ${i + 1}${name} is ${chartWords(s, chart)}${totalSentence(s, chart, where)}`;
  });
  return [intro, ...each].join(" ");
}

export const pie: Kind = {
  kind: "pie",
  members: ["kind", "style", "charts", "write", "unit", "cells"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    const before = problems.length;
    const style =
      scene.style === undefined ? "pie" : oneOf(scene.style, pieStyles, "style", problems);
    if (scene.write !== undefined) oneOf(scene.write, partWritings, "write", problems);
    if (scene.unit !== undefined) text(scene.unit, "unit", problems, unitMost);
    if (scene.cells !== undefined) {
      if (style === "square")
        problems.push("cells: a hundred square is always cut into 100 small squares");
      else int(scene.cells, "cells", problems, 2, mostCells[style]);
    }
    if (problems.length > before) return;
    const charts = list(scene.charts, "charts", problems, 1, mostCharts[style]);
    charts.forEach((c, i) => {
      checkChart(scene, c, i, style, problems);
    });
    if (problems.length > before) return;
    const s = scene as unknown as PieScene;
    checkNames(s, problems);
    if (problems.length > before) return;
    const lay = layoutOf(s);
    if (lay.problem) problems.push(lay.problem);
  },
  draw(scene: Obj, pen: Pen) {
    const s = scene as unknown as PieScene;
    const lay = layoutOf(s);
    const style = styleOf(s);
    if (style === "pie") drawPies(pen, s, lay);
    else if (style === "bar") drawBars(pen, s, lay);
    else drawSquare(pen, s, lay);
    drawKey(pen, s, lay);
    return { width: lay.width, height: lay.height };
  },
  describe(scene: Obj) {
    return sceneWords(scene as unknown as PieScene);
  },
};
