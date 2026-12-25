import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, type Tongue } from "../lang.ts";
import type { Pen } from "../pen.ts";
import { isObj, list, type Obj, oneOf, only, type Problems, text } from "../read.ts";
import { adjective, colorsRu, type Gender, type Noun, noun } from "../ru.ts";
import { type ColorName, colorNames, colors, faint, ink, isColor, outline } from "../style.ts";
import { n, type P, poly } from "../svg.ts";
import { checkThing, drawThing, nounOf, type Thing, wordOf } from "../things.ts";
import { article } from "../words.ts";

/**
 * Figure: a square or round card with a pattern — its face cut into parts of
 * colours, and marks on it: dots, things, arrows, letters — and what the card
 * becomes when it is flipped over, turned and its colours switched. The
 * program works the result out itself, part by part and mark by mark, and
 * the result is again a card of the same form, so an option such as "the card
 * turned a quarter turn" is exactly that card. A card that is both flipped and
 * turned is flipped first; with `first` "turn" it is turned first, and the
 * signs over the arrow and the words go in the order of the moves. The colours
 * are switched last either way.
 */
export const cardShapes = ["square", "circle"] as const;
export type CardShape = (typeof cardShapes)[number];
export const cuts = [
  "none",
  "cross",
  "horizontal",
  "vertical",
  "diagonals",
  "diagonal",
  "anti-diagonal",
  "stripes",
  "bands",
  "grid",
] as const;
export type Cut = (typeof cuts)[number];
export const positions = [
  "top-left",
  "top",
  "top-right",
  "left",
  "centre",
  "right",
  "bottom-left",
  "bottom",
  "bottom-right",
] as const;
export type Position = (typeof positions)[number];
export const turns = [0, 90, 180, 270] as const;
export const flips = ["none", "horizontal", "vertical"] as const;
export type Flip = (typeof flips)[number];
export const shows = ["result", "both", "ask"] as const;

type Look = { at: Position; turn?: number; mirror?: boolean };
export type Mark =
  | (Look & { dot: ColorName })
  | (Look & { thing: Thing })
  | (Look & { arrow: ColorName })
  | (Look & { letter: string; color?: ColorName });
export type Card = { shape: CardShape; cut?: Cut; colors: ColorName[]; marks?: Mark[] };
/** first, "turn" alone, puts the turn before the flip of a change that has both. */
export type Change = {
  turn?: number;
  flip?: Flip;
  first?: "turn";
  swap?: [ColorName, ColorName][];
};
export type FigureScene = {
  kind: "figure";
  card: Card;
  show?: (typeof shows)[number];
} & Change;

// The parts of each cut, in the square from -1 to 1, clockwise on the screen,
// each with its name in words.
const T = { x: -1, y: -1 };
const R = { x: 1, y: -1 };
const B = { x: 1, y: 1 };
const L = { x: -1, y: 1 };
const O = { x: 0, y: 0 };
const p = (x: number, y: number): P => ({ x, y });
const third = 1 / 3;

type Piece = { name: string; points: P[] };
const pieces: Record<Cut, Piece[]> = {
  none: [{ name: "whole", points: [T, R, B, L] }],
  cross: [
    { name: "top-left quarter", points: [T, p(0, -1), O, p(-1, 0)] },
    { name: "top-right quarter", points: [p(0, -1), R, p(1, 0), O] },
    { name: "bottom-right quarter", points: [O, p(1, 0), B, p(0, 1)] },
    { name: "bottom-left quarter", points: [p(-1, 0), O, p(0, 1), L] },
  ],
  horizontal: [
    { name: "top half", points: [T, R, p(1, 0), p(-1, 0)] },
    { name: "bottom half", points: [p(-1, 0), p(1, 0), B, L] },
  ],
  vertical: [
    { name: "left half", points: [T, p(0, -1), p(0, 1), L] },
    { name: "right half", points: [p(0, -1), R, B, p(0, 1)] },
  ],
  diagonals: [
    { name: "top triangle", points: [T, R, O] },
    { name: "right triangle", points: [R, B, O] },
    { name: "bottom triangle", points: [B, L, O] },
    { name: "left triangle", points: [L, T, O] },
  ],
  diagonal: [
    { name: "top-right half", points: [T, R, B] },
    { name: "bottom-left half", points: [T, B, L] },
  ],
  "anti-diagonal": [
    { name: "top-left half", points: [T, R, L] },
    { name: "bottom-right half", points: [R, B, L] },
  ],
  stripes: [
    { name: "left stripe", points: [T, p(-third, -1), p(-third, 1), L] },
    { name: "middle stripe", points: [p(-third, -1), p(third, -1), p(third, 1), p(-third, 1)] },
    { name: "right stripe", points: [p(third, -1), R, B, p(third, 1)] },
  ],
  bands: [
    { name: "top band", points: [T, R, p(1, -third), p(-1, -third)] },
    { name: "middle band", points: [p(-1, -third), p(1, -third), p(1, third), p(-1, third)] },
    { name: "bottom band", points: [p(-1, third), p(1, third), B, L] },
  ],
  grid: [-1, 0, 1].flatMap((row) =>
    [-1, 0, 1].map((col) => {
      const x = (2 * col - 1) / 3;
      const y = (2 * row - 1) / 3;
      const rowName = ["top", "middle", "bottom"][row + 1];
      const colName = ["left", "middle", "right"][col + 1];
      return {
        name: `${rowName}-${colName} square`.replace("middle-middle", "centre"),
        points: [p(x, y), p(x + 2 / 3, y), p(x + 2 / 3, y + 2 / 3), p(x, y + 2 / 3)],
      };
    }),
  ),
};

const cutWords: Record<Cut, string> = {
  none: "",
  cross: "cut into four quarters by a line down and a line across",
  horizontal: "cut across the middle into a top half and a bottom half",
  vertical: "cut down the middle into a left half and a right half",
  diagonals: "cut along both diagonals into four triangles",
  diagonal: "cut along the diagonal from the top-left corner to the bottom-right corner",
  "anti-diagonal": "cut along the diagonal from the top-right corner to the bottom-left corner",
  stripes: "cut into three stripes from top to bottom",
  bands: "cut into three bands from side to side",
  grid: "cut into nine squares, three rows of three",
};

function centroid(points: P[]): P {
  return {
    x: points.reduce((s, q) => s + q.x, 0) / points.length,
    y: points.reduce((s, q) => s + q.y, 0) / points.length,
  };
}

// The moves. Each maps a point of the card to where it goes; a quarter turn
// swaps the coordinates, so every move is exact.
type Move = (q: P) => P;
const quarter: Move = (q) => ({ x: -q.y, y: q.x });
const mirrorH: Move = (q) => ({ x: -q.x, y: q.y });
const mirrorV: Move = (q) => ({ x: q.x, y: -q.y });

const near = (a: P, b: P) => Math.abs(a.x - b.x) < 1e-9 && Math.abs(a.y - b.y) < 1e-9;

/** moveCut finds the cut a move makes of a cut, and where each part goes. */
function moveCut(cut: Cut, move: Move): { cut: Cut; to: number[] } {
  const from = pieces[cut].map((piece) => move(centroid(piece.points)));
  for (const other of cuts) {
    const at = pieces[other].map((piece) => centroid(piece.points));
    if (at.length !== from.length) continue;
    const to = from.map((c) => at.findIndex((a) => near(a, c)));
    if (to.every((i) => i >= 0)) return { cut: other, to };
  }
  throw new Error(`no cut is ${cut} moved`);
}

const grid3 = (cut: Cut) => ({
  x: cut === "grid" || cut === "stripes" ? 2 / 3 : 0.5,
  y: cut === "grid" || cut === "bands" ? 2 / 3 : 0.5,
});

function positionPoint(at: Position): P {
  const i = positions.indexOf(at);
  return { x: (i % 3) - 1, y: Math.floor(i / 3) - 1 };
}

function pointPosition(q: P): Position {
  return positions[(Math.round(q.y) + 1) * 3 + Math.round(q.x) + 1]!;
}

const swapThing = (thing: Thing, c: (x: ColorName) => ColorName): Thing => {
  if (typeof thing === "string") return thing;
  if ("ball" in thing) return { ...thing, ball: c(thing.ball) };
  if ("shape" in thing) return { ...thing, color: c(thing.color) };
  if ("card" in thing && thing.color) return { ...thing, color: c(thing.color) };
  return thing;
};

/** look writes a mark's turn and mirror the short way: none when it is upright. */
function look<M extends Mark>(mark: M, turn: number, mirror: boolean): M {
  const out = { ...mark };
  delete out.turn;
  delete out.mirror;
  if ("dot" in out) return out;
  const t = ((turn % 360) + 360) % 360;
  // An arrow is its own mirror image.
  const m = mirror && !("arrow" in out);
  if (t !== 0) out.turn = t;
  if (m) out.mirror = true;
  return out;
}

/** moveCard moves a card: a quarter turn clockwise, or a flip. */
function moveCard(card: Card, how: "quarter" | "horizontal" | "vertical"): Card {
  const move = how === "quarter" ? quarter : how === "horizontal" ? mirrorH : mirrorV;
  const cut = card.cut ?? "none";
  const moved = moveCut(cut, move);
  const colors_: ColorName[] = [...card.colors];
  moved.to.forEach((j, i) => {
    colors_[j] = card.colors[i]!;
  });
  const out: Card = { ...card, colors: colors_ };
  if (card.cut !== undefined) out.cut = moved.cut;
  if (card.marks) {
    out.marks = card.marks.map((m) => {
      const turn = m.turn ?? 0;
      const mirror = m.mirror === true;
      const at = pointPosition(move(positionPoint(m.at)));
      // A flip mirrors a mark and turns it the other way: H·R(t) = R(−t)·H,
      // and a flip upside down is a flip across followed by a half turn.
      const next =
        how === "quarter"
          ? look(m, turn + 90, mirror)
          : how === "horizontal"
            ? look(m, -turn, !mirror)
            : look(m, 180 - turn, !mirror);
      return { ...next, at };
    });
  }
  return out;
}

/**
 * change works out what a card becomes: flipped, then turned — or turned, then flipped, with first
 * "turn" —, then its colours switched.
 */
export function change(card: Card, how: Change): Card {
  // A card is JSON data, so a copy through JSON needs no structuredClone, which only a host
  // — a browser or Node — gives.
  let out: Card = JSON.parse(JSON.stringify(card)) as Card;
  const flip = () => {
    if (how.flip && how.flip !== "none") out = moveCard(out, how.flip);
  };
  if (how.first !== "turn") flip();
  for (let t = 0; t < (how.turn ?? 0); t += 90) out = moveCard(out, "quarter");
  if (how.first === "turn") flip();
  if (how.swap && how.swap.length > 0) {
    const pairs = how.swap;
    const c = (x: ColorName): ColorName => {
      for (const [a, b] of pairs) {
        if (x === a) return b;
        if (x === b) return a;
      }
      return x;
    };
    out.colors = out.colors.map(c);
    if (out.marks)
      out.marks = out.marks.map((m) => {
        if ("dot" in m) return { ...m, dot: c(m.dot) };
        if ("arrow" in m) return { ...m, arrow: c(m.arrow) };
        if ("letter" in m) return m.color ? { ...m, color: c(m.color) } : m;
        return { ...m, thing: swapThing(m.thing, c) };
      });
  }
  return out;
}

// Drawing.

/** inDisc is the outline of a convex part of the square cut out of the round card. */
function inDisc(points: P[]): [P, P][] {
  // The outer edges of the square go out past the circle, so that only the
  // cuts cross it.
  const out = points.map((q) => ({
    x: Math.abs(q.x) === 1 ? 2 * q.x : q.x,
    y: Math.abs(q.y) === 1 ? 2 * q.y : q.y,
  }));
  const segments: [P, P][] = [];
  for (let i = 0; i < out.length; i++) {
    const a = out[i]!;
    const b = out[(i + 1) % out.length]!;
    const d = { x: b.x - a.x, y: b.y - a.y };
    const qa = d.x * d.x + d.y * d.y;
    const qb = 2 * (a.x * d.x + a.y * d.y);
    const qc = a.x * a.x + a.y * a.y - 1;
    const disc = qb * qb - 4 * qa * qc;
    if (disc <= 0) continue;
    const t0 = Math.max(0, (-qb - Math.sqrt(disc)) / (2 * qa));
    const t1 = Math.min(1, (-qb + Math.sqrt(disc)) / (2 * qa));
    if (t1 - t0 < 1e-9) continue;
    segments.push([
      { x: a.x + t0 * d.x, y: a.y + t0 * d.y },
      { x: a.x + t1 * d.x, y: a.y + t1 * d.y },
    ]);
  }
  return segments;
}

function piecePath(shape: CardShape, piece: P[], c: P, h: number): string {
  const at = (q: P): P => ({ x: c.x + q.x * h, y: c.y + q.y * h });
  if (shape === "square") return poly(piece.map(at));
  const segments = inDisc(piece);
  if (segments.length === 0) return circlePath(c, h);
  let d = "";
  let last: P | undefined;
  const arc = (from: P, to: P) => {
    const a0 = Math.atan2(from.y, from.x);
    const a1 = Math.atan2(to.y, to.x);
    const sweep = (((a1 - a0) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    const q = at(to);
    return `A${n(h)} ${n(h)} 0 ${sweep > Math.PI ? 1 : 0} 1 ${n(q.x)} ${n(q.y)}`;
  };
  for (const [a, b] of segments) {
    if (!last) d += `M${n(at(a).x)} ${n(at(a).y)}`;
    else if (!near(last, a)) d += arc(last, a);
    d += `L${n(at(b).x)} ${n(at(b).y)}`;
    last = b;
  }
  const first = segments[0]![0];
  if (last && !near(last, first)) d += arc(last, first);
  return `${d}Z`;
}

function circlePath(c: P, r: number): string {
  return `M${n(c.x - r)} ${n(c.y)}a${n(r)} ${n(r)} 0 1 0 ${n(2 * r)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-2 * r)} 0Z`;
}

function outlinePath(shape: CardShape, c: P, h: number): string {
  return shape === "square"
    ? poly([
        { x: c.x - h, y: c.y - h },
        { x: c.x + h, y: c.y - h },
        { x: c.x + h, y: c.y + h },
        { x: c.x - h, y: c.y + h },
      ])
    : circlePath(c, h);
}

function drawMark(pen: Pen, mark: Mark, cut: Cut, c: P, h: number): void {
  const g = grid3(cut);
  const q = positionPoint(mark.at);
  const x = c.x + q.x * g.x * h;
  const y = c.y + q.y * g.y * h;
  if ("dot" in mark) {
    pen.el("circle", {
      cx: x,
      cy: y,
      r: h * 0.13,
      fill: colors[mark.dot].fill,
      stroke: ink,
      "stroke-width": 2,
    });
    return;
  }
  const turn = mark.turn ?? 0;
  const parts: string[] = [];
  if (turn !== 0) parts.push(`rotate(${turn} ${n(x)} ${n(y)})`);
  if (mark.mirror) parts.push(`translate(${n(2 * x)} 0) scale(-1 1)`);
  if (parts.length > 0) pen.add(`<g transform="${parts.join(" ")}">`);
  if ("thing" in mark) drawThing(pen, mark.thing, x, y, h * 0.56);
  else if ("arrow" in mark) {
    const s = h * 0.5;
    pen.el("path", {
      d: poly([
        { x, y: y - s / 2 },
        { x: x + s * 0.34, y: y - s * 0.05 },
        { x: x + s * 0.12, y: y - s * 0.05 },
        { x: x + s * 0.12, y: y + s / 2 },
        { x: x - s * 0.12, y: y + s / 2 },
        { x: x - s * 0.12, y: y - s * 0.05 },
        { x: x - s * 0.34, y: y - s * 0.05 },
      ]),
      fill: colors[mark.arrow].fill,
      stroke: ink,
      "stroke-width": 2,
      "stroke-linejoin": "round",
    });
  } else
    pen.text(x, y, mark.letter, {
      size: h * 0.56,
      weight: 800,
      fill: mark.color ? colors[mark.color].fill : ink,
    });
  if (parts.length > 0) pen.add("</g>");
}

/** drawCard draws a card centred at c, h its half width. */
export function drawCard(pen: Pen, card: Card, c: P, h: number): void {
  const cut = card.cut ?? "none";
  pieces[cut].forEach((piece, i) => {
    pen.el("path", {
      d: piecePath(card.shape, piece.points, c, h),
      fill: colors[card.colors[i]!].fill,
      stroke: ink,
      "stroke-width": 1.5,
      "stroke-linejoin": "round",
    });
  });
  for (const mark of card.marks ?? []) drawMark(pen, mark, cut, c, h);
  pen.el("path", {
    d: outlinePath(card.shape, c, h),
    fill: "none",
    stroke: ink,
    "stroke-width": outline,
    "stroke-linejoin": "round",
  });
}

/**
 * liftOf is how much higher the top sign of a flip and a turn stands where the two would touch: a
 * flip from top to bottom, taller than the others, or a turn over a flip's sign, for the arrow of
 * a half turn ends below its circle.
 */
const liftOf = (how: Change): number =>
  how.turn && (how.flip === "vertical" || how.first === "turn") ? 8 : 0;

/** drawMove draws the arrow from a card to what it becomes, with a sign for each move above it. */
function drawMove(pen: Pen, how: Change, x: number, mid: number, w: number): void {
  const a = { x: x + 10, y: mid + 22 };
  const b = { x: x + w - 10, y: mid + 22 };
  pen.el("path", {
    d: poly([
      { x: a.x, y: a.y - 5 },
      { x: b.x - 18, y: a.y - 5 },
      { x: b.x - 18, y: a.y - 13 },
      { x: b.x, y: a.y },
      { x: b.x - 18, y: a.y + 13 },
      { x: b.x - 18, y: a.y + 5 },
      { x: a.x, y: a.y + 5 },
    ]),
    fill: colors.gray.fill,
    stroke: ink,
    "stroke-width": 2,
    "stroke-linejoin": "round",
  });
  const signs: ((cx: number, cy: number) => void)[] = [];
  const flip = how.flip ?? "none";
  if (flip !== "none")
    signs.push((cx, cy) => {
      const across = flip === "horizontal";
      pen.el("path", {
        d: across ? `M${cx} ${cy - 15}V${cy + 15}` : `M${cx - 15} ${cy}H${cx + 15}`,
        stroke: ink,
        "stroke-width": 2,
        "stroke-dasharray": "4 3",
      });
      const head = (tx: number, ty: number, dx: number, dy: number) =>
        poly([
          { x: tx, y: ty },
          { x: tx - dx * 7 - dy * 5, y: ty - dy * 7 - dx * 5 },
          { x: tx - dx * 7 + dy * 5, y: ty - dy * 7 + dx * 5 },
        ]);
      const d = across
        ? `M${cx - 16} ${cy}H${cx + 16}${head(cx + 18, cy, 1, 0)}${head(cx - 18, cy, -1, 0)}`
        : `M${cx} ${cy - 16}V${cy + 16}${head(cx, cy + 18, 0, 1)}${head(cx, cy - 18, 0, -1)}`;
      pen.el("path", {
        d,
        stroke: ink,
        "stroke-width": 2.5,
        fill: ink,
        "stroke-linejoin": "round",
      });
    });
  const turn = how.turn ?? 0;
  if (turn !== 0)
    signs.push((cx, cy) => {
      drawTurn(pen, { x: cx, y: cy }, 15, turn);
    });
  if (how.first === "turn") signs.reverse();
  for (const [c1, c2] of how.swap ?? [])
    signs.push((cx, cy) => {
      for (const [dx, color] of [
        [-20, c1],
        [20, c2],
      ] as const)
        pen.el("circle", {
          cx: cx + dx,
          cy,
          r: 9,
          fill: colors[color].fill,
          stroke: ink,
          "stroke-width": 2,
        });
      pen.el("path", {
        d: `M${cx - 7} ${cy - 3}H${cx + 7}M${cx + 3} ${cy - 7}L${cx + 7} ${cy - 3}M${cx - 7} ${cy + 3}H${cx + 7}M${cx - 3} ${cy + 7}L${cx - 7} ${cy + 3}`,
        stroke: ink,
        "stroke-width": 2,
        fill: "none",
        "stroke-linecap": "round",
      });
    });
  signs.forEach((sign, i) => {
    sign(x + w / 2, mid - 10 - (signs.length - 1 - i) * 34 - (i === 0 ? liftOf(how) : 0));
  });
}

// Words.

function lookWords(mark: Mark): string {
  const turn = mark.turn ?? 0;
  const turned =
    turn === 90
      ? "turned a quarter turn clockwise"
      : turn === 180
        ? "turned upside down"
        : turn === 270
          ? "turned a quarter turn anticlockwise"
          : "";
  if (mark.mirror) return turned ? `, mirrored, then ${turned}` : ", mirrored";
  return turned ? `, ${turned}` : "";
}

const placeWords = (at: Position) => (at === "centre" ? "in the centre" : `at the ${at}`);
const directions = ["up", "right", "down", "left"];

function markWords(mark: Mark): string {
  if ("dot" in mark) return `${article(colors[mark.dot].word)} dot ${placeWords(mark.at)}`;
  if ("arrow" in mark)
    return `${article(colors[mark.arrow].word)} arrow ${placeWords(mark.at)} pointing ${directions[(mark.turn ?? 0) / 90]}`;
  if ("letter" in mark)
    return `the ${mark.color ? `${colors[mark.color].word} ` : ""}letter ${mark.letter} ${placeWords(mark.at)}${lookWords(mark)}`;
  const word = wordOf(mark.thing);
  return `${article(word)} ${placeWords(mark.at)}${lookWords(mark)}`;
}

/** sayCard says a card in words. */
export function sayCard(card: Card): string {
  const cut = card.cut ?? "none";
  const shape = card.shape === "square" ? "square card" : "round card";
  let words: string;
  if (cut === "none") words = article(`${colors[card.colors[0]!].word} ${shape}`);
  else {
    const named = pieces[cut]
      .map((piece, i) => `the ${piece.name} is ${colors[card.colors[i]!].word}`)
      .join(", ");
    words = `a ${shape} ${cutWords[cut]}: ${named}`;
  }
  const marks = card.marks ?? [];
  if (marks.length > 0) words += `; on it ${marks.map(markWords).join(", ")}`;
  return words;
}

function changeWords(how: Change): string {
  const steps: string[] = [];
  if (how.flip === "horizontal") steps.push("flipped over from left to right, as in a mirror");
  if (how.flip === "vertical") steps.push("flipped over from top to bottom, as in a mirror");
  if (how.turn === 90) steps.push("turned a quarter turn clockwise");
  if (how.turn === 180) steps.push("turned a half turn");
  if (how.turn === 270) steps.push("turned a quarter turn anticlockwise");
  if (how.first === "turn") steps.reverse();
  for (const [a, b] of how.swap ?? [])
    steps.push(`its ${colors[a].word} and ${colors[b].word} switched`);
  return steps.join(", then ");
}

// Words in Russian.

/** The parts of each cut in Russian, in the order of pieces, with the gender a colour takes beside them. */
const piecesRu: Record<Cut, { name: string; g: Gender }[]> = {
  none: [{ name: "карточка", g: "f" }],
  cross: ["левая верхняя", "правая верхняя", "правая нижняя", "левая нижняя"].map((x) => ({
    name: `${x} четверть`,
    g: "f",
  })),
  horizontal: [
    { name: "верхняя половина", g: "f" },
    { name: "нижняя половина", g: "f" },
  ],
  vertical: [
    { name: "левая половина", g: "f" },
    { name: "правая половина", g: "f" },
  ],
  diagonals: ["верхний", "правый", "нижний", "левый"].map((x) => ({
    name: `${x} треугольник`,
    g: "m",
  })),
  diagonal: [
    { name: "правая верхняя половина", g: "f" },
    { name: "левая нижняя половина", g: "f" },
  ],
  "anti-diagonal": [
    { name: "левая верхняя половина", g: "f" },
    { name: "правая нижняя половина", g: "f" },
  ],
  stripes: ["левая", "средняя", "правая"].map((x) => ({ name: `${x} полоса`, g: "f" })),
  bands: ["верхняя", "средняя", "нижняя"].map((x) => ({ name: `${x} полоса`, g: "f" })),
  grid: [
    "левая верхняя",
    "верхняя средняя",
    "правая верхняя",
    "левая средняя",
    "центральная",
    "правая средняя",
    "левая нижняя",
    "нижняя средняя",
    "правая нижняя",
  ].map((x) => ({ name: `${x} клетка`, g: "f" })),
};

const cutRu: Record<Cut, string> = {
  none: "",
  cross: "разделённая вертикальной и горизонтальной линиями на четыре четверти",
  horizontal: "разделённая горизонтальной линией на верхнюю и нижнюю половины",
  vertical: "разделённая вертикальной линией на левую и правую половины",
  diagonals: "разделённая обеими диагоналями на четыре треугольника",
  diagonal: "разделённая диагональю из левого верхнего угла в правый нижний",
  "anti-diagonal": "разделённая диагональю из правого верхнего угла в левый нижний",
  stripes: "разделённая на три вертикальные полосы",
  bands: "разделённая на три горизонтальные полосы",
  grid: "разделённая на девять клеток, три ряда по три",
};

const placeRu: Record<Position, string> = {
  "top-left": "в левом верхнем углу",
  top: "сверху",
  "top-right": "в правом верхнем углу",
  left: "слева",
  centre: "в центре",
  right: "справа",
  "bottom-left": "в левом нижнем углу",
  bottom: "снизу",
  "bottom-right": "в правом нижнем углу",
};
const directionsRu = ["вверх", "вправо", "вниз", "влево"];
const dot = noun("f", "точка", "точки", "точек", "точки");
const arrow = noun("f", "стрелка", "стрелки", "стрелок", "стрелки");
const letter = noun("f", "буква", "буквы", "букв", "буквы");
const turned = adjective("повёрнутый");
const upturned = adjective("перевёрнутый");
const mirrored = adjective("отражённый");

/** turnRu says a turn of 90, 180 or 270 as a change of the whole: "поворачивают на четверть оборота по часовой стрелке". */
export function turnRu(turn: number): string {
  if (turn === 90) return "поворачивают на четверть оборота по часовой стрелке";
  return turn === 180
    ? "поворачивают на пол-оборота"
    : "поворачивают на четверть оборота против часовой стрелки";
}

/** lookRu says how a mark lies, its words agreeing with the mark's noun. */
function lookRu(mark: Mark, of: Noun): string {
  const turn = mark.turn ?? 0;
  const way =
    turn === 90
      ? `${turned[of.g]} на четверть оборота по часовой стрелке`
      : turn === 180
        ? `${upturned[of.g]} вверх ногами`
        : turn === 270
          ? `${turned[of.g]} на четверть оборота против часовой стрелки`
          : "";
  if (mark.mirror)
    return way ? `, ${mirrored[of.g]} зеркально, затем ${way}` : `, ${mirrored[of.g]} зеркально`;
  return way ? `, ${way}` : "";
}

function markRu(mark: Mark): string {
  const at = placeRu[mark.at];
  if ("dot" in mark) return `${colorsRu[mark.dot].f} ${dot.one} ${at}`;
  if ("arrow" in mark)
    return `${colorsRu[mark.arrow].f} ${arrow.one} ${at}, направленная ${directionsRu[(mark.turn ?? 0) / 90]}`;
  if ("letter" in mark)
    return `${mark.color ? `${colorsRu[mark.color].f} ` : ""}${letter.one} ${mark.letter} ${at}${lookRu(mark, letter)}`;
  const word = nounOf(mark.thing);
  return `${word.one} ${at}${lookRu(mark, word)}`;
}

/** sayCardRu says a card in Russian words. */
export function sayCardRu(card: Card): string {
  const cut = card.cut ?? "none";
  const shape = card.shape === "square" ? "квадратная карточка" : "круглая карточка";
  let words: string;
  if (cut === "none") words = `${colorsRu[card.colors[0]!].f} ${shape}`;
  else {
    const named = piecesRu[cut]
      .map((piece, i) => `${piece.name} ${colorsRu[card.colors[i]!][piece.g]}`)
      .join(", ");
    words = `${shape}, ${cutRu[cut]}: ${named}`;
  }
  const marks = card.marks ?? [];
  if (marks.length > 0) words += `; на ней ${marks.map(markRu).join(", ")}`;
  return words;
}

/**
 * changeRu says what is done to the card, the card named once before it: "карточку поворачивают …,
 * затем меняют местами её красный и синий цвета", or "у карточки меняют местами …" when only its
 * colours are switched.
 */
function changeRu(how: Change): string {
  const steps: string[] = [];
  if (how.flip === "horizontal") steps.push("переворачивают слева направо, как в зеркале");
  if (how.flip === "vertical") steps.push("переворачивают сверху вниз, как в зеркале");
  if (how.turn) steps.push(turnRu(how.turn));
  if (how.first === "turn") steps.reverse();
  const moved = steps.length > 0;
  for (const [a, b] of how.swap ?? [])
    steps.push(`меняют местами ${moved ? "её " : ""}${colorsRu[a].m} и ${colorsRu[b].m} цвета`);
  return `${moved ? "карточку" : "у карточки"} ${steps.join(", затем ")}`;
}

function describeRu(typed: FigureScene): string {
  const show = typed.show ?? "result";
  const result = change(typed.card, typed);
  if (show === "result") return `${cap(sayCardRu(result))}.`;
  const first = `Слева ${sayCardRu(typed.card)}. Стрелка показывает, что ${changeRu(typed)}.`;
  if (show === "ask") return `${first} Справа знак вопроса: какой станет карточка?`;
  return `${first} Справа — что получится: ${sayCardRu(result)}.`;
}

const cap = (s: string) => `${s[0]!.toUpperCase()}${s.slice(1)}`;

function checkCard(card: unknown, problems: Problems): void {
  if (!isObj(card)) {
    problems.push("card: must be a card with a shape and colours");
    return;
  }
  only(card, ["shape", "cut", "colors", "marks"], "card", problems);
  const shape = oneOf(card.shape, cardShapes, "card.shape", problems);
  const cut = card.cut === undefined ? "none" : oneOf(card.cut, cuts, "card.cut", problems);
  if (cut === "grid" && shape === "circle")
    problems.push("card.cut: a round card is not cut into a grid");
  const want = pieces[cut].length;
  const list_ = list(card.colors, "card.colors", problems, want, want);
  if (list_.length !== want)
    problems.push(
      `card.colors: a card cut "${cut}" has ${want} part${want === 1 ? "" : "s"}: ${pieces[cut].map((x) => x.name).join(", ")}`,
    );
  list_.forEach((c, i) => {
    if (!isColor(c)) problems.push(`card.colors[${i}]: must be a colour: ${colorNames.join(", ")}`);
  });
  if (card.marks === undefined) return;
  const seen = new Set<unknown>();
  list(card.marks, "card.marks", problems, 1, 9).forEach((m, i) => {
    const path = `card.marks[${i}]`;
    if (!isObj(m)) {
      problems.push(`${path}: must be a dot, a thing, an arrow or a letter, at a place`);
      return;
    }
    const at = oneOf(m.at, positions, `${path}.at`, problems);
    if (positions.includes(m.at as Position)) {
      if (seen.has(at)) problems.push(`${path}.at: another mark is ${placeWords(at)} already`);
      seen.add(at);
    }
    const look_ = ["at", "turn", "mirror"];
    if ("dot" in m) {
      only(m, ["at", "dot"], path, problems);
      if (!isColor(m.dot)) problems.push(`${path}.dot: must be a colour`);
    } else if ("arrow" in m) {
      only(m, ["at", "arrow", "turn"], path, problems);
      if (!isColor(m.arrow)) problems.push(`${path}.arrow: must be a colour`);
    } else if ("letter" in m) {
      only(m, [...look_, "letter", "color"], path, problems);
      text(m.letter, `${path}.letter`, problems, 2);
      if (m.color !== undefined && !isColor(m.color))
        problems.push(`${path}.color: must be a colour`);
    } else if ("thing" in m) {
      only(m, [...look_, "thing"], path, problems);
      checkThing(m.thing, `${path}.thing`, problems);
      if (isObj(m.thing) && ("ask" in m.thing || "empty" in m.thing))
        problems.push(`${path}.thing: a mark is something on the card, not ask or empty`);
    } else problems.push(`${path}: must be a dot, a thing, an arrow or a letter`);
    if (m.turn !== undefined && !(turns as readonly unknown[]).includes(m.turn))
      problems.push(`${path}.turn: must be one of ${turns.join(", ")}`);
    if (m.mirror !== undefined && typeof m.mirror !== "boolean")
      problems.push(`${path}.mirror: must be true or false`);
  });
}

/**
 * drawTurn draws a turn as a child reads it, with no number of degrees: a faint circle, the
 * part of it the turn sweeps shaded from the top, a quarter or a half, and an arrow along that
 * part, clockwise, or back a quarter for a turn of 270.
 */
export function drawTurn(pen: Pen, c: P, r: number, turn: number, className?: string): void {
  const back = turn === 270;
  const sweep = back ? 90 : turn;
  const dir = back ? -1 : 1;
  const top = { x: c.x, y: c.y - r };
  const e = ((-90 + dir * sweep) * Math.PI) / 180;
  const end = { x: c.x + r * Math.cos(e), y: c.y + r * Math.sin(e) };
  const large = sweep > 180 ? 1 : 0;
  const sweepFlag = back ? 0 : 1;
  pen.el("circle", { cx: c.x, cy: c.y, r, fill: "none", stroke: faint, "stroke-width": 2 });
  pen.el("path", {
    d: `M${n(c.x)} ${n(c.y)}L${n(top.x)} ${n(top.y)}A${r} ${r} 0 ${large} ${sweepFlag} ${n(end.x)} ${n(end.y)}Z`,
    fill: faint,
  });
  pen.el("path", {
    class: className,
    d: `M${n(top.x)} ${n(top.y)}A${r} ${r} 0 ${large} ${sweepFlag} ${n(end.x)} ${n(end.y)}`,
    fill: "none",
    stroke: ink,
    "stroke-width": 2.5,
  });
  // The head points along the circle, the way of the turn, at the arc's end.
  const t = { x: -Math.sin(e) * dir, y: Math.cos(e) * dir };
  const across = { x: -t.y, y: t.x };
  pen.el("path", {
    d: poly([
      { x: end.x + t.x * 7, y: end.y + t.y * 7 },
      { x: end.x - t.x * 2 + across.x * 6, y: end.y - t.y * 2 + across.y * 6 },
      { x: end.x - t.x * 2 - across.x * 6, y: end.y - t.y * 2 - across.y * 6 },
    ]),
    fill: ink,
    stroke: ink,
    "stroke-width": 1.5,
    "stroke-linejoin": "round",
  });
}

export const figure: Kind = {
  kind: "figure",
  members: ["kind", "card", "turn", "flip", "first", "swap", "show"],
  languages: ["en", "ru"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    checkCard(scene.card, problems);
    if (scene.turn !== undefined && !(turns as readonly unknown[]).includes(scene.turn))
      problems.push(`turn: must be one of ${turns.join(", ")}, clockwise`);
    if (scene.flip !== undefined) oneOf(scene.flip, flips, "flip", problems);
    if (scene.first !== undefined) {
      if (scene.first !== "turn")
        problems.push('first: must be "turn", or left out for a card flipped first');
      else if (!scene.turn || (scene.flip ?? "none") === "none")
        problems.push("first: says which of two moves comes first; give both a flip and a turn");
    }
    if (scene.swap !== undefined) {
      const used = new Set<unknown>();
      list(scene.swap, "swap", problems, 1, 3).forEach((pair, i) => {
        const pairList = list(pair, `swap[${i}]`, problems, 2, 2);
        pairList.forEach((c, j) => {
          if (!isColor(c)) problems.push(`swap[${i}][${j}]: must be a colour`);
          else if (used.has(c)) problems.push(`swap[${i}][${j}]: ${c} is switched already`);
          used.add(c);
        });
      });
    }
    if (scene.show !== undefined) {
      oneOf(scene.show, shows, "show", problems);
      const moves =
        (scene.turn !== undefined && scene.turn !== 0) ||
        (scene.flip !== undefined && scene.flip !== "none") ||
        scene.swap !== undefined;
      if (scene.show !== "result" && !moves)
        problems.push(`show: "${String(scene.show)}" shows a move; give a turn, a flip or a swap`);
    }
  },
  draw(scene: Obj, pen: Pen) {
    const typed = scene as unknown as FigureScene;
    const show = typed.show ?? "result";
    if (show === "result") {
      const h = 84;
      drawCard(pen, change(typed.card, typed), { x: margin + h, y: margin + h }, h);
      return { width: 2 * h + 2 * margin, height: 2 * h + 2 * margin };
    }
    const h = 72;
    const signs =
      (typed.flip && typed.flip !== "none" ? 1 : 0) +
      (typed.turn ? 1 : 0) +
      (typed.swap?.length ?? 0);
    // The signs stand one over another above the arrow: the highest needs room above the cards.
    const top = margin + Math.max(0, 32 + (signs - 1) * 34 + liftOf(typed) - h);
    const mid = top + h;
    const w = 130;
    drawCard(pen, typed.card, { x: margin + h, y: mid }, h);
    drawMove(pen, typed, margin + 2 * h + 8, mid, w);
    const right = { x: margin + 2 * h + 16 + w + h, y: mid };
    if (show === "both") drawCard(pen, change(typed.card, typed), right, h);
    else {
      pen.el("path", {
        d: outlinePath(typed.card.shape, right, h),
        fill: "#ffffff",
        stroke: ink,
        "stroke-width": outline,
        "stroke-dasharray": "7 6",
      });
      pen.text(right.x, right.y, "?", { size: 64 });
    }
    return { width: right.x + h + margin, height: mid + h + margin };
  },
  describe(scene: Obj, tongue: Tongue = english) {
    const typed = scene as unknown as FigureScene;
    if (tongue.lang === "ru") return describeRu(typed);
    const show = typed.show ?? "result";
    const result = change(typed.card, typed);
    if (show === "result") return `${cap(sayCard(result))}.`;
    const first = `On the left, ${sayCard(typed.card)}. An arrow shows that it is ${changeWords(typed)}.`;
    if (show === "ask")
      return `${first} On the right, a question mark: what does the card look like then?`;
    return `${first} On the right, what it becomes: ${sayCard(result)}.`;
  },
};
