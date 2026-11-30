import type { OverlayScene } from "../kinds/overlay.ts";
import type { Obj, Problems } from "../read.ts";
import { describe } from "../render.ts";
import { type Asked, checkAsked, pick } from "./choice-scenes.ts";
import { noScene, type Proof, type Solver } from "./proof.ts";
import { askOf, noGivens } from "./question.ts";

/**
 * The question about transparent cards laid one on another, asked of
 * picture options, overlay scenes with show "together", each a view drawn
 * as one card: choices, all of them in the order of their letters, answered
 * by the letter of the one that is right; or option, one of them, answered
 * yes or no.
 *
 * - `seen-together`: which option is what is seen through the cards laid in
 *   order, each flipped and turned as it says, the first at the bottom; the
 *   marks are opaque, so where two lie on each other the upper is seen.
 *
 * Two views look the same when the kind's words say them the same: the words
 * of a view name its size and every filled part and shape with its colour,
 * its way and its square, in one order. The statement's picture never draws
 * the view: show "ask" or "cards". Two options that look the same are
 * refused. It takes no givens.
 */
export type OverlayQuestion = { ask: "seen-together" } & Asked<OverlayScene>;

const members = { "seen-together": ["choices", "option"] } as const;

const viewOf = (scene: OverlayScene) => describe({ ...scene, show: "together" });

function check(question: unknown, givens: unknown, scene: OverlayScene | undefined): string[] {
  const problems: Problems = [];
  noGivens(givens, problems);
  const read = askOf(question, members, problems);
  if (!read) return problems;
  checkAsked(
    read.q,
    "overlay",
    "together",
    "ask",
    (o: Obj) => viewOf(o as unknown as OverlayScene),
    problems,
  );
  if (!scene) return problems;
  const show = scene.show ?? "ask";
  if (show === "result" || show === "together")
    problems.push(`show: "${show}" draws the view, the answer; show "ask" or "cards"`);
  return problems;
}

/** The facts of cards laid together are the cards, each with its marks and its move. */
function facts(scene: OverlayScene): string[] {
  return scene.cards.map((_, i) => `cards[${i}]`);
}

function solve(scene: OverlayScene | undefined, question: OverlayQuestion): Proof {
  if (!scene) return noScene;
  return pick(question, viewOf(scene), viewOf, facts(scene), "the cards seen together");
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
