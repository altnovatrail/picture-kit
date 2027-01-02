import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, type Lang, type Tongue } from "../lang.ts";
import { numbersIn } from "../numbers.ts";
import { type Pen, textWidth } from "../pen.ts";
import { isObj, list, type Obj, oneOf, only, type Problems, text } from "../read.ts";
import { agree, colorsRu, counted, listRu, measuresRu, type Noun, noun, ordinalRu } from "../ru.ts";
import { type ColorName, colorNames, colors, ink, isColor, outline, soft } from "../style.ts";
import { n, type P, poly } from "../svg.ts";
import { checkThing, count, drawThing, sameThing, type Thing } from "../things.ts";
import { article } from "../words.ts";
import { mix } from "./cubes.ts";

/**
 * Gauges: measuring instruments, one to five of one sort side by side — a
 * ruler, whole or a broken piece of one, with things laid along it; a
 * thermometer; a kitchen scale with a dial and things on its pan; a
 * measuring jug. An instrument's scale runs from one number to another: a
 * number every step and a mark every tick. The level, the pointer or the end
 * of a thing stands exactly on a mark, so the picture can be read as exactly
 * as the scene says; the reading itself is never written.
 */
export const instruments = ["ruler", "thermometer", "scale", "jug"] as const;
export type Instrument = (typeof instruments)[number];
export const objectNames = ["pencil", "crayon", "ribbon", "stick", "nail", "caterpillar"] as const;
export type ObjectName = (typeof objectNames)[number];
export const breaks = ["left", "right", "both"] as const;
export type Laid = {
  object: ObjectName;
  from: number;
  to: number;
  color?: ColorName;
  label?: string;
};
export type Gauge = {
  from: number;
  to: number;
  step?: number;
  tick?: number;
  unit?: string;
  value?: number;
  label?: string;
  color?: ColorName;
  things?: Thing[];
  objects?: Laid[];
  broken?: (typeof breaks)[number];
};
export type GaugesScene = { kind: "gauges"; instrument: Instrument; gauges: Gauge[] };

const room = 640 - 2 * margin;
const common = ["from", "to", "step", "tick", "unit", "label", "color"];
const membersOf: Record<Instrument, readonly string[]> = {
  ruler: [...common, "objects", "broken"],
  thermometer: [...common, "value"],
  scale: [...common, "value", "things"],
  jug: [...common, "value"],
};
/** How many of an instrument a picture holds, how many numbers each, the room a tick needs. */
const limits: Record<Instrument, { most: number; numbers: number; tick: number }> = {
  ruler: { most: 3, numbers: 21, tick: 4 },
  thermometer: { most: 5, numbers: 13, tick: 4.5 },
  scale: { most: 3, numbers: 11, tick: 4 },
  jug: { most: 4, numbers: 11, tick: 5 },
};
const defaultColor: Record<Instrument, ColorName> = {
  ruler: "yellow",
  thermometer: "red",
  scale: "red",
  jug: "blue",
};
const objectColor: Record<ObjectName, ColorName> = {
  pencil: "red",
  crayon: "green",
  ribbon: "pink",
  stick: "brown",
  nail: "gray",
  caterpillar: "green",
};
const glass = "#e7f4fd";
const guide = colors.gray.dark;

// --- numbers on a scale -----------------------------------------------------------

const whole = (x: number) => Math.abs(x - Math.round(x)) < 1e-6;
const clean = (v: number) => Math.round(v * 1e6) / 1e6;

/** fmt writes a number as the picture shows it in the language. */
export const fmt = (v: number, lang: Lang = "en"): string => numbersIn(clean(v), lang);

/** say writes a number for the words. */
function say(v: number): string {
  const s = String(clean(v));
  return s.startsWith("-") ? `minus ${s.slice(1)}` : s;
}

const stepOf = (g: Gauge) => g.step ?? 1;
const tickOf = (g: Gauge) => g.tick ?? stepOf(g);

/** marks lists the marks of a scale from its first number up: big where a number stands. */
export function marks(g: Gauge): { v: number; big: boolean; mid: boolean }[] {
  const per = Math.round(stepOf(g) / tickOf(g));
  const k = Math.round((g.to - g.from) / tickOf(g));
  return Array.from({ length: k + 1 }, (_, i) => ({
    v: clean(g.from + i * tickOf(g)),
    big: i % per === 0,
    mid: per % 2 === 0 && i % per === per / 2,
  }));
}

/** ordinal writes 1st, 2nd, 3rd, 4th…: a step has at most nine small marks. */
function ordinal(k: number): string {
  return `${k}${k === 1 ? "st" : k === 2 ? "nd" : k === 3 ? "rd" : "th"}`;
}

/** spot is where a reading stands: the number below it and how many small marks after it. */
function spot(g: Gauge, v: number): { base: number; rest: number } {
  const k = Math.round((v - g.from) / tickOf(g));
  const per = Math.round(stepOf(g) / tickOf(g));
  return { base: clean(g.from + Math.floor(k / per) * stepOf(g)), rest: k % per };
}

/** where says where a reading stands, by the number below it and the small marks after it. */
function where(g: Gauge, v: number, beyond: string): string {
  const { base, rest } = spot(g, v);
  return rest === 0
    ? `the mark ${say(base)}`
    : `the ${ordinal(rest)} small mark ${beyond} ${say(base)}`;
}

function sayScale(g: Gauge, along: string): string {
  const per = Math.round(stepOf(g) / tickOf(g));
  const small =
    per === 1
      ? "no small marks between them"
      : `${per - 1} small mark${per - 1 === 1 ? "" : "s"} between each two numbers`;
  return `${g.unit ? `in ${g.unit}, ` : ""}its numbers from ${say(g.from)} to ${say(g.to)} in steps of ${say(stepOf(g))}${along}, with ${small}`;
}

// --- shared drawing helpers --------------------------------------------------------

const edge = { stroke: ink, "stroke-width": outline, "stroke-linejoin": "round" } as const;
const labelSize = 15;

function widest(g: Gauge): number {
  return Math.max(
    ...marks(g)
      .filter((m) => m.big)
      .map((m) => textWidth(fmt(m.v), labelSize)),
  );
}

type Box = { width: number; height: number };

/**
 * unitIn gives a scale's unit in the tongue: the units Russian writes after a number, "cm" as
 * "см", stand alone here, with no number before them, so the tongue alone would refuse them.
 */
function unitIn(tongue: Tongue, unit: string): string {
  if (tongue.lang === "en") return unit;
  const turned = measuresRu(`1 ${unit}`).slice(2);
  return turned === unit ? tongue.own(unit) : turned;
}

// --- ruler ------------------------------------------------------------------------------

const rulerH = 64;
const laneH = 34;

function rulerPad(g: Gauge): number {
  const labels = [g.label ?? "", ...(g.objects ?? []).map((o) => o.label ?? "")];
  const w = Math.max(0, ...labels.map((l) => (l ? textWidth(l, 18) + 14 : 0)));
  return w;
}

/** ends are how far a ruler reaches past its first number and its last: further where broken. */
function ends(g: Gauge): [number, number] {
  return [
    g.broken === "left" || g.broken === "both" ? 28 : 18,
    g.broken === "right" || g.broken === "both" ? 28 : 18,
  ];
}

/** rulerLength is the length of a ruler's scale, from its first number to its last. */
function rulerLength(g: Gauge): number {
  const steps = (g.to - g.from) / stepOf(g);
  const [l, r] = ends(g);
  return Math.min(room - l - r - rulerPad(g), steps * 56);
}

function drawObject(pen: Pen, o: Laid, x1: number, x2: number, cy: number): void {
  const c = colors[o.color ?? objectColor[o.object]];
  const body = { fill: c.fill, ...edge, class: "object" };
  switch (o.object) {
    case "pencil": {
      const t = 20;
      pen.el("rect", {
        x: x1,
        y: cy - t / 2,
        width: 14,
        height: t,
        rx: 5,
        fill: colors.pink.fill,
        ...edge,
      });
      pen.el("path", {
        d: poly([
          { x: x2 - 30, y: cy - t / 2 },
          { x: x2, y: cy },
          { x: x2 - 30, y: cy + t / 2 },
        ]),
        fill: mix(colors.yellow.fill, "#ffffff", 0.55),
        ...edge,
      });
      pen.el("path", {
        d: poly([
          { x: x2 - 10, y: cy - t / 6 },
          { x: x2, y: cy },
          { x: x2 - 10, y: cy + t / 6 },
        ]),
        fill: c.dark,
        ...edge,
        "stroke-width": 1.5,
      });
      pen.el("rect", { x: x1 + 22, y: cy - t / 2, width: x2 - 30 - x1 - 22, height: t, ...body });
      pen.el("rect", {
        x: x1 + 22,
        y: cy - t / 6,
        width: x2 - 30 - x1 - 22,
        height: t / 3,
        fill: mix(c.fill, "#ffffff", 0.35),
      });
      pen.el("rect", {
        x: x1 + 12,
        y: cy - t / 2,
        width: 10,
        height: t,
        fill: colors.gray.fill,
        ...edge,
      });
      return;
    }
    case "crayon": {
      const t = 20;
      pen.el("path", {
        d: poly([
          { x: x2 - 18, y: cy - t / 2 },
          { x: x2, y: cy - t / 6 },
          { x: x2, y: cy + t / 6 },
          { x: x2 - 18, y: cy + t / 2 },
        ]),
        fill: c.fill,
        ...edge,
      });
      pen.el("rect", {
        x: x1,
        y: cy - t / 2,
        width: x2 - 18 - x1,
        height: t,
        rx: 4,
        ...body,
      });
      const w = x2 - 18 - x1;
      for (const f of [0.14, 0.2, 0.8, 0.86])
        pen.el("path", {
          d: `M${n(x1 + w * f)} ${n(cy - t / 2 + 1)}V${n(cy + t / 2 - 1)}`,
          stroke: c.dark,
          "stroke-width": 2.5,
        });
      return;
    }
    case "ribbon": {
      const t = 18;
      pen.el("path", {
        d: poly([
          { x: x1, y: cy - t / 2 },
          { x: x2, y: cy - t / 2 },
          { x: x2 - 7, y: cy },
          { x: x2, y: cy + t / 2 },
          { x: x1, y: cy + t / 2 },
          { x: x1 + 7, y: cy },
        ]),
        ...body,
      });
      pen.el("path", {
        d: `M${n(x1 + 10)} ${n(cy - t / 2 + 4)}H${n(x2 - 10)}M${n(x1 + 10)} ${n(cy + t / 2 - 4)}H${n(x2 - 10)}`,
        stroke: mix(c.fill, "#ffffff", 0.45),
        "stroke-width": 2,
      });
      return;
    }
    case "stick": {
      const t = 14;
      pen.el("rect", { x: x1, y: cy - t / 2, width: x2 - x1, height: t, rx: t / 2, ...body });
      for (const f of [0.3, 0.68])
        pen.el("ellipse", {
          cx: x1 + (x2 - x1) * f,
          cy: cy + 1,
          rx: 5,
          ry: 3,
          fill: c.dark,
        });
      return;
    }
    case "nail": {
      pen.el("path", {
        d: poly([
          { x: x1 + 5, y: cy - 4 },
          { x: x2 - 12, y: cy - 4 },
          { x: x2, y: cy },
          { x: x2 - 12, y: cy + 4 },
          { x: x1 + 5, y: cy + 4 },
        ]),
        ...body,
      });
      pen.el("rect", {
        x: x1,
        y: cy - 12,
        width: 7,
        height: 24,
        rx: 2,
        fill: c.dark,
        ...edge,
      });
      return;
    }
    case "caterpillar": {
      const r = 12;
      const head = 14;
      const k = Math.max(3, Math.round((x2 - x1 - head - r) / (r * 1.7)) + 1);
      const step = (x2 - head - (x1 + r)) / (k - 1);
      for (let i = 0; i < k - 1; i++) {
        const x = x1 + r + i * step;
        pen.el("path", {
          d: `M${n(x - 4)} ${n(cy + r - 2)}l-2 7M${n(x + 4)} ${n(cy + r - 2)}l2 7`,
          stroke: ink,
          "stroke-width": 2,
          "stroke-linecap": "round",
        });
        pen.el("circle", {
          cx: x,
          cy,
          r,
          fill: i % 2 ? c.fill : mix(c.fill, "#ffffff", 0.3),
          ...edge,
          class: i === 0 ? "object" : undefined,
        });
      }
      const hx = x2 - head;
      pen.el("path", {
        d: `M${n(hx - 4)} ${n(cy - head + 2)}l-4 -9M${n(hx + 5)} ${n(cy - head + 2)}l3 -9`,
        stroke: ink,
        "stroke-width": 2,
        "stroke-linecap": "round",
      });
      pen.el("circle", { cx: hx, cy: cy - 1, r: head, fill: c.dark, ...edge });
      pen.el("circle", { cx: hx + 4, cy: cy - 4, r: 2.5, fill: "#ffffff" });
      pen.el("circle", { cx: hx + 4, cy: cy - 4, r: 1.2, fill: ink });
      return;
    }
  }
}

/** rulerEdge is one end of a ruler, from top to bottom: straight, or the jagged edge of a break. */
function rulerEdge(x: number, top: number, out: number, broken: boolean): P[] {
  if (!broken) return [];
  const teeth = 5;
  return Array.from({ length: teeth * 2 - 1 }, (_, i) => ({
    x: x + (i % 2 === 0 ? 0 : -out * 7),
    y: top + ((i + 1) * rulerH) / (teeth * 2),
  }));
}

function drawRuler(pen: Pen, g: Gauge, width: number): Box {
  const objects = g.objects ?? [];
  const pad = rulerPad(g);
  const len = rulerLength(g);
  const [endL, endR] = ends(g);
  const left = (width - pad - endL - len - endR) / 2 + pad + endL;
  const u = len / (g.to - g.from);
  const at = (v: number) => left + (v - g.from) * u;
  const top = objects.length * laneH + (objects.length > 0 ? 6 : 0);
  const c = colors[g.color ?? "yellow"];
  const brokenL = g.broken === "left" || g.broken === "both";
  const brokenR = g.broken === "right" || g.broken === "both";
  const a = at(g.from) - endL;
  const b = at(g.to) + endR;
  const leftEnd = brokenL
    ? [{ x: a, y: top + rulerH }, ...rulerEdge(a, top, -1, true).reverse(), { x: a, y: top }]
    : [];
  const rightEnd = brokenR ? rulerEdge(b, top, 1, true) : [];
  if (brokenL || brokenR)
    pen.el("path", {
      d: poly([
        { x: a, y: top },
        { x: b, y: top },
        ...rightEnd,
        { x: b, y: top + rulerH },
        { x: a, y: top + rulerH },
        ...leftEnd.slice(1, -1),
      ]),
      fill: c.fill,
      ...edge,
      class: "ruler",
    });
  else
    pen.el("rect", {
      x: a,
      y: top,
      width: b - a,
      height: rulerH,
      rx: 6,
      fill: c.fill,
      ...edge,
      class: "ruler",
    });
  for (const m of marks(g)) {
    const x = at(m.v);
    const len_ = m.big ? 20 : m.mid ? 15 : 10;
    pen.el("path", {
      d: `M${n(x)} ${n(top + 1)}V${n(top + len_)}`,
      stroke: ink,
      "stroke-width": m.big ? 2.2 : 1.6,
      class: "mark",
    });
    if (m.big) pen.text(x, top + 33, fmt(m.v, pen.tongue.lang), { size: 16 });
  }
  if (g.unit)
    pen.text(at(g.from) - 2, top + 52, unitIn(pen.tongue, g.unit), {
      size: 14,
      anchor: "start",
      weight: 600,
    });
  if (g.label)
    pen.text(a - 12, top + rulerH / 2, pen.tongue.own(g.label), { size: 18, anchor: "end" });
  objects.forEach((o, i) => {
    const cy = top - 6 - laneH / 2 - i * laneH;
    const x1 = at(o.from);
    const x2 = at(o.to);
    for (const x of [x1, x2])
      pen.el("path", {
        d: `M${n(x)} ${n(cy + 8)}V${n(top - 1)}`,
        stroke: guide,
        "stroke-width": 1.5,
        "stroke-dasharray": "4 3",
      });
    drawObject(pen, o, x1, x2, cy);
    if (o.label) pen.text(x1 - 10, cy, pen.tongue.own(o.label), { size: 18, anchor: "end" });
  });
  return { width, height: top + rulerH };
}

// --- thermometer -------------------------------------------------------------------------

const thermoH = 220;

function thermoWidth(g: Gauge): number {
  return Math.max(96, 58 + widest(g) + 14, g.unit ? textWidth(g.unit, 16) + 30 : 0);
}

function drawThermometer(pen: Pen, g: Gauge): Box {
  const bw = thermoWidth(g);
  const tx = 30;
  const yT = 44;
  const yB = yT + thermoH;
  const y = (v: number) => yB - ((v - g.from) / (g.to - g.from)) * thermoH;
  const c = colors[g.color ?? "red"];
  const bulbY = yB + 32;
  pen.el("rect", { x: 0, y: 0, width: bw, height: bulbY + 30, rx: 16, fill: soft, ...edge });
  if (g.unit) pen.text(bw / 2, 20, unitIn(pen.tongue, g.unit), { size: 16 });
  pen.el("circle", { cx: tx, cy: bulbY, r: 16, fill: c.fill, ...edge });
  pen.el("rect", { x: tx - 8, y: yT - 16, width: 16, height: bulbY - yT, fill: "#ffffff" });
  pen.el("path", {
    d: `M${n(tx - 8)} ${n(bulbY - 13)}V${n(yT - 8)}a8 8 0 0 1 16 0V${n(bulbY - 13)}`,
    fill: "none",
    ...edge,
  });
  if (g.value !== undefined)
    pen.el("rect", {
      x: tx - 4,
      y: y(g.value),
      width: 8,
      height: bulbY - y(g.value),
      fill: c.fill,
      class: "level",
    });
  for (const m of marks(g)) {
    const yy = y(m.v);
    pen.el("path", {
      d: `M${n(tx + 12)} ${n(yy)}H${n(tx + 12 + (m.big ? 15 : m.mid ? 11 : 7))}`,
      stroke: ink,
      "stroke-width": m.big ? 2.2 : 1.6,
      class: "mark",
    });
    if (m.big)
      pen.text(tx + 32, yy, fmt(m.v, pen.tongue.lang), { size: labelSize, anchor: "start" });
  }
  return { width: bw, height: bulbY + 30 };
}

// --- kitchen scale ---------------------------------------------------------------------

const sweep = 270;

function dialRadius(k: number): number {
  return k >= 3 ? 72 : 82;
}

/** turn is the angle of a value on the dial, in degrees clockwise from the top. */
export function turn(g: Gauge, v: number): number {
  return -sweep / 2 + (sweep * (v - g.from)) / (g.to - g.from);
}

function drawScale(pen: Pen, g: Gauge, R: number): Box {
  const things = g.things ?? [];
  const w = 2 * R + 34;
  const cx = w / 2;
  const thingSize = things.length > 3 ? 40 : 46;
  const panY = things.length > 0 ? thingSize + 4 : 6;
  const bodyTop = panY + 22;
  const cy = bodyTop + R + 16;
  const bottom = cy + R + 20;
  const c = colors[g.color ?? "red"];
  // the pan on its stem, the things standing on it
  pen.el("rect", {
    x: cx - 10,
    y: panY + 6,
    width: 20,
    height: bodyTop - panY,
    fill: colors.gray.fill,
    ...edge,
  });
  pen.el("path", {
    d: poly([
      { x: cx - R - 6, y: panY },
      { x: cx + R + 6, y: panY },
      { x: cx + R - 16, y: panY + 12 },
      { x: cx - R + 16, y: panY + 12 },
    ]),
    fill: colors.gray.fill,
    ...edge,
  });
  things.forEach((t, i) => {
    drawThing(
      pen,
      t,
      cx + (i - (things.length - 1) / 2) * (thingSize + 2),
      panY - thingSize / 2 + 2,
      thingSize,
    );
  });
  for (const dx of [-R * 0.6, R * 0.6])
    pen.el("rect", { x: cx + dx - 14, y: bottom - 6, width: 28, height: 12, rx: 4, fill: ink });
  pen.el("rect", {
    x: 0,
    y: bodyTop,
    width: w,
    height: bottom - bodyTop,
    rx: 22,
    fill: c.fill,
    ...edge,
  });
  pen.el("circle", { cx, cy, r: R, fill: "#ffffff", ...edge });
  const polar = (deg: number, r: number) => ({
    x: cx + r * Math.sin((deg * Math.PI) / 180),
    y: cy - r * Math.cos((deg * Math.PI) / 180),
  });
  for (const m of marks(g)) {
    const a = turn(g, m.v);
    const p = polar(a, R - 5);
    const q = polar(a, R - 5 - (m.big ? 13 : m.mid ? 9 : 6));
    pen.el("path", {
      d: `M${n(p.x)} ${n(p.y)}L${n(q.x)} ${n(q.y)}`,
      stroke: ink,
      "stroke-width": m.big ? 2.2 : 1.6,
      "stroke-linecap": "round",
      class: "mark",
    });
    if (m.big) {
      const t = polar(a, R - 30);
      pen.text(t.x, t.y, fmt(m.v, pen.tongue.lang), { size: labelSize });
    }
  }
  if (g.unit) pen.text(cx, cy + R * 0.55, unitIn(pen.tongue, g.unit), { size: labelSize });
  if (g.value !== undefined) {
    const a = turn(g, g.value);
    const tip = polar(a, R - 9);
    const tail = polar(a + 180, 14);
    const side = (s: number) => polar(a + 90 * s, 2);
    pen.el("path", {
      d: poly([tail, side(-1), tip, side(1)]),
      fill: colors.red.fill,
      ...edge,
      "stroke-width": 1.2,
      class: "pointer",
    });
  }
  pen.el("circle", { cx, cy, r: 6, fill: ink });
  return { width: w, height: bottom + 6 };
}

// --- measuring jug ------------------------------------------------------------------------

const jugH = 200;
const jugW = 104;

function drawJug(pen: Pen, g: Gauge): Box {
  const x0 = 16;
  const x1 = x0 + jugW;
  const yb = jugH + 40;
  const yt = yb - jugH - 36;
  const y = (v: number) => yb - (v / g.to) * jugH;
  const c = colors[g.color ?? "blue"];
  // the handle, a hollow loop on the right
  const loop = `M${n(x1 - 2)} ${n(yt + 26)}C${n(x1 + 40)} ${n(yt + 22)} ${n(x1 + 34)} ${n(yt + 120)} ${n(x1 - 2)} ${n(yt + 132)}`;
  pen.el("path", {
    d: loop,
    fill: "none",
    stroke: ink,
    "stroke-width": 12,
    "stroke-linecap": "round",
  });
  pen.el("path", {
    d: loop,
    fill: "none",
    stroke: glass,
    "stroke-width": 6.5,
    "stroke-linecap": "round",
  });
  const r = 14;
  pen.el("path", {
    d: `M${n(x0 - 14)} ${n(yt - 6)}Q${n(x0 + 2)} ${n(yt)} ${n(x0 + 22)} ${n(yt)}H${n(x1)}V${n(yb - r)}Q${n(x1)} ${n(yb)} ${n(x1 - r)} ${n(yb)}H${n(x0 + r)}Q${n(x0)} ${n(yb)} ${n(x0)} ${n(yb - r)}V${n(yt + 16)}Q${n(x0)} ${n(yt + 4)} ${n(x0 - 14)} ${n(yt - 6)}Z`,
    fill: glass,
    ...edge,
  });
  if (g.value !== undefined && g.value > 0) {
    const top = y(g.value);
    const i = outline / 2;
    const rr = Math.min(r - i, yb - i - top);
    pen.el("path", {
      d: `M${n(x0 + i)} ${n(top)}H${n(x1 - i)}V${n(yb - i - rr)}Q${n(x1 - i)} ${n(yb - i)} ${n(x1 - i - rr)} ${n(yb - i)}H${n(x0 + i + rr)}Q${n(x0 + i)} ${n(yb - i)} ${n(x0 + i)} ${n(yb - i - rr)}Z`,
      fill: mix(c.fill, "#ffffff", 0.45),
      class: "level",
    });
    pen.el("path", {
      d: `M${n(x0 + i)} ${n(top)}H${n(x1 - i)}`,
      stroke: c.dark,
      "stroke-width": 2.5,
    });
  }
  for (const m of marks(g)) {
    const yy = y(m.v);
    pen.el("path", {
      d: `M${n(x0 + 1)} ${n(yy)}H${n(x0 + (m.big ? 19 : m.mid ? 14 : 9))}`,
      stroke: ink,
      "stroke-width": m.big ? 2.2 : 1.6,
      class: "mark",
    });
    if (m.big)
      pen.text(x0 + 25, yy, fmt(m.v, pen.tongue.lang), { size: labelSize, anchor: "start" });
  }
  if (g.unit)
    pen.text(x0 + 25, y(g.to) - 21, unitIn(pen.tongue, g.unit), {
      size: 14,
      anchor: "start",
      weight: 600,
    });
  return { width: x1 + 30, height: yb + 4 };
}

// --- the check ----------------------------------------------------------------------------

function isNumber(v: unknown, places = 2): v is number {
  return typeof v === "number" && Number.isFinite(v) && whole(v * 10 ** places);
}

function checkNumber(v: unknown, path: string, problems: Problems, positive = false): v is number {
  if (!isNumber(v) || (positive && v <= 0)) {
    problems.push(
      `${path}: must be a ${positive ? "positive " : ""}number with at most two decimals`,
    );
    return false;
  }
  return true;
}

/** onMark records a problem unless v lies on a mark of the scale. */
function onMark(g: Gauge, v: unknown, path: string, problems: Problems, what: string): void {
  if (!checkNumber(v, path, problems)) return;
  if (v < g.from || v > g.to)
    problems.push(`${path}: must lie on the scale, from ${fmt(g.from)} to ${fmt(g.to)}`);
  else if (!whole((v - g.from) / tickOf(g)))
    problems.push(
      `${path}: ${what} must stand on a mark: ${fmt(g.from)} and every ${fmt(tickOf(g))} after it`,
    );
}

function checkScale(g: Obj, path: string, instrument: Instrument, problems: Problems): boolean {
  const before = problems.length;
  checkNumber(g.from, `${path}.from`, problems);
  checkNumber(g.to, `${path}.to`, problems);
  if (g.step !== undefined) checkNumber(g.step, `${path}.step`, problems, true);
  if (g.tick !== undefined) checkNumber(g.tick, `${path}.tick`, problems, true);
  if (problems.length > before) return false;
  const s = g as unknown as Gauge;
  if (s.to <= s.from) {
    problems.push(`${path}.to: must be greater than from`);
    return false;
  }
  if (instrument === "jug" && s.from < 0) {
    problems.push(`${path}.from: a jug's scale starts at 0 or above`);
    return false;
  }
  const per = stepOf(s) / tickOf(s);
  if (!whole(per) || per > 10 || per < 1) {
    problems.push(`${path}.tick: must divide the step into 1 to 10 equal parts`);
    return false;
  }
  if (!whole((s.to - s.from) / stepOf(s))) {
    problems.push(`${path}.to: must be from plus a whole number of steps`);
    return false;
  }
  const numbers = Math.round((s.to - s.from) / stepOf(s)) + 1;
  const most = limits[instrument].numbers;
  if (numbers > most) {
    problems.push(`${path}.step: gives ${numbers} numbers; at most ${most} fit, use a bigger step`);
    return false;
  }
  return true;
}

/** crowding records a problem when the numbers or the marks of a scale stand too close. */
function crowding(g: Gauge, path: string, instrument: Instrument, k: number, problems: Problems) {
  const steps = (g.to - g.from) / stepOf(g);
  const ticks = (g.to - g.from) / tickOf(g);
  const label = widest(g);
  let gap: number;
  let tick: number;
  let need = 20;
  if (instrument === "ruler") {
    const len = rulerLength(g);
    gap = len / steps;
    tick = len / ticks;
    need = textWidth(fmt(g.to), 16) + 6;
  } else if (instrument === "thermometer") {
    gap = thermoH / steps;
    tick = thermoH / ticks;
  } else if (instrument === "jug") {
    gap = (jugH * stepOf(g)) / g.to;
    tick = (jugH * tickOf(g)) / g.to;
  } else {
    const R = dialRadius(k);
    const angle = ((sweep / steps) * Math.PI) / 180;
    gap = 2 * (R - 30) * Math.sin(angle / 2);
    need = label + 4;
    tick = ((R - 5) * sweep * Math.PI) / 180 / ticks;
  }
  if (gap < need)
    problems.push(`${path}.step: the numbers stand too close to read; use a bigger step`);
  else if (tick < limits[instrument].tick)
    problems.push(`${path}.tick: the marks stand too close to read; use a bigger tick`);
}

function checkGauge(
  g: unknown,
  path: string,
  instrument: Instrument,
  k: number,
  problems: Problems,
) {
  if (!isObj(g)) {
    problems.push(`${path}: must be ${article(instrument)} with its scale`);
    return;
  }
  const members = membersOf[instrument];
  for (const key of Object.keys(g))
    if (!members.includes(key))
      problems.push(
        `${path}.${key}: not a member of ${article(instrument)}; it takes ${members.join(", ")}`,
      );
  if (g.unit !== undefined) text(g.unit, `${path}.unit`, problems, 4);
  if (g.label !== undefined) text(g.label, `${path}.label`, problems, 8);
  if (g.color !== undefined && !isColor(g.color))
    problems.push(`${path}.color: must be a colour: ${colorNames.join(", ")}`);
  const ok = checkScale(g, `${path}`, instrument, problems);
  if (!ok) return;
  const s = g as unknown as Gauge;
  crowding(s, path, instrument, k, problems);
  if (g.value !== undefined) onMark(s, g.value, `${path}.value`, problems, "the reading");
  if (g.things !== undefined)
    list(g.things, `${path}.things`, problems, 1, 4).forEach((t, i) => {
      checkThing(t, `${path}.things[${i}]`, problems);
    });
  if (g.broken !== undefined) oneOf(g.broken, breaks, `${path}.broken`, problems);
  if (g.objects !== undefined) {
    const len = rulerLength(s);
    list(g.objects, `${path}.objects`, problems, 1, 5).forEach((o, i) => {
      const p = `${path}.objects[${i}]`;
      if (!isObj(o)) {
        problems.push(`${p}: must be an object laid from a mark to a mark`);
        return;
      }
      only(o, ["object", "from", "to", "color", "label"], p, problems);
      oneOf(o.object, objectNames, `${p}.object`, problems);
      if (o.color !== undefined && !isColor(o.color))
        problems.push(`${p}.color: must be a colour: ${colorNames.join(", ")}`);
      if (o.label !== undefined) text(o.label, `${p}.label`, problems, 3);
      const before = problems.length;
      onMark(s, o.from, `${p}.from`, problems, "an end");
      onMark(s, o.to, `${p}.to`, problems, "an end");
      if (problems.length > before) return;
      const from = o.from as number;
      const to = o.to as number;
      if (to <= from) problems.push(`${p}.to: must be greater than from`);
      else if (((to - from) / (s.to - s.from)) * len < 56)
        problems.push(`${p}: too short to draw; it must span at least 56 pixels of the ruler`);
    });
  }
}

// --- words ----------------------------------------------------------------------------------

const nameOf: Record<Instrument, string> = {
  ruler: "ruler",
  thermometer: "thermometer",
  scale: "kitchen scale",
  jug: "measuring jug",
};

function sameScale(gs: readonly Gauge[]): boolean {
  const key = (g: Gauge) => [g.from, g.to, stepOf(g), tickOf(g), g.unit ?? ""].join(" ");
  return gs.every((g) => key(g) === key(gs[0]!));
}

function sayObjects(g: Gauge): string {
  const objects = g.objects ?? [];
  if (objects.length === 0) return "";
  const one = (o: Laid) =>
    `${o.label ? `${o.label}, ` : ""}${article(`${colors[o.color ?? objectColor[o.object]].word} ${o.object}`)} from ${where(g, o.from, "after")} to ${where(g, o.to, "after")}`;
  if (objects.length === 1) return ` Along it lies ${one(objects[0]!)}.`;
  return ` Along it, one above another from the ruler up: ${objects.map(one).join("; ")}.`;
}

function sayReading(instrument: Instrument, g: Gauge): string {
  const color = colors[g.color ?? defaultColor[instrument]].word;
  if (instrument === "ruler") return sayObjects(g).trim();
  if (instrument === "thermometer")
    return g.value === undefined
      ? `its ${color} column is not drawn`
      : `its ${color} column reaches ${where(g, g.value, "above")}`;
  if (instrument === "jug")
    return g.value === undefined
      ? "it is empty"
      : g.value === 0
        ? "it is empty"
        : `the ${color} liquid in it reaches ${where(g, g.value, "above")}`;
  const things = g.things ?? [];
  const on = things.length ? `on its pan ${groupWords(things)}; ` : "its pan is empty; ";
  return `${on}${g.value === undefined ? "the pointer is not drawn" : `the pointer points at ${where(g, g.value, "after")}`}`;
}

function grouped(things: readonly Thing[]): { thing: Thing; k: number }[] {
  const out: { thing: Thing; k: number }[] = [];
  for (const t of things) {
    const seen = out.find((o) => sameThing(o.thing, t));
    if (seen) seen.k++;
    else out.push({ thing: t, k: 1 });
  }
  return out;
}

function groupWords(things: readonly Thing[]): string {
  const parts = grouped(things).map((o) => count(o.thing, o.k));
  return parts.length === 1 ? parts[0]! : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
}

function alongOf(instrument: Instrument): string {
  return instrument === "scale"
    ? " round its dial"
    : instrument === "ruler"
      ? " along it"
      : " up its side";
}

// --- words in Russian ------------------------------------------------------------------------

const objectsRuOf: Record<ObjectName, Noun> = {
  pencil: noun("m", "карандаш", "карандаша", "карандашей", "карандаши"),
  crayon: noun("m", "мелок", "мелка", "мелков", "мелки"),
  ribbon: noun("f", "ленточка", "ленточки", "ленточек", "ленточки"),
  stick: noun("f", "палочка", "палочки", "палочек", "палочки"),
  nail: noun("m", "гвоздь", "гвоздя", "гвоздей", "гвозди"),
  caterpillar: noun("f", "гусеница", "гусеницы", "гусениц", "гусеницы"),
};
const smallMarkRu = noun(
  "n",
  "мелкое деление",
  "мелких деления",
  "мелких делений",
  "мелкие деления",
);
/** Kitchen scales have no singular in Russian: they are counted by the collective numeral. */
const scalesRu = ["", "", "Двое кухонных весов", "Трое кухонных весов"];
const manyRu: Record<"ruler" | "thermometer" | "jug", Noun> = {
  ruler: noun("f", "линейка", "линейки", "линеек", "линейки"),
  thermometer: noun("m", "термометр", "термометра", "термометров", "термометры"),
  jug: noun("m", "мерный кувшин", "мерных кувшина", "мерных кувшинов", "мерные кувшины"),
};
const nameRu: Record<Instrument, string> = {
  ruler: "Линейка",
  thermometer: "Термометр",
  scale: "Кухонные весы",
  jug: "Мерный кувшин",
};
const titleRu: Record<Instrument, string> = { ...nameRu, scale: "Весы" };
const eachRu: Record<Instrument, string> = {
  ruler: "каждой",
  thermometer: "каждого",
  scale: "каждых",
  jug: "каждого",
};
const alongRu: Record<Instrument, string> = {
  ruler: "вдоль края",
  thermometer: "снизу вверх",
  scale: "по кругу",
  jug: "снизу вверх",
};
const brokenRu: Record<(typeof breaks)[number], string> = {
  left: "слева",
  right: "справа",
  both: "с обеих сторон",
};

/** sayRu writes a number for the Russian words, with the decimal comma Russian takes. */
function sayRu(v: number): string {
  return fmt(v, "ru").replace("−", "минус ");
}

/** whereRu is where a reading stands after "до", in the genitive, or after "на", in the accusative. */
function whereRu(g: Gauge, v: number, beyond: string, accusative: boolean): string {
  const { base, rest } = spot(g, v);
  if (rest === 0) return `${accusative ? "отметку" : "отметки"} ${sayRu(base)}`;
  const nth = ordinalRu(rest, "n");
  // A neuter ordinal's genitive: "первое" → "первого", "третье" → "третьего".
  const place = accusative ? nth : `${nth.slice(0, -2)}${nth.endsWith("ье") ? "ьего" : "ого"}`;
  return `${place} ${accusative ? "мелкое деление" : "мелкого деления"} ${beyond} ${sayRu(base)}`;
}

function sayScaleRu(g: Gauge, instrument: Instrument, tongue: Tongue): string {
  const per = Math.round(stepOf(g) / tickOf(g));
  const small =
    per === 1
      ? "мелких делений между ними нет"
      : `между каждыми двумя числами ${counted(per - 1, smallMarkRu)}`;
  return `шкала${g.unit ? ` в ${unitIn(tongue, g.unit)}` : ""}: ${alongRu[instrument]} числа от ${sayRu(g.from)} до ${sayRu(g.to)} через ${sayRu(stepOf(g))}, ${small}`;
}

function sayObjectsRu(g: Gauge, tongue: Tongue): string {
  const objects = g.objects ?? [];
  if (objects.length === 0) return "";
  const one = (o: Laid) => {
    const word = objectsRuOf[o.object];
    const color = agree(colorsRu[o.color ?? objectColor[o.object]], word);
    return `${color} ${word.one}${o.label ? ` ${tongue.own(o.label)}` : ""} от ${whereRu(g, o.from, "после", false)} до ${whereRu(g, o.to, "после", false)}`;
  };
  if (objects.length === 1) return ` Вдоль линейки лежит ${one(objects[0]!)}.`;
  return ` Вдоль линейки лежат друг над другом, снизу вверх: ${objects.map(one).join("; ")}.`;
}

function sayReadingRu(instrument: Instrument, g: Gauge, tongue: Tongue): string {
  const color = colorsRu[g.color ?? defaultColor[instrument]];
  if (instrument === "thermometer")
    return g.value === undefined
      ? `${color.m} столбик не нарисован`
      : `${color.m} столбик доходит до ${whereRu(g, g.value, "выше", false)}`;
  if (instrument === "jug")
    return g.value === undefined || g.value === 0
      ? "он пуст"
      : `${color.f} жидкость налита до ${whereRu(g, g.value, "выше", false)}`;
  const things = g.things ?? [];
  const on = things.length
    ? `на чаше ${listRu(grouped(things).map((o) => count(o.thing, o.k, tongue)))}; `
    : "чаша пуста; ";
  return `${on}${g.value === undefined ? "стрелка не нарисована" : `стрелка указывает на ${whereRu(g, g.value, "после", true)}`}`;
}

function describeRu(s: GaugesScene, tongue: Tongue): string {
  const gs = s.gauges;
  const ruler = (g: Gauge, id: string) =>
    `${g.broken ? `Обломок линейки${id}, отломанный ${brokenRu[g.broken]}` : `Линейка${id}`}, ${sayScaleRu(g, "ruler", tongue)}.${sayObjectsRu(g, tongue)}`;
  if (gs.length === 1) {
    const g = gs[0]!;
    const label = g.label ? ` с подписью ${tongue.own(g.label)}` : "";
    if (s.instrument === "ruler") return ruler(g, label);
    return `${nameRu[s.instrument]}${label}, ${sayScaleRu(g, s.instrument, tongue)}; ${sayReadingRu(s.instrument, g, tongue)}.`;
  }
  const idOf = (g: Gauge, i: number) => (g.label ? tongue.own(g.label) : String(i + 1));
  if (s.instrument === "ruler")
    return `${counted(gs.length, manyRu.ruler)} одна под другой. ${gs.map((g, i) => ruler(g, ` ${idOf(g, i)}`)).join(" ")}`;
  const instrument = s.instrument;
  const many =
    instrument === "scale" ? scalesRu[gs.length] : counted(gs.length, manyRu[instrument]);
  const shared = sameScale(gs);
  const head = shared
    ? `${many} рядом, у ${eachRu[instrument]} ${sayScaleRu(gs[0]!, instrument, tongue)}.`
    : `${many} рядом.`;
  const each = gs.map((g, i) => {
    const title = `${titleRu[instrument]} ${idOf(g, i)}`;
    return shared
      ? `${title}: ${sayReadingRu(instrument, g, tongue)}.`
      : `${title}, ${sayScaleRu(g, instrument, tongue)}; ${sayReadingRu(instrument, g, tongue)}.`;
  });
  return `${head} ${each.join(" ")}`;
}

export const gauges: Kind = {
  kind: "gauges",
  members: ["kind", "instrument", "gauges"],
  languages: ["en", "ru"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    const before = problems.length;
    const instrument = oneOf(scene.instrument, instruments, "instrument", problems);
    if (problems.length > before) return;
    const most = limits[instrument].most;
    const gs = list(scene.gauges, "gauges", problems, 1, most);
    gs.forEach((g, i) => {
      checkGauge(g, `gauges[${i}]`, instrument, gs.length, problems);
    });
    if (problems.length > before) return;
    const typed = gs as Gauge[];
    if (instrument === "thermometer") {
      const w = typed.reduce((sum, g) => sum + thermoWidth(g) + 18, -18);
      if (w > room) problems.push("gauges: too wide side by side; use fewer thermometers");
    }
    if (instrument === "jug" && typed.length * (jugW + 46) + (typed.length - 1) * 14 > room)
      problems.push("gauges: too wide side by side; use fewer jugs");
  },
  draw(scene: Obj, pen: Pen) {
    const s = scene as unknown as GaugesScene;
    const gs = s.gauges;
    const labelled = gs.some((g) => g.label);
    if (s.instrument === "ruler") {
      let y = margin;
      for (const g of gs) {
        const sub = pen.sub();
        const box = drawRuler(sub, g, room);
        pen.place(sub, margin, y);
        y += box.height + 22;
      }
      return { width: 640, height: y - 22 + margin };
    }
    const R = dialRadius(gs.length);
    const boxes = gs.map((g) => {
      const sub = pen.sub();
      const box =
        s.instrument === "thermometer"
          ? drawThermometer(sub, g)
          : s.instrument === "scale"
            ? drawScale(sub, g, R)
            : drawJug(sub, g);
      return { sub, box, g };
    });
    const gap = s.instrument === "thermometer" ? 18 : 14;
    const high = Math.max(...boxes.map((b) => b.box.height));
    let x = margin;
    for (const b of boxes) {
      pen.place(b.sub, x, margin + high - b.box.height);
      if (b.g.label)
        pen.text(
          x + (s.instrument === "jug" ? 68 : b.box.width / 2),
          margin + high + 20,
          pen.tongue.own(b.g.label),
          {
            size: 18,
          },
        );
      x += b.box.width + gap;
    }
    return { width: x - gap + margin, height: margin + high + (labelled ? 36 : 0) + margin };
  },
  describe(scene: Obj, tongue: Tongue = english) {
    const s = scene as unknown as GaugesScene;
    if (tongue.lang === "ru") return describeRu(s, tongue);
    const gs = s.gauges;
    const name = (g: Gauge) =>
      s.instrument === "ruler" && g.broken
        ? `broken piece of a ruler, broken off at ${g.broken === "both" ? "both ends" : `the ${g.broken} end`}`
        : nameOf[s.instrument];
    if (gs.length === 1) {
      const g = gs[0]!;
      const label = g.label ? ` labelled ${g.label}` : "";
      if (s.instrument === "ruler")
        return `${cap(article(name(g)))}${label}, ${sayScale(g, alongOf("ruler"))}.${sayObjects(g)}`;
      return `${cap(article(name(g)))}${label}, ${sayScale(g, alongOf(s.instrument))}; ${sayReading(s.instrument, g)}.`;
    }
    const plural = s.instrument === "scale" ? "kitchen scales" : `${nameOf[s.instrument]}s`;
    const where_ = s.instrument === "ruler" ? "one below another" : "side by side";
    const shared = s.instrument !== "ruler" && sameScale(gs);
    const head = shared
      ? `${gs.length} ${plural} ${where_}, each ${sayScale(gs[0]!, alongOf(s.instrument))}.`
      : `${gs.length} ${plural} ${where_}.`;
    const each = gs.map((g, i) => {
      const id = g.label ?? String(i + 1);
      const title = s.instrument === "ruler" ? cap(name(g)) : cap(nameOf[s.instrument]);
      if (s.instrument === "ruler")
        return `${title} ${id}, ${sayScale(g, alongOf("ruler"))}.${sayObjects(g)}`;
      return shared
        ? `${title} ${id}: ${sayReading(s.instrument, g)}.`
        : `${title} ${id}, ${sayScale(g, alongOf(s.instrument))}; ${sayReading(s.instrument, g)}.`;
    });
    return `${head} ${each.join(" ")}`;
  },
};

function cap(words: string): string {
  return `${words[0]!.toUpperCase()}${words.slice(1)}`;
}
