import type { ContainersScene } from "../kinds/containers.ts";
import type { Obj, Problems } from "../read.ts";
import { noScene, type Proof, type Solver, solved, unsolved } from "./proof.ts";
import { askOf, noGivens, refOf, sceneless } from "./question.ts";

/** A vessel of a scene of containers, by its index in vessels or by its label. */
export type VesselRef = number | string;

/**
 * The questions about vessels as the first row of a scene of containers shows them, before any
 * pour: each vessel's capacity and level.
 *
 * - `how-many-fills`: how many times the vessel `of`, empty each time, is filled to the top from
 *   the vessel `from`, until `from` is empty; or how many of its fills bring the vessel `into`
 *   from its level to the top; a number. A level of `from`, or room left in `into`, that is no
 *   whole number of fills has no answer.
 * - `pour-to-equal`: how much to pour from the vessel `a` into the vessel `b` so that both hold
 *   the same, half the gap of their levels, a number; an odd gap, `a` holding no more than `b`,
 *   or `b` with too little room has no answer.
 */
export type ContainersQuestion =
  | { ask: "how-many-fills"; of: VesselRef; from?: VesselRef; into?: VesselRef }
  | { ask: "pour-to-equal"; a: VesselRef; b: VesselRef };

const members = {
  "how-many-fills": ["of", "from", "into"],
  "pour-to-equal": ["a", "b"],
} as const;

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

function check(question: unknown, givens: unknown, scene: ContainersScene | undefined): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  noGivens(givens, problems);
  if (!read) return problems;
  const { q, ask } = read;
  if (ask === "how-many-fills" && (q.from === undefined) === (q.into === undefined))
    problems.push("question.from: give exactly one of from and into");
  if (!scene) {
    sceneless(ask, "a scene of containers, its vessels and their levels", problems);
    return problems;
  }
  if (scene.steps.length > 1)
    problems.push(`steps: ${ask} reads the vessels before any pour, one row of levels and no more`);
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

/** The facts of containers are each vessel and its level in the first row, and every row after it. */
function facts(s: ContainersScene): string[] {
  return [
    ...s.vessels.map((_, i) => `vessels[${i}]`),
    ...s.steps[0]!.levels.map((_, i) => `steps[0].levels[${i}]`),
    ...s.steps.slice(1).map((_, k) => `steps[${k + 1}]`),
  ];
}

const readsOf = (at: readonly number[]) => [
  ...at.map((i) => `vessels[${i}]`),
  ...at.map((i) => `steps[0].levels[${i}]`),
];

function solve(scene: ContainersScene | undefined, question: ContainersQuestion): Proof {
  if (!scene) return noScene;
  const s = scene;
  const at = (ref: VesselRef) =>
    typeof ref === "number" ? ref : s.vessels.findIndex((v) => v.label === ref);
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

/** containersSolver answers the questions of ContainersQuestion about vessels before any pour. */
export const containersSolver: Solver<ContainersScene, ContainersQuestion, unknown> = {
  name: "containers",
  kinds: ["containers"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
