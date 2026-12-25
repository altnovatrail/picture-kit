import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, type Tongue } from "../lang.ts";
import type { Pen } from "../pen.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems, text } from "../read.ts";
import {
  adjective,
  agree,
  colorsRu,
  coloured,
  counted,
  described,
  type Noun,
  noun,
  plural,
} from "../ru.ts";
import {
  type ColorName,
  colorNames,
  colors,
  faint,
  ink,
  isColor,
  outline,
  soft,
} from "../style.ts";
import { n, type P, poly } from "../svg.ts";
import { checkThing, drawThing, nounOf, type Thing, wordOf } from "../things.ts";
import { article } from "../words.ts";

/**
 * Tiles: square or hexagonal tiles in a row, a grid or a ring, touching or
 * apart. A tile has a fill and a pattern — coloured lines joining the
 * midpoints of its edges, coloured parts, dots, a thing — or is the "?" a
 * question asks about, or an empty place. A tile may be turned in steps of
 * its symmetry; the program turns the pattern itself, by edges and corners,
 * so a turned tile is exactly the tile the scene means.
 */
export const tileShapes = ["square", "hexagon"] as const;
export type TileShape = (typeof tileShapes)[number];
export const layouts = ["row", "grid", "ring"] as const;
export type Layout = (typeof layouts)[number];

export const squareEdges = ["top", "right", "bottom", "left"] as const;
export const hexEdges = [
  "top-right",
  "right",
  "bottom-right",
  "bottom-left",
  "left",
  "top-left",
] as const;
export const squareParts = ["half", "diagonal", "quarter", "wedge", "corner"] as const;
export const hexParts = ["wedge", "third", "half"] as const;

export type Link = { from: string; to: string; color: ColorName; straight?: boolean };
export type Part = { part: string; color: ColorName; at?: number };
export type Tile = {
  fill?: ColorName;
  links?: Link[];
  parts?: Part[];
  dots?: { count: number; color?: ColorName };
  thing?: Thing;
  turn?: number;
  ask?: true;
  empty?: true;
  label?: string;
};
export type TilesScene = {
  kind: "tiles";
  shape: TileShape;
  layout: Layout;
  columns?: number;
  rows?: number;
  apart?: boolean;
  tiles: Tile[];
  centre?: Tile;
};

const tileMembers = ["fill", "links", "parts", "dots", "thing", "turn", "ask", "empty", "label"];

function edgesOf(shape: TileShape): readonly string[] {
  return shape === "square" ? squareEdges : hexEdges;
}

function sidesOf(shape: TileShape): number {
  return shape === "square" ? 4 : 6;
}

/** ringCount is how many tiles go round a ring of the shape. */
function ringCount(scene: { shape: TileShape; columns?: number; rows?: number }): number {
  if (scene.shape === "hexagon") return 6;
  const c = scene.columns ?? 3;
  const r = scene.rows ?? 3;
  return 2 * (c + r) - 4;
}

function checkTile(t: unknown, path: string, scene: Obj, problems: Problems): void {
  const shape = scene.shape as TileShape;
  if (!isObj(t)) {
    problems.push(`${path}: must be a tile`);
    return;
  }
  only(t, tileMembers, path, problems);
  if (t.label !== undefined) {
    text(t.label, `${path}.label`, problems, 4);
    if (scene.layout !== "row") problems.push(`${path}.label: a label goes only under a row`);
  }
  if (t.ask !== undefined || t.empty !== undefined) {
    if (t.ask !== undefined && t.ask !== true) problems.push(`${path}.ask: must be true`);
    if (t.empty !== undefined && t.empty !== true) problems.push(`${path}.empty: must be true`);
    if (t.ask !== undefined && t.empty !== undefined)
      problems.push(`${path}: a tile is ask or empty, not both`);
    for (const m of ["fill", "links", "parts", "dots", "thing", "turn"])
      if (t[m] !== undefined)
        problems.push(`${path}.${m}: a tile that is ask or empty has no pattern`);
    return;
  }
  if (t.fill !== undefined && !isColor(t.fill))
    problems.push(`${path}.fill: must be a colour: ${colorNames.join(", ")}`);
  const sides = sidesOf(shape);
  if (t.turn !== undefined) int(t.turn, `${path}.turn`, problems, 0, sides - 1);
  const edges = edgesOf(shape);
  if (t.links !== undefined) {
    const used = new Set<string>();
    list(t.links, `${path}.links`, problems, 1, sides / 2).forEach((l, i) => {
      const at = `${path}.links[${i}]`;
      if (!isObj(l)) {
        problems.push(`${at}: must be a line from an edge to an edge`);
        return;
      }
      only(l, ["from", "to", "color", "straight"], at, problems);
      for (const end of ["from", "to"] as const) {
        const e = oneOf(l[end], edges, `${at}.${end}`, problems);
        if (edges.includes(l[end] as string)) {
          if (used.has(e)) problems.push(`${at}.${end}: the ${e} edge already has a line`);
          used.add(e);
        }
      }
      if (l.from === l.to && edges.includes(l.from as string))
        problems.push(`${at}.to: a line joins two different edges`);
      if (!isColor(l.color)) problems.push(`${at}.color: must be a colour`);
      if (l.straight !== undefined && typeof l.straight !== "boolean")
        problems.push(`${at}.straight: must be true or false`);
    });
  }
  if (t.parts !== undefined) {
    const kinds = shape === "square" ? squareParts : hexParts;
    list(t.parts, `${path}.parts`, problems, 1, sides).forEach((p, i) => {
      const at = `${path}.parts[${i}]`;
      if (!isObj(p)) {
        problems.push(`${at}: must be a part and a colour`);
        return;
      }
      only(p, ["part", "color", "at"], at, problems);
      oneOf(p.part, kinds, `${at}.part`, problems);
      if (!isColor(p.color)) problems.push(`${at}.color: must be a colour`);
      if (p.at !== undefined) int(p.at, `${at}.at`, problems, 0, sides - 1);
    });
  }
  if (t.dots !== undefined) {
    if (!isObj(t.dots)) problems.push(`${path}.dots: must hold a count`);
    else {
      only(t.dots, ["count", "color"], `${path}.dots`, problems);
      int(t.dots.count, `${path}.dots.count`, problems, 1, 9);
      if (t.dots.color !== undefined && !isColor(t.dots.color))
        problems.push(`${path}.dots.color: must be a colour`);
    }
  }
  if (t.thing !== undefined) {
    checkThing(t.thing, `${path}.thing`, problems);
    if (t.dots !== undefined)
      problems.push(`${path}.thing: a tile holds dots or a thing, not both`);
    if (t.links !== undefined)
      problems.push(`${path}.thing: a tile holds lines or a thing, not both`);
  }
}

// Geometry. A tile is drawn around its centre; its vertices go clockwise, and
// edge k joins vertex k and vertex k + 1, so a turn of one step moves every
// edge to the next one.

function vertices(shape: TileShape, cx: number, cy: number, s: number): P[] {
  if (shape === "square") {
    const h = s / 2;
    return [
      { x: cx - h, y: cy - h },
      { x: cx + h, y: cy - h },
      { x: cx + h, y: cy + h },
      { x: cx - h, y: cy + h },
    ];
  }
  const r = s / Math.sqrt(3);
  return Array.from({ length: 6 }, (_, k) => {
    const a = (-90 + 60 * k) * (Math.PI / 180);
    return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
  });
}

function mid(a: P, b: P): P {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

/** meet is where the lines through a, b and through c, d cross, if they do. */
function meet(a: P, b: P, c: P, d: P): P | undefined {
  const d1 = { x: b.x - a.x, y: b.y - a.y };
  const d2 = { x: d.x - c.x, y: d.y - c.y };
  const den = d1.x * d2.y - d1.y * d2.x;
  if (Math.abs(den) < 1e-9) return undefined;
  const t = ((c.x - a.x) * d2.y - (c.y - a.y) * d2.x) / den;
  return { x: a.x + t * d1.x, y: a.y + t * d1.y };
}

/** turnPoint turns p about c by steps of a tile's symmetry, clockwise. */
function turnPoint(p: P, c: P, steps: number, sides: number): P {
  const q = ((steps % sides) + sides) % sides;
  if (q === 0) return p;
  const dx = p.x - c.x;
  const dy = p.y - c.y;
  if (sides === 4) {
    // Quarter turns swap coordinates, so they stay exact.
    if (q === 1) return { x: c.x - dy, y: c.y + dx };
    if (q === 2) return { x: c.x - dx, y: c.y - dy };
    return { x: c.x + dy, y: c.y - dx };
  }
  const a = (q * 2 * Math.PI) / sides;
  return {
    x: c.x + dx * Math.cos(a) - dy * Math.sin(a),
    y: c.y + dx * Math.sin(a) + dy * Math.cos(a),
  };
}

function linkPath(v: P[], a: number, b: number, straight: boolean): string {
  const k = v.length;
  const ea = [v[a]!, v[(a + 1) % k]!] as const;
  const eb = [v[b]!, v[(b + 1) % k]!] as const;
  const ma = mid(...ea);
  const mb = mid(...eb);
  const p = straight ? undefined : meet(ea[0], ea[1], eb[0], eb[1]);
  if (!p) return `M${n(ma.x)} ${n(ma.y)}L${n(mb.x)} ${n(mb.y)}`;
  const r = Math.hypot(ma.x - p.x, ma.y - p.y);
  const from = Math.atan2(ma.y - p.y, ma.x - p.x);
  const to = Math.atan2(mb.y - p.y, mb.x - p.x);
  const sweep = (((to - from) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) < Math.PI ? 1 : 0;
  return `M${n(ma.x)} ${n(ma.y)}A${n(r)} ${n(r)} 0 0 ${sweep} ${n(mb.x)} ${n(mb.y)}`;
}

function partPath(shape: TileShape, part: string, k: number, c: P, s: number): string {
  if (shape === "hexagon") {
    const v = vertices(shape, c.x, c.y, s);
    const span = part === "wedge" ? 1 : part === "third" ? 2 : 3;
    const pts = [c];
    for (let i = 0; i <= span; i++) pts.push(v[(k + i) % 6]!);
    return poly(pts);
  }
  const h = s / 2;
  const t = (x: number, y: number) => turnPoint({ x: c.x + x, y: c.y + y }, c, k, 4);
  switch (part) {
    case "half":
      return poly([t(-h, -h), t(h, -h), t(h, 0), t(-h, 0)]);
    case "diagonal":
      return poly([t(-h, -h), t(h, -h), t(-h, h)]);
    case "quarter":
      return poly([t(-h, -h), t(0, -h), t(0, 0), t(-h, 0)]);
    case "wedge":
      return poly([t(-h, -h), t(h, -h), t(0, 0)]);
    default: {
      const o = t(-h, -h);
      const a = t(0, -h);
      const b = t(-h, 0);
      return `M${n(o.x)} ${n(o.y)}L${n(a.x)} ${n(a.y)}A${n(h)} ${n(h)} 0 0 1 ${n(b.x)} ${n(b.y)}Z`;
    }
  }
}

/** The places of dots, as a die shows them, in units of a tile's half. */
const dotPlaces: Record<number, [number, number][]> = {
  1: [[0, 0]],
  2: [
    [-1, -1],
    [1, 1],
  ],
  3: [
    [-1, -1],
    [0, 0],
    [1, 1],
  ],
  4: [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ],
  5: [
    [-1, -1],
    [1, -1],
    [0, 0],
    [1, 1],
    [-1, 1],
  ],
  6: [
    [-1, -1],
    [-1, 0],
    [-1, 1],
    [1, -1],
    [1, 0],
    [1, 1],
  ],
  7: [
    [-1, -1],
    [-1, 0],
    [-1, 1],
    [0, 0],
    [1, -1],
    [1, 0],
    [1, 1],
  ],
  8: [
    [-1, -1],
    [0, -1],
    [1, -1],
    [-1, 0],
    [1, 0],
    [-1, 1],
    [0, 1],
    [1, 1],
  ],
  9: [
    [-1, -1],
    [0, -1],
    [1, -1],
    [-1, 0],
    [0, 0],
    [1, 0],
    [-1, 1],
    [0, 1],
    [1, 1],
  ],
};

function tilePath(shape: TileShape, c: P, s: number): string {
  return poly(vertices(shape, c.x, c.y, s));
}

/** drawFace draws a tile's fill and pattern; its outline comes later. */
function drawFace(pen: Pen, shape: TileShape, tile: Tile, c: P, s: number): void {
  const sides = sidesOf(shape);
  const turn = tile.turn ?? 0;
  pen.el("path", { d: tilePath(shape, c, s), fill: colors[tile.fill ?? "white"].fill });
  for (const p of tile.parts ?? [])
    pen.el("path", {
      d: partPath(shape, p.part, (p.at ?? 0) + turn, c, s),
      fill: colors[p.color].fill,
      stroke: ink,
      "stroke-width": 1.5,
      "stroke-linejoin": "round",
    });
  const side = shape === "square" ? s : s / Math.sqrt(3);
  const width = side * 0.13;
  const v = vertices(shape, c.x, c.y, s);
  const edges = edgesOf(shape);
  for (const l of tile.links ?? []) {
    const a = (edges.indexOf(l.from) + turn) % sides;
    const b = (edges.indexOf(l.to) + turn) % sides;
    const d = linkPath(v, a, b, l.straight === true);
    pen.el("path", { d, fill: "none", stroke: ink, "stroke-width": width + 3 });
    pen.el("path", { d, fill: "none", stroke: colors[l.color].fill, "stroke-width": width });
  }
  if (tile.dots) {
    const unit = shape === "square" ? s * 0.27 : s * 0.25;
    const color = tile.dots.color ?? "black";
    for (const [x, y] of dotPlaces[tile.dots.count] ?? []) {
      const p = turnPoint({ x: c.x + x * unit, y: c.y + y * unit }, c, turn, sides);
      pen.el("circle", {
        cx: p.x,
        cy: p.y,
        r: s * 0.085,
        fill: colors[color].fill,
        stroke: ink,
        "stroke-width": 1.5,
      });
    }
  }
  if (tile.thing !== undefined) {
    const deg = (turn * 360) / sides;
    if (deg !== 0) pen.add(`<g transform="rotate(${deg} ${n(c.x)} ${n(c.y)})">`);
    drawThing(pen, tile.thing, c.x, c.y, s * (shape === "square" ? 0.66 : 0.6));
    if (deg !== 0) pen.add("</g>");
  }
}

type Placed = { tile: Tile; c: P };

/** places lays the tiles out, centred on 0, 0 per their layout. */
function places(scene: TilesScene, s: number): Placed[] {
  const gap = scene.apart ? s * 0.22 : 0;
  const out: Placed[] = [];
  if (scene.shape === "square") {
    const step = s + gap;
    const at = (col: number, row: number) => ({ x: col * step, y: row * step });
    if (scene.layout === "row")
      scene.tiles.forEach((tile, i) => {
        out.push({ tile, c: at(i, 0) });
      });
    else if (scene.layout === "grid") {
      const cols = scene.columns ?? 3;
      scene.tiles.forEach((tile, i) => {
        out.push({ tile, c: at(i % cols, Math.floor(i / cols)) });
      });
    } else {
      const cols = scene.columns ?? 3;
      const rows = scene.rows ?? 3;
      const cells: [number, number][] = [];
      for (let x = 0; x < cols; x++) cells.push([x, 0]);
      for (let y = 1; y < rows; y++) cells.push([cols - 1, y]);
      for (let x = cols - 2; x >= 0; x--) cells.push([x, rows - 1]);
      for (let y = rows - 2; y >= 1; y--) cells.push([0, y]);
      scene.tiles.forEach((tile, i) => {
        out.push({ tile, c: at(...cells[i]!) });
      });
      if (scene.centre) out.push({ tile: scene.centre, c: at(1, 1) });
    }
    return out;
  }
  const dx = s + gap;
  const dy = (s * Math.sqrt(3)) / 2 + gap * 0.87;
  if (scene.layout === "row")
    scene.tiles.forEach((tile, i) => {
      out.push({ tile, c: { x: i * dx, y: 0 } });
    });
  else if (scene.layout === "grid") {
    const cols = scene.columns ?? 3;
    scene.tiles.forEach((tile, i) => {
      const row = Math.floor(i / cols);
      out.push({ tile, c: { x: (i % cols) * dx + (row % 2 === 1 ? dx / 2 : 0), y: row * dy } });
    });
  } else {
    scene.tiles.forEach((tile, i) => {
      const a = ((-120 + 60 * i) * Math.PI) / 180;
      out.push({ tile, c: { x: dx * Math.cos(a), y: dx * Math.sin(a) } });
    });
    if (scene.centre) out.push({ tile: scene.centre, c: { x: 0, y: 0 } });
  }
  return out;
}

/** across is how many tiles side by side the layout is at its widest. */
function across(scene: TilesScene): number {
  if (scene.layout === "row") return scene.tiles.length;
  if (scene.layout === "ring") return scene.shape === "hexagon" ? 3 : (scene.columns ?? 3);
  const cols = scene.columns ?? 3;
  return scene.shape === "hexagon" && scene.tiles.length > cols ? cols + 0.5 : cols;
}

/** side is a tile's side at the picture's own size: as large as the widest line lets it. */
export function side(scene: TilesScene): number {
  const wide = across(scene);
  const gapRatio = scene.apart ? 0.22 : 0;
  return Math.min(
    scene.layout === "row" ? 90 : 86,
    600 / (wide + gapRatio * Math.max(0, wide - 1)),
  );
}

// Words for the text that reads the picture.

const squareCorners = ["top-left", "top-right", "bottom-right", "bottom-left"];

function sayPart(shape: TileShape, p: Part, turn: number): string {
  const sides = sidesOf(shape);
  const k = ((p.at ?? 0) + turn) % sides;
  const color = colors[p.color].word;
  if (shape === "hexagon") {
    const at = (i: number) => hexEdges[(k + i) % 6]!;
    if (p.part === "wedge") return `the ${color} wedge at the ${at(0)} edge`;
    if (p.part === "third") return `the ${color} third at the ${at(0)} and ${at(1)} edges`;
    return `the ${color} half along the ${at(0)}, ${at(1)} and ${at(2)} edges`;
  }
  switch (p.part) {
    case "half":
      return `the ${color} ${squareEdges[k]} half`;
    case "diagonal":
      return `the ${color} ${squareCorners[k]} half, cut on the diagonal`;
    case "quarter":
      return `the ${color} ${squareCorners[k]} quarter`;
    case "wedge":
      return `the ${color} triangle from the centre to the ${squareEdges[k]} edge`;
    default:
      return `${article(color)} quarter circle in the ${squareCorners[k]} corner`;
  }
}

function sayTile(shape: TileShape, tile: Tile): string {
  if (tile.ask) return "a question mark";
  if (tile.empty) return "an empty place";
  const sides = sidesOf(shape);
  const turn = tile.turn ?? 0;
  const edges = edgesOf(shape);
  const bits: string[] = [`${colors[tile.fill ?? "white"].word}`];
  for (const p of tile.parts ?? []) bits.push(sayPart(shape, p, turn));
  for (const l of tile.links ?? []) {
    const a = edges[(edges.indexOf(l.from) + turn) % sides];
    const b = edges[(edges.indexOf(l.to) + turn) % sides];
    const straight =
      l.straight === true ||
      (shape === "square"
        ? (edges.indexOf(l.from) - edges.indexOf(l.to) + 4) % 2 === 0
        : (edges.indexOf(l.from) - edges.indexOf(l.to) + 6) % 6 === 3);
    bits.push(
      `${article(colors[l.color].word)} ${straight ? "line" : "arc"} joining the ${a} and ${b} edges`,
    );
  }
  if (tile.dots) {
    const k = tile.dots.count;
    bits.push(`${k} ${colors[tile.dots.color ?? "black"].word} dot${k === 1 ? "" : "s"}`);
  }
  if (tile.thing !== undefined) {
    const turned =
      turn === 0
        ? ""
        : shape === "square"
          ? [
              "",
              " turned a quarter turn clockwise",
              " upside down",
              " turned a quarter turn anticlockwise",
            ][turn]
          : ` turned ${turn * 60} degrees clockwise`;
    bits.push(`${article(wordOf(tile.thing))}${turned}`);
  }
  return bits.length === 1 ? `${bits[0]}, plain` : `${bits[0]}, with ${bits.slice(1).join(", ")}`;
}

// The words in Russian. A side of a tile is named by adjectives that agree with "сторона", and a
// corner by those that agree with the part it holds: "верхняя левая четверть", "в верхнем левом
// углу".

const tileRu = noun("f", "плитка", "плитки", "плиток", "плитки");
const dotRu = noun("f", "точка", "точки", "точек", "точки");
const rowRu = noun("m", "ряд", "ряда", "рядов", "ряды");
/** The words of each side: nominative, genitive, accusative, all feminine, as "сторона" takes them. */
const sideRu: Record<string, { nom: string; gen: string; acc: string }> = {
  top: { nom: "верхняя", gen: "верхней", acc: "верхнюю" },
  right: { nom: "правая", gen: "правой", acc: "правую" },
  bottom: { nom: "нижняя", gen: "нижней", acc: "нижнюю" },
  left: { nom: "левая", gen: "левой", acc: "левую" },
};
/** sideWords gives a side, of a square or of a hexagon, in a case: "верхней правой". */
function sideWords(edge: string, form: "nom" | "gen" | "acc"): string {
  return edge
    .split("-")
    .map((part) => sideRu[part]![form])
    .join(" ");
}
/** The corners of a square, in the feminine nominative and the masculine prepositional. */
const cornerRu = [
  { f: "верхняя левая", loc: "верхнем левом" },
  { f: "верхняя правая", loc: "верхнем правом" },
  { f: "нижняя правая", loc: "нижнем правом" },
  { f: "нижняя левая", loc: "нижнем левом" },
];

function colourRu(color: ColorName, of: Noun): string {
  return agree(colorsRu[color], of);
}

/** A part, a line or an arc is feminine — "половина", "линия" —; a wedge is masculine. */
const fem = noun("f", "", "", "", "");
const masc = noun("m", "", "", "", "");

function sayPartRu(shape: TileShape, p: Part, turn: number): string {
  const sides = sidesOf(shape);
  const k = ((p.at ?? 0) + turn) % sides;
  if (shape === "hexagon") {
    const at = (i: number) => sideWords(hexEdges[(k + i) % 6]!, "gen");
    if (p.part === "wedge") return `${colourRu(p.color, masc)} клин у ${at(0)} стороны`;
    if (p.part === "third") return `${colourRu(p.color, fem)} треть у ${at(0)} и ${at(1)} сторон`;
    return `${colourRu(p.color, fem)} половина вдоль ${at(0)}, ${at(1)} и ${at(2)} сторон`;
  }
  const color = colourRu(p.color, fem);
  switch (p.part) {
    case "half":
      return `${color} ${sideWords(squareEdges[k]!, "nom")} половина`;
    case "diagonal":
      return `${color} ${cornerRu[k]!.f} половина, отрезанная по диагонали`;
    case "quarter":
      return `${color} ${cornerRu[k]!.f} четверть`;
    case "wedge":
      return `${colourRu(p.color, masc)} треугольник от центра к ${sideWords(squareEdges[k]!, "gen")} стороне`;
    default:
      return `${color} четверть круга в ${cornerRu[k]!.loc} углу`;
  }
}

/** turnedRu says how a tile's thing is turned, the participle agreeing with the thing. */
function turnedRu(shape: TileShape, turn: number, of: Noun): string {
  const turned = agree(adjective("повёрнутый"), of);
  if (shape === "hexagon")
    return `, ${turned} на ${turn * 60} ${plural(turn * 60, "градус", "градуса", "градусов")} по часовой стрелке`;
  if (turn === 2) return `, ${agree(adjective("перевёрнутый"), of)} вверх ногами`;
  return `, ${turned} на четверть оборота ${turn === 1 ? "по часовой стрелке" : "против часовой стрелки"}`;
}

function sayTileRu(shape: TileShape, tile: Tile): string {
  if (tile.ask) return "знак вопроса";
  if (tile.empty) return "пустое место";
  const sides = sidesOf(shape);
  const turn = tile.turn ?? 0;
  const edges = edgesOf(shape);
  const bits: string[] = [];
  for (const p of tile.parts ?? []) bits.push(sayPartRu(shape, p, turn));
  for (const l of tile.links ?? []) {
    const a = edges[(edges.indexOf(l.from) + turn) % sides]!;
    const b = edges[(edges.indexOf(l.to) + turn) % sides]!;
    const straight =
      l.straight === true ||
      (shape === "square"
        ? (edges.indexOf(l.from) - edges.indexOf(l.to) + 4) % 2 === 0
        : (edges.indexOf(l.from) - edges.indexOf(l.to) + 6) % 6 === 3);
    bits.push(
      `${colourRu(l.color, fem)} ${straight ? "линия" : "дуга"}, соединяющая ${sideWords(a, "acc")} и ${sideWords(b, "acc")} стороны`,
    );
  }
  if (tile.dots) bits.push(counted(tile.dots.count, coloured(tile.dots.color ?? "black", dotRu)));
  if (tile.thing !== undefined) {
    const of = nounOf(tile.thing);
    bits.push(`${of.one}${turn === 0 ? "" : turnedRu(shape, turn, of)}`);
  }
  const fill = colourRu(tile.fill ?? "white", tileRu);
  return bits.length === 0 ? `${fill}, без узора` : `${fill}, на ней: ${bits.join("; ")}`;
}

function describeRu(typed: TilesScene, tongue: Tongue): string {
  const shape = typed.shape;
  const kindOf = adjective(shape === "square" ? "квадратный" : "шестиугольный");
  const k = typed.tiles.length;
  const some = described(kindOf, tileRu, k);
  const say = (t: Tile, name: string) => `${name}: ${sayTileRu(shape, t)}.`;
  const touch = typed.apart ? "на расстоянии друг от друга" : "вплотную";
  if (typed.layout === "row") {
    const [only_] = typed.tiles;
    if (k === 1 && only_)
      return `Одна ${kindOf.f} плитка${only_.label ? `, подпись ${tongue.own(only_.label)}` : ""}: ${sayTileRu(shape, only_)}.`;
    const named = (t: Tile, i: number) => say(t, `Плитка ${t.label ? tongue.own(t.label) : i + 1}`);
    return `Ряд: ${some}, ${touch}, слева направо. ${typed.tiles.map((t, i) => named(t, i)).join(" ")}`;
  }
  if (typed.layout === "grid") {
    const cols = typed.columns ?? 3;
    const rows = Math.ceil(k / cols);
    const shift = shape === "hexagon" ? " (каждый второй ряд сдвинут на полплитки вправо)" : "";
    const words = typed.tiles.map((t, i) =>
      say(t, `Ряд ${Math.floor(i / cols) + 1}, плитка ${(i % cols) + 1}`),
    );
    return `Сетка: ${some}, ${touch}, ${counted(rows, rowRu)}, до ${cols} ${cols === 1 ? "плитки" : "плиток"} в ряду${shift}, по рядам, начиная слева сверху. ${words.join(" ")}`;
  }
  const round =
    shape === "square"
      ? `${some} по краю квадрата ${typed.columns ?? 3} на ${typed.rows ?? 3}`
      : `${some} вокруг места в середине`;
  const centre = typed.centre ? ` ${say(typed.centre, "В середине")}` : "";
  return `Кольцо: ${round}, ${touch}, по часовой стрелке, начиная слева сверху. ${typed.tiles
    .map((t, i) => say(t, `Плитка ${i + 1}`))
    .join(" ")}${centre}`;
}

export const tiles: Kind = {
  kind: "tiles",
  members: ["kind", "shape", "layout", "columns", "rows", "apart", "tiles", "centre"],
  languages: ["en", "ru"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    const shape = oneOf(scene.shape, tileShapes, "shape", problems);
    const layout = oneOf(scene.layout, layouts, "layout", problems);
    if (scene.apart !== undefined && typeof scene.apart !== "boolean")
      problems.push("apart: must be true or false");
    if (scene.columns !== undefined) {
      if (layout === "row") problems.push("columns: a row has no columns");
      else if (layout === "ring" && shape === "hexagon")
        problems.push("columns: a ring of hexagons is always 6 round one");
      else int(scene.columns, "columns", problems, layout === "ring" ? 3 : 1, 6);
    }
    if (scene.rows !== undefined) {
      if (layout !== "ring" || shape !== "square")
        problems.push(
          "rows: only a ring of squares has rows; a grid has as many as its tiles fill",
        );
      else int(scene.rows, "rows", problems, 3, 5);
    }
    if (problems.length > 0) return;
    const most =
      layout === "row" ? 8 : layout === "grid" ? 36 : ringCount(scene as unknown as TilesScene);
    const tilesList = list(scene.tiles, "tiles", problems, 1, most);
    if (layout === "ring" && tilesList.length !== most)
      problems.push(
        `tiles: a ring of ${shape === "square" ? `${scene.columns ?? 3} by ${scene.rows ?? 3} squares` : "hexagons"} holds exactly ${most}, clockwise from the top left`,
      );
    if (layout === "grid") {
      const cols = (scene.columns as number | undefined) ?? 3;
      if (Math.ceil(tilesList.length / cols) > 6)
        problems.push("tiles: a grid holds at most 6 rows");
    }
    tilesList.forEach((t, i) => {
      checkTile(t, `tiles[${i}]`, scene, problems);
    });
    if (scene.centre !== undefined) {
      if (layout !== "ring") problems.push("centre: only a ring has a centre");
      else if (shape === "square" && ((scene.columns ?? 3) !== 3 || (scene.rows ?? 3) !== 3))
        problems.push("centre: only a ring of 3 by 3 squares has a centre tile");
      else checkTile(scene.centre, "centre", scene, problems);
    }
  },
  draw(scene: Obj, pen: Pen) {
    const typed = scene as unknown as TilesScene;
    const shape = typed.shape;
    const s = side(typed);
    const placed = places(typed, s);
    // The box round every tile, so the picture starts at the margin.
    const half = shape === "square" ? s / 2 : s / Math.sqrt(3);
    const halfW = s / 2;
    const xs = placed.map((p) => p.c.x);
    const ys = placed.map((p) => p.c.y);
    const left = Math.min(...xs) - halfW;
    const top = Math.min(...ys) - half;
    const width = Math.max(...xs) + halfW - left;
    const height = Math.max(...ys) + half - top;
    const at = (p: P): P => ({ x: p.x - left + margin, y: p.y - top + margin });
    // Missing tiles first, so that the tiles round them keep whole outlines.
    for (const p of placed) {
      if (!p.tile.ask && !p.tile.empty) continue;
      const c = at(p.c);
      pen.el("path", {
        d: tilePath(shape, c, s),
        fill: p.tile.ask ? "#ffffff" : soft,
        stroke: p.tile.ask ? ink : faint,
        "stroke-width": outline,
        "stroke-dasharray": "6 5",
        "stroke-linejoin": "round",
      });
      if (p.tile.ask) pen.text(c.x, c.y, "?", { size: s * 0.5 });
    }
    for (const p of placed)
      if (!p.tile.ask && !p.tile.empty) drawFace(pen, shape, p.tile, at(p.c), s);
    for (const p of placed)
      if (!p.tile.ask && !p.tile.empty)
        pen.el("path", {
          d: tilePath(shape, at(p.c), s),
          fill: "none",
          stroke: ink,
          "stroke-width": outline,
          "stroke-linejoin": "round",
        });
    let bottom = height + 2 * margin;
    if (typed.tiles.some((t) => t.label)) {
      for (const p of placed) {
        if (!p.tile.label) continue;
        const c = at(p.c);
        pen.text(c.x, margin + height + 20, pen.tongue.own(p.tile.label), { size: 18 });
      }
      bottom += 32;
    }
    return { width: width + 2 * margin, height: bottom };
  },
  describe(scene: Obj, tongue: Tongue = english) {
    const typed = scene as unknown as TilesScene;
    if (tongue.lang === "ru") return describeRu(typed, tongue);
    const shape = typed.shape;
    const noun = shape === "square" ? "square tile" : "hexagonal tile";
    const k = typed.tiles.length;
    const say = (t: Tile, name: string) => `${name}: ${sayTile(shape, t)}.`;
    const touch = typed.apart ? "apart" : "touching";
    if (typed.layout === "row") {
      const [only_] = typed.tiles;
      if (k === 1 && only_)
        return `One ${noun}${only_.label ? `, labelled ${only_.label}` : ""}: ${sayTile(shape, only_)}.`;
      const named = (t: Tile, i: number) => say(t, t.label ? `Tile ${t.label}` : `Tile ${i + 1}`);
      return `A row of ${k} ${noun}s, ${touch}, from left to right. ${typed.tiles.map((t, i) => named(t, i)).join(" ")}`;
    }
    if (typed.layout === "grid") {
      const cols = typed.columns ?? 3;
      const rows = Math.ceil(k / cols);
      const shift =
        shape === "hexagon" ? " (every second row shifted half a tile to the right)" : "";
      const words = typed.tiles.map((t, i) =>
        say(t, `Row ${Math.floor(i / cols) + 1}, tile ${(i % cols) + 1}`),
      );
      return `A grid of ${k} ${noun}s, ${touch}, ${rows} row${rows === 1 ? "" : "s"} of up to ${cols}${shift}, row by row from the top left. ${words.join(" ")}`;
    }
    const round =
      shape === "square"
        ? `${k} square tiles round the edge of ${article(String(typed.columns ?? 3))} by ${typed.rows ?? 3} square`
        : "6 hexagonal tiles round a middle place";
    const centre = typed.centre ? ` ${say(typed.centre, "In the middle")}` : "";
    return `A ring of ${round}, ${touch}, clockwise from the top left. ${typed.tiles
      .map((t, i) => say(t, `Tile ${i + 1}`))
      .join(" ")}${centre}`;
  },
};
