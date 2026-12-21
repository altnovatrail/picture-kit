import type { Pen } from "../pen.ts";
import { textWidth } from "../pen.ts";
import { coloured, shapesRu } from "../ru.ts";
import { type ColorName, colors, faint, ink, isColor, soft } from "../style.ts";
import { n, poly } from "../svg.ts";
import { type ShapeName, shapeNames, shapePath } from "../things.ts";

/**
 * The glyphs of a code, each drawn in a box of its own, and how the words
 * name them. A named look is drawn in ink — a dot, a dash, an arrow, a bar
 * of two heights, a circle of two sizes, a digit, which is drawn as the
 * symbol that stands for it —; a shape is drawn in a colour of the palette.
 */
export const namedLooks = [
  "dot",
  "dash",
  "up",
  "down",
  "left",
  "right",
  "short",
  "tall",
  "small",
  "big",
  "digit",
] as const;
export type NamedLook = (typeof namedLooks)[number];
export type Look = NamedLook | { shape: ShapeName; color: ColorName };

/** The smudge: a glyph of a strip that cannot be read. */
export const smudge = "?";

/** The box a glyph is drawn in, and the step from one glyph of a code to the next. */
export const glyphSize = 20;
export const pitch = 23;

const words: Record<Exclude<NamedLook, "digit">, string> = {
  dot: "dot",
  dash: "dash",
  up: "up arrow",
  down: "down arrow",
  left: "left arrow",
  right: "right arrow",
  short: "short bar",
  tall: "tall bar",
  small: "small circle",
  big: "big circle",
};

const wordsRu: Record<Exclude<NamedLook, "digit">, string> = {
  dot: "точка",
  dash: "тире",
  up: "стрелка вверх",
  down: "стрелка вниз",
  left: "стрелка влево",
  right: "стрелка вправо",
  short: "низкая палочка",
  tall: "высокая палочка",
  small: "маленький кружок",
  big: "большой кружок",
};

export function isLook(value: unknown): value is Look {
  if (typeof value === "string") return (namedLooks as readonly string[]).includes(value);
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const v = value as Record<string, unknown>;
  return (
    Object.keys(v).length === 2 &&
    (shapeNames as readonly unknown[]).includes(v.shape) &&
    isColor(v.color)
  );
}

/** lookWord names a glyph: "dot", "up arrow", "red circle", or a digit as itself. */
export function lookWord(look: Look, symbol: string): string {
  if (typeof look !== "string") return `${colors[look.color].word} ${look.shape}`;
  return look === "digit" ? symbol : words[look];
}

/** lookWordRu names a glyph in Russian: "точка", "стрелка вверх", "красный круг", or a digit as itself. */
export function lookWordRu(look: Look, symbol: string): string {
  if (typeof look !== "string") return coloured(look.color, shapesRu[look.shape]).one;
  return look === "digit" ? symbol : wordsRu[look];
}

/** lookKey is the same text for the same glyph, whatever symbol a scene writes it with. */
export function lookKey(look: Look | undefined, symbol: string): string {
  if (look === undefined) return smudge;
  if (look === "digit") return `digit ${symbol}`;
  return typeof look === "string" ? look : `${look.color} ${look.shape}`;
}

function arrow(pen: Pen, cx: number, cy: number, dx: number, dy: number, s: number): void {
  const a = s * 0.36;
  const tip = { x: cx + dx * a, y: cy + dy * a };
  const tail = { x: cx - dx * a, y: cy - dy * a };
  const side = s * 0.22;
  const back = { x: tip.x - dx * side, y: tip.y - dy * side };
  pen.el("path", {
    d: `M${n(tail.x)} ${n(tail.y)}L${n(tip.x)} ${n(tip.y)}M${n(back.x - dy * side)} ${n(back.y + dx * side)}L${n(tip.x)} ${n(tip.y)}L${n(back.x + dy * side)} ${n(back.y - dx * side)}`,
    fill: "none",
    stroke: ink,
    "stroke-width": 2.6,
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
  });
}

/** drawGlyph draws one glyph of a code centred at cx, cy, or the smudge when look is undefined. */
export function drawGlyph(
  pen: Pen,
  look: Look | undefined,
  symbol: string,
  cx: number,
  cy: number,
): void {
  const s = glyphSize;
  pen.add('<g class="glyph">');
  if (look === undefined) {
    pen.el("path", {
      d: poly(
        Array.from({ length: 10 }, (_, i) => {
          const r = s * (i % 2 === 0 ? 0.5 : 0.4);
          const a = (i * Math.PI) / 5;
          return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
        }),
      ),
      fill: faint,
      stroke: colors.gray.dark,
      "stroke-width": 1.5,
      "stroke-linejoin": "round",
    });
    pen.text(cx, cy, smudge, { size: 15 });
  } else if (typeof look !== "string") {
    pen.el("path", {
      d: shapePath(look.shape, cx, cy, s * 0.86),
      fill: colors[look.color].fill,
      stroke: ink,
      "stroke-width": 2,
      "stroke-linejoin": "round",
    });
  } else {
    drawNamed(pen, look, symbol, cx, cy);
  }
  pen.add("</g>");
}

function drawNamed(pen: Pen, look: NamedLook, symbol: string, cx: number, cy: number): void {
  const s = glyphSize;
  switch (look) {
    case "dot":
      pen.el("circle", { cx, cy, r: s * 0.2, fill: ink });
      return;
    case "dash":
      pen.el("rect", {
        x: cx - s * 0.42,
        y: cy - s * 0.14,
        width: s * 0.84,
        height: s * 0.28,
        rx: s * 0.14,
        fill: ink,
      });
      return;
    case "up":
      arrow(pen, cx, cy, 0, -1, s);
      return;
    case "down":
      arrow(pen, cx, cy, 0, 1, s);
      return;
    case "left":
      arrow(pen, cx, cy, -1, 0, s);
      return;
    case "right":
      arrow(pen, cx, cy, 1, 0, s);
      return;
    case "short":
    case "tall": {
      const h = look === "tall" ? s * 0.9 : s * 0.5;
      pen.el("rect", {
        x: cx - s * 0.15,
        y: cy + s * 0.45 - h,
        width: s * 0.3,
        height: h,
        rx: 1.5,
        fill: colors.blue.fill,
        stroke: ink,
        "stroke-width": 1.8,
      });
      return;
    }
    case "small":
    case "big":
      pen.el("circle", {
        cx,
        cy,
        r: look === "big" ? s * 0.42 : s * 0.2,
        fill: "#ffffff",
        stroke: ink,
        "stroke-width": 2,
      });
      return;
    default:
      pen.text(cx, cy, symbol, { size: 19 });
  }
}

/** drawCode draws a code's glyphs from x, one pitch each, their middles on cy. */
export function drawCode(
  pen: Pen,
  code: string,
  glyphs: Readonly<Record<string, Look>>,
  x: number,
  cy: number,
): void {
  [...code].forEach((symbol, i) => {
    drawGlyph(
      pen,
      symbol === smudge ? undefined : glyphs[symbol],
      symbol,
      x + (i + 0.5) * pitch,
      cy,
    );
  });
}

/** chipWidth is how wide the chip a code stands on is for so many glyphs. */
export const chipWidth = (glyphs: number): number => glyphs * pitch + 10;

/** drawChip draws a white chip that holds one code, so that its glyphs read as one. */
export function drawChip(
  pen: Pen,
  code: string,
  glyphs: Readonly<Record<string, Look>>,
  x: number,
  cy: number,
): void {
  pen.el("rect", {
    x,
    y: cy - 15,
    width: chipWidth([...code].length),
    height: 30,
    rx: 6,
    fill: "#ffffff",
    stroke: faint,
    "stroke-width": 1.5,
    class: "code",
  });
  drawCode(pen, code, glyphs, x + 5, cy);
}

/** cardWidth is how wide a word's card is at 18 px. */
export const cardWidth = (word: string): number => Math.max(30, textWidth(word, 18) + 16);

/** drawCard draws a word on a card of its own, as a value of a code table. */
export function drawCard(
  pen: Pen,
  word: string,
  x: number,
  cy: number,
  w: number,
  fill = "#ffffff",
): void {
  pen.el("rect", {
    x,
    y: cy - 15,
    width: w,
    height: 30,
    rx: 5,
    fill,
    stroke: ink,
    "stroke-width": 2,
    class: "value",
  });
  pen.text(x + w / 2, cy, word, { size: 18 });
}

/** drawPanel draws the soft card a part of the picture stands on. */
export function drawPanel(pen: Pen, x: number, y: number, w: number, h: number, cls: string): void {
  pen.el("rect", {
    x,
    y,
    width: w,
    height: h,
    rx: 10,
    fill: soft,
    stroke: ink,
    "stroke-width": 2,
    class: cls,
  });
}

/** drawTape draws the paper strip of a message, h tall. */
export function drawTape(pen: Pen, x: number, y: number, w: number, h: number): void {
  const notch = 7;
  pen.el("path", {
    d: poly([
      { x, y },
      { x: x + w, y },
      { x: x + w - notch, y: y + h / 2 },
      { x: x + w, y: y + h },
      { x, y: y + h },
      { x: x + notch, y: y + h / 2 },
    ]),
    fill: "#fbf3dc",
    stroke: ink,
    "stroke-width": 2.5,
    "stroke-linejoin": "round",
    class: "strip",
  });
}

/** drawFlow draws the arrows that take a grid's cells in order, by rows or by columns, numbered from 1. */
export function drawFlow(
  pen: Pen,
  by: "rows" | "columns",
  rows: number,
  columns: number,
  x: number,
  y: number,
  cell: number,
  color: ColorName,
): void {
  const lines = by === "rows" ? rows : columns;
  const along = by === "rows" ? columns : rows;
  for (let i = 0; i < lines; i++) {
    const at = (k: number) =>
      by === "rows"
        ? { x: x + k * cell, y: y + (i + 0.5) * cell }
        : { x: x + (i + 0.5) * cell, y: y + k * cell };
    const from = at(0.3);
    const to = at(along - 0.25);
    const dx = by === "rows" ? 1 : 0;
    const dy = 1 - dx;
    pen.el("path", {
      d: `M${n(from.x)} ${n(from.y)}L${n(to.x)} ${n(to.y)}M${n(to.x - 6 * dx - 5 * dy)} ${n(to.y - 6 * dy - 5 * dx)}L${n(to.x)} ${n(to.y)}L${n(to.x - 6 * dx + 5 * dy)} ${n(to.y - 6 * dy + 5 * dx)}`,
      fill: "none",
      stroke: colors[color].fill,
      "stroke-width": 3,
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      class: "flow",
    });
    const start = by === "rows" ? at(-0.32) : at(-0.36);
    pen.text(start.x, start.y, String(i + 1), { size: 14, weight: 700, fill: colors[color].dark });
  }
}
