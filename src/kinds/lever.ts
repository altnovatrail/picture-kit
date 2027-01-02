import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, type Tongue } from "../lang.ts";
import type { Pen } from "../pen.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems, text } from "../read.ts";
import { listRu, plural } from "../ru.ts";
import { colors, ink, outline } from "../style.ts";
import { n, type P, poly } from "../svg.ts";
import {
  checkThing,
  count,
  drawThing,
  sameThing,
  type Thing,
  thingKey,
  wordOf,
} from "../things.ts";
import { article, capital, listOf } from "../words.ts";
import { groupThings } from "./balance.ts";
import { smallText } from "./commands-parts.ts";
import { frac, minus, over, plus, times } from "./round.ts";
import { ownShort } from "./spoken.ts";

/**
 * Lever: beams with hooks at equal steps on each side of their middle, and
 * things hung on the hooks — weights with their numbers, objects, shapes —,
 * several on one hook hanging one under another. A beam stands on a stand
 * under its middle, or hangs by a string from above; a hook may hold a
 * smaller beam by its middle instead of things, so that beams hang one under
 * another in a mobile, three deep at most. A beam is drawn level, or tipped
 * to the side whose end is down, or level with a "?" over its middle when
 * the way it tips is asked. Hook 3 on the left is at -3, on the right at 3.
 *
 * A beam weighs nothing, and things alike weigh the same: a weight whose
 * number is whole weighs that number, and any other thing — a weight marked
 * "?" or a letter, an object, a shape — weighs what the picture and the
 * statement work out. A beam turns by the moments of its loads, each hook's
 * distance times all that hangs from it, a smaller beam and all under it
 * too: equal on both sides, it is level; otherwise the heavier side's end
 * goes down. The facts, weights the picture does not show, let the check
 * prove the picture: every beam drawn level balances, and every beam drawn
 * tipped tips that way, as far as the weights known decide.
 */
export type Load = { at: number; things?: Thing[]; beam?: Beam };
export const tilts = ["level", "left", "right", "ask"] as const;
export type Tilt = (typeof tilts)[number];
export const supports = ["stand", "string"] as const;
export type Support = (typeof supports)[number];
export type Beam = {
  hooks: number;
  loads: Load[];
  tilt?: Tilt;
  support?: Support;
  label?: string;
  numbers?: boolean;
};
export type LeverScene = {
  kind: "lever";
  beams: Beam[];
  facts?: { weights: { thing: Thing; weight: number }[] };
};
export type Frac = ReturnType<typeof frac>;

/** The most beams side by side, hooks on a side, things on a hook, and beams one under another. */
const mostBeams = 3;
const mostHooks = 6;
const mostThings = 4;
const deepest = 3;

/**
 * The look: a thing's size and the step between things on a hook, a beam's
 * thickness, how far strings drop.
 */
const thingSize = 38;
const pitch = 44;
const thick = 10;
const drop = 22;
const subDrop = 30;
const numberSize = 14;
const labelSize = 18;
const slope = (8 * Math.PI) / 180;
const widest = 640 - 2 * margin;
const gap = 32;

/** knownOf is the weight of a weight whose number is whole. */
export function knownOf(thing: Thing): number | undefined {
  return typeof thing === "object" && "weight" in thing && /^\d+$/.test(thing.weight)
    ? Number(thing.weight)
    : undefined;
}

// --- weights as sums: a constant and so many of each unknown -----------------------------------

/** A linear sum of weights: a constant and a coefficient for each unknown thing, by its key. */
export type Linear = { k: Frac; of: Map<string, Frac> };

export const keyOf = (t: Thing) => thingKey(t);
const zero = (): Linear => ({ k: frac(0), of: new Map() });

function add(a: Linear, b: Linear, scale: Frac = frac(1)): Linear {
  const of = new Map(a.of);
  for (const [key, c] of b.of) of.set(key, plus(of.get(key) ?? frac(0), times(c, scale)));
  return { k: plus(a.k, times(b.k, scale)), of };
}

function thingWeight(t: Thing): Linear {
  const known = knownOf(t);
  if (known !== undefined) return { k: frac(known), of: new Map() };
  return { k: frac(0), of: new Map([[keyOf(t), frac(1)]]) };
}

/** loadWeight is all that hangs from a hook: its things, or a smaller beam and all under it. */
export function loadWeight(load: Load): Linear {
  if (load.beam) return weightOfBeam(load.beam);
  return (load.things ?? []).reduce((sum, t) => add(sum, thingWeight(t)), zero());
}

/** weightOfBeam is all that hangs on a beam, beams under it too. */
export function weightOfBeam(beam: Beam): Linear {
  return beam.loads.reduce((sum, load) => add(sum, loadWeight(load)), zero());
}

/** weightOfAll is all that hangs in a scene, on every beam. */
export function weightOfAll(s: LeverScene): Linear {
  return s.beams.reduce((sum, beam) => add(sum, weightOfBeam(beam)), zero());
}

/**
 * momentOf is the turn of a beam: each hook's distance, left below 0, times its
 * load. Below 0, the left end goes down.
 */
export function momentOf(beam: Beam): Linear {
  return beam.loads.reduce((sum, load) => add(sum, loadWeight(load), frac(load.at)), zero());
}

/** beamsOf lists every beam of a scene with its path, a beam before those that hang from it. */
export function beamsOf(s: LeverScene): { beam: Beam; path: string; depth: number }[] {
  const out: { beam: Beam; path: string; depth: number }[] = [];
  const walk = (beam: Beam, path: string, depth: number) => {
    out.push({ beam, path, depth });
    beam.loads.forEach((load, j) => {
      if (load.beam) walk(load.beam, `${path}.loads[${j}].beam`, depth + 1);
    });
  };
  s.beams.forEach((beam, i) => {
    walk(beam, `beams[${i}]`, 1);
  });
  return out;
}

/**
 * unknownsOf lists the things of a scene whose weight the picture does not
 * write, each once, in order.
 */
export function unknownsOf(s: LeverScene): Thing[] {
  const out: Thing[] = [];
  for (const { beam } of beamsOf(s))
    for (const load of beam.loads)
      for (const t of load.things ?? [])
        if (knownOf(t) === undefined && !out.some((o) => sameThing(o, t))) out.push(t);
  return out;
}

/**
 * Weights worked out: each unknown's weight, undefined while the beams leave it
 * open; or a contradiction.
 */
export type Weighed = { contradiction: true } | Solved;
/**
 * Solved is the equations reduced: the unknowns' keys, and for each unknown
 * a row fixes, the row that says it, its own coefficient 1 and none of the
 * other unknowns a row fixes; values are what each unknown alone weighs.
 */
export type Solved = {
  contradiction: false;
  unknowns: string[];
  rows: { col: number; row: Frac[] }[];
  values: Map<string, Frac | undefined>;
};

/**
 * weigh works out the unknown weights from every beam drawn level — its
 * moment is 0 —, the weights known, and the total of all that hangs in the
 * scene when it is given: exact elimination over fractions. A weight is
 * worked out when the equations fix it whatever the others weigh.
 */
export function weigh(
  s: LeverScene,
  known: readonly { thing: Thing; weight: number }[] = [],
  total?: number,
): Weighed {
  const unknowns = unknownsOf(s).map((t) => keyOf(t));
  const rows: Linear[] = [];
  for (const { beam } of beamsOf(s))
    if ((beam.tilt ?? "level") === "level") rows.push(momentOf(beam));
  for (const w of known)
    rows.push(add(thingWeight(w.thing), { k: frac(-w.weight), of: new Map() }));
  if (total !== undefined) rows.push(add(weightOfAll(s), { k: frac(-total), of: new Map() }));
  // Each row says: the sum of its coefficients times the unknowns, plus k, is 0.
  const m = rows.map((r) => [...unknowns.map((u) => r.of.get(u) ?? frac(0)), r.k]);
  const pivots: number[] = [];
  let row = 0;
  for (let col = 0; col < unknowns.length && row < m.length; col++) {
    const p = m.findIndex((r, i) => i >= row && r[col]!.p !== 0);
    if (p < 0) continue;
    [m[row], m[p]] = [m[p]!, m[row]!];
    const lead = m[row]![col]!;
    m[row] = m[row]!.map((c) => over(c, lead));
    m.forEach((r, i) => {
      if (i === row || r[col]!.p === 0) return;
      const f = r[col]!;
      m[i] = r.map((c, j) => minus(c, times(f, m[row]![j]!)));
    });
    pivots.push(col);
    row++;
  }
  if (m.some((r) => r.slice(0, -1).every((c) => c.p === 0) && r.at(-1)!.p !== 0))
    return { contradiction: true };
  const solved: Solved = {
    contradiction: false,
    unknowns,
    rows: pivots.map((col, i) => ({ col, row: m[i]! })),
    values: new Map(),
  };
  for (const u of unknowns)
    solved.values.set(u, evaluate({ k: frac(0), of: new Map([[u, frac(1)]]) }, solved));
  return solved;
}

/**
 * evaluate is a sum's value when the equations fix it, whatever the unknowns
 * they leave open weigh: each unknown a row fixes is put in by its row, and
 * the sum is fixed when no unknown is left in it.
 */
export function evaluate(sum: Linear, solved: Solved): Frac | undefined {
  if ([...sum.of].some(([key, c]) => c.p !== 0 && !solved.unknowns.includes(key))) return undefined;
  const coef = solved.unknowns.map((u) => sum.of.get(u) ?? frac(0));
  let k = sum.k;
  for (const { col, row } of solved.rows) {
    const c = coef[col]!;
    if (c.p === 0) continue;
    coef.forEach((x, j) => {
      coef[j] = minus(x, times(c, row[j]!));
    });
    k = minus(k, times(c, row.at(-1)!));
  }
  return coef.every((c) => c.p === 0) ? k : undefined;
}

/** tipOf says which way a moment turns a beam. */
export function tipOf(moment: Frac): "left" | "right" | "level" {
  return moment.p < 0 ? "left" : moment.p > 0 ? "right" : "level";
}

// --- words ------------------------------------------------------------------------------------

function sayThings(things: readonly Thing[]): string {
  return listOf(
    groupThings(things).map((g) => {
      const t = g.thing;
      if (typeof t === "object" && "weight" in t) {
        const marked = knownOf(t) === undefined ? ` marked ${t.weight}` : ` of ${t.weight}`;
        return g.count === 1 ? `a weight${marked}` : `${g.count} weights${marked}`;
      }
      return g.count === 1 ? article(wordOf(t)) : `${g.count} ${wordOf(t, g.count)}`;
    }),
  );
}

function sayLoad(load: Load): string {
  const hook = `hook ${Math.abs(load.at)}`;
  if (load.beam) return `at ${hook} ${sayBeam(load.beam, "a smaller beam", false)}`;
  const things = load.things!;
  return `${sayThings(things)} ${things.length === 1 ? "hangs" : "hang"} at ${hook}`;
}

function saySide(beam: Beam, side: "left" | "right"): string {
  const loads = beam.loads
    .filter((l) => (side === "left" ? l.at < 0 : l.at > 0))
    .sort((a, b) => Math.abs(a.at) - Math.abs(b.at));
  if (loads.length === 0) return `nothing hangs on the ${side}`;
  return `on the ${side}, ${listOf(loads.map((l) => sayLoad(l)))}`;
}

function sayTilt(tilt: Tilt): string {
  if (tilt === "level") return "it is level";
  if (tilt === "ask")
    return "it is drawn level with a ? over its middle: which way it tips is asked";
  return `it tips to the ${tilt}, its ${tilt} end down`;
}

/**
 * sayBeam says a beam: its hooks, what hangs on each side, and how it lies;
 * smaller beams inside it in brackets.
 */
function sayBeam(beam: Beam, name: string, top: boolean): string {
  const hooks = `${beam.hooks} hook${beam.hooks === 1 ? "" : "s"} each side${
    beam.numbers === false ? "" : `, numbered from 1 at its middle`
  }`;
  const held = top
    ? (beam.support ?? "stand") === "stand"
      ? " stands on a stand under its middle and"
      : " hangs by a string from its middle and"
    : " hangs by its middle and";
  const body = `${name}${held} has ${hooks}: ${saySide(beam, "left")}; ${saySide(beam, "right")}; ${sayTilt(beam.tilt ?? "level")}`;
  return top ? `${capital(body)}.` : `(${body})`;
}

function describe(s: LeverScene): string {
  const name = (beam: Beam, i: number) =>
    beam.label === undefined
      ? s.beams.length === 1
        ? "a beam"
        : `the ${["first", "second", "third"][i]} beam`
      : `beam ${beam.label}`;
  const out = s.beams.map((beam, i) => sayBeam(beam, name(beam, i), true));
  if (s.beams.length > 1 && s.beams.some((b) => b.label === undefined))
    out.unshift(`${capital(["", "", "two", "three"][s.beams.length]!)} beams side by side.`);
  return out.join(" ");
}

// --- words in Russian -------------------------------------------------------------------------

/** thingsRu says what hangs on a hook: "гиря с числом 5, 2 яблока и гиря со знаком вопроса". */
function thingsRu(things: readonly Thing[], tongue: Tongue): string {
  return listRu(
    groupThings(things).map(({ thing: t, count: k }) => {
      if (typeof t !== "object" || !("weight" in t))
        return k === 1 ? wordOf(t, 1, tongue) : count(t, k, tongue);
      const written = tongue.own(t.weight);
      const mark =
        knownOf(t) !== undefined
          ? `с числом ${written}`
          : t.weight === "?"
            ? "со знаком вопроса"
            : `с меткой ${written}`;
      return `${k === 1 ? "" : `${k} `}${plural(k, "гиря", "гири", "гирь")} ${mark}`;
    }),
  );
}

const tiltsRu: Readonly<Record<Tilt, string>> = {
  level: "он в равновесии",
  left: "он наклонён влево, его левый конец внизу",
  right: "он наклонён вправо, его правый конец внизу",
  ask: "он нарисован ровно, а над его серединой стоит знак вопроса: куда он наклонится, спрашивают",
};

/** beamRu says a beam in sentences, or, one that hangs from a hook, in one clause inside brackets. */
function beamRu(beam: Beam, name: string, top: boolean, tongue: Tongue): string {
  const side = (word: string, sign: number) => {
    const loads = beam.loads.filter((l) => l.at * sign > 0).sort((a, b) => (a.at - b.at) * sign);
    const said = loads.map((l) => {
      const what = l.beam
        ? beamRu(l.beam, "рычаг поменьше", false, tongue)
        : thingsRu(l.things!, tongue);
      return `на крючке ${Math.abs(l.at)} — ${what}`;
    });
    return `${word} ${said.length === 0 ? "ничего не висит" : said.join(", ")}`;
  };
  const held = !top
    ? "подвешен за середину"
    : (beam.support ?? "stand") === "stand"
      ? "стоит на подставке под серединой"
      : "висит на верёвке, привязанной к середине";
  const numbered = beam.numbers === false ? "" : ", их номера идут от середины с 1";
  const hooks = `с каждой стороны у него по ${beam.hooks} ${plural(beam.hooks, "крючку", "крючка", "крючков")}${numbered}`;
  const parts = [
    hooks,
    `${side("слева", -1)}; ${side("справа", 1)}`,
    tiltsRu[beam.tilt ?? "level"],
  ];
  return top
    ? `${[`${name} ${held}`, ...parts].map(capital).join(". ")}.`
    : `${name} (${[held, ...parts].join("; ")})`;
}

function describeRu(s: LeverScene, tongue: Tongue): string {
  const many = s.beams.length > 1;
  const out = s.beams.map((beam, i) => {
    const bare = many ? `${["первый", "второй", "третий"][i]} рычаг` : "рычаг";
    const label = beam.label && ownShort(tongue, beam.label, 3, `beams[${i}].label`);
    return beamRu(beam, label === undefined ? bare : `рычаг ${label}`, true, tongue);
  });
  if (many && s.beams.some((b) => b.label === undefined))
    out.unshift(`${s.beams.length === 2 ? "Два рычага" : "Три рычага"} рядом.`);
  return out.join(" ");
}

// --- drawing ----------------------------------------------------------------------------------

/**
 * How a beam is drawn: the step between its hooks, and how far it reaches left,
 * right, up and down from its middle.
 */
type Shape = {
  u: number;
  left: number;
  right: number;
  up: number;
  down: number;
  loads: LoadShape[];
};
type LoadShape = { load: Load; left: number; right: number; down: number; inner?: Shape };

function tiltSign(beam: Beam): number {
  const tilt = beam.tilt ?? "level";
  return tilt === "left" ? -1 : tilt === "right" ? 1 : 0;
}

/** hookAt is where a hook a hooks from the middle stands on a beam with step u, tipped by sign. */
function hookAt(a: number, u: number, sign: number): P {
  const t = sign * slope;
  return { x: a * u * Math.cos(t), y: a * u * Math.sin(t) };
}

/**
 * shapeOf measures a beam: the step that keeps neighbouring loads apart, and
 * the reach of all that hangs.
 */
function shapeOf(beam: Beam): Shape {
  const loads: LoadShape[] = beam.loads.map((load) => {
    if (load.beam) {
      const inner = shapeOf(load.beam);
      return {
        load,
        left: inner.left,
        right: inner.right,
        down: subDrop + inner.up + inner.down,
        inner,
      };
    }
    const k = load.things!.length;
    return { load, left: thingSize / 2, right: thingSize / 2, down: drop + k * pitch };
  });
  const sorted = [...loads].sort((a, b) => a.load.at - b.load.at);
  let u = 30;
  for (let i = 1; i < sorted.length; i++) {
    const a = sorted[i - 1]!;
    const b = sorted[i]!;
    u = Math.max(u, (a.right + b.left + 10) / (b.load.at - a.load.at));
  }
  const sign = tiltSign(beam);
  const end = beam.hooks * u + 14;
  const sag = sign === 0 ? 0 : end * Math.sin(slope);
  let left = end;
  let right = end;
  let down = thick / 2 + sag;
  for (const l of loads) {
    const p = hookAt(l.load.at, u, sign);
    left = Math.max(left, -(p.x - l.left));
    right = Math.max(right, p.x + l.right);
    down = Math.max(down, p.y + thick / 2 + l.down);
  }
  const numbers = beam.numbers === false ? 0 : numberSize + 6;
  const up = thick / 2 + sag + numbers + ((beam.tilt ?? "level") === "ask" ? 30 : 0);
  return { u, left, right, up, down, loads };
}

function drawThings(pen: Pen, things: readonly Thing[], x: number, y: number): void {
  const bottom = y + drop + (things.length - 0.5) * pitch;
  pen.el("path", {
    d: `M${n(x)} ${n(y)}V${n(bottom - pitch / 2)}`,
    stroke: ink,
    "stroke-width": 1.5,
  });
  things.forEach((t, i) => {
    drawThing(pen, t, x, y + drop + (i + 0.5) * pitch, thingSize);
  });
}

/** drawBeam draws a beam with its middle at 0, 0, and all that hangs from it. */
function drawBeam(pen: Pen, beam: Beam, shape: Shape, string = false): void {
  const sign = tiltSign(beam);
  const t = sign * slope;
  const c = Math.cos(t);
  const sn = Math.sin(t);
  const end = beam.hooks * shape.u + 14;
  // The things hang first, so that the beam lies over their strings.
  for (const l of shape.loads) {
    const p = hookAt(l.load.at, shape.u, sign);
    if (l.inner) {
      const top = p.y + subDrop + l.inner.up;
      pen.el("path", {
        d: `M${n(p.x)} ${n(p.y)}V${n(top)}`,
        stroke: ink,
        "stroke-width": 1.5,
      });
      const sub = pen.sub();
      drawBeam(sub, l.load.beam!, l.inner);
      pen.place(sub, p.x, top);
    } else drawThings(pen, l.load.things!, p.x, p.y);
  }
  const corner = (x: number, y: number): P => ({ x: x * c - y * sn, y: x * sn + y * c });
  pen.el("path", {
    class: "beam",
    d: poly([
      corner(-end, -thick / 2),
      corner(end, -thick / 2),
      corner(end, thick / 2),
      corner(-end, thick / 2),
    ]),
    fill: colors.brown.fill,
    stroke: ink,
    "stroke-width": outline,
    "stroke-linejoin": "round",
  });
  for (let h = 1; h <= beam.hooks; h++)
    for (const side of [-1, 1]) {
      const p = hookAt(side * h, shape.u, sign);
      pen.el("circle", {
        class: "hook",
        cx: p.x,
        cy: p.y,
        r: 2.5,
        fill: "#ffffff",
        stroke: ink,
        "stroke-width": 1.5,
      });
      if (beam.numbers !== false) {
        const q = { x: p.x + sn * (thick / 2 + 10), y: p.y - c * (thick / 2 + 10) };
        pen.text(q.x, q.y, String(h), { size: numberSize, weight: 600 });
      }
    }
  pen.el("circle", { cx: 0, cy: 0, r: 3.5, fill: ink });
  if ((beam.tilt ?? "level") === "ask")
    pen.text(string ? 16 : 0, -(thick / 2 + numberSize + 18), "?", {
      size: 24,
      fill: colors.red.dark,
    });
}

/** Placed is a beam in the picture: where its middle is, and the top and the foot of its row. */
type Placed = { beam: Beam; shape: Shape; x: number; top: number; from: number; foot: number };

/** How wide the picture of several beams is on a narrow sheet at most, before they stand in rows. */
const narrowWidth = 424;

/**
 * layout puts the beams side by side, each with its stand or its string, their tops on one line; on
 * a narrow sheet where their numbers would come out small so, one under another.
 */
function layout(
  s: LeverScene,
  narrow = false,
): { placed: Placed[]; width: number; height: number } {
  const one = rowOf(s.beams, margin);
  if (!narrow || one.width <= narrowWidth) return one;
  let height = margin;
  let width = 0;
  const placed = s.beams.flatMap((beam) => {
    const row = rowOf([beam], height);
    height = row.height - margin + gap;
    width = Math.max(width, row.width);
    return row.placed;
  });
  return { placed, width, height: height - gap + margin };
}

/** rowOf puts beams side by side below a line; height is the whole picture's if nothing follows. */
function rowOf(
  beams: readonly Beam[],
  from: number,
): { placed: Placed[]; width: number; height: number } {
  const shapes = beams.map((beam) => shapeOf(beam));
  const isString = (beam: Beam) => (beam.support ?? "stand") === "string";
  // The middles of the beams stand on one line, under the tallest reach above one.
  const middle =
    from + Math.max(...beams.map((beam, i) => (isString(beam) ? 40 : 0) + shapes[i]!.up));
  const placed: Placed[] = [];
  let x = margin;
  let deep = 0;
  beams.forEach((beam, i) => {
    const shape = shapes[i]!;
    const below = isString(beam) ? shape.down : standOf(shape) + 10;
    const label = beam.label === undefined ? 0 : labelSize + 10;
    deep = Math.max(deep, below + label);
    placed.push({ beam, shape, x: x + shape.left, top: middle, from, foot: 0 });
    x += shape.left + shape.right + gap;
  });
  const width = x - gap + margin;
  const foot = middle + deep;
  return { placed: placed.map((p) => ({ ...p, foot })), width, height: foot + margin };
}

/**
 * standOf is how far below its beam's middle a stand's foot stands: the things
 * hung on the beam stay clear of it.
 */
function standOf(shape: Shape): number {
  return Math.max(46, shape.down + 4);
}

/**
 * drawStand draws a stand under a beam's middle: a pivot on a post on a foot,
 * the foot's top height below the middle.
 */
function drawStand(pen: Pen, height: number): void {
  const style = {
    fill: colors.gray.fill,
    stroke: ink,
    "stroke-width": outline,
    "stroke-linejoin": "round",
  };
  pen.el("rect", { x: -4, y: 18, width: 8, height: height - 18, ...style });
  pen.el("rect", { class: "stand", x: -32, y: height, width: 64, height: 8, rx: 2, ...style });
  pen.el("path", {
    d: poly([
      { x: 0, y: thick / 2 - 1 },
      { x: 11, y: 21 },
      { x: -11, y: 21 },
    ]),
    ...style,
  });
}

function drawString(pen: Pen, top: number): void {
  pen.el("path", { d: `M0 0V${n(-top)}`, stroke: ink, "stroke-width": 1.5 });
  pen.el("path", {
    d: `M-30 ${n(-top)}H30`,
    stroke: ink,
    "stroke-width": 4,
    "stroke-linecap": "round",
  });
  let hatch = "";
  for (let x = -26; x <= 26; x += 8) hatch += `M${x} ${n(-top - 2)}l6 -7`;
  pen.el("path", { d: hatch, stroke: ink, "stroke-width": 1.5 });
}

// --- the check --------------------------------------------------------------------------------

function checkLoad(
  value: unknown,
  path: string,
  hooks: number,
  depth: number,
  problems: Problems,
): void {
  if (!isObj(value)) {
    problems.push(`${path}: must be an object with at and things, or at and beam`);
    return;
  }
  only(value, ["at", "things", "beam"], path, problems, "a load");
  const at = int(value.at, `${path}.at`, problems, -hooks, hooks);
  if (at === 0)
    problems.push(
      `${path}.at: a load hangs on a hook, left below 0 or right above it, not at the middle`,
    );
  if ((value.things === undefined) === (value.beam === undefined)) {
    problems.push(`${path}: a load is things or a beam; give one of them`);
    return;
  }
  if (value.beam !== undefined) {
    if (depth >= deepest) problems.push(`${path}.beam: beams hang at most ${deepest} deep`);
    else checkBeam(value.beam, `${path}.beam`, depth + 1, problems);
    return;
  }
  list(value.things, `${path}.things`, problems, 1, mostThings).forEach((t, k) => {
    const at = `${path}.things[${k}]`;
    const before = problems.length;
    checkThing(t, at, problems);
    if (problems.length > before) return;
    if (isObj(t) && (t.ask === true || t.empty === true))
      problems.push(`${at}: a hook holds things: a weight marked "?" stands for an unknown`);
    else {
      const small = smallText(t as Thing, thingSize, at);
      if (small) problems.push(small);
    }
  });
}

function checkBeam(value: unknown, path: string, depth: number, problems: Problems): void {
  if (!isObj(value)) {
    problems.push(`${path}: must be an object with hooks and loads`);
    return;
  }
  only(value, ["hooks", "loads", "tilt", "support", "label", "numbers"], path, problems, "a beam");
  const hooks = int(value.hooks, `${path}.hooks`, problems, 1, mostHooks);
  if (value.tilt !== undefined) oneOf(value.tilt, tilts, `${path}.tilt`, problems);
  if (value.support !== undefined) {
    if (depth > 1) problems.push(`${path}.support: a smaller beam hangs by its middle from a hook`);
    else oneOf(value.support, supports, `${path}.support`, problems);
  }
  if (value.label !== undefined) text(value.label, `${path}.label`, problems, 3);
  if (value.numbers !== undefined && typeof value.numbers !== "boolean")
    problems.push(`${path}.numbers: must be true or false`);
  const before = problems.length;
  const loads = list(value.loads, `${path}.loads`, problems, 1, 2 * mostHooks);
  loads.forEach((load, j) => {
    checkLoad(load, `${path}.loads[${j}]`, hooks, depth, problems);
  });
  if (problems.length > before) return;
  const ats = (loads as Load[]).map((l) => l.at);
  ats.forEach((a, j) => {
    if (ats.indexOf(a) !== j)
      problems.push(
        `${path}.loads[${j}].at: hook ${a} holds loads[${ats.indexOf(a)}] already; hang its things there`,
      );
  });
}

function checkFacts(s: LeverScene, value: unknown, problems: Problems): void {
  if (!isObj(value)) {
    problems.push("facts: must hold weights");
    return;
  }
  only(value, ["weights"], "facts", problems, "the facts");
  const unknowns = unknownsOf(s);
  list(value.weights, "facts.weights", problems, 1, 12).forEach((w, i) => {
    const path = `facts.weights[${i}]`;
    if (!isObj(w)) {
      problems.push(`${path}: must be a thing and a weight`);
      return;
    }
    only(w, ["thing", "weight"], path, problems, "a weight of the facts");
    const before = problems.length;
    checkThing(w.thing, `${path}.thing`, problems);
    if (problems.length === before && !unknowns.some((t) => sameThing(t, w.thing as Thing)))
      problems.push(
        `${path}.thing: no beam holds ${article(wordOf(w.thing as Thing))} of unknown weight`,
      );
    int(w.weight, `${path}.weight`, problems, 1, 10000);
  });
}

/**
 * checkMoments proves the picture: the beams drawn level must balance
 * together, with the weights known, and give every thing worked out a
 * weight above 0; and a beam drawn tipped must tip that way once its
 * weights are worked out.
 */
function checkMoments(s: LeverScene, problems: Problems): void {
  const weighed = weigh(s, s.facts?.weights ?? []);
  if (weighed.contradiction) {
    problems.push(
      "beams: the beams drawn level cannot all balance, with things alike weighing the same",
    );
    return;
  }
  for (const t of unknownsOf(s)) {
    const v = weighed.values.get(keyOf(t));
    if (v !== undefined && v.p <= 0)
      problems.push(
        `beams: ${article(wordOf(t))} would weigh ${v.q === 1 ? v.p : `${v.p}/${v.q}`}, and a thing weighs more than 0`,
      );
  }
  for (const { beam, path } of beamsOf(s)) {
    const tilt = beam.tilt ?? "level";
    if (tilt !== "left" && tilt !== "right") continue;
    const m = evaluate(momentOf(beam), weighed);
    if (m !== undefined && tipOf(m) !== tilt)
      problems.push(
        `${path}.tilt: the moments make it ${tipOf(m) === "level" ? "level" : `tip ${tipOf(m)}`}, not ${tilt}`,
      );
  }
}

function check(scene: Obj, problems: Problems): void {
  list(scene.beams, "beams", problems, 1, mostBeams).forEach((beam, i) => {
    checkBeam(beam, `beams[${i}]`, 1, problems);
  });
  if (problems.length > 0) return;
  const s = scene as unknown as LeverScene;
  if (scene.facts !== undefined) checkFacts(s, scene.facts, problems);
  if (problems.length > 0) return;
  const labels = s.beams.flatMap((b) => (b.label === undefined ? [] : [b.label]));
  if (new Set(labels).size < labels.length) problems.push("beams: two beams share a label");
  checkMoments(s, problems);
  const { width } = layout(s);
  if (width > widest + 2 * margin)
    problems.push(
      `scene: the picture would be ${Math.round(width)} px wide, more than ${widest + 2 * margin}; use fewer hooks or beams`,
    );
}

/** lever is the kind of beams with hooks, the things hung on them, and mobiles of beams. */
export const lever: Kind = {
  kind: "lever",
  members: ["kind", "beams", "facts"],
  languages: ["en", "ru"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    check(scene, problems);
  },
  draw(scene: Obj, pen: Pen) {
    const s = scene as unknown as LeverScene;
    const { placed, width, height } = layout(s, pen.tongue.narrow);
    for (const p of placed) {
      const sub = pen.sub();
      const string = (p.beam.support ?? "stand") === "string";
      if (string) drawString(sub, p.top - p.from - 4);
      else drawStand(sub, standOf(p.shape));
      drawBeam(sub, p.beam, p.shape, string);
      pen.place(sub, p.x, p.top);
      if (p.beam.label !== undefined)
        pen.text(p.x, p.foot - labelSize / 2, pen.tongue.own(p.beam.label), {
          size: labelSize,
        });
    }
    return { width, height };
  },
  describe(scene: Obj, tongue: Tongue = english) {
    const s = scene as unknown as LeverScene;
    return tongue.lang === "ru" ? describeRu(s, tongue) : describe(s);
  },
};
