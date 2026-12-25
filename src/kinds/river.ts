import { SceneError } from "../error.ts";
import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, narrowWide, type Tongue } from "../lang.ts";
import { isObject, objects } from "../objects.ts";
import type { Pen } from "../pen.ts";
import { textWidth } from "../pen.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems, text } from "../read.ts";
import { counted, formOf, type Gender, listRu, noun } from "../ru.ts";
import { colors, ink, outline, soft } from "../style.ts";
import { n } from "../svg.ts";
import { drawThing, nounOf } from "../things.ts";
import { article, capital, listOf } from "../words.ts";
import { ownShort } from "./spoken.ts";

/**
 * River: a river crossing. Characters — objects of the list — stand on the
 * two banks; a boat that holds `seats` of them, and at most `limit`
 * kilograms when it has one, waits at one bank. Each crossing takes one to
 * `seats` of those on the boat's bank to the other; the boat never crosses
 * empty, and when some characters carry an oar only they row, one of them
 * in every crossing. The rules, drawn as signs above, hold on both banks
 * after every crossing, those in the boat counted on the bank it reaches:
 * two characters may not stay together without a third; and where there
 * is any of one kind, there may not be more of another. Both hold once
 * everyone is across, or the crossing could never end. A
 * character may carry its weight in kilograms, or the minutes it takes to
 * cross: a crossing takes as long as its slowest rider. `log` lists the
 * crossings made so far from the picture, in order, each its riders; they
 * cross from the boat's bank, then back, and so on, and may break a rule.
 * The words name every character, rule and crossing the picture shows, and
 * never what comes next or how many crossings it takes. On a narrow sheet the
 * river is narrower and the riders of the log bear their labels below them.
 */
export type Side = "left" | "right";
export type Character = {
  thing: string;
  label?: string;
  rows?: boolean;
  weight?: number;
  time?: number;
  bank?: Side;
};
export type Apart = { apart: [number, number]; unless: number };
export type Outnumber = { more: string; than: string };
export type RiverRule = Apart | Outnumber;
export type RiverScene = {
  kind: "river";
  characters: Character[];
  boat: { seats: number; limit?: number; side?: Side };
  rules?: RiverRule[];
  log?: number[][];
};

/**
 * State is where everyone is: a bit for each character on the right bank,
 * the first character the lowest bit, and the boat's bank.
 */
export type State = { right: number; boat: Side };

/** The most characters a crossing may have, so that every state, at most 2 to the 9th, is tried. */
export const mostCharacters = 8;
const mostRules = 4;
const mostLog = 10;
const labelMost = 6;
const sides = ["left", "right"] as const;
const slotH = 72;
const sign = 34;

/** Look is how large a sheet draws the banks of two columns, the river and the boat, in pixels. */
type Look = {
  slot: number;
  /** pad is the room left of a bank's first column. */
  pad: number;
  bankW: number;
  riverW: number;
  emoji: number;
  /** oar is where a rower's oar lies from the rower's middle, and its size. */
  oar: { dx: number; dy: number; size: number };
  /** hull is a boat's width without its seats, and seat the width of each. */
  hull: number;
  seat: number;
  bench: number;
};
const wideLook: Look = {
  ...{ slot: 64, pad: 8, bankW: 144, riverW: 300, emoji: 40 },
  ...{ oar: { dx: 24, dy: 10, size: 22 }, hull: 46, seat: 26, bench: 18 },
};
const narrowLook: Look = {
  ...{ slot: 54, pad: 4, bankW: 116, riverW: narrowWide - 232, emoji: 36 },
  ...{ oar: { dx: 19, dy: 9, size: 17 }, hull: 34, seat: 21, bench: 15 },
};
const lookOf = (tongue: Tongue): Look => (tongue.narrow ? narrowLook : wideLook);

// --- the crossing's own working ----------------------------------------------------------------

const other = (side: Side): Side => (side === "left" ? "right" : "left");
const isApart = (r: RiverRule): r is Apart => "apart" in r;

/** startOf is the state the picture shows. */
export function startOf(s: RiverScene): State {
  const right = s.characters.reduce(
    (all, c, i) => all | ((c.bank ?? "left") === "right" ? 1 << i : 0),
    0,
  );
  return { right, boat: s.boat.side ?? "left" };
}

/** onBank lists the characters on a side in a state. */
export function onBank(s: RiverScene, st: State, side: Side): number[] {
  return s.characters.flatMap((_, i) =>
    (((st.right >> i) & 1) === 1) === (side === "right") ? [i] : [],
  );
}

/** brokenOn is the rule a bank breaks with these characters on it, as its index, or -1. */
function brokenOn(s: RiverScene, here: readonly number[]): number {
  return (s.rules ?? []).findIndex((r) => {
    if (isApart(r))
      return here.includes(r.apart[0]) && here.includes(r.apart[1]) && !here.includes(r.unless);
    const many = here.filter((i) => s.characters[i]!.thing === r.more).length;
    const few = here.filter((i) => s.characters[i]!.thing === r.than).length;
    return few > 0 && many > few;
  });
}

/** brokenIn names the rule a state breaks on either bank, or undefined. */
export function brokenIn(s: RiverScene, st: State): string | undefined {
  for (const side of sides) {
    const r = brokenOn(s, onBank(s, st, side));
    if (r >= 0) return `rules[${r}]`;
  }
  return undefined;
}

/** cross is the state after riders cross from the boat's bank. */
export function cross(st: State, riders: readonly number[]): State {
  const mask = riders.reduce((all, i) => all | (1 << i), 0);
  return { right: st.right ^ mask, boat: other(st.boat) };
}

/**
 * breaks names what a crossing of riders from a state breaks — no rower
 * among them, the boat's limit, a rule after it — or undefined when it
 * keeps them all. Whether they stand on the boat's bank and fit its seats
 * the kind's check holds, and the moves of movesOf keep.
 */
export function breaks(s: RiverScene, st: State, riders: readonly number[]): string | undefined {
  const rowers = s.characters.some((c) => c.rows);
  if (rowers && !riders.some((i) => s.characters[i]!.rows)) return "no rower";
  if (
    s.boat.limit !== undefined &&
    riders.reduce((all, i) => all + s.characters[i]!.weight!, 0) > s.boat.limit
  )
    return "the limit";
  return brokenIn(s, cross(st, riders));
}

/** movesOf lists every crossing that keeps the rules from a state, each its riders, fewer riders first. */
export function movesOf(s: RiverScene, st: State): number[][] {
  const here = onBank(s, st, st.boat);
  const out: number[][] = [];
  const go = (from: number, riders: number[]): void => {
    if (riders.length > 0 && breaks(s, st, riders) === undefined) out.push(riders);
    if (riders.length === s.boat.seats) return;
    for (let k = from; k < here.length; k++) go(k + 1, [...riders, here[k]!]);
  };
  go(0, []);
  return out.sort((a, b) => a.length - b.length);
}

const keyOf = (st: State): string => `${st.right},${st.boat}`;
const done = (s: RiverScene, st: State): boolean => st.right === (1 << s.characters.length) - 1;

/**
 * costs gives, for every state that keeps the rules, the least cost of
 * bringing everyone to the right bank from it: each crossing costs 1, or,
 * by time, as long as its slowest rider. A crossing undone by its riders
 * keeps the rules too, so the costs are found back from the goal, which
 * the kind's check holds to keep them, every state once, at most 2 to the
 * 9th.
 */
export function costs(s: RiverScene, byTime = false): Map<string, number> {
  const all = (1 << s.characters.length) - 1;
  const out = new Map<string, number>();
  const queue: { st: State; cost: number }[] = [];
  for (const boat of sides) queue.push({ st: { right: all, boat }, cost: 0 });
  while (queue.length > 0) {
    queue.sort((a, b) => a.cost - b.cost);
    const { st, cost } = queue.shift()!;
    if (out.has(keyOf(st))) continue;
    out.set(keyOf(st), cost);
    for (const riders of movesOf(s, st)) {
      const next = cross(st, riders);
      if (out.has(keyOf(next))) continue;
      const step = byTime ? Math.max(...riders.map((i) => s.characters[i]!.time!)) : 1;
      queue.push({ st: next, cost: cost + step });
    }
  }
  return out;
}

/** costOf is the least cost from a state, or undefined when everyone cannot be brought across. */
export function costOf(s: RiverScene, st: State, byTime = false): number | undefined {
  if (done(s, st)) return 0;
  return costs(s, byTime).get(keyOf(st));
}

/** afterLog is the state the log's crossings lead to, and the first of them that breaks something, numbered from 1. */
export function afterLog(s: RiverScene): { state: State; broken?: { trip: number; what: string } } {
  let st = startOf(s);
  let broken: { trip: number; what: string } | undefined;
  (s.log ?? []).forEach((riders, k) => {
    const what = breaks(s, st, riders);
    if (what !== undefined && broken === undefined) broken = { trip: k + 1, what };
    st = cross(st, riders);
  });
  return broken ? { state: st, broken } : { state: st };
}

/** nameOf names a character: its label, or its object's word. */
export function nameOf(s: RiverScene, i: number): string {
  const c = s.characters[i]!;
  return c.label ?? objects[c.thing]!.word;
}

/** namesOf names a group of characters in their order, the unlabelled of one object counted: "Tom, 2 goats and hen", or "none". */
export function namesOf(s: RiverScene, group: readonly number[]): string {
  const parts: string[] = [];
  const seen = new Set<string>();
  for (const i of [...group].sort((a, b) => a - b)) {
    const c = s.characters[i]!;
    if (c.label !== undefined) {
      parts.push(c.label);
      continue;
    }
    if (seen.has(c.thing)) continue;
    seen.add(c.thing);
    const k = group.filter(
      (j) => s.characters[j]!.thing === c.thing && s.characters[j]!.label === undefined,
    ).length;
    parts.push(k === 1 ? objects[c.thing]!.word : `${k} ${objects[c.thing]!.words}`);
  }
  return parts.length === 0 ? "none" : listOf(parts);
}

// --- words ---------------------------------------------------------------------------------

function extrasOf(c: Character): string[] {
  return [
    ...(c.weight !== undefined ? [`${c.weight} kg`] : []),
    ...(c.time !== undefined ? [`${c.time} min`] : []),
    ...(c.rows ? ["with an oar"] : []),
  ];
}

function whoWords(s: RiverScene, i: number): string {
  const c = s.characters[i]!;
  const word = objects[c.thing]!.word;
  const extra = extrasOf(c);
  if (c.label !== undefined) return `${c.label} (${[article(word), ...extra].join(", ")})`;
  return extra.length === 0 ? article(word) : `${article(word)} (${extra.join(", ")})`;
}

function ruleWords(s: RiverScene, r: RiverRule): string {
  if (isApart(r)) {
    const [a, b] = r.apart;
    const pair = `${theName(s, a)} and ${theName(s, b)}`;
    return `${capital(pair)} may not stay together without ${theName(s, r.unless)}.`;
  }
  return `Where there is any ${objects[r.than]!.word}, there may not be more ${objects[r.more]!.words} than ${objects[r.than]!.words}.`;
}

function theName(s: RiverScene, i: number): string {
  const c = s.characters[i]!;
  return c.label ?? `the ${objects[c.thing]!.word}`;
}

function bankWords(s: RiverScene, side: Side): string {
  const here = s.characters.flatMap((c, i) => ((c.bank ?? "left") === side ? [i] : []));
  if (here.length === 0) return `Nobody is on the ${side} bank`;
  const parts: string[] = [];
  const seen = new Set<string>();
  for (const i of here) {
    const c = s.characters[i]!;
    if (c.label === undefined && seen.has(c.thing)) continue;
    if (c.label === undefined) seen.add(c.thing);
    const k = c.label === undefined ? here.filter((j) => twins(s.characters[j]!, c)).length : 1;
    parts.push(k === 1 ? whoWords(s, i) : manyWords(s, i, k));
  }
  return `On the ${side} bank: ${listOf(parts)}`;
}

/** manyWords says k characters alike: "3 goats", "2 lions (each 90 kg)". */
function manyWords(s: RiverScene, i: number, k: number): string {
  const extra = extrasOf(s.characters[i]!);
  const head = `${k} ${objects[s.characters[i]!.thing]!.words}`;
  return extra.length === 0 ? head : `${head} (each ${extra.join(", ")})`;
}

/** ridersWords names a crossing's riders, those alike counted: "Tom and the fox", "a goat and a lion", "2 lions". */
function ridersWords(s: RiverScene, riders: readonly number[]): string {
  const parts: string[] = [];
  const seen = new Set<string>();
  for (const i of riders) {
    const c = s.characters[i]!;
    if (s.characters.filter((o) => twins(o, c)).length <= 1) {
      parts.push(theName(s, i));
      continue;
    }
    if (seen.has(c.thing)) continue;
    seen.add(c.thing);
    const k = riders.filter((j) => twins(s.characters[j]!, c)).length;
    parts.push(k === 1 ? article(objects[c.thing]!.word) : `${k} ${objects[c.thing]!.words}`);
  }
  return listOf(parts);
}

function tripWords(s: RiverScene): string {
  const log = s.log ?? [];
  if (log.length === 0) return "";
  let side = s.boat.side ?? "left";
  const each = log.map((riders, k) => {
    const to = other(side);
    side = to;
    return `crossing ${k + 1} takes ${ridersWords(s, riders)} to the ${to} bank`;
  });
  return ` The crossings so far: ${each.join("; ")}.`;
}

function describeScene(s: RiverScene, tongue: Tongue): string {
  if (tongue.lang === "ru") return describeRu(s, tongue);
  const b = s.boat;
  const boat = `A boat that holds ${b.seats === 1 ? "one" : `${b.seats}`}${b.limit !== undefined ? ` and at most ${b.limit} kg` : ""} is at the ${b.side ?? "left"} bank.`;
  const rowers = s.characters.some((c) => c.rows)
    ? " Only those with an oar can row, and the boat never crosses empty."
    : " Anyone can row, and the boat never crosses empty.";
  const rules = (s.rules ?? []).map((r) => ruleWords(s, r));
  const ruleText =
    rules.length > 0 ? ` The rules, on both banks after every crossing: ${rules.join(" ")}` : "";
  const time = s.characters.some((c) => c.time !== undefined)
    ? " A crossing takes as long as its slowest rider."
    : "";
  return `A river with two banks. ${bankWords(s, "left")}. ${bankWords(s, "right")}. ${boat}${rowers}${time}${ruleText}${tripWords(s)}`;
}

// The Russian words. Every character is named in the nominative — a name a caller translates has no
// other form —, so that the sentences are built round it: "могут быть вместе, только если рядом Том".

const bankRu: Record<Side, { at: string; to: string; by: string }> = {
  left: { at: "На левом берегу", to: "на левый берег", by: "У левого берега" },
  right: { at: "На правом берегу", to: "на правый берег", by: "У правого берега" },
};
const eachRu: Record<Gender, string> = { m: "каждый", f: "каждая", n: "каждое" };
const oneRu: Record<Gender, string> = { m: "один", f: "одна", n: "одно" };
const seatRu = noun("n", "место", "места", "мест", "места");

function extrasRu(c: Character): string {
  return [
    ...(c.weight !== undefined ? [`${c.weight} кг`] : []),
    ...(c.time !== undefined ? [`${c.time} мин`] : []),
    ...(c.rows ? ["с веслом"] : []),
  ].join(", ");
}

/** groupRu names a group of characters, those that look alike counted, and with `extras` what each carries. */
function groupRu(s: RiverScene, group: readonly number[], tongue: Tongue, extras: boolean): string {
  const parts: string[] = [];
  const seen = new Set<string>();
  for (const i of group) {
    const c = s.characters[i]!;
    const word = nounOf(c.thing, tongue);
    const extra = extras ? extrasRu(c) : "";
    if (c.label !== undefined) {
      const told = [...(extras ? [word.one] : []), ...(extra ? [extra] : [])].join(", ");
      parts.push(`${tongue.own(c.label)}${told ? ` (${told})` : ""}`);
      continue;
    }
    if (seen.has(c.thing)) continue;
    seen.add(c.thing);
    const k = group.filter((j) => twins(s.characters[j]!, c)).length;
    const name = k === 1 ? word.one : `${k} ${formOf(word, k)}`;
    const each = k === 1 ? extra : `${eachRu[word.g]}: ${extra}`;
    parts.push(extra ? `${name} (${each})` : name);
  }
  return listRu(parts);
}

function ruleRu(s: RiverScene, r: RiverRule, tongue: Tongue): string {
  if (isApart(r)) {
    const name = (i: number) => groupRu(s, [i], tongue, false);
    const pair = `${name(r.apart[0])} и ${name(r.apart[1])}`;
    return `${capital(pair)} могут быть вместе, только если рядом ${name(r.unless)}.`;
  }
  const [more, than] = [nounOf(r.more), nounOf(r.than)];
  return `Где есть хотя бы ${oneRu[than.g]} ${than.one}, там ${more.many} не может быть больше, чем ${than.many}.`;
}

function describeRu(s: RiverScene, tongue: Tongue): string {
  const b = s.boat;
  const out = ["Река, у неё два берега."];
  for (const side of sides) {
    const here = s.characters.flatMap((c, i) => ((c.bank ?? "left") === side ? [i] : []));
    const who = here.length === 0 ? " никого нет" : `: ${groupRu(s, here, tongue, true)}`;
    out.push(`${bankRu[side].at}${who}.`);
  }
  const limit = b.limit === undefined ? "" : `, она выдерживает не больше ${b.limit} кг`;
  out.push(`${bankRu[b.side ?? "left"].by} стоит лодка на ${counted(b.seats, seatRu)}${limit}.`);
  const rowers = s.characters.some((c) => c.rows);
  out.push(
    `Грести ${rowers ? "могут только те, у кого есть весло" : "может каждый"}; пустой лодка не плавает.`,
  );
  if (s.characters.some((c) => c.time !== undefined))
    out.push("Переправа длится столько, сколько нужно самому медленному в лодке.");
  if (s.rules)
    out.push(
      `Правила для обоих берегов после каждой переправы: ${s.rules.map((r) => ruleRu(s, r, tongue)).join(" ")}`,
    );
  let side = b.side ?? "left";
  const trips = (s.log ?? []).map((riders, k) => {
    side = other(side);
    return `${k + 1}-я, ${bankRu[side].to}: ${groupRu(s, riders, tongue, false)}`;
  });
  if (trips.length > 0) out.push(`Переправы по порядку: ${trips.join("; ")}.`);
  return out.join(" ");
}

// --- drawing -------------------------------------------------------------------------------

/** The words drawn in the picture, beside the labels. */
const drawnWords = {
  en: {
    without: "without",
    rows: "rows",
    kg: "kg",
    min: "min",
    holds: (k: number) => `holds ${k}`,
    upTo: (k: number) => `up to ${k} kg`,
  },
  ru: {
    without: "без",
    rows: "гребёт",
    kg: "кг",
    min: "мин",
    holds: (k: number) => `мест: ${k}`,
    upTo: (k: number) => `до ${k} кг`,
  },
} as const;

/** labelIn is a character's label as the picture writes it. */
function labelIn(s: RiverScene, i: number, tongue: Tongue): string | undefined {
  const label = s.characters[i]!.label;
  return label === undefined
    ? undefined
    : ownShort(tongue, label, labelMost, `characters[${i}].label`);
}

type Card = { width: number; draw: (pen: Pen, x: number, cy: number) => void };

function drawNo(pen: Pen, cx: number, cy: number): void {
  pen.add('<g class="no">');
  pen.el("circle", { cx, cy, r: 11, fill: "#ffffff", stroke: colors.red.fill, "stroke-width": 3 });
  pen.el("path", {
    d: `M${n(cx - 7.5)} ${n(cy + 7.5)}L${n(cx + 7.5)} ${n(cy - 7.5)}`,
    stroke: colors.red.fill,
    "stroke-width": 3,
    "stroke-linecap": "round",
  });
  pen.add("</g>");
}

function drawOar(pen: Pen, cx: number, cy: number, size: number): void {
  pen.add('<g class="oar">');
  pen.el("path", {
    d: `M${n(cx - size * 0.45)} ${n(cy + size * 0.45)}L${n(cx + size * 0.2)} ${n(cy - size * 0.2)}`,
    stroke: colors.brown.dark,
    "stroke-width": 3,
    "stroke-linecap": "round",
  });
  pen.el("ellipse", {
    cx: cx + size * 0.3,
    cy: cy - size * 0.3,
    rx: size * 0.26,
    ry: size * 0.12,
    transform: `rotate(-45 ${n(cx + size * 0.3)} ${n(cy - size * 0.3)})`,
    fill: colors.brown.fill,
    stroke: ink,
    "stroke-width": 1.8,
  });
  pen.add("</g>");
}

function icon(s: RiverScene, i: number, tongue: Tongue): Card {
  const c = s.characters[i]!;
  const label = labelIn(s, i, tongue);
  const w = Math.max(sign, label ? textWidth(label, 14) + 4 : 0);
  return {
    width: w,
    draw(pen, x, cy) {
      drawThing(pen, c.thing, x + w / 2, cy - (label ? 7 : 0), label ? 28 : sign - 4);
      if (label) pen.text(x + w / 2, cy + 15, label, { size: 14 });
    },
  };
}

function textCard(words: string, size = 15): Card {
  const w = textWidth(words, size);
  return {
    width: w,
    draw(pen, x, cy) {
      pen.text(x + w / 2, cy, words, { size, weight: 600 });
    },
  };
}

const noCard: Card = { width: 24, draw: (pen, x, cy) => drawNo(pen, x + 12, cy) };

function ruleCards(s: RiverScene, r: RiverRule, tongue: Tongue): Card[] {
  if (isApart(r)) {
    const pair = [icon(s, r.apart[0], tongue), icon(s, r.apart[1], tongue), noCard];
    return [...pair, textCard(drawnWords[tongue.lang].without), icon(s, r.unless, tongue)];
  }
  const kind = (thing: string): Card => ({
    width: sign,
    draw: (pen, x, cy) => drawThing(pen, thing, x + sign / 2, cy, sign - 4),
  });
  return [kind(r.more), textCard(">", 20), kind(r.than), noCard];
}

/** A sign of the panel above: its cards side by side on a soft board. */
type Sign = { width: number; cards: Card[] };

function signsOf(s: RiverScene, tongue: Tongue): Sign[] {
  const out: Sign[] = (s.rules ?? []).map((r) => {
    const cards = ruleCards(s, r, tongue);
    return { width: cards.reduce((all, c) => all + c.width + 6, -6) + 20, cards };
  });
  if (s.characters.some((c) => c.rows)) {
    const cards: Card[] = [
      { width: 26, draw: (pen, x, cy) => drawOar(pen, x + 13, cy, 26) },
      textCard(drawnWords[tongue.lang].rows),
    ];
    out.push({ width: cards.reduce((all, c) => all + c.width + 6, -6) + 20, cards });
  }
  return out;
}

const signH = 50;

function signRows(s: RiverScene, width: number, tongue: Tongue): Sign[][] {
  const rows: Sign[][] = [];
  let line: Sign[] = [];
  let used = 0;
  for (const sg of signsOf(s, tongue)) {
    if (line.length > 0 && used + 10 + sg.width > width) {
      rows.push(line);
      line = [];
      used = 0;
    }
    used += (line.length > 0 ? 10 : 0) + sg.width;
    line.push(sg);
  }
  if (line.length > 0) rows.push(line);
  return rows;
}

function drawSigns(pen: Pen, s: RiverScene, x: number, y: number, width: number): number {
  const rows = signRows(s, width, pen.tongue);
  rows.forEach((row, k) => {
    const total = row.reduce((all, sg) => all + sg.width + 10, -10);
    let sx = x + (width - total) / 2;
    const top = y + k * (signH + 8);
    for (const sg of row) {
      pen.el("rect", {
        x: sx,
        y: top,
        width: sg.width,
        height: signH,
        rx: 8,
        fill: soft,
        stroke: ink,
        "stroke-width": 2,
        class: "rule",
      });
      let cx = sx + 10;
      for (const c of sg.cards) {
        c.draw(pen, cx, top + signH / 2);
        cx += c.width + 6;
      }
      sx += sg.width + 10;
    }
  });
  return rows.length === 0 ? 0 : rows.length * (signH + 8) + 6;
}

function tagOf(s: RiverScene, i: number, tongue: Tongue): string[] {
  const { weight, time } = s.characters[i]!;
  const label = labelIn(s, i, tongue);
  const { kg, min } = drawnWords[tongue.lang];
  return [
    ...(label !== undefined ? [label] : []),
    ...(weight !== undefined ? [`${weight} ${kg}`] : []),
    ...(time !== undefined ? [`${time} ${min}`] : []),
  ];
}

const tagLines = (s: RiverScene): number =>
  Math.max(0, ...s.characters.map((_, i) => tagOf(s, i, english).length));

function drawCharacter(pen: Pen, s: RiverScene, i: number, cx: number, top: number): void {
  const c = s.characters[i]!;
  const { emoji, oar } = lookOf(pen.tongue);
  pen.add('<g class="character">');
  drawThing(pen, c.thing, cx, top + emoji / 2 + 2, emoji);
  pen.add("</g>");
  if (c.rows) drawOar(pen, cx + oar.dx, top + emoji / 2 + oar.dy, oar.size);
  tagOf(s, i, pen.tongue).forEach((line, k) => {
    pen.text(cx, top + emoji + 14 + k * 17, line, {
      size: 14,
      weight: k === 0 && c.label ? 700 : 600,
    });
  });
}

function landH(s: RiverScene): number {
  const most = Math.max(
    ...sides.map((side) => s.characters.filter((c) => (c.bank ?? "left") === side).length),
    1,
  );
  const rows = Math.max(2, Math.ceil(most / 2));
  return rows * (slotH + tagLines(s) * 17 - 14) + 28;
}

const boatWidth = (s: RiverScene, look: Look): number => look.hull + s.boat.seats * look.seat;

function drawBoat(pen: Pen, s: RiverScene, cx: number, cy: number): void {
  const seats = s.boat.seats;
  const look = lookOf(pen.tongue);
  const w = boatWidth(s, look);
  pen.add('<g class="boat">');
  pen.el("path", {
    d: `M${n(cx - w / 2)} ${n(cy - 12)}H${n(cx + w / 2)}Q${n(cx + w / 2 - 8)} ${n(cy + 16)} ${n(cx + w / 2 - 22)} ${n(cy + 16)}H${n(cx - w / 2 + 22)}Q${n(cx - w / 2 + 8)} ${n(cy + 16)} ${n(cx - w / 2)} ${n(cy - 12)}Z`,
    fill: colors.brown.fill,
    stroke: ink,
    "stroke-width": outline,
    "stroke-linejoin": "round",
  });
  for (let k = 0; k < seats; k++)
    pen.el("rect", {
      x: cx - (seats * look.seat) / 2 + k * look.seat + (look.seat - look.bench) / 2,
      y: cy - 17,
      width: look.bench,
      height: 7,
      rx: 2,
      fill: colors.yellow.fill,
      stroke: ink,
      "stroke-width": 1.5,
      class: "seat",
    });
  pen.add("</g>");
  const says = drawnWords[pen.tongue.lang];
  const lines = [
    says.holds(seats),
    ...(s.boat.limit !== undefined ? [says.upTo(s.boat.limit)] : []),
  ];
  const tw = Math.max(...lines.map((l) => textWidth(l, 15))) + 16;
  pen.el("rect", {
    x: cx - tw / 2,
    y: cy + 24,
    width: tw,
    height: lines.length * 19 + 6,
    rx: 6,
    fill: "#ffffff",
    stroke: ink,
    "stroke-width": 1.5,
  });
  lines.forEach((l, k) => {
    pen.text(cx, cy + 36 + k * 19, l, { size: 15 });
  });
}

function drawLand(pen: Pen, s: RiverScene, x: number, y: number, h: number): void {
  const { slot, pad, bankW, riverW } = lookOf(pen.tongue);
  const left = x;
  const riverX = x + bankW;
  const right = riverX + riverW;
  for (const bx of [left, right])
    pen.el("rect", {
      x: bx,
      y,
      width: bankW,
      height: h,
      rx: 6,
      fill: "#cfe9c4",
      stroke: ink,
      "stroke-width": 2,
      class: "bank",
    });
  pen.el("rect", { x: riverX, y, width: riverW, height: h, fill: "#bcd9f5", class: "river" });
  for (const bx of [riverX - 9, right])
    pen.el("rect", { x: bx, y: y + 1, width: 9, height: h - 2, fill: "#efdcae" });
  // The waves keep to the half of the river the boat is not at, or over and under it in a narrow one.
  const far = (s.boat.side ?? "left") === "left" ? riverX + riverW / 2 + 10 : riverX + 30;
  const waves = pen.tongue.narrow
    ? [
        [riverX + 70, y + 14],
        [riverX + 26, y + h - 12],
      ]
    : [0, 1, 2].map((k) => [far + (k % 2) * 30, y + 26 + k * ((h - 52) / 2)]);
  for (const [wx, wy] of waves as [number, number][]) {
    pen.el("path", {
      d: `M${n(wx)} ${n(wy)}q12 -7 24 0t24 0t24 0`,
      fill: "none",
      stroke: colors.blue.fill,
      "stroke-width": 2,
      "stroke-linecap": "round",
    });
  }
  pen.el("path", {
    d: `M${n(riverX)} ${n(y)}V${n(y + h)}M${n(right)} ${n(y)}V${n(y + h)}`,
    stroke: ink,
    "stroke-width": 2,
  });
  const row = slotH + tagLines(s) * 17 - 14;
  for (const side of sides) {
    const bx = side === "left" ? left : right;
    s.characters
      .flatMap((c, i) => ((c.bank ?? "left") === side ? [i] : []))
      .forEach((i, k) => {
        drawCharacter(
          pen,
          s,
          i,
          bx + pad + ((k % 2) + 0.5) * slot,
          y + 12 + Math.floor(k / 2) * row,
        );
      });
  }
  const side = s.boat.side ?? "left";
  const w = boatWidth(s, lookOf(pen.tongue));
  const bcx = side === "left" ? riverX + w / 2 + 10 : right - w / 2 - 10;
  drawBoat(pen, s, bcx, y + h / 2 - 16);
}

/**
 * LogLook is how the crossings of a log are written: how high a row is, where a row's arrow starts
 * and how long it is, where the riders start and how wide each is. On a narrow sheet a rider bears
 * its label below, so that a boat of four fits a row, and on a wide one beside it.
 */
type LogLook = {
  row: number;
  pad: number;
  columns: number;
  arrow: number;
  length: number;
  riders: number;
  cards: (riders: readonly number[]) => Card[];
};

function logLook(s: RiverScene, width: number, tongue: Tongue): LogLook {
  const log = s.log ?? [];
  if (!tongue.narrow)
    return {
      ...{ row: 40, pad: 16, columns: log.length > 5 ? 2 : 1, arrow: 34, length: 30, riders: 69 },
      cards: (riders) => riders.map((i) => riderCard(s, i, tongue)),
    };
  const cards = (riders: readonly number[]) => riders.map((i) => icon(s, i, tongue));
  const look = { pad: 10, arrow: 28, length: 24, riders: 60, cards };
  const widest = Math.max(0, ...log.map((t) => tripWidth(look, t)));
  return {
    ...look,
    row: s.characters.some((c) => c.label !== undefined) ? 50 : 40,
    columns: log.length > 5 && 2 * (look.pad + widest) <= width ? 2 : 1,
  };
}

const cardGap = 6;
/** The room a column of a wide sheet's log keeps right of its widest crossing. */
const spare = 15;

/** riderCard is a rider with its label beside it. */
function riderCard(s: RiverScene, i: number, tongue: Tongue): Card {
  const label = labelIn(s, i, tongue);
  return {
    width: 48 - cardGap + (label ? textWidth(label, 14) : 0),
    draw(pen, x, cy) {
      drawThing(pen, s.characters[i]!.thing, x + 15, cy, 30);
      if (label) pen.text(x + 37, cy, label, { size: 14, anchor: "start" });
    },
  };
}

/** tripWidth is how wide a crossing's row is: the number, the arrow, and each rider with its label. */
function tripWidth(look: Pick<LogLook, "riders" | "cards">, riders: readonly number[]): number {
  return look.cards(riders).reduce((all, c) => all + c.width + cardGap, look.riders);
}

function drawLog(pen: Pen, s: RiverScene, x: number, y: number, width: number): number {
  const log = s.log ?? [];
  const look = logLook(s, width, pen.tongue);
  const perCol = Math.ceil(log.length / look.columns);
  const h = perCol * look.row + 14;
  pen.el("rect", {
    x,
    y,
    width,
    height: h,
    rx: 8,
    fill: "#fbf3dc",
    stroke: ink,
    "stroke-width": 2,
    class: "log",
  });
  let side = s.boat.side ?? "left";
  const colW = width / look.columns;
  log.forEach((riders, k) => {
    const to = other(side);
    side = to;
    const cx0 = x + Math.floor(k / perCol) * colW + look.pad;
    const cy = y + 7 + (k % perCol) * look.row + look.row / 2;
    pen.add('<g class="trip">');
    pen.text(cx0 + 8, cy, `${k + 1}.`, { size: 16 });
    const from = cx0 + look.arrow;
    const tip = from + look.length;
    pen.el("path", {
      d:
        to === "right"
          ? `M${n(from)} ${n(cy)}H${n(tip)}M${n(tip - 8)} ${n(cy - 6)}L${n(tip)} ${n(cy)}L${n(tip - 8)} ${n(cy + 6)}`
          : `M${n(tip)} ${n(cy)}H${n(from)}M${n(from + 8)} ${n(cy - 6)}L${n(from)} ${n(cy)}L${n(from + 8)} ${n(cy + 6)}`,
      fill: "none",
      stroke: colors.blue.dark,
      "stroke-width": 2.5,
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
    });
    let rx = cx0 + look.riders;
    for (const c of look.cards(riders)) {
      c.draw(pen, rx, cy);
      rx += c.width + cardGap;
    }
    pen.add("</g>");
  });
  return h;
}

/**
 * logTooWide is the refusal of a log one of whose crossings is wider than its column: of an English
 * one by the kind's check, and of one whose labels are longer in another language as it is drawn.
 * A narrow sheet's rows are as wide as a boat of four needs.
 */
function logTooWide(s: RiverScene, tongue: Tongue): string | undefined {
  const width = widthOf(tongue);
  const look = logLook(s, width, tongue);
  const widest = Math.max(0, ...(s.log ?? []).map((t) => tripWidth(look, t)));
  return tongue.narrow || look.columns * (widest + spare) + look.pad <= width
    ? undefined
    : `log: a crossing would be wider than ${width} px; use shorter labels`;
}

const widthOf = (tongue: Tongue): number => 2 * lookOf(tongue).bankW + lookOf(tongue).riverW;

function drawScene(s: RiverScene, pen: Pen): { width: number; height: number } {
  const width = widthOf(pen.tongue);
  const misfit = logTooWide(s, pen.tongue);
  if (misfit) throw new SceneError([misfit]);
  let y = margin;
  y += drawSigns(pen, s, margin, y, width);
  const h = landH(s);
  drawLand(pen, s, margin, y, h);
  y += h;
  if ((s.log ?? []).length > 0) y += 12 + drawLog(pen, s, margin, y + 12, width);
  return { width: width + 2 * margin, height: y + margin };
}

// --- checking ------------------------------------------------------------------------------

function checkCharacter(c: unknown, i: number, all: unknown[], problems: Problems): void {
  const path = `characters[${i}]`;
  if (!isObj(c)) {
    problems.push(`${path}: must be a character, as {"thing": "animal.goat"}`);
    return;
  }
  only(c, ["thing", "label", "rows", "weight", "time", "bank"], path, problems, "a character");
  if (!isObject(c.thing))
    problems.push(`${path}.thing: must be an object of the list, as "animal.goat"`);
  if (c.label !== undefined) {
    text(c.label, `${path}.label`, problems, labelMost);
    if (all.findIndex((o) => isObj(o) && o.label === c.label) < i)
      problems.push(`${path}.label: ${String(c.label)} labels an earlier character`);
  }
  if (c.rows !== undefined && typeof c.rows !== "boolean")
    problems.push(`${path}.rows: must be true or false`);
  if (c.weight !== undefined) int(c.weight, `${path}.weight`, problems, 1, 999);
  if (c.time !== undefined) int(c.time, `${path}.time`, problems, 1, 99);
  if (c.bank !== undefined) oneOf(c.bank, sides, `${path}.bank`, problems);
  for (const m of ["weight", "time"] as const)
    if (c[m] === undefined && all.some((o) => isObj(o) && o[m] !== undefined))
      problems.push(`${path}.${m}: give every character's ${m} or none`);
}

/** twins tells whether two characters look the same and have no label: the picture cannot tell them apart. */
function twins(a: Character, b: Character): boolean {
  return a.thing === b.thing && a.label === undefined && b.label === undefined;
}

function checkTwins(s: RiverScene, problems: Problems): void {
  s.characters.forEach((c, i) => {
    const j = s.characters.findIndex((o) => twins(o, c));
    if (j < 0 || j >= i) return;
    const d = s.characters[j]!;
    if (c.rows !== d.rows || c.weight !== d.weight || c.time !== d.time)
      problems.push(
        `characters[${i}].label: looks like characters[${j}] and differs from it; label them apart`,
      );
  });
}

function checkRule(s: RiverScene, r: unknown, i: number, problems: Problems): void {
  const path = `rules[${i}]`;
  const count = s.characters.length;
  if (!isObj(r)) {
    problems.push(
      `${path}: must be a rule, as {"apart": [1, 2], "unless": 0} or {"more": "animal.lion", "than": "animal.goat"}`,
    );
    return;
  }
  if (r.apart !== undefined) {
    only(r, ["apart", "unless"], path, problems, "a rule of apart");
    const before = problems.length;
    const pair = list(r.apart, `${path}.apart`, problems, 2, 2);
    if (problems.length > before) return;
    const who = [...pair, r.unless];
    const paths = [`${path}.apart[0]`, `${path}.apart[1]`, `${path}.unless`];
    who.forEach((w, k) => {
      int(w, paths[k]!, problems, 0, count - 1);
      const c = s.characters[w as number];
      if (c && s.characters.some((o, j) => j !== w && twins(o, c)))
        problems.push(
          `${paths[k]}: names one of two ${objects[c.thing]!.words} with no label; label them`,
        );
    });
    if (new Set(who).size < who.length) problems.push(`${path}: names a character twice`);
    return;
  }
  only(r, ["more", "than"], path, problems, "a rule of more");
  for (const m of ["more", "than"] as const)
    if (!s.characters.some((c) => c.thing === r[m]))
      problems.push(`${path}.${m}: must be the object of some character`);
  if (r.more === r.than) problems.push(`${path}.than: must differ from more`);
}

function checkLog(s: RiverScene, problems: Problems): void {
  const trips = list(s.log, "log", problems, 1, mostLog);
  let st = startOf(s);
  for (const [k, t] of trips.entries()) {
    const path = `log[${k}]`;
    const before = problems.length;
    const riders = list(t, path, problems, 1, s.boat.seats);
    riders.forEach((r, j) => {
      int(r, `${path}[${j}]`, problems, 0, s.characters.length - 1);
    });
    if (problems.length > before) return;
    const ids = riders as number[];
    if (new Set(ids).size < ids.length) {
      problems.push(`${path}: names a rider twice`);
      return;
    }
    const away = ids.filter((i) => !onBank(s, st, st.boat).includes(i));
    if (away.length > 0) {
      problems.push(
        `${path}: ${nameOf(s, away[0]!)} is not on the ${st.boat} bank, where the boat is`,
      );
      return;
    }
    st = cross(st, ids);
  }
}

function checkBoat(scene: Obj, problems: Problems): void {
  const b = scene.boat;
  if (!isObj(b)) {
    problems.push('boat: must be a boat, as {"seats": 2}');
    return;
  }
  only(b, ["seats", "limit", "side"], "boat", problems, "a boat");
  int(b.seats, "boat.seats", problems, 1, 4);
  if (b.side !== undefined) oneOf(b.side, sides, "boat.side", problems);
  if (b.limit === undefined) return;
  int(b.limit, "boat.limit", problems, 1, 9999);
  const chars = Array.isArray(scene.characters) ? scene.characters : [];
  if (chars.some((c) => isObj(c) && c.weight === undefined))
    problems.push("boat.limit: a limit needs every character's weight");
}

export const river: Kind = {
  kind: "river",
  languages: ["en", "ru"],
  members: ["kind", "characters", "boat", "rules", "log"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    const before = problems.length;
    const chars = list(scene.characters, "characters", problems, 2, mostCharacters);
    chars.forEach((c, i) => {
      checkCharacter(c, i, chars, problems);
    });
    checkBoat(scene, problems);
    if (problems.length > before) return;
    const s = scene as unknown as RiverScene;
    checkTwins(s, problems);
    if (scene.rules !== undefined)
      list(scene.rules, "rules", problems, 1, mostRules).forEach((r, i) => {
        checkRule(s, r, i, problems);
      });
    if (problems.length > before) return;
    const start = startOf(s);
    if (start.right === (1 << s.characters.length) - 1)
      problems.push("characters: everyone is on the right bank already");
    if (onBank(s, start, start.boat).length === 0)
      problems.push(`boat.side: nobody is on the ${start.boat} bank to take the boat`);
    const broken = brokenIn(s, start);
    if (broken !== undefined)
      problems.push(`${broken}: the picture breaks it before anyone crosses`);
    const end = brokenIn(s, { right: (1 << s.characters.length) - 1, boat: "right" });
    if (end !== undefined)
      problems.push(`${end}: everyone across breaks it, so the crossing could never end`);
    if (problems.length > before) return;
    if (scene.log !== undefined) checkLog(s, problems);
    if (problems.length > before) return;
    // A sign of three icons labelled with six letters each fits the width; a long log may not.
    const misfit = logTooWide(s, english);
    if (misfit) problems.push(misfit);
  },
  draw(scene: Obj, pen: Pen) {
    return drawScene(scene as unknown as RiverScene, pen);
  },
  describe(scene: Obj, tongue: Tongue = english) {
    return describeScene(scene as unknown as RiverScene, tongue);
  },
};
