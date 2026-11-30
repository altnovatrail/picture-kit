import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { type Pen, textWidth } from "../pen.ts";
import { int, isObj, list, type Obj, only, type Problems } from "../read.ts";
import { type ColorName, colors, faint, ink, isColor, outline } from "../style.ts";
import { checkThing, drawThing, type Thing, wordOf } from "../things.ts";
import { article, capital, listOf } from "../words.ts";
import {
  along,
  boundOf,
  distance,
  exact,
  type Filling,
  fillings,
  meeting,
  offLine,
  offSegment,
  type Puzzle,
  sharedKnown,
  type XY,
} from "./lines-parts.ts";
import {
  cardHeight,
  cardWidth,
  checkEntry,
  contentOf,
  drawCard,
  drawContent,
  drawTag,
  type Entry,
  fillOf,
  numberOf,
  sayEntry,
  tagHeight,
  tagWidth,
} from "./magic-parts.ts";

/**
 * Lines: points at given places and lines through them — the pictures of numbers on lines,
 * trees in rows, segments that cross, letters moved among points. A point stands at [x, y], in
 * steps of the grid, x to the right and y down, or on a circle of the lines at an angle; it is a
 * dot, a thing, or a slot, a circle that holds a number, a text, a thing, nothing or "?" as a
 * figure of magic does. A line lists the points it runs through: straight, from the first of them
 * along the row to the last, or on past both ends; or a circle with its centre and radius. The
 * check proves every point a line lists lies on it, and that no point it does not list lies on it
 * or near it, so that the picture shows what the scene says.
 *
 * A line may show its sum, a tag beyond its end. sum is the sum of every line with slots and no
 * tag of its own: a number, "equal" for one sum the lines share and the picture does not show,
 * or {"ask": true}. pool is the number cards the open slots take, each card once. facts may give
 * every slot's value, null for a point with no slot: the check then proves the lines add up by
 * them and the open slots take cards of the pool. A "?" — in a slot, or as the sum — must be fixed
 * by the picture: every way to fill the open slots gives it one value.
 */
export type Place = [number, number];
export type LinePoint = {
  at: Place | { on: number; angle: number };
  name?: string;
  slot?: Entry;
  thing?: Thing;
};
export type Line = {
  through: (number | string)[];
  circle?: { centre: Place; radius: number };
  run?: true;
  dashed?: true;
  color?: ColorName;
  sum?: number;
};
export type LinesScene = {
  kind: "lines";
  points: LinePoint[];
  lines?: Line[];
  lattice?: true;
  sum?: number | "equal" | { ask: true };
  pool?: number[];
  facts?: { values: (number | null)[] };
};

const mostPoints = 25;
const mostLines = 16;
const mostThrough = 12;
const farthest = 20;
const biggest = 999;
const largestSum = 9999;
const mostPool = 16;
/** The search for fillings stops after so many tries. */
export const tries = 1000000;
/** How far, in steps of the grid, a point stays from a line that does not list it. */
const clear = 0.3;
/** How near three points may come to a row and not be one, in steps of the grid. */
const nearRow = 0.15;
/**
 * How far, in steps of the grid, a line that runs on goes past an end point: past a dot, and past
 * a slot or a thing, which hides the first of it.
 */
const runOn = 0.5;
const runOnPast = 0.9;
const slotR = 20;
const dotR = 6;
const thingSize = 40;
const nameSize = 18;
const captionSize = 17;

// --- reading the scene -------------------------------------------------------------------------

/** hundredths tells whether a number has at most two decimals, as JSON writes it. */
export function hundredths(v: number): boolean {
  return Math.abs(Math.round(v * 100) - v * 100) < 1e-6;
}

/** checkPlace tells whether a value is a place: two numbers from 0 to 20, at most two decimals each. */
function checkPlace(value: unknown, path: string, problems: Problems, most = farthest): boolean {
  if (!Array.isArray(value) || value.length !== 2) {
    problems.push(`${path}: must be a place [x, y], as [2, 1.5]`);
    return false;
  }
  let ok = true;
  value.forEach((v, i) => {
    if (typeof v !== "number" || v < 0 || v > most || !hundredths(v)) {
      problems.push(`${path}[${i}]: must be a number from 0 to ${most}, with at most two decimals`);
      ok = false;
    }
  });
  return ok;
}

/** refOf reads a point named by its index or its name: undefined, with a problem, when none is. */
function pointRef(
  ref: unknown,
  names: readonly (string | undefined)[],
  path: string,
  problems: Problems,
): number | undefined {
  if (typeof ref === "number" && Number.isInteger(ref) && ref >= 0 && ref < names.length)
    return ref;
  if (typeof ref === "string" && names.includes(ref)) return names.indexOf(ref);
  problems.push(`${path}: must be the index of one of points, or its name`);
  return undefined;
}

/** throughOf is the points each line runs through, by index. */
export function throughOf(s: LinesScene): number[][] {
  const names = s.points.map((p) => p.name);
  return (s.lines ?? []).map((l) =>
    l.through.map((r) => (typeof r === "number" ? r : names.indexOf(r))),
  );
}

/** placesOf is where each point stands, in steps of the grid. */
export function placesOf(s: LinesScene): XY[] {
  return s.points.map((p) => {
    if (Array.isArray(p.at)) return { x: p.at[0], y: p.at[1] };
    const c = s.lines![p.at.on]!.circle!;
    const a = (p.at.angle * Math.PI) / 180;
    return {
      x: c.centre[0] + c.radius * Math.sin(a),
      y: c.centre[1] - c.radius * Math.cos(a),
    };
  });
}

/** slotsOf is the points that are slots, by index. */
export function slotsOf(s: LinesScene): number[] {
  return s.points.flatMap((p, i) => (p.slot !== undefined ? [i] : []));
}

/** farthestOf is the two of the points listed that lie farthest apart, the first listed first. */
function farthestOf(places: readonly XY[], pts: readonly number[]): [number, number] {
  let [a, b] = [pts[0]!, pts[1]!];
  for (const p of pts)
    for (const q of pts)
      if (distance(places[p]!, places[q]!) > distance(places[a]!, places[b]!)) {
        a = p;
        b = q;
      }
  return along(places[a]!, places[b]!, places[pts[0]!]!) > 0.5 ? [b, a] : [a, b];
}

/** Ends is where a straight line is drawn from and to, its run on past them included. */
export function endsOf(s: LinesScene, places: readonly XY[], k: number): [XY, XY] {
  // The first point listed lies at the start, so that a tag stands beyond the last.
  const [first, last] = farthestOf(places, throughOf(s)[k]!);
  const [a, b] = [places[first]!, places[last]!];
  if (!s.lines![k]!.run) return [a, b];
  const d = distance(a, b);
  const ux = (b.x - a.x) / d;
  const uy = (b.y - a.y) / d;
  const past = (p: XY) => {
    const point = s.points[p === a ? first : last]!;
    return point.slot !== undefined || point.thing !== undefined ? runOnPast : runOn;
  };
  return [
    { x: a.x - ux * past(a), y: a.y - uy * past(a) },
    { x: b.x + ux * past(b), y: b.y + uy * past(b) },
  ];
}

/** sumLines is the lines that hold slots, which a sum adds up along, by index. */
export function sumLines(s: LinesScene): number[] {
  const slots = new Set(slotsOf(s));
  return throughOf(s).flatMap((t, k) => (t.some((i) => slots.has(i)) ? [k] : []));
}

/** puzzleOf is the scene as a puzzle of slots: values, lines with their sums, the pool. */
export function puzzleOf(s: LinesScene, sum?: number): Puzzle {
  const slots = slotsOf(s);
  const at = new Map(slots.map((i, k) => [i, k]));
  const through = throughOf(s);
  const shared = typeof s.sum === "number" ? s.sum : sum;
  return {
    values: slots.map((i) => numberOf(s.points[i]!.slot!)),
    lines: sumLines(s).map((k) => {
      const tag = s.lines![k]!.sum;
      return {
        slots: through[k]!.flatMap((i) => (at.has(i) ? [at.get(i)!] : [])),
        ...(tag === undefined ? {} : { sum: tag }),
      };
    }),
    ...(shared === undefined ? {} : { shared }),
    ...(s.pool ? { pool: s.pool } : {}),
  };
}

/** askedSlot is the slot that shows "?", by its index among the points. */
export function askedSlot(s: LinesScene): number | undefined {
  const i = s.points.findIndex((p) => p.slot !== undefined && contentOf(p.slot).ask === true);
  return i < 0 ? undefined : i;
}

/** Answers is what the fillings give: each value of the asked slot, or of the shared sum. */
export type Answers = { values: Set<number>; count: number; stopped: boolean };

/** answersOf fills the scene's slots every way and gathers what the reader asks of each filling. */
export function answersOf(
  s: LinesScene,
  read: (f: Filling) => number | undefined,
  sum?: number,
): Answers {
  const out: Answers = { values: new Set(), count: 0, stopped: false };
  out.stopped = fillings(puzzleOf(s, sum), tries, (f) => {
    out.count++;
    const v = read(f);
    if (v !== undefined) out.values.add(v);
  });
  return out;
}

function checkPoint(value: unknown, path: string, problems: Problems): void {
  if (!isObj(value)) {
    problems.push(`${path}: must be a point, as {"at": [2, 1], "slot": 5}`);
    return;
  }
  only(value, ["at", "name", "slot", "thing"], path, problems, "a point");
  if (isObj(value.at)) {
    only(value.at, ["on", "angle"], `${path}.at`, problems, "a place on a circle");
    int(value.at.on, `${path}.at.on`, problems, 0, mostLines - 1);
    const a = value.at.angle;
    if (typeof a !== "number" || a < 0 || a >= 360 || !hundredths(a))
      problems.push(
        `${path}.at.angle: must be degrees clockwise from the top, from 0 to under 360, with at most two decimals`,
      );
  } else checkPlace(value.at, `${path}.at`, problems);
  if (
    value.name !== undefined &&
    (typeof value.name !== "string" || !/^[A-Z]\d?$/.test(value.name))
  )
    problems.push(`${path}.name: must be a capital letter, maybe with a digit, as "A" or "P2"`);
  if (value.slot !== undefined)
    checkEntry(value.slot, `${path}.slot`, problems, { biggest, chars: 2 });
  if (value.thing !== undefined) {
    if (value.slot !== undefined)
      problems.push(`${path}.thing: a slot holds its thing; give the slot the thing`);
    else checkThing(value.thing, `${path}.thing`, problems);
  }
}

function checkLine(value: unknown, path: string, problems: Problems): void {
  if (!isObj(value)) {
    problems.push(`${path}: must be a line, as {"through": [0, 1, 2]}`);
    return;
  }
  only(value, ["through", "circle", "run", "dashed", "color", "sum"], path, problems, "a line");
  const refs = list(value.through, `${path}.through`, problems, 2, mostThrough);
  if (refs.length > 0 && new Set(refs).size < refs.length)
    problems.push(`${path}.through: names a point twice`);
  if (value.circle !== undefined) {
    if (!isObj(value.circle))
      problems.push(`${path}.circle: must be {"centre": [x, y], "radius": r}`);
    else {
      only(value.circle, ["centre", "radius"], `${path}.circle`, problems, "a circle");
      checkPlace(value.circle.centre, `${path}.circle.centre`, problems);
      const r = value.circle.radius;
      if (typeof r !== "number" || r < 0.5 || r > 10 || !hundredths(r))
        problems.push(
          `${path}.circle.radius: must be a number from 0.5 to 10, with at most two decimals`,
        );
    }
    if (value.run !== undefined) problems.push(`${path}.run: a circle has no ends to run on past`);
  }
  if (value.run !== undefined && value.run !== true)
    problems.push(`${path}.run: must be true, or left out`);
  if (value.dashed !== undefined && value.dashed !== true)
    problems.push(`${path}.dashed: must be true, or left out`);
  if (value.color !== undefined && !isColor(value.color))
    problems.push(`${path}.color: must be a colour`);
  if (value.sum !== undefined) int(value.sum, `${path}.sum`, problems, 0, largestSum);
}

/** checkPlaces holds the points to their lines: on the lines that list them, clear of the others. */
function checkPlaces(s: LinesScene, problems: Problems): void {
  const places = placesOf(s);
  const through = throughOf(s);
  const lines = s.lines ?? [];
  places.forEach((p, i) => {
    places.slice(0, i).forEach((q, j) => {
      if (distance(p, q) < 0.5)
        problems.push(
          `points[${i}]: stands where points[${j}] does; keep points half a step apart`,
        );
    });
  });
  if (problems.length > 0) return;
  lines.forEach((l, k) => {
    const pts = through[k]!;
    if (l.circle) {
      const c = { x: l.circle.centre[0], y: l.circle.centre[1] };
      places.forEach((p, i) => {
        const off = Math.abs(distance(c, p) - l.circle!.radius);
        if (pts.includes(i) && off > exact)
          problems.push(`lines[${k}].through: points[${i}] is not on its circle`);
        if (!pts.includes(i) && off < clear)
          problems.push(
            `lines[${k}]: its circle runs through points[${i}], which it does not list`,
          );
      });
      return;
    }
    const [a, b] = endsOf(s, places, k);
    const [first, last] = farthestOf(places, pts);
    pts.forEach((i) => {
      if (offLine(a, b, places[i]!) > exact)
        problems.push(
          `lines[${k}].through: points[${i}] is off the straight line from points[${first}] to points[${last}]`,
        );
    });
    places.forEach((p, i) => {
      if (!pts.includes(i) && offSegment(a, b, p) < clear)
        problems.push(`lines[${k}]: runs through points[${i}], which it does not list`);
    });
  });
  if (problems.length > 0) return;
  checkLinesApart(s, places, problems);
  if (problems.length > 0) return;
  // Two crossings all but at one place would be counted otherwise than they look.
  const at = crossingsOf(s).map(([k, j]) => {
    const [a, b] = endsOf(s, places, k);
    const [c, d] = endsOf(s, places, j);
    return { k, j, p: meeting(a, b, c, d)! };
  });
  at.forEach((x, n) => {
    const near = at.slice(0, n).find((y) => {
      const d = distance(x.p, y.p);
      return d < clear;
    });
    if (near)
      problems.push(
        `lines[${x.j}]: crosses lines[${x.k}] at or near where lines[${near.j}] crosses lines[${near.k}]; move one, so that each crossing is of two lines`,
      );
  });
  // Three points near a row and not in one would be counted otherwise than they look.
  for (let i = 0; i < places.length; i++)
    for (let j = i + 1; j < places.length; j++)
      for (let k = j + 1; k < places.length; k++) {
        const [a, b, c] = [places[i]!, places[j]!, places[k]!];
        const off = Math.min(offLine(a, b, c), offLine(b, c, a), offLine(c, a, b));
        if (off > exact && off < nearRow)
          problems.push(
            `points[${k}]: is all but in a row with points[${i}] and points[${j}]; put it in the row or move it off`,
          );
      }
}

/** checkLinesApart refuses two lines drawn along one another, or a line that stops just short of another. */
function checkLinesApart(s: LinesScene, places: readonly XY[], problems: Problems): void {
  const through = throughOf(s);
  const lines = s.lines ?? [];
  const keys = new Map<string, number>();
  lines.forEach((l, k) => {
    const key = `${l.circle ? "o" : "-"}${[...through[k]!].sort((a, b) => a - b).join(",")}`;
    const was = keys.get(key);
    if (was !== undefined) problems.push(`lines[${k}]: runs through the points lines[${was}] does`);
    keys.set(key, k);
  });
  const straight = lines.flatMap((l, k) => (l.circle ? [] : [k]));
  for (const k of straight)
    for (const j of straight) {
      if (j >= k) continue;
      const [a, b] = endsOf(s, places, k);
      const [c, d] = endsOf(s, places, j);
      if (offLine(a, b, c) <= exact && offLine(a, b, d) <= exact) {
        const t = [along(a, b, c), along(a, b, d)].sort((x, y) => x - y);
        if (t[1]! >= -exact && t[0]! <= 1 + exact)
          problems.push(
            `lines[${k}]: runs along lines[${j}], or on from its end; draw them as one line`,
          );
        continue;
      }
      if (!lines[k]!.run && !lines[j]!.run) continue;
      for (const [end, [p, q], m] of [
        [a, [c, d], j],
        [b, [c, d], j],
        [c, [a, b], k],
        [d, [a, b], k],
      ] as [XY, [XY, XY], number][]) {
        const off = offSegment(p, q, end);
        if (off > exact && off < clear && !places.some((x) => distance(x, end) < exact))
          problems.push(
            `lines[${m === j ? k : j}]: runs on to just short of lines[${m}]; let it cross or stop it shorter`,
          );
      }
    }
}

/** checkSums holds the sums, the pool and the facts to the slots, and the "?" to what they fix. */
function checkSums(s: LinesScene, problems: Problems): void {
  const before = problems.length;
  const slots = slotsOf(s);
  const ruled = sumLines(s);
  const lines = s.lines ?? [];
  const asks = slots.filter((i) => contentOf(s.points[i]!.slot!).ask);
  const sumAsked = isObj(s.sum);
  lines.forEach((l, k) => {
    if (l.sum !== undefined && !ruled.includes(k))
      problems.push(`lines[${k}].sum: the line holds no slot to add up`);
  });
  const tagless = ruled.filter((k) => lines[k]!.sum === undefined);
  if (s.sum !== undefined && tagless.length === 0)
    problems.push("sum: no line with slots is left without a sum of its own to take it");
  const summed = s.sum !== undefined || ruled.some((k) => lines[k]!.sum !== undefined);
  if (summed)
    slots.forEach((i) => {
      const c = contentOf(s.points[i]!.slot!);
      if (c.text !== undefined && numberOf(s.points[i]!.slot!) === undefined)
        problems.push(
          `points[${i}].slot: a line adds up numbers; give a number, or leave it empty`,
        );
      if (c.thing !== undefined)
        problems.push(`points[${i}].slot: a line adds up numbers, not things`);
    });
  if (asks.length + (sumAsked ? 1 : 0) > 1)
    problems.push('points: a picture asks one "?", in a slot or as the sum');
  if (asks.length > 0 && !summed)
    problems.push(`points[${asks[0]}].slot: asks a number, and no line has a sum to fix it`);
  if (summed && tagless.length > 0 && s.sum === undefined)
    problems.push(
      `lines[${tagless[0]}]: holds slots and shows no sum; give it one, or give sum for every such line`,
    );
  const open = slots.filter((i) => numberOf(s.points[i]!.slot!) === undefined);
  if (s.pool !== undefined) {
    list(s.pool, "pool", problems, 1, mostPool).forEach((v, i) => {
      int(v, `pool[${i}]`, problems, 0, biggest);
    });
    if (Array.isArray(s.pool) && s.pool.length < open.length)
      problems.push(`pool: holds ${s.pool.length} cards for ${open.length} open slots`);
  }
  if (problems.length > before) return;
  if (summed && !s.pool) {
    const p = puzzleOf(s);
    const known = sharedKnown(p);
    p.values.forEach((v, k) => {
      if (
        v === undefined &&
        boundOf({ ...p, ...(known === undefined ? {} : { shared: known }) }, k) === undefined
      )
        problems.push(
          `points[${slots[k]}].slot: lies on no line whose sum is known, and there is no pool; nothing bounds it`,
        );
    });
  }
  if (problems.length > before) return;
  if (s.facts !== undefined) checkFacts(s, problems);
  if (problems.length > before) return;
  const asked = askedSlot(s);
  if (asked === undefined && !sumAsked) return;
  const at = slots.indexOf(asked ?? -1);
  const found = answersOf(s, (f) => (at >= 0 ? f.values[at] : f.shared));
  const what = asked !== undefined ? `points[${asked}].slot` : "sum";
  if (found.stopped)
    problems.push(`${what}: the search for fillings stops after ${tries} tries; open fewer slots`);
  else if (found.values.size === 0)
    problems.push(`${what}: no way to fill the slots makes every line add up`);
  else if (found.values.size > 1)
    problems.push(
      `${what}: the picture allows each of ${listOf([...found.values].sort((a, b) => a - b).map((v) => String(v)))} for the "?"; show one more number`,
    );
}

function checkFacts(s: LinesScene, problems: Problems): void {
  if (!isObj(s.facts)) {
    problems.push("facts: must hold values, a number for each slot and null for each other point");
    return;
  }
  only(s.facts, ["values"], "facts", problems, "the facts of lines");
  const before = problems.length;
  const values = list(s.facts.values, "facts.values", problems, s.points.length, s.points.length);
  if (problems.length > before) return;
  values.forEach((v, i) => {
    const slot = s.points[i]!.slot;
    if (slot === undefined) {
      if (v !== null) problems.push(`facts.values[${i}]: points[${i}] is no slot; give null`);
      return;
    }
    int(v, `facts.values[${i}]`, problems, 0, biggest);
    const shown = numberOf(slot);
    if (shown !== undefined && shown !== v)
      problems.push(`facts.values[${i}]: points[${i}] shows ${shown}, not ${v}`);
  });
  if (problems.length > before) return;
  const through = throughOf(s);
  const lines = s.lines ?? [];
  const totals = sumLines(s).map(
    (k) => [k, through[k]!.reduce((t, i) => t + ((values[i] as number | null) ?? 0), 0)] as const,
  );
  let shared: number | undefined = typeof s.sum === "number" ? s.sum : undefined;
  for (const [k, total] of totals) {
    const want = lines[k]!.sum ?? shared;
    if (want === undefined && lines[k]!.sum === undefined) shared = total;
    else if (want !== total)
      problems.push(
        `facts.values: lines[${k}] adds up to ${total}, not ${want}${lines[k]!.sum === undefined ? ", the sum the lines share" : ""}`,
      );
  }
  if (s.pool) {
    const left = [...s.pool];
    slotsOf(s).forEach((i) => {
      if (numberOf(s.points[i]!.slot!) !== undefined) return;
      const at = left.indexOf(values[i] as number);
      if (at < 0)
        problems.push(
          `facts.values[${i}]: ${values[i]} goes in an open slot, but no card of the pool is left with it`,
        );
      else left.splice(at, 1);
    });
  }
}

// --- the layout --------------------------------------------------------------------------------

type Box = { x: number; y: number; w: number; h: number };
type Label = { x: number; y: number; words: string; box: Box; path: string };
type Tag = { x: number; y: number; words: string; box: Box; path: string };
type Layout = {
  u: number;
  /** drawn is the box of the drawing itself; below, of the caption and the cards beneath it. */
  drawn: Box;
  below: Box;
  places: XY[];
  names: Label[];
  tags: Tag[];
  lattice: XY[];
  captions: string[];
  cards: number[];
  problems: string[];
  bounds: Box;
};

const meets = (a: Box, b: Box) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** radiusOf is how far from its place a point's mark reaches, in pixels. */
function radiusOf(p: LinePoint): number {
  if (p.slot !== undefined) return slotR;
  return p.thing !== undefined ? thingSize / 2 : dotR;
}

/** boxCrossesSegment tells whether a segment passes through a box, grown by pad. */
function crosses(box: Box, a: XY, b: XY, pad: number): boolean {
  const c = { x: box.x + box.w / 2, y: box.y + box.h / 2 };
  // Sampled along the segment: fine enough for labels, which are never thinner than 18 pixels.
  const steps = Math.max(2, Math.ceil(distance(a, b) / 4));
  for (let k = 0; k <= steps; k++) {
    const t = k / steps;
    const p = { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) };
    if (Math.abs(p.x - c.x) < box.w / 2 + pad && Math.abs(p.y - c.y) < box.h / 2 + pad) return true;
  }
  return false;
}

function captionsOf(s: LinesScene): string[] {
  if (s.sum === undefined) return [];
  const tagged = (s.lines ?? []).some((l) => l.sum !== undefined);
  const which = tagged ? "Each line with no sum of its own" : "The numbers on each line";
  if (s.sum === "equal") return [`${which} add${tagged ? "s" : ""} up to the same sum.`];
  const sum = typeof s.sum === "number" ? String(s.sum) : "?";
  return [`${which} add${tagged ? "s" : ""} up to ${sum}.`];
}

function layoutAt(s: LinesScene, u: number): Layout {
  const out: Layout = {
    u,
    places: placesOf(s).map((p) => ({ x: p.x * u, y: p.y * u })),
    names: [],
    tags: [],
    lattice: [],
    captions: captionsOf(s),
    cards: s.pool ?? [],
    problems: [],
    drawn: { x: 0, y: 0, w: 0, h: 0 },
    below: { x: 0, y: 0, w: 0, h: 0 },
    bounds: { x: 0, y: 0, w: 0, h: 0 },
  };
  const geo = placesOf(s);
  const lines = s.lines ?? [];
  const segments = lines.flatMap((l, k): { k: number; a: XY; b: XY }[] => {
    if (l.circle) return [];
    const [a, b] = endsOf(s, geo, k);
    return [{ k, a: { x: a.x * u, y: a.y * u }, b: { x: b.x * u, y: b.y * u } }];
  });
  const circles = lines.flatMap((l) =>
    l.circle
      ? [{ c: { x: l.circle.centre[0] * u, y: l.circle.centre[1] * u }, r: l.circle.radius * u }]
      : [],
  );
  const marks = s.points.map((p, i): Box => {
    const r = radiusOf(p);
    const at = out.places[i]!;
    return { x: at.x - r, y: at.y - r, w: 2 * r, h: 2 * r };
  });
  const onCircle = (box: Box) =>
    circles.some(({ c, r }) => {
      const corners = [
        distance(c, { x: box.x, y: box.y }),
        distance(c, { x: box.x + box.w, y: box.y }),
        distance(c, { x: box.x, y: box.y + box.h }),
        distance(c, { x: box.x + box.w, y: box.y + box.h }),
      ];
      return Math.min(...corners) < r + 3 && Math.max(...corners) > r - 3;
    });
  const taken: Box[] = [];
  const free = (box: Box, own: number) =>
    !segments.some(({ a, b }) => crosses(box, a, b, 3)) &&
    !onCircle(box) &&
    !marks.some((m, j) => j !== own && meets(box, m)) &&
    !taken.some((t) => meets(box, t));
  // A line's tag stands beyond its end, past the last point it lists.
  lines.forEach((l, k) => {
    if (l.sum === undefined) return;
    const words = String(l.sum);
    const w = tagWidth(words);
    let c: XY;
    if (l.circle) {
      const r = l.circle.radius * u + 8 + tagHeight / 2;
      c = {
        x: l.circle.centre[0] * u + r * 0.71 + w / 2 - tagHeight / 2,
        y: l.circle.centre[1] * u - r * 0.71,
      };
    } else {
      const [a, b] = endsOf(s, geo, k);
      const d = distance(a, b);
      const dir = { x: (b.x - a.x) / d, y: (b.y - a.y) / d };
      const last = { x: b.x * u, y: b.y * u };
      const reach =
        (l.run ? 4 : slotR + 6) + Math.abs(dir.x) * (w / 2) + Math.abs(dir.y) * (tagHeight / 2);
      c = { x: last.x + dir.x * reach, y: last.y + dir.y * reach };
    }
    const box = { x: c.x - w / 2, y: c.y - tagHeight / 2, w, h: tagHeight };
    const clash =
      marks.some((m) => meets(box, m)) ||
      segments.some((g) => g.k !== k && crosses(box, g.a, g.b, 1)) ||
      taken.some((t) => meets(box, t));
    if (clash) out.problems.push(`lines[${k}].sum: no room for its tag beyond the line's end`);
    taken.push(box);
    out.tags.push({ x: c.x, y: c.y, words, box, path: `lines[${k}].sum` });
  });
  s.points.forEach((p, i) => {
    if (p.name === undefined) return;
    const r = radiusOf(p);
    const w = textWidth(p.name, nameSize) + 6;
    const h = nameSize + 4;
    const at = out.places[i]!;
    // Beside the point first, the corners before the sides, then a step farther out.
    const spots = [r + 4, r + 16].flatMap((off): XY[] => [
      { x: at.x + off + w / 2, y: at.y - off - h / 2 + 6 },
      { x: at.x - off - w / 2, y: at.y - off - h / 2 + 6 },
      { x: at.x + off + w / 2, y: at.y + off + h / 2 - 6 },
      { x: at.x - off - w / 2, y: at.y + off + h / 2 - 6 },
      { x: at.x, y: at.y - off - h / 2 },
      { x: at.x, y: at.y + off + h / 2 },
      { x: at.x + off + w / 2, y: at.y },
      { x: at.x - off - w / 2, y: at.y },
    ]);
    const spot = spots.find((c) => free({ x: c.x - w / 2, y: c.y - h / 2, w, h }, i));
    if (!spot) {
      out.problems.push(`points[${i}].name: no room beside the point for its name`);
      return;
    }
    const box = { x: spot.x - w / 2, y: spot.y - h / 2, w, h };
    taken.push(box);
    out.names.push({ x: spot.x, y: spot.y, words: p.name, box, path: `points[${i}].name` });
  });
  if (s.lattice) {
    const xs = geo.map((p) => p.x);
    const ys = geo.map((p) => p.y);
    for (let y = Math.min(...ys); y <= Math.max(...ys); y++)
      for (let x = Math.min(...xs); x <= Math.max(...xs); x++)
        out.lattice.push({ x: x * u, y: y * u });
  }
  const boxes = [
    ...marks,
    ...taken,
    ...circles.map(({ c, r }) => ({ x: c.x - r, y: c.y - r, w: 2 * r, h: 2 * r })),
    ...segments.map(({ a, b }) => ({
      x: Math.min(a.x, b.x) - 2,
      y: Math.min(a.y, b.y) - 2,
      w: Math.abs(a.x - b.x) + 4,
      h: Math.abs(a.y - b.y) + 4,
    })),
  ];
  out.drawn = boundsOf(boxes);
  out.below = belowOf(out.captions, out.cards, out.drawn);
  out.bounds = out.below.w > 0 ? boundsOf([out.drawn, out.below]) : out.drawn;
  return out;
}

function boundsOf(boxes: readonly Box[]): Box {
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  const r = Math.max(...boxes.map((b) => b.x + b.w));
  const b = Math.max(...boxes.map((b2) => b2.y + b2.h));
  return { x, y, w: r - x, h: b - y };
}

/** belowOf is the box of what stands beneath the drawing: the caption, then the cards. */
function belowOf(captions: readonly string[], cards: readonly number[], drawn: Box): Box {
  const widths = [
    ...captions.map((c) => textWidth(c, captionSize) + 6),
    cards.length > 0 ? cards.length * (cardWidth + 10) - 10 : 0,
  ];
  const w = Math.max(...widths);
  if (w === 0) return { x: 0, y: 0, w: 0, h: 0 };
  const h = captions.length * 24 + (cards.length > 0 ? cardHeight + 8 : 0);
  return { x: drawn.x + drawn.w / 2 - w / 2, y: drawn.y + drawn.h + 14, w, h };
}

const widest = 640 - 2 * margin;

/**
 * layoutOf lays the points out as large as their places allow, up to 64 pixels a step of the
 * grid, smaller when the picture would be too wide or too high; then it holds the marks apart.
 */
function layoutOf(s: LinesScene): Layout {
  const geo = placesOf(s);
  const xs = geo.map((p) => p.x);
  const ys = geo.map((p) => p.y);
  for (const l of s.lines ?? [])
    if (l.circle) {
      xs.push(l.circle.centre[0] - l.circle.radius, l.circle.centre[0] + l.circle.radius);
      ys.push(l.circle.centre[1] - l.circle.radius, l.circle.centre[1] + l.circle.radius);
    }
  const spanX = Math.max(1, Math.max(...xs) - Math.min(...xs));
  const spanY = Math.max(1, Math.max(...ys) - Math.min(...ys));
  let u = Math.min(64, 500 / spanX, 400 / spanY);
  let out = layoutAt(s, u);
  for (let k = 0; k < 3 && out.bounds.w > widest; k++) {
    const beside = out.bounds.w - spanX * u;
    u = (widest - 2 - beside) / spanX;
    out = layoutAt(s, u);
  }
  s.points.forEach((p, i) => {
    for (let j = 0; j < i; j++) {
      const need = radiusOf(p) + radiusOf(s.points[j]!) + 6;
      if (distance(out.places[i]!, out.places[j]!) < need)
        out.problems.push(
          `points[${i}]: stands too near points[${j}] to draw them apart; move them apart or the other points nearer`,
        );
    }
  });
  return out;
}

// --- the drawing -------------------------------------------------------------------------------

function lineColor(l: Line): string {
  return l.color ? colors[l.color].dark : ink;
}

function drawLines(pen: Pen, s: LinesScene, l: Layout, dx: number, dy: number): void {
  const geo = placesOf(s);
  (s.lines ?? []).forEach((line, k) => {
    const style = {
      fill: "none",
      stroke: lineColor(line),
      "stroke-width": outline,
      "stroke-linecap": "round",
      class: "line",
      ...(line.dashed ? { "stroke-dasharray": "8 6" } : {}),
    };
    if (line.circle) {
      pen.el("circle", {
        cx: line.circle.centre[0] * l.u + dx,
        cy: line.circle.centre[1] * l.u + dy,
        r: line.circle.radius * l.u,
        ...style,
      });
      return;
    }
    const [a, b] = endsOf(s, geo, k);
    pen.el("path", {
      d: `M${(a.x * l.u + dx).toFixed(2)} ${(a.y * l.u + dy).toFixed(2)}L${(b.x * l.u + dx).toFixed(2)} ${(b.y * l.u + dy).toFixed(2)}`,
      ...style,
    });
  });
}

function drawPoints(pen: Pen, s: LinesScene, l: Layout, dx: number, dy: number): void {
  s.points.forEach((p, i) => {
    const at = l.places[i]!;
    const x = at.x + dx;
    const y = at.y + dy;
    if (p.slot !== undefined) {
      const ask = contentOf(p.slot).ask === true;
      pen.el("circle", {
        class: "slot",
        cx: x,
        cy: y,
        r: slotR,
        fill: colors[fillOf(p.slot)].fill,
        stroke: ink,
        "stroke-width": outline,
        ...(ask ? { "stroke-dasharray": "5 4" } : {}),
      });
      drawContent(pen, p.slot, x, y, 2 * slotR, { dashed: true });
      return;
    }
    if (p.thing !== undefined) {
      pen.el("circle", { class: "spot", cx: x, cy: y, r: thingSize / 2, fill: "#ffffff" });
      drawThing(pen, p.thing, x, y, thingSize);
      return;
    }
    pen.el("circle", { class: "dot", cx: x, cy: y, r: dotR, fill: ink });
  });
}

function drawScene(pen: Pen, s: LinesScene): { width: number; height: number } {
  const l = layoutOf(s);
  const dx = margin - l.bounds.x;
  const dy = margin - l.bounds.y;
  for (const d of l.lattice)
    pen.el("circle", { class: "lattice", cx: d.x + dx, cy: d.y + dy, r: 3, fill: faint });
  drawLines(pen, s, l, dx, dy);
  drawPoints(pen, s, l, dx, dy);
  for (const t of l.tags) drawTag(pen, t.x + dx, t.y + dy, t.words);
  for (const n of l.names) pen.text(n.x + dx, n.y + dy, n.words, { size: nameSize, weight: 700 });
  const mid = l.drawn.x + l.drawn.w / 2 + dx;
  let y = l.below.y + dy;
  for (const c of l.captions) {
    pen.text(mid, y + 12, c, { size: captionSize, weight: 600 });
    y += 24;
  }
  const w = l.cards.length * (cardWidth + 10) - 10;
  l.cards.forEach((card, k) => {
    drawCard(
      pen,
      mid - w / 2 + cardWidth / 2 + k * (cardWidth + 10),
      y + 4 + cardHeight / 2,
      String(card),
    );
  });
  return { width: l.bounds.w + 2 * margin, height: l.bounds.h + 2 * margin };
}

// --- the words ---------------------------------------------------------------------------------

function num(v: number): string {
  return String(Math.round(v * 100) / 100);
}

/** pointWords names a point as the words do: by its name, or by its place. */
function pointWords(s: LinesScene, i: number): string {
  const p = s.points[i]!;
  if (p.name) return p.name;
  if (Array.isArray(p.at)) return `the point at (${num(p.at[0])}, ${num(p.at[1])})`;
  return `the point at ${num(p.at.angle)} degrees on circle ${p.at.on + 1}`;
}

function sayPoint(s: LinesScene, i: number): string {
  const p = s.points[i]!;
  const place = Array.isArray(p.at)
    ? `at (${num(p.at[0])}, ${num(p.at[1])})`
    : `on the circle of line ${p.at.on + 1}, ${num(p.at.angle)} degrees clockwise from its top`;
  const what =
    p.slot !== undefined
      ? contentOf(p.slot).ask
        ? 'a slot with "?"'
        : numberOf(p.slot) !== undefined || contentOf(p.slot).text !== undefined
          ? `a slot showing ${sayEntry(p.slot)}`
          : `${sayEntry(p.slot) === "empty" ? "an empty slot" : `a slot with ${sayEntry(p.slot)}`}`
      : p.thing !== undefined
        ? article(wordOf(p.thing))
        : "a dot";
  return `${p.name ? `${p.name}, ` : ""}${what} ${place}`;
}

function sayLine(s: LinesScene, k: number): string {
  const l = s.lines![k]!;
  const pts = listOf(throughOf(s)[k]!.map((i) => pointWords(s, i)));
  const look = [l.dashed ? "dashed" : "", l.color ? colors[l.color].word : ""]
    .filter((w) => w)
    .join(" ");
  const shape = l.circle
    ? `a ${look ? `${look} ` : ""}circle with its centre at (${num(l.circle.centre[0])}, ${num(l.circle.centre[1])}) and radius ${num(l.circle.radius)}, through ${pts}`
    : `a ${look ? `${look} ` : ""}straight line through ${pts}${l.run ? ", running on past both ends" : ""}`;
  const where = l.circle ? "beside it, up to the right" : "at its end";
  return `line ${k + 1}, ${shape}${l.sum !== undefined ? `, its sum ${l.sum} in a tag ${where}` : ""}`;
}

function describeLines(s: LinesScene): string {
  const lines = s.lines ?? [];
  const out = [
    `${s.points.length} ${s.points.length === 1 ? "point" : "points"}${lines.length > 0 ? ` and ${lines.length} ${lines.length === 1 ? "line" : "lines"}` : ""}, drawn to scale at their places. A place is (x, y), in steps of the grid, x counted to the right and y down.`,
  ];
  if (s.lattice) {
    const geo = placesOf(s);
    const xs = geo.map((p) => p.x);
    const ys = geo.map((p) => p.y);
    out.push(
      `Faint dots mark every whole place from (${Math.min(...xs)}, ${Math.min(...ys)}) to (${Math.max(...xs)}, ${Math.max(...ys)}).`,
    );
  }
  out.push(`${capital(s.points.map((_, i) => sayPoint(s, i)).join("; "))}.`);
  if (lines.length > 0) out.push(`${capital(lines.map((_, k) => sayLine(s, k)).join("; "))}.`);
  out.push(
    ...captionsOf(s).map((c) => `Written beneath: ${c.slice(0, 1).toLowerCase()}${c.slice(1)}`),
  );
  if (s.pool)
    out.push(
      `Below are number cards to place in the open slots, each card once: ${listOf(s.pool.map((c) => String(c)))}.`,
    );
  return out.join(" ");
}

// --- the kind ----------------------------------------------------------------------------------

export const lines: Kind = {
  kind: "lines",
  members: ["kind", "points", "lines", "lattice", "sum", "pool", "facts"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    const before = problems.length;
    const points = list(scene.points, "points", problems, 1, mostPoints);
    points.forEach((p, i) => {
      checkPoint(p, `points[${i}]`, problems);
    });
    if (problems.length > before) return;
    const names = (points as Obj[]).map((p) => p.name as string | undefined);
    names.forEach((n, i) => {
      if (n !== undefined && names.indexOf(n) !== i)
        problems.push(`points[${i}].name: "${n}" names points[${names.indexOf(n)}] too`);
    });
    const lines_ =
      scene.lines === undefined ? [] : list(scene.lines, "lines", problems, 1, mostLines);
    lines_.forEach((l, k) => {
      checkLine(l, `lines[${k}]`, problems);
      if (!isObj(l) || !Array.isArray(l.through)) return;
      l.through.forEach((r, j) => {
        pointRef(r, names, `lines[${k}].through[${j}]`, problems);
      });
    });
    if (scene.lattice !== undefined && scene.lattice !== true)
      problems.push("lattice: must be true, or left out");
    if (
      scene.sum !== undefined &&
      scene.sum !== "equal" &&
      !(isObj(scene.sum) && scene.sum.ask === true && Object.keys(scene.sum).length === 1) &&
      typeof scene.sum !== "number"
    )
      problems.push('sum: must be a number, "equal", or {"ask": true}');
    else if (typeof scene.sum === "number") int(scene.sum, "sum", problems, 0, largestSum);
    if (problems.length > before) return;
    (points as Obj[]).forEach((p, i) => {
      if (!isObj(p.at)) return;
      const on = lines_[p.at.on as number];
      if (!isObj(on) || !isObj(on.circle))
        problems.push(`points[${i}].at.on: lines[${p.at.on}] is no circle to stand on`);
    });
    if (scene.lattice === true)
      (points as Obj[]).forEach((p, i) => {
        if (!Array.isArray(p.at) || !p.at.every((v) => Number.isInteger(v)))
          problems.push(`points[${i}].at: on a lattice, a point stands at a whole place`);
      });
    if (problems.length > before) return;
    const s = scene as unknown as LinesScene;
    checkPlaces(s, problems);
    if (problems.length > before) return;
    checkSums(s, problems);
    if (problems.length > before) return;
    problems.push(...layoutOf(s).problems);
  },
  draw(scene: Obj, pen: Pen) {
    return drawScene(pen, scene as unknown as LinesScene);
  },
  describe(scene: Obj) {
    return describeLines(scene as unknown as LinesScene);
  },
};

/**
 * crossingsOf is every pair of straight lines that cross where both are drawn, away from the
 * points: lines that meet at a point they both list meet there, and do not cross.
 */
export function crossingsOf(s: LinesScene): [number, number][] {
  const places = placesOf(s);
  const through = throughOf(s);
  const lines = s.lines ?? [];
  const out: [number, number][] = [];
  lines.forEach((l, k) => {
    if (l.circle) return;
    const [a, b] = endsOf(s, places, k);
    for (let j = k + 1; j < lines.length; j++) {
      if (lines[j]!.circle) continue;
      const [c, d] = endsOf(s, places, j);
      const at = meeting(a, b, c, d);
      if (!at) continue;
      const shared = through[k]!.some(
        (i) => through[j]!.includes(i) && distance(places[i]!, at) < 1e-3,
      );
      if (!shared) out.push([k, j]);
    }
  });
  return out;
}
