import {
  allowed,
  asks,
  type CircuitScene,
  coneOf,
  evaluate,
  fitting,
  hiddenSettings,
  hiddenWirings,
  type Net,
  netOf,
  pictureRow,
  type Row,
  styleOf,
  trialRow,
  wordOfType,
} from "../kinds/circuit.ts";
import { int, type Problems } from "../read.ts";
import { listOf } from "../words.ts";
import {
  noScene,
  nothing,
  type Offered,
  type Proof,
  type Solver,
  solved,
  unsolved,
  type Value,
} from "./proof.ts";
import { askOf, flagOf, noGivens, refOf, sceneless } from "./question.ts";

/**
 * The questions of a circuit of switches, boxes and lamps. A lamp is named
 * by its label, or by its index among the lamps; a box by its number from 1,
 * as the words name it; a trial by its number from 1, its row of the table.
 * A set of switches — those on in a setting — is a text, their labels in
 * the order of the switches joined by "and", "A and C" or "A, B and C", or
 * "none". A button pressed is a switch on.
 *
 * Of a circuit whose switches show their states, its boxes all shown:
 *
 * - `lit`: whether `lamp`, which shows a question mark, is lit, a truth.
 * - `count-lit`: how many lamps are lit, every lamp showing a question
 *   mark, a number.
 * - `flip`: which one switch, flipped alone, changes `lamp` — lights it if it
 *   is off, puts it out if it is lit —, a text, its label; "it cannot be
 *   told" when several do, and no answer when none does.
 * - `count-flips`: how many of the switches, each flipped alone, change
 *   `lamp`, a number.
 *
 * Of a circuit whose switches show no state, or only some of them, each
 * such switch set either way, every lamp drawn lit or off staying so:
 *
 * - `count-settings`: how many settings light `lamp` — with `lit` false,
 *   leave it off; with no lamp, keep the lamps as drawn —, a number.
 * - `fewest-on`: the fewest switches on in a setting that lights `lamp`, a
 *   number; no answer when none does.
 * - `which-on`: the switches on in the one setting that lights `lamp`, or
 *   with no lamp keeps the lamps as drawn, a text; "it cannot be told" when
 *   several settings do, those settings its candidates.
 * - `which-lights`: which of the task's options, each a setting named by
 *   the switches on, the others off, lights `lamp` — with `lit` false,
 *   leaves it off —, a text, the option's; "it cannot be told" when several
 *   options do.
 *
 * Of a table of trials, its question marks told by the rest of the table:
 *
 * - `trial-lamp`: whether `lamp` was lit in trial `trial`, where the table
 *   shows a question mark, a truth.
 * - `trial-on`: which switches were on in trial `trial`, whose row shows a
 *   question mark for some of them, a text.
 * - `box`: what the box `box`, which shows a question mark, is, a text:
 *   "BOTH", "EITHER" or "TOGGLE".
 * - `drives`: in a hidden circuit, which switch `lamp` is wired to, a text,
 *   its label.
 * - `count-wirings`: in a hidden circuit, how many wirings of the lamps to
 *   the switches the rule and the trials allow, a number.
 *
 * Every setting of up to 6 switches is tried (64), with every kind of up to
 * 8 boxes "?" (at most 3 to the power of 8), and every hidden wiring of up
 * to 4 lamps to 6 switches (1296): the search is bounded by those.
 */
export type CircuitQuestion =
  | { ask: "lit" | "flip" | "count-flips" | "drives"; lamp: LampRef }
  | { ask: "count-lit" | "count-wirings" }
  | { ask: "count-settings" | "which-lights"; lamp?: LampRef; lit?: boolean }
  | { ask: "fewest-on" | "which-on"; lamp?: LampRef }
  | { ask: "trial-lamp"; trial: number; lamp: LampRef }
  | { ask: "trial-on"; trial: number }
  | { ask: "box"; box: number };

/** A lamp's label, or its index among the lamps. */
type LampRef = string | number;

const members = {
  lit: ["lamp"],
  "count-lit": [],
  flip: ["lamp"],
  "count-flips": ["lamp"],
  "count-settings": ["lamp", "lit"],
  "fewest-on": ["lamp"],
  "which-on": ["lamp"],
  "which-lights": ["lamp", "lit"],
  "trial-lamp": ["trial", "lamp"],
  "trial-on": ["trial"],
  box: ["box"],
  drives: ["lamp"],
  "count-wirings": [],
} as const;
type Ask = keyof typeof members;

/** The asks of a circuit whose switches show their states. */
const known: readonly Ask[] = ["lit", "count-lit", "flip", "count-flips"];
/** The asks of a circuit whose switches are set every way. */
const settings: readonly Ask[] = ["count-settings", "fewest-on", "which-on", "which-lights"];

// --- the check --------------------------------------------------------------------------------

function lampOf(scene: CircuitScene, ref: unknown, problems: Problems): number | undefined {
  return refOf(
    ref,
    scene.lamps.map((l) => l.label),
    "lamps",
    "question.lamp",
    problems,
  );
}

/** setOf reads a text that names switches, as "A and C" or "none", as their indexes, or undefined. */
export function setOf(scene: CircuitScene, words: string): number[] | undefined {
  if (words === "none") return [];
  const names = words.split(/, | and /);
  const at = names.map((w) => scene.inputs.findIndex((v) => v.label === w));
  if (at.some((i) => i < 0) || new Set(at).size < at.length) return undefined;
  return at.sort((a, b) => a - b);
}

/** setText names the switches on in a setting: their labels, or "none". */
function setText(scene: CircuitScene, on: readonly boolean[]): string {
  const labels = scene.inputs.flatMap((v, i) => (on[i] ? [v.label] : []));
  return labels.length === 0 ? "none" : listOf(labels);
}

function checkKnown(ask: Ask, lamp: number | undefined, scene: CircuitScene, problems: Problems) {
  if (scene.trials) {
    problems.push(`trials: ${ask} reads the switches as drawn; leave the trials out`);
    return;
  }
  const net = netOf(scene);
  const lamps = lamp === undefined ? scene.lamps.map((_, i) => i) : [lamp];
  const flips = ask === "flip" || ask === "count-flips";
  const nodes = new Set(lamps.flatMap((i) => [...coneOf(net, net.lampFrom[i]!)]));
  scene.inputs.forEach((v, i) => {
    if ((flips || nodes.has(i)) && v.on === undefined)
      problems.push(`inputs[${i}].on: ${ask} reads the state of every switch it needs`);
  });
  for (const k of asks(scene))
    if (nodes.has(net.inputs + k))
      problems.push(`gates[${k}].type: ${ask} reads boxes that show their word`);
  if (!flips)
    for (const i of lamps)
      if (scene.lamps[i]!.lit !== undefined)
        problems.push(
          `lamps[${i}].lit: the lamp is drawn ${scene.lamps[i]!.lit ? "lit" : "off"}; ${ask} asks of lamps with a question mark`,
        );
}

function checkSettings(
  ask: Ask,
  q: Record<string, unknown>,
  lamp: number | undefined,
  scene: CircuitScene,
  offered: Offered,
  problems: Problems,
) {
  if (scene.trials) {
    problems.push(`trials: ${ask} sets the switches drawn; leave the trials out`);
    return;
  }
  if (asks(scene).length > 0)
    problems.push(`gates: ${ask} reads boxes that show their word, and one shows a question mark`);
  if (scene.inputs.every((v) => v.on !== undefined))
    problems.push(`inputs: ${ask} sets switches that show no state, and every one shows its state`);
  if (ask === "which-lights")
    scene.inputs.forEach((v, i) => {
      if (v.on !== undefined)
        problems.push(`inputs[${i}].on: which-lights sets every switch by the options`);
    });
  if (lamp !== undefined && scene.lamps[lamp]!.lit !== undefined)
    problems.push(
      `question.lamp: lamp ${scene.lamps[lamp]!.label} is drawn ${scene.lamps[lamp]!.lit ? "lit" : "off"}; ask of a lamp with a question mark`,
    );
  if (lamp === undefined && (ask === "fewest-on" || ask === "which-lights"))
    problems.push(`question.lamp: ${ask} names the lamp to light`);
  if (lamp === undefined && scene.lamps.every((l) => l.lit === undefined))
    problems.push(`question.lamp: ${ask} with no lamp keeps the lamps as drawn, and none is drawn`);
  flagOf(q.lit, "question.lit", problems);
  if (ask !== "which-lights") return;
  offered.options.forEach((o, i) => {
    if ("undecided" in o) return;
    if (!("text" in o) || setOf(scene, o.text) === undefined)
      problems.push(
        `options[${i}]: which-lights reads options that name the switches on, as {"text": "A and C"} or {"text": "none"}`,
      );
  });
}

function checkTrial(
  ask: Ask,
  q: Record<string, unknown>,
  scene: CircuitScene,
  problems: Problems,
): void {
  if (!scene.trials) {
    problems.push(`trials: ${ask} reads a table of trials, and there is none`);
    return;
  }
  const before = problems.length;
  const k = int(q.trial, "question.trial", problems, 1, scene.trials.length);
  if (problems.length > before) return;
  const row = trialRow(scene, scene.trials[k - 1]!);
  if (ask === "trial-on" && row.on.every((o) => o !== undefined))
    problems.push(
      `question.trial: trial ${k} shows every switch; ask of a row with a question mark`,
    );
  if (ask !== "trial-lamp") return;
  const lamp = lampOf(scene, q.lamp, problems);
  if (lamp !== undefined && row.lit[lamp] !== undefined)
    problems.push(
      `question.lamp: trial ${k} shows lamp ${scene.lamps[lamp]!.label} ${row.lit[lamp] ? "lit" : "off"}; ask of a question mark`,
    );
}

function check(
  question: unknown,
  givens: unknown,
  scene: CircuitScene | undefined,
  offered: Offered = nothing,
): string[] {
  const problems: Problems = [];
  noGivens(givens, problems);
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  if (!scene) {
    sceneless(ask, "a scene of a circuit", problems);
    return problems;
  }
  const hidden = styleOf(scene) === "hidden";
  const hiddenOnly = ask === "drives" || ask === "count-wirings";
  const ofTrials = ask === "trial-lamp" || ask === "trial-on";
  if (hidden && !hiddenOnly && !ofTrials) {
    problems.push(`style: ${ask} reads the wires, and these are hidden`);
    return problems;
  }
  if (!hidden && hiddenOnly) {
    problems.push(`style: ${ask} reads hidden wires, in the style "hidden"`);
    return problems;
  }
  const takesLamp = (members[ask] as readonly string[]).includes("lamp");
  const needsLamp = takesLamp && !settings.includes(ask);
  if (ofTrials) {
    checkTrial(ask, q, scene, problems);
    return problems;
  }
  const lamp =
    takesLamp && (needsLamp || q.lamp !== undefined) ? lampOf(scene, q.lamp, problems) : undefined;
  if (problems.length > 0) return problems;
  if (known.includes(ask)) checkKnown(ask, lamp, scene, problems);
  else if (settings.includes(ask)) checkSettings(ask, q, lamp, scene, offered, problems);
  else if (ask === "box") {
    const before = problems.length;
    const box = int(q.box, "question.box", problems, 1, (scene.gates ?? []).length || 1);
    if (problems.length === before && scene.gates?.[box - 1]?.type !== "ask")
      problems.push(`question.box: box ${box} shows its word; ask of a box with a question mark`);
  }
  return problems;
}

// --- the answers ------------------------------------------------------------------------------

const all = (prefix: string, count: number) =>
  Array.from({ length: count }, (_, i) => `${prefix}[${i}]`);

/** everything is every member of the scene that carries a fact. */
function everything(scene: CircuitScene): string[] {
  return [
    ...all("inputs", scene.inputs.length),
    ...all("gates", (scene.gates ?? []).length),
    ...all("lamps", scene.lamps.length),
    ...all("trials", (scene.trials ?? []).length),
  ];
}

/** coneReads names the members a lamp's state comes from: its switches, its boxes, the lamp. */
function coneReads(net: Net, lamps: readonly number[]): string[] {
  const nodes = [...new Set(lamps.flatMap((i) => [...coneOf(net, net.lampFrom[i]!)]))].sort(
    (a, b) => a - b,
  );
  return [
    ...nodes.map((v) => (v < net.inputs ? `inputs[${v}]` : `gates[${v - net.inputs}]`)),
    ...lamps.map((i) => `lamps[${i}]`),
  ];
}

/** decide proves the one value among candidates, or says it cannot be told. */
function decide(values: readonly Value[], why: string, reads: string[]): Proof {
  const seen = new Map<string, Value>();
  for (const v of values) seen.set(JSON.stringify(v), v);
  const distinct = [...seen.values()];
  if (distinct.length === 1) return solved(distinct[0]!, reads);
  return unsolved(distinct.length === 0 ? `no ${why}` : `more than one ${why}`, reads, distinct);
}

function solveKnown(scene: CircuitScene, question: CircuitQuestion, lamp: number | undefined) {
  const net = netOf(scene);
  const on = scene.inputs.map((v) => v.on === true);
  const lamps = evaluate(scene, net, on).lamps;
  if (question.ask === "count-lit")
    return solved(
      { number: lamps.filter((l) => l).length },
      coneReads(
        net,
        scene.lamps.map((_, i) => i),
      ),
    );
  const i = lamp!;
  if (question.ask === "lit") return solved({ truth: lamps[i]! }, coneReads(net, [i]));
  const reads = [...all("inputs", scene.inputs.length), ...coneReads(net, [i])];
  const changing = scene.inputs.flatMap((v, j) => {
    const flipped = on.map((o, k) => (k === j ? !o : o));
    return evaluate(scene, net, flipped).lamps[i] === lamps[i] ? [] : [v.label];
  });
  if (question.ask === "count-flips")
    return solved({ number: changing.length }, [...new Set(reads)]);
  return decide(
    changing.map((text) => ({ text })),
    "switch flipped alone changes the lamp",
    [...new Set(reads)],
  );
}

function solveSettings(
  scene: CircuitScene,
  question: CircuitQuestion,
  lamp: number | undefined,
  offered: Offered,
) {
  const net = netOf(scene);
  const reads = everything(scene);
  const want = (question as { lit?: boolean }).lit ?? true;
  const row: Row = pictureRow(scene);
  if (lamp !== undefined) row.lit[lamp] = want;
  if (question.ask === "which-lights") {
    const hits = offered.options.flatMap((o) => {
      if (!("text" in o)) return [];
      const on = scene.inputs.map((_, i) => setOf(scene, o.text)!.includes(i));
      return evaluate(scene, net, on).lamps[lamp!] === want ? [{ text: o.text }] : [];
    });
    return decide(hits, `option ${want ? "lights" : "leaves off"} the lamp`, reads);
  }
  const fit = fitting(scene, net, row);
  if (question.ask === "count-settings") return solved({ number: fit.length }, reads);
  if (question.ask === "fewest-on") {
    if (fit.length === 0) return unsolved("no setting lights the lamp", reads);
    return solved({ number: Math.min(...fit.map((on) => on.filter((o) => o).length)) }, reads);
  }
  return decide(
    fit.map((on) => ({ text: setText(scene, on) })),
    "setting fits",
    reads,
  );
}

function solveTrials(scene: CircuitScene, question: CircuitQuestion) {
  const reads = everything(scene);
  if (question.ask === "count-wirings")
    return solved({ number: hiddenWirings(scene).length }, reads);
  if (question.ask === "drives") {
    const i = lampIndex(scene, question.lamp);
    return decide(
      hiddenWirings(scene).map((w) => ({ text: scene.inputs[w[i]!]!.label })),
      "switch fits the trials",
      reads,
    );
  }
  if (question.ask === "box") {
    const at = asks(scene).indexOf(question.box - 1);
    return decide(
      allowed(scene, netOf(scene)).map((f) => ({ text: wordOfType(f[at]!) })),
      "kind of box fits",
      reads,
    );
  }
  const q = question as { trial: number; lamp?: LampRef };
  const row = trialRow(scene, scene.trials![q.trial - 1]!);
  const worlds: boolean[][] = [];
  const lamps: boolean[] = [];
  const i = q.lamp === undefined ? -1 : lampIndex(scene, q.lamp);
  if (styleOf(scene) === "hidden")
    for (const w of hiddenWirings(scene))
      for (const on of hiddenSettings(w, row)) {
        worlds.push(on);
        if (i >= 0) lamps.push(on[w[i]!]!);
      }
  else {
    const net = netOf(scene);
    for (const f of allowed(scene, net))
      for (const on of fitting(scene, net, row, f)) {
        worlds.push(on);
        if (i >= 0) lamps.push(evaluate(scene, net, on, f).lamps[i]!);
      }
  }
  if (question.ask === "trial-lamp")
    return decide(
      lamps.map((truth) => ({ truth })),
      "state fits the table",
      reads,
    );
  return decide(
    worlds.map((on) => ({ text: setText(scene, on) })),
    "setting fits the table",
    reads,
  );
}

function lampIndex(scene: CircuitScene, ref: LampRef): number {
  return typeof ref === "number" ? ref : scene.lamps.findIndex((l) => l.label === ref);
}

function solve(
  scene: CircuitScene | undefined,
  question: CircuitQuestion,
  _givens: unknown,
  offered: Offered = nothing,
): Proof {
  if (!scene) return noScene;
  const ref = (question as { lamp?: LampRef }).lamp;
  const lamp = ref === undefined ? undefined : lampIndex(scene, ref);
  if (known.includes(question.ask)) return solveKnown(scene, question, lamp);
  if (settings.includes(question.ask)) return solveSettings(scene, question, lamp, offered);
  return solveTrials(scene, question);
}

/** The facts of a circuit are every switch, box, lamp and trial. */
function facts(scene: CircuitScene): string[] {
  return everything(scene);
}

/** circuitSolver answers the questions of CircuitQuestion about circuits. */
export const circuitSolver: Solver<CircuitScene, CircuitQuestion, Record<string, never>> = {
  name: "circuit",
  kinds: ["circuit"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
