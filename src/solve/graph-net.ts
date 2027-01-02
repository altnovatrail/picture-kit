// A graph read off a scene as numbers: its nodes by index and its edges by their ends, for the
// questions of graph, which stand in files of their own where they need a search of their own.

import { type GraphScene, nodeNames } from "../kinds/graph.ts";
import { pairOf } from "../kinds/graph-parts.ts";
import type { Problems } from "../read.ts";

/** A node's id, the name it shows, or its index among the nodes. */
export type NodeRef = string | number;

export function nodeRef(
  ref: unknown,
  scene: GraphScene,
  path: string,
  problems: Problems,
): number | undefined {
  const names = nodeNames(scene);
  if (typeof ref === "number" && Number.isInteger(ref)) {
    if (ref >= 0 && ref < scene.nodes.length) return ref;
    problems.push(`${path}: there is no nodes[${ref}]`);
    return undefined;
  }
  if (typeof ref === "string") {
    const byId = scene.nodes.findIndex((nd) => nd.id === ref);
    if (byId >= 0) return byId;
    const byName = names.indexOf(ref);
    if (byName >= 0) return byName;
    problems.push(`${path}: no node has the id or the name ${ref}`);
    return undefined;
  }
  problems.push(`${path}: must be a node's id, its name or its index`);
  return undefined;
}

export function nodeOf(scene: GraphScene, ref: NodeRef): number {
  if (typeof ref === "number") return ref;
  const byId = scene.nodes.findIndex((nd) => nd.id === ref);
  return byId >= 0 ? byId : nodeNames(scene).indexOf(ref);
}

/** A graph read off a scene: its nodes by index, and each edge's ends, length and arrow. */
export type Net = {
  size: number;
  edges: { a: number; b: number; length: number; oneWay: boolean }[];
};

export function netOf(scene: GraphScene): Net {
  const at = new Map(scene.nodes.map((nd, i) => [nd.id, i]));
  return {
    size: scene.nodes.length,
    edges: (scene.edges ?? []).map((e) => ({
      a: at.get(e.from)!,
      b: at.get(e.to)!,
      length: e.label === undefined ? 1 : Number(e.label),
      oneWay: e.arrow === true,
    })),
  };
}

/** parts are the pieces the edges join the nodes into, each node's piece by number. */
export function parts(net: Net): number[] {
  const piece = Array.from({ length: net.size }, (_, i) => i);
  const find = (i: number): number => {
    if (piece[i] !== i) piece[i] = find(piece[i]!);
    return piece[i]!;
  };
  for (const e of net.edges) piece[find(e.a)] = find(e.b);
  return piece.map((_, i) => find(i));
}

/** joined tells whether the edges join every node to every other. */
export const joined = (net: Net): boolean => new Set(parts(net)).size === 1;

/** neighbours lists, for each node, the nodes an edge joins it to. */
export function neighbours(net: Net): Set<number>[] {
  const out = Array.from({ length: net.size }, () => new Set<number>());
  for (const e of net.edges) {
    out[e.a]!.add(e.b);
    out[e.b]!.add(e.a);
  }
  return out;
}

/** masksOf gives, for each node, the nodes an edge joins it to as the bits of one number. */
export const masksOf = (net: Net): number[] =>
  neighbours(net).map((near) => [...near].reduce((set, i) => set | (1 << i), 0));

/** readsOf are the members of a graph that carry what it shows: every node, every edge and the highlight. */
export const readsOf = (scene: GraphScene): string[] => [
  ...scene.nodes.map((_, i) => `nodes[${i}]`),
  ...(scene.edges ?? []).map((_, i) => `edges[${i}]`),
  ...(scene.highlight ? ["highlight"] : []),
];

/** linesOnce refuses a second edge between two nodes to a question that counts neighbours or ways. */
export function linesOnce(scene: GraphScene, ask: string, problems: Problems): void {
  const seen = new Map<string, number>();
  (scene.edges ?? []).forEach((e, i) => {
    const pair = pairOf(e);
    const first = seen.get(pair);
    if (first === undefined) seen.set(pair, i);
    else
      problems.push(
        `edges[${i}]: joins the nodes of edges[${first}]; ${ask} reads one edge a pair`,
      );
  });
}
