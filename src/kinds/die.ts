import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, nameOf, type Tongue } from "../lang.ts";
import { type Pen, textWidth } from "../pen.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems, text } from "../read.ts";
import { plural } from "../ru.ts";
import { colors, ink, outline } from "../style.ts";
import { n, type P, poly } from "../svg.ts";
import { box, cornersOf, type Face, onFace, projector } from "./cubes.ts";

/**
 * Die: one to six dice in a row, each seen from above, the front and the
 * right, its three faces showing their pips, or one face of a die laid flat.
 * A "?" stands where the question asks. A die has each of 1 to 6 once, so the
 * three faces of a view show three different values. With standard, every
 * die is a standard one, as a die in the hand is: opposite faces add up to 7,
 * so no two faces that add up to 7 show together, and 1, 2 and 3 run
 * anticlockwise round the corner they share, seen from outside, so no view is
 * a die's mirror image. With same, the views are all of one and the same die,
 * and the check proves that one die can show them all.
 * The pips of 2, 3 and 6 lie one way or the other: a face turned 90 is the
 * same face a quarter turn clockwise, so a die can be drawn as it lies.
 *
 * With track, one die in view, standard and with no "?" and no label, stands
 * on the first of a row of white squares on the table, each as large as its
 * face, and rolls over its edges along them: a list of 1 to 8 ways, "right",
 * "left", "front" — toward the reader — and "back", each to the next square,
 * with a small arrow from each square to the next. The die is drawn at the
 * start alone. No square comes twice, and none is the one behind and to the
 * left of the first, which the die hides whole.
 */
export type Value = number | "?";
export type Turn = (typeof turnings)[number];
export type View = {
  top: Value;
  front: Value;
  right: Value;
  label?: string;
  turns?: Partial<Record<(typeof shown)[number], Turn>>;
};
export type Flat = { face: Value; label?: string; turn?: Turn };
export type Die = View | Flat;
/** The ways a die rolls along its track, "front" toward the reader. */
export const ways = ["right", "left", "front", "back"] as const;
export type Way = (typeof ways)[number];
export type DieScene = {
  kind: "die";
  dice: Die[];
  track?: Way[];
  standard?: boolean;
  same?: boolean;
  arrows?: boolean;
};

const shown = ["top", "front", "right"] as const;
export const turnings = [0, 90] as const;
/** The values whose pips look different turned a quarter turn. */
const turnable = [2, 3, 6];
const biggest = 62;
const room = 640 - 2 * margin;
const across = Math.cos(Math.PI / 6);
const spot = 6.2;

/** pips are the places of the pips of each value on a box × box face. */
export const pips: Record<number, [number, number][]> = {
  1: [[32, 32]],
  2: [
    [17, 17],
    [47, 47],
  ],
  3: [
    [17, 17],
    [32, 32],
    [47, 47],
  ],
  4: [
    [17, 17],
    [47, 17],
    [17, 47],
    [47, 47],
  ],
  5: [
    [17, 17],
    [47, 17],
    [32, 32],
    [17, 47],
    [47, 47],
  ],
  6: [
    [17, 15],
    [47, 15],
    [17, 32],
    [47, 32],
    [17, 49],
    [47, 49],
  ],
};

function isView(die: Die): die is View {
  return "top" in die;
}

function checkValue(value: unknown, path: string, problems: Problems): void {
  if (value === "?") return;
  if (typeof value !== "number") {
    problems.push(`${path}: must be a number of pips from 1 to 6, or "?"`);
    return;
  }
  int(value, path, problems, 1, 6);
}

// The faces of a die by where they face: up, down, north (back), south
// (front), east (right), west (left), each with its outward direction.
const sides = ["U", "D", "N", "S", "E", "W"] as const;
type Side = (typeof sides)[number];
const normal: Record<Side, [number, number, number]> = {
  U: [0, 0, 1],
  D: [0, 0, -1],
  N: [0, -1, 0],
  S: [0, 1, 0],
  E: [1, 0, 0],
  W: [-1, 0, 0],
};

function det(a: number[], b: number[], c: number[]): number {
  return (
    a[0]! * (b[1]! * c[2]! - b[2]! * c[1]!) -
    a[1]! * (b[0]! * c[2]! - b[2]! * c[0]!) +
    a[2]! * (b[0]! * c[1]! - b[1]! * c[0]!)
  );
}

/**
 * The eight corners of a die, each as its three faces in the turn a view
 * shows them: top, then right, then front, clockwise seen from outside.
 */
const corners: Side[][] = (["U", "D"] as const).flatMap((a) =>
  (["N", "S"] as const).flatMap((b) =>
    (["E", "W"] as const).map((c) => {
      const three: Side[] = [a, c, b];
      return det(normal[a], normal[c], normal[b]) > 0 ? three : [a, b, c];
    }),
  ),
);

type Labelling = Record<Side, number>;

/**
 * real tells whether a view of three faces no two of which are opposite shows a standard die or its
 * mirror image: with 1, 2 and 3 round one corner the other faces follow, and swapping a face for the
 * one opposite, or two faces for each other, turns the one into the other.
 */
export function real(top: number, front: number, right: number): boolean {
  const seen = [top, front, right];
  const low = seen.map((v) => Math.min(v, 7 - v));
  let odd = seen.filter((v) => v > 3).length;
  low.forEach((a, i) => {
    odd += low.slice(i + 1).filter((b) => b < a).length;
  });
  return odd % 2 === 0;
}

function labellings(): Labelling[] {
  const out: Labelling[] = [];
  const walk = (left: number[], got: number[]) => {
    if (left.length === 0) {
      out.push(Object.fromEntries(sides.map((s, i) => [s, got[i]!])) as Labelling);
      return;
    }
    left.forEach((v, i) => {
      walk([...left.slice(0, i), ...left.slice(i + 1)], [...got, v]);
    });
  };
  walk([1, 2, 3, 4, 5, 6], []);
  return out;
}

/** shows tells whether a die labelled so can be turned to show a view. */
function shows(l: Labelling, view: View): boolean {
  const want = [view.top, view.right, view.front];
  return corners.some((corner) =>
    [0, 1, 2].some((turn) => want.every((w, k) => w === "?" || w === l[corner[(k + turn) % 3]!])),
  );
}

/** drawFlat draws one face of a die, flat, its top left at x, y, size across. */
function drawFlat(pen: Pen, value: Value, turn: Turn, x: number, y: number, size: number): void {
  pen.el("rect", {
    x,
    y,
    width: size,
    height: size,
    rx: size * 0.17,
    fill: "#ffffff",
    stroke: ink,
    "stroke-width": outline,
  });
  const sub = pen.sub();
  facePrint(sub, value, turn);
  const k = size / box;
  pen.add(`<g transform="translate(${n(x)} ${n(y)}) scale(${k.toFixed(4)})">${sub.markup()}</g>`);
}

/** facePrint draws the pips of a value, or a "?", on a box × box face, turned 90 a quarter turn clockwise. */
export function facePrint(pen: Pen, value: Value, turn: Turn = 0): void {
  if (value === "?") {
    pen.text(box / 2, box / 2, "?", { size: 40 });
    return;
  }
  for (const [x, y] of pips[value]!) {
    const [cx, cy] = turn === 90 ? [box - y, x] : [x, y];
    pen.el("circle", { cx, cy, r: spot, fill: ink });
  }
}

/** rounded is the outline of a polygon whose corners are rounded r pixels back. */
function rounded(points: readonly P[], r: number): string {
  const at = (p: P) => `${n(p.x)} ${n(p.y)}`;
  let d = "";
  points.forEach((p, i) => {
    const prev = points[(i + points.length - 1) % points.length]!;
    const next = points[(i + 1) % points.length]!;
    const cut = (q: P) => {
      const len = Math.hypot(q.x - p.x, q.y - p.y);
      const k = Math.min(0.45, r / len);
      return { x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k };
    };
    d += `${i === 0 ? "M" : "L"}${at(cut(prev))}Q${at(p)} ${at(cut(next))}`;
  });
  return `${d}Z`;
}

const faceFill: Record<Face, string> = {
  top: "#ffffff",
  front: "#eef1f6",
  right: colors.white.dark,
};

/** drawView draws a die seen from above, the front and the right, edge s, its top left at x, y. */
function drawView(pen: Pen, view: View, x: number, y: number, s: number): void {
  const at = projector(s, x + across * s, y + s);
  const outer = [at(0, 0, 1), at(1, 0, 1), at(1, 0, 0), at(1, 1, 0), at(0, 1, 0), at(0, 1, 1)];
  pen.el("path", {
    d: rounded(outer, s * 0.2),
    fill: faceFill.right,
    stroke: ink,
    "stroke-width": outline,
    "stroke-linejoin": "round",
  });
  for (const face of shown) {
    const corners_ = cornersOf({ x: 0, y: 0, z: 0 }, face, at);
    // the face sits a little inside the die's edges, its corners rounded,
    // so the die reads as a rounded one
    const mid = {
      x: corners_.reduce((sum, p) => sum + p.x, 0) / 4,
      y: corners_.reduce((sum, p) => sum + p.y, 0) / 4,
    };
    const inner = corners_.map((p) => ({
      x: mid.x + (p.x - mid.x) * 0.9,
      y: mid.y + (p.y - mid.y) * 0.9,
    }));
    pen.el("path", {
      d: rounded(inner, s * 0.16),
      fill: faceFill[face],
      stroke: ink,
      "stroke-width": outline * 0.6,
      "stroke-linejoin": "round",
    });
    const sub = pen.sub();
    facePrint(sub, view[face], view.turns?.[face]);
    pen.add(`<g transform="${onFace(corners_)}">${sub.markup()}</g>`);
  }
}

function sizeOf(dice: readonly Die[], arrows: boolean): number {
  const gap = arrows ? 52 : 26;
  const units = dice.reduce((sum, d) => sum + (isView(d) ? 2 * across : 1.15), 0);
  return Math.min(biggest, (room - gap * (dice.length - 1)) / units);
}

// The track.

const steps: Record<Way, [number, number]> = {
  right: [1, 0],
  left: [-1, 0],
  front: [0, 1],
  back: [0, -1],
};

/** squaresOf lists the squares of a track, the die's own first, by their place: x to the right, y to the front. */
function squaresOf(track: readonly Way[]): [number, number][] {
  const out: [number, number][] = [[0, 0]];
  for (const way of track) {
    const [x, y] = out.at(-1)!;
    out.push([x + steps[way][0], y + steps[way][1]]);
  }
  return out;
}

/** checkTrack holds a track to one standard die in view, and to squares that each come once, in sight. */
function checkTrack(scene: Obj, dice: readonly unknown[], problems: Problems): void {
  const before = problems.length;
  const track = list(scene.track, "track", problems, 1, 8).map((way, i) =>
    oneOf(way, ways, `track[${i}]`, problems),
  );
  if (scene.standard !== true)
    problems.push("standard: a die that rolls shows faces out of sight; make it standard");
  for (const flag of ["same", "arrows"])
    if (scene[flag] !== undefined)
      problems.push(`${flag}: is for dice in a row, and one die rolls along a track; leave it out`);
  const [d] = dice;
  if (dice.length > 1) problems.push("dice: one die rolls along a track; give one alone");
  if (isObj(d)) {
    if ("face" in d) problems.push("dice[0]: is a face laid flat; a die in view rolls");
    for (const f of shown)
      if (d[f] === "?") problems.push(`dice[0].${f}: a die that rolls shows its dots, never "?"`);
    if (d.label !== undefined)
      problems.push("dice[0].label: would lie over the track; leave it out");
  }
  if (problems.length > before) return;
  const seen = new Set<string>();
  squaresOf(track).forEach(([x, y], i) => {
    const key = `${x},${y}`;
    if (seen.has(key))
      problems.push(`track[${i - 1}]: comes back to a square the die stood on already`);
    seen.add(key);
    if (x === -1 && y === -1)
      problems.push(
        `track[${i - 1}]: comes to the square behind and to the left of the first, which the die hides`,
      );
  });
}

/** How long and how wide an arrow of a track is, in squares, and its head. */
const arrowSize = { half: 0.2, body: 0.028, head: 0.17, wide: 0.1 };

/**
 * arrowOf is the middle of the arrow to a square of the track, i from 1: on the side the two
 * squares share, but the first, which the die stands before, wholly on the next square, where the
 * die does not hide it: the squares behind and to the left show half, and there the arrow keeps
 * clear of the one that follows.
 */
function arrowOf(track: readonly Way[], squares: readonly [number, number][], i: number): P {
  const [x, y] = squares[i]!;
  const [dx, dy] = steps[track[i - 1]!];
  if (i > 1) return { x: x + 0.5 - dx / 2, y: y + 0.5 - dy / 2 };
  if (dx + dy > 0) return { x: 0.5 + 0.78 * dx, y: 0.5 + 0.78 * dy };
  const next = track[1];
  // The half in sight lies off the diagonal of the square: along and side add up to a fixed sum.
  const along = next === undefined ? 0.615 : next === track[0] ? 0.495 : 0.735;
  const side = 1.23 - along;
  return dx < 0 ? { x: -along, y: side } : { x: side, y: -along };
}

/** drawTrack draws the squares of a track on the table, and the die on the first. */
function drawTrack(
  pen: Pen,
  view: View,
  track: readonly Way[],
  s: number,
): { width: number; height: number } {
  const squares = squaresOf(track);
  const flat = projector(1, 0, 0);
  const corners_ = squares.flatMap(([x, y]) => cornersOf({ x, y, z: -1 }, "top", flat));
  // The die reaches a square's half width to each side of its nearest corner and one edge up.
  const [x0, x1] = [-across, across].map((v, k) =>
    (k === 0 ? Math.min : Math.max)(v, ...corners_.map((p) => p.x)),
  ) as [number, number];
  const y0 = Math.min(-1, ...corners_.map((p) => p.y));
  const y1 = Math.max(...corners_.map((p) => p.y));
  const [ox, oy] = [margin - x0 * s, margin - y0 * s];
  const at = projector(s, ox, oy);
  for (const [x, y] of squares)
    pen.el("path", {
      class: "square",
      d: poly(cornersOf({ x, y, z: -1 }, "top", at)),
      fill: "#ffffff",
      stroke: ink,
      "stroke-width": outline * 0.8,
      "stroke-linejoin": "round",
    });
  drawView(pen, view, ox - across * s, oy - s, s);
  const { half, body, head, wide } = arrowSize;
  track.forEach((way, k) => {
    const c = arrowOf(track, squares, k + 1);
    const [dx, dy] = steps[way];
    const mid = at(c.x, c.y, 0);
    // One step along the table, as the picture shows it, and the same turned square on it: an
    // arrow laid flat would have a crooked head.
    const [ux, uy] = [(dx - dy) * across * s, ((dx + dy) * s) / 2];
    const to = (along: number, side: number) => ({
      x: mid.x + ux * along - uy * side,
      y: mid.y + uy * along + ux * side,
    });
    pen.el("path", {
      class: "roll",
      d: poly([
        to(-half, -body),
        to(half - head, -body),
        to(half - head, -wide),
        to(half, 0),
        to(half - head, wide),
        to(half - head, body),
        to(-half, body),
      ]),
      fill: ink,
      stroke: ink,
      "stroke-width": 1,
      "stroke-linejoin": "round",
    });
  });
  return { width: (x1 - x0) * s + 2 * margin, height: (y1 - y0) * s + 2 * margin };
}

function checkTurn(turn: unknown, value: unknown, path: string, problems: Problems): void {
  if (!(turnings as readonly unknown[]).includes(turn))
    problems.push(`${path}: must be 0 or 90, a quarter turn clockwise`);
  else if (!turnable.includes(value as number))
    problems.push(
      value === "?"
        ? `${path}: a question mark has no pips to turn`
        : `${path}: only the pips of 2, 3 and 6 lie one way or another; ${value === 1 ? "1 pip looks" : `${String(value)} pips look`} the same turned`,
    );
}

const say = (v: Value) => (v === "?" ? "a question mark" : `${v} dot${v === 1 ? "" : "s"}`);

// Where the pips of 2, 3 and 6 lie, on a face seen square on and on the top
// of a die, whose corner nearest the eye is its front-right one.
const lie: Record<"flat" | "top", Record<Turn, { line: string; rows: string }>> = {
  flat: {
    0: {
      line: "from the top-left corner to the bottom-right corner",
      rows: "in two columns of three",
    },
    90: {
      line: "from the top-right corner to the bottom-left corner",
      rows: "in two rows of three",
    },
  },
  top: {
    0: {
      line: "from the back-left corner to the front-right corner",
      rows: "in two lines of three from back to front",
    },
    90: {
      line: "from the back-right corner to the front-left corner",
      rows: "in two lines of three from left to right",
    },
  },
};

/** lies says how the pips of a face lie, when the scene gives their turn: ", in two rows of three". */
function lies(v: Value, turn: Turn | undefined, on: "flat" | "top"): string {
  if (turn === undefined) return "";
  const how = lie[on][turn];
  return `, ${v === 6 ? how.rows : `in a line ${how.line}`}`;
}

/** sayView says the three faces of a view, each with how its pips lie when it is turned. */
function sayView(d: View): string {
  if (d.turns === undefined)
    return `${say(d.top)} on top, ${say(d.front)} on the front and ${say(d.right)} on the right`;
  const t = d.turns;
  return `${say(d.top)} on top${lies(d.top, t.top, "top")}; ${say(d.front)} on the front${lies(d.front, t.front, "flat")}; and ${say(d.right)} on the right${lies(d.right, t.right, "flat")}`;
}

const sayRu = (v: Value) =>
  v === "?" ? "знак вопроса" : `${v} ${plural(v, "точка", "точки", "точек")}`;

const lieRu: Record<"flat" | "top", Record<Turn, { line: string; rows: string }>> = {
  flat: {
    0: { line: "из левого верхнего угла в правый нижний", rows: "в 2 столбца по 3" },
    90: { line: "из правого верхнего угла в левый нижний", rows: "в 2 ряда по 3" },
  },
  top: {
    0: {
      line: "из левого дальнего угла в правый ближний",
      rows: "в 2 линии по 3, от дальнего края к ближнему",
    },
    90: { line: "из правого дальнего угла в левый ближний", rows: "в 2 линии по 3, слева направо" },
  },
};

function liesRu(v: Value, turn: Turn | undefined, on: "flat" | "top"): string {
  if (turn === undefined) return "";
  const how = lieRu[on][turn];
  return `, ${v === 6 ? how.rows : `в линию ${how.line}`}`;
}

function sayViewRu(d: View): string {
  if (d.turns === undefined)
    return `сверху ${sayRu(d.top)}, спереди ${sayRu(d.front)}, справа ${sayRu(d.right)}`;
  const t = d.turns;
  return `сверху ${sayRu(d.top)}${liesRu(d.top, t.top, "top")}; спереди ${sayRu(d.front)}${liesRu(d.front, t.front, "flat")}; справа ${sayRu(d.right)}${liesRu(d.right, t.right, "flat")}`;
}

/**
 * headRu names a die in Russian: by its label when it holds words, a name or a caption, alone in
 * the nominative — «Аби», «Сзади» —; else by its letter or its place — «Кубик A», «Кубик 2».
 */
function headRu(d: Die, i: number, tongue: Tongue): string {
  if (d.label === undefined) return `Кубик ${i + 1}`;
  const label = tongue.own(d.label);
  if (nameOf(d.label) || /\p{L}{2}/u.test(label))
    return `${label[0]!.toUpperCase()}${label.slice(1)}`;
  return `Кубик ${label}`;
}

const waysRu: Record<Way, string> = {
  right: "вправо",
  left: "влево",
  front: "к нам",
  back: "от нас",
};

function describeRu(typed: DieScene, tongue: Tongue): string {
  const one = (d: Die) =>
    isView(d)
      ? sayViewRu(d)
      : `одна грань отдельно, на ней ${sayRu(d.face)}${liesRu(d.face, d.turn, "flat")}`;
  const k = typed.dice.length;
  const notes = [
    typed.standard
      ? `${k === 1 ? "Кубик обычный" : "Все кубики обычные"}: на противоположных гранях вместе 7 точек.`
      : "",
    typed.same && k > 1 ? "На всех картинках один и тот же кубик." : "",
    typed.track
      ? `Кубик перекатывается через рёбра с клетки на клетку: ${typed.track.map((w) => waysRu[w]).join(", ")}.`
      : "",
  ].filter(Boolean);
  const tail = notes.length ? ` ${notes.join(" ")}` : "";
  if (k === 1) return `Кубик: ${one(typed.dice[0]!)}.${tail}`;
  return `${k} ${plural(k, "кубик", "кубика", "кубиков")} в ряд${typed.arrows ? ", от каждого стрелка к следующему" : ""}. ${typed.dice
    .map((d, i) => `${headRu(d, i, tongue)}: ${one(d)}.`)
    .join(" ")}${tail}`;
}

export const die: Kind = {
  kind: "die",
  members: ["kind", "dice", "track", "standard", "same", "arrows"],
  languages: ["en", "ru"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    for (const flag of ["standard", "same", "arrows"])
      if (scene[flag] !== undefined && typeof scene[flag] !== "boolean")
        problems.push(`${flag}: must be true or false`);
    const dice = list(scene.dice, "dice", problems, 1, 6);
    dice.forEach((d, i) => {
      const path = `dice[${i}]`;
      if (!isObj(d)) {
        problems.push(`${path}: must be a die: top, front and right, or one face`);
        return;
      }
      if (d.label !== undefined) text(d.label, `${path}.label`, problems, 10);
      if ("face" in d) {
        only(d, ["face", "label", "turn"], path, problems);
        checkValue(d.face, `${path}.face`, problems);
        if (d.turn !== undefined) checkTurn(d.turn, d.face, `${path}.turn`, problems);
        return;
      }
      only(d, ["top", "front", "right", "label", "turns"], path, problems);
      for (const f of shown) checkValue(d[f], `${path}.${f}`, problems);
      if (d.turns === undefined) return;
      if (!isObj(d.turns)) {
        problems.push(`${path}.turns: must give a turn, 0 or 90, for any of top, front and right`);
        return;
      }
      only(d.turns, shown, `${path}.turns`, problems);
      for (const f of shown)
        if (d.turns[f] !== undefined) checkTurn(d.turns[f], d[f], `${path}.turns.${f}`, problems);
    });
    if (scene.track !== undefined) checkTrack(scene, dice, problems);
    if (problems.length > 0) return;
    const typed = scene as unknown as DieScene;
    const views = typed.dice.map((d, i) => ({ d, i })).filter((v) => isView(v.d)) as {
      d: View;
      i: number;
    }[];
    for (const { d, i } of views) {
      const before = problems.length;
      shown.forEach((f, k) => {
        for (const g of shown.slice(0, k)) {
          const [a, b] = [d[g], d[f]];
          if (a === "?" || b === "?") continue;
          if (a === b)
            problems.push(
              `dice[${i}].${f}: ${b} shows on the ${g} too; a die has each of 1 to 6 once`,
            );
          else if (typed.standard && a + b === 7)
            problems.push(
              `dice[${i}].${f}: ${a} and ${b} are opposite faces of a standard die, they never show together`,
            );
        }
      });
      const faces = [d.top, d.front, d.right].filter((v): v is number => v !== "?");
      if (typed.standard && faces.length === 3 && problems.length === before) {
        const [top, front, right] = faces as [number, number, number];
        if (!real(top, front, right))
          problems.push(
            `dice[${i}]: the mirror image of a standard die, whose 1, 2 and 3 run anticlockwise round their corner; swap front and right`,
          );
      }
    }
    // There is one standard die, up to turning it, and each of its views has passed.
    if (problems.length > 0 || !typed.same || typed.standard) return;
    let left = labellings();
    for (const { d, i } of views) {
      left = left.filter((l) => shows(l, d));
      if (left.length === 0) {
        problems.push(
          `dice[${i}]: no one die shows this view and the views before it; with same, every view is of one die`,
        );
        return;
      }
    }
  },
  draw(scene: Obj, pen: Pen) {
    const typed = scene as unknown as DieScene;
    const arrows = typed.arrows === true;
    const gap = arrows ? 52 : 26;
    const s = sizeOf(typed.dice, arrows);
    const high = 2 * s;
    if (typed.track) return drawTrack(pen, typed.dice[0] as View, typed.track, s);
    const labelled = typed.dice.some((d) => d.label);
    let x = margin;
    typed.dice.forEach((d, i) => {
      const w = isView(d) ? 2 * across * s : 1.15 * s;
      const label = d.label === undefined ? undefined : pen.tongue.own(d.label);
      const bw = Math.max(w, label ? textWidth(label, 18) : 0);
      const left = x + (bw - w) / 2;
      if (isView(d)) drawView(pen, d, left, margin, s);
      else drawFlat(pen, d.face, d.turn ?? 0, left, margin + (high - w) / 2, w);
      if (label) pen.text(x + bw / 2, margin + high + 22, label, { size: 18 });
      x += bw;
      if (arrows && i < typed.dice.length - 1) {
        const y = margin + high / 2;
        const [a, b] = [x + 10, x + gap - 10];
        pen.el("path", {
          d: `M${n(a)} ${n(y)}H${n(b - 6)}`,
          stroke: ink,
          "stroke-width": 3,
          "stroke-linecap": "round",
        });
        pen.el("path", {
          d: `M${n(b - 9)} ${n(y - 7)}L${n(b)} ${n(y)}L${n(b - 9)} ${n(y + 7)}Z`,
          fill: ink,
          stroke: ink,
          "stroke-width": 2,
          "stroke-linejoin": "round",
        });
      }
      x += gap;
    });
    return { width: x - gap + margin, height: margin + high + (labelled ? 38 : 0) + margin };
  },
  describe(scene: Obj, tongue: Tongue = english) {
    const typed = scene as unknown as DieScene;
    if (tongue.lang === "ru") return describeRu(typed, tongue);
    const one = (d: Die) =>
      isView(d) ? sayView(d) : `one face, flat, with ${say(d.face)}${lies(d.face, d.turn, "flat")}`;
    const notes = [
      typed.standard ? "Every die is a standard die: opposite faces add up to 7." : "",
      typed.same && typed.dice.length > 1 ? "All the pictures show one and the same die." : "",
      typed.track
        ? `The die rolls over its edges from square to square: ${typed.track.map((w) => `to the ${w}`).join(", ")}.`
        : "",
    ].filter(Boolean);
    const tail = notes.length ? ` ${notes.join(" ")}` : "";
    if (typed.dice.length === 1) return `A die showing ${one(typed.dice[0]!)}.${tail}`;
    return `${typed.dice.length} dice in a row${typed.arrows ? ", an arrow from each to the next" : ""}. ${typed.dice
      .map((d, i) => `Die ${d.label ?? i + 1}: ${one(d)}.`)
      .join(" ")}${tail}`;
  },
};
