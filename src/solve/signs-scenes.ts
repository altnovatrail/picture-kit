// What the questions of signs that stand in files of their own share: the scenes they read, and the
// shape of such a file's question.

import type { GraphScene } from "../kinds/graph.ts";
import type { GridScene } from "../kinds/grid.ts";
import type { SignsScene } from "../kinds/signs.ts";
import type { Obj, Problems } from "../read.ts";
import type { Offered, Proof } from "./proof.ts";

/** The scenes that the solver signs reads. */
export type SignsRead = SignsScene | GraphScene | GridScene;

/**
 * The facts of a scene of signs: its rule, its prize or its racers, and what every item and everyone
 * says; of a graph every node and every edge, and of a grid every row, a speaker's days.
 */
export function facts(s: SignsRead): string[] {
  if (s.kind === "graph") return graphFacts(s);
  if (s.kind === "grid") return gridFacts(s);
  return [
    "rule",
    ...(s.prize !== undefined ? ["prize"] : []),
    ...(s.racers !== undefined ? ["racers"] : []),
    ...(s.liars !== undefined ? ["liars"] : []),
    ...(s.all !== undefined ? ["all"] : []),
    ...s.items.map((_, i) => `items[${i}]`),
  ];
}

const graphFacts = (s: GraphScene) => [
  ...s.nodes.map((_, i) => `nodes[${i}]`),
  ...(s.edges ?? []).map((_, i) => `edges[${i}]`),
];
const gridFacts = (s: GridScene) => s.cells.map((_, r) => `cells[${r}]`);

/**
 * SignsAsking is a question of signs told whole by its file: its members beside ask, the givens it
 * takes, the kinds of scene it reads, and its check and its answer. check finds the scene, if there
 * is one, of a kind it reads, and no member or given that it does not take.
 */
export type SignsAsking<Q, G> = {
  members: readonly string[];
  takes: readonly string[];
  reads: readonly SignsRead["kind"][];
  check(q: Obj, g: Obj, scene: SignsRead | undefined, problems: Problems, offered: Offered): void;
  solve(q: Q, g: G, scene: SignsRead | undefined, offered: Offered): Proof;
};
