import type { Die, DieScene, View } from "../kinds/die.ts";
import { oneOf, type Problems } from "../read.ts";
import { noScene, type Proof, type Solver, solved } from "./proof.ts";
import { askOf, noGivens, refOf, sceneless } from "./question.ts";

/** A die of a scene of dice, by its index in dice or by its label. */
export type DieRef = number | string;

/** A face of a die in view that cannot be seen, across from one that can. */
export type HiddenFace = "bottom" | "back" | "left";

/**
 * The questions about dice: each die in view, seen from above, the front
 * and the right, or one face of a die laid flat. A die is the one the
 * question names, by its index or its label; with none, the one die in view,
 * or for a sum every die in view — and every face laid flat, for seen-pips.
 *
 * - `opposite-face`: the dots on the face, which cannot be seen, across
 *   from a face in sight of a standard die — the bottom from the top, the
 *   back from the front, the left from the right —, 7 take away it, a
 *   number. The scene must be standard.
 * - `seen-pips`: how many dots the faces in sight show together — the three
 *   of a die in view, the one of a face laid flat —, a number.
 * - `hidden-pips`: how many dots the three faces out of sight of dice in
 *   view show together, a number: on a die with each of 1 to 6 once, 21
 *   take away the dots in sight. The scene must be standard, for the
 *   statement leans on its faces across adding up to 7.
 *
 * A face that shows "?" cannot be read, so a question that adds it is
 * refused. It takes no givens.
 */
export type DieQuestion =
  | { ask: "opposite-face"; face: HiddenFace; die?: DieRef }
  | { ask: "seen-pips"; die?: DieRef }
  | { ask: "hidden-pips"; die?: DieRef };

const members = {
  "opposite-face": ["face", "die"],
  "seen-pips": ["die"],
  "hidden-pips": ["die"],
} as const;

const across: Record<HiddenFace, "top" | "front" | "right"> = {
  bottom: "top",
  back: "front",
  left: "right",
};
const inView = ["top", "front", "right"] as const;

const isView = (d: Die): d is View => !("face" in d);
const dotsOf = (d: Die) => (isView(d) ? inView.map((f) => d[f]) : [d.face]);

/**
 * chosen gives the dice a question reads: the one it names; or, with none,
 * every die that shows dots for seen-pips and every die in view for the others.
 */
function chosen(scene: DieScene, ref: DieRef | undefined, ask: DieQuestion["ask"]): number[] {
  if (ref !== undefined)
    return [typeof ref === "number" ? ref : scene.dice.findIndex((d) => d.label === ref)];
  return scene.dice.flatMap((d, i) =>
    isView(d) || (ask === "seen-pips" && d.face !== "?") ? [i] : [],
  );
}

function check(question: unknown, givens: unknown, scene: DieScene | undefined): string[] {
  const problems: Problems = [];
  noGivens(givens, problems);
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  if (ask === "opposite-face")
    oneOf(q.face, Object.keys(across) as HiddenFace[], "question.face", problems);
  if (!scene) sceneless(ask, "a scene of dice", problems);
  if (!scene || problems.length > 0) return problems;
  if (q.die !== undefined)
    refOf(
      q.die,
      scene.dice.map((d) => d.label),
      "dice",
      "question.die",
      problems,
    );
  if (problems.length > 0) return problems;
  if (ask !== "seen-pips" && !scene.standard)
    problems.push(`standard: ${ask} reads a standard die, whose faces across add up to 7`);
  const dice = chosen(scene, q.die as DieRef | undefined, ask);
  if (ask === "opposite-face" && dice.length !== 1)
    problems.push(`question.die: the scene shows ${dice.length} dice in view; name the one asked`);
  if (ask === "hidden-pips" && dice.length === 0)
    problems.push("dice: hidden-pips reads a die in view, and the scene shows none");
  for (const i of dice) {
    const d = scene.dice[i]!;
    if (ask !== "seen-pips" && !isView(d))
      problems.push(`dice[${i}]: is a face laid flat; ${ask} reads a die in view`);
    else if (ask === "opposite-face") {
      const face = across[q.face as HiddenFace];
      if ((d as View)[face] === "?")
        problems.push(`dice[${i}].${face}: shows "?", which ${ask} has to read`);
    } else if (dotsOf(d).includes("?"))
      problems.push(`dice[${i}]: shows "?", which ${ask} has to read`);
  }
  return problems;
}

function solve(scene: DieScene | undefined, question: DieQuestion): Proof {
  if (!scene) return noScene;
  const dice = chosen(scene, question.die, question.ask);
  const reads = dice.map((i) => `dice[${i}]`);
  const sum = (ds: readonly number[]) =>
    ds.reduce(
      (s, i) => s + dotsOf(scene.dice[i]!).reduce<number>((t, v) => t + (v as number), 0),
      0,
    );
  switch (question.ask) {
    case "opposite-face": {
      const d = scene.dice[dice[0]!] as View;
      return solved({ number: 7 - (d[across[question.face]] as number) }, reads);
    }
    case "seen-pips":
      return solved({ number: sum(dice) }, reads);
    case "hidden-pips":
      return solved({ number: 21 * dice.length - sum(dice) }, reads);
  }
}

/** The facts of a scene of dice are its dice that show dots. */
function facts(scene: DieScene): string[] {
  return scene.dice.flatMap((d, i) => (dotsOf(d).some((v) => v !== "?") ? [`dice[${i}]`] : []));
}

/** dieSolver adds the dots of dice: the questions of DieQuestion. */
export const dieSolver: Solver<DieScene, DieQuestion, Record<string, never>> = {
  name: "die",
  kinds: ["die"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
