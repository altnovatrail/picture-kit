import { SceneError } from "../error.ts";
import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, type Tongue } from "../lang.ts";
import { Pen, textWidth } from "../pen.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems, text } from "../read.ts";
import { colorsRu, listRu, ofPlaceRu, ordinalRu } from "../ru.ts";
import { type ColorName, colors, ink, isColor, outline, soft, textOn } from "../style.ts";
import { n, type P, poly } from "../svg.ts";
import { checkThing, count, drawThing, sameThing, type Thing, wordOf } from "../things.ts";
import { article, capital, listOf } from "../words.ts";
import { smallText } from "./commands-parts.ts";
import { sectorPath } from "./fraction.ts";
import { drawGroup } from "./groups.ts";
import { arrowHead, frac, outside, plus, times } from "./round.ts";
import { ownShort } from "./spoken.ts";

/**
 * Spinner: the things of chance. A spinner is a circle cut into parts, from
 * the top clockwise, each of a colour and with a number, a short text or a
 * thing on it, or with nothing; its parts are equal, or each has its angle,
 * whole degrees that add up to 360. An arrow spins on a pin in its middle,
 * or the spinner spins under a pointer on its rim. A jar, a box or a basket
 * holds things — balls of colours, say — counted exactly. A table lists the
 * outcomes of two spinners of equal parts, or of two dice, and in its cells
 * adds them, multiplies them or, by the op "difference", takes the smaller
 * from the larger, 0 where they are equal; or it leaves its cells empty.
 *
 * The chance of each outcome is exact: a part's angle over 360, a thing's
 * count over all the things, a pair's the chances of its two parts
 * multiplied. Angles that the picture does not write must be read off it:
 * all multiples of 30° or all of 45°, unless degrees writes each beside its
 * part.
 */
export type Sector = { color: ColorName; text?: string; thing?: Thing; angle?: number };
export const pointers = ["arrow", "rim"] as const;
export type Pointer = (typeof pointers)[number];
export type Spinner = { sectors: Sector[]; label?: string; pointer?: Pointer };
export const bagHolders = ["jar", "box", "basket"] as const;
export type BagHolder = (typeof bagHolders)[number];
export type BagItem = { thing: Thing; count: number };
export type Bag = { holder?: BagHolder; items: BagItem[]; label?: string };
export const ops = ["+", "×", "difference"] as const;
export type Op = (typeof ops)[number];
export type OutcomeTable = { op: Op; rows?: number[]; cols?: number[]; blank?: boolean };
export type SpinnerScene = {
  kind: "spinner";
  spinners?: Spinner[];
  degrees?: boolean;
  bags?: Bag[];
  table?: OutcomeTable;
};
export type Frac = ReturnType<typeof frac>;

/** The most spinners, jars, parts, kinds of things and things a scene holds. */
const mostSpinners = 3;
const mostBags = 3;
const leastParts = 2;
const mostParts = 12;
const mostItems = 5;
const mostThings = 24;
/** The smallest part, in degrees, and the most rows or columns of a table. */
const leastAngle = 20;
const mostSide = 6;
const dieFaces = [1, 2, 3, 4, 5, 6];

/** The look: a spinner's radius, where its texts and things stand, their sizes, a table's cell. */
// Three spinners, or two beside their table, are drawn smaller to stand in one row.
const radius = (count: number, table: boolean) => (count >= 3 || table ? 72 : 84);
const textAt = 0.64;
const textSize = 18;
const thingSize = 30;
const degreeSize = 14;
const labelSize = 18;
const cell = 40;
const gap = 28;
const widest = 640 - 2 * margin;

const spinnersOf = (s: SpinnerScene) => s.spinners ?? [];
const bagsOf = (s: SpinnerScene) => s.bags ?? [];

/** isEqual tells whether a spinner's parts are equal: none of them gives an angle. */
export function isEqual(sp: Spinner): boolean {
  return sp.sectors.every((x) => x.angle === undefined);
}

/** sweepOf is the angle of a part, in degrees, exact for given angles. */
export function sweepOf(sp: Spinner, j: number): number {
  return sp.sectors[j]!.angle ?? 360 / sp.sectors.length;
}

/** chancesOf is each part's chance, its angle over 360, in the order of the parts. */
export function chancesOf(sp: Spinner): Frac[] {
  return sp.sectors.map((x) =>
    x.angle === undefined ? frac(1, sp.sectors.length) : frac(x.angle, 360),
  );
}

/** bagChances is each thing's chance of being drawn, its count over all the things. */
export function bagChances(bag: Bag): Frac[] {
  const total = totalOf(bag);
  return bag.items.map((item) => frac(item.count, total));
}

export function totalOf(bag: Bag): number {
  return bag.items.reduce((t, item) => t + item.count, 0);
}

/** numberOf is a part's whole number, when its text is one. */
export function numberOf(x: Sector): number | undefined {
  return x.text !== undefined && /^\d+$/.test(x.text) ? Number(x.text) : undefined;
}

/**
 * An outcome of two: the first's and the second's numbers, what the op makes of
 * them, and its chance.
 */
export type Pair = { first: number; second: number; result: number; chance: Frac };

/** apply is what op makes of two numbers. */
export function apply(op: Op, a: number, b: number): number {
  if (op === "difference") return Math.abs(a - b);
  return op === "+" ? a + b : a * b;
}

/**
 * pairsOf lists the outcomes of two — the two spinners, or the two dice of a
 * table with no spinners —, the first's parts or faces in order, each with
 * the second's: the table's op makes the result, a sum when there is no
 * table. It is empty when the scene has no two to pair.
 */
export function pairsOf(s: SpinnerScene): Pair[] {
  const op = s.table?.op ?? "+";
  const spinners = spinnersOf(s);
  if (spinners.length === 2) {
    const [a, b] = spinners as [Spinner, Spinner];
    const ca = chancesOf(a);
    const cb = chancesOf(b);
    return a.sectors.flatMap((x, i) =>
      b.sectors.map((y, j) => {
        const first = numberOf(x)!;
        const second = numberOf(y)!;
        return { first, second, result: apply(op, first, second), chance: times(ca[i]!, cb[j]!) };
      }),
    );
  }
  if (spinners.length > 0 || !s.table) return [];
  const rows = s.table.rows ?? dieFaces;
  const cols = s.table.cols ?? dieFaces;
  const one = frac(1, rows.length * cols.length);
  return rows.flatMap((first) =>
    cols.map((second) => ({ first, second, result: apply(op, first, second), chance: one })),
  );
}

/** sumOf adds chances. */
export function sumOf(chances: readonly Frac[]): Frac {
  return chances.reduce((t, c) => plus(t, c), frac(0));
}

// --- words ------------------------------------------------------------------------------------

function partWords(x: Sector): string {
  const color = colors[x.color].word;
  if (x.text !== undefined) return `${x.text} on ${color}`;
  if (x.thing !== undefined) return `${article(wordOf(x.thing))} on ${color}`;
  return color;
}

/** degreesOf says an angle: "90°", or "51 3/7°" for a seventh of a turn. */
function degreesOf(sp: Spinner, j: number): string {
  const f = frac(
    360 * (sp.sectors[j]!.angle ?? 1),
    sp.sectors[j]!.angle === undefined ? sp.sectors.length : 360,
  );
  return f.q === 1 ? `${f.p}°` : `${Math.floor(f.p / f.q)} ${f.p % f.q}/${f.q}°`;
}

function saySpinner(s: SpinnerScene, sp: Spinner, name: string): string {
  const parts = sp.sectors.map((x) => partWords(x));
  const sizes = isEqual(sp)
    ? `${sp.sectors.length} equal parts`
    : `${sp.sectors.length} parts of ${listOf(sp.sectors.map((_, j) => degreesOf(sp, j)))}`;
  const written = s.degrees ? ", each part's angle written beside it" : "";
  const spin =
    (sp.pointer ?? "arrow") === "arrow"
      ? "an arrow spins on a pin in its middle"
      : "it spins under a pointer on its rim";
  return `${name} has ${sizes}, from the top clockwise: ${listOf(parts)}${written}; ${spin}.`;
}

function bagName(bag: Bag): BagHolder {
  return bag.holder ?? "jar";
}

function sayBag(bag: Bag, name: string): string {
  const things = bag.items.map((item) => count(item.thing, item.count));
  return `${name} holds ${listOf(things)}.`;
}

/** How an op stands in the corner of a table, and what its cells hold, in English and in Russian, one and many. */
const opWords: Record<Op, { sign: string; en: string; ru: string; ofRu: string }> = {
  "+": { sign: "+", en: "sum", ru: "сумма", ofRu: "сумм" },
  "×": { sign: "×", en: "product", ru: "произведение", ofRu: "произведений" },
  difference: { sign: "−", en: "difference", ru: "разность", ofRu: "разностей" },
};

function sayTable(s: SpinnerScene): string {
  const t = s.table!;
  const what = opWords[t.op].en;
  const less = t.op === "difference" ? ", the larger less the smaller" : "";
  const cells = t.blank
    ? `; its cells are empty, for their ${what}s${less}`
    : `, and in each cell their ${what}${less}`;
  const spinners = spinnersOf(s);
  if (spinners.length === 2) {
    const [a, b] = spinners.map((sp, i) =>
      sp.label === undefined
        ? `the ${i === 0 ? "first" : "second"} spinner`
        : `spinner ${sp.label}`,
    );
    return `A table of the outcomes of the two spinners: the numbers of ${a} down the side, those of ${b} along the top${cells}.`;
  }
  const rows = (t.rows ?? dieFaces).map((v) => String(v));
  const cols = (t.cols ?? dieFaces).map((v) => String(v));
  return `A table of the outcomes of two dice: the faces of the first die, ${listOf(rows)}, down the side, those of the second, ${listOf(cols)}, along the top${cells}.`;
}

function describe(s: SpinnerScene): string {
  const out: string[] = [];
  const spinners = spinnersOf(s);
  const bags = bagsOf(s);
  const labelled = (label: string | undefined, word: string) =>
    label === undefined ? undefined : `${capital(word)} ${label}`;
  if (spinners.length === 1)
    out.push(saySpinner(s, spinners[0]!, labelled(spinners[0]!.label, "spinner") ?? "A spinner"));
  else if (spinners.length > 1) {
    const order = ["first", "second", "third"];
    if (spinners.some((sp) => sp.label === undefined))
      out.push(`${capital(["", "", "two", "three"][spinners.length]!)} spinners.`);
    spinners.forEach((sp, i) => {
      out.push(saySpinner(s, sp, labelled(sp.label, "spinner") ?? `The ${order[i]}`));
    });
  }
  bags.forEach((bag) => {
    out.push(sayBag(bag, labelled(bag.label, bagName(bag)) ?? capital(article(bagName(bag)))));
  });
  if (s.table) out.push(sayTable(s));
  return out.join(" ");
}

// --- words in Russian --------------------------------------------------------------------------

const holdersRu: Record<BagHolder, string> = { jar: "банке", box: "коробке", basket: "корзинке" };
const capitalRu = (words: string) => `${words[0]!.toUpperCase()}${words.slice(1)}`;

/** The most characters of a label in Russian: beside a table it stands in a narrow strip. */
const labelRu = (s: SpinnerScene) => (s.table ? 3 : 6);

/**
 * said is a scene in the words of a tongue: in Russian the texts of its parts and its labels are
 * translated, and one that its place has no room for is refused; in English it stands as it is.
 */
function said(s: SpinnerScene, tongue: Tongue): SpinnerScene {
  if (tongue.lang === "en") return s;
  const problems: Problems = [];
  const labelled = <T extends Spinner | Bag>(o: T, path: string): T =>
    o.label === undefined
      ? o
      : { ...o, label: ownShort(tongue, o.label, labelRu(s), `${path}.label`) };
  const r = radius(spinnersOf(s).length, s.table !== undefined);
  const spinners = spinnersOf(s).map((sp, i) => {
    const path = `spinners[${i}]`;
    const sectors = sp.sectors.map((x, j) =>
      x.text === undefined
        ? x
        : { ...x, text: ownShort(tongue, x.text, 3, `${path}.sectors[${j}].text`) },
    );
    const out = labelled({ ...sp, sectors }, path);
    checkRoom(out, path, r, problems);
    return out;
  });
  if (problems.length > 0) throw new SceneError(problems);
  const bags = bagsOf(s).map((bag, i) => labelled(bag, `bags[${i}]`));
  return { ...s, ...(s.spinners && { spinners }), ...(s.bags && { bags }) };
}

/** calledRu is a noun with its label: a letter or a number stands bare, a name in quotes. */
const calledRu = (word: string, label: string) =>
  `${word} ${/\p{L}{2}/u.test(label) ? `«${label}»` : label}`;

/** onRu says a part's colour after "на": "красной", "синей", that is, красной части. */
const onRu = (color: ColorName) => colorsRu[color].f.replace(/ая$/, "ой").replace(/яя$/, "ей");

function partWordsRu(x: Sector, tongue: Tongue): string {
  if (x.text !== undefined) return `${x.text} на ${onRu(x.color)}`;
  if (x.thing !== undefined) return `${wordOf(x.thing, 1, tongue)} на ${onRu(x.color)}`;
  return colorsRu[x.color].f;
}

function saySpinnerRu(s: SpinnerScene, sp: Spinner, name: string, tongue: Tongue): string {
  const k = sp.sectors.length;
  // "Из" takes the genitive, the same for every number of parts from 2.
  const sizes = isEqual(sp)
    ? `из ${k} равных частей`
    : `из ${k} частей с углами ${listRu(sp.sectors.map((_, j) => degreesOf(sp, j)))}`;
  const written = s.degrees ? ", угол каждой части написан рядом с ней" : "";
  const spin =
    (sp.pointer ?? "arrow") === "arrow"
      ? "в центре на оси вращается стрелка"
      : "она вращается под указателем на краю";
  return `${name} ${sizes}, сверху по часовой стрелке: ${listRu(sp.sectors.map((x) => partWordsRu(x, tongue)))}${written}; ${spin}.`;
}

function sayTableRu(s: SpinnerScene): string {
  const t = s.table!;
  const { ru, ofRu } = opWords[t.op];
  const less = t.op === "difference" ? ", из большего числа вычитается меньшее" : "";
  const cells = t.blank ? `клетки пустые, для ${ofRu}${less}` : `в каждой клетке их ${ru}${less}`;
  const spinners = spinnersOf(s);
  if (spinners.length === 2) {
    const [a, b] = spinners.map((sp, i) =>
      sp.label === undefined
        ? `${i === 0 ? "первой" : "второй"} вертушки`
        : calledRu("вертушки", sp.label),
    );
    return `Таблица для двух вертушек: сбоку числа ${a}, сверху числа ${b}; ${cells}.`;
  }
  const [rows, cols] = [t.rows, t.cols].map((side) =>
    listRu((side ?? dieFaces).map((v) => String(v))),
  );
  return `Таблица для двух игральных кубиков: сбоку грани первого кубика, ${rows}, сверху грани второго, ${cols}; ${cells}.`;
}

/** describeRu says a scene in Russian, the same facts as the English words, in their order. */
function describeRu(s: SpinnerScene, tongue: Tongue): string {
  const out: string[] = [];
  const spinners = spinnersOf(s);
  if (spinners.length > 1 && spinners.some((sp) => sp.label === undefined))
    out.push(spinners.length === 2 ? "Две вертушки." : "Три вертушки.");
  spinners.forEach((sp, i) => {
    const bare =
      spinners.length === 1 ? "Вертушка" : `${capitalRu(ordinalRu(i + 1, "f"))} вертушка`;
    out.push(
      saySpinnerRu(s, sp, sp.label === undefined ? bare : calledRu("Вертушка", sp.label), tongue),
    );
  });
  const bags = bagsOf(s);
  const apart = bags.length > 1 && bags.every((bag) => bag.label === undefined);
  bags.forEach((bag, i) => {
    const word = holdersRu[bagName(bag)];
    const place = apart ? `${ofPlaceRu(i + 1)} ${word}` : word;
    const things = listRu(bag.items.map((item) => count(item.thing, item.count, tongue)));
    out.push(
      `${apart && i === 1 ? "Во" : "В"} ${bag.label === undefined ? place : calledRu(word, bag.label)} — ${things}.`,
    );
  });
  if (s.table) out.push(sayTableRu(s));
  return out.join(" ");
}

// --- drawing ----------------------------------------------------------------------------------

/** at is a point at radius r and angle a, clockwise from the top, as fraction.ts measures. */
const at = (r: number, a: number): P => ({ x: r * Math.sin(a), y: -r * Math.cos(a) });
const rad = (degrees: number) => (degrees * Math.PI) / 180;

/** How far a spinner's picture reaches past its circle: its angles, or its pointer on the rim. */
function reachOf(s: SpinnerScene, sp: Spinner): number {
  if (s.degrees) return 44;
  return (sp.pointer ?? "arrow") === "rim" ? 20 : 4;
}

function drawSpinner(pen: Pen, s: SpinnerScene, sp: Spinner, r: number): void {
  const c = { x: 0, y: 0 };
  const sweeps = sp.sectors.map((_, j) => rad(sweepOf(sp, j)));
  let a = 0;
  sp.sectors.forEach((x, j) => {
    pen.el("path", {
      class: "part",
      d: sectorPath(c, r, a, a + sweeps[j]!),
      fill: colors[x.color].fill,
      stroke: ink,
      "stroke-width": 2,
      "stroke-linejoin": "round",
    });
    a += sweeps[j]!;
  });
  pen.el("circle", { cx: 0, cy: 0, r, fill: "none", stroke: ink, "stroke-width": outline });
  a = 0;
  sp.sectors.forEach((x, j) => {
    const mid = a + sweeps[j]! / 2;
    const p = at(r * textAt, mid);
    if (x.text !== undefined) pen.text(p.x, p.y, x.text, { size: textSize, fill: textOn(x.color) });
    if (x.thing !== undefined) drawThing(pen, x.thing, p.x, p.y, thingSize);
    if (s.degrees) {
      const words = degreesOf(sp, j);
      const q = outside(r + 6, mid - Math.PI / 2, textWidth(words, degreeSize), degreeSize);
      pen.text(q.x, q.y, words, { size: degreeSize, weight: 600 });
    }
    a += sweeps[j]!;
  });
  // The arrow, or the pointer, stands over the middle of the first part.
  const toward = sweeps[0]! / 2;
  if ((sp.pointer ?? "arrow") === "arrow") {
    const tip = at(r * 0.3, toward);
    const back = at(r * 0.14, toward + Math.PI);
    pen.el("path", {
      class: "arrow",
      d: `M${n(back.x)} ${n(back.y)}L${n(tip.x)} ${n(tip.y)}`,
      stroke: ink,
      "stroke-width": 5,
      "stroke-linecap": "round",
    });
    arrowHead(pen, at(r * 0.3 + 7, toward), tip, ink, 14);
  } else {
    const tip = at(r - 8, toward);
    const side = 9 / (r + 14);
    pen.el("path", {
      class: "arrow",
      d: poly([tip, at(r + 14, toward - side), at(r + 14, toward + side)]),
      fill: ink,
      stroke: ink,
      "stroke-width": 2,
      "stroke-linejoin": "round",
    });
  }
  pen.el("circle", { cx: 0, cy: 0, r: 6, fill: "#ffffff", stroke: ink, "stroke-width": 2 });
}

/**
 * drawTable draws a table of outcomes, its top left at 0, 0: the op in its
 * corner, the first's numbers down the side, the second's along the top,
 * and the spinners' labels beside them when they have labels.
 */
function drawTable(outer: Pen, s: SpinnerScene): { width: number; height: number } {
  const t = s.table!;
  const names = spinnersOf(s).flatMap((sp) => (sp.label === undefined ? [] : [sp.label]));
  const side = names.length === 2 ? labelSize + 10 : 0;
  const pen = outer.sub();
  const pairs = pairsOf(s);
  const spinners = spinnersOf(s);
  const rows =
    spinners.length === 2
      ? spinners[0]!.sectors.map((x) => x.text!)
      : (t.rows ?? dieFaces).map((v) => String(v));
  const cols =
    spinners.length === 2
      ? spinners[1]!.sectors.map((x) => x.text!)
      : (t.cols ?? dieFaces).map((v) => String(v));
  const w = (cols.length + 1) * cell;
  const h = (rows.length + 1) * cell;
  pen.el("rect", { x: 0, y: 0, width: w, height: cell, fill: soft });
  pen.el("rect", { x: 0, y: 0, width: cell, height: h, fill: soft });
  let lines = "";
  for (let i = 1; i <= rows.length; i++) lines += `M0 ${i * cell}H${w}`;
  for (let j = 1; j <= cols.length; j++) lines += `M${j * cell} 0V${h}`;
  pen.el("path", { d: lines, fill: "none", stroke: ink, "stroke-width": 1.5 });
  pen.el("rect", {
    x: 0,
    y: 0,
    width: w,
    height: h,
    fill: "none",
    stroke: ink,
    "stroke-width": outline,
  });
  pen.text(cell / 2, cell / 2, opWords[t.op].sign, { size: 20, fill: colors.red.dark });
  rows.forEach((words, i) => {
    pen.text(cell / 2, (i + 1.5) * cell, words, { size: textSize });
  });
  cols.forEach((words, j) => {
    pen.text((j + 1.5) * cell, cell / 2, words, { size: textSize });
  });
  if (!t.blank)
    pairs.forEach((p, k) => {
      const i = Math.floor(k / cols.length);
      const j = k % cols.length;
      pen.text((j + 1.5) * cell, (i + 1.5) * cell, String(p.result), {
        size: String(p.result).length > 2 ? 15 : 17,
        weight: 500,
      });
    });
  outer.place(pen, side, side);
  if (side > 0) {
    outer.text(side / 2 - 2, side + (h + cell) / 2, names[0]!, { size: labelSize });
    outer.text(side + (w + cell) / 2, side / 2 - 2, names[1]!, { size: labelSize });
  }
  return { width: w + side, height: h + side };
}

/** A part of the picture: its box about where it is drawn, and a label under it. */
type Block = {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  draw: (pen: Pen) => void;
  label?: string;
};

function blocksOf(s: SpinnerScene): Block[] {
  const spinners = spinnersOf(s);
  const bags = bagsOf(s);
  const r = radius(spinners.length, s.table !== undefined);
  const blocks: Block[] = spinners.map((sp) => {
    const reach = r + reachOf(s, sp);
    return {
      x0: -reach,
      y0: -reach,
      x1: reach,
      y1: reach,
      draw: (pen) => drawSpinner(pen, s, sp, r),
      ...(sp.label === undefined ? {} : { label: sp.label }),
    };
  });
  const fit = Math.max(0, ...bags.map((bag) => totalOf(bag)));
  for (const bag of bags) {
    const group = { holder: bagName(bag), items: bag.items };
    const size = drawGroup(new Pen(), group, fit);
    blocks.push({
      x0: 0,
      y0: 0,
      x1: size.width,
      y1: size.height,
      draw: (pen) => {
        drawGroup(pen, group, fit);
      },
      ...(bag.label === undefined ? {} : { label: bag.label }),
    });
  }
  if (s.table) {
    const size = drawTable(new Pen(), s);
    blocks.push({
      x0: 0,
      y0: 0,
      x1: size.width,
      y1: size.height,
      draw: (pen) => drawTable(pen, s),
    });
  }
  return blocks;
}

type Placed = { block: Block; x: number; y: number };

/**
 * layout puts the parts in rows, left to right — the spinners, then the
 * jars, then the table —, a new row when one would be too wide; each row is
 * centred, its parts' middles on one line, their labels under them.
 */
function layout(s: SpinnerScene): { placed: Placed[]; width: number; height: number } {
  const blocks = blocksOf(s);
  const wide = (b: Block) => b.x1 - b.x0;
  const rows: Block[][] = [];
  for (const b of blocks) {
    const row = rows.at(-1);
    if (row && row.reduce((t, o) => t + wide(o) + gap, 0) + wide(b) <= widest) row.push(b);
    else rows.push([b]);
  }
  const rowWidth = (row: readonly Block[]) =>
    row.reduce((t, b) => t + wide(b), 0) + gap * (row.length - 1);
  const width = Math.max(...rows.map((row) => rowWidth(row)));
  const placed: Placed[] = [];
  let y = margin;
  for (const row of rows) {
    const tall = Math.max(...row.map((b) => b.y1 - b.y0));
    const below = row.some((b) => b.label !== undefined) ? labelSize + 10 : 0;
    let x = margin + (width - rowWidth(row)) / 2;
    for (const b of row) {
      placed.push({ block: b, x: x - b.x0, y: y + (tall - (b.y1 - b.y0)) / 2 - b.y0 });
      x += wide(b) + gap;
    }
    y += tall + below + gap;
  }
  return { placed, width: width + 2 * margin, height: y - gap + margin };
}

// --- the check --------------------------------------------------------------------------------

/**
 * fits tells whether something w pixels wide fits a part of sweep radians at
 * the radius of its texts.
 */
function fits(w: number, sweep: number, r: number): boolean {
  return w <= 2 * r * textAt * Math.sin(Math.min(sweep, Math.PI) / 2) - 4;
}

function checkSector(value: unknown, path: string, problems: Problems): void {
  if (!isObj(value)) {
    problems.push(`${path}: must be an object with a color`);
    return;
  }
  only(value, ["color", "text", "thing", "angle"], path, problems, "a part of a spinner");
  if (!isColor(value.color)) problems.push(`${path}.color: must be a colour of the palette`);
  if (value.text !== undefined && value.thing !== undefined)
    problems.push(`${path}: a part shows a text or a thing, not both`);
  if (value.text !== undefined) text(value.text, `${path}.text`, problems, 3);
  if (value.thing !== undefined) {
    const before = problems.length;
    checkThing(value.thing, `${path}.thing`, problems);
    if (isObj(value.thing) && (value.thing.ask === true || value.thing.empty === true))
      problems.push(`${path}.thing: a part shows what is there: no "?" and no empty place`);
    else if (problems.length === before) {
      const small = smallText(value.thing as Thing, thingSize, `${path}.thing`);
      if (small) problems.push(small);
    }
  }
  if (value.angle !== undefined)
    int(value.angle, `${path}.angle`, problems, leastAngle, 360 - leastAngle);
}

/**
 * checkAngles refuses angles given to some parts only, angles that do not make
 * a whole turn, and angles the picture cannot show.
 */
function checkAngles(sp: Spinner, path: string, degrees: boolean, problems: Problems): void {
  const given = sp.sectors.filter((x) => x.angle !== undefined).length;
  if (given === 0) return;
  if (given < sp.sectors.length) {
    problems.push(`${path}.sectors: give every part its angle, or none of them for equal parts`);
    return;
  }
  const total = sp.sectors.reduce((t, x) => t + x.angle!, 0);
  if (total !== 360) problems.push(`${path}.sectors: the angles add up to ${total}°, not 360°`);
  const readable = [30, 45].some((k) => sp.sectors.every((x) => x.angle! % k === 0));
  if (!degrees && !readable)
    problems.push(
      `${path}.sectors: the picture cannot show these angles; give all multiples of 30° or all of 45°, or degrees: true`,
    );
}

function checkRoom(sp: Spinner, path: string, r: number, problems: Problems): void {
  sp.sectors.forEach((x, j) => {
    const sweep = rad(sweepOf(sp, j));
    if (x.text !== undefined && !fits(textWidth(x.text, textSize), sweep, r))
      problems.push(
        `${path}.sectors[${j}].text: "${x.text}" does not fit a part of ${degreesOf(sp, j)}`,
      );
    if (x.thing !== undefined && !fits(thingSize, sweep, r))
      problems.push(
        `${path}.sectors[${j}].thing: a thing does not fit a part of ${degreesOf(sp, j)}`,
      );
  });
}

function checkSpinner(
  value: unknown,
  path: string,
  scene: Obj,
  r: number,
  problems: Problems,
): void {
  if (!isObj(value)) {
    problems.push(`${path}: must be an object with sectors`);
    return;
  }
  only(value, ["sectors", "label", "pointer"], path, problems, "a spinner");
  if (value.label !== undefined) text(value.label, `${path}.label`, problems, 3);
  if (value.pointer !== undefined) oneOf(value.pointer, pointers, `${path}.pointer`, problems);
  const before = problems.length;
  list(value.sectors, `${path}.sectors`, problems, leastParts, mostParts).forEach((x, j) => {
    checkSector(x, `${path}.sectors[${j}]`, problems);
  });
  if (problems.length > before) return;
  const sp = value as unknown as Spinner;
  checkAngles(sp, path, scene.degrees === true, problems);
  if (problems.length === before) checkRoom(sp, path, r, problems);
}

function checkBag(value: unknown, path: string, problems: Problems): void {
  if (!isObj(value)) {
    problems.push(`${path}: must be an object with items`);
    return;
  }
  only(value, ["holder", "items", "label"], path, problems, "a jar of things");
  if (value.holder !== undefined) oneOf(value.holder, bagHolders, `${path}.holder`, problems);
  if (value.label !== undefined) text(value.label, `${path}.label`, problems, 3);
  const before = problems.length;
  const items = list(value.items, `${path}.items`, problems, 1, mostItems);
  items.forEach((item, j) => {
    const at = `${path}.items[${j}]`;
    if (!isObj(item)) {
      problems.push(`${at}: must be an object with a thing and a count`);
      return;
    }
    only(item, ["thing", "count"], at, problems, "an item of a jar");
    const was = problems.length;
    checkThing(item.thing, `${at}.thing`, problems);
    if (problems.length === was) {
      const t = item.thing as Thing;
      if (typeof t === "object" && ("ask" in t || "empty" in t))
        problems.push(`${at}.thing: a jar holds things: no "?" and no empty place`);
      const small = smallText(t, 32, `${at}.thing`);
      if (small) problems.push(small);
    }
    int(item.count, `${at}.count`, problems, 1, mostThings);
  });
  if (problems.length > before) return;
  const bag = value as unknown as Bag;
  bag.items.forEach((item, j) => {
    const first = bag.items.findIndex((o) => sameThing(o.thing, item.thing));
    if (first !== j)
      problems.push(`${path}.items[${j}]: ${wordOf(item.thing, 2)} stand in two items`);
  });
  const total = totalOf(bag);
  if (total < 2 || total > mostThings)
    problems.push(`${path}.items: a jar holds from 2 to ${mostThings} things, not ${total}`);
}

function checkTable(value: unknown, scene: SpinnerScene, problems: Problems): void {
  if (!isObj(value)) {
    problems.push("table: must be an object with an op");
    return;
  }
  only(value, ["op", "rows", "cols", "blank"], "table", problems, "a table of outcomes");
  oneOf(value.op, ops, "table.op", problems);
  if (value.blank !== undefined && value.blank !== true)
    problems.push("table.blank: must be true, or left out");
  const spinners = spinnersOf(scene);
  if (spinners.length === 2) {
    for (const side of ["rows", "cols"] as const)
      if (value[side] !== undefined)
        problems.push(
          `table.${side}: the table lists the numbers of the two spinners; leave ${side} out`,
        );
    spinners.forEach((sp, i) => {
      if (!isEqual(sp))
        problems.push(
          `spinners[${i}].sectors: the cells of a table are alike in chance only for spinners of equal parts`,
        );
      if (sp.sectors.length > mostSide)
        problems.push(
          `spinners[${i}].sectors: a table lists at most ${mostSide} parts of a spinner`,
        );
    });
    return;
  }
  if (spinners.length > 0) {
    problems.push(
      "table: a table lists the outcomes of two spinners, or of two dice when there are none",
    );
    return;
  }
  for (const side of ["rows", "cols"] as const)
    if (value[side] !== undefined)
      list(value[side], `table.${side}`, problems, 6, 6).forEach((v, i) => {
        int(v, `table.${side}[${i}]`, problems, 0, 99);
      });
}

function check(scene: Obj, problems: Problems): void {
  const spinners =
    scene.spinners === undefined ? [] : list(scene.spinners, "spinners", problems, 1, mostSpinners);
  const bags = scene.bags === undefined ? [] : list(scene.bags, "bags", problems, 1, mostBags);
  if (scene.degrees !== undefined && scene.degrees !== true)
    problems.push("degrees: must be true, or left out");
  if (scene.degrees === true && spinners.length === 0)
    problems.push("degrees: there is no spinner to write them on");
  if (spinners.length === 0 && bags.length === 0 && scene.table === undefined)
    problems.push("scene: give spinners, bags or a table");
  const r = radius(spinners.length, scene.table !== undefined);
  spinners.forEach((sp, i) => {
    checkSpinner(sp, `spinners[${i}]`, scene, r, problems);
  });
  bags.forEach((bag, i) => {
    checkBag(bag, `bags[${i}]`, problems);
  });
  if (problems.length > 0) return;
  const s = scene as unknown as SpinnerScene;
  if (s.table !== undefined) checkTable(s.table, s, problems);
  if (s.table !== undefined && spinnersOf(s).length === 2)
    spinnersOf(s).forEach((sp, i) => {
      sp.sectors.forEach((x, j) => {
        if (numberOf(x) === undefined)
          problems.push(
            `spinners[${i}].sectors[${j}].text: a table of outcomes reads a whole number on each part`,
          );
      });
    });
  const labels = [...spinnersOf(s), ...bagsOf(s)].flatMap((o) =>
    o.label === undefined ? [] : [o.label],
  );
  if (new Set(labels).size < labels.length)
    problems.push("scene: two spinners or jars share a label");
}

/** spinner is the kind of chance: spinners, jars of things and a table of outcomes. */
export const spinner: Kind = {
  kind: "spinner",
  members: ["kind", "spinners", "degrees", "bags", "table"],
  languages: ["en", "ru"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    check(scene, problems);
  },
  draw(scene: Obj, pen: Pen) {
    const s = said(scene as unknown as SpinnerScene, pen.tongue);
    const { placed, width, height } = layout(s);
    for (const { block, x, y } of placed) {
      const sub = pen.sub();
      block.draw(sub);
      pen.place(sub, x, y);
      if (block.label !== undefined)
        pen.text(x + (block.x0 + block.x1) / 2, y + block.y1 + 6 + labelSize / 2, block.label, {
          size: labelSize,
        });
    }
    return { width, height };
  },
  describe(scene: Obj, tongue: Tongue = english) {
    const s = said(scene as unknown as SpinnerScene, tongue);
    return tongue.lang === "ru" ? describeRu(s, tongue) : describe(s);
  },
};
