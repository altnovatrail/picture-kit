import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { isObject, objects } from "../objects.ts";
import type { Pen } from "../pen.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems, text } from "../read.ts";
import { colors, ink, outline, soft } from "../style.ts";
import { n } from "../svg.ts";
import { article, capital, listOf } from "../words.ts";

/**
 * Rooms: the floor plan of a house, a ship or a museum, its rooms on a grid
 * of squares, each room a rectangle of them with a label, and doors in the
 * walls between two rooms or out of a room to the outside, each open or
 * closed. A room may hold a piece — an object of the list, or a counter
 * with a number — and may hold a guard. A plan with pieces keeps at least
 * one room empty; a move slides a piece through an open door into an empty
 * room. A goal, where each piece must end, stands in each room's goal, and
 * the picture draws it as a second plan beside the first, or below it.
 *
 * The program draws each door at its place: between two rooms, spread along
 * the wall they share, at most one for each square of it; to the outside,
 * in the middle of a square of the room's side that no room stands against.
 * A guard watches its own room and each room joined to it by an open door.
 * A plan holds at most 6 columns and 5 rows of squares, so that it, and its
 * goal beside or below it, fit in 640 pixels.
 *
 * The check refuses rooms that overlap, a door between rooms that share no
 * wall, more doors than a wall has squares, a door to the outside where a
 * room stands against the side, a plan of pieces with no room empty, and a
 * goal that does not hold the plan's pieces, each as many times.
 */
export type Piece = string | number;
export type Ref = string | number;
export const sides = ["north", "east", "south", "west"] as const;
export type Side = (typeof sides)[number];
export type Room = {
  at: [number, number];
  size?: [number, number];
  label: string;
  piece?: Piece;
  goal?: Piece;
  guard?: boolean;
};
export type Door = { rooms: Ref[]; side?: Side; closed?: boolean };
export type RoomsScene = { kind: "rooms"; rooms: Room[]; doors?: Door[] };

const mostCols = 6;
const mostRows = 5;
const mostRooms = 12;
const mostDoors = 24;
const mostLabel = 2;

/** A room's rectangle of squares: its column and row, from 0 at the top left, and its size. */
export type Rect = { c: number; r: number; w: number; h: number };

export function rectOf(room: Room): Rect {
  return { c: room.at[0], r: room.at[1], w: room.size?.[0] ?? 1, h: room.size?.[1] ?? 1 };
}

/** roomAt finds a room by its label or its index, -1 when there is none. */
export function roomAt(rooms: readonly Room[], ref: Ref): number {
  if (typeof ref === "number")
    return Number.isInteger(ref) && ref >= 0 && ref < rooms.length ? ref : -1;
  return rooms.findIndex((room) => room.label === ref);
}

/** A wall's piece: upright at x from y0 to y1, or level at y from x0 to x1, in squares. */
type Wall = { upright: boolean; at: number; from: number; to: number };

/** shared is the wall two rooms share, or undefined when they share none. */
export function shared(a: Rect, b: Rect): Wall | undefined {
  const across = (p0: number, p1: number, q0: number, q1: number) => [
    Math.max(p0, q0),
    Math.min(p1, q1),
  ];
  if (a.c + a.w === b.c || b.c + b.w === a.c) {
    const [from, to] = across(a.r, a.r + a.h, b.r, b.r + b.h);
    if (to! > from!)
      return { upright: true, at: a.c + a.w === b.c ? b.c : a.c, from: from!, to: to! };
  }
  if (a.r + a.h === b.r || b.r + b.h === a.r) {
    const [from, to] = across(a.c, a.c + a.w, b.c, b.c + b.w);
    if (to! > from!)
      return { upright: false, at: a.r + a.h === b.r ? b.r : a.r, from: from!, to: to! };
  }
  return undefined;
}

/** covered tells whether a room stands on the square at column c, row r. */
function covered(rects: readonly Rect[], c: number, r: number): boolean {
  return rects.some((q) => c >= q.c && c < q.c + q.w && r >= q.r && r < q.r + q.h);
}

/** freeOf lists the middles of the squares of a room's side that no room stands against, in squares. */
export function freeOf(rects: readonly Rect[], i: number, side: Side): { x: number; y: number }[] {
  const q = rects[i]!;
  if (side === "north" || side === "south") {
    const r = side === "north" ? q.r - 1 : q.r + q.h;
    const y = side === "north" ? q.r : q.r + q.h;
    return Array.from({ length: q.w }, (_, k) => q.c + k)
      .filter((c) => !covered(rects, c, r))
      .map((c) => ({ x: c + 0.5, y }));
  }
  const c = side === "west" ? q.c - 1 : q.c + q.w;
  const x = side === "west" ? q.c : q.c + q.w;
  return Array.from({ length: q.h }, (_, k) => q.r + k)
    .filter((r) => !covered(rects, c, r))
    .map((r) => ({ x, y: r + 0.5 }));
}

/** The doors of a plan as a graph: the rooms by index, the outside as the index after the last room. */
export type Graph = { nodes: number; doors: { a: number; b: number; closed: boolean }[] };

export function graphOf(s: RoomsScene): Graph {
  const outside = s.rooms.length;
  return {
    nodes: outside + 1,
    doors: (s.doors ?? []).map((d) => ({
      a: roomAt(s.rooms, d.rooms[0]!),
      b: d.rooms.length === 2 ? roomAt(s.rooms, d.rooms[1]!) : outside,
      closed: d.closed === true,
    })),
  };
}

/** placesOf gives each door its place, in squares: where it stands and which way its wall runs. */
export function placesOf(s: RoomsScene): { x: number; y: number; upright: boolean }[] {
  const rects = s.rooms.map((room) => rectOf(room));
  const g = graphOf(s);
  const outside = s.rooms.length;
  const groups = new Map<string, number[]>();
  g.doors.forEach((d, k) => {
    const key =
      d.b === outside
        ? `${d.a}:${s.doors![k]!.side}`
        : `${Math.min(d.a, d.b)},${Math.max(d.a, d.b)}`;
    groups.set(key, [...(groups.get(key) ?? []), k]);
  });
  const places: { x: number; y: number; upright: boolean }[] = g.doors.map(() => ({
    x: 0,
    y: 0,
    upright: false,
  }));
  for (const ks of groups.values()) {
    const first = g.doors[ks[0]!]!;
    if (first.b === outside) {
      const side = s.doors![ks[0]!]!.side!;
      const free = freeOf(rects, first.a, side);
      ks.forEach((k, j) => {
        const at = free[Math.round(((j + 0.5) * free.length) / ks.length - 0.5)]!;
        places[k] = { ...at, upright: side === "east" || side === "west" };
      });
    } else {
      const wall = shared(rects[first.a]!, rects[first.b]!)!;
      ks.forEach((k, j) => {
        const along = wall.from + ((wall.to - wall.from) * (j + 1)) / (ks.length + 1);
        places[k] = wall.upright
          ? { x: wall.at, y: along, upright: true }
          : { x: along, y: wall.at, upright: false };
      });
    }
  }
  return places;
}

/** gridOf is how many columns and rows of squares the plan takes. */
export function gridOf(s: RoomsScene): { cols: number; rows: number } {
  const rects = s.rooms.map((room) => rectOf(room));
  return {
    cols: Math.max(...rects.map((q) => q.c + q.w)),
    rows: Math.max(...rects.map((q) => q.r + q.h)),
  };
}

/** hasGoal tells whether the plan shows a goal. */
export function hasGoal(s: RoomsScene): boolean {
  return s.rooms.some((room) => room.goal !== undefined);
}

// --- the check ---------------------------------------------------------------------------------

function checkPiece(value: unknown, path: string, problems: Problems): void {
  if (typeof value === "string" && isObject(value)) return;
  if (typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 99) return;
  problems.push(`${path}: must be an object of the list or a number from 1 to 99`);
}

function checkPair(value: unknown, path: string, least: number, problems: Problems): number[] {
  const pair = list(value, path, problems, 2, 2);
  if (pair.length !== 2) return [];
  return pair.map((v, i) => int(v, `${path}[${i}]`, problems, least, 9));
}

function checkRooms(s: Obj, problems: Problems): void {
  const rooms = list(s.rooms, "rooms", problems, 1, mostRooms);
  const labels = new Set<string>();
  rooms.forEach((room, i) => {
    const path = `rooms[${i}]`;
    if (!isObj(room)) {
      problems.push(`${path}: must be a room, as {"at": [0, 0], "label": "A"}`);
      return;
    }
    only(room, ["at", "size", "label", "piece", "goal", "guard"], path, problems, "a room");
    const before = problems.length;
    const at = checkPair(room.at, `${path}.at`, 0, problems);
    const size =
      room.size === undefined ? [1, 1] : checkPair(room.size, `${path}.size`, 1, problems);
    if (problems.length === before) {
      if (at[0]! + size[0]! > mostCols)
        problems.push(
          `${path}: reaches column ${at[0]! + size[0]!}; a plan holds ${mostCols} columns`,
        );
      if (at[1]! + size[1]! > mostRows)
        problems.push(`${path}: reaches row ${at[1]! + size[1]!}; a plan holds ${mostRows} rows`);
    }
    const label = text(room.label, `${path}.label`, problems, mostLabel);
    if (label && labels.has(label))
      problems.push(`${path}.label: "${label}" names another room already`);
    labels.add(label);
    if (room.piece !== undefined) checkPiece(room.piece, `${path}.piece`, problems);
    if (room.goal !== undefined) checkPiece(room.goal, `${path}.goal`, problems);
    if (room.guard !== undefined && room.guard !== true)
      problems.push(`${path}.guard: must be true, or left out`);
  });
}

function checkOverlaps(s: RoomsScene, problems: Problems): void {
  const rects = s.rooms.map((room) => rectOf(room));
  rects.forEach((a, i) => {
    const j = rects.findIndex(
      (b, k) => k < i && a.c < b.c + b.w && b.c < a.c + a.w && a.r < b.r + b.h && b.r < a.r + a.h,
    );
    if (j >= 0) problems.push(`rooms[${i}]: overlaps rooms[${j}]`);
  });
}

function checkPieces(s: RoomsScene, problems: Problems): void {
  const pieces = s.rooms.flatMap((room) => (room.piece === undefined ? [] : [room.piece]));
  if (pieces.length > 0 && pieces.length === s.rooms.length)
    problems.push("rooms: every room holds a piece; leave one empty, for the pieces to move into");
  if (!hasGoal(s)) return;
  const goals = s.rooms.flatMap((room) => (room.goal === undefined ? [] : [room.goal]));
  const key = (xs: readonly Piece[]) =>
    xs
      .map((x) => `${typeof x}:${x}`)
      .sort((a, b) => a.localeCompare(b))
      .join("|");
  if (key(pieces) !== key(goals))
    problems.push("rooms: the goal holds the plan's pieces, each as many times as the plan");
}

function sayRoom(s: RoomsScene, i: number): string {
  return i === s.rooms.length ? "the outside" : s.rooms[i]!.label;
}

function checkDoor(s: RoomsScene, d: unknown, k: number, problems: Problems): void {
  const path = `doors[${k}]`;
  if (!isObj(d)) {
    problems.push(
      `${path}: must be a door, as {"rooms": ["A", "B"]} or {"rooms": ["A"], "side": "west"}`,
    );
    return;
  }
  only(d, ["rooms", "side", "closed"], path, problems, "a door");
  if (d.closed !== undefined && d.closed !== true)
    problems.push(`${path}.closed: must be true, or left out`);
  const refs = list(d.rooms, `${path}.rooms`, problems, 1, 2);
  const at = refs.map((ref, i) => {
    const room = typeof ref === "string" || typeof ref === "number" ? roomAt(s.rooms, ref) : -1;
    if (room < 0) problems.push(`${path}.rooms[${i}]: must be the label or the index of a room`);
    return room;
  });
  if (at.length === 0 || at.some((i) => i < 0)) return;
  const rects = s.rooms.map((room) => rectOf(room));
  if (at.length === 2) {
    if (d.side !== undefined) problems.push(`${path}.side: a door between two rooms has no side`);
    if (at[0] === at[1]) problems.push(`${path}.rooms: a door joins two different rooms`);
    else if (!shared(rects[at[0]!]!, rects[at[1]!]!))
      problems.push(`${path}: rooms ${sayRoom(s, at[0]!)} and ${sayRoom(s, at[1]!)} share no wall`);
    return;
  }
  const before = problems.length;
  const side = oneOf(d.side, sides, `${path}.side`, problems);
  if (problems.length > before) return;
  if (freeOf(rects, at[0]!, side).length === 0)
    problems.push(
      `${path}.side: the ${side} side of room ${sayRoom(s, at[0]!)} has no wall to the outside`,
    );
}

function checkDoors(s: RoomsScene, problems: Problems): void {
  if (s.doors === undefined) return;
  const doors = list(s.doors, "doors", problems, 1, mostDoors);
  const before = problems.length;
  for (const [k, d] of doors.entries()) checkDoor(s, d, k, problems);
  if (problems.length > before) return;
  const rects = s.rooms.map((room) => rectOf(room));
  const g = graphOf(s);
  const outside = s.rooms.length;
  const seen = new Map<string, number>();
  g.doors.forEach((d, k) => {
    const side = s.doors![k]!.side!;
    const key = d.b === outside ? `${d.a}:${side}` : `${Math.min(d.a, d.b)},${Math.max(d.a, d.b)}`;
    const count = (seen.get(key) ?? 0) + 1;
    seen.set(key, count);
    if (d.b === outside) {
      const free = freeOf(rects, d.a, side).length;
      if (count > free)
        problems.push(
          `doors[${k}]: the ${side} side of room ${sayRoom(s, d.a)} has ${free} ${free === 1 ? "square" : "squares"} to the outside, and holds a door on each at most`,
        );
    } else {
      const wall = shared(rects[d.a]!, rects[d.b]!)!;
      const length = wall.to - wall.from;
      if (count > length)
        problems.push(
          `doors[${k}]: rooms ${sayRoom(s, d.a)} and ${sayRoom(s, d.b)} share a wall of ${length} ${length === 1 ? "square" : "squares"}, which holds ${length === 1 ? "one door" : `${length} doors`} at most`,
        );
    }
  });
}

// --- the drawing -------------------------------------------------------------------------------

const cell = 84;
const goalCell = 64;
const wallW = 5;
const doorGap = 30;
const titleH = 26;
const gapBetween = 36;
const widest = 640;

function drawPiece(pen: Pen, piece: Piece, cx: number, cy: number, size: number): void {
  if (typeof piece === "string") {
    pen.emoji(objects[piece]!.code, cx, cy, size);
    return;
  }
  pen.add('<g class="counter">');
  pen.el("circle", {
    cx,
    cy,
    r: size * 0.46,
    fill: colors.yellow.fill,
    stroke: ink,
    "stroke-width": outline,
  });
  pen.text(cx, cy, String(piece), { size: Math.max(14, Math.round(size * 0.42)) });
  pen.add("</g>");
}

/** drawGuard draws a guard's badge, a shield with a star, at the bottom right of a room. */
function drawGuard(pen: Pen, x: number, y: number): void {
  const w = 24;
  const h = 28;
  pen.add('<g class="guard">');
  pen.el("path", {
    d: `M${n(x - w / 2)} ${n(y - h / 2)}H${n(x + w / 2)}V${n(y)}Q${n(x + w / 2)} ${n(y + h / 2 - 3)} ${n(x)} ${n(y + h / 2)}Q${n(x - w / 2)} ${n(y + h / 2 - 3)} ${n(x - w / 2)} ${n(y)}Z`,
    fill: colors.blue.fill,
    stroke: ink,
    "stroke-width": 2,
    "stroke-linejoin": "round",
  });
  const star = Array.from({ length: 10 }, (_, k) => {
    const a = -Math.PI / 2 + (k * Math.PI) / 5;
    const r = k % 2 === 0 ? 7 : 3;
    return `${k === 0 ? "M" : "L"}${n(x + r * Math.cos(a))} ${n(y - 1 + r * Math.sin(a))}`;
  }).join("");
  pen.el("path", { d: `${star}Z`, fill: "#ffffff" });
  pen.add("</g>");
}

/** wallsOf lists the unit pieces of wall of every room, each once, in squares. */
function wallsOf(rects: readonly Rect[]): Wall[] {
  const seen = new Set<string>();
  const out: Wall[] = [];
  const add = (upright: boolean, at: number, from: number) => {
    const key = `${upright ? "v" : "h"}${at},${from}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ upright, at, from, to: from + 1 });
  };
  for (const q of rects) {
    for (let k = 0; k < q.w; k++) {
      add(false, q.r, q.c + k);
      add(false, q.r + q.h, q.c + k);
    }
    for (let k = 0; k < q.h; k++) {
      add(true, q.c, q.r + k);
      add(true, q.c + q.w, q.r + k);
    }
  }
  return out;
}

/** drawPlan draws the plan at x, y with squares of size, each room's piece or its goal. */
function drawPlan(
  pen: Pen,
  s: RoomsScene,
  x: number,
  y: number,
  size: number,
  goal: boolean,
): void {
  const rects = s.rooms.map((room) => rectOf(room));
  const places = placesOf(s);
  const g = graphOf(s);
  pen.add(`<g class="${goal ? "goal" : "plan"}">`);
  for (const q of rects)
    pen.el("rect", {
      x: x + q.c * size,
      y: y + q.r * size,
      width: q.w * size,
      height: q.h * size,
      fill: soft,
    });
  const gap = (doorGap * size) / cell;
  for (const wall of wallsOf(rects)) {
    const holes = places
      .filter((p) => p.upright === wall.upright && (p.upright ? p.x : p.y) === wall.at)
      .map((p) => (p.upright ? p.y : p.x) * size)
      .filter((at) => at + gap / 2 > wall.from * size && at - gap / 2 < wall.to * size)
      .sort((a, b) => a - b);
    let from = wall.from * size;
    const pieces: [number, number][] = [];
    for (const at of holes) {
      if (at - gap / 2 > from) pieces.push([from, at - gap / 2]);
      from = Math.max(from, at + gap / 2);
    }
    if (wall.to * size > from) pieces.push([from, wall.to * size]);
    for (const [a, b] of pieces) {
      const fixed = wall.at * size;
      pen.el("line", {
        x1: x + (wall.upright ? fixed : a),
        y1: y + (wall.upright ? a : fixed),
        x2: x + (wall.upright ? fixed : b),
        y2: y + (wall.upright ? b : fixed),
        stroke: ink,
        "stroke-width": (wallW * size) / cell,
        "stroke-linecap": "round",
        class: "wall",
      });
    }
  }
  const outside = s.rooms.length;
  g.doors.forEach((d, k) => {
    const p = places[k]!;
    const cx = x + p.x * size;
    const cy = y + p.y * size;
    const scale = size / cell;
    if (d.closed) {
      const long = gap - 6;
      const thick = 8 * scale;
      pen.el("rect", {
        x: p.upright ? cx - thick / 2 : cx - long / 2,
        y: p.upright ? cy - long / 2 : cy - thick / 2,
        width: p.upright ? thick : long,
        height: p.upright ? long : thick,
        rx: 2,
        fill: colors.brown.fill,
        stroke: ink,
        "stroke-width": 1.5,
        class: "closed",
      });
    }
    if (d.b !== outside) return;
    const [dx, dy] = away[s.doors![k]!.side!];
    const from = 5 * scale;
    const to = (pad - 3) * scale;
    const head = 5 * scale;
    pen.add('<g class="exit">');
    pen.el("line", {
      x1: cx + dx * from,
      y1: cy + dy * from,
      x2: cx + dx * to,
      y2: cy + dy * to,
      stroke: colors.gray.dark,
      "stroke-width": 2.5,
      "stroke-linecap": "round",
    });
    pen.el("path", {
      d: `M${n(cx + dx * to + dy * head - dx * head)} ${n(cy + dy * to + dx * head - dy * head)}L${n(cx + dx * to)} ${n(cy + dy * to)}L${n(cx + dx * to - dy * head - dx * head)} ${n(cy + dy * to - dx * head - dy * head)}`,
      fill: "none",
      stroke: colors.gray.dark,
      "stroke-width": 2.5,
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
    });
    pen.add("</g>");
  });
  s.rooms.forEach((room, i) => {
    const q = rects[i]!;
    const left = x + q.c * size;
    const top = y + q.r * size;
    pen.text(left + 8, top + 15, room.label, { size: goal ? 14 : 16, anchor: "start" });
    const piece = goal ? room.goal : room.piece;
    const cx = left + (q.w * size) / 2;
    const cy = top + (q.h * size) / 2 + (goal ? 4 : 5);
    if (piece !== undefined) drawPiece(pen, piece, cx, cy, size * 0.5);
    if (room.guard && !goal) drawGuard(pen, left + q.w * size - 18, top + q.h * size - 20);
  });
  pen.add("</g>");
}

/** The way out of each side, as a step in x and y. */
const away: Record<Side, [number, number]> = {
  north: [0, -1],
  east: [1, 0],
  south: [0, 1],
  west: [-1, 0],
};

/** How much room each plan keeps round it, for the arrows of the doors that lead out. */
const pad = 22;

type Layout = {
  x: number;
  y: number;
  goalX: number;
  goalY: number;
  beside: boolean;
  width: number;
  height: number;
};

function layoutOf(s: RoomsScene): Layout {
  const { cols, rows } = gridOf(s);
  const goal = hasGoal(s);
  const x = margin + pad;
  const y = margin + (goal ? titleH : 0) + pad;
  const mainW = cols * cell;
  const mainH = rows * cell;
  const alone = { x, y, goalX: 0, goalY: 0, beside: false };
  if (!goal) return { ...alone, width: x + mainW + pad + margin, height: y + mainH + pad + margin };
  const goalX = x + mainW + 2 * pad + gapBetween;
  const besideW = goalX + cols * goalCell + pad + margin;
  if (besideW <= widest)
    return {
      ...alone,
      goalX,
      goalY: y,
      beside: true,
      width: besideW,
      height: y + mainH + pad + margin,
    };
  const goalY = y + mainH + 2 * pad + titleH;
  return {
    ...alone,
    goalX: x,
    goalY,
    width: x + mainW + pad + margin,
    height: goalY + rows * goalCell + pad + margin,
  };
}

function drawRooms(pen: Pen, s: RoomsScene): { width: number; height: number } {
  const lay = layoutOf(s);
  if (hasGoal(s)) {
    const title = { size: 16, anchor: "start", fill: colors.gray.dark } as const;
    pen.text(lay.x, margin + titleH / 2, "now", title);
    pen.text(lay.goalX, lay.goalY - pad - titleH / 2 + 4, "goal", title);
  }
  drawPlan(pen, s, lay.x, lay.y, cell, false);
  if (hasGoal(s)) drawPlan(pen, s, lay.goalX, lay.goalY, goalCell, true);
  return { width: lay.width, height: lay.height };
}

// --- the words ---------------------------------------------------------------------------------

function span(from: number, count: number, what: string): string {
  return count === 1 ? `${what} ${from + 1}` : `${what}s ${from + 1} to ${from + count}`;
}

function placeWords(q: Rect): string {
  if (q.w === 1 && q.h === 1) return `the square in row ${q.r + 1}, column ${q.c + 1}`;
  return `${span(q.r, q.h, "row")}, ${span(q.c, q.w, "column")}`;
}

function pieceWords(piece: Piece): string {
  return typeof piece === "string" ? article(objects[piece]!.word) : `a counter numbered ${piece}`;
}

const counted = ["one", "two", "three", "four", "five", "six"];

/** doorWords says the doors, the open ones first, those between rooms before those that lead out. */
function doorWords(s: RoomsScene): string {
  const g = graphOf(s);
  const outside = s.rooms.length;
  const groups = new Map<
    string,
    { a: number; b: number; closed: boolean; side?: Side; count: number }
  >();
  g.doors.forEach((d, k) => {
    const side = s.doors![k]!.side;
    const key = `${d.a},${d.b},${side ?? ""},${d.closed}`;
    const was = groups.get(key);
    groups.set(key, { ...d, ...(side ? { side } : {}), count: (was?.count ?? 0) + 1 });
  });
  const all = [...groups.values()];
  const where = (d: (typeof all)[number]) =>
    d.b === outside
      ? `out of ${s.rooms[d.a]!.label} through its ${d.side} wall`
      : `${s.rooms[d.a]!.label} and ${s.rooms[d.b]!.label}`;
  const sentence = (closed: boolean, out: boolean) => {
    const mine = all.filter(
      (d) => d.count === 1 && d.closed === closed && (d.b === outside) === out,
    );
    if (mine.length === 0) return "";
    const one = mine.length === 1;
    const what = closed
      ? one
        ? "A closed door"
        : "Closed doors"
      : one
        ? "An open door"
        : "Open doors";
    const verb = out ? (one ? "leads" : "lead") : one ? "joins" : "join";
    return ` ${what} ${verb} ${listOf(mine.map((d) => where(d)))}.`;
  };
  const many = all
    .filter((d) => d.count > 1)
    .map(
      (d) =>
        ` ${capital(counted[d.count - 1]!)} ${d.closed ? "closed" : "open"} doors ${d.b === outside ? "lead" : "join"} ${where(d)}.`,
    );
  const words = [
    sentence(false, false),
    sentence(false, true),
    sentence(true, false),
    sentence(true, true),
    ...many,
  ];
  return words.join("") || " No doors are drawn.";
}

/** placesWords says where the rooms stand: by rows when each is one square and each row fills from the left. */
function placesWords(s: RoomsScene): string {
  const rects = s.rooms.map((room) => rectOf(room));
  const { rows } = gridOf(s);
  const byRow = Array.from({ length: rows }, (_, r) =>
    s.rooms.filter((_, i) => rects[i]!.r === r).sort((a, b) => a.at[0] - b.at[0]),
  );
  const rowsOnly =
    rects.every((q) => q.w === 1 && q.h === 1) &&
    byRow.every((row) => row.every((room, c) => room.at[0] === c));
  if (!rowsOnly)
    return ` ${s.rooms.map((room, i) => `Room ${room.label} takes ${placeWords(rects[i]!)}`).join(". ")}.`;
  const each = byRow.map((row, r) => `row ${r + 1} holds ${listOf(row.map((room) => room.label))}`);
  return ` Each room is one square; from left to right, ${each.join(", and ")}.`;
}

function describeRooms(s: RoomsScene): string {
  const { cols, rows } = gridOf(s);
  const count = s.rooms.length;
  const head = `A floor plan of ${count === 1 ? "one room" : `${count} rooms`} on a grid of ${cols} by ${rows} squares, ${count === 1 ? "labelled" : "each labelled"} in its top left corner.`;
  const places = placesWords(s);
  const hasPieces = s.rooms.some((room) => room.piece !== undefined);
  const pieces = hasPieces
    ? ` A piece may slide through an open door into an empty room. Now ${listOf(
        s.rooms.map((room) =>
          room.piece === undefined
            ? `${room.label} is empty`
            : `${room.label} holds ${pieceWords(room.piece)}`,
        ),
      )}.`
    : "";
  const goal = hasGoal(s)
    ? ` The goal, drawn ${layoutOf(s).beside ? "beside" : "below"}: ${listOf(
        s.rooms.map((room) =>
          room.goal === undefined
            ? `${room.label} empty`
            : `${room.label} with ${pieceWords(room.goal)}`,
        ),
      )}.`
    : "";
  const guarded = s.rooms.filter((room) => room.guard);
  const guards =
    guarded.length === 0
      ? ""
      : ` A guard stands in ${listOf(guarded.map((room) => room.label))}; a guard watches the room it stands in and every room joined to it by an open door.`;
  return `${head}${places}${doorWords(s)}${pieces}${goal}${guards}`;
}

export const rooms: Kind = {
  kind: "rooms",
  members: ["kind", "rooms", "doors"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    const before = problems.length;
    checkRooms(scene, problems);
    if (problems.length > before) return;
    const s = scene as unknown as RoomsScene;
    checkOverlaps(s, problems);
    if (problems.length > before) return;
    checkPieces(s, problems);
    checkDoors(s, problems);
  },
  draw(scene: Obj, pen: Pen) {
    return drawRooms(pen, scene as unknown as RoomsScene);
  },
  describe(scene: Obj) {
    return describeRooms(scene as unknown as RoomsScene);
  },
};
