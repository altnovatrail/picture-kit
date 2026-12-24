import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, type Tongue } from "../lang.ts";
import type { Pen } from "../pen.ts";
import { int, isObj, list, type Obj, only, type Problems, text } from "../read.ts";
import { colorsRu, counted, noun, plural } from "../ru.ts";
import { colors, ink } from "../style.ts";
import { n, type P } from "../svg.ts";
import { checkThing, drawThing, nounOf, type Thing, wordOf } from "../things.ts";
import { smallText } from "./commands-parts.ts";

/**
 * Necklace: beads on a string — closed, a necklace or a bracelet, its first
 * bead at the top and the rest going round clockwise; or open, laid out flat
 * from the left. A bead is any thing: a ball of a colour, a shape, an emoji,
 * a card of one or two characters, "?" where the question asks, or an empty
 * place; a bead is too small for a label or a weight. A closed necklace
 * may have a clasp at the top, between its last bead and its first, and an
 * open one the two halves of a clasp at its ends; scissors may mark a cut
 * after a bead. Several necklaces stand in a row, each with its label; one
 * marked newRow starts a row of its own, such as the options under the
 * necklace a question shows.
 */
export type Necklace = {
  beads: Thing[];
  newRow?: boolean;
  open?: boolean;
  /** Whether an open string ends at its first and its last bead, with no string beyond them. */
  bare?: boolean;
  clasp?: boolean;
  cut?: number;
  label?: string;
};
export type NecklaceScene = { kind: "necklace"; necklaces: Necklace[] };

const bead = 30;
/** A card bead is drawn a little bigger, so that its letters come out no smaller than 14 px. */
const cardBead = 32;
/** pitch is the length of string from a bead to the next. */
const pitch = 36;
/** Round a closed necklace, beads with square corners — cards and squares — need more string, so that two at a slant keep apart. */
const boxyPitch = 46;
const mostBeads = 16;
const wide = 616;
const rowGap = 18;
const colGap = 22;
const labelH = 30;

/** claspGap is the length of string between the beads on the two sides of a clasp. */
const claspGap = 62;

function isCard(b: Thing): boolean {
  return typeof b === "object" && "card" in b;
}

function beadSize(b: Thing): number {
  return isCard(b) ? cardBead : bead;
}

function isBoxy(b: Thing): boolean {
  return isCard(b) || (typeof b === "object" && "shape" in b && b.shape === "square");
}

/** ringPitch is the pitch of every closed necklace of a scene, so that they compare bead by bead. */
function ringPitch(s: NecklaceScene): number {
  return s.necklaces.some((k) => !k.open && k.beads.some(isBoxy)) ? boxyPitch : pitch;
}

/** radiusOf is the radius of every closed necklace of a scene: room for the beads of each, and its clasp. */
function radiusOf(s: NecklaceScene): number {
  const p = ringPitch(s);
  const needs = s.necklaces
    .filter((k) => !k.open)
    .map((k) => (k.clasp ? (k.beads.length - 1) * p + claspGap : k.beads.length * p));
  return Math.max(44, ...needs.map((length) => length / (2 * Math.PI)));
}

type Item = { k: Necklace; w: number; h: number };

/** endsOf is how far an open necklace reaches past its first and its last bead. */
const endsOf = (k: Necklace): number => (k.clasp ? 30 : k.bare ? 2 : 16);

/** sizeOf is the box a necklace takes, its label under it included. */
function sizeOf(k: Necklace, r: number): { w: number; h: number } {
  const label = k.label ? labelH : 0;
  if (k.open) {
    const ends = endsOf(k);
    return {
      w: (k.beads.length - 1) * pitch + bead + 2 * ends,
      h: bead + (k.cut ? 36 : 0) + 8 + label,
    };
  }
  const reach = r + (k.cut ? 46 : bead / 2 + 4);
  return { w: 2 * reach, h: 2 * reach + label };
}

/** rowsOf lays the necklaces out in rows no wider than the picture. */
function rowsOf(s: NecklaceScene): { items: Item[]; w: number; h: number }[] {
  const r = radiusOf(s);
  const rows: { items: Item[]; w: number; h: number }[] = [];
  for (const k of s.necklaces) {
    const { w, h } = sizeOf(k, r);
    const row = rows[rows.length - 1];
    if (row && !k.newRow && row.w + colGap + w <= wide) {
      row.items.push({ k, w, h });
      row.w += colGap + w;
      row.h = Math.max(row.h, h);
    } else rows.push({ items: [{ k, w, h }], w, h });
  }
  return rows;
}

/** anglesOf places the beads round the circle: the first at the top, or just after the clasp. */
function anglesOf(k: Necklace, r: number): number[] {
  const count = k.beads.length;
  const top = -Math.PI / 2;
  if (!k.clasp) return k.beads.map((_, i) => top + (i * 2 * Math.PI) / count);
  const gap = claspGap / r;
  const step = (2 * Math.PI - gap) / (count - 1);
  return k.beads.map((_, i) => top + gap / 2 + i * step);
}

function at(c: P, r: number, a: number): P {
  return { x: c.x + r * Math.cos(a), y: c.y + r * Math.sin(a) };
}

/**
 * The colour of a clasp's metal: no colour a bead takes. A clasp is drawn in lines alone, a thin
 * ring and an open hook, never a filled shape, so that it is never counted as a bead.
 */
export const metal = "#59606b";
const metalLine = {
  fill: "none",
  stroke: metal,
  "stroke-width": 2.5,
  "stroke-linecap": "round",
} as const;

/** ringAt draws the ring of a clasp, centred at c. */
function ringAt(pen: Pen, c: P): void {
  pen.el("circle", { cx: c.x, cy: c.y, r: 4, ...metalLine });
}

/** hookAt draws the open hook of a clasp, centred at c, its opening the way of angle. */
function hookAt(pen: Pen, c: P, angle: number): void {
  const r = 5;
  const open = 0.9;
  const a = at(c, r, angle + open);
  const b = at(c, r, angle - open);
  pen.el("path", { d: `M${n(a.x)} ${n(a.y)}A${r} ${r} 0 1 1 ${n(b.x)} ${n(b.y)}`, ...metalLine });
}

/** claspAt draws a small clasp along the string: two links of a chain, caught in each other. */
function claspAt(pen: Pen, c: P, angle: number): void {
  const ux = Math.cos(angle);
  const uy = Math.sin(angle);
  const deg = (angle * 180) / Math.PI;
  pen.add('<g class="clasp">');
  for (const side of [-1, 1]) {
    const x = c.x + side * ux * 4.5;
    const y = c.y + side * uy * 4.5;
    pen.el("ellipse", {
      cx: x,
      cy: y,
      rx: 6.5,
      ry: 3.5,
      transform: `rotate(${n(deg)} ${n(x)} ${n(y)})`,
      ...metalLine,
    });
  }
  pen.add("</g>");
}

/** scissors mark a cut: a dashed line across the string and the scissors beside it. */
function scissors(pen: Pen, from: P, to: P, beside: P): void {
  pen.add('<g class="cut">');
  pen.el("path", {
    d: `M${n(from.x)} ${n(from.y)}L${n(to.x)} ${n(to.y)}`,
    stroke: colors.red.fill,
    "stroke-width": 3,
    "stroke-dasharray": "4 3",
    "stroke-linecap": "round",
  });
  drawThing(pen, "thing.scissors", beside.x, beside.y, 28);
  pen.add("</g>");
}

function drawBeads(pen: Pen, beads: readonly Thing[], places: readonly P[]): void {
  beads.forEach((b, i) => {
    const p = places[i]!;
    pen.add('<g class="bead">');
    drawThing(pen, b, p.x, p.y, beadSize(b));
    pen.add("</g>");
  });
}

function drawClosed(pen: Pen, k: Necklace, c: P, r: number): void {
  const angles = anglesOf(k, r);
  const top = -Math.PI / 2;
  if (k.clasp) {
    // The string runs round from one side of the clasp to the other.
    const gap = 9 / r;
    const a = at(c, r, top + gap);
    const b = at(c, r, top - gap);
    pen.el("path", {
      d: `M${n(a.x)} ${n(a.y)}A${n(r)} ${n(r)} 0 1 1 ${n(b.x)} ${n(b.y)}`,
      fill: "none",
      stroke: ink,
      "stroke-width": 2.2,
      class: "string",
    });
  } else
    pen.el("circle", {
      cx: c.x,
      cy: c.y,
      r,
      fill: "none",
      stroke: ink,
      "stroke-width": 2.2,
      class: "string",
    });
  drawBeads(
    pen,
    k.beads,
    angles.map((a) => at(c, r, a)),
  );
  if (k.clasp) claspAt(pen, at(c, r, top), 0);
  if (k.cut !== undefined) {
    const i = k.cut - 1;
    const a = angles[i]!;
    const b = i + 1 < angles.length ? angles[i + 1]! : angles[0]! + 2 * Math.PI;
    const mid = (a + b) / 2;
    scissors(pen, at(c, r - 11, mid), at(c, r + 11, mid), at(c, r + 31, mid));
  }
}

function drawOpen(pen: Pen, k: Necklace, x: number, y: number): void {
  const ends = endsOf(k);
  const first = x + ends + bead / 2;
  const places = k.beads.map((_, i) => ({ x: first + i * pitch, y }));
  const last = places[places.length - 1]!.x;
  pen.el("path", {
    d: k.bare
      ? `M${n(first)} ${n(y)}H${n(last)}`
      : `M${n(first - bead / 2 - ends + 6)} ${n(y)}H${n(last + bead / 2 + ends - 6)}`,
    stroke: ink,
    "stroke-width": 2.2,
    "stroke-linecap": "round",
    class: "string",
  });
  if (k.clasp) {
    pen.add('<g class="clasp">');
    ringAt(pen, { x: first - bead / 2 - ends + 9, y });
    hookAt(pen, { x: last + bead / 2 + ends - 11, y }, Math.PI);
    pen.add("</g>");
  } else if (!k.bare)
    for (const end of [first - bead / 2 - ends + 6, last + bead / 2 + ends - 6])
      pen.el("circle", { cx: end, cy: y, r: 3.5, fill: ink });
  drawBeads(pen, k.beads, places);
  if (k.cut !== undefined) {
    const cx = first + (k.cut - 0.5) * pitch;
    scissors(pen, { x: cx, y: y - 12 }, { x: cx, y: y + 12 }, { x: cx, y: y + 34 });
  }
}

function checkNecklace(value: unknown, path: string, problems: Problems): void {
  if (!isObj(value)) {
    problems.push(`${path}: must be a necklace: an object with beads`);
    return;
  }
  only(value, ["beads", "open", "bare", "clasp", "cut", "label", "newRow"], path, problems);
  if (value.newRow !== undefined && typeof value.newRow !== "boolean")
    problems.push(`${path}.newRow: must be true or false`);
  if (value.open !== undefined && typeof value.open !== "boolean")
    problems.push(`${path}.open: must be true or false`);
  const open = value.open === true;
  const beads = list(value.beads, `${path}.beads`, problems, open ? 2 : 3, mostBeads);
  beads.forEach((b, i) => {
    const mark = problems.length;
    checkThing(b, `${path}.beads[${i}]`, problems);
    if (problems.length > mark) return;
    const small = smallText(b as Thing, beadSize(b as Thing), `${path}.beads[${i}]`);
    if (small) problems.push(`${small}; write on a card bead of one or two characters`);
  });
  if (value.clasp !== undefined && typeof value.clasp !== "boolean")
    problems.push(`${path}.clasp: must be true or false`);
  if (value.bare !== undefined) {
    if (value.bare !== true) problems.push(`${path}.bare: must be true, or left out`);
    else if (!open)
      problems.push(`${path}.bare: a closed necklace has no ends; only an open one is bare`);
    else if (value.clasp === true)
      problems.push(`${path}.bare: the clasp stands at the ends of the string; leave one out`);
  }
  if (value.cut !== undefined && beads.length >= 2) {
    if (!open && value.clasp === true && value.cut === beads.length)
      problems.push(
        `${path}.cut: the clasp stands between the last bead and the first; cut after another bead`,
      );
    else int(value.cut, `${path}.cut`, problems, 1, open ? beads.length - 1 : beads.length);
  }
  if (value.label !== undefined) text(value.label, `${path}.label`, problems, 4);
}

const ordinals = [
  "1st",
  "2nd",
  "3rd",
  "4th",
  "5th",
  "6th",
  "7th",
  "8th",
  "9th",
  "10th",
  "11th",
  "12th",
  "13th",
  "14th",
  "15th",
  "16th",
];

function beadWord(b: Thing): string {
  if (typeof b !== "string" && "ball" in b) return `${colors[b.ball].word} bead`;
  return wordOf(b);
}

function sayOne(k: Necklace): string {
  const count = k.beads.length;
  const words = k.beads.map(beadWord).join(", ");
  if (k.open) {
    const clasp = k.clasp
      ? ", the two halves of a clasp at its ends"
      : k.bare
        ? ", a bead at each end of the string"
        : "";
    const cut =
      k.cut !== undefined
        ? ` Scissors mark a cut between the ${ordinals[k.cut - 1]} bead and the ${ordinals[k.cut]}.`
        : "";
    return `an open string of ${count} beads${clasp}, from the left: ${words}.${cut}`;
  }
  const cut =
    k.cut !== undefined
      ? ` Scissors mark a cut between the ${ordinals[k.cut - 1]} bead and the ${
          k.cut === count ? "1st" : ordinals[k.cut]
        }.`
      : "";
  return k.clasp
    ? `a closed necklace of ${count} beads with a clasp at the top; clockwise from the clasp: ${words}.${cut}`
    : `a closed necklace of ${count} beads; clockwise from the top: ${words}.${cut}`;
}

// Words in Russian.

const beadRu = noun("f", "бусина", "бусины", "бусин", "бусины");
const necklaceRu = noun("n", "ожерелье", "ожерелья", "ожерелий", "ожерелья");

function beadWordRu(b: Thing): string {
  if (typeof b !== "string" && "ball" in b) return `${colorsRu[b.ball].f} ${beadRu.one}`;
  return nounOf(b).one;
}

/** ofBeads says how many beads a string is made of: "из 1 бусины", "из 8 бусин". */
function ofBeads(count: number): string {
  return `из ${count} ${plural(count, "бусины", "бусин", "бусин")}`;
}

function sayOneRu(k: Necklace): string {
  const count = k.beads.length;
  const words = k.beads.map(beadWordRu).join(", ");
  const cut = (next: number) =>
    k.cut !== undefined ? ` Ножницы отмечают разрез между ${k.cut}-й и ${next}-й бусинами.` : "";
  if (k.open) {
    const clasp = k.clasp
      ? ", с двумя половинками застёжки на концах"
      : k.bare
        ? ", на каждом конце нитки бусина"
        : "";
    return `незамкнутая нитка ${ofBeads(count)}${clasp}, слева направо: ${words}.${cut((k.cut ?? 0) + 1)}`;
  }
  const next = k.cut === count ? 1 : (k.cut ?? 0) + 1;
  return k.clasp
    ? `замкнутое ожерелье ${ofBeads(count)} с застёжкой сверху; по часовой стрелке от застёжки: ${words}.${cut(next)}`
    : `замкнутое ожерелье ${ofBeads(count)}; по часовой стрелке, начиная сверху: ${words}.${cut(next)}`;
}

function describeRu(s: NecklaceScene, tongue: Tongue): string {
  if (s.necklaces.length === 1) {
    const k = s.necklaces[0]!;
    const one = sayOneRu(k);
    return `${one[0]!.toUpperCase()}${one.slice(1)}${k.label ? ` Подпись: ${tongue.own(k.label)}.` : ""}`;
  }
  const rows = rowsOf(s);
  const labelled = s.necklaces.some((k) => k.label);
  const nameOf = (k: Necklace, i: number) =>
    k.label
      ? `Ожерелье ${tongue.own(k.label)}`
      : `Ожерелье ${i + 1}${labelled ? ", без подписи" : ""}`;
  return [
    `${counted(s.necklaces.length, necklaceRu)}${rows.length > 1 ? ` в ${rows.length} рядах, ряд за рядом` : ""}, слева направо.`,
    ...s.necklaces.map((k, i) => `${nameOf(k, i)}: ${sayOneRu(k)}`),
  ].join(" ");
}

export const necklace: Kind = {
  kind: "necklace",
  members: ["kind", "necklaces"],
  languages: ["en", "ru"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    list(scene.necklaces, "necklaces", problems, 1, 6).forEach((k, i) => {
      checkNecklace(k, `necklaces[${i}]`, problems);
    });
    if (problems.length > 0) return;
    const s = scene as unknown as NecklaceScene;
    const r = radiusOf(s);
    s.necklaces.forEach((k, i) => {
      const { w } = sizeOf(k, r);
      if (w > wide)
        problems.push(
          `necklaces[${i}].beads: ${k.beads.length} beads make it ${Math.round(w)} px wide, more than ${wide}; use fewer beads${k.clasp ? " or no clasp" : ""}`,
        );
    });
  },
  draw(scene: Obj, pen: Pen) {
    const s = scene as unknown as NecklaceScene;
    const r = radiusOf(s);
    const rows = rowsOf(s);
    const width = Math.max(...rows.map((row) => row.w));
    let y = margin;
    for (const row of rows) {
      let x = margin + (width - row.w) / 2;
      for (const item of row.items) {
        const k = item.k;
        const body = row.h - (row.items.some((o) => o.k.label) ? labelH : 0);
        const cy = y + body / 2;
        pen.add('<g class="necklace">');
        if (k.open) drawOpen(pen, k, x, cy - (k.cut ? 18 : 0));
        else drawClosed(pen, k, { x: x + item.w / 2, y: cy }, r);
        pen.add("</g>");
        if (k.label)
          pen.text(x + item.w / 2, y + body + labelH / 2, pen.tongue.own(k.label), {
            size: 18,
          });
        x += item.w + colGap;
      }
      y += row.h + rowGap;
    }
    return { width: width + 2 * margin, height: y - rowGap + margin };
  },
  describe(scene: Obj, tongue: Tongue = english) {
    const s = scene as unknown as NecklaceScene;
    if (tongue.lang === "ru") return describeRu(s, tongue);
    if (s.necklaces.length === 1) {
      const one = sayOne(s.necklaces[0]!);
      return `${one[0]!.toUpperCase()}${one.slice(1)}${s.necklaces[0]!.label ? ` It is labelled ${s.necklaces[0]!.label}.` : ""}`;
    }
    const rows = rowsOf(s);
    // A necklace with no label is named by its place, said not to be a label where others have one.
    const labelled = s.necklaces.some((k) => k.label);
    const nameOf = (k: Necklace, i: number) =>
      k.label ? `Necklace ${k.label}` : `Necklace ${i + 1}${labelled ? ", with no label" : ""}`;
    return [
      `${s.necklaces.length} necklaces${rows.length > 1 ? ` in ${rows.length} rows, read row by row` : ""}, from the left.`,
      ...s.necklaces.map((k, i) => `${nameOf(k, i)}: ${sayOne(k)}`),
    ].join(" ");
  },
};
