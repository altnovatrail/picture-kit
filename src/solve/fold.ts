import { type FoldScene, unfold } from "../kinds/fold.ts";
import { key } from "../kinds/fold-parts.ts";
import type { Problems } from "../read.ts";
import { alike, choicesOf, pick, shows } from "./choice-scenes.ts";
import { noScene, type Offered, type Proof, type Solver } from "./proof.ts";
import { askOf, noGivens, sceneless } from "./question.ts";

/**
 * The question about a sheet folded and punched, answered by the letter of
 * the right one of the task's picture options, fold scenes with show
 * "unfolded", each a sheet laid open.
 *
 * - `unfolded`: which option is the sheet opened again, a hole in each layer
 *   the punch went through, every hole and cut mirrored at each fold.
 *
 * Two sheets look the same when the kind lays them open the same: the same
 * size, colour and grid, the same parts of squares cut away, and the same
 * holes, each with its shape, its way and its square. The statement's
 * picture folds the sheet at least once and punches or cuts it, and never
 * draws it open: show "ask" or "steps". Two options that look the same are
 * refused. It takes no givens.
 */
export type FoldQuestion = { ask: "unfolded" };

const members = { unfolded: [] } as const;

/** openOf names what a sheet looks like laid open, one name for sheets that look the same. */
function openOf(scene: FoldScene): string {
  const { atoms, holes } = unfold(scene);
  const { rows, cols, color = "yellow", grid = false } = scene.sheet;
  return JSON.stringify([
    rows,
    cols,
    color,
    grid,
    atoms.map(key).sort((a, b) => a - b),
    holes.map((h) => `${h.r} ${h.c} ${h.shape} ${h.turn}`).sort((a, b) => a.localeCompare(b)),
  ]);
}

function check(
  question: unknown,
  givens: unknown,
  scene: FoldScene | undefined,
  offered?: Offered,
): string[] {
  const problems: Problems = [];
  noGivens(givens, problems);
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const before = problems.length;
  const choices = choicesOf<FoldScene>(
    offered,
    read.ask,
    "fold",
    (o, path) => {
      shows(o, path, "unfolded", "steps", problems);
    },
    problems,
  );
  if (problems.length === before) alike(choices, openOf, problems);
  if (!scene) {
    sceneless(read.ask, "a scene of fold, the sheet folded", problems);
    return problems;
  }
  if ((scene.folds ?? []).length === 0)
    problems.push("folds: the sheet is not folded, so opening it changes nothing");
  if ((scene.holes ?? []).length === 0 && (scene.cuts ?? []).length === 0)
    problems.push("holes: the folded sheet is neither punched nor cut");
  const show = scene.show ?? "steps";
  if (show === "result" || show === "unfolded")
    problems.push(`show: "${show}" draws the open sheet, the answer; show "ask" or "steps"`);
  return problems;
}

/** The facts of a fold are the sheet, each fold, each hole and each cut. */
function facts(scene: FoldScene): string[] {
  return [
    "sheet",
    ...(scene.folds ?? []).map((_, i) => `folds[${i}]`),
    ...(scene.holes ?? []).map((_, i) => `holes[${i}]`),
    ...(scene.cuts ?? []).map((_, i) => `cuts[${i}]`),
  ];
}

function solve(
  scene: FoldScene | undefined,
  _question: FoldQuestion,
  _givens: unknown,
  offered?: Offered,
): Proof {
  if (!scene) return noScene;
  const choices = (offered?.choices ?? []) as FoldScene[];
  return pick(choices, openOf(scene), openOf, facts(scene), "the sheet opened again");
}

/** foldSolver opens a folded sheet: the question of FoldQuestion. */
export const foldSolver: Solver<FoldScene, FoldQuestion, Record<string, never>> = {
  name: "fold",
  kinds: ["fold"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
