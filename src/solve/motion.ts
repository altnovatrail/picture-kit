import {
  askedOf,
  clockText,
  endOf,
  isOpen,
  isRing,
  isUntold,
  type MotionScene,
  markTime,
  metres,
  minutesOf,
  nameOf,
  perOf,
  placeIndex,
  runWith,
  seconds,
  spanLength,
  stopsOf,
  trackOf,
  unitOf,
  velocity,
  wayOf,
} from "../kinds/motion.ts";
import {
  abs,
  add,
  at,
  cmp,
  dec,
  div,
  firstAt,
  firstNought,
  floor,
  hundredths,
  meetings,
  min,
  mod,
  mul,
  number,
  type Q,
  q,
  type Run,
  sign,
  sub,
  sumAt,
  write,
  zero,
} from "../kinds/motion-parts.ts";
import { int, isObj, largestNumber, list, type Obj, oneOf, only, type Problems } from "../read.ts";
import { listOf } from "../words.ts";
import { type AnyMotion, isHills, numberAnswer } from "./motion-parts.ts";
import {
  asksRoad,
  checkRoad,
  type MotionRoadGivens,
  type MotionRoadQuestion,
  roadMembers,
  solveRoad,
} from "./motion-road.ts";
import {
  asksRound,
  checkRound,
  type MotionRoundGivens,
  type MotionRoundQuestion,
  roundMembers,
  solveRound,
} from "./motion-round.ts";
import { noScene, type Proof, type Solver, solved, unsolved, type Value } from "./proof.ts";
import { askOf, noGivens, refOf, sceneless } from "./question.ts";

/**
 * The questions of motion: movers on a road, on a river or round a ring, worked out exactly in
 * fractions from what the picture shows — the distances its spans write, the speeds, ways and
 * starts of its movers, the times of its marks, the current and the length round —, never from
 * where it draws a thing: a distance no span writes, nor a mark's way to it, is not known. A
 * mover is named by its index or its label, a place by its label. A time is after the start of
 * the picture, in the scene's unit of time; `at` and `until` give one as a number of that unit or,
 * when the scene has a clock, as a clock time, "10:30". A time answers as a number of the
 * scene's unit, or of the unit `in` names — h, min or s —, or with `in` "clock" as a clock time,
 * a text; a distance as a number of the scene's unit, or of km or m by `in`. An answer that no
 * decimal writes, as 4/3 h, has no proof: ask it in another unit. On a road a mover stops at the
 * place at the end it goes to, but where the road is `open` at that end it goes on, so that the
 * picture needs no place at a far end; how far each place it draws is from the others it has to
 * tell. `rate`, how the picture writes a speed, changes no answer.
 *
 * Every question but pass-time and pass-length reads the `stops` of a mover: at such a place it
 * stands so long and goes on, so two may meet while one stands. A time to that place is when it
 * gets there. Every question but those two, ahead-at, in-the-middle and round-trip reads `turns`: at an end of the
 * road that is not open the mover turns and comes back, as often as it gets there. The questions
 * that do not read them refuse a mover they name that has them.
 *
 * Two movers meet when they come to one place after being apart — on a ring, a whole number of
 * laps apart —; two that set off together from one place have not met then.
 *
 * - `meet-time`: when the two movers `of` first meet, a time; `{"text": "never"}` when they never
 *   do. With `meeting`, 1 to 10, when they meet for that time, the second as 2; not proved, and never
 *   "never", where they meet fewer times.
 * - `meet-place`: how far from the place `from` they first meet, a distance: along the road, or
 *   round the ring the shorter way; `meeting` as in meet-time.
 * - `count-meetings`: how many times the two movers `of` meet up to the time `until`, a number.
 * - `all-meet`: when all the movers, three or more, first stand at one place together, a time;
 *   `{"text": "never"}` on a road where they never do.
 * - `apart-at`: how far apart the two movers `of` are at the time `at`, a distance: along the
 *   road, or round the ring the shorter way.
 * - `where-at`: how far the mover `of` is from the place `from` at the time `at`, a distance, as
 *   apart-at measures it.
 * - `arrive-time`: when the mover `of` first gets to the place `to`, a time; on a ring, to its own
 *   place after a lap; `{"text": "never"}` when it never does.
 * - `round-trip`: how long the mover `of` takes from its place to the place `to` and straight
 *   back, a time of h, min or s — on a river, with the current one way and against it the other. A
 *   stop at `to` counts in; refused where the mover stops at another place, for the scene does not
 *   tell whether it stops there again on its way back, or where it turns.
 * - `first-to`: which mover gets to the place `to` first, its label or its thing; when two get
 *   there at once it cannot be told.
 * - `ahead-at`: which mover is furthest along at the time `at`, all of them going one way — on a
 *   ring all from one place, the one that has run furthest —; when two are level it cannot be
 *   told. Refused where one of them turns.
 * - `in-the-middle`, on a road alone: what is exactly halfway between the two movers `between`. With
 *   `of`, when the mover `of`, or the point halfway between two movers `of`, [2, 3], first gets there, a
 *   time; `{"text": "never"}` when it never does. As in a meeting, it comes there after being off it: of
 *   movers that all set off from one place the start does not count. Not proved where it is there all
 *   along. Without `of`, by `want`: "place", how far the point halfway is from the place `from` at the
 *   time `at`, a distance; "speed", how far that point goes in a unit of time, a number of the scene's
 *   units and with no `in`, refused where one of the two stops, sets off later, or goes to an end of the
 *   road that is not `open`, where it would stop. Movers that turn are refused. Each of them, speed
 *   too, needs the picture to tell how far apart its places are.
 * - `laps-at`: how many whole laps of a ring the mover `of` has run at the time `at`, a number.
 *
 * Of the one value the picture shows as "?", the question that answers it:
 *
 * - `speed`: the speed of the mover `of`, in still water on a river, a number of the scene's units.
 * - `start`: when the mover `of` sets off, a time.
 * - `current`: the speed of the river's current, a number.
 * - `length`: how long the ring is round, a number.
 * - `distance`: how far apart the places `from` and `to` are, a distance — on a ring the length
 *   clockwise from `from` to `to`, as a span writes it; it answers a span with "?", or any two
 *   places the picture ties.
 *
 * What the picture shows ties its places together: a span the distance between its two places, a
 * mark of a mover whose speed and start are known the distance it has gone; and a mark ties the
 * value with "?" to the rest — a speed, a start or the current by the distance to the mark's place
 * and its time, the length round by a lap, by two movers that set off one place either way and
 * come to one place at the times their marks show, or by two spans that go round. Meetings on a
 * ring are found one after another: the count stops at 10 000, and all-meet tries the first 10 000
 * meetings of the first mover with each other one.
 *
 * All of these refuse a scene with rate "untold", which tells no speed and no distance, and one of hills.
 * The questions of MotionRoadQuestion and of MotionRoundQuestion take their numbers from the givens,
 * and read such a scene or none.
 *
 * One question reads no scene, and refuses one:
 *
 * - `mean-speed`: how far one goes in a unit of time on the whole way, all the ways together shared
 *   out over all the time; a number, proved only when it is whole. No members, no units. Givens:
 *   `legs`, 2 to 4 parts of the way, each with exactly two of `way`, `speed` and `time`, whole
 *   numbers from 1 to 10000; and `stand`, 1 to 100, how long it stood still in all, if it did. Or,
 *   where no way is told, `same`: "way", every leg as long as the others, and in each leg `speed`
 *   alone; a way, a time or a stand is refused then.
 *
 * A mover with a `length` is a train, its front at its place. Every question above refuses a scene
 * that holds one; two read it, and count from its front reaching what it passes until its end
 * leaves it. Both read the places, the spans, `open` and the movers they name, and nothing else of
 * the scene.
 *
 * - `pass-time`: how long the train `of` takes to pass one thing, a time of h, min or s, never a
 *   clock time. Exactly one of three names it. `over`, two places in either order, a bridge or a
 *   tunnel, its length by the spans: (bridge + train) / speed; with `whole` "inside", from its end
 *   being in until its front comes out, (bridge - train) / speed. `past`, one place, a post: train
 *   / speed. `by`, another mover, its length 0 if it has none: both lengths / the sum of the
 *   speeds where they go towards each other, / their difference where `of`, the faster, comes from
 *   behind. The picture shows no "?". No givens.
 * - `pass-length`: the one length the picture shows as "?", a distance: the train's own
 *   (`movers[i].length`), or with `over` the span that joins its two places, or with `by` the
 *   length of either train. `of`, and exactly one of `over`, `past` and `by`, as in pass-time, but
 *   that `by` has a length too. givens.time, 1 to 10000 whole units of the scene's time, is how long
 *   the train takes to pass it. The answer is speed x time less the length known — by `by` the sum of
 *   the speeds, or their difference, x time —, at least 1, and the scene holds the same number under
 *   its "?", or nothing is proved.
 *
 * Refused by both: `of` with no length; a place, or a mover, that the train's front has passed at
 * the start; a mover named that has a `start` above 0, `stops` or `turns`; a road that ends before the train is past —
 * leave it `open` there. Unproved: a bridge no span ties, and with "inside" a train that is not
 * shorter than the bridge.
 */
export type MotionQuestion =
  | { ask: "meet-time"; of: [Ref, Ref]; meeting?: number; in?: TimeIn }
  | { ask: "meet-place"; of: [Ref, Ref]; from: Ref; meeting?: number; in?: DistanceIn }
  | { ask: "count-meetings"; of: [Ref, Ref]; until: Moment }
  | { ask: "all-meet"; in?: TimeIn }
  | { ask: "apart-at"; of: [Ref, Ref]; at: Moment; in?: DistanceIn }
  | { ask: "where-at"; of: Ref; at: Moment; from: Ref; in?: DistanceIn }
  | { ask: "arrive-time"; of: Ref; to: Ref; in?: TimeIn }
  | { ask: "round-trip"; of: Ref; to: Ref; in?: "h" | "min" | "s" }
  | { ask: "first-to"; to: Ref }
  | { ask: "ahead-at"; at: Moment }
  | { ask: "in-the-middle"; of: Ref | [Ref, Ref]; between: [Ref, Ref]; in?: TimeIn }
  | {
      ask: "in-the-middle";
      want: "place";
      between: [Ref, Ref];
      from: Ref;
      at: Moment;
      in?: DistanceIn;
    }
  | { ask: "in-the-middle"; want: "speed"; between: [Ref, Ref] }
  | { ask: "laps-at"; of: Ref; at: Moment }
  | { ask: "speed"; of: Ref }
  | { ask: "start"; of: Ref; in?: TimeIn }
  | { ask: "current" }
  | { ask: "length" }
  | { ask: "distance"; from: Ref; to: Ref; in?: DistanceIn }
  | { ask: "pass-time"; of: Ref; over: [Ref, Ref]; whole?: "inside"; in?: LastsIn }
  | { ask: "pass-time"; of: Ref; past: Ref; in?: LastsIn }
  | { ask: "pass-time"; of: Ref; by: Ref; in?: LastsIn }
  | { ask: "pass-length"; of: Ref; over: [Ref, Ref]; in?: DistanceIn }
  | { ask: "pass-length"; of: Ref; past: Ref; in?: DistanceIn }
  | { ask: "pass-length"; of: Ref; by: Ref; in?: DistanceIn }
  | { ask: "mean-speed" }
  | MotionRoadQuestion
  | MotionRoundQuestion;

/** The givens of motion: of pass-length and mean-speed, or of a question that reads no speed in a scene. */
export type MotionGivens = MotionTimes | MotionRoadGivens | MotionRoundGivens;

/**
 * The givens of two questions: time, of pass-length alone, how many whole units of the scene's time, 1 to
 * 10000, the train takes from its front reaching what it passes until its end leaves it; and legs,
 * stand and same, of mean-speed alone, which says what they are.
 */
export type MotionTimes = {
  time?: number;
  legs?: MotionLeg[];
  stand?: number;
  same?: "way";
};

/** A part of a way: two of how long it is, how fast it is gone and how long it takes, or speed alone. */
export type MotionLeg = { way?: number; speed?: number; time?: number };

/** A mover or a place: its index or its label. */
type Ref = number | string;
/** A time: a number of the scene's unit after its start, or a clock time. */
type Moment = number | string;
type TimeIn = LastsIn | "clock";
type LastsIn = "h" | "min" | "s";
type DistanceIn = "km" | "m";

const members = {
  "meet-time": ["of", "meeting", "in"],
  "meet-place": ["of", "from", "meeting", "in"],
  "count-meetings": ["of", "until"],
  "all-meet": ["in"],
  "apart-at": ["of", "at", "in"],
  "where-at": ["of", "at", "from", "in"],
  "arrive-time": ["of", "to", "in"],
  "round-trip": ["of", "to", "in"],
  "first-to": ["to"],
  "ahead-at": ["at"],
  "in-the-middle": ["of", "between", "want", "from", "at", "in"],
  "laps-at": ["of", "at"],
  speed: ["of"],
  start: ["of", "in"],
  current: [],
  length: [],
  distance: ["from", "to", "in"],
  "pass-time": ["of", "over", "past", "by", "whole", "in"],
  "pass-length": ["of", "over", "past", "by", "in"],
  "mean-speed": [],
  ...roadMembers,
  ...roundMembers,
} as const;
type Ask = keyof typeof members;

/** The most meetings counted or tried. */
const bound = 10_000;
/** The last meeting a question asks. */
const meetingMost = 10;
const legMost = 4;
const standMost = 100;

const timeIns = ["h", "min", "s", "clock"] as const;
const distanceIns = ["km", "m"] as const;

// --- what the picture ties --------------------------------------------------------------------

/** Ties keeps which places the picture ties together and how far apart: a union of offsets. */
class Ties {
  private readonly parent: number[];
  private readonly off: Q[];
  private readonly ring: Q | undefined;
  constructor(size: number, ring: Q | undefined) {
    this.ring = ring;
    this.parent = Array.from({ length: size }, (_, i) => i);
    this.off = Array.from({ length: size }, () => zero);
  }
  private root(i: number): { root: number; off: Q } {
    let off = zero;
    let at = i;
    while (this.parent[at] !== at) {
      off = add(off, this.off[at]!);
      at = this.parent[at]!;
    }
    return { root: at, off };
  }
  /** join ties j to i: j stands delta from i, to the right or clockwise. */
  join(i: number, j: number, delta: Q): void {
    const a = this.root(i);
    const b = this.root(j);
    if (a.root === b.root) return;
    this.parent[b.root] = a.root;
    this.off[b.root] = sub(add(a.off, delta), b.off);
  }
  /** gap is how far j stands from i, to the right or clockwise round the ring; undefined if not tied. */
  gap(i: number, j: number): Q | undefined {
    const a = this.root(i);
    const b = this.root(j);
    if (a.root !== b.root) return undefined;
    const d = sub(b.off, a.off);
    return this.ring ? mod(d, this.ring) : d;
  }
}

/** Known is what the picture tells of a scene: every value it shows, and the one with "?" worked out. */
type Known = {
  ring?: Q;
  current?: Q;
  speeds: (Q | undefined)[];
  starts: (Q | undefined)[];
  ties: Ties;
  /** used are the movers whose marks the picture's ties took. */
  used: Set<number>;
  /** why the value with "?" could not be worked out, if it could not. */
  why?: string;
};

/** travel is how far a mover goes from place i to place j its way: on a ring a lap when they are one. */
function travel(s: MotionScene, k: Known, m: number, from: number, to: number): Q | undefined {
  const gap = k.ties.gap(from, to);
  if (gap === undefined) return undefined;
  const way = wayOf(s.movers[m]!.way);
  if (!k.ring) return sign(gap) === way ? abs(gap) : undefined;
  const along = way > 0 ? gap : mod(sub(zero, gap), k.ring);
  return sign(along) === 0 ? k.ring : along;
}

/** onWayBack tells whether a mover that turns gets to a place only once it has turned: from where it starts, or behind. */
function onWayBack(s: MotionScene, m: number, place: number): boolean {
  const mover = s.movers[m]!;
  return mover.turns === true && (place - placeIndex(s, mover.from)) * wayOf(mover.way) <= 0;
}

/** stoodBefore is how long a mover has stood on its way when it first gets to a place. */
function stoodBefore(s: MotionScene, m: number, place: number): Q {
  const way = wayOf(s.movers[m]!.way);
  const passed = stopsOf(s, m).filter((p) => (place - placeIndex(s, p.at)) * way > 0);
  return q(passed.reduce((all, p) => all + p.for, 0));
}

/** markGap is how far the mover of a mark has gone to its place, if the picture ties them. */
function markGap(s: MotionScene, k: Known, j: number): Q | undefined {
  const mk = s.marks![j]!;
  const [from, to] = [placeIndex(s, s.movers[mk.mover]!.from), placeIndex(s, mk.at)];
  if (!onWayBack(s, mk.mover, to)) return travel(s, k, mk.mover, from, to);
  const end = endOf(s, mk.mover);
  const [there, back] = [k.ties.gap(from, end), k.ties.gap(end, to)];
  return there && back && add(abs(there), abs(back));
}

/** goneFor is how long the mover of a mark has been going when it gets to its place, its stands left out. */
function goneFor(s: MotionScene, k: Known, j: number, time: Q): Q {
  const mk = s.marks![j]!;
  return sub(sub(time, k.starts[mk.mover]!), stoodBefore(s, mk.mover, placeIndex(s, mk.at)));
}

/** ownVelocity is a mover's signed velocity from what is known, if it is. */
function knownVelocity(s: MotionScene, k: Known, i: number): Q | undefined {
  const own = k.speeds[i];
  if (own === undefined) return undefined;
  if (trackOf(s) === "river" && k.current === undefined) return undefined;
  return velocity(s, i, own, k.current);
}

/** tieMarks ties the place of every mark whose mover's speed and start are known to its start. */
function tieMarks(s: MotionScene, k: Known, times: (Q | undefined)[]): void {
  (s.marks ?? []).forEach((mk, j) => {
    const u = knownVelocity(s, k, mk.mover);
    const t = times[j];
    if (u === undefined || k.starts[mk.mover] === undefined || t === undefined) return;
    const [from, to] = [placeIndex(s, s.movers[mk.mover]!.from), placeIndex(s, mk.at)];
    const run = mul(u, goneFor(s, k, j, t));
    if (onWayBack(s, mk.mover, to)) tieBack(s, k, mk.mover, to, run);
    else k.ties.join(from, to, run);
    k.used.add(mk.mover);
  });
}

/**
 * tieBack ties a place a mover comes to on its way back, having gone run in all: of the way to the
 * end, the way back from it and where the place lies from the start, one known gives the others.
 */
function tieBack(s: MotionScene, k: Known, m: number, place: number, run: Q): void {
  const [from, end] = [placeIndex(s, s.movers[m]!.from), endOf(s, m)];
  const behind = k.ties.gap(from, place);
  const there = k.ties.gap(from, end);
  const back = k.ties.gap(end, place);
  if (behind) k.ties.join(from, end, div(add(run, behind), q(2)));
  else if (there) k.ties.join(from, place, sub(add(there, there), run));
  else if (back) k.ties.join(from, end, add(run, back));
}

/** lengthOf works out the length round from a lap, two ways to one place, or two spans that go round. */
function lengthOf(s: MotionScene, k: Known, times: (Q | undefined)[]): Q | undefined {
  const gone = (j: number) => {
    const mk = s.marks![j]!;
    const u = knownVelocity(s, k, mk.mover)!;
    return mul(abs(u), sub(times[j]!, k.starts[mk.mover]!));
  };
  const marks = s.marks ?? [];
  for (const [j, mk] of marks.entries())
    if (mk.at === s.movers[mk.mover]!.from) {
      k.used.add(mk.mover);
      return gone(j);
    }
  for (const [j, a] of marks.entries())
    for (const [l, b] of marks.entries()) {
      const ma = s.movers[a.mover]!;
      const mb = s.movers[b.mover]!;
      if (j < l && a.at === b.at && ma.from === mb.from && ma.way !== mb.way) {
        k.used.add(a.mover).add(b.mover);
        return add(gone(j), gone(l));
      }
    }
  const spans = s.spans ?? [];
  for (const [i, x] of spans.entries())
    for (const y of spans.slice(i + 1))
      if (x.from === y.to && x.to === y.from)
        return add(spanLength(s, i), spanLength(s, spans.indexOf(y)));
  return undefined;
}

/** tieSpans ties the two places of every span but the one that shows "?". */
function tieSpans(s: MotionScene, ties: Ties): void {
  const asked = askedOf(s);
  (s.spans ?? []).forEach((sp, i) => {
    if (asked?.what === "span" && asked.index === i) return;
    const a = placeIndex(s, sp.from);
    const b = placeIndex(s, sp.to);
    ties.join(a, b, isRing(s) ? spanLength(s, i) : q(s.places[b]!.at - s.places[a]!.at));
  });
}

/**
 * knownOf works out what the picture tells: the places its spans and marks tie, and the one value
 * it shows as "?" from them.
 */
function knownOf(s: MotionScene): Known {
  const asked = askedOf(s);
  const isAsk = (what: string, i?: number) =>
    asked !== undefined &&
    asked.what === what &&
    (!("mover" in asked) || asked.mover === i) &&
    (!("index" in asked) || asked.index === i);
  const times = (s.marks ?? []).map((_, j) => (isAsk("mark", j) ? undefined : markTime(s, j)));
  const k: Known = {
    speeds: s.movers.map((m, i) => (isAsk("speed", i) ? undefined : dec(m.speed!))),
    starts: s.movers.map((m, i) => (isAsk("start", i) ? undefined : dec(m.start ?? 0))),
    ties: new Ties(s.places.length, undefined),
    used: new Set(),
  };
  if (s.current && !isAsk("current")) k.current = dec(s.current.speed!);
  if (isRing(s)) {
    const ring = isAsk("length") ? lengthOf(s, k, times) : q(s.length!);
    if (ring === undefined) return { ...k, why: "the picture does not tell how long the ring is" };
    k.ring = ring;
    k.ties = new Ties(s.places.length, ring);
  }
  tieSpans(s, k.ties);
  tieMarks(s, k, times);
  // A mark on a way back may wait for the tie of a mark after it.
  if (s.movers.some((m) => m.turns)) tieMarks(s, k, times);
  if (asked && (asked.what === "speed" || asked.what === "start" || asked.what === "current")) {
    const which = (s.marks ?? []).flatMap((mk, j) =>
      asked.what === "current" || ("mover" in asked && mk.mover === asked.mover) ? [j] : [],
    );
    const j = which.find((x) => markGap(s, k, x) !== undefined);
    if (j === undefined) {
      const what =
        asked.what === "current"
          ? "the current"
          : `the ${asked.what} of ${nameOf(s, (asked as { mover: number }).mover)}`;
      return { ...k, why: `the picture does not tell ${what}: no mark of it ties to its place` };
    }
    const mk = s.marks![j]!;
    const m = s.movers[mk.mover]!;
    const gap = markGap(s, k, j)!;
    const with_ = trackOf(s) === "river" && m.way === s.current!.way;
    if (asked.what === "start") {
      const u = knownVelocity(s, k, mk.mover)!;
      const stood = stoodBefore(s, mk.mover, placeIndex(s, mk.at));
      k.starts[mk.mover] = sub(sub(times[j]!, stood), div(gap, abs(u)));
    } else {
      const speed = div(gap, goneFor(s, k, j, times[j]!));
      if (asked.what === "speed") {
        const c = k.current ?? zero;
        k.speeds[mk.mover] =
          trackOf(s) === "river" ? (with_ ? sub(speed, c) : add(speed, c)) : speed;
      } else {
        const own = k.speeds[mk.mover]!;
        k.current = with_ ? sub(speed, own) : sub(own, speed);
      }
    }
    tieMarks(s, k, times);
  }
  return k;
}

// --- reading the question --------------------------------------------------------------------

function moverRef(
  ref: unknown,
  s: MotionScene,
  path: string,
  problems: Problems,
): number | undefined {
  return refOf(
    ref,
    s.movers.map((m) => m.label),
    "movers",
    path,
    problems,
  );
}

function placeRef(
  ref: unknown,
  s: MotionScene,
  path: string,
  problems: Problems,
): number | undefined {
  return refOf(
    ref,
    s.places.map((p) => p.label),
    "places",
    path,
    problems,
  );
}

function pairRef(
  value: unknown,
  s: MotionScene,
  problems: Problems,
  path = "question.of",
): [number, number] | undefined {
  if (!Array.isArray(value) || value.length !== 2) {
    problems.push(`${path}: must be two movers, as [0, 1] or ["Tom", "Ann"]`);
    return undefined;
  }
  const a = moverRef(value[0], s, `${path}[0]`, problems);
  const b = moverRef(value[1], s, `${path}[1]`, problems);
  if (a === undefined || b === undefined) return undefined;
  if (a === b) {
    problems.push(`${path}: must be two movers, not one twice`);
    return undefined;
  }
  return [a, b];
}

/** momentOf reads a time: a number of the scene's unit, or a clock time when it has a clock. */
function momentOf(value: unknown, s: MotionScene, path: string, problems: Problems): Q | undefined {
  if (typeof value === "number") {
    if (!hundredths(value) || value < 0) {
      problems.push(
        `${path}: must be a time of ${perOf(s)} after the start, 0 or more, with at most two decimals`,
      );
      return undefined;
    }
    return dec(value);
  }
  if (typeof value === "string" && s.clock !== undefined && /^\d{1,2}:\d\d$/.test(value)) {
    const [hours, minutes] = value.split(":").map((x) => Number(x)) as [number, number];
    const after = hours * 60 + minutes - minutesOf(s.clock);
    if (hours > 23 || minutes > 59 || after < 0) {
      problems.push(`${path}: must be a clock time from ${s.clock} on`);
      return undefined;
    }
    return div(mul(q(after), q(60)), q(seconds[perOf(s)]));
  }
  problems.push(
    `${path}: must be a number of ${perOf(s)} after the start${s.clock ? ', or a clock time, as "10:30"' : ""}`,
  );
  return undefined;
}

/** what the "?" of a scene stands for, in words, and the question that answers it. */
function askWords(s: MotionScene): { words: string; ask: string } | undefined {
  const a = askedOf(s);
  if (!a) return undefined;
  if (a.what === "speed") return { words: `the speed of ${nameOf(s, a.mover)}`, ask: "speed" };
  if (a.what === "start") return { words: `when ${nameOf(s, a.mover)} sets off`, ask: "start" };
  if (a.what === "train") return { words: `how long ${nameOf(s, a.mover)} is`, ask: "pass-length" };
  if (a.what === "current") return { words: "the current", ask: "current" };
  if (a.what === "length") return { words: "the length round", ask: "length" };
  if (a.what === "span") {
    const sp = s.spans![a.index]!;
    const ask = s.movers.some((m) => m.length !== undefined) ? "pass-length" : "distance";
    return { words: `the distance from ${sp.from} to ${sp.to}`, ask };
  }
  const mk = s.marks![a.index]!;
  return { words: `when ${nameOf(s, mk.mover)} gets to ${mk.at}`, ask: "arrive-time" };
}

/** answersAsk tells whether a question answers the value the picture shows as "?". */
function answersAsk(s: MotionScene, ask: Ask, q: Obj): boolean {
  const a = askedOf(s)!;
  const mover = (ref: unknown) => moverRef(ref, s, "", []);
  const place = (ref: unknown) => placeRef(ref, s, "", []);
  if (a.what === "speed" || a.what === "start") return ask === a.what && mover(q.of) === a.mover;
  if (a.what === "train")
    return (
      ask === "pass-length" &&
      (mover(q.of) === a.mover || (q.by !== undefined && mover(q.by) === a.mover))
    );
  if (a.what === "current" || a.what === "length") return ask === a.what;
  if (a.what === "span" && ask === "pass-length" && q.over !== undefined) {
    const sp = s.spans![a.index]!;
    const ends = bridgeOf(q.over, s, []);
    return ends !== undefined && [sp.from, sp.to].every((p) => ends.includes(placeIndex(s, p)));
  }
  if (a.what === "span") {
    if (ask !== "distance") return false;
    const sp = s.spans![a.index]!;
    const ends = [place(q.from), place(q.to)];
    const want = [placeIndex(s, sp.from), placeIndex(s, sp.to)];
    if (isRing(s)) return ends[0] === want[0] && ends[1] === want[1];
    return (
      (ends[0] === want[0] && ends[1] === want[1]) || (ends[0] === want[1] && ends[1] === want[0])
    );
  }
  const mk = s.marks![a.index]!;
  return ask === "arrive-time" && mover(q.of) === mk.mover && place(q.to) === placeIndex(s, mk.at);
}

function checkIn(ask: Ask, value: unknown, s: MotionScene, problems: Problems): void {
  if (value === undefined) return;
  const distance =
    ask === "meet-place" ||
    ask === "apart-at" ||
    ask === "where-at" ||
    ask === "distance" ||
    ask === "pass-length";
  const ins: readonly string[] = distance
    ? distanceIns
    : ask === "round-trip" || ask === "pass-time"
      ? ["h", "min", "s"]
      : timeIns;
  if (typeof value !== "string" || !ins.includes(value)) {
    problems.push(`question.in: must be one of ${ins.join(", ")}`);
    return;
  }
  if (value === "clock" && s.clock === undefined)
    problems.push("question.in: the scene has no clock; ask a time in h, min or s");
}

const passes: readonly string[] = ["pass-time", "pass-length"];

/** bridgeOf reads the two places of over, a bridge, in the order given. */
function bridgeOf(
  value: unknown,
  s: MotionScene,
  problems: Problems,
): [number, number] | undefined {
  if (!Array.isArray(value) || value.length !== 2) {
    problems.push('question.over: must be the two ends of a bridge, as ["A", "B"]');
    return undefined;
  }
  const a = placeRef(value[0], s, "question.over[0]", problems);
  const b = placeRef(value[1], s, "question.over[1]", problems);
  if (a === undefined || b === undefined) return undefined;
  if (a === b) {
    problems.push("question.over: must be two places, not one twice");
    return undefined;
  }
  return [a, b];
}

/** checkTime reads the givens of pass-length, how long the train takes. */
function checkTime(givens: unknown, problems: Problems): void {
  if (!isObj(givens)) {
    problems.push('givens: must give how long the train takes, as {"time": 20}');
    return;
  }
  only(givens, ["time"], "givens", problems, "the givens of pass-length");
  int(givens.time, "givens.time", problems, 1, largestNumber);
}

/** checkLegs reads the givens of mean-speed: each part of the way by two of its three numbers. */
function checkLegs(givens: unknown, problems: Problems): void {
  if (!isObj(givens)) {
    problems.push(
      'givens: must give the parts of the way, as {"legs": [{"way": 60, "speed": 20}, …]}',
    );
    return;
  }
  only(givens, ["legs", "stand", "same"], "givens", problems, "the givens of mean-speed");
  const same = givens.same !== undefined;
  if (same && givens.same !== "way") problems.push('givens.same: must be "way", or left out');
  if (same && givens.stand !== undefined)
    problems.push("givens.stand: where no way is told, a stand leaves the mean open; leave it out");
  else if (givens.stand !== undefined) int(givens.stand, "givens.stand", problems, 1, standMost);
  list(givens.legs, "givens.legs", problems, 2, legMost).forEach((leg, i) => {
    const path = `givens.legs[${i}]`;
    if (!isObj(leg)) {
      problems.push(`${path}: must be a part of the way, as {"way": 60, "speed": 20}`);
      return;
    }
    only(leg, ["way", "speed", "time"], path, problems, "a leg");
    const told = (["way", "speed", "time"] as const).filter((key) => leg[key] !== undefined);
    if (same && told.join() !== "speed")
      problems.push(`${path}: where the ways are the same, give its speed alone`);
    else if (!same && told.length !== 2)
      problems.push(`${path}: give exactly two of way, speed and time`);
    for (const key of told) int(leg[key], `${path}.${key}`, problems, 1, largestNumber);
  });
}

/** ahead is how far along a mover's way a place, given by where it is, lies before its front. */
function ahead(s: MotionScene, i: number, place: number): number {
  const m = s.movers[i]!;
  return (place - s.places[placeIndex(s, m.from)]!.at) * wayOf(m.way);
}

/** goesOn tells whether the road lets a mover's front go so far on from its place. */
function goesOn(s: MotionScene, i: number, far: Q): boolean {
  const way = s.movers[i]!.way as "left" | "right";
  const end = s.places[way === "right" ? s.places.length - 1 : 0]!.at;
  return isOpen(s, way) || cmp(far, q(ahead(s, i, end))) <= 0;
}

/** checkBy refuses two movers that never pass, or of which one has begun to, or that the road stops. */
function checkBy(s: MotionScene, i: number, by: unknown, problems: Problems): void {
  const j = moverRef(by, s, "question.by", problems);
  if (j === undefined) return;
  if (j === i) {
    problems.push("question.by: must be another mover than of");
    return;
  }
  const [a, b] = [s.movers[i]!, s.movers[j]!];
  const [va, vb] = [dec(a.speed!), dec(b.speed!)];
  const gap = ahead(s, i, s.places[placeIndex(s, b.from)]!.at);
  const [who, other] = [nameOf(s, i), nameOf(s, j)];
  const before = problems.length;
  notLate(s, j, problems);
  const along = a.way === b.way;
  if (gap < 0)
    problems.push(
      `question.by: ${other} is behind ${who}, which never comes to it; name one ahead`,
    );
  else if (along && cmp(va, vb) <= 0)
    problems.push(
      `question.by: ${who} goes the same way as ${other} and no faster, so it never passes it`,
    );
  else if (along && gap < (b.length ?? 0))
    problems.push(
      `question.by: the front of ${who} is beside ${other} already; set ${other} further ahead`,
    );
  if (problems.length > before) return;
  const lengths = q(a.length! + (along ? 0 : (b.length ?? 0)));
  const done = div(add(q(gap), lengths), along ? sub(va, vb) : add(va, vb));
  for (const [k, v] of [
    [i, va],
    [j, vb],
  ] as const)
    if (!goesOn(s, k, mul(v, done)))
      problems.push(
        `open: the road ends before they are past each other; a road open ${s.movers[k]!.way} runs on`,
      );
}

/** notLate refuses a mover that sets off later, stops or turns: a pass counts from its front reaching a thing. */
function notLate(s: MotionScene, i: number, problems: Problems): void {
  for (const key of ["stops", "turns"] as const)
    if (s.movers[i]![key] !== undefined)
      problems.push(
        `movers[${i}].${key}: a pass takes a mover that goes straight on; leave ${key} out`,
      );
  if (s.movers[i]!.start)
    problems.push(`movers[${i}].start: a pass takes as long whenever it begins; leave start out`);
}

/** checkPass reads what a train passes, and whether it comes to it and gets past it. */
function checkPass(s: MotionScene, ask: Ask, qq: Obj, problems: Problems): void {
  const what = members[ask].filter((k) => ["over", "past", "by"].includes(k));
  const given = what.filter((k) => qq[k] !== undefined);
  if (given.length !== 1) problems.push(`question: give exactly one of ${listOf(what)}`);
  if (qq.whole !== undefined && (qq.whole !== "inside" || qq.over === undefined))
    problems.push('question.whole: must be "inside", with over alone');
  const i = moverRef(qq.of, s, "question.of", problems);
  if (i === undefined || given.length !== 1) return;
  const m = s.movers[i]!;
  if (m.length === undefined) {
    problems.push(`question.of: ${nameOf(s, i)} has no length; give movers[${i}] one`);
    return;
  }
  notLate(s, i, problems);
  if (qq.by !== undefined) {
    checkBy(s, i, qq.by, problems);
    const by = moverRef(qq.by, s, "question.by", []);
    if (ask === "pass-length" && by !== undefined && s.movers[by]!.length === undefined)
      problems.push(`question.by: ${nameOf(s, by)} has no length; give movers[${by}] one`);
    return;
  }
  const over = qq.over !== undefined;
  const path = over ? "question.over" : "question.past";
  const place = over ? undefined : placeRef(qq.past, s, path, problems);
  const ends = over ? bridgeOf(qq.over, s, problems) : place === undefined ? undefined : [place];
  if (!ends) return;
  const far = ends.map((p) => ahead(s, i, s.places[p]!.at));
  const behind = ends.find((_, k) => far[k]! < 0);
  if (behind !== undefined)
    problems.push(
      `${path}: ${s.places[behind]!.label} is behind the front of ${nameOf(s, i)} at the start; name what is ahead`,
    );
  else if (qq.whole === undefined && !goesOn(s, i, q(Math.max(...far) + m.length)))
    problems.push(
      `open: the road ends before ${nameOf(s, i)} is past; a road open ${m.way} runs on`,
    );
}

/** checkMiddle reads what is to be halfway between two movers, or what is asked of the point there. */
function checkMiddle(s: MotionScene, qq: Obj, problems: Problems): void {
  if (trackOf(s) !== "road") {
    problems.push(`track: in-the-middle is asked on a road, not on a ${trackOf(s)}`);
    return;
  }
  const ends = pairRef(qq.between, s, problems, "question.between");
  const named = [...(ends ?? [])];
  const place = qq.want === "place";
  if (qq.of !== undefined) {
    for (const key of ["want", "from", "at"])
      if (qq[key] !== undefined)
        problems.push(`question.${key}: with of the time is asked; leave ${key} out`);
    checkIn("meet-time", qq.in, s, problems);
    const one = Array.isArray(qq.of)
      ? pairRef(qq.of, s, problems)
      : moverRef(qq.of, s, "question.of", problems);
    const of = one === undefined ? [] : [one].flat();
    if (of.some((i) => named.includes(i)))
      problems.push("question.of: names a mover of between; name another");
    named.push(...of);
  } else if (oneOf(qq.want, ["place", "speed"], "question.want", problems) && place) {
    placeRef(qq.from, s, "question.from", problems);
    momentOf(qq.at, s, "question.at", problems);
    checkIn("meet-place", qq.in, s, problems);
  } else
    for (const key of ["from", "at", "in"])
      if (qq[key] !== undefined)
        problems.push(`question.${key}: a speed has none; leave ${key} out`);
  for (const i of new Set(named)) {
    const m = s.movers[i]!;
    if (m.turns)
      problems.push(`movers[${i}].turns: in-the-middle reads no mover that turns; leave turns out`);
    if (qq.want !== "speed") continue;
    if (m.stops || m.start)
      problems.push(
        `movers[${i}]: ${nameOf(s, i)} does not go all the time, so the middle has no one speed`,
      );
    if (!isOpen(s, m.way as "left" | "right"))
      problems.push(
        `open: ${nameOf(s, i)} stops at the end of the road, so the middle has no one speed; a road open ${m.way} runs on`,
      );
  }
}

/** checkTold refuses a question that reads no speed in a scene, and a scene that shows a "?" to it. */
function checkTold(
  question: unknown,
  givens: unknown,
  scene: AnyMotion | undefined,
  problems: Problems,
): void {
  const read = askOf(question, members, problems);
  if (!read) return;
  const { q: qq, ask } = read;
  const shown = scene && !isHills(scene) && askWords(scene);
  if (shown)
    problems.push(`question.ask: the picture shows "?" for ${shown.words}; ask ${shown.ask} of it`);
  if (asksRoad(ask)) checkRoad(qq, ask, givens, scene, problems);
  else if (asksRound(ask)) checkRound(qq, ask, givens, scene, problems);
}

function check(question: unknown, givens: unknown, scene: AnyMotion | undefined): string[] {
  const problems: Problems = [];
  const asks = isObj(question) ? question.ask : undefined;
  if (asksRoad(asks) || asksRound(asks)) {
    checkTold(question, givens, scene, problems);
    return problems;
  }
  if (asks === "pass-length") checkTime(givens, problems);
  else if (asks === "mean-speed") checkLegs(givens, problems);
  else noGivens(givens, problems);
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q: qq, ask } = read;
  if (ask === "mean-speed") {
    if (scene) problems.push("scene: mean-speed reads the legs of the givens, and no scene");
    return problems;
  }
  if (!scene) {
    sceneless(ask, "a scene of motion", problems);
    return problems;
  }
  if (isHills(scene)) {
    problems.push(`hills: ${ask} reads movers, and a road of hills has none`);
    return problems;
  }
  const s = scene;
  if (isUntold(s)) {
    problems.push(`rate: ${ask} needs the speeds and distances, and rate "untold" gives none`);
    return problems;
  }
  const before = problems.length;
  if (ask !== "in-the-middle") checkIn(ask, qq.in, s, problems);
  if (ask === "in-the-middle") checkMiddle(s, qq, problems);
  else if (passes.includes(ask)) checkPass(s, ask, qq, problems);
  else if ((members[ask] as readonly string[]).includes("of")) {
    if (["meet-time", "meet-place", "count-meetings", "apart-at"].includes(ask))
      pairRef(qq.of, s, problems);
    else moverRef(qq.of, s, "question.of", problems);
  }
  if (qq.meeting !== undefined) int(qq.meeting, "question.meeting", problems, 1, meetingMost);
  const plain = ask !== "in-the-middle";
  for (const key of ["from", "to"] as const)
    if (plain && (members[ask] as readonly string[]).includes(key))
      placeRef(qq[key], s, `question.${key}`, problems);
  if (plain && (members[ask] as readonly string[]).includes("at"))
    momentOf(qq.at, s, "question.at", problems);
  if (ask === "count-meetings") {
    const until = momentOf(qq.until, s, "question.until", problems);
    if (until !== undefined && sign(until) === 0)
      problems.push("question.until: must be after the start");
  }
  if (problems.length > before) return problems;
  const train = s.movers.findIndex((m) => m.length !== undefined);
  if (train >= 0 && !passes.includes(ask)) {
    problems.push(
      `movers[${train}].length: ${ask} takes every mover for a point; ask pass-time or pass-length of a train, or leave its length out`,
    );
    return problems;
  }
  const ring = isRing(s);
  if (ask === "laps-at" && !ring) problems.push("question.ask: laps-at counts the laps of a ring");
  if (ask === "round-trip" && ring)
    problems.push("question.ask: round-trip goes along a road or a river and back");
  if (ask === "all-meet" && s.movers.length < 3)
    problems.push("question.ask: all-meet needs three movers or more; ask meet-time of two");
  const turner = s.movers.findIndex((m) => m.turns);
  if (ask === "ahead-at" && turner >= 0)
    problems.push(`movers[${turner}].turns: one that turns comes back, so none is furthest along`);
  if (ask === "ahead-at" || ask === "all-meet" || ask === "first-to") {
    if (s.movers.length < 2) problems.push(`question.ask: ${ask} needs two movers or more`);
  }
  if (ask === "ahead-at") {
    if (new Set(s.movers.map((m) => m.way)).size > 1)
      problems.push("question.ask: ahead-at needs every mover going one way");
    if (ring && new Set(s.movers.map((m) => m.from)).size > 1)
      problems.push(
        "question.ask: ahead-at on a ring needs every mover setting off from one place",
      );
  }
  if (ask === "round-trip" && !ring) {
    const m = moverRef(qq.of, s, "", [])!;
    const to = placeRef(qq.to, s, "", [])!;
    const from = placeIndex(s, s.movers[m]!.from);
    if ((to - from) * wayOf(s.movers[m]!.way) <= 0)
      problems.push(
        `question.to: ${s.places[to]!.label} is not ahead of ${nameOf(s, m)}; name a place it goes to`,
      );
    if (s.movers[m]!.turns)
      problems.push(`movers[${m}].turns: round-trip comes back from question.to; leave turns out`);
    if (s.movers[m]!.stops?.some((p) => placeIndex(s, p.at) !== to))
      problems.push(
        `movers[${m}].stops: round-trip reads a stop at question.to alone; at another place it may stop again on its way back`,
      );
  }
  if (ask === "distance" && placeRef(qq.from, s, "", []) === placeRef(qq.to, s, "", []))
    problems.push("question.to: must be another place than from");
  const shown = askWords(s);
  if (shown && !answersAsk(s, ask, qq))
    problems.push(`question.ask: the picture shows "?" for ${shown.words}; ask ${shown.ask} of it`);
  const own = ["speed", "start", "current", "length"].includes(ask);
  if (own && (!shown || shown.ask !== ask))
    problems.push(
      `question.ask: ${ask} asks what the picture shows as "?", and it shows no "?" there`,
    );
  if (ask === "pass-length" && !shown)
    problems.push(
      'question.ask: pass-length asks the length the picture shows as "?", and none is',
    );
  if (ask === "current" && trackOf(s) !== "river")
    problems.push("question.ask: only a river has a current");
  return problems;
}

// --- answers ----------------------------------------------------------------------------------

function timeAnswer(s: MotionScene, t: Q, unit: TimeIn | undefined, reads: string[]): Proof {
  if (unit === "clock") {
    const minutes = add(q(minutesOf(s.clock!)), div(mul(t, q(seconds[perOf(s)])), q(60)));
    if (minutes.d !== 1n)
      return unsolved(`it is ${write(minutes)} minutes after midnight, not a whole minute`, reads);
    return solved({ text: clockText(Number(minutes.n)) }, reads);
  }
  const to = unit ?? perOf(s);
  return numberAnswer(div(mul(t, q(seconds[perOf(s)])), q(seconds[to])), to, reads);
}

function distanceAnswer(
  s: MotionScene,
  d: Q,
  unit: DistanceIn | undefined,
  reads: string[],
): Proof {
  const to = unit ?? unitOf(s);
  return numberAnswer(div(mul(d, q(metres[unitOf(s)])), q(metres[to])), to, reads);
}

/** Model is what the solver works from: every place and run the picture tells. */
type Model = { pos: Q[]; runs: Run[]; own: Q[]; ring?: Q; current?: Q };

function modelOf(s: MotionScene, k: Known): Model | string {
  const pos: Q[] = [];
  for (let i = 0; i < s.places.length; i++) {
    const g = k.ties.gap(0, i);
    if (g === undefined)
      return `the picture does not tell how far ${s.places[i]!.label} is from ${s.places[0]!.label}`;
    pos.push(g);
  }
  const runs = s.movers.map((_, i) =>
    runWith(s, i, (p) => pos[p]!, k.speeds[i]!, k.starts[i]!, k.current),
  );
  return {
    pos,
    runs,
    own: k.speeds.map((v) => v!),
    ...(k.ring ? { ring: k.ring } : {}),
    ...(k.current ? { current: k.current } : {}),
  };
}

/** apart is how far apart two places are: along the road, or round the ring the shorter way. */
function apart(m: Model, x: Q, y: Q): Q {
  if (!m.ring) return abs(sub(x, y));
  const d = mod(sub(x, y), m.ring);
  return min(d, sub(m.ring, d));
}

/** nameValue is a mover as an answer: its label, or its thing. */
function nameValue(s: MotionScene, i: number): Value {
  const m = s.movers[i]!;
  return m.label !== undefined ? { text: m.label } : { thing: m.thing };
}

function solveAsked(s: MotionScene, question: MotionQuestion, k: Known, reads: string[]): Proof {
  const q0 = question as Record<string, unknown>;
  if (question.ask === "speed") {
    const i = moverRef(q0.of, s, "", [])!;
    return numberAnswer(k.speeds[i]!, `${unitOf(s)}/${perOf(s)}`, reads);
  }
  if (question.ask === "start") {
    const i = moverRef(q0.of, s, "", [])!;
    return timeAnswer(s, k.starts[i]!, question.in, reads);
  }
  if (question.ask === "current")
    return numberAnswer(k.current!, `${unitOf(s)}/${perOf(s)}`, reads);
  return numberAnswer(k.ring!, unitOf(s), reads);
}

function solveDistance(
  s: MotionScene,
  question: Extract<MotionQuestion, { ask: "distance" }>,
  k: Known,
  reads: string[],
): Proof {
  const a = placeRef(question.from, s, "", [])!;
  const b = placeRef(question.to, s, "", [])!;
  const gap = k.ties.gap(a, b);
  if (gap === undefined)
    return unsolved(
      `the picture does not tell how far ${s.places[a]!.label} is from ${s.places[b]!.label}`,
      reads,
    );
  return distanceAnswer(s, k.ring ? gap : abs(gap), question.in, reads);
}

/** solvePass answers how long a train takes to pass a thing, or the length the picture asks. */
function solvePass(
  s: MotionScene,
  question: Extract<MotionQuestion, { ask: "pass-time" | "pass-length" }>,
  time: number,
): Proof {
  const i = moverRef(question.of, s, "", [])!;
  const by = "by" in question ? question.by : undefined;
  const j = by === undefined ? undefined : moverRef(by, s, "", [])!;
  const reads = ["places", ...(s.spans ? ["spans"] : []), ...(s.open ? ["open"] : [])];
  reads.push(...[i, ...(j === undefined ? [] : [j])].map((k) => `movers[${k}]`));
  const m = s.movers[i]!;
  const [speed, train] = [dec(m.speed!), q(m.length!)];
  if (j !== undefined) {
    const other = s.movers[j]!;
    const nearer =
      other.way === m.way ? sub(speed, dec(other.speed!)) : add(speed, dec(other.speed!));
    const length = q(other.length ?? 0);
    if (question.ask === "pass-time")
      return timeAnswer(s, div(add(train, length), nearer), question.in, reads);
    const own = (askedOf(s) as { mover: number }).mover === i;
    return lengthAsked(s, question, reads, {
      gone: mul(nearer, q(time)),
      time,
      known: own ? length : train,
      drawn: own ? train : length,
    });
  }
  const ends = "over" in question ? bridgeOf(question.over, s, [])! : undefined;
  const ties = new Ties(s.places.length, undefined);
  tieSpans(s, ties);
  const asked = askedOf(s);
  const gap = ends ? ties.gap(ends[0], ends[1]) : zero;
  if (gap === undefined && asked?.what !== "span")
    return unsolved(
      `the picture does not tell how far ${s.places[ends![0]]!.label} is from ${s.places[ends![1]]!.label}`,
      reads,
    );
  const bridge = gap && abs(gap);
  if (question.ask === "pass-time") {
    const inside = "whole" in question && question.whole !== undefined;
    if (inside && cmp(bridge!, train) <= 0)
      return unsolved(
        `${nameOf(s, i)} is not shorter than what it passes, so it is never wholly inside`,
        reads,
      );
    return timeAnswer(
      s,
      div(inside ? sub(bridge!, train) : add(bridge!, train), speed),
      question.in,
      reads,
    );
  }
  const [known, drawn] =
    asked!.what === "train"
      ? [bridge!, train]
      : [train, spanLength(s, (asked as { index: number }).index)];
  return lengthAsked(s, question, reads, { gone: mul(speed, q(time)), time, known, drawn });
}

/**
 * lengthAsked is the length asked: what the train has gone past the other thing in the time, less
 * the length known. The scene's own number under the "?" is what the picture is drawn by, so it has
 * to be true.
 */
function lengthAsked(
  s: MotionScene,
  question: { in?: DistanceIn },
  reads: string[],
  { gone, time, known, drawn }: { gone: Q; time: number; known: Q; drawn: Q },
): Proof {
  const found = sub(gone, known);
  if (cmp(found, q(1)) < 0)
    return unsolved(
      `in ${time} ${perOf(s)} it goes ${write(gone)} ${unitOf(s)}, which leaves ${write(found)} ${unitOf(s)} for the length asked`,
      reads,
    );
  if (cmp(found, drawn) !== 0)
    return unsolved(
      `the length asked comes to ${write(found)} ${unitOf(s)}, and the scene has ${write(drawn)} under its "?"; give it the same`,
      reads,
    );
  return distanceAnswer(s, found, question.in, reads);
}

function readsOf(s: MotionScene, movers: Iterable<number>): string[] {
  const base = ["places"];
  for (const key of ["spans", "marks", "current", "length", "clock", "open"] as const)
    if ((s as Record<string, unknown>)[key] !== undefined) base.push(key);
  return [...base, ...[...new Set(movers)].sort((a, b) => a - b).map((i) => `movers[${i}]`)];
}

/** namedMovers are the movers a question names, or every mover for a question of all of them. */
function namedMovers(s: MotionScene, question: MotionQuestion): number[] {
  const q0 = question as Record<string, unknown>;
  if (
    [
      "first-to",
      "ahead-at",
      "all-meet",
      "speed",
      "start",
      "current",
      "length",
      "distance",
    ].includes(question.ask)
  )
    return s.movers.map((_, i) => i);
  if (question.ask === "in-the-middle")
    return [question.between, "of" in question ? question.of : []]
      .flat()
      .map((r) => moverRef(r, s, "", [])!);
  if (Array.isArray(q0.of)) return q0.of.map((r) => moverRef(r, s, "", [])!);
  return [moverRef(q0.of, s, "", [])!];
}

/** solveMean shares the whole way out over the whole time; of ways all the same, each counts for 1. */
function solveMean({ legs, stand, same }: MotionTimes): Proof {
  const of = (x: number | undefined) => (x === undefined ? undefined : q(x));
  let [way, time] = [zero, q(stand ?? 0)];
  for (const leg of legs!) {
    const [speed, lasts] = [of(leg.speed), of(leg.time)];
    const long = same ? q(1) : (of(leg.way) ?? mul(speed!, lasts!));
    way = add(way, long);
    time = add(time, lasts ?? div(long, speed!));
  }
  const mean = div(way, time);
  if (mean.d !== 1n)
    return unsolved(`the mean speed comes to ${write(mean)}, which is not whole`, []);
  return solved({ number: number(mean) }, []);
}

function solve(
  scene: AnyMotion | undefined,
  question: MotionQuestion,
  givens?: MotionGivens,
): Proof {
  if (question.ask === "mean-speed") return solveMean(givens as MotionTimes);
  if (asksRoad(question.ask))
    return solveRoad(scene, question as MotionRoadQuestion, givens as MotionRoadGivens);
  if (asksRound(question.ask))
    return solveRound(scene, question as MotionRoundQuestion, givens as MotionRoundGivens);
  if (!scene || isHills(scene)) return noScene;
  const s = scene;
  if (question.ask === "pass-time" || question.ask === "pass-length")
    return solvePass(s, question, (givens as MotionTimes | undefined)?.time ?? 0);
  const k = knownOf(s);
  const reads = readsOf(s, [...namedMovers(s, question), ...k.used]);
  if (k.why) return unsolved(k.why, reads);
  if (["speed", "start", "current", "length"].includes(question.ask))
    return solveAsked(s, question, k, reads);
  if (question.ask === "distance") return solveDistance(s, question, k, reads);
  const model = modelOf(s, k);
  if (typeof model === "string") return unsolved(model, reads);
  return solveModel(s, question, model, reads);
}

function solveModel(s: MotionScene, question: MotionQuestion, m: Model, reads: string[]): Proof {
  const q0 = question as Record<string, unknown>;
  const moment = (v: unknown) => momentOf(v, s, "", [])!;
  const pair = () => pairRef(q0.of, s, [])!;
  const one = () => moverRef(q0.of, s, "", [])!;
  const place = (v: unknown) => placeRef(v, s, "", [])!;
  switch (question.ask) {
    case "meet-time":
    case "meet-place": {
      const [a, b] = pair();
      const { meeting } = question;
      const all = meetings(m.runs[a]!, m.runs[b]!, m.ring, undefined, meeting ?? 1);
      const t = all[(meeting ?? 1) - 1];
      if (t === undefined && meeting !== undefined)
        return unsolved(
          `there is no meeting ${meeting}: they meet ${all.length === 1 ? "once" : `${all.length} times`}`,
          reads,
        );
      if (t === undefined) return solved({ text: "never" }, reads);
      if (question.ask === "meet-time") return timeAnswer(s, t, question.in, reads);
      return distanceAnswer(
        s,
        apart(m, at(m.runs[a]!, t), m.pos[place(question.from)]!),
        question.in,
        reads,
      );
    }
    case "count-meetings": {
      const [a, b] = pair();
      const all = meetings(m.runs[a]!, m.runs[b]!, m.ring, moment(question.until), bound + 1);
      if (all.length > bound)
        return unsolved(`they meet more than ${bound} times, and the count stops there`, reads);
      return solved({ number: all.length }, reads);
    }
    case "all-meet":
      return allMeet(s, question, m, reads);
    case "apart-at": {
      const [a, b] = pair();
      const t = moment(question.at);
      return distanceAnswer(s, apart(m, at(m.runs[a]!, t), at(m.runs[b]!, t)), question.in, reads);
    }
    case "where-at": {
      const t = moment(question.at);
      return distanceAnswer(
        s,
        apart(m, at(m.runs[one()]!, t), m.pos[place(question.from)]!),
        question.in,
        reads,
      );
    }
    case "arrive-time": {
      const t = firstAt(m.runs[one()]!, m.pos[place(question.to)]!, m.ring);
      if (t === undefined) return solved({ text: "never" }, reads);
      return timeAnswer(s, t, question.in, reads);
    }
    case "round-trip":
      return roundTrip(s, question, m, reads);
    case "in-the-middle":
      return middle(s, question, m, reads);
    case "first-to": {
      const to = m.pos[place(question.to)]!;
      const times = m.runs.map((r) => firstAt(r, to, m.ring));
      const label = s.places[place(question.to)]!.label;
      return best(
        s,
        times,
        (a, b) => cmp(a, b) < 0,
        [`gets to ${label}`, `get to ${label}`],
        reads,
      );
    }
    case "ahead-at": {
      const t = moment(question.at);
      const along = m.runs.map((r) =>
        m.ring
          ? mul(abs(r.u), cmp(t, r.s) > 0 ? sub(t, r.s) : zero)
          : mul(at(r, t), q(sign(r.u) || 1)),
      );
      return best(
        s,
        along,
        (a, b) => cmp(a, b) > 0,
        ["is furthest along", "are furthest along"],
        reads,
      );
    }
    default: {
      const r = m.runs[one()]!;
      const t = moment((question as { at: Moment }).at);
      const gone = mul(abs(r.u), cmp(t, r.s) > 0 ? sub(t, r.s) : zero);
      return solved({ number: Number(floor(div(gone, m.ring!))) }, reads);
    }
  }
}

/**
 * best names the one mover whose value beats every other's; level ones cannot be told apart. what
 * says what it does, of one mover and of more.
 */
function best(
  s: MotionScene,
  values: readonly (Q | undefined)[],
  beats: (a: Q, b: Q) => boolean,
  what: [string, string],
  reads: string[],
): Proof {
  let top: Q | undefined;
  for (const v of values) if (v !== undefined && (top === undefined || beats(v, top))) top = v;
  if (top === undefined) return unsolved(`no mover ${what[0]}`, reads);
  const at = values.flatMap((v, i) => (v !== undefined && cmp(v, top) === 0 ? [i] : []));
  if (at.length === 1) return solved(nameValue(s, at[0]!), reads);
  return unsolved(
    `${listOf(at.map((i) => nameOf(s, i)))} ${what[1]} together`,
    reads,
    at.map((i) => nameValue(s, i)),
  );
}

/**
 * allMeet finds when all the movers first stand together. Just before, one of them stood apart
 * from the first mover, so the time is a meeting of the first mover with another: the meetings
 * of the first with each other one are tried in order, the first `bound` of each, as far as every
 * list that stopped there reaches.
 */
function allMeet(
  s: MotionScene,
  question: Extract<MotionQuestion, { ask: "all-meet" }>,
  m: Model,
  reads: string[],
): Proof {
  const lists = m.runs.slice(1).map((r) => meetings(m.runs[0]!, r, m.ring, undefined, bound));
  const full = lists.filter((l) => l.length === bound).map((l) => l[l.length - 1]!);
  const reach = full.length === 0 ? undefined : full.reduce((a, b) => min(a, b), full[0]!);
  const times = lists
    .flat()
    .filter((t) => reach === undefined || cmp(t, reach) <= 0)
    .sort((a, b) => cmp(a, b));
  for (const t of times) {
    const here = at(m.runs[0]!, t);
    if (m.runs.every((r) => sign(apart(m, at(r, t), here)) === 0))
      return timeAnswer(s, t, question.in, reads);
  }
  if (reach === undefined) return solved({ text: "never" }, reads);
  return unsolved(
    `they do not all meet within the first ${bound} meetings of ${nameOf(s, 0)} with each other mover`,
    reads,
  );
}

/** middle finds when one, or the point halfway between two, is halfway between two others, or where that is. */
function middle(
  s: MotionScene,
  question: Extract<MotionQuestion, { ask: "in-the-middle" }>,
  m: Model,
  reads: string[],
): Proof {
  const share = (ref: Ref, times: number) => ({ run: m.runs[moverRef(ref, s, "", [])!]!, times });
  const ends = question.between.map((ref) => share(ref, 1));
  if ("of" in question) {
    const of = [question.of].flat();
    const t = firstNought([
      ...of.map((ref) => share(ref, 2 / of.length)),
      ...ends.map(({ run }) => ({ run, times: -1 })),
    ]);
    if (t === "always") return unsolved("it is in the middle all along", reads);
    return t ? timeAnswer(s, t, question.in, reads) : solved({ text: "never" }, reads);
  }
  if (question.want === "speed") {
    const both = ends.reduce((sum, { run }) => add(sum, run.u), zero);
    return numberAnswer(div(abs(both), q(2)), `${unitOf(s)}/${perOf(s)}`, reads);
  }
  const here = div(sumAt(ends, momentOf(question.at, s, "", [])!), q(2));
  const from = m.pos[placeRef(question.from, s, "", [])!]!;
  return distanceAnswer(s, apart(m, here, from), question.in, reads);
}

function roundTrip(
  s: MotionScene,
  question: Extract<MotionQuestion, { ask: "round-trip" }>,
  m: Model,
  reads: string[],
): Proof {
  const i = moverRef(question.of, s, "", [])!;
  const r = m.runs[i]!;
  const gap = abs(sub(m.pos[placeRef(question.to, s, "", [])!]!, r.p0));
  const way = wayOf(s.movers[i]!.way);
  const flow = trackOf(s) === "river" ? mul(m.current!, q(wayOf(s.current!.way))) : zero;
  const back = add(mul(m.own[i]!, q(-way)), flow);
  if (sign(back) !== -way)
    return unsolved(`${nameOf(s, i)} cannot come back against the current`, reads);
  // The check has left one stop at the most, where it turns back.
  const stood = q(stopsOf(s, i).reduce((all, p) => all + p.for, 0));
  const gone = add(div(gap, abs(r.u)), div(gap, abs(back)));
  return timeAnswer(s, add(gone, stood), question.in, reads);
}

/**
 * The facts of motion are the distances of the spans, every mover's place, way, speed, start,
 * length, stops and turns, the marks, the current, the length round, the clock and the ends at which a road runs on.
 * A speed the scene does not tell is none; of a road of hills they are its hills.
 */
function facts(s: AnyMotion): string[] {
  if (isHills(s)) return ["hills"];
  const out: string[] = [];
  (s.spans ?? []).forEach((_, k) => {
    out.push(`spans[${k}]`);
  });
  s.movers.forEach((m, i) => {
    out.push(`movers[${i}].from`, `movers[${i}].way`);
    if (m.speed !== undefined) out.push(`movers[${i}].speed`);
    if (m.start !== undefined) out.push(`movers[${i}].start`);
    for (const key of ["length", "stops", "turns"] as const)
      if (m[key] !== undefined) out.push(`movers[${i}].${key}`);
  });
  (s.marks ?? []).forEach((_, j) => {
    out.push(`marks[${j}]`);
  });
  for (const key of ["current", "length", "clock", "open"] as const)
    if ((s as Record<string, unknown>)[key] !== undefined) out.push(key);
  return out;
}

/** motionSolver answers the questions of MotionQuestion about movers on a road, a river or a ring. */
export const motionSolver: Solver<AnyMotion, MotionQuestion, MotionGivens> = {
  name: "motion",
  kinds: ["motion"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
