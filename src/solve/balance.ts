import type { BalanceScene } from "../kinds/balance.ts";
import { tiltOf } from "../kinds/balance.ts";
import { sameThing, type Thing, wordOf } from "../things.ts";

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
