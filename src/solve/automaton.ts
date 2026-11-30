import {
  type AutomatonScene,
  filledIn,
  generation,
  keyOf,
  type Rule,
  type State,
  sameState,
  stateOf,
  step,
} from "../kinds/automaton-parts.ts";
import { int, isObj, type Problems } from "../read.ts";
import {
  letters,
  noScene,
  nothing,
  type Offered,
  type Proof,
  type Solver,
  solved,
  unsolved,
} from "./proof.ts";
import { askOf, noGivens, sceneless } from "./question.ts";

/**
 * The questions about an automaton, answered by running its rule from generation 0, one step at a
 * time, as the kind's step makes them. `after` is a number of steps; left out, it is the
 * generation the scene marks with "?".
 *
 * - `state`: the letter of the picture option that shows the cells after `after` steps, each a
 *   scene of the same grid with no rule, its start the cells it shows.
 * - `filled`: how many cells are filled after `after` steps, a number.
 * - `stops`: after how many steps the cells stop changing, the first generation the next one
 *   repeats, a number; "never", a text, when they come back round to an earlier generation
 *   without stopping.
 * - `full`: after how many steps every cell is filled, a number; "never", a text, when the cells
 *   stop or come back round first.
 *
 * The run is bounded: the cells take finitely many states, so they stop or come back round, and
 * the solver tries at most 500 steps, and leaves a question it has not settled by then unproved.
 */
export type AutomatonQuestion =
  | { ask: "state" | "filled"; after?: number }
  | { ask: "stops" | "full" };

const members = { state: ["after"], filled: ["after"], stops: [], full: [] } as const;
const mostSteps = 500;

function checkChoices(s: AutomatonScene, offered: Offered, problems: Problems): void {
  if (offered.choices.length === 0) {
    problems.push("choices: state answers among picture options, each a grid of cells; give them");
    return;
  }
  const rows = s.start.length;
  const cols = s.start[0]!.length;
  offered.choices.forEach((c, i) => {
    if (!isObj(c) || c.kind !== "automaton") {
      problems.push(`choices[${i}]: must be a scene of automaton`);
      return;
    }
    const start = c.start as string[];
    if (c.rule !== undefined || c.show !== undefined || c.ask !== undefined)
      problems.push(`choices[${i}]: shows cells alone, with no rule, generations or question`);
    if (start.length !== rows || start[0]!.length !== cols)
      problems.push(`choices[${i}]: must hold ${rows} by ${cols} cells, as the scene`);
  });
}

function check(
  question: unknown,
  givens: unknown,
  scene: AutomatonScene | undefined,
  offered: Offered = nothing,
): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  noGivens(givens, problems);
  if (!scene) {
    sceneless(ask, "a scene of automaton, its cells and its rule", problems);
    return problems;
  }
  if (!scene.rule) problems.push(`question.ask: ${ask} runs the rule, and the scene has none`);
  if (ask === "state" || ask === "filled") {
    if (q.after !== undefined) int(q.after, "question.after", problems, 0, mostSteps);
    else if (scene.ask === undefined)
      problems.push('question.after: give the number of steps, or mark a generation "?"');
  }
  if (ask === "state") checkChoices(scene, offered, problems);
  return problems;
}

/** The facts of an automaton: its start, its rule, a ring, and the generation it asks. */
function facts(s: AutomatonScene): string[] {
  return [
    "start",
    ...(s.rule !== undefined ? ["rule"] : []),
    ...(s.ring !== undefined ? ["ring"] : []),
    ...(s.ask !== undefined ? ["ask"] : []),
  ];
}

/**
 * runOf runs a rule until a generation repeats, at most so many steps: the generations made, and
 * the step whose generation the next one repeats, if one does within the bound.
 */
function runOf(
  start: State,
  rule: Rule,
  ring: boolean,
): { states: State[]; back?: { from: number; to: number } } {
  const states = [start];
  const seen = new Map([[keyOf(start), 0]]);
  for (let t = 1; t <= mostSteps; t++) {
    const next = step(states[t - 1]!, rule, ring);
    const was = seen.get(keyOf(next));
    if (was !== undefined) return { states, back: { from: t - 1, to: was } };
    seen.set(keyOf(next), t);
    states.push(next);
  }
  return { states };
}

function solve(
  scene: AutomatonScene | undefined,
  question: AutomatonQuestion,
  _givens: unknown,
  offered: Offered = nothing,
): Proof {
  if (!scene) return noScene;
  const s = scene;
  const all = facts(s);
  const start = stateOf(s.start);
  const ring = s.ring === true;
  if (question.ask === "state" || question.ask === "filled") {
    // A question of another step than the one marked "?" leaves that mark unread.
    const reads = question.after === undefined ? all : all.filter((f) => f !== "ask");
    const after = question.after ?? s.ask!;
    const cells = generation(start, s.rule!, after, ring);
    if (question.ask === "filled") return solved({ number: filledIn(cells) }, reads);
    const hits = offered.choices.flatMap((c, i) =>
      sameState(stateOf((c as { start: string[] }).start), cells) ? [letters[i]!] : [],
    );
    if (hits.length === 1) return solved({ letter: hits[0]! }, reads);
    return unsolved(
      hits.length === 0
        ? `no picture shows the cells after ${after} steps`
        : `pictures ${hits.join(" and ")} both show the cells after ${after} steps`,
      reads,
      hits.map((l) => ({ letter: l })),
    );
  }
  const reads = all.filter((f) => f !== "ask");
  const { states, back } = runOf(start, s.rule!, ring);
  if (!back)
    return unsolved(`the cells neither stop nor come back round in ${mostSteps} steps`, reads);
  const stops = back.from === back.to;
  if (question.ask === "stops")
    return solved(stops ? { number: back.from } : { text: "never" }, reads);
  const full = states.findIndex((st) => st.every((row) => row.every((c) => c)));
  return solved(full >= 0 ? { number: full } : { text: "never" }, reads);
}

/** automatonSolver answers the questions of AutomatonQuestion about cells that change by a rule. */
export const automatonSolver: Solver<AutomatonScene, AutomatonQuestion> = {
  name: "automaton",
  kinds: ["automaton"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
