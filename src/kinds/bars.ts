import { SceneError } from "../error.ts";
import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, phoneLooks, type Tongue } from "../lang.ts";
import { numbersIn } from "../numbers.ts";
import { Pen, textWidth } from "../pen.ts";
import { isObj, type Obj, only, type Problems, text } from "../read.ts";
import { percentRu } from "../ru.ts";
import { type ColorName, colors, ink, textOn } from "../style.ts";
import { n } from "../svg.ts";
import { drawThing, nounOf, roomyWidth, wordOf } from "../things.ts";
import { article, capital, listOf } from "../words.ts";
import {
  askedOf,
  type Bar,
  type BarEnd,
  type BarLabel,
  type BarPart,
  type BarsScene,
  type Brace,
  barNamed,
  checkColorsOf,
  checkFacts,
  checkMean,
  checkMoves,
  checkNames,
  checkPanel,
  determined,
  endOf,
  factProblems,
  isAsk,
  isAskShare,
  isNumber,
  type Move,
  meanOf,
  type Panel,
  panelOf,
  panels,
  prefix,
  type Which,
} from "./bars-parts.ts";
import { runsOf, sayRu, type ToldBar } from "./bars-ru.ts";

/**
 * Bars: bar models, drawn to the scale of their facts. Up to five bars lie
 * one under another, lined up at the left unless a bar is shifted right by
 * an offset. A bar is cut into parts: a run of equal units, drawn as boxes
 * of one size across the picture, or a part of a value of its own; a part
 * shows a number, a share of a whole, as "20%" or "3/4", "?", a name or
 * nothing, and may be dashed — a part given away, used or still missing. Braces span a run of a bar, or reach from an
 * end on one bar to an end on another, above or below, each with a number
 * or "?"; a brace at the right may span whole bars, their total; a dashed
 * line may show ends of bars in line. Another dashed line, mean, may go down
 * across all the bars at their mean, its label, a number or "?", at its
 * foot: as {"label": 16}, in a picture of two to five bars with no after,
 * no offset and no dashed part, whose facts give a whole mean. A second picture, after, may show the
 * same bars once moves are made — a part given from one bar to another,
 * taken away or added —, written between the pictures. The facts hold the
 * true value of every part, before and after, and of every move: the
 * picture is drawn by them, and the check proves that every number shown
 * agrees with them and that the one "?" is fixed by the numbers shown. Where
 * the bars are labelled by colours, "red" and "blue", colorsOf may say what the
 * colours are of, as {"thing": "thing.bulb", "many": true}: a language whose
 * adjectives agree with their noun then writes them so, and English as the scene does.
 */
export const members = [
  "kind",
  "bars",
  "braces",
  "total",
  "lines",
  "mean",
  "after",
  "moves",
  "unit",
  "colorsOf",
  "facts",
] as const;

/** How far a brace reaches out from its line. */
const depth = 10;
const mostLevels = 3;
/** The room under a bar for the names of its points. */
const pointsH = 24;
/** The room under the bars for the label at the foot of the line at their mean, and how far the line reaches past them. */
const meanH = 30;
const meanPast = 8;
const thingSize = 28;
/**
 * Look is how a picture is laid out: the size of its labels; the widest it is, and the widest and the
 * narrowest its bars; the least width of a unit and of a part; the height of a bar and the gap under
 * it; the room one level of braces takes, its label included; the room of a caption over a panel and
 * of a line of moves.
 */
type Look = {
  size: number;
  widest: number;
  most: number;
  least: number;
  unit: number;
  part: number;
  /** pad is the least room of a part beside its label, both sides together. */
  pad: number;
  barH: number;
  rowGap: number;
  level: number;
  caption: number;
  movesH: number;
};
const wideLook: Look = {
  size: 16,
  widest: 640,
  most: 520,
  least: 300,
  unit: 18,
  part: 16,
  pad: 10,
  barH: 36,
  rowGap: 16,
  level: 34,
  caption: 28,
  movesH: 48,
};
/** On a phone's sheet the bars are as much narrower as the picture is, and lower, so that it stays low. */
const looks: readonly Look[] = phoneLooks.map(({ wide, size }) => ({
  size,
  widest: wide,
  most: wide,
  least: wide * 0.45,
  unit: 12,
  part: 11,
  pad: 4,
  barH: 32,
  rowGap: 12,
  level: depth + size + 6,
  caption: size + 10,
  movesH: 2 * size + 8,
}));
/** The dotted lines from an end of a bar to its brace, drawn over the bars, so a little lighter than ink. */
const guide = "#4a5263";

/** The most characters of a unit: "litres", "minutes". */
const unitMost = 8;

export const barColors: readonly ColorName[] = ["blue", "orange", "green", "purple", "pink"];

/** colorOf is the colour of a bar: its own, or the colour of its place; a bar after keeps the colour of the bar before. */
export function colorOf(s: BarsScene, w: Which, i: number): ColorName {
  const bar = panelOf(s, w).bars[i]!;
  if (bar.color) return bar.color as ColorName;
  const at = w === "bars" ? i : barNamed(s, bar.label);
  const before = s.bars[at];
  return (before?.color as ColorName | undefined) ?? barColors[at % barColors.length]!;
}

const partColor = (s: BarsScene, w: Which, i: number, part: BarPart): ColorName =>
  (part.color as ColorName | undefined) ?? colorOf(s, w, i);

/** shown writes a number as a label shows it, with the scene's unit: "12 cm", "£2.50", "35p". */
export function shown(value: number, unit: string | undefined): string {
  if (unit === undefined) return String(value);
  if (unit === "£") return `£${Number.isInteger(value) ? value : value.toFixed(2)}`;
  if (unit === "p") return `${value}p`;
  return `${value} ${unit}`;
}

/**
 * labelText writes a label in a tongue: a number with its unit, in Russian with a comma for the
 * point and the unit's Russian abbreviation, or by the caller's texts; a name by its words there;
 * a share with the bar it is of, when it says one: "20% of Was".
 */
function labelText(
  l: BarLabel,
  unit: string | undefined,
  tongue: Tongue,
  of: string | undefined = undefined,
): string {
  const words = isNumber(l) ? shown(l, unit) : numbersIn(l, "en");
  if (tongue.lang === "en") return of === undefined ? words : `${words} of ${of}`;
  const said = percentRu(tongue.own(isNumber(l) ? words : l));
  return of === undefined ? said : `${said} от «${tongue.own(of)}»`;
}

// --- the layout -------------------------------------------------------------------------------

type Side = "above" | "below";
/** A brace placed: its picture, its span, the line it stands on and its label's middle. */
type PlacedBrace = {
  w: Which;
  k: number;
  brace: Brace;
  x1: number;
  x2: number;
  side: Side;
  row: number;
  level: number;
  text: string;
  cx: number;
  /** out is how far below its bar a brace below starts: past the bar's points, if it has any. */
  out: number;
};
type PanelPlace = { w: Which; top: number; rows: number[]; bottom: number };
/** A move written between the pictures, at its place. */
type PlacedMove = { words: string; x: number; y: number };
export type Layout = {
  look: Look;
  width: number;
  height: number;
  left: number;
  scale: number;
  names: number;
  panels: PanelPlace[];
  braces: PlacedBrace[];
  movesY: number;
  moves: PlacedMove[];
};

const rowsOf = (pl: Layout, w: Which) => pl.panels.find((p) => p.w === w)!.rows;

/** offLine is how far from the line of a brace the middle of its label stands. */
const offLine = (look: Look) => depth + look.size / 2 + 3;

/** braceY is the line a brace stands on: the edge of its bar, moved out by its level. */
function braceY(pl: Layout, b: PlacedBrace): number {
  const top = rowsOf(pl, b.w)[b.row]!;
  const { barH, level } = pl.look;
  return b.side === "above" ? top - 4 - b.level * level : top + barH + b.out + 4 + b.level * level;
}

function extentOf(s: BarsScene): number {
  let most = 0;
  for (const w of panels(s))
    panelOf(s, w).bars.forEach((bar, i) => {
      most = Math.max(most, endOf(s, w, [i, bar.parts.length]));
    });
  return most;
}

function nameWidth(s: BarsScene, tongue: Tongue, look: Look): number {
  // Close to its bar, a name of wide letters, as "Фиолетовый", would touch it by the plain guess.
  const measured = (name: string) =>
    (look === wideLook ? textWidth(name, 1) : roomyWidth(name)) * look.size;
  let words = 0;
  let things = false;
  for (const w of panels(s))
    for (const bar of panelOf(s, w).bars) {
      if (bar.label) words = Math.max(words, measured(tongue.own(bar.label)));
      if (bar.thing) things = true;
    }
  return words === 0 && !things ? 0 : words + (things ? thingSize + 6 : 0) + 12;
}

function totalWidth(s: BarsScene, tongue: Tongue, { size: labelSize }: Look): number {
  let most = 0;
  for (const w of panels(s)) {
    const t = panelOf(s, w).total;
    if (t) most = Math.max(most, 30 + textWidth(labelText(t.label, s.unit, tongue), labelSize));
  }
  return most;
}

/**
 * layout places every bar, brace and line, and records each problem that
 * would keep the picture from showing the scene well: parts or units too
 * narrow for their labels, braces piled too high, a picture too wide. On a phone's sheet it takes the
 * first of its looks that holds the scene, and the wide one when none does.
 */
export function layout(s: BarsScene, problems: Problems, tongue: Tongue = english): Layout {
  for (const look of tongue.phone ? looks : []) {
    const none: Problems = [];
    const laid = layoutIn(s, none, tongue, look);
    if (none.length === 0) return laid;
  }
  return layoutIn(s, problems, tongue, wideLook);
}

function layoutIn(s: BarsScene, problems: Problems, tongue: Tongue, look: Look): Layout {
  const { size: labelSize, widest, barH, rowGap, level, movesH } = look;
  const names = nameWidth(s, tongue, look);
  const right = totalWidth(s, tongue, look);
  // The labels are short enough that the bars always keep 340px of the width, at the least; only a
  // translation can be longer.
  const span = Math.min(look.most, widest - 2 * margin - names - right);
  if (span < look.least)
    problems.push("bars: their names leave too little room for the bars; shorten them");
  const scale = span / extentOf(s);
  const left = margin + names;
  const width = Math.round(left + span + right + margin);
  const x = (w: Which, end: BarEnd) => left + endOf(s, w, end) * scale;
  const braces: PlacedBrace[] = [];
  for (const w of panels(s)) {
    const p = panelOf(s, w);
    p.bars.forEach((bar, i) => {
      bar.parts.forEach((part, j) => {
        const path = `${prefix(w)}bars[${i}].parts[${j}]`;
        const wide = x(w, [i, j + 1]) - x(w, [i, j]);
        if (part.units !== undefined && wide / part.units < look.unit)
          problems.push(
            `${path}: each unit comes out ${Math.round(wide / part.units)}px wide, less than ${look.unit}; use fewer units or shorten the longest bar`,
          );
        else if (wide < look.part)
          problems.push(
            `${path}: comes out ${Math.round(wide)}px wide, less than ${look.part}; its value is too small against the longest bar`,
          );
        if (part.label === undefined) return;
        const label = labelText(part.label, s.unit, tongue, part.of);
        // On a phone's sheet the parts are narrow, and the plain guess is too little for "30 km".
        const words =
          (look === wideLook ? textWidth(label, 1) : roomyWidth(label)) * labelSize + look.pad;
        if (words > wide)
          problems.push(
            `${path}.label: needs ${Math.round(words)}px and the part is ${Math.round(wide)}px wide; put the value on a brace over the part`,
          );
      });
    });
    p.braces?.forEach((brace, k) => {
      const [a, b] = [brace.from[0], brace.to[0]];
      const side: Side = brace.below ? "below" : "above";
      const row = side === "above" ? Math.min(a, b) : Math.max(a, b);
      const words = labelText(brace.label, s.unit, tongue, brace.of);
      const x1 = x(w, brace.from);
      const x2 = x(w, brace.to);
      const half = textWidth(words, labelSize) / 2;
      // A label keeps clear of the total at the right, if the picture has one.
      const edge = p.total ? left + span : width - margin;
      const cx = Math.min(Math.max((x1 + x2) / 2, margin + half), edge - half);
      const out = side === "below" && p.bars[row]!.points ? pointsH : 0;
      braces.push({ w, k, brace, x1, x2, side, row, level: 0, text: words, cx, out });
    });
  }
  // Levels: in each place beside a bar, the shortest braces nearest it, each on the first level free.
  const slots = new Map<string, PlacedBrace[]>();
  for (const b of braces) {
    const key = `${b.w}:${b.row}:${b.side}`;
    slots.set(key, [...(slots.get(key) ?? []), b]);
  }
  for (const [key, list] of slots) {
    list.sort((a, b) => a.x2 - a.x1 - (b.x2 - b.x1) || a.x1 - b.x1);
    const taken: [number, number][][] = [];
    for (const b of list) {
      const half = textWidth(b.text, labelSize) / 2;
      const from = Math.min(b.x1, b.cx - half) - 6;
      const to = Math.max(b.x2, b.cx + half) + 6;
      let l = 0;
      while (taken[l]?.some(([p, q]) => p < to && from < q)) l++;
      taken[l] = [...(taken[l] ?? []), [from, to]];
      b.level = l;
    }
    if (taken.length > mostLevels) {
      const [w, row, side] = key.split(":");
      problems.push(
        `${prefix(w as Which)}braces: ${taken.length} levels of braces ${side} bars[${row}]; at most ${mostLevels}`,
      );
    }
  }
  // Rows, top to bottom: the braces above a bar, the bar, the braces below it.
  const placed: PanelPlace[] = [];
  const written = movesIn(s, tongue, look, width);
  let y = margin;
  for (const w of panels(s)) {
    if (w === "after") y += movesH + written.more;
    const top = y;
    if (s.after) y += look.caption;
    const rows: number[] = [];
    panelOf(s, w).bars.forEach((bar, i) => {
      const levels = (side: Side) =>
        braces.reduce(
          (most, b) =>
            b.w === w && b.row === i && b.side === side ? Math.max(most, b.level + 1) : most,
          0,
        );
      y += levels("above") * level;
      rows.push(y);
      y += barH + (bar.points ? pointsH : 0) + levels("below") * level + rowGap;
    });
    placed.push({ w, top, rows, bottom: y - rowGap });
  }
  if (s.mean) y += meanH;
  const movesY = placed[0]!.bottom + rowGap + movesH / 2;
  if (written.wide > width - 2 * margin)
    problems.push(
      `moves: written in a row they need ${Math.round(written.wide)}px; shorten the labels`,
    );
  return {
    look,
    width,
    height: Math.round(y - rowGap + margin),
    left,
    scale,
    names,
    panels: placed,
    braces,
    movesY,
    moves: written.moves.map((m) => ({ ...m, y: movesY + m.y })),
  };
}

/**
 * movesIn writes the moves beside their arrow, the first at the height 0: in one row, or on a phone's
 * sheet in as many as they need. wide is the width of the longest row, the arrow in it, and more the
 * height of the rows after the first.
 */
function movesIn(
  s: BarsScene,
  tongue: Tongue,
  look: Look,
  width: number,
): { moves: PlacedMove[]; wide: number; more: number } {
  const start = margin + 36;
  const moves: PlacedMove[] = [];
  let [x, y, wide] = [start, 0, 0];
  for (const m of s.moves ?? []) {
    const words = moveText(m, s.unit, tongue);
    const next = x + textWidth(words, look.size) + 24;
    if (look !== wideLook && x > start && next - 24 > width - margin) {
      x = start;
      y += look.size + 8;
    }
    moves.push({ words, x, y });
    x += textWidth(words, look.size) + 24;
    wide = Math.max(wide, x - start + 40);
  }
  return { moves, wide, more: y };
}

/** moveText writes a move between the pictures: "Ann → Ben: 12", "Ann: −20", "Ben: +15". */
export function moveText(m: Move, unit: string | undefined, tongue: Tongue = english): string {
  const v = labelText(m.label, unit, tongue);
  const from = m.from === undefined ? undefined : tongue.own(m.from);
  const to = m.to === undefined ? undefined : tongue.own(m.to);
  if (from !== undefined && to !== undefined) return `${from} → ${to}: ${v}`;
  if (from !== undefined) return `${from}: −${v}`;
  return `${to}: +${v}`;
}

// --- the check --------------------------------------------------------------------------------

function check(scene: Obj, problems: Problems): void {
  only(scene, members, "scene", problems);
  const before = problems.length;
  checkPanel(scene, "", problems);
  if (scene.after !== undefined) {
    if (!isObj(scene.after))
      problems.push('after: must be the picture after the moves, as {"bars": [...]}');
    else {
      only(scene.after, ["bars", "braces", "total", "lines"], "after", problems);
      checkPanel(scene.after, "after.", problems);
    }
  }
  if (scene.unit !== undefined) {
    text(scene.unit, "unit", problems, unitMost);
    if (typeof scene.unit === "string" && /\d/.test(scene.unit))
      problems.push('unit: must be a word or a sign, as "cm", "kg" or "£", with no digits');
  }
  if (problems.length > before) return;
  const s = scene as BarsScene;
  checkColorsOf(scene, problems);
  checkNames(s, problems);
  checkMean(s, problems);
  checkMoves(s, problems);
  if (problems.length > before) return;
  if (!checkFacts(scene, problems)) return;
  const asked = askedOf(s);
  if (asked.length > 1)
    problems.push(
      `${asked[1]!.path}.label: a picture asks with one question mark; ${asked[0]!.path} holds one already`,
    );
  factProblems(s, problems);
  if (problems.length > before) return;
  for (const a of asked)
    if (determined(s, a) === undefined)
      problems.push(
        `${a.path}.label: the numbers shown leave the question mark open; show another number or brace`,
      );
  layout(s, problems);
}

// --- the drawing ------------------------------------------------------------------------------

/** bracePath is a curly brace from x1 to x2 standing on the line y, its point out on the side given. */
function bracePath(x1: number, x2: number, y: number, side: Side): string {
  const d = side === "above" ? -1 : 1;
  const mid = (x1 + x2) / 2;
  const q = Math.min(8, (x2 - x1) / 4);
  const h = y + (d * depth) / 2;
  const tip = y + d * depth;
  return `M${n(x1)} ${n(y)}Q${n(x1)} ${n(h)} ${n(x1 + q)} ${n(h)}L${n(mid - q)} ${n(h)}Q${n(mid)} ${n(h)} ${n(mid)} ${n(tip)}Q${n(mid)} ${n(h)} ${n(mid + q)} ${n(h)}L${n(x2 - q)} ${n(h)}Q${n(x2)} ${n(h)} ${n(x2)} ${n(y)}`;
}

function drawPanel(pen: Pen, s: BarsScene, pl: Layout, place: PanelPlace): void {
  const { w } = place;
  const { size: labelSize, barH } = pl.look;
  const p = panelOf(s, w);
  const x = (end: BarEnd) => pl.left + endOf(s, w, end) * pl.scale;
  const [was, is] = pen.tongue.lang === "ru" ? ["Было", "Стало"] : ["Before", "After"];
  if (s.after)
    pen.text(margin, place.top + 10, w === "bars" ? was! : is!, {
      size: labelSize,
      anchor: "start",
      fill: ink,
    });
  p.bars.forEach((bar, i) => {
    drawBar(pen, s, pl.look, w, i, bar, place.rows[i]!, x);
  });
  // The lines and the guides of the braces go over the bars, so that they show where they cross one.
  p.lines?.forEach((line) => {
    const at = line.map(([i]) => i);
    const lx = x(line[0]!);
    // Along the dark edges of its bars a line is not seen, so one of some of the bars alone, which
    // has to show which they are, reaches further past them, where no brace or name of a point
    // stands, and has short dashes, a few in each gap.
    const some = line.length < p.bars.length;
    const past = (row: number, side: Side) => {
      const braced = pl.braces.some((b) => b.w === w && b.row === row && b.side === side);
      return some && !braced && !(side === "below" && p.bars[row]!.points) ? 11 : 6;
    };
    const [first, last] = [Math.min(...at), Math.max(...at)];
    const top = place.rows[first]! - past(first, "above");
    const bottom = place.rows[last]! + barH + past(last, "below");
    pen.el("path", {
      class: "line",
      d: `M${n(lx)} ${n(top)}V${n(bottom)}`,
      stroke: ink,
      "stroke-width": some ? 2.5 : 2,
      "stroke-dasharray": some ? "4 3" : "6 5",
      fill: "none",
    });
  });
  // A guide at gx from one height to another. On a phone's sheet the labels of the parts are large
  // against their parts, so a guide over the bars stops above a label and goes on below it.
  const clearOf = (gx: number, from: number, to: number): string => {
    const [top, bottom] = [Math.min(from, to), Math.max(from, to)];
    const over = p.bars.flatMap((bar, i) =>
      bar.parts.flatMap((part, j): [number, number][] => {
        if (part.label === undefined) return [];
        const words = labelText(part.label, s.unit, pen.tongue, part.of);
        const half = (roomyWidth(words) * labelSize) / 2 + 2;
        const cy = place.rows[i]! + barH / 2;
        return Math.abs(gx - (x([i, j]) + x([i, j + 1])) / 2) < half
          ? [[cy - labelSize / 2, cy + labelSize / 2]]
          : [];
      }),
    );
    let d = "";
    let y = top;
    for (const [a, b] of [...over, [bottom, bottom] as const]) {
      if (b < y || a > bottom) continue;
      if (a > y) d += `M${n(gx)} ${n(y)}V${n(a)}`;
      y = b;
    }
    return d;
  };
  for (const b of pl.braces.filter((pb) => pb.w === w)) {
    const by = braceY(pl, b);
    for (const end of [b.brace.from, b.brace.to]) {
      const top = place.rows[end[0]]!;
      const named = p.bars[end[0]]!.points ? pointsH : 0;
      const edge = b.side === "above" ? top : top + barH + named;
      if (Math.abs(by - edge) <= 4) continue;
      pen.el("path", {
        class: "guide",
        d: pl.look === wideLook ? `M${n(x(end))} ${n(edge)}V${n(by)}` : clearOf(x(end), edge, by),
        stroke: guide,
        "stroke-width": 2,
        "stroke-dasharray": "1 5",
        "stroke-linecap": "round",
        fill: "none",
      });
    }
  }
  for (const b of pl.braces.filter((pb) => pb.w === w)) {
    const by = braceY(pl, b);
    pen.el("path", {
      class: "brace",
      d: bracePath(b.x1, b.x2, by, b.side),
      stroke: ink,
      "stroke-width": 2,
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      fill: "none",
    });
    const ty = b.side === "above" ? by - offLine(pl.look) : by + offLine(pl.look);
    // A share that names its bar is long, so a line or a guide may pass where it stands.
    if (b.brace.of !== undefined) {
      const wide = textWidth(b.text, labelSize) + 8;
      const high = labelSize + 4;
      pen.el("rect", {
        x: b.cx - wide / 2,
        y: ty - high / 2,
        width: wide,
        height: high,
        fill: "#ffffff",
      });
    }
    pen.text(b.cx, ty, b.text, { size: labelSize });
  }
  if (p.total) {
    const tx = pl.width - margin - totalWidth(s, pen.tongue, pl.look) + 8;
    const y1 = place.rows[p.total.bars[0]!]!;
    const y2 = place.rows[p.total.bars[p.total.bars.length - 1]!]! + barH;
    const mid = (y1 + y2) / 2;
    const q = Math.min(8, (y2 - y1) / 4);
    pen.el("path", {
      class: "total",
      d: `M${n(tx)} ${n(y1)}Q${n(tx + 5)} ${n(y1)} ${n(tx + 5)} ${n(y1 + q)}V${n(mid - q)}Q${n(tx + 5)} ${n(mid)} ${n(tx + depth)} ${n(mid)}Q${n(tx + 5)} ${n(mid)} ${n(tx + 5)} ${n(mid + q)}V${n(y2 - q)}Q${n(tx + 5)} ${n(y2)} ${n(tx)} ${n(y2)}`,
      stroke: ink,
      "stroke-width": 2,
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      fill: "none",
    });
    pen.text(tx + depth + 6, mid, labelText(p.total.label, s.unit, pen.tongue), {
      size: labelSize,
      anchor: "start",
    });
  }
}

/**
 * drawMean draws the line at the mean of all the bars, its label at its foot. The line stops above
 * each number it would cross or touch and goes on below it, so that every number reads, and leaves
 * out the height of a bar with an end of a part at the mean.
 */
function drawMean(pen: Pen, s: BarsScene, pl: Layout): void {
  const { rows, bottom } = pl.panels[0]!;
  const { size: labelSize, barH } = pl.look;
  const mx = pl.left + meanOf(s) * pl.scale;
  const words = (label: BarLabel, of?: string) => labelText(label, s.unit, pen.tongue, of);
  /** What stands where the line passes, from its top to its bottom. */
  const over: [number, number][] = [];
  const cross = (cx: number, cy: number, said: string, size = labelSize) => {
    if (Math.abs(cx - mx) < textWidth(said, size) / 2 + 6) over.push([cy - 11, cy + 11]);
  };
  s.bars.forEach((bar, i) => {
    const top = rows[i]!;
    const x = (k: number) => pl.left + endOf(s, "bars", [i, k]) * pl.scale;
    // An end of a part that stands at the mean is its own mark there: the line would hide it.
    if (bar.parts.some((_, j) => Math.abs(x(j + 1) - mx) < 3)) over.push([top - 1, top + barH + 1]);
    bar.parts.forEach((part, j) => {
      if (part.label !== undefined)
        cross((x(j) + x(j + 1)) / 2, top + barH / 2, words(part.label, part.of));
    });
    bar.points?.forEach((name, k) => {
      if (name !== "") cross(x(k), top + barH + 16, name, 15);
    });
  });
  for (const b of pl.braces) {
    const out = offLine(pl.look);
    cross(b.cx, braceY(pl, b) + (b.side === "above" ? -out : out), b.text);
  }
  over.sort((a, b) => a[0] - b[0]);
  let y = rows[0]! - meanPast;
  const foot = bottom + meanPast;
  let d = "";
  for (const [from, to] of [...over, [foot, foot] as const]) {
    if (from > y) d += `M${n(mx)} ${n(y)}V${n(from)}`;
    y = Math.max(y, to);
  }
  const color = colors.red.dark;
  pen.el("path", { d, stroke: "#ffffff", "stroke-width": 7, fill: "none" });
  pen.el("path", {
    class: "mean",
    d,
    stroke: color,
    "stroke-width": 3.5,
    "stroke-dasharray": "8 5",
    fill: "none",
  });
  const label = words(s.mean!.label);
  const half = textWidth(label, labelSize) / 2;
  const cx = Math.min(Math.max(mx, margin + half), pl.width - margin - half);
  pen.text(cx, foot + 13, label, { size: labelSize, fill: color });
}

/**
 * partSize is the size of a label in a part of a bar so wide: on a phone's sheet a little smaller where
 * it would all but touch the part's sides, never under 9 px of the 255 px such a picture has.
 */
function partSize({ size, widest, pad }: Look, words: string, wide: number, phone: boolean) {
  if (!phone) return size;
  const least = Math.min(size, (widest * 9.05) / 255);
  return Math.min(size, Math.max(least, (wide - 2 * pad - 2) / roomyWidth(words)));
}

function drawBar(
  pen: Pen,
  s: BarsScene,
  look: Look,
  w: Which,
  i: number,
  bar: Bar,
  top: number,
  x: (end: BarEnd) => number,
): void {
  const { size: labelSize, barH } = look;
  const cy = top + barH / 2;
  if (bar.thing) drawThing(pen, bar.thing, margin + thingSize / 2, cy, thingSize);
  if (bar.label)
    pen.text(margin + (bar.thing ? thingSize + 6 : 0), cy, pen.tongue.own(bar.label), {
      size: labelSize,
      anchor: "start",
    });
  bar.points?.forEach((name, k) => {
    if (name === "") return;
    const px = x([i, k]);
    pen.el("path", {
      class: "point",
      d: `M${n(px)} ${n(top + barH)}v7`,
      stroke: ink,
      "stroke-width": 2.5,
      "stroke-linecap": "round",
    });
    pen.text(px, top + barH + 16, name, { size: 15 });
  });
  bar.parts.forEach((part, j) => {
    const x1 = x([i, j]);
    const x2 = x([i, j + 1]);
    const color = partColor(s, w, i, part);
    const cells = part.units ?? 1;
    const step = (x2 - x1) / cells;
    for (let c = 0; c < cells; c++)
      pen.el("rect", {
        class: part.units === undefined ? "part" : "unit",
        x: x1 + c * step,
        y: top,
        width: step,
        height: barH,
        fill: part.dashed ? "#ffffff" : colors[color].fill,
        stroke: ink,
        "stroke-width": 2.5,
        "stroke-linejoin": "round",
        "stroke-dasharray": part.dashed ? "6 4" : undefined,
      });
    if (part.label === undefined) return;
    const words = labelText(part.label, s.unit, pen.tongue, part.of);
    pen.text((x1 + x2) / 2, cy, words, {
      size: partSize(look, words, x2 - x1, look !== wideLook),
      fill: part.dashed ? ink : textOn(color),
    });
  });
}

function drawMoves(pen: Pen, pl: Layout): void {
  const y = pl.movesY;
  const ax = margin + 12;
  pen.el("path", {
    class: "arrow",
    d: `M${n(ax - 5)} ${n(y - 14)}h10v14h7l-12 14l-12 -14h7z`,
    fill: colors.gray.fill,
    stroke: ink,
    "stroke-width": 2,
    "stroke-linejoin": "round",
  });
  for (const m of pl.moves) pen.text(m.x, m.y, m.words, { size: pl.look.size, anchor: "start" });
}

/** tongueFor is the tongue the labels of a scene are said in: its colours agree with what they are of. */
function tongueFor(s: BarsScene, tongue: Tongue): Tongue {
  if (!s.colorsOf) return tongue;
  return tongue.naming(nounOf(s.colorsOf.thing), s.colorsOf.many);
}

function draw(scene: Obj, outer: Pen) {
  const s = scene as BarsScene;
  const pen = s.colorsOf ? new Pen(outer.codes, tongueFor(s, outer.tongue)) : outer;
  const problems: Problems = [];
  const pl = layout(s, problems, pen.tongue);
  // The check laid the scene out in English; another language's words may need more room.
  if (problems.length > 0) throw new SceneError(problems);
  for (const place of pl.panels) drawPanel(pen, s, pl, place);
  if (s.mean) drawMean(pen, s, pl);
  if (s.after) drawMoves(pen, pl);
  if (pen !== outer) outer.place(pen, 0, 0);
  return { width: pl.width, height: pl.height };
}

// --- the words --------------------------------------------------------------------------------

const ordinals = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth"];

/** barName names a bar: "the bar Ann", or by its place, "the second bar", or "the bar" when it is the only one. */
function barName(p: Panel, i: number): string {
  const bar = p.bars[i]!;
  if (bar.label !== undefined) return `the bar ${bar.label}`;
  return p.bars.length === 1 ? "the bar" : `the ${ordinals[i]} bar`;
}

function sayLabel(l: BarLabel, unit: string | undefined, of?: string): string {
  if (isAsk(l)) return "a question mark";
  if (isAskShare(l)) return `a question mark for a percent${of === undefined ? "" : ` of ${of}`}`;
  return labelText(l, unit, english, of);
}

function sayPart(s: BarsScene, part: BarPart): string {
  const color = part.color ? `${colors[part.color as ColorName].word} ` : "";
  const dashed = part.dashed ? "dashed " : "";
  const not = part.dashed ? ", which the bar does not hold" : "";
  const label = part.label;
  const marked =
    label === undefined
      ? ""
      : isAsk(label) || isAskShare(label)
        ? ` with ${sayLabel(label, s.unit, part.of)}`
        : ` marked ${sayLabel(label, s.unit, part.of)}`;
  if (part.units !== undefined)
    return part.units === 1
      ? `1 ${dashed}${color}unit${marked}${not}`
      : `${part.units} ${dashed}${color}equal units${not}`;
  return `${article(`${dashed}${color}part`)}${marked || " with no label"}${not}`;
}

/**
 * together says each part of a bar, a run of parts of one colour with no label once, with its
 * count: "3 parts with no label", "2 red parts with no label".
 */
function together(s: BarsScene, parts: readonly BarPart[]): string[] {
  return runsOf(parts).map(({ part, count }) => {
    if (count === 1) return sayPart(s, part);
    const color = part.color ? `${colors[part.color as ColorName].word} ` : "";
    return `${count} ${color}parts with no label`;
  });
}

/**
 * toldBar is what the words tell of a bar's colours: the bar's own when every part is drawn in it;
 * else none, as no colour is the whole bar's, and each part tells the colour it is drawn in.
 */
function toldBar(s: BarsScene, w: Which, i: number): ToldBar {
  const { parts } = panelOf(s, w).bars[i]!;
  const color = colorOf(s, w, i);
  if (parts.every((part) => part.dashed || partColor(s, w, i, part) === color))
    return { color, parts };
  return { parts: parts.map((part) => (part.dashed ? part : { color, ...part })) };
}

function where(bar: Bar, k: number): string {
  if (k === 0) return "at its start";
  if (k === bar.parts.length) return "at its end";
  return `after its ${ordinals[k - 1]} part`;
}

function sayBar(s: BarsScene, w: Which, i: number): string {
  const p = panelOf(s, w);
  const bar = p.bars[i]!;
  const thing = bar.thing ? `, beside ${article(wordOf(bar.thing))},` : "";
  const shift = bar.offset !== undefined ? " starts further right, not at the left edge, and" : "";
  const { color, parts: told } = toldBar(s, w, i);
  const parts = together(s, told);
  const one = parts.length === 1 && bar.parts.length === 1;
  const body = one
    ? `is ${parts[0]}`
    : parts.length === 1
      ? `holds ${parts[0]}`
      : `holds ${listOf(parts)}, in that order`;
  const points = (bar.points ?? []).flatMap((name, k) =>
    name === "" ? [] : [`${name} ${where(bar, k)}`],
  );
  const named = points.length > 0 ? ` Its points are marked ${listOf(points)}.` : "";
  const is = color ? ` is ${colors[color].word}; it` : "";
  return `${capital(barName(p, i))}${thing}${is}${shift} ${body}.${named}`;
}

/** sayEnd names an end of a bar: its start, its end, or the place after one of its parts. */
function sayEnd(p: Panel, [i, k]: BarEnd): string {
  const bar = p.bars[i]!;
  const name = barName(p, i);
  if (k === 0) return `the start of ${name}`;
  if (k === bar.parts.length) return `the end of ${name}`;
  return `the end of the ${ordinals[k - 1]} part of ${name}`;
}

function sayRun(p: Panel, i: number, a: number, z: number): string {
  const name = barName(p, i);
  if (a === 0 && z === p.bars[i]!.parts.length) return `all of ${name}`;
  if (z - a === 1) return `the ${ordinals[a]} part of ${name}`;
  const and = z - a === 2 ? "and" : "to the";
  return `the ${ordinals[a]} ${and} ${ordinals[z - 1]} parts of ${name}`;
}

function sayBrace(s: BarsScene, p: Panel, b: Brace): string {
  const side = b.below ? "below" : "above";
  const label = sayLabel(b.label, s.unit, b.of);
  if (b.from[0] === b.to[0])
    return `A brace ${side} spans ${sayRun(p, b.from[0], b.from[1], b.to[1])} and shows ${label}.`;
  return `A brace ${side} the bars runs from ${sayEnd(p, b.from)} to ${sayEnd(p, b.to)} and shows ${label}.`;
}

function sayPanel(s: BarsScene, w: Which): string[] {
  const p = panelOf(s, w);
  const out = p.bars.map((_, i) => sayBar(s, w, i));
  for (const b of p.braces ?? []) out.push(sayBrace(s, p, b));
  if (p.total)
    out.push(
      `A brace at the right spans ${listOf(p.total.bars.map((i) => barName(p, i)))} together and shows ${sayLabel(p.total.label, s.unit)}.`,
    );
  for (const line of p.lines ?? [])
    out.push(
      `A dashed line shows ${listOf(line.map((e) => sayEnd(p, e)))} in line, one under another.`,
    );
  return out;
}

function sayMove(m: Move, unit: string | undefined): string {
  const v = sayLabel(m.label, unit);
  if (m.from !== undefined && m.to !== undefined) return `${v} goes from ${m.from} to ${m.to}`;
  if (m.from !== undefined) return `${v} is taken away from ${m.from}`;
  return `${v} is added to ${m.to}`;
}

function describe(scene: Obj, given: Tongue = english): string {
  const s = scene as BarsScene;
  const tongue = tongueFor(s, given);
  if (tongue.lang === "ru")
    return sayRu(s, tongue, {
      label: (l, of) => labelText(l, s.unit, tongue, of),
      bar: (w, i) => toldBar(s, w, i),
    });
  const count = (p: Panel) => (p.bars.length === 1 ? "1 bar" : `${p.bars.length} bars`);
  const shifted = panels(s).some((w) => panelOf(s, w).bars.some((b) => b.offset !== undefined));
  const from = shifted ? "from the left unless it says otherwise" : "from the left";
  const head = s.after
    ? `A bar model in two pictures, before and after, drawn to scale, the bars of each lying one under another, across ${from}. Before: ${count(s)}.`
    : `A bar model of ${count(s)}, drawn to scale, ${s.bars.length > 1 ? "one under another, each lying" : "lying"} across ${from}.`;
  const out = [head, ...sayPanel(s, "bars")];
  if (s.mean)
    out.push(
      `A dashed line stands at the mean of the ${s.bars.length} bars and shows ${sayLabel(s.mean.label, s.unit)}.`,
    );
  if (s.after) {
    if (s.moves) out.push(`Then ${listOf(s.moves.map((m) => sayMove(m, s.unit)))}.`);
    out.push(`After: ${count(s.after)}.`, ...sayPanel(s, "after"));
  }
  return out.join(" ");
}

export const bars: Kind = {
  kind: "bars",
  members,
  languages: ["en", "ru"],
  check,
  draw,
  describe,
};
