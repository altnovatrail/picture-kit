import { isExpression } from "../numbers.ts";
import { int, isObj, list, type Obj, only, type Problems, text } from "../read.ts";
import { colorNames, isColor } from "../style.ts";
import { checkThing } from "../things.ts";
import {
  add,
  decimal,
  div,
  type Equation,
  equation,
  fixedBy,
  isZero,
  less,
  mul,
  neg,
  ofDecimal,
  one,
  type Rat,
  rat,
  ratioBy,
  reduce,
  type Solved,
  same,
  sayRat,
  sub,
  zero,
} from "./exact.ts";

// The reading and the arithmetic of bar models: what a scene of bars says, as equations in the
// values of its parts, and the exact values the facts give them.

/**
 * A label: a number shows a value, "?" asks for one, a text names. "20%" and "3/4" are shares: how
 * much of a whole the part, the brace or the move is, the whole being the bar it is on, or what the
 * label "100%" marks there; "?%" asks for a percent. A name may be a letter of the bar's own
 * unknown, "x", or an expression with one, "2x + 5".
 */
export type BarLabel = number | string;
/**
 * A part of a bar: a run of equal units, or a value of its own. A dashed
 * part is drawn but is not there — given away, used, or still missing —, so
 * it counts in where the bar's ends stand, not in how much the bar holds.
 */
export type BarPart = {
  units?: number;
  label?: BarLabel;
  /** The label of the bar a share is of, when it is another. */
  of?: string;
  color?: string;
  dashed?: boolean;
};
/** A bar; points name its start, the places between its parts and its end, "" for none. */
export type Bar = {
  label?: string;
  thing?: string;
  color?: string;
  offset?: number;
  points?: string[];
  parts: BarPart[];
};
/** An end of a brace or a line: a bar, and a boundary of it — 0 its start, its parts' count its end. */
export type BarEnd = [number, number];
export type Brace = { from: BarEnd; to: BarEnd; label: BarLabel; of?: string; below?: boolean };
export type BarTotal = { bars: number[]; label: BarLabel };
/**
 * The mean of all the bars of a picture, a dashed line down across them with its label at its foot:
 * a number, or "?". Only a picture of two to five bars with no after has one, none of them with an
 * offset or a dashed part, and the facts give a whole mean.
 */
export type BarMean = { label: number | "?" };
export type Panel = { bars: Bar[]; braces?: Brace[]; total?: BarTotal; lines?: BarEnd[][] };
export type Move = { from?: string; to?: string; label: BarLabel };
export type BarsFacts = { values: number[][]; after?: number[][]; moves?: number[] };
/** What the colours that label the bars are said of, an object of the list: one of it to a bar, or many. */
export type ColorsOf = { thing: string; many?: true };
export type BarsScene = Panel & {
  kind: "bars";
  mean?: BarMean;
  after?: Panel;
  moves?: Move[];
  unit?: string;
  colorsOf?: ColorsOf;
  facts: BarsFacts;
};

/** The two pictures of a scene: the one before, or the only one, and the one after. */
export type Which = "bars" | "after";

export const mostBars = 5;
export const mostParts = 8;
/** The most units of a bar, of one part of it or of several. */
export const mostUnits = 20;
export const mostBraces = 6;
export const mostLines = 4;
export const mostMoves = 3;
export const largest = 100000;
const nameMost = 8;

export const isAsk = (l: BarLabel | undefined): l is "?" => l === "?";
/** isAskShare tells the label that asks how many percent of a whole its place is. */
export const isAskShare = (l: BarLabel | undefined): l is "?%" => l === "?%";
const whole = "100%";
const percentMost = 1000;
const bottomMost = 100;

/** shareOf reads a share, "20%" or "3/4", as a fraction; undefined for a label of another sort. */
export function shareOf(l: BarLabel | undefined): Rat | undefined {
  if (typeof l !== "string") return undefined;
  const percent = /^(\d{1,4}(?:\.\d{1,2})?)%$/.exec(l);
  if (percent) return div(ofDecimal(Number(percent[1])), rat(100));
  const [, top, bottom] = /^(\d{1,4})\/(\d{1,3})$/.exec(l) ?? [];
  return bottom === undefined || Number(bottom) === 0 ? undefined : rat(+top!, +bottom);
}

/** shares tells whether a label is a share or asks for one, so that it has a whole. */
const shares = (l: BarLabel | undefined) => isAskShare(l) || shareOf(l) !== undefined;
export const isNumber = (l: BarLabel | undefined): l is number => typeof l === "number";

export function panelOf(s: BarsScene, which: Which): Panel {
  return which === "bars" ? s : s.after!;
}

export function panels(s: BarsScene): Which[] {
  return s.after ? ["bars", "after"] : ["bars"];
}

/** prefix is the path of a picture's members: "" for the first, "after." for the second. */
export const prefix = (which: Which) => (which === "bars" ? "" : "after.");

// --- reading --------------------------------------------------------------------------------

function checkLabel(
  value: unknown,
  path: string,
  problems: Problems,
  names: boolean,
  share = false,
): BarLabel | undefined {
  if (typeof value === "number") {
    if (!Number.isFinite(value) || value <= 0 || value > largest)
      problems.push(`${path}: a value is a number above 0, at most ${largest}`);
    else if (Math.abs(value * 100 - Math.round(value * 100)) > 1e-9)
      problems.push(`${path}: at most 2 decimal places`);
    return value;
  }
  if (typeof value !== "string" || value === "") {
    problems.push(`${path}: must be a number, "?" or ${names ? "a name" : "nothing else"}`);
    return undefined;
  }
  if (value === "?") return value;
  if (share && /^(?:\?%|\d[^%/\n\r\u2028\u2029]*[%/].*)$/.test(value)) {
    checkShare(value, path, problems);
    return value;
  }
  if (!names) {
    problems.push(`${path}: must be a number or "?"`);
    return undefined;
  }
  if (/^[\d.,£$]/.test(value) && !isExpression(value))
    problems.push(`${path}: write a value as a number, as 12, not as text`);
  text(value, path, problems, nameMost);
  return value;
}

function checkShare(value: string, path: string, problems: Problems): void {
  if (isAskShare(value)) return;
  const share = shareOf(value);
  const [, bottom = "1"] = value.split("/");
  if (share === undefined || isZero(share) || Number(bottom) > bottomMost)
    problems.push(
      `${path}: a share is a percent with at most 2 decimal places, as "20%", or a fraction, as "3/4", its bottom at most ${bottomMost}`,
    );
  else if (less(rat(percentMost, 100), share))
    problems.push(`${path}: a share is at most ${percentMost}% of its whole`);
}

/** checkOf reads the bar a share is of: another bar of the same picture, by its label. */
function checkOf(member: Obj, path: string, problems: Problems, own: Bar | undefined): void {
  if (member.of === undefined) return;
  text(member.of, `${path}.of`, problems, nameMost);
  if (!shares(member.label as BarLabel))
    problems.push(`${path}.of: says which bar a share is of; give a label as "20%" or "3/4"`);
  else if (own?.label === member.of)
    problems.push(`${path}.of: is the bar the share is on; leave it out`);
}

function checkEnd(value: unknown, path: string, problems: Problems, p: Panel): BarEnd | undefined {
  if (!Array.isArray(value) || value.length !== 2) {
    problems.push(`${path}: must be [bar, boundary], as [1, 0] for the start of bars[1]`);
    return undefined;
  }
  const before = problems.length;
  const b = int(value[0], `${path}[0]`, problems, 0, p.bars.length - 1);
  if (problems.length > before) return undefined;
  const k = int(value[1], `${path}[1]`, problems, 0, p.bars[b]!.parts.length);
  return problems.length > before ? undefined : [b, k];
}

function checkBar(value: unknown, path: string, problems: Problems): Bar | undefined {
  if (!isObj(value)) {
    problems.push(`${path}: must be a bar, as {"label": "Ann", "parts": [{"units": 3}]}`);
    return undefined;
  }
  only(value, ["label", "thing", "color", "offset", "points", "parts"], path, problems);
  const before = problems.length;
  if (value.label !== undefined) text(value.label, `${path}.label`, problems, nameMost);
  if (value.thing !== undefined) {
    if (typeof value.thing !== "string")
      problems.push(`${path}.thing: must be an object id, as "fruit.apple"`);
    else checkThing(value.thing, `${path}.thing`, problems);
  }
  if (value.color !== undefined && !isColor(value.color))
    problems.push(`${path}.color: must be a colour: ${colorNames.join(", ")}`);
  if (value.offset !== undefined) checkLabel(value.offset, `${path}.offset`, problems, false);
  if (value.offset === "?") problems.push(`${path}.offset: must be a number`);
  const parts = list(value.parts, `${path}.parts`, problems, 1, mostParts);
  if (value.points !== undefined) {
    const n = parts.length + 1;
    list(value.points, `${path}.points`, problems, n, n).forEach((p, k) => {
      if (p !== "") text(p, `${path}.points[${k}]`, problems, 2);
    });
  }
  if (parts.length > 0 && parts.every((p) => isObj(p) && p.dashed === true))
    problems.push(`${path}.parts: at least one part must not be dashed`);
  let units = 0;
  parts.forEach((part, j) => {
    const at = `${path}.parts[${j}]`;
    if (!isObj(part)) {
      problems.push(`${at}: must be a part, as {"units": 2} or {"label": 15}`);
      return;
    }
    only(part, ["units", "label", "of", "color", "dashed"], at, problems);
    if (part.units !== undefined) units += int(part.units, `${at}.units`, problems, 1, mostUnits);
    if (typeof part.units === "number" && part.units > 1 && part.label !== undefined)
      problems.push(
        `${at}.label: a part of ${part.units} units shows its value on a brace over it, not inside`,
      );
    if (part.label !== undefined) checkLabel(part.label, `${at}.label`, problems, true, true);
    checkOf(part, at, problems, value as Bar);
    if (part.color !== undefined && !isColor(part.color))
      problems.push(`${at}.color: must be a colour: ${colorNames.join(", ")}`);
    if (part.dashed !== undefined && typeof part.dashed !== "boolean")
      problems.push(`${at}.dashed: must be true or false`);
  });
  if (units > mostUnits)
    problems.push(`${path}.parts: hold ${units} units; at most ${mostUnits} in a bar`);
  return problems.length > before ? undefined : (value as Bar);
}

/** checkPanel reads one picture's bars, braces, total and lines, each problem under its prefix. */
export function checkPanel(value: Obj, at: string, problems: Problems): Panel | undefined {
  const before = problems.length;
  const bars = list(value.bars, `${at}bars`, problems, 1, mostBars).map((b, i) =>
    checkBar(b, `${at}bars[${i}]`, problems),
  );
  if (problems.length > before) return undefined;
  const p = { ...value, bars } as Panel;
  if (value.braces !== undefined)
    list(value.braces, `${at}braces`, problems, 1, mostBraces).forEach((b, i) => {
      const path = `${at}braces[${i}]`;
      if (!isObj(b)) {
        problems.push(`${path}: must be a brace, as {"from": [0, 0], "to": [0, 2], "label": 30}`);
        return;
      }
      only(b, ["from", "to", "label", "of", "below"], path, problems);
      const from = checkEnd(b.from, `${path}.from`, problems, p);
      const to = checkEnd(b.to, `${path}.to`, problems, p);
      checkLabel(b.label, `${path}.label`, problems, true, true);
      if (!from || !to) return;
      const one = from[0] === to[0];
      checkOf(b, path, problems, one ? p.bars[from[0]] : undefined);
      if (!one && b.of === undefined && shares(b.label as BarLabel))
        problems.push(`${path}.of: a share between two bars says which bar it is of, by its label`);
      if (b.below !== undefined && typeof b.below !== "boolean")
        problems.push(`${path}.below: must be true or false`);
    });
  if (value.total !== undefined) {
    const t = value.total;
    if (!isObj(t)) problems.push(`${at}total: must be {"bars": [0, 1], "label": 120}`);
    else {
      only(t, ["bars", "label"], `${at}total`, problems);
      const listed = list(t.bars, `${at}total.bars`, problems, 2, mostBars);
      listed.forEach((b, i) => {
        int(b, `${at}total.bars[${i}]`, problems, 0, bars.length - 1);
      });
      if (listed.length >= 2 && listed.some((b, i) => i > 0 && b !== (listed[i - 1] as number) + 1))
        problems.push(`${at}total.bars: must be bars next to each other, in order, as [0, 1, 2]`);
      checkLabel(t.label, `${at}total.label`, problems, false);
    }
  }
  if (value.lines !== undefined)
    list(value.lines, `${at}lines`, problems, 1, mostLines).forEach((line, i) => {
      const path = `${at}lines[${i}]`;
      const ends = list(line, path, problems, 2, mostBars);
      const read = ends.map((e, k) => checkEnd(e, `${path}[${k}]`, problems, p));
      const rows = new Set(read.flatMap((e) => (e ? [e[0]] : [])));
      if (read.every((e) => e !== undefined) && rows.size !== read.length)
        problems.push(`${path}: each end must be on a bar of its own`);
    });
  if (problems.length === before) checkWholes(p, at, problems);
  return problems.length > before ? undefined : p;
}

/** checkWholes holds the bars that shares name, and the one whole that "100%" marks on a bar. */
function checkWholes(p: Panel, at: string, problems: Problems): void {
  const named = (of: string | undefined, path: string) => {
    if (of !== undefined && barNamed(p, of) < 0)
      problems.push(`${path}.of: no bar of the picture is labelled ${of}`);
  };
  p.bars.forEach((bar, i) => {
    bar.parts.forEach((part, j) => {
      named(part.of, `${at}bars[${i}].parts[${j}]`);
    });
    if (marksOf(p, i).length > 1)
      problems.push(`${at}bars[${i}]: two labels "100%" mark a whole on it; keep one`);
  });
  p.braces?.forEach((b, k) => {
    named(b.of, `${at}braces[${k}]`);
  });
}

/** checkFacts reads the facts: one value for each part, in order, and one for each move. */
export function checkFacts(s: Obj, problems: Problems): BarsFacts | undefined {
  const f = s.facts;
  if (!isObj(f)) {
    problems.push(
      'facts: must hold the value of every part, bar by bar, as {"values": [[12, 12, 12], [20]]}',
    );
    return undefined;
  }
  only(f, ["values", "after", "moves"], "facts", problems);
  const before = problems.length;
  const read = (key: "values" | "after", bars: Bar[]) => {
    const rows = list(f[key], `facts.${key}`, problems, bars.length, bars.length);
    rows.forEach((row, i) => {
      const n = bars[i]?.parts.length ?? 0;
      list(row, `facts.${key}[${i}]`, problems, n, n).forEach((v, j) => {
        checkLabel(v, `facts.${key}[${i}][${j}]`, problems, false);
        if (v === "?") problems.push(`facts.${key}[${i}][${j}]: must be a number`);
      });
    });
  };
  read("values", (s as BarsScene).bars);
  if (s.after !== undefined) read("after", (s as BarsScene).after!.bars);
  else if (f.after !== undefined) problems.push("facts.after: there is no picture after");
  const moves = (s as BarsScene).moves ?? [];
  if (moves.length > 0) {
    list(f.moves, "facts.moves", problems, moves.length, moves.length).forEach((v, k) => {
      checkLabel(v, `facts.moves[${k}]`, problems, false);
      if (v === "?") problems.push(`facts.moves[${k}]: must be a number`);
    });
  } else if (f.moves !== undefined) problems.push("facts.moves: there are no moves");
  return problems.length > before ? undefined : (f as BarsFacts);
}

/** checkMean reads the line at the mean of all the bars, whose picture shows them whole, side by side. */
export function checkMean(s: BarsScene, problems: Problems): void {
  const mean: unknown = s.mean;
  if (mean === undefined) return;
  if (!isObj(mean)) {
    problems.push('mean: must be the line at the mean of the bars, as {"label": 16}');
    return;
  }
  only(mean, ["label"], "mean", problems);
  checkLabel(mean.label, "mean.label", problems, false);
  if (s.after) problems.push("mean: only a picture with no after has a line at its mean");
  if (s.bars.length < 2) problems.push("mean: is of two bars or more");
  s.bars.forEach((bar, i) => {
    if (bar.offset !== undefined)
      problems.push(`bars[${i}].offset: every bar starts at the left where the mean is drawn`);
    if (bar.parts.some((part) => part.dashed))
      problems.push(`bars[${i}].parts: none is dashed where the mean is drawn`);
  });
}

/** checkColorsOf reads what the colours that label the bars are said of. */
export function checkColorsOf(s: Obj, problems: Problems): void {
  const of = s.colorsOf;
  if (of === undefined) return;
  if (!isObj(of)) {
    problems.push('colorsOf: must be what the colours are of, as {"thing": "thing.bulb"}');
    return;
  }
  only(of, ["thing", "many"], "colorsOf", problems);
  if (typeof of.thing !== "string")
    problems.push('colorsOf.thing: must be an object id, as "thing.bulb"');
  else checkThing(of.thing, "colorsOf.thing", problems);
  if (of.many !== undefined && of.many !== true)
    problems.push("colorsOf.many: must be true, or left out");
}

/** checkNames holds the labels of the bars: each its own in a picture, and every bar after named as a bar before. */
export function checkNames(s: BarsScene, problems: Problems): void {
  for (const w of panels(s)) {
    const seen = new Set<string>();
    panelOf(s, w).bars.forEach((bar, i) => {
      if (bar.label === undefined) return;
      if (seen.has(bar.label))
        problems.push(`${prefix(w)}bars[${i}].label: names another bar of the picture too`);
      seen.add(bar.label);
    });
  }
  s.after?.bars.forEach((bar, i) => {
    if (barNamed(s, bar.label) < 0)
      problems.push(
        `after.bars[${i}].label: must be the label of a bar before; the picture after shows the same bars once the moves are made`,
      );
  });
}

/** checkMoves reads the moves between the pictures: each from a bar or to one, named by label. */
export function checkMoves(s: BarsScene, problems: Problems): void {
  if (s.moves === undefined) return;
  if (!s.after) problems.push("moves: are what happens between two pictures; draw after");
  const names = s.bars.map((b) => b.label);
  list(s.moves, "moves", problems, 1, mostMoves).forEach((m, k) => {
    const path = `moves[${k}]`;
    if (!isObj(m)) {
      problems.push(`${path}: must be a move, as {"from": "Ann", "to": "Ben", "label": 12}`);
      return;
    }
    only(m, ["from", "to", "label"], path, problems);
    if (m.from === undefined && m.to === undefined)
      problems.push(`${path}: give from, to or both, the bars it takes from and gives to`);
    for (const key of ["from", "to"] as const)
      if (m[key] !== undefined && !names.includes(m[key] as string))
        problems.push(`${path}.${key}: no bar before is labelled ${String(m[key])}`);
    if (m.from !== undefined && m.from === m.to)
      problems.push(`${path}.to: is the bar it comes from`);
    checkLabel(m.label, `${path}.label`, problems, false, true);
  });
}

// --- the arithmetic ---------------------------------------------------------------------------

/** The name of the unknown value of a part, of a picture's unit, of a bar's start, of a move. */
const partName = (w: Which, i: number, j: number) => `${w}:${i}:${j}`;
const unitName = (w: Which) => `${w}:unit`;
const startName = (w: Which, i: number) => `${w}:${i}:start`;
const moveName = (k: number) => `move:${k}`;

type Terms = [string, Rat][];

/** partTerms is a part's value: so many units, or a value of its own. */
export function partTerms(w: Which, bar: Bar, i: number, j: number): Terms {
  const part = bar.parts[j]!;
  return part.units !== undefined ? [[unitName(w), rat(part.units)]] : [[partName(w, i, j), one]];
}

/** startTerms is where a bar starts: at the left edge, 0, or, shifted, where the picture does not say. */
function startTerms(w: Which, bar: Bar, i: number): Terms {
  return bar.offset === undefined ? [] : [[startName(w, i), one]];
}

/** endTerms is where boundary k of bar i stands, from the left edge. */
export function endTerms(s: BarsScene, w: Which, [i, k]: BarEnd): Terms {
  const bar = panelOf(s, w).bars[i]!;
  const out = startTerms(w, bar, i);
  for (let j = 0; j < k; j++) out.push(...partTerms(w, bar, i, j));
  return out;
}

/** lengthTerms is how much a bar holds: its parts together, but for the dashed ones. */
export function lengthTerms(s: BarsScene, w: Which, i: number): Terms {
  const bar = panelOf(s, w).bars[i]!;
  return bar.parts.flatMap((part, j) => (part.dashed ? [] : partTerms(w, bar, i, j)));
}

export const minus = (terms: Terms): Terms => terms.map(([k, c]) => [k, neg(c)]);

/** braceTerms is the length a brace spans, from its from to its to. */
export const braceTerms = (s: BarsScene, w: Which, b: Brace): Terms => [
  ...endTerms(s, w, b.to),
  ...minus(endTerms(s, w, b.from)),
];

export function totalTerms(s: BarsScene, w: Which, t: BarTotal): Terms {
  return t.bars.flatMap((i) => lengthTerms(s, w, i));
}

/** meanTerms is the mean of a picture's bars: all they hold together, shared out evenly. */
export function meanTerms(s: BarsScene): Terms {
  const all = s.bars.flatMap((_, i) => lengthTerms(s, "bars", i));
  return all.map(([k, c]) => [k, mul(c, rat(1, s.bars.length))]);
}

export const moveTerms = (k: number): Terms => [[moveName(k), one]];

/** The bar of a picture with a label, its index, or -1. */
export function barNamed(p: Panel, name: string | undefined): number {
  return p.bars.findIndex((b) => b.label !== undefined && b.label === name);
}

/** marksOf are the runs of a bar that a label "100%" marks as the whole of the shares on it. */
function marksOf(p: Panel, i: number): [number, number][] {
  const parts = p.bars[i]!.parts.flatMap((part, j): [number, number][] =>
    part.label === whole && part.of === undefined ? [[j, j + 1]] : [],
  );
  const braces = (p.braces ?? []).flatMap((b): [number, number][] =>
    b.label === whole && b.of === undefined && b.from[0] === i ? [[b.from[1], b.to[1]]] : [],
  );
  return [...parts, ...braces];
}

/**
 * wholeTerms is what a share on a bar is a share of: all that the bar of holds, else the run that
 * "100%" marks on its own bar, else that bar from its start to its end, dashed parts with it.
 */
function wholeTerms(s: BarsScene, w: Which, i: number, of: string | undefined): Terms {
  const p = panelOf(s, w);
  if (of !== undefined) return lengthTerms(s, w, barNamed(p, of));
  const [from, to] = marksOf(p, i)[0] ?? [0, p.bars[i]!.parts.length];
  return braceTerms(s, w, { from: [i, from], to: [i, to], label: whole });
}

/** moveWhole is what a move's share is a share of: the bar before that it leaves, else the one it reaches. */
function moveWhole(s: BarsScene, m: Move): Terms {
  return lengthTerms(s, "bars", barNamed(s, m.from ?? m.to));
}

/** Said is an equation of the picture: its path, and, when a share says it, its place and the whole it is of. */
export type Said = { path: string; eq: Equation; share?: { terms: Terms; whole: Terms } };

/** labelled is what a label says of its place: a value, or a share of a whole; nothing for a name. */
function labelled(
  path: string,
  label: BarLabel | undefined,
  terms: Terms,
  wholeOf: () => Terms,
): Said[] {
  if (isNumber(label)) return [{ path, eq: equation(terms, ofDecimal(label)) }];
  const share = shareOf(label);
  if (share === undefined) return [];
  const of = wholeOf();
  const eq = equation(
    [...terms, ...of.map(([k, c]): [string, Rat] => [k, neg(mul(c, share))])],
    zero,
  );
  // "100%" on the whole it marks says nothing: it is the whole.
  return eq.terms.size === 0 ? [] : [{ path, eq, share: { terms, whole: of } }];
}

/**
 * equationsOf lists what the picture says, each equation with the path of
 * the member that says it: a number or a share on a part or a brace, a number on the total or at
 * the mean; a line
 * that shows two ends in line; a move's amount; and each bar after, as long
 * as the same bar before less what it gave and with what it got.
 */
export function equationsOf(s: BarsScene): Said[] {
  const out: Said[] = [];
  for (const w of panels(s)) {
    const p = panelOf(s, w);
    const at = prefix(w);
    p.bars.forEach((bar, i) => {
      bar.parts.forEach((part, j) => {
        const path = `${at}bars[${i}].parts[${j}]`;
        const terms = partTerms(w, bar, i, j);
        out.push(...labelled(path, part.label, terms, () => wholeTerms(s, w, i, part.of)));
      });
    });
    p.braces?.forEach((b, k) => {
      const of = () => wholeTerms(s, w, b.from[0], b.of);
      out.push(...labelled(`${at}braces[${k}]`, b.label, braceTerms(s, w, b), of));
    });
    if (p.total && isNumber(p.total.label))
      out.push({
        path: `${at}total`,
        eq: equation(totalTerms(s, w, p.total), ofDecimal(p.total.label)),
      });
    p.lines?.forEach((line, k) => {
      const first = endTerms(s, w, line[0]!);
      for (const end of line.slice(1))
        out.push({
          path: `${at}lines[${k}]`,
          eq: equation([...first, ...minus(endTerms(s, w, end))], zero),
        });
    });
  }
  if (s.mean && isNumber(s.mean.label))
    out.push({ path: "mean", eq: equation(meanTerms(s), ofDecimal(s.mean.label)) });
  s.moves?.forEach((m, k) => {
    out.push(...labelled(`moves[${k}]`, m.label, moveTerms(k), () => moveWhole(s, m)));
  });
  s.after?.bars.forEach((bar, i) => {
    const was = barNamed(s, bar.label);
    const terms: Terms = [...lengthTerms(s, "after", i), ...minus(lengthTerms(s, "bars", was))];
    s.moves?.forEach((m, k) => {
      if (m.from === bar.label) terms.push(...moveTerms(k));
      if (m.to === bar.label) terms.push(...minus(moveTerms(k)));
    });
    out.push({ path: `after.bars[${i}]`, eq: equation(terms, zero) });
  });
  return out;
}

/** solvedOf brings what a picture says to reduced form. */
export function solvedOf(s: BarsScene): Solved {
  const eqs = equationsOf(s).map((e) => e.eq);
  const names = [...new Set(eqs.flatMap((e) => [...e.terms.keys()]))];
  return reduce(eqs, names);
}

/**
 * The place a scene asks with "?", its path, and the sum of unknowns it stands for; with "?%", also
 * the whole that its percent is of.
 */
export type Asked = { path: string; terms: Terms; whole?: Terms };

function askedAt(
  path: string,
  label: BarLabel | undefined,
  terms: Terms,
  of: () => Terms,
): Asked[] {
  if (isAsk(label)) return [{ path, terms }];
  return isAskShare(label) ? [{ path, terms, whole: of() }] : [];
}

/** askedOf finds every "?" of a scene. */
export function askedOf(s: BarsScene): Asked[] {
  const out: Asked[] = [];
  for (const w of panels(s)) {
    const p = panelOf(s, w);
    const at = prefix(w);
    p.bars.forEach((bar, i) => {
      bar.parts.forEach((part, j) => {
        const path = `${at}bars[${i}].parts[${j}]`;
        const terms = partTerms(w, bar, i, j);
        out.push(...askedAt(path, part.label, terms, () => wholeTerms(s, w, i, part.of)));
      });
    });
    p.braces?.forEach((b, k) => {
      const of = () => wholeTerms(s, w, b.from[0], b.of);
      out.push(...askedAt(`${at}braces[${k}]`, b.label, braceTerms(s, w, b), of));
    });
    if (p.total && isAsk(p.total.label))
      out.push({ path: `${at}total`, terms: totalTerms(s, w, p.total) });
  }
  if (isAsk(s.mean?.label)) out.push({ path: "mean", terms: meanTerms(s) });
  s.moves?.forEach((m, k) => {
    out.push(...askedAt(`moves[${k}]`, m.label, moveTerms(k), () => moveWhole(s, m)));
  });
  return out;
}

/** fixedAsk is what reduced equations fix of a "?": its value, or of a "?%", the percent. */
export function fixedAsk(
  solved: Solved,
  { terms, whole: of }: Omit<Asked, "path">,
): Rat | undefined {
  if (of === undefined) return fixedBy(solved, terms);
  const ratio = ratioBy(solved, terms, of);
  return ratio && mul(ratio, rat(100));
}

/** determined is what the picture fixes of a "?": a fraction, or undefined when it leaves it open. */
export function determined(s: BarsScene, asked: Asked): Rat | undefined {
  return fixedAsk(solvedOf(s), asked);
}

// --- the facts --------------------------------------------------------------------------------

/** The exact values the facts give every unknown: parts, units, starts and moves. */
export function factValues(s: BarsScene): Map<string, Rat> {
  const out = new Map<string, Rat>();
  for (const w of panels(s)) {
    const p = panelOf(s, w);
    const values = w === "bars" ? s.facts.values : s.facts.after!;
    p.bars.forEach((bar, i) => {
      if (bar.offset !== undefined) out.set(startName(w, i), ofDecimal(bar.offset));
      bar.parts.forEach((part, j) => {
        const v = ofDecimal(values[i]![j]!);
        if (part.units === undefined) out.set(partName(w, i, j), v);
        else if (!out.has(unitName(w))) out.set(unitName(w), mul(v, rat(1, part.units)));
      });
    });
  }
  s.moves?.forEach((_, k) => {
    out.set(moveName(k), ofDecimal(s.facts.moves![k]!));
  });
  return out;
}

/** evaluate is the value of a sum of unknowns by the facts. */
export function evaluate(values: Map<string, Rat>, terms: Terms): Rat {
  return terms.reduce((sum, [k, c]) => add(sum, mul(c, values.get(k) ?? zero)), zero);
}

/**
 * factProblems holds the facts to the picture: every part of units worth so
 * many of one unit, every number shown its value by the facts, every brace
 * from left to right, every line's ends in line, and each bar after the bar
 * before less what it gives and with what it gets.
 */
export function factProblems(s: BarsScene, problems: Problems): void {
  const values = factValues(s);
  for (const w of panels(s)) {
    const p = panelOf(s, w);
    const key = w === "bars" ? "values" : "after";
    const facts = w === "bars" ? s.facts.values : s.facts.after!;
    const unit = values.get(unitName(w));
    if (unit !== undefined) {
      p.bars.forEach((bar, i) => {
        bar.parts.forEach((part, j) => {
          if (part.units === undefined) return;
          const want = mul(unit, rat(part.units));
          const v = ofDecimal(facts[i]![j]!);
          if (!same(v, want))
            problems.push(
              `facts.${key}[${i}][${j}]: ${part.units} units are worth ${say(want)}, as the first part of units makes one unit ${say(unit)}; not ${say(v)}`,
            );
        });
      });
      if (!decimal(unit, 2))
        problems.push(
          `facts.${key}: one unit comes out ${say(unit)}; make it a number with at most 2 decimal places`,
        );
    }
    p.braces?.forEach((b, k) => {
      if (!less(evaluate(values, endTerms(s, w, b.from)), evaluate(values, endTerms(s, w, b.to))))
        problems.push(
          `${prefix(w)}braces[${k}].to: must stand to the right of from; a brace spans from left to right`,
        );
    });
  }
  if (s.mean) {
    const mean = evaluate(values, meanTerms(s));
    if (!decimal(mean, 0))
      problems.push(`facts.values: the mean of the bars comes to ${say(mean)}, which is not whole`);
  }
  for (const e of equationsOf(s)) {
    const terms = [...e.eq.terms];
    const off = sub(evaluate(values, terms), e.eq.value);
    if (isZero(off)) continue;
    if (e.path.startsWith("after.bars")) {
      const i = Number(/\d+/.exec(e.path)![0]);
      const after = evaluate(values, lengthTerms(s, "after", i));
      problems.push(
        `${e.path}: the facts make it ${say(after)}, but the same bar before, less what it gives and with what it gets, is ${say(sub(after, off))}`,
      );
    } else if (e.path.includes("lines"))
      problems.push(`${e.path}: the facts do not put these ends in line`);
    else if (e.share) {
      const all = evaluate(values, e.share.whole);
      const got = evaluate(values, e.share.terms);
      problems.push(
        `${e.path}.label: the facts make it ${say(got)} of a whole of ${say(all)}, another share; a share is of its own bar, or of what "100%" marks on it, unless of names another bar`,
      );
    } else
      problems.push(
        `${e.path}.label: the facts make it ${say(evaluate(values, terms))}, not ${say(e.eq.value)}`,
      );
  }
}

/** say writes an exact value for a problem: a whole number or a decimal, else a fraction. */
export function say(v: Rat): string {
  return decimal(v, 2) ? String(Number((v.n * 100n) / v.d) / 100) : sayRat(v);
}

/** meanOf is the mean of the bars by the facts, a number, for drawing. */
export function meanOf(s: BarsScene): number {
  const v = evaluate(factValues(s), meanTerms(s));
  return Number(v.n) / Number(v.d);
}

/** endOf is where an end stands by the facts, a number, for drawing. */
export function endOf(s: BarsScene, w: Which, end: BarEnd): number {
  const v = evaluate(factValues(s), endTerms(s, w, end));
  return Number(v.n) / Number(v.d);
}
