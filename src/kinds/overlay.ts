import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, type Tongue } from "../lang.ts";
import type { Pen } from "../pen.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems, text } from "../read.ts";
import { adjective, colorsRu, counted, described, type Gender, noun } from "../ru.ts";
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
import { n, type P, poly } from "../svg.ts";
import { drawThing } from "../things.ts";
import { article } from "../words.ts";
import { drawTurn, turnRu } from "./figure.ts";
import {
  type Atom,
  andThen,
  atomsOf,
  cellWords,
  identity,
  key,
  loopsOf,
  type Mat,
  mapAtom,
  type Part,
  partRu,
  parts,
  placeRu,
  turnMat,
  turnOf,
  ways,
  waysRu,
} from "./fold-parts.ts";

/**
 * Overlay: two to four transparent cards of the same grid of squares, side by
 * side, each with marks in its squares — a square or a part of one filled
 * with a colour, or a shape in the middle of a square — and each maybe flipped
 * over or turned before it is laid on the ones before it, as a sign under it
 * shows. The picture may end with what is seen through the cards laid
 * together, worked out by the program part by part, or with a "?"; or it may
 * show that view alone, as an option of a choice. The marks are opaque: where
 * two lie on each other, the one on the upper card is seen, and the first
 * card lies at the bottom.
 *
 * A place is [row, column], counted from 1 at the top left of a card as it is
 * drawn. A filled part is "whole" (the default), "nw", "ne", "se", "sw" — the
 * half at that corner of the square cut along a diagonal — or "top", "right",
 * "bottom", "left", the quarter between that side and the centre.
 */
export const markShapes = [
  "circle",
  "triangle",
  "star",
  "heart",
  "diamond",
  "moon",
  "cross",
] as const;
export type MarkShape = (typeof markShapes)[number];
export const flips = ["none", "horizontal", "vertical"] as const;
export type Flip = (typeof flips)[number];
export const turns = [0, 90, 180, 270] as const;
export const shows = ["ask", "result", "cards", "together"] as const;
export type Show = (typeof shows)[number];

export type Mark =
  | { at: [number, number]; part?: Part; color?: ColorName }
  | { at: [number, number]; shape: MarkShape; color?: ColorName; turn?: number };
export type Card = { marks: Mark[]; turn?: number; flip?: Flip; label?: string };
export type OverlayScene = {
  kind: "overlay";
  rows: number;
  cols: number;
  cards: Card[];
  show?: Show;
};

const most = { side: 6, cards: 4, marks: 36 };
const biggest = 44;
const smallest = 20;
const room = 640 - 2 * margin - 2 * outline;
const join = 44;
const labelRow = 28;
const signRow = 46;

/** The way each shape points upright, as an index of ways; none for one that looks the same turned. */
const shapeWay: Record<MarkShape, number | undefined> = {
  circle: undefined,
  diamond: undefined,
  cross: undefined,
  triangle: 0,
  star: 0,
  heart: 2,
  moon: 1,
};

function isShape(mark: Mark): mark is Extract<Mark, { shape: MarkShape }> {
  return "shape" in mark;
}

/** moveOf is the map that lays a card down: its flip first, then its turn. */
function moveOf(card: Card, rows: number, cols: number): Mat {
  const flip = card.flip ?? "none";
  let m: Mat = identity;
  if (flip === "horizontal") m = [-1, 0, 0, 1, cols, 0];
  if (flip === "vertical") m = [1, 0, 0, -1, 0, rows];
  const turn = card.turn ?? 0;
  if (turn === 90) m = andThen(m, [0, 1, -1, 0, rows, 0]);
  if (turn === 180) m = andThen(m, [-1, 0, 0, -1, cols, rows]);
  if (turn === 270) m = andThen(m, [0, -1, 1, 0, 0, cols]);
  return m;
}

/**
 * Laid is what a card holds, as laid down: the colour of each atom, by its key, and the shape in
 * each square, by "row,column" from 0; mark is the index of the mark on its card that put it there.
 */
export type Laid = {
  fills: Map<number, { color: ColorName; atom: Atom; mark: number }>;
  shapes: Map<string, { shape: MarkShape; color: ColorName; turn: number; mark: number }>;
};

function lay(card: Card, m: Mat): Laid {
  const fills: Laid["fills"] = new Map();
  const shapes: Laid["shapes"] = new Map();
  card.marks.forEach((mark, i) => {
    const r = mark.at[0] - 1;
    const c = mark.at[1] - 1;
    if (isShape(mark)) {
      const to = mapAtom({ r, c, q: 0 }, m);
      const way = shapeWay[mark.shape];
      const pose = andThen(turnMat(mark.turn ?? 0), [m[0], m[1], m[2], m[3], 0, 0]);
      shapes.set(`${to.r},${to.c}`, {
        shape: mark.shape,
        color: mark.color ?? "black",
        turn: way === undefined ? 0 : turnOf(pose, way),
        mark: i,
      });
      return;
    }
    for (const a of atomsOf(r, c, mark.part ?? "whole")) {
      const to = mapAtom(a, m);
      fills.set(key(to), { color: mark.color ?? "black", atom: to, mark: i });
    }
  });
  return { fills, shapes };
}

/**
 * together lays every card of a checked scene on the ones before it, each flipped and turned as
 * it says unless moved is false, and gives what is seen, as the kind draws and words the view.
 */
export function together(scene: OverlayScene, moved = true): Laid {
  const out: Laid = { fills: new Map(), shapes: new Map() };
  for (const card of scene.cards) {
    const laid = lay(card, moved ? moveOf(card, scene.rows, scene.cols) : identity);
    for (const [k, v] of laid.fills) out.fills.set(k, v);
    for (const [k, v] of laid.shapes) out.shapes.set(k, v);
  }
  return out;
}

// Checking.

function checkMark(mark: unknown, path: string, scene: Obj, problems: Problems): void {
  if (!isObj(mark)) {
    problems.push(`${path}: must be a mark: at, and a part or a shape`);
    return;
  }
  if (!Array.isArray(mark.at) || mark.at.length !== 2)
    problems.push(`${path}.at: must be [row, column], counted from 1 at the top left of the card`);
  else {
    int(mark.at[0], `${path}.at[0]`, problems, 1, Number(scene.rows));
    int(mark.at[1], `${path}.at[1]`, problems, 1, Number(scene.cols));
  }
  if (mark.color !== undefined && !isColor(mark.color))
    problems.push(`${path}.color: must be a colour: ${colorNames.join(", ")}`);
  if ("shape" in mark) {
    only(mark, ["at", "shape", "color", "turn"], path, problems);
    oneOf(mark.shape, markShapes, `${path}.shape`, problems);
    if (mark.turn !== undefined && !(turns as readonly unknown[]).includes(mark.turn))
      problems.push(`${path}.turn: must be one of ${turns.join(", ")}, clockwise`);
  } else {
    only(mark, ["at", "part", "color"], path, problems);
    if (mark.part !== undefined) oneOf(mark.part, parts, `${path}.part`, problems);
  }
}

/** checkLaid finds marks that would hide one another: on one card, or once the cards lie together. */
function checkLaid(scene: OverlayScene, problems: Problems): void {
  scene.cards.forEach((card, i) => {
    const own = new Map<number, number>();
    card.marks.forEach((mark, j) => {
      const r = mark.at[0] - 1;
      const c = mark.at[1] - 1;
      for (const a of atomsOf(r, c, isShape(mark) ? "whole" : (mark.part ?? "whole"))) {
        const other = own.get(key(a));
        if (other !== undefined) {
          problems.push(`cards[${i}].marks[${j}]: lies on marks[${other}] of the same card`);
          return;
        }
      }
      for (const a of atomsOf(r, c, isShape(mark) ? "whole" : (mark.part ?? "whole")))
        own.set(key(a), j);
    });
  });
  if (problems.length > 0) return;
  // Once laid, a shape may share its square only with the same shape, turned
  // the same way: anything else would cover it, or show two things in one.
  const laid = scene.cards.map((card) => lay(card, moveOf(card, scene.rows, scene.cols)));
  laid.forEach((upper, i) => {
    for (let k = 0; k < i; k++) {
      const lower = laid[k]!;
      for (const [cell, shape] of upper.shapes) {
        const [r, c] = cell.split(",").map(Number) as [number, number];
        const below = lower.shapes.get(cell);
        const filled = [0, 1, 2, 3].some((q) => lower.fills.has(key({ r, c, q })));
        if (
          filled ||
          (below &&
            (below.shape !== shape.shape ||
              below.color !== shape.color ||
              below.turn !== shape.turn))
        )
          problems.push(
            `cards[${i}].marks[${shape.mark}]: laid on cards[${k}], it falls on row ${r + 1}, column ${c + 1}, where that card has ${filled ? "a filled part" : "another shape"}; a shape shares its square only with the same shape, turned the same way`,
          );
      }
      for (const [cell, shape] of lower.shapes) {
        const [r, c] = cell.split(",").map(Number) as [number, number];
        if ([0, 1, 2, 3].some((q) => upper.fills.has(key({ r, c, q }))))
          problems.push(
            `cards[${k}].marks[${shape.mark}]: cards[${i}], laid on it, fills a part of its square at row ${r + 1}, column ${c + 1} and would hide it; a shape shares its square only with the same shape`,
          );
      }
    }
  });
}

// Laying the picture out.

function itemsOf(scene: OverlayScene): number {
  const show = scene.show ?? "ask";
  if (show === "together") return 1;
  return scene.cards.length + (show === "cards" ? 0 : 1);
}

function sizeOf(scene: OverlayScene): number {
  const items = itemsOf(scene);
  return Math.min(biggest, (room - (items - 1) * join) / (items * scene.cols));
}

// Drawing.

/** drawCard draws a transparent card with what lies on it, its top left at x, y. */
function drawCard(
  pen: Pen,
  scene: OverlayScene,
  laid: Laid,
  x: number,
  y: number,
  s: number,
): void {
  const w = scene.cols * s;
  const h = scene.rows * s;
  pen.el("rect", { x, y, width: w, height: h, fill: soft });
  const at = (p: P): P => ({ x: x + p.x * s, y: y + p.y * s });
  // Each square's parts of one colour are drawn as one, edged in that
  // colour's dark, so that filled squares side by side still count apart.
  for (let r = 0; r < scene.rows; r++)
    for (let c = 0; c < scene.cols; c++) {
      const byColor = new Map<ColorName, Atom[]>();
      for (let q = 0; q < 4; q++) {
        const fill = laid.fills.get(key({ r, c, q }));
        if (!fill) continue;
        const list_ = byColor.get(fill.color) ?? [];
        list_.push({ r, c, q });
        byColor.set(fill.color, list_);
      }
      for (const [color, atoms] of byColor)
        pen.el("path", {
          class: "fill",
          d: loopsOf(atoms)
            .map((loop) => poly(loop.map(at)))
            .join(""),
          fill: colors[color].fill,
          stroke: colors[color].dark,
          "stroke-width": 1.5,
          "stroke-linejoin": "round",
        });
    }
  const lines: string[] = [];
  for (let c = 1; c < scene.cols; c++) lines.push(`M${n(x + c * s)} ${n(y)}V${n(y + h)}`);
  for (let r = 1; r < scene.rows; r++) lines.push(`M${n(x)} ${n(y + r * s)}H${n(x + w)}`);
  if (lines.length > 0) pen.el("path", { d: lines.join(""), stroke: faint, "stroke-width": 1.5 });
  for (const [cell, shape] of laid.shapes) {
    const [r, c] = cell.split(",").map(Number) as [number, number];
    const cx = x + (c + 0.5) * s;
    const cy = y + (r + 0.5) * s;
    if (shape.turn !== 0) pen.add(`<g transform="rotate(${shape.turn} ${n(cx)} ${n(cy)})">`);
    // A circle's arcs are written to a tenth of a pixel: a radius of whole tenths keeps it round.
    const radius = Math.round(s * 0.8 * 0.45 * 10) / 10;
    drawThing(pen, { shape: shape.shape, color: shape.color }, cx, cy, radius / 0.45);
    if (shape.turn !== 0) pen.add("</g>");
  }
  pen.el("rect", {
    x,
    y,
    width: w,
    height: h,
    fill: "none",
    stroke: ink,
    "stroke-width": outline,
    "stroke-linejoin": "round",
  });
}

/** drawMove draws the signs of a card's move, centred at x on the line y: a flip, then a turn. */
function drawMove(pen: Pen, card: Card, x: number, y: number): void {
  const signs: ((cx: number) => void)[] = [];
  const flip = card.flip ?? "none";
  if (flip !== "none")
    signs.push((cx) => {
      const across = flip === "horizontal";
      pen.el("path", {
        d: across ? `M${n(cx)} ${n(y - 15)}V${n(y + 15)}` : `M${n(cx - 15)} ${n(y)}H${n(cx + 15)}`,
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
      pen.el("path", {
        class: "flip",
        d: across
          ? `M${n(cx - 16)} ${n(y)}H${n(cx + 16)}${head(cx + 18, y, 1, 0)}${head(cx - 18, y, -1, 0)}`
          : `M${n(cx)} ${n(y - 16)}V${n(y + 16)}${head(cx, y + 18, 0, 1)}${head(cx, y - 18, 0, -1)}`,
        stroke: ink,
        "stroke-width": 2.5,
        fill: ink,
        "stroke-linejoin": "round",
      });
    });
  const turn = card.turn ?? 0;
  if (turn !== 0)
    signs.push((cx) => {
      drawTurn(pen, { x: cx, y }, 14, turn, "turn");
    });
  const width = 56;
  signs.forEach((sign, i) => {
    sign(x + (i - (signs.length - 1) / 2) * width);
  });
}

// Words.

const letters = "ABCD";

function nameOf(card: Card, i: number): string {
  return `card ${card.label ?? letters[i]}`;
}

function shapeWords(shape: MarkShape, turn: number): string {
  const way = shapeWay[shape];
  const pointing = way === undefined ? "" : ways[(way + turn / 90) % 4]!;
  switch (shape) {
    case "circle":
      return "dot";
    case "diamond":
      return "diamond";
    case "cross":
      return "cross";
    case "triangle":
      return `triangle pointing ${pointing}`;
    case "star":
      return `star with a point ${pointing}`;
    case "heart":
      return `heart with its tip ${pointing}`;
    case "moon":
      return `crescent with its tips ${pointing}`;
  }
}

/** laidWords says what a card shows: its filled parts colour by colour, then its shapes. */
function laidWords(scene: OverlayScene, laid: Laid): string {
  const byColor = new Map<ColorName, string[]>();
  for (let r = 0; r < scene.rows; r++)
    for (let c = 0; c < scene.cols; c++) {
      const cell = new Map<ColorName, number[]>();
      for (let q = 0; q < 4; q++) {
        const fill = laid.fills.get(key({ r, c, q }));
        if (fill) cell.set(fill.color, [...(cell.get(fill.color) ?? []), q]);
      }
      for (const [color, qs] of cell) {
        const words = byColor.get(color) ?? [];
        const part = cellWords(qs);
        words.push(
          `${part === "the whole square" ? "the square" : `${part} of the square`} at row ${r + 1}, column ${c + 1}`,
        );
        byColor.set(color, words);
      }
    }
  const out = [...byColor.entries()]
    .sort((a, b) => colorNames.indexOf(a[0]) - colorNames.indexOf(b[0]))
    .map(([color, words]) => `${colors[color].word}: ${words.join("; ")}`);
  const shapes = [...laid.shapes.entries()]
    .map(([cell, s]) => {
      const [r, c] = cell.split(",").map(Number) as [number, number];
      return {
        r,
        c,
        words: `${article(`${colors[s.color].word} ${shapeWords(s.shape, s.turn)}`)} at row ${r + 1}, column ${c + 1}`,
      };
    })
    .sort((a, b) => a.r - b.r || a.c - b.c)
    .map((s) => s.words);
  if (shapes.length > 0) out.push(shapes.join("; "));
  return out.length > 0 ? out.map((w, i) => (i === 0 ? w : cap(w))).join(". ") : "nothing";
}

function moveWords(card: Card): string {
  const steps: string[] = [];
  if (card.flip === "horizontal") steps.push("flipped over from left to right, as in a mirror");
  if (card.flip === "vertical") steps.push("flipped over from top to bottom");
  if (card.turn === 90) steps.push("turned a quarter turn clockwise");
  if (card.turn === 180) steps.push("turned a half turn");
  if (card.turn === 270) steps.push("turned a quarter turn anticlockwise");
  return steps.join(", then ");
}

function cap(words: string): string {
  return `${words[0]!.toUpperCase()}${words.slice(1)}`;
}

// Words in Russian.

const cardRu = noun("f", "карточка", "карточки", "карточек", "карточки");
const squareRu = noun("f", "клетка", "клетки", "клеток", "клетки");
const clear = adjective("прозрачный");

/** gridRu says how big a card is: "3 клетки в ширину и 2 в высоту". */
function gridRu(scene: OverlayScene): string {
  return `${counted(scene.cols, squareRu)} в ширину и ${scene.rows} в высоту`;
}

/** withColor is a colour's instrumental, by which a part is filled: "красным", "синим". */
function withColor(color: ColorName): string {
  const m = colorsRu[color].m;
  return `${m.slice(0, -2)}${m.endsWith("ий") ? "им" : "ым"}`;
}

function shapeRu(shape: MarkShape, turn: number): { g: Gender; words: string } {
  const way = shapeWay[shape];
  const pointing = way === undefined ? "" : waysRu[(way + turn / 90) % 4]!;
  switch (shape) {
    case "circle":
      return { g: "f", words: "точка" };
    case "diamond":
      return { g: "m", words: "ромб" };
    case "cross":
      return { g: "m", words: "крестик" };
    case "triangle":
      return { g: "m", words: `треугольник вершиной ${pointing}` };
    case "star":
      return { g: "f", words: `звезда лучом ${pointing}` };
    case "heart":
      return { g: "n", words: `сердечко кончиком ${pointing}` };
    case "moon":
      return { g: "m", words: `полумесяц рожками ${pointing}` };
  }
}

/**
 * laidRu says what a card shows, as sentences, the first not capitalised: its filled parts colour by
 * colour, then its shapes; empty when it shows nothing.
 */
function laidRu(scene: OverlayScene, laid: Laid): string {
  const byColor = new Map<ColorName, string[]>();
  for (let r = 0; r < scene.rows; r++)
    for (let c = 0; c < scene.cols; c++) {
      const cell = new Map<ColorName, number[]>();
      for (let q = 0; q < 4; q++) {
        const fill = laid.fills.get(key({ r, c, q }));
        if (fill) cell.set(fill.color, [...(cell.get(fill.color) ?? []), q]);
      }
      for (const [color, qs] of cell)
        byColor.set(color, [...(byColor.get(color) ?? []), partRu(qs, r + 1, c + 1)]);
    }
  const out = [...byColor.entries()]
    .sort((a, b) => colorNames.indexOf(a[0]) - colorNames.indexOf(b[0]))
    .map(([color, words]) => `закрашено ${withColor(color)} — ${words.join("; ")}`);
  const shapes = [...laid.shapes.entries()]
    .map(([cell, s]) => {
      const [r, c] = cell.split(",").map(Number) as [number, number];
      const { g, words } = shapeRu(s.shape, s.turn);
      return { r, c, words: `${colorsRu[s.color][g]} ${words} ${placeRu(r + 1, c + 1)}` };
    })
    .sort((a, b) => a.r - b.r || a.c - b.c)
    .map((s) => s.words);
  if (shapes.length > 0) out.push(shapes.join("; "));
  return out.map((w, i) => (i === 0 ? w : cap(w))).join(". ");
}

function moveRu(card: Card): string {
  const steps: string[] = [];
  if (card.flip === "horizontal") steps.push("переворачивают слева направо, как в зеркале");
  if (card.flip === "vertical") steps.push("переворачивают сверху вниз");
  if (card.turn) steps.push(turnRu(card.turn));
  return steps.join(", затем ");
}

function describeRu(typed: OverlayScene): string {
  const show = typed.show ?? "ask";
  const label = (card: Card, i: number) => card.label ?? letters[i]!;
  if (show === "together") {
    const seen = laidRu(typed, together(typed));
    return `Прозрачная карточка, ${gridRu(typed)}; на ней ${seen || "ничего нет"}.`;
  }
  const k = typed.cards.length;
  const out = [`${cap(described(clear, cardRu, k))} рядом, каждая ${gridRu(typed)}.`];
  typed.cards.forEach((card, i) => {
    const seen = laidRu(typed, lay(card, identity));
    out.push(
      seen ? `На карточке ${label(card, i)} ${seen}.` : `На карточке ${label(card, i)} ничего нет.`,
    );
  });
  for (const [i, card] of typed.cards.entries())
    if (moveRu(card) !== "") out.push(`Карточку ${label(card, i)} ${moveRu(card)}.`);
  if (show === "cards") return out.join(" ");
  out.push(
    `Затем карточки кладут одну на другую, совмещая края: ${typed.cards
      .map((card, i) => `карточка ${label(card, i)}`)
      .join(", затем ")} сверху.`,
  );
  const many = new Set(
    typed.cards.flatMap((card) =>
      card.marks.filter((m) => !isShape(m)).map((m) => m.color ?? "black"),
    ),
  );
  if (many.size > 1)
    out.push("Метки непрозрачные: где две метки лежат одна на другой, видна верхняя.");
  if (show === "ask") out.push("Знак вопроса стоит на месте того, что видно сквозь них.");
  else {
    const seen = laidRu(typed, together(typed));
    out.push(seen ? `Сквозь них видно: ${seen}.` : "Сквозь них ничего не видно.");
  }
  return out.join(" ");
}

export const overlay: Kind = {
  kind: "overlay",
  members: ["kind", "rows", "cols", "cards", "show"],
  languages: ["en", "ru"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    int(scene.rows, "rows", problems, 1, most.side);
    int(scene.cols, "cols", problems, 1, most.side);
    if (scene.show !== undefined) oneOf(scene.show, shows, "show", problems);
    if (problems.length > 0) return;
    const labels = new Map<unknown, number>();
    list(scene.cards, "cards", problems, 2, most.cards).forEach((card, i) => {
      const path = `cards[${i}]`;
      if (!isObj(card)) {
        problems.push(`${path}: must be a card with marks`);
        return;
      }
      only(card, ["marks", "turn", "flip", "label"], path, problems);
      list(card.marks, `${path}.marks`, problems, 0, most.marks).forEach((mark, j) => {
        checkMark(mark, `${path}.marks[${j}]`, scene, problems);
      });
      if (card.turn !== undefined) {
        if (!(turns as readonly unknown[]).includes(card.turn))
          problems.push(`${path}.turn: must be one of ${turns.join(", ")}, clockwise`);
        else if ((card.turn === 90 || card.turn === 270) && scene.rows !== scene.cols)
          problems.push(
            `${path}.turn: a card of ${scene.cols} by ${scene.rows} squares turned a quarter turn would not lie on the others; turn it 180, or make the cards square`,
          );
      }
      if (card.flip !== undefined) oneOf(card.flip, flips, `${path}.flip`, problems);
      if (card.label !== undefined) {
        text(card.label, `${path}.label`, problems, 2);
        const other = labels.get(card.label);
        if (other !== undefined) problems.push(`${path}.label: cards[${other}] has it already`);
        labels.set(card.label, i);
      }
    });
    if (problems.length > 0) return;
    const typed = scene as unknown as OverlayScene;
    checkLaid(typed, problems);
    if (problems.length === 0 && sizeOf(typed) < smallest)
      problems.push(
        `cols: the cards do not fit side by side with squares of at least ${smallest} pixels; use fewer columns or fewer cards`,
      );
  },
  draw(scene: Obj, pen: Pen) {
    const typed = scene as unknown as OverlayScene;
    const show = typed.show ?? "ask";
    const s = sizeOf(typed);
    const w = typed.cols * s;
    const h = typed.rows * s;
    const moves =
      show !== "together" &&
      typed.cards.some((c) => (c.turn ?? 0) !== 0 || (c.flip ?? "none") !== "none");
    const top = margin + outline + (show === "together" ? 0 : labelRow);
    const mid = top + h / 2;
    let x = margin + outline;
    if (show === "together") {
      drawCard(pen, typed, together(typed), x, top, s);
      return { width: x + w + outline + margin, height: top + h + outline + margin };
    }
    typed.cards.forEach((card, i) => {
      pen.text(x + w / 2, margin + 12, card.label ?? letters[i]!, { size: 18 });
      drawCard(pen, typed, lay(card, identity), x, top, s);
      if (moves) drawMove(pen, card, x + w / 2, top + h + signRow / 2 + 4);
      x += w;
      if (i < typed.cards.length - 1 || show !== "cards") {
        const sign = i < typed.cards.length - 1 ? (show === "cards" ? "" : "+") : "=";
        if (sign) pen.text(x + join / 2, mid, sign, { size: 30 });
        x += join;
      }
    });
    if (show === "result") drawCard(pen, typed, together(typed), x, top, s);
    if (show === "ask") {
      pen.el("rect", {
        x,
        y: top,
        width: w,
        height: h,
        fill: "#ffffff",
        stroke: ink,
        "stroke-width": outline,
        "stroke-dasharray": "7 6",
      });
      pen.text(x + w / 2, mid, "?", { size: Math.max(28, Math.min(56, Math.min(w, h) * 0.5)) });
    }
    if (show !== "cards") x += w;
    return {
      width: x + outline + margin,
      height: top + h + (moves ? signRow : 0) + outline + margin,
    };
  },
  describe(scene: Obj, tongue: Tongue = english) {
    const typed = scene as unknown as OverlayScene;
    if (tongue.lang === "ru") return describeRu(typed);
    const show = typed.show ?? "ask";
    const grid = `${typed.cols} square${typed.cols === 1 ? "" : "s"} wide and ${typed.rows} high`;
    if (show === "together")
      return `A transparent card, ${grid}, showing ${laidWords(typed, together(typed))}.`;
    const k = typed.cards.length;
    const out = [`${k} transparent cards side by side, each ${grid}.`];
    typed.cards.forEach((card, i) => {
      out.push(`${cap(nameOf(card, i))} shows ${laidWords(typed, lay(card, identity))}.`);
    });
    const moved = typed.cards
      .map((card, i) => ({ card, i }))
      .filter(({ card }) => moveWords(card) !== "")
      .map(({ card, i }) => `${cap(nameOf(card, i))} is ${moveWords(card)}.`);
    out.push(...moved);
    if (show === "cards") return out.join(" ");
    out.push(
      `Then the cards are laid one on another, edges matching: ${typed.cards
        .map((card, i) => nameOf(card, i))
        .join(", then ")} on top.`,
    );
    const many = new Set(
      typed.cards.flatMap((card) =>
        card.marks.filter((m) => !isShape(m)).map((m) => m.color ?? "black"),
      ),
    );
    if (many.size > 1)
      out.push("The marks are opaque: where two lie on each other, the upper one is seen.");
    if (show === "ask") out.push("A question mark stands for what is seen through them.");
    else out.push(`Seen through them: ${laidWords(typed, together(typed))}.`);
    return out.join(" ");
  },
};
