import { SceneError } from "../error.ts";
import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, type Lang, narrowWide, type Tongue } from "../lang.ts";
import { type Pen, textWidth } from "../pen.ts";
import { int, isObj, largestNumber, list, type Obj, only, type Problems, text } from "../read.ts";
import { listRu } from "../ru.ts";
import { type ColorName, colorNames, colors, ink, isColor, outline, textOn } from "../style.ts";
import { type P, poly } from "../svg.ts";
import { capital, listOf } from "../words.ts";

/**
 * Machine: number machines, one chain or two, each read from left to
 * right: a number goes in, every box does its operation to it in turn —
 * add, take away, multiply or divide by a number, halve, double, reverse
 * the digits, add up the digits, multiply the number by itself — and a
 * number comes out. values holds the number in each tile: values[0] goes
 * in, values[k] comes out of the k-th box, the last one out of the machine.
 * A tile holds a number, "?" where the question asks, or nothing: the
 * tiles in and out are drawn empty, a tile between two boxes is not drawn
 * at all. A box may hold "?" in place of its operation. Every number is
 * whole, from 0 to 99 999, and an operation that would leave them — a
 * number taken below 0, divided with a remainder, grown past 999 999 —
 * does not run. A chain too long for one row turns down at the right and
 * goes on from right to left. The machine is linear: no box decides, and
 * nothing goes round again but by a question that runs it several times.
 */
export type MachineValue = number | "?" | null;
export type MachineChain = {
  ops: string[];
  values: MachineValue[];
  label?: string;
  color?: ColorName;
};
export type MachineScene = { kind: "machine"; chains: MachineChain[] };

/** An operation, read from a box: what it does, and the number it does it with. */
export type Op =
  | { kind: "add" | "subtract" | "multiply" | "divide"; by: number }
  | { kind: "halve" | "double" | "reverse" | "digit sum" | "square" };

const words = ["halve", "double", "reverse", "digit sum", "square"] as const;
/** The largest number a tile shows, an input searched for, and a number a run may reach. */
export const largestShown = 99999;
export const largestRun = 999999;
const mostOps = 6;
const mostChains = 2;
const mostBy = {
  add: largestNumber,
  subtract: largestNumber,
  multiply: 100,
  divide: 100,
} as const;
const labelMost = 6;
/** The widest picture, margins left out. */
const wide = 616;
/** The widths a narrow sheet tries before the widest, the narrowest first, so that its words read. */
const narrowWidths = [narrowWide, 460, 520];
const tileH = 46;
const boxH = 54;
const arrowLen = 30;
const turnLen = 34;
const captionH = 20;
const valueSize = 20;
const opSize = 19;
/** The sizes of the words in a box, smaller and smaller, when a chain in another language is too long at opSize. */
const smallOps = [15, 13];
const captionSize = 14;
const narrowCaption = 16;
const labelSize = 20;
const defaultColors: ColorName[] = ["blue", "orange"];

/** opOf reads an operation as a box writes it: "+3", "-3", "×3", "÷3", or a word. */
export function opOf(written: string): Op | undefined {
  if ((words as readonly string[]).includes(written))
    return { kind: written as (typeof words)[number] };
  const m = /^([+\-×÷])([1-9]\d{0,4})$/.exec(written);
  if (!m) return undefined;
  const kind = ({ "+": "add", "-": "subtract", "×": "multiply", "÷": "divide" } as const)[
    m[1] as "+" | "-" | "×" | "÷"
  ];
  const by = Number(m[2]);
  if (by > mostBy[kind]) return undefined;
  if ((kind === "multiply" || kind === "divide") && by < 2) return undefined;
  return { kind, by };
}

/** written is the text of an operation, as a box and an answer write it. */
export function written(op: Op): string {
  switch (op.kind) {
    case "add":
      return `+${op.by}`;
    case "subtract":
      return `-${op.by}`;
    case "multiply":
      return `×${op.by}`;
    case "divide":
      return `÷${op.by}`;
    default:
      return op.kind;
  }
}

/** The words of the operations a box draws in Russian, and the words of the tiles in and out. */
const opsRu: Record<(typeof words)[number], string> = {
  halve: "пополам",
  double: "вдвое",
  reverse: "наоборот",
  "digit sum": "сумма цифр",
  square: "квадрат",
};
const endsOf: Record<Lang, { in: string; out: string }> = {
  en: { in: "in", out: "out" },
  ru: { in: "вход", out: "выход" },
};

/** shownOp is the text a box draws: a minus sign in place of the hyphen, a word in its language. */
function shownOp(text: string, lang: Lang = "en"): string {
  if (lang === "ru" && Object.hasOwn(opsRu, text)) return opsRu[text as (typeof words)[number]];
  return text.startsWith("-") ? `−${text.slice(1)}` : text;
}

/** reversed is a number with its digits the other way round; zeros it ends in drop: 120 gives 21. */
function reversed(v: number): number {
  return Number([...String(v)].reverse().join(""));
}

/**
 * run does one operation to a number: the number that comes out, or
 * undefined when the operation does not run — a number below 0, a
 * division with a remainder, a number past 999 999.
 */
export function run(op: Op, v: number): number | undefined {
  let out: number;
  switch (op.kind) {
    case "add":
      out = v + op.by;
      break;
    case "subtract":
      out = v - op.by;
      break;
    case "multiply":
      out = v * op.by;
      break;
    case "divide":
      out = v % op.by === 0 ? v / op.by : -1;
      break;
    case "halve":
      out = v % 2 === 0 ? v / 2 : -1;
      break;
    case "double":
      out = v * 2;
      break;
    case "reverse":
      out = reversed(v);
      break;
    case "digit sum":
      out = [...String(v)].reduce((s, d) => s + Number(d), 0);
      break;
    case "square":
      out = v * v;
      break;
  }
  return out < 0 || out > largestRun ? undefined : out;
}

/**
 * runChain runs a number through operations in turn: every number on the
 * way, the first the one that went in, or undefined when one does not run.
 */
export function runChain(ops: readonly Op[], input: number): number[] | undefined {
  const out = [input];
  let v = input;
  for (const op of ops) {
    const next = run(op, v);
    if (next === undefined) return undefined;
    v = next;
    out.push(v);
  }
  return out;
}

/** opsUpTo lists the words, adding and taking away up to a number, and multiplying and dividing. */
function opsUpTo(added: number, times: number): Op[] {
  const out: Op[] = words.map((kind) => ({ kind }));
  for (let by = 1; by <= added; by++) out.push({ kind: "add", by }, { kind: "subtract", by });
  for (let by = 2; by <= times; by++) out.push({ kind: "multiply", by }, { kind: "divide", by });
  return out;
}

/**
 * family is every operation a box with "?" may hide, as a search tries
 * them: the words, adding and taking away 1 to 100, multiplying and
 * dividing by 2 to 12.
 */
export function family(): Op[] {
  return opsUpTo(100, 12);
}

/** everyOp is every operation a box can write. */
export function everyOp(): Op[] {
  return opsUpTo(mostBy.add, mostBy.multiply);
}

/**
 * fits tells whether a run agrees with the numbers a chain shows: every
 * tile with a number shows the number the run gives there.
 */
export function fits(values: readonly MachineValue[], got: readonly number[]): boolean {
  return values.every((v, i) => typeof v !== "number" || got[i] === v);
}

/**
 * inputsFor lists the numbers from 0 to 99 999 whose run through the
 * operations agrees with every number the chain shows, at most `most` of
 * them, the smallest first.
 */
export function inputsFor(ops: readonly Op[], values: readonly MachineValue[], most = 7): number[] {
  const out: number[] = [];
  for (let v = 0; v <= largestShown && out.length < most; v++) {
    let x: number | undefined = v;
    for (let k = 0; k < ops.length && x !== undefined; k++) {
      x = run(ops[k]!, x);
      const want = values[k + 1];
      if (typeof want === "number" && want !== x) x = undefined;
    }
    if (x !== undefined) out.push(v);
  }
  return out;
}

/** outOf is the number that comes out of the operations for a number that goes in, if they run. */
export function outOf(ops: readonly Op[], input: number): number | undefined {
  let x: number | undefined = input;
  for (let k = 0; k < ops.length && x !== undefined; k++) x = run(ops[k]!, x);
  return x;
}

/**
 * opsFor lists the operations of the family that, in the box with "?",
 * make the chain's run from its input agree with every number it shows.
 */
export function opsFor(chain: MachineChain): Op[] {
  const at = chain.ops.indexOf("?");
  const input = chain.values[0];
  if (at < 0 || typeof input !== "number") return [];
  const known = chain.ops.map((o) => (o === "?" ? undefined : opOf(o)));
  return family().filter((op) => {
    const got = runChain(
      known.map((k) => k ?? op),
      input,
    );
    return got !== undefined && fits(chain.values, got);
  });
}

// --- reading ------------------------------------------------------------------------------

function checkChain(c: unknown, path: string, problems: Problems): MachineChain | undefined {
  if (!isObj(c)) {
    problems.push(`${path}: must be a chain, as {"ops": ["+3", "×2"], "values": [5, null, "?"]}`);
    return undefined;
  }
  only(c, ["ops", "values", "label", "color"], path, problems);
  const before = problems.length;
  const ops = list(c.ops, `${path}.ops`, problems, 1, mostOps);
  ops.forEach((o, j) => {
    const at = `${path}.ops[${j}]`;
    if (typeof o !== "string" || (o !== "?" && !opOf(o)))
      problems.push(
        `${at}: must be "+k" or "-k" with k from 1 to ${mostBy.add}, "×k" or "÷k" with k from 2 to 100, one of ${words.join(", ")}, or "?"`,
      );
  });
  const values = list(c.values, `${path}.values`, problems, 2, mostOps + 1);
  if (Array.isArray(c.values) && Array.isArray(c.ops) && values.length !== ops.length + 1)
    problems.push(
      `${path}.values: must hold one more than ops, ${ops.length + 1}: the number in, then the number after each box`,
    );
  values.forEach((v, j) => {
    const at = `${path}.values[${j}]`;
    if (v === null || v === "?") return;
    int(v, at, problems, 0, largestShown);
  });
  if (c.label !== undefined) text(c.label, `${path}.label`, problems, labelMost);
  if (c.color !== undefined && !isColor(c.color))
    problems.push(`${path}.color: must be a colour: ${colorNames.join(", ")}`);
  if (problems.length > before) return undefined;
  const chain = c as MachineChain;
  const asks =
    chain.ops.filter((o) => o === "?").length + chain.values.filter((v) => v === "?").length;
  if (asks > 1) problems.push(`${path}: holds ${asks} question marks; a chain asks one thing`);
  return chain;
}

/** checkRun proves that the numbers a chain shows can come from one run of its operations. */
function checkRun(chain: MachineChain, path: string, problems: Problems): void {
  const input = chain.values[0];
  const at = chain.ops.indexOf("?");
  if (at >= 0) {
    if (typeof input !== "number")
      problems.push(
        `${path}.values[0]: a box with a question mark needs the number that goes in; show it`,
      );
    else if (opsFor(chain).length === 0)
      problems.push(
        `${path}.ops[${at}]: no operation in this box makes the numbers shown; adding or taking away 1 to 100, multiplying or dividing by 2 to 12 and the words were tried`,
      );
    return;
  }
  const ops = chain.ops.map((o) => opOf(o)!);
  if (typeof input === "number") {
    const got = runChain(ops, input);
    if (!got) {
      const stop = ops.findIndex((_, k) => runChain(ops.slice(0, k + 1), input) === undefined);
      problems.push(
        `${path}.ops[${stop}]: ${chain.ops[stop]} does not run on the number that reaches it; the numbers stay whole, from 0 to ${largestRun}`,
      );
      return;
    }
    chain.values.forEach((v, j) => {
      if (typeof v === "number" && v !== got[j])
        problems.push(`${path}.values[${j}]: the boxes make it ${got[j]}, not ${v}`);
    });
    return;
  }
  if (inputsFor(ops, chain.values, 1).length === 0)
    problems.push(
      `${path}.values: no number from 0 to ${largestShown} that goes in gives the numbers shown`,
    );
}

// --- drawing ------------------------------------------------------------------------------

type Item =
  | { tile: true; value: MachineValue; end: "in" | "out" | ""; w: number; h: number }
  | { tile: false; op: string; w: number; h: number; size: number };

function itemsOf(chain: MachineChain, lang: Lang, size: number): Item[] {
  const out: Item[] = [];
  const last = chain.values.length - 1;
  chain.values.forEach((v, j) => {
    if (j > 0) {
      const op = shownOp(chain.ops[j - 1]!, lang);
      out.push({ tile: false, op, w: Math.max(64, textWidth(op, size) + 28), h: boxH, size });
    }
    if (j === 0 || j === last || v !== null) {
      const words = v === null ? "" : String(v);
      out.push({
        tile: true,
        value: v,
        end: j === 0 ? "in" : j === last ? "out" : "",
        w: Math.max(56, textWidth(words, valueSize) + 22),
        h: tileH,
      });
    }
  });
  return out;
}

const labelWidth = (chain: MachineChain) =>
  chain.label === undefined ? 0 : textWidth(chain.label, labelSize) + 16;

/** Where an item stands: its centre, and the way its row runs. */
type Placed = { item: Item; c: P; dir: 1 | -1; row: number };

/**
 * placeChain lays a chain out from x0, its first row's middle at y = 0: left
 * to right, and when the next item would pass the right edge, down and on
 * from right to left. undefined when two rows do not hold it.
 */
function placeChain(
  chain: MachineChain,
  x0: number,
  right: number,
  lang: Lang = "en",
  size = opSize,
): Placed[] | undefined {
  const items = itemsOf(chain, lang, size);
  const out: Placed[] = [];
  let x = x0;
  let row = 0;
  let dir: 1 | -1 = 1;
  const rowGap = boxH / 2 + turnLen + boxH / 2 + captionH;
  for (const [i, item] of items.entries()) {
    if (i === 0) {
      out.push({ item, c: { x: x + item.w / 2, y: 0 }, dir, row });
      x += item.w;
      continue;
    }
    if (dir === 1 && x + arrowLen + item.w > right) {
      if (row === 1) return undefined;
      // Turn: the next item stands under the last one, and the row runs back to the left.
      const prev = out[out.length - 1]!;
      row = 1;
      dir = -1;
      out.push({ item, c: { x: prev.c.x, y: rowGap }, dir, row });
      x = prev.c.x - item.w / 2;
      continue;
    }
    if (dir === 1) {
      out.push({ item, c: { x: x + arrowLen + item.w / 2, y: row * rowGap }, dir, row });
      x += arrowLen + item.w;
    } else {
      const cx = x - arrowLen - item.w / 2;
      if (cx - item.w / 2 < x0) return undefined;
      out.push({ item, c: { x: cx, y: row * rowGap }, dir, row });
      x = cx - item.w / 2;
    }
  }
  return out;
}

function arrow(pen: Pen, a: P, b: P): void {
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  const u = { x: (b.x - a.x) / len, y: (b.y - a.y) / len };
  const head = 10;
  const back = { x: b.x - u.x * head, y: b.y - u.y * head };
  pen.el("path", {
    class: "arrow",
    d: poly([a, back], false),
    fill: "none",
    stroke: ink,
    "stroke-width": outline,
    "stroke-linecap": "round",
  });
  pen.el("path", {
    d: poly([
      b,
      { x: back.x - u.y * head * 0.55, y: back.y + u.x * head * 0.55 },
      { x: back.x + u.y * head * 0.55, y: back.y - u.x * head * 0.55 },
    ]),
    fill: ink,
    stroke: ink,
    "stroke-width": 1.5,
    "stroke-linejoin": "round",
  });
}

function drawTile(pen: Pen, c: P, item: Item & { tile: true }): void {
  const ask = item.value === "?";
  pen.el("rect", {
    class: "tile",
    x: c.x - item.w / 2,
    y: c.y - item.h / 2,
    width: item.w,
    height: item.h,
    rx: 10,
    fill: "#ffffff",
    stroke: ink,
    "stroke-width": outline,
    "stroke-dasharray": ask ? "6 4" : undefined,
  });
  if (item.value !== null) pen.text(c.x, c.y, String(item.value), { size: valueSize });
}

function drawBox(pen: Pen, c: P, item: Item & { tile: false }, color: ColorName): void {
  const ask = item.op === "?";
  const fill = ask ? "white" : color;
  const x = c.x - item.w / 2;
  const y = c.y - item.h / 2;
  // A machine: a body, and a slot on top where the number drops in.
  pen.el("rect", {
    class: "box",
    x,
    y,
    width: item.w,
    height: item.h,
    rx: 12,
    fill: colors[fill].fill,
    stroke: ink,
    "stroke-width": outline,
    "stroke-dasharray": ask ? "6 4" : undefined,
  });
  pen.el("rect", {
    x: c.x - 12,
    y: y + 6,
    width: 24,
    height: 5,
    rx: 2.5,
    fill: ask ? "#ffffff" : colors[fill].dark,
  });
  pen.text(c.x, c.y + 4, item.op, { size: item.size, fill: textOn(fill) });
}

/**
 * fitChain lays a chain out in a language: in another than English, with the words of its boxes
 * smaller when they make it too long at their size.
 */
function fitChain(chain: MachineChain, x0: number, { lang, narrow }: Tongue): Placed[] | undefined {
  let placed: Placed[] | undefined;
  for (const width of narrow ? narrowWidths : [])
    placed ??= placeChain(chain, x0, margin + width, lang);
  placed ??= placeChain(chain, x0, margin + wide, lang);
  if (lang === "en") return placed;
  for (const size of smallOps) placed ??= placeChain(chain, x0, margin + wide, lang, size);
  return placed;
}

/** layout draws the chains, one under the other, on a pen; it returns the size. */
function layout(s: MachineScene, pen: Pen): { width: number; height: number } | undefined {
  const { lang, narrow } = pen.tongue;
  const caption = narrow ? narrowCaption : captionSize;
  const lw = Math.max(0, ...s.chains.map((c) => labelWidth(c)));
  const x0 = margin + lw;
  let top = margin;
  let right = 0;
  for (const [i, chain] of s.chains.entries()) {
    const placed = fitChain(chain, x0, pen.tongue);
    if (!placed) return undefined;
    const rows = Math.max(...placed.map((p) => p.row)) + 1;
    const y0 = top + captionH + boxH / 2;
    const at = (p: P): P => ({ x: p.x, y: p.y + y0 });
    const color = chain.color ?? defaultColors[i % 2]!;
    if (chain.label !== undefined)
      pen.text(margin + lw - 12, y0, chain.label, { size: labelSize, anchor: "end" });
    placed.forEach((p, k) => {
      if (k === 0) return;
      const q = placed[k - 1]!;
      const a = at(q.c);
      const b = at(p.c);
      if (p.row !== q.row)
        arrow(pen, { x: a.x, y: a.y + q.item.h / 2 + 3 }, { x: b.x, y: b.y - p.item.h / 2 - 3 });
      else
        arrow(
          pen,
          { x: a.x + p.dir * (q.item.w / 2 + 3), y: a.y },
          { x: b.x - p.dir * (p.item.w / 2 + 3), y: b.y },
        );
    });
    for (const [k, p] of placed.entries()) {
      const c = at(p.c);
      if (p.item.tile) {
        drawTile(pen, c, p.item);
        // The tile out that the chain turns down to has the arrow above it, and nothing at its
        // left, the last of the chain: its word stands there.
        const turned = k > 0 && placed[k - 1]!.row !== p.row;
        const end = p.item.end ? endsOf[lang][p.item.end] : "";
        if (end && turned)
          pen.text(c.x - p.item.w / 2 - 6, c.y, end, {
            size: caption,
            weight: 600,
            anchor: "end",
          });
        else if (end)
          pen.text(c.x, c.y - p.item.h / 2 - captionH / 2 - 1, end, {
            size: caption,
            weight: 600,
          });
      } else drawBox(pen, c, p.item, color);
      right = Math.max(right, c.x + p.item.w / 2);
    }
    top =
      y0 + (rows - 1) * (boxH + turnLen + captionH) + boxH / 2 + (i + 1 < s.chains.length ? 26 : 0);
  }
  return { width: right + margin, height: top + margin };
}

// --- words --------------------------------------------------------------------------------

/** sayOp says what a box does. */
export function sayOp(text: string): string {
  if (text === "?") return "a box with a question mark";
  const op = opOf(text)!;
  switch (op.kind) {
    case "add":
      return `a box that adds ${op.by}`;
    case "subtract":
      return `a box that takes away ${op.by}`;
    case "multiply":
      return `a box that multiplies by ${op.by}`;
    case "divide":
      return `a box that divides by ${op.by}`;
    case "halve":
      return "a box that halves";
    case "double":
      return "a box that doubles";
    case "reverse":
      return "a box that writes the digits the other way round";
    case "digit sum":
      return "a box that adds up the digits";
    default:
      return "a box that multiplies the number by itself";
  }
}

const sayValue = (v: MachineValue) => (v === "?" ? "a question mark" : String(v));

function sayChain(chain: MachineChain): string {
  const last = chain.values.length - 1;
  const first = chain.values[0]!;
  const parts: string[] = [
    first === null ? "the tile where the number goes in is empty" : `${sayValue(first)} goes in`,
  ];
  chain.ops.forEach((o, j) => {
    const v = chain.values[j + 1]!;
    const box = `${j === 0 ? "first" : "then"} ${sayOp(o)}${/^[+\-×÷]/.test(o) ? ` (${shownOp(o)})` : ""}`;
    if (j + 1 === last || v === null) parts.push(box);
    else parts.push(`${box}, and the tile after it shows ${sayValue(v)}`);
  });
  const out = chain.values[last]!;
  parts.push(
    out === null ? "the tile where the number comes out is empty" : `${sayValue(out)} comes out`,
  );
  return parts.join("; ");
}

// --- the kind -----------------------------------------------------------------------------

// --- words in Russian ---------------------------------------------------------------------

/** ownLabels gives a scene its chains' labels in a tongue, the rest as it stands. */
function ownLabels(s: MachineScene, tongue: Tongue): MachineScene {
  if (tongue.lang === "en") return s;
  return {
    ...s,
    chains: s.chains.map((c) => (c.label === undefined ? c : { ...c, label: tongue.own(c.label) })),
  };
}

/** sayOpRu says what a box does, in Russian. */
function sayOpRu(text: string): string {
  if (text === "?") return "блок со знаком вопроса";
  const op = opOf(text)!;
  switch (op.kind) {
    case "add":
      return `блок, который прибавляет ${op.by}`;
    case "subtract":
      return `блок, который отнимает ${op.by}`;
    case "multiply":
      return `блок, который умножает на ${op.by}`;
    case "divide":
      return `блок, который делит на ${op.by}`;
    case "halve":
      return "блок, который делит пополам";
    case "double":
      return "блок, который удваивает";
    case "reverse":
      return "блок, который пишет цифры в обратном порядке";
    case "digit sum":
      return "блок, который складывает цифры";
    default:
      return "блок, который умножает число само на себя";
  }
}

const sayValueRu = (v: MachineValue) => (v === "?" ? "знак вопроса" : String(v));

function sayChainRu(chain: MachineChain): string {
  const last = chain.values.length - 1;
  const first = chain.values[0]!;
  const parts: string[] = [
    first === null ? "окошко, куда входит число, пустое" : `входит ${sayValueRu(first)}`,
  ];
  chain.ops.forEach((o, j) => {
    const v = chain.values[j + 1]!;
    const box = `${j === 0 ? "сначала" : "потом"} ${sayOpRu(o)}${/^[+\-×÷]/.test(o) ? ` (${shownOp(o)})` : ""}`;
    if (j + 1 === last || v === null) parts.push(box);
    else parts.push(`${box}, и в окошке после него ${sayValueRu(v)}`);
  });
  const out = chain.values[last]!;
  parts.push(out === null ? "окошко, откуда выходит число, пустое" : `выходит ${sayValueRu(out)}`);
  return parts.join("; ");
}

/** describeRu says the machines of a scene whose labels are in Russian already. */
function describeRu(s: MachineScene, tongue: Tongue): string {
  const two = s.chains.length > 1;
  const how =
    "число входит, каждый блок по очереди делает с ним своё действие, и последнее число выходит";
  const out = [
    two
      ? `Две числовые машины, ${listRu(s.chains.map((c) => c.label!))}, каждую читают слева направо: ${how}.`
      : `Числовая машина, её читают слева направо: ${how}.`,
  ];
  const lw = Math.max(0, ...s.chains.map((d) => labelWidth(d)));
  for (const c of s.chains) {
    const said = sayChainRu(c);
    out.push(two ? `Машина ${c.label}: ${said}.` : `${said[0]!.toUpperCase()}${said.slice(1)}.`);
    const placed = fitChain(c, margin + lw, tongue);
    if (placed?.some((p) => p.row > 0))
      out.push(
        `${two ? `Машина ${c.label}` : "Цепочка"} не помещается в один ряд: справа она поворачивает вниз и идёт дальше справа налево.`,
      );
  }
  return out.join(" ");
}

export const machine: Kind = {
  kind: "machine",
  languages: ["en", "ru"],
  members: ["kind", "chains"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    const before = problems.length;
    const chains = list(scene.chains, "chains", problems, 1, mostChains).map((c, i) =>
      checkChain(c, `chains[${i}]`, problems),
    );
    if (problems.length > before) return;
    const labels = chains.map((c) => c!.label);
    if (chains.length > 1 && labels.some((l) => l === undefined))
      problems.push(
        "chains: two machines each need a label, as A and B, so that words can tell them apart",
      );
    else if (chains.length > 1 && labels[0] === labels[1])
      problems.push("chains[1].label: names the other machine too; give each its own");
    chains.forEach((c, i) => {
      checkRun(c!, `chains[${i}]`, problems);
    });
    if (problems.length > before) return;
    const s = scene as unknown as MachineScene;
    const lw = Math.max(0, ...s.chains.map((d) => labelWidth(d)));
    s.chains.forEach((c, i) => {
      if (!placeChain(c, margin + lw, margin + wide))
        problems.push(
          `chains[${i}]: too long for two rows of the picture; show fewer numbers between the boxes, or use fewer boxes`,
        );
    });
  },
  draw(scene: Obj, pen: Pen) {
    const s = ownLabels(scene as unknown as MachineScene, pen.tongue);
    const drawn = layout(s, pen);
    // The words of another language may make a chain too long for the two rows its English fitted.
    if (!drawn)
      throw new SceneError([
        `chains: too long for two rows of the picture in ${pen.tongue.lang}; show fewer numbers between the boxes, or use fewer boxes`,
      ]);
    return drawn;
  },
  describe(scene: Obj, tongue: Tongue = english) {
    const s = scene as unknown as MachineScene;
    if (tongue.lang === "ru") return describeRu(ownLabels(s, tongue), tongue);
    const two = s.chains.length > 1;
    const head = two
      ? `Two number machines, ${listOf(s.chains.map((c) => c.label!))}, each read from left to right: a number goes in, each box does its operation to the number in turn, and the last number comes out.`
      : "A number machine, read from left to right: a number goes in, each box does its operation to the number in turn, and the last number comes out.";
    const out = [head];
    for (const c of s.chains) {
      out.push(`${two ? `Machine ${c.label}: ` : ""}${capital(sayChain(c))}.`);
      const lw = Math.max(0, ...s.chains.map((d) => labelWidth(d)));
      const placed = fitChain(c, margin + lw, tongue)!;
      if (placed.some((p) => p.row > 0))
        out.push(
          `${two ? `Machine ${c.label}` : "The chain"} is too long for one row: it turns down at the right and goes on from right to left.`,
        );
    }
    return out.join(" ");
  },
};
