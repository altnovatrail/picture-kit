import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, phoneLooks, type Tongue } from "../lang.ts";
import { listNumbers } from "../numbers.ts";
import type { Pen } from "../pen.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems, text } from "../read.ts";
import { colorsRu, counted, listRu, noun, ofPlaceRu, ordinalRu } from "../ru.ts";
import { type ColorName, colorNames, colors, ink, isColor } from "../style.ts";
import { n } from "../svg.ts";
import { checkThing, drawThing, roomyWidth, type Thing, wordOf } from "../things.ts";
import { article, capital, listOf } from "../words.ts";
import { arc, arcHeight, arrowHead, ordinal, tag } from "./line.ts";
import {
  compare,
  decimalOf,
  drawNum,
  type Num,
  numBox,
  piecesOf,
  readNum,
  sayNum,
  type Writing,
  writings,
} from "./numberline-parts.ts";
import { frac, minus, over, plus, times } from "./round.ts";

/**
 * Numberline: a number line, going on both ways, with equally spaced ticks
 * from the number `from` by `step` — whole numbers, decimals, fractions or
 * negative numbers, all exact. Under each tick `numbers` lists stands its
 * number, written as a decimal, a fraction or a mixed number by `write`,
 * every tick's when the scene lists none; long ticks stand at the multiples
 * of `long`. Points stand on ticks: a dot or a thing, with a letter above;
 * "?" under a point's tick asks its number. Jumps arc from a tick to
 * another, above the line or below, each marked with the change it makes —
 * "+3/4", "−2" —, "?" or nothing. The words name every tick by its place
 * from the left and say the numbers written, the points and the jumps; the
 * number at a tick with no number written is never said, since a task asks
 * it, and the places of the ticks are said because the picture shows them. On a phone's sheet the line
 * is drawn shorter, its numbers as large as their room lets them be.
 */
export const jumpWritings = ["change", "ask", "none"] as const;
export type JumpWriting = (typeof jumpWritings)[number];
export const sides = ["above", "below"] as const;
export type Side = (typeof sides)[number];

export type NumberlinePoint = {
  at: string;
  label?: string;
  thing?: Thing;
  color?: ColorName;
  ask?: true;
};
export type NumberlineJump = { from: string; to: string; write?: JumpWriting; side?: Side };
export type NumberlineScene = {
  kind: "numberline";
  from: string;
  step: string;
  ticks: number;
  numbers?: string[];
  write?: Writing;
  long?: string;
  points?: NumberlinePoint[];
  jumps?: NumberlineJump[];
};

const mostTicks = 31;
const mostPoints = 8;
const mostJumps = 10;
const labelMost = 3;
/**
 * Look is what a line is drawn at: the longest it may be between its first and its last tick, and the
 * size of its numbers; the jumps' marks are a little smaller and the letters of points a little larger.
 */
type Look = { span: number; size: number };
const wideLook: Look = { span: 552, size: 17 };
const widestGap = 76;
/** How far the line goes on past its first and its last tick, an arrow at each end. */
const past = 30;
const thingSize = 34;

// --- the line's numbers ---------------------------------------------------------------------

/** startOf, stepOf: the number at the first tick and the gap between two ticks. */
export function startOf(s: NumberlineScene): Num {
  return readNum(s.from)!;
}

export function stepOf(s: NumberlineScene): Num {
  return readNum(s.step)!;
}

/** valueAt is the number at a tick, the first tick 0. */
export function valueAt(s: NumberlineScene, tick: number): Num {
  return plus(startOf(s), times(stepOf(s), frac(tick)));
}

/** tickOf is the tick a number stands at, from 0, or -1 when no tick has it. */
export function tickOf(s: NumberlineScene, v: Num): number {
  const k = over(minus(v, startOf(s)), stepOf(s));
  return k.q === 1 && k.p >= 0 && k.p < s.ticks ? k.p : -1;
}

/** writingOf is how the line writes a number that is not whole: as the scene says, or as its step is written. */
export function writingOf(s: NumberlineScene): Writing {
  if (s.write) return s.write;
  return s.step.includes(".") || s.from.includes(".") ? "decimal" : "mixed";
}

/** numberedTicks are the ticks whose numbers are written, from the left. */
export function numberedTicks(s: NumberlineScene): number[] {
  const asked = new Set(
    (s.points ?? []).filter((p) => p.ask).map((p) => tickOf(s, readNum(p.at)!)),
  );
  const all = Array.from({ length: s.ticks }, (_, i) => i);
  const listed = s.numbers
    ? s.numbers.map((v) => tickOf(s, readNum(v)!)).sort((a, b) => a - b)
    : all;
  return listed.filter((t) => !asked.has(t));
}

/** longTicks are the ticks drawn longer: those at a multiple of long. */
function longTicks(s: NumberlineScene): number[] {
  if (s.long === undefined) return [];
  const long = readNum(s.long)!;
  return Array.from({ length: s.ticks }, (_, i) => i).filter(
    (i) => over(valueAt(s, i), long).q === 1,
  );
}

/** changeOf is what a jump adds, negative for a jump back. */
export function changeOf(j: NumberlineJump): Num {
  return minus(readNum(j.to)!, readNum(j.from)!);
}

/** sideOf is the side of the line a jump arcs on: above forward, below back, unless told. */
function sideOf(j: NumberlineJump): Side {
  return j.side ?? (changeOf(j).p > 0 ? "above" : "below");
}

// --- layout -----------------------------------------------------------------------------------

type Layout = {
  width: number;
  height: number;
  look: Look;
  y: number;
  x: (tick: number) => number;
  /** The heights of the arcs, by jump. */
  rise: number[];
  problem?: string;
};

function gapOf(s: NumberlineScene, look: Look): number {
  return Math.min(widestGap, look.span / (s.ticks - 1));
}

function numberBox(s: NumberlineScene, tick: number, look: Look): { w: number; h: number } {
  return numBox(piecesOf(valueAt(s, tick), writingOf(s)), look.size);
}

function jumpLabelBox(s: NumberlineScene, j: NumberlineJump, look: Look): { w: number; h: number } {
  const w = j.write ?? "change";
  if (w === "none") return { w: 0, h: 0 };
  if (w === "ask") return { w: 26, h: 26 };
  const b = numBox(piecesOf(changeOf(j), writingOf(s), true), look.size - 1);
  return { w: b.w + 8, h: b.h + 4 };
}

/**
 * layoutFor lays a line out for a sheet: on a phone's in the look whose numbers are the largest on the
 * screen of those in which everything has its room, elsewhere, and where none has, in the wide one.
 */
function layoutFor(s: NumberlineScene, tongue: Tongue): Layout {
  const beside = 2 * (margin + past);
  const looks = tongue.phone ? phoneLooks.filter((look) => look.size >= wideLook.size) : [];
  for (const { wide, size } of looks) {
    const lay = layoutOf(s, { span: wide - beside, size });
    if (!lay.problem && lettersFit(s, lay, tongue)) return lay;
  }
  return layoutOf(s);
}

/** lettersFit tells whether the letters of neighbouring points keep apart at the size of a look. */
function lettersFit(s: NumberlineScene, lay: Layout, tongue: Tongue): boolean {
  const letters = (s.points ?? [])
    .filter((p) => p.label !== undefined)
    .map((p) => ({
      x: lay.x(tickOf(s, readNum(p.at)!)),
      half: (roomyWidth(tongue.own(p.label!)) * (lay.look.size + 1)) / 2,
    }))
    .sort((a, b) => a.x - b.x);
  return letters.every(
    (b, i) => i === 0 || b.x - letters[i - 1]!.x >= letters[i - 1]!.half + b.half + 4,
  );
}

function layoutOf(s: NumberlineScene, look: Look = wideLook): Layout {
  const gap = gapOf(s, look);
  const points = s.points ?? [];
  const jumps = s.jumps ?? [];
  const tickAt = (v: string) => tickOf(s, readNum(v)!);
  // Above the line stand the points' things and letters; the arcs above rise over them.
  const things = points.some((p) => p.thing !== undefined);
  const lettered = points.some((p) => p.label !== undefined);
  const standing = (things ? thingSize + 4 : 0) + (lettered ? 34 : points.length > 0 ? 8 : 0);
  // A jump that overlaps an earlier one on its side, neither inside the other, rises higher.
  const rise: number[] = [];
  jumps.forEach((j, k) => {
    const dx = Math.abs(tickAt(j.to) - tickAt(j.from)) * gap;
    let h =
      sideOf(j) === "above" ? Math.max(arcHeight(dx), standing + 14) : Math.max(arcHeight(dx), 26);
    const [a0, a1] = spanOf(s, j);
    jumps.forEach((o, m) => {
      if (m >= k || sideOf(o) !== sideOf(j)) return;
      const [b0, b1] = spanOf(s, o);
      if (a0 < b1 && b0 < a1 && !(a0 <= b0 && b1 <= a1) && !(b0 <= a0 && a1 <= b1))
        h = Math.max(h, rise[m]! + 26);
    });
    rise.push(h);
  });
  const above = jumps.map((j, i) =>
    sideOf(j) === "above" ? rise[i]! + 8 + jumpLabelBox(s, j, look).h : 0,
  );
  const below = jumps.map((j, i) =>
    sideOf(j) === "below" ? rise[i]! + 8 + jumpLabelBox(s, j, look).h : 0,
  );
  const top = Math.max(standing + 6, ...above);
  const tallest = Math.max(
    20,
    ...numberedTicks(s).map((t) => numberBox(s, t, look).h),
    points.some((p) => p.ask) ? 28 : 0,
  );
  const numbersDown = 14 + tallest;
  const down = Math.max(numbersDown + 8, ...below.map((b) => (b > 0 ? b + 26 + tallest : 0)));
  const left = margin + past;
  const y = margin + top + 6;
  const x = (tick: number) => left + tick * gap;
  const width = x(s.ticks - 1) + past + margin;
  const height = y + down + margin;
  let problem: string | undefined;
  // Numbers written under neighbouring ticks keep apart.
  const numbered = numberedTicks(s);
  const asked = points.flatMap((p) => (p.ask ? [tickAt(p.at)] : []));
  const under = [...numbered, ...asked].sort((a, b) => a - b);
  const widthAt = (t: number) => (asked.includes(t) ? 28 : numberBox(s, t, look).w);
  for (let k = 1; k < under.length && !problem; k++) {
    const a = under[k - 1]!;
    const b = under[k]!;
    if ((b - a) * gap < (widthAt(a) + widthAt(b)) / 2 + 6)
      problem = `numbers: the numbers under ticks ${a + 1} and ${b + 1} from the left would touch; write fewer of them, or take fewer ticks`;
  }
  // Points stand apart, their letters and things too.
  const at = points.map((p) => tickAt(p.at));
  for (let k = 0; k < at.length && !problem; k++)
    for (let m = 0; m < k && !problem; m++)
      if (Math.abs(at[k]! - at[m]!) * gap < (things ? thingSize + 4 : 24))
        problem = `points[${k}]: stands too near points[${m}] to be told apart; move it, or take fewer ticks`;
  // Labels of jumps on one side keep apart.
  for (const side of sides) {
    const placed: { x0: number; x1: number; y: number; h: number; k: number }[] = [];
    jumps.forEach((j, k) => {
      if (sideOf(j) !== side || problem) return;
      const b = jumpLabelBox(s, j, look);
      if (b.w === 0) return;
      const mid = (x(tickAt(j.from)) + x(tickAt(j.to))) / 2;
      const one = { x0: mid - b.w / 2, x1: mid + b.w / 2, y: rise[k]!, h: b.h, k };
      const clash = placed.find(
        (p) =>
          p.x0 < one.x1 + 4 && one.x0 < p.x1 + 4 && Math.abs(p.y - one.y) < (p.h + one.h) / 2 + 2,
      );
      if (clash)
        problem = `jumps[${k}]: its mark would touch the mark of jumps[${clash.k}]; draw one of them ${side === "above" ? "below" : "above"} the line`;
      placed.push(one);
    });
  }
  return { width, height, look, y, x, rise, ...(problem ? { problem } : {}) };
}

// --- drawing ---------------------------------------------------------------------------------

function drawLine(pen: Pen, s: NumberlineScene, lay: Layout): void {
  const { y, x } = lay;
  const x0 = x(0) - 22;
  const x1 = x(s.ticks - 1) + 22;
  pen.el("path", {
    d: `M${n(x0)} ${n(y)}H${n(x1)}`,
    stroke: ink,
    "stroke-width": 3,
    "stroke-linecap": "round",
  });
  arrowHead(pen, x1 + 10, y, 1, 0, 13);
  arrowHead(pen, x0 - 10, y, -1, 0, 13);
  const long = new Set(longTicks(s));
  for (let t = 0; t < s.ticks; t++) {
    const h = long.has(t) ? 13 : 8;
    pen.el("path", {
      d: `M${n(x(t))} ${n(y - h)}V${n(y + h)}`,
      stroke: ink,
      "stroke-width": long.has(t) ? 3 : 2.2,
      "stroke-linecap": "round",
      class: "tick",
    });
  }
}

function drawNumbers(pen: Pen, s: NumberlineScene, lay: Layout): void {
  const tallest = Math.max(20, ...numberedTicks(s).map((t) => numberBox(s, t, lay.look).h));
  const mid = lay.y + 16 + tallest / 2;
  pen.add('<g class="numbers">');
  for (const t of numberedTicks(s))
    drawNum(
      pen,
      lay.x(t),
      mid,
      piecesOf(valueAt(s, t), writingOf(s), false, pen.tongue.lang),
      lay.look.size,
    );
  pen.add("</g>");
  for (const p of s.points ?? [])
    if (p.ask) tag(pen, lay.x(tickOf(s, readNum(p.at)!)), mid, "?", 18);
}

function drawJumps(pen: Pen, s: NumberlineScene, lay: Layout): void {
  const tallest = Math.max(20, ...numberedTicks(s).map((t) => numberBox(s, t, lay.look).h));
  (s.jumps ?? []).forEach((j, k) => {
    const a = lay.x(tickOf(s, readNum(j.from)!));
    const b = lay.x(tickOf(s, readNum(j.to)!));
    const ahead = b > a ? 1 : -1;
    const above = sideOf(j) === "above";
    const base = above ? lay.y - 7 : lay.y + 22 + tallest;
    const h = lay.rise[k]!;
    arc(pen, a + 3 * ahead, b - 3 * ahead, base, above ? h : -h);
    const write = j.write ?? "change";
    if (write === "none") return;
    const box = jumpLabelBox(s, j, lay.look);
    const my = above ? base - h - box.h / 2 - 2 : base + h + box.h / 2 + 2;
    if (write === "ask") tag(pen, (a + b) / 2, my, "?", 17);
    else
      drawNum(
        pen,
        (a + b) / 2,
        my,
        piecesOf(changeOf(j), writingOf(s), true, pen.tongue.lang),
        lay.look.size - 1,
      );
  });
}

function drawPoints(pen: Pen, s: NumberlineScene, lay: Layout): void {
  for (const p of s.points ?? []) {
    const px = lay.x(tickOf(s, readNum(p.at)!));
    let top = lay.y - 8;
    pen.add('<g class="point">');
    if (p.thing !== undefined) {
      drawThing(pen, p.thing, px, lay.y - 4 - thingSize / 2, thingSize);
      top = lay.y - 4 - thingSize;
    } else
      pen.el("circle", {
        cx: px,
        cy: lay.y,
        r: 7,
        fill: colors[p.color ?? "red"].fill,
        stroke: ink,
        "stroke-width": 2,
      });
    pen.add("</g>");
    if (p.label)
      pen.text(px, top - 16, pen.tongue.own(p.label), {
        size: lay.look.size + 1,
        fill: colors[p.color ?? "red"].dark,
      });
  }
}

// --- checking ---------------------------------------------------------------------------------

/** onLine reads a number that must stand at a tick, and gives the tick. */
function onLine(s: Obj, value: unknown, path: string, problems: Problems): number | undefined {
  const v = typeof value === "string" ? readNum(value) : undefined;
  if (!v) {
    problems.push(`${path}: must be an exact number, as "3", "-2", "0.25", "3/4" or "-1 1/2"`);
    return undefined;
  }
  const t = tickOf(s as unknown as NumberlineScene, v);
  if (t < 0) problems.push(`${path}: ${value as string} stands at no tick of the line`);
  return t < 0 ? undefined : t;
}

function checkPoints(s: Obj, problems: Problems): void {
  const points = list(s.points, "points", problems, 1, mostPoints);
  const ticks: (number | undefined)[] = [];
  points.forEach((p, i) => {
    const path = `points[${i}]`;
    if (!isObj(p)) {
      problems.push(`${path}: must be a point, as {"at": "3/4", "label": "A"}`);
      return;
    }
    only(p, ["at", "label", "thing", "color", "ask"], path, problems, "a point");
    const t = onLine(s, p.at, `${path}.at`, problems);
    if (t !== undefined && ticks.includes(t))
      problems.push(`${path}.at: another point stands at the same tick`);
    ticks.push(t);
    if (p.label !== undefined) {
      text(p.label, `${path}.label`, problems, labelMost);
      if (points.findIndex((q) => isObj(q) && q.label === p.label) < i)
        problems.push(`${path}.label: ${String(p.label)} names an earlier point`);
    }
    if (p.thing !== undefined) checkThing(p.thing, `${path}.thing`, problems);
    if (p.color !== undefined && !isColor(p.color))
      problems.push(`${path}.color: must be a colour: ${colorNames.join(", ")}`);
    if (p.ask !== undefined && p.ask !== true)
      problems.push(`${path}.ask: must be true, for "?" under its tick`);
    if (p.label === undefined && p.thing === undefined && p.ask !== true)
      problems.push(`${path}: a point shows a letter, a thing or "?"`);
  });
}

function checkJumps(s: Obj, problems: Problems): void {
  const jumps = list(s.jumps, "jumps", problems, 1, mostJumps);
  jumps.forEach((j, i) => {
    const path = `jumps[${i}]`;
    if (!isObj(j)) {
      problems.push(`${path}: must be a jump, as {"from": "0", "to": "3/4"}`);
      return;
    }
    only(j, ["from", "to", "write", "side"], path, problems, "a jump");
    const a = onLine(s, j.from, `${path}.from`, problems);
    const b = onLine(s, j.to, `${path}.to`, problems);
    if (a !== undefined && a === b) problems.push(`${path}.to: a jump goes to another tick`);
    if (j.write !== undefined) oneOf(j.write, jumpWritings, `${path}.write`, problems);
    if (j.side !== undefined) oneOf(j.side, sides, `${path}.side`, problems);
  });
}

/** spanOf is the ticks a jump goes between, the left one first. */
function spanOf(s: NumberlineScene, j: NumberlineJump): readonly [number, number] {
  const a = tickOf(s, readNum(j.from)!);
  const b = tickOf(s, readNum(j.to)!);
  return [Math.min(a, b), Math.max(a, b)];
}

/** checkTwice refuses two jumps on one side between the same two ticks, one hiding the other. */
function checkTwice(s: NumberlineScene, problems: Problems): void {
  const jumps = s.jumps ?? [];
  jumps.forEach((j, k) => {
    const [a0, a1] = spanOf(s, j);
    const twin = jumps.findIndex((o, m) => {
      const [b0, b1] = spanOf(s, o);
      return m < k && sideOf(o) === sideOf(j) && a0 === b0 && a1 === b1;
    });
    if (twin >= 0)
      problems.push(
        `jumps[${k}]: goes between the same ticks as jumps[${twin}] on the same side; draw it on the other side`,
      );
  });
}

function checkNumbers(s: NumberlineScene, problems: Problems): void {
  if (s.numbers !== undefined) {
    const values = list(s.numbers, "numbers", problems, 2, s.ticks);
    const ticks: number[] = [];
    values.forEach((v, i) => {
      const t = onLine(s as unknown as Obj, v, `numbers[${i}]`, problems);
      if (t === undefined) return;
      if (ticks.includes(t)) problems.push(`numbers[${i}]: ${String(v)} is listed twice`);
      ticks.push(t);
    });
  }
  const asked = (s.points ?? []).filter((p) => p.ask).map((p) => p.at);
  for (const v of asked)
    if (s.numbers?.some((w) => compare(readNum(w)!, readNum(v)!) === 0))
      problems.push(`numbers: ${v} is asked by "?" at its point; leave it out`);
  if (numberedTicks(s).length < 2)
    problems.push(
      "numbers: write the numbers of two ticks at least, so that the scale can be read",
    );
  if (writingOf(s) === "decimal")
    for (const t of numberedTicks(s))
      if (decimalOf(valueAt(s, t), 3) === undefined) {
        problems.push(
          `write: the number at tick ${t + 1} has no short decimal; write the line in fractions`,
        );
        return;
      }
}

// --- words -------------------------------------------------------------------------------------

function sayAt(tick: number): string {
  return `the ${ordinal(tick + 1)} tick`;
}

function numbersWords(s: NumberlineScene): string {
  const numbered = numberedTicks(s);
  const w = writingOf(s);
  if (numbered.length === s.ticks)
    return `Under the ticks, from the left, stand the numbers ${listNumbers(
      numbered.map((t) => sayNum(valueAt(s, t), w)),
      "en",
    )}.`;
  const each = numbered.map((t) => `${sayAt(t)} ${sayNum(valueAt(s, t), w)}`);
  return `Numbers stand under some ticks only: under ${listOf(each)}.`;
}

function pointWords(s: NumberlineScene, p: NumberlinePoint): string {
  const t = tickOf(s, readNum(p.at)!);
  const what =
    p.thing !== undefined
      ? `${article(wordOf(p.thing))}${p.label ? ` marked ${p.label}` : ""}`
      : p.label
        ? `${article(colors[p.color ?? "red"].word)} point ${p.label}`
        : "";
  const ask = p.ask ? " with a question mark under it" : "";
  return what ? `${what} at ${sayAt(t)}${ask}` : `a question mark under ${sayAt(t)}`;
}

function jumpWords(s: NumberlineScene, j: NumberlineJump): string {
  const a = tickOf(s, readNum(j.from)!);
  const b = tickOf(s, readNum(j.to)!);
  const write = j.write ?? "change";
  const mark =
    write === "ask"
      ? "marked with a question mark"
      : write === "none"
        ? "with no mark"
        : `marked ${sayNum(changeOf(j), writingOf(s), true)}`;
  return `from ${sayAt(a)} to the ${ordinal(b + 1)}, ${sideOf(j)} the line, ${mark}`;
}

function sceneWords(s: NumberlineScene): string {
  const out = [
    `A number line going on both ways, with ${s.ticks} equally spaced ticks.`,
    numbersWords(s),
  ];
  const long = longTicks(s);
  if (long.length > 0 && long.length < s.ticks)
    out.push(
      `The ${listOf(long.map((t) => ordinal(t + 1)))} ${long.length === 1 ? "tick is" : "ticks are"} longer than the rest.`,
    );
  const points = s.points ?? [];
  if (points.length > 0) {
    const each = points.map((p) => pointWords(s, p));
    out.push(`On the line: ${listOf(each)}.`);
  }
  const jumps = s.jumps ?? [];
  if (jumps.length > 0) {
    const each = jumps.map((j) => jumpWords(s, j));
    out.push(
      `${jumps.length === 1 ? "A jump arrow goes" : `${jumps.length} jump arrows go, in order,`} ${each.join("; ")}.`,
    );
  }
  return out.join(" ");
}

// --- the words in Russian ---------------------------------------------------------------------

const tickRu = noun("f", "отметка", "отметки", "отметок", "отметки");

function numbersRu(s: NumberlineScene): string {
  const numbered = numberedTicks(s);
  const written = (t: number) => sayNum(valueAt(s, t), writingOf(s), false, "ru");
  if (numbered.length === s.ticks)
    return `Под отметками слева направо стоят числа ${listNumbers(numbered.map(written), "ru")}.`;
  return `Числа стоят не под всеми отметками: ${numbered.map((t) => `под ${ofPlaceRu(t + 1)} — ${written(t)}`).join("; ")}.`;
}

function pointRu(s: NumberlineScene, p: NumberlinePoint, tongue: Tongue): string {
  const place = ofPlaceRu(tickOf(s, readNum(p.at)!) + 1);
  const label = p.label === undefined ? undefined : tongue.own(p.label);
  const what =
    p.thing !== undefined
      ? `${wordOf(p.thing, 1, tongue)}${label ? ` с подписью ${label}` : ""}`
      : label
        ? `${colorsRu[p.color ?? "red"].f} точка ${label}`
        : undefined;
  return what === undefined
    ? `под ${place} отметкой знак вопроса`
    : `${what} — на ${place} отметке${p.ask ? ", под ней знак вопроса" : ""}`;
}

function jumpRu(s: NumberlineScene, j: NumberlineJump): string {
  const [a, b] = [j.from, j.to].map((v) => ofPlaceRu(tickOf(s, readNum(v)!) + 1));
  const write = j.write ?? "change";
  const mark =
    write === "ask"
      ? "с вопросительным знаком"
      : write === "none"
        ? "без подписи"
        : `с подписью ${sayNum(changeOf(j), writingOf(s), true, "ru")}`;
  return `от ${a} отметки ${b === "второй" ? "ко" : "к"} ${b}, ${sideOf(j) === "above" ? "над прямой" : "под прямой"}, ${mark}`;
}

/** sceneRu says the line in Russian, as sceneWords does in English. */
function sceneRu(s: NumberlineScene, tongue: Tongue): string {
  const out = [
    `Числовая прямая, которая продолжается в обе стороны; на ней ${counted(s.ticks, tickRu)} на равных расстояниях.`,
    numbersRu(s),
  ];
  const long = longTicks(s);
  if (long.length > 0 && long.length < s.ticks)
    out.push(
      `${capital(listRu(long.map((t) => ordinalRu(t + 1, "f"))))} ${long.length === 1 ? "отметка" : "отметки"} длиннее остальных.`,
    );
  const points = s.points ?? [];
  if (points.length > 0)
    out.push(`На прямой: ${points.map((p) => pointRu(s, p, tongue)).join("; ")}.`);
  const jumps = (s.jumps ?? []).map((j) => jumpRu(s, j));
  if (jumps.length > 0)
    out.push(
      `${jumps.length === 1 ? "Прыжок показан стрелкой" : "Прыжки по порядку показаны стрелками"}: ${jumps.join("; ")}.`,
    );
  return out.join(" ");
}

export const numberline: Kind = {
  kind: "numberline",
  languages: ["en", "ru"],
  members: ["kind", "from", "step", "ticks", "numbers", "write", "long", "points", "jumps"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    const before = problems.length;
    const from = typeof scene.from === "string" ? readNum(scene.from) : undefined;
    if (!from)
      problems.push(
        'from: must be the exact number at the first tick, as "0", "-3", "1/2" or "2.5"',
      );
    const step = typeof scene.step === "string" ? readNum(scene.step) : undefined;
    if (!step || step.p <= 0)
      problems.push(
        'step: must be the exact gap between two ticks, more than 0, as "1", "1/4" or "0.1"',
      );
    int(scene.ticks, "ticks", problems, 2, mostTicks);
    if (scene.write !== undefined) oneOf(scene.write, writings, "write", problems);
    if (scene.long !== undefined) {
      const long = typeof scene.long === "string" ? readNum(scene.long) : undefined;
      if (!long || long.p <= 0)
        problems.push('long: must be the exact gap between two long ticks, as "1" or "5"');
    }
    if (problems.length > before) return;
    if (scene.points !== undefined) checkPoints(scene, problems);
    if (scene.jumps !== undefined) checkJumps(scene, problems);
    if (problems.length > before) return;
    const s = scene as unknown as NumberlineScene;
    const last = valueAt(s, s.ticks - 1);
    if (Math.abs(last.p) > 100_000 || last.q > 1000)
      problems.push("ticks: the line's last number is too large to write");
    checkNumbers(s, problems);
    checkTwice(s, problems);
    if (problems.length > before) return;
    const lay = layoutOf(s);
    if (lay.problem) problems.push(lay.problem);
  },
  draw(scene: Obj, pen: Pen) {
    const s = scene as unknown as NumberlineScene;
    const lay = layoutFor(s, pen.tongue);
    drawLine(pen, s, lay);
    drawNumbers(pen, s, lay);
    drawJumps(pen, s, lay);
    drawPoints(pen, s, lay);
    return { width: lay.width, height: lay.height };
  },
  describe(scene: Obj, tongue: Tongue = english) {
    const s = scene as unknown as NumberlineScene;
    return tongue.lang === "ru" ? sceneRu(s, tongue) : sceneWords(s);
  },
};
