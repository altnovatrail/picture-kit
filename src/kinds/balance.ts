import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { Pen } from "../pen.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems, text } from "../read.ts";
import { colors, ink, outline } from "../style.ts";
import { n, poly } from "../svg.ts";
import { checkThing, count, drawThing, sameThing, type Thing } from "../things.ts";
import { listOf } from "../words.ts";

/**
 * A balance: one to four pan balances, side by side, each with the things on
 * its two pans and the side it tips to. The scene may also hold its facts,
 * the weight of every thing, which the picture does not show: then the
 * check proves that every balance tips as the weights say.
 *
 * Every balance of a scene is drawn the same size, its pans as wide and as deep
 * as the fullest pan of the scene needs, so that none looks heavier for being
 * larger. A pan hangs by two straight strings from a hook at the beam's end to
 * the ends of its rim, high and wide enough that every row of things stands
 * below them and no string crosses a thing. A tipped beam leans far enough that
 * the lower pan hangs plainly lower.
 */
export type Scale = {
  left: Thing[];
  right: Thing[];
  tilt: "left" | "right" | "level";
  label?: string;
};
export type BalanceScene = {
  kind: "balance";
  scales: Scale[];
  facts?: { weights: { thing: Thing; weight: number }[] };
};

const tilts = ["left", "right", "level"] as const;
const size = 46;
const perRow = 4;
/** The tilt of a tipped beam: steep enough that the lower pan shows at a glance. */
export const angle = (18 * Math.PI) / 180;
/**
 * How much wider than its rows of things a pan reaches on either side, at least: little, so that a
 * picture stays narrow and the strings hang the higher to clear the top row. A wide row takes a
 * quarter of its reach more, or its strings would hang more than five times as high as its things.
 */
const spare = 16;
/** The least room between a thing and a string. */
const clear = 4;
/** Half the width of the stand's pole at its foot, and the least room between it and a pan. */
const pole = 9;
const apart = 8;
/** How far a pan's bowl reaches past the ends of its strings. */
const lip = 4;

function weightOf(facts: BalanceScene["facts"], thing: Thing): number | undefined {
  return facts?.weights.find((one) => sameThing(one.thing, thing))?.weight;
}

/** tiltOf is the side the weights make a balance tip to. */
export function tiltOf(scale: Scale, weight: (thing: Thing) => number): Scale["tilt"] {
  const left = scale.left.reduce((sum, t) => sum + weight(t), 0);
  const right = scale.right.reduce((sum, t) => sum + weight(t), 0);
  return left > right ? "left" : left < right ? "right" : "level";
}

/** group runs of the same thing into counts, in order of first place. */
export function groupThings(things: readonly Thing[]): { thing: Thing; count: number }[] {
  const out: { thing: Thing; count: number }[] = [];
  for (const thing of things) {
    const seen = out.find((one) => sameThing(one.thing, thing));
    if (seen) seen.count++;
    else out.push({ thing, count: 1 });
  }
  return out;
}

function sayPan(things: readonly Thing[]): string {
  return listOf(groupThings(things).map((g) => count(g.thing, g.count)));
}

/** inRows is how many things a pan puts in a row: at most perRow, its rows as even as can be. */
function inRows(k: number): number {
  return Math.ceil(k / Math.ceil(k / perRow));
}

/** room is how many things a pan of a scene holds side by side, and in how many rows. */
export function room(scales: readonly Scale[]): { across: number; rows: number } {
  const pans = scales.flatMap((scale) => [scale.left, scale.right]);
  return {
    across: Math.max(1, ...pans.map((pan) => inRows(pan.length))),
    rows: Math.max(1, ...pans.map((pan) => Math.ceil(pan.length / perRow))),
  };
}

/** Frame is what every balance of a scene shares, so that all are drawn the same size. */
type Frame = {
  /** Half a pan's width, from the hook to either end of its strings. */
  side: number;
  /** How far below its hook a pan's rim hangs. */
  hang: number;
  /** Half the beam, from the pivot to a hook. */
  half: number;
  /** How far a hook of a tipped beam rises or drops: of every balance of the scene alike. */
  drop: number;
  labelled: boolean;
};

/**
 * frameOf sizes the balances of a scene: each pan as wide as the fullest pan's rows of things and
 * a little more; its rim far enough below its hook that the top row of things, at its outer
 * corners, stays clear inside the two strings from the hook to the rim; and the beam long enough
 * that at full tilt no pan comes nearer the pole than apart.
 */
export function frameOf(scales: readonly Scale[]): Frame {
  const { across, rows } = room(scales);
  // The things of a full row reach this far either side of the middle, and the top row this high
  // above the rim.
  const out = (across * size) / 2 - 2 + clear;
  const high = size - 1 + (rows - 1) * (size - 4);
  const side = out + Math.max(spare, out / 4);
  // A string is side wide at the rim and narrows to nothing at the hook, so at the top row's height
  // it is side * (1 - high / hang) from the middle: as far out as the things for this hang.
  // The other rows are lower, and none is wider.
  const hang = (high * side) / (side - out);
  const tipped = scales.some((s) => s.tilt !== "level");
  const half = (side + lip + pole + apart) / Math.cos(tipped ? angle : 0);
  return {
    side,
    hang,
    half,
    drop: tipped ? half * Math.sin(angle) : 0,
    labelled: scales.some((s) => s.label),
  };
}

/**
 * drawScale draws one balance into a pen of its own, at 0, 0, in its scene's frame: every balance
 * of a scene has its pivot at one height and its foot at one depth, tipped or level.
 */
function drawScale(pen: Pen, scale: Scale, frame: Frame): { width: number; height: number } {
  const { side, hang, half, drop } = frame;
  const panW = 2 * side;
  const tip = scale.tilt === "level" ? 0 : scale.tilt === "left" ? 1 : -1;
  const dx = half * Math.cos(angle * Math.abs(tip));
  const dy = half * Math.sin(angle) * Math.abs(tip);
  const depth = 16;
  // Pivot at x = cx, y = py; a hook of a tipped beam is drop above or below it.
  const cx = half + side + lip + margin;
  const py = margin + 6 + drop + 8;
  const ends = [
    { x: cx - dx, y: py + dy * tip, things: scale.left },
    { x: cx + dx, y: py - dy * tip, things: scale.right },
  ];
  const baseY = py + drop + hang + depth + 22;
  // stand
  pen.el("path", {
    d: poly([
      { x: cx - 7, y: py },
      { x: cx + 7, y: py },
      { x: cx + 9, y: baseY - 10 },
      { x: cx - 9, y: baseY - 10 },
    ]),
    fill: colors.brown.fill,
    stroke: ink,
    "stroke-width": outline,
    "stroke-linejoin": "round",
  });
  pen.el("rect", {
    x: cx - 52,
    y: baseY - 12,
    width: 104,
    height: 14,
    rx: 7,
    fill: colors.brown.fill,
    stroke: ink,
    "stroke-width": outline,
  });
  // beam
  const ux = (ends[1]!.x - ends[0]!.x) / (2 * half);
  const uy = (ends[1]!.y - ends[0]!.y) / (2 * half);
  const nx = -uy * 5;
  const ny = ux * 5;
  pen.el("path", {
    d: poly([
      { x: ends[0]!.x + nx, y: ends[0]!.y + ny },
      { x: ends[1]!.x + nx, y: ends[1]!.y + ny },
      { x: ends[1]!.x - nx, y: ends[1]!.y - ny },
      { x: ends[0]!.x - nx, y: ends[0]!.y - ny },
    ]),
    fill: colors.brown.dark,
    stroke: ink,
    "stroke-width": outline,
    "stroke-linejoin": "round",
  });
  pen.el("circle", {
    cx,
    cy: py,
    r: 7,
    fill: colors.yellow.fill,
    stroke: ink,
    "stroke-width": outline,
  });
  for (const end of ends) {
    const rim = end.y + hang;
    const l = end.x - panW / 2;
    const r = end.x + panW / 2;
    pen.el("path", {
      d: `M${n(l)} ${n(rim)}L${n(end.x)} ${n(end.y)}L${n(r)} ${n(rim)}`,
      fill: "none",
      stroke: ink,
      "stroke-width": 1.6,
      "stroke-linejoin": "round",
      class: "strings",
    });
    pen.el("circle", { cx: end.x, cy: end.y, r: 4, fill: ink });
    end.things.forEach((thing, i) => {
      const most = inRows(end.things.length);
      const row = Math.floor(i / most);
      const inRow = Math.min(most, end.things.length - row * most);
      const col = i % most;
      const x = end.x + (col - (inRow - 1) / 2) * size;
      const y = rim - size / 2 - row * (size - 4) - 1;
      drawThing(pen, thing, x, y, size - 4);
    });
    pen.el("path", {
      d: `M${n(l - 4)} ${n(rim)}H${n(r + 4)}Q${n(r - 6)} ${n(rim + depth * 1.6)} ${n(end.x)} ${n(rim + depth * 1.6)}Q${n(l + 6)} ${n(rim + depth * 1.6)} ${n(l - 4)} ${n(rim)}Z`,
      fill: colors.yellow.fill,
      stroke: ink,
      "stroke-width": outline,
      "stroke-linejoin": "round",
    });
  }
  if (scale.label) pen.text(cx, baseY + 22, scale.label, { size: 18 });
  return { width: 2 * cx, height: baseY + 2 + margin + (frame.labelled ? 26 : 0) };
}

export const balance: Kind = {
  kind: "balance",
  members: ["kind", "scales", "facts"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    const scales = list(scene.scales, "scales", problems, 1, 4);
    scales.forEach((s, i) => {
      const path = `scales[${i}]`;
      if (!isObj(s)) {
        problems.push(`${path}: must be a balance`);
        return;
      }
      only(s, ["left", "right", "tilt", "label"], path, problems);
      for (const side of ["left", "right"] as const) {
        list(s[side], `${path}.${side}`, problems, 1, 8).forEach((t, j) => {
          checkThing(t, `${path}.${side}[${j}]`, problems);
        });
      }
      oneOf(s.tilt, tilts, `${path}.tilt`, problems);
      if (s.label !== undefined) text(s.label, `${path}.label`, problems, 3);
    });
    if (scene.facts === undefined || problems.length > 0) return;
    if (!isObj(scene.facts)) {
      problems.push("facts: must hold weights");
      return;
    }
    only(scene.facts, ["weights"], "facts", problems);
    const weights = list(scene.facts.weights, "facts.weights", problems, 1, 12);
    weights.forEach((w, i) => {
      if (!isObj(w)) {
        problems.push(`facts.weights[${i}]: must be a thing and a weight`);
        return;
      }
      checkThing(w.thing, `facts.weights[${i}].thing`, problems);
      int(w.weight, `facts.weights[${i}].weight`, problems, 1, 10000);
    });
    if (problems.length > 0) return;
    const typed = scene as unknown as BalanceScene;
    typed.scales.forEach((s, i) => {
      for (const t of [...s.left, ...s.right]) {
        if (weightOf(typed.facts, t) === undefined)
          problems.push(`facts.weights: no weight for ${count(t, 1)} of scales[${i}]`);
      }
      if (problems.length > 0) return;
      const should = tiltOf(s, (t) => weightOf(typed.facts, t) ?? 0);
      if (should !== s.tilt)
        problems.push(`scales[${i}].tilt: the weights make it "${should}", not "${s.tilt}"`);
    });
  },
  draw(scene: Obj, pen: Pen) {
    const typed = scene as unknown as BalanceScene;
    const frame = frameOf(typed.scales);
    const drawn = typed.scales.map((s) => {
      const sub = pen.sub();
      return { sub, ...drawScale(sub, s, frame) };
    });
    const height = Math.max(...drawn.map((d) => d.height));
    let x = 0;
    for (const d of drawn) {
      pen.place(d.sub, x, height - d.height);
      x += d.width + 8;
    }
    return { width: x - 8, height };
  },
  describe(scene: Obj) {
    const typed = scene as unknown as BalanceScene;
    const one = (s: Scale) =>
      `on the left pan ${sayPan(s.left)}, on the right pan ${sayPan(s.right)}; ${
        s.tilt === "level" ? "the pans are level" : `the ${s.tilt} pan is lower`
      }`;
    if (typed.scales.length === 1) return `A balance: ${one(typed.scales[0]!)}.`;
    return `${typed.scales.length} balances. ${typed.scales
      .map((s, i) => `${s.label ? `Balance ${s.label}` : `Balance ${i + 1}`}: ${one(s)}.`)
      .join(" ")}`;
  },
};

export { Pen };
