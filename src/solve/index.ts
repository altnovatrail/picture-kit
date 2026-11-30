import { int, isObj, list, type Problems } from "../read.ts";
import { check as checkScene, SceneError } from "../render.ts";
import { balanceSolver } from "./balance.ts";
import { calendarSolver } from "./calendar.ts";
import { clockSolver } from "./clock.ts";
import { coinsSolver } from "./coins.ts";
import { commandsSolver } from "./commands.ts";
import { countfigSolver } from "./countfig.ts";
import { cubesSolver } from "./cubes.ts";
import { dieSolver } from "./die.ts";
import { dominoSolver } from "./domino.ts";
import { enumerateSolver } from "./enumerate.ts";
import { figureSolver } from "./figure.ts";
import { foldSolver } from "./fold.ts";
import { gapsSolver } from "./gaps.ts";
import { gearsSolver } from "./gears.ts";
import { gridSolver } from "./grid.ts";
import { groupsSolver } from "./groups.ts";
import { layersSolver } from "./layers.ts";
import { magicSolver } from "./magic.ts";
import { matchsticksSolver } from "./matchsticks.ts";
import { orderSolver } from "./order.ts";
import { overlaySolver } from "./overlay.ts";
import { paritySolver } from "./parity.ts";
import { patternSolver } from "./pattern.ts";
import { piecesSolver } from "./pieces.ts";
import { pigeonholeSolver } from "./pigeonhole.ts";
import { checkOption, type Option, type Proof, provesKey, type Solver, unread } from "./proof.ts";
import { pyramidSolver } from "./pyramid.ts";
import { shapesSolver } from "./shapes.ts";
import { targetSolver } from "./target.ts";
import { tubesSolver } from "./tubes.ts";

/** The closed list of the topics' solvers, each by its name. */
export const solvers: readonly Solver[] = [
  balanceSolver,
  groupsSolver,
  coinsSolver,
  countfigSolver,
  gridSolver,
  commandsSolver,
  piecesSolver,
  orderSolver,
  enumerateSolver,
  pigeonholeSolver,
  calendarSolver,
  clockSolver,
  shapesSolver,
  pyramidSolver,
  magicSolver,
  targetSolver,
  dominoSolver,
  dieSolver,
  patternSolver,
  gapsSolver,
  gearsSolver,
  paritySolver,
  cubesSolver,
  figureSolver,
  foldSolver,
  overlaySolver,
  layersSolver,
  matchsticksSolver,
  tubesSolver,
];

function problemsOf(
  name: string,
  scene: unknown,
  question: unknown,
  givens: unknown,
): { solver?: Solver; problems: Problems } {
  const solver = solvers.find((s) => s.name === name);
  if (!solver)
    return { problems: [`solver: must be one of ${solvers.map((s) => s.name).join(", ")}`] };
  const problems: Problems = [];
  let read: unknown;
  if (scene === undefined) {
    if (solver.kinds.length > 0)
      problems.push(`scene: the solver ${name} reads a scene of ${solver.kinds.join(", ")}`);
  } else if (isObj(scene) && !solver.kinds.includes(scene.kind as string)) {
    problems.push(`scene.kind: the solver ${name} reads ${solver.kinds.join(", ") || "no scene"}`);
  } else {
    problems.push(...checkScene(scene));
    if (problems.length === 0) read = scene;
  }
  problems.push(...solver.check(question, givens, read));
  return { solver, problems };
}

/**
 * prove answers a question about a scene by the solver of that name: the
 * scene is checked as render checks it and must be of a kind the solver
 * reads, then the question and the givens, and only then does the solver
 * solve. A task that fails a check is refused: prove throws SceneError with
 * every problem, each with its path — `scales[1].tilt: …`, `question.of: …`.
 */
export function prove(name: string, scene: unknown, question: unknown, givens?: unknown): Proof {
  const { solver, problems } = problemsOf(name, scene, question, givens);
  if (problems.length > 0) throw new SceneError(problems);
  return solver!.solve(scene, question, givens);
}

/** Task is what the gate reads of a task: its solver, scene, question, givens, options and key. */
export type Task = {
  solver: string;
  scene?: unknown;
  question: unknown;
  givens?: unknown;
  options: readonly unknown[];
  /** The index in options of the option that answers. */
  key: number;
};

/**
 * checkTask lists what keeps a task's key from being proved; none means the
 * key is proved. The scene, the question and the givens pass their checks,
 * as prove has them; every option is an Option; every fact of the scene is
 * one the solver read, for a fact the task does not need distracts or lies;
 * and exactly one option matches the proof, the key, whatever the order of
 * the options — for an option "it cannot be told", the solver proves no
 * answer and names two candidates or more.
 */
export function checkTask(task: Task): string[] {
  const { solver, problems } = problemsOf(task.solver, task.scene, task.question, task.givens);
  const options = list(task.options, "options", problems, 2);
  options.forEach((o, i) => {
    checkOption(o, `options[${i}]`, problems);
  });
  int(task.key, "key", problems, 0, Math.max(0, options.length - 1));
  if (problems.length > 0) return problems;
  const proof = solver!.solve(task.scene, task.question, task.givens);
  const facts = task.scene === undefined ? [] : solver!.facts(task.scene);
  for (const fact of unread(facts, proof.reads))
    problems.push(`scene: ${fact} is a fact the solver did not read; the task does not need it`);
  problems.push(...provesKey(proof, options as Option[], task.key));
  return problems;
}
