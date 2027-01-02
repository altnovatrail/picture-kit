import { int, isObj, list, type Problems } from "../read.ts";
import { check as checkScene, SceneError } from "../render.ts";
import { agesSolver } from "./ages.ts";
import { anglesSolver } from "./angles.ts";
import { automatonSolver } from "./automaton.ts";
import { axesSolver } from "./axes.ts";
import { balanceSolver } from "./balance.ts";
import { barsSolver } from "./bars.ts";
import { binsSolver } from "./bins.ts";
import { bitsSolver } from "./bits.ts";
import { blocksSolver } from "./blocks.ts";
import { branchesSolver } from "./branches.ts";
import { calendarSolver } from "./calendar.ts";
import { chessSolver } from "./chess.ts";
import { chordsSolver } from "./chords.ts";
import { circuitSolver } from "./circuit.ts";
import { claimsSolver } from "./claims.ts";
import { clockSolver } from "./clock.ts";
import { codesSolver } from "./codes.ts";
import { coinsSolver } from "./coins.ts";
import { columnSolver } from "./column.ts";
import { commandsSolver } from "./commands.ts";
import { containersSolver } from "./containers.ts";
import { countersSolver } from "./counters.ts";
import { countfigSolver } from "./countfig.ts";
import { cubesSolver } from "./cubes.ts";
import { cutSolver } from "./cut.ts";
import { cutsSolver } from "./cuts.ts";
import { decimalsSolver } from "./decimals.ts";
import { dieSolver } from "./die.ts";
import { discsSolver } from "./discs.ts";
import { displaySolver } from "./display.ts";
import { dominoSolver } from "./domino.ts";
import { dotgridSolver } from "./dotgrid.ts";
import { enumerateSolver } from "./enumerate.ts";
import { featuresSolver } from "./features.ts";
import { figureSolver } from "./figure.ts";
import { flowchartSolver } from "./flowchart.ts";
import { foldSolver } from "./fold.ts";
import { fractionSolver } from "./fraction.ts";
import { frameSolver } from "./frame.ts";
import { gapsSolver } from "./gaps.ts";
import { gaugesSolver } from "./gauges.ts";
import { gearsSolver } from "./gears.ts";
import { graphSolver } from "./graph.ts";
import { gridSolver } from "./grid.ts";
import { groupsSolver } from "./groups.ts";
import { growthSolver } from "./growth.ts";
import { hideSolver } from "./hide.ts";
import { knowsSolver } from "./knows.ts";
import { labelsSolver } from "./labels.ts";
import { layersSolver } from "./layers.ts";
import { leverSolver } from "./lever.ts";
import { linesSolver } from "./lines.ts";
import { machineSolver } from "./machine.ts";
import { magicSolver } from "./magic.ts";
import { mapSolver } from "./map.ts";
import { matchsticksSolver } from "./matchsticks.ts";
import { mirrorSolver } from "./mirror.ts";
import { motionSolver } from "./motion.ts";
import { neighboursSolver } from "./neighbours.ts";
import { netSolver } from "./net.ts";
import { numberlineSolver } from "./numberline.ts";
import { orderSolver } from "./order.ts";
import { overlaySolver } from "./overlay.ts";
import { pairsSolver } from "./pairs.ts";
import { paritySolver } from "./parity.ts";
import { patternSolver } from "./pattern.ts";
import { pieSolver } from "./pie.ts";
import { piecesSolver } from "./pieces.ts";
import { pigeonholeSolver } from "./pigeonhole.ts";
import { pilesSolver } from "./piles.ts";
import { pixelsSolver } from "./pixels.ts";
import { planeSolver } from "./plane.ts";
import {
  checkOption,
  letters,
  nothing,
  type Offered,
  type Option,
  type Proof,
  provesKey,
  type Solver,
  unread,
} from "./proof.ts";
import { puzzlegridSolver } from "./puzzlegrid.ts";
import { pyramidSolver } from "./pyramid.ts";
import { rectsSolver } from "./rects.ts";
import { riverSolver } from "./river.ts";
import { roomsSolver } from "./rooms.ts";
import { roundSolver } from "./round.ts";
import { rulesSolver } from "./rules.ts";
import { sandglassesSolver } from "./sandglasses.ts";
import { sectionsSolver } from "./sections.ts";
import { shadeSolver } from "./shade.ts";
import { shapesSolver } from "./shapes.ts";
import { signsSolver } from "./signs.ts";
import { solidsSolver } from "./solids.ts";
import { spinnerSolver } from "./spinner.ts";
import { statesSolver } from "./states.ts";
import { streetsSolver } from "./streets.ts";
import { stripsSolver } from "./strips.ts";
import { tanksSolver } from "./tanks.ts";
import { targetSolver } from "./target.ts";
import { tilesSolver } from "./tiles.ts";
import { timelineSolver } from "./timeline.ts";
import { tournamentSolver } from "./tournament.ts";
import { tracksSolver } from "./tracks.ts";
import { trihexSolver } from "./trihex.ts";
import { tubesSolver } from "./tubes.ts";
import { vennSolver } from "./venn.ts";
import { viewsSolver } from "./views.ts";
import { workSolver } from "./work.ts";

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
  roundSolver,
  signsSolver,
  pilesSolver,
  tubesSolver,
  featuresSolver,
  streetsSolver,
  displaySolver,
  puzzlegridSolver,
  trihexSolver,
  codesSolver,
  bitsSolver,
  riverSolver,
  tanksSolver,
  stripsSolver,
  pieSolver,
  binsSolver,
  numberlineSolver,
  discsSolver,
  spinnerSolver,
  leverSolver,
  countersSolver,
  chessSolver,
  cutSolver,
  anglesSolver,
  tournamentSolver,
  automatonSolver,
  circuitSolver,
  pairsSolver,
  roomsSolver,
  sectionsSolver,
  viewsSolver,
  chordsSolver,
  machineSolver,
  barsSolver,
  shadeSolver,
  frameSolver,
  growthSolver,
  pixelsSolver,
  flowchartSolver,
  cutsSolver,
  blocksSolver,
  graphSolver,
  motionSolver,
  timelineSolver,
  tracksSolver,
  rectsSolver,
  linesSolver,
  statesSolver,
  vennSolver,
  branchesSolver,
  gaugesSolver,
  planeSolver,
  mapSolver,
  dotgridSolver,
  tilesSolver,
  solidsSolver,
  columnSolver,
  containersSolver,
  fractionSolver,
  agesSolver,
  netSolver,
  workSolver,
  axesSolver,
  mirrorSolver,
  neighboursSolver,
  claimsSolver,
  knowsSolver,
  rulesSolver,
  labelsSolver,
  decimalsSolver,
  hideSolver,
  sandglassesSolver,
];

/** within puts a problem of a scene at the path where the scene stands. */
function within(path: string, problem: string): string {
  return problem.startsWith("scene") ? `${path}${problem.slice(5)}` : `${path}.${problem}`;
}

/**
 * offeredOf reads what a task offers: every option an Option; the choices, if any, two or more
 * scenes that each pass their check, none a scene of choices, as the writer draws them together in
 * one; and the letter options lettered by their places, one for each choice.
 */
function offeredOf(options: readonly unknown[], choices: unknown, problems: Problems): Offered {
  options.forEach((o, i) => {
    checkOption(o, `options[${i}]`, problems);
  });
  const scenes = choices === undefined ? [] : list(choices, "choices", problems, 2, letters.length);
  scenes.forEach((c, i) => {
    if (isObj(c) && c.kind === "choices")
      problems.push(`choices[${i}]: a picture option is a scene of another kind than choices`);
    else for (const p of checkScene(c)) problems.push(within(`choices[${i}]`, p));
  });
  if (choices !== undefined) {
    const lettered = options.flatMap((o, i) => (isObj(o) && o.letter !== undefined ? [i] : []));
    lettered.forEach((at, k) => {
      const want = letters[k];
      if (want !== undefined && (options[at] as { letter: unknown }).letter !== want)
        problems.push(
          `options[${at}].letter: must be ${want}; a picture option is lettered by its place among the letter options, A first`,
        );
    });
    if (lettered.length !== scenes.length)
      problems.push(
        `choices: ${scenes.length} scenes for ${lettered.length} letter options; each picture option is a letter option with its scene`,
      );
  }
  return { options: options as Option[], choices: scenes };
}

/**
 * problemsOf runs every check of a task but its key: the solver, the scene as render checks it and
 * of a kind the solver reads, what the task offers, and then, once all of those pass, the
 * solver's own check of the question and the givens, which refuses a task with no scene unless it
 * answers one.
 */
function problemsOf(
  name: string,
  scene: unknown,
  question: unknown,
  givens: unknown,
  options: readonly unknown[],
  choices: unknown,
): { solver?: Solver; offered: Offered; problems: Problems } {
  const solver = solvers.find((s) => s.name === name);
  const problems: Problems = [];
  if (!solver) {
    problems.push(`solver: must be one of ${solvers.map((s) => s.name).join(", ")}`);
    return { offered: nothing, problems };
  }
  if (scene !== undefined) {
    if (isObj(scene) && !solver.kinds.includes(scene.kind as string))
      problems.push(
        `scene.kind: the solver ${name} reads ${solver.kinds.join(", ") || "no scene"}`,
      );
    else problems.push(...checkScene(scene));
  }
  const offered = offeredOf(options, choices, problems);
  if (problems.length === 0)
    problems.push(...solver.check(question, givens, scene as never, offered));
  return { solver, offered, problems };
}

/**
 * prove answers a question about a scene by the solver of that name: the
 * scene, if the task has one, is checked as render checks it and must be of
 * a kind the solver reads, then what the task offers, and only then the
 * question and the givens, by the solver, which refuses a task with no scene
 * unless its question needs none. offered is what the task offers, its
 * options and the scenes of its picture options, which a question that
 * answers among them reads; left out, the task offers nothing. A task that
 * fails a check is refused: prove throws SceneError with every problem, each
 * with its path — `scales[1].tilt: …`, `question.of: …`, `choices[0]: …`.
 * The solver's check runs only on a scene, options and choices that passed
 * their own checks, so a task with a broken scene is told the scene's
 * problems first.
 */
export function prove(
  name: string,
  scene: unknown,
  question: unknown,
  givens?: unknown,
  offered?: { options?: readonly unknown[]; choices?: readonly unknown[] },
): Proof {
  const checked = problemsOf(
    name,
    scene,
    question,
    givens,
    offered?.options ?? [],
    offered?.choices,
  );
  if (checked.problems.length > 0) throw new SceneError(checked.problems);
  return checked.solver!.solve(scene, question, givens, checked.offered);
}

/**
 * Task is what the gate reads of a task: its solver, scene, question, givens, options, picture
 * options and key.
 */
export type Task = {
  solver: string;
  scene?: unknown;
  question: unknown;
  givens?: unknown;
  options: readonly unknown[];
  /**
   * The scenes of the picture options, in the order of the letter options: the first letter
   * option is A and shows choices[0], the next B, and so on. A task shown with its options in
   * another order moves each scene with its option and letters them anew by their places, as the
   * writer draws them, so the key stays the option of the same scene and its letter changes.
   */
  choices?: readonly unknown[];
  /** The index in options of the option that answers. */
  key: number;
};

/**
 * turned is a task with its options turned by a number of places, as a learner may be shown them:
 * the option at place i goes to place i - by, the key with its option, and each picture option's
 * scene with it, lettered anew by its place among the letter options.
 */
export function turned(task: Task, by: number): Task {
  const n = task.options.length;
  const options = task.options.map((_, i) => task.options[(i + by) % n]);
  const out = { ...task, options, key: (((task.key - by) % n) + n) % n };
  if (task.choices === undefined) return out;
  const letterOf = (o: unknown) => (isObj(o) && typeof o.letter === "string" ? o.letter : "");
  const scenes = options.flatMap((o) =>
    letterOf(o) === "" ? [] : [task.choices![letters.indexOf(letterOf(o))]],
  );
  let k = 0;
  const relettered = options.map((o) => (letterOf(o) === "" ? o : { letter: letters[k++]! }));
  return { ...out, options: relettered, choices: scenes };
}

/**
 * checkTask lists what keeps a task's key from being proved; none means the
 * key is proved. The scene, the question, the givens and what the task
 * offers pass their checks, as prove has them; there are two options or
 * more, each an Option; every fact of the scene is one the solver read, for a
 * fact the task does not need distracts or lies; and exactly one option
 * matches the proof, the key — for an option "it cannot be told", the
 * solver proves no answer and names two candidates or more. The key holds
 * whatever the order of the options: the gate proves the task again with its
 * options turned by every number of places, its picture options lettered
 * anew, and refuses a turn in which the key's option no longer matches alone.
 */
export function checkTask(task: Task): string[] {
  const listed: Problems = [];
  const options = list(task.options, "options", listed, 2);
  const checked = problemsOf(
    task.solver,
    task.scene,
    task.question,
    task.givens,
    options,
    task.choices,
  );
  const problems = [...checked.problems, ...listed];
  int(task.key, "key", problems, 0, Math.max(0, options.length - 1));
  if (problems.length > 0) return problems;
  const solver = checked.solver!;
  const proof = solver.solve(task.scene, task.question, task.givens, checked.offered);
  const facts = task.scene === undefined ? [] : solver.facts(task.scene);
  for (const fact of unread(facts, proof.reads))
    problems.push(`scene: ${fact} is a fact the solver did not read; the task does not need it`);
  problems.push(...provesKey(proof, checked.offered.options, task.key));
  if (problems.length > 0) return problems;
  for (let by = 1; by < options.length; by++) {
    const t = turned(task, by);
    const offered: Offered = { options: t.options as Option[], choices: t.choices ?? [] };
    const again = solver.solve(task.scene, task.question, task.givens, offered);
    const wrong = provesKey(again, offered.options, t.key);
    if (wrong.length > 0) problems.push(`with the options turned by ${by}: ${wrong.join("; ")}`);
  }
  return problems;
}
