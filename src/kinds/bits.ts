import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, type Tongue } from "../lang.ts";
import type { Pen } from "../pen.ts";
import { textWidth } from "../pen.ts";
import {
  int,
  isObj,
  largestNumber,
  list,
  type Obj,
  oneOf,
  only,
  type Problems,
  text,
} from "../read.ts";
import { counted, listRu, noun, plural as pluralRu } from "../ru.ts";
import { type ColorName, colors, ink, outline, soft } from "../style.ts";
import { n, poly } from "../svg.ts";
import { checkThing, drawThing, nounOf, type Thing, wordOf } from "../things.ts";
import { article, capital, listOf } from "../words.ts";

/**
 * Bits: places worth values, each counted or not. The look is one of four.
 *
 * - `cards`: a row of cards, each worth its value, face up or face down;
 *   the face-up ones count. A face-up card shows its value, or, with
 *   `dots`, as many dots. A card without dots may be worth 0, a digit card.
 * - `lamps`: a row of lamps, each worth its value, lit or unlit; the lit
 *   ones count.
 * - `rods`: an abacus, rods each worth its value — 100, 10, 1 —, so many
 *   beads on each, every bead worth its rod's value; a rod holds at most
 *   `most` beads, 9 unless told.
 * - `weights`: a balance, a thing on its left pan with its mass on a label,
 *   or "?", and weights each on the left pan, on the right or beside the
 *   balance; the balance tips as the loads make it, and with the mass "?"
 *   it is level.
 *
 * Every place's value is written under it (on a weight, on the weight).
 * `on` (cards and lamps) and `beads` (rods) are each place's state, or "?"
 * where it is to be found; `total` is a sign after the row: "?" for the
 * number the row shows, or the number the places are to make. The words
 * name every value and state the picture shows, as a question reads them
 * off it, and never the number shown.
 */
export const looks = ["cards", "lamps", "rods", "weights"] as const;
export type BitsLook = (typeof looks)[number];
export const pans = ["left", "right", "off"] as const;
export type Pan = (typeof pans)[number];
export type BitsPlace = {
  value: number;
  label?: string;
  on?: boolean | "?";
  beads?: number | "?";
  pan?: Pan;
};
export type BitsScene = {
  kind: "bits";
  look: BitsLook;
  places: BitsPlace[];
  total?: number | "?";
  dots?: boolean;
  most?: number;
  thing?: Thing;
  mass?: number | "?";
  unit?: "g" | "kg";
};

/** The most places of a look, which keep the picture within `wide`: a sign that does not fit beside the row goes below it. */
const mostPlaces: Record<BitsLook, number> = { cards: 8, lamps: 8, rods: 5, weights: 6 };
const mostValue: Record<BitsLook, number> = {
  cards: 999,
  lamps: 999,
  rods: 9999,
  weights: largestNumber,
};
const mostBeads = 12;
const mostDots = 16;
const wide = 616;
const cardW = 58;
const cardH = 84;
const lampW = 66;
const rodW = 66;
const bead = 14;
const tagGap = 20;
const beadColors: ColorName[] = ["red", "blue", "green", "orange", "purple"];
const weightSize = 46;

// --- the places' own working ---------------------------------------------------------------

/** mostOf is how many beads a rod of the scene holds. */
export const mostOf = (s: BitsScene): number => s.most ?? 9;

/** stateOf is how much of its value a place counts: 1 or 0 for a card or a lamp, its beads for a rod; undefined when it is "?" or not shown. */
export function stateOf(s: BitsScene, p: BitsPlace): number | undefined {
  if (s.look === "rods") return typeof p.beads === "number" ? p.beads : undefined;
  return typeof p.on === "boolean" ? Number(p.on) : undefined;
}

/** shownOf is the number the places show: each place's value times its state, or, of weights, the mass that balances them. */
export function shownOf(s: BitsScene): number {
  if (s.look === "weights") return loadOf(s, "right") - loadOf(s, "left");
  return s.places.reduce((all, p) => all + p.value * (stateOf(s, p) ?? 0), 0);
}

/** loadOf is what a pan carries in weights, the thing's mass not counted. */
export function loadOf(s: BitsScene, pan: Exclude<Pan, "off">): number {
  return s.places.reduce((all, p) => all + ((p.pan ?? "off") === pan ? p.value : 0), 0);
}

/**
 * waysOf lists every way the free places can stand: for a card or a lamp,
 * off or on; for a rod, 0 beads up to most; a place whose state is shown
 * keeps it — or, with free, every place is free. Each way is the count of
 * every place, in order. At most 2 to the 8th for cards and lamps, 13 to the
 * 5th for rods.
 */
export function waysOf(s: BitsScene, free = false): number[][] {
  const choices = s.places.map((p) => {
    const known = free ? undefined : stateOf(s, p);
    if (known !== undefined) return [known];
    const top = s.look === "rods" ? mostOf(s) : 1;
    return Array.from({ length: top + 1 }, (_, k) => k);
  });
  let ways: number[][] = [[]];
  for (const c of choices) ways = ways.flatMap((w) => c.map((k) => [...w, k]));
  return ways;
}

/** totalOf is the number a way of the places shows. */
export function totalOf(s: BitsScene, way: readonly number[]): number {
  return way.reduce((all, k, i) => all + k * s.places[i]!.value, 0);
}

/** sidesOf lists every way the weights can stand to weigh a mass on the left pan: each weight -1 on the left with it, 1 on the right, 0 beside; at most 3 to the 6th. */
export function sidesOf(s: BitsScene, mass: number, both = true): number[][] {
  let ways: number[][] = [[]];
  for (const _ of s.places)
    ways = ways.flatMap((w) => (both ? [-1, 0, 1] : [0, 1]).map((k) => [...w, k]));
  return ways.filter((w) => w.reduce((all, k, i) => all + k * s.places[i]!.value, 0) === mass);
}

/** placeName names a place: its label, or its value. */
export function placeName(s: BitsScene, i: number): string {
  return s.places[i]!.label ?? String(s.places[i]!.value);
}

// --- words ---------------------------------------------------------------------------------

const unitOf = (s: BitsScene): string => s.unit ?? "g";
const plural = (k: number, one: string, many = `${one}s`): string => `${k} ${k === 1 ? one : many}`;

function valuesWords(s: BitsScene): string {
  const labelled = s.places.every((p) => p.label !== undefined);
  return labelled
    ? s.places.map((p) => `${p.label}, worth ${p.value}`).join("; ")
    : `worth ${listOf(s.places.map((p) => String(p.value)))}`;
}

function stateWord(s: BitsScene, p: BitsPlace): string {
  if (s.look === "cards") return p.on ? "face up" : "face down";
  return p.on ? "lit" : "unlit";
}

function rowWords(s: BitsScene): string {
  const noun = s.look === "cards" ? "card" : "lamp";
  const head = `A row of ${plural(s.places.length, noun)}, left to right ${valuesWords(s)}${s.look === "lamps" ? ", each value written under its lamp" : ""}.`;
  const dots =
    s.look === "cards" && s.dots ? " A face-up card shows as many dots as it is worth." : "";
  if (s.places[0]!.on === undefined)
    return `${head}${s.look === "cards" ? " Every card lies face up." : " No lamp is lit."}${dots}`;
  if (s.places.every((p) => p.on === "?"))
    return `${head}${dots} Every ${noun} shows a question mark.`;
  const each = s.places.map((p) => {
    const which = p.label === undefined ? `the ${noun} worth ${p.value}` : `${noun} ${p.label}`;
    return p.on === "?" ? `${which} shows a question mark` : `${which} is ${stateWord(s, p)}`;
  });
  return `${head}${dots} ${capital(listOf(each))}.`;
}

function rodsWords(s: BitsScene): string {
  const head = `An abacus of ${s.places.length} rods, left to right ${valuesWords(s)}, each value written under its rod; a rod holds up to ${mostOf(s)} beads.`;
  if (s.places[0]!.beads === undefined) return `${head} No rod has a bead yet.`;
  if (s.places.every((p) => p.beads === "?")) return `${head} Every rod shows a question mark.`;
  const each = s.places.map((p) => {
    const rod = p.label ? `rod ${p.label}` : `the rod worth ${p.value}`;
    return p.beads === "?"
      ? `${rod} shows a question mark`
      : `${rod} has ${plural(p.beads!, "bead")}`;
  });
  return `${head} ${capital(listOf(each))}.`;
}

/** weightsOf names weights: "a weight of 2 g", "weights of 1 g and 3 g", "weight X of 5 g". */
function weightsOf(s: BitsScene, places: readonly BitsPlace[]): string {
  const u = unitOf(s);
  if (places[0]!.label !== undefined)
    return listOf(places.map((p) => `weight ${p.label} of ${p.value} ${u}`));
  return `${places.length === 1 ? "a weight" : "weights"} of ${listOf(places.map((p) => `${p.value} ${u}`))}`;
}

function weightsWords(s: BitsScene): string {
  const u = unitOf(s);
  const on = (pan: Pan) => s.places.filter((p) => (p.pan ?? "off") === pan);
  const pan = (side: "left" | "right") => {
    const things = [
      ...(side === "left" && s.thing !== undefined
        ? [`${article(wordOf(s.thing))} with a label reading ${s.mass} ${u}`]
        : []),
      ...(on(side).length > 0 ? [weightsOf(s, on(side))] : []),
    ];
    return `on the ${side} pan, ${things.length === 0 ? "nothing" : listOf(things)}`;
  };
  const beside = on("off");
  const tilt = tiltOf(s);
  const how = tilt === "level" ? "the pans are level" : `the ${tilt} pan is lower`;
  return `A balance with ${plural(s.places.length, "weight")}, each marked in ${u === "g" ? "grams" : "kilograms"}: ${pan("left")}; ${pan("right")}; ${beside.length > 0 ? `beside the balance, ${weightsOf(s, beside)}` : "nothing beside the balance"}. ${capital(how)}.`;
}

/** tiltOf is the side the balance tips to: level when the thing's mass is "?". */
export function tiltOf(s: BitsScene): "left" | "right" | "level" {
  if (s.mass === "?") return "level";
  const left = loadOf(s, "left") + (typeof s.mass === "number" ? s.mass : 0);
  const right = loadOf(s, "right");
  return left > right ? "left" : left < right ? "right" : "level";
}

function totalWords(s: BitsScene): string {
  if (s.total === undefined) return "";
  const what = { cards: "the face-up cards", lamps: "the lit lamps", rods: "the beads" }[
    s.look as Exclude<BitsLook, "weights">
  ];
  return s.total === "?"
    ? ` A sign after them reads "= ?", the number ${what} show.`
    : ` A sign after them reads "= ${s.total}", the number ${what} are to make.`;
}

const cardRu = noun("f", "карточка", "карточки", "карточек", "карточки");
const lampRu = noun("f", "лампочка", "лампочки", "лампочек", "лампочки");
const rodRu = noun("f", "спица", "спицы", "спиц", "спицы");
const beadRu = noun("f", "бусина", "бусины", "бусин", "бусины");
const weightRu = noun("f", "гиря", "гири", "гирь", "гири");
const unitRu: Readonly<Record<string, string>> = { g: "г", kg: "кг" };
const capitalRu = (words: string) => `${words[0]!.toUpperCase()}${words.slice(1)}`;

function valuesRu(s: BitsScene, tongue: Tongue): string {
  return s.places.every((p) => p.label !== undefined)
    ? `: ${s.places.map((p) => `${tongue.own(p.label!)} — значение ${p.value}`).join("; ")}`
    : ` со значениями ${listRu(s.places.map((p) => String(p.value)))}`;
}

function rowRu(s: BitsScene, tongue: Tongue): string {
  const cards = s.look === "cards";
  const word = cards ? cardRu : lampRu;
  const head = `${capitalRu(counted(s.places.length, word))} в ряд, слева направо${valuesRu(s, tongue)}${cards ? "" : ", под каждой лампочкой написано её значение"}.`;
  const dots = cards && s.dots ? " На открытой карточке столько точек, каково её значение." : "";
  if (s.places[0]!.on === undefined)
    return `${head}${cards ? " Все карточки лежат лицом вверх." : " Ни одна лампочка не горит."}${dots}`;
  if (s.places.every((p) => p.on === "?"))
    return `${head}${dots} На каждой ${cards ? "карточке" : "лампочке"} знак вопроса.`;
  const each = s.places.map((p) => {
    const which =
      p.label === undefined
        ? `${word.one} со значением ${p.value}`
        : `${word.one} ${tongue.own(p.label)}`;
    if (p.on === "?") return `${which} показывает знак вопроса`;
    const state = cards
      ? p.on
        ? "лежит лицом вверх"
        : "лежит лицом вниз"
      : p.on
        ? "горит"
        : "не горит";
    return `${which} ${state}`;
  });
  return `${head}${dots} ${capitalRu(listRu(each))}.`;
}

function rodsRu(s: BitsScene, tongue: Tongue): string {
  const head = `Счёты: ${counted(s.places.length, rodRu)} слева направо${valuesRu(s, tongue)}, под каждой спицей написано её значение; на спице помещается до ${mostOf(s)} ${pluralRu(mostOf(s), "бусины", "бусин", "бусин")}.`;
  if (s.places[0]!.beads === undefined) return `${head} Ни на одной спице ещё нет бусин.`;
  if (s.places.every((p) => p.beads === "?")) return `${head} На каждой спице знак вопроса.`;
  const each = s.places.map((p) => {
    const rod = p.label ? `спица ${tongue.own(p.label)}` : `спица со значением ${p.value}`;
    return p.beads === "?"
      ? `${rod} показывает знак вопроса`
      : `${rod}: ${counted(p.beads!, beadRu)}`;
  });
  return `${head} ${capitalRu(listRu(each))}.`;
}

function weightsRuOf(s: BitsScene, places: readonly BitsPlace[], tongue: Tongue): string {
  const u = unitRu[unitOf(s)];
  if (places[0]!.label !== undefined)
    return listRu(places.map((p) => `гиря ${tongue.own(p.label!)} весом ${p.value} ${u}`));
  return `${places.length === 1 ? "гиря" : "гири"} весом ${listRu(places.map((p) => `${p.value} ${u}`))}`;
}

function weightsRu(s: BitsScene, tongue: Tongue): string {
  const u = unitRu[unitOf(s)];
  const on = (pan: Pan) => s.places.filter((p) => (p.pan ?? "off") === pan);
  const pan = (side: "left" | "right") => {
    const things = [
      ...(side === "left" && s.thing !== undefined
        ? [`${nounOf(s.thing, tongue).one} с ярлычком «${s.mass} ${u}»`]
        : []),
      ...(on(side).length > 0 ? [weightsRuOf(s, on(side), tongue)] : []),
    ];
    return `на ${side === "left" ? "левой" : "правой"} чаше ${things.length === 0 ? "пусто" : listRu(things)}`;
  };
  const beside = on("off");
  const tilt = tiltOf(s);
  const how =
    tilt === "level" ? "чаши в равновесии" : `${tilt === "left" ? "левая" : "правая"} чаша ниже`;
  return `Весы и ${counted(s.places.length, weightRu)}, масса каждой в ${u === "г" ? "граммах" : "килограммах"}: ${pan("left")}; ${pan("right")}; ${beside.length > 0 ? `рядом с весами ${weightsRuOf(s, beside, tongue)}` : "рядом с весами ничего нет"}. ${capitalRu(how)}.`;
}

function totalRu(s: BitsScene): string {
  if (s.total === undefined) return "";
  const what = { cards: "открытые карточки", lamps: "горящие лампочки", rods: "бусины" }[
    s.look as Exclude<BitsLook, "weights">
  ];
  return s.total === "?"
    ? ` После них знак «= ?»: число, которое показывают ${what}.`
    : ` После них знак «= ${s.total}»: число, которое должны составить ${what}.`;
}

function describeRu(s: BitsScene, tongue: Tongue): string {
  if (s.look === "weights") return weightsRu(s, tongue);
  return `${s.look === "rods" ? rodsRu(s, tongue) : rowRu(s, tongue)}${totalRu(s)}`;
}

// --- drawing -------------------------------------------------------------------------------

type Body = { width: number; height: number };

const placeW = (s: BitsScene): number =>
  ({ cards: cardW + 12, lamps: lampW, rods: rodW, weights: 0 })[s.look];
const signW = (s: BitsScene): number =>
  s.total === undefined ? 0 : Math.max(64, textWidth(`= ${s.total}`, 22) + 24);
const labelled = (s: BitsScene): boolean => s.places.some((p) => p.label !== undefined);

function rowBody(s: BitsScene): Body {
  const top = labelled(s) ? 24 : 0;
  const body = { cards: cardH, lamps: 74, rods: (mostOf(s) + 0.6) * bead + 24, weights: 0 }[s.look];
  return { width: s.places.length * placeW(s), height: top + body + tagGap + 14 };
}

/** showsValue tells whether a place shows its value on its own face, as a face-up card without dots does, and needs no tag. */
const showsValue = (s: BitsScene, p: BitsPlace): boolean =>
  s.look === "cards" && p.on !== false && p.on !== "?" && !s.dots;

function drawTag(pen: Pen, value: number, cx: number, cy: number): void {
  const w = Math.max(30, textWidth(String(value), 16) + 14);
  pen.el("rect", {
    x: cx - w / 2,
    y: cy - 11,
    width: w,
    height: 22,
    rx: 11,
    fill: soft,
    stroke: colors.blue.dark,
    "stroke-width": 1.5,
    class: "tag",
  });
  pen.text(cx, cy, String(value), { size: 16, fill: colors.blue.dark });
}

function drawAsk(pen: Pen, cx: number, cy: number, r: number): void {
  pen.el("circle", {
    cx,
    cy,
    r,
    fill: "#ffffff",
    stroke: ink,
    "stroke-width": 2,
    "stroke-dasharray": "5 4",
  });
  pen.text(cx, cy, "?", { size: Math.max(16, r * 1.2) });
}

function drawDots(pen: Pen, count: number, cx: number, cy: number): void {
  const per = count <= 4 ? 2 : count <= 9 ? 3 : 4;
  const rows = Math.ceil(count / per);
  const step = 11;
  for (let k = 0; k < count; k++) {
    const row = Math.floor(k / per);
    const inRow = Math.min(per, count - row * per);
    const col = k % per;
    pen.el("circle", {
      cx: cx + (col - (inRow - 1) / 2) * step,
      cy: cy + (row - (rows - 1) / 2) * step,
      r: 3.6,
      fill: ink,
      class: "dot",
    });
  }
}

function drawCard(pen: Pen, s: BitsScene, p: BitsPlace, cx: number, top: number): void {
  const x = cx - cardW / 2;
  const down = p.on === false;
  const ask = p.on === "?";
  pen.add(`<g class="card ${down ? "down" : ask ? "ask" : "up"}">`);
  pen.el("rect", {
    x,
    y: top,
    width: cardW,
    height: cardH,
    rx: 7,
    fill: down ? colors.blue.fill : "#ffffff",
    stroke: ink,
    "stroke-width": outline,
    "stroke-dasharray": ask ? "6 4" : undefined,
  });
  const cy = top + cardH / 2;
  if (down) {
    pen.el("rect", {
      x: x + 7,
      y: top + 7,
      width: cardW - 14,
      height: cardH - 14,
      rx: 4,
      fill: "none",
      stroke: "#ffffff",
      "stroke-width": 2,
    });
    pen.el("path", {
      d: poly([
        { x: cx, y: cy - 13 },
        { x: cx + 9, y: cy },
        { x: cx, y: cy + 13 },
        { x: cx - 9, y: cy },
      ]),
      fill: colors.blue.dark,
      stroke: "#ffffff",
      "stroke-width": 2,
    });
  } else if (ask) pen.text(cx, cy, "?", { size: 30 });
  else if (s.dots && p.value <= mostDots) drawDots(pen, p.value, cx, cy);
  else pen.text(cx, cy, String(p.value), { size: p.value >= 100 ? 22 : 26 });
  pen.add("</g>");
}

function drawLamp(pen: Pen, p: BitsPlace, cx: number, top: number): void {
  const cy = top + 30;
  const lit = p.on === true;
  pen.add(`<g class="lamp ${lit ? "lit" : p.on === "?" ? "ask" : "unlit"}">`);
  if (lit)
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4 - Math.PI / 2;
      if (Math.abs(Math.sin(a) - 1) < 0.01) continue;
      pen.el("path", {
        d: `M${n(cx + 25 * Math.cos(a))} ${n(cy + 25 * Math.sin(a))}L${n(cx + 32 * Math.cos(a))} ${n(cy + 32 * Math.sin(a))}`,
        stroke: colors.orange.fill,
        "stroke-width": 3,
        "stroke-linecap": "round",
      });
    }
  pen.el("rect", {
    x: cx - 9,
    y: cy + 16,
    width: 18,
    height: 14,
    rx: 3,
    fill: colors.gray.fill,
    stroke: ink,
    "stroke-width": 2,
  });
  pen.el("circle", {
    cx,
    cy,
    r: 20,
    fill: lit ? colors.yellow.fill : "#ffffff",
    stroke: ink,
    "stroke-width": outline,
    "stroke-dasharray": p.on === "?" ? "5 4" : undefined,
  });
  if (p.on === "?") pen.text(cx, cy, "?", { size: 22 });
  else
    pen.el("path", {
      d: `M${n(cx - 5)} ${n(cy + 16)}V${n(cy + 3)}Q${n(cx)} ${n(cy - 9)} ${n(cx + 5)} ${n(cy + 3)}V${n(cy + 16)}`,
      fill: "none",
      stroke: lit ? colors.orange.dark : colors.gray.fill,
      "stroke-width": 2,
      "stroke-linejoin": "round",
    });
  pen.add("</g>");
}

function drawRod(pen: Pen, s: BitsScene, p: BitsPlace, i: number, cx: number, base: number): void {
  const top = base - (mostOf(s) + 0.6) * bead;
  pen.el("path", {
    d: `M${n(cx)} ${n(top)}V${n(base)}`,
    stroke: colors.gray.dark,
    "stroke-width": 4,
    "stroke-linecap": "round",
    class: "rod",
  });
  if (p.beads === "?") {
    drawAsk(pen, cx, (top + base) / 2, 17);
    return;
  }
  const c = colors[beadColors[i % beadColors.length]!];
  for (let k = 0; k < (p.beads ?? 0); k++)
    pen.el("ellipse", {
      cx,
      cy: base - (k + 0.5) * bead,
      rx: 20,
      ry: bead / 2 - 0.5,
      fill: c.fill,
      stroke: ink,
      "stroke-width": 1.8,
      class: "bead",
    });
}

function drawRow(pen: Pen, s: BitsScene, x: number, y: number): void {
  const w = placeW(s);
  const top = y + (labelled(s) ? 24 : 0);
  const body = rowBody(s).height - (labelled(s) ? 24 : 0) - tagGap - 14;
  if (s.look === "rods") {
    const base = top + body - 8;
    s.places.forEach((p, i) => {
      drawRod(pen, s, p, i, x + (i + 0.5) * w, base);
    });
    pen.el("rect", {
      x: x + 4,
      y: base,
      width: s.places.length * w - 8,
      height: 12,
      rx: 4,
      fill: colors.brown.fill,
      stroke: ink,
      "stroke-width": outline,
    });
  }
  s.places.forEach((p, i) => {
    const cx = x + (i + 0.5) * w;
    if (p.label !== undefined) pen.text(cx, y + 9, pen.tongue.own(p.label), { size: 17 });
    if (s.look === "cards") drawCard(pen, s, p, cx, top);
    if (s.look === "lamps") drawLamp(pen, p, cx, top);
    if (!showsValue(s, p)) drawTag(pen, p.value, cx, top + body + tagGap);
  });
}

function drawSign(pen: Pen, s: BitsScene, x: number, cy: number): void {
  const w = signW(s);
  pen.el("rect", {
    x,
    y: cy - 20,
    width: w,
    height: 40,
    rx: 8,
    fill: s.total === "?" ? "#ffffff" : colors.yellow.fill,
    stroke: ink,
    "stroke-width": outline,
    class: "total",
  });
  pen.text(x + w / 2, cy, `= ${s.total}`, { size: 22 });
}

/** The parts of a balance laid out: its pans' width, the rows on a pan, the weights beside it. */
type Scales = { pan: number; rows: number; width: number; height: number; beside: number };

/** onPan is how many things a pan holds: its weights, and on the left the thing. */
export function onPan(s: BitsScene, side: Exclude<Pan, "off">): number {
  return (
    s.places.filter((p) => (p.pan ?? "off") === side).length +
    (side === "left" && s.thing !== undefined ? 1 : 0)
  );
}

function scalesOf(s: BitsScene): Scales {
  const rows = 1;
  const across = Math.max(2, onPan(s, "left"), onPan(s, "right"));
  const pan = across * weightSize + 22;
  const beside = s.places.filter((p) => (p.pan ?? "off") === "off").length;
  const balance = 2 * pan + 80;
  const width = Math.max(balance, beside * (weightSize + 10) + 20);
  // The pivot, the pans hanging under the beam, the stand's foot, and the shelf of weights beside.
  const foot = 30 + 12 + rows * weightSize + 40 + 30 + 4;
  const height = foot + (beside > 0 ? 22 + weightSize + 4 : 0);
  return { pan, rows, width, height, beside };
}

function drawScales(pen: Pen, s: BitsScene, x: number, y: number): void {
  const sc = scalesOf(s);
  const cx = x + sc.width / 2;
  const half = sc.pan / 2 + 26;
  const tilt = tiltOf(s);
  const tip = tilt === "level" ? 0 : tilt === "left" ? 1 : -1;
  const dy = 12 * tip;
  const py = y + 30;
  const hang = sc.rows * weightSize + 40;
  const ends = [
    { x: cx - half, y: py + dy, side: "left" as const },
    { x: cx + half, y: py - dy, side: "right" as const },
  ];
  const baseY = py + 12 + hang + 30;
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
    x: cx - 50,
    y: baseY - 12,
    width: 100,
    height: 14,
    rx: 7,
    fill: colors.brown.fill,
    stroke: ink,
    "stroke-width": outline,
  });
  pen.el("path", {
    d: `M${n(ends[0]!.x)} ${n(ends[0]!.y)}L${n(ends[1]!.x)} ${n(ends[1]!.y)}`,
    stroke: colors.brown.dark,
    "stroke-width": 9,
    "stroke-linecap": "round",
    class: "beam",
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
    const l = end.x - sc.pan / 2;
    const r = end.x + sc.pan / 2;
    pen.el("path", {
      d: `M${n(l)} ${n(rim)}L${n(end.x)} ${n(end.y)}L${n(r)} ${n(rim)}`,
      fill: "none",
      stroke: ink,
      "stroke-width": 1.6,
    });
    const items: ("thing" | BitsPlace)[] = [
      ...(end.side === "left" && s.thing !== undefined ? ["thing" as const] : []),
      ...s.places.filter((p) => (p.pan ?? "off") === end.side),
    ];
    items.forEach((item, k) => {
      const row = Math.floor(k / 4);
      const inRow = Math.min(4, items.length - row * 4);
      const ix = end.x + ((k % 4) - (inRow - 1) / 2) * weightSize;
      const iy = rim - weightSize / 2 - row * weightSize;
      if (item === "thing") drawLoad(pen, s, ix, iy);
      else drawWeight(pen, item, ix, iy);
    });
    pen.el("path", {
      d: `M${n(l - 4)} ${n(rim)}H${n(r + 4)}Q${n(r - 6)} ${n(rim + 24)} ${n(end.x)} ${n(rim + 24)}Q${n(l + 6)} ${n(rim + 24)} ${n(l - 4)} ${n(rim)}Z`,
      fill: colors.yellow.fill,
      stroke: ink,
      "stroke-width": outline,
      "stroke-linejoin": "round",
    });
  }
  const off = s.places.filter((p) => (p.pan ?? "off") === "off");
  const shelf = baseY + 22;
  if (off.length === 0) return;
  const step = weightSize + 10;
  const left = cx - (off.length * step) / 2;
  pen.el("path", {
    d: `M${n(left - 6)} ${n(shelf + weightSize)}H${n(left + off.length * step + 6)}`,
    stroke: colors.brown.dark,
    "stroke-width": 4,
    "stroke-linecap": "round",
  });
  off.forEach((p, k) => {
    drawWeight(pen, p, left + (k + 0.5) * step, shelf + weightSize / 2 + 2);
  });
}

function drawWeight(pen: Pen, p: BitsPlace, cx: number, cy: number): void {
  pen.add('<g class="weight">');
  drawThing(pen, { weight: String(p.value) }, cx, cy, weightSize - 2);
  pen.add("</g>");
  if (p.label !== undefined)
    pen.text(cx, cy - weightSize / 2 - 2, pen.tongue.own(p.label), {
      size: 14,
      fill: colors.blue.dark,
    });
}

function drawLoad(pen: Pen, s: BitsScene, cx: number, cy: number): void {
  pen.add('<g class="load">');
  drawThing(pen, s.thing!, cx, cy + 2, weightSize - 6);
  pen.add("</g>");
  const words = `${s.mass} ${pen.tongue.lang === "ru" ? unitRu[unitOf(s)] : unitOf(s)}`;
  const w = textWidth(words, 15) + 12;
  pen.el("rect", {
    x: cx - w / 2,
    y: cy - weightSize / 2 - 22,
    width: w,
    height: 20,
    rx: 4,
    fill: "#ffffff",
    stroke: ink,
    "stroke-width": 1.5,
    class: "label",
  });
  pen.text(cx, cy - weightSize / 2 - 12, words, { size: 15 });
}

function sizeOf(s: BitsScene): { width: number; height: number; signBelow: boolean } {
  if (s.look === "weights") {
    const sc = scalesOf(s);
    return { width: sc.width, height: sc.height, signBelow: false };
  }
  const row = rowBody(s);
  const side = row.width + 16 + signW(s);
  if (s.total === undefined || side <= wide)
    return { width: side - (s.total === undefined ? 16 : 0), height: row.height, signBelow: false };
  return { width: Math.max(row.width, signW(s)), height: row.height + 56, signBelow: true };
}

function drawScene(s: BitsScene, pen: Pen): { width: number; height: number } {
  const size = sizeOf(s);
  if (s.look === "weights") drawScales(pen, s, margin, margin);
  else {
    const row = rowBody(s);
    const x = margin + (size.signBelow ? (size.width - row.width) / 2 : 0);
    drawRow(pen, s, x, margin);
    if (s.total !== undefined) {
      const top = margin + (labelled(s) ? 24 : 0);
      if (size.signBelow)
        drawSign(pen, s, margin + (size.width - signW(s)) / 2, margin + row.height + 30);
      else
        drawSign(
          pen,
          s,
          x + row.width + 16,
          top + (row.height - (labelled(s) ? 24 : 0) - tagGap - 14) / 2,
        );
    }
  }
  return { width: size.width + 2 * margin, height: size.height + 2 * margin };
}

// --- checking ------------------------------------------------------------------------------

/** The member of a place that holds its state, by look. */
const stateMember: Record<BitsLook, "on" | "beads" | "pan"> = {
  cards: "on",
  lamps: "on",
  rods: "beads",
  weights: "pan",
};

function checkPlaces(scene: Obj, look: BitsLook, problems: Problems): void {
  const member = stateMember[look];
  const places = list(
    scene.places,
    "places",
    problems,
    look === "weights" ? 1 : 2,
    mostPlaces[look],
  );
  const stated = places.filter((p) => isObj(p) && p[member] !== undefined).length;
  const named = places.filter((p) => isObj(p) && p.label !== undefined).length;
  places.forEach((p, i) => {
    const path = `places[${i}]`;
    if (!isObj(p)) {
      problems.push(`${path}: must be a place, as {"value": 8}`);
      return;
    }
    only(p, ["value", "label", member], path, problems, `a place of ${look}`);
    int(p.value, `${path}.value`, problems, look === "cards" ? 0 : 1, mostValue[look]);
    if (p.label !== undefined) {
      text(p.label, `${path}.label`, problems, 3);
      if (places.findIndex((q) => isObj(q) && q.label === p.label) < i)
        problems.push(`${path}.label: ${String(p.label)} labels an earlier place`);
    } else if (named > 0) problems.push(`${path}.label: label every place or none`);
    const state = p[member];
    if (state === undefined) {
      if (stated > 0 && look !== "weights")
        problems.push(`${path}.${member}: give every place's ${member} or none`);
      return;
    }
    if (member === "on" && state !== "?" && typeof state !== "boolean")
      problems.push(`${path}.on: must be true, false or "?"`);
    if (member === "beads" && state !== "?")
      int(state, `${path}.beads`, problems, 0, mostOf(scene as BitsScene));
    if (member === "pan") oneOf(state, pans, `${path}.pan`, problems);
  });
}

function checkTotal(scene: Obj, look: BitsLook, problems: Problems): void {
  const t = scene.total;
  const places = scene.places as BitsPlace[];
  const member = stateMember[look];
  const states = places.map((p) => p[member]);
  const asks = states.filter((x) => x === "?").length;
  if (t === undefined) {
    if (asks > 0) problems.push(`places: a "?" place needs a total to make, as "total": 13`);
    return;
  }
  if (look === "weights") {
    problems.push("total: weights have the mass of the thing instead");
    return;
  }
  if (t === "?") {
    if (states.some((x) => x === undefined || x === "?"))
      problems.push(
        `total: "?" asks for the number the places show, so every place shows its ${member}`,
      );
    return;
  }
  int(t, "total", problems, 1, 99999);
  if (states.some((x) => x === undefined) || asks === 0)
    problems.push(
      `total: a number to make needs every place's ${member}, "?" where it is to be found`,
    );
}

function checkWeights(scene: Obj, problems: Problems): void {
  if (scene.unit !== undefined) oneOf(scene.unit, ["g", "kg"], "unit", problems);
  if (scene.thing !== undefined) {
    const before = problems.length;
    checkThing(scene.thing, "thing", problems);
    if (problems.length === before && isObj(scene.thing) && (scene.thing.ask || scene.thing.empty))
      problems.push("thing: must be something to weigh, not ask or empty");
  }
  const s = scene as unknown as BitsScene;
  for (const side of ["left", "right"] as const)
    if (onPan(s, side) > 4)
      problems.push(
        `places: the ${side} pan holds at most 4 things${side === "left" ? ", the thing among them" : ""}`,
      );
  if (scene.mass === undefined) {
    if (scene.thing !== undefined)
      problems.push('mass: give the thing\'s mass, or "?" for the one the weights balance');
    return;
  }
  if (scene.thing === undefined) problems.push("mass: is the mass of the thing, and there is none");
  if (scene.mass !== "?") int(scene.mass, "mass", problems, 1, largestNumber);
  if (problems.length > 0 || scene.mass !== "?") return;
  if (shownOf(s) < 1)
    problems.push('mass: "?" is what the weights balance, and they would make it 0 or less');
}

export const bits: Kind = {
  kind: "bits",
  members: ["kind", "look", "places", "total", "dots", "most", "thing", "mass", "unit"],
  languages: ["en", "ru"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    const before = problems.length;
    const look = oneOf(scene.look, looks, "look", problems);
    if (problems.length > before) return;
    if (look !== "weights")
      for (const m of ["thing", "mass", "unit"])
        if (scene[m] !== undefined) problems.push(`${m}: only weights have a ${m}`);
    if (scene.dots !== undefined && (look !== "cards" || typeof scene.dots !== "boolean"))
      problems.push("dots: only cards have dots, true or false");
    if (scene.most !== undefined) {
      if (look === "rods") int(scene.most, "most", problems, 1, mostBeads);
      else problems.push("most: only rods have most");
    }
    if (problems.length > before) return;
    checkPlaces(scene, look, problems);
    if (problems.length > before) return;
    if (look === "weights") checkWeights(scene, problems);
    checkTotal(scene, look, problems);
    if (problems.length > before) return;
    const s = scene as unknown as BitsScene;
    if (s.dots && s.places.some((p) => p.value > mostDots))
      problems.push(`dots: a card shows at most ${mostDots} dots; give no dots for larger values`);
    if (s.dots && s.places.some((p) => p.value === 0))
      problems.push("dots: a card worth 0 shows no dots; give no dots for a digit card 0");
  },
  draw(scene: Obj, pen: Pen) {
    return drawScene(scene as unknown as BitsScene, pen);
  },
  describe(scene: Obj, tongue: Tongue = english) {
    const s = scene as unknown as BitsScene;
    if (tongue.lang === "ru") return describeRu(s, tongue);
    if (s.look === "weights") return weightsWords(s);
    const words = s.look === "rods" ? rodsWords(s) : rowWords(s);
    return `${words}${totalWords(s)}`;
  },
};
