import {
  type Asked,
  askedOf,
  type BarsScene,
  equationsOf,
  evaluate,
  factValues,
  fixedAsk,
  lengthTerms,
  minus,
  type Panel,
  panelOf,
  panels,
  prefix,
  type Which,
} from "../kinds/bars-parts.ts";
import {
  add,
  div,
  type Equation,
  mul,
  neg,
  type Rat,
  rat,
  ratioBy,
  reduce,
  type Solved,
  same,
  sign,
  sub,
  toNumber,
} from "../kinds/exact.ts";
import { type Obj, oneOf, type Problems } from "../read.ts";
import { listOf } from "../words.ts";
import { noScene, type Offered, type Proof, type Solver, solved, unsolved } from "./proof.ts";
import { askOf, noGivens, refOf, sceneless } from "./question.ts";
import { checkWritten } from "./written.ts";

/** A bar of a picture, by its index in the picture's bars or by its label. */
export type BarRef = number | string;
/** The picture a question reads: the first, or the only one, before; or the one after the moves. */
export type When = "before" | "after";

/**
 * The questions about bar models. Each reads what the picture shows as
 * equations in the values of its parts — every number on a part, a brace or
 * the total, the line at the mean, which says that all the bars together are
 * its label as many times as there are bars, every dashed line that puts ends
 * in line, every move, and each bar after as the same bar before less what it gives and with what it
 * gets —, solves them exactly, by elimination, and answers only what they
 * fix. A bar is named by of — its index in its picture, or its label —, the
 * picture by when, before when not given. A bar holds its parts but for the
 * dashed ones.
 *
 * - `value`: the number the one "?" of the picture stands for; of a "?%", the percent.
 * - `unit`: what one unit of the picture is worth.
 * - `bar`: how much the bar of holds.
 * - `difference`: how much more one of the two bars of holds than the other.
 * - `total`: how much all the bars of the picture hold together.
 * - `most`: the label of the bar of the picture that holds the most, a text.
 * - `ratio`: how much the first bar of holds to how much the second does, in the fewest whole parts,
 *   a text with a space on each side of the colon, "8 : 15"; so "15 : 8" is another answer. of names
 *   two different bars of the picture when says. A number is needed only where the units alone do
 *   not fix the ratio. Refused: a ratio with a number above 100, and two options that write one
 *   ratio, as "4 : 6" beside "2 : 3".
 *
 * Every question but value reads a picture with no "?". When the numbers
 * shown leave the answer open, the candidates are what it comes to with
 * every value they leave free set alike — to 1, 2, 3, 4, 5, 10, 20, 50 and
 * 100 in turn —, each time every part, unit and move above 0; of a ratio,
 * also set unlike. Where fewer than two come of that, each free value is
 * also moved off its value by the facts, by as much to either side.
 */
export type BarsQuestion =
  | { ask: "value" }
  | { ask: "unit" | "total" | "most"; when?: When }
  | { ask: "bar"; of: BarRef; when?: When }
  | { ask: "difference" | "ratio"; of: [BarRef, BarRef]; when?: When };

const members = {
  value: [],
  unit: ["when"],
  total: ["when"],
  most: ["when"],
  bar: ["of", "when"],
  difference: ["of", "when"],
  ratio: ["of", "when"],
} as const;

const whens = ["before", "after"] as const;
/** The values the free unknowns all take in turn, for the candidates of an open question. */
const trials = [1, 2, 3, 4, 5, 10, 20, 50, 100];
/** The largest number of a ratio. */
const ratioMost = 100;

type Terms = [string, Rat][];

const whichOf = (q: Obj): Which => (q.when === "after" ? "after" : "bars");
const unitName = (w: Which) => `${w}:unit`;

function barRef(ref: unknown, p: Panel, w: Which, path: string, problems: Problems) {
  return refOf(
    ref,
    p.bars.map((b) => b.label),
    `${prefix(w)}bars`,
    path,
    problems,
  );
}

/** checkPair reads the two bars of a question that compares them. */
function checkPair(
  of: unknown,
  p: Panel,
  w: Which,
  problems: Problems,
): [number, number] | undefined {
  if (!Array.isArray(of) || of.length !== 2) {
    problems.push('question.of: must name two bars, as ["Ann", "Ben"]');
    return undefined;
  }
  const a = barRef(of[0], p, w, "question.of[0]", problems);
  const b = barRef(of[1], p, w, "question.of[1]", problems);
  if (a === undefined || b === undefined) return undefined;
  if (a !== b) return [a, b];
  problems.push("question.of: names one bar twice");
  return undefined;
}

function check(
  question: unknown,
  givens: unknown,
  scene: BarsScene | undefined,
  offered?: Offered,
): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  noGivens(givens, problems);
  if (!scene) {
    sceneless(ask, "a scene of bars, a bar model", problems);
    return problems;
  }
  if (q.when !== undefined) oneOf(q.when, whens, "question.when", problems);
  if (q.when === "after" && !scene.after)
    problems.push("question.when: the scene draws no picture after");
  if (problems.length > 0) return problems;
  const w = whichOf(q);
  const p = panelOf(scene, w);
  const asked = askedOf(scene);
  if (ask === "value") {
    if (asked.length === 0)
      problems.push("bars: no part, brace or total shows a question mark; value answers one");
    return problems;
  }
  if (asked.length > 0)
    problems.push(
      `${asked[0]!.path}.label: shows a question mark; a picture that asks with one is asked value`,
    );
  if (ask === "unit" && !p.bars.some((b) => b.parts.some((part) => part.units !== undefined)))
    problems.push(`${prefix(w)}bars: no part of the picture is drawn in units`);
  if (ask === "bar") barRef(q.of, p, w, "question.of", problems);
  if (ask === "difference") checkPair(q.of, p, w, problems);
  if (ask === "ratio") {
    checkWritten("ratio", offered, problems);
    const pair = checkPair(q.of, p, w, problems);
    if (problems.length > 0 || !pair) return problems;
    const { value } = ratioOf(scene, w, pair);
    if (value && (value.n > ratioMost || value.d > ratioMost))
      problems.push(
        `question.of: the two bars are ${sayRatio(value)}; a ratio has no number above ${ratioMost}`,
      );
  }
  if ((ask === "total" || ask === "most") && p.bars.length < 2)
    problems.push(`${prefix(w)}bars: ${ask} needs two bars or more`);
  if (ask === "most") {
    const labels = p.bars.map((b) => b.label);
    if (labels.includes(undefined) || new Set(labels).size < labels.length)
      problems.push(
        `${prefix(w)}bars: most answers with a bar's label; give every bar one of its own`,
      );
  }
  return problems;
}

/** The unknowns a sum of terms reads. */
const namesOf = (terms: readonly [string, Rat][]) => terms.map(([k]) => k);

/**
 * component gathers what a question reads: the equations that share an
 * unknown with what it asks, and those that share one with them, and so on.
 */
function component(s: BarsScene, target: Terms): { path: string; eq: Equation }[] {
  const all = equationsOf(s);
  const names = new Set(namesOf(target));
  const taken = new Set<number>();
  let grew = true;
  while (grew) {
    grew = false;
    all.forEach((e, i) => {
      if (taken.has(i) || ![...e.eq.terms.keys()].some((k) => names.has(k))) return;
      taken.add(i);
      for (const k of e.eq.terms.keys()) names.add(k);
      grew = true;
    });
  }
  return all.filter((_, i) => taken.has(i));
}

/** readsOf names what the equations read, and every part in units of a picture whose unit they or the question read. */
function readsOf(
  s: BarsScene,
  eqs: { path: string; eq: Equation }[],
  asked: string[],
  also: string[],
): string[] {
  const reads = new Set([...also, ...eqs.map((e) => e.path)]);
  const names = new Set([...asked, ...eqs.flatMap((e) => [...e.eq.terms.keys()])]);
  for (const w of panels(s)) {
    if (!names.has(unitName(w))) continue;
    panelOf(s, w).bars.forEach((bar, i) => {
      bar.parts.forEach((part, j) => {
        if (part.units !== undefined) reads.add(`${prefix(w)}bars[${i}].parts[${j}]`);
      });
    });
  }
  return [...reads];
}

const freeOf = (solvedSet: Solved, names: string[]) =>
  names.filter((k) => !solvedSet.pivots.includes(k));

/** inTurn sets every free unknown to each trial in turn: alike, or each a step of trials past the one before. */
const inTurn = (free: string[], step = 0): Map<string, Rat>[] =>
  trials.map(
    (_, t) => new Map(free.map((k, i) => [k, rat(trials[(t + i * step) % trials.length]!)])),
  );

/** aroundFacts sets every free unknown to its value by the facts, and moves one of them off it by each trial. */
function aroundFacts(s: BarsScene, free: string[]): Map<string, Rat>[] {
  const facts = factValues(s);
  const moved = free.flatMap((k) =>
    trials.flatMap((t) => [t, -t].map((by) => new Map(facts).set(k, add(facts.get(k)!, rat(by))))),
  );
  return [facts, ...moved];
}

/** samples keeps what is read of the values, for each setting of the free unknowns that leaves every unknown above 0. */
function samples(
  solvedSet: Solved,
  settings: readonly Map<string, Rat>[],
  read: (values: Map<string, Rat>) => Rat,
): Rat[] {
  const out: Rat[] = [];
  for (const values of settings) {
    solvedSet.rows.forEach((row, r) => {
      const pivot = solvedSet.pivots[r]!;
      let v = row.value;
      for (const [k, c] of row.terms) if (k !== pivot) v = sub(v, mul(c, values.get(k)!));
      values.set(pivot, v);
    });
    if ([...values.values()].some((v) => sign(v) <= 0)) continue;
    const got = read(values);
    if (!out.some((o) => same(o, got))) out.push(got);
  }
  return out;
}

type Found = { value: Rat | undefined; reads: string[]; open: Rat[] };

/** gather brings what the picture says of some unknowns to reduced form, with what it read. */
function gather(s: BarsScene, asked: Terms, also: string[]) {
  const eqs = component(s, asked);
  const names = [...new Set([...eqs.flatMap((e) => [...e.eq.terms.keys()]), ...namesOf(asked)])];
  const reduced = reduce(
    eqs.map((e) => e.eq),
    names,
  );
  return { names, reduced, reads: readsOf(s, eqs, namesOf(asked), also) };
}

/** find solves for a sum of unknowns: its value when the picture fixes it, else the values it could take. */
function find(s: BarsScene, target: Terms, also: string[], whole?: Asked["whole"]): Found {
  const { names, reduced, reads } = gather(s, [...target, ...(whole ?? [])], also);
  const value = fixedAsk(reduced, whole ? { terms: target, whole } : { terms: target });
  // A scene is refused when it leaves its question mark open, so what is open is a sum, never a percent.
  if (value !== undefined) return { value, reads, open: [] };
  const free = freeOf(reduced, names);
  const of = (settings: Map<string, Rat>[]) =>
    samples(reduced, settings, (values) => evaluate(values, target));
  const open = of(inTurn(free));
  return {
    value,
    reads,
    open: open.length > 1 ? open : of([...inTurn(free), ...aroundFacts(s, free)]),
  };
}

/** allFit says which answers were found to fit, three at the most; one found alone is not all of them. */
function allFit(said: readonly string[]): string {
  if (said.length < 2) return `${said[0] ?? "one amount"} fits, and is not the only one`;
  return `${said.length > 3 ? `${said.slice(0, 3).join(", ")} and more` : listOf(said)} all fit`;
}

const sayRatio = (r: Rat) => `${r.n} : ${r.d}`;

/** ratioOf is how many times as much one bar holds as another, when the picture fixes it, else some of what it could be. */
function ratioOf(s: BarsScene, w: Which, [i, j]: [number, number]): Found {
  const [a, b] = [lengthTerms(s, w, i), lengthTerms(s, w, j)];
  const bars = [i, j].map((k) => `${prefix(w)}bars[${k}]`);
  const { names, reduced, reads } = gather(s, [...a, ...b], bars);
  const value = ratioBy(reduced, a, b);
  if (value !== undefined) return { value, reads, open: [] };
  const free = freeOf(reduced, names);
  const of = (settings: Map<string, Rat>[]) =>
    samples(reduced, settings, (values) => div(evaluate(values, a), evaluate(values, b))).filter(
      (r) => r.n <= ratioMost && r.d <= ratioMost,
    );
  const unlike = [0, 1, 2].flatMap((step) => inTurn(free, step));
  const open = of(unlike);
  return { value, reads, open: open.length > 1 ? open : of([...unlike, ...aroundFacts(s, free)]) };
}

function ratio(s: BarsScene, w: Which, of: [number, number]): Proof {
  const { value, reads, open } = ratioOf(s, w, of);
  if (value !== undefined) return solved({ text: sayRatio(value) }, reads);
  const said = open.map((r) => sayRatio(r));
  return unsolved(
    `the picture leaves the ratio of the two bars open: ${allFit(said)}`,
    facts(s),
    said.map((text) => ({ text })),
  );
}

/**
 * answer gives the value found, or, when the picture leaves it open, the
 * values it could take; a question left open has read every fact, since any
 * one of them might have fixed it.
 */
function answer(s: BarsScene, found: Found, what: string, abs = false): Proof {
  const { value, reads, open } = found;
  const sized = (v: Rat) => toNumber(abs && sign(v) < 0 ? neg(v) : v);
  if (value !== undefined) return solved({ number: sized(value) }, reads);
  const numbers = [...new Set(open.map((v) => sized(v)))];
  return unsolved(
    `the numbers shown leave ${what} open: ${allFit(numbers.map((v) => String(v)))}`,
    facts(s),
    numbers.map((number) => ({ number })),
  );
}

function most(s: BarsScene, w: Which): Proof {
  const p = panelOf(s, w);
  const at = prefix(w);
  const lengths = p.bars.map((_, i) => lengthTerms(s, w, i));
  const reads = new Set<string>(p.bars.map((_, i) => `${at}bars[${i}]`));
  /** ahead[i][j]: bar i is proved to hold more than bar j. */
  const ahead = p.bars.map((_, i) =>
    p.bars.map((_, j) => {
      if (i === j) return false;
      const found = find(s, [...lengths[i]!, ...minus(lengths[j]!)], []);
      for (const r of found.reads) reads.add(r);
      return found.value !== undefined && sign(found.value) > 0;
    }),
  );
  const labels = p.bars.map((b) => b.label!);
  const top = p.bars.findIndex((_, i) => ahead[i]!.every((more, j) => more || i === j));
  if (top >= 0) return solved({ text: labels[top]! }, [...reads]);
  const left = labels.filter((_, j) => !ahead.some((row) => row[j]));
  return unsolved(
    `the numbers shown do not tell which of ${listOf(left)} holds most`,
    facts(s),
    left.map((text) => ({ text })),
  );
}

function solve(scene: BarsScene | undefined, question: BarsQuestion): Proof {
  if (!scene || check(question, undefined, scene).length > 0)
    return scene ? unsolved("the question does not fit the scene", []) : noScene;
  const q = question as Obj;
  const w = whichOf(q);
  const p = panelOf(scene, w);
  const at = prefix(w);
  const labels = p.bars.map((b) => b.label);
  const index = (ref: unknown) => refOf(ref, labels, "bars", "", [])!;
  switch (question.ask) {
    case "value": {
      const a = askedOf(scene)[0]!;
      return answer(scene, find(scene, a.terms, [a.path], a.whole), "the question mark");
    }
    case "unit":
      return answer(scene, find(scene, [[unitName(w), rat(1)]], []), "one unit");
    case "bar": {
      const i = index(question.of);
      return answer(scene, find(scene, lengthTerms(scene, w, i), [`${at}bars[${i}]`]), "the bar");
    }
    case "difference": {
      const [i, j] = question.of.map((r) => index(r)) as [number, number];
      const terms = [...lengthTerms(scene, w, i), ...minus(lengthTerms(scene, w, j))];
      return answer(
        scene,
        find(scene, terms, [`${at}bars[${i}]`, `${at}bars[${j}]`]),
        "the difference",
        true,
      );
    }
    case "ratio":
      return ratio(scene, w, question.of.map((r) => index(r)) as [number, number]);
    case "total": {
      const terms = p.bars.flatMap((_, i) => lengthTerms(scene, w, i));
      return answer(
        scene,
        find(
          scene,
          terms,
          p.bars.map((_, i) => `${at}bars[${i}]`),
        ),
        "the total",
      );
    }
    default:
      return most(scene, w);
  }
}

/** facts are every number a picture shows, its question mark, its parts in units, its lines, its mean, moves and the bars after. */
function facts(scene: BarsScene): string[] {
  const out = new Set<string>(equationsOf(scene).map((e) => e.path));
  for (const a of askedOf(scene)) out.add(a.path);
  for (const w of panels(scene))
    panelOf(scene, w).bars.forEach((bar, i) => {
      bar.parts.forEach((part, j) => {
        if (part.units !== undefined) out.add(`${prefix(w)}bars[${i}].parts[${j}]`);
      });
    });
  return [...out];
}

export const barsSolver: Solver<BarsScene, BarsQuestion, undefined> = {
  name: "bars",
  kinds: ["bars"],
  questions: Object.keys(members),
  check,
  facts,
  solve: (scene, question) => solve(scene, question),
};
