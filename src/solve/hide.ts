import { type GraphScene, nodeNames } from "../kinds/graph.ts";
import { int, isObj, list, type Obj, only, type Problems } from "../read.ts";
import { noScene, type Proof, type Solver, solved, unsolved } from "./proof.ts";
import { askOf, flagOf, sceneless } from "./question.ts";

/**
 * The questions about one that hides in a place of a net. Nobody sees it: it is in one of the
 * places, a look opens one place or, with givens.looks 2, two at once, and after every look that
 * misses it goes along one line to the next place — with givens.stays true it may also stay. They
 * read a scene of graph of 2 to 10 nodes, the places, and its edges, the lines, and read every one of
 * them. The solver keeps the set of the places where the hidden one may be and tries every look at
 * it, each set once, 2 to the 10th at most.
 *
 * - `sure-looks`: the fewest times one has to look so that the best plan is sure to find it, a
 *   number; two places looked into at once are one time. Rows of 3, 4, 5 and 6 places take 2, 4, 6
 *   and 8, and a row of 6 with looks 2 takes 3. No answer where no plan is sure.
 * - `may-be`: in how many places it may be when the next look comes, after the places `after` were
 *   looked into, 1 to 6 of them, one each time in this order, and all were empty; a number. A place is
 *   named by its node's id, by the name it shows, or by its index from 0, and may come twice. In a row
 *   of 6 after the second and the third it is 5. No answer where it would have been found by then.
 * - `can-catch`: whether some plan is sure to find it, a truth. With one look at a time no plan is in
 *   a net with a ring in it, nor in any net where the hidden one may stay.
 *
 * Refused: more than 10 nodes; an edge with an arrow or a label; a highlight; a node that no edge
 * meets, from which there is no way on; looks with may-be, which looks into one place at a time;
 * a place of `after` that two nodes may be meant by, as the index 1 where another node shows "1".
 */
export type HideQuestion =
  { ask: "sure-looks" } | { ask: "may-be"; after: (string | number)[] } | { ask: "can-catch" };

/** What the statement adds; left out, one place is looked into at a time and the hidden one never stays. */
export type HideGivens = { looks?: 1 | 2; stays?: boolean };

const members = { "sure-looks": [], "may-be": ["after"], "can-catch": [] } as const;
const mostNodes = 10;
const mostAfter = 6;

/** placesOf are the indexes of the nodes that a question may mean by an id, a name or an index. */
function placesOf(scene: GraphScene, ref: unknown): number[] {
  const names = nodeNames(scene);
  return scene.nodes.flatMap((nd, i) =>
    i === ref || nd.id === String(ref) || names[i] === String(ref) ? [i] : [],
  );
}

function checkNet(scene: GraphScene, ask: string, problems: Problems): void {
  const edges = scene.edges ?? [];
  if (scene.nodes.length > mostNodes)
    problems.push(`nodes: ${ask} reads at most ${mostNodes} places`);
  edges.forEach((e, i) => {
    if (e.arrow) problems.push(`edges[${i}].arrow: ${ask} reads lines that go both ways`);
    if (e.label !== undefined)
      problems.push(`edges[${i}].label: ${ask} reads no lengths; leave the labels out`);
  });
  if (scene.highlight) problems.push(`highlight: ${ask} reads the places and the lines alone`);
  scene.nodes.forEach((nd, i) => {
    if (!edges.some((e) => e.from === nd.id || e.to === nd.id))
      problems.push(`nodes[${i}]: no line leads on from this place`);
  });
}

function checkGivens(ask: string, givens: unknown, problems: Problems): void {
  if (givens === undefined) return;
  if (!isObj(givens)) {
    problems.push('givens: must be an object, as {"stays": true}');
    return;
  }
  only(givens, ["looks", "stays"], "givens", problems, "the givens of hide");
  flagOf(givens.stays, "givens.stays", problems);
  if (givens.looks === undefined) return;
  if (ask === "may-be")
    problems.push("givens.looks: may-be looks into one place at a time; leave it out");
  else int(givens.looks, "givens.looks", problems, 1, 2);
}

function checkAfter(q: Obj, scene: GraphScene, problems: Problems): void {
  list(q.after, "question.after", problems, 1, mostAfter).forEach((ref, i) => {
    const meant = placesOf(scene, ref);
    if (meant.length === 0)
      problems.push(`question.after[${i}]: no node has the id, the name or the index ${ref}`);
    if (meant.length > 1)
      problems.push(
        `question.after[${i}]: ${JSON.stringify(ref)} may mean nodes ${meant.join(" and ")}, counted from 0, by the id, the name or the index; name the place so that it means one`,
      );
  });
}

function check(question: unknown, givens: unknown, scene: GraphScene | undefined): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  checkGivens(ask, givens, problems);
  if (!scene) {
    sceneless(ask, "a scene of graph, its places and lines", problems);
    return problems;
  }
  checkNet(scene, ask, problems);
  if (ask === "may-be") checkAfter(q, scene, problems);
  return problems;
}

/** The facts of a net are its places, its lines and a highlight. */
function facts(scene: GraphScene): string[] {
  return [
    ...scene.nodes.map((_, i) => `nodes[${i}]`),
    ...(scene.edges ?? []).map((_, i) => `edges[${i}]`),
    ...(scene.highlight ? ["highlight"] : []),
  ];
}

/** stepsOf gives, for each place, the set of places the hidden one may be in next, a bit for each. */
function stepsOf(scene: GraphScene, stays: boolean): number[] {
  const at = (id: string) => scene.nodes.findIndex((nd) => nd.id === id);
  const next = scene.nodes.map((_, i) => (stays ? 1 << i : 0));
  for (const e of scene.edges ?? []) {
    const [a, b] = [at(e.from), at(e.to)];
    next[a]! |= 1 << b;
    next[b]! |= 1 << a;
  }
  return next;
}

/** moved is the set of places the hidden one may be in after it left a place of the set. */
const moved = (set: number, next: readonly number[]): number =>
  next.reduce((out, to, i) => (set & (1 << i) ? out | to : out), 0);

/** looksAt lists the sets of places that one look may open, each of them in the set. */
function looksAt(set: number, looks: number): number[] {
  const one = Array.from({ length: mostNodes }, (_, i) => 1 << i).filter((bit) => set & bit);
  return looks === 1 ? one : one.flatMap((a) => one.filter((b) => b >= a).map((b) => a | b));
}

/** sureAfter is the fewest looks that are sure to find the hidden one, or undefined where none are. */
function sureAfter(next: readonly number[], looks: number): number | undefined {
  const all = (1 << next.length) - 1;
  const seen = new Set([all]);
  let row = [all];
  for (let k = 1; row.length > 0; k++) {
    const after: number[] = [];
    for (const set of row)
      for (const look of looksAt(set, looks)) {
        const left = set & ~look;
        if (left === 0) return k;
        const to = moved(left, next);
        if (seen.has(to)) continue;
        seen.add(to);
        after.push(to);
      }
    row = after;
  }
  return undefined;
}

function solve(
  scene: GraphScene | undefined,
  question: HideQuestion,
  givens: HideGivens | undefined,
): Proof {
  if (!scene) return noScene;
  const reads = facts(scene);
  const next = stepsOf(scene, givens?.stays ?? false);
  if (question.ask === "may-be") {
    let set = (1 << next.length) - 1;
    for (const ref of question.after) set = moved(set & ~(1 << placesOf(scene, ref)[0]!), next);
    if (set === 0) return unsolved("it would have been found by then", reads);
    return solved({ number: set.toString(2).replaceAll("0", "").length }, reads);
  }
  const least = sureAfter(next, givens?.looks ?? 1);
  if (question.ask === "can-catch") return solved({ truth: least !== undefined }, reads);
  if (least === undefined) return unsolved("no plan is sure to find it", reads);
  return solved({ number: least }, reads);
}

/** hideSolver answers the questions of HideQuestion about one that hides and moves in a net. */
export const hideSolver: Solver<GraphScene, HideQuestion, HideGivens | undefined> = {
  name: "hide",
  kinds: ["graph"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
