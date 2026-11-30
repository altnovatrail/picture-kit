import { countOf, type GrowthScene, type Part, partNames, ruleOf } from "../kinds/growth.ts";
import { int, oneOf, type Problems } from "../read.ts";
import { noScene, type Proof, type Solver, solved, unsolved } from "./proof.ts";
import { askOf, noGivens, sceneless } from "./question.ts";

/**
 * The questions about a growing figure, each answered by the rule the scene
 * names, worked out for any stage without drawing it. A question about
 * stage n of a scene that shows "?" for a stage is about that stage. Of a
 * bordered square of tiles, `part` counts its coloured tiles or its white
 * ones alone; else every dot, match, tile or card is counted.
 *
 * - `count`: how many stage `stage` holds, a number.
 * - `added`: how many more stage `stage` holds than the stage before it, a number.
 * - `total`: how many stages 1 to `upto` hold together, a number.
 * - `stage-of`: which stage holds exactly `count`, a number; no answer when none does.
 * - `most`: the last stage that can be built with `count` of them, a number.
 * - `is-stage`: whether some stage holds exactly `count`, a truth.
 * - `perimeter`: the length round the tiles of stage `stage`, in sides of a tile, a number.
 *
 * The stages hold more and more, and stage k at least k, so the search of a
 * stage for a count tries the stages 1 to that count at most.
 */
export type GrowthQuestion =
  | { ask: "count" | "added"; stage: number; part?: Part }
  | { ask: "total"; upto: number; part?: Part }
  | { ask: "stage-of" | "most" | "is-stage"; count: number; part?: Part }
  | { ask: "perimeter"; stage: number };

const members = {
  count: ["stage", "part"],
  added: ["stage", "part"],
  total: ["upto", "part"],
  "stage-of": ["count", "part"],
  most: ["count", "part"],
  "is-stage": ["count", "part"],
  perimeter: ["stage"],
} as const;
type Ask = keyof typeof members;

const lastStage = 1000;
const mostCount = 10_000_000;

/** The member of a question that names the stage it is about, which the picture's "?" must be. */
const stageMember: Partial<Record<Ask, "stage" | "upto">> = {
  count: "stage",
  added: "stage",
  perimeter: "stage",
  total: "upto",
};

function check(question: unknown, givens: unknown, scene: GrowthScene | undefined): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  noGivens(givens, problems);
  if (!scene) {
    sceneless(ask, "a growing figure", problems);
    return problems;
  }
  const rule = ruleOf(scene.rule);
  const member = stageMember[ask];
  if (member) {
    const stage = int(
      q[member],
      `question.${member}`,
      problems,
      ask === "added" ? 2 : 1,
      lastStage,
    );
    if (scene.ask !== undefined && Number.isInteger(stage) && stage !== scene.ask)
      problems.push(`question.${member}: the picture asks of stage ${scene.ask}`);
  } else {
    int(q.count, "question.count", problems, 1, mostCount);
    if (scene.ask !== undefined)
      problems.push(
        `ask: the picture asks of stage ${scene.ask}, and ${ask} asks which stage; leave the question mark out`,
      );
  }
  if (q.part !== undefined) {
    if (!rule.parts)
      problems.push("question.part: only a square of tiles with a border has parts to count apart");
    else oneOf(q.part, partNames, "question.part", problems);
  }
  if (ask === "perimeter" && !rule.perimeter)
    problems.push(
      `question: perimeter measures round tiles, and these figures are of ${rule.family}`,
    );
  return problems;
}

/** stageOf finds the stage that holds exactly so many, or the last that holds no more. */
function stageOf(scene: GrowthScene, count: number, part?: Part): { exact: boolean; last: number } {
  let last = 0;
  // Stage k holds at least k, so no stage after the count can hold it.
  for (let k = 1; k <= count; k++) {
    const here = countOf(scene.rule, k, part);
    if (here > count) break;
    last = k;
    if (here === count) return { exact: true, last };
  }
  return { exact: false, last };
}

function solve(scene: GrowthScene | undefined, question: GrowthQuestion): Proof {
  if (!scene) return noScene;
  const part = "part" in question ? question.part : undefined;
  const at = (k: number) => countOf(scene.rule, k, part);
  const member = stageMember[question.ask];
  const reads = ["rule", ...(member && scene.ask !== undefined ? ["ask"] : [])];
  switch (question.ask) {
    case "count":
      return solved({ number: at(question.stage) }, reads);
    case "added":
      return solved({ number: at(question.stage) - at(question.stage - 1) }, reads);
    case "total": {
      let sum = 0;
      for (let k = 1; k <= question.upto; k++) sum += at(k);
      return solved({ number: sum }, reads);
    }
    case "perimeter":
      return solved({ number: ruleOf(scene.rule).perimeter!(question.stage) }, reads);
    case "is-stage":
      return solved({ truth: stageOf(scene, question.count, part).exact }, reads);
    case "stage-of": {
      const found = stageOf(scene, question.count, part);
      if (!found.exact) return unsolved(`no stage holds exactly ${question.count}`, reads);
      return solved({ number: found.last }, reads);
    }
    default: {
      const found = stageOf(scene, question.count, part);
      if (found.last === 0)
        return unsolved(`stage 1 alone holds more than ${question.count}`, reads);
      return solved({ number: found.last }, reads);
    }
  }
}

/** The facts of a growing figure are its rule and the stage it asks of. */
function facts(scene: GrowthScene): string[] {
  return ["rule", ...(scene.ask !== undefined ? ["ask"] : [])];
}

/** growthSolver answers the questions of GrowthQuestion about a growing figure. */
export const growthSolver: Solver<GrowthScene, GrowthQuestion, undefined> = {
  name: "growth",
  kinds: ["growth"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
