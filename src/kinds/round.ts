import { SceneError } from "../error.ts";
import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, type Lang, nameOf as nameIn, type Tongue } from "../lang.ts";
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
import {
  type Adjective,
  adjective,
  colorsRu,
  counted,
  described,
  type Gender,
  type Noun,
  noun,
  ordinalRu,
  plural,
} from "../ru.ts";
import { type ColorName, colorNames, colors, ink, isColor, outline, textOn } from "../style.ts";
import { n, type P, poly } from "../svg.ts";
import { checkThing, drawThing, nounOf, sameThing, type Thing, wordOf } from "../things.ts";
import { article, capital, listOf } from "../words.ts";
import { smallText } from "./commands-parts.ts";

/**
 * Round: equal places round a circle — places on a ring, seats round a
 * table, places round a lake, the cabins of a wheel, the parts of a plate
 * —, the first at the
 * top and the rest clockwise, place k at the k-th position. A place may hold
 * a thing (a person, an animal, a ball, a card, "?" where the question
 * asks), carry a name outside the ring, be coloured, or be crossed out, as
 * one counted out has left. numbers writes every place's number outside it.
 * A ring may be unseen: only its listed places are drawn, each where it
 * stands among count places, and the ring between them is dotted, so that
 * a task asks how many places there are and the picture does not count
 * them; the words then never say the count. Straight lines join places —
 * through the centre when they stand opposite —; arcs outside the ring give
 * the length along it from a place clockwise to another, or "?"; around is
 * the length of the whole ring. start rings a place in red, way shows the
 * way round by an arrow inside, and jumps draws the first jumps from the
 * start, step places each, the way round; showWay keeps the arrow of way
 * beside them, for a jump over half a ring may be seen as going the other way.
 * after draws the same ring again on
 * the right, as it stands after it turned, some of its places shown.
 */
export const looks = ["seats", "table", "lake", "wheel", "plate"] as const;
export type Look = (typeof looks)[number];
export const ways = ["clockwise", "anticlockwise"] as const;
export type Way = (typeof ways)[number];
export type RoundPlace = {
  at: number;
  thing?: Thing;
  label?: string;
  fill?: ColorName;
  out?: boolean;
};
export type RoundArc = { from: number; to: number; length?: number; ask?: true };
export type RoundScene = {
  kind: "round";
  count: number;
  look?: Look;
  places?: RoundPlace[];
  numbers?: boolean;
  unseen?: boolean;
  chords?: [number, number][];
  arcs?: RoundArc[];
  unit?: string;
  around?: number;
  start?: number;
  way?: Way;
  jumps?: { step: number; count: number };
  showWay?: boolean;
  after?: RoundPlace[];
  facts?: { gaps: number[] };
};

/** The most places a ring drawn whole has, and the most an unseen ring stands for. */
const mostDrawn = 24;
export const mostCount = 1000;
/** The most places an unseen ring draws, and a ring that turns. */
const mostListed = 16;
const mostTurning = 10;
const labelMost = 6;
const unitMost = 3;
const mostChords = 6;
const mostArcs = 6;
const mostJumps = 6;
const lengthMost = largestNumber;
const largestUnseen = 250;
/** The widest picture, its margins left out. */
const wide = 616;
const numberSize = 16;
const labelSize = 16;
const arcLabelSize = 16;
/** The red of a start ring, a cross and a jump, and the gap between two rings. */
const between = 78;

const nouns: Record<Look, [string, string]> = {
  seats: ["place", "places"],
  table: ["seat", "seats"],
  lake: ["place", "places"],
  wheel: ["cabin", "cabins"],
  plate: ["part", "parts"],
};

/** angleOf is the angle of place at among count, the first at the top, clockwise. */
export function angleOf(count: number, at: number): number {
  return -Math.PI / 2 + ((at - 1) * 2 * Math.PI) / count;
}

/** wrap brings a place number back onto the ring, 1 to count. */
export function wrap(count: number, at: number): number {
  return ((((at - 1) % count) + count) % count) + 1;
}

/** opposite tells whether two places of a ring of count stand opposite: half the ring apart. */
export function opposite(count: number, a: number, b: number): boolean {
  return count % 2 === 0 && wrap(count, a - b) === count / 2;
}

/** markerOf is the size of a place's mark: smaller on a ring of more places. */
function markerOf(s: RoundScene): number {
  if (s.unseen) return 34;
  const k = s.count;
  return k <= 6 ? 46 : k <= 10 ? 42 : k <= 14 ? 38 : k <= 18 ? 34 : 30;
}

/**
 * radiusOf is the radius of the circle the places stand on: room for each
 * place and a gap; on an unseen ring, room between the two drawn places that
 * stand closest, up to the largest ring a picture holds.
 */
function radiusOf(s: RoundScene): number {
  if (s.unseen) {
    const at = drawnPlaces(s);
    const closest = Math.min(
      ...at.map((a, i) => wrap(s.count, at[(i + 1) % at.length]! - a + 1) - 1 || s.count),
    );
    return Math.min(
      largestUnseen,
      Math.max(150, ((markerOf(s) + 8) * s.count) / (2 * Math.PI * closest)),
    );
  }
  const m = markerOf(s);
  if (s.look === "plate") return Math.max(92, (s.count * (m + 8)) / (1.2 * Math.PI));
  return Math.max(92, (s.count * (m + 12)) / (2 * Math.PI));
}

/** innerOf is the radius of the free middle of a ring, inside its places. */
function innerOf(s: RoundScene, r: number, m: number): number {
  return s.look === "plate" ? 0.6 * r - m / 2 - 6 : r - m / 2 - 8;
}

function placesOf(s: RoundScene): RoundPlace[] {
  return s.places ?? [];
}

/** placeAt is the listed place at a number, if the scene lists it. */
export function placeAt(places: readonly RoundPlace[], at: number): RoundPlace | undefined {
  return places.find((p) => p.at === at);
}

/** drawnPlaces are the numbers of the places a ring draws: every one, or the listed ones when unseen. */
export function drawnPlaces(s: RoundScene): number[] {
  if (!s.unseen) return Array.from({ length: s.count }, (_, i) => i + 1);
  return placesOf(s)
    .map((p) => p.at)
    .sort((a, b) => a - b);
}

/** gapsOf lists the gaps an arc covers, from its first place clockwise to its last: gap i lies between place i and the next. */
export function gapsOf(count: number, from: number, to: number): number[] {
  const out: number[] = [];
  for (let at = from; at !== to; at = wrap(count, at + 1)) out.push(at);
  return out;
}

// --- arcs: what their lengths tell ------------------------------------------------------

type Frac = { p: number; q: number };

export function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y) [x, y] = [y, x % y];
  return x || 1;
}

export function frac(p: number, q = 1): Frac {
  const g = gcd(p, q) * (q < 0 ? -1 : 1);
  return { p: p / g, q: q / g };
}

export const plus = (a: Frac, b: Frac): Frac => frac(a.p * b.q + b.p * a.q, a.q * b.q);
export const minus = (a: Frac, b: Frac): Frac => frac(a.p * b.q - b.p * a.q, a.q * b.q);
export const times = (a: Frac, b: Frac): Frac => frac(a.p * b.p, a.q * b.q);
export const over = (a: Frac, b: Frac): Frac => frac(a.p * b.q, a.q * b.p);

/**
 * arcValue tells what the lengths of a ring's arcs, and of the whole ring,
 * say of the length along the ring from one place clockwise to another: a
 * number when they decide it, "open" when they leave it open, "clash" when
 * they contradict one another. Each length is a sum of the gaps between
 * neighbouring places it covers, so the lengths are equations in the gaps,
 * solved exactly in fractions.
 */
export function arcValue(
  s: RoundScene,
  target?: { from: number; to: number },
): number | "open" | "clash" {
  const k = s.count;
  const rows: { a: Frac[]; b: Frac }[] = [];
  const row = (gaps: number[], b: number) => {
    const a = Array.from({ length: k }, () => frac(0));
    for (const g of gaps) a[g - 1] = frac(1);
    rows.push({ a, b: frac(b) });
  };
  for (const arc of s.arcs ?? [])
    if (arc.length !== undefined) row(gapsOf(k, arc.from, arc.to), arc.length);
  if (s.around !== undefined)
    row(
      Array.from({ length: k }, (_, i) => i + 1),
      s.around,
    );
  // Bring the rows to a reduced echelon form, each pivot 1 and alone in its column.
  const pivots: number[] = [];
  let r = 0;
  for (let c = 0; c < k && r < rows.length; c++) {
    const at = rows.findIndex((x, i) => i >= r && x.a[c]!.p !== 0);
    if (at < 0) continue;
    [rows[r], rows[at]] = [rows[at]!, rows[r]!];
    const lead = rows[r]!.a[c]!;
    rows[r] = { a: rows[r]!.a.map((v) => over(v, lead)), b: over(rows[r]!.b, lead) };
    for (let i = 0; i < rows.length; i++) {
      const f = rows[i]!.a[c]!;
      if (i === r || f.p === 0) continue;
      rows[i] = {
        a: rows[i]!.a.map((v, j) => minus(v, times(f, rows[r]!.a[j]!))),
        b: minus(rows[i]!.b, times(f, rows[r]!.b)),
      };
    }
    pivots.push(c);
    r++;
  }
  if (rows.slice(r).some((x) => x.b.p !== 0)) return "clash";
  if (!target) return "open";
  let t = Array.from({ length: k }, () => frac(0));
  for (const g of gapsOf(k, target.from, target.to)) t[g - 1] = frac(1);
  let value = frac(0);
  pivots.forEach((c, i) => {
    const f = t[c]!;
    if (f.p === 0) return;
    t = t.map((v, j) => minus(v, times(f, rows[i]!.a[j]!)));
    value = plus(value, times(f, rows[i]!.b));
  });
  if (t.some((v) => v.p !== 0)) return "open";
  return value.p / value.q;
}

// --- turns ------------------------------------------------------------------------------

function sameContent(a: RoundPlace | undefined, b: RoundPlace): boolean {
  if (!a) return false;
  if ((a.label ?? "") !== (b.label ?? "")) return false;
  if (b.thing === undefined) return a.thing === undefined;
  return a.thing !== undefined && sameThing(a.thing, b.thing);
}

/** shown tells whether a place of the turned ring shows what it holds: a thing or a name, not "?". */
function shown(p: RoundPlace): boolean {
  const ask = typeof p.thing === "object" && "ask" in p.thing;
  return !ask && (p.thing !== undefined || p.label !== undefined);
}

/**
 * turnsOf lists every turn, in places clockwise from 0 to count − 1, that
 * brings the ring's places to where the turned ring shows them.
 */
export function turnsOf(s: RoundScene): number[] {
  const before = placesOf(s);
  const after = (s.after ?? []).filter((v) => shown(v));
  const out: number[] = [];
  for (let r = 0; r < s.count; r++)
    if (after.every((p) => sameContent(placeAt(before, wrap(s.count, p.at - r)), p))) out.push(r);
  return out;
}

// --- reading ----------------------------------------------------------------------------

function isAsk(t: Thing | undefined): boolean {
  return typeof t === "object" && "ask" in t;
}

function checkPlace(
  value: unknown,
  path: string,
  problems: Problems,
  count: number,
  size: number,
  turned: boolean,
): RoundPlace | undefined {
  if (!isObj(value)) {
    problems.push(`${path}: must be a place, as {"at": 1, "thing": "animal.cat"}`);
    return undefined;
  }
  only(
    value,
    turned ? ["at", "thing", "label", "fill"] : ["at", "thing", "label", "fill", "out"],
    path,
    problems,
  );
  const before = problems.length;
  int(value.at, `${path}.at`, problems, 1, count);
  if (value.thing !== undefined) {
    const mark = problems.length;
    checkThing(value.thing, `${path}.thing`, problems);
    if (problems.length === mark) {
      const small = smallText(value.thing as Thing, size * 0.8, `${path}.thing`);
      if (small) problems.push(`${small}; use a card of one or two characters`);
    }
  }
  if (value.label !== undefined) text(value.label, `${path}.label`, problems, labelMost);
  if (value.fill !== undefined && !isColor(value.fill))
    problems.push(`${path}.fill: must be a colour: ${colorNames.join(", ")}`);
  if (value.out !== undefined && typeof value.out !== "boolean")
    problems.push(`${path}.out: must be true or false`);
  return problems.length > before ? undefined : (value as RoundPlace);
}

function checkPlaces(
  value: unknown,
  member: string,
  problems: Problems,
  s: Obj,
  size: number,
  turned: boolean,
): RoundPlace[] {
  const count = s.count as number;
  const most = turned || s.unseen === true ? mostListed : count;
  const out: RoundPlace[] = [];
  list(value, member, problems, 1, most).forEach((p, i) => {
    const path = `${member}[${i}]`;
    const place = checkPlace(p, path, problems, count, size, turned);
    if (!place) return;
    if (out.some((o) => o.at === place.at))
      problems.push(`${path}.at: place ${place.at} is listed twice`);
    const empty =
      place.thing === undefined &&
      place.label === undefined &&
      place.fill === undefined &&
      place.out === undefined;
    if (empty && s.unseen !== true)
      problems.push(
        `${path}: shows nothing; give it a thing, a label, a fill or out, or leave it out`,
      );
    out.push(place);
  });
  return out;
}

function checkRef(
  value: unknown,
  path: string,
  problems: Problems,
  s: Obj,
  drawn: readonly number[],
): number | undefined {
  const before = problems.length;
  const at = int(value, path, problems, 1, s.count as number);
  if (problems.length > before) return undefined;
  if (!drawn.includes(at)) {
    problems.push(`${path}: place ${at} is not drawn on the unseen ring; list it in places`);
    return undefined;
  }
  return at;
}

function checkArcs(scene: Obj, problems: Problems, drawn: readonly number[]): void {
  if (scene.arcs !== undefined) {
    let asks = 0;
    list(scene.arcs, "arcs", problems, 1, mostArcs).forEach((a, i) => {
      const path = `arcs[${i}]`;
      if (!isObj(a)) {
        problems.push(`${path}: must be an arc, as {"from": 1, "to": 3, "length": 12}`);
        return;
      }
      only(a, ["from", "to", "length", "ask"], path, problems);
      const from = checkRef(a.from, `${path}.from`, problems, scene, drawn);
      const to = checkRef(a.to, `${path}.to`, problems, scene, drawn);
      if (from !== undefined && from === to)
        problems.push(
          `${path}.to: must be another place than from; an arc goes from one place to another`,
        );
      if (a.ask !== undefined && a.ask !== true) problems.push(`${path}.ask: must be true`);
      if ((a.length === undefined) === (a.ask === undefined))
        problems.push(`${path}: holds a length or ask, one of the two`);
      if (a.length !== undefined) int(a.length, `${path}.length`, problems, 1, lengthMost);
      if (a.ask === true) asks++;
    });
    if (asks > 1) problems.push("arcs: at most one arc is asked");
  }
  if (scene.around !== undefined) int(scene.around, "around", problems, 1, lengthMost);
  if (scene.unit !== undefined) {
    text(scene.unit, "unit", problems, unitMost);
    if (scene.arcs === undefined && scene.around === undefined)
      problems.push("unit: is the unit of the lengths of arcs; there are none");
  }
}

function checkFacts(s: RoundScene, problems: Problems): void {
  const known = (s.arcs ?? []).some((a) => a.length !== undefined) || s.around !== undefined;
  if (s.facts === undefined) {
    if (known && arcValue(s) === "clash")
      problems.push(
        "arcs: the lengths contradict one another; no gaps between the places add up to them",
      );
    for (const [i, a] of (s.arcs ?? []).entries()) {
      if (!a.ask) continue;
      const v = arcValue(s, a);
      if (typeof v === "number" && v <= 0)
        problems.push(`arcs[${i}]: the other lengths make it ${v}, and an arc is longer than 0`);
    }
    return;
  }
  if (!isObj(s.facts)) {
    problems.push("facts: must hold gaps");
    return;
  }
  only(s.facts as Obj, ["gaps"], "facts", problems);
  const before = problems.length;
  const gaps = list(s.facts.gaps, "facts.gaps", problems, s.count, s.count);
  gaps.forEach((g, i) => {
    int(g, `facts.gaps[${i}]`, problems, 1, lengthMost);
  });
  if (!known)
    problems.push("facts.gaps: are the lengths between places; there are no arcs and no around");
  if (problems.length > before) return;
  const sum = (from: number, to: number) =>
    gapsOf(s.count, from, to).reduce((t, g) => t + s.facts!.gaps[g - 1]!, 0);
  (s.arcs ?? []).forEach((a, i) => {
    if (a.length !== undefined && sum(a.from, a.to) !== a.length)
      problems.push(`arcs[${i}].length: the gaps make it ${sum(a.from, a.to)}, not ${a.length}`);
  });
  const all = s.facts.gaps.reduce((t, g) => t + g, 0);
  if (s.around !== undefined && all !== s.around)
    problems.push(`around: the gaps make it ${all}, not ${s.around}`);
}

// --- drawing ----------------------------------------------------------------------------

type Box = { x0: number; y0: number; x1: number; y1: number };

function around(p: P, rx: number, ry: number): Box {
  return { x0: p.x - rx, y0: p.y - ry, x1: p.x + rx, y1: p.y + ry };
}

function meets(a: Box, b: Box): boolean {
  return a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
}

function grow(box: Box, p: P, rx = 0, ry = rx): void {
  box.x0 = Math.min(box.x0, p.x - rx);
  box.x1 = Math.max(box.x1, p.x + rx);
  box.y0 = Math.min(box.y0, p.y - ry);
  box.y1 = Math.max(box.y1, p.y + ry);
}

export function polar(r: number, a: number): P {
  return { x: r * Math.cos(a), y: r * Math.sin(a) };
}

/** outside is where a text w by h stands just outside radius r at angle a: its box touches the circle from outside. */
export function outside(r: number, a: number, w: number, h: number): P {
  const u = polar(1, a);
  const reach = r + Math.abs(u.x) * (w / 2) + Math.abs(u.y) * (h / 2);
  return polar(reach, a);
}

/** Geometry of one ring: its look, its places' size and radius, and how far its texts reach. */
type Ring = { s: RoundScene; m: number; r: number; textR: number; taken: Box[]; clash: number[] };

function ringOf(s: RoundScene): Ring {
  const m = markerOf(s);
  const r = radiusOf(s);
  const rim = s.look === "plate" ? r + 4 : r + m / 2;
  return { s, m, r, textR: rim + 6, taken: [], clash: [] };
}

/** textOf is the text that stands outside a place: its label, or its number. */
function textOf(s: RoundScene, places: readonly RoundPlace[], at: number): string | undefined {
  const p = placeAt(places, at);
  if (p?.label !== undefined) return p.label;
  // On an unseen ring the "?" stands for the number, which the picture does not show.
  if (s.unseen && isAsk(p?.thing)) return undefined;
  return s.numbers ? String(at) : undefined;
}

/**
 * textPlace is where the text of a place, w by size, stands: just outside the place, and for a number
 * further out beside a start on the ring's left or right, whose red ring would run over its edge.
 */
function textPlace(ring: Ring, at: number, w: number, size: number, isLabel: boolean): P {
  const { s, m, r, textR } = ring;
  const a = angleOf(s.count, at);
  const beside = !isLabel && at === s.start && s.look !== "plate" && Math.abs(Math.cos(a)) > 0.97;
  return outside(beside ? Math.max(textR, r + m / 2 + 10) : textR, a, w, size);
}

/** reachOf is how far from the centre the texts outside the places reach, on a ring's own places. */
function reachOf(ring: Ring, places: readonly RoundPlace[]): number {
  let reach = ring.textR;
  for (const at of drawnPlaces(ring.s)) {
    const t = textOf(ring.s, places, at);
    if (t === undefined) continue;
    const isLabel = placeAt(places, at)?.label !== undefined;
    const size = isLabel ? labelSize : numberSize;
    const w = textWidth(t, size);
    const c = textPlace(ring, at, w, size, isLabel);
    reach = Math.max(reach, Math.hypot(c.x, c.y) + Math.hypot(w / 2, size / 2));
  }
  return reach;
}

export function arrowHead(pen: Pen, tip: P, dir: P, color: string, size: number): void {
  const len = Math.hypot(dir.x, dir.y) || 1;
  const u = { x: dir.x / len, y: dir.y / len };
  const back = { x: tip.x - u.x * size, y: tip.y - u.y * size };
  pen.el("path", {
    d: poly([
      tip,
      { x: back.x - u.y * size * 0.5, y: back.y + u.x * size * 0.5 },
      { x: back.x + u.y * size * 0.5, y: back.y - u.x * size * 0.5 },
    ]),
    fill: color,
    stroke: ink,
    "stroke-width": 2,
    "stroke-linejoin": "round",
  });
}

export function arcPath(r: number, a0: number, a1: number): string {
  const p0 = polar(r, a0);
  const p1 = polar(r, a1);
  const sweep = a1 > a0 ? 1 : 0;
  const large = Math.abs(a1 - a0) > Math.PI ? 1 : 0;
  return `M${n(p0.x)} ${n(p0.y)}A${n(r)} ${n(r)} 0 ${large} ${sweep} ${n(p1.x)} ${n(p1.y)}`;
}

/** drawLook draws what the places stand on: a ring, a table, a wheel's rim and spokes, a plate. */
function drawLook(pen: Pen, ring: Ring, box: Box): void {
  const { s, m, r } = ring;
  const look = s.look ?? "seats";
  const count = s.count;
  if (look === "table" || look === "lake") {
    const tr = r - m / 2 - 8;
    const c = look === "table" ? colors.yellow : colors.blue;
    pen.el("circle", {
      cx: 0,
      cy: 0,
      r: tr,
      fill: c.fill,
      stroke: ink,
      "stroke-width": outline,
      class: look,
    });
    if (look === "table")
      pen.el("circle", {
        cx: 0,
        cy: 0,
        r: tr - 7,
        fill: "none",
        stroke: c.dark,
        "stroke-width": 2,
      });
    else
      for (const [x, y] of [
        [-0.42, -0.5],
        [0.18, 0.46],
      ] as const) {
        const w = tr * 0.34;
        const at = { x: x * tr, y: y * tr };
        pen.el("path", {
          d: `M${n(at.x - w)} ${n(at.y)}q${n(w / 2)} ${n(-7)} ${n(w)} 0t${n(w)} 0`,
          fill: "none",
          stroke: "#ffffff",
          "stroke-width": 2.5,
          "stroke-linecap": "round",
          "stroke-opacity": 0.7,
        });
      }
  }
  if (look === "plate") {
    pen.el("circle", {
      cx: 0,
      cy: 0,
      r: r + 4,
      fill: "#ffffff",
      stroke: ink,
      "stroke-width": outline,
      class: "plate",
    });
    for (let at = 1; at <= count; at++) {
      const a0 = angleOf(count, at) - Math.PI / count;
      const a1 = a0 + (2 * Math.PI) / count;
      const fill = placeAt(placesOf(s), at)?.fill;
      if (fill)
        pen.el("path", {
          d: `M0 0L${n(polar(r - 6, a0).x)} ${n(polar(r - 6, a0).y)}${arcPath(r - 6, a0, a1).replace(/^M[^A]+/, "")}Z`,
          fill: colors[fill].fill,
          stroke: "none",
        });
    }
    pen.el("circle", { cx: 0, cy: 0, r: r - 6, fill: "none", stroke: ink, "stroke-width": 1.6 });
    for (let at = 1; at <= count; at++) {
      const a = angleOf(count, at) - Math.PI / count;
      const p = polar(r - 6, a);
      pen.el("path", {
        d: `M0 0L${n(p.x)} ${n(p.y)}`,
        stroke: ink,
        "stroke-width": 2,
        class: "cut",
      });
    }
  }
  if (look === "wheel") {
    for (const at of drawnPlaces(s)) {
      const p = polar(r, angleOf(count, at));
      pen.el("path", {
        d: `M0 0L${n(p.x)} ${n(p.y)}`,
        stroke: colors.gray.dark,
        "stroke-width": 3,
        "stroke-linecap": "round",
      });
    }
  }
  if (look !== "plate") {
    if (!s.unseen)
      pen.el("circle", {
        cx: 0,
        cy: 0,
        r,
        fill: "none",
        stroke: look === "wheel" ? colors.gray.dark : ink,
        "stroke-width": look === "wheel" ? 5 : 2,
        class: "ring",
      });
    else drawUnseenRing(pen, ring);
  }
  if (look === "wheel")
    pen.el("circle", {
      cx: 0,
      cy: 0,
      r: 9,
      fill: colors.yellow.fill,
      stroke: ink,
      "stroke-width": outline,
    });
  grow(box, { x: 0, y: 0 }, r + 4);
}

/** drawUnseenRing draws the ring of an unseen scene: whole between two drawn neighbours, dotted where places are not drawn. */
function drawUnseenRing(pen: Pen, ring: Ring): void {
  const { s, r } = ring;
  const at = drawnPlaces(s);
  at.forEach((a, i) => {
    const b = at[(i + 1) % at.length]!;
    const a0 = angleOf(s.count, a);
    let a1 = angleOf(s.count, b);
    if (a1 <= a0) a1 += 2 * Math.PI;
    const near = wrap(s.count, a + 1) === b;
    pen.el("path", {
      d: arcPath(r, a0, a1),
      fill: "none",
      stroke: ink,
      "stroke-width": near ? 2 : 3,
      ...(near ? {} : { "stroke-dasharray": "0.1 9", "stroke-linecap": "round" }),
      class: near ? "ring" : "unseen",
    });
  });
}

/** drawPlace draws one place: its mark and what it holds, a "?" for ask, crossed out when it has left. */
function drawPlace(pen: Pen, ring: Ring, p: RoundPlace | undefined, at: number, box: Box): void {
  const { s, m, r } = ring;
  const look = s.look ?? "seats";
  const a = angleOf(s.count, at);
  const c = polar(look === "plate" ? 0.6 * r : r, a);
  pen.add('<g class="place">');
  grow(box, c, m / 2 + 2);
  const fill = p?.fill;
  if (look !== "plate") {
    const face = fill ? colors[fill].fill : "#ffffff";
    if (look === "wheel")
      pen.el("rect", {
        x: c.x - m / 2,
        y: c.y - m / 2,
        width: m,
        height: m,
        rx: m * 0.22,
        fill: face,
        stroke: ink,
        "stroke-width": outline,
      });
    else
      pen.el("circle", {
        cx: c.x,
        cy: c.y,
        r: m / 2,
        fill: face,
        stroke: ink,
        "stroke-width": outline,
      });
  }
  const thing = p?.thing;
  if (isAsk(thing) && look !== "plate")
    pen.text(c.x, c.y, "?", { size: m * 0.62, fill: fill ? textOn(fill) : ink });
  else if (thing !== undefined) drawThing(pen, thing, c.x, c.y, look === "plate" ? m : m * 0.8);
  if (p?.out) {
    const d = m * 0.42;
    for (const [x0, y0, x1, y1] of [
      [-d, -d, d, d],
      [-d, d, d, -d],
    ] as const) {
      const path = `M${n(c.x + x0)} ${n(c.y + y0)}L${n(c.x + x1)} ${n(c.y + y1)}`;
      pen.el("path", { d: path, stroke: ink, "stroke-width": 7, "stroke-linecap": "round" });
      pen.el("path", {
        d: path,
        stroke: colors.red.fill,
        "stroke-width": 4,
        "stroke-linecap": "round",
        class: "out",
      });
    }
  }
  pen.add("</g>");
}

/** drawTexts writes each place's label or number just outside it. */
function drawTexts(pen: Pen, ring: Ring, places: readonly RoundPlace[], box: Box): void {
  const { s } = ring;
  for (const at of drawnPlaces(s)) {
    const t = textOf(s, places, at);
    if (t === undefined) continue;
    const isLabel = placeAt(places, at)?.label !== undefined;
    const size = isLabel ? labelSize : numberSize;
    const w = textWidth(t, size);
    const c = textPlace(ring, at, w, size, isLabel);
    pen.text(c.x, c.y, t, { size, ...(isLabel ? {} : { fill: colors.blue.dark }) });
    grow(box, c, w / 2 + 2, size / 2 + 2);
    ring.taken.push(around(c, w / 2 + 2, size / 2 + 2));
  }
}

function drawChords(pen: Pen, ring: Ring): void {
  const { s, r } = ring;
  const at = (k: number) => polar(s.look === "plate" ? 0.6 * r : r, angleOf(s.count, k));
  for (const [a, b] of s.chords ?? []) {
    const p = at(a);
    const q = at(b);
    pen.el("path", {
      d: `M${n(p.x)} ${n(p.y)}L${n(q.x)} ${n(q.y)}`,
      // On water a blue line would be lost: over a lake it is ink.
      stroke: s.look === "lake" ? ink : colors.blue.fill,
      "stroke-width": 3,
      "stroke-linecap": "round",
      class: "chord",
    });
  }
}

/** The words a ring draws of its own, in each language: beside the start, and above the length round. */
const drawnWords: Record<Lang, { start: string; round: string }> = {
  en: { start: "start", round: "all round" },
  ru: { start: "старт", round: "весь круг" },
};

/** drawStart rings the start place in red and writes "start" beyond its text. */
function drawStart(pen: Pen, ring: Ring, reach: number, box: Box): void {
  const { s, m, r } = ring;
  if (s.start === undefined) return;
  const a = angleOf(s.count, s.start);
  const c = polar(s.look === "plate" ? 0.6 * r : r, a);
  pen.el("circle", {
    cx: c.x,
    cy: c.y,
    r: m / 2 + 5,
    fill: "none",
    stroke: colors.red.fill,
    "stroke-width": 4,
    class: "start",
  });
  grow(box, c, m / 2 + 8);
  const word = drawnWords[pen.tongue.lang].start;
  const w = textWidth(word, 15);
  const t = outside(Math.max(reach, ring.textR) + 2, a, w, 15);
  pen.text(t.x, t.y, word, { size: 15, fill: colors.red.dark });
  grow(box, t, w / 2 + 2, 10);
  ring.taken.push(around(t, w / 2 + 2, 10));
}

/**
 * wayArc is the arrow of the way round in the free middle, from an angle to another: round its top,
 * or, beside jumps, on the side of the middle across from them.
 */
function wayArc(ring: Ring): { rr: number; from: number; to: number } {
  const { s, m, r } = ring;
  const cw = s.way === "clockwise";
  const rr = innerOf(s, r, m) * 0.66;
  const [low, high] = [(-160 * Math.PI) / 180, (-20 * Math.PI) / 180];
  if (!s.jumps || s.start === undefined) return { rr, from: cw ? low : high, to: cw ? high : low };
  const gone = (s.jumps.step * s.jumps.count * Math.PI) / s.count;
  const across = angleOf(s.count, s.start) + (cw ? gone : -gone) + Math.PI;
  const half = (cw ? 1 : -1) * 0.8;
  return { rr, from: across - half, to: across + half };
}

/** drawWay draws an arrow in the free middle, the way round it points. */
function drawWay(pen: Pen, ring: Ring): void {
  const { s } = ring;
  if (!s.way || (s.jumps && !s.showWay)) return;
  const cw = s.way === "clockwise";
  const head = 17;
  const { rr, from, to } = wayArc(ring);
  const back = to - ((cw ? 1 : -1) * (head - 2)) / rr;
  const d = arcPath(rr, Math.min(from, back), Math.max(from, back));
  pen.el("path", { d, fill: "none", stroke: ink, "stroke-width": 8, "stroke-linecap": "round" });
  pen.el("path", {
    d,
    fill: "none",
    stroke: colors.green.fill,
    "stroke-width": 4.5,
    "stroke-linecap": "round",
    class: "way",
  });
  const tip = polar(rr, to);
  const tail = polar(rr, to - ((cw ? 1 : -1) * head) / rr);
  arrowHead(pen, tip, { x: tip.x - tail.x, y: tip.y - tail.y }, colors.green.fill, head);
}

/**
 * jumpCurves gives the first jumps from the start, each an arrow bowed into
 * the middle, from beside one place to beside the next, so that a jump that
 * lands and the one that leaves the same place keep apart: its ends and the
 * control point of its curve between them.
 */
function jumpCurves(ring: Ring): [P, P, P][] {
  const { s, m, r } = ring;
  if (!s.jumps || s.start === undefined) return [];
  const { step, count } = s.jumps;
  const start = s.start;
  const sign = s.way === "anticlockwise" ? -1 : 1;
  const rin = r - m / 2 - 3;
  const aside = (m * 0.3) / r;
  return Array.from({ length: count }, (_, i) => {
    const from = angleOf(s.count, wrap(s.count, start + sign * i * step));
    const a0 = from + sign * aside;
    const a1 = from + (sign * step * 2 * Math.PI) / s.count - sign * aside;
    const half = Math.abs(a1 - a0) / 2;
    return [polar(rin, a0), polar(rin * Math.cos(half) - 50, (a0 + a1) / 2), polar(rin, a1)];
  });
}

/** wayClear tells whether the arrow of the way round keeps clear of the jumps drawn beside it. */
function wayClear(ring: Ring): boolean {
  const { rr, from, to } = wayArc(ring);
  const steps = Array.from({ length: 21 }, (_, i) => i / 20);
  const arrow = steps.map((t) => polar(rr, from + (to - from) * t));
  return jumpCurves(ring).every(([a, b, c]) =>
    steps.every((t) => {
      const u = 1 - t;
      const x = u * u * a.x + 2 * u * t * b.x + t * t * c.x;
      const y = u * u * a.y + 2 * u * t * b.y + t * t * c.y;
      return arrow.every((q) => Math.hypot(q.x - x, q.y - y) >= 18);
    }),
  );
}

function drawJumps(pen: Pen, ring: Ring): void {
  for (const [p0, p1, p2] of jumpCurves(ring)) {
    const d = `M${n(p0.x)} ${n(p0.y)}Q${n(p1.x)} ${n(p1.y)} ${n(p2.x)} ${n(p2.y)}`;
    pen.el("path", {
      d,
      fill: "none",
      stroke: ink,
      "stroke-width": 6.5,
      "stroke-linecap": "round",
    });
    pen.el("path", {
      d,
      fill: "none",
      stroke: colors.orange.fill,
      "stroke-width": 4,
      "stroke-linecap": "round",
      class: "jump",
    });
    arrowHead(pen, p2, { x: p2.x - p1.x, y: p2.y - p1.y }, colors.orange.fill, 15);
  }
}

/** arcLevels gives each arc a level outside the ring, so that arcs that share a stretch keep apart. */
function arcLevels(s: RoundScene): number[] {
  const spans = (s.arcs ?? []).map((a) => new Set(gapsOf(s.count, a.from, a.to)));
  const levels: number[] = [];
  spans.forEach((gaps, i) => {
    let level = 0;
    while (
      spans.some((other, j) => j < i && levels[j] === level && [...gaps].some((g) => other.has(g)))
    )
      level++;
    levels.push(level);
  });
  return levels;
}

function arcText(s: RoundScene, a: RoundArc, tongue: Tongue = english): string {
  if (a.ask) return "?";
  return tongue.own(`${a.length}${s.unit ? ` ${s.unit}` : ""}`);
}

/** Where a label may stand along its arc, tried in turn: the middle first. */
const alongs = [0.5, 0.4, 0.6, 0.3, 0.7, 0.22, 0.78, 0.14, 0.86];

/**
 * drawArcs draws each arc outside the ring, at its level, with its length on
 * it: at the first spot along the arc where the label covers no other arc and
 * no text; ring.clash counts the labels that found none.
 */
function drawArcs(pen: Pen, ring: Ring, reach: number, box: Box): void {
  const { s } = ring;
  const levels = arcLevels(s);
  const arcs = (s.arcs ?? []).map((a, i) => {
    const a0 = angleOf(s.count, a.from);
    let a1 = angleOf(s.count, a.to);
    if (a1 <= a0) a1 += 2 * Math.PI;
    const t = arcText(s, a, pen.tongue);
    return { ra: reach + 22 + levels[i]! * 34, a0, a1, t, w: textWidth(t, arcLabelSize) + 14 };
  });
  const dots = arcs.map((arc) => {
    const k = Math.ceil(((arc.a1 - arc.a0) * arc.ra) / 4);
    return Array.from({ length: k + 1 }, (_, j) =>
      polar(arc.ra, arc.a0 + ((arc.a1 - arc.a0) * j) / k),
    );
  });
  for (const arc of arcs) {
    pen.el("path", {
      d: arcPath(arc.ra, arc.a0, arc.a1),
      fill: "none",
      stroke: colors.purple.fill,
      "stroke-width": 3,
      "stroke-linecap": "round",
      class: "arc",
    });
    for (const e of [arc.a0, arc.a1]) {
      const p = polar(arc.ra - 8, e);
      const q = polar(arc.ra + 8, e);
      pen.el("path", {
        d: `M${n(p.x)} ${n(p.y)}L${n(q.x)} ${n(q.y)}`,
        stroke: colors.purple.fill,
        "stroke-width": 3,
        "stroke-linecap": "round",
      });
    }
    grow(box, { x: 0, y: 0 }, arc.ra + 10);
  }
  const h = 24;
  arcs.forEach((arc, i) => {
    let best = polar(arc.ra, (arc.a0 + arc.a1) / 2);
    let least = Number.POSITIVE_INFINITY;
    for (const t of alongs) {
      const c = polar(arc.ra, arc.a0 + (arc.a1 - arc.a0) * t);
      const b = around(c, arc.w / 2 + 3, h / 2 + 3);
      const hits =
        dots.reduce(
          (sum, d, j) =>
            sum + (j === i ? 0 : d.filter((p) => meets(b, around(p, 1.5, 1.5))).length),
          0,
        ) +
        10 * ring.taken.filter((o) => meets(o, b)).length;
      if (hits < least) {
        least = hits;
        best = c;
      }
      if (hits === 0) break;
    }
    if (least > 0) ring.clash.push(i);
    pen.add('<g class="length">');
    pen.el("rect", {
      x: best.x - arc.w / 2,
      y: best.y - h / 2,
      width: arc.w,
      height: h,
      rx: h / 2,
      fill: "#ffffff",
      stroke: colors.purple.fill,
      "stroke-width": 2,
    });
    pen.text(best.x, best.y, arc.t, { size: arcLabelSize });
    pen.add("</g>");
    ring.taken.push(around(best, arc.w / 2 + 2, h / 2 + 2));
    grow(box, best, arc.w / 2 + 2, h / 2 + 2);
  });
}

function drawAround(pen: Pen, ring: Ring): void {
  const { s } = ring;
  if (s.around === undefined) return;
  const t = aroundText(s, pen.tongue);
  const y = s.way ? 12 : 0;
  const fill = s.look === "lake" ? "#ffffff" : ink;
  pen.text(0, y - 11, drawnWords[pen.tongue.lang].round, { size: 15, weight: 600, fill });
  pen.text(0, y + 11, t, { size: 18, fill });
}

/** aroundText is the length of the whole ring, its unit after it. */
function aroundText(s: RoundScene, tongue: Tongue): string {
  return tongue.own(`${s.around}${s.unit ? ` ${s.unit}` : ""}`);
}

/** aroundWidth is how wide the text in the middle of a ring is. */
function aroundWidth(s: RoundScene, tongue: Tongue): number {
  if (s.around === undefined) return 0;
  return Math.max(
    textWidth(drawnWords[tongue.lang].round, 15),
    textWidth(aroundText(s, tongue), 18),
  );
}

/** drawRing draws one ring with its places, centred on 0, 0, and gives the box it takes. */
function drawRing(pen: Pen, ring: Ring, places: readonly RoundPlace[], turned: boolean): Box {
  const box: Box = { x0: 0, y0: 0, x1: 0, y1: 0 };
  const { s } = ring;
  drawLook(pen, ring, box);
  if (!turned) drawChords(pen, ring);
  for (const at of drawnPlaces(s)) drawPlace(pen, ring, placeAt(places, at), at, box);
  drawTexts(pen, ring, places, box);
  if (turned) return box;
  const reach = reachOf(ring, places);
  drawStart(pen, ring, reach, box);
  drawWay(pen, ring);
  drawJumps(pen, ring);
  drawArcs(pen, ring, reach, box);
  drawAround(pen, ring);
  return box;
}

/** layout draws the scene: one ring, or the ring and, on its right, the ring after its turn. */
function layout(s: RoundScene, pen: Pen): { width: number; height: number; clash: number[] } {
  const ring = ringOf(s);
  const first = pen.sub();
  const a = drawRing(first, ring, placesOf(s), false);
  if (!s.after) {
    pen.place(first, margin - a.x0, margin - a.y0);
    return { width: a.x1 - a.x0 + 2 * margin, height: a.y1 - a.y0 + 2 * margin, clash: ring.clash };
  }
  const second = pen.sub();
  const b = drawRing(second, { ...ring, s: { ...s, places: s.after }, taken: [] }, s.after, true);
  const height = Math.max(a.y1 - a.y0, b.y1 - b.y0);
  const ay = margin + (height - (a.y1 - a.y0)) / 2 - a.y0;
  const by = margin + (height - (b.y1 - b.y0)) / 2 - b.y0;
  pen.place(first, margin - a.x0, ay);
  const ax = margin + a.x1 - a.x0;
  const cy = margin + height / 2;
  pen.add('<g class="turn">');
  pen.el("path", {
    d: poly([
      { x: ax + 14, y: cy - 7 },
      { x: ax + between - 34, y: cy - 7 },
      { x: ax + between - 34, y: cy - 17 },
      { x: ax + between - 12, y: cy },
      { x: ax + between - 34, y: cy + 17 },
      { x: ax + between - 34, y: cy + 7 },
      { x: ax + 14, y: cy + 7 },
    ]),
    fill: colors.gray.fill,
    stroke: ink,
    "stroke-width": 2,
    "stroke-linejoin": "round",
  });
  pen.add("</g>");
  pen.place(second, ax + between - b.x0, by);
  return {
    width: ax + between + b.x1 - b.x0 + margin,
    height: height + 2 * margin,
    clash: ring.clash,
  };
}

/** measure lays a scene out on a pen of its own: its width, margins left out, and the arcs whose lengths found no clear spot. */
function measure(s: RoundScene, tongue: Tongue): { width: number; clash: number[] } {
  const { width, clash } = layout(s, new Pen(new Set(), tongue));
  return { width: width - 2 * margin, clash };
}

/**
 * fits lists what keeps a checked scene's texts from fitting the picture in a tongue: the length
 * round too wide for the middle, a length of an arc with no clear spot, the picture too wide.
 */
function fits(s: RoundScene, tongue: Tongue, problems: Problems, before: number): void {
  const size = markerOf(s);
  if (s.around !== undefined && aroundWidth(s, tongue) > 2 * innerOf(s, radiusOf(s), size) - 8)
    problems.push(
      `around: its text is too wide for the middle of a ring of ${s.count}; use more places or a shorter unit`,
    );
  if (problems.length > before) return;
  const { width: w, clash } = measure(s, tongue);
  for (const i of clash)
    problems.push(
      `arcs[${i}]: its length finds no spot clear of the other arcs and texts; use fewer arcs, or arcs that overlap less`,
    );
  if (w > wide)
    problems.push(
      `count: the picture would be ${Math.round(w)} px wide, more than ${wide}; use fewer places, shorter labels or fewer arcs`,
    );
}

/** ownLabels gives a scene its places' labels in a tongue, the rest as it stands. */
function ownLabels(s: RoundScene, tongue: Tongue): RoundScene {
  const own = (places: RoundPlace[]) =>
    places.map((p) => (p.label === undefined ? p : { ...p, label: tongue.own(p.label) }));
  return {
    ...s,
    ...(s.places ? { places: own(s.places) } : {}),
    ...(s.after ? { after: own(s.after) } : {}),
  };
}

// --- words ------------------------------------------------------------------------------

/** nameOf names a place for the words: by its number, its label, its one thing, or its place from the top. */
export function nameOf(s: RoundScene, at: number): string {
  const p = placeAt(placesOf(s), at);
  if (s.unseen && isAsk(p?.thing))
    return `the ${nouns[s.look ?? "seats"][0]} with the question mark`;
  if (s.numbers) return `place ${at}`;
  if (p?.label !== undefined) return p.label;
  const thing = p?.thing;
  if (thing !== undefined && !isAsk(thing)) {
    const same = placesOf(s).filter((o) => o.thing !== undefined && sameThing(o.thing, thing));
    if (same.length === 1) return `the ${wordOf(thing)}`;
  }
  if (isAsk(thing) && placesOf(s).filter((o) => isAsk(o.thing)).length === 1)
    return `the ${nouns[s.look ?? "seats"][0]} with the question mark`;
  return `the ${ordinal(at)} ${nouns[s.look ?? "seats"][0]} clockwise from the top`;
}

function ordinal(k: number): string {
  const teen = k % 100 >= 11 && k % 100 <= 13;
  const end = teen ? "th" : k % 10 === 1 ? "st" : k % 10 === 2 ? "nd" : k % 10 === 3 ? "rd" : "th";
  return `${k}${end}`;
}

/** sayPlace says what stands at a place. */
function sayPlace(s: RoundScene, p: RoundPlace | undefined): string {
  const noun = nouns[s.look ?? "seats"][0];
  const parts: string[] = [];
  if (p?.label !== undefined) parts.push(p.label);
  const thing = p?.thing;
  const what =
    thing === undefined
      ? undefined
      : isAsk(thing)
        ? "a question mark"
        : typeof thing === "object" && "empty" in thing
          ? undefined
          : article(wordOf(thing));
  const fill = p?.fill ? colors[p.fill].word : undefined;
  if (what && fill) parts.push(`${what} on ${article(`${fill} ${noun}`)}`);
  else if (what) parts.push(what);
  else if (fill) parts.push(article(`${fill} ${noun}`));
  else if (p?.label === undefined && !p?.out) parts.push(`an empty ${noun}`);
  if (p?.out) parts.push("crossed out");
  return parts.join(", ");
}

/** holds tells whether a place shows anything: a thing, a name, a colour, or a cross. */
function holds(p: RoundPlace | undefined): p is RoundPlace {
  if (!p) return false;
  const empty = typeof p.thing === "object" && "empty" in p.thing;
  return (
    (p.thing !== undefined && !empty) ||
    p.label !== undefined ||
    p.fill !== undefined ||
    p.out === true
  );
}

function sayPlaces(s: RoundScene, places: readonly RoundPlace[]): string {
  const [one, many] = nouns[s.look ?? "seats"];
  if (s.unseen)
    return `Drawn: ${drawnPlaces(s)
      .map((at) => {
        const p = placeAt(places, at);
        if (isAsk(p?.thing)) return `${article(nouns[s.look ?? "seats"][0])} with a question mark`;
        return holds(p) ? `place ${at}, ${sayPlace(s, p)}` : `place ${at}`;
      })
      .join("; ")}.${sayNeighbours(s)}`;
  const all = drawnPlaces(s);
  if (!s.numbers)
    return `Clockwise from the top: ${all.map((at) => sayPlace(s, placeAt(places, at))).join("; ")}.`;
  const shown = all.filter((at) => holds(placeAt(places, at)));
  const rest = all.length - shown.length;
  if (shown.length === 0) return `Every ${one} is empty.`;
  const said = shown.map((at) => `place ${at}: ${sayPlace(s, placeAt(places, at))}`).join("; ");
  return `${capital(said)}${rest === 0 ? "" : `; the other ${rest === 1 ? one : `${rest} ${many}`} ${rest === 1 ? "is" : "are"} empty`}.`;
}

/** sayNeighbours says which drawn places of an unseen ring stand next to each other, the ring whole between them. */
function sayNeighbours(s: RoundScene): string {
  const at = drawnPlaces(s);
  const pairs = at.flatMap((a, i) => {
    const b = at[(i + 1) % at.length]!;
    return wrap(s.count, a + 1) === b ? [`${nameOf(s, a)} and ${nameOf(s, b)}`] : [];
  });
  if (pairs.length === 0) return " No two drawn places stand next to each other.";
  return ` Next to each other, with the ring whole between them: ${listOf(pairs)}.`;
}

/** sayTurned says the ring after its turn: the places it shows, the rest drawn empty. */
function sayTurned(s: RoundScene): string {
  const [one, many] = nouns[s.look ?? "seats"];
  const whole =
    s.look === "plate"
      ? "plate"
      : s.look === "table"
        ? "table"
        : s.look === "wheel"
          ? "wheel"
          : s.look === "lake"
            ? "ring round the lake"
            : "ring";
  const listed = [...(s.after ?? [])].sort((x, y) => x.at - y.at);
  const said = listed.map(
    (p, i) =>
      `${s.numbers ? `place ${p.at}` : `the ${ordinal(p.at)} ${one}${i === 0 ? " clockwise from the top" : ""}`} holds ${sayPlace(s, p)}`,
  );
  return `On the right, the same ${whole} after it turned: ${listOf(said)}; the other ${many} are drawn empty.`;
}

function sayRing(s: RoundScene): string {
  const look = s.look ?? "seats";
  const [, many] = nouns[look];
  if (s.unseen)
    return `A ring of ${many}${look === "table" ? " round a round table" : look === "lake" ? " round a lake" : look === "wheel" ? " on a big wheel" : ""}, numbered clockwise from the top; only some of them are drawn, each where it stands, and the ring between them is dotted, so the picture does not show how many there are.`;
  const head =
    look === "seats"
      ? `A ring of ${s.count} ${many}`
      : look === "table"
        ? `${s.count} ${many} round a round table`
        : look === "lake"
          ? `${s.count} ${many} round a lake`
          : look === "wheel"
            ? `A big wheel with ${s.count} ${many} on its rim`
            : `A round plate cut into ${s.count} equal ${many}`;
  return `${head}, the first at the top${s.numbers ? `, numbered 1 to ${s.count} clockwise` : ""}.`;
}

function sayExtras(s: RoundScene): string[] {
  const out: string[] = [];
  const name = (at: number) => nameOf(s, at);
  for (const [a, b] of s.chords ?? [])
    out.push(
      `A straight line joins ${name(a)} and ${name(b)}${opposite(s.count, a, b) ? ", through the centre: they stand opposite each other" : ""}.`,
    );
  for (const a of s.arcs ?? [])
    out.push(
      `Along the ring clockwise from ${name(a.from)} to ${name(a.to)}: ${a.ask ? "?" : arcText(s, a)}.`,
    );
  if (s.around !== undefined)
    out.push(`The whole ring is ${s.around}${s.unit ? ` ${s.unit}` : ""} round.`);
  if (s.start !== undefined) out.push(`The start, ringed in red, is ${name(s.start)}.`);
  if (s.jumps && s.start !== undefined) {
    const sign = s.way === "anticlockwise" ? -1 : 1;
    const stops = Array.from({ length: s.jumps.count }, (_, i) =>
      name(wrap(s.count, s.start! + sign * (i + 1) * s.jumps!.step)),
    );
    out.push(
      `${s.jumps.count === 1 ? "A jump" : `${s.jumps.count} jumps`} of ${s.jumps.step} ${s.jumps.step === 1 ? "place" : "places"} ${s.way === "anticlockwise" ? "anticlockwise" : "clockwise"} ${s.jumps.count === 1 ? "is" : "are"} drawn from the start: to ${stops.join(", then to ")}.`,
    );
  }
  if (s.way && (!s.jumps || s.showWay))
    out.push(`An arrow in the middle points the way round: ${s.way}.`);
  return out;
}

// --- words in Russian -------------------------------------------------------------------

/** A place of each look in Russian: its noun, its prepositional, and the preposition "on" or "in" it takes. */
type PlaceRu = { noun: Noun; prep: string; inside: "на" | "в" };
const placeRu: PlaceRu = {
  noun: noun("n", "место", "места", "мест", "места"),
  prep: "месте",
  inside: "на",
};
const cabinRu: PlaceRu = {
  noun: noun("f", "кабинка", "кабинки", "кабинок", "кабинки"),
  prep: "кабинке",
  inside: "в",
};
const partRu: PlaceRu = {
  noun: noun("f", "часть", "части", "частей", "части"),
  prep: "части",
  inside: "на",
};
const placesRu: Record<Look, PlaceRu> = {
  seats: placeRu,
  table: placeRu,
  lake: placeRu,
  wheel: cabinRu,
  plate: partRu,
};
const emptyRu = adjective("пустой");
const crossedRu = adjective("зачёркнутый");
const crossedShort: Record<Gender, string> = { m: "зачёркнут", f: "зачёркнута", n: "зачёркнуто" };
const drawnRu = adjective("нарисованный");
const jumpRu = noun("m", "прыжок", "прыжка", "прыжков", "прыжки");
const fromTop = "по часовой стрелке от верха";
const wayRu: Record<Way, string> = {
  clockwise: "по часовой стрелке",
  anticlockwise: "против часовой стрелки",
};

const ruOf = (s: RoundScene): PlaceRu => placesRu[s.look ?? "seats"];

/** adjectiveCase gives an adjective in the genitive or the prepositional: "красного", "синей", "жёлтом". */
function adjectiveCase(word: string, g: Gender, form: "gen" | "prep"): string {
  const stem = word.slice(0, -2);
  const soft = /(ий|яя|ее)$/.test(word) && !/[гкхжшщч]$/.test(stem);
  if (g === "f") return `${stem}${soft ? "ей" : "ой"}`;
  if (form === "gen") return `${stem}${soft ? "его" : "ого"}`;
  return `${stem}${soft ? "ем" : "ом"}`;
}

/** genitiveOf is a noun's genitive singular: its adjectives declined, the rest as after 2. */
function genitiveOf(word: Noun): string {
  const few = word.few.split(" ");
  return word.one
    .split(" ")
    .map((w, i) =>
      /(ый|ий|ой|ая|яя|ое|ее)$/.test(w) ? adjectiveCase(w, word.g, "gen") : (few[i] ?? w),
    )
    .join(" ");
}

/** ordinalCase says a place in a row in the genitive or the prepositional: "третьего", "второй", "седьмом". */
function ordinalCase(at: number, g: Gender, form: "gen" | "prep"): string {
  const m = ordinalRu(at);
  if (m.includes("-")) return `${at}-${g === "f" ? "й" : form === "gen" ? "го" : "м"}`;
  if (m === "третий") return `треть${g === "f" ? "ей" : form === "gen" ? "его" : "ем"}`;
  return adjectiveCase(`${m.slice(0, -2)}ый`, g, form);
}

/** prepOf is an adjective in the prepositional beside a noun of a gender: "жёлтом", "синей". */
function prepOf(word: Adjective, g: Gender): string {
  return adjectiveCase(word.m, g, "prep");
}

/** labelRu says a place's label, in the genitive when gen: a name by the table, a letter as it is. */
function labelRu(label: string, tongue: Tongue, gen: boolean, word: string): string {
  const own = tongue.own(label);
  if (!gen) return own;
  const name = nameIn(label);
  if (name && name.ru.nom === own) return name.ru.gen;
  return /\p{Ll}/u.test(own) ? `${word} «${own}»` : own;
}

/** nameRu names a place, in the nominative or the genitive, as nameOf does in English. */
function nameRu(s: RoundScene, at: number, tongue: Tongue, gen = false): string {
  const ru = ruOf(s);
  const word = gen ? ru.noun.few : ru.noun.one;
  const p = placeAt(placesOf(s), at);
  const asked = `${word} со знаком вопроса`;
  if (s.unseen && isAsk(p?.thing)) return asked;
  if (s.numbers) return `${word} ${at}`;
  if (p?.label !== undefined) return labelRu(p.label, tongue, gen, word);
  const thing = p?.thing;
  if (thing !== undefined && !isAsk(thing)) {
    const same = placesOf(s).filter((o) => o.thing !== undefined && sameThing(o.thing, thing));
    if (same.length === 1) {
      const it = nounOf(thing, tongue);
      return gen ? genitiveOf(it) : it.one;
    }
  }
  if (isAsk(thing) && placesOf(s).filter((o) => isAsk(o.thing)).length === 1) return asked;
  const g = ru.noun.g;
  return gen
    ? `${ordinalCase(at, g, "gen")} ${ru.noun.few} ${fromTop}`
    : `${ordinalRu(at, g)} ${ru.noun.one} ${fromTop}`;
}

/**
 * sayPlaceRu says what stands at a place. named, the place's noun is said before it, so a colour
 * or a cross agrees with it alone: "место 3: красное"; else they come with the noun.
 */
function sayPlaceRu(
  s: RoundScene,
  p: RoundPlace | undefined,
  tongue: Tongue,
  named: boolean,
): string {
  const ru = ruOf(s);
  const g = ru.noun.g;
  const parts: string[] = [];
  if (p?.label !== undefined) parts.push(tongue.own(p.label));
  const thing = p?.thing;
  const what =
    thing === undefined || (typeof thing === "object" && "empty" in thing)
      ? undefined
      : nounOf(thing, tongue).one;
  const fill = p?.fill ? colorsRu[p.fill] : undefined;
  if (what && fill)
    parts.push(
      named
        ? `${fill[g]}, ${ru.inside} ${g === "f" ? "ней" : "нём"} ${what}`
        : `${what} ${ru.inside} ${prepOf(fill, g)} ${ru.prep}`,
    );
  else if (what) parts.push(what);
  else if (fill) parts.push(named ? fill[g] : described(fill, ru.noun));
  else if (p?.label === undefined && !p?.out) parts.push(described(emptyRu, ru.noun));
  if (p?.out)
    parts.push(
      named
        ? crossedShort[g]
        : parts.length > 0
          ? `${ru.noun.one} ${crossedShort[g]}`
          : described(crossedRu, ru.noun),
    );
  return parts.join(", ");
}

function sayRingRu(s: RoundScene): string {
  const look = s.look ?? "seats";
  const ru = ruOf(s);
  if (s.unseen) {
    const head =
      look === "table"
        ? "Места вокруг круглого стола"
        : look === "lake"
          ? "Места вокруг озера"
          : look === "wheel"
            ? "Кабинки на колесе обозрения"
            : "Места по кругу";
    return `${head}, пронумерованные по часовой стрелке, начиная сверху; нарисованы только некоторые из них, там, где они стоят, а круг между ними показан точками, поэтому по рисунку не видно, сколько их всего.`;
  }
  const many = counted(s.count, ru.noun);
  const head =
    look === "seats"
      ? `${many} по кругу`
      : look === "table"
        ? `${many} вокруг круглого стола`
        : look === "lake"
          ? `${many} вокруг озера`
          : look === "wheel"
            ? `Колесо обозрения, на его ободе ${many}`
            : `Круглая тарелка разрезана на ${s.count} ${plural(s.count, "равную часть", "равные части", "равных частей")}`;
  const numbered = s.numbers
    ? `; ${ru.noun.pl} пронумерованы по часовой стрелке от 1 до ${s.count}`
    : "";
  return `${head}, ${ordinalRu(1, ru.noun.g)} наверху${numbered}.`;
}

function sayPlacesRu(s: RoundScene, tongue: Tongue): string {
  const ru = ruOf(s);
  const places = placesOf(s);
  const named = (at: number) => `${ru.noun.one} ${at}`;
  if (s.unseen)
    return `Нарисованы: ${drawnPlaces(s)
      .map((at) => {
        const p = placeAt(places, at);
        if (isAsk(p?.thing)) return `${ru.noun.one} со знаком вопроса`;
        return holds(p) ? `${named(at)}, ${sayPlaceRu(s, p, tongue, true)}` : named(at);
      })
      .join("; ")}.${sayNeighboursRu(s, tongue)}`;
  const all = drawnPlaces(s);
  if (!s.numbers)
    return `По часовой стрелке, начиная сверху: ${all.map((at) => sayPlaceRu(s, placeAt(places, at), tongue, false)).join("; ")}.`;
  const shown = all.filter((at) => holds(placeAt(places, at)));
  const rest = all.length - shown.length;
  if (shown.length === 0) return `Все ${ru.noun.pl} пустые.`;
  const said = shown
    .map((at) => `${named(at)}: ${sayPlaceRu(s, placeAt(places, at), tongue, true)}`)
    .join("; ");
  const g = ru.noun.g;
  const others =
    rest === 0
      ? ""
      : rest === 1
        ? `; ещё ${g === "f" ? "одна" : "одно"} ${ru.noun.one} ${emptyRu[g]}`
        : `; остальные ${counted(rest, ru.noun)} пустые`;
  return `${capital(said)}${others}.`;
}

/** sayNeighboursRu says which drawn places of an unseen ring stand next to each other. */
function sayNeighboursRu(s: RoundScene, tongue: Tongue): string {
  const at = drawnPlaces(s);
  const pairs = at.flatMap((a, i) => {
    const b = at[(i + 1) % at.length]!;
    return wrap(s.count, a + 1) === b ? [`${nameRu(s, a, tongue)} и ${nameRu(s, b, tongue)}`] : [];
  });
  const ru = ruOf(s);
  if (pairs.length === 0)
    return ` Никакие ${ru.noun.g === "f" ? "две" : "два"} ${agreeTwo(drawnRu, ru.noun)} не стоят рядом.`;
  return ` Стоят рядом, и круг между ними сплошной: ${pairs.join("; ")}.`;
}

/** agreeTwo is an adjective and a noun after "два" or "две": "нарисованных места", "нарисованные кабинки". */
function agreeTwo(word: Adjective, of: Noun): string {
  return described(word, of, 2).replace(/^2 /, "");
}

function sayTurnedRu(s: RoundScene, tongue: Tongue): string {
  const ru = ruOf(s);
  const g = ru.noun.g;
  const whole: Record<Look, string> = {
    seats: "тот же круг",
    table: "тот же стол",
    lake: "тот же круг вокруг озера",
    wheel: "то же колесо обозрения",
    plate: "та же тарелка",
  };
  const listed = [...(s.after ?? [])].sort((x, y) => x.at - y.at);
  const said = listed.map(
    (p) =>
      `${ru.inside} ${s.numbers ? `${ru.prep} ${p.at}` : `${ordinalCase(p.at, g, "prep")} ${ru.prep}`} — ${sayPlaceRu(s, p, tongue, false)}`,
  );
  return `Справа ${whole[s.look ?? "seats"]} после поворота${s.numbers ? "" : `, ${fromTop}`}: ${said.join(", ")}; остальные ${ru.noun.pl} нарисованы пустыми.`;
}

function sayExtrasRu(s: RoundScene, tongue: Tongue): string[] {
  const out: string[] = [];
  const name = (at: number) => nameRu(s, at, tongue);
  const of = (at: number) => nameRu(s, at, tongue, true);
  for (const [a, b] of s.chords ?? [])
    out.push(
      capital(
        `${name(a)} и ${name(b)} соединены прямой линией${opposite(s.count, a, b) ? ", она проходит через центр: они стоят друг напротив друга" : ""}.`,
      ),
    );
  for (const a of s.arcs ?? [])
    out.push(
      `По кругу по часовой стрелке от ${of(a.from)} до ${of(a.to)}: ${arcText(s, a, tongue)}.`,
    );
  if (s.around !== undefined) out.push(`Длина всего круга — ${aroundText(s, tongue)}.`);
  if (s.start !== undefined) out.push(`Старт обведён красным: это ${name(s.start)}.`);
  if (s.jumps && s.start !== undefined) {
    const { step, count: k } = s.jumps;
    const sign = s.way === "anticlockwise" ? -1 : 1;
    const stops = Array.from(
      { length: k },
      (_, i) => `до ${of(wrap(s.count, s.start! + sign * (i + 1) * step))}`,
    );
    const by = counted(step, ruOf(s).noun);
    const jumps =
      k === 1
        ? `нарисован прыжок на ${by}`
        : `${plural(k, "нарисован", "нарисованы", "нарисовано")} ${counted(k, jumpRu)}, каждый на ${by}`;
    out.push(`От старта ${wayRu[s.way ?? "clockwise"]} ${jumps}: ${stops.join(", потом ")}.`);
  }
  if (s.way && (!s.jumps || s.showWay))
    out.push(`Стрелка в середине показывает, в какую сторону идти: ${wayRu[s.way]}.`);
  return out;
}

function describeRu(s: RoundScene, tongue: Tongue): string {
  const out = [sayRingRu(s), sayPlacesRu(s, tongue), ...sayExtrasRu(s, tongue)];
  if (s.after) out.push(sayTurnedRu(s, tongue));
  return out.join(" ");
}

// --- the kind ---------------------------------------------------------------------------

export const round: Kind = {
  kind: "round",
  languages: ["en", "ru"],
  members: [
    "kind",
    "count",
    "look",
    "places",
    "numbers",
    "unseen",
    "chords",
    "arcs",
    "unit",
    "around",
    "start",
    "way",
    "jumps",
    "showWay",
    "after",
    "facts",
  ],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    if (scene.unseen !== undefined && typeof scene.unseen !== "boolean")
      problems.push("unseen: must be true or false");
    const unseen = scene.unseen === true;
    const before = problems.length;
    int(scene.count, "count", problems, 3, unseen ? mostCount : mostDrawn);
    if (problems.length > before) return;
    if (scene.look !== undefined) oneOf(scene.look, looks, "look", problems);
    if (scene.numbers !== undefined && typeof scene.numbers !== "boolean")
      problems.push("numbers: must be true or false");
    const s0 = scene as unknown as RoundScene;
    const size = markerOf(s0);
    const places =
      scene.places === undefined
        ? []
        : checkPlaces(scene.places, "places", problems, scene, size, false);
    if (unseen) {
      if (scene.places === undefined)
        problems.push("places: an unseen ring draws only its listed places; list two or more");
      else if (places.length < 2)
        problems.push("places: an unseen ring draws only its listed places; list two or more");
      if (scene.numbers !== true)
        problems.push(
          "numbers: an unseen ring names its places by their numbers; set numbers to true",
        );
      if (scene.look === "plate")
        problems.push("look: a plate is drawn whole; an unseen ring is seats, a table or a wheel");
    }
    if (scene.numbers === true)
      places.forEach((p, i) => {
        if (p.label !== undefined)
          problems.push(
            `places[${i}].label: a numbered ring names its places by number; leave the label out, or the numbers`,
          );
      });
    if (problems.length > before) return;
    const drawn = drawnPlaces(s0);
    if (unseen) {
      const asks = places.filter((p) => isAsk(p.thing));
      if (asks.length > 1) problems.push("places: an unseen ring has at most one question mark");
      for (const p of asks) {
        const i = places.indexOf(p);
        const joined =
          Array.isArray(scene.chords) &&
          scene.chords.some((c) => Array.isArray(c) && c.includes(p.at));
        const beside = drawn.some(
          (at) =>
            at !== p.at && (wrap(s0.count, at + 1) === p.at || wrap(s0.count, p.at + 1) === at),
        );
        if (!joined && !beside)
          problems.push(
            `places[${i}]: the question mark stands where neither the picture nor the words can place it; join it by a chord to a numbered place, or draw a place next to it`,
          );
      }
      const r = radiusOf(s0);
      drawn.forEach((a, i) => {
        const b = drawn[(i + 1) % drawn.length]!;
        const steps = wrap(s0.count, b - a + 1) - 1 || s0.count;
        if ((steps * 2 * Math.PI * r) / s0.count < size + 6)
          problems.push(
            `places: place ${a} and place ${b} stand too close on a ring of ${s0.count} to be drawn apart; leave one of them out`,
          );
      });
    }
    if (scene.chords !== undefined) {
      const seen: string[] = [];
      list(scene.chords, "chords", problems, 1, mostChords).forEach((c, i) => {
        const path = `chords[${i}]`;
        if (!Array.isArray(c) || c.length !== 2) {
          problems.push(`${path}: must be two places, as [1, 4]`);
          return;
        }
        const a = checkRef(c[0], `${path}[0]`, problems, scene, drawn);
        const b = checkRef(c[1], `${path}[1]`, problems, scene, drawn);
        if (a === undefined || b === undefined) return;
        if (a === b) problems.push(`${path}: joins a place to itself; name two places`);
        const key = [a, b].sort((x, y) => x - y).join(",");
        if (seen.includes(key)) problems.push(`${path}: joins the same places as an earlier one`);
        seen.push(key);
      });
    }
    checkArcs(scene, problems, drawn);
    if (scene.start !== undefined) checkRef(scene.start, "start", problems, scene, drawn);
    if (scene.way !== undefined) oneOf(scene.way, ways, "way", problems);
    if (scene.jumps !== undefined) {
      const j = scene.jumps;
      if (!isObj(j)) problems.push('jumps: must be {"step": 3, "count": 2}');
      else {
        only(j, ["step", "count"], "jumps", problems);
        const mark = problems.length;
        const step = int(j.step, "jumps.step", problems, 1, Math.max(1, Math.floor(s0.count / 2)));
        const k = int(j.count, "jumps.count", problems, 1, mostJumps);
        if (scene.start === undefined)
          problems.push("jumps: the jumps go from the start; give start");
        if (scene.look === "plate")
          problems.push("jumps: a plate has no room inside for jumps; use the look seats or table");
        if (problems.length === mark && step * k > s0.count)
          problems.push(`jumps: ${k} jumps of ${step} go round more than once; draw fewer`);
        if (unseen && problems.length === mark)
          for (let i = 1; i <= k; i++) {
            const at = wrap(
              s0.count,
              (scene.start as number) + (scene.way === "anticlockwise" ? -1 : 1) * i * step,
            );
            if (!drawn.includes(at)) {
              problems.push(
                `jumps: jump ${i} lands on place ${at}, which the unseen ring does not draw; list it in places`,
              );
              break;
            }
          }
      }
    }
    if (scene.after !== undefined) {
      if (unseen) problems.push("after: an unseen ring cannot be shown turned; draw it whole");
      else if (s0.count > mostTurning)
        problems.push(`after: a ring that turns has at most ${mostTurning} places`);
      else {
        const after = checkPlaces(scene.after, "after", problems, scene, size, true);
        const asks = after.filter((p) => isAsk(p.thing)).length;
        if (asks > 1) problems.push("after: at most one place holds a question mark");
        if (!after.some((v) => shown(v)))
          problems.push(
            "after: show at least one place with what it holds, so that the turn can be seen",
          );
        if (problems.length === before && turnsOf(s0).length === 0)
          problems.push("after: no turn of the ring brings its places to where after shows them");
      }
    }
    if (problems.length > before) return;
    const s = scene as unknown as RoundScene;
    checkFacts(s, problems);
    if (s.jumps && s.around !== undefined)
      problems.push(
        "around: the middle of the ring holds the jumps; leave around out, or the jumps",
      );
    if (s.way && s.around !== undefined && !s.jumps && innerOf(s, radiusOf(s), size) < 60)
      problems.push(
        "way: there is no room in the middle for the arrow and the length round; leave one out",
      );
    if (s.showWay !== undefined) {
      if (s.showWay !== true) problems.push("showWay: must be true, or left out");
      else if (!s.way || !s.jumps)
        problems.push(
          "showWay: shows the arrow of way beside jumps; give way and jumps, or leave showWay out",
        );
      else if (!wayClear(ringOf(s)))
        problems.push(
          "showWay: the jumps leave no room in the middle for the arrow; draw fewer or shorter jumps",
        );
    }
    fits(s, english, problems, before);
  },
  draw(scene: Obj, pen: Pen) {
    const s = ownLabels(scene as unknown as RoundScene, pen.tongue);
    if (pen.tongue.lang !== "en") {
      // A label or a word in another language may be too wide where its English fitted.
      const problems: string[] = [];
      fits(s, pen.tongue, problems, 0);
      if (problems.length > 0) throw new SceneError(problems);
    }
    const { width, height } = layout(s, pen);
    return { width, height };
  },
  describe(scene: Obj, tongue: Tongue = english) {
    if (tongue.lang === "ru") return describeRu(scene as unknown as RoundScene, tongue);
    const s = ownLabels(scene as unknown as RoundScene, tongue);
    const out = [sayRing(s), sayPlaces(s, placesOf(s)), ...sayExtras(s)];
    if (s.after) out.push(sayTurned(s));
    return out.join(" ");
  },
};
