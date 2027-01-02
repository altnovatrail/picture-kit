import type { BalanceScene } from "../kinds/balance.ts";
import { tiltOf } from "../kinds/balance.ts";
import { equation, fixedBy, type Rat, rat, reduce, sayRat, sign, sub } from "../kinds/exact.ts";
import { int, isObj, largestNumber, list, oneOf, only, type Problems, wholeOf } from "../read.ts";
import { checkThing, sameThing, type Thing, thingKey, wordOf } from "../things.ts";
import { type BagsGivens, type BagsQuestion, checkBags, solveBags } from "./balance-bags.ts";
import {
  type ColoursGivens,
  type ColoursQuestion,
  checkColours,
  coloursAsks,
  isColours,
  ofColours,
  solveColours,
} from "./balance-colours.ts";
import {
  checkOdd,
  isOdd,
  type OddGivens,
  type OddQuestion,
  oddAsks,
  solveOdd,
} from "./balance-odd.ts";
import { noScene, type Solver, solved, unsolved, type Value } from "./proof.ts";
import { askOf, noGivens, sceneless } from "./question.ts";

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
 *
 * - `heaviest`, `lightest`: the thing that weighs the most, or the least.
 * - `weighs`: the thing that weighs weight, one of givens.weights.
 * - `how-many`: how many of the thing `of` weigh as much as the things of
 *   `balance` together, a number.
 * - `heavier`: whether a weighs more than b, yes or no.
 * - `weight-of`: what the things of `of`, 1 to 8, weigh together, a thing
 *   named twice counted twice; with `than`, 1 to 8 things, how much more
 *   they weigh than those; a number, in whole grams, or in whole kilograms
 *   where unit is "kg". It searches no weights and takes no givens: it reads
 *   the weights on the pans, each written "200 g" or "1 kg" — a whole number
 *   from 1 to 10 000, a space, and g or kg —, or every one of them as the
 *   number alone, "50", for prices, points or lengths, and then the answer is
 *   the bare number and `unit` is refused; it takes every level balance as an
 *   equation, things alike weighing the same, and solves them exactly, for
 *   any number of different things. The other weights need not be whole.
 *   Nothing is proved when no weights above 0 agree with every balance, when
 *   the level balances leave the answer open or do not settle by how much a
 *   tipped one tips, or when the answer is not whole or not above 0. Refused:
 *   a weight written another way; a bare weight beside one with a unit; an
 *   empty place or a second "?" on the pans;
 *   a thing or a weight in `of` or `than` that is on no balance, as the pan
 *   writes it: "1000 g" is not "1 kg".
 *
 * The solver answers the questions of OddQuestion too, of one different thing among things alike,
 * those of ColoursQuestion, of one false thing among things of a few colours, and that of
 * BagsQuestion, of the bag of false coins.
 */
export type Question =
  | { ask: "heaviest" }
  | { ask: "lightest" }
  | { ask: "weighs"; weight: number }
  | { ask: "how-many"; of: Thing; balance: Thing[] }
  | { ask: "heavier"; a: Thing; b: Thing }
  | { ask: "weight-of"; of: Thing[]; than?: Thing[]; unit?: "g" | "kg" };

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

/** isBare tells whether a weight is written as the number alone, "50". */
const isBare = (written: string) => /^\d+$/.test(written);

/** gramsOf reads a weight as a pan writes it, "200 g" or "1 kg", in grams, and "50" as the number. */
function gramsOf(written: string): number | undefined {
  const m = /^([1-9]\d*)(?: (k?g))?$/.exec(written);
  const grams = m ? wholeOf(m[1]!) : undefined;
  return grams === undefined ? undefined : grams * (m![2] === "kg" ? 1000 : 1);
}

/** weightsOn lists the weights on a scene's pans, each with the path a problem names it by. */
function weightsOn(scene: BalanceScene): { written: string; path: string }[] {
  return scene.scales.flatMap((s, i) =>
    (["left", "right"] as const).flatMap((side) =>
      s[side].flatMap((t, j) =>
        typeof t === "object" && "weight" in t
          ? [{ written: t.weight, path: `scales[${i}].${side}[${j}].weight` }]
          : [],
      ),
    ),
  );
}

/** bareIn tells whether a scene writes its weights as numbers alone: as its first one is written. */
function bareIn(scene: BalanceScene): boolean {
  const [first] = weightsOn(scene);
  return first !== undefined && isBare(first.written);
}

/** Sum is what things weigh together: the weights among them in grams, or bare, and the others by name. */
type Sum = { grams: number; things: [string, Rat][] };

/** sumOf adds up plus and takes minus away. */
function sumOf(plus: readonly Thing[], minus: readonly Thing[] = []): Sum {
  const out: Sum = { grams: 0, things: [] };
  const put = (t: Thing, by: 1 | -1) => {
    if (typeof t === "object" && "weight" in t) out.grams += by * gramsOf(t.weight)!;
    else out.things.push([thingKey(t), rat(by)]);
  };
  for (const t of plus) put(t, 1);
  for (const t of minus) put(t, -1);
  return out;
}

/** lowest is a column over the common divisor of its numbers. */
function lowest(column: readonly bigint[]): bigint[] {
  let g = 0n;
  for (const v of column) {
    let r = v < 0n ? -v : v;
    while (r !== 0n) [g, r] = [r, g % r];
  }
  return g > 1n ? column.map((v) => v / g) : [...column];
}

/**
 * canBeAbove0 tells whether some amounts, all above 0, of the columns add up to 0 in every row. It
 * takes the rows off one at a time: a row of one sign alone has none; else each column above 0 is
 * joined with each below 0, in the amounts that make the row 0, and such amounts of the joined
 * columns are such amounts of the columns they came of, and the other way round.
 */
function canBeAbove0(columns: readonly bigint[][], rows: number): boolean {
  let left = columns;
  for (let r = 0; r < rows; r++) {
    const above = left.filter((c) => c[r]! > 0n);
    const below = left.filter((c) => c[r]! < 0n);
    if ((above.length === 0) !== (below.length === 0)) return false;
    if (r === rows - 1) break;
    const next = new Map<string, bigint[]>();
    const put = (column: readonly bigint[]) => {
      const c = lowest(column);
      next.set(c.join(), c);
    };
    for (const c of left) if (c[r] === 0n) put(c);
    for (const a of above) for (const b of below) put(a.map((v, i) => v * -b[r]! + b[i]! * a[r]!));
    left = [...next.values()];
  }
  return true;
}

/**
 * agree tells whether some weights above 0 agree with every balance. Each balance is a row, its
 * left pan less its right pan; a column is a thing, the gram, or how much a tipped balance tips
 * by, which is above 0 too.
 */
function agree(scene: BalanceScene): boolean {
  const columns = new Map<string, bigint[]>();
  const add = (name: string, row: number, by: bigint) => {
    const c = columns.get(name) ?? scene.scales.map(() => 0n);
    c[row]! += by;
    columns.set(name, c);
  };
  scene.scales.forEach((s, row) => {
    const { grams, things } = sumOf(s.left, s.right);
    for (const [name, by] of things) add(name, row, by.n);
    add("grams", row, BigInt(grams));
    if (s.tilt !== "level") add(`tips ${row}`, row, s.tilt === "left" ? -1n : 1n);
  });
  return canBeAbove0([...columns.values()], scene.scales.length);
}

/** weightOf answers weight-of: the number, or why there is none. */
function weightOf(scene: BalanceScene, q: Extract<Question, { ask: "weight-of" }>) {
  // The solver's check refuses such a weight; solve is called without it too.
  const pans = scene.scales.flatMap((s) => [...s.left, ...s.right]);
  const bare = bareIn(scene);
  for (const t of [...pans, ...q.of, ...(q.than ?? [])])
    if (
      typeof t === "object" &&
      "weight" in t &&
      (gramsOf(t.weight) === undefined || isBare(t.weight) !== bare)
    )
      return `the weight "${t.weight}" is not written as ${bare ? '"50"' : '"200 g" or "1 kg"'}`;
  if (bare && q.unit !== undefined) return "the weights are bare numbers and have no unit";
  if (!agree(scene)) return "no weights above 0 agree with every balance";
  const level = scene.scales.filter((s) => s.tilt === "level");
  const names = thingsOf(scene).map((t) => thingKey(t));
  const settled = reduce(
    level.map((s) => {
      const { grams, things } = sumOf(s.left, s.right);
      return equation(things, rat(-grams));
    }),
    names,
  );
  const open = scene.scales.findIndex(
    (s) => s.tilt !== "level" && !fixedBy(settled, sumOf(s.left, s.right).things),
  );
  if (open >= 0) return `the level balances do not settle by how much scales[${open}] tips`;
  const asked = sumOf(q.of, q.than);
  const found = fixedBy(settled, asked.things);
  if (!found) return "the level balances leave the weight asked open";
  const grams = sub(found, rat(-asked.grams));
  const unit = q.unit ?? "g";
  const answer = unit === "kg" ? rat(grams.n, grams.d * 1000n) : grams;
  if (answer.d !== 1n || sign(answer) <= 0)
    return `the answer is ${sayRat(answer)}${bare ? "" : ` ${unit}`}, no whole number above 0`;
  return Number(answer.n);
}

/** solve answers a question from the picture alone, and the givens of the statement. */
export function solve(scene: BalanceScene, question: Question, givens: Givens = {}): Answer {
  if (question.ask === "weight-of") {
    const found = weightOf(scene, question);
    return typeof found === "number"
      ? { proved: true, answer: found }
      : { proved: false, candidates: [found] };
  }
  const all = worlds(scene, givens);
  if (all.length === 0)
    return { proved: false, candidates: ["the balances contradict each other"] };
  const things = thingsOf(scene);
  const key = (t: Thing | number) => thingKey(t);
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
  "weight-of": ["of", "than", "unit"],
  ...oddAsks,
  ...coloursAsks,
  "false-bag": [],
} as const;

/** The reasons solve gives in place of candidates, when no value stands for them. */
const reasons = new Set([
  "the balances contradict each other",
  "a tie is possible",
  "nothing weighs that",
]);

/** checkPans refuses what weight-of cannot read on the pans. */
function checkPans(scene: BalanceScene, problems: Problems): void {
  let asked = 0;
  const weights = weightsOn(scene).filter(({ written }) => gramsOf(written) !== undefined);
  const other = weights.find(({ written }) => isBare(written) !== isBare(weights[0]!.written));
  if (other)
    problems.push(
      `${other.path}: "${other.written}" beside "${weights[0]!.written}"; every weight of a scene has a unit, or none has`,
    );
  scene.scales.forEach((s, i) => {
    for (const side of ["left", "right"] as const)
      s[side].forEach((t, j) => {
        if (typeof t !== "object") return;
        const path = `scales[${i}].${side}[${j}]`;
        if ("weight" in t && gramsOf(t.weight) === undefined)
          problems.push(
            `${path}.weight: weight-of reads a whole number from 1 to ${largestNumber}, a space, and g or kg, as "200 g", or in every weight the number alone, as "50"`,
          );
        if ("empty" in t) problems.push(`${path}: weight-of reads no empty place on a pan`);
        if ("ask" in t && ++asked === 2)
          problems.push(`${path}: a second question mark, and the two may weigh differently`);
      });
  });
}

function checkQuestion(question: unknown, givens: unknown, scene: BalanceScene | undefined) {
  const problems: Problems = [];
  const read = askOf(question, asks, problems);
  if (read) {
    const { q, ask } = read;
    if (isColours(ask)) {
      checkColours(ask, q, givens, scene, problems);
      return problems;
    }
    if (isOdd(ask)) {
      checkOdd(ask, q, givens, scene, problems);
      return problems;
    }
    if (ask === "false-bag") {
      checkBags(givens, scene, problems);
      return problems;
    }
    if (ask === "weighs") int(q.weight, "question.weight", problems, 1, largestNumber);
    const named: [unknown, string][] = [];
    if (ask === "how-many") {
      named.push([q.of, "question.of"]);
      list(q.balance, "question.balance", problems, 1, 8).forEach((t, i) => {
        named.push([t, `question.balance[${i}]`]);
      });
    }
    if (ask === "weight-of") {
      for (const name of ["of", "than"] as const) {
        if (name === "than" && q.than === undefined) continue;
        list(q[name], `question.${name}`, problems, 1, 8).forEach((t, i) => {
          named.push([t, `question.${name}[${i}]`]);
        });
      }
      if (q.unit !== undefined) {
        oneOf(q.unit, ["g", "kg"], "question.unit", problems);
        if (scene && bareIn(scene))
          problems.push("question.unit: the weights are bare numbers, and so is the answer");
      }
      if (scene) checkPans(scene, problems);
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
  const weighs = read?.ask === "weight-of";
  if (weighs) noGivens(givens, problems);
  else if (givens !== undefined) {
    if (!isObj(givens)) problems.push("givens: must be an object");
    else {
      only(givens, ["weights"], "givens", problems, "the givens of balances");
      if (givens.weights !== undefined)
        list(givens.weights, "givens.weights", problems, 1, 12).forEach((w, i) => {
          int(w, `givens.weights[${i}]`, problems, 1, largestNumber);
        });
    }
  }
  if (read && !scene) sceneless(read.ask, "a scene of balances", problems);
  if (scene && !weighs) {
    const k = thingsOf(scene).length;
    if (k > most) problems.push(`scales: at most ${most} different things for the solver`);
    const pool = isObj(givens) && Array.isArray(givens.weights) ? givens.weights.length : k;
    if (pool < k) problems.push(`givens.weights: ${pool} weights for ${k} different things`);
  }
  return problems;
}

function valueFor(question: Question, v: Thing | number | string): Value {
  if (question.ask === "how-many" || question.ask === "weight-of") return { number: v as number };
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
 * whole, the proof has no candidates, so no option matches it; nor has one of
 * weight-of, whose why says what is missing. The questions of one different thing are solveOdd's,
 * and three of them need no scene; those of things of a few colours are solveColours', first-mix and
 * can-find with no scene; false-bag is solveBags', and takes none.
 */
export const balanceSolver: Solver<
  BalanceScene,
  Question | OddQuestion | ColoursQuestion | BagsQuestion,
  Givens | OddGivens | ColoursGivens | BagsGivens | undefined
> = {
  name: "balance",
  kinds: ["balance"],
  questions: Object.keys(asks),
  check: checkQuestion,
  facts: (scene) => scene.scales.map((_, i) => `scales[${i}]`),
  solve(scene, asked, given) {
    if (isColours(asked.ask)) return solveColours(asked.ask, given as ColoursGivens, scene);
    if (ofColours(given) && (asked.ask === "suspects" || asked.ask === "fewest-weighings"))
      return solveColours(asked.ask, given, scene);
    if (isOdd(asked.ask)) return solveOdd(scene, asked as OddQuestion, given as OddGivens);
    if (asked.ask === "false-bag") return solveBags(given as BagsGivens);
    if (!scene) return noScene;
    const question = asked as Question;
    const givens = given as Givens | undefined;
    const reads = scene.scales.map((_, i) => `scales[${i}]`);
    const answer = solve(scene, question, givens);
    if (answer.proved) return solved(valueFor(question, answer.answer), reads);
    if (question.ask === "weight-of") return unsolved(String(answer.candidates[0]), reads);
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
