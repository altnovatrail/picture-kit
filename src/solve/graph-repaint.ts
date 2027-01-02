// Circles of two colours, painted one at a time as their neighbours are: whether the first colours
// can come back, and how long the painting can go on.

import type { GraphScene } from "../kinds/graph.ts";
import { type Obj, oneOf, type Problems } from "../read.ts";
import { linesOnce, masksOf, netOf, readsOf } from "./graph-net.ts";
import { ones } from "./masks.ts";
import { type Proof, solved } from "./proof.ts";
import { noGivens, sceneless } from "./question.ts";

/** What repaint asks; GraphQuestion says each. */
export type RepaintQuestion = {
  ask: "repaint";
  want: "returns" | "most";
  to?: "more" | "fewer";
};

const circles = { least: 3, most: 12 };

/** shownAs is the colour a circle is drawn in, white where the scene names none. */
const shownAs = (scene: GraphScene) => scene.nodes.map((nd) => nd.color ?? "white");

/** startOf is the circles of the first circle's colour, as the bits of one number. */
function startOf(scene: GraphScene): number {
  const shown = shownAs(scene);
  return shown.reduce((set, c, i) => (c === shown[0] ? set | (1 << i) : set), 0);
}

/** paintings are the colourings one move leads to, each the set of circles of one colour. */
function paintings(near: readonly number[], now: number, to: "more" | "fewer"): number[] {
  return near.flatMap((around, i) => {
    const alike = ones(around & ((now >> i) & 1 ? now : ~now));
    const all = ones(around);
    const others = to === "more" ? all - alike : alike;
    return 2 * others > all ? [now ^ (1 << i)] : [];
  });
}

/** checkRepaint checks a question repaint, whose edges graph has checked. */
export function checkRepaint(
  q: Obj,
  givens: unknown,
  scene: GraphScene | undefined,
  problems: Problems,
): void {
  oneOf(q.want, ["returns", "most"], "question.want", problems);
  if (q.to !== undefined) oneOf(q.to, ["more", "fewer"], "question.to", problems);
  noGivens(givens, problems, "repaint");
  if (!scene) {
    sceneless("repaint", "a scene of a graph", problems);
    return;
  }
  const count = scene.nodes.length;
  if (count < circles.least || count > circles.most)
    problems.push(`nodes: repaint reads ${circles.least} to ${circles.most} circles, not ${count}`);
  scene.nodes.forEach((nd, i) => {
    if (nd.look !== undefined && nd.look !== "circle")
      problems.push(`nodes[${i}].look: repaint paints circles; leave look out`);
  });
  const colours = new Set(shownAs(scene)).size;
  if (colours !== 2)
    problems.push(`nodes: repaint reads circles of two colours, and ${colours} are shown`);
  linesOnce(scene, "repaint", problems);
  if (problems.length > 0) return;
  const to = (q.to ?? "more") as "more" | "fewer";
  if (paintings(masksOf(netOf(scene)), startOf(scene), to).length === 0)
    problems.push("nodes: no circle can be painted at the start, so nothing moves");
}

/**
 * solveRepaint follows every move from the colours shown. Each move makes more edges join two of
 * one colour, or with to "fewer" fewer, so that no colouring comes twice on a way and the longest
 * way has an end; the search tells both by itself.
 */
export function solveRepaint(q: RepaintQuestion, scene: GraphScene): Proof {
  const near = masksOf(netOf(scene));
  const start = startOf(scene);
  const to = q.to ?? "more";
  const reads = readsOf(scene);
  if (q.want === "returns") {
    const seen = new Set<number>();
    const todo = paintings(near, start, to);
    for (const now of todo)
      if (!seen.has(now)) {
        seen.add(now);
        todo.push(...paintings(near, now, to));
      }
    return solved({ truth: seen.has(start) }, reads);
  }
  const known = new Map<number, number>();
  const longest = (now: number): number => {
    const seen = known.get(now);
    if (seen !== undefined) return seen;
    const moves = paintings(near, now, to).reduce((most, k) => Math.max(most, 1 + longest(k)), 0);
    known.set(now, moves);
    return moves;
  };
  return solved({ number: longest(start) }, reads);
}
