import {
  askedOf,
  clockText,
  isRing,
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
  decimal,
  div,
  firstAt,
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
  write,
  zero,
} from "../kinds/motion-parts.ts";
import type { Problems } from "../read.ts";
import { listOf } from "../words.ts";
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
 * Two movers meet when they come to one place after being apart — on a ring, a whole number of
 * laps apart —; two that set off together from one place have not met then.
 *
 * - `meet-time`: when the two movers `of` first meet, a time; `{"text": "never"}` when they never
 *   do.
 * - `meet-place`: how far from the place `from` they first meet, a distance: along the road, or
 *   round the ring the shorter way.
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
 *   back, a time of h, min or s — on a river, with the current one way and against it the other.
 * - `first-to`: which mover gets to the place `to` first, its label or its thing; when two get
 *   there at once it cannot be told.
 * - `ahead-at`: which mover is furthest along at the time `at`, all of them going one way — on a
 *   ring all from one place, the one that has run furthest —; when two are level it cannot be
 *   told.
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
 */
export type MotionQuestion =
  | { ask: "meet-time"; of: [Ref, Ref]; in?: TimeIn }
  | { ask: "meet-place"; of: [Ref, Ref]; from: Ref; in?: DistanceIn }
  | { ask: "count-meetings"; of: [Ref, Ref]; until: Moment }
  | { ask: "all-meet"; in?: TimeIn }
  | { ask: "apart-at"; of: [Ref, Ref]; at: Moment; in?: DistanceIn }
  | { ask: "where-at"; of: Ref; at: Moment; from: Ref; in?: DistanceIn }
  | { ask: "arrive-time"; of: Ref; to: Ref; in?: TimeIn }
  | { ask: "round-trip"; of: Ref; to: Ref; in?: "h" | "min" | "s" }
  | { ask: "first-to"; to: Ref }
  | { ask: "ahead-at"; at: Moment }
  | { ask: "laps-at"; of: Ref; at: Moment }
  | { ask: "speed"; of: Ref }
  | { ask: "start"; of: Ref; in?: TimeIn }
  | { ask: "current" }
  | { ask: "length" }
  | { ask: "distance"; from: Ref; to: Ref; in?: DistanceIn };

/** A mover or a place: its index or its label. */
type Ref = number | string;
/** A time: a number of the scene's unit after its start, or a clock time. */
type Moment = number | string;
type TimeIn = "h" | "min" | "s" | "clock";
type DistanceIn = "km" | "m";

const members = {
  "meet-time": ["of", "in"],
  "meet-place": ["of", "from", "in"],
  "count-meetings": ["of", "until"],
  "all-meet": ["in"],
  "apart-at": ["of", "at", "in"],
  "where-at": ["of", "at", "from", "in"],
  "arrive-time": ["of", "to", "in"],
  "round-trip": ["of", "to", "in"],
  "first-to": ["to"],
  "ahead-at": ["at"],
  "laps-at": ["of", "at"],
  speed: ["of"],
  start: ["of", "in"],
  current: [],
  length: [],
  distance: ["from", "to", "in"],
} as const;
type Ask = keyof typeof members;

/** The most meetings counted or tried. */
const bound = 10_000;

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

/** markGap is how far the mover of a mark has gone to its place, if the picture ties them. */
function markGap(s: MotionScene, k: Known, j: number): Q | undefined {
  const mk = s.marks![j]!;
  return travel(s, k, mk.mover, placeIndex(s, s.movers[mk.mover]!.from), placeIndex(s, mk.at));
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
    const start = k.starts[mk.mover];
    const t = times[j];
    if (u === undefined || start === undefined || t === undefined) return;
    k.ties.join(
      placeIndex(s, s.movers[mk.mover]!.from),
      placeIndex(s, mk.at),
      mul(u, sub(t, start)),
    );
    k.used.add(mk.mover);
  });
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
    speeds: s.movers.map((m, i) => (isAsk("speed", i) ? undefined : dec(m.speed))),
    starts: s.movers.map((m, i) => (isAsk("start", i) ? undefined : dec(m.start ?? 0))),
    ties: new Ties(s.places.length, undefined),
    used: new Set(),
  };
  if (s.current && !isAsk("current")) k.current = dec(s.current.speed);
  if (isRing(s)) {
    const ring = isAsk("length") ? lengthOf(s, k, times) : q(s.length!);
    if (ring === undefined) return { ...k, why: "the picture does not tell how long the ring is" };
    k.ring = ring;
    k.ties = new Ties(s.places.length, ring);
  }
  (s.spans ?? []).forEach((sp, i) => {
    if (isAsk("span", i)) return;
    const a = placeIndex(s, sp.from);
    const b = placeIndex(s, sp.to);
    k.ties.join(a, b, isRing(s) ? spanLength(s, i) : q(s.places[b]!.at - s.places[a]!.at));
  });
  tieMarks(s, k, times);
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
      k.starts[mk.mover] = sub(times[j]!, div(gap, abs(u)));
    } else {
      const speed = div(gap, sub(times[j]!, k.starts[mk.mover]!));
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

function pairRef(value: unknown, s: MotionScene, problems: Problems): [number, number] | undefined {
  if (!Array.isArray(value) || value.length !== 2) {
    problems.push('question.of: must be two movers, as [0, 1] or ["Tom", "Ann"]');
    return undefined;
  }
  const a = moverRef(value[0], s, "question.of[0]", problems);
  const b = moverRef(value[1], s, "question.of[1]", problems);
  if (a === undefined || b === undefined) return undefined;
  if (a === b) {
    problems.push("question.of: must be two movers, not one twice");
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
  if (a.what === "current") return { words: "the current", ask: "current" };
  if (a.what === "length") return { words: "the length round", ask: "length" };
  if (a.what === "span") {
    const sp = s.spans![a.index]!;
    return { words: `the distance from ${sp.from} to ${sp.to}`, ask: "distance" };
  }
  const mk = s.marks![a.index]!;
  return { words: `when ${nameOf(s, mk.mover)} gets to ${mk.at}`, ask: "arrive-time" };
}

/** answersAsk tells whether a question answers the value the picture shows as "?". */
function answersAsk(s: MotionScene, ask: Ask, q: Record<string, unknown>): boolean {
  const a = askedOf(s)!;
  const mover = (ref: unknown) => moverRef(ref, s, "", []);
  const place = (ref: unknown) => placeRef(ref, s, "", []);
  if (a.what === "speed" || a.what === "start") return ask === a.what && mover(q.of) === a.mover;
  if (a.what === "current" || a.what === "length") return ask === a.what;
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
    ask === "meet-place" || ask === "apart-at" || ask === "where-at" || ask === "distance";
  const ins: readonly string[] = distance
    ? distanceIns
    : ask === "round-trip"
      ? ["h", "min", "s"]
      : timeIns;
  if (typeof value !== "string" || !ins.includes(value)) {
    problems.push(`question.in: must be one of ${ins.join(", ")}`);
    return;
  }
  if (value === "clock" && s.clock === undefined)
    problems.push("question.in: the scene has no clock; ask a time in h, min or s");
}

function check(question: unknown, givens: unknown, scene: MotionScene | undefined): string[] {
  const problems: Problems = [];
  noGivens(givens, problems);
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q: qq, ask } = read;
  if (!scene) {
    sceneless(ask, "a scene of motion", problems);
    return problems;
  }
  const s = scene;
  const before = problems.length;
  checkIn(ask, qq.in, s, problems);
  if ((members[ask] as readonly string[]).includes("of")) {
    if (["meet-time", "meet-place", "count-meetings", "apart-at"].includes(ask))
      pairRef(qq.of, s, problems);
    else moverRef(qq.of, s, "question.of", problems);
  }
  for (const key of ["from", "to"] as const)
    if ((members[ask] as readonly string[]).includes(key))
      placeRef(qq[key], s, `question.${key}`, problems);
  if ((members[ask] as readonly string[]).includes("at"))
    momentOf(qq.at, s, "question.at", problems);
  if (ask === "count-meetings") {
    const until = momentOf(qq.until, s, "question.until", problems);
    if (until !== undefined && sign(until) === 0)
      problems.push("question.until: must be after the start");
  }
  if (problems.length > before) return problems;
  const ring = isRing(s);
  if (ask === "laps-at" && !ring) problems.push("question.ask: laps-at counts the laps of a ring");
  if (ask === "round-trip" && ring)
    problems.push("question.ask: round-trip goes along a road or a river and back");
  if (ask === "all-meet" && s.movers.length < 3)
    problems.push("question.ask: all-meet needs three movers or more; ask meet-time of two");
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

function numberAnswer(x: Q, unit: string, reads: string[]): Proof {
  if (!decimal(x))
    return unsolved(
      `the answer is ${write(x)} ${unit}, which no decimal writes; ask it in another unit`,
      reads,
    );
  return solved({ number: number(x) }, reads);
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
  if (Array.isArray(q0.of)) return q0.of.map((r) => moverRef(r, s, "", [])!);
  return [moverRef(q0.of, s, "", [])!];
}

function solve(scene: MotionScene | undefined, question: MotionQuestion): Proof {
  if (!scene) return noScene;
  const s = scene;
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
      const t = meetings(m.runs[a]!, m.runs[b]!, m.ring, undefined, 1)[0];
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
  return timeAnswer(s, add(div(gap, abs(r.u)), div(gap, abs(back))), question.in, reads);
}

/**
 * The facts of motion are the distances of the spans, every mover's place, way, speed and start,
 * the marks, the current, the length round, the clock and the ends at which a road runs on.
 */
function facts(s: MotionScene): string[] {
  const out: string[] = [];
  (s.spans ?? []).forEach((_, k) => {
    out.push(`spans[${k}]`);
  });
  s.movers.forEach((m, i) => {
    out.push(`movers[${i}].from`, `movers[${i}].way`, `movers[${i}].speed`);
    if (m.start !== undefined) out.push(`movers[${i}].start`);
  });
  (s.marks ?? []).forEach((_, j) => {
    out.push(`marks[${j}]`);
  });
  for (const key of ["current", "length", "clock", "open"] as const)
    if ((s as Record<string, unknown>)[key] !== undefined) out.push(key);
  return out;
}

/** motionSolver answers the questions of MotionQuestion about movers on a road, a river or a ring. */
export const motionSolver: Solver<MotionScene, MotionQuestion, Record<string, never>> = {
  name: "motion",
  kinds: ["motion"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
