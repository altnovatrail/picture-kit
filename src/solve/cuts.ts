import { type Cut, type CutsScene, piecesOf, squaresCrossed } from "../kinds/cuts.ts";
import { int, oneOf, type Problems } from "../read.ts";
import { noScene, type Proof, type Solver, solved, unsolved, type Value } from "./proof.ts";
import { askOf, noGivens, sceneless } from "./question.ts";

/**
 * The questions about straight cuts across a shape: a cake, a pancake, a
 * bagel, a bar or a board of squares, or a shape of squares. A solid cut is
 * made; a dashed one is not made yet. Each cut goes along the whole straight
 * line, across the whole shape. The pieces are counted exactly, by the
 * kind's own geometry of fractions.
 *
 * - `pieces`: how many pieces the cuts cut the shape into, a number.
 * - `pieces-holding`: how many pieces hold exactly `count` of the things
 *   lying on the shape, a number; `count` 0 asks for the pieces with none.
 * - `most-on-a-piece`: the most things that one piece holds, a number.
 * - `one-each`: whether every piece holds exactly one thing, a truth.
 * - `which-cut`: which dashed cut, made after the solid ones, does what
 *   `goal` says, a text, the cut's label: "one-each", every piece then
 *   holds exactly one thing; "pieces", the shape is then in `pieces`
 *   pieces; "most-pieces", it makes more pieces than any other dashed cut.
 *   No answer when no dashed cut does it, or more than one.
 * - `cells-crossed`: how many squares of the ruled grid the cuts pass
 *   through the inside of, a number; a square that two cuts cross counts
 *   once, and a cut along a side of a square crosses neither square.
 * - `most-pieces`: the most pieces into which as many straight cuts as the
 *   scene draws, moved anywhere, or `cuts` cuts when it draws none, can cut
 *   a circle or a rectangle, a number: the k-th cut adds at most k pieces,
 *   one more than the cuts it crosses, so k cuts make at most
 *   1 + 1 + 2 + … + k, and cuts that each cross every other inside, no
 *   three at one point, make that many.
 *
 * Nothing is searched: which-cut tries each dashed cut, at most 8.
 */
export type CutsQuestion =
  | { ask: "pieces" | "most-on-a-piece" | "one-each" | "cells-crossed" }
  | { ask: "pieces-holding"; count: number }
  | { ask: "which-cut"; goal: Goal; pieces?: number }
  | { ask: "most-pieces"; cuts?: number };

const goals = ["one-each", "pieces", "most-pieces"] as const;
type Goal = (typeof goals)[number];

const members = {
  pieces: [],
  "pieces-holding": ["count"],
  "most-on-a-piece": [],
  "one-each": [],
  "which-cut": ["goal", "pieces"],
  "cells-crossed": [],
  "most-pieces": ["cuts"],
} as const;
type Ask = keyof typeof members;

/** What each ask reads besides the shape and the cuts made: the things, the dashed cuts. */
const reading: Record<Ask, { things?: true; dashed?: true }> = {
  pieces: {},
  "pieces-holding": { things: true },
  "most-on-a-piece": { things: true },
  "one-each": { things: true },
  "which-cut": { dashed: true },
  "cells-crossed": {},
  "most-pieces": {},
};

// --- the check --------------------------------------------------------------------------------

function made(scene: CutsScene): Cut[] {
  return (scene.cuts ?? []).filter((c) => !c.dashed);
}

function planned(scene: CutsScene): Cut[] {
  return (scene.cuts ?? []).filter((c) => c.dashed);
}

function checkWhich(q: Record<string, unknown>, scene: CutsScene, problems: Problems): void {
  const before = problems.length;
  const goal = oneOf(q.goal, goals, "question.goal", problems);
  if (problems.length > before) return;
  if (goal === "pieces") int(q.pieces, "question.pieces", problems, 2, 64);
  else if (q.pieces !== undefined)
    problems.push(`question.pieces: only the goal pieces reads a number of pieces`);
  const things = scene.things !== undefined;
  if (goal === "one-each" && !things)
    problems.push("things: which-cut with the goal one-each reads the things, and none lie there");
  if (goal !== "one-each" && things)
    problems.push(`things: which-cut with the goal ${goal} reads no things; leave them out`);
  const dashed = planned(scene);
  if (dashed.length < 2)
    problems.push("cuts: which-cut chooses among dashed cuts; draw two or more");
  (scene.cuts ?? []).forEach((c, i) => {
    if (c.dashed && c.label === undefined)
      problems.push(`cuts[${i}].label: which-cut answers with the label of a dashed cut`);
  });
}

function checkScene(ask: Ask, scene: CutsScene, problems: Problems): void {
  const r = reading[ask];
  if (r.things && scene.things === undefined)
    problems.push(`things: ${ask} reads the things on the shape, and none lie there`);
  if (!r.things && ask !== "which-cut" && scene.things !== undefined)
    problems.push(`things: ${ask} reads no things; leave them out`);
  if (!r.dashed)
    (scene.cuts ?? []).forEach((c, i) => {
      if (c.dashed) problems.push(`cuts[${i}].dashed: ${ask} reads the cuts made; draw it solid`);
    });
  if (ask !== "which-cut" && ask !== "most-pieces" && made(scene).length === 0)
    problems.push(`cuts: ${ask} reads the cuts made, and none is drawn`);
  if (ask === "cells-crossed" && !scene.grid)
    problems.push("grid: cells-crossed counts the squares of a ruled grid; rule the shape");
}

function check(question: unknown, givens: unknown, scene: CutsScene | undefined): string[] {
  const problems: Problems = [];
  noGivens(givens, problems);
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  if (!scene) {
    sceneless(ask, "a scene of cuts across a shape", problems);
    return problems;
  }
  checkScene(ask, scene, problems);
  if (ask === "pieces-holding") int(q.count, "question.count", problems, 0, 16);
  if (ask === "which-cut") checkWhich(q, scene, problems);
  if (ask === "most-pieces") {
    if (scene.shape !== "circle" && scene.shape !== "rectangle")
      problems.push(`shape: most-pieces asks of a circle or a rectangle, not of a ${scene.shape}`);
    const drawn = made(scene).length;
    if (q.cuts !== undefined) {
      int(q.cuts, "question.cuts", problems, 1, 8);
      if (drawn > 0)
        problems.push("question.cuts: the scene draws the cuts; ask of as many as it draws");
    } else if (drawn === 0)
      problems.push("question.cuts: the scene draws no cuts; say how many cuts");
  }
  return problems;
}

// --- the answers ------------------------------------------------------------------------------

/** heldBy counts the things on each piece of a shape cut along cuts. */
function heldBy(scene: CutsScene, cuts: readonly Cut[]): number[] {
  const pieces = piecesOf(scene, cuts);
  const per = new Map<string, number>();
  for (const t of scene.things ?? []) {
    const key = pieces.keyOf(t.at);
    per.set(key, (per.get(key) ?? 0) + 1);
  }
  // Pieces that hold no thing count too: the pieces are all there, held or not.
  const held = [...per.values()];
  return [...held, ...Array.from({ length: pieces.count - held.length }, () => 0)];
}

function solveWhich(scene: CutsScene, question: CutsQuestion, reads: string[]): Proof {
  const q = question as { goal: Goal; pieces?: number };
  const base = made(scene);
  const tried = planned(scene).map((c) => {
    const cuts = [...base, c];
    return { label: c.label!, pieces: piecesOf(scene, cuts).count, held: heldBy(scene, cuts) };
  });
  const most = Math.max(...tried.map((t) => t.pieces));
  const fits = tried.filter((t) =>
    q.goal === "one-each"
      ? t.held.every((k) => k === 1)
      : q.goal === "pieces"
        ? t.pieces === q.pieces
        : t.pieces === most,
  );
  if (fits.length === 1) return solved({ text: fits[0]!.label }, reads);
  if (fits.length === 0) return unsolved("no dashed cut does it", reads);
  return unsolved(
    "more than one dashed cut does it",
    reads,
    fits.map((t): Value => ({ text: t.label })),
  );
}

function solve(scene: CutsScene | undefined, question: CutsQuestion): Proof {
  if (!scene) return noScene;
  const ask = question.ask;
  const reads = [
    "shape",
    ...(scene.cuts ?? []).map((_, i) => `cuts[${i}]`),
    ...(reading[ask].things || (ask === "which-cut" && scene.things)
      ? (scene.things ?? []).map((_, i) => `things[${i}]`)
      : []),
  ];
  if (ask === "which-cut") return solveWhich(scene, question, reads);
  if (ask === "most-pieces") {
    const k = question.cuts ?? made(scene).length;
    return solved({ number: 1 + (k * (k + 1)) / 2 }, reads);
  }
  if (ask === "cells-crossed") {
    const crossed = new Set(
      made(scene).flatMap((c) => squaresCrossed(scene, c).map(([col, row]) => `${col},${row}`)),
    );
    return solved({ number: crossed.size }, reads);
  }
  if (ask === "pieces") return solved({ number: piecesOf(scene, made(scene)).count }, reads);
  const held = heldBy(scene, made(scene));
  if (ask === "one-each") return solved({ truth: held.every((k) => k === 1) }, reads);
  if (ask === "most-on-a-piece") return solved({ number: Math.max(...held) }, reads);
  const count = (question as { count: number }).count;
  return solved({ number: held.filter((k) => k === count).length }, reads);
}

function facts(scene: CutsScene): string[] {
  return [
    ...(scene.cuts ?? []).map((_, i) => `cuts[${i}]`),
    ...(scene.things ?? []).map((_, i) => `things[${i}]`),
  ];
}

/** cutsSolver answers the questions of CutsQuestion about straight cuts across a shape. */
export const cutsSolver: Solver<CutsScene, CutsQuestion, Record<string, never>> = {
  name: "cuts",
  kinds: ["cuts"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
