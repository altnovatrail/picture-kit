import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { type Pen, textWidth } from "../pen.ts";
import { int, type Obj, only, type Problems } from "../read.ts";
import { type ColorName, colorNames, colors, ink, isColor, outline, soft } from "../style.ts";
import { n } from "../svg.ts";
import { capital, listOf } from "../words.ts";
import {
  type AutomatonScene,
  type CountRule,
  generation,
  isRowRule,
  lastAsked,
  mostShownGrid,
  mostShownRow,
  type Near,
  nearCount,
  type Rule,
  readRule,
  readStart,
  runsOf,
  type State,
  stateOf,
} from "./automaton-parts.ts";
import { label as drawLabel } from "./plane-parts.ts";

export type { AutomatonScene } from "./automaton-parts.ts";
export { generation, step } from "./automaton-parts.ts";

/**
 * Automaton: a row of cells, or a small grid, each filled or empty, that changes in steps by a
 * rule shown on a card. Every cell changes at once, from the cells of the generation before: in a
 * row, by the neighbourhoods — itself and the cells to its left and right — after which it is
 * filled, drawn one by one with the filled cell below; or by counting the filled cells next to it,
 * a tile for each count that fills an empty cell or keeps a filled one, drawn as an example of
 * such a neighbourhood with the count below it. Any other cell is empty next. Beyond the edge
 * cells are empty, but a row may be a ring, its ends next to each other. Generation 0 is the
 * scene's own; the kind makes those after it and draws the first few, and a last one with a "?"
 * a question asks.
 */
const widest = 640;
const cardCell = 16;
const tileGap = 14;
const captionSize = 14;
const stepSize = 16;
/** The room above a ring's first row for the arc that joins its ends, and its words. */
const ringLift = 40;
const ringWords = "next to each other";

const colorOf = (s: AutomatonScene): ColorName => (isColor(s.color) ? s.color : "blue");

// --- the card ---------------------------------------------------------------------------------

/** The places of the cells next to a middle one, in a 3 × 3 box, the order they are filled in. */
const places: Record<Near, [number, number][]> = {
  row: [
    [1, 0],
    [1, 2],
  ],
  sides: [
    [0, 1],
    [1, 2],
    [2, 1],
    [1, 0],
  ],
  around: [
    [0, 0],
    [0, 1],
    [0, 2],
    [1, 2],
    [2, 2],
    [2, 1],
    [2, 0],
    [1, 0],
  ],
};

/** sayRun words a run of counts under its tile: "2 filled", "2 or 3", "2 or more", "always". */
function sayRun([k, m]: [number, number], most: number): string {
  if (k === 0 && m === most) return "always";
  if (k === m) return `${k} filled`;
  if (m === most) return `${k} or more`;
  if (k === 0) return `${m} or fewer`;
  return m === k + 1 ? `${k} or ${m}` : `${k} to ${m}`;
}

type Tile = { w: number; h: number; draw: (pen: Pen, x: number, y: number) => void };

function square(pen: Pen, x: number, y: number, size: number, filled: boolean, fill: string): void {
  pen.el("rect", {
    class: filled ? "filled" : "empty",
    x,
    y,
    width: size,
    height: size,
    rx: 2,
    fill: filled ? fill : "#ffffff",
    stroke: ink,
    "stroke-width": 1.5,
  });
}

function arrow(pen: Pen, x: number, y: number, w: number): void {
  pen.el("path", {
    class: "arrow",
    d: `M${n(x)} ${n(y)}H${n(x + w)}M${n(x + w - 5)} ${n(y - 4)}L${n(x + w)} ${n(y)}L${n(x + w - 5)} ${n(y + 4)}`,
    fill: "none",
    stroke: ink,
    "stroke-width": 2,
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
  });
}

function tilesOf(rule: Rule, fill: string): Tile[] {
  const c = cardCell;
  if (isRowRule(rule)) {
    const tiles: Tile[] = rule.row.map((look) => ({
      w: 3 * c,
      h: 2 * c + 8,
      draw: (pen, x, y) => {
        [...look].forEach((ch, k) => {
          square(pen, x + k * c, y, c, ch === "#", fill);
        });
        square(pen, x + c, y + c + 8, c, true, fill);
      },
    }));
    tiles.push({
      w: 3 * c,
      h: 2 * c + 8,
      draw: (pen, x, y) => {
        pen.text(x + 1.5 * c, y + c / 2, "other", { size: captionSize, weight: 600 });
        square(pen, x + c, y + c + 8, c, false, fill);
      },
    });
    return tiles;
  }
  const most = nearCount[rule.near];
  const count = (self: boolean, [k, m]: [number, number]): Tile => ({
    w: 3 * c + 30 + c,
    h: 3 * c + 20,
    draw: (pen, x, y) => {
      // The middle cell, and the first k of those next to it filled: an example of the count.
      square(pen, x + c, y + c, c, self, fill);
      places[rule.near].forEach(([r, q], at) => {
        square(pen, x + q * c, y + r * c, c, at < k, fill);
      });
      arrow(pen, x + 3 * c + 6, y + 1.5 * c, 18);
      square(pen, x + 3 * c + 30, y + c, c, true, fill);
      pen.text(x + (3 * c + 30 + c) / 2, y + 3 * c + 12, sayRun([k, m], most), {
        size: captionSize,
        weight: 600,
      });
    },
  });
  const r = rule as CountRule;
  return [
    ...runsOf(r.born).map((run) => count(false, run)),
    ...runsOf(r.stays).map((run) => count(true, run)),
    {
      w: 3 * c + 30 + c,
      h: 3 * c + 20,
      draw: (pen, x, y) => {
        pen.text(x + 1.5 * c, y + 1.5 * c, "other", { size: captionSize, weight: 600 });
        arrow(pen, x + 3 * c + 6, y + 1.5 * c, 18);
        square(pen, x + 3 * c + 30, y + c, c, false, fill);
      },
    },
  ];
}

// --- the generations ----------------------------------------------------------------------------

type Layout = {
  tiles: Tile[];
  card: { w: number; h: number };
  cell: number;
  /** Where each generation drawn stands: its step, the top left of its cells. */
  panels: { step: number; x: number; y: number; asked: boolean }[];
  width: number;
  height: number;
};

function layoutOf(s: AutomatonScene, start: State): Layout {
  const fill = colors[colorOf(s)].fill;
  const tiles = s.rule ? tilesOf(s.rule, fill) : [];
  const cardW = tiles.reduce((w, t) => w + t.w, 0) + Math.max(0, tiles.length - 1) * tileGap;
  const card =
    tiles.length > 0
      ? { w: cardW + 24, h: Math.max(...tiles.map((t) => t.h)) + 20 }
      : { w: 0, h: 0 };
  const rows = start.length;
  const cols = start[0]!.length;
  const shown = Array.from({ length: s.show ?? 1 }, (_, k) => k);
  const steps = s.ask === undefined ? shown : [...shown, s.ask];
  const top = card.h > 0 ? card.h + 16 : 0;
  const panels: Layout["panels"] = [];
  if (rows === 1) {
    const cell = Math.min(32, Math.floor((widest - 2 * margin - 40) / cols));
    const lift = s.ring ? ringLift : 0;
    steps.forEach((t, k) => {
      panels.push({ step: t, x: 40, y: top + lift + k * (cell + 10), asked: t === s.ask });
    });
    const width = Math.max(
      card.w,
      40 + cols * cell,
      s.ring ? 40 + (cols * cell) / 2 + textWidth(ringWords, captionSize) / 2 + 6 : 0,
    );
    return {
      tiles,
      card,
      cell,
      panels,
      width,
      height: top + lift + steps.length * (cell + 10) - 10,
    };
  }
  // The cells shrink, down to 16 pixels, to keep every generation in one row.
  const room = Math.floor((widest - 2 * margin + 20) / steps.length) - 20;
  const cell = Math.min(
    26,
    Math.floor(150 / Math.max(rows, cols)),
    Math.max(16, Math.floor(room / cols)),
  );
  const pw = cols * cell;
  const ph = rows * cell + 26;
  const across = Math.max(1, Math.floor((widest - 2 * margin + 20) / (pw + 20)));
  steps.forEach((t, k) => {
    panels.push({
      step: t,
      x: (k % across) * (pw + 20),
      y: top + Math.floor(k / across) * (ph + 12),
      asked: t === s.ask,
    });
  });
  const width = Math.max(card.w, Math.min(steps.length, across) * (pw + 20) - 20);
  const height = top + Math.ceil(steps.length / across) * (ph + 12) - 12;
  return { tiles, card, cell, panels, width, height };
}

function drawCells(pen: Pen, state: State, x: number, y: number, cell: number, fill: string): void {
  const rows = state.length;
  const cols = state[0]!.length;
  pen.add(`<g class="generation">`);
  state.forEach((row, i) => {
    row.forEach((c, j) => {
      pen.el("rect", {
        class: c ? "filled" : "empty",
        x: x + j * cell,
        y: y + i * cell,
        width: cell,
        height: cell,
        fill: c ? fill : "#ffffff",
      });
    });
  });
  let lines = "";
  for (let j = 1; j < cols; j++) lines += `M${n(x + j * cell)} ${n(y)}V${n(y + rows * cell)}`;
  for (let i = 1; i < rows; i++) lines += `M${n(x)} ${n(y + i * cell)}H${n(x + cols * cell)}`;
  if (lines !== "") pen.el("path", { d: lines, stroke: ink, "stroke-width": 1.5, fill: "none" });
  pen.el("rect", {
    x,
    y,
    width: cols * cell,
    height: rows * cell,
    rx: 4,
    fill: "none",
    stroke: ink,
    "stroke-width": outline,
  });
  pen.add("</g>");
}

function drawAsked(pen: Pen, x: number, y: number, w: number, h: number): void {
  pen.el("rect", {
    class: "asked",
    x,
    y,
    width: w,
    height: h,
    rx: 4,
    fill: "#ffffff",
    stroke: ink,
    "stroke-width": 2,
    "stroke-dasharray": "6 4",
  });
  drawLabel(pen, x + w / 2, y + h / 2, "?", 20);
}

/**
 * drawRing joins the ends of a ring's first row by an arc over it, an arrowhead at each end, with
 * words at its top that say the two end cells are next to each other.
 */
function drawRing(pen: Pen, x: number, y: number, cols: number, cell: number): void {
  const left = x + cell / 2;
  const right = x + (cols - 0.5) * cell;
  const top = y - ringLift + 12;
  const foot = y - 3;
  const head = (cx: number) =>
    `M${n(cx - 4.5)} ${n(foot - 7)}L${n(cx)} ${n(foot)}L${n(cx + 4.5)} ${n(foot - 7)}`;
  pen.el("path", {
    class: "ring",
    d:
      `M${n(left)} ${n(foot)}C${n(left)} ${n(top - 6)} ${n(right)} ${n(top - 6)} ${n(right)} ${n(foot)}` +
      head(left) +
      head(right),
    fill: "none",
    stroke: ink,
    "stroke-width": 2,
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
  });
  const w = textWidth(ringWords, captionSize) + 8;
  const mid = (left + right) / 2;
  pen.el("rect", { x: mid - w / 2, y: top - 10, width: w, height: 18, fill: "#ffffff" });
  pen.text(mid, top - 1, ringWords, { size: captionSize, weight: 600 });
}

function draw(scene: Obj, pen: Pen) {
  const s = scene as unknown as AutomatonScene;
  const start = stateOf(s.start);
  const l = layoutOf(s, start);
  const fill = colors[colorOf(s)].fill;
  const x0 = margin;
  const y0 = margin;
  if (l.tiles.length > 0) {
    pen.el("rect", {
      class: "card",
      x: x0,
      y: y0,
      width: l.card.w,
      height: l.card.h,
      rx: 10,
      fill: soft,
      stroke: ink,
      "stroke-width": outline,
    });
    let x = x0 + 12;
    for (const t of l.tiles) {
      t.draw(pen, x, y0 + 10 + (l.card.h - 20 - t.h) / 2);
      x += t.w + tileGap;
    }
  }
  const rows = start.length;
  const cols = start[0]!.length;
  if (s.ring) drawRing(pen, x0 + l.panels[0]!.x, y0 + l.panels[0]!.y, cols, l.cell);
  for (const p of l.panels) {
    const x = x0 + p.x;
    const y = y0 + p.y;
    if (rows === 1) {
      pen.text(x - 20, y + l.cell / 2, String(p.step), { size: stepSize });
      if (p.asked) drawAsked(pen, x, y, cols * l.cell, l.cell);
      else drawCells(pen, generation(start, s.rule!, p.step, s.ring), x, y, l.cell, fill);
      continue;
    }
    if (p.asked) drawAsked(pen, x, y, cols * l.cell, rows * l.cell);
    else
      drawCells(
        pen,
        p.step === 0 ? start : generation(start, s.rule!, p.step, s.ring),
        x,
        y,
        l.cell,
        fill,
      );
    pen.text(x + (cols * l.cell) / 2, y + rows * l.cell + 14, String(p.step), { size: stepSize });
  }
  return { width: l.width + 2 * margin, height: l.height + 2 * margin };
}

// --- the check --------------------------------------------------------------------------------

function check(scene: Obj, problems: Problems): void {
  only(scene, automaton.members, "scene", problems);
  const before = problems.length;
  const start = readStart(scene, problems);
  if (!start) return;
  const rows = start.length;
  if (scene.color !== undefined && !isColor(scene.color))
    problems.push(`color: must be a colour: ${colorNames.join(", ")}`);
  if (scene.color === "white") problems.push("color: a filled cell is not white");
  if (scene.ring !== undefined) {
    if (scene.ring !== true) problems.push("ring: must be true, or left out");
    else if (rows > 1) problems.push("ring: only a single row is a ring");
  }
  const rule = scene.rule === undefined ? undefined : readRule(scene.rule, rows, problems);
  const most = rows === 1 ? mostShownRow : mostShownGrid;
  const show = scene.show === undefined ? 1 : int(scene.show, "show", problems, 1, most);
  if (scene.ask !== undefined) int(scene.ask, "ask", problems, show, lastAsked);
  // The layout keeps within the width by itself: a row's cells shrink, a grid's generations wrap.
  if (problems.length === before && !rule && (show > 1 || scene.ask !== undefined))
    problems.push("rule: generations after 0 need the rule that makes them");
}

// --- the words --------------------------------------------------------------------------------

const looksWord = (look: string) => listOf([...look].map((c) => (c === "#" ? "filled" : "empty")));
const nearWords: Record<Near, string> = {
  row: "the two cells beside it",
  sides: "the four cells that share a side with it",
  around: "the eight cells around it",
};

/**
 * sayCounts words the counts of a rule as runs, joined by "or": "1 or more", "2 or 3", "none" for
 * a 0 alone, with the verb that follows it.
 */
function sayCounts(ks: readonly number[], most: number): string {
  if (ks.length === 1 && ks[0] === 0) return "none of them is";
  if (ks.length === 1 && ks[0] === 1) return "1 of them is";
  const words = runsOf(ks).map(([k, m]) => {
    if (k === 0 && m === most) return "any number";
    if (k === m) return String(k);
    if (m === most) return `${k} or more`;
    if (k === 0) return `${m} or fewer`;
    return m === k + 1 ? `${k} or ${m}` : `${k} to ${m}`;
  });
  const said =
    words.length <= 1
      ? words.join("")
      : `${words.slice(0, -1).join(", ")} or ${words[words.length - 1]}`;
  return `${said} of them are`;
}

function sayRule(rule: Rule): string {
  if (isRowRule(rule))
    return `The rule card: a cell is filled in the next generation when it and the cells beside it were, from left to right, ${rule.row.map((l) => looksWord(l)).join("; or ")}; any other cell is empty.`;
  const parts: string[] = [];
  if (rule.born.length > 0)
    parts.push(`when it is empty and ${sayCounts(rule.born, nearCount[rule.near])} filled`);
  if (rule.stays.length > 0)
    parts.push(`when it is filled and ${sayCounts(rule.stays, nearCount[rule.near])}`);
  return `The rule card counts ${nearWords[rule.near]}: a cell is filled in the next generation ${parts.join(", or ")}; any other cell is empty.`;
}

function sayState(state: State): string {
  if (state.length === 1) {
    const at = state[0]!.flatMap((c, j) => (c ? [String(j + 1)] : []));
    if (at.length === 0) return "every cell empty";
    return `filled ${at.length === 1 ? "cell" : "cells"} ${listOf(at)}`;
  }
  const rows = state.flatMap((row, i) => {
    const at = row.flatMap((c, j) => (c ? [String(j + 1)] : []));
    return at.length === 0
      ? []
      : [`in row ${i + 1}, ${at.length === 1 ? "column" : "columns"} ${listOf(at)}`];
  });
  return rows.length === 0 ? "every cell empty" : `filled ${rows.join("; ")}`;
}

function describe(scene: Obj): string {
  const s = scene as unknown as AutomatonScene;
  const start = stateOf(s.start);
  const rows = start.length;
  const cols = start[0]!.length;
  const color = colors[colorOf(s)].word;
  const out: string[] = [
    rows === 1
      ? `A row of ${cols} cells, counted from the left; a filled cell is ${color}.`
      : `A grid of ${rows} rows and ${cols} columns, rows counted from the top and columns from the left; a filled cell is ${color}.`,
  ];
  if (s.rule) {
    out.push(sayRule(s.rule));
    out.push(
      s.ring
        ? "The row is a ring: its first and last cells are next to each other."
        : "Beyond the edge every cell counts as empty.",
    );
  }
  const shown = s.show ?? 1;
  for (let t = 0; t < shown; t++)
    out.push(
      `Generation ${t}: ${sayState(t === 0 ? start : generation(start, s.rule!, t, s.ring))}.`,
    );
  if (s.ask !== undefined) out.push(`Generation ${s.ask} is a question mark.`);
  return out.map((x) => capital(x)).join(" ");
}

export const automaton: Kind = {
  kind: "automaton",
  members: ["kind", "start", "rule", "ring", "show", "ask", "color"],
  check,
  draw,
  describe,
};
