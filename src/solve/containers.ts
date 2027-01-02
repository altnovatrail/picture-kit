import type { ContainersScene, Pour } from "../kinds/containers.ts";
import { int, isObj, list, type Obj, only, type Problems } from "../read.ts";
import { listOf } from "../words.ts";
import {
  checkPure,
  type PureGivens,
  type PureQuestion,
  pureMembers,
  solvePure,
} from "./containers-pure.ts";
import {
  noScene,
  nothing,
  type Offered,
  type Proof,
  type Solver,
  solved,
  unsolved,
} from "./proof.ts";
import { askOf, flagOf, noGivens, refOf, sceneless } from "./question.ts";

/** A vessel of a scene of containers, by its index in vessels or by its label. */
export type VesselRef = number | string;

/**
 * The questions about vessels, from their capacities and the levels of the first row of a scene of
 * containers. All but level-after read a scene before any pour, one row and no more. A move pours
 * until the vessel it takes from is empty or the one it fills is full.
 *
 * - `how-many-fills`: how many times the vessel `of`, empty each time, is filled to the top from
 *   the vessel `from`, until `from` is empty; or how many of its fills bring the vessel `into`
 *   from its level to the top; a number. A level of `from`, or room left in `into`, that is no
 *   whole number of fills has no answer.
 * - `pour-to-equal`: how much to pour from the vessel `a` into the vessel `b` so that both hold
 *   the same, half the gap of their levels, a number; an odd gap, `a` holding no more than `b`,
 *   or `b` with too little room has no answer.
 * - `level-after`: how much the vessel `of` holds after the moves, a number. The moves are the
 *   pours of the rows after the first, in order, a pour with an amount moving that much; or, where
 *   the scene has one row, givens.moves. Every vessel, the first row and every later row is read.
 *   Refused: moves in both places or in none; a capacity or a level of the first row asked; the
 *   level of `of` shown in the last row; a pour whose label is not the amount it moves. A move of
 *   givens.moves that moves nothing leaves no answer; the scene's own check refuses a drawn one.
 * - `fewest-pours`: the fewest moves until some vessel, whichever, holds exactly givens.measure, a
 *   number. With givens.tap true a move fills a vessel to the top from the tap, empties one into
 *   the sink, or pours one into another; with false it only pours. Every vessel and its level is
 *   read. Refused: more than 3 vessels, a capacity above 20, a capacity or a level asked, a measure
 *   above every capacity or held at the start. An amount that never comes has no answer.
 * - `can-measure`: whether some vessel, whichever, can come to hold exactly givens.measure, a truth:
 *   the moves, the tap, the reads and the refusals of `fewest-pours`. A full tank of 17 with buckets
 *   of 8 and 6 and no tap: 9 yes, 10 no.
 * - `cannot-measure`: which of the numbers the task offers no vessel ever holds, however many
 *   moves are made, a number: moves, reads and limits as for fewest-pours, and what a vessel holds
 *   at the start counts as held. The task offers two different numbers or more, each whole, from 1
 *   to the largest capacity. None that never comes, or two, has no answer.
 *
 * The solver answers the question of PureQuestion too, of one pure drink in vessels poured together.
 */
export type ContainersQuestion =
  | { ask: "how-many-fills"; of: VesselRef; from?: VesselRef; into?: VesselRef }
  | { ask: "pour-to-equal"; a: VesselRef; b: VesselRef }
  | { ask: "level-after"; of: VesselRef }
  | { ask: "fewest-pours" }
  | { ask: "can-measure" }
  | { ask: "cannot-measure" };

/**
 * A move the statement tells: from a vessel or the tap, into another vessel or out into the sink. A
 * vessel is named by its label or its index from 0, though a drawn pour counts from 1; "tap" in
 * from and "out" in to always mean the tap and the sink. The tap into the sink is no move.
 */
export type ContainersMove = { from: VesselRef | "tap"; to: VesselRef | "out" };

/**
 * What the statement adds: moves, 1 to 8, for a level-after whose scene draws none; tap, whether
 * there is a tap and a sink, for fewest-pours, can-measure and cannot-measure, always given; and
 * measure, 1 to 20, for fewest-pours and can-measure. The other questions take none.
 */
export type ContainersGivens = { moves?: ContainersMove[]; tap?: boolean; measure?: number };

const members = {
  "how-many-fills": ["of", "from", "into"],
  "pour-to-equal": ["a", "b"],
  "level-after": ["of"],
  "fewest-pours": [],
  "can-measure": [],
  "cannot-measure": [],
  "pure-after": pureMembers,
} as const;

/** The questions that try every pour, from the givens of the tap. */
const measures = ["fewest-pours", "can-measure", "cannot-measure"] as const;
type Measure = (typeof measures)[number];
const isMeasure = (ask: string): ask is Measure => (measures as readonly string[]).includes(ask);

const mostMoves = 8;
const mostVessels = 3;
const mostCapacity = 20;

const labelsOf = (s: ContainersScene) => s.vessels.map((v) => v.label);
const levelOf = (s: ContainersScene, i: number) => s.steps[0]!.levels[i] as number;
const capacityOf = (s: ContainersScene, i: number) => s.vessels[i]!.capacity;

/** refsOf reads the vessels a question names, each by the member that names it. */
function refsOf(q: Obj, names: readonly string[], s: ContainersScene, problems: Problems) {
  const out: Record<string, number> = {};
  for (const name of names) {
    if (q[name] === undefined) continue;
    const at = refOf(q[name], labelsOf(s), "vessels", `question.${name}`, problems);
    if (at === undefined) continue;
    if (Object.values(out).includes(at))
      problems.push(`question.${name}: names a vessel the question names already`);
    out[name] = at;
  }
  return out;
}

/** End is where a move takes from or pours into: a vessel by its index, or the tap or the sink. */
type End = number | "tap" | "out";

/** movesOf reads the moves of the statement, each end as a vessel's index, the tap or the sink. */
function movesOf(moves: unknown, s: ContainersScene, problems: Problems): { from: End; to: End }[] {
  return list(moves, "givens.moves", problems, 1, mostMoves).flatMap((m, k) => {
    const path = `givens.moves[${k}]`;
    if (!isObj(m)) {
      problems.push(`${path}: must be a move, as {"from": "tap", "to": "A"}`);
      return [];
    }
    only(m, ["from", "to"], path, problems, "a move");
    const end = (value: unknown, name: string, word: "tap" | "out") =>
      value === word ? word : refOf(value, labelsOf(s), "vessels", `${path}.${name}`, problems);
    const from = end(m.from, "from", "tap");
    const to = end(m.to, "to", "out");
    if (from === undefined || to === undefined) return [];
    if (from === to) problems.push(`${path}.to: must be another vessel than from`);
    if (from === "tap" && to === "out")
      problems.push(`${path}: the tap pours into a vessel, not out`);
    return [{ from, to }];
  });
}

/** checkLabels refuses an arrow whose label is not the amount it moves: another amount, or "?". */
function checkLabels(s: ContainersScene, problems: Problems): void {
  let levels: readonly number[] = levelsOf(s);
  s.steps.forEach((step, k) => {
    step.pours?.forEach((p, j) => {
      const moved = movedBy(levels, capsOf(s), moveOf(p));
      if (p.label !== undefined && p.label !== `${moved}` && p.label !== `${moved} ${s.unit}`)
        problems.push(
          `steps[${k}].pours[${j}].label: is not the amount the pour moves, ${moved}, which level-after reads; leave it out`,
        );
      levels = poured(levels, capsOf(s), moveOf(p)) ?? levels;
    });
  });
}

/** checkShown refuses a scene that asks a capacity or a level of its first row. */
function checkShown(s: ContainersScene, ask: string, problems: Problems): void {
  s.vessels.forEach((v, i) => {
    if (v.ask) problems.push(`vessels[${i}].ask: ${ask} reads every capacity; draw it`);
    if (s.steps[0]!.levels[i] === "?")
      problems.push(`steps[0].levels[${i}]: ${ask} reads every level of the first row; draw it`);
  });
}

function checkLevelAfter(q: Obj, g: Obj, s: ContainersScene, problems: Problems): void {
  only(g, ["moves"], "givens", problems, "the givens of level-after");
  const of = refsOf(q, ["of"], s, problems).of;
  if (q.of === undefined) problems.push("question.of: name the vessel whose level is asked");
  const before = problems.length;
  checkShown(s, "level-after", problems);
  const shown = problems.length === before;
  const last = s.steps.length - 1;
  if (last === 0) {
    if (g.moves === undefined)
      problems.push("givens.moves: the picture draws no moves; draw rows of pours or give moves");
    else movesOf(g.moves, s, problems);
    return;
  }
  if (g.moves !== undefined)
    problems.push("givens.moves: the rows of the picture hold the moves; give none");
  if (!s.steps.some((step) => step.pours)) problems.push("steps: the rows draw no pour");
  if (shown) checkLabels(s, problems);
  if (of !== undefined && s.steps[last]!.levels[of] !== "?")
    problems.push(`steps[${last}].levels[${of}]: level-after asks this level; show "?" there`);
}

function checkMeasure(
  ask: Measure,
  g: Obj,
  s: ContainersScene,
  offered: Offered,
  problems: Problems,
): void {
  const pours = ask !== "cannot-measure";
  only(g, pours ? ["measure", "tap"] : ["tap"], "givens", problems, `the givens of ${ask}`);
  if (g.tap === undefined) problems.push("givens.tap: say whether there is a tap, true or false");
  flagOf(g.tap, "givens.tap", problems);
  checkShown(s, ask, problems);
  if (s.vessels.length > mostVessels)
    problems.push(`vessels: ${ask} reads at most ${mostVessels} vessels`);
  s.vessels.forEach((v, i) => {
    if (v.capacity > mostCapacity)
      problems.push(`vessels[${i}].capacity: ${ask} reads at most ${mostCapacity}`);
  });
  const largest = Math.max(...s.vessels.map((v) => v.capacity));
  if (pours) {
    int(g.measure, "givens.measure", problems, 1, mostCapacity);
    if (typeof g.measure === "number" && g.measure > largest)
      problems.push(`givens.measure: no vessel holds as much as ${g.measure}`);
    const at = s.steps[0]!.levels.indexOf(g.measure as number);
    if (typeof g.measure === "number" && at >= 0)
      problems.push(`givens.measure: vessels[${at}] holds ${g.measure} at the start`);
    return;
  }
  offered.options.forEach((o, i) => {
    if ("number" in o) int(o.number, `options[${i}].number`, problems, 1, largest);
  });
  if (numbersOf(offered).length < 2)
    problems.push("options: cannot-measure answers among the numbers offered; offer two or more");
}

/** numbersOf lists the different numbers a task offers. */
const numbersOf = (offered: Offered): number[] => [
  ...new Set(offered.options.flatMap((o) => ("number" in o ? [o.number] : []))),
];

function check(
  question: unknown,
  givens: unknown,
  scene: ContainersScene | undefined,
  offered: Offered = nothing,
): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  const moves = read && !["how-many-fills", "pour-to-equal"].includes(read.ask);
  if (!moves) noGivens(givens, problems);
  else if (givens !== undefined && !isObj(givens)) problems.push("givens: must be an object");
  if (!read) return problems;
  const { q, ask } = read;
  if (ask === "pure-after") {
    if (problems.length === 0) checkPure(q, givens, scene, offered, problems);
    return problems;
  }
  if (ask === "how-many-fills" && (q.from === undefined) === (q.into === undefined))
    problems.push("question.from: give exactly one of from and into");
  if (!scene) {
    sceneless(ask, "a scene of containers, its vessels and their levels", problems);
    return problems;
  }
  const g = isObj(givens) ? givens : {};
  if (ask === "level-after") {
    checkLevelAfter(q, g, scene, problems);
    return problems;
  }
  if (scene.steps.length > 1)
    problems.push(`steps: ${ask} reads the vessels before any pour, one row of levels and no more`);
  if (isMeasure(ask)) {
    checkMeasure(ask, g, scene, offered, problems);
    return problems;
  }
  const refs = refsOf(
    q,
    ask === "pour-to-equal" ? ["a", "b"] : ["of", "from", "into"],
    scene,
    problems,
  );
  for (const [name, at] of Object.entries(refs)) {
    if (scene.steps[0]!.levels[at] === "?")
      problems.push(`steps[0].levels[${at}]: ${ask} reads the level of question.${name}; draw it`);
    if (scene.vessels[at]!.ask)
      problems.push(`vessels[${at}].ask: ${ask} reads the capacity of question.${name}; draw it`);
  }
  if (problems.length > 0) return problems;
  if (ask === "how-many-fills" && levelOf(scene, refs.of!) !== 0)
    problems.push(
      "question.of: the vessel filled starts empty, and the picture shows it holding some",
    );
  return problems;
}

/**
 * The facts of containers are each vessel and its level in the first row, and every row after it. Of
 * a vessel whose capacity is asked every member but the capacity is one: the picture hides the
 * number, and only the drawing reads it.
 */
function facts(s: ContainersScene): string[] {
  return [
    ...s.vessels.flatMap((v, i) =>
      v.ask
        ? Object.keys(v)
            .filter((m) => m !== "capacity")
            .map((m) => `vessels[${i}].${m}`)
        : [`vessels[${i}]`],
    ),
    ...s.steps[0]!.levels.map((_, i) => `steps[0].levels[${i}]`),
    ...s.steps.slice(1).map((_, k) => `steps[${k + 1}]`),
  ];
}

const readsOf = (at: readonly number[]) => [
  ...at.map((i) => `vessels[${i}]`),
  ...at.map((i) => `steps[0].levels[${i}]`),
];

/** Move is a move by the indexes of its vessels, with the amount it moves where the picture gives one. */
type Move = { from: End; to: End; amount?: number };

/** moveOf reads a drawn pour, whose vessels count from 1, as a move. */
const moveOf = (p: Pour): Move => ({
  from: p.from === "tap" ? p.from : p.from - 1,
  to: p.to === "out" ? p.to : p.to - 1,
  ...(p.amount === undefined ? {} : { amount: p.amount }),
});

/** movedBy is how much a move moves: its amount, or as much as there is and there is room for. */
function movedBy(levels: readonly number[], caps: readonly number[], move: Move): number {
  const { from, to } = move;
  const has = typeof from === "number" ? levels[from]! : Number.POSITIVE_INFINITY;
  const room = typeof to === "number" ? caps[to]! - levels[to]! : Number.POSITIVE_INFINITY;
  return move.amount ?? Math.min(has, room);
}

/** poured is what the vessels hold after one move, undefined when the move moves nothing. */
function poured(
  levels: readonly number[],
  caps: readonly number[],
  move: Move,
): number[] | undefined {
  const { from, to } = move;
  const moved = movedBy(levels, caps, move);
  if (moved === 0) return undefined;
  const out = [...levels];
  if (typeof from === "number") out[from]! -= moved;
  if (typeof to === "number") out[to]! += moved;
  return out;
}

const levelsOf = (s: ContainersScene) => s.steps[0]!.levels as number[];
const capsOf = (s: ContainersScene) => s.vessels.map((v) => v.capacity);

function solveLevelAfter(s: ContainersScene, of: number, givens: ContainersGivens): Proof {
  const reads = facts(s);
  const drawn = s.steps.flatMap((step) => step.pours ?? []).map(moveOf);
  const moves = givens.moves ? movesOf(givens.moves, s, []) : drawn;
  let levels = levelsOf(s);
  for (const [k, move] of moves.entries()) {
    const next = poured(levels, capsOf(s), move);
    if (!next) return unsolved(`move ${k + 1} moves nothing`, reads);
    levels = next;
  }
  return solved({ number: levels[of]! }, reads);
}

/**
 * firstHeld gives every amount some vessel can hold and the fewest moves until one does: a search of
 * the states breadth first, each reached once, 21 to the 3rd at most.
 */
function firstHeld(s: ContainersScene, tap: boolean): Map<number, number> {
  const caps = capsOf(s);
  const ends = caps.map((_, i) => i);
  const moves: { from: End; to: End }[] = ends.flatMap((from) =>
    ends.filter((to) => to !== from).map((to) => ({ from, to })),
  );
  if (tap) for (const i of ends) moves.push({ from: "tap", to: i }, { from: i, to: "out" });
  const held = new Map<number, number>();
  const seen = new Set<string>([levelsOf(s).join()]);
  let row = [levelsOf(s)];
  for (let k = 0; row.length > 0; k++) {
    const next: number[][] = [];
    for (const levels of row) {
      for (const v of levels) if (!held.has(v)) held.set(v, k);
      for (const move of moves) {
        const after = poured(levels, caps, move);
        if (!after || seen.has(after.join())) continue;
        seen.add(after.join());
        next.push(after);
      }
    }
    row = next;
  }
  return held;
}

function solve(
  scene: ContainersScene | undefined,
  question: ContainersQuestion | PureQuestion,
  given?: ContainersGivens | PureGivens,
  offered: Offered = nothing,
): Proof {
  if (question.ask === "pure-after")
    return solvePure(question, given as PureGivens, scene, scene ? facts(scene) : []);
  if (!scene) return noScene;
  const s = scene;
  const g = (given as ContainersGivens | undefined) ?? {};
  const at = (ref: VesselRef) =>
    typeof ref === "number" ? ref : s.vessels.findIndex((v) => v.label === ref);
  if (question.ask === "level-after") return solveLevelAfter(s, at(question.of), g);
  if (question.ask === "fewest-pours" || question.ask === "can-measure") {
    const least = firstHeld(s, g.tap!).get(g.measure!);
    if (question.ask === "can-measure") return solved({ truth: least !== undefined }, facts(s));
    if (least === undefined) return unsolved(`no vessel ever holds ${g.measure}`, facts(s));
    return solved({ number: least }, facts(s));
  }
  if (question.ask === "cannot-measure") {
    const held = firstHeld(s, g.tap!);
    const never = numbersOf(offered).filter((v) => !held.has(v));
    if (never.length === 1) return solved({ number: never[0]! }, facts(s));
    return unsolved(
      never.length === 0
        ? "every number offered can be measured"
        : `${listOf(never.map(String))} can never be measured`,
      facts(s),
    );
  }
  if (question.ask === "how-many-fills") {
    const of = at(question.of);
    const other = at((question.from ?? question.into)!);
    const reads = readsOf([of, other]);
    const amount =
      question.from !== undefined ? levelOf(s, other) : capacityOf(s, other) - levelOf(s, other);
    const each = capacityOf(s, of);
    if (amount === 0 || amount % each !== 0)
      return unsolved(`${amount} is no whole number of fills of ${each}`, reads);
    return solved({ number: amount / each }, reads);
  }
  const a = at(question.a);
  const b = at(question.b);
  const reads = readsOf([a, b]);
  const gap = levelOf(s, a) - levelOf(s, b);
  if (gap <= 0) return unsolved("the vessel a holds no more than the vessel b", reads);
  if (gap % 2 === 1) return unsolved(`the levels differ by ${gap}, an odd gap`, reads);
  if (levelOf(s, b) + gap / 2 > capacityOf(s, b))
    return unsolved(`the vessel b has no room for ${gap / 2} more`, reads);
  return solved({ number: gap / 2 }, reads);
}

/** containersSolver answers the questions of ContainersQuestion about vessels and their pours. */
export const containersSolver: Solver<
  ContainersScene,
  ContainersQuestion | PureQuestion,
  ContainersGivens | PureGivens | undefined
> = {
  name: "containers",
  kinds: ["containers"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
