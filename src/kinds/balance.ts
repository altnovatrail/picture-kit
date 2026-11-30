import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { Pen } from "../pen.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems, text } from "../read.ts";
import { colors, ink, outline } from "../style.ts";
import { poly } from "../svg.ts";
import { checkThing, count, drawThing, sameThing, type Thing } from "../things.ts";
import { listOf } from "../words.ts";

/**
 * A balance: one to four pan balances, side by side, each with the things on
 * its two pans and the side it tips to. The scene may also hold its facts,
 * the weight of every thing, which the picture does not show: then the
 * check proves that every balance tips as the weights say.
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
const angle = (9 * Math.PI) / 180;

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

/** drawScale draws one balance into a pen of its own, at 0, 0. */
function drawScale(pen: Pen, scale: Scale): { width: number; height: number } {
  const rows = Math.max(
    1,
    ...[scale.left, scale.right].map((pan) => Math.ceil(pan.length / perRow)),
  );
  const across = Math.max(
    2,
    ...[scale.left, scale.right].map((pan) => Math.min(perRow, pan.length)),
  );
  const panW = across * size + 26;
  const half = panW / 2 + 22;
  const tip = scale.tilt === "level" ? 0 : scale.tilt === "left" ? 1 : -1;
  const dx = half * Math.cos(angle * Math.abs(tip));
  const dy = half * Math.sin(angle) * Math.abs(tip);
  const hang = rows * size + 30;
  const depth = 16;
  // Pivot at x = cx, y = py; the higher beam end is py - dy.
  const cx = dx + panW / 2 + margin;
  const top = margin + 6;
  const py = top + dy + 8;
  const ends = [
    { x: cx - dx, y: py + dy * tip, things: scale.left },
    { x: cx + dx, y: py - dy * tip, things: scale.right },
  ];
  const lowest = Math.max(...ends.map((e) => e.y + hang + depth));
  const baseY = lowest + 22;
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
      d: `M${l} ${rim}L${end.x} ${end.y}L${r} ${rim}`,
      fill: "none",
      stroke: ink,
      "stroke-width": 1.6,
    });
    pen.el("circle", { cx: end.x, cy: end.y, r: 4, fill: ink });
    end.things.forEach((thing, i) => {
      const row = Math.floor(i / perRow);
      const inRow = Math.min(perRow, end.things.length - row * perRow);
      const col = i % perRow;
      const x = end.x + (col - (inRow - 1) / 2) * size;
      const y = rim - size / 2 - row * (size - 4) - 1;
      drawThing(pen, thing, x, y, size - 4);
    });
    pen.el("path", {
      d: `M${l - 4} ${rim}H${r + 4}Q${r - 6} ${rim + depth * 1.6} ${end.x} ${rim + depth * 1.6}Q${l + 6} ${rim + depth * 1.6} ${l - 4} ${rim}Z`,
      fill: colors.yellow.fill,
      stroke: ink,
      "stroke-width": outline,
      "stroke-linejoin": "round",
    });
  }
  let height = baseY + 2 + margin;
  if (scale.label) {
    pen.text(cx, baseY + 22, scale.label, { size: 18 });
    height += 26;
  }
  return { width: cx + dx + panW / 2 + margin, height };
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
    const drawn = typed.scales.map((s) => {
      const sub = pen.sub();
      return { sub, ...drawScale(sub, s) };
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
