// What every question of motion shares that is no question of movers on their way: how an exact
// number answers, how givens are read, and the scenes that tell no speed and no distance.

import { isUntold, type MotionScene, type Track, trackOf } from "../kinds/motion.ts";
import type { HillsScene } from "../kinds/motion-hills.ts";
import { decimal, number, type Q, write } from "../kinds/motion-parts.ts";
import { int, isObj, largestNumber, type Obj, only, type Problems } from "../read.ts";
import { type Proof, solved, unsolved } from "./proof.ts";

/** A scene of motion: movers on their way, or a road of hills with none. */
export type AnyMotion = MotionScene | HillsScene;

export const isHills = (s: AnyMotion): s is HillsScene => "hills" in s;

/** Found is an exact number, or why there is none. */
export type Found = Q | string;

/** numberAnswer answers an exact number whose decimal ends, in a unit if it has one. */
export function numberAnswer(x: Q, unit: string, reads: string[]): Proof {
  if (!decimal(x))
    return unsolved(
      `the answer is ${write(x)}${unit && ` ${unit}`}, which no decimal writes${unit && "; ask it in another unit"}`,
      reads,
    );
  return solved({ number: number(x) }, reads);
}

/** readGivens reads the givens of a question as an object that holds none but its own members. */
export function readGivens(
  givens: unknown,
  members: readonly string[],
  ask: string,
  example: string,
  problems: Problems,
): Obj | undefined {
  if (!isObj(givens)) {
    problems.push(`givens: must be the numbers of ${ask}, as ${example}`);
    return undefined;
  }
  only(givens, members, "givens", problems, `the givens of ${ask}`);
  return givens;
}

/** wholes reads whole numbers of the givens, each where it is given. */
export function wholes(
  g: Obj,
  members: readonly string[],
  problems: Problems,
  least = 1,
  most = largestNumber,
): void {
  for (const m of members) if (g[m] !== undefined) int(g[m], `givens.${m}`, problems, least, most);
}

/**
 * readUntold reads the scene of a question that takes its numbers from the givens: one that tells
 * no speed and no distance, on one of some tracks, and no time either. It gives nothing for a scene
 * it refuses.
 */
export function readUntold(
  scene: AnyMotion,
  ask: string,
  tracks: readonly Track[],
  problems: Problems,
): MotionScene | undefined {
  const before = problems.length;
  if (isHills(scene)) {
    problems.push(`hills: ${ask} reads movers, and a road of hills has none`);
    return undefined;
  }
  if (!tracks.includes(trackOf(scene)))
    problems.push(`track: ${ask} reads a ${tracks.join(" or a ")}, not a ${trackOf(scene)}`);
  if (!isUntold(scene))
    problems.push(`rate: ${ask} takes its numbers from the givens; give the scene rate "untold"`);
  if (scene.clock !== undefined)
    problems.push(`clock: ${ask} takes its times from the givens; leave clock out`);
  scene.movers.forEach((m, i) => {
    for (const key of ["start", "turns"] as const)
      if (m[key] !== undefined)
        problems.push(`movers[${i}].${key}: ${ask} does not read it; leave ${key} out`);
  });
  return problems.length > before ? undefined : scene;
}

/** together refuses movers that do not all set off from one place. */
export function together(s: MotionScene, ask: string, problems: Problems): void {
  if (new Set(s.movers.map((m) => m.from)).size > 1)
    problems.push(`movers: ${ask} is of movers that set off from one place`);
}

/** readsUntold are the members a question read of a scene that tells no speed and no distance. */
export function readsUntold(scene: AnyMotion | undefined): string[] {
  if (!scene) return [];
  if (isHills(scene)) return ["hills"];
  const own = (["current", "open"] as const).filter((key) => scene[key] !== undefined);
  return ["places", ...own, ...scene.movers.map((_, i) => `movers[${i}]`)];
}
