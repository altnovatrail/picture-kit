import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, type Tongue } from "../lang.ts";
import { Pen } from "../pen.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems, text } from "../read.ts";
import { listRu } from "../ru.ts";
import { colors, ink, outline } from "../style.ts";
import { n, poly } from "../svg.ts";
import { checkThing, count, drawThing, sameThing, type Thing } from "../things.ts";
import { listOf } from "../words.ts";

/**
 * A balance: one to four pan balances, side by side — or, by perLine, on lines
 * of one or two, so that three stay large on a phone —, each with the things on
 * its two pans and the side it tips to. The scene may also hold its facts,
 * the weight of every thing, which the picture does not show: then the
 * check proves that every balance tips as the weights say.
 *
 * Every balance of a scene is drawn the same size, its pans as wide and as deep
 * as the fullest pan of the scene needs, so that none looks heavier for being
 * larger. A pan hangs by two straight strings from a hook at the beam's end to
 * the ends of its rim, a thing's height above its top row of things; its things
 * stand within the rim, in front of the strings, as a child would draw them. A
 * tipped beam leans far enough that the lower pan hangs plainly lower, and no pan
 * comes near the stand's pole.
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
  /** How many balances stand on a line, 1 or 2; without it, all of them. */
  perLine?: number;
  facts?: { weights: { thing: Thing; weight: number }[] };
};

const tilts = ["left", "right", "level"] as const;
const size = 46;
const perRow = 4;
/** The tilt of a tipped beam: steep enough that the lower pan shows at a glance. */
export const angle = (18 * Math.PI) / 180;
/** How much further than its rows of things a pan's rim reaches on either side. */
const spare = 12;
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

function sayPanRu(things: readonly Thing[], tongue: Tongue): string {
  return listRu(groupThings(things).map((g) => count(g.thing, g.count, tongue)));
}

/** Balances are counted in Russian by the collective numeral: «двое весов». */
const howManyRu = ["", "", "Двое", "Трое", "Четверо"];

function describeRu(typed: BalanceScene, tongue: Tongue): string {
  const one = (s: Scale) =>
    `на левой чаше ${sayPanRu(s.left, tongue)}, на правой чаше ${sayPanRu(s.right, tongue)}; ${
      s.tilt === "level"
        ? "чаши на одном уровне"
        : `${s.tilt === "left" ? "левая" : "правая"} чаша ниже`
    }`;
  if (typed.scales.length === 1) return `Весы: ${one(typed.scales[0]!)}.`;
  return `${howManyRu[typed.scales.length]} весов. ${typed.scales
    .map((s, i) => `Весы ${s.label ? tongue.own(s.label) : i + 1}: ${one(s)}.`)
    .join(" ")}`;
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
 * a little more; its hook a thing's height above the top row of things; and the beam long enough
 * that at full tilt no pan comes nearer the pole than apart.
 */
export function frameOf(scales: readonly Scale[]): Frame {
  const { across, rows } = room(scales);
  // The things of a full row reach this far either side of the middle, and the top row this high
  // above the rim.
  const out = (across * size) / 2 - 2;
  const high = size - 1 + (rows - 1) * (size - 4);
  const side = out + spare;
  const hang = high + size;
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

/** How wide the foot of a balance is. */
const foot = 104;

/**
 * Label is how large a balance's name is written, whether beside its foot or under it, and, beside
 * it, whether the name keeps clear of a lower right pan, on the foot's other side.
 */
type Label = { size: number; beside: boolean; clear?: boolean };
const wideLabel: Label = { size: 18, beside: false };
/** On a narrow sheet the names stand beside the feet, so that balances under one another stay low. */
const narrowLabel: Label = { size: 20, beside: true };
/** The most balances a narrow sheet draws one under another; more stand two on a line. */
const narrowStack = 3;

/**
 * drawScale draws one balance into a pen of its own, at 0, 0, in its scene's frame: every balance
 * of a scene has its pivot at one height and its foot at one depth, tipped or level.
 */
function drawScale(
  pen: Pen,
  scale: Scale,
  frame: Frame,
  label: Label,
): { width: number; height: number } {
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
    x: cx - foot / 2,
    y: baseY - 12,
    width: foot,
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
    // The strings first, so that the things stand in front of them.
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
  if (scale.label) {
    const words = pen.tongue.own(scale.label);
    const left = label.clear === true && scale.tilt === "right";
    if (label.beside)
      pen.text(cx + (left ? -1 : 1) * (foot / 2 + 10), baseY - 4, words, {
        size: label.size,
        anchor: left ? "end" : "start",
      });
    else pen.text(cx, baseY + 22, words, { size: label.size });
  }
  const under = frame.labelled && !label.beside ? 26 : 0;
  return { width: 2 * cx, height: baseY + 2 + margin + under };
}

export const balance: Kind = {
  kind: "balance",
  members: ["kind", "scales", "perLine", "facts"],
  languages: ["en", "ru"],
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
    if (scene.perLine !== undefined) {
      const perLine = int(scene.perLine, "perLine", problems, 1, 2);
      if (problems.length === 0 && perLine >= scales.length)
        problems.push(
          `perLine: the scene has ${scales.length === 1 ? "1 balance" : `${scales.length} balances`}, which stand on one line without it`,
        );
    }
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
    const stacked = pen.tongue.narrow && typed.scales.length > 1;
    // Only by perLine: without it the pictures of released modules keep their names where they are.
    const label = stacked ? { ...narrowLabel, clear: typed.perLine !== undefined } : wideLabel;
    const drawn = typed.scales.map((s) => {
      const sub = pen.sub();
      return { sub, ...drawScale(sub, s, frame, label) };
    });
    // Every balance of a scene has one size, so the lines and the places on them are all alike.
    const asked = typed.perLine ?? drawn.length;
    const perLine = stacked ? Math.min(asked, drawn.length > narrowStack ? 2 : 1) : asked;
    const width = drawn[0]!.width + 8;
    // Lines of a narrow sheet share one margin, not two.
    const height = drawn[0]!.height - (stacked ? margin : 0);
    drawn.forEach((d, i) => {
      pen.place(d.sub, (i % perLine) * width, Math.floor(i / perLine) * height);
    });
    return {
      width: Math.min(perLine, drawn.length) * width - 8,
      height: Math.ceil(drawn.length / perLine) * height + (stacked ? margin : 0),
    };
  },
  describe(scene: Obj, tongue: Tongue = english) {
    const typed = scene as unknown as BalanceScene;
    if (tongue.lang === "ru") return describeRu(typed, tongue);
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
