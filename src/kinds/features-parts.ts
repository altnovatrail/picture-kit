// The parts of a creature of the kind features: its body, eyes, mouth, horns, legs, pattern, hat
// and tail, each drawn by the program in the palette, so that each feature can be counted and named.

import type { Pen } from "../pen.ts";
import { type ColorName, colors, ink, outline } from "../style.ts";
import { n, type P, poly } from "../svg.ts";

export const bodies = ["round", "oval", "square", "triangle"] as const;
export type Body = (typeof bodies)[number];
export const mouths = ["smile", "sad", "open"] as const;
export type Mouth = (typeof mouths)[number];
export const patterns = ["plain", "spots", "stripes"] as const;
export type Pattern = (typeof patterns)[number];

/** A creature as drawn: every feature given, none left to a default. */
export type Look = {
  body: Body;
  color: ColorName;
  eyes: number;
  mouth: Mouth;
  horns: number;
  legs: number;
  pattern: Pattern;
  hat: boolean;
  tail: boolean;
};

const round = 27;
const oval = { rx: 22, ry: 30 };
const square = { half: 26, rx: 10 };
const triangle = { top: -36, base: 28, half: 36 };

/** halfWidth is how far the body reaches left and right of its middle at the height y. */
export function halfWidth(body: Body, y: number): number {
  if (body === "round") return Math.abs(y) >= round ? 0 : Math.sqrt(round * round - y * y);
  if (body === "oval")
    return Math.abs(y) >= oval.ry ? 0 : oval.rx * Math.sqrt(1 - (y / oval.ry) ** 2);
  if (body === "square") {
    const a = Math.abs(y);
    if (a > square.half) return 0;
    const flat = square.half - square.rx;
    if (a <= flat) return square.half;
    return flat + Math.sqrt(square.rx ** 2 - (a - flat) ** 2);
  }
  if (y < triangle.top || y > triangle.base) return 0;
  return (triangle.half * (y - triangle.top)) / (triangle.base - triangle.top);
}

/** top and bottom are how far the body reaches up and down from its middle. */
export function reach(body: Body): { top: number; bottom: number } {
  if (body === "round") return { top: -round, bottom: round };
  if (body === "oval") return { top: -oval.ry, bottom: oval.ry };
  if (body === "square") return { top: -square.half, bottom: square.half };
  return { top: triangle.top, bottom: triangle.base };
}

/** bottomAt is how low the body reaches at x, from its middle. */
function bottomAt(body: Body, x: number): number {
  const ax = Math.abs(x);
  if (body === "round") return Math.sqrt(Math.max(0, round * round - ax * ax));
  if (body === "oval") return oval.ry * Math.sqrt(Math.max(0, 1 - (ax / oval.rx) ** 2));
  if (body === "square") {
    const flat = square.half - square.rx;
    if (ax <= flat) return square.half;
    return flat + Math.sqrt(Math.max(0, square.rx ** 2 - (ax - flat) ** 2));
  }
  return triangle.base;
}

function bodyPath(body: Body, cx: number, cy: number): string {
  if (body === "round")
    return `M${n(cx - round)} ${n(cy)}a${round} ${round} 0 1 0 ${2 * round} 0a${round} ${round} 0 1 0 ${-2 * round} 0Z`;
  if (body === "oval")
    return `M${n(cx - oval.rx)} ${n(cy)}a${oval.rx} ${oval.ry} 0 1 0 ${2 * oval.rx} 0a${oval.rx} ${oval.ry} 0 1 0 ${-2 * oval.rx} 0Z`;
  if (body === "square") {
    const h = square.half;
    const r = square.rx;
    return `M${n(cx - h + r)} ${n(cy - h)}H${n(cx + h - r)}A${r} ${r} 0 0 1 ${n(cx + h)} ${n(cy - h + r)}V${n(cy + h - r)}A${r} ${r} 0 0 1 ${n(cx + h - r)} ${n(cy + h)}H${n(cx - h + r)}A${r} ${r} 0 0 1 ${n(cx - h)} ${n(cy + h - r)}V${n(cy - h + r)}A${r} ${r} 0 0 1 ${n(cx - h + r)} ${n(cy - h)}Z`;
  }
  return poly([
    { x: cx, y: cy + triangle.top },
    { x: cx + triangle.half, y: cy + triangle.base },
    { x: cx - triangle.half, y: cy + triangle.base },
  ]);
}

/** The height of the eyes, from the body's middle: low in a triangle, where it is wide. */
function eyeY(body: Body): number {
  return body === "triangle" ? 6 : body === "oval" ? -8 : -6;
}

/** edge is the point of the body's outline that a ray from its middle meets, at the angle from up. */
function edge(body: Body, angle: number): P {
  let lo = 0;
  let hi = 60;
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    const x = mid * Math.sin(angle);
    const y = -mid * Math.cos(angle);
    if (Math.abs(x) < halfWidth(body, y)) lo = mid;
    else hi = mid;
  }
  return { x: lo * Math.sin(angle), y: -lo * Math.cos(angle) };
}

/** hornAngles are the angles from up at which the horns stand, kept clear of a hat. */
export function hornAngles(horns: number, hat: boolean): number[] {
  const deg = (d: number) => (d * Math.PI) / 180;
  if (hat) return horns === 1 ? [deg(-50)] : horns === 2 ? [deg(-50), deg(50)] : [];
  if (horns === 1) return [0];
  if (horns === 2) return [deg(-34), deg(34)];
  if (horns === 3) return [deg(-46), 0, deg(46)];
  return [];
}

/**
 * The stripes across each body, each a band between two heights, from side to side: one above the
 * eyes, one at their height, which passes behind them, and one below the mouth, or in a triangle
 * two above the eyes. No band meets the mouth, so that it stays plain.
 */
const bands: Record<Body, [number, number][]> = {
  round: [
    [-23, -16.5],
    [-9.5, -3],
    [17, 23],
  ],
  oval: [
    [-26, -19],
    [-11.5, -5],
    [15.5, 22.5],
  ],
  square: [
    [-22, -16.5],
    [-9.5, -3],
    [17, 22.5],
  ],
  triangle: [
    [-24, -18],
    [-12, -5],
    [2.5, 9.5],
  ],
};

function band(body: Body, cx: number, cy: number, y1: number, y2: number): string {
  const steps = 6;
  const left: P[] = [];
  const right: P[] = [];
  for (let i = 0; i <= steps; i++) {
    const y = y1 + ((y2 - y1) * i) / steps;
    const w = Math.max(0, halfWidth(body, y) - 1);
    left.push({ x: cx - w, y: cy + y });
    right.push({ x: cx + w, y: cy + y });
  }
  return poly([...left, ...right.reverse()]);
}

const spotsAt: Record<Body, P[]> = {
  round: [
    { x: -18, y: 4 },
    { x: 18, y: 6 },
    { x: -11, y: 18 },
    { x: 11, y: 18 },
    { x: 0, y: -20 },
  ],
  oval: [
    { x: -14, y: 6 },
    { x: 14, y: 8 },
    { x: -8, y: 21 },
    { x: 8, y: 21 },
    { x: 0, y: -23 },
  ],
  square: [
    { x: -18, y: 6 },
    { x: 18, y: 8 },
    { x: -10, y: 18 },
    { x: 10, y: 18 },
    { x: -15, y: -19 },
    { x: 15, y: -19 },
  ],
  triangle: [
    { x: -21, y: 20 },
    { x: 21, y: 20 },
    { x: 0, y: -18 },
  ],
};

/** legsAt spreads the legs along the bottom of the body: where each starts, where it stands. */
export function legsAt(look: Look): { from: P; to: P }[] {
  const k = look.legs;
  const { bottom } = reach(look.body);
  const span = Math.min(20, 5.5 * (k - 1));
  return Array.from({ length: k }, (_, i) => {
    const x = k === 1 ? 0 : -span + (2 * span * i) / (k - 1);
    return {
      from: { x, y: bottomAt(look.body, x) - 3 },
      to: { x: x * 1.5, y: bottom + 15 },
    };
  });
}

/**
 * drawCreature draws a creature with its body's middle at cx, cy: the legs
 * behind the body, then the body, its pattern and face, its horns, its hat
 * and its tail. Each counted part — an eye, a horn, a leg — is a group of its
 * own class, so that a test counts them.
 */
export function drawCreature(pen: Pen, look: Look, cx: number, cy: number): void {
  const c = colors[look.color];
  const line = { stroke: ink, "stroke-width": outline, "stroke-linejoin": "round" } as const;
  for (const leg of legsAt(look)) {
    pen.add('<g class="leg">');
    pen.el("path", {
      d: `M${n(cx + leg.from.x)} ${n(cy + leg.from.y)}L${n(cx + leg.to.x)} ${n(cy + leg.to.y)}`,
      stroke: ink,
      "stroke-width": 4.5,
      "stroke-linecap": "round",
    });
    pen.el("circle", { cx: cx + leg.to.x, cy: cy + leg.to.y, r: 3.6, fill: ink });
    pen.add("</g>");
  }
  if (look.tail) {
    const w = halfWidth(look.body, 10);
    const x = cx + w - 3;
    const y = cy + 10;
    pen.el("path", {
      d: `M${n(x)} ${n(y)}C${n(x + 9)} ${n(y + 7)} ${n(x + 14)} ${n(y + 2)} ${n(x + 12)} ${n(y - 9)}`,
      fill: "none",
      stroke: ink,
      "stroke-width": 3.5,
      "stroke-linecap": "round",
      class: "tail",
    });
    // A tuft at its end, as a lion's: a line that came back to the body would read as a cup's handle.
    const [tx, ty] = [x + 12, y - 8];
    pen.el("path", {
      d: `M${n(tx)} ${n(ty + 1)}C${n(tx - 7)} ${n(ty - 3)} ${n(tx - 4)} ${n(ty - 10)} ${n(tx + 1)} ${n(ty - 14)}C${n(tx + 6)} ${n(ty - 9)} ${n(tx + 6)} ${n(ty - 3)} ${n(tx)} ${n(ty + 1)}Z`,
      fill: c.fill,
      stroke: ink,
      "stroke-width": 2,
      "stroke-linejoin": "round",
      class: "tuft",
    });
  }
  for (const angle of hornAngles(look.horns, look.hat)) {
    const base = edge(look.body, angle);
    const ux = Math.sin(angle);
    const uy = -Math.cos(angle);
    const tip = { x: cx + base.x + ux * 15, y: cy + base.y + uy * 15 };
    const side = { x: -uy * 5, y: ux * 5 };
    const b = { x: cx + base.x - ux * 4, y: cy + base.y - uy * 4 };
    pen.el("path", {
      d: `M${n(b.x - side.x)} ${n(b.y - side.y)}Q${n(tip.x - side.x * 0.4)} ${n(tip.y - side.y * 0.4)} ${n(tip.x)} ${n(tip.y)}Q${n(tip.x + side.x * 0.4)} ${n(tip.y + side.y * 0.4)} ${n(b.x + side.x)} ${n(b.y + side.y)}Z`,
      fill: "#ffffff",
      ...line,
      "stroke-width": 2,
      class: "horn",
    });
  }
  pen.el("path", { d: bodyPath(look.body, cx, cy), fill: c.fill, ...line, class: "body" });
  if (look.pattern === "spots")
    for (const s of spotsAt[look.body])
      pen.el("circle", { cx: cx + s.x, cy: cy + s.y, r: 4.2, fill: c.dark, class: "spot" });
  if (look.pattern === "stripes")
    // Ink over the fill, not its dark shade: on red or yellow the shade is too faint to see.
    for (const [y1, y2] of bands[look.body])
      pen.el("path", {
        d: band(look.body, cx, cy, y1, y2),
        fill: ink,
        "fill-opacity": 0.5,
        class: "stripe",
      });
  if (look.pattern !== "plain")
    pen.el("path", { d: bodyPath(look.body, cx, cy), fill: "none", ...line });
  const ey = cy + eyeY(look.body);
  // Eyes stand apart, a gap between each two, so that they can be counted.
  const gap = look.eyes === 3 ? 14.5 : 19;
  const r = look.eyes === 3 ? 6 : 7.2;
  for (let i = 0; i < look.eyes; i++) {
    const ex = cx + (i - (look.eyes - 1) / 2) * gap;
    pen.add('<g class="eye">');
    pen.el("circle", { cx: ex, cy: ey, r, fill: "#ffffff", stroke: ink, "stroke-width": 2 });
    pen.el("circle", { cx: ex, cy: ey + 0.6, r: r * 0.46, fill: ink });
    pen.add("</g>");
  }
  const my = ey + 15;
  const mouthInk = look.color === "black" ? "#ffffff" : ink;
  if (look.mouth === "open")
    pen.el("ellipse", { cx, cy: my + 1, rx: 6, ry: 4.6, fill: mouthInk, class: "mouth" });
  else
    pen.el("path", {
      d:
        look.mouth === "smile"
          ? `M${n(cx - 8)} ${n(my - 2)}Q${n(cx)} ${n(my + 6)} ${n(cx + 8)} ${n(my - 2)}`
          : `M${n(cx - 8)} ${n(my + 4)}Q${n(cx)} ${n(my - 4)} ${n(cx + 8)} ${n(my + 4)}`,
      fill: "none",
      stroke: mouthInk,
      "stroke-width": 2.6,
      "stroke-linecap": "round",
      class: "mouth",
    });
  if (look.hat) {
    const top = cy + reach(look.body).top + (look.body === "triangle" ? 6 : 2);
    pen.add('<g class="hat">');
    pen.el("rect", {
      x: cx - 11,
      y: top - 19,
      width: 22,
      height: 18,
      rx: 2,
      fill: colors.black.fill,
      stroke: ink,
      "stroke-width": 2,
    });
    pen.el("rect", { x: cx - 11, y: top - 7, width: 22, height: 4, fill: colors.red.fill });
    pen.el("rect", {
      x: cx - 17,
      y: top - 3,
      width: 34,
      height: 5,
      rx: 2.5,
      fill: colors.black.fill,
      stroke: ink,
      "stroke-width": 2,
    });
    pen.add("</g>");
  }
}

/** The height a creature takes above and below its body's middle, horns, hat and legs included. */
export function extent(look: Look): { above: number; below: number } {
  const { top, bottom } = reach(look.body);
  let above = -top + 2;
  if (look.horns > 0) above = Math.max(above, -top + 14);
  if (look.hat) above = Math.max(above, -top + 21);
  const below = look.legs > 0 ? bottom + 19 : bottom + 2;
  return { above, below };
}

/** drawMark draws a round mark: a green tick for a rule to keep, a red cross for one to avoid. */
export function drawMark(pen: Pen, yes: boolean, cx: number, cy: number): void {
  const c = yes ? colors.green : colors.red;
  pen.el("circle", { cx, cy, r: 10, fill: c.fill, stroke: ink, "stroke-width": 2 });
  pen.el("path", {
    d: yes
      ? `M${n(cx - 5)} ${n(cy)}L${n(cx - 1.5)} ${n(cy + 4)}L${n(cx + 5.5)} ${n(cy - 4)}`
      : `M${n(cx - 4)} ${n(cy - 4)}L${n(cx + 4)} ${n(cy + 4)}M${n(cx + 4)} ${n(cy - 4)}L${n(cx - 4)} ${n(cy + 4)}`,
    fill: "none",
    stroke: "#ffffff",
    "stroke-width": 2.8,
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
  });
}
