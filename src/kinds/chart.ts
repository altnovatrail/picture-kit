import type { Drawn, Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { type Pen, textWidth } from "../pen.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems, text } from "../read.ts";
import {
  type ColorName,
  colorNames,
  colors,
  faint,
  ink,
  isColor,
  outline,
  soft,
} from "../style.ts";
import { n } from "../svg.ts";
import { checkThing, count, drawThing, type Thing, wordOf } from "../things.ts";

/**
 * A chart: a bar chart, its bars standing on a line side by side or lying
 * one under another, read against a scale with a line at every step; or a
 * picture chart, where each bar is a column or a row of icons, one icon
 * standing for a unit and half an icon for half of it, with a key that says
 * so. A bar is named by a word, an object or both, and a missing bar is a
 * "?" in its place. A bar ends on a line of the scale or halfway between two,
 * so that its value can be read exactly.
 */
export const chartStyles = ["bars", "pictures"] as const;
export type ChartStyle = (typeof chartStyles)[number];
export const keyModes = ["show", "ask", "none"] as const;
export type KeyMode = (typeof keyModes)[number];
export type Bar = {
  label?: string;
  thing?: Thing;
  value?: number;
  ask?: true;
  color?: ColorName;
};
export type ChartScene = {
  kind: "chart";
  style?: ChartStyle;
  horizontal?: boolean;
  bars: Bar[];
  step?: number;
  max?: number;
  color?: ColorName;
  icon?: Thing;
  unit?: number;
  key?: KeyMode;
  title?: string;
};

/** The most bars of each style, standing up or lying across. */
const mostBars: Record<ChartStyle, { up: number; across: number }> = {
  bars: { up: 12, across: 10 },
  pictures: { up: 8, across: 8 },
};
/** The most icons in a column or in a row of a picture chart. */
const mostIcons = { up: 8, across: 10 };
const mostLines = 12;
const valueMost = 10000;
const unitMost = 1000;
const labelMost = 10;
const titleMost = 30;
const tickSize = 15;
const nameSize = 15;
const titleSize = 18;
/** The width the whole picture may take, margins included. */
const widest = 640;
/** Icons of a picture chart: their size and the distance between two. */
const iconSize = 36;
const iconPitch = 42;
/** Things that name a bar of a picture chart. */
const nameThing = 30;

function range(k: number): number[] {
  return Array.from({ length: k }, (_, i) => i);
}

function styleOf(c: ChartScene): ChartStyle {
  return c.style ?? "bars";
}

/** scaleOf is the scale of a bar chart: its step, its top and how many lines it has. */
export function scaleOf(c: ChartScene): { step: number; max: number; lines: number } {
  const step = c.step ?? 1;
  const top = Math.max(0, ...c.bars.map((b) => b.value ?? 0));
  const max = c.max ?? Math.max(2, Math.ceil(top / step)) * step;
  return { step, max, lines: Math.round(max / step) };
}

/** iconsOf is how many whole icons a value makes, and whether half an icon more. */
export function iconsOf(value: number, unit: number): { whole: number; half: boolean } {
  return { whole: Math.floor(value / unit), half: value % unit !== 0 };
}

function placesOf(b: Bar, unit: number): number {
  if (b.ask) return 1;
  const { whole, half } = iconsOf(b.value ?? 0, unit);
  return whole + (half ? 1 : 0);
}

function keyOf(c: ChartScene): KeyMode {
  return c.key ?? ((c.unit ?? 1) > 1 ? "show" : "none");
}

// --- sizes, shared by check and draw ------------------------------------------

/** slotUp is the width of the place of a standing bar: wide for few bars, narrower for many. */
function slotUp(k: number): number {
  return Math.max(46, Math.min(100, Math.floor(540 / k)));
}

/** spacingUp is the distance between two lines of a standing chart's scale. */
function spacingUp(lines: number): number {
  return Math.max(24, Math.min(56, Math.floor(300 / lines)));
}

/** rowAcross is the height of the row of a lying bar. */
function rowAcross(k: number): number {
  return Math.max(40, Math.min(56, Math.floor(320 / k)));
}

function thingAcross(k: number): number {
  return Math.min(32, rowAcross(k) - 10);
}

/** namesWidth is the width of the column of names left of lying bars or rows of icons. */
function namesWidth(bars: readonly Bar[], thing: number): number {
  const things = bars.some((b) => b.thing !== undefined);
  const words = Math.max(0, ...bars.map((b) => (b.label ? textWidth(b.label, nameSize) : 0)));
  return (things ? thing + (words > 0 ? 8 : 0) : 0) + words;
}

/** across is where the value axis of lying bars stands and how far apart its lines are. */
function across(c: ChartScene): { x0: number; spacing: number; room: number } {
  const k = c.bars.length;
  const x0 = namesWidth(c.bars, thingAcross(k)) + 14;
  const room = widest - 2 * margin - x0 - 20;
  const { lines } = scaleOf(c);
  return { x0, spacing: Math.min(60, Math.floor(room / lines)), room };
}

/** columnUp is the width of a column of icons, wide enough for its name. */
function columnUp(c: ChartScene): number {
  const words = Math.max(0, ...c.bars.map((b) => (b.label ? textWidth(b.label, nameSize) : 0)));
  return Math.max(62, Math.ceil(words) + 16);
}

// --- checking ---------------------------------------------------------------

function checkPicture(value: unknown, path: string, problems: Problems): void {
  const before = problems.length;
  checkThing(value, path, problems);
  if (problems.length > before) return;
  if (isObj(value) && (value.ask === true || value.empty === true))
    problems.push(
      `${path}: must be an object or a drawn thing, not ask or empty; a missing bar is "ask": true on the bar`,
    );
}

function checkBar(b: unknown, path: string, style: ChartStyle, problems: Problems): void {
  if (!isObj(b)) {
    problems.push(`${path}: must be a bar: a label or a thing, and a value or "ask": true`);
    return;
  }
  only(b, ["label", "thing", "value", "ask", "color"], path, problems);
  if (b.label === undefined && b.thing === undefined)
    problems.push(`${path}: give a label, a thing or both, to name the bar`);
  if (b.label !== undefined) text(b.label, `${path}.label`, problems, labelMost);
  if (b.thing !== undefined) checkPicture(b.thing, `${path}.thing`, problems);
  if (b.ask !== undefined && b.ask !== true)
    problems.push(`${path}.ask: must be true, or left out`);
  if (b.ask === true) {
    if (b.value !== undefined)
      problems.push(`${path}.value: a missing bar shows no value; leave value out`);
  } else if (b.value === undefined)
    problems.push(`${path}.value: give the bar's value, a whole number, or "ask": true`);
  else int(b.value, `${path}.value`, problems, 0, valueMost);
  if (b.color !== undefined) {
    if (style !== "bars") problems.push(`${path}.color: only a chart of style "bars" has colours`);
    else if (!isColor(b.color))
      problems.push(`${path}.color: must be a colour: ${colorNames.join(", ")}`);
  }
}

function checkBars(c: ChartScene, scene: Obj, problems: Problems): void {
  const k = c.bars.length;
  const before = problems.length;
  const step = scene.step === undefined ? 1 : int(scene.step, "step", problems, 1, valueMost);
  if (problems.length > before) return;
  const shown = c.bars.filter((b) => !b.ask).map((b) => b.value!);
  const top = Math.max(0, ...shown);
  let max: number;
  if (scene.max !== undefined) {
    max = int(scene.max, "max", problems, 1, valueMost);
    if (problems.length > before) return;
    if (max % step !== 0) {
      problems.push(`max: must be a multiple of the step, ${step}, so that the top is a line`);
      return;
    }
    const lines = max / step;
    if (lines < 2) problems.push(`max: the scale needs at least 2 lines: max at least ${2 * step}`);
    if (lines > mostLines)
      problems.push(
        `max: ${max} with step ${step} makes ${lines} lines; at most ${mostLines}: raise step or lower max`,
      );
    c.bars.forEach((b, i) => {
      if (!b.ask && b.value! > max)
        problems.push(`bars[${i}].value: ${b.value} is above the top of the scale, ${max}`);
    });
  } else {
    const lines = Math.max(2, Math.ceil(top / step));
    if (lines > mostLines) {
      problems.push(
        `step: the scale up to ${top} needs ${lines} lines with step ${step}; at most ${mostLines}: use a step of at least ${Math.ceil(top / mostLines)}`,
      );
      return;
    }
    max = lines * step;
  }
  // A bar ends on a line, or halfway between two when the half of a step is whole.
  const grain = step % 2 === 0 ? step / 2 : step;
  c.bars.forEach((b, i) => {
    if (!b.ask && b.value! % grain !== 0)
      problems.push(
        `bars[${i}].value: ${b.value} must be a multiple of ${grain}, so that the bar ends on a line of the scale${grain < step ? " or halfway between two" : ""}`,
      );
  });
  if (problems.length > before) return;
  if (c.horizontal === true) {
    const { spacing, room } = across(c);
    const need = Math.ceil(textWidth(String(max), tickSize)) + 10;
    if (spacing < need)
      problems.push(
        `max: the numbers of the scale do not fit along the bottom; use at most ${Math.max(2, Math.floor(room / need))} lines: a larger step`,
      );
    return;
  }
  const slot = slotUp(k);
  c.bars.forEach((b, i) => {
    if (b.label && textWidth(b.label, nameSize) > slot - 6)
      problems.push(
        `bars[${i}].label: "${b.label}" is too wide under a bar when there are ${k} bars; keep it to about ${Math.floor((slot - 6) / 9)} letters, or use fewer bars`,
      );
  });
}

function checkPictures(c: ChartScene, scene: Obj, problems: Problems): void {
  const before = problems.length;
  const unit = scene.unit === undefined ? 1 : int(scene.unit, "unit", problems, 1, unitMost);
  if (scene.icon !== undefined) checkPicture(scene.icon, "icon", problems);
  const key = scene.key === undefined ? undefined : oneOf(scene.key, keyModes, "key", problems);
  if (problems.length > before) return;
  if (scene.icon === undefined) {
    if (unit > 1)
      problems.push(
        `icon: with a unit of ${unit} every bar shows one icon, the one in the key: give icon`,
      );
    else if (key === "show" || key === "ask")
      problems.push("icon: the key shows the icon of every bar: give icon, or leave key out");
    else
      c.bars.forEach((b, i) => {
        if (b.thing === undefined)
          problems.push(
            `bars[${i}].thing: without an icon a bar is drawn with its own thing: give thing, or give icon`,
          );
      });
  }
  const grain = unit % 2 === 0 ? unit / 2 : unit;
  const way = c.horizontal === true ? "across" : "up";
  c.bars.forEach((b, i) => {
    if (b.ask) return;
    const v = b.value!;
    if (v % grain !== 0) {
      problems.push(
        `bars[${i}].value: ${v} is not a whole number of icons${grain < unit ? " or a half more" : ""}; with a unit of ${unit} it must be a multiple of ${grain}`,
      );
      return;
    }
    const places = placesOf(b, unit);
    if (places > mostIcons[way])
      problems.push(
        `bars[${i}].value: ${v} needs ${places} icons; at most ${mostIcons[way]} fit in a ${way === "up" ? "column" : "row"}: use a larger unit`,
      );
  });
  if (problems.length > before || way === "across") return;
  const k = c.bars.length;
  const most = Math.floor((widest - 2 * margin) / k);
  c.bars.forEach((b, i) => {
    if (b.label && textWidth(b.label, nameSize) + 16 > most)
      problems.push(
        `bars[${i}].label: "${b.label}" is too wide for a column when there are ${k}; keep it to about ${Math.floor((most - 16) / 9)} letters, or use fewer bars`,
      );
  });
}

// --- drawing ------------------------------------------------------------------

/** halfIcon draws the left half of an icon, cut along its middle. */
function halfIcon(pen: Pen, icon: Thing, cx: number, cy: number, size: number): void {
  const inner = pen.sub();
  drawThing(inner, icon, size / 2, size / 2, size);
  pen.add(
    `<svg class="half" x="${n(cx - size / 2)}" y="${n(cy - size / 2)}" width="${n(size / 2)}" height="${n(size)}" overflow="hidden">${inner.markup()}</svg>`,
  );
}

/** nameAcross writes a bar's name, its thing and then its word, from x, middle on y. */
function nameAcross(pen: Pen, b: Bar, x: number, y: number, thing: number, things: boolean): void {
  if (b.thing !== undefined) drawThing(pen, b.thing, x + thing / 2, y, thing);
  if (b.label)
    pen.text(x + (things ? thing + 8 : 0), y, b.label, { size: nameSize, anchor: "start" });
}

/** barsUp draws standing bars and their scale, its top left at 0, 0. */
function barsUp(pen: Pen, c: ChartScene): Drawn {
  const k = c.bars.length;
  const { step, max, lines } = scaleOf(c);
  const slot = slotUp(k);
  const width = Math.round(slot * 0.58);
  const spacing = spacingUp(lines);
  const tickW = Math.max(...range(lines + 1).map((j) => textWidth(String(j * step), tickSize)));
  const x0 = Math.ceil(tickW) + 14;
  const top = 12;
  const bottom = top + lines * spacing;
  const right = x0 + k * slot;
  for (let j = 1; j <= lines; j++)
    pen.el("path", {
      d: `M${n(x0)} ${n(bottom - j * spacing)}H${n(right + 6)}`,
      stroke: faint,
      "stroke-width": 1.5,
      class: "line",
    });
  c.bars.forEach((b, i) => {
    const cx = x0 + (i + 0.5) * slot;
    if (b.ask) {
      drawThing(pen, { ask: true }, cx, bottom - 24, Math.min(44, slot - 6));
      return;
    }
    if (!b.value) return;
    const h = (b.value / max) * lines * spacing;
    pen.el("rect", {
      class: "bar",
      x: cx - width / 2,
      y: bottom - h,
      width,
      height: h,
      fill: colors[b.color ?? c.color ?? "blue"].fill,
      stroke: ink,
      "stroke-width": outline,
      "stroke-linejoin": "round",
    });
  });
  for (let j = 0; j <= lines; j++) {
    const y = bottom - j * spacing;
    pen.el("path", { d: `M${n(x0 - 6)} ${n(y)}H${n(x0)}`, stroke: ink, "stroke-width": 2 });
    pen.text(x0 - 10, y, String(j * step), { size: tickSize, anchor: "end", weight: 600 });
  }
  pen.el("path", {
    d: `M${n(x0)} ${n(top - 10)}V${n(bottom)}H${n(right + 10)}`,
    fill: "none",
    stroke: ink,
    "stroke-width": outline,
    "stroke-linejoin": "round",
    "stroke-linecap": "round",
  });
  const thing = Math.min(36, slot - 12);
  const things = c.bars.some((b) => b.thing !== undefined);
  const labels = c.bars.some((b) => b.label);
  let y = bottom + 10;
  c.bars.forEach((b, i) => {
    const cx = x0 + (i + 0.5) * slot;
    if (b.thing !== undefined) drawThing(pen, b.thing, cx, y + thing / 2, thing);
    if (b.label) pen.text(cx, y + (things ? thing + 6 : 0) + 9, b.label, { size: nameSize });
  });
  if (things) y += thing + 6;
  if (labels) y += 20;
  return { width: right + 12, height: y };
}

/** barsAcross draws lying bars, their names at the left and their scale below. */
function barsAcross(pen: Pen, c: ChartScene): Drawn {
  const k = c.bars.length;
  const { step, max, lines } = scaleOf(c);
  const row = rowAcross(k);
  const thick = Math.round(row * 0.6);
  const thing = thingAcross(k);
  const things = c.bars.some((b) => b.thing !== undefined);
  const { x0, spacing } = across(c);
  const top = 8;
  const bottom = top + k * row;
  const right = x0 + lines * spacing;
  for (let j = 1; j <= lines; j++)
    pen.el("path", {
      d: `M${n(x0 + j * spacing)} ${n(top - 6)}V${n(bottom)}`,
      stroke: faint,
      "stroke-width": 1.5,
      class: "line",
    });
  c.bars.forEach((b, i) => {
    const cy = top + (i + 0.5) * row;
    nameAcross(pen, b, 0, cy, thing, things);
    if (b.ask) {
      drawThing(pen, { ask: true }, x0 + 26, cy, Math.min(44, row - 4));
      return;
    }
    if (!b.value) return;
    pen.el("rect", {
      class: "bar",
      x: x0,
      y: cy - thick / 2,
      width: (b.value / max) * lines * spacing,
      height: thick,
      fill: colors[b.color ?? c.color ?? "blue"].fill,
      stroke: ink,
      "stroke-width": outline,
      "stroke-linejoin": "round",
    });
  });
  for (let j = 0; j <= lines; j++) {
    const x = x0 + j * spacing;
    pen.el("path", { d: `M${n(x)} ${n(bottom)}V${n(bottom + 6)}`, stroke: ink, "stroke-width": 2 });
    pen.text(x, bottom + 18, String(j * step), { size: tickSize, weight: 600 });
  }
  pen.el("path", {
    d: `M${n(x0)} ${n(top - 8)}V${n(bottom)}H${n(right + 10)}`,
    fill: "none",
    stroke: ink,
    "stroke-width": outline,
    "stroke-linejoin": "round",
    "stroke-linecap": "round",
  });
  const half = textWidth(String(max), tickSize) / 2;
  return { width: right + Math.max(12, half + 2), height: bottom + 28 };
}

/** icons draws a bar of a picture chart: whole icons, then half of one, from the first place on. */
function icons(
  pen: Pen,
  icon: Thing,
  b: Bar,
  unit: number,
  at: (place: number) => { x: number; y: number },
): void {
  if (b.ask) {
    const p = at(0);
    drawThing(pen, { ask: true }, p.x, p.y, iconSize + 4);
    return;
  }
  const { whole, half } = iconsOf(b.value!, unit);
  for (let i = 0; i < whole; i++) {
    const p = at(i);
    drawThing(pen, icon, p.x, p.y, iconSize);
  }
  if (half) {
    const p = at(whole);
    halfIcon(pen, icon, p.x, p.y, iconSize);
  }
}

type Band = { x0: number; y0: number; x1: number; y1: number };

/** bandPath is a band of a box of width w and height h, round at the corners it shares with the box. */
function bandPath(b: Band, w: number, h: number, r: number): string {
  const tl = b.x0 === 0 && b.y0 === 0;
  const tr = b.x1 === w && b.y0 === 0;
  const br = b.x1 === w && b.y1 === h;
  const bl = b.x0 === 0 && b.y1 === h;
  let d = `M${n(b.x0 + (tl ? r : 0))} ${n(b.y0)}H${n(b.x1 - (tr ? r : 0))}`;
  if (tr) d += `A${r} ${r} 0 0 1 ${n(b.x1)} ${n(b.y0 + r)}`;
  d += `V${n(b.y1 - (br ? r : 0))}`;
  if (br) d += `A${r} ${r} 0 0 1 ${n(b.x1 - r)} ${n(b.y1)}`;
  d += `H${n(b.x0 + (bl ? r : 0))}`;
  if (bl) d += `A${r} ${r} 0 0 1 ${n(b.x0)} ${n(b.y1 - r)}`;
  d += `V${n(b.y0 + (tl ? r : 0))}`;
  if (tl) d += `A${r} ${r} 0 0 1 ${n(b.x0 + r)} ${n(b.y0)}`;
  return `${d}Z`;
}

/**
 * frame draws the box of a picture chart: white, its names on a soft band
 * set off by a full outline, so that a name drawn as a thing is not counted
 * with the icons, and thin lines between the bars.
 */
function frame(pen: Pen, width: number, height: number, band: Band, splits: string): void {
  const r = 10;
  pen.el("rect", { x: 0, y: 0, width, height, rx: r, fill: "#ffffff" });
  pen.el("path", { d: bandPath(band, width, height, r), fill: soft });
  if (splits) pen.el("path", { d: splits, stroke: ink, "stroke-width": 1.5, fill: "none" });
  const divider =
    band.x1 < width ? `M${n(band.x1)} 0V${n(height)}` : `M0 ${n(band.y0)}H${n(width)}`;
  pen.el("path", { d: divider, stroke: ink, "stroke-width": outline });
  pen.el("rect", {
    x: 0,
    y: 0,
    width,
    height,
    rx: r,
    fill: "none",
    stroke: ink,
    "stroke-width": outline,
  });
}

/** picturesAcross draws a picture chart in rows: names at the left, icons to the right. */
function picturesAcross(pen: Pen, c: ChartScene): Drawn {
  const k = c.bars.length;
  const unit = c.unit ?? 1;
  const row = 52;
  const things = c.bars.some((b) => b.thing !== undefined);
  const names = namesWidth(c.bars, nameThing) + 24;
  const places = Math.max(3, ...c.bars.map((b) => placesOf(b, unit)));
  const width = names + places * iconPitch + 14;
  const height = k * row;
  let splits = "";
  for (let i = 1; i < k; i++) splits += `M0 ${n(i * row)}H${n(width)}`;
  frame(pen, width, height, { x0: 0, y0: 0, x1: names, y1: height }, splits);
  c.bars.forEach((b, i) => {
    const cy = (i + 0.5) * row;
    nameAcross(pen, b, 12, cy, nameThing, things);
    icons(pen, c.icon ?? b.thing!, b, unit, (p) => ({
      x: names + 8 + (p + 0.5) * iconPitch,
      y: cy,
    }));
  });
  return { width, height };
}

/** picturesUp draws a picture chart in columns: icons from the bottom up, names below. */
function picturesUp(pen: Pen, c: ChartScene): Drawn {
  const k = c.bars.length;
  const unit = c.unit ?? 1;
  const column = columnUp(c);
  const things = c.bars.some((b) => b.thing !== undefined);
  const labels = c.bars.some((b) => b.label);
  const places = Math.max(3, ...c.bars.map((b) => placesOf(b, unit)));
  const iconsH = places * iconPitch + 12;
  const namesH = 10 + (things ? nameThing + 4 : 0) + (labels ? 22 : 0);
  const width = k * column;
  const height = iconsH + namesH;
  let splits = "";
  for (let i = 1; i < k; i++) splits += `M${n(i * column)} 0V${n(height)}`;
  frame(pen, width, height, { x0: 0, y0: iconsH, x1: width, y1: height }, splits);
  c.bars.forEach((b, i) => {
    const cx = (i + 0.5) * column;
    let y = iconsH + 6;
    if (b.thing !== undefined) drawThing(pen, b.thing, cx, y + nameThing / 2, nameThing);
    if (things) y += nameThing + 4;
    if (b.label) pen.text(cx, y + 10, b.label, { size: nameSize });
    icons(pen, c.icon ?? b.thing!, b, unit, (p) => ({
      x: cx,
      y: iconsH - 6 - (p + 0.5) * iconPitch,
    }));
  });
  return { width, height };
}

/** key draws "icon = unit", or "icon = ?", in a box; x is its right end. */
function key(pen: Pen, c: ChartScene, right: number, y: number): Drawn {
  const asked = keyOf(c) === "ask";
  const words = asked ? "=" : `= ${c.unit ?? 1}`;
  const w = 14 + 34 + 8 + textWidth(words, 20) + (asked ? 8 + 34 : 0) + 14;
  const x = right - w;
  pen.el("rect", {
    x,
    y,
    width: w,
    height: 46,
    rx: 10,
    fill: "#ffffff",
    stroke: ink,
    "stroke-width": 2,
    class: "key",
  });
  drawThing(pen, c.icon!, x + 14 + 17, y + 23, 34);
  pen.text(x + 14 + 34 + 8, y + 23, words, { size: 20, anchor: "start" });
  if (asked) drawThing(pen, { ask: true }, x + w - 14 - 17, y + 23, 36);
  return { width: w, height: 46 };
}

// --- words ------------------------------------------------------------------

function nameOf(b: Bar): string {
  if (b.label && b.thing !== undefined) return `"${b.label}" (${wordOf(b.thing)})`;
  if (b.label) return `"${b.label}"`;
  return wordOf(b.thing!, 2);
}

function an(words: string): string {
  return `${/^[aeiou]/.test(words) ? "an" : "a"} ${words}`;
}

function sayBar(b: Bar, step: number, color: string | undefined): string {
  if (b.ask) return "the bar is missing, a question mark stands in its place";
  const v = b.value!;
  const bar = color ? `the ${color} bar` : "the bar";
  if (v === 0) return "no bar, it is at 0";
  if (v % step === 0) return `${bar} reaches ${v}`;
  return `${bar} ends halfway between ${v - step / 2} and ${v + step / 2}`;
}

function sayIcons(b: Bar, icon: Thing, unit: number): string {
  if (b.ask) return "a question mark instead of pictures";
  const { whole, half } = iconsOf(b.value!, unit);
  if (whole === 0 && !half) return "no pictures";
  const parts: string[] = [];
  if (whole > 0) parts.push(count(icon, whole));
  if (half) parts.push(`half ${an(wordOf(icon))}`);
  return parts.join(" and ");
}

export const chart: Kind = {
  kind: "chart",
  members: [
    "kind",
    "style",
    "horizontal",
    "bars",
    "step",
    "max",
    "color",
    "icon",
    "unit",
    "key",
    "title",
  ],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    const before = problems.length;
    const style =
      scene.style === undefined ? "bars" : oneOf(scene.style, chartStyles, "style", problems);
    if (scene.horizontal !== undefined && typeof scene.horizontal !== "boolean")
      problems.push("horizontal: must be true or false");
    if (scene.title !== undefined) text(scene.title, "title", problems, titleMost);
    const others =
      style === "bars" ? (["icon", "unit", "key"] as const) : (["step", "max", "color"] as const);
    for (const m of others)
      if (scene[m] !== undefined)
        problems.push(
          `${m}: only a chart of style "${style === "bars" ? "pictures" : "bars"}" has ${m}`,
        );
    if (style === "bars" && scene.color !== undefined && !isColor(scene.color))
      problems.push(`color: must be a colour: ${colorNames.join(", ")}`);
    const most = mostBars[style][scene.horizontal === true ? "across" : "up"];
    const bars = list(scene.bars, "bars", problems, 2, most);
    bars.forEach((b, i) => {
      checkBar(b, `bars[${i}]`, style, problems);
    });
    if (problems.length > before) return;
    const c = scene as unknown as ChartScene;
    if (c.bars.every((b) => b.ask)) problems.push("bars: at least one bar must show its value");
    else if (style === "bars") checkBars(c, scene, problems);
    else checkPictures(c, scene, problems);
  },
  draw(scene: Obj, pen: Pen) {
    const c = scene as unknown as ChartScene;
    const body = pen.sub();
    const up = c.horizontal !== true;
    const drawn =
      styleOf(c) === "bars"
        ? up
          ? barsUp(body, c)
          : barsAcross(body, c)
        : up
          ? picturesUp(body, c)
          : picturesAcross(body, c);
    const titleH = c.title ? 34 : 0;
    const titleW = c.title ? textWidth(c.title, titleSize) : 0;
    const showKey = styleOf(c) === "pictures" && keyOf(c) !== "none";
    const inner = Math.max(drawn.width, titleW);
    const width = inner + 2 * margin;
    const dx = margin + (inner - drawn.width) / 2;
    pen.place(body, dx, margin + titleH);
    if (c.title) pen.text(width / 2, margin + 12, c.title, { size: titleSize });
    let height = margin + titleH + drawn.height + margin;
    if (showKey) {
      const k = key(pen, c, dx + drawn.width, margin + titleH + drawn.height + 12);
      height += k.height + 12;
    }
    return { width, height };
  },
  describe(scene: Obj) {
    const c = scene as unknown as ChartScene;
    const k = c.bars.length;
    const up = c.horizontal !== true;
    const titled = c.title ? ` titled "${c.title}"` : "";
    const order = up ? "From the left" : "From the top";
    if (styleOf(c) === "bars") {
      const { step, max } = scaleOf(c);
      const shades = new Set(c.bars.filter((b) => !b.ask).map((b) => b.color ?? c.color ?? "blue"));
      const one = shades.size === 1 ? `${colors[[...shades][0]!].word} ` : "";
      const head = `A bar chart${titled} with ${k} ${one}bars ${
        up ? "standing side by side on a line" : "lying one under another, starting from a line"
      }. The scale ${up ? "at the left" : "along the bottom"} goes from 0 to ${max}, with a line at every ${step}.`;
      const bars = c.bars.map(
        (b) =>
          `${nameOf(b)}: ${sayBar(b, step, shades.size > 1 ? colors[b.color ?? c.color ?? "blue"].word : undefined)}`,
      );
      return `${head} ${order}: ${bars.join("; ")}.`;
    }
    const unit = c.unit ?? 1;
    const keyMode = keyOf(c);
    const keyWords =
      keyMode === "none"
        ? ""
        : ` A key below says: one ${wordOf(c.icon!)} stands for ${keyMode === "ask" ? "?" : unit}.`;
    const rows = c.bars.map((b) => `${nameOf(b)}: ${sayIcons(b, c.icon ?? b.thing!, unit)}`);
    return `A picture chart${titled} in ${k} ${up ? "columns, the pictures stacked from the bottom" : "rows, the pictures in a line from the left"}.${keyWords} ${order}: ${rows.join("; ")}.`;
  },
};
