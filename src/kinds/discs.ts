import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { isObject } from "../objects.ts";
import { type Pen, textWidth } from "../pen.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems, text } from "../read.ts";
import { type ColorName, colors, faint, ink, isColor, outline, textOn } from "../style.ts";
import { n, type P, poly } from "../svg.ts";
import { checkThing, drawThing, type Thing, thingKey, wordOf } from "../things.ts";
import { article, capital, listOf } from "../words.ts";
import { smallText } from "./commands-parts.ts";
import { angleOf, arcPath, arrowHead, outside, polar, type Way, ways, wrap } from "./round.ts";
import { sectorPath } from "./target.ts";

/**
 * Discs: a face of numbers, letters, colours or pictures, and a card laid
 * over it that shows only some of it. The face is round — places round a
 * circle, place 1 at the top and the rest clockwise — or a board of cells,
 * given row by row from the top. A place is a text of up to 3 characters,
 * an object of the list, or an object with a fill and a text or a thing.
 * A round card as big as the face has round windows over some places and
 * turns by so many places each turn, the way an arrow round it shows; or it
 * is a dial in the middle of the face, with arrows that point at places.
 * Two round cards may lie one on the other,
 * the first at the bottom, each turning its own way or staying still: a
 * place shows only through a window of each. On a board, a card of so many
 * rows and columns lies with its top left corner on a cell and slides by so
 * many columns and rows each slide; a window is [row, column] of the card.
 *
 * show "apart" draws the face and, beside it, each round card as it is,
 * its windows empty; "laid", the face and beside it the same face with the
 * card laid on it, which shows the places under its windows; "view", only
 * the card laid on the face, as a picture option draws what is seen. A dial
 * always lies on the face and leaves all of it in sight. What shows after
 * so many turns or slides is worked out by seenAfter, never drawn, and the
 * words never say it.
 */
export type FacePlace = string | { text?: string; thing?: Thing; fill?: ColorName };
export type At = [number, number];
export type DiscTurn = { steps: number; way: Way };
export type DiscSlide = { right?: number; down?: number };
export type DiscCard = {
  windows?: number[] | At[];
  arrows?: number[];
  color?: ColorName;
  label?: string;
  turn?: DiscTurn;
  size?: At;
  at?: At;
  slide?: DiscSlide;
};
export const shows = ["apart", "laid", "view"] as const;
export type Show = (typeof shows)[number];
export type DiscsScene = {
  kind: "discs";
  ring?: FacePlace[];
  grid?: FacePlace[][];
  cards: DiscCard[];
  show?: Show;
};

/** The fewest and most places of a round face, and the most rows and columns of a board. */
const leastRing = 3;
const mostRing = 16;
const mostRows = 6;
const mostCols = 8;
const mostArrows = 3;
const mostSlide = 7;
const textMost = 3;
const labelMost = 3;
/** The widest picture, its margins left out, and the gap between two parts of it. */
const widest = 616;
const gap = 30;
const cell = 44;
const cellThing = 30;
const cardLabel = 18;
const turnLabel = 16;
const defaultCard: ColorName = "blue";

// --- reading a scene --------------------------------------------------------------------------

/** isRing tells whether a scene's face is round. */
export function isRing(s: DiscsScene): boolean {
  return s.ring !== undefined;
}

/** showOf is what a scene shows: apart for a round face that names nothing, laid for a board. */
export function showOf(s: DiscsScene): Show {
  return s.show ?? (isRing(s) ? "apart" : "laid");
}

/** partsOf reads a place: a text, an object of the list, or a fill with a text or a thing. */
export function partsOf(p: FacePlace): { text?: string; thing?: Thing; fill?: ColorName } {
  if (typeof p !== "string") return p;
  return isObject(p) ? { thing: p } : { text: p };
}

/** placeKey names what a place shows, one name for places alike. */
export function placeKey(p: FacePlace): string {
  const { text: t, thing, fill } = partsOf(p);
  return thingKey([t ?? null, thing ?? null, fill ?? null]);
}

/** numberOf is the whole number a place shows as its text, if it shows one and no thing. */
export function numberOf(p: FacePlace): number | undefined {
  const t = partsOf(p).text;
  return t !== undefined && /^\d+$/.test(t) ? Number(t) : undefined;
}

/** placeAt is the place of the face at a place number of a ring, or at [row, column] of a board. */
export function placeAt(s: DiscsScene, at: number | At): FacePlace {
  return typeof at === "number" ? s.ring![at - 1]! : s.grid![at[0] - 1]![at[1] - 1]!;
}

/**
 * A place seen through the windows: its place on the face — a number on a ring,
 * [row, column] on a board — and what it shows.
 */
export type Seen = { place: number | At; face: FacePlace };

function stepOf(card: DiscCard): number {
  if (!card.turn) return 0;
  return card.turn.way === "clockwise" ? card.turn.steps : -card.turn.steps;
}

/**
 * ringAfter lists the places a round card's windows, or a dial's arrows, stand
 * over after k turns.
 */
export function ringAfter(s: DiscsScene, card: DiscCard, k: number): number[] {
  const count = s.ring!.length;
  const from = (card.windows ?? card.arrows ?? []) as number[];
  return from.map((w) => wrap(count, w + k * stepOf(card)));
}

/** cornerAfter is the cell of a board under its card's top left corner after k slides. */
function cornerAfter(card: DiscCard, k: number): At {
  const [r0, c0] = card.at!;
  return [r0 + k * (card.slide?.down ?? 0), c0 + k * (card.slide?.right ?? 0)];
}

/**
 * gridAfter lists the cells of a board its card's windows stand over after k
 * slides, some maybe off it.
 */
export function gridAfter(s: DiscsScene, k: number): At[] {
  const card = s.cards[0]!;
  const [top, left] = cornerAfter(card, k);
  return (card.windows as At[]).map(([r, c]) => [top + r - 1, left + c - 1]);
}

function onBoard(s: DiscsScene, [r, c]: At): boolean {
  const g = s.grid!;
  return r >= 1 && r <= g.length && c >= 1 && c <= g[0]!.length;
}

const byCell = (a: At, b: At) => a[0] - b[0] || a[1] - b[1];

/**
 * seenAfter is what the windows show after k turns or slides: each place of
 * the face that a window of every card stands over, a ring's in the order of
 * its places, a board's row by row; or, on a board, the index of the first
 * window that has slid off it. A dial's arrows point at their places, which
 * count as seen.
 */
export function seenAfter(s: DiscsScene, k: number): { seen: Seen[] } | { off: number } {
  if (isRing(s)) {
    const sets = s.cards.map((c) => new Set(ringAfter(s, c, k)));
    const places = [...sets[0]!]
      .filter((p) => sets.every((set) => set.has(p)))
      .sort((a, b) => a - b);
    return { seen: places.map((p) => ({ place: p, face: placeAt(s, p) })) };
  }
  const cells = gridAfter(s, k);
  const off = cells.findIndex((c) => !onBoard(s, c));
  if (off >= 0) return { off };
  return {
    seen: [...cells].sort((a, b) => byCell(a, b)).map((c) => ({ place: c, face: placeAt(s, c) })),
  };
}

/** seenAtStart is what the windows show as the cards lie, which a checked scene always has. */
function seenAtStart(s: DiscsScene): Seen[] {
  return (seenAfter(s, 0) as { seen: Seen[] }).seen;
}

/**
 * periodOf is the fewest turns, 1 or more, after which every round card's
 * windows, or a dial's arrows, stand over the places they stood over at the
 * start, so that the view comes back. A ring of count places always comes
 * back after count turns.
 */
export function periodOf(s: DiscsScene): number {
  const count = s.ring!.length;
  const key = (k: number) =>
    s.cards
      .map((c) =>
        ringAfter(s, c, k)
          .sort((a, b) => a - b)
          .join(","),
      )
      .join("|");
  const start = key(0);
  for (let k = 1; k < count; k++) if (key(k) === start) return k;
  return count;
}

/**
 * viewKey names what a view shows after k turns or slides, one name for
 * views alike: the places of the top card's windows or the dial's arrows,
 * and through each window the face or the colour of the card under it; on
 * a board, where the card lies and every cell it leaves in sight.
 */
export function viewKey(s: DiscsScene, k: number): string {
  if (isRing(s)) {
    const at = s.cards.map((c) => ringAfter(s, c, k).sort((a, b) => a - b));
    if (s.cards[0]!.arrows) return JSON.stringify(["dial", s.ring!.map((p) => placeKey(p)), at[0]]);
    const top = at[at.length - 1]!;
    const through = top.map((p) => {
      for (let c = s.cards.length - 2; c >= 0; c--)
        if (!at[c]!.includes(p)) return `card ${s.cards[c]!.color ?? defaultCard}`;
      return placeKey(placeAt(s, p));
    });
    return JSON.stringify(["ring", s.ring!.length, top, through]);
  }
  const card = s.cards[0]!;
  const hidden = coveredAt(s, k);
  const cells = s.grid!.map((row, r) =>
    row.map((p, c) => (hidden(r + 1, c + 1) ? "card" : placeKey(p))),
  );
  return JSON.stringify(["grid", cornerAfter(card, k), card.size, cells]);
}

/**
 * coveredAt tells which cells of a board its card hides after k slides: those
 * under it but its windows.
 */
function coveredAt(s: DiscsScene, k: number): (r: number, c: number) => boolean {
  const card = s.cards[0]!;
  const [top, left] = cornerAfter(card, k);
  const [h, w] = card.size!;
  const windows = new Set(gridAfter(s, k).map(([r, c]) => `${r},${c}`));
  return (r, c) =>
    r >= top && r < top + h && c >= left && c < left + w && !windows.has(`${r},${c}`);
}

// --- the geometry of a round face -------------------------------------------------------------

/**
 * A round face's sizes: the size of a place's mark and of its text, the
 * radius the places stand on, the face's radius, its inner circle and the
 * radius of a window.
 */
type Geo = {
  count: number;
  m: number;
  size: number;
  rv: number;
  R: number;
  rin: number;
  hole: number;
};

function geoOf(count: number, dial = false): Geo {
  const m = count <= 8 ? 34 : count <= 12 ? 30 : 24;
  const size = count <= 12 ? 18 : 16;
  // A dial needs room in the middle of the face for its arrows; windows over
  // places side by side keep a gap of 6 between them.
  const rv = Math.max(dial ? 76 : 56, (count * (m + 14)) / (2 * Math.PI));
  const hole = Math.min(m / 2 + 5, (Math.PI * rv) / count - 3);
  return { count, m, size, rv, R: rv + m / 2 + 10, rin: rv - m / 2 - 8, hole };
}

type Box = { x0: number; y0: number; x1: number; y1: number };

function unite(a: Box, b: Box): Box {
  return {
    x0: Math.min(a.x0, b.x0),
    y0: Math.min(a.y0, b.y0),
    x1: Math.max(a.x1, b.x1),
    y1: Math.max(a.y1, b.y1),
  };
}

/**
 * turnText is what the arrow of a turn says: a quarter, a half or three
 * quarters, or the places.
 */
function turnText(turn: DiscTurn, count: number): string {
  if (turn.steps * 4 === count) return "1/4 turn";
  if (turn.steps * 2 === count) return "1/2 turn";
  if (turn.steps * 4 === 3 * count) return "3/4 turn";
  return `${turn.steps} place${turn.steps === 1 ? "" : "s"}`;
}

/** turnWords says a turn's part of a whole turn, when it is a quarter, a half or three quarters. */
function turnWords(turn: DiscTurn, count: number): string {
  if (turn.steps * 4 === count) return ", a quarter of a turn";
  if (turn.steps * 2 === count) return ", half a turn";
  if (turn.steps * 4 === 3 * count) return ", three quarters of a turn";
  return "";
}

/** turnLayout is where a turn's arrow runs round a disc and where its words stand. */
function turnLayout(
  turn: DiscTurn,
  g: Geo,
): { r: number; a0: number; a1: number; at: P; w: number } {
  const r = g.R + 11;
  const sign = turn.way === "clockwise" ? 1 : -1;
  const a0 = -Math.PI / 2;
  const a1 = a0 + (sign * turn.steps * 2 * Math.PI) / g.count;
  const w = textWidth(turnText(turn, g.count), turnLabel);
  const at = outside(r + 12, (a0 + a1) / 2, w + 4, turnLabel + 4);
  return { r, a0, a1, at, w };
}

/** discBox is the box a disc takes about its centre: the disc, and its turn's arrow and words. */
function discBox(g: Geo, turn: DiscTurn | undefined): Box {
  let box: Box = { x0: -g.R - 2, y0: -g.R - 2, x1: g.R + 2, y1: g.R + 2 };
  if (!turn) return box;
  const t = turnLayout(turn, g);
  for (let j = 0; j <= 24; j++) {
    const p = polar(t.r + 9, t.a0 + ((t.a1 - t.a0) * j) / 24);
    box = unite(box, { x0: p.x, y0: p.y, x1: p.x, y1: p.y });
  }
  const hw = t.w / 2 + 2;
  const hh = turnLabel / 2 + 2;
  return unite(box, { x0: t.at.x - hw, y0: t.at.y - hh, x1: t.at.x + hw, y1: t.at.y + hh });
}

// --- the drawing ------------------------------------------------------------------------------

function drawValue(pen: Pen, p: FacePlace, at: P, thing: number, size: number): void {
  const { text: t, thing: th, fill } = partsOf(p);
  if (th === undefined && t === undefined) return;
  pen.add('<g class="value">');
  if (th !== undefined) drawThing(pen, th, at.x, at.y, thing);
  else pen.text(at.x, at.y, t!, { size, fill: fill ? textOn(fill) : ink });
  pen.add("</g>");
}

/** sector draws the fill of a place of a round face, from its inner circle out to its rim. */
function sector(pen: Pen, g: Geo, at: number, fill: ColorName): void {
  const mid = (angleOf(g.count, at) * 180) / Math.PI;
  const half = 180 / g.count;
  pen.el("path", {
    d: sectorPath(g.rin, g.R, mid - half, mid + half),
    fill: colors[fill].fill,
    stroke: "none",
  });
}

function line(pen: Pen, a: P, b: P, stroke: string): void {
  pen.el("path", { d: `M${n(a.x)} ${n(a.y)}L${n(b.x)} ${n(b.y)}`, stroke, "stroke-width": 2 });
}

/**
 * drawFace draws a round face about 0, 0: every place, with the lines
 * between them, or only the places a card's windows leave in sight, the
 * rest of it under the card.
 */
function drawFace(pen: Pen, g: Geo, ring: readonly FacePlace[], only?: readonly number[]): void {
  const shown = only ?? ring.map((_, i) => i + 1);
  pen.el("circle", { cx: 0, cy: 0, r: g.R, fill: "#ffffff", stroke: "none" });
  for (const at of shown) {
    const fill = partsOf(ring[at - 1]!).fill;
    if (fill) sector(pen, g, at, fill);
  }
  if (!only) {
    pen.el("circle", { cx: 0, cy: 0, r: g.rin, fill: "none", stroke: faint, "stroke-width": 2 });
    for (let i = 1; i <= g.count; i++) {
      const a = angleOf(g.count, i) + Math.PI / g.count;
      line(pen, polar(g.rin, a), polar(g.R, a), faint);
    }
  }
  for (const at of shown)
    drawValue(pen, ring[at - 1]!, polar(g.rv, angleOf(g.count, at)), g.m, g.size);
  pen.el("circle", { cx: 0, cy: 0, r: g.R, fill: "none", stroke: ink, "stroke-width": outline });
}

function circleD(c: P, r: number): string {
  return `M${n(c.x - r)} ${n(c.y)}a${n(r)} ${n(r)} 0 1 0 ${n(2 * r)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-2 * r)} 0Z`;
}

/**
 * drawRoundCard draws a round card about 0, 0 with its windows over the
 * places given, and a notch on its rim between every two places, so that
 * the places a turn passes can be counted.
 */
function drawRoundCard(pen: Pen, g: Geo, card: DiscCard, at: readonly number[]): void {
  const color = card.color ?? defaultCard;
  const holes = at.map((p) => circleD(polar(g.rv, angleOf(g.count, p)), g.hole)).join("");
  pen.el("path", {
    d: circleD({ x: 0, y: 0 }, g.R) + holes,
    fill: colors[color].fill,
    "fill-rule": "evenodd",
    stroke: ink,
    "stroke-width": outline,
    class: "card",
  });
  for (let i = 1; i <= g.count; i++) {
    const a = angleOf(g.count, i) + Math.PI / g.count;
    line(pen, polar(g.R - 9, a), polar(g.R - 1, a), ink);
  }
  pen.el("circle", {
    cx: 0,
    cy: 0,
    r: 5,
    fill: colors[color].dark,
    stroke: ink,
    "stroke-width": 2,
  });
}

/** drawDial draws a dial in the middle of a round face, its arrows at the places given. */
function drawDial(pen: Pen, g: Geo, card: DiscCard, at: readonly number[]): void {
  pen.el("circle", {
    cx: 0,
    cy: 0,
    r: g.rin - 3,
    fill: colors[card.color ?? defaultCard].fill,
    stroke: ink,
    "stroke-width": outline,
    class: "card",
  });
  for (const p of at) {
    const a = angleOf(g.count, p);
    const tip = polar(g.rin - 6, a);
    const back = polar(g.rin - 22, a);
    pen.el("path", {
      d: `M0 0L${n(back.x)} ${n(back.y)}`,
      stroke: ink,
      "stroke-width": 6,
      "stroke-linecap": "round",
      class: "arrow",
    });
    arrowHead(pen, tip, { x: tip.x - back.x, y: tip.y - back.y }, ink, 18);
  }
  pen.el("circle", {
    cx: 0,
    cy: 0,
    r: 7,
    fill: colors.yellow.fill,
    stroke: ink,
    "stroke-width": 2,
  });
}

/** drawTurn draws the arrow of a turn round a disc about 0, 0, from the top, and its words. */
function drawTurn(pen: Pen, g: Geo, turn: DiscTurn): void {
  const t = turnLayout(turn, g);
  const sign = t.a1 > t.a0 ? 1 : -1;
  const head = 13;
  const stop = t.a1 - (sign * (head - 2)) / t.r;
  pen.el("path", {
    d: arcPath(t.r, Math.min(t.a0, stop), Math.max(t.a0, stop)),
    fill: "none",
    stroke: colors.red.fill,
    "stroke-width": 4,
    "stroke-linecap": "round",
    class: "turn",
  });
  const tip = polar(t.r, t.a1);
  const tail = polar(t.r, t.a1 - (sign * head) / t.r);
  arrowHead(pen, tip, { x: tip.x - tail.x, y: tip.y - tail.y }, colors.red.fill, head);
  pen.text(t.at.x, t.at.y, turnText(turn, g.count), { size: turnLabel });
}

function cellBox(r: number, c: number): Box {
  return { x0: (c - 1) * cell, y0: (r - 1) * cell, x1: c * cell, y1: r * cell };
}

/** drawBoard draws a board at 0, 0; the values of the cells hidden says are left out. */
function drawBoard(
  pen: Pen,
  grid: readonly FacePlace[][],
  hidden: (r: number, c: number) => boolean,
): void {
  grid.forEach((row, i) => {
    row.forEach((p, j) => {
      const b = cellBox(i + 1, j + 1);
      const fill = partsOf(p).fill;
      pen.el("rect", {
        x: b.x0,
        y: b.y0,
        width: cell,
        height: cell,
        fill: fill ? colors[fill].fill : "#ffffff",
        stroke: ink,
        "stroke-width": 1.5,
      });
      if (!hidden(i + 1, j + 1))
        drawValue(pen, p, { x: b.x0 + cell / 2, y: b.y0 + cell / 2 }, cellThing, 18);
    });
  });
  pen.el("rect", {
    x: 0,
    y: 0,
    width: grid[0]!.length * cell,
    height: grid.length * cell,
    fill: "none",
    stroke: ink,
    "stroke-width": outline,
  });
}

/** drawBoardCard draws a board's card where it lies at the start, its windows open. */
function drawBoardCard(pen: Pen, s: DiscsScene): void {
  const card = s.cards[0]!;
  const [top, left] = card.at!;
  const [h, w] = card.size!;
  const x = (left - 1) * cell;
  const y = (top - 1) * cell;
  const inset = 5;
  const holes = gridAfter(s, 0)
    .map(([r, c]) => {
      const b = cellBox(r, c);
      return poly([
        { x: b.x0 + inset, y: b.y0 + inset },
        { x: b.x1 - inset, y: b.y0 + inset },
        { x: b.x1 - inset, y: b.y1 - inset },
        { x: b.x0 + inset, y: b.y1 - inset },
      ]);
    })
    .join("");
  const outer = poly([
    { x: x - 3, y: y - 3 },
    { x: x + w * cell + 3, y: y - 3 },
    { x: x + w * cell + 3, y: y + h * cell + 3 },
    { x: x - 3, y: y + h * cell + 3 },
  ]);
  pen.el("path", {
    d: outer + holes,
    fill: colors[card.color ?? defaultCard].fill,
    "fill-rule": "evenodd",
    stroke: ink,
    "stroke-width": outline,
    "stroke-linejoin": "round",
    class: "card",
  });
}

type Slid = { dx: number; dy: number; by: number };

function slidesOf(slide: DiscSlide): Slid[] {
  const out: Slid[] = [];
  if (slide.right) out.push({ dx: Math.sign(slide.right), dy: 0, by: Math.abs(slide.right) });
  if (slide.down) out.push({ dx: 0, dy: Math.sign(slide.down), by: Math.abs(slide.down) });
  return out;
}

const slideLength = 46;
const slideRow = 64;

/**
 * drawSlide draws the arrows of a slide one under the other at 0, 0, the cells
 * each moves on it.
 */
function drawSlide(pen: Pen, slide: DiscSlide): void {
  slidesOf(slide).forEach((part, i) => {
    const mid = { x: 36, y: i * slideRow + slideRow / 2 };
    const half = slideLength / 2;
    const from = { x: mid.x - part.dx * half, y: mid.y - part.dy * half };
    const tip = { x: mid.x + part.dx * half, y: mid.y + part.dy * half };
    const head = 13;
    pen.el("path", {
      d: `M${n(from.x)} ${n(from.y)}L${n(tip.x - part.dx * (head - 2))} ${n(tip.y - part.dy * (head - 2))}`,
      stroke: colors.red.fill,
      "stroke-width": 4,
      "stroke-linecap": "round",
      class: "turn",
    });
    arrowHead(pen, tip, { x: part.dx, y: part.dy }, colors.red.fill, head);
    if (part.dy !== 0) pen.text(mid.x - 24, mid.y, String(part.by), { size: turnLabel });
    else pen.text(mid.x, mid.y - 18, String(part.by), { size: turnLabel });
  });
}

// --- the layout -------------------------------------------------------------------------------

/**
 * A part of the picture: its box about where it is drawn, the height its middle
 * stands at, a label under it.
 */
type Block = { box: Box; mid: number; draw: (pen: Pen) => void; label?: string };

function ringBlocks(s: DiscsScene): Block[] {
  const g = geoOf(s.ring!.length, s.cards[0]!.arrows !== undefined);
  const show = showOf(s);
  const ring = s.ring!;
  const first = s.cards[0]!;
  const turn = show === "view" ? undefined : first.turn;
  if (first.arrows)
    return [
      {
        box: discBox(g, turn),
        mid: 0,
        draw: (pen) => {
          drawFace(pen, g, ring);
          drawDial(pen, g, first, first.arrows!);
          if (turn) drawTurn(pen, g, turn);
        },
      },
    ];
  const laid: Block = {
    box: discBox(g, turn),
    mid: 0,
    draw: (pen) => {
      drawFace(
        pen,
        g,
        ring,
        seenAtStart(s).map((x) => x.place as number),
      );
      for (const c of s.cards) drawRoundCard(pen, g, c, ringAfter(s, c, 0));
      if (turn) drawTurn(pen, g, turn);
    },
  };
  if (show === "view") return [laid];
  const face: Block = { box: discBox(g, undefined), mid: 0, draw: (pen) => drawFace(pen, g, ring) };
  if (show === "laid") return [face, laid];
  const cards = s.cards.map(
    (c): Block => ({
      box: discBox(g, c.turn),
      mid: 0,
      draw: (pen) => {
        drawRoundCard(pen, g, c, ringAfter(s, c, 0));
        if (c.turn) drawTurn(pen, g, c.turn);
      },
      ...(c.label === undefined ? {} : { label: c.label }),
    }),
  );
  return [face, ...cards];
}

function boardBlocks(s: DiscsScene): Block[] {
  const grid = s.grid!;
  const w = grid[0]!.length * cell;
  const h = grid.length * cell;
  const card = s.cards[0]!;
  const laid: Block = {
    box: { x0: -3, y0: -3, x1: w + 3, y1: h + 3 },
    mid: h / 2,
    draw: (pen) => {
      drawBoard(pen, grid, coveredAt(s, 0));
      drawBoardCard(pen, s);
    },
  };
  if (showOf(s) === "view") return [laid];
  const face: Block = {
    box: { x0: -2, y0: -2, x1: w + 2, y1: h + 2 },
    mid: h / 2,
    draw: (pen) => drawBoard(pen, grid, () => false),
  };
  if (!card.slide) return [face, laid];
  const tall = slidesOf(card.slide).length * slideRow;
  const arrows: Block = {
    box: { x0: 0, y0: 0, x1: 64, y1: tall },
    mid: tall / 2,
    draw: (pen) => {
      drawSlide(pen, card.slide!);
    },
  };
  return [face, laid, arrows];
}

type Placed = { block: Block; x: number; y: number };

/**
 * layout puts the parts in a row, their middles on one line, or, when one
 * row would be too wide, the face in a row of its own above the rest.
 */
function layout(s: DiscsScene): { placed: Placed[]; width: number; height: number } {
  const blocks = isRing(s) ? ringBlocks(s) : boardBlocks(s);
  const wide = (b: Block) => b.box.x1 - b.box.x0;
  const rowWidth = (bs: readonly Block[]) =>
    bs.reduce((sum, b) => sum + wide(b), 0) + gap * (bs.length - 1);
  const rows: Block[][] =
    blocks.length === 1 || rowWidth(blocks) <= widest ? [blocks] : [[blocks[0]!], blocks.slice(1)];
  // Round cards stand in the middle under their face; a board's card lies right under the board.
  const centred = isRing(s);
  const width = Math.max(...rows.map((r) => rowWidth(r)));
  const placed: Placed[] = [];
  let y = margin;
  for (const row of rows) {
    const above = Math.max(...row.map((b) => b.mid - b.box.y0));
    const below = Math.max(
      ...row.map((b) => b.box.y1 - b.mid + (b.label === undefined ? 0 : cardLabel + 12)),
    );
    let x = margin + (centred ? (width - rowWidth(row)) / 2 : 0);
    for (const b of row) {
      placed.push({ block: b, x: x - b.box.x0, y: y + above - b.mid });
      x += wide(b) + gap;
    }
    y += above + below + gap;
  }
  return { placed, width: width + 2 * margin, height: y - gap + margin };
}

// --- the check --------------------------------------------------------------------------------

function checkPlace(value: unknown, path: string, thing: number, problems: Problems): void {
  if (typeof value === "string" && isObject(value)) {
    const small = smallText(value, thing, path);
    if (small) problems.push(small);
    return;
  }
  if (typeof value === "string") {
    text(value, path, problems, textMost);
    return;
  }
  if (!isObj(value)) {
    problems.push(`${path}: must be a text, or an object with a fill and a text or a thing`);
    return;
  }
  only(value, ["text", "thing", "fill"], path, problems, "a place of the face");
  if (value.text !== undefined && value.thing !== undefined)
    problems.push(`${path}: a place shows a text or a thing, not both`);
  if (value.text === undefined && value.thing === undefined && value.fill === undefined)
    problems.push(`${path}: a place shows a text, a thing or a fill`);
  if (value.text !== undefined) text(value.text, `${path}.text`, problems, textMost);
  if (value.thing !== undefined) {
    const before = problems.length;
    checkThing(value.thing, `${path}.thing`, problems);
    if (isObj(value.thing) && (value.thing.ask === true || value.thing.empty === true))
      problems.push(`${path}.thing: a face shows what is there: no "?" and no empty place`);
    else if (problems.length === before) {
      const small = smallText(value.thing as Thing, thing, `${path}.thing`);
      if (small) problems.push(small);
    }
  }
  if (value.fill !== undefined && !isColor(value.fill))
    problems.push(`${path}.fill: must be a colour of the palette`);
}

function checkFace(scene: Obj, problems: Problems): void {
  if ((scene.ring === undefined) === (scene.grid === undefined)) {
    problems.push("scene: a face is a ring or a grid; give one of them");
    return;
  }
  if (scene.ring !== undefined) {
    const ring = list(scene.ring, "ring", problems, leastRing, mostRing);
    const m = geoOf(Math.max(leastRing, ring.length)).m;
    ring.forEach((p, i) => {
      checkPlace(p, `ring[${i}]`, m, problems);
    });
    return;
  }
  const rows = list(scene.grid, "grid", problems, 1, mostRows);
  rows.forEach((row, i) => {
    const cells = list(row, `grid[${i}]`, problems, 1, mostCols);
    if (i > 0 && Array.isArray(rows[0]) && cells.length !== rows[0].length)
      problems.push(`grid[${i}]: must hold as many cells as grid[0]`);
    cells.forEach((p, j) => {
      checkPlace(p, `grid[${i}][${j}]`, cellThing, problems);
    });
  });
}

function checkAt(
  value: unknown,
  path: string,
  rows: number,
  cols: number,
  problems: Problems,
): At | undefined {
  if (!Array.isArray(value) || value.length !== 2) {
    problems.push(`${path}: must be [row, column]`);
    return undefined;
  }
  const before = problems.length;
  const r = int(value[0], `${path}[0]`, problems, 1, rows);
  const c = int(value[1], `${path}[1]`, problems, 1, cols);
  return problems.length === before ? [r, c] : undefined;
}

function distinct(values: readonly unknown[], path: string, problems: Problems): void {
  const keys = values.map((v) => JSON.stringify(v));
  keys.forEach((k, i) => {
    if (keys.indexOf(k) < i) problems.push(`${path}[${i}]: ${k} is there twice`);
  });
}

function checkRoundCard(
  c: Obj,
  path: string,
  count: number,
  alone: boolean,
  problems: Problems,
): void {
  only(c, ["windows", "arrows", "color", "label", "turn"], path, problems, "a round card");
  if ((c.windows === undefined) === (c.arrows === undefined))
    problems.push(`${path}: a round card has windows or, as a dial, arrows; give one of them`);
  if (c.windows !== undefined) {
    const ws = list(c.windows, `${path}.windows`, problems, 1, count);
    ws.forEach((w, j) => {
      int(w, `${path}.windows[${j}]`, problems, 1, count);
    });
    distinct(ws, `${path}.windows`, problems);
  }
  if (c.arrows !== undefined) {
    const as = list(c.arrows, `${path}.arrows`, problems, 1, mostArrows);
    as.forEach((a, j) => {
      int(a, `${path}.arrows[${j}]`, problems, 1, count);
    });
    distinct(as, `${path}.arrows`, problems);
    if (!alone) problems.push(`${path}.arrows: a dial lies alone on its face; give one card`);
  }
  if (c.turn !== undefined) {
    if (!isObj(c.turn)) problems.push(`${path}.turn: must be {"steps": 3, "way": "clockwise"}`);
    else {
      only(c.turn, ["steps", "way"], `${path}.turn`, problems, "a turn");
      int(c.turn.steps, `${path}.turn.steps`, problems, 1, count - 1);
      oneOf(c.turn.way, ways, `${path}.turn.way`, problems);
    }
  }
}

function checkSlide(value: unknown, path: string, problems: Problems): void {
  if (!isObj(value)) {
    problems.push(`${path}: must be {"right": 1}, {"down": 1} or both`);
    return;
  }
  only(value, ["right", "down"], path, problems, "a slide");
  const by = (v: unknown, at: string) =>
    v === undefined ? 0 : int(v, `${path}.${at}`, problems, -mostSlide, mostSlide);
  if (by(value.right, "right") === 0 && by(value.down, "down") === 0)
    problems.push(
      `${path}: moves by right or down, a whole number other than 0; left and up are less than 0`,
    );
}

function checkBoardCard(
  c: Obj,
  path: string,
  rows: number,
  cols: number,
  problems: Problems,
): void {
  only(
    c,
    ["windows", "color", "label", "size", "at", "slide"],
    path,
    problems,
    "a card of a board",
  );
  const size = checkAt(c.size, `${path}.size`, rows, cols, problems);
  const at = checkAt(c.at, `${path}.at`, rows, cols, problems);
  if (size && at && (at[0] + size[0] - 1 > rows || at[1] + size[1] - 1 > cols))
    problems.push(
      `${path}.at: a card of ${size[0]} by ${size[1]} cells laid there runs off the board`,
    );
  if (size) {
    const ws = list(c.windows, `${path}.windows`, problems, 1, size[0] * size[1]);
    ws.forEach((w, j) => {
      checkAt(w, `${path}.windows[${j}]`, size[0], size[1], problems);
    });
    distinct(ws, `${path}.windows`, problems);
  }
  if (c.slide !== undefined) checkSlide(c.slide, `${path}.slide`, problems);
}

function checkCards(scene: Obj, problems: Problems): void {
  const ring = Array.isArray(scene.ring) ? scene.ring : undefined;
  const grid = scene.grid as unknown[][];
  const cards = list(scene.cards, "cards", problems, 1, ring ? 2 : 1);
  const labels: string[] = [];
  cards.forEach((c, i) => {
    const path = `cards[${i}]`;
    if (!isObj(c)) {
      problems.push(`${path}: must be a card`);
      return;
    }
    if (ring) checkRoundCard(c, path, ring.length, cards.length === 1, problems);
    else checkBoardCard(c, path, grid.length, grid[0]!.length, problems);
    if (c.color !== undefined && !isColor(c.color))
      problems.push(`${path}.color: must be a colour of the palette`);
    else if (c.color === "white")
      problems.push(
        `${path}.color: a white card does not show on the white ground; give another colour`,
      );
    if (c.label !== undefined) {
      const label = text(c.label, `${path}.label`, problems, labelMost);
      if (labels.includes(label)) problems.push(`${path}.label: "${label}" names another card too`);
      labels.push(label);
    }
  });
  if (cards.length === 2 && isObj(cards[0]) && isObj(cards[1])) {
    const colour = (c: Obj) => c.color ?? defaultCard;
    if (colour(cards[0]) === colour(cards[1]))
      problems.push(
        "cards[1].color: two cards each have a colour of their own, to tell them apart",
      );
  }
}

function checkShow(s: DiscsScene, problems: Problems): void {
  const show = showOf(s);
  if (!isRing(s) && show === "apart")
    problems.push('show: a board shows its card laid on it; show "laid" or "view"');
  if (isRing(s) && show === "laid" && s.cards.length > 1)
    problems.push('show: "laid" lays one card on the face; show two cards "apart"');
  if (show !== "view") return;
  s.cards.forEach((c, i) => {
    if (c.turn) problems.push(`cards[${i}].turn: a view shows no turn; leave it out`);
    if (c.slide) problems.push(`cards[${i}].slide: a view shows no slide; leave it out`);
    if (c.label !== undefined)
      problems.push(`cards[${i}].label: a view shows no label; leave it out`);
  });
}

// --- the words --------------------------------------------------------------------------------

/** sayPlace names what a place shows: "7", "an apple", "red", "3 on red". */
export function sayPlace(p: FacePlace): string {
  const { text: t, thing, fill } = partsOf(p);
  const what = t ?? (thing === undefined ? undefined : article(wordOf(thing)));
  const on = fill === undefined ? undefined : colors[fill].word;
  if (what !== undefined && on !== undefined) return `${what} on ${on}`;
  return (what ?? on)!;
}

const plural = (k: number, one: string, many = `${one}s`) => `${k} ${k === 1 ? one : many}`;

const sayAt = ([r, c]: At) => `row ${r} column ${c}`;

const shows1 = (k: number) => (k === 1 ? "shows" : "show");

/** windowsWord says a card's windows: "its window", or "its 3 windows". */
const windowsWord = (k: number) => (k === 1 ? "its window" : `its ${k} windows`);

function sayFace(s: DiscsScene): string {
  if (isRing(s)) {
    const ring = s.ring!;
    return `A round face of ${ring.length} places, from place 1 at the top clockwise: ${listOf(ring.map((p) => sayPlace(p)))}.`;
  }
  const g = s.grid!;
  const rows = g.map((row, i) => `row ${i + 1}: ${row.map((p) => sayPlace(p)).join(", ")}`);
  return `A board of ${plural(g.length, "row")} of ${plural(g[0]!.length, "cell")}, from the top: ${rows.join("; ")}.`;
}

function sayTurn(card: DiscCard, count: number, what: string): string {
  if (!card.turn) return `${capital(what)} stays still.`;
  const { steps, way } = card.turn;
  return `Each turn moves ${what} ${plural(steps, "place")} ${way}${turnWords(card.turn, count)}.`;
}

function sayValues(seen: readonly Seen[]): string {
  return listOf(seen.map((x) => sayPlace(x.face)));
}

const colourOf = (c: DiscCard) => colors[c.color ?? defaultCard].word;

const over = (ws: readonly number[]) =>
  `${ws.length === 1 ? "place" : "places"} ${listOf(
    [...ws].sort((a, b) => a - b).map((w) => String(w)),
  )}`;

function sayApart(s: DiscsScene, count: number): string[] {
  const parts: string[] = [];
  if (s.cards.length === 1) {
    const card = s.cards[0]!;
    const ws = card.windows as number[];
    parts.push(
      `Beside it, ${article(colourOf(card))} round card as big as the face, with ${plural(ws.length, "round window")}; laid on the face as drawn, its ${ws.length === 1 ? "window lies" : "windows lie"} over ${over(ws)}.`,
      sayTurn(card, count, "the card"),
    );
    return parts;
  }
  const name = (c: DiscCard, i: number) =>
    c.label === undefined ? `the ${i === 0 ? "bottom" : "top"} card` : `card ${c.label}`;
  const each = s.cards.map((c, i) => {
    const ws = c.windows as number[];
    const where = c.label === undefined ? "" : `, ${i === 0 ? "at the bottom" : "on top"}`;
    return `${name(c, i)}, ${colourOf(c)}${where}, with ${plural(ws.length, "window")} over ${over(ws)}`;
  });
  parts.push(
    `Beside it, two round cards as big as the face, laid on it one on the other as drawn: ${each.join("; and ")}. A place shows only where both cards have a window over it.`,
  );
  const turning = s.cards.flatMap((c, i) =>
    c.turn
      ? [`${name(c, i)} ${plural(c.turn.steps, "place")} ${c.turn.way}${turnWords(c.turn, count)}`]
      : [],
  );
  const still = s.cards.flatMap((c, i) => (c.turn ? [] : [name(c, i)]));
  if (turning.length > 0) parts.push(`Each turn moves ${listOf(turning)}.`);
  if (still.length > 0)
    parts.push(`${capital(listOf(still))} ${still.length === 1 ? "stays" : "stay"} still.`);
  return parts;
}

function sayRing(s: DiscsScene): string[] {
  const show = showOf(s);
  const count = s.ring!.length;
  const first = s.cards[0]!;
  const seen = seenAtStart(s);
  if (first.arrows) {
    const k = first.arrows.length;
    const parts = [
      sayFace(s),
      `${capital(article(colourOf(first)))} dial in its middle has ${k === 1 ? "an arrow" : `${k} arrows`} that ${k === 1 ? "points" : "point"} at ${over(first.arrows)}, which ${shows1(k)} ${sayValues(seen)}.`,
    ];
    if (show !== "view") parts.push(sayTurn(first, count, "the dial"));
    return parts;
  }
  if (show === "apart") return [sayFace(s), ...sayApart(s, count)];
  const top = s.cards[s.cards.length - 1]!.windows as number[];
  if (show === "laid")
    return [
      sayFace(s),
      `Beside it, the same face with ${article(colourOf(first))} round card laid on it, as big as the face; through ${windowsWord(top.length)}, over ${over(top)}, ${shows1(top.length)} ${sayValues(seen)}.`,
      sayTurn(first, count, "the card"),
    ];
  const intro = `A round face of ${count} places, counted from place 1 at the top clockwise,`;
  if (s.cards.length === 1)
    return [
      `${intro} under ${article(colourOf(first))} round card as big as the face; through ${windowsWord(top.length)}, over ${over(top)}, ${shows1(top.length)} ${sayValues(seen)}.`,
    ];
  const at = seen.map((x) => x.place as number);
  const blocked = top.filter((p) => !at.includes(p));
  const through =
    at.length === 0
      ? "none of them shows the face"
      : `the ${at.length === 1 ? "window" : "windows"} over ${over(at)} ${shows1(at.length)} ${sayValues(seen)}`;
  const under =
    blocked.length === 0
      ? ""
      : `, and ${blocked.length === 1 ? "the window" : "those"} over ${over(blocked)} ${shows1(blocked.length)} the ${colourOf(first)} card under it`;
  return [
    `${intro} under two round cards as big as it, ${colourOf(first)} at the bottom and ${colourOf(s.cards[1]!)} on top; the top card has ${plural(top.length, "window")}, over ${over(top)}: ${through}${under}.`,
  ];
}

function sayBoard(s: DiscsScene): string[] {
  const card = s.cards[0]!;
  const [h, w] = card.size!;
  const seen = seenAtStart(s);
  const shape = `${article(colourOf(card))} card of ${plural(h, "row")} of ${plural(w, "cell")}`;
  const where = `its top left corner on ${sayAt(card.at!)}`;
  const through = `through ${windowsWord(seen.length)}, on ${listOf(seen.map((x) => sayAt(x.place as At)))}, ${shows1(seen.length)} ${sayValues(seen)}`;
  if (showOf(s) === "view") {
    const g = s.grid!;
    const hidden = coveredAt(s, 0);
    const under = (r: number, c: number) =>
      hidden(r, c) || seen.some((x) => byCell(x.place as At, [r, c]) === 0);
    const open = g.map((row, i) => {
      const left = row.flatMap((p, j) => (under(i + 1, j + 1) ? [] : [sayPlace(p)]));
      return `row ${i + 1}: ${left.length === 0 ? "none" : left.join(", ")}`;
    });
    return [
      `A board of ${plural(g.length, "row")} of ${plural(g[0]!.length, "cell")} under ${shape}, ${where}; ${through}. The other cells it leaves in sight show, from the top: ${open.join("; ")}.`,
    ];
  }
  const parts = [
    sayFace(s),
    `Beside it, the same board with ${shape} laid on it, ${where}; ${through}.`,
  ];
  if (card.slide) {
    const moves = slidesOf(card.slide).map((m) =>
      m.dx === 0
        ? `${plural(m.by, "row")} ${m.dy > 0 ? "down" : "up"}`
        : `${plural(m.by, "column")} ${m.dx > 0 ? "right" : "left"}`,
    );
    parts.push(`Each slide moves the card ${listOf(moves)}, as the arrows beside it show.`);
  }
  return parts;
}

export const discs: Kind = {
  kind: "discs",
  members: ["kind", "ring", "grid", "cards", "show"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    if (scene.show !== undefined) oneOf(scene.show, shows, "show", problems);
    checkFace(scene, problems);
    if (problems.length > 0) return;
    checkCards(scene, problems);
    if (problems.length > 0) return;
    const s = scene as unknown as DiscsScene;
    checkShow(s, problems);
    if (problems.length > 0) return;
    const { width } = layout(s);
    if (width > widest + 2 * margin)
      problems.push(
        `scene: the picture would be ${Math.round(width)} px wide, more than ${widest + 2 * margin}; use fewer places or columns`,
      );
  },
  draw(scene: Obj, pen: Pen) {
    const s = scene as unknown as DiscsScene;
    const { placed, width, height } = layout(s);
    for (const { block, x, y } of placed) {
      const sub = pen.sub();
      block.draw(sub);
      pen.place(sub, x, y);
      if (block.label !== undefined)
        pen.text(x, y + block.box.y1 + 8 + cardLabel / 2, block.label, { size: cardLabel });
    }
    return { width, height };
  },
  describe(scene: Obj) {
    const s = scene as unknown as DiscsScene;
    return (isRing(s) ? sayRing(s) : sayBoard(s)).join(" ");
  },
};
