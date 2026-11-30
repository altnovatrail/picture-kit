import { belowOf, type StreetsScene, styleOf } from "../kinds/streets.ts";
import {
  type At,
  atOf,
  distancesFrom,
  indexOf,
  isStreet,
  keyOf,
  pieceOf,
  type Walks,
  walksOf,
} from "../kinds/streets-parts.ts";
import { int, list, type Problems, text } from "../read.ts";
import { noScene, type Proof, type Solver, solved, unsolved } from "./proof.ts";
import { askOf, noGivens, refOf, sceneless } from "./question.ts";

/**
 * The questions of a grid of streets, and of letters in rows. A walk goes
 * along the streets from crossing to neighbouring crossing: never along a
 * missing street or a closed one, and along a one-way street only with its
 * arrow. Its length is the number of pieces of street it walks, each the side
 * of a block. A place is named by its label, or by its index among the places;
 * `from` and `to` are two places.
 * A thing lying at a crossing is gathered by a walk that comes to that
 * crossing, and one lying on a piece of street by a walk along that piece,
 * each thing once.
 *
 * - `count-shortest`: how many shortest walks lead from `from` to `to`, a
 *   number; none when no walk leads there.
 * - `count-toward`: how many walks lead from `from` to `to` with every step
 *   nearer to `to` across or down — as "only up and to the right" —, a
 *   number.
 * - `shortest-length`: the length of the shortest walk from `from` to `to`,
 *   through the place `via` if the question names one, a number; it has no
 *   answer when no walk leads there.
 * - `gathers-most`: the most things a shortest walk from `from` to `to`
 *   gathers, a number.
 * - `count-gathering`: how many shortest walks from `from` to `to` gather
 *   exactly `count` things, a number.
 * - `longest-route`: the length of the longest walk from `from` to `to` that
 *   never comes to a crossing twice, a number.
 * - `count-visit-all`: how many walks from `from` to `to` come to every
 *   crossing a street meets exactly once, a number.
 * - `count-equidistant`: at how many crossings the walk from each of the two
 *   places `of` is as short as from the other, a number.
 * - `least-total`: the least sum of the shortest walks from each place `of`,
 *   two to four of them, to one crossing — where a well stands best —, a
 *   number.
 * - `fewest-watchers`: how few watchers, each at a crossing and watching the
 *   pieces of street that meet there, watch every piece of street there is,
 *   closed or one way too, a number.
 *
 * Of the route drawn along the streets:
 *
 * - `route-length`: its length, a number.
 * - `route-gathers`: how many things it gathers, a number.
 *
 * Of letters in rows, read from the top row down, each next letter one that
 * touches the letter before in the row below:
 *
 * - `count-readings`: in how many ways the letters read `word`, one letter
 *   from each row, a number; with no word, in how many ways they read from
 *   the top row to the bottom.
 *
 * The longest walk and the walks through every crossing are found by trying
 * every walk that never comes to a crossing twice, up to 2 000 000 steps,
 * enough for a grid of 6 by 5 crossings; a bigger one may stop short of
 * them, and has no proof then. The fewest watchers are as many as the most
 * pieces of street no two of which meet, since the crossings, coloured as a
 * chessboard, join only crossings of the other colour; those pieces are
 * found by trying, for each crossing, to free a piece for it.
 */
export type StreetsQuestion =
  | {
      ask: "count-shortest" | "count-toward" | "gathers-most" | "longest-route" | "count-visit-all";
      from: PlaceRef;
      to: PlaceRef;
    }
  | { ask: "shortest-length"; from: PlaceRef; to: PlaceRef; via?: PlaceRef }
  | { ask: "count-gathering"; from: PlaceRef; to: PlaceRef; count: number }
  | { ask: "route-length" | "route-gathers" | "fewest-watchers" }
  | { ask: "count-equidistant"; of: PlaceRef[] }
  | { ask: "least-total"; of: PlaceRef[] }
  | { ask: "count-readings"; word?: string };

/** A place's label, or its index among the places. */
type PlaceRef = string | number;

const members = {
  "count-shortest": ["from", "to"],
  "count-toward": ["from", "to"],
  "shortest-length": ["from", "to", "via"],
  "gathers-most": ["from", "to"],
  "count-gathering": ["from", "to", "count"],
  "longest-route": ["from", "to"],
  "count-visit-all": ["from", "to"],
  "count-equidistant": ["of"],
  "least-total": ["of"],
  "fewest-watchers": [],
  "route-length": [],
  "route-gathers": [],
  "count-readings": ["word"],
} as const;
type Ask = keyof typeof members;

/** What each ask reads besides the streets and the places it names: the things, the route. */
const reading: Record<Ask, { things?: true; route?: true; streets: boolean }> = {
  "count-shortest": { streets: true },
  "count-toward": { streets: true },
  "shortest-length": { streets: true },
  "gathers-most": { streets: true, things: true },
  "count-gathering": { streets: true, things: true },
  "longest-route": { streets: true },
  "count-visit-all": { streets: true },
  "count-equidistant": { streets: true },
  "least-total": { streets: true },
  "fewest-watchers": { streets: true },
  "route-length": { streets: false, route: true },
  "route-gathers": { streets: false, route: true, things: true },
  "count-readings": { streets: false },
};

/** The most steps the search of walks that never come back takes. */
const bound = 2_000_000;

// --- the check --------------------------------------------------------------------------------

function placeRef(
  ref: unknown,
  scene: StreetsScene,
  path: string,
  problems: Problems,
): number | undefined {
  return refOf(
    ref,
    (scene.places ?? []).map((p) => p.label),
    "places",
    path,
    problems,
  );
}

function checkPlaces(
  ask: Ask,
  q: Record<string, unknown>,
  scene: StreetsScene,
  problems: Problems,
) {
  const used: (number | undefined)[] = [];
  if ((members[ask] as readonly string[]).includes("from")) {
    used.push(placeRef(q.from, scene, "question.from", problems));
    used.push(placeRef(q.to, scene, "question.to", problems));
    if (used[0] !== undefined && used[0] === used[1])
      problems.push("question.to: a walk leads from one place to another");
    if (q.via !== undefined) {
      const via = placeRef(q.via, scene, "question.via", problems);
      if (via !== undefined && used.includes(via))
        problems.push("question.via: the walk passes a third place");
      used.push(via);
    }
    if (ask === "count-gathering") int(q.count, "question.count", problems, 0, 16);
  }
  if (ask === "count-equidistant" || ask === "least-total") {
    const of = list(q.of, "question.of", problems, 2, ask === "least-total" ? 4 : 2);
    of.forEach((ref, i) => {
      const at = placeRef(ref, scene, `question.of[${i}]`, problems);
      if (at !== undefined && used.includes(at))
        problems.push(`question.of[${i}]: names a place twice`);
      used.push(at);
    });
  }
  return used;
}

function check(question: unknown, givens: unknown, scene: StreetsScene | undefined): string[] {
  const problems: Problems = [];
  noGivens(givens, problems);
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  if (!scene) {
    sceneless(
      ask,
      ask === "count-readings" ? "a scene of letters" : "a scene of streets",
      problems,
    );
    return problems;
  }
  const letters = styleOf(scene) === "letters";
  if (ask === "count-readings") {
    if (!letters) problems.push('style: count-readings reads letters, in the style "letters"');
    else if (q.word !== undefined) {
      const before = problems.length;
      const word = text(q.word, "question.word", problems, 9);
      if (problems.length > before) return problems;
      if (!/^[A-Z0-9]+$/.test(word))
        problems.push("question.word: capital letters or digits, as the letters are");
      else if (word.length !== scene.letters!.length)
        problems.push(
          `question.word: one letter from each of the ${scene.letters!.length} rows; "${word}" has ${word.length}`,
        );
    }
    return problems;
  }
  if (letters) {
    problems.push(`style: ${ask} walks along streets, and the scene shows letters`);
    return problems;
  }
  const r = reading[ask];
  if (r.route && !scene.route) problems.push(`route: ${ask} reads the route, and none is drawn`);
  if (!r.route && scene.route) problems.push(`route: ${ask} reads no route; leave it out`);
  if (r.things && !scene.things) problems.push(`things: ${ask} counts things, and none lie there`);
  if (!r.things && scene.things) problems.push(`things: ${ask} reads no things; leave them out`);
  if (!r.streets)
    for (const m of ["missing", "closed", "oneway", "places"] as const)
      if (scene[m]) problems.push(`${m}: ${ask} reads the route alone; leave them out`);
  if (problems.length > 0) return problems;
  if (r.streets) checkPlaces(ask, q, scene, problems);
  return problems;
}

// --- the walks --------------------------------------------------------------------------------

type Grid = StreetsScene & { cols: number; rows: number };

/** placeOf finds the place a question names, by its label or its index. */
function placeOf(scene: StreetsScene, ref: PlaceRef): number {
  return typeof ref === "number" ? ref : scene.places!.findIndex((p) => p.label === ref);
}

/** The crossing where the place a question names stands, and its label. */
function placeAt(scene: Grid, ref: PlaceRef): { at: number; label: string } {
  const p = scene.places![placeOf(scene, ref)]!;
  return { at: indexOf(scene.cols, p.at), label: p.label };
}

/** order lists the crossings a walk from a crossing reaches, nearest first, with how far each is. */
function order(walks: Walks, from: number): { far: number[]; near: number[] } {
  const far = distancesFrom(walks, from);
  const near = far
    .map((d, i) => ({ d, i }))
    .filter((x) => x.d >= 0)
    .sort((a, b) => a.d - b.d || a.i - b.i)
    .map((x) => x.i);
  return { far, near };
}

/** worth is what a step gathers, and what a crossing gathers, by the things lying there. */
function worthOf(scene: Grid): { at: Map<string, number>; on: Map<string, number> } {
  const at = new Map<string, number>();
  const on = new Map<string, number>();
  for (const t of scene.things ?? []) {
    if (isStreet(t.at)) on.set(pieceOf(...t.at), (on.get(pieceOf(...t.at)) ?? 0) + 1);
    else at.set(keyOf(t.at), (at.get(keyOf(t.at)) ?? 0) + 1);
  }
  return { at, on };
}

/**
 * gathered counts, for every shortest walk from a crossing, the ways to each
 * crossing by how many things they gather on the way: tallies[i] maps a
 * number of things to the number of walks.
 */
function gathered(scene: Grid, walks: Walks, from: number): Map<number, number>[] {
  const { far, near } = order(walks, from);
  const worth = worthOf(scene);
  const atWorth = (i: number) => worth.at.get(keyOf(atOf(scene.cols, i))) ?? 0;
  const tallies = walks.next.map(() => new Map<number, number>());
  tallies[from]!.set(atWorth(from), 1);
  for (const u of near)
    for (const v of walks.next[u]!) {
      if (far[v] !== far[u]! + 1) continue;
      const step =
        (worth.on.get(pieceOf(atOf(scene.cols, u), atOf(scene.cols, v))) ?? 0) + atWorth(v);
      for (const [k, ways] of tallies[u]!)
        tallies[v]!.set(k + step, (tallies[v]!.get(k + step) ?? 0) + ways);
    }
  return tallies;
}

/** countToward counts the walks from a crossing to another with every step nearer to it. */
function countToward(scene: Grid, walks: Walks, from: number, to: number): number {
  const goal = atOf(scene.cols, to);
  const gap = (i: number) => {
    const at = atOf(scene.cols, i);
    return Math.abs(at[0] - goal[0]) + Math.abs(at[1] - goal[1]);
  };
  const ways = walks.next.map(() => 0);
  ways[from] = 1;
  const byGap = walks.next.map((_, i) => i).sort((a, b) => gap(b) - gap(a) || a - b);
  for (const u of byGap) for (const v of walks.next[u]!) if (gap(v) < gap(u)) ways[v]! += ways[u]!;
  return ways[to]!;
}

type Tried = { found: true; longest: number; all: number } | { found: false };

/**
 * tryWalks tries every walk from a crossing to another that never comes to
 * a crossing twice: the longest one's length, and how many come to every
 * crossing a street meets.
 */
function tryWalks(scene: Grid, walks: Walks, from: number, to: number): Tried {
  const met = walks.next.map(() => false);
  for (const piece of walks.pieces)
    for (const end of piece.split("-")) {
      const [x, y] = end.split(",").map((v) => Number(v)) as [number, number];
      met[indexOf(scene.cols, [x, y])] = true;
    }
  const every = met.filter((m) => m).length;
  const seen = walks.next.map(() => false);
  let steps = 0;
  let longest = -1;
  let all = 0;
  const walk = (here: number, length: number): boolean => {
    if (++steps > bound) return false;
    if (here === to) {
      longest = Math.max(longest, length);
      if (length + 1 === every) all++;
      return true;
    }
    seen[here] = true;
    for (const next of walks.next[here]!) if (!seen[next] && !walk(next, length + 1)) return false;
    seen[here] = false;
    return true;
  };
  if (!walk(from, 0)) return { found: false };
  return { found: true, longest, all };
}

/** fewestWatchers is the most pieces of street no two of which share a crossing. */
function fewestWatchers(scene: Grid, walks: Walks): number {
  const around: number[][] = walks.next.map(() => []);
  for (const piece of walks.pieces) {
    const [a, b] = piece.split("-").map((k) => {
      const [x, y] = k.split(",").map((v) => Number(v)) as [number, number];
      return indexOf(scene.cols, [x, y]);
    }) as [number, number];
    around[a]!.push(b);
    around[b]!.push(a);
  }
  const partner = walks.next.map(() => -1);
  const free = (u: number, tried: boolean[]): boolean => {
    for (const v of around[u]!) {
      if (tried[v]) continue;
      tried[v] = true;
      if (partner[v] === -1 || free(partner[v]!, tried)) {
        partner[v] = u;
        return true;
      }
    }
    return false;
  };
  let pairs = 0;
  for (let u = 0; u < around.length; u++) {
    const [x, y] = atOf(scene.cols, u);
    if (
      (x + y) % 2 === 0 &&
      free(
        u,
        around.map(() => false),
      )
    )
      pairs++;
  }
  return pairs;
}

function solveWalks(scene: Grid, question: StreetsQuestion, reads: string[]): Proof {
  const walks = walksOf(scene);
  const q = question as { from?: PlaceRef; to?: PlaceRef; via?: PlaceRef; of?: PlaceRef[] };
  if (question.ask === "fewest-watchers")
    return solved({ number: fewestWatchers(scene, walks) }, reads);
  if (question.ask === "count-equidistant" || question.ask === "least-total") {
    const fars = q.of!.map((ref) => distancesFrom(walks, placeAt(scene, ref).at));
    const reached = walks.next.map((_, i) => i).filter((i) => fars.every((f) => f[i]! >= 0));
    if (question.ask === "count-equidistant")
      return solved({ number: reached.filter((i) => fars[0]![i] === fars[1]![i]).length }, reads);
    if (reached.length === 0) return unsolved("no crossing is reached from every place", reads);
    return solved(
      { number: Math.min(...reached.map((i) => fars.reduce((s, f) => s + f[i]!, 0))) },
      reads,
    );
  }
  const start = placeAt(scene, q.from!);
  const end = placeAt(scene, q.to!);
  const [from, to] = [start.at, end.at];
  const none = `no walk leads from ${start.label} to ${end.label}`;
  if (question.ask === "count-toward")
    return solved({ number: countToward(scene, walks, from, to) }, reads);
  if (question.ask === "longest-route" || question.ask === "count-visit-all") {
    const tried = tryWalks(scene, walks, from, to);
    if (!tried.found) return unsolved(`the search stops at ${bound} steps`, reads);
    if (question.ask === "count-visit-all") return solved({ number: tried.all }, reads);
    if (tried.longest < 0) return unsolved(none, reads);
    return solved({ number: tried.longest }, reads);
  }
  if (question.ask === "shortest-length") {
    const via = q.via === undefined ? undefined : placeAt(scene, q.via);
    const legs = via === undefined ? [from, to] : [from, via.at, to];
    let length = 0;
    for (let k = 1; k < legs.length; k++) {
      const d = distancesFrom(walks, legs[k - 1]!)[legs[k]!]!;
      if (d < 0)
        return unsolved(
          via === undefined
            ? none
            : `no walk leads from ${start.label} through ${via.label} to ${end.label}`,
          reads,
        );
      length += d;
    }
    return solved({ number: length }, reads);
  }
  const tally = gathered(scene, walks, from)[to]!;
  if (question.ask === "count-shortest")
    return solved({ number: [...tally.values()].reduce((s, w) => s + w, 0) }, reads);
  if (question.ask === "count-gathering")
    return solved({ number: tally.get(question.count) ?? 0 }, reads);
  if (tally.size === 0) return unsolved(none, reads);
  return solved({ number: Math.max(...tally.keys()) }, reads);
}

function solveRoute(scene: Grid, question: StreetsQuestion, reads: string[]): Proof {
  const route = scene.route!;
  if (question.ask === "route-length") return solved({ number: route.length - 1 }, reads);
  const crossings = new Set(route.map((at) => keyOf(at)));
  const pieces = new Set(route.slice(1).map((at, k) => pieceOf(route[k]!, at)));
  const got = (scene.things ?? []).filter((t) =>
    isStreet(t.at) ? pieces.has(pieceOf(...t.at)) : crossings.has(keyOf(t.at as At)),
  );
  return solved({ number: got.length }, reads);
}

function countReadings(rows: readonly string[], word: string | undefined): number {
  let ways: number[] = [...rows[0]!].map((l) => (word === undefined || l === word[0] ? 1 : 0));
  for (let r = 0; r + 1 < rows.length; r++) {
    const next = [...rows[r + 1]!].map(() => 0);
    ways.forEach((w, i) => {
      for (const j of belowOf(rows, r, i))
        if (word === undefined || rows[r + 1]![j] === word[r + 1]) next[j]! += w;
    });
    ways = next;
  }
  return ways.reduce((s, w) => s + w, 0);
}

function solve(scene: StreetsScene | undefined, question: StreetsQuestion): Proof {
  if (!scene) return noScene;
  if (question.ask === "count-readings")
    return solved(
      { number: countReadings(scene.letters!, question.word) },
      scene.letters!.map((_, r) => `letters[${r}]`),
    );
  const grid = scene as Grid;
  const r = reading[question.ask];
  const things = r.things ? (scene.things ?? []).map((_, i) => `things[${i}]`) : [];
  if (r.route) return solveRoute(grid, question, ["route", ...things]);
  const q = question as { from?: PlaceRef; to?: PlaceRef; via?: PlaceRef; of?: PlaceRef[] };
  const named = [q.from, q.to, q.via, ...(q.of ?? [])].flatMap((ref) =>
    ref === undefined ? [] : [placeOf(scene, ref)],
  );
  const places = [...new Set(named)].sort((a, b) => a - b).map((i) => `places[${i}]`);
  const streets = (["missing", "closed", "oneway"] as const).flatMap((m) =>
    (scene[m] ?? []).map((_, i) => `${m}[${i}]`),
  );
  return solveWalks(grid, question, [...streets, ...places, ...things]);
}

/**
 * The facts of streets are every missing, closed and one-way piece of
 * street, every place, every thing and the route; of letters, every row.
 */
function facts(scene: StreetsScene): string[] {
  const each = (m: "missing" | "closed" | "oneway" | "places" | "things" | "letters") =>
    ((scene[m] ?? []) as unknown[]).map((_, i) => `${m}[${i}]`);
  return [
    ...each("missing"),
    ...each("closed"),
    ...each("oneway"),
    ...each("places"),
    ...each("things"),
    ...(scene.route ? ["route"] : []),
    ...each("letters"),
  ];
}

/** streetsSolver answers the questions of StreetsQuestion about streets and letters. */
export const streetsSolver: Solver<StreetsScene, StreetsQuestion, Record<string, never>> = {
  name: "streets",
  kinds: ["streets"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
