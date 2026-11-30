import type { FoldScene } from "../kinds/fold.ts";
import type { Obj, Problems } from "../read.ts";
import { describe } from "../render.ts";
import { type Asked, checkAsked, pick } from "./choice-scenes.ts";
import { noScene, type Proof, type Solver } from "./proof.ts";
import { askOf, noGivens } from "./question.ts";

/**
 * The question about a sheet folded and punched, asked of picture options,
 * fold scenes with show "unfolded", each a sheet laid open: choices, all of
 * them in the order of their letters, answered by the letter of the one that
 * is right; or option, one of them, answered yes or no.
 *
 * - `unfolded`: which option is the sheet opened again, a hole in each layer
 *   the punch went through, every hole and cut mirrored at each fold.
 *
 * Two sheets look the same when the kind's words say them the same: the
 * words of an open sheet name its size, colour and grid, every hole with its
 * shape, its way and its square, and every part cut away, in one order. The
 * statement's picture folds the sheet at least once and punches or cuts it,
 * and never draws it open: show "ask" or "steps". Two options that look the
 * same are refused. It takes no givens.
 */
export type FoldQuestion = { ask: "unfolded" } & Asked<FoldScene>;

const members = { unfolded: ["choices", "option"] } as const;

const openOf = (scene: FoldScene) => describe({ ...scene, show: "unfolded" });

function check(question: unknown, givens: unknown, scene: FoldScene | undefined): string[] {
  const problems: Problems = [];
  noGivens(givens, problems);
  const read = askOf(question, members, problems);
  if (!read) return problems;
  checkAsked(
    read.q,
    "fold",
    "unfolded",
    "steps",
    (o: Obj) => openOf(o as unknown as FoldScene),
    problems,
  );
  if (!scene) return problems;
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

function solve(scene: FoldScene | undefined, question: FoldQuestion): Proof {
  if (!scene) return noScene;
  return pick(question, openOf(scene), openOf, facts(scene), "the sheet opened again");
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
