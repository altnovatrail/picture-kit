import {
  clockPattern,
  clockText,
  isRing,
  isUntold,
  type MotionScene,
  minutesOf,
  trackOf,
  wayOf,
} from "../kinds/motion.ts";
import {
  abs,
  add,
  cmp,
  dec,
  decimal,
  div,
  mul,
  number,
  type Q,
  q,
  same,
  sign,
  sub,
  write,
} from "../kinds/motion-parts.ts";
import { int, largestNumber, list, type Obj, oneOf, type Problems } from "../read.ts";
import {
  type AnyMotion,
  type Found,
  isHills,
  numberAnswer,
  readGivens,
  readsUntold,
  readUntold,
  together,
  wholes,
} from "./motion-parts.ts";
import { type Proof, solved, unsolved, type Value } from "./proof.ts";
import { noGivens } from "./question.ts";

/**
 * The questions of what floats and of two on a ring, where what the statement tells is enough. Every
 * number of the givens is whole and from 1 to 10000 but where it says another thing, in the units of
 * the statement; what is worked out is exact, and an answer no decimal writes is not proved. The task
 * has no scene, or one with rate "untold", with no clock, no start and no turns, of which the question
 * reads the movers, where they set off and which way; `meet-places` reads a ring with both speeds too.
 *
 * - `lost-thing`: somebody loses a thing that drifts, goes on, turns and comes back to it, rowing or
 *   walking equally hard all the time: away and back take equally long. Givens, as many as the answer
 *   needs: `lost` and `turn`, clock times "10:00" of one day, when the thing is lost and when they
 *   turn, or `away`, the minutes between; `way`, how far the thing has drifted when it is reached;
 *   `current`, how far it drifts in a minute; `turned`, how far from where the thing was lost they turn,
 *   -10000 to 10000, above 0 with the current and below 0 against it. With want "when", when it is
 *   reached: a clock time, a text, where lost or turn is given, past midnight that of the next day,
 *   not proved a whole day or more after the time given; else the minutes since the loss; with
 *   "current", way / (2 x away); with "way"; with "own", how far they go in a minute of themselves.
 *   Refused: what the givens do not tell, or tell already, and givens that contradict one another. The
 *   scene is a river on which one mover at the most drifts, or a road, all movers from one place.
 * - `ring-pair`: two go round a ring, told by times alone. Givens, two of: `fast` and `slow`, how long
 *   the faster one and the slower one need for a round; `opposite` and `same`, how long it is from one
 *   meeting to the next if they go opposite ways, or the same way. With want one of the other two,
 *   that one, a number. Or with want "first", how long it is from a start together at one place,
 *   opposite ways, to the first meeting, from givens `after` alone, a list of how long each still needs
 *   from there to be home: the number whose square is their product, not proved where it is not
 *   whole. Refused: a fast one that comes out slower than the slow one. The scene is a ring with two
 *   movers that go the ways the givens and want name.
 * - `meet-places`: two start together from one place of a ring and go on for ever, each at a steady
 *   speed; the start is no meeting, but they meet there later and it counts as a place. Reads a
 *   scene of a ring with the speeds of two movers, or givens `speeds`, a list of two, and `ways`,
 *   "opposite" or "same", and for "apart" alone `length`, how long the ring is round. With want
 *   "places", at how many different places they can meet; with "apart", how far it is along the ring
 *   from one to the next, refused where there is one alone; with "home", the how-manieth meeting is
 *   the first at the start. Two equally fast that go one way never meet, and are refused. Or back from
 *   the places: with want "lap", how long the slower one needs for a round, from givens `lap`, how long
 *   the faster one needs, and one or both of `opposite`, 3 to 10000, and `same`, at how many places they
 *   can meet if they go opposite ways, or the same way. With one of them several answers may fit:
 *   then it is not proved, but with `which` "least" or "most"; `same` alone has no least.
 */
export type MotionRoundQuestion =
  | { ask: "lost-thing"; want: "when" | "current" | "way" | "own" }
  | { ask: "ring-pair"; want: "fast" | "slow" | "opposite" | "same" | "first" }
  | { ask: "meet-places"; want: "places" | "apart" | "home" }
  | { ask: "meet-places"; want: "lap"; which?: "least" | "most" };

export type LostGivens = {
  lost?: string;
  turn?: string;
  away?: number;
  way?: number;
  current?: number;
  turned?: number;
};
export type RingPairGivens = {
  fast?: number;
  slow?: number;
  opposite?: number;
  same?: number;
  after?: [number, number];
};
export type PlacesGivens = {
  speeds?: [number, number];
  ways?: "opposite" | "same";
  length?: number;
  lap?: number;
  opposite?: number;
  same?: number;
};
export type MotionRoundGivens = LostGivens | RingPairGivens | PlacesGivens;

export const roundMembers = {
  "lost-thing": ["want"],
  "ring-pair": ["want"],
  "meet-places": ["want", "which"],
} as const;
type Ask = keyof typeof roundMembers;

export function asksRound(ask: unknown): ask is Ask {
  return typeof ask === "string" && Object.hasOwn(roundMembers, ask);
}

const inverse = (a: Q): Q => div(q(1), a);

// --- a thing that drifts ----------------------------------------------------------------------

const lostWants = ["when", "current", "way", "own"] as const;
type Lost = { away: Q; current?: Q; way?: Q; own?: Q };

/** lostOf finds all that follows: what floats and who rows on it are carried alike, so away is half of the time. */
function lostOf(g: LostGivens): Lost | string {
  const of = (x: number | undefined) => (x === undefined ? undefined : q(x));
  const [way, drift] = [of(g.way), of(g.current)];
  const told =
    g.lost !== undefined && g.turn !== undefined
      ? q(minutesOf(g.turn) - minutesOf(g.lost))
      : of(g.away);
  const away = told ?? (way && drift && div(way, mul(q(2), drift)));
  if (!away) return "givens: do not tell how long it is from the loss to the turn";
  const twice = add(away, away);
  const current = drift ?? (way && div(way, twice));
  const drifted = way ?? (current && mul(current, twice));
  if (way && current && !same(way, mul(current, twice)))
    return `givens.way: in ${write(twice)} minutes the thing drifts ${write(mul(current, twice))}, not ${g.way}`;
  if (!current || !drifted) return { away };
  const all = { away, current, way: drifted };
  if (g.turned === undefined) return all;
  const own = sub(div(q(g.turned), away), current);
  if (sign(own) === 0) return "givens.turned: the thing drifts as far, so they never left it";
  return { ...all, own: abs(own) };
}

function checkLost(
  want: unknown,
  givens: unknown,
  scene: AnyMotion | undefined,
  problems: Problems,
) {
  const wanted = oneOf(want, lostWants, "question.want", problems);
  const own = ["lost", "turn", "away", "way", "current", "turned"];
  const example = '{"lost": "10:00", "turn": "10:12"}';
  const g = readGivens(givens, own, "lost-thing", example, problems);
  const s = scene && readUntold(scene, "lost-thing", ["river", "road"], problems);
  if (s) {
    together(s, "lost-thing", problems);
    if (s.movers.filter((m) => m.speed === 0).length > 1)
      problems.push("movers: one thing at the most drifts");
  }
  if (!g) return;
  const before = problems.length;
  for (const key of ["lost", "turn"] as const)
    if (g[key] !== undefined && (typeof g[key] !== "string" || !clockPattern.test(g[key])))
      problems.push(`givens.${key}: must be a time of day, as "10:00"`);
  wholes(g, ["away", "way", "current"], problems);
  wholes(g, ["turned"], problems, -largestNumber);
  if (g.away !== undefined && (g.lost !== undefined || g.turn !== undefined))
    problems.push("givens.away: give the two clock times or the minutes between them, not both");
  if (wanted !== "when" && wanted !== "own" && g[wanted] !== undefined)
    problems.push(`givens.${wanted}: is what is asked; leave it out`);
  if (problems.length > before) return;
  const read = g as LostGivens;
  if (read.lost && read.turn && minutesOf(read.turn) <= minutesOf(read.lost)) {
    problems.push("givens.turn: must be later than lost, on the same day");
    return;
  }
  const found = lostOf(read);
  if (typeof found === "string") problems.push(found);
  else if (wanted !== "when" && !found[wanted])
    problems.push(
      `givens: do not tell ${wanted === "own" ? "how far they go of themselves" : wanted}`,
    );
  else if (s && found.own) checkTurned(s, read.turned!, found, problems);
}

/** checkTurned refuses a place to turn at on the other side than the one way a river's boat is drawn going. */
function checkTurned(s: MotionScene, turned: number, found: Lost, problems: Problems): void {
  if (!s.current) return;
  const boats = new Set(s.movers.filter((m) => m.speed !== 0).map((m) => m.way));
  const on = cmp(q(turned), mul(found.current!, found.away)) > 0 ? 1 : -1;
  const [way] = boats;
  if (boats.size === 1 && wayOf(way!) * wayOf(s.current.way) !== on)
    problems.push(
      `givens.turned: they turn ${on > 0 ? "down" : "up"} the river from the thing, and the scene has them go the other way`,
    );
}

/** The minutes of a day. */
const dayLong = 24 * 60;

function solveLost(want: (typeof lostWants)[number], g: LostGivens, reads: string[]): Proof {
  const found = lostOf(g) as Lost;
  if (want !== "when") return numberAnswer(found[want]!, "", reads);
  const { away } = found;
  if (g.lost === undefined && g.turn === undefined) return numberAnswer(add(away, away), "", reads);
  const later = g.turn === undefined ? add(away, away) : away;
  if (cmp(later, q(dayLong)) >= 0)
    return unsolved("they reach it a day later or more, which no clock tells", reads);
  const at = add(q(minutesOf(g.turn ?? g.lost!)), later);
  if (at.d !== 1n) return unsolved("they reach it between two whole minutes of the clock", reads);
  return solved({ text: clockText(Number(at.n)) }, reads);
}

// --- two on a ring by times alone -------------------------------------------------------------

const pairTold = ["fast", "slow", "opposite", "same"] as const;
type Told = (typeof pairTold)[number];

/**
 * pairOf finds the four times of two on a ring from two of them: in a unit of time the fast one does
 * f of a round and the slow one s, 1 over their times, and they meet by f + s, or f - s.
 */
function pairOf(g: RingPairGivens): Record<Told, Q | undefined> | string {
  const rate = (key: Told) => (g[key] === undefined ? undefined : inverse(q(g[key])));
  const [f, s, both, apart] = pairTold.map(rate);
  const half = (x: Q) => div(x, q(2));
  const fast =
    f ?? (both && apart ? half(add(both, apart)) : both ? sub(both, s!) : add(s!, apart!));
  const slow =
    s ?? (both && apart ? half(sub(both, apart)) : both ? sub(both, fast) : sub(fast, apart!));
  if (sign(fast) <= 0 || sign(slow) <= 0) return "givens: no two on a ring meet by these times";
  if (cmp(fast, slow) < 0)
    return `givens: fast would need ${write(inverse(fast))} for a round and slow ${write(inverse(slow))}; call them the other way round`;
  const wins = sub(fast, slow);
  return {
    fast: inverse(fast),
    slow: inverse(slow),
    opposite: inverse(add(fast, slow)),
    same: sign(wins) === 0 ? undefined : inverse(wins),
  };
}

/** checkRing refuses a ring of other than two movers, or whose two do not go the ways asked. */
function checkRing(s: MotionScene, ask: string, ways: Set<unknown>, problems: Problems): void {
  if (s.movers.length !== 2) {
    problems.push(`movers: ${ask} is of two on a ring`);
    return;
  }
  const drawn = s.movers[0]!.way === s.movers[1]!.way ? "same" : "opposite";
  if (ways.size === 1 && !ways.has(drawn))
    problems.push(
      `movers: the two go ${drawn === "same" ? "the same way" : "opposite ways"} in the scene, and not in the question`,
    );
}

function checkPair(
  want: unknown,
  givens: unknown,
  scene: AnyMotion | undefined,
  problems: Problems,
) {
  const wanted = oneOf(want, [...pairTold, "first"], "question.want", problems);
  const first = wanted === "first";
  const example = first ? '{"after": [5, 20]}' : '{"slow": 12, "opposite": 4}';
  const own = first ? ["after"] : pairTold;
  const g = readGivens(givens, own, `ring-pair that asks ${wanted}`, example, problems);
  const s = scene && readUntold(scene, "ring-pair", ["ring"], problems);
  if (!g) return;
  const told = pairTold.filter((key) => g[key] !== undefined);
  const ways = new Set(
    first ? ["opposite"] : [wanted, ...told].filter((key) => key === "opposite" || key === "same"),
  );
  if (s) {
    checkRing(s, "ring-pair", ways, problems);
    if (first) together(s, "ring-pair that asks first", problems);
  }
  if (first) {
    list(g.after, "givens.after", problems, 2, 2).forEach((t, i) => {
      int(t, `givens.after[${i}]`, problems, 1, largestNumber);
    });
    return;
  }
  wholes(g, pairTold, problems);
  if (g[wanted] !== undefined) problems.push(`givens.${wanted}: is what is asked; leave it out`);
  else if (told.length !== 2)
    problems.push("givens: give exactly two of fast, slow, opposite and same");
  if (problems.length > 0) return;
  const found = pairOf(g as RingPairGivens);
  if (typeof found === "string") problems.push(found);
  else if (!found[wanted as Told])
    problems.push("givens: two equally fast that go the same way never meet");
}

function solvePair(want: Told | "first", g: RingPairGivens, reads: string[]): Proof {
  if (want !== "first") return numberAnswer((pairOf(g) as Record<Told, Q>)[want], "", reads);
  // Till they met each went what the other still has to go, so the times are as t to 5 and 20 to t.
  const square = g.after![0] * g.after![1];
  const first = Math.round(Math.sqrt(square));
  if (first * first === square) return solved({ number: first }, reads);
  return unsolved(`the square of the time is ${square}, of no whole number`, reads);
}

// --- where two on a ring can meet -------------------------------------------------------------

function gcd(a: bigint, b: bigint): bigint {
  return b === 0n ? a : gcd(b, a % b);
}

/** placesOf is at how many places two meet: while one goes p parts of the round the other goes r, prime to p. */
function placesOf(a: Q, b: Q, opposite: boolean): bigint {
  const { n: p, d: r } = div(a, b);
  if (opposite) return p + r;
  return p > r ? p - r : r - p;
}

/** ringOf is the two speeds, ways and the length, of a scene that shows them or of the givens. */
function ringOf(scene: AnyMotion | undefined, g: PlacesGivens) {
  if (g.speeds)
    return {
      speeds: g.speeds.map((v) => q(v)) as [Q, Q],
      opposite: g.ways === "opposite",
      length: g.length,
    };
  const s = scene as MotionScene;
  const [a, b] = s.movers as [MotionScene["movers"][0], MotionScene["movers"][0]];
  return {
    speeds: [dec(a.speed!), dec(b.speed!)] as [Q, Q],
    opposite: a.way !== b.way,
    length: s.length,
  };
}

const placeWants = ["places", "apart", "home", "lap"] as const;

function checkPlaces(qq: Obj, givens: unknown, scene: AnyMotion | undefined, problems: Problems) {
  const want = oneOf(qq.want, placeWants, "question.want", problems);
  if (want !== "lap" && qq.which !== undefined)
    problems.push('question.which: only want "lap" has a least and a most');
  // A ring that shows its speeds is the source of them; any other scene shows none of the givens.
  const drawn = scene !== undefined && !isHills(scene) && !isUntold(scene) && want !== "lap";
  if (drawn) {
    noGivens(givens, problems, "meet-places with the speeds of a scene");
    if (!isRing(scene)) problems.push(`track: meet-places reads a ring, not a ${trackOf(scene)}`);
    else {
      checkRing(scene, "meet-places", new Set(), problems);
      together(scene, "meet-places", problems);
      if (scene.movers.some((m) => m.start))
        problems.push("movers: meet-places is of two that start together; leave start out");
    }
  }
  const s = drawn || !scene ? undefined : readUntold(scene, "meet-places", ["ring"], problems);
  if (s) together(s, "meet-places", problems);
  if (want === "lap") checkLap(qq.which, givens, s, problems);
  else if (!drawn) checkSpeeds(want, givens, s, problems);
  if (problems.length > 0 || want === "lap") return;
  const ring = ringOf(scene, (givens ?? {}) as PlacesGivens);
  const count = placesOf(...ring.speeds, ring.opposite);
  if (count === 0n)
    problems.push("question: two equally fast that go the same way from one place never meet");
  else if (want === "apart" && count === 1n)
    problems.push("question.want: they meet at the start alone, so no other place is next to it");
}

/** checkSpeeds reads the two speeds and the ways of meet-places told by its givens. */
function checkSpeeds(
  want: string,
  givens: unknown,
  s: MotionScene | undefined,
  problems: Problems,
) {
  const example = `{"speeds": [4, 3], "ways": "opposite"${want === "apart" ? ', "length": 350' : ""}}`;
  const own = ["speeds", "ways", ...(want === "apart" ? ["length"] : [])];
  const g = readGivens(givens, own, `meet-places that asks ${want}`, example, problems);
  if (!g) return;
  list(g.speeds, "givens.speeds", problems, 2, 2).forEach((v, i) => {
    int(v, `givens.speeds[${i}]`, problems, 1, largestNumber);
  });
  oneOf(g.ways, ["opposite", "same"], "givens.ways", problems);
  if (want === "apart") int(g.length, "givens.length", problems, 1, largestNumber);
  if (s) checkRing(s, "meet-places", new Set([g.ways]), problems);
}

function checkLap(which: unknown, givens: unknown, s: MotionScene | undefined, problems: Problems) {
  const example = '{"opposite": 7, "same": 3, "lap": 6}';
  const own = ["lap", "opposite", "same"];
  const g = readGivens(givens, own, "meet-places that asks lap", example, problems);
  if (which !== undefined) oneOf(which, ["least", "most"], "question.which", problems);
  if (!g) return;
  int(g.lap, "givens.lap", problems, 1, largestNumber);
  wholes(g, ["opposite"], problems, 3);
  wholes(g, ["same"], problems);
  const told = (["opposite", "same"] as const).filter((key) => g[key] !== undefined);
  if (told.length === 0) problems.push("givens: give opposite, same or both");
  if (told.length === 2 && which !== undefined)
    problems.push("question.which: opposite and same together leave one answer; leave which out");
  if (told.join() === "same" && which === "least")
    problems.push(
      "question.which: by same alone the slower one may be as near to the faster as one likes, so there is no least",
    );
  if (s) checkRing(s, "meet-places", new Set(told), problems);
  if (problems.length > 0 || told.length < 2) return;
  if (partsOf(g as PlacesGivens).length === 0)
    problems.push("givens: no two speeds give these two numbers of places");
}

/**
 * partsOf are the speeds [p, r] that give the numbers of places, prime to each other and p the more,
 * the nearest to each other first; by same alone, which infinitely many give, the three of the slowest
 * two: of the speeds r, 1 and one and two times the number of places more are always prime to it.
 */
function partsOf({ opposite, same: behind }: PlacesGivens): [number, number][] {
  const prime = ([p, r]: [number, number]) => p > r && r > 0 && gcd(BigInt(p), BigInt(r)) === 1n;
  if (opposite !== undefined && behind !== undefined) {
    const pair: [number, number] = [(opposite + behind) / 2, (opposite - behind) / 2];
    return Number.isInteger(pair[0]) && prime(pair) ? [pair] : [];
  }
  if (opposite !== undefined)
    return Array.from({ length: opposite - 1 }, (_, i): [number, number] => [
      i + 1,
      opposite - i - 1,
    ]).filter(prime);
  return Array.from({ length: 2 * behind! + 1 }, (_, i): [number, number] => [
    behind! + i + 1,
    i + 1,
  ])
    .filter(prime)
    .slice(0, 3)
    .reverse();
}

function solveLap(which: "least" | "most" | undefined, g: PlacesGivens, reads: string[]): Proof {
  const laps = partsOf(g).map(([p, r]) => div(mul(q(g.lap!), q(p)), q(r)));
  const one =
    which === "least" ? laps[0] : which === "most" || laps.length === 1 ? laps.at(-1) : undefined;
  if (one) return numberAnswer(one, "", reads);
  const value = (x: Q): Value => (decimal(x) ? { number: number(x) } : { text: write(x) });
  return unsolved(
    `the slower one may need ${laps.slice(0, 3).map(write).join(", ")}${g.opposite === undefined || laps.length > 3 ? " and more" : ""} for a round; ask the least or the most`,
    reads,
    laps.slice(0, 10).map(value),
  );
}

// --- the questions ----------------------------------------------------------------------------

/** checkRound refuses what a question of MotionRoundQuestion cannot read, or that the givens do not tell. */
export function checkRound(
  qq: Obj,
  ask: Ask,
  givens: unknown,
  scene: AnyMotion | undefined,
  problems: Problems,
): void {
  if (ask === "lost-thing") checkLost(qq.want, givens, scene, problems);
  else if (ask === "ring-pair") checkPair(qq.want, givens, scene, problems);
  else checkPlaces(qq, givens, scene, problems);
}

export function solveRound(
  scene: AnyMotion | undefined,
  question: MotionRoundQuestion,
  givens: MotionRoundGivens,
): Proof {
  const reads = readsUntold(scene);
  if (question.ask === "lost-thing") return solveLost(question.want, givens as LostGivens, reads);
  if (question.ask === "ring-pair")
    return solvePair(question.want, givens as RingPairGivens, reads);
  const g = (givens ?? {}) as PlacesGivens;
  if (question.want === "lap") return solveLap(question.which, g, reads);
  const { speeds, opposite, length } = ringOf(scene, g);
  if (!g.speeds) reads.push("length");
  const count = placesOf(...speeds, opposite);
  const found: Found = question.want === "apart" ? div(q(length!), q(count)) : q(count);
  return numberAnswer(found, "", reads);
}
