import type { MapScene, Road } from "../kinds/map.ts";
import { lengthOf } from "../kinds/plane.ts";
import { int, largestNumber, list, type Problems } from "../read.ts";
import { noScene, type Proof, type Solver, solved } from "./proof.ts";
import { askOf, noGivens, sceneless } from "./question.ts";

/**
 * The questions about the lengths of the roads of a map, each road's label
 * its length, "25 m". A route is a list of places, each joined to the next
 * by a road; its length is the sum of its roads'.
 *
 * - `route-length`: how long the route `through` is, or, left out, the
 *   scene's highlighted route, a number.
 * - `shortest-length`: the length of the shortest way along the roads from
 *   the place `from` to the place `to`, no place passed twice, a number; it
 *   tries every way, and more than 12 are refused. With `via`, one to three
 *   places to call at in any order, the length of the shortest walk from `from`
 *   to `to` that comes to each of them, a number: a road and a place may be used
 *   more than once, `to` may be `from`, a round trip, and however many ways lead
 *   there, all are weighed. A place in `via` twice, or one that is `from` or
 *   `to`, is refused, and so is one no road leads to.
 * - `road-length`: the length of the one road labelled "?" of the route
 *   `through`, or the highlighted one, when the route is `total` long, a
 *   number.
 *
 * Places are named by their ids. A road of the route with no length, a
 * second "?", lengths in two units, a road with an arrow and a sea map are
 * refused. route-length and road-length read the roads of the route and the
 * route; shortest-length reads every road. The solver takes no givens.
 */
export type MapQuestion =
  | { ask: "route-length"; through?: string[] }
  | { ask: "shortest-length"; from: string; to: string; via?: string[] }
  | { ask: "road-length"; through?: string[]; total: number };

const members = {
  "route-length": ["through"],
  "shortest-length": ["from", "to", "via"],
  "road-length": ["through", "total"],
} as const;

const mostWays = 12;
const mostCalls = 3;

const joins = (r: Road, a: string, b: string) =>
  (r.from === a && r.to === b) || (r.from === b && r.to === a);

/** roadsOf gives the index of the road between each two places of a route in turn, -1 for none. */
function roadsOf(scene: MapScene, route: readonly string[]): number[] {
  return route.slice(1).map((b, k) => scene.roads.findIndex((r) => joins(r, route[k]!, b)));
}

const lengthOfRoad = (r: Road) => (r.label === undefined ? undefined : lengthOf(r.label));

/** waysOf lists every way from one place to another along the roads, no place twice, as roads. */
function waysOf(scene: MapScene, from: string, to: string, most: number): number[][] {
  const out: number[][] = [];
  const walk = (at: string, seen: Set<string>, used: number[]) => {
    if (out.length > most) return;
    if (at === to) {
      out.push(used);
      return;
    }
    scene.roads.forEach((r, i) => {
      const next = r.from === at ? r.to : r.to === at ? r.from : undefined;
      if (next === undefined || seen.has(next)) return;
      walk(next, new Set([...seen, next]), [...used, i]);
    });
  };
  walk(from, new Set([from]), []);
  return out;
}

/** farFrom is the length of the shortest way from a place to each place that roads lead to from it. */
function farFrom(scene: MapScene, from: string): Map<string, number> {
  const far = new Map([[from, 0]]);
  for (let shorter = true; shorter; ) {
    shorter = false;
    for (const r of scene.roads)
      for (const [a, b] of [
        [r.from, r.to],
        [r.to, r.from],
      ] as const) {
        const way = (far.get(a) ?? Number.POSITIVE_INFINITY) + (lengthOfRoad(r)?.value ?? 0);
        if (way >= (far.get(b) ?? Number.POSITIVE_INFINITY)) continue;
        far.set(b, way);
        shorter = true;
      }
  }
  return far;
}

/** shortestWalk is the length of the shortest walk that calls at each place of via, in the best order. */
function shortestWalk(scene: MapScene, from: string, to: string, via: readonly string[]): number {
  const far = farFrom(scene, from);
  if (via.length === 0) return far.get(to)!;
  return Math.min(
    ...via.map(
      (first) =>
        far.get(first)! +
        shortestWalk(
          scene,
          first,
          to,
          via.filter((p) => p !== first),
        ),
    ),
  );
}

/** checkCalls checks the places a walk calls at, and that roads lead to each and to its end. */
function checkCalls(
  scene: MapScene,
  q: Record<string, unknown>,
  ids: Set<string>,
  problems: Problems,
): void {
  const { from, to } = q as { from: string; to: string };
  const via = list(q.via, "question.via", problems, 1, mostCalls);
  const far = farFrom(scene, from);
  via.forEach((id, k) => {
    const path = `question.via[${k}]`;
    if (typeof id !== "string" || !ids.has(id))
      problems.push(`${path}: must name a place by its id`);
    else if (via.indexOf(id) < k) problems.push(`${path}: names ${id} twice`);
    else if (id === from || id === to)
      problems.push(`${path}: the walk ${id === from ? "starts" : "ends"} at ${id} already`);
    else if (!far.has(id)) problems.push(`${path}: no way leads from ${from} to ${id}`);
  });
  if (!far.has(to)) problems.push(`question.to: no way leads from ${from} to ${to}`);
}

function checkRoads(
  scene: MapScene,
  roads: readonly number[],
  ask: string,
  asked: boolean,
  problems: Problems,
): void {
  const units = new Set<string>();
  let marks = 0;
  for (const i of roads) {
    const r = scene.roads[i]!;
    if (r.label === "?" && asked) {
      marks++;
      continue;
    }
    const l = lengthOfRoad(r);
    if (l) units.add(l.unit);
    else problems.push(`roads[${i}].label: ${ask} reads its length, as "25 m"`);
  }
  if (units.size > 1) problems.push(`roads: lengths in two units; give every road one`);
  if (asked && marks !== 1)
    problems.push(`roads: ${ask} asks the one road labelled "?" of the route, and ${marks} are`);
}

function routeOf(scene: MapScene, through: unknown, problems: Problems): string[] | undefined {
  if (through === undefined) {
    if (scene.route === undefined)
      problems.push("question.through: the scene highlights no route; name its places in order");
    return scene.route;
  }
  const before = problems.length;
  const ids = new Set(scene.places.map((p) => p.id));
  const route = list(through, "question.through", problems, 2, 13);
  route.forEach((id, k) => {
    if (typeof id !== "string" || !ids.has(id))
      problems.push(`question.through[${k}]: must name a place by its id`);
  });
  return problems.length > before ? undefined : (route as string[]);
}

function check(question: unknown, givens: unknown, scene: MapScene | undefined): string[] {
  const problems: Problems = [];
  noGivens(givens, problems);
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  if (!scene) {
    sceneless(ask, "a scene of map, the places and their roads", problems);
    return problems;
  }
  if (scene.sea === true) problems.push("sea: the questions of lengths read roads on land");
  scene.roads.forEach((r, i) => {
    if (r.arrow === true) problems.push(`roads[${i}].arrow: a road of lengths goes both ways`);
  });
  if (ask === "shortest-length") {
    const ids = new Set(scene.places.map((p) => p.id));
    for (const end of ["from", "to"] as const)
      if (typeof q[end] !== "string" || !ids.has(q[end] as string))
        problems.push(`question.${end}: must name a place by its id`);
    if (problems.length > 0) return problems;
    if (q.via !== undefined) checkCalls(scene, q, ids, problems);
    else if (q.from === q.to)
      problems.push("question.to: is the place from; a way joins two places");
    checkRoads(
      scene,
      scene.roads.map((_, i) => i),
      ask,
      false,
      problems,
    );
    if (q.via !== undefined) return problems;
    const ways = waysOf(scene, q.from as string, q.to as string, mostWays);
    if (ways.length === 0) problems.push(`question.to: no way leads from ${q.from} to ${q.to}`);
    if (ways.length > mostWays)
      problems.push(`roads: more than ${mostWays} ways lead from ${q.from} to ${q.to}`);
    return problems;
  }
  if (ask === "road-length") int(q.total, "question.total", problems, 1, largestNumber);
  const route = routeOf(scene, q.through, problems);
  if (!route || problems.length > 0) return problems;
  const roads = roadsOf(scene, route);
  roads.forEach((r, k) => {
    if (r < 0)
      problems.push(
        `${q.through === undefined ? "route" : "question.through"}[${k + 1}]: no road joins ${route[k]} and ${route[k + 1]}`,
      );
  });
  if (problems.length > 0) return problems;
  checkRoads(scene, roads, ask, ask === "road-length", problems);
  if (ask === "route-length" || problems.length > 0) return problems;
  const rest = (q.total as number) - known(scene, roads);
  if (rest < 1) problems.push(`question.total: leaves ${rest} for the road "?"; it is at least 1`);
  return problems;
}

/** known adds the lengths of the roads that have one. */
function known(scene: MapScene, roads: readonly number[]): number {
  return roads.reduce((m, i) => m + (lengthOfRoad(scene.roads[i]!)?.value ?? 0), 0);
}

/** The facts of a map of lengths: each road, and the highlighted route. */
function facts(scene: MapScene): string[] {
  return [...scene.roads.map((_, i) => `roads[${i}]`), ...(scene.route ? ["route"] : [])];
}

function solve(scene: MapScene | undefined, question: MapQuestion): Proof {
  if (!scene) return noScene;
  if (question.ask === "shortest-length") {
    const { from, to, via } = question;
    const best = via
      ? shortestWalk(scene, from, to, via)
      : Math.min(...waysOf(scene, from, to, mostWays).map((w) => known(scene, w)));
    return solved(
      { number: best },
      scene.roads.map((_, i) => `roads[${i}]`),
    );
  }
  const route = question.through ?? scene.route!;
  const roads = roadsOf(scene, route);
  const reads = [
    ...roads.map((i) => `roads[${i}]`),
    ...(question.through === undefined ? ["route"] : []),
  ];
  const sum = known(scene, roads);
  return solved({ number: question.ask === "road-length" ? question.total - sum : sum }, reads);
}

/** mapSolver adds the lengths of the roads of a map: the questions of MapQuestion. */
export const mapSolver: Solver<MapScene, MapQuestion, Record<string, never>> = {
  name: "map",
  kinds: ["map"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
