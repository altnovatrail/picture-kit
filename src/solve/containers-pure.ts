// The question of one pure drink followed through vessels that are poured together, out, or topped
// up with water, which the solver of containers answers.

import type { ContainersScene } from "../kinds/containers.ts";
import { add, isZero, less, mul, neg, one, type Rat, rat, sub, zero } from "../kinds/exact.ts";
import { int, isObj, largestNumber, list, type Obj, oneOf, only, type Problems } from "../read.ts";
import type { VesselRef } from "./containers.ts";
import { type Offered, type Proof, solved, unsolved } from "./proof.ts";
import { refOf } from "./question.ts";
import { checkWritten } from "./written.ts";

/**
 * - `pure-after`: what becomes of one pure drink, the juice, when vessels are poured together, out,
 *   or topped up with water from the tap; what a vessel holds is stirred after every move, so that
 *   what is poured from it is the same mixture as what stays. The vessels are those of a scene of one
 *   row, each capacity and level read, or with no scene givens.vessels. givens.pure tells what part
 *   of each vessel's drink is juice, and givens.moves the moves, the whole list done givens.times
 *   times. All is worked in exact fractions. `want` says what is asked:
 *   - "juice", "water": how much juice, or water, the vessel `of` holds at the end, a number;
 *   - "percent": how many percent of what it holds then is juice, a number;
 *   - "ratio": juice to water in it then, in the fewest whole parts, a text, "5 : 7";
 *   - "times": after how many times of the whole list the vessel `of` first holds less than the part
 *     `below` of the juice it held at the start, a number up to 100; givens.times is left out then;
 *   - "unknown": the one "?" of the givens, found from givens.then. Of an amount it is a number, every
 *     whole one from 1 to the largest capacity shown tried; of a mixture in givens.pure it is juice
 *     to water in that vessel, a text, "7 : 3".
 *
 * A vessel is named by its index from 0, or by the label a scene gives it. A scene may ask one
 * capacity, with `ask`: then it is the amount "?", the vessel stands empty at the start, and the
 * capacity drawn must be the amount found. A vessel that no move names is one to measure with: it
 * stands empty and holds just as much as some move pours.
 *
 * Refused: a vessel that would run over, or an amount that a vessel does not hold, with the move that
 * does it; two "?", or one that is not asked for; options that write one ratio twice. No answer where
 * the number asked is not whole, where a ratio has nothing on one side or a number above 100, where
 * no amount or mixture fits, or where a second one fits, a whole amount or not.
 *
 * A tank of 80, full of juice, loses "?" and gets as much water, twice, and 45 of juice are left: 20.
 * Of 24 full, "1/2" replaced 3 times leaves 3 of juice; "1/4" replaced each time leaves less than
 * "1/2" after 3 times.
 */
export type PureQuestion =
  | { ask: "pure-after"; want: "juice" | "water" | "percent" | "ratio"; of: VesselRef }
  | { ask: "pure-after"; want: "times"; of: VesselRef; below: string }
  | { ask: "pure-after"; want: "unknown" };

/**
 * A move: from a vessel or the "tap", which gives water, into another vessel or "out". Its amount is
 * a whole number, 1 to 10 000; a part of a capacity above 0 and below 1, "1/3" or "30%", of the vessel
 * it takes from or, from the tap, of the one it fills; "all" that the vessel holds, never from the
 * tap; or "?", the same unknown number wherever it stands.
 */
export type PureMove = {
  from: VesselRef | "tap";
  to: VesselRef | "out";
  amount: number | string;
};

export type PureGivens = {
  /** With no scene: 1 to 4 vessels, each capacity whole, 1 to 10 000, and its level whole, from 0. */
  vessels?: { capacity: number; level: number }[];
  /**
   * For each vessel in turn what part of its drink is juice: "1", "0", a fraction as "1/4", a percent
   * as "30%", or one "?" among them; "0" for an empty one. The bottom of a part is 100 at most.
   */
  pure: string[];
  /** 1 to 6 moves, in their order. */
  moves: PureMove[];
  /** How many times the whole list of moves is done, 1 to 10; left out, once. */
  times?: number;
  /**
   * With want "unknown" alone: how much juice the vessel `of` holds at the end, a whole number, 0 to
   * 10 000, or a part of what it holds then, "2/5" or "45%".
   */
  then?: { of: VesselRef; juice: number | string };
};

export const pureMembers = ["want", "of", "below"] as const;
const wants = ["juice", "water", "percent", "ratio", "times", "unknown"] as const;
const mostVessels = 4;
const mostMoves = 6;
const mostTimes = 10;
const mostRepeats = 100;
const mostBottom = 100;
const mostRatio = 100;
/** How many amounts that come near the one told are worked out exactly before the search gives up. */
const mostNear = 200;

const whole = (v: Rat) => v.d === 1n;
const numberOf = (v: Rat) => Number(v.n) / Number(v.d);

// --- reading ------------------------------------------------------------------------------------

type Amount = { whole: number } | { part: Rat } | "all" | "?";
type Move = { from: number | "tap"; to: number | "out"; amount: Amount };
/** Plan is a task read: capacities, undefined the one asked, and what the givens tell. */
type Plan = {
  caps: (number | undefined)[];
  levels: number[];
  pure: (Rat | undefined)[];
  moves: Move[];
  times: number;
  then?: { of: number; juice: number | Rat };
};

/** partOf reads a part of 1 as a fraction, "1/4", a percent, "30%", "1" or "0"; undefined when it is none. */
function partOf(written: unknown): Rat | undefined {
  const m =
    typeof written === "string" ? /^(\d{1,3})(?:\/([1-9]\d{0,2})|(%))?$/.exec(written) : null;
  if (!m) return undefined;
  const bottom = m[3] ? 100 : Number(m[2] ?? 1);
  const part = rat(Number(m[1]), bottom);
  return bottom > mostBottom || less(one, part) ? undefined : part;
}

const isInside = (part: Rat | undefined): part is Rat =>
  part !== undefined && !isZero(part) && less(part, one);

/** vesselsOf reads the vessels of the scene, or of the givens where there is none. */
function vesselsOf(g: Obj, scene: ContainersScene | undefined, problems: Problems) {
  if (scene) {
    if (g.vessels !== undefined)
      problems.push("givens.vessels: the scene draws the vessels; leave them out");
    return {
      labels: scene.vessels.map((v) => v.label),
      caps: scene.vessels.map((v) => (v.ask ? undefined : v.capacity)),
      levels: scene.steps[0]!.levels.map((l) => (l === "?" ? 0 : l)),
    };
  }
  const caps: number[] = [];
  const levels: number[] = [];
  list(g.vessels, "givens.vessels", problems, 1, mostVessels).forEach((v, i) => {
    const path = `givens.vessels[${i}]`;
    if (!isObj(v)) {
      problems.push(`${path}: must be a vessel, as {"capacity": 16, "level": 12}`);
      return;
    }
    only(v, ["capacity", "level"], path, problems, "a vessel");
    caps.push(int(v.capacity, `${path}.capacity`, problems, 1, largestNumber));
    levels.push(int(v.level, `${path}.level`, problems, 0, caps.at(-1)!));
  });
  return { labels: caps.map(() => undefined), caps, levels };
}

/** checkRow refuses a scene of more than one row, and what its one row does not tell. */
function checkRow(scene: ContainersScene, problems: Problems): void {
  if (scene.steps.length > 1)
    problems.push("steps: pure-after reads the vessels before any pour, one row of levels");
  if (scene.vessels.length > mostVessels)
    problems.push(`vessels: pure-after reads at most ${mostVessels} vessels`);
  if (scene.vessels.filter((v) => v.ask).length > 1)
    problems.push("vessels: pure-after asks one capacity at most");
  scene.steps[0]!.levels.forEach((l, i) => {
    if (l === "?") problems.push(`steps[0].levels[${i}]: pure-after reads every level; draw it`);
    else if (scene.vessels[i]!.ask && l !== 0)
      problems.push(`steps[0].levels[${i}]: the vessel whose capacity is asked stands empty`);
  });
}

function readAmount(value: unknown, path: string, problems: Problems): Amount {
  if (value === "all" || value === "?") return value;
  if (typeof value === "string") {
    const part = partOf(value);
    if (isInside(part)) return { part };
    problems.push(
      `${path}: must be a whole number, a part of the capacity above 0 and below 1, as "1/3", "all" or "?"`,
    );
    return "all";
  }
  return { whole: int(value, path, problems, 1, largestNumber) };
}

/** readMoves reads the moves, each end as a vessel's index, the tap or out. */
function readMoves(
  value: unknown,
  ref: (v: unknown, path: string) => number | undefined,
  problems: Problems,
): Move[] {
  return list(value, "givens.moves", problems, 1, mostMoves).flatMap((m, k) => {
    const path = `givens.moves[${k}]`;
    if (!isObj(m)) {
      problems.push(`${path}: must be a move, as {"from": 0, "to": "out", "amount": 10}`);
      return [];
    }
    only(m, ["from", "to", "amount"], path, problems, "a move");
    const from = m.from === "tap" ? "tap" : ref(m.from, `${path}.from`);
    const to = m.to === "out" ? "out" : ref(m.to, `${path}.to`);
    const amount = readAmount(m.amount, `${path}.amount`, problems);
    if (from === undefined || to === undefined) return [];
    if (from === to) problems.push(`${path}.to: must be another vessel than from`);
    if (from === "tap" && to === "out")
      problems.push(`${path}: the tap pours into a vessel, not out`);
    if (from === "tap" && m.amount === "all")
      problems.push(`${path}.amount: the tap has no end; give how much it pours`);
    return [{ from, to, amount }];
  });
}

function readPure(value: unknown, levels: readonly number[], problems: Problems) {
  const pure = list(value, "givens.pure", problems, levels.length, levels.length);
  return pure.map((p, i) => {
    const part = partOf(p);
    if (levels[i] === 0) {
      if (p !== "0") problems.push(`givens.pure[${i}]: the vessel is empty; write "0"`);
    } else if (!part && p !== "?")
      problems.push(
        `givens.pure[${i}]: must be a part from 0 to 1, as "1", "1/4" or "30%", or "?"`,
      );
    return part;
  });
}

function readThen(
  value: unknown,
  ref: (v: unknown, path: string) => number | undefined,
  problems: Problems,
): Plan["then"] {
  if (!isObj(value)) {
    problems.push('givens.then: must be what is found at the end, as {"of": 0, "juice": 45}');
    return undefined;
  }
  only(value, ["of", "juice"], "givens.then", problems, "then");
  const of = ref(value.of, "givens.then.of");
  const part = partOf(value.juice);
  if (typeof value.juice === "string" && !part)
    problems.push('givens.then.juice: must be a whole number, or a part from 0 to 1, as "2/5"');
  const juice = part ?? int(value.juice, "givens.then.juice", problems, 0, largestNumber);
  return of === undefined ? undefined : { of, juice };
}

/** checkIdle refuses a vessel that no move names and that measures none of them. */
function checkIdle(plan: Plan, problems: Problems): void {
  plan.caps.forEach((cap, i) => {
    if (plan.moves.some((m) => m.from === i || m.to === i)) return;
    const measures = plan.moves.some(({ amount: a }) =>
      cap === undefined ? a === "?" : typeof a === "object" && "whole" in a && a.whole === cap,
    );
    if (plan.levels[i] !== 0 || !measures)
      problems.push(
        `givens.moves: none names vessels[${i}]; such a vessel stands empty and holds as much as a move pours`,
      );
  });
}

/** checkUnknown holds the "?" of the givens, one at most, to what the question wants. */
function checkUnknown(want: string, plan: Plan, g: Obj, problems: Problems): void {
  const mixtures = plan.pure.filter((p) => p === undefined).length;
  const amounts = plan.moves.some((m) => m.amount === "?") ? 1 : 0;
  const unknown = want === "unknown";
  if (plan.caps.includes(undefined) && amounts === 0)
    problems.push('vessels: a capacity is asked, and no move pours "?"');
  if (mixtures + amounts > 1) problems.push('givens: hold two unknowns; give one "?"');
  else if (unknown && mixtures + amounts === 0)
    problems.push('question.want: unknown asks for the "?" of the givens, and there is none');
  else if (!unknown && mixtures + amounts > 0)
    problems.push(`question.want: ${want} reads givens with no "?"; ask unknown for it`);
  if (!unknown && g.then !== undefined)
    problems.push("givens.then: only want unknown is found from what is there at the end");
}

/** readPlan reads the givens and the vessels of a task, and records what is wrong with them. */
function readPlan(
  want: string,
  givens: unknown,
  scene: ContainersScene | undefined,
  problems: Problems,
): { plan: Plan; ref: (v: unknown, path: string) => number | undefined } | undefined {
  if (!isObj(givens)) {
    problems.push(
      'givens: must be an object, as {"pure": ["1"], "moves": [{"from": 0, "to": "out", "amount": 10}]}',
    );
    return undefined;
  }
  const members = ["vessels", "pure", "moves", "times", "then"];
  only(givens, members, "givens", problems, "the givens of pure-after");
  if (scene) checkRow(scene, problems);
  const { labels, caps, levels } = vesselsOf(givens, scene, problems);
  const ref = (v: unknown, path: string) =>
    refOf(v, labels, scene ? "vessels" : "givens.vessels", path, problems);
  const pure = readPure(givens.pure, levels, problems);
  const moves = readMoves(givens.moves, ref, problems);
  if (want === "times" && givens.times !== undefined)
    problems.push("givens.times: how many times is asked; leave it out");
  const times =
    givens.times === undefined ? 1 : int(givens.times, "givens.times", problems, 1, mostTimes);
  const then = want === "unknown" ? readThen(givens.then, ref, problems) : undefined;
  return { plan: { caps, levels, pure, moves, times, ...(then ? { then } : {}) }, ref };
}

// --- pouring ------------------------------------------------------------------------------------

/** Field is the arithmetic a run is worked in: exact fractions, or numbers where a search is quick. */
type Field<T> = {
  of(v: number): T;
  add(a: T, b: T): T;
  sub(a: T, b: T): T;
  /** a × b ÷ c. */
  share(a: T, b: T, c: T): T;
  less(a: T, b: T): boolean;
  isZero(a: T): boolean;
};

const exact: Field<Rat> = {
  of: (v) => rat(v),
  add,
  sub,
  share: (a, b, c) => rat(a.n * b.n * c.d, a.d * b.d * c.n),
  less,
  isZero,
};
const quick: Field<number> = {
  of: (v) => v,
  add: (a, b) => a + b,
  sub: (a, b) => a - b,
  share: (a, b, c) => (a * b) / c,
  less: (a, b) => a < b,
  isZero: (a) => a === 0,
};

/** Held is what the vessels hold: how much, and how much of it is juice. */
type Held<T> = { levels: T[]; juice: T[] };
/** Stuck is the move that cannot be made, by its index, and why. */
type Stuck = { move: number; why: string };
const isStuck = (v: object): v is Stuck => "why" in v;

/**
 * Scaled is a plan with every capacity, level and amount a whole number, all of them times one scale,
 * so that a quick run keeps every level exact.
 */
type Scaled = {
  scale: number;
  caps: number[];
  levels: number[];
  moves: { from: number | "tap"; to: number | "out"; amount: number | "all" }[];
};

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

/**
 * scaled puts the amount "?", if there is one, into a plan and brings its numbers to whole ones, a
 * "?" that is a part over `fine` too.
 */
function scaled(plan: Plan, unknown: number, fine = 1): Scaled {
  const bottoms = plan.moves.flatMap(({ amount: a }) =>
    typeof a === "object" && "part" in a ? [Number(a.part.d)] : [],
  );
  const scale = bottoms.reduce((all, b) => (all / gcd(all, b)) * b, fine);
  const caps = plan.caps.map((c) => (c ?? unknown) * scale);
  return {
    scale,
    caps,
    levels: plan.levels.map((l) => l * scale),
    moves: plan.moves.map(({ from, to, amount: a }) => {
      if (a === "all") return { from, to, amount: a };
      if (a === "?") return { from, to, amount: unknown * scale };
      if ("whole" in a) return { from, to, amount: a.whole * scale };
      const of = caps[(from === "tap" ? to : from) as number]!;
      return { from, to, amount: (of / Number(a.part.d)) * Number(a.part.n) };
    }),
  };
}

/** poured does the moves of a plan once, or tells the move that cannot be made. */
function poured<T>(f: Field<T>, { caps, moves }: Scaled, held: Held<T>): Held<T> | Stuck {
  const levels = [...held.levels];
  const juice = [...held.juice];
  for (const [move, { from, to, amount }] of moves.entries()) {
    const moved = amount === "all" ? levels[from as number]! : f.of(amount);
    let pure = f.of(0);
    if (f.isZero(moved))
      return { move, why: `vessels[${from}] is empty, and the move pours nothing` };
    if (from !== "tap") {
      const has = levels[from]!;
      if (f.less(has, moved)) return { move, why: `vessels[${from}] does not hold so much` };
      pure = f.share(juice[from]!, moved, has);
      levels[from] = f.sub(has, moved);
      juice[from] = f.sub(juice[from]!, pure);
    }
    if (to !== "out") {
      levels[to] = f.add(levels[to]!, moved);
      juice[to] = f.add(juice[to]!, pure);
      if (f.less(f.of(caps[to]!), levels[to]!)) return { move, why: `vessels[${to}] runs over` };
    }
  }
  return { levels, juice };
}

/** start is what the vessels hold at first, mixture the one that is unknown. */
const start = <T>(f: Field<T>, plan: Plan, s: Scaled, mixture: Rat): Held<T> => ({
  levels: s.levels.map((l) => f.of(l)),
  juice: s.levels.map((l, i) => {
    const { n, d } = plan.pure[i] ?? mixture;
    return f.share(f.of(l), f.of(Number(n)), f.of(Number(d)));
  }),
});

/** runOf does the moves of a plan as many times as it says. */
function runOf<T>(f: Field<T>, plan: Plan, s: Scaled, mixture = zero): Held<T> | Stuck {
  let held: Held<T> | Stuck = start(f, plan, s, mixture);
  for (let k = 0; k < plan.times && !isStuck(held); k++) held = poured(f, s, held);
  return held;
}

// --- the answers --------------------------------------------------------------------------------

const ratioOf = (juice: Rat, water: Rat, reads: string[]): Proof => {
  if (isZero(juice) || isZero(water))
    return unsolved(
      `there is ${isZero(juice) ? "no juice" : "no water"} in it, and no ratio`,
      reads,
    );
  const { n, d } = rat(juice.n * water.d, juice.d * water.n);
  if (n > mostRatio || d > mostRatio)
    return unsolved(`the ratio is ${n} : ${d}, with a number above ${mostRatio}`, reads);
  return solved({ text: `${n} : ${d}` }, reads);
};

/** wholeOf answers with a whole number, or tells the number that is none. */
function wholeOf(v: Rat, reads: string[]): Proof {
  if (whole(v)) return solved({ number: Number(v.n) }, reads);
  return unsolved(`the answer is ${v.n}/${v.d}, no whole number`, reads);
}

/** timesOf counts how often the moves are done until less than a part of the juice is left. */
function timesOf(plan: Plan, of: number, below: Rat, reads: string[]): Proof {
  const s = scaled(plan, 0);
  let held: Held<Rat> | Stuck = start(exact, plan, s, zero);
  const bound = mul(held.juice[of]!, below);
  for (let k = 1; k <= mostRepeats; k++) {
    held = poured(exact, s, held);
    if (isStuck(held)) return unsolved(`time ${k} cannot be done: ${held.why}`, reads);
    if (less(held.juice[of]!, bound)) return solved({ number: k }, reads);
  }
  return unsolved(`so little juice is not left after ${mostRepeats} times`, reads);
}

/** missing is how much juice the vessel of then holds more than is told, scaled as the run is. */
function missing<T>(f: Field<T>, then: NonNullable<Plan["then"]>, s: Scaled, held: Held<T>): T {
  const { of, juice } = then;
  const told =
    typeof juice === "number"
      ? f.of(juice * s.scale)
      : f.share(held.levels[of]!, f.of(Number(juice.n)), f.of(Number(juice.d)));
  return f.sub(held.juice[of]!, told);
}

/** mixtureOf finds the one mixture unknown: the juice at the end grows evenly with it. */
function mixtureOf(plan: Plan, reads: string[]): Proof {
  const s = scaled(plan, 0);
  const [none, all] = [zero, one].map((p) => {
    const held = runOf(exact, plan, s, p) as Held<Rat>;
    return missing(exact, plan.then!, s, held);
  }) as [Rat, Rat];
  const grows = sub(all, none);
  if (isZero(grows)) return unsolved("what is there at the end does not tell the mixture", reads);
  const part = rat(-none.n * grows.d, none.d * grows.n);
  if (less(part, zero) || less(one, part))
    return unsolved("no mixture gives what is there at the end", reads);
  return ratioOf(part, sub(one, part), reads);
}

/** How many amounts are tried for each unit: a second amount that fits may lie between two whole ones. */
const fine = 4;
/** An amount that stands for next to nothing, where every smaller one can be poured too. */
const nearZero = 1e-3;

/**
 * edgeOf comes as near as numbers go to where an amount stops being one that can be poured, between
 * one that can and one that cannot.
 */
function edgeOf(can: number, cannot: number, isPoured: (v: number) => boolean): number {
  let [inside, outside] = [can, cannot];
  for (let k = 0; k < 40; k++) {
    const middle = (inside + outside) / 2;
    if (isPoured(middle)) inside = middle;
    else outside = middle;
  }
  return inside;
}

/**
 * amountOf finds the one amount unknown: every whole one that can be poured is run quickly, and one
 * that comes near is worked out exactly. So are the quarters between them, and the least and the most
 * that can be poured: where one of them fits too, or the juice passes what is told between two of
 * them, an amount that is not whole fits. What the vessels hold grows or falls evenly with the amount,
 * so that the amounts that can be poured lie side by side, with none left out.
 */
function amountOf(plan: Plan, scene: ContainersScene | undefined, reads: string[]): Proof {
  const most = Math.max(...plan.caps.map((c) => c ?? 0));
  const gapOf = (v: number): number | undefined => {
    const s = scaled(plan, v, fine);
    const held = runOf(quick, plan, s);
    return isStuck(held) ? undefined : missing(quick, plan.then!, s, held) / s.scale;
  };
  const isPoured = (v: number) => gapOf(v) !== undefined;
  const close = 1e-9 * most;
  const fit: number[] = [];
  let between: number | undefined;
  let near = 0;
  let last: { at: number; side: number } | undefined;
  const pass = (at: number, side: number) => {
    const from = last?.at ?? at;
    if (!Number.isInteger(at) && side === 0) between = Math.floor(at);
    if (last && last.side * side < 0) between = Math.floor(from);
    last = { at, side };
  };
  const edge = (can: number, cannot: number) => {
    const at = cannot === 0 && isPoured(nearZero) ? nearZero : edgeOf(can, cannot, isPoured);
    const gap = gapOf(at)!;
    // An edge that is a whole amount was tried as one.
    if (Math.abs(at - Math.round(at)) > close) pass(at, Math.abs(gap) < close ? 0 : Math.sign(gap));
  };
  for (let k = 1; k <= most * fine && fit.length < 2; k++) {
    const v = k / fine;
    let gap = gapOf(v);
    if (gap === undefined) {
      if (last) {
        edge(last.at, v);
        break;
      }
      continue;
    }
    if (Math.abs(gap) < close) {
      if (++near > mostNear) return unsolved("too many amounts come near what is told", reads);
      const s = scaled(plan, v, fine);
      gap = numberOf(missing(exact, plan.then!, s, runOf(exact, plan, s) as Held<Rat>));
      if (gap === 0 && Number.isInteger(v)) fit.push(v);
    }
    if (!last) edge(v, v - 1 / fine);
    pass(v, Math.sign(gap));
  }
  if (fit.length === 0)
    return unsolved(
      between === undefined
        ? "no amount gives what is there at the end"
        : `only an amount between ${between} and ${between + 1} gives what is there at the end`,
      reads,
    );
  const numbers = fit.map((number) => ({ number }));
  if (fit.length > 1) return unsolved(`${fit.join(" and ")} both fit`, reads, numbers);
  if (between !== undefined)
    return unsolved(`${fit[0]} fits, and so does one between ${between} and ${between + 1}`, reads);
  const drawn = scene?.vessels.find((v) => v.ask)?.capacity ?? fit[0];
  if (drawn !== fit[0])
    return unsolved(
      `the amount is ${fit[0]}, and the vessel asked is drawn to hold ${drawn}`,
      reads,
    );
  return solved(numbers[0]!, reads);
}

// --- the question -------------------------------------------------------------------------------

/** checkPure lists what is wrong with a pure-after, its givens, its vessels and its moves. */
export function checkPure(
  q: Obj,
  givens: unknown,
  scene: ContainersScene | undefined,
  offered: Offered,
  problems: Problems,
): void {
  const before = problems.length;
  const want = oneOf(q.want, wants, "question.want", problems);
  if (problems.length > before) return;
  const read = readPlan(want, givens, scene, problems);
  if (!read) return;
  const { plan, ref } = read;
  let of: number | undefined;
  if (want !== "unknown") of = ref(q.of, "question.of");
  else if (q.of !== undefined)
    problems.push('question.of: unknown asks for the one "?"; leave it out');
  if (want === "times") {
    if (!isInside(partOf(q.below)))
      problems.push('question.below: must be a part above 0 and below 1, as "1/2"');
  } else if (q.below !== undefined) problems.push("question.below: only want times takes it");
  if (problems.length > before) return;
  checkUnknown(want, plan, givens as Obj, problems);
  checkIdle(plan, problems);
  if (want === "ratio" || plan.pure.includes(undefined)) checkWritten("ratio", offered, problems);
  if (want === "times" && (plan.levels[of!] === 0 || isZero(plan.pure[of!] ?? one)))
    problems.push("question.of: the vessel holds no juice at the start");
  if (problems.length > before || plan.moves.some((m) => m.amount === "?")) return;
  const end = runOf(exact, plan, scaled(plan, 0));
  if (isStuck(end)) problems.push(`givens.moves[${end.move}]: ${end.why}`);
}

/** solvePure answers a pure-after that checkPure passed; reads are the facts of its scene. */
export function solvePure(
  q: PureQuestion,
  givens: PureGivens,
  scene: ContainersScene | undefined,
  reads: string[],
): Proof {
  const { plan, ref } = readPlan(q.want, givens, scene, [])!;
  if (q.want === "unknown")
    return plan.pure.includes(undefined) ? mixtureOf(plan, reads) : amountOf(plan, scene, reads);
  const of = ref(q.of, "")!;
  if (q.want === "times") return timesOf(plan, of, partOf(q.below)!, reads);
  const s = scaled(plan, 0);
  const held = runOf(exact, plan, s) as Held<Rat>;
  const scale = rat(1, s.scale);
  const juice = mul(held.juice[of]!, scale);
  const water = add(mul(held.levels[of]!, scale), neg(juice));
  if (q.want === "juice") return wholeOf(juice, reads);
  if (q.want === "water") return wholeOf(water, reads);
  if (q.want === "ratio") return ratioOf(juice, water, reads);
  const all = add(juice, water);
  if (isZero(all)) return unsolved("the vessel is empty at the end", reads);
  return wholeOf(exact.share(rat(100), juice, all), reads);
}
