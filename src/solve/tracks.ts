import {
  type Car,
  carToken,
  goalOf,
  mergeOrder,
  mover,
  styleOf,
  type TracksScene,
  type Yard,
  yardOf,
} from "../kinds/tracks.ts";
import type { Problems } from "../read.ts";
import { wordOf } from "../things.ts";
import { noScene, type Proof, type Solver, solved, unsolved, type Value } from "./proof.ts";
import { askOf, noGivens, sceneless } from "./question.ts";

/**
 * The questions of tracks.
 *
 * Of a railway yard with a goal, a move as the kind says:
 *
 * - `fewest-moves`: the fewest moves that bring the yard to the goal, a number.
 * - `can-reach`: whether some moves bring it there, a truth.
 *
 * Both search the positions of the yard breadth first, one move away, then two and so on, at
 * most 200 000 positions; a yard with more has no proof.
 *
 * Of queues, a car named by its number, as "3", or by its object, as "transport.bus", and
 * answered the same way, a number as a text and an object as a thing:
 *
 * - `order-out`: the order the cars leave in, a text of the cars one after another, "3, 1, 2", an
 *   object by its word.
 * - `kth-out`: the car that leaves `at`-th, counting from 1.
 * - `after`: the car that leaves right after the car `of`.
 * - `place-of`: at which place the car `of` leaves, counting from 1, a number.
 */
export type TracksQuestion =
  | { ask: "fewest-moves" | "can-reach" | "order-out" }
  | { ask: "kth-out"; at: number }
  | { ask: "after" | "place-of"; of: string | number };

const members = {
  "fewest-moves": [],
  "can-reach": [],
  "order-out": [],
  "kth-out": ["at"],
  after: ["of"],
  "place-of": ["of"],
} as const;
type Ask = keyof typeof members;

const ofRail: readonly Ask[] = ["fewest-moves", "can-reach"];

/** The most positions of a yard the search goes over. */
const positionBound = 200_000;

/** order lists the cars as they leave. */
function order(s: TracksScene): Car[] {
  return mergeOrder(s).map(([l, k]) => s.lanes![l]!.items[k]!);
}

function carRef(value: unknown, s: TracksScene, problems: Problems): number | undefined {
  const cars = order(s).map((c) => carToken(c));
  const token = typeof value === "number" ? String(value) : value;
  if (typeof token !== "string" || !cars.includes(token)) {
    problems.push(
      `question.of: must name a car of the lanes by its number or object: ${cars.join(", ")}`,
    );
    return undefined;
  }
  return cars.indexOf(token);
}

function check(question: unknown, givens: unknown, scene: TracksScene | undefined): string[] {
  const problems: Problems = [];
  noGivens(givens, problems);
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  if (!scene) {
    sceneless(ask, "tracks", problems);
    return problems;
  }
  const s = scene;
  if (ofRail.includes(ask)) {
    if (styleOf(s) !== "rail")
      problems.push(`question.ask: ${ask} asks of a railway yard, and the scene shows queues`);
    else if (!s.goal)
      problems.push(`question.ask: ${ask} brings the yard to its goal, and it has none`);
    return problems;
  }
  if (styleOf(s) !== "queues") {
    problems.push(`question.ask: ${ask} asks of queues, and the scene shows a railway yard`);
    return problems;
  }
  const total = order(s).length;
  if (ask === "kth-out") {
    const at = q.at;
    if (typeof at !== "number" || !Number.isInteger(at) || at < 1 || at > total)
      problems.push(`question.at: must be a place from 1 to ${total}`);
  }
  if (ask === "after" || ask === "place-of") {
    const i = carRef(q.of, s, problems);
    if (ask === "after" && i === total - 1)
      problems.push("question.of: leaves last, and no car comes after it");
  }
  return problems;
}

/** search counts the fewest moves to the goal: undefined past the bound, Infinity for none. */
function search(s: TracksScene): number | undefined {
  const key = (y: Yard) => y.map((xs) => xs.join(",")).join("|");
  const start = yardOf(s);
  const [moves, met] = [mover(s), goalOf(s)];
  if (met(start)) return 0;
  const seen = new Set([key(start)]);
  let layer = [start];
  for (let count = 1; layer.length > 0; count++) {
    const next: Yard[] = [];
    for (const yard of layer)
      for (const after of moves(yard)) {
        const k = key(after);
        if (seen.has(k)) continue;
        if (met(after)) return count;
        seen.add(k);
        if (seen.size > positionBound) return undefined;
        next.push(after);
      }
    layer = next;
  }
  return Number.POSITIVE_INFINITY;
}

function carValue(c: Car): Value {
  return typeof c === "string" ? { thing: c } : { text: c.car };
}

function solve(scene: TracksScene | undefined, question: TracksQuestion): Proof {
  if (!scene) return noScene;
  const s = scene;
  if (question.ask === "fewest-moves" || question.ask === "can-reach") {
    const reads = ["tracks", "goal"];
    const moves = search(s);
    if (moves === undefined)
      return unsolved(`the search goes over ${positionBound} positions of the yard`, reads);
    if (question.ask === "can-reach")
      return solved({ truth: moves < Number.POSITIVE_INFINITY }, reads);
    if (moves === Number.POSITIVE_INFINITY)
      return unsolved("no moves bring the yard to the goal", reads);
    return solved({ number: moves }, reads);
  }
  const reads = ["lanes", ...(s.takes ? ["takes"] : []), ...(s.rule ? ["rule"] : [])];
  const cars = order(s);
  switch (question.ask) {
    case "order-out":
      return solved(
        { text: cars.map((c) => (typeof c === "string" ? wordOf(c) : c.car)).join(", ") },
        reads,
      );
    case "kth-out":
      return solved(carValue(cars[question.at - 1]!), reads);
    case "after":
      return solved(carValue(cars[carRef(question.of, s, [])! + 1]!), reads);
    case "place-of":
      return solved({ number: carRef(question.of, s, [])! + 1 }, reads);
  }
}

/**
 * The facts of tracks are each track's room, where it lies and each vehicle on it, the goal, and
 * each car of the lanes, how many each lane lets out and the rule.
 */
function facts(s: TracksScene): string[] {
  const out: string[] = [];
  (s.tracks ?? []).forEach((t, i) => {
    out.push(`tracks[${i}].capacity`);
    if (t.siding) out.push(`tracks[${i}].siding`);
    if (t.loop) out.push(`tracks[${i}].loop`);
    t.items.forEach((_, j) => {
      out.push(`tracks[${i}].items[${j}]`);
    });
  });
  (s.goal ?? []).forEach((_, k) => {
    out.push(`goal[${k}]`);
  });
  (s.lanes ?? []).forEach((l, i) => {
    l.items.forEach((_, j) => {
      out.push(`lanes[${i}].items[${j}]`);
    });
  });
  if (s.takes) out.push("takes");
  if (s.rule) out.push("rule");
  return out;
}

/** tracksSolver answers the questions of TracksQuestion about a railway yard and queues. */
export const tracksSolver: Solver<TracksScene, TracksQuestion, Record<string, never>> = {
  name: "tracks",
  kinds: ["tracks"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
