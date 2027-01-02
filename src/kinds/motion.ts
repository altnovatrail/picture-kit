import { SceneError } from "../error.ts";
import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, narrowWide, type Tongue } from "../lang.ts";
import { numbersIn } from "../numbers.ts";
import { isObject, objects } from "../objects.ts";
import { type Pen, textWidth } from "../pen.ts";
import {
  int,
  isObj,
  largestNumber,
  list,
  type Obj,
  oneOf,
  only,
  type Problems,
  text,
} from "../read.ts";
import { listRu } from "../ru.ts";
import { type ColorName, colors, ink, outline } from "../style.ts";
import { n, type P, poly } from "../svg.ts";
import { wordOf } from "../things.ts";
import { article, capital, listOf } from "../words.ts";
import { checkHills, describeHills, drawHills, type HillsScene } from "./motion-hills.ts";
import {
  add,
  cmp,
  dec,
  div,
  firstAt,
  hundredths,
  mod,
  mul,
  type Q,
  q,
  type Run,
  same,
  sign,
  sub,
  type Wait,
  write,
} from "./motion-parts.ts";

/**
 * Motion: movers on a straight road, on a river or round a ring track, as a task of motion draws
 * them at its start. Places stand along the road or the ring, each with a name and maybe a thing
 * — a house, a tree, a tent —, at its distance from the left end, or round the ring clockwise
 * from the top; the road runs from its first place to its last. Spans give the distance between
 * two places, worked out from where they stand — on a ring the length clockwise from one to the
 * other — and a ring says how long it is round. Movers are objects of the list — a car, a boy, a
 * snail, a boat, a log raft — each at a place, going one way at a speed, setting off at a time;
 * on a road one stops at its end. A river flows one way with its current, which carries what is
 * on it: a boat's speed is its speed in still water, and a raft has none of its own. A mark shows
 * a mover, faded, at a place it comes to, with the time it first gets there, worked out from the
 * scene; on a ring, together joins it to the mark before it, of another mover there at that same
 * time, and the two stand side by side over one time. The scene has its units: of distance, km or m; of time, h, min or s; and a clock may give
 * the time it starts at, so that the picture writes times as a clock does. ask shows one value
 * as "?" — a mover's speed or start, a span, a mark's time, the current or the ring's length —
 * and the words say the "?" in its place, never the value.
 *
 * rate "each" writes what a mover goes, and a current, as "4 m each minute" by unit and per, and
 * "? m each minute" where ask hides it, in the picture and in the words, which then name no speed;
 * left out, they write "4 m/min". rate "untold", on every track, tells no speed and no distance: a
 * mover has no speed, but 0 for what drifts on a river, the one the picture and the words tell of; a
 * current gives its way alone; a ring has no length, and its places stand at so many degrees, 0 to
 * 359, clockwise from the top; and there is no unit, no span, no mark, no ask, no stops and no
 * length of a train. The places of a road stand where `at` puts them, which no word says. The words
 * end "No speeds and no distances are shown." open, of a road alone, says at which ends the road runs on past
 * its first or its last place, "left", "right" or "both", drawn fading out: a mover does not stop
 * at an open end, and may stand at it and go off that way. A road has two places or more, an open
 * one, as a ring, one or more.
 *
 * length, of a mover on a road alone, makes the locomotive a train: a whole number from 1 to 10000
 * of the scene's unit, how long it is from its front to the end of its last carriage. Its front
 * stands at its place and its body lies behind it, past an end of the road only where the road is
 * open there. The picture draws carriages behind the engine and writes "160 m" over the train,
 * "?" where ask is movers[i].length, and the words say it. The train is drawn to the scale of the
 * places, but never shorter than its engine and one carriage, so a short train on a long road
 * looks longer than it is.
 *
 * stops, of a mover on a road that is no train, is a list of one or two {"at": "B", "for": 1}: at the
 * place at, ahead of the mover on its way, it stands for so many of the scene's unit of time, a whole
 * number from 1 to 100, and then goes on at the same speed. Not at the place where the road ends,
 * for there it stops for good. The picture writes "stops 1 h" over the place, in the mover's colour,
 * and the words say it. A mark at the place of a stop tells when the mover gets there, a mark past
 * it counts the stop in.
 *
 * turns, of a mover on a road that is no train and has no stops, is true: at a place at the end of
 * the road where the road is not open it turns without a wait and comes back at the same speed, as
 * often as it gets there. The road must not be open at the end it goes to. The picture draws an arrow
 * that turns back over that end, in the mover's colour, and the words say "turns round at the end of
 * the road". A mark tells the first time at its place, which may be on the way back.
 *
 * hills, of a road with no movers, makes the scene another one, HillsScene: a list of 3 to 6 of "up",
 * "down" and "level", as the way from the first of its two places to the second goes, no two alike
 * side by side. The scene has kind, hills and places alone, maybe track "road", and a place its label
 * and maybe a thing, never `at`. It is drawn as a broken line whose pieces show no length, and the
 * words say "goes up, down, then up" and "No length is shown."
 *
 * A question that reads a value off the picture — a distance on a span, a speed on an arrow, a
 * time on a mark — has it in the words too, which say every value the picture writes.
 */
export const motionTracks = ["road", "ring", "river"] as const;
export type Track = (typeof motionTracks)[number];
export const distanceUnits = ["km", "m"] as const;
export type DistanceUnit = (typeof distanceUnits)[number];
export const timeUnits = ["h", "min", "s"] as const;
export type TimeUnit = (typeof timeUnits)[number];
export const lineWays = ["right", "left"] as const;
export const ringWays = ["clockwise", "anticlockwise"] as const;
/** The ends at which a road runs on: past its first place, its last place or both. */
export const openEnds = ["left", "right", "both"] as const;
/** How a scene writes what a mover goes in a unit of time, but for the short "4 m/min", or that it does not. */
export const rates = ["each", "untold"] as const;
export type Way = (typeof lineWays)[number] | (typeof ringWays)[number];

export type MotionPlace = { at: number; label: string; thing?: string };
export type MotionSpan = { from: string; to: string };
export type Mover = {
  thing: string;
  label?: string;
  from: string;
  way: Way;
  /** Left out where the scene's rate is "untold", but for 0. */
  speed?: number;
  start?: number;
  length?: number;
  stops?: MotionStop[];
  turns?: true;
};
/** A stand on a mover's way: at a place, for so many of the scene's unit of time. */
export type MotionStop = { at: string; for: number };
export type MotionMark = { mover: number; at: string; together?: true };
export type MotionScene = {
  kind: "motion";
  track?: Track;
  unit?: DistanceUnit;
  per?: TimeUnit;
  rate?: (typeof rates)[number];
  clock?: string;
  length?: number;
  open?: (typeof openEnds)[number];
  places: MotionPlace[];
  spans?: MotionSpan[];
  current?: { speed?: number; way: "right" | "left" };
  movers: Mover[];
  marks?: MotionMark[];
  ask?: string;
};

/** What ask shows as "?". */
export type Asked =
  | { what: "speed"; mover: number }
  | { what: "start"; mover: number }
  | { what: "train"; mover: number }
  | { what: "span"; index: number }
  | { what: "mark"; index: number }
  | { what: "current" }
  | { what: "length" };

const mostPlaces = 8;
const mostMovers = 4;
const mostSpans = 6;
const mostMarks = 6;
const farthest = largestNumber;
const fastest = largestNumber;
const latest = largestNumber;
const labelMost = 7;
const nameMost = 6;
const moverMembers = [
  "thing",
  "label",
  "from",
  "way",
  "speed",
  "start",
  "length",
  "stops",
  "turns",
] as const;
const mostStops = 2;
const longestStop = 100;
/** The one mover that has a length: it pulls carriages. */
const engine = "transport.locomotive";

/** Seconds in a unit of time, and metres in a unit of distance. */
export const seconds: Record<TimeUnit, number> = { h: 3600, min: 60, s: 1 };
export const metres: Record<DistanceUnit, number> = { km: 1000, m: 1 };

export const trackOf = (s: MotionScene): Track => s.track ?? "road";
export const unitOf = (s: MotionScene): DistanceUnit => s.unit ?? "km";
export const perOf = (s: MotionScene): TimeUnit => s.per ?? "h";
export const isRing = (s: MotionScene): boolean => trackOf(s) === "ring";
/** isUntold tells a scene that gives no speed and no distance. */
export const isUntold = (s: MotionScene): boolean => s.rate === "untold";
/** The length round an untold ring, in the degrees its places stand at. */
const degrees = 360;
const roundOf = (s: MotionScene): number => s.length ?? degrees;

/** isOpen tells whether the road runs on past its first place, on the left, or its last. */
export const isOpen = (s: MotionScene, side: "left" | "right"): boolean =>
  s.open === side || s.open === "both";

/** placeIndex is the index of the place a label names, or -1. */
export function placeIndex(s: MotionScene, label: string): number {
  return s.places.findIndex((p) => p.label === label);
}

/** askedOf reads ask: which value the picture shows as "?". */
export function askedOf(s: MotionScene): Asked | undefined {
  if (s.ask === undefined) return undefined;
  if (s.ask === "current" || s.ask === "length") return { what: s.ask };
  const mover = /^movers\[(\d)\]\.(speed|start|length)$/.exec(s.ask);
  if (mover) {
    const what = mover[2] === "length" ? "train" : mover[2] === "speed" ? "speed" : "start";
    return { what, mover: Number(mover[1]) };
  }
  const item = /^(spans|marks)\[(\d)\]$/.exec(s.ask);
  if (item) return { what: item[1] === "spans" ? "span" : "mark", index: Number(item[2]) };
  return undefined;
}

/** sameAsk tells whether ask is the value named. */
function isAsked(s: MotionScene, what: Asked["what"], at?: number): boolean {
  const a = askedOf(s);
  if (!a || a.what !== what) return false;
  if ("mover" in a) return a.mover === at;
  if ("index" in a) return a.index === at;
  return true;
}

// --- the true motion ---------------------------------------------------------------------------

/** wayOf is +1 for a mover going right or clockwise, -1 for left or anticlockwise. */
export function wayOf(way: Way): number {
  return way === "right" || way === "clockwise" ? 1 : -1;
}

/**
 * velocity is a mover's signed velocity: its own speed its way, and on a river the current's
 * speed the current's way added, so that a boat goes faster downstream and a raft drifts.
 */
export function velocity(s: MotionScene, i: number, own: Q, current: Q | undefined): Q {
  const m = s.movers[i]!;
  const v = mul(own, q(wayOf(m.way)));
  if (trackOf(s) !== "river" || !s.current || !current) return v;
  return add(v, mul(current, q(wayOf(s.current.way))));
}

/** stopsOf are the stops of a mover, the first it comes to first, whatever order the scene has. */
export function stopsOf(s: MotionScene, i: number): MotionStop[] {
  const m = s.movers[i]!;
  const along = (p: MotionStop) => placeIndex(s, p.at) * wayOf(m.way);
  return [...(m.stops ?? [])].sort((a, b) => along(a) - along(b));
}

/** endOf is the place at the end of a road or a river that a mover goes to. */
export const endOf = (s: MotionScene, i: number): number =>
  wayOf(s.movers[i]!.way) > 0 ? s.places.length - 1 : 0;

/**
 * runWith is a mover's run from given values: the positions of the places, its own speed, its
 * start and the current. On a road or a river it stops at the end it goes to: the first place or
 * the last, but on a road open at that end it goes on, and where it turns it comes back.
 */
export function runWith(
  s: MotionScene,
  i: number,
  pos: (place: number) => Q,
  own: Q,
  start: Q,
  current: Q | undefined,
): Run {
  const m = s.movers[i]!;
  const p0 = pos(placeIndex(s, m.from));
  const u = velocity(s, i, own, current);
  if (isRing(s) || sign(u) === 0) return { p0, u, s: start };
  const right = sign(u) > 0;
  const [first, other] = right ? [s.places.length - 1, 0] : [0, s.places.length - 1];
  if (m.turns) {
    const back = isOpen(s, right ? "left" : "right") ? {} : { back: pos(other) };
    return { p0, u, s: start, turns: { first: pos(first), ...back } };
  }
  const waits: Wait[] = [];
  let [here, now] = [p0, start];
  for (const stop of stopsOf(s, i)) {
    const there = pos(placeIndex(s, stop.at));
    const at = add(now, div(sub(there, here), u));
    waits.push({ at, for: q(stop.for) });
    [here, now] = [there, add(at, q(stop.for))];
  }
  const run = { p0, u, s: start, ...(waits.length > 0 ? { waits } : {}) };
  if (isOpen(s, right ? "right" : "left")) return run;
  return { ...run, e: add(now, div(sub(pos(first), here), u)) };
}

/** The true value of a position, a speed or a start, as the scene gives it. */
const truePos = (s: MotionScene) => (i: number) => q(s.places[i]!.at);
const trueCurrent = (s: MotionScene) => (s.current ? dec(s.current.speed!) : undefined);

/** trueRun is a mover's run as the scene gives it, every value known. */
export function trueRun(s: MotionScene, i: number): Run {
  const m = s.movers[i]!;
  return runWith(s, i, truePos(s), dec(m.speed!), dec(m.start ?? 0), trueCurrent(s));
}

/** markTime is when the mover of a mark first gets to its place, as the scene gives it. */
export function markTime(s: MotionScene, j: number): Q | undefined {
  const k = s.marks![j]!;
  const ring = isRing(s) ? q(s.length!) : undefined;
  return firstAt(trueRun(s, k.mover), q(s.places[placeIndex(s, k.at)]!.at), ring);
}

/** spanLength is the distance a span shows: along the road, or clockwise round the ring. */
export function spanLength(s: MotionScene, k: number): Q {
  const sp = s.spans![k]!;
  const a = q(s.places[placeIndex(s, sp.from)]!.at);
  const b = q(s.places[placeIndex(s, sp.to)]!.at);
  if (isRing(s)) return mod(sub(b, a), q(s.length!));
  return cmp(b, a) >= 0 ? sub(b, a) : sub(a, b);
}

// --- times and words of values ------------------------------------------------------------------

export const clockPattern = /^([01]?\d|2[0-3]):([0-5]\d)$/;

/** minutesOf is a clock's time in minutes after midnight. */
export function minutesOf(clock: string): number {
  const m = clockPattern.exec(clock)!;
  return Number(m[1]) * 60 + Number(m[2]);
}

/** clockText writes minutes after midnight as a clock does, round 24 hours: "9:05", "13:40". */
export function clockText(minutes: number): string {
  const m = ((minutes % 1440) + 1440) % 1440;
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;
}

const unitsRu = { km: "км", m: "м", h: "ч", min: "мин", s: "с" } as const;
/** What each unit of time is in full: after "each", and in Russian after «в». */
const eachUnit = { h: "hour", min: "minute", s: "second" } as const;
const eachUnitRu = { h: "час", min: "минуту", s: "секунду" } as const;

const inRu = (tongue: Tongue): boolean => tongue.lang === "ru";
const unitWord = (unit: DistanceUnit | TimeUnit, tongue: Tongue): string =>
  inRu(tongue) ? unitsRu[unit] : unit;
/**
 * timeText writes a time after the start of the scene as the picture does: a clock time when the
 * scene has a clock, else a number of its unit with at most two decimals; undefined when it
 * cannot — a clock time that is not a whole minute, or more decimals.
 */
export function timeText(s: MotionScene, t: Q, tongue = english): string | undefined {
  if (s.clock !== undefined) {
    const minutes = add(q(minutesOf(s.clock)), div(mul(t, q(seconds[perOf(s)])), q(60)));
    if (minutes.d !== 1n) return undefined;
    return clockText(Number(minutes.n));
  }
  if (mul(t, q(100)).d !== 1n) return undefined;
  return `${numbersIn(write(t), tongue.lang)} ${unitWord(perOf(s), tongue)}`;
}

/** speedText writes a speed with its units: "60 km/h", or with rate "each" "60 km each hour". */
export function speedText(s: MotionScene, speed: number | "?", tongue = english): string {
  const unit = `${numbersIn(speed, tongue.lang)} ${unitWord(unitOf(s), tongue)}`;
  if (s.rate !== "each") return `${unit}/${unitWord(perOf(s), tongue)}`;
  return inRu(tongue) ? `${unit} в ${eachUnitRu[perOf(s)]}` : `${unit} each ${eachUnit[perOf(s)]}`;
}

function startText(s: MotionScene, m: Mover, i: number, tongue: Tongue): string | undefined {
  const asked = isAsked(s, "start", i);
  if (s.clock !== undefined) return asked ? "?" : timeText(s, dec(m.start ?? 0));
  if (!asked && !m.start) return undefined;
  const after = asked ? "?" : timeText(s, dec(m.start!), tongue)!;
  return inRu(tongue) ? `через ${after}` : `${after} later`;
}

/** speedLabel writes what a mover goes, nothing where it is untold. */
function speedLabel(s: MotionScene, m: Mover, i: number, tongue: Tongue): string {
  if (isAsked(s, "speed", i)) return speedText(s, "?", tongue);
  if (m.speed === 0) return inRu(tongue) ? "по течению" : "drifts";
  return m.speed === undefined ? "" : speedText(s, m.speed, tongue);
}

function markLabel(s: MotionScene, j: number, tongue: Tongue): string {
  if (isAsked(s, "mark", j)) return "?";
  const t = timeText(s, markTime(s, j)!, tongue)!;
  if (s.clock !== undefined) return t;
  return inRu(tongue) ? `через ${t}` : `after ${t}`;
}

function spanLabel(s: MotionScene, k: number, tongue: Tongue): string {
  if (isAsked(s, "span", k)) return "?";
  return `${numbersIn(write(spanLength(s, k)), tongue.lang)} ${unitWord(unitOf(s), tongue)}`;
}

/** trainLabel writes how long a train is, "?" where it is asked. */
function trainLabel(s: MotionScene, i: number, tongue: Tongue): string {
  if (isAsked(s, "train", i)) return "?";
  return `${s.movers[i]!.length} ${unitWord(unitOf(s), tongue)}`;
}

/** stopLabel writes how long a mover stands on its way: "stops 1 h", never as a clock time. */
function stopLabel(s: MotionScene, stop: MotionStop, tongue: Tongue): string {
  const time = `${stop.for} ${unitWord(perOf(s), tongue)}`;
  return inRu(tongue) ? `стоит ${time}` : `stops ${time}`;
}

function currentLabel(s: MotionScene, tongue: Tongue): string {
  const word = inRu(tongue) ? "течение" : "current";
  if (isUntold(s)) return word;
  if (s.ask === "current") return s.rate ? `${word} ${speedText(s, "?", tongue)}` : `${word} ?`;
  return `${word} ${speedText(s, s.current!.speed!, tongue)}`;
}

/** moverWord is a mover's object in words: "car", "log raft" for a log on a river. */
function moverWord(s: MotionScene, m: Mover, tongue = english): string {
  if (m.thing === "nature.wood" && trackOf(s) === "river")
    return inRu(tongue) ? "плот" : "log raft";
  return wordOf(m.thing, 1, tongue);
}

/** nameOf names a mover in the words: its label, or "the car" when no other mover is a car. */
export function nameOf(s: MotionScene, i: number): string {
  const m = s.movers[i]!;
  return m.label ?? `the ${moverWord(s, m)}`;
}

// --- the check --------------------------------------------------------------------------------

function number2(
  value: unknown,
  path: string,
  problems: Problems,
  least: number,
  most: number,
): number | undefined {
  if (typeof value !== "number" || !hundredths(value)) {
    problems.push(`${path}: must be a number with at most two decimals`);
    return undefined;
  }
  if (value < least || value > most) {
    problems.push(`${path}: must be from ${least} to ${most}`);
    return undefined;
  }
  return value;
}

function checkPlaces(scene: Obj, track: Track, problems: Problems): void {
  const ring = track === "ring";
  const length = ring ? roundOf(scene as MotionScene) : farthest + 1;
  const least = ring || scene.open !== undefined ? 1 : 2;
  const places = list(scene.places, "places", problems, least, mostPlaces);
  const labels = new Set<string>();
  let last = -1;
  places.forEach((p, i) => {
    const path = `places[${i}]`;
    if (!isObj(p)) {
      problems.push(`${path}: must be a place, as {"at": 0, "label": "A"}`);
      return;
    }
    only(p, ["at", "label", "thing"], path, problems, "a place");
    const before = problems.length;
    const at = int(p.at, `${path}.at`, problems, 0, ring ? length - 1 : farthest);
    const label = text(p.label, `${path}.label`, problems, labelMost);
    if (labels.has(label)) problems.push(`${path}.label: "${label}" names another place too`);
    labels.add(label);
    if (p.thing !== undefined && (typeof p.thing !== "string" || !isObject(p.thing)))
      problems.push(`${path}.thing: must be an object of the list, as "place.house"`);
    if (problems.length > before) return;
    if (at <= last)
      problems.push(
        `${path}.at: the places go ${ring ? "clockwise from the top" : "from left to right"}, each further than the one before`,
      );
    last = at;
  });
}

function checkSpans(scene: Obj, problems: Problems): void {
  if (scene.spans === undefined) return;
  const labels = (scene.places as Obj[]).map((p) => p.label);
  const ring = scene.track === "ring";
  const seen = new Set<string>();
  list(scene.spans, "spans", problems, 1, mostSpans).forEach((sp, i) => {
    const path = `spans[${i}]`;
    if (!isObj(sp)) {
      problems.push(`${path}: must be a span, as {"from": "A", "to": "B"}`);
      return;
    }
    only(sp, ["from", "to"], path, problems, "a span");
    for (const end of ["from", "to"] as const)
      if (!labels.includes(sp[end]))
        problems.push(`${path}.${end}: must name a place by its label: ${labels.join(", ")}`);
    if (sp.from === sp.to) problems.push(`${path}.to: a span goes to another place`);
    const key = ring
      ? `${sp.from}>${sp.to}`
      : [String(sp.from), String(sp.to)].sort((a, b) => a.localeCompare(b)).join("|");
    if (seen.has(key)) problems.push(`${path}: joins the same places as another span`);
    seen.add(key);
  });
}

function checkMovers(scene: Obj, track: Track, problems: Problems): void {
  const labels = (scene.places as Obj[]).map((p) => p.label as string);
  const ways = track === "ring" ? ringWays : lineWays;
  const movers = list(scene.movers, "movers", problems, 1, mostMovers);
  const names = new Set<string>();
  const bare = new Set<string>();
  movers.forEach((m, i) => {
    const path = `movers[${i}]`;
    if (!isObj(m)) {
      problems.push(`${path}: must be a mover, as {"thing": "transport.car", "from": "A", ...}`);
      return;
    }
    only(m, moverMembers, path, problems, "a mover");
    const before = problems.length;
    if (typeof m.thing !== "string" || !isObject(m.thing))
      problems.push(`${path}.thing: must be an object of the list, as "transport.car"`);
    if (m.label !== undefined) {
      const name = text(m.label, `${path}.label`, problems, nameMost);
      if (names.has(name)) problems.push(`${path}.label: "${name}" names another mover too`);
      names.add(name);
    }
    if (!labels.includes(m.from as string))
      problems.push(`${path}.from: must name a place by its label: ${labels.join(", ")}`);
    oneOf(m.way, ways, `${path}.way`, problems);
    const untold = scene.rate === "untold";
    const speed = untold ? m.speed : number2(m.speed, `${path}.speed`, problems, 0, fastest);
    if (untold && speed !== undefined && speed !== 0)
      problems.push(`${path}.speed: rate "untold" tells no speed, but 0 of what drifts on a river`);
    if (m.start !== undefined) number2(m.start, `${path}.start`, problems, 0, latest);
    if (problems.length > before) return;
    if (m.label === undefined) {
      if (bare.has(m.thing as string))
        problems.push(
          `${path}.label: another mover is ${article(wordOf(m.thing as string))} too; give each a label`,
        );
      bare.add(m.thing as string);
    }
    if (speed === 0 && track !== "river")
      problems.push(`${path}.speed: only on a river does a mover drift with no speed of its own`);
    const at = labels.indexOf(m.from as string);
    if (track !== "ring") {
      const end = m.way === "right" ? labels.length - 1 : 0;
      const open = scene.open === m.way || scene.open === "both";
      if (at === end && !open)
        problems.push(
          `${path}.way: it stands at the end of the ${track} and would go off it${track === "road" ? `; a road open ${m.way} runs on` : ""}`,
        );
    }
  });
  const named = (movers as Obj[]).filter((m) => isObj(m) && m.label !== undefined).length;
  if (named > 0 && named < movers.length && problems.length === 0)
    problems.push("movers: give every mover a label, or none");
}

/** checkTrains reads the lengths of movers: of a locomotive on a road, that lies on the road. */
function checkTrains(scene: Obj, track: Track, problems: Problems): void {
  const places = scene.places as MotionPlace[];
  const [first, last] = [places[0]!, places[places.length - 1]!];
  (scene.movers as Mover[]).forEach((m, i) => {
    if (m.length === undefined) return;
    const path = `movers[${i}].length`;
    const before = problems.length;
    if (track !== "road") problems.push(`${path}: only a mover on a road has a length`);
    if (m.thing !== engine)
      problems.push(`${path}: only a train has a length, a mover whose thing is ${engine}`);
    int(m.length, path, problems, 1, farthest);
    if (problems.length > before) return;
    const right = m.way === "right";
    const end = right ? first : last;
    const behind = right ? "left" : "right";
    const tail = places.find((p) => p.label === m.from)!.at - wayOf(m.way) * m.length;
    if ((right ? tail < first.at : tail > last.at) && !isOpen(scene as MotionScene, behind))
      problems.push(
        `${path}: its last carriage would stand past ${end.label}, where the road ends; a road open ${behind} runs on`,
      );
  });
}

/** checkStops reads where movers stand on their way, and which turn round at the end of the road. */
function checkStops(scene: Obj, track: Track, problems: Problems): void {
  const labels = (scene.places as MotionPlace[]).map((p) => p.label);
  (scene.movers as Mover[]).forEach((m, i) => {
    for (const key of ["stops", "turns"] as const) {
      if (m[key] === undefined) continue;
      const path = `movers[${i}].${key}`;
      if (track !== "road") problems.push(`${path}: only on a road, not on a ${track}`);
      else if (m.length !== undefined)
        problems.push(`${path}: a train, a mover with a length, has none`);
    }
    if (m.stops !== undefined && m.turns !== undefined)
      problems.push(`movers[${i}].turns: a mover stops on its way or turns, not both`);
    const open = isOpen(scene as MotionScene, m.way as "left" | "right");
    if (m.turns !== undefined && (m.turns as unknown) !== true)
      problems.push(`movers[${i}].turns: must be true, or left out`);
    else if (m.turns && track === "road" && open)
      problems.push(
        `movers[${i}].turns: the road runs on ${m.way}, so it comes to no end to turn at`,
      );
    if (m.stops === undefined || track !== "road") return;
    const [from, way] = [labels.indexOf(m.from), wayOf(m.way)];
    const end = way > 0 ? labels.length - 1 : 0;
    const seen = new Set<unknown>();
    list(m.stops, `movers[${i}].stops`, problems, 1, mostStops).forEach((stop, k) => {
      const path = `movers[${i}].stops[${k}]`;
      if (!isObj(stop)) {
        problems.push(`${path}: must be a stop, as {"at": "B", "for": 1}`);
        return;
      }
      only(stop, ["at", "for"], path, problems, "a stop");
      int(stop.for, `${path}.for`, problems, 1, longestStop);
      const at = labels.indexOf(stop.at as string);
      if (at < 0) problems.push(`${path}.at: must name a place by its label: ${labels.join(", ")}`);
      else if ((at - from) * way <= 0)
        problems.push(`${path}.at: ${stop.at} is not ahead of it on its way`);
      else if (at === end && !open)
        problems.push(`${path}.at: the road ends at ${stop.at}, and it stops there for good`);
      if (seen.has(stop.at)) problems.push(`${path}.at: it stops at ${stop.at} already`);
      seen.add(stop.at);
    });
  });
}

function checkCurrent(scene: Obj, track: Track, problems: Problems): void {
  if (track !== "river") {
    if (scene.current !== undefined) problems.push("current: only a river has a current");
    return;
  }
  const c = scene.current;
  if (!isObj(c)) {
    problems.push('current: a river has a current, as {"speed": 2, "way": "right"}');
    return;
  }
  only(c, ["speed", "way"], "current", problems, "a current");
  if (scene.rate !== "untold") number2(c.speed, "current.speed", problems, 0.01, fastest);
  else if (c.speed !== undefined)
    problems.push('current.speed: rate "untold" gives the way of the current alone');
  oneOf(c.way, lineWays, "current.way", problems);
}

/** checkUntold refuses what would tell a distance, or how fast a mover goes, in a scene that tells none. */
function checkUntold(scene: Obj, problems: Problems): void {
  for (const key of ["unit", "length", "spans", "marks", "ask"])
    if (scene[key] !== undefined)
      problems.push(`${key}: rate "untold" shows no speed and no distance; leave ${key} out`);
  (Array.isArray(scene.movers) ? scene.movers : []).forEach((m, i) => {
    for (const key of ["length", "stops"])
      if (isObj(m) && m[key] !== undefined)
        problems.push(`movers[${i}].${key}: rate "untold" draws no train and no stop`);
  });
}

/** checkRiver refuses a boat that the current carries the wrong way, or holds still. */
function checkRiver(s: MotionScene, problems: Problems): void {
  if (trackOf(s) !== "river") return;
  s.movers.forEach((m, i) => {
    const against = isUntold(s)
      ? m.speed === 0 && m.way !== s.current!.way
      : sign(velocity(s, i, dec(m.speed!), trueCurrent(s))) * wayOf(m.way) <= 0;
    if (against)
      problems.push(
        m.speed === 0
          ? `movers[${i}].way: a raft drifts with the current, ${s.current!.way}`
          : `movers[${i}].speed: against the current of ${s.current!.speed!} it would not go ${m.way}; make it faster than the current`,
      );
  });
}

function checkClock(s: MotionScene, problems: Problems): void {
  s.movers.forEach((m, i) => {
    if (isAsked(s, "start", i)) return;
    if (s.clock !== undefined && timeText(s, dec(m.start ?? 0)) === undefined)
      problems.push(`movers[${i}].start: sets off between two whole minutes of the clock`);
  });
}

function checkMarks(s: MotionScene, problems: Problems): void {
  if ((s as Obj).marks === undefined) return;
  const labels = s.places.map((p) => p.label);
  const seen = new Set<string>();
  const start = problems.length;
  list((s as Obj).marks, "marks", problems, 1, mostMarks).forEach((k, j) => {
    const path = `marks[${j}]`;
    if (!isObj(k)) {
      problems.push(`${path}: must be a mark, as {"mover": 0, "at": "B"}`);
      return;
    }
    only(k, ["mover", "at", "together"], path, problems, "a mark");
    const before = problems.length;
    int(k.mover, `${path}.mover`, problems, 0, s.movers.length - 1);
    if (!labels.includes(k.at as string))
      problems.push(`${path}.at: must name a place by its label: ${labels.join(", ")}`);
    if (problems.length > before) return;
    const key = `${k.mover}@${k.at}`;
    if (seen.has(key)) problems.push(`${path}: marks the same mover at the same place again`);
    seen.add(key);
    const t = markTime(s, j);
    const who = nameOf(s, k.mover as number);
    if (t === undefined)
      problems.push(`${path}.at: ${who} never gets to ${k.at}; mark a place ahead of it`);
    else if (!isAsked(s, "mark", j) && timeText(s, t) === undefined)
      problems.push(
        `${path}: ${who} gets to ${k.at} after ${write(t)} ${perOf(s)}, which the picture cannot write${s.clock ? " as a whole minute" : " with two decimals"}; move the place or change a speed`,
      );
  });
  if (problems.length > start) return;
  s.marks!.forEach((k, j) => {
    if (k.together !== undefined) checkTogether(s, j, problems);
  });
}

/** checkTogether holds a mark drawn with the one before it to one meeting of two movers. */
function checkTogether(s: MotionScene, j: number, problems: Problems): void {
  const path = `marks[${j}].together`;
  const k = s.marks![j]!;
  const before = s.marks![j - 1];
  if (k.together !== true) problems.push(`${path}: must be true, or left out`);
  else if (!isRing(s))
    problems.push(`${path}: belongs to a ring; the marks of a road stand in rows by themselves`);
  else if (before?.at !== k.at || before.together)
    problems.push(`${path}: joins the mark before it, of one other mover at the same place`);
  else if (isAsked(s, "mark", j) || isAsked(s, "mark", j - 1))
    problems.push(`${path}: writes one time for two marks, and one of them is asked`);
  else if (!same(markTime(s, j - 1)!, markTime(s, j)!))
    problems.push(`${path}: the two movers get to ${k.at} at different times`);
}

function checkAsk(s: MotionScene, problems: Problems): void {
  if (s.ask === undefined) return;
  const a = askedOf(s);
  if (!a) {
    problems.push(
      "ask: must be one value shown as ?: movers[i].speed, movers[i].start, movers[i].length, spans[i], marks[i], current or length",
    );
    return;
  }
  if ("mover" in a) {
    const m = s.movers[a.mover];
    if (!m) problems.push(`ask: there is no movers[${a.mover}]`);
    else if (a.what === "speed" && m.speed === 0)
      problems.push("ask: a raft has no speed of its own to ask");
    else if (a.what === "train" && m.length === undefined)
      problems.push(`ask: movers[${a.mover}] has no length to ask`);
  }
  if (a.what === "span" && !s.spans?.[a.index]) problems.push(`ask: there is no spans[${a.index}]`);
  if (a.what === "mark" && !s.marks?.[a.index]) problems.push(`ask: there is no marks[${a.index}]`);
  if (a.what === "current" && trackOf(s) !== "river")
    problems.push("ask: only a river has a current");
  if (a.what === "length" && !isRing(s)) problems.push("ask: only a ring has a length round");
}

// --- the layout -------------------------------------------------------------------------------

const emojiSize = 40;
const ghostSize = 30;
/** How far apart the two marks of a meeting stand, side by side. */
const ghostStep = 34;
const arrowLength = 46;
const speedSize = 15;
const smallSize = 14;
const labelSize = 18;
const thingSize = 34;
const pillHeight = 24;
/** The size of the words in a pill. */
const pillSize = 16;
const widest = 616;
const placeGap = 44;
/**
 * Setting is how wide the contents of a road's picture go and the sizes of its words. A narrow sheet
 * takes the narrowest of its settings that holds the scene, and the wide one when none does.
 */
type Setting = { widest: number; speed: number; small: number; label: number; pill: number };
const wideSetting: Setting = {
  widest,
  speed: speedSize,
  small: smallSize,
  label: labelSize,
  pill: pillSize,
};
const narrowSettings: readonly Setting[] = [narrowWide, 440, 480, 540, 590].map((wide) => ({
  widest: wide,
  speed: 17,
  small: 16,
  label: 19,
  pill: 17,
}));
/** A phone's sheet tries larger words before those of a narrow one. */
const phoneSettings: readonly Setting[] = [narrowWide, 440, 480, 500, 520].map((wide) => ({
  widest: wide,
  speed: 19,
  small: 18,
  label: 20,
  pill: 18,
}));
/**
 * A train: how short it is drawn at the least, how long about a carriage is with the gap behind it,
 * that gap, and the room over a row for the line that shows its length and the words on it.
 */
const trainLeast = 78;
const carriage = 38;
const coupling = 5;
const trainRoom = 28;
/** The room of a line of a mover's words on a ring with rate. */
const rateLine = 20;
/** An open end: the road past its place, then the steps it fades out in, each a dash of its line. */
const openStub = 14;
const fadeStep = 24;
const fadeSteps = 4;

/** The colour of each mover's arrow, so that a ring tells them apart. */
const moverColors: readonly ColorName[] = ["red", "blue", "green", "purple"];

/** faces tells which way an object's emoji faces: most of the list's animals and vehicles face left. */
const facingRight = new Set(["transport.bicycle", "transport.airplane", "toy.rocket"]);
const facingFront = new Set([
  "person.boy",
  "person.girl",
  "person.child",
  "person.baby",
  "animal.frog",
  "animal.butterfly",
  "animal.lion",
  "animal.fox",
  "animal.bear",
  "animal.panda",
  "animal.koala",
  "animal.owl",
  "animal.penguin",
  "animal.monkey",
  "animal.crab",
  "animal.octopus",
  "nature.wood",
  "nature.log",
  "transport.sailboat",
  "transport.ship",
  "toy.robot",
]);

/** drawFacing places an emoji facing its way, 1 right or -1 left: mirrored to face it. */
export function drawFacing(
  pen: Pen,
  thing: string,
  cx: number,
  cy: number,
  size: number,
  way: number,
): void {
  const code = objects[thing]!.code;
  const faces = facingFront.has(thing) ? 0 : facingRight.has(thing) ? 1 : -1;
  if (faces === 0 || faces === way) {
    pen.emoji(code, cx, cy, size);
    return;
  }
  pen.add(`<g transform="matrix(-1 0 0 1 ${n(2 * cx)} 0)">`);
  pen.emoji(code, cx, cy, size);
  pen.add("</g>");
}

/** What stands left and right of a point on the road: how far it reaches each way. */
type Reach = { f: number; left: number; right: number };

type Glyph = { start?: string; speed: string; name?: string };

function glyphOf(s: MotionScene, i: number, tongue: Tongue): Glyph {
  const m = s.movers[i]!;
  const start = startText(s, m, i, tongue);
  return {
    speed: speedLabel(s, m, i, tongue),
    ...(start === undefined ? {} : { start }),
    ...(m.label === undefined ? {} : { name: tongue.own(m.label) }),
  };
}

/**
 * arrowOf is how long the arrows of a road are, all of one length, so that none looks faster: with
 * rate, or in a language with longer words than English, at least as long as the widest words over
 * one, which would else run over its mover.
 */
function arrowOf(s: MotionScene, tongue: Tongue, setting: Setting): number {
  if (!s.rate && tongue.lang === "en") return arrowLength;
  const labels = s.movers.map((m, i) => textWidth(speedLabel(s, m, i, tongue), setting.speed) + 6);
  return Math.max(arrowLength, ...labels);
}

/** glyphReach is how far a mover's drawing reaches behind it and ahead of it on a road. */
function glyphReach(
  g: Glyph,
  arrow: number,
  setting: Setting,
  train: boolean,
): { back: number; ahead: number } {
  // A train ends where its front is, not in the middle of its engine, and its end is its own item.
  if (train) return { back: 0, ahead: 6 + Math.max(arrow, textWidth(g.speed, setting.speed) + 4) };
  const half = emojiSize / 2;
  const name = g.name ? textWidth(g.name, setting.small) / 2 + 2 : 0;
  const back = Math.max(half, name) + (g.start ? 6 + textWidth(g.start, setting.small) : 0);
  const label = textWidth(g.speed, setting.speed) + 4;
  const ahead = half + 6 + Math.max(arrow, label);
  return { back, ahead: Math.max(ahead, name) };
}

/** ghostBack is how far right of its place a mark stands, so that a train's front is at it. */
function ghostBack(s: MotionScene, j: number): number {
  const m = s.movers[s.marks![j]!.mover]!;
  return m.length === undefined ? 0 : (-wayOf(m.way) * ghostSize) / 2;
}

function markReach(s: MotionScene, j: number, tongue: Tongue, setting: Setting): number {
  return Math.max(ghostSize / 2, textWidth(markLabel(s, j, tongue), setting.small) / 2 + 2);
}

/** Sign is what is drawn over a place of a mover's way: that it stops there so long, or that it turns. */
type Sign = { mover: number; place: number; stop?: MotionStop };
/** The half width of the arrow that turns back. */
const turnHalf = 18;

function signsOf(s: MotionScene): Sign[] {
  return s.movers.flatMap((m, i): Sign[] => [
    ...stopsOf(s, i).map((stop) => ({ mover: i, place: placeIndex(s, stop.at), stop })),
    ...(m.turns ? [{ mover: i, place: endOf(s, i) }] : []),
  ]);
}

type RoadLayout = {
  setting: Setting;
  /** How long each train is drawn, by the index of its mover. */
  trains: Map<number, number>;
  /** Where the road is drawn from and to, past its first and its last place. */
  from: number;
  to: number;
  xs: number[];
  rows: number[];
  /** The row of each mark: its mover's, or one above it where it would touch the mover. */
  markRows: number[];
  signs: Sign[];
  /** The row of each sign, found as a mark's is. */
  signRows: number[];
  rowCount: number;
  rowHeight: number;
  width: number;
  problems: string[];
};

/** fractionOf is where a place stands along the road, 0 at its first place and 1 at its last. */
function fractionOf(s: MotionScene, at: number): number {
  const first = s.places[0]!.at;
  const last = s.places[s.places.length - 1]!.at;
  return last === first ? 0 : (at - first) / (last - first);
}

/**
 * fit finds the longest road that keeps every item within the widest picture: each item stands
 * at its fraction of the road and reaches so far left and right of it.
 */
function fit(items: readonly Reach[], widest: number): { x0: number; length: number } {
  let length = 560;
  for (const a of items)
    for (const b of items)
      if (b.f > a.f) length = Math.min(length, (widest - b.right - a.left) / (b.f - a.f));
  const x0 = margin + Math.max(...items.map((it) => it.left - it.f * length));
  return { x0, length };
}

/** share is how long a train is as a part of the road between its first and its last place. */
function share(s: MotionScene, i: number): number {
  return s.movers[i]!.length! / (s.places[s.places.length - 1]!.at - s.places[0]!.at);
}

/** tailReach is how far the time a train sets off at reaches past the train's end. */
function tailReach(s: MotionScene, i: number, tongue: Tongue, setting: Setting): number {
  const g = glyphOf(s, i, tongue);
  return g.start ? 6 + textWidth(g.start, setting.small) : 2;
}

/**
 * fitTrains fits the road with its trains: each to the scale of the places, but for one that would
 * be drawn too short, or where one place gives no scale, which is as long as a drawing of a train
 * needs, by one place each as long beside the shortest as it is, up to three times.
 */
function fitTrains(
  s: MotionScene,
  items: readonly Reach[],
  tongue: Tongue,
  setting: Setting,
): { x0: number; length: number; trains: Map<number, number> } {
  const at = s.movers.flatMap((m, i) => (m.length === undefined ? [] : [i]));
  const shortest = Math.min(...at.map((i) => s.movers[i]!.length!));
  const drawn = new Map<number, number>();
  if (s.places.length === 1)
    for (const i of at) drawn.set(i, trainLeast * Math.min(3, s.movers[i]!.length! / shortest));
  for (;;) {
    const tails = at.map((i): Reach => {
      const m = s.movers[i]!;
      const f = fractionOf(s, s.places[placeIndex(s, m.from)]!.at);
      const way = wayOf(m.way);
      const reach = tailReach(s, i, tongue, setting);
      const own = drawn.get(i);
      const out = own === undefined ? reach : own + reach;
      const end = own === undefined ? f - way * share(s, i) : f;
      return way > 0 ? { f: end, left: out, right: 0 } : { f: end, left: 0, right: out };
    });
    const { x0, length } = fit([...items, ...tails], setting.widest);
    const short = at.filter((i) => !drawn.has(i) && share(s, i) * length < trainLeast);
    if (short.length === 0) {
      const trains = new Map(at.map((i) => [i, drawn.get(i) ?? share(s, i) * length]));
      return { x0, length, trains };
    }
    for (const i of short) drawn.set(i, trainLeast);
  }
}

function boxesMeet(a: { l: number; r: number }, b: { l: number; r: number }): boolean {
  return a.l < b.r && b.l < a.r;
}

function roadLayout(s: MotionScene, tongue: Tongue): RoadLayout {
  const settings = [...(tongue.phone ? phoneSettings : []), ...narrowSettings];
  for (const setting of tongue.narrow ? settings : []) {
    const lay = roadLayoutIn(s, tongue, setting);
    if (lay.problems.length === 0) return lay;
  }
  return roadLayoutIn(s, tongue, wideSetting);
}

function roadLayoutIn(s: MotionScene, tongue: Tongue, setting: Setting): RoadLayout {
  const problems: string[] = [];
  const things = s.places.some((p) => p.thing !== undefined);
  const items: Reach[] = s.places.map((p) => {
    const w =
      Math.max(textWidth(tongue.own(p.label), setting.label), things ? thingSize : 0) / 2 + 2;
    return { f: fractionOf(s, p.at), left: w, right: w };
  });
  const last = s.places.length > 1 ? 1 : 0;
  const past = (side: "left" | "right") => (isOpen(s, side) ? openStub + fadeSteps * fadeStep : 20);
  items.push({ f: 0, left: past("left"), right: 0 }, { f: last, left: 0, right: past("right") });
  const arrow = arrowOf(s, tongue, setting);
  const movers = s.movers.map((m, i) => {
    const r = glyphReach(glyphOf(s, i, tongue), arrow, setting, m.length !== undefined);
    const f = fractionOf(s, s.places[placeIndex(s, m.from)]!.at);
    return wayOf(m.way) > 0
      ? { f, left: r.back, right: r.ahead }
      : { f, left: r.ahead, right: r.back };
  });
  const marks = (s.marks ?? []).map((k, j) => {
    const w = markReach(s, j, tongue, setting);
    const back = ghostBack(s, j);
    return { f: fractionOf(s, s.places[placeIndex(s, k.at)]!.at), left: w - back, right: w + back };
  });
  const signs = signsOf(s);
  const overs = signs.map(({ place, stop }): Reach => {
    const words = stop && textWidth(stopLabel(s, stop, tongue), setting.small) / 2 + 2;
    const half = words ?? turnHalf;
    return { f: fractionOf(s, s.places[place]!.at), left: half, right: half };
  });
  items.push(...movers, ...marks, ...overs);
  const { x0, length, trains } = fitTrains(s, items, tongue, setting);
  // From here on a train reaches back as far as it is drawn, with the time it sets off at.
  for (const [i, drawn] of trains) {
    const back = drawn + tailReach(s, i, tongue, setting);
    if (wayOf(s.movers[i]!.way) > 0) movers[i]!.left = back;
    else movers[i]!.right = back;
  }
  const xs = s.places.map((p) => x0 + fractionOf(s, p.at) * length);
  // The names of a narrow sheet are larger and its road shorter: where two would touch, it widens.
  if (setting !== wideSetting) {
    const half = (i: number) => textWidth(tongue.own(s.places[i]!.label), setting.label) / 2;
    for (let i = 1; i < xs.length; i++)
      if (xs[i]! - xs[i - 1]! < half(i - 1) + half(i) + 4)
        problems.push(`places[${i}]: its name would touch the one before`);
  }
  for (let i = 1; i < xs.length; i++)
    if (xs[i]! - xs[i - 1]! < placeGap)
      problems.push(
        `places[${i}]: ${s.places[i - 1]!.label} and ${s.places[i]!.label} stand too close to be drawn apart; the road holds about ${Math.floor(length / placeGap)} gaps this short`,
      );
  // Each mover takes the lowest row where it and its marks meet nothing; its marks share its row.
  // One too near its mover to stand beside it takes the lowest free row above.
  const spans: { l: number; r: number }[][] = [];
  const rows: number[] = [];
  const markRows: number[] = [];
  const signRows: number[] = [];
  const free = (from: number, boxes: { l: number; r: number }[]) => {
    let row = from;
    while (spans[row]?.some((o) => boxes.some((b) => boxesMeet(o, b)))) row++;
    spans[row] = [...(spans[row] ?? []), ...boxes];
    return row;
  };
  s.movers.forEach((_, i) => {
    const boxOf = (it: Reach) => ({
      l: x0 + it.f * length - it.left - 4,
      r: x0 + it.f * length + it.right + 4,
    });
    const boxes = [boxOf(movers[i]!)];
    /** What stands over the mover's way: where it is, and in which list its row goes. */
    const over = [
      ...(s.marks ?? []).flatMap((k, j) =>
        k.mover === i ? [{ box: boxOf(marks[j]!), into: markRows, at: j }] : [],
      ),
      ...signs.flatMap((k, j) =>
        k.mover === i ? [{ box: boxOf(overs[j]!), into: signRows, at: j }] : [],
      ),
    ];
    const near: typeof over = [];
    const beside: typeof over = [];
    for (const o of over) {
      if (boxes.some((b) => boxesMeet(b, o.box))) near.push(o);
      else {
        boxes.push(o.box);
        beside.push(o);
      }
    }
    const row = free(0, boxes);
    rows.push(row);
    for (const o of beside) o.into[o.at] = row;
    for (const o of near) o.into[o.at] = free(row + 1, [o.box]);
  });
  const width = Math.max(...items.map((it) => x0 + it.f * length + it.right)) + margin;
  const tall = s.movers.some((m) => m.label !== undefined) || (s.marks ?? []).length > 0;
  spanEnds(s).forEach(([a, b], k) => {
    const room = Math.abs(xs[b]! - xs[a]!);
    if (room < textWidth(spanLabel(s, k, tongue), setting.pill) + 24)
      problems.push(
        `spans[${k}]: ${room < 1 ? "joins" : "is too short to hold"} its length; span places further apart`,
      );
  });
  if (width > setting.widest + 2 * margin + 1)
    problems.push(`places: the picture would be ${Math.round(width)} px wide; use shorter labels`);
  return {
    setting,
    trains,
    from: isOpen(s, "left") ? margin : x0 - 20,
    to: isOpen(s, "right") ? width - margin : x0 + length * last + 20,
    xs,
    rows,
    markRows,
    signs,
    signRows,
    rowCount: spans.length,
    rowHeight: (tall ? 70 : 54) + (trains.size > 0 ? trainRoom : 0),
    width,
    problems,
  };
}

/** spanLevels gives each span a level under the road, so that spans that share a stretch keep apart. */
function spanLevels(xs: readonly number[], ends: readonly [number, number][]): number[] {
  const levels: number[] = [];
  ends.forEach(([a, b], i) => {
    const lo = Math.min(xs[a]!, xs[b]!);
    const hi = Math.max(xs[a]!, xs[b]!);
    let level = 0;
    while (
      ends.some(([c, d], j) => {
        if (j >= i || levels[j] !== level) return false;
        const lo2 = Math.min(xs[c]!, xs[d]!);
        const hi2 = Math.max(xs[c]!, xs[d]!);
        return lo < hi2 - 1 && lo2 < hi - 1;
      })
    )
      level++;
    levels.push(level);
  });
  return levels;
}

function spanEnds(s: MotionScene): [number, number][] {
  return (s.spans ?? []).map((sp) => [placeIndex(s, sp.from), placeIndex(s, sp.to)]);
}

// --- drawing a road or a river ----------------------------------------------------------------

function arrowHead(pen: Pen, tip: P, dir: P, fill: string, size: number): void {
  const len = Math.hypot(dir.x, dir.y) || 1;
  const u = { x: dir.x / len, y: dir.y / len };
  const back = { x: tip.x - u.x * size, y: tip.y - u.y * size };
  pen.el("path", {
    d: poly([
      tip,
      { x: back.x - u.y * size * 0.55, y: back.y + u.x * size * 0.55 },
      { x: back.x + u.y * size * 0.55, y: back.y - u.x * size * 0.55 },
    ]),
    fill,
    stroke: ink,
    "stroke-width": 2,
    "stroke-linejoin": "round",
  });
}

/** stroke draws a path twice, ink under its colour, so that it reads on any ground. */
function stroke(pen: Pen, d: string, color: string, width: number, cls?: string): void {
  pen.el("path", {
    d,
    fill: "none",
    stroke: ink,
    "stroke-width": width + 2.5,
    "stroke-linecap": "round",
  });
  pen.el("path", {
    d,
    fill: "none",
    stroke: color,
    "stroke-width": width,
    "stroke-linecap": "round",
    ...(cls ? { class: cls } : {}),
  });
}

function pill(
  pen: Pen,
  cx: number,
  cy: number,
  words: string,
  edge: string,
  cls: string,
  size = pillSize,
): void {
  const w = textWidth(words, size) + 16;
  pen.add(`<g class="${cls}">`);
  pen.el("rect", {
    x: cx - w / 2,
    y: cy - pillHeight / 2,
    width: w,
    height: pillHeight,
    rx: pillHeight / 2,
    fill: "#ffffff",
    stroke: edge,
    "stroke-width": 2,
  });
  pen.text(cx, cy, words, { size });
  pen.add("</g>");
}

/** drawTrain draws a train that ends its way at x: its engine, its carriages and its length over them. */
function drawTrain(
  pen: Pen,
  s: MotionScene,
  i: number,
  x: number,
  cy: number,
  long: number,
  setting: Setting,
): void {
  const way = wayOf(s.movers[i]!.way);
  const color = colors[moverColors[i]!];
  const count = Math.max(1, Math.round((long - emojiSize) / carriage));
  const step = (long - emojiSize) / count;
  const low = cy + 14;
  for (let k = 0; k < count; k++) {
    // The gap is in front of each carriage, its coupling across it: the last ends the train.
    const front = x - way * (emojiSize + k * step);
    const end = front - way * step;
    const left = Math.min(front - way * coupling, end);
    const wide = step - coupling;
    pen.el("path", {
      d: `M${n(front + way * 3)} ${n(low - 3)}H${n(front - way * coupling)}`,
      stroke: ink,
      "stroke-width": 3,
    });
    pen.add('<g class="carriage">');
    pen.el("rect", {
      x: left,
      y: cy - 10,
      width: wide,
      height: low - cy + 10,
      rx: 4,
      fill: color.fill,
      stroke: ink,
      "stroke-width": 2,
    });
    for (const side of [0.27, 0.73]) {
      pen.el("rect", {
        x: left + wide * side - 4,
        y: cy - 5,
        width: 8,
        height: 8,
        rx: 1.5,
        fill: "#ffffff",
        stroke: ink,
        "stroke-width": 1.5,
      });
      pen.el("circle", { cx: left + wide * side, cy: low + 1, r: 4, fill: ink });
    }
    pen.add("</g>");
  }
  pen.add('<g class="mover">');
  drawFacing(pen, engine, x - (way * emojiSize) / 2, cy, emojiSize, way);
  pen.add("</g>");
  const y = cy - emojiSize / 2 - 6;
  const tail = x - way * long;
  pen.el("path", {
    d: `M${n(tail)} ${n(y)}H${n(x)}M${n(tail)} ${n(y - 5)}V${n(y + 5)}M${n(x)} ${n(y - 5)}V${n(y + 5)}`,
    stroke: color.dark,
    "stroke-width": 2.5,
    "stroke-linecap": "round",
    class: "train",
  });
  pen.text((x + tail) / 2, y - 12, trainLabel(s, i, pen.tongue), { size: setting.speed });
}

function drawGlyph(
  pen: Pen,
  s: MotionScene,
  i: number,
  x: number,
  cy: number,
  arrow: number,
  setting: Setting,
  train: number | undefined,
): void {
  const m = s.movers[i]!;
  const g = glyphOf(s, i, pen.tongue);
  const way = wayOf(m.way);
  const color = colors[moverColors[i]!];
  // How far the mover's drawing goes ahead of its place and behind it: a train's front is at it.
  const [ahead, behind] = train === undefined ? [emojiSize / 2, emojiSize / 2] : [0, train];
  if (train === undefined) {
    pen.add('<g class="mover">');
    drawFacing(pen, m.thing, x, cy, emojiSize, way);
    pen.add("</g>");
  } else drawTrain(pen, s, i, x, cy, train, setting);
  const a0 = x + way * (ahead + 6);
  const a1 = a0 + way * arrow;
  stroke(pen, `M${n(a0)} ${n(cy + 6)}H${n(a1 - way * 10)}`, color.fill, 4, "way");
  arrowHead(pen, { x: a1, y: cy + 6 }, { x: way, y: 0 }, color.fill, 13);
  if (g.speed)
    pen.text((a0 + a1) / 2, cy - (pen.tongue.phone ? 14 : 11), g.speed, { size: setting.speed });
  if (g.start) {
    const back = x - way * (behind + 6);
    pen.text(back, cy + 2, g.start, {
      size: setting.small,
      anchor: way > 0 ? "end" : "start",
    });
  }
  if (g.name)
    pen.text(x + (way * (ahead - behind)) / 2, cy + emojiSize / 2 + 12, g.name, {
      size: setting.small,
    });
}

function drawGhostThing(pen: Pen, m: Mover, x: number, cy: number): void {
  pen.add('<g class="mark" opacity="0.5">');
  drawFacing(pen, m.thing, x, cy, ghostSize, wayOf(m.way));
  pen.add("</g>");
}

/**
 * drawMeeting draws mark j and the one after it, of one place and time, side by side, the time once
 * beneath them; the one that faces right stands on the left, so that two who meet face each other.
 */
function drawMeeting(pen: Pen, s: MotionScene, j: number, x: number, cy: number): void {
  const met = [j, j + 1].map((k) => s.movers[s.marks![k]!.mover]!);
  met.sort((a, b) => wayOf(b.way) - wayOf(a.way));
  drawGhostThing(pen, met[0]!, x - ghostStep / 2, cy);
  drawGhostThing(pen, met[1]!, x + ghostStep / 2, cy);
  pen.text(x, cy + ghostSize / 2 + 12, markLabel(s, j, pen.tongue), { size: smallSize });
}

function drawGhost(
  pen: Pen,
  s: MotionScene,
  j: number,
  x: number,
  cy: number,
  setting: Setting,
): void {
  const k = s.marks![j]!;
  drawGhostThing(pen, s.movers[k.mover]!, x, cy);
  pen.text(x, cy + ghostSize / 2 + 12, markLabel(s, j, pen.tongue), {
    size: setting.small,
    fill: colors[moverColors[k.mover]!].dark,
  });
}

/** drawSign draws a stop, its words over an arrow head that points down to the place, or a turn. */
function drawSign(pen: Pen, s: MotionScene, sign: Sign, x: number, cy: number, setting: Setting) {
  const color = colors[moverColors[sign.mover]!];
  pen.add(`<g class="${sign.stop ? "stop" : "turn"}">`);
  if (sign.stop) {
    const words = stopLabel(s, sign.stop, pen.tongue);
    pen.text(x, cy - 4, words, { size: setting.small, fill: color.dark });
    arrowHead(pen, { x, y: cy + 21 }, { x: 0, y: 1 }, color.fill, 13);
  } else {
    const way = wayOf(s.movers[sign.mover]!.way);
    const [back, bend, low, high] = [x - way * 14, x + way * 6, cy + 10, cy - 8];
    const turn = `A9 9 0 0 ${way > 0 ? 0 : 1} ${n(bend)} ${n(high)}`;
    stroke(pen, `M${n(back)} ${n(low)}H${n(bend)}${turn}H${n(back + way * 8)}`, color.fill, 4);
    arrowHead(pen, { x: back - way * 2, y: high }, { x: -way, y: 0 }, color.fill, 13);
  }
  pen.add("</g>");
}

/**
 * drawOpenRoad draws a road that runs on past an end, or both: its outline stops there, and the
 * road goes on in steps, each fainter than the one before.
 */
function drawOpenRoad(pen: Pen, s: MotionScene, x0: number, x1: number, top: number, h: number) {
  const fade = fadeSteps * fadeStep;
  const [left, right] = [isOpen(s, "left"), isOpen(s, "right")];
  const [b0, b1] = [left ? x0 + fade : x0, right ? x1 - fade : x1];
  const slab = (from: number, to: number, outlined: string, dash: string, cls?: string) => {
    pen.el("rect", {
      x: from,
      y: top,
      width: to - from,
      height: h,
      fill: "#6b7383",
      ...(cls ? { class: cls } : {}),
    });
    pen.el("path", {
      d: outlined,
      fill: "none",
      stroke: ink,
      "stroke-width": outline,
      "stroke-linejoin": "round",
    });
    pen.el("path", {
      d: dash,
      stroke: "#ffffff",
      "stroke-width": 2.5,
      "stroke-dasharray": "14 10",
    });
  };
  const low = top + h;
  const middle = top + h / 2;
  const along = (y: number, from: number, to: number) => `M${n(from)} ${n(y)}H${n(to)}`;
  const both = (from: number, to: number) => along(top, from, to) + along(low, from, to);
  const closed = left
    ? right
      ? ""
      : `M${n(b1)} ${n(top)}V${n(low)}`
    : `M${n(b0)} ${n(top)}V${n(low)}`;
  slab(b0, b1, both(b0, b1) + closed, along(middle, b0 + 10, right ? b1 : b1 - 10), "road");
  for (const side of [...(left ? [-1] : []), ...(right ? [1] : [])])
    for (let k = 0; k < fadeSteps; k++) {
      const from = side > 0 ? b1 + k * fadeStep : b0 - (k + 1) * fadeStep;
      pen.add(`<g opacity="${n(1 - (k + 1) / (fadeSteps + 1))}">`);
      slab(from, from + fadeStep, both(from, from + fadeStep), along(middle, from + 5, from + 19));
      pen.add("</g>");
    }
}

function drawRoadBand(
  pen: Pen,
  s: MotionScene,
  x0: number,
  x1: number,
  top: number,
  setting: Setting,
): number {
  const river = trackOf(s) === "river";
  const h = river ? 48 : 26;
  if (s.open) {
    drawOpenRoad(pen, s, x0, x1, top, h);
    return h;
  }
  pen.el("rect", {
    x: x0,
    y: top,
    width: x1 - x0,
    height: h,
    rx: river ? 6 : 4,
    fill: river ? "#9cc6f0" : "#6b7383",
    stroke: ink,
    "stroke-width": outline,
    class: river ? "river" : "road",
  });
  if (!river) {
    pen.el("path", {
      d: `M${n(x0 + 10)} ${n(top + h / 2)}H${n(x1 - 10)}`,
      stroke: "#ffffff",
      "stroke-width": 2.5,
      "stroke-dasharray": "14 10",
    });
    return h;
  }
  const way = wayOf(s.current!.way);
  const label = currentLabel(s, pen.tongue);
  const mid = (x0 + x1) / 2;
  const w = textWidth(label, setting.pill) + 16;
  for (const x of [x0 + 34, mid - w / 2 - 40, mid + w / 2 + 40, x1 - 34]) {
    const d = `M${n(x - way * 16)} ${n(top + h / 2)}H${n(x + way * 8)}`;
    pen.el("path", { d, stroke: colors.blue.dark, "stroke-width": 3, "stroke-linecap": "round" });
    arrowHead(pen, { x: x + way * 16, y: top + h / 2 }, { x: way, y: 0 }, colors.blue.dark, 9);
  }
  pill(pen, mid, top + h / 2, label, colors.blue.dark, "current", setting.pill);
  return h;
}

function drawRoad(s: MotionScene, pen: Pen): { width: number; height: number } {
  const lay = roadLayout(s, pen.tongue);
  const { xs, rowHeight, setting } = lay;
  const top = margin + 4;
  const room = lay.trains.size > 0 ? trainRoom : 0;
  const rowY = (row: number) => top + (lay.rowCount - 1 - row) * rowHeight + room + 26;
  const arrow = arrowOf(s, pen.tongue, setting);
  s.movers.forEach((m, i) => {
    const x = xs[placeIndex(s, m.from)]!;
    drawGlyph(pen, s, i, x, rowY(lay.rows[i]!), arrow, setting, lay.trains.get(i));
  });
  (s.marks ?? []).forEach((k, j) => {
    const x = xs[placeIndex(s, k.at)]! + ghostBack(s, j);
    drawGhost(pen, s, j, x, rowY(lay.markRows[j]!), setting);
  });
  lay.signs.forEach((sign, j) => {
    drawSign(pen, s, sign, xs[sign.place]!, rowY(lay.signRows[j]!), setting);
  });
  const roadTop = top + lay.rowCount * rowHeight + 6;
  const h = drawRoadBand(pen, s, lay.from, lay.to, roadTop, setting);
  const river = trackOf(s) === "river";
  const things = s.places.some((p) => p.thing !== undefined);
  let y = roadTop + h;
  s.places.forEach((p, i) => {
    const x = xs[i]!;
    pen.add('<g class="place">');
    if (river)
      pen.el("rect", {
        x: x - 7,
        y: roadTop + h - 14,
        width: 14,
        height: 22,
        rx: 2,
        fill: colors.brown.fill,
        stroke: ink,
        "stroke-width": 2,
      });
    else
      pen.el("circle", {
        cx: x,
        cy: roadTop + h / 2,
        r: 7,
        fill: "#ffffff",
        stroke: ink,
        "stroke-width": outline,
      });
    pen.add("</g>");
    if (p.thing) pen.emoji(objects[p.thing]!.code, x, y + 8 + thingSize / 2, thingSize);
    pen.text(x, y + (things ? thingSize + 8 : 0) + 18, pen.tongue.own(p.label), {
      size: setting.label,
    });
  });
  y += (things ? thingSize + 8 : 0) + 30;
  const ends = spanEnds(s);
  const levels = spanLevels(xs, ends);
  ends.forEach(([a, b], k) => {
    const cy = y + 14 + levels[k]! * 32;
    const lo = Math.min(xs[a]!, xs[b]!);
    const hi = Math.max(xs[a]!, xs[b]!);
    pen.el("path", {
      d: `M${n(lo)} ${n(cy)}H${n(hi)}M${n(lo)} ${n(cy - 8)}V${n(cy + 8)}M${n(hi)} ${n(cy - 8)}V${n(cy + 8)}`,
      stroke: colors.purple.fill,
      "stroke-width": 3,
      "stroke-linecap": "round",
      class: "span",
    });
    const words = spanLabel(s, k, pen.tongue);
    pill(pen, (lo + hi) / 2, cy, words, colors.purple.fill, "length", setting.pill);
  });
  const deepest = ends.length === 0 ? -1 : Math.max(...levels);
  const bottom = ends.length === 0 ? y : y + 14 + deepest * 32 + pillHeight / 2;
  return { width: lay.width, height: bottom + margin };
}

// --- drawing a ring -----------------------------------------------------------------------------

/** The half width of a lane of the ring; the track is two lanes, inner and outer. */
const lane = 17;
/** The radius of a ring's middle line, and the most it grows to for the words of a language. */
const ringRadius = 140;
const ringMost = 190;
const ringEmoji = 26;
/** A mover on the ring stands on a white disc, so that a dark emoji reads on the dark track. */
const disc = 16;
const ringArrow = 64;
/** How far out from the track the first span runs, and how far apart the levels of spans are. */
const spanGap = 14;
const spanLevel = 30;

function angleOf(s: MotionScene, at: number): number {
  return -Math.PI / 2 + (2 * Math.PI * at) / roundOf(s);
}

function polar(r: number, a: number): P {
  return { x: r * Math.cos(a), y: r * Math.sin(a) };
}

/** outside is where a box w by h stands just outside radius r at angle a: it touches the circle. */
function outside(r: number, a: number, w: number, h: number): P {
  const u = polar(1, a);
  return polar(r + Math.abs(u.x) * (w / 2) + Math.abs(u.y) * (h / 2), a);
}

/** inside is where a box w by h stands just inside radius r at angle a. */
function inside(r: number, a: number, w: number, h: number): P {
  const u = polar(1, a);
  return polar(r - Math.abs(u.x) * (w / 2) - Math.abs(u.y) * (h / 2), a);
}

type Box = { x0: number; y0: number; x1: number; y1: number };

/** beyond is how far from the centre the far side of a box w by h at c, at angle a, reaches. */
function beyond(c: P, a: number, w: number, h: number): number {
  return Math.hypot(c.x, c.y) + Math.abs(Math.cos(a)) * (w / 2) + Math.abs(Math.sin(a)) * (h / 2);
}

function boxAt(c: P, w: number, h: number): Box {
  return { x0: c.x - w / 2, y0: c.y - h / 2, x1: c.x + w / 2, y1: c.y + h / 2 };
}

function overlap(a: Box, b: Box): boolean {
  return a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
}

/** A part of a ring's picture: where it stands, who it belongs to, how to draw it. */
type Part = { box: Box; owner: string; draw: (pen: Pen) => void };

/** RingMover is where a mover stands on the ring: its lane, its angle, and its arrow's ends. */
type RingMover = { i: number; rr: number; a: number; a0: number; a1: number; outer: boolean };

type RingParts = {
  r: number;
  parts: Part[];
  movers: RingMover[];
  arcs: Arc[];
};

/**
 * ringMovers puts each mover on the track just past its place, its way: the first mover of a
 * place in the inner lane, one going the other way from it in the inner lane too, on the other
 * side of the place, and one going the same way in the outer lane.
 */
function ringMovers(s: MotionScene, r: number): RingMover[] {
  const lanes = new Map<string, number>();
  return s.movers.map((m, i) => {
    const key = `${m.from}|${m.way}`;
    const k = lanes.get(key) ?? 0;
    lanes.set(key, k + 1);
    const outer = k > 0;
    const rr = outer ? r + lane : r - lane;
    const way = wayOf(m.way);
    const at = angleOf(s, s.places[placeIndex(s, m.from)]!.at);
    const a = at + (way * (disc + 6)) / rr;
    const a0 = a + (way * (disc + 4)) / rr;
    return { i, rr, a, a0, a1: a0 + (way * ringArrow) / rr, outer };
  });
}

/**
 * rateWords puts a mover's name and start over its "4 m each minute", too long to stand inside the
 * ring beside another's, outside its arrow, from the radius given on.
 */
function rateWords(rm: RingMover, from: number, name: string, speed: string): Part {
  const lines = [
    ...(name ? [{ words: name, size: smallSize, fill: ink }] : []),
    { words: speed, size: speedSize, fill: colors[moverColors[rm.i]!].dark },
  ];
  const w = Math.max(...lines.map((l) => textWidth(l.words, l.size))) + 6;
  const h = lines.length * rateLine;
  const angle = (rm.a0 + rm.a1) / 2;
  const c = outside(from, angle, w, h);
  return {
    box: boxAt(c, w, h),
    owner: `movers[${rm.i}]`,
    draw: (pen) => {
      lines.forEach(({ words, size, fill }, k) => {
        pen.text(c.x, c.y + (k - (lines.length - 1) / 2) * rateLine, words, { size, fill });
      });
    },
  };
}

/** ringParts lays out a ring centred on 0, 0: what stands outside it, inside it and round it. */
function ringParts(s: MotionScene, r: number, tongue: Tongue): RingParts {
  const parts: Part[] = [];
  const edge = r + 2 * lane;
  const arcs = ringArcs(s, edge, tongue);
  const levels = Math.max(0, ...arcs.map((a) => a.level + 1));
  const base =
    levels > 0 ? edge + spanGap + (levels - 1) * spanLevel + pillHeight / 2 + 6 : edge + 4;
  for (const [k, arc] of arcs.entries()) {
    const w = textWidth(arc.label, 16) + 16;
    parts.push({ box: boxAt(arc.at, w, pillHeight), owner: `spans[${k}]`, draw: () => {} });
  }
  const reach = s.places.map(() => base);
  s.places.forEach((p, i) => {
    const a = angleOf(s, p.at);
    const words = tongue.own(p.label);
    const lw = textWidth(words, labelSize) + 4;
    const lc = outside(reach[i]!, a, lw, 24);
    reach[i] = beyond(lc, a, lw, 24) + 4;
    parts.push({
      box: boxAt(lc, lw, 24),
      owner: `places[${i}]`,
      draw: (pen) => pen.text(lc.x, lc.y, words, { size: labelSize }),
    });
    if (p.thing) {
      const tc = outside(reach[i]!, a, thingSize, thingSize);
      reach[i] = beyond(tc, a, thingSize, thingSize) + 2;
      const code = objects[p.thing]!.code;
      parts.push({
        box: boxAt(tc, thingSize, thingSize),
        owner: `places[${i}]`,
        draw: (pen) => pen.emoji(code, tc.x, tc.y, thingSize),
      });
    }
    const marks = (s.marks ?? []).flatMap((k, j) => (k.at === p.label ? [j] : []));
    for (const j of marks) {
      if (s.marks![j]!.together) continue;
      const label = markLabel(s, j, tongue);
      const met = s.marks![j + 1]?.together === true;
      const w = Math.max(ghostSize + (met ? ghostStep : 0), textWidth(label, smallSize) + 4);
      const h = ghostSize + 20;
      const c = outside(reach[i]!, a, w, h);
      reach[i] = beyond(c, a, w, h) + 4;
      parts.push({
        box: boxAt(c, w, h),
        owner: `marks[${j}]`,
        draw: (pen) =>
          met
            ? drawMeeting(pen, s, j, c.x, c.y - 10)
            : drawGhost(pen, s, j, c.x, c.y - 10, wideSetting),
      });
    }
  });
  const movers = ringMovers(s, r);
  const rated = new Set<string>();
  for (const rm of movers) {
    const g = glyphOf(s, rm.i, tongue);
    const color = colors[moverColors[rm.i]!].dark;
    const below = [g.name, g.start].filter((t): t is string => t !== undefined).join(", ");
    if (s.rate === "each") {
      // Two that go one way from one place have their words one just further out than the other.
      const m = s.movers[rm.i]!;
      const key = `${m.from}|${m.way}`;
      let from = base;
      let part = rateWords(rm, from, below, g.speed);
      while (rated.has(key) && parts.some((p) => overlap(part.box, p.box))) {
        from += 2;
        part = rateWords(rm, from, below, g.speed);
      }
      rated.add(key);
      parts.push(part);
      continue;
    }
    const place = (words: string, angle: number, size: number, fill: string) => {
      const w = textWidth(words, size) + 6;
      const c = rm.outer
        ? outside(base, angle, w, size + 6)
        : inside(r - 2 * lane - 4, angle, w, size + 6);
      parts.push({
        box: boxAt(c, w, size + 6),
        owner: `movers[${rm.i}]`,
        draw: (pen) => pen.text(c.x, c.y, words, { size, fill }),
      });
      return c;
    };
    if (g.speed) place(g.speed, (rm.a0 + rm.a1) / 2, speedSize, color);
    // With no speed over its arrow a name stands there, clear of the name of the place.
    if (below) place(below, g.speed ? rm.a : (rm.a0 + rm.a1) / 2, smallSize, ink);
  }
  return { r, parts, movers, arcs };
}

type Arc = { ra: number; a0: number; a1: number; label: string; at: P; level: number };

/**
 * ringArcs lays the spans round the ring just outside the track, clockwise from one place to the
 * other; spans that share a stretch of the ring go one level further out.
 */
function ringArcs(s: MotionScene, edge: number, tongue: Tongue): Arc[] {
  const arcs = (s.spans ?? []).map((sp, k) => {
    const a0 = angleOf(s, s.places[placeIndex(s, sp.from)]!.at);
    let a1 = angleOf(s, s.places[placeIndex(s, sp.to)]!.at);
    if (a1 <= a0) a1 += 2 * Math.PI;
    return { ra: 0, a0, a1, label: spanLabel(s, k, tongue), at: { x: 0, y: 0 }, level: 0 };
  });
  arcs.forEach((arc, i) => {
    const meets = (o: Arc) =>
      [-2 * Math.PI, 0, 2 * Math.PI].some(
        (shift) => arc.a0 < o.a1 + shift && o.a0 + shift < arc.a1,
      );
    while (arcs.some((o, j) => j < i && o.level === arc.level && meets(o))) arc.level++;
    arc.ra = edge + spanGap + arc.level * spanLevel;
    arc.at = polar(arc.ra, (arc.a0 + arc.a1) / 2);
  });
  return arcs;
}

function ringCentre(s: MotionScene, tongue: Tongue): { top: string; bottom: string; w: number } {
  const top = `${s.ask === "length" ? "?" : s.length} ${unitWord(unitOf(s), tongue)}`;
  const bottom = inRu(tongue) ? "по кругу" : "round";
  return { top, bottom, w: Math.max(textWidth(top, 18), textWidth(bottom, 15)) + 8 };
}

type RingLayout = {
  ring: RingParts;
  cx: number;
  cy: number;
  width: number;
  height: number;
  problems: string[];
};

/**
 * ringLayout lays a ring out at its size; in a language whose words are longer than the English the
 * check laid out, at the first larger size that keeps them apart.
 */
function ringLayout(s: MotionScene, tongue: Tongue): RingLayout {
  const usual = ringLayoutAt(s, tongue, ringRadius);
  if (tongue.lang === "en" || usual.problems.length === 0) return usual;
  for (let r = ringRadius + 10; r <= ringMost; r += 10) {
    const larger = ringLayoutAt(s, tongue, r);
    if (larger.problems.length === 0) return larger;
  }
  return usual;
}

function ringLayoutAt(s: MotionScene, tongue: Tongue, radius: number): RingLayout {
  const problems: string[] = [];
  const extent = (p: RingParts) => {
    const boxes = [
      ...p.parts.map((o) => o.box),
      ...p.arcs.map((a) => boxAt(a.at, textWidth(a.label, 16) + 16, pillHeight)),
    ];
    const radius = Math.max(p.r + 2 * lane, ...p.arcs.map((a) => a.ra + 2));
    return {
      x0: Math.min(-radius, ...boxes.map((b) => b.x0)),
      x1: Math.max(radius, ...boxes.map((b) => b.x1)),
      y0: Math.min(-radius, ...boxes.map((b) => b.y0)),
      y1: Math.max(radius, ...boxes.map((b) => b.y1)),
    };
  };
  let ring = ringParts(s, radius, tongue);
  let e = extent(ring);
  while (e.x1 - e.x0 > widest && ring.r > 110) {
    ring = ringParts(s, ring.r - 8, tongue);
    e = extent(ring);
  }
  if (e.x1 - e.x0 > widest)
    problems.push(
      `places: the ring with its labels, things, marks and spans would be ${Math.round(e.x1 - e.x0)} px wide, more than ${widest}; use fewer spans or things`,
    );
  const length = roundOf(s);
  s.places.forEach((p, i) => {
    const next = s.places[(i + 1) % s.places.length]!;
    const gap = (next.at - p.at + length) % length;
    if (s.places.length > 1 && (gap / length) * 2 * Math.PI * ring.r < placeGap)
      problems.push(
        `places[${(i + 1) % s.places.length}]: ${p.label} and ${next.label} stand too close round the ring to be drawn apart`,
      );
  });
  const { parts } = ring;
  for (let a = 0; a < parts.length; a++)
    for (let b = a + 1; b < parts.length; b++)
      if (parts[a]!.owner !== parts[b]!.owner && overlap(parts[a]!.box, parts[b]!.box))
        problems.push(
          `${parts[b]!.owner}: is drawn over ${parts[a]!.owner}; ${
            parts[b]!.owner.startsWith("spans")
              ? "use fewer spans"
              : "move the places further apart round the ring"
          }`,
        );
  const centre = isUntold(s) ? undefined : boxAt({ x: 0, y: 0 }, ringCentre(s, tongue).w, 46);
  for (const p of parts)
    if (centre && overlap(p.box, centre))
      problems.push(`${p.owner}: is drawn over the length in the middle of the ring`);
  const ms = ring.movers;
  for (let a = 0; a < ms.length; a++)
    for (let b = a + 1; b < ms.length; b++) {
      const x = ms[a]!;
      const y = ms[b]!;
      if (x.rr !== y.rr) continue;
      const lo = (m: RingMover) => Math.min(m.a - disc / m.rr, m.a1);
      const hi = (m: RingMover) => Math.max(m.a + disc / m.rr, m.a1);
      const apart = [-2 * Math.PI, 0, 2 * Math.PI].every(
        (shift) => hi(x) + shift <= lo(y) || hi(y) <= lo(x) + shift,
      );
      if (!apart)
        problems.push(
          `movers[${b}]: stands over movers[${a}] or its arrow on the track; start it at a place further round`,
        );
    }
  const sameWay = new Map<string, number>();
  s.movers.forEach((m, i) => {
    const key = `${m.from}|${m.way}`;
    sameWay.set(key, (sameWay.get(key) ?? 0) + 1);
    if (sameWay.get(key)! > 2)
      problems.push(
        `movers[${i}]: a place has two lanes; at most two movers set off from it one way`,
      );
  });
  return {
    ring,
    cx: margin - e.x0,
    cy: margin - e.y0,
    width: e.x1 - e.x0 + 2 * margin,
    height: e.y1 - e.y0 + 2 * margin,
    problems,
  };
}

function drawRing(s: MotionScene, pen: Pen): { width: number; height: number } {
  const lay = ringLayout(s, pen.tongue);
  const { r, parts, movers, arcs } = lay.ring;
  const sub = pen.sub();
  sub.el("circle", {
    cx: 0,
    cy: 0,
    r: r + 2 * lane,
    fill: "#6b7383",
    stroke: ink,
    "stroke-width": outline,
    class: "ring",
  });
  sub.el("circle", {
    cx: 0,
    cy: 0,
    r: r - 2 * lane,
    fill: "#ffffff",
    stroke: ink,
    "stroke-width": outline,
  });
  sub.el("circle", {
    cx: 0,
    cy: 0,
    r,
    fill: "none",
    stroke: "#ffffff",
    "stroke-width": 2.5,
    "stroke-dasharray": "14 10",
  });
  for (const p of s.places) {
    const a = angleOf(s, p.at);
    const i0 = polar(r - 2 * lane, a);
    const o0 = polar(r + 2 * lane, a);
    const d = `M${n(i0.x)} ${n(i0.y)}L${n(o0.x)} ${n(o0.y)}`;
    sub.add('<g class="place">');
    sub.el("path", { d, stroke: ink, "stroke-width": 8 });
    sub.el("path", { d, stroke: "#ffffff", "stroke-width": 4.5 });
    sub.add("</g>");
  }
  for (const rm of movers) {
    const m = s.movers[rm.i]!;
    const way = wayOf(m.way);
    const color = colors[moverColors[rm.i]!].fill;
    const p0 = polar(rm.rr, rm.a0);
    const p1 = polar(rm.rr, rm.a1 - (way * 10) / rm.rr);
    stroke(
      sub,
      `M${n(p0.x)} ${n(p0.y)}A${n(rm.rr)} ${n(rm.rr)} 0 0 ${way > 0 ? 1 : 0} ${n(p1.x)} ${n(p1.y)}`,
      color,
      4,
      "way",
    );
    const tip = polar(rm.rr, rm.a1);
    arrowHead(sub, tip, { x: -Math.sin(rm.a1) * way, y: Math.cos(rm.a1) * way }, color, 13);
    const c = polar(rm.rr, rm.a);
    sub.add('<g class="mover">');
    sub.el("circle", {
      cx: c.x,
      cy: c.y,
      r: disc,
      fill: "#ffffff",
      stroke: color,
      "stroke-width": outline,
    });
    drawFacing(sub, m.thing, c.x, c.y, ringEmoji, -Math.sin(rm.a) * way >= 0 ? 1 : -1);
    sub.add("</g>");
  }
  for (const part of parts) part.draw(sub);
  for (const arc of arcs) {
    const p0 = polar(arc.ra, arc.a0);
    const p1 = polar(arc.ra, arc.a1);
    const large = arc.a1 - arc.a0 > Math.PI ? 1 : 0;
    sub.el("path", {
      d: `M${n(p0.x)} ${n(p0.y)}A${n(arc.ra)} ${n(arc.ra)} 0 ${large} 1 ${n(p1.x)} ${n(p1.y)}`,
      fill: "none",
      stroke: colors.purple.fill,
      "stroke-width": 3,
      "stroke-linecap": "round",
      class: "span",
    });
    for (const e of [arc.a0, arc.a1]) {
      const i0 = polar(arc.ra - 8, e);
      const o0 = polar(arc.ra + 8, e);
      sub.el("path", {
        d: `M${n(i0.x)} ${n(i0.y)}L${n(o0.x)} ${n(o0.y)}`,
        stroke: colors.purple.fill,
        "stroke-width": 3,
        "stroke-linecap": "round",
      });
    }
    pill(sub, arc.at.x, arc.at.y, arc.label, colors.purple.fill, "length");
  }
  if (!isUntold(s)) {
    const c = ringCentre(s, pen.tongue);
    sub.text(0, -9, c.top, { size: 18 });
    sub.text(0, 12, c.bottom, { size: 15, weight: 600 });
  }
  pen.place(sub, lay.cx, lay.cy);
  return { width: lay.width, height: lay.height };
}

// --- the words --------------------------------------------------------------------------------

function sayPlaces(s: MotionScene): string {
  const said = s.places.map((p) =>
    p.thing ? `${p.label} (${article(wordOf(p.thing))})` : p.label,
  );
  const track = trackOf(s);
  if (track === "ring") return `Places on it, clockwise from the top: ${listOf(said)}.`;
  if (track === "river") return `Piers along it, from left to right: ${listOf(said)}.`;
  if (said.length === 1) return `${sayRoad(s)} One place on it: ${said[0]}.`;
  return `${sayRoad(s)} Places along it, from left to right: ${listOf(said)}.`;
}

/** sayRoad says where a road goes from and to, and at which ends it runs on. */
function sayRoad(s: MotionScene): string {
  const first = s.places[0]!.label;
  const last = s.places[s.places.length - 1]!.label;
  if (s.places.length === 1) {
    if (s.open === "both") return `A straight road that runs on past ${first} both ways.`;
    return `A straight road that starts at ${first} and runs on to the ${s.open}.`;
  }
  if (s.open === "both")
    return `A straight road that runs on past ${first} on the left and past ${last} on the right.`;
  if (s.open === "right")
    return `A straight road from ${first} on the left that runs on past ${last} on the right.`;
  if (s.open === "left")
    return `A straight road from ${last} on the right that runs on past ${first} on the left.`;
  return `A straight road from ${first} on the left to ${last} on the right.`;
}

function saySpans(s: MotionScene): string | undefined {
  if (!s.spans) return undefined;
  const said = s.spans.map((sp, k) => {
    const value = isAsked(s, "span", k) ? "a question mark" : spanLabel(s, k, english);
    return isRing(s)
      ? `clockwise from ${sp.from} to ${sp.to}, ${value}`
      : `from ${sp.from} to ${sp.to}, ${value}`;
  });
  return `Distances: ${said.join("; ")}.`;
}

/** sayGoes says how fast a mover goes; with rate, how far in a unit of time, and never "speed". */
function sayGoes(s: MotionScene, i: number): string {
  const m = s.movers[i]!;
  const still = trackOf(s) === "river" ? " in still water" : "";
  if (m.speed === 0)
    return s.rate
      ? "drifting with the current"
      : "with no speed of its own, drifting with the current";
  if (isUntold(s)) return "";
  if (s.rate) return `${speedLabel(s, m, i, english)}${still}`;
  if (isAsked(s, "speed", i)) return "at a speed shown as a question mark";
  return `at ${speedText(s, m.speed!)}${still}`;
}

/** sayOnWay says where a mover stops on its way, or that it turns. */
function sayOnWay(s: MotionScene, i: number): string {
  if (s.movers[i]!.turns) return ", and turns round at the end of the road";
  const stops = stopsOf(s, i).map((stop) => `${stop.for} ${perOf(s)} at ${stop.at}`);
  return stops.length === 0 ? "" : `, and stops ${listOf(stops)}`;
}

function sayMover(s: MotionScene, i: number): string {
  const m = s.movers[i]!;
  const word = moverWord(s, m);
  const who = m.label === undefined ? capital(article(word)) : `${m.label}, ${article(word)},`;
  const river = trackOf(s) === "river";
  const flow = river && m.way === s.current!.way ? "downstream" : "upstream";
  const speed = sayGoes(s, i);
  const way = `goes ${m.way}${river ? `, ${flow}` : ""}`;
  const goes = speed === "" ? way : `${way}${river || s.rate ? "," : ""} ${speed}`;
  const st = startText(s, m, i, english);
  const start =
    st === undefined
      ? ""
      : isAsked(s, "start", i)
        ? ", setting off at a time shown as a question mark"
        : s.clock !== undefined
          ? `, setting off at ${st}`
          : `, setting off ${st}`;
  if (m.length !== undefined) {
    const long = isAsked(s, "train", i)
      ? "its length shown as a question mark"
      : `${trainLabel(s, i, english)} long`;
    const name = capital(m.label ?? article(word));
    const kind = m.label === undefined ? "" : `, ${article(word)}`;
    return `${name}${kind} with carriages, ${long}, its front at ${m.from}, goes ${m.way}${s.rate ? "," : ""} ${speed}${start}.`;
  }
  return `${who} at ${m.from} ${goes}${start}${sayOnWay(s, i)}.`;
}

function sayMarks(s: MotionScene): string | undefined {
  if (!s.marks) return undefined;
  const said = s.marks.map((k, j) => {
    const when = isAsked(s, "mark", j)
      ? "at a time shown as a question mark"
      : s.clock !== undefined
        ? `at ${markLabel(s, j, english)}`
        : markLabel(s, j, english);
    return `${nameOf(s, k.mover)} at ${k.at} ${when}`;
  });
  return `Faded marks show where a mover first gets to: ${listOf(said)}.`;
}

function sayHead(s: MotionScene): string {
  const track = trackOf(s);
  const clock =
    s.clock !== undefined ? ` The times are clock times; the picture starts at ${s.clock}.` : "";
  if (track === "ring") {
    if (isUntold(s)) return `A ring track.${clock}`;
    const round =
      s.ask === "length"
        ? "a length round shown as a question mark"
        : `${s.length} ${unitOf(s)} round`;
    return `A ring track, ${round}.${clock}`;
  }
  if (track === "river") {
    const flows = `A river flowing ${s.current!.way === "right" ? "from left to right" : "from right to left"}`;
    if (isUntold(s)) return `${flows}.${clock}`;
    const asked = s.ask === "current";
    const speed =
      asked && !s.rate
        ? "a speed shown as a question mark"
        : speedText(s, asked ? "?" : s.current!.speed!);
    return `${flows}, its current ${speed}.${clock}`;
  }
  return clock.trim();
}

/** untoldWords end the words of a scene that gives no speed and no distance. */
const untoldWords = {
  en: "No speeds and no distances are shown.",
  ru: "Скорости и расстояния не показаны.",
};

// --- the words in Russian ---------------------------------------------------------------------

const waysRu: Record<Way, string> = {
  right: "вправо",
  left: "влево",
  clockwise: "по часовой стрелке",
  anticlockwise: "против часовой стрелки",
};

function sayRoadRu(s: MotionScene, names: readonly string[]): string {
  const first = names[0]!;
  const last = names[names.length - 1]!;
  if (names.length === 1) {
    if (s.open === "both") return `Прямая дорога идёт дальше в обе стороны от точки ${first}.`;
    return `Прямая дорога начинается в точке ${first} и идёт дальше ${s.open === "right" ? "вправо" : "влево"}.`;
  }
  if (s.open === "both")
    return `Прямая дорога идёт дальше влево за точку ${first} и вправо за точку ${last}.`;
  if (s.open === "right")
    return `Прямая дорога начинается слева в точке ${first} и идёт дальше вправо за точку ${last}.`;
  if (s.open === "left")
    return `Прямая дорога начинается справа в точке ${last} и идёт дальше влево за точку ${first}.`;
  return `Прямая дорога от точки ${first} слева до точки ${last} справа.`;
}

function sayPlacesRu(s: MotionScene, tongue: Tongue): string {
  const names = s.places.map((p) => tongue.own(p.label));
  const said = listRu(
    s.places.map((p, i) => (p.thing ? `${names[i]} (${wordOf(p.thing, 1, tongue)})` : names[i]!)),
  );
  const track = trackOf(s);
  const one = names.length === 1;
  if (track === "ring")
    return one
      ? `Точка на ней: ${said}.`
      : `Точки на ней по часовой стрелке, начиная сверху: ${said}.`;
  if (track === "river") return `Причалы на ней слева направо: ${said}.`;
  return `${sayRoadRu(s, names)} ${one ? "Точка на ней" : "Точки на ней слева направо"}: ${said}.`;
}

function sayHeadRu(s: MotionScene, tongue: Tongue): string {
  const track = trackOf(s);
  const clock =
    s.clock === undefined ? "" : ` Время дано по часам, на начало картинки — ${s.clock}.`;
  if (track === "ring") {
    if (isUntold(s)) return `Кольцевая дорожка.${clock}`;
    const round =
      s.ask === "length"
        ? "длина круга показана знаком вопроса"
        : `длина круга ${s.length} ${unitWord(unitOf(s), tongue)}`;
    return `Кольцевая дорожка, ${round}.${clock}`;
  }
  if (track === "road") return clock.trim();
  const flows = s.current!.way === "right" ? "слева направо" : "справа налево";
  if (isUntold(s)) return `Река течёт ${flows}.${clock}`;
  const speed = s.rate
    ? currentLabel(s, tongue)
    : s.ask === "current"
      ? "скорость течения показана знаком вопроса"
      : `скорость течения ${speedText(s, s.current!.speed!, tongue)}`;
  return `Река течёт ${flows}, ${speed}.${clock}`;
}

function saySpansRu(s: MotionScene, tongue: Tongue): string {
  const said = s.spans!.map((sp, k) => {
    const value = isAsked(s, "span", k) ? "знак вопроса" : spanLabel(s, k, tongue);
    const way = isRing(s) ? "по часовой стрелке " : "";
    return `${way}от ${tongue.own(sp.from)} до ${tongue.own(sp.to)} — ${value}`;
  });
  return `Расстояния: ${said.join("; ")}.`;
}

function sayGoesRu(s: MotionScene, i: number, tongue: Tongue): string {
  const m = s.movers[i]!;
  if (m.speed === 0) return "без собственного хода, только вместе с течением";
  const still = trackOf(s) === "river" ? " в стоячей воде" : "";
  if (s.rate) return `${speedLabel(s, m, i, tongue)}${still}`;
  if (isAsked(s, "speed", i)) return "скорость показана знаком вопроса";
  return `скорость ${speedText(s, m.speed!, tongue)}${still}`;
}

function sayOnWayRu(s: MotionScene, i: number, tongue: Tongue): string {
  if (s.movers[i]!.turns) return ", в конце дороги поворачивает обратно";
  const stops = stopsOf(s, i).map((p) => `в точке ${tongue.own(p.at)} ${stopLabel(s, p, tongue)}`);
  return stops.length === 0 ? "" : `, ${listRu(stops)}`;
}

function sayMoverRu(s: MotionScene, i: number, tongue: Tongue): string {
  const m = s.movers[i]!;
  const word = moverWord(s, m, tongue);
  const who = m.label === undefined ? capital(word) : `${tongue.own(m.label)}, ${word},`;
  const flow =
    trackOf(s) !== "river" ? "" : m.way === s.current!.way ? ", по течению" : ", против течения";
  const st = startText(s, m, i, tongue);
  const start =
    st === undefined
      ? ""
      : isAsked(s, "start", i)
        ? ", время отправления показано знаком вопроса"
        : `, отправление ${s.clock === undefined ? st : `в ${st}`}`;
  if (m.length !== undefined) {
    const long = isAsked(s, "train", i)
      ? ", длина показана знаком вопроса"
      : ` длиной ${trainLabel(s, i, tongue)}`;
    const name = m.label === undefined ? capital(word) : `${tongue.own(m.label)}, ${word}`;
    return `${name} с вагонами${long}, начало поезда в точке ${tongue.own(m.from)}, движется ${waysRu[m.way]}, ${sayGoesRu(s, i, tongue)}${start}.`;
  }
  const goes = isUntold(s) && m.speed !== 0 ? "" : `, ${sayGoesRu(s, i, tongue)}`;
  return `${who} движется из точки ${tongue.own(m.from)} ${waysRu[m.way]}${flow}${goes}${start}${sayOnWayRu(s, i, tongue)}.`;
}

function sayMarksRu(s: MotionScene, tongue: Tongue): string {
  const said = s.marks!.map((k, j) => {
    const m = s.movers[k.mover]!;
    const who = m.label === undefined ? moverWord(s, m, tongue) : tongue.own(m.label);
    const when = markLabel(s, j, tongue);
    const at = isAsked(s, "mark", j)
      ? ", время показано знаком вопроса"
      : ` ${s.clock === undefined ? when : `в ${when}`}`;
    return `${who} в точке ${tongue.own(k.at)}${at}`;
  });
  return `Бледные картинки показывают, где и когда кто оказывается в первый раз: ${said.join("; ")}.`;
}

function describeRu(s: MotionScene, tongue: Tongue): string {
  return [
    sayHeadRu(s, tongue),
    sayPlacesRu(s, tongue),
    ...(s.spans ? [saySpansRu(s, tongue)] : []),
    ...s.movers.map((_, i) => sayMoverRu(s, i, tongue)),
    ...(s.marks ? [sayMarksRu(s, tongue)] : []),
    ...(isUntold(s) ? [untoldWords.ru] : []),
  ]
    .filter((part) => part !== "")
    .join(" ");
}

// --- the kind ---------------------------------------------------------------------------------

/** layoutProblems lays a scene out in a tongue and gives what keeps it from being drawn well. */
function layoutProblems(s: MotionScene, tongue: Tongue): string[] {
  return (isRing(s) ? ringLayout(s, tongue) : roadLayout(s, tongue)).problems;
}

export const motion: Kind = {
  kind: "motion",
  members: [
    "kind",
    "track",
    "unit",
    "per",
    "rate",
    "clock",
    "length",
    "open",
    "places",
    "hills",
    "spans",
    "current",
    "movers",
    "marks",
    "ask",
  ],
  languages: ["en", "ru"],
  check(scene: Obj, problems: Problems) {
    if (scene.hills !== undefined) {
      checkHills(scene, problems);
      return;
    }
    only(scene, this.members, "scene", problems);
    const before = problems.length;
    const track =
      scene.track === undefined ? "road" : oneOf(scene.track, motionTracks, "track", problems);
    if (scene.unit !== undefined) oneOf(scene.unit, distanceUnits, "unit", problems);
    if (scene.per !== undefined) oneOf(scene.per, timeUnits, "per", problems);
    if (scene.rate !== undefined) oneOf(scene.rate, rates, "rate", problems);
    if (scene.open !== undefined) {
      if (track === "road") oneOf(scene.open, openEnds, "open", problems);
      else problems.push(`open: only a road runs on past its places, not a ${track}`);
    }
    if (scene.clock !== undefined) {
      if (typeof scene.clock !== "string" || !clockPattern.test(scene.clock))
        problems.push('clock: must be a time of day, as "9:00"');
      else if (scene.per === "s") problems.push("clock: a clock writes minutes; use per h or min");
    }
    if (scene.rate === "untold") checkUntold(scene, problems);
    else if (track === "ring") int(scene.length, "length", problems, 2, farthest);
    else if (scene.length !== undefined)
      problems.push("length: only a ring has a length round; a road's places give its length");
    if (problems.length > before) return;
    checkPlaces(scene, track, problems);
    if (problems.length > before) return;
    checkSpans(scene, problems);
    checkCurrent(scene, track, problems);
    checkMovers(scene, track, problems);
    if (problems.length > before) return;
    checkTrains(scene, track, problems);
    checkStops(scene, track, problems);
    if (problems.length > before) return;
    const s = scene as unknown as MotionScene;
    checkRiver(s, problems);
    if (problems.length > before) return;
    checkAsk(s, problems);
    checkClock(s, problems);
    if (problems.length > before) return;
    checkMarks(s, problems);
    if (problems.length > before) return;
    problems.push(...layoutProblems(s, english));
  },
  draw(scene: Obj, pen: Pen) {
    if (scene.hills !== undefined) return drawHills(scene as HillsScene, pen);
    const s = scene as unknown as MotionScene;
    if (pen.tongue.lang !== "en") {
      // The check laid the scene out in English; another language's words may need more room.
      const problems = layoutProblems(s, pen.tongue);
      if (problems.length > 0) throw new SceneError(problems);
    }
    return isRing(s) ? drawRing(s, pen) : drawRoad(s, pen);
  },
  describe(scene: Obj, tongue: Tongue = english) {
    if (scene.hills !== undefined) return describeHills(scene as HillsScene, tongue);
    const s = scene as unknown as MotionScene;
    if (inRu(tongue)) return describeRu(s, tongue);
    const parts = [
      sayHead(s),
      sayPlaces(s),
      saySpans(s),
      ...s.movers.map((_, i) => sayMover(s, i)),
      sayMarks(s),
      ...(isUntold(s) ? [untoldWords.en] : []),
    ];
    return parts.filter((p): p is string => p !== undefined && p !== "").join(" ");
  },
};
