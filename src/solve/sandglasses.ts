import { int, isObj, list, type Obj, only, type Problems } from "../read.ts";
import { among, checkNumbers, numbersOf } from "./among.ts";
import { nothing, type Offered, type Proof, type Solver, solved, unsolved } from "./proof.ts";
import { askOf } from "./question.ts";

/**
 * The questions about sandglasses with no marks, which read no scene. All the sand lies below at
 * first. A glass runs while sand is on top; turned over, what lay below is on top and runs back.
 * Glasses are turned at the start and at a moment when one of them runs out, several at once too, and
 * at no other moment. givens.glasses holds two or three of them by how many minutes each runs, 1 to
 * 60, whole; a glass is named by its number from 1.
 *
 * - `run-out`: a plan is told, givens.plan: how many minutes pass until the glass that its last step
 *   turns has run out, from the start or from the step with `begin`; a number. Glasses of 5 and 8,
 *   both turned at the start, the first again when it runs out and again when the second does: 11.
 *   Refused: a step whose glass is not one that runs out next after the step before; a last step that
 *   turns no glass or several.
 * - `cannot-time`: which of the numbers the task offers is no moment, in minutes from the start, at
 *   which a glass can run out, whatever is turned; a number. Glasses of 7 and 9, of 9, 11, 12, 14 and
 *   16: 12. The task offers two different numbers or more, 1 to 120. None that never comes, or two,
 *   has no answer.
 * - `can-time`: whether a glass can run out just givens.time minutes from the start, a truth. 5 and 7:
 *   9 yes, 8 no.
 * - `fewest-turns`: the fewest turns, each of one glass and those at the start counted, until a glass
 *   runs out just givens.time minutes from the start, a number. 3 and 7 take 5 for 8 minutes, 4 and 7
 *   take 4 for 10. No answer where that moment never comes.
 *
 * The last three try every set of glasses at every moment when one runs out, each state of the glasses
 * at a time once, at most 5 000 000 tries.
 */
export type SandglassesQuestion = { ask: "run-out" | "cannot-time" | "can-time" | "fewest-turns" };

/**
 * A step of a plan: when it comes, at the "start", which the first step says and no other, or at the
 * moment when the glass of that number has just run out; and the glasses turned over then, by their
 * numbers, none where the step only begins the count or nothing is turned.
 */
export type SandglassesStep = {
  when: "start" | number;
  turn: number[];
  /** The minutes asked are counted from this step; one step at most. */
  begin?: true;
};

/** What the statement tells: always the glasses, and what the question's text names. */
export type SandglassesGivens = {
  /** How many minutes each glass runs. */
  glasses: number[];
  /** run-out: 1 to 8 steps, in their order; the glasses that run out at one moment share one step. */
  plan?: SandglassesStep[];
  /** can-time and fewest-turns: the minutes from the start, 1 to 120. */
  time?: number;
};

const members = { "run-out": [], "cannot-time": [], "can-time": [], "fewest-turns": [] } as const;
type Ask = keyof typeof members;

const mostRuns = 60;
const mostSteps = 8;
const mostTime = 120;
const mostTries = 5_000_000;

/** State is how many minutes of sand each glass has on top. */
type State = readonly number[];

const turnedOver = (top: State, glasses: readonly number[], which: (i: number) => boolean) =>
  top.map((v, i) => (which(i) ? glasses[i]! - v : v));

/** nextOut is how many minutes pass until a glass runs out, undefined when none runs. */
function nextOut(top: State): number | undefined {
  const running = top.filter((v) => v > 0);
  return running.length === 0 ? undefined : Math.min(...running);
}

const after = (top: State, minutes: number): State => top.map((v) => Math.max(0, v - minutes));

// --- the plan ---------------------------------------------------------------------------------------

/** checkSteps reads the steps of a plan, each by itself. */
function checkSteps(plan: readonly unknown[], glasses: number, problems: Problems): void {
  const begins: number[] = [];
  plan.forEach((step, i) => {
    const path = `givens.plan[${i}]`;
    if (!isObj(step)) {
      problems.push(`${path}: must be a step, as {"when": "start", "turn": [1, 2]}`);
      return;
    }
    only(step, ["when", "turn", "begin"], path, problems, "a step of a plan");
    if (i === 0) {
      if (step.when !== "start") problems.push(`${path}.when: the first step is at the "start"`);
    } else if (step.when === "start")
      problems.push(
        `${path}.when: only the first step is at the start; name the glass that runs out`,
      );
    else int(step.when, `${path}.when`, problems, 1, glasses);
    const turn = list(step.turn, `${path}.turn`, problems, 0, glasses);
    turn.forEach((g, j) => {
      int(g, `${path}.turn[${j}]`, problems, 1, glasses);
      if (turn.indexOf(g) < j) problems.push(`${path}.turn[${j}]: glass ${g} is turned twice`);
    });
    if (step.begin === undefined) return;
    if (step.begin !== true) problems.push(`${path}.begin: must be true, or left out`);
    begins.push(i);
  });
  if (begins.length > 1)
    problems.push(`givens.plan[${begins[1]}].begin: the count begins at one step alone`);
  const last = plan.at(-1);
  if (isObj(last) && Array.isArray(last.turn) && last.turn.length !== 1)
    problems.push(
      `givens.plan[${plan.length - 1}].turn: run-out asks when the glass turned last runs out; the last step turns one glass`,
    );
}

/** play runs a plan: the minutes asked, or the step whose glass does not run out next, and why. */
function play(
  glasses: readonly number[],
  plan: readonly SandglassesStep[],
): { minutes: number } | { step: number; why: string } {
  let top: State = glasses.map(() => 0);
  let time = 0;
  let began = 0;
  for (const [i, { when, turn, begin }] of plan.entries()) {
    if (when !== "start") {
      const wait = nextOut(top);
      if (wait === undefined) return { step: i, why: "no glass runs any more" };
      const out = top.flatMap((v, g) => (v === wait ? [g + 1] : []));
      if (!out.includes(when))
        return { step: i, why: `glass ${out.join(" and ")} runs out next, not glass ${when}` };
      top = after(top, wait);
      time += wait;
    }
    top = turnedOver(top, glasses, (g) => turn.includes(g + 1));
    if (begin) began = time;
  }
  return { minutes: time + top[plan.at(-1)!.turn[0]! - 1]! - began };
}

// --- every moment -------------------------------------------------------------------------------------

/**
 * turnsTo gives each moment up to a time at which a glass can run out, with the fewest turns that
 * bring it, or undefined when it would take more than mostTries tries. The states of the glasses
 * are gone through in the order of their times, for every way on leads to a later one.
 */
function turnsTo(glasses: readonly number[], until: number): Map<number, number> | undefined {
  const at = Array.from(
    { length: until + 1 },
    () => new Map<string, { top: State; turns: number }>(),
  );
  const found = new Map<number, number>();
  const full = 2 ** glasses.length;
  at[0]!.set("start", { top: glasses.map(() => 0), turns: 0 });
  let tries = 0;
  for (let time = 0; time <= until; time++) {
    for (const { top, turns } of at[time]!.values()) {
      if (time > 0) found.set(time, Math.min(turns, found.get(time) ?? turns));
      for (let set = 0; set < full; set++) {
        if (++tries > mostTries) return undefined;
        const turned = turnedOver(top, glasses, (g) => (set & (1 << g)) !== 0);
        const wait = nextOut(turned);
        if (wait === undefined || time + wait > until) continue;
        const next = after(turned, wait);
        const all = turns + glasses.filter((_, g) => set & (1 << g)).length;
        const key = next.join();
        const old = at[time + wait]!.get(key);
        if (!old || old.turns > all) at[time + wait]!.set(key, { top: next, turns: all });
      }
    }
    at[time]!.clear();
  }
  return found;
}

// --- the solver -----------------------------------------------------------------------------------------

const givensOf: Record<Ask, readonly string[]> = {
  "run-out": ["glasses", "plan"],
  "cannot-time": ["glasses"],
  "can-time": ["glasses", "time"],
  "fewest-turns": ["glasses", "time"],
};

const example: Record<Ask, string> = {
  "run-out": '{"glasses": [5, 8], "plan": [{"when": "start", "turn": [1, 2]}]}',
  "cannot-time": '{"glasses": [7, 9]}',
  "can-time": '{"glasses": [5, 7], "time": 9}',
  "fewest-turns": '{"glasses": [3, 7], "time": 8}',
};

function checkPlan(g: Obj, problems: Problems): void {
  const plan = list(g.plan, "givens.plan", problems, 1, mostSteps);
  const glasses = Array.isArray(g.glasses) ? g.glasses.length : 0;
  checkSteps(plan, glasses, problems);
  if (problems.length > 0) return;
  const played = play(g.glasses as number[], plan as SandglassesStep[]);
  if ("step" in played) problems.push(`givens.plan[${played.step}].when: ${played.why}`);
}

function check(
  question: unknown,
  givens: unknown,
  scene: unknown,
  offered: Offered = nothing,
): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { ask } = read;
  if (scene !== undefined) problems.push("scene: sandglasses are told in words; it takes no scene");
  if (!isObj(givens)) {
    problems.push(`givens: must be an object, as ${example[ask]}`);
    return problems;
  }
  only(givens, givensOf[ask], "givens", problems, `the givens of ${ask}`);
  list(givens.glasses, "givens.glasses", problems, 2, 3).forEach((v, i) => {
    int(v, `givens.glasses[${i}]`, problems, 1, mostRuns);
  });
  if (ask === "run-out") checkPlan(givens, problems);
  else if (ask === "cannot-time") checkNumbers(ask, offered, 1, mostTime, problems);
  else int(givens.time, "givens.time", problems, 1, mostTime);
  return problems;
}

function solve(
  _scene: undefined,
  question: SandglassesQuestion,
  givens: SandglassesGivens,
  offered: Offered = nothing,
): Proof {
  const { glasses, plan, time } = givens;
  if (question.ask === "run-out") {
    const played = play(glasses, plan!);
    return "minutes" in played ? solved({ number: played.minutes }, []) : unsolved(played.why, []);
  }
  const numbers = numbersOf(offered);
  const moments = turnsTo(glasses, time ?? Math.max(...numbers));
  if (!moments) return unsolved("the glasses stand in too many ways to try", []);
  if (question.ask === "can-time") return solved({ truth: moments.has(time!) }, []);
  if (question.ask === "fewest-turns") {
    const turns = moments.get(time!);
    if (turns === undefined) return unsolved(`no glass can run out after ${time} minutes`, []);
    return solved({ number: turns }, []);
  }
  return among(numbers, (v) => moments.has(v), true, []);
}

/** sandglassesSolver answers the questions of SandglassesQuestion from the givens alone. */
export const sandglassesSolver: Solver<undefined, SandglassesQuestion, SandglassesGivens> = {
  name: "sandglasses",
  kinds: [],
  questions: Object.keys(members),
  check,
  facts: () => [],
  solve,
};
