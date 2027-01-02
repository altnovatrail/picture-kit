// A ring of places a task moves things round or lays cards round: the members of a scene of round
// that only its own solver reads are refused.

import type { RoundScene } from "../kinds/round.ts";
import type { Problems } from "../read.ts";

const plain: readonly string[] = ["kind", "count", "look", "places", "numbers"];

/** checkPlainRing refuses a ring that shows more than places and what stands at them. */
export function checkPlainRing(scene: RoundScene, ask: string, problems: Problems): void {
  for (const member of Object.keys(scene))
    if (!plain.includes(member))
      problems.push(`${member}: ${ask} reads the places of a ring alone; leave ${member} out`);
  (scene.places ?? []).forEach((p, i) => {
    for (const member of ["label", "out"] as const)
      if (p[member] !== undefined)
        problems.push(`places[${i}].${member}: ${ask} reads what stands at a place; leave it out`);
  });
}

/** ringFacts are the members of a ring that show a fact: how many places it has, and each place listed. */
export const ringFacts = (scene: RoundScene): string[] => [
  "count",
  ...(scene.places ?? []).map((_, i) => `places[${i}]`),
  ...(scene.numbers ? ["numbers"] : []),
];
