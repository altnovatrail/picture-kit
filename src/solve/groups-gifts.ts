// before-moves, a question about a scene of groups: what a holder had before the gifts of a story,
// undone from the last to the first.

import type { GroupsScene } from "../kinds/groups.ts";
import { int, isObj, largestNumber, list, only, type Problems } from "../read.ts";
import { sameThing, wordOf } from "../things.ts";
import type { HolderRef } from "./groups.ts";
import { namedGroups, refOf } from "./question.ts";

/**
 * A gift of the story of before-moves, from one holder to another: count things, 1 to 10 000, or,
 * with double, as many as `to` holds just then, so that what `to` holds doubles.
 */
export type Gift =
  | { from: HolderRef; to: HolderRef; count: number }
  | { from: HolderRef; to: HolderRef; double: true };

const mostGifts = 6;

const labelsOf = (scene: GroupsScene) => scene.groups.map((g) => g.label);

/** checkGifts checks the scene and the givens of before-moves, but for what the gifts add up to. */
export function checkGifts(
  givens: unknown,
  scene: GroupsScene | undefined,
  problems: Problems,
): void {
  if (scene) {
    const labels = labelsOf(scene);
    namedGroups(labels, "before-moves", problems);
    const all = scene.groups.flatMap((g) => g.items.map((item) => item.thing));
    const other = all.find((t) => !sameThing(t, all[0]!));
    if (other)
      problems.push(
        `question.ask: before-moves reads groups of one kind of thing, and the scene has ${wordOf(all[0]!, 2)} and ${wordOf(other, 2)}`,
      );
  }
  if (!isObj(givens)) {
    problems.push(
      'givens: must be an object with moves, as {"moves": [{"from": "A", "to": "B", "double": true}]}',
    );
    return;
  }
  only(givens, ["moves"], "givens", problems, "the givens of before-moves");
  list(givens.moves, "givens.moves", problems, 1, mostGifts).forEach((m, k) => {
    const path = `givens.moves[${k}]`;
    if (!isObj(m)) {
      problems.push(`${path}: must be a move, as {"from": "A", "to": "B", "count": 2}`);
      return;
    }
    only(m, ["from", "to", "count", "double"], path, problems, "a move of before-moves");
    if ((m.count === undefined) === (m.double === undefined))
      problems.push(`${path}: give exactly one of count and double`);
    if (m.count !== undefined) int(m.count, `${path}.count`, problems, 1, largestNumber);
    if (m.double !== undefined && m.double !== true)
      problems.push(`${path}.double: must be true, or left out`);
    if (!scene) return;
    const labels = labelsOf(scene);
    const from = refOf(m.from, labels, "groups", `${path}.from`, problems);
    const to = refOf(m.to, labels, "groups", `${path}.to`, problems);
    if (from !== undefined && from === to)
      problems.push(`${path}.to: is the same group as ${path}.from`);
  });
}

/**
 * beforeGifts is what every holder had before the gifts: it undoes them from the last, starting
 * from what the scene shows, and records in problems a gift that cannot have ended so.
 */
export function beforeGifts(
  scene: GroupsScene,
  gifts: readonly Gift[],
  problems: Problems,
): number[] {
  const held = scene.groups.map((g) => g.items.reduce((sum, item) => sum + item.count, 0));
  const labels = labelsOf(scene);
  const at = (ref: HolderRef) => (typeof ref === "number" ? ref : labels.indexOf(ref));
  for (let k = gifts.length - 1; k >= 0; k--) {
    const gift = gifts[k]!;
    const from = at(gift.from);
    const to = at(gift.to);
    const has = held[to]!;
    if ("double" in gift && (has === 0 || has % 2 !== 0)) {
      problems.push(
        `givens.moves[${k}].double: groups[${to}] holds ${has} after this move, and nothing doubled makes that`,
      );
      return held;
    }
    if ("count" in gift && gift.count > has) {
      problems.push(
        `givens.moves[${k}].count: groups[${to}] holds ${has} after this move, fewer than ${gift.count}`,
      );
      return held;
    }
    const given = "double" in gift ? has / 2 : gift.count;
    held[to] = has - given;
    held[from] = held[from]! + given;
  }
  return held;
}
