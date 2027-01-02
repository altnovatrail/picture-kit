// The question either-side of the solver of number lines: points told by how far they are from one
// another, each of which may stand on either side.

import type { NumberlineScene } from "../kinds/numberline.ts";
import { readNum } from "../kinds/numberline-parts.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems, text } from "../read.ts";
import { notTwice } from "./enumerate-scenes.ts";
import { type Proof, solved, unsolved } from "./proof.ts";
import { settle } from "./settle.ts";

/** Two points by their letters, of which a distance is told. */
export type PointPair = [string, string];

/** What is told of the points: see EitherSideQuestion. */
export type SideFact =
  | { of: PointPair; is: number }
  | { sum: [PointPair, PointPair]; is: number }
  | { of: PointPair; times: number; as: PointPair };

/** The givens of `either-side` of NumberlineQuestion, which says what each is. */
export type EitherSideGivens = { facts?: SideFact[]; at?: Record<string, number> };

/**
 * `either-side`: points at whole numbers from -1000 to 1000, told by how far they are from one
 * another, so that each may stand on either side; a number. Every placing that keeps all that is told
 * is tried. `want` is "place", the number at which the point `of` stands, or "distance", how far apart
 * the two points of `of` are. Where placings differ in it, `tell` says "least", "most", "count", how
 * many different numbers there are, or "sum", what these make together; left out, one alone is
 * proved.
 *
 * Givens: `facts`, 1 to 8, each of points by their letters, 1 to 3 characters:
 *
 * - {"of": ["A", "P"], "is": 5}, A is 5 from P, 0 to 1000;
 * - {"sum": [["X", "P"], ["X", "Q"]], "is": 14}, the two distances make 14, 0 to 1000;
 * - {"of": ["X", "P"], "times": 2, "as": ["X", "Q"]}, X is twice as far from P as from Q, 2 to 9 times;
 *
 * and `at`, {"P": -4, "Q": 6}, where points stand, for letters the scene does not show. The scene
 * may be left out; or it is a number line whose points all have a letter and stand at whole
 * numbers, and show where they stand. Refused: a fact told twice, a scene with jumps or with a "?",
 * a point of the question that the facts do not name and no place is told of, and one whose place, or
 * two whose places, are told. Each point after those told must be tied to points already placed by a fact in which it
 * alone is not yet placed, and is refused where none does. With no point placed at all only a
 * distance is asked.
 *
 * P at -4, Q at 6, A 5 from P, B 4 from A, C 3 from B and 6 from Q: B stands at -3. Steps of 6 and then
 * 2 from 0 end at 4 places. Not proved where placings differ and tell is left out, the ten smallest
 * numbers its candidates; no answer where nothing fits, or where there are more than 100 000 placings
 * to try.
 */
export type EitherSideQuestion = {
  ask: "either-side";
  want: "place" | "distance";
  of: string | PointPair;
  tell?: "least" | "most" | "count" | "sum";
};

const edge = 1000;
const factsMost = 8;
const letterMost = 3;
const timesMost = 9;
const placingsMost = 100_000;

/** pairsOf are the one or two pairs whose distances a fact tells of. */
const pairsOf = (f: SideFact): PointPair[] =>
  "sum" in f ? f.sum : "times" in f ? [f.of, f.as] : [f.of];
const lettersOf = (f: SideFact): string[] => [...new Set(pairsOf(f).flat())];

/** placedBy are the points whose places the scene and the givens tell. */
function placedBy(
  scene: NumberlineScene | undefined,
  at: Record<string, number> | undefined,
): Map<string, number> {
  return new Map([
    ...(scene?.points ?? []).map((p) => [p.label!, readNum(p.at)!.p] as const),
    ...Object.entries(at ?? {}),
  ]);
}

/** The order in which points are placed: each new one by a fact of points placed before it. */
type Order = { letter: string; by: SideFact }[];

/** orderOf finds an order for every point of the facts, and the points that it leaves over. */
function orderOf(facts: readonly SideFact[], placed: ReadonlySet<string>) {
  const known = new Set(placed);
  const order: Order = [];
  for (let moved = true; moved; ) {
    moved = false;
    for (const by of facts) {
      const fresh = lettersOf(by).filter((l) => !known.has(l));
      if (fresh.length !== 1) continue;
      known.add(fresh[0]!);
      order.push({ letter: fresh[0]!, by });
      moved = true;
    }
  }
  return { order, over: [...new Set(facts.flatMap(lettersOf))].filter((l) => !known.has(l)) };
}

/** startOf are the points placed at first: those told or, where there are none, the first of the facts. */
const startOf = (placed: ReadonlyMap<string, number>, facts: readonly SideFact[]) =>
  placed.size > 0 ? placed : new Map([[lettersOf(facts[0]!)[0]!, 0]]);

function checkPair(value: unknown, path: string, problems: Problems): void {
  const pair = list(value, path, problems, 2, 2);
  pair.forEach((letter, i) => {
    text(letter, `${path}[${i}]`, problems, letterMost);
  });
  if (pair.length === 2 && pair[0] === pair[1])
    problems.push(`${path}: names one point twice; a distance is between two`);
}

function checkFact(value: unknown, path: string, problems: Problems): void {
  if (!isObj(value)) {
    problems.push(`${path}: must be a fact, as {"of": ["A", "P"], "is": 5}`);
    return;
  }
  if (value.sum !== undefined) {
    only(value, ["sum", "is"], path, problems, "a sum of two distances");
    list(value.sum, `${path}.sum`, problems, 2, 2).forEach((pair, i) => {
      checkPair(pair, `${path}.sum[${i}]`, problems);
    });
    int(value.is, `${path}.is`, problems, 0, edge);
    return;
  }
  checkPair(value.of, `${path}.of`, problems);
  if (value.times === undefined && value.as === undefined) {
    only(value, ["of", "is"], path, problems, "a distance");
    int(value.is, `${path}.is`, problems, 0, edge);
    return;
  }
  only(value, ["of", "times", "as"], path, problems, "a distance that is so many times another");
  int(value.times, `${path}.times`, problems, 2, timesMost);
  checkPair(value.as, `${path}.as`, problems);
}

function checkLine(scene: NumberlineScene, problems: Problems): void {
  if (scene.jumps !== undefined) problems.push("jumps: either-side reads points alone");
  (scene.points ?? []).forEach((p, i) => {
    const path = `points[${i}]`;
    if (p.ask) problems.push(`${path}.ask: either-side reads where the points stand, and no "?"`);
    if (p.label === undefined) problems.push(`${path}.label: either-side names points by letters`);
    const v = readNum(p.at)!;
    if (v.q !== 1 || Math.abs(v.p) > edge)
      problems.push(`${path}.at: must be a whole number from -${edge} to ${edge}`);
  });
}

/** checkEitherSide checks the members, the givens and the line of either-side. */
export function checkEitherSide(
  q: Obj,
  givens: unknown,
  scene: NumberlineScene | undefined,
  problems: Problems,
): void {
  const want = oneOf(q.want, ["place", "distance"], "question.want", problems);
  if (q.tell !== undefined)
    oneOf(q.tell, ["least", "most", "count", "sum"], "question.tell", problems);
  if (want === "place") text(q.of, "question.of", problems, letterMost);
  else checkPair(q.of, "question.of", problems);
  if (!isObj(givens)) {
    problems.push('givens: must tell facts, as {"facts": [{"of": ["A", "P"], "is": 5}]}');
    return;
  }
  only(givens, ["facts", "at"], "givens", problems, "the givens of either-side");
  list(givens.facts, "givens.facts", problems, 1, factsMost).forEach((fact, i) => {
    checkFact(fact, `givens.facts[${i}]`, problems);
  });
  if (scene) checkLine(scene, problems);
  const { at } = givens;
  if (at !== undefined && !isObj(at))
    problems.push('givens.at: must tell where points stand, as {"P": -4}');
  for (const [letter, v] of isObj(at) ? Object.entries(at) : []) {
    int(v, `givens.at.${letter}`, problems, -edge, edge);
    if ((scene?.points ?? []).some((p) => p.label === letter))
      problems.push(`givens.at.${letter}: the line shows where ${letter} stands`);
  }
  if (problems.length > 0) return;
  const facts = givens.facts as SideFact[];
  notTwice(facts, "givens.facts", problems);
  const placed = placedBy(scene, at as Record<string, number> | undefined);
  const named = new Set(facts.flatMap(lettersOf));
  const of = [q.of].flat() as string[];
  for (const letter of isObj(at) ? Object.keys(at) : [])
    if (!named.has(letter) && !of.includes(letter))
      problems.push(`givens.at.${letter}: no fact names ${letter}`);
  // A distance may be asked to a point whose place is told and of which nothing else is.
  for (const letter of of)
    if (!named.has(letter) && !placed.has(letter))
      problems.push(`question.of: no fact names ${letter}`);
  if (of.every((letter) => placed.has(letter)))
    problems.push("question.of: the places told give the answer already");
  if (want === "place" && placed.size === 0)
    problems.push("givens.at: no point is placed, so only distances can be asked");
  if (problems.length > 0) return;
  const { over } = orderOf(facts, new Set(startOf(placed, facts).keys()));
  for (const letter of over)
    problems.push(
      `givens.facts: no fact ties ${letter} to points placed before it, it alone not yet placed`,
    );
}

/**
 * triesOf are the places where a fact can let the one new point of it stand, the others placed: each
 * is still to be held to the fact. Two distances that make just the gap between two points let it
 * stand anywhere between them.
 */
function triesOf(by: SideFact, letter: string, at: ReadonlyMap<string, number>): Iterable<number> {
  /** From what a pair's distance is measured, where the new point is in it, or how long it is. */
  const ofPair = (pair: PointPair): { from: number } | { long: number } => {
    const others = pair.filter((l) => l !== letter).map((l) => at.get(l)!);
    return others.length === 1 ? { from: others[0]! } : { long: Math.abs(others[0]! - others[1]!) };
  };
  const around = (from: number, far: number) => [from - far, from + far];
  const [a, b] = pairsOf(by).map(ofPair) as [ReturnType<typeof ofPair>, ReturnType<typeof ofPair>];
  let tries: number[];
  if ("sum" in by) {
    if ("from" in a && "from" in b) {
      const [low, high] = [Math.min(a.from, b.from), Math.max(a.from, b.from)];
      if (high - low === by.is) return Array.from({ length: by.is + 1 }, (_, i) => low + i);
      tries = around((low + high) / 2, by.is / 2);
    } else {
      const [one, other] = "from" in a ? [a, b] : [b, a];
      tries = around((one as { from: number }).from, by.is - (other as { long: number }).long);
    }
  } else if ("times" in by) {
    if ("long" in a) tries = around((b as { from: number }).from, a.long / by.times);
    else if ("long" in b) tries = around(a.from, by.times * b.long);
    // So many times as far from the first as from the second: between the two, or past the second.
    else tries = [1, -1].map((side) => (a.from + side * by.times * b.from) / (1 + side * by.times));
  } else tries = around((a as { from: number }).from, by.is);
  return new Set(tries.filter(Number.isInteger));
}

/** solveEitherSide places the points one by one, each wherever the facts let it stand. */
export function solveEitherSide(
  scene: NumberlineScene | undefined,
  { want, of, tell }: EitherSideQuestion,
  g: EitherSideGivens,
): Proof {
  const facts = g.facts!;
  const placed = placedBy(scene, g.at);
  const named = new Set([...facts.flatMap(lettersOf), ...[of].flat()]);
  const reads = (scene?.points ?? []).flatMap((p, i) =>
    named.has(p.label!) ? [`points[${i}]`] : [],
  );
  if (scene) reads.unshift("from", "step");
  const free = placed.size === 0;
  const start = startOf(placed, facts);
  const { order } = orderOf(facts, new Set(start.keys()));
  const holds = (f: SideFact, at: ReadonlyMap<string, number>) => {
    const [first, second] = pairsOf(f).map(([a, b]) => Math.abs(at.get(a)! - at.get(b)!));
    if ("sum" in f) return first! + second! === f.is;
    return "times" in f ? first === f.times * second! : first === f.is;
  };
  let placings: ReadonlyMap<string, number>[] = [start];
  const done = new Set(start.keys());
  for (const { letter, by } of order) {
    done.add(letter);
    const now = facts.filter(
      (f) => lettersOf(f).includes(letter) && lettersOf(f).every((l) => done.has(l)),
    );
    const next: ReadonlyMap<string, number>[] = [];
    for (const at of placings) {
      for (const v of triesOf(by, letter, at)) {
        const here = new Map(at).set(letter, v);
        // Points that hang on none placed may stand anywhere, so long as all stay on the line.
        const all = free ? [...here.values()] : [v];
        const wide = free ? Math.max(...all) - Math.min(...all) > 2 * edge : Math.abs(v) > edge;
        if (!wide && now.every((f) => holds(f, here))) next.push(here);
      }
      if (next.length > placingsMost)
        return unsolved(`there are more than ${placingsMost} placings to try`, reads);
    }
    placings = next;
  }
  const kept = placings.filter((at) => facts.every((f) => holds(f, at)));
  const values = new Set(
    kept.map((at) =>
      want === "place" ? at.get(of as string)! : Math.abs(at.get(of[0]!)! - at.get(of[1]!)!),
    ),
  );
  const why = {
    none: "no places fit all that is told",
    many: `the points may stand so that the ${want} differs`,
  };
  if (values.size === 0 || tell === undefined || tell === "least" || tell === "most")
    return settle(values, tell as "least" | "most" | undefined, why, reads);
  const number = tell === "count" ? values.size : [...values].reduce((a, b) => a + b, 0);
  return solved({ number }, reads);
}
