import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, type Tongue } from "../lang.ts";
import type { Pen } from "../pen.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems } from "../read.ts";
import { colorsRu, listRu } from "../ru.ts";
import { type ColorName, colorNames, colors, ink, isColor, outline } from "../style.ts";
import { poly } from "../svg.ts";
import { article, capital, listOf } from "../words.ts";
import { mix } from "./cubes.ts";
import {
  build,
  type Counts,
  type Cut,
  clip,
  cornerPlane,
  countsOf,
  facesWith,
  fraction,
  type Grid,
  holds,
  isEdge,
  level,
  nameOf,
  onEdge,
  onFace,
  type Plane,
  type PolyShape,
  pieces,
  planeThrough,
  polyShapes,
  type Q,
  rat,
  real,
  type ShapeName,
  type Solid,
  shapeNames,
  sideOf,
  type V,
  vsame,
} from "./sections-parts.ts";
import { q } from "./solids.ts";

/**
 * Sections: one solid in oblique projection, as solids draws it — a cube, a cuboid, an upright
 * prism or pyramid on a regular base of 3, 4 or 6 sides, a cylinder or a cone — with its hidden
 * edges dashed, cut. A plane `cut` goes through three points, corners by their letters or points
 * marked on edges, or level at a part of the height; a cylinder or a cone may be cut upright
 * through its axis, and a cylinder by a slanting plane. The solid is then drawn as glass and the
 * cut face shaded. Or `corners` cuts corners off, each by the plane through the points a part of
 * the way along its edges, and the solid is drawn as what is left.
 *
 * A cut `through` three points with `hidden` true is not drawn, so that a task may ask for it: the
 * picture is the whole solid, as glass, with its points, and the words say the plane and that it is
 * not drawn. `lines` are one to four pairs of letters, corners' or points', each a straight line
 * drawn across the face that holds both, or along their edge, bold, and dashed where the face is out
 * of sight; refused where no face holds both, and on a solid with its corners cut off.
 *
 * The kind computes the cut exactly, on a grid of rational corners (see sections-parts.ts): the
 * corners of the cut face, the name of its shape, and the faces, edges and corners of the solid
 * and of each piece, which figureOf gives the solver. It refuses a plane that only touches the
 * solid or holds one of its faces, a cut face seen edge on, and corner cuts that would meet. The
 * words say the solid, its letters, its points, its lines and how it is cut, never a count, the
 * cut's shape or an angle.
 */
export const shapes = [...polyShapes, "cylinder", "cone"] as const;
export type SectionsShape = (typeof shapes)[number];
export type PointMark = { label: string; on: [string, string]; at?: string };
export type SectionCut =
  | { through: [string, string, string]; hidden?: true }
  | { level: string }
  | { upright: true }
  | { slant: true };
export type SectionsScene = {
  kind: "sections";
  shape: SectionsShape;
  size?: number | number[];
  sides?: number;
  letters?: boolean;
  points?: PointMark[];
  corners?: { at: string; of?: string[] };
  cut?: SectionCut;
  lines?: [string, string][];
  color?: ColorName;
};

const mostSize = 8;
const mostPoints = 4;
const mostLines = 4;
const roomWide = 560;
const roomHigh = 300;
const biggest = 60;
/** The room round the solid for its letters. */
const pad = 24;
const letterSize = 17;
/** The least room between a letter's middle and a line, a dot or another letter. */
const clearance = 7;
const round = 72;
/** How wide a line of `lines` is, so that one along an edge shows. */
const bold = 5;

const defaults: Record<string, number[]> = {
  cube: [4],
  cuboid: [6, 4, 3],
  "prism 3": [4, 5],
  "prism 4": [4, 5],
  "prism 6": [3, 5],
  "pyramid 3": [5, 5],
  "pyramid 4": [5, 4],
  "pyramid 6": [3, 5],
  cylinder: [4, 5],
  cone: [4, 5],
};

/** cutHidden tells whether the cut of a scene is told and not drawn. */
const cutHidden = (s: SectionsScene) =>
  s.cut !== undefined && "through" in s.cut && s.cut.hidden === true;

const isPoly = (s: SectionsScene) => (polyShapes as readonly string[]).includes(s.shape);

/** sidesOf is how many sides a prism's or a pyramid's base has. */
export const sidesOf = (s: SectionsScene) => s.sides ?? (s.shape === "pyramid" ? 4 : 3);

/** sizeOf is the size of a solid, as the scene gives it or by default. */
export function sizeOf(s: SectionsScene): number[] {
  if (s.size !== undefined) return typeof s.size === "number" ? [s.size] : s.size;
  const key = s.shape === "prism" || s.shape === "pyramid" ? `${s.shape} ${sidesOf(s)}` : s.shape;
  return defaults[key]!;
}

/** solidOf is the solid with flat faces of a scene, whole, before any corner is cut off. */
export function solidOf(s: SectionsScene): Solid {
  return build(s.shape as PolyShape, sidesOf(s), sizeOf(s));
}

/** pointAt is the point a reference names: a corner by its letter, or a point marked on an edge. */
export function pointAt(s: SectionsScene, solid: Solid, ref: string): V | undefined {
  const corner = solid.names.indexOf(ref);
  if (corner >= 0) return solid.points[corner];
  const mark = (s.points ?? []).find((m) => m.label === ref);
  if (!mark) return undefined;
  const [a, b] = mark.on.map((l) => solid.names.indexOf(l));
  return onEdge(solid, a!, b!, fraction(mark.at ?? "1/2")!);
}

/** What the kind finds of a scene: the solid as cut, its counts, and the cut and its pieces. */
export type SectionsFigure = {
  /** The solid with flat faces, its corners cut off if they are. */
  solid?: Solid;
  counts?: Counts;
  /** The plane of the cut, and the piece on each side of it with the face the cut made. */
  plane?: Plane;
  pieces?: [Cut, Cut];
  /** The cut face, its corners in order, of a solid with flat faces or a straight-sided one. */
  face?: V[];
  grid?: Grid;
  /** The name of the cut face's shape, and every name that is true of it. */
  name?: ShapeName;
  names?: ShapeName[];
};

/** roundFace is the cut face of a cylinder or a cone cut upright, a rectangle or a triangle. */
function roundFace(s: SectionsScene): V[] {
  const [across, h] = sizeOf(s) as [number, number];
  const r = rat(across, 2);
  const v = (x: number | Q, z: number): V => [typeof x === "number" ? rat(x) : x, r, rat(z)];
  if (s.shape === "cone") return [v(0, 0), v(across, 0), v(r, h)];
  return [v(0, 0), v(across, 0), v(across, h), v(0, h)];
}

/** figureOf computes what a checked scene shows, exactly. */
export function figureOf(s: SectionsScene): SectionsFigure {
  if (!isPoly(s)) {
    const cut = s.cut!;
    if ("upright" in cut) {
      const face = roundFace(s);
      return {
        face,
        grid: "square",
        name: nameOf("square", face),
        names: shapeNames.filter((name) => holds("square", face, name)),
      };
    }
    return "slant" in cut
      ? { name: "ellipse", names: ["ellipse"] }
      : { name: "circle", names: ["circle", "ellipse"] };
  }
  const whole = solidOf(s);
  let solid = whole;
  if (s.corners) {
    const at = fraction(s.corners.at)!;
    const cut = s.corners.of ?? whole.names;
    const planes = cut.map((l) => cornerPlane(whole, whole.names.indexOf(l), at)!);
    for (const plane of planes) solid = clip(solid, plane).piece;
  }
  const out: SectionsFigure = { solid, counts: countsOf(solid), grid: solid.grid };
  if (!s.cut) return out;
  const plane = planeOf(s, solid);
  if (!plane) return out;
  const both = pieces(solid, plane);
  const face = both[0].face.map((i) => both[0].piece.points[i]!);
  return {
    ...out,
    plane,
    pieces: both,
    face,
    name: nameOf(solid.grid, face),
    names: shapeNames.filter((name) => holds(solid.grid, face, name)),
  };
}

/** linesOn lists the lines of a scene that lie in the plane of its cut, by their places. */
export function linesOn(s: SectionsScene, f: SectionsFigure): number[] {
  const { solid, plane } = f;
  if (!solid || !plane) return [];
  return (s.lines ?? []).flatMap((line, i) =>
    line.every((ref) => sideOf(plane, pointAt(s, solid, ref)!) === 0) ? [i] : [],
  );
}

/** planeOf is the plane of a cut of a solid with flat faces, undefined for three points in a line. */
function planeOf(s: SectionsScene, solid: Solid): Plane | undefined {
  const cut = s.cut!;
  if ("level" in cut) {
    const h = sizeOf(s)[s.shape === "cube" ? 0 : s.shape === "cuboid" ? 2 : 1]!;
    return level(rat(fraction(cut.level)!.n * BigInt(h), fraction(cut.level)!.d));
  }
  const [a, b, c] = (cut as { through: string[] }).through.map((r) => pointAt(s, solid, r)!);
  return planeThrough(a!, b!, c!);
}

/** pieceOf is the piece of a cut that holds a corner, by its letter: 0 or 1, -1 for none. */
export function pieceOf(f: SectionsFigure, letter: string): number {
  const i = f.solid!.names.indexOf(letter);
  if (i < 0) return -1;
  const side = sideOf(f.plane!, f.solid!.points[i]!);
  return side > 0 ? 0 : side < 0 ? 1 : -1;
}

// Checking.

function checkSize(s: Obj, shape: SectionsShape, problems: Problems): void {
  if (s.size === undefined) return;
  const many = shape === "cube" ? 1 : shape === "cuboid" ? 3 : 2;
  const what =
    shape === "cube"
      ? "the length of its edge"
      : shape === "cuboid"
        ? "[width, depth, height]"
        : shape === "cylinder" || shape === "cone"
          ? "[across, height]"
          : "[side of the base, height]";
  const values = typeof s.size === "number" && many === 1 ? [s.size] : s.size;
  if (!Array.isArray(values) || values.length !== many) {
    problems.push(`size: must be ${what}, whole numbers from 1 to ${mostSize}`);
    return;
  }
  values.forEach((v, i) => {
    int(v, many === 1 ? "size" : `size[${i}]`, problems, 1, mostSize);
  });
  if (shape === "cone" && 4 * (values[1] as number) < (values[0] as number))
    problems.push(
      "size: a cone this flat cannot be drawn; make it at least a quarter as tall as it is wide",
    );
}

function checkPoints(s: Obj, names: readonly string[], problems: Problems): void {
  if (s.points === undefined) return;
  const seen: string[] = [];
  list(s.points, "points", problems, 1, mostPoints).forEach((m, i) => {
    const path = `points[${i}]`;
    if (!isObj(m)) {
      problems.push(`${path}: must be a point on an edge, as {"label": "M", "on": ["A", "B"]}`);
      return;
    }
    only(m, ["label", "on", "at"], path, problems, "a point");
    if (typeof m.label !== "string" || !/^[A-Z][0-9]?$/.test(m.label))
      problems.push(`${path}.label: must be a capital letter, with a digit or not`);
    else if (names.includes(m.label))
      problems.push(`${path}.label: ${m.label} is a corner's letter`);
    else if (seen.includes(m.label)) problems.push(`${path}.label: another point is ${m.label}`);
    else seen.push(m.label);
    if (m.at !== undefined && !fraction(m.at))
      problems.push(`${path}.at: must be a part of the edge, as "1/3", below 1, at most twelfths`);
    if (!Array.isArray(m.on) || m.on.length !== 2 || m.on.some((l) => !names.includes(l as string)))
      problems.push(`${path}.on: must be two corners' letters, as ["A", "B"]`);
  });
}

function checkCut(s: Obj, shape: SectionsShape, refs: readonly string[], problems: Problems): void {
  const cut = s.cut;
  if (!isObj(cut)) {
    problems.push('cut: must be a cut, as {"through": ["A", "C", "F"]} or {"level": "1/2"}');
    return;
  }
  const kinds = ["through", "level", "upright", "slant"].filter((k) => k in cut);
  only(cut, ["through", "level", "upright", "slant", "hidden"], "cut", problems, "a cut");
  if (kinds.length !== 1) {
    problems.push("cut: must be one of through, level, upright and slant");
    return;
  }
  const how = kinds[0]!;
  const poly = (polyShapes as readonly string[]).includes(shape);
  if (how === "through") {
    if (!poly) problems.push(`cut.through: ${article(shape)} is cut level, upright or slanting`);
    else if (
      !Array.isArray(cut.through) ||
      cut.through.length !== 3 ||
      new Set(cut.through).size !== 3 ||
      cut.through.some((r) => !refs.includes(r as string))
    )
      problems.push("cut.through: must be three different corners or points, by their letters");
  }
  if (cut.hidden !== undefined && (cut.hidden !== true || how !== "through"))
    problems.push("cut.hidden: true, for a cut through three points that is not drawn");
  if (how === "level" && !fraction(cut.level))
    problems.push('cut.level: must be a part of the height, as "1/2", below 1, at most twelfths');
  if (how === "upright" && (cut.upright !== true || (shape !== "cylinder" && shape !== "cone")))
    problems.push("cut.upright: true, for a cylinder or a cone, cut through its axis");
  if (how === "slant" && (cut.slant !== true || shape !== "cylinder"))
    problems.push("cut.slant: true, for a cylinder, cut by a slanting plane");
}

function checkLines(s: Obj, refs: readonly string[], problems: Problems): void {
  const seen: string[] = [];
  list(s.lines, "lines", problems, 1, mostLines).forEach((line, i) => {
    const ends = Array.isArray(line) ? (line as unknown[]) : [];
    if (ends.length !== 2 || ends[0] === ends[1] || ends.some((r) => !refs.includes(r as string))) {
      problems.push(
        `lines[${i}]: must be two different corners or points, by their letters, as ["A", "F"]`,
      );
      return;
    }
    const key = [...(ends as string[])].sort().join(" ");
    if (seen.includes(key))
      problems.push(`lines[${i}]: ${key.replace(" ", " to ")} is drawn already`);
    seen.push(key);
  });
}

/** checkSpans refuses a line that no one face of the solid carries. */
function checkSpans(s: SectionsScene, solid: Solid, problems: Problems): void {
  (s.lines ?? []).forEach(([a, b], i) => {
    const [p, r] = [pointAt(s, solid, a)!, pointAt(s, solid, b)!];
    if (vsame(p, r)) problems.push(`lines[${i}]: ${a} and ${b} are one point of the solid`);
    else if (facesWith(solid, p, r).length === 0)
      problems.push(
        `lines[${i}]: no face holds both ${a} and ${b}; the line would run inside the solid`,
      );
  });
}

function checkCorners(s: Obj, names: readonly string[], problems: Problems): void {
  const c = s.corners;
  if (!isObj(c)) {
    problems.push('corners: must be the part of the edges to cut off, as {"at": "1/3"}');
    return;
  }
  only(c, ["at", "of"], "corners", problems, "corners");
  const at = fraction(c.at);
  if (!at || at.n * 2n > at.d)
    problems.push('corners.at: must be a part of the edges, as "1/3", at most a half');
  if (c.of !== undefined) {
    const of = list(c.of, "corners.of", problems, 1, names.length);
    of.forEach((l, i) => {
      if (!names.includes(l as string))
        problems.push(`corners.of[${i}]: must be a corner's letter, ${listOf([...names])}`);
      else if (of.indexOf(l) < i) problems.push(`corners.of[${i}]: ${l} is cut off already`);
    });
  }
}

/** checkFigure refuses a cut the kind would compute or draw wrong: in a line, along a face, edge on. */
function checkFigure(s: SectionsScene, problems: Problems): void {
  const solid = solidOf(s);
  const cut = s.cut;
  if (cut && "through" in cut) {
    const plane = planeOf(s, solid);
    if (!plane) {
      problems.push(
        `cut.through: ${listOf(cut.through)} stand in a line; a plane needs three apart`,
      );
      return;
    }
    if (onFace(solid, plane)) {
      problems.push(
        `cut.through: the plane through ${listOf(cut.through)} holds a face of the solid`,
      );
      return;
    }
  }
  const f = figureOf(s);
  for (const k of s.points ?? []) {
    const [a, b] = k.on.map((l) => solid.names.indexOf(l));
    if (!isEdge(solid, a!, b!))
      problems.push(`points: ${k.label} is on ${k.on.join("")}, which is not an edge of the solid`);
  }
  if (f.solid && problems.length === 0) checkSpans(s, f.solid, problems);
  if (f.face && f.grid && isPoly(s) && !cutHidden(s)) {
    const pts = f.face.map((p) => real(f.grid!, p));
    const [a, b, c] = [pts[0]!, pts[1]!, pts[2]!];
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const nrm = [
      u[1]! * w[2]! - u[2]! * w[1]!,
      u[2]! * w[0]! - u[0]! * w[2]!,
      u[0]! * w[1]! - u[1]! * w[0]!,
    ];
    const len = Math.hypot(...nrm) * Math.hypot(q, 1, q);
    if (Math.abs(q * nrm[0]! - nrm[1]! + q * nrm[2]!) / len < 0.08)
      problems.push("cut: the cut face would be seen edge on, as a line; cut through other points");
  }
  if (f.solid) {
    const drawn = drawingOf(s);
    if (drawn.edgeOn)
      problems.push("size: a face of the solid would be seen edge on; change its size");
    if (drawn.crowded)
      problems.push(`letters: ${drawn.crowded}; make the solid bigger or mark fewer points`);
  }
}

// Drawing.

type Page = { x: number; y: number };

/** A face of a solid as drawn: its corners on the page, in sight or not, and its light. */
type FaceDrawn = { pts: Page[]; shown: boolean; light: number; corners: number[] };

type Drawing = {
  width: number;
  height: number;
  at: (p: [number, number, number]) => Page;
  faces: FaceDrawn[];
  /** The edges, each with its corners and whether either face beside it is in sight. */
  edges: { a: number; b: number; shown: boolean }[];
  corners: Page[];
  centre: Page;
  /** The cut face of a solid with flat faces, on the page; empty where it is not drawn. */
  section: Page[];
  /** The lines drawn on its faces, each in sight or not. */
  lines: { ends: [Page, Page]; shown: boolean }[];
  edgeOn: boolean;
  crowded?: string;
  scale: number;
};

/** The way toward the eye: right, to the front, and up. */
const eye: [number, number, number] = [q, -1, q];
/** Where the light comes from: the front left, above. */
const light: [number, number, number] = [-0.3, -0.5, 0.8];

const dot3 = (a: readonly number[], b: readonly number[]) =>
  a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
const unit = (a: readonly number[]) => {
  const l = Math.hypot(a[0]!, a[1]!, a[2]!) || 1;
  return [a[0]! / l, a[1]! / l, a[2]! / l];
};

/** extentOf is the box a solid fills on the page, in units, before scaling. */
function project(p: readonly number[]): { x: number; u: number } {
  return { x: p[0]! + q * p[1]!, u: p[2]! + q * p[1]! };
}

/** pointsOf lists the points of a solid in space, to fit it on the page. */
function outlineOf(s: SectionsScene): [number, number, number][] {
  if (isPoly(s)) {
    const solid = solidOf(s);
    return solid.points.map((p) => real(solid.grid, p));
  }
  const [across, h] = sizeOf(s) as [number, number];
  const r = across / 2;
  return Array.from({ length: round }, (_, k) => {
    const t = (2 * Math.PI * k) / round;
    return [r + r * Math.cos(t), r + r * Math.sin(t), 0] as [number, number, number];
  }).flatMap((p) => [p, [p[0], p[1], h] as [number, number, number]]);
}

/** labelled tells whether the scene writes letters round the solid. */
const labelled = (s: SectionsScene) => s.letters === true;

function drawingOf(s: SectionsScene): Drawing {
  const pts = outlineOf(s);
  const flat = pts.map((p) => project(p));
  const x0 = Math.min(...flat.map((p) => p.x));
  const x1 = Math.max(...flat.map((p) => p.x));
  const u0 = Math.min(...flat.map((p) => p.u));
  const u1 = Math.max(...flat.map((p) => p.u));
  const scale = Math.min(biggest, roomWide / (x1 - x0), roomHigh / (u1 - u0));
  const room = labelled(s) ? pad : 0;
  const at = (p: readonly number[]): Page => {
    const f = project(p);
    return { x: margin + room + (f.x - x0) * scale, y: margin + room + (u1 - f.u) * scale };
  };
  const base: Drawing = {
    width: 2 * (margin + room) + (x1 - x0) * scale,
    height: 2 * (margin + room) + (u1 - u0) * scale,
    at,
    faces: [],
    edges: [],
    corners: [],
    centre: at([0, 0, 0]),
    section: [],
    lines: [],
    edgeOn: false,
    scale,
  };
  if (!isPoly(s)) return base;
  const figure = figureOf(s);
  const solid = figure.solid!;
  const real3 = solid.points.map((p) => real(solid.grid, p));
  const mid = [0, 1, 2].map((k) => real3.reduce((m, p) => m + p[k]!, 0) / real3.length);
  let edgeOn = false;
  const faces = solid.faces.map((cycle) => {
    const ps = cycle.map((i) => real3[i]!);
    const nrm = [0, 0, 0];
    ps.forEach((p, k) => {
      const r = ps[(k + 1) % ps.length]!;
      nrm[0]! += (p[1] - r[1]) * (p[2] + r[2]);
      nrm[1]! += (p[2] - r[2]) * (p[0] + r[0]);
      nrm[2]! += (p[0] - r[0]) * (p[1] + r[1]);
    });
    const c = [0, 1, 2].map((k) => ps.reduce((m, p) => m + p[k]!, 0) / ps.length);
    const out = dot3(nrm, [c[0]! - mid[0]!, c[1]! - mid[1]!, c[2]! - mid[2]!]) < 0;
    const u = unit(out ? nrm.map((x) => -x) : nrm);
    const toward = dot3(u, unit(eye));
    if (Math.abs(toward) < 1e-6) edgeOn = true;
    return {
      pts: ps.map((p) => at(p)),
      shown: toward > 0,
      light: dot3(u, unit(light)),
      corners: cycle,
    };
  });
  const edges = new Map<string, { a: number; b: number; shown: boolean }>();
  faces.forEach((f) => {
    f.corners.forEach((a, k) => {
      const b = f.corners[(k + 1) % f.corners.length]!;
      const key = a < b ? `${a}-${b}` : `${b}-${a}`;
      const was = edges.get(key);
      edges.set(key, {
        a: Math.min(a, b),
        b: Math.max(a, b),
        shown: (was?.shown ?? false) || f.shown,
      });
    });
  });
  const corners = real3.map((p) => at(p));
  const centre = at(mid);
  const cut = cutHidden(s) ? undefined : figure.pieces?.[0];
  const section = cut ? cut.face.map((i) => at(real(solid.grid, cut.piece.points[i]!))) : [];
  const lines = (s.lines ?? []).map((line) => {
    const [a, b] = line.map((ref) => pointAt(s, solid, ref)!) as [V, V];
    return {
      ends: [at(real(solid.grid, a)), at(real(solid.grid, b))] as [Page, Page],
      shown: facesWith(solid, a, b).some((i) => faces[i]!.shown),
    };
  });
  const drawing = {
    ...base,
    faces,
    edges: [...edges.values()],
    corners,
    centre,
    section,
    lines,
    edgeOn,
  };
  const crowded = tagsOf(s, drawing).crowded;
  return crowded === undefined ? drawing : { ...drawing, crowded };
}

/** marksOf lists the points marked on edges, each with its dot on the page. */
function marksOf(s: SectionsScene, d: Drawing): { label: string; dot: Page }[] {
  const solid = solidOf(s);
  return (s.points ?? []).map((m) => ({
    label: m.label,
    dot: d.at(real(solid.grid, pointAt(s, solid, m.label)!)),
  }));
}

/** far is how far a point stands from a segment. */
function far(p: Page, a: Page, b: Page): number {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const l = dx * dx + dy * dy;
  const t = l === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l));
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}

/** A letter on the page: where it stands, and the dot it names. */
type Tag = { label: string; at: Page; dot: Page };

/**
 * tagsOf places the letters of the corners a cut leaves and of the points marked, each at the spot
 * round its dot clearest of every line, every dot and every letter placed before it, and names the
 * first letter that finds no spot clear enough to read.
 */
function tagsOf(s: SectionsScene, d: Drawing): { tags: Tag[]; crowded?: string } {
  if (!labelled(s)) return { tags: [] };
  const solid = figureOf(s).solid!;
  const lines: [Page, Page][] = d.edges.map((e) => [d.corners[e.a]!, d.corners[e.b]!]);
  d.section.forEach((p, k) => {
    lines.push([p, d.section[(k + 1) % d.section.length]!]);
  });
  for (const line of d.lines) lines.push(line.ends);
  const wanted = [
    ...solid.names.flatMap((label, i) => (label ? [{ label, dot: d.corners[i]! }] : [])),
    ...marksOf(s, d),
  ];
  const dots = wanted.map((w) => w.dot);
  const tags: Tag[] = [];
  let crowded: string | undefined;
  for (const w of wanted) {
    const out = { x: w.dot.x - d.centre.x, y: w.dot.y - d.centre.y };
    const l = Math.hypot(out.x, out.y) || 1;
    let best = { at: w.dot, clear: Number.NEGATIVE_INFINITY, score: Number.NEGATIVE_INFINITY };
    for (const r of [15, 19])
      for (let k = 0; k < 16; k++) {
        const t = (k * Math.PI) / 8;
        const at = { x: w.dot.x + r * Math.cos(t), y: w.dot.y + r * Math.sin(t) };
        const clear = Math.min(
          ...lines.map(([a, b]) => far(at, a, b)),
          ...dots.filter((p) => p !== w.dot).map((p) => Math.hypot(at.x - p.x, at.y - p.y) - 4),
          ...tags.map((g) => Math.hypot(at.x - g.at.x, at.y - g.at.y) / 1.6),
        );
        const score = Math.min(clear, 12) + (Math.cos(t) * out.x + Math.sin(t) * out.y) / l;
        if (score > best.score) best = { at, clear, score };
      }
    tags.push({ label: w.label, at: best.at, dot: w.dot });
    if (best.clear < clearance && crowded === undefined)
      crowded = `${w.label} would stand too close to a line or another letter`;
  }
  return crowded === undefined ? { tags } : { tags, crowded };
}

const glassOf = (c: ColorName) => mix(colors[c].fill, "#ffffff", 0.86);
const shadeOf = (c: ColorName, l: number) =>
  mix(colors[c].dark, mix(colors[c].fill, "#ffffff", 0.35), (l + 1) / 2);

function dashed(pen: Pen, d: string, width = 1.8, dashes = "5 4"): void {
  pen.el("path", {
    class: "hidden",
    d,
    fill: "none",
    stroke: ink,
    "stroke-width": width,
    "stroke-dasharray": dashes,
    "stroke-linecap": "round",
  });
}

function solidLine(pen: Pen, d: string, width = outline): void {
  pen.el("path", {
    d,
    fill: "none",
    stroke: ink,
    "stroke-width": width,
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
  });
}

function drawPoly(pen: Pen, s: SectionsScene, d: Drawing): void {
  const color = s.color ?? "orange";
  const f = figureOf(s);
  const glass = f.pieces !== undefined || d.lines.length > 0;
  for (const face of d.faces)
    if (face.shown)
      pen.el("path", {
        class: "face",
        d: poly(face.pts),
        fill: glass ? glassOf(color) : shadeOf(color, face.light),
        stroke: glass ? "none" : ink,
        "stroke-width": outline,
        "stroke-linejoin": "round",
      });
  for (const e of d.edges)
    if (!e.shown) dashed(pen, poly([d.corners[e.a]!, d.corners[e.b]!], false));
  if (d.section.length > 0) {
    const cut = f.pieces![0];
    const pts = d.section;
    pen.el("path", {
      class: "section",
      d: poly(pts),
      fill: colors[color].fill,
      "fill-opacity": 0.8,
      stroke: "none",
    });
    pts.forEach((p, k) => {
      const r = pts[(k + 1) % pts.length]!;
      const shown = d.faces[cut.on[k]!]!.shown;
      if (shown) solidLine(pen, poly([p, r], false), 2.2);
      else dashed(pen, poly([p, r], false));
    });
  }
  if (glass)
    for (const e of d.edges)
      if (e.shown) solidLine(pen, poly([d.corners[e.a]!, d.corners[e.b]!], false));
  for (const line of d.lines)
    if (line.shown) solidLine(pen, poly(line.ends, false), bold);
    else dashed(pen, poly(line.ends, false), bold, "7 10");
  drawLabels(pen, s, d);
}

function drawLabels(pen: Pen, s: SectionsScene, d: Drawing): void {
  for (const m of marksOf(s, d))
    pen.el("circle", { class: "point", cx: m.dot.x, cy: m.dot.y, r: 4.5, fill: ink });
  for (const t of tagsOf(s, d).tags)
    pen.text(t.at.x, t.at.y, t.label, { size: letterSize, weight: 600 });
}

/** A run of a curve on the page, in sight or hidden. */
function runs(pen: Pen, pts: readonly Page[], shown: readonly boolean[], closed: boolean): void {
  const k = pts.length;
  const last = closed ? k : k - 1;
  let start = 0;
  for (let i = 1; i <= last; i++) {
    const end = i === last || shown[i % k] !== shown[start];
    if (!end) continue;
    const piece = Array.from({ length: i - start + 1 }, (_, j) => pts[(start + j) % k]!);
    if (shown[start]) solidLine(pen, poly(piece, false));
    else dashed(pen, poly(piece, false));
    start = i;
  }
}

function drawRound(pen: Pen, s: SectionsScene, d: Drawing): void {
  const color = s.color ?? "orange";
  const [across, h] = sizeOf(s) as [number, number];
  const r = across / 2;
  const cone = s.shape === "cone";
  const angles = Array.from({ length: round }, (_, k) => (2 * Math.PI * k) / round);
  const rim = (z: number, rr: number, t: number): [number, number, number] => [
    r + rr * Math.cos(t),
    r + rr * Math.sin(t),
    z,
  ];
  // A point of the side at angle t faces the eye when its outward normal does.
  const sees = (t: number) =>
    cone ? q * h * Math.cos(t) - h * Math.sin(t) + q * r > 0 : q * Math.cos(t) - Math.sin(t) > 0;
  const bottom = angles.map((t) => d.at(rim(0, r, t)));
  const apex = d.at([r, r, h]);
  const top = angles.map((t) => d.at(rim(h, r, t)));
  const front = angles.map((t) => sees(t));
  // The outline: the rim in sight, then up its two ends to the top.
  const first = front.findIndex((v, i) => v && !front[(i + round - 1) % round]);
  const inSight = Array.from({ length: round }, (_, j) => (first + j) % round).filter(
    (i) => front[i],
  );
  const silhouette = cone
    ? [...inSight.map((i) => bottom[i]!), apex]
    : [
        ...inSight.map((i) => bottom[i]!),
        ...Array.from(
          { length: round - inSight.length + 2 },
          (_, j) => top[(inSight[inSight.length - 1]! + j) % round]!,
        ),
      ];
  pen.el("path", { class: "face", d: poly(silhouette), fill: glassOf(color), stroke: "none" });
  runs(pen, bottom, front, true);
  const cut = s.cut!;
  const section: { pts: Page[]; shown: boolean[]; closed: boolean } = (() => {
    if ("level" in cut) {
      const l = fraction(cut.level)!;
      const z = (Number(l.n) / Number(l.d)) * h;
      const rr = cone ? r * (1 - z / h) : r;
      return { pts: angles.map((t) => d.at(rim(z, rr, t))), shown: front, closed: true };
    }
    if ("slant" in cut)
      return {
        pts: angles.map((t) => d.at(rim(h / 2 + (h / 4) * Math.sin(t), r, t))),
        shown: front,
        closed: true,
      };
    const corners: [number, number, number][] = cone
      ? [
          [0, r, 0],
          [across, r, 0],
          [r, r, h],
        ]
      : [
          [0, r, 0],
          [across, r, 0],
          [across, r, h],
          [0, r, h],
        ];
    const right = sees(0);
    const left = sees(Math.PI);
    return {
      pts: corners.map((p) => d.at(p)),
      shown: cone ? [false, right, left] : [false, right, true, left],
      closed: true,
    };
  })();
  pen.el("path", {
    class: "section",
    d: poly(section.pts),
    fill: colors[color].fill,
    "fill-opacity": 0.8,
    stroke: "none",
  });
  if ("upright" in cut) {
    section.pts.forEach((p, k) => {
      const e = poly([p, section.pts[(k + 1) % section.pts.length]!], false);
      if (section.shown[k]) solidLine(pen, e, 2.2);
      else dashed(pen, e);
    });
  } else runs(pen, section.pts, section.shown, true);
  // The outline in sight, over the cut.
  const ends = [inSight[0]!, inSight[inSight.length - 1]!];
  if (cone) for (const i of ends) solidLine(pen, poly([bottom[i]!, apex], false));
  else {
    for (const i of ends) solidLine(pen, poly([bottom[i]!, top[i]!], false));
    solidLine(pen, poly(top));
  }
  runs(
    pen,
    inSight.map((i) => bottom[i]!),
    inSight.map(() => true),
    false,
  );
}

// Words.

const shapeWords: Record<SectionsShape, string> = {
  cube: "cube",
  cuboid: "cuboid",
  prism: "prism",
  pyramid: "pyramid",
  cylinder: "cylinder",
  cone: "cone",
};
const baseWords = ["", "", "", "regular triangle", "square", "", "regular hexagon"];

/** partWords says a part of a whole the way of the edge or the height. */
function partWords(text: string): string {
  const f = fraction(text)!;
  const words: Record<string, string> = {
    "1/2": "halfway",
    "1/3": "a third of the way",
    "2/3": "two thirds of the way",
    "1/4": "a quarter of the way",
    "3/4": "three quarters of the way",
  };
  return words[`${f.n}/${f.d}`] ?? `${f.n}/${f.d} of the way`;
}

function sayShape(s: SectionsScene): string {
  const size = sizeOf(s);
  const color = colors[s.color ?? "orange"].word;
  switch (s.shape) {
    case "cube":
      return capital(article(`${color} cube`));
    case "cuboid":
      return capital(
        article(`${color} cuboid ${size[0]} wide, ${size[1]} deep and ${size[2]} high`),
      );
    case "prism":
      return `${capital(article(color))} prism standing on its base, ${article(baseWords[sidesOf(s)]!)} of side ${size[0]}, ${size[1]} high`;
    case "pyramid":
      return `${capital(article(color))} pyramid on a base that is ${article(baseWords[sidesOf(s)]!)} of side ${size[0]}, ${size[1]} high, its apex above the middle of the base`;
    default:
      return `${capital(article(color))} ${shapeWords[s.shape]} ${size[0]} across and ${size[1]} high, standing on its base`;
  }
}

function sayLetters(s: SectionsScene): string {
  const names = [...solidOf(s).names];
  const k = s.shape === "cube" || s.shape === "cuboid" ? 4 : sidesOf(s);
  const low = names.slice(0, k);
  const where = `round the ${s.shape === "pyramid" ? "base" : "bottom"}, from the front left, anticlockwise seen from above`;
  if (s.shape === "pyramid")
    return ` Its corners are lettered ${listOf(low)} ${where}, and ${names[k]} at the apex.`;
  return ` Its corners are lettered ${listOf(low)} ${where}, and ${listOf(names.slice(k))} above them, in the same order.`;
}

function sayPoints(s: SectionsScene): string {
  const marks = (s.points ?? []).map((m) => {
    const edge = m.on.join("");
    const at = m.at ?? "1/2";
    return at === "1/2"
      ? `${m.label} halfway along ${edge}`
      : `${m.label} on ${edge}, ${partWords(at)} from ${m.on[0]}`;
  });
  return marks.length > 0 ? ` On its edges: ${listOf(marks)}.` : "";
}

function sayCorners(s: SectionsScene): string {
  const c = s.corners;
  if (!c) return "";
  const along = `${partWords(c.at)} along its edges`;
  if (!c.of)
    return ` Each of its corners is cut off by a plane through the points ${along} from that corner.`;
  if (c.of.length === 1)
    return ` Corner ${c.of[0]} is cut off by a plane through the points ${along} from it.`;
  return ` Corners ${listOf(c.of)} are cut off, each by a plane through the points ${along} from it.`;
}

function sayLines(s: SectionsScene): string {
  const lines = (s.lines ?? []).map(([a, b]) => `from ${a} to ${b}`);
  if (lines.length === 0) return "";
  return lines.length === 1
    ? ` A straight line is drawn on it ${lines[0]}.`
    : ` Straight lines are drawn on its faces: ${listOf(lines)}.`;
}

function sayCut(s: SectionsScene): string {
  const cut = s.cut;
  if (!cut) return "";
  const shaded = `the cut face is shaded ${colors[s.color ?? "orange"].word}, the solid drawn as glass`;
  if (cutHidden(s))
    return ` It is cut by a plane through ${listOf((cut as { through: string[] }).through)}, not drawn.`;
  if ("through" in cut) return ` A plane cuts it through ${listOf(cut.through)}; ${shaded}.`;
  if ("level" in cut) return ` A level plane cuts it ${partWords(cut.level)} up; ${shaded}.`;
  if ("upright" in cut)
    return ` An upright plane cuts it through its axis, parallel to the front; ${shaded}.`;
  return ` A slanting plane cuts it through the middle of its axis, rising to the back, across the side all round and meeting neither base; ${shaded}.`;
}

// --- words in Russian ----------------------------------------------------------------------

const basesRu = ["", "", "", "правильный треугольник", "квадрат", "", "правильный шестиугольник"];
const feminine = (s: SectionsScene) => s.shape === "prism" || s.shape === "pyramid";

/** partRu says a part of a way or a height, `of` in the genitive: "на трети пути". */
function partRu(text: string, of: string): string {
  const f = fraction(text)!;
  const words: Record<string, string> = {
    "1/2": "на половине",
    "1/3": "на трети",
    "2/3": "на двух третях",
    "1/4": "на четверти",
    "3/4": "на трёх четвертях",
  };
  const key = `${f.n}/${f.d}`;
  return `${words[key] ?? `на ${key}`} ${of}`;
}

function sayShapeRu(s: SectionsScene): string {
  const size = sizeOf(s);
  const color = capital(colorsRu[s.color ?? "orange"][feminine(s) ? "f" : "m"]);
  const base = `её основание — ${basesRu[sidesOf(s)]} со стороной ${size[0]}`;
  switch (s.shape) {
    case "cube":
      return `${color} куб`;
    case "cuboid":
      return `${color} прямоугольный параллелепипед шириной ${size[0]}, глубиной ${size[1]} и высотой ${size[2]}`;
    case "prism":
      return `${color} призма высотой ${size[1]} стоит на основании; ${base}`;
    case "pyramid":
      return `${color} пирамида высотой ${size[1]}; ${base}, верхняя вершина — над его серединой`;
    default:
      return `${color} ${s.shape === "cone" ? "конус" : "цилиндр"} диаметром ${size[0]} и высотой ${size[1]} стоит на основании`;
  }
}

function sayLettersRu(s: SectionsScene): string {
  const names = [...solidOf(s).names];
  const k = s.shape === "cube" || s.shape === "cuboid" ? 4 : sidesOf(s);
  const low = s.shape === "pyramid" ? "Вершины основания" : "Нижние вершины";
  const high =
    s.shape === "pyramid"
      ? `верхняя вершина — ${names[k]}`
      : `над ними в том же порядке — ${listRu(names.slice(k))}`;
  return ` ${low} обозначены ${listRu(names.slice(0, k))}: от передней левой против часовой стрелки, если смотреть сверху; ${high}.`;
}

function sayPointsRu(s: SectionsScene): string {
  const marks = (s.points ?? []).map((m) => {
    const edge = m.on.join("");
    const at = m.at ?? "1/2";
    return at === "1/2"
      ? `${m.label} — середина ${edge}`
      : `${m.label} — на ${edge}, ${partRu(at, "пути")} от ${m.on[0]}`;
  });
  return marks.length > 0 ? ` Точки на рёбрах: ${marks.join("; ")}.` : "";
}

function sayCornersRu(s: SectionsScene): string {
  const c = s.corners;
  if (!c) return "";
  const where = `плоскостью через точки на её рёбрах, ${partRu(c.at, "пути")} от этой вершины`;
  if (!c.of) return ` Каждая вершина отрезана ${where}.`;
  if (c.of.length === 1) return ` Вершина ${c.of[0]} отрезана ${where}.`;
  return ` Отрезаны вершины ${listRu(c.of)}, каждая — ${where}.`;
}

function sayLinesRu(s: SectionsScene): string {
  const lines = (s.lines ?? []).map(([a, b]) => `от ${a} до ${b}`);
  if (lines.length === 0) return "";
  return lines.length === 1
    ? ` На гранях проведён отрезок ${lines[0]}.`
    : ` На гранях проведены отрезки: ${listRu(lines)}.`;
}

function sayCutRu(s: SectionsScene): string {
  const cut = s.cut;
  if (!cut) return "";
  const it = feminine(s) ? "её" : "его";
  if (cutHidden(s))
    return ` ${capital(it)} разрезает плоскость через точки ${listRu((cut as { through: string[] }).through)}, она не нарисована.`;
  const face = `срез закрашен, он ${colorsRu[s.color ?? "orange"].m}, а само тело прозрачное`;
  if ("through" in cut)
    return ` Плоскость разрезает ${it} через точки ${listRu(cut.through)}; ${face}.`;
  if ("level" in cut)
    return ` Горизонтальная плоскость разрезает ${it} ${partRu(cut.level, "высоты")}, считая снизу; ${face}.`;
  if ("upright" in cut)
    return ` Вертикальная плоскость разрезает ${it} через ось, параллельно передней стороне; ${face}.`;
  return ` Наклонная плоскость разрезает ${it} через середину оси и поднимается назад, она пересекает боковую поверхность кругом и не задевает оснований; ${face}.`;
}

function describeRu(s: SectionsScene): string {
  const lines = !isPoly(s) ? "линии" : s.lines ? "рёбра и отрезки" : "рёбра";
  const letters = s.letters ? sayLettersRu(s) : "";
  return `${sayShapeRu(s)}.${letters}${sayPointsRu(s)}${sayCornersRu(s)}${sayLinesRu(s)}${sayCutRu(s)} Невидимые ${lines} показаны пунктиром.`;
}

export const sections: Kind = {
  kind: "sections",
  members: [
    "kind",
    "shape",
    "size",
    "sides",
    "letters",
    "points",
    "corners",
    "cut",
    "lines",
    "color",
  ],
  languages: ["en", "ru"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    const before = problems.length;
    const shape = oneOf(scene.shape, shapes, "shape", problems);
    if (problems.length > before) return;
    const poly = (polyShapes as readonly string[]).includes(shape);
    if (scene.sides !== undefined) {
      if (shape !== "prism" && shape !== "pyramid")
        problems.push("sides: only a prism or a pyramid has a base of a number of sides");
      else if (![3, 4, 6].includes(scene.sides as number))
        problems.push("sides: must be 3, 4 or 6, a regular base");
    }
    checkSize(scene, shape, problems);
    if (scene.letters !== undefined && scene.letters !== true)
      problems.push("letters: must be true, or left out");
    if (scene.letters === true && !poly) problems.push(`letters: ${article(shape)} has no corners`);
    if (scene.color !== undefined && !isColor(scene.color))
      problems.push(`color: must be a colour: ${colorNames.join(", ")}`);
    if (problems.length > before) return;
    const s = scene as unknown as SectionsScene;
    const names = poly && s.letters ? solidOf(s).names : [];
    if (scene.points !== undefined && names.length === 0)
      problems.push(
        "points: a point is marked on an edge between lettered corners; set letters: true",
      );
    else checkPoints(scene, names, problems);
    if (scene.corners !== undefined) {
      if (!poly) problems.push(`corners: ${article(shape)} has no corners`);
      else checkCorners(scene, solidOf(s).names, problems);
      if (scene.cut !== undefined)
        problems.push("corners: a solid is either cut by a plane or has its corners cut off");
      if (scene.points !== undefined)
        problems.push("points: a solid with its corners cut off takes no points");
      if (isObj(scene.corners) && scene.corners.of !== undefined && !s.letters)
        problems.push("corners.of: names corners by their letters; set letters: true");
      if (scene.lines !== undefined)
        problems.push("lines: a solid with its corners cut off takes no lines");
    }
    const refs = [...names, ...(s.points ?? []).map((m) => m.label)];
    if (scene.cut !== undefined) checkCut(scene, shape, refs, problems);
    else if (!poly) problems.push(`cut: ${article(shape)} is here to be cut; give the cut`);
    if (scene.lines !== undefined) {
      if (names.length === 0)
        problems.push("lines: a line joins lettered corners or points; set letters: true");
      else if (!scene.corners) checkLines(scene, refs, problems);
    }
    if (problems.length > before) return;
    checkFigure(s, problems);
  },
  draw(scene: Obj, pen: Pen) {
    const s = scene as unknown as SectionsScene;
    const d = drawingOf(s);
    if (isPoly(s)) drawPoly(pen, s, d);
    else drawRound(pen, s, d);
    return { width: d.width, height: d.height };
  },
  describe(scene: Obj, tongue: Tongue = english) {
    const s = scene as unknown as SectionsScene;
    if (tongue.lang === "ru") return describeRu(s);
    const lines = !isPoly(s) ? "lines" : s.lines ? "edges and lines" : "edges";
    const hidden = ` Hidden ${lines} are dashed.`;
    const letters = s.letters ? sayLetters(s) : "";
    return `${sayShape(s)}.${letters}${sayPoints(s)}${sayCorners(s)}${sayLines(s)}${sayCut(s)}${hidden}`;
  },
};
