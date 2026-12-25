import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, type Tongue } from "../lang.ts";
import { Pen, textWidth } from "../pen.ts";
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
import { colorsRu, described, listRu, noun } from "../ru.ts";
import { type ColorName, colorNames, colors, ink, isColor, outline, textOn } from "../style.ts";
import { n } from "../svg.ts";
import { checkThing, count, drawThing, type Thing, wordOf } from "../things.ts";
import { article, listOf } from "../words.ts";
import { mix } from "./cubes.ts";

/**
 * Coins: money and goods. Groups of coins and banknotes, each in a holder the
 * picture draws itself — a purse, a piggy bank, an open hand — or in none;
 * and goods on a shop shelf, each with its price tag on the shelf's edge. A
 * coin is a round disc with its value, a note an oblong with its value: both
 * generic, the design of no real currency. Every coin and note is drawn in a
 * place of its own, whole, so a group shows exactly the money the scene says.
 */
export const holders = ["none", "purse", "piggy", "hand"] as const;
export type Holder = (typeof holders)[number];
export type Money = {
  coin?: number | "?";
  note?: number | "?";
  count?: number;
  color?: ColorName;
};
export type Purse = { holder?: Holder; items: Money[]; label?: string; color?: ColorName };
export type Good = { thing: Thing; count?: number; price: string; label?: string };
export type CoinsScene = { kind: "coins"; goods?: Good[]; groups?: Purse[] };

/** A piece is one coin or one note, as the picture draws it. */
type Piece = { form: "coin" | "note"; value: number | "?"; color: ColorName };

const coinR = 23;
const coinPitch = 52;
const noteW = 88;
const noteH = 46;
const notePitchX = 96;
const notePitchY = 54;
const room = 640 - 2 * margin;
const groupGap = 22;
const goodSize = 52;
const copySize = 40;

/** How many pieces a holder takes, how many of them notes, and how many go in a row. */
const holds: Record<Holder, { most: number; notes: number; coinRow: number; noteRow: number }> = {
  none: { most: 20, notes: 6, coinRow: 6, noteRow: 3 },
  purse: { most: 20, notes: 6, coinRow: 5, noteRow: 2 },
  piggy: { most: 12, notes: 2, coinRow: 4, noteRow: 2 },
  hand: { most: 6, notes: 2, coinRow: 3, noteRow: 2 },
};
const defaultColor: Record<Holder, ColorName> = {
  none: "gray",
  purse: "red",
  piggy: "pink",
  hand: "orange",
};
const holderWord: Record<Holder, string> = {
  none: "group",
  purse: "purse",
  piggy: "piggy bank",
  hand: "hand",
};
const placeWord: Record<Holder, string> = {
  none: "money",
  purse: "in a purse",
  piggy: "in a piggy bank",
  hand: "on an open hand",
};

function piecesOf(group: Purse): Piece[] {
  const out: Piece[] = [];
  for (const item of group.items) {
    const form = item.note !== undefined ? "note" : "coin";
    const value = (form === "note" ? item.note : item.coin) as number | "?";
    const color = item.color ?? (form === "note" ? "green" : "yellow");
    for (let i = 0; i < (item.count ?? 1); i++) out.push({ form, value, color });
  }
  return out;
}

/** rows splits k pieces into rows of at most per, as even as can be, the fuller rows first. */
function rows(k: number, per: number): number[] {
  if (k === 0) return [];
  const r = Math.ceil(k / per);
  return Array.from({ length: r }, (_, i) => Math.floor(k / r) + (i < k % r ? 1 : 0));
}

type Laid = { piece: Piece; x: number; y: number };

/** lay places the pieces of a group in rows, notes above coins, centred on x = 0, from y = 0. */
function lay(group: Purse): { laid: Laid[]; w: number; h: number } {
  const hold = holds[group.holder ?? "none"];
  const all = piecesOf(group);
  const notes = all.filter((p) => p.form === "note");
  const coins = all.filter((p) => p.form === "coin");
  const laid: Laid[] = [];
  let y = 0;
  let w = 0;
  let i = 0;
  for (const inRow of rows(notes.length, hold.noteRow)) {
    w = Math.max(w, inRow * notePitchX - (notePitchX - noteW));
    for (let j = 0; j < inRow; j++)
      laid.push({ piece: notes[i++]!, x: (j - (inRow - 1) / 2) * notePitchX, y: y + noteH / 2 });
    y += notePitchY;
  }
  i = 0;
  for (const inRow of rows(coins.length, hold.coinRow)) {
    w = Math.max(w, inRow * coinPitch - (coinPitch - 2 * coinR));
    for (let j = 0; j < inRow; j++)
      laid.push({ piece: coins[i++]!, x: (j - (inRow - 1) / 2) * coinPitch, y: y + coinR });
    y += coinPitch;
  }
  return { laid, w, h: y - 6 };
}

/**
 * reach is the half width of the smallest ellipse, its height k of its width,
 * centred on the middle of the laid pieces, that holds every piece with pad to spare.
 */
function reach(laid: readonly Laid[], h: number, k: number, pad: number): number {
  let most = 0;
  for (const p of laid) {
    const y = p.y - h / 2;
    const points =
      p.piece.form === "coin"
        ? Array.from({ length: 16 }, (_, i) => {
            const a = (i * Math.PI) / 8;
            return { x: p.x + (coinR + pad) * Math.cos(a), y: y + (coinR + pad) * Math.sin(a) };
          })
        : [-1, 1].flatMap((sx) =>
            [-1, 1].map((sy) => ({
              x: p.x + sx * (noteW / 2 + pad),
              y: y + sy * (noteH / 2 + pad),
            })),
          );
    for (const q of points) most = Math.max(most, Math.hypot(q.x, q.y / k));
  }
  return most;
}

function valueSize(value: number | "?", form: Piece["form"]): number {
  const digits = String(value).length;
  if (form === "note") return digits > 4 ? 16 : digits > 3 ? 18 : 20;
  return digits > 2 ? 15 : 18;
}

function drawPiece(pen: Pen, piece: Piece, cx: number, cy: number): void {
  const c = colors[piece.color];
  const ask = piece.value === "?";
  if (piece.form === "coin") {
    pen.el("circle", {
      cx,
      cy,
      r: coinR,
      fill: ask ? "#ffffff" : c.fill,
      stroke: ink,
      "stroke-width": outline,
      "stroke-dasharray": ask ? "5 4" : undefined,
      class: "coin",
    });
    if (!ask)
      pen.el("circle", { cx, cy, r: coinR - 5, fill: "none", stroke: c.dark, "stroke-width": 2 });
    pen.text(cx, cy + 1, String(piece.value), {
      size: ask ? 22 : valueSize(piece.value, "coin"),
      fill: ask ? ink : textOn(piece.color),
    });
    return;
  }
  pen.el("rect", {
    x: cx - noteW / 2,
    y: cy - noteH / 2,
    width: noteW,
    height: noteH,
    rx: 6,
    fill: ask ? "#ffffff" : c.fill,
    stroke: ink,
    "stroke-width": outline,
    "stroke-dasharray": ask ? "6 4" : undefined,
    class: "note",
  });
  if (!ask) {
    pen.el("rect", {
      x: cx - noteW / 2 + 5,
      y: cy - noteH / 2 + 5,
      width: noteW - 10,
      height: noteH - 10,
      rx: 3,
      fill: "none",
      stroke: c.dark,
      "stroke-width": 1.5,
    });
    pen.el("ellipse", { cx, cy, rx: 28, ry: 15, fill: mix(c.fill, "#ffffff", 0.6) });
  }
  pen.text(cx, cy + 1, String(piece.value), {
    size: ask ? 24 : valueSize(piece.value, "note"),
  });
}

type Box = { width: number; height: number };
const line = { stroke: ink, "stroke-width": outline, "stroke-linejoin": "round" } as const;

/** drawPurse draws a purse with a clasp round a block of money w × h, its top left at 0, 0. */
function drawPurse(pen: Pen, c: { fill: string; dark: string }, w: number, h: number): Box {
  const bw = Math.max(150, w + 44);
  const bh = h + 46;
  const top = 26;
  const l = 4;
  const r = l + bw;
  const b = top + bh;
  for (const dx of [-9, 9])
    pen.el("circle", { cx: l + bw / 2 + dx, cy: top - 9, r: 9, fill: colors.gray.fill, ...line });
  pen.el("path", {
    d: `M${n(l)} ${n(top + 14)}Q${n(l)} ${n(top)} ${n(l + 14)} ${n(top)}H${n(r - 14)}Q${n(r)} ${n(top)} ${n(r)} ${n(top + 14)}V${n(b - 40)}Q${n(r)} ${n(b)} ${n(r - 40)} ${n(b)}H${n(l + 40)}Q${n(l)} ${n(b)} ${n(l)} ${n(b - 40)}Z`,
    fill: c.fill,
    ...line,
  });
  // The metal frame along the top, a dark rim round a light bar.
  for (const [stroke, width] of [
    [colors.gray.dark, 8],
    [colors.gray.fill, 3.5],
  ] as const)
    pen.el("path", {
      d: `M${n(l + 9)} ${n(top + 4)}H${n(r - 9)}`,
      stroke,
      "stroke-width": width,
      "stroke-linecap": "round",
    });
  return { width: bw + 8, height: b + 4 };
}

/** drawPiggy draws a piggy bank whose window holds the money; it gives the window's middle. */
function drawPiggy(
  pen: Pen,
  c: { fill: string; dark: string },
  a: number,
  b: number,
): Box & { cx: number; cy: number } {
  const rx = a + 14;
  const ry = b + 13;
  const cx = rx + 22;
  const cy = ry + 18;
  const body = { fill: c.fill, ...line };
  for (const dx of [-0.58, -0.26, 0.26, 0.58])
    pen.el("rect", {
      x: cx + rx * dx - 10,
      y: cy + ry * 0.72,
      width: 20,
      height: ry * 0.28 + 18,
      rx: 7,
      ...body,
    });
  // The ear stands behind the head, on the right.
  pen.el("path", {
    d: `M${n(cx + rx * 0.38)} ${n(cy - ry * 0.86)}Q${n(cx + rx * 0.5)} ${n(cy - ry - 26)} ${n(cx + rx * 0.66)} ${n(cy - ry - 14)}Q${n(cx + rx * 0.7)} ${n(cy - ry * 0.72)} ${n(cx + rx * 0.7)} ${n(cy - ry * 0.62)}Z`,
    ...body,
  });
  pen.el("path", {
    d: `M${n(cx - rx + 3)} ${n(cy - ry * 0.2)}c-10 -2 -18 -10 -12 -18c6 -7 14 1 6 6c-5 3 -11 0 -14 -4`,
    fill: "none",
    stroke: ink,
    "stroke-width": outline,
    "stroke-linecap": "round",
  });
  pen.el("ellipse", { cx, cy, rx, ry, ...body });
  pen.el("rect", { x: cx - 24, y: cy - ry + 7, width: 48, height: 8, rx: 4, fill: ink });
  pen.el("ellipse", { cx: cx + rx - 2, cy: cy + 4, rx: 14, ry: 19, fill: c.dark, ...line });
  for (const dy of [-6, 8]) pen.el("circle", { cx: cx + rx - 2, cy: cy + 4 + dy, r: 3, fill: ink });
  pen.el("circle", { cx: cx + rx - 16, cy: cy - 26, r: 4.5, fill: ink });
  pen.el("ellipse", {
    cx: cx - 8,
    cy: cy + 2,
    rx: a,
    ry: b,
    fill: mix(c.fill, "#ffffff", 0.6),
    stroke: c.dark,
    "stroke-width": 2,
  });
  return { width: cx + rx + 18, height: cy + ry + 22, cx: cx - 8, cy: cy + 2 };
}

/** drawHand draws an open hand, palm up, its palm w × h; it gives the palm's top left. */
function drawHand(
  pen: Pen,
  c: { fill: string },
  w: number,
  h: number,
): Box & { left: number; top: number } {
  const pw = Math.max(128, w + 34);
  const ph = h + 34;
  const fingers = 74;
  const left = 40;
  const top = fingers;
  const skin = mix(c.fill, "#ffffff", 0.6);
  const fw = (pw - 10) / 4;
  [0.62, 0.78, 0.72, 0.52].forEach((k, i) => {
    pen.el("rect", {
      x: left + 8 + i * fw,
      y: top - fingers * k,
      width: fw - 6,
      height: fingers * k + 26,
      rx: (fw - 6) / 2,
      fill: skin,
      ...line,
    });
  });
  const ty = top + ph * 0.42;
  pen.el("rect", {
    x: left - 38,
    y: ty - 14,
    width: 64,
    height: 28,
    rx: 14,
    fill: skin,
    transform: `rotate(-38 ${n(left + 12)} ${n(ty)})`,
    ...line,
  });
  pen.el("rect", { x: left, y: top, width: pw, height: ph, rx: 24, fill: skin, ...line });
  return { width: left + pw + 6, height: top + ph + 4, left, top };
}

/** The height of a piggy bank's window, of its width. */
const piggyK = 0.7;

/** The room a holder makes for its money: the block's width and height, and a piggy bank's window. */
type Fit = { w: number; h: number; a: number };

function fitOne(group: Purse): Fit {
  const { laid, w, h } = lay(group);
  return { w, h, a: Math.max(64, reach(laid, h, piggyK, 3)) };
}

/**
 * fitsOf gives each group the room its holder makes: as much as the fullest holder of its kind
 * in the scene needs, so that every holder of a kind is drawn the same size and none looks
 * bigger for holding more.
 */
function fitsOf(groups: readonly Purse[]): Fit[] {
  const own = groups.map((g) => fitOne(g));
  return groups.map((g) => {
    const same = own.filter((_, i) => (groups[i]!.holder ?? "none") === (g.holder ?? "none"));
    return {
      w: Math.max(...same.map((f) => f.w)),
      h: Math.max(...same.map((f) => f.h)),
      a: Math.max(...same.map((f) => f.a)),
    };
  });
}

/** drawGroup draws a holder and its money, its top left at 0, 0, the holder made for fit. */
function drawGroup(pen: Pen, group: Purse, fit: Fit): Box {
  const holder = group.holder ?? "none";
  const { laid, w, h } = lay(group);
  const c = colors[group.color ?? defaultColor[holder]];
  const put = (cx: number, top: number) => {
    for (const p of laid) drawPiece(pen, p.piece, cx + p.x, top + p.y);
  };
  // The money stands in the middle of the room the holder makes for the fullest of its kind.
  const down = (fit.h - h) / 2;
  switch (holder) {
    case "none": {
      put(w / 2 + 4, 4);
      return { width: w + 8, height: h + 8 };
    }
    case "purse": {
      const box = drawPurse(pen, c, fit.w, fit.h);
      put(box.width / 2, 26 + 25 + down);
      return box;
    }
    case "piggy": {
      // The money lies in a window of the body: the smallest ellipse round it, a pig's shape.
      const box = drawPiggy(pen, c, fit.a, fit.a * piggyK);
      put(box.cx, box.cy - h / 2);
      return box;
    }
    case "hand": {
      const box = drawHand(pen, c, fit.w, fit.h);
      put(box.left + Math.max(128, fit.w + 34) / 2, box.top + 17 + down);
      return box;
    }
  }
}

/** holderBoxes gives the size of each group of money as the picture draws it, its holder round it. */
export function holderBoxes(scene: CoinsScene): Box[] {
  const groups = scene.groups ?? [];
  const fits = fitsOf(groups);
  return groups.map((g, i) => drawGroup(new Pen(), g, fits[i]!));
}

// --- goods on a shelf ----------------------------------------------------------

function tagWidth(price: string): number {
  return Math.max(46, textWidth(price, 20) + 22);
}

/** slotWidth is how wide a good's place on the shelf is, its price as the picture writes it. */
function slotWidth(good: Good, price = good.price): number {
  const k = good.count ?? 1;
  const things = k === 1 ? goodSize + 18 : k * (copySize + 4) + 14;
  return Math.max(84, things, tagWidth(price) + 18);
}

function goodsWidth(goods: readonly Good[], tongue: Tongue = english): number {
  return goods.reduce((sum, g) => sum + slotWidth(g, tongue.own(g.price)), 0) + 16;
}

/** drawShelf draws the goods on a shelf, tags on its edge, its top left at 0, 0. */
function drawShelf(pen: Pen, goods: readonly Good[]): Box {
  const labelled = goods.some((g) => g.label);
  const top = labelled ? 26 : 2;
  const plank = top + goodSize + 4;
  const width = goodsWidth(goods, pen.tongue);
  pen.el("rect", {
    x: 0,
    y: plank,
    width,
    height: 14,
    rx: 4,
    fill: colors.brown.fill,
    stroke: ink,
    "stroke-width": outline,
  });
  let x = 8;
  for (const good of goods) {
    const price = pen.tongue.own(good.price);
    const w = slotWidth(good, price);
    const cx = x + w / 2;
    const k = good.count ?? 1;
    if (k === 1) drawThing(pen, good.thing, cx, top + goodSize / 2, goodSize);
    else
      for (let i = 0; i < k; i++)
        drawThing(
          pen,
          good.thing,
          cx + (i - (k - 1) / 2) * (copySize + 4),
          top + goodSize - copySize / 2,
          copySize,
        );
    if (good.label) pen.text(cx, 12, pen.tongue.own(good.label), { size: 16 });
    const tw = tagWidth(price);
    const ask = good.price === "?";
    pen.el("path", {
      d: `M${n(cx)} ${n(plank + 14)}V${n(plank + 20)}`,
      stroke: ink,
      "stroke-width": 2,
    });
    pen.el("rect", {
      x: cx - tw / 2,
      y: plank + 20,
      width: tw,
      height: 32,
      rx: 6,
      fill: ask ? "#ffffff" : colors.yellow.fill,
      stroke: ink,
      "stroke-width": ask ? 2 : outline,
      "stroke-dasharray": ask ? "5 4" : undefined,
      class: "tag",
    });
    pen.text(cx, plank + 36, price, { size: 20 });
    x += w;
  }
  return { width, height: plank + 56 };
}

// --- the check -------------------------------------------------------------------

function checkMoney(item: unknown, path: string, problems: Problems): number {
  if (!isObj(item)) {
    problems.push(`${path}: must be a coin or a note, with a count`);
    return 0;
  }
  only(item, ["coin", "note", "count", "color"], path, problems);
  const forms = (["coin", "note"] as const).filter((f) => item[f] !== undefined);
  if (forms.length !== 1) {
    problems.push(`${path}: must give either coin or note, its value`);
    return 0;
  }
  const form = forms[0]!;
  const value = item[form];
  if (value !== "?") {
    const most = form === "coin" ? 999 : largestNumber;
    if (typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > most)
      problems.push(`${path}.${form}: must be a whole number from 1 to ${most}, or "?"`);
  }
  if (item.color !== undefined && !isColor(item.color))
    problems.push(`${path}.color: must be a colour: ${colorNames.join(", ")}`);
  return item.count === undefined ? 1 : int(item.count, `${path}.count`, problems, 1, 20);
}

function checkGroup(g: unknown, path: string, problems: Problems): void {
  if (!isObj(g)) {
    problems.push(`${path}: must be a group of money`);
    return;
  }
  only(g, ["holder", "items", "label", "color"], path, problems);
  const holder =
    g.holder === undefined ? "none" : oneOf(g.holder, holders, `${path}.holder`, problems);
  if (g.label !== undefined) text(g.label, `${path}.label`, problems, 8);
  if (g.color !== undefined && !isColor(g.color))
    problems.push(`${path}.color: must be a colour: ${colorNames.join(", ")}`);
  let total = 0;
  let notes = 0;
  list(g.items, `${path}.items`, problems, 1, 6).forEach((item, j) => {
    const k = checkMoney(item, `${path}.items[${j}]`, problems);
    total += k;
    if (isObj(item) && item.note !== undefined) notes += k;
  });
  const hold = holds[holder];
  const where = holder === "none" ? "a group without a holder" : article(holderWord[holder]);
  if (total > hold.most)
    problems.push(`${path}.items: at most ${hold.most} coins and notes in ${where}`);
  if (notes > hold.notes) problems.push(`${path}.items: at most ${hold.notes} notes in ${where}`);
}

function checkGood(g: unknown, path: string, problems: Problems): void {
  if (!isObj(g)) {
    problems.push(`${path}: must be a thing with a price`);
    return;
  }
  only(g, ["thing", "count", "price", "label"], path, problems);
  checkThing(g.thing, `${path}.thing`, problems);
  if (g.count !== undefined) int(g.count, `${path}.count`, problems, 1, 4);
  text(g.price, `${path}.price`, problems, 6);
  if (g.label !== undefined) text(g.label, `${path}.label`, problems, 3);
}

// --- words -----------------------------------------------------------------------

const cap = (words: string) => `${words[0]!.toUpperCase()}${words.slice(1)}`;

function sayMoney(group: Purse): string {
  const parts = group.items.map((item) => {
    const form = item.note !== undefined ? "note" : "coin";
    const value = form === "note" ? item.note : item.coin;
    const k = item.count ?? 1;
    const color = colors[item.color ?? (form === "note" ? "green" : "yellow")].word;
    const what = `${k} ${color} ${form}${k === 1 ? "" : "s"}`;
    return value === "?"
      ? `${what} with a question mark instead of the value`
      : `${what} of ${value}`;
  });
  return listOf(parts);
}

function sayGroup(group: Purse, i: number, many: boolean): string {
  const holder = group.holder ?? "none";
  let name: string;
  if (group.label)
    name = holder === "none" ? cap(group.label) : `${cap(group.label)}, ${placeWord[holder]}`;
  else if (many)
    name = holder === "none" ? `Group ${i + 1}` : `${cap(holderWord[holder])} ${i + 1}`;
  else name = cap(placeWord[holder]);
  return `${name}: ${sayMoney(group)}.`;
}

function sayGood(good: Good): string {
  const k = good.count ?? 1;
  const what = k === 1 ? article(wordOf(good.thing)) : `${k} ${wordOf(good.thing, k)} together`;
  const price = good.price === "?" ? "a question mark" : good.price;
  return `${good.label ? `${good.label}, ` : ""}${what}: price ${price}`;
}

// --- words in Russian ---------------------------------------------------------------

const pieceRu = {
  coin: noun("f", "монета", "монеты", "монет", "монеты"),
  note: noun("f", "купюра", "купюры", "купюр", "купюры"),
};
const holderRu: Record<Holder, string> = {
  none: "группа",
  purse: "кошелёк",
  piggy: "копилка",
  hand: "ладонь",
};
const placeRu: Record<Holder, string> = {
  none: "деньги",
  purse: "в кошельке",
  piggy: "в копилке",
  hand: "на открытой ладони",
};

function sayMoneyRu(group: Purse): string {
  return listRu(
    group.items.map((item) => {
      const form = item.note !== undefined ? "note" : "coin";
      const value = form === "note" ? item.note : item.coin;
      const color = colorsRu[item.color ?? (form === "note" ? "green" : "yellow")];
      const what = described(color, pieceRu[form], item.count ?? 1);
      return value === "?" ? `${what} со знаком вопроса вместо числа` : `${what} с числом ${value}`;
    }),
  );
}

function sayGroupRu(group: Purse, i: number, many: boolean, tongue: Tongue): string {
  const holder = group.holder ?? "none";
  let name: string;
  if (group.label) {
    const label = cap(tongue.own(group.label));
    name = holder === "none" ? label : `${label}, ${placeRu[holder]}`;
  } else if (many) name = `${cap(holderRu[holder])} ${i + 1}`;
  else name = cap(placeRu[holder]);
  return `${name}: ${sayMoneyRu(group)}.`;
}

function sayGoodRu(good: Good, tongue: Tongue): string {
  const k = good.count ?? 1;
  const what = k === 1 ? wordOf(good.thing, 1, "ru") : `${count(good.thing, k, "ru")} вместе`;
  const price = good.price === "?" ? "вместо цены знак вопроса" : `цена ${tongue.own(good.price)}`;
  return `${good.label ? `${tongue.own(good.label)}, ` : ""}${what}: ${price}`;
}

function describeRu(s: CoinsScene, tongue: Tongue): string {
  const out: string[] = [];
  if (s.goods)
    out.push(
      `Товары на полке, у каждого ценник: ${s.goods.map((g) => sayGoodRu(g, tongue)).join("; ")}.`,
    );
  const groups = s.groups ?? [];
  groups.forEach((g, i) => {
    out.push(sayGroupRu(g, i, groups.length > 1, tongue));
  });
  return out.join(" ");
}

export const coins: Kind = {
  kind: "coins",
  members: ["kind", "goods", "groups"],
  languages: ["en", "ru"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    if (scene.goods === undefined && scene.groups === undefined) {
      problems.push("scene: must give goods, groups of money, or both");
      return;
    }
    if (scene.groups !== undefined)
      list(scene.groups, "groups", problems, 1, 4).forEach((g, i) => {
        checkGroup(g, `groups[${i}]`, problems);
      });
    if (scene.goods !== undefined) {
      const before = problems.length;
      const goods = list(scene.goods, "goods", problems, 1, 6);
      goods.forEach((g, i) => {
        checkGood(g, `goods[${i}]`, problems);
      });
      if (problems.length === before && goodsWidth(goods as Good[]) > room)
        problems.push(
          "goods: too wide for one shelf; use fewer goods, fewer copies, or shorter prices",
        );
    }
  },
  draw(scene: Obj, pen: Pen) {
    const s = scene as unknown as CoinsScene;
    // span is the width a group takes in its row: in a language other than English, as wide as its
    // label too, the label's words being longer than the English ones the holders were made for.
    type Part = { sub: Pen; box: Box; span: number; label?: string | undefined };
    const fits = fitsOf(s.groups ?? []);
    const parts: Part[] = (s.groups ?? []).map((g, i) => {
      const sub = pen.sub();
      const box = drawGroup(sub, g, fits[i]!);
      const label = g.label === undefined ? undefined : pen.tongue.own(g.label);
      const span =
        label === undefined || pen.tongue.lang === "en"
          ? box.width
          : Math.max(box.width, textWidth(label, 18) + 8);
      return { sub, box, span, label };
    });
    // The groups flow in rows as wide as the picture, their bottoms on one line.
    const lines: Part[][] = [];
    for (const p of parts) {
      const last = lines.at(-1);
      const used = last ? last.reduce((sum, q) => sum + q.span + groupGap, 0) : 0;
      if (last && used + p.span <= room) last.push(p);
      else lines.push([p]);
    }
    const widthOf = (row: Part[]) =>
      row.reduce((sum, q) => sum + q.span, 0) + groupGap * (row.length - 1);
    let shelf: { sub: Pen; box: Box } | undefined;
    if (s.goods) {
      const sub = pen.sub();
      shelf = { sub, box: drawShelf(sub, s.goods) };
    }
    const width = Math.max(shelf?.box.width ?? 0, ...lines.map(widthOf)) + 2 * margin;
    let y = margin;
    if (shelf) {
      pen.place(shelf.sub, (width - shelf.box.width) / 2, y);
      y += shelf.box.height + (lines.length > 0 ? 24 : 0);
    }
    lines.forEach((row, r) => {
      const high = Math.max(...row.map((q) => q.box.height));
      const labelled = row.some((q) => q.label);
      let x = (width - widthOf(row)) / 2;
      for (const q of row) {
        pen.place(q.sub, x + (q.span - q.box.width) / 2, y + high - q.box.height);
        if (q.label) pen.text(x + q.span / 2, y + high + 18, q.label, { size: 18 });
        x += q.span + groupGap;
      }
      y += high + (labelled ? 34 : 0) + (r < lines.length - 1 ? 18 : 0);
    });
    return { width, height: y + margin };
  },
  describe(scene: Obj, tongue: Tongue = english) {
    const s = scene as unknown as CoinsScene;
    if (tongue.lang === "ru") return describeRu(s, tongue);
    const out: string[] = [];
    if (s.goods)
      out.push(`Goods on a shelf, each with a price tag: ${s.goods.map(sayGood).join("; ")}.`);
    const groups = s.groups ?? [];
    groups.forEach((g, i) => {
      out.push(sayGroup(g, i, groups.length > 1));
    });
    return out.join(" ");
  },
};
