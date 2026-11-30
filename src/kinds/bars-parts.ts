import { int, isObj, list, type Obj, only, type Problems, text } from "../read.ts";
import { colorNames, isColor } from "../style.ts";
import { checkThing } from "../things.ts";
import {
  add,
  decimal,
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
  reduce,
  type Solved,
  same,
  sayRat,
  sub,
  zero,
} from "./exact.ts";

// The reading and the arithmetic of bar models: what a scene of bars says, as equations in the
// values of its parts, and the exact values the facts give them.

/** A label: a number shows a value, "?" asks for one, a text names. */
export type BarLabel = number | string;
/**
 * A part of a bar: a run of equal units, or a value of its own. A dashed
 * part is drawn but is not there — given away, used, or still missing —, so
 * it counts in where the bar's ends stand, not in how much the bar holds.
 */
export type BarPart = { units?: number; label?: BarLabel; color?: string; dashed?: boolean };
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
export type Brace = { from: BarEnd; to: BarEnd; label: BarLabel; below?: boolean };
export type BarTotal = { bars: number[]; label: BarLabel };
export type Panel = { bars: Bar[]; braces?: Brace[]; total?: BarTotal; lines?: BarEnd[][] };
export type Move = { from?: string; to?: string; label: BarLabel };
export type BarsFacts = { values: number[][]; after?: number[][]; moves?: number[] };
export type BarsScene = Panel & {
  kind: "bars";
  after?: Panel;
  moves?: Move[];
  unit?: string;
  facts: BarsFacts;
};

/** The two pictures of a scene: the one before, or the only one, and the one after. */
export type Which = "bars" | "after";

export const mostBars = 5;
export const mostParts = 8;
export const mostUnits = 12;
export const mostBraces = 6;
export const mostLines = 4;
export const mostMoves = 3;
export const largest = 100000;
const nameMost = 8;

export const isAsk = (l: BarLabel | undefined): l is "?" => l === "?";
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
  if (!names) {
    problems.push(`${path}: must be a number or "?"`);
    return undefined;
  }
  if (/^[\d.,£$]/.test(value))
    problems.push(`${path}: write a value as a number, as 12, not as text`);
  text(value, path, problems, nameMost);
  return value;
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
    only(part, ["units", "label", "color", "dashed"], at, problems);
    if (part.units !== undefined) units += int(part.units, `${at}.units`, problems, 1, mostUnits);
    if (typeof part.units === "number" && part.units > 1 && part.label !== undefined)
      problems.push(
        `${at}.label: a part of ${part.units} units shows its value on a brace over it, not inside`,
      );
    if (part.label !== undefined) checkLabel(part.label, `${at}.label`, problems, true);
    if (part.color !== undefined && !isColor(part.color))
      problems.push(`${at}.color: must be a colour: ${colorNames.join(", ")}`);
    if (part.dashed !== undefined && typeof part.dashed !== "boolean")
      problems.push(`${at}.dashed: must be true or false`);
  });
  if (units > 20) problems.push(`${path}.parts: hold ${units} units; at most 20 in a bar`);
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
      only(b, ["from", "to", "label", "below"], path, problems);
      checkEnd(b.from, `${path}.from`, problems, p);
      checkEnd(b.to, `${path}.to`, problems, p);
      checkLabel(b.label, `${path}.label`, problems, true);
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
  return problems.length > before ? undefined : p;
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
    checkLabel(m.label, `${path}.label`, problems, false);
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

export const moveTerms = (k: number): Terms => [[moveName(k), one]];

/** The bar of a picture with a label, its index, or -1. */
export function barNamed(p: Panel, name: string | undefined): number {
  return p.bars.findIndex((b) => b.label !== undefined && b.label === name);
}

/**
 * equationsOf lists what the picture says, each equation with the path of
 * the member that says it: a number on a part, a brace or the total; a line
 * that shows two ends in line; a move's amount; and each bar after, as long
 * as the same bar before less what it gave and with what it got.
 */
export function equationsOf(s: BarsScene): { path: string; eq: Equation }[] {
  const out: { path: string; eq: Equation }[] = [];
  for (const w of panels(s)) {
    const p = panelOf(s, w);
    const at = prefix(w);
    p.bars.forEach((bar, i) => {
      bar.parts.forEach((part, j) => {
        if (isNumber(part.label))
          out.push({
            path: `${at}bars[${i}].parts[${j}]`,
            eq: equation(partTerms(w, bar, i, j), ofDecimal(part.label)),
          });
      });
    });
    p.braces?.forEach((b, k) => {
      if (isNumber(b.label))
        out.push({
          path: `${at}braces[${k}]`,
          eq: equation(braceTerms(s, w, b), ofDecimal(b.label)),
        });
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
  s.moves?.forEach((m, k) => {
    if (isNumber(m.label))
      out.push({ path: `moves[${k}]`, eq: equation(moveTerms(k), ofDecimal(m.label)) });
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

/** The place a scene asks with "?", its path, and the sum of unknowns it stands for. */
export type Asked = { path: string; terms: Terms };

/** askedOf finds every "?" of a scene. */
export function askedOf(s: BarsScene): Asked[] {
  const out: Asked[] = [];
  for (const w of panels(s)) {
    const p = panelOf(s, w);
    const at = prefix(w);
    p.bars.forEach((bar, i) => {
      bar.parts.forEach((part, j) => {
        if (isAsk(part.label))
          out.push({ path: `${at}bars[${i}].parts[${j}]`, terms: partTerms(w, bar, i, j) });
      });
    });
    p.braces?.forEach((b, k) => {
      if (isAsk(b.label)) out.push({ path: `${at}braces[${k}]`, terms: braceTerms(s, w, b) });
    });
    if (p.total && isAsk(p.total.label))
      out.push({ path: `${at}total`, terms: totalTerms(s, w, p.total) });
  }
  s.moves?.forEach((m, k) => {
    if (isAsk(m.label)) out.push({ path: `moves[${k}]`, terms: moveTerms(k) });
  });
  return out;
}

/** determined is what the picture fixes of a sum of unknowns: a fraction, or undefined when it leaves it open. */
export function determined(s: BarsScene, terms: Terms): Rat | undefined {
  return fixedBy(solvedOf(s), terms);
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
    else
      problems.push(
        `${e.path}.label: the facts make it ${say(evaluate(values, terms))}, not ${say(e.eq.value)}`,
      );
  }
}

/** say writes an exact value for a problem: a whole number or a decimal, else a fraction. */
export function say(v: Rat): string {
  return decimal(v, 2) ? String(Number((v.n * 100n) / v.d) / 100) : sayRat(v);
}

/** endOf is where an end stands by the facts, a number, for drawing. */
export function endOf(s: BarsScene, w: Which, end: BarEnd): number {
  const v = evaluate(factValues(s), endTerms(s, w, end));
  return Number(v.n) / Number(v.d);
}
