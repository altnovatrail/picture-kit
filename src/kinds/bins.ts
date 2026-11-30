import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { type Pen, textWidth } from "../pen.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems, text } from "../read.ts";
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
import { n, poly } from "../svg.ts";
import { checkThing, drawThing, type Thing, wordOf } from "../things.ts";
import { article, capital, listOf } from "../words.ts";

/**
 * Bins: bins that hold up to a capacity, and items, each with its size or
 * weight, packed in a bin or waiting in a row above the bins to be packed.
 * The bins are drawn as one of six looks. In `columns` and `shelves` the
 * picture is to scale: a column as tall as its capacity holds blocks as tall
 * as their sizes, stacked from the bottom, and a shelf as long as its
 * capacity holds blocks as long as theirs, side by side from the left, so
 * that the room left shows. `boxes`, `baskets` and `carriages` hold their
 * items as things or numbered cards, each marked with its size, and carry
 * their capacity on a tag. `teams` are groups with no capacity, their
 * members marked with a number, for a split into teams as even as can be.
 * `capacity` is every bin's unless a bin gives its own, `unit` follows every
 * size and capacity. A bin never holds more than its capacity. The words say
 * every bin, its capacity and what it holds, and every item waiting, in
 * order from the left, with its mark; never how they could be packed.
 */
export const looks = ["columns", "shelves", "boxes", "baskets", "carriages", "teams"] as const;
export type Look = (typeof looks)[number];

export type BinsItem = { size: number; thing?: Thing; label?: string; color?: ColorName };
export type Bin = { capacity?: number; label?: string; items?: BinsItem[] };
export type BinsScene = {
  kind: "bins";
  look?: Look;
  bins: Bin[];
  items?: BinsItem[];
  capacity?: number;
  unit?: string;
  color?: ColorName;
};

const mostBins: Record<Look, number> = {
  columns: 6,
  shelves: 4,
  boxes: 5,
  baskets: 5,
  carriages: 4,
  teams: 4,
};
const mostWaiting = 14;
const mostInBin = 10;
const mostItems = 20;
const sizeMost = 999;
const unitMost = 4;
const itemLabelMost = 3;
const binLabelMost = 10;
/** The widest picture, its margins left out. */
const wide = 616;
const markSize = 15;
const tokenH = 40;
const thingSize = 38;

/** The colours a block takes in turn when it gives none, so that neighbours differ. */
const turns: ColorName[] = ["yellow", "blue", "green", "orange", "pink", "purple"];
const nouns: Record<Look, [string, string]> = {
  columns: ["column", "columns"],
  shelves: ["shelf", "shelves"],
  boxes: ["box", "boxes"],
  baskets: ["basket", "baskets"],
  carriages: ["carriage", "carriages"],
  teams: ["team", "teams"],
};

// --- what the bins hold ----------------------------------------------------------------------

export function lookOf(s: BinsScene): Look {
  return s.look ?? "boxes";
}

/** capacityOf is how much a bin holds at most, undefined for a team. */
export function capacityOf(s: BinsScene, bin: Bin): number | undefined {
  return bin.capacity ?? s.capacity;
}

/** loadOf is what a bin holds: the sizes of its items added up. */
export function loadOf(bin: Bin): number {
  return (bin.items ?? []).reduce((sum, it) => sum + it.size, 0);
}

/** waitingOf are the items not packed, from the left. */
export function waitingOf(s: BinsScene): BinsItem[] {
  return s.items ?? [];
}

/** markOf is what an item or a capacity is marked with: its size and the unit. */
function markOf(s: BinsScene, size: number): string {
  return s.unit ? `${size} ${s.unit}` : String(size);
}

function scaled(s: BinsScene): boolean {
  const look = lookOf(s);
  return look === "columns" || look === "shelves";
}

/** colourOf is a block's colour: its own, or the next of the turns by its place. */
function colourOf(it: BinsItem, at: number): ColorName {
  return it.color ?? turns[at % turns.length]!;
}

// --- tokens: an item drawn as a thing or a card ------------------------------------------------

function tokenW(s: BinsScene, it: BinsItem): number {
  const mark = textWidth(markOf(s, it.size), markSize) + 16;
  return Math.max(it.thing !== undefined ? thingSize + 10 : 48, mark);
}

/** allItems are every item of a scene: those waiting, then those in each bin. */
export function allItems(s: BinsScene): BinsItem[] {
  return [...waitingOf(s), ...s.bins.flatMap((b) => b.items ?? [])];
}

/** lettered tells whether any item carries a letter, so that every token keeps room for one. */
function lettered(s: BinsScene): boolean {
  return allItems(s).some((it) => it.label !== undefined);
}

function tokenH0(s: BinsScene): number {
  const things = allItems(s).some((it) => it.thing !== undefined);
  return (things ? thingSize + 24 : tokenH) + (lettered(s) ? 18 : 0);
}

/** drawToken draws an item centred on x, its top at y: its letter, its thing and its mark, or a card. */
function drawToken(pen: Pen, s: BinsScene, it: BinsItem, x: number, y: number, at: number): void {
  let top = y;
  pen.add('<g class="item">');
  if (lettered(s)) {
    if (it.label) pen.text(x, top + 8, it.label, { size: 15, fill: colors.blue.dark });
    top += 18;
  }
  const mark = markOf(s, it.size);
  const w = textWidth(mark, markSize) + 12;
  if (it.thing !== undefined) {
    drawThing(pen, it.thing, x, top + thingSize / 2, thingSize);
    pen.el("rect", {
      x: x - w / 2,
      y: top + thingSize + 1,
      width: w,
      height: 21,
      rx: 5,
      fill: "#ffffff",
      stroke: ink,
      "stroke-width": 1.5,
    });
    pen.text(x, top + thingSize + 11.5, mark, { size: markSize });
  } else {
    const color = colourOf(it, at);
    const cw = Math.max(42, w + 4);
    pen.el("rect", {
      x: x - cw / 2,
      y: top + 2,
      width: cw,
      height: tokenH - 4,
      rx: 7,
      fill: colors[color].fill,
      stroke: ink,
      "stroke-width": 2,
    });
    pen.text(x, top + tokenH / 2, mark, { size: markSize + 1, fill: textOn(color) });
  }
  pen.add("</g>");
}

// --- layout ----------------------------------------------------------------------------------

type Placed = { x: number; y: number; w: number; h: number };
type Layout = {
  width: number;
  height: number;
  /** Where each waiting item stands: its middle and its top, or for blocks its box. */
  waiting: Placed[];
  bins: Placed[];
  /** A scaled look's pixels for one unit of size. */
  unit: number;
  problem?: string;
};

/** rowsOf lays boxes of given widths in rows no wider than room, gap apart. */
function rowsOf(widths: readonly number[], room: number, gap: number): number[][] {
  const rows: number[][] = [];
  let used = 0;
  widths.forEach((w, i) => {
    const row = rows.at(-1);
    if (row && used + gap + w <= room) {
      row.push(i);
      used += gap + w;
    } else {
      rows.push([i]);
      used = w;
    }
  });
  return rows;
}

/** inner is how a container lays out its tokens: columns, rows and the slot's size. */
function inner(s: BinsScene, bin: Bin): { cols: number; rows: number; slotW: number } {
  const items = bin.items ?? [];
  const slotW = Math.max(52, ...items.map((it) => tokenW(s, it) + 6));
  const most = lookOf(s) === "carriages" ? 5 : 3;
  const cols = Math.max(2, Math.min(most, items.length));
  return { cols, rows: Math.max(1, Math.ceil(items.length / cols)), slotW };
}

/** The room above a container for its tag, and above a basket for its handle too. */
function headOf(s: BinsScene): number {
  return lookOf(s) === "baskets" ? 54 : 30;
}

function containerSize(s: BinsScene, bin: Bin): { w: number; h: number } {
  const { cols, rows, slotW } = inner(s, bin);
  const h0 = tokenH0(s);
  const look = lookOf(s);
  const tag = textWidth(binTag(s, bin), 15) + 24;
  const w = Math.max(cols * slotW + 24, tag, textWidth(bin.label ?? "", 16) + 20);
  const body = rows * (h0 + 8) + 18;
  const extra = look === "carriages" ? 22 : look === "baskets" ? 10 : 0;
  return { w, h: headOf(s) + body + extra + (bin.label ? 26 : 0) };
}

/** binTag is what a bin's tag says: its capacity, or a team's name. */
function binTag(s: BinsScene, bin: Bin): string {
  const cap = capacityOf(s, bin);
  return cap === undefined ? (bin.label ?? "") : `max ${markOf(s, cap)}`;
}

function containerLayout(s: BinsScene): Layout {
  const waiting = waitingOf(s);
  const h0 = tokenH0(s);
  const ws = waiting.map((it) => tokenW(s, it) + 10);
  const rows = rowsOf(ws, wide, 0);
  const placed: Placed[] = [];
  let y = margin;
  let width = 0;
  for (const row of rows) {
    const total = row.reduce((sum, i) => sum + ws[i]!, 0);
    let x = margin;
    for (const i of row) {
      placed[i] = { x: x + ws[i]! / 2, y, w: ws[i]!, h: h0 };
      x += ws[i]!;
    }
    width = Math.max(width, total);
    y += h0 + 8;
  }
  if (rows.length > 0) y += 16;
  const sizes = s.bins.map((b) => containerSize(s, b));
  const binRows = rowsOf(
    sizes.map((z) => z.w),
    wide,
    20,
  );
  const bins: Placed[] = [];
  for (const row of binRows) {
    let x = margin;
    const tall = Math.max(...row.map((i) => sizes[i]!.h));
    for (const i of row) {
      bins[i] = { x, y: y + tall - sizes[i]!.h, w: sizes[i]!.w, h: sizes[i]!.h };
      x += sizes[i]!.w + 20;
    }
    width = Math.max(width, x - 20 - margin);
    y += tall + 18;
  }
  // The waiting row stands centred over the bins.
  const binsW = Math.max(
    ...binRows.map((row) => row.reduce((sum, i) => sum + sizes[i]!.w, 0) + 20 * (row.length - 1)),
  );
  for (const row of rows) {
    const total = row.reduce((sum, i) => sum + ws[i]!, 0);
    const shift = Math.max(0, (Math.max(binsW, width) - total) / 2);
    for (const i of row) placed[i]!.x += shift;
  }
  let problem: string | undefined;
  if (rows.length > 2) problem = "items: too many items waiting to stand in two rows; take fewer";
  if (binRows.length > 2 && !problem)
    problem = "bins: the bins would need more than two rows; take fewer or smaller bins";
  return {
    width: Math.max(width, binsW) + 2 * margin,
    height: y - 18 + margin,
    waiting: placed,
    bins,
    unit: 0,
    ...(problem ? { problem } : {}),
  };
}

const columnW = 70;
const blockW = 52;

function columnsLayout(s: BinsScene): Layout {
  const waiting = waitingOf(s);
  const caps = s.bins.map((b) => capacityOf(s, b)!);
  const sizes = allItems(s).map((it) => it.size);
  const top = Math.max(...caps, ...sizes);
  const unit = Math.min(26, 250 / top);
  const headed = 26;
  const pitch = Math.max(columnW, ...s.bins.map((b) => textWidth(binTag(s, b), 15) + 16)) + 16;
  const ground = margin + headed + top * unit;
  const bins = s.bins.map((b, i) => ({
    x: margin + i * pitch + (pitch - 16 - columnW) / 2,
    y: ground - capacityOf(s, b)! * unit,
    w: columnW,
    h: capacityOf(s, b)! * unit,
  }));
  let x = margin + s.bins.length * pitch + 12;
  const besides = x + waiting.length * (blockW + 10) <= wide + margin;
  let y = ground;
  if (!besides) {
    x = margin;
    y = ground + 40 + Math.max(0, ...waiting.map((it) => it.size * unit)) + 8;
  }
  const placed = waiting.map((it) => {
    const one = { x: x + blockW / 2, y: y - it.size * unit, w: blockW, h: it.size * unit };
    x += blockW + 10;
    return one;
  });
  const binsRight = Math.max(...bins.map((b) => b.x + b.w));
  const right = Math.max(binsRight, ...placed.map((p) => p.x + blockW / 2));
  let problem: string | undefined;
  const least = Math.min(...sizes) * unit;
  if (least < 22)
    problem = `items: a block of ${Math.min(...sizes)} would be ${Math.round(least)} px tall, too thin to mark; take sizes nearer one another`;
  else if (binsRight - margin > wide)
    problem = `bins: the columns would be ${Math.round(binsRight - margin)} px wide; take fewer, or a shorter unit`;
  else if (right - margin > wide)
    problem = "items: too many items waiting to stand in a row; take fewer";
  return {
    width: right + margin,
    height: (besides ? ground : y) + (s.bins.some((b) => b.label) ? 30 : 8) + margin,
    waiting: placed,
    bins,
    unit,
    ...(problem ? { problem } : {}),
  };
}

const shelfH = 40;

function shelvesLayout(s: BinsScene): Layout {
  const waiting = waitingOf(s);
  const caps = s.bins.map((b) => capacityOf(s, b)!);
  const all = allItems(s);
  const labelW = Math.max(0, ...s.bins.map((b) => (b.label ? textWidth(b.label, 16) + 14 : 0)));
  const tagW = Math.max(...s.bins.map((b) => textWidth(binTag(s, b), 15) + 20));
  const room = wide - labelW - tagW;
  const unit = Math.min(44, room / Math.max(...caps));
  const x0 = margin + labelW;
  let y = margin;
  const bins = s.bins.map((b) => {
    const one = { x: x0, y, w: capacityOf(s, b)! * unit, h: shelfH };
    y += shelfH + 28;
    return one;
  });
  y += 10;
  const widths = waiting.map((it) => it.size * unit);
  const rows = rowsOf(widths, wide, 10);
  const placed: Placed[] = [];
  for (const row of rows) {
    let x = margin;
    for (const i of row) {
      placed[i] = { x, y, w: widths[i]!, h: shelfH };
      x += widths[i]! + 10;
    }
    y += shelfH + 12;
  }
  let problem: string | undefined;
  for (const it of all) {
    const need = textWidth(markOf(s, it.size), markSize) + 8;
    if (it.size * unit < need) {
      problem = `items: a block of ${it.size} would be ${Math.round(it.size * unit)} px long, too short to mark; take sizes nearer one another`;
      break;
    }
  }
  if (rows.length > 2 && !problem)
    problem = "items: too many items waiting to lie in two rows; take fewer";
  return {
    width: wide + 2 * margin,
    height: y - (rows.length > 0 ? 12 : 38) + margin,
    waiting: placed,
    bins,
    unit,
    ...(problem ? { problem } : {}),
  };
}

function layoutOf(s: BinsScene): Layout {
  const look = lookOf(s);
  if (look === "columns") return columnsLayout(s);
  if (look === "shelves") return shelvesLayout(s);
  return containerLayout(s);
}

// --- drawing ---------------------------------------------------------------------------------

function drawTag(pen: Pen, x: number, y: number, words: string, fill = "#ffffff"): void {
  const w = textWidth(words, 15) + 16;
  pen.el("rect", {
    x: x - w / 2,
    y: y - 12,
    width: w,
    height: 24,
    rx: 12,
    fill,
    stroke: ink,
    "stroke-width": 1.8,
    class: "tag",
  });
  pen.text(x, y, words, { size: 15 });
}

function drawBlock(
  pen: Pen,
  s: BinsScene,
  it: BinsItem,
  at: number,
  box: Placed,
  across: boolean,
): void {
  const color = colourOf(it, at);
  pen.el("rect", {
    class: "item",
    x: box.x + 1,
    y: box.y + 1,
    width: box.w - 2,
    height: box.h - 2,
    rx: 4,
    fill: colors[color].fill,
    stroke: ink,
    "stroke-width": 2,
  });
  const mark = markOf(s, it.size);
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  if (it.label && (across ? box.w >= 70 : box.h >= 44)) {
    const dy = across ? 0 : 10;
    const dx = across ? textWidth(mark, markSize) / 2 + 12 : 0;
    pen.text(cx - dx, cy - dy, it.label, { size: 14, fill: textOn(color), weight: 800 });
    pen.text(cx + (across ? 10 : 0), cy + (across ? 0 : 9), mark, {
      size: markSize,
      fill: textOn(color),
    });
  } else
    pen.text(cx, cy, it.label ? `${it.label}: ${mark}` : mark, {
      size: markSize,
      fill: textOn(color),
    });
}

function drawColumns(pen: Pen, s: BinsScene, lay: Layout): void {
  s.bins.forEach((b, i) => {
    const box = lay.bins[i]!;
    const { x, y, w, h } = box;
    pen.el("rect", { x, y, width: w, height: h, fill: soft, stroke: "none" });
    let bottom = y + h;
    (b.items ?? []).forEach((it, k) => {
      const bh = it.size * lay.unit;
      drawBlock(pen, s, it, k + i, { x: x + 4, y: bottom - bh, w: w - 8, h: bh }, false);
      bottom -= bh;
    });
    pen.el("path", {
      class: "bin",
      d: poly(
        [
          { x, y },
          { x, y: y + h },
          { x: x + w, y: y + h },
          { x: x + w, y },
        ],
        false,
      ),
      fill: "none",
      stroke: ink,
      "stroke-width": outline + 0.5,
      "stroke-linejoin": "round",
      "stroke-linecap": "round",
    });
    drawTag(pen, x + w / 2, y - 14, binTag(s, b));
    if (b.label) pen.text(x + w / 2, y + h + 17, b.label, { size: 16 });
  });
  waitingOf(s).forEach((it, k) => {
    const p = lay.waiting[k]!;
    drawBlock(pen, s, it, k, { x: p.x - p.w / 2, y: p.y, w: p.w, h: p.h }, false);
  });
  if (waitingOf(s).length > 0) {
    const first = lay.waiting[0]!;
    const last = lay.waiting.at(-1)!;
    const ground = Math.max(...lay.waiting.map((p) => p.y + p.h));
    pen.el("path", {
      d: `M${n(first.x - blockW / 2 - 8)} ${n(ground + 2)}H${n(last.x + blockW / 2 + 8)}`,
      stroke: colors.gray.fill,
      "stroke-width": 4,
      "stroke-linecap": "round",
    });
  }
}

function drawShelves(pen: Pen, s: BinsScene, lay: Layout): void {
  s.bins.forEach((b, i) => {
    const { x, y, w, h } = lay.bins[i]!;
    pen.el("rect", { x, y, width: w, height: h, fill: soft, stroke: "none" });
    let left = x;
    (b.items ?? []).forEach((it, k) => {
      const bw = it.size * lay.unit;
      drawBlock(pen, s, it, k + i, { x: left, y, w: bw, h }, true);
      left += bw;
    });
    pen.el("path", {
      class: "bin",
      d: poly(
        [
          { x, y },
          { x, y: y + h },
          { x: x + w, y: y + h },
          { x: x + w, y },
        ],
        false,
      ),
      fill: "none",
      stroke: ink,
      "stroke-width": outline + 0.5,
      "stroke-linejoin": "round",
      "stroke-linecap": "round",
    });
    const tag = binTag(s, b);
    drawTag(pen, x + w + textWidth(tag, 15) / 2 + 18, y + h / 2, tag);
    if (b.label) pen.text(x - 8, y + h / 2, b.label, { size: 16, anchor: "end" });
  });
  waitingOf(s).forEach((it, k) => {
    drawBlock(pen, s, it, k, lay.waiting[k]!, true);
  });
}

function drawContainer(pen: Pen, s: BinsScene, b: Bin, i: number, box: Placed): void {
  const look = lookOf(s);
  const { x, w } = box;
  const top = box.y + headOf(s);
  const labelled = b.label !== undefined && look !== "teams";
  const bodyH = box.h - headOf(s) - (labelled ? 26 : 0);
  const color = s.color ?? (look === "teams" ? "blue" : look === "carriages" ? "red" : "brown");
  const c = colors[color];
  const wheels = look === "carriages" ? 22 : 0;
  const bottom = top + bodyH - wheels;
  pen.add('<g class="bin">');
  if (look === "baskets") {
    pen.el("path", {
      d: `M${n(x + 16)} ${n(top + 4)}C${n(x + 16)} ${n(top - 38)} ${n(x + w - 16)} ${n(top - 38)} ${n(x + w - 16)} ${n(top + 4)}`,
      fill: "none",
      stroke: c.dark,
      "stroke-width": 5,
      "stroke-linecap": "round",
    });
    pen.el("path", {
      d: poly([
        { x, y: top + 4 },
        { x: x + w, y: top + 4 },
        { x: x + w - 12, y: bottom },
        { x: x + 12, y: bottom },
      ]),
      fill: c.fill,
      stroke: ink,
      "stroke-width": outline,
      "stroke-linejoin": "round",
    });
    for (let k = 1; k < 4; k++) {
      const yy = top + 4 + ((bottom - top - 4) * k) / 4;
      const inset = (12 * k) / 4;
      pen.el("path", {
        d: `M${n(x + inset + 4)} ${n(yy)}H${n(x + w - inset - 4)}`,
        stroke: c.dark,
        "stroke-width": 2,
      });
    }
  } else if (look === "carriages") {
    pen.el("rect", {
      x,
      y: top,
      width: w,
      height: bottom - top,
      rx: 10,
      fill: c.fill,
      stroke: ink,
      "stroke-width": outline,
    });
    pen.el("rect", {
      x: x + 8,
      y: top + 8,
      width: w - 16,
      height: bottom - top - 16,
      rx: 6,
      fill: "#ffffff",
      stroke: ink,
      "stroke-width": 1.8,
    });
    for (const wx of [x + 22, x + w - 22])
      pen.el("circle", {
        cx: wx,
        cy: bottom + 10,
        r: 10,
        fill: colors.black.fill,
        stroke: ink,
        "stroke-width": 2,
      });
    if (i > 0)
      pen.el("path", {
        d: `M${n(x - 20)} ${n(bottom - 14)}H${n(x)}`,
        stroke: ink,
        "stroke-width": 4,
        "stroke-linecap": "round",
      });
  } else if (look === "teams") {
    pen.el("rect", {
      x,
      y: top - 4,
      width: w,
      height: bottom - top + 4,
      rx: 14,
      fill: soft,
      stroke: c.fill,
      "stroke-width": 3,
    });
  } else {
    pen.el("rect", {
      x,
      y: top,
      width: w,
      height: bottom - top,
      rx: 4,
      fill: c.fill,
      stroke: ink,
      "stroke-width": outline,
    });
    pen.el("rect", {
      x: x + 7,
      y: top + 7,
      width: w - 14,
      height: bottom - top - 14,
      rx: 3,
      fill: soft,
      stroke: c.dark,
      "stroke-width": 2,
    });
  }
  pen.add("</g>");
  const tag = binTag(s, b);
  if (look === "teams") pen.text(x + w / 2, box.y + 14, tag, { size: 16, fill: c.dark });
  else drawTag(pen, x + w / 2, box.y + 12, tag);
  const { cols, slotW } = inner(s, b);
  const h0 = tokenH0(s);
  const items = b.items ?? [];
  items.forEach((it, k) => {
    const row = Math.floor(k / cols);
    const inRow = Math.min(cols, items.length - row * cols);
    const cx = x + w / 2 + ((k % cols) - (inRow - 1) / 2) * slotW;
    drawToken(pen, s, it, cx, top + 10 + row * (h0 + 8), k + i);
  });
  if (labelled) pen.text(x + w / 2, box.y + box.h - 10, b.label!, { size: 16 });
}

function drawContainers(pen: Pen, s: BinsScene, lay: Layout): void {
  s.bins.forEach((b, i) => {
    drawContainer(pen, s, b, i, lay.bins[i]!);
  });
  waitingOf(s).forEach((it, k) => {
    const p = lay.waiting[k]!;
    drawToken(pen, s, it, p.x, p.y, k);
  });
}

// --- checking ----------------------------------------------------------------------------------

function checkItem(it: unknown, path: string, problems: Problems): void {
  if (!isObj(it)) {
    problems.push(`${path}: must be an item, as {"size": 3}`);
    return;
  }
  only(it, ["size", "thing", "label", "color"], path, problems, "an item");
  int(it.size, `${path}.size`, problems, 1, sizeMost);
  if (it.thing !== undefined) {
    checkThing(it.thing, `${path}.thing`, problems);
    if (isObj(it.thing) && (it.thing.ask === true || it.thing.empty === true))
      problems.push(`${path}.thing: must be a thing to pack: an object, a ball, a shape or a card`);
  }
  if (it.label !== undefined) text(it.label, `${path}.label`, problems, itemLabelMost);
  if (it.color !== undefined && !isColor(it.color))
    problems.push(`${path}.color: must be a colour: ${colorNames.join(", ")}`);
}

function checkBins(scene: Obj, look: Look, problems: Problems): void {
  const bins = list(scene.bins, "bins", problems, look === "teams" ? 2 : 1, mostBins[look]);
  bins.forEach((b, i) => {
    const path = `bins[${i}]`;
    if (!isObj(b)) {
      problems.push(`${path}: must be a bin, as {"capacity": 10, "items": [{"size": 4}]}`);
      return;
    }
    only(b, ["capacity", "label", "items"], path, problems, "a bin");
    if (b.capacity !== undefined) {
      if (look === "teams") problems.push(`${path}.capacity: a team has no capacity`);
      else int(b.capacity, `${path}.capacity`, problems, 1, sizeMost);
    } else if (look !== "teams" && scene.capacity === undefined)
      problems.push(`${path}.capacity: give the bin's capacity, or every bin's as capacity`);
    if (b.label !== undefined) {
      text(b.label, `${path}.label`, problems, binLabelMost);
      if (bins.findIndex((o) => isObj(o) && o.label === b.label) < i)
        problems.push(`${path}.label: ${String(b.label)} names an earlier bin`);
    } else if (look === "teams") problems.push(`${path}.label: a team is named, as "Team A"`);
    if (b.items !== undefined) {
      const items = list(b.items, `${path}.items`, problems, 0, mostInBin);
      items.forEach((it, k) => {
        checkItem(it, `${path}.items[${k}]`, problems);
      });
    }
  });
}

function checkLabels(s: BinsScene, problems: Problems): void {
  const all = [
    ...waitingOf(s).map((it, k) => ({ it, at: `items[${k}]` })),
    ...s.bins.flatMap((b, i) =>
      (b.items ?? []).map((it, k) => ({ it, at: `bins[${i}].items[${k}]` })),
    ),
  ];
  const seen = new Map<string, string>();
  for (const { it, at } of all) {
    if (it.label === undefined) continue;
    const earlier = seen.get(it.label);
    if (earlier) {
      problems.push(`${at}.label: ${it.label} names ${earlier} too`);
      return;
    }
    seen.set(it.label, at);
  }
}

// --- words ----------------------------------------------------------------------------------

function itemWords(s: BinsScene, it: BinsItem, look: Look): string {
  const mark = markOf(s, it.size);
  const named = it.label ? ` ${it.label}` : "";
  if (it.thing !== undefined) return `${article(wordOf(it.thing))}${named} marked ${mark}`;
  const what = look === "columns" || look === "shelves" ? "block" : "card";
  return `${it.color ? article(`${colors[it.color].word} ${what}`) : article(what)}${named} marked ${mark}`;
}

function binWords(s: BinsScene, b: Bin, i: number): string {
  const look = lookOf(s);
  const [one] = nouns[look];
  const place = s.bins.length === 1 ? "" : `${["1st", "2nd", "3rd", "4th", "5th", "6th"][i]} `;
  const name = b.label ? `${one} ${b.label}` : `the ${place}${one}`;
  const cap = capacityOf(s, b);
  const holds = cap === undefined ? "" : `, which holds at most ${markOf(s, cap)},`;
  const items = b.items ?? [];
  const what =
    items.length === 0
      ? "is empty"
      : `has in it ${listOf(items.map((it) => itemWords(s, it, look)))}`;
  const label = look === "teams" ? (b.label ?? name) : name;
  return `${label}${holds} ${what}`;
}

function sceneWords(s: BinsScene): string {
  const look = lookOf(s);
  const [one, many] = nouns[look];
  const k = s.bins.length;
  const how: Record<Look, string> = {
    columns: `${k === 1 ? "An open column" : `${k} open columns`}, drawn to scale: ${k === 1 ? "it is" : "each is"} as tall as it holds, and its blocks, stacked from the bottom, as tall as their marks`,
    shelves: `${k === 1 ? "A shelf" : `${k} shelves, one under another`}, drawn to scale: ${k === 1 ? "it is" : "each is"} as long as it holds, and its blocks, side by side from the left, as long as their marks`,
    boxes: k === 1 ? "A box" : `${k} boxes`,
    baskets: k === 1 ? "A basket" : `${k} baskets`,
    carriages: k === 1 ? "A carriage" : `A train of ${k} carriages`,
    teams: `${k} teams`,
  };
  const order = look === "shelves" ? "from the top" : "from the left";
  const out = [`${how[look]}${k > 1 ? `, ${order}` : ""}.`];
  out.push(...s.bins.map((b, i) => `${capital(binWords(s, b, i))}.`));
  const waiting = waitingOf(s);
  if (waiting.length > 0) {
    const them = k === 1 ? "it" : "them";
    const where = `${look === "columns" ? "beside" : look === "shelves" ? "below" : "above"} ${them}`;
    const what = look === "teams" ? "to be shared out" : `to be put in the ${k === 1 ? one : many}`;
    out.push(
      `Waiting ${where} ${what}, from the left: ${listOf(waiting.map((it) => itemWords(s, it, look)))}.`,
    );
  }
  return out.join(" ");
}

export const bins: Kind = {
  kind: "bins",
  members: ["kind", "look", "bins", "items", "capacity", "unit", "color"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    const before = problems.length;
    const look = scene.look === undefined ? "boxes" : oneOf(scene.look, looks, "look", problems);
    if (scene.capacity !== undefined) {
      if (look === "teams") problems.push("capacity: teams have no capacity");
      else int(scene.capacity, "capacity", problems, 1, sizeMost);
    }
    if (scene.unit !== undefined) text(scene.unit, "unit", problems, unitMost);
    if (scene.color !== undefined && !isColor(scene.color))
      problems.push(`color: must be a colour: ${colorNames.join(", ")}`);
    if (problems.length > before) return;
    checkBins(scene, look, problems);
    if (scene.items !== undefined) {
      const items = list(scene.items, "items", problems, 0, mostWaiting);
      items.forEach((it, k) => {
        checkItem(it, `items[${k}]`, problems);
      });
    }
    if (problems.length > before) return;
    const s = scene as unknown as BinsScene;
    const count = waitingOf(s).length + s.bins.reduce((sum, b) => sum + (b.items?.length ?? 0), 0);
    if (count > mostItems) problems.push(`items: ${count} items in all; at most ${mostItems}`);
    if (count === 0) problems.push("items: there is nothing to pack; give items");
    if (scaled(s))
      for (const [k, it] of allItems(s).entries())
        if (it.thing !== undefined) {
          problems.push(`items: a look drawn to scale draws blocks, and item ${k + 1} is a thing`);
          break;
        }
    s.bins.forEach((b, i) => {
      const cap = capacityOf(s, b);
      if (cap !== undefined && loadOf(b) > cap)
        problems.push(
          `bins[${i}]: holds ${markOf(s, loadOf(b))}, more than its capacity of ${markOf(s, cap)}`,
        );
    });
    checkLabels(s, problems);
    if (problems.length > before) return;
    const lay = layoutOf(s);
    if (lay.problem) problems.push(lay.problem);
  },
  draw(scene: Obj, pen: Pen) {
    const s = scene as unknown as BinsScene;
    const lay = layoutOf(s);
    const look = lookOf(s);
    if (look === "columns") drawColumns(pen, s, lay);
    else if (look === "shelves") drawShelves(pen, s, lay);
    else drawContainers(pen, s, lay);
    return { width: lay.width, height: lay.height };
  },
  describe(scene: Obj) {
    return sceneWords(scene as unknown as BinsScene);
  },
};
