// News that spreads by calls along lines, or by letters one way: how few calls, or rounds of calls
// at once, until everybody knows everything.

import type { GraphScene } from "../kinds/graph.ts";
import { int, isObj, list, type Obj, only, type Problems } from "../read.ts";
import { type NodeRef, netOf, nodeOf, nodeRef, readsOf } from "./graph-net.ts";
import { ones, placesIn } from "./masks.ts";
import { type Proof, solved } from "./proof.ts";
import { flagOf } from "./question.ts";

/** What fewest-calls asks; GraphQuestion says each. */
export type CallsQuestion = { ask: "fewest-calls"; "at-once"?: boolean; know?: boolean };

/** What the statement tells of calls. */
export type CallsGivens = {
  /** How many people there are, any two of whom can call each other, with no scene. */
  people?: number;
  /** They write letters, each read by the one it goes to alone. */
  letters?: boolean;
  /** The calls made, in order, each who calls and who is called; a person is a point's name, or a number from 1. */
  calls?: [NodeRef, NodeRef][];
};

const people = { least: 3, most: 6 };
const points = { least: 3, most: 7 };
const mostLines = 10;
const mostCalls = 30;

/** A line calls go along: both who stand at its ends learn, or with a letter b alone. */
type Line = { a: number; b: number; both: boolean };

/** linesOf are the people and the lines between them, of the scene or of the givens. */
function linesOf(scene: GraphScene | undefined, g: CallsGivens): { size: number; lines: Line[] } {
  if (scene) {
    const net = netOf(scene);
    const lines = net.edges.map(({ a, b, oneWay }) => ({ a, b, both: !oneWay }));
    return { size: net.size, lines };
  }
  const size = g.people!;
  const both = g.letters !== true;
  const all = Array.from({ length: size }, (_, i) => i);
  const lines = all.flatMap((a) =>
    all.flatMap((b) => (a < b || (!both && a !== b) ? [{ a, b, both }] : [])),
  );
  return { size, lines };
}

/** spread tells everybody at each end of a line what the other knows, all the lines at the same time. */
function spread(known: readonly number[], lines: readonly Line[]): number[] {
  const out = [...known];
  for (const { a, b, both } of lines) {
    const all = known[a]! | known[b]!;
    out[b] = all;
    if (both) out[a] = all;
  }
  return out;
}

const alone = (size: number) => Array.from({ length: size }, (_, i) => 1 << i);

/** reachAll tells whether calls along the lines can bring all the news to everybody. */
function reachAll(size: number, lines: readonly Line[]): boolean {
  let known = alone(size);
  for (let k = 0; k < size; k++) known = lines.reduce((now, l) => spread(now, [l]), known);
  return known.every((set) => ones(set) === size);
}

/** lineBetween finds the line a call goes along, from who calls to who is called. */
const lineBetween = (lines: readonly Line[], a: number, b: number): Line | undefined =>
  lines.find((l) => (l.a === a && l.b === b) || (l.both && l.a === b && l.b === a));

// --- the check --------------------------------------------------------------------------------

function checkCalls(
  g: Obj,
  scene: GraphScene | undefined,
  size: number,
  lines: Line[],
  problems: Problems,
): void {
  list(g.calls, "givens.calls", problems, 1, mostCalls).forEach((call, i) => {
    const path = `givens.calls[${i}]`;
    const before = problems.length;
    const ends = list(call, path, problems, 2, 2);
    if (problems.length > before) return;
    const [a, b] = ends.map((ref, k) =>
      scene
        ? nodeRef(ref, scene, `${path}[${k}]`, problems)
        : int(ref, `${path}[${k}]`, problems, 1, size) - 1,
    );
    if (problems.length > before) return;
    if (!lineBetween(lines, a!, b!))
      problems.push(
        `${path}: ${a === b ? "nobody calls themselves" : "no line leads from the one to the other"}`,
      );
  });
}

/** checkNews checks a question fewest-calls, whose edges graph has checked. */
export function checkNews(
  q: Obj,
  givens: unknown,
  scene: GraphScene | undefined,
  problems: Problems,
): void {
  flagOf(q["at-once"], "question.at-once", problems);
  flagOf(q.know, "question.know", problems);
  const g = givens === undefined ? {} : givens;
  if (!isObj(g)) {
    problems.push('givens: must be an object, as {"people": 5}');
    return;
  }
  const own = scene ? [] : ["people", "letters"];
  const of = scene ? "fewest-calls with a scene" : "fewest-calls";
  only(
    g,
    q.know === true ? [...own, "calls"] : own,
    "givens",
    problems,
    `the givens of ${of}${q.know === true ? "" : "; only know true takes calls"}`,
  );
  if (q.know === true && q["at-once"] === true)
    problems.push("question.at-once: with know the calls are made one after another, in order");
  if (scene) {
    const [count, edges] = [scene.nodes.length, (scene.edges ?? []).length];
    if (count < points.least || count > points.most)
      problems.push(
        `nodes: fewest-calls reads ${points.least} to ${points.most} points, not ${count}`,
      );
    if (edges > mostLines)
      problems.push(`edges: fewest-calls reads at most ${mostLines} lines, and there are ${edges}`);
  } else {
    int(g.people, "givens.people", problems, people.least, people.most);
    flagOf(g.letters, "givens.letters", problems);
  }
  if (problems.length > 0) return;
  const { size, lines } = linesOf(scene, g as CallsGivens);
  if (q.know === true) checkCalls(g, scene, size, lines, problems);
  else if (!reachAll(size, lines))
    problems.push("edges: no calls along them bring all the news to everybody");
}

// --- the search -------------------------------------------------------------------------------

/** roundsAt lists the sets of calls of different people at the same time that no other call can join. */
function roundsAt(lines: readonly Line[]): Line[][] {
  const out: Line[][] = [];
  const go = (from: number, busy: number, now: Line[]) => {
    const free = (l: Line) => ((1 << l.a) | (1 << l.b)) & ~busy;
    const open = lines.flatMap((l, i) => (ones(free(l)) === 2 ? [i] : []));
    if (open.length === 0) out.push(now);
    for (const i of open)
      if (i >= from) {
        const l = lines[i]!;
        go(i + 1, busy | (1 << l.a) | (1 << l.b), [...now, l]);
      }
  };
  go(0, 0, []);
  return out;
}

/** doublings is how often 1 must be doubled to come to so many. */
function doublings(count: number): number {
  let k = 0;
  while (2 ** k < count) k++;
  return k;
}

/** gathered is the fewest people who know everything between them. */
function gathered(known: readonly number[], full: number): number {
  let sets = new Set([0]);
  for (let k = 0; ; k++) {
    if (sets.has(full)) return k;
    sets = new Set([...sets].flatMap((set) => known.map((own) => set | own)));
  }
}

/**
 * leastLeft is a number of calls, or of rounds, that are needed still, whatever they are. A piece of
 * news comes to one more by a call, and to twice as many at the most in a round. The first who knows
 * all gathers it from people who know all between them, and a call halves them at the most in a
 * round and makes one of two; after that each letter brings one more to know all, and a round as
 * many as can be reached in it.
 */
function leastLeft(known: readonly number[], atOnce: boolean, letters: boolean): number {
  const size = known.length;
  const full = 2 ** size - 1;
  const rarest = Math.min(...known.map((_, x) => known.filter((own) => (own >> x) & 1).length));
  const masters = known.filter((own) => own === full).length;
  const from = gathered(known, full);
  if (!atOnce) return Math.max(size - rarest, letters ? from - 1 + size - Math.max(masters, 1) : 0);
  const reached = letters ? Math.floor(size / 2) : size - (size % 2);
  const after = Math.ceil((size - (masters || reached)) / reached);
  return Math.max(doublings(Math.ceil(size / rarest)), doublings(from) + after);
}

/** sorted names people who can all call one another anew, so that states that differ by names alone fall together. */
function sorted(known: readonly number[]): number[] {
  const heard = known.map((_, x) => known.filter((own) => (own >> x) & 1).length);
  const score = known.map((own, i) => [
    ones(own),
    heard[i]!,
    placesIn(own).reduce((sum, x) => sum + known.length ** heard[x]!, 0),
  ]);
  const order = known
    .map((_, i) => i)
    .sort((a, b) => {
      const k = score[a]!.findIndex((v, j) => v !== score[b]![j]);
      return k < 0 ? 0 : score[a]![k]! - score[b]![k]!;
    });
  return order.map((i) =>
    order.reduce((set, x, place) => ((known[i]! >> x) & 1 ? set | (1 << place) : set), 0),
  );
}

/**
 * fewestCalls tries what everybody can know after one call, or one round, after another, the
 * states from which the fewest may do first, so that the first state where all know all is reached
 * by the fewest there are.
 */
export function fewestCalls(
  size: number,
  lines: readonly Line[],
  atOnce: boolean,
  anyTwo: boolean,
): number {
  const moves = atOnce ? roundsAt(lines) : lines.map((l) => [l]);
  const letters = lines.every((l) => !l.both);
  const keyOf = (known: readonly number[]) => known.reduce((k, own) => k * 2 ** size + own, 0);
  const made = new Map<number, number>();
  const todo: { known: number[]; calls: number }[][] = [];
  const reach = (known: number[], calls: number, least: number) => {
    const key = keyOf(known);
    if ((made.get(key) ?? Number.POSITIVE_INFINITY) <= calls) return;
    made.set(key, calls);
    const total = Math.max(least, calls + leastLeft(known, atOnce, letters));
    todo[total] ??= [];
    todo[total].push({ known, calls });
  };
  reach(alone(size), 0, 0);
  for (let total = 0; ; total++)
    for (let now = todo[total]?.pop(); now; now = todo[total]!.pop()) {
      const { known, calls } = now;
      if (known.every((own) => ones(own) === size)) return calls;
      if (made.get(keyOf(known))! < calls) continue;
      for (const move of moves) {
        const next = spread(known, move);
        reach(anyTwo ? sorted(next) : next, calls + 1, total);
      }
    }
}

/** solveNews answers a question checkNews passed. */
export function solveNews(
  q: CallsQuestion,
  givens: CallsGivens = {},
  scene: GraphScene | undefined,
): Proof {
  const { size, lines } = linesOf(scene, givens);
  const reads = scene ? readsOf(scene) : [];
  if (q.know !== true)
    return solved({ number: fewestCalls(size, lines, q["at-once"] === true, !scene) }, reads);
  const at = (ref: NodeRef) => (scene ? nodeOf(scene, ref) : (ref as number) - 1);
  const known = givens.calls!.reduce((now, [a, b]) => {
    const { both } = lineBetween(lines, at(a), at(b))!;
    return spread(now, [{ a: at(a), b: at(b), both }]);
  }, alone(size));
  return solved({ number: known.filter((own) => ones(own) === size).length }, reads);
}
