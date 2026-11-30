import { type OverlayScene, together } from "../kinds/overlay.ts";
import type { Problems } from "../read.ts";
import { alike, choicesOf, pick, shows } from "./choice-scenes.ts";
import { noScene, type Offered, type Proof, type Solver } from "./proof.ts";
import { askOf, noGivens, sceneless } from "./question.ts";

/**
 * The question about transparent cards laid one on another, answered by
 * the letter of the right one of the task's picture options, overlay scenes
 * with show "together", each a view drawn as one card.
 *
 * - `seen-together`: which option is what is seen through the cards laid in
 *   order, each flipped and turned as it says, the first at the bottom; the
 *   marks are opaque, so where two lie on each other the upper is seen.
 *
 * Two views look the same when the kind lays their cards together the same:
 * the same size, and every part of a square filled with the same colour and
 * every shape the same, with its colour and its way, in the same square.
 * The statement's picture never draws the view: show "ask" or "cards". Two
 * options that look the same are refused. It takes no givens.
 */
export type OverlayQuestion = { ask: "seen-together" };

const members = { "seen-together": [] } as const;

/** viewOf names what is seen through the cards laid together, one name for views alike. */
function viewOf(scene: OverlayScene): string {
  const laid = together(scene);
  const fills = [...laid.fills]
    .map(([k, f]) => `${k} ${f.color}`)
    .sort((a, b) => a.localeCompare(b));
  const shapes = [...laid.shapes]
    .map(([at, m]) => `${at} ${m.shape} ${m.color} ${m.turn}`)
    .sort((a, b) => a.localeCompare(b));
  return JSON.stringify([scene.rows, scene.cols, fills, shapes]);
}

function check(
  question: unknown,
  givens: unknown,
  scene: OverlayScene | undefined,
  offered?: Offered,
): string[] {
  const problems: Problems = [];
  noGivens(givens, problems);
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const before = problems.length;
  const choices = choicesOf<OverlayScene>(
    offered,
    read.ask,
    "overlay",
    (o, path) => {
      shows(o, path, "together", "ask", problems);
    },
    problems,
  );
  if (problems.length === before) alike(choices, viewOf, problems);
  if (!scene) {
    sceneless(read.ask, "a scene of overlay, the cards", problems);
    return problems;
  }
  const show = scene.show ?? "ask";
  if (show === "result" || show === "together")
    problems.push(`show: "${show}" draws the view, the answer; show "ask" or "cards"`);
  return problems;
}

/** The facts of cards laid together are the cards, each with its marks and its move. */
function facts(scene: OverlayScene): string[] {
  return scene.cards.map((_, i) => `cards[${i}]`);
}

function solve(
  scene: OverlayScene | undefined,
  _question: OverlayQuestion,
  _givens: unknown,
  offered?: Offered,
): Proof {
  if (!scene) return noScene;
  const choices = (offered?.choices ?? []) as OverlayScene[];
  return pick(choices, viewOf(scene), viewOf, facts(scene), "the cards seen together");
}

/** overlaySolver lays transparent cards together: the question of OverlayQuestion. */
export const overlaySolver: Solver<OverlayScene, OverlayQuestion, Record<string, never>> = {
  name: "overlay",
  kinds: ["overlay"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
