import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { isObject, objects } from "../objects.ts";
import { type Pen, textWidth } from "../pen.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems, text } from "../read.ts";
import { type ColorName, colors, faint, ink, isColor, outline, textOn } from "../style.ts";
import { n } from "../svg.ts";
import { wordOf } from "../things.ts";
import { article, listOf } from "../words.ts";
import { drawFacing } from "./motion.ts";

/**
 * Tracks: the tracks of a railway yard, or the lanes of a road that merge into one.
 *
 * In rail, the main line runs left to right as tracks one after another, a switch between each two
 * and a buffer at each end of the line. A siding leaves a switch above or below the line toward
 * the left or the right and ends at a buffer; a loop leaves the switch before a main track, runs
 * beside it and comes back at the switch after it. Each track has room for so many vehicles and
 * holds numbered wagons and engines, listed left to right as drawn. A goal says what some tracks
 * hold at the end.
 *
 * A move goes through one switch, out of a track's end into a track whose end is on the switch's
 * other side: a siding toward the left joins the tracks right of its switch, as a train backs into
 * it. With an engine in the yard, an engine drives, pushing the wagons between it and that end and
 * pulling as many of those behind it as it likes; without one, the wagon at a track's end goes
 * alone. Every vehicle a move takes goes into the track it enters, which must have room for them.
 *
 * In queues, cars stand in lanes, their fronts at the right, and leave into one road: in
 * turn from the top, each lane letting out as many as `takes` says, one by default, an empty lane
 * passed by; or, with the rule `longest`, the lane with the most cars always lets out one, the
 * upper of two with as many.
 */
export const trackStyles = ["rail", "queues"] as const;
export type Wagon = { wagon: string; color?: ColorName };
export type Engine = { engine: true | string };
export type Vehicle = Wagon | Engine;
export type Siding = { at: number; toward: "left" | "right"; side: "up" | "down" };
export type Loop = { over: number; side: "up" | "down" };
export type Track = {
  label: string;
  capacity: number;
  items: Vehicle[];
  siding?: Siding;
  loop?: Loop;
};
export type Car = { car: string; color?: ColorName } | string;
export type Lane = { label?: string; items: Car[] };
export type TracksScene = {
  kind: "tracks";
  style?: "rail" | "queues";
  tracks?: Track[];
  goal?: { track: string; items: Vehicle[] }[];
  lanes?: Lane[];
  takes?: number[];
  rule?: "turns" | "longest";
};

const railMembers = ["tracks", "goal"];
const laneMembers = ["lanes", "takes", "rule"];
const mostMain = 4;
const mostTracks = 7;
const mostRoom = 6;
const mostVehicles = 8;
const mostLanes = 4;
const mostCars = 8;
const mostTakes = 4;

export const styleOf = (s: TracksScene): "rail" | "queues" => s.style ?? "rail";
export const isEngine = (v: Vehicle): v is Engine => "engine" in v;

// --- the yard ----------------------------------------------------------------------------------

/** mainOf lists the main tracks, from left to right, as indices of tracks. */
export function mainOf(s: TracksScene): number[] {
  return s.tracks!.flatMap((t, i) => (t.siding || t.loop ? [] : [i]));
}

/** An end of a track at a switch: the switch, between main track k and k + 1, and its side. */
type End = { switch: number; side: "left" | "right" };
type Way = "left" | "right";

/** endsOf gives a track's left and right ends at switches; an end at a buffer is left out. */
export function endsOf(s: TracksScene, i: number): { left?: End; right?: End } {
  const t = s.tracks![i]!;
  if (t.siding) {
    const end: End = { switch: t.siding.at, side: t.siding.toward };
    return t.siding.toward === "left" ? { right: end } : { left: end };
  }
  if (t.loop)
    return {
      left: { switch: t.loop.over - 1, side: "right" },
      right: { switch: t.loop.over, side: "left" },
    };
  const main = mainOf(s);
  const k = main.indexOf(i);
  return {
    ...(k > 0 ? { left: { switch: k - 1, side: "right" as const } } : {}),
    ...(k < main.length - 1 ? { right: { switch: k, side: "left" as const } } : {}),
  };
}

/** joins lists the tracks a move out of track i's end `way` may enter, and by which end of theirs. */
export function joins(s: TracksScene, i: number, way: Way): { track: number; at: Way }[] {
  const end = endsOf(s, i)[way];
  if (!end) return [];
  const out: { track: number; at: Way }[] = [];
  s.tracks!.forEach((_, j) => {
    if (j === i) return;
    const ends = endsOf(s, j);
    for (const at of ["left", "right"] as const) {
      const e = ends[at];
      if (e && e.switch === end.switch && e.side !== end.side) out.push({ track: j, at });
    }
  });
  return out;
}

/** tokenOf names a vehicle for a position of the yard: "w3", "e" or "eA". */
export function tokenOf(v: Vehicle): string {
  if (isEngine(v)) return v.engine === true ? "e" : `e${v.engine}`;
  return `w${v.wagon}`;
}

/** A position of the yard: what each track holds, left to right, as tokens. */
export type Yard = string[][];

export function yardOf(s: TracksScene): Yard {
  return s.tracks!.map((t) => t.items.map((v) => tokenOf(v)));
}

const engineToken = (x: string) => x.startsWith("e");

/** groupsOut lists the vehicles that may leave a track by its end `way` in one move. */
function groupsOut(items: readonly string[], way: Way, engines: boolean): string[][] {
  if (items.length === 0) return [];
  if (!engines) return [way === "right" ? [items.at(-1)!] : [items[0]!]];
  const groups: string[][] = [];
  items.forEach((x, p) => {
    if (!engineToken(x)) return;
    const ahead = way === "right" ? items.slice(p + 1) : items.slice(0, p);
    if (ahead.some((y) => engineToken(y))) return;
    for (let k = 0; ; k++) {
      const behind = way === "right" ? p - k : p + k;
      if (behind < 0 || behind >= items.length || (k > 0 && engineToken(items[behind]!))) break;
      groups.push(way === "right" ? items.slice(behind) : items.slice(0, behind + 1));
    }
  });
  return groups;
}

/**
 * mover gives the moves of a yard: from a position, every position one move reaches. The switches
 * are worked out once, for a search that asks of many positions.
 */
export function mover(s: TracksScene): (yard: Yard) => Yard[] {
  const links = s.tracks!.map((_, i) => ({
    left: joins(s, i, "left"),
    right: joins(s, i, "right"),
  }));
  const room = s.tracks!.map((t) => t.capacity);
  const engines = s.tracks!.some((t) => t.items.some((v) => isEngine(v)));
  return (yard) => {
    const out: Yard[] = [];
    yard.forEach((items, i) => {
      for (const way of ["left", "right"] as const) {
        const targets = links[i]![way];
        if (targets.length === 0) continue;
        for (const group of groupsOut(items, way, engines)) {
          const stays =
            way === "right"
              ? items.slice(0, items.length - group.length)
              : items.slice(group.length);
          for (const t of targets) {
            const there = yard[t.track]!;
            if (there.length + group.length > room[t.track]!) continue;
            const next = [...yard];
            next[i] = stays;
            next[t.track] = t.at === "left" ? [...group, ...there] : [...there, ...group];
            out.push(next);
          }
        }
      }
    });
    return out;
  };
}

/** goalOf tells of a position whether it holds on every track of the goal what the goal says. */
export function goalOf(s: TracksScene): (yard: Yard) => boolean {
  const wants = (s.goal ?? []).map((g) => ({
    at: s.tracks!.findIndex((t) => t.label === g.track),
    items: g.items.map((v) => tokenOf(v)).join(","),
  }));
  return (yard) => wants.every((w) => yard[w.at]!.join(",") === w.items);
}

// --- lanes ---------------------------------------------------------------------------------------

/** carToken names a car of a lane: its number, or its object. */
export function carToken(c: Car): string {
  return typeof c === "string" ? c : c.car;
}

/** mergeOrder is the order the cars leave in, each as [lane, place in the lane from the front]. */
export function mergeOrder(s: TracksScene): [number, number][] {
  const lanes = s.lanes!;
  const next = lanes.map(() => 0);
  const left = (l: number) => lanes[l]!.items.length - next[l]!;
  const total = lanes.reduce((sum, l) => sum + l.items.length, 0);
  const takes = s.takes ?? lanes.map(() => 1);
  const out: [number, number][] = [];
  for (let turn = 0; out.length < total; turn++) {
    const longest = lanes.reduce((best, _, l) => (left(l) > left(best) ? l : best), 0);
    const lane = s.rule === "longest" ? longest : turn % lanes.length;
    const count = s.rule === "longest" ? 1 : Math.min(takes[lane]!, left(lane));
    for (let k = 0; k < count; k++) {
      out.push([lane, next[lane]!]);
      next[lane]!++;
    }
  }
  return out;
}

// --- the check ---------------------------------------------------------------------------------

function checkVehicle(v: unknown, path: string, problems: Problems): void {
  if (!isObj(v) || (v.wagon === undefined) === (v.engine === undefined)) {
    problems.push(`${path}: must be a wagon, as {"wagon": "3"}, or an engine, {"engine": true}`);
    return;
  }
  if (v.engine !== undefined) {
    only(v, ["engine"], path, problems, "an engine");
    if (v.engine !== true) text(v.engine, `${path}.engine`, problems, 1);
    return;
  }
  only(v, ["wagon", "color"], path, problems, "a wagon");
  text(v.wagon, `${path}.wagon`, problems, 2);
  if (v.color !== undefined && !isColor(v.color)) problems.push(`${path}.color: must be a colour`);
}

function checkPlace(t: Obj, path: string, main: number, problems: Problems): void {
  if (t.siding !== undefined && t.loop !== undefined) {
    problems.push(`${path}: is a siding or a loop, not both`);
    return;
  }
  if (isObj(t.siding)) {
    only(t.siding, ["at", "toward", "side"], `${path}.siding`, problems, "a siding");
    if (main < 2) problems.push(`${path}.siding: leaves a switch, and one main track has none`);
    else int(t.siding.at, `${path}.siding.at`, problems, 0, main - 2);
    oneOf(t.siding.toward, ["left", "right"], `${path}.siding.toward`, problems);
    oneOf(t.siding.side, ["up", "down"], `${path}.siding.side`, problems);
  } else if (t.siding !== undefined)
    problems.push(`${path}.siding: must be a siding, as {"at": 0, "toward": "left", "side": "up"}`);
  if (isObj(t.loop)) {
    only(t.loop, ["over", "side"], `${path}.loop`, problems, "a loop");
    if (main < 3)
      problems.push(`${path}.loop: runs beside a main track between two others; it needs 3`);
    else int(t.loop.over, `${path}.loop.over`, problems, 1, main - 2);
    oneOf(t.loop.side, ["up", "down"], `${path}.loop.side`, problems);
  } else if (t.loop !== undefined)
    problems.push(`${path}.loop: must be a loop, as {"over": 1, "side": "up"}`);
}

function checkTrack(t: unknown, i: number, main: number, seen: Set<string>, problems: Problems) {
  const path = `tracks[${i}]`;
  if (!isObj(t)) {
    problems.push(`${path}: must be a track, as {"label": "A", "capacity": 3, "items": []}`);
    return;
  }
  only(t, ["label", "capacity", "items", "siding", "loop"], path, problems, "a track");
  text(t.label, `${path}.label`, problems, 3);
  const room = int(t.capacity, `${path}.capacity`, problems, 1, mostRoom);
  checkPlace(t, path, main, problems);
  const items = list(t.items, `${path}.items`, problems, 0, mostRoom);
  if (items.length > room)
    problems.push(`${path}.items: ${items.length} vehicles do not fit in room for ${room}`);
  items.forEach((v, j) => {
    const before = problems.length;
    checkVehicle(v, `${path}.items[${j}]`, problems);
    if (problems.length > before) return;
    const token = tokenOf(v as Vehicle);
    if (seen.has(token))
      problems.push(`${path}.items[${j}]: stands in the yard twice; give each its own label`);
    seen.add(token);
  });
}

function checkRail(scene: Obj, problems: Problems): void {
  for (const key of laneMembers)
    if (scene[key] !== undefined) problems.push(`scene.${key}: belongs to the style queues`);
  const before = problems.length;
  const tracks = list(scene.tracks, "tracks", problems, 1, mostTracks);
  const main = tracks.filter((t) => isObj(t) && t.siding === undefined && t.loop === undefined);
  if (tracks.length > 0 && (main.length < 1 || main.length > mostMain))
    problems.push(`tracks: the main line has from 1 to ${mostMain} tracks, not ${main.length}`);
  const seen = new Set<string>();
  tracks.forEach((t, i) => {
    checkTrack(t, i, main.length, seen, problems);
  });
  if (problems.length > before) return;
  const s = scene as unknown as TracksScene;
  const labels = s.tracks!.map((t) => t.label);
  labels.forEach((label, i) => {
    if (labels.indexOf(label) < i) problems.push(`tracks[${i}].label: ${label} names two tracks`);
  });
  if (seen.size > mostVehicles)
    problems.push(`tracks: ${seen.size} vehicles stand in the yard; at most ${mostVehicles}`);
  const engines = [...seen].filter((x) => engineToken(x));
  if (engines.length > 1 && engines.includes("e"))
    problems.push('tracks: with two engines, give each a letter, as {"engine": "A"}');
  if (scene.goal !== undefined) checkGoal(scene.goal, s, seen, problems);
  if (problems.length > before) return;
  problems.push(...railLayout(s).problems);
}

function checkGoal(goal: unknown, s: TracksScene, seen: Set<string>, problems: Problems): void {
  const inGoal = new Set<string>();
  const named = new Set<string>();
  list(goal, "goal", problems, 1, mostTracks).forEach((g, k) => {
    const path = `goal[${k}]`;
    if (!isObj(g)) {
      problems.push(`${path}: must be what a track holds, as {"track": "C", "items": []}`);
      return;
    }
    only(g, ["track", "items"], path, problems, "a track of the goal");
    const t = s.tracks!.find((x) => x.label === g.track);
    if (!t) {
      const labels = s.tracks!.map((x) => x.label);
      problems.push(`${path}.track: must name a track: ${labels.join(", ")}`);
      return;
    }
    if (named.has(t.label)) problems.push(`${path}.track: the goal names track ${t.label} twice`);
    named.add(t.label);
    const items = list(g.items, `${path}.items`, problems, 0, mostRoom);
    if (items.length > t.capacity)
      problems.push(`${path}.items: ${items.length} vehicles do not fit on track ${t.label}`);
    items.forEach((v, j) => {
      const before = problems.length;
      checkVehicle(v, `${path}.items[${j}]`, problems);
      if (problems.length > before) return;
      const token = tokenOf(v as Vehicle);
      if (!seen.has(token)) problems.push(`${path}.items[${j}]: is not in the yard`);
      if (inGoal.has(token)) problems.push(`${path}.items[${j}]: stands in the goal twice`);
      inGoal.add(token);
    });
  });
}

function checkCar(c: unknown, at: string, seen: Set<string>, problems: Problems): void {
  const before = problems.length;
  if (isObj(c)) {
    only(c, ["car", "color"], at, problems, "a car");
    text(c.car, `${at}.car`, problems, 2);
    if (c.color !== undefined && !isColor(c.color)) problems.push(`${at}.color: must be a colour`);
  } else if (!isObject(c))
    problems.push(`${at}: must be a car, as {"car": "3"}, or an object of the list`);
  if (problems.length > before) return;
  const token = carToken(c as Car);
  if (seen.has(token)) problems.push(`${at}: ${token} stands in the lanes twice`);
  seen.add(token);
}

function checkLanes(scene: Obj, problems: Problems): void {
  for (const key of railMembers)
    if (scene[key] !== undefined) problems.push(`scene.${key}: belongs to the style rail`);
  const lanes = list(scene.lanes, "lanes", problems, 2, mostLanes);
  const seen = new Set<string>();
  lanes.forEach((lane, i) => {
    const path = `lanes[${i}]`;
    if (!isObj(lane)) {
      problems.push(`${path}: must be a lane, as {"label": "A", "items": [{"car": "1"}]}`);
      return;
    }
    only(lane, ["label", "items"], path, problems, "a lane");
    if (lane.label !== undefined) text(lane.label, `${path}.label`, problems, 3);
    list(lane.items, `${path}.items`, problems, 0, mostCars).forEach((c, j) => {
      checkCar(c, `${path}.items[${j}]`, seen, problems);
    });
  });
  if (lanes.length > 0 && seen.size === 0) problems.push("lanes: no car stands in any lane");
  if (scene.rule !== undefined) oneOf(scene.rule, ["turns", "longest"], "rule", problems);
  if (scene.takes === undefined) return;
  if (scene.rule === "longest") problems.push("takes: the longest lane lets out one at a time");
  list(scene.takes, "takes", problems, lanes.length, lanes.length).forEach((k, i) => {
    int(k, `takes[${i}]`, problems, 1, mostTakes);
  });
}

// --- drawing the yard -------------------------------------------------------------------------

const slot = 42;
const wagonW = 38;
const wagonH = 26;
/** The height of a vehicle above its rail, wheels included. */
const tall = wagonH + 6;
const pad = 10;
const switchGap = 44;
const rise = 64;
const slant = 34;
const labelSize = 16;
const widest = 616;
const goalHeight = 64;

type Placed = { x0: number; x1: number; y: number; slots: number[] };

type RailLayout = {
  placed: Placed[];
  /** where each switch stands on the main line */
  switches: number[];
  y: number;
  width: number;
  height: number;
  problems: string[];
};

const trackLength = (t: Track) => 2 * pad + t.capacity * slot;
const sideOf = (t: Track) => (t.siding ?? t.loop)?.side;

function railLayout(s: TracksScene): RailLayout {
  const problems: string[] = [];
  const tracks = s.tracks!;
  const main = mainOf(s);
  const up = tracks.some((t) => sideOf(t) === "up");
  const down = tracks.some((t) => sideOf(t) === "down");
  // A siding reaches back over the main track beside its switch, and a loop runs beside its
  // main track between the switches either side: that main track is long enough to lie under it.
  const lengths = main.map((i) => trackLength(tracks[i]!));
  for (const t of tracks) {
    if (t.siding) {
      const k = t.siding.toward === "left" ? t.siding.at : t.siding.at + 1;
      lengths[k] = Math.max(lengths[k]!, trackLength(t) + slant + 8);
    }
    if (t.loop)
      lengths[t.loop.over] = Math.max(lengths[t.loop.over]!, trackLength(t) + 2 * slant + 8);
  }
  const y = margin + (up ? rise + tall + 26 : tall + 12);
  const placed: Placed[] = tracks.map(() => ({ x0: 0, x1: 0, y, slots: [] }));
  const switches: number[] = [];
  let x = margin + 6;
  main.forEach((i, k) => {
    placed[i] = { x0: x, x1: x + lengths[k]!, y, slots: [] };
    x += lengths[k]!;
    if (k < main.length - 1) {
      switches.push(x + switchGap / 2);
      x += switchGap;
    }
  });
  const lineWidth = x + 6 + margin;
  if (lineWidth > widest + 2 * margin)
    problems.push(
      `tracks: the main line would be ${Math.round(lineWidth - 2 * margin)} px long, more than ${widest}; give the tracks less room`,
    );
  tracks.forEach((t, i) => {
    const side = sideOf(t);
    if (!side) return;
    const ty = side === "up" ? y - rise : y + rise;
    if (t.siding) {
      const sx = switches[t.siding.at]!;
      const len = trackLength(t);
      placed[i] =
        t.siding.toward === "left"
          ? { x0: sx - slant - len, x1: sx - slant, y: ty, slots: [] }
          : { x0: sx + slant, x1: sx + slant + len, y: ty, slots: [] };
    } else
      placed[i] = {
        x0: switches[t.loop!.over - 1]! + slant,
        x1: switches[t.loop!.over]! - slant,
        y: ty,
        slots: [],
      };
  });
  tracks.forEach((t, i) => {
    tracks.forEach((u, j) => {
      const [a, b] = [placed[i]!, placed[j]!];
      if (j <= i || !sideOf(t) || sideOf(t) !== sideOf(u)) return;
      if (a.x0 < b.x1 + 24 && b.x0 < a.x1 + 24)
        problems.push(
          `tracks[${j}]: would lie over track ${t.label}; put it on the other side of the main line`,
        );
    });
    const p = placed[i]!;
    const start = (p.x0 + p.x1) / 2 - (t.capacity * slot) / 2;
    p.slots = Array.from({ length: t.capacity }, (_, k) => start + k * slot + slot / 2);
  });
  const goal = s.goal ? goalWidth(s) : 0;
  if (goal > widest + 2 * margin)
    problems.push("goal: is too long to draw beneath the yard; name fewer tracks or vehicles");
  const width = Math.max(lineWidth, goal);
  const height = y + (down ? rise + 30 : 30) + (s.goal ? goalHeight : 0) + margin;
  return { placed, switches, y, width, height, problems };
}

/** packed is the place a track's first vehicle stands at: against its buffer, if it has one. */
function packed(s: TracksScene, i: number): number {
  const ends = endsOf(s, i);
  return ends.left !== undefined && ends.right === undefined
    ? s.tracks![i]!.capacity - s.tracks![i]!.items.length
    : 0;
}

function drawRail(pen: Pen, a: { x: number; y: number }, b: { x: number; y: number }): void {
  const d = `M${n(a.x)} ${n(a.y)}L${n(b.x)} ${n(b.y)}`;
  pen.el("path", { d, stroke: colors.brown.fill, "stroke-width": 10, "stroke-dasharray": "3 6" });
  pen.el("path", { d, stroke: ink, "stroke-width": 3.5, "stroke-linecap": "round" });
}

function drawBuffer(pen: Pen, x: number, y: number): void {
  pen.el("rect", {
    x: x - 4,
    y: y - 16,
    width: 8,
    height: 20,
    rx: 2,
    fill: colors.red.fill,
    stroke: ink,
    "stroke-width": 2,
    class: "buffer",
  });
}

/** drawVehicle draws a wagon or an engine standing on a rail at x, scaled by k. */
function drawVehicle(pen: Pen, v: Vehicle, x: number, rail: number, k = 1): void {
  if (isEngine(v)) {
    pen.add('<g class="engine">');
    pen.emoji(objects["transport.locomotive"]!.code, x, rail - 17 * k, 38 * k);
    if (v.engine !== true) {
      const [cx, cy] = [x + 13 * k, rail - 34 * k];
      pen.el("circle", { cx, cy, r: 10 * k, fill: "#ffffff", stroke: ink, "stroke-width": 2 * k });
      pen.text(cx, cy, v.engine, { size: 14 * k });
    }
    pen.add("</g>");
    return;
  }
  const color = v.color ?? "yellow";
  pen.add('<g class="wagon">');
  pen.el("rect", {
    x: x - (wagonW / 2) * k,
    y: rail - tall * k,
    width: wagonW * k,
    height: wagonH * k,
    rx: 4 * k,
    fill: colors[color].fill,
    stroke: ink,
    "stroke-width": outline * k,
  });
  for (const dx of [-10, 10])
    pen.el("circle", { cx: x + dx * k, cy: rail - 4 * k, r: 4 * k, fill: ink });
  pen.text(x, rail - (tall - wagonH / 2) * k, v.wagon, { size: 16 * k, fill: textOn(color) });
  pen.add("</g>");
}

function drawYard(s: TracksScene, pen: Pen): { width: number; height: number } {
  const lay = railLayout(s);
  const tracks = s.tracks!;
  const main = mainOf(s);
  const y = lay.y;
  const first = lay.placed[main[0]!]!;
  const last = lay.placed[main.at(-1)!]!;
  drawRail(pen, { x: first.x0, y }, { x: last.x1, y });
  tracks.forEach((t, i) => {
    const p = lay.placed[i]!;
    if (t.siding) {
      const sx = lay.switches[t.siding.at]!;
      const [near, far] = t.siding.toward === "left" ? [p.x1, p.x0] : [p.x0, p.x1];
      drawRail(pen, { x: sx, y }, { x: near, y: p.y });
      drawRail(pen, { x: near, y: p.y }, { x: far, y: p.y });
      drawBuffer(pen, far, p.y);
    } else if (t.loop) {
      drawRail(pen, { x: lay.switches[t.loop.over - 1]!, y }, { x: p.x0, y: p.y });
      drawRail(pen, { x: p.x0, y: p.y }, { x: p.x1, y: p.y });
      drawRail(pen, { x: p.x1, y: p.y }, { x: lay.switches[t.loop.over]!, y });
    }
  });
  drawBuffer(pen, first.x0, y);
  drawBuffer(pen, last.x1, y);
  for (const sx of lay.switches)
    pen.el("circle", {
      cx: sx,
      cy: y,
      r: 6,
      fill: "#ffffff",
      stroke: ink,
      "stroke-width": 2.5,
      class: "switch",
    });
  tracks.forEach((t, i) => {
    const p = lay.placed[i]!;
    for (const cx of p.slots)
      pen.el("rect", {
        x: cx - wagonW / 2,
        y: p.y - tall,
        width: wagonW,
        height: wagonH,
        rx: 4,
        fill: "none",
        stroke: faint,
        "stroke-width": 2,
        "stroke-dasharray": "4 3",
      });
    const at = packed(s, i);
    t.items.forEach((v, k) => {
      drawVehicle(pen, v, p.slots[at + k]!, p.y);
    });
    const ly = sideOf(t) === "up" ? p.y - tall - 16 : p.y + 18;
    pen.text((p.x0 + p.x1) / 2, ly, t.label, { size: labelSize });
  });
  if (s.goal) drawGoal(s, pen, lay.height - margin - goalHeight, lay.width);
  return { width: lay.width, height: lay.height };
}

const goalStep = 34;

function goalWidth(s: TracksScene): number {
  let w = margin + textWidth("Goal:", labelSize) + 14;
  for (const g of s.goal ?? [])
    w +=
      textWidth(`${g.track}:`, labelSize) +
      8 +
      (g.items.length === 0 ? textWidth("empty", 15) : g.items.length * goalStep) +
      22;
  return w - 22 + margin;
}

function drawGoal(s: TracksScene, pen: Pen, top: number, width: number): void {
  pen.el("path", {
    d: `M${n(margin)} ${n(top + 8)}H${n(width - margin)}`,
    stroke: faint,
    "stroke-width": 2,
  });
  const mid = top + 38;
  pen.text(margin, mid, "Goal:", { size: labelSize, anchor: "start" });
  let x = margin + textWidth("Goal:", labelSize) + 14;
  pen.add('<g class="goal">');
  for (const g of s.goal!) {
    pen.text(x, mid, `${g.track}:`, { size: labelSize, anchor: "start" });
    x += textWidth(`${g.track}:`, labelSize) + 8;
    for (const v of g.items) {
      drawVehicle(pen, v, x + goalStep / 2, mid + 12, 0.75);
      x += goalStep;
    }
    if (g.items.length === 0) {
      pen.text(x, mid, "empty", { size: 15, anchor: "start", weight: 600 });
      x += textWidth("empty", 15);
    }
    x += 22;
  }
  pen.add("</g>");
}

// --- drawing lanes ----------------------------------------------------------------------------

const laneHeight = 50;
const laneGap = 12;
const carSlot = 48;
const roadColor = "#6b7383";

function laneLabelWidth(s: TracksScene): number {
  return Math.max(0, ...s.lanes!.map((l) => (l.label ? textWidth(l.label, labelSize) + 12 : 0)));
}

function ruleText(s: TracksScene): string {
  return s.rule === "longest" ? "longest lane first" : "in turn";
}

function lanesSize(s: TracksScene) {
  const most = Math.max(...s.lanes!.map((l) => l.items.length));
  const x0 = margin + laneLabelWidth(s);
  const front = s.takes ? 34 : 8;
  const xm = x0 + most * carSlot + front;
  const width = xm + 70 + textWidth(ruleText(s), 15) + 50 + margin;
  const height = margin + s.lanes!.length * (laneHeight + laneGap) - laneGap + margin;
  return { width, height, x0, xm, front };
}

function drawCar(pen: Pen, c: Car, cx: number, cy: number): void {
  pen.add('<g class="car">');
  if (typeof c === "string") drawFacing(pen, c, cx, cy, 38, 1);
  else {
    const color = c.color ?? "blue";
    pen.el("rect", {
      x: cx - 20,
      y: cy - 15,
      width: 40,
      height: 26,
      rx: 8,
      fill: colors[color].fill,
      stroke: ink,
      "stroke-width": outline,
    });
    for (const dx of [-11, 11]) pen.el("circle", { cx: cx + dx, cy: cy + 12, r: 4.5, fill: ink });
    pen.text(cx, cy - 2, c.car, { size: 15, fill: textOn(color) });
  }
  pen.add("</g>");
}

function drawLanes(s: TracksScene, pen: Pen): { width: number; height: number } {
  const size = lanesSize(s);
  const lanes = s.lanes!;
  const mid = size.height / 2;
  const end = size.width - margin;
  const laneY = (i: number) => margin + i * (laneHeight + laneGap) + laneHeight / 2;
  lanes.forEach((_, i) => {
    pen.el("path", {
      d: `M${n(size.x0)} ${n(laneY(i))}H${n(size.xm)}L${n(size.xm + 60)} ${n(mid)}H${n(end - 16)}`,
      stroke: roadColor,
      "stroke-width": laneHeight - 8,
      fill: "none",
      "stroke-linejoin": "round",
      class: "lane",
    });
  });
  pen.el("path", {
    d: `M${n(end)} ${n(mid)}L${n(end - 20)} ${n(mid - 16)}V${n(mid + 16)}Z`,
    fill: ink,
  });
  const rule = ruleText(s);
  const w = textWidth(rule, 15) + 18;
  const rx = (size.xm + 60 + end - 16) / 2;
  pen.el("rect", {
    x: rx - w / 2,
    y: mid - 13,
    width: w,
    height: 26,
    rx: 13,
    fill: "#ffffff",
    stroke: ink,
    "stroke-width": 2,
  });
  pen.text(rx, mid, rule, { size: 15, weight: 600 });
  lanes.forEach((lane, i) => {
    const cy = laneY(i);
    if (lane.label) pen.text(margin, cy, lane.label, { size: labelSize, anchor: "start" });
    lane.items.forEach((c, k) => {
      drawCar(pen, c, size.xm - size.front - carSlot / 2 - k * carSlot, cy);
    });
    if (s.takes) {
      const tx = size.xm - 15;
      pen.el("circle", { cx: tx, cy, r: 13, fill: "#ffffff", stroke: ink, "stroke-width": 2 });
      pen.text(tx, cy, `×${s.takes[i]}`, { size: 13 });
    }
  });
  return { width: size.width, height: size.height };
}

// --- the words --------------------------------------------------------------------------------

/** vehicleWords says a vehicle: "wagon 3", "the engine", "engine A". */
export function vehicleWords(v: Vehicle): string {
  if (isEngine(v)) return v.engine === true ? "the engine" : `engine ${v.engine}`;
  return v.color ? `wagon ${v.wagon} (${colors[v.color].word})` : `wagon ${v.wagon}`;
}

function holds(items: readonly Vehicle[]): string {
  if (items.length === 0) return "is empty";
  return `holds, from left to right, ${listOf(items.map((v) => vehicleWords(v)))}`;
}

function sayEnd(s: TracksScene, i: number, way: Way): string {
  const to = joins(s, i, way).map((j) => s.tracks![j.track]!.label);
  return to.length === 0 ? `a buffer at its ${way} end` : `its ${way} end joining ${listOf(to)}`;
}

function sayTrack(s: TracksScene, i: number): string {
  const t = s.tracks![i]!;
  const side = sideOf(t) === "up" ? "above" : "below";
  let where = "on the main line";
  if (t.siding) where = `a siding ${side} the main line`;
  if (t.loop) where = `a loop ${side} ${s.tracks![mainOf(s)[t.loop.over]!]!.label}`;
  const ends = `${sayEnd(s, i, "left")}, ${sayEnd(s, i, "right")}`;
  return `Track ${t.label}, ${where}, with room for ${t.capacity}: ${ends}; it ${holds(t.items)}.`;
}

function sayRail(s: TracksScene): string {
  const main = mainOf(s).map((i) => s.tracks![i]!.label);
  const engines = s.tracks!.some((t) => t.items.some((v) => isEngine(v)));
  return [
    main.length === 1
      ? `A railway track, ${main[0]}, with a buffer at each end.`
      : `A railway yard: a main line of ${main.length} tracks from left to right, ${listOf(main)}, with a switch between each two and a buffer at each end of the line.`,
    ...s.tracks!.map((_, i) => sayTrack(s, i)),
    engines
      ? "In a move, an engine drives through one switch into a track it joins there, pushing the wagons before it and pulling as many behind it as it likes, all into that track, which must have room for them."
      : "In a move, the wagon at an end of a track goes through one switch into a track that end joins, which must have room for it.",
    ...(s.goal
      ? [`The goal: ${s.goal.map((g) => `track ${g.track} ${holds(g.items)}`).join("; ")}.`]
      : []),
  ].join(" ");
}

/** carWords says a car of a lane: "car 3", "a bus". */
export function carWords(c: Car): string {
  if (typeof c === "string") return article(wordOf(c));
  return c.color ? `car ${c.car} (${colors[c.color].word})` : `car ${c.car}`;
}

/** laneName names a lane by its label, or its place from the top. */
export function laneName(s: TracksScene, i: number): string {
  return `lane ${s.lanes![i]!.label ?? i + 1}`;
}

function sayRule(s: TracksScene): string {
  if (s.rule === "longest")
    return "The lane with the most cars lets one out each time, the upper of two with as many.";
  if (!s.takes)
    return "The lanes let one car out each in turn, from the top, an empty lane passed by.";
  const each = s.takes.map((k, i) => `${laneName(s, i)} ${k === 1 ? "1 car" : `${k} cars`}`);
  return `The lanes let cars out in turn, from the top, each as many at a time as its sign says: ${listOf(each)}, an empty lane passed by.`;
}

function sayLanes(s: TracksScene): string {
  const lanes = s.lanes!.map((l, i) => {
    const cars = l.items.map((c) => carWords(c));
    return `In ${laneName(s, i)}, from the front: ${cars.length === 0 ? "no car" : listOf(cars)}.`;
  });
  return [
    `A road of ${s.lanes!.length} lanes, from the top, that merge into one on the right, the front of each queue nearest the merge.`,
    ...lanes,
    sayRule(s),
  ].join(" ");
}

export const tracks: Kind = {
  kind: "tracks",
  members: ["kind", "style", ...railMembers, ...laneMembers],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    const before = problems.length;
    const style =
      scene.style === undefined ? "rail" : oneOf(scene.style, trackStyles, "style", problems);
    if (problems.length > before) return;
    if (style === "rail") checkRail(scene, problems);
    else checkLanes(scene, problems);
    if (style === "rail" || problems.length > before) return;
    if (lanesSize(scene as unknown as TracksScene).width > widest + 2 * margin)
      problems.push("lanes: the queues are too long to draw; use fewer cars in the longest lane");
  },
  draw(scene: Obj, pen: Pen) {
    const s = scene as unknown as TracksScene;
    return styleOf(s) === "rail" ? drawYard(s, pen) : drawLanes(s, pen);
  },
  describe(scene: Obj) {
    const s = scene as unknown as TracksScene;
    return styleOf(s) === "rail" ? sayRail(s) : sayLanes(s);
  },
};
