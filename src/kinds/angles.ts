import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, type Lang, type Tongue } from "../lang.ts";
import { numbersIn } from "../numbers.ts";
import type { Pen } from "../pen.ts";
import { int, isObj, list, type Obj, only, type Problems, text } from "../read.ts";
import {
  coloured,
  counted as countedRu,
  listRu,
  measuresRu,
  type Noun,
  noun,
  ofPlaceRu,
  ordinalRu,
} from "../ru.ts";
import { type ColorName, colors, faint, ground, ink, outline, textOn } from "../style.ts";
import { byCodeUnit, n, type P, poly } from "../svg.ts";
import { article, capital, listOf } from "../words.ts";
import {
  checkGrid,
  checkShown,
  sayGrid,
  sayGridRu,
  sayPlaces,
  sayPlacesRu,
} from "./angles-grid.ts";
import { checkLengths, checkScale, measure } from "./angles-lengths.ts";
import {
  type AngleMark,
  type AnglesScene,
  type At,
  angleOf,
  chase,
  checkAt,
  checkFigure,
  checkRef,
  degrees,
  type Figure,
  figureOf,
  type LengthMark,
  lettered,
  lettersOf,
  lineOf,
  meaningOf,
  type Ref,
  rayOf,
  wrap,
} from "./angles-parts.ts";
import { angleSize, arcFirst, arcStep, letterSize, rightSize, tickHalf } from "./plane.ts";
import {
  around,
  type Box,
  boxAt,
  boxToSegment,
  distance,
  label as drawLabel,
  gap,
  inside,
  labelSize,
  lerp,
  meet,
  ordinal,
  toBox,
  widest,
} from "./plane-parts.ts";

/**
 * Angles: a figure of straight lines through lettered points, and shapes, with the marks of a
 * geometry book — sizes of angles in degrees, a "?" where the question asks, a letter such as x,
 * right-angle marks, arcs that make angles equal, arrows that make lines parallel and ticks that
 * make segments equal. Points are [x, y], x to the right and y downward; a line runs straight
 * through the points it names, in order; a shape is a polygon of named corners, or a regular one
 * built on a side, going round clockwise, its other corners named or not. Every piece drawn along
 * one straight line is one line, and every point on it is on it.
 *
 * The picture is drawn roughly to size: a size is drawn within 10° of what it says, and so is the
 * angle the marks make of a "?" or of a letter. The check proves that the marks agree — the
 * angles at a point, on a line and in a triangle add up, parallel lines cross another at equal
 * angles, the angles at the base of a triangle with two sides equal are equal, the corners of a
 * regular shape are equal — and that they settle the angle asked and every letter. Where they do not
 * so far, they may by the lengths: across from two equal angles of a triangle stand two equal sides,
 * and the middle of the longest side of a right triangle is as far from the right angle as from the
 * ends.
 *
 * `lengths`, one to eight, say how long segments are, `{"of": ["A", "B"], "label": "4 m"}`: `of`
 * is two lettered points on one drawn line, `label` a whole number from 1 to 1000, all with the same
 * unit — mm, cm, dm, m, km — or none with any, or "?", once at most and in place of a "?" on an
 * angle. A label stands beside its segment; a segment with points between its ends gets a line of
 * its own beside it, from end to end, and one that `equal` names with a lettered point between its
 * ends has its ticks there, or is refused where the line has no room. The check refuses lengths that
 * contradict one another or the other marks, and draws them to scale: each within a tenth of one
 * measure. It does not ask that they settle the "?", for a statement may give the way round too.
 *
 * `grid`, `true`, puts the figure on squared paper, a square a unit: every point stands at whole
 * coordinates, 0 to 16 across and 0 to 12 down, counted from the left and the top edge of the paper,
 * which ends at the farthest point, or a square past it where no point stands on the edge it is
 * counted from. The points make the angles and the lengths, exactly: `right` and `equal` are held
 * to them, one arc and "?" mark an angle, from 7° up, and a label with a size, a letter, more arcs,
 * `parallel`, `lengths` and a regular shape other than a square are refused. There the scene needs
 * no line and no shape, and a point may stand on none. The words tell the ends of a marked angle by
 * their steps from its corner, and every other point, a corner too, by its squares from the left and
 * the top edge.
 */
export type { AngleMark, AnglesScene, At, LengthMark, Ref } from "./angles-parts.ts";

const tolerance = 10;
const mostMarks = 12;
const dotSize = 3.5;
/** How far, in pixels, arcs stop short of a ray that the arcs of another angle meet. */
const arcGap = 3.5;

// --- the check --------------------------------------------------------------------------------

function checkParallel(scene: Obj, fig: Figure, problems: Problems): void {
  if (scene.parallel === undefined) return;
  const seen = new Map<number, string>();
  list(scene.parallel, "parallel", problems, 1, 3).forEach((group, g) => {
    const refs = list(group, `parallel[${g}]`, problems, 2, 4);
    const lines: number[] = [];
    refs.forEach((r, k) => {
      const path = `parallel[${g}][${k}]`;
      const ref = checkRef(r, fig, path, problems);
      if (!ref) return;
      const l = lineOf(fig, ref[0], ref[1]);
      if (seen.has(l)) {
        problems.push(
          `${path}: lies on the line of ${seen.get(l)}; mark lines apart from each other`,
        );
        return;
      }
      seen.set(l, path);
      const first = lines[0];
      if (first !== undefined) {
        const off = Math.abs(wrap(2 * (fig.lines[first]!.dir - fig.lines[l]!.dir)) / 2);
        if (off > 2)
          problems.push(
            `${path}: is drawn ${degrees(off)}° off parallel to parallel[${g}][0]; draw parallel lines parallel`,
          );
      }
      lines.push(l);
    });
  });
}

function checkEqual(scene: Obj, fig: Figure, problems: Problems): void {
  if (scene.equal === undefined) return;
  const seen = new Map<string, string>();
  list(scene.equal, "equal", problems, 1, 3).forEach((group, g) => {
    const refs = list(group, `equal[${g}]`, problems, 2, 6);
    let first: number | undefined;
    refs.forEach((r, k) => {
      const path = `equal[${g}][${k}]`;
      const ref = checkRef(r, fig, path, problems);
      if (!ref) return;
      const key = [...ref].sort((a, b) => byCodeUnit(a, b)).join("");
      if (seen.has(key)) {
        problems.push(`${path}: ${ref.join("")} is marked in ${seen.get(key)} already`);
        return;
      }
      seen.set(key, path);
      const len = Math.hypot(
        fig.at.get(ref[0])!.x - fig.at.get(ref[1])!.x,
        fig.at.get(ref[0])!.y - fig.at.get(ref[1])!.y,
      );
      if (first === undefined) first = len;
      else if (Math.abs(len - first) > 0.04 * Math.max(len, first))
        problems.push(
          `${path}: is drawn ${degrees(len)} long and equal[${g}][0] ${degrees(first)}; draw segments marked equal equal`,
        );
    });
  });
}

/** sameAngle tells two marks of one angle: the same corner and the same two rays. */
function sameAngle(fig: Figure, p: At, q: At): boolean {
  if (p[1] !== q[1]) return false;
  const ray = (a: string) => {
    const l = lineOf(fig, p[1], a);
    return `${l}:${rayOf(fig, l, p[1], a)}`;
  };
  const one = [ray(p[0]), ray(p[2])].sort((a, b) => byCodeUnit(a, b)).join();
  const two = [ray(q[0]), ray(q[2])].sort((a, b) => byCodeUnit(a, b)).join();
  return one === two;
}

function checkMarks(scene: Obj, fig: Figure, problems: Problems): void {
  if (scene.angles === undefined) return;
  const marks = list(scene.angles, "angles", problems, 1, mostMarks);
  const placed: { at: At; path: string }[] = [];
  const arcs = new Map<number, { drawn: number; path: string }>();
  let asked: string | undefined;
  marks.forEach((m, i) => {
    const path = `angles[${i}]`;
    if (!isObj(m)) {
      problems.push(`${path}: must be a mark, as {"at": ["A", "O", "B"], "label": "40°"}`);
      return;
    }
    only(m, ["at", "label", "arcs", "right"], path, problems, "a mark of an angle");
    if (m.right !== undefined && m.right !== true) problems.push(`${path}.right: must be true`);
    if (m.right !== undefined && m.arcs !== undefined)
      problems.push(`${path}: a right angle has its square mark, not arcs`);
    if (m.arcs !== undefined) int(m.arcs, `${path}.arcs`, problems, 1, 3);
    const before = problems.length;
    const label = m.label === undefined ? undefined : text(m.label, `${path}.label`, problems, 7);
    const meaning = label === undefined || label === "" ? undefined : meaningOf(label);
    if (label !== undefined && label !== "" && !meaning)
      problems.push(
        `${path}.label: must be a size under 180°, as "40°"; "?"; or a letter, maybe times a digit and plus or minus some degrees, as "x", "2x" or "x+20°"`,
      );
    if (meaning && "ask" in meaning) {
      if (asked !== undefined) problems.push(`${path}.label: ${asked} asks already; ask one angle`);
      asked = path;
      if (m.right) problems.push(`${path}.label: a right angle shows its size; ask another`);
    }
    if (m.right && meaning && !("ask" in meaning))
      problems.push(`${path}.label: a right angle shows its size by its mark alone`);
    const at = checkAt(m.at, fig, `${path}.at`, problems);
    if (!at || problems.length > before) return;
    const same = placed.find((p) => sameAngle(fig, p.at, at));
    if (same) problems.push(`${path}.at: ${same.path} marks the same angle`);
    placed.push({ at, path });
    const { drawn } = angleOf(fig, at)!;
    if (m.right && Math.abs(drawn - 90) > 2)
      problems.push(`${path}.right: the angle is drawn ${degrees(drawn)}°, not a right angle`);
    if (meaning && "degrees" in meaning && Math.abs(meaning.degrees - drawn) > tolerance)
      problems.push(
        `${path}.label: says ${label}, but the angle is drawn ${degrees(drawn)}°; draw it within ${tolerance}°`,
      );
    const k = typeof m.arcs === "number" ? m.arcs : 1;
    if (k >= 2) {
      const other = arcs.get(k);
      if (other === undefined) arcs.set(k, { drawn, path });
      else if (Math.abs(other.drawn - drawn) > 4)
        problems.push(
          `${path}.arcs: angles with ${k} arcs are equal, but this one is drawn ${degrees(drawn)}° and ${other.path} ${degrees(other.drawn)}°`,
        );
    }
  });
}

/** checkChase holds the marks to one another, and to what they settle. */
function checkChase(s: AnglesScene, fig: Figure, problems: Problems): void {
  const plain = chase(s, fig);
  const { broken } = plain;
  let { system } = plain;
  if (broken) {
    const { fact } = broken;
    const made = system.value(fact.expr);
    if (
      fact.path.endsWith(".label") &&
      made !== undefined &&
      /°$/.test(fact.says) &&
      !/[a-z]/.test(fact.says)
    )
      problems.push(
        `${fact.path}: says ${fact.says}, but the other marks make the angle ${degrees(made)}°`,
      );
    else
      problems.push(
        `${fact.path}: ${fact.says}, which the marks before it contradict; mend the sizes`,
      );
    return;
  }
  const marks = s.angles ?? [];
  // What the chase of angles alone settles stands; the lengths are asked where it leaves something
  // open, or where the scene tells them.
  const open =
    lettersOf(s).some((l) => system.value({ c: new Map([[l, 1]]), base: 0 }) === undefined) ||
    marks.some((m) => m.label === "?" && system.value(angleOf(fig, m.at)!.expr) === undefined);
  if (open || s.lengths) {
    const all = measure(s, fig);
    if (all.broken) {
      problems.push(`${all.broken.path}: ${all.broken.says}; mend the marks`);
      return;
    }
    system = all.system;
    checkScale(s, fig, all, problems);
  }
  const solved = new Map<string, number>();
  for (const letter of lettersOf(s)) {
    const v = system.value({ c: new Map([[letter, 1]]), base: 0 });
    if (v === undefined)
      problems.push(`angles: the marks do not settle ${letter}; give another size or mark`);
    else solved.set(letter, v);
  }
  marks.forEach((m, i) => {
    const meaning = m.label === undefined ? undefined : meaningOf(m.label);
    if (!meaning || "degrees" in meaning) return;
    const angle = angleOf(fig, m.at)!;
    let made: number | undefined;
    if ("ask" in meaning) {
      made = system.value(angle.expr);
      if (made === undefined) {
        problems.push(
          `angles[${i}].label: the marks do not settle the angle asked; give another size or mark`,
        );
        return;
      }
    } else {
      const x = solved.get(meaning.letter);
      if (x === undefined) return;
      made = meaning.times * x + meaning.plus;
    }
    if (made <= 0.5 || made >= 179.5)
      problems.push(
        `angles[${i}].label: the marks make it ${degrees(made)}°, which no angle drawn is`,
      );
    else if (Math.abs(made - angle.drawn) > tolerance)
      problems.push(
        `angles[${i}]: the marks make it ${degrees(made)}°, but it is drawn ${degrees(angle.drawn)}°; draw it within ${tolerance}°`,
      );
  });
}

// --- the layout -------------------------------------------------------------------------------

type Placed = { text: string; at: P; size: number; fill: string };
type Layout = {
  px: Map<string, P>;
  /** The lines of the squared paper, with grid alone. */
  paper: [P, P][];
  /** The lines beside segments that carry their lengths. */
  measures: [P, P][];
  lines: [P, P][];
  shapes: { pts: P[]; color?: ColorName }[];
  arcs: string[];
  rights: string[];
  ticks: [P, P][];
  arrows: string[];
  dots: P[];
  labels: Placed[];
  problems: string[];
  box: Box;
};

const unitVector = (a: P, b: P): P => {
  const d = Math.hypot(b.x - a.x, b.y - a.y);
  return { x: (b.x - a.x) / d, y: (b.y - a.y) / d };
};

/** The way from a point along its line toward another, as a unit vector, and how far the line reaches. */
function rayIn(fig: Figure, toPx: (p: P) => P, o: string, a: string): { u: P; room: number } {
  const line = fig.lines[lineOf(fig, o, a)]!;
  const ahead = line.points.indexOf(a) > line.points.indexOf(o);
  const d = unitVector(line.from, line.to);
  const end = toPx(ahead ? line.to : line.from);
  const c = toPx(fig.at.get(o)!);
  return { u: ahead ? d : { x: -d.x, y: -d.y }, room: Math.hypot(end.x - c.x, end.y - c.y) };
}

/** spanOf is where an angle lies round its corner: from the way of one ray, clockwise, so far. */
function spanOf(fig: Figure, [a, o, b]: At): { from: number; size: number } {
  const ra = rayOf(fig, lineOf(fig, o, a), o, a);
  const rb = rayOf(fig, lineOf(fig, o, b), o, b);
  const d = wrap(rb - ra);
  return d >= 0 ? { from: ra, size: d } : { from: rb, size: -d };
}

/** The marks of a corner from the smallest angle, each before those that hold it. */
function bySize(fig: Figure, marks: readonly AngleMark[]): number[] {
  const spans = marks.map((m) => spanOf(fig, m.at));
  return marks.map((_, i) => i).sort((i, j) => spans[i]!.size - spans[j]!.size || i - j);
}

/**
 * radii sets where the first arc of each mark stands: further out at a corner with a narrow angle, and an
 * angle that shares some of its inside with another — around it, or across one of its rays —
 * past that one's arcs.
 */
function radii(fig: Figure, marks: readonly AngleMark[]): number[] {
  const spans = marks.map((m) => spanOf(fig, m.at));
  if (fig.paper) return paperRadii(fig, marks, spans);
  const share = (i: number, j: number) => {
    const p = spans[i]!;
    const q = spans[j]!;
    const shift = (((q.from - p.from) % 360) + 360) % 360;
    return shift < p.size - 0.5 || shift + q.size > 360.5;
  };
  const order = bySize(fig, marks);
  // A narrow angle gets its arcs further out, so that they stand apart from each other, and the
  // arcs of one corner start on one circle.
  const base = new Map<string, number>();
  marks.forEach((m, i) => {
    if (m.right) return;
    const r = Math.min(40, Math.max(arcFirst + 3, 10 / Math.sin((spans[i]!.size * Math.PI) / 360)));
    base.set(m.at[1], Math.max(base.get(m.at[1]) ?? 0, r));
  });
  const out = marks.map((m) => (m.right ? rightSize : base.get(m.at[1])!));
  order.forEach((i, k) => {
    if (marks[i]!.right) return;
    for (const j of order.slice(0, k)) {
      if (marks[j]!.at[1] !== marks[i]!.at[1] || !share(i, j)) continue;
      const reach = marks[j]!.right
        ? rightSize * Math.SQRT2
        : out[j]! + ((marks[j]!.arcs ?? 1) - 1) * arcStep;
      out[i] = Math.max(out[i]!, reach + 8);
    }
  });
  return out;
}

/**
 * paperRadii sets where the arc of each mark stands on squared paper: far enough out for the arc of a
 * narrow angle to be seen, but on both its rays, and past the arcs inside it.
 */
function paperRadii(
  fig: Figure,
  marks: readonly AngleMark[],
  spans: readonly { from: number; size: number }[],
): number[] {
  const out = marks.map((m, i) => {
    if (m.right) return rightSize;
    const room = Math.min(...[m.at[0], m.at[2]].map((p) => rayIn(fig, (q) => q, m.at[1], p).room));
    const seen = 7 / Math.sin((spans[i]!.size * Math.PI) / 360);
    return Math.max(arcFirst + 3, Math.min(0.7 * room * fig.unit, seen));
  });
  const order = bySize(fig, marks);
  order.forEach((i, k) => {
    for (const j of order.slice(0, k)) {
      if (marks[i]!.right || marks[j]!.at[1] !== marks[i]!.at[1]) continue;
      if (Math.abs(out[i]! - out[j]!) < 8 && !marks[j]!.right) out[i] = out[j]! + 8;
    }
  });
  return out;
}

/**
 * arcsOf draws the arcs of an angle from the way u to the way v, and the pieces that keep clear of
 * them; cut stops them short of a ray that another angle's arcs meet, so that the arcs of the two
 * keep apart.
 */
function arcsOf(
  o: P,
  u: P,
  v: P,
  first: number,
  count: number,
  cut: readonly [boolean, boolean] = [false, false],
): { d: string[]; bits: [P, P][] } {
  const sweep = u.x * v.y - u.y * v.x > 0 ? 1 : 0;
  const whole = Math.acos(Math.max(-1, Math.min(1, u.x * v.x + u.y * v.y)));
  const dir = sweep === 1 ? 1 : -1;
  const d: string[] = [];
  const bits: [P, P][] = [];
  for (let j = 0; j < count; j++) {
    const r = first + j * arcStep;
    const gap = Math.min(arcGap / r, whole / 6);
    const from = Math.atan2(u.y, u.x) + (cut[0] ? dir * gap : 0);
    const turn = whole - (cut[0] ? gap : 0) - (cut[1] ? gap : 0);
    const to = from + dir * turn;
    const a = { x: o.x + r * Math.cos(from), y: o.y + r * Math.sin(from) };
    const b = { x: o.x + r * Math.cos(to), y: o.y + r * Math.sin(to) };
    d.push(`M${n(a.x)} ${n(a.y)}A${n(r)} ${n(r)} 0 0 ${sweep} ${n(b.x)} ${n(b.y)}`);
    for (let t = 0; t < 10; t++) {
      const a0 = from + (dir * turn * t) / 10;
      const a1 = from + (dir * turn * (t + 1)) / 10;
      bits.push([
        { x: o.x + r * Math.cos(a0), y: o.y + r * Math.sin(a0) },
        { x: o.x + r * Math.cos(a1), y: o.y + r * Math.sin(a1) },
      ]);
    }
  }
  return { d, bits };
}

/** runOf lists the points of a segment from one end of it to the other, but for the corners with no name. */
function runOf(fig: Figure, [p, q]: Ref): string[] {
  const { points } = fig.lines[lineOf(fig, p, q)]!;
  const [i, j] = [points.indexOf(p), points.indexOf(q)].sort((x, y) => x - y) as [number, number];
  return points.slice(i, j + 1).filter((name) => !name.startsWith("#"));
}

/** keyOf names a segment whichever end comes first. */
const keyOf = (r: readonly string[]) => [...r].sort((a, b) => byCodeUnit(a, b)).join("|");

/**
 * markAt is where a tick or an arrow goes on a segment: in the middle of its longest stretch
 * between points, so that it keeps clear of the marks at those points, or a little to one side
 * when the segment carries both, or the stretch its length. A stretch with no length of its own is
 * taken first.
 */
function markAt(
  fig: Figure,
  px: Map<string, P>,
  ref: Ref,
  at: number,
  measured: ReadonlySet<string> = new Set(),
): { mid: P; d: P } {
  const line = fig.lines[lineOf(fig, ...ref)]!;
  const run = runOf(fig, ref);
  const stretches = run.slice(1).map((b, k) => {
    const ends: [P, P] = [px.get(run[k]!)!, px.get(b)!];
    return { ends, long: distance(...ends), held: measured.has(keyOf([run[k]!, b])) };
  });
  // A stretch too short for the mark is none, free or not.
  const free = stretches.filter((s) => !s.held && s.long >= 40);
  const [best] = (free.length > 0 ? free : stretches).reduce(
    ([a], b) => (b.long > a!.long + 1e-6 ? [b] : [a!]),
    [(free.length > 0 ? free : stretches)[0]!],
  );
  const where = best!.held && at === 0.5 ? 0.72 : at;
  return { mid: lerp(...best!.ends, where), d: unitVector(line.from, line.to) };
}

/** shownLabel is the label of an angle as the picture writes it: "x-20.5°" as "x−20.5°", in Russian "x−20,5°". */
const shownLabel = (label: string, lang: Lang): string => numbersIn(label.replace("-", "−"), lang);

function layout(s: AnglesScene, fig: Figure, lang: Lang = "en"): Layout {
  const all = [...fig.at.values()];
  const x0 = fig.paper ? 0 : Math.min(...all.map((p) => p.x));
  const y0 = fig.paper ? 0 : Math.min(...all.map((p) => p.y));
  const toPx = (p: P) => ({ x: (p.x - x0) * fig.unit, y: (p.y - y0) * fig.unit });
  const px = new Map([...fig.at].map(([name, p]) => [name, toPx(p)]));
  const out: Layout = {
    px,
    paper: paperLines(fig).map(([a, b]) => [toPx(a), toPx(b)]),
    measures: [],
    lines: fig.lines.map((l) => [toPx(l.from), toPx(l.to)]),
    shapes: fig.shapes.map((sh) => ({
      pts: sh.names.map((name) => px.get(name)!),
      ...(sh.color ? { color: sh.color } : {}),
    })),
    arcs: [],
    rights: [],
    ticks: [],
    arrows: [],
    dots: [...px].filter(([name]) => lettered.test(name)).map(([, p]) => p),
    labels: [],
    problems: [],
    box: { x0: 0, y0: 0, x1: 0, y1: 0 },
  };
  const bits: [P, P][] = [];
  const taken: Box[] = [];
  const clear = (box: Box, over = false) =>
    Math.min(
      ...(over ? [] : out.lines).map(([a, b]) => boxToSegment(box, a, b) - outline / 2),
      ...bits.map(([a, b]) => boxToSegment(box, a, b) - 1),
      ...out.dots.map((d) => toBox(d, box) - dotSize),
      ...taken.map((t) => gap(box, t)),
    );
  // A tick between two lettered points would read as a mark of that piece alone.
  const whole = (ref: Ref) => runOf(fig, ref).filter((name) => lettered.test(name)).length === 2;
  const onSide = (s.equal ?? []).flat().filter((ref) => whole(ref));
  const ticked = new Set(onSide.map((r) => keyOf(r)));
  const arrowed = new Set((s.parallel ?? []).flat().map((r) => keyOf(r)));
  const measured = new Set((s.lengths ?? []).map((m) => keyOf(m.of)));
  const strokesAt = ({ mid, d }: { mid: P; d: P }, g: number) =>
    Array.from({ length: g + 1 }, (_, k): [P, P] => {
      const t = (k - g / 2) * 5;
      const at = { x: mid.x + d.x * t, y: mid.y + d.y * t };
      return [
        { x: at.x - d.y * tickHalf, y: at.y + d.x * tickHalf },
        { x: at.x + d.y * tickHalf, y: at.y - d.x * tickHalf },
      ];
    });
  const tick = (strokes: readonly [P, P][]) => {
    out.ticks.push(...strokes);
    bits.push(...strokes);
  };
  (s.equal ?? []).forEach((group, g) => {
    for (const ref of group)
      if (whole(ref))
        tick(strokesAt(markAt(fig, px, ref, arrowed.has(keyOf(ref)) ? 0.65 : 0.5), g));
  });
  (s.parallel ?? []).forEach((group, g) => {
    for (const ref of group) {
      const { mid, d } = markAt(fig, px, ref, ticked.has(keyOf(ref)) ? 0.35 : 0.5, measured);
      for (let k = 0; k <= g; k++) {
        const t = (k - g / 2) * 7;
        const tip = { x: mid.x + d.x * (t + 4), y: mid.y + d.y * (t + 4) };
        const back = { x: tip.x - d.x * 7, y: tip.y - d.y * 7 };
        const w1 = { x: back.x - d.y * 6, y: back.y + d.x * 6 };
        const w2 = { x: back.x + d.y * 6, y: back.y - d.x * 6 };
        out.arrows.push(poly([w1, tip, w2], false));
        bits.push([w1, tip], [tip, w2]);
      }
    }
  });
  const marks = s.angles ?? [];
  const radius = radii(fig, marks);
  const ways = marks.map((m) => ({
    o: px.get(m.at[1])!,
    one: rayIn(fig, toPx, m.at[1], m.at[0]),
    two: rayIn(fig, toPx, m.at[1], m.at[2]),
  }));
  const arcs = (i: number) =>
    arcsOf(ways[i]!.o, ways[i]!.one.u, ways[i]!.two.u, radius[i]!, marks[i]!.arcs ?? 1);
  marks.forEach((m, i) => {
    const { o, one, two } = ways[i]!;
    if (m.right) {
      const a = { x: o.x + one.u.x * rightSize, y: o.y + one.u.y * rightSize };
      const b = { x: a.x + two.u.x * rightSize, y: a.y + two.u.y * rightSize };
      const e = { x: o.x + two.u.x * rightSize, y: o.y + two.u.y * rightSize };
      out.rights.push(poly([a, b, e], false));
      bits.push([a, b], [b, e]);
    } else if (m.label === undefined) bits.push(...arcs(i).bits);
  });
  const fillAt = (p: P) => {
    const under = out.shapes.findLast((sh) => sh.color !== undefined && inside(p, sh.pts));
    return under ? textOn(under.color!) : ink;
  };
  const put = (path: string, words: string, at: P | undefined, size: number) => {
    if (!at) {
      out.problems.push(path);
      return;
    }
    const { w, h } = labelSize(words, size);
    taken.push(boxAt(at, w, h));
    out.labels.push({ text: words, at, size, fill: fillAt(at) });
  };
  // The path from a corner to its label crosses no other line, so that the label stands in its angle.
  const crosses = (corner: string, from: P, to: P) =>
    fig.lines.some(
      (line, l) =>
        !line.points.includes(corner) &&
        meet(from, to, out.lines[l]![0], out.lines[l]![1], 0.5).how !== "apart",
    );
  for (const i of bySize(fig, marks)) {
    const m = marks[i]!;
    if (m.label === undefined) continue;
    const words = shownLabel(m.label, lang);
    const { o, one, two } = ways[i]!;
    const count = m.arcs ?? 1;
    const half = Math.acos(Math.max(-1, Math.min(1, one.u.x * two.u.x + one.u.y * two.u.y))) / 2;
    const mid = Math.atan2(one.u.y + two.u.y, one.u.x + two.u.x);
    const { w, h } = labelSize(words, angleSize);
    const room = Math.min(one.room, two.room, 170) + 4;
    let found: { at: P; r: number } | undefined;
    for (let d = radius[i]! + (count - 1) * arcStep + 3; !found && d <= room; d += 2)
      for (const off of [0, 0.3, -0.3, 0.55, -0.55]) {
        const b = { x: Math.cos(mid + off * half), y: Math.sin(mid + off * half) };
        const reach = Math.min(
          Math.abs(b.x) > 1e-9 ? w / 2 / Math.abs(b.x) : 1e9,
          Math.abs(b.y) > 1e-9 ? h / 2 / Math.abs(b.y) : 1e9,
        );
        if (d + reach > room) continue;
        const spot = { x: o.x + b.x * (d + reach), y: o.y + b.y * (d + reach) };
        if (clear(boxAt(spot, w, h)) < 4 || crosses(m.at[1], o, spot)) continue;
        // The arcs stand as far out as the label lets them: beside its middle, or a corner of it.
        const own = boxAt(spot, w, h);
        const beyond = (count - 1) * arcStep;
        const r = [d - 4 - beyond, toBox(o, own) - 3 - beyond]
          .map((far) => Math.max(radius[i]!, far))
          .find((far) =>
            arcsOf(o, one.u, two.u, far, count).bits.every(([a, c]) =>
              [...taken, own].every((t) => boxToSegment(t, a, c) >= 1.5),
            ),
          );
        if (r === undefined) continue;
        found = { at: spot, r };
        break;
      }
    if (found) radius[i] = found.r;
    if (!m.right) bits.push(...arcs(i).bits);
    put(
      `angles[${i}].label: no room for "${m.label}" inside its angle; make its sides longer or the angle wider`,
      words,
      found?.at,
      angleSize,
    );
  }
  // Where two angles of a corner share a ray and their arcs would join on it, both stop short of it.
  const reach = (i: number): [number, number] => [
    radius[i]!,
    radius[i]! + ((marks[i]!.arcs ?? 1) - 1) * arcStep,
  ];
  const joins = (i: number, u: P) =>
    marks.some((m, j) => {
      if (j === i || m.right || m.at[1] !== marks[i]!.at[1]) return false;
      const [lo, hi] = reach(j);
      const [a, b] = reach(i);
      const near = (w: P) => w.x * u.x + w.y * u.y > 0.9999;
      return lo < b + 1 && a < hi + 1 && (near(ways[j]!.one.u) || near(ways[j]!.two.u));
    });
  marks.forEach((m, i) => {
    if (m.right) return;
    const { o, one, two } = ways[i]!;
    const cut: [boolean, boolean] = [joins(i, one.u), joins(i, two.u)];
    out.arcs.push(...arcsOf(o, one.u, two.u, radius[i]!, m.arcs ?? 1, cut).d);
  });
  // The line beside a side with points between its ends carries the ticks of the side and its length.
  const beside = new Map<string, Beside>();
  const draw = (ref: Ref, line: Beside) => {
    if (beside.has(keyOf(ref))) return;
    beside.set(keyOf(ref), line);
    out.measures.push(...line.strokes);
    bits.push(...line.strokes);
  };
  /** tickPlaces are the lines beside a segment with a place for its ticks where no other line hides them. */
  const tickPlaces = (ref: Ref, g: number) =>
    linesBeside(px, ref, out, clear).flatMap((line) => {
      const [from, to] = line.strokes[0]!;
      const strokes = along
        .map((at) => strokesAt({ mid: lerp(from, to, at), d: unitVector(from, to) }, g))
        .find((ticks) =>
          ticks.every(([a, b]) =>
            [0, 0.25, 0.5, 0.75, 1].every((v) => clear(boxAt(lerp(a, b, v), 2, 2)) >= 2.5),
          ),
        );
      return strokes ? [{ line, strokes }] : [];
    });
  const putTicks = (skip: number) => {
    (s.equal ?? []).forEach((group, g) => {
      group.forEach((ref, k) => {
        if (whole(ref)) return;
        const places = tickPlaces(ref, g);
        const place = places[Math.min(skip, places.length - 1)];
        if (!place) {
          out.problems.push(
            `equal[${g}][${k}]: no room beside ${ref.join("")} for a line with its ticks, which between the points on it would mark a piece alone; move the marks near it`,
          );
          return;
        }
        draw(ref, place.line);
        tick(place.strokes);
      });
    });
  };
  const putLength = (m: LengthMark, i: number) => {
    const words =
      m.label === "?" ? "?" : numbersIn(lang === "ru" ? measuresRu(m.label) : m.label, lang);
    const place = besideOf(
      fig,
      px,
      m.of,
      labelSize(words, angleSize),
      out,
      clear,
      beside.get(keyOf(m.of)),
    );
    if (place?.line) draw(m.of, place.line);
    put(
      `lengths[${i}].label: no room for "${m.label}" beside its segment; make it longer or move the marks near it`,
      words,
      place?.at,
      angleSize,
    );
  };
  const putLetters = () => {
    for (const [name, c] of px) {
      if (!lettered.test(name)) continue;
      const ways: number[] = [];
      for (const line of fig.lines) {
        const k = line.points.indexOf(name);
        if (k < 0) continue;
        const d = Math.atan2(line.to.y - line.from.y, line.to.x - line.from.x);
        if (k < line.points.length - 1 || toEnd(fig, line, name, 1)) ways.push(d);
        if (k > 0 || toEnd(fig, line, name, -1)) ways.push(d + Math.PI);
      }
      const prefer = widest(ways, -Math.PI / 2);
      const lw = labelSize(name, letterSize).w;
      const lh = letterSize * 0.78;
      let spot = around(c, lw, lh, prefer, clear, 5, [4, 7, 11]);
      if (spot.clear < 3) spot = around(c, lw, lh, prefer, clear, 4, [15, 20, 26]);
      put(
        `points.${name}: no room for the letter beside its point; move the marks near it`,
        name,
        spot.clear >= 2 ? spot.at : undefined,
        letterSize,
      );
    }
  };
  const divided = (s.equal ?? []).flat().filter((ref) => !whole(ref));
  const lined = new Set(divided.map((ref) => keyOf(ref)));
  /** rest puts the lines with ticks, the lengths and the letters, the lengths of other segments first or last. */
  const rest = (skip: number, linesFirst: boolean) => {
    const lengths = (own: boolean) => {
      (s.lengths ?? []).forEach((m, i) => {
        if (lined.has(keyOf(m.of)) === own) putLength(m, i);
      });
    };
    if (!linesFirst) lengths(false);
    putTicks(skip);
    if (linesFirst) lengths(false);
    lengths(true);
    putLetters();
  };
  // A line with ticks may take the one place of a label or of a letter, so others are tried for it.
  const grown = [out.measures, out.ticks, out.labels, out.problems, bits, taken];
  const before = grown.map((list) => list.length);
  const tries: [number, boolean][] = [0, 1, 2, 3, 5, 8].flatMap((skip): [number, boolean][] => [
    [skip, true],
    [skip, false],
  ]);
  const again = ([skip, linesFirst]: [number, boolean]) => {
    grown.forEach((list, n) => {
      list.length = before[n]!;
    });
    beside.clear();
    rest(skip, linesFirst);
    return out.problems.length === before[3];
  };
  if (divided.length === 0) rest(0, true);
  else if (!tries.some((way) => again(way))) again(tries[0]!);
  const ends = [
    ...[out.lines, out.measures, out.paper].flatMap((of) => of.flat()),
    ...out.shapes.flatMap((sh) => sh.pts),
  ];
  const xs = ends.map((p) => p.x);
  const ys = ends.map((p) => p.y);
  const box: Box = {
    x0: Math.min(...xs) - outline,
    y0: Math.min(...ys) - outline,
    x1: Math.max(...xs) + outline,
    y1: Math.max(...ys) + outline,
  };
  for (const t of taken) {
    box.x0 = Math.min(box.x0, t.x0);
    box.y0 = Math.min(box.y0, t.y0);
    box.x1 = Math.max(box.x1, t.x1);
    box.y1 = Math.max(box.y1, t.y1);
  }
  out.box = box;
  return out;
}

/** paperLines lists the lines of a figure's squared paper, none without it. */
function paperLines({ paper }: Figure): [P, P][] {
  if (!paper) return [];
  const { across, down } = paper;
  const upTo = (k: number) => Array.from({ length: k + 1 }, (_, i) => i);
  return [
    ...upTo(across).map((x): [P, P] => [
      { x, y: 0 },
      { x, y: down },
    ]),
    ...upTo(down).map((y): [P, P] => [
      { x: 0, y },
      { x: across, y },
    ]),
  ];
}

/** A line beside a segment from end to end, a stroke across each end: how far off it stands, and to which side. */
type Beside = { off: number; side: number; strokes: [P, P][] };

/** The places along a line for the middle of what stands on it, the best first. */
const along = [0.5, 0.42, 0.58, 0.34, 0.66, 0.26, 0.74] as const;

/** movedOff is a point moved square to the way from p to q. */
const movedOff = (d: P, v: P, by: number): P => ({ x: v.x - d.y * by, y: v.y + d.x * by });

/** sidesOf are the two sides of a segment, the one for its marks first: outside the shapes, or where fewer points lie. */
function sidesOf(px: Map<string, P>, [a, b]: Ref, out: Layout): number[] {
  const [p, q] = [px.get(a)!, px.get(b)!];
  const d = unitVector(p, q);
  const middle = lerp(p, q, 0.5);
  const within = (k: number) =>
    out.shapes.some((sh) => inside({ x: middle.x - d.y * k, y: middle.y + d.x * k }, sh.pts));
  const all = [...px.values()];
  // How far the other points lie to the side of + 1: the label goes to the emptier side.
  const weight = all.reduce((sum, v) => sum + (v.y - p.y) * d.x - (v.x - p.x) * d.y, 0);
  const full = within(6) === within(-6) ? weight > 0 : within(6);
  return full ? [-1, 1] : [1, -1];
}

/**
 * linesBeside lists the lines there is room for beside a segment, the best first: clear of every
 * mark, and of every line of the figure where that can be.
 */
function linesBeside(
  px: Map<string, P>,
  ref: Ref,
  out: Layout,
  clear: (box: Box, over?: boolean) => number,
): Beside[] {
  const [p, q] = [px.get(ref[0])!, px.get(ref[1])!];
  const d = unitVector(p, q);
  return [false, true].flatMap((over) =>
    [15, 20, 26, 32].flatMap((off) =>
      sidesOf(px, ref, out).flatMap((side): Beside[] => {
        const [from, to] = [movedOff(d, p, side * off), movedOff(d, q, side * off)];
        // The line is drawn clear of every label and mark, in pieces short enough to stand for it.
        const pieces = Array.from({ length: 24 }, (_, k) => lerp(from, to, (k + 0.5) / 24));
        if (pieces.some((v) => clear(boxAt(v, 2, 2), over) < 2.5)) return [];
        const strokes: [P, P][] = [
          [from, to],
          [movedOff(d, from, -5), movedOff(d, from, 5)],
          [movedOff(d, to, -5), movedOff(d, to, 5)],
        ];
        return [{ off, side, strokes }];
      }),
    ),
  );
}

/**
 * besideOf finds the place of a length's label beside its segment, outside the shapes first. A
 * segment with points between its ends gets a line beside it, from end to end, so that the label is
 * not read of one of its parts: the line that carries its ticks, where there is one.
 */
function besideOf(
  fig: Figure,
  px: Map<string, P>,
  ref: Ref,
  { w, h }: { w: number; h: number },
  out: Layout,
  clear: (box: Box, over?: boolean) => number,
  drawn?: Beside,
): { at: P; line?: Beside } | undefined {
  const [p, q] = [px.get(ref[0])!, px.get(ref[1])!];
  const d = unitVector(p, q);
  const on = fig.lines[lineOf(fig, ...ref)]!.points;
  const parts = Math.abs(on.indexOf(ref[0]) - on.indexOf(ref[1])) > 1;
  const reach = (Math.abs(d.y) * w + Math.abs(d.x) * h) / 2;
  const lines = drawn ? [drawn] : linesBeside(px, ref, out, clear);
  const tries: { off: number; side: number; line?: Beside }[] = parts
    ? lines.map((line) => ({ off: line.off, side: line.side, line }))
    : sidesOf(px, ref, out).map((side) => ({ off: 0, side }));
  for (const { off, side, line } of tries)
    for (const beyond of [5, 8, 12])
      for (const t of along) {
        const at = movedOff(d, lerp(p, q, t), side * (off + beyond + reach));
        if (clear(boxAt(at, w, h)) < 3) continue;
        return line ? { at, line } : { at };
      }
  return undefined;
}

/** toEnd tells whether a line goes on past a point toward one of its ends: 1 to, -1 to from. */
function toEnd(fig: Figure, line: Figure["lines"][number], name: string, way: 1 | -1): boolean {
  const p = fig.at.get(name)!;
  const end = way === 1 ? line.to : line.from;
  return Math.hypot(end.x - p.x, end.y - p.y) * fig.unit > 2;
}

// --- the words --------------------------------------------------------------------------------

const shapeWords: Record<number, string> = {
  3: "triangle",
  4: "quadrilateral",
  5: "pentagon",
  6: "hexagon",
  7: "heptagon",
  8: "octagon",
};
const regularWords: Record<number, string> = {
  3: "equilateral triangle",
  4: "square",
  5: "regular pentagon",
  6: "regular hexagon",
  8: "regular octagon",
  9: "regular nonagon",
  10: "regular decagon",
  12: "regular dodecagon",
};

function sayShape(sh: Figure["shapes"][number]): string {
  const named = sh.names.filter((p) => lettered.test(p));
  const k = sh.names.length;
  const what =
    sh.regular === undefined
      ? (shapeWords[k] ?? `shape with ${k} corners`)
      : regularWords[sh.regular]!;
  const color = sh.color === undefined ? "" : `${colors[sh.color].word} `;
  const rest = k - named.length;
  const head = article(`${color}${what}`);
  if (rest === 0) return `${head} ${named.join("")}`;
  if (named.length === 0) return `${head} with no lettered corner`;
  return `${head} with corners ${listOf([...named, `${counted[rest] ?? rest} more with no letter`])}, going round`;
}

/** sharedSides lists the sides that two shapes share: the two shapes by their places, and the side's ends where both have a letter. */
function sharedSides(fig: Figure): { i: number; j: number; side?: Ref }[] {
  const sides = fig.shapes.map(
    (sh) =>
      new Map(
        sh.names.map((a, k) => [
          [a, sh.names[(k + 1) % sh.names.length]!].sort((x, y) => byCodeUnit(x, y)).join("|"),
          [a, sh.names[(k + 1) % sh.names.length]!] as Ref,
        ]),
      ),
  );
  const out: { i: number; j: number; side?: Ref }[] = [];
  for (let j = 1; j < sides.length; j++)
    for (let i = 0; i < j; i++)
      for (const [key, side] of sides[i]!)
        if (sides[j]!.has(key))
          out.push({ i, j, ...(side.every((p) => lettered.test(p)) ? { side } : {}) });
  return out;
}

/** sayShared says which shapes share a side: by its letters, where both ends have one. */
function sayShared(fig: Figure): string | undefined {
  const each = sharedSides(fig).map(
    ({ i, j, side }) =>
      `the ${ordinal(i + 1)} and the ${ordinal(j + 1)} share ${side ? `side ${side.join("")}` : "a side"}`,
  );
  return each.length === 0 ? undefined : `${capital(each.join("; "))}.`;
}

/**
 * raysFrom lists the rays from a point, going round clockwise from the top, where three or more meet:
 * each by the nearest lettered point on it, undefined when it has none.
 */
function raysFrom(fig: Figure, name: string): (string | undefined)[] | undefined {
  const rays: { way: number; to: string | undefined }[] = [];
  for (const line of fig.lines) {
    const k = line.points.indexOf(name);
    if (k < 0) continue;
    const ahead = line.points.slice(k + 1).find((p) => lettered.test(p));
    const behind = [...line.points.slice(0, k)].reverse().find((p) => lettered.test(p));
    const d = Math.atan2(line.to.y - line.from.y, line.to.x - line.from.x);
    if (k < line.points.length - 1 || toEnd(fig, line, name, 1)) rays.push({ way: d, to: ahead });
    if (k > 0 || toEnd(fig, line, name, -1)) rays.push({ way: d + Math.PI, to: behind });
  }
  if (rays.length < 3) return undefined;
  const up = (w: number) => (((w + Math.PI / 2) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  rays.sort((a, b) => up(a.way) - up(b.way));
  return rays.map((r) => r.to);
}

/** sayRays names the rays from a point where three or more meet. */
function sayRays(fig: Figure, name: string): string | undefined {
  const rays = raysFrom(fig, name);
  return (
    rays &&
    `Round ${name}, going clockwise from the top, the rays point to ${listOf(rays.map((to) => to ?? "an unlettered point"))}.`
  );
}

/**
 * drawnLines is what the figure's lines are in words: the lettered points of each line with three or
 * more of them, in order, and each segment between two lettered points that is no side of a shape.
 */
function drawnLines(s: AnglesScene, fig: Figure): { long: string[][]; segments: string[][] } {
  const key = (a: string, b: string) => [a, b].sort((x, y) => byCodeUnit(x, y)).join("|");
  const sides = new Set(
    fig.shapes.flatMap((sh) =>
      sh.names.map((a, k) => key(a, sh.names[(k + 1) % sh.names.length]!)),
    ),
  );
  const long: string[][] = [];
  const segments: string[][] = [];
  for (const line of fig.lines) {
    const named = line.points.filter((p) => lettered.test(p));
    if (named.length >= 3) long.push(named);
    if (named.length !== 2) continue;
    if (line.points.length === 2 && sides.has(key(named[0]!, named[1]!))) continue;
    const given = (s.lines ?? []).find(
      (l) => l.length === 2 && named.includes(l[0]!) && named.includes(l[1]!),
    );
    segments.push(given ?? named);
  }
  return { long, segments };
}

/** letteredPoints lists the points of the figure that have a letter. */
const letteredPoints = (fig: Figure): string[] =>
  [...fig.at.keys()].filter((p) => lettered.test(p)).sort((a, b) => byCodeUnit(a, b));

const marksOf = (s: AnglesScene): AngleMark[] => s.angles ?? [];
const counted = [
  "no",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
];
const times = (k: number, one: string) => `${counted[k] ?? k} ${one}${k === 1 ? "" : "s"}`;

function sayMark(m: AngleMark): string {
  const name = `angle ${m.at.join("")}`;
  if (m.right) return `${name} is a right angle, with its square mark`;
  const arcs = m.arcs ?? 1;
  if (m.label === undefined) return `${name} is marked with ${times(arcs, "arc")}`;
  const said =
    m.label === "?" ? "a question mark" : m.label.replace("-", " − ").replace("+", " + ");
  return `${name} is marked ${said}${arcs >= 2 ? ` and ${times(arcs, "arc")}` : ""}`;
}

function describe(s: AnglesScene, fig: Figure): string {
  const out: string[] = [];
  const shown = letteredPoints(fig);
  if (fig.paper) out.push(sayGrid(fig, shown));
  else
    out.push(
      shown.length === 0
        ? "A figure of straight lines with no lettered point, drawn roughly to size."
        : `A figure of straight lines through the lettered points ${listOf(shown)}, drawn roughly to size.`,
    );
  if (fig.shapes.length === 1) out.push(`${capital(sayShape(fig.shapes[0]!))}.`);
  if (fig.shapes.length > 1)
    out.push(
      `${capital(counted[fig.shapes.length]!)} shapes: ${fig.shapes.map((sh, i) => `the ${ordinal(i + 1)}, ${sayShape(sh)}`).join("; ")}.`,
    );
  const shared = sayShared(fig);
  if (shared) out.push(shared);
  if (fig.shapes.some((sh) => sh.regular !== undefined))
    out.push("A regular shape has all its sides equal and all its angles equal.");
  const { long, segments } = drawnLines(s, fig);
  if (long.length > 0)
    out.push(
      `Points on one straight line, in that order: ${long.map((l) => listOf(l)).join("; ")}.`,
    );
  if (segments.length > 0)
    out.push(
      `${segments.length === 1 ? "Segment" : "Segments"} ${listOf(segments.map((p) => p.join("")))} ${segments.length === 1 ? "is" : "are"} drawn.`,
    );
  const corners = new Set(marksOf(s).map((m) => m.at[1]));
  for (const name of shown) {
    if (!corners.has(name)) continue;
    const said = sayRays(fig, name);
    if (said) out.push(said);
  }
  (s.parallel ?? []).forEach((group, g) => {
    out.push(
      `${capital(listOf(group.map((r) => r.join(""))))} are marked parallel, with ${times(g + 1, "arrow")} each.`,
    );
  });
  (s.equal ?? []).forEach((group, g) => {
    out.push(
      `${capital(listOf(group.map((r) => r.join(""))))} are marked equal, with ${times(g + 1, "tick")} each.`,
    );
  });
  const marks = s.angles ?? [];
  if (marks.length > 0) out.push(`${capital(marks.map((m) => sayMark(m)).join("; "))}.`);
  if (marks.some((m) => (m.arcs ?? 1) >= 2))
    out.push("Angles with the same number of arcs, two or more, are equal.");
  const lengths = (s.lengths ?? []).map(
    (m) => `segment ${m.of.join("")} is marked ${m.label === "?" ? "a question mark" : m.label}`,
  );
  if (lengths.length > 0) out.push(`${capital(lengths.join("; "))}.`);
  if (fig.paper) out.push(...sayPlaces(s, fig));
  return out.join(" ");
}

// --- the words in Russian ----------------------------------------------------------------------

// As in every kind with lettered points, a segment is named by its ends, "от A до B", and an angle by
// its vertex and its rays, never "AB" or "AOB": a Russian screen reader reads Latin capitals in a row
// as a word.

const polygonRu = (name: string) => noun("m", name, `${name}а`, `${name}ов`, `${name}и`);
const shapesRu: Record<number, Noun> = {
  3: polygonRu("треугольник"),
  4: polygonRu("четырёхугольник"),
  5: polygonRu("пятиугольник"),
  6: polygonRu("шестиугольник"),
  7: polygonRu("семиугольник"),
  8: polygonRu("восьмиугольник"),
};
const regularRu: Record<number, Noun> = {
  3: polygonRu("равносторонний треугольник"),
  4: noun("m", "квадрат", "квадрата", "квадратов", "квадраты"),
  5: polygonRu("правильный пятиугольник"),
  6: polygonRu("правильный шестиугольник"),
  8: polygonRu("правильный восьмиугольник"),
  9: polygonRu("правильный девятиугольник"),
  10: polygonRu("правильный десятиугольник"),
  12: polygonRu("правильный двенадцатиугольник"),
};
const figureRu = noun("f", "фигура", "фигуры", "фигур", "фигуры");
const arrowRu = noun("f", "стрелка", "стрелки", "стрелок", "стрелки");
const tickRu = noun("f", "чёрточка", "чёрточки", "чёрточек", "чёрточки");
/** Arcs number one to three, as the check allows. */
const byArcsRu = ["", "одной дугой", "двумя дугами", "тремя дугами"];

const segmentRu = ([a, b]: readonly string[]) => `от ${a} до ${b}`;

function sayShapeRu(sh: Figure["shapes"][number]): string {
  const named = sh.names.filter((p) => lettered.test(p));
  const k = sh.names.length;
  const what =
    sh.regular === undefined ? (shapesRu[k] ?? polygonRu(`${k}-угольник`)) : regularRu[sh.regular]!;
  const head = (sh.color === undefined ? what : coloured(sh.color, what)).one;
  const rest = k - named.length;
  if (rest === 0) return `${head} с вершинами ${listRu(named)}`;
  if (named.length === 0) return `${head}, у его вершин букв нет`;
  return `${head}, по порядку обхода его вершины — ${listRu([...named, `ещё ${rest} без букв`])}`;
}

function sayMarkRu(m: AngleMark): string {
  const [a, o, b] = m.at;
  const name = `угол с вершиной ${o} между лучами к ${a} и к ${b}`;
  if (m.right) return `${name} — прямой, отмечен квадратиком`;
  const arcs = m.arcs ?? 1;
  if (m.label === undefined) return `${name} отмечен ${byArcsRu[arcs]}`;
  const said =
    m.label === "?"
      ? "знаком вопроса"
      : shownLabel(m.label, "ru").replace("−", " − ").replace("+", " + ");
  return `${name} подписан ${said}${arcs >= 2 ? ` и отмечен ${byArcsRu[arcs]}` : ""}`;
}

/** describeRu says the figure in Russian, as describe does in English. */
function describeRu(s: AnglesScene, fig: Figure): string {
  const shown = letteredPoints(fig);
  const out = [
    fig.paper
      ? sayGridRu(fig, shown)
      : shown.length === 0
        ? "Фигура из прямых линий, букв на ней нет; нарисована примерно в масштабе."
        : `Фигура из прямых линий, на ней буквами отмечены точки ${listRu(shown)}; нарисована примерно в масштабе.`,
  ];
  if (fig.shapes.length === 1) out.push(`${capital(sayShapeRu(fig.shapes[0]!))}.`);
  if (fig.shapes.length > 1)
    out.push(
      `${countedRu(fig.shapes.length, figureRu)}: ${fig.shapes.map((sh, i) => `${ordinalRu(i + 1, "f")} — ${sayShapeRu(sh)}`).join("; ")}.`,
    );
  const shared = sharedSides(fig).map(
    ({ i, j, side }) =>
      `у ${ofPlaceRu(i + 1)} и ${ofPlaceRu(j + 1)} фигур общая сторона${side ? ` ${segmentRu(side)}` : ""}`,
  );
  if (shared.length > 0) out.push(`${capital(shared.join("; "))}.`);
  if (fig.shapes.some((sh) => sh.regular !== undefined))
    out.push("У правильной фигуры все стороны равны и все углы равны.");
  const { long, segments } = drawnLines(s, fig);
  if (long.length > 0)
    out.push(`Точки на одной прямой, по порядку: ${long.map((l) => listRu(l)).join("; ")}.`);
  if (segments.length > 0)
    out.push(
      `${segments.length === 1 ? "Проведён отрезок" : "Проведены отрезки"} ${listRu(segments.map((p) => segmentRu(p)))}.`,
    );
  const marks = marksOf(s);
  const corners = new Set(marks.map((m) => m.at[1]));
  for (const name of shown) {
    const rays = corners.has(name) ? raysFrom(fig, name) : undefined;
    if (rays)
      out.push(
        `Вокруг ${name} по часовой стрелке, начиная сверху, лучи идут ${listRu(rays.map((to) => `к ${to ?? "точке без буквы"}`))}.`,
      );
  }
  const group = (refs: readonly Ref[], how: string, k: number, mark: Noun) =>
    `Отрезки ${listRu(refs.map((r) => segmentRu(r)))} отмечены как ${how}: на каждом ${countedRu(k, mark)}.`;
  for (const [g, refs] of (s.parallel ?? []).entries())
    out.push(group(refs, "параллельные", g + 1, arrowRu));
  for (const [g, refs] of (s.equal ?? []).entries()) out.push(group(refs, "равные", g + 1, tickRu));
  if (marks.length > 0) out.push(`${capital(marks.map((m) => sayMarkRu(m)).join("; "))}.`);
  if (marks.some((m) => (m.arcs ?? 1) >= 2))
    out.push("Углы с одинаковым числом дуг, если их две или больше, равны.");
  const lengths = (s.lengths ?? []).map(
    (m) =>
      `отрезок ${segmentRu(m.of)} подписан ${m.label === "?" ? "знаком вопроса" : numbersIn(measuresRu(m.label), "ru")}`,
  );
  if (lengths.length > 0) out.push(`${capital(lengths.join("; "))}.`);
  if (fig.paper) out.push(...sayPlacesRu(s, fig));
  return out.join(" ");
}

/** drawPaper draws the squared paper, over the fills of the shapes and under every line. */
function drawPaper(pen: Pen, l: Layout, at: (q: P) => P): void {
  for (const sh of l.shapes)
    if (sh.color)
      pen.el("path", {
        class: "shape",
        d: poly(sh.pts.map((p) => at(p))),
        fill: colors[sh.color].fill,
      });
  pen.el("path", {
    class: "paper",
    d: l.paper.map(([a, b]) => poly([at(a), at(b)], false)).join(""),
    fill: "none",
    stroke: faint,
    "stroke-width": 1.5,
  });
}

export const angles: Kind = {
  kind: "angles",
  languages: ["en", "ru"],
  members: [
    ...["kind", "grid", "points", "lines", "shapes"],
    ...["parallel", "equal", "angles", "lengths"],
  ],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    const before = problems.length;
    if (scene.grid !== undefined && scene.grid !== true) problems.push("grid: must be true");
    const fig = figureOf(scene, problems);
    if (!fig || problems.length > before) return;
    checkFigure(fig, problems);
    if (fig.paper) checkShown(scene, problems);
    if (problems.length > before) return;
    checkParallel(scene, fig, problems);
    checkEqual(scene, fig, problems);
    checkMarks(scene, fig, problems);
    checkLengths(scene, fig, problems);
    if (problems.length > before) return;
    const s = scene as unknown as AnglesScene;
    if (fig.paper) checkGrid(s, fig, problems);
    else checkChase(s, fig, problems);
    if (problems.length > before) return;
    for (const p of layout(s, fig).problems) problems.push(p);
  },
  draw(scene: Obj, pen: Pen) {
    const s = scene as unknown as AnglesScene;
    const fig = figureOf(scene, [])!;
    const l = layout(s, fig, pen.tongue.lang);
    const dx = margin - l.box.x0;
    const dy = margin - l.box.y0;
    const at = (q: P): P => ({ x: q.x + dx, y: q.y + dy });
    const move = `translate(${n(dx)} ${n(dy)})`;
    if (fig.paper) drawPaper(pen, l, at);
    else
      for (const sh of l.shapes)
        pen.el("path", {
          class: "shape",
          d: poly(sh.pts.map((p) => at(p))),
          fill: sh.color ? colors[sh.color].fill : "#ffffff",
          stroke: ink,
          "stroke-width": outline,
          "stroke-linejoin": "round",
        });
    for (const [a, b] of l.lines)
      pen.el("path", {
        class: "line",
        d: poly([at(a), at(b)], false),
        stroke: ink,
        "stroke-width": outline,
        "stroke-linecap": "round",
      });
    for (const d of l.rights)
      pen.el("path", {
        class: "right",
        d,
        transform: move,
        fill: "none",
        stroke: ink,
        "stroke-width": 2,
        "stroke-linejoin": "round",
      });
    for (const d of l.arcs)
      pen.el("path", {
        class: "arc",
        d,
        transform: move,
        fill: "none",
        stroke: ink,
        "stroke-width": 2,
      });
    for (const [a, b] of l.ticks)
      pen.el("path", {
        class: "tick",
        d: poly([at(a), at(b)], false),
        stroke: ink,
        "stroke-width": 2.2,
        "stroke-linecap": "round",
      });
    for (const d of l.arrows)
      pen.el("path", {
        class: "arrow",
        d,
        transform: move,
        fill: "none",
        stroke: ink,
        "stroke-width": 2.2,
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
      });
    for (const [a, b] of l.measures)
      pen.el("path", {
        class: "measure",
        d: poly([at(a), at(b)], false),
        stroke: ink,
        "stroke-width": 1.5,
      });
    for (const p of l.dots) {
      const q = at(p);
      pen.el("circle", { class: "dot", cx: q.x, cy: q.y, r: dotSize, fill: ink });
    }
    for (const t of l.labels) {
      const q = at(t.at);
      // A letter on the lines of the paper stands on a little of its ground.
      const bare = !l.shapes.some((sh) => sh.color !== undefined && inside(t.at, sh.pts));
      if (fig.paper && t.text !== "?" && bare) {
        const { w, h } = labelSize(t.text, t.size);
        pen.el("rect", {
          x: q.x - w / 2,
          y: q.y - h / 2 - 1,
          width: w,
          height: h + 2,
          fill: ground,
        });
      }
      drawLabel(pen, q.x, q.y, t.text, t.size, t.fill);
    }
    return { width: l.box.x1 - l.box.x0 + 2 * margin, height: l.box.y1 - l.box.y0 + 2 * margin };
  },
  describe(scene: Obj, tongue: Tongue = english) {
    const s = scene as unknown as AnglesScene;
    const fig = figureOf(scene, [])!;
    return tongue.lang === "ru" ? describeRu(s, fig) : describe(s, fig);
  },
};
