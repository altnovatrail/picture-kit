import {
  type BitsScene,
  mostOf,
  placeName,
  shownOf,
  sidesOf,
  stateOf,
  totalOf,
  waysOf,
} from "../kinds/bits.ts";
import { int, oneOf, type Problems } from "../read.ts";
import { listOf } from "../words.ts";
import { noScene, type Proof, type Solver, say, solved, unsolved, type Value } from "./proof.ts";
import { askOf, noGivens, sceneless } from "./question.ts";

/**
 * The questions about places worth values. A way of the places counts each
 * free one — a card or a lamp off or on, a rod with 0 beads up to as many as
 * it holds —, a place that shows its state keeping it; every way is tried,
 * at most 2 to the 8th for cards and lamps and 13 to the 5th for rods. Of
 * weights, each goes on the thing's pan, on the other or beside the
 * balance, every way tried, at most 3 to the 6th.
 *
 * - `shown`: the number the places show — the face-up cards, the lit lamps,
 *   the beads, each worth its place's value —, or the mass of the thing that
 *   the weights balance, a number; the scene's total, or mass, is "?".
 * - `make`: which places make the total, every place shown with "?": the
 *   places on, left to right, by their labels or else their values, as words
 *   list them, a text; of rods, the beads the one rod with "?" holds, a
 *   number. Not proved when several ways make it.
 * - `fewest`: the fewest cards up, lamps lit, beads or weights that make the
 *   total or weigh the thing, a number.
 * - `can`: whether the total can be made, or the thing weighed, yes or no.
 * - `totals`: how many different numbers the places can show, a number: of
 *   cards and lamps, with at least one on, or with exactly `on` of them; of
 *   rods, with `beads` beads in all; of weights, the whole masses from 1 up
 *   that they weigh, on both pans, or with `pans` "one" only on the pan
 *   opposite the thing.
 * - `pan`: where the weight `of` — its label, or its value — goes to weigh
 *   the thing: "left", with the thing, "right", or "neither", a text; not
 *   proved when the ways to weigh it differ.
 * - `move`: the `largest` or `smallest` number the rods can show once one
 *   bead moves from one rod to another, a number.
 * - `form`: of digit cards, every one face up, the `largest` or `smallest`
 *   number of `digits` digits laid from the cards, each card at most once in
 *   it, one of two digits or more never starting with 0, or the `difference`
 *   of the two, each formed on its own; `parity` keeps only the even or the odd numbers; a number.
 * - `forms`: how many different such numbers the cards make, a number made
 *   with two alike cards counted once.
 *
 * A total the scene does not show the question gives, as `total`, when the
 * places show no state: "how few cards make 23".
 */
export type BitsQuestion =
  | { ask: "shown" }
  | { ask: "make" | "fewest" | "can"; total?: number }
  | { ask: "totals"; on?: number; beads?: number; pans?: "one" | "both" }
  | { ask: "pan"; of: string | number }
  | { ask: "move"; to: "largest" | "smallest" }
  | {
      ask: "form";
      to: "largest" | "smallest" | "difference";
      digits: number;
      parity?: "even" | "odd";
    }
  | { ask: "forms"; digits: number; parity?: "even" | "odd" };

const members = {
  shown: [],
  make: ["total"],
  fewest: ["total"],
  can: ["total"],
  totals: ["on", "beads", "pans"],
  pan: ["of"],
  move: ["to"],
  form: ["to", "digits", "parity"],
  forms: ["digits", "parity"],
} as const;
type Ask = keyof typeof members;

const isWeights = (s: BitsScene): boolean => s.look === "weights";
const stated = (s: BitsScene): boolean =>
  s.places.some((p) => (s.look === "rods" ? p.beads : p.on) !== undefined);

/** weightOf finds the weight a question names, by its label or its value. */
function weightOf(s: BitsScene, of: unknown): number {
  if (typeof of === "string") return s.places.findIndex((p) => p.label === of);
  const at = s.places.findIndex((p) => p.value === of);
  return at >= 0 && s.places.findLastIndex((p) => p.value === of) === at ? at : -1;
}

function checkTarget(ask: Ask, q: Record<string, unknown>, s: BitsScene, problems: Problems): void {
  if (isWeights(s)) {
    if (typeof s.mass !== "number")
      problems.push(
        `question.ask: ${ask} weighs the thing, and the scene shows none of a known mass`,
      );
    else if (s.places.some((p) => (p.pan ?? "off") !== "off"))
      problems.push(`question.ask: ${ask} places the weights, so they lie beside the balance`);
    if (q.total !== undefined) problems.push("question.total: the thing's mass is the total");
    return;
  }
  if (q.total !== undefined) {
    if (s.total !== undefined || stated(s))
      problems.push("question.total: the scene shows the places' states or a total already");
    else int(q.total, "question.total", problems, 1, 99999);
  } else if (typeof s.total !== "number")
    problems.push(`question.ask: ${ask} needs a total to make, in the scene or as question.total`);
  if (ask === "make" && s.look === "rods" && s.places.filter((p) => p.beads === "?").length !== 1)
    problems.push('question.ask: make reads the beads of one rod with "?"');
}

function checkTotals(q: Record<string, unknown>, s: BitsScene, problems: Problems): void {
  if (isWeights(s)) {
    if (q.pans !== undefined) oneOf(q.pans, ["one", "both"], "question.pans", problems);
    if (s.thing !== undefined)
      problems.push(
        "question.ask: totals counts what the weights weigh, and the scene shows a thing",
      );
  } else if (stated(s) || s.total !== undefined)
    problems.push(
      "question.ask: totals counts what the places can show, and the scene shows their states",
    );
  if (s.look === "rods") {
    if (q.beads === undefined) problems.push("question.beads: give how many beads, as 3");
    else int(q.beads, "question.beads", problems, 1, mostOf(s) * s.places.length);
  } else if (q.beads !== undefined) problems.push("question.beads: only rods have beads");
  if (q.on !== undefined) {
    if (s.look === "cards" || s.look === "lamps")
      int(q.on, "question.on", problems, 1, s.places.length);
    else problems.push("question.on: only cards and lamps are on");
  }
  if (q.pans !== undefined && !isWeights(s)) problems.push("question.pans: only weights have pans");
}

/**
 * formsOf lists the numbers of so many digits the cards lay, each card once, none of two digits or
 * more starting with 0.
 */
function formsOf(s: BitsScene, digits: number, parity: unknown): number[] {
  const out = new Set<number>();
  const lay = (used: readonly number[], text: string) => {
    if (used.length === digits) {
      const k = Number(text);
      if (parity === undefined || (k % 2 === 0) === (parity === "even")) out.add(k);
      return;
    }
    s.places.forEach((p, i) => {
      if (used.includes(i) || (used.length === 0 && digits > 1 && p.value === 0)) return;
      lay([...used, i], `${text}${p.value}`);
    });
  };
  lay([], "");
  return [...out].sort((a, b) => a - b);
}

function checkForm(ask: Ask, q: Record<string, unknown>, s: BitsScene, problems: Problems): void {
  if (ask === "form") oneOf(q.to, ["largest", "smallest", "difference"], "question.to", problems);
  if (q.parity !== undefined) oneOf(q.parity, ["even", "odd"], "question.parity", problems);
  const before = problems.length;
  int(q.digits, "question.digits", problems, 1, 4);
  if (s.look !== "cards") {
    problems.push(`question.ask: ${ask} lays digit cards, and the scene shows ${s.look}`);
    return;
  }
  if (stated(s) || s.total !== undefined || s.dots)
    problems.push(
      `question.ask: ${ask} lays digit cards, every one face up with no total and no dots`,
    );
  s.places.forEach((p, i) => {
    if (p.value > 9) problems.push(`places[${i}].value: ${ask} lays digit cards, 0 to 9`);
  });
  if (problems.length > before) return;
  if ((q.digits as number) > s.places.length)
    problems.push(`question.digits: there are only ${s.places.length} cards`);
  else if (formsOf(s, q.digits as number, q.parity).length === 0)
    problems.push("question.digits: the cards make no such number");
}

function checkAsk(ask: Ask, q: Record<string, unknown>, s: BitsScene, problems: Problems): void {
  switch (ask) {
    case "form":
    case "forms":
      checkForm(ask, q, s, problems);
      return;
    case "shown":
      if (isWeights(s) ? s.mass !== "?" : s.total !== "?")
        problems.push(
          `question.ask: shown reads the number the places show, and the scene's ${isWeights(s) ? "mass" : "total"} is not "?"`,
        );
      return;
    case "make":
      if (isWeights(s))
        problems.push("question.ask: make reads cards, lamps or rods; ask pan of weights");
      else checkTarget(ask, q, s, problems);
      return;
    case "fewest":
    case "can":
      checkTarget(ask, q, s, problems);
      return;
    case "totals":
      checkTotals(q, s, problems);
      return;
    case "pan":
      if (!isWeights(s)) problems.push("question.ask: pan reads weights");
      else {
        checkTarget(ask, q, s, problems);
        if (weightOf(s, q.of) < 0)
          problems.push("question.of: must be a weight's label, or a value no other weight has");
      }
      return;
    default:
      oneOf(q.to, ["largest", "smallest"], "question.to", problems);
      if (s.look !== "rods" || !s.places.every((p) => typeof p.beads === "number"))
        problems.push("question.ask: move reads rods that show their beads");
  }
}

function check(question: unknown, givens: unknown, scene: BitsScene | undefined): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  noGivens(givens, problems);
  if (!scene) {
    sceneless(ask, "a scene of bits, its places and their values", problems);
    return problems;
  }
  checkAsk(ask, q, scene, problems);
  return problems;
}

/** The facts of a scene of bits: every place, and the total or the mass when it is a number. */
function facts(s: BitsScene): string[] {
  return [
    ...s.places.map((_, i) => `places[${i}]`),
    ...(typeof s.total === "number" ? ["total"] : []),
    ...(typeof s.mass === "number" ? ["mass"] : []),
  ];
}

const target = (s: BitsScene, q: { total?: number }): number =>
  isWeights(s) ? (s.mass as number) : (q.total ?? (s.total as number));

function made(s: BitsScene, q: { total?: number }): number[][] {
  if (isWeights(s)) return sidesOf(s, target(s, q));
  return waysOf(s).filter((w) => totalOf(s, w) === target(s, q));
}

const used = (way: readonly number[]): number => way.reduce((all, k) => all + Math.abs(k), 0);

function answers(found: Value[], reads: string[], why: string): Proof {
  const distinct = [...new Map(found.map((v) => [JSON.stringify(v), v])).values()];
  if (distinct.length === 1) return solved(distinct[0]!, reads);
  return unsolved(
    distinct.length === 0
      ? why
      : `${distinct.length} ways answer ${listOf(distinct.map((v) => say(v)))}`,
    reads,
    distinct,
  );
}

function makeOf(s: BitsScene, way: readonly number[]): Value {
  if (s.look === "rods") return { number: way[s.places.findIndex((p) => p.beads === "?")]! };
  return { text: listOf(s.places.flatMap((_, i) => (way[i] ? [placeName(s, i)] : []))) };
}

function totals(s: BitsScene, q: { on?: number; beads?: number; pans?: string }): number {
  if (isWeights(s)) {
    let masses = new Set([0]);
    for (const { value } of s.places) {
      const sides = q.pans === "one" ? [0, value] : [-value, 0, value];
      masses = new Set([...masses].flatMap((m) => sides.map((side) => m + side)));
    }
    return [...masses].filter((m) => m > 0).length;
  }
  const want = s.look === "rods" ? q.beads : q.on;
  const sums = new Set<number>();
  for (const w of waysOf(s, true)) {
    const k = used(w);
    if (k === 0 || (want !== undefined && k !== want)) continue;
    sums.add(totalOf(s, w));
  }
  return sums.size;
}

function move(s: BitsScene, to: "largest" | "smallest"): number {
  const beads = s.places.map((p) => stateOf(s, p)!);
  const out: number[] = [];
  beads.forEach((from, i) => {
    beads.forEach((into, j) => {
      if (i === j || from === 0 || into >= mostOf(s)) return;
      out.push(
        totalOf(
          s,
          beads.map((b, k) => (k === i ? b - 1 : k === j ? b + 1 : b)),
        ),
      );
    });
  });
  return to === "largest" ? Math.max(...out) : Math.min(...out);
}

function solve(scene: BitsScene | undefined, question: BitsQuestion, _givens: unknown): Proof {
  if (!scene) return noScene;
  const s = scene;
  const reads = facts(s);
  switch (question.ask) {
    case "shown":
      return solved({ number: shownOf(s) }, reads);
    case "make":
      return answers(
        made(s, question).map((w) => makeOf(s, w)),
        reads,
        "no way of the places makes the total",
      );
    case "fewest": {
      const ways = made(s, question);
      if (ways.length === 0) return unsolved("no way of the places makes the total", reads);
      return solved({ number: Math.min(...ways.map((w) => used(w))) }, reads);
    }
    case "can":
      return solved({ truth: made(s, question).length > 0 }, reads);
    case "totals":
      return solved({ number: totals(s, question) }, reads);
    case "form": {
      const all = formsOf(s, question.digits, question.parity);
      const most = all[all.length - 1]!;
      const least = all[0]!;
      const to = { largest: most, smallest: least, difference: most - least }[question.to];
      return solved({ number: to }, reads);
    }
    case "forms":
      return solved({ number: formsOf(s, question.digits, question.parity).length }, reads);
    case "pan": {
      const at = weightOf(s, question.of);
      const side = (k: number) => (k < 0 ? "left" : k > 0 ? "right" : "neither");
      return answers(
        made(s, {}).map((w) => ({ text: side(w[at]!) })),
        reads,
        "no way of the weights weighs the thing",
      );
    }
    default:
      return solved({ number: move(s, question.to) }, reads);
  }
}

/** bitsSolver answers the questions of BitsQuestion about places worth values. */
export const bitsSolver: Solver<BitsScene, BitsQuestion, unknown> = {
  name: "bits",
  kinds: ["bits"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
