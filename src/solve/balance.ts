import type { BalanceScene } from "../kinds/balance.ts";
import { tiltOf } from "../kinds/balance.ts";
import { int, isObj, list, only, type Problems } from "../read.ts";
import { checkThing, sameThing, type Thing, wordOf } from "../things.ts";
import { noScene, type Solver, solved, unsolved, type Value } from "./proof.ts";
import { askOf, sceneless } from "./question.ts";

/**
 * What a picture of balances proves. The solver reads only the scene — the
 * things on the pans and the side each balance tips to — and tries every
 * assignment of whole weights to the things (or every order of the weights
 * the statement gives). An answer is proved when it holds in every
 * assignment that agrees with the picture; otherwise the picture does not
 * decide, which is itself a fact a question may ask about ("it could be A or B").
 * Without given weights the search runs over whole weights up to 12 (fewer
 * for more things): enough for the comparisons of grade 1–2, and a proof
 * only within that range, so it stands beside the blind solver, not alone.
 */
export type Question =
  | { ask: "heaviest" }
  | { ask: "lightest" }
  | { ask: "weighs"; weight: number }
  | { ask: "how-many"; of: Thing; balance: Thing[] }
  | { ask: "heavier"; a: Thing; b: Thing };

export type Answer =
  | { proved: true; answer: Thing | number | "yes" | "no" }
  | { proved: false; candidates: (Thing | number | string)[] };

export type Givens = {
  /** The weights the statement gives, one to each thing, in some order. */
  weights?: number[];
};

const most = 7;

/** things lists the different things the scene's balances hold, in order. */
export function thingsOf(scene: BalanceScene): Thing[] {
  const out: Thing[] = [];
  for (const scale of scene.scales)
    for (const t of [...scale.left, ...scale.right])
      if (!out.some((o) => sameThing(o, t))) out.push(t);
  return out;
}

function* assignments(k: number, givens: Givens): Generator<number[]> {
  if (givens.weights) {
    const pool = givens.weights;
    const used = pool.map(() => false);
    const pick: number[] = [];
    function* permute(): Generator<number[]> {
      if (pick.length === k) {
        yield [...pick];
        return;
      }
      for (let i = 0; i < pool.length; i++) {
        if (used[i]) continue;
        used[i] = true;
        pick.push(pool[i] as number);
        yield* permute();
        pick.pop();
        used[i] = false;
      }
    }
    yield* permute();
    return;
  }
  const top = k <= 4 ? 12 : k <= 5 ? 9 : 7;
  const w = new Array<number>(k).fill(1);
  while (true) {
    yield [...w];
    let i = 0;
    while (i < k && w[i] === top) w[i++] = 1;
    if (i === k) return;
    w[i] = (w[i] as number) + 1;
  }
}

/** worlds are the weight assignments that agree with every balance. */
export function worlds(scene: BalanceScene, givens: Givens = {}): Map<Thing, number>[] {
  const things = thingsOf(scene);
  if (things.length > most) throw new Error(`at most ${most} different things on the balances`);
  const out: Map<Thing, number>[] = [];
  for (const w of assignments(things.length, givens)) {
    const weight = (t: Thing) => w[things.findIndex((o) => sameThing(o, t))] as number;
    if (scene.scales.every((s) => tiltOf(s, weight) === s.tilt)) {
      out.push(new Map(things.map((t, i) => [t, w[i] as number])));
    }
  }
  return out;
}

function weightIn(world: Map<Thing, number>, t: Thing): number {
  for (const [k, v] of world) if (sameThing(k, t)) return v;
  throw new Error(`${wordOf(t)} is on no balance`);
}

function same<T>(values: T[], key: (v: T) => string): Answer {
  const seen = new Map<string, T>();
  for (const v of values) seen.set(key(v), v);
  if (seen.size === 1) return { proved: true, answer: [...seen.values()][0] as Thing | number };
  return { proved: false, candidates: [...seen.values()] as (Thing | number)[] };
}

/** solve answers a question from the picture alone, and the givens of the statement. */
export function solve(scene: BalanceScene, question: Question, givens: Givens = {}): Answer {
  const all = worlds(scene, givens);
  if (all.length === 0)
    return { proved: false, candidates: ["the balances contradict each other"] };
  const things = thingsOf(scene);
  const key = (t: Thing | number) => JSON.stringify(t);
  switch (question.ask) {
    case "heaviest":
    case "lightest": {
      const pick = (world: Map<Thing, number>) => {
        const ws = things.map((t) => weightIn(world, t));
        const best = question.ask === "heaviest" ? Math.max(...ws) : Math.min(...ws);
        const at = things.filter((_, i) => ws[i] === best);
        return at.length === 1 ? (at[0] as Thing) : "a tie";
      };
      const picks = all.map(pick);
      if (picks.includes("a tie")) return { proved: false, candidates: ["a tie is possible"] };
      return same(picks as Thing[], key);
    }
    case "weighs": {
      const picks = all.map((world) => things.find((t) => weightIn(world, t) === question.weight));
      if (picks.some((p) => p === undefined))
        return { proved: false, candidates: ["nothing weighs that"] };
      return same(picks as Thing[], key);
    }
    case "how-many": {
      const ratios = all.map((world) => {
        const total = question.balance.reduce((sum, t) => sum + weightIn(world, t), 0);
        return total / weightIn(world, question.of);
      });
      const answer = same(ratios, String);
      if (answer.proved && !Number.isInteger(answer.answer))
        return { proved: false, candidates: [answer.answer as number] };
      return answer;
    }
    case "heavier": {
      const picks = all.map((world) =>
        weightIn(world, question.a) > weightIn(world, question.b) ? "yes" : "no",
      );
      return same(picks, String) as Answer;
    }
  }
}

const asks = {
  heaviest: [],
  lightest: [],
  weighs: ["weight"],
  "how-many": ["of", "balance"],
  heavier: ["a", "b"],
} as const;

/** The reasons solve gives in place of candidates, when no value stands for them. */
const reasons = new Set([
  "the balances contradict each other",
  "a tie is possible",
  "nothing weighs that",
]);

function checkQuestion(question: unknown, givens: unknown, scene: BalanceScene | undefined) {
  const problems: Problems = [];
  const read = askOf(question, asks, problems);
  if (read) {
    const { q, ask } = read;
    if (ask === "weighs") int(q.weight, "question.weight", problems, 1, 1000);
    const named: [unknown, string][] = [];
    if (ask === "how-many") {
      named.push([q.of, "question.of"]);
      list(q.balance, "question.balance", problems, 1, 8).forEach((t, i) => {
        named.push([t, `question.balance[${i}]`]);
      });
    }
    if (ask === "heavier") named.push([q.a, "question.a"], [q.b, "question.b"]);
    const on = scene ? thingsOf(scene) : [];
    for (const [t, path] of named) {
      const before = problems.length;
      checkThing(t, path, problems);
      if (scene && problems.length === before && !on.some((o) => sameThing(o, t as Thing)))
        problems.push(`${path}: ${wordOf(t as Thing)} is on no balance`);
    }
  }
  if (givens !== undefined) {
    if (!isObj(givens)) problems.push("givens: must be an object");
    else {
      only(givens, ["weights"], "givens", problems, "the givens of balances");
      if (givens.weights !== undefined)
        list(givens.weights, "givens.weights", problems, 1, 12).forEach((w, i) => {
          int(w, `givens.weights[${i}]`, problems, 1, 1000);
        });
    }
  }
  if (read && !scene) sceneless(read.ask, "a scene of balances", problems);
  if (scene) {
    const k = thingsOf(scene).length;
    if (k > most) problems.push(`scales: at most ${most} different things for the solver`);
    const pool = isObj(givens) && Array.isArray(givens.weights) ? givens.weights.length : k;
    if (pool < k) problems.push(`givens.weights: ${pool} weights for ${k} different things`);
  }
  return problems;
}

function valueFor(question: Question, v: Thing | number | string): Value {
  if (question.ask === "how-many") return { number: v as number };
  if (question.ask === "heavier") return { truth: v === "yes" };
  return { thing: v as Thing };
}

/**
 * balanceSolver is solve as a topic's solver: every balance is read, its
 * answer a thing, a number, or a truth for heavier. Where a tie for the
 * heaviest or the lightest is possible, the candidates are every thing that
 * is the heaviest or the lightest in some assignment of weights. Where solve
 * gives another reason rather than candidates — balances that contradict
 * each other, a weight nothing may have — or a number of things that is not
 * whole, the proof has no candidates, so no option matches it.
 */
export const balanceSolver: Solver<BalanceScene, Question, Givens> = {
  name: "balance",
  kinds: ["balance"],
  questions: Object.keys(asks),
  check: checkQuestion,
  facts: (scene) => scene.scales.map((_, i) => `scales[${i}]`),
  solve(scene, question, givens) {
    if (!scene) return noScene;
    const reads = scene.scales.map((_, i) => `scales[${i}]`);
    const answer = solve(scene, question, givens);
    if (answer.proved) return solved(valueFor(question, answer.answer), reads);
    if (answer.candidates[0] === "a tie is possible") {
      const at: Thing[] = [];
      for (const world of worlds(scene, givens)) {
        const ws = [...world.values()];
        const best = question.ask === "heaviest" ? Math.max(...ws) : Math.min(...ws);
        for (const [t, w] of world) if (w === best && !at.some((o) => sameThing(o, t))) at.push(t);
      }
      const candidates = at.map((thing) => ({ thing }));
      return unsolved("a tie is possible, and the balances allow each of them", reads, candidates);
    }
    const told = answer.candidates.filter((c) => typeof c !== "string" || !reasons.has(c));
    const whole = told.filter((c) => question.ask !== "how-many" || Number.isInteger(c));
    if (whole.length < 2) {
      const why =
        told.length < answer.candidates.length
          ? answer.candidates.join(", ")
          : "no whole number of things balances";
      return unsolved(why, reads);
    }
    return unsolved(
      "the balances allow each of them",
      reads,
      whole.map((c) => valueFor(question, c)),
    );
  },
};
