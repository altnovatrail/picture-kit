import {
  cubic,
  isBlock,
  lidOf,
  pouredOf,
  rateOf,
  type State,
  type Stone,
  showOf,
  sizeOf,
  statesOf,
  type TanksScene,
  unitOf,
  unknownOf,
} from "../kinds/tanks.ts";
import {
  add,
  cmp,
  div,
  fill,
  fromNumber,
  litre,
  mul,
  places,
  type Q,
  rat,
  say,
  sub,
  toNumber,
  waterAt,
  zero,
} from "../kinds/tanks-parts.ts";
import { oneOf, type Problems } from "../read.ts";
import { noScene, type Proof, type Solver, solved, unsolved, type Value } from "./proof.ts";
import { askOf, noGivens, refOf, sceneless } from "./question.ts";

/**
 * The questions of tanks of water. A tank is named by its label, or by its
 * place among the pictures, from 0; it may be left out where the picture
 * leaves no doubt — one tank, the one with "?", the one poured into. A level
 * is in the scene's unit of length; a volume in litres when the scene writes
 * volumes in litres, else in cubic units; a time in minutes. An answer is a
 * number, whole or a decimal of up to 3 places: a question whose answer no
 * such number writes, as 22/3, is refused.
 *
 * - `level`: how deep the water stands in `tank` — at its "?", after an
 *   arrow; once its drop has fallen in; once all the water of another tank
 *   is poured into it; or after its tap and drain have run `minutes`
 *   minutes —, a number; water that would rise over the top spills, so the
 *   level is the tank's height then.
 * - `rise`: how much that level is above the level before, a number.
 * - `volume`: a volume, a number: `of` "stone", one stone of volume "?",
 *   from the levels before and after it fell in; "water", the water in
 *   `tank`; "tank", all it holds when empty, from its edges or the areas of
 *   its faces; "room", the water that fills it to the top as it is; "spill",
 *   the water that spills over its top when its drop falls in or another
 *   tank is poured into it.
 * - `time`: how many minutes its tap and drain together take to bring the
 *   water of `tank` `until` "full", the default, or "empty", or a level,
 *   a number; the text "never" when they never do.
 * - `first-full`: which tank its tap fills first, a text, its label; with
 *   two filled at once, it has no answer.
 * - `fewest-stones`: the fewest stones like the one above `tank` that
 *   raise its water to `level`, or to its top, a number.
 * - `area`: the area of all the faces of `tank`, a number: six for a closed
 *   tank, five for a tank open at the top.
 * - `edge`: the edge `which` of a closed tank that shows the areas of its
 *   faces, a number.
 *
 * Every answer is worked out exactly, as fractions, with no search; the
 * stones of fewest-stones are counted by one division, up to 10 000.
 */
export type TanksQuestion =
  | { ask: "level" | "rise"; tank?: string | number; minutes?: number }
  | { ask: "volume"; of: Of; tank?: string | number }
  | { ask: "time"; tank?: string | number; until?: "full" | "empty" | number }
  | { ask: "first-full" }
  | { ask: "fewest-stones"; tank?: string | number; level?: number }
  | { ask: "area"; tank?: string | number }
  | { ask: "edge"; which: Edge; tank?: string | number };

const ofs = ["stone", "water", "tank", "room", "spill"] as const;
type Of = (typeof ofs)[number];
const edges = ["length", "width", "height"] as const;
type Edge = (typeof edges)[number];

const members = {
  level: ["tank", "minutes"],
  rise: ["tank", "minutes"],
  volume: ["of", "tank"],
  time: ["tank", "until"],
  "first-full": [],
  "fewest-stones": ["tank", "level"],
  area: ["tank"],
  edge: ["which", "tank"],
} as const;
type Ask = keyof typeof members;

/** The members of a panel a question may read. */
type Member = "size" | "water" | "things" | "drop" | "tap" | "drain";

const mostStones = 10_000;
const never: Value = { text: "never" };

/** Worked is what a question comes to: an exact amount or a value, with the reads; or why it cannot. */
type Worked =
  | { amount: Q; reads: string[] }
  | { value: Value; reads: string[] }
  | { none: string; reads: string[] }
  | { refuse: string };

/**
 * readsOf names the members of a panel a question reads, of its size, water, things, drop, tap
 * and drain: each group of things, and each member the panel has.
 */
function readsOf(scene: TanksScene, i: number, which: readonly Member[]): string[] {
  const t = scene.tanks[i]!;
  return which.flatMap((m) => {
    if (m === "size") return [`tanks[${i}].size`];
    if (m === "things" || m === "drop") return (t[m] ?? []).map((_, j) => `tanks[${i}].${m}[${j}]`);
    return t[m] === undefined ? [] : [`tanks[${i}].${m}`];
  });
}

/** chainOf is the panel and every panel before it that it follows by arrows. */
function chainOf(scene: TanksScene, i: number): number[] {
  const out = [i];
  for (let k = i; k > 0 && scene.tanks[k]!.after === true; k--) out.unshift(k - 1);
  return out;
}

function chainReads(scene: TanksScene, i: number): string[] {
  return chainOf(scene, i).flatMap((k) => readsOf(scene, k, ["size", "water", "things", "drop"]));
}

/** distinct is how many tanks the pictures show: a panel after an arrow shows the tank before. */
function distinct(scene: TanksScene): number {
  return scene.tanks.filter((t) => t.after !== true).length;
}

/** targetOf is the panel a question asks about, or a problem when it cannot tell which. */
function targetOf(
  scene: TanksScene,
  q: Record<string, unknown>,
  ask: Ask,
  problems: Problems,
): number | undefined {
  if (q.tank !== undefined)
    return refOf(
      q.tank,
      scene.tanks.map((t) => t.label),
      "tanks",
      "question.tank",
      problems,
    );
  if (scene.tanks.length === 1) return 0;
  const asked = scene.tanks.findIndex((t) => t.water === "?");
  if ((ask === "level" || ask === "rise") && asked >= 0) return asked;
  if ((ask === "level" || ask === "rise" || (ask === "volume" && q.of === "spill")) && scene.pour)
    return scene.tanks.findIndex((t) => t.label === scene.pour!.to);
  const dropping = scene.tanks.flatMap((t, i) => (t.drop ? [i] : []));
  if (
    (ask === "fewest-stones" || ask === "level" || ask === "rise" || ask === "volume") &&
    dropping.length === 1
  )
    return dropping[0];
  if (distinct(scene) === 1) return 0;
  problems.push("question.tank: there are several tanks; name one by its label");
  return undefined;
}

/** inUnits gives a volume of cubic units in the scene's units of volume: litres when it writes them. */
function inUnits(scene: TanksScene, v: Q): Q {
  return scene.litres ? div(v, litre[unitOf(scene)]) : v;
}

function levelAfter(
  scene: TanksScene,
  i: number,
  minutes: number | undefined,
  states: readonly State[],
): Worked {
  const t = scene.tanks[i]!;
  const st = states[i]!;
  const name = t.label === undefined ? "the tank" : `tank ${t.label}`;
  if (minutes !== undefined) {
    if (t.tap === undefined && t.drain === undefined)
      return { refuse: `question.minutes: ${name} has no tap or drain to run` };
    const water = add(st.water!, mul(rateOf(scene, i), fromNumber(minutes)));
    const level = cmp(water, zero) <= 0 ? zero : fill(st.base, st.height, st.load!, water).level;
    return {
      amount: level,
      reads: readsOf(scene, i, ["size", "water", "things", "tap", "drain"]),
    };
  }
  if (t.after === true) {
    if (t.water !== "?")
      return { refuse: `question.tank: the level of ${name} is drawn; ask it of a "?"` };
    // The check holds a "?" after an arrow to a tank whose water the pictures tell.
    return { amount: st.level!, reads: chainReads(scene, i) };
  }
  if (t.drop) {
    if (!st.fallen)
      return { refuse: `question.tank: the pictures do not tell the volume of what falls in` };
    return {
      amount: st.fallen.level,
      reads: readsOf(scene, i, ["size", "water", "things", "drop"]),
    };
  }
  if (scene.pour && scene.pour.to === t.label) {
    const poured = pouredOf(scene)!;
    const from = scene.tanks.findIndex((k) => k.label === scene.pour!.from);
    return {
      amount: poured.level,
      reads: [
        "pour",
        ...readsOf(scene, from, ["size", "water", "things"]),
        ...readsOf(scene, i, ["size", "water", "things"]),
      ],
    };
  }
  return { refuse: `question.tank: nothing changes the water of ${name}; its level is drawn` };
}

function levelBefore(scene: TanksScene, i: number, states: readonly State[]): Q | undefined {
  const t = scene.tanks[i]!;
  if (t.after === true) return states[i - 1]!.level;
  return states[i]!.level;
}

function volumeOf(scene: TanksScene, i: number, of: Of, states: readonly State[]): Worked {
  const t = scene.tanks[i]!;
  const st = states[i]!;
  const [l, w, h] = sizeOf(scene, i);
  if (of === "tank") return { amount: rat(l * w * h), reads: [`tanks[${i}].size`] };
  if (of === "stone") {
    const u = unknownOf(scene);
    if (!u) return { refuse: 'question.of: no stone of volume "?" is dropped in' };
    if (u.volume === undefined)
      return { refuse: "question.of: the levels before and after do not tell the stone's volume" };
    return { amount: u.volume, reads: chainReads(scene, u.panel + 1) };
  }
  if (of === "spill") {
    if (t.drop && st.fallen)
      return {
        amount: st.fallen.spill,
        reads: readsOf(scene, i, ["size", "water", "things", "drop"]),
      };
    if (scene.pour && scene.pour.to === t.label) {
      const worked = levelAfter(scene, i, undefined, states);
      if ("amount" in worked) return { amount: pouredOf(scene)!.spill, reads: worked.reads };
    }
    return { refuse: "question.of: nothing falls or is poured into that tank, so nothing spills" };
  }
  if (st.water === undefined || st.load === undefined)
    return { refuse: "question.tank: the pictures do not tell how much water that tank holds" };
  const reads =
    t.after === true ? chainReads(scene, i) : readsOf(scene, i, ["size", "water", "things"]);
  if (of === "water") return { amount: st.water, reads };
  return { amount: sub(waterAt(st.base, st.load, st.height), st.water), reads };
}

/** timeTo is how long the taps of a panel take to bring its water to an amount, or never. */
function timeTo(scene: TanksScene, i: number, target: Q, states: readonly State[]): Q | undefined {
  const st = states[i]!;
  const delta = sub(target, st.water!);
  const rate = rateOf(scene, i);
  if (cmp(delta, zero) === 0) return zero;
  if (cmp(rate, zero) === 0 || cmp(delta, zero) * cmp(rate, zero) < 0) return undefined;
  return div(delta, rate);
}

function timeOf(
  scene: TanksScene,
  i: number,
  until: "full" | "empty" | number,
  states: readonly State[],
): Worked {
  const t = scene.tanks[i]!;
  const st = states[i]!;
  if (t.tap === undefined && t.drain === undefined)
    return { refuse: "question.tank: that tank has no tap or drain" };
  if (typeof until === "number" && until > toNumber(st.height))
    return { refuse: `question.until: a level of ${until} is above the tank's top` };
  const level = until === "full" ? st.height : until === "empty" ? zero : fromNumber(until);
  const target = cmp(level, zero) === 0 ? zero : waterAt(st.base, st.load!, level);
  const reads = readsOf(scene, i, ["size", "water", "things", "tap", "drain"]);
  const time = timeTo(scene, i, target, states);
  return time === undefined ? { value: never, reads } : { amount: time, reads };
}

function firstFull(scene: TanksScene, states: readonly State[]): Worked {
  const panels = scene.tanks.flatMap((t, i) => (t.tap !== undefined ? [i] : []));
  if (panels.length < 2)
    return { refuse: "question.ask: first-full needs two tanks with taps or more" };
  const reads = scene.tanks.flatMap((_, i) =>
    readsOf(scene, i, ["size", "water", "things", "tap", "drain"]),
  );
  const times = panels.map((i) => ({
    i,
    time: timeTo(scene, i, waterAt(states[i]!.base, states[i]!.load!, states[i]!.height), states),
  }));
  const done = times.filter((k) => k.time !== undefined) as { i: number; time: Q }[];
  if (done.length === 0) return { none: "no tap ever fills its tank", reads };
  const least = done.reduce((m, k) => (cmp(k.time, m.time) < 0 ? k : m), done[0]!);
  const tied = done.filter((k) => cmp(k.time, least.time) === 0);
  if (tied.length > 1)
    return {
      none: `tanks ${tied.map((k) => scene.tanks[k.i]!.label).join(" and ")} are full at once, after ${say(least.time)} minutes`,
      reads,
    };
  return { value: { text: scene.tanks[least.i]!.label! }, reads };
}

function fewestStones(
  scene: TanksScene,
  i: number,
  level: number | undefined,
  states: readonly State[],
): Worked {
  const t = scene.tanks[i]!;
  const st = states[i]!;
  const drop = t.drop ?? [];
  if (
    drop.length !== 1 ||
    isBlock(drop[0]!) ||
    drop[0]!.stone === "?" ||
    (drop[0]!.count ?? 1) !== 1
  )
    return {
      refuse:
        "question.tank: fewest-stones reads one stone of a volume drawn above the tank, to stand for them all",
    };
  if (level !== undefined && level > toNumber(st.height))
    return { refuse: `question.level: a level of ${level} is above the tank's top` };
  const target = level === undefined ? st.height : fromNumber(level);
  const v = cubic(scene, (drop[0] as Stone).stone as number);
  const need = sub(waterAt(st.base, st.load!, target), st.water!);
  const k =
    cmp(need, zero) <= 0 ? 0 : Number((need.n * v.d + (need.d * v.n - 1n)) / (need.d * v.n));
  if (k > mostStones) return { refuse: `question.ask: it takes more than ${mostStones} stones` };
  return { amount: rat(k), reads: readsOf(scene, i, ["size", "water", "things", "drop"]) };
}

function areaOf(scene: TanksScene, i: number): Worked {
  const [l, w, h] = sizeOf(scene, i);
  const all = lidOf(scene, i) ? 2 * (l * w + l * h + w * h) : l * w + 2 * (l * h + w * h);
  return { amount: rat(all), reads: [`tanks[${i}].size`] };
}

function edgeOf(scene: TanksScene, i: number, which: Edge): Worked {
  if (showOf(scene, i) !== "faces")
    return { refuse: "question.tank: edge reads a closed tank that shows the areas of its faces" };
  const [l, w, h] = sizeOf(scene, i);
  return {
    amount: rat(which === "length" ? l : which === "width" ? w : h),
    reads: [`tanks[${i}].size`],
  };
}

/** work works a question out, the panel it asks about found. */
function work(scene: TanksScene, q: TanksQuestion, i: number): Worked {
  const states = statesOf(scene, unknownOf(scene)?.volume);
  const st = states[i]!;
  const hasWater = st.water !== undefined && st.load !== undefined;
  switch (q.ask) {
    case "level":
    case "rise": {
      if (!hasWater && scene.tanks[i]!.after !== true)
        return { refuse: "question.tank: the pictures do not tell how much water that tank holds" };
      const after = levelAfter(scene, i, q.minutes, states);
      if (q.ask === "level" || !("amount" in after)) return after;
      const before = levelBefore(scene, i, states);
      if (before === undefined) return { refuse: "question.tank: the level before is not shown" };
      const rise = sub(after.amount, before);
      if (cmp(rise, zero) < 0)
        return {
          refuse: `question.ask: the water falls by ${say(sub(before, after.amount))}; ask its level`,
        };
      return { amount: rise, reads: after.reads };
    }
    case "volume": {
      const worked = volumeOf(scene, i, q.of, states);
      return "amount" in worked
        ? { amount: inUnits(scene, worked.amount), reads: worked.reads }
        : worked;
    }
    case "time":
      if (!hasWater)
        return { refuse: "question.tank: the pictures do not tell how much water that tank holds" };
      return timeOf(scene, i, q.until ?? "full", states);
    case "first-full":
      return firstFull(scene, states);
    case "fewest-stones":
      if (!hasWater)
        return { refuse: "question.tank: the pictures do not tell how much water that tank holds" };
      return fewestStones(scene, i, q.level, states);
    case "area":
      return areaOf(scene, i);
    default:
      return edgeOf(scene, i, q.which);
  }
}

function checkMembers(ask: Ask, q: Record<string, unknown>, problems: Problems): void {
  if (
    q.minutes !== undefined &&
    (typeof q.minutes !== "number" || !(q.minutes > 0) || q.minutes > 10_000)
  )
    problems.push("question.minutes: must be a number of minutes above 0, up to 10000");
  if (ask === "volume") oneOf(q.of, ofs, "question.of", problems);
  if (ask === "edge") oneOf(q.which, edges, "question.which", problems);
  if (
    q.until !== undefined &&
    q.until !== "full" &&
    q.until !== "empty" &&
    !(typeof q.until === "number" && q.until >= 0)
  )
    problems.push('question.until: must be "full", "empty" or a level');
  if (q.level !== undefined && !(typeof q.level === "number" && q.level > 0))
    problems.push("question.level: must be a level above 0");
}

function check(question: unknown, givens: unknown, scene: TanksScene | undefined): string[] {
  const problems: Problems = [];
  noGivens(givens, problems);
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  if (!scene) {
    sceneless(ask, "a scene of tanks", problems);
    return problems;
  }
  checkMembers(ask, q, problems);
  if (problems.length > 0) return problems;
  const i =
    ask === "first-full" || (ask === "volume" && q.of === "stone")
      ? 0
      : targetOf(scene, q, ask, problems);
  if (i === undefined) return problems;
  const worked = work(scene, q as unknown as TanksQuestion, i);
  if ("refuse" in worked) problems.push(worked.refuse);
  else if ("amount" in worked) {
    const p = places(worked.amount);
    if (p === undefined || p > 3)
      problems.push(
        `question: the answer comes to ${say(worked.amount)}, which no number of up to 3 decimal places writes; choose other numbers`,
      );
  }
  return problems;
}

function solve(scene: TanksScene | undefined, question: TanksQuestion): Proof {
  if (!scene) return noScene;
  const q = question as unknown as Record<string, unknown>;
  const i =
    question.ask === "first-full" || (question.ask === "volume" && question.of === "stone")
      ? 0
      : targetOf(scene, q, question.ask, [])!;
  const worked = work(scene, question, i);
  if ("refuse" in worked) return unsolved(worked.refuse, []);
  if ("none" in worked) return unsolved(worked.none, worked.reads);
  if ("value" in worked) return solved(worked.value, worked.reads);
  return solved({ number: toNumber(worked.amount) }, worked.reads);
}

/**
 * The facts of tanks: the measures each picture writes — edges or the
 * areas of faces —, each level drawn, every group of things in a tank or
 * above it, each tap and drain, and the pour.
 */
function facts(scene: TanksScene): string[] {
  return [
    ...scene.tanks.flatMap((t, i) => [
      ...(showOf(scene, i) === "none" ? [] : [`tanks[${i}].size`]),
      ...(t.water === undefined || t.water === "?" ? [] : [`tanks[${i}].water`]),
      ...(t.things ?? []).map((_, j) => `tanks[${i}].things[${j}]`),
      ...(t.drop ?? []).map((_, j) => `tanks[${i}].drop[${j}]`),
      ...(t.tap === undefined ? [] : [`tanks[${i}].tap`]),
      ...(t.drain === undefined ? [] : [`tanks[${i}].drain`]),
    ]),
    ...(scene.pour ? ["pour"] : []),
  ];
}

/** tanksSolver answers the questions of TanksQuestion about tanks of water. */
export const tanksSolver: Solver<TanksScene, TanksQuestion, Record<string, never>> = {
  name: "tanks",
  kinds: ["tanks"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
