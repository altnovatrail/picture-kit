import {
  type Beam,
  beamsOf,
  evaluate,
  type Frac,
  keyOf,
  knownOf,
  type LeverScene,
  momentOf,
  tipOf,
  unknownsOf,
  type Weighed,
  weigh,
  weightOfAll,
  weightOfBeam,
} from "../kinds/lever.ts";
import { frac, over } from "../kinds/round.ts";
import { int, isObj, list, oneOf, only, type Problems } from "../read.ts";
import { checkThing, sameThing, type Thing, wordOf } from "../things.ts";
import { article } from "../words.ts";
import { noScene, type Proof, type Solver, solved, unsolved, type Value } from "./proof.ts";
import { askOf, refOf, sceneless } from "./question.ts";

/** A beam named in a question: its index among the scene's beams, or its label. */
type Ref = number | string;

/**
 * The givens of the statement that the picture does not show: weights, each
 * a thing of the scene whose weight it does not write; and total, the
 * weight of all that hangs in the scene. The scene's facts are the check's
 * alone: the solver never reads them.
 */
export type LeverGivens = { weights?: { thing: Thing; weight: number }[]; total?: number };

/**
 * The questions about beams and mobiles. The solver works out the weights
 * from every beam drawn level, things alike weighing the same, the weights
 * the picture writes and the givens: exact elimination over fractions. A
 * question about one beam names it by `beam`, its index or its label, unless
 * the scene has one; a beam drawn with its tilt asked is found by itself.
 *
 * - `weight-of`: the weight of the thing `of`, a number.
 * - `tips`: which way the beam whose tilt is asked tips: the text "left",
 *   "right" or "level".
 * - `where-balance`: the hook, counted from the middle, on the side `side`
 *   or on the side that rises, where one more `thing` levels the beam, a
 *   number; "never" when no hook of the beam does.
 * - `how-many`: how many of `thing`, all hung at hook `at` (left below 0),
 *   level the beam, a number; "never" when no count from 1 to 24 does.
 * - `total`: the weight of all that hangs on the beam, smaller beams under
 *   it too, or of all that hangs in the scene when it names no beam.
 *
 * The search is bounded: at most 3 beams of 6 hooks a side, three deep,
 * and counts up to 24. A weight the beams and the givens leave open, or a
 * question that one decides, is refused.
 */
export type LeverQuestion =
  | { ask: "weight-of"; of: Thing }
  | { ask: "tips"; beam?: Ref }
  | { ask: "where-balance"; thing: Thing; side?: "left" | "right"; beam?: Ref }
  | { ask: "how-many"; thing: Thing; at: number; beam?: Ref }
  | { ask: "total"; beam?: Ref };

const members = {
  "weight-of": ["of"],
  tips: ["beam"],
  "where-balance": ["thing", "side", "beam"],
  "how-many": ["thing", "at", "beam"],
  total: ["beam"],
} as const;
type Ask = keyof typeof members;

/** The most of a thing a hook takes in how-many. */
const mostCount = 24;
const never: Value = { text: "never" };

function weighed(s: LeverScene, g: LeverGivens): Weighed {
  return weigh(s, g.weights ?? [], g.total);
}

/** weightOf is a thing's weight: written on it, or worked out; undefined while it is open. */
function weightOf(t: Thing, w: Weighed & { contradiction: false }): Frac | undefined {
  const known = knownOf(t);
  return known === undefined ? w.values.get(keyOf(t)) : frac(known);
}

const say = (f: Frac) => (f.q === 1 ? String(f.p) : `${f.p}/${f.q}`);

/**
 * asked finds the beam a question reads: the one named, the scene's one, or the
 * one whose tilt is asked.
 */
function asked(
  s: LeverScene,
  q: Record<string, unknown>,
  ask: Ask,
  problems: Problems,
): { beam: Beam; path: string } | undefined {
  if (q.beam !== undefined) {
    const i = refOf(
      q.beam,
      s.beams.map((b) => b.label),
      "beams",
      "question.beam",
      problems,
    );
    return i === undefined ? undefined : { beam: s.beams[i]!, path: `beams[${i}]` };
  }
  if (ask === "tips") {
    const open = beamsOf(s).filter((b) => b.beam.tilt === "ask");
    if (open.length === 1) return open[0]!;
    problems.push(
      open.length === 0
        ? "question.ask: tips reads a beam whose tilt is asked, and every beam shows its tilt"
        : `question: tips reads one beam of ${open.length} whose tilt is asked; name it, as {"beam": 0}`,
    );
    return undefined;
  }
  if (s.beams.length === 1) return { beam: s.beams[0]!, path: "beams[0]" };
  problems.push(`question: ${ask} reads one beam of ${s.beams.length}; name it, as {"beam": 0}`);
  return undefined;
}

function checkGivens(givens: unknown, s: LeverScene | undefined, problems: Problems): LeverGivens {
  if (givens === undefined) return {};
  if (!isObj(givens)) {
    problems.push("givens: must be an object");
    return {};
  }
  only(givens, ["weights", "total"], "givens", problems, "the givens of levers");
  if (givens.weights !== undefined)
    list(givens.weights, "givens.weights", problems, 1, 12).forEach((w, i) => {
      const path = `givens.weights[${i}]`;
      if (!isObj(w)) {
        problems.push(`${path}: must be a thing and a weight`);
        return;
      }
      only(w, ["thing", "weight"], path, problems, "a weight given");
      const before = problems.length;
      checkThing(w.thing, `${path}.thing`, problems);
      if (
        problems.length === before &&
        s &&
        !unknownsOf(s).some((t) => sameThing(t, w.thing as Thing))
      )
        problems.push(
          `${path}.thing: no beam holds ${article(wordOf(w.thing as Thing))} of unknown weight`,
        );
      int(w.weight, `${path}.weight`, problems, 1, 10000);
    });
  if (givens.total !== undefined) int(givens.total, "givens.total", problems, 1, 100000);
  return givens as LeverGivens;
}

/**
 * checkThingOf reads a thing a question hangs or weighs: one of the scene's, or
 * a weight with its number.
 */
function checkThingOf(value: unknown, path: string, s: LeverScene, problems: Problems): boolean {
  const before = problems.length;
  checkThing(value, path, problems);
  if (problems.length > before) return false;
  const t = value as Thing;
  if (knownOf(t) === undefined && !unknownsOf(s).some((o) => sameThing(o, t))) {
    problems.push(`${path}: no beam holds ${article(wordOf(t))}`);
    return false;
  }
  return true;
}

function check(question: unknown, givens: unknown, scene: LeverScene | undefined): string[] {
  const problems: Problems = [];
  const read = askOf<Ask>(question, members, problems);
  const g = checkGivens(givens, scene, problems);
  if (!read) return problems;
  const { q, ask } = read;
  if (!scene) {
    sceneless(ask, "a scene of levers, the beams and what hangs on them", problems);
    return problems;
  }
  if (problems.length > 0) return problems;
  const w = weighed(scene, g);
  if (w.contradiction) {
    problems.push("givens: the weights given and the beams drawn level cannot all hold");
    return problems;
  }
  for (const t of unknownsOf(scene)) {
    const v = w.values.get(keyOf(t));
    if (v !== undefined && v.p <= 0)
      problems.push(
        `givens: ${article(wordOf(t))} would weigh ${say(v)}, and a thing weighs more than 0`,
      );
  }
  if (problems.length > 0) return problems;
  const open = (t: Thing, path: string) => {
    if (weightOf(t, w) === undefined)
      problems.push(
        `${path}: the beams and the givens leave the weight of ${article(wordOf(t))} open`,
      );
  };
  if (ask === "weight-of") {
    if (!checkThingOf(q.of, "question.of", scene, problems)) return problems;
    if (knownOf(q.of as Thing) !== undefined)
      problems.push("question.of: a weight with its number shows its weight");
    else open(q.of as Thing, "question.of");
    return problems;
  }
  const at = asked(scene, q, ask, problems);
  if (!at) return problems;
  if (ask === "tips" && at.beam.tilt !== "ask")
    problems.push(
      `${at.path}.tilt: tips reads a beam whose tilt is asked, and this one is drawn ${at.beam.tilt ?? "level"}`,
    );
  if ((ask === "where-balance" || ask === "how-many") && at.path.includes(".loads"))
    problems.push(`question.beam: ${ask} hangs more on a beam that stands or hangs by itself`);
  if ((ask === "where-balance" || ask === "how-many") && (at.beam.tilt ?? "level") === "level")
    problems.push(
      `${at.path}.tilt: the beam is level already; ask of one that tips, or whose tilt is asked`,
    );
  if (ask === "where-balance" && q.side !== undefined)
    oneOf(q.side, ["left", "right"], "question.side", problems);
  if (ask === "how-many") int(q.at, "question.at", problems, -at.beam.hooks, at.beam.hooks);
  if (ask === "how-many" && q.at === 0)
    problems.push("question.at: a load hangs on a hook, not at the middle");
  if (
    (ask === "where-balance" || ask === "how-many") &&
    checkThingOf(q.thing, "question.thing", scene, problems)
  )
    open(q.thing as Thing, "question.thing");
  const sum =
    ask === "total"
      ? q.beam === undefined
        ? weightOfAll(scene)
        : weightOfBeam(at.beam)
      : momentOf(at.beam);
  if (problems.length === 0 && evaluate(sum, w) === undefined)
    problems.push(
      ask === "total"
        ? `${q.beam === undefined ? "beams" : at.path}: the beams and the givens leave the total open`
        : `${at.path}: the beams and the givens leave which way it turns open`,
    );
  return problems;
}

/** The facts of levers: every load of every beam, smaller beams' too. */
function facts(scene: LeverScene): string[] {
  return beamsOf(scene).flatMap(({ beam, path }) =>
    beam.loads.map((_, j) => `${path}.loads[${j}]`),
  );
}

function solve(
  scene: LeverScene | undefined,
  question: LeverQuestion,
  givens: LeverGivens = {},
): Proof {
  if (!scene) return noScene;
  const reads = facts(scene);
  const w = weighed(scene, givens) as Weighed & { contradiction: false };
  const whole = (f: Frac, what: string): Proof =>
    f.q === 1
      ? solved({ number: f.p }, reads)
      : unsolved(`${what} ${say(f)}, not a whole number`, reads);
  if (question.ask === "weight-of") return whole(weightOf(question.of, w)!, "it would weigh");
  const at = asked(scene, question as Record<string, unknown>, question.ask, [])!;
  if (question.ask === "total")
    return whole(
      evaluate(question.beam === undefined ? weightOfAll(scene) : weightOfBeam(at.beam), w)!,
      "the total would be",
    );
  const m = evaluate(momentOf(at.beam), w)!;
  if (question.ask === "tips") return solved({ text: tipOf(m) }, reads);
  const each = weightOf(question.thing, w)!;
  if (question.ask === "how-many") {
    const count = over(m, frac(-question.at * each.p, each.q));
    const ok = count.q === 1 && count.p >= 1 && count.p <= mostCount;
    return solved(ok ? { number: count.p } : never, reads);
  }
  // One more thing at hook h, left below 0, adds h times its weight to the turn.
  const h = over(m, frac(-each.p, each.q));
  const side = h.p < 0 ? "left" : "right";
  const ok =
    h.q === 1 && h.p !== 0 && Math.abs(h.p) <= at.beam.hooks && (question.side ?? side) === side;
  return solved(ok ? { number: Math.abs(h.p) } : never, reads);
}

/**
 * leverSolver answers the questions of LeverQuestion: weights, tilts and
 * balancing of beams and mobiles.
 */
export const leverSolver: Solver<LeverScene, LeverQuestion, LeverGivens> = {
  name: "lever",
  kinds: ["lever"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
