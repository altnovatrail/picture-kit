import { graphOf, hasGoal, type Piece, type RoomsScene, roomAt } from "../kinds/rooms.ts";
import type { Problems } from "../read.ts";
import { noScene, type Offered, type Proof, type Solver, solved, unsolved } from "./proof.ts";
import { askOf, noGivens, sceneless } from "./question.ts";

/**
 * The questions of a floor plan of rooms and doors. A room is named by its
 * label or its index among the rooms; the outside, by "outside". A closed
 * door stays shut: no piece and no walk passes through it.
 *
 * Of the pieces, a move sliding one piece through an open door into an
 * empty room:
 *
 * - `fewest-moves`: the fewest moves that bring every piece to its place in
 *   the goal, a number; no answer when no moves do.
 * - `goal-reachable`: whether some moves bring every piece to its place in
 *   the goal, a truth.
 *
 * Of the doors, a walk passing from room to room through open doors, and
 * through the outside where doors lead out:
 *
 * - `walk-ends`: where a walk from `from` that passes through every open
 *   door exactly once ends, a text, the room's label or "outside"; no
 *   answer when there is no such walk.
 * - `walk-possible`: whether a walk passes through every open door exactly
 *   once — from `from`, or from anywhere when it is not given —, a truth.
 * - `count-odd`: how many rooms have an odd number of open doors, a number.
 * - `reach`: how many rooms other than `from` a walk from `from` reaches, a
 *   number.
 * - `fewest-close`: the fewest open doors to close so that no walk leads
 *   from `from` to `to`, a number.
 *
 * Of the guards, a guard watching its own room and each room joined to it
 * by an open door:
 *
 * - `unwatched`: how many rooms no guard watches, a number.
 * - `fewest-guards`: the fewest guards that, standing in some of the rooms,
 *   watch every room, a number.
 *
 * The bounds of the search: the arrangements of the pieces, breadth first,
 * stop at 200 000; a walk through every door is told by how many open doors
 * each place has and whether the doors join up, as Euler showed; the doors
 * to close are counted by the most walks that share no door, at most 24;
 * the guards, by every set of up to 12 rooms, at most 4096.
 */
export type RoomsQuestion =
  | { ask: "fewest-moves" | "goal-reachable" | "count-odd" | "unwatched" | "fewest-guards" }
  | { ask: "walk-ends" | "reach"; from: Ref }
  | { ask: "walk-possible"; from?: Ref }
  | { ask: "fewest-close"; from: Ref; to: Ref };

/** A room's label or index, or "outside". */
type Ref = string | number;

const members = {
  "fewest-moves": [],
  "goal-reachable": [],
  "walk-ends": ["from"],
  "walk-possible": ["from"],
  "count-odd": [],
  reach: ["from"],
  "fewest-close": ["from", "to"],
  unwatched: [],
  "fewest-guards": [],
} as const;
type Ask = keyof typeof members;

/** The most arrangements of the pieces the search looks at. */
export const mostStates = 200_000;

const ofPieces: readonly Ask[] = ["fewest-moves", "goal-reachable"];
const ofDoors: readonly Ask[] = [
  "walk-ends",
  "walk-possible",
  "count-odd",
  "reach",
  "fewest-close",
];

/** placeOf finds a room by its label or index, the outside by "outside", as an index of the graph. */
function placeOf(s: RoomsScene, ref: unknown): number {
  if (ref === "outside") return s.rooms.length;
  return typeof ref === "string" || typeof ref === "number" ? roomAt(s.rooms, ref) : -1;
}

function sayPlace(s: RoomsScene, i: number): string {
  return i === s.rooms.length ? "outside" : s.rooms[i]!.label;
}

// --- the check --------------------------------------------------------------------------------

function checkPlace(s: RoomsScene, ref: unknown, path: string, problems: Problems): void {
  if (placeOf(s, ref) < 0)
    problems.push(`${path}: must be the label or the index of a room, or "outside"`);
}

function check(
  question: unknown,
  givens: unknown,
  scene: RoomsScene | undefined,
  _offered?: Offered,
): string[] {
  const problems: Problems = [];
  noGivens(givens, problems);
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  if (scene === undefined) {
    sceneless(ask, "a scene of rooms", problems);
    return problems;
  }
  if (ofPieces.includes(ask) && !hasGoal(scene))
    problems.push(`rooms: ${ask} reads the goal of the pieces, and the plan shows none`);
  const open = graphOf(scene).doors.filter((d) => !d.closed);
  if (ofDoors.includes(ask) && open.length === 0)
    problems.push(`doors: ${ask} reads the open doors, and the plan has none`);
  if (ask === "unwatched" && !scene.rooms.some((room) => room.guard))
    problems.push("rooms: unwatched reads the guards, and no room holds one");
  const needs: readonly string[] = members[ask];
  if (needs.includes("from") && (q.from !== undefined || ask !== "walk-possible"))
    checkPlace(scene, q.from, "question.from", problems);
  if (ask === "fewest-close") {
    checkPlace(scene, q.to, "question.to", problems);
    if (placeOf(scene, q.to) >= 0 && placeOf(scene, q.to) === placeOf(scene, q.from))
      problems.push("question.to: must be another place than question.from");
  }
  return problems;
}

// --- the pieces ---------------------------------------------------------------------------------

function keyOf(state: readonly (Piece | undefined)[]): string {
  return state.map((p) => (p === undefined ? "-" : `${typeof p}:${p}`)).join("|");
}

/**
 * movesTo finds the fewest moves to the goal, breadth first: undefined when
 * no moves reach it, "capped" when the search met its bound first.
 */
export function movesTo(s: RoomsScene): number | undefined | "capped" {
  const ways = graphOf(s)
    .doors.filter((d) => !d.closed && d.b < s.rooms.length)
    .map((d) => [d.a, d.b] as const);
  const start = s.rooms.map((room) => room.piece);
  const goal = keyOf(s.rooms.map((room) => room.goal));
  const seen = new Set([keyOf(start)]);
  let level = [start];
  for (let moves = 0; level.length > 0; moves++) {
    if (level.some((state) => keyOf(state) === goal)) return moves;
    const next: (Piece | undefined)[][] = [];
    for (const state of level)
      for (const [a, b] of ways) {
        const [from, to] = state[a] === undefined ? [b, a] : [a, b];
        if (state[from] === undefined || state[to] !== undefined) continue;
        const moved = [...state];
        moved[to] = moved[from];
        moved[from] = undefined;
        const key = keyOf(moved);
        if (seen.has(key)) continue;
        if (seen.size >= mostStates) return "capped";
        seen.add(key);
        next.push(moved);
      }
    level = next;
  }
  return undefined;
}

// --- the doors ----------------------------------------------------------------------------------

type Open = { nodes: number; doors: { a: number; b: number }[] };

function openOf(s: RoomsScene): Open {
  const g = graphOf(s);
  return { nodes: g.nodes, doors: g.doors.filter((d) => !d.closed) };
}

/** reachedFrom lists the places a walk from one place reaches through open doors, itself among them. */
function reachedFrom(o: Open, from: number): Set<number> {
  const seen = new Set([from]);
  const todo = [from];
  while (todo.length > 0) {
    const at = todo.pop()!;
    for (const d of o.doors) {
      const other = d.a === at ? d.b : d.b === at ? d.a : -1;
      if (other >= 0 && !seen.has(other)) {
        seen.add(other);
        todo.push(other);
      }
    }
  }
  return seen;
}

function degreesOf(o: Open): number[] {
  const degrees = Array.from({ length: o.nodes }, () => 0);
  for (const d of o.doors) {
    degrees[d.a]!++;
    degrees[d.b]!++;
  }
  return degrees;
}

/**
 * walkEnd is where a walk from a place through every open door once ends,
 * or undefined when there is none: the doors must join up, and either every
 * place has an even number of them — the walk ends where it began — or two
 * have an odd number, the walk beginning at one and ending at the other.
 */
export function walkEnd(o: Open, from: number): number | undefined {
  const degrees = degreesOf(o);
  if (degrees[from] === 0) return undefined;
  const reached = reachedFrom(o, from);
  if (degrees.some((d, i) => d > 0 && !reached.has(i))) return undefined;
  const odd = degrees.flatMap((d, i) => (d % 2 === 1 ? [i] : []));
  if (odd.length === 0) return from;
  if (odd.length === 2 && odd.includes(from)) return odd.find((i) => i !== from);
  return undefined;
}

/** fewestToClose counts the fewest doors whose closing parts two places: the most walks between them that share no door. */
export function fewestToClose(o: Open, from: number, to: number): number {
  const cap = Array.from({ length: o.nodes }, () => Array.from({ length: o.nodes }, () => 0));
  for (const d of o.doors) {
    cap[d.a]![d.b]!++;
    cap[d.b]![d.a]!++;
  }
  let flow = 0;
  for (;;) {
    const back = Array.from({ length: o.nodes }, () => -1);
    back[from] = from;
    const todo = [from];
    while (todo.length > 0 && back[to] === -1) {
      const at = todo.shift()!;
      for (let next = 0; next < o.nodes; next++)
        if (back[next] === -1 && cap[at]![next]! > 0) {
          back[next] = at;
          todo.push(next);
        }
    }
    if (back[to] === -1) return flow;
    for (let at = to; at !== from; at = back[at]!) {
      cap[back[at]!]![at]!--;
      cap[at]![back[at]!]!++;
    }
    flow++;
  }
}

// --- the guards ---------------------------------------------------------------------------------

/** watchedBy lists the rooms that guards in the given rooms watch. */
function watchedBy(s: RoomsScene, guards: readonly number[]): Set<number> {
  const o = openOf(s);
  const out = new Set(guards);
  for (const d of o.doors) {
    if (d.b >= s.rooms.length) continue;
    if (guards.includes(d.a)) out.add(d.b);
    if (guards.includes(d.b)) out.add(d.a);
  }
  return out;
}

/** fewestGuards tries every set of rooms, the smallest first. */
export function fewestGuards(s: RoomsScene): number {
  const count = s.rooms.length;
  let best = count;
  for (let mask = 1; mask < 1 << count; mask++) {
    const set = s.rooms.flatMap((_, i) => ((mask >> i) & 1 ? [i] : []));
    if (set.length < best && watchedBy(s, set).size === count) best = set.length;
  }
  return best;
}

// --- the answers --------------------------------------------------------------------------------

function readsOf(s: RoomsScene, ask: Ask): string[] {
  const rooms = s.rooms.flatMap((room, i) => [
    `rooms[${i}].at`,
    ...(ofPieces.includes(ask) && room.piece !== undefined ? [`rooms[${i}].piece`] : []),
    ...(ofPieces.includes(ask) && room.goal !== undefined ? [`rooms[${i}].goal`] : []),
    ...(ask === "unwatched" && room.guard ? [`rooms[${i}].guard`] : []),
  ]);
  return [...rooms, ...(s.doors ?? []).map((_, k) => `doors[${k}]`)];
}

function solve(
  scene: RoomsScene | undefined,
  question: RoomsQuestion,
  _givens: Record<string, never>,
  _offered?: Offered,
): Proof {
  if (scene === undefined) return noScene;
  const q = question;
  const reads = readsOf(scene, q.ask);
  const o = openOf(scene);
  switch (q.ask) {
    case "fewest-moves":
    case "goal-reachable": {
      const moves = movesTo(scene);
      if (moves === "capped")
        return unsolved(`the search met its bound of ${mostStates} arrangements`, reads);
      if (q.ask === "goal-reachable") return solved({ truth: moves !== undefined }, reads);
      if (moves === undefined) return unsolved("no moves bring the pieces to the goal", reads);
      return solved({ number: moves }, reads);
    }
    case "walk-ends": {
      const end = walkEnd(o, placeOf(scene, q.from));
      if (end === undefined)
        return unsolved("no walk from there passes through every open door exactly once", reads);
      return solved({ text: sayPlace(scene, end) }, reads);
    }
    case "walk-possible": {
      const from = q.from === undefined ? undefined : placeOf(scene, q.from);
      const starts = from === undefined ? Array.from({ length: o.nodes }, (_, i) => i) : [from];
      return solved({ truth: starts.some((i) => walkEnd(o, i) !== undefined) }, reads);
    }
    case "count-odd":
      return solved(
        { number: degreesOf(o).filter((d, i) => i < scene.rooms.length && d % 2 === 1).length },
        reads,
      );
    case "reach": {
      const from = placeOf(scene, q.from);
      const reached = [...reachedFrom(o, from)].filter((i) => i !== from && i < scene.rooms.length);
      return solved({ number: reached.length }, reads);
    }
    case "fewest-close":
      return solved(
        { number: fewestToClose(o, placeOf(scene, q.from), placeOf(scene, q.to)) },
        reads,
      );
    case "unwatched": {
      const guards = scene.rooms.flatMap((room, i) => (room.guard ? [i] : []));
      return solved({ number: scene.rooms.length - watchedBy(scene, guards).size }, reads);
    }
    case "fewest-guards":
      return solved({ number: fewestGuards(scene) }, reads);
  }
}

/**
 * The facts of a plan are every room's place, its piece, its goal and its
 * guard, and every door: a question of the doors reads no piece and no guard.
 */
function facts(scene: RoomsScene): string[] {
  return [
    ...scene.rooms.flatMap((room, i) => [
      `rooms[${i}].at`,
      ...(room.piece === undefined ? [] : [`rooms[${i}].piece`]),
      ...(room.goal === undefined ? [] : [`rooms[${i}].goal`]),
      ...(room.guard ? [`rooms[${i}].guard`] : []),
    ]),
    ...(scene.doors ?? []).map((_, k) => `doors[${k}]`),
  ];
}

/** roomsSolver answers the questions of RoomsQuestion about floor plans. */
export const roomsSolver: Solver<RoomsScene, RoomsQuestion, Record<string, never>> = {
  name: "rooms",
  kinds: ["rooms"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
