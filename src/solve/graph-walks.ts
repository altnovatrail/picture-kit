// Walks along the lines of a graph that come to no point twice: one over every point, drawn or of
// numbers a rule joins, and the short ones that trips counts.

import { type GraphScene, nodeNames } from "../kinds/graph.ts";
import type { LineScene } from "../kinds/line.ts";
import type { RoundScene } from "../kinds/round.ts";
import { int, isObj, type Obj, oneOf, only, type Problems, wholeOf } from "../read.ts";
import type { Thing } from "../things.ts";
import { linesOnce, masksOf, type NodeRef, netOf, nodeOf, nodeRef, readsOf } from "./graph-net.ts";
import { type JoinRule, joinedBy, type RuleGivens, ruledNumbers } from "./graph-rule.ts";
import { ones, placesIn } from "./masks.ts";
import { type Proof, solved, unsolved, type Value } from "./proof.ts";
import { flagOf, noGivens, sceneless } from "./question.ts";
import { checkPlainRing, ringFacts } from "./ring.ts";

/** What visit-all asks; GraphQuestion says each. */
export type WalkQuestion =
  | {
      ask: "visit-all";
      want: "can" | "most";
      from?: NodeRef;
      to?: NodeRef;
      closed?: boolean;
    }
  | { ask: "visit-all"; want: "ends"; from?: NodeRef }
  | { ask: "visit-all"; want: "at" };

/** The scenes visit-all reads: a graph, a row of cards, or a ring of cards. */
export type WalkScene = GraphScene | LineScene | RoundScene;

const takes = {
  can: ["from", "to", "closed"],
  most: ["from", "to", "closed"],
  ends: ["from"],
  at: [],
};
type Want = keyof typeof takes;
const wants = Object.keys(takes) as Want[];
/** The fewest points, and the most numbers, a walk goes over. */
const fewest = 4;
const mostNumbers = 18;
/** How many pairs of ends are named, at the least, where walks end in different places. */
const candidatesMost = 10;

// --- the check --------------------------------------------------------------------------------

const bare = ["labels", "gaps", "lengths", "total", "jumps", "unseen"] as const;

/** placed are the things at the places of a row or a ring, in order; nothing at a place the ring does not list. */
const placed = (scene: LineScene | RoundScene): { thing: Thing | undefined; path: string }[] => {
  if (scene.kind === "line")
    return scene.things!.map((thing, i) => ({ thing, path: `things[${i}]` }));
  const places = scene.places ?? [];
  return Array.from({ length: scene.count }, (_, k) => {
    const i = places.findIndex((p) => p.at === k + 1);
    return i < 0
      ? { thing: undefined, path: "places" }
      : { thing: places[i]!.thing, path: `places[${i}].thing` };
  });
};

/** heldBy is what a place holds: the number of its card, "?", or nothing; "other" for what is none of them. */
function heldBy(thing: Thing | undefined): number | "?" | "other" | undefined {
  if (thing === undefined) return undefined;
  if (typeof thing === "string") return "other";
  if ("ask" in thing) return "?";
  if ("empty" in thing) return undefined;
  const held = "card" in thing ? wholeOf(thing.card) : undefined;
  return held === undefined || held < 1 ? "other" : held;
}

/** checkShown reads the cards of a row or a ring: a number on each, once, or "?" or nothing where a place may be open. */
function checkShown(
  scene: LineScene | RoundScene,
  open: boolean,
  problems: Problems,
): (number | "?" | undefined)[] {
  const before = problems.length;
  if (scene.kind === "round") checkPlainRing(scene, "visit-all", problems);
  else if (scene.style !== "row")
    problems.push(`style: visit-all reads the cards of a row, style row, not ${scene.style}`);
  else
    for (const member of bare)
      if (scene[member] !== undefined)
        problems.push(`${member}: visit-all reads the cards alone; leave ${member} out`);
  if (problems.length > before) return [];
  const seen = new Set<unknown>();
  return placed(scene).map(({ thing, path }) => {
    const held = heldBy(thing);
    if (held === "other" || (!open && typeof held !== "number"))
      problems.push(
        `${path}: must be a card with a whole number from 1 to 10000, as {"card": "7"}${open ? ', "?" or an empty place' : ""}`,
      );
    else if (typeof held === "number" && seen.has(held))
      problems.push(`${path}: the number ${held} is on another card too`);
    seen.add(held);
    return held === "other" ? undefined : held;
  });
}

/** cardsOf reads the numbers on the cards of a row, every one a number. */
function cardsOf(scene: LineScene, problems: Problems): number[] {
  const cards = checkShown(scene, false, problems).filter((v) => typeof v === "number");
  if (problems.length === 0 && cards.length < fewest)
    problems.push(`things: visit-all reads ${fewest} cards or more`);
  return cards;
}

/** checkPlaces reads the places that want at fills: as many as the numbers, some with their card, one "?". */
function checkPlaces(givens: Obj, scene: WalkScene | undefined, problems: Problems): void {
  if (!scene || scene.kind === "graph") {
    problems.push(
      'scene: visit-all with want at reads the places of a row of cards, a line of style row, or of a ring, a scene of round, one of them "?"',
    );
    return;
  }
  const shown = checkShown(scene, true, problems);
  const numbers = ruledNumbers(givens, undefined, fewest, mostNumbers, problems);
  if (problems.length > 0) return;
  const at = scene.kind === "line" ? "things" : "count";
  if (shown.length !== numbers.length)
    problems.push(
      `${at}: ${shown.length} places for ${numbers.length} numbers; each stands at a place of its own`,
    );
  const asked = shown.filter((v) => v === "?").length;
  const where = scene.kind === "line" ? "things" : "places";
  if (asked !== 1) problems.push(`${where}: one place shows "?", and here ${asked} do`);
  const cards = shown.filter((v) => typeof v === "number");
  if (cards.length === 0)
    problems.push(`${where}: some places hold their number card, and none does`);
  for (const v of cards)
    if (!numbers.includes(v)) problems.push(`${where}: the card ${v} is none of the numbers`);
}

/** checkEnds reads where a walk starts and ends, each a point by find, the two different. */
function checkEnds(
  q: Obj,
  find: (ref: unknown, path: string) => number | undefined,
  problems: Problems,
): void {
  const [from, to] = (["from", "to"] as const).map((m) =>
    q[m] === undefined ? undefined : find(q[m], `question.${m}`),
  );
  if (from !== undefined && from === to)
    problems.push("question.to: a walk leads from one point to another");
}

/** checkWalk checks a question visit-all; the edges of a graph, if it has one, graph has checked. */
export function checkWalk(
  q: Obj,
  givens: unknown,
  scene: WalkScene | undefined,
  problems: Problems,
): void {
  const want = oneOf(q.want, wants, "question.want", problems);
  if (problems.length > 0) return;
  only(q, ["ask", "want", ...takes[want]], "question", problems, `visit-all with want ${want}`);
  flagOf(q.closed, "question.closed", problems);
  if (q.closed === true && (q.from !== undefined || q.to !== undefined))
    problems.push(
      "question.closed: a walk that closes starts and ends at no one point; leave from and to out",
    );
  if (scene?.kind === "graph" && want !== "at") {
    noGivens(givens, problems, "visit-all with a scene of a graph");
    if (scene.nodes.length < fewest)
      problems.push(`nodes: visit-all reads ${fewest} points or more`);
    if (want === "ends" && scene.labels === false)
      problems.push("labels: visit-all answers with the names of nodes; draw them");
    checkEnds(q, (ref, path) => nodeRef(ref, scene, path, problems), problems);
    return;
  }
  if (!isObj(givens)) {
    problems.push(
      'givens: must be an object with the rule that joins the numbers, as {"rule": {"differ": [3, 5]}}',
    );
    return;
  }
  const shown = scene !== undefined && want !== "at";
  only(
    givens,
    shown ? ["rule"] : ["from", "to", "numbers", "rule"],
    "givens",
    problems,
    shown ? "the givens of visit-all with the numbers on cards" : "the givens of visit-all",
  );
  if (problems.length > 0) return;
  if (want === "at") {
    checkPlaces(givens, scene, problems);
    return;
  }
  if (scene?.kind === "round")
    problems.push("scene.kind: a ring of cards is read by visit-all with want at alone");
  const cards = scene && problems.length === 0 ? cardsOf(scene as LineScene, problems) : undefined;
  if (problems.length > 0) return;
  const numbers = ruledNumbers(givens, cards, fewest, mostNumbers, problems);
  if (problems.length > 0) return;
  const find = (ref: unknown, path: string) => {
    if (numbers.includes(ref as number)) return numbers.indexOf(ref as number);
    problems.push(`${path}: must be one of the numbers`);
    return undefined;
  };
  checkEnds(q, find, problems);
}

// --- the walks --------------------------------------------------------------------------------

/** every is the set of all of so many points. */
const every = (count: number) => 2 ** count - 1;

/**
 * walked gives, for every set of points, those at which a walk that comes to each of its points
 * once, and to no other, can end; a walk starts at one of starts. Closed, each walk starts at the
 * first point of its set, which every closed walk may.
 */
function walked(near: readonly number[], starts: number, closed = false): Uint32Array {
  const ends = new Uint32Array(every(near.length) + 1);
  for (const s of placesIn(starts)) ends[1 << s] = 1 << s;
  for (let set = 1; set < ends.length; set++) {
    if (ends[set] === 0) continue;
    const open = ~set & (closed ? -(set & -set) : -1);
    for (const end of placesIn(ends[set]!))
      for (let next = near[end]! & open; next !== 0; next &= next - 1) {
        const point = next & -next;
        ends[set | point]! |= point;
      }
  }
  return ends;
}

/** most is how many points the longest walk comes to, 0 when none is as asked. */
function mostWalked(near: readonly number[], starts: number, last: number, closed: boolean) {
  let best = 0;
  walked(near, starts, closed).forEach((ends, set) => {
    if (ends === 0) return;
    const fits = closed ? near[31 - Math.clz32(set & -set)]! : last;
    if ((ends & fits) !== 0 && (!closed || ones(set) > 2)) best = Math.max(best, ones(set));
  });
  return best;
}

/** lies tells whether every point can lie in a row, or a ring, of places, near ones side by side; held[i] is the point whose place is the i-th. */
function lies(near: readonly number[], held: readonly (number | undefined)[], closed: boolean) {
  const fixed = held.reduce<number>((set, v) => (v === undefined ? set : set | (1 << v)), 0);
  const all = every(near.length);
  const fits = held.map((v) => (v === undefined ? all & ~fixed : 1 << v));
  const ends = new Uint32Array(all + 1);
  for (const s of placesIn(fits[0]!)) ends[1 << s] = 1 << s;
  for (let set = 1; set < all; set++) {
    if (ends[set] === 0) continue;
    const open = fits[ones(set)]! & ~set;
    for (const end of placesIn(ends[set]!))
      for (let next = near[end]! & open; next !== 0; next &= next - 1)
        ends[set | (next & -next)]! |= next & -next;
  }
  // A ring begins at a place that holds its card, so that its last point closes to that one.
  return (ends[all]! & (closed ? near[held[0]!]! : all)) !== 0;
}

/** atPlace answers what stands at the "?" of a row or a ring. */
function atPlace(scene: LineScene | RoundScene, numbers: number[], near: number[]): Proof {
  const reads =
    scene.kind === "line" ? scene.things!.map((_, i) => `things[${i}]`) : ringFacts(scene);
  const shown = placed(scene).map(({ thing }) => heldBy(thing));
  const closed = scene.kind === "round";
  const first = closed ? shown.findIndex((v) => typeof v === "number") : 0;
  const turned = [...shown.slice(first), ...shown.slice(0, first)];
  const held = turned.map((v) => (typeof v === "number" ? numbers.indexOf(v) : undefined));
  const at = turned.indexOf("?");
  const values = numbers
    .filter((_, i) => !held.includes(i) && lies(near, held.with(at, i), closed))
    .map((number): Value => ({ number }));
  if (values.length === 1) return solved(values[0]!, reads);
  return unsolved(
    values.length === 0 ? "the numbers cannot be laid so" : 'more than one number fits the "?"',
    reads,
    values,
  );
}

/** Points are what a walk goes over: the lines at each, and its name. */
type Points = { near: number[]; names: string[]; reads: string[] };

function endsProof({ near, names, reads }: Points, from: number | undefined): Proof {
  const all = every(near.length);
  const endsFrom = (starts: number) => placesIn(walked(near, starts)[all]!);
  if (from !== undefined) {
    const last = endsFrom(1 << from).map((i): Value => ({ text: names[i]! }));
    if (last.length === 1) return solved(last[0]!, reads);
    return last.length === 0
      ? unsolved(`no walk from ${names[from]} comes to every point`, reads)
      : unsolved(
          `the walks from ${names[from]} over every point end at different points`,
          reads,
          last,
        );
  }
  const open = endsFrom(all);
  if (open.length === 0) return unsolved("no walk comes to every point", reads);
  const both = (i: number, j: number): Value => ({ text: `${names[i]} and ${names[j]}` });
  // A walk has two ends, so that two points alone are the ends of every one.
  if (open.length === 2) return solved(both(open[0]!, open[1]!), reads);
  // Two pairs leave it open; more of them than a task offers need no name.
  const pairs: Value[] = [];
  for (const i of open) {
    if (pairs.length >= candidatesMost) break;
    pairs.push(...endsFrom(1 << i).flatMap((j) => (i < j ? [both(i, j)] : [])));
  }
  return unsolved("the walks over every point have different ends", reads, pairs);
}

/** solveWalk answers a question checkWalk passed. */
export function solveWalk(
  q: WalkQuestion,
  givens: RuleGivens,
  scene: WalkScene | undefined,
): Proof {
  if (scene && scene.kind !== "graph" && q.want === "at") {
    const numbers = ruledNumbers(givens as Obj, undefined, fewest, mostNumbers, []);
    return atPlace(scene, numbers, joinedBy(numbers, givens.rule!));
  }
  let points: Points;
  let find = (ref: NodeRef) => nodeOf(scene as GraphScene, ref);
  if (scene?.kind === "graph")
    points = { near: masksOf(netOf(scene)), names: nodeNames(scene), reads: readsOf(scene) };
  else {
    const cards = scene ? cardsOf(scene as LineScene, []) : undefined;
    const numbers = ruledNumbers(givens as Obj, cards, fewest, mostNumbers, []);
    points = {
      near: joinedBy(numbers, givens.rule as JoinRule),
      names: numbers.map(String),
      reads: (cards ?? []).map((_, i) => `things[${i}]`),
    };
    find = (ref) => numbers.indexOf(ref as number);
  }
  const { near, reads } = points;
  const [from, to] = (["from", "to"] as const).map((m) => {
    const ref = (q as Obj)[m] as NodeRef | undefined;
    return ref === undefined ? undefined : find(ref);
  });
  if (q.want === "ends") return endsProof(points, from);
  const closed = "closed" in q && q.closed === true;
  const all = every(near.length);
  const most = mostWalked(
    near,
    from === undefined ? all : 1 << from,
    to === undefined ? all : 1 << to,
    closed,
  );
  if (q.want === "can") return solved({ truth: most === near.length }, reads);
  if (most === 0) return unsolved(closed ? "no walk closes" : "no walk leads there", reads);
  return solved({ number: most }, reads);
}

// --- the trips --------------------------------------------------------------------------------

/** How many trips go along two roads, or three, and come to no point twice; GraphQuestion says more. */
export type TripsQuestion = { ask: "trips"; roads: 2 | 3 };

/** checkTrips checks a question trips, whose edges graph has checked. */
export function checkTrips(
  q: Obj,
  givens: unknown,
  scene: GraphScene | undefined,
  problems: Problems,
): void {
  noGivens(givens, problems, "trips");
  int(q.roads, "question.roads", problems, 2, 3);
  if (!scene) sceneless("trips", "a scene of a graph", problems);
  else linesOnce(scene, "trips", problems);
}

/** solveTrips goes along the roads from every point, and counts each trip from its two ends. */
export function solveTrips(q: TripsQuestion, scene: GraphScene): Proof {
  const near = masksOf(netOf(scene));
  const go = (at: number, seen: number, left: number): number =>
    left === 0
      ? 1
      : placesIn(near[at]! & ~seen).reduce((sum, j) => sum + go(j, seen | (1 << j), left - 1), 0);
  const both = near.reduce((sum, _, i) => sum + go(i, 1 << i, q.roads), 0);
  return solved({ number: both / 2 }, readsOf(scene));
}
