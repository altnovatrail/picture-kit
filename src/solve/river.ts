import {
  afterLog,
  costOf,
  costs,
  cross,
  movesOf,
  namesOf,
  onBank,
  type RiverScene,
  type State,
} from "../kinds/river.ts";
import { oneOf, type Problems } from "../read.ts";
import { listOf } from "../words.ts";
import { noScene, type Proof, type Solver, say, solved, unsolved, type Value } from "./proof.ts";
import { askOf, noGivens, sceneless } from "./question.ts";

/**
 * The questions about a river crossing, from where everyone stands once the
 * log's crossings are made — the picture's state when it has no log —, the
 * goal everyone on the right bank. Every state that keeps the rules is
 * tried, each once, at most 2 to the 9th: eight characters on either bank
 * and the boat at one.
 *
 * - `fewest`: the fewest crossings that bring everyone across, a number;
 *   not proved when they cannot all cross.
 * - `possible`: whether everyone can be brought across, yes or no.
 * - `next`: who crosses next on a way with the fewest crossings: the riders
 *   by their labels or their objects' words, the unlabelled of one object
 *   counted, "2 goats", in the order of the characters, as words list them,
 *   a text; not proved when several crossings begin such ways.
 * - `bank`: who is on the `side` bank once the log's crossings are made, the
 *   same way, or "none", a text.
 * - `wrong`: the number of the log's first crossing that breaks a rule, has
 *   no rower or is too heavy for the boat, or "none", a text.
 * - `quickest`: the fewest minutes that bring everyone across, a crossing
 *   taking as long as its slowest rider, a number.
 *
 * Every question but `bank` and `wrong` needs a log that breaks nothing. The
 * texts name the riders by the scene's own labels and the English words,
 * whatever the language of the task: a translation words them itself.
 */
export type RiverQuestion =
  | { ask: "fewest" | "possible" | "next" | "wrong" | "quickest" }
  | { ask: "bank"; side: "left" | "right" };

const members = {
  fewest: [],
  possible: [],
  next: [],
  bank: ["side"],
  wrong: [],
  quickest: [],
} as const;

function check(question: unknown, givens: unknown, scene: RiverScene | undefined): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  noGivens(givens, problems);
  if (!scene) {
    sceneless(ask, "a scene of a river, who stands where and the rules", problems);
    return problems;
  }
  const s = scene;
  const after = afterLog(s);
  const done = after.state.right === (1 << s.characters.length) - 1;
  if (ask === "bank") oneOf(q.side, ["left", "right"], "question.side", problems);
  if ((ask === "bank" || ask === "wrong") && !s.log)
    problems.push(`question.ask: ${ask} reads the log, and the scene has none`);
  if (ask !== "bank" && ask !== "wrong" && after.broken)
    problems.push(
      `log[${after.broken.trip - 1}]: breaks ${after.broken.what}, so the crossing cannot go on from it`,
    );
  if ((ask === "next" || ask === "fewest" || ask === "quickest") && done)
    problems.push(`question.ask: ${ask} asks how to go on, and everyone is across`);
  if (ask === "quickest" && s.characters.some((c) => c.time === undefined))
    problems.push("question.ask: quickest needs every character's time");
  return problems;
}

type Part = "where" | "rules" | "time";

/**
 * factsOf names the members of a river that show a part of it: where
 * everyone stands, the boat's bank and seats, which every crossing of the
 * log fills, and the log; the rules of crossing — the oars, the weights,
 * the boat's limit, the signs —; the minutes.
 */
function factsOf(s: RiverScene, parts: readonly Part[]): string[] {
  const out: string[] = [];
  const take = (part: Part, paths: string[]) => {
    if (parts.includes(part)) out.push(...paths);
  };
  s.characters.forEach((c, i) => {
    take("where", [`characters[${i}].bank`]);
    if (c.rows) take("rules", [`characters[${i}].rows`]);
    if (c.weight !== undefined) take("rules", [`characters[${i}].weight`]);
    if (c.time !== undefined) take("time", [`characters[${i}].time`]);
  });
  take("where", ["boat.side", "boat.seats", ...(s.log ? ["log"] : [])]);
  if (s.boat.limit !== undefined) take("rules", ["boat.limit"]);
  take(
    "rules",
    (s.rules ?? []).map((_, i) => `rules[${i}]`),
  );
  return out;
}

/** The facts of a river: where everyone stands, the rules of crossing and the minutes. */
function facts(s: RiverScene): string[] {
  return factsOf(s, ["where", "rules", "time"]);
}

function next(s: RiverScene, st: State, reads: string[]): Proof {
  const all = costs(s);
  const here = all.get(`${st.right},${st.boat}`);
  if (here === undefined) return unsolved("everyone cannot be brought across from here", reads);
  const goal = (1 << s.characters.length) - 1;
  const found = new Map<string, Value>();
  for (const riders of movesOf(s, st)) {
    const to = cross(st, riders);
    const left = to.right === goal ? 0 : all.get(`${to.right},${to.boat}`);
    if (left === here - 1) {
      const text = namesOf(s, riders);
      found.set(text, { text });
    }
  }
  const values = [...found.values()];
  if (values.length === 1) return solved(values[0]!, reads);
  return unsolved(
    `${values.length} crossings begin a shortest way: ${listOf(values.map((v) => say(v)))}`,
    reads,
    values,
  );
}

function solve(scene: RiverScene | undefined, question: RiverQuestion, _givens: unknown): Proof {
  if (!scene) return noScene;
  const s = scene;
  const reads = factsOf(
    s,
    question.ask === "bank"
      ? ["where"]
      : question.ask === "quickest"
        ? ["where", "rules", "time"]
        : ["where", "rules"],
  );
  const after = afterLog(s);
  const st = after.state;
  switch (question.ask) {
    case "bank":
      return solved({ text: namesOf(s, onBank(s, st, question.side)) }, reads);
    case "wrong":
      return solved(after.broken ? { number: after.broken.trip } : { text: "none" }, reads);
    case "possible":
      return solved({ truth: costOf(s, st) !== undefined }, reads);
    case "next":
      return next(s, st, reads);
    default: {
      const cost = costOf(s, st, question.ask === "quickest");
      if (cost === undefined) return unsolved("everyone cannot be brought across", reads);
      return solved({ number: cost }, reads);
    }
  }
}

/** riverSolver answers the questions of RiverQuestion about a river crossing. */
export const riverSolver: Solver<RiverScene, RiverQuestion, unknown> = {
  name: "river",
  kinds: ["river"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
