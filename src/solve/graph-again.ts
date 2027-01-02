// A move done again and again: everybody goes from place to place as the arrows say, or as the
// statement tells of each place, and comes home with the others after a while.

import { type GraphScene, nodeNames } from "../kinds/graph.ts";
import { int, isObj, largestNumber, list, type Obj, oneOf, only, type Problems } from "../read.ts";
import { gcd } from "./equal-lines.ts";
import { type NodeRef, netOf, nodeOf, nodeRef, readsOf } from "./graph-net.ts";
import { type Proof, solved } from "./proof.ts";
import { noGivens } from "./question.ts";

/** What home-again asks; GraphQuestion says each. */
export type AgainQuestion =
  | { ask: "home-again"; want: "all" }
  | { ask: "home-again"; want: "longest" }
  | { ask: "home-again"; want: "home"; steps: number }
  | { ask: "home-again"; want: "after"; steps: number; of: NodeRef };

/** What the statement tells of a move: for the places 1, 2, 3 and so on, the place each goes to. */
export type AgainGivens = { goes?: number[] };

const takes = { all: [], home: ["steps"], after: ["steps", "of"], longest: [] };
type Want = keyof typeof takes;
/** The places a statement tells of, and the arrows that may be missing. */
const places = { least: 3, most: 30 };
const mostMissing = 7;

/** arrowsOf gives, for each node, the node its arrow leads to; nothing for one that no arrow leaves. */
function arrowsOf(scene: GraphScene): (number | undefined)[] {
  const net = netOf(scene);
  return scene.nodes.map((_, i) => net.edges.find((e) => e.a === i)?.b);
}

/** checkArrows refuses a move that sends one to two places, or two to one place. */
function checkArrows(scene: GraphScene, want: Want, problems: Problems): void {
  if (scene.nodes.length < places.least)
    problems.push(`nodes: home-again reads ${places.least} points or more`);
  (scene.edges ?? []).forEach((e, i) => {
    if (!e.arrow)
      problems.push(`edges[${i}].arrow: home-again reads the way each edge goes; give it an arrow`);
  });
  if (problems.length > 0) return;
  const names = nodeNames(scene);
  const edges = netOf(scene).edges;
  const ends = scene.nodes.map((_, i) => ({
    out: edges.filter((e) => e.a === i).length,
    into: edges.filter((e) => e.b === i).length,
  }));
  ends.forEach(({ out, into }, i) => {
    if (out > 1) problems.push(`nodes[${i}]: ${out} arrows leave ${names[i]}; one goes one way`);
    if (into > 1) problems.push(`nodes[${i}]: ${into} arrows lead to ${names[i]}, one at the most`);
    if (out <= 1 && into <= 1 && out !== into && want !== "longest")
      problems.push(
        `nodes[${i}]: an arrow ${out ? "leaves" : "leads to"} ${names[i]} and none ${out ? "leads to" : "leaves"} it; only want longest reads missing arrows`,
      );
  });
  if (problems.length > 0) return;
  const missing = scene.nodes.length - edges.length;
  if (want === "longest") {
    if (missing < 1 || missing > mostMissing)
      problems.push(
        `edges: want longest reads 1 to ${mostMissing} missing arrows, and ${missing} are`,
      );
  } else if (edges.length === 0)
    problems.push("edges: home-again reads arrows, and the scene has none");
}

/** checkGoes reads the place each place goes to, every place once. */
function checkGoes(goes: unknown, problems: Problems): void {
  const before = problems.length;
  const list_ = list(goes, "givens.goes", problems, places.least, places.most);
  list_.forEach((v, i) => {
    int(v, `givens.goes[${i}]`, problems, 1, list_.length);
    if (list_.indexOf(v) < i)
      problems.push(`givens.goes[${i}]: two places go to ${String(v)}; each goes to its own`);
  });
  if (problems.length === before && list_.every((v, i) => v === i + 1))
    problems.push("givens.goes: every place stays, so nobody moves");
}

/** checkAgain checks a question home-again; the lengths and the highlight of a scene graph has checked. */
export function checkAgain(
  q: Obj,
  givens: unknown,
  scene: GraphScene | undefined,
  problems: Problems,
): void {
  const want = oneOf(q.want, Object.keys(takes) as Want[], "question.want", problems);
  if (problems.length > 0) return;
  only(q, ["ask", "want", ...takes[want]], "question", problems, `home-again with want ${want}`);
  const needs = takes[want] as readonly string[];
  if (needs.includes("steps")) int(q.steps, "question.steps", problems, 1, largestNumber);
  if (scene) {
    noGivens(givens, problems, "home-again with a scene");
    checkArrows(scene, want, problems);
    if (want === "after") {
      nodeRef(q.of, scene, "question.of", problems);
      if (scene.labels === false)
        problems.push("labels: home-again answers with the name of a node; draw them");
    }
    return;
  }
  if (!isObj(givens)) {
    problems.push(
      'givens: home-again with no scene needs the place each place goes to, as {"goes": [2, 3, 1]}',
    );
    return;
  }
  only(givens, ["goes"], "givens", problems, "the givens of home-again");
  checkGoes(givens.goes, problems);
  if (want === "longest")
    problems.push("scene: want longest reads a graph with arrows missing, and the task has none");
  else if (want === "after" && problems.length === 0)
    int(q.of, "question.of", problems, 1, (givens.goes as number[]).length);
}

/** roundsOf gives, for each place, after how many moves one who starts there is home. */
function roundsOf(goes: readonly number[]): number[] {
  const rounds = goes.map(() => 0);
  goes.forEach((_, start) => {
    if (rounds[start]! > 0) return;
    const ring = [start];
    for (let at = goes[start]!; at !== start; at = goes[at]!) ring.push(at);
    for (const at of ring) rounds[at] = ring.length;
  });
  return rounds;
}

/** allHome is after how many moves all are home at once: the least number every round goes into. */
const allHome = (goes: readonly number[]): number =>
  roundsOf(goes).reduce((all, k) => (all / gcd(all, k)) * k, 1);

/** longest draws the missing arrows every way, and gives the most moves until all are home. */
function longest(arrows: readonly (number | undefined)[]): number {
  const ends = arrows.flatMap((to, i) => (to === undefined ? [i] : []));
  const goes = arrows.map((to) => to ?? -1);
  let best = 0;
  const draw = (k: number, starts: readonly number[]) => {
    if (k === ends.length) {
      best = Math.max(best, allHome(goes));
      return;
    }
    for (const to of starts) {
      goes[ends[k]!] = to;
      draw(
        k + 1,
        starts.filter((s) => s !== to),
      );
    }
  };
  draw(
    0,
    arrows.flatMap((_, i) => (arrows.includes(i) ? [] : [i])),
  );
  return best;
}

/** solveAgain answers a question checkAgain passed. */
export function solveAgain(
  q: AgainQuestion,
  givens: AgainGivens,
  scene: GraphScene | undefined,
): Proof {
  const reads = scene ? readsOf(scene) : [];
  const arrows = scene ? arrowsOf(scene) : givens.goes!.map((to) => to - 1);
  if (q.want === "longest") return solved({ number: longest(arrows) }, reads);
  const goes = arrows.map((to, i) => to ?? i);
  if (q.want === "all") return solved({ number: allHome(goes) }, reads);
  if (q.want === "home")
    return solved({ number: roundsOf(goes).filter((k) => q.steps % k === 0).length }, reads);
  let at = scene ? nodeOf(scene, q.of) : (q.of as number) - 1;
  for (let k = 0; k < q.steps; k++) at = goes[at]!;
  return solved(scene ? { text: nodeNames(scene)[at]! } : { number: at + 1 }, reads);
}
