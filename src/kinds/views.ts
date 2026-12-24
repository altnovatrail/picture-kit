import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, type Lang, narrowWide, type Tongue } from "../lang.ts";
import { type Pen, textWidth } from "../pen.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems, text } from "../read.ts";
import { colorsRu, counted, listRu, type Noun, noun, plural as pluralRu } from "../ru.ts";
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
import { type P, poly } from "../svg.ts";
import { listOf } from "../words.ts";
import { across, cubesOf, drawStructure, mix, projector, tones } from "./cubes.ts";
import {
  completions,
  fits,
  hidden,
  highest,
  readViews,
  type Side,
  sameView,
  sides,
  tallest,
  type View,
  viewOf,
} from "./views-parts.ts";

/**
 * Views: a building of unit cubes and its views. The building is a height map, `heights`: rows from
 * the back row to the front row, places from left to right, the number of cubes stacked on each. It
 * is drawn in isometric projection, as cubes draws it, on a floor of its rows and places, with an
 * arrow at the front; or, with `plan`, as its plan, a grid seen from above, the front at the bottom,
 * each square with the number of cubes on it. On a plan a stack may be "?", a stack not told.
 *
 * Beside it stand up to four views, each a grid of squares: from the front, the back, the left or
 * the right, a column of squares as high as the highest stack behind it; from above, a square where
 * a stack stands. A view of a building whose every stack is known is computed, and one view may be
 * `ask`, a box with a question mark; a view with no side named shows `shows`, a stamp of the
 * building from a side it is for the reader to find, and must be one. A building with stacks "?",
 * or none at all, is known by its views alone: each names its side and shows what it shows, and
 * the check refuses views no building agrees with. A drawn building whose picture another building
 * would share — a stack hidden behind higher ones — is refused, so the picture tells every stack.
 *
 * A scene of one view of no side and no building is a picture option of a question of views.
 */
export type ViewsPanel = { from?: Side; shows?: View; ask?: boolean; label?: string };
export type Stack = number | "?";
export type ViewsScene = {
  kind: "views";
  heights?: Stack[][];
  plan?: boolean;
  views?: ViewsPanel[];
  color?: ColorName;
};

const mostRows = 5;
const mostPlaces = 5;
const mostViews = 4;
const mostAsks = 4;
const mostDrawn = 40;
const room = 640 - 2 * margin;
/** The rooms a narrow sheet tries before the whole one, the narrowest first, so that its words read. */
const narrowRooms = [narrowWide, 460, 520];
const gap = 28;
const captionSize = 15;
const captionGap = 22;
/** The biggest and the smallest square of a view, and of a plan. */
const biggestCell = 24;
const smallestCell = 16;
const planCell = 40;
const smallestPlanCell = 30;
/** The biggest and smallest edge of a drawn cube, and the room the building may take. */
const biggestEdge = 34;
const smallestEdge = 16;
const buildingHigh = 300;
/** How far the arrow at the front stands off the building, and how long it is. */
const arrowOff = 10;
const arrowLength = 36;
/** How far below the tail of the arrow its word stands. */
const wordBelow = 14;

/** known is the height map when every stack is told, none "?". */
export function known(s: ViewsScene): number[][] | undefined {
  const h = s.heights;
  if (!h || h.some((row) => row.includes("?"))) return undefined;
  return h as number[][];
}

/** asksOf lists the places of the stacks marked "?", [row, place] each. */
export function asksOf(s: ViewsScene): [number, number][] {
  return (s.heights ?? []).flatMap((row, y) =>
    row.flatMap((h, x): [number, number][] => (h === "?" ? [[y, x]] : [])),
  );
}

/** shownOf is the view a panel stands for: the one it shows, or the building's from its side. */
export function shownOf(s: ViewsScene, panel: ViewsPanel): View {
  if (panel.shows) return panel.shows;
  return viewOf(known(s)!, panel.from!);
}

const isTop = (v: View) => Array.isArray(v[0]);

/** givenOf lists the views a building not wholly told is known by, each with its side. */
export function givenOf(s: ViewsScene): { side: Side; view: View }[] {
  return (s.views ?? []).map((p) => ({ side: p.from!, view: p.shows! }));
}

function checkHeights(value: unknown, problems: Problems): void {
  const before = problems.length;
  const rows = list(value, "heights", problems, 1, mostRows);
  if (problems.length > before) return;
  let places = -1;
  rows.forEach((row, y) => {
    const path = `heights[${y}]`;
    const at = problems.length;
    const cells = list(row, path, problems, 1, mostPlaces);
    if (problems.length > at) return;
    if (places === -1) places = cells.length;
    else if (cells.length !== places)
      problems.push(`${path}: must hold ${places} places, as heights[0] does`);
    cells.forEach((h, x) => {
      if (h !== "?") int(h, `${path}[${x}]`, problems, 0, tallest);
    });
  });
  if (problems.length > before) return;
  const flat = (value as Stack[][]).flat();
  if (flat.every((h) => h === 0)) problems.push("heights: must hold at least 1 cube");
  if (flat.filter((h) => h === "?").length > mostAsks)
    problems.push(`heights: at most ${mostAsks} stacks marked "?"`);
}

function checkView(value: unknown, path: string, problems: Problems, top?: boolean): void {
  const before = problems.length;
  if (!Array.isArray(value)) {
    problems.push(
      `${path}: must be a list of column heights, or, from above, rows of 1 and 0 for each place`,
    );
    return;
  }
  const grid = value.length > 0 && Array.isArray(value[0]);
  if (top === true && !grid)
    problems.push(`${path}: a view from above is rows of 1 and 0, as [[1, 1], [1, 0]]`);
  if (top === false && grid)
    problems.push(`${path}: a view from a side is a list of column heights, as [2, 3, 1]`);
  if (problems.length > before) return;
  if (grid) {
    const rows = list(value, path, problems, 1, mostRows);
    rows.forEach((row, y) => {
      const cells = list(row, `${path}[${y}]`, problems, 1, mostPlaces);
      if (cells.length !== (rows[0] as unknown[]).length)
        problems.push(`${path}[${y}]: must hold as many places as ${path}[0]`);
      cells.forEach((c, x) => {
        if (c !== 0 && c !== 1) problems.push(`${path}[${y}][${x}]: must be 1 or 0`);
      });
    });
  } else {
    list(value, path, problems, 1, Math.max(mostRows, mostPlaces)).forEach((h, x) => {
      int(h, `${path}[${x}]`, problems, 0, tallest);
    });
  }
  if (problems.length > before) return;
  if ((value as View).flat().every((v) => v === 0))
    problems.push(`${path}: an empty view; a building shows at least one square`);
}

function checkPanel(value: unknown, path: string, problems: Problems): void {
  if (!isObj(value)) {
    problems.push(`${path}: must be a view, as {"from": "front"}`);
    return;
  }
  only(value, ["from", "shows", "ask", "label"], path, problems, "a view");
  const from =
    value.from === undefined ? undefined : oneOf(value.from, sides, `${path}.from`, problems);
  if (value.ask !== undefined && value.ask !== true)
    problems.push(`${path}.ask: must be true, or left out`);
  if (value.label !== undefined) {
    text(value.label, `${path}.label`, problems, 2);
    if (from !== undefined)
      problems.push(`${path}.label: a view from a named side is captioned by its side`);
  }
  if (value.shows !== undefined)
    checkView(
      value.shows,
      `${path}.shows`,
      problems,
      from === undefined ? undefined : from === "top",
    );
}

/** The parts of the picture, each with its place: the building and the views. */
type Layout = {
  width: number;
  height: number;
  building?: { x: number; y: number; w: number; h: number; size: number };
  panels: { x: number; base: number; w: number; cell: number }[];
};

/** gridOf is how many squares a view is wide and high. */
function gridOf(v: View): { across: number; high: number } {
  if (isTop(v)) return { across: (v[0] as number[]).length, high: v.length };
  return { across: v.length, high: Math.max(...(v as number[])) };
}

/** The words of a view's side in Russian: "вид спереди". */
const sidesRu: Readonly<Record<Side, string>> = {
  front: "вид спереди",
  back: "вид сзади",
  left: "вид слева",
  right: "вид справа",
  top: "вид сверху",
};

/** The word at the arrow that marks the front of a building. */
const frontWord = (lang: Lang) => (lang === "ru" ? "спереди" : "front");
/** The size of that word: larger on a narrow sheet, where a building is often a small option. */
const frontSize = ({ narrow }: Tongue) => (narrow ? 21 : captionSize);

/** captionOf is the words under a view. */
function captionOf(p: ViewsPanel, lang: Lang): string {
  if (p.from === undefined) return p.label ?? "";
  if (lang === "ru") return sidesRu[p.from];
  return p.from === "top" ? "from above" : `from the ${p.from}`;
}

/** floorOf is the extent of a drawn building with its floor, in steps of the isometric grid. */
function floorOf(heights: readonly (readonly number[])[]) {
  const rows = heights.length;
  const places = heights[0]!.length;
  const tops = heights.flatMap((row, y) => row.map((h, x) => x + y - 2 * h));
  return { uMin: -rows, uMax: places, vMin: Math.min(0, ...tops), vMax: places + rows };
}

/** The room under a plan for the arrow at the front and its word. */
const underPlan = 50;

/** buildingBox is the size of the building at an edge of the cubes, or of the plan at a cell. */
function buildingBox(
  s: ViewsScene,
  size: number,
  tongue: Tongue,
): { w: number; h: number; body: number } {
  const heights = s.heights!;
  if (s.plan) {
    const body = heights.length * size;
    // The word at the arrow may be wider than a plan of few places, at a narrow sheet's size of it.
    const word = tongue.narrow ? textWidth(frontWord(tongue.lang), frontSize(tongue)) : 0;
    const lower = (frontSize(tongue) - captionSize) / 2;
    return { w: Math.max(heights[0]!.length * size, word), h: body + underPlan + lower, body };
  }
  const f = floorOf(heights as number[][]);
  const body = ((f.vMax - f.vMin) * size) / 2;
  const { left, under } = arrowRoom(heights[0]!.length, size, tongue);
  return { w: (f.uMax - f.uMin) * across * size + left, h: body + under, body };
}

/**
 * arrowRoom is how far the arrow at the front of a drawn building and its word reach out to the
 * left of the floor and below it: the arrow stands off the middle of the front edge.
 */
function arrowRoom(places: number, size: number, tongue: Tongue): { left: number; under: number } {
  const out = arrowOff + arrowLength;
  const word = textWidth(frontWord(tongue.lang), frontSize(tongue)) / 2;
  return {
    left: Math.max(0, out * across + word - (places / 2) * across * size),
    under: Math.max(0, out / 2 + wordBelow + frontSize(tongue) / 2 + 2 - (places * size) / 4),
  };
}

function panelSize(p: ViewsPanel, view: View, cell: number, lang: Lang): { w: number; h: number } {
  const g = gridOf(view);
  const caption = captionOf(p, lang);
  return {
    w: Math.max(g.across * cell, caption ? textWidth(caption, captionSize) : 0),
    h: g.high * cell + (caption ? captionGap + captionSize / 2 : 0),
  };
}

/**
 * layoutOf places the building and the views, shrinking them until they fit: the views beside the
 * building, or under it. The limits of a building and of its views make them fit at the least
 * sizes, under it.
 */
function layoutOf(s: ViewsScene, tongue: Tongue): Layout | undefined {
  for (const wide of tongue.narrow ? narrowRooms : []) {
    const laid = layoutIn(s, tongue, wide);
    if (laid) return laid;
  }
  return layoutIn(s, tongue, room);
}

/** layoutIn is layoutOf in a room of its own. */
function layoutIn(s: ViewsScene, tongue: Tongue, room: number): Layout | undefined {
  const { lang } = tongue;
  const panels = s.views ?? [];
  const shown = panels.map((p) => shownOf(s, p));
  for (let cell = biggestCell; cell >= smallestCell; cell -= 2) {
    const sizes = panels.map((p, i) => panelSize(p, shown[i]!, cell, lang));
    const rowW = sizes.reduce((sum, z) => sum + z.w, 0) + gap * Math.max(0, sizes.length - 1);
    const gridH = Math.max(0, ...shown.map((v) => gridOf(v).high * cell));
    const panelsH = Math.max(0, ...sizes.map((z) => z.h));
    const row = (x0: number, top: number) => {
      let x = x0;
      return sizes.map((z) => {
        const at = { x, base: top + gridH, w: z.w, cell };
        x += z.w + gap;
        return at;
      });
    };
    if (!s.heights) {
      if (rowW > room) continue;
      return {
        width: rowW + 2 * margin,
        height: panelsH + 2 * margin,
        panels: row(margin, margin),
      };
    }
    const big = s.plan ? planCell : biggestEdge;
    const small = s.plan ? smallestPlanCell : smallestEdge;
    for (let size = big; size >= small; size -= 2) {
      const box = buildingBox(s, size, tongue);
      if (box.body > buildingHigh) continue;
      const beside = box.w + (panels.length > 0 ? gap + rowW : 0);
      if (beside <= room) {
        const high = Math.max(box.h, panelsH);
        return {
          width: beside + 2 * margin,
          height: high + 2 * margin,
          building: { x: margin, y: margin + (high - box.h) / 2, w: box.w, h: box.h, size },
          panels: row(margin + box.w + gap, margin + (high - panelsH) / 2),
        };
      }
      if (box.w > room || rowW > room) continue;
      const width = Math.max(box.w, rowW);
      return {
        width: width + 2 * margin,
        height: box.h + gap + panelsH + 2 * margin,
        building: { x: margin + (width - box.w) / 2, y: margin, w: box.w, h: box.h, size },
        panels: row(margin + (width - rowW) / 2, margin + box.h + gap),
      };
    }
  }
  return undefined;
}

/** planFill is the fill of a square of a plan a stack stands on: pale, for its number to show. */
function planFill(color: ColorName): string {
  return mix(color === "white" ? faint : colors[color].fill, "#ffffff", 0.5);
}

/** viewFill is the fill of a square of a view: a pale grey for white cubes, else their colour. */
function viewFill(color: ColorName): string {
  return color === "white" ? faint : tones(color).top;
}

function drawPanel(
  pen: Pen,
  p: ViewsPanel,
  view: View,
  at: Layout["panels"][number],
  fill: string,
): void {
  const g = gridOf(view);
  const c = at.cell;
  const left = at.x + (at.w - g.across * c) / 2;
  const top = at.base - g.high * c;
  if (p.ask) {
    pen.el("rect", {
      class: "ask",
      x: left,
      y: top,
      width: g.across * c,
      height: g.high * c,
      rx: 4,
      fill: soft,
      stroke: ink,
      "stroke-width": 2,
      "stroke-dasharray": "6 5",
    });
    pen.text(left + (g.across * c) / 2, top + (g.high * c) / 2, "?", { size: 28 });
  } else {
    const filled = (col: number, row: number) =>
      isTop(view)
        ? (view as number[][])[row]![col] === 1
        : (view as number[])[col]! >= g.high - row;
    // The empty squares first: drawn after a cube, an empty square beside it would cover half the
    // width of the edge they share.
    for (const on of [false, true])
      for (let row = 0; row < g.high; row++)
        for (let col = 0; col < g.across; col++) {
          if (filled(col, row) !== on) continue;
          pen.el("rect", {
            ...(on ? { class: "square" } : {}),
            x: left + col * c,
            y: top + row * c,
            width: c,
            height: c,
            fill: on ? fill : "#ffffff",
            stroke: on ? ink : faint,
            "stroke-width": on ? 2 : 1.5,
          });
        }
    if (!isTop(view))
      pen.el("path", {
        d: `M${left - 6} ${at.base}H${left + g.across * c + 6}`,
        stroke: ink,
        "stroke-width": 3,
        "stroke-linecap": "round",
      });
  }
  const caption = captionOf(p, pen.tongue.lang);
  if (caption)
    pen.text(at.x + at.w / 2, at.base + captionGap, caption, {
      size: captionSize,
      weight: p.from === undefined ? 700 : 600,
    });
}

/** arrow draws an arrow from a point to another, its head at the second. */
function arrow(pen: Pen, from: P, to: P): void {
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  const len = Math.hypot(dx, dy);
  const [ux, uy] = [dx / len, dy / len];
  const head = 10;
  const back = { x: to.x - ux * head, y: to.y - uy * head };
  pen.el("path", {
    d: poly([from, back], false),
    stroke: ink,
    "stroke-width": 3,
    "stroke-linecap": "round",
  });
  pen.el("path", {
    class: "arrow",
    d: poly([
      to,
      { x: back.x - uy * 6, y: back.y + ux * 6 },
      { x: back.x + uy * 6, y: back.y - ux * 6 },
    ]),
    fill: ink,
    stroke: ink,
    "stroke-width": 1.5,
    "stroke-linejoin": "round",
  });
}

function drawPlan(pen: Pen, s: ViewsScene, b: NonNullable<Layout["building"]>): void {
  const color = s.color ?? "white";
  const heights = s.heights!;
  const rows = heights.length;
  const places = heights[0]!.length;
  const c = b.size;
  const left = b.x + (b.w - places * c) / 2;
  heights.forEach((row, y) => {
    row.forEach((h, x) => {
      const stands = h !== 0;
      pen.el("rect", {
        ...(stands ? { class: "stack" } : {}),
        x: left + x * c,
        y: b.y + y * c,
        width: c,
        height: c,
        fill: stands ? planFill(color) : "#ffffff",
        stroke: ink,
        "stroke-width": 2,
      });
      if (stands) pen.text(left + x * c + c / 2, b.y + y * c + c / 2, String(h), { size: 20 });
    });
  });
  pen.el("rect", {
    x: left,
    y: b.y,
    width: places * c,
    height: rows * c,
    fill: "none",
    stroke: ink,
    "stroke-width": outline,
  });
  const middle = left + (places * c) / 2;
  const bottom = b.y + rows * c;
  arrow(pen, { x: middle, y: bottom + 30 }, { x: middle, y: bottom + 6 });
  pen.text(middle, bottom + 42, frontWord(pen.tongue.lang), {
    size: frontSize(pen.tongue),
    weight: 600,
  });
}

function drawBuilding(pen: Pen, s: ViewsScene, b: NonNullable<Layout["building"]>): void {
  if (s.plan) {
    drawPlan(pen, s, b);
    return;
  }
  const color = s.color ?? "white";
  const map = s.heights as number[][];
  const rows = map.length;
  const places = map[0]!.length;
  const f = floorOf(map);
  const e = b.size;
  const { left } = arrowRoom(places, e, pen.tongue);
  const at = projector(e, b.x + left - f.uMin * across * e, b.y - (f.vMin * e) / 2);
  pen.el("path", {
    class: "floor",
    d: poly([at(0, 0, 0), at(places, 0, 0), at(places, rows, 0), at(0, rows, 0)]),
    fill: soft,
    stroke: faint,
    "stroke-width": 1.5,
    "stroke-linejoin": "round",
  });
  const line = (a: P, z: P) =>
    pen.el("path", { d: poly([a, z], false), stroke: faint, "stroke-width": 1.5 });
  for (let y = 1; y < rows; y++) line(at(0, y, 0), at(places, y, 0));
  for (let x = 1; x < places; x++) line(at(x, 0, 0), at(x, rows, 0));
  const st = { heights: map, color };
  drawStructure(pen, st, cubesOf(st), at);
  // The arrow points at the middle of the front edge of the floor, from down on the left.
  const mid = at(places / 2, rows, 0);
  const way = { x: -across, y: 0.5 };
  const tip = { x: mid.x + way.x * arrowOff, y: mid.y + way.y * arrowOff };
  const tail = { x: tip.x + way.x * arrowLength, y: tip.y + way.y * arrowLength };
  arrow(pen, tail, tip);
  pen.text(tail.x, tail.y + wordBelow, frontWord(pen.tongue.lang), {
    size: frontSize(pen.tongue),
    weight: 600,
  });
}

const plural = (k: number, w: string) => `${k} ${w}${k === 1 ? "" : "s"}`;

/** sayStack words a stack of a plan or of a building. */
const sayStack = (h: Stack) => (h === "?" ? "a question mark" : String(h));

/** sayView words what a view shows. */
export function sayView(view: View): string {
  if (isTop(view))
    return `${plural(view.length, "row")} of squares from the back to the front, from left to right, 1 for a filled square and 0 for an empty one: ${(view as number[][]).map((row) => row.join(", ")).join("; ")}`;
  const v = view as number[];
  if (v.length === 1) return `one column ${plural(v[0]!, "square")} high`;
  return `columns ${listOf(v.map((v) => String(v)))} squares high, from left to right`;
}

function sayPanel(s: ViewsScene, p: ViewsPanel): string {
  if (p.from === undefined)
    return `${p.label ? `a view marked ${p.label}` : "a view"}, ${sayView(p.shows!)}`;
  const side = p.from === "top" ? "from above" : `from the ${p.from}`;
  if (p.ask) return `${side}, a box with a question mark`;
  return `${side}, ${sayView(shownOf(s, p))}`;
}

function sayBuilding(s: ViewsScene): string {
  const heights = s.heights!;
  const color = colors[s.color ?? "white"].word;
  const grid = `${plural(heights.length, "row")} of ${plural(heights[0]!.length, "square")}`;
  const stacks = heights.map((row) => row.map((h) => sayStack(h)).join(", ")).join("; ");
  if (s.plan)
    return `The plan of a building of ${color} cubes, the front at the bottom: a grid of ${grid}, each with the number of cubes stacked on it, an empty square for none; from the back row to the front row and from left to right: ${stacks}.`;
  return `A building of ${color} cubes on a floor of ${grid}, seen from the front, the right and above, an arrow marking the front; how many cubes are stacked on each square, from the back row to the front row and from left to right: ${stacks}.`;
}

const rowRu = noun("m", "ряд", "ряда", "рядов", "ряды");
const squareRu = noun("f", "клетка", "клетки", "клеток", "клетки");

/** fromRu says a number after "из", in the genitive: "из 1 ряда", "из 3 рядов". */
const fromRu = (k: number, w: Noun) => `из ${k} ${pluralRu(k, w.few, w.many, w.many)}`;

/** eachRu says a number after "по": "по 1 клетке", "по 3 клетки", "по 5 клеток". */
const eachRu = (k: number) => `по ${k} ${pluralRu(k, "клетке", "клетки", "клеток")}`;

const sayStackRu = (h: Stack) => (h === "?" ? "знак вопроса" : String(h));

/** sayViewRu words what a view shows, in Russian. */
function sayViewRu(view: View): string {
  if (isTop(view))
    return `${counted(view.length, rowRu)} клеток, от заднего к переднему, слева направо, 1 — закрашенная клетка, 0 — пустая: ${(view as number[][]).map((row) => row.join(", ")).join("; ")}`;
  const v = view as number[];
  if (v.length === 1) return `один столбец высотой ${counted(v[0]!, squareRu)}`;
  return `высота столбцов в клетках слева направо: ${listRu(v.map((v) => String(v)))}`;
}

function sayPanelRu(s: ViewsScene, p: ViewsPanel): string {
  if (p.from === undefined) return `${p.label ? `вид ${p.label}` : "вид"}, ${sayViewRu(p.shows!)}`;
  if (p.ask) return `${sidesRu[p.from]}, рамка со знаком вопроса`;
  return `${sidesRu[p.from]}, ${sayViewRu(shownOf(s, p))}`;
}

function sayBuildingRu(s: ViewsScene): string {
  const heights = s.heights!;
  const color = colorsRu[s.color ?? "white"].gpl;
  const grid = `${fromRu(heights.length, rowRu)} ${eachRu(heights[0]!.length)}`;
  const stacks = heights.map((row) => row.map((h) => sayStackRu(h)).join(", ")).join("; ");
  if (s.plan)
    return `План постройки из ${color} кубиков, передняя сторона внизу: сетка ${grid}, в каждой клетке число кубиков на ней, пустая клетка — ни одного; от заднего ряда к переднему и слева направо: ${stacks}.`;
  return `Постройка из ${color} кубиков на полу ${grid}, видна спереди, справа и сверху, стрелка показывает переднюю сторону; сколько кубиков стоит на каждой клетке, от заднего ряда к переднему и слева направо: ${stacks}.`;
}

function describeRu(s: ViewsScene): string {
  const panels = (s.views ?? []).map((p) => sayPanelRu(s, p));
  if (!s.heights) {
    if (panels.length === 1 && s.views![0]!.from === undefined)
      return `Вид постройки из кубиков: ${sayViewRu(s.views![0]!.shows!)}.`;
    return `Виды постройки из кубиков: ${panels.join("; ")}.`;
  }
  const building = sayBuildingRu(s);
  if (panels.length === 0) return building;
  return `${building} Рядом ${panels.length === 1 ? "её вид" : "её виды"}: ${panels.join("; ")}.`;
}

/** checkPanels holds the views to the building: computed, asked, shown or found. */
function checkPanels(s: ViewsScene, problems: Problems): void {
  const panels = s.views ?? [];
  const map = known(s);
  const asked = panels.flatMap((p, i) => (p.ask ? [i] : []));
  if (asked.length > 1) problems.push(`views[${asked[1]}].ask: one view at most is asked`);
  const named = new Map<Side, number>();
  panels.forEach((p, i) => {
    const path = `views[${i}]`;
    if (p.from !== undefined) {
      const was = named.get(p.from);
      if (was === undefined) named.set(p.from, i);
      else problems.push(`${path}.from: views[${was}] is from there already`);
    }
    if (!map) {
      if (p.ask) problems.push(`${path}.ask: only a view of a building told whole can be asked`);
      else if (!p.shows) problems.push(`${path}.shows: a building not told whole shows its views`);
      if (p.from === undefined && (s.heights !== undefined || panels.length > 1))
        problems.push(`${path}.from: name the side of each view of a building not told whole`);
      return;
    }
    if (p.ask && p.from === undefined) problems.push(`${path}.from: name the side asked`);
    if (p.ask && p.shows) problems.push(`${path}.shows: an asked view shows a question mark`);
    else if (p.from !== undefined && p.shows)
      problems.push(`${path}.shows: the building shows this view already; leave shows out`);
    else if (p.from === undefined && !p.shows)
      problems.push(`${path}.shows: a view with no side named shows its squares`);
    else if (p.from === undefined && !sides.some((side) => sameView(viewOf(map, side), p.shows!)))
      problems.push(`${path}.shows: the building shows this from no side`);
  });
  const found = panels.flatMap((p, i) => (p.from === undefined ? [i] : []));
  if (map && found.length > 1)
    for (const i of found)
      if (panels[i]!.label === undefined)
        problems.push(`views[${i}].label: label each view whose side is for the reader to find`);
}

/** checkAgree refuses views that no building shows, or that the plan's stacks cannot give. */
function checkAgree(s: ViewsScene, problems: Problems): void {
  const panels = s.views ?? [];
  if (known(s) || panels.length === 0 || (panels.length === 1 && panels[0]!.from === undefined))
    return;
  const grid = s.heights && { rows: s.heights.length, places: s.heights[0]!.length };
  const b = readViews(givenOf(s), grid);
  if (typeof b === "string") {
    problems.push(`views: ${b}`);
    return;
  }
  if (!s.heights) {
    if (!fits(highest(b), b)) problems.push("views: no building of cubes shows all of them");
    return;
  }
  const [rows, places] = [s.heights.length, s.heights[0]!.length];
  if (b.rows !== rows || b.places !== places)
    problems.push(
      `views: they show a building of ${plural(b.rows, "row")} of ${plural(b.places, "place")}, and the plan has ${plural(rows, "row")} of ${plural(places, "place")}`,
    );
  else if (completions(s.heights, (h) => fits(h, b)).length === 0)
    problems.push("heights: no stacks in place of the question marks give these views");
}

export const views: Kind = {
  kind: "views",
  languages: ["en", "ru"],
  members: ["kind", "heights", "plan", "views", "color"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    const before = problems.length;
    if (scene.heights === undefined && scene.views === undefined) {
      problems.push("scene: give the building's heights, its views, or both");
      return;
    }
    if (scene.heights !== undefined) checkHeights(scene.heights, problems);
    if (scene.plan !== undefined) {
      if (scene.plan !== true) problems.push("plan: must be true, or left out");
      else if (scene.heights === undefined) problems.push("plan: there are no heights to draw");
    }
    if (scene.color !== undefined && !isColor(scene.color))
      problems.push(`color: must be a colour: ${colorNames.join(", ")}`);
    if (scene.views !== undefined)
      list(scene.views, "views", problems, 1, mostViews).forEach((p, i) => {
        checkPanel(p, `views[${i}]`, problems);
      });
    if (problems.length > before) return;
    const s = scene as unknown as ViewsScene;
    const marks = asksOf(s);
    if (marks.length > 0 && !s.plan)
      problems.push(
        `heights[${marks[0]![0]}][${marks[0]![1]}]: a stack marked "?" is drawn on a plan; set plan: true`,
      );
    checkPanels(s, problems);
    if (problems.length > before) return;
    checkAgree(s, problems);
    const map = known(s);
    if (map && !s.plan) {
      if (map.flat().reduce((sum, h) => sum + h, 0) > mostDrawn)
        problems.push(
          `heights: at most ${mostDrawn} cubes are drawn; draw the plan, with plan: true`,
        );
      else {
        const h = hidden(map);
        if (h)
          problems.push(
            `heights[${h.y}][${h.x}]: the picture would look the same with ${plural(h.h, "cube")} here; lower the stacks in front of it, or draw the plan, with plan: true`,
          );
      }
    }
  },
  draw(scene: Obj, pen: Pen) {
    const s = scene as unknown as ViewsScene;
    const layout = layoutOf(s, pen.tongue)!;
    if (layout.building) drawBuilding(pen, s, layout.building);
    const fill = viewFill(s.color ?? "white");
    (s.views ?? []).forEach((p, i) => {
      drawPanel(pen, p, shownOf(s, p), layout.panels[i]!, fill);
    });
    return { width: layout.width, height: layout.height };
  },
  describe(scene: Obj, tongue: Tongue = english) {
    const s = scene as unknown as ViewsScene;
    if (tongue.lang === "ru") return describeRu(s);
    const panels = (s.views ?? []).map((p) => sayPanel(s, p));
    if (!s.heights) {
      if (panels.length === 1 && s.views![0]!.from === undefined)
        return `A view of a building of cubes: ${sayView(s.views![0]!.shows!)}.`;
      return `Views of a building of cubes: ${panels.join("; ")}.`;
    }
    const building = sayBuilding(s);
    if (panels.length === 0) return building;
    return `${building} Beside it, ${panels.length === 1 ? "a view" : "views"} of it: ${panels.join("; ")}.`;
  },
};
