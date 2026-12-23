import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, type Lang, type Tongue } from "../lang.ts";
import { type Pen, textWidth } from "../pen.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems, text } from "../read.ts";
import { colorsRu, coloured, counted, listRu, noun } from "../ru.ts";
import { type ColorName, colors, ink, outline, textOn } from "../style.ts";
import { n, poly } from "../svg.ts";
import { checkThing, drawThing, type Thing, nounOf as thingNoun, wordOf } from "../things.ts";
import { article, capital, listOf } from "../words.ts";
import { type Graph, keyOf, type Rules } from "./states-parts.ts";

/**
 * States: a diagram of states joined by arrows, or cards of rules that change a row of symbols.
 * A symbol is a letter on a card, an object, a bead or a shape. A state shows its symbol in a
 * circle; an arrow goes from a state to a state, or back to itself as a loop, and may show a
 * symbol as its label — every arrow or none. A walk starts at the state the start arrow points
 * to, or at any state when there is none, follows arrows, and ends at a state with a double ring,
 * or anywhere when none has one; it writes the labels of the arrows it follows, or, when they have
 * none, the symbols of the states it passes, the first among them. The states stand in a ring, the
 * first at the left and the rest clockwise, or at places of a grid.
 *
 * A card of rules turns a run of one to three symbols into up to four, or into nothing. In mode
 * "one" a step uses one card at one place of the row; in mode "all" a step turns every symbol of
 * the row at once by the card that starts from it, and keeps a symbol no card starts from. word is
 * the row the steps start from. kept, in mode "all", words the rule by the symbols the cards
 * change and says the rest stay; without it the rule says every symbol of the row changes.
 *
 * strip is a row of symbols drawn beneath: a strip a walk wrote with "?" for one symbol hidden, or,
 * beside cards, the row to make. A scene of a strip alone is a picture option: a strip a task
 * offers among others.
 */
export type Sym = Thing;
export type Mark = Sym | { ask: true };
export type Place = [number, number];
export type Arrow = { from: number; to: number; label?: Sym };
export type Card = { from: Sym[]; to: Sym[] };
export type StatesScene = {
  kind: "states";
  states?: Sym[];
  places?: Place[];
  arrows?: Arrow[];
  start?: number;
  ends?: number[];
  rules?: Card[];
  mode?: "one" | "all";
  kept?: true;
  word?: Sym[];
  strip?: Mark[];
};

type XY = { x: number; y: number };
type Box = { x: number; y: number; w: number; h: number };

const fewestStates = 2;
const mostStates = 8;
const mostArrows = 24;
const mostCards = 6;
const mostFrom = 3;
const mostTo = 4;
const mostRow = 12;
const widestPlace = 4;
const highestPlace = 3;
const longestCard = 2;
/** The radius of a state's circle, and the step of the grid of places. */
const stateR = 30;
const step = 130;
const labelSize = 18;
const captionSize = 16;
const rowItem = 44;
const rowPitch = 50;
const cardItem = 34;
const cardPitch = 40;
const cardArrow = 36;
const cardPad = 10;
const cardHeight = 56;
const gap = 14;
const widest = 640 - 2 * margin;
/** How far a line keeps from a state it does not touch, and from a label that is not its own. */
const clearance = 4;

// --- reading the scene -------------------------------------------------------------------------

/** checkSym records what is wrong with a symbol: a card of a letter or two, an object, a bead, a shape. */
function checkSym(value: unknown, path: string, problems: Problems): void {
  const before = problems.length;
  checkThing(value, path, problems);
  if (problems.length > before) return;
  const t = value as Exclude<Thing, string> | string;
  if (typeof t === "string") return;
  if ("weight" in t || "ask" in t || "empty" in t)
    problems.push(`${path}: a symbol is a card, an object id, a ball or a shape`);
  else if ("card" in t) text(t.card, `${path}.card`, problems, longestCard);
  else if ("label" in t && t.label !== undefined)
    problems.push(`${path}.label: a symbol shows no label; use a card for a letter`);
}

function checkRow(
  value: unknown,
  path: string,
  problems: Problems,
  least: number,
  most: number,
  asks: number,
): void {
  const items = list(value, path, problems, least, most);
  let asked = 0;
  items.forEach((t, i) => {
    if (isObj(t) && t.ask === true && Object.keys(t).length === 1) {
      asked++;
      if (asked > asks)
        problems.push(
          asks === 0
            ? `${path}[${i}]: "?" stands only in a strip beneath a diagram`
            : `${path}[${i}]: a strip hides one symbol at most`,
        );
      return;
    }
    checkSym(t, `${path}[${i}]`, problems);
  });
}

function checkStates(scene: Obj, problems: Problems): void {
  const states = list(scene.states, "states", problems, fewestStates, mostStates);
  states.forEach((t, i) => {
    checkSym(t, `states[${i}]`, problems);
  });
  const count = states.length;
  const keys = states.map((t, i) =>
    problems.some((p) => p.startsWith(`states[${i}]`)) ? "" : keyOf(t as Thing),
  );
  keys.forEach((k, i) => {
    if (k !== "" && keys.indexOf(k) !== i)
      problems.push(
        `states[${i}]: shows the same symbol as states[${keys.indexOf(k)}]; give each state its own`,
      );
  });
  if (scene.places !== undefined) {
    const places = list(scene.places, "places", problems, count, count);
    const seen = new Map<string, number>();
    places.forEach((p, i) => {
      const path = `places[${i}]`;
      if (!Array.isArray(p) || p.length !== 2) {
        problems.push(`${path}: must be a place [x, y] of the grid, as [2, 1]`);
        return;
      }
      int(p[0], `${path}[0]`, problems, 0, widestPlace);
      int(p[1], `${path}[1]`, problems, 0, highestPlace);
      const key = `${p[0]},${p[1]}`;
      if (seen.has(key)) problems.push(`${path}: is the place of states[${seen.get(key)}] too`);
      seen.set(key, i);
    });
  }
  const arrows = list(scene.arrows, "arrows", problems, 1, mostArrows);
  const pairs = new Map<string, number>();
  let labels = 0;
  arrows.forEach((a, k) => {
    const path = `arrows[${k}]`;
    if (!isObj(a)) {
      problems.push(`${path}: must be an arrow {from, to}`);
      return;
    }
    only(a, ["from", "to", "label"], path, problems, "an arrow");
    int(a.from, `${path}.from`, problems, 0, count - 1);
    int(a.to, `${path}.to`, problems, 0, count - 1);
    if (a.label !== undefined) {
      labels++;
      checkSym(a.label, `${path}.label`, problems);
    }
    const key = `${a.from}>${a.to}`;
    if (pairs.has(key))
      problems.push(`${path}: goes the way arrows[${pairs.get(key)}] goes; draw each arrow once`);
    pairs.set(key, k);
  });
  if (labels > 0 && labels < arrows.length) problems.push("arrows: label every arrow, or none");
  if (scene.start !== undefined) int(scene.start, "start", problems, 0, count - 1);
  if (scene.ends !== undefined) {
    const ends = list(scene.ends, "ends", problems, 1, count);
    ends.forEach((e, i) => {
      int(e, `ends[${i}]`, problems, 0, count - 1);
      if (ends.indexOf(e) !== i) problems.push(`ends[${i}]: names states[${String(e)}] twice`);
    });
  }
}

function checkRules(scene: Obj, problems: Problems): void {
  const start = problems.length;
  const cards = list(scene.rules, "rules", problems, 1, mostCards);
  const mode =
    scene.mode === undefined ? "one" : oneOf(scene.mode, ["one", "all"], "mode", problems);
  const seen = new Map<string, number>();
  cards.forEach((c, k) => {
    const path = `rules[${k}]`;
    if (!isObj(c)) {
      problems.push(`${path}: must be a card {from, to}`);
      return;
    }
    only(c, ["from", "to"], path, problems, "a card");
    const before = problems.length;
    checkRow(c.from, `${path}.from`, problems, 1, mostFrom, 0);
    checkRow(c.to, `${path}.to`, problems, 0, mostTo, 0);
    if (problems.length > before) return;
    const from = (c.from as Thing[]).map((t) => keyOf(t)).join("|");
    const to = (c.to as Thing[]).map((t) => keyOf(t)).join("|");
    if (from === to) problems.push(`${path}: changes nothing; its two sides must differ`);
    if (mode === "all") {
      if ((c.from as unknown[]).length !== 1)
        problems.push(`${path}.from: in mode "all" a card starts from one symbol`);
      else if (seen.has(from))
        problems.push(
          `${path}.from: rules[${seen.get(from)}] starts from it too; in mode "all" one card each`,
        );
    }
    seen.set(from, k);
  });
  if (scene.word === undefined) problems.push("word: cards of rules need the row they start from");
  else checkRow(scene.word, "word", problems, 1, mostRow, 0);
  if (scene.kept !== undefined) checkKept(scene, mode, problems.length === start, problems);
}

/** checkKept refuses kept where no symbol stays: in mode "one", or with a card for every symbol. */
function checkKept(scene: Obj, mode: string, sound: boolean, problems: Problems): void {
  if (scene.kept !== true) problems.push("kept: must be true, or left out");
  else if (mode !== "all")
    problems.push('kept: says what a step of mode "all" keeps; set mode "all"');
  else if (sound && keptOf(scene as unknown as StatesScene).length === 0)
    problems.push(
      "kept: a card starts from every symbol the row can hold, so none stays; leave it out",
    );
}

/** keptOf is each symbol the row can hold that no card starts from, once. */
function keptOf(s: StatesScene): Sym[] {
  const changed = new Set(s.rules!.map((c) => keyOf(c.from[0]!)));
  const out = new Map<string, Sym>();
  for (const t of [...s.word!, ...s.rules!.flatMap((c) => c.to)])
    if (!changed.has(keyOf(t))) out.set(keyOf(t), t);
  return [...out.values()];
}

// --- the graph and the rules, as the reckoning reads them ------------------------------------

/** graphOf is the scene's diagram as keys of its symbols. */
export function graphOf(s: StatesScene): Graph {
  return {
    looks: s.states!.map((t) => keyOf(t)),
    arrows: s.arrows!.map((a) => ({
      from: a.from,
      to: a.to,
      ...(a.label === undefined ? {} : { label: keyOf(a.label) }),
    })),
    ...(s.start === undefined ? {} : { start: s.start }),
    ...(s.ends === undefined ? {} : { ends: s.ends }),
  };
}

/** rulesOf is the scene's cards and mode as keys of their symbols. */
export function rulesOf(s: StatesScene): Rules {
  return {
    cards: s.rules!.map((c) => ({
      from: c.from.map((t) => keyOf(t)),
      to: c.to.map((t) => keyOf(t)),
    })),
    mode: s.mode ?? "one",
  };
}

/** rowOf is a row of symbols as keys, "?" for the one a strip hides. */
export function rowOf(row: readonly Mark[]): string[] {
  return row.map((t) => keyOf(t as Thing));
}

/** symbolsOf is every different symbol a walk can write, in the order the scene first shows them. */
export function symbolsOf(s: StatesScene): Sym[] {
  const all = (s.arrows ?? []).some((a) => a.label !== undefined)
    ? s.arrows!.map((a) => a.label!)
    : (s.states ?? []);
  const keys = all.map((t) => keyOf(t));
  return all.filter((_, i) => keys.indexOf(keys[i]!) === i);
}

// --- the layout of a diagram ------------------------------------------------------------------

type Curve = {
  /** The path drawn, its head's tip and the way it points, and points along it for clearances. */
  d: string;
  tip: XY;
  dir: XY;
  along: XY[];
  /** Where the label stands, and the box it takes. */
  label?: Box;
};

type Diagram = {
  centres: readonly XY[];
  curves: Curve[];
  start?: { from: XY; to: XY; word: Box };
  box: Box;
  problems: string[];
};

const add = (a: XY, b: XY): XY => ({ x: a.x + b.x, y: a.y + b.y });
const sub = (a: XY, b: XY): XY => ({ x: a.x - b.x, y: a.y - b.y });
const times = (a: XY, k: number): XY => ({ x: a.x * k, y: a.y * k });
const len = (a: XY) => Math.hypot(a.x, a.y);
const unit = (a: XY): XY => times(a, 1 / (len(a) || 1));
const turn = (a: XY, deg: number): XY => {
  const t = (deg * Math.PI) / 180;
  return { x: a.x * Math.cos(t) - a.y * Math.sin(t), y: a.x * Math.sin(t) + a.y * Math.cos(t) };
};

function quad(p0: XY, c: XY, p2: XY, t: number): XY {
  const u = 1 - t;
  return add(add(times(p0, u * u), times(c, 2 * u * t)), times(p2, t * t));
}

function cubic(p0: XY, c1: XY, c2: XY, p3: XY, t: number): XY {
  const u = 1 - t;
  return add(
    add(times(p0, u * u * u), times(c1, 3 * u * u * t)),
    add(times(c2, 3 * u * t * t), times(p3, t * t * t)),
  );
}

const samples = (at: (t: number) => XY) => Array.from({ length: 25 }, (_, i) => at(i / 24));

function boxAround(c: XY, w: number, h: number): Box {
  return { x: c.x - w / 2, y: c.y - h / 2, w, h };
}

function meets(a: Box, b: Box, pad = 0): boolean {
  return (
    a.x < b.x + b.w + pad && b.x < a.x + a.w + pad && a.y < b.y + b.h + pad && b.y < a.y + a.h + pad
  );
}

/** offBox is how far a point lies from a box: 0 inside it. */
function offBox(p: XY, b: Box): number {
  const dx = Math.max(b.x - p.x, 0, p.x - b.x - b.w);
  const dy = Math.max(b.y - p.y, 0, p.y - b.y - b.h);
  return Math.hypot(dx, dy);
}

/** labelBox is the box an arrow's label takes, centred at c. */
function labelBox(t: Sym, c: XY): Box {
  if (typeof t === "object" && "card" in t)
    return boxAround(c, Math.max(28, textWidth(t.card, labelSize) + 14), 28);
  return boxAround(c, 36, 36);
}

/** ringOf sets n states in a ring, the first at the left, so wide that no chord meets a state. */
function ringOf(count: number): XY[] {
  const radius =
    count === 2 ? 100 : Math.max(95 + 10 * count, 62 / (1 - Math.cos((2 * Math.PI) / count)));
  const turnBy = count === 2 ? 0 : 180 / count;
  return Array.from({ length: count }, (_, i) => {
    const a = ((180 + turnBy + (i * 360) / count) * Math.PI) / 180;
    return { x: radius * Math.cos(a), y: radius * Math.sin(a) };
  });
}

/** outward is the way from the middle of the states to a state, up for a state at the middle. */
function outward(centres: readonly XY[], i: number): XY {
  const mid = times(
    centres.reduce((s, c) => add(s, c), { x: 0, y: 0 }),
    1 / centres.length,
  );
  const d = sub(centres[i]!, mid);
  return len(d) < 1 ? { x: 0, y: -1 } : unit(d);
}

function curveOf(s: StatesScene, centres: readonly XY[], k: number): Curve {
  const a = s.arrows![k]!;
  const from = centres[a.from]!;
  const to = centres[a.to]!;
  if (a.from === a.to) {
    const d = outward(centres, a.from);
    const p0 = add(from, times(turn(d, -38), stateR));
    const p3 = add(from, times(turn(d, 38), stateR + 2));
    const c1 = add(from, times(turn(d, -46), stateR * 3.5));
    const c2 = add(from, times(turn(d, 46), stateR * 3.5));
    const tip = p3;
    return {
      d: `M${n(p0.x)} ${n(p0.y)}C${n(c1.x)} ${n(c1.y)} ${n(c2.x)} ${n(c2.y)} ${n(tip.x)} ${n(tip.y)}`,
      tip,
      dir: unit(sub(p3, c2)),
      along: samples((t) => cubic(p0, c1, c2, p3, t)),
    };
  }
  const u = unit(sub(to, from));
  const back = s.arrows!.some((b) => b.from === a.to && b.to === a.from);
  if (back) {
    const left = { x: u.y, y: -u.x };
    const bulge = Math.min(26, Math.max(16, 0.16 * len(sub(to, from))));
    const c = add(times(add(from, to), 0.5), times(left, bulge * 2));
    const p0 = add(from, times(unit(sub(c, from)), stateR));
    const p2 = add(to, times(unit(sub(c, to)), stateR + 2));
    return {
      d: `M${n(p0.x)} ${n(p0.y)}Q${n(c.x)} ${n(c.y)} ${n(p2.x)} ${n(p2.y)}`,
      tip: p2,
      dir: unit(sub(p2, c)),
      along: samples((t) => quad(p0, c, p2, t)),
    };
  }
  const p0 = add(from, times(u, stateR));
  const p2 = sub(to, times(u, stateR + 2));
  return {
    d: `M${n(p0.x)} ${n(p0.y)}L${n(p2.x)} ${n(p2.y)}`,
    tip: p2,
    dir: u,
    along: samples((t) => add(p0, times(sub(p2, p0), t))),
  };
}

/** clearOf tells whether a box keeps clear of the states, the other curves and the boxes taken. */
function clearOf(
  box: Box,
  centres: readonly XY[],
  curves: readonly Curve[],
  own: number,
  taken: readonly Box[],
): boolean {
  return (
    centres.every((c) => offBox(c, box) > stateR + clearance) &&
    curves.every((c, k) => k === own || c.along.every((p) => offBox(p, box) > clearance)) &&
    taken.every((t) => !meets(box, t, clearance))
  );
}

/** labelAt places an arrow's label on it: the middle first, then nearer either end. */
function labelAt(
  s: StatesScene,
  centres: readonly XY[],
  curves: readonly Curve[],
  k: number,
  taken: readonly Box[],
): Box | undefined {
  const a = s.arrows![k]!;
  const c = curves[k]!;
  if (a.from === a.to) {
    const d = outward(centres, a.from);
    const apex = c.along[12]!;
    const size = labelBox(a.label!, apex);
    const reach = Math.abs(d.x) * (size.w / 2) + Math.abs(d.y) * (size.h / 2) + 3;
    const box = labelBox(a.label!, add(apex, times(d, reach)));
    return clearOf(box, centres, curves, k, taken) ? box : undefined;
  }
  for (const at of [12, 9, 15, 7, 17]) {
    const box = labelBox(a.label!, c.along[at]!);
    if (clearOf(box, centres, curves, k, taken)) return box;
  }
  return undefined;
}

function diagramAt(s: StatesScene, centres: readonly XY[], w: Words): Diagram {
  const problems: string[] = [];
  const curves = s.arrows!.map((_, k) => curveOf(s, centres, k));
  s.arrows!.forEach((a, k) => {
    centres.forEach((c, j) => {
      if (j === a.from || j === a.to) return;
      if (curves[k]!.along.some((p) => len(sub(p, c)) < stateR + clearance))
        problems.push(
          s.places
            ? `arrows[${k}]: runs over states[${j}]; set the states so that it runs clear of it`
            : `arrows[${k}]: runs over states[${j}] in the ring; give the states places, or draw fewer arrows`,
        );
    });
  });
  const taken: Box[] = [];
  s.arrows!.forEach((a, k) => {
    if (a.label === undefined) return;
    const box = labelAt(s, centres, curves, k, taken);
    if (box) {
      curves[k]!.label = box;
      taken.push(box);
    } else
      problems.push(
        `arrows[${k}].label: has no room clear of the other arrows and labels; set the states apart`,
      );
  });
  const start = s.start === undefined ? undefined : startAt(s, centres, curves, taken, w);
  if (s.start !== undefined && !start)
    problems.push("start: the start arrow has no room beside its state; set the states apart");
  const points = [
    ...centres.flatMap((c) => [sub(c, { x: stateR, y: stateR }), add(c, { x: stateR, y: stateR })]),
    ...curves.flatMap((c) => c.along),
    ...taken.flatMap((b) => [
      { x: b.x, y: b.y },
      { x: b.x + b.w, y: b.y + b.h },
    ]),
    ...(start
      ? [
          start.from,
          { x: start.word.x, y: start.word.y },
          { x: start.word.x + start.word.w, y: start.word.y + start.word.h },
        ]
      : []),
  ];
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const box = {
    x: Math.min(...xs) - 2,
    y: Math.min(...ys) - 2,
    w: Math.max(...xs) - Math.min(...xs) + 4,
    h: Math.max(...ys) - Math.min(...ys) + 4,
  };
  return { centres, curves, ...(start ? { start } : {}), box, problems };
}

/** startAt finds the start arrow a way into its state clear of everything else, outward first. */
function startAt(
  s: StatesScene,
  centres: readonly XY[],
  curves: readonly Curve[],
  taken: readonly Box[],
  said: Words,
): Diagram["start"] {
  const i = s.start!;
  const out = outward(centres, i);
  const looped = s.arrows!.some((a) => a.from === i && a.to === i);
  const turns = looped
    ? [70, -70, 110, -110, 150, -150, 180]
    : [0, 45, -45, 90, -90, 135, -135, 180];
  const w = textWidth(said.start, captionSize) + 6;
  const h = captionSize + 6;
  for (const t of turns) {
    const d = turn(out, t);
    const to = add(centres[i]!, times(d, stateR + 3));
    const from = add(centres[i]!, times(d, stateR + 40));
    const reach = Math.abs(d.x) * (w / 2) + Math.abs(d.y) * (h / 2) + 2;
    const word = boxAround(add(from, times(d, reach)), w, h);
    const line = samples((k) => add(from, times(sub(to, from), k * 0.85)));
    const clear =
      clearOf(word, centres, curves, -1, taken) &&
      line.every(
        (p) =>
          centres.every((c, j) => j === i || len(sub(p, c)) > stateR + clearance) &&
          curves.every((c) => c.along.every((q) => len(sub(p, q)) > clearance + 2)) &&
          taken.every((b) => offBox(p, b) > clearance),
      );
    if (clear) return { from, to, word };
  }
  return undefined;
}

/**
 * diagramOf lays the diagram out: in a ring, or at the places of the grid, a step drawn smaller
 * when the picture would be too wide.
 */
function diagramOf(s: StatesScene, w: Words): Diagram {
  if (!s.places) return diagramAt(s, ringOf(s.states!.length), w);
  const xs = s.places.map((p) => p[0]);
  const span = Math.max(1, Math.max(...xs) - Math.min(...xs));
  let u = step;
  let out = diagramAt(
    s,
    s.places.map((p) => ({ x: p[0] * u, y: p[1] * u })),
    w,
  );
  for (let k = 0; k < 3 && out.box.w > widest; k++) {
    u -= (out.box.w - widest + 2) / span;
    out = diagramAt(
      s,
      s.places.map((p) => ({ x: p[0] * u, y: p[1] * u })),
      w,
    );
  }
  return out;
}

// --- the rows and cards ------------------------------------------------------------------------

function rowWidth(count: number): number {
  return count * rowPitch - (rowPitch - rowItem);
}

const nothingSize = 15;

/** sideWidth is how wide a side of a card is: its symbols, or the word for none. */
function sideWidth(count: number, w: Words): number {
  return count === 0
    ? textWidth(w.nothing, nothingSize) + 4
    : count * cardPitch - (cardPitch - cardItem);
}

function cardWidth(c: Card, w: Words): number {
  return cardPad * 2 + sideWidth(c.from.length, w) + cardArrow + sideWidth(c.to.length, w);
}

/** cardRows puts the cards in rows no wider than the picture, as many to a row as fit. */
function cardRows(cards: readonly Card[], said: Words): number[][] {
  const rows: number[][] = [];
  let width = 0;
  cards.forEach((c, k) => {
    const w = cardWidth(c, said);
    if (rows.length === 0 || width + gap + w > widest) {
      rows.push([k]);
      width = w;
    } else {
      rows[rows.length - 1]!.push(k);
      width += gap + w;
    }
  });
  return rows;
}

/**
 * Words are the fixed words a picture of states draws, in a language: the word of the start arrow,
 * the labels of the first row and of the goal, and the word on a card that turns a run into none.
 */
type Words = { start: string; first: string; goal: string; nothing: string };
const wordsOf: Record<Lang, Words> = {
  en: { start: "start", first: "Start:", goal: "Goal:", nothing: "nothing" },
  ru: { start: "старт", first: "Старт:", goal: "Цель:", nothing: "ничего" },
};
const rowLabel = (words: string) => textWidth(words, captionSize + 1) + 10;

// --- captions ----------------------------------------------------------------------------------

/** nounOf names what a row's symbols are: letters, beads, or pictures. */
function nounOf(syms: readonly Thing[]): string {
  if (syms.every((t) => typeof t === "object" && "card" in t)) return "letter";
  if (syms.every((t) => typeof t === "object" && "ball" in t)) return "bead";
  return "picture";
}

/** The Russian of what a row's symbols are: one of them as a sentence's object, and all of them. */
const symbolsRu: Record<string, { one: string; all: string }> = {
  letter: { one: "букву", all: "буквы" },
  bead: { one: "бусину", all: "бусины" },
  picture: { one: "картинку", all: "картинки" },
};

const beadRu = noun("f", "бусина", "бусины", "бусин", "бусины");

/** symsRu names every symbol like one, in the plural: "красные бусины", "карточки «A»". */
const symsRu = (t: Sym): string =>
  typeof t === "object" && "ball" in t ? coloured(t.ball, beadRu).pl : thingNoun(t).pl;

function captionsRu(s: StatesScene): string[] {
  if (s.states && stoppedIn(s)) return ["Путь шёл по стрелкам и остановился в двойном кружке."];
  if (s.states) {
    const labelled = s.arrows!.some((a) => a.label !== undefined);
    const noun = nounOf(labelled ? s.arrows!.map((a) => a.label!) : s.states);
    const what = symbolsRu[noun]!.one;
    const writes = labelled || s.strip !== undefined || noun !== "picture";
    const way = [
      ...(s.start === undefined ? [] : [`начинается у стрелки «${wordsOf.ru.start}»`]),
      ...(s.ends === undefined ? [] : ["заканчивается в двойном кружке"]),
    ];
    return [
      labelled
        ? `Путь идёт по стрелкам и записывает ${what} с каждой стрелки на пути.`
        : writes
          ? `Путь идёт по стрелкам и записывает ${what} каждого кружка на пути.`
          : "Каждый шаг — по одной стрелке.",
      ...(way.length > 0 ? [`Путь ${way.join(" и ")}.`] : []),
    ];
  }
  if (s.rules && s.kept) {
    const changed = listRu(s.rules.map((c) => symsRu(c.from[0]!)));
    const by = s.rules.length === 1 ? "своей карточке" : "своим карточкам";
    const all = symbolsRu[nounOf(s.rules.map((c) => c.from[0]!))]!.all;
    return [
      ...keptLines(
        [`За каждый шаг все ${changed} ряда сразу меняются по ${by}.`],
        [`За каждый шаг сразу меняются по ${by}`, `все ${changed} ряда.`],
        [`За каждый шаг сразу меняются все ${all}, с которых начинается карточка.`],
      ),
      "Остальное в ряду не меняется.",
    ];
  }
  if (s.rules) {
    const all = [...s.word!, ...s.rules.flatMap((c) => [...c.from, ...c.to])];
    return [
      (s.mode ?? "one") === "one"
        ? "Каждый шаг — одна карточка в одном месте ряда."
        : `Каждый шаг меняет сразу все ${symbolsRu[nounOf(all)]!.all} ряда, каждую по своей карточке.`,
    ];
  }
  return [];
}

/**
 * stoppedIn tells the picture of a walk that stopped, which a task walks back from: one ring of
 * arrows through every state, no start, one double ring, no labels and no strip. On such a ring a
 * walk has one way on from any state, so it writes nothing a task could ask, and the words say
 * where it stopped instead.
 */
function stoppedIn(s: StatesScene): boolean {
  const arrows = s.arrows!;
  if (s.start !== undefined || s.ends?.length !== 1 || s.strip !== undefined) return false;
  if (arrows.length !== s.states!.length || arrows.some((a) => a.label !== undefined)) return false;
  let at = 0;
  const seen = new Set<number>();
  for (let k = 0; k < arrows.length; k++) {
    const out = arrows.filter((a) => a.from === at);
    if (out.length !== 1 || seen.has(at)) return false;
    seen.add(at);
    at = out[0]!.to;
  }
  return at === 0;
}

/**
 * keptLines is the rule of cards with kept that fits the picture: the symbols the cards start from
 * named in one line, or in two, or else the kind of symbol they are.
 */
function keptLines(...ways: string[][]): string[] {
  const fits = (lines: string[]) => lines.every((l) => textWidth(l, captionSize) <= widest);
  return ways.find(fits) ?? ways[ways.length - 1]!;
}

/**
 * captionsOf is the rule a picture writes beneath it, in a line or two. A walk writes a word: of
 * labels, of the letters or beads of its states, or on a strip. A walk through pictures with no
 * strip, as a puppy's round a garden, only goes from one to the next, and its caption says that.
 */
export function captionsOf(s: StatesScene, lang: Lang = "en"): string[] {
  if (lang === "ru") return captionsRu(s);
  if (s.states && stoppedIn(s))
    return ["A walk followed the arrows and stopped at the double ring."];
  if (s.states) {
    const labelled = s.arrows!.some((a) => a.label !== undefined);
    const noun = nounOf(labelled ? s.arrows!.map((a) => a.label!) : s.states);
    const writes = labelled || s.strip !== undefined || noun !== "picture";
    const way = [
      ...(s.start === undefined ? [] : ["start at the start arrow"]),
      ...(s.ends === undefined ? [] : ["end at a double ring"]),
    ];
    return [
      labelled
        ? `A walk follows the arrows and writes the ${noun} on each arrow it takes.`
        : writes
          ? `A walk follows the arrows and writes the ${noun} of each state it passes.`
          : "Each step follows one arrow.",
      ...(way.length > 0 ? [`${capital(way.join(" and "))}.`] : []),
    ];
  }
  if (s.rules && s.kept) {
    const changed = listOf(s.rules.map((c) => symWord(c.from[0]!)));
    const noun = nounOf(s.rules.map((c) => c.from[0]!));
    return [
      ...keptLines(
        [`Each step changes every ${changed} of the row at once, by its card.`],
        ["Each step changes at once, by its card,", `every ${changed} of the row.`],
        [`Each step changes at once every ${noun} a card starts from, by its card.`],
      ),
      "The rest of the row stays as it is.",
    ];
  }
  if (s.rules) {
    const all = [...s.word!, ...s.rules.flatMap((c) => [...c.from, ...c.to])];
    return [
      (s.mode ?? "one") === "one"
        ? "Each step uses one card at one place of the row."
        : `Each step changes every ${nounOf(all)} of the row at once, by its card.`,
    ];
  }
  return [];
}

// --- the layout of the whole picture --------------------------------------------------------------

type Layout = {
  width: number;
  height: number;
  diagram?: Diagram & { dx: number; dy: number };
  cards: { x: number; y: number; k: number }[];
  word?: { x: number; y: number };
  captions: { x: number; y: number; words: string }[];
  strip?: { x: number; y: number; label?: string };
  problems: string[];
};

function layoutOf(s: StatesScene, lang: Lang = "en"): Layout {
  const said = wordsOf[lang];
  const problems: string[] = [];
  const parts: {
    w: number;
    h: number;
    tight?: boolean;
    place: (x: number, y: number) => void;
  }[] = [];
  const out: Layout = { width: 0, height: 0, cards: [], captions: [], problems };
  if (s.states) {
    const d = diagramOf(s, said);
    problems.push(...d.problems);
    parts.push({
      w: d.box.w,
      h: d.box.h,
      place: (x, y) => {
        out.diagram = { ...d, dx: x - d.box.x, dy: y - d.box.y };
      },
    });
  }
  if (s.rules) {
    const rows = cardRows(s.rules, said);
    rows.forEach((row) => {
      const w = row.reduce((t, k) => t + cardWidth(s.rules![k]!, said), 0) + gap * (row.length - 1);
      parts.push({
        w,
        h: cardHeight,
        place: (x, y) => {
          let at = x;
          for (const k of row) {
            out.cards.push({ x: at, y, k });
            at += cardWidth(s.rules![k]!, said) + gap;
          }
        },
      });
    });
    const w = rowLabel(said.first) + rowWidth(s.word!.length);
    parts.push({
      w,
      h: rowItem,
      place: (x, y) => {
        out.word = { x, y };
      },
    });
  }
  for (const [i, words] of captionsOf(s, lang).entries()) {
    const w = textWidth(words, captionSize);
    parts.push({
      w,
      h: captionSize + 6,
      tight: i > 0,
      place: (x, y) => {
        out.captions.push({ x: x + w / 2, y: y + (captionSize + 6) / 2, words });
      },
    });
  }
  if (s.strip) {
    const label = s.rules ? said.goal : undefined;
    const w = (label ? rowLabel(label) : 0) + rowWidth(s.strip.length);
    parts.push({
      w,
      h: rowItem,
      place: (x, y) => {
        out.strip = { x, y, ...(label ? { label } : {}) };
      },
    });
  }
  const width = Math.max(...parts.map((p) => p.w));
  let y = margin;
  parts.forEach((p, i) => {
    if (i > 0) y += p.tight ? 2 : gap;
    p.place(margin + (width - p.w) / 2, y);
    y += p.h;
  });
  out.width = width + 2 * margin;
  out.height = y + margin;
  return out;
}

// --- drawing -----------------------------------------------------------------------------------

function head(pen: Pen, tip: XY, dir: XY, size = 11): void {
  const side = { x: -dir.y, y: dir.x };
  pen.el("path", {
    d: poly([
      tip,
      add(sub(tip, times(dir, size)), times(side, size * 0.55)),
      sub(sub(tip, times(dir, size)), times(side, size * 0.55)),
    ]),
    fill: ink,
    stroke: ink,
    "stroke-width": 1.5,
    "stroke-linejoin": "round",
  });
}

/** drawSym draws a symbol at its natural size in a row, a card or a label. */
function drawSym(pen: Pen, t: Mark, c: XY, size: number): void {
  drawThing(pen, t as Thing, c.x, c.y, size);
}

function drawState(pen: Pen, t: Sym, c: XY, end: boolean): void {
  const card = typeof t === "object" && "card" in t;
  const fill = card && t.color ? colors[t.color].fill : "#ffffff";
  pen.el("circle", {
    class: "state",
    cx: c.x,
    cy: c.y,
    r: stateR,
    fill,
    stroke: ink,
    "stroke-width": outline,
  });
  if (end)
    pen.el("circle", {
      class: "end",
      cx: c.x,
      cy: c.y,
      r: stateR - 5,
      fill: "none",
      stroke: ink,
      "stroke-width": 2,
    });
  if (card) pen.text(c.x, c.y, t.card, { size: 24, fill: t.color ? textOn(t.color) : ink });
  else drawSym(pen, t, c, typeof t === "string" ? 36 : 34);
}

function drawLabel(pen: Pen, t: Sym, box: Box): void {
  const c = { x: box.x + box.w / 2, y: box.y + box.h / 2 };
  if (typeof t === "object" && "card" in t) {
    const color = t.color ?? "white";
    pen.el("rect", {
      class: "label",
      x: box.x,
      y: box.y,
      width: box.w,
      height: box.h,
      rx: 7,
      fill: colors[color].fill,
      stroke: ink,
      "stroke-width": 1.5,
    });
    pen.text(c.x, c.y, t.card, { size: labelSize, fill: textOn(color) });
    return;
  }
  pen.el("circle", {
    class: "label",
    cx: c.x,
    cy: c.y,
    r: box.w / 2,
    fill: "#ffffff",
    stroke: ink,
    "stroke-width": 1.5,
  });
  drawSym(pen, t, c, typeof t === "string" ? 26 : 24);
}

function drawDiagram(
  pen: Pen,
  s: StatesScene,
  d: NonNullable<Layout["diagram"]>,
  said: Words,
): void {
  const at = (p: XY): XY => ({ x: p.x + d.dx, y: p.y + d.dy });
  for (const c of d.curves) {
    const sub_ = pen.sub();
    sub_.el("path", {
      class: "arrow",
      d: c.d,
      fill: "none",
      stroke: ink,
      "stroke-width": outline,
      "stroke-linecap": "round",
    });
    head(sub_, c.tip, c.dir);
    pen.place(sub_, d.dx, d.dy);
  }
  if (d.start) {
    const from = at(d.start.from);
    const to = at(d.start.to);
    const dir = unit(sub(to, from));
    pen.el("path", {
      class: "start",
      d: `M${n(from.x)} ${n(from.y)}L${n(to.x - dir.x * 6)} ${n(to.y - dir.y * 6)}`,
      stroke: ink,
      "stroke-width": outline,
      "stroke-linecap": "round",
    });
    head(pen, to, dir);
    const w = d.start.word;
    pen.text(w.x + d.dx + w.w / 2, w.y + d.dy + w.h / 2, said.start, {
      size: captionSize,
      weight: 600,
    });
  }
  s.states!.forEach((t, i) => {
    drawState(pen, t, at(d.centres[i]!), s.ends?.includes(i) ?? false);
  });
  s.arrows!.forEach((a, k) => {
    const box = d.curves[k]!.label;
    if (a.label !== undefined && box)
      drawLabel(pen, a.label, { ...box, x: box.x + d.dx, y: box.y + d.dy });
  });
}

function drawRow(
  pen: Pen,
  row: readonly Mark[],
  x: number,
  y: number,
  size: number,
  pitch: number,
) {
  const beads = row.every((t) => typeof t === "object" && "ball" in t);
  if (beads && row.length > 1)
    pen.el("line", {
      x1: x + size / 2,
      y1: y + size / 2,
      x2: x + (row.length - 1) * pitch + size / 2,
      y2: y + size / 2,
      stroke: ink,
      "stroke-width": 2,
    });
  row.forEach((t, i) => {
    const c = { x: x + i * pitch + size / 2, y: y + size / 2 };
    const inner = pen.sub();
    drawSym(inner, t, c, size);
    pen.el("g", { class: "item" }, inner.markup());
  });
}

function drawCardOf(pen: Pen, c: Card, x: number, y: number, said: Words): void {
  pen.el("rect", {
    class: "rule",
    x,
    y,
    width: cardWidth(c, said),
    height: cardHeight,
    rx: 10,
    fill: "#ffffff",
    stroke: ink,
    "stroke-width": 2,
  });
  const mid = y + cardHeight / 2;
  let at = x + cardPad;
  c.from.forEach((t, i) => {
    drawSym(pen, t, { x: at + i * cardPitch + cardItem / 2, y: mid }, cardItem);
  });
  at += sideWidth(c.from.length, said);
  pen.el("line", {
    x1: at + 6,
    y1: mid,
    x2: at + cardArrow - 10,
    y2: mid,
    stroke: ink,
    "stroke-width": outline,
    "stroke-linecap": "round",
  });
  head(pen, { x: at + cardArrow - 5, y: mid }, { x: 1, y: 0 }, 10);
  at += cardArrow;
  if (c.to.length === 0)
    pen.text(at + sideWidth(0, said) / 2, mid, said.nothing, { size: nothingSize, weight: 600 });
  c.to.forEach((t, i) => {
    drawSym(pen, t, { x: at + i * cardPitch + cardItem / 2, y: mid }, cardItem);
  });
}

function drawScene(pen: Pen, s: StatesScene): { width: number; height: number } {
  const said = wordsOf[pen.tongue.lang];
  const l = layoutOf(s, pen.tongue.lang);
  if (l.diagram) drawDiagram(pen, s, l.diagram, said);
  for (const c of l.cards) drawCardOf(pen, s.rules![c.k]!, c.x, c.y, said);
  if (l.word) {
    pen.text(l.word.x, l.word.y + rowItem / 2, said.first, {
      size: captionSize + 1,
      anchor: "start",
    });
    drawRow(pen, s.word!, l.word.x + rowLabel(said.first), l.word.y, rowItem, rowPitch);
  }
  for (const c of l.captions) pen.text(c.x, c.y, c.words, { size: captionSize, weight: 500 });
  if (l.strip) {
    let x = l.strip.x;
    if (l.strip.label) {
      pen.text(x, l.strip.y + rowItem / 2, l.strip.label, {
        size: captionSize + 1,
        anchor: "start",
      });
      x += rowLabel(l.strip.label);
    }
    drawRow(pen, s.strip!, x, l.strip.y, rowItem, rowPitch);
  }
  return { width: l.width, height: l.height };
}

// --- words -------------------------------------------------------------------------------------

/** symWord names a symbol: a card by its letters, an object, a bead or a shape by its words. */
export function symWord(t: Mark): string {
  if (typeof t === "object" && "ask" in t) return "?";
  if (typeof t === "object" && "card" in t)
    return t.color ? `${t.card} on ${colors[t.color].word}` : t.card;
  if (typeof t === "object" && "ball" in t) return `${colors[t.ball].word} bead`;
  return wordOf(t);
}

/** theSym names a symbol of a state or a label as a sentence refers to it: "A", "the cat". */
function theSym(t: Sym): string {
  return typeof t === "object" && "card" in t ? symWord(t) : `the ${symWord(t)}`;
}

/** aSym names a symbol the first time: "A", "a cat". */
function aSym(t: Sym): string {
  return typeof t === "object" && "card" in t ? symWord(t) : article(symWord(t));
}

function sayRow(row: readonly Mark[]): string {
  return row.map((t) => symWord(t)).join(", ");
}

function describeDiagram(s: StatesScene): string {
  const states = s.states!;
  const arrows = s.arrows!;
  const out = [
    `A diagram of ${states.length} states and ${arrows.length} arrow${arrows.length === 1 ? "" : "s"}.`,
    `The states${s.places ? "" : ", clockwise round a ring,"} are ${listOf(states.map((t) => aSym(t)))}.`,
  ];
  const ways = arrows.map((a) => {
    const to = a.from === a.to ? "itself" : theSym(states[a.to]!);
    const label = a.label === undefined ? "" : `, labelled ${symWord(a.label)}`;
    return `from ${theSym(states[a.from]!)} to ${to}${label}`;
  });
  out.push(`Arrows go ${listOf(ways)}.`);
  if (s.start !== undefined) out.push(`The start arrow points to ${theSym(states[s.start]!)}.`);
  if (s.ends) {
    const ends = listOf(s.ends.map((i) => theSym(states[i]!)));
    out.push(`${capital(ends)} ${s.ends.length === 1 ? "has" : "have"} a double ring.`);
  }
  const words = captionsOf(s).join(" ");
  out.push(`Written beneath: ${words.slice(0, 1).toLowerCase()}${words.slice(1)}`);
  if (s.strip) out.push(`Beneath, a strip of ${s.strip.length}: ${sayRow(s.strip)}.`);
  return out.join(" ");
}

function describeRules(s: StatesScene): string {
  const cards = s.rules!;
  const say = (c: Card) =>
    `${sayRow(c.from)} becomes ${c.to.length === 0 ? "nothing" : sayRow(c.to)}`;
  const out = [
    `${cards.length} card${cards.length === 1 ? "" : "s"} of rules: ${cards.map((c) => say(c)).join("; ")}.`,
    `The row starts as ${sayRow(s.word!)}.`,
    ...captionsOf(s),
  ];
  if (s.strip) out.push(`The goal row: ${sayRow(s.strip)}.`);
  return out.join(" ");
}

// --- words in Russian --------------------------------------------------------------------------

const stateRu = noun("m", "кружок", "кружка", "кружков", "кружки");
const arrowRu = noun("f", "стрелка", "стрелки", "стрелок", "стрелки");
const cardRu = noun("f", "карточка", "карточки", "карточек", "карточки");

/** onRu is a colour after "на", as a letter's ground: "синем", "красном". */
function onRu(color: ColorName): string {
  const m = colorsRu[color].m;
  return `${m.slice(0, -2)}${m.endsWith("ий") ? "ем" : "ом"}`;
}

/** symRu names a symbol in Russian: a card by its letters, a bead, an object or a shape by its words. */
function symRu(t: Mark): string {
  if (typeof t === "object" && "ask" in t) return "знак вопроса";
  if (typeof t === "object" && "card" in t)
    return t.color ? `${t.card} на ${onRu(t.color)} фоне` : t.card;
  if (typeof t === "object" && "ball" in t) return `${colorsRu[t.ball].f} бусина`;
  return thingNoun(t).one;
}

function rowRu(row: readonly Mark[]): string {
  return row.map((t) => symRu(t)).join(", ");
}

/**
 * describeDiagramRu says a diagram in Russian. An arrow is said as the picture draws it, "лист →
 * гриб", so that every symbol stays in the nominative.
 */
function describeDiagramRu(s: StatesScene): string {
  const states = s.states!;
  const arrows = s.arrows!;
  const out = [
    `Схема: ${counted(states.length, stateRu)} и ${counted(arrows.length, arrowRu)}.`,
    `Кружки${s.places ? "" : " по кругу по часовой стрелке"}: ${listRu(states.map((t) => symRu(t)))}.`,
  ];
  const ways = arrows.map((a) => {
    const label = a.label === undefined ? "" : ` (на стрелке ${symRu(a.label)})`;
    return `${symRu(states[a.from]!)} → ${symRu(states[a.to]!)}${label}`;
  });
  out.push(`${arrows.length === 1 ? "Стрелка" : "Стрелки"}: ${listRu(ways)}.`);
  if (s.start !== undefined)
    out.push(`Стрелка «${wordsOf.ru.start}» указывает на кружок: ${symRu(states[s.start]!)}.`);
  if (s.ends) {
    const ends = listRu(s.ends.map((i) => symRu(states[i]!)));
    out.push(`${s.ends.length === 1 ? "Двойной кружок" : "Двойные кружки"}: ${ends}.`);
  }
  const words = captionsOf(s, "ru").join(" ");
  out.push(`Внизу написано: ${words.slice(0, 1).toLowerCase()}${words.slice(1)}`);
  if (s.strip) out.push(`Внизу ряд из ${s.strip.length}: ${rowRu(s.strip)}.`);
  return out.join(" ");
}

function describeRulesRu(s: StatesScene): string {
  const cards = s.rules!;
  const say = (c: Card) =>
    `${rowRu(c.from)} → ${c.to.length === 0 ? wordsOf.ru.nothing : rowRu(c.to)}`;
  const out = [
    `${counted(cards.length, cardRu)} с ${cards.length === 1 ? "правилом" : "правилами"}: ${cards.map((c) => say(c)).join("; ")}.`,
    `Начальный ряд: ${rowRu(s.word!)}.`,
    ...captionsOf(s, "ru"),
  ];
  if (s.strip) out.push(`Ряд-цель: ${rowRu(s.strip)}.`);
  return out.join(" ");
}

function describeStates(s: StatesScene, tongue: Tongue): string {
  if (tongue.lang === "ru") {
    if (s.states) return describeDiagramRu(s);
    if (s.rules) return describeRulesRu(s);
    return `Ряд из ${s.strip!.length}: ${rowRu(s.strip!)}.`;
  }
  if (s.states) return describeDiagram(s);
  if (s.rules) return describeRules(s);
  return `A strip of ${s.strip!.length}: ${sayRow(s.strip!)}.`;
}

// --- the kind ----------------------------------------------------------------------------------

export const states: Kind = {
  kind: "states",
  languages: ["en", "ru"],
  members: [
    "kind",
    "states",
    "places",
    "arrows",
    "start",
    "ends",
    "rules",
    "mode",
    "kept",
    "word",
    "strip",
  ],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    const before = problems.length;
    const diagram = scene.states !== undefined;
    const rules = scene.rules !== undefined;
    if (diagram && rules) {
      problems.push("rules: a scene is a diagram of states or cards of rules, not both");
      return;
    }
    if (!diagram)
      for (const m of ["places", "arrows", "start", "ends"])
        if (scene[m] !== undefined)
          problems.push(`${m}: belongs to a diagram, and the scene has no states`);
    if (!rules)
      for (const m of ["mode", "kept", "word"])
        if (scene[m] !== undefined)
          problems.push(`${m}: belongs to cards of rules, and the scene has none`);
    if (!diagram && !rules && scene.strip === undefined)
      problems.push("scene: must hold states, rules or a strip");
    if (problems.length > before) return;
    if (diagram) checkStates(scene, problems);
    if (rules) checkRules(scene, problems);
    if (scene.strip !== undefined)
      checkRow(scene.strip, "strip", problems, 1, mostRow, diagram ? 1 : 0);
    if (problems.length > before) return;
    problems.push(...layoutOf(scene as unknown as StatesScene).problems);
  },
  draw(scene: Obj, pen: Pen) {
    return drawScene(pen, scene as unknown as StatesScene);
  },
  describe(scene: Obj, tongue: Tongue = english) {
    return describeStates(scene as unknown as StatesScene, tongue);
  },
};
