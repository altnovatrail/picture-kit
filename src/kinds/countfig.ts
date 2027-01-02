import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, type Tongue } from "../lang.ts";
import { type Pen, textWidth } from "../pen.ts";
import { int, isObj, list, type Obj, only, type Problems } from "../read.ts";
import { colorsRu, listRu, plural } from "../ru.ts";
import { type ColorName, colorNames, colors, ink, isColor, outline } from "../style.ts";
import { byCodeUnit, type P, poly } from "../svg.ts";
import { listOf } from "../words.ts";
import {
  area,
  around,
  type Box,
  boxAt,
  boxToSegment,
  covered,
  crossing,
  distance,
  dot,
  gap,
  many,
  meet,
  pointOf,
  say,
  sub,
  toBox,
  toLine,
  toSegment,
  widest,
} from "./plane-parts.ts";

/**
 * Countfig: a figure of points joined by straight segments, the picture of a
 * task that counts the triangles, squares, rectangles or segments in it. A
 * point has a name and a place [x, y], x to the right and y downward, in
 * units of the figure; a segment joins two points by their names. Every
 * crossing of two segments is a point of the scene, so that every corner of
 * every shape in the figure has a name and the words can list each straight
 * line with the points on it, in order. Letters and dots show on demand, and
 * one shape may be shaded. The scene may carry its facts — how many
 * triangles, squares, rectangles and segments the figure holds — and the
 * check counts them itself. Points meant for one straight line lie exactly on
 * it, or so near that the count reads one line: the check refuses places
 * rounded off their line, which would lose shapes without a word — the last
 * row of triangle paper at 7.79 where its rows stand 2.6 apart.
 */
export type FigPoint = { name: string; at: [number, number] };
export type Highlight = { corners: string[]; color?: ColorName };
export const countables = ["triangles", "squares", "rectangles", "segments"] as const;
export type Countable = (typeof countables)[number];
export type CountfigScene = {
  kind: "countfig";
  points: FigPoint[];
  segments: [string, string][];
  letters?: boolean;
  dots?: boolean;
  highlight?: Highlight;
  facts?: Partial<Record<Countable, number>>;
};

/** The figure lies in a square of this many units a side. */
const span = 20;
/** How far, in units, a point may be from a line and still lie on it. */
const near = 0.01;
/**
 * How far off, in units, two decimal places may round a point between two others of one line:
 * nearer than this, the three are meant for one line.
 */
const rounded = 2 * near;
const letterSize = 18;
const dotR = 4.5;
/** Points keep this many pixels apart, a point off a line this many from it. */
const apart = 16;
const off = 9;
/** The narrowest angle, in degrees, between two lines leaving one point. */
const narrowest = 10;
const names = /^[A-Z][0-9]?$/;

const placeOf = (p: FigPoint): P => ({ x: p.at[0], y: p.at[1] });

/** unitOf is how many pixels a unit of the figure takes: the figure fits 480 × 340. */
function unitOf(points: readonly FigPoint[]): number {
  const xs = points.map((p) => p.at[0]);
  const ys = points.map((p) => p.at[1]);
  const w = Math.max(...xs) - Math.min(...xs);
  const h = Math.max(...ys) - Math.min(...ys);
  return Math.min(60, w > 0 ? 480 / w : 60, h > 0 ? 340 / h : 60);
}

type Figure = {
  at: P[];
  segs: [P, P][];
  ends: [number, number][];
};

function figureOf(f: CountfigScene): Figure {
  const index = new Map(f.points.map((p, i) => [p.name, i]));
  const at = f.points.map(placeOf);
  const ends = f.segments.map(([a, b]) => [index.get(a)!, index.get(b)!] as [number, number]);
  return { at, ends, segs: ends.map(([a, b]) => [at[a]!, at[b]!]) };
}

/** directions are the angles, on the screen, of the lines that leave point k. */
function directions(fig: Figure, k: number): number[] {
  const p = fig.at[k]!;
  const out: number[] = [];
  const toward = (q: P) => Math.atan2(q.y - p.y, q.x - p.x);
  fig.ends.forEach(([a, b], s) => {
    if (a === k) out.push(toward(fig.at[b]!));
    else if (b === k) out.push(toward(fig.at[a]!));
    else if (toSegment(p, ...fig.segs[s]!) <= near) {
      out.push(toward(fig.at[a]!), toward(fig.at[b]!));
    }
  });
  return out;
}

/** alone tells which points lie on no segment: they show as dots, or they would not show. */
function alone(fig: Figure): boolean[] {
  return fig.at.map((p) => fig.segs.every(([a, b]) => toSegment(p, a, b) > near));
}

/** lonePoints tells which points of a scene lie on no segment, so that no shape has them. */
export function lonePoints(f: CountfigScene): boolean[] {
  return alone(figureOf(f));
}

/** letterPlaces finds a place for each point's letter, in pixels from the figure's top left. */
function letterPlaces(f: CountfigScene, fig: Figure, unit: number): { at: P; clear: number }[] {
  const px = fig.at.map((p) => ({ x: p.x * unit, y: p.y * unit }));
  const segs = fig.ends.map(([a, b]) => [px[a]!, px[b]!] as [P, P]);
  const placed: Box[] = [];
  return f.points.map((point, k) => {
    const w = textWidth(point.name, letterSize) + 2;
    const h = letterSize * 0.78;
    const prefer = widest(directions(fig, k), -Math.PI / 4);
    const spot = around(
      px[k]!,
      w,
      h,
      prefer,
      (box) =>
        Math.min(
          ...segs.map(([a, b]) => boxToSegment(box, a, b) - outline / 2),
          ...px.map((q, j) => (j === k ? Number.POSITIVE_INFINITY : toBox(q, box) - dotR)),
          ...placed.map((other) => gap(box, other)),
        ),
      6,
      [7, 11, 16],
    );
    placed.push(boxAt(spot.at, w, h));
    return spot;
  });
}

/** joinedIn tells which pairs of points the lines of the figure join without a break. */
function joinedIn(fig: Figure): boolean[][] {
  return fig.at.map((p, i) => fig.at.map((q, j) => i !== j && covered(p, q, fig.segs, near)));
}

/**
 * offLine finds the points whose places are rounded off a straight line, so that the count would
 * take the line for a broken one: each such point once, with the ends of its line. Two points of
 * one segment are joined; of three points of one line, all are joined once two pairs are, and they
 * make no triangle.
 */
function offLine(fig: Figure): { k: number; ends: [number, number] }[] {
  const { at } = fig;
  const joined = joinedIn(fig);
  const out = new Map<number, [number, number]>();
  const note = (k: number, ends: [number, number]) => {
    if (!out.has(k)) out.set(k, ends);
  };
  fig.segs.forEach(([a, b], s) => {
    const off = (k: number) => toSegment(at[k]!, a, b);
    const on = at.map((_, k) => k).filter((k) => off(k) <= near);
    for (const p of on)
      for (const q of on) if (p < q && !joined[p]![q]) note(off(p) > off(q) ? p : q, fig.ends[s]!);
  });
  if (out.size === 0)
    for (let p = 0; p < at.length; p++)
      for (let q = p + 1; q < at.length; q++)
        for (let m = 0; m < at.length; m++) {
          if (m === p || m === q || toSegment(at[m]!, at[p]!, at[q]!) > rounded) continue;
          const pairs = [joined[p]![q], joined[p]![m], joined[m]![q]].filter(Boolean).length;
          const [i, j, l] = [p, m, q].sort((x, y) => x - y) as [number, number, number];
          const flat = pairs === 3 && toLine(at[l]!, at[i]!, at[j]!) > near;
          if (pairs === 2 || flat) note(m, [p, q]);
        }
  return [...out].map(([k, ends]) => ({ k, ends }));
}

/**
 * countShapes counts what a task may ask about: the triangles, squares and
 * rectangles whose sides lie along the lines of the figure, with corners at
 * its points, and the segments between two points along its lines. A square
 * is a rectangle too.
 */
export function countShapes(f: CountfigScene): Record<Countable, number> {
  const fig = figureOf(f);
  const k = fig.at.length;
  const joined = joinedIn(fig);
  const at = fig.at;
  const counts = { triangles: 0, squares: 0, rectangles: 0, segments: 0 };
  for (let i = 0; i < k; i++)
    for (let j = i + 1; j < k; j++) {
      if (!joined[i]![j]) continue;
      counts.segments++;
      for (let l = j + 1; l < k; l++)
        if (joined[j]![l] && joined[i]![l] && toLine(at[l]!, at[i]!, at[j]!) > near)
          counts.triangles++;
    }
  const right = (a: P, b: P, c: P) => {
    const u = sub(b, a);
    const v = sub(c, b);
    return Math.abs(dot(u, v)) <= 1e-3 * Math.hypot(u.x, u.y) * Math.hypot(v.x, v.y);
  };
  const rectangle = (o: number[]) =>
    o.every((v, i) => joined[v]![o[(i + 1) % 4]!]) &&
    o.every((v, i) => right(at[v]!, at[o[(i + 1) % 4]!]!, at[o[(i + 2) % 4]!]!));
  for (let a = 0; a < k; a++)
    for (let b = a + 1; b < k; b++)
      for (let c = b + 1; c < k; c++)
        for (let d = c + 1; d < k; d++) {
          const order = [
            [a, b, c, d],
            [a, b, d, c],
            [a, c, b, d],
          ].find(rectangle);
          if (!order) continue;
          counts.rectangles++;
          const s1 = distance(at[order[0]!]!, at[order[1]!]!);
          const s2 = distance(at[order[1]!]!, at[order[2]!]!);
          if (Math.abs(s1 - s2) <= 1e-3 * Math.max(s1, s2)) counts.squares++;
        }
  return counts;
}

/** PointTriangles is what trianglesOfPoints finds: how many there are, and each point that stands too near a line, with the ends of that line. */
export type PointTriangles = { count: number; close: { k: number; ends: [number, number] }[] };

/**
 * trianglesOfPoints counts the triangles with their corners at any three points of a figure, drawn
 * or not. Three points make none where one of them is on the straight line of the other two, or as
 * near to it as a rounded place may be. One farther off, but nearer than a point may stand to a
 * line drawn, looks as if it were on that line: such points are close, and the count does not hold.
 */
export function trianglesOfPoints(f: CountfigScene): PointTriangles {
  const { at } = figureOf(f);
  const unit = unitOf(f.points);
  const close = new Map<number, [number, number]>();
  let count = 0;
  for (let i = 0; i < at.length; i++)
    for (let j = i + 1; j < at.length; j++)
      for (let l = j + 1; l < at.length; l++) {
        const tries: [number, number, number][] = [
          [i, j, l],
          [j, i, l],
          [l, i, j],
        ];
        const offs = tries.map(([k, p, q]) => toSegment(at[k]!, at[p]!, at[q]!));
        const least = Math.min(...offs);
        if (least <= rounded + 1e-9) continue;
        count++;
        const [k, p, q] = tries[offs.indexOf(least)]!;
        if (least * unit < off && !close.has(k)) close.set(k, [p, q]);
      }
  return { count, close: [...close].map(([k, ends]) => ({ k, ends })) };
}

/**
 * unseenPoints are the points the picture does not show: with neither dots nor letters, those
 * where a line only passes, with no end and no crossing there.
 */
export function unseenPoints(f: CountfigScene): number[] {
  if (f.dots || f.letters) return [];
  const fig = figureOf(f);
  return fig.at.flatMap((_, k) => {
    const [a, b, ...more] = directions(fig, k);
    if (a === undefined || b === undefined || more.length > 0) return [];
    return Math.cos(a - b) < Math.cos(((180 - narrowest) * Math.PI) / 180) ? [k] : [];
  });
}

/** lines are the straight lines of the figure, each with the names of the points on it in order. */
function lines(f: CountfigScene): string[][] {
  const fig = figureOf(f);
  const group = fig.segs.map((_, i) => i);
  const root = (i: number): number => (group[i] === i ? i : root(group[i]!));
  fig.segs.forEach(([a, b], i) => {
    for (let j = 0; j < i; j++) {
      const [c, d] = fig.segs[j]!;
      if (toLine(c, a, b) > near || toLine(d, a, b) > near) continue;
      if (meet(a, b, c, d, near).how !== "apart") group[root(i)] = root(j);
    }
  });
  const out: string[][] = [];
  const seen = new Set<number>();
  fig.segs.forEach((_, i) => {
    const r = root(i);
    if (seen.has(r)) return;
    seen.add(r);
    const mine = fig.segs.filter((_, j) => root(j) === r);
    const on = fig.at
      .map((p, k) => ({ p, k }))
      .filter(({ p }) => mine.some(([a, b]) => toSegment(p, a, b) <= near));
    // From the leftmost point, or the topmost of a line that goes straight down.
    const start = on.reduce(
      (s, q) =>
        q.p.x < s.p.x - near || (Math.abs(q.p.x - s.p.x) <= near && q.p.y < s.p.y) ? q : s,
      on[0]!,
    );
    on.sort((q, r2) => distance(q.p, start.p) - distance(r2.p, start.p));
    out.push(on.map(({ k }) => f.points[k]!.name));
  });
  return out;
}

function sayLine(names_: string[]): string {
  if (names_.length === 2) return `from ${names_[0]} to ${names_[1]}`;
  return `from ${names_[0]} through ${listOf(names_.slice(1, -1))} to ${names_[names_.length - 1]}`;
}

function sayLineRu(names_: string[]): string {
  if (names_.length === 2) return `от ${names_[0]} до ${names_[1]}`;
  return `от ${names_[0]} через ${listRu(names_.slice(1, -1))} до ${names_[names_.length - 1]}`;
}

function describeRu(f: CountfigScene): string {
  const fig = figureOf(f);
  const out: string[] = [];
  const k = f.points.length;
  const shown = [f.letters ? "подписана буквой" : "", f.dots ? "отмечена кружком" : ""].filter(
    Boolean,
  );
  out.push(
    `Фигура из ${k} ${plural(k, "точки", "точек", "точек")}, соединённых прямыми линиями${
      shown.length > 0 ? `; каждая точка ${listRu(shown)}` : ""
    }.`,
  );
  if (!f.letters) out.push("На картинке букв нет; здесь буквы только помогают различать точки.");
  out.push(
    `Точки с координатами (x, y), x вправо, y вниз: ${f.points
      .map((p) => `${p.name} (${say(p.at[0])}, ${say(p.at[1])})`)
      .join(", ")}.`,
  );
  out.push(`Прямые линии: ${lines(f).map(sayLineRu).join("; ")}.`);
  const lonely = alone(fig);
  const loose = f.points.filter((_, i) => lonely[i]).map((p) => p.name);
  if (loose.length > 0)
    out.push(
      `${loose.length === 1 ? "Точка" : "Точки"} ${listRu(loose)} не ${loose.length === 1 ? "лежит" : "лежат"} ни на одной линии.`,
    );
  if (f.highlight)
    out.push(
      `Фигура с вершинами ${listRu(f.highlight.corners)} закрашена в ${
        colorsRu[f.highlight.color ?? "yellow"].m
      } цвет.`,
    );
  return out.join(" ");
}

export const countfig: Kind = {
  kind: "countfig",
  members: ["kind", "points", "segments", "letters", "dots", "highlight", "facts"],
  languages: ["en", "ru"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    const before = problems.length;
    const known = new Map<string, number>();
    list(scene.points, "points", problems, 2, 30).forEach((p, i) => {
      const path = `points[${i}]`;
      if (!isObj(p)) {
        problems.push(`${path}: must be a point, as {"name": "A", "at": [0, 4]}`);
        return;
      }
      only(p, ["name", "at"], path, problems);
      if (typeof p.name !== "string" || !names.test(p.name))
        problems.push(
          `${path}.name: must be a capital letter, maybe with one digit after it, as "A" or "B1"`,
        );
      else if (known.has(p.name))
        problems.push(`${path}.name: ${p.name} names points[${known.get(p.name)}] already`);
      else known.set(p.name, i);
      pointOf(p.at, `${path}.at`, problems, [span, span], 2);
    });
    const pairs = new Map<string, number>();
    list(scene.segments, "segments", problems, 1, 60).forEach((s, i) => {
      const path = `segments[${i}]`;
      if (!Array.isArray(s) || s.length !== 2 || s.some((x) => typeof x !== "string")) {
        problems.push(`${path}: must be the names of the two points it joins, as ["A", "B"]`);
        return;
      }
      const [a, b] = s as [string, string];
      [a, b].forEach((name, k) => {
        if (!known.has(name)) problems.push(`${path}[${k}]: ${name} is no point of the scene`);
      });
      if (a === b) problems.push(`${path}: joins ${a} to itself; a segment joins two points`);
      const key = [a, b].sort(byCodeUnit).join(" ");
      if (pairs.has(key))
        problems.push(`${path}: joins ${a} and ${b} as segments[${pairs.get(key)}] does`);
      else pairs.set(key, i);
    });
    for (const member of ["letters", "dots"])
      if (scene[member] !== undefined && typeof scene[member] !== "boolean")
        problems.push(`${member}: must be true or false`);
    const h = scene.highlight;
    if (h !== undefined) {
      if (!isObj(h)) problems.push('highlight: must be a shape, as {"corners": ["A", "B", "C"]}');
      else {
        only(h, ["corners", "color"], "highlight", problems);
        const seen = new Set<string>();
        list(h.corners, "highlight.corners", problems, 3, 8).forEach((c, i) => {
          if (typeof c !== "string" || !known.has(c))
            problems.push(`highlight.corners[${i}]: must be the name of a point of the scene`);
          else if (seen.has(c)) problems.push(`highlight.corners[${i}]: ${c} is a corner already`);
          else seen.add(c);
        });
        if (h.color !== undefined && !isColor(h.color))
          problems.push(`highlight.color: must be a colour: ${colorNames.join(", ")}`);
      }
    }
    const facts = scene.facts;
    if (facts !== undefined) {
      if (!isObj(facts)) problems.push('facts: must hold counts, as {"triangles": 8}');
      else {
        only(facts, countables, "facts", problems);
        for (const c of countables)
          if (facts[c] !== undefined) int(facts[c], `facts.${c}`, problems, 0, 100000);
      }
    }
    if (problems.length > before) return;

    const f = scene as unknown as CountfigScene;
    const fig = figureOf(f);
    const unit = unitOf(f.points);
    const name = (k: number) => f.points[k]!.name;
    const segName = (s: number) => `segments[${s}] (${f.segments[s]!.join("–")})`;
    for (let i = 0; i < fig.at.length; i++)
      for (let j = 0; j < i; j++) {
        const d = distance(fig.at[i]!, fig.at[j]!) * unit;
        if (d < apart)
          problems.push(
            `points[${i}]: ${name(i)} is ${d < 0.5 ? "in the same place as" : "too close to"} ${name(j)}; keep points at least ${say(apart / unit)} apart`,
          );
      }
    if (problems.length > before) return;
    fig.segs.forEach(([a, b], i) => {
      for (let j = 0; j < i; j++) {
        const [c, d] = fig.segs[j]!;
        const m = meet(c, d, a, b, near);
        if (m.how === "along")
          problems.push(
            `segments[${i}]: runs along ${segName(j)} for a stretch; draw each stretch of a line once`,
          );
        else if (m.how === "point" && fig.at.every((p) => distance(p, m.at) > 2 * near))
          problems.push(
            `${segName(j)} and ${segName(i)} cross at [${say(m.at.x)}, ${say(m.at.y)}], which is no point of the scene; add a point there`,
          );
      }
    });
    fig.at.forEach((p, k) => {
      fig.segs.forEach(([a, b], s) => {
        const d = toSegment(p, a, b);
        if (d > near && d * unit < off)
          problems.push(
            `points[${k}]: ${name(k)} lies close to ${segName(s)} but not on it; put it on that line or farther from it`,
          );
      });
    });
    if (problems.length > before) return;
    for (const { k, ends } of offLine(fig))
      problems.push(
        `points[${k}].at: ${name(k)} is rounded off the straight line from ${name(ends[0])} to ${name(ends[1])}, and the shapes along it would be counted wrongly; give the points of a line places exactly on it, as on triangle paper with its rows 2.6 apart and its points 3`,
      );
    if (problems.length > before) return;
    fig.at.forEach((_, k) => {
      const ways = directions(fig, k)
        .map((a) => ((((a * 180) / Math.PI) % 360) + 360) % 360)
        .sort((x, y) => x - y);
      ways.forEach((a, i) => {
        const next = i + 1 < ways.length ? ways[i + 1]! : ways[0]! + 360;
        if (ways.length > 1 && next - a < narrowest)
          problems.push(
            `points[${k}]: two lines leave ${name(k)} only ${say(next - a)}° apart, too narrow to tell them apart; make it at least ${narrowest}°`,
          );
      });
    });
    if (f.highlight) {
      const corners = f.highlight.corners.map(
        (c) => fig.at[f.points.findIndex((p) => p.name === c)]!,
      );
      const k = corners.length;
      if (crossing(corners, near))
        problems.push(
          "highlight.corners: its sides cross; list the corners in order round the shape",
        );
      else if (area(corners) * unit * unit < 80)
        problems.push("highlight.corners: the shape has no room inside to shade");
      else
        corners.forEach((c, i) => {
          if (!covered(c, corners[(i + 1) % k]!, fig.segs, near))
            problems.push(
              `highlight.corners: its side from ${f.highlight!.corners[i]} to ${f.highlight!.corners[(i + 1) % k]} does not run along the lines of the figure`,
            );
        });
    }
    if (f.letters)
      letterPlaces(f, fig, unit).forEach((spot, k) => {
        if (spot.clear < 2)
          problems.push(
            `points[${k}].name: no room for the letter ${name(k)} beside its point; move the lines near it apart, or leave the letters out`,
          );
      });
    if (problems.length > before || !f.facts) return;
    const counts = countShapes(f);
    for (const c of countables) {
      const given = f.facts[c];
      if (given !== undefined && given !== counts[c])
        problems.push(`facts.${c}: the figure holds ${counts[c]} ${c}, not ${given}`);
    }
  },
  draw(scene: Obj, pen: Pen) {
    const f = scene as unknown as CountfigScene;
    const fig = figureOf(f);
    const unit = unitOf(f.points);
    const px = fig.at.map((p) => ({ x: p.x * unit, y: p.y * unit }));
    const lonely = alone(fig);
    const dotted = (k: number) => f.dots === true || lonely[k] === true;
    const pad = Math.max(outline / 2, ...px.map((_, k) => (dotted(k) ? dotR : 0)));
    const box: Box = {
      x0: Math.min(...px.map((p) => p.x)) - pad,
      y0: Math.min(...px.map((p) => p.y)) - pad,
      x1: Math.max(...px.map((p) => p.x)) + pad,
      y1: Math.max(...px.map((p) => p.y)) + pad,
    };
    const spots = f.letters ? letterPlaces(f, fig, unit) : [];
    spots.forEach((spot, k) => {
      const b = boxAt(spot.at, textWidth(f.points[k]!.name, letterSize) + 2, letterSize * 0.78);
      box.x0 = Math.min(box.x0, b.x0);
      box.y0 = Math.min(box.y0, b.y0);
      box.x1 = Math.max(box.x1, b.x1);
      box.y1 = Math.max(box.y1, b.y1);
    });
    const at = (p: P): P => ({ x: p.x + margin - box.x0, y: p.y + margin - box.y0 });
    if (f.highlight) {
      const corners = f.highlight.corners.map((c) => px[f.points.findIndex((p) => p.name === c)]!);
      pen.el("path", {
        class: "highlight",
        d: poly(corners.map(at)),
        fill: colors[f.highlight.color ?? "yellow"].fill,
      });
    }
    fig.ends.forEach(([a, b]) => {
      pen.el("path", {
        class: "segment",
        d: poly([at(px[a]!), at(px[b]!)], false),
        fill: "none",
        stroke: ink,
        "stroke-width": outline,
        "stroke-linecap": "round",
      });
    });
    px.forEach((p, k) => {
      if (!dotted(k)) return;
      const q = at(p);
      pen.el("circle", { class: "dot", cx: q.x, cy: q.y, r: dotR, fill: ink });
    });
    spots.forEach((spot, k) => {
      const q = at(spot.at);
      pen.text(q.x, q.y, f.points[k]!.name, { size: letterSize });
    });
    return { width: box.x1 - box.x0 + 2 * margin, height: box.y1 - box.y0 + 2 * margin };
  },
  describe(scene: Obj, tongue: Tongue = english) {
    const f = scene as unknown as CountfigScene;
    if (tongue.lang === "ru") return describeRu(f);
    const fig = figureOf(f);
    const out: string[] = [];
    const shown = [f.letters ? "lettered" : "", f.dots ? "marked with a dot" : ""].filter(Boolean);
    out.push(
      `A figure of ${many(f.points.length, "point")} joined by straight lines${
        shown.length > 0 ? `; each point is ${shown.join(" and ")}` : ""
      }.`,
    );
    if (!f.letters)
      out.push("The picture shows no letters; the names here only tell the points apart.");
    out.push(
      `The points, at (x, y) with x to the right and y downward: ${f.points
        .map((p) => `${p.name} (${say(p.at[0])}, ${say(p.at[1])})`)
        .join(", ")}.`,
    );
    out.push(`The straight lines: ${lines(f).map(sayLine).join("; ")}.`);
    const lonely = alone(fig);
    const loose = f.points.filter((_, k) => lonely[k]).map((p) => p.name);
    if (loose.length > 0)
      out.push(`${listOf(loose)} ${loose.length === 1 ? "is a dot" : "are dots"} on no line.`);
    if (f.highlight)
      out.push(
        `The shape with the corners ${listOf(f.highlight.corners)} is shaded ${
          colors[f.highlight.color ?? "yellow"].word
        }.`,
      );
    return out.join(" ");
  },
};
