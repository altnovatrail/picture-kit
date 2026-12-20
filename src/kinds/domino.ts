import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, type Tongue } from "../lang.ts";
import type { Pen } from "../pen.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems } from "../read.ts";
import { colorsRu, counted, noun } from "../ru.ts";
import {
  type ColorName,
  colorNames,
  colors,
  ink,
  isColor,
  outline,
  soft,
  textOn,
} from "../style.ts";
import { n } from "../svg.ts";
import { plural } from "./magic-parts.ts";

/**
 * Domino: tiles of two halves, each half 0 to 9 pips, "?" where the question
 * asks, or "cloud" for a half hidden under a cloud. layout lays them out:
 *
 * - row: apart, from left to right, standing upright with upright, else
 *   lying flat; a tile is [first, second] — top and bottom, or left and right.
 * - chain: lying flat end to end, from left to right.
 * - ring: end to end in a closed ring round the edge of a rectangle columns
 *   halves across (3 or more; as square as it can be unless given), clockwise
 *   from the top-left corner; a tile's halves go in that order, so that each
 *   tile's second half touches the next tile's first.
 * - grid: each tile an object with its halves, at — [row, column] of its
 *   first half, its top or left one, counted from 1 at the top left of a board
 *   of halves — and upright; no two tiles share a place.
 *
 * color is the tiles' face, white unless given.
 */
export const dominoLayouts = ["row", "chain", "ring", "grid"] as const;
export type DominoLayout = (typeof dominoLayouts)[number];
export type Half = number | "?" | "cloud";
export type Tile = [Half, Half];
export type Placed = { halves: Tile; at: [number, number]; upright?: boolean };
export type DominoScene = {
  kind: "domino";
  layout: DominoLayout;
  tiles: (Tile | Placed)[];
  upright?: boolean;
  columns?: number;
  color?: ColorName;
};

const room = 640 - 2 * margin;
const biggest = 54;
const gap = 18;
const board = 10;

/** pips are the places of the pips of each value in a 3 × 3 lattice, column and row, on an upright tile. */
const pips: [number, number][][] = [
  [],
  [[1, 1]],
  [
    [2, 0],
    [0, 2],
  ],
  [
    [2, 0],
    [1, 1],
    [0, 2],
  ],
  [
    [0, 0],
    [2, 0],
    [0, 2],
    [2, 2],
  ],
  [
    [0, 0],
    [2, 0],
    [1, 1],
    [0, 2],
    [2, 2],
  ],
  [
    [0, 0],
    [0, 1],
    [0, 2],
    [2, 0],
    [2, 1],
    [2, 2],
  ],
  [
    [0, 0],
    [0, 1],
    [0, 2],
    [1, 1],
    [2, 0],
    [2, 1],
    [2, 2],
  ],
  [
    [0, 0],
    [1, 0],
    [2, 0],
    [0, 1],
    [2, 1],
    [0, 2],
    [1, 2],
    [2, 2],
  ],
  [
    [0, 0],
    [1, 0],
    [2, 0],
    [0, 1],
    [1, 1],
    [2, 1],
    [0, 2],
    [1, 2],
    [2, 2],
  ],
];

type Place = [number, number];
/** A tile laid out: its halves, the places of its first and second half on a board of halves, row and column from 0, and its way. */
type Laid = { halves: Tile; places: [Place, Place]; upright: boolean };

function checkHalf(value: unknown, path: string, problems: Problems): void {
  if (value === "?" || value === "cloud") return;
  if (typeof value !== "number") {
    problems.push(`${path}: must be a number of pips from 0 to 9, "?" or "cloud"`);
    return;
  }
  int(value, path, problems, 0, 9);
}

function checkPair(value: unknown, path: string, problems: Problems): void {
  if (!Array.isArray(value) || value.length !== 2) {
    problems.push(`${path}: must be the two halves of a tile, such as [3, 5]`);
    return;
  }
  value.forEach((h, i) => {
    checkHalf(h, `${path}[${i}]`, problems);
  });
}

/** ringSize is the rectangle a ring of k tiles goes round: columns and rows of halves. */
function ringSize(k: number, columns?: number): { columns: number; rows: number } {
  const c = columns ?? Math.ceil((k + 2) / 2);
  return { columns: c, rows: k + 2 - c };
}

/** perimeter lists the places round the edge of a rectangle, clockwise from the top left. */
function perimeter(columns: number, rows: number): [number, number][] {
  const out: [number, number][] = [];
  for (let c = 0; c < columns; c++) out.push([0, c]);
  for (let r = 1; r < rows; r++) out.push([r, columns - 1]);
  for (let c = columns - 2; c >= 0; c--) out.push([rows - 1, c]);
  for (let r = rows - 2; r >= 1; r--) out.push([r, 0]);
  return out;
}

/** layOut places every tile of a scene on a board of halves; a row keeps its tiles apart. */
function layOut(s: DominoScene): Laid[] {
  if (s.layout === "grid")
    return (s.tiles as Placed[]).map((t) => {
      const [r, c] = [t.at[0] - 1, t.at[1] - 1];
      const upright = t.upright === true;
      return { halves: t.halves, places: [[r, c], upright ? [r + 1, c] : [r, c + 1]], upright };
    });
  const tiles = s.tiles as Tile[];
  if (s.layout === "ring") {
    const { columns, rows } = ringSize(tiles.length, s.columns);
    const edge = perimeter(columns, rows);
    return tiles.map((halves, i) => {
      const [a, b] = [edge[2 * i]!, edge[2 * i + 1]!];
      return { halves, places: [a, b], upright: a[1] === b[1] };
    });
  }
  const upright = s.layout === "row" && s.upright === true;
  return tiles.map((halves, i) => ({
    halves,
    places: upright
      ? [
          [0, i],
          [1, i],
        ]
      : [
          [0, 2 * i],
          [0, 2 * i + 1],
        ],
    upright,
  }));
}

/** extent is how many columns and rows of halves the laid tiles take. */
function extent(laid: Laid[]): { columns: number; rows: number } {
  const all = laid.flatMap((t) => t.places);
  return {
    columns: Math.max(...all.map((p) => p[1])) + 1,
    rows: Math.max(...all.map((p) => p[0])) + 1,
  };
}

/** halfSize is the side of a half that lets the picture fit. */
function halfSize(s: DominoScene, laid: Laid[]): number {
  if (s.layout === "row") {
    const across = laid.reduce((sum, t) => sum + (t.upright ? 1 : 2), 0);
    return Math.min(biggest, (room - gap * (laid.length - 1)) / across);
  }
  return Math.min(biggest, room / extent(laid).columns);
}

function drawPips(
  pen: Pen,
  value: number,
  x: number,
  y: number,
  h: number,
  upright: boolean,
  color: string,
): void {
  for (const [c, r] of pips[value]!) {
    const [u, v] = upright ? [c, r] : [2 - r, c];
    pen.el("circle", {
      class: "pip",
      cx: x + h * (0.26 + 0.24 * u),
      cy: y + h * (0.26 + 0.24 * v),
      r: h * 0.085,
      fill: color,
    });
  }
}

// A cloud: puffs over a half, each a circle x, y, r, in a unit square centred at 0, 0. Together
// they reach 0.45 from the centre each way, outline and all scaled to fit, so a cloud covers most
// of its half and stays inside it, clear of the line across the tile and of the half beside it.
const puffs: [number, number, number][] = [
  [-0.2, 0.14, 0.25],
  [0.2, 0.14, 0.25],
  [0, 0.16, 0.26],
  [-0.13, -0.15, 0.27],
  [0.17, -0.13, 0.25],
];
const puffsReach = 0.45;

/**
 * cloudScale is how many pixels a unit of the puffs takes over a half h pixels square: the puffs
 * and their outline end clear of the tile's edge, which a grid insets, and of the line across it.
 */
function cloudScale(h: number, inset: number): number {
  return (h / 2 - inset - outline - 3) / puffsReach;
}

/**
 * drawClouds draws a cloud over each half h pixels square centred at a
 * point: every puff outlined first, then every puff filled over the
 * outlines, so that a cloud has one outline round it.
 */
function drawClouds(
  pen: Pen,
  centres: readonly { x: number; y: number }[],
  h: number,
  inset: number,
): void {
  const u = cloudScale(h, inset);
  for (const pass of [0, 1])
    for (const c of centres)
      puffs.forEach(([x, y, r], i) => {
        pen.el("circle", {
          class: pass === 0 && i === 0 ? "cloud" : undefined,
          cx: c.x + x * u,
          cy: c.y + y * u,
          r: r * u,
          fill: soft,
          stroke: pass === 0 ? ink : undefined,
          "stroke-width": pass === 0 ? outline * 2 : undefined,
        });
      });
}

/** drawTile draws a tile with its top left at x, y, its half h pixels square. */
function drawTile(
  pen: Pen,
  halves: Tile,
  x: number,
  y: number,
  h: number,
  upright: boolean,
  face: ColorName,
  inset: number,
): void {
  const w = upright ? h : 2 * h;
  const t = upright ? 2 * h : h;
  pen.el("rect", {
    class: "tile",
    x: x + inset,
    y: y + inset,
    width: w - 2 * inset,
    height: t - 2 * inset,
    rx: h * 0.16,
    fill: colors[face].fill,
    stroke: ink,
    "stroke-width": outline,
  });
  const line = upright
    ? `M${n(x + h * 0.2)} ${n(y + h)}H${n(x + h * 0.8)}`
    : `M${n(x + h)} ${n(y + h * 0.2)}V${n(y + h * 0.8)}`;
  pen.el("path", { d: line, stroke: ink, "stroke-width": 2, "stroke-linecap": "round" });
  const ink_ = face === "white" ? ink : textOn(face);
  halves.forEach((half, i) => {
    const hx = upright ? x : x + i * h;
    const hy = upright ? y + i * h : y;
    if (half === "?") pen.text(hx + h / 2, hy + h / 2, "?", { size: h * 0.58, fill: ink_ });
    else if (typeof half === "number") drawPips(pen, half, hx, hy, h, upright, ink_);
  });
}

const sayDots = (v: Half): string =>
  v === "?" ? "a question mark" : v === "cloud" ? "a cloud" : v === 0 ? "blank" : plural(v, "dot");

/** sayTile says a tile's halves: "3 dots on the top half and the bottom half hidden under a cloud". */
function sayTile(halves: Tile, upright: boolean): string {
  const sides = upright ? ["top", "bottom"] : ["left", "right"];
  return halves
    .map((v, i) =>
      v === "cloud"
        ? `the ${sides[i]} half hidden under a cloud`
        : v === 0
          ? `the ${sides[i]} half blank`
          : `${sayDots(v)} on the ${sides[i]} half`,
    )
    .join(" and ");
}

/** noteOf says how to read the values of a ring or a grid that holds a cloud or a 0, if it does. */
function noteOf(tiles: Tile[]): string {
  const halves = tiles.flat();
  const notes = [
    ...(halves.includes("cloud") ? ['a "cloud" half is hidden under a cloud'] : []),
    ...(halves.includes(0) ? ["a 0 half is blank"] : []),
  ];
  if (notes.length === 0) return "";
  const text = notes.join("; ");
  return ` ${text[0]!.toUpperCase()}${text.slice(1)}.`;
}

const sayValue = (v: Half): string => (v === "?" ? "?" : v === "cloud" ? "cloud" : String(v));

// --- words in Russian ---------------------------------------------------------------

const tileRu = noun(
  "f",
  "костяшка домино",
  "костяшки домино",
  "костяшек домино",
  "костяшки домино",
);
const dotRu = noun("f", "точка", "точки", "точек", "точки");
const halfRu = noun("f", "половина", "половины", "половин", "половины");

/** The halves of a tile in Russian: each side's word in the nominative and the prepositional. */
const sidesRu = {
  upright: [
    ["верхняя", "верхней"],
    ["нижняя", "нижней"],
  ],
  flat: [
    ["левая", "левой"],
    ["правая", "правой"],
  ],
} as const;

/** sayTileRu says a tile's halves: "на верхней половине 3 точки и нижняя половина под облаком". */
function sayTileRu(halves: Tile, upright: boolean): string {
  const sides = upright ? sidesRu.upright : sidesRu.flat;
  return halves
    .map((v, i) => {
      const [nom, prep] = sides[i]!;
      if (v === "cloud") return `${nom} половина под облаком`;
      if (v === 0) return `${nom} половина пустая`;
      return `на ${prep} половине ${v === "?" ? "знак вопроса" : counted(v, dotRu)}`;
    })
    .join(" и ");
}

/** noteOfRu says how to read the values of a ring or a grid that holds a cloud or a 0, if it does. */
function noteOfRu(tiles: Tile[]): string {
  const halves = tiles.flat();
  const notes = [
    ...(halves.includes("cloud") ? ["половина «облако» спрятана под облаком"] : []),
    ...(halves.includes(0) ? ["половина 0 пустая"] : []),
  ];
  if (notes.length === 0) return "";
  const text = notes.join("; ");
  return ` ${text[0]!.toUpperCase()}${text.slice(1)}.`;
}

const sayValueRu = (v: Half): string => (v === "?" ? "?" : v === "cloud" ? "облако" : String(v));

function describeRu(s: DominoScene): string {
  const k = s.tiles.length;
  const tiles = counted(k, tileRu);
  const color =
    s.color && s.color !== "white"
      ? ` ${k === 1 ? `Костяшка ${colorsRu[s.color].f}` : `Костяшки ${colorsRu[s.color].pl}`}.`
      : "";
  const laid = layOut(s);
  const each = (upright: (i: number) => boolean) =>
    laid.map((t, i) => `Костяшка ${i + 1}: ${sayTileRu(t.halves, upright(i))}.`).join(" ");
  if (s.layout === "row")
    return `${tiles} в ряд, порознь, ${s.upright ? "вертикально" : "горизонтально"}, слева направо.${color} ${each(() => s.upright === true)}`;
  if (s.layout === "chain")
    return `${tiles} цепочкой, конец к концу, горизонтально, слева направо.${color} ${each(() => false)}`;
  if (s.layout === "ring") {
    const { columns, rows } = ringSize(k, s.columns);
    const edge = perimeter(columns, rows);
    const value = new Map<string, Half>();
    (s.tiles as Tile[]).forEach((t, i) => {
      value.set(`${edge[2 * i]![0]},${edge[2 * i]![1]}`, t[0]);
      value.set(`${edge[2 * i + 1]![0]},${edge[2 * i + 1]![1]}`, t[1]);
    });
    const at = (r: number, c: number) => sayValueRu(value.get(`${r},${c}`)!);
    const range = (a: number, b: number) =>
      Array.from({ length: Math.abs(b - a) + 1 }, (_, i) => (a <= b ? a + i : a - i));
    const sides = [
      `верхняя сторона, слева направо: ${range(0, columns - 1)
        .map((c) => at(0, c))
        .join(", ")}`,
      `правая сторона, сверху вниз: ${range(0, rows - 1)
        .map((r) => at(r, columns - 1))
        .join(", ")}`,
      `нижняя сторона, справа налево: ${range(columns - 1, 0)
        .map((c) => at(rows - 1, c))
        .join(", ")}`,
      `левая сторона, снизу вверх: ${range(rows - 1, 0)
        .map((r) => at(r, 0))
        .join(", ")}`,
    ];
    return `${tiles} кольцом, конец к концу, по краю прямоугольника: ${counted(columns, halfRu)} в ширину и ${rows} в высоту, середина пустая; вторая половина каждой костяшки касается первой половины следующей.${color} По часовой стрелке от левого верхнего угла костяшки такие: ${(
      s.tiles as Tile[]
    )
      .map((t) => `${sayValueRu(t[0])} и ${sayValueRu(t[1])}`)
      .join(
        "; ",
      )}. Половины вдоль каждой стороны, углы общие: ${sides.join("; ")}.${noteOfRu(s.tiles as Tile[])}`;
  }
  const { columns, rows } = extent(laid);
  const value = new Map<string, Half>();
  for (const t of laid)
    t.places.forEach(([r, c], i) => {
      value.set(`${r},${c}`, t.halves[i]!);
    });
  const rowWords = Array.from(
    { length: rows },
    (_, r) =>
      `ряд ${r + 1}: ${Array.from({ length: columns }, (_, c) => {
        const v = value.get(`${r},${c}`);
        return v === undefined ? "пусто" : sayValueRu(v);
      }).join(", ")}`,
  );
  const where = ({ places: [[r, c]], upright }: Laid) =>
    upright
      ? `вертикально в столбце ${c + 1}, ряды ${r + 1} и ${r + 2}`
      : `горизонтально в ряду ${r + 1}, столбцы ${c + 1} и ${c + 2}`;
  return `${tiles} на поле: ${counted(columns, halfRu)} в ширину и ${rows} в высоту.${color} ${laid
    .map((t, i) => `Костяшка ${i + 1}, ${where(t)}: ${sayTileRu(t.halves, t.upright)}.`)
    .join(
      " ",
    )} По рядам сверху вниз половины такие: ${rowWords.join("; ")}.${noteOfRu(laid.map((t) => t.halves))}`;
}

export const domino: Kind = {
  kind: "domino",
  members: ["kind", "layout", "tiles", "upright", "columns", "color"],
  languages: ["en", "ru"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    const before = problems.length;
    const layout = oneOf(scene.layout, dominoLayouts, "layout", problems);
    if (problems.length > before) return;
    if (scene.upright !== undefined) {
      if (typeof scene.upright !== "boolean") problems.push("upright: must be true or false");
      else if (layout !== "row")
        problems.push(
          "upright: is for a row; a chain lies flat, a ring turns its tiles as it goes, and a tile of a grid says its own",
        );
    }
    if (scene.color !== undefined && !isColor(scene.color))
      problems.push(`color: must be a colour: ${colorNames.join(", ")}`);
    const most =
      layout === "row"
        ? scene.upright === true
          ? 8
          : 5
        : layout === "chain"
          ? 6
          : layout === "ring"
            ? 12
            : 20;
    const least = layout === "ring" ? 4 : 1;
    const tiles = list(scene.tiles, "tiles", problems, least, most);
    if (layout !== "grid") {
      tiles.forEach((t, i) => {
        checkPair(t, `tiles[${i}]`, problems);
      });
      if (scene.columns !== undefined) {
        if (layout !== "ring") problems.push("columns: is for a ring");
        else if (tiles.length >= least)
          int(scene.columns, "columns", problems, 3, tiles.length - 1);
      }
      return;
    }
    if (scene.columns !== undefined) problems.push("columns: is for a ring");
    const taken = new Map<string, number>();
    tiles.forEach((t, i) => {
      const path = `tiles[${i}]`;
      if (!isObj(t)) {
        problems.push(`${path}: must be a tile with halves, at and upright`);
        return;
      }
      only(t, ["halves", "at", "upright"], path, problems);
      checkPair(t.halves, `${path}.halves`, problems);
      if (t.upright !== undefined && typeof t.upright !== "boolean")
        problems.push(`${path}.upright: must be true or false`);
      if (!Array.isArray(t.at) || t.at.length !== 2) {
        problems.push(`${path}.at: must be [row, column] of its top or left half, counted from 1`);
        return;
      }
      const mark = problems.length;
      const upright = t.upright === true;
      const r = int(t.at[0], `${path}.at[0]`, problems, 1, upright ? board - 1 : board);
      const c = int(t.at[1], `${path}.at[1]`, problems, 1, upright ? board : board - 1);
      if (problems.length > mark) return;
      const cells = [[r, c], upright ? [r + 1, c] : [r, c + 1]];
      for (const [cr, cc] of cells) {
        const key = `${cr},${cc}`;
        const other = taken.get(key);
        if (other !== undefined)
          problems.push(`${path}: covers row ${cr}, column ${cc}, as tiles[${other}] does`);
        else taken.set(key, i);
      }
    });
  },
  draw(scene: Obj, pen: Pen) {
    const s = scene as unknown as DominoScene;
    const laid = layOut(s);
    const face = s.color ?? "white";
    const h = halfSize(s, laid);
    const clouds: { x: number; y: number }[] = [];
    let width: number;
    let height: number;
    if (s.layout === "row") {
      let x = margin;
      const tall = laid.some((t) => t.upright) ? 2 * h : h;
      for (const t of laid) {
        const y = margin + (tall - (t.upright ? 2 * h : h)) / 2;
        drawTile(pen, t.halves, x, y, h, t.upright, face, 0);
        t.halves.forEach((v, i) => {
          if (v === "cloud")
            clouds.push({
              x: x + (t.upright ? 0 : i * h) + h / 2,
              y: y + (t.upright ? i * h : 0) + h / 2,
            });
        });
        x += (t.upright ? h : 2 * h) + gap;
      }
      width = x - gap + margin;
      height = tall + 2 * margin;
    } else {
      const { columns, rows } = extent(laid);
      for (const t of laid) {
        const [first, second] = t.places;
        // a tile is drawn from its top-left place; in a ring it may run left or up
        const top = Math.min(first[0], second[0]);
        const left = Math.min(first[1], second[1]);
        const flipped = first[0] > second[0] || first[1] > second[1];
        const halves: Tile = flipped ? [t.halves[1], t.halves[0]] : t.halves;
        drawTile(pen, halves, margin + left * h, margin + top * h, h, t.upright, face, 2);
        [first, second].forEach(([r, c], i) => {
          if (t.halves[i] === "cloud")
            clouds.push({ x: margin + (c + 0.5) * h, y: margin + (r + 0.5) * h });
        });
      }
      width = columns * h + 2 * margin;
      height = rows * h + 2 * margin;
    }
    drawClouds(pen, clouds, h, s.layout === "row" ? 0 : 2);
    return { width, height };
  },
  describe(scene: Obj, tongue: Tongue = english) {
    if (tongue.lang === "ru") return describeRu(scene as unknown as DominoScene);
    const s = scene as unknown as DominoScene;
    const k = s.tiles.length;
    const tiles = plural(k, "domino tile");
    const color = s.color && s.color !== "white" ? ` The tiles are ${colors[s.color].word}.` : "";
    const laid = layOut(s);
    const each = (upright: (i: number) => boolean) =>
      laid.map((t, i) => `Tile ${i + 1}: ${sayTile(t.halves, upright(i))}.`).join(" ");
    if (s.layout === "row")
      return `${tiles} in a row, apart, ${s.upright ? "standing upright" : "lying flat"}, from left to right.${color} ${each(() => s.upright === true)}`;
    if (s.layout === "chain")
      return `${tiles} lying flat end to end in a chain, from left to right.${color} ${each(() => false)}`;
    if (s.layout === "ring") {
      const { columns, rows } = ringSize(k, s.columns);
      const edge = perimeter(columns, rows);
      const value = new Map<string, Half>();
      (s.tiles as Tile[]).forEach((t, i) => {
        value.set(`${edge[2 * i]![0]},${edge[2 * i]![1]}`, t[0]);
        value.set(`${edge[2 * i + 1]![0]},${edge[2 * i + 1]![1]}`, t[1]);
      });
      const at = (r: number, c: number) => sayValue(value.get(`${r},${c}`)!);
      const range = (a: number, b: number) =>
        Array.from({ length: Math.abs(b - a) + 1 }, (_, i) => (a <= b ? a + i : a - i));
      const sides = [
        `the top side, from left to right: ${range(0, columns - 1)
          .map((c) => at(0, c))
          .join(", ")}`,
        `the right side, from top to bottom: ${range(0, rows - 1)
          .map((r) => at(r, columns - 1))
          .join(", ")}`,
        `the bottom side, from right to left: ${range(columns - 1, 0)
          .map((c) => at(rows - 1, c))
          .join(", ")}`,
        `the left side, from bottom to top: ${range(rows - 1, 0)
          .map((r) => at(r, 0))
          .join(", ")}`,
      ];
      return `${tiles} laid end to end in a closed ring round the edge of a rectangle ${columns} halves across and ${rows} halves down, the middle empty; each tile's second half touches the next tile's first.${color} Clockwise from the top-left corner, the tiles are: ${(
        s.tiles as Tile[]
      )
        .map((t) => `${sayValue(t[0])} and ${sayValue(t[1])}`)
        .join(
          "; ",
        )}. The halves along each side, the corners shared: ${sides.join("; ")}.${noteOf(s.tiles as Tile[])}`;
    }
    const { columns, rows } = extent(laid);
    const value = new Map<string, Half>();
    for (const t of laid)
      t.places.forEach(([r, c], i) => {
        value.set(`${r},${c}`, t.halves[i]!);
      });
    const rowWords = Array.from(
      { length: rows },
      (_, r) =>
        `row ${r + 1}: ${Array.from({ length: columns }, (_, c) => {
          const v = value.get(`${r},${c}`);
          return v === undefined ? "empty" : sayValue(v);
        }).join(", ")}`,
    );
    const where = ({ places: [[r, c]], upright }: Laid) =>
      upright
        ? `upright in column ${c + 1}, rows ${r + 1} and ${r + 2}`
        : `flat in row ${r + 1}, columns ${c + 1} and ${c + 2}`;
    return `${tiles} on a board ${columns} halves across and ${rows} halves down.${color} ${laid
      .map((t, i) => `Tile ${i + 1}, ${where(t)}: ${sayTile(t.halves, t.upright)}.`)
      .join(
        " ",
      )} Row by row from the top, the halves read: ${rowWords.join("; ")}.${noteOf(laid.map((t) => t.halves))}`;
  },
};
