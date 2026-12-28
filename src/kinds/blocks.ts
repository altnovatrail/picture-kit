import { SceneError } from "../error.ts";
import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, type Tongue } from "../lang.ts";
import { type Pen, textWidth } from "../pen.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems, text } from "../read.ts";
import { colorsRu, listRu, plural } from "../ru.ts";
import { type ColorName, colors, faint, ink, isColor, outline, soft } from "../style.ts";
import { n, type P, poly } from "../svg.ts";
import { article, listOf } from "../words.ts";
import { type CuboidsScene, checkCuboids, describeCuboids, drawCuboids } from "./blocks-cuboids.ts";
import {
  type Corner,
  cellKey,
  cornersOfTriangle,
  linesOf,
  type Picture,
  pictureOfBlocks,
  type Shown,
  shownOf,
  sizeOf,
  unitsOf,
  type View,
  viewOf,
  views,
  wholly,
  type Xyz,
} from "./blocks-parts.ts";
import { cornersOf, type Face, faces, mix, onFace, projector, tones } from "./cubes.ts";
import { facePrint } from "./die.ts";
import { boxAt, gap, type Box as Tag } from "./plane-parts.ts";

/**
 * Blocks: cuboid blocks in a box, in the corner of a room, or on the table,
 * drawn in the isometric picture of the kind cubes. x runs to the right, y
 * toward the front and z up; a block lies from its place at = [x, y, z],
 * its corner at the back, left and bottom, as far as its size = [w, d, h],
 * wide, deep and high, a cube of side 1 when it gives none. A block may be
 * ruled into the cubes of side 1 it is made of or sawn into, be painted on
 * some of its six faces, the rest left plain, carry a label, or be a die
 * with pips on the faces in sight. A box is open at the top, its floor and
 * its back and left walls ruled into squares of side 1 and its front and
 * right walls glass, drawn as their edges; a block lies in it or beside it
 * on its right. A room's corner is a floor and two walls, ruled. Or, with
 * show, the scene draws the flat view of its blocks from the front, from the
 * right or from above: the squares they fill. A scene of cuboids, in place of
 * blocks, draws blocks of any size with the lengths of their edges written.
 */
export const sides6 = ["top", "bottom", "front", "back", "left", "right"] as const;
export type Side6 = (typeof sides6)[number];
export type Pips = Partial<Record<Face, number>>;
export type Block = {
  at: Xyz;
  size?: Xyz;
  color?: ColorName;
  label?: string;
  cubes?: boolean;
  painted?: Side6[];
  die?: Pips;
};
export const shows = ["picture", ...views] as const;
export type Show = (typeof shows)[number];
export type BlocksScene = {
  kind: "blocks";
  blocks: Block[];
  box?: Xyz;
  room?: Xyz;
  show?: Show;
};

/** isCuboids tells a scene of cuboids, measured by their edges, from one of blocks ruled in cubes. */
export function isCuboids(s: BlocksScene | CuboidsScene | Obj): s is CuboidsScene {
  return "cuboids" in s;
}

const mostBlocks = 24;
const mostUnits = 512;
const reach = 11;
const longest = 8;
const biggest = 60;
const smallest = 14;
const across = Math.cos(Math.PI / 6);
const wide = 640 - 2 * margin;
const tall = 440;
const tagHeight = 24;
const glass = mix(ink, faint, 0.6);

/** The place of a box or a room: its corner at [0, 0, 0] and its size. */
function shellOf(s: BlocksScene): Xyz | undefined {
  return s.box ?? s.room;
}

/** colourOf is the colour a face of a block shows: plain white where a painted block is not painted. */
function colourOf(b: Block, face: Face): ColorName {
  if (b.die) return "white";
  const color = b.color ?? "white";
  if (b.painted && !b.painted.includes(face)) return "white";
  return color;
}

/** inBox tells whether a block lies in the box, wholly. */
export function inBox(b: Block, size: Xyz): boolean {
  const s = sizeOf(b);
  return b.at.every((v, k) => v + s[k]! <= size[k]!);
}

/**
 * hides tells whether a block beside a box hides some of the box from the
 * eye, which looks along (−1, −1, −1): whether some t > 0 moves the block by
 * (−t, −t, −t) to overlap the box.
 */
function hides(b: Block, box: Xyz): boolean {
  const size = sizeOf(b);
  const from = Math.max(0, ...b.at.map((v, k) => v - box[k]!));
  const to = Math.min(...b.at.map((v, k) => v + size[k]!));
  return from < to;
}

// --- the layout -------------------------------------------------------------------------------

type Layout = { s: number; ox: number; oy: number; width: number; height: number };

/** frame is the edge of a cube in pixels and the origin that fit the blocks and the shell. */
function frame(s: BlocksScene): Layout {
  const boxes: [Xyz, Xyz][] = s.blocks.map((b) => [b.at, sizeOf(b)]);
  const shell = shellOf(s);
  if (shell) boxes.push([[0, 0, 0], shell]);
  const us: number[] = [];
  const vs: number[] = [];
  for (const [[x, y, z], [w, d, h]] of boxes) {
    us.push(x - y - d, x + w - y);
    vs.push(x + y - 2 * (z + h), x + w + y + d - 2 * z);
  }
  const [u0, u1, v0, v1] = [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)];
  const edge = Math.min(biggest, wide / (across * (u1 - u0)), tall / ((v1 - v0) / 2));
  return {
    s: edge,
    ox: margin - across * edge * u0,
    oy: margin - (edge / 2) * v0,
    width: across * edge * (u1 - u0) + 2 * margin,
    height: (edge / 2) * (v1 - v0) + 2 * margin,
  };
}

/** The face a label is drawn on: the first of front, top and right wholly in sight. */
function tagFace(shown: Shown): Face | undefined {
  return (["front", "top", "right"] as const).find((f) => wholly(shown, f));
}

/** The middle of a face of a block, in pixels. */
function middleOf(b: Block, face: Face, at: (x: number, y: number, z: number) => P): P {
  const [x, y, z] = b.at;
  const [w, d, h] = sizeOf(b);
  if (face === "top") return at(x + w / 2, y + d / 2, z + h);
  if (face === "front") return at(x + w / 2, y + d, z + h / 2);
  return at(x + w, y + d / 2, z + h / 2);
}

/** tagsOf places each block's label in a tongue on its face, none for a block without one. */
function tagsOf(
  s: BlocksScene,
  shown: readonly Shown[],
  lay: Layout,
  tongue: Tongue = english,
): (Tag | undefined)[] {
  const at = projector(lay.s, lay.ox, lay.oy);
  return s.blocks.map((b, i) => {
    const face = b.label === undefined ? undefined : tagFace(shown[i]!);
    if (!face) return undefined;
    return boxAt(
      middleOf(b, face, at),
      Math.max(28, textWidth(tongue.own(b.label!), 16) + 14),
      tagHeight,
    );
  });
}

// --- the check --------------------------------------------------------------------------------

function checkXyz(
  value: unknown,
  path: string,
  least: number,
  most: number,
  problems: Problems,
): boolean {
  if (!Array.isArray(value) || value.length !== 3) {
    problems.push(`${path}: must be three whole numbers, as [1, 2, 0]`);
    return false;
  }
  const before = problems.length;
  value.forEach((v, k) => {
    int(v, `${path}[${k}]`, problems, least, most);
  });
  return problems.length === before;
}

function checkDie(b: Obj, path: string, problems: Problems): void {
  if (!isObj(b.die) || Object.keys(b.die).length === 0) {
    problems.push(`${path}.die: must give the pips of any of top, front and right, as {"top": 3}`);
    return;
  }
  only(b.die, faces, `${path}.die`, problems, "a die");
  const given = faces.filter((f) => (b.die as Obj)[f] !== undefined);
  for (const f of given) int((b.die as Obj)[f], `${path}.die.${f}`, problems, 1, 6);
  given.forEach((f, i) => {
    for (const g of given.slice(0, i)) {
      const [p, q] = [(b.die as Obj)[f], (b.die as Obj)[g]];
      if (p === q || (p as number) + (q as number) === 7)
        problems.push(
          `${path}.die.${f}: ${p} and ${q} cannot meet at a corner of a die, whose opposite faces make 7`,
        );
    }
  });
  if (b.size !== undefined && String(b.size) !== "1,1,1")
    problems.push(`${path}.die: a die is a cube of side 1`);
  if (b.painted !== undefined || b.cubes !== undefined || b.color !== undefined)
    problems.push(
      `${path}.die: a die is white, plain and whole; leave out color, painted and cubes`,
    );
}

function checkBlock(b: unknown, path: string, problems: Problems): void {
  if (!isObj(b)) {
    problems.push(`${path}: must be a block, as {"at": [0, 0, 0], "size": [2, 1, 1]}`);
    return;
  }
  only(b, ["at", "size", "color", "label", "cubes", "painted", "die"], path, problems, "a block");
  checkXyz(b.at, `${path}.at`, 0, reach, problems);
  if (b.size !== undefined) checkXyz(b.size, `${path}.size`, 1, longest, problems);
  if (b.color !== undefined && !isColor(b.color)) problems.push(`${path}.color: must be a colour`);
  if (b.label !== undefined) text(b.label, `${path}.label`, problems, 3);
  if (b.cubes !== undefined && typeof b.cubes !== "boolean")
    problems.push(`${path}.cubes: must be true or false`);
  if (b.painted !== undefined) {
    const sides = list(b.painted, `${path}.painted`, problems, 1, 6);
    sides.forEach((f, k) => {
      oneOf(f, sides6, `${path}.painted[${k}]`, problems);
      if (sides.indexOf(f) < k) problems.push(`${path}.painted[${k}]: names ${String(f)} twice`);
    });
    if ((b.color ?? "white") === "white")
      problems.push(`${path}.painted: white paint does not show; give the block a colour`);
  }
  if (b.die !== undefined) checkDie(b, path, problems);
}

function checkPlaces(s: BlocksScene, problems: Problems): void {
  const taken = new Map<string, number>();
  const units = s.blocks.map((b) => unitsOf(b));
  units.forEach((cells, i) => {
    const hit = cells.map((c) => taken.get(cellKey(c))).find((j) => j !== undefined);
    if (hit !== undefined) problems.push(`blocks[${i}]: overlaps blocks[${hit}]`);
    for (const c of cells) taken.set(cellKey(c), i);
  });
  if (units.flat().length > mostUnits)
    problems.push(`blocks: at most ${mostUnits} cubes of side 1 in all`);
  if (problems.length > 0) return;
  s.blocks.forEach((b, i) => {
    const [x0, y0, z0] = b.at;
    const [w, d] = sizeOf(b);
    if (z0 === 0) return;
    let held = false;
    for (let y = y0; y < y0 + d; y++)
      for (let x = x0; x < x0 + w; x++) held ||= taken.has(`${x},${y},${z0 - 1}`);
    if (!held) problems.push(`blocks[${i}]: hangs in the air; stand it on the floor or on a block`);
  });
  if (s.box)
    s.blocks.forEach((b, i) => {
      if (inBox(b, s.box!)) return;
      if (b.at[0] < s.box![0] + 1)
        problems.push(
          `blocks[${i}]: lies across a wall of the box; put it in the box or beside it, on its right`,
        );
      else if (hides(b, s.box!))
        problems.push(
          `blocks[${i}]: stands in front of the box in the picture; lay it lower or further right`,
        );
    });
  if (s.room)
    s.blocks.forEach((b, i) => {
      if (!inBox(b, s.room!)) problems.push(`blocks[${i}]: does not fit in the room`);
    });
}

function checkSight(s: BlocksScene, picture: Picture, problems: Problems): void {
  const shown = shownOf(s.blocks, picture);
  s.blocks.forEach((b, i) => {
    const path = `blocks[${i}]`;
    if (faces.every((f) => shown[i]![f].shown === 0))
      problems.push(`${path}: is hidden behind other blocks; a block in the scene is in sight`);
    if (b.die)
      for (const f of faces) {
        const given = b.die[f] !== undefined;
        if (given && !wholly(shown[i]!, f))
          problems.push(
            `${path}.die.${f}: the ${f} face is not wholly in sight; give pips only to faces in sight`,
          );
        if (!given && shown[i]![f].shown > 0)
          problems.push(`${path}.die: the ${f} face is in sight; give its pips`);
      }
    if (b.label !== undefined && !tagFace(shown[i]!))
      problems.push(`${path}.label: no face of the block is wholly in sight to carry it`);
  });
  checkTags(tagsOf(s, shown, frame(s)), problems);
}

/** checkTags refuses labels whose tags are too near one another to read. */
function checkTags(tags: readonly (Tag | undefined)[], problems: Problems): void {
  tags.forEach((t, i) => {
    for (let j = 0; j < i; j++) {
      const o = tags[j];
      if (t && o && gap(t, o) < 3)
        problems.push(`blocks[${i}].label: its tag overlaps the tag of blocks[${j}]`);
    }
  });
}

function check(scene: Obj, problems: Problems): void {
  if (isCuboids(scene)) {
    checkCuboids(scene, problems);
    return;
  }
  only(scene, ["kind", "blocks", "box", "room", "show"], "scene", problems);
  const before = problems.length;
  list(scene.blocks, "blocks", problems, 1, mostBlocks).forEach((b, i) => {
    checkBlock(b, `blocks[${i}]`, problems);
  });
  if (scene.box !== undefined) checkXyz(scene.box, "box", 1, longest, problems);
  if (scene.room !== undefined) checkXyz(scene.room, "room", 1, longest, problems);
  if (scene.box !== undefined && scene.room !== undefined)
    problems.push("room: a scene has a box or a room, not both");
  const show = scene.show === undefined ? "picture" : oneOf(scene.show, shows, "show", problems);
  if (problems.length > before) return;
  const s = scene as unknown as BlocksScene;
  if (show !== "picture") {
    if (shellOf(s))
      problems.push(`show: a view shows the blocks alone; leave the box or the room out`);
    s.blocks.forEach((b, i) => {
      for (const m of ["label", "painted", "die"] as const)
        if (b[m] !== undefined)
          problems.push(`blocks[${i}].${m}: a view draws only the squares the blocks fill`);
    });
  }
  checkPlaces(s, problems);
  if (problems.length > 0) return;
  if (show !== "picture") return;
  if (frame(s).s < smallest)
    problems.push("blocks: they spread too far to draw; keep them closer together");
  else checkSight(s, pictureOfBlocks(s.blocks), problems);
}

// --- the drawing ------------------------------------------------------------------------------

function drawShell(pen: Pen, s: BlocksScene, at: (x: number, y: number, z: number) => P): void {
  const [W, D, H] = shellOf(s)!;
  const surfaces = [
    { d: poly([at(0, 0, 0), at(W, 0, 0), at(W, D, 0), at(0, D, 0)]), fill: soft },
    {
      d: poly([at(0, 0, 0), at(W, 0, 0), at(W, 0, H), at(0, 0, H)]),
      fill: mix(soft, "#ffffff", 0.5),
    },
    {
      d: poly([at(0, 0, 0), at(0, D, 0), at(0, D, H), at(0, 0, H)]),
      fill: mix(soft, "#ffffff", 0.25),
    },
  ];
  for (const f of surfaces) pen.el("path", { d: f.d, fill: f.fill, class: "wall" });
  let rules = "";
  const line = (a: P, b: P) => {
    rules += `M${n(a.x)} ${n(a.y)}L${n(b.x)} ${n(b.y)}`;
  };
  for (let x = 1; x < W; x++) {
    line(at(x, 0, 0), at(x, D, 0));
    line(at(x, 0, 0), at(x, 0, H));
  }
  for (let y = 1; y < D; y++) {
    line(at(0, y, 0), at(W, y, 0));
    line(at(0, y, 0), at(0, y, H));
  }
  for (let z = 1; z < H; z++) {
    line(at(0, 0, z), at(W, 0, z));
    line(at(0, 0, z), at(0, D, z));
  }
  if (rules)
    pen.el("path", { d: rules, fill: "none", stroke: faint, "stroke-width": 1.2, class: "rule" });
  for (const f of surfaces)
    pen.el("path", {
      d: f.d,
      fill: "none",
      stroke: ink,
      "stroke-width": 1.5,
      "stroke-linejoin": "round",
    });
}

function drawRims(pen: Pen, size: Xyz, at: (x: number, y: number, z: number) => P): void {
  const [W, D, H] = size;
  const edges: [P, P][] = [
    [at(0, D, 0), at(W, D, 0)],
    [at(W, D, 0), at(W, 0, 0)],
    [at(0, D, 0), at(0, D, H)],
    [at(W, D, 0), at(W, D, H)],
    [at(W, 0, 0), at(W, 0, H)],
    [at(0, D, H), at(W, D, H)],
    [at(W, D, H), at(W, 0, H)],
  ];
  // Glass: its edges are drawn over the blocks in the box, light, so they read as no edge of a block.
  pen.el("path", {
    d: edges.map(([a, b]) => `M${n(a.x)} ${n(a.y)}L${n(b.x)} ${n(b.y)}`).join(""),
    fill: "none",
    stroke: glass,
    "stroke-width": 1.6,
    "stroke-linecap": "round",
    class: "rim",
  });
}

function drawBlocks(pen: Pen, s: BlocksScene, picture: Picture, lay: Layout): void {
  const at = projector(lay.s, lay.ox, lay.oy);
  const px = ([u, m]: Corner): P => ({
    x: lay.ox + across * lay.s * u,
    y: lay.oy + (lay.s / 2) * m,
  });
  // Each unit face in sight, whole or by one of its two triangles, in the colour of its block.
  const drawn = new Set<string>();
  const faceOf = new Map<string, string[]>();
  for (const [name, seen] of picture.seen) {
    const key = `${seen.cube} ${seen.face}`;
    faceOf.set(key, [...(faceOf.get(key) ?? []), name]);
  }
  for (const [key, names] of faceOf) {
    if (drawn.has(key)) continue;
    drawn.add(key);
    const seen = picture.seen.get(names[0]!)!;
    const b = s.blocks[seen.block]!;
    const fill = tones(colourOf(b, seen.face))[seen.face];
    const d =
      names.length === 2
        ? poly(cornersOf(picture.units[seen.cube]!, seen.face, at))
        : poly(cornersOfTriangle(names[0]!).map((c) => px(c)));
    pen.el("path", {
      d,
      fill,
      stroke: fill,
      "stroke-width": 1,
      "stroke-linejoin": "round",
      class: "face",
    });
  }
  // The pips of a die, laid on each face it shows.
  s.blocks.forEach((b, i) => {
    if (!b.die) return;
    const unit = picture.units[picture.owner.indexOf(i)]!;
    for (const f of faces) {
      const value = b.die[f];
      if (value === undefined) continue;
      const sub = pen.sub();
      facePrint(sub, value);
      pen.add(`<g transform="${onFace(cornersOf(unit, f, at))}">${sub.markup()}</g>`);
    }
  });
  const lines = linesOf(picture, (k) => s.blocks[k]!.cubes === true);
  const path = (kind: "outline" | "unit") =>
    lines
      .filter((l) => l.kind === kind)
      .map((l) => `M${n(px(l.a).x)} ${n(px(l.a).y)}L${n(px(l.b).x)} ${n(px(l.b).y)}`)
      .join("");
  const units = path("unit");
  if (units)
    pen.el("path", {
      d: units,
      fill: "none",
      stroke: ink,
      "stroke-width": 1.2,
      "stroke-linecap": "round",
      class: "unit",
    });
  pen.el("path", {
    d: path("outline"),
    fill: "none",
    stroke: ink,
    "stroke-width": outline,
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
    class: "edge",
  });
}

function drawTags(pen: Pen, s: BlocksScene, tags: readonly (Tag | undefined)[]): void {
  tags.forEach((t, i) => {
    if (!t) return;
    pen.el("rect", {
      x: n(t.x0),
      y: n(t.y0),
      width: n(t.x1 - t.x0),
      height: n(t.y1 - t.y0),
      rx: 7,
      fill: "#ffffff",
      stroke: ink,
      "stroke-width": 1.5,
      class: "label",
    });
    pen.text((t.x0 + t.x1) / 2, (t.y0 + t.y1) / 2, pen.tongue.own(s.blocks[i]!.label!), {
      size: 16,
    });
  });
}

/** rowsOf are a view's squares by rows from the top, each row its columns from the left. */
function rowsOf(cells: ReadonlySet<string>): number[][] {
  const out: number[][] = [];
  for (const c of cells) {
    const [col, row] = c.split(",").map((v) => Number(v)) as [number, number];
    if (!out[row]) out[row] = [];
    out[row].push(col);
  }
  return out.map((row) => (row ?? []).sort((a, b) => a - b));
}

function drawView(pen: Pen, s: BlocksScene, from: View): { width: number; height: number } {
  const cells = viewOf(s.blocks, from);
  const rows = rowsOf(cells);
  const cols = Math.max(...rows.flat()) + 1;
  const q = Math.min(40, wide / cols, tall / rows.length);
  const at = (c: number, r: number): P => ({ x: margin + c * q, y: margin + r * q });
  let squares = "";
  let edges = "";
  rows.forEach((row, r) => {
    for (const c of row) {
      const [a, b] = [at(c, r), at(c + 1, r + 1)];
      squares += `M${n(a.x)} ${n(a.y)}H${n(b.x)}V${n(b.y)}H${n(a.x)}Z`;
      // The outline runs where a square of the view meets no square.
      const near: [string, P, P][] = [
        [`${c},${r - 1}`, a, at(c + 1, r)],
        [`${c + 1},${r}`, at(c + 1, r), b],
        [`${c},${r + 1}`, at(c, r + 1), b],
        [`${c - 1},${r}`, a, at(c, r + 1)],
      ];
      for (const [k, p, e] of near)
        if (!cells.has(k)) edges += `M${n(p.x)} ${n(p.y)}L${n(e.x)} ${n(e.y)}`;
    }
  });
  pen.el("path", { d: squares, fill: soft, stroke: faint, "stroke-width": 1.5, class: "square" });
  pen.el("path", {
    d: edges,
    fill: "none",
    stroke: ink,
    "stroke-width": outline,
    "stroke-linecap": "round",
    class: "edge",
  });
  return { width: cols * q + 2 * margin, height: rows.length * q + 2 * margin };
}

// --- the words --------------------------------------------------------------------------------

const said = (v: readonly number[]) => `(${v.join(", ")})`;

function sayBlock(b: Block): string {
  const [w, d, h] = sizeOf(b);
  if (b.die) {
    const sides = faces.flatMap((f) =>
      b.die![f] === undefined
        ? []
        : [`${b.die![f]} ${f === "top" ? "on top" : f === "front" ? "in front" : "on the right"}`],
    );
    return `a die at ${said(b.at)} showing ${listOf(sides)}${b.label ? `, labelled ${b.label}` : ""}`;
  }
  const color = colors[b.color ?? "white"].word;
  const what =
    w === 1 && d === 1 && h === 1
      ? `${color} cube of side 1`
      : `${color} block ${w} wide, ${d} deep and ${h} high`;
  const more = [
    b.cubes ? "ruled into cubes of side 1" : "",
    b.painted
      ? b.painted.length === 6
        ? "painted on all six faces"
        : `painted on the ${listOf(b.painted)}`
      : "",
    b.painted && b.painted.length < 6 ? "the other faces plain white" : "",
    b.label ? `labelled ${b.label}` : "",
  ].filter((m) => m !== "");
  return `${article(what)} at ${said(b.at)}${more.length > 0 ? `, ${more.join(", ")}` : ""}`;
}

/** placed parts the blocks into those in the box, in the room or on the table, and those beside a box. */
function placed(s: BlocksScene): { inside: Block[]; beside: Block[] } {
  const box = s.box;
  if (!box) return { inside: s.blocks, beside: [] };
  return {
    inside: s.blocks.filter((b) => inBox(b, box)),
    beside: s.blocks.filter((b) => !inBox(b, box)),
  };
}

/** runsOf parts a view's row into its runs of squares side by side, each its first and last from 1. */
function runsOf(row: readonly number[]): [number, number][] {
  const runs: [number, number][] = [];
  for (const c of row) {
    const last = runs[runs.length - 1];
    if (last?.[1] === c) last[1] = c + 1;
    else runs.push([c + 1, c + 1]);
  }
  return runs;
}

function sayView(s: BlocksScene, from: View): string {
  const rows = rowsOf(viewOf(s.blocks, from)).map((row, r) => {
    const runs = runsOf(row).map(([a, b]) => (a === b ? `${a}` : `${a} to ${b}`));
    return `row ${r + 1}, ${runs.length === 1 && !runs[0]!.includes(" ") ? "square" : "squares"} ${listOf(runs)}`;
  });
  const how =
    from === "front" ? "from the front" : from === "right" ? "from the right" : "from above";
  const count = viewOf(s.blocks, from).size;
  return `The blocks seen ${how}: a flat shape of ${count} ${count === 1 ? "square" : "squares"} of side 1, row by row from the top, the squares counted from the left: ${rows.join("; ")}.`;
}

// --- words in Russian ----------------------------------------------------------------------

/** The sides of a block in Russian, adjectives of "грань". */
const sideRu: Record<Side6, string> = {
  top: "верхняя",
  bottom: "нижняя",
  front: "передняя",
  back: "задняя",
  left: "левая",
  right: "правая",
};
const dieSideRu: Record<Face, string> = { top: "сверху", front: "спереди", right: "справа" };
const viewRu: Record<View, string> = { front: "спереди", right: "справа", top: "сверху" };
const axesRu = "x — вправо, y — к передней стороне, z — вверх";

/** sayBlockRu says a block in Russian, the same facts as sayBlock, in its order. */
function sayBlockRu(b: Block, tongue: Tongue): string {
  const [w, d, h] = sizeOf(b);
  const label = b.label === undefined ? "" : `подпись ${tongue.own(b.label)}`;
  if (b.die) {
    const sides = faces.flatMap((f) =>
      b.die![f] === undefined ? [] : [`${dieSideRu[f]} ${b.die![f]}`],
    );
    return `игральный кубик на месте ${said(b.at)}, точек на гранях: ${listRu(sides)}${label && `, ${label}`}`;
  }
  const color = colorsRu[b.color ?? "white"].m;
  const what =
    w === 1 && d === 1 && h === 1
      ? `${color} кубик со стороной 1`
      : `${color} блок шириной ${w}, глубиной ${d} и высотой ${h}`;
  const painted = b.painted ?? [];
  const more = [
    b.cubes ? "расчерчен на кубики со стороной 1" : "",
    painted.length === 6
      ? "покрашены все шесть граней"
      : painted.length > 1
        ? `покрашены грани: ${listRu(painted.map((f) => sideRu[f]))}`
        : painted.map((f) => `покрашена ${sideRu[f]} грань`).join(""),
    painted.length > 0 && painted.length < 6 ? "остальные грани белые" : "",
    label,
  ].filter((m) => m !== "");
  return `${what} на месте ${said(b.at)}${more.map((m) => `, ${m}`).join("")}`;
}

/** sayViewRu says a flat view in Russian, the same facts as sayView, in its order. */
function sayViewRu(s: BlocksScene, from: View): string {
  const cells = viewOf(s.blocks, from);
  const rows = rowsOf(cells).map((row, r) => {
    const runs = runsOf(row).map(([a, b]) => (a === b ? `${a}` : `${a}–${b}`));
    return `ряд ${r + 1} — ${row.length === 1 ? "квадрат" : "квадраты"} ${listRu(runs)}`;
  });
  const of = plural(cells.size, "квадрата", "квадратов", "квадратов");
  return `Блоки, вид ${viewRu[from]}: плоская фигура из ${cells.size} ${of} со стороной 1, по рядам сверху вниз, квадраты в ряду считаются слева: ${rows.join("; ")}.`;
}

function describeRu(s: BlocksScene, tongue: Tongue): string {
  const show = s.show ?? "picture";
  if (show !== "picture") return sayViewRu(s, show);
  const out: string[] = [];
  const place = "место блока — его задний левый нижний угол (x, y, z)";
  if (s.box) {
    const [w, d, h] = s.box;
    out.push(
      `Коробка шириной ${w}, глубиной ${d} и высотой ${h}, открытая сверху; её дно, задняя и левая стенки расчерчены на квадраты со стороной 1, передняя и правая стенки стеклянные; ${place}: ${axesRu}, от заднего левого угла коробки на дне.`,
    );
  } else if (s.room) {
    const [w, d, h] = s.room;
    out.push(
      `Угол комнаты: пол ${w} на ${d}, задняя и левая стены высотой ${h}, всё расчерчено на квадраты со стороной 1; ${place}: ${axesRu}, от угла на полу.`,
    );
  } else out.push(`Блоки на столе; ${place}: ${axesRu}.`);
  const say = (blocks: readonly Block[]) => blocks.map((b) => sayBlockRu(b, tongue)).join("; ");
  const { inside, beside } = placed(s);
  const where = s.box ? "В коробке" : s.room ? "В углу" : "На столе";
  if (inside.length > 0) out.push(`${where}: ${say(inside)}.`);
  if (beside.length > 0) out.push(`Рядом с коробкой, справа: ${say(beside)}.`);
  return out.join(" ");
}

function describe(scene: Obj, tongue: Tongue = english): string {
  if (isCuboids(scene)) return describeCuboids(scene, tongue);
  const s = scene as unknown as BlocksScene;
  if (tongue.lang === "ru") return describeRu(s, tongue);
  const show = s.show ?? "picture";
  if (show !== "picture") return sayView(s, show);
  const axes = "x runs to the right, y toward the front and z up";
  const out: string[] = [];
  if (s.box) {
    const [W, D, H] = s.box;
    out.push(
      `A box ${W} wide, ${D} deep and ${H} high, open at the top, its floor and its back and left walls ruled into squares of side 1, its front and right walls of glass; ${axes}, from its back left corner on the floor.`,
    );
  } else if (s.room) {
    const [W, D, H] = s.room;
    out.push(
      `The corner of a room: a floor ${W} by ${D} and its back and left walls ${H} high, ruled into squares of side 1; ${axes}, from the corner on the floor.`,
    );
  } else
    out.push(`Blocks on a table; ${axes}, each block from its back left corner at the bottom.`);
  const { inside, beside } = placed(s);
  const where = s.box ? "In the box" : s.room ? "In the corner" : "On the table";
  if (inside.length > 0) out.push(`${where}: ${inside.map((b) => sayBlock(b)).join("; ")}.`);
  if (beside.length > 0)
    out.push(`Beside the box, on its right: ${beside.map((b) => sayBlock(b)).join("; ")}.`);
  return out.join(" ");
}

export const blocks: Kind = {
  kind: "blocks",
  members: ["kind", "blocks", "box", "room", "show", "cuboids", "unit"],
  languages: ["en", "ru"],
  check,
  draw(scene: Obj, pen: Pen) {
    if (isCuboids(scene)) return drawCuboids(scene, pen);
    const s = scene as unknown as BlocksScene;
    const show = s.show ?? "picture";
    if (show !== "picture") return drawView(pen, s, show);
    const lay = frame(s);
    const at = projector(lay.s, lay.ox, lay.oy);
    const picture = pictureOfBlocks(s.blocks);
    if (shellOf(s)) drawShell(pen, s, at);
    drawBlocks(pen, s, picture, lay);
    if (s.box) drawRims(pen, s.box, at);
    const tags = tagsOf(s, shownOf(s.blocks, picture), lay, pen.tongue);
    // English is checked before it is drawn; the labels of another tongue are measured only here.
    if (pen.tongue.lang !== "en") {
      const problems: Problems = [];
      checkTags(tags, problems);
      tags.forEach((t, i) => {
        if (t && (t.x0 < 2 || t.x1 > lay.width - 2))
          problems.push(`blocks[${i}].label: too long in ${pen.tongue.lang} for the picture`);
      });
      if (problems.length > 0) throw new SceneError(problems);
    }
    drawTags(pen, s, tags);
    return { width: lay.width, height: lay.height };
  },
  describe,
};
