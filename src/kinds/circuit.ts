import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { type Pen, textWidth } from "../pen.ts";
import { isObj, list, type Obj, oneOf, only, type Problems, text } from "../read.ts";
import { colors, faint, ink, outline, soft, textOn } from "../style.ts";
import { n } from "../svg.ts";
import { capital, listOf } from "../words.ts";
import { hop, hopsOf, layout, type Node } from "./circuit-parts.ts";

/**
 * Circuit: switches or buttons on the left, lamps on the right, and between
 * them boxes the current passes through, joined by wires that carry it from
 * left to right. A box is BOTH, on when both wires into it are on; EITHER,
 * on when one of them or both are; NOT, on when its one wire is off; TOGGLE,
 * on when exactly one of its two wires is on, so that flipping either one
 * flips it; or "?", a box of one of the three kinds of two wires, not shown.
 * A switch is on or off and a button pressed or not, or its state is not
 * shown; a lamp is lit or off, or shows "?". A table of trials may stand
 * below, each row a setting of the switches and the lamps it lit. In the
 * style hidden, the wires run under a cover: each lamp is wired to one of
 * the switches and is lit when that switch is on, by the rule `wiring`
 * — any one, or one of its own —, and the trials tell which.
 *
 * The program lays the circuit out itself: the switches in a column on the
 * left, each box in the column after the latest of what feeds it, the lamps
 * in a column on the right, each wire along a row kept clear of every box and
 * up or down a channel between columns, so that no wire crosses a box. A
 * dot marks where a wire branches; where two wires cross, one jumps over the
 * other in a small arch, so that a crossing never looks like a branch.
 *
 * A scene may carry facts, the hidden wiring, and the check proves the
 * trials agree with them; it refuses a wire that goes round in a loop, and a
 * lamp or a trial that the wires do not light as drawn.
 */
export const styles = ["wires", "hidden"] as const;
export type Style = (typeof styles)[number];
export const gateTypes = ["both", "either", "not", "toggle", "ask"] as const;
export type GateType = (typeof gateTypes)[number];
/** The kinds a box "?" may be: those of two wires. */
export const askable = ["both", "either", "toggle"] as const;
export const inputTypes = ["switch", "button"] as const;
export type InputType = (typeof inputTypes)[number];
export const wirings = ["one", "own"] as const;
export type Wiring = (typeof wirings)[number];

/** A wire's start: a switch by its label, or a box by its index among the boxes. */
export type Ref = string | number;
export type Input = { label: string; type?: InputType; on?: boolean };
export type Gate = { type: GateType; from: Ref[] };
export type Lamp = { label: string; from?: Ref; lit?: boolean };
export type Trial = { on: string[]; lit: string[]; ask?: string[] };
export type CircuitScene = {
  kind: "circuit";
  style?: Style;
  inputs: Input[];
  gates?: Gate[];
  lamps: Lamp[];
  trials?: Trial[];
  wiring?: Wiring;
  facts?: { wires: string[] };
};

const mostInputs = 6;
const mostGates = 8;
const mostLamps = 4;
const mostTrials = 6;
const mostDepth = 3;
const widest = 640;

const words: Record<GateType, string> = {
  both: "BOTH",
  either: "EITHER",
  not: "NOT",
  toggle: "TOGGLE",
  ask: "?",
};
const fills: Record<Exclude<GateType, "ask">, keyof typeof colors> = {
  both: "blue",
  either: "green",
  not: "orange",
  toggle: "purple",
};
const rules: Record<Exclude<GateType, "ask">, string> = {
  both: "a BOTH box is on when both wires into it are on",
  either: "an EITHER box is on when one or both of its wires are on",
  not: "a NOT box is on when its one wire is off",
  toggle: "a TOGGLE box is on when exactly one of its two wires is on",
};

/** wordOfType is the word a box shows: BOTH, EITHER, NOT, TOGGLE, or "?" for a box not shown. */
export function wordOfType(type: GateType): string {
  return words[type];
}

export function styleOf(s: { style?: Style }): Style {
  return s.style ?? "wires";
}

/**
 * The circuit as nodes: the switches first, by their index, then the boxes;
 * what feeds each box and each lamp, as nodes; the boxes in an order where
 * each comes after what feeds it; and each node's column.
 */
export type Net = {
  inputs: number;
  from: number[][];
  lampFrom: number[];
  order: number[];
  col: number[];
  depth: number;
};

/** nodeOf finds the node a reference names: a switch by its label, a box by its index. */
export function nodeOf(s: CircuitScene, ref: Ref): number {
  return typeof ref === "number"
    ? s.inputs.length + ref
    : s.inputs.findIndex((i) => i.label === ref);
}

/** netOf reads the wires of a checked scene of the style wires. */
export function netOf(s: CircuitScene): Net {
  const gates = s.gates ?? [];
  const inputs = s.inputs.length;
  const from = gates.map((g) => g.from.map((r) => nodeOf(s, r)));
  const col = [...s.inputs.map(() => 0), ...gates.map(() => -1)];
  const order: number[] = [];
  const colOf = (node: number): number => {
    if (col[node]! >= 0) return col[node]!;
    col[node] = 1 + Math.max(...from[node - inputs]!.map((f) => colOf(f)));
    order.push(node - inputs);
    return col[node]!;
  };
  for (let k = 0; k < gates.length; k++) colOf(inputs + k);
  const depth = Math.max(0, ...col);
  return { inputs, from, lampFrom: s.lamps.map((l) => nodeOf(s, l.from!)), order, col, depth };
}

/** coneOf lists the nodes a node's state comes from: the switches and boxes before it, and itself. */
export function coneOf(net: Net, node: number): Set<number> {
  const out = new Set<number>();
  const visit = (v: number) => {
    if (out.has(v)) return;
    out.add(v);
    if (v >= net.inputs) for (const f of net.from[v - net.inputs]!) visit(f);
  };
  visit(node);
  return out;
}

/** apply is a box's output from its wires. */
export function apply(type: Exclude<GateType, "ask">, ins: readonly boolean[]): boolean {
  if (type === "both") return ins.every((v) => v);
  if (type === "either") return ins.some((v) => v);
  if (type === "not") return !ins[0];
  return ins.filter((v) => v).length % 2 === 1;
}

/**
 * evaluate gives every node's state and every lamp's, from the states of
 * the switches; boxes "?" take the kinds given, in the order of the boxes
 * "?".
 */
export function evaluate(
  s: CircuitScene,
  net: Net,
  on: readonly boolean[],
  asked: readonly Exclude<GateType, "ask">[] = [],
): { nodes: boolean[]; lamps: boolean[] } {
  const gates = s.gates ?? [];
  const nodes = [...on, ...gates.map(() => false)];
  const kinds = kindsOf(s, asked);
  for (const k of net.order)
    nodes[net.inputs + k] = apply(
      kinds[k]!,
      net.from[k]!.map((f) => nodes[f]!),
    );
  return { nodes, lamps: net.lampFrom.map((f) => nodes[f]!) };
}

/** kindsOf is the kind of every box, a box "?" taking the next of the kinds given. */
export function kindsOf(
  s: CircuitScene,
  asked: readonly Exclude<GateType, "ask">[],
): Exclude<GateType, "ask">[] {
  let k = 0;
  return (s.gates ?? []).map((g) => (g.type === "ask" ? (asked[k++] ?? "both") : g.type));
}

/** asks lists the boxes "?", by their index. */
export function asks(s: CircuitScene): number[] {
  return (s.gates ?? []).flatMap((g, k) => (g.type === "ask" ? [k] : []));
}

/** Every way to fill the boxes "?", each a list of kinds in the order of the boxes "?". */
export function fillings(s: CircuitScene): Exclude<GateType, "ask">[][] {
  let out: Exclude<GateType, "ask">[][] = [[]];
  for (const _ of asks(s)) out = out.flatMap((f) => askable.map((k) => [...f, k]));
  return out;
}

/** settingsOf lists every setting of the switches: those known as they are, the others each way. */
export function settingsOf(known: readonly (boolean | undefined)[]): boolean[][] {
  let out: boolean[][] = [[]];
  for (const k of known)
    out = out.flatMap((s) => (k === undefined ? [false, true] : [k]).map((v) => [...s, v]));
  return out;
}

/** A row of a picture or a trial: each switch on, off or unknown, and each lamp lit, off or unknown. */
export type Row = { on: (boolean | undefined)[]; lit: (boolean | undefined)[] };

/** pictureRow is the circuit as drawn: its switches' states and its lamps'. */
export function pictureRow(s: CircuitScene): Row {
  return { on: s.inputs.map((i) => i.on), lit: s.lamps.map((l) => l.lit) };
}

/** trialRow is a trial as its row of the table shows it. */
export function trialRow(s: CircuitScene, t: Trial): Row {
  const ask = t.ask ?? [];
  return {
    on: s.inputs.map((i) => (ask.includes(i.label) ? undefined : t.on.includes(i.label))),
    lit: s.lamps.map((l) => (ask.includes(l.label) ? undefined : t.lit.includes(l.label))),
  };
}

/** The settings of a row's switches under which the wires light its lamps as it shows them. */
export function fitting(
  s: CircuitScene,
  net: Net,
  row: Row,
  asked: readonly Exclude<GateType, "ask">[] = [],
): boolean[][] {
  return settingsOf(row.on).filter((on) => {
    const lamps = evaluate(s, net, on, asked).lamps;
    return row.lit.every((l, i) => l === undefined || l === lamps[i]);
  });
}

/** Every row of the scene: the picture's, then each trial's. */
export function rowsOf(s: CircuitScene): Row[] {
  return [pictureRow(s), ...(s.trials ?? []).map((t) => trialRow(s, t))];
}

/** The fillings of the boxes "?" under which every row has a setting that lights it as shown. */
export function allowed(s: CircuitScene, net: Net): Exclude<GateType, "ask">[][] {
  const rows = rowsOf(s);
  return fillings(s).filter((f) => rows.every((r) => fitting(s, net, r, f).length > 0));
}

/**
 * Every hidden wiring that the rule and the trials allow: for each lamp,
 * the index of its switch. A trial allows a wiring when some setting of
 * its switches with "?" lights its lamps as it shows them.
 */
export function hiddenWirings(s: CircuitScene): number[][] {
  let all: number[][] = [[]];
  for (const _ of s.lamps)
    all = all.flatMap((w) =>
      s.inputs
        .map((_, i) => i)
        .filter((i) => s.wiring !== "own" || !w.includes(i))
        .map((i) => [...w, i]),
    );
  return all.filter((w) =>
    (s.trials ?? []).every((t) => hiddenSettings(w, trialRow(s, t)).length > 0),
  );
}

/** hiddenSettings lists the settings of a row's switches under which a wiring lights it as shown. */
export function hiddenSettings(wires: readonly number[], row: Row): boolean[][] {
  return settingsOf(row.on).filter((on) =>
    row.lit.every((l, i) => l === undefined || l === on[wires[i]!]),
  );
}

// --- the check --------------------------------------------------------------------------------

function checkLabels(
  items: unknown[],
  member: string,
  taken: Set<string>,
  problems: Problems,
): string[] {
  return items.map((item, i) => {
    if (!isObj(item)) return "";
    const label = text(item.label, `${member}[${i}].label`, problems, 3);
    if (label && taken.has(label))
      problems.push(`${member}[${i}].label: "${label}" names a switch or a lamp already`);
    taken.add(label);
    return label;
  });
}

function checkInputs(s: Obj, hidden: boolean, trials: boolean, problems: Problems): string[] {
  const inputs = list(s.inputs, "inputs", problems, 1, mostInputs);
  inputs.forEach((v, i) => {
    const path = `inputs[${i}]`;
    if (!isObj(v)) {
      problems.push(`${path}: must be a switch, as {"label": "A", "on": true}`);
      return;
    }
    only(v, ["label", "type", "on"], path, problems, "a switch");
    if (v.type !== undefined) oneOf(v.type, inputTypes, `${path}.type`, problems);
    if (v.on !== undefined && typeof v.on !== "boolean")
      problems.push(`${path}.on: must be true or false`);
    if (v.on !== undefined && (hidden || trials))
      problems.push(`${path}.on: the trials give the switches' states; leave it out`);
  });
  return checkLabels(inputs, "inputs", new Set(), problems);
}

function checkRef(
  ref: unknown,
  path: string,
  inputs: readonly string[],
  gates: number,
  problems: Problems,
): boolean {
  if (typeof ref === "string") {
    if (inputs.includes(ref)) return true;
    problems.push(`${path}: no switch is labelled ${ref}`);
    return false;
  }
  if (typeof ref === "number" && Number.isInteger(ref) && ref >= 0 && ref < gates) return true;
  problems.push(`${path}: must be a switch's label, or the index of a box from 0 to ${gates - 1}`);
  return false;
}

function checkGates(s: Obj, inputs: readonly string[], problems: Problems): boolean {
  if (s.gates === undefined) return true;
  const gates = list(s.gates, "gates", problems, 1, mostGates);
  let ok = problems.length === 0;
  gates.forEach((g, k) => {
    const path = `gates[${k}]`;
    if (!isObj(g)) {
      problems.push(`${path}: must be a box, as {"type": "both", "from": ["A", "B"]}`);
      ok = false;
      return;
    }
    only(g, ["type", "from"], path, problems, "a box");
    const before = problems.length;
    const type = oneOf(g.type, gateTypes, `${path}.type`, problems);
    const want = type === "not" ? 1 : 2;
    const from = list(g.from, `${path}.from`, problems, want, want);
    if (problems.length > before) {
      ok = false;
      return;
    }
    from.forEach((r, j) => {
      if (!checkRef(r, `${path}.from[${j}]`, inputs, gates.length, problems)) ok = false;
      else if (r === k) {
        problems.push(`${path}.from[${j}]: a box cannot feed itself`);
        ok = false;
      }
    });
    if (from.length === 2 && from[0] === from[1])
      problems.push(`${path}.from[1]: the same wire twice; a box takes two different wires`);
  });
  return ok;
}

function checkLamps(
  s: Obj,
  hidden: boolean,
  trials: boolean,
  inputs: readonly string[],
  problems: Problems,
): string[] {
  const lamps = list(s.lamps, "lamps", problems, 1, mostLamps);
  const gates = Array.isArray(s.gates) ? s.gates.length : 0;
  lamps.forEach((l, i) => {
    const path = `lamps[${i}]`;
    if (!isObj(l)) {
      problems.push(`${path}: must be a lamp, as {"label": "1", "from": 0}`);
      return;
    }
    only(l, ["label", "from", "lit"], path, problems, "a lamp");
    if (l.lit !== undefined && typeof l.lit !== "boolean")
      problems.push(`${path}.lit: must be true or false`);
    if (l.lit !== undefined && (hidden || trials))
      problems.push(`${path}.lit: the trials give the lamps' states; leave it out`);
    if (hidden) {
      if (l.from !== undefined)
        problems.push(`${path}.from: the wires are hidden; the trials tell them`);
    } else if (l.from === undefined)
      problems.push(`${path}.from: must be the switch or the box the lamp is wired to`);
    else checkRef(l.from, `${path}.from`, inputs, gates, problems);
  });
  return checkLabels(lamps, "lamps", new Set(inputs), problems);
}

/** checkWires refuses wires that go round in a loop, and a box whose output leads nowhere. */
function checkWires(s: CircuitScene, problems: Problems): boolean {
  const gates = s.gates ?? [];
  const state = gates.map(() => 0);
  const feeds = (k: number) => gates[k]!.from.filter((r): r is number => typeof r === "number");
  const visit = (k: number): boolean => {
    if (state[k] === 2) return true;
    if (state[k] === 1) return false;
    state[k] = 1;
    const ok = feeds(k).every((f) => visit(f));
    state[k] = 2;
    return ok;
  };
  for (let k = 0; k < gates.length; k++)
    if (state[k] === 0 && !visit(k)) {
      problems.push(`gates[${k}].from: the wires go round in a loop back to this box`);
      return false;
    }
  gates.forEach((_, k) => {
    const used = gates.some((g) => g.from.includes(k)) || s.lamps.some((l) => l.from === k);
    if (!used) problems.push(`gates[${k}]: its output leads nowhere; wire it to a box or a lamp`);
  });
  return true;
}

function checkTrials(
  s: Obj,
  hidden: boolean,
  inputs: readonly string[],
  lamps: readonly string[],
  problems: Problems,
): void {
  if (s.trials === undefined) {
    if (hidden) problems.push("trials: the hidden wires need trials to tell them");
    return;
  }
  list(s.trials, "trials", problems, 1, mostTrials).forEach((t, k) => {
    const path = `trials[${k}]`;
    if (!isObj(t)) {
      problems.push(`${path}: must be a trial, as {"on": ["A"], "lit": ["1"]}`);
      return;
    }
    only(t, ["on", "lit", "ask"], path, problems, "a trial");
    const seen = new Set<string>();
    const read = (member: "on" | "lit" | "ask", names: readonly string[], what: string) => {
      if (t[member] === undefined && member === "ask") return;
      list(t[member], `${path}.${member}`, problems, 0, names.length * 2).forEach((v, j) => {
        if (typeof v !== "string" || !names.includes(v))
          problems.push(`${path}.${member}[${j}]: must be the label of ${what}`);
        else if (seen.has(v)) problems.push(`${path}.${member}[${j}]: ${v} is named twice`);
        seen.add(v as string);
      });
    };
    read("on", inputs, "a switch");
    read("lit", lamps, "a lamp");
    read("ask", [...inputs, ...lamps], "a switch or a lamp");
  });
}

function checkHidden(s: CircuitScene, problems: Problems): void {
  if (s.wiring === undefined) {
    problems.push("wiring: must be one of one, own: how the hidden wires run");
    return;
  }
  if (s.wiring === "own" && s.lamps.length > s.inputs.length)
    problems.push("wiring: more lamps than switches cannot each have a switch of their own");
  if (problems.length > 0) return;
  const all = hiddenWirings(s);
  if (all.length === 0) problems.push("trials: no wiring of the lamps to the switches fits them");
  if (s.facts === undefined) return;
  const f = s.facts as unknown;
  if (!isObj(f)) {
    problems.push("facts: must hold wires, the switch of each lamp in order");
    return;
  }
  only(f, ["wires"], "facts", problems, "the facts");
  const labels = s.inputs.map((i) => i.label);
  const before = problems.length;
  const wires = list(f.wires, "facts.wires", problems, s.lamps.length, s.lamps.length);
  wires.forEach((w, i) => {
    if (typeof w !== "string" || !labels.includes(w))
      problems.push(`facts.wires[${i}]: must be the label of a switch`);
  });
  if (problems.length > before) return;
  const mine = wires.map((w) => labels.indexOf(w as string));
  if (!all.some((w) => w.every((v, i) => v === mine[i])))
    problems.push("facts.wires: the rule and the trials do not allow this wiring");
}

function sayRow(s: CircuitScene, row: Row): string {
  const on = s.inputs.flatMap((v, i) => (row.on[i] ? [v.label] : []));
  return on.length === 0 ? "every switch off" : `${listOf(on)} on`;
}

/** checkStates refuses lamps and trials that the wires do not light as drawn. */
function checkStates(s: CircuitScene, net: Net, problems: Problems): void {
  const picture = pictureRow(s);
  const shown = picture.lit.some((l) => l !== undefined);
  const plain = asks(s).length === 0;
  if (!plain && !shown && !s.trials)
    problems.push('gates: a box "?" needs lamps drawn lit or off, or trials, to tell what it is');
  if (shown) {
    // A lamp whose switches and boxes all show what they are is held to the wires alone.
    const lamps = evaluate(
      s,
      net,
      picture.on.map((o) => o === true),
    ).lamps;
    s.lamps.forEach((l, i) => {
      const from = [...coneOf(net, net.lampFrom[i]!)];
      const told = from.every((v) =>
        v < net.inputs ? picture.on[v] !== undefined : s.gates![v - net.inputs]!.type !== "ask",
      );
      if (told && l.lit !== undefined && l.lit !== lamps[i])
        problems.push(
          `lamps[${i}].lit: with the switches as drawn the lamp is ${lamps[i] ? "lit" : "off"}`,
        );
    });
  }
  (s.trials ?? []).forEach((t, k) => {
    const row = trialRow(s, t);
    if (!plain || row.on.some((o) => o === undefined)) return;
    const lamps = evaluate(s, net, row.on as boolean[]).lamps;
    s.lamps.forEach((l, i) => {
      if (row.lit[i] !== undefined && row.lit[i] !== lamps[i])
        problems.push(
          `trials[${k}].lit: with ${sayRow(s, row)}, lamp ${l.label} is ${lamps[i] ? "lit" : "off"}`,
        );
    });
  });
  if (problems.length > 0) return;
  if (allowed(s, net).length === 0)
    problems.push(
      plain
        ? "lamps: no setting of the switches whose state is not shown lights the lamps as drawn"
        : 'gates: no kind of box in place of "?" lights the lamps and the trials as drawn',
    );
}

// --- the drawing ------------------------------------------------------------------------------

const pitch = 64;
const inputW = 32;
const inputH = 48;
const gateW = 80;
const gateH = 48;
const lampW = 44;
const lampH = 44;
const labelSize = 18;
const cellW = 48;
const cellH = 34;
const firstW = 58;

function labelsWidth(labels: readonly string[]): number {
  return Math.max(...labels.map((l) => textWidth(l, labelSize)));
}

/** The table's width: the column of trials' numbers, the switches, a gap, and the lamps. */
function tableWidth(s: CircuitScene): number {
  return firstW + cellW * s.inputs.length + 12 + cellW * s.lamps.length;
}

/** The plan of a drawing: the layout of the nodes and how far the picture reaches. */
type Plan = {
  x: number[];
  y: number[];
  ways: { net: number; points: { x: number; y: number }[] }[];
  dots: { x: number; y: number }[];
  lampX: number;
  cover?: { x: number; w: number; top: number; bottom: number };
  width: number;
  bottom: number;
};

const coverW = 150;

function planHidden(s: CircuitScene): Plan {
  const left = margin + labelsWidth(s.inputs.map((i) => i.label)) + 12;
  const rows = Math.max(s.inputs.length, s.lamps.length);
  const top = margin + 8;
  const span = (rows - 1) * pitch;
  const at = (count: number, i: number) =>
    top + inputH / 2 + (span - (count - 1) * pitch) / 2 + i * pitch;
  const ys = [
    ...s.inputs.map((_, i) => at(s.inputs.length, i)),
    ...s.lamps.map((_, i) => at(s.lamps.length, i)),
  ];
  const coverX = left + inputW + 40;
  const lampX = coverX + coverW + 40;
  const xs = [...s.inputs.map(() => left + inputW / 2), ...s.lamps.map(() => lampX + lampW / 2)];
  const ways = [
    ...s.inputs.map((_, i) => ({
      net: i,
      points: [
        { x: left + inputW, y: ys[i]! },
        { x: coverX, y: ys[i]! },
      ],
    })),
    ...s.lamps.map((_, i) => ({
      net: s.inputs.length + i,
      points: [
        { x: coverX + coverW, y: ys[s.inputs.length + i]! },
        { x: lampX, y: ys[s.inputs.length + i]! },
      ],
    })),
  ];
  const bottom = top + span + inputH;
  return {
    x: xs,
    y: ys,
    ways,
    dots: [],
    lampX,
    cover: { x: coverX, w: coverW, top: top - 4, bottom: bottom + 4 },
    width: lampX + lampW + 14 + labelsWidth(s.lamps.map((l) => l.label)) + margin,
    bottom: bottom + 4,
  };
}

function planWires(s: CircuitScene, net: Net): Plan {
  const gates = s.gates ?? [];
  const nodes: Node[] = [
    ...s.inputs.map(() => ({ col: 0, w: inputW, h: inputH, from: [] })),
    ...gates.map((_, k) => ({
      col: net.col[net.inputs + k]!,
      w: gateW,
      h: gateH,
      from: net.from[k]!,
    })),
    ...s.lamps.map((_, i) => ({
      col: net.depth + 1,
      w: lampW,
      h: lampH,
      from: [net.lampFrom[i]!],
    })),
  ];
  const widths = [inputW, ...Array.from({ length: net.depth }, () => gateW), lampW];
  const left = margin + labelsWidth(s.inputs.map((i) => i.label)) + 12;
  const laid = layout(nodes, widths, left, pitch);
  const shift = margin + 8 - laid.top;
  const move = (y: number) => y + shift;
  return {
    x: laid.x,
    y: laid.y.map((y) => move(y)),
    ways: laid.ways.map((w) => ({
      net: w.net,
      points: w.points.map((p) => ({ x: p.x, y: move(p.y) })),
    })),
    dots: laid.dots.map((d) => ({ x: d.x, y: move(d.y) })),
    lampX: laid.cols[laid.cols.length - 1]!,
    width: laid.width + 14 + labelsWidth(s.lamps.map((l) => l.label)) + margin,
    bottom: move(laid.bottom),
  };
}

function planOf(s: CircuitScene): Plan {
  return styleOf(s) === "hidden" ? planHidden(s) : planWires(s, netOf(s));
}

/** sizeOf is the picture's size: the circuit, and the table of trials below it. */
function sizeOf(s: CircuitScene, plan: Plan): { width: number; height: number } {
  const table = s.trials ? 2 * cellH + s.trials.length * cellH + 24 : 0;
  return {
    width: Math.max(plan.width, s.trials ? 2 * margin + tableWidth(s) : 0),
    height: plan.bottom + table + margin,
  };
}

/**
 * drawSwitch draws a switch, a plate with a knob that slides up when it is on, or a button, a
 * plate with a round cap, yellow when it is pressed. A state not shown is "?" on the plate or the
 * cap; with the trials giving the states, the plate stands plain: the knob in the middle, the cap
 * white.
 */
function drawSwitch(pen: Pen, input: Input, cx: number, cy: number, plain: boolean): void {
  const on = input.on;
  pen.add('<g class="input">');
  pen.el("rect", {
    x: cx - inputW / 2,
    y: cy - inputH / 2,
    width: inputW,
    height: inputH,
    rx: 7,
    fill: "#ffffff",
    stroke: ink,
    "stroke-width": outline,
  });
  const ask = on === undefined && !plain;
  if (input.type === "button") {
    pen.el("circle", { cx, cy, r: 12, fill: faint });
    pen.el("circle", {
      cx,
      cy: on === true ? cy + 1 : cy - 2,
      r: 10,
      fill: on === true ? colors.yellow.fill : "#ffffff",
      stroke: ink,
      "stroke-width": outline,
    });
    if (ask) pen.text(cx, cy - 2, "?", { size: 15 });
  } else if (ask) pen.text(cx, cy, "?", { size: 20 });
  else {
    pen.el("rect", { x: cx - 4, y: cy - 15, width: 8, height: 30, rx: 4, fill: faint });
    pen.el("circle", {
      cx,
      cy: on === undefined ? cy : on ? cy - 9 : cy + 9,
      r: 9,
      fill: on === true ? colors.yellow.fill : "#ffffff",
      stroke: ink,
      "stroke-width": outline,
    });
  }
  pen.add("</g>");
}

function drawGate(pen: Pen, type: GateType, cx: number, cy: number): void {
  const ask = type === "ask";
  const fill = ask ? "white" : fills[type];
  pen.el("rect", {
    x: cx - gateW / 2,
    y: cy - gateH / 2,
    width: gateW,
    height: gateH,
    rx: 9,
    fill: colors[fill].fill,
    stroke: ink,
    "stroke-width": outline,
    "stroke-dasharray": ask ? "6 4" : undefined,
    class: "gate",
  });
  pen.text(cx, cy, words[type], { size: ask ? 24 : 15, fill: textOn(fill) });
}

/**
 * drawBulb draws a lamp lying on its side, its socket at x on the left, its glass to the right:
 * lit, yellow with rays; off, white; "?" when it shows no state, or plain, with the trials giving
 * the states.
 */
function drawBulb(pen: Pen, x: number, cy: number, lit: boolean | undefined, plain: boolean): void {
  const r = 15;
  const cx = x + 10 + r;
  if (lit === true)
    for (let k = 0; k < 7; k++) {
      const a = (-Math.PI * 3) / 4 + (k * Math.PI * 1.5) / 6;
      pen.el("line", {
        x1: cx + Math.cos(a) * (r + 4),
        y1: cy + Math.sin(a) * (r + 4),
        x2: cx + Math.cos(a) * (r + 10),
        y2: cy + Math.sin(a) * (r + 10),
        stroke: colors.orange.fill,
        "stroke-width": outline,
        "stroke-linecap": "round",
      });
    }
  pen.el("rect", {
    x,
    y: cy - 7,
    width: 11,
    height: 14,
    rx: 2,
    fill: colors.gray.fill,
    stroke: ink,
    "stroke-width": 2,
  });
  pen.el("circle", {
    cx,
    cy,
    r,
    fill: lit === true ? colors.yellow.fill : "#ffffff",
    stroke: ink,
    "stroke-width": outline,
  });
  if (lit === undefined && !plain) {
    pen.text(cx, cy, "?", { size: 18 });
    return;
  }
  // The filament: two wires from the socket, and a zigzag between them.
  pen.el("path", {
    d: `M${n(x + 11)} ${n(cy - 4)}H${n(cx - 5)}l2.5 -5l2.5 9l2.5 -9l2.5 5M${n(x + 11)} ${n(cy + 4)}H${n(cx - 5)}`,
    fill: "none",
    stroke: lit === true ? colors.orange.dark : colors.gray.dark,
    "stroke-width": 1.6,
    "stroke-linejoin": "round",
  });
}

/** drawLight draws a lamp of the table: a round light, yellow with rays when lit, white when off. */
function drawLight(pen: Pen, cx: number, cy: number, lit: boolean): void {
  if (lit)
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4;
      pen.el("line", {
        x1: cx + Math.cos(a) * 11,
        y1: cy + Math.sin(a) * 11,
        x2: cx + Math.cos(a) * 15,
        y2: cy + Math.sin(a) * 15,
        stroke: colors.orange.fill,
        "stroke-width": 2,
        "stroke-linecap": "round",
      });
    }
  pen.el("circle", {
    cx,
    cy,
    r: 8,
    fill: lit ? colors.yellow.fill : "#ffffff",
    stroke: ink,
    "stroke-width": 2,
  });
}

function drawTable(pen: Pen, s: CircuitScene, top: number): void {
  const trials = s.trials!;
  const left = margin;
  const lampLeft = left + firstW + cellW * s.inputs.length + 12;
  const colX = (i: number) => left + firstW + cellW * i + cellW / 2;
  const lampColX = (i: number) => lampLeft + cellW * i + cellW / 2;
  const words = s.inputs.every((i) => i.type === "button") ? "buttons" : "switches";
  pen.text(left + firstW + (cellW * s.inputs.length) / 2, top + cellH / 2, words, {
    size: 14,
    weight: 600,
    fill: colors.gray.dark,
  });
  pen.text(lampLeft + (cellW * s.lamps.length) / 2, top + cellH / 2, "lamps", {
    size: 14,
    weight: 600,
    fill: colors.gray.dark,
  });
  const head = top + cellH;
  pen.text(left + firstW / 2, head + cellH / 2, "trial", { size: 14, weight: 600 });
  s.inputs.forEach((v, i) => {
    pen.text(colX(i), head + cellH / 2, v.label, { size: 17 });
  });
  s.lamps.forEach((l, i) => {
    pen.text(lampColX(i), head + cellH / 2, l.label, { size: 17 });
  });
  const body = head + cellH;
  const bottom = body + trials.length * cellH;
  for (const [x0, x1] of [
    [left, lampLeft - 12],
    [lampLeft, lampLeft + cellW * s.lamps.length],
  ] as const) {
    pen.el("rect", {
      x: x0,
      y: head,
      width: x1 - x0,
      height: bottom - head,
      rx: 6,
      fill: "none",
      stroke: ink,
      "stroke-width": 2,
    });
    pen.el("line", { x1: x0, y1: body, x2: x1, y2: body, stroke: ink, "stroke-width": 2 });
  }
  pen.el("line", {
    x1: left + firstW,
    y1: head,
    x2: left + firstW,
    y2: bottom,
    stroke: faint,
    "stroke-width": 1.5,
  });
  trials.forEach((t, k) => {
    const y = body + k * cellH + cellH / 2;
    if (k > 0)
      for (const [x0, x1] of [
        [left, lampLeft - 12],
        [lampLeft, lampLeft + cellW * s.lamps.length],
      ] as const)
        pen.el("line", {
          x1: x0,
          y1: y - cellH / 2,
          x2: x1,
          y2: y - cellH / 2,
          stroke: faint,
          "stroke-width": 1.5,
        });
    pen.text(left + firstW / 2, y, String(k + 1), { size: 16, weight: 600 });
    const row = trialRow(s, t);
    pen.add('<g class="trial">');
    row.on.forEach((on, i) => {
      if (on === undefined) pen.text(colX(i), y, "?", { size: 18 });
      else if (on) {
        pen.el("rect", {
          x: colX(i) - 19,
          y: y - 12,
          width: 38,
          height: 24,
          rx: 12,
          fill: colors.yellow.fill,
          stroke: ink,
          "stroke-width": 1.5,
        });
        pen.text(colX(i), y, "on", { size: 15 });
      } else pen.text(colX(i), y, "off", { size: 15, weight: 400, fill: colors.gray.dark });
    });
    row.lit.forEach((lit, i) => {
      if (lit === undefined) pen.text(lampColX(i), y, "?", { size: 18 });
      else drawLight(pen, lampColX(i), y, lit);
    });
    pen.add("</g>");
  });
}

/**
 * wirePath is the path of a wire through its points, each level piece
 * jumping in a small arch over the crossings on it.
 */
function wirePath(
  points: readonly { x: number; y: number }[],
  hops: readonly { x: number; y: number }[],
): string {
  let d = `M${n(points[0]!.x)} ${n(points[0]!.y)}`;
  points.slice(1).forEach((b, k) => {
    const a = points[k]!;
    if (a.y === b.y) {
      const dir = Math.sign(b.x - a.x);
      const over = hops
        .filter((h) => h.y === a.y && (h.x - a.x) * dir > 0 && (b.x - h.x) * dir > 0)
        .sort((p, q) => (p.x - q.x) * dir);
      for (const h of over)
        d += `L${n(h.x - dir * hop)} ${n(a.y)}A${hop} ${hop} 0 0 ${dir > 0 ? 1 : 0} ${n(h.x + dir * hop)} ${n(a.y)}`;
    }
    d += `L${n(b.x)} ${n(b.y)}`;
  });
  return d;
}

function drawCircuit(pen: Pen, s: CircuitScene): { width: number; height: number } {
  const plan = planOf(s);
  const hops = hopsOf(plan.ways);
  for (const w of plan.ways)
    pen.el("path", {
      d: wirePath(
        w.points,
        hops.filter((h) => h.net === w.net),
      ),
      fill: "none",
      stroke: ink,
      "stroke-width": outline,
      "stroke-linejoin": "round",
      "stroke-linecap": "round",
      class: "wire",
    });
  for (const d of plan.dots)
    pen.el("circle", { cx: d.x, cy: d.y, r: 4.5, fill: ink, class: "dot" });
  if (plan.cover) {
    const c = plan.cover;
    pen.el("rect", {
      x: c.x,
      y: c.top,
      width: c.w,
      height: c.bottom - c.top,
      rx: 12,
      fill: soft,
      stroke: ink,
      "stroke-width": outline,
      class: "cover",
    });
    pen.text(c.x + c.w / 2, (c.top + c.bottom) / 2, "?", { size: 40, fill: colors.gray.dark });
  }
  s.inputs.forEach((v, i) => {
    drawSwitch(pen, v, plan.x[i]!, plan.y[i]!, s.trials !== undefined);
    pen.text(plan.x[i]! - inputW / 2 - 10, plan.y[i]!, v.label, {
      size: labelSize,
      anchor: "end",
    });
  });
  const gates = styleOf(s) === "hidden" ? [] : (s.gates ?? []);
  gates.forEach((g, k) => {
    const at = s.inputs.length + k;
    drawGate(pen, g.type, plan.x[at]!, plan.y[at]!);
  });
  s.lamps.forEach((l, i) => {
    const at = s.inputs.length + gates.length + i;
    pen.add('<g class="lamp">');
    drawBulb(pen, plan.lampX, plan.y[at]!, l.lit, s.trials !== undefined);
    pen.add("</g>");
    pen.text(plan.lampX + lampW + 14, plan.y[at]!, l.label, { size: labelSize, anchor: "start" });
  });
  if (s.trials) drawTable(pen, s, plan.bottom + 16);
  return sizeOf(s, plan);
}

// --- the words --------------------------------------------------------------------------------

function inputWord(v: Input, many = false): string {
  return `${v.type === "button" ? "button" : "switch"}${many ? (v.type === "button" ? "s" : "es") : ""}`;
}

function stateWord(v: Input, on: boolean): string {
  if (v.type === "button") return on ? "pressed" : "not pressed";
  return on ? "on" : "off";
}

/** kindsWord names the inputs: switches, buttons, or switches and buttons. */
function kindsWord(s: CircuitScene): string {
  if (s.inputs.every((v) => v.type === "button")) return "buttons";
  return s.inputs.some((v) => v.type === "button") ? "switches and buttons" : "switches";
}

/**
 * sayInputs says the switches' states in order, those of one kind and one
 * state together: "switches A and C are on, switch B is off".
 */
function sayInputs(s: CircuitScene): string {
  const parts: { word: string; labels: string[]; state: string }[] = [];
  for (const v of s.inputs) {
    const state = v.on === undefined ? "show no state" : stateWord(v, v.on);
    const last = parts[parts.length - 1];
    if (last && last.state === state && last.word === inputWord(v)) last.labels.push(v.label);
    else parts.push({ word: inputWord(v), labels: [v.label], state });
  }
  return listOf(
    parts.map((p) => {
      const many = p.labels.length > 1;
      const verb =
        p.state === "show no state"
          ? many
            ? "show no state"
            : "shows no state"
          : `${many ? "are" : "is"} ${p.state}`;
      return `${p.word}${many ? (p.word === "button" ? "s" : "es") : ""} ${listOf(p.labels)} ${verb}`;
    }),
  );
}

function sayRef(s: CircuitScene, ref: Ref): string {
  if (typeof ref === "number") return `box ${ref + 1}`;
  const v = s.inputs.find((i) => i.label === ref)!;
  return `${inputWord(v)} ${v.label}`;
}

function sayLamp(s: CircuitScene, l: Lamp, plain: boolean): string {
  const state = plain
    ? ""
    : l.lit === undefined
      ? " and shows a question mark"
      : l.lit
        ? " and is lit"
        : " and is off";
  return `lamp ${l.label} takes the wire from ${sayRef(s, l.from!)}${state}`;
}

function sayTrial(s: CircuitScene, t: Trial, k: number): string {
  const row = trialRow(s, t);
  const ins = s.inputs.map((v, i) =>
    row.on[i] === undefined
      ? `${v.label} a question mark`
      : `${v.label} ${stateWord(v, row.on[i]!)}`,
  );
  const lamps = s.lamps.map((l, i) =>
    row.lit[i] === undefined
      ? `lamp ${l.label} a question mark`
      : `lamp ${l.label} ${row.lit[i] ? "lit" : "off"}`,
  );
  return `Trial ${k + 1}: ${ins.join(", ")}; ${lamps.join(", ")}.`;
}

function describeWires(s: CircuitScene): string[] {
  const gates = s.gates ?? [];
  const plain = s.trials !== undefined;
  const kinds = kindsWord(s);
  const out = [
    `A circuit: the current runs along wires from the ${kinds} on the left${gates.length > 0 ? ", through boxes," : ""} to the lamps on the right.`,
    plain
      ? `${capital(kinds)} ${listOf(s.inputs.map((v) => v.label))}, their states in the table.`
      : `${capital(sayInputs(s))}.`,
  ];
  const used = gateTypes.filter(
    (t): t is Exclude<GateType, "ask"> => t !== "ask" && gates.some((g) => g.type === t),
  );
  if (used.length > 0) out.push(`${capital(used.map((t) => rules[t]).join("; "))}.`);
  if (gates.some((g) => g.type === "ask"))
    out.push(
      "A box with a question mark is a BOTH, an EITHER or a TOGGLE box, its word not shown.",
    );
  gates.forEach((g, k) => {
    const word = g.type === "ask" ? "with a question mark" : g.type.toUpperCase();
    out.push(
      `Box ${k + 1}, ${word}, takes the ${g.from.length === 1 ? "wire" : "wires"} from ${listOf(g.from.map((r) => sayRef(s, r)))}.`,
    );
  });
  out.push(`${capital(s.lamps.map((l) => sayLamp(s, l, plain)).join("; "))}.`);
  return out;
}

function describeHidden(s: CircuitScene): string[] {
  const kinds = kindsWord(s);
  const one = kinds === "buttons" ? "button" : "switch";
  return [
    `${capital(kinds)} ${listOf(s.inputs.map((v) => v.label))} on the left are joined to lamps ${listOf(s.lamps.map((l) => l.label))} on the right by wires under a cover, which hides them.`,
    `Each lamp is wired to one of the ${kinds === "buttons" ? "buttons" : "switches"} and is lit exactly when that ${one} is ${one === "button" ? "pressed" : "on"}${s.wiring === "own" ? `; no two lamps share a ${one}` : `; two lamps may share a ${one}`}.`,
  ];
}

function describeCircuit(s: CircuitScene): string {
  const out = styleOf(s) === "hidden" ? describeHidden(s) : describeWires(s);
  if (s.trials)
    out.push(
      `A table below shows ${s.trials.length === 1 ? "one trial" : `${s.trials.length} trials`}, one row each.`,
      ...s.trials.map((t, k) => sayTrial(s, t, k)),
    );
  return out.join(" ");
}

export const circuit: Kind = {
  kind: "circuit",
  members: ["kind", "style", "inputs", "gates", "lamps", "trials", "wiring", "facts"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    const before = problems.length;
    if (scene.style !== undefined) oneOf(scene.style, styles, "style", problems);
    const hidden = scene.style === "hidden";
    const trials = scene.trials !== undefined;
    if (hidden && scene.gates !== undefined)
      problems.push("gates: the wires are hidden; a hidden circuit shows no boxes");
    if (!hidden && scene.wiring !== undefined)
      problems.push('wiring: only the style "hidden" has a rule of hidden wires');
    if (!hidden && scene.facts !== undefined)
      problems.push('facts: only the style "hidden" hides its wires');
    if (hidden && scene.wiring !== undefined) oneOf(scene.wiring, wirings, "wiring", problems);
    const inputs = checkInputs(scene, hidden, trials, problems);
    const gatesOk = hidden || checkGates(scene, inputs, problems);
    const lamps = checkLamps(scene, hidden, trials, inputs, problems);
    checkTrials(scene, hidden, inputs, lamps, problems);
    if (problems.length > before) return;
    const s = scene as unknown as CircuitScene;
    if (hidden) {
      checkHidden(s, problems);
    } else {
      if (!gatesOk || !checkWires(s, problems) || problems.length > before) return;
      const net = netOf(s);
      if (net.depth > mostDepth) {
        const deep = net.col.findIndex((c) => c > mostDepth);
        problems.push(
          `gates[${deep - net.inputs}]: more than ${mostDepth} boxes in a row from a switch; at most ${mostDepth}`,
        );
        return;
      }
      checkStates(s, net, problems);
    }
    if (problems.length > before) return;
    const { width } = sizeOf(s, planOf(s));
    if (width > widest)
      problems.push(
        `scene: the circuit would be ${Math.round(width)} px wide, more than ${widest}; use fewer boxes in a row or shorter labels`,
      );
  },
  draw(scene: Obj, pen: Pen) {
    return drawCircuit(pen, scene as unknown as CircuitScene);
  },
  describe(scene: Obj) {
    return describeCircuit(scene as unknown as CircuitScene);
  },
};
