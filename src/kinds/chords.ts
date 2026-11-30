import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { type Pen, textWidth } from "../pen.ts";
import { int, list, type Obj, only, type Problems, text } from "../read.ts";
import { type ColorName, colorNames, colors, ink, isColor, outline, soft } from "../style.ts";
import { checkThing, drawThing, type Thing, wordOf } from "../things.ts";
import { article, capital, listOf } from "../words.ts";
import {
  type Chord,
  type Crossings,
  crossingAt,
  crossingsOf,
  type Region,
  regionCount,
  regionsOf,
  spot,
} from "./chords-parts.ts";

/**
 * Chords: points on a circle, clockwise from the top, joined by chords. The points stand evenly
 * spaced, or at whole steps of a turn split into `steps` equal steps; they may be lettered, and a
 * thing may stand at each (children at a round table). Chords join two points each, or `all`
 * joins every two. The kind finds exactly which chords cross and where (see chords-parts.ts): a
 * point inside where three chords or more meet is refused unless `meet` says so, and then the
 * words name them. Arcs between neighbouring points may carry their degrees or "?", held to where
 * the points stand; `numbers` writes a number in each region the chords cut the disc into, top
 * down, and the words then say each region's sides, so a count of a region's sides is in them, as
 * a clock's time is in a clock's words. Otherwise the words never count crossings, regions or
 * triangles.
 */
export type ChordEnd = number | string;
export type ArcMark = number | "?" | null;
export type ChordsScene = {
  kind: "chords";
  points: number;
  steps?: number;
  at?: number[];
  labels?: boolean | string[];
  things?: Thing[];
  chords?: [ChordEnd, ChordEnd][];
  all?: boolean;
  meet?: boolean;
  numbers?: boolean;
  arcs?: ArcMark[];
  color?: ColorName;
};

const mostPoints = 12;
const mostSteps = 24;
const mostChords = 28;
const mostNumbered = 30;
const radius = 150;
/** The least gap, in pixels, between two crossings, or a crossing and the circle. */
const apart = 7;
const letters = "ABCDEFGHIJKL";

/** stepsOf is how many equal steps the turn is split into, and the step of each point. */
export function stepsOf(s: ChordsScene): { m: number; at: number[] } {
  return s.steps === undefined
    ? { m: s.points, at: Array.from({ length: s.points }, (_, i) => i) }
    : { m: s.steps, at: s.at! };
}

/** labelsOf are the labels of the points, or none. */
export function labelsOf(s: ChordsScene): string[] | undefined {
  if (s.labels === true) return [...letters.slice(0, s.points)];
  return Array.isArray(s.labels) ? s.labels : undefined;
}

/** chordsOf lists the chords as pairs of point indices, the smaller first, in the scene's order. */
export function chordsOf(s: ChordsScene): Chord[] {
  if (s.all) {
    const out: Chord[] = [];
    for (let i = 0; i < s.points; i++) for (let j = i + 1; j < s.points; j++) out.push([i, j]);
    return out;
  }
  const labels = labelsOf(s) ?? [];
  const index = (e: ChordEnd) => (typeof e === "number" ? e : labels.indexOf(e));
  return (s.chords ?? []).map((c) => {
    const [a, b] = [index(c[0]), index(c[1])];
    return a < b ? [a, b] : [b, a];
  });
}

/** The chords' crossings and regions, as the kind finds them exactly. */
export type ChordsFigure = { chords: Chord[]; crossings: Crossings; regions: number };

/** figureOf finds which chords cross, where three or more meet, and how many regions there are. */
export function figureOf(s: ChordsScene): ChordsFigure {
  const { m, at } = stepsOf(s);
  const chords = chordsOf(s);
  const crossings = crossingsOf(m, at, chords);
  return { chords, crossings, regions: regionCount(chords.length, crossings) };
}

/**
 * numbered lists the regions in the order of their numbers: from the top down, and from left to
 * right where two stand level.
 */
export function numbered(s: ChordsScene): Region[] {
  const { m, at } = stepsOf(s);
  const f = figureOf(s);
  return regionsOf(m, at, f.chords, f.crossings).sort(
    (a, b) =>
      Math.round(a.inside.y * radius) - Math.round(b.inside.y * radius) || a.inside.x - b.inside.x,
  );
}

// --- the check ------------------------------------------------------------------------------------

function checkPlaces(scene: Obj, n: number, problems: Problems): void {
  if ((scene.steps === undefined) !== (scene.at === undefined)) {
    problems.push(
      scene.steps === undefined
        ? "steps: give the steps the turn is split into with at"
        : "at: give the step of each point with steps",
    );
    return;
  }
  if (scene.steps === undefined) return;
  const m = int(scene.steps, "steps", problems, 3, mostSteps);
  const at = list(scene.at, "at", problems, n, n);
  at.forEach((k, i) => {
    const before = problems.length;
    int(k, `at[${i}]`, problems, 0, m - 1);
    if (problems.length > before) return;
    if (i === 0 && k !== 0) problems.push("at[0]: the first point stands at the top, step 0");
    if (i > 0 && typeof at[i - 1] === "number" && (k as number) <= (at[i - 1] as number))
      problems.push(`at[${i}]: the points go clockwise, each at a later step than the one before`);
  });
}

function checkLabels(scene: Obj, n: number, problems: Problems): void {
  if (scene.labels !== undefined && scene.labels !== true) {
    const labels = list(scene.labels, "labels", problems, n, n);
    labels.forEach((l, i) => {
      const t = text(l, `labels[${i}]`, problems, 2);
      if (labels.indexOf(l) !== i) problems.push(`labels[${i}]: "${t}" labels another point too`);
    });
  }
  if (scene.things !== undefined)
    list(scene.things, "things", problems, n, n).forEach((t, i) => {
      checkThing(t, `things[${i}]`, problems);
    });
}

function checkChords(scene: Obj, n: number, problems: Problems): void {
  if (scene.all !== undefined && scene.all !== true)
    problems.push("all: must be true, or left out");
  if (scene.all === true) {
    if (scene.chords !== undefined) problems.push("chords: all joins every two points already");
    if (n * (n - 1) > 2 * mostChords)
      problems.push(`all: at most ${mostChords} chords; every two of ${n} points make more`);
    return;
  }
  if (scene.chords === undefined) return;
  const labels = scene.labels === true ? [...letters.slice(0, n)] : scene.labels;
  const seen = new Set<string>();
  list(scene.chords, "chords", problems, 1, mostChords).forEach((c, i) => {
    const path = `chords[${i}]`;
    if (!Array.isArray(c) || c.length !== 2) {
      problems.push(`${path}: must be two points, by index from 0 or by label, as ["A", "C"]`);
      return;
    }
    const ends = c.map((e, k) => {
      if (typeof e === "string") {
        const at = Array.isArray(labels) ? labels.indexOf(e) : -1;
        if (at < 0) problems.push(`${path}[${k}]: no point is labelled "${e}"`);
        return at;
      }
      const before = problems.length;
      int(e, `${path}[${k}]`, problems, 0, n - 1);
      return problems.length > before ? -1 : (e as number);
    });
    const [a, b] = ends as [number, number];
    if (a < 0 || b < 0) return;
    if (a === b) problems.push(`${path}: a chord joins two different points`);
    const key = `${Math.min(a, b)},${Math.max(a, b)}`;
    if (seen.has(key)) problems.push(`${path}: the same chord is drawn twice`);
    seen.add(key);
  });
}

function checkArcs(s: ChordsScene, problems: Problems): void {
  if (s.arcs === undefined) return;
  const { m, at } = stepsOf(s);
  list(s.arcs, "arcs", problems, s.points, s.points).forEach((a, i) => {
    const path = `arcs[${i}]`;
    if (a === null || a === "?") return;
    const before = problems.length;
    int(a, path, problems, 1, 359);
    if (problems.length > before) return;
    const span = ((at[(i + 1) % s.points]! - at[i]! + m) % m || m) * 360;
    if ((a as number) * m !== span)
      problems.push(
        span % m === 0
          ? `${path}: the arc from point ${i + 1} to the next is ${span / m} degrees as the points stand, not ${a}`
          : `${path}: the arc from point ${i + 1} to the next is no whole number of degrees; mark it null or "?"`,
      );
  });
}

type Box = { x0: number; y0: number; x1: number; y1: number };
const meets = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

/** The layout of a scene: the circle's centre and room round it, and the boxes of its texts. */
type Layout = {
  cx: number;
  cy: number;
  size: number;
  labels: { text: string; x: number; y: number; box: Box }[];
  arcs: { text: string; x: number; y: number; box: Box; i: number }[];
};

function arcText(a: ArcMark): string {
  return a === "?" ? "?" : `${a}°`;
}

function layout(s: ChordsScene): Layout {
  const { m, at } = stepsOf(s);
  const labels = labelsOf(s);
  const things = s.things !== undefined;
  const reach = s.arcs?.some((a) => a !== null) ? 44 : labels ? 34 : things ? 22 : 10;
  const cx = margin + reach + radius;
  const cy = cx;
  const outward = (k: number, r: number) => {
    const p = spot(m, k);
    return { x: cx + p.x * r, y: cy + p.y * r };
  };
  const box = (x: number, y: number, w: number, h: number): Box => ({
    x0: x - w / 2,
    y0: y - h / 2,
    x1: x + w / 2,
    y1: y + h / 2,
  });
  const placed = (labels ?? []).map((t, i) => {
    const p = outward(at[i]!, radius + (things ? 30 : 19));
    const w = textWidth(t, 17) + 4;
    return { text: t, x: p.x, y: p.y, box: box(p.x, p.y, w, 20) };
  });
  const arcs = (s.arcs ?? []).flatMap((a, i) => {
    if (a === null) return [];
    const from = at[i]!;
    const span = (at[(i + 1) % s.points]! - from + m) % m || m;
    const t = arcText(a);
    const w = Math.max(28, textWidth(t, 15) + 12);
    // The tag keeps 6 pixels clear of the circle whichever way it stands from the centre.
    const v = spot(m, from + span / 2);
    const p = outward(from + span / 2, radius + 6 + Math.abs(v.x) * (w / 2) + Math.abs(v.y) * 12);
    return [{ text: t, x: p.x, y: p.y, box: box(p.x, p.y, w, 24), i }];
  });
  return { cx, cy, size: 2 * cx, labels: placed, arcs };
}

function checkDrawing(s: ChordsScene, problems: Problems): void {
  const { m, at } = stepsOf(s);
  const f = figureOf(s);
  const many = f.crossings.points.filter((p) => p.length > 2);
  if (many.length > 0 && s.meet !== true)
    problems.push(
      `chords: ${many.map((p) => listOf(p.map((c) => chordName(s, f.chords[c]!)))).join("; ")} pass through one point inside; say so with meet: true, or move a point`,
    );
  if (many.length === 0 && s.meet === true)
    problems.push("meet: no three chords pass through one point; leave meet out");
  const ends = at.map((k) => spot(m, k));
  const where = f.crossings.points.map((p) => crossingAt(ends, f.chords[p[0]!]!, f.chords[p[1]!]!));
  where.forEach((p, i) => {
    if ((1 - Math.hypot(p.x, p.y)) * radius < apart)
      problems.push(
        `chords: ${f.crossings.points[i]!.map((c) => chordName(s, f.chords[c]!)).join(" and ")} cross too near the circle to see; move their points apart`,
      );
    for (let j = 0; j < i; j++)
      if (Math.hypot(p.x - where[j]!.x, p.y - where[j]!.y) * radius < apart)
        problems.push(
          `chords: two crossings stand too near to tell apart, of ${f.crossings.points[j]!.map((c) => chordName(s, f.chords[c]!)).join(" and ")} and of ${f.crossings.points[i]!.map((c) => chordName(s, f.chords[c]!)).join(" and ")}; move a point`,
        );
  });
  if (s.things !== undefined)
    at.forEach((k, i) => {
      const next = at[(i + 1) % s.points]!;
      const gap = ((next - k + m) % m || m) / m;
      if (2 * radius * Math.sin(Math.PI * gap) < 42)
        problems.push(`at[${i}]: things at neighbouring points this close overlap; space them out`);
    });
  const lay = layout(s);
  const boxes = [...lay.labels.map((l) => l.box), ...lay.arcs.map((a) => a.box)];
  const names = [
    ...lay.labels.map((_, i) => `labels[${i}]`),
    ...lay.arcs.map((a) => `arcs[${a.i}]`),
  ];
  boxes.forEach((b, i) => {
    for (let j = 0; j < i; j++)
      if (meets(b, boxes[j]!))
        problems.push(`${names[i]}: overlaps ${names[j]}; space the points out`);
  });
  if (problems.length > 0 || s.numbers !== true) return;
  const regions = numbered(s);
  if (regions.length !== f.regions)
    problems.push("numbers: the regions are too thin to number; move the points apart");
  if (regions.length > mostNumbered)
    problems.push(`numbers: at most ${mostNumbered} regions are numbered; draw fewer chords`);
  regions.forEach((r, i) => {
    if (r.room * radius < (i + 1 >= 10 ? 12 : 9.5))
      problems.push(`numbers: region ${i + 1} is too small for its number; draw fewer chords`);
  });
}

// --- the words ------------------------------------------------------------------------------------

const ordinals = ["1st", "2nd", "3rd"];
const ordinal = (k: number) => ordinals[k - 1] ?? `${k}th`;

function pointName(s: ChordsScene, i: number): string {
  const labels = labelsOf(s);
  return labels ? labels[i]! : `the ${ordinal(i + 1)} point`;
}

/** chordName names a chord: AC when the labels are single letters, else by its two ends. */
export function chordName(s: ChordsScene, [a, b]: Chord): string {
  const labels = labelsOf(s);
  if (labels?.every((l) => [...l].length === 1)) return `${labels[a]}${labels[b]}`;
  if (labels) return `${labels[a]}–${labels[b]}`;
  return `${ordinal(a + 1)}–${ordinal(b + 1)}`;
}

function sayPoints(s: ChordsScene): string {
  const labels = labelsOf(s);
  const { m, at } = stepsOf(s);
  const gaps = new Set(at.map((k, i) => (at[(i + 1) % s.points]! - k + m) % m));
  const even = gaps.size === 1 ? "evenly spaced" : "not evenly spaced";
  const head = `A circle with ${s.points} points on it, ${even}`;
  let named = "";
  if (s.labels === true)
    named = ` and lettered ${letters[0]} to ${letters[s.points - 1]} clockwise from the top`;
  else if (labels) named = ` and labelled ${listOf(labels)} clockwise from the top`;
  else named = ", the 1st at the top and the others clockwise from it";
  const things = s.things
    ? ` At the points, in that order: ${s.things.map((t) => sayThing(t)).join("; ")}.`
    : "";
  return `${head}${named}.${things}`;
}

function sayThing(t: Thing): string {
  return typeof t === "object" && "ask" in t ? "a question mark" : article(wordOf(t));
}

function sayChords(s: ChordsScene, f: ChordsFigure): string {
  const color = colors[s.color ?? "blue"].word;
  if (s.all)
    return `Every two of the points are joined by ${article(`${color} chord`)}, ${f.chords.length} chords in all.`;
  if (f.chords.length === 0) return "No chords are drawn.";
  const names = f.chords.map((c) => chordName(s, c));
  const one = f.chords.length === 1;
  return `${capital(`${f.chords.length} ${color} chord${one ? " is" : "s are"} drawn`)}: ${listOf(names)}.`;
}

function sayMeet(s: ChordsScene, f: ChordsFigure): string {
  return f.crossings.points
    .filter((p) => p.length > 2)
    .map(
      (p) =>
        ` Chords ${listOf(p.map((c) => chordName(s, f.chords[c]!)))} pass through one point inside the circle.`,
    )
    .join("");
}

function sayArcs(s: ChordsScene): string {
  if (!s.arcs?.some((a) => a !== null)) return "";
  const said = s.arcs.flatMap((a, i) =>
    a === null
      ? []
      : [
          `from ${pointName(s, i)} to ${pointName(s, (i + 1) % s.points)}, ${a === "?" ? "a question mark" : `${a}°`}`,
        ],
  );
  return ` Arcs between neighbouring points are marked, clockwise: ${said.join("; ")}.`;
}

function sayNumbers(s: ChordsScene, f: ChordsFigure): string {
  if (!s.numbers) return "";
  const regions = numbered(s);
  const said = regions.map((r, i) => {
    const lines = r.sides
      .flatMap((side) => ("chord" in side ? [chordName(s, f.chords[side.chord]!)] : []))
      .sort((a, b) => a.localeCompare(b));
    const arcs = r.sides.flatMap((side) =>
      "arc" in side ? [`from ${pointName(s, side.arc[0])} to ${pointName(s, side.arc[1])}`] : [],
    );
    const parts = [
      ...(lines.length > 0 ? [`${lines.length === 1 ? "chord" : "chords"} ${listOf(lines)}`] : []),
      ...(arcs.length > 0
        ? [`the ${arcs.length === 1 ? "arc" : "arcs"} ${arcs.join(" and ")}`]
        : []),
    ];
    return `region ${i + 1}, bounded by ${listOf(parts)}`;
  });
  return ` The regions inside the circle are numbered from the top down, left to right where level: ${said.join("; ")}.`;
}

// --- the drawing ----------------------------------------------------------------------------------

function drawTag(pen: Pen, x: number, y: number, w: number, words: string): void {
  pen.el("rect", {
    x: x - w / 2,
    y: y - 12,
    width: w,
    height: 24,
    rx: 8,
    fill: "#ffffff",
    stroke: ink,
    "stroke-width": 1.5,
    class: "arc",
  });
  pen.text(x, y, words, { size: 15, weight: 600 });
}

export const chords: Kind = {
  kind: "chords",
  members: [
    "kind",
    "points",
    "steps",
    "at",
    "labels",
    "things",
    "chords",
    "all",
    "meet",
    "numbers",
    "arcs",
    "color",
  ],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    const before = problems.length;
    const n = int(scene.points, "points", problems, 2, mostPoints);
    if (problems.length > before) return;
    checkPlaces(scene, n, problems);
    checkLabels(scene, n, problems);
    checkChords(scene, n, problems);
    if (scene.meet !== undefined && scene.meet !== true)
      problems.push("meet: must be true, or left out");
    if (scene.numbers !== undefined && scene.numbers !== true)
      problems.push("numbers: must be true, or left out");
    if (scene.color !== undefined && !isColor(scene.color))
      problems.push(`color: must be a colour: ${colorNames.join(", ")}`);
    if (scene.steps !== undefined && typeof scene.steps === "number" && scene.steps < n)
      problems.push(`steps: at least ${n}, one for each point`);
    if (scene.numbers === true) {
      if (scene.labels === undefined)
        problems.push("numbers: the words name a region by its sides; label the points");
      if (scene.all !== true && scene.chords === undefined)
        problems.push("numbers: there are no chords to cut the circle into regions");
    }
    if (problems.length > before) return;
    const s = scene as unknown as ChordsScene;
    checkArcs(s, problems);
    if (problems.length > before) return;
    checkDrawing(s, problems);
  },
  draw(scene: Obj, pen: Pen) {
    const s = scene as unknown as ChordsScene;
    const { m, at } = stepsOf(s);
    const lay = layout(s);
    const f = figureOf(s);
    const p = (k: number) => {
      const v = spot(m, k);
      return { x: lay.cx + v.x * radius, y: lay.cy + v.y * radius };
    };
    pen.el("circle", {
      cx: lay.cx,
      cy: lay.cy,
      r: radius,
      fill: soft,
      stroke: ink,
      "stroke-width": outline,
      class: "circle",
    });
    const color = colors[s.color ?? "blue"].fill;
    for (const [a, b] of f.chords) {
      const [u, w] = [p(at[a]!), p(at[b]!)];
      pen.el("line", {
        x1: u.x,
        y1: u.y,
        x2: w.x,
        y2: w.y,
        stroke: color,
        "stroke-width": 3,
        "stroke-linecap": "round",
        class: "chord",
      });
    }
    if (s.numbers)
      numbered(s).forEach((r, i) => {
        pen.add('<g class="number">');
        pen.text(lay.cx + r.inside.x * radius, lay.cy + r.inside.y * radius, String(i + 1), {
          size: 15,
          weight: 700,
        });
        pen.add("</g>");
      });
    at.forEach((k, i) => {
      const v = p(k);
      const thing = s.things?.[i];
      if (thing !== undefined) {
        pen.el("circle", {
          cx: v.x,
          cy: v.y,
          r: 19,
          fill: "#ffffff",
          stroke: ink,
          "stroke-width": 2,
          class: "point",
        });
        drawThing(pen, thing, v.x, v.y, 28);
      } else pen.el("circle", { cx: v.x, cy: v.y, r: 5.5, fill: ink, class: "point" });
    });
    for (const l of lay.labels) pen.text(l.x, l.y, l.text, { size: 17, weight: 600 });
    for (const a of lay.arcs) drawTag(pen, a.x, a.y, a.box.x1 - a.box.x0, a.text);
    return { width: lay.size, height: lay.size };
  },
  describe(scene: Obj) {
    const s = scene as unknown as ChordsScene;
    const f = figureOf(s);
    return `${sayPoints(s)} ${sayChords(s, f)}${sayMeet(s, f)}${sayArcs(s)}${sayNumbers(s, f)}`;
  },
};
