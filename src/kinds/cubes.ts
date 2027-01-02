import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, nameOf, type Tongue } from "../lang.ts";
import { type Pen, textWidth } from "../pen.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems, text } from "../read.ts";
import { colorsRu, described, listRu, type Noun, noun, plural as pluralRu } from "../ru.ts";
import { type ColorName, colorNames, colors, ink, isColor, outline } from "../style.ts";
import { type P, poly } from "../svg.ts";
import { checkThing, drawThing, type Thing, wordOf } from "../things.ts";
import { article, listOf } from "../words.ts";

/**
 * Cubes: one to four structures of unit cubes, side by side, drawn in
 * isometric projection. x runs to the right along a row, y from the back row
 * to the front, z up from the table. A structure gives its cubes by place, or
 * as a height map: rows from the back, places from the left, the number of
 * cubes stacked in each. Each cube is one colour of the palette; its top is
 * the colour itself, its front a darker tone, its right side the darkest. A
 * cube given by place may paint a face of its own, top, front or right, in
 * another colour, on a face in sight.
 * A face shows exactly where no nearer cube covers it, so the picture is the
 * structure seen from the front, the right and above.
 */
export type At = [number, number, number];
export const faces = ["top", "front", "right"] as const;
export type Face = (typeof faces)[number];
export type Painted = Partial<Record<Face, ColorName>>;
export type CubeItem = At | { at: At; color?: ColorName; faces?: Painted };
export type Mark = { cube: At; face: Face; thing: Thing };
export type Structure = {
  cubes?: CubeItem[];
  heights?: number[][];
  color?: ColorName;
  marks?: Mark[];
  label?: string;
};
export type CubesScene = { kind: "cubes"; structures: Structure[] };
export type Cube = { x: number; y: number; z: number; color: ColorName; faces?: Painted };

const most = 30;
const reach = 9;
const biggest = 42;
const smallest = 18;
const room = 640 - 2 * margin;
const tallest = 420;
const gap = 40;
export const across = Math.cos(Math.PI / 6);
/** The side of the square a sticker on a face is drawn in, before it is laid on the face. */
export const box = 64;

function hex(value: string): number[] {
  return [1, 3, 5].map((i) => Number.parseInt(value.slice(i, i + 2), 16));
}

/** mix is a colour between a and b, t of the way to b. */
export function mix(a: string, b: string, t: number): string {
  const [x, y] = [hex(a), hex(b)];
  return `#${x
    .map((v, i) =>
      Math.round(v + (y[i]! - v) * t)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

/** tones are the fills of a cube's three faces: lightest on top, darker in front, darkest on the right. */
export function tones(name: ColorName): Record<Face, string> {
  const c = colors[name];
  return { top: mix(c.fill, "#ffffff", 0.2), front: mix(c.fill, c.dark, 0.4), right: c.dark };
}

/** Colours whose darker tone reads as another colour: yellow as mustard, orange as brown. */
const muddy: readonly ColorName[] = ["yellow", "orange"];

/**
 * paintOf is the fill of a face of a cube: its tone, but a clearer one where a face of its own colour
 * is painted yellow or orange on the right, for a task asks such a face's colour.
 */
function paintOf(c: Cube, face: Face): string {
  const painted = c.faces?.[face];
  if (painted === undefined || face !== "right" || !muddy.includes(painted))
    return tones(painted ?? c.color)[face];
  return mix(colors[painted].fill, colors[painted].dark, 0.35);
}

/** cubesOf lists the cubes of a checked structure, each with its colour. */
export function cubesOf(st: Structure): Cube[] {
  const base = st.color ?? "white";
  if (st.heights) {
    const out: Cube[] = [];
    st.heights.forEach((row, y) => {
      row.forEach((h, x) => {
        for (let z = 0; z < h; z++) out.push({ x, y, z, color: base });
      });
    });
    return out;
  }
  return (st.cubes ?? []).map((item) => {
    const [x, y, z] = Array.isArray(item) ? item : item.at;
    if (Array.isArray(item)) return { x, y, z, color: base };
    const cube: Cube = { x, y, z, color: item.color ?? base };
    if (item.faces) cube.faces = item.faces;
    return cube;
  });
}

/** The isometric point of a corner of the grid, cube edge s, origin ox, oy. */
export type Projector = (x: number, y: number, z: number) => P;

export function projector(s: number, ox: number, oy: number): Projector {
  return (x, y, z) => ({ x: ox + (x - y) * across * s, y: oy + ((x + y - 2 * z) * s) / 2 });
}

/**
 * cornersOf are the corners of a face of the cube at x, y, z, in the order a
 * sticker on it reads: top left, top right, bottom right, bottom left.
 */
export function cornersOf(c: { x: number; y: number; z: number }, face: Face, at: Projector): P[] {
  const { x, y, z } = c;
  if (face === "top")
    return [at(x, y, z + 1), at(x + 1, y, z + 1), at(x + 1, y + 1, z + 1), at(x, y + 1, z + 1)];
  if (face === "front")
    return [at(x, y + 1, z + 1), at(x + 1, y + 1, z + 1), at(x + 1, y + 1, z), at(x, y + 1, z)];
  return [at(x + 1, y + 1, z + 1), at(x + 1, y, z + 1), at(x + 1, y, z), at(x + 1, y + 1, z)];
}

/** onFace is the transform that lays a box × box square on a face given by its corners. */
export function onFace(corners: readonly P[]): string {
  const [tl, tr, , bl] = corners as [P, P, P, P];
  const f = (v: number) => (Math.round(v * 10000) / 10000).toString();
  return `matrix(${f((tr.x - tl.x) / box)} ${f((tr.y - tl.y) / box)} ${f((bl.x - tl.x) / box)} ${f((bl.y - tl.y) / box)} ${f(tl.x)} ${f(tl.y)})`;
}

/** A place of the building: x along a row, y the row from the back, z the height, from 0. */
export type Place = { x: number; y: number; z: number };

/** The steps to the six places beside one: right, left, front, back, up and down. */
export const beside = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
] as const;

/** openFaces counts for each cube how many of its six faces no other cube touches, the bottom too. */
export function openFaces(cubes: readonly Place[]): number[] {
  const name = (x: number, y: number, z: number) => `${x},${y},${z}`;
  const taken = new Set(cubes.map((c) => name(c.x, c.y, c.z)));
  return cubes.map(
    ({ x, y, z }) =>
      beside.filter(([dx, dy, dz]) => !taken.has(name(x + dx, y + dy, z + dz))).length,
  );
}

/**
 * The picture is a grid of small triangles, and each face of a cube covers
 * two of them. triangles names them; a triangle shows the face of the cube
 * nearest the eye, the one whose x + y + z is greatest.
 */
export function triangles(c: Place, face: Face): string[] {
  const u = 3 * (c.x - c.y);
  const v = c.x + c.y - 2 * c.z;
  if (face === "top") return [`${u - 1},${v - 1}`, `${u + 1},${v - 1}`];
  if (face === "front") return [`${u - 1},${v + 1}`, `${u - 2},${v}`];
  return [`${u + 1},${v + 1}`, `${u + 2},${v}`];
}

/**
 * pictureOf is what cubes show: each small triangle in sight, by its name, and the face of the
 * cube it shows, top, front or right, with the cube's index. Two buildings with the same picture,
 * face for face, are drawn alike but for their colours.
 */
export function pictureOf(cubes: readonly Place[]): Map<string, { face: Face; cube: number }> {
  const out = new Map<string, { face: Face; cube: number }>();
  const depth = (c: Place) => c.x + c.y + c.z;
  cubes.forEach((c, i) => {
    for (const face of faces)
      for (const t of triangles(c, face)) {
        const was = out.get(t);
        if (was === undefined || depth(cubes[was.cube]!) < depth(c)) out.set(t, { face, cube: i });
      }
  });
  return out;
}

/** sight says, for each cube and face, how many of its two triangles are in sight. */
export function sight(cubes: readonly Cube[]): Record<Face, number>[] {
  const seen = cubes.map(() => ({ top: 0, front: 0, right: 0 }));
  for (const { face, cube } of pictureOf(cubes).values()) seen[cube]![face]++;
  return seen;
}

type Bounds = { uMin: number; uMax: number; vMin: number; vMax: number };

function boundsOf(cubes: readonly Cube[]): Bounds {
  return {
    uMin: Math.min(...cubes.map((c) => c.x - c.y - 1)),
    uMax: Math.max(...cubes.map((c) => c.x - c.y + 1)),
    vMin: Math.min(...cubes.map((c) => c.x + c.y - 2 * c.z - 2)),
    vMax: Math.max(...cubes.map((c) => c.x + c.y - 2 * c.z + 2)),
  };
}

/** edgeOf is the edge of a cube in pixels that fits every structure side by side. */
function edgeOf(all: readonly Cube[][]): number {
  const bounds = all.map(boundsOf);
  const wide = bounds.reduce((sum, b) => sum + b.uMax - b.uMin, 0) * across;
  const high = Math.max(...bounds.map((b) => b.vMax - b.vMin)) / 2;
  return Math.min(biggest, (room - gap * (all.length - 1)) / wide, tallest / high);
}

function same(a: At, b: Cube): boolean {
  return a[0] === b.x && a[1] === b.y && a[2] === b.z;
}

function checkAt(value: unknown, path: string, problems: Problems): At | undefined {
  if (!Array.isArray(value) || value.length !== 3) {
    problems.push(`${path}: must be [x, y, z], three whole numbers from 0 to ${reach}`);
    return undefined;
  }
  const before = problems.length;
  const at = value.map((v, i) => int(v, `${path}[${i}]`, problems, 0, reach));
  return problems.length === before ? (at as At) : undefined;
}

function checkStructure(st: Obj, path: string, problems: Problems): void {
  only(st, ["cubes", "heights", "color", "marks", "label"], path, problems);
  if (st.color !== undefined && !isColor(st.color))
    problems.push(`${path}.color: must be a colour: ${colorNames.join(", ")}`);
  if (st.label !== undefined) text(st.label, `${path}.label`, problems, 10);
  if ((st.cubes === undefined) === (st.heights === undefined)) {
    problems.push(`${path}: must give either cubes or heights`);
    return;
  }
  const before = problems.length;
  // where each cube was given, for a path in a problem
  const named: string[] = [];
  if (st.cubes !== undefined) {
    list(st.cubes, `${path}.cubes`, problems, 1, most).forEach((item, j) => {
      const p = `${path}.cubes[${j}]`;
      if (isObj(item)) {
        only(item, ["at", "color", "faces"], p, problems);
        checkAt(item.at, `${p}.at`, problems);
        if (item.color !== undefined && !isColor(item.color))
          problems.push(`${p}.color: must be a colour: ${colorNames.join(", ")}`);
        if (item.faces !== undefined) {
          if (!isObj(item.faces) || Object.keys(item.faces).length === 0)
            problems.push(`${p}.faces: must give a colour for any of top, front and right`);
          else {
            only(item.faces, faces, `${p}.faces`, problems);
            for (const f of faces)
              if (item.faces[f] !== undefined && !isColor(item.faces[f]))
                problems.push(`${p}.faces.${f}: must be a colour: ${colorNames.join(", ")}`);
          }
        }
      } else checkAt(item, p, problems);
      named.push(p);
    });
  } else {
    let total = 0;
    list(st.heights, `${path}.heights`, problems, 1, reach + 1).forEach((row, y) => {
      list(row, `${path}.heights[${y}]`, problems, 1, reach + 1).forEach((h, x) => {
        const k = int(h, `${path}.heights[${y}][${x}]`, problems, 0, reach + 1);
        for (let z = 0; z < k; z++) named.push(`${path}.heights[${y}][${x}]`);
        total += k;
      });
    });
    if (problems.length === before && total === 0)
      problems.push(`${path}.heights: must hold at least 1 cube`);
    if (total > most) problems.push(`${path}.heights: at most ${most} cubes in a structure`);
  }
  if (problems.length > before) return;
  const cubes = cubesOf(st as Structure);
  for (let j = 0; j < cubes.length; j++)
    for (let i = 0; i < j; i++)
      if (same([cubes[i]!.x, cubes[i]!.y, cubes[i]!.z], cubes[j]!))
        problems.push(`${named[j]}: the same place as ${named[i]}`);
  if (problems.length > before) return;
  if (!cubes.some((c) => c.z === 0))
    problems.push(`${path}.cubes: the lowest cube must stand on the table, at z 0`);
  const reached = new Set([0]);
  for (let grew = true; grew; ) {
    grew = false;
    cubes.forEach((c, j) => {
      if (reached.has(j)) return;
      const touches = [...reached].some((i) => {
        const o = cubes[i]!;
        return Math.abs(o.x - c.x) + Math.abs(o.y - c.y) + Math.abs(o.z - c.z) === 1;
      });
      if (touches) {
        reached.add(j);
        grew = true;
      }
    });
  }
  const apart = cubes.findIndex((_, j) => !reached.has(j));
  if (apart >= 0)
    problems.push(
      `${named[apart]}: the cubes of a structure must hold together face to face; this one is apart`,
    );
  const seen = sight(cubes);
  cubes.forEach((c, j) => {
    for (const f of faces)
      if (c.faces?.[f] !== undefined && seen[j]![f] < 2)
        problems.push(
          `${named[j]}.faces.${f}: the ${f} face of this cube is not wholly in sight; paint a face no cube covers`,
        );
  });
  if (st.marks === undefined) return;
  const taken = new Set<string>();
  list(st.marks, `${path}.marks`, problems, 1, 6).forEach((m, j) => {
    const p = `${path}.marks[${j}]`;
    if (!isObj(m)) {
      problems.push(`${p}: must be a cube, a face and a thing`);
      return;
    }
    only(m, ["cube", "face", "thing"], p, problems);
    const at = checkAt(m.cube, `${p}.cube`, problems);
    const face = oneOf(m.face, faces, `${p}.face`, problems);
    checkThing(m.thing, `${p}.thing`, problems);
    if (!at) return;
    const i = cubes.findIndex((c) => same(at, c));
    if (i < 0) {
      problems.push(`${p}.cube: no cube of the structure at [${at.join(", ")}]`);
      return;
    }
    if (seen[i]![face] < 2)
      problems.push(
        `${p}.face: the ${face} face of the cube at [${at.join(", ")}] is not wholly in sight; marks go on a face no cube covers`,
      );
    const key = `${at.join(",")} ${face}`;
    if (taken.has(key)) problems.push(`${p}: another mark is on the same face`);
    taken.add(key);
  });
}

export function drawStructure(
  pen: Pen,
  st: Structure,
  cubes: readonly Cube[],
  at: Projector,
): void {
  const seen = sight(cubes);
  const order = cubes
    .map((_, i) => i)
    .sort((a, b) => {
      const [p, q] = [cubes[a]!, cubes[b]!];
      return p.x + p.y + p.z - (q.x + q.y + q.z) || p.z - q.z || p.x - q.x || p.y - q.y;
    });
  for (const i of order) {
    const c = cubes[i]!;
    for (const face of faces) {
      if (seen[i]![face] === 0) continue;
      const corners = cornersOf(c, face, at);
      pen.el("path", {
        d: poly(corners),
        fill: paintOf(c, face),
        stroke: ink,
        "stroke-width": outline,
        "stroke-linejoin": "round",
      });
      const mark = st.marks?.find((m) => same(m.cube, c) && m.face === face);
      if (mark) {
        const sub = pen.sub();
        drawThing(sub, mark.thing, box / 2, box / 2, box * 0.8);
        pen.add(`<g transform="${onFace(corners)}">${sub.markup()}</g>`);
      }
    }
  }
}

const ordinal = (k: number) => String(k + 1);
const plural = (k: number, w: string) => `${k} ${w}${k === 1 ? "" : "s"}`;

function where(c: { x: number; y: number; z: number }, o: { x: number; y: number }): string {
  return `row ${ordinal(c.y - o.y)}, place ${ordinal(c.x - o.x)}, level ${ordinal(c.z)}`;
}

/**
 * said lists the cubes the words give: the cubes in sight, with whether each is, and — when every
 * cube stands on the table or on another — the cubes under one in sight, which hold it up. A cube
 * hidden from sight with none in sight above it is left out, so the words never give its place,
 * its height or its count.
 */
function said(cubes: readonly Cube[]): { cube: Cube; shows: boolean }[] {
  const seen = sight(cubes);
  const shows = cubes.map((_, i) => faces.some((f) => seen[i]![f] > 0));
  const upright = cubes.every(
    (c) => c.z === 0 || cubes.some((d) => d.x === c.x && d.y === c.y && d.z === c.z - 1),
  );
  return cubes
    .map((cube, i) => ({ cube, shows: shows[i]! }))
    .filter(
      ({ cube, shows: own }) =>
        own ||
        (upright &&
          cubes.some((d, j) => shows[j] && d.x === cube.x && d.y === cube.y && d.z > cube.z)),
    );
}

/** The places of a structure that no cube fills and the picture does not show, as gapsOf reads them. */
type Gaps = { lines: { from: Face; at: Place }[]; places: Place[] };

/** The faces a line of places runs from, through to the opposite face, in the order words name them. */
const through = ["front", "right", "top"] as const;
/** Whether two places are on one line that runs through from a face. */
const inLine: Record<Face, (p: Place, q: Place) => boolean> = {
  front: (p, q) => p.x === q.x && p.z === q.z,
  right: (p, q) => p.y === q.y && p.z === q.z,
  top: (p, q) => p.x === q.x && p.y === q.y,
};

type Corner = { x: number; y: number };
const cornerOf = (cubes: readonly Cube[]): Corner => ({
  x: Math.min(...cubes.map((c) => c.x)),
  y: Math.min(...cubes.map((c) => c.y)),
});

/**
 * gapsOf reads the empty places out of sight, where a cube would show no face, of a structure with a
 * cube over an empty place: a block with a tunnel through it is drawn the same with a cube left in
 * the tunnel, so its words name what the picture cannot show. They are the lines empty from one side
 * of the structure to the other, and the single places on no such line. A building whose cubes all
 * stand on the table or on another has none: what may hide behind it is what a task asks, so the
 * words never tell it.
 */
function gapsOf(cubes: readonly Cube[], o: Corner): Gaps {
  const key = (p: Place) => `${p.x},${p.y},${p.z}`;
  const taken = new Set(cubes.map(key));
  if (cubes.every((c) => c.z === 0 || taken.has(key({ ...c, z: c.z - 1 }))))
    return { lines: [], places: [] };
  const end = (axis: keyof Place) => Math.max(...cubes.map((c) => c[axis]));
  const [w, d, h] = [end("x"), end("y"), end("z")];
  const empty: Place[] = [];
  for (let z = 0; z <= h; z++)
    for (let y = o.y; y <= d; y++)
      for (let x = o.x; x <= w; x++) if (!taken.has(key({ x, y, z }))) empty.push({ x, y, z });
  const picture = pictureOf(cubes);
  const covered = (p: Place, t: string) => {
    const c = cubes[picture.get(t)?.cube ?? -1];
    return c !== undefined && c.x + c.y + c.z > p.x + p.y + p.z;
  };
  const places = empty.filter((p) =>
    faces.every((f) => triangles(p, f).every((t) => covered(p, t))),
  );
  const long: Record<Face, number> = { front: d - o.y + 1, right: w - o.x + 1, top: h + 1 };
  const lines: Gaps["lines"] = [];
  for (const from of through)
    for (const at of places) {
      if (lines.some((l) => l.from === from && inLine[from](l.at, at))) continue;
      if (empty.filter((p) => inLine[from](p, at)).length < long[from]) continue;
      lines.push({ from, at });
    }
  return { lines, places: places.filter((p) => !lines.some((l) => inLine[l.from](l.at, p))) };
}

/**
 * toldOf is what the words of a structure tell of: the cubes said lists, those of them out of sight,
 * the corner its rows and places are counted from, and its gaps.
 */
function toldOf(st: Structure): { cubes: Cube[]; unseen: Set<Cube>; o: Corner; gaps: Gaps } {
  const all = cubesOf(st);
  const told = said(all);
  const cubes = told.map((t) => t.cube);
  const gaps = gapsOf(all, cornerOf(all));
  // A gap may lie behind every cube the words list, so with one the rows are counted from all cubes.
  const o = cornerOf(gaps.lines.length + gaps.places.length > 0 ? all : cubes);
  return { cubes, unseen: new Set(told.filter((t) => !t.shows).map((t) => t.cube)), o, gaps };
}

function sayGaps(gaps: Gaps, o: Corner): string {
  const [row, place, level] = [
    (p: Place) => `row ${ordinal(p.y - o.y)}`,
    (p: Place) => `place ${ordinal(p.x - o.x)}`,
    (p: Place) => `level ${ordinal(p.z)}`,
  ];
  const say: Record<Face, (p: Place) => string> = {
    front: (p) => `from the front to the back at ${place(p)}, ${level(p)}`,
    right: (p) => `from the right to the left at ${row(p)}, ${level(p)}`,
    top: (p) => `from the top to the bottom at ${row(p)}, ${place(p)}`,
  };
  let out = "";
  if (gaps.lines.length > 0)
    out += `. Empty straight through: ${gaps.lines.map((l) => say[l.from](l.at)).join("; ")}`;
  if (gaps.places.length > 0)
    out += `. Empty and out of sight: ${gaps.places.map((p) => where(p, o)).join("; ")}`;
  return out;
}

function sayStructure(st: Structure): string {
  const { cubes, unseen, o, gaps } = toldOf(st);
  const rows = Math.max(...cubes.map((c) => c.y)) - o.y + 1;
  const places = Math.max(...cubes.map((c) => c.x)) - o.x + 1;
  const stack = (x: number, y: number) =>
    cubes.filter((c) => c.x === x + o.x && c.y === y + o.y).sort((a, b) => a.z - b.z);
  const upright = cubes.every(
    (c) => c.z === 0 || stack(c.x - o.x, c.y - o.y)[c.z - 1]?.z === c.z - 1,
  );
  const inSight = cubes.filter((c) => !unseen.has(c));
  const used = colorNames.filter((name) => inSight.some((c) => c.color === name));
  const one = used.length === 1;
  const color = (c: Cube) => (unseen.has(c) ? "not in sight" : colors[c.color].word);
  let out: string;
  if (upright && rows === 1 && places === 1) {
    out = `one stack of ${plural(cubes.length, "cube")}; from the bottom up: ${cubes
      .sort((a, b) => a.z - b.z)
      .map(color)
      .join(", ")}`;
  } else if (upright) {
    const lines = Array.from({ length: rows }, (_, y) =>
      Array.from({ length: places }, (_, x) => {
        const s = stack(x, y);
        if (hidesPlace(cubes, x + o.x, y + o.y)) return "out of sight";
        return one || s.length === 0
          ? String(s.length)
          : `${s.length} (${s.map(color).join(", ")})`;
      }).join(", "),
    );
    out = `stacks of ${one ? `${colors[used[0]!].word} ` : ""}cubes on ${plural(rows, "row")} of ${plural(places, "place")}; seen from above, from the back row to the front row and from left to right, how many cubes high each place shows${one ? "" : " (their colours from the bottom up)"}: ${lines.join("; ")}`;
  } else {
    const levels = Math.max(...cubes.map((c) => c.z)) + 1;
    const say = Array.from({ length: levels }, (_, z) => {
      const rowsAt = Array.from({ length: rows }, (_, y) => {
        const here = cubes
          .filter((c) => c.z === z && c.y - o.y === y)
          .sort((a, b) => a.x - b.x)
          .map((c) => `${ordinal(c.x - o.x)}${one ? "" : ` ${colors[c.color].word}`}`);
        return here.length
          ? `row ${ordinal(y)}: ${plural(here.length, "cube")} at place${here.length === 1 ? "" : "s"} ${listOf(here)}`
          : "";
      }).filter(Boolean);
      return `${z === 0 ? "level" : "Level"} ${ordinal(z)} — ${rowsAt.join("; ")}`;
    });
    out = `${one ? `${colors[used[0]!].word} ` : ""}cubes in sight on ${plural(levels, "level")} from the table up, rows from the back to the front, places from left to right: ${say.join(". ")}`;
  }
  out += sayGaps(gaps, o);
  if (!one)
    out += `. In sight, ${listOf(used.map((name) => plural(inSight.filter((c) => c.color === name).length, `${colors[name].word} cube`)))}`;
  const painted = cubes.filter((c) => c.faces);
  if (painted.length > 0)
    out += `. Painted faces: ${painted
      .map(
        (c) =>
          `the cube at ${where(c, o)} has ${listOf(
            faces
              .filter((f) => c.faces![f])
              .map((f) => `its ${f} face ${colors[c.faces![f]!].word}`),
          )}`,
      )
      .join("; ")}`;
  for (const m of st.marks ?? [])
    out += `. On the ${m.face} face of the cube at ${where({ x: m.cube[0], y: m.cube[1], z: m.cube[2] }, o)}: ${typeof m.thing === "object" && "ask" in m.thing ? "a question mark" : article(wordOf(m.thing))}`;
  return `${out}.`;
}

// --- words in Russian ----------------------------------------------------------------------

const cubeRu: Noun = noun("m", "кубик", "кубика", "кубиков", "кубики");
/** The faces of a cube in Russian: an adjective of "грань", in the nominative and the prepositional. */
const faceRu: Record<Face, { nom: string; at: string }> = {
  top: { nom: "верхняя", at: "верхней" },
  front: { nom: "передняя", at: "передней" },
  right: { nom: "правая", at: "правой" },
};

function whereRu(c: { x: number; y: number; z: number }, o: { x: number; y: number }): string {
  return `в ряду ${ordinal(c.y - o.y)}, на месте ${ordinal(c.x - o.x)}, на уровне ${ordinal(c.z)}`;
}

function sayGapsRu(gaps: Gaps, o: Corner): string {
  const [row, place, level] = [
    (p: Place) => `в ряду ${ordinal(p.y - o.y)}`,
    (p: Place) => `на месте ${ordinal(p.x - o.x)}`,
    (p: Place) => `на уровне ${ordinal(p.z)}`,
  ];
  const say: Record<Face, (p: Place) => string> = {
    front: (p) => `спереди назад ${place(p)}, ${level(p)}`,
    right: (p) => `справа налево ${row(p)}, ${level(p)}`,
    top: (p) => `сверху вниз ${row(p)}, ${place(p)}`,
  };
  let out = "";
  if (gaps.lines.length > 0)
    out += `. Пусто насквозь: ${gaps.lines.map((l) => say[l.from](l.at)).join("; ")}`;
  if (gaps.places.length > 0)
    out += `. Пусто и не видно: ${gaps.places.map((p) => whereRu(p, o)).join("; ")}`;
  return out;
}

/**
 * hidesPlace tells whether a cube on the table could stand out of sight at a place where the words
 * give none. It reads only the cubes the words list, so it never tells whether one stands there.
 */
function hidesPlace(told: readonly Cube[], x: number, y: number): boolean {
  if (told.some((c) => c.x === x && c.y === y)) return false;
  const seen = sight([...told, { x, y, z: 0, color: "white" }]).at(-1)!;
  return faces.every((f) => seen[f] === 0);
}

/** sayStructureRu says a structure in Russian, the same facts as sayStructure, in its order. */
function sayStructureRu(st: Structure): string {
  const { cubes, unseen, o, gaps } = toldOf(st);
  const rows = Math.max(...cubes.map((c) => c.y)) - o.y + 1;
  const places = Math.max(...cubes.map((c) => c.x)) - o.x + 1;
  const stack = (x: number, y: number) =>
    cubes.filter((c) => c.x === x + o.x && c.y === y + o.y).sort((a, b) => a.z - b.z);
  const upright = cubes.every(
    (c) => c.z === 0 || stack(c.x - o.x, c.y - o.y)[c.z - 1]?.z === c.z - 1,
  );
  const inSight = cubes.filter((c) => !unseen.has(c));
  const used = colorNames.filter((name) => inSight.some((c) => c.color === name));
  const one = used.length === 1;
  const color = (c: Cube) => (unseen.has(c) ? "не виден" : colorsRu[c.color].m);
  const of = (k: number) => `${k} ${pluralRu(k, "кубика", "кубиков", "кубиков")}`;
  const allOf = one ? `${colorsRu[used[0]!].gpl} ` : "";
  let out: string;
  if (upright && rows === 1 && places === 1) {
    out = `одна стопка из ${of(cubes.length)}; снизу вверх: ${cubes
      .sort((a, b) => a.z - b.z)
      .map(color)
      .join(", ")}`;
  } else if (upright) {
    const lines = Array.from({ length: rows }, (_, y) =>
      Array.from({ length: places }, (_, x) => {
        const st_ = stack(x, y);
        if (hidesPlace(cubes, x + o.x, y + o.y)) return "не видно";
        return one || st_.length === 0
          ? String(st_.length)
          : `${st_.length} (${st_.map(color).join(", ")})`;
      }).join(", "),
    );
    // Where a cube may stand out of sight, the count is of what shows, never of what stands there.
    const hides = lines.some((line) => line.includes("не видно"));
    const what = hides
      ? "какой высоты стопка видна на каждом месте, в кубиках"
      : "сколько кубиков стоит на каждом месте";
    out = `стопки из ${allOf}кубиков, ${rows} ${pluralRu(rows, "ряд", "ряда", "рядов")} по ${places} ${pluralRu(places, "месту", "места", "мест")}; вид сверху — ${what}, от заднего ряда к переднему, слева направо${one ? "" : " (в скобках их цвета снизу вверх)"}: ${lines.join("; ")}`;
  } else {
    const levels = Math.max(...cubes.map((c) => c.z)) + 1;
    const say = Array.from({ length: levels }, (_, z) => {
      const rowsAt = Array.from({ length: rows }, (_, y) => {
        const here = cubes
          .filter((c) => c.z === z && c.y - o.y === y)
          .sort((a, b) => a.x - b.x)
          .map((c) => `${ordinal(c.x - o.x)}${one ? "" : ` (${colorsRu[c.color].m})`}`);
        return here.length
          ? `ряд ${ordinal(y)}: ${here.length} ${pluralRu(here.length, "кубик", "кубика", "кубиков")} на ${here.length === 1 ? "месте" : "местах"} ${listRu(here)}`
          : "";
      }).filter(Boolean);
      return `${z === 0 ? "уровень" : "Уровень"} ${ordinal(z)} — ${rowsAt.join("; ")}`;
    });
    out = `видны ${one ? `${colorsRu[used[0]!].pl} ` : ""}кубики на ${levels} ${pluralRu(levels, "уровне", "уровнях", "уровнях")} от стола вверх; ряды от заднего к переднему, места слева направо: ${say.join(". ")}`;
  }
  out += sayGapsRu(gaps, o);
  if (!one)
    out += `. Видно: ${listRu(used.map((name) => described(colorsRu[name], cubeRu, inSight.filter((c) => c.color === name).length)))}`;
  const painted = cubes.filter((c) => c.faces);
  if (painted.length > 0)
    out += `. Покрашенные грани: ${painted
      .map(
        (c) =>
          `у кубика ${whereRu(c, o)} ${listRu(
            faces
              .filter((f) => c.faces![f])
              .map((f) => `${faceRu[f].nom} грань ${colorsRu[c.faces![f]!].f}`),
          )}`,
      )
      .join("; ")}`;
  for (const m of st.marks ?? [])
    out += `. На ${faceRu[m.face].at} грани кубика ${whereRu({ x: m.cube[0], y: m.cube[1], z: m.cube[2] }, o)}: ${wordOf(m.thing, 1, "ru")}`;
  return `${out}.`;
}

/**
 * headRu names a structure in Russian: by its label when it holds words, a name or a caption, alone
 * in the nominative — «Зара» —; else by its letter or its place — «Постройка A», «Постройка 2».
 */
function headRu(st: Structure, i: number, tongue: Tongue): string {
  if (st.label === undefined) return `Постройка ${i + 1}`;
  const label = tongue.own(st.label);
  if (nameOf(st.label) || /\p{L}{2}/u.test(label))
    return `${label[0]!.toUpperCase()}${label.slice(1)}`;
  return `Постройка ${label}`;
}

function describeRu(sts: readonly Structure[], tongue: Tongue): string {
  if (sts.length === 1) return `Постройка из кубиков: ${sayStructureRu(sts[0]!)}`;
  const k = sts.length;
  return `${k} ${pluralRu(k, "постройка", "постройки", "построек")} из кубиков, стоят рядом. ${sts
    .map((st, i) => `${headRu(st, i, tongue)}: ${sayStructureRu(st)}`)
    .join(" ")}`;
}

export const cubes: Kind = {
  kind: "cubes",
  members: ["kind", "structures"],
  languages: ["en", "ru"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    const structures = list(scene.structures, "structures", problems, 1, 4);
    structures.forEach((st, i) => {
      if (!isObj(st)) problems.push(`structures[${i}]: must be a structure`);
      else checkStructure(st, `structures[${i}]`, problems);
    });
    if (problems.length > 0) return;
    const all = (scene as unknown as CubesScene).structures.map(cubesOf);
    if (edgeOf(all) < smallest)
      problems.push(
        `structures: too big to draw side by side with cubes of at least ${smallest} pixels; use fewer structures, or narrower or lower ones`,
      );
  },
  draw(scene: Obj, pen: Pen) {
    const sts = (scene as unknown as CubesScene).structures;
    const all = sts.map(cubesOf);
    const s = edgeOf(all);
    const bounds = all.map(boundsOf);
    const high = Math.max(...bounds.map((b) => ((b.vMax - b.vMin) * s) / 2));
    const labelled = sts.some((st) => st.label);
    let x = margin;
    sts.forEach((st, i) => {
      const b = bounds[i]!;
      const w = (b.uMax - b.uMin) * across * s;
      const label = st.label === undefined ? undefined : pen.tongue.own(st.label);
      const bw = Math.max(w, label ? textWidth(label, 18) : 0);
      const at = projector(
        s,
        x + (bw - w) / 2 - b.uMin * across * s,
        margin + high - (b.vMax * s) / 2,
      );
      drawStructure(pen, st, all[i]!, at);
      if (label) pen.text(x + bw / 2, margin + high + 24, label, { size: 18 });
      x += bw + gap;
    });
    return { width: x - gap + margin, height: margin + high + (labelled ? 40 : 0) + margin };
  },
  describe(scene: Obj, tongue: Tongue = english) {
    const sts = (scene as unknown as CubesScene).structures;
    if (tongue.lang === "ru") return describeRu(sts, tongue);
    if (sts.length === 1) {
      const said = sayStructure(sts[0]!);
      return `A structure of cubes: ${said}`;
    }
    return `${sts.length} structures of cubes, side by side. ${sts
      .map((st, i) => `Structure ${st.label ?? i + 1}: ${sayStructure(st)}`)
      .join(" ")}`;
  },
};
