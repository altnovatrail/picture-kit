import { SceneError } from "../error.ts";
import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, type Tongue } from "../lang.ts";
import { type Pen, textWidth } from "../pen.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems, text } from "../read.ts";
import { adjective, colorsRu, counted, described, type Noun, noun } from "../ru.ts";
import { type ColorName, colorNames, colors, ink, isColor, outline, textOn } from "../style.ts";
import { byCodeUnit, n, type P, poly } from "../svg.ts";
import { article } from "../words.ts";

/**
 * Gears: toothed gears and smooth wheels on a board, each but the first set
 * beside an earlier one, and belts round pairs of wheels, open or crossed. A
 * gear set beside a gear with no gap meshes with it: the program puts it
 * exactly where the teeth of the two fit, and draws every tooth. Some gears
 * carry an arrow of the way they turn, and one may carry a "?". The check
 * refuses wheels that overlap without meshing, teeth that miss each other,
 * arrows that disagree with the gears, and belts that run over a wheel or
 * another belt. A ring of wheels that locks — an odd number of meshes and
 * crossed belts round it — is drawn as it stands, so that a task asks whether
 * the wheels can turn: its train shows one arrow at most, the way it is pushed.
 */
export const directions = [
  "up",
  "up-right",
  "right",
  "down-right",
  "down",
  "down-left",
  "left",
  "up-left",
] as const;
export type Direction = (typeof directions)[number];
export const turns = ["clockwise", "anticlockwise"] as const;
export type Turn = (typeof turns)[number];

export type Wheel = {
  id: string;
  teeth?: number;
  size?: number;
  color?: ColorName;
  label?: string;
  next?: string;
  at?: Direction | number;
  gap?: number;
  turn?: Turn;
  ask?: boolean;
};
export type Belt = { from: string; to: string; crossed?: boolean; color?: ColorName };
export type GearsScene = { kind: "gears"; gears: Wheel[]; belts?: Belt[] };

const members = ["kind", "gears", "belts"] as const;
const wheelMembers = ["id", "teeth", "size", "color", "label", "next", "at", "gap", "turn", "ask"];

/** A gear is step pixels across, at its pitch circle, for each tooth. */
const step = 8;
const addendum = 5.5;
const dedendum = 7;
// The half width of a tooth at the pitch circle, and how much it widens per
// pixel towards the root: slim enough that two meshing teeth never touch,
// whatever the tooth counts and the angle they meet at.
const toothHalf = 4.6;
const flank = 0.12;
const pitch = Math.PI * step;
/**
 * The room between the tips of two wheels a gap of 1 apart: wide enough that a child sees at
 * once that they do not touch. Each more step of gap adds step pixels.
 */
const leastApart = 18;

/** spaceOf is the room drawn between the tips of two wheels a gap apart. */
export function spaceOf(gap: number): number {
  return gap <= 0 ? 0 : leastApart + (gap - 1) * step;
}
/** How far, along the pitch circles, the teeth of meshing gears may miss each other and still fit. */
const fits = 1.2;
const most = 10;
const widest = 640;
const tallest = 600;
/** The free space wheels keep when they do not mesh, and what a belt needs. */
const clear = 6;
const beltHalf = 4.5;
const defaults: readonly ColorName[] = [
  "orange",
  "blue",
  "green",
  "red",
  "purple",
  "yellow",
  "pink",
  "brown",
  "gray",
  "white",
];
const bearingOf: Record<Direction, number> = {
  up: 0,
  "up-right": 45,
  right: 90,
  "down-right": 135,
  down: 180,
  "down-left": 225,
  left: 270,
  "up-left": 315,
};
const sideWords: Record<Direction, string> = {
  up: "above",
  "up-right": "up and to the right of",
  right: "to the right of",
  "down-right": "down and to the right of",
  down: "below",
  "down-left": "down and to the left of",
  left: "to the left of",
  "up-left": "up and to the left of",
};

type Spot = {
  wheel: Wheel;
  index: number;
  x: number;
  y: number;
  gear: boolean;
  /** r is the pitch circle of a gear, the rim of a smooth wheel. */
  r: number;
  outer: number;
  inner: number;
  phase: number;
  color: ColorName;
};
type BeltPath = {
  belt: Belt;
  d: string;
  /** over is the strand drawn again on top, where a crossed belt crosses itself. */
  over?: string;
  strands: [P, P][];
  points: P[];
  ends: { wheel: number; at: P }[];
};
/** An arrow round a wheel at a bearing: fit 1 a full arc outside, less a shorter one, 0 one on the wheel's face. */
type Arrow = { index: number; bearing: number; fit: number; d: string; head: P[]; points: P[] };
type Hub = { r: number; size: number };
/**
 * Trains is how the wheels of a scene are joined, by meshes and belts, each by its index in gears:
 * root, the first wheel of each wheel's train; side, 0 or 1, whether a wheel turns the way the
 * first of its train does or the other way; and locked, the first wheels of the trains with a ring
 * that locks, which no way of turning agrees with.
 */
export type Trains = { root: number[]; side: number[]; locked: ReadonlySet<number> };

type Plan = {
  spots: Spot[];
  meshes: [number, number][];
  trains: Trains;
  belts: BeltPath[];
  arrows: Arrow[];
  hubs: Hub[];
  width: number;
  height: number;
  dx: number;
  dy: number;
};

const dist = (a: P, b: P) => Math.hypot(a.x - b.x, a.y - b.y);
const polar = (c: P, r: number, a: number): P => ({
  x: c.x + r * Math.cos(a),
  y: c.y + r * Math.sin(a),
});

function segmentGap(p: P, a: P, b: P): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l = dx * dx + dy * dy;
  const t = l === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

function crosses(a: P, b: P, c: P, d: P): boolean {
  const side = (p: P, q: P, r: P) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
}

function sample(a: P, b: P, every = 6): P[] {
  const k = Math.max(1, Math.ceil(dist(a, b) / every));
  return Array.from({ length: k + 1 }, (_, i) => ({
    x: a.x + ((b.x - a.x) * i) / k,
    y: a.y + ((b.y - a.y) * i) / k,
  }));
}

function arcPoints(c: P, r: number, from: number, to: number): P[] {
  const k = Math.max(2, Math.ceil((Math.abs(to - from) * r) / 6));
  return Array.from({ length: k + 1 }, (_, i) => polar(c, r, from + ((to - from) * i) / k));
}

/** bearing turns a direction, a word or degrees clockwise from up, into an angle on the screen. */
function angleOf(at: Direction | number): number {
  const degrees = typeof at === "number" ? at : bearingOf[at];
  return ((degrees - 90) * Math.PI) / 180;
}

function sizeOf(wheel: Wheel): { r: number; outer: number; inner: number } {
  if (wheel.teeth !== undefined) {
    const r = (step * wheel.teeth) / 2;
    return { r, outer: r + addendum, inner: r - dedendum };
  }
  const r = (step * (wheel.size ?? 6)) / 2;
  return { r, outer: r, inner: r - 7 };
}

const capital = (words: string) => `${words[0]!.toUpperCase()}${words.slice(1)}`;

const nameOf = (w: Wheel) => `${w.teeth !== undefined ? "gear" : "wheel"} ${w.id}`;

/**
 * phaseBeside is the turn of a gear's first tooth that makes it mesh with a
 * gear it meets along angle theta: the tooth of one in the gap of the other.
 */
function phaseBeside(a: Spot, b: Spot): number {
  const theta = Math.atan2(b.y - a.y, b.x - a.x);
  return theta + Math.PI - (pitch / 2 + a.r * (a.phase - theta)) / b.r;
}

/** misfit is how far, along the pitch circles, the teeth of two meshing gears miss each other. */
function misfit(a: Spot, b: Spot): number {
  const theta = Math.atan2(b.y - a.y, b.x - a.x);
  const m = a.r * (a.phase - theta) - b.r * (theta + Math.PI - b.phase) + pitch / 2;
  const k = ((m % pitch) + pitch) % pitch;
  return Math.min(k, pitch - k);
}

/** gearPath is the outline of a gear: a root arc, then a tooth, for each tooth. */
function gearPath(s: Spot, c: P): string {
  const t = s.wheel.teeth!;
  const T = (2 * Math.PI) / t;
  const half = (rho: number) => (toothHalf + (s.r - rho) * flank) / rho;
  const ar = half(s.inner);
  const at = half(s.outer);
  let d = "";
  for (let j = 0; j < t; j++) {
    const a = s.phase + j * T;
    const p1 = polar(c, s.inner, a - ar);
    const p2 = polar(c, s.outer, a - at);
    const p3 = polar(c, s.outer, a + at);
    const p4 = polar(c, s.inner, a + ar);
    const p5 = polar(c, s.inner, a + T - ar);
    if (j === 0) d += `M${n(p1.x)} ${n(p1.y)}`;
    d += `L${n(p2.x)} ${n(p2.y)}L${n(p3.x)} ${n(p3.y)}L${n(p4.x)} ${n(p4.y)}`;
    d += `A${n(s.inner)} ${n(s.inner)} 0 0 1 ${n(p5.x)} ${n(p5.y)}`;
  }
  return `${d}Z`;
}

/** beltRadius is where a belt runs round a wheel: on a smooth wheel's rim, over a gear's teeth. */
const beltRadius = (s: Spot) => s.outer + 1.5;

function beltPath(belt: Belt, a: Spot, b: Spot): BeltPath | undefined {
  const ra = beltRadius(a);
  const rb = beltRadius(b);
  const d = dist(a, b);
  const u = { x: (b.x - a.x) / d, y: (b.y - a.y) / d };
  const v = { x: -u.y, y: u.x };
  const crossed = belt.crossed === true;
  const cos = (crossed ? ra + rb : ra - rb) / d;
  if (Math.abs(cos) >= 0.97) return undefined;
  const sin = Math.sqrt(1 - cos * cos);
  const n1 = { x: u.x * cos + v.x * sin, y: u.y * cos + v.y * sin };
  const n2 = { x: u.x * cos - v.x * sin, y: u.y * cos - v.y * sin };
  const beta = Math.acos(cos);
  const p1 = polar(a, ra, Math.atan2(n1.y, n1.x));
  const q1 = polar(a, ra, Math.atan2(n2.y, n2.x));
  const sign = crossed ? -1 : 1;
  const p2 = { x: b.x + sign * rb * n1.x, y: b.y + sign * rb * n1.y };
  const q2 = { x: b.x + sign * rb * n2.x, y: b.y + sign * rb * n2.y };
  // An open belt wraps each wheel on its far side, both arcs against the
  // screen's angle; a crossed one wraps more than half of each wheel, the
  // second wheel the other way round.
  const spanB = crossed ? 2 * Math.PI - 2 * beta : 2 * beta;
  const spanA = 2 * Math.PI - 2 * beta;
  const sweepB = crossed ? 1 : 0;
  const path =
    `M${n(p1.x)} ${n(p1.y)}L${n(p2.x)} ${n(p2.y)}` +
    `A${n(rb)} ${n(rb)} 0 ${spanB > Math.PI ? 1 : 0} ${sweepB} ${n(q2.x)} ${n(q2.y)}` +
    `L${n(q1.x)} ${n(q1.y)}` +
    `A${n(ra)} ${n(ra)} 0 ${spanA > Math.PI ? 1 : 0} 0 ${n(p1.x)} ${n(p1.y)}Z`;
  const angle = (c: P, p: P) => Math.atan2(p.y - c.y, p.x - c.x);
  const aB = angle(b, p2);
  const aA = angle(a, q1);
  const points = [
    ...sample(p1, p2),
    ...arcPoints(b, rb, aB, aB + (sweepB === 1 ? spanB : -spanB)),
    ...sample(q2, q1),
    ...arcPoints(a, ra, aA, aA - spanA),
  ];
  return {
    belt,
    d: path,
    over: crossed ? `M${n(q2.x)} ${n(q2.y)}L${n(q1.x)} ${n(q1.y)}` : undefined,
    strands: [
      [p1, p2],
      [q2, q1],
    ],
    points,
    ends: [
      { wheel: a.index, at: p1 },
      { wheel: a.index, at: q1 },
      { wheel: b.index, at: p2 },
      { wheel: b.index, at: q2 },
    ],
  } as BeltPath;
}

/** hubOf is the white disc at a wheel's centre and the size of what it shows. */
function hubOf(s: Spot): Hub | undefined {
  const room = s.gear ? s.inner - 6 : s.inner - 4;
  if (s.wheel.ask) return { r: Math.min(20, Math.max(12, room * 0.62)), size: 0 };
  const label = s.wheel.label;
  if (!label) return { r: Math.min(14, Math.max(7, room * 0.3)), size: 0 };
  for (const size of [Math.min(20, Math.max(14, room * 0.55)), 14]) {
    const r = Math.max(textWidth(label, size) / 2 + 4, size * 0.72);
    if (r <= room) return { r, size };
  }
  return undefined;
}

/** order is where an arrow may stand round its wheel: on top first, then the sides, then below. */
const order = [0, 15, 345, 30, 330, 45, 315, 60, 300, 75, 285, 90, 270, 105, 255, 120, 240];

function arrowAt(s: Spot, bearing: number, fit: number, hub: Hub): Arrow {
  const r = fit > 0 ? s.outer + 11 : (hub.r + s.inner) / 2;
  const mid = ((bearing - 90) * Math.PI) / 180;
  const half = fit > 0 ? Math.min(0.95, Math.max(0.45, 44 / r)) * fit : 0.95;
  const cw = s.wheel.turn === "clockwise";
  const from = cw ? mid - half : mid + half;
  const to = cw ? mid + half : mid - half;
  const a = polar(s, r, from);
  const b = polar(s, r, to);
  const tangent = cw
    ? { x: -Math.sin(to), y: Math.cos(to) }
    : { x: Math.sin(to), y: -Math.cos(to) };
  const size = 12;
  // The arc stops short of the tip, so that the round end of the line stays inside the head.
  const back = size / r;
  const end = polar(s, r, cw ? to - back * 0.6 : to + back * 0.6);
  const head = [
    { x: b.x, y: b.y },
    {
      x: b.x - tangent.x * size - tangent.y * size * 0.58,
      y: b.y - tangent.y * size + tangent.x * size * 0.58,
    },
    {
      x: b.x - tangent.x * size + tangent.y * size * 0.58,
      y: b.y - tangent.y * size - tangent.x * size * 0.58,
    },
  ];
  return {
    index: s.index,
    bearing,
    fit,
    d: `M${n(a.x)} ${n(a.y)}A${n(r)} ${n(r)} 0 0 ${cw ? 1 : 0} ${n(end.x)} ${n(end.y)}`,
    head,
    points: [...arcPoints(s, r, from, to), ...head],
  };
}

/** checkScene reads the members; it gives the scene typed when every member is right. */
function checkScene(scene: Obj, problems: Problems): GearsScene | undefined {
  only(scene, members, "scene", problems);
  const ids = new Map<string, number>();
  const wheels = list(scene.gears, "gears", problems, 1, most);
  wheels.forEach((w, i) => {
    const path = `gears[${i}]`;
    if (!isObj(w)) {
      problems.push(`${path}: must be a gear with an id and teeth, or a wheel with a size`);
      return;
    }
    only(w, wheelMembers, path, problems);
    const id = text(w.id, `${path}.id`, problems, 3);
    if (id && ids.has(id)) problems.push(`${path}.id: "${id}" names another wheel too`);
    if ((w.teeth === undefined) === (w.size === undefined))
      problems.push(`${path}: give teeth for a gear or size for a smooth wheel, one of the two`);
    if (w.teeth !== undefined) int(w.teeth, `${path}.teeth`, problems, 8, 36);
    if (w.size !== undefined) int(w.size, `${path}.size`, problems, 6, 36);
    if (w.color !== undefined && !isColor(w.color))
      problems.push(`${path}.color: must be a colour: ${colorNames.join(", ")}`);
    if (w.label !== undefined) text(w.label, `${path}.label`, problems, 3);
    if (i === 0) {
      for (const key of ["next", "at", "gap"] as const)
        if (w[key] !== undefined)
          problems.push(`${path}.${key}: the first wheel stands alone; the others stand by it`);
    } else {
      if (typeof w.next !== "string" || !ids.has(w.next))
        problems.push(
          `${path}.next: must name an earlier wheel it stands beside: ${[...ids.keys()].join(", ")}`,
        );
      if (typeof w.at === "number") int(w.at, `${path}.at`, problems, 0, 359);
      else oneOf(w.at, directions, `${path}.at`, problems);
      const gap = w.gap === undefined ? 0 : int(w.gap, `${path}.gap`, problems, 0, 20);
      if (gap === 0 && w.size !== undefined)
        problems.push(
          `${path}.gap: a smooth wheel does not mesh; give it a gap of at least 1 from ${String(w.next)}`,
        );
      if (gap === 0 && w.teeth !== undefined && typeof w.next === "string") {
        const other = wheels[ids.get(w.next) ?? -1];
        if (isObj(other) && other.size !== undefined)
          problems.push(
            `${path}.gap: a gear meshes only with a gear; give it a gap of at least 1 from the smooth wheel ${w.next}`,
          );
      }
    }
    if (w.turn !== undefined) oneOf(w.turn, turns, `${path}.turn`, problems);
    if (w.ask !== undefined && w.ask !== true)
      problems.push(`${path}.ask: must be true, or left out`);
    if (w.ask === true && w.turn !== undefined)
      problems.push(`${path}.ask: an asked wheel has no arrow; leave out turn`);
    if (w.ask === true && w.label !== undefined)
      problems.push(`${path}.ask: an asked wheel shows "?" on its hub, so it has no label`);
    if (id) ids.set(id, i);
  });
  const pairs = new Set<string>();
  if (scene.belts !== undefined)
    list(scene.belts, "belts", problems, 1, 6).forEach((b, i) => {
      const path = `belts[${i}]`;
      if (!isObj(b)) {
        problems.push(`${path}: must be a belt with from and to`);
        return;
      }
      only(b, ["from", "to", "crossed", "color"], path, problems);
      let ok = true;
      for (const end of ["from", "to"] as const)
        if (typeof b[end] !== "string" || !ids.has(b[end])) {
          problems.push(`${path}.${end}: must name a wheel: ${[...ids.keys()].join(", ")}`);
          ok = false;
        }
      if (ok && b.from === b.to) problems.push(`${path}.to: a belt joins two different wheels`);
      else if (ok) {
        const key = [String(b.from), String(b.to)].sort(byCodeUnit).join(" ");
        if (pairs.has(key)) problems.push(`${path}: another belt joins ${b.from} and ${b.to}`);
        pairs.add(key);
      }
      if (b.crossed !== undefined && typeof b.crossed !== "boolean")
        problems.push(`${path}.crossed: must be true or false`);
      if (b.color !== undefined && !isColor(b.color))
        problems.push(`${path}.color: must be a colour: ${colorNames.join(", ")}`);
    });
  return problems.length > 0 ? undefined : (scene as unknown as GearsScene);
}

/** placedBy tells whether gear b was set to mesh with gear a, its teeth fitted to a's. */
const placedBy = (a: Spot, b: Spot) => b.wheel.next === a.wheel.id && (b.wheel.gap ?? 0) === 0;

/** free tells whether a gear's teeth are not fitted to another's: the first, or one set apart. */
const free = (s: Spot) => s.index === 0 || (s.wheel.gap ?? 0) > 0;

/**
 * turnToFit turns free gears, each with the gears fitted to it, so that the teeth of gears that
 * meet without one set beside the other fit too, where a turn can do it. Each mesh passes a turn
 * on the other way round, so round a ring of an odd number of meshes the two ends of the ring move
 * apart by twice the turn and their teeth come to fit; round an even ring they move together and
 * no turn helps. Gears whose teeth fit as placed keep their places.
 */
function turnToFit(spots: Spot[], byId: ReadonlyMap<string, number>): void {
  const meeting: [Spot, Spot][] = [];
  for (const [j, b] of spots.entries())
    for (const a of spots.slice(0, j))
      if (a.gear && b.gear && !placedBy(a, b) && Math.abs(dist(a, b) - a.r - b.r) < 0.5)
        meeting.push([a, b]);
  const worst = () => Math.max(0, ...meeting.map(([a, b]) => misfit(a, b)));
  if (worst() <= fits) return;
  const offsets = spots.map(() => 0);
  const rephase = () => {
    for (const spot of spots)
      if (spot.gear)
        spot.phase = free(spot)
          ? -Math.PI / 2 + offsets[spot.index]! / spot.r
          : phaseBeside(spots[byId.get(spot.wheel.next!)!]!, spot);
  };
  const tries = 256;
  for (const spot of spots) {
    if (!spot.gear || !free(spot)) continue;
    let best = { at: 0, worst: Number.POSITIVE_INFINITY };
    for (let k = 0; k < tries; k++) {
      offsets[spot.index] = (k * pitch) / tries;
      rephase();
      const w = worst();
      if (w < best.worst - 1e-9) best = { at: offsets[spot.index]!, worst: w };
    }
    offsets[spot.index] = best.at;
    rephase();
  }
}

/**
 * trainsOf joins every two gears that mesh, and every two wheels a belt goes round, and gives each
 * wheel the first of its train and the side it turns on against that first.
 */
function trainsOf(s: GearsScene, meshes: readonly [number, number][]): Trains {
  const byId = new Map(s.gears.map((w, i) => [w.id, i]));
  const links: { a: number; b: number; flip: boolean }[] = [
    ...meshes.map(([a, b]) => ({ a, b, flip: true })),
    ...(s.belts ?? []).map((belt) => ({
      a: byId.get(belt.from)!,
      b: byId.get(belt.to)!,
      flip: belt.crossed === true,
    })),
  ];
  const root = s.gears.map(() => -1);
  const side = s.gears.map(() => 0);
  // A train with a ring that locks: no way of turning agrees with every link of it.
  const locked = new Set<number>();
  for (let first = 0; first < root.length; first++) {
    if (root[first] !== -1) continue;
    root[first] = first;
    const queue = [first];
    while (queue.length > 0) {
      const at = queue.shift()!;
      for (const link of links) {
        if (link.a !== at && link.b !== at) continue;
        const other = link.a === at ? link.b : link.a;
        const want = side[at]! ^ (link.flip ? 1 : 0);
        if (root[other] === -1) {
          root[other] = first;
          side[other] = want;
          queue.push(other);
        } else if (side[other] !== want) locked.add(first);
      }
    }
  }
  return { root, side, locked };
}

/**
 * trains gives how the wheels of a checked scene are joined, by the meshes the kind lays out and
 * draws: a gear set beside a gear meshes with it, and so does one that meets another on its pitch
 * circle where the layout puts them.
 */
export function trains(scene: GearsScene): Trains {
  return plan(scene, [])!.trains;
}

/** plan lays a checked scene out; it records what cannot be drawn well. */
function plan(s: GearsScene, problems: Problems): Plan | undefined {
  const byId = new Map(s.gears.map((w, i) => [w.id, i]));
  const spots: Spot[] = [];
  s.gears.forEach((wheel, index) => {
    const size = sizeOf(wheel);
    const spot: Spot = {
      wheel,
      index,
      x: 0,
      y: 0,
      gear: wheel.teeth !== undefined,
      ...size,
      phase: -Math.PI / 2,
      color: wheel.color ?? defaults[index % defaults.length]!,
    };
    if (index > 0) {
      const by = spots[byId.get(wheel.next!)!]!;
      const gap = wheel.gap ?? 0;
      const reach = gap === 0 ? by.r + spot.r : by.outer + spot.outer + spaceOf(gap);
      const a = angleOf(wheel.at!);
      spot.x = by.x + reach * Math.cos(a);
      spot.y = by.y + reach * Math.sin(a);
      if (gap === 0) spot.phase = phaseBeside(by, spot);
    }
    spots.push(spot);
  });
  turnToFit(spots, byId);
  // Meshes and overlaps, every pair.
  const meshes: [number, number][] = [];
  const misfits: string[] = [];
  for (let j = 1; j < spots.length; j++)
    for (let i = 0; i < j; i++) {
      const a = spots[i]!;
      const b = spots[j]!;
      const d = dist(a, b);
      if (a.gear && b.gear && Math.abs(d - a.r - b.r) < 0.5) {
        if (!placedBy(a, b) && misfit(a, b) > fits)
          misfits.push(
            `gears[${j}]: meets ${nameOf(a.wheel)} too, but their teeth do not fit there; leave a gap between them or set the gears another way`,
          );
        meshes.push([i, j]);
      } else if (d < a.outer + b.outer + clear)
        problems.push(
          `gears[${j}]: overlaps ${nameOf(a.wheel)} without meshing; move it, or give it a gap`,
        );
    }
  if (problems.length > 0) return undefined;
  // Belts.
  const belts: BeltPath[] = [];
  const perWheel = new Map<number, number>();
  (s.belts ?? []).forEach((belt, k) => {
    const path = `belts[${k}]`;
    const ia = byId.get(belt.from)!;
    const ib = byId.get(belt.to)!;
    const a = spots[ia]!;
    const b = spots[ib]!;
    for (const i of [ia, ib]) perWheel.set(i, (perWheel.get(i) ?? 0) + 1);
    if (meshes.some(([i, j]) => (i === ia && j === ib) || (i === ib && j === ia))) {
      problems.push(
        `${path}: ${nameOf(a.wheel)} and ${nameOf(b.wheel)} mesh; a belt joins wheels that stand apart`,
      );
      return;
    }
    const room = dist(a, b) - a.outer - b.outer;
    const need = belt.crossed ? 4 : 2;
    if (room < spaceOf(need) - 0.5) {
      problems.push(
        `${path}: ${nameOf(a.wheel)} and ${nameOf(b.wheel)} stand too close for ${belt.crossed ? "a crossed" : "a"} belt; keep a gap of at least ${need} between them`,
      );
      return;
    }
    const drawn = beltPath(belt, a, b);
    if (!drawn) {
      problems.push(`${path}: the wheels are too unlike in size for a belt; move them apart`);
      return;
    }
    // The belt keeps clear of every other wheel, where it runs between its wheels and where it
    // goes round them: a wheel with a belt meshes with nothing on the side the belt goes round.
    for (const other of spots) {
      if (other === a || other === b) continue;
      const near = (p: P) => dist(p, other) < other.outer + beltHalf + 4;
      if (
        drawn.strands.some(([p, q]) => segmentGap(other, p, q) < other.outer + beltHalf + 4) ||
        drawn.points.some(near)
      )
        problems.push(
          `${path}: runs over ${nameOf(other.wheel)}; move that wheel off the belt's way, or the belt to wheels that mesh with nothing`,
        );
    }
    for (const [m, earlier] of belts.entries()) {
      if (drawn.strands.some(([p, q]) => earlier.strands.some(([r, t]) => crosses(p, q, r, t))))
        problems.push(`${path}: crosses belts[${m}]; set the wheels so that belts do not cross`);
      for (const e of drawn.ends)
        for (const f of earlier.ends)
          if (e.wheel === f.wheel && dist(e.at, f.at) < 16)
            problems.push(
              `${path}: leaves ${nameOf(spots[e.wheel]!.wheel)} where belts[${m}] does, so the two would look like one belt; set the wheels off a straight line`,
            );
    }
    belts.push(drawn);
  });
  for (const [i, k] of perWheel)
    if (k > 2)
      problems.push(
        `belts: ${nameOf(spots[i]!.wheel)} carries ${k} belts; a wheel carries at most 2`,
      );
  if (problems.length > 0) return undefined;
  const trains = trainsOf(s, meshes);
  const { side, locked } = trains;
  problems.push(...misfits);
  if (problems.length > 0) return undefined;
  const shown = new Map<number, Spot>();
  for (const spot of spots) {
    const turn = spot.wheel.turn;
    if (!turn) continue;
    const root = trains.root[spot.index]!;
    const first = shown.get(root);
    if (!first) {
      shown.set(root, spot);
      continue;
    }
    if (locked.has(root)) {
      problems.push(
        `gears[${spot.index}].turn: ${nameOf(spot.wheel)} is in a train with a ring that locks, as ${nameOf(first.wheel)} is, so no second arrow can agree with the first; leave it out`,
      );
      continue;
    }
    const same = side[first.index] === side[spot.index];
    const should = same
      ? first.wheel.turn!
      : first.wheel.turn === "clockwise"
        ? "anticlockwise"
        : "clockwise";
    if (should !== turn)
      problems.push(
        `gears[${spot.index}].turn: ${nameOf(spot.wheel)} turns ${should}, as ${nameOf(first.wheel)} turns ${first.wheel.turn}; leave the arrow out or turn it`,
      );
  }
  // Hubs and the words on them.
  const hubs: Hub[] = [];
  for (const spot of spots) {
    const hub = hubOf(spot);
    if (!hub) {
      problems.push(
        `gears[${spot.index}].label: "${spot.wheel.label}" does not fit on the hub of ${nameOf(spot.wheel)}; shorten it or make the wheel bigger`,
      );
      continue;
    }
    hubs.push(hub);
  }
  if (problems.length > 0) return undefined;
  // Arrows, each on the free side of its wheel nearest the top.
  const arrows: Arrow[] = [];
  const beltPoints = belts.flatMap((b) => b.points);
  for (const spot of spots) {
    if (!spot.wheel.turn) continue;
    const hub = hubs[spot.index]!;
    const tries = [1, 0.7].flatMap((fit) =>
      order.map((bearing) => arrowAt(spot, bearing, fit, hub)),
    );
    // A wheel whose sides are taken by belts and neighbours carries its arrow on its face.
    if (hub.r + 16 <= spot.inner) tries.push(arrowAt(spot, 0, 0, hub));
    const found = tries.find((arrow) =>
      arrow.points.every(
        (p) =>
          arrow.fit === 0 ||
          (spots.every((o) => o === spot || dist(p, o) > o.outer + 12) &&
            beltPoints.every((q) => dist(p, q) > 11) &&
            arrows.every((other) => other.points.every((q) => dist(p, q) > 14))),
      ),
    );
    if (!found) {
      problems.push(
        `gears[${spot.index}].turn: there is no room round ${nameOf(spot.wheel)} for its arrow; move its neighbours apart or put the arrow on another wheel`,
      );
      continue;
    }
    arrows.push(found);
  }
  if (problems.length > 0) return undefined;
  // The picture's box.
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  const grow = (p: P, r = 0) => {
    minX = Math.min(minX, p.x - r);
    maxX = Math.max(maxX, p.x + r);
    minY = Math.min(minY, p.y - r);
    maxY = Math.max(maxY, p.y + r);
  };
  for (const spot of spots) grow(spot, spot.outer + outline);
  for (const b of belts) for (const p of b.points) grow(p, beltHalf + 1);
  for (const a of arrows) for (const p of a.points) grow(p, 2);
  const width = maxX - minX + 2 * margin;
  const height = maxY - minY + 2 * margin;
  if (width > widest)
    problems.push(
      `gears: the picture would be ${Math.round(width)} px wide, at most ${widest} fit; a gear is ${step} px across for each tooth, so use fewer or smaller wheels, or set some below others`,
    );
  if (height > tallest)
    problems.push(
      `gears: the picture would be ${Math.round(height)} px tall, at most ${tallest} fit; use fewer or smaller wheels, or set some beside others`,
    );
  if (problems.length > 0) return undefined;
  return {
    spots,
    meshes,
    trains,
    belts,
    arrows,
    hubs,
    width,
    height,
    dx: margin - minX,
    dy: margin - minY,
  };
}

function drawWheel(pen: Pen, s: Spot, hub: Hub, face: boolean): void {
  const c = { x: s.x, y: s.y };
  const color = colors[s.color];
  if (s.gear) {
    pen.el("path", {
      d: gearPath(s, c),
      fill: color.fill,
      stroke: ink,
      "stroke-width": outline,
      "stroke-linejoin": "round",
      class: "gear",
    });
    if (!face && s.inner - hub.r > 18)
      pen.el("circle", {
        cx: c.x,
        cy: c.y,
        r: s.inner - 8,
        fill: "none",
        stroke: color.dark,
        "stroke-width": 2.5,
      });
  } else {
    pen.el("circle", {
      cx: c.x,
      cy: c.y,
      r: s.r,
      fill: color.fill,
      stroke: ink,
      "stroke-width": outline,
      class: "wheel",
    });
    pen.el("circle", {
      cx: c.x,
      cy: c.y,
      r: s.inner,
      fill: "none",
      stroke: color.dark,
      "stroke-width": 2.5,
    });
  }
}

function drawHub(pen: Pen, s: Spot, hub: Hub): void {
  const c = { x: s.x, y: s.y };
  if (s.wheel.ask) {
    pen.el("circle", {
      cx: c.x,
      cy: c.y,
      r: hub.r,
      fill: "#ffffff",
      stroke: ink,
      "stroke-width": 2,
      "stroke-dasharray": "5 4",
      class: "hub",
    });
    pen.text(c.x, c.y, "?", { size: hub.r * 1.3 });
    return;
  }
  pen.el("circle", {
    cx: c.x,
    cy: c.y,
    r: hub.r,
    fill: "#ffffff",
    stroke: ink,
    "stroke-width": outline,
    class: "hub",
  });
  if (s.wheel.label) pen.text(c.x, c.y, s.wheel.label, { size: hub.size });
  else pen.el("circle", { cx: c.x, cy: c.y, r: Math.max(2.5, hub.r * 0.3), fill: ink });
}

/** ownLabels gives a scene its wheels' labels in a tongue, the rest as it stands. */
function ownLabels(s: GearsScene, tongue: Tongue): GearsScene {
  if (tongue.lang === "en") return s;
  return {
    ...s,
    gears: s.gears.map((w) => (w.label ? { ...w, label: tongue.own(w.label) } : w)),
  };
}

// --- words in Russian --------------------------------------------------------------------------

/** A gear and a smooth wheel in Russian, with the cases a sentence of the picture takes. */
type WheelRu = {
  noun: Noun;
  ins: string;
  acc: string;
  /** The pronoun of it as a subject, after "на", and as an object. */
  it: string;
  on: string;
  him: string;
};
const gearRu: WheelRu = {
  noun: noun("f", "шестерёнка", "шестерёнки", "шестерёнок", "шестерёнки"),
  ins: "шестерёнкой",
  acc: "шестерёнку",
  it: "она",
  on: "ней",
  him: "её",
};
const wheelRu: WheelRu = {
  noun: noun("n", "колесо", "колеса", "колёс", "колёса"),
  ins: "колесом",
  acc: "колесо",
  it: "оно",
  on: "нём",
  him: "его",
};
const smooth = adjective("гладкий");

const ruOf = (w: Wheel) => (w.teeth !== undefined ? gearRu : wheelRu);
const nameRu = (w: Wheel) => `${ruOf(w).noun.one} ${w.id}`;

/** Where a wheel stands beside another, before the other's name: its case follows. */
const sideRu: Record<Direction, { words: string; form: "gen" | "ins" }> = {
  up: { words: "над", form: "ins" },
  "up-right": { words: "справа сверху от", form: "gen" },
  right: { words: "справа от", form: "gen" },
  "down-right": { words: "справа снизу от", form: "gen" },
  down: { words: "под", form: "ins" },
  "down-left": { words: "слева снизу от", form: "gen" },
  left: { words: "слева от", form: "gen" },
  "up-left": { words: "слева сверху от", form: "gen" },
};

function describeRu(s: GearsScene, p: Plan | undefined, tongue: Tongue): string {
  const toothed = s.gears.filter((w) => w.teeth !== undefined).length;
  const flat = s.gears.length - toothed;
  const parts = [
    toothed > 0 ? counted(toothed, gearRu.noun) : "",
    flat > 0 ? `${described(smooth, wheelRu.noun, flat)} без зубцов` : "",
  ].filter(Boolean);
  const out = [`${parts.join(" и ")}.`];
  s.gears.forEach((w, i) => {
    const ru = ruOf(w);
    const g = ru.noun.g;
    const color = colorsRu[w.color ?? defaults[i % defaults.length]!][g];
    const what = w.teeth !== undefined ? counted(w.teeth, tooth) : `размер ${w.size}`;
    let where = "";
    if (i > 0) {
      const by = s.gears.find((o) => o.id === w.next)!;
      const at =
        typeof w.at === "number" ? directions[Math.round(w.at / 45) % 8]! : (w.at as Direction);
      const side = sideRu[at];
      const byRu = ruOf(by);
      const name = `${side.form === "ins" ? byRu.ins : byRu.noun.few} ${by.id}`;
      const how =
        (w.gap ?? 0) === 0 ? "сцеплена с ней" : `стоит отдельно и не касается ${byRu.him}`;
      where = `, ${side.words} ${name}, ${how}`;
    }
    const label = w.label && w.label !== w.id ? `, с надписью ${tongue.own(w.label)}` : "";
    const turn = w.turn
      ? `; стрелка показывает, что ${ru.it} крутится ${w.turn === "clockwise" ? "по часовой стрелке" : "против часовой стрелки"}`
      : "";
    const ask = w.ask ? `; на ${ru.on} знак вопроса` : "";
    const name = nameRu(w);
    out.push(
      `${name[0]!.toUpperCase()}${name.slice(1)}: ${color}, ${what}${label}${where}${turn}${ask}.`,
    );
  });
  if (p) {
    const extra = p.meshes.filter(([a, b]) => {
      const later = s.gears[b]!;
      return !(later.next === s.gears[a]!.id && (later.gap ?? 0) === 0);
    });
    for (const [a, b] of extra) {
      const later = s.gears[b]!;
      const name = nameRu(later);
      out.push(
        `${name[0]!.toUpperCase()}${name.slice(1)} сцеплена ещё и с шестерёнкой ${s.gears[a]!.id}.`,
      );
    }
  }
  for (const b of s.belts ?? []) {
    const ends = [b.from, b.to].map((id) => {
      const w = s.gears.find((o) => o.id === id)!;
      return `${ruOf(w).acc} ${w.id}`;
    });
    const color = colorsRu[b.color ?? "gray"].m;
    const what = `${color[0]!.toUpperCase()}${color.slice(1)} ремень надет на ${ends[0]} и ${ends[1]}`;
    out.push(
      b.crossed ? `${what}, между ними он перекрещён восьмёркой.` : `${what}, не перекрещён.`,
    );
  }
  return out.join(" ");
}

const tooth = noun("m", "зубец", "зубца", "зубцов", "зубцы");

export const gears: Kind = {
  kind: "gears",
  members,
  languages: ["en", "ru"],
  check(scene: Obj, problems: Problems) {
    const typed = checkScene(scene, problems);
    if (typed) plan(typed, problems);
  },
  draw(scene: Obj, pen: Pen) {
    const s = ownLabels(scene as unknown as GearsScene, pen.tongue);
    const problems: string[] = [];
    const p = plan(s, problems);
    // A label in another language may be too wide for the hub its English fitted.
    if (!p) throw new SceneError(problems);
    // The plan lays the wheels out round the first; the picture moves them inside its margins.
    const spots = p.spots.map((spot) => ({ ...spot, x: spot.x + p.dx, y: spot.y + p.dy }));
    const onFace = new Set(p.arrows.filter((a) => a.fit === 0).map((a) => a.index));
    spots.forEach((spot, i) => {
      drawWheel(pen, spot, p.hubs[i]!, onFace.has(i));
    });
    for (const b of p.belts) {
      const a = spots[b.ends[0]!.wheel]!;
      const z = spots[b.ends[2]!.wheel]!;
      const drawn = beltPath(b.belt, a, z)!;
      const color = colors[b.belt.color ?? "gray"];
      pen.add('<g class="belt">');
      // The strand drawn again over the crossing ends flat, so that it joins the belt unseen.
      for (const d of drawn.over ? [drawn.d, drawn.over] : [drawn.d]) {
        pen.el("path", {
          d,
          fill: "none",
          stroke: ink,
          "stroke-width": 2 * beltHalf + 2 * outline - 1,
          "stroke-linejoin": "round",
        });
        pen.el("path", {
          d,
          fill: "none",
          stroke: color.fill,
          "stroke-width": 2 * beltHalf - 1,
          "stroke-linejoin": "round",
        });
      }
      pen.add("</g>");
    }
    spots.forEach((spot, i) => {
      drawHub(pen, spot, p.hubs[i]!);
    });
    for (const planned of p.arrows) {
      const spot = spots[planned.index]!;
      const a = arrowAt(spot, planned.bearing, planned.fit, p.hubs[planned.index]!);
      // On a dark face the arrow is white, as a label would be.
      const color = planned.fit === 0 ? textOn(spot.color) : ink;
      pen.add('<g class="turn">');
      pen.el("path", {
        d: a.d,
        fill: "none",
        stroke: color,
        "stroke-width": 3.5,
        "stroke-linecap": "round",
      });
      pen.el("path", {
        d: poly(a.head),
        fill: color,
        stroke: color,
        "stroke-width": 1.5,
        "stroke-linejoin": "round",
      });
      pen.add("</g>");
    }
    return { width: p.width, height: p.height };
  },
  describe(scene: Obj, tongue: Tongue = english) {
    const s = scene as unknown as GearsScene;
    const p = plan(s, []);
    if (tongue.lang === "ru") return describeRu(s, p, tongue);
    const toothed = s.gears.filter((w) => w.teeth !== undefined).length;
    const smooth = s.gears.length - toothed;
    const parts = [
      toothed > 0 ? `${toothed} gear${toothed === 1 ? "" : "s"}` : "",
      smooth > 0 ? `${smooth} smooth wheel${smooth === 1 ? "" : "s"} without teeth` : "",
    ].filter(Boolean);
    const out = [`${parts.join(" and ")}.`];
    s.gears.forEach((w, i) => {
      const color = colors[w.color ?? defaults[i % defaults.length]!].word;
      const what = w.teeth !== undefined ? `with ${w.teeth} teeth` : `of size ${w.size}`;
      let where = "";
      if (i > 0) {
        const by = s.gears.find((o) => o.id === w.next)!;
        const at =
          typeof w.at === "number" ? directions[Math.round(w.at / 45) % 8]! : (w.at as Direction);
        const how = (w.gap ?? 0) === 0 ? "meshing with it" : "apart from it, not touching";
        where = `, ${sideWords[at]} ${nameOf(by)}, ${how}`;
      }
      const label = w.label && w.label !== w.id ? `, marked ${w.label}` : "";
      const name = nameOf(w);
      const turn = w.turn ? `; an arrow shows it turning ${w.turn}` : "";
      const ask = w.ask ? "; a question mark is on it" : "";
      out.push(`${capital(name)}: ${color}, ${what}${label}${where}${turn}${ask}.`);
    });
    if (p) {
      const extra = p.meshes.filter(([a, b]) => {
        const later = s.gears[b]!;
        return !(later.next === s.gears[a]!.id && (later.gap ?? 0) === 0);
      });
      for (const [a, b] of extra)
        out.push(`${capital(nameOf(s.gears[b]!))} also meshes with ${nameOf(s.gears[a]!)}.`);
    }
    for (const b of s.belts ?? []) {
      const ends = `${nameOf(s.gears.find((w) => w.id === b.from)!)} and ${nameOf(s.gears.find((w) => w.id === b.to)!)}`;
      const color = colors[b.color ?? "gray"].word;
      out.push(
        b.crossed
          ? `${capital(article(color))} belt runs round ${ends}, crossed between them like a figure eight.`
          : `${capital(article(color))} belt runs round ${ends}, not crossed.`,
      );
    }
    return out.join(" ");
  },
};
